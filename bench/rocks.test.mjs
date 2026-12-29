import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, MeshLambertMaterial, ShaderLib, Vector3 } from 'three';
import { rockGeometry, rockMaterial } from '../rocks.js';
import { scannedDetail } from '../material-detail.js';

test('quarry cuts retain closed indexed stones within the near, far and phone budgets', () => {
  for (const [detail, vertices, faces] of [[5, 362, 720], [1, 42, 80], [0, 12, 20]]) {
    for (const seed of [0, 1, 2, 3, 4, 9, 10, 11, 12, 13]) {
      const g = rockGeometry(seed, detail);
      const { position: p, normal: n } = g.attributes, edges = new Map();
      assert.equal(p.count, vertices);
      assert.equal(g.index.count, 3 * faces);
      const read = (attr, i) => new Vector3().fromBufferAttribute(attr, i);
      for (let i = 0; i < p.count; i++) {
        const point = read(p, i), normal = read(n, i);
        assert.ok(point.length() > .55 && point.length() < 1.121);
        assert.ok(Math.abs(normal.length() - 1) < 1e-5);
        assert.ok(point.dot(normal) > 0);
      }
      let flat = 0;
      for (let i = 0; i < g.index.count; i += 3) {
        const [a, b, c] = g.index.array.subarray(i, i + 3);
        let planar = true;
        for (const [j, k] of [[a, b], [b, c], [c, a]]) {
          const edge = Math.min(j, k) * p.count + Math.max(j, k);
          edges.set(edge, (edges.get(edge) || 0) + 1);
          if (read(n, j).dot(read(n, k)) < .994) planar = false;
        }
        if (planar) flat++;
      }
      assert.ok([...edges.values()].every(n => n === 2));
      // Near views need both split faces and worn edges.
      if (detail === 5) assert.ok(flat > faces * .2 && flat < faces * .8);
    }
  }
});

test('stone shapes repeat by seed and share corner positions at each LOD', () => {
  const shape = (seed, d) => rockGeometry(seed, d).attributes.position;
  const near = shape(2, 5);
  assert.deepEqual(shape(2, 5).array, near.array);
  assert.notDeepEqual(shape(3, 5).array, near.array);
  const corners = shape(2, 0);
  for (const mesh of [near, shape(2, 1)]) {
    for (let i = 0; i < corners.count; i++) {
      const point = new Vector3().fromBufferAttribute(corners, i);
      let min = Infinity;
      for (let j = 0; j < mesh.count; j++)
        min = Math.min(min, point.distanceTo(new Vector3().fromBufferAttribute(mesh, j)));
      assert.ok(min < 1e-5);
    }
  }
});

test('both materials receive the waterline and local fissures without extra texture samples', () => {
  for (const [type, material] of [['standard', new MeshStandardMaterial()], ['lambert', new MeshLambertMaterial()]]) {
    const sh = { ...ShaderLib[type] };
    material.onBeforeCompile = src => {
      if (type === 'standard') scannedDetail(src, .8);
    };
    rockMaterial(material, -2.4).onBeforeCompile(sh);
    assert.match(sh.vertexShader, /vJoint = vec2\(dot\(position/);
    assert.match(sh.fragmentShader, /vGW.y - \(-2.40\)/);
    assert.match(sh.fragmentShader, /fwidth\(line\)/);
    assert.equal(sh.fragmentShader.includes('roughnessFactor = mix(.92'), type === 'standard');
    assert.ok((sh.fragmentShader.match(/\bmV\(/g) || []).length <= 12);
    assert.doesNotMatch(sh.fragmentShader, /\btexture\w*\(/);
  }
});
