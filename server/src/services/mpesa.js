// M-Pesa Express (STK push) via Safaricom Daraja.
// Docs: https://developer.safaricom.co.ke (Lipa Na M-Pesa Online / M-Pesa Express)
import crypto from 'node:crypto';
import { config } from '../config.js';
import { darajaTimestamp } from '../lib/util.js';

const BASE = 'https://sandbox.safaricom.co.ke';
let cachedToken = null; // { value, expiresAt }

async function accessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const basic = Buffer.from(`${config.MPESA_CONSUMER_KEY}:${config.MPESA_CONSUMER_SECRET}`).toString('base64');
  const res = await fetch(`${BASE}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${basic}` },
  });
  if (!res.ok) throw new Error(`Daraja OAuth failed: ${res.status}`);
  const body = await res.json();
  cachedToken = { value: body.access_token, expiresAt: Date.now() + Number(body.expires_in) * 1000 };
  return cachedToken.value;
}

function password(timestamp) {
  return Buffer.from(`${config.MPESA_SHORTCODE}${config.MPESA_PASSKEY}${timestamp}`).toString('base64');
}

/**
 * Start an STK push. Returns { merchantRequestId, checkoutRequestId }.
 * In mock mode nothing is sent: the order page shows the prompt and services/demo.js answers it.
 */
export async function stkPush({ phone, amount, accountRef, description, paymentId }) {
  if (config.MPESA_MODE === 'mock') {
    return { merchantRequestId: `mock_${crypto.randomUUID().slice(0, 8)}`, checkoutRequestId: `ws_CO_mock_${crypto.randomUUID()}` };
  }

  const timestamp = darajaTimestamp();
  const token = await accessToken();
  const callbackUrl = `${config.MPESA_CALLBACK_URL}?token=${encodeURIComponent(config.MPESA_CALLBACK_TOKEN)}&payment=${paymentId}`;
  const res = await fetch(`${BASE}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      BusinessShortCode: config.MPESA_SHORTCODE,
      Password: password(timestamp),
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: Math.round(amount),
      PartyA: phone,
      PartyB: config.MPESA_SHORTCODE,
      PhoneNumber: phone,
      CallBackURL: callbackUrl,
      AccountReference: accountRef.slice(0, 12),
      TransactionDesc: description.slice(0, 13),
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ResponseCode !== '0') {
    throw new Error(`Daraja replied ${res.status}: ${body.errorMessage || body.ResponseDescription || 'no reason given'}`);
  }
  return { merchantRequestId: body.MerchantRequestID, checkoutRequestId: body.CheckoutRequestID };
}

/**
 * Ask Daraja for the result of an STK push. Used when a callback never arrives
 * (callbacks are best-effort; never rely on them alone).
 */
export async function stkQuery(checkoutRequestId) {
  if (config.MPESA_MODE === 'mock') return null;
  const timestamp = darajaTimestamp();
  const token = await accessToken();
  const res = await fetch(`${BASE}/mpesa/stkpushquery/v1/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      BusinessShortCode: config.MPESA_SHORTCODE,
      Password: password(timestamp),
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return null; // still processing, or rate limited
  return { resultCode: Number(body.ResultCode), resultDesc: body.ResultDesc };
}

/** Flatten a Daraja callback into the fields we store. */
export function parseCallback(body) {
  const cb = body?.Body?.stkCallback;
  if (!cb?.CheckoutRequestID) return null;
  const items = Object.fromEntries((cb.CallbackMetadata?.Item || []).map((i) => [i.Name, i.Value]));
  return {
    merchantRequestId: cb.MerchantRequestID,
    checkoutRequestId: cb.CheckoutRequestID,
    resultCode: Number(cb.ResultCode),
    resultDesc: cb.ResultDesc,
    amount: items.Amount != null ? Number(items.Amount) : null,
    receipt: items.MpesaReceiptNumber || null,
    phone: items.PhoneNumber != null ? String(items.PhoneNumber) : null,
  };
}

// Daraja result codes worth naming for customers.
export const RESULT_MESSAGES = {
  0: 'Payment received',
  1: 'Insufficient M-Pesa balance',
  1032: 'Payment cancelled on the phone',
  1037: 'No response from the phone (it may be off or out of network)',
  2001: 'Wrong M-Pesa PIN entered',
};
