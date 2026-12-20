import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { api } from '../api.js';
import { eat, kes, useTitle } from '../lib.js';
import Dialog from '../components/Dialog.jsx';
import { SESSION_KEY } from './StaffLogin.jsx';

const STATUS = {
  PENDING_PAYMENT: 'Waiting for payment', PAYMENT_FAILED: 'Payment failed', PAID: 'To prepare', NEEDS_ATTENTION: 'Needs attention',
  READY_FOR_PICKUP: 'Ready to collect', DISPATCHED: 'On the way', COMPLETED: 'Complete', CANCELLED: 'Cancelled',
};
const GROUPS = [
  ['Waiting for you', ['NEEDS_ATTENTION', 'PAID']],
  ['Out for collection', ['READY_FOR_PICKUP', 'DISPATCHED']],
  ['Not paid', ['PENDING_PAYMENT', 'PAYMENT_FAILED']],
  ['Finished', ['COMPLETED', 'CANCELLED']],
];
const CARRIERS = ['Matatu parcel', 'Night bus parcel', 'Motorbike rider', 'Courier']; // same list as the API
const REPAIR_STATUS = {
  BOOKED: 'Needs a price', QUOTED: 'Price sent', APPROVED: 'Approved', DECLINED: 'Declined', REPAIRED: 'Fixed, not paid', PAID: 'Paid, to hand over', COLLECTED: 'Collected',
};
const REPAIR_GROUPS = [
  ['Waiting for you', ['BOOKED', 'APPROVED', 'PAID']],
  ['Waiting for the customer', ['QUOTED', 'REPAIRED']],
  ['Finished', ['COLLECTED', 'DECLINED']],
];
const REASONS = { SALE: 'Sold', REPAIR: 'Fitted in a repair', RESTOCK: 'Received', RETURN: 'Returned', ADJUSTMENT: 'Corrected' };

// What each tab shows. Only the open tab is loaded.
const LISTS = { orders: api.admin.orders, repairs: api.admin.repairs, low: api.admin.lowStock, history: api.admin.movements };

const readSession = () => { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; } };

export default function StaffDashboard() {
  useTitle('Staff');
  const [session] = useState(readSession);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = Object.hasOwn(LISTS, params.get('tab')) ? params.get('tab') : 'orders';
  const [data, setData] = useState({}); // summary, and a list for each tab opened so far
  const [error, setError] = useState(null); // from the last button pressed
  const [loadError, setLoadError] = useState(null); // from the refresh every 15 seconds
  const [dialog, setDialog] = useState(null); // { kind, row }
  const [busy, setBusy] = useState(false);
  const token = session?.token;

  const logout = useCallback(() => { sessionStorage.removeItem(SESSION_KEY); nav(`/staff/login${window.location.search}`, { replace: true }); }, [nav]);

  const load = useCallback(async () => {
    try {
      const [summary, list] = await Promise.all([api.admin.summary(token), LISTS[tab](token)]);
      setData((d) => ({ ...d, summary, [tab]: list }));
      setLoadError(null);
      return true;
    } catch (e) {
      if (e.status === 401) logout(); else setLoadError(e.message);
      return false;
    }
  }, [token, tab, logout]);

  useEffect(() => {
    if (!token) { logout(); return undefined; }
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 15_000);
    return () => clearInterval(t);
  }, [token, load, logout]);

  if (!token) return null;
  if (!data.summary) return <div className="page">{loadError ? <p className="error">{loadError}</p> : <p className="meta">Loading</p>}</div>;

  const act = async (fn) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(e.message); }
    await load();
    setBusy(false);
  };
  const { summary, orders, repairs, low, history } = data;
  const allBranches = !session.staff.branchId;

  const buttons = (o) => {
    const can = (status, fulfilment) => o.status === status && (!fulfilment || o.fulfilment === fulfilment);
    return (
      <>
        {can('PAID', 'PICKUP') && <button type="button" className="btn primary" disabled={busy} onClick={() => act(() => api.admin.ready(token, o.id))}>Mark ready</button>}
        {can('PAID', 'DELIVERY') && <button type="button" className="btn primary" disabled={busy} onClick={() => setDialog({ kind: 'dispatch', row: o })}>Send parcel</button>}
        {(can('READY_FOR_PICKUP') || can('DISPATCHED')) && <button type="button" className="btn" disabled={busy} onClick={() => act(() => api.admin.complete(token, o.id))}>{o.fulfilment === 'PICKUP' ? 'Collected' : 'Delivered'}</button>}
        {can('NEEDS_ATTENTION') && <button type="button" className="btn primary" disabled={busy} onClick={() => act(() => api.admin.resolve(token, o.id, 'CONTINUE'))}>{o.resume_status === 'PAID' ? 'Prepare order' : 'Mark resolved'}</button>}
        {can('NEEDS_ATTENTION') && ['PAID', 'READY_FOR_PICKUP'].includes(o.resume_status) && <button type="button" className="btn" disabled={busy} onClick={() => setDialog({ kind: 'cancel', row: o })}>Cancel order</button>}
      </>
    );
  };

  const step = (r, name, body) => act(() => api.admin.repairStep(token, r.id, name, body));
  const repairButtons = (r) => (
    <>
      {r.attention_reason && <button type="button" className="btn primary" disabled={busy} onClick={() => step(r, 'resolve')}>Mark checked</button>}
      {!r.attention_reason && r.status === 'BOOKED' && <button type="button" className="btn primary" disabled={busy} onClick={() => act(async () => setDialog({ kind: 'quote', row: r, parts: await api.admin.repairParts(token, r.id) }))}>Send a price</button>}
      {!r.attention_reason && r.status === 'APPROVED' && <button type="button" className="btn primary" disabled={busy} onClick={() => step(r, 'finish')}>Mark fixed</button>}
      {!r.attention_reason && r.status === 'PAID' && <button type="button" className="btn primary" disabled={busy} onClick={() => step(r, 'collect')}>Handed over</button>}
    </>
  );

  return (
    <div className="page staff">
      <header className="staff-head">
        <h1>{allBranches ? 'All branches' : session.staff.branchName}</h1>
        <button type="button" className="btn" onClick={logout}>Sign out</button>
      </header>

      <dl className="figures">
        <div><dt>Orders to prepare</dt><dd>{summary.to_prepare}</dd></div>
        <div><dt>Repairs to work on</dt><dd>{summary.repairs_waiting}</dd></div>
        <div className={Number(summary.needs_attention) ? 'alert' : ''}><dt>Need attention</dt><dd>{summary.needs_attention}</dd></div>
        <div><dt>Paid in 7 days</dt><dd>{kes(summary.paid_kes_week)}</dd></div>
      </dl>

      <nav className="tabs" aria-label="Staff sections">
        {[['orders', 'Orders'], ['repairs', 'Repairs'], ['low', 'Low stock'], ['history', 'Stock history']].map(([key, label]) => (
          <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} onClick={() => setParams({ tab: key }, { replace: true })}>{label}</button>
        ))}
      </nav>
      {(error || loadError) && <p className="error" role="alert">{error || loadError}</p>}

      {!data[tab] && !loadError && <p className="meta">Loading</p>}

      {tab === 'orders' && orders && GROUPS.map(([title, statuses]) => {
        const group = orders.filter((o) => statuses.includes(o.status));
        return group.length > 0 && (
          <section key={title}>
            <h2>{title}</h2>
            <ul className="rows orders">
              {group.map((o) => (
                <li key={o.id}>
                  <div><strong>{o.ref}</strong><small>{eat(o.created_at)}</small></div>
                  <div>{o.items}<small>{o.customer_name} {o.phone}</small></div>
                  <div>{o.fulfilment === 'DELIVERY' ? `Deliver to ${o.county}` : 'Pickup'}{allBranches && <small>{o.branch_name}</small>}</div>
                  <div className="num">{kes(o.total_kes)}<small>{o.receipt}</small></div>
                  <div><span className={`state ${o.status.toLowerCase()}`}>{STATUS[o.status]}</span>{o.attention_reason && <small>{o.attention_reason}</small>}</div>
                  <div className="row-buttons">{buttons(o)}</div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {tab === 'repairs' && repairs && REPAIR_GROUPS.map(([title, statuses]) => {
        const group = repairs.filter((r) => statuses.includes(r.status));
        return group.length > 0 && (
          <section key={title}>
            <h2>{title}</h2>
            <ul className="rows orders">
              {group.map((r) => (
                <li key={r.id}>
                  <div><strong>{r.ref}</strong><small>{eat(r.created_at)}</small></div>
                  <div>{r.laptop || 'Another laptop'}<small>{r.fault}</small><small>{r.customer_name} {r.phone}</small></div>
                  <div>{r.part_name || 'No part'}{allBranches && <small>{r.branch_name}</small>}</div>
                  <div className="num">{r.total_kes > 0 && kes(r.total_kes)}</div>
                  <div><span className={`state ${r.attention_reason ? 'needs_attention' : r.status.toLowerCase()}`}>{REPAIR_STATUS[r.status]}</span>{r.attention_reason && <small>{r.attention_reason}</small>}</div>
                  <div className="row-buttons">{repairButtons(r)}</div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {tab === 'low' && low && (
        <ul className="rows low">
          {low.map((r) => (
            <li key={`${r.part_id}-${r.branch_id}`}>
              <div><strong>{r.name}</strong><small>{r.sku}</small></div>
              <div>{r.branch_name}</div>
              <div className={`stock ${r.qty === 0 ? 'out' : 'low'}`}>{r.qty === 0 ? 'None left' : `${r.qty} left`}</div>
              <div className="row-buttons"><button type="button" className="btn" disabled={busy} onClick={() => setDialog({ kind: 'receive', row: r })}>Receive stock</button></div>
            </li>
          ))}
          {!low.length && <li>Every part is above its reorder level.</li>}
        </ul>
      )}

      {tab === 'history' && history && (
        <ul className="rows history">
          {history.map((m, i) => (
            <li key={`${m.created_at}${i}`}>
              <div>{eat(m.created_at)}</div>
              <div><strong>{m.part}</strong><small>{m.branch}</small></div>
              <div className="num">{m.delta > 0 ? `+${m.delta}` : `−${-m.delta}`}<small>{m.qty_after} after</small></div>
              <div>{REASONS[m.reason] || m.reason}{m.for_ref && `, ${m.for_ref}`}<small>{m.staff || (m.reason === 'SALE' ? 'Online order' : 'Sample data')}</small></div>
            </li>
          ))}
          {!history.length && <li>No stock has moved yet.</li>}
        </ul>
      )}

      {dialog?.kind === 'dispatch' && (
        <Dialog title={`Send ${dialog.row.ref}`} confirm="Send and text the customer" onClose={() => setDialog(null)}
          onConfirm={({ carrier, parcelNo }) => act(() => api.admin.dispatch(token, dialog.row.id, { carrier, parcelNo }))}>
          <label>Carried by<select name="carrier">{CARRIERS.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Parcel number, if there is one<input name="parcelNo" inputMode="numeric" maxLength="8" pattern="[0-9]*" title="Up to 8 digits" autoComplete="off" /></label>
        </Dialog>
      )}
      {dialog?.kind === 'quote' && (
        <Dialog title={`Price for ${dialog.row.ref}`} confirm="Send to the customer" onClose={() => setDialog(null)}
          onConfirm={({ partId, labour }) => step(dialog.row, 'quote', { partId: partId ? Number(partId) : null, labour: Number(labour) })}>
          <p>{dialog.row.laptop || 'Another laptop'}. {dialog.row.fault}.</p>
          <label>Part
            <select name="partId">
              <option value="">No part needed</option>
              {dialog.parts.map((p) => <option key={p.id} value={p.id}>{p.name}, {kes(p.price)} ({p.qty} here)</option>)}
            </select>
          </label>
          <label>Labour, KSh<input name="labour" type="number" inputMode="numeric" min="100" max="50000" step="1" defaultValue="800" required /></label>
        </Dialog>
      )}
      {dialog?.kind === 'receive' && (
        <Dialog title="Receive stock" confirm="Add to stock" onClose={() => setDialog(null)}
          onConfirm={({ units }) => act(() => api.admin.adjust(token, { partId: dialog.row.part_id, branchId: dialog.row.branch_id, delta: Number(units), reason: 'RESTOCK' }))}>
          <p>{dialog.row.name}, {dialog.row.branch_name}. {dialog.row.qty} there now.</p>
          <label>Units received<input name="units" type="number" inputMode="numeric" min="1" max="500" step="1" defaultValue="10" required /></label>
        </Dialog>
      )}
      {dialog?.kind === 'cancel' && (
        <Dialog title={`Cancel ${dialog.row.ref}?`} confirm="Cancel the order" dismiss="Keep it" onClose={() => setDialog(null)}
          onConfirm={() => act(() => api.admin.resolve(token, dialog.row.id, 'CANCEL'))}>
          <p>Any stock it holds goes back on the shelf. This does not send the customer's money back: refund {kes(dialog.row.total_kes)} in M-Pesa.</p>
        </Dialog>
      )}
    </div>
  );
}
