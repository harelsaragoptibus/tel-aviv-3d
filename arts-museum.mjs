// Tel Aviv Museum of Art. Local survey outline and heights, entrance details interpreted
// from the plaza photographs. Along the counter-clockwise outline, positive depth is out.
function front(K, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / L, v = (b[1] - a[1]) / L;
  const at = (x, z, d = 0) => [a[0] + x * u + d * v, a[1] + x * v - d * u, z];
  const face = (x, X, z, Z, d, c, M = K) => M.quad(at(x, z, d), at(X, z, d), at(X, Z, d), at(x, Z, d), M.col(c));
  const block = (x, X, z, Z, d, D, c) => K.bar(at(x, z, (D + d) / 2), at(X, z, (D + d) / 2), D - d, Z - z, c);
  return { at, L, az: Math.atan2(v, -u) * 180 / Math.PI, face, block };
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Each joint occupies its own strip of the wall. No overlaid lines casting shadows.
function courses(w, z, Z, d, columns, rows, shades, joint) {
  const seam = .032;
  for (let j = 0; j < rows; j++) {
    const lo = z + (Z - z) * j / rows, hi = z + (Z - z) * (j + 1) / rows;
    for (let i = 0; i < columns; i++) {
      const x = w.L * i / columns, X = w.L * (i + 1) / columns;
      // Split joints at panel endpoints so they interpolate the same ground elevation.
      w.face(x, X, lo, lo + seam, d, joint);
      if (i) w.face(x, x + seam, lo + seam, hi, d, joint);
      w.face(x + (i ? seam : 0), X, lo + seam, hi, d, shades[(i * 5 + j * 3 + i * j) % shades.length]);
    }
  }
}

// Ground-level glazed doors. One plane for each material, handles on the meeting stiles.
function foyer(K, w, start, width, h, d, n, doors) {
  const end = start + width, step = width / n, metal = '#90999a', frame = '#526068';
  w.face(start, end, 0, h, d, h > 5 ? '#475e69' : '#344650', K.glass || K);
  for (let i = 0; i <= n; i++) {
    const x = start + step * i;
    w.block(x - .058, x + .058, 0, h, d, d + .115, i % 3 ? frame : metal);
  }
  for (const z of [2.56, h - .13]) w.face(start, end, z, z + .11, d + .08, metal);
  if (h > 5) w.face(start, end, 4.46, 4.54, d + .08, frame);
  for (const i of doors) {
    const x = start + (i + .5) * step;
    for (const e of [-1, 1]) {
      const s = x + e * .53;
      w.face(s - .485, s + .485, 0, 2.42, d + .055, '#637f88', K.glass || K);
      w.face(x + e * .13 - .034, x + e * .13 + .034, .83, 1.66, d + .105, '#dfdbce');
      w.face(s - .485, s + .485, .12, .24, d + .075, frame);
    }
    for (const s of [x - 1.06, x, x + 1.06]) w.face(s - .044, s + .044, 0, 2.56, d + .09, metal);
    w.face(x - 1.1, x + 1.1, 2.42, 2.56, d + .09, frame);
  }
}

// Thin triangular reveals cut directly out of the folded concrete on the west jamb.
function reveal(K, triangle, inside, colour) {
  const middle = mix(mix(triangle[0], triangle[1], .5), triangle[2], 1 / 3);
  const rim = triangle.map(p => mix(middle, p, .37)), back = rim.map(p => mix(p, inside, .075));
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    K.quad(triangle[i], triangle[j], rim[j], rim[i], colour);
    K.quad(rim[i], rim[j], back[j], back[i], K.col('#716f65'));
  }
  (K.glass || K).tri(...back, K.col('#283237'));
}

function amirEntrance(K, w) {
  const { at, face, L } = w, top = 6.4, left = 22, right = 37, back = -4.8;
  const pale = K.col('#d7d4cb'), buff = K.col('#c9c7be'), shade = K.col('#b5b2a9');
  // The folds meet the upright corner on the west and turn inwards at the lobby.
  const feet = [[0, 0], [6.1, -.8], [10.2, -2.75], [15.8, -2.1], [left, -3.2]];
  const lintel = [0, 4.6, 9.8, 17.5, left];
  for (let i = 0; i < feet.length - 1; i++) {
    const a = at(feet[i][0], 0, feet[i][1]), b = at(feet[i + 1][0], 0, feet[i + 1][1]);
    const c = at(lintel[i + 1], top), d = at(lintel[i], top);
    K.tri(a, b, c, i % 2 ? buff : shade);
    if (i) reveal(K, [a, c, d], at(13, 3, -6), i % 2 ? pale : buff);
    else K.tri(a, c, d, pale);
  }
  K.quad(at(left, 0, -3.2), at(left, 0, back), at(left, top, back), at(left, top), shade);
  K.quad(at(right, 0, back), at(right, 0), at(right, top), at(right, top, back), buff);
  K.quad(at(left, top), at(right, top), at(right, top, back), at(left, top, back), K.col('#807f76'));
  foyer(K, w, left, right - left, top, back, 5, [1, 2, 3]);
  for (let i = 0; i < 5; i++) {
    const x = right + (L - right) * i / 5, X = right + (L - right) * (i + 1) / 5;
    K.tri(at(x, 0), at(X, 0), at(x, top), i % 2 ? pale : buff);
    K.tri(at(X, 0), at(X, top), at(x, top), i % 2 ? buff : pale);
  }
  // A pair of short, deep-set windows above the folds on the entrance side.
  face(0, L, top, 7.46, 0, '#d5d2ca');
  for (const [x, X] of [[0, 10.1], [12.6, 15.1], [17.6, L]]) face(x, X, 7.46, 8.36, 0, '#d5d2ca');
  for (const x of [10.1, 15.1]) {
    const X = x + 2.5;
    for (const s of [x, X]) K.quad(at(s, 7.46), at(s, 7.46, -.34), at(s, 8.36, -.34), at(s, 8.36), shade);
    for (const z of [7.46, 8.36]) K.quad(at(x, z), at(X, z), at(X, z, -.34), at(x, z, -.34), shade);
    face(x, X, 7.46, 8.36, -.34, '#31404a', K.glass || K);
  }
  courses(w, 8.36, 26, 0, 14, 7, ['#d8d5ce', '#d4d1c9', '#d7d4cc', '#dad7cf'], '#a9a69d');
  K.sign('Tel Aviv Museum of Art · מוזיאון תל אביב לאמנות', ...at(14.4, 9.37, .067), .78, w.az, '#444641');
}

export function amirWing(K) {
  const ring = [[-748.5, -1171.4], [-687.6, -1155.8], [-717.7, -1083.8], [-734, -1092], [-756, -1148]];
  amirEntrance(K, front(K, ring[0], ring[1]));
  // Quiet folds on the other sides. Corner vertices stay on the surveyed edges.
  const colours = ['#d3d0c8', '#d7d5cd', '#d1cfc7', '#d6d3cb'].map(c => K.col(c));
  for (let e = 1; e < ring.length; e++) {
    const { L, at } = front(K, ring[e], ring[(e + 1) % ring.length]), n = Math.round(L / 6.5);
    const v = (i, j) => {
      const edge = !i || i === n || !j || j === 5;
      const s = i + (!edge && j % 2 ? .3 * Math.sin(e + j) : 0);
      return at(L * s / n, 26 * j / 5, edge ? 0 : .42 * Math.sin(i * 1.7 + j * 2.3 + e));
    };
    for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) {
      const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1);
      const col = colours[(i + j * 3 + e) % 4], other = colours[(i * 3 + j + e + 1) % 4];
      if ((i + j) % 2) { K.tri(a, b, c, col); K.tri(a, c, d, other); }
      else { K.tri(a, b, d, col); K.tri(b, c, d, other); }
    }
  }
  K.prism(ring, 25, 25.05, '#b3ada1');
  // The diamond and transverse roof lanterns, traced on the municipal aerial.
  const diamond = [[-712.75, -1130], [-726.97, -1144.625], [-723.9, -1160.47], [-711.1, -1143.41]];
  const strip = [[-743.55, -1125.49], [-707.8, -1114.7], [-704.9, -1120], [-745.1, -1133.8]];
  for (const [r, h, n] of [[diamond, 25.79, 6], [strip, 25.53, 11]]) {
    K.prism(r, 25.05, h, '#c9c5bb', { top: '#657982' });
    for (let i = 1; i < n; i++) K.bar([...mix(r[0], r[1], i / n), h], [...mix(r[3], r[2], i / n), h], .13, .095, '#bbbcb6');
  }
}

export function mainMuseum(K) {
  const w = front(K, [-651.7, -1135.8], [-618.7, -1121.7]), { at, L } = w;
  // The white concrete box projects over the entrance. Draw just its exposed faces
  // so the panel joints and lower shadow line cannot overlap the underlying survey.
  K.quad(at(0, 4.3, .25), at(L, 4.3, .25), at(L, 4.3, -3), at(0, 4.3, -3), K.col('#b8b4a8'));
  K.quad(at(0, 13, .25), at(L, 13, .25), at(L, 13, -3), at(0, 13, -3), K.col('#b9b5a8'));
  for (const s of [0, L]) K.quad(at(s, 4.3, .25), at(s, 13, .25), at(s, 13, -3), at(s, 4.3, -3), K.col('#e7e1d5'));
  courses(w, 4.3, 13, .25, 8, 6, ['#e9e4d9', '#eae5da', '#e4dfd5', '#e8e3d9'], '#b9b4a9');
  foyer(K, w, 3, L - 4, 4.3, .02, 10, [3, 4, 5]);
  for (const x of [3, L - 1]) w.block(x - .16, x + .16, 0, 4.3, -.65, .25, '#aca495');
  K.sign('Tel Aviv Museum of Art · מוזיאון תל אביב לאמנות', ...at(L * .58, 4.94, .33), .87, w.az, '#4b4c49');
  // Sloping stone balustrade with a continuous metal handrail.
  for (const d of [.6, 1.4]) K.tri(at(-.5, 0, d), at(7, 0, d), at(-.5, 4.6, d), K.col('#dfd8c9'));
  K.quad(at(-.5, 4.6, .6), at(7, 0, .6), at(7, 0, 1.4), at(-.5, 4.6, 1.4), K.col('#f1ece1'));
  K.quad(at(-.5, 0, .6), at(-.5, 4.6, .6), at(-.5, 4.6, 1.4), at(-.5, 0, 1.4), K.col('#cdc9bc'));
  K.bar(at(-.5, 5.32, 1.14), at(7, .72, 1.14), .07, .075, '#737b7b');
  for (let i = 0; i <= 5; i++) {
    const s = -.5 + 1.5 * i, z = 4.6 * (1 - i / 5);
    w.block(s - .027, s + .027, z, z + .74, 1.11, 1.17, '#7e8585');
  }
  K.box(-613.5, -1113.5, 0, 4.6, 4.6, 19, 18, '#a39b8b');
  K.box(-613.5, -1113.5, 19, 5.4, 3, 1.4, 18, '#9a9282');
  K.prism([[-647.6, -1118.8], [-629.6, -1112.4], [-632, -1105.6], [-650, -1112]], 12.8, [13, 17.4, 17.4, 13], '#b0a898');
}
