import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { HttpError, logger } from './lib/util.js';
import publicRoutes from './routes/public.js';
import mpesaRoutes from './routes/mpesa.js';
import adminRoutes from './routes/admin.js';

export const app = new Hono().basePath('/api');

app.use(async (c, next) => { await next(); c.header('Cache-Control', 'no-store'); c.header('X-Content-Type-Options', 'nosniff'); });
app.use(bodyLimit({ maxSize: 100 * 1024, onError: () => { throw new HttpError(413, 'TOO_LARGE', 'Request is too large'); } }));
app.route('/mpesa', mpesaRoutes);
app.route('/admin', adminRoutes);
app.route('/', publicRoutes);

app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }, 404));

// One error shape for the client: { error: { code, message, details? } }
app.onError((err, c) => {
  if (err instanceof z.ZodError) {
    return c.json({ error: { code: 'VALIDATION', message: err.issues[0]?.message || 'Invalid input', details: z.flattenError(err).fieldErrors } }, 400);
  }
  if (err instanceof HttpError) return c.json({ error: { code: err.code, message: err.message, details: err.details } }, err.status);
  logger.error({ err, path: c.req.path }, 'unhandled error');
  return c.json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong' } }, 500);
});
