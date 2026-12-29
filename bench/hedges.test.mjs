import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3, Texture, MeshLambertMaterial, ShaderLib} from 'three';
import {plants} from '../grow.js';
import {phoneHedge, hedgeLeaves, lampGlow, frontGreenFits} from '../entrances.js';

function inspect(g, budget, vertices, phone = false) {
  const {position:p, normal:n, color:c, uv} = g.attributes;
  const cell = i => phone ? 6 : Math.floor(4 * uv.getX(i)) + 4 * Math.floor(4 - 4 * uv.getY(i));
  const read = (a, i) => new Vector3().fromBufferAttribute(a, i);
  assert.ok(g.index.count / 3 <= budget && p.count <= vertices);
  const edges = new Map(), heights = new Set(), cells = new Set();
  let roof = 0, street = 1, sun = 0, shade = 1;
  for (let i = 0; i < p.count; i++) {
    const {x,y,z} = read(p, i);
    assert.ok(Math.abs(x) <= .56 && Math.abs(z) <= .48 && y >= 0 && y <= 1.055);
    assert.ok(Math.abs(read(n, i).length() - 1) < .012);
    cells.add(cell(i));
    if (cell(i) !== 6) continue;
    if (y > .76) heights.add(y.toFixed(3));
    roof = Math.max(roof, y);
    street = Math.min(street, y);
    if (y === 0) shade = Math.min(shade, c.getY(i));
    if (y > .84) sun = Math.max(sun, c.getY(i));
  }
  if (!phone) assert.deepEqual([...cells].sort((a,b) => a-b), [6,8,15]);
  assert.ok(heights.size >= 4 && street === 0 && roof > .93 && roof <= 1);
  assert.ok(sun > 1.3 * shade);
  for (let t = 0; t < g.index.count; t += 3) {
    const tri = Array.from(g.index.array.subarray(t,t+3));
    const [a,b,d] = tri.map(i => read(p,i));
    const normal = tri.reduce((v,i) => v.add(read(n,i)),new Vector3());
    assert.ok(b.sub(a).cross(d.sub(a)).dot(normal) > 0, 'twisted face ' + t / 3);
    if (cell(tri[0]) !== 6) continue;
    // UV islands meet on the same profile all the way to the ground.
    for (let j = 0; j < 3; j++) {
      const i = tri[j], k = tri[(j+1)%3];
      if (p.getY(i) === 0 && p.getY(k) === 0) continue;
      const edge = [i,k].map(i => [...read(p,i), ...read(n,i)].join(',')).sort().join('|');
      edges.set(edge, (edges.get(edge) || 0) + 1);
    }
  }
  for (const [edge, uses] of edges) assert.equal(uses, 2, 'open seam ' + edge);
}

test('clipped hedges keep rounded, closed profiles at both distances', () => {
  const a = plants(), b = plants();
  for (const [key,budget,verts] of [['hedge',618,892], ['hedgeFar',90,140]]) {
    inspect(a[key],budget,verts);
    for (const attr of ['position','color','normal','uv'])
      assert.deepEqual(a[key].attributes[attr].array, b[key].attributes[attr].array);
  }
});

test('phone hedge keeps a rounded shoulder, continuous ends and a low crown', () => {
  const mesh = phoneHedge(), {position:p} = mesh.attributes;
  inspect(mesh,20,36,true);
  const rim = new Set();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
    assert.ok(Math.abs(x)<=.501 && Math.abs(z)<=.378);
    if(y>.8 && y<.95){
      rim.add([x,z].join(','));
      assert.ok(Math.abs(x)<.48 || Math.abs(z)<.03, 'exposed square corner');
    }
  }
  assert.equal(rim.size,8);
  for(const x of [-.5,.5])assert.ok(rim.has([x,0].join(',')));
  mesh.dispose();
});

test('phone hedges reuse the broadleaf sheet with lit, opaque faces', () => {
  const texture = new Texture();
  const mat = lampGlow(hedgeLeaves(new MeshLambertMaterial(), {value:texture}), .022);
  assert.equal(mat.map, texture);
  assert.equal(mat.transparent, false);
  assert.equal(mat.alphaTest, 0);
  const shader = {...ShaderLib.lambert, uniforms:{}};
  mat.onBeforeCompile(shader);
  assert.ok(shader.uniforms.uEnGlow);
  assert.match(shader.fragmentShader, /texture2D\(map,/);
  assert.doesNotMatch(shader.fragmentShader, /#include <map_fragment>/);
  const g = phoneHedge(), t = g.attributes.uv;
  for (let i = 0; i < g.index.count; i += 3) {
    const [a,b,c] = g.index.array.subarray(i,i+3);
    const area = (t.getX(b)-t.getX(a))*(t.getY(c)-t.getY(a)) -
      (t.getX(c)-t.getX(a))*(t.getY(b)-t.getY(a));
    assert.ok(Math.abs(area) > .1, 'collapsed hedge UVs on triangle ' + i/3);
  }
  assert.equal(hedgeLeaves(new MeshLambertMaterial(), null).map, null);
  g.dispose();
  mat.dispose();
  texture.dispose();
});

test('the generated green edge leaves 1.2m beyond its depth, including diagonal tips', () => {
  const piece = [0, 0, .6, .8, 2, .8];
  for (const x of [-.6, 0, .6]) {
    const pave = (u,v,margin) => Math.abs(u-x) > .01 || margin <= 1.59;
    assert.equal(frontGreenFits(pave, ...piece), false);
  }
  assert.equal(frontGreenFits((x,y,m) => m <= 1.6, ...piece), true);
  assert.equal(frontGreenFits(null, ...piece), true);
  assert.equal(frontGreenFits((x,y,m) => m <= 1.6, ...piece.slice(0,5), .85), false);
});

test('Rothschild and Yavne keep a walkable corner by the surveyed kerb', () => {
  // Plot 11538, street 30948. The centre-line to kerb includes parking.
  const roadX = -1861.5, roadY = -2630.75, dx = -74.25, dy = -28.5;
  const len = Math.hypot(dx,dy);
  const pave = (x,y,m) => Math.abs(dx*(y-roadY)-dy*(x-roadX))/len >= 3 + 103/20 + m;
  const edge = Math.hypot(1.5,2.85);
  const piece = [-1869.07, -2624.06, 1.5/edge, 2.85/edge, edge/3, .85];
  assert.equal(frontGreenFits((x,y) => pave(x,y,.25), ...piece), true);
  assert.equal(frontGreenFits(pave, ...piece), false);
  assert.equal(frontGreenFits(pave, piece[0], piece[1]+2, ...piece.slice(2)), true);
});
