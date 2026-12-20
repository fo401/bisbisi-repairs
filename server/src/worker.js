import { DurableObject } from 'cloudflare:workers';
import { app } from './app.js';
import { openDatabase } from './db.js';
import { logger } from './lib/util.js';
import { nextReset, seed, seedIfNeeded } from './services/demo.js';

/** The shop: one object, one copy of the data, one thread. Two customers can never be halfway through the same sale. */
export class Shop extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      openDatabase({
        exec: (sql, params) => ctx.storage.sql.exec(sql, ...params).toArray(),
        transaction: (fn) => ctx.storage.transactionSync(fn),
      });
      seedIfNeeded();
      if ((await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(nextReset());
    });
  }

  fetch(request) { return app.fetch(request); }

  async alarm() {
    let next = Date.now() + 600_000; // if the reset fails, try again in ten minutes
    try { seed(); next = nextReset(); } catch (err) { logger.error({ err }, 'nightly reset failed'); }
    await this.ctx.storage.setAlarm(next);
  }
}

const PAGE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-cache',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return env.SHOP.get(env.SHOP.idFromName('main'), { locationHint: 'afr' }).fetch(request);
    }
    if (/\.\w+$/.test(url.pathname)) return env.ASSETS.fetch(request); // a file, such as /og.jpg
    // Every other address is a page of the app. Link previews need the full address of the image.
    const page = await env.ASSETS.fetch(new URL('/', url));
    return new Response((await page.text()).replaceAll('__PUBLIC_URL__', url.origin), { headers: PAGE_HEADERS });
  },
};
