import { Link, useParams } from 'react-router';
import { api } from '../api.js';
import { Missing, Payment, ShopSide, Steps, Texts } from '../components/live.jsx';
import { eat, kes, useLive, useTitle } from '../lib.js';

const HEADLINES = {
  BOOKED: 'Booked. Bring the laptop in',
  QUOTED: 'Your price is ready',
  APPROVED: 'Approved, and on the bench',
  DECLINED: 'You declined the price',
  REPAIRED: 'Fixed, and waiting for payment',
  PAID: 'Paid. Come and collect it',
  COLLECTED: 'Collected',
};
const SHOP_SIDE = {
  BOOKED: 'The technician checks the laptop and sends a price from the staff screen.',
  APPROVED: 'The technician does the work and marks the laptop fixed on the staff screen.',
  PAID: 'Hand the laptop over on the staff screen.',
};
const ORDER = ['BOOKED', 'QUOTED', 'APPROVED', 'REPAIRED', 'PAID', 'COLLECTED'];
const wait = (r) => (['DECLINED', 'COLLECTED'].includes(r.status) ? null : r.waiting ? 2500 : 5000);

export default function RepairStatus() {
  const { ref } = useParams();
  useTitle(`Repair ${ref}`);
  const { data: r, loadError, error, busy, act } = useLive(() => api.repair(ref), wait);
  if (!r) return <Missing error={loadError} back="/repair" label="Book a repair" />;
  const declined = r.status === 'DECLINED';
  const steps = [
    ['Booked', eat(r.createdAt)],
    ['Price sent', r.quotedAt && eat(r.quotedAt)],
    ['Approved', r.approvedAt && eat(r.approvedAt)],
    ['Fixed', r.repairedAt && eat(r.repairedAt)],
    ['Paid', r.paidAt && `${eat(r.paidAt)}${r.payment?.receipt ? `, receipt ${r.payment.receipt}` : ''}`],
    ['Collected', r.collectedAt ? eat(r.collectedAt) : `${r.branch.name}, ${r.branch.hours}`],
  ];

  return (
    <article className="page order">
      <div className="order-main">
        <p className="meta">Repair {r.ref}</p>
        <h1 aria-live="polite">{r.checking ? 'Paid, but the shop needs to call you' : HEADLINES[r.status]}</h1>

        {r.status === 'BOOKED' && <p className="lead">Bring it with its charger to {r.branch.name}, {r.branch.town}. {r.branch.hours}. You get a price before any work starts.</p>}
        {r.status === 'QUOTED' && (
          <div className="panel">
            <p>{r.part ? `${r.part} and the work to fit it.` : 'Labour only, no new parts.'} You pay {kes(r.total)} when the laptop is fixed, not now.</p>
            <div className="actions">
              <button type="button" className="btn primary" disabled={busy} onClick={() => act(() => api.answerQuote(ref, true))}>Approve {kes(r.total)}</button>
              <button type="button" className="btn" disabled={busy} onClick={() => act(() => api.answerQuote(ref, false))}>Decline</button>
            </div>
          </div>
        )}
        {declined && <div className="panel"><p>No work was done and there is nothing to pay. Collect the laptop from {r.branch.name}.</p><Link className="btn" to="/repair">Book another repair</Link></div>}
        {!r.checking && <Payment row={r} busy={busy} first="The laptop works again. Pay now, then collect it." onPay={() => act(() => api.pay('repairs', ref))} onAnswer={(a) => act(() => api.answerPrompt('repairs', ref, a))} />}
        {error && <p className="error" role="alert">{error}</p>}

        <Steps steps={declined ? steps.slice(0, 2) : steps} reached={declined ? 2 : ORDER.indexOf(r.status) + 1} />
        {r.simulated && SHOP_SIDE[r.status] && <ShopSide tab="repairs">{SHOP_SIDE[r.status]}</ShopSide>}
      </div>

      <aside>
        <section className="panel">
          <h2>{r.laptop || 'Laptop'}</h2>
          <p>{r.fault}</p>
          {r.total > 0 && (
            <dl>
              {r.part && <div><dt>{r.part}</dt><dd>{kes(r.partPrice)}</dd></div>}
              <div><dt>Labour</dt><dd>{kes(r.labour)}</dd></div>
              <div className="sum"><dt>Total</dt><dd>{kes(r.total)}</dd></div>
            </dl>
          )}
        </section>
        <Texts row={r} />
      </aside>
    </article>
  );
}
