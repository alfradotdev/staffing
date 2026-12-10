'use strict';

import { useCallback, useEffect, useMemo, useState } from 'react';
import loopar, { __ } from 'loopar';
import { PageLayout } from '@loopar/page';
import { EntryModal } from '@loopar/entry-modal-host';
import { Button } from '@cn/components/ui/button';
import { cn } from '@cn/lib/utils';
import { Building2, CalendarClock, MapPin, Pencil, Plus, RefreshCw, ScanLine, Search, ShieldCheck, Users } from 'lucide-react';

const call = (action?, body?) => new Promise<any>((resolve, reject) => {
  loopar.call('Operations Manager', action, { body, freeze: false, success: resolve, error: reject });
});

/** The page refreshes by itself this often (stations going online, workers arriving). */
const REFRESH_MS = 60 * 1000;

const STATUS = {
  Active: 'bg-green-500/10 text-green-700 dark:text-green-300',
  Prospect: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
  Planned: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
  'On Hold': 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  Paused: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
};
const Badge = ({ value }: Record<string, any>) => (value
  ? <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', STATUS[value] || 'bg-muted text-muted-foreground')}>{value}</span>
  : null);

const desk = (entity?, action?, query: Record<string, any> = {}) => {
  const q = new URLSearchParams(query).toString();
  return `/desk/${entity}/${action}${q ? `?${q}` : ''}`;
};

function ClientList({ clients, selected, onSelect, onNew }: Record<string, any>) {
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const text = q.trim().toLowerCase();
    return text ? clients.filter((c) => c.title.toLowerCase().includes(text) || c.name.toLowerCase().includes(text)) : clients;
  }, [clients, q]);

  return (
    <aside className="flex flex-col gap-3 rounded-xl border bg-card p-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-8rem)]">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2 top-2.5 size-4 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={__('Search clients')}
            className="h-9 w-full rounded-md border border-input bg-transparent pl-8 pr-2 text-sm"
          />
        </div>
        <Button size="icon" variant="secondary" className="size-9" title={__('New client')} onClick={onNew}><Plus className="size-4" /></Button>
      </div>
      <ul className="-mx-1 flex-1 overflow-y-auto">
        {shown.map((c) => (
          <li key={c.name}>
            <button
              type="button"
              onClick={() => onSelect(c.name)}
              className={cn('flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-secondary/50',
                selected === c.name && 'bg-secondary font-medium')}
            >
              <span className="min-w-0">
                <span className="block truncate">{c.title}</span>
                <span className="block text-xs text-muted-foreground">{c.sites} {c.sites === 1 ? __('site') : __('sites')}{c.industry ? ` · ${c.industry}` : ''}</span>
              </span>
              <Badge value={c.status} />
            </button>
          </li>
        ))}
        {!shown.length && <li className="px-2 py-4 text-sm text-muted-foreground">{__('No clients found.')}</li>}
      </ul>
    </aside>
  );
}

function StationRow({ station, onOpen }: Record<string, any>) {
  const state = !station.active ? ['bg-muted-foreground/40', __('Inactive')]
    : station.online ? ['bg-green-500', __('Online')]
    : station.linked ? ['bg-amber-500', __('Offline')]
    : ['bg-muted-foreground/40', __('No device')];
  return (
    <tr className="cursor-pointer hover:bg-secondary/40" onClick={() => onOpen(station)}>
      <td className="px-3 py-2 font-medium">{station.station_name}</td>
      <td className="px-3 py-2"><span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{station.stage || '—'}</span></td>
      <td className="px-3 py-2 text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className={cn('size-2 rounded-full', state[0])} />{state[1]}</span>
      </td>
      <td className="px-3 py-2 text-muted-foreground">{station.operator || '—'}</td>
    </tr>
  );
}

const dayLabel = (date?) => {
  const d = new Date(`${date}T12:00:00`);
  const today = new Date();
  const same = (a?, b?) => a.toDateString() === b.toDateString();
  if (same(d, today)) return __('Today');
  const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
  if (same(d, tomorrow)) return __('Tomorrow');
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};
const time12 = (hhmm?) => {
  const [h, m] = String(hhmm || '').split(':').map(Number);
  if (Number.isNaN(h)) return hhmm;
  return new Date(2000, 0, 1, h, m || 0).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

/** The site's shifts of the coming days, by day: each one opens in the modal. */
function ShiftList({ shifts, onOpen }: Record<string, any>) {
  if (!shifts.length) return <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground"><CalendarClock className="size-4" />{__('No shifts in the coming days.')}</p>;
  const days = [];
  for (const s of shifts) {
    const last = days[days.length - 1];
    if (last?.date === s.date) last.items.push(s);
    else days.push({ date: s.date, items: [s] });
  }
  return (
    <div className="divide-y">
      {days.map((day) => (
        <div key={day.date}>
          <p className="bg-secondary/30 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{dayLabel(day.date)}</p>
          <ul className="divide-y">
            {day.items.map((s) => {
              const short = s.filled < s.headcount && s.status !== 'Cancelled';
              return (
                <li key={s.name}>
                  <button type="button" onClick={() => onOpen(s)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-left text-sm hover:bg-secondary/40">
                    <span className="w-36 shrink-0 font-medium">{time12(s.start)}–{time12(s.end)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block">{s.position}</span>
                      <span className="block truncate text-xs text-muted-foreground">{s.people.length ? s.people.join(', ') : __('Nobody assigned')}</span>
                    </span>
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', short ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'bg-green-500/10 text-green-700 dark:text-green-300')}>
                      {s.filled}/{s.headcount}
                    </span>
                    {s.on_site > 0 && <span className="text-xs text-green-700 dark:text-green-300">{s.on_site} {__('on site')}</span>}
                    {s.status === 'Cancelled' && <Badge value="Cancelled" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function SiteCard({ site, open }: Record<string, any>) {
  const t = site.today;
  const [tab, setTab] = useState('stations');
  return (
    <section className="rounded-xl border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold"><MapPin className="size-4 text-muted-foreground" />{site.title} <Badge value={site.status} /></p>
          {site.address && <p className="mt-0.5 text-sm text-muted-foreground">{site.address}</p>}
          {site.approval && <p className="mt-1 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300"><ShieldCheck className="size-3.5" />{__('Clock-in needs approval')}</p>}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button variant="ghost" size="sm" onClick={() => open(desk('Staffing Site', 'update', { name: site.name }))}><Pencil className="mr-1 size-4" />{__('Site')}</Button>
          <Button variant="ghost" size="sm" onClick={() => open(desk('Shift', 'create', { location: site.location }))}><CalendarClock className="mr-1 size-4" />{__('New shift')}</Button>
          <Button variant="secondary" size="sm" onClick={() => open(desk('Staffing Station', 'create', { site: site.name }))}><Plus className="mr-1 size-4" />{__('Station')}</Button>
        </div>
      </header>

      <div className="grid grid-cols-3 divide-x border-b text-center text-sm">
        <div className="px-2 py-2"><p className="text-lg font-semibold">{t.shifts}</p><p className="text-xs text-muted-foreground">{__('Shifts today')}</p></div>
        <div className="px-2 py-2"><p className="text-lg font-semibold">{t.filled}/{t.needed}</p><p className="text-xs text-muted-foreground">{__('Seats filled')}</p></div>
        <div className="px-2 py-2"><p className="text-lg font-semibold">{t.on_site}</p><p className="text-xs text-muted-foreground">{__('On site now')}</p></div>
      </div>

      <div className="flex gap-1 border-b px-3 pt-2 text-sm">
        {[['stations', `${__('Stations')} (${site.stations.length})`], ['shifts', `${__('Shifts')} (${site.shifts.length})`]].map(([key, label]) => (
          <button key={key} type="button" onClick={() => setTab(key)}
            className={cn('-mb-px border-b-2 px-3 py-1.5', tab === key ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'shifts' ? (
        <ShiftList shifts={site.shifts} onOpen={(s) => open(desk('Shift', 'update', { name: s.name }))} />
      ) : site.stations.length ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="px-3 py-2 font-medium">{__('Station')}</th>
              <th className="px-3 py-2 font-medium">{__('Stage')}</th>
              <th className="px-3 py-2 font-medium">{__('Device')}</th>
              <th className="px-3 py-2 font-medium">{__('Worker')}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {site.stations.map((s) => <StationRow key={s.name} station={s} onOpen={(st) => open(desk('Staffing Station', 'update', { name: st.name }))} />)}
          </tbody>
        </table>
      ) : (
        <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground"><ScanLine className="size-4" />{__('No stations yet: add one per stage this site tracks.')}</p>
      )}
    </section>
  );
}

/**
 * A client's working setup in one place: pick a client, see its sites with
 * their stations (stage, device, worker at it) and today's shifts. Everything
 * is added and edited in its own form, opened here in a modal.
 */
function Manager() {
  const [clients, setClients] = useState([]);
  const [selected, setSelected] = useState(() => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('client')));
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadClients = useCallback(() => call('clients').then((r) => {
    setClients(r.clients || []);
    setSelected((s) => s || r.clients?.[0]?.name || null);
  }).catch((e) => setError(e?.message || __('The clients could not be loaded.'))), []);

  const loadClient = useCallback(() => {
    if (!selected) { setData(null); return Promise.resolve(); }
    setBusy(true);
    return call('client', { client: selected })
      .then((r) => { setData(r); setError(null); })
      .catch((e) => setError(e?.message || __('The client could not be loaded.')))
      .finally(() => setBusy(false));
  }, [selected]);

  useEffect(() => { loadClients(); }, [loadClients]);
  useEffect(() => { loadClient(); }, [loadClient]);
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === 'visible') loadClient(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadClient]);

  // The chosen client stays in the address (reload, share).
  useEffect(() => {
    if (!selected || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('client') === selected) return;
    url.searchParams.set('client', selected);
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
  }, [selected]);

  const refresh = () => { loadClients(); loadClient(); };
  const client = data?.client;

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <ClientList clients={clients} selected={selected} onSelect={setSelected} onNew={() => setModal(desk('Staffing Client', 'create'))} />

      <div className="min-w-0 space-y-4">
        {error && <p className="rounded-md bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
        {!client && !error && (
          <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">{clients.length ? __('Pick a client.') : __('No clients yet: add the first one.')}</p>
        )}
        {client && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-semibold"><Building2 className="size-5 text-muted-foreground" />{client.title} <Badge value={client.status} /></h2>
                <p className="text-sm text-muted-foreground">{[client.industry, `${data.sites.length} ${data.sites.length === 1 ? __('site') : __('sites')}`].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="flex flex-wrap gap-1">
                <Button variant="ghost" size="sm" onClick={refresh} disabled={busy}><RefreshCw className={cn('size-4', busy && 'animate-spin')} /></Button>
                <Button variant="ghost" size="sm" onClick={() => setModal(desk('Staffing Client', 'update', { name: client.name }))}><Pencil className="mr-1 size-4" />{__('Client')}</Button>
                <Button variant="ghost" size="sm" onClick={() => setModal(desk('Customer', 'update', { name: client.customer }))}><Users className="mr-1 size-4" />{__('Contacts')}</Button>
                <Button size="sm" onClick={() => setModal(desk('Staffing Site', 'create', { client: client.name }))}><Plus className="mr-1 size-4" />{__('Site')}</Button>
              </div>
            </div>

            {data.sites.length
              ? data.sites.map((site) => <SiteCard key={site.name} site={site} open={setModal} />)
              : <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">{__('No sites yet: add the places where this client needs staff.')}</p>}
          </>
        )}
      </div>

      {modal && (
        <EntryModal
          initialPath={modal}
          onClose={() => { setModal(null); refresh(); }}
          onSaved={refresh}
        />
      )}
    </div>
  );
}

const SLOTS = { manager: () => <Manager /> };

export default function OperationsManagerPage() {
  return <PageLayout slots={SLOTS} />;
}
