'use strict';

import { useForm, FormLayout } from '@loopar/form';
import { useFormValues } from '@form-context';
import { useDocument, useViewOptions } from '@loopar/document';
import { loopar } from 'loopar';
import { Check, ExternalLink, Video } from 'lucide-react';
import { award } from '@context/permissions';
import { cn } from '@cn/lib/utils';
import { useEffect, useState } from 'react';
import type definition from '../staffing-applicant.def.ts';

const applicantUrl = (name?) => `/desk/Job Applicant/update?name=${encodeURIComponent(name)}`;
const splitValues = (v?) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
/**
 * The Job Openings to pick from: the website form gets the open, published
 * ones with its meta (`publicForm`); the desk loads the same public list.
 */
function useOpenings(Document?) {
  const fromForm = Document?.publicForm?.openings;
  const [openings, setOpenings] = useState(fromForm || null);

  useEffect(() => {
    if (fromForm) return;
    let alive = true;
    loopar.call('Job Opening', 'openings', { freeze: false })
      .then((r) => alive && setOpenings(r?.openings || []))
      .catch(() => alive && setOpenings([]));
    return () => { alive = false; };
  }, [fromForm]);

  return openings || [];
}

/**
 * `job_openings` slot: one toggle per vacancy (open, published Job Opening),
 * stored comma-separated by name. Read-only views show the picked ones.
 */
function PositionsPicker({ data = {} }: Record<string, any>) {
  const { setValue } = useForm<typeof definition>();
  const { Document } = useDocument();
  const { readOnly } = useViewOptions();
  const readMode = (readOnly ?? Document?.readOnly) === true || [1, '1', true].includes(data.readonly);
  const formValues: Record<string, any> = useFormValues() ?? Document?.data ?? {};
  const selected = splitValues(formValues[data.name]);
  const openings = useOpenings(Document);
  const title = (name?) => openings.find((o) => o.name === name)?.title || name;

  const toggle = (name?) => {
    const next = selected.includes(name) ? selected.filter((o) => o !== name) : [...selected, name];
    setValue(data.name, next.join(','));
  };

  const label = <p className="text-sm font-medium leading-none">{data.label}</p>;

  if (readMode) {
    return (
      <div className="space-y-2">
        {label}
        {selected.length ? (
          <div className="flex flex-wrap gap-2">
            {selected.map((o) => (
              <span key={o} className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-sm text-primary">{title(o)}</span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">None selected</p>
        )}
      </div>
    );
  }

  // Picked openings that are no longer published stay visible (and removable).
  const choices = [...openings.map((o) => o.name), ...selected.filter((n) => !openings.some((o) => o.name === n))];

  return (
    <div className="space-y-2">
      {label}
      <div className="flex flex-wrap gap-2">
        {choices.map((o) => {
          const on = selected.includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(o)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors',
                on ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-accent'
              )}
            >
              {on && <Check className="size-3.5" />}
              {title(o)}
            </button>
          );
        })}
      </div>
      <p className="text-sm text-muted-foreground">
        {choices.length ? 'Pick every position you are applying for.' : 'No open positions right now.'}
      </p>
    </div>
  );
}

const SLOTS = { job_openings: PositionsPicker };

/**
 * The hiring pipeline (Screening, Interview, Hire…) is the erp Job
 * Applicant: this view adds the positions picker and a shortcut to it.
 * `children` must be passed through: the website's contact_form element
 * renders this same component and injects the honeypot, captcha and Send
 * button as children.
 */
/**
 * A video interview with the applicant (the meet app, when it is installed
 * here): a Meeting for this application, with the guest link emailed to them.
 */
const interviewUrl = (getValue?) => `/desk/Meeting/create?${new URLSearchParams({
  title: `Interview — ${getValue('full_name') || getValue('name')}`,
  guest_name: getValue('full_name') || '',
  guest_email: getValue('email') || '',
  // The hiring pipeline is the Job Applicant: the interview belongs to it (date, interviewer, stage, evaluations).
  document: getValue('job_applicant') ? 'Job Applicant' : 'Staffing Applicant',
  document_name: getValue('job_applicant') || getValue('name'),
}).toString()}`;

export default function StaffingApplicantForm({ children }: Record<string, any>) {
  const { getValue } = useForm<typeof definition>();
  const { Document }: Record<string, any> = useDocument() || {};
  const applicant = getValue('job_applicant');
  // A saved application in the desk (the website form renders this component too).
  const saved = Document?.meta?.action === 'update' && !Document?.isNew && !!getValue('name');

  const actions = {
    ...(applicant ? { openApplicant: { label: 'Open job applicant', icon: ExternalLink, to: applicantUrl(applicant), group: 'open' } } : {}),
    ...(saved && award('Meeting', 'create') ? {
      videoInterview: { label: 'Video interview', icon: Video, to: interviewUrl(getValue), inModal: true },
    } : {}),
  };

  return <FormLayout slots={SLOTS} actions={actions}>{children}</FormLayout>;
}
