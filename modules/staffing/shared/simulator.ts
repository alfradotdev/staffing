'use strict';

/*
 * Activity simulator — DEVELOPMENT ONLY.
 *
 * Feeds a workspace with the activity a real client site would produce, so
 * the clients' Workforce Dashboard (and the desk) can be tried without
 * phones or kiosks: a demo client ("Simulated Rentals") with one location,
 * workers, a car-wash line (one station per stage) and, for every day of the
 * current week up to now, its shifts, check-ins/outs and the units processed
 * at its stations.
 *
 * It follows the real clock: each run adds what happened since the last
 * one (arrivals, departures, stage moves), so a dashboard left open keeps
 * changing. Runs are idempotent — every time and every lateness comes from
 * a hash of the day, the shift and the worker.
 *
 * Off unless the workspace's sites/<workspace>/config.json has
 * `"staffingSimulator": true` (or the core runs with
 * STAFFING_SIMULATOR=<workspace>[,…] / "all"), and never when NODE_ENV is
 * production. The scheduled job (apps/staffing/jobs.ts) runs it every minute.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { loopar, Op } from 'loopar';
import { addDays, mondayOf, parseDateTime, toRows, round2, today, dayOf, wallInstant, zone } from './utils.ts';
import { createClient, clientCustomerName } from './clients.ts';
import { ensureWorker } from './workers.ts';
import { ensureRequirementTypes, recordPassed, STAFFING_REQUIREMENTS } from './requirements.ts';

export const DEMO = Object.freeze({
  company: 'Simulated Rentals',
  email: 'ops@simulated-rentals.test',
  location: 'Simulated Rental Center',
  process: 'Simulated Car Wash',
  station: 'Wash Bay',
});

const POSITIONS = [
  { name: 'Lot Porter', pay: 16, bill: 26, people: ['Marcus Hill', 'Jasmine Reed', 'Carlos Ruiz', 'Tyler Grant', 'Nia Johnson'] },
  { name: 'Car Wash Attendant', pay: 15.5, bill: 24.5, people: ['Maria Gonzalez', 'Kevin Tran', 'Rosa Diaz', 'Jamal Carter', 'Sofia Herrera', 'Ethan Moore', 'Grace Kim', 'Victor Santos', 'Lena Fischer'] },
  { name: 'Shuttle Driver', pay: 18, bill: 29, people: ['Ana Torres', 'DeShawn Price', 'Luis Mejia'] },
];

/** The day's shifts: position, times and the indexes of its workers (one seat stays open). */
const SHIFTS = [
  { key: 'porters-am', position: 'Lot Porter', start: '06:00:00', end: '14:30:00', headcount: 4, workers: [0, 1, 2, 3] },
  { key: 'wash-am', position: 'Car Wash Attendant', start: '06:00:00', end: '14:30:00', headcount: 4, workers: [0, 1, 2, 3] },
  { key: 'drivers', position: 'Shuttle Driver', start: '07:00:00', end: '15:30:00', headcount: 3, workers: [0, 1, 2] },
  { key: 'wash-pm', position: 'Car Wash Attendant', start: '14:00:00', end: '22:30:00', headcount: 3, workers: [4, 5, 6] },
  { key: 'porters-pm', position: 'Lot Porter', start: '14:00:00', end: '22:30:00', headcount: 2, workers: [4] },
  // Overnight: the site never goes quiet, so a dashboard opened at night still moves.
  { key: 'wash-night', position: 'Car Wash Attendant', start: '22:00:00', end: '06:30:00', headcount: 2, workers: [7, 8] },
];

const STAGES = [
  { stage: 'Check-in', target: 4 },
  { stage: 'Wash', target: 8 },
  { stage: 'Detail', target: 14 },
  { stage: 'Final inspection', target: 5, final: true },
];

const MIN = 60000;

/** Whether the simulator may run in this workspace. */
export function simulatorEnabled(tenant = loopar.tenantId) {
  if (process.env.NODE_ENV === 'production') return false;
  const list = String(process.env.STAFFING_SIMULATOR || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (list.includes('all') || (tenant != null && list.includes(String(tenant)))) return true;
  return tenant != null && siteConfig(tenant).staffingSimulator === true;
}

/** sites/<tenant>/config.json ({} when missing or unreadable). */
function siteConfig(tenant?) {
  try {
    return JSON.parse(fs.readFileSync(path.join(loopar.pathRoot, 'sites', String(tenant), 'config.json'), 'utf8')) || {};
  } catch {
    return {};
  }
}

/** Stable number in [0, 1) for `key`. */
const rand = (key?) => crypto.createHash('sha1').update(String(key)).digest().readUInt32BE(0) / 2 ** 32;
const between = (key?, min?, max?) => min + rand(key) * (max - min);

/* --------------------------------------------------------------- setup */

async function keep(entity?, data?) {
  const doc = await loopar.newDocument(entity, data);
  doc.__KEEP_NAME__ = true;
  await doc.save();
  return doc.name;
}

const emailOf = (person?) => `${person.toLowerCase().replace(/[^a-z]+/g, '.')}@simulated-rentals.test`;

/** The demo client, its location, positions, station and workers (created once). */
export async function ensureDemo() {
  await zone();
  let created = false;
  let [customer] = await loopar.db.getAll('Customer', ['name'], { customer_name: DEMO.company });
  let [client] = customer ? await loopar.db.getAll('Staffing Client', ['name'], { customer: customer.name }) : [];
  if (!client) {
    const name = await createClient({
      customer: { customer_name: DEMO.company, email: DEMO.email, city: 'College Park', state: 'GA' },
      client: { status: 'Active', industry: 'Car Rental' },
    });
    client = { name };
    created = true;
  }
  customer = await clientCustomerName(client.name);

  let [site] = await loopar.db.getAll('Staffing Site', ['name', 'customer_address'], { client: client.name });
  if (!site) {
    const { createAddress } = await loopar.api('Customer Address');
    const location = await createAddress({
      customer, title: DEMO.location, address_type: 'Service Location', active: 1,
      address: '2200 Rental Car Center Pkwy', city: 'College Park', state: 'GA', zip_code: '30337', country: 'United States',
      latitude: 33.6407, longitude: -84.4277, geofence_radius_m: 150,
    });
    const doc = await loopar.newDocument('Staffing Site', { customer_address: location, client: client.name, status: 'Active' });
    await doc.save();
    site = { name: doc.name, customer_address: location };
  }

  for (const p of POSITIONS) {
    // The billing item's price is the position's default bill rate.
    if (!await loopar.db.getRow('Item', p.name, ['name'], { ifNotFound: null }).catch(() => null)) {
      await keep('Item', { name: p.name, item_name: p.name, item_type: 'Service', rate: p.bill });
    }
    const position = await loopar.db.getRow('Job Position', p.name, ['name', 'item'], { ifNotFound: null }).catch(() => null);
    if (!position) {
      await keep('Job Position', { name: p.name, default_pay_rate: p.pay, item: p.name, active: 1 });
    } else if (!position.item) {
      await loopar.db.setValue('Job Position', 'item', p.name, p.name);
    }
  }

  if (!await loopar.db.getRow('Staffing Process', DEMO.process, ['name'], { ifNotFound: null }).catch(() => null)) {
    await keep('Staffing Process', {
      name: DEMO.process, position: 'Car Wash Attendant', active: 1,
      description: 'Demo process of the activity simulator.',
      stages: STAGES.map((s) => ({ stage: s.stage, target_minutes: s.target, is_final: s.final ? 1 : 0 })),
    });
  }

  // One station per stage, as on a real site (each records its own stage).
  const stations: Record<string, any> = {};
  const existing = await loopar.db.getAll('Staffing Station', ['name', 'stage'], { site: site.name, process: DEMO.process });
  for (const s of STAGES) {
    let station = existing.find((e) => e.stage === s.stage);
    if (!station) {
      const doc = await loopar.newDocument('Staffing Station', {
        station_name: `${DEMO.station} · ${s.stage}`, site: site.name, process: DEMO.process, stage: s.stage, active: 1, require_clock_in: 0,
      });
      await doc.save();
      station = { name: doc.name };
    }
    stations[s.stage] = station.name;
  }

  await ensureRequirementTypes();
  const { createEmployee } = await loopar.api('Employee');
  const workers: Record<string, any> = {};
  for (const p of POSITIONS) {
    workers[p.name] = [];
    for (const person of p.people) {
      const email = emailOf(person);
      let [employee] = await loopar.db.getAll('Employee', ['name'], { email });
      const name = employee?.name || await createEmployee({
        full_name: person, email, status: 'Active', employment_type: 'Full-time',
        hire_date: addDays(today(), -60), positions: [{ job_position: p.name }],
      });
      await ensureWorker(name, { home_site: site.name, languages: 'English' });
      // Demo people hold what the agency requires to work.
      for (const type of STAFFING_REQUIREMENTS.filter((r) => r.required_to_work)) await recordPassed(name, type.name, 'Demo');
      workers[p.name].push(name);
    }
  }

  return { created, client: client.name, customer, site: site.name, location: site.customer_address, stations, workers };
}

/* -------------------------------------------------------------- shifts */

/** Shifts that, most days, have one late arrival or one absence (so the board has some to show). */
const LATE_PRONE = { drivers: 0.7, 'porters-am': 0.45, 'wash-pm': 0.4 };
const ABSENCE_PRONE = { 'wash-am': 0.3, 'porters-pm': 0.25 };

/** When the worker of seat `slot` arrives and leaves (or never comes). */
function seatPlan(date?, key?, employee?, window?, slot = 0, seats = 1) {
  const seed = `${date}|${key}|${employee}`;
  const picked = Math.floor(rand(`${date}|${key}|slot`) * seats) === slot;
  const r = rand(seed);
  if (r < 0.03 || (picked && rand(`${date}|${key}|absent`) < (ABSENCE_PRONE[key] || 0))) return { noShow: true };
  const late = r < 0.1 || (picked && rand(`${date}|${key}|late`) < (LATE_PRONE[key] || 0));
  const inAt = new Date(window.start.getTime() + (late ? between(`${seed}|late`, 9, 32) : between(`${seed}|in`, -14, 3)) * MIN);
  const outAt = new Date(window.end.getTime() + between(`${seed}|out`, -6, 12) * MIN);
  return { noShow: false, inAt, outAt };
}

/** The demo shifts of `date` (each one created once). */
async function ensureShifts(demo?, date?) {
  const existing = await loopar.db.getAll('Shift', ['notes'], { location: demo.location, shift_date: date });
  const made = new Set<any>(existing.map((row) => /Simulated \(([^)]+)\)/.exec(row.notes || '')?.[1]).filter(Boolean));
  for (const s of SHIFTS) {
    if (made.has(s.key)) continue;
    const people = demo.workers[s.position];
    const doc = await loopar.newDocument('Shift', {
      job_position: s.position, location: demo.location, shift_date: date,
      start_time: s.start, end_time: s.end, break_minutes: 30, headcount: s.headcount,
      notes: `Simulated (${s.key})`,
      assignments: s.workers.map((i) => ({ employee: people[i], status: 'Confirmed' })),
    });
    await doc.save();
  }
}

/** Check-ins, check-outs and no-shows of `date` that happened by `now`. Returns how many seats changed. */
async function advanceSeats(demo?, date?, now?) {
  const { shiftWindow } = await loopar.api('Shift');
  let changed = 0;
  const shifts = await loopar.db.getAll('Shift', ['name', 'notes'], { location: demo.location, shift_date: date, status: { [Op.ne]: 'Cancelled' } });
  for (const row of shifts) {
    const key = /Simulated \(([^)]+)\)/.exec(row.notes || '')?.[1] || row.name;
    const shift = await loopar.getDocument('Shift', row.name);
    const window = shiftWindow(shift);
    if (!window) continue;
    const seats = toRows(await shift.assignments);
    let dirty = false;
    for (const [slot, seat] of seats.entries()) {
      if (!['Assigned', 'Confirmed', 'Checked In'].includes(seat.status)) continue;
      const plan = seatPlan(date, key, seat.employee, window, slot, seats.length);
      if (plan.noShow) {
        if (now >= new Date(window.start.getTime() + 60 * MIN) && !seat.check_in) {
          seat.status = 'No Show';
          dirty = true;
        }
        continue;
      }
      if (!seat.check_in && now >= plan.inAt) {
        seat.check_in = plan.inAt.toISOString();
        dirty = true;
      }
      if (seat.check_in && !seat.check_out && now >= plan.outAt) {
        seat.check_out = plan.outAt.toISOString();
        dirty = true;
      }
    }
    if (dirty) {
      shift.assignments = seats;
      await shift.save();
      changed++;
    }
  }
  return changed;
}

/* ---------------------------------------------------------- production */

/** Station events of `date` up to `now`: each attendant on site cycles units through the stages. */
async function produce(demo?, date?, now?) {
  const shifts = await loopar.db.getAll('Shift', ['id', 'name'], { location: demo.location, shift_date: date, job_position: 'Car Wash Attendant' });
  if (!shifts.length) return 0;
  const seats = await loopar.db.getAll('Shift Assignment', ['parent_id', 'employee', 'check_in', 'check_out'],
    { parent_document: 'Shift', parent_id: { [Op.in]: shifts.map((s) => s.id) } });

  // The day's units, overnight ones included (they finish the next morning).
  const dayStart = wallInstant(date);
  const stored = await loopar.db.getAll('Staffing Unit Event', ['unit', 'stage'], {
    station: { [Op.in]: Object.values(demo.stations) },
    event_at: { [Op.between]: [loopar.dateUtils.getDateTime(dayStart, 'DB'), loopar.dateUtils.getDateTime(new Date(dayStart.getTime() + 2 * 86400000 - 1000), 'DB')] },
  });
  const done = new Set<any>(stored.map((e) => `${e.unit}|${e.stage}`));
  const compact = date.replace(/-/g, '').slice(2);
  let added = 0;

  for (const seat of seats) {
    const inAt = parseDateTime(seat.check_in);
    if (!inAt) continue;
    const until = new Date(Math.min(now.getTime(), (parseDateTime(seat.check_out) || now).getTime()));
    const index = demo.workers['Car Wash Attendant'].indexOf(seat.employee);
    let clock = new Date(inAt.getTime() + between(`${date}|${seat.employee}|warmup`, 3, 10) * MIN);

    for (let n = 1; clock < until && n < 60; n++) {
      const unit = `SIM${compact}${index}${String(n).padStart(2, '0')}`;
      let previous = null;
      for (const s of STAGES) {
        if (s !== STAGES[0]) clock = new Date(clock.getTime() + s.target * between(`${unit}|${s.stage}`, 0.7, 1.2) * MIN);
        if (clock > until) break;
        if (!done.has(`${unit}|${s.stage}`)) {
          await recordSimulatedEvent(demo, { unit, stage: s.stage, final: !!s.final, at: clock, worker: seat.employee, previous });
          added++;
        }
        previous = clock;
      }
      clock = new Date(clock.getTime() + between(`${unit}|gap`, 1, 6) * MIN);
    }
  }
  return added;
}

async function recordSimulatedEvent(demo, { unit, stage, final, at: when, worker, previous }: Record<string, any>) {
  let doc = await loopar.getDocument('Staffing Unit', unit, null, { ifNotFound: null });
  if (!doc) doc = await loopar.newDocument('Staffing Unit', { name: unit, client: demo.client, plate: unit, make: 'Demo', model: 'Sedan' });
  const last = parseDateTime(doc.last_event_at);
  if (!last || when >= last) {
    doc.current_stage = stage;
    doc.current_station = demo.stations[stage];
    doc.last_event_at = when.toISOString();
  }
  await doc.save({ validate: false });

  const event = await loopar.newDocument('Staffing Unit Event', {
    unit, stage, event_at: when.toISOString(), worker, station: demo.stations[stage], site: demo.site,
    client: demo.client, process: DEMO.process,
    minutes_since_previous: previous ? round2((when - previous) / MIN) : null,
    is_final: final ? 1 : 0,
  });
  await event.save({ validate: false });
}

/* ----------------------------------------------------------------- run */

/** One step of the simulation at `now`: the demo data, then the week so far. Returns a short summary. */
export async function simulateActivity(now = new Date()) {
  await zone();
  const demo = await ensureDemo();
  const todayDate = dayOf(now);
  let seats = 0;
  let events = 0;
  for (let date = mondayOf(todayDate); date <= todayDate; date = addDays(date, 1)) {
    await ensureShifts(demo, date);
    seats += await advanceSeats(demo, date, now);
    events += await produce(demo, date, now);
  }

  let portal = '';
  if (demo.created) {
    const { primaryContact, grantPortalAccess } = await loopar.api('Customer Contact');
    const contact = await primaryContact(demo.customer);
    if (contact) {
      const access = await grantPortalAccess(contact, { password: 'temporary' });
      portal = `; portal user ${access.user}${access.password ? ` (temporary password ${access.password})` : ''}`;
    }
  }
  return `${demo.created ? 'demo client created; ' : ''}${seats} shift(s) updated, ${events} station event(s)${portal}`;
}

/** Scheduled job body: does nothing unless the simulator is on for this workspace. */
export async function simulatorJob() {
  if (!simulatorEnabled()) return 'off (add "staffingSimulator": true to this workspace\'s sites/<workspace>/config.json in development)';
  return await simulateActivity(new Date());
}
