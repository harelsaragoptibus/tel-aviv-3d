// Byte planes put the high bytes of adjacent coordinates together for gzip.
// A non-zero predictor is a distance in rows (one point or one animation
// frame). Arithmetic wraps at 16 bits, including across signed boundaries.
export const surveys = {
  buildings: 'buildings.b64.txt', trees: 'trees.b64.txt', groundTrees: 'groundtrees.bin',
  graph: 'graph.b64.txt', coastb: 'coast.bin', furn: 'furniture.bin',
  kerbs: 'kerbs.bin', kgap: 'kgap.bin', roofc: 'roofs.bin',
};

export function expandAsset(data) {
  const view = new DataView(data);
  const size = view.getUint32(0, true), blocks = view.getUint32(4, true);
  const header = 8 + blocks * 16;
  if (size + header !== data.byteLength) throw Error('Invalid packed asset');
  const src = new Uint8Array(data, header), out = src.slice();
  let end = 0;
  for (let i = 8; i < header; i += 16) {
    const start = view.getUint32(i, true), count = view.getUint32(i+4, true);
    const stride = view.getUint32(i+8, true), delta = view.getUint32(i+12, true) * stride;
    if (start < end || !count || !stride || stride % 2) throw Error('Invalid column');
    end = start + count * stride;
    if (end > size) throw Error('Column overflow');
    for (let col = 0; col < stride; col += 2) {
      let p = start + col * count;
      for (let j = start + col; j < end; j += stride, p++) {
        let x = src[p] | (src[p+count] << 8);
        if (delta && j >= start + delta) {
          x = ((x >>> 1) ^ -(x & 1)) + (out[j-delta] | (out[j-delta+1] << 8));
        }
        out[j] = x;
        out[j+1] = x >>> 8;
      }
    }
  }
  return out.buffer;
}

export async function loadPacked(key, version) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const res = await fetch('districts/' + key + '.bin?v=' + encodeURIComponent(version));
    if (!res.ok) throw Error(res.status);
    return expandAsset(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  } catch (e) {
    console.warn('Using original asset', key, e);
    return null;
  }
}
