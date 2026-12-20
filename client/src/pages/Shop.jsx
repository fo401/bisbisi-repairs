import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../api.js';
import { useTitle } from '../lib.js';
import Home from '../components/Home.jsx';
import Opened from '../components/Opened.jsx';
import PartList from '../components/PartList.jsx';

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const seq = useRef(0);
  const term = q.trim();
  useTitle(term);

  // Follow the URL when it changes outside the box: a link, the logo, the Back button.
  useEffect(() => {
    const fromUrl = params.get('q') || '';
    if (fromUrl !== term) { setQ(fromUrl); window.scrollTo(0, 0); }
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  // Search as you type, debounced; ignore stale responses.
  useEffect(() => {
    const before = params.get('q') || '';
    // The first letter adds a history entry, so Back returns to the home page.
    if (term !== before) setParams(term ? { q: term } : {}, { replace: before !== '' });
    const id = ++seq.current;
    if (!term) { setData(null); setError(null); return undefined; }
    const t = setTimeout(() => {
      api.search(term)
        .then((d) => { if (id === seq.current) { setData(d); setError(null); } })
        .catch((e) => { if (id === seq.current) setError(e.message); });
    }, 150);
    return () => clearTimeout(t);
  }, [term]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <section className={`hero ${term ? 'compact' : ''}`}>
        <div className="wrap">
          <div className="hero-text">
            <h1>{term ? 'Find a part' : 'The right part, or the whole repair'}</h1>
            {!term && <p>Find phone and laptop parts by exact model. Or hand us the laptop, and approve the price before we start.</p>}
            <search>
              <label htmlFor="q">Model and part</label>
              <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Galaxy A05 screen" autoComplete="off" enterKeyHint="search" />
            </search>
            {!term && <Link className="btn ghost" to="/repair">Book a laptop repair</Link>}
          </div>
          {!term && <Opened />}
        </div>
      </section>

      {!term && <Home />}

      {term && (
        <div className="page results">
          {error && <p className="error" role="alert">{error}</p>}
          {!data && !error && <p className="meta">Searching</p>}
          {data && (
            <p className="meta" aria-live="polite">
              {data.total > data.results.length ? `First ${data.results.length} of ${data.total} parts. Add the model to narrow it down.` : `${data.total} ${data.total === 1 ? 'part' : 'parts'}`}
              {data.corrections.map((c) => <span key={c.from}> · read “{c.from}” as <strong>{c.to}</strong></span>)}
            </p>
          )}
          {data?.results.length > 0 && <PartList parts={data.results} />}
          {data?.results.length === 0 && (
            <div className="panel">
              <h2>Nothing in the catalogue for “{data.q}”</h2>
              <p>Check the model. On a phone, open Settings, then About phone: codes like SM-A055, KI7 or X6528 can be searched directly. On a laptop, look at the label underneath.</p>
              <Link className="btn" to="/?q=screen">Browse screens</Link>
            </div>
          )}
        </div>
      )}
    </>
  );
}
