import { ago, db } from '../db.js';
import { HttpError, logger } from '../lib/util.js';
import * as mpesa from './mpesa.js';
import { settleOrder } from './orders.js';
import { settleRepair } from './repairs.js';
import { sendSms } from './sms.js';

const RESEND_AFTER_MS = 60_000; // how long one prompt blocks the next

// Orders and repairs are paid the same way. This is all that differs.
const KINDS = {
  orders: { key: 'order_id', payable: ['PENDING_PAYMENT', 'PAYMENT_FAILED'], settle: settleOrder },
  repairs: { key: 'repair_id', payable: ['REPAIRED'], settle: settleRepair },
};

/** Send a payment prompt. Guards against double prompts and paying twice. */
export async function startPayment(kind, ref) {
  const { key, payable } = KINDS[kind];
  const row = db.get(`SELECT * FROM ${kind} WHERE ref = ?`, ref);
  if (!row) throw new HttpError(404, 'NOT_FOUND', kind === 'orders' ? 'Order not found' : 'Repair not found');
  if (!payable.includes(row.status) || row.attention_reason) throw new HttpError(409, 'NOT_PAYABLE', 'There is nothing to pay right now');
  if (db.get(`SELECT 1 FROM payments WHERE ${key} = ? AND status = 'INITIATED' AND created_at > ?`, row.id, ago(RESEND_AFTER_MS))) {
    throw new HttpError(429, 'PAYMENT_IN_PROGRESS', 'A payment prompt was just sent. Check your phone.');
  }
  // Recorded before the request goes out, so a second tap meanwhile finds it and stops.
  const id = db.insert('payments', { [key]: row.id, amount_kes: row.total_kes, phone: row.phone });
  try {
    const sent = await mpesa.stkPush({ phone: row.phone, amount: row.total_kes, accountRef: ref, description: 'Bisbisi', paymentId: id });
    db.run('UPDATE payments SET merchant_request_id = ?, checkout_request_id = ? WHERE id = ?', sent.merchantRequestId, sent.checkoutRequestId, id);
  } catch (err) {
    db.run("UPDATE payments SET status = 'FAILED', result_desc = ? WHERE id = ? AND status = 'INITIATED'", String(err.message).slice(0, 200), id);
    logger.error({ err }, 'payment prompt failed');
    throw new HttpError(502, 'MPESA_UNAVAILABLE', 'M-Pesa did not accept the request. Try again in a moment.');
  }
  // Checked again: the first prompt's result may have arrived while this one was being sent.
  if (kind === 'orders') db.run("UPDATE orders SET status = 'PENDING_PAYMENT' WHERE id = ? AND status = 'PAYMENT_FAILED'", row.id);
}

/**
 * Apply an M-Pesa result (real or simulated). The same result can arrive twice, late or never, so only a payment
 * that is still INITIATED settles anything. A success that arrives after we gave up is kept and flagged for staff.
 * A result can also beat the reply that tells us its checkout id; `paymentId` (from the callback address) finds it then.
 */
export async function handleCallback(body, paymentId = 0) {
  const cb = mpesa.parseCallback(body);
  if (!cb) { logger.warn({}, 'unrecognised M-Pesa callback'); return; }

  const sms = db.transaction(() => {
    const payment = db.get('SELECT * FROM payments WHERE checkout_request_id = ?1 OR (id = ?2 AND checkout_request_id IS NULL)', cb.checkoutRequestId, paymentId);
    if (!payment) { logger.warn({ id: cb.checkoutRequestId }, 'callback for unknown payment'); return null; }
    if (payment.status === 'SUCCESS') {
      // Settled earlier by a status check, which has no receipt number. This is the real result.
      if (cb.resultCode === 0 && cb.receipt && !payment.mpesa_receipt) {
        db.run('UPDATE payments SET mpesa_receipt = ?, raw_callback = ? WHERE id = ?', cb.receipt, JSON.stringify(body), payment.id);
      }
      return null;
    }
    const ok = cb.resultCode === 0;
    if (!ok && payment.status !== 'INITIATED') return null;

    const status = ok ? 'SUCCESS' : { 1032: 'CANCELLED', 1037: 'TIMEOUT' }[cb.resultCode] || 'FAILED';
    db.run('UPDATE payments SET status = ?, result_code = ?, result_desc = ?, mpesa_receipt = ?, raw_callback = ? WHERE id = ?',
      status, cb.resultCode, cb.resultDesc, ok ? cb.receipt : null, JSON.stringify(body), payment.id);

    const result = { ok, receipt: cb.receipt, amount: cb.amount ?? payment.amount_kes, late: payment.status !== 'INITIATED' && payment.status.toLowerCase(), paymentId: payment.id };
    return payment.order_id ? settleOrder(payment.order_id, result) : settleRepair(payment.repair_id, result);
  });
  // After the transaction: a slow SMS gateway must not hold up the shop.
  if (sms) await sendSms(sms);
}

/** If a result is late or lost, ask M-Pesa for it. Called while the customer waits on the page. */
export async function reconcileIfStale(kind, id) {
  const p = db.get(`SELECT * FROM payments WHERE ${KINDS[kind].key} = ? AND status = 'INITIATED' AND created_at < ?
    AND checkout_request_id IS NOT NULL ORDER BY id DESC LIMIT 1`, id, ago(25_000));
  const r = p && await mpesa.stkQuery(p.checkout_request_id).catch(() => null);
  if (!r || Number.isNaN(r.resultCode)) return;
  await handleCallback({ Body: { stkCallback: {
    MerchantRequestID: p.merchant_request_id, CheckoutRequestID: p.checkout_request_id, ResultCode: r.resultCode, ResultDesc: r.resultDesc,
    ...(r.resultCode === 0 && { CallbackMetadata: { Item: [{ Name: 'Amount', Value: p.amount_kes }] } }),
  } } });
}

/** What the customer may see about the last payment, and whether they can ask for another prompt. */
export function paymentView(kind, row) {
  const { key, payable } = KINDS[kind];
  const last = db.get(`SELECT * FROM payments WHERE ${key} = ? ORDER BY id DESC LIMIT 1`, row.id);
  const waiting = last?.status === 'INITIATED';
  return {
    canPay: payable.includes(row.status) && (!waiting || last.created_at < ago(RESEND_AFTER_MS)),
    waiting: payable.includes(row.status) && waiting,
    payment: last ? { status: last.status, receipt: last.mpesa_receipt, message: mpesa.RESULT_MESSAGES[last.result_code] || null } : null,
  };
}
