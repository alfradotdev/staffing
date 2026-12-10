'use strict';

/*
 * What a client sees of the work done at its sites' stations (Staffing Unit
 * Events), as panels of the erp Workforce Dashboard (see apps/staffing/hr.ts
 * `portalPanels` and erp hr/workforce.js PANEL_KINDS): units finished, stage
 * moves, time per stage against the process targets, units still in process
 * (whatever day they came in) and those waiting too long for their next
 * stage, finished units per day of the week. Stages the system inferred for
 * a unit (not scanned) aren't counted as work.
 */

import { loopar, Op } from 'loopar';
import { num, round2, addDays, mondayOf, parseDate, parseDateTime, wallInstant, zone, today, childRows } from './utils.ts';

const isOn = (v?) => [1, '1', true, 'true'].includes(v);
const dbTime = (d?) => loopar.dateUtils.getDateTime(d, 'DB');

/** Sites of the clients of `customers` (only the one at `location` when given). */
export async function sitesOfCustomers(customers?, location = null) {
  const clients = await loopar.db.getAll('Staffing Client', ['name'], { customer: { [Op.in]: [...customers] } });
  if (!clients.length) return [];
  const sites = await loopar.db.getAll('Staffing Site', ['name', 'customer_address'], { client: { [Op.in]: clients.map((c) => c.name) } });
  return sites.filter((s) => !location || s.customer_address === location).map((s) => s.name);
}

/** Target minutes per stage of the processes `names`: Map "process|stage" → minutes. */
async function stageTargets(names?) {
  const targets = new Map<any, any>();
  for (const [name, stages] of await processStages(names)) {
    for (const row of stages) if (row.target) targets.set(`${name}|${row.stage}`, row.target);
  }
  return targets;
}

/** Stages of the processes `names`, in order: Map process → [{ stage, target, is_final }]. */
async function processStages(names?) {
  const out = new Map<any, any>();
  for (const name of [...new Set<any>(names.filter(Boolean))]) {
    const id = await loopar.db.getValue('Staffing Process', 'id', name, { ifNotFound: null });
    const rows = id ? await childRows('Staffing Process Stage', 'Staffing Process', id, ['stage', 'target_minutes', 'is_final']) : [];
    out.set(name, rows.map((r) => ({ stage: r.stage, target: num(r.target_minutes, null), is_final: isOn(r.is_final) })));
  }
  return out;
}

/** A unit waiting this long for its next stage, when that stage sets no target, counts as stopped. */
export const STOPPED_WITHOUT_TARGET_MINUTES = 60;

/**
 * Units at `stations` that haven't reached a final stage, whatever day they
 * came in: `{ open, stopped }`, where `stopped` are those waiting for their
 * next stage longer than its target (STOPPED_WITHOUT_TARGET_MINUTES when it
 * sets none), longest first.
 */
export async function openUnits(stations?, now = new Date()) {
  if (!stations.length) return { open: 0, stopped: [] };
  const byName = new Map<any, any>(stations.map((s) => [s.name, s]));
  const units = await loopar.db.getAll('Staffing Unit', ['name', 'current_stage', 'current_station', 'last_event_at'],
    { current_station: { [Op.in]: [...byName.keys()] } });
  const stages = await processStages(stations.map((s) => s.process));

  let open = 0;
  const stopped = [];
  for (const u of units) {
    const station = byName.get(u.current_station);
    const list = stages.get(station?.process) || [];
    const index = list.findIndex((s) => s.stage === u.current_stage);
    if (index < 0 || list[index].is_final) continue;
    open++;
    const since = parseDateTime(u.last_event_at);
    if (!since) continue;
    const next = list[index + 1];
    const limit = next?.target || STOPPED_WITHOUT_TARGET_MINUTES;
    const waiting = Math.floor((+now - +since) / 60000);
    if (waiting > limit) {
      stopped.push({ unit: u.name, stage: u.current_stage, station: station.station_name || station.name, next: next?.stage || '—', waiting, limit });
    }
  }
  stopped.sort((a, b) => b.waiting - a.waiting);
  return { open, stopped };
}

/** Panels of the production at the sites of `customers` on `date` (none when they have no station). */
export async function productionPanels({ customers, location = null, date = null, now = new Date() }: Record<string, any>) {
  await zone();
  date = date || today();
  const sites = await sitesOfCustomers(customers, location);
  if (!sites.length) return [];
  const stations = await loopar.db.getAll('Staffing Station', ['name', 'station_name', 'process'], { site: { [Op.in]: sites } });
  if (!stations.length) return [];

  const dayStart = wallInstant(date);
  const monday = mondayOf(date);
  const events = await loopar.db.getAll('Staffing Unit Event',
    ['unit', 'stage', 'process', 'event_at', 'is_final', 'minutes_since_previous', 'inferred'],
    { site: { [Op.in]: sites }, event_at: { [Op.gte]: dbTime(wallInstant(monday)) } });

  const at = (e?) => parseDateTime(e.event_at);
  // Stages the system recorded for a unit (not scanned) aren't work done.
  const upToNow = events.filter((e) => at(e) && at(e) <= now && !isOn(e.inferred));
  const todays = upToNow.filter((e) => at(e) >= dayStart);
  const inferredToday = events.filter((e) => isOn(e.inferred) && at(e) && at(e) >= dayStart && at(e) <= now).length;
  const targets = await stageTargets(todays.map((e) => e.process));

  // Per stage today: moves, average minutes since the unit's previous stage, against its target.
  const stages = new Map<any, any>();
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

  const finishedToday = new Set<any>(todays.filter((e) => isOn(e.is_final)).map((e) => e.unit));
  const { open, stopped } = await openUnits(stations, now);

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    const from = wallInstant(d);
    const to = wallInstant(addDays(d, 1));
    const units = new Set<any>(upToNow.filter((e) => isOn(e.is_final) && at(e) >= from && at(e) < to).map((e) => e.unit));
    return { label: parseDate(d).toLocaleDateString('en-US', { weekday: 'short' }), value: units.size, highlight: d === date };
  });

  const panels: any[] = [{
    kind: 'kpis',
    title: 'Vehicle operations',
    items: [
      { label: 'Units completed today', value: finishedToday.size },
      { label: 'Units in progress', value: open, hint: stopped.length ? `${stopped.length} waiting longer than target` : 'Not released yet' },
      { label: 'Stage moves today', value: todays.length, hint: inferredToday ? `${inferredToday} stage(s) not scanned` : undefined },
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

  if (stopped.length) {
    panels.push({
      kind: 'table',
      title: 'Units waiting longer than target',
      columns: [
        { key: 'unit', label: 'Unit' },
        { key: 'stage', label: 'At' },
        { key: 'station', label: 'Station' },
        { key: 'next', label: 'Next' },
        { key: 'waiting', label: 'Minutes waiting', numeric: true },
        { key: 'limit', label: 'Target', numeric: true },
      ],
      rows: stopped.slice(0, 15),
    });
  }

  panels.push({ kind: 'bars', title: 'Units completed this week', items: week });
  return panels;
}

const customerOfClient = new Map<any, any>(); // workspace|client -> customer

/** Customer of the client a station event belongs to (live dashboard updates). */
export async function customerOfEvent(row?) {
  const client = typeof row?.client === 'string' ? row.client : null;
  if (!client) return null;
  const key = `${loopar.tenantId}|${client}`;
  if (!customerOfClient.has(key)) {
    customerOfClient.set(key, await loopar.db.getValue('Staffing Client', 'customer', client, { ifNotFound: null }) || null);
  }
  return customerOfClient.get(key);
}
