// Leaves out what a closer view already draws. A mask in the shader hides it as well, but the graphics card still has to work through every corner;
// here the list of triangles itself is shortened. Each mesh keeps its whole list in memory (two bytes a corner) and for every corner the small square
// it stands in; when squares are taken over, the lists are written again, one or two a frame, and at once where something has to come back.
export const NEVER = 255; // a corner that is always drawn: water, which shows through holes in the ground of the closer views
export function createTrim(THREE, covered, each = 260e3) { // covered(x, z): is this spot taken over?   each: corners looked at in one frame
  const items = new Set(), queue = new Set(); let old = false;
  // item: { mesh, I, cell, n (cells), at(i, out) (middle and half width of cell i), ends (places in the list to be found again, or null), done(ends) }
  function table(t) { const H = t.next; let back = false, any = false; for (let i = 0; i < t.n; i++) { t.at(i, spot); const [x, z, r] = spot; const v = covered(x, z) && (!r || covered(x - r, z - r) && covered(x + r, z - r) && covered(x - r, z + r) && covered(x + r, z + r) && covered(x, z - r) && covered(x, z + r) && covered(x - r, z) && covered(x + r, z)) ? 1 : 0; if (v !== t.now[i]) { any = true; if (!v) back = true; } H[i] = v; } return any ? (back ? 2 : 1) : 0; }
  const spot = [0, 0, 0];
  function write(t) { queue.delete(t); t.now.set(t.next); const { I, cell, now, attr } = t, a = attr.array, ends = t.ends, E = ends ? new Array(ends.length) : null; let n = 0, e = 0; for (let i = 0; i < I.length; i += 3) { while (E && e < E.length && ends[e] <= i) E[e++] = n; const p = I[i], q = I[i + 1], r = I[i + 2]; if (now[cell[p]] && now[cell[q]] && now[cell[r]]) continue; a[n] = p; a[n + 1] = q; a[n + 2] = r; n += 3; } while (E && e < E.length) E[e++] = n;
    if (n) { attr.clearUpdateRanges(); attr.addUpdateRange(0, n); attr.needsUpdate = true; } t.done(E, n); }
  return {
    // I: the whole list; cell: a square for every corner. The mesh gets a list of its own that may be rewritten.
    add(mesh, I, cell, n, at, { ends = null, done = (E, m) => mesh.geometry.setDrawRange(0, m) } = {}) { const attr = new THREE.BufferAttribute(I.slice(), 1); attr.setUsage(THREE.DynamicDrawUsage); mesh.geometry.setIndex(attr); const t = { mesh, I, cell, n, at, ends, done, attr, now: new Uint8Array(256), next: new Uint8Array(256) }; items.add(t); mesh.userData.trim = t; const k = table(t); if (k) queue.add(t); return I.byteLength * 2 + cell.length; },
    remove(mesh) { const t = mesh.userData.trim; if (t) { items.delete(t); queue.delete(t); mesh.userData.trim = null; } },
    stale() { old = true; },
    step() { if (old) { old = false; for (const t of items) { const k = table(t); if (k === 2) write(t); else if (k) queue.add(t); else queue.delete(t); } } let left = each, did = false; for (const t of queue) { if (left <= 0) break; left -= t.I.length; write(t); did = true; } return did; },
    get busy() { return queue.size; }, clear() { items.clear(); queue.clear(); } };
}
