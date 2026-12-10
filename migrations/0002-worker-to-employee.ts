'use strict';

/**
 * The badge and the screening are the employee's (1.26.0): the erp Employee
 * holds the badge stations scan, and the agency's screening is a set of erp
 * requirements to work (Employee Document Types I-9, Background check, Drug
 * test). A worker's badge code becomes its employee's (printed badges keep
 * working); each screening status becomes an Employee Document — Clear: on
 * record (Valid); Pending / Not Clear: pending; Not Required: none. The old
 * columns go once every worker is moved.
 */
export const description = 'Staffing Worker: badge and screening → the erp Employee';

const WORKER = 'Staffing Worker';
const SCREENING = { i9_status: 'I-9 (Form)', background_check_status: 'Background check', drug_test_status: 'Drug test' };
const TYPES = [
  { name: 'I-9 (Form)', required_to_work: 1, description: 'US employment eligibility verification (Form I-9), completed before the first day of work.' },
  { name: 'Background check', required_to_work: 1, description: 'Clear background check from the screening provider (results stay with the provider).' },
  { name: 'Drug test', required_to_work: 0, description: 'Drug test, when a client asks for it (turn on "Required to work", or list the positions).' },
];

export async function up({ loopar, db, knex, migrate, log }: Record<string, any>) {
  const columns = [];
  for (const column of ['badge_code', ...Object.keys(SCREENING)]) {
    if (await migrate.hasColumn(WORKER, column)) columns.push(column);
  }
  if (!columns.length) return;

  // Only the arguments of up() are used: a migration doesn't depend on app
  // code that keeps changing after it ships. The types as staffing 1.26.0
  // installs them (created when missing).
  for (const type of TYPES) {
    if (await knex('Employee Document Type').where({ name: type.name }).first('id')) continue;
    const doc = await loopar.newDocument('Employee Document Type', { ...type, active: 1 });
    doc.name = type.name;
    await doc.save();
  }
  const today = new Date().toISOString().slice(0, 10);

  let badges = 0;
  let documents = 0;
  let failed = 0;
  for (const worker of await knex(WORKER).select('name', 'employee', ...columns)) {
    const employee = worker.employee || worker.name;
    if (!(await knex('Employee').where({ name: employee }).first('id'))) continue;
    try {
      // The printed badge keeps working: the employee takes the worker's code.
      const code = String(worker.badge_code || '').trim().toUpperCase();
      if (code) {
        const holder = await knex('Employee').where({ badge_code: code }).first('name');
        if (!holder || holder.name === employee) {
          await knex('Employee').where({ name: employee }).update({ badge_code: code });
          badges++;
        } else {
          log(`badge ${code} of worker ${worker.name} is already ${holder.name}'s: ${employee} keeps its own`);
        }
      }

      for (const [column, type] of Object.entries(SCREENING)) {
        const status = String(worker[column] || '').trim();
        if (!columns.includes(column) || !status || status === 'Not Required') continue;
        if (await knex('Employee Document').where({ employee, document_type: type }).first('id')) continue;
        const doc = await loopar.newDocument('Employee Document', {
          employee,
          document_type: type,
          issued_on: status === 'Clear' ? today : null,
          notes: `From the Staffing Worker record (${status}).`,
        });
        await doc.save();
        documents++;
      }
    } catch (error) {
      failed++;
      log(`worker ${worker.name}: ${error?.message || error}`);
    }
  }
  log(`${badges} badge(s) and ${documents} screening document(s) moved to employees`);

  if (failed) {
    log(`${failed} worker(s) not moved: the old columns stay; fix them and update again`);
    return;
  }
  for (const column of columns) await db.dropOrphanColumn(WORKER, column);
}
