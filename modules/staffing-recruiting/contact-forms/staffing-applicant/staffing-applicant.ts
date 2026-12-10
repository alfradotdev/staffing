'use strict';

import { ContactFormBase, loopar } from 'loopar';
import { ensureWorker } from '../../../staffing/shared/workers.ts';
import { recordPassed, BACKGROUND_CHECK } from '../../../staffing/shared/requirements.ts';
import type definition from './staffing-applicant.def.ts';

const APPLICANT = 'Staffing Applicant';
const splitNames = (v?) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const publishedOpenings = async () => (await loopar.api('Job Opening')).publishedOpenings(['name', 'title']);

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
export default interface StaffingApplicant extends FieldsOf<typeof definition, ContactFormOwnFields> {}
declare global { interface LooparDocuments extends Record<(typeof definition)["name"], StaffingApplicant> {} }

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

  /**
   * The website form takes applications only while there are vacancies: the
   * open, published erp Job Openings, which are also the positions it offers.
   */
  async publicForm() {
    const openings = await publishedOpenings();
    return { open: openings.length > 0, openings };
  }

  /** A website application picks at least one of the vacancies offered now. */
  async validateSubmission() {
    const offered = (await publishedOpenings()).map((o) => o.name);
    const picked = splitNames(this.job_openings).filter((n) => offered.includes(n));
    if (!picked.length) loopar.throw('Pick at least one position you are applying for.');
    this.job_openings = picked.join(',');
  }

  async beforeSave() {
    await super.beforeSave();
    // Only Job Openings that exist (staff may keep ones closed since).
    const names = splitNames(this.job_openings);
    const existing = names.length
      ? (await loopar.db.qx()('Job Opening').whereIn('name', names).select('name')).map((r) => r.name)
      : [];
    this.job_openings = names.filter((n) => existing.includes(n)).join(',') || null;
  }

  /** Every application that is not spam opens its Job Applicant (once). */
  async afterSave() {
    if (this.job_applicant || this.status === 'Spam') return;
    if (await loopar.db.getValue(APPLICANT, 'job_applicant', this.name, { ifNotFound: null })) return;

    // The pipeline follows the first position picked; every pick is in the notes.
    const picked = splitNames(this.job_openings);
    const positions = picked.length
      ? (await loopar.db.qx()('Job Opening').whereIn('name', picked).select('name', 'title'))
        .sort((a, b) => picked.indexOf(a.name) - picked.indexOf(b.name))
      : [];
    const asked = [
      this.applying_for ? `Requested role: ${this.applying_for}` : null,
      positions.length ? `Positions: ${positions.map((p) => p.title || p.name).join(', ')}` : null,
    ].filter(Boolean).join('\n');
    const applicant = await loopar.newDocument('Job Applicant', {
      full_name: this.full_name, email: this.email, phone: this.phone,
      location: this.city_state, availability: this.availability,
      experience: this.experience, resume: this.resume || null,
      job_opening: positions[0]?.name || null,
      source: 'Website', notes: asked || null,
      generator_document: APPLICANT, generator_name: this.name,
    });
    await applicant.save({ validate: false });
    this.job_applicant = applicant.name;
    await loopar.db.setValue(APPLICANT, 'job_applicant', applicant.name, this.name);
  }

  /** Job Applicant: no offer before the background check is Clear. */
  async beforeApplicantStatus(applicant?, stage?) {
    if (stage === 'Offer' && this.background_check_status !== 'Clear') {
      loopar.throw(`The background check must be Clear before making an offer (website application ${this.name}).`);
    }
  }

  /**
   * Job Applicant: once hired, its Employee is a Staffing Worker with what
   * the application said, and a Clear background check is on record as the
   * employee's requirement to work (erp Employee Document).
   */
  async onApplicantStatus(applicant?, stage?) {
    if (stage !== 'Hired' || !applicant.employee) return;
    await ensureWorker(applicant.employee, {
      applicant: this.name,
      languages: this.languages || 'English',
    });
    if (this.background_check_status === 'Clear') {
      await recordPassed(applicant.employee, BACKGROUND_CHECK, `Clear on website application ${this.name}.`);
    }
  }
}
