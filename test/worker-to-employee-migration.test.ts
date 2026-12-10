import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loopar } from "loopar";
import { bootTestTenant } from "loopar/testing";

/*
 * 1.26.0: the badge and the screening of a Staffing Worker move to its erp
 * Employee — the badge code (printed badges keep working) and one Employee
 * Document per screening status (Clear: Valid; Pending / Not Clear: Pending;
 * Not Required: none); then the old columns go.
 */

const root = process.cwd();
const staffing = (...p) => import(path.join(root, "apps", "staffing", ...p));
const erp = (...p) => import(path.join(root, "apps", "erp", "modules", ...p));
const q = () => loopar.db.qx();
let t, migration, ana, ben, cid;

before(async () => {
  t = await bootTestTenant({ apps: ["erp"] });
  const { default: Installer } = await staffing("installer.ts");
  await t.run(() => new Installer({ app_name: "staffing" }).install());
  migration = await staffing("migrations", "0002-worker-to-employee.ts");
  await t.run(async () => {
    const { createEmployee } = await erp("hr", "employees.ts");
    const { ensureWorker } = await staffing("modules", "staffing", "shared", "workers.ts");
    ana = await createEmployee({ full_name: "Ana", status: "Active" });
    ben = await createEmployee({ full_name: "Ben", status: "Active" });
    cid = await createEmployee({ full_name: "Cid", status: "Active" });
    for (const e of [ana, ben, cid]) await ensureWorker(e);
    // What 1.25.x kept on the worker.
    await q().schema.alterTable("Staffing Worker", (tb) => {
      for (const c of ["badge_code", "i9_status", "background_check_status", "drug_test_status"]) tb.string(c).nullable();
    });
    await q()("Staffing Worker").where({ name: ana }).update({ badge_code: "WANA0001", i9_status: "Clear", background_check_status: "Pending", drug_test_status: "Not Required" });
    await q()("Staffing Worker").where({ name: ben }).update({ badge_code: "WBEN0001", i9_status: "Not Clear", background_check_status: "Clear", drug_test_status: "Clear" });
    // Cid's old badge is already someone else's (an office employee's): he keeps his own.
    const dan = await createEmployee({ full_name: "Dan", status: "Active" });
    await q()("Employee").where({ name: dan }).update({ badge_code: "WCID0001" });
    await q()("Staffing Worker").where({ name: cid }).update({ badge_code: "WCID0001" });
  });
});
after(async () => { await t?.teardown(); });

test("the worker's badge and screening become the employee's; the old columns go", async () => {
  await t.run(async () => {
    const logs = [];
    const migrate = { hasColumn: (table?, column?) => q().schema.hasColumn(table, column) };
    await loopar.db.withTransaction(() => migration.up({ loopar, db: loopar.db, knex: q(), migrate, log: (m?) => logs.push(m) }));

    const badge = async (e?) => (await q()("Employee").where({ name: e }).first()).badge_code;
    assert.equal(await badge(ana), "WANA0001");
    assert.equal(await badge(ben), "WBEN0001");
    assert.notEqual(await badge(cid), "WCID0001");
    assert.ok(logs.some((l) => /WCID0001/.test(l)));

    const docs = async (e?) => Object.fromEntries((await q()("Employee Document").where({ employee: e }).select("document_type", "status")).map((d) => [d.document_type, d.status]));
    assert.deepEqual(await docs(ana), { "I-9 (Form)": "Valid", "Background check": "Pending" });
    assert.deepEqual(await docs(ben), { "I-9 (Form)": "Pending", "Background check": "Valid", "Drug test": "Valid" });

    for (const c of ["badge_code", "i9_status", "background_check_status", "drug_test_status"]) {
      assert.equal(await q().schema.hasColumn("Staffing Worker", c), false, `${c} dropped`);
    }
    // Nothing left to do: running again changes nothing.
    await loopar.db.withTransaction(() => migration.up({ loopar, db: loopar.db, knex: q(), migrate, log: () => {} }));
    assert.deepEqual(await docs(ana), { "I-9 (Form)": "Valid", "Background check": "Pending" });
  });
});
