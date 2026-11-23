'use strict';

import { BaseController, loopar } from 'loopar';
import { issueClockLink, workerByToken, workerShifts, clock } from '../../../staffing/shared/attendance.js';
import { workerWithEmployee } from '../../../staffing/shared/workers.js';

/**
 * Mobile clock: public actions authenticate with the worker's personal link
 * token (no account). `sendClockLink` (desk) issues that link.
 */
export default class StaffingWorkerController extends BaseController {
  constructor(props) {
    super(props);
  }

  async actionSendClockLink() {
    return await issueClockLink(this.name);
  }

  /** Who the worker is (its employee's name and email), for the badge and the clock-link dialog. */
  async actionIdentity() {
    const worker = await workerWithEmployee(this.name || this.query?.name);
    if (!worker) loopar.throw({ code: 404, message: 'Worker not found.' });
    // Data endpoint: no `message` key, so the client keeps the payload.
    return { name: worker.name, full_name: worker.full_name || worker.name, email: worker.email || null, badge_code: worker.badge_code };
  }

  async #worker() {
    const worker = await workerByToken(this.data?.token || this.query?.token);
    if (!worker) loopar.throw({ code: 404, message: 'This clock link is not valid. Ask your supervisor for a new one.' });
    return worker;
  }

  async #state(worker) {
    return {
      worker: { name: worker.name, full_name: worker.display_name },
      shifts: await workerShifts(worker),
      now: new Date().toISOString(),
    };
  }

  // Data endpoints: no `message` key, so the client keeps the payload.
  async publicActionClockStatus() {
    return await this.#state(await this.#worker());
  }

  async publicActionClockIn() {
    const worker = await this.#worker();
    const { distance } = await clock(worker, this.data?.shift, 'in', { lat: this.data?.lat, lng: this.data?.lng });
    return { ...(await this.#state(worker)), result: { kind: 'in', distance } };
  }

  async publicActionClockOut() {
    const worker = await this.#worker();
    const { distance } = await clock(worker, this.data?.shift, 'out', { lat: this.data?.lat, lng: this.data?.lng });
    return { ...(await this.#state(worker)), result: { kind: 'out', distance } };
  }
}
