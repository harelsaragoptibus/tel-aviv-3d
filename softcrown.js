// Phones draw a tree at any distance as one twenty-sided lump. This paints it as a leafy crown without a single triangle more: round
// shading instead of facets, light and dark tufts, and an outline eaten away by the same tufts. For crowns only, not for palms and stems.
export function softCrown(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vCw;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float cIs = step(abs(color.r - color.b), 0.02); transformed.xz *= 1.0 + 0.13 * cIs; vCw = transformed;
      #ifdef USE_INSTANCING
        vCw = (instanceMatrix * vec4(transformed, 1.0)).xyz;
      #endif`);
    sh.fragmentShader = `varying vec3 vCw;
      float lH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float lN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lH(i), lH(i + vec2(1., 0.)), f.x), mix(lH(i + vec2(0., 1.)), lH(i + vec2(1., 1.)), f.x), f.y); }\n` + sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      if (abs(vColor.r / max(vColor.g, 1e-3)) < 1.6) { vec2 q = vec2(vCw.x + vCw.y * 0.63, vCw.z - vCw.y * 0.71); float px = length(fwidth(q)), fine = 1.0 - smoothstep(0.35, 1.3, px);
        float a = lN(q * 0.95), b = lN(q * 2.6 + 9.0), n = mix(0.5, a * 0.6 + b * 0.4, 0.35 + 0.65 * fine), rim = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        if (rim < 0.08 + 0.62 * (n - 0.28) * step(px, 1.6)) discard;
        diffuseColor.rgb *= 0.52 + 0.92 * n; normal = normalize(normal + (vec3(a, b, lN(q * 1.9 + 4.0)) - 0.5) * 0.9 * fine); }`);
  };
  mat.customProgramCacheKey = () => 'softcrown'; return mat;
}
