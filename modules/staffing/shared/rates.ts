'use strict';

import { loopar, Op } from 'loopar';
import { num, childRows, parseDate } from './utils.ts';
import { siteOfLocation } from './sites.ts';

/**
 * What the agency adds to the erp rates of a worked position (apps/staffing/hr.ts):
 *   bill rate  → Rate Agreement with an Active contract in its validity (site-specific first, then client-wide) → the position's billing item price (erp)
 *   pay rate   → the agreement line's pay rate, when it sets one (otherwise the erp's: the employee's own rate, else the position's default)
 *   overtime   → the agreement's multiplier
 */

const inRange = (agreement?, date?) => {
  const d = parseDate(date);
  if (agreement.valid_from && parseDate(agreement.valid_from) > d) return false;
  if (agreement.valid_to && parseDate(agreement.valid_to) < d) return false;
  return true;
};

/** Agreement whose contract is Active and valid on `date` for client/site, or null. */
export async function agreementFor(client?, site?, date?) {
  if (!client) return null;
  const agreements = await loopar.db.getAll('Staffing Rate Agreement', ['id', 'name', 'site', 'contract', 'overtime_multiplier'], { client });
  const names = agreements.map(a => a.contract).filter(Boolean);
  if (!names.length) return null;
  const contracts = new Map<any, any>((await loopar.db.getAll('Contract', ['name', 'valid_from', 'valid_to'], { name: { [Op.in]: names }, status: 'Active' }))
    .map(c => [c.name, c]));
  const rows = agreements.filter(a => contracts.has(a.contract))
    .map(a => ({ ...a, valid_from: contracts.get(a.contract).valid_from, valid_to: contracts.get(a.contract).valid_to }));
  const valid = rows.filter(a => inRange(a, date) && (!a.site || a.site === site));
  valid.sort((a, b) => (b.site ? 1 : 0) - (a.site ? 1 : 0) || String(b.valid_from).localeCompare(String(a.valid_from)));
  return valid[0] || null;
}

/** The client a customer is, or null. */
async function clientOfCustomer(customer?) {
  if (!customer) return null;
  const [row] = await loopar.db.getAll('Staffing Client', ['name'], { customer });
  return row?.name || null;
}

/**
 * Rates the agency sets for `position` worked at `location` (a site's
 * Customer Address) or for `customer` on `date`:
 * `{ agreement, bill_rate, pay_rate, overtime_multiplier }` — a value is
 * null when the agency doesn't decide it.
 */
export async function staffingRates({ location = null, customer = null, position, date }: Record<string, any>) {
  const site = await siteOfLocation(location);
  const client = site?.client || await clientOfCustomer(customer);
  const agreement = await agreementFor(client, site?.name || null, date);
  const line = agreement
    ? (await childRows('Staffing Rate Line', 'Staffing Rate Agreement', agreement.id, ['position', 'bill_rate', 'pay_rate']))
        .find(l => l.position === position)
    : null;
  const defaultBill = position && client
    ? (await (await loopar.api('Job Position')).positionBillRates([position])).get(position) || 0
    : 0;

  return {
    agreement: agreement?.name || null,
    bill_rate: num(line?.bill_rate) || defaultBill || null,
    pay_rate: num(line?.pay_rate) || null,
    overtime_multiplier: agreement ? num(agreement.overtime_multiplier, 1.5) || 1.5 : null,
  };
}
