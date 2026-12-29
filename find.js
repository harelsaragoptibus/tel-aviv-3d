// Search and arrival: which words of an address count, in what order the kinds of result stand, and from where a place is looked at.
// No three.js here, so that bench/find.test.mjs can run it.

const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
export function norm(x) { return String(x || '').toLowerCase().normalize('NFKD').replace(/[֑-ׇ̀-ͯ]/g, '').replace(/[ךםןףץ]/g, (c) => FINALS[c]).replace(/["'`׳״’‘.\-–,()/\\]/g, ' ').replace(/(^| )שד( |$)/g, '$1שדרות$2').replace(/\s+/g, ' ').trim(); }

// Common words for ways, after norm() folds final letters.
const WAY = new Set(['שדרות', 'שדרת', 'שד', 'רחוב', 'רח', 'דרכ', 'כיכר', 'ככר', 'סמטת', 'street', 'st', 'str', 'boulevard', 'blvd', 'bd', 'avenue', 'ave', 'road', 'rd', 'square', 'sq', 'derech', 'sderot', 'rehov', 'kikar']);
export const bare = (n) => { const w = n.split(' '), k = w.filter((q) => !WAY.has(q)); return k.length && k.length < w.length ? k.join(' ') : n; };
// Try the register's spelling and number order as a second query. In
// particular, “10 Rothschild Blvd” must not tie with numbers 100–109.
export const otherSpelling = (n) => bare(n)
  .replace(/^(\d+[a-zא-ת]?) ([^\d]+)$/, '$2 $1')
  .replace(/sch/g, 'sh').replace(/^weizmann (?=\d)/, 'weizman ');

// The register has no English street name here. Four stops in the feed
// also lack English. Accept both the raw spelling and app.js's folded
// final letters, so the result and its search key use the same name.
export function ichilovName(he) {
  if (!he?.includes('איכילוב')) return '';
  if (/^איכילוב \d+[א-ת]?$/.test(he)) return he.replace('איכילוב', 'Ichilov');
  if (!he.startsWith('ביה')) return '';
  if (/ויצמ[ןנ]$/.test(he)) return 'Ichilov Hospital / Weizmann';
  if (/דוד המל[ךכ]$/.test(he)) return 'Ichilov Hospital / David HaMelech Blvd';
  return '';
}
export function withBare(keys) {
  const o = keys.filter(Boolean);
  if (!keys[1] || keys[1] === keys[0]) {
    const en = ichilovName(keys[0]);
    if (en) o.push(en.toLowerCase().replace(' / ', ' '));
  }
  for (const k of o.slice()) { const b = bare(k); if (b !== k) o.push(b); }
  return [...new Set(o)];
}

// The municipal register uses Rothshild. Keep the original keys as
// search aliases and use the same spelling as the named boulevard in UI.
export function englishStreet(he, en) {
  if (he === 'איכילוב' && !en) return 'Ichilov';
  if (he === 'רוטשילד' && (!en || /^rothshild$/i.test(en))) return 'Rothschild';
  return en?.replace(/\bRothshild\b/gi, 'Rothschild') || he;
}

// Split just the user's words. A token prefix can only start at the
// beginning of a key or immediately after a space.
function form(n, penalty) {
  const words = n.split(' ');
  return { n, penalty, words, inside: words.map(w => ' ' + w) };
}
function match(k, { n, penalty, words, inside }) {
  if (k === n) return 100 - penalty;
  if (k.startsWith(n)) return 80 - Math.min(20, (k.length - n.length) * .5) - penalty;
  for (let i = 0; i < words.length; ++i) {
    if (!k.startsWith(words[i]) && !k.includes(inside[i])) return n.length > 2 && k.includes(n) ? 35 - penalty : 0;
  }
  return 60 - penalty;
}
export function searchQuery(raw) {
  const n = norm(raw);
  if (!n) return null;
  const base = bare(n), folded = otherSpelling(n), forms = [form(n, 0)];
  if (base !== n) forms.push(form(base, 3));
  if (folded !== base) forms.push(form(folded, 4));
  const stop = /^(תחנה|תחנת|stop) /.test(n), station = stop && form(n.replace(/^\S+ /, ''), 0);
  const score = (key, kind) => {
    if (!key) return 0;
    let best = station && kind === 'stop' ? match(key, station) : 0;
    for (let i = 0; i < forms.length; ++i) best = Math.max(best, match(key, forms[i]));
    return best;
  };
  const house = base.match(/^(\d+[a-zא-ת]?) | (\d+[a-zא-ת]?)$/);
  return { forms, score, stop, house: house && (house[1] || house[2]),
    digits: /^\d+[א-ת]?$/.test(n), long: n.length >= 4,
    street: /(^| )(שדרות|רחוב|דרכ|street|boulevard|road|avenue)( |$)/.test(n) };
}

// Keep references to the original survey points. One set of street keys
// per street replaces two normalized strings per door across the city.
export function addressBook({addrStreets, streetEnByHe, addrPts}) {
  const groups = addrStreets.map(he => {
    const en = englishStreet(he, streetEnByHe[he]);
    return { he, en, keys: withBare([norm(he), norm(en), norm(streetEnByHe[he])]), rows: [] };
  });
  for (const point of addrPts) groups[point[2]].rows.push(point);
  return groups;
}

export function addressHits(groups, query, out) {
  // A house code is digits with at most one letter. Longer words must
  // occur in the street name, including for substring and alias matches.
  const anchors = query.forms.map(({words}) => words.find(w => w.length > 1 && !/\d/.test(w)));
  const filter = anchors.every(Boolean), number = query.digits ? query.forms[0].n : '';
  const best = [];
  for (const g of groups) {
    if (filter && !g.keys.some(k => anchors.some(word => k.includes(word)))) continue;
    const checkNumber = number && !g.keys.some(k => k.includes(number));
    for (const row of g.rows) {
      const raw = row[3], hn = /\D/.test(raw) ? norm(raw) : String(raw);
      if (checkNumber && !hn.includes(number)) continue;
      let score = 0;
      for (const k of g.keys) score = Math.max(score, query.score(k + ' ' + hn, 'addr'));
      if (!score) continue;
      if (hn === query.house) score += 6; // e.g. Dizengoff 10 before Meir Dizengoff 100
      if (best.length === LIMIT.addr && score <= best[best.length - 1][0]) continue;
      let at = best.length;
      while (at && score > best[at - 1][0]) --at;
      best.splice(at, 0, [score, g, row]);
      if (best.length > LIMIT.addr) best.pop();
    }
  }
  for (const [score, g, [x, y, , hn]] of best) {
    out.push([score, { k: 'addr', p: [x, y], he: g.he + ' ' + hn, en: g.en + ' ' + hn, ic: '#' }]);
  }
}

// Only the latest input may populate the menu. Enter/arrow keys need
// matching results even when pressed before the next animation frame.
export function searchInput(render, hide, request = requestAnimationFrame, cancel = cancelAnimationFrame) {
  let pending = null;
  function stop() {
    if (pending !== null) cancel(pending);
    pending = null;
  }
  function flush() {
    if (pending !== null) { stop(); render(); }
  }
  function queue() {
    if (pending !== null) return;
    hide();
    pending = request(() => { pending = null; render(); });
  }
  return { queue, flush, stop };
}

// ---- the places people look for by name, each with the side it is best seen from.
// p: map metres; v: distance, azimuth of the eye round the place (0 = from the south, growing to the east), angle from the vertical; as in a #c= link
export const PLACES = [
  { he: 'תיאטרון הבימה', en: 'Habima Theatre', also: ['הבימה', 'כיכר הבימה', 'habima', 'habima square', 'habimah'], p: [-1360, -1666], v: [230, -0.9, 1.2] },
  // The slanted lobby at the Weizmann drop-off loop. Municipal footprint
  // 36854, aerial tile -1_-1 and the entrance sign in centre.js agree here.
  { he: 'בית חולים איכילוב', en: 'Ichilov Hospital', p: [-424, -838], v: [110, -0.9, 1.12],
    also: ['איכילוב', 'בית החולים איכילוב', 'בי"ח איכילוב', 'ביה"ח איכילוב', 'ביהח איכילוב',
      'סוראסקי', 'סורסקי', 'בית חולים סוראסקי', 'מרכז רפואי סוראסקי', 'המרכז הרפואי תל אביב',
      'מרכז רפואי תל אביב', 'המרכז הרפואי תל אביב ע"ש סוראסקי', 'המרכז הרפואי תל אביב על שם סוראסקי',
      'Ichilov', 'Ichilov Medical Center', 'Sourasky', 'Sourasky Hospital', 'Sourasky Medical Center',
      'Tel Aviv Medical Center', 'Tel Aviv Sourasky Medical Center', 'Tel Aviv Sourasky Medical Centre',
      'Tel Aviv Sourasky Medical Center (Ichilov Hospital)', 'TASMC'] },
  { he: 'פלורנטין', en: 'Florentin', also: ['florentine', 'שכונת פלורנטין'], p: [-2311, -3425], v: [190, -1.17, 1.2] },
  { he: 'מגדלי עזריאלי', en: 'Azrieli Towers', also: ['עזריאלי', 'azrieli', 'azrieli center', 'קניון עזריאלי', 'מרכז עזריאלי'], p: [-189, -1442], v: [640, .665, 1.265], minimum: 815 },
  { he: 'נמל יפו', en: 'Jaffa Port', also: ['jaffa port', 'port of jaffa', 'נמל יפו העתיק'], p: [-4110, -3800], v: [380, -0.6, 1.14] },
  { he: 'יפו העתיקה', en: 'Old Jaffa', also: ['old city of jaffa', 'old jaffa', 'העיר העתיקה יפו'], p: [-3830, -3650], v: [430, -0.9, 1.14] },
  { he: 'כיכר דיזנגוף', en: 'Dizengoff Square', also: ['דיזנגוף', 'dizengoff', 'dizengoff sq', 'כיכר צינה דיזנגוף'], p: [-1839, -1076], v: [175, -0.5, 1.0] },
  { he: 'חוף גורדון', en: 'Gordon Beach', also: ['gordon beach', 'חופ גורדון', 'gordon'], p: [-2440, -590], v: [330, -0.55, 1.18] },
  { he: 'רמת אביב', en: 'Ramat Aviv', also: ['ramat aviv'], p: [330, 2480], v: [620, -0.5, 1.12] },
  { he: 'שדרות רוטשילד', en: 'Rothschild Boulevard', also: ['רוטשילד', 'rothschild', 'rothshild', 'rothshild boulevard'], p: [-1734, -2504], v: [300, -0.82, 1.1] },
  { he: 'פארק הירקון', en: 'Yarkon Park', also: ['yarkon park', 'גני יהושע'], p: [1085, 1220], v: [620, -0.4, 1.12] },
  { he: 'תחנת סבידור', en: 'Savidor station', also: ['savidor', 'סבידור', 'סבידור מרכז', 'רכבת מרכז', 'savidor center'], p: [424, -411], v: [420, -0.6, 1.1] },
  { he: 'נמל תל אביב', en: 'Tel Aviv Port', also: ['הנמל', 'tel aviv port', 'old port', 'namal'], p: [-1880, 1120], v: [420, -0.7, 1.14] },
];

// the place a list of short names (M.places) means
export const placeOf = (p) => PLACES.reduce((a, b) => (Math.hypot(b.p[0] - p[0], b.p[1] - p[1]) < Math.hypot(a.p[0] - p[0], a.p[1] - p[1]) ? b : a));
// a tall narrow window sees little to the sides, so there the eye stands further back
export const reach = (aspect) => (aspect < 1 ? 1.55 : 1);

export const placeDistance = (pl, aspect) => Math.max(pl.minimum || 0, pl.v[0] * reach(aspect));

// ---- the first picture, when the address asks for no other: low over the houses, along the beach to the north, with the sun behind the viewer
// at every hour. x, y, distance, azimuth, angle from the vertical; as in a #c= link
export const openAtView = (aspect) => (aspect < 1 ? [-2461, -1007, 1080, -0.17, 1.35] : [-2523, -1407, 760, 0.03, 1.36]);

// ---- order: each kind keeps together, and the kind with the best match stands first. A place or a street that is called
// exactly what was typed comes before the bus stops named after it; a number typed alone still means a line or a stop
export const LIMIT = { line: 5, stop: 4, addr: 5, street: 3, place: 5 };
export function weigh(e, best, { digits, long, stop, street }) {
  if (e.star) best += 30;
  if (e.k === 'line') best += digits ? 25 : 4;
  if (e.k === 'stop') best += digits && long ? 22 : stop ? 30 : -7;
  if (e.hood) best += 8; if (e.k === 'street') best += street ? 34 : 6;
  return best;
}
export function arrange(out) { // out: [score, entry]
  out.sort((a, b) => b[0] - a[0]); const by = new Map();
  for (const [s, e] of out) {
    let g = by.get(e.k);
    if (!g) by.set(e.k, (g = { s, l: [] }));
    if (g.l.length >= LIMIT[e.k] || (e.b && g.l.some(q => (q.b || q.star) && q.he === e.he))) continue;
    const en = (e.k === 'stop' || e.k === 'addr') && e.en === e.he && ichilovName(e.he);
    g.l.push(en ? { ...e, en } : e);
  }
  return [...by.values()].sort((a, b) => b.s - a.s).flatMap((g) => g.l);
}

// A 38-degree vertical field, aimed at street level. Leave room for
// the roof behind the front edge and for the search bar above it.
export function viewDistance(b, aspect, minimum = 90) {
  if (!b) return minimum * reach(aspect);
  const width = Math.hypot(b.bb[2] - b.bb[0], b.bb[3] - b.bb[1]);
  const height = Math.max(b.h, b.fullH || 0);
  return Math.max((3.95 * height + .22 * width), Math.max(minimum, height * 2.7, width * 2) * reach(aspect));
}

// From 16 bearings, prefer an unobstructed view on the sunny street
// side. The two flanking rays keep the facade, not just its axis, in
// view. Raise the eye if no direction is clear at a lower angle.
export function goodView({ x, y, z = 3, dist = 85, sun = [0, 1], along = null, front = null, blocks, own = null, span = 0, ground = 0 }) {
  const sl = Math.hypot(sun[0], sun[1]) || 1;
  let best = null;
  for (const pol of [1.13, .98, .8, .6]) {
    const r = dist * Math.sin(pol), top = dist * Math.cos(pol), step = Math.max(3, r / 128);
    for (let i = 0; i < 16; ++i) {
      const az = i * Math.PI / 8, dx = Math.sin(az), dy = -Math.cos(az);
      let bad = 0, side = 0;
      // Include the eye and near plane: the last few metres can put
      // the camera just inside a tower even when the street is clear.
      for (let s = r; s > 2; s -= step) {
        const a = x + dx * s, b = y + dy * s, t = s / r, h = ground + z + (top - z) * t;
        if (blocks(a, b, own) > h - 1) bad += t > .95 ? 5 : t > .35 ? 1.6 : 1;
        if (bad || !span || side >= 3) continue;
        const w = span * (1 - t) + 1.5;
        if (blocks(a + dy * w, b - dx * w, own) > h) ++side;
        if (blocks(a - dy * w, b + dx * w, own) > h) ++side;
      }
      let v = -bad * 4 - Math.min(3, side) * .83 + .55 * (dx * sun[0] + dy * sun[1]) / sl;
      if (along) v += .8 * Math.abs(dx * along[0] + dy * along[1]);
      if (front) v += 1.1 * (dx * front[0] + dy * front[1]);
      if (!best || (!bad && best.bad) || (!!bad === !!best.bad && v > best.v + 1e-6)) best = { v, bad, side, az, pol, dist };
    }
    if (best.bad === 0) break;
  }
  return best;
}
