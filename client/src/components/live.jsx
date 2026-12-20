import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { eat, kes, SHOP } from '../lib.js';

/** Stands in for the prompt on the customer's phone. It never asks for a PIN. */
function Prompt({ row, onAnswer, busy }) {
  const title = useRef(null);
  useEffect(() => { title.current.focus(); }, []); // the button that opened it is gone
  return (
    <section className="prompt" aria-labelledby="prompt-title">
      <h2 id="prompt-title" ref={title} tabIndex={-1}>Pay {kes(row.total)} to {SHOP}?</h2>
      <p>Account {row.ref}</p>
      <div className="prompt-buttons">
        <button type="button" className="btn primary" disabled={busy} onClick={() => onAnswer('APPROVE')}>Approve</button>
        <button type="button" className="btn" disabled={busy} onClick={() => onAnswer('CANCEL')}>Cancel</button>
        <button type="button" className="btn" disabled={busy} onClick={() => onAnswer('LOW_BALANCE')}>Not enough balance</button>
      </div>
      <p className="hint">In a real shop this appears on the customer's phone, where they enter their PIN. Here you choose how it ends.</p>
    </section>
  );
}

/** Whatever the customer can do about paying right now. The API decides; this only shows it. */
export function Payment({ row, busy, onPay, onAnswer, first = null }) {
  if (row.waiting && row.simulated) return <Prompt row={row} busy={busy} onAnswer={onAnswer} />;
  const failed = row.payment && row.payment.status !== 'SUCCESS' && !row.waiting;
  return (
    <>
      {row.waiting && <p className="lead">Check your phone and enter your M-Pesa PIN.</p>}
      {row.canPay && (
        <div className="panel">
          <p>{failed ? `${row.payment.message || 'M-Pesa did not confirm the payment'}. Nothing was charged.` : row.waiting ? 'No prompt on your phone?' : first}</p>
          <button type="button" className="btn primary" onClick={onPay} disabled={busy}>{row.payment ? 'Send the prompt again' : `Pay ${kes(row.total)}`}</button>
        </div>
      )}
    </>
  );
}

/** [[label, detail]], the first `reached` of them done. */
export function Steps({ steps, reached }) {
  return (
    <ol className="steps">
      {steps.map(([label, detail], i) => (
        <li key={label} className={i < reached ? 'done' : ''}>
          <strong>{label}{i < reached && <span className="sr-only"> (done)</span>}</strong>{detail && <span>{detail}</span>}
        </li>
      ))}
    </ol>
  );
}

export function Texts({ row }) {
  return row.messages.length > 0 && (
    <section className="panel">
      <h2>Texts to the customer</h2>
      <ul className="texts">
        {row.messages.map((m) => <li key={m.sentAt + m.message}><p>{m.message}</p><small>{eat(m.sentAt)}</small></li>)}
      </ul>
      {row.simulated && <p className="hint">Written to a log. No SMS is sent.</p>}
    </section>
  );
}

export function ShopSide({ tab, children }) {
  return (
    <div className="panel">
      <h2>Now take the shop's side</h2>
      <p>{children} Head office sees every branch. This page updates by itself.</p>
      <Link className="btn" to={`/staff?tab=${tab}`}>Open the staff screen</Link>
    </div>
  );
}

export function Missing({ error, back = '/', label = 'Find a part' }) {
  if (!error) return <p className="page meta">Loading</p>;
  return <div className="page narrow"><h1>{error.message}</h1>{error.status === 404 && <p className="lead">Orders and repairs in this demo are cleared every night.</p>}<Link className="btn primary" to={back}>{label}</Link></div>;
}
