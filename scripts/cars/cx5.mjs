import { BLACK, DARK, STEEL } from './tones.mjs';
export default { uid: '0ca0354c7b2a41bbb84c835ff046e8e5', title: 'Mazda CX-5', author: 'tnnv', len: 4.555, w: 1.84, h: 1.67, wb: 2.7, paint: .0003, near: 34000, weight: 11, cabinFrom: 'tucson', fwd: 'z', belt: 1.0, plate: [.47, .865],
  rules: [
    [/Plastic/, 'drop', null, /Cylinder00[34]/],
    [/Main/, 'paint'],
    [/Protect/, 'tyre'],
    [/Glass/, 'glass'],
    [/Wheels/, 'metal', STEEL],
    [/BackL/, 'textail', '#c48484'],
    [/Lights/, 'texlamp'],
    [/Dark/, 'matte', BLACK],
    [/./, 'matte', DARK],
  ] };
