import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, loadWithRetry } from '../api.js';
import { useCart } from '../cart.jsx';
import { kes, useRequestId, useTitle } from '../lib.js';
import PartPhoto from '../components/PartPhoto.jsx';
import Qty from '../components/Qty.jsx';

export default function Checkout() {
  useTitle('Checkout');
  const cart = useCart();
  const nav = useNavigate();
  const [branches, setBranches] = useState([]);
  const [zones, setZones] = useState([]);
  const [stock, setStock] = useState({}); // partId → [{ branchId, qty }]
  // Filled in so a visitor can place an order without giving real details.
  const [form, setForm] = useState({ name: 'Joy Wanjiku', phone: '0700 000 000', type: 'PICKUP', branchId: '', county: 'Nyeri', town: 'Karatina' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const withId = useRequestId();

  useEffect(() => {
    const stops = [
      loadWithRetry(api.branches, setBranches),
      loadWithRetry(api.zones, setZones),
      // The cart remembers each part from when it was added. Show today's price, and drop a part that is gone.
      ...cart.items.map((i) => loadWithRetry(
        () => api.part(i.partId).catch((e) => { if (e.status === 404) return null; throw e; }),
        (p) => {
          if (!p) { cart.setQty(i.partId, 0); return; }
          cart.refresh(p);
          setStock((s) => ({ ...s, [i.partId]: p.stock }));
        },
      )),
    ];
    return () => stops.forEach((stop) => stop());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const stockLoaded = cart.items.every((i) => stock[i.partId]);
  const has = (b) => cart.items.every((i) => (stock[i.partId]?.find((s) => s.branchId === b.id)?.qty || 0) >= i.qty);
  const open = stockLoaded ? branches.filter(has) : [];
  // Keep the chosen branch while it can still supply the cart, otherwise offer the first that can.
  const branch = open.find((b) => String(b.id) === form.branchId) || open[0];

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const pickup = form.type === 'PICKUP';
  const zone = zones.find((z) => z.county === form.county);
  const fee = pickup ? 0 : zone?.fee || 0;
  const total = cart.subtotal + fee;
  const loaded = stockLoaded && branches.length > 0 && !!zone;

  async function submit(e) {
    e.preventDefault();
    setError(null); setBusy(true);
    try {
      const res = await api.createOrder(withId({
        name: form.name, phone: form.phone,
        fulfilment: pickup ? { type: 'PICKUP', branchId: branch.id } : { type: 'DELIVERY', county: form.county, town: form.town },
        items: cart.items.map((i) => ({ partId: i.partId, qty: i.qty })),
      }));
      nav(`/order/${res.ref}`);
      cart.clear();
    } catch (err) {
      const elsewhere = err.details?.alternatives?.map((b) => b.name).join(', ');
      setError(elsewhere ? `${err.message}. Still in stock at ${elsewhere}.` : err.message);
      if (err.code === 'OUT_OF_STOCK_AT_BRANCH') {
        cart.items.forEach((i) => api.part(i.partId).then((p) => setStock((s) => ({ ...s, [i.partId]: p.stock }))).catch(() => {}));
      }
    } finally {
      setBusy(false);
    }
  }

  if (!cart.items.length) {
    return (
      <div className="page narrow">
        <h1>Your cart is empty</h1>
        <p className="lead">Search for a model and add the part you need.</p>
        <Link className="btn primary" to="/">Find a part</Link>
      </div>
    );
  }

  return (
    <form className="page checkout" onSubmit={submit}>
      <h1>Checkout</h1>
      <div className="checkout-main">
        <section className="panel">
          <h2>Parts</h2>
          <ul className="cart-lines">
            {cart.items.map((i) => (
              <li key={i.partId}>
                <span className="thumb"><PartPhoto name={i.photo} /></span>
                <Link to={`/part/${i.partId}`}>{i.name}</Link>
                <Qty part={{ id: i.partId, name: i.name }} />
                <strong className="price">{kes(i.price * i.qty)}</strong>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <h2>Customer</h2>
          <p className="hint">This customer is made up. You don't need to enter your own details.</p>
          <div className="fields">
            <label>Name<input required minLength="2" maxLength="80" value={form.name} onChange={set('name')} autoComplete="off" /></label>
            <label>M-Pesa number<input required inputMode="tel" value={form.phone} onChange={set('phone')} autoComplete="off" /></label>
          </div>
        </section>

        <section className="panel">
          <h2>Collection</h2>
          <fieldset className="segmented">
            <legend className="sr-only">How to get the parts</legend>
            <label><input type="radio" name="type" checked={pickup} onChange={() => setForm((f) => ({ ...f, type: 'PICKUP' }))} /><span>Pick up</span></label>
            <label><input type="radio" name="type" checked={!pickup} onChange={() => setForm((f) => ({ ...f, type: 'DELIVERY' }))} /><span>Deliver</span></label>
          </fieldset>
          {pickup ? (
            <>
              <label>Branch
                <select value={branch?.id || ''} onChange={set('branchId')} disabled={!open.length}>
                  {!open.length && <option value="">{loaded ? 'No branch has everything' : 'Checking stock'}</option>}
                  {stockLoaded && branches.map((b) => <option key={b.id} value={b.id} disabled={!has(b)}>{b.name}{has(b) ? '' : ' (not enough stock)'}</option>)}
                </select>
              </label>
              {branch && <p className="hint">{branch.town}. {branch.hours}.</p>}
              {loaded && !open.length && <p className="error">No single branch has everything in this cart. Lower a quantity, or order the parts separately.</p>}
            </>
          ) : (
            <>
              <div className="fields">
                <label>County
                  <select value={form.county} onChange={set('county')}>
                    {zones.map((z) => <option key={z.county} value={z.county}>{z.county}, {kes(z.fee)}</option>)}
                  </select>
                </label>
                <label>Town or stage<input required minLength="2" maxLength="80" value={form.town} onChange={set('town')} /></label>
                <p className="hint">This demo keeps the county only, not the town.</p>
              </div>
              {zone && <p className="hint">Sent as a parcel. Usually arrives within {zone.etaHours} hours.</p>}
            </>
          )}
        </section>
      </div>

      <section className="panel totals">
        <h2>Total</h2>
        <dl>
          <div><dt>Parts</dt><dd>{kes(cart.subtotal)}</dd></div>
          <div><dt>{pickup ? 'Pickup' : 'Delivery'}</dt><dd>{fee ? kes(fee) : 'Free'}</dd></div>
          <div className="sum"><dt>To pay</dt><dd>{kes(total)}</dd></div>
        </dl>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" disabled={busy || !loaded || (pickup && !branch)}>{busy ? 'Sending the prompt' : `Pay ${kes(total)}`}</button>
        <p className="hint">Simulated M-Pesa. No money moves.</p>
      </section>
    </form>
  );
}
