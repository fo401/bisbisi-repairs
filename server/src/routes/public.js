import { Hono } from 'hono';
import { z } from 'zod';
import { config } from '../config.js';
import { db } from '../db.js';
import { dailyChanges, dailyCreates, HttpError, limiter, normalizeKePhone } from '../lib/util.js';
import { searchParts } from '../search/index.js';
import { answerPrompt } from '../services/demo.js';
import { createOrder, getOrderPublic } from '../services/orders.js';
import { startPayment } from '../services/payments.js';
import { answerQuote, bookRepair, FAULTS, getRepairPublic, laptops } from '../services/repairs.js';

const r = new Hono();
/** Validate a JSON body. A missing or broken body fails validation like any other wrong input. */
export const body = async (c, schema) => schema.parse(await c.req.json().catch(() => ({})));

function partsWithStock(ids) {
  const list = JSON.stringify(ids);
  const stock = Map.groupBy(db.all(`SELECT s.part_id, s.qty, b.id AS branchId, b.name AS branch FROM stock s JOIN branches b ON b.id = s.branch_id
    WHERE s.part_id IN (SELECT value FROM json_each(?)) ORDER BY b.id`, list), (s) => s.part_id);
  const fits = Map.groupBy(db.all('SELECT part_id, brand, model, model_code AS code FROM part_models WHERE part_id IN (SELECT value FROM json_each(?)) ORDER BY id', list), (m) => m.part_id);
  return db.all(`SELECT p.*, c.slug, c.name AS category FROM json_each(?) j JOIN parts p ON p.id = j.value
    JOIN categories c ON c.id = p.category_id ORDER BY j.key`, list).map((p) => {
    const at = (stock.get(p.id) || []).map(({ branchId, branch, qty }) => ({ branchId, branch, qty }));
    return {
      id: p.id, sku: p.sku, name: p.name, device: p.device, price: p.price_kes, grade: p.grade, category: { slug: p.slug, name: p.category },
      stock: at, totalStock: at.reduce((sum, s) => sum + s.qty, 0),
      fits: (fits.get(p.id) || []).map(({ brand, model, code }) => ({ brand, model, code })),
    };
  });
}

r.get('/search', (c) => {
  const q = (c.req.query('q') || '').slice(0, 80);
  const { query, total, results } = searchParts(q, { limit: 24 });
  const matched = new Map(results.map((x) => [x.id, x.matchedModel]));
  return c.json({
    q, corrections: query.corrections, total,
    results: partsWithStock(results.map((x) => x.id)).map((p) => ({ ...p, matchedModel: matched.get(p.id) })),
  });
});

r.get('/parts/:id', (c) => {
  const [p] = partsWithStock([Number(c.req.param('id')) || 0]);
  if (!p) throw new HttpError(404, 'NOT_FOUND', 'Part not found');
  return c.json(p);
});

r.get('/branches', (c) => c.json(db.all(`SELECT b.id, b.name, b.town, b.county, b.hours, SUM(s.qty > 0) AS partsInStock
  FROM branches b JOIN stock s ON s.branch_id = b.id GROUP BY b.id ORDER BY b.id`)));

r.get('/delivery-zones', (c) => c.json(db.all('SELECT county, fee_kes AS fee, eta_hours AS etaHours FROM delivery_zones ORDER BY fee_kes, county')));

r.get('/repair-options', (c) => c.json({ laptops: laptops(), faults: Object.entries(FAULTS).map(([code, name]) => ({ code, name })) }));

const phone = z.string('Enter a phone number').transform((v, ctx) => {
  const p = normalizeKePhone(v);
  if (!p) { ctx.addIssue({ code: 'custom', message: 'Enter a Kenyan mobile number, like 0700 000 000' }); return z.NEVER; }
  return p;
});
const customer = {
  requestId: z.string().regex(/^[0-9a-f]{32}$/),
  name: z.string('Enter your name').trim().min(2, 'Enter your name').max(80, 'Name is too long'),
  phone,
};
const branchId = z.number('Choose a branch').int().positive('Choose a branch');

const orderSchema = z.object({
  ...customer,
  items: z.array(z.object({ partId: z.number().int().positive(), qty: z.number().int().min(1).max(50, 'You can order up to 50 of one part') }))
    .min(1, 'Your cart is empty').max(30, 'You can order up to 30 different parts'),
  fulfilment: z.discriminatedUnion('type', [
    z.object({ type: z.literal('PICKUP'), branchId }),
    z.object({ type: z.literal('DELIVERY'), county: z.string().min(2, 'Choose a county'), town: z.string().trim().min(2, 'Enter your town or stage').max(80, 'Town name is too long') }),
  ]),
});
const repairSchema = z.object({
  ...customer, branchId,
  laptop: z.string().max(80).nullable(),
  fault: z.enum(Object.keys(FAULTS), 'Choose what is wrong'),
});

// Shared by everyone on one Wi-Fi or mobile-carrier address, so not too tight.
const writeLimiter = limiter(60_000, 30);

r.post('/orders', writeLimiter, dailyCreates, async (c) => {
  const order = createOrder(await body(c, orderSchema));
  await startPayment('orders', order.ref).catch((err) => {
    // Resent request: the prompt is already out, or already paid. The order page shows which.
    if (!order.resent || !['PAYMENT_IN_PROGRESS', 'NOT_PAYABLE'].includes(err.code)) throw err;
  });
  return c.json({ ref: order.ref, total: order.total }, 201);
});

r.post('/repairs', writeLimiter, dailyCreates, async (c) => c.json(await bookRepair(await body(c, repairSchema)), 201));

r.post('/repairs/:ref/answer', writeLimiter, dailyChanges, async (c) => {
  const { approve } = await body(c, z.object({ approve: z.boolean() }));
  answerQuote(c.req.param('ref'), approve);
  return c.json(await getRepairPublic(c.req.param('ref')));
});

for (const [kind, view] of [['orders', getOrderPublic], ['repairs', getRepairPublic]]) {
  r.get(`/${kind}/:ref`, async (c) => c.json(await view(c.req.param('ref'))));
  r.post(`/${kind}/:ref/pay`, writeLimiter, dailyChanges, async (c) => {
    await startPayment(kind, c.req.param('ref'));
    return c.json(await view(c.req.param('ref')));
  });
  // Demo only: the visitor answers the payment prompt on screen instead of on a phone.
  r.post(`/${kind}/:ref/prompt`, writeLimiter, dailyChanges, async (c) => {
    if (!config.simulated) throw new HttpError(404, 'NOT_FOUND', 'Route not found');
    const { answer } = await body(c, z.object({ answer: z.enum(['APPROVE', 'CANCEL', 'LOW_BALANCE']) }));
    await answerPrompt(kind, c.req.param('ref'), answer);
    return c.json(await view(c.req.param('ref')));
  });
}

export default r;
