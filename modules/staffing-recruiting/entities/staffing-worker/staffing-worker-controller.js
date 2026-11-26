'use strict';

import { BaseController, loopar } from 'loopar';
import { workerWithEmployee } from '../../../staffing/shared/workers.js';

export default class StaffingWorkerController extends BaseController {
  constructor(props) {
    super(props);
  }

  /** Who the worker is (its employee's name and email), for the badge and the clock-link dialog. */
  async actionIdentity() {
    const worker = await workerWithEmployee(this.name || this.query?.name);
    if (!worker) loopar.throw({ code: 404, message: 'Worker not found.' });
    // Data endpoint: no `message` key, so the client keeps the payload.
    return { name: worker.name, full_name: worker.full_name || worker.name, email: worker.email || null, badge_code: worker.badge_code };
  }
}
