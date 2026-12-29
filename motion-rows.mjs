// Match rows packed anew for a draw to the preceding frame. Usually the
// same row (or a small shift after a deletion) is still within 30 cm.
// On a reorder, index the old positions once instead of scanning the fleet
// for each row. Reuse the same scratch space across all moving meshes.
const cell = (x, z) => Math.imul(x, 73856093) ^ Math.imul(z, 19349663);
function distance2(p, j, x, y, z) {
  const dx = p[4*j] - x, dy = p[4*j+1] - y, dz = p[4*j+2] - z;
  return dx*dx + dy*dy + dz*dz;
}

export function motionRows() {
  let head = new Int32Array(0), next = new Int32Array(0);
  return function write(matrix, count, p, n, q, out, reach) {
    let moved = false, shift = 0, misses = 0, mask = 0;
    // Cell width slightly over two radii. With centres on the grid lines
    // the only possible cells are the two bracketing each query coordinate.
    const inv = 1 / (2.01 * reach);
    for (let i = 0; i < count; i++) {
      const k = 16*i, at = 4*i;
      const x = matrix[k+12], y = matrix[k+13], z = matrix[k+14];
      const yaw = Math.atan2(-matrix[k+2], matrix[k]);
      let row = -1, best = reach*reach;
      if (i < n) {
        const d = distance2(p, i, x, y, z);
        if (d < best) { best = d; row = i; }
      }
      const j = i + shift;
      if (shift && best > .09 && j >= 0 && j < n) {
        const d = distance2(p, j, x, y, z);
        if (d < best) { best = d; row = j; }
      }
      if (best > .09 && n) {
        if (n < 64 || ++misses < 3) {
          for (let r = 0; r < n; r++) {
            const d = distance2(p, r, x, y, z);
            if (d < best) { best = d; row = r; }
          }
        } else {
          if (!mask) {
            let size = 256;
            while (size < n * 4) size *= 2;
            if (head.length < size) {
              head = new Int32Array(size);
              next = new Int32Array(size / 4);
            }
            mask = size - 1;
            head.fill(-1, 0, size);
            for (let r = 0; r < n; r++) {
              const slot = cell(Math.floor(p[4*r]*inv + .5), Math.floor(p[4*r+2]*inv + .5)) & mask;
              next[r] = head[slot];
              head[slot] = r;
            }
          }
          const prior = best, cx = Math.floor(x*inv), cz = Math.floor(z*inv);
          for (let b = 0; b < 4; b++) {
            const slot = cell(cx + (b & 1), cz + (b >> 1)) & mask;
            for (let r = head[slot]; r >= 0; r = next[r]) {
              // Check all three axes even on a hash collision. Keep the
              // original priority for ties: guessed row, then lowest index.
              const d = distance2(p, r, x, y, z);
              if (d < best || (d === best && d < prior && r < row)) {
                best = d; row = r;
              }
            }
          }
        }
      }
      let turn = 0;
      if (row >= 0) {
        shift = row - i;
        const prev = 4*row;
        turn = yaw - p[prev+3];
        if (turn) turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        if (Math.abs(turn) > .5) turn = 0;
        out[at] = x - p[prev]; out[at+1] = y - p[prev+1]; out[at+2] = z - p[prev+2];
        if (best > 1e-7 || turn) moved = true;
      } else out[at] = out[at+1] = out[at+2] = 0;
      out[at+3] = 1 + turn;
      q[at] = x; q[at+1] = y; q[at+2] = z; q[at+3] = yaw;
    }
    return moved;
  };
}
