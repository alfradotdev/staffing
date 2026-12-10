import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loopar, instantToWall, currentTimeZone } from "loopar";
import { bootTestTenant } from "loopar/testing";

/*
 * Stations record one stage each. A worker signs in with their badge (the
 * station clocks them in to their shift, waiting for approval when the site
 * asks for it) and then only scans units: each one moves to the station's
 * stage; skipped stages are inferred, a second scan is refused, a unit still
 * in process back at the first stage asks before starting a new visit, the
 * last scan can be undone for a while. The board counts units in process
 * whatever day they came in and lists those waiting too long.
 */

const root = process.cwd();
const imp = (...p) => import(path.join(root, "apps", ...p));

let t, sim, st, prod, mig, demo, stations, maria, kevin, shift;
const STAGES = ["Check-in", "Wash", "Detail", "Final inspection"];

const wall = (d?) => instantToWall(d, currentTimeZone());
const station = (stage?) => loopar.getDocument("Staffing Station", stations[stage]);
const events = (unit?) => loopar.db.getAll("Staffing Unit Event", ["stage", "inferred", "note", "worker", "is_final"], { unit })
  .then((rows) => rows.sort((a, b) => a.id - b.id));
const seatOf = async (employee?) => {
  const doc = await loopar.getDocument("Shift", shift);
  const rows = await doc.assignments;
  return (Array.isArray(rows) ? rows : JSON.parse(rows || "[]")).find((a) => a.employee === employee);
};

before(async () => {
  t = await bootTestTenant({ apps: ["erp"] });
  const { default: Staffing } = await imp("staffing", "installer.ts");
  await t.run(() => new Staffing({ app_name: "staffing" }).install());
  sim = await imp("staffing", "modules", "staffing", "shared", "simulator.ts");
  st = await imp("staffing", "modules", "staffing", "shared", "stations.ts");
  prod = await imp("staffing", "modules", "staffing", "shared", "production.ts");
  mig = await imp("staffing", "migrations", "0001-station-one-stage.ts");

  await t.run(async () => {
    (loopar.mail as any).send = async () => ({ ok: true });
    demo = await sim.ensureDemo();
    // Stations of a real site: clock-in required.
    stations = {};
    for (const stage of STAGES) {
      const doc = await loopar.newDocument("Staffing Station", {
        station_name: `Line ${stage}`, site: demo.site, process: "Simulated Car Wash", stage, active: 1, require_clock_in: 1, undo_seconds: 30,
      });
      await doc.save();
      stations[stage] = doc.name;
    }
    [maria, kevin] = demo.workers["Car Wash Attendant"];
    await loopar.db.setValue("Employee", "badge_code", "B-MARIA", maria);
    await loopar.db.setValue("Employee", "badge_code", "B-KEVIN", kevin);

    // A shift under way now (started 10 minutes ago, 3 more hours).
    const start = wall(new Date(Date.now() - 10 * 60000));
    const end = wall(new Date(Date.now() + 3 * 3600000));
    const doc = await loopar.newDocument("Shift", {
      job_position: "Car Wash Attendant", location: demo.location, shift_date: start.slice(0, 10),
      start_time: start.slice(11, 19), end_time: end.slice(11, 19), break_minutes: 0, headcount: 2,
      assignments: [{ employee: maria }, { employee: kevin }],
    });
    await doc.save();
    shift = doc.name;
  });
});
after(async () => { await t?.teardown(); });

test("a station records one stage of its process", async () => {
  await t.run(async () => {
    const doc = await station("Wash");
    assert.equal(doc.stage, "Wash");
    const bad = await loopar.newDocument("Staffing Station", { station_name: "X", site: demo.site, process: "Simulated Car Wash", stage: "Polish" });
    await assert.rejects(() => bad.save(), /Choose the stage this station records/);
    const lower = await loopar.newDocument("Staffing Station", { station_name: "Y", site: demo.site, process: "Simulated Car Wash", stage: "detail" });
    await lower.save();
    assert.equal(lower.stage, "Detail", "written as the process names it");
  });
});

test("the badge signs the worker in and the station clocks them in to their shift", async () => {
  await t.run(async () => {
    const s = await station("Check-in");
    await assert.rejects(async () => st.scanUnit(s, "UNIT01"), /Scan your badge first/);
    await assert.rejects(async () => st.signOn(s, "NOPE"), /Badge not recognized/);

    const signed = await st.signOn(s, "b-maria");
    assert.equal(signed.clocked_in, true);
    assert.equal(signed.operator.worker, maria);
    assert.equal(signed.operator.status, "working");
    assert.equal(signed.operator.shift, shift);
    const seat = await seatOf(maria);
    assert.equal(seat.status, "Checked In");
    assert.ok(seat.check_in, "check-in time on the shift");
    assert.equal(seat.check_in_distance_m, null, "no position needed at a station");

    // Signing in at another station doesn't clock in again.
    const again = await st.signOn(await station("Wash"), "B-MARIA");
    assert.equal(again.clocked_in, false);
    assert.equal(again.operator.status, "working");
  });
});

test("a unit moves to the station's stage; skipped stages are inferred, a second scan is refused", async () => {
  await t.run(async () => {
    // Every station has its own worker.
    await st.signOn(await station("Detail"), "B-MARIA");
    await st.signOn(await station("Final inspection"), "B-MARIA");
    const r = await st.scanUnit(await station("Check-in"), "unit01");
    assert.equal(r.stage, "Check-in");
    assert.deepEqual(r.inferred, []);
    assert.equal(r.events.length, 1);
    assert.ok(r.undo_until);

    await assert.rejects(async () => st.scanUnit(await station("Check-in"), "UNIT01"), /UNIT01 is already at Check-in/);

    // Straight to Detail: Wash is recorded for it, marked as not scanned.
    const d = await st.scanUnit(await station("Detail"), "UNIT01");
    assert.deepEqual(d.inferred, ["Wash"]);
    const list = await events("UNIT01");
    assert.deepEqual(list.map((e) => e.stage), ["Check-in", "Wash", "Detail"]);
    const wash = list[1];
    assert.equal(Number(wash.inferred), 1);
    assert.equal(wash.worker, null);
    assert.match(wash.note, /Not scanned at Wash/);
    const unit = await loopar.db.getDoc("Staffing Unit", "UNIT01", ["current_stage", "current_station"]);
    assert.equal(unit.current_stage, "Detail");
    assert.equal(unit.current_station, stations.Detail);

    // A unit first seen at the exit gets its whole path.
    const exit = await st.scanUnit(await station("Final inspection"), "UNIT02");
    assert.deepEqual(exit.inferred, ["Check-in", "Wash", "Detail"]);
    assert.equal(Number((await events("UNIT02")).at(-1).is_final), 1);
  });
});

test("back to an earlier stage is rework; back at the first stage asks before a new visit", async () => {
  await t.run(async () => {
    const rework = await st.scanUnit(await station("Wash"), "UNIT01");
    assert.equal(rework.note, "Back from Detail");
    assert.deepEqual(rework.inferred, []);

    const asked = await st.scanUnit(await station("Check-in"), "UNIT01");
    assert.ok(asked.confirm, "the worker decides");
    assert.match(asked.confirm.question, /still at Wash/);
    assert.equal((await events("UNIT01")).length, 4, "nothing recorded yet");

    const restarted = await st.scanUnit(await station("Check-in"), "UNIT01", { confirm: "restart" });
    assert.equal(restarted.stage, "Check-in");
    const list = await events("UNIT01");
    const closed = list.at(-2);
    assert.equal(closed.stage, "Final inspection");
    assert.equal(Number(closed.inferred), 1);
    assert.match(closed.note, /Closed without exit \(was at Wash\)/);
    assert.equal(list.at(-1).stage, "Check-in");

    // A finished unit starts a new visit without asking.
    const back = await st.scanUnit(await station("Check-in"), "UNIT02");
    assert.equal(back.stage, "Check-in");
    assert.ok(!back.confirm);
  });
});

test("with approval on, the check-in waits for a supervisor before the worker can scan", async () => {
  await t.run(async () => {
    await loopar.db.setValue("Staffing Site", "clock_in_requires_approval", 1, demo.site);
    // Scheduled by someone on the desk (tests run without a signed-in user).
    await loopar.db.qx()("Shift").where({ name: shift }).update({ __created_by__: "Administrator" });
    const s = await station("Detail");
    const signed = await st.signOn(s, "B-KEVIN");
    assert.equal(signed.clocked_in, true);
    assert.equal(signed.operator.status, "pending");
    assert.equal((await seatOf(kevin)).status, "Pending Approval");
    await assert.rejects(async () => st.scanUnit(await station("Detail"), "UNIT05"), /waiting for a supervisor's approval/);
    const asked = await loopar.db.getAll("Notification", ["user", "subject"], { document: "Shift", document_name: shift });
    assert.deepEqual(asked.map((n) => n.user), ["Administrator"], "whoever scheduled the shift is asked");
    assert.match(asked[0].subject, /checked in: approval needed/);

    const { approveCheckIns } = await loopar.api("Shift");
    assert.equal(await approveCheckIns(shift, kevin), 1);
    assert.equal((await seatOf(kevin)).status, "Checked In");
    const op = await st.stationOperator(await station("Detail"));
    assert.equal(op.status, "working");
    assert.ok((await st.scanUnit(await station("Detail"), "UNIT05")).events.length);
    await loopar.db.setValue("Staffing Site", "clock_in_requires_approval", 0, demo.site);
  });
});

test("the last scan can be undone by its worker while the window is open", async () => {
  await t.run(async () => {
    const r = await st.scanUnit(await station("Wash"), "UNIT03"); // Check-in inferred + Wash
    assert.equal(r.events.length, 2);
    const undone = await st.undoScan(await station("Wash"), r.events);
    assert.equal(undone.undone, "UNIT03");
    assert.deepEqual(await events("UNIT03"), []);
    assert.equal((await loopar.db.getDoc("Staffing Unit", "UNIT03", ["current_stage"])).current_stage, null);

    // Undo puts the unit back where it was.
    await st.scanUnit(await station("Check-in"), "UNIT04");
    const wash = await st.scanUnit(await station("Wash"), "UNIT04");
    await st.undoScan(await station("Wash"), JSON.stringify(wash.events));
    assert.equal((await loopar.db.getDoc("Staffing Unit", "UNIT04", ["current_stage"])).current_stage, "Check-in");

    // Another worker can't, and nobody can once the window closed.
    const later = await st.scanUnit(await station("Wash"), "UNIT04");
    await st.signOn(await station("Wash"), "B-KEVIN");
    await assert.rejects(async () => st.undoScan(await station("Wash"), later.events), /Only the worker who scanned it/);
    await st.signOn(await station("Wash"), "B-MARIA");
    await loopar.db.qx()("Staffing Station").where({ name: stations.Wash }).update({ undo_seconds: 0 });
    await new Promise((r) => setTimeout(r, 5100));
    await assert.rejects(async () => st.undoScan(await station("Wash"), later.events), /time to undo this scan is over/);
  });
});

test("the board counts units in process whatever day they came in, and lists those waiting too long", async () => {
  await t.run(async () => {
    // UNIT06 came in yesterday and stopped at Wash.
    await st.scanUnit(await station("Wash"), "UNIT06");
    const yesterday = new Date(Date.now() - 26 * 3600000).toISOString();
    await (async () => {
      const u = await loopar.getDocument("Staffing Unit", "UNIT06");
      u.last_event_at = yesterday;
      await u.save({ validate: false });
    })();
    const list = await loopar.db.getAll("Staffing Station", ["name", "station_name", "process"], { site: demo.site });
    const { open, stopped } = await prod.openUnits(list);
    const units = await loopar.db.getAll("Staffing Unit", ["name", "current_stage"], {});
    const expected = units.filter((u) => u.current_stage && u.current_stage !== "Final inspection").length;
    assert.equal(open, expected);
    const six = stopped.find((s) => s.unit === "UNIT06");
    assert.ok(six, "waiting since yesterday");
    assert.equal(six.next, "Detail");
    assert.equal(six.limit, 14, "the target of its next stage");
    assert.equal(stopped[0].unit, "UNIT06", "longest first");

    const panels = await prod.productionPanels({ customers: [demo.customer] });
    const kpis = panels.find((p) => p.title === "Vehicle operations");
    assert.equal(kpis.items.find((i) => i.label === "Units in progress").value, expected);
    const moves = kpis.items.find((i) => i.label === "Stage moves today");
    assert.match(moves.hint, /not scanned/);
    assert.ok(panels.find((p) => p.title === "Units waiting longer than target").rows.some((r) => r.unit === "UNIT06"));
  });
});

test("clock-out at the station closes the seat and frees the station", async () => {
  await t.run(async () => {
    const s = await station("Wash");
    const op = await st.stationOperator(s);
    assert.equal(op.worker, maria);
    const out = await st.clockOutAtStation(s);
    assert.ok(out.clocked_out);
    assert.equal((await seatOf(maria)).status, "Completed");
    assert.equal(await st.stationOperator(await station("Wash")), null);
    // Her other station lets her go too: she's no longer on the clock.
    assert.equal(await st.stationOperator(await station("Check-in")), null);
    await assert.rejects(async () => st.signOn(await station("Wash"), "B-MARIA"), /no shift at this site to clock in to now/);
  });
});

test("the update gives each station of the old kind one stage", async () => {
  await t.run(async () => {
    const knex = loopar.db.qx();
    const [a, b] = [stations["Check-in"], stations.Detail];
    if (!(await knex.schema.hasColumn("Staffing Station", "stages"))) {
      await knex.schema.alterTable("Staffing Station", (tb) => tb.text("stages"));
    }
    await knex("Staffing Station").where({ name: a }).update({ stage: "", stages: "wash, detail" });
    await knex("Staffing Station").where({ name: b }).update({ stage: "", stages: null });
    const lines = [];
    const helpers = { hasColumn: async (e?, c?) => knex.schema.hasColumn(e, c) };
    await mig.up({ db: loopar.db, knex, migrate: helpers, log: (l?) => lines.push(l) });
    assert.equal((await knex("Staffing Station").where({ name: a }).first("stage")).stage, "Wash", "the first stage it listed");
    assert.equal((await knex("Staffing Station").where({ name: b }).first("stage")).stage, "Check-in", "none listed: the first of the process");
    assert.equal(await knex.schema.hasColumn("Staffing Station", "stages"), false, "the old column goes");
    assert.match(lines[0], /station\(s\) set to one stage/);
  });
});
