import { BLACK, STEEL, DIM } from './tones.mjs';
// len includes the tuner's front lip, which is cut away after scaling
export default { uid: '036a13aefc3f48c5ba996aa2361b429e', title: '2011 Hyundai i30 FD', author: 'D3NK', len: 4.304, w: 1.775, h: 1.48, wb: 2.65, weight: 13, cabinFrom: 'micra', rims: 'sportage', fwd: 'z', belt: .95,
  plate: [.41, .405], lift: .027, track: .025, near: 34000, paint: .0006, normals: 'geometry',
  cut: [[/C01/, [1, 0, 0, 3, .3, 2], 'drop'], [/black1/, [1.4, 0, 0, 3, .15, 2], 'drop'], [/black1/, [-1.45, .22, .7, 1.1, 1.0, .9], 'matte', '#0d0e0f'], [/black1/, [.9, .45, .3, 2.3, 1.05, .9], 'matte', '#0c0d0e']], // shut lines apart: they thin out cleaner
  rules: [
    [/lamp-0|headlight-0|rearlight-0-[13]|rearlight-0$|reflect-0|^glass$|edit|te$/, 'clear'],
    [/^black$|^black_1$|A08|material_3/, 'drop'], // racing brakes, plate screws
    [/window/, 'glass'],
    [/paint|C02_1|A07_1/, 'paint'], // the last two: door handles, roof
    [/Tyre|tire/, 'tyre'],
    [/disc|muffler-1/, 'metal', DIM],
    [/lamp-reversing/, 'lamp', '#e9ecee'],
    [/lamp-turn|A04/, 'amber', '#c25a08'],
    [/wheel1/, 'matte', '#84878b'],
    [/C01|B06|chrome|mirror|headlight-reflect|foglamp-reflect|r-lamp-reflect(_body|-turn|-rev)/, 'metal', STEEL],
    [/r-lamp|lamp-red|rearlight|brake|A07|B04|B05_/, 'tail', '#6a0407'],
    [/headlight-light|A02/, 'lamp', '#e9ecee'],
    [/B05$/, 'drop'],
    [/headlight|foglamp/, 'gloss', BLACK],
    [/./, 'matte', BLACK],
  ] };
