import { db } from '../db.js';
import { HttpError } from '../lib/util.js';

/**
 * Change stock at one branch and write its stock_movements row. Call inside a transaction.
 * Throws if the change would take stock below zero. Returns the new quantity.
 */
export function moveStock({ partId, branchId, delta, reason, orderId, repairId, staffId, at }) {
  const current = db.get('SELECT qty FROM stock WHERE part_id = ? AND branch_id = ?', partId, branchId)?.qty ?? 0;
  const next = current + delta;
  if (next < 0) throw new HttpError(409, 'OUT_OF_STOCK', `Only ${current} in stock`);
  db.run('INSERT INTO stock (part_id, branch_id, qty) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET qty = excluded.qty', partId, branchId, next);
  db.insert('stock_movements', {
    part_id: partId, branch_id: branchId, delta, qty_after: next, reason,
    order_id: orderId, repair_id: repairId, staff_id: staffId, ...(at && { created_at: at }),
  });
  return next;
}
