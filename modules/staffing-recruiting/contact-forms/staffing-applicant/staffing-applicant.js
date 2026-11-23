'use strict';

import { ContactFormBase, loopar } from 'loopar';
import { ensureWorker } from '../../../staffing/shared/workers.js';

const APPLICANT = 'Staffing Applicant';

/**
 * An application received on the website: the form's answers, the agency's
 * own questions (requested role, driver's license, languages, background
 * check) and the anti-spam envelope.
 *
 * The hiring pipeline is the erp Job Applicant in `job_applicant`, opened
 * for every application that is not spam; this record is its generator: it
 * holds the offer back until the background check is Clear and, once the
 * applicant is hired, makes the new Employee a Staffing Worker.
 */
export default class StaffingApplicant extends ContactFormBase {
  constructor(props) {
    super(props);
  }

  /** New submissions go to the recruiting inbox of HR Settings when it is set. */
  async notificationRecipients() {
    const { hrSetting } = await loopar.api('HR Settings');
    const to = String(await hrSetting('recruiting_notify_email', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
    return to.length ? to : await super.notificationRecipients();
  }

  /** The options of the areas_of_interest slot (one per line). */
  #areaOptions() {
    const field = loopar.utils.fieldList(this.__ENTITY__.doc_structure).find((f) => f.data?.name === 'areas_of_interest');
    return String(field?.data?.options || '').split('\n').map((s) => s.trim()).filter(Boolean);
  }

  async beforeSave() {
    await super.beforeSave();
    // Comes from a public form: keep only the offered areas.
    const options = this.#areaOptions();
    this.areas_of_interest = String(this.areas_of_interest || '').split(',').map((s) => s.trim())
      .filter((a) => options.includes(a)).join(',') || null;
  }

  /** Every application that is not spam opens its Job Applicant (once). */
  async afterSave() {
    await super.afterSave?.();
    if (this.job_applicant || this.status === 'Spam') return;
    if (await loopar.db.getValue(APPLICANT, 'job_applicant', this.name, { ifNotFound: null })) return;

    const asked = [
      this.applying_for ? `Requested role: ${this.applying_for}` : null,
      this.areas_of_interest ? `Areas of interest: ${String(this.areas_of_interest).split(',').join(', ')}` : null,
    ].filter(Boolean).join('\n');
    const applicant = await loopar.newDocument('Job Applicant', {
      full_name: this.full_name, email: this.email, phone: this.phone,
      location: this.city_state, availability: this.availability,
      experience: this.experience, resume: this.resume || null,
      source: 'Website', notes: asked || null,
      generator_document: APPLICANT, generator_name: this.name,
    });
    await applicant.save({ validate: false });
    this.job_applicant = applicant.name;
    await loopar.db.setValue(APPLICANT, 'job_applicant', applicant.name, this.name);
  }

  /** Job Applicant: no offer before the background check is Clear. */
  async beforeApplicantStatus(applicant, stage) {
    if (stage === 'Offer' && this.background_check_status !== 'Clear') {
      loopar.throw(`The background check must be Clear before making an offer (website application ${this.name}).`);
    }
  }

  /** Job Applicant: once hired, its Employee is a Staffing Worker with what the application said. */
  async onApplicantStatus(applicant, stage) {
    if (stage !== 'Hired' || !applicant.employee) return;
    await ensureWorker(applicant.employee, {
      applicant: this.name,
      languages: this.languages || 'English',
      background_check_status: this.background_check_status === 'Clear' ? 'Clear' : 'Pending',
    });
  }
}
