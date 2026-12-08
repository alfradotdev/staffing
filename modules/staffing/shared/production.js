'use strict';

/*
 * What a client sees of the work done at its sites' stations (Staffing Unit
 * Events), as panels of the erp Workforce Dashboard (see apps/staffing/hr.js
 * `portalPanels` and erp hr/workforce.js PANEL_KINDS): units finished, stage
 * moves, time per stage against the process targets, finished units per
 * day of the week.
 */

import { loopar, Op } from 'loopar';
import { num, round2, addDays, mondayOf, parseDate, parseDateTime, wallInstant, zone, today, childRows } from './utils.js';

const isOn = (v) => [1, '1', true, 'true'].includes(v);
const dbTime = (d) => loopar.dateUtils.getDateTime(d, 'DB');

/** Sites of the clients of `customers` (only the one at `location` when given). */
export async function sitesOfCustomers(customers, location = null) {
  const clients = await loopar.db.getAll('Staffing Client', ['name'], { customer: { [Op.in]: [...customers] } });
  if (!clients.length) return [];
  const sites = await loopar.db.getAll('Staffing Site', ['name', 'customer_address'], { client: { [Op.in]: clients.map((c) => c.name) } });
  return sites.filter((s) => !location || s.customer_address === location).map((s) => s.name);
}

/** Target minutes per stage of the processes `names`: Map "process|stage" → minutes. */
async function stageTargets(names) {
  const targets = new Map();
  for (const name of [...new Set(names.filter(Boolean))]) {
    const id = await loopar.db.getValue('Staffing Process', 'id', name, { ifNotFound: null });
    for (const row of await childRows('Staffing Process Stage', 'Staffing Process', id, ['stage', 'target_minutes'])) {
      const target = num(row.target_minutes, null);
      if (target) targets.set(`${name}|${row.stage}`, target);
    }
  }
  return targets;
}

/** Panels of the production at the sites of `customers` on `date` (none when they have no station). */
export async function productionPanels({ customers, location = null, date = null, now = new Date() }) {
  await zone();
  date = date || today();
  const sites = await sitesOfCustomers(customers, location);
  if (!sites.length) return [];
  const stations = await loopar.db.getAll('Staffing Station', ['name'], { site: { [Op.in]: sites } });
  if (!stations.length) return [];

  const dayStart = wallInstant(date);
  const monday = mondayOf(date);
  const events = await loopar.db.getAll('Staffing Unit Event',
    ['unit', 'stage', 'process', 'event_at', 'is_final', 'minutes_since_previous'],
    { site: { [Op.in]: sites }, event_at: { [Op.gte]: dbTime(wallInstant(monday)) } });

  const at = (e) => parseDateTime(e.event_at);
  const upToNow = events.filter((e) => at(e) && at(e) <= now);
  const todays = upToNow.filter((e) => at(e) >= dayStart);
  const targets = await stageTargets(todays.map((e) => e.process));

  // Per stage today: moves, average minutes since the unit's previous stage, against its target.
  const stages = new Map();
  let timed = 0;
  let onTarget = 0;
  for (const e of todays) {
    const row = stages.get(e.stage) || { stage: e.stage, moves: 0, minutes: 0, timed: 0, target: targets.get(`${e.process}|${e.stage}`) || null };
    row.moves++;
    const minutes = num(e.minutes_since_previous, null);
    if (minutes !== null) {
      row.minutes += minutes;
      row.timed++;
      if (row.target) {
        timed++;
        if (minutes <= row.target) onTarget++;
      }
    }
    stages.set(e.stage, row);
  }

  const finishedToday = new Set(todays.filter((e) => isOn(e.is_final)).map((e) => e.unit));
  const touchedToday = new Set(todays.map((e) => e.unit));
  const inProgress = [...touchedToday].filter((u) => !finishedToday.has(u)).length;

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    const from = wallInstant(d);
    const to = wallInstant(addDays(d, 1));
    const units = new Set(upToNow.filter((e) => isOn(e.is_final) && at(e) >= from && at(e) < to).map((e) => e.unit));
    return { label: parseDate(d).toLocaleDateString('en-US', { weekday: 'short' }), value: units.size, highlight: d === date };
  });

  const panels = [{
    kind: 'kpis',
    title: 'Vehicle operations',
    items: [
      { label: 'Units completed today', value: finishedToday.size },
      { label: 'Units in progress', value: inProgress, hint: 'Started today, not finished' },
      { label: 'Stage moves today', value: todays.length },
      { label: 'Within target time', value: timed ? `${Math.round((onTarget / timed) * 100)}%` : '—', hint: timed ? `${onTarget}/${timed} timed moves` : 'No timed moves yet' },
    ],
  }];

  if (stages.size) {
    panels.push({
      kind: 'table',
      title: 'Production by stage today',
      columns: [
        { key: 'stage', label: 'Stage' },
        { key: 'moves', label: 'Units', numeric: true },
        { key: 'average', label: 'Avg. minutes', numeric: true },
        { key: 'target', label: 'Target', numeric: true },
      ],
      rows: [...stages.values()].map((s) => ({
        stage: s.stage,
        moves: s.moves,
        average: s.timed ? round2(s.minutes / s.timed) : '—',
        target: s.target ?? '—',
      })),
    });
  }

  panels.push({ kind: 'bars', title: 'Units completed this week', items: week });
  return panels;
}

const customerOfClient = new Map(); // workspace|client -> customer

/** Customer of the client a station event belongs to (live dashboard updates). */
export async function customerOfEvent(row) {
  const client = typeof row?.client === 'string' ? row.client : null;
  if (!client) return null;
  const key = `${loopar.tenantId}|${client}`;
  if (!customerOfClient.has(key)) {
    customerOfClient.set(key, await loopar.db.getValue('Staffing Client', 'customer', client, { ifNotFound: null }) || null);
  }
  return customerOfClient.get(key);
}
