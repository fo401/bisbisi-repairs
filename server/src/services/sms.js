import { config } from '../config.js';
import { db } from '../db.js';
import { logger, kes } from '../lib/util.js';

const AT_URL = `https://api.${config.AT_USERNAME === 'sandbox' ? 'sandbox.' : ''}africastalking.com/version1/messaging`;

async function sendViaAfricasTalking(phone, message) {
  const res = await fetch(AT_URL, {
    method: 'POST',
    headers: { apiKey: config.AT_API_KEY, Accept: 'application/json' },
    body: new URLSearchParams({
      username: config.AT_USERNAME, to: `+${phone}`, message, bulkSMSMode: '1',
      ...(config.AT_SENDER_ID && { from: config.AT_SENDER_ID }),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Africa's Talking replied ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).SMSMessageData?.Recipients?.[0];
}

/** Send one SMS and record it. Never throws: a failed SMS must not undo a paid order. */
export async function sendSms({ phone, message, orderId, repairId }) {
  let status = 'MOCK_SENT';
  let providerId = null;
  if (config.SMS_MODE === 'sandbox') {
    try {
      const r = await sendViaAfricasTalking(phone, message);
      status = r?.status || 'UNKNOWN';
      providerId = r?.messageId || null;
    } catch (err) {
      status = 'ERROR';
      logger.error({ err }, 'SMS send failed');
    }
  }
  try {
    db.insert('sms_log', { order_id: orderId, repair_id: repairId, phone, message, status, provider_message_id: providerId });
  } catch (err) { logger.error({ err }, 'SMS log failed'); }
}

// Kept under 160 characters where possible: one SMS segment costs less.
export const templates = {
  paid: (o, branch) => o.fulfilment === 'PICKUP'
    ? `Bisbisi Repairs: Payment of ${kes(o.total_kes)} received for order ${o.ref}. We'll SMS you when it's ready at ${branch}.`
    : `Bisbisi Repairs: Payment of ${kes(o.total_kes)} received for order ${o.ref}. We'll SMS you when it's on the way to ${o.town}.`,
  attention: (ref, amount) => `Bisbisi Repairs: Payment of ${kes(amount)} received for ${ref}. We'll call you shortly.`,
  ready: (o, branch) => `Bisbisi Repairs: Order ${o.ref} is ready at ${branch}. Show this SMS at the counter.`,
  dispatched: (o) => `Bisbisi Repairs: Order ${o.ref} sent by ${o.carrier.toLowerCase()}${o.parcel_no ? `, parcel ${o.parcel_no}` : ''}. Collect it in ${o.town}.`,
  booked: (r, branch) => `Bisbisi Repairs: Repair ${r.ref} booked. Bring the laptop and its charger to ${branch}.`,
  quoted: (r) => `Bisbisi Repairs: Repair ${r.ref} will cost ${kes(r.total_kes)}. Open your repair page to approve it. We start only when you do.`,
  repaired: (r) => `Bisbisi Repairs: Your laptop is fixed. Pay ${kes(r.total_kes)} for repair ${r.ref} on your repair page, then collect it.`,
  repairPaid: (r, branch) => `Bisbisi Repairs: Payment of ${kes(r.total_kes)} received for repair ${r.ref}. Collect your laptop at ${branch}.`,
};
