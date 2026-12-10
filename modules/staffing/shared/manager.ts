'use strict';

/*
 * Operations Manager: a client's whole working setup in one place — its
 * sites, each with its stations (stage, device online, worker at it), today's
 * figures and the shifts of the coming days. Records are still added and edited in their own forms
 * (opened in a modal from the page); this only gathers them.
 */

import { loopar, Op } from 'loopar';
import { clientNames } from './clients.ts';
import { today, zone, childRows, addDays } from './utils.ts';
import { workerNames } from './workers.ts';
import { HEARTBEAT_MINUTES } from './stations.ts';

const CLIENT = 'Staffing Client';
const SITE = 'Staffing Site';
const STATION = 'Staffing Station';
/** A station that hasn't reported in three heartbeats is offline (as on its form). */
const OFFLINE_MS = 3 * HEARTBEAT_MINUTES * 60000;
const ON_SITE = ['Checked In', 'Pending Approval'];
const isOn = (v?) => [1, '1', true, 'true'].includes(v);

/** Clients with their number of sites, active ones first: [{ name, title, status, industry, sites }]. */
export async function managerClients() {
  const clients = await loopar.db.getAll(CLIENT, ['name', 'status', 'industry']);
  const titles = await clientNames(clients.map((c) => c.name));
  const sites = await loopar.db.getAll(SITE, ['client']);
  const count = new Map<any, any>();
  for (const s of sites) count.set(s.client, (count.get(s.client) || 0) + 1);
  const rank = { Active: 0, 'On Hold': 1, Prospect: 2, Inactive: 3 };
  return clients
    .map((c) => ({ ...c, title: titles.get(c.name) || c.name, sites: count.get(c.name) || 0 }))
    .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || a.title.localeCompare(b.title));
}

/** Today's shifts at `location`: { shifts, needed, filled, on_site }. */
async function todayAt(location?) {
  const date = today();
  const shifts = location
    ? await loopar.db.getAll('Shift', ['id', 'headcount'], { location, shift_date: date, status: { [Op.ne]: 'Cancelled' } })
    : [];
  const { SEATED } = await loopar.api('Shift');
  let needed = 0; let filled = 0; let onSite = 0;
  for (const s of shifts) {
    needed += Number(s.headcount) || 0;
    const seats = await childRows('Shift Assignment', 'Shift', s.id, ['status']);
    filled += seats.filter((a) => SEATED.includes(a.status)).length;
    onSite += seats.filter((a) => ON_SITE.includes(a.status)).length;
  }
  return { shifts: shifts.length, needed, filled, on_site: onSite };
}

/** Days of shifts the manager shows per site, today included. */
export const SHIFT_DAYS = 7;
const clock = (t?) => String(t || '').slice(0, 5);

/**
 * Shifts at `location` from today for SHIFT_DAYS days, in order:
 * [{ name, date, start, end, position, status, headcount, filled, on_site, people }].
 */
async function upcomingAt(location?) {
  if (!location) return [];
  const from = today();
  const shifts = await loopar.db.getAll('Shift', ['id', 'name', 'shift_date', 'start_time', 'end_time', 'job_position', 'status', 'headcount'], {
    location, shift_date: { [Op.between]: [from, addDays(from, SHIFT_DAYS - 1)] },
  });
  const { SEATED } = await loopar.api('Shift');
  const out = [];
  for (const s of shifts) {
    const seats = (await childRows('Shift Assignment', 'Shift', s.id, ['employee', 'status'])).filter((a) => SEATED.includes(a.status));
    const { employeesByName, displayName } = await loopar.api('Employee');
    const people = await employeesByName(seats.map((a) => a.employee));
    out.push({
      name: s.name,
      date: String(s.shift_date).slice(0, 10),
      start: clock(s.start_time),
      end: clock(s.end_time),
      position: s.job_position,
      status: s.status,
      headcount: Number(s.headcount) || 0,
      filled: seats.length,
      on_site: seats.filter((a) => ON_SITE.includes(a.status)).length,
      people: seats.map((a) => displayName(people.get(a.employee)) || a.employee),
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

/**
 * A client's setup: `{ client: { name, title, status, industry, customer },
 * sites: [{ name, title, address, status, approval, today, shifts, stations: [{ name,
 * station_name, stage, process, active, linked, online, last_seen, operator }] }] }`.
 */
export async function managerClient(clientName?, now = new Date()) {
  await zone();
  const client = await loopar.db.getRow(CLIENT, clientName, ['name', 'status', 'industry', 'customer'], { ifNotFound: null });
  if (!client) loopar.throw({ code: 404, message: `Client ${clientName} not found.` });
  client.title = (await clientNames([client.name])).get(client.name) || client.name;

  const sites = await loopar.db.getAll(SITE, ['name', 'customer_address', 'status', 'clock_in_requires_approval'], { client: client.name });
  const { addressesByName, addressLine } = await loopar.api('Customer Address');
  const places = await addressesByName(sites.map((s) => s.customer_address), ['title', 'address', 'city', 'state', 'zip_code', 'country']);
  const stations = sites.length
    ? await loopar.db.getAll(STATION, ['name', 'station_name', 'site', 'stage', 'process', 'active', 'device_linked_at', 'last_seen_ts', 'operator'],
      { site: { [Op.in]: sites.map((s) => s.name) } })
    : [];
  const operators = Object.fromEntries(await workerNames(stations.map((s) => s.operator)));

  const out = [];
  for (const site of sites) {
    const place: Record<string, any> = places.get(site.customer_address) || {};
    out.push({
      name: site.name,
      title: place.title || site.name,
      address: addressLine(place),
      location: site.customer_address,
      status: site.status || '',
      approval: isOn(site.clock_in_requires_approval),
      today: await todayAt(site.customer_address),
      shifts: await upcomingAt(site.customer_address),
      stations: stations
        .filter((s) => s.site === site.name)
        .sort((a, b) => String(a.station_name).localeCompare(String(b.station_name)))
        .map((s) => {
          const seen = Number(s.last_seen_ts) || 0;
          return {
            name: s.name,
            station_name: s.station_name,
            stage: s.stage,
            process: s.process,
            active: isOn(s.active),
            linked: !!seen,
            online: isOn(s.active) && !!seen && now.getTime() - seen < OFFLINE_MS,
            last_seen: seen ? new Date(seen).toISOString() : null,
            operator: s.operator ? operators[s.operator] || s.operator : null,
          };
        }),
    });
  }
  out.sort((a, b) => a.title.localeCompare(b.title));
  return { client, sites: out };
}
