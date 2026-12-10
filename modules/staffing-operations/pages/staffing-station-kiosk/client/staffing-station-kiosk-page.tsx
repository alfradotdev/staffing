'use strict';

import { useCallback, useEffect, useRef, useState } from 'react';
import { loopar } from 'loopar';
import QRCode from 'qrcode';
import { Button } from '@cn/components/ui/button';
import { cn } from '@cn/lib/utils';
import { AlertTriangle, Camera, CheckCircle2, Clock, IdCard, Loader2, LogIn, LogOut, MapPin, ScanLine, Smartphone, Undo2, UserRoundX, XCircle } from 'lucide-react';

/** Web page: always opens at the top, never restores the scroll position. */
export const config = { restoreScroll: false };

/** While a check-in waits for a supervisor, the station asks this often whether it was approved. */
const APPROVAL_POLL_MS = 10 * 1000;
/** While a clock-in waits for the worker's phone, the station asks this often whether it came. */
const PHONE_POLL_MS = 2 * 1000;

// The page shows its own errors (unlinked screen, scan notices): no toasts.
const call = (action?, body?) => new Promise<any>((resolve, reject) => {
  loopar.call('Staffing Station', action, { body, freeze: false, notifyError: false, success: resolve, error: reject });
});

const FORMATS = ['code_39', 'code_128', 'qr_code', 'data_matrix', 'ean_13', 'pdf417'];
let detectorPromise = null;

/**
 * A barcode detector: the browser's own (Chrome/Edge on Android) or, where
 * there is none (every iPhone/iPad browser, Firefox), the ZXing WebAssembly
 * one with the same API. Loaded on first use; the .wasm is served by this
 * server, not a CDN.
 */
function loadDetector() {
  detectorPromise ??= (async () => {
    const Native = (window as any).BarcodeDetector;
    if (Native) {
      const supported = await Native.getSupportedFormats().catch(() => FORMATS);
      return new Native({ formats: FORMATS.filter((f) => supported.includes(f)) });
    }
    const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
      import('barcode-detector/ponyfill'),
      import('zxing-wasm/reader/zxing_reader.wasm?url'),
    ]);
    prepareZXingModule({ overrides: { locateFile: (path?, prefix?) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });
    return new BarcodeDetector({ formats: FORMATS as any });
  })();
  detectorPromise.catch(() => { detectorPromise = null; });
  return detectorPromise;
}

const cameraProblem = (error?) => {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return 'The camera needs a secure connection (https://).';
  if (error?.name === 'NotAllowedError') return 'Camera access was denied. Allow it in the browser settings and try again.';
  if (error?.name === 'NotFoundError') return 'No camera found on this device.';
  return 'The camera could not be started.';
};

/**
 * Camera scanning (rear camera). Without a camera, USB/Bluetooth scanners
 * (they type + Enter) and typing still work in the input.
 */
function CameraScanner({ onCode, onClose }: Record<string, any>) {
  const video = useRef(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    let stream; let stop = false;
    (async () => {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('insecure');
        const detector = await loadDetector();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stop) return;
        video.current.srcObject = stream;
        await video.current.play();
        while (!stop) {
          const [hit] = await detector.detect(video.current).catch(() => []);
          if (hit?.rawValue) { onCode(hit.rawValue); break; }
          await new Promise<any>((r) => setTimeout(r, 200));
        }
      } catch (error) {
        if (!stop) setProblem(cameraProblem(error));
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [onCode]);

  return (
    <div className="space-y-2">
      {problem
        ? <p className="rounded-xl bg-muted p-4 text-sm">{problem}</p>
        : <video ref={video} playsInline muted autoPlay className="aspect-video w-full rounded-xl bg-black object-cover" />}
      <Button variant="ghost" className="w-full" onClick={onClose}>Close camera</Button>
    </div>
  );
}

function ScanInput({ placeholder, onSubmit, busy }: Record<string, any>) {
  const input = useRef(null);
  const [value, setValue] = useState('');
  const [camera, setCamera] = useState(false);

  useEffect(() => { if (!busy) input.current?.focus(); }, [busy, placeholder]);

  const submit = (v?) => {
    const code = String(v ?? value).trim();
    if (!code) return;
    setValue('');
    onSubmit(code);
  };
  const onCode = useCallback((code?) => { setCamera(false); submit(code); }, [onSubmit]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = useCallback(() => setCamera(false), []);

  return (
    <div className="space-y-3">
      {camera && <CameraScanner onCode={onCode} onClose={close} />}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <input
          ref={input}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="characters"
          disabled={busy}
          className="h-16 w-full rounded-xl border-2 border-input bg-background px-4 text-xl font-mono tracking-wider focus:border-primary focus:outline-none"
        />
        <Button type="button" variant="secondary" className="h-16 w-16 shrink-0" onClick={() => setCamera((c) => !c)} aria-label="Scan with camera">
          <Camera className="size-6" />
        </Button>
      </form>
    </div>
  );
}


let feedbackCtx = null; // one AudioContext, created on the first sound

/** Short confirmation sound and vibration (when the device has them). */
function feedback(ok?: boolean) {
  try { navigator.vibrate?.(ok ? 60 : [80, 60, 80]); } catch { /* no vibration */ }
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    feedbackCtx ??= new Ctx();
    const ctx = feedbackCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = ok ? 880 : 220;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  } catch { /* no sound */ }
}

/** Seconds left until `iso`, refreshed every second (0 when past or none). */
function useSecondsLeft(iso?) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!iso) { setLeft(0); return undefined; }
    const tick = () => setLeft(Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [iso]);
  return left;
}

/** The last scan: unit, the stage it moved to, what the system inferred, and its undo button while the window is open. */
function LastScan({ scan, busy, onUndo }: Record<string, any>) {
  const left = useSecondsLeft(scan.undo_until);
  return (
    <div className="space-y-3 rounded-2xl border-2 border-green-500/60 bg-green-50 p-5 dark:bg-green-900/20">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-3xl font-bold tracking-wider">{scan.unit.code}</p>
          {scan.unit.description && <p className="text-sm text-muted-foreground">{scan.unit.description}</p>}
        </div>
        <p className="flex items-center gap-2 text-2xl font-bold text-green-800 dark:text-green-300">
          <CheckCircle2 className="size-8" /> {scan.stage}
        </p>
      </div>
      {scan.inferred?.length > 0 && (
        <p className="flex items-center gap-2 text-sm text-amber-800 dark:text-amber-300">
          <AlertTriangle className="size-4 shrink-0" /> Not scanned before: {scan.inferred.join(', ')}. Recorded for you.
        </p>
      )}
      {scan.note && <p className="text-sm text-muted-foreground">{scan.note}</p>}
      {left > 0 && (
        <Button variant="outline" className="w-full" disabled={busy} onClick={onUndo}>
          <Undo2 className="mr-2 size-4" /> Undo ({left}s)
        </Button>
      )}
    </div>
  );
}

/** The one-time QR the worker scans with their phone to confirm their clock-in. */
function PhoneConfirmQr({ confirm, onCancel }: Record<string, any>) {
  const [svg, setSvg] = useState('');
  const left = useSecondsLeft(confirm.expires_at);
  useEffect(() => {
    QRCode.toString(confirm.url, { type: 'svg', errorCorrectionLevel: 'M', margin: 2 }).then(setSvg).catch(() => setSvg(''));
  }, [confirm.url]);
  return (
    <div className="space-y-4 rounded-2xl border-2 border-primary/50 bg-card p-5">
      <p className="flex items-center gap-2 text-lg font-semibold"><Smartphone className="size-6 text-primary" /> {confirm.full_name}: confirm on your phone</p>
      <p className="text-sm text-muted-foreground">Scan this code with your phone's camera and confirm. Your phone checks that you are on site.</p>
      <div className="mx-auto w-64 max-w-full rounded-xl bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="text-center text-sm text-muted-foreground">{left > 0 ? `Valid for ${left}s` : 'Expired: scan your badge again.'}</p>
      <Button variant="ghost" size="sm" onClick={onCancel}><UserRoundX className="mr-2 size-4" /> Cancel</Button>
    </div>
  );
}

/**
 * The worker's phone, opened from the station's one-time QR: it sends its
 * location so the clock-in can check that the worker is on site.
 */
function PhoneConfirmPage({ code }: Record<string, any>) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [state, setState] = useState('ready'); // ready | locating | sending | done
  const [result, setResult] = useState(null);

  useEffect(() => {
    call('phoneInfo', { code }).then(setInfo).catch((e) => setError(e?.message || 'This code is not valid.'));
  }, [code]);

  const confirm = () => {
    setError('');
    if (!navigator.geolocation) { setError('This phone cannot share its location.'); return; }
    setState('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setState('sending');
        call('confirmOnPhone', { code, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy })
          .then((r) => { setResult(r); setState('done'); })
          .catch((e) => { setError(e?.message || 'Try again.'); setState('ready'); });
      },
      (e) => {
        setError(e?.code === 1 ? 'Allow location for this page to confirm you are on site.' : 'Your location could not be found. Try again.');
        setState('ready');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  if (state === 'done') {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <CheckCircle2 className="mx-auto size-14 text-green-600" />
        <p className="mt-4 text-2xl font-bold">{result?.full_name}</p>
        <p className="mt-2 text-lg">{result?.pending ? "Checked in: waiting for a supervisor's approval." : 'Clocked in. You can start at the station.'}</p>
      </div>
    );
  }
  if (!info) {
    return error
      ? <div className="mx-auto max-w-md px-4 py-20 text-center"><XCircle className="mx-auto size-10 text-muted-foreground" /><p className="mt-4 text-lg font-semibold">{error}</p></div>
      : <div className="flex justify-center py-24"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  }
  return (
    <div className="mx-auto max-w-md space-y-5 px-4 py-12 text-center">
      <Smartphone className="mx-auto size-10 text-primary" />
      <div>
        <p className="text-2xl font-bold">{info.full_name}</p>
        <p className="text-muted-foreground">{info.station_name} · {info.site}</p>
      </div>
      <p className="text-sm">Confirm your clock-in. Your phone will share its location once to check that you are on site.</p>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-900 dark:bg-red-900/30 dark:text-red-200">{error}</p>}
      <Button size="lg" className="h-14 w-full text-lg" disabled={state !== 'ready'} onClick={confirm}>
        {state === 'ready' ? <><MapPin className="mr-2 size-5" /> Confirm clock-in</> : <><Loader2 className="mr-2 size-5 animate-spin" /> {state === 'locating' ? 'Finding your location…' : 'Confirming…'}</>}
      </Button>
    </div>
  );
}

/**
 * Station kiosk on a linked device. The station records one stage: a worker
 * scans their badge once (the station clocks them in to their shift), then
 * only scans units, and each unit moves to the station's stage. A pairing
 * link (`?pair=`) links the device once; afterwards its cookie identifies it.
 */
export default function StaffingStationKioskPage() {
  // Opened from a station's one-time QR on the worker's phone? Read after
  // mounting, so the server render and the first client render agree.
  const [phoneCode, setPhoneCode] = useState(undefined);
  useEffect(() => { setPhoneCode(new URL(window.location.href).searchParams.get('confirm') || null); }, []);
  if (phoneCode === undefined) return <div className="flex justify-center py-24"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;
  if (phoneCode) return <PhoneConfirmPage code={phoneCode} />;
  return <StationKiosk />;
}

function StationKiosk() {
  const [kiosk, setKiosk] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);   // { ok, text }
  const [scan, setScan] = useState(null);       // last unit scan (undoable)
  const [question, setQuestion] = useState(null); // { code, question, unit }
  const [busy, setBusy] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false); // clock-out asks for a second tap
  const [phone, setPhone] = useState(null);       // { url, worker, full_name, expires_at }: waiting for the worker's phone

  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('pair');
    // The pairing code is spent once used: drop it from the address bar (and history).
    if (code) {
      url.searchParams.delete('pair');
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
    }
    (code ? call('pair', { code }) : call('kiosk', {}))
      .then(setKiosk)
      .catch((e) => setError(e?.message || 'This device is not linked to a station.'));
  }, []);

  const refresh = useCallback(() => call('kiosk', {})
    .then((k) => setKiosk((prev) => ({ ...prev, ...k })))
    .catch((e) => { if (e?.code === 404 || e?.status === 404) setError(e.message); }), []);

  // Heartbeat: the desk sees the station online; the day's figures and the worker's state stay fresh.
  // A device that lost its link (or a deactivated station) shows the unlinked screen.
  useEffect(() => {
    if (!kiosk) return undefined;
    const timer = setInterval(refresh, (kiosk.heartbeat_minutes || 5) * 60000);
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [!!kiosk]); // eslint-disable-line react-hooks/exhaustive-deps

  const pending = kiosk?.operator?.status === 'pending';
  useEffect(() => {
    if (!pending) return undefined;
    const timer = setInterval(refresh, APPROVAL_POLL_MS);
    return () => clearInterval(timer);
  }, [pending, refresh]);

  // Waiting for the worker's phone: when the clock-in arrives, the worker is at the station.
  useEffect(() => {
    if (!phone) return undefined;
    const timer = setInterval(() => {
      if (new Date(phone?.expires_at).getTime() < Date.now()) {
        setPhone(null);
        setNotice({ ok: false, text: `${phone?.full_name}: not confirmed in time. Scan your badge again.` });
        return;
      }
      call('kiosk', {}).then((k) => {
        setKiosk((prev) => ({ ...prev, ...k }));
        if (k.operator?.worker === phone?.worker) {
          setPhone(null);
          feedback(true);
          setNotice({
            ok: true,
            text: k.operator.status === 'pending' ? `${k.operator.full_name}: checked in, waiting for a supervisor's approval.` : `${k.operator.full_name}: clocked in. Start scanning.`,
          });
        }
      }).catch(() => {});
    }, PHONE_POLL_MS);
    return () => clearInterval(timer);
  }, [phone]);

  const cancelPhone = () => {
    setPhone(null);
    call('cancelPhoneConfirm', {}).catch(() => {});
  };

  const run = (promise?, onOk?) => {
    setBusy(true); setNotice(null);
    return promise.then(onOk).catch((e) => {
      feedback(false);
      setNotice({ ok: false, text: e?.message || 'Try again.' });
    }).finally(() => setBusy(false));
  };

  const onScanned = (r?, code?) => {
    if (r.kind === 'confirm') {
      feedback(false);
      setQuestion({ code, ...r.confirm });
      return;
    }
    setQuestion(null);
    if (r.today) setKiosk((k) => ({ ...k, today: r.today }));
    if (r.kind === 'badge' && r.phone_confirm) {
      feedback(true);
      setScan(null);
      setPhone(r.phone_confirm);
      return;
    }
    if (r.kind === 'badge') {
      setPhone(null);
      setKiosk((k) => ({ ...k, operator: r.operator }));
      setScan(null);
      feedback(true);
      const name = r.operator?.full_name || '';
      setNotice({
        ok: true,
        text: r.operator?.status === 'pending' ? `${name}: checked in, waiting for a supervisor's approval.`
          : r.clocked_in ? `${name}: clocked in. Start scanning.` : `${name}: you're at this station.`,
      });
      return;
    }
    feedback(true);
    setScan(r);
  };

  const scanCode = (code?, confirm = null) => run(call('scan', { code, confirm }), (r) => onScanned(r, code));
  // `scan?.` and `phone?.` in closures: the React Compiler reads the paths a
  // closure depends on while rendering, when they may still be null.
  const undo = () => run(call('undo', { events: scan?.events }), (r) => {
    setKiosk((k) => ({ ...k, today: r.today }));
    setScan(null);
    setNotice({ ok: true, text: `${r.undone}: scan undone.` });
  });
  const signOff = () => run(call('signOff', {}), () => {
    setKiosk((k) => ({ ...k, operator: null }));
    setScan(null);
  });
  useEffect(() => {
    if (!confirmOut) return undefined;
    const timer = setTimeout(() => setConfirmOut(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmOut]);
  const clockOut = () => {
    if (!confirmOut) { setConfirmOut(true); return; }
    setConfirmOut(false);
    run(call('clockOut', {}), (r) => {
      setKiosk((k) => ({ ...k, operator: null, today: r.today || k.today }));
      setScan(null);
      setNotice({ ok: true, text: `${r.clocked_out}: clocked out. Thank you!` });
    });
  };

  if (error) {
    // A supervisor signs in on this device, opens the station and uses "Use this device as kiosk".
    const login = `/auth/login?redirect=${encodeURIComponent('/desk/Staffing Station/list')}`;
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <XCircle className="mx-auto size-10 text-muted-foreground" />
        <p className="mt-4 text-lg font-semibold">{error}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          A supervisor can link it: sign in on this device, open the station and choose <b>Use this device as kiosk</b>.
        </p>
        <Button className="mt-6" onClick={() => { window.location.href = login; }}>
          <LogIn className="mr-2 size-4" /> Sign in to link this device
        </Button>
      </div>
    );
  }
  if (!kiosk) return <div className="flex justify-center py-24"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>;

  const { station, today, operator } = kiosk;

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 lg:grid-cols-[1fr_280px]">
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">{station.site} · {station.process}</p>
            <h1 className="text-3xl font-bold">{station.station_name}</h1>
          </div>
          <span className={cn('rounded-full px-4 py-1.5 text-lg font-semibold',
            station.is_final ? 'bg-green-600 text-white' : 'bg-primary/10 text-primary')}>
            {station.stage}
          </span>
        </div>

        {notice && (
          <p className={cn('flex items-center gap-2 rounded-xl p-4 text-lg font-medium',
            notice.ok ? 'bg-green-50 text-green-900 dark:bg-green-900/30 dark:text-green-200' : 'bg-red-50 text-red-900 dark:bg-red-900/30 dark:text-red-200')}>
            {notice.ok ? <CheckCircle2 className="size-6 shrink-0" /> : <XCircle className="size-6 shrink-0" />} {notice.text}
          </p>
        )}

        {!operator && phone && <PhoneConfirmQr confirm={phone} onCancel={cancelPhone} />}

        {!operator && !phone && (
          <div className="space-y-3 rounded-2xl border bg-card p-5">
            <p className="flex items-center gap-2 text-lg font-semibold"><IdCard className="size-6 text-primary" /> Scan your badge to start</p>
            <p className="text-sm text-muted-foreground">If you haven't clocked in yet, the station clocks you in to your shift.</p>
            <ScanInput placeholder="Badge code" onSubmit={(code) => scanCode(code)} busy={busy} />
          </div>
        )}

        {operator && pending && (
          <div className="space-y-3 rounded-2xl border-2 border-amber-500/60 bg-amber-50 p-5 dark:bg-amber-900/20">
            <p className="flex items-center gap-2 text-lg font-semibold"><Clock className="size-6 text-amber-600" /> {operator.full_name}: waiting for approval</p>
            <p className="text-sm">Your check-in was recorded. You can start scanning as soon as a supervisor approves it.</p>
            <Button variant="ghost" size="sm" onClick={signOff}><UserRoundX className="mr-2 size-4" /> Not me</Button>
          </div>
        )}

        {operator && !pending && (
          <>
            {question && (
              <div className="space-y-4 rounded-2xl border-2 border-amber-500/60 bg-amber-50 p-5 dark:bg-amber-900/20">
                <p className="font-mono text-2xl font-bold tracking-wider">{question.code}</p>
                <p className="text-lg">{question.question}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Button size="lg" className="h-14 text-lg" disabled={busy} onClick={() => scanCode(question.code, 'restart')}>Yes, new visit</Button>
                  <Button size="lg" variant="secondary" className="h-14 text-lg" disabled={busy} onClick={() => setQuestion(null)}>Cancel</Button>
                </div>
              </div>
            )}

            {scan && !question && <LastScan scan={scan} busy={busy} onUndo={undo} />}

            <div className="space-y-3 rounded-2xl border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-lg font-semibold"><ScanLine className="size-6 text-primary" /> {operator.full_name}: scan a vehicle</p>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" onClick={signOff}><UserRoundX className="mr-2 size-4" /> Sign out</Button>
                  {operator.can_clock_out && (
                    <Button variant={confirmOut ? 'destructive' : 'ghost'} size="sm" onClick={clockOut}>
                      <LogOut className="mr-2 size-4" /> {confirmOut ? 'Tap again to clock out' : 'Clock out'}
                    </Button>
                  )}
                </div>
              </div>
              <ScanInput placeholder="Unit number, plate or VIN" onSubmit={(code) => scanCode(code)} busy={busy || !!question} />
              <p className="text-xs text-muted-foreground">Each vehicle scanned here moves to <b>{station.stage}</b>. Another worker takes over by scanning their badge.</p>
            </div>
          </>
        )}
      </div>

      <aside className="space-y-4 self-start rounded-2xl border p-5">
        <p className="font-semibold">Today at this station</p>
        <p className="text-4xl font-bold">{today.scans}<span className="ml-2 text-base font-normal text-muted-foreground">vehicles</span></p>
        {today.inferred > 0 && <p className="text-sm text-muted-foreground">{today.inferred} stage(s) recorded without a scan</p>}
        {today.by_worker.length > 0 && (
          <div className="space-y-1 border-t pt-3 text-sm">
            {today.by_worker.map((w) => (
              <div key={w.worker} className="flex justify-between"><span>{w.worker}</span><span className="font-semibold">{w.count}</span></div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
