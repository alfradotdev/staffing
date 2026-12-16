import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loopar, requestContext } from "loopar";
import { bootTestTenant } from "loopar/testing";

/*
 * Staffing Worker as a 1:1 extension of the erp Employee
 * (core/document/entity-extensions.ts), worked from the staffing app: the
 * Worker list shows every employee and whether it is a worker; the Worker
 * form is the employee's ("General", `employee__<field>`) plus the worker's
 * own fields; base and extension save in one transaction. The Employee form
 * stays as it is.
 */

const root = process.cwd();
const staffing = (...p) => import(path.join(root, "apps", "staffing", ...p));
const core = (...p) => import(path.join(root, "packages", "loopar", "core", ...p));
const q = () => loopar.db.qx();
const as = (user?, fn?) => t.run(() => requestContext.run({ ...requestContext.getStore(), req: ({ __authUserName__: user, headers: {}, cookies: {} } as any) }, fn));

let t, ext, BaseController;

/** A desk controller of `document` running `action` with `query` and form `data`. */
const controller = (document?, action?, { query = {}, data = {}, preloaded }: Record<string, any> = {}) => {
  const c = Object.assign(new BaseController({}), {
    document, action, query, data, name: query.name,
    method: Object.keys(data).length ? "POST" : "GET",
    getInstance: () => "test",
    ...(preloaded ? { preloaded } : {}),
  });
  c.render = async (meta) => meta;
  return c;
};

const nodes = (structure?) => {
  const out = [];
  const walk = (els = []) => els.forEach((el) => { out.push(el); walk(el.elements); });
  walk(structure);
  return out;
};
const names = (els?) => nodes(els).map((el) => el.data?.name).filter(Boolean);

const newWorker = async (full_name?, extra: Record<string, any> = {}) =>
  (await controller("Staffing Worker", "create", { data: { employee__full_name: full_name, employee__status: "Active", ...extra } }).actionCreate()).name;

before(async () => {
  t = await bootTestTenant({ apps: ["erp"] });
  const { default: Installer } = await staffing("installer.ts");
  await t.run(() => new Installer({ app_name: "staffing" }).install());
  ext = await core("document", "entity-extensions.ts");
  ({ default: BaseController } = await core("controller", "base-controller.ts"));
});
after(async () => { await t?.teardown(); });

test("Staffing Worker extends Employee through `employee`", async () => {
  await as("Administrator", async () => {
    const info = await ext.extensionInfo("Staffing Worker");
    assert.deepEqual(info, { entity: "Staffing Worker", base: "Employee", field: "employee", label: "Staffing", list: "all", first: "base", basePrefix: "employee" });
    assert.equal(await ext.extensionInfo("Employee"), null);
    assert.deepEqual((await ext.extensionsOf("Employee")).map((e) => e.entity), ["Staffing Worker"]);
  });
});

test("the Worker form: General (the employee's, prefixed) + Staffing; Employee's form untouched", async () => {
  await as("Administrator", async () => {
    const created = await controller("Staffing Worker", "create").actionCreate();
    const structure = JSON.parse(created.Entity.doc_structure);
    assert.equal(created.Entity.name, "Staffing Worker");
    assert.deepEqual(structure[0].elements.map((tab) => tab.data.label), ["General", "Staffing"]);
    const general = names(structure[0].elements[0].elements);
    assert.ok(general.includes("employee__full_name") && !general.includes("employee__name"));
    const own = names(structure[0].elements[1].elements);
    assert.ok(own.includes("home_site") && own.includes("languages"));
    assert.ok(general.includes("employee__badge_code"), "the badge is the employee's");
    assert.ok(!general.some((n) => n.startsWith("employee__employee_compliance")), "the base form's slots stay out");
    assert.ok(!own.includes("employee") && !own.includes("name"), "no name nor link field");
    assert.ok(!own.includes("extension_enabled"), "a new worker has no switch: it always gets its worker");

    // Employee's own form: no tabs, no worker fields.
    const employee = await (await loopar.newDocument("Employee")).__meta__();
    assert.ok(!names(JSON.parse(employee.Entity.doc_structure)).some((n) => n.startsWith("staffing_worker") || n === "home_site" || n === "extension_enabled"));
  });
});

test("New worker creates the employee and its worker; the form edits both", async () => {
  await as("Administrator", async () => {
    const name = await newWorker("Rosa Diaz", { languages: "Spanish" });
    assert.match(name, /^EMP-/);
    assert.equal((await q()("Employee").where({ name }).first()).full_name, "Rosa Diaz");
    const worker = await q()("Staffing Worker").where({ employee: name }).first();
    assert.equal(worker.name, name, "named as its employee");
    assert.equal(worker.languages, "Spanish");
    const badge = (await q()("Employee").where({ name }).first()).badge_code;
    assert.ok(badge);

    const form = await controller("Staffing Worker", "update", { query: { name } }).actionUpdate();
    assert.equal(form.data.name, name);
    assert.equal(form.data.employee__full_name, "Rosa Diaz");
    assert.equal(form.data.employee__badge_code, badge);
    assert.equal(form.data.extension_enabled, 1);
    assert.ok(names(JSON.parse(form.Entity.doc_structure)).includes("extension_enabled"));

    const saved = await controller("Staffing Worker", "update", { query: { name }, data: {
      employee__full_name: "Rosa M. Diaz", extension_enabled: "1", languages: "Both", __version__: form.data.__version__,
    } }).actionUpdate();
    assert.equal(saved.name, name);
    assert.equal((await q()("Employee").where({ name }).first()).full_name, "Rosa M. Diaz");
    assert.equal((await q()("Staffing Worker").where({ name }).first()).languages, "Both");

    // Saved over an older version of the employee: refused.
    await assert.rejects(controller("Staffing Worker", "update", { query: { name }, data: {
      employee__full_name: "Stale", extension_enabled: "1", __version__: form.data.__version__,
    } }).actionUpdate());

    // A cached form loading another record gets its data.
    const preloaded = await controller("Staffing Worker", "update", { query: { name }, preloaded: true }).actionUpdate();
    assert.equal(preloaded.data.employee__full_name, "Rosa M. Diaz");
    assert.equal(preloaded.data.languages, "Both");
  });
});

test("an employee becomes a worker from the Worker list; turning it off deletes the worker", async () => {
  await as("Administrator", async () => {
    const office = await loopar.newDocument("Employee", { full_name: "Office Person", status: "Active" });
    await office.save();
    const worker = await newWorker("Plant Person");

    const list = await controller("Staffing Worker", "list").actionList();
    assert.equal(list.Entity.name, "Staffing Worker");
    assert.ok(list.fields.includes("extension_enabled"));
    const row = (n?) => list.rows.find((r) => r.name === n);
    assert.equal(row(office.name)?.extension_enabled, 0, "every employee is listed");
    assert.equal(row(worker)?.extension_enabled, 1);

    const form = await controller("Staffing Worker", "update", { query: { name: office.name } }).actionUpdate();
    assert.equal(form.data.extension_enabled, 0, "not a worker yet");
    await controller("Staffing Worker", "update", { query: { name: office.name }, data: {
      employee__full_name: "Office Person", extension_enabled: "1", __version__: form.data.__version__,
    } }).actionUpdate();
    assert.equal(await loopar.db.count("Staffing Worker", { employee: office.name }), 1, "turned on");

    const again = await controller("Staffing Worker", "update", { query: { name: office.name } }).actionUpdate();
    await controller("Staffing Worker", "update", { query: { name: office.name }, data: {
      employee__full_name: "Office Person", extension_enabled: "0", __version__: again.data.__version__,
    } }).actionUpdate();
    assert.equal(await loopar.db.count("Staffing Worker", { employee: office.name }), 0, "worker removed");
    assert.equal(await loopar.db.count("Employee", { name: office.name }), 1, "employee kept");
  });
});

test("a failing worker save rolls the employee back; no employee, no worker form", async () => {
  await as("Administrator", async () => {
    const a = await newWorker("Worker A");
    const b = await newWorker("Worker B");
    const form = await controller("Staffing Worker", "update", { query: { name: b } }).actionUpdate();

    // The worker's own save fails (a language it doesn't offer) after the employee's.
    await assert.rejects(controller("Staffing Worker", "update", { query: { name: b }, data: {
      employee__full_name: "Worker B changed", extension_enabled: 1, languages: "Klingon", __version__: form.data.__version__,
    } }).actionUpdate(), /languages/i);
    assert.equal((await q()("Employee").where({ name: b }).first()).full_name, "Worker B", "employee change rolled back");

    await assert.rejects(controller("Staffing Worker", "update", { query: { name: "EMP-NOPE" } }).actionUpdate(), /not found/);

    // Deleting the employee for good takes its worker along.
    await (await loopar.getDocument("Employee", b)).delete({ sofDelete: false });
    assert.equal(await loopar.db.count("Staffing Worker", { employee: b }), 0);
  });
});

test("without permission on the base or the extension, refused", async () => {
  await as("Administrator", async () => {
    const info = await ext.extensionInfo("Staffing Worker");
    const name = (await loopar.newDocument("Employee", { full_name: "Perm Test", status: "Active" }).then(async (d) => { await d.save(); return d; })).name;
    await assert.rejects(ext.saveExtensionForm(info, name, { employee__full_name: "X", extension_enabled: 1 }, { user: "nobody-at-all" }), /can't change Employee/);
    await assert.rejects(ext.extensionForm(info, name, { user: "nobody-at-all" }), /can't see Employee/);
    await assert.rejects(ext.extensionList(info, { user: "nobody-at-all" }), /can't list Employee/);
    assert.equal(await loopar.db.count("Staffing Worker", { employee: name }), 0);
  });
});

test("a related list of the General tab reads the base entity's (the employee's documents)", async () => {
  await as("Administrator", async () => {
    const name = await newWorker("Docs Person");
    const doc = await loopar.newDocument("Employee Document", { employee: name, document_type: "I-9 (Form)", issued_on: "2026-01-01" });
    await doc.save();
    const list = await controller("Staffing Worker", "related", { query: { name, element: "employee_emp_cmp_3" } }).actionRelated();
    assert.ok(!list.issue, list.issue);
    assert.deepEqual(list.rows.map((r) => r.name), [doc.name]);
  });
});
