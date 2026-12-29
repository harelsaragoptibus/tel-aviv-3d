// Matching, direction, movement and search of the phone edition (phone-transit.js, phone-find.js) on the packed files themselves.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import * as T from '../phone-transit.js';
import { readIndex, lineEntries, stopEntries, lookFor } from '../phone-find.js';
import { createStops } from '../phone-sheet.js';
const file = (n) => T.unpack(new Uint8Array(gunzipSync(readFileSync(new URL(`../phone/${n}.bin`, import.meta.url))))), L = T.readLines(file('lines')), MAP = { lon: 34.7935, lat: 32.0875, kx: 94314.51572617308, ky: 110950 };
const compass = (yaw) => (90 - yaw * 180 / Math.PI + 720) % 360, lane = (pts, brk = []) => { const x = pts.map((p) => p[0]), y = pts.map((p) => p[1]), cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + (brk.includes(i) ? 0 : Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]))); return { i: 0, n: pts.length, x, y, cum, len: cum.at(-1), brk, tun: [] }; };
const drive = (l, from, v, n, noise = 0, every = 60) => Array.from({ length: n }, (_, i) => { const s = Math.min(l.len - 1, from + v * every * i), p = {}; T.poseAt(l, s, 3, p); return { t: 1000 + i * every, x: p.x + noise * Math.sin(i * 7 + 1), y: p.y + noise * Math.cos(i * 5), b: compass(p.yaw), v: v * 3.6, d: null, s }; });

test('packing gives back what was put in', () => { const zz = (n) => (n << 1) ^ (n >> 31); const { head, c } = T.unpack(T.pack({ a: 'א' }, { x: [5, -7, 300, -90000].map(zz), n: [1, 255, 3], big: [70000, 2] })); assert.equal(head.a, 'א'); assert.deepEqual([...c.x], [5, -2, 298, -89702]); assert.deepEqual([...c.n], [1, 255, 3]); assert.deepEqual([...c.big], [70000, 2]); });

test('a street driven there and back: the direction of travel decides which pass', () => {
  const l = lane([[0, 0], [1000, 0], [1000, 6], [0, 6]]); const back = T.matchLine(l, [0, 1, 2].map((i) => ({ t: i * 60, x: 700 - i * 200, y: 3, b: 270, v: 12, d: null }))); assert.ok(back.s[0] > 1290 && back.s[2] > back.s[0]); const there = T.matchLine(l, [0, 1, 2].map((i) => ({ t: i * 60, x: 300 + i * 200, y: 3, b: 90, v: 12, d: null }))); assert.ok(there.s[2] < 720 && there.s[2] > there.s[0]);
  const still = T.matchLine(l, [0, 1, 2].map((i) => ({ t: i * 60, x: 700 - i * 200, y: 3, b: 0, v: 0, d: null }))); assert.ok(still.s[0] > 1290, 'without a bearing the order of the reports tells the direction'); });

test('a vehicle far from its line is not put on it', () => { assert.equal(T.matchLine(lane([[0, 0], [1000, 0]]), [0, 1, 2].map((i) => ({ t: i * 60, x: i * 100, y: 400, b: 90, v: 10, d: null }))), null); });

test('on the real lines: found at the right place, in the right direction, for buses with 8 m of GPS error', () => {
  let n = 0, bad = 0; for (let i = 3; i < L.shapes; i += 11) { const l = T.shapeLine(L, i); if (l.len < 4000) continue; const F = drive(l, l.len * .3, 6, 5, 8), m = T.matchLine(l, F); n++; if (!m || F.some((f, k) => Math.abs(m.s[k] - f.s) > 40)) bad++; } assert.ok(n > 60, `${n} lines`); assert.ok(bad / n < .03, `${bad} of ${n} misplaced`); });

test('the timetable passes every report at its time and never goes backwards', () => {
  const fixes = [0, 60, 125, 190].map((t) => ({ t: 5000 + t })), s = [100, 520, 520, 900], K = T.timetable(fixes, s, { at: [300, 700] }, 5000), o = {}; fixes.forEach((f, i) => { T.alongAt(K, f.t - 5000, o); assert.ok(Math.abs(o.s - s[i]) < 1.5, `${i}: ${o.s}`); }); let p = 0; for (let t = 0; t < 230; t += .25) { T.alongAt(K, t, o); assert.ok(o.s >= p - 1e-6, `at ${t}`); assert.ok(o.v < 25); p = o.s; } });

test('it stops at the stops on the way', () => { const K = T.timetable([{ t: 0 }, { t: 120 }], [0, 600], { at: [300] }, 0), o = {}; let stood = 0; for (let t = 5; t < 115; t += .5) { T.alongAt(K, t, o); if (o.v < .05 && Math.abs(o.s - 300) < 1) stood += .5; } assert.ok(stood >= 5, `stood ${stood} s`); });

test('a drawn vehicle catches up or waits, but never rolls back or jumps', () => { assert.equal(T.step(100, 80, 5, .03), 100); let s = 100; for (let i = 0; i < 900; i++) { const q = T.step(s, 200, 0, 1 / 30); assert.ok(q >= s && q - s < .5); s = q; } assert.ok(s > 199); assert.equal(T.step(100, 900, 5, .03), 900); });

test('the body stands with both axles on its lane and faces the way it drives', () => { for (let i = 0; i < L.shapes; i += 37) { const l = T.shapeLine(L, i), o = {}, a = [0, 0], b = [0, 0]; for (let s = 20; s < l.len - 20; s += 97) { T.poseAt(l, s, 3, o); T.pointAt(l, s - 3, a, s); T.pointAt(l, s + 3, b, s); const dx = b[0] - a[0], dy = b[1] - a[1]; if (Math.hypot(dx, dy) < 1) continue; assert.ok(Math.cos(o.yaw) * dx + Math.sin(o.yaw) * dy > 0); assert.ok(Math.abs(-Math.sin(o.yaw) * (o.x - a[0]) + Math.cos(o.yaw) * (o.y - a[1])) < .01); } } });

test('one vehicle waits behind another, oncoming ones pass', () => { const at = (x, y, yaw) => ({ x, y, yaw, half: 6 }); assert.equal(T.noseIn(at(0, 0, 0), at(12.5, 0, 0)), true); assert.equal(T.noseIn(at(12.5, 0, 0), at(0, 0, 0)), false); assert.equal(T.noseIn(at(0, 0, 0), at(12.5, 0, Math.PI)), false); assert.equal(T.noseIn(at(0, 0, 0), at(8, 1, Math.PI / 2)), true); assert.equal(T.noseIn(at(0, 0, 0), at(12.5, 3.2, 0)), false); });

test('a place is taken when two bodies would share it', () => { const at = (x, y, yaw) => ({ x, y, yaw, half: 6 }); assert.equal(T.touching(at(0, 0, 0), at(9, 0, 0)), true); assert.equal(T.touching(at(9, 0, 0), at(0, 0, 0)), true); assert.equal(T.touching(at(0, 0, 0), at(14, 0, 0)), false); assert.equal(T.touching(at(0, 0, 0), at(3, 3.2, 0)), false); assert.equal(T.touching(at(0, 0, 0), at(4, 0, Math.PI / 2)), true); });

test('reports from the future and a second report of the same moment are left out', () => { const M = T.createTrips(L, MAP), ref = L.c.id[400], now = 2e9, w = (dt, id = 1) => ({ siri_ride__id: id, siri_route__line_ref: ref, siri_route__operator_ref: 5, siri_ride__vehicle_ref: '1', siri_snapshot_id: 7, recorded_at_time: new Date((now + dt) * 1000).toISOString(), lon: 34.78, lat: 32.08, bearing: 0, velocity: 0 }); assert.equal(M.add([w(-60), w(-60), w(1318), w(0), w(-9000)], now + 900, new Map([[7, now + 60]])), 2); assert.equal(M.rides.get(1).p.length, 2); });

test('new snapshots: each once, newest first, half-loaded ones wait', () => { const r = (id, m, s = 'loaded') => ({ id, snapshot_id: `2026/12/29/14/${m}`, etl_status: s }), a = [r(4, '08', 'loading'), r(3, '02'), r(2, '01'), r(1, '00')]; assert.deepEqual(T.newSnapshots(a, new Set()).fresh, [3, 2, 1]); assert.deepEqual(T.newSnapshots(a, new Set([3])).fresh, [2, 1]); assert.equal(T.newSnapshots([], new Set()).any, false); assert.equal(T.newSnapshots(null, new Set()).any, false); });

// ---- search
const S = stopEntries(createStops().read(file('stops'))), I = lineEntries(readIndex(file('find')), new Map([[5, ['דן', 'Dan']], [3, ['אגד', 'Egged']], [25, ['אלקטרה אפיקים', 'Electra Afikim']]])), find = (q) => lookFor(q, I, S);
const FIRST = [['דיזנגוף סנטר', 'place'], ['כיכר דיזנגוף', 'place', 'כיכר דיזנגוף'], ['dizengoff square', 'place', 'כיכר דיזנגוף'], ['איכילוב', 'place', 'בית חולים איכילוב'], ['rothschild', 'place', 'שדרות רוטשילד'], ['הבימה', 'place', 'תיאטרון הבימה'], ['azrieli', 'place', 'מגדלי עזריאלי'], ['דיזנגוף 99', 'addr', 'דיזנגוף 99'], ['dizengoff 99', 'addr', 'דיזנגוף 99'], ['10 Rothschild Blvd', 'addr', 'רוטשילד 10'], ['רוטשילד 10', 'addr', 'רוטשילד 10'], ['רחוב אלנבי', 'street', 'אלנבי'], ['קו 5', 'line'], ['line 5', 'line'], ['5', 'line']];
for (const [q, kind, he] of FIRST) test(`search: ${q}`, () => { const r = find(q); assert.ok(r.length, 'found'); assert.equal(r[0].k, kind, `${r[0].he}`); if (he) assert.equal(r[0].he, he); });
test('places come before the stops named after them, and a stop number finds its stop', () => { const k = find('דיזנגוף').map((e) => e.k); assert.ok(k.includes('place') && (!k.includes('stop') || k.indexOf('place') < k.indexOf('stop'))); const s = S.find((e) => e.code === 20666); assert.equal(find('20666')[0].ti, s.ti); });
test('every address answers with its street and number', () => { for (let k = 0; k < 46617; k += 997) { const a = I.address(k), [n, d] = I.near(...a.p); assert.ok(d < .01); assert.match(a.he, /^.+ .*$/); assert.ok(I.address(n).he); } });
