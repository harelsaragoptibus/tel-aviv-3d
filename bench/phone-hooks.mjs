// Insert stage boundaries into the in-memory snapshot only. Refuse stale hooks.
const phases = {
  'app.js': {
    preview: 'await previewReady;',
    survey: 'const D = await loadSurvey(streets);',
    'decode-roads': 'const R = parseRoads(D.roads);',
    terrain: 'const world = new THREE.Group();',
    streets: "setLoad('Laying out streets",
    bridges: 'BR = await createBridges(',
    'street-surfaces': 'const ST = await createStreets(',
    'draw-roads': 'const districts = await districtData;',
    'split-roads': 'await BR.split(strips, tick);',
    buildings: 'Object.assign(D, await wallsReady);',
    plots: 'const ENT = await readEntrances(',
    'building-tiles': 'await workersReady;',
    'tree-assets': 'Object.assign(D, await detailsReady);',
    'tree-models': 'await prepareTrees(tick);',
    trees: "setLoad('Planting trees",
    'tree-plan': 'const plan = decodePlan(',
    'tree-crowns': 'for (const worker of workers.slice(1))',
    'street-objects': "setLoad('Placing street furniture",
    graph: 'const GV = new DataView(D.graph);',
    stops: 'const stopMeshes = [',
    signals: "const sourceSignals=byK(['traffic_signals']);",
    lamps: 'const LAMPS = furnCtx.lamps',
    'lamp-models': 'addLamps(LAMPS,',
    'lamp-light': 'const [result, prepared] = await Promise.all([',
    buses: 'const LIVERY = {',
    'bus-atlas': 'const atlasCanvas =',
    labels: 'const lblCanvas =',
    trains: 'const TRN = createTrains(',
    places: '// ------------------------------------------------------------------ places:',
    'near-detail': 'const near = await createNear(',
    grounds: 'const grounds = await createGrounds(',
    planting: 'const planting = createPlanting(',
    water: 'const waters = createWater(',
    kirya: 'const kirya = await createKirya(',
    'bridge-meshes': 'const bridgeStats = await BR.build(',
    furniture: 'const furniture = await createFurniture(',
    fixes: 'await buildFixes(',
    coast: 'const coast = await buildCoast(',
    shops: 'const shops = createShops(',
    towers: 'const towers = createTowers(',
    civic: 'const civic = await createCivic(',
    kinds: 'const kinds = await createKinds(',
    facades: 'const facades = createFacades(',
    entrances: 'const entrances = createEntrances(',
    drivers: 'const DRV = createDrivers(',
    'street-detail': 'ST.gap(roadGap,',
    'market-night': 'const marketNight = createMarketNight(',
    lighting: 'const lampLight = createLight(',
    simulation: 'createStreetLife({ models,',
    stadium: 'if (BLOOM && BLOOM.build)',
    'bridge-heights': 'await BR.sink(world, tick);',
    roofs: 'S3.streamFaces(stream);',
    visibility: "setLoad('Preparing graphics",
    'warm-walls': 'await stream.warm(wallWorkers, tick);',
    'warm-surfaces': 'await surfaces.warm(tick);',
    'local-detail': 'await localDetail?.update(',
    graphics: 'await warmGPU(',
    'first-frame': 'if (LOWQ) followDisplay(frameLoop);',
    detailed: 'finishPreview();',
  },
  'gpu-warmup.mjs': {
    shaders: 'for (let i = 0; i < programs.length; i += 8)',
    'wait-shaders': 'await Promise.all(pending);',
    uniforms: 'for (const m of programs)',
    'gpu-textures': 'for (const t of textures)',
    'gpu-buffers': 'const seen = new Set();',
    'gpu-shadows': 'const casters = new Map();',
  },
};

export function instrument(name, source) {
  const replace = (anchor, replacement) => {
    if (source.split(anchor).length !== 2) throw Error('Check phone hook in ' + name + ' at ' + anchor);
    source = source.replace(anchor, () => replacement);
  };
  for (const [phase, anchor] of Object.entries(phases[name] || {})) {
    if (phase === 'warm-surfaces') {
      if (source.split(anchor).length !== 3) throw Error('Check both surface passes');
      source = source.replaceAll(anchor, "phoneProbe.start('warm-surfaces'); " + anchor);
    } else if (phase === 'detailed') {
      replace(anchor, anchor + " phoneProbe.start('detailed');");
    } else {
      replace(anchor, "phoneProbe.start('" + phase + "'); " + anchor);
    }
  }
  if (name === 'index.html') {
    replace('<head>', '<head>\n<script src="./phone-probe.js"></script>');
    replace('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js', './build/three.module.js');
    replace('"imports": {', '"imports": {\n"three/addons/controls/MapControls.js":"./examples/jsm/controls/MapControls.js",\n"three/addons/geometries/RoundedBoxGeometry.js":"./examples/jsm/geometries/RoundedBoxGeometry.js",\n"three/addons/utils/BufferGeometryUtils.js":"./examples/jsm/utils/BufferGeometryUtils.js",');
  }
  if (name === 'preview.js') {
    replace('export const renderer =', "if (new URL(location.href).searchParams.get('pace') === '1') await phoneProbe.calibrate();\nexport const renderer =");
    replace('export const camera =', 'phoneProbe.attach(renderer);\nexport const camera =');
    const painted = 'await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));';
    replace(painted, painted + " if (active) phoneProbe.emit('navigable');");
  }
  if (name === 'app.js') {
    replace('spatialStream(camera, sun, scene, { low:LOWQ, progressive:true })', 'spatialStream(camera, sun, scene, { low:LOWQ, progressive:true, diagnostics: true })');
    replace('const frameLoop = (now) => {', 'const frameLoop = (now) => { phoneProbe.frame(camera, controls, now, (frame + 1) % 6);');
    replace('  stream.update();', '  const t0 = performance.now(); stream.update(); const t1 = performance.now();');
    replace('roadPages?.flush(); surfaces.flush();', 'roadPages?.flush(); const t2 = performance.now(); surfaces.flush();');
    replace('stream.prepareNearby();', 'const t3 = performance.now(); stream.prepareNearby(); const t4 = performance.now(); phoneProbe.scene(stream.stats); phoneProbe.beginGPU();');
    replace('else renderCity();', 'else renderCity(); phoneProbe.endGPU(); phoneProbe.timing(t0,t1,t2,t3,t4,performance.now());');
    replace('scene.add(world);', 'scene.add(world); phoneProbe.track(world);');
    replace('const fraction = installed / occupied.length;', 'const fraction = installed / occupied.length; phoneProbe.progress(Math.floor(fraction * 10) * 10);');
    replace('return createLife({ grids,', "phoneProbe.emit('life-start'); return createLife({ grids,");
    replace('life = l;', "life = l; phoneProbe.emit('life-ready');");
    replace("console.warn('street life', e)", "(phoneProbe.emit('life-error'), console.warn('street life', e))");
    replace("console.warn('Graphics warm-up skipped', e)", "(phoneProbe.emit('warm-error'), console.warn('Graphics warm-up skipped', e))");
  }
  if (name === 'geometry-pool.js') {
    replace('worker?.terminate();', 'if (worker) phoneProbe.stats.workers--; worker?.terminate();');
    replace(" { type: 'module' });", " { type: 'module' }); phoneProbe.stats.workers++;");
    replace('let timer;', 'let timer; phoneProbe.stats.busy++; phoneProbe.stats.jobs++;');
    replace('clearTimeout(timer);', 'clearTimeout(timer); phoneProbe.stats.busy--;');
    replace("if (task === 'warm') return;", "phoneProbe.stats.fallback++; if (task === 'warm') return;");
  }
  return source;
}
