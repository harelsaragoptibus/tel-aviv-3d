// Tiles use survey coordinates (+y north). A plot or fence crossing an
// edge is present on both sides. Reunite by survey ID before placement.
export const span = 960;
export function coverage(x0, y0, x1, y1) {
  const keys = [];
  for (let i = Math.floor(x0/span); i <= Math.floor(x1/span); i++) {
    for (let j = Math.floor(y0/span); j <= Math.floor(y1/span); j++) keys.push(i + '_' + j);
  }
  return keys;
}

export function plotRecord(i, x, y, points) {
  const p = [], t = [];
  for (let k = 0; k < points.length; k += 3) {
    p.push([x/4 + points[k]/20, y/4 + points[k+1]/20]);
    t.push(points[k+2]);
  }
  return { i, p, t };
}

export function combine(parts) {
  const plots = new Map(), barriers = new Map();
  for (const part of parts) {
    for (const row of part.plots) plots.set(row[0], row);
    for (const row of part.barriers) barriers.set(row[0], row);
  }
  const ordered = rows => [...rows.values()].sort((a,b) => a[0]-b[0]);
  return { plots: ordered(plots).map(row => plotRecord(...row)), barriers: ordered(barriers) };
}

export async function fetchLayer(name, release) {
  const r = await fetch('districts/' + name + '.bin?v=' + release);
  if (!r.ok || !r.body) throw Error('Missing ' + name);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
}

// Keep one complete neighborhood installed until its replacement arrives.
// Pending and settled tiles share a bounded cache. Never publish a stale
// response after a jump or mix a partial neighborhood into placement.
export function neighborhood(keys, load, install, recover, limit = 12) {
  const available = new Set(keys), cache = new Map();
  let current = '', requested = '', generation = 0, recovering;
  let ready = Promise.resolve(), covered = false;
  let installed = new Set();
  // Entrances reach 135 m and a complete 60 m border cell can be used.
  // Retain it while prefetching the outer 100 m of the next neighborhood.
  function contains(w,s,e,n) {
    return coverage(w,s,e,n).every(k => !available.has(k) || installed.has(k));
  }
  function covers(x, y) {
    return contains(x-200,y-200,x+200,y+200);
  }
  function update(x, y, distance) {
    if (recovering || distance > 650) return ready;
    covered = !!current && covers(x, y);
    const ids = coverage(x-300, y-300, x+300, y+300).filter(k => available.has(k));
    const next = ids.join('/') || 'empty';
    if (next === requested) return ready;
    requested = next;
    const token = ++generation;
    if (next === current) return ready = Promise.resolve();
    const parts = ids.map(key => {
      const entry = cache.get(key) ?? load(key);
      cache.delete(key);
      cache.set(key, entry);
      return entry;
    });
    while (cache.size > limit) cache.delete(cache.keys().next().value);
    ready = Promise.all(parts).then(data => {
      if (generation !== token) return;
      install(combine(data));
      installed = new Set(ids);
      current = next;
      covered = true;
    }).catch(async error => {
      if (generation !== token) return;
      cache.clear();
      recovering = recover(error).then(data=>{install(data);installed=new Set(available);});
      await recovering;
      covered = true;
      current = next;
    });
    ready.catch(error => console.warn('Neighborhood unavailable', error));
    return ready;
  }
  return { update, contains, get ready() { return ready; }, get loaded() { return covered; },
    get cached() { return cache.size; }, get region() { return current; } };
}
