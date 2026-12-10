'use strict';

/*
 * A Staffing Worker is an erp Employee the agency places at client sites.
 * The person (name, contact, employment, the positions they can work and
 * their pay rates, documents and requirements to work, badge, phone clock)
 * is the Employee; the worker keeps what the agency adds: home site and
 * languages. Both carry the same code: a worker is named as its employee.
 */

import { loopar, Op } from 'loopar';

export const WORKER = 'Staffing Worker';

/** Names the workers `names` go by, as a Map worker → name. */
export async function workerNames(names?) {
  const list = [...new Set<any>((names || []).filter(Boolean).map(String))];
  const { employeesByName, displayName } = await loopar.api('Employee');
  const employees = await employeesByName(list);
  return new Map<any, any>(list.map((w) => [w, displayName(employees.get(w)) || w]));
}

/**
 * A worker with its employee: `{ name, home_site, …, full_name,
 * preferred_name, display_name, email, phone, status, badge_code, working }`,
 * or null.
 */
export async function workerWithEmployee(name?) {
  if (!name) return null;
  const worker = await loopar.db.getRow(WORKER, name, ['name', 'employee', 'home_site', 'languages'], { ifNotFound: null });
  if (!worker) return null;
  const { employeesByName, displayName, WORKING } = await loopar.api('Employee');
  const employee: Record<string, any> = (await employeesByName([worker.employee || name], ['full_name', 'preferred_name', 'status', 'email', 'phone', 'badge_code'])).get(worker.employee || name) || {};
  return { ...employee, ...worker, display_name: displayName(employee) || name, working: WORKING.includes(employee.status) };
}

/** The worker record of `employee`, created when it has none yet. Returns its name. */
export async function ensureWorker(employee?, data: Record<string, any> = {}) {
  if (await loopar.db.count(WORKER, { name: employee })) return employee;
  const doc = await loopar.newDocument(WORKER, { ...data, employee });
  await doc.save();
  return doc.name;
}

/** Workers whose employee name matches `q` (select search). */
export async function workersMatching(q?) {
  const like = { [Op.like]: `%${q}%` };
  const rows = await loopar.db.getAll('Employee', ['name'], { [Op.or]: [{ full_name: like }, { preferred_name: like }] });
  return rows.map((r) => r.name);
}
