// The live feed away from the picture: a page of reports is megabytes of text, so it is fetched, read and laid onto the lines here,
// and only small packed rows go to the page. Also used without a worker (phone-bus.js calls serve() itself) where module workers are missing.
import { fetchPacked, readLines, shapeLine, createTrips, newSnapshots, callsOf } from './phone-transit.js?v=141';
const API = 'https://open-bus-stride-api.hasadna.org.il', MAP = { lon: 34.7935, lat: 32.0875, kx: 94314.51572617308, ky: 110950 }, BOX = { S: 32.022, W: 34.728, N: 32.152, E: 34.86 };
const PAGE = 5000, EVERY = 45000;

export function serve(post, base) {
  let L = null, trips = null, timer = 0, stopped = false, asleep = false, busy = false, fails = 0, latest = 0; const sent = new Set();
  const json = async (url) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 25000); try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw Error(`HTTP ${r.status}`); return await r.json(); } catch (e) { throw e.name === 'AbortError' ? Error('timeout') : e; } finally { clearTimeout(t); } };
  const breathe = () => new Promise((r) => setTimeout(r));
  // The feed arrives as one snapshot a minute. Each is read once, by its number: about 100 KB a minute, and no report is missed or read twice.
  async function rowsOf(ids, take) { for (let off = 0; off < 40000; off += PAGE) { const q = new URLSearchParams({ limit: PAGE, offset: off, siri_snapshot_ids: ids.join(), lat__greater_or_equal: BOX.S, lat__lower_or_equal: BOX.N, lon__greater_or_equal: BOX.W, lon__lower_or_equal: BOX.E });
      const page = await json(`${API}/siri_vehicle_locations/list?${q}`); if (!Array.isArray(page)) throw Error('answer'); take(page); if (page.length < PAGE) break; } }
  const seen = new Set();
  async function poll() {
    clearTimeout(timer); if (busy || stopped) return; if (asleep) return; busy = true; let next = EVERY;
    try {
      if (!L) { L = readLines(await fetchPacked(base + 'lines.bin?v=1', 2)); trips = createTrips(L, MAP); post({ type: 'ready' }); }
      if (!latest) post({ type: 'state', stage: 'find' }); const { fresh, any, taken } = newSnapshots(await json(`${API}/siri_snapshots/list?limit=14&order_by=id%20desc`), seen); if (!any) throw Error('noSnapshot');
      if (!latest) post({ type: 'state', stage: 'load' });
      for (let i = 0; i < fresh.length; i += 3) { const ids = fresh.slice(i, i + 3); await rowsOf(ids, (rows) => trips.add(rows, Date.now() / 1000, taken)); ids.forEach((id) => seen.add(id)); trips.ends(); if (trips.rides.size) { latest = trips.newest; await send(); } } // the newest three first: the vehicles stand on the map while the older ones follow
      if (!trips.rides.size) throw Error('noSnapshot'); if (Date.now() / 1000 - trips.newest > 1800) throw Error('noSnapshot'); fails = 0; if (!fresh.length) post({ type: 'time', newest: trips.newest, shown: trips.shown() - 45, alive: [...trips.rides.keys()] });
    } catch (e) { fails++; next = Math.min(60000, 5000 * 2 ** Math.min(4, fails - 1)); post({ type: 'state', stage: 'fail', error: String(e?.message || e), next, had: !!latest }); }
    busy = false; if (!stopped) timer = setTimeout(poll, next);
  }
  async function send() {
    const list = [], shown = trips.shown() - 45, alive = []; for (const r of trips.rides.values()) { alive.push(r.id); if (trips.settle(r) || r.until !== r.sentUntil) list.push(r); }
    for (let i = 0; i < list.length || !i; i += 120) { // in small parcels: the page unpacks one between two pictures
      const rides = [], K = [], lines = [], move = []; for (const r of list.slice(i, i + 120)) { r.sentUntil = r.until; const m = r.meta, own = r.own, l = r.line;
        if (l && !sent.has(l.i)) { sent.add(l.i); const o = { i: l.i, n: l.n, x: l.x.slice(), y: l.y.slice(), cum: l.cum.slice(), len: l.len, brk: l.brk, tun: l.tun }; lines.push(o); move.push(o.x.buffer, o.y.buffer, o.cum.buffer); }
        const k = r.K || r.p.flatMap((f) => [f.t - r.p[0].t, f.x, f.y]); rides.push([r.id, r.ref, r.op, r.veh, m.line, m.to, m.toEn, m.op, m.opEn, m.rail ? 1 : 0, l ? l.i : -1, own ? 1 : 0, r.p[0].t, r.p.at(-1).t, r.until === Infinity ? 0 : r.until, k.length, r.p.at(-1).b, r.p.length]); for (const v of k) K.push(v); for (const f of r.p) K.push(f.t - r.p[0].t); }
      const keys = new Float32Array(K); post({ type: 'rides', rides, keys, lines }, [keys.buffer, ...move]); await breathe(); }
    L.lines.clear(); for (const r of trips.rides.values()) r.line = null; // the page has them now; they are quickly made again
    post({ type: 'time', newest: trips.newest, shown, alive });
  }
  return {
    message(m) {
      if (m.type === 'start' || m.type === 'now') poll(); else if (m.type === 'sleep') { asleep = m.on; if (asleep) clearTimeout(timer); else poll(); } else if (m.type === 'stop') { stopped = true; clearTimeout(timer); }
      else if (m.type === 'forget') for (const i of m.lines) { sent.delete(i); if (trips) for (const r of trips.rides.values()) if (r.meta.shape === i) r.dirty = true; }
      else if (m.type === 'line' && L) { const l = shapeLine(L, m.shape), c = m.ref != null ? callsOf(L, m.ref) : null; post({ type: 'line', key: m.key, line: l && { i: l.i, n: l.n, x: l.x.slice(), y: l.y.slice(), cum: l.cum.slice(), len: l.len, brk: l.brk, tun: l.tun }, st: c ? [...c.st] : [], at: c ? [...c.at] : [] }); L.lines.delete(m.shape); }
      else if (m.type === 'routes' && L) { // which lines call at these stops, and the variants of one line
        const out = []; if (m.stops) { const S = new Set(m.stops); for (let i = 0; i < L.c.id.length; i++) for (let k = L.callFrom[i]; k < L.callFrom[i + 1]; k++) if (S.has(L.c.callStop[k])) out.push([L.c.id[i], L.c.callAt[k]]); } else for (const ref of m.refs) { const i = L.byRef.get(ref); if (i !== undefined) out.push([ref, L.c.shape[i] - 1, L.callFrom[i + 1] - L.callFrom[i], L.head.words[L.c.to[i]], L.head.words[L.c.toEn[i]], L.c.kind[i], L.c.dir[i]]); }
        const names = m.stops ? [...new Map(out.map(([ref]) => { const i = L.byRef.get(ref); return [L.head.words[L.c.name[i]] + '|' + L.c.agency[i], [L.head.words[L.c.name[i]], L.head.agencies[L.c.agency[i]][1]]]; })).values()] : null; post({ type: 'routes', key: m.key, list: out, names }); }
    } };
}
if (typeof self !== 'undefined' && self.WorkerGlobalScope && self instanceof self.WorkerGlobalScope) { const s = serve((m, t) => self.postMessage(m, t || []), new URL('./phone/', import.meta.url).href); self.onmessage = (e) => s.message(e.data); }
