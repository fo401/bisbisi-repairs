import crypto from 'node:crypto';

/** One JSON line per event, which Cloudflare's log view can filter. Never pass tokens or whole requests in. */
const log = (level) => (data, msg) => console[level](JSON.stringify({ level, msg, ...data, ...(data.err && { err: String(data.err.stack || data.err) }) }));
export const logger = { info: log('info'), warn: log('warn'), error: log('error') };

export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

/** Who is asking. Cloudflare sets the address header, so it can't be faked. One IPv6 customer holds a whole /64, so only that part counts. */
export function visitor(c) {
  const ip = c.req.header('cf-connecting-ip') || 'local';
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::').map((s) => s.split(':').filter(Boolean));
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  return groups.slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, '')).join(':');
}

/** At most `limit` requests per visitor in each window. Pass another `key` to count something else. */
export function limiter(windowMs, limit, key = visitor) {
  let counts = new Map();
  let resetAt = 0;
  return async (c, next) => {
    if (Date.now() >= resetAt) { counts = new Map(); resetAt = Date.now() + windowMs; }
    const who = key(c);
    counts.set(who, (counts.get(who) || 0) + 1);
    if (counts.get(who) > limit) throw new HttpError(429, 'TOO_MANY_REQUESTS', 'Too many tries. Wait a little and try again.');
    await next();
  };
}

// Cloudflare's free plan allows 100,000 row writes a day. These keep one busy visitor from using them all up.
const wholeShop = () => 'all';
export const dailyCreates = limiter(86_400_000, 800, wholeShop); // the biggest order writes about 70 rows
export const dailyChanges = limiter(86_400_000, 4000, wholeShop); // everything else writes about 8

/**
 * Normalise Kenyan mobile numbers to 2547XXXXXXXX / 2541XXXXXXXX (Daraja and Africa's Talking format).
 * Accepts 07.., 01.., 7.., 1.., +254.., 254.. with spaces or dashes. Returns null if invalid.
 */
export function normalizeKePhone(input) {
  const digits = String(input || '').replace(/\D/g, '');
  const local = digits.match(/^(?:254|0)?([17]\d{8})$/)?.[1];
  return local ? `254${local}` : null;
}

// Unambiguous alphabet: no 0/O, 1/I/L, so refs survive being read out over the phone.
const REF_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const makeRef = (prefix) => `${prefix}-${Array.from(crypto.randomBytes(6), (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('')}`;

/** Daraja timestamp: YYYYMMDDHHmmss in East Africa Time. */
export const darajaTimestamp = (date = new Date()) =>
  new Date(date.getTime() + 3 * 3_600_000).toISOString().replace(/[-:T]/g, '').slice(0, 14);

export const kes = (n) => `KSh ${Number(n).toLocaleString('en-KE')}`;

const SCRYPT = { N: 4096, r: 8, p: 1 };
export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${crypto.scryptSync(password, salt, 32, SCRYPT).toString('hex')}`;
}
export function passwordMatches(password, stored) {
  return crypto.timingSafeEqual(Buffer.from(hashPassword(password, stored.split(':')[0])), Buffer.from(stored));
}
