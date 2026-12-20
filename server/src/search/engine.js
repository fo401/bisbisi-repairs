// Pure, dependency-free part search. Built for how Kenyan technicians actually type:
//   "sumsang a05 skrini", "iphone11 lcd", "ki7 cover", "infinx hot 40i", "betri ya itel a70".
// No database calls here, so it is fast (in-memory) and unit-testable.

// Phrases first (so "back glass" doesn't become "back" + "glass"), then single words.
const CATEGORY_PHRASES = [
  ['back glass', 'back-cover'], ['back cover', 'back-cover'], ['back case', 'back-cover'],
  ['charging port', 'charging'], ['charging plate', 'charging'], ['charging board', 'charging'], ['charging flex', 'charging'],
  ['sim tray', 'sim-tray'], ['sim holder', 'sim-tray'],
  ['charger port', 'charging'],
  ['main camera', 'camera'], ['back camera', 'camera'], ['rear camera', 'camera'],
].map(([phrase, cat]) => [new RegExp(` ${phrase.replace(' ', ' ?')}(e?s)? `), cat]); // also "backcover", "back covers"
const CATEGORY_WORDS = {
  lcd: 'screen', screen: 'screen', display: 'screen', skrini: 'screen', kioo: 'screen', folder: 'screen', touch: 'screen',
  battery: 'battery', batt: 'battery', betri: 'battery', battry: 'battery', batery: 'battery', batteries: 'battery',
  cover: 'back-cover', kava: 'back-cover',
  housing: 'frame', chassis: 'frame', chasis: 'frame', frame: 'frame',
  charging: 'charging', port: 'charging',
  charger: 'charger', chaja: 'charger', adapter: 'charger', adaptor: 'charger',
  keyboard: 'keyboard', kibodi: 'keyboard', keys: 'keyboard',
  sim: 'sim-tray', tray: 'sim-tray',
  camera: 'camera', cam: 'camera', kamera: 'camera',
};
// Words that carry no meaning in a search.
const STOP = new Set(['comp', 'complete', 'for', 'the', 'of', 'a', 'and', 'org', 'original', 'new', 'spare', 'spares', 'part', 'ya', 'wa', 'za', 'na']);
// Brand words → canonical brand token.
const BRAND_ALIASES = { galaxy: 'samsung', sam: 'samsung', mi: 'xiaomi' };

export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

// Only correct alphabetic words of 4+ letters. Never "fix" model numbers: a15 must not become a14.
function maxTypos(word) {
  if (!/^[a-z]+$/.test(word) || word.length < 4) return 0;
  return word.length <= 5 ? 1 : 2;
}

/**
 * @param {Array<{id:number, name:string, device:string, category:string, models:Array<{brand:string, model:string, code?:string|null}>}>} parts
 */
export function buildIndex(parts) {
  const vocab = new Set();
  const entries = parts.map((p) => {
    const models = (p.models || []).map((m) => {
      const brand = tokenize(m.brand);
      const model = tokenize(m.model);
      const code = tokenize(m.code);
      const all = new Set([...brand, ...model, ...code]);
      all.add(p.device.toLowerCase()); // "laptop battery", "phone screen"
      all.forEach((t) => vocab.add(t));
      return { label: `${m.brand} ${m.model}`.trim(), tokens: all, modelTokens: [...model, ...code] };
    });
    return { id: p.id, name: p.name, category: p.category, models };
  });
  return { entries, vocab };
}

const singular = (word) => (!CATEGORY_WORDS[word] && word.endsWith('s') && CATEGORY_WORDS[word.slice(0, -1)] ? word.slice(0, -1) : word);

/** "iphone11" → ["iphone", "11"], "840g3" → ["840", "g3"]. Null unless every piece is a word we know. */
function splitJoined(word, known) {
  for (let i = word.length - 1; i > 0; i--) {
    if (/\d/.test(word[i - 1]) === /\d/.test(word[i])) continue; // only cut between a letter and a digit
    const head = word.slice(0, i), tail = word.slice(i);
    if (!known(head)) continue;
    const rest = known(tail) ? [tail] : splitJoined(tail, known);
    if (rest) return [head, ...rest];
  }
  return null;
}

export function parseQuery(raw, vocab) {
  let text = ` ${tokenize(raw).join(' ')} `;
  let category = null;
  for (const [phrase, cat] of CATEGORY_PHRASES) {
    if (phrase.test(text)) { category = category || cat; text = text.replace(phrase, ' '); }
  }
  const corrections = [];
  const tokens = [];
  const known = (w) => vocab.has(BRAND_ALIASES[w] || w) || !!CATEGORY_WORDS[w];
  const words = text.trim().split(/\s+/).filter(Boolean).flatMap((w) => (known(w) ? [w] : splitJoined(w, known) || [singular(w)]));
  for (const word of words) {
    if (CATEGORY_WORDS[word]) { category = category || CATEGORY_WORDS[word]; continue; }
    if (STOP.has(word)) continue;
    let w = BRAND_ALIASES[word] || word;
    if (!vocab.has(w)) {
      // Typo check against catalogue words AND category words ("screne" → screen).
      const limit = maxTypos(w);
      if (limit) {
        let best = null, bestD = Infinity;
        for (const v of [...vocab, ...Object.keys(CATEGORY_WORDS)]) {
          if (Math.abs(v.length - w.length) > limit) continue;
          const d = levenshtein(w, v);
          if (d < bestD) { best = v; bestD = d; }
        }
        if (best && bestD <= limit) {
          corrections.push({ from: word, to: best });
          if (CATEGORY_WORDS[best] && !vocab.has(best)) { category = category || CATEGORY_WORDS[best]; continue; }
          w = best;
        }
      }
    }
    tokens.push(w);
  }
  return { tokens, category, corrections };
}

/**
 * Returns ranked matches. A part matches when ALL model words in the query appear in one of the models
 * it fits; if the query names a part type (screen, battery...), only that type is returned.
 */
export function search(index, raw, { limit = 20 } = {}) {
  const q = parseQuery(raw, index.vocab);
  if (!q.tokens.length && !q.category) return { query: q, total: 0, results: [] };

  const results = [];
  for (const e of index.entries) {
    if (q.category && e.category !== q.category) continue;
    if (!q.tokens.length) { results.push({ id: e.id, score: 1, matchedModel: null }); continue; }
    let best = null;
    for (const m of e.models) {
      if (!q.tokens.every((t) => m.tokens.has(t))) continue;
      // Exactness: "iphone 11" should rank iPhone 11 above iPhone 11 Pro.
      const modelHits = q.tokens.filter((t) => m.modelTokens.includes(t)).length;
      const extra = Math.max(0, m.modelTokens.length - modelHits);
      const score = 100 + modelHits * 10 - extra * 7;
      if (!best || score > best.score) best = { score, label: m.label };
    }
    if (best) results.push({ id: e.id, score: best.score, matchedModel: best.label });
  }
  results.sort((a, b) => b.score - a.score || a.id - b.id);
  return { query: q, total: results.length, results: results.slice(0, limit) };
}
