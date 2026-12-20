// Laptop repairs, and the sample data the demo starts from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../src/db.js';
import { nextReset, seed } from '../src/services/demo.js';
import { handleCallback } from '../src/services/payments.js';
import { call, openShop, requestId, result, signIn } from './helpers.js';

openShop();
let office = await signIn('office');
const counter = await signIn('luthuli');
const staff = (path, body, token = office) => call(`/admin${path}`, { body, token });
const branch = (code) => db.get('SELECT id FROM branches WHERE code = ?', code).id;
const part = (sku) => db.get('SELECT id FROM parts WHERE sku = ?', sku).id;
const qty = (sku) => db.get('SELECT qty FROM stock WHERE part_id = ? AND branch_id = ?', part(sku), branch('LUTHULI')).qty;

async function book(extra) {
  const r = await call('/repairs', { body: { requestId: requestId(), name: 'Wanjiru Private', phone: '0700 000 555', branchId: branch('LUTHULI'), laptop: 'HP EliteBook 840 G3', fault: 'KEYS', ...extra } });
  return { ...r, ref: r.body.ref, id: r.body.ref && db.get('SELECT id FROM repairs WHERE ref = ?', r.body.ref).id };
}
const view = async (ref) => (await call(`/repairs/${ref}`)).body;
const answer = (ref, approve) => call(`/repairs/${ref}/answer`, { body: { approve } });

test('a repair from booking to collection: price first, part taken when fitted, paid when fixed', async () => {
  const before = qty('LK-840G3');
  const { ref, id } = await book();
  assert.equal((await answer(ref, true)).status, 409, 'nothing to approve yet');
  assert.equal((await staff(`/repairs/${id}/finish`, {})).status, 409, 'no work before approval');

  assert.equal((await staff(`/repairs/${id}/quote`, { partId: part('LK-840G3'), labour: 800 })).status, 200);
  assert.equal((await view(ref)).total, 2900 + 800);
  db.run("UPDATE parts SET price_kes = 9999 WHERE sku = 'LK-840G3'");
  assert.equal((await answer(ref, true)).body.total, 3700, 'the approved price does not move');
  assert.equal(qty('LK-840G3'), before);
  assert.equal((await call(`/repairs/${ref}/pay`, { body: {} })).status, 409, 'no payment before the work is done');

  assert.equal((await staff(`/repairs/${id}/finish`, {}, counter)).status, 200);
  assert.equal((await staff(`/repairs/${id}/finish`, {}, counter)).status, 409, 'a double tap does nothing');
  assert.equal(qty('LK-840G3'), before - 1);

  assert.equal((await call(`/repairs/${ref}/pay`, { body: {} })).body.waiting, true);
  const refused = (await call(`/repairs/${ref}/prompt`, { body: { answer: 'CANCEL' } })).body;
  assert.deepEqual([refused.status, refused.canPay], ['REPAIRED', true]);
  await call(`/repairs/${ref}/pay`, { body: {} });
  assert.equal((await call(`/repairs/${ref}/prompt`, { body: { answer: 'APPROVE' } })).body.status, 'PAID');
  assert.equal((await staff(`/repairs/${id}/collect`, {})).status, 200);
  const done = await view(ref);
  assert.equal(done.status, 'COLLECTED');
  assert.equal(done.messages.length, 4);
});

test('a declined price ends the repair and touches no stock', async () => {
  const before = qty('LK-840G3');
  const { ref, id } = await book();
  await staff(`/repairs/${id}/quote`, { partId: part('LK-840G3'), labour: 800 });
  assert.equal((await answer(ref, false)).body.status, 'DECLINED');
  assert.equal((await staff(`/repairs/${id}/finish`, {})).status, 409);
  assert.equal(qty('LK-840G3'), before);
});

test('if the part is sold out, the repair is not marked finished', async () => {
  const { ref, id } = await book();
  await staff(`/repairs/${id}/quote`, { partId: part('LK-840G3'), labour: 800 });
  await answer(ref, true);
  db.run('UPDATE stock SET qty = 0 WHERE part_id = ?', part('LK-840G3'));
  assert.match((await staff(`/repairs/${id}/finish`, {})).body.error.message, /none of that part/);
  assert.equal((await view(ref)).status, 'APPROVED');
});

test('if the audit row cannot be written, the price is not sent either', async () => {
  const { ref, id } = await book();
  db.run('ALTER TABLE audit_log RENAME TO audit_gone');
  assert.equal((await staff(`/repairs/${id}/quote`, { partId: null, labour: 800 })).status, 500);
  db.run('ALTER TABLE audit_gone RENAME TO audit_log');
  assert.equal((await view(ref)).status, 'BOOKED');
});

test('a quote only takes a part that fits, and whole shillings', async () => {
  const { id } = await book({ laptop: null, fault: 'POWER' });
  assert.equal((await staff(`/repairs/${id}/quote`, { partId: part('LK-T480'), labour: 800 })).status, 400);
  assert.equal((await staff(`/repairs/${id}/quote`, { partId: null, labour: 99.5 })).status, 400);
  assert.equal((await staff(`/repairs/${id}/quote`, { partId: null, labour: 1200 })).status, 200);
});

test('a second payment for a repair is flagged, not lost', async () => {
  const r = db.get("SELECT * FROM repairs WHERE status = 'PAID'");
  db.insert('payments', { repair_id: r.id, checkout_request_id: 'twice', amount_kes: r.total_kes, phone: r.phone });
  await handleCallback(result('twice', { receipt: 'TWICE1', amount: r.total_kes }));
  const listed = (await staff('/repairs')).body.find((x) => x.id === r.id);
  assert.match(listed.attention_reason, /refund receipt TWICE1/);
  assert.equal((await staff(`/repairs/${r.id}/resolve`, {})).status, 200);
  assert.equal((await staff(`/repairs/${r.id}/resolve`, {})).status, 409);
});

test('only listed laptops and faults are accepted, and a resent booking is the same booking', async () => {
  assert.equal((await book({ laptop: 'my own words' })).status, 400);
  assert.equal((await book({ fault: 'my own words' })).status, 400);
  const id = requestId();
  assert.equal((await book({ requestId: id })).ref, (await book({ requestId: id })).ref);
});

test('staff see masked customers, and only repairs at their own branch', async () => {
  const other = await book({ branchId: branch('MOI') });
  const list = await staff('/repairs', undefined, counter);
  assert.ok(list.body.length && list.body.every((r) => r.branch_name === 'Luthuli Avenue'));
  assert.doesNotMatch(JSON.stringify((await staff('/repairs')).body), /Wanjiru|Private|700000555/);
  for (const path of ['quote', 'finish', 'collect', 'resolve']) {
    assert.equal((await staff(`/repairs/${other.id}/${path}`, { partId: null, labour: 500 }, counter)).status, 403, path);
  }
});

test('the nightly reset brings back the sample shop, with stock that adds up and Nairobi times', async () => {
  const snapshot = () => JSON.stringify([
    db.all('SELECT part_id, branch_id, qty FROM stock'), db.all('SELECT ref, status, total_kes FROM orders'), db.all('SELECT ref, status, total_kes FROM repairs')]);
  seed();
  const clean = snapshot();
  await book();
  assert.notEqual(snapshot(), clean);
  seed();
  assert.equal(snapshot(), clean);
  assert.equal((await staff('/orders')).status, 401, 'old sessions end with the reset');
  office = await signIn('office');
  assert.equal(db.all(`SELECT 1 FROM stock s WHERE qty <> (SELECT SUM(delta) FROM stock_movements m WHERE m.part_id = s.part_id AND m.branch_id = s.branch_id)`).length, 0);
  const at = new Date(db.get("SELECT created_at FROM orders WHERE customer_name = 'James Barasa'").created_at);
  assert.equal(at.toLocaleTimeString('en-GB', { timeZone: 'Africa/Nairobi', hour: '2-digit', minute: '2-digit' }), '15:26');
  const reset = new Date(nextReset());
  assert.equal(reset.toLocaleTimeString('en-GB', { timeZone: 'Africa/Nairobi', hour: '2-digit', minute: '2-digit' }), '03:00');
  assert.ok(reset > Date.now() && reset - Date.now() <= 86_400_000);
  const s = (await staff('/summary')).body;
  assert.deepEqual([s.to_prepare, s.needs_attention, s.repairs_waiting], [2, 1, 4]);
});
