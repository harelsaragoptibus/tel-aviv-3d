import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Keep each solid intact, even when it crosses a cell boundary. Three
// computes bounds from the merged vertices, independently of the key.
export function fixtureTiles(parts, mobile) {
  if (!parts.length) return [];
  // Tiny collections are cheaper as a single call. Otherwise a single
  // city-sized sphere would have to be drawn even in the 64 m shadow pass.
  const side = mobile ? 800 : 1200;
  if (!mobile && parts.reduce((s, g) => s + (g.index ?? g.attributes.position).count, 0) < 120000)
    return [mergeGeometries(parts)];
  const cells = new Map();
  for (const part of parts) {
    const p = part.attributes.position;
    const key = Math.floor(p.getX(0)/side) + ',' + Math.floor(p.getZ(0)/side);
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = []);
    cell.push(part);
  }
  return Array.from(cells.values(), cell => mergeGeometries(cell));
}
