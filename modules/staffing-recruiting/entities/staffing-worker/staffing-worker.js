'use strict';

import crypto from 'crypto';
import { BaseDocument, loopar, Op } from 'loopar';
import { workerNames, workersMatching } from '../../../staffing/shared/workers.js';

/** Unambiguous characters (no 0/O, 1/I) for printed badges. */
const BADGE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * An erp Employee the agency places at client sites. The person is the
 * Employee in `employee`; this document keeps the agency's data: home site,
 * languages, screening (I-9, background check, drug test), the badge the
 * stations scan and the phone clock link. It is named as its employee, and
 * its title and select search follow the employee's name.
 */
export default class StaffingWorker extends BaseDocument {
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
    this.badge_code = String(this.badge_code || '').trim().toUpperCase() || await StaffingWorker.newBadgeCode();
  }

  /** Random 8-character badge code, unique among workers. */
  static async newBadgeCode() {
    for (;;) {
      const bytes = crypto.randomBytes(8);
      const code = `W${Array.from(bytes, (b) => BADGE_ALPHABET[b % BADGE_ALPHABET.length]).join('').slice(0, 7)}`;
      if (!(await loopar.db.count('Staffing Worker', { badge_code: code }))) return code;
    }
  }

  /** Titles of some workers: their employee's name. */
  async titlesFor(names) {
    return Object.fromEntries(await workerNames([...names]));
  }

  async getValueDescriptive(name) {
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
