// Everything that exists only because this is a public demo: filling the shop with sample data, the payment
// simulator, and hiding what visitors type from other visitors.
import crypto from 'node:crypto';
import { branches, categories, deliveryZones, parts, sampleOrders, sampleRepairs, staff } from '../catalogue.js';
import { db } from '../db.js';
import { hashPassword, HttpError, logger } from '../lib/util.js';
import { schema } from '../schema.js';
import { clearIndex } from '../search/index.js';
import { handleCallback } from './payments.js';
import { FAULTS } from './repairs.js';
import { templates } from './sms.js';
import { moveStock } from './stock.js';

const DAY = 86_400_000;
const receiptNo = () => `B${crypto.randomBytes(5).toString('hex').toUpperCase().slice(0, 9)}`;

const RESULTS = {
  APPROVE: [0, 'The service request is processed successfully.'],
  CANCEL: [1032, 'Request cancelled by user'],
  LOW_BALANCE: [1, 'The balance is insufficient for the transaction'],
};

/**
 * Answer the prompt that would be on the customer's phone. Builds the body Safaricom would post
 * and sends it through the real handler, so the demo exercises the real payment path.
 */
export async function answerPrompt(kind, ref, answer) {
  const key = kind === 'orders' ? 'order_id' : 'repair_id';
  const p = db.get(`SELECT p.* FROM payments p JOIN ${kind} t ON t.id = p.${key} WHERE t.ref = ? AND p.status = 'INITIATED' ORDER BY p.id DESC LIMIT 1`, ref);
  if (!p) throw new HttpError(409, 'NO_PROMPT', 'There is no payment prompt waiting');
  const [ResultCode, ResultDesc] = RESULTS[answer];
  await handleCallback({ Body: { stkCallback: {
    MerchantRequestID: p.merchant_request_id, CheckoutRequestID: p.checkout_request_id, ResultCode, ResultDesc,
    ...(ResultCode === 0 && { CallbackMetadata: { Item: [{ Name: 'Amount', Value: p.amount_kes }, { Name: 'MpesaReceiptNumber', Value: receiptNo() }] } }),
  } } });
}

/** The staff logins are public, so staff screens never show what another visitor typed. */
export const hideCustomer = (row) => ({
  ...row,
  customer_name: row.customer_name.split(/\s+/).slice(0, 2).map((w) => `${[...w][0].toUpperCase()}.`).join(' '),
  phone: `${row.phone.slice(0, 4)} ••• ${row.phone.slice(-3)}`,
});

/** The next 03:00 in East Africa, which is midnight UTC. */
export const nextReset = () => (Math.floor(Date.now() / DAY) + 1) * DAY;

const fingerprint = crypto.createHash('sha256').update(schema)
  .update(JSON.stringify([branches, categories, deliveryZones, parts, sampleOrders, sampleRepairs, staff])).digest('hex');

/** First start, or a new version of the demo with different tables or sample data. */
export function seedIfNeeded() {
  const exists = db.get("SELECT 1 FROM sqlite_master WHERE name = 'meta'");
  const current = exists && db.get("SELECT value FROM meta WHERE key = 'fingerprint'")?.value;
  if (current !== fingerprint) seed();
}

/** Empty the shop and fill it again, as one change: nobody ever sees it half done. */
export function seed() {
  db.transaction(() => {
    db.all(schema);
    for (const b of branches) db.insert('branches', b);
    for (const c of categories) db.insert('categories', c);
    for (const z of deliveryZones) db.insert('delivery_zones', { county: z.county, fee_kes: z.fee, eta_hours: z.eta });
    const id = (table, column, value) => db.get(`SELECT id FROM ${table} WHERE ${column} = ?`, value).id;
    for (const s of staff) {
      db.insert('staff', { name: s.name, username: s.username, password_hash: hashPassword(s.password), role: s.role, branch_id: s.branch && id('branches', 'code', s.branch) });
    }

    // Repeatable "random" stock, so every reset tells the same story.
    let n = 42;
    const rand = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
    const branchRows = db.all('SELECT id, code FROM branches ORDER BY id');
    for (const p of parts) {
      const partId = db.insert('parts', { sku: p.sku, name: p.name, device: p.device, category_id: id('categories', 'slug', p.cat), grade: p.grade, price_kes: p.price });
      for (const [brand, model, code] of p.fits) db.insert('part_models', { part_id: partId, brand, model, model_code: code });
      for (const b of branchRows) {
        const main = b.code === 'LUTHULI';
        let qty = main ? 6 + Math.floor(rand() * 15) : 3 + Math.floor(rand() * 6);
        if (!main && rand() < 0.1) qty = 0;
        // The sample orders and repairs take stock too.
        if (sampleOrders.some((o) => o.branch === b.code && o.items.some(([sku]) => sku === p.sku))) qty += 4;
        if (sampleRepairs.some((r) => r.branch === b.code && r.part === p.sku)) qty += 2;
        // Two situations worth showing: a sold-out part behind a "needs attention" order, and a last unit.
        if (p.sku === 'SC-RA3' && main) qty = 0;
        if (p.sku === 'SC-IP11' && b.code === 'NAKURU') qty = 1;
        moveStock({ partId, branchId: b.id, delta: qty, reason: 'SEED' });
      }
    }
    sampleOrders.forEach(seedOrder);
    sampleRepairs.forEach(seedRepair);
    db.insert('meta', { key: 'session_secret', value: crypto.randomBytes(32).toString('hex') });
    db.insert('meta', { key: 'fingerprint', value: fingerprint });
  });
  clearIndex();
  logger.info({}, 'shop filled with sample data');
}

/** The moment `at` (HH:MM, East Africa Time), `day` days ago, plus some minutes. Never in the future. */
function eat(day, at, plusMinutes = 0) {
  const date = new Date(Date.now() + 3 * 3_600_000 - day * DAY).toISOString().slice(0, 10);
  return new Date(Math.min(Date.parse(`${date}T${at}:00+03:00`) + plusMinutes * 60_000, Date.now())).toISOString();
}
const sampleRef = (prefix, n, name) => `${prefix}-${String(n + 1).padStart(2, '0')}${crypto.createHash('sha256').update(name).digest('hex').slice(0, 4).toUpperCase()}`;
const partBySku = (sku) => db.get('SELECT * FROM parts WHERE sku = ?', sku);
const branchByCode = (code) => db.get('SELECT * FROM branches WHERE code = ?', code);

function seedOrder(s, n) {
  const branch = branchByCode(s.branch);
  const at = (minutes) => eat(s.day, s.at, minutes);
  const failed = s.end === 'PAYMENT_FAILED';
  const short = s.end === 'NEEDS_ATTENTION';
  const items = s.items.map(([sku, qty]) => ({ part: partBySku(sku), qty }));
  const subtotal = items.reduce((sum, i) => sum + i.part.price_kes * i.qty, 0);
  const fee = s.county ? db.get('SELECT fee_kes FROM delivery_zones WHERE county = ?', s.county).fee_kes : 0;
  const order = {
    ref: sampleRef('BR', n, s.name), customer_name: s.name, phone: s.phone, fulfilment: s.county ? 'DELIVERY' : 'PICKUP', branch_id: branch.id,
    county: s.county, town: s.town, subtotal_kes: subtotal, delivery_fee_kes: fee, total_kes: subtotal + fee, status: s.end,
    carrier: s.carrier, parcel_no: s.parcelNo, paid_at: failed ? null : at(1), created_at: at(0),
    attention_reason: short ? 'Stock ran out between order and payment' : null, resume_status: short ? 'PAID' : null,
  };
  const orderId = db.insert('orders', order);
  for (const i of items) {
    db.insert('order_items', { order_id: orderId, part_id: i.part.id, qty: i.qty, unit_price_kes: i.part.price_kes });
    if (!failed && !short) moveStock({ partId: i.part.id, branchId: branch.id, delta: -i.qty, reason: 'SALE', orderId, at: at(1) });
  }
  db.insert('payments', {
    order_id: orderId, checkout_request_id: `ws_sample_${n}`, amount_kes: order.total_kes, phone: s.phone, created_at: at(0),
    status: failed ? 'CANCELLED' : 'SUCCESS', result_code: failed ? 1032 : 0, mpesa_receipt: failed ? null : receiptNo(),
  });
  const text = (message, minutes) => db.insert('sms_log', { order_id: orderId, phone: s.phone, message, status: 'MOCK_SENT', created_at: at(minutes) });
  if (short) text(templates.attention(`order ${order.ref}`, order.total_kes), 1);
  else if (!failed) text(templates.paid(order, branch.name), 1);
  if (s.county && ['DISPATCHED', 'COMPLETED'].includes(s.end)) text(templates.dispatched(order), 150);
  if (!s.county && ['READY_FOR_PICKUP', 'COMPLETED'].includes(s.end)) text(templates.ready(order, branch.name), 45);
}

const REPAIR_STEPS = ['BOOKED', 'QUOTED', 'APPROVED', 'REPAIRED', 'PAID', 'COLLECTED'];

function seedRepair(s, n) {
  if (!FAULTS[s.fault]) throw new Error(`Unknown fault ${s.fault}`);
  const branch = branchByCode(s.branch);
  const part = s.part && partBySku(s.part);
  const at = (minutes) => eat(s.day, s.at, minutes);
  const reached = (status) => REPAIR_STEPS.indexOf(status) <= REPAIR_STEPS.indexOf(s.end === 'DECLINED' ? 'QUOTED' : s.end);
  const when = (status, minutes) => (reached(status) ? at(minutes) : null);
  const quoted = reached('QUOTED');
  const repair = {
    ref: sampleRef('RP', n, s.name), customer_name: s.name, phone: s.phone, branch_id: branch.id, laptop: s.laptop, fault: s.fault, status: s.end,
    part_id: quoted && part ? part.id : null, part_kes: quoted && part ? part.price_kes : 0, labour_kes: quoted ? s.labour : 0,
    total_kes: quoted ? (part?.price_kes || 0) + s.labour : 0, created_at: at(0), quoted_at: when('QUOTED', 90), approved_at: when('APPROVED', 110),
    repaired_at: when('REPAIRED', 240), paid_at: when('PAID', 260), collected_at: when('COLLECTED', 320),
  };
  const repairId = db.insert('repairs', repair);
  const text = (message, minutes) => db.insert('sms_log', { repair_id: repairId, phone: s.phone, message, status: 'MOCK_SENT', created_at: at(minutes) });
  text(templates.booked(repair, branch.name), 0);
  if (quoted) text(templates.quoted(repair), 90);
  if (reached('REPAIRED')) {
    if (part) moveStock({ partId: part.id, branchId: branch.id, delta: -1, reason: 'REPAIR', repairId, at: at(240) });
    text(templates.repaired(repair), 240);
  }
  if (reached('PAID')) {
    db.insert('payments', {
      repair_id: repairId, checkout_request_id: `ws_sample_r${n}`, amount_kes: repair.total_kes, phone: s.phone, created_at: at(259),
      status: 'SUCCESS', result_code: 0, mpesa_receipt: receiptNo(),
    });
    text(templates.repairPaid(repair, branch.name), 260);
  }
}
