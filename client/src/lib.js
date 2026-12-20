import { useEffect, useRef, useState } from 'react';

export const SHOP = 'Bisbisi Repairs';

export const kes = (n) => `KSh ${Number(n || 0).toLocaleString('en-KE')}`;

export const eat = (d) => new Date(d).toLocaleString('en-GB', { timeZone: 'Africa/Nairobi', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const GRADES = { ORIGINAL: 'Original', SERVICE_PACK: 'Service pack', COMPATIBLE: 'Compatible' };

export function useTitle(title) {
  useEffect(() => { document.title = title ? `${title} · ${SHOP}` : `${SHOP}: phone and laptop parts, laptop repairs`; }, [title]);
}

// crypto.randomUUID is missing on plain http (a phone on the local network); getRandomValues is not.
const newRequestId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

/** The same form sent again (the reply was lost) keeps its id, so the API won't create it twice. */
export function useRequestId() {
  const last = useRef(null);
  return (body) => {
    const key = JSON.stringify(body);
    if (last.current?.key !== key) last.current = { key, requestId: newRequestId() };
    return { ...body, requestId: last.current.requestId };
  };
}

/**
 * Keep a page live: ask again every few seconds until the order or repair is finished.
 * `wait` gives the pause before the next look, or null once nothing more will happen on its own.
 */
export function useLive(load, wait) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null); // only shown while there is nothing to show
  const [error, setError] = useState(null); // from the last thing the customer did
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let stop = false; let timer;
    const tick = async () => {
      let next = 5000;
      try {
        const d = await load();
        if (stop) return;
        setData(d); setLoadError(null);
        next = wait(d);
        if (next === null) { stop = true; return; }
      } catch (e) {
        if (stop) return;
        setLoadError(e); // a page that has loaded keeps its last known status and tries again
        if (e.status === 404) { setData(null); stop = true; return; } // cleared by the nightly reset
      }
      clearTimeout(timer);
      timer = setTimeout(tick, next);
    };
    // Phones pause timers in background tabs, so refresh as soon as the customer comes back.
    const onVisible = () => { if (!document.hidden && !stop) { clearTimeout(timer); tick(); } };
    document.addEventListener('visibilitychange', onVisible);
    tick();
    return () => { stop = true; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [round]); // eslint-disable-line react-hooks/exhaustive-deps

  /** `fn` returns the new state, which is shown at once, so the old buttons can't be tapped again. */
  async function act(fn) {
    setError(null); setBusy(true);
    try { setData(await fn()); } catch (e) { setError(e.message); } finally { setBusy(false); setRound((r) => r + 1); }
  }
  return { data, loadError, error, busy, act };
}
