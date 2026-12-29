// A facade and its trim share one surveyed floor. HILL.seat normally infers a
// support from a triangle's centroid, which can cross the building outline
// halfway across a beam, or find two different owners for the same roof.
import { BufferAttribute } from 'three';
import { houseLift, hillAt } from './hill.js?v=142';

// Entries refer to the same building numbers as tw.json. Zero denotes a
// ground-following model. Unlisted models keep the default HILL behavior.
const support = {
  amir:0, museum:0, operahouse:0, market:0, elifelet:40395, hatikva:52492,
  opera:18048, ariela:16551, busfront:756, cbsdeck:756,
  arena:11886, velodrome:37830, peres:44393,
  yehuda:36736, russian:31418, jabaliya:2783, ajami:29910, siksik:45268,
  hatachana:14314, univ:24862, ichilov:37789, savidorhall:15805,
  dizcenter:22691, dizengoff:22691, kdpool:41187, danplaza:8746
};
const fixed = h => Math.abs(h) < .0001 ? .0001 : h; // zero means terrain in the vertex shader
export function civicGrade(list) {
  const glass = [], lettering = [];
  const datum = id => id === 0 ? 0 : list?.[id] ? fixed(list[id].hl ?? 0) : undefined;
  function track(key, kit, signs) {
    const solids = [];
    let h = datum(support[key]), i = 0, j = kit.glass.P.length/3, l = signs.length * 6;
    const end = () => {
      const I = kit.P.length/3, J = kit.glass.P.length/3, L = signs.length * 6;
      if (h !== undefined) {
        if (I > i) solids.push([i, I, h]);
        if (J > j) glass.push([j, J, h]);
        if (L > l) lettering.push([l, L, h]);
      }
      i = I; j = J; l = L;
      return solids;
    };
    kit.onHost = id => { end(); h = datum(id); return list?.[id]?.roofY ?? list?.[id]?.h; };
    // Independent terrace or plant room. Its parapets and equipment reference
    // the centre of the same terrace, even on the steep steps of Old Jaffa.
    kit.onRoof = (x, y) => { end(); h = fixed(houseLift(x, y) || hillAt(x, y)); };
    return { end, height: () => h };
  }
  return { track, glass, lettering };
}

export function addCivic(world, mesh, spans) {
  mesh.raycast = () => {};
  if (!spans.length) { world.add(mesh); return; }
  const source = mesh.geometry.attributes.position, n = source.count;
  const whole = spans.reduce((s,[a,b]) => s + b-a, 0) === n;
  // HILL.watch runs synchronously on add, lowering the feet of generic house
  // walls in a private copy. Fully assigned kits can skip that pass altogether.
  if (whole) mesh.userData.hill = false;
  else world.add(mesh);
  const g = mesh.geometry, { position, aLift } = g.attributes;
  let lift = aLift?.array;
  for (const [a, b, h] of spans) {
    if (position !== source) position.array.set(source.array.subarray(3*a,3*b), 3*a);
    if (!h) { lift?.fill(0,a,b); continue; }
    if (!lift) lift = new Float32Array(n);
    // The supports meet the actual grade. Do not bury a visible threshold or
    // raise the posts to a wall height sampled from an adjacent building.
    for (let i=a; i<b; i++) lift[i] = source.getY(i) <= .101 ? 0 : h;
  }
  if (!aLift && lift) g.setAttribute('aLift',new BufferAttribute(lift,1));
  if (whole) world.add(mesh);
}
