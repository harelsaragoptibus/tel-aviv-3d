// For packed batches the writer rebuilds every row that will be drawn.
// Three r160 interprets a zero-length WebGL2 update as "to the end".
export function uploadPrefix(attribute, count) {
  if (!count) return;
  attribute.clearUpdateRanges();
  if (count < attribute.count) attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

export function uploadInstances(mesh, extra) {
  if (!mesh.count) return;
  uploadPrefix(mesh.instanceMatrix, mesh.count);
  if (mesh.instanceColor) uploadPrefix(mesh.instanceColor, mesh.count);
  if (extra) uploadPrefix(extra, mesh.count);
}

// Sparse edits can accumulate for many frames while a tile is culled.
// Keep one span until Three consumes it. A later edit cannot drop earlier ones.
export function uploadSpan(attribute, first, end) {
  if (first >= end) return;
  const start = first * attribute.itemSize, stop = end * attribute.itemSize;
  const range = attribute.updateRanges[0];
  if (range) {
    const last = Math.max(stop, range.start + range.count);
    range.start = Math.min(start, range.start);
    range.count = last - range.start;
  } else {
    attribute.addUpdateRange(start, stop - start);
  }
  attribute.needsUpdate = true;
}
