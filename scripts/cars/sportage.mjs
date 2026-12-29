import { BLACK, DARK } from './tones.mjs';
export default { uid: 'f15205a444fb42f7a2ebf6765a36026a', title: 'Kia Sportage (SL 2011-2014)', author: 'farhad.Guli', len: 4.44, w: 1.855, h: 1.635, wb: 2.64, weight: 15, cabinFrom: 'tucson', near: 34000, fwd: 'z', belt: 1.0,
  plate: [.47, .663], paint: .0003,
  cut: [ // the black cladding in four pieces: the distant car keeps its arches and sills
    [/Rubber/, [-3, 0, .74, 3, .95, 2], 'matte', '#1a1b1c'],
    [/Rubber/, [-3, 0, 0, -1.6, .95, .74], 'matte', '#1c1c1d'],
    [/Rubber/, [1.75, .3, 0, 3, .67, .74], 'matte', '#191a1b'],
    [/Body_1$/, [2.2, 0, 0, 3, .6, .3], 'drop'], [/Body_1$/, [-3, 0, 0, -2.1, .8, .3], 'drop'], // behind the plates
    ...[[2.1, .7, 0, 2.2, .768, .09], [2.1, .812, 0, 2.2, .84, .09], [2.1, .768, .062, 2.2, .812, .09]].map((b) => [/chrome_shiny/, b, 'gloss', BLACK]), // ring of the front badge
  ],
  rules: [
    [/^motor(_5)?$/, 'matte', BLACK], // the radiator and its cover close the grille
    [/motor|Interior|wheel_rb/, 'drop'],
    [/^material/, 'drop'], // source plates and small lettering
    [/^black$/, 'drop'],
    [/^Body_1$/, 'metal', '#7c8085'], // headlight reflectors
    [/ethihad/, 'paint'],
    [/^Wheel$/, 'tyre'],
    [/window_glass/, 'glass'],
    [/Glass_Gray$/, 'tail', '#8c0508'],
    [/Glass_Gray_1/, 'gloss', '#a9acb0'],
    [/Glass_lights/, 'clear'],
    [/lamp__car/, 'lamp', '#e9ecee'],
    [/chrome_matte_DARK/, 'gloss', '#85898e'],
    [/chrome_matte1/, 'gloss', '#a4a8ad'],
    [/chrome/i, 'metal'],
    [/shiny|boot/, 'gloss', BLACK],
    [/Body_4/, 'matte', BLACK], // wheel arch liners, apart from the trims so the far car keeps clean sills
    [/Rubber/, 'matte', DARK],
    [/./, 'matte', DARK],
  ] };
