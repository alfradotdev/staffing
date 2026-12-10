import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loopar, requestContext } from "loopar";
import { bootTestTenant } from "loopar/testing";

/*
 * A client's working setup in one place: the related lists of the Client
 * (its sites) and Site (its stations) forms, read by the core related_list
 * element, and the Operations Manager page that gathers sites, stations and
 * today's shifts.
 */

const root = process.cwd();
const imp = (...p) => import(path.join(root, "apps", ...p));
const corePath = (...p) => import(path.join(root, "packages", "loopar", "core", ...p));
const as = (user?, fn?) => t.run(() => requestContext.run({ ...requestContext.getStore(), req: ({ __authUserName__: user, headers: {}, cookies: {} } as any) }, fn));

let t, sim, related, options, manager, demo, portalUser;

before(async () => {
  t = await bootTestTenant({ apps: ["erp"] });
  const { default: Staffing } = await imp("staffing", "installer.ts");
  await t.run(() => new Staffing({ app_name: "staffing" }).install());
  sim = await imp("staffing", "modules", "staffing", "shared", "simulator.ts");
  manager = await imp("staffing", "modules", "staffing", "shared", "manager.ts");
  related = await corePath("document", "related-list.ts");
  options = await corePath("document", "field-options.ts");
  await t.run(async () => {
    (loopar.mail as any).send = async () => ({ ok: true });
    const first = await sim.simulateActivity(new Date());
    portalUser = /portal user (\S+)/.exec(first)?.[1];
    demo = await sim.ensureDemo();
  });
});
after(async () => { await t?.teardown(); });

test("the client's form lists its sites; the site's form its stations", async () => {
  await as("Administrator", async () => {
    const sites = await related.relatedListData("Staffing Client", demo.client, "scl_rel1");
    assert.equal(sites.entity, "Staffing Site");
    assert.equal(sites.link_field, "client");
    assert.deepEqual(sites.fields, ["customer_address", "status"]);
    assert.deepEqual(sites.rows.map((r) => r.name), [demo.site]);
    assert.equal(sites.total, 1);
    assert.equal(sites.labels.customer_address[demo.location], "Simulated Rental Center", "the place's title, not its code");
    assert.equal(sites.can_create, true);

    const stations = await related.relatedListData("Staffing Site", demo.site, "sit_rel1");
    assert.equal(stations.link_field, "site");
    assert.equal(stations.rows.length, 4, "one station per stage");
    assert.deepEqual(stations.rows.map((r) => r.stage), ["Check-in", "Wash", "Detail", "Final inspection"]);
  });
});

test("a related list reads the stored structure and the user's grants", async () => {
  await t.run(async () => {
    assert.match((await related.relatedListData("Staffing Client", demo.client, "nope")).issue, /Element not found/);
    assert.match((await related.relatedListData("Staffing Client", null, "scl_rel1")).issue, /Save the record first/);
    assert.equal(await related.relatedLinkField("Staffing Station", "Staffing Site"), "site");
    assert.equal(await related.relatedLinkField("Staffing Station", "Staffing Site", "process"), null, "a named field must point at the parent");
  });
  // A portal user (the client's contact) doesn't list sites on the desk.
  await as(portalUser, async () => {
    assert.deepEqual(await related.relatedListData("Staffing Client", demo.client, "scl_rel1", portalUser), { denied: true });
  });
});

test("related lists are read with the record's view grant", async () => {
  const { permissionActionOf } = await corePath("auth", "permission-aliases.ts");
  assert.equal(permissionActionOf("related"), "view");
});

test("the Operations Manager gathers a client's sites, stations and today's shifts", async () => {
  await t.run(async () => {
    const clients = await manager.managerClients();
    const mine = clients.find((c) => c.name === demo.client);
    assert.equal(mine.title, "Simulated Rentals");
    assert.equal(mine.sites, 1);

    // One station has a device reporting, another one a worker on it.
    const [wash, detail] = [demo.stations.Wash, demo.stations.Detail];
    await loopar.db.qx()("Staffing Station").where({ name: wash }).update({ last_seen_ts: Date.now() });
    await loopar.db.qx()("Staffing Station").where({ name: detail }).update({ last_seen_ts: Date.now() - 3600000, operator: demo.workers["Car Wash Attendant"][0] });

    const { client, sites } = await manager.managerClient(demo.client);
    assert.equal(client.title, "Simulated Rentals");
    const [site] = sites;
    assert.equal(site.name, demo.site);
    assert.equal(site.title, "Simulated Rental Center");
    assert.match(site.address, /Rental Car Center Pkwy/);
    assert.equal(site.stations.length, 4);
    const byName = Object.fromEntries(site.stations.map((s) => [s.name, s]));
    assert.deepEqual([byName[wash].online, byName[wash].linked], [true, true]);
    assert.deepEqual([byName[detail].online, byName[detail].linked], [false, true], "an hour without reports: offline");
    assert.equal(byName[detail].operator, "Maria Gonzalez");
    assert.ok(site.today.shifts > 0, "today's shifts at the site");
    assert.ok(site.shifts.length >= site.today.shifts, "the coming days' shifts");
    const first = site.shifts[0];
    assert.match(first.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(first.start, /^\d{2}:\d{2}$/);
    assert.ok(first.position && first.headcount >= first.filled);
    assert.ok(site.today.filled <= site.today.needed);

    await assert.rejects(() => manager.managerClient("NOPE"), /not found/);
  });
});

test("a station's stage is chosen among the stages of its process", async () => {
  await as("Administrator", async () => {
    const r = await options.fieldOptions("Staffing Station", "stage", "Simulated Car Wash", "Administrator");
    assert.deepEqual(r.options.map((o) => o.value), ["Check-in", "Wash", "Detail", "Final inspection"]);
    assert.deepEqual(await options.fieldOptions("Staffing Station", "stage", "No such process", "Administrator"), { options: [] });
    assert.deepEqual(await options.fieldOptions("Staffing Station", "stage", null, "Administrator"), { options: [] });
    assert.match((await options.fieldOptions("Staffing Station", "station_name", "x", "Administrator")).issue, /takes no options from a record/);
  });
  await as(portalUser, async () => {
    assert.deepEqual(await options.fieldOptions("Staffing Station", "stage", "Simulated Car Wash", portalUser), { options: [] }, "nothing the user can't see");
  });
  const { permissionActionOf } = await corePath("auth", "permission-aliases.ts");
  assert.equal(permissionActionOf("fieldOptions"), "view");
});
