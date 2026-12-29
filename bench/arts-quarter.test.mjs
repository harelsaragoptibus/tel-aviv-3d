import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, MeshStandardMaterial, MeshDepthMaterial, Ray, Texture, Vector3 } from 'three';
import { Kit } from '../towers.js';
import { createCivic } from '../civic.js';
import { buildKnown, dressKnown } from '../known.js';
import { setHouses, watch } from '../hill.js?v=141';
import { amirWing, mainMuseum } from '../arts-museum.mjs';
import { operaGate, courtSeat, courtPlanter, courtShrub, courtClay } from '../arts-court.mjs';

function make(build) {
  const K = new Kit();
  K.glass = new Kit();
  K.signs = [];
  K.sign = (...args) => K.signs.push(args);
  build(K);
  return K;
}

function intersections(K, origin, direction) {
  const ray = new Ray(origin, direction), point = new Vector3(), distances = [];
  const A = new Vector3(), B = new Vector3(), C = new Vector3();
  for (const P of [K.P, K.glass.P]) for (let i = 0; i < P.length; i += 9) {
    A.fromArray(P, i); B.fromArray(P, i+3); C.fromArray(P, i+6);
    if (ray.intersectTriangle(A, B, C, false, point)) distances.push(point.distanceTo(origin));
  }
  return distances.sort((a,b) => a-b);
}

test('Amir has an actual recessed entrance and cut windows facing the south plaza', () => {
  const K = make(amirWing);
  const len = Math.hypot(60.9, 15.6), u = 60.9 / len, v = 15.6 / len;
  const depth = (s, z) => {
    const eye = new Vector3(-748.5 + u*s + 8*v, z, 1171.4 - v*s + 8*u);
    return intersections(K, eye, new Vector3(-v,0,-u))[0] - 8;
  };
  assert.ok(Math.abs(depth(29.12, 1.77) - 4.745) < .001);
  assert.ok(Math.abs(depth(11.2, 7.8) - .34) < .001);
  assert.ok(Math.abs(depth(13.6, 7.8)) < .001);
  assert.ok(Math.abs(depth(31.6, 10)) < .001);
  assert.equal(K.signs.length, 1);
  assert.ok(Math.abs(K.signs[0][5] - 165.63) < .02);
});

test('surveyed roof heights, non-degenerate geometry and bounded cost', () => {
  for (const [build, top, budget] of [[amirWing,26,1350],[mainMuseum,20.4,650],[operaGate,18.6,1800]]) {
    const K = make(build);
    assert.ok((K.P.length + K.glass.P.length) / 9 <= budget);
    let height = 0;
    for (const P of [K.P, K.glass.P]) for (let i = 0; i < P.length; i += 9) {
      const a = new Vector3().fromArray(P, i), b = new Vector3().fromArray(P,i+3), c = new Vector3().fromArray(P,i+6);
      height = Math.max(height,a.y,b.y,c.y);
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq() > 1e-13, build.name + ' triangle ' + i/9);
    }
    assert.ok(Math.abs(height-top) < .00001);
  }
});

test('Opera gate keeps six metres clear at walking height and suspends its pendant on the arch axis', () => {
  const K = make(operaGate), len = Math.hypot(1,14.6), u = 1/len, v = -14.6/len;
  const distance = (w,z) => intersections(K, new Vector3(-771.6 - u - v*w,z,1252 + v - u*w), new Vector3(u,0,-v))[0];
  for (const offset of [-2.99, 0, 2.99]) for (const z of [1.2, 2.5, 4]) assert.equal(distance(offset,z), undefined);
  assert.ok(distance(3.4,1.2) < 1.02);
  assert.ok(distance(0,10.5) > 7 && distance(0,10.5) < 9);
});

test('all four feet rotate with the court bench, and soil, rim and plant stems remain in contact', () => {
  for (const angle of [475,510,410]) {
    const K = make(k => courtSeat(k,0,0,angle)), a = angle*Math.PI/180;
    for (const s of [-.83,.83]) for (const t of [-.185,.185]) {
      const origin = new Vector3(s*Math.cos(a) - t*Math.sin(a), 1, -(s*Math.sin(a)+t*Math.cos(a)));
      const y = intersections(K,origin,new Vector3(0,-1,0)).map(d=>1-d);
      for (const h of [.438,.5,.567]) assert.ok(y.some(v=>Math.abs(v-h)<1e-6), h);
    }
  }
  const plants = [], K = make(k => courtPlanter(k,0,0,(_, ...p)=>plants.push(p), 5));
  assert.equal(plants.length, 2);
  for (const [x,y] of plants) {
    const hits = intersections(K,new Vector3(x,1,-y),new Vector3(0,-1,0));
    for (const h of [.53,.88]) assert.ok(hits.some(d=>Math.abs(d+h-1)<1e-6));
  }
});

test('phone plants use only the broadleaf atlas cell and the clay finish stays inside the court', () => {
  const g = courtShrub(), { position, normal, uv } = g.attributes;
  assert.equal(g.index.count/3, 28);
  for (let i = 0; i < position.count; i++) {
    assert.ok(Math.hypot(position.getX(i),position.getZ(i)) < .51);
    assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal,i).length()-1) < 1e-6);
    assert.ok(uv.getX(i)>0 && uv.getX(i)<.25 && uv.getY(i)>.5 && uv.getY(i)<1);
  }
  const world = new Group(), finishes = [], potted = [[-750,-1224,.5,.6,2],[-760,-1230,.5,.6,3]];
  const known = buildKnown({world, Lit:MeshStandardMaterial, lowq:true, flat:()=>{},
    surface:(m,id,finish)=>{finishes.push([id,finish]); return m;},
    potted, leafMat:new MeshStandardMaterial(), leafDepth:new MeshDepthMaterial()});
  assert.deepEqual(finishes,[[2,courtClay],[7,undefined]]);
  const batches = world.children.filter(m=>m.isInstancedMesh);
  assert.equal(batches.length,1);
  assert.equal(batches[0].count,2);
  known.tick(-765,-1230,true);
  assert.equal(batches[0].visible,true);
  known.tick(0,0,true);
  assert.equal(batches[0].visible,false);
});

test('shared night glass and lettering keep plaza vertices together and unrelated house lifts intact', async () => {
  setHouses([{pts:[[-875,-1300],[-570,-1300],[-570,-1040],[-875,-1040]]},
    {pts:[[-560,-960],[-280,-960],[-280,-720],[-560,-720]]}],()=>1);
  const selected = ['museum','operahouse','amir','ichilov'];
  for (const lowq of [false,true]) {
    const world = new Group(), sizes = [], plants = [];
    watch(world);
    const { made } = await createCivic({world, lowq, Lit:MeshStandardMaterial, grain:m=>m,
      yieldBatch:async()=>{}, skip:{has:k=>!selected.includes(k)}, plant:(...a)=>plants.push(a),
      canvasTex:(w,h,draw)=>{
        sizes.push([w,h]);
        draw({fillText(){},scale(){},measureText:t=>({width:t.length*20})});
        return new Texture();
      }});
    assert.equal(Object.keys(made).length,4);
    assert.equal(plants.length,16);
    if (lowq) assert.deepEqual(sizes,[[512,256]]);
    for (const key of ['glass','lettering']) {
      const m = world.children.find(o=>o.userData.civic===key), { position, aLift } = m.geometry.attributes;
      let plaza = 0, other = 0;
      for (let i=0; i<position.count; i++) {
        if (position.getX(i)<-560) { plaza++; assert.equal(aLift?.getX(i) || 0, 0); }
        else if (aLift?.getX(i)>0) other++;
      }
      assert.ok(plaza>0);
      if (!lowq || key==='glass') assert.ok(other>0);
    }
  }
});

test('only the Cameri street-level threshold replaces generic stairs, without moving survey data', () => {
  const ring = [...Array(13).fill([-753,-1231]), [-768.89,-1253.67]];
  const golda = {
    pts:ring, doors:[{e:108,c:7,n:19},{e:108,c:8,n:21},{e:20,c:0,n:11}],
    vols:[{variant:6},{pts:ring,y1:10.5,variant:6}]
  };
  const buildings = Array(18049).fill({});
  buildings[18048] = golda;
  dressKnown(buildings, {}, {STONE:8});
  assert.deepEqual(golda.doors.map(d => !!d.plazaEntry), [true,false,false]);
  assert.deepEqual(golda.doors.map(d => d.n), [19,21,11]);
  assert.deepEqual(golda.pts[13], [-768.89,-1253.67]);
  assert.deepEqual(golda.vols[1].pts[13], [-766.96,-1253.54]);
  assert.equal(golda.vols[1].y1, 10.5);
});

test('the Gan Ha’ir gallery and Dellal use the same leaf batch on phones', async () => {
  const plants = [];
  const { made } = await createCivic({world:new Group(), lowq:true, Lit:MeshStandardMaterial, grain:m=>m,
    yieldBatch:async()=>{}, skip:{has:k=>!['ganhair','dellal'].includes(k)}, plant:(...a)=>plants.push(a)});
  assert.ok(made.ganhair && made.dellal);
  assert.equal(plants.filter(([x,y,z])=>x < -2700 && z===0).length,16);
  assert.ok(plants.some(([x,y,z])=>x > -1300 && z>7));
  assert.ok(plants.every(p=>p.every(Number.isFinite)));
});
