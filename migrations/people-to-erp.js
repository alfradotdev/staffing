'use strict';

/*
 * One-time migration (1.15.0): people moved to the erp hr module.
 *
 *   Staffing Position      → Job Position (category, active, default pay
 *                            rate, description, billing item); the staffing
 *                            position keeps how it is sold, same name.
 *   Staffing Settings      → HR Settings (overtime threshold, document alert
 *                            days, recruiting and scheduling emails).
 *   Staffing Worker        → Employee, with the worker's own code; its
 *                            positions and pay rates become the employee's.
 *                            The worker keeps the agency's data.
 *   Staffing Worker Document → Employee Document (+ its type catalog).
 *   Staffing Job Opening   → Job Opening, same code.
 *   Staffing Applicant     → Job Applicant for every application that is
 *                            not spam, with its stage and history; the
 *                            website form keeps its answers.
 *   Staffing Shift         → Shift, same code (site → its location).
 *   Staffing Timesheet     → Timesheet, same code (lines keep their rates
 *                            and the invoice that billed them).
 *
 * The old columns and tables survive the schema update as orphans, so they
 * are read here. Each step removes what it moved only when nothing in it
 * failed; otherwise it stays and the next update retries. Idempotent.
 */

import { loopar, CHILD_POSITION_COLUMN } from 'loopar';

const SINGLE_VALUES = 'Document Single Values';
const q = () => loopar.db.qx();
const schema = () => q().schema;
const has = async (table, column = null) => (await schema().hasTable(table)) && (!column || await schema().hasColumn(table, column));
const clean = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');
const text = (v) => { const s = String(v ?? '').trim(); return s || null; };
const day = (v) => (v ? (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10) : null);
const on = (v) => loopar.utils.trueValue(v) ? 1 : 0;
const exists = async (entity, name) => !!(await q()(entity).where({ name }).first('id'));

async function dropColumns(table, columns) {
  for (const column of columns) if (await has(table, column)) await loopar.db.dropOrphanColumn(table, column);
}

async function dropTables(...tables) {
  for (const table of tables) if (await has(table)) await schema().dropTable(table);
}

/** Removes what the tenant kept of entities the app no longer ships: grants and workflows. */
async function forget(entities, workflows = []) {
  if (await has('Permission')) {
    // Names matched in JS: MySQL compares case-insensitively.
    const grants = (await q()('Permission').select('id', 'document')).filter((p) => entities.includes(p.document));
    if (grants.length) await q()('Permission').whereIn('id', grants.map((p) => p.id)).delete();
  }
  if (workflows.length && await has('Workflow')) {
    const ids = (await q()('Workflow').select('id', 'name')).filter((w) => workflows.includes(w.name)).map((w) => w.id);
    if (ids.length) {
      for (const child of ['Workflow State', 'Workflow Transition']) {
        if (await has(child)) await q()(child).where({ parent_document: 'Workflow' }).whereIn('parent_id', ids).delete();
      }
      await q()('Workflow').whereIn('id', ids).delete();
    }
  }
}

/** Runs one step; returns whether it finished without failures. */
async function step(label, fn) {
  try {
    const failed = await fn();
    if (failed) console.error(`[staffing] ${label}: ${failed} record(s) not moved; the old data stays for the next update.`);
    return !failed;
  } catch (e) {
    console.error(`[staffing] ${label} failed:`, e.message);
    return false;
  }
}

/* ------------------------------------------------------------ positions */

async function movePositions() {
  const POSITION = 'Staffing Position';
  const OLD = ['category', 'active', 'default_pay_rate', 'description', 'item'];
  if (!(await has(POSITION)) || !loopar.getRef('Job Position', false)) return 0;
  const columns = [];
  for (const column of OLD) if (await has(POSITION, column)) columns.push(column);

  let failed = 0;
  for (const row of await q()(POSITION).select('id', 'name', 'job_position', ...columns)) {
    try {
      if (!(await exists('Job Position', row.name))) {
        const doc = await loopar.newDocument('Job Position', {
          name: row.name, category: text(row.category), active: columns.includes('active') ? on(row.active) : 1,
          default_pay_rate: row.default_pay_rate ?? null, description: text(row.description), item: text(row.item),
        });
        doc.__KEEP_NAME__ = true;
        await doc.save({ validate: false });
      }
      if (row.job_position !== row.name) await q()(POSITION).where({ id: row.id }).update({ job_position: row.name });
    } catch (e) {
      failed++;
      console.error(`[staffing] position ${row.name} not moved to a Job Position:`, e.message);
    }
  }
  if (!failed) await dropColumns(POSITION, columns);
  return failed;
}

/* ------------------------------------------------------------- settings */

async function moveSettings() {
  const MOVED = {
    overtime_threshold_hours: 'overtime_threshold_hours', document_alert_days: 'document_alert_days',
    recruiting_notify_email: 'recruiting_notify_email', operations_notify_email: 'scheduling_notify_email',
  };
  if (!(await has(SINGLE_VALUES)) || !loopar.getRef('HR Settings', false)) return 0;
  const rows = await q()(SINGLE_VALUES).where({ document: 'Staffing Settings' }).whereIn('field', Object.keys(MOVED)).select('field', 'value');
  if (!rows.length) return 0;

  const settings = await loopar.getDocument('HR Settings');
  const stored = Object.fromEntries((await q()(SINGLE_VALUES).where({ document: 'HR Settings' }).select('field', 'value')).map((r) => [r.field, r.value]));
  let changed = false;
  for (const { field, value } of rows) {
    const target = MOVED[field];
    // Only what HR Settings never had set (a default shown on the form is not a stored value).
    if (text(value) && !text(stored[target])) {
      settings[target] = value;
      changed = true;
    }
  }
  if (changed) await settings.save({ validate: false });
  await q()(SINGLE_VALUES).where({ document: 'Staffing Settings' }).whereIn('field', Object.keys(MOVED)).delete();
  return 0;
}

/* -------------------------------------------------------------- workers */

async function moveWorkers() {
  const WORKER = 'Staffing Worker';
  const POSITIONS = 'Staffing Worker Position';
  const OLD = ['full_name', 'preferred_name', 'status', 'phone', 'email', 'address', 'city', 'state', 'zip_code', 'hire_date', 'termination_date',
    'employment_type', 'payroll_id', 'user', 'emergency_contact_name', 'emergency_contact_phone'];
  if (!(await has(WORKER, 'full_name')) || !loopar.getRef('Employee', false)) return 0;
  const columns = [];
  for (const column of OLD) if (await has(WORKER, column)) columns.push(column);
  const withPositions = await has(POSITIONS);

  let failed = 0;
  for (const row of await q()(WORKER).select('id', 'name', 'employee', ...columns)) {
    try {
      if (!(await exists('Employee', row.name))) {
        const positions = withPositions
          ? (await q()(POSITIONS).where({ parent_id: row.id, parent_document: WORKER }).orderBy(CHILD_POSITION_COLUMN))
              .filter((p) => p.position)
              .map((p) => ({ job_position: p.position, pay_rate: p.pay_rate ?? null, qualified_on: day(p.qualified_on) }))
          : [];
        const { createEmployee } = await loopar.api('Employee');
        await createEmployee({
          name: row.name,
          full_name: clean(row.full_name) || row.name, preferred_name: text(row.preferred_name),
          status: ['Onboarding', 'Active', 'Inactive', 'Terminated'].includes(row.status) ? row.status : 'Active',
          phone: text(row.phone), email: text(row.email),
          address: text(row.address), city: text(row.city), state: text(row.state), zip_code: text(row.zip_code),
          hire_date: day(row.hire_date), termination_date: day(row.termination_date),
          employment_type: text(row.employment_type) || 'Full-time', payroll_id: text(row.payroll_id), user: text(row.user),
          emergency_contact_name: text(row.emergency_contact_name), emergency_contact_phone: text(row.emergency_contact_phone),
          // The same position listed twice would be refused: the first row wins.
          positions: positions.filter((p, i) => positions.findIndex((o) => o.job_position === p.job_position) === i),
        });
      }
      if (row.employee !== row.name) await q()(WORKER).where({ id: row.id }).update({ employee: row.name });
    } catch (e) {
      failed++;
      console.error(`[staffing] worker ${row.name} not moved to an Employee:`, e.message);
    }
  }
  if (!failed) {
    await dropColumns(WORKER, columns);
    await dropTables(POSITIONS);
    await forget([POSITIONS]);
  }
  return failed;
}

/* ------------------------------------------------------------ documents */

async function moveDocuments() {
  const OLD = 'Staffing Worker Document';
  if (!(await has(OLD)) || !loopar.getRef('Employee Document', false)) return 0;

  let failed = 0;
  // Each moved row is marked, so a retry after a failure never copies it twice.
  if (!(await has(OLD, 'moved_to'))) await schema().alterTable(OLD, (t) => { t.string('moved_to').nullable(); });
  for (const row of await q()(OLD).select('*')) {
    if (row.moved_to) continue;
    try {
      await loopar.db.withTransaction(async () => {
        const type = clean(row.document_type) || 'Other';
        if (!(await exists('Employee Document Type', type))) {
          const doc = await loopar.newDocument('Employee Document Type', { name: type, active: 1 });
          doc.__KEEP_NAME__ = true;
          await doc.save({ validate: false });
        }
        const doc = await loopar.newDocument('Employee Document', {
          employee: row.worker, document_type: type, number_last4: text(row.number_last4),
          issued_on: day(row.issued_on), expires_on: day(row.expires_on), attachment: row.attachment || null, notes: text(row.notes),
        });
        await doc.save({ validate: false });
        await q()(OLD).where({ id: row.id }).update({ moved_to: doc.name });
      });
    } catch (e) {
      failed++;
      console.error(`[staffing] worker document ${row.name} not moved to an Employee Document:`, e.message);
    }
  }
  if (!failed) {
    await dropTables(OLD);
    await forget([OLD]);
  }
  return failed;
}

/* ---------------------------------------------------------- job openings */

async function moveOpenings() {
  const OLD = 'Staffing Job Opening';
  if (!(await has(OLD)) || !loopar.getRef('Job Opening', false)) return 0;
  const withSite = await has(OLD, 'site');

  let failed = 0;
  for (const row of await q()(OLD).select('*')) {
    try {
      if (await exists('Job Opening', row.name)) continue;
      let location = text(row.location);
      if (!location && withSite && row.site) {
        const address = await loopar.db.getValue('Staffing Site', 'customer_address', row.site, { ifNotFound: null });
        location = address ? await loopar.db.getValue('Customer Address', 'title', address, { ifNotFound: null }) : null;
      }
      const doc = await loopar.newDocument('Job Opening', {
        name: row.name, title: clean(row.title) || row.name, status: text(row.status) || 'Draft', published: on(row.published),
        job_position: row.position, openings: row.openings ?? 1, employment_type: text(row.employment_type) || 'Full-time',
        schedule: text(row.shifts), pay_min: row.pay_min ?? null, pay_max: row.pay_max ?? null, location,
        summary: text(row.summary), description: text(row.description), requirements: text(row.requirements),
      });
      doc.__KEEP_NAME__ = true;
      await doc.save({ validate: false });
    } catch (e) {
      failed++;
      console.error(`[staffing] job opening ${row.name} not moved to a Job Opening:`, e.message);
    }
  }
  if (!failed) {
    await dropTables(OLD);
    await forget([OLD]);
  }
  return failed;
}

/* ------------------------------------------------------------ applicants */

async function moveApplicants() {
  const APPLICANT = 'Staffing Applicant';
  const OLD = ['stage', 'source', 'job_opening', 'position', 'interview_at', 'interviewer', 'rejection_reason', 'worker', 'recruiter_notes'];
  const STAGES = ['New', 'Screening', 'Interview', 'Background Check', 'Offer', 'Hired', 'Rejected', 'Withdrawn'];
  const REASONS = { 'Failed Background Check': 'Failed Screening', 'No License': 'Not Qualified' };
  if (!(await has(APPLICANT, 'stage')) || !loopar.getRef('Job Applicant', false)) return 0;
  const columns = [];
  for (const column of OLD) if (await has(APPLICANT, column)) columns.push(column);

  let failed = 0;
  for (const row of await q()(APPLICANT).select('*')) {
    if (row.job_applicant || row.status === 'Spam' || row.__deleted_at__) continue;
    try {
      await loopar.db.withTransaction(async () => {
        const stage = STAGES.includes(row.stage) ? row.stage : 'New';
        const employee = row.worker && await exists('Employee', row.worker) ? row.worker : null;
        const asked = [
          row.applying_for ? `Requested role: ${row.applying_for}` : null,
          row.areas_of_interest ? `Areas of interest: ${String(row.areas_of_interest).split(',').join(', ')}` : null,
          text(row.recruiter_notes),
        ].filter(Boolean).join('\n');
        const doc = await loopar.newDocument('Job Applicant', {
          full_name: clean(row.full_name) || row.name, email: text(row.email), phone: text(row.phone),
          location: text(row.city_state), availability: text(row.availability), experience: text(row.experience), resume: row.resume || null,
          source: text(row.source) || 'Website',
          job_opening: row.job_opening && await exists('Job Opening', row.job_opening) ? row.job_opening : null,
          job_position: row.position && await exists('Job Position', row.position) ? row.position : null,
          interviewer: text(row.interviewer), notes: asked || null,
          generator_document: APPLICANT, generator_name: row.name,
        });
        await doc.save({ validate: false });
        // As it was: a new record starts in the first stage and clears what only later stages set.
        await q()('Job Applicant').where({ name: doc.name }).update({
          stage, employee, interview_at: row.interview_at || null,
          rejection_reason: stage === 'Rejected' ? (REASONS[row.rejection_reason] || text(row.rejection_reason)) : null,
        });
        if (employee) await q()('Employee').where({ name: employee }).update({ job_applicant: doc.name });
        await q()(APPLICANT).where({ id: row.id }).update({ job_applicant: doc.name });
      });
    } catch (e) {
      failed++;
      console.error(`[staffing] applicant ${row.name} not moved to a Job Applicant:`, e.message);
    }
  }
  if (!failed) {
    await dropColumns(APPLICANT, columns);
    await forget([], [APPLICANT]);
  }
  return failed;
}

/* ---------------------------------------------------- shifts & timesheets */

/** Copies the rows of a child table under their new parent, mapping columns. */
async function copyChildren(oldChild, oldParent, oldId, newChild, newParent, newId, map) {
  const rows = await q()(oldChild).where({ parent_id: oldId, parent_document: oldParent }).orderBy(CHILD_POSITION_COLUMN);
  for (const [i, row] of rows.entries()) {
    await q()(newChild).insert({
      name: loopar.getUniqueKey(), parent_id: newId, parent_document: newParent,
      [CHILD_POSITION_COLUMN]: row[CHILD_POSITION_COLUMN] ?? i, ...(await map(row)),
    });
  }
}

/** Location (Customer Address) and customer of a site, cached. */
function siteLookup() {
  const cache = new Map();
  return async (site) => {
    if (!site) return { location: null, customer: null };
    if (!cache.has(site)) {
      const location = await loopar.db.getValue('Staffing Site', 'customer_address', site, { ifNotFound: null }) || null;
      const customer = location ? await loopar.db.getValue('Customer Address', 'customer', location, { ifNotFound: null }) || null : null;
      cache.set(site, { location, customer });
    }
    return cache.get(site);
  };
}

async function moveShifts() {
  const OLD = 'Staffing Shift';
  const OLD_SEATS = 'Staffing Shift Assignment';
  if (!(await has(OLD)) || !loopar.getRef('Shift', false)) return 0;
  const place = siteLookup();

  let failed = 0;
  for (const row of await q()(OLD).select('*')) {
    try {
      if (await exists('Shift', row.name)) continue;
      await loopar.db.withTransaction(async () => {
        const { location, customer } = await place(row.site);
        // Stored as it was (a past shift may seat someone who has since left).
        await loopar.db.insertRow('Shift', {
          name: row.name, job_position: row.position, location, customer, status: row.status || 'Open',
          shift_date: day(row.shift_date), start_time: row.start_time, end_time: row.end_time,
          break_minutes: row.break_minutes ?? 0, headcount: row.headcount ?? 1,
          assigned_count: row.assigned_count ?? 0, scheduled_hours: row.scheduled_hours ?? null, notes: text(row.notes),
        });
        const { id } = await q()('Shift').where({ name: row.name }).first('id');
        if (await has(OLD_SEATS)) {
          await copyChildren(OLD_SEATS, OLD, row.id, 'Shift Assignment', 'Shift', id, (s) => ({
            employee: s.worker, status: s.status || 'Assigned', check_in: s.check_in || null, check_out: s.check_out || null,
            hours: s.hours ?? null, check_in_distance_m: s.check_in_distance_m ?? null, check_out_distance_m: s.check_out_distance_m ?? null,
          }));
        }
      });
    } catch (e) {
      failed++;
      console.error(`[staffing] shift ${row.name} not moved to a Shift:`, e.message);
    }
  }
  if (!failed) {
    await dropTables(OLD_SEATS, OLD);
    await forget([OLD, OLD_SEATS]);
  }
  return failed;
}

async function moveTimesheets() {
  const OLD = 'Staffing Timesheet';
  const OLD_LINES = 'Staffing Timesheet Line';
  if (!(await has(OLD)) || !loopar.getRef('Timesheet', false)) return 0;
  const place = siteLookup();

  let failed = 0;
  for (const row of await q()(OLD).select('*')) {
    try {
      if (await exists('Timesheet', row.name)) continue;
      await loopar.db.withTransaction(async () => {
        await loopar.db.insertRow('Timesheet', {
          name: row.name, employee: row.worker, week_start: day(row.week_start), status: row.status || 'Draft',
          total_hours: row.total_hours ?? 0, regular_hours: row.regular_hours ?? 0, overtime_hours: row.overtime_hours ?? 0,
          gross_pay: row.gross_pay ?? 0, billable_amount: row.billable_amount ?? 0,
          review_notes: text(row.review_notes), payroll_batch: text(row.payroll_batch),
        });
        const { id } = await q()('Timesheet').where({ name: row.name }).first('id');
        if (await has(OLD_LINES)) {
          await copyChildren(OLD_LINES, OLD, row.id, 'Timesheet Line', 'Timesheet', id, async (l) => ({
            work_date: day(l.work_date), shift: l.shift || null, ...(await place(l.site)), job_position: l.position,
            hours: l.hours ?? 0, pay_rate: l.pay_rate ?? null, bill_rate: l.bill_rate ?? null,
            overtime_multiplier: l.overtime_multiplier ?? null, invoice: text(l.invoice),
          }));
        }
      });
    } catch (e) {
      failed++;
      console.error(`[staffing] timesheet ${row.name} not moved to a Timesheet:`, e.message);
    }
  }
  if (!failed) {
    await dropTables(OLD_LINES, OLD);
    await forget([OLD, OLD_LINES], [OLD]);
    // The module only held the timesheets and the old invoices.
    if (await has('Module')) {
      const gone = (await q()('Module').select('id', 'name')).filter((m) => m.name === 'staffing-billing');
      if (gone.length) await q()('Module').whereIn('id', gone.map((m) => m.id)).delete();
    }
  }
  return failed;
}

/** Runs every step in order; a later step waits for the ones it reads from. */
export async function movePeopleToErp() {
  const positions = await step('positions', movePositions);
  await step('hr settings', moveSettings);
  const workers = positions && await step('workers', moveWorkers);
  if (workers) await step('worker documents', moveDocuments);
  const openings = positions && await step('job openings', moveOpenings);
  if (workers && openings) await step('applicants', moveApplicants);
  const shifts = workers && await step('shifts', moveShifts);
  if (shifts) await step('timesheets', moveTimesheets);
}
