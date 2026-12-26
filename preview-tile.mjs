// Positions in quarter metres. Each ring and polyline starts with an
// absolute coordinate. The remaining signed deltas usually fit one byte.
export function readPreview(data) {
  let p = 0;
  function integer() {
    let value = 0;
    for (let shift = 0; shift <= 28 && p < data.length; shift += 7) {
      const v = data[p++];
      value |= (v & 127) << shift;
      if (v < 128) return value;
    }
    throw Error('Invalid preview integer');
  }
  function delta() {
    const n = integer();
    return (n >>> 1) ^ -(n & 1);
  }
  function path() {
    const points = [];
    let x = 0, y = 0;
    for (let i = integer(); i; i--) points.push(x += delta(), y += delta());
    return points;
  }
  if (integer() !== 2) throw Error('Preview version');
  const size = integer();
  const labels = JSON.parse(new TextDecoder().decode(data.subarray(p, p+size)));
  p += size;
  const buildings = [], roads = [], trees = [];
  for (let i = integer(); i; i--) {
    const height = integer(), color = integer(), points = path(), faces = [];
    for (let j = integer(); j; j--) faces.push(integer());
    buildings.push([height, color, points, faces]);
  }
  for (let i = integer(); i; i--) roads.push([integer(), path(), labels[integer()]]);
  let x = 0, y = 0;
  for (let i = integer(); i; i--) trees.push(x += delta(), y += delta(), integer());
  if (p !== data.length) throw Error('Unexpected preview length');
  return { buildings, roads, trees };
}
