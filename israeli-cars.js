// Offline fleet authoring meshes. Coordinates in metres, nose along +X.
import * as T from 'three';

// Nominal length, body width, height and wheelbase in mm, followed by
// street weight, silhouette, grille, preview paint, spokes and roof stations.
export const fleet = {
  corolla: [4630, 1780, 1435, 2700, 15, 'sedan', 'slats', 0xe1e4ea, 8, -1.85, -1.05, 0.385, 1.26],
  picanto: [3595, 1595, 1485, 2400, 12, 'city', 'pinch', 0xd9dde1, 5, -2.18, -1.86, 0.63, 1.52],
  i10: [3670, 1680, 1480, 2425, 6, 'city', 'hex', 0xa62227, 6, -2.16, -1.81, 0.57, 1.48],
  i20: [4040, 1750, 1450, 2580, 5, 'hatch', 'wedge', 0x455366, 8, -2.16, -1.66, 0.49, 1.39],
  mazda3: [4660, 1795, 1440, 2725, 9, 'sedan', 'shield', 0x8d101b, 10, -1.95, -0.94, 0.23, 1.12],
  octavia: [4689, 1829, 1470, 2686, 7, 'sedan', 'vertical', 0x899299, 7, -2.06, -1.16, 0.49, 1.32],
  sportage: [4485, 1855, 1645, 2670, 10, 'utility', 'pinch', 0xd6d9db, 5, -2.11, -1.56, 0.32, 1.14],
  tucson: [4500, 1865, 1650, 2680, 9, 'utility', 'facets', 0x56616e, 5, -2.09, -1.49, 0.37, 1.17],
  yaris: [3940, 1745, 1500, 2560, 6, 'hatch', 'mouth', 0xe6e6e5, 7, -2.13, -1.72, 0.39, 1.33],
  atto3: [4455, 1875, 1615, 2720, 5, 'utility', 'blade', 0x167eba, 5, -2.12, -1.59, 0.34, 1.18],
  geometry: [4432, 1833, 1560, 2700, 5, 'fastback', 'closed', 0xc8cdd1, 5, -2.14, -1.42, 0.33, 1.19],
  niro: [4355, 1805, 1545, 2700, 3, 'estate', 'pinch', 0x36465c, 5, -2.18, -1.93, 0.53, 1.31],
  taxi: [4689, 1829, 1470, 2686, 4, 'sedan', 'vertical', 0xffffff, 7, -2.06, -1.16, 0.49, 1.32],
  berlingo: [4403, 1848, 1840, 2785, 4, 'cargo', 'split', 0xf2f4f6, 6, -2.18, -2.09, 0.67, 1.52],
};

// Body sections in authoring metres, before fitting the maker's envelope.
// Belt heights at the tail, rear axle, middle, front axle and nose.
// Then roof inset, rear/front roof drop, crown, bumper sweep, arch
// flare, wheel rim/rubber ratio and upper grille setback.
const profiles = {
  corolla:  [[.912,.982,.927,.851,.638], .234,.097,.079,.048,.188,.017,.626,.036],
  picanto:  [[.991,1.038,.947,.892,.755], .149,.046,.087,.061,.209,.009,.547,.065],
  i10:      [[.953,1.014,.980,.911,.704], .169,.065,.116,.053,.225,.013,.562,.072],
  i20:      [[1.033,1.099,.988,.895,.686],.199,.098,.082,.041,.186,.021,.633,.052],
  mazda3:   [[.941,1.004,.949,.867,.69],  .263,.138,.092,.064,.254,.029,.706,.067],
  octavia:  [[.974,.986,.943,.866,.726],  .205,.073,.058,.034,.145,.012,.632,.024],
  sportage: [[1.127,1.215,1.063,1.006,.837],.262,.146,.101,.066,.29,.041,.661,.048],
  tucson:   [[1.131,1.234,1.078,1.016,.851],.269,.158,.093,.063,.294,.052,.664,.028],
  yaris:    [[1.026,1.132,.984,.885,.67], .248,.141,.107,.081,.267,.036,.601,.088],
  atto3:    [[1.098,1.196,1.056,.985,.795],.248,.134,.095,.071,.258,.039,.655,.058],
  geometry: [[1.132,1.139,1.036,.895,.695],.256,.189,.104,.071,.245,.018,.667,.082],
  niro:     [[1.061,1.085,1.012,.954,.816],.185,.051,.077,.041,.169,.014,.646,.032],
  berlingo: [[.992,1.006,.987,.927,.82],  .084,.024,.057,.025,.126,.014,.556,.041],
};

// Average over a physical radius, independent of sampling density. Keep
// sharp folds and the opposite side of the arch out of the neighbourhood.
function smoothPanel(g) {
  const {position:p, normal:n}=g.attributes;
  const span=.105, grid=new Map();
  const cell=(x,y,z)=>Math.floor(x/span)*10000+Math.floor(y/span)*100+Math.floor(z/span);
  const keys=[];
  for(let i=0;i<p.count;i++) {
    const key=cell(p.getX(i),p.getY(i),p.getZ(i));
    if(!grid.has(key)) grid.set(key,[]);
    grid.get(key).push(i);
    keys.push(key);
  }
  const unit=new T.Vector3(),sum=new T.Vector3(),other=new T.Vector3();
  const result=n.clone();
  for(let i=0;i<p.count;i++) {
    unit.fromBufferAttribute(n,i);
    sum.copy(unit);
    for(let x=-1;x<=1;x++) for(let y=-1;y<=1;y++) for(let z=-1;z<=1;z++) {
      const ids=grid.get(keys[i]+x*10000+y*100+z);
      if(!ids) continue;
      for(const j of ids) {
        const d=((p.getX(j)-p.getX(i))**2+(p.getY(j)-p.getY(i))**2+(p.getZ(j)-p.getZ(i))**2)/(span*span);
        if(d>=1) continue;
        other.fromBufferAttribute(n,j);
        sum.addScaledVector(other,(1-d)*T.MathUtils.smoothstep(unit.dot(other),.6,.92));
      }
    }
    sum.normalize();
    result.setXYZ(i,sum.x,sum.y,sum.z);
  }
  g.setAttribute('normal',result);
}

export function reviewCar(model, detail = 'review') {
  const preview = detail === 'review',
    far = detail === 'far';
  const segments = preview ? 48 : far ? 16 : 24;
  const [length, bodyWidth, roofHeight, wheelbase, , style, grille, color, spokes, rear, back, front, cowl] = fleet[model];
  const van = style === 'cargo',
    sedan = style === 'sedan',
    suv = !sedan;
  const crossover = style === 'utility';
  const rails = crossover || style === 'estate';
  const ev = grille === 'blade' || grille === 'closed';
  const [heights, inset, aftDrop, foreDrop, crown, sweepDepth, muscle, rim, rake] =
    profiles[model === 'taxi' ? 'octavia' : model];
  const root = new T.Group();
  const [nose, tail, width, height, axle, radius, belt] = suv
    ? [2.225, 2.23, 0.9375, 1.615, 1.36, crossover ? (ev ? .364 : .371) : .352, 1.043]
    : [2.285, 2.345, 0.89, 1.435, 1.35, 0.317, 0.941];
  const material = (color, metalness = 0.35, roughness = 0.27) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide });
  const paint = material(color, 0.45, 0.19);
  const trim = material(0x151a21),
    tire = material(0x292829, 0, 0.85);
  const glass = material(0x172939, 0.64, 0.105),
    chrome = material(0xe1e7ef, 0.84, 0.19);
  const red = material(0xc30016),
    led = material(0xf4ffff),
    seam = material(0x48525b);
  const black = material(0x080a0e, 0.2, 0.29),
    alloy = material(0xc5c7ca, 0.75, 0.245);
  const lens = material(0x6a93b5, 0.83, 0.09);
  const windowGlass = material(0x0b1622, 0.48, 0.1);
  Object.assign(windowGlass, { transparent: true, opacity: 0.855, depthWrite: false, side: T.DoubleSide });
  const coat = new T.MeshPhysicalMaterial({
    color: paint.color,
    metalness: 0.56,
    roughness: 0.205,
    clearcoat: 1,
    clearcoatRoughness: 0.058,
    side: T.DoubleSide,
  });
  const running = new T.MeshStandardMaterial({ color: 0xe1f6ff, emissive: 0xaccfff, emissiveIntensity: 1.7 });
  const cover = new T.MeshPhysicalMaterial({
    color: 0x98b5ce,
    metalness: 0.38,
    roughness: 0.07,
    transparent: true,
    opacity: 0.29,
    depthWrite: false,
    side: T.DoubleSide,
  });

  windowGlass.envMapIntensity = 1.45;
  windowGlass.roughness = 0.055;
  let wheel = 0,
    mirror = false;
  const mesh = (geometry, mat, x = 0, y = 0, z = 0) => {
    const object = new T.Mesh(geometry, mat === paint ? coat : mat);
    object.position.set(x, y, z);
    object.userData.kind = wheel
      ? 3
      : mat === windowGlass
        ? 1
        : mat === running || mat === red || mat.emissive.g > 0.001 || mat.emissive.r > 0.001
          ? 2
          : 0;
    object.userData.paint = mat === paint && model !== 'taxi';
    object.userData.mirror = mirror;
    object.userData.axle = wheel;
    root.add(object);
    return object;
  };
  // Assemble the outer panels into a single indexed surface before
  // computing normals and simplifying. A bumper must not be decimated
  // independently from its fenders, even at phone resolution.
  const shellPoints = [], shellIndices = [], weld = new Map();
  function panel(rows, reverse = false) {
    let previous;
    for (const row of rows) {
      const ids = row.map(point => {
        const key = point.map(v => Math.round(v*1e6)).join('/');
        if (!weld.has(key)) {
          weld.set(key,shellPoints.length/3);
          shellPoints.push(...point);
        }
        return weld.get(key);
      });
      if (previous) for (let i=1; i<ids.length; i++) {
        const a=previous[i-1], b=previous[i], c=ids[i], d=ids[i-1];
        if (reverse) shellIndices.push(a,c,b,a,d,c);
        else shellIndices.push(a,b,c,a,c,d);
      }
      previous=ids;
    }
  }
  function skin(rows, mat) {
    const g = new T.BufferGeometry(),
      n = rows[0].length,
      indices = [];
    for (let j = 1; j < rows.length; j++)
      for (let i = 1; i < n; i++) {
        const a = j * n + i;
        indices.push(a - n - 1, a - n, a, a - n - 1, a, a - 1);
      }
    g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return mesh(g, mat);
  }
  function line(points, r, mat) {
    mesh(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
        preview ? Math.max(12, points.length * 2) : Math.max(2, Math.ceil(points.length * (far ? 0.38 : 0.84))),
        r,
        preview ? 6 : 3,
        false,
      ),
      mat,
    );
  }
  function oval(x, y, z, a, b, c, mat) {
    mesh(new T.SphereGeometry(1, preview ? 24 : far ? 6 : 10, preview ? 12 : far ? 4 : 6), mat, x, y, z).scale.set(a, b, c);
  }
  const range = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const arch = radius + (crossover ? .046 : .038);
  const edge = (x) => width - 0.09 * Math.pow(Math.abs(x) / (x > 0 ? nose : tail), 8);
  // Interpolate the section heights with continuous slopes at the axles.
  const shoulder = (x) => {
    const u = x < -axle ? (x+tail)/(tail-axle) : x > axle ? 3+(x-axle)/(nose-axle) : 2+x/axle;
    const i = Math.max(0, Math.min(3, Math.floor(u))), t = u-i;
    const a = heights[Math.max(0,i-1)], b = heights[i], c = heights[i+1], d = heights[Math.min(4,i+2)];
    return b+(c-b)*t*t*(3-2*t) + .5*t*(1-t)*((c-a)*(1-t)-(d-b)*t);
  };
  // Crown and two longitudinal press lines running into the lamps.
  function bonnet(x, z) {
    const q = Math.abs(z) / (edge(x) - 0.065);
    const ridge = (.019 + muscle*.52) * Math.exp(-(((q - .74) / .125) ** 2));
    return shoulder(x) + crown * (1 - q * q) + Math.sin(Math.PI*Math.max(0,Math.min(1,(x-cowl)/(nose-cowl))))**2 * ridge;
  }
  // Use a common set of transverse sections for both bumpers and
  // flanks. The wheel opening clips the surface without bending the
  // longitudinal press lines toward the top of the tyre.
  function flank(x, bottom) {
    const h=shoulder(x), w=edge(x);
    const d=Math.abs(x)-axle;
    const flare=(crossover ? .45 : 1)*muscle*Math.exp(-((d/.53)**2));
    const noseBlend=T.MathUtils.smoothstep(Math.abs(x)-axle,.34,.84);
    const zAt=y=>{
      const u=(h-y)/(h-.17);
      const waist=.008*u + .008*u*u;
      const bulge=flare*(.52-.32*u);
      return w - (waist-bulge)*(1-noseBlend) - .012*noseBlend;
    };
    const lip=Math.min(.105,(h-Math.max(radius,bottom))*.68);
    const upper=h-lip;
    const base=Math.max(radius,bottom);
    const mid=base+.50*(upper-base);
    return [
      ...(bottom < radius ? [[bottom,zAt(bottom)-.018],[bottom+.042,zAt(bottom+.042)]] : []),
      [base,zAt(base)], [mid,zAt(mid)],
      [mid+.38*(upper-mid),zAt(mid+.38*(upper-mid))],
      [mid+.81*(upper-mid),zAt(mid+.81*(upper-mid))],
      [upper,zAt(upper)],
      [h-lip*.55,zAt(upper)-.004],
      [h-lip*.22,zAt(upper)-.018],
      [h,w-.065],
    ];
  }
  // Separate the lower panels at the vertical wheel opening edges.
  for (const [a, b, cut] of [
    [-tail, -axle - arch],
    [-axle - arch, -axle + arch, true],
    [-axle + arch, axle - arch],
    [axle - arch, axle + arch, true],
    [axle + arch, nose],
  ]) {
    panel(
      range(48, (t) => {
        const x = t===1 ? b : a + (b - a) * t,
          w = edge(x),
          y = cut ? radius + arch*Math.sqrt(Math.max(0,1-(2*t-1)**2)) : .17;
        const profile=flank(x,y);
        const side = s => profile.map(([v,z])=>[x,v,s*z]);
        const top = range(32, (t) => {
          const z = (2 * t - 1) * (w - 0.065);
          return [x, bonnet(x, z), z];
        });
        return [...side(-1).slice(0, -1), ...top, ...side(1).slice(0, -1).reverse()];
      }),

    );
  }
  const cabin = [
    [rear, shoulder(rear) + 0.024, width - 0.136],
    [back, height-aftDrop, width-inset-.019],
    [back*(crossover ? .65 : .77), height-aftDrop*(crossover ? .25 : .34), width-inset-.006],
    [van ? -.71 : sedan ? -.32 : -.21, height, width-inset],
    [front*.65, height-foreDrop*.32, width-inset-.009],
    [front, height-foreDrop, width-inset-.022],
    [cowl, shoulder(cowl) + 0.037, width - 0.132],
  ];
  function ring([x, y, w]) {
    return range(16, (t) => {
      const q = t * 2 - 1;
      return [x + (van && x < 0 ? 0.006 : 0.038) * x * (1 - q * q), y - crown * q ** 4, w * q];
    });
  }
  for (let i = 1; i < cabin.length; i++) {
    const start = ring(cabin[i - 1]),
      end = ring(cabin[i]);
    const glazed = (i === 1 && !van) || i === 6;
    skin(
      range(8, (t) =>
        start.map((a, j) =>
          a.map((u, k) => u + (end[j][k] - u) * t + (k === 1 && glazed ? 0.046 * t * (1 - t) * Math.sin((Math.PI * j) / 16) : 0)),
        ),
      ),
      glazed ? windowGlass : paint,
    );
  }
  // Wiper blades lie on the same curved surface as the windscreen.
  if (!far) {
    const base = ring(cabin[6]), upper = ring(cabin[5]);
    const blade = (j,t) => base[j].map((u,k) =>
      u + t*(upper[j][k]-u) + (k === 1 ? .046*t*(1-t)*Math.sin(Math.PI*j/16)+.008 : k === 0 ? .009 : 0));
    for (const start of [1,8]) {
      line(Array.from({length:8},(_,i)=>blade(start+i,.092-.005*i)),.009,black);
      line([blade(start+4,.08),blade(start+6,.004)],.012,trim);
    }
  }
  // A dark dashboard, two seat rows and a parcel shelf behind the glass.
  if (preview) {
    mesh(new T.BoxGeometry(2.94, 0.15, 1.45), trim, -0.266, belt - 0.085);
    for (const x of [-1.125, -0.12])
      for (const z of [-0.38, 0.38]) {
        oval(x, belt - 0.029, z, 0.115, 0.234, 0.21, black);
        oval(x - 0.016, belt + 0.107, z, 0.099, 0.083, 0.198, black);
        oval(x - 0.035, belt + 0.228, z, 0.062, 0.076, 0.13, black);
      }
    mesh(new T.TorusGeometry(0.167, 0.016, 8, 32), black, 0.626, belt - 0.012, -0.36).rotateY(1.15);
    oval(0.855, belt - 0.024, 0, 0.32, 0.073, 0.72, trim);
  }
  for (const s of [-1, 1]) {
    const rail = cabin.map(([x, y, w]) => [x, y - crown, w * s]);
    const base = (x) => [x, shoulder(x) - 0.013, s * (edge(x) - 0.04)];

    if (s === 1)
      for (const i of [0, 6]) {
        const [x, y, w] = cabin[i];
        skin(
          range(16, (t) => [[x, shoulder(x) - 0.015, (2 * t - 1) * w], ring(cabin[i])[Math.round(t * 16)]]),
          paint,
        );
      }
    const pane = (i, f) => {
      const [x, y, z] = rail[i],
        [, h, w] = base(x);
      return [x, h + (y - h) * f, w + (z - w) * f + s * 0.012];
    };
    // Let the sill climb into the rear shoulder. Keep the B-pillar
    // upright while the roof and quarter light converge behind it.
    const windowRows = cabin.map((_, i) => [
      pane(i, crossover ? [.09,.36,.235,.14,.115,.1,.09][i] : .09),
      pane(i, .895),
    ]);
    // Rear quarter glass tapers ahead of a painted C-pillar.
    const pillar = { picanto:.19, i10:.13, i20:.24, yaris:.255, tucson:.267,
      sportage:.208, atto3:.233, niro:.092, geometry:.16 }[model] || 0;
    const tip = sedan ? rear + (model === 'mazda3' ? .43 : .33) : back + .014;
    if (pillar) {
      // Keep the rear tip behind the top of the first pane.
      const [lo,hi] = windowRows[1];
      lo[0] += pillar*.65;
      hi[0] += pillar;
      lo[1] += pillar*(crossover ? .16 : .34);
      hi[1] += aftDrop*.37;
    }
    windowRows[0] = [
      [tip, shoulder(tip) + 0.052, s * (width - 0.092)],
      [tip, shoulder(tip) + 0.061, s * (width - 0.091)],
    ];
    windowRows[6] = [
      [cowl - 0.147, shoulder(cowl) + 0.018, s * (width - 0.039)],
      [cowl - 0.147, shoulder(cowl) + 0.024, s * (width - 0.042)],
    ];
    skin(
      cabin.map(([x], i) => [base(x), windowRows[i][0]]),
      paint,
    );
    skin(
      cabin.map(([x], i) => [windowRows[i][1], rail[i]]),
      paint,
    );
    skin(
      windowRows
        .slice(van ? 3 : 0)
        .map(([a, b]) => range(8, (t) => a.map((u, i) => u + (b[i] - u) * t + (i === 2 ? s * 0.029 * t * (1 - t) : 0)))),
      windowGlass,
    );
    if (pillar) {
      const post = [rail[1], base(back)];
      skin([[base(rear),rail[0]],post.slice().reverse(),windowRows[1]],paint);
      line([windowRows[1][0],windowRows[1][1]],.014,trim);
    }
    if (van) {
      skin(windowRows.slice(0, 4), paint);
      skin([windowRows[3], windowRows[3].map(([x, y, z]) => [x + 0.216, y, z + s * 0.019])], paint);
      line(
        [
          [-1.96, 1.147, s * 0.842],
          [-1.29, 1.16, s * 0.879],
          [-0.5, 1.14, s * 0.883],
        ],
        0.012,
        seam,
      );
      line(
        [
          [-1.91, 0.84, s * 0.918],
          [-1.17, 0.86, s * 0.935],
          [-0.46, 0.86, s * 0.935],
        ],
        0.014,
        trim,
      );
      skin(
        [
          [
            [-2.17, 0.65, s * 0.799],
            [-2.17, 1.476, s * 0.748],
          ],
          [
            [-2.095, 0.65, s * 0.865],
            [-2.095, 1.476, s * 0.803],
          ],
        ],
        red,
      );
    }
    line(
      windowRows.slice(van ? 3 : 0).map((r) => r[0]),
      0.012,
      chrome,
    );
    line(rail, 0.022, paint);
    if (model === 'atto3') {
      for (let n = 0; n < 8; n++) {
        const u = n * 0.017;
        line(
          [
            [-2.03 + u, 1.18, s * (0.79 + 0.14 * u)],
            [-1.868 + u, 1.471, s * (0.713 + 0.14 * u)],
          ],
          0.006,
          alloy,
        );
      }
    }
    line(
      [
        [-0.962, 0.277, s * (width - 0.008)],
        [0, 0.254, s * (width - 0.008)],
        [0.964, 0.299, s * (width - 0.007)],
      ],
      0.006,
      suv ? alloy : paint,
    );
    line(
      windowRows.slice(van ? 3 : 0).map((r) => r[1]),
      0.011,
      black,
    );
    if (crossover && s === 1) {
      // A short body-colour lip over the rear screen, following its crown.
      skin(ring(cabin[1]).map(([x,y,z])=>[
        [x+.17,y+.052,z],[x-.139,y+.018,z],[x-.161,y-.014,z]
      ]),paint);
    } else if (!crossover && rails)
      line(
        rail.slice(1, 5).map(([x, y, z]) => [x, y + 0.063, z * 0.87]),
        0.022,
        chrome,
      );
    for (const [i, j] of [
      [2, 3],
      [3, 4],
    ]) {
      if (van && i === 2) continue;
      const f = i === 2 ? 0.11 : 0.22;
      const strip = [f, f + (i === 2 ? 0.09 : 0.22)].map((k) =>
        windowRows[i].map((p, m) => p.map((v, l) => v + (windowRows[j][m][l] - v) * k + (l === 2 ? s * 0.009 : 0))),
      );
      skin(strip, trim);
    }
    for (const x of [-1.24, -0.19, 1.01]) {
      const end = x < -1 ? -0.93 : x;
      line(
        [
          [x, shoulder(x) - 0.03, s * (edge(x) - 0.005)],
          [x, 0.78, s * edge(x)],
          [end, 0.41, s * edge(end)],
          [end, 0.22, s * (edge(end) - 0.012)],
        ],
        0.004,
        seam,
      );
      if (x < 0) {
        oval(x + 0.16, shoulder(x) - 0.11, s * (edge(x + 0.16) + 0.007), 0.112, 0.034, 0.016, seam);
        oval(x + 0.16, shoulder(x) - 0.106, s * (edge(x + 0.16) + 0.019), 0.103, 0.018, 0.025, paint);
      }
    }
    skin(
      range(12, (t) => {
        const x = 1.02 * (t * 2 - 1);
        return [
          [x, 0.158, s * (width - 0.045)],
          [x, 0.202, s * (width - 0.007)],
          [x, 0.235, s * (width - 0.012)],
        ];
      }),
      suv ? trim : paint,
    );
    line(
      [
        [-0.99, 0.205, s * (width - 0.018)],
        [0, 0.18, s * width],
        [0.99, 0.205, s * width],
      ],
      suv ? 0.043 : 0.021,
      suv ? trim : paint,
    );
    const mirrorY = shoulder(.79) + .048;
    mirror = true;
    line(
      [
        [0.875, mirrorY, s * (width - 0.04)],
        [0.79, mirrorY + 0.055, s * (width + 0.101)],
      ],
      0.027,
      trim,
    );
    oval(0.79, mirrorY + 0.076, s * (width + 0.081), 0.084, 0.059, 0.117, paint);
    line(
      range(14, (t) => [0.84 + 0.025 * Math.sin(Math.PI * t), mirrorY + 0.064, s * (width + 0.078 + 0.108 * (2 * t - 1))]),
      0.005,
      led,
    );
    oval(0.73, mirrorY + 0.076, s * (width + 0.081), 0.028, 0.047, 0.102, glass);
    mirror = false;
    for (const x of [-axle, axle]) {
      const inner = mesh(new T.CylinderGeometry(arch, 0.98 * arch, 0.16, segments), black, x, radius, s * (edge(x) - 0.204));
      inner.userData.inner = true;
      inner.rotateX(Math.PI / 2);
      inner.scale.x = 0.96;
      inner.scale.z = 0.87;
      const z = s * (edge(x) - 0.035);
      // A continuous flange returns into the wheel well. Its outer
      // edge flattens slightly at the top on the angular crossovers.
      const lip = crossover ? (model==='tucson' ? .079 : .064) : rails ? .053 : .022;
      const moulding = (t,drop=0) => {
        const a=t*Math.PI;
        // Follow the flare through the crown so the painted fender
        // cannot poke through the dark outer band.
        const proud = .029 + .026*Math.cos(a)**2;
        const section = crossover
          ? [[-.011,-.035],[.003,proud],[lip*.81,proud+.002],[lip,.009]]
          : [[-.011,-.035],[.003,.013],[lip*.78,.015],[lip,-.003]];
        return section.map(([r,d])=>{
          const u=x+(arch+r)*Math.cos(a);
          const rise=(arch+r)*Math.sin(a);
          const flat=model==='tucson' ? .56*r*Math.sin(a)**8 : 0;
          return [u,radius+rise-flat-drop,s*(edge(u)+d)];
        });
      };
      skin([moulding(0,radius-.17),...range(far?16:32,t=>moulding(t)),moulding(1,radius-.17)],
        rails ? trim : paint);
      wheel = Math.sign(x);
      // The barrel and back cap are hidden by the tyre.
      const disc = (r, d, offset, mat) =>
        mesh(new T.CircleGeometry(r,segments),mat,x,radius,z+s*(offset+d/2)).rotateY(s<0?Math.PI:0);
      // Rounded tyre shoulder, recessed brake disk and diamond-cut spoke faces.
      const hoop = (r, t, d, m) =>
        mesh(new T.TorusGeometry(r, t, preview ? 12 : 4, preview ? 64 : segments), m, x, radius, z + s * d);
      // Revolve one continuous radial section from bead to tread. The
      // shoulder and sidewall share normals, avoiding a flat black disk.
      const bead = radius*rim;
      const section = far
        ? [[bead,.002],[radius*.90,.011],[radius,-.024],[radius,-.171]]
        : [[bead,.002],[bead+.009,.008],[radius*.846,.014],
          [radius*.955,.003],[radius*.992,-.017],[radius,-.038],
          [radius,-.062],[radius-.005,-.066],[radius,-.07],

          [radius,-.155],[radius*.97,-.181],[bead,-.19]];
      const rubber = new T.LatheGeometry(section.map(([r,d])=>new T.Vector2(r,d*s)),segments);
      mesh(rubber,tire,x,radius,z).rotateX(Math.PI/2);
      disc(bead+.002,.018,-.005,black);
      if (far) {
        // Slim raised lip around the compact rim, one strip per wheel.
        skin(range(segments,t=>[bead-.009,bead].map(r=>
          [x+r*Math.cos(2*Math.PI*t),radius+r*Math.sin(2*Math.PI*t),z+s*.013])),alloy);
      } else {
        skin(range(segments,t=>[bead-.008,bead+.004].map(r=>
          [x+r*Math.cos(2*Math.PI*t),radius+r*Math.sin(2*Math.PI*t),z+s*.013])),alloy);
        disc(bead*.78,.012,.009,seam);
      }
      if (preview) hoop(radius * 0.45, 0.002, 0.017, trim);
      if (!far) {
        disc(.053,.024,.024,trim);
        disc(.027,.008,.036,seam);
      }
      if (preview) hoop(0.034, 0.003, 0.037, chrome);
      if (preview) disc(0.029, 0.006, 0.037, black);
      if (preview) hoop(0.017, 0.002, 0.041, alloy);
      if (preview)
        for (let i = 0; i < 32; i++) {
          const theta = (i * Math.PI) / 16;
          oval(
            x + radius * 0.49 * Math.sin(theta),
            radius + radius * 0.49 * Math.cos(theta),
            z + s * 0.016,
            0.003,
            0.003,
            0.002,
            black,
          );
        }
      for (let k = 0; k < spokes; k++) {
        const a = (k * Math.PI * 2) / spokes;
        oval(x + 0.043 * Math.sin(a), radius + 0.043 * Math.cos(a), z + s * 0.037, 0.007, 0.007, 0.005, chrome);
        const spoke = (r, b, d) => [x + r * Math.sin(a + b), radius + r * Math.cos(a + b), z + s * d];
        for (const sign of [-1, 1]) {
          // Fork the machined face around a dark central web.
          if (crossover) {
            const fork = ev ? .34 : model==='tucson' ? .287 : .234;
            const blade = (b,d) => [
              [spoke(.045,sign*.11-b,d),spoke(.045,sign*.11+b,d)],
              [spoke(bead*.58,sign*.099-b,d+.009),spoke(bead*.58,sign*.099+b,d+.009)],
              [spoke(bead*.99,sign*fork-b*.64,d-.009),spoke(bead*.99,sign*fork+b*.64,d-.009)]
            ];
            if (!far) skin(blade(.176,.023),trim);
            skin(blade(.082,.032),chrome);
            continue;
          }
          const blade = (b, d) => [
            [spoke(0.051, -b, d), spoke(0.051, b, d)],
            [spoke(bead * .63, sign * 0.126 - b, d + 0.009), spoke(bead * .63, sign * 0.126 + b, d + 0.009)],
            [
              spoke(bead * .99, sign * (ev ? 0.32 : 1.21 / spokes) - b, d - 0.005),
              spoke(bead * .99, sign * (ev ? 0.32 : 1.21 / spokes) + b, d - 0.005),
            ],
          ];
          if (!far) skin(blade(ev ? 0.202 : 0.139, 0.024), trim);
          skin(blade(ev ? 0.119 : 0.087, 0.029), alloy);
        }
        if (ev)
          skin(
            [
              [spoke(0.074, -0.06, 0.032), spoke(0.074, 0.06, 0.032)],
              [spoke(bead*.97, -0.137, 0.024), spoke(bead*.97, 0.137, 0.024)],
            ],
            black,
          );
      }
      wheel = 0;
    }
  }
  for (const s of [-1, 1]) {
    const x = s > 0 ? nose : -tail,
      w = edge(x),
      h = shoulder(x);
    const profile=flank(x,.17);
    const face = (z, y, d = 0) => {
      const t = Math.min(1, Math.max(0,(h-y)/.09));
      return [x + s*(.035*(1-(z/(w-.012))**2)*t+d), y, z];
    };
    panel(range(32,t=>{
      const k=2*t-1;
      return profile.map(([y,r],i)=>{
        const z=k*r;
        if (i===profile.length-1) return [x,bonnet(x,z),z];
        // A bumper row terminates at the exact side vertex.
        return [x+s*.035*(1-k*k)*Math.min(1,(h-y)/.09),y,z];
      });
    }),s<0);
    function band(a, b, y1, y2, mat, d = 0.009) {
      skin(
        range(24, (t) => range(Math.ceil(Math.abs(y2 - y1) / 0.015), (u) => face(a + (b - a) * t, y1 + u * (y2 - y1), d))),
        mat,
      );
    }
    if (s > 0) {
      // Negative kinds are opaque optical materials. Keep them distinct
      // from rotating wheels (+3) and the running lights (+2).
      const intake = rows => {
        const grilleMesh = skin(rows,trim);
        grilleMesh.userData.kind = grille === 'vertical' ? -3 :
          grille === 'shield' || grille === 'mouth' || grille === 'hex' ? -4 :
          grille === 'pinch' || grille === 'facets' ? -5 : -2;
      };
      const deep = grille === 'shield' || grille === 'vertical' || grille === 'facets';
      const top = crossover ? (ev ? .396 : .46) : ev ? .342 : deep ? .59 : grille === 'mouth' ? .604 :
        grille === 'pinch' ? .412 : suv ? .468 : .512;
      const half = (y) => {
        const f = (y - 0.21) / (top - 0.21);
        if (crossover) return .568-.132*f+.025*Math.sin(f*Math.PI);
        if (grille === 'shield') return 0.31 + 0.27 * Math.sqrt(f);
        if (grille === 'facets') return 0.46 + 0.25 * f;
        if (grille === 'mouth') return .583-.29*f*f;
        if (grille === 'pinch') return .557-.092*f;
        if (grille === 'hex') return 0.49 + 0.11 * Math.sin(f * Math.PI);
        return (suv ? 0.57 : 0.665) - (suv ? 0.19 : 0.264) * f;
      };
      intake(
        range(36, (t) =>
          range(14, (u) => {
            const y = 0.21 + u * (top - 0.21);
            return face((2 * t - 1) * half(y), y, 0.014);
          }),
        ),
      );
      if (grille === 'vertical' || grille === 'shield') {
        const high = grille === 'vertical' ? 0.69 : 0.65;
        intake(
          range(30, (t) => [face((t * 2 - 1) * 0.37, 0.427, 0.021), face((t * 2 - 1) * 0.5, high, 0.021)]),
        );
        if (preview && grille==='vertical') {
          for(let i=-10;i<=10;i++)
            line([face(i*.036,.437,.028),face(i*.047,high,.028)],.006,alloy);
        } else if (preview) {
          for(let j=0;j<5;j++){
            const y=.462+j*.037, half=.356+j*.027;
            line(range(32,t=>face((t*2-1)*half,y+.009*Math.cos(32*Math.PI*t),.031)),.005,seam);
          }
        }
        line(
          [
            face(-0.5, high, 0.029),
            face(-0.365, 0.445, 0.029),
            face(0, 0.396, 0.029),
            face(0.365, 0.445, 0.029),
            face(0.5, high, 0.029),
          ],
          0.011,
          chrome,
        );
      }
      if (grille === 'pinch' || grille === 'facets' || grille === 'split') {
        const jaw = crossover ? (model==='tucson' ? .552 : .435) : model === 'picanto' ? .428 : model === 'niro' ? .553 : grille === 'pinch' ? .51 : .59;
        intake(
          range(30, (t) => {
            const z = (2 * t - 1) * jaw;
            const inset = grille === 'pinch' ? 0.054 * Math.exp(-18 * z * z) : 0;
            return [face(z * 0.88, 0.504 + inset, 0.021), face(z, h - 0.069 - inset, 0.026)];
          }),
        );
        line(
          range(24, (t) => face((2 * t - 1) * jaw * 0.88, 0.505 + 0.049 * Math.exp(-18 * (t - 0.5) ** 2), 0.03)),
          0.012,
          alloy,
        );
      }
      if (grille === 'pinch' && preview) {
        for (let i=-7;i<=7;i++) {
          const z=i*.052;
          const y=.523+.052*Math.exp(-18*z*z);
          line([face(z-.015,y,.036),face(z+.014,(y+h-.07)*.5,.036),face(z-.015,h-.083,.036)],.0045,seam);
        }
      }
      // The cellular material supplies the facets. Raised tiles pierced the plate.
      if (preview)
        for (let y = 0.232; y < top; y += preview ? 0.032 : 0.058) {
          const a = half(y);
          band(-a, a, y, y + 0.006, seam, 0.019);
          band(-a, a, y - 0.012, y, trim, 0.017);
        }
      // Carry the top intake into the inner ends of the lamps, leaving
      // a continuous painted bumper between the two air openings.
      const rim = t => {
        const z = (2*t-1)*.411;
        const arc = 1-(z/.411)**2;
        const top = h-.039-.034*arc;
        const low = top - (ev ? .025 : .045+.046*arc);
        return [face(z,low,.019),face(z,top,.019)];
      };
      if (crossover && !ev) {
        // A curved upper surround ties both light guides into the grille.
        const edgePoint=(t,v)=>{
          const z=(2*t-1)*.412;
          const y=h-.128+.061*(z/.412)**2;
          return face(z,y+v*.019,.036);
        };
        skin(range(24,t=>[edgePoint(t,0),edgePoint(t,1)]),trim);
        line(range(24,t=>edgePoint(t,1)),.0055,alloy);
      } else if (!deep && grille !== 'pinch') {
        skin(range(30,rim),ev ? seam : trim);
        line(range(30,t=>rim(t)[0]),.005,alloy);
      }
      // Shallow chin spoiler follows the bumper radius and rises at
      // both ends. Avoid a flat silver bar across the lower fascia.
      const chin=(t,v)=>{
        const z=(2*t-1)*.784;
        const rise=(z/.784)**6;
        return face(z,.162+.041*rise+v*(.048+.059*rise),.016+.040*Math.sin(v*Math.PI*.83));
      };
      skin(range(32,t=>[chin(t,0),chin(t,.52),chin(t,1)]),trim);
      if (rails) skin(range(24,t=>[chin(.19+t*.62,.21),chin(.19+t*.62,.47)]),alloy);
      if (!far) line(range(32,t=>chin(t,1)),.004,seam);
      if (ev || rails) {
        band(-0.335, 0.335, 0.347, 0.489, trim, 0.018);
      }
      for (const k of [-1, 1]) {
        const q = (z, y, d = 0.022) => face(k * z, y, d);
        for (const z of [0.354, 0.767]) oval(...q(z, 0.473, 0.009), 0.006, 0.009, 0.009, seam);
        const vent = crossover
          ? [[.521,.328,.369],[.648,.29,.59],[.748,.314,.54]]
          : ev || rails
            ? [
                [0.456, 0.364, 0.427],
                [0.673, 0.325, 0.523],
                [0.732, 0.318, 0.497],
              ]
            : [
                [0.61, 0.268, 0.318],
                [0.688, 0.249, 0.488],
                [0.739, 0.26, 0.505],
              ];
        skin(
          range(32, (t) => {
            const j = t < 0.5 ? 0 : 1;
            const [z, lo, hi] = vent[j].map((v, i) => v + (vent[j + 1][i] - v) * (2 * t - j));
            return range(14, (u) => q(z, lo + u * (hi - lo), 0.016));
          }),
          black,
        );
        if (crossover) {
          const surround = [[.521,.328],[.648,.29],[.748,.314],[.748,.54],[.648,.59]];
          line(surround.map(([z,y])=>q(z,y,.024)),.012,trim);
          if (!far) {
            line([q(.578,.341),q(.673,.329),q(.721,.346)],.009,alloy);
            for (const y of [.386,.455]) {
              oval(...q(.672,y,.031),.016,.026,.044,chrome);
              oval(...q(.672,y,.043),.009,.02,.038,glass);
            }
          }
        } else if (ev || rails) {
          for (let j = 0; j < 4; j++)
            line([q(0.46 + j * 0.063, 0.39 + j * 0.029, 0.027), q(0.705, 0.358 + j * 0.044, 0.027)], 0.008, seam);
          line([q(.456,.364),q(.67,.325),q(.73,.32)],.007,seam);
        } else {
          if (model === 'corolla') line([q(0.397, 0.512), q(0.532, 0.37), q(0.67, 0.212)], 0.01, chrome);
          line([q(.61,.268),q(.68,.25),q(.739,.26),q(.739,.498)], .007, seam);
          oval(...q(0.692, 0.305, 0.016), 0.012, 0.034, 0.034, chrome);
          oval(...q(0.692, 0.305, 0.023), 0.01, 0.026, 0.026, lens);
        }
        // Tapered optical housing, individual projector lenses and DRL.
        const lamp = (z, d, u = 0.018) => {
          const t = Math.min(1,(z - .311)/(w-.311));
          const drop = model === 'picanto' ? .129*(1-t) : model === 'niro' ? .046*(1-t)
            : grille === 'pinch' ? .096*(1-t) : grille === 'wedge' ? 0.055 * t : grille === 'hex' ? 0.052 : 0;
          return q(z, h - d * (grille === 'shield' || grille === 'closed' ? 0.68 : 1) - drop, u);
        };
        if (van)
          for (let j = 0; j < 3; j++)
            line([q(.505+.017*j,.53+.045*j,.033), q(.647+.017*j,.544+.045*j,.035)], .009, running);

        if (!crossover && grille === 'pinch') {
          for (const z of [.615,.679]) for (const y of [.382,.442]) {
            oval(...q(z,y,.026),.014,.028,.028,seam);
            oval(...q(z,y,.034),.014,.02,.019,glass);
          }
        }
        const housing = (t, v, depth) => {
          const start = crossover ? (ev ? .349 : .285) : .311;
          const z = start + t * (w - start);
          if (crossover) {
            const brow = .111*(1-t)+.018-.023*Math.sin(t*Math.PI);
            const thickness = .022+(ev ? .053 : .082)*Math.sin(t*Math.PI)+.021*t;
            return q(z,h-brow-v*thickness,depth);
          }
          const lensDepth = style === 'city' ? .126 : ev ? .033 : model === 'yaris' ? .105 : sedan ? .059 : .077;
          const bottom = .090 + lensDepth*Math.sin(t*Math.PI) + .015*t;
          const top = .055 - .038*t + .016*Math.sin(t*Math.PI);
          return lamp(z, top + v * (bottom - top), depth);
        };
        // Sweep the same lens cross-section around the corner. The
        // diffuser and housing share their exact tip heights on both faces.
        const turn = (t,v,depth) => {
          const [start,y] = housing(1,v,depth);
          const reach = crossover ? .295 : ev ? .16 : sedan ? .24 : .19;
          const u = nose-reach*t;
          const tip = shoulder(nose-reach)-.044;
          return [u+(start-nose)*(1-t)**3,y+(tip-y)*t,
            k*(edge(u)+t*(depth-.012))];
        };
        const strip = (v,d) => [
          ...range(32,t=>housing(t,v,d)),
          ...range(8,t=>turn(t,v,d)).slice(1),
        ];
        if (!preview) {
          // A continuous convex lens, including the swept tip. Supply
          // local coordinates to shade the recessed optics in one pass.
          const steps=far ? 12 : 24, rows=far ? 3 : crossover ? 5 : 6, bend=far ? 3 : 6;
          const coords=[];
          const lensRows=range(steps+bend,f=>{
            const t=f*(steps+bend)/steps;
            return range(rows,v=>{
              coords.push(f,v);
              const depth=.024+.013*Math.sin(Math.PI*v)*Math.min(1,Math.max(0,(1.25-t)*4));
              return t<=1 ? housing(t,v,depth) : turn((t-1)*4,v,depth);
            });
          });
          const lampMesh=skin(lensRows,lens);
          lampMesh.userData.kind=-1;
          lampMesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
          line(strip(.945,.032),.0045,seam);
          line(strip(.105,.033),.007,running);
        } else {
          skin([
            ...range(32,t=>range(5,v=>housing(t,v,.014))),
            ...range(8,t=>range(5,v=>turn(t,v,.014))).slice(1),
          ],trim);
          skin(range(6,t=>[turn(t*.76,.24,.019),turn(t*.76,.65,.019)]),seam);
          skin(
            range(32, (t) => range(8, (v) => housing(t, v, 0.042 + 0.006 * Math.sin(v * Math.PI)))),
            cover,
          );
          line(
            strip(.02,.026),
            0.004,
            chrome,
          );
          line(
            strip(.93,.027),
            0.007,
            running,
          );
          if (!far) {
            // Stepped reflector bowls and a continuous diffuser recessed
            // behind the projector lenses, visible in opaque map batches.
            const facets = [.035,.22,.365,.52,.68,.81,.96];
            for (let i=1; i<facets.length; i++) {
              skin(range(4, t => {
                const a=facets[i-1], b=facets[i];
                const u=a + (b-a)*t;
                const inset=.018 + .006*Math.sin(Math.PI*t);
                return [housing(u,.27,inset),housing(u,.69,inset+.002)];
              }), i%2 ? seam : lens);
            }
            skin(range(24,t => [
              housing(t,.065,.039), housing(t,.21,.04)
            ]), running);
            skin(range(20,t => [
              housing(t,.76,.035), housing(t,.86,.039)
            ]), alloy);
            skin(range(6,t => [
              housing(.83+.15*t,.26,.039), housing(.85+.13*t,.57,.037)
            ]), material(0xe79538));
          }
          for (const z of suv ? [0.51, 0.59, 0.67] : [0.522, 0.632]) {
            const r = suv ? 0.026 : 0.034;

            line(
              range(32, (t) => lamp(z + r * Math.cos(t * 2 * Math.PI), 0.09 + r * Math.sin(t * 2 * Math.PI), 0.031)),
              0.0035,
              alloy,
            );
            oval(...lamp(z, 0.09, 0.023), 0.01, r * 0.89, r * 0.96, lens);
            oval(...lamp(z, 0.082, 0.033), 0.003, 0.004, 0.014, led);
          }
          for (let j = 0; j < 6; j++) {
            const z = 0.698 + 0.013 * j;
            line([lamp(z, 0.038, 0.034), lamp(z + 0.008, 0.1, 0.035)], 0.003, alloy);
          }
          line(
            range(20, (t) => housing(t, 0.2, 0.034)),
            0.003,
            alloy,
          );
          if (suv)
            for (let j = 0; j < 3; j++)
              line([lamp(0.357 + j * 0.032, 0.064, 0.038), lamp(0.372 + j * 0.032, 0.101, 0.038)], 0.005, running);
        }
        line(
          range(12, (t) => {
            const u = nose - t * 0.99,
              z = 0.473 + 0.14 * t;
            return [u, bonnet(u, z) + 0.001, k * z];
          }),
          0.003,
          seam,
        );
      }
    } else {
      const ruby = material(0x940612, 0.48, 0.14);
      const tailGlow = new T.MeshStandardMaterial({ color: 0xf12618, emissive: 0x910603, side: T.DoubleSide });
      for (const side of [-1, 1]) {
        const tailPoint = (z, y, d = 0.028) => face(side * z, y, d);
        if (style === 'city' || model === 'niro') {
          const rise = model === 'picanto' ? .24 : model === 'niro' ? .34 : .116;
          skin(range(10,t=>{
            const u=rear+(back-rear)*t;
            const v=h-.09+t*rise;
            const z=side*(width-.07-.106*t);
            return [[u-.092,v,z],[u+.053-.103*t,v,z+side*.046]];
          }),ruby);
        }
        const flank = suv ? 0.69 : 0.615;
        line(
          [
            tailPoint(0.57, h - 0.146),
            tailPoint(flank, h - 0.214),
            tailPoint(flank, 0.57),
            tailPoint(0.51, 0.509),
            tailPoint(0.003, 0.509),
          ],
          0.003,
          trim,
        );
        skin(
          range(18, (t) => {
            const z = 0.311 + t * (w - 0.311);
            return [tailPoint(z, h - 0.168 - 0.038 * Math.sin(Math.PI * t)), tailPoint(z, h - 0.081 + t * 0.044)];
          }),
          ruby,
        );
        line(
          range(24, (t) => tailPoint(0.33 + t * (w - 0.35), h - 0.14 - 0.035 * Math.sin(Math.PI * t) + 0.05 * t, 0.045)),
          0.012,
          tailGlow,
        );
        for (let j = 0; j < 6; j++) {
          const z = 0.51 + j * 0.029;
          line([tailPoint(z, h - 0.08, 0.041), tailPoint(z + 0.017, h - 0.121, 0.041)], 0.006, tailGlow);
        }
        skin(
          range(20, (t) => {
            const z = 0.48 + 0.29 * t;
            return [tailPoint(z, 0.201), tailPoint(z, 0.266 + 0.112 * t * t)];
          }),
          black,
        );
        for (const z of [0.43, 0.71]) oval(...tailPoint(z, 0.418, 0.014), 0.006, 0.013, 0.013, seam);
      }
      if (ev || model === 'tucson') {
        line(
          range(32, (t) => face(0.74 * t - 0.37, h - 0.138, 0.042)),
          0.009,
          tailGlow,
        );
        band(-0.51, 0.51, h - 0.158, h - 0.121, red, 0.026);
        band(-0.58, 0.58, 0.206, 0.265, chrome, 0.03);
        band(-0.68, 0.68, 0.28, 0.476, black, 0.019);
        band(-0.34, 0.34, 0.302, 0.454, seam, 0.022);
        line(
          range(32, (t) => face((t - 0.5) * 1.24, 0.264 + 0.09 * (2 * t - 1) ** 4, 0.034)),
          0.014,
          alloy,
        );
        line(
          [
            [-2.21, 1.126, 0.08],
            [-2.217, 1.115, -0.206],
            [-2.134, 1.124, -0.49],
          ],
          0.014,
          trim,
        );
        mesh(new T.BoxGeometry(0.145, 0.044, 1.46), paint, back - 0.033, height - aftDrop + .002, 0);
      }
      band(-w * 0.94, w * 0.94, 0.19, 0.287, trim);
      if (!suv) band(-0.55, 0.55, h - 0.175, h - 0.147, chrome);
    }
    for (const k of [-1, 1]) {
      if (s > 0) continue; // Front lamp already wraps round the fender.
      const wrap = (t, v) => {
        const a = t * (style === 'city' ? .22 : model === 'i20' ? .48 : .36),
          u = x - s * a;
        const spread = (1 - t) ** 0.72;
        const d = .064 + (.03 + v*.119 - .064)*spread;
        return [u - .017 * spread ** 5, shoulder(u) - d, k * (edge(u) - .009 + .008*t)];
      };
      skin(
        range(30, (t) => [wrap(t, 0), wrap(t, 1)]),
        red,
      );
      line(
        range(24, (t) => wrap(t * 0.87, 0.8)),
        0.006,
        red,
      );
      if (s < 0) band(k * 0.62, k * 0.735, 0.313, 0.347, red, 0.022);
    }
    if (s < 0) {
      if (!suv) band(-0.284, 0.284, 0.56, 0.712, trim, 0.023);
      line(
        range(24, (t) => face(1.28 * t - 0.64, h - 0.221 + 0.04 * (2 * t - 1) ** 4, 0.018)),
        0.004,
        seam,
      );
      band(-0.232, 0.232, h - 0.211, h - 0.193, trim, 0.018);
    }
    const y = s > 0 ? 0.426 : ev || model === 'tucson' ? 0.376 : h - 0.342;
    band(-0.269, 0.269, y - 0.065, y + 0.065, trim, 0.03);
    band(-0.26, 0.26, y - 0.056, y + 0.056, material(0xffbc00), 0.034);
    // Deliberately invalid display number with an IL strip.
    band(s * 0.258, s * 0.225, y - 0.055, y + 0.055, material(0x124aaf), 0.038);
    band(s * 0.254, s * 0.23, y + 0.012, y + 0.029, led, 0.04);
    for (let i = -3; i <= 3; i++) {
      const z = -s * 0.013 + i * 0.059 + Math.trunc(i / 2) * 0.022;
      line(
        range(16, (t) => face(z + 0.018 * Math.sin(t * 2 * Math.PI), y + 0.035 * Math.cos(t * 2 * Math.PI), 0.039)),
        0.005,
        trim,
      );
    }
    for (const k of [-1, 1]) band(-s * 0.013 + k * 0.081, -s * 0.013 + k * 0.099, y - 0.005, y + 0.005, trim, 0.039);
  }
  if (model === 'taxi') {
    mesh(new T.BoxGeometry(0.24, 0.036, 0.64), trim, -0.18, 1.446);
    mesh(new T.BoxGeometry(0.208, 0.14, 0.556), material(0xf7bf21), -0.18, 1.525);
    const letters = ['111010010010010', '010101111101101', '101101010101101', '111010010010111'];
    for (const side of [-1, 1])
      letters.forEach((glyph, j) =>
        [...glyph].forEach((bit, i) => {
          if (bit === '1')
            mesh(
              new T.BoxGeometry(0.006, 0.018, 0.023),
              black,
              -0.18 + side * 0.105,
              1.564 - 0.019 * Math.floor(i / 3),
              side * (0.18 - j * 0.12 - (i % 3) * 0.026),
            );
        }),
      );
  }
  const outerSkin = new T.BufferGeometry();
  outerSkin.setAttribute('position',new T.Float32BufferAttribute(shellPoints,3));
  outerSkin.setIndex(shellIndices);
  mesh(outerSkin,paint).userData.shell = true;
  // Roll the corners into the fenders, keeping the nose and detailing together.
  for (const part of root.children) {
    if (part.userData.axle || part.userData.inner) continue;
    part.updateMatrix();
    part.geometry.applyMatrix4(part.matrix);
    part.position.set(0, 0, 0);
    part.rotation.set(0, 0, 0);
    part.scale.setScalar(1);
    const p = part.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i);
      const z = p.getZ(i);
      const end = x > 0 ? nose : tail;
      const t = Math.min(1, Math.max(0, (Math.abs(x) - end + 0.55) / 0.55));
      const f = t * t * (3 - 2 * t),
        q = Math.abs(z) / edge(x > 0 ? nose : -tail);
      const sweep = (.091+.39*sweepDepth) * (.43*q*q+.57*q**6);
      // Return the valance under the bumper. Scoop the corners at the
      // side intakes and carry the leading ridge around to the arch.
      const lip = crossover
        ? .025 - .086*(1-T.MathUtils.smoothstep(y,.14,.405)) - .045*T.MathUtils.smoothstep(y,.57,.91)
        : .016 - .125*(1-T.MathUtils.smoothstep(y,.15,.35))
        - .035*Math.exp(-(((y-.417)/.152)**2 + ((q-.81)/.175)**2))
        + .032*Math.exp(-(((y-.545)/.115)**2))*q*q;
      const recess = (a, b) => Math.exp(-(((y - a) / b) ** 2));
      const trunk = .009*recess(.47,.14) + .008*recess(.94,.11);
      p.setX(i, p.getX(i) + Math.sign(x) * f * ((x < 0 ? trunk : lip - rake * Math.max(0,y-.43)) - sweep));
      p.setZ(i, z * (1 - .083*t*t*q**4));
    }
    part.geometry.computeVertexNormals();
  }
  // Keep tyres circular. Fit the body between axle centres and give
  // each end its own overhang, excluding mirrors and the taxi light.
  const wb = wheelbase / 2000,
    end = length / 2000;
  const wheelScale = Math.min(wb / axle, bodyWidth / (2000 * width));

  const shell = (part) => part.material === coat || part.material === windowGlass;
  const bounds = new T.Box3();
  for (const part of root.children) {
    part.updateMatrix();
    part.geometry.applyMatrix4(part.matrix);
    part.position.set(0, 0, 0);
    part.rotation.set(0, 0, 0);
    part.scale.setScalar(1);
    if (shell(part)) {
      part.geometry.computeBoundingBox();
      bounds.union(part.geometry.boundingBox);
    }
  }
  const maxX = Math.abs(bounds.max.x) + 0.069,
    minX = Math.abs(bounds.min.x) + 0.061;
  for (const part of root.children) {
    const p = part.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        d = Math.abs(x);
      const start = axle + arch;
      const outer = x > 0 ? maxX : minX;
      const mapped =
        d <= axle - arch
          ? (d * (wb - arch * wheelScale)) / (axle - arch)
          : d < start
            ? wb + (d - axle) * wheelScale
            : wb + arch * wheelScale + ((d - start) * (end - wb - arch * wheelScale)) / (outer - start);
      // Move the trim, door seams and paint together. Tuck the rocker
      // inward and raise the shoulder above each wheel opening.
      let side = z;
      if (!part.userData.axle && !part.userData.inner) {
        const waist = T.MathUtils.smoothstep(Math.abs(z),width-.29,width-.054);
        const beltY = shoulder(x);
        const depth = beltY-y;
        const archRise = Math.exp(-(((d-axle)/.43)**2));
        const hollow = Math.exp(-(((depth-.39-.064*x)/.177)**2));
        const crease = Math.exp(-(((depth-.121)/.076)**2));
        const sill = 1-T.MathUtils.smoothstep(y,.19,.426);
        const taper = 1-T.MathUtils.smoothstep(d,axle+.31,axle+.72);
        const press = (.008+muscle*.18)*crease - (.027+muscle*.29)*hollow - .039*sill;
        side += Math.sign(z)*waist*taper*(press*(1-archRise)+archRise*(.011+.028*(1-T.MathUtils.smoothstep(y,.68,.855))))
          * T.MathUtils.smoothstep(depth,-.08,.075);
      }
      const lift = crossover ? .053*(1-T.MathUtils.smoothstep(y,.21,.72)) : 0;
      const bodyY = lift + y * wheelScale + Math.max(0, (y - 0.59) / (height - 0.59)) * (roofHeight / 1000 - height * wheelScale);
      p.setXYZ(i, Math.sign(x) * mapped, part.userData.axle ? y * wheelScale : bodyY, (side * bodyWidth) / (2000 * width));
    }
    part.geometry.computeVertexNormals();
    part.geometry.computeBoundingBox();
    part.geometry.computeBoundingSphere();
  }
  // Match the registered envelope, retaining the exact axle centres.
  const envelope = new T.Box3();
  let widest = 0;
  for (const part of root.children) {
    if (part.geometry.boundingBox.min.y > 1.43 && model === 'taxi') continue;
    envelope.union(part.geometry.boundingBox);
    if (!part.userData.mirror) widest = Math.max(widest, part.geometry.boundingBox.max.z);
  }
  for (const part of root.children) {
    const g = part.geometry,
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i);
      p.setZ(i, (p.getZ(i) * bodyWidth) / (2000 * widest));
      const extent = x > 0 ? envelope.max.x : -envelope.min.x;
      if (Math.abs(x) > wb + 0.37)
        p.setX(i, x + (Math.sign(x) * (end - extent) * (Math.abs(x) - wb - 0.37)) / (extent - wb - 0.37));
      if (y > 1) p.setY(i, 1 + ((y - 1) * (roofHeight / 1000 - 1)) / (envelope.max.y - 1));
    }
    g.computeVertexNormals();
    if (part.userData.shell) smoothPanel(g);
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
  return root;
}
