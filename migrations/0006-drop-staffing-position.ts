'use strict';

/**
 * Staffing Position is gone (1.29.0): what it still held, the website service
 * a position is sold under, is the erp Job Position's `service` now, and the
 * rate lines, opportunity lines and processes link the Job Position (same
 * names, so their values stay). The update already removed the entity's
 * records; this moves the services and drops its table.
 * Needs erp 1.42.0 (Job Position Website service).
 */
export const description = 'Staffing Position → Job Position website service; drop the staffing position table';

const STAFFING = 'Staffing Position';
const POSITION = 'Job Position';

export async function up({ knex, migrate, log }: Record<string, any>) {
  if (!(await knex.schema.hasTable(STAFFING))) return;
  if (!(await migrate.hasColumn(POSITION, 'service'))) {
    throw new Error('Update erp to 1.42.0 or later first (Job Position Website service).');
  }

  let moved = 0;
  if (await migrate.hasColumn(STAFFING, 'service')) {
    for (const row of await knex(STAFFING).whereNotNull('service').whereNot('service', '').select('name', 'job_position', 'service')) {
      const position = row.job_position || row.name;
      // A service set on the Job Position since is kept.
      moved += await knex(POSITION).where({ name: position })
        .where((q) => q.whereNull('service').orWhere('service', ''))
        .update({ service: row.service });
    }
  }
  log(`${moved} position(s) took their website service`);

  await knex.schema.dropTable(STAFFING);
}
