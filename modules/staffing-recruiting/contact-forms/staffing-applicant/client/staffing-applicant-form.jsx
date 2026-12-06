'use strict';

import { useForm, FormLayout } from '@loopar/form';
import { useFormValues } from '@form-context';
import { useDocument, useViewOptions } from '@loopar/document';
import { loopar } from 'loopar';
import { Check, ExternalLink, Video } from 'lucide-react';
import { award } from '@context/auth-context';
import { cn } from '@cn/lib/utils';

const applicantUrl = (name) => `/desk/Job Applicant/update?name=${encodeURIComponent(name)}`;
const splitValues = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const lines = (v) => String(v || '').split('\n').map((s) => s.trim()).filter(Boolean);

/**
 * `areas_of_interest` slot: one toggle per option of the slot (its `options`,
 * one per line), stored comma-separated. Read-only views show the picked ones.
 */
function AreasPicker({ data = {} }) {
  const { setValue } = useForm();
  const { Document } = useDocument();
  const { readOnly } = useViewOptions();
  const readMode = (readOnly ?? Document?.readOnly) === true || [1, '1', true].includes(data.readonly);
  const formValues = useFormValues() ?? Document?.data ?? {};
  const selected = splitValues(formValues[data.name]);
  const options = lines(data.options);

  const toggle = (option) => {
    const next = selected.includes(option) ? selected.filter((o) => o !== option) : [...selected, option];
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
              <span key={o} className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-sm text-primary">{o}</span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">None selected</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {label}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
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
              {o}
            </button>
          );
        })}
      </div>
      <p className="text-sm text-muted-foreground">Pick every area you are interested in.</p>
    </div>
  );
}

const SLOTS = { areas_of_interest: AreasPicker };

/**
 * The hiring pipeline (Screening, Interview, Hire…) is the erp Job
 * Applicant: this view adds the areas picker and a shortcut to it.
 * `children` must be passed through: the website's contact_form element
 * renders this same component and injects the honeypot, captcha and Send
 * button as children.
 */
/**
 * A video interview with the applicant (the meet app, when it is installed
 * here): a Meeting for this application, with the guest link emailed to them.
 */
const interviewUrl = (getValue) => `/desk/Meeting/create?${new URLSearchParams({
  title: `Interview — ${getValue('full_name') || getValue('name')}`,
  guest_name: getValue('full_name') || '',
  guest_email: getValue('email') || '',
  // The hiring pipeline is the Job Applicant: the interview belongs to it (date, interviewer, stage, evaluations).
  document: getValue('job_applicant') ? 'Job Applicant' : 'Staffing Applicant',
  document_name: getValue('job_applicant') || getValue('name'),
}).toString()}`;

export default function StaffingApplicantForm({ children }) {
  const { getValue } = useForm();
  const { Document } = useDocument() || {};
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
