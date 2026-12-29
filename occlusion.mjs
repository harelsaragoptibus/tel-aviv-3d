import {includesBox} from './elevation-range.mjs?v=141';
import * as THREE from 'three';

// What stands behind the first row of houses is not drawn. After each
// picture the card is asked, with an invisible box per batch, whether any
// pixel of the box lies before what has just been drawn. The answer comes a
// picture or two later. Rules that keep a wrong answer out of sight:
// - a batch that was not in view a moment ago counts as seen until asked;
// - the boxes are larger than what they hold, so that a batch comes back
//   before its first pixel would show, also for a walking viewer;
// - it is hidden only from the picture itself, never from a shadow map.
import {hillBox} from './hill.js?v=141';
const VS = `#version 300 es
in vec3 p; uniform mat4 m; uniform vec3 a, b; void main(){ gl_Position = m * vec4(mix(a, b, p), 1.0); }`;
const FS = `#version 300 es
precision lowp float; out vec4 o; void main(){ o = vec4(0.0); }`;
const FACES = [0,1,3,0,3,2, 4,6,7,4,7,5, 0,4,5,0,5,1, 2,3,7,2,7,6, 0,2,6,0,6,4, 1,5,7,1,7,3];

export function occlusion(renderer, root, camera, { most = 240 } = {}) {
  const gl = renderer.getContext(), known = new WeakMap(), free = [], asked = [];
  let program, vao, uM, uA, uB, frame = 0, list = [], hidden = [], listed = -1, on = true, spent = 0, hiddenNow = 0, pace = 0;
  const vp = new THREE.Matrix4(), view = new THREE.Frustum(), eye = new THREE.Vector3(), before = new THREE.Vector3(1e9, 0, 0), look = new THREE.Vector3(), lookBefore = new THREE.Vector3();

  function setup() {
    const part = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
    program = gl.createProgram();
    gl.attachShader(program, part(gl.VERTEX_SHADER, VS));
    gl.attachShader(program, part(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(program, 0, 'p');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { on = false; return; }
    [uM, uA, uB] = ['m', 'a', 'b'].map(n => gl.getUniformLocation(program, n));
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(Array.from({ length:24 }, (_, i) => (i / 3 | 0) >> i % 3 & 1)), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(FACES), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }
  // Batches come and go with the distance; walk the tree now and then.
  function collect() {
    listed = frame;
    list.length = 0;
    root.traverse(m => {
      if (m.isMesh && m.frustumCulled && m.userData.occlude !== false && !m.children.length && m.geometry) list.push(m,known.get(m));
    });
  }
  // close-visibility.mjs lends the card a shorter list: ask for the whole one.
  const source = m => m.isInstancedMesh ? m.userData.whole?.originalMatrix ?? m.instanceMatrix : m.geometry;
  const age = m => m.isInstancedMesh ? (m.userData.kind === 'tree' ? 0 : source(m).version) : m.geometry.attributes.position?.version;
  // The box of a batch, worked out once per shape, a few each picture.
  function measure(m, s) {
    if (spent > 1.2) return false;
    const t = performance.now(), g = m.geometry, box = new THREE.Box3();
    s.source = source(m);
    // Static balcony pages have tighter world bounds than their general
    // query box. The bounds include parent elevation and both endpoints
    // of the shader's projection. Only the main picture uses this cut.
    s.primary = m.isInstancedMesh && m.userData.kind==='relief' && m.userData.page?.box;
    s.age = age(m);
    if (m.isInstancedMesh && m.userData.kind === 'tree') {
      const { center, radius } = m.boundingSphere ?? {}; // its rows change while grown trees stand in, its place does not
      if (radius) box.set(new THREE.Vector3(center.x-radius, -1, center.z-radius), new THREE.Vector3(center.x+radius, 32, center.z+radius));
    } else if (m.isInstancedMesh) {
      if (!g.boundingSphere) g.computeBoundingSphere();
      const { array } = s.source, { center:c, radius } = g.boundingSphere;
      const p = new THREE.Vector3(), far = c.length() + radius;
      for (let i = 0; i < array.length; i += 16) {
        const r = far * Math.sqrt(Math.max(array[i]**2 + array[i+1]**2 + array[i+2]**2, array[i+4]**2 + array[i+5]**2 + array[i+6]**2, array[i+8]**2 + array[i+9]**2 + array[i+10]**2));
        if (!r) continue;
        box.expandByPoint(p.set(array[i+12]-r, array[i+13]-r, array[i+14]-r));
        box.expandByPoint(p.set(array[i+12]+r, array[i+13]+r, array[i+14]+r));
      }
    } else if (g.attributes.position?.count) {
      if (!g.boundingBox) g.computeBoundingBox();
      box.copy(g.boundingBox);
    }
    if (!box.isEmpty()) hillBox(box.applyMatrix4(m.matrixWorld),true);
    s.box = !box.isEmpty() && Number.isFinite(box.min.x + box.max.y) ? box : null;
    spent += performance.now() - t;
    return true;
  }
  function answers() {
    for (let i = 0; i < asked.length;) {
      const q = asked[i];
      if (!gl.getQueryParameter(q.query, gl.QUERY_RESULT_AVAILABLE)) { if (++i > 3) break; continue; }
      const seen = !!gl.getQueryParameter(q.query, gl.QUERY_RESULT);
      free.push(q.query);
      asked.splice(i, 1);
      const s = q.state;
      s.waiting = false;
      if (s.turn !== q.turn) continue; // it left the view meanwhile
      s.at = frame;
      // One no may be chance (a pole one pixel wide): two in a row hide.
      s.no = seen ? 0 : s.no + 1;
    }
  }
  function consider(m, s) {
    if (s?.in && s.box && !s.waiting && frame-s.last >= (s.no ? 3 : 14)) candidates.push(m,s);
  }
  // Before the picture: take out what the last answers call hidden.
  function hide() {
    if (!on) return;
    frame++;
    spent = 0;
    if (!program) { setup(); renderer.resetState(); if (!on) return; }
    answers();
    if (listed < 0 || frame - listed > 90) collect();
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    eye.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(look);
    const step = eye.distanceTo(before), jump = step > 6 || look.dot(lookBefore) < .97; // a flight or a swing: old answers say nothing
    before.copy(eye);
    pace = Math.max(step, pace * .8);
    lookBefore.copy(look);
    hiddenNow = 0;
    candidates.length = 0;
    // Keep the mesh and its state together until the next collection.
    // Most registered objects are outside this view or awaiting a query.
    for (let i=0; i<list.length; i+=2) {
      const m=list[i];
      let s=list[i+1];
      if (!m.visible || !m.parent) { consider(m,s); continue; }
      if (!s) {
        list[i+1]=s={ box:null, source:null, age:0, no:0, at:0, turn:0, last:0, near:0, waiting:false };
        known.set(m,s);
      }
      if (s.source !== source(m) || s.age !== age(m)) {
        s.no = 0;
        s.turn++;
        if (!measure(m,s)) { consider(m,s); continue; }
      }
      if (s.primary && !includesBox(view,s.primary)) {
        s.no = 0;
        s.in = false;
        hidden.push(m);
        m.visible = false;
        hiddenNow++;
        continue;
      }
      if (!s.box || !includesBox(view,s.box)) { s.no = 0; s.in = false; continue; }
      if (!s.in || jump) { s.in = true; s.no = 0; s.turn++; }
      consider(m,s);
      if (s.no >= 2 && frame - s.at < 40) { hidden.push(m); m.visible = false; hiddenNow++; }
    }
  }
  // The list of the picture is made before its shadow maps are drawn.
  function show() {
    for (const m of hidden) m.visible = true;
    hidden.length = 0;
  }
  const maps = renderer.shadowMap, own = maps.render;
  maps.render = function (...a) { show(); return own.apply(this, a); };

  const a = new THREE.Vector3(), b = new THREE.Vector3(), queue = [], candidates = [];
  // After the picture, while its depth is still bound.
  function ask() {
    if (!on || !program) return;
    queue.length = 0;
    for (let i=0; i<candidates.length; i+=2) {
      const m=candidates[i], s=candidates[i+1];
      if (s.waiting || !m.visible) continue;
      const since = frame - s.last, need = s.no ? 3 : 14;
      if (since >= need) { s.rank = since / need * (1 + 80 / (s.near + 20)); queue.push(s); } // what is close shows most
    }
    if (!queue.length) return;
    if (queue.length > most) queue.sort((x, y) => y.rank - x.rank).length = most;
    let started = false;
    for (const s of queue) {
      const near = s.near = s.box.distanceToPoint(eye), more = Math.min(6, .5 + near * .02) + Math.min(14, pace * 4); // what the answer will be used for lies a few pictures ahead
      a.copy(s.box.min).subScalar(more);
      b.copy(s.box.max).addScalar(more);
      s.last = frame;
      if (near < more + 2) { s.no = 0; continue; } // the viewer stands in it
      if (!started) {
        started = true;
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.uniformMatrix4fv(uM, false, vp.elements);
        gl.colorMask(false, false, false, false);
        gl.depthMask(false);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.BLEND);
        gl.disable(gl.STENCIL_TEST);
        gl.disable(gl.SCISSOR_TEST);
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      const query = free.pop() ?? gl.createQuery();
      gl.uniform3f(uA, a.x, a.y, a.z);
      gl.uniform3f(uB, b.x, b.y, b.z);
      gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, query);
      gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_BYTE, 0);
      gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
      s.waiting = true;
      asked.push({ query, state:s, turn:s.turn });
    }
    if (started) { gl.colorMask(true, true, true, true); gl.depthMask(true); gl.bindVertexArray(null); renderer.resetState(); }
  }
  return { hide, show, ask, list:() => [...hidden], get hidden() { return hiddenNow; }, get size() { return list.length/2; }, get on() { return on; }, set on(v) { on = v; if (!v) show(); } };
}
