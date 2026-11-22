'use strict';

import { ListLayout } from '@loopar/list';
import { loopar } from 'loopar';
import { CalendarRange, Download, Receipt } from 'lucide-react';

const lastMonday = () => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7);
  return d.toISOString().slice(0, 10);
};

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Monday to Sunday of last week. */
const lastWeek = () => {
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - 7);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { from: iso(monday), to: iso(sunday) };
};

const INPUT = 'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm';

/**
 * Timesheet list + "Generate week" (Draft timesheets from the completed
 * shifts of a week), "Export payroll" and "Generate invoices" (one Draft
 * invoice per client from the unbilled approved hours of a period).
 */
export default function StaffingTimesheetList() {
  const generate = (e) => {
    e.preventDefault();
    const values = { week_start: lastMonday() };
    loopar.dialog({
      type: 'confirm',
      title: 'Generate timesheets',
      content: (
        <label className="block space-y-1.5 text-left">
          <span className="text-sm font-medium">Any day of the week</span>
          <input
            type="date"
            defaultValue={values.week_start}
            onChange={(ev) => { values.week_start = ev.target.value; }}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
          />
          <span className="block text-xs text-muted-foreground">
            Creates or rebuilds the Draft timesheet of every worker with completed shifts that week.
          </span>
        </label>
      ),
      ok: () => loopar.call('Staffing Timesheet', 'generateWeek', {
        body: values,
        success: (r) => {
          loopar.notify?.(`Week of ${r.week}: ${r.created} created, ${r.updated} updated, ${r.skipped} already submitted.`);
          loopar.refresh();
        },
      }),
    });
  };

  const weekDialog = (title, description, onOk) => {
    const values = { week_start: lastMonday() };
    loopar.dialog({
      type: 'confirm',
      title,
      content: (
        <label className="block space-y-1.5 text-left">
          <span className="text-sm font-medium">Any day of the week</span>
          <input
            type="date"
            defaultValue={values.week_start}
            onChange={(ev) => { values.week_start = ev.target.value; }}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
          />
          <span className="block text-xs text-muted-foreground">{description}</span>
        </label>
      ),
      ok: () => onOk(values),
    });
  };

  const exportPayroll = (e) => {
    e.preventDefault();
    weekDialog('Export payroll', 'Downloads a CSV of the Approved timesheets of that week and marks them Exported.', (values) =>
      loopar.call('Staffing Timesheet', 'exportPayroll', {
        body: values,
        success: (r) => {
          const url = URL.createObjectURL(new Blob([r.csv], { type: 'text/csv' }));
          const a = Object.assign(document.createElement('a'), { href: url, download: r.filename });
          a.click();
          URL.revokeObjectURL(url);
          loopar.notify(`Exported ${r.count} timesheet(s) in batch ${r.batch}.`);
          loopar.refresh();
        },
      }));
  };

  const generateInvoices = (e) => {
    e.preventDefault();
    const values = lastWeek();
    loopar.dialog({
      type: 'confirm',
      title: 'Generate invoices',
      content: (
        <div className="grid grid-cols-2 gap-3 text-left">
          <label className="space-y-1.5">
            <span className="text-sm font-medium">Service from</span>
            <input type="date" defaultValue={values.from} className={INPUT} onChange={(ev) => { values.from = ev.target.value; }} />
          </label>
          <label className="space-y-1.5">
            <span className="text-sm font-medium">Service to</span>
            <input type="date" defaultValue={values.to} className={INPUT} onChange={(ev) => { values.to = ev.target.value; }} />
          </label>
          <p className="col-span-2 text-xs text-muted-foreground">
            Bills the approved hours of the period that no invoice charged yet: one Draft invoice per client, to review and issue in Invoices.
          </p>
        </div>
      ),
      ok: () => loopar.call('Staffing Timesheet', 'generateInvoices', {
        body: values,
        success: (r) => {
          const made = r.created?.length ? `Created ${r.created.join(', ')} (${r.lines} timesheet lines).` : 'Nothing to bill in that period.';
          const left = r.skipped?.length ? ` Not billed, no Customer: ${r.skipped.join(', ')}.` : '';
          loopar.notify(made + left);
          loopar.refresh();
        },
      }),
    });
  };

  return (
    <ListLayout
      actions={{
        generateWeek: { label: 'Generate week', icon: CalendarRange, onClick: generate },
        exportPayroll: { label: 'Export payroll', icon: Download, onClick: exportPayroll },
        generateInvoices: { label: 'Generate invoices', icon: Receipt, onClick: generateInvoices },
      }}
    />
  );
}
