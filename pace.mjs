import { governor } from './frame-pacing.mjs?v=143';

// How much is drawn when the machine cannot hold 60 pictures a second.
// Level 0 is everything. What is missed least goes first: the drawing gets
// a little smaller (the pictures laid over each other make up for it), the
// soft light of a new place gathers more slowly, shadow maps last a picture
// longer; only the last levels thin out what stands far away.
// scale: pixels drawn, each way; pr: pixels of the screen; sun, close:
// pictures a shadow map lasts; sky: pictures for one side of the soft light;
// looks: samples of the contact shadows; far: reach of small distant things.
const FULL = { scale:.8, pr:1, sun:2, close:1, sky:1, looks:10, far:1 };
const steps = list => { let last = FULL; return [FULL, ...list.map(s => (last = { ...last, ...s }))]; };
export const LEVELS = {
  // the graphics card is behind
  card: steps([{ scale:.74 }, { scale:.68, sky:2, looks:8 }, { scale:.62, sun:3 }, { scale:.6, pr:.86, sky:3, close:2, looks:7, far:.85 },
    { scale:.58, pr:.74, sun:4, looks:6, far:.7 }, { scale:.55, pr:.62, sky:4, far:.55 }]),
  // the script is behind: fewer things to hand over, not fewer pixels
  script: steps([{ sky:2, sun:3 }, { sky:3, close:2, scale:.74 }, { sun:4, far:.85 }, { sky:4, far:.7, scale:.68, looks:8 }, { far:.55, scale:.62 }, { pr:.8, far:.45, looks:6 }]),
};

export function createPace({ post, most, setPixels, low, asked }) {
  let kind = 'card', at = FULL, zone = 0, lock = asked === '0' ? 0 : null;
  const rich = !!post?.SW;
  // Phones and the plain drawing have one thing to give: pixels.
  const least = low ? .8 : 1, count = rich ? LEVELS.card.length : Math.max(1, Math.ceil((most - least) / .15) + 1);
  // Start where the last visit ended: a machine does not change overnight.
  let kept = 0;
  try { kept = Math.min(count - 1, +JSON.parse(localStorage.getItem('tlv-pace') || '{}')[rich ? 'rich' : 'plain'] || 0); } catch { /* private window */ }
  const g = governor({ levels:count, level:lock == null ? kept : 0 });
  function keep(level) {
    try { localStorage.setItem('tlv-pace', JSON.stringify({ [rich ? 'rich' : 'plain']:level })); } catch { /* private window */ }
  }
  function apply(level) {
    if (!rich) return setPixels(Math.max(least, most - .15 * level));
    at = LEVELS[kind][level];
    post.scale = at.scale;
    post.looks = at.looks;
    post.place.every = at.sky;
    post.sunMaps.every = at.sun;
    post.sunMaps.closeEvery = at.close;
    // The final pass already samples in normalised coordinates. Scale
    // the temporal, exposure and scene targets, leaving the display surface
    // intact. Resizing a live WebGL canvas synchronises pending GPU work.
    post.outputScale = Math.max(Math.min(most, .85), most * at.pr) / most;
  }
  if (lock == null && kept) apply(kept);
  return {
    get level() { return lock ?? g.level; }, get kind() { return kind; }, get far() { return at.far; }, get now() { return { ...at, wait:g.wait, middle:g.middle, busy:g.busy, goal:g.goal }; },
    // For pictures and measurements: hold one level, or null to let go.
    hold(level, which = 'card') { lock = level; if (level != null) { kind = which; apply(level); } else apply(g.level); },
    frame(gap, work, distance) {
      if (lock != null) return;
      const z = Math.round(Math.log2(Math.max(8, distance)));
      if (z !== zone) { zone = z; g.moved(); }
      const was = g.level, level = g.frame(gap, work);
      if (level === undefined) return;
      keep(level);
      if (!was && level) kind = g.busy > g.middle * .6 ? 'script' : 'card';
      apply(level);
    },
  };
}
