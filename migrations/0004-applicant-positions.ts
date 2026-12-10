'use strict';

/**
 * Website applications pick vacancies (1.27.0): the static "Areas of
 * interest" became `job_openings`, the open, published erp Job Openings the
 * applicant applies for. Old areas can't be mapped to openings; they are
 * already in the notes of each application's Job Applicant, so they are only
 * kept where there is none (spam, or not yet opened): appended to the
 * relevant experience. Then the old column goes.
 */
export const description = 'Staffing Applicant: areas of interest → positions (Job Openings)';

const APPLICANT = 'Staffing Applicant';

export async function up({ db, knex, migrate, log }: Record<string, any>) {
  if (!(await migrate.hasColumn(APPLICANT, 'areas_of_interest'))) return;

  const rows = await knex(APPLICANT)
    .whereNotNull('areas_of_interest').whereNot('areas_of_interest', '')
    .where((q) => q.whereNull('job_applicant').orWhere('job_applicant', ''))
    .select('name', 'areas_of_interest', 'experience');

  for (const row of rows) {
    const areas = `Areas of interest: ${String(row.areas_of_interest).split(',').map((s) => s.trim()).filter(Boolean).join(', ')}`;
    const experience = [row.experience, areas].filter(Boolean).join('\n\n');
    await knex(APPLICANT).where({ name: row.name }).update({ experience });
  }
  log(`${rows.length} application(s) without a Job Applicant kept their areas in the experience`);

  await db.dropOrphanColumn(APPLICANT, 'areas_of_interest');
}
