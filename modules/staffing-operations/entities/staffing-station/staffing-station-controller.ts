'use strict';

import { BaseController, loopar } from 'loopar';
import { siteName } from '../../../staffing/shared/sites.ts';
import {
  HEARTBEAT_MINUTES, issueDeviceLink, linkThisDevice, pairDevice, rememberDevice, stationOfDevice, stationStage,
  stationOperator, signOn, signOff, clockOutAtStation, scanUnit, undoScan, stationToday, normalizeCode,
  cancelPhoneConfirm, phoneConfirmInfo, confirmOnPhone, workerByBadge,
} from '../../../staffing/shared/stations.ts';

/**
 * Station kiosk: the device is linked once with a single-use pairing link
 * (`linkDevice`, desk) and from then on identifies itself with its cookie
 * (no account). A worker signs in with their badge (the station clocks them
 * in to their shift) and from then on only scans units.
 */
export default class StaffingStationController extends BaseController {
  constructor(props) {
    super(props);
  }

  async actionLinkDevice() {
    return await issueDeviceLink(this.name);
  }

  /** Links the device making the request and signs its user out (see linkThisDevice). */
  async actionUseThisDevice() {
    return await linkThisDevice(this.name);
  }

  async #station() {
    const station = await stationOfDevice();
    if (!station) loopar.throw({ code: 404, message: 'This device is not linked to an active station.' });
    return station;
  }

  async #kiosk(station?) {
    const { all, stage } = await stationStage(station);
    return {
      station: {
        name: station.name, station_name: station.station_name, site: await siteName(station.site), process: station.process,
        stage: stage.stage, is_final: stage.is_final, stages: all.map((s) => s.stage),
        undo_seconds: Math.max(0, Number(station.undo_seconds ?? 30) || 0),
      },
      operator: await stationOperator(station),
      today: await stationToday(station),
      heartbeat_minutes: HEARTBEAT_MINUTES,
    };
  }

  /** Opens a pairing link: this device becomes the station. */
  async publicActionPair() {
    const paired = await pairDevice(this.data?.code);
    if (!paired) loopar.throw({ code: 404, message: 'This link was already used or has expired. Ask a supervisor for a new one.' });
    rememberDevice(paired.token);
    return await this.#kiosk(paired.station);
  }

  // Data endpoints: no `message` key, so the client keeps the payload.
  async publicActionKiosk() {
    return await this.#kiosk(await this.#station());
  }

  /**
   * Anything scanned at the station: a badge signs its worker in (clocking
   * them in when needed); anything else is a unit moving to the station's stage.
   */
  async publicActionScan() {
    const station = await this.#station();
    const code = normalizeCode(this.data?.code);
    // A badge (the erp Employee's) signs its worker in; an employee who isn't a worker can't.
    const { employeeByBadge } = await loopar.api('Employee');
    if (code && await employeeByBadge(code, [])) {
      if (!(await workerByBadge(code))) loopar.throw('This badge is not a staffing worker\'s.');
      const signed = await signOn(station, code);
      return { kind: 'badge', ...signed, today: await stationToday(station) };
    }
    const result = await scanUnit(station, code, { confirm: this.data?.confirm || null });
    if (result.confirm) return { kind: 'confirm', ...result };
    return { kind: 'unit', ...result, today: await stationToday(station) };
  }

  async publicActionUndo() {
    const station = await this.#station();
    const result = await undoScan(station, this.data?.events);
    return { ...result, today: await stationToday(station) };
  }

  /** The station stops waiting for a worker's phone confirmation. */
  async publicActionCancelPhoneConfirm() {
    return await cancelPhoneConfirm(await this.#station());
  }

  /*
   * The worker's phone (any device: no station cookie, no account) opening
   * the one-time QR the station showed. The code is the credential.
   */
  async publicActionPhoneInfo() {
    return await phoneConfirmInfo(this.data?.code || this.query?.code);
  }

  async publicActionConfirmOnPhone() {
    const d: Record<string, any> = this.data || {};
    return await confirmOnPhone(d.code, { lat: d.lat, lng: d.lng });
  }

  async publicActionSignOff() {
    return await signOff(await this.#station());
  }

  async publicActionClockOut() {
    const station = await this.#station();
    return { ...(await clockOutAtStation(station)), today: await stationToday(station) };
  }
}
