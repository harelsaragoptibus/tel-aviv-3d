// A placement is either rejected (0), unchanged (1), or one of the 11
// rings × 16 directions used by the pavement search. Keep the original
// double-precision arithmetic, including the survey's angle increment.
export function offsetTree(x, y, step) {
  if (step === 1) return [x, y];
  const n = step - 2, angle = (n % 16) * .3927, radius = (1 + Math.floor(n / 16)) * .5;
  return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
}

// Header words, followed by byte streams for survey moves, crown scales,
// eligible road edges and lamp candidates. The five counters precede the
// streams so the audit counts include rejected trees as on the slow path.
// Bump the format when placement rules or iteration order change.
const version = 5, header = 13;
// Lamp candidates are tested in order. A single extra obstacle can change
// how many tries a pole needs, shifting every subsequent lookup. The
// static survey ID cannot see generated traffic signals or relocated stops.
export function lampLayoutId(signals,stops) {
  let value=2166136261;
  const add=q=>{value=Math.imul(value^q,16777619);};
  for(const rows of [signals,stops]){
    add(rows.length);
    for(const p of rows){
      add(Math.round(p.x*1000));
      add(Math.round(p.y*1000));
      add(Math.round((p.rot||0)*10000));
      add(p.poleOnly?1:0);
    }
  }
  return value>>>0;
}
export function lampClearance(plan,id){
  return plan?.lampId===id?plan:undefined;
}

// A wall bracket can replace a ground lamp. That changes the number of
// candidates tried and can shift every following decision, even when the
// pole register is identical. Confirm the complete path before publishing
// any placements. Quantise to mm so trig rounding is engine-independent.
export function lampChecks(plan, survey, record) {
  let i = 0, trace = 2166136261;
  const data = plan?.lamps;
  const ok = (x, y) => {
    trace = Math.imul(trace ^ Math.round(x * 1000), 16777619);
    trace = Math.imul(trace ^ Math.round(y * 1000), 16777619);
    const result = data && i < data.length ? data[i] : +survey(x, y);
    trace = Math.imul(trace ^ result, 16777619);
    i++;
    if (record) record.lamps.push(result);
    return result;
  };
  const valid = () => {
    if (record) record.trace = trace >>> 0;
    return !plan || (i === data.length && (trace >>> 0) === plan.lampTrace);
  };
  return { ok, valid };
}


const validCrown = new Set([0, 33, 46, 62, 80, 100]);
export function surveyId(data, release = '', levels) {
  // Detect local edits even before the next city data release.
  let id = 2166136261;
  for (let i = 0; i < release.length; i++) id = Math.imul(id ^ release.charCodeAt(i), 16777619);
  for (const buffer of [data.trees, data.roads, data.buildings, data.kerbs, data.graph, data.furn, data.points, data.kgap]) {
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i++) id = Math.imul(id ^ bytes[i], 16777619);
  }
  // The finished bank line, including local corrections to the quay,
  // affects the dry-land tests for both trees and lamps.
  if (levels) for (let k = 0; k < levels.P.length; k++) {
    const [x, y] = levels.P[k];
    id = Math.imul(id ^ Math.round(x * 1000), 16777619);
    id = Math.imul(id ^ Math.round(y * 1000), 16777619);
    id = Math.imul(id ^ levels.T[k], 16777619);
  }
  return id >>> 0;
}

export function encodePlan(id, steps, tiles, counts, edges = [], lamps = [], lampId = 0, lampTrace = 0) {
  const crowns = [];
  for (const tile of tiles.values()) for (const tr of tile.trees) {
    const code = Math.round(tr[15] * 100);
    if (!validCrown.has(code) || code / 100 !== tr[15]) throw Error('Crown scale cannot be packed losslessly');
    crowns.push(code);
  }
  const bytes = new Uint8Array(header * 4 + steps.length + crowns.length + edges.length + lamps.length);
  new Uint32Array(bytes.buffer, 0, header).set([version, id, steps.length, crowns.length, edges.length, lamps.length, lampId, lampTrace, ...counts]);
  bytes.set(steps, header * 4);
  bytes.set(crowns, header * 4 + steps.length);
  const at = header * 4 + steps.length + crowns.length;
  bytes.set(edges, at);
  bytes.set(lamps, at + edges.length);
  return bytes;
}

export function decodePlan(buffer, id, count) {
  if (!buffer || buffer.byteLength < header * 4) return null;
  const [v, source, n, size, ne, nl, lampId, lampTrace, ...counts] = new Uint32Array(buffer, 0, header);
  if (v !== version || source !== id || n !== count || buffer.byteLength !== header * 4 + n + size + ne + nl) return null;
  const steps = new Uint8Array(buffer, header * 4, n);
  const crowns = new Uint8Array(buffer, header * 4 + n, size);
  const edges = new Uint8Array(buffer, header * 4 + n + size, ne);
  const lamps = new Uint8Array(buffer, header * 4 + n + size + ne, nl);
  if (lamps.some(v => v > 1)) return null;
  if (edges.some(v => v > 1)) return null;
  if (steps.some(s => s > 177) || crowns.some(c => !validCrown.has(c))) return null;
  return { steps, crowns, counts, edges, lamps, lampId, lampTrace };
}

export async function loadPlan(release) {
  try {
    // Don't hold up the live calculation if the optional asset stalls.
    const r = await fetch('tree-plan.bin?d=' + release, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return null;
    return await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  } catch {
    // Optional acceleration. A missing or corrupt file uses the survey.
    return null;
  }
}
