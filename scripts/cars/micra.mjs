import { BLACK, DARK, STEEL } from './tones.mjs';
const FRAME = '#17181a';
export default { uid: '66aa00a8fd2c44498d1541c399df3673', title: 'NISSAN MICRA', author: 'Nissan France', len: 3.999, w: 1.743, h: 1.455, wb: 2.525, weight: 10, fwd: '-x', belt: .92,
  plate: [.452, .827], paint: .0004, near: 34000,
  cut: [ // the distant version thins each colour on its own: window frames and rear bumper apart from wipers and linings
    [/BlackMatte/, [-.6, .8, .5, .4, 1.6, 1], 'drop'],
    [/^CarPlastics$/, [-1.6, .8, .5, .72, 1.4, 1], 'matte', FRAME],
    [/^CarPlastics$/, [-2.1, .1, 0, -1.5, .7, 1], 'matte', FRAME],
  ],
  rules: [
    [/occlu|_21/, 'drop'],
    [/Interior/, 'cabin', '#232425'],
    [/^material$|CarSecondary/, 'paint'],
    [/wheelgroup/, 'tyre'],
    [/Glass_|^Glass$|dotted/, 'glass'],
    [/LightGlassRed|light_rear/, 'tail', '#8c0508'],
    [/LightGlass|GlassClear/, 'clear'],
    [/^Lights|fog|chev/, 'lamp', '#e9ecee'],
    [/orange/, 'metal', STEEL],
    [/insert/, 'gloss', BLACK],
    [/alloy|Chromes/, 'metal', STEEL],
    [/Glossy|light_black/, 'gloss', BLACK],
    [/gum/, 'matte', FRAME],
    [/./, 'matte', DARK],
  ] };
