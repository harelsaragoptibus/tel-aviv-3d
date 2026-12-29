import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, MeshStandardMaterial } from 'three';
import { setLevel, level, DROP } from '../level.js';
import { yacht } from '../beachkit.js';
import { addMoorings, berthLines, pierPlan } from '../moorings.mjs';
import { coastalPages } from '../coastal-pages.mjs';

const {pier,low} = JSON.parse(readFileSync(new URL('../coast.json',import.meta.url)));
setLevel(low);
const spans = pierPlan(pier,level,DROP);
const sail = [[-2453.2,-124.4,.02,168*Math.PI/180,1.08],[-2451,-111.7,.02,168*Math.PI/180,1.18]];

test('all survey chains meet across turns, float level, and land at the quay', () => {
  assert.equal(spans.length,22);
  const joints = new Map();
  for (const [index,p] of spans.entries()) {
    const prev = spans[index-1];
    if (prev?.id === p.id) for (const v of [-p.half,p.half]) {
      const a = prev.at(prev.L,v), b = p.at(0,v);
      assert.ok(a.every((q,i) => Math.abs(q-b[i])<1e-7));
    }
    for (const s of [0,p.L]) {
      const [x,y,z] = p.at(s);
      const key = [x.toFixed(1),y.toFixed(1)].join();
      if (joints.has(key)) assert.ok(Math.abs(joints.get(key)-z)<1e-7);
      joints.set(key,z);
      assert.ok(z>=.55-DROP && z<=.041);
    }
    if (p.plate) {
      const {end,length} = p.plate, s = end>0 ? p.L : 0;
      for (const v of [-p.half,0,p.half]) {
        const [x,y,z] = p.at(s,v);
        assert.ok(z>0 && level(x+end*p.ux*length,y+end*p.uy*length)>-DROP/2);
      }
    }
    for (let i=1;i<p.breaks.length;i++) {
      const a = p.breaks[i-1], b = p.breaks[i];
      assert.ok(Math.abs(p.height(a)-p.height(b))<=(b-a)*.18);
      assert.ok(Math.abs(p.height((a+b)/2)-(p.height(a)+p.height(b))/2)<.0001);
    }
  }
  assert.ok(spans.filter(p=>p.plate).length>=7);
});

test('two surveyed sterns tie at the rim, clear of service boxes and the walking surface', () => {
  const snapshot = structuredClone(sail);
  const lines = berthLines(spans,{sail},level,DROP);
  assert.equal(lines.length,4);
  assert.deepEqual(sail,snapshot);
  for (const [i,{a,b,p,s,d,side}] of lines.entries()) {
    const [x,y,z,r,f] = sail[i>>1];
    const u = ((a[0]-x)*Math.cos(r)+(a[1]-y)*Math.sin(r))/f;
    assert.ok(Math.abs(u+4.99)<1e-6 && Math.abs(a[2]-(-DROP+z+1.01*f))<1e-6);
    assert.ok(d>.25 && d<.70);
    assert.deepEqual(b,p.at(s,side*(p.half-.14)));
    assert.ok(p.stations.every(q=>q.side!==side || Math.abs(q.s-s)>.39));
    assert.equal(b[2],.55-DROP);
  }
  assert.equal(berthLines(spans,{sail:sail.map(([x,y,z,r,f])=>[x,y,z,r+Math.PI,f])},level,DROP).length,0);
});

test('pier details are local on both profiles, rope geometry only on the close desktop', () => {
  function sample(lowq,boats) {
    const world = new Group(), chunks = coastalPages(world);
    addMoorings({piers:pier,boats,level,drop:DROP,chunks,lowq,Lit:MeshStandardMaterial,finish:m=>m});
    chunks.publish();
    const count = (x,y,h) => {
      chunks.tick(x,y,h,true);
      let near = 0, base = 0;
      world.traverseVisible(m=>{
        if (!m.geometry) return;
        const p = m.geometry.attributes.position;
        assert.ok(m.userData.flatBase && p.array.every(Number.isFinite));
        if (m.userData.coast==='pier fittings') near += p.count/3;
        else base += p.count/3;
      });
      return {near,base};
    };
    assert.deepEqual(count(0,0,2),{near:0,base:0});
    assert.equal(count(-2448,-137,160).near,0);
    const {near,base} = count(-2448,-137,2);
    assert.ok(base>0 && base<1500 && near>0 && near<6000);
    assert.deepEqual(count(0,0,2),{near:0,base:0});
    return near;
  }
  assert.equal(sample(true,{sail}),sample(true,{}));
  const extra = sample(false,{sail})-sample(false,{});
  assert.ok(extra>0 && extra<=4*48);
});

test('the close yacht has four bimini struts, a wheel pedestal, spokes and four fender ropes', () => {
  const p = yacht().attributes.position;
  const tube = (a,b,radius) => {
    const at = (q,i) => Math.hypot(p.getX(i)-q[0],p.getY(i)-q[1],p.getZ(i)-q[2])<=radius;
    for (let i=0;i<p.count;i+=3) {
      const t = [i,i+1,i+2];
      if (t.some(j=>at(a,j)) && t.some(j=>at(b,j))) return true;
    }
    return false;
  };
  assert.ok(tube([-3.50,.94,0],[-3.50,1.50,0],.065));
  assert.ok(tube([-3.7,1.14,0],[-3.7,1.86,0],.014));
  for (const s of [-1,1]) {
    for (const i of [-1,1]) assert.ok(tube([-2.9+i*.56,1.17,s*.95],[-2.9+i*.85,2.35+.20*Math.cos(1.3)-.015,s],.024));
    for (const j of [2,5]) {
      const t = -.9+1.87*j/7, x = t*4.9, h = 1.02+.32*Math.max(0,t)**2+.06*t*t;
      const w = f => 1.575*(f<0 ? 1-.28*(-f)**2.6 : (1-f**2.2)**.62);
      const u = ((h-.085+.18)/(h+.18))**.8;
      const eye = w(x/5)*(.75+.25*u)*u**.42+.111;
      assert.ok(tube([x,h+.58,s*w(t)*.94],[x,h-.10,s*eye],.017));
    }
  }
  assert.ok(p.count/3<=1200);
});
