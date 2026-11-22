'use strict';

import { loopar, Op } from 'loopar';
import { writeGeneratedInvoice } from '../../../erp/modules/billing/invoices.js';
import { num, round2, addDays, parseDate } from '../staffing/shared/utils.js';

/*
 * Client billing. The hours a client is charged are the approved timesheet
 * lines; the invoice itself — numbering, taxes, payment terms, payments,
 * credit notes, ledger — is the erp Invoice, generated here and owned there.
 *
 * Each timesheet line is billed once: generating stamps it with the invoice
 * that charges it; the client (the invoice's generator) frees its lines when
 * that invoice is cancelled or its draft deleted.
 */

export const CLIENT = 'Staffing Client';
const TIMESHEET = 'Staffing Timesheet';
const LINE = 'Staffing Timesheet Line';

/** Frees the timesheet lines billed by `invoice`, so they can be billed again. */
export async function releaseInvoice(invoice) {
  if (!invoice) return 0;
  return await loopar.db.query(LINE).where({ invoice }).update({ invoice: null });
}

/** Payment terms of a client: its Customer's template, or null (the erp default applies). */
export async function clientPaymentTerms(client) {
  const customer = await loopar.db.getValue(CLIENT, 'customer', client, { ifNotFound: null });
  if (!customer) return null;
  return await loopar.db.getValue('Customer', 'payment_terms', customer, { ifNotFound: null }).catch(() => null) || null;
}

/**
 * Invoice lines of a client's unbilled rows: per site, position and rate, a
 * line of regular hours and, when the week had overtime, one of overtime
 * hours at the agreement's multiplier. The overtime of a timesheet is spread
 * over its lines by hours.
 */
function invoiceLines(rows, { otRatio, sites, positions }) {
  const groups = new Map();
  for (const r of rows) {
    const multiplier = num(r.overtime_multiplier, 1.5) || 1.5;
    const key = [r.site, r.position, num(r.bill_rate), multiplier].join('|');
    const overtime = num(r.hours) * (otRatio[r.parent_id] || 0);
    const g = groups.get(key) || { key, site: r.site, position: r.position, rate: num(r.bill_rate), overtime_rate: round2(num(r.bill_rate) * multiplier), hours: 0, overtime: 0 };
    g.hours += num(r.hours) - overtime;
    g.overtime += overtime;
    groups.set(key, g);
  }

  const lines = [];
  for (const g of groups.values()) {
    const section = sites[g.site] || g.site;
    const item = positions[g.position] || null;
    // With an item, its own unit applies; hours otherwise.
    const base = { section, ...(item ? { item } : { unit: 'Hour' }) };
    const [hours, overtime] = [round2(g.hours), round2(g.overtime)];
    if (hours > 0) lines.push({ ...base, description: overtime > 0 ? `${g.position} — regular hours` : g.position, quantity: hours, rate: g.rate, source_key: `${g.key}|regular` });
    if (overtime > 0) lines.push({ ...base, description: `${g.position} — overtime`, quantity: overtime, rate: g.overtime_rate, source_key: `${g.key}|overtime` });
  }
  return lines;
}

/**
 * Draft erp invoices for the approved hours worked between `from` and `to`
 * that no invoice billed yet: one per client (or only `client`), for its
 * service period. Returns `{ created: [invoice names], lines, skipped }`;
 * `skipped` lists the clients left out because they have no Customer.
 */
export async function generateInvoices({ from, to, client = null } = {}) {
  if (!from || !to) loopar.throw('Set the service period.');
  if (parseDate(to) < parseDate(from)) loopar.throw('The period ends before it starts.');

  const timesheets = await loopar.db.getAll(TIMESHEET, ['id', 'name', 'total_hours', 'overtime_hours'], {
    status: { [Op.in]: ['Approved', 'Exported'] },
    week_start: { [Op.between]: [addDays(from, -6), to] },
  });
  if (!timesheets.length) return { created: [], lines: 0, skipped: [] };

  const otRatio = Object.fromEntries(timesheets.map((t) =>
    [t.id, num(t.total_hours) ? num(t.overtime_hours) / num(t.total_hours) : 0]));

  const rows = await loopar.db.query(LINE)
    .where({ parent_document: TIMESHEET })
    .whereIn('parent_id', timesheets.map((t) => t.id))
    .whereBetween('work_date', [from, to])
    .where((q) => q.whereNull('invoice').orWhere('invoice', ''))
    .select('name', 'parent_id', 'site', 'position', 'hours', 'bill_rate', 'overtime_multiplier');
  if (!rows.length) return { created: [], lines: 0, skipped: [] };

  const siteRows = await loopar.db.getAll('Staffing Site', ['name', 'site_name', 'client'], { name: { [Op.in]: [...new Set(rows.map((r) => r.site))] } });
  const siteClient = Object.fromEntries(siteRows.map((s) => [s.name, s.client]));
  const sites = Object.fromEntries(siteRows.map((s) => [s.name, s.site_name || s.name]));
  const positionRows = await loopar.db.getAll('Staffing Position', ['name', 'item'], { name: { [Op.in]: [...new Set(rows.map((r) => r.position))] } });
  const positions = Object.fromEntries(positionRows.map((p) => [p.name, p.item || null]));

  const byClient = new Map();
  for (const r of rows) {
    const c = siteClient[r.site];
    if (!c || (client && c !== client)) continue;
    if (!byClient.has(c)) byClient.set(c, []);
    byClient.get(c).push(r);
  }

  const created = [];
  const skipped = [];
  let billed = 0;
  for (const [c, clientRows] of byClient) {
    const customer = await loopar.db.getValue(CLIENT, 'customer', c, { ifNotFound: null });
    if (!customer) { skipped.push(c); continue; }

    // The invoice and the stamp on its hours succeed or fail together.
    await loopar.db.withTransaction(async () => {
      const invoice = await writeGeneratedInvoice({
        generator: { document: CLIENT, name: c },
        customer,
        title: `Staffing services, ${from} to ${to}`,
        period_start: from,
        period_end: to,
        lines: invoiceLines(clientRows, { otRatio, sites, positions }),
      });
      await loopar.db.query(LINE).whereIn('name', clientRows.map((r) => r.name)).update({ invoice });
      created.push(invoice);
    });
    billed += clientRows.length;
  }
  return { created, lines: billed, skipped };
}
