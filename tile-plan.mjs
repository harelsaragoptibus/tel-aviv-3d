import { shadowShell } from './shadow-shell.mjs?v=143';
import { curvedEdges } from './geometry.mjs?v=143';
import { homeRoofs } from './roof-layout.mjs?v=143';

// Compute the city-wide inputs for roofs and street life without triangulating
// distant walls. Bounds include setbacks, sloping towers and open ground floors.
export function planTile(buildings, three) {
  const metadata = [], spots = [];
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  function extend(points) {
    for (const [x, y] of points) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, -y);
      z1 = Math.max(z1, -y);
    }
  }
  for (const b of buildings) {
    let roofY, curved;
    for (const vol of b.hidden ? [] : b.volumes) {
      const h = vol.y1;
      const ry = !b.multi && !vol.crown && b.style >= 0 && b.style <= 7 && h > 5 ? h - .75 : vol.ry ?? h;
      if (!vol.crown) roofY = ry;
      if (b.style === 2 && !vol.wrap && (vol.pts === b.pts || vol.pts === b.arc?.ring)) curved = curvedEdges(vol.pts);
      extend(vol.pts);
      if (vol.p1) extend(vol.p1);
      y0 = Math.min(y0, vol.y0, ry, h);
      y1 = Math.max(y1, vol.y0, ry, h);
    }
    metadata.push({ roofY, curved });
    if (b.residential) spots.push({ b, h: roofY ?? b.h, A: b.area });
  }
  const fixtures = homeRoofs(spots);
  const centre = buildings[0]?.centre;
  if (centre) Object.assign(fixtures,shadowShell(buildings,centre,three));
  buildings.forEach((b, i) => {
    if (b.residential) Object.assign(metadata[i], { box: b.box, hot: b.hot });
  });
  return { bounds: [x0, y0, z0, x1, y1, z1], metadata, ...fixtures };
}
