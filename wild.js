// Life that nobody planned: street cats by their bowls and the bins, pigeons and crows on the squares, and people who stop: friends in a
// ring talking, somebody on a ledge, buyers and traders at the stalls. Everyone keeps off the lines where others walk.
import { CATS } from './fauna.js?v=143';
const fr = (x) => x - Math.floor(x), h = (a, b = 0, c = 0) => fr(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453), TAU = Math.PI * 2;

// People at market and in the squares use the same standing rows as a
// person waiting at a crossing. Deck and terrain are applied at placement.
function stallVisitors(stalls,out,sit) {
  for(const s of stalls){
    if(s.trader)sit(Math.floor(h(s.id,1)*8),h(s.id,2)<.22?'phone':'wait',
      s.trader[0],s.trader[1],0,Math.atan2(-s.ny,-s.nx)+(h(s.id,3)-.5)*1.1,0,0,1);
    for(let j=0;j<s.buyers.length;j++)if(h(s.id,5+j)<out){
      const [x,y]=s.buyers[j];
      sit(Math.floor(h(s.id,6+j)*8),j&&h(s.id,18)<.4?'phone':'wait',
        x,y,0,Math.atan2(s.ny,s.nx)+(h(s.id,7+j)-.5)*.94,0,0,2);
    }
  }
}

// Phones have no animal or plaza simulation. Keep a small set of nearby
// market stalls staffed using only unoccupied pose slots after all other
// uses, including cyclists, crossings, bus stops and cafe seats.
export function phoneMarket(stalls,market) {
  const nearby=[], queue=[], used=new Uint8Array(8);
  let previous;
  return {
    animals(){}, gather(){},
    still(out,x,y,clear) {
      previous=null;
      nearby.length=queue.length=0;
      if(!market())return;
      for(const s of stalls){
        const d=(s.x-x)**2+(s.y-y)**2;
        if(d<27*27)nearby.push({s,d});
      }
      nearby.sort((a,b)=>a.d-b.d);
      used.fill(0);
      stallVisitors(nearby.slice(0,12).map(q=>q.s),out,(i,pose,u,v,z,f,d,up,k)=>{
        if(used[i]===3||queue.length===20||!clear(i,pose,u,v,z,f,d,up,k))return;
        used[i]++;
        queue.push([i,pose,u,v,z,f]);
      });
    },
    supplement(person,still,x,y) {
      if(!queue.length||!market())return;
      if(still!==previous){
        previous=still;
        let n=0;
        for(const q of queue)if(!still.some(p=>Math.abs(q[2]-p[2])<.36 &&
          Math.abs(q[3]-p[3])<.36 && Math.abs(q[4]-p[4])<1))queue[n++]=q;
        queue.length=n;
      }
      for(const q of queue)if((q[2]-x)**2+(q[3]-y)**2<38*38)person(...q);
    }
  };
}

export function createWild(ctx) { // { fauna(), plazas, cell, cellOf(i, j), free(x, y, r), onWalk(x, y, r), stalls, market(), level(x, y), seen(x, y) }
  let cats = [], flocks = [], groups = [], G = null; const rings = new Map(), inRing = (r, x, y) => { let c = false; for (let i = 0, n = r.length / 2; i < n; i++) { const j = (i + 1) % n, ay = r[i * 2 + 1], by = r[j * 2 + 1]; if ((ay > y) !== (by > y) && x < r[i * 2] + (r[j * 2] - r[i * 2]) * (y - ay) / (by - ay)) c = !c; } return c; };
  function squares() { G = new Map(); for (const a of ctx.plazas) { const r = a.r[0], n = r.length / 2; let A = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; x0 = Math.min(x0, r[i * 2]); x1 = Math.max(x1, r[i * 2]); y0 = Math.min(y0, r[i * 2 + 1]); y1 = Math.max(y1, r[i * 2 + 1]); } A = Math.abs(A) / 2; if (A < 250) continue; const q = { r, A, x0, y0, x1, y1 }; for (let i = Math.floor(x0 / 120); i <= Math.floor(x1 / 120); i++) for (let j = Math.floor(y0 / 120); j <= Math.floor(y1 / 120); j++) { const k = i * 100003 + j; (G.get(k) || G.set(k, []).get(k)).push(q); } } }
  // who and what stays on one square, worked out once
  function settle(q) { let S = rings.get(q); if (S) return S; S = { groups: [], flocks: [] }; rings.set(q, S); const want = Math.min(46, Math.round(q.A / 105)), taken = [], spot = (i, r) => { const x = q.x0 + (q.x1 - q.x0) * h(q.x0 + i, 3), y = q.y0 + (q.y1 - q.y0) * h(q.y0 + i, 4); return inRing(q.r, x, y) && !taken.some((t) => Math.hypot(t[0] - x, t[1] - y) < t[2] + r + .8) && ctx.free(x, y, r) ? [x, y] : null; };
    for (let i = 0, n = 0; i < want * 5 && n < want; i++) { const u = h(q.x1 + i, 5), size = u < .34 ? 2 : u < .56 ? 3 : u < .68 ? 4 : 1, r = size > 1 ? .95 : .4, p = spot(i, r); if (!p || ctx.onWalk(p[0], p[1], r)) continue; taken.push([...p, r]); S.groups.push({ x: p[0], y: p[1], size, id: p[0] * 1.7 + p[1] * .9, late: h(p[0], p[1]) }); n++; }
    for (let i = 0, n = 0; i < 40 && n < Math.min(4, 1 + q.A / 1500); i++) { const p = spot(i + 900, 2.2); if (!p || ctx.onWalk(p[0], p[1], .4)) continue; taken.push([...p, 2.4]); S.flocks.push({ x: p[0], y: p[1], n: 5 + Math.floor(h(p[0]) * 11), id: p[0] + p[1] * 2.3, r: 2.2 }); n++; } return S; }
  const nearSquares = (x, y, R) => { if (!G) squares(); const o = new Set(); for (let i = Math.floor((x - R) / 120); i <= Math.floor((x + R) / 120); i++) for (let j = Math.floor((y - R) / 120); j <= Math.floor((y + R) / 120); j++) for (const q of G.get(i * 100003 + j) || []) o.add(q); return o; };
  return { cats: () => cats, flocks: () => flocks, groups: () => groups,
    gather(x, y) { cats = []; flocks = []; groups = []; const c = ctx.cell, R = 85; for (let i = Math.floor((x - R) / c); i <= Math.floor((x + R) / c); i++) for (let j = Math.floor((y - R) / c); j <= Math.floor((y + R) / c); j++) for (const q of ctx.cellOf(i, j).cats || []) for (let k = 0; k < q[4]; k++) { const id = q[0] * 3.1 + q[1] + k * 7.7, side = (k - (q[4] - 1) / 2) * .62 + (h(id) - .5) * .2, out = .28 + .34 * h(id, 2), px = q[0] - q[3] * side + q[2] * out, py = q[1] + q[2] * side + q[3] * out; if (ctx.onWalk(px, py, .15) || !ctx.dry(px, py)) continue; cats.push({ x: px, y: py, id, face: Math.atan2(q[3], q[2]) + (h(id, 3) - .5) * 3.4, kind: h(id, 4) < .5 ? 'catSit' : 'catLoaf', coat: CATS[Math.floor(h(id, 5) * CATS.length)], s: .92 + .2 * h(id, 6) }); }
      for (const q of nearSquares(x, y, 100)) { const S = settle(q); for (const g of S.groups) if (Math.hypot(g.x - x, g.y - y) < 100) groups.push(g); for (const f of S.flocks) if (Math.hypot(f.x - x, f.y - y) < 70) flocks.push(f); } },
    // people who stand about: sit(model, pose, x, y, height, facing)
    still(out, x, y, sit) { for (const g of groups) { if (g.late > out * .95) continue; if (g.size === 1) { sit(Math.floor(h(g.id, 1) * 8), h(g.id, 2) < .62 ? 'phone' : 'wait', g.x, g.y, 0, h(g.id, 3) * TAU); continue; } const a0 = h(g.id, 4) * TAU, r = g.size === 2 ? .42 : .30 + g.size * .10; for (let k = 0; k < g.size; k++) { const a = a0 + k * TAU / g.size + (h(g.id, k) - .5) * .3; sit(Math.floor(h(g.id, k, 5) * 8), h(g.id, k, 6) < .24 ? 'phone' : 'wait', g.x + Math.cos(a) * r, g.y + Math.sin(a) * r, 0, a + Math.PI + (h(g.id, k, 7) - .5) * .5); } }
      if(ctx.market())stallVisitors(ctx.stalls.filter(s=>Math.abs(s.x-x)<=80 &&
        (s.x-x)**2+(s.y-y)**2<=80**2),out,sit);
    },
    // The old plaza offset now controls layer order only. Matrix placement
    // adds the actual elevation, including ramps, to local sole height 0.
    // every frame, between the company's begin and flush
    animals(t, cam, night) { const F = ctx.fauna(); if (!F) return; for (const c of cats) { if ((c.x - cam.x) ** 2 + (c.y + cam.z) ** 2 > 2500 || !ctx.seen(c.x, c.y)) continue; const look = Math.sin(t * .23 + c.id) > .55 ? .22 * Math.sin(t * .9 + c.id) : 0; F.add(c.kind, c.x, c.y, 0, c.face, c.s, c.coat, 0, 0, look, .5 * Math.max(0, Math.sin(t * .8 + c.id)) * Math.sin(t * 2.3 + c.id)); }
      if (night > .5) return; for (const f of flocks) for (let k = 0; k < f.n; k++) { const id = f.id + k * 5.3, crow = k === 0 && h(f.id, 9) < .5, T = t * .16 + h(id, 1) * 9, leg = Math.floor(T), u = Math.min(1, (T - leg) * 2.2), P = (n) => { const a = h(id, n, 2) * TAU, r = f.r * Math.sqrt(h(id, n, 3)); return [f.x + Math.cos(a) * r, f.y + Math.sin(a) * r]; }, a = P(leg), b = P(leg + 1), x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u; if ((x - cam.x) ** 2 + (y + cam.z) ** 2 > 2000 || !ctx.seen(x, y)) continue; const face = Math.atan2(b[1] - a[1], b[0] - a[0]), rest = u >= 1, peck = rest ? Math.max(0, Math.sin(t * 5.2 + id * 3)) * (h(id, leg, 7) < .7 ? 1.25 : .1) : .12 * Math.sin(t * 17 + id), C = F.BIRD[crow ? 'crow' : 'pigeon']; F.add(crow ? 'crow' : 'pigeon', x, y, 0, face, .94 + .14 * h(id, 8), C[Math.floor(h(id, 5) * C.length)], 0, 0, peck, 0); } } }; }
