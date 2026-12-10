import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loopar, instantToWall, currentTimeZone } from "loopar";
import { bootTestTenant } from "loopar/testing";

/*
 * Clock-in confirmed on the worker's phone (site `clock_in_confirm_on_phone`):
 * the badge scanned at the station gets a one-time QR instead of a clock-in;
 * the phone that opens it sends its location, the erp clock checks the site's
 * geofence, and only then the worker is clocked in and takes the station.
 */

const root = process.cwd();
const imp = (...p) => import(path.join(root, "apps", ...p));

let t, sim, st, demo, maria, shift, stationName;
const wall = (d?) => instantToWall(d, currentTimeZone());
const station = () => loopar.getDocument("Staffing Station", stationName);
const seat = async () => {
  const rows = await (await loopar.getDocument("Shift", shift)).assignments;
  return (Array.isArray(rows) ? rows : JSON.parse(rows || "[]")).find((a) => a.employee === maria);
};
const codeOf = (url?) => new URL(url).searchParams.get("confirm");
// The kiosk link is the website menu row of the kiosk page.
const withSite = async (fn?) => {
  const previous = loopar.webApp;
  loopar.webApp = { name: "site", menu_items: [{ page: "Staffing Station Kiosk", link: "station" }] };
  try { return await fn(); } finally { loopar.webApp = previous; }
};
// The demo site: 33.6407, -84.4277, geofence 150 m.
const ON_SITE = { lat: 33.6408, lng: -84.4276 };
const FAR = { lat: 33.7, lng: -84.4 };

before(async () => {
  t = await bootTestTenant({ apps: ["erp"] });
  const { default: Staffing } = await imp("staffing", "installer.ts");
  await t.run(() => new Staffing({ app_name: "staffing" }).install());
  sim = await imp("staffing", "modules", "staffing", "shared", "simulator.ts");
  st = await imp("staffing", "modules", "staffing", "shared", "stations.ts");

  await t.run(async () => {
    (loopar.mail as any).send = async () => ({ ok: true });
    demo = await sim.ensureDemo();
    const doc = await loopar.newDocument("Staffing Station", {
      station_name: "Gate", site: demo.site, process: "Simulated Car Wash", stage: "Check-in", active: 1, require_clock_in: 1,
    });
    await doc.save();
    stationName = doc.name;
    [maria] = demo.workers["Car Wash Attendant"];
    await loopar.db.setValue("Employee", "badge_code", "B-MARIA", maria);
    await loopar.db.setValue("Staffing Site", "clock_in_confirm_on_phone", 1, demo.site);

    const start = wall(new Date(Date.now() - 10 * 60000));
    const end = wall(new Date(Date.now() + 3 * 3600000));
    const shiftDoc = await loopar.newDocument("Shift", {
      job_position: "Car Wash Attendant", location: demo.location, shift_date: start.slice(0, 10),
      start_time: start.slice(11, 19), end_time: end.slice(11, 19), break_minutes: 0, headcount: 1,
      assignments: [{ employee: maria }],
    });
    await shiftDoc.save();
    shift = shiftDoc.name;
  });
});
after(async () => { await t?.teardown(); });

test("the badge gets a one-time QR instead of a clock-in", async () => {
  await t.run(() => withSite(async () => {
    const signed = await st.signOn(await station(), "B-MARIA");
    assert.equal(signed.operator, null);
    assert.equal(signed.clocked_in, false);
    assert.equal(signed.phone_confirm.worker, maria);
    assert.match(signed.phone_confirm.url, /\/kiosk\/station\?confirm=/);
    assert.ok(new Date(signed.phone_confirm.expires_at) > new Date());
    assert.equal((await seat()).status, "Assigned", "not clocked in yet");
    assert.equal((await st.pendingPhoneConfirm(await station())).worker, maria);
    assert.equal(await st.stationOperator(await station()), null);

    const info = await st.phoneConfirmInfo(codeOf(signed.phone_confirm.url));
    assert.equal(info.station_name, "Gate");
    assert.ok(info.full_name);
    const stored = await loopar.db.getValue("Staffing Station", "phone_confirm_hash", stationName);
    assert.notEqual(stored, codeOf(signed.phone_confirm.url), "only the hash is kept");
  }));
});

test("the phone far from the site is refused and can retry; on site it clocks in and takes the station", async () => {
  await t.run(() => withSite(async () => {
    const { phone_confirm } = await st.signOn(await station(), "B-MARIA");
    const code = codeOf(phone_confirm.url);
    await assert.rejects(st.confirmOnPhone(code, FAR), /from the site/);
    await assert.rejects(st.confirmOnPhone(code, {}), /location/i);
    assert.equal((await seat()).status, "Assigned");

    const done = await st.confirmOnPhone(code, ON_SITE);
    assert.equal(done.pending, false);
    const s = await seat();
    assert.equal(s.status, "Checked In");
    assert.ok(Number(s.check_in_distance_m) < 150);
    const op = await st.stationOperator(await station());
    assert.equal(op.worker, maria);
    assert.equal(op.status, "working");

    await assert.rejects(st.confirmOnPhone(code, ON_SITE), /already used or has expired/, "single use");
    assert.equal(await st.pendingPhoneConfirm(await station()), null);
  }));
});

test("an expired or cancelled code does nothing", async () => {
  await t.run(() => withSite(async () => {
    await st.clockOutAtStation(await station());
    assert.equal((await seat()).status, "Completed");
    await loopar.db.qx()("Staffing Station").where({ name: stationName }).update({
      phone_confirm_hash: "x", phone_confirm_worker: maria, phone_confirm_shift: shift, phone_confirm_expires_ts: Date.now() - 1000,
    });
    assert.equal(await st.pendingPhoneConfirm(await station()), null, "expired");
    await assert.rejects(st.phoneConfirmInfo("x"), /already used or has expired/);
    await st.cancelPhoneConfirm(await station());
    assert.equal(await loopar.db.getValue("Staffing Station", "phone_confirm_worker", stationName), null);
  }));
});
