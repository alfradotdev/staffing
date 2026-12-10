import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loopar } from "loopar";
import { bootTestTenant } from "loopar/testing";

/*
 * 1.28.0: a Staffing Position's license becomes a Required document of its
 * Job Position and its default bill rate the price of its billing item (a
 * new item when there is none, or the item has another price).
 * 1.29.0: its website service goes to the Job Position and its table goes.
 */

const root = process.cwd();
const staffing = (...p) => import(path.join(root, "apps", "staffing", ...p));
const q = () => loopar.db.qx();
let t, migration, drop;

const keep = async (entity?, data?) => {
  const doc = await loopar.newDocument(entity, data);
  doc.__KEEP_NAME__ = true;
  await doc.save();
  return doc.name;
};

before(async () => {
  t = await bootTestTenant({ apps: ["erp"] });
  const { default: Installer } = await staffing("installer.ts");
  await t.run(() => new Installer({ app_name: "staffing" }).install());
  migration = await staffing("migrations", "0005-position-erp-data.ts");
  drop = await staffing("migrations", "0006-drop-staffing-position.ts");
  await t.run(async () => {
    await keep("Item", { name: "Labor", item_name: "Labor", item_type: "Service" });
    await keep("Item", { name: "Wash", item_name: "Wash", item_type: "Service", rate: 22 });
    await keep("Service", { name: "Shuttle Drivers", title: "Shuttle Drivers", app: "staffing" });
    // The staffing position as 1.27.x kept it.
    await q().schema.createTable("Staffing Position", (tb) => {
      tb.increments("id"); tb.string("name"); tb.string("job_position"); tb.string("service").nullable();
      tb.decimal("default_bill_rate", 12, 2).nullable(); tb.string("license_required").nullable();
    });
    for (const [name, item] of [["Driver", null], ["Porter", "Labor"], ["Loader", "Labor"], ["Washer", "Wash"], ["Detailer", "Wash"]]) {
      await keep("Job Position", { name, active: 1, ...(item ? { item } : {}) });
      await q()("Staffing Position").insert({ name, job_position: name });
    }
    const set = (name?, values?) => q()("Staffing Position").where({ name }).update(values);
    await set("Driver", { default_bill_rate: 35, license_required: "CDL", service: "Shuttle Drivers" });
    await set("Porter", { default_bill_rate: 25, license_required: "None" });
    await set("Loader", { default_bill_rate: 27, license_required: "Driver License" });
    await set("Washer", { default_bill_rate: 22 });
    await set("Detailer", { default_bill_rate: 30 });
  });
});
after(async () => { await t?.teardown(); });

test("licenses become required documents; bill rates, billing item prices", async () => {
  await t.run(async () => {
    const logs = [];
    const migrate = { hasColumn: (table?, column?) => q().schema.hasColumn(table, column) };
    const run = () => loopar.db.withTransaction(() => migration.up({ loopar, db: loopar.db, knex: q(), migrate, log: (m?) => logs.push(m) }));
    await run();

    const position = (name?) => q()("Job Position").where({ name }).first();
    const price = async (item?) => Number((await q()("Item").where({ name: item }).first()).rate);
    const docs = async (name?) => JSON.parse((await position(name)).required_documents || "[]");

    assert.deepEqual([await docs("Driver"), await docs("Porter"), await docs("Loader")], [["CDL"], [], ["Driver License"]]);
    assert.ok(await q()("Employee Document Type").where({ name: "CDL" }).first(), "the license types exist");

    const item = async (name?) => (await position(name)).item;
    assert.equal(await item("Driver"), "Driver", "no item: one of its own");
    assert.equal(await price("Driver"), 35);
    assert.deepEqual([await item("Porter"), await price("Labor")], ["Labor", 25], "an unpriced item takes the rate");
    assert.notEqual(await item("Loader"), "Labor", "the shared item is priced otherwise: its own item");
    assert.equal(await price(await item("Loader")), 27);
    assert.deepEqual([await item("Washer"), await item("Detailer") !== "Wash"], ["Wash", true]);
    assert.equal(await price(await item("Detailer")), 30);

    await run(); // already done: nothing changes
    assert.equal(await price("Driver"), 35);
  });
});

test("1.29.0: the website service goes to the Job Position; the staffing position table goes", async () => {
  await t.run(async () => {
    await q()("Job Position").where({ name: "Detailer" }).update({ service: "Shuttle Drivers" });
    await q()("Staffing Position").where({ name: "Detailer" }).update({ service: "Other" });
    const migrate = { hasColumn: (table?, column?) => q().schema.hasColumn(table, column) };
    const run = () => loopar.db.withTransaction(() => drop.up({ knex: q(), migrate, log: () => {} }));
    await run();
    const service = async (name?) => (await q()("Job Position").where({ name }).first()).service;
    assert.equal(await service("Driver"), "Shuttle Drivers");
    assert.equal(await service("Detailer"), "Shuttle Drivers", "a service set on the Job Position is kept");
    assert.equal(await service("Porter") || null, null);
    assert.equal(await q().schema.hasTable("Staffing Position"), false);
    await run(); // nothing left to do
  });
});
