import * as THREE from 'three';

// Golda courtyard only. Keep the relief of the ground material and its response to rain.
// Compute pixel widths before staggering the rows, so a row boundary can't erase a joint.
export const courtClay = {
  id: 'golda-clay',
  body: `{
    vec2 localP = p - vec2(-775., 1215.);
    vec2 brickP = vec2(dot(localP,vec2(.939693,-.34202)),dot(localP,vec2(.34202,.939693)));
    vec2 brickSize = vec2(.245,.12), brickQ = brickP / brickSize;
    vec2 pixelWidth = max(fwidth(brickP),vec2(.0001));
    float edgeAA = sAA(brickQ);
    brickQ.x += .5 * mod(floor(brickQ.y),2.);
    vec2 edgeDist = (.5-abs(fract(brickQ)-.5)) * brickSize;
    vec2 mortar = (1.-smoothstep(vec2(.001),vec2(.005)+pixelWidth*.55,edgeDist)) * min(vec2(1.),vec2(.009)/pixelWidth);
    float fired = sH(floor(brickQ))-.5;
    float baseTone = clamp(.67+dot(diffuseColor.rgb,vec3(.4,.72,.18)),.78,1.26);
    diffuseColor.rgb = diffuse * (.91*baseTone) * (1.+big*.21+edgeAA*(fired*.26-.42*max(mortar.x,mortar.y)));
    sNr.xy *= .5;
  }`
};

// Gate dimensions and axes follow the survey. The transverse stone braces replace
// the ends of the walls, leaving the six-metre passage unobstructed.
export function operaGate(K) {
  const L = Math.hypot(1, 14.6), u = 1 / L, v = -14.6 / L;
  const at = (t, w, z) => [-771.6 + u * t - v * w, -1252 + v * t + u * w, z];
  const cream = '#e4daca', shade = '#cfc2af', stone = ['#ddd0bd', '#e2d6c5', '#dacebb', '#e0d2bf'];
  const lintel = 14, inset = 2.56;
  for (const e of [-1, 1]) {
    // Same-plane mortar strips on the two inward faces, with an alternating bond.
    const wall = (s, t, z, h, c) => K.quad(at(s, e*3, z), at(t, e*3, z), at(t, e*3, h), at(s, e*3, h), K.col(c));
    for (let j = 0; j < 20; j++) {
      const y = j * .7, Y = y + .7, end = L - inset, pitch = (end - inset) / 6;
      wall(inset, end, y, y + .019, '#a59988');
      for (let s = inset, i = 0; s < end - .01; i++) {
        const t = Math.min(s + pitch * (i === 0 && j % 2 ? .5 : 1), end);
        if (i) wall(s, s + .018, y + .019, Y, '#a59988');
        wall(s + (i ? .018 : 0), t, y + .019, Y, stone[(i + j * 3 + i * j) % 4]);
        s = t;
      }
    }
    K.quad(at(inset, e*4.6, 0), at(L-inset, e*4.6, 0), at(L-inset, e*4.6, lintel), at(inset, e*4.6, lintel), K.col(cream));
    for (const [t, dir] of [[inset, -1], [L-inset, 1]]) {
      K.quad(at(t, e*3, 0), at(t, e*4.6, 0), at(t, e*4.6, lintel), at(t, e*3, lintel), K.col(shade));
      const end = t + dir * inset;
      K.quad(at(t, e*3, lintel), at(end, e*3, lintel), at(end, e*4.6, lintel), at(t, e*4.6, lintel), K.col(shade));
      const tip = t + dir * (inset - .23);
      K.bar(at(tip-.23, e*3.4, 0), at(tip+.23, e*3.4, 0), .58, lintel, cream);
      for (const z of [7.18, 10.27, 13.5]) K.bar(at(t, e*3.4, z), at(tip, e*3.4, z), .54, .5, cream);
      K.bar(at(t, e*3.4, 3.8), at(tip, e*3.4, 7.1), .49, .66, '#d7cbb7');
      K.bar(at(t, e*4.25, 4.15), at(tip, e*3.4, 7.16), .36, .52, shade);
    }
  }
  const arch = (t, radius, i) => at(t, Math.cos(i * Math.PI / 22) * radius, lintel + Math.sin(i * Math.PI / 22) * radius);
  for (let i = 0; i < 22; i++) {
    const j = i + 1;
    for (const r of [3, 4.6]) K.quad(arch(0, r, i), arch(L, r, i), arch(L, r, j), arch(0, r, j), K.col(r === 3 ? '#d6c8b7' : '#ebe3d7'));
    for (const t of [0, L]) K.quad(arch(t, 3, i), arch(t, 4.6, i), arch(t, 4.6, j), arch(t, 3, j), K.col(cream));
  }
  // Suspended bronze plumb bob, seen both from the forecourt and from the street.
  const t = L / 2, [x, y] = at(t, 0, 0);
  for (const w of [-3, 3]) K.bar(at(t-.11, w, 10.82), at(t+.11, w, 10.82), .13, .23, '#6f6252');
  K.cyl(x, y, 16.89, 17.04, .18, .18, '#70604e', 8);
  K.bar(at(t, -3, 10.92), at(t, 3, 10.92), .026, .028, '#4b463e');
  K.cyl(x, y, 10.89, 17.02, .034, .034, '#3d3932', 6);
  K.cyl(x, y, 9.82, 10.98, .026, .49, '#826342', 16);
  K.cyl(x, y, 10.98, 11.04, .50, .50, '#9b805f', 16);
}

export function courtSeat(K, x, y, degrees) {
  const a = degrees * Math.PI / 180, u = Math.cos(a), v = Math.sin(a);
  const part = (s, t, z, w, d, h, c) => K.box(x + s*u - t*v, y + s*v + t*u, z, w, d, h, degrees, c);
  for (let i = 0; i < 4; i++) part(0, (i-1.5)*.13, .5, 2.2, .115, .067, i % 2 ? '#987353' : '#a57d56');
  for (const s of [-.83, .83]) {
    part(s, 0, .438, .1, .5, .062, '#555858');
    for (const t of [-.185, .185]) part(s, t, 0, .083, .078, .438, '#636664');
  }
}

export function courtPlanter(K, x, y, plant, seed) {
  K.box(x, y, 0, 1.72, 1.72, .53, 20, '#b7a996', { top: '#4d3c2c' });
  const c = Math.cos(Math.PI / 9), s = Math.sin(Math.PI / 9);
  for (const e of [-1, 1]) {
    K.box(x - e*.82*s, y + e*.82*c, .53, 1.8, .16, .08, 20, '#c9bda9');
    K.box(x + e*.82*c, y + e*.82*s, .53, .16, 1.48, .08, 20, '#c9bda9');
    const px = x + e*.43*c, py = y + e*.43*s;
    K.cyl(px, py, .53, .88, .055, .032, '#584635', 5);
    plant(K, px, py, .5, .64 + .073 * Math.sin(seed + e * 3.8), seed + e);
  }
}

// One shared, 28-triangle shrub for the two-row phone leaf atlas. The bottom sprays
// meet the soil. The second tier leans over the first instead of forming a solid dome.
export function courtShrub() {
  const p = [], n = [], colour = [], uv = [], index = [];
  for (let i = 0; i < 14; i++) {
    const a = i * 2.399963, u = Math.cos(a), v = Math.sin(a), upper = i >= 8;
    const w = .28 + .042 * Math.sin(3.1 + i * 5.4), h = (upper ? .79 : .57) + .07 * Math.sin(i * 4.1);
    const base = upper ? .29 : .035, offset = upper ? .07 : .16;
    const c = new THREE.Color(i % 3 ? '#6c904c' : '#77974f');
    for (const [side, top] of [[-1,0], [1,0], [1,1], [-1,1]]) {
      const r = offset + (upper ? .13 : .2) * top;
      const x = u * r - v * w * side, z = v * r + u * w * side;
      p.push(x, top ? h : base, z);
      const norm = new THREE.Vector3(x, upper ? .48 : .15 + top * .12, z).normalize();
      n.push(norm.x, norm.y, norm.z);
      const tone = (upper ? .94 : .73) * (top ? 1.04 : .62);
      colour.push(c.r * tone, c.g * tone, c.b * tone);
      uv.push(side < 0 ? .004 : .246, top ? .993 : .507);
    }
    const j = 4*i;
    index.push(j,j+1,j+2,j,j+2,j+3);
  }
  const g = new THREE.BufferGeometry();
  for (const [key, data] of [['position',p], ['normal',n], ['color',colour], ['uv',uv]])
    g.setAttribute(key, new THREE.Float32BufferAttribute(data, key === 'uv' ? 2 : 3));
  g.setIndex(index);
  return g;
}
