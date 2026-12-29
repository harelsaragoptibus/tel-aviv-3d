import { Color } from 'three';
import { observations } from './osm-buildings.mjs?v=142';

// Keep explicit colours traceable, but allow for diffuse wall reflectance.
// A 'white' tag does not mean 100 percent reflectance. Named colours
// indicate a family, not a calibrated measurement under neutral light.
export function wallPaint(value, glass = false) {
  if (!value) return;
  const code = /^#[0-9a-f]{6}$/i.test(value) ? parseInt(value.slice(1),16) : Color.NAMES[value.toLowerCase()];
  if (!Number.isInteger(code)) return;
  const c = [code >> 16, (code >> 8) & 255, code & 255];
  const mean = (c[0] + c[1] + c[2])/3;
  const saturation = Math.max(...c)-Math.min(...c);
  const k = glass ? .62 : Math.min(1,72/Math.max(1,saturation));
  return c.map(v => Math.round(Math.max(46,Math.min(241,(mean+(v-mean)*k)*.937+3))));
}

const profiles = new Set(['hipped','gabled','skillion','pyramidal']);
export function readSurvey(list, roof, rows = observations) {
  let walls = 0, forms = 0, floors = 0, heights = 0;
  for (const [i,way,overlap,wall,form,colour,material,levels,h] of rows) {
    const b = list[i];
    if (!b || b.fixed || b.lm || b.listed || b.dup || b.flags & 32 || overlap < 76) continue;
    b.osm = { way, overlap, wall, form, colour, material, levels, height:h };
    // These two roofline heights agree with municipal dsm_max within
    // 26 cm. The source model instead used the mean, including yards.
    if ((i===22536 || i===37161) && h && levels===b.floors) {
      b.h = h;
      b.heightTag = 'osm';
      heights++;
    }
    // No positive floor count in layer 513. At 35150 the recorded
    // surface peak is 9.142 m for the mapped three storeys.
    if (i===35150 && levels===3) {
      b.h = 9.14;
      b.heightTag = 'dsm';
      heights++;
    }
    if ([35150,37291,37560].includes(i) && levels && b.h/levels >= 2.75 && b.h/levels < 3.8) {
      b.floors = levels;
      b.levelTag = true;
      floors++;
    }
    const colourRGB = wallPaint(wall, material==='glass' || material==='mirror');
    if (colourRGB) {
      b.observedPaint = colourRGB;
      walls++;
    }
    const o = 4*i;
    if (o+3 >= roof.length) continue;
    const unknown = roof[o+3] === 255;
    if (unknown && colour) {
      const c = wallPaint(colour);
      if (c) { roof.set(c,o); roof[o+3]=0; b.taggedRoofColour=true; }
    }
    if (form==='flat') {
      b.roofForm = 'flat';
      if (roof[o+3]===1) roof[o+3]=0;
      forms++;
    } else if (profiles.has(form) && b.h<22 && b.n<=48) {
      b.roofForm = form;
      if (roof[o+3]===255) roof.set([159,109,83],o); // inferred clay, no usable photo sample
      roof[o+3]=1;
      forms++;
    }
  }
  return { walls, forms, floors, heights };
}
