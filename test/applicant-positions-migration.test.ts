import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loopar } from "loopar";
import { bootTestTenant } from "loopar/testing";

/*
 * 1.27.0: website applications pick vacancies (`job_openings`) instead of
 * static areas. Old areas are already in each Job Applicant's notes; where
 * there is none they are appended to the experience. Then the column goes.
 */

const root = process.cwd();
const staffing = (...p) => import(path.join(root, "apps", "staffing", ...p));
const q = () => loopar.db.qx();
const APPLICANT = "Staffing Applicant";
let t, migration;

before(async () => {
  t = await bootTestTenant({ apps: ["erp"] });
  const { default: Installer } = await staffing("installer.ts");
  await t.run(() => new Installer({ app_name: "staffing" }).install());
  migration = await staffing("migrations", "0004-applicant-positions.ts");
  await t.run(async () => {
    // What 1.26.x kept on the application.
    await q().schema.alterTable(APPLICANT, (tb) => tb.string("areas_of_interest").nullable());
    await q()(APPLICANT).insert([
      { name: "APL-1", full_name: "With pipeline", areas_of_interest: "Customer Service", job_applicant: "JA-1", experience: "Driver" },
      { name: "APL-2", full_name: "Spam", areas_of_interest: "Customer Service,Administrative Functions", experience: "Seller" },
      { name: "APL-3", full_name: "No experience", areas_of_interest: "Fleet & Vehicle Operations" },
    ]);
  });
});
after(async () => { await t?.teardown(); });

test("old areas of interest are kept where no Job Applicant has them; the column goes", async () => {
  await t.run(async () => {
    const logs = [];
    const migrate = { hasColumn: (table?, column?) => q().schema.hasColumn(table, column) };
    const run = () => loopar.db.withTransaction(() => migration.up({ loopar, db: loopar.db, knex: q(), migrate, log: (m?) => logs.push(m) }));
    await run();

    const experience = async (name?) => (await q()(APPLICANT).where({ name }).first()).experience;
    assert.equal(await experience("APL-1"), "Driver", "its Job Applicant notes already have the areas");
    assert.equal(await experience("APL-2"), "Seller\n\nAreas of interest: Customer Service, Administrative Functions");
    assert.equal(await experience("APL-3"), "Areas of interest: Fleet & Vehicle Operations");
    assert.equal(await q().schema.hasColumn(APPLICANT, "areas_of_interest"), false);

    await run(); // a second run finds nothing to do
    assert.equal(await experience("APL-3"), "Areas of interest: Fleet & Vehicle Operations");
  });
});
