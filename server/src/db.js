// SQLite, reached through a small driver: the Durable Object's own storage on Cloudflare, node:sqlite in the tests.
// Every call is synchronous. A transaction therefore cannot wait for the network, and nothing else runs in the middle of it.
let driver;
export const openDatabase = (d) => { driver = d; };

const all = (sql, ...params) => driver.exec(sql, params.map((p) => p ?? null));

export const db = {
  all,
  get: (sql, ...params) => all(sql, ...params)[0],
  /** Returns how many rows changed. */
  run(sql, ...params) {
    all(sql, ...params);
    return all('SELECT changes() AS n')[0].n;
  },
  /** Column names come from the code, never from a request. Returns the new row's id. */
  insert(table, row) {
    const cols = Object.keys(row);
    all(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...Object.values(row));
    return all('SELECT last_insert_rowid() AS id')[0].id;
  },
  /** Run fn as one change: all of it is kept, or none if it throws. */
  transaction: (fn) => driver.transaction(fn),
};

/** Times are stored as UTC text that sorts by date, such as 2026-12-20T08:53:00.000Z. */
export const ago = (ms) => new Date(Date.now() - ms).toISOString();
export const now = () => ago(0);
