'use strict';

import { ContactFormBase, loopar, Op } from 'loopar';
import { createClient, findClientByCompany } from '../../../staffing/shared/clients.ts';
import { setting } from '../../../staffing/shared/utils.ts';
import type definition from './staffing-inquiry.def.ts';

/** `services` is stored as comma-separated Service names. */
const splitNames = (v?) => String(v || '').split(',').map(s => s.trim()).filter(Boolean);

export default interface StaffingInquiry extends FieldsOf<typeof definition, ContactFormOwnFields> {}
declare global { interface LooparDocuments extends Record<(typeof definition)["name"], StaffingInquiry> {} }

export default class StaffingInquiry extends ContactFormBase {
  /** Model methods the workflow may run (see Workflow: Staffing Inquiry). */
  static workflowMethods = ['createOpportunity'];

  constructor(props) {
    super(props);
  }


  /** New submissions go to the sales inbox of Staffing Settings when it is set. */
  async notificationRecipients() {
    const to = String(await setting('sales_notify_email', '') || '').split(',').map(s => s.trim()).filter(Boolean);
    return to.length ? to : await super.notificationRecipients();
  }

  async beforeSave() {
    await super.beforeSave();
    // Keep only published services (the field comes from a public form). Not
    // filtered by app: the site that shows the services is a separate app.
    const wanted = splitNames(this.services);
    const valid = wanted.length
      ? await loopar.db.getAll('Service', ['name'], { name: { [Op.in]: wanted }, published: 1 })
      : [];
    const ok = new Set<any>(valid.map(r => r.name));
    this.services = wanted.filter(n => ok.has(n)).join(',') || null;
  }

  /**
   * Opportunity lines for the requested services: one per active position
   * linked to each service. The headcount goes on the line when there is
   * only one; otherwise Sales splits it.
   */
  async #proposedLines() {
    const services = splitNames(this.services);
    if (!services.length) return [];
    // The active Job Positions the website offers under those services.
    const positions = await loopar.db.getAll('Job Position', ['name'], { service: { [Op.in]: services }, active: 1 });
    const headcount = parseInt(this.headcount) || 0;
    return positions.map(({ name }: Record<string, any>) => ({
      position: name,
      headcount: positions.length === 1 && headcount > 0 ? headcount : 1,
      hours_per_week: 40,
    }));
  }

  async #serviceTitles() {
    const names = splitNames(this.services);
    if (!names.length) return [];
    const rows = await loopar.db.getAll('Service', ['name', 'title'], { name: { [Op.in]: names } });
    // "Other" is the form's own option, not a Service record.
    return [...rows.map(r => r.title), ...(names.includes('Other') ? ['Other'] : [])];
  }

  /**
   * Client whose Customer has this company name, or a new Prospect: its
   * Customer (type Company) gets the sender as primary contact.
   */
  async #findOrCreateClient() {
    const company = String(this.company_name || '').trim();
    const existing = await findClientByCompany(company);
    if (existing) return existing;

    return await createClient({
      customer: {
        customer_name: company,
        email: this.email,
        phone: this.phone,
      },
      contact: {
        full_name: this.contact_name,
        job_title: this.job_title,
        email: this.email,
        phone: this.phone,
      },
      client: {
        status: 'Prospect',
        notes: `Created from website inquiry ${this.name}.`,
      },
    });
  }

  /**
   * Workflow method of the Create opportunity transition: creates the
   * Staffing Opportunity with its erp Opportunity (and the client, if new) and links it.
   */
  async createOpportunity() {
    const navigate = (name?) => ({ opportunity: name, navigate: `/desk/Staffing Opportunity/update?name=${encodeURIComponent(name)}` });
    if (this.opportunity) return navigate(this.opportunity);

    const titles = await this.#serviceTitles();
    const details = [
      titles.length && `Services: ${titles.join(', ')}`,
      this.industry && `Industry: ${this.industry}`,
      this.service_model && `Service model: ${this.service_model}`,
      this.estimated_need && `Estimated need: ${this.estimated_need}`,
      this.timeline && `Timeline: ${this.timeline}`,
      this.preferred_contact_method && `Preferred contact: ${this.preferred_contact_method}`,
      this.location && `Location: ${this.location}`,
      this.headcount && `Headcount: ${this.headcount}`,
      this.start_date && `Expected start: ${this.start_date}`,
    ].filter(Boolean).concat(this.message ? ['', this.message] : []).join('\n');

    const opportunity = await loopar.newDocument('Staffing Opportunity', {
      client: await this.#findOrCreateClient(),
      expected_start: this.start_date || null,
      inquiry: this.name,
      lines: await this.#proposedLines(),
    });
    // The deal itself (title, source, owner, notes) is its erp Opportunity.
    opportunity.opportunityDefaults = {
      title: [this.company_name, titles.length === 1 ? titles[0] : titles.length ? 'Multiple services' : null]
        .filter(Boolean).join(' — '),
      source: 'Website',
      owner: loopar.auth.user() || null,
      notes: details,
    };
    await opportunity.save();

    this.opportunity = opportunity.name;
    this.status = 'Read';
    return navigate(opportunity.name);
  }
}
