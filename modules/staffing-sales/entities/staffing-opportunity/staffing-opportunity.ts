'use strict';

import { BaseDocument, loopar, Op } from 'loopar';
import { toRows, num, round2, today } from '../../../staffing/shared/utils.ts';
import { clientName, clientCustomerName } from '../../../staffing/shared/clients.ts';
import type definition from './staffing-opportunity.def.ts';

const OPPORTUNITY = 'Opportunity';
const STAFFING = 'Staffing Opportunity';
const CLOSED = ['Won', 'Lost'];

/**
 * The staff a client asks for: positions, headcount, hours and bill rates,
 * at one of its sites or all of them. The deal itself — title, stage,
 * owner, source, next step, notes — is the erp Opportunity created with
 * this record (same code), whose expected value is the weekly value of
 * these lines. This record is that opportunity's generator: winning needs
 * the requested staff, activates the client and its planned sites, and
 * drafts the rate agreement.
 */
export default interface StaffingOpportunity extends FieldsOf<typeof definition> {}
declare global { interface LooparDocuments extends Record<(typeof definition)["name"], StaffingOpportunity> {} }

export default class StaffingOpportunity extends BaseDocument {
  /** Set by code that creates the record with its own name (no naming series). */
  declare __KEEP_NAME__?: boolean;
  /** Values of the erp Opportunity created with this record: `{ title, source, owner, notes }` (set before the first save). */
  opportunityDefaults = null;

  constructor(props) {
    super(props);
  }

  async #stage() {
    return this.opportunity ? await loopar.db.getValue(OPPORTUNITY, 'stage', this.opportunity, { ifNotFound: null }) : null;
  }

  /** The record and its erp Opportunity are written together. */
  async save(...args) {
    return await loopar.db.withTransaction(async () => await super.save(...args));
  }

  async beforeSave() {
    if (this.site && this.client) {
      const siteClient = await loopar.db.getValue('Staffing Site', 'client', this.site, { ifNotFound: null });
      if (siteClient && siteClient !== this.client) loopar.throw(`Site ${this.site} belongs to another client.`);
    }
    await this.computeLines();

    // A new record has no name yet, and a lookup without one returns any row.
    const key = this.__DOCUMENT_NAME__ || this.name;
    const stored = key ? await loopar.db.getRow(STAFFING, key, ['opportunity'], { ifNotFound: null }).catch(() => null) : null;
    if (stored) {
      this.opportunity = stored.opportunity;
      return;
    }
    // New: the erp Opportunity first, and this record takes its code.
    if (!this.opportunity) {
      const deal = await loopar.newDocument(OPPORTUNITY, {
        title: this.opportunityDefaults?.title || `${await clientName(this.client)} — staffing`,
        customer: await clientCustomerName(this.client),
        source: this.opportunityDefaults?.source || null,
        owner: this.opportunityDefaults?.owner || loopar.auth?.user?.() || null,
        notes: this.opportunityDefaults?.notes || null,
        expected_value: this.estimated_weekly_value, value_period: 'Per week',
        generator_document: STAFFING,
      });
      await deal.save();
      this.opportunity = deal.name;
    }
    this.name = this.opportunity;
    this.__KEEP_NAME__ = true;
  }

  /** While the deal is open, its customer and value follow this record. */
  async afterSave() {
    const deal = await loopar.getDocument(OPPORTUNITY, this.opportunity, null, { ifNotFound: null });
    if (!deal) return;
    const customer = await clientCustomerName(this.client);
    const value = num(this.estimated_weekly_value);
    const linked = deal.generator_document === STAFFING && deal.generator_name === this.name;
    const open = !CLOSED.includes(deal.stage);
    if (linked && (!open || ((deal.customer || null) === (customer || null) && num(deal.expected_value) === value && deal.value_period === 'Per week'))) return;
    Object.assign(deal, { generator_document: STAFFING, generator_name: this.name });
    if (open) Object.assign(deal, { customer, expected_value: value, value_period: 'Per week' });
    await deal.save();
  }

  /** Line bill rate defaults to the position's (its billing item price); weekly value = headcount × hours × rate. */
  async computeLines() {
    const lines = toRows(await this.lines);
    const positions = [...new Set<any>(lines.map(l => l.position).filter(Boolean))];
    const rateOf = Object.fromEntries(await (await loopar.api('Job Position')).positionBillRates(positions));

    let hours = 0, value = 0;
    for (const line of lines) {
      if (!num(line.bill_rate)) line.bill_rate = rateOf[line.position] || 0;
      const lineHours = num(line.headcount, 1) * num(line.hours_per_week);
      line.weekly_value = round2(lineHours * num(line.bill_rate));
      hours += lineHours;
      value += line.weekly_value;
    }

    this.lines = lines;
    this.estimated_weekly_hours = round2(hours);
    this.estimated_weekly_value = round2(value);
  }

  /** Opportunity: a deal is won with the staff it is for. */
  async beforeOpportunityStatus(deal?, stage?) {
    if (stage === 'Won' && !toRows(await this.lines).length) {
      loopar.throw(`Add the requested staff to ${this.name} before marking the opportunity as won.`);
    }
  }

  /** Opportunity: winning the deal activates the client and its planned sites, and drafts the rate agreement. */
  async onOpportunityStatus(deal?, stage?) {
    if (stage !== 'Won' || !this.client) return;

    const client = await loopar.getDocument('Staffing Client', this.client, null, { ifNotFound: null });
    if (client && client.status !== 'Active') {
      client.status = 'Active';
      await client.save();
    }
    const sites = await loopar.db.getAll('Staffing Site', ['name'], { client: this.client, status: 'Planned' });
    for (const { name } of sites) await loopar.db.setValue('Staffing Site', 'status', 'Active', name);

    await this.#draftRateAgreement(deal);
  }

  /** The won deal's rates become a Rate Agreement with a Draft contract (once), for Sales to review and send. */
  async #draftRateAgreement(deal?) {
    const [existing] = await loopar.db.getAll('Staffing Rate Agreement', ['name'], { opportunity: this.name });
    if (existing) return;

    const byPosition = new Map<any, any>();
    for (const line of toRows(await this.lines)) {
      if (line.position && !byPosition.has(line.position)) {
        byPosition.set(line.position, { position: line.position, bill_rate: num(line.bill_rate) });
      }
    }
    if (!byPosition.size) return;

    const agreement = await loopar.newDocument('Staffing Rate Agreement', {
      client: this.client,
      site: this.site || null,
      opportunity: this.name,
      lines: [...byPosition.values()],
    });
    agreement.contractDefaults = { title: `${await clientName(this.client)} rates`, valid_from: this.expected_start || today() };
    await agreement.save();
  }

  /** An open deal goes with its record; a closed one keeps it. */
  async delete(...args) {
    const stage = await this.#stage();
    if (CLOSED.includes(stage)) loopar.throw(`Opportunity ${this.opportunity} is ${stage}: it stays as the record of the deal.`);
    return await loopar.db.withTransaction(async () => {
      const deal = this.opportunity;
      await loopar.db.setValue(STAFFING, 'opportunity', null, this.name);
      const result = await super.delete(...args);
      if (deal) await (await loopar.getDocument(OPPORTUNITY, deal, null, { ifNotFound: null }))?.delete();
      return result;
    });
  }

  /** Titles of some records: their opportunity's title. */
  async titlesFor(names?) {
    const rows = await loopar.db.getAll(OPPORTUNITY, ['name', 'title'], { name: { [Op.in]: [...names] } });
    const titles = new Map<any, any>(rows.map((r) => [r.name, r.title]));
    return Object.fromEntries([...names].map((n) => [n, titles.get(n) || n]));
  }

  async getValueDescriptive(name?) {
    return (await this.titlesFor([name]))[name];
  }
}
