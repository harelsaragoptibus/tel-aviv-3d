import { DARK, STEEL } from './tones.mjs';
export default { normals: 'geometry', uid: '152f62800be34652af0545487129ca2e', title: 'Mercedes-Benz Sprinter', author: 'Savelliy 07', len: 5.91, w: 1.993, h: 2.5, wb: 3.665, weight: 5, fwd: 'z', belt: 1.3,
  // The flat faces of the side mouldings round the rear wheel, each a part of
  // its own by a colour one step off: too few triangles to thin, so they stay flat.
  cut: [['^Color_A01_1$', [-2.1, 1.3535, .9, -.98, 1.3945, 1], 'drop'], ['^Color_A01_1$', [-1.35, 1.3505, .9, -.98, 1.3536, 1], 'drop'], // body that pokes through the rail of the sliding door
    ['^Color_A10$', [-2.5, .605, .96, -2.29, .74, 1], 'matte', '#1b1c1e'], ['^Color_A10$', [-1.26, .59, .98, -1.19, .73, 1.01], 'matte', '#1c1c1d'], ['^Color_A10$', [-1.13, .59, .98, -1.09, .73, 1.01], 'matte', '#1b1d1d']],
  plate: [.45, .655, -.43], paint: .0007, near: 34000,
  // the source has no colours: names say nothing, places do
  rules: [
    [/^Color_A10$/, 'cabin', '#1e1f20', /_interior/], // dashboard; the dark liner behind the door gaps stays
    [/^Color_B01$/, 'drop'], // hinges of the rear doors, finer than anything around them
    // mirrors, front bumper and headlight bowls: groups of their own, so that the
    // distant van does not melt them together with the grille and the mouldings
    [/^Color_A10$/, 'matte', '#1b1c1b', /Object_(334|144)( |$)/],
    [/^Color_A10$/, 'matte', '#1b1b1d', /Object_38( |$)/],
    [/^Color_007$/, 'metal', '#c9ccd1'],
    [/^Color_A01_1$/, 'paint'],
    [/^Color_B02$/, 'tyre'],
    [/^Color_A25$/, 'gloss', '#a3a7ab'], // painted steel rims
    [/^Material(\.00\d)?$|^Translucent_Glass_Gray_1$/, 'glass'],
    [/^Color_A23$/, 'tail', '#8c0508'],
    [/^Translucent_Glass_Gray(_2)?$/, 'clear'], // lamp covers
    [/^Color_000$|^Color_A01$/, 'lamp', '#f2f4f5'], // bulbs
    [/^Color_004$/, 'amber', '#c25a08'], // indicators, front and mirror
    [/^Color_(A07|B04|C12|007)$|^material$/, 'metal', STEEL], // star, mirror glass, lamp bowls
    [/^Color_A1[138]$/, 'cabin', '#26282a'],
    [/^Color_(F19|002)$/, 'drop'], // mesh behind the grille
    [/./, 'matte', DARK],
  ] };
