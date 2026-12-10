'use strict';

/*
 * What the agency asks of its people before they work, as erp requirements
 * to work (Employee Document Types marked Required to work, hr/compliance.js):
 * US employment law and the agency's screening. The erp knows none of them;
 * staffing installs them as records (once: the admin may change them).
 */

import { loopar } from 'loopar';
import { today } from './utils.ts';

export const I9 = 'I-9 (Form)';
export const BACKGROUND_CHECK = 'Background check';
export const DRUG_TEST = 'Drug test';

export const STAFFING_REQUIREMENTS = [
  { name: I9, required_to_work: 1, description: 'US employment eligibility verification (Form I-9), completed before the first day of work.' },
  { name: BACKGROUND_CHECK, required_to_work: 1, description: 'Clear background check from the screening provider (results stay with the provider).' },
  { name: DRUG_TEST, required_to_work: 0, description: 'Drug test, when a client asks for it (turn on "Required to work", or add it to the Required documents of the positions).' },
];

/** The agency's requirement types, created when missing (existing ones are left as the admin set them). */
export async function ensureRequirementTypes() {
  for (const type of STAFFING_REQUIREMENTS) {
    if (await loopar.db.count('Employee Document Type', { name: type.name })) continue;
    const doc = await loopar.newDocument('Employee Document Type', { ...type, active: 1 });
    await doc.save();
  }
}

/**
 * Records that `employee` passed the requirement `type` (a Valid document
 * dated today), unless they already hold one.
 */
export async function recordPassed(employee?, type?, notes = null) {
  if (!employee || !(await loopar.db.count('Employee Document Type', { name: type }))) return null;
  if (await loopar.db.count('Employee Document', { employee, document_type: type })) return null;
  const doc = await loopar.newDocument('Employee Document', { employee, document_type: type, issued_on: today(), notes });
  await doc.save();
  return doc.name;
}
