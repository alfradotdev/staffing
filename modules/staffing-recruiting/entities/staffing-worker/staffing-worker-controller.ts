'use strict';

import { BaseController, loopar } from 'loopar';

export default class StaffingWorkerController extends BaseController {
  // Reading the worker's schedule is part of viewing the worker.
  static permissionAliases = { shifts: 'view' };

  constructor(props) {
    super(props);
  }

  /** The worker's shifts (its employee's, in the erp schedule): `{ shifts }`. */
  async actionShifts() {
    const name = this.name || this.query?.name;
    if (!name || !(await loopar.db.count('Employee', { name }))) loopar.throw({ code: 404, message: 'Worker not found.' });
    const { employeeSchedule } = await loopar.api('Shift');
    return { shifts: await employeeSchedule(name) };
  }
}
