import { config } from '../config.js';
import { db, now } from '../db.js';
import { HttpError, makeRef } from '../lib/util.js';
import { paymentView, reconcileIfStale } from './payments.js';
import { sendSms, templates } from './sms.js';
import { moveStock } from './stock.js';

/** A fixed list, not free text: the demo's staff logins are public, so nobody's words reach another visitor. */
export const FAULTS = {
  SCREEN: 'Cracked or dark screen',
  POWER: "Won't turn on",
  BATTERY: 'Battery runs down fast',
  CHARGING: 'Not charging',
  KEYS: 'Keys not working',
  HEAT: 'Hot, slow or noisy',
  LIQUID: 'Liquid spilled on it',
};

const load = (column, value) => {
  const r = db.get(`SELECT r.*, b.name AS branch_name, b.town AS branch_town, b.hours AS branch_hours, p.name AS part_name
    FROM repairs r JOIN branches b ON b.id = r.branch_id LEFT JOIN parts p ON p.id = r.part_id WHERE r.${column} = ?`, value);
  if (!r) throw new HttpError(404, 'NOT_FOUND', 'Repair not found');
  return r;
};
export const loadRepair = (id) => load('id', id);

/** Move a repair one step. The status is checked in the update, so a double tap changes it (and texts the customer) once. */
function step(id, from, to, fields = {}) {
  const set = Object.entries({ status: to, ...fields });
  const changed = db.run(`UPDATE repairs SET ${set.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ? AND status = ?`, ...set.map(([, v]) => v), id, from);
  if (!changed) throw new HttpError(409, 'BAD_STATE', 'This repair was already updated');
}

/** Laptops we stock parts for, as "HP EliteBook 840 G3". */
export const laptops = () => db.all(`SELECT DISTINCT m.brand, m.brand || ' ' || m.model AS name
  FROM part_models m JOIN parts p ON p.id = m.part_id WHERE p.device = 'LAPTOP' AND p.active = 1 ORDER BY name`);

export const partsForLaptop = (laptop, branchId) => db.all(`SELECT p.id, p.name, p.price_kes AS price, COALESCE(s.qty, 0) AS qty
  FROM parts p JOIN part_models m ON m.part_id = p.id LEFT JOIN stock s ON s.part_id = p.id AND s.branch_id = ?
  WHERE p.device = 'LAPTOP' AND p.active = 1 AND m.brand || ' ' || m.model = ? ORDER BY p.id`, branchId, laptop);

export async function bookRepair(input) {
  const existing = db.get('SELECT ref FROM repairs WHERE request_id = ?', input.requestId);
  if (existing) return existing;
  const branch = db.get('SELECT id, name FROM branches WHERE id = ?', input.branchId);
  if (!branch) throw new HttpError(400, 'UNKNOWN_BRANCH', 'Branch not found');
  if (input.laptop && !laptops().some((l) => l.name === input.laptop)) throw new HttpError(400, 'UNKNOWN_LAPTOP', 'Choose a laptop from the list');
  const repair = { ref: makeRef('RP'), customer_name: input.name, phone: input.phone, branch_id: branch.id, laptop: input.laptop, fault: input.fault, request_id: input.requestId };
  const id = db.insert('repairs', repair);
  await sendSms({ phone: repair.phone, repairId: id, message: templates.booked(repair, branch.name) });
  return { ref: repair.ref };
}

/** Staff have looked at the laptop. The price is frozen here: a later catalogue change does not touch it. */
export async function quoteRepair(r, { partId, labour }, audit) {
  const part = partId && partsForLaptop(r.laptop, r.branch_id).find((p) => p.id === partId);
  if (partId && !part) throw new HttpError(400, 'WRONG_PART', 'That part does not fit this laptop');
  const price = part?.price || 0;
  db.transaction(() => {
    step(r.id, 'BOOKED', 'QUOTED', { part_id: partId, part_kes: price, labour_kes: labour, total_kes: price + labour, quoted_at: now() });
    audit();
  });
  await sendSms({ phone: r.phone, repairId: r.id, message: templates.quoted({ ...r, total_kes: price + labour }) });
}

export function answerQuote(ref, approve) {
  const r = load('ref', ref);
  step(r.id, 'QUOTED', approve ? 'APPROVED' : 'DECLINED', approve ? { approved_at: now() } : {});
}

/** The part leaves the shelf when it goes into the laptop. If the branch has none, nothing changes. */
export async function finishRepair(r, staffId, audit) {
  db.transaction(() => {
    step(r.id, 'APPROVED', 'REPAIRED', { repaired_at: now() });
    if (r.part_id && !db.get('SELECT 1 FROM stock WHERE part_id = ? AND branch_id = ? AND qty > 0', r.part_id, r.branch_id)) {
      throw new HttpError(409, 'OUT_OF_STOCK', 'This branch has none of that part left. Receive it under Low stock, then mark the laptop fixed.');
    }
    if (r.part_id) moveStock({ partId: r.part_id, branchId: r.branch_id, delta: -1, reason: 'REPAIR', repairId: r.id, staffId });
    audit();
  });
  await sendSms({ phone: r.phone, repairId: r.id, message: templates.repaired(r) });
}

export const collectRepair = (r) => step(r.id, 'PAID', 'COLLECTED', { collected_at: now() });

/** A payment result for a repair. Runs inside handleCallback's transaction. Returns the SMS to send, if any. */
export function settleRepair(id, { ok, receipt, amount, late }) {
  if (!ok) return null; // the repair stays REPAIRED, and the customer can ask for another prompt
  const r = loadRepair(id);
  const problem = r.paid_at ? `Paid twice: refund receipt ${receipt}`
    : amount !== r.total_kes ? `Paid ${amount}, expected ${r.total_kes}`
      : late ? `Payment arrived late, after it was marked ${late}: check receipt ${receipt}` : null;
  if (!problem) {
    step(id, 'REPAIRED', 'PAID', { paid_at: now() });
    return { phone: r.phone, repairId: id, message: templates.repairPaid(r, r.branch_name) };
  }
  db.run("UPDATE repairs SET attention_reason = CASE WHEN attention_reason IS NULL THEN ? ELSE attention_reason || '; ' || ? END WHERE id = ?", problem, problem, id);
  db.insert('audit_log', { action: 'PAYMENT_NEEDS_ATTENTION', entity: 'repair', entity_id: r.ref, detail: JSON.stringify({ problem, receipt }) });
  return { phone: r.phone, repairId: id, message: templates.attention(`repair ${r.ref}`, amount) };
}

/** Staff have checked an unusual payment. If it had not counted yet, it counts now. */
export function resolveRepair(r) {
  if (!r.attention_reason) throw new HttpError(409, 'BAD_STATE', 'This repair was already updated');
  if (r.status === 'REPAIRED') step(r.id, 'REPAIRED', 'PAID', { paid_at: now() });
  db.run('UPDATE repairs SET attention_reason = NULL WHERE id = ?', r.id);
}

export async function getRepairPublic(ref) {
  let r = load('ref', ref);
  if (r.status === 'REPAIRED') { await reconcileIfStale('repairs', r.id); r = load('ref', ref); }
  return {
    simulated: config.simulated, ...paymentView('repairs', r), ...(r.attention_reason && { canPay: false, waiting: false, checking: true }),
    ref: r.ref, status: r.status, laptop: r.laptop, fault: FAULTS[r.fault],
    branch: { name: r.branch_name, town: r.branch_town, hours: r.branch_hours },
    part: r.part_name, partPrice: r.part_kes, labour: r.labour_kes, total: r.total_kes,
    createdAt: r.created_at, quotedAt: r.quoted_at, approvedAt: r.approved_at, repairedAt: r.repaired_at, paidAt: r.paid_at, collectedAt: r.collected_at,
    messages: db.all('SELECT message, created_at AS sentAt FROM sms_log WHERE repair_id = ? ORDER BY id', r.id),
  };
}
