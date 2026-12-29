// The phone edition's promises that need no browser: what it may load, how big its files are, and who gets it.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import vm from 'node:vm';
const home = new URL('../', import.meta.url), text = (f) => readFileSync(new URL(f, home), 'utf8'), size = (f) => statSync(new URL(f, home)).size, sizes = (d, ok = () => true) => readdirSync(new URL(d, home)).filter(ok).map((f) => size(d + f)), sum = (a) => a.reduce((s, v) => s + v, 0);
const plain = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}])\/\/[^\n]*/g, '$1');
// every module that phone.js can reach: imports, late imports and workers
function reach(from) { const seen = new Set(), todo = [from]; while (todo.length) { const f = todo.pop(); if (seen.has(f)) continue; seen.add(f); assert.ok(existsSync(new URL(f, home)), f + ' is missing'); for (const [, m] of plain(text(f)).matchAll(/(?:from|import|import\(|new URL\(|url\()\s*\(?['"]\.?\/?([\w-]+\.m?js)(?=['"?])/g)) todo.push(m); } return seen; }

test('the phone edition never reaches the full map or its heavy parts', () => {
  const all = reach('phone.js'); for (const f of ['phone-city.js', 'phone-near.js', 'phone-mid.js', 'phone-bus.js', 'phone-find.js', 'phone-signs.js', 'phone-near-worker.js', 'phone-mid-worker.js', 'phone-tile-worker.js', 'phone-bus-worker.js']) assert.ok(all.has(f), f + ' is not part of it');
  for (const f of ['app.js', 'preview.js', 'streets.js', 'streets3d.js', 'streetlife.js', 'life.js', 'coast.js', 'facades.js', 'relief.js', 'trees.js']) assert.ok(!all.has(f), f + ' must stay out');
  for (const f of all) if (!/^phone/.test(f)) assert.ok(size(f) < 60e3, f + ' is too heavy for a phone: ' + size(f));
  assert.ok(sum([...all].map(size)) < 700e3, 'program ' + sum([...all].map(size)));
});

test('nothing of the full map is asked for by name', () => { for (const f of readdirSync(home).filter((f) => /^phone.*\.js$/.test(f))) assert.doesNotMatch(plain(text(f)), /['"`(/]app\.js/, f); });

test('files stay small', () => {
  const near = sizes('phone/n/', (f) => f.endsWith('.bin')), bin = sizes('phone/mid/', (f) => /^-?\d+_-?\d+\.bin$/.test(f)), pic = sizes('phone/mid/', (f) => f.endsWith('.webp'));
  assert.ok(near.length > 3000); assert.ok(Math.max(...near) < 130e3, 'largest near square ' + Math.max(...near)); assert.ok(sum(near) / near.length < 34e3); assert.ok(Math.max(...bin) + Math.max(...pic) < 900e3); 
  assert.ok(sum(near) + sum(sizes('phone/mid/')) + sum(sizes('phone/', (f) => /\./.test(f))) < 175e6); // the owner's rule: a phone gets the detail of the computer; it still downloads only what is near
});

test('the opening costs less than 8 MB', () => { // everything asked for before the opening view is complete; three.js counts 0.7 MB
  const js = sum([...reach('phone.js')].map(size)), shared = sum(['phone/near.bin', 'phone/near_c.webp', 'phone/near_n.webp', 'phone/near_leaf.webp', 'mdl/cars.webp', 'phone/land.bin', 'phone/hill.bin', 'phone/mid/kits.bin', 'phone/mid/look.bin', 'phone/mid/index.json', 'ground_s.webp', 'coast_shore.webp', 'preview/index.json', 'style.css', 'index.html'].map(size));
  const far = sizes('preview/', (f) => f.endsWith('.bin')).sort((a, b) => b - a).slice(0, 6), I = []; for (const f of readdirSync(new URL('phone/mid/', home))) { const m = /^(-?\d+)_(-?\d+)\.bin$/.exec(f); if (m) { const x = (+m[1] + .5) * 512, y = (+m[2] + .5) * 512; if (Math.hypot(x + 2461, y + 700) < 700) I.push(size('phone/mid/' + f) + size(`phone/mid/g${m[1]}_${m[2]}.webp`)); } }
  const all = js + shared + sum(far) * .6 + sum(I) + .7e6; assert.ok(all < 8e6, 'opening ' + Math.round(all / 1e3) + ' kB');
});

test('squares and the list of them agree', () => {
  const u = gunzipSync(readFileSync(new URL('phone/near.bin', home))), info = JSON.parse(u.subarray(4, 4 + u.readUInt32LE(0))), listed = info.cells.split(' ').sort(), there = readdirSync(new URL('phone/n/', home)).filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4)).sort(); assert.deepEqual(there, listed);
  const mid = JSON.parse(text('phone/mid/index.json')).tiles; for (const k of mid) assert.ok(existsSync(new URL(`phone/mid/${k}.bin`, home)) && existsSync(new URL(`phone/mid/g${k}.webp`, home)), k);
});

// ---- who gets what: the first script of index.html, run against a page that is not there
function opened(search, phoneLike) {
  const html = text('index.html'), scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]), links = [], written = [], classes = new Set(); let map = null;
  const box = { location: { search }, URLSearchParams, JSON, matchMedia: (q) => ({ matches: /max-width: 760px/.test(q) && /pointer: coarse/.test(q) && phoneLike }), document: { documentElement: { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c) } }, createElement: (tag) => ({ tag }), head: { append: (e) => { if (e.tag === 'script') map = JSON.parse(e.textContent); else links.push(e.href); } }, write: (s) => written.push(s) } };
  vm.createContext(box); for (const s of scripts) if (/classList/.test(s)) vm.runInContext(s, box); return { links, written: written.join(''), map };
}
const PHONE = (o) => { assert.match(o.written, /src="phone\.js\?v=\d+"/); assert.doesNotMatch(o.written, /app\.js|preview\.js/); assert.ok(!o.links.some((l) => /app\.js|preview\.js/.test(l)), 'a phone must not fetch the full map ahead'); }, FULL = (o) => { assert.match(o.written, /preview\.js\?v=\d+[\s\S]*app\.js\?v=\d+/); assert.doesNotMatch(o.written, /phone/); assert.ok(!o.links.some((l) => /phone/.test(l)), 'a computer must not fetch the phone edition'); assert.match(o.map.imports.three, /three\.module\.js$/); };
test('a phone gets the phone edition and nothing else', () => PHONE(opened('', true))); test('a computer gets the full map and nothing else', () => FULL(opened('', false))); test('?full=1 on a phone gives the full map', () => FULL(opened('?full=1', true))); test('?phone=1 on a computer gives the phone edition', () => PHONE(opened('?phone=1', false)));
test('the switch asks the same question as preview.js', () => { const q = /\(max-width: ?760px\), ?\(pointer: ?coarse\)/; assert.match(text('index.html'), q); assert.match(text('preview.js'), q); });
