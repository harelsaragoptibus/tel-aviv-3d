// The street fleet: which published model each car comes from, how its
// materials map to ours, and the real dimensions it is scaled to.
//   fwd      axis of the source model that points ahead
//   rules    tried in order: [material name, class, colour, mesh or node name]
//            classes: paint, gloss, matte, metal, tyre, glass, lamp, tail, amber,
//            texlamp, textail (keep the source texture), cabin, clear (lamp covers), drop
//   cut      one material split by place: [name, [x0, y0, |z|0, x1, y1, |z|1], class, colour]
//   belt     glass lower than this is a lamp cover, not a window
//   plate    height of the front plate, of the rear one, and its sideways offset
//   paint    how far the thinned body may stray, in metres; near: triangle budget
//   normals  'geometry' when the source's own shading is uneven
//   lift, track  raise the body, move the wheels in; wheel: which one to copy
//   cabin    a class of its own: kept apart, thinned to 2,500 triangles, drawn close by
//   cabinFrom, rims   another car that lends its cabin or its wheels
//   clear    lamp covers: drawn close by with the windows, as clear panes
//   discs    false where the source's own brake discs are to stay alone
//   tyre     'turned' to replace the source's; it happens by itself for cut treads
// Boxes are measured from the middle of the car's length. The distant wheels
// carry a picture of the near rim.
import tucson from './cars/tucson.mjs';
import cx5 from './cars/cx5.mjs';
import sportage from './cars/sportage.mjs';
import micra from './cars/micra.mjs';
import i30 from './cars/i30.mjs';
import octavia from './cars/octavia.mjs';
import optima from './cars/optima.mjs';
import c1 from './cars/c1.mjs';
import sprinter from './cars/sprinter.mjs';
export const cars = { tucson, cx5, sportage, micra, i30, octavia, optima, c1, sprinter };
