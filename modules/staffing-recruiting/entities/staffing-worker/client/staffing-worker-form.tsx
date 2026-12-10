'use strict';

import { useEffect, useState } from 'react';
import { useForm, FormLayout } from '@loopar/form';
import { loopar } from 'loopar';
import { Link } from '@link';
import { Button } from '@cn/components/ui/button';
import { Copy, IdCard, Smartphone } from 'lucide-react';
import { Barcode, printBarcodeCard } from '@loopar/tools/barcode';
import type definition from '../staffing-worker.def.ts';

function LinkDialog({ url, emailed, email }: Record<string, any>) {
  const copy = () => navigator.clipboard?.writeText(url).then(() => loopar.notify('Link copied.'));
  return (
    <div className="space-y-3 text-left">
      <p className="text-sm">
        {emailed ? `Emailed to ${email}. ` : 'Send this link to the worker (text or WhatsApp). '}
        Any previous clock link stopped working.
      </p>
      <div className="flex gap-2">
        <input readOnly value={url} className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-xs" onFocus={(e) => e.target.select()} />
        <Button type="button" variant="secondary" size="sm" onClick={copy}><Copy className="size-4" /></Button>
      </div>
    </div>
  );
}

const SEAT_TONE = {
  Completed: 'text-emerald-600',
  'Checked In': 'text-sky-600',
  'Pending Approval': 'text-amber-600',
  'No Show': 'text-destructive',
};

/** The worker's shifts (the erp schedule of its employee), past week to two weeks ahead. */
function WorkerShifts() {
  const { getValue } = useForm<typeof definition>();
  const name = getValue('name');
  const [shifts, setShifts] = useState(null);

  useEffect(() => {
    if (!name) return;
    let live = true;
    loopar.call('Staffing Worker', 'shifts', {
      query: { name },
      freeze: false,
      success: (r?) => live && setShifts(r?.shifts || []),
      error: () => live && setShifts([]),
    });
    return () => { live = false; };
  }, [name]);

  if (!name) return <p className="text-sm text-muted-foreground">Save the worker to see their shifts.</p>;
  if (shifts === null) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!shifts.length) return <p className="text-sm text-muted-foreground">No shifts from last week to two weeks ahead.</p>;

  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="divide-y rounded-md border">
      {shifts.map((s) => (
        <Link
          key={s.shift}
          to={`/desk/Shift/update?name=${encodeURIComponent(s.shift)}`}
          bare
          className={`flex items-center gap-3 px-3 py-2 text-sm hover:bg-muted/50 ${s.shift_date < today ? 'opacity-60' : ''}`}
        >
          <span className="w-24 shrink-0 font-medium">{s.shift_date}</span>
          <span className="w-28 shrink-0 tabular-nums">{s.start_time}–{s.end_time}</span>
          <span className="min-w-0 flex-1 truncate">{[s.job_position, s.site].filter(Boolean).join(' · ')}</span>
          <span className={`shrink-0 text-xs ${SEAT_TONE[s.status] || 'text-muted-foreground'}`}>{s.status}</span>
        </Link>
      ))}
    </div>
  );
}

const SLOTS = { worker_shifts: WorkerShifts };

/**
 * Worker form + mobile clock link and printable badge (both the
 * employee's). Staffing Worker
 * extends the erp Employee (Entity `extends_entity`): this form is the
 * employee's ("General" tab, fields `employee__<field>`) with the worker's
 * own fields, and its record name is the employee's.
 */
export default function StaffingWorkerForm() {
  const { getValue } = useForm<typeof definition>();
  const name = getValue('name');
  // The badge and the phone clock are the employee's (erp): the worker shares its code.
  const badge = getValue('employee__badge_code');
  const fullName = getValue('employee__preferred_name') || getValue('employee__full_name') || name;
  const employee = name;

  const sendLink = (e?) => {
    e.preventDefault();
    loopar.confirm('Send a new clock-in link to this worker? The previous link will stop working.', () =>
      loopar.call('Employee', 'sendClockLink', {
        query: { name: employee },
        success: (r?) => {
          loopar.dialog({ type: 'alert', title: 'Clock-in link', content: <LinkDialog url={r.url} emailed={r.emailed} email={r.email} /> });
          loopar.refresh();
        },
      }));
  };

  const badgeDialog = (e?) => {
    e.preventDefault();
    loopar.dialog({
      type: 'alert',
      title: 'Badge',
      content: (
        <div className="space-y-3 text-left">
          <div className="rounded-md border bg-white p-3">
            <Barcode id="worker-badge-barcode" value={badge} className="h-24 w-full" />
          </div>
          <Button type="button" variant="secondary" onClick={() => printBarcodeCard({ barcodeId: 'worker-badge-barcode', title: fullName, subtitle: name, documentTitle: badge })}>
            Print badge
          </Button>
        </div>
      ),
    });
  };

  const actions: Record<string, any> = {};
  if (name) actions.clockLink = { label: 'Clock link', icon: Smartphone, onClick: sendLink };
  if (name && badge) actions.badge = { label: 'Badge', icon: IdCard, onClick: badgeDialog };

  return <FormLayout slots={SLOTS} actions={actions} />;
}
