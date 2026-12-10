'use strict';

/**
 * A site is Active unless set otherwise (1.26.1): sites saved before without
 * a status become Active.
 */
export const description = 'Staffing Site: empty status → Active';

export async function up({ knex, log }: Record<string, any>) {
  const changed = await knex('Staffing Site').where((q) => q.whereNull('status').orWhere('status', '')).update({ status: 'Active' });
  log(`${changed} site(s) set to Active`);
}
