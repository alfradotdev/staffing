'use strict';

/**
 * Stations record one stage (1.21.0): `stages` (a comma-separated list, empty
 * meaning every stage) becomes `stage`. A station keeps the first stage of
 * its list; one that listed none, the first stage of its process. The old
 * column goes once every station has its stage.
 */
export const description = 'Staffing Station: stages → stage (one stage per station)';

const STATION = 'Staffing Station';

export async function up({ db, knex, migrate, log }: Record<string, any>) {
  if (!(await migrate.hasColumn(STATION, 'stages'))) return;

  const processes = await knex('Staffing Process').select('id', 'name');
  const stagesOf = new Map<any, any>();
  for (const p of processes) {
    const rows = await knex('Staffing Process Stage').where({ parent_document: 'Staffing Process', parent_id: p.id })
      .orderBy([{ column: '__position__', order: 'asc' }, { column: 'id', order: 'asc' }]).select('stage');
    stagesOf.set(p.name, rows.map((r) => String(r.stage || '').trim()).filter(Boolean));
  }

  let moved = 0;
  for (const station of await knex(STATION).select('id', 'name', 'process', 'stages', 'stage')) {
    if (String(station.stage || '').trim()) continue;
    const known = stagesOf.get(station.process) || [];
    const listed = String(station.stages || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const stage = known.find((s) => listed.includes(s.toLowerCase())) || known[0] || null;
    if (!stage) continue;
    await knex(STATION).where({ id: station.id }).update({ stage });
    moved++;
  }
  log(`${moved} station(s) set to one stage`);

  const missing = await knex(STATION).where((q) => q.whereNull('stage').orWhere('stage', '')).count({ n: 'id' }).first();
  if (Number(missing?.n || 0) === 0) await db.dropOrphanColumn(STATION, 'stages');
  else log(`${missing.n} station(s) without a stage keep the old column; set their stage and update again`);
}
