// All money is whole Kenyan shillings. Times are UTC text, see db.js.
const TABLES = ['audit_log', 'sms_log', 'payments', 'stock_movements', 'order_items', 'orders', 'repairs', 'stock', 'part_models',
  'parts', 'categories', 'delivery_zones', 'staff', 'branches', 'meta'];
const CREATED = "created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

export const schema = `
${TABLES.map((t) => `DROP TABLE IF EXISTS ${t};`).join('\n')}

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;

CREATE TABLE branches (
  id     INTEGER PRIMARY KEY,
  code   TEXT NOT NULL UNIQUE,
  name   TEXT NOT NULL,
  town   TEXT NOT NULL,
  county TEXT NOT NULL,
  hours  TEXT NOT NULL
) STRICT;

CREATE TABLE categories (
  id   INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
) STRICT;

CREATE TABLE parts (
  id          INTEGER PRIMARY KEY,
  sku         TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  device      TEXT NOT NULL CHECK (device IN ('PHONE', 'LAPTOP')),
  category_id INTEGER NOT NULL REFERENCES categories(id),
  grade       TEXT NOT NULL CHECK (grade IN ('ORIGINAL', 'COMPATIBLE', 'SERVICE_PACK')),
  price_kes   INTEGER NOT NULL CHECK (price_kes > 0),
  active      INTEGER NOT NULL DEFAULT 1
) STRICT;

-- What a part fits. One part, many models (a Redmi 13C screen also fits the Poco C65).
CREATE TABLE part_models (
  id         INTEGER PRIMARY KEY,
  part_id    INTEGER NOT NULL REFERENCES parts(id),
  brand      TEXT NOT NULL,
  model      TEXT NOT NULL,
  model_code TEXT
) STRICT;
CREATE INDEX idx_part_models_part ON part_models(part_id);

CREATE TABLE stock (
  part_id       INTEGER NOT NULL REFERENCES parts(id),
  branch_id     INTEGER NOT NULL REFERENCES branches(id),
  qty           INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
  reorder_level INTEGER NOT NULL DEFAULT 2,
  PRIMARY KEY (part_id, branch_id)
) STRICT;

CREATE TABLE delivery_zones (
  county    TEXT PRIMARY KEY,
  fee_kes   INTEGER NOT NULL,
  eta_hours INTEGER NOT NULL
) STRICT;

CREATE TABLE staff (
  id            INTEGER PRIMARY KEY,
  name          TEXT NOT NULL,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('ADMIN', 'BRANCH_STAFF')),
  branch_id     INTEGER REFERENCES branches(id),
  active        INTEGER NOT NULL DEFAULT 1,
  CHECK (role = 'ADMIN' OR branch_id IS NOT NULL)
) STRICT;

CREATE TABLE orders (
  id               INTEGER PRIMARY KEY,
  ref              TEXT NOT NULL UNIQUE,   -- BR-XXXXXX
  customer_name    TEXT NOT NULL,
  phone            TEXT NOT NULL,          -- 2547XXXXXXXX or 2541XXXXXXXX
  fulfilment       TEXT NOT NULL CHECK (fulfilment IN ('PICKUP', 'DELIVERY')),
  branch_id        INTEGER NOT NULL REFERENCES branches(id),
  county           TEXT,
  town             TEXT,
  subtotal_kes     INTEGER NOT NULL,
  delivery_fee_kes INTEGER NOT NULL DEFAULT 0,
  total_kes        INTEGER NOT NULL,
  status           TEXT NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN ('PENDING_PAYMENT', 'PAYMENT_FAILED', 'PAID',
                     'READY_FOR_PICKUP', 'DISPATCHED', 'COMPLETED', 'CANCELLED', 'NEEDS_ATTENTION')),
  carrier          TEXT,
  parcel_no        TEXT,
  paid_at          TEXT,
  attention_reason TEXT,                   -- why staff must look at it (NEEDS_ATTENTION)
  resume_status    TEXT,                   -- status to go back to once staff resolve it
  request_id       TEXT UNIQUE,            -- random per checkout: a resent request returns the same order
  ${CREATED}
) STRICT;
CREATE INDEX idx_orders_branch ON orders(branch_id, status);

CREATE TABLE order_items (
  id             INTEGER PRIMARY KEY,
  order_id       INTEGER NOT NULL REFERENCES orders(id),
  part_id        INTEGER NOT NULL REFERENCES parts(id),
  qty            INTEGER NOT NULL CHECK (qty > 0),
  unit_price_kes INTEGER NOT NULL          -- price frozen at order time
) STRICT;
CREATE INDEX idx_order_items_order ON order_items(order_id);

-- A laptop on the bench. The customer sees a price before any work starts, and pays when it is fixed.
CREATE TABLE repairs (
  id               INTEGER PRIMARY KEY,
  ref              TEXT NOT NULL UNIQUE,   -- RP-XXXXXX
  customer_name    TEXT NOT NULL,
  phone            TEXT NOT NULL,
  branch_id        INTEGER NOT NULL REFERENCES branches(id),
  laptop           TEXT,                   -- a model from the catalogue, or NULL for one we don't stock parts for
  fault            TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'BOOKED' CHECK (status IN ('BOOKED', 'QUOTED', 'APPROVED', 'DECLINED', 'REPAIRED', 'PAID', 'COLLECTED')),
  part_id          INTEGER REFERENCES parts(id),
  part_kes         INTEGER NOT NULL DEFAULT 0, -- prices frozen when the quote is sent
  labour_kes       INTEGER NOT NULL DEFAULT 0,
  total_kes        INTEGER NOT NULL DEFAULT 0,
  quoted_at        TEXT,
  approved_at      TEXT,
  repaired_at      TEXT,
  paid_at          TEXT,
  collected_at     TEXT,
  attention_reason TEXT,
  request_id       TEXT UNIQUE,
  ${CREATED}
) STRICT;
CREATE INDEX idx_repairs_branch ON repairs(branch_id, status);

-- Every stock change, with who made it and why.
CREATE TABLE stock_movements (
  id        INTEGER PRIMARY KEY,
  part_id   INTEGER NOT NULL REFERENCES parts(id),
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  delta     INTEGER NOT NULL,
  qty_after INTEGER NOT NULL,
  reason    TEXT NOT NULL CHECK (reason IN ('SEED', 'SALE', 'REPAIR', 'RESTOCK', 'ADJUSTMENT', 'RETURN')),
  order_id  INTEGER REFERENCES orders(id),
  repair_id INTEGER REFERENCES repairs(id),
  staff_id  INTEGER REFERENCES staff(id),
  ${CREATED}
) STRICT;
CREATE INDEX idx_movements_order ON stock_movements(order_id);
CREATE INDEX idx_movements_recent ON stock_movements(created_at) WHERE reason <> 'SEED';

CREATE TABLE payments (
  id                  INTEGER PRIMARY KEY,
  order_id            INTEGER REFERENCES orders(id),
  repair_id           INTEGER REFERENCES repairs(id),
  merchant_request_id TEXT,
  checkout_request_id TEXT UNIQUE,         -- what M-Pesa calls this payment in its result
  amount_kes          INTEGER NOT NULL,
  phone               TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'INITIATED' CHECK (status IN ('INITIATED', 'SUCCESS', 'FAILED', 'CANCELLED', 'TIMEOUT')),
  result_code         INTEGER,
  result_desc         TEXT,
  mpesa_receipt       TEXT UNIQUE,
  raw_callback        TEXT,
  ${CREATED},
  CHECK ((order_id IS NULL) <> (repair_id IS NULL))
) STRICT;
CREATE INDEX idx_payments_order ON payments(order_id);
CREATE INDEX idx_payments_repair ON payments(repair_id);

CREATE TABLE sms_log (
  id                  INTEGER PRIMARY KEY,
  order_id            INTEGER REFERENCES orders(id),
  repair_id           INTEGER REFERENCES repairs(id),
  phone               TEXT NOT NULL,
  message             TEXT NOT NULL,
  status              TEXT NOT NULL,
  provider_message_id TEXT,
  ${CREATED}
) STRICT;

CREATE INDEX idx_sms_order ON sms_log(order_id);
CREATE INDEX idx_sms_repair ON sms_log(repair_id);

CREATE TABLE audit_log (
  id        INTEGER PRIMARY KEY,
  staff_id  INTEGER REFERENCES staff(id),
  action    TEXT NOT NULL,
  entity    TEXT NOT NULL,
  entity_id TEXT,
  detail    TEXT,
  ${CREATED}
) STRICT;
`;
