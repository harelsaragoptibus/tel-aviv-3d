import { BLACK, DARK, STEEL } from './tones.mjs';
const axles = [-1.337, 1.455], hub = (x) => [x - .17, .145, .75, x + .17, .485, .91];
const cut = [
  [/^gum/, [-9, -9, 0, 9, 9, .785], 'drop'], // the unseen inner half of the tyres: their tread is heavy
  ...axles.map((x) => [/^Color_B(05|08)/, hub(x), 'drop']), // brakes and bolts behind the spokes
  [/^Color_B05$/, [-1.7, .35, 0, .85, 1.22, .6], 'cabin', '#242526'],
  [/^Color_B05$/, [-1.2, .18, 0, .98, .92, .7], 'cabin', '#1b1c1d'],
];
export default { uid: 'a50e6423aa49488bb1e6936979884748', title: 'Kia Optima (K5)', author: 'Savelliy 07', len: 4.845, w: 1.83, h: 1.455, wb: 2.795, weight: 6, fwd: 'z', belt: .95,
  plate: [.44, .7], paint: .0005, near: 34000, wheel: 2,
  cut,
  rules: [
    [/^Color_B05$/, 'drop', null, /Object_(502|248|383|246|357|534|472|215|482|512|94|138)\b/], // honeycomb behind the lower grille bars, rubbers and linings inside the shut lines
    // The trims are one material in the source; apart, the distant version thins each by itself.
    [/^Color_B05$/, 'gloss', BLACK, /Object_(84|177|114|480|122|401|148|191|518|211|250|260|307|337|442|470|506|219|285)\b/], // window frames and pillars
    [/^Color_B05$/, 'matte', DARK, /Object_(226|244|385|526)\b/], // skirt, sills, wheel wells
    [/^Color_B05$/, 'matte', '#0e0f10', /Object_(395|484|90|232|305|452|280|159)\b/], // bumper grilles and lamp housings
    [/^Color_B06_1$/, 'clear'], // headlight covers
    [/^gum/, 'tyre'],
    [/^Color_A08_5/, 'metal', STEEL], // polished face of the rims
    [/^Color_B06_3/, 'gloss', '#85898e'], // spokes behind it
    [/^Color_B08/, 'metal', '#9a9ea3'], // brake discs
    [/^Color_(A08_2|B04)$/, 'lamp', '#eef1f4'], // lenses, day lights
    [/^Color_A08_3$/, 'lamp', '#dfe3e7'], // fog lights
    [/^Color_A08_1$/, 'metal', '#c6c9cd'], // headlight bowls
    [/^Color_A03$/, 'metal', STEEL],
    [/^Color_C01$/, 'tail', '#6a0407'],
    [/^Color_A08$/, 'paint'],
    [/^Color_B06$/, 'glass'],
    [/^Material\.003$/, 'gloss', BLACK], // glass roof
    [/^Material\.00[12]$/, 'gloss', BLACK], // badge ground
    [/^Color_E03$/, 'matte', BLACK], // grille mesh
    [/^(Color_A08_4|Color_E07|FrontColor|Color_A07|Material)/, 'metal', STEEL],
    [/./, 'matte', BLACK],
  ] };
