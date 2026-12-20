import { db } from '../db.js';
import { buildIndex, search } from './engine.js';

// The whole catalogue fits in memory, which keeps search fast without a search server.
let index = null;
export const clearIndex = () => { index = null; };

function build() {
  const models = Map.groupBy(db.all('SELECT part_id, brand, model, model_code AS code FROM part_models'), (m) => m.part_id);
  return buildIndex(db.all(`SELECT p.id, p.name, p.device, c.slug AS category
    FROM parts p JOIN categories c ON c.id = p.category_id WHERE p.active = 1 ORDER BY p.id`)
    .map((p) => ({ ...p, models: models.get(p.id) || [] })));
}

export const searchParts = (q, opts) => search(index ??= build(), q, opts);
