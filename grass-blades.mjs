// The short lawn and the dry clumps both catch skylight from above. A
// double-sided ribbon otherwise turns black as soon as the viewer passes it.
export function bladeMaterial(Lit, side) {
  const m = new Lit({ vertexColors: true, side });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
  };
  return m;
}

// Four bent outer leaves, six shorter folds and eight fresh shoots. The 46
// triangles still share one draw with all the other clumps in the field.
export function wildBlades(rand) {
  const position = [], normal = [], color = [], index = [];
  for (let i = 0; i < 18; i++) {
    const long = i < 4, shoot = i >= 10;
    const a = i * 2.4 + rand(i) * 1.7, r = .035 + .136 * Math.sqrt(rand(i + 60));
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const dir = a + 1.8 * (rand(i + 120) - .5);
    const dx = Math.cos(dir), dz = Math.sin(dir);
    const reach = (long ? .22 : shoot ? .066 : .155) * (.62 + .80 * rand(i + 180));
    const h = (long ? .485 : shoot ? .147 : .314) * (.72 + .48 * rand(i + 240));
    const w = (shoot ? .008 : .013) * (.76 + .45 * rand(i + 300));
    const tint = .78 + .33 * rand(i + 360), twist = (rand(i + 420) - .5) * 1.72;
    function vertex(t, y, q, light) {
      const b = dir + twist * (t - .37), slope = .19 + t * .14;
      position.push(x + dx * t * reach - Math.sin(b) * q, y * h, z + dz * t * reach + Math.cos(b) * q);
      normal.push(-dx * slope, Math.sqrt(1 - slope * slope), -dz * slope);
      const v = light * tint;
      color.push(v * (.92 + .13 * t), v, v * (.84 + .26 * t));
    }
    let k = position.length / 3;
    function pair(t, y, width, light) {
      vertex(t, y, -width * w, light);
      vertex(t, y,  width * w, light);
      if (t > 0) {
        index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
        k += 2;
      }
    }
    pair(0, 0, 1, .5);
    if (long) {
      pair(.27, .68, .8, .79);
      pair(.68, .96, .48, .99);
    } else if (!shoot) pair(.40, .70, .68, .86);
    const droop = rand(i + 480);
    vertex(1, long ? .89 + .068 * droop : shoot ? 1 : .83 + .16 * droop, 0, 1.12);
    index.push(k, k + 1, k + 2);
  }
  return { position, normal, color, index };
}
