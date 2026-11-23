'use strict';

/*
 * One-time migration (1.16.0): the sales pipeline moved to the erp.
 *
 * Every Staffing Opportunity gets its erp Opportunity with the same code:
 * title, stage ("Site Visit" is "Qualified" there), owner, source,
 * probability, next step, lost reason and notes move to it; its customer is
 * the client's and its expected value the weekly value of the requested
 * staff. The staffing record keeps the client, site, expected start and
 * lines.
 *
 * The old columns survive the schema update as orphans, so they are read
 * here; they and the old workflow are removed only when nothing failed.
 * Idempotent.
 */

import { loopar } from 'loopar';

const STAFFING = 'Staffing Opportunity';
const OLD = ['title', 'stage', 'owner', 'source', 'probability', 'next_step', 'next_step_date', 'lost_reason', 'notes'];
const STAGES = { 'Site Visit': 'Qualified' };
const VALID = ['New', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Lost'];
const q = () => loopar.db.qx();
const has = async (table, column = null) => (await q().schema.hasTable(table)) && (!column || await q().schema.hasColumn(table, column));
const text = (v) => { const s = String(v ?? '').trim(); return s || null; };
const day = (v) => (v ? (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10) : null);

export async function moveOpportunitiesToErp() {
  try {
    if (!(await has(STAFFING, 'stage')) || !loopar.getRef('Opportunity', false)) return;
    const columns = [];
    for (const column of OLD) if (await has(STAFFING, column)) columns.push(column);

    let failed = 0;
    for (const row of await q()(STAFFING).select('id', 'name', 'client', 'opportunity', 'estimated_weekly_value', ...columns)) {
      if (row.opportunity) continue;
      try {
        await loopar.db.withTransaction(async () => {
          if (!(await q()('Opportunity').where({ name: row.name }).first('id'))) {
            const customer = row.client ? await loopar.db.getValue('Staffing Client', 'customer', row.client, { ifNotFound: null }) : null;
            const title = text(row.title) || row.name;
            const stage = STAGES[row.stage] || (VALID.includes(row.stage) ? row.stage : 'New');
            const deal = await loopar.newDocument('Opportunity', {
              name: row.name, title, customer: customer || null, prospect_name: customer ? null : title,
              owner: text(row.owner), source: text(row.source), probability: row.probability ?? null,
              next_step: text(row.next_step), next_step_date: day(row.next_step_date), notes: text(row.notes),
              expected_value: row.estimated_weekly_value ?? 0, value_period: 'Per week',
              generator_document: STAFFING, generator_name: row.name,
            });
            deal.__KEEP_NAME__ = true;
            await deal.save({ validate: false });
            // As it was: a new record starts in the first stage.
            await q()('Opportunity').where({ name: row.name }).update({ stage, lost_reason: stage === 'Lost' ? text(row.lost_reason) : null });
          }
          await q()(STAFFING).where({ id: row.id }).update({ opportunity: row.name });
        });
      } catch (e) {
        failed++;
        console.error(`[staffing] opportunity ${row.name} not moved to an erp Opportunity:`, e.message);
      }
    }
    if (failed) return;

    for (const column of columns) await loopar.db.dropOrphanColumn(STAFFING, column);
    if (await has('Workflow')) {
      // Names matched in JS: MySQL compares case-insensitively.
      const ids = (await q()('Workflow').select('id', 'name')).filter((w) => w.name === STAFFING).map((w) => w.id);
      if (ids.length) {
        for (const child of ['Workflow State', 'Workflow Transition']) {
          if (await has(child)) await q()(child).where({ parent_document: 'Workflow' }).whereIn('parent_id', ids).delete();
        }
        await q()('Workflow').whereIn('id', ids).delete();
      }
    }
  } catch (e) {
    console.error('[staffing] moving the opportunities to erp failed:', e.message);
  }
}
