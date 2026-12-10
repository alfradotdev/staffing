'use strict';

import crypto from 'crypto';
import { loopar, Op, currentTimeZone } from 'loopar';
import { today, zone, wallInstant, num, toRows, parseDateTime, round2 } from './utils.ts';
import { sha256, requestOrigin, kioskPath } from './kiosk.ts';
import { workerNames, workerWithEmployee } from './workers.ts';
import { siteName } from './sites.ts';

/** Page of the station kiosk; a website menu row (router only) points at it. */
export const STATION_PAGE = 'Staffing Station Kiosk';

const isOn = (v?) => [1, '1', true, 'true'].includes(v);

/** Scanned codes: trimmed, upper case, inner spaces removed. */
export const normalizeCode = (v?) => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '');

/* ---------------------------------------------------------------- VIN */

const VIN_VALUES = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
const VIN_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

/** A 17-character VIN with a valid North American check digit (position 9). */
export function isVin(code?) {
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(code)) return false;
  const sum = [...code].reduce((acc, ch, i) => acc + (/\d/.test(ch) ? Number(ch) : VIN_VALUES[ch]) * VIN_WEIGHTS[i], 0);
  const check = sum % 11 === 10 ? 'X' : String(sum % 11);
  return code[8] === check;
}

/**
 * Year, make and model from NHTSA's public vPIC service (free, no key).
 * Best effort: null when it's unreachable or slow.
 */
export async function decodeVin(vin?) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const r = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`, { signal: controller.signal });
    const row = (await r.json())?.Results?.[0];
    if (!row?.Make) return null;
    return { year: row.ModelYear || '', make: row.Make || '', model: row.Model || '' };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------ devices */

/** Cookie that identifies a linked station device (its token; only the hash is stored). */
export const STATION_COOKIE = 'staffing_station';
const DEVICE_COOKIE_MS = 400 * 24 * 60 * 60 * 1000;   // browsers cap cookies at ~400 days
export const PAIRING_MINUTES = 10;
/** A linked kiosk reports every few minutes; silent this long, the desk shows it offline. */
export const HEARTBEAT_MINUTES = 5;

const dbNow = () => loopar.dateUtils.getDateTime(new Date(), 'DB');

/**
 * Pairing link for a station: single use, valid PAIRING_MINUTES. The device
 * that opens it becomes the station (see pairDevice); until then the device
 * linked before keeps working.
 */
export async function issueDeviceLink(stationName?) {
  const station = await loopar.getDocument('Staffing Station', stationName);
  const code = crypto.randomBytes(24).toString('base64url');
  station.pairing_hash = sha256(code);
  station.pairing_expires_ts = Date.now() + PAIRING_MINUTES * 60 * 1000;
  await station.save({ validate: false });
  return { url: `${requestOrigin()}${kioskPath(STATION_PAGE, 'station')}?pair=${code}`, minutes: PAIRING_MINUTES };
}

/**
 * Turns the device that opened a pairing link into the station: the link is
 * spent, a new device token is issued (the previous device stops working) and
 * returned to be kept in the device's cookie. Null when the link is unknown,
 * spent or expired.
 */
export async function pairDevice(code?) {
  if (!code || String(code).length < 20) return null;
  const [row] = await loopar.db.getAll('Staffing Station', ['name', 'pairing_expires_ts'], { pairing_hash: sha256(code), active: 1 });
  if (!row) return null;

  const station = await loopar.getDocument('Staffing Station', row.name);
  if (num(row.pairing_expires_ts) < Date.now()) {
    station.pairing_hash = null;
    station.pairing_expires_ts = null;
    await station.save({ validate: false });
    return null;
  }

  return { station, token: await bindDevice(station) };
}

/** New device token for `station` (the device linked before stops working); returns it for the cookie. */
async function bindDevice(station?) {
  const token = crypto.randomBytes(32).toString('base64url');
  station.device_token_hash = sha256(token);
  station.device_linked_at = dbNow();
  station.pairing_hash = null;
  station.pairing_expires_ts = null;
  markSeen(station);
  await station.save({ validate: false });
  return token;
}

function markSeen(target?) {
  target.last_seen_at = dbNow();
  target.last_seen_ts = Date.now();
}

/**
 * "Use this device as kiosk": a supervisor signed in on the station's own
 * tablet links it directly, then is signed out so the shared device keeps
 * no desk session. Returns the kiosk path to open.
 */
export async function linkThisDevice(stationName?) {
  const station = await loopar.getDocument('Staffing Station', stationName);
  if (!isOn(station.active)) loopar.throw('Activate the station before linking a device.');
  rememberDevice(await bindDevice(station));
  await loopar.auth.logout();
  return { url: kioskPath(STATION_PAGE, 'station') };
}

/** Keeps the device token in an httpOnly cookie of this device. */
export function rememberDevice(token?) {
  loopar.cookie.set(STATION_COOKIE, token, { path: '/', maxAge: DEVICE_COOKIE_MS });
}

/** The station this device is linked to (its cookie), or null. */
export async function stationOfDevice() {
  const token = loopar.cookie.get(STATION_COOKIE);
  if (!token || String(token).length < 20) return null;
  const [row] = await loopar.db.getAll('Staffing Station', ['name'], { device_token_hash: sha256(token), active: 1 });
  if (!row) return null;
  const seen: Record<string, any> = {};
  markSeen(seen);
  await loopar.db.qx()('Staffing Station').where({ name: row.name }).update(seen).catch(() => {});
  return await loopar.getDocument('Staffing Station', row.name);
}

/* ------------------------------------------------------------- stages */

/**
 * The process of a station, in order, and the one stage the station records:
 * `{ all: [{ stage, is_final, target_minutes }], index, stage }`.
 */
export async function stationStage(station?) {
  const process = await loopar.getDocument('Staffing Process', station.process);
  const all = toRows(await process.stages).map((s) => ({ stage: s.stage, is_final: isOn(s.is_final), target_minutes: num(s.target_minutes, null) }));
  const index = all.findIndex((s) => s.stage.toLowerCase() === String(station.stage || '').trim().toLowerCase());
  if (index < 0) loopar.throw(`Station ${station.station_name || station.name} records no stage of ${station.process}. Set its stage on the desk.`);
  return { all, index, stage: all[index] };
}

/* ------------------------------------------------------------ workers */

/** The worker whose employee holds the badge (the erp Employee's badge), or null. */
export const workerByBadge = async (badge?) => {
  const { employeeByBadge } = await loopar.api('Employee');
  const employee = await employeeByBadge(badge, []);
  return employee ? await workerWithEmployee(employee.name) : null;
};

/** The worker's seat on a shift at the station's site around now (from the erp clock), or null. */
async function seatAtSite(station?, worker?) {
  const location = await loopar.db.getValue('Staffing Site', 'customer_address', station.site, { ifNotFound: null });
  if (!location) return null;
  const { employeeShifts } = await loopar.api('Employee');
  const seats = (await employeeShifts({ name: worker })).filter((s) => s.location === location);
  // The one being worked first, then one that can be clocked in to now.
  return seats.find((s) => s.status === 'Checked In') || seats.find((s) => s.status === 'Pending Approval')
    || seats.find((s) => s.can_clock_in) || null;
}

/** Whether the worker may work at the station now: on the clock, or the station doesn't ask for it. */
const onTheClock = (station?, seat?) => seat?.status === 'Checked In' || (!isOn(station.require_clock_in) && seat?.status !== 'Pending Approval');

/**
 * The worker signed in at the station: `{ worker, full_name, shift, status,
 * can_clock_out }` (status 'working' | 'pending'), or null. A worker who is
 * no longer on the clock (clocked out elsewhere, shift closed) is signed out.
 */
export async function stationOperator(station?) {
  if (!station.operator) return null;
  const row = await workerWithEmployee(station.operator);
  const seat = row?.working ? await seatAtSite(station, row.name) : null;
  const pending = seat?.status === 'Pending Approval';
  if (!row?.working || (!onTheClock(station, seat) && !pending)) {
    await setOperator(station, null);
    return null;
  }
  return {
    worker: row.name,
    full_name: row.display_name,
    shift: ['Checked In', 'Pending Approval'].includes(seat?.status) ? seat.shift : null,
    status: pending ? 'pending' : 'working',
    can_clock_out: seat?.status === 'Checked In',
  };
}

async function setOperator(station?, worker?) {
  const values = { operator: worker || null, operator_since: worker ? dbNow() : null };
  await loopar.db.qx()('Staffing Station').where({ name: station.name }).update(values);
  Object.assign(station, values);
}

/**
 * A badge scanned at the station: its worker takes the station for the rest
 * of their shift. When they aren't on the clock yet, the station clocks them
 * in to their shift at this site (waiting for a supervisor when the site asks
 * for approval).
 */
export async function signOn(station?, badge?) {
  await zone();
  const row = await workerByBadge(badge);
  if (!row?.working) loopar.throw('Badge not recognized.');

  let seat = await seatAtSite(station, row.name);
  let clockedIn = false;
  if (seat && ['Assigned', 'Confirmed'].includes(seat.status) && seat.can_clock_in) {
    // The site asks the worker to confirm on their phone: the clock-in waits for it.
    if (isOn(await loopar.db.getValue('Staffing Site', 'clock_in_confirm_on_phone', station.site, { ifNotFound: 0 }))) {
      return { operator: null, clocked_in: false, phone_confirm: await issuePhoneConfirm(station, row, seat.shift) };
    }
    const { clock } = await loopar.api('Employee');
    const needsApproval = isOn(await loopar.db.getValue('Staffing Site', 'clock_in_requires_approval', station.site, { ifNotFound: 0 }));
    await clock({ name: row.name, display_name: row.display_name }, seat.shift, 'in', {}, { onSite: true, needsApproval });
    seat = await seatAtSite(station, row.name);
    clockedIn = true;
  }
  if (!onTheClock(station, seat) && seat?.status !== 'Pending Approval') {
    loopar.throw(`${row.display_name}: you have no shift at this site to clock in to now.`);
  }

  await setOperator(station, row.name);
  return { operator: await stationOperator(station), clocked_in: clockedIn };
}

/* ------------------------------------------------ phone confirmation */

/*
 * Clock-in confirmed on the worker's phone (site `clock_in_confirm_on_phone`):
 * the badge scanned at the station gets a one-time QR (single use, valid
 * PHONE_CONFIRM_SECONDS). The worker scans it with their phone, which sends
 * its location: the erp clock checks it against the site's geofence, so the
 * clock-in needs both the station (the QR) and the worker on site (the
 * phone). Only the code's hash is kept, on the station.
 */
export const PHONE_CONFIRM_SECONDS = 120;

const PHONE_FIELDS = ['phone_confirm_hash', 'phone_confirm_worker', 'phone_confirm_shift', 'phone_confirm_expires_ts'];

async function setPhoneConfirm(station?, values?) {
  await loopar.db.qx()('Staffing Station').where({ name: station.name }).update(values);
  Object.assign(station, values);
}

const clearPhoneConfirm = (station?) => setPhoneConfirm(station, Object.fromEntries(PHONE_FIELDS.map((f) => [f, null])));

async function issuePhoneConfirm(station?, worker?, shift?) {
  const code = crypto.randomBytes(24).toString('base64url');
  const expires = Date.now() + PHONE_CONFIRM_SECONDS * 1000;
  await setPhoneConfirm(station, {
    phone_confirm_hash: sha256(code),
    phone_confirm_worker: worker.name,
    phone_confirm_shift: shift,
    phone_confirm_expires_ts: expires,
  });
  return {
    url: `${requestOrigin()}${kioskPath(STATION_PAGE, 'station')}?confirm=${code}`,
    worker: worker.name,
    full_name: worker.display_name,
    expires_at: new Date(expires).toISOString(),
  };
}

/** The confirmation the station waits for: `{ worker, full_name, expires_at }`, or null (none or expired). */
export async function pendingPhoneConfirm(station?) {
  if (!station.phone_confirm_hash || !station.phone_confirm_worker) return null;
  if (Number(station.phone_confirm_expires_ts) < Date.now()) return null;
  const row = await workerWithEmployee(station.phone_confirm_worker);
  return { worker: station.phone_confirm_worker, full_name: row?.display_name || station.phone_confirm_worker, expires_at: new Date(Number(station.phone_confirm_expires_ts)).toISOString() };
}

/** The station stops waiting (the worker walked away, or "Not me"). */
export async function cancelPhoneConfirm(station?) {
  await clearPhoneConfirm(station);
  return { phone_confirm: null };
}

/** The station and worker a code opened on a phone belongs to, or null (unknown, used or expired). */
async function stationOfPhoneCode(code?) {
  if (!code) return null;
  const [found] = await loopar.db.getAll('Staffing Station', ['name'], { phone_confirm_hash: sha256(String(code)) });
  if (!found) return null;
  const station = await loopar.getDocument('Staffing Station', found.name);
  if (!station.phone_confirm_worker || Number(station.phone_confirm_expires_ts) < Date.now()) return null;
  return station;
}

const expiredCode = () => loopar.throw({ code: 404, message: 'This code was already used or has expired. Scan your badge at the station again.' });

/** What the phone shows before confirming: `{ full_name, station_name, site, expires_at }`. */
export async function phoneConfirmInfo(code?) {
  const station = await stationOfPhoneCode(code);
  if (!station) expiredCode();
  const row = await workerWithEmployee(station.phone_confirm_worker);
  return {
    full_name: row?.display_name || station.phone_confirm_worker,
    station_name: station.station_name,
    site: await siteName(station.site),
    expires_at: new Date(Number(station.phone_confirm_expires_ts)).toISOString(),
  };
}

/**
 * The phone confirms: with its location the worker clocks in to the shift
 * (the erp clock checks the site's geofence; the site's approval rule still
 * applies) and takes the station. The code is spent either way it ends.
 * → `{ full_name, pending }`.
 */
export async function confirmOnPhone(code?, coords: Record<string, any> = {}) {
  await zone();
  const station = await stationOfPhoneCode(code);
  if (!station) expiredCode();
  const worker = station.phone_confirm_worker;
  const shift = station.phone_confirm_shift;
  const row = await workerWithEmployee(worker);
  if (!row?.working) {
    await clearPhoneConfirm(station);
    loopar.throw('Badge not recognized.');
  }
  const { clock } = await loopar.api('Employee');
  const needsApproval = isOn(await loopar.db.getValue('Staffing Site', 'clock_in_requires_approval', station.site, { ifNotFound: 0 }));
  // A failed check (too far, location off) keeps the code: the worker can retry until it expires.
  const { pending } = await clock({ name: row.name, display_name: row.display_name }, shift, 'in',
    { lat: coords.lat, lng: coords.lng }, { onSite: false, needsApproval });
  await clearPhoneConfirm(station);
  await setOperator(station, row.name);
  return { full_name: row.display_name, pending };
}

/** The worker leaves the station (still on the clock). */
export async function signOff(station?) {
  await setOperator(station, null);
  return { operator: null };
}

/** The worker at the station clocks out of their shift and leaves the station. */
export async function clockOutAtStation(station?) {
  await zone();
  const operator = await stationOperator(station);
  if (!operator?.can_clock_out) loopar.throw('Nobody on the clock is signed in at this station.');
  const { clock } = await loopar.api('Employee');
  await clock({ name: operator.worker, display_name: operator.full_name }, operator.shift, 'out', {}, { onSite: true });
  await setOperator(station, null);
  return { operator: null, clocked_out: operator.full_name };
}

/* -------------------------------------------------------------- units */

const unitFields = ['name', 'vin', 'year', 'make', 'model', 'current_stage', 'current_station', 'last_event_at'];

const describe = (unit?, code?) => ({
  code,
  known: !!unit,
  vin: unit?.vin || (isVin(code) ? code : null),
  description: unit ? [unit.year, unit.make, unit.model].filter(Boolean).join(' ') : '',
  current_stage: unit?.current_stage || null,
  last_event_at: parseDateTime(unit?.last_event_at)?.toISOString() || null,
});

const timeOf = (iso?) => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: currentTimeZone() }) : '');

/**
 * A unit scanned at the station moves to the station's stage. Rules:
 *   - a unit already at this stage is refused (scanned twice);
 *   - stages of the process it skipped are recorded as inferred, with a
 *     note, so its path stays complete (a unit first seen at Drying gets its
 *     Received and Washing);
 *   - a unit back at an earlier stage is rework: recorded with a note;
 *   - a unit still in process scanned at the first stage asks first: with
 *     `confirm: 'restart'` its open cycle closes at the final stage (inferred,
 *     "closed without exit") and a new one starts.
 * Returns `{ events, undo_until, unit, stage, worker, inferred, note }`, or
 * `{ confirm: { question, unit } }` when the worker must decide.
 */
export async function scanUnit(station?, rawCode?, { confirm = null }: Record<string, any> = {}) {
  await zone();
  const operator = await stationOperator(station);
  if (!operator) loopar.throw('Scan your badge first.');
  if (operator.status === 'pending') loopar.throw(`${operator.full_name}: your check-in is waiting for a supervisor's approval.`);

  const code = normalizeCode(rawCode);
  if (code.length < 3) loopar.throw('Scan a unit number, plate or VIN.');
  const { all, index, stage } = await stationStage(station);
  const last = all.length - 1;

  const unit = await loopar.db.getDoc('Staffing Unit', code, unitFields);
  const at = unit?.current_stage ? all.findIndex((s) => s.stage === unit.current_stage) : -1;
  const inProcess = at >= 0 && !all[at].is_final;
  const since = parseDateTime(unit?.last_event_at);

  if (inProcess && at === index) {
    loopar.throw(`${code} is already at ${stage.stage} (since ${timeOf(since?.toISOString())}).`);
  }
  if (inProcess && index === 0 && index < at && confirm !== 'restart') {
    return {
      confirm: {
        question: `${code} is still at ${unit.current_stage} since ${timeOf(since?.toISOString())}. Close that visit without exit and start a new one?`,
        unit: describe(unit, code),
      },
    };
  }

  // What gets recorded, in order: [{ stage, inferred, note }].
  const steps = [];
  let note = null;
  if (inProcess && index === 0) {
    steps.push({ stage: all[last], inferred: true, note: `Closed without exit (was at ${unit.current_stage})` });
    note = 'New visit; the previous one was closed without exit.';
  } else if (inProcess && index < at) {
    note = `Back from ${unit.current_stage}`;
  } else {
    const from = inProcess ? at + 1 : 0;
    for (let i = from; i < index; i++) steps.push({ stage: all[i], inferred: true, note: `Not scanned at ${all[i].stage}` });
  }
  steps.push({ stage, inferred: false, note });

  const client = await loopar.db.getValue('Staffing Site', 'client', station.site, { ifNotFound: null });
  let doc = await loopar.getDocument('Staffing Unit', code, null, { ifNotFound: null });
  if (!doc) doc = await loopar.newDocument('Staffing Unit', { name: code, client, vin: isVin(code) ? code : null });
  const isNew = !unit;

  if (isNew && doc.vin) {
    const decoded = await decodeVin(doc.vin);
    if (decoded) Object.assign(doc, decoded);
  }
  const now = new Date();
  doc.current_stage = stage.stage;
  doc.current_station = station.name;
  doc.last_event_at = now.toISOString();
  await doc.save({ validate: false });

  // Time since the previous stage only when the unit came straight from it.
  const timed = inProcess && index === at + 1 && since ? round2((+now - +since) / 60000) : null;
  const names = [];
  for (const step of steps) {
    const event = await loopar.newDocument('Staffing Unit Event', {
      unit: code, stage: step.stage.stage, event_at: now.toISOString(),
      worker: step.inferred ? null : operator.worker,
      station: station.name, shift: step.inferred ? null : operator.shift,
      site: station.site, client, process: station.process,
      minutes_since_previous: step.inferred ? null : timed,
      is_final: step.stage.is_final ? 1 : 0,
      inferred: step.inferred ? 1 : 0,
      note: step.note,
    });
    await event.save({ validate: false });
    names.push(event.name);
  }

  const seconds = Math.max(0, num(station.undo_seconds, 30));
  return {
    events: names,
    undo_until: seconds ? new Date(now.getTime() + seconds * 1000).toISOString() : null,
    unit: describe(await loopar.db.getDoc('Staffing Unit', code, unitFields), code),
    stage: stage.stage,
    worker: operator.full_name,
    inferred: steps.filter((s) => s.inferred).map((s) => s.stage.stage),
    note,
  };
}

/**
 * Takes back a scan (its events, inferred ones included) while the station's
 * undo window is open, and only the signed-in worker's own scan. The unit
 * goes back to where its latest remaining event left it.
 */
export async function undoScan(station?, eventNames?) {
  await zone();
  const operator = await stationOperator(station);
  if (!operator) loopar.throw('Scan your badge first.');
  const list = typeof eventNames === 'string' ? (loopar.utils.isJSON(eventNames) ? JSON.parse(eventNames) : eventNames.split(',')) : eventNames;
  const names = [...new Set<any>((Array.isArray(list) ? list : []).filter(Boolean).map((n) => String(n).trim()))];
  if (!names.length) loopar.throw('Nothing to undo.');

  const events = await loopar.db.getAll('Staffing Unit Event', ['name', 'unit', 'worker', 'station', 'event_at', 'inferred'], { name: { [Op.in]: names } });
  const scanned = events.find((e) => !isOn(e.inferred));
  if (events.length !== names.length || !scanned || events.some((e) => e.station !== station.name || e.unit !== scanned.unit)) {
    loopar.throw('This scan can no longer be undone.');
  }
  if (scanned.worker !== operator.worker) loopar.throw('Only the worker who scanned it can undo it.');
  const seconds = Math.max(0, num(station.undo_seconds, 30));
  const at = parseDateTime(scanned.event_at);
  // A few seconds of slack for the trip from the tablet.
  if (!at || Date.now() - at.getTime() > (seconds + 5) * 1000) loopar.throw('The time to undo this scan is over. A supervisor can correct it on the desk.');

  // Gone for good: an undone scan never happened (nothing to restore).
  for (const e of events) await (await loopar.getDocument('Staffing Unit Event', e.name)).delete({ sofDelete: false });

  const [previous] = await loopar.db.qx()('Staffing Unit Event').where({ unit: scanned.unit })
    .orderBy([{ column: 'event_at', order: 'desc' }, { column: 'id', order: 'desc' }]).limit(1)
    .select('stage', 'station', 'event_at');
  // Written directly: a document save keeps an empty date_time as "now".
  await loopar.db.qx()('Staffing Unit').where({ name: scanned.unit }).update({
    current_stage: previous?.stage || null,
    current_station: previous?.station || null,
    last_event_at: previous?.event_at || null,
  });
  return { undone: scanned.unit, unit: describe(await loopar.db.getDoc('Staffing Unit', scanned.unit, unitFields), scanned.unit) };
}

/* ------------------------------------------------------------ summary */

/** Today at this station: scans, inferred stages and scans per worker. */
export async function stationToday(station?) {
  await zone();
  const start = wallInstant(today());
  const events = await loopar.db.getAll('Staffing Unit Event', ['unit', 'worker', 'inferred'],
    { station: station.name, event_at: { [Op.gte]: loopar.dateUtils.getDateTime(start, 'DB') } });
  const scans = events.filter((e) => !isOn(e.inferred));
  const byWorker: Record<string, any> = {};
  for (const e of scans) byWorker[e.worker] = (byWorker[e.worker] || 0) + 1;
  const names = Object.fromEntries(await workerNames(Object.keys(byWorker)));
  return {
    scans: scans.length,
    inferred: events.length - scans.length,
    by_worker: Object.entries(byWorker).map(([w, n]) => ({ worker: names[w] || w, count: n })).sort((a, b) => b.count - a.count),
  };
}
