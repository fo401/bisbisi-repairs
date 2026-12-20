import crypto from 'node:crypto';
import { Hono } from 'hono';
import { config } from '../config.js';
import { logger } from '../lib/util.js';
import { handleCallback } from '../services/payments.js';

const r = new Hono();

function tokenOk(given = '') {
  const a = Buffer.from(given);
  const b = Buffer.from(config.MPESA_CALLBACK_TOKEN);
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Safaricom posts payment results here. Failures are logged and still answered with the reply it expects,
// so it does not retry forever; a lost result is picked up by reconcileIfStale.
r.post('/callback', async (c) => {
  if (!tokenOk(c.req.query('token'))) {
    logger.warn({}, 'M-Pesa callback with bad token');
    return c.json({ ResultCode: 1, ResultDesc: 'Rejected' }, 403);
  }
  await handleCallback(await c.req.json().catch(() => null), Number(c.req.query('payment')) || 0).catch((err) => logger.error({ err }, 'M-Pesa callback failed'));
  return c.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});

export default r;
