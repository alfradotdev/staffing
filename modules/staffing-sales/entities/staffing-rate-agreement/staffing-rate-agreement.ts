'use strict';

import { BaseDocument, loopar, Op } from 'loopar';
import { toRows, num, round2, today, setting } from '../../../staffing/shared/utils.ts';
import { clientCustomerName, clientName } from '../../../staffing/shared/clients.ts';
import { siteName } from '../../../staffing/shared/sites.ts';
import type definition from './staffing-rate-agreement.def.ts';

const AGREEMENT = 'Staffing Rate Agreement';
const CONTRACT = 'Contract';
/** Contract states in which the rates are what the client read or signed. */
const FROZEN = ['Pending Signature', 'Active', 'Expired', 'Terminated', 'Superseded'];

const money = (v?) => `$${num(v).toFixed(2)}`;
const mdCell = (v?) => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

/**
 * Bill (and optional pay) rates per position for a client, or one of its
 * sites. The agreement is signed as an erp Contract (`contract`, created
 * with it from the active "Rate Schedule" template): title, validity,
 * signer, e-signature and state live there. Only the rates of an Active
 * contract, within its validity, price shifts and timesheets
 * (shared/rates.js). While the contract is out for signature or signed the
 * rates are frozen; "Supersede" on an active contract makes a new version
 * (a Draft) that the agreement follows, and the rates open again until it is
 * signed.
 */
export default interface StaffingRateAgreement extends FieldsOf<typeof definition> {}
declare global { interface LooparDocuments extends Record<(typeof definition)["name"], StaffingRateAgreement> {} }

export default class StaffingRateAgreement extends BaseDocument {
  /** Defaults of the contract created with the agreement: `{ title, valid_from }` (set before the first save). */
  contractDefaults = null;

  constructor(props) {
    super(props);
  }

  async #contractStatus() {
    if (!this.contract) return null;
    return await loopar.db.getValue(CONTRACT, 'status', this.contract, { ifNotFound: null });
  }

  async beforeSave() {
    if (FROZEN.includes(await this.#contractStatus())) {
      const stored = await loopar.db.getDoc(AGREEMENT, this.__DOCUMENT_NAME__, ['id', 'client', 'site', 'overtime_multiplier']);
      Object.assign(this, { client: stored.client, site: stored.site, overtime_multiplier: stored.overtime_multiplier });
      const rows = await loopar.db.getAll('Staffing Rate Line', ['*'], { parent_document: AGREEMENT, parent_id: stored.id });
      this.lines = rows.map(({ id, name, parent_id, parent_document, ...line }: Record<string, any>) => line);
      return;
    }

    if (this.site) {
      const siteClient = await loopar.db.getValue('Staffing Site', 'client', this.site, { ifNotFound: null });
      if (siteClient && siteClient !== this.client) loopar.throw(`Site ${this.site} belongs to another client.`);
    }

    const multiplier = num(this.overtime_multiplier, 1.5) || 1.5;
    this.overtime_multiplier = multiplier;
    const lines = toRows(await this.lines);
    const seen = new Set<any>();
    for (const line of lines) {
      if (seen.has(line.position)) loopar.throw(`${line.position} appears twice in the rates.`);
      seen.add(line.position);
      line.overtime_bill_rate = round2(num(line.bill_rate) * multiplier);
    }
    this.lines = lines;
  }

  /** The agreement's contract: created with it, and kept on its client's customer and site while it is a Draft. */
  async afterSave() {
    const customer = await clientCustomerName(this.client);
    const address = this.site ? await loopar.db.getValue('Staffing Site', 'customer_address', this.site, { ifNotFound: null }) : null;

    if (!this.contract) {
      const { activeTemplate } = await loopar.api('Contract Template');
      const template = await activeTemplate('Rate Schedule');
      const contract = await loopar.newDocument(CONTRACT, {
        title: this.contractDefaults?.title || `${await clientName(this.client)} rates`,
        customer, address,
        template: template?.name || null,
        valid_from: this.contractDefaults?.valid_from || today(),
        generator_document: AGREEMENT, generator_name: this.name,
      });
      await contract.save();
      this.contract = contract.name;
      await loopar.db.setValue(AGREEMENT, 'contract', contract.name, this.name);
      return;
    }

    const contract = await loopar.getDocument(CONTRACT, this.contract, null, { ifNotFound: null });
    if (contract?.status === 'Draft' && (contract.customer !== customer || (contract.address || null) !== (address || null))) {
      Object.assign(contract, { customer, address });
      await contract.save();
    }
  }

  /** A Draft contract goes with its agreement; a sent or signed one keeps it. */
  async delete(...args) {
    const status = await this.#contractStatus();
    if (status && status !== 'Draft') loopar.throw(`The contract ${this.contract} of these rates is ${status}: terminate or expire it instead.`);
    return await loopar.db.withTransaction(async () => {
      const contract = this.contract;
      await loopar.db.setValue(AGREEMENT, 'contract', null, this.name);
      const result = await super.delete(...args);
      if (contract) await (await loopar.getDocument(CONTRACT, contract, null, { ifNotFound: null }))?.delete();
      return result;
    });
  }

  /** Placeholders the agreement adds to its contract: `{{agreement.*}}` and `{{rates_table}}`. */
  async contractContext() {
    const multiplier = num(this.overtime_multiplier, 1.5) || 1.5;
    const rows = toRows(await this.lines).map((l) => `| ${mdCell(l.position)} | ${money(l.bill_rate)} | ${money(num(l.overtime_bill_rate) || num(l.bill_rate) * multiplier)} |`);
    return {
      agreement: {
        name: this.name,
        site: this.site ? await siteName(this.site) : 'All client sites',
        overtime_multiplier: multiplier,
      },
      rates_table: ['| Position | Hourly rate | Overtime rate |', '|---|---:|---:|', ...rows].join('\n'),
    };
  }

  /** The contract was superseded: the agreement follows the new version. */
  async onContractSuperseded(contract?, copy?) {
    await loopar.db.setValue(AGREEMENT, 'contract', copy.name, this.name);
    this.contract = copy.name;
  }

  /** No rates, nothing to send or activate. */
  async beforeContractStatus(contract?, status?) {
    if (['Pending Signature', 'Active'].includes(status) && !toRows(await this.lines).length) {
      loopar.throw(`Add at least one rate to ${this.name} before sending or activating its contract.`);
    }
  }

  /** The contract moved: a signed (or activated) one makes a prospect an active client; Sales hears about signatures. */
  async onContractStatus(contract?, status?, { action }: Record<string, any> = {}) {
    if (status === 'Active') {
      const client = await loopar.getDocument('Staffing Client', this.client, null, { ifNotFound: null });
      if (client?.status === 'Prospect') {
        client.status = 'Active';
        await client.save({ validate: false });
      }
    }
    if (action === 'Customer signed') await this.#notifyTeam(`Signed: ${contract.title}`, `The client signed contract ${contract.name}. The rates of ${this.name} are now active.`);
    if (action === 'Customer declined') await this.#notifyTeam(`Declined: ${contract.title}`, `The client declined contract ${contract.name} (rates ${this.name}). See its notes.`);
  }

  async #notifyTeam(subject?, text?) {
    const to = String(await setting('sales_notify_email', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!to.length) return;
    try {
      await loopar.mail.send({ to, subject, html: `<p>${String(text).replace(/</g, '&lt;')}</p>` });
    } catch (e) {
      console.warn('[rate agreement] notify failed:', e.message);
    }
  }

  /** Titles of some agreements: their contract's title. */
  async titlesFor(names?) {
    const rows = await loopar.db.getAll(AGREEMENT, ['name', 'contract'], { name: { [Op.in]: [...names] } });
    const contracts = rows.some((r) => r.contract)
      ? new Map<any, any>((await loopar.db.getAll(CONTRACT, ['name', 'title'], { name: { [Op.in]: rows.map((r) => r.contract).filter(Boolean) } })).map((c) => [c.name, c.title]))
      : new Map<any, any>();
    return Object.fromEntries(rows.map((r) => [r.name, contracts.get(r.contract) || r.name]));
  }

  async getValueDescriptive(name?) {
    return (await this.titlesFor([name]))[name];
  }
}
