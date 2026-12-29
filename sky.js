import * as THREE from 'three';
// The sea outside the surveyed map, as one flat sheet to the horizon: all that lies west of the map, and north and south of it. North
// of the map the town's own ground goes on straight up from the last point of the coast (level.js), so the sheet ends at the same line. e: the map's west edge; map metres, z up, like the PlaneGeometry it stands in for.
export function seaSheet(e) {
  const p = [[e - 160000, -120000], [e, -120000], [e, 150000], [e - 160000, 150000], /* north */ [e, 9076], [410, 9076], [410, 150000], [e, 150000], /* south */ [e, -16450], [-5467, -8548], [e, -8548]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap(([x, y]) => [x, y, 0]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.flatMap(() => [0, 0, 1]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.flatMap(() => [0, 0]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10]); return g;
}

// Clouds of a fair day: small separate cumulus, flat grey underneath and lit on top, in rows that grow from the horizon up, and clear
// blue between and above them. The more of the sky the weather report calls covered, the more of them, until a grey sheet closes over.
// Part of the sky dome's shader in app.js: needs cN (noise) and gives vec4 cloudAt(direction): colour, and how much it covers.
export const CLOUD_GLSL = (lowq) => `
    uniform vec2 uSkyWind;
    float cB(vec2 p){ float a = 0.0, w = 0.54; for (int i = 0; i < ${lowq ? 3 : 5}; i++) { a += w * cN(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; w *= 0.47; } return a; }
    float cR(vec2 p){ return fract(sin(dot(p, vec2(91.7, 247.3))) * 24634.6345); }
    // one cloud: q in its own box, x -1..1, y 0 at the base to 1 at the top; gives how thick it is
    float puff(vec2 q, vec2 seed, vec2 nz, float n){
      float w = -3.0; // a few heads of different height along one flat base
      for (int i = 0; i < 3; i++) { float f = float(i), x = (cR(seed + f * 3.1) - 0.5) * 1.05, r = 0.34 + 0.3 * cR(seed + f * 7.7 + 1.0), t = (0.42 + 0.55 * cR(seed + f * 5.3 + 2.0)) * (1.0 - 0.5 * abs(x)); vec2 e = vec2((q.x - x) / r, q.y / t); w = max(w, 1.0 - dot(e, e)); }
      return w + (n - 0.5) * 1.66 + 0.02; }
    vec4 cloudAt(vec3 d, vec3 sunD, vec3 hor, vec3 sunC, float cover, float night, float time){
      vec4 o = vec4(0.0); if (d.y < 0.004) return o;
      float az = atan(d.z, d.x) / 6.2831853, el = asin(clamp(d.y, 0.0, 1.0)), shut = smoothstep(0.62, 1.0, cover), many = smoothstep(0.25, 0.8, cover) * (1.0 - 0.75 * shut);
      vec2 sunH = normalize(sunD.xz + 1e-4); float side = dot(normalize(d.xz + 1e-5), sunH); // 1 when looking towards the sun
      vec2 lateral=normalize(vec2(-d.z,d.x)+1e-5);
      float lightX=dot(lateral,sunH);
      // Angular coordinates stay finite at the horizon. Skip entire
      // elevation bands before the cluster noise and lighting.
      for (int i = 0; i < ${lowq ? 3 : 4}; i++) {
        float f=float(i), e0=.037+f*.034+f*f*.031, n=36.-f*7.;
        float limit=1.23*.415*6.2831853/n*1.17;
        if(el < e0*.69-.25*limit || el > e0*1.39+1.35*limit)continue;
        float u = (az + f * 0.137 + time * 0.0000032 * (1.0 + f)) * n, c = floor(u);
        for (int k = -1; k <= 1; k++) { float id = mod(c + float(k), n); vec2 s = vec2(id + 0.5, f * 13.0 + 4.0);
          float presence=(1.-smoothstep(-.08,.08,cR(s)-mix(.45,.94,many)))*(1.-.94*shut);
          if(presence<.002)continue;
          float sz = .53+.70*cR(s+2.), W=sz*.415/n*6.2831853;
          float H=W*(.72+.45*cR(s+5.))*(1.-.049*f);
          float b=e0*(.69+.70*cR(s+9.));
          vec2 q = vec2((u - c - float(k) - 0.5 - (cR(s + 11.0) - 0.5) * 0.5) / n * 6.2831853 / W, (el - b) / H); if (abs(q.x) > 1.25 || q.y < -0.25 || q.y > 1.35) continue;
          vec2 nz = vec2(q.x*W,el*1.12)*(89./(1.+.68*f))+s*7.;
          nz-=vec2(dot(uSkyWind,lateral),dot(uSkyWind,d.xz)*d.y)*.0019; float nn = cB(nz), t = puff(q, s, nz, nn);
          float a=presence*smoothstep(-.03,.48,t)*smoothstep(-.12,.13,q.y+(nn-.5)*.39); if (a < 0.01) continue;
          float up = ${lowq ? 'nn * 0.6 + 0.2' : 'cB(nz+vec2(lightX*.47,.45))'}, lift=clamp(.27+.89*q.y+.24*q.x*lightX+(nn-up)*1.39,0.,1.); lift = mix(lift, lift * 0.72 + 0.05, max(0.0, side)); // lit from above; towards the sun one sees the shaded side
          float rim = pow(max(0.0, dot(d, sunD)), 24.0) * (1.0 - smoothstep(0.1, 0.8, t)); // and its edges glow
          vec3 col = mix(hor * vec3(.71,.75,.82), hor * .46 + sunC * .87 + .065 * (1.0 - night), lift) + sunC * rim * 0.8;
          float air = smoothstep(.0,.13,el); col = mix(hor * 1.03, col, 0.38 + 0.62 * air); a *= mix(0.55, 0.94, air) * mix(1.0, 0.55, night);
          float sum=o.a+a*(1.-o.a); o.rgb=mix(o.rgb,col,a*(1.-o.a)/max(.001,sum)); o.a=sum; } }
      ${lowq ? 'if (shut > 0.0)' : ''} { vec2 p = d.xz / (d.y + 0.16); float v = cB(p*vec2(.96,1.24)+5.-uSkyWind*.00044), a = smoothstep(.59,.96,v)*.12 * smoothstep(0.05, 0.4, d.y) * (1.0 - night * 0.6); // thin high streaks
        float g = shut, sh = cB(p*1.15-uSkyWind*.001), ga = g * smoothstep(0.62 - 0.52 * g, 0.86 - 0.40 * g, sh) * smoothstep(0.0, 0.07, d.y) * 0.96; // the grey sheet of a covered day
        vec3 gc = hor * mix(0.62, 0.98, sh); float h = max(a, ga); vec3 hc = mix(hor + sunC * 0.14, gc, step(a, ga)); float sum=o.a+h*(1.-o.a);o.rgb=mix(o.rgb,hc,h*(1.-o.a)/max(.001,sum));o.a=sum; }
      return o; }
`;
