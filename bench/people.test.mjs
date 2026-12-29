import test from 'node:test';
import assert from 'node:assert/strict';
import { parties, locate, tangents, PERSON, wear, Manners } from '../passers.js?v=143';

// a bending pavement whose free width changes along the way
function run(id, width, n) {
  const p = Array.from({ length: 34 }, (_, i) => [i * 2, 6 * Math.sin(i / 7)]);
  p.dist = new Float64Array(p.length);
  for (let i = 1; i < p.length; i++) p.dist[i] = p.dist[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  p.lo = p.map((_, i) => width / 2 + .15 * Math.sin(i) ** 2); p.hi = p.map((_, i) => width / 2 + .15 * Math.cos(i / 2) ** 2);
  tangents(p); return { p, L: p.dist.at(-1), n, id, blk: () => false };
}

test('walkers of one pavement never touch, never leave it and never leap', () => {
  for (const width of [.1, .6, 1.3, 2.6]) for (let id = 1; id < 9; id++) {
    const r = run(id * 13.7, width, 14), all = parties(r, 8), a = {}, b = {}; assert.ok(all.length);
    const last = new Map();
    for (let t = 0; t < 160; t += .25) {
      const at = all.map((w) => { const o = locate(w, w.u0 + w.sp * t, {}); return [o.x, o.y, w]; });
      for (let i = 0; i < at.length; i++) {
        const [x, y, w] = at[i], was = last.get(w);
        if (was) assert.ok(Math.hypot(x - was[0], y - was[1]) < 2.2 * .25 + .02, `leap at ${width}`);
        last.set(w, [x, y]);
        let off = 9; for (let k = 0; k + 1 < r.p.length; k++) { const p = r.p[k], q = r.p[k + 1], dx = q[0] - p[0], dy = q[1] - p[1], s = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))); off = Math.min(off, Math.hypot(x - p[0] - dx * s, y - p[1] - dy * s)); }
        assert.ok(off < Math.max(width / 2 + .15, .2) + .06, `off the pavement by ${off} at ${width}`);
        for (let j = 0; j < i; j++) assert.ok(Math.hypot(at[j][0] - x, at[j][1] - y) > .34, `touching at ${width}: ${Math.hypot(at[j][0] - x, at[j][1] - y)}`);
      }
    }
  }
});

test('two walks that cross: one waits, nobody walks through anybody', () => {
  const straight = (id, dx, dy) => { const p = Array.from({ length: 31 }, (_, i) => [dx * (i - 15) * 2, dy * (i - 15) * 2]); p.dist = Float64Array.from(p, (_, i) => i * 2); p.lo = p.map(() => .8); p.hi = p.map(() => .8); tangents(p); return { p, L: 60, n: 9, id, blk: () => false }; };
  let close = 0, seen = 0; for (let s = 0; s < 12; s++) { const A = parties(straight(3 + s, 1, 0), 8), B = parties(straight(41 + s, 0, 1), 8), all = [...A, ...B]; let lead = null; all.forEach((w, i) => { w.num = i; if (w.mate) w.lead = lead; else lead = w; }); const m = new Manners(); for (let t = 0; t < 90; t += 1 / 30) { for (const w of all) locate(w, w.u0 + w.sp * t - (w.lead || w).lag, w); m.step(all, t, []); for (const a of A) for (const b of B) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 2) seen++; if (d < .34) close++; } } }
  assert.ok(seen > 1000); assert.ok(close / seen < .004, `${close} of ${seen}`);
});

test('a street of people wears many different clothes', () => { const S = new Set(); for (let i = 0; i < 400; i++) S.add(wear(i * .137, i % 7 === 0)); assert.ok(S.size > 180); assert.ok(PERSON > .45); });

test('market groups keep their spacing as the aisle widens and narrows',()=>{
  let people=0,prams=0,pairs=0;
  for(const width of [.8,1.94,2.1,3.4])for(let id=1;id<6;id++){
    const r=run(id*3.2,width,49);
    r.market=r.aisle=true;
    const shoppers=parties(r,8);
    for(const w of shoppers){
      people++;
      prams+=w.has==='pram';
      pairs+=!!w.mate;
    }
    for(let t=0;t<152;t+=.45){
      const points=shoppers.map(w=>locate(w,w.u0+w.sp*t,{}));
      for(let i=0;i<points.length;i++)for(let j=0;j<i;j++){
        const a=points[i], b=points[j];
        assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>.35);
      }
    }
  }
  assert.ok(people>700 && pairs>40 && prams<people*.075);
});
