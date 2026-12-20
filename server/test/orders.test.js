// Orders, payments, stock and staff access.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ago, db } from '../src/db.js';
import { createOrder } from '../src/services/orders.js';
import { handleCallback } from '../src/services/payments.js';
import { visitor } from '../src/lib/util.js';
import { call, openShop, requestId, result, signIn } from './helpers.js';

openShop();
const office = await signIn('office');
const counter = await signIn('luthuli');
const partId = db.get("SELECT id FROM parts WHERE sku = 'SC-A055'").id;
const branch = (code) => db.get('SELECT id FROM branches WHERE code = ?', code).id;
const branchId = branch('LUTHULI');

const qty = () => db.get('SELECT qty FROM stock WHERE part_id = ? AND branch_id = ?', partId, branchId).qty;
const setQty = (n) => db.run('UPDATE stock SET qty = ? WHERE part_id = ? AND branch_id = ?', n, partId, branchId);
const status = (o) => db.get('SELECT status FROM orders WHERE id = ?', o.id).status;
const order = (extra) => createOrder({ requestId: requestId(), name: 'Test Person', phone: '254700000555', items: [{ partId, qty: 1 }], fulfilment: { type: 'PICKUP', branchId }, ...extra });
const prompt = (o, checkoutId, extra) => db.insert('payments', { order_id: o.id, checkout_request_id: checkoutId, amount_kes: o.total, phone: '254700000555', ...extra });
const pay = (checkoutId, o, extra) => handleCallback(result(checkoutId, { receipt: `R-${checkoutId}`, amount: o.total, ...extra }));
const staff = (path, body, token = office) => call(`/admin${path}`, { body, token });

test('stock is taken once: a repeated result is ignored, a second payment is flagged for refund', async () => {
  const before = qty();
  const o = order();
  prompt(o, 'A1');
  await pay('A1', o); await pay('A1', o);
  assert.equal(status(o), 'PAID');
  prompt(o, 'A2');
  await pay('A2', o);
  assert.equal(status(o), 'NEEDS_ATTENTION');
  assert.equal(qty(), before - 1);
  assert.deepEqual(db.all('SELECT delta FROM stock_movements WHERE order_id = ?', o.id).map((m) => m.delta), [-1]);
  assert.match(db.get('SELECT attention_reason AS r FROM orders WHERE id = ?', o.id).r, /refund receipt R-A2/);
});

test('the last unit sells once; staff can finish the other order after receiving stock', async () => {
  setQty(1);
  const [a, b] = [order(), order()];
  prompt(a, 'B1'); prompt(b, 'B2');
  await Promise.all([pay('B1', a), pay('B2', b)]);
  assert.deepEqual([status(a), status(b)].sort(), ['NEEDS_ATTENTION', 'PAID']);
  assert.equal(qty(), 0);
  const short = status(a) === 'PAID' ? b : a;
  assert.match(db.get('SELECT message FROM sms_log WHERE order_id = ?', short.id).message, /call you shortly/);
  assert.equal((await staff(`/orders/${short.id}/resolve`, { action: 'CONTINUE' }, counter)).status, 409);
  await staff('/stock/adjust', { partId, branchId, delta: 1, reason: 'RESTOCK' }, counter);
  assert.equal((await staff(`/orders/${short.id}/resolve`, { action: 'CONTINUE' }, counter)).body.status, 'PAID');
  assert.equal(qty(), 0);
});

test('a wrong amount is flagged and takes no stock; cancelling it changes no stock', async () => {
  setQty(5);
  const o = order();
  prompt(o, 'C1');
  await pay('C1', o, { amount: o.total - 1 });
  assert.equal(status(o), 'NEEDS_ATTENTION');
  assert.equal((await staff(`/orders/${o.id}/resolve`, { action: 'CANCEL' })).body.status, 'CANCELLED');
  assert.equal(qty(), 5);
});

test('paid twice: continuing keeps the stock taken once, cancelling puts it back', async () => {
  setQty(5);
  const o = order();
  for (const id of ['D1', 'D2', 'D3']) prompt(o, id);
  await pay('D1', o);
  await staff(`/orders/${o.id}/ready`, {});
  await pay('D2', o);
  assert.equal((await staff(`/orders/${o.id}/resolve`, { action: 'CONTINUE' })).body.status, 'READY_FOR_PICKUP');
  assert.equal(qty(), 4);
  await pay('D3', o);
  await staff(`/orders/${o.id}/resolve`, { action: 'CANCEL' });
  assert.equal(qty(), 5);
});

test('late results are kept: a success after a timeout is flagged, a late receipt is saved', async () => {
  setQty(5);
  const o = order();
  prompt(o, 'E1');
  await pay('E1', o, { code: 1037 });
  assert.equal(status(o), 'PAYMENT_FAILED');
  await pay('E1', o);
  assert.equal(status(o), 'NEEDS_ATTENTION');
  assert.equal(qty(), 5);

  const p = order();
  prompt(p, 'E2');
  await pay('E2', p, { receipt: undefined }); // found by asking M-Pesa, which gives no receipt number
  await pay('E2', p);
  assert.equal(db.get("SELECT mpesa_receipt AS r FROM payments WHERE checkout_request_id = 'E2'").r, 'R-E2');
  assert.equal(status(p), 'PAID');
});

test('refusing an old prompt does not fail an order with a newer prompt waiting', async () => {
  const o = order();
  prompt(o, 'F1'); prompt(o, 'F2');
  await pay('F1', o, { code: 1032 });
  assert.equal(status(o), 'PENDING_PAYMENT');
  await pay('F2', o, { code: 1032 });
  assert.equal(status(o), 'PAYMENT_FAILED');
});

test('through the API: refuse, pay again, approve, and a resent checkout changes nothing', async () => {
  setQty(5);
  const body = { requestId: requestId(), name: 'Wanjiru Private', phone: '0700 000 555', items: [{ partId, qty: 2 }], fulfilment: { type: 'DELIVERY', county: 'Nyeri', town: 'Secret Town' } };
  const [first, again] = [await call('/orders', { body }), await call('/orders', { body })];
  assert.equal(first.status, 201);
  assert.equal(again.body.ref, first.body.ref);
  assert.equal(first.body.total, 2 * 1850 + 300);
  const path = `/orders/${first.body.ref}`;
  assert.equal((await call(path)).body.waiting, true);
  assert.equal((await call(`${path}/pay`, { body: {} })).status, 429);
  assert.equal((await call(`${path}/prompt`, { body: { answer: 'LOW_BALANCE' } })).body.status, 'PAYMENT_FAILED');
  assert.equal((await call(`${path}/pay`, { body: {} })).body.status, 'PENDING_PAYMENT');
  const paid = (await call(`${path}/prompt`, { body: { answer: 'APPROVE' } })).body;
  assert.equal(paid.status, 'PAID');
  assert.ok(paid.payment.receipt);
  assert.equal((await call(`${path}/prompt`, { body: { answer: 'APPROVE' } })).status, 409);
  assert.equal((await call('/orders', { body })).body.ref, first.body.ref);

  // The staff logins are public, so staff screens never show what a visitor typed.
  const list = (await staff('/orders')).body;
  const row = list.find((o) => o.ref === first.body.ref);
  assert.equal(row.customer_name, 'W. P.');
  assert.doesNotMatch(JSON.stringify(list), /Wanjiru|Private|Secret|700000555/);
  assert.equal((await staff(`/orders/${row.id}/dispatch`, { carrier: 'anything I like' })).status, 400);
  assert.equal((await staff(`/orders/${row.id}/dispatch`, { carrier: 'Courier', parcelNo: 'call 0700!' })).status, 400);
  assert.equal((await staff(`/orders/${row.id}/dispatch`, { carrier: 'Courier', parcelNo: '220418' })).status, 200);
});

test('the pay-again button is offered once a prompt is 60 seconds old', async () => {
  const o = order();
  prompt(o, 'G1');
  assert.equal((await call(`/orders/${o.ref}`)).body.canPay, false);
  db.run("UPDATE payments SET created_at = ? WHERE checkout_request_id = 'G1'", ago(61_000));
  assert.equal((await call(`/orders/${o.ref}`)).body.canPay, true);
});

test('an order the branch cannot fill is refused, naming the branches that can', async () => {
  setQty(0);
  const r = await call('/orders', { body: { requestId: requestId(), name: 'Test', phone: '0700000555', items: [{ partId, qty: 1 }], fulfilment: { type: 'PICKUP', branchId } } });
  assert.equal(r.status, 409);
  assert.ok(r.body.error.details.alternatives.length);
  setQty(5);
});

test('branch staff are kept to their branch, and lose access as soon as they are removed', async () => {
  const moi = branch('MOI');
  const o = order({ fulfilment: { type: 'PICKUP', branchId: moi } });
  prompt(o, 'H1');
  await pay('H1', o);
  for (const [path, body] of [['ready', {}], ['dispatch', { carrier: 'Courier' }], ['complete', {}], ['resolve', { action: 'CANCEL' }]]) {
    assert.equal((await staff(`/orders/${o.id}/${path}`, body, counter)).status, 403, path);
  }
  assert.equal((await staff('/stock/adjust', { partId, branchId: moi, delta: 1, reason: 'RESTOCK' }, counter)).status, 403);
  assert.ok(!(await staff(`/orders?branchId=${moi}`, undefined, counter)).body.some((x) => x.id === o.id));
  assert.ok((await staff('/orders')).body.some((x) => x.id === o.id));
  assert.equal((await staff('/orders?branchId=abc')).status, 400);
  db.run("UPDATE staff SET active = 0 WHERE username = 'luthuli'");
  assert.equal((await staff('/orders', undefined, counter)).status, 401);
  db.run("UPDATE staff SET active = 1 WHERE username = 'luthuli'");
  assert.equal((await call('/admin/orders')).status, 401);
  assert.equal((await call('/admin/login', { body: { username: 'office', password: 'wrong' } })).status, 401);
});

test('an old paid order is still listed first', async () => {
  const o = order();
  db.run("UPDATE orders SET status = 'PAID', created_at = ?1, paid_at = ?1 WHERE id = ?2", ago(20 * 86_400_000), o.id);
  assert.equal((await staff('/orders')).body[0].id, o.id);
});

test('if the audit row cannot be written, the stock change is undone too', async () => {
  setQty(5);
  db.all('ALTER TABLE audit_log RENAME TO audit_log_off');
  const log = console.error; console.error = () => {};
  try { assert.equal((await staff('/stock/adjust', { partId, branchId, delta: 3, reason: 'RESTOCK' })).status, 500); } finally { console.error = log; db.all('ALTER TABLE audit_log_off RENAME TO audit_log'); }
  assert.equal(qty(), 5);
});

test('too many tries from one visitor get the normal error shape; others are not affected', async () => {
  let r;
  for (let i = 0; i < 31; i++) r = await call('/orders/BR-NOPE/pay', { body: {}, ip: 'busy' });
  assert.equal(r.status, 429);
  assert.equal(r.body.error.code, 'TOO_MANY_REQUESTS');
  assert.equal((await call('/orders/BR-NOPE/pay', { body: {}, ip: 'someone else' })).status, 404);
});

test('one IPv6 customer is one visitor, however the address is written', () => {
  const who = (ip) => visitor({ req: { header: () => ip } });
  assert.equal(who('2a01:4f8:0:1::5'), who('2a01:4f8::1:aaaa:bbbb:cccc:dddd'));
  assert.equal(who('2A01:04F8:0000:0001:1:2:3:4'), who('2a01:4f8:0:1::5'));
  assert.notEqual(who('2a01:4f8:0:1::5'), who('2a01:4f8:0:2::5'));
  assert.equal(who('41.90.1.2'), '41.90.1.2');
});

test('a result that arrives before we know its checkout id still settles the order', async () => {
  setQty(5);
  const o = order();
  const id = prompt(o, null);
  await handleCallback(result('early', { receipt: 'R-early', amount: o.total }), id);
  assert.equal(status(o), 'PAID');
  const other = order();
  prompt(other, 'known');
  await handleCallback(result('stranger', { receipt: 'R-x', amount: other.total }), db.get("SELECT id FROM payments WHERE checkout_request_id = 'known'").id);
  assert.equal(status(other), 'PENDING_PAYMENT', 'a payment with another checkout id is left alone');
});

test('a result without the secret token is refused', async () => {
  assert.equal((await call('/mpesa/callback', { body: result('A1', { amount: 1 }) })).status, 403);
  assert.equal((await call('/mpesa/callback?token=', { body: result('A1', { amount: 1 }) })).status, 403);
});
