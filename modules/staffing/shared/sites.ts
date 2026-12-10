'use strict';

/*
 * A Staffing Site is a client location the agency works at. The place
 * itself (title, address, coordinates, on-site contact, access notes) is the
 * erp Customer Address in `customer_address` (the clock-in geofence
 * included); the site keeps its staffing data: the client and its status.
 */

import { loopar, Op } from 'loopar';

export const SITE = 'Staffing Site';
const PLACE_FIELDS = ['title', 'customer', 'address', 'city', 'state', 'zip_code', 'country', 'latitude', 'longitude', 'geofence_radius_m', 'contact', 'phone', 'notes'];

/** Titles of some sites (their location's title), as a Map name → title. */
export async function siteNames(sites?) {
  const list = [...new Set<any>((sites || []).filter(Boolean).map(String))];
  if (!list.length) return new Map<any, any>();
  const rows = await loopar.db.getAll(SITE, ['name', 'customer_address'], { name: { [Op.in]: list } });
  const { addressesByName } = await loopar.api('Customer Address');
  const places = await addressesByName(rows.map((r) => r.customer_address), ['title']);
  const names = new Map<any, any>(list.map((s) => [s, s]));
  for (const row of rows) names.set(row.name, places.get(row.customer_address)?.title || row.name);
  return names;
}

/** Title of one site. */
export async function siteName(site?) {
  return (await siteNames([site])).get(site) ?? site;
}

/** The site of a location (a Customer Address is at most one site), or null. */
export async function siteOfLocation(location?) {
  if (!location) return null;
  const [row] = await loopar.db.getAll(SITE, ['name', 'client'], { customer_address: location });
  return row || null;
}

/** The site of a location with its place (see siteWithPlace), or null. */
export async function sitePlaceOfLocation(location?) {
  return await siteWithPlace((await siteOfLocation(location))?.name);
}

/**
 * A site with its place: `{ name, client, status, geofence_radius_m, title,
 * address, city, …, latitude, longitude, address_line }`, or null.
 */
export async function siteWithPlace(site?) {
  if (!site) return null;
  const row = await loopar.db.getRow(SITE, site, ['name', 'client', 'status', 'customer_address'], { ifNotFound: null });
  if (!row) return null;
  const { addressesByName, addressLine } = await loopar.api('Customer Address');
  const place: Record<string, any> = (await addressesByName([row.customer_address], PLACE_FIELDS)).get(row.customer_address) || {};
  return { ...place, ...row, title: place.title || row.name, address_line: addressLine(place) };
}
