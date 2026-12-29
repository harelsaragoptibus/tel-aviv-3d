// The survey stores one position along the GTFS shape for each stop.
// At a loop or out-and-back, its nearest point can be the wrong pass
// through the same street. Reconsider only inconsistent bus sequences.
function choices(point, shape) {
  const result = [], [x, y] = point;
  for (let i = 1; i < shape.pts.length; ++i) {
    const [a,b] = shape.pts[i-1], [u,v] = shape.pts[i], dx=u-a, dy=v-b;
    const l2 = dx*dx + dy*dy;
    if (!l2) continue;
    const t = Math.max(0, Math.min(1, ((x-a)*dx+(y-b)*dy)/l2));
    const d2 = (x-a-dx*t)**2 + (y-b-dy*t)**2;
    if (d2 > 20*20) continue;
    const s = shape.cum[i-1] + (shape.cum[i]-shape.cum[i-1])*t;
    const last = result[result.length-1];
    // Consecutive segments alongside one platform are a single pass.
    if (!last || s-last.s > 30) result.push({s, d2});
    else if (d2 < last.d2) { last.s = s; last.d2 = d2; }
  }
  return result;
}

export function orderedCalls(route, shape, stops) {
  const {st, sd} = route;
  if (!st?.length || sd?.length !== st.length) return null;
  if (route.t !== 3 || !sd.some((s,i) => i && s <= sd[i-1])) return sd;
  if (!shape?.pts || !shape.cum) return null;
  let previous = [{ s:-Infinity, score:0 }];
  // Choose the shortest total squared displacement consistent with the
  // published stop order. Do not invent missing calls or move platforms.
  for (const id of st) {
    if (!stops[id]) return null;
    const current = [];
    for (const option of choices(stops[id], shape)) {
      let best;
      for (const p of previous) if (p.s + 3 <= option.s && (!best || p.score < best.score)) best = p;
      if (best) current.push({ s:option.s, score:best.score + option.d2, previous:best });
    }
    if (!current.length) return null;
    previous = current;
  }
  let pick = previous.reduce((a,b) => a.score <= b.score ? a : b);
  const ordered = new Array(st.length);
  for (let i = st.length-1; i >= 0; --i, pick = pick.previous) ordered[i] = pick.s;
  return ordered;
}

// Keep passenger forecasts separate from the immutable feed, the road
// graph, and the vehicle motion model. Most routes reuse the raw array.
export function passengerCalls(shapes, stops) {
  const cache = new WeakMap();
  return route => {
    if (!route) return null;
    if (cache.has(route)) return cache.get(route);
    const distances = orderedCalls(route, shapes[route.sh], stops);
    const calls = distances && { st:route.st, sd:distances };
    cache.set(route,calls);
    return calls;
  };
}

export function nextCall(calls, progress, dwelling = false) {
  if (!calls || !Number.isFinite(progress)) return -1;
  const s = calls.sd, threshold = progress - (dwelling ? 3 : .5);
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s[mid] < threshold) lo = mid+1;
    else hi = mid;
  }
  return lo < s.length ? lo : -1;
}

// A circular route may visit the same platform more than once.
export function remainingToStop(calls, id, progress, dwelling = false) {
  const first = nextCall(calls,progress,dwelling);
  if (first < 0) return null;
  const i = calls.st.indexOf(id, first);
  return i < 0 ? null : Math.max(0,calls.sd[i]-progress);
}

// Dwell is set by the motion model at a platform. A stopped bus in a
// queue is still approaching its next stop. Never show a later stop as
// the current one when an intermediate position was uncertain.
export function currentCall(calls, progress, dwelling) {
  const i = nextCall(calls, progress, dwelling);
  return i < 0 ? null : { i, at: !!dwelling && Math.abs(calls.sd[i]-progress) <= 4 };
}

// Pause briefly at each end. The entire name passes the window before
// the alternating language changes, including on the narrow door sign.
export const SIGN_PERIOD = 4500;
export function signOffset(width, visible, ltr, now) {
  const travel = width - visible;
  if (travel <= 0) return ltr ? 0 : travel;
  const phase = Math.min(1, Math.max(0, ((now % SIGN_PERIOD) - 500) / (SIGN_PERIOD - 1000)));
  return travel * (ltr ? phase : 1 - phase);
}
