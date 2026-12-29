import { BLACK, STEEL, DIM } from './tones.mjs';
export default { normals: [[-2.2, .2, .7, .85, 1.15, 1.1]], uid: '7674a3bd168a451daf73fc0a33d39589', title: '2015 Hyundai Tucson', author: 'razor24', len: 4.475, w: 1.85, h: 1.655, wb: 2.67, weight: 16, fwd: 'z', belt: 1, paint: .00005,
  plate: [.44, .735],
  cut: [
    [/chrome/, [-1.25, .9, .84, .2, 1.1, .95], 'paint'], // door handles
    [/^glass$/, [.5, 1.13, .88, .8, 1.19, 1.05], 'drop'], // cover of the mirror blinker
    [/^glass$/, [-1.8, 1.48, 0, -1.7, 1.51, .2], 'tail', '#5c0306'], // third brake light
    [/black_plastic/, [-2.2, 1.1, .5, .95, 1.6, .83], 'gloss', BLACK], // window frames, pillars, spoiler fins
  ],
  rules: [
    [/glass/, 'clear', null, /backlights|frontlights/], // lamp covers
    [/sits/, 'cabin', '#2a2a2b'],
    [/interior|panel/, 'cabin', '#1d1e1f'],
    [/varnish/, 'paint'],
    [/rubber/, 'tyre'],
    [/glass/, 'glass'],
    [/^metal$/, 'gloss', '#8f9397'], // painted alloy: spokes, roof rails, skid plates
    [/chrome|mirror/, 'metal', STEEL],
    [/metal_dark/, 'metal', DIM],
    [/red/, 'tail', '#5c0306'],
    [/front_lamps|white/, 'lamp', '#e9ecee'],
    [/blink/, 'amber', '#8f3f08'],
    [/brakes/, 'drop'], // the converter turns its own
    [/./, 'matte', '#141516'],
  ] };
