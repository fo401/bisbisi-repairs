import { Link, useParams } from 'react-router';
import { api } from '../api.js';
import { Missing, Payment, ShopSide, Steps, Texts } from '../components/live.jsx';
import { eat, kes, useLive, useTitle } from '../lib.js';

const HEADLINES = {
  PENDING_PAYMENT: 'Waiting for payment',
  PAYMENT_FAILED: 'The payment did not go through',
  PAID: 'Paid, and being prepared',
  READY_FOR_PICKUP: 'Ready to collect',
  DISPATCHED: 'On the way',
  COMPLETED: 'Order complete',
  NEEDS_ATTENTION: 'Paid, but the shop needs to call you',
  CANCELLED: 'Order cancelled',
};

// Nothing more happens on its own after these (a failed payment waits for the customer to retry).
const FINAL = ['PAYMENT_FAILED', 'COMPLETED', 'CANCELLED'];
const wait = (o) => (FINAL.includes(o.status) ? null : o.status === 'PENDING_PAYMENT' ? 2500 : 5000);

function steps(o) {
  const pickup = o.fulfilment === 'PICKUP';
  return [
    ['Ordered', eat(o.createdAt)],
    ['Paid', o.paidAt && `${eat(o.paidAt)}${o.payment?.receipt ? `, receipt ${o.payment.receipt}` : ''}`],
    pickup ? ['Ready', `${o.branch.name}, ${o.branch.hours}`] : ['Sent', o.carrier && `${o.carrier}${o.parcelNo ? `, parcel ${o.parcelNo}` : ''}`],
    [pickup ? 'Collected' : 'Delivered', !pickup && `${o.town}, ${o.county}`],
  ];
}
const reached = (o) => ({ READY_FOR_PICKUP: 3, DISPATCHED: 3, COMPLETED: 4 }[o.status] || (o.paidAt ? 2 : 1));

export default function OrderStatus() {
  const { ref } = useParams();
  useTitle(`Order ${ref}`);
  const { data: o, loadError, error, busy, act } = useLive(() => api.order(ref), wait);
  if (!o) return <Missing error={loadError} />;

  return (
    <article className="page order">
      <div className="order-main">
        <p className="meta">Order {o.ref}</p>
        <h1 aria-live="polite">{HEADLINES[o.status]}</h1>
        <Payment row={o} busy={busy} onPay={() => act(() => api.pay('orders', ref))} onAnswer={(a) => act(() => api.answerPrompt('orders', ref, a))} />
        {error && <p className="error" role="alert">{error}</p>}
        {o.status === 'CANCELLED' && o.paidAt && <p className="lead">You paid {kes(o.total)}. The shop sends refunds by hand in M-Pesa.</p>}
        {o.status !== 'CANCELLED' && <Steps steps={steps(o)} reached={reached(o)} />}
        {['PAID', 'NEEDS_ATTENTION'].includes(o.status) && o.simulated && (
          <ShopSide tab="orders">
            {o.status === 'NEEDS_ATTENTION' ? 'On the staff screen, see why it was flagged, then prepare the order or cancel it.'
              : o.fulfilment === 'PICKUP' ? 'Mark the order ready on the staff screen.' : 'Send the parcel from the staff screen.'}
          </ShopSide>
        )}
      </div>

      <aside>
        <section className="panel">
          <h2>Parts</h2>
          <dl>
            {o.items.map((i) => <div key={i.partId}><dt>{i.qty} × <Link to={`/part/${i.partId}`}>{i.name}</Link></dt><dd>{kes(i.qty * i.unitPrice)}</dd></div>)}
            {o.deliveryFee > 0 && <div><dt>Delivery</dt><dd>{kes(o.deliveryFee)}</dd></div>}
            <div className="sum"><dt>Total</dt><dd>{kes(o.total)}</dd></div>
          </dl>
        </section>
        <Texts row={o} />
      </aside>
    </article>
  );
}
