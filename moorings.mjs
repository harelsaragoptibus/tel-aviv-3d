import {levelMaterial} from './berth-field.mjs?v=141';
import * as THREE from 'three';
import { Kit } from './towers.js?v=141';

// Survey outlines are in decimetres, east/north pairs followed by full width.
// Follow the chain through elbows, including the ~4 m final link of a longer
// access ramp. Sampling the town/sea step at every vertex twists a deck.
export function pierPlan(piers, level, drop, terrain=()=>0) {
  const spans = [], low = .55 - drop, quay = .04, ramp = 11;
  const ashore = (x,y) => level(x,y) > -drop/2;
  for (const [id,f] of piers.entries()) {
    const half = f.at(-1)/20, nodes = [], chain = [];
    let distance = 0;
    for (let i = 0; i < f.length-1; i += 2) {
      const x = f[i]/10, y = f[i+1]/10, prev = nodes.at(-1);
      if (prev) {
        const dx = x-prev.x, dy = y-prev.y, L = Math.hypot(dx,dy);
        if (!L) continue;
        const ux = dx/L, uy = dy/L, mx = (x+prev.x)/2, my = (y+prev.y)/2;
        const wall = ashore(mx-uy*(half+.4),my+ux*(half+.4)) !== ashore(mx+uy*(half+.4),my-ux*(half+.4));
        chain.push({id, x:prev.x, y:prev.y, ux, uy, from:distance, L, half, wall});
        distance += L;
      }
      nodes.push({x,y,distance,high:ashore(x,y)});
    }
    if (!chain.length) continue;
    // Short hinged plates bridge the measured gap between the ends of
    // some Jaffa fingers and the quay. Keep the survey endpoints intact.
    for (const end of [-1,1]) {
      const i = end === -1 ? 0 : -1, p = chain.at(i), node = nodes.at(i);
      if (p.wall || !ashore(node.x+2*end*p.ux,node.y+2*end*p.uy)) continue;
      node.high = true;
      let gap = 0;
      for (const v of [-half,0,half]) {
        let d = 0;
        while (d < 2 && !ashore(node.x+d*end*p.ux-v*p.uy,node.y+d*end*p.uy+v*p.ux)) d += .05;
        gap = Math.max(gap,d);
      }
      if (gap > 0) {
        const length=gap+.08;
        p.plate={end,length,land:terrain(node.x+length*end*p.ux,node.y+length*end*p.uy)};
      }
    }
    for (const [i,p] of chain.entries()) {
      const {x,y,ux,uy,L,from,wall} = p;
      const changes = nodes.filter(n => n.high !== wall).map(n => n.distance-from);
      p.breaks = [0,...changes.flatMap(s => [s-ramp,s+ramp]).filter(s => s>0 && s<L),L].sort((a,b) => a-b);
      p.height = s => {
        let d = ramp;
        for (const q of changes) d = Math.min(d,Math.abs(s-q));
        // The floating fingers stay on sea datum. Only the abutment
        // follows the shore. Interpolate the surveyed shore height down
        // the ramp as part of the same grade as the slab and fittings.
        const t=wall ? d/ramp : 1-d/ramp;
        return t>0 ? low+(quay+terrain(x+s*ux,y+s*uy)-low)*t : low;
      };
      p.at = (s,v=0,dz=0) => {
        const next = s === 0 ? chain[i-1] : s === L ? chain[i+1] : null;
        // Both segments share the same mitre at a turn.
        const k = next ? v/(1 + ux*next.ux + uy*next.uy) : v;
        return [x+s*ux-k*(uy+(next?.uy||0)), y+s*uy+k*(ux+(next?.ux||0)), p.height(s)+dz];
      };
      p.stations = [];
      for (let s = 5; s < L-1; s += 11) if (Math.abs(p.height(s-.2)-p.height(s+.2)) < .001)
        p.stations.push({s,side:s%2 ? -1 : 1});
      spans.push(p);
    }
  }
  return spans;
}

// Local dimensions of the stern decks in beachkit, before instance scale.
// The boats face out from these berths. Use the transom edge as the
// fairlead so short lines drop outside the hull, clear of its overhang.
const fittings = { sail:[10,1.02], power:[8,1.05], fish:[9,1.22] };
export function berthLines(spans, boats, level, drop) {
  const lines = [];
  for (const [kind,rows] of Object.entries(boats)) {
    const [length,h] = fittings[kind];
    for (const [x,y,z,yaw,scale] of rows) {
      const water = level(x,y);
      if (water > .10-drop) continue;
      const ca = Math.cos(yaw), sa = Math.sin(yaw), back = (length/2-.01)*scale;
      const X = x-ca*back, Y = y-sa*back;
      let best = null, gap = 4.5;
      for (const p of spans) {
        if (p.wall) continue;
        const offset = (Y-p.y)*p.ux-(X-p.x)*p.uy, side = Math.sign(offset);
        if (side*(sa*p.ux-ca*p.uy) < .75) continue;
        const along = (X-p.x)*p.ux+(Y-p.y)*p.uy, d = Math.abs(offset)-p.half;
        if (along<.5 || along>p.L-.5 || d<.09 || d>=gap || p.height(along)>.56-drop) continue;
        best = {p,side};
        gap = d;
      }
      if (!best) continue;
      const {p,side} = best, top = water+z+(h+.06-.07)*scale;
      for (const v of [-1,1]) {
        const a = [X-sa*v*.88*scale,Y+ca*v*.88*scale,top];
        const s = (a[0]-p.x)*p.ux + (a[1]-p.y)*p.uy;
        let q = s-v*side*Math.min(.55,(gap+.15)*.35);
        for (const post of p.stations) if (post.side===side && Math.abs(q-post.s)<.40)
          q = post.s + (s>=post.s ? .44 : -.44);
        if (q<.35 || q>p.L-.35 || p.height(q)>.56-drop) continue;
        if (lines.some(l => l.p===p && l.side===side && Math.abs(q-l.s)<.35)) continue;
        const b = p.at(q,side*(p.half-.14));
        const dx = a[0]-b[0], dy = a[1]-b[1], d = Math.hypot(dx,dy);
        if (d<.24 || d>4.8 || ca*dx+sa*dy<.52*d) continue;
        lines.push({a,b,d,p,s:q,side,yaw});
      }
    }
  }
  return lines;
}

function deck(k,p,drop) {
  const {half:w,at,breaks} = p;
  const concrete = k.col(0xbcb6a6), edge = k.col(0xd1cfc2), skirt = k.col(0x7b807c);
  const bottom = q => [q[0],q[1],-drop-.15];
  for (let i = 1; i < breaks.length; i++) {
    const a = breaks[i-1], b = breaks[i];
    k.quad(at(a,-w),at(b,-w),at(b,w),at(a,w),concrete);
    for (const v of [-w,w]) {
      const A = at(a,v,-.115), B = at(b,v,-.115);
      k.quad(A,B,at(b,v),at(a,v),edge);
      k.quad(bottom(A),bottom(B),B,A,skirt);
      k.bar(at(a,v,-.30),at(b,v,-.30),.14,.15,0x323b3e);
    }
  }
  for (const s of [0,p.L]) {
    const A = at(s,-w), B = at(s,w);
    k.quad(bottom(A),bottom(B),B,A,skirt);
  }
  if (p.plate) {
    const {end,length} = p.plate, s = end===1 ? p.L : 0, a = at(s);
    k.bar([a[0]-end*.1*p.ux,a[1]-end*.1*p.uy,a[2]-.05],
      [a[0]+end*length*p.ux,a[1]+end*length*p.uy,p.plate.land-.03],2*w,.06,0x999e9c);
  }
}

function hardware(base,detail,p,lowq) {
  const {half:w,at,ux,uy,L} = p, angle = Math.atan2(uy,ux)*180/Math.PI;
  const bays = Math.round(L/2.2);
  for (let i=1;i<bays;i++) {
    const s = L*i/bays, k = detail(at(s));
    k.quad(at(s-.013,-w,.006),at(s+.013,-w,.006),at(s+.013,w,.006),at(s-.013,w,.006),k.col(0x827d70));
  }
  for (const {s,side} of p.stations) {
    const v = side*(w-.25), [x,y,z] = at(s,v), k = detail([x,y]);
    k.box(x,y,z,.31,.32,.08,angle,0x656e72);
    // The blue column itself remains visible when its trim is too small.
    base.box(x,y,z,.22,.22,.90,angle,0x4e6f86);
    k.box(x,y,z+.86,.26,.26,.065,angle,0xbec6c8);
    if (!lowq) {
      const [a,b] = at(s,v-side*.114);
      k.box(a,b,z+.51,.14,.022,.23,angle,0x283844);
      for (const t of [-.04,.04]) k.box(a+t*ux,b+t*uy,z+.62,.055,.04,.06,angle,0xcdcbbe);
    }
  }
}

function tie(k,{a,b,d,p,s,side,yaw}) {
  const angle = Math.atan2(p.uy,p.ux)*180/Math.PI;
  k.box(...b,.12,.085,.095,angle,0x5e6567);
  k.bar(p.at(s-.15,side*(p.half-.14),.087),p.at(s+.15,side*(p.half-.14),.087),.065,.045,0x919a9b);
  k.box(a[0]+.052*Math.cos(yaw),a[1]+.052*Math.sin(yaw),a[2]-.02,.13,.09,.155,yaw*180/Math.PI,0x9ea5a3);
  const A = [a[0],a[1],a[2]+.11], B = [b[0],b[1],b[2]+.08];
  const mid = [(a[0]+b[0])*.5,(a[1]+b[1])*.5,(A[2]+B[2])*.5-Math.min(.12,.055*d)];
  // A small three-sided line with a shared section through the slack point.
  const nx = (a[1]-b[1])*.014/d, ny = (b[0]-a[0])*.014/d;
  const rope = Math.floor(s*3)%3 ? 0xd4c8aa : 0x454d59;
  const section = ([x,y,z]) => [[x+nx,y+ny,z-.008],[x-nx,y-ny,z-.008],[x,y,z+.016]];
  const start = section(A), slack = section(mid), end = section(B);
  for (let i=0;i<3;i++) {
    const j = (i+1)%3;
    k.quad(start[i],start[j],slack[j],slack[i],k.col(rope));
    k.quad(slack[i],slack[j],end[j],end[i],k.col(rope));
  }
}

export function addMoorings({piers,boats,level,drop,chunks,lowq,Lit,finish,terrain}) {
  const spans = pierPlan(piers,level,drop,terrain);
  const decks = new Map(), near = new Map();
  function batch(bins,key) {
    if (!bins.has(key)) bins.set(key,new Kit());
    return bins.get(key);
  }
  const detail = ([x,y]) => batch(near,Math.floor(x/100)*100003+Math.floor(y/100));
  for (const p of spans) {
    const base = batch(decks,p.x < -3000);
    deck(base,p,drop);
    hardware(base,detail,p,lowq);
  }
  if (!lowq) for (const line of berthLines(spans,boats,level,drop)) tie(detail(line.b),line);
  const metal = new Lit({vertexColors:true,side:THREE.DoubleSide});
  const concrete = finish(new Lit({vertexColors:true,side:THREE.DoubleSide}));
  levelMaterial(metal); levelMaterial(concrete);
  for (const bins of [decks,near]) for (const k of bins.values()) {
    const close = bins === near;
    const m = new THREE.Mesh(k.geometry(),close ? metal : concrete);
    m.userData.hill=false;
    m.userData.flatBase = m.userData.noPhoto = true;
    m.userData.coast = close ? 'pier fittings' : 'piers';
    m.receiveShadow = true;
    m.castShadow = !lowq && !close;
    m.raycast = () => {};
    const {x,z} = m.geometry.boundingSphere.center;
    chunks.push({m,x,y:-z,reach:1600,max:close ? 110 : 0});
  }
  return spans;
}
