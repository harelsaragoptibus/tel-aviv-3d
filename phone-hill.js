// The height of the ground on the phone edition: the hills of Jaffa, Kikar HaMedina, Ramat Aviv and the south, as the full map has them (hill.js),
// on a net of 20 m baked by scripts/phone_hill_bake.mjs. The same numbers are asked by the program (at) and by every shader (HILL).
export const HILL = `uniform highp sampler2D uHill; uniform vec4 uHillAt;
      float hillUp(vec2 p) { vec2 q = (p - uHillAt.xy) / uHillAt.z; ivec2 s = textureSize(uHill, 0), i = ivec2(floor(q)); if (i.x < 0 || i.y < 0 || i.x > s.x - 2 || i.y > s.y - 2) return 0.; vec2 f = q - vec2(i);
        return mix(mix(texelFetch(uHill, i, 0).r, texelFetch(uHill, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHill, i + ivec2(0, 1), 0).r, texelFetch(uHill, i + ivec2(1, 1), 0).r, f.x), f.y); }`;

export async function unpack(response) {
  if (typeof DecompressionStream === 'function') return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const { gunzipSync } = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/fflate.module.js'); // Safari before 16.4
  return gunzipSync(new Uint8Array(await response.arrayBuffer())).buffer;
}

export function readHill(buf) { // -> { x0, y0, step, w, h, data, at(x, y), box }
  const [x0, y0, step, w, h] = buf ? new Int32Array(buf, 0, 5) : [0, 0, 20, 2, 2], n = w * h, data = new Float32Array(n);
  if (buf) { const b = new Uint8Array(buf, 20); for (let j = 0, k = 0; j < h; j++) for (let i = 0, p = 0; i < w; i++, k++) { const z = b[k] | b[n + k] << 8; p += (z >>> 1) ^ -(z & 1); data[k] = p / 100; } }
  const at = (x, y) => { const u = (x - x0) / step, v = (y - y0) / step, i = Math.floor(u), j = Math.floor(v); if (!(i >= 0 && j >= 0 && i < w - 1 && j < h - 1)) return 0; const s = u - i, t = v - j, k = j * w + i; return (data[k] * (1 - s) + data[k + 1] * s) * (1 - t) + (data[k + w] * (1 - s) + data[k + w + 1] * s) * t; };
  return { x0, y0, step, w, h, data, at, box: [x0, y0, x0 + (w - 1) * step, y0 + (h - 1) * step] };
}
