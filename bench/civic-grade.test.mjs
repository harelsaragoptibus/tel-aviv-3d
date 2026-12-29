import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { Kit } from '../towers.js';
import { watch, hillAt, setHouses } from '../hill.js?v=142';
import { createCivic, applyCivic } from '../civic.js';
import { civicGrade, addCivic } from '../civic-grade.mjs';

const scene = () => { const world = new Group(); watch(world); return world; };
const mesh = K => new Mesh(K.geometry(),new MeshStandardMaterial());
const height = ({position:p,aLift:a},i) =>
  p.getY(i) + (a?.getX(i) || hillAt(p.getX(i),-p.getZ(i)));
const kit = () => Object.assign(new Kit(),{glass:new Kit()});
const colour = [1,1,1];
const house = {pts:[[-4484,-5583],[-4460,-5583],[-4460,-5568],[-4484,-5568]]};
setHouses([house], () => 1);


test('a roof that crosses a steep plot boundary has one level and planted wall feet', () => {
  const K = kit(), world = scene();
  // One triangle centre falls on the building. The other is past its boundary.
  const grades = civicGrade({44393:house}), model = grades.track('peres',K,[]);
  const a = [-4500,-5581,12], b = [-4468,-5581,12], c = [-4468,-5570,12], d = [-4500,-5570,12];
  K.quad(a,b,c,d,colour);
  K.quad([a[0],a[1],0],[b[0],b[1],0],b,a,colour);
  const baseline = mesh(K); world.add(baseline);
  const original = baseline.geometry.attributes;
  assert.ok(Math.abs(height(original,0)-height(original,3)) > .1);
  const fixed = mesh(K); addCivic(world,fixed,model.end());
  const g = fixed.geometry.attributes;
  assert.equal(height(g,0),height(g,3)); assert.equal(height(g,2),height(g,4));
  for (const i of [0,1,2,3,4,5,8,10,11]) assert.equal(height(g,i),12+Math.fround(house.hl));
  assert.equal(height(g,6),hillAt(a[0],a[1]));
  assert.equal(height(g,7),hillAt(b[0],b[1]));
  assert.notEqual(height(g,6),height(g,7));
});

test('ground and raised spans can share a glass or lettering buffer with unrelated geometry', () => {
  const world = scene(), grades = civicGrade({16551:{hl:0}}), signs = [];
  const K = kit(), pane = () => K.glass.quad([-4480,-5579,0],[-4470,-5579,0],[-4470,-5579,5],[-4480,-5579,5],colour);
  const other = grades.track('elsewhere',K,signs); pane(); signs.push('unrelated'); other.end();
  const grade = grades.track('ariela',K,signs); pane(); signs.push('on wall');
  grade.end();
  const court = grades.track('museum',K,signs); pane(); signs.push('court'); court.end();
  assert.deepEqual(grades.glass,grades.lettering);
  for (const spans of [grades.glass,grades.lettering]) {
    const m = mesh(K.glass); addCivic(world,m,spans);
    const g = m.geometry.attributes;
    assert.ok(g.aLift.getX(2) > 1);
    assert.ok(g.position.getY(0) < 0); // default wall seating remains in effect
    assert.equal(g.position.getY(6),0);
    assert.equal(height(g,6),hillAt(-4480,-5579));
    assert.equal(height(g,8),5+Math.fround(.0001)); // exactly 0 means terrain in GLSL
    assert.equal(height(g,14),5+hillAt(-4470,-5579));
  }
});

async function civic(keys,list) {
  const world = scene();
  const result = await createCivic({world,list,grain:m=>m,Lit:MeshStandardMaterial,
    skip:{has:k=>!keys.includes(k)},yieldBatch:async()=>{},
    canvasTex(w,h,draw){draw({measureText(){return {width:90};},fillText(){}});return new Texture();}});
  for (const key of keys) assert.ok(result.made[key],key);
  return Object.fromEntries(world.children.map(m=>[m.userData.civic,m.geometry.attributes]));
}

test('Dizengoff Center facade, glazed bands and signs share a datum above the street doors', async () => {
  const groups = await civic(['dizcenter'],{22691:{hl:12.28}});
  for (const name of ['dizcenter','glass','lettering']) {
    const g = groups[name]; let n = 0;
    for (let i=0;i<g.position.count;i++) if (g.position.getY(i)>3) {
      assert.equal(g.aLift.getX(i),Math.fround(12.28)); n++;
    }
    assert.ok(n>0);
  }
  assert.ok(groups.dizcenter.aLift.array.includes(0));
});

test('Elifelet roof and frame share the station level while access follows the terrain', async () => {
  const {elifelet:g} = await civic(['elifelet'],{40395:{hl:4.85}});
  let deck = 0, roof = 0;
  for (let i=0;i<g.position.count;i++) {
    const z = g.position.getY(i);
    if (z>5) { assert.equal(g.aLift.getX(i),Math.fround(4.85)); roof++; }
    if (Math.abs(z-.06)<.001) { assert.equal(g.aLift.getX(i),0); deck++; }
  }
  assert.ok(deck>0 && roof>0);
});

test('the Tel Aviv Towers garden sits on three surveyed roofs, with no split triangles', async () => {
  const list = {10358:{h:9.3,roofY:8.55,hl:7.36},8035:{h:8.3,roofY:7.4,hl:9.01},
    6918:{h:9.6,roofY:8.85,hl:10.28}};
  const neighbour = {};
  applyCivic({...list,7059:neighbour},[],[]);
  assert.deepEqual(neighbour,{});
  assert.ok(Object.values(list).every(b=>b.roofed));
  const {podium:g} = await civic(['podium'],list);
  const bases = new Map(Object.values(list).map(b=>[Math.fround(b.hl),b.roofY]));
  assert.equal(new Set(g.aLift.array).size,3);
  const contact = new Set();
  for (let i=0;i<g.position.count;i+=3) {
    const h = g.aLift.getX(i);
    for (let k=i;k<i+3;k++) {
      assert.equal(g.aLift.getX(k),h);
      assert.ok(g.position.getY(k)>=bases.get(h)-.101);
      if (Math.abs(g.position.getY(k)-bases.get(h))<.101) contact.add(h);
    }
  }
  assert.equal(contact.size,3);
  const base = new Set(), walls = new Set(), roof = new Set();
  const tint = new Kit().col('#95adb3');
  for (let i=0;i<g.position.count;i++) {
    const p=g.position, z=p.getY(i), k=p.getX(i)+','+p.getZ(i);
    if (Math.abs(g.color.getX(i)-tint[0])<.00001 && Math.abs(g.color.getY(i)-tint[1])<.00001) {
      if (Math.abs(z-8.8)<.001) base.add(k);
      else if (Math.abs(z-11.05)<.001) walls.add(k);
    } else if (Math.abs(z-11.05)<.001) roof.add(k);
  }
  assert.equal(base.size,4);
  assert.deepEqual(walls,base);
  for (const k of walls) assert.ok(roof.has(k),'pool roof meets supporting wall at '+k);
});

test('both ends of the Opera barrel vault meet every roof strip with outward-facing triangles', async () => {
  const {opera:g} = await civic(['opera'],{18048:{hl:9.2}});
  const p = g.position;
  const ends = [[186,62],[170,168]].map(([x,y])=>[-780+(x-320)*170/640,-1230-(y-320)*170/640]);
  const edges = new Map(), caps = [];
  const key = i => [p.getX(i),p.getY(i),p.getZ(i)].join(',');
  const edge = (a,b) => [key(a),key(b)].sort().join('|');
  for (let i=0;i<p.count;i+=3) {
    for (let k=0;k<3;k++) {
      const e = edge(i+k,i+(k+1)%3);
      edges.set(e,(edges.get(e)||0)+1);
    }
    if (p.getY(i)!==17) continue;
    const end = ends.findIndex(([x,y])=>Math.hypot(p.getX(i)-x,-p.getZ(i)-y)<.001);
    if (end<0) continue;
    caps.push(edge(i+1,i+2));
    const [x,y] = ends[end], [u,v] = ends[1-end];
    const vx = p.getX(i+1)-x, vy = -p.getZ(i+1)-y, vz = p.getY(i+1)-17;
    const wx = p.getX(i+2)-x, wy = -p.getZ(i+2)-y, wz = p.getY(i+2)-17;
    assert.ok((x-u)*(vy*wz-vz*wy)+(y-v)*(vz*wx-vx*wz)>0);
  }
  assert.equal(caps.length,20);
  for (const edge of caps) assert.equal(edges.get(edge),2);
});

test('an edge shared across independent solid and glazed kits gets the same rendered height', () => {
  const world = scene(), grades = civicGrade({22691:{hl:11.05}}), signs=[];
  const shared = [[-4489,-5570,5],[-4480,-5570,5]];
  const a = kit(), b = kit();
  b.glass = a.glass;
  const first = grades.track('dizcenter',a,signs);
  a.glass.tri(...shared,[-4470,-5577,6],colour); first.end();
  const second = grades.track('dizengoff',b,signs);
  b.tri(...shared,[-4500,-5570,3],colour);
  const solid = mesh(b), glass = mesh(a.glass);
  addCivic(world,solid,second.end()); addCivic(world,glass,grades.glass);
  for (const i of [0,1]) {
    const y = height(solid.geometry.attributes,i);
    assert.equal(y,5+Math.fround(11.05));
    assert.equal(height(glass.geometry.attributes,i),y);
  }
});

test('only the four rear Ajami sills are shortened and the arch heads stay level', async () => {
  const {ajami:g} = await civic(['ajami'], {29910:{hl:10.826074}});
  const p = g.position, col = g.color, tint = new Kit().col('#4a5259');
  let ordinary = 0, short = 0, heads = 0;
  for (let i=0;i<p.count;i++) {
    if (Math.abs(col.getX(i)-tint[0])>.00001 || Math.abs(col.getY(i)-tint[1])>.00001) continue;
    const z=p.getY(i);
    if (Math.abs(z-1.1)<.001) ordinary++;
    if (Math.abs(z-1.6)<.001) {
      short++;
      assert.ok(height(g,i) - hillAt(p.getX(i),-p.getZ(i)) > .3);
    }
    if (Math.abs(z-2.8)<.001) heads++;
  }
  assert.equal(short,4*3);
  assert.equal(ordinary,12*3);
  assert.equal(heads,16*2);
});

test('Opera arch glazing lies entirely outside its vault caps', async () => {
  const {opera:g} = await civic(['opera'], {18048:{hl:9.2}});
  const p=g.position, col=g.color, tint=new Kit().col('#51575a');
  const [a,b]=[[186,62],[170,168]].map(([x,y])=>[-780+(x-320)*170/640,-1230-(y-320)*170/640]);
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  let ends=[0,0];
  for (let i=0;i<p.count;i++) {
    if (Math.abs(col.getX(i)-tint[0])>.00001 || Math.abs(col.getY(i)-tint[1])>.00001) continue;
    const s=((p.getX(i)-a[0])*(b[0]-a[0])+(-p.getZ(i)-a[1])*(b[1]-a[1]))/length;
    assert.ok(Math.abs(s+.06)<.001 || Math.abs(s-length-.06)<.001);
    ends[+(s>0)]++;
  }
  assert.deepEqual(ends,[30,30]);
});
