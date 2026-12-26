import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Keep each solid intact, even when it crosses a cell boundary. Three
// computes bounds from the merged vertices, independently of the key.
export function fixtureTiles(parts, mobile) {
  if (!parts.length) return [];
  if (!mobile) return [mergeGeometries(parts)];
  const cells = new Map();
  for (const part of parts) {
    const p = part.attributes.position;
    const key = Math.floor(p.getX(0)/800) + ',' + Math.floor(p.getZ(0)/800);
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = []);
    cell.push(part);
  }
  return Array.from(cells.values(), cell => mergeGeometries(cell));
}
