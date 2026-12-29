// Walls without windows: halls, malls, sheds, museums, plant rooms. What such a wall is made of shows in its joints: big cast or
// stone panels, courses of cut stone, profiled sheet, or plain render cast floor by floor; all of them gather dust at the foot and
// dark runs below the edge. One function for the wall shader's variants 6 (render) and 12 to 14; far away it fades to one tone.
export const CLAD = { PANEL: 12, SHEET: 13, STONE: 14 };
export const CLAD_GLSL = `
vec3 cladding(vec3 c, int kind, float u, float v, float len, float H, float seed){
  float px = max(fwidth(u), fwidth(v)) + 1e-4; float runs = 0.0; vec3 k = c;
  if (kind == 13) { // profiled sheet: ribs every 20 cm, sheets a metre wide, the lap of one length over the next
    float r = 1.0 - smoothstep(.05, .13, px), f = fract(u / .2); k *= 1.0 + r * (.10 * smoothstep(.30, .42, f) - .16 * smoothstep(.62, .74, f) + .06 * smoothstep(.92, 1.0, f));
    float s = floor(u), a = 1.0 - smoothstep(.25, .6, px); k *= 1.0 + a * (h2(vec2(s, seed * 91.0)) - .5) * .05; k *= 1.0 - .16 * a * (1.0 - smoothstep(.02, .035 + px, abs(v - H * .5)));
    float rust = smoothstep(.80, .97, h2(vec2(s * 1.7, seed * 7.0))) * smoothstep(1.2, .0, v) + .5 * smoothstep(.90, 1.0, h2(vec2(floor(u * 2.0), seed * 23.0))) * smoothstep(H - 1.6, H, v); k = mix(k, k * vec3(.78, .60, .46), rust * a * .55);
  } else {
    vec2 cell = kind == 14 ? vec2(.72, .36) : kind == 12 ? vec2(1.0, .5) * (2.0 + floor(h1(seed * 37.0) * 3.0) * .6) : vec2(5.4, 3.3); // courses of stone; panels one and a half or two storeys to the pair; the joints of the frame behind the render
    if (kind == 6) cell.x = max(3.0, len / max(1.0, floor(len / cell.x + .5)));
    vec2 q = vec2(u, v) / cell; float row = floor(q.y); if (kind == 14) q.x += .5 * mod(row, 2.0) + .22 * h2(vec2(row, seed * 5.0)); vec2 id = floor(q), e = min(fract(q), 1.0 - fract(q)) * cell;
    float w = kind == 12 ? .010 : .005, a = 1.0 - smoothstep(.10, .55, px / cell.y), jn = 1.0 - smoothstep(w, w * 1.6 + px, min(e.x, e.y));
    k *= 1.0 + a * (h2(id + seed * 13.0) - .5) * (kind == 14 ? .13 : kind == 12 ? .055 : .02); k *= 1.0 - jn * a * (kind == 12 ? .34 : kind == 14 ? .20 : .09) * step(.4, v) * min(1.0, w * 3.0 / px + .25);
    if (kind == 12) runs = smoothstep(.10, .0, e.x) * .5;
  }
  float n = h2(vec2(floor(u * 2.6), seed * 3.0)) * .6 + h2(vec2(floor(u * 7.0), seed * 5.0)) * .4, near = 1.0 - smoothstep(.12, .5, px);
  k *= 1.0 - (smoothstep(.55, .95, n) + runs) * near * .13 * smoothstep(H - min(5.0, H * .6), H - .2, v); // what the rain brings down from the edge
  k = mix(k, k * vec3(.70, .66, .60), .55 * exp(-v / (.25 + .5 * n)) + .10 * smoothstep(3.5, .0, v)); // splash and hands at the foot
  return k; }
`;
