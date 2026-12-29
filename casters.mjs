// What throws the shadows. A shadow has no colour and little shape, so a
// map can be drawn from lighter bodies than the picture: each batch may name
// one for the town's own map ('sun'), the fine one round the viewer
// ('near') and those that last or only gather soft light ('still'). Batches
// that stand too far off for the fine map can stay out of it.
const shapes = new Map(), away = new Set(), swapped = [], left = [];

// pick(pass) gives a geometry with the same instances, or nothing.
export function shadowShape(mesh, pick) { shapes.set(mesh, pick); }
export function notNear(mesh) { away.add(mesh); }
export function forgetCaster(mesh){shapes.delete(mesh);away.delete(mesh)}

export function drawCasters(pass, draw) {
  try {
    for (const [m, pick] of shapes) {
      if (!m.parent) { shapes.delete(m); continue; }
      if (!m.visible || !m.count || !m.castShadow) continue;
      const g = pick(pass);
      if (!g?.attributes.position || g === m.geometry) continue;
      swapped.push(m, m.geometry);
      m.geometry = g;
    }
    if (pass === 'near') for (const m of away) if (m.castShadow) { left.push(m); m.castShadow = false; }
    draw();
  } finally {
    for (let i = 0; i < swapped.length; i += 2) swapped[i].geometry = swapped[i + 1];
    for (const m of left) m.castShadow = true;
    swapped.length = left.length = 0;
  }
}
