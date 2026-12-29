import { BLACK, STEEL } from './tones.mjs';
export default { uid: '852ea89f86e647998b11b7eb9cac6f8a', title: 'Skoda Octavia RS', author: 'vershinin.nvkz', len: 4.685, w: 1.814, h: 1.448, wb: 2.68, weight: 15, cabinFrom: 'optima', fwd: 'z', belt: .93,
  plate: [.475, .85], clip: [-4.4, 1.5], paint: .0007, near: 38000,
  // the sheet that keeps the door gaps black, a few large triangles: with a black
  // of their own they are too few to be thinned, and stay behind the distant doors
  cut: [
    [/^cernocerna$/, [-1.2, .72, .7, .7, .915, 1], 'matte', '#0b0c0e'],
    [/^cernocerna$/, [-1.2, .4, .7, .7, .72, 1], 'matte', '#0b0d0d'],
    // no RS badges: this is the ordinary car and the taxi
    [/^chrom$/, [2.1, .6, .17, 2.3, .65, .31], 'drop'],
    [/^chrom$/, [-2.3, .69, .34, -2.17, .73, .47], 'drop'],
  ],
  rules: [
    [/kastle/, 'paint'],
    [/guma/, 'tyre'],
    [/^sklo/, 'glass'],
    [/uni_sklo/, 'clear'],
    [/keramik|poznav/, 'drop'],
    // the mirror caps share this one with the grille frame: black, as on the RS
    [/cerny_chrom|klavir/, 'gloss', BLACK],
    [/^kola|chrom$|zrcatka/, 'metal', STEEL],
    [/textura/, 'tail', '#8c0508'],
    // clear lens units in the headlights and mirrors; behind them bright metal
    [/blinkr/, 'lamp', '#dfe2e5'],
    [/svetla_uni/, 'metal', STEEL],
    [/./, 'matte', BLACK],
  ] };
