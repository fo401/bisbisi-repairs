// The real app on an in-memory SQLite, the same database engine Cloudflare uses. Nothing to install or start.
import { DatabaseSync } from 'node:sqlite';
import { app } from '../src/app.js';
import { openDatabase } from '../src/db.js';
import { seed } from '../src/services/demo.js';

export function openShop() {
  const sqlite = new DatabaseSync(':memory:');
  openDatabase({
    exec(sql, params) {
      if (!params.length && !/^\s*SELECT/i.test(sql)) { sqlite.exec(sql); return []; }
      return sqlite.prepare(sql).all(...params);
    },
    transaction(fn) {
      sqlite.exec('BEGIN');
      try { const result = fn(); sqlite.exec('COMMIT'); return result; } catch (err) { sqlite.exec('ROLLBACK'); throw err; }
    },
  });
  seed();
}

let visitor = 0;
/** Calls the API. Each call is a new visitor unless `ip` is given, so the limits only matter in the test about them. */
export async function call(path, { body, token, ip = `visitor-${visitor += 1}` } = {}) {
  const res = await app.request(`/api${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

export const signIn = async (username) => (await call('/admin/login', { body: { username, password: `${username}-demo` } })).body.token;
export const requestId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

/** The message Safaricom posts for a payment. */
export const result = (checkoutId, { receipt, amount, code = 0 }) => ({ Body: { stkCallback: {
  MerchantRequestID: 'm', CheckoutRequestID: checkoutId, ResultCode: code, ResultDesc: 'test',
  ...(code === 0 && { CallbackMetadata: { Item: [{ Name: 'Amount', Value: amount }, { Name: 'MpesaReceiptNumber', Value: receipt }] } }),
} } });
