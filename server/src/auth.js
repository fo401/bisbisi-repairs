import { sign, verify } from 'hono/jwt';
import { db } from './db.js';
import { HttpError } from './lib/util.js';

// Made when the database is filled, so there is no secret to set up or leak.
const secret = () => db.get("SELECT value FROM meta WHERE key = 'session_secret'").value;

export const signStaffToken = (staff) => sign({ sub: String(staff.id), exp: Math.floor(Date.now() / 1000) + 12 * 3600 }, secret(), 'HS256');

/**
 * Require a valid staff token. Customers never get one, so every /api/admin route is closed to them.
 * Role and branch come from the database each time, so removing or moving staff takes effect at once.
 */
export async function requireStaff(c, next) {
  const token = c.req.header('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new HttpError(401, 'UNAUTHENTICATED', 'Staff login required');
  const claims = await verify(token, secret(), 'HS256').catch(() => null);
  const staff = claims && db.get('SELECT id, role, branch_id AS branchId FROM staff WHERE id = ? AND active = 1', Number(claims.sub));
  if (!staff) throw new HttpError(401, 'UNAUTHENTICATED', 'Session expired, sign in again');
  c.set('staff', staff);
  await next();
}

/** The branch this request may see: branch staff always get their own. Null means all branches. */
export function scopedBranch(c) {
  const staff = c.get('staff');
  if (staff.role !== 'ADMIN') return staff.branchId;
  const asked = c.req.query('branchId');
  if (!asked) return null;
  const id = Number(asked);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'VALIDATION', 'Unknown branch');
  return id;
}
