// Search behaviour, tested against the same catalogue the demo is seeded with.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, search } from '../src/search/engine.js';
import { parts as seed } from '../src/catalogue.js';

const parts = seed.map((p, i) => ({
  id: i + 1, name: p.name, device: p.device, category: p.cat,
  models: p.fits.map(([brand, model, code]) => ({ brand, model, code })),
}));
const index = buildIndex(parts);
const names = (q) => search(index, q).results.map((r) => parts[r.id - 1].name);

test('a typo in the brand still finds the part, and the correction is reported', () => {
  assert.deepEqual(names('sumsang a05 screen'), ['Galaxy A05 screen']);
  assert.deepEqual(search(index, 'sumsang a05').query.corrections, [{ from: 'sumsang', to: 'samsung' }]);
  assert.ok(names('infinx hot 40i').includes('Hot 40i screen'));
});

test('everyday and Swahili words name the part type', () => {
  for (const q of ['lcd', 'display', 'skrini', 'kioo']) assert.deepEqual(names(`iphone 11 ${q}`), names('iphone 11 screen'));
  assert.deepEqual(names('betri ya itel a70'), ['Itel A70 battery']);
  assert.deepEqual(names('spark 10 pro kava'), ['Spark 10 Pro back cover']);
});

test('the examples on the home page find what they promise', () => {
  for (const [q, part] of [['sumsang a05 skrini', 'Galaxy A05 screen'], ['ki7 kava', 'Spark 10 Pro back cover'],
    ['iphone11 lcd', 'iPhone 11 screen'], ['betri ya itel a70', 'Itel A70 battery']]) assert.equal(names(q)[0], part);
});

test('the exact model ranks above its Pro version', () => {
  assert.deepEqual(names('iphone 11 screen'), ['iPhone 11 screen', 'iPhone 11 Pro screen']);
});

test('a part is found through any phone it fits', () => {
  assert.deepEqual(names('poco c65 screen'), ['Redmi 13C and Poco C65 screen']);
  assert.equal(search(index, 'poco c65 screen').results[0].matchedModel, 'Xiaomi Poco C65');
});

test('a named part type is respected: a missing battery does not return screens', () => {
  assert.ok(names('galaxy a15').length);
  assert.deepEqual(names('galaxy a15 battery'), []);
});

test('the model code on the back of the phone works', () => {
  assert.deepEqual(names('ki7').sort(), ['Spark 10 Pro back cover', 'Spark 10 Pro charging board', 'Spark 10 Pro screen']);
  assert.deepEqual(names('SM-A145 camera'), ['Galaxy A14 main camera']);
});

test('model numbers are never typo-corrected, and splitting never invents a model', () => {
  for (const q of ['samsung a13', 'samsung a99', 'nokia3310', 'iphone 14']) assert.deepEqual(names(q), [], q);
});

test('joined words and numbers are split', () => {
  assert.deepEqual(names('iphone11 screen'), names('iphone 11 screen'));
  assert.deepEqual(names('hot40i lcd'), ['Hot 40i screen']);
  assert.deepEqual(names('pop8 backcover'), ['Pop 8 back cover']);
});

test('plurals and two-word part names work', () => {
  assert.ok(names('battery').length >= 5);
  assert.deepEqual(names('batteries'), names('battery'));
  assert.deepEqual(names('back covers'), names('back cover'));
  assert.deepEqual(names('hot 40i back camera'), ['Hot 40i main camera']);
});

test('the total is reported when the list is cut short', () => {
  const r = search(index, 'lcd', { limit: 2 });
  assert.equal(r.results.length, 2);
  assert.equal(r.total, seed.filter((p) => p.cat === 'screen').length);
});

test('laptops are found by model, by brand, and by saying laptop', () => {
  assert.deepEqual(names('hp 840 g3 keyboard'), ['EliteBook 840 G3 keyboard']);
  assert.deepEqual(names('840g3 betri'), ['EliteBook 840 G3 battery']);
  assert.deepEqual(names('thinkpad t480 kibodi'), ['ThinkPad T480 keyboard']);
  assert.deepEqual(names('dell charger'), ['Dell 65 W charger']);
  assert.deepEqual(names('apple laptop battery'), ['MacBook Air 13 battery']);
  const laptopScreens = seed.filter((p) => p.device === 'LAPTOP' && p.cat === 'screen').length;
  assert.equal(names('laptop screen').length, laptopScreens);
  assert.ok(names('phone screen').every((n) => !/EliteBook|ThinkPad|Latitude|HP/.test(n)));
});

test('an iPhone search never returns a MacBook', () => {
  assert.ok(names('iphone battery').every((n) => n.startsWith('iPhone')));
});
