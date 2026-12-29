import { BLACK, STEEL } from './tones.mjs';
// The source repeats a few mesh names; the loader numbers them, so a number picks one piece.
const body = (...n) => new RegExp('Tricoat_840978_0_(' + n.join('|') + ') ');
// Far away the largest group of one colour melts first: a tone of its own keeps a piece whole.
const FLOOR = '#0c0d0d', MIRROR = '#0e0f10', SPARE = '#0d0e0f';
export default { uid: '334053c217c749c2ab12f664050c9435', title: 'Citroen C1', author: '3DDomino', len: 3.435, w: 1.63, h: 1.465, wb: 2.34, weight: 9, cabinFrom: 'micra', fwd: '-x', belt: .95,
  plate: [.42, .375], paint: .0003, near: 34000, far: 4900, normals: 'geometry', lift: -.045, tyre: 'turned',
  rules: [
    [/BrightRed/, 'matte', FLOOR, body(5, 6, 7, 9, 10, 12, 14, 16, 18, 19, 30, 73)], // wheel wells and floor
    [/BrightRed/, 'matte', FLOOR, body(21, 28, 62, 63)], // scuttle under the windscreen
    [/BrightRed/, 'matte', SPARE, body(23, 65)], // lip under the front bumper
    [/BrightRed/, 'matte', BLACK, body(38, 39, 40)], // edges of the grille slot and of the rear panel
    [/BrightRed/, 'drop', '', body(11, 81)], // strips hidden under the front wings
    [/BrightRed/, 'paint'],
    [/Tire/, 'tyre'],
    [/Cubes/, 'clear'], // headlight covers and the source plate
    [/Ridges|Red_2/, 'tail', '#5c0305'],
    [/Glass/, 'glass', '#030303'],
    [/Steel/, 'drop', '', /Steel_(#1_)?0 /], // behind the tail lamps
    [/Steel/, 'gloss', '#85898e'], // silver plastic wheel covers
    [/Chrome_P/, 'lamp', '#c9ced2', /#(1|3|4)_0 |Polished_0 /], // reflectors
    [/Chrome_P/, 'metal', STEEL],
    [/Chrome_B/, 'lamp', '#72777c'], // headlight housings: as lamps they also keep their shape far away
    [/Plastic_Bla/, 'gloss', '#101112', /Black_#1_0_21 |Black_#2_0_1[79] /], // window frames
    [/Plastic_Bla/, 'matte', MIRROR, /Black_#1_0_([6-9]|10|12) /],
    [/Plastic_Bla/, 'matte', SPARE, /Black_#1_0_(11|13|18|19) /],
    [/Plastic_Bla/, 'matte', FLOOR, /Black_(#2_0_[6-9]|#1_0_[1-3]) |Black_#1_0 /], // rear panel
    [/Plastic_Bla/, 'matte', BLACK],
    [/./, 'matte', BLACK],
  ] };
