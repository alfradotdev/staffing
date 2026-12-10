'use strict';

import { BaseDocument, loopar, Op } from 'loopar';
import { workerNames, workersMatching } from '../../../staffing/shared/workers.ts';
import type definition from './staffing-worker.def.ts';

/**
 * An erp Employee the agency places at client sites. The person is the
 * Employee in `employee`, with its badge, phone clock and documents
 * (screening, permits: erp requirements to work); this document keeps what
 * the agency adds: home site and languages. It is named as its employee, and
 * its title and select search follow the employee's name.
 */
export default interface StaffingWorker extends FieldsOf<typeof definition> {}
declare global { interface LooparDocuments extends Record<(typeof definition)["name"], StaffingWorker> {} }

export default class StaffingWorker extends BaseDocument {
  /** Set by code that creates the record with its own name (no naming series). */
  declare __KEEP_NAME__?: boolean;
  constructor(props) {
    super(props);
  }

  async beforeSave() {
    // A new record has no name yet, and a lookup without one returns any row.
    const key = this.__DOCUMENT_NAME__ || this.name;
    const stored = key ? await loopar.db.getRow('Staffing Worker', key, ['employee'], { ifNotFound: null }).catch(() => null) : null;
    if (!stored) {
      if (!this.employee) loopar.throw('Choose the employee.');
      if (await loopar.db.count('Staffing Worker', { name: this.employee })) loopar.throw(`Employee ${this.employee} already is a worker.`);
      this.name = this.employee;
      this.__KEEP_NAME__ = true;
    } else {
      this.employee = stored.employee;
    }
  }

  /** Titles of some workers: their employee's name. */
  async titlesFor(names?) {
    return Object.fromEntries(await workerNames([...names]));
  }

  async getValueDescriptive(name?) {
    return (await workerNames([name])).get(name);
  }

  /** Employees whose name matches the select search, read before the (sync) condition is built. */
  #searchEmployees = null;

  buildConditionToSelect(q = null) {
    if (q === null || q === '') return {};
    const like = { [Op.like]: `%${q}%` };
    const employees = this.#searchEmployees || [];
    return employees.length ? { [Op.or]: [{ name: like }, { name: { [Op.in]: employees } }] } : { name: like };
  }

  /** Select search by code or employee name; rows carry `full_name` as their title. */
  async getListToSelectElement(q = null) {
    this.#searchEmployees = q ? await workersMatching(q) : null;
    const result = await super.getListToSelectElement(q);
    const titles = await workerNames(result.rows.map((r) => r.name));
    return {
      ...result,
      title_fields: ['full_name'],
      rows: result.rows.map((r) => ({ ...r, full_name: titles.get(r.name) })),
    };
  }
}
