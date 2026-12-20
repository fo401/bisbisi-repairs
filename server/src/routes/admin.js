import { Hono } from 'hono';
import { z } from 'zod';
import { requireStaff, scopedBranch, signStaffToken } from '../auth.js';
import { ago, db } from '../db.js';
import { dailyChanges, hashPassword, HttpError, limiter, passwordMatches } from '../lib/util.js';
import { hideCustomer } from '../services/demo.js';
import { resolveOrder } from '../services/orders.js';
import { collectRepair, FAULTS, finishRepair, loadRepair, partsForLaptop, quoteRepair, resolveRepair } from '../services/repairs.js';
import { sendSms, templates } from '../services/sms.js';
import { moveStock } from '../services/stock.js';
import { body } from './public.js';

const r = new Hono();
const CARRIERS = ['Matatu parcel', 'Night bus parcel', 'Motorbike rider', 'Courier'];
const DAY = 86_400_000;

// Call inside the change's transaction, so the change and its audit row are kept or lost together.
const audit = (c, action, entity, entityId, detail) => db.insert('audit_log', {
  staff_id: c.get('staff').id, action, entity, entity_id: String(entityId), detail: detail && JSON.stringify(detail),
});

// ---- Sign in. The logins are public, so there is nothing to guess; the limit only saves work.
r.post('/login', limiter(15 * 60_000, 60), dailyChanges, async (c) => {
  const { username, password } = await body(c, z.object({ username: z.string().min(1).max(40), password: z.string().min(1).max(200) }));
  const staff = db.get('SELECT s.*, b.name AS branch_name FROM staff s LEFT JOIN branches b ON b.id = s.branch_id WHERE s.username = ? AND s.active = 1', username);
  // Same error and similar timing whether the user exists or not.
  const ok = staff ? passwordMatches(password, staff.password_hash) : !hashPassword(password);
  if (!ok) throw new HttpError(401, 'BAD_CREDENTIALS', 'Wrong username or password');
  c.set('staff', staff);
  audit(c, 'LOGIN', 'staff', staff.id);
  return c.json({ token: await signStaffToken(staff), staff: { name: staff.name, branchId: staff.branch_id, branchName: staff.branch_name } });
});

r.use(requireStaff);
r.post('*', limiter(60_000, 30), dailyChanges);

/** Load an order or repair, refusing one that belongs to another branch. */
function mine(c, row) {
  const scope = scopedBranch(c);
  if (scope && row.branch_id !== scope) throw new HttpError(403, 'FORBIDDEN', 'That belongs to another branch');
  return row;
}

// ---- Orders. Work that is waiting comes first, oldest at the top, and never drops off because of its age.
r.get('/orders', (c) => {
  const branch = scopedBranch(c);
  return c.json(db.all(`
    SELECT o.id, o.ref, o.customer_name, o.phone, o.fulfilment, o.status, o.total_kes, o.county, o.attention_reason, o.resume_status,
           o.created_at, b.name AS branch_name,
           (SELECT mpesa_receipt FROM payments p WHERE p.order_id = o.id AND p.status = 'SUCCESS' LIMIT 1) AS receipt,
           (SELECT GROUP_CONCAT(oi.qty || ' × ' || pt.name, '; ') FROM order_items oi JOIN parts pt ON pt.id = oi.part_id WHERE oi.order_id = o.id) AS items
      FROM orders o JOIN branches b ON b.id = o.branch_id
     WHERE (?1 IS NULL OR o.branch_id = ?1)
       AND (o.status IN ('NEEDS_ATTENTION', 'PAID', 'READY_FOR_PICKUP', 'DISPATCHED') OR o.created_at > ?2)
     ORDER BY o.status IN ('NEEDS_ATTENTION', 'PAID') DESC,
              CASE WHEN o.status IN ('NEEDS_ATTENTION', 'PAID') THEN o.paid_at END, o.created_at DESC LIMIT 200`, branch, ago(14 * DAY)).map(hideCustomer));
});

function loadOrder(c) {
  const o = db.get('SELECT o.*, b.name AS branch_name FROM orders o JOIN branches b ON b.id = o.branch_id WHERE o.id = ?', Number(c.req.param('id')) || 0);
  if (!o) throw new HttpError(404, 'NOT_FOUND', 'Order not found');
  return mine(c, o);
}

// Status is checked again in the update: a double tap or two staff at once must change the order (and text the customer) once.
function updateOrder(c, o, from, set, params, action, detail) {
  db.transaction(() => {
    if (!db.run(`UPDATE orders SET ${set} WHERE id = ? AND status = ?`, ...params, o.id, from)) throw new HttpError(409, 'BAD_STATE', 'Order was already updated');
    audit(c, action, 'order', o.ref, detail);
  });
}

r.post('/orders/:id/ready', async (c) => {
  const o = loadOrder(c);
  if (o.fulfilment !== 'PICKUP') throw new HttpError(409, 'BAD_STATE', 'This order is for delivery');
  updateOrder(c, o, 'PAID', "status = 'READY_FOR_PICKUP'", [], 'ORDER_READY');
  await sendSms({ phone: o.phone, orderId: o.id, message: templates.ready(o, o.branch_name) });
  return c.json({ ok: true });
});

const dispatchSchema = z.object({
  carrier: z.enum(CARRIERS, 'Choose who is carrying the parcel'),
  parcelNo: z.string().trim().regex(/^\d{0,8}$/, 'Use up to 8 digits').default(''),
});
r.post('/orders/:id/dispatch', async (c) => {
  const sent = await body(c, dispatchSchema);
  const o = loadOrder(c);
  if (o.fulfilment !== 'DELIVERY') throw new HttpError(409, 'BAD_STATE', 'This order is for pickup');
  updateOrder(c, o, 'PAID', "status = 'DISPATCHED', carrier = ?, parcel_no = ?", [sent.carrier, sent.parcelNo || null], 'ORDER_DISPATCHED', sent);
  await sendSms({ phone: o.phone, orderId: o.id, message: templates.dispatched({ ...o, carrier: sent.carrier, parcel_no: sent.parcelNo }) });
  return c.json({ ok: true });
});

r.post('/orders/:id/complete', (c) => {
  const o = loadOrder(c);
  updateOrder(c, o, o.fulfilment === 'PICKUP' ? 'READY_FOR_PICKUP' : 'DISPATCHED', "status = 'COMPLETED'", [], 'ORDER_COMPLETED');
  return c.json({ ok: true });
});

// A paid order that could not go through normally. Any refund is made in M-Pesa, outside this system.
r.post('/orders/:id/resolve', async (c) => {
  const { action } = await body(c, z.object({ action: z.enum(['CONTINUE', 'CANCEL']) }));
  const o = loadOrder(c);
  const status = db.transaction(() => {
    const next = resolveOrder(o.id, action, c.get('staff').id);
    audit(c, 'ORDER_RESOLVED', 'order', o.ref, { problem: o.attention_reason, status: next });
    return next;
  });
  return c.json({ status });
});

// ---- Laptop repairs
r.get('/repairs', (c) => {
  const branch = scopedBranch(c);
  return c.json(db.all(`
    SELECT r.id, r.ref, r.customer_name, r.phone, r.laptop, r.fault, r.status, r.total_kes, r.attention_reason, r.created_at,
           b.name AS branch_name, p.name AS part_name
      FROM repairs r JOIN branches b ON b.id = r.branch_id LEFT JOIN parts p ON p.id = r.part_id
     WHERE (?1 IS NULL OR r.branch_id = ?1) AND (r.status NOT IN ('COLLECTED', 'DECLINED') OR r.created_at > ?2)
     ORDER BY r.created_at LIMIT 200`, branch, ago(14 * DAY)).map((x) => hideCustomer({ ...x, fault: FAULTS[x.fault] })));
});

const loadMyRepair = (c) => mine(c, loadRepair(Number(c.req.param('id')) || 0));

r.get('/repairs/:id/parts', (c) => { const x = loadMyRepair(c); return c.json(partsForLaptop(x.laptop, x.branch_id)); });

r.post('/repairs/:id/quote', async (c) => {
  const quote = await body(c, z.object({
    partId: z.number().int().positive().nullable(),
    labour: z.number('Enter the labour price').int('Use whole shillings').min(100, 'Labour is at least KSh 100').max(50_000, 'Labour is at most KSh 50,000'),
  }));
  const x = loadMyRepair(c);
  await quoteRepair(x, quote, () => audit(c, 'REPAIR_QUOTED', 'repair', x.ref, quote));
  return c.json({ ok: true });
});

r.post('/repairs/:id/finish', async (c) => {
  const x = loadMyRepair(c);
  await finishRepair(x, c.get('staff').id, () => audit(c, 'REPAIR_FINISHED', 'repair', x.ref));
  return c.json({ ok: true });
});

for (const [path, change, action] of [['collect', collectRepair, 'REPAIR_COLLECTED'], ['resolve', resolveRepair, 'REPAIR_RESOLVED']]) {
  r.post(`/repairs/:id/${path}`, (c) => {
    const x = loadMyRepair(c);
    db.transaction(() => { change(x); audit(c, action, 'repair', x.ref, x.attention_reason && { problem: x.attention_reason }); });
    return c.json({ ok: true });
  });
}

// ---- Stock
r.get('/stock/low', (c) => c.json(db.all(`
  SELECT p.id AS part_id, p.sku, p.name, b.id AS branch_id, b.name AS branch_name, s.qty
    FROM stock s JOIN parts p ON p.id = s.part_id JOIN branches b ON b.id = s.branch_id
   WHERE s.qty <= s.reorder_level AND (?1 IS NULL OR s.branch_id = ?1) ORDER BY s.qty, p.name LIMIT 200`, scopedBranch(c))));

r.get('/stock/movements', (c) => c.json(db.all(`
  SELECT m.id, m.created_at, m.delta, m.qty_after, m.reason, p.name AS part, b.name AS branch, st.name AS staff, COALESCE(o.ref, x.ref) AS for_ref
    FROM stock_movements m JOIN parts p ON p.id = m.part_id JOIN branches b ON b.id = m.branch_id
    LEFT JOIN staff st ON st.id = m.staff_id LEFT JOIN orders o ON o.id = m.order_id LEFT JOIN repairs x ON x.id = m.repair_id
   WHERE (?1 IS NULL OR m.branch_id = ?1) AND m.reason <> 'SEED' ORDER BY m.created_at DESC, m.id DESC LIMIT 100`, scopedBranch(c))));

// Add a delivery or correct a count. Every change is a movement row with the staff member.
r.post('/stock/adjust', async (c) => {
  const change = await body(c, z.object({
    partId: z.number().int().positive(), branchId: z.number().int().positive(),
    delta: z.number('Enter how many units').int('Use whole units').min(-500).max(500, 'You can add up to 500 at a time').refine((d) => d !== 0, 'Enter how many units'),
    reason: z.enum(['RESTOCK', 'ADJUSTMENT']),
  }));
  mine(c, { branch_id: change.branchId });
  const qty = db.transaction(() => {
    if (!db.get('SELECT 1 FROM stock WHERE part_id = ? AND branch_id = ?', change.partId, change.branchId)) throw new HttpError(404, 'NOT_FOUND', 'Part or branch not found');
    const next = moveStock({ ...change, staffId: c.get('staff').id });
    audit(c, 'STOCK_ADJUSTED', 'stock', `${change.partId}@${change.branchId}`, change);
    return next;
  });
  return c.json({ qty });
});

// ---- Figures at the top of the staff screen. Waiting work counts however old it is.
r.get('/summary', (c) => {
  const branch = scopedBranch(c);
  const weekStart = new Date(Math.floor((Date.now() + 3 * 3_600_000) / DAY) * DAY - 3 * 3_600_000 - 6 * DAY).toISOString(); // midnight in Nairobi, 6 days back
  return c.json(db.get(`SELECT
    (SELECT COUNT(*) FROM orders WHERE status = 'PAID' AND (?1 IS NULL OR branch_id = ?1)) AS to_prepare,
    (SELECT COUNT(*) FROM repairs WHERE status IN ('BOOKED', 'APPROVED', 'PAID') AND (?1 IS NULL OR branch_id = ?1)) AS repairs_waiting,
    (SELECT COUNT(*) FROM orders WHERE status = 'NEEDS_ATTENTION' AND (?1 IS NULL OR branch_id = ?1))
      + (SELECT COUNT(*) FROM repairs WHERE attention_reason IS NOT NULL AND (?1 IS NULL OR branch_id = ?1)) AS needs_attention,
    (SELECT COALESCE(SUM(total_kes), 0) FROM orders WHERE paid_at >= ?2 AND status <> 'CANCELLED' AND (?1 IS NULL OR branch_id = ?1))
      + (SELECT COALESCE(SUM(total_kes), 0) FROM repairs WHERE paid_at >= ?2 AND (?1 IS NULL OR branch_id = ?1)) AS paid_kes_week`, branch, weekStart));
});

export default r;
