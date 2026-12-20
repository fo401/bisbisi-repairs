import { config } from '../config.js';
import { db, now } from '../db.js';
import { HttpError, makeRef } from '../lib/util.js';
import { paymentView, reconcileIfStale } from './payments.js';
import { templates } from './sms.js';
import { moveStock } from './stock.js';

const MAIN_BRANCH_CODE = 'LUTHULI';
const stockAt = (partId, branchId) => db.get('SELECT qty FROM stock WHERE part_id = ? AND branch_id = ?', partId, branchId)?.qty || 0;

/** Take an order's parts from its branch. Returns false, changing nothing, if any part is short. */
function takeOrderStock(order, staffId) {
  const items = db.all('SELECT part_id, qty FROM order_items WHERE order_id = ?', order.id);
  if (items.some((i) => stockAt(i.part_id, order.branch_id) < i.qty)) return false;
  for (const i of items) moveStock({ partId: i.part_id, branchId: order.branch_id, delta: -i.qty, reason: 'SALE', orderId: order.id, staffId });
  return true;
}

/**
 * Create an order in PENDING_PAYMENT. Prices come from the database, never from the browser.
 * Pickup: the chosen branch must have every item. Delivery: the main branch ships if it can,
 * otherwise the first branch that has everything. The same requestId always returns the same order.
 */
export function createOrder(input) {
  return db.transaction(() => {
    const existing = input.requestId && db.get('SELECT id, ref, total_kes AS total FROM orders WHERE request_id = ?', input.requestId);
    if (existing) return { ...existing, resent: true };

    const wanted = new Map();
    for (const i of input.items) wanted.set(i.partId, (wanted.get(i.partId) || 0) + i.qty);
    const lines = [...wanted].map(([partId, qty]) => {
      const part = db.get('SELECT id, name, price_kes FROM parts WHERE id = ? AND active = 1', partId);
      if (!part) throw new HttpError(400, 'UNKNOWN_PART', 'One or more parts are not available');
      return { ...part, qty };
    });

    const branches = db.all('SELECT id, code, name FROM branches ORDER BY code = ? DESC, id', MAIN_BRANCH_CODE);
    const able = branches.filter((b) => lines.every((l) => stockAt(l.id, b.id) >= l.qty));
    const { type, branchId, county } = input.fulfilment;
    let branch = able[0];
    let fee = 0;
    if (type === 'PICKUP') {
      if (!branches.some((b) => b.id === branchId)) throw new HttpError(400, 'UNKNOWN_BRANCH', 'Branch not found');
      branch = able.find((b) => b.id === branchId);
      if (!branch) {
        throw new HttpError(409, 'OUT_OF_STOCK_AT_BRANCH', 'Not enough stock at that branch', { alternatives: able.map(({ id, name }) => ({ id, name })) });
      }
    } else {
      const zone = db.get('SELECT fee_kes FROM delivery_zones WHERE county = ?', county);
      if (!zone) throw new HttpError(400, 'UNKNOWN_COUNTY', 'We do not deliver to that county yet');
      if (!branch) throw new HttpError(409, 'OUT_OF_STOCK', 'No single branch has everything in this order');
      fee = zone.fee_kes;
    }

    const subtotal = lines.reduce((sum, l) => sum + l.price_kes * l.qty, 0);
    const ref = makeRef('BR');
    const id = db.insert('orders', {
      ref, customer_name: input.name, phone: input.phone, fulfilment: type, branch_id: branch.id, county,
      town: county, // not the town they typed: staff logins are public, and staff can open the customer's page
      subtotal_kes: subtotal, delivery_fee_kes: fee, total_kes: subtotal + fee, request_id: input.requestId,
    });
    for (const l of lines) db.insert('order_items', { order_id: id, part_id: l.id, qty: l.qty, unit_price_kes: l.price_kes });
    return { id, ref, total: subtotal + fee };
  });
}

/** A payment result for an order. Runs inside handleCallback's transaction. Returns the SMS to send, if any. */
export function settleOrder(id, { ok, receipt, amount, late, paymentId }) {
  const o = db.get('SELECT o.*, b.name AS branch_name FROM orders o JOIN branches b ON b.id = o.branch_id WHERE o.id = ?', id);
  if (!ok) {
    // A newer prompt may still be waiting on the phone; then the order has not failed yet.
    db.run(`UPDATE orders SET status = 'PAYMENT_FAILED' WHERE id = ? AND status = 'PENDING_PAYMENT'
      AND NOT EXISTS (SELECT 1 FROM payments WHERE order_id = ? AND id > ? AND status = 'INITIATED')`, id, id, paymentId);
    return null;
  }
  // Money is in. Now take the stock. Anything unusual takes no stock and goes to staff.
  let problem = null;
  if (!['PENDING_PAYMENT', 'PAYMENT_FAILED'].includes(o.status)) problem = `${o.status === 'CANCELLED' ? 'Paid after it was cancelled' : 'Paid twice'}: refund receipt ${receipt}`;
  else if (amount !== o.total_kes) problem = `Paid ${amount}, expected ${o.total_kes}`;
  else if (late) problem = `Payment arrived late, after it was marked ${late}: check receipt ${receipt}`;
  else if (!takeOrderStock(o)) problem = 'Stock ran out between order and payment';

  db.run('UPDATE orders SET status = ?, paid_at = COALESCE(paid_at, ?) WHERE id = ?', problem ? 'NEEDS_ATTENTION' : 'PAID', now(), id);
  if (problem) {
    const resume = o.status === 'NEEDS_ATTENTION' ? o.resume_status : ['READY_FOR_PICKUP', 'DISPATCHED', 'COMPLETED'].includes(o.status) ? o.status : 'PAID';
    db.run("UPDATE orders SET resume_status = ?, attention_reason = CASE WHEN attention_reason IS NULL THEN ? ELSE attention_reason || '; ' || ? END WHERE id = ?",
      resume, problem, problem, id);
    db.insert('audit_log', { action: 'PAYMENT_NEEDS_ATTENTION', entity: 'order', entity_id: o.ref, detail: JSON.stringify({ problem, receipt }) });
  }
  return { phone: o.phone, orderId: id, message: problem ? templates.attention(`order ${o.ref}`, amount) : templates.paid(o, o.branch_name) };
}

/**
 * Staff close a NEEDS_ATTENTION order. CONTINUE puts it back where it was (taking stock if none was taken),
 * CANCEL returns any stock it holds. Call inside a transaction. Returns the new status.
 */
export function resolveOrder(id, action, staffId) {
  const order = db.get('SELECT * FROM orders WHERE id = ?', id);
  if (order.status !== 'NEEDS_ATTENTION') throw new HttpError(409, 'BAD_STATE', 'Order was already updated');
  const held = db.all('SELECT part_id, -SUM(delta) AS qty FROM stock_movements WHERE order_id = ? GROUP BY part_id HAVING SUM(delta) < 0', id);
  let status = order.resume_status;
  if (action === 'CANCEL') {
    if (['DISPATCHED', 'COMPLETED'].includes(status)) throw new HttpError(409, 'BAD_STATE', 'The parts have already left the shop');
    for (const h of held) moveStock({ partId: h.part_id, branchId: order.branch_id, delta: h.qty, reason: 'RETURN', orderId: id, staffId });
    status = 'CANCELLED';
  } else if (!held.length && !takeOrderStock(order, staffId)) {
    throw new HttpError(409, 'OUT_OF_STOCK', 'Not enough stock at this branch. Receive the stock first, or cancel the order.');
  }
  db.run('UPDATE orders SET status = ?, attention_reason = NULL, resume_status = NULL WHERE id = ?', status, id);
  return status;
}

export async function getOrderPublic(ref) {
  const load = () => db.get(`SELECT o.*, b.name AS branch_name, b.town AS branch_town, b.hours AS branch_hours
    FROM orders o JOIN branches b ON b.id = o.branch_id WHERE o.ref = ?`, ref);
  let o = load();
  if (!o) throw new HttpError(404, 'NOT_FOUND', 'Order not found');
  if (o.status === 'PENDING_PAYMENT') { await reconcileIfStale('orders', o.id); o = load(); }
  return {
    simulated: config.simulated, ...paymentView('orders', o),
    ref: o.ref, status: o.status, fulfilment: o.fulfilment, createdAt: o.created_at, paidAt: o.paid_at,
    branch: { name: o.branch_name, town: o.branch_town, hours: o.branch_hours },
    county: o.county, town: o.town, carrier: o.carrier, parcelNo: o.parcel_no,
    deliveryFee: o.delivery_fee_kes, total: o.total_kes,
    items: db.all(`SELECT p.id AS partId, p.name, oi.qty, oi.unit_price_kes AS unitPrice
      FROM order_items oi JOIN parts p ON p.id = oi.part_id WHERE oi.order_id = ?`, o.id),
    messages: db.all('SELECT message, created_at AS sentAt FROM sms_log WHERE order_id = ? ORDER BY id', o.id),
  };
}
