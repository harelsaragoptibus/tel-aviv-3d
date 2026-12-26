import { readPreview } from '../preview-tile.mjs';

export function encodePreview(tile) {
  const bytes = [];
  function integer(n) {
    if (!Number.isInteger(n) || n < 0 || n > 0x7fffffff) throw Error('Preview value ' + n);
    while (n >= 128) {
      bytes.push((n & 127) | 128);
      n >>>= 7;
    }
    bytes.push(n);
  }
  function delta(d) { integer((d << 1) ^ (d >> 31)); }
  function path(points, stride) {
    integer(points.length / stride);
    let x = 0, y = 0;
    for (let i = 0; i < points.length; i += stride) {
      delta(points[i] - x);
      delta(points[i+1] - y);
      x = points[i];
      y = points[i+1];
      if (stride === 3) integer(points[i+2]);
    }
  }
  const labels = new Map();
  for (const road of tile.roads) {
    const text = JSON.stringify(road[2]);
    if (!labels.has(text)) labels.set(text, labels.size);
  }
  const table = Buffer.from('[' + [...labels.keys()].join(',') + ']');
  integer(2);
  integer(table.length);
  for (const v of table) bytes.push(v);
  integer(tile.buildings.length);
  for (const [height, color, points, faces] of tile.buildings) {
    integer(height);
    integer(color);
    path(points, 2);
    integer(faces.length);
    for (const i of faces) integer(i);
  }
  integer(tile.roads.length);
  for (const [width, points, label] of tile.roads) {
    integer(width);
    path(points, 2);
    integer(labels.get(JSON.stringify(label)));
  }
  path(tile.trees, 3);
  const data = Buffer.from(bytes);
  if (JSON.stringify(readPreview(data)) !== JSON.stringify(tile)) throw Error('Preview mismatch');
  return data;
}
