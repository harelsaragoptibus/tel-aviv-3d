import { articulatedDoors } from './bus-sizes.js?v=1';
import { followHinge, fleetStyle, panel, coachModel, reflections, rolling, busPose, trailerGeometry, bellowsGeometry, positionRib } from './bus-models.js?v=4';
import { trimRoadMarks } from './street-paint.mjs?v=1';
import { followDisplay } from './frame-pacing.mjs?v=1';
import { finishBounds } from './geometry-steps.mjs?v=2';
import { uploadInstances, uploadPrefix, uploadSpan } from './dynamic-buffers.mjs?v=1';
import { simulationAssets } from './simulation-assets.mjs?v=2';
import { roofPages } from './roof-pages.mjs?v=4';
import { neighborhood, fetchLayer } from './neighborhood.mjs?v=1';
import { surveys, loadPacked } from './packed-assets.mjs?v=1';
import { clippedRoads, registerRoads, roadLayers } from './road-surfaces.mjs?v=7';
import { loadDistricts } from './road-districts.mjs?v=1';
import { spatialStream } from './spatial-stream.mjs?v=6';
import { Strip } from './packed-columns.mjs?v=2';
import { streetGrids, routeCell } from './street-grids.mjs?v=1';
import { loadPlan, decodePlan, surveyId, offsetTree } from './tree-plan.mjs?v=1';
import { roadClearance } from './clearance.mjs?v=1';
import { warmGPU } from './gpu-warmup.mjs?v=3';
import { skipEmptyBatches } from './instance-updates.mjs?v=1';
import { closeVisibility } from './close-visibility.mjs?v=4';
import { surfacePages } from './surface-pages.mjs?v=4';
import * as THREE from 'three';
import { buildTileSteps, signedArea, packFootprints } from './geometry.mjs?v=2';
import { geometryPool } from './geometry-pool.js?v=5';
import { renderer, camera, controls, LOWQ, PR_MAX, previewReady, finishPreview, groundU, tick, initialLanguage, PLACE_HE } from './preview.js?v=6';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createNear } from './near.js?v=16';
import { KIND, CANOPY, CROWN_R, SPECIES_LABEL, farShapes, createPlanting } from './trees.js?v=6';
import { LAYER, matU, MAT_GLSL, loadMaterials, createPost } from './look.js?v=4';
import { createFacades, wallColour } from './facades.js?v=17';
import { createStreetLife, loadStreetModels } from './streetlife.js?v=25';
import { createLife, loadLifeModels } from './life.js?v=24';
import { litByLamps, createLight } from './light.js?v=5';
import { createMarketNight } from './markets_night.js?v=1';
import { lampHalo, POOL, litBus, busU, openAt } from './night.js?v=6';
import { createShops } from './shops.js?v=6';
import { nCells, FRONT_GLSL, FRONT_MAIN, planArcades, arcadePiers, planFronts, planGates, createGates } from './fronts.js?v=6';
import { applyFixes, buildFixes } from './fixes.js?v=4';
import { createWater } from './water.js?v=3';
import { shapeKirya, plantKirya, createKirya } from './kirya.js?v=18';
import { parseFurniture, placeLamps, createFurniture } from './furniture.js?v=21';
import { prepareHuts } from './huts.js?v=1';
import { prepareCoast, shoreLookup, seaMaterial, calmWater, openWater, buildCoast } from './coast.js?v=21';
import { addLamps } from './shore.js?v=5';
import { level, rideLevel, setLevel, DROP, twoLevels, onRamps, lineLevel } from './level.js?v=6'; // the beach lies lower than the town
import { standingCoaches } from './trains-kit.js?v=2';
import { createTrains } from './trains.js?v=8'; // the trains of the live feed, on their tracks
import { createBridges } from './bridges.js?v=17'; // the Ayalon in its channel, viaducts, ramps, footbridges
let BR = null;
import { readPlots, readEntrances, isOpenGround, floorH, pillarsOf, lobbyBox, lampGlow, createEntrances } from './entrances.js?v=12';
import { SKIN_PARS, SKIN_READ, SKIN_MAIN, skinTable, applyTowers, createTowers } from './towers.js?v=3';
import { stadium, OUTLINE as BLOOM_OUT } from './bloomfield.js?v=2';
import { applyCivic, createCivic } from './civic.js?v=10';
import { createStreets } from './streets.js?v=15';
import { createStreets3d } from './streets3d.js?v=13';
import { addKindTrees, prepareKinds, dressKinds, createKinds, setBack, KIND_LABEL } from './kinds.js?v=12';
import { tileRoof } from './quarters.js?v=9';
import { prepareGrounds, createGrounds } from './grounds.js?v=7';
import { createDrivers, fading } from './drivers.js?v=5'; // a driver for every live bus and tram

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rand = rng(1909);

// ------------------------------------------------------------------ load
// live-feed loading state, shown in a non-blocking pill over the map
let liveStage = 'stConnect', liveT0 = performance.now(), liveErr = '', placeT0 = 0, placeN = 0, placeNt = 0, toastDone = false, toastDoneAt = 0;
// start fetching live bus positions right away, in parallel with the city data (the feed can take 10-30 s to answer)
let earlyLiveP = (async () => {
  try {
    liveStage = 'stFind';
    const API0 = 'https://open-bus-stride-api.hasadna.org.il';
    const snaps = await fetch(`${API0}/siri_snapshots/list?limit=6&order_by=id%20desc`).then((r) => r.json());
    const sn = snaps.find((x) => x.etl_status === 'loaded') || snaps[0];
    const [Y, Mo, Dd, h, mi] = sn.snapshot_id.split('/').map(Number), st = Date.UTC(Y, Mo - 1, Dd, h, mi);
    let rows = [];
    liveStage = 'stDownload';
    for (let off = 0; off < 60000; off += 5000) {
      const q = new URLSearchParams({ limit: '5000', offset: String(off), recorded_at_time_from: new Date(st - 5 * 60e3).toISOString(), recorded_at_time_to: new Date(st + 2 * 60e3).toISOString(), lat__greater_or_equal: 32.022, lat__lower_or_equal: 32.152, lon__greater_or_equal: 34.728, lon__lower_or_equal: 34.86 });
      const page = await fetch(`${API0}/siri_vehicle_locations/list?${q}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
      rows = rows.concat(page); if (page.length < 5000) break;
    }
    return rows;
  } catch { return null; }
})();
const FILES = { meta: 'meta.json', areas: 'areas.json', buildings: 'buildings.b64.txt', roads: 'roads.b64.txt', graph: 'graph.b64.txt', trees: 'trees.b64.txt', planting: 'planting.json', points: 'points.b64.txt', addr: 'addr.b64.txt', transit: 'transit.json', parts: 'parts.json', roofs: 'roofs.json', pools: 'pools.json', fixes: 'fixes.json', shops: 'shops.json', fronts: 'fronts.json', towers: 'towers.json', tw: 'tw.json', roofc: 'roofs.bin', furn: 'furniture.bin', furnInfo: 'furniture.json', coast: 'coast.json', coastb: 'coast.bin', entb: 'entrances.bin', entj: 'entrances.json', kgap: 'kgap.bin', roadfix: 'roadfix.json', kerbs: 'kerbs.bin', gnd: 'gnd/index.json', ways: 'ways.json', zebra: 'zebra.json', places: 'places.json', bridges: 'bridges.json', trains: 'trains.json', kinds: 'kinds.json', grounds: 'grounds.json', groundTrees: 'groundtrees.bin', treeFix: 'treefix.bin' };
const fromB64 = (txt) => { const s = atob(txt.replace(/\s+/g, '')); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
let loaded = 0;
const setLoad = (msg, v) => { $('load-msg').textContent = msg; if (v != null) $('load-bar').value = v; };
await previewReady;
const dataRelease = '20261223zz';
const treePlanReady = loadPlan(dataRelease);
const districtData = loadDistricts(dataRelease);
// Download the next layer while building the current one. Request street
// inputs first so large building and vegetation files cannot delay them.
const walls = new Set(['buildings', 'addr', 'parts', 'roofs', 'fronts', 'towers', 'tw', 'roofc', 'entb', 'entj', 'kinds']);
const late = new Set(['trees', 'groundTrees', 'treeFix', 'graph', 'transit', 'furn', 'coastb', 'planting', 'trains']);
const files = Object.entries(FILES);
const streets = files.filter(([key]) => !walls.has(key) && !late.has(key));
async function loadSurvey(entries) {
  return Object.fromEntries(await Promise.all(entries.map(async ([k, f]) => {
    let v;
    if (k === 'roads') v = (await districtData)?.roads;
    else if (surveys[k] === f) v = await loadPacked(k, dataRelease);
    if (!v) {
      const r = await fetch(`${f}?d=${dataRelease}`);
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      v = f.endsWith('.json') ? await r.json() : f.endsWith('.bin') ? await r.arrayBuffer() : fromB64(await r.text());
    }
    if (++loaded <= streets.length) setLoad(`Loading data ${loaded}/${streets.length}`, loaded / streets.length * .4);
    return [k, v];
  })));
}
const D = await loadSurvey(streets);
async function entranceCore() {
  try {
    const [entb, entj] = await Promise.all([
      fetchLayer('entry-core', dataRelease).then(r => r.arrayBuffer()),
      fetchLayer('entry-index', dataRelease).then(r => r.json()),
    ]);
    return { entb, entj };
  } catch (error) {
    console.warn('Using original entrances', error);
    return loadSurvey(files.filter(([key]) => key === 'entb' || key === 'entj'));
  }
}
const wallsReady = Promise.all([loadSurvey(files.filter(([key]) => walls.has(key) &&
  key !== 'entb' && key !== 'entj')), entranceCore()]).then(([main, entry]) => Object.assign(main, entry));
const detailsReady = wallsReady.then(() => loadSurvey(files.filter(([key]) => late.has(key))));
detailsReady.catch(() => {}); // propagate at the join below
await tick();
const prepareTrees = prepareGrounds(D);
await tick();
const M = D.meta, QU = 1 / M.q;
// ---- language: Hebrew and English, with RTL/LTR layout
const URLH = Object.fromEntries(location.hash.slice(1).split('&').filter(Boolean).map((kv) => kv.split('=')));
let LANG = initialLanguage;
const DICT = {
  en: {
    title: 'Tel Aviv in 3D', sub: 'Every municipal building with its measured height and year built, and live buses. Click a building, street, bus stop or bus; click a bus to follow it.',
    tod: 'Time of day', now: 'Now', day: 'Day', dusk: 'Dusk', night: 'Night', buses: 'Buses', retry: 'Try again', layers: 'Layers',
    lBuses: 'Buses', lLabels: 'Line numbers above vehicles', lSpeed: 'Bus speed by street', lAge: 'Color buildings by era', lEst: 'Highlight buildings without a measured height',
    lTrees: 'Trees', lGen: 'Include generated street trees', lHoods: 'Neighbourhood names', lWeather: 'Live weather effects', lPois: 'Cafés, restaurants, bars', data: 'Data',
    foot: 'Buildings: Tel Aviv-Yafo municipality open GIS (layer 513), outside the city from OpenStreetMap. Trees: municipal tree survey (layer 628) and OSM, the rest placed by rule along streets and in parks. Streets, rail and land cover © OpenStreetMap contributors. Buses: Ministry of Transport SIRI via Open Bus. Routes and stops: MOT GTFS. Weather: Open-Meteo. Materials: Poly Haven (CC0). Cars: “Generic passenger car pack” by comrade1280 (CC BY 4.0), modified. People: Microsoft Rocketbox (MIT).',
    hint: 'Drag to pan · right-drag to rotate · scroll to zoom', searchPh: 'Search lines, stops, addresses, places  ( / )',
    live: 'LIVE', offline: 'OFFLINE', loading: 'LOADING', onMap: '{n} on the map',
    noteOk: 'Real positions from the Ministry of Transport SIRI feed via Open Bus. The feed itself runs about {m} min behind; between GPS reports each bus moves along its route. Click a bus to follow it.',
    noteErr: "Can't reach the live bus feed ({e}).", stConnect: 'Connecting to the live bus feed…', stFind: 'Finding the newest bus data…', stDownload: 'Downloading live bus positions…', stPlace: 'Placing buses on the streets…',
    soFar: '{n} so far', wait: '{s} s · usually 10–30 s · you can keep exploring', liveBuses: '{n} live buses', clickFollow: 'Click a bus to follow it', loadFail: "Live buses couldn't load",
    sBuildings: 'Buildings', sMun: 'From the municipality', sMeasured: 'Municipal, measured height', sYear: 'Municipal, year built', sPil: 'On pilotis', sRoads: 'Street segments', sCross: 'Crosswalks', sStops: 'Bus stops', sLines: 'Lines through the city', sTrees: 'Trees surveyed / mapped', sTreesGen: 'Trees generated',
    eras: ['Before 1931', '1931–48', '1949–71', '1972–99', '2000+', 'Unknown'], spd: ['under 10 km/h', '10–20', '20–30', '30+ km/h'], speedNote: '{n} street segments measured so far in this visit',
    line: 'Line', train: 'Train', from: 'From', noTrains: 'No trains on the way right now', stTrain: 'Railway station', towards: 'Towards', speed: 'Speed', kmh: 'km/h', vehicle: 'Vehicle', lastGps: 'Last GPS report', sAgo: '{s} s before shown time', stopFollow: 'Stop following', nextStops: 'Next stops (estimate)', mins: '~{m} min', nowS: 'now', underground: 'Underground section', lightRail: 'Red Line light rail',
    busStop: 'Bus stop', stopCode: 'Stop code', address: 'Address', linesHere: 'Lines', arriving: 'On the way (estimate)', noneNow: 'No buses on the way right now', offline2: 'live feed offline',
    street: 'Street', type: 'Type', year: 'Year built', floors: 'Floors', height: 'Height', m: 'm', hsrc: 'Height source', srcManual: 'Manual correction', srcOsmEst: 'Estimated (OSM, no height)', srcOsm: 'OpenStreetMap', srcEst: 'Estimated (no survey height)', srcSurvey: 'Municipal survey 2019', ground: 'Ground floor', pilotis: 'Pilotis (open columns)', publicB: 'Public building', buildingOn: 'Building on {s}',
    styles: ['Outside Tel Aviv (OSM)', 'Early Tel Aviv / eclectic', 'International style (White City era)', 'Early statehood', '1970s–90s', 'Contemporary', 'High-rise', 'Public building', 'Temporary structure', 'Under construction', 'Bus shelter', 'Utility structure'],
    lanes: 'Lanes', direction: 'Direction', oneway: 'One-way', twoway: 'Two-way', width: 'Width', unnamed: 'Unnamed street', source: 'Source', treeSurvey: 'Municipal tree survey', treeRule: 'Placed by street rule',
    species: ['Broadleaf street tree', 'Washingtonia fan palm', 'Date palm', 'Olive', 'Italian cypress', 'Eucalyptus', 'Ficus', 'Jacaranda', 'Acacia / tamarisk', 'Stone pine', 'Royal poinciana'],
    gLines: 'Lines', gStops: 'Stops', gAddr: 'Addresses', gStreets: 'Streets', gPlaces: 'Places', quick: 'Jump to', noRes: 'No results',
    dirTo: 'to {d}', liveOnLine: 'Buses on the line now', noneOnLine: 'No buses of this line on the map right now', bunched: 'bunched', follow: 'Follow', close: 'Close', stopsCount: '{n} stops in the city', routeNote: 'Route from the MOT timetable (GTFS).',
    photo: 'Photographic view (P)', photoLoad: 'Loading aerial imagery…', photoFail: 'Aerial imagery is not available right now', photoNear: 'Zoom out to see the aerial imagery', north: 'Face north (N)', locate: 'My location', share: 'Copy link to this view', shot: 'Save image', tour: 'Guided tour', helpT: 'Keyboard shortcuts (?)', copied: 'Link copied', outside: 'Your location is outside the map', geoFail: "Couldn't get your location", nearest: 'Nearest stops', walk: '{m} min walk', youHere: 'Your location',
    touchTitle: 'Gestures', touchKeys: [['One finger', 'Move the map'], ['Pinch', 'Zoom'], ['Twist', 'Turn the map'], ['Two fingers up or down', 'Tilt'], ['Double tap', 'Zoom in'], ['Two-finger tap', 'Zoom out'], ['Tap a bus', 'Follow it']],
    helpTitle: 'Keyboard shortcuts', keys: [['/', 'Search'], ['Esc', 'Close / stop following'], ['F', 'Follow the bus nearest the centre'], ['V', "Driver's view while following"], ['P', 'Photographic view: real aerial imagery'], ['[  ]', 'Previous / next bus on the same line'], ['N', 'Face north'], ['1 2 3 4', 'Now · day · dusk · night'], ['L', 'עברית / English'], ['?', 'This help']],
    viewDriver: "Driver's view (V)", viewOut: 'Back to outside view (V)', nextStop: 'Next stop', ckHint: 'Drag to look around', lineView: 'Show the whole line', tourOn: 'Tour running · press any key or drag to stop', wx: { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 51: 'Drizzle', 61: 'Rain', 71: 'Snow', 80: 'Showers', 95: 'Thunderstorm' }, wind: 'wind {v} km/h',
  },
  he: {
    title: 'תל אביב בתלת־ממד', sub: 'כל בניין עירוני עם הגובה המדוד ושנת הבנייה, ואוטובוסים בזמן אמת. לחצו על בניין, רחוב, תחנה או אוטובוס; לחיצה על אוטובוס מתחילה מעקב.',
    tod: 'שעה ביום', now: 'עכשיו', day: 'יום', dusk: 'דמדומים', night: 'לילה', buses: 'אוטובוסים', retry: 'נסו שוב', layers: 'שכבות',
    lBuses: 'אוטובוסים', lLabels: 'מספרי קווים מעל הכלים', lSpeed: 'מהירות אוטובוסים לפי רחוב', lAge: 'צביעת בניינים לפי תקופה', lEst: 'הדגשת בניינים בלי גובה מדוד',
    lTrees: 'עצים', lGen: 'כולל עצים שנשתלו לפי כלל', lHoods: 'שמות שכונות', lWeather: 'מזג אוויר חי', lPois: 'בתי קפה, מסעדות וברים', data: 'נתונים',
    foot: 'בניינים: GIS פתוח של עיריית תל אביב-יפו (שכבה 513), ומחוץ לעיר מ-OpenStreetMap. עצים: סקר העצים העירוני (שכבה 628) ו-OSM, והשאר נשתלו לפי כלל לאורך רחובות ובפארקים. רחובות, מסילות ושטחים © OpenStreetMap. אוטובוסים: SIRI של משרד התחבורה דרך Open Bus. קווים ותחנות: GTFS של משרד התחבורה. מזג אוויר: Open-Meteo. חומרים: Poly Haven (CC0). מכוניות: ‏“Generic passenger car pack” מאת comrade1280 ‏(CC BY 4.0), בשינויים. אנשים: Microsoft Rocketbox ‏(MIT).',
    hint: 'גרירה להזזה · גרירה בלחצן ימני לסיבוב · גלגלת לזום', searchPh: 'חיפוש קווים, תחנות, כתובות ומקומות  ( / )',
    live: 'חי', offline: 'לא מחובר', loading: 'נטען', onMap: '{n} על המפה',
    noteOk: 'מיקומים אמיתיים מ-SIRI של משרד התחבורה דרך Open Bus. הפיד עצמו מתעכב בכ-{m} דק\'; בין דיווחי GPS כל אוטובוס נע לאורך המסלול שלו. לחיצה על אוטובוס מתחילה מעקב.',
    noteErr: 'אין חיבור לפיד האוטובוסים ({e}).', stConnect: 'מתחבר לפיד האוטובוסים…', stFind: 'מחפש את הנתונים העדכניים…', stDownload: 'מוריד מיקומי אוטובוסים…', stPlace: 'ממקם אוטובוסים ברחובות…',
    soFar: '{n} עד עכשיו', wait: '{s} שנ\' · בדרך כלל 10–30 שנ\' · אפשר להמשיך לגלוש', liveBuses: '{n} אוטובוסים חיים', clickFollow: 'לחיצה על אוטובוס מתחילה מעקב', loadFail: 'האוטובוסים החיים לא נטענו',
    sBuildings: 'בניינים', sMun: 'מהעירייה', sMeasured: 'עירוני, גובה מדוד', sYear: 'עירוני, שנת בנייה', sPil: 'על עמודים', sRoads: 'קטעי רחוב', sCross: 'מעברי חצייה', sStops: 'תחנות אוטובוס', sLines: 'קווים שעוברים בעיר', sTrees: 'עצים מסקר ומיפוי', sTreesGen: 'עצים שנשתלו לפי כלל',
    eras: ['לפני 1931', '1931–48', '1949–71', '1972–99', '2000+', 'לא ידוע'], spd: ['פחות מ-10 קמ"ש', '10–20', '20–30', '30+ קמ"ש'], speedNote: '{n} קטעי רחוב נמדדו עד עכשיו בביקור הזה',
    line: 'קו', train: 'רכבת', from: 'מתחנת', noTrains: 'אין כרגע רכבות בדרך', stTrain: 'תחנת רכבת', towards: 'לכיוון', speed: 'מהירות', kmh: 'קמ"ש', vehicle: 'מספר רכב', lastGps: 'דיווח GPS אחרון', sAgo: '{s} שנ\' לפני הזמן המוצג', stopFollow: 'הפסקת מעקב', nextStops: 'התחנות הבאות (הערכה)', mins: '~{m} דק\'', nowS: 'עכשיו', underground: 'קטע תת־קרקעי', lightRail: 'הקו האדום, רכבת קלה',
    busStop: 'תחנת אוטובוס', stopCode: 'מספר תחנה', address: 'כתובת', linesHere: 'קווים', arriving: 'בדרך לתחנה (הערכה)', noneNow: 'אין כרגע אוטובוסים בדרך', offline2: 'הפיד לא מחובר',
    street: 'רחוב', type: 'סוג', year: 'שנת בנייה', floors: 'קומות', height: 'גובה', m: 'מ\'', hsrc: 'מקור הגובה', srcManual: 'תיקון ידני', srcOsmEst: 'משוער (OSM, בלי גובה)', srcOsm: 'OpenStreetMap', srcEst: 'משוער (אין גובה בסקר)', srcSurvey: 'סקר העירייה 2019', ground: 'קומת קרקע', pilotis: 'קומת עמודים', publicB: 'מבנה ציבור', buildingOn: 'בניין ברחוב {s}',
    styles: ['מחוץ לתל אביב (OSM)', 'תל אביב המוקדמת / אקלקטי', 'הסגנון הבינלאומי (העיר הלבנה)', 'ראשית המדינה', 'שנות ה-70 עד ה-90', 'בנייה עכשווית', 'מגדל', 'מבנה ציבור', 'מבנה ארעי', 'בבנייה', 'סככת תחנה', 'מתקן'],
    lanes: 'נתיבים', direction: 'כיוון', oneway: 'חד־סטרי', twoway: 'דו־סטרי', width: 'רוחב', unnamed: 'רחוב ללא שם', source: 'מקור', treeSurvey: 'סקר העצים העירוני', treeRule: 'נשתל לפי כלל',
    species: ['עץ רחוב רחב עלים', 'וושינגטוניה', 'תמר', 'זית', 'ברוש', 'אקליפטוס', 'פיקוס', 'סיגלון', 'שיטה / אשל', 'אורן הגלעין', 'צאלון'],
    gLines: 'קווים', gStops: 'תחנות', gAddr: 'כתובות', gStreets: 'רחובות', gPlaces: 'מקומות', quick: 'קפיצה אל', noRes: 'אין תוצאות',
    dirTo: 'אל {d}', liveOnLine: 'אוטובוסים בקו עכשיו', noneOnLine: 'אין כרגע אוטובוסים של הקו על המפה', bunched: 'צפוף', follow: 'מעקב', close: 'סגירה', stopsCount: '{n} תחנות בעיר', routeNote: 'המסלול מלוח הזמנים של משרד התחבורה (GTFS).',
    photo: 'תצוגה מצולמת (P)', photoLoad: 'טוען תצלום אוויר…', photoFail: 'תצלום האוויר לא זמין כרגע', photoNear: 'התרחקו כדי לראות את תצלום האוויר', north: 'פנה צפונה (N)', locate: 'המיקום שלי', share: 'העתקת קישור למבט הזה', shot: 'שמירת תמונה', tour: 'סיור מודרך', helpT: 'קיצורי מקלדת (?)', copied: 'הקישור הועתק', outside: 'המיקום שלך מחוץ למפה', geoFail: 'לא הצלחנו לקבל את המיקום', nearest: 'התחנות הקרובות', walk: '{m} דק\' הליכה', youHere: 'המיקום שלך',
    touchTitle: 'מחוות', touchKeys: [['אצבע אחת', 'הזזת המפה'], ['צביטה', 'זום'], ['סיבוב שתי אצבעות', 'סיבוב המפה'], ['שתי אצבעות למעלה או למטה', 'הטיה'], ['הקשה כפולה', 'זום פנימה'], ['הקשה בשתי אצבעות', 'זום החוצה'], ['הקשה על אוטובוס', 'מעקב אחריו']],
    helpTitle: 'קיצורי מקלדת', keys: [['/', 'חיפוש'], ['Esc', 'סגירה / הפסקת מעקב'], ['F', 'מעקב אחרי האוטובוס הקרוב למרכז'], ['V', 'מבט נהג בזמן מעקב'], ['P', 'תצוגה מצולמת: תצלום אוויר אמיתי'], ['[  ]', 'האוטובוס הקודם / הבא באותו קו'], ['N', 'פנה צפונה'], ['1 2 3 4', 'עכשיו · יום · דמדומים · לילה'], ['L', 'עברית / English'], ['?', 'העזרה הזאת']],
    viewDriver: 'מבט נהג (V)', viewOut: 'חזרה למבט מבחוץ (V)', nextStop: 'התחנה הבאה', ckHint: 'גרירה כדי להביט לצדדים', lineView: 'הצגת הקו כולו', tourOn: 'סיור פעיל · כל מקש או גרירה עוצרים', wx: { 0: 'בהיר', 1: 'בהיר ברובו', 2: 'מעונן חלקית', 3: 'מעונן', 45: 'ערפל', 51: 'טפטוף', 61: 'גשם', 71: 'שלג', 80: 'ממטרים', 95: 'סופת רעמים' }, wind: 'רוח {v} קמ"ש',
  },
};
const t = (k, v) => { let x = DICT[LANG][k] ?? DICT.en[k] ?? k; if (v && typeof x === 'string') for (const [a, b] of Object.entries(v)) x = x.replace(`{${a}}`, b); return x; };
const isEn = () => LANG === 'en';
const nf = (n) => Number(n).toLocaleString(isEn() ? 'en-US' : 'he-IL');
await tick();
// ------------------------------------------------------------------ parse binaries
function parseBuildings(buf) {
  const dv = new DataView(buf), n = dv.getUint32(0, true), np = dv.getUint32(4, true);
  const coords = new Int16Array(buf, 8 + 12 * n, np * 2);
  const list = new Array(n); let off = 0;
  for (let i = 0; i < n; i++) {
    const o = 8 + i * 12;
    const b = { i, h: dv.getUint16(o, true) / 10, year: dv.getUint16(o + 2, true), n: dv.getUint16(o + 4, true), floors: dv.getUint8(o + 6), style: dv.getUint8(o + 7), flags: dv.getUint16(o + 8, true), name: dv.getUint16(o + 10, true), off };
    off += b.n; list[i] = b;
  }
  return { list, coords };
}
function parseRoads(buf) {
  const dv = new DataView(buf), n = dv.getUint32(0, true), np = dv.getUint32(4, true);
  const coords = new Int16Array(buf, 8 + 12 * n, np * 2);
  const list = new Array(n); let off = 0;
  for (let i = 0; i < n; i++) {
    const o = 8 + i * 12;
    const r = { i, cls: dv.getUint8(o), w: dv.getUint8(o + 1) / 4, lanes: dv.getUint8(o + 2), layer: dv.getInt8(o + 3), flags: dv.getUint16(o + 4, true), name: dv.getUint16(o + 6, true), n: dv.getUint16(o + 8, true), off };
    off += r.n; list[i] = r;
  }
  return { list, coords };
}
const LEVELS = setLevel(D.coast.low), COAST = prepareCoast(D), SHORE = shoreLookup(D.coast); // the real shoreline, and what the survey's boxes on the beach are
const R = parseRoads(D.roads);
const RC = M.roadClasses, rcls = (r) => RC[r.cls];
const ptsOf = (obj, coords) => { const p = new Array(obj.n); for (let k = 0; k < obj.n; k++) p[k] = [coords[(obj.off + k) * 2] * QU, coords[(obj.off + k) * 2 + 1] * QU]; return p; };
// world: x = east, z = -north

await tick();
// ------------------------------------------------------------------ renderer, scene, camera
// a city-wide set of copies split into neighbourhoods, so only the ones in view are drawn
const chunks = [];
function chunked(src, cell, reach) {
  // Keep source indices in each cell. Cloning a matrix and colour per
  // instance produces a large burst of garbage while laying out roofs.
  const by = new Map(), matrices = src.instanceMatrix.array;
  for (let i = 0; i < src.count; i++) {
    const k = Math.floor(matrices[i * 16 + 12] / cell) + '_' + Math.floor(matrices[i * 16 + 14] / cell);
    let indices = by.get(k);
    if (!indices) by.set(k, indices = []);
    indices.push(i);
  }
  const out = [], matrix = new THREE.Matrix4(), tone = new THREE.Color();
  for (const indices of by.values()) {
    const m = new THREE.InstancedMesh(src.geometry, src.material, indices.length);
    m.userData.under = src.userData.under;
    indices.forEach((source, i) => {
      src.getMatrixAt(source, matrix);
      m.setMatrixAt(i, matrix);
      if (src.instanceColor) {
        src.getColorAt(source, tone);
        m.setColorAt(i, tone);
      }
    });
    m.castShadow = src.castShadow; m.renderOrder = src.renderOrder; m.computeBoundingSphere(); m.userData.reach = reach; world.add(m); out.push(m); } chunks.push(...out); return out;
}
// quality tier: phones and small touch screens get lighter shadows and textures; the frame loop also lowers the
// drawing resolution when frames run slow and raises it again when there is room
// desktops light every surface from the sky as well as the sun and let it reflect; phones keep the cheaper shading
const Lit = litByLamps(LOWQ ? class extends THREE.MeshLambertMaterial { constructor({ roughness, metalness, envMapIntensity, ...p } = {}) { super(p); } } : class extends THREE.MeshStandardMaterial { constructor(p) { super({ roughness: 0.86, metalness: 0, envMapIntensity: 0.62, ...p }); } }); // and after dark the street lamps light whatever stands near them (light.js)
let prNow = PR_MAX;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
// The Ayalon is a concrete flood channel between the lanes of the highway, dry for most of the year: it is not drawn as a blue river.
for (const a of D.areas) { if (a.k !== 'water' || a.n || a.r[0].length < 400) continue; const r = a.r[0]; let c = false;
  for (let i = 0, n = r.length / 2; i < n; i++) { const j = (i + 1) % n, ay = r[i * 2 + 1], by = r[j * 2 + 1]; if ((ay > -1680) !== (by > -1680) && -10 < r[i * 2] + (r[j * 2] - r[i * 2]) * (-1680 - ay) / (by - ay)) c = !c; }
  if (c) a.k = 'channel'; }
// ---- ground that nothing may be planted or built on: open water, pools, sports pitches, and the rails.
// Polygons keep their edges in 40 m bands of y, so a point test crosses only the few edges at its own height.
const NOGO_KIND = { pier: 'pier', channel: 'water', sea: 'water', water: 'water', swimming_pool: 'water', pitch: 'pitch', track: 'pitch' }, NG_BAND = 40, NG_CELL = 160, nogoGrid = new Map(), greenGrid = new Map(), GREEN_KIND = /^(park|garden|garden_tlv|grass|meadow|village_green|playground|dog_park|parking|plaza|scrub|forest|wood|cemetery)$/, surfRail = new Map(), SR_CELL = 40;
function nogoBuild() {
  for (const a of D.areas) { const green = GREEN_KIND.test(a.k), kind = NOGO_KIND[a.k] || (green ? 'green' : null); if (!kind || !a.r || !a.r[0] || a.r[0].length < 6) continue;
    const P = { kind, src: a.k, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, bands: new Map() };
    for (const r of a.r) for (let i = 0, n = r.length / 2; i < n; i++) { const ax = r[i * 2], ay = r[i * 2 + 1], j = (i + 1) % n, bx = r[j * 2], by = r[j * 2 + 1]; if (ay === by) continue;
      P.x0 = Math.min(P.x0, ax); P.x1 = Math.max(P.x1, ax); P.y0 = Math.min(P.y0, ay); P.y1 = Math.max(P.y1, ay);
      for (let b = Math.floor(Math.min(ay, by) / NG_BAND); b <= Math.floor(Math.max(ay, by) / NG_BAND); b++) { let e = P.bands.get(b); if (!e) P.bands.set(b, (e = [])); e.push(ax, ay, bx, by); } }
    if (kind === 'water' && a.k === 'sea') { nogoGrid.sea = P; continue; }
    const G = kind === 'green' ? greenGrid : nogoGrid;
    for (let cx = Math.floor(P.x0 / NG_CELL); cx <= Math.floor(P.x1 / NG_CELL); cx++) for (let cy = Math.floor(P.y0 / NG_CELL); cy <= Math.floor(P.y1 / NG_CELL); cy++) { const k = cx * 100003 + cy; let q = G.get(k); if (!q) G.set(k, (q = [])); q.push(P); } }
  for (const rl of M.rails) { if (rl.tunnel || rl.t === 'construction') continue; for (let i = 0; i + 3 < rl.p.length; i += 2) { const ax = rl.p[i], ay = rl.p[i + 1], bx = rl.p[i + 2], by = rl.p[i + 3];
    for (let cx = Math.floor((Math.min(ax, bx) - 3) / SR_CELL); cx <= Math.floor((Math.max(ax, bx) + 3) / SR_CELL); cx++) for (let cy = Math.floor((Math.min(ay, by) - 3) / SR_CELL); cy <= Math.floor((Math.max(ay, by) + 3) / SR_CELL); cy++) { const k = cx * 100003 + cy; let q = surfRail.get(k); if (!q) surfRail.set(k, (q = [])); q.push(ax, ay, bx, by); } } }
  nogoGrid.ready = true;
}
function inPoly(P, x, y) { if (x < P.x0 || x > P.x1 || y < P.y0 || y > P.y1) return false; const e = P.bands.get(Math.floor(y / NG_BAND)); if (!e) return false; let c = false;
  for (let i = 0; i < e.length; i += 4) { const ay = e[i + 1], by = e[i + 3]; if ((ay > y) !== (by > y) && x < e[i] + (e[i + 2] - e[i]) * (y - ay) / (by - ay)) c = !c; } return c; }
function groundKind(x, y) { // 'water', 'pitch' or null
  if (!nogoGrid.ready) nogoBuild();
  let hit = null; for (const P of nogoGrid.get(Math.floor(x / NG_CELL) * 100003 + Math.floor(y / NG_CELL)) || []) if (inPoly(P, x, y)) { if (P.kind === 'pier') return null; hit = hit || P.kind; } // a pier or breakwater is ground, whatever lies under it
  return hit || (nogoGrid.sea && inPoly(nogoGrid.sea, x, y) ? 'water' : null);
}
function onGreen(x, y) { // lawn, park, playground, car park or paved square: drawn ground that is not sand
  if (!nogoGrid.ready) nogoBuild(); for (const P of greenGrid.get(Math.floor(x / NG_CELL) * 100003 + Math.floor(y / NG_CELL)) || []) if (inPoly(P, x, y)) return true; return false; }
function railGap(x, y) { // metres to the nearest surface track centreline (99 when none is near)
  if (BR && BR.above(x, y)) return 99; // on a bridge over the tracks
  if (!nogoGrid.ready) nogoBuild(); const e = surfRail.get(Math.floor(x / SR_CELL) * 100003 + Math.floor(y / SR_CELL)); if (!e) return 99; let bd = 99;
  for (let i = 0; i < e.length; i += 4) { const dx = e[i + 2] - e[i], dy = e[i + 3] - e[i + 1], L2 = dx * dx + dy * dy || 1e-6, u = Math.max(0, Math.min(1, ((x - e[i]) * dx + (y - e[i + 1]) * dy) / L2)); bd = Math.min(bd, Math.hypot(x - e[i] - dx * u, y - e[i + 1] - dy * u)); } return bd;
}
const world = new THREE.Group(); scene.add(world); // the drawn city
const noPhoto = (m) => { if (m) m.userData.noPhoto = true; return m; }; // drawn things the aerial photograph already shows
const START = M.places[0].p;
const hemi = new THREE.HemisphereLight(0xdfefff, 0xb9a98a, 1.0);
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.castShadow = true; sun.shadow.mapSize.set(LOWQ ? 2048 : 4096, LOWQ ? 2048 : 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.8;
// sky: a gradient dome with the sun's glow, so the horizon, the haze and the light agree
const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uNight: { value: 0 }, uCloud: { value: 0.3 }, uCT: { value: 0 }, uEnv: { value: 0 } };
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 vDir; uniform vec3 uTop, uHor, uSun, uSunCol; uniform float uNight, uCloud, uCT, uEnv;
    float cH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float cN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cH(i), cH(i + vec2(1., 0.)), f.x), mix(cH(i + vec2(0., 1.)), cH(i + vec2(1., 1.)), f.x), f.y); }
    float cF(vec2 p){ float a = 0.0, w = 0.5; for (int i = 0; i < 6; i++) { a += w * cN(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; w *= 0.5; } return a; }
    float hs(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0);
      vec3 c = mix(uHor, uTop, pow(h, 0.42)); if (d.y < 0.0) c = uHor;
      float s = max(dot(d, normalize(uSun)), 0.0);
      c += uSunCol * (pow(s, 900.0) * 6.0 * (1.0 - uEnv) + pow(s, 40.0) * 0.35 * (1.0 - 0.6 * uEnv) + pow(s, 5.0) * 0.12) * (1.0 - uNight * 0.6); // disc, corona, wide glow
      c += uHor * 0.18 * pow(1.0 - h, 6.0) * (1.0 - uNight); // brighter haze right at the horizon
      if (uNight > 0.5 && d.y > 0.02) { vec3 sq = d * 340.0, g = floor(sq); float hv = hs(g), st = step(0.9972, hv) * (1.0 - smoothstep(0.08, 0.36, length(fract(sq) - 0.5))) * (0.25 + 0.75 * fract(hv * 7919.0)); /* few and small over a lit town, round, not all alike */ c += vec3(0.9, 0.95, 1.0) * st * (uNight - 0.5) * 1.6 * smoothstep(0.02, 0.25, d.y); }
      if (d.y > 0.015) { // fair-weather cumulus drifting in from the sea: lit from the sun's side, grey underneath
        vec2 q = d.xz / (d.y + 0.09) * 1.15 + vec2(uCT * 0.004, uCT * 0.0012); float f = cF(q * 1.4), f2 = cF(q * 1.4 + normalize(uSun.xz + 1e-4) * 0.16);
        float th = mix(0.60, 0.34, uCloud), a = smoothstep(th, th + 0.13, f) * smoothstep(0.015, 0.16, d.y);
        vec3 lit = mix(uHor * 0.85, mix(uHor, uSunCol, 0.55) * 1.25 + 0.1 * (1.0 - uNight), clamp(0.62 + (f - f2) * 4.5, 0.0, 1.0)) * mix(1.0, 0.8, uCloud);
        c = mix(c, lit, a * mix(0.92, 0.5, uNight)); }
      if (uEnv > 0.5) c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))) * vec3(1.03, 1.0, 0.95), 0.5); // light from the whole sky and the pale walls around is far less blue than the zenith
      if (uEnv > 0.5 && d.y < 0.0) c = mix(uHor, (uSunCol * 0.32 * (1.0 - uNight) + uHor * 0.35) * vec3(0.60, 0.56, 0.50), smoothstep(0.0, 0.12, -d.y)); // for reflections: the street below the horizon
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
// what every surface sees of the sky, for soft light and reflections; redrawn when the hour or the weather changes
const pmrem = LOWQ ? null : new THREE.PMREMGenerator(renderer); let envRT = null;
function updateEnv() { if (!pmrem) return; const es = new THREE.Scene(), d = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyDome.material); es.add(d); skyU.uEnv.value = 1; const rt = pmrem.fromScene(es, 0, 0.1, 50); skyU.uEnv.value = 0; d.geometry.dispose(); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; }
skyDome.frustumCulled = false; skyDome.renderOrder = -5000; scene.add(skyDome);
scene.add(hemi, sun, sun.target);
const SUN_DIR = new THREE.Vector3();
await tick();
// ---- the sea: shallow turquoise at the beach deepening to blue offshore, a slow swell, and surf where it meets the land.
// How far each point is from the shore comes from a 10 m grid over the sea polygon, measured once at load.
const seaU = { uT: { value: 0 }, uSeaMap: { value: null }, uSeaRect: { value: new THREE.Vector4(0, 0, 1, 1) } };
async function seaPatch(mat) {
  if (!seaU.uSeaMap.value) { groundKind(0, 0); const P = nogoGrid.sea; if (!P) return mat;
    const C = 10, nx = Math.ceil((P.x1 - P.x0) / C) + 2, ny = Math.ceil((P.y1 - P.y0) / C) + 2, d = new Float32Array(nx * ny), BIG = 1e6;
    for (let j = 0; j < ny; j++) {
      if (j % 256 === 0) await tick();
      for (let i = 0; i < nx; i++) d[j * nx + i] = inPoly(P, P.x0 + (i - 0.5) * C, P.y0 + (j - 0.5) * C) ? BIG : 0;
    }
    await tick();
    const rel = (i, j, k, w) => { if (i < 0 || j < 0 || i >= nx || j >= ny) return; const v = d[j * nx + i] + w; if (v < d[k]) d[k] = v; };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; rel(i - 1, j, k, C); rel(i, j - 1, k, C); rel(i - 1, j - 1, k, C * 1.414); rel(i + 1, j - 1, k, C * 1.414); }
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; rel(i + 1, j, k, C); rel(i, j + 1, k, C); rel(i + 1, j + 1, k, C * 1.414); rel(i - 1, j + 1, k, C * 1.414); }
    const px = new Uint8Array(nx * ny); for (let k = 0; k < px.length; k++) px[k] = Math.min(255, d[k] / 400 * 255);
    const tex = new THREE.DataTexture(px, nx, ny, THREE.RedFormat); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
    seaU.uSeaMap.value = tex; seaU.uSeaRect.value.set(P.x0 - C, P.y0 - C, nx * C, ny * C); }
  return seaMaterial(mat, seaU, SHORE, LOWQ, skyU); // coast.js
}
function flatLayer(m, y) { m.material.depthTest = false; m.material.depthWrite = false; m.renderOrder = -1000 + Math.round(y * 1000); m.position.y = 0; Object.assign(m.material, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc }); /* nothing flat is drawn in the channel of the Ayalon (bridges.js) */ if (y < 0.2) twoLevels(m); }

const stream = spatialStream(camera, sun, scene);
const roadMeshes = new Set();
const surfaces = surfacePages(stream, world, roadMeshes, flatLayer, DROP, LEVELS);

// ------------------------------------------------------------------ ground and land cover
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), surface(new Lit({ color: 0xa69f90 }), 3));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; flatLayer(ground, 0); ground.position.y = -0.25; Object.assign(ground.material, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth }); world.add(ground); // the one flat layer that leaves its depth, for contact shadows
const openSea = new THREE.Mesh(new THREE.PlaneGeometry(20000, 40000), new THREE.MeshPhongMaterial({ color: new THREE.Color().setRGB(0.0151, 0.1217, 0.2887, THREE.LinearSRGBColorSpace).multiplyScalar(LOWQ ? 0.95 : 0.62), shininess: 70, specular: 0x54707c }));
openSea.rotation.x = -Math.PI / 2; openSea.position.set(-M.half[0] - 2000 - 10000 + 1, 0.02, 0); openWater(openSea.material, skyU, seaU, LOWQ); openSea.userData.low = true; flatLayer(openSea, 0.02); world.add(openSea);

const AREA_STYLE = {
  sea: [0x3f7f9c, 0.02], water: [0x4a8fab, 0.06], channel: [0xa9a69b, 0.06], swimming_pool: [0x56b6d4, 0.07], marina: [0x4a8fab, 0.06],
  beach: [0xe9dcb8, 0.012], sand: [0xe9dcb8, 0.03], // beaches lie under the sea layers: the municipal bathing zones are coarse boxes that include the water
  park: [0x9fbf73, 0.04], garden: [0xa7c47d, 0.045], garden_tlv: [0xa3c278, 0.045], village_green: [0xa3c278, 0.045], grass: [0xa8c67f, 0.045],
  meadow: [0xb8c98a, 0.04], grassland: [0xb8c98a, 0.04], recreation_ground: [0xa3c278, 0.04], dog_park: [0xb1c48a, 0.05], playground: [0xd8c79a, 0.05],
  pitch: [0x7fae5e, 0.055], golf_course: [0x93bd6c, 0.04], stadium: [0xb7b0a2, 0.045], track: [0xb5654a, 0.056],
  wood: [0x7f9f5a, 0.04], forest: [0x7f9f5a, 0.04], scrub: [0xa6ae7c, 0.04], wetland: [0x95b08a, 0.04], nature_reserve: [0xa1b77c, 0.035],
  cemetery: [0xb9bfa0, 0.04], construction: [0xc9b99a, 0.04], brownfield: [0xc6b99e, 0.04], railway: [0xbdb4a5, 0.035],
  parking: [0x77767a, 0.05], plaza: [0xb7afa0, 0.05], pier: [0xc4c0b6, 0.065],
};
{
  const byKind = new Map();
  for (const [ai, a] of D.areas.entries()) {
    if (ai % 450 === 0) await tick();
    const st = AREA_STYLE[a.k]; if (!st || D.pools[ai]) continue; // pools and ponds are drawn by water.js
    if (!byKind.has(a.k)) byKind.set(a.k, []); byKind.get(a.k).push(a);
  }
  await tick();
  for (const [k, polygons] of byKind) {
    const g = k === 'sea' ? COAST.seaGeometry() : undefined;
    if (g) {
      g.deleteAttribute('uv');
      g.rotateX(-Math.PI/2);
      const n = new Int8Array(g.attributes.position.count * 3);
      for (let i = 1; i < n.length; i += 3) n[i] = 127;
      g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
    }
    const [color, y] = AREA_STYLE[k];
    const sk = /sea|water|pool|marina/.test(k) ? 0 : /beach|sand|playground/.test(k) ? 5 : /parking/.test(k) ? 1 : /plaza|pier|stadium|channel/.test(k) ? 7 : /track/.test(k) ? 6 : /railway/.test(k) ? 10 : /construction|brownfield/.test(k) ? 3 : 4;
    const tone = new THREE.Color(color); if (!LOWQ) { if (sk === 4) tone.multiply(new THREE.Color().setRGB(0.42, 0.44, 0.40, THREE.LinearSRGBColorSpace)); else if (sk === 5) tone.multiplyScalar(0.82); } // lawns in full light are far darker than a map's green
    const m = new THREE.Mesh(g, surface(new Lit({ color: tone, side: THREE.DoubleSide }), sk));
    m.position.y = y; m.receiveShadow = true; m.userData.kind = 'area'; if (sk === 4) m.userData.high = true; /* registered lawns reach over the beach: none down there */
    if (k === 'sea') { m.material = await seaPatch(new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 70, specular: 0x54707c, side: THREE.DoubleSide })); m.receiveShadow = false; m.userData.low = true; }
    if (k === 'water') { m.material = calmWater(new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 60, specular: 0x3c4a4a, side: THREE.DoubleSide }), seaU, LOWQ); m.receiveShadow = false; }
    if (g) { flatLayer(m, y); world.add(m); }
    else surfaces.land(m, polygons, y);
  }
}
// Load just the simulation metadata until the camera approaches the street.
const models = simulationAssets('?v=10', tick, LOWQ, renderer, camera, scene, !LOWQ);
let streetModels = detailsReady.then(() => loadStreetModels('?v=10'));
let lifeModels = detailsReady.then(() => loadLifeModels('?v=1'));
const modelDistance = () => camera.position.distanceTo(controls.target);
function previewModels({ ph }) {
  function check() {
    if (modelDistance() > 650) return;
    controls.removeEventListener('change', check);
    models.prime(ph.length);
  }
  controls.addEventListener('change', check);
  check();
  return () => controls.removeEventListener('change', check);
}
const stopPrefetch = streetModels.then(previewModels, () => () => {});
lifeModels.catch(() => {});

setLoad('Laying out streets…', 0.45); await tick();

// ------------------------------------------------------------------ roads: sidewalks, asphalt, paths, markings, crossings
const STREET = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'primary_link', 'secondary_link', 'tertiary_link', 'trunk', 'road']);
const DRIVE = new Set([...STREET, 'motorway', 'motorway_link', 'trunk_link', 'service', 'busway', 'bus_guideway']);

// ------------------------------------------------------------------ ground surfaces: procedural detail in world space
// One flat colour per surface reads as a toy from the street. Each ground material gets a small shader patch that
// paints what the real surface has (aggregate and patches on asphalt, interlocking pavers, grass, sand), anti-aliased
// by its own screen-space footprint so nothing shimmers far away.
const SURF = { asphalt: 1, pavers: 2, yard: 3, grass: 4, sand: 5, redway: 6, slabs: 7, paint: 8, kerb: 9, gravel: 10 };
const SURF_TEX = { 1: [LAYER.asphalt, 4.4, 1], 2: [LAYER.pavers, 1.5, 0], 3: [LAYER.yard, 3.1, 1], 4: [LAYER.grass, 2.4, 1], 5: [LAYER.sand, 3.2, 1], 6: [LAYER.asphalt, 2.2, 1], 7: [LAYER.slabs, 2.1, 0], 8: [LAYER.asphalt, 3.4, 1], 9: [LAYER.concrete, 2.0, 1], 10: [LAYER.gravel, 2.2, 1] }; // material, metres per repeat, free of pattern
// the colour of the real ground (4 m per pixel, municipal aerial of 2022): yards, lawns, squares and sand take their tone from it
const SURF_REAL = { 3: 0.9, 4: 0.62, 5: 0.35, 7: 0.55, 10: 0.5 };
function surface(mat, kind) {
  mat.lampOff = 'ground'; if (!kind) return mat; // the ground has its own pools of light; from the light map it takes only what falls out of the shops
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, matU, groundU);
    sh.vertexShader = 'varying vec3 vSW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vSW; uniform sampler2D uGMap; uniform float uGOn; ${MAT_GLSL} vec3 sNr = vec3(0.0, 0.0, 0.88);
      float sH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float sN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sH(i), sH(i + vec2(1.0, 0.0)), f.x), mix(sH(i + vec2(0.0, 1.0)), sH(i + vec2(1.0, 1.0)), f.x), f.y); }
      float sAA(vec2 q){ return 1.0 - smoothstep(0.22, 0.6, max(fwidth(q.x), fwidth(q.y))); } // 1 while a pattern cell still covers a few pixels
      ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${SURF_REAL[kind] ? `{ vec2 gq = vec2((vSW.x + 6144.0) / 12288.0, (7680.0 - vSW.z) / 13824.0); if (uGOn > 0.5 && gq.x > 0.0 && gq.x < 1.0 && gq.y > 0.0 && gq.y < 1.0) { vec4 gm = texture2D(uGMap, gq); diffuseColor.rgb = mix(diffuseColor.rgb, gm.rgb * ${kind === 4 ? '1.05' : '1.18'}, gm.a * ${SURF_REAL[kind].toFixed(2)}); } }` : ''}
      { vec2 p = vSW.xz; float k = 0.0; const int S = ${kind};
        float big = (sN(p * 0.31) - 0.5) * 0.6 + (sN(p * 0.07 + 3.7) - 0.5) * 0.4; // slow tone drift, visible at any distance
        if (S == 1 || S == 6) { // asphalt: aggregate, older and newer patches
          float fine = (sN(p * 23.0) - 0.5) * sAA(p * 23.0) + (sH(floor(p * 70.0)) - 0.5) * 0.8 * sAA(p * 70.0);
          float pch = step(0.63, sN(p * 0.16 + 11.0)) * (sN(p * 0.9) - 0.35) * 0.16;
          k = fine * 0.13 + big * 0.2 - pch;
        } else if (S == 2 || S == 7) { // interlocking pavers in running bond (large slabs on plazas)
          vec2 cell = S == 2 ? vec2(0.2, 0.1) : vec2(0.6, 0.6); vec2 q = p / cell; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q), id = floor(q); float aa = sAA(q);
          float joint = 1.0 - smoothstep(0.0, S == 2 ? 0.09 : 0.03, min(min(f.x, 1.0 - f.x) * (cell.x / cell.y), min(f.y, 1.0 - f.y)));
          float band = step(0.78, sN(p * vec2(0.05, 0.6))) * 0.05; // a row relaid in slightly different stone
          k = ((sH(id) - 0.5) * 0.2 - joint * 0.3) * aa + big * 0.16 - band + (sN(p * 9.0) - 0.5) * 0.07 * sAA(p * 9.0) - 0.1 * smoothstep(0.55, 0.8, sN(p * 0.7 + 4.0)); // and the grey of chewing gum, oil and shade-grown grime
        } else if (S == 3) { // yards and open ground between buildings: worn concrete and packed earth
          float fine = (sN(p * 14.0) - 0.5) * sAA(p * 14.0);
          k = big * 0.2 + fine * 0.09 + (sN(p * 1.7) - 0.5) * 0.1;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.93, 0.9, 0.83), smoothstep(0.45, 0.7, sN(p * 0.11 + 21.0)));
        } else if (S == 4) { // grass: mown tone drift, dry patches, blades up close
          float fine = (sN(p * 31.0) - 0.5) * sAA(p * 31.0) + (sN(p * 7.0) - 0.5) * 0.6 * sAA(p * 7.0);
          k = big * 0.3 + fine * 0.2;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.02, 0.72), smoothstep(0.5, 0.8, sN(p * 0.23 + 2.0)) * 0.6);
        } else if (S == 5) { // sand: wind ripples and footprints' worth of noise
          float rip = sin((p.x * 0.7 + p.y * 1.9) * 2.2 + sN(p * 0.6) * 5.0) * 0.5;
          k = big * 0.12 + (rip * 0.05 + (sN(p * 19.0) - 0.5) * 0.09) * sAA(p * 6.0);
        } else if (S == 8) { // road paint: worn through to the asphalt in places
          float wear = smoothstep(0.35, 0.8, sN(p * 2.3) * 0.6 + sN(p * 9.0) * 0.4) * sAA(p * 4.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.51, 0.52), wear * 0.55); k = big * 0.06;
        } else if (S == 9) { // kerb stones: a joint every metre is not knowable here, so just cast concrete
          k = (sN(p * 12.0) - 0.5) * 0.12 * sAA(p * 12.0) + big * 0.1;
        } else if (S == 10) { // ballast and gravel
          k = (sH(floor(p * 16.0)) - 0.5) * 0.3 * sAA(p * 16.0) + big * 0.15;
        }
        k = mix(k, big * (S == 1 || S == 6 ? 0.3 : 0.22), uMOn * (S == 8 ? 0.0 : 1.0)); diffuseColor.rgb *= 1.0 + k;
        vec3 det; mSample(${SURF_TEX[kind][0]}.0, p / ${SURF_TEX[kind][1].toFixed(2)}, ${SURF_TEX[kind][2] ? 'true' : 'false'}, det, sNr); if (S == 1) { vec3 d2, n2; mSample(14.0, p / 2.3, true, d2, n2); float old = smoothstep(0.52, 0.7, sN(p * 0.045 + 5.0)); det = mix(d2, det, old * 0.6); sNr = mix(n2, sNr, old); }
        diffuseColor.rgb *= mix(vec3(1.0), det, S == 8 ? 0.35 : 1.0); }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(normalize(vec3(sNr.x, 1.0, -sNr.y)), 0.0)).xyz);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(sNr.z, 0.45, 1.0);');
  };
  mat.customProgramCacheKey = () => 'surf' + kind;
  return mat;
}
// scanned plaster or concrete on solid things, laid on whichever way each face looks
function grain(mat, layer = LAYER.plaster, m = 1.6, k = 1.0) {
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, matU);
    sh.vertexShader = 'varying vec3 vGW; varying vec3 vGN;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { mat4 gm = modelMatrix;
      #ifdef USE_INSTANCING
        gm = modelMatrix * instanceMatrix;
      #endif
        vGW = (gm * vec4(transformed, 1.0)).xyz; vGN = mat3(gm) * normal; }`);
    sh.fragmentShader = `varying vec3 vGW; varying vec3 vGN; ${MAT_GLSL} vec3 gNr;\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 a = abs(vGN), det; vec2 q = a.y > a.x && a.y > a.z ? vGW.xz : a.x > a.z ? vGW.zy : vGW.xy; mSample(${layer}.0, q / ${m.toFixed(2)}, true, det, gNr); diffuseColor.rgb *= mix(vec3(1.0), det, ${k.toFixed(2)}); }`); };
  mat.customProgramCacheKey = () => 'grain' + layer + '_' + m + '_' + k; return mat;
}
const WALK = new Set(['pedestrian', 'footway', 'path', 'steps', 'corridor', 'track']);

const strips = { sidewalk: new Strip(), asphalt: new Strip(), motorway: new Strip(), walk: new Strip(), plazaWalk: new Strip(), cycle: new Strip(), mark: new Strip(), zebra: new Strip(), ballast: new Strip(), rail: new Strip(), tunnel: new Strip(), building: new Strip() };
function ribbon(S, pts, w, rid = -1, y = 0) {
  const n = pts.length; if (n < 2) return; const hw = w / 2; const base = S.n;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let d0x = p[0] - a[0], d0y = p[1] - a[1], d1x = b[0] - p[0], d1y = b[1] - p[1];
    const l0 = Math.hypot(d0x, d0y) || 1, l1 = Math.hypot(d1x, d1y) || 1;
    if (i === 0) { d0x = d1x; d0y = d1y; } if (i === n - 1) { d1x = d0x; d1y = d0y; }
    const n0x = -d0y / (i === 0 ? l1 : l0), n0y = d0x / (i === 0 ? l1 : l0), n1x = -d1y / (i === n - 1 ? l0 : l1), n1y = d1x / (i === n - 1 ? l0 : l1);
    let mx = n0x + n1x, my = n0y + n1y; const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
    const s = hw / Math.max(0.35, mx * n1x + my * n1y);
    S.pos.push(p[0] + mx * s, y, -(p[1] + my * s), p[0] - mx * s, y, -(p[1] - my * s)); S.rid.push(rid, rid);
  }
  for (let i = 0; i < n - 1; i++) { const a = base + i * 2; S.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  S.n += n * 2;
}
function disc(S, p, r, rid = -1, seg = 10) {
  const c = S.n; S.pos.push(p[0], 0, -p[1]); S.rid.push(rid);
  for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2; S.pos.push(p[0] + Math.cos(a) * r, 0, -(p[1] + Math.sin(a) * r)); S.rid.push(rid); }
  for (let k = 0; k < seg; k++) S.idx.push(c, c + 1 + k, c + 1 + ((k + 1) % seg));
  S.n += seg + 1;
}
function quad(S, cx, cy, ax, ay, len, wid) { // rectangle centred at c, long axis a (unit), dims len x wid
  const nx = -ay, ny = ax, b = S.n, hl = len / 2, hw = wid / 2;
  for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S.pos.push(cx + ax * hl * s + nx * hw * t, 0, -(cy + ay * hl * s + ny * hw * t));
  S.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); S.n += 4;
}
function offsetLine(pts, off) {
  const n = pts.length, out = new Array(n);
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    out[i] = [p[0] - (dy / l) * off, p[1] + (dx / l) * off];
  }
  return out;
}
function dashes(S, pts, dash, gap, wid) { // each dash is one straight bar from where it begins to where it ends, also round a bend; a long line follows the street
  const n = pts.length, at = [0]; for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  let k = 1; const P = (s) => { while (k < n - 1 && at[k] < s) k++; while (k > 1 && at[k - 1] > s) k--; const h = at[k] - at[k - 1] || 1, t = (s - at[k - 1]) / h; return [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t]; };
  const bar = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); if (l > 0.15) (S === strips.mark ? quad : ST.paint.dash)(S, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, x / l, y / l, l, wid); };
  if (dash > 1e6) { for (let i = 1; i < n; i++) bar(pts[i - 1], pts[i]); return; } for (let s = 0; s < at[n - 1]; s += dash + gap) bar(P(s), P(Math.min(at[n - 1], s + dash)));
}
strips.kerb = new Strip(); strips.kerbFace = new Strip(); strips.tramBed = new Strip();
const roadEnds = new Map();
{ // streets that ran into houses follow the gap between them, get as narrow as it is, or end at the wall (roadfix.json, by the aerial); a street a bus uses is never changed, and neither are the files of streets and routes
  const f = D.roadfix, P = (q) => { const o = []; for (let i = 0; i < q.length; i += 2) o.push([q[i] / 4, q[i + 1] / 4]); return o; }, put = (r, w4, q) => { if (q.length) { r.pts = P(q); r.w = w4 / 4; r.flags &= ~4; } else r.flags |= 4; }; if (f.n === R.list.length) { for (const [i, w4, q] of f.fix) put(R.list[i], w4, q); for (const [i, w4, q] of f.more) { const r = { ...R.list[i], i: R.list.length }; put(r, w4, q); R.list.push(r); } } }
for (const r of R.list) {
  if (r.i % 3000 === 0) await tick();
  r.pts = r.pts || ptsOf(r, R.coords); if (WALK.has(rcls(r))) COAST.trim(r, (x, y) => groundKind(x, y) === 'water' && inPoly(nogoGrid.sea, x, y));
}
await tick();
BR = await createBridges({ yieldBatch: tick, J: D.bridges, roads: R.list, rails: M.rails, cls: rcls, street: (c) => STREET.has(c), walk: (c) => WALK.has(c), drive: (c) => DRIVE.has(c) }); // before the streets are drawn: it cuts long lines into short ones
await tick();
const ST = await createStreets({ street: r => STREET.has(rcls(r)), surfaces, yieldBatch: tick, v: '?v=13', kerbs: D.kerbs, gaps: D.kgap, tiles: D.gnd, names: M.streets, ways: D.ways, R, rcls, strips, Strip, quad, surface, Lit, lowq: LOWQ, world, flatLayer, groundU }); // real kerbs, the ground by what it is made of, road paint
// crossings (zebra) and other points
const PV = new DataView(D.points); const NP = PV.getUint32(0, true);
await tick();
const POINTS = []; BR.own(strips, null); ST.zebras(D.zebra);
await tick();

await tick();
for (let i = 0; i < NP; i++) {
  const o = 4 + i * 10;
  POINTS.push({ k: M.pointKinds[PV.getUint8(o)], x: PV.getInt16(o + 1, true) * QU, y: PV.getInt16(o + 3, true) * QU, a: (PV.getUint8(o + 5) / 255) * Math.PI, w: PV.getUint8(o + 6) / 4, name: PV.getUint16(o + 8, true) });
}
for (const p of POINTS) {
  if (p.k !== 'crossing' || p.w < 3 || ST.crossing(p)) continue;
  const ax = Math.cos(p.a), ay = Math.sin(p.a); // road direction; stripes run along it, laid across the width
  const nx = -ay, ny = ax;
  ST.zebra(p.x,p.y,ax,ay,3,p.w/2,p.w/2);
  for (let s = -p.w / 2 + 0.45; s <= p.w / 2 - 0.45; s += 1.0) quad(strips.zebra, p.x + nx * s, p.y + ny * s, ax, ay, 3.0, 0.5);
}

await tick();
ST.signals(POINTS.filter((p) => p.k === 'traffic_signals'));
await tick();
const districts = await districtData;
const layout = districts?.cellFor.length === R.list.length ? districts : null;
const decks = layout && clippedRoads(strips);
function drawRoad(r, strips) {
  const c = rcls(r); const pts = r.pts;
  if (r.flags & 4) return; // tunnels are not drawn
  if (DRIVE.has(c)) {
    const motor = c.startsWith('motorway') || c.startsWith('trunk');
    if (STREET.has(c) && !motor) ribbon(strips.sidewalk, pts, r.w + (c === 'living_street' ? 2 : ST.has(r.i) ? 9 : 6.4), r.i);
    ribbon(motor ? strips.motorway : strips.asphalt, pts, r.w, r.i); if (STREET.has(c)) ST.road(r, strips);
    if (STREET.has(c) && !motor && c !== 'living_street' && r.w >= 5 && !ST.has(r.i)) for (const sd of [1, -1]) { ribbon(strips.kerb, offsetLine(pts, sd * (r.w / 2 + 0.15)), 0.3); ribbon(strips.kerbFace, offsetLine(pts, sd * (r.w / 2 + 0.03)), 0.09); } // kerb stones along both edges; a crossing street's asphalt lies over them
    // markings
    const lanes = r.lanes || 1, oneway = r.flags & 1;
    if (r.w >= 6 && c !== 'service') {
      if (!oneway && lanes >= 2) dashes(strips.mark, pts, motor || c === 'primary' ? 1e9 : 3, motor || c === 'primary' ? 0 : 5, 0.14);
      const per = oneway ? lanes : Math.floor(lanes / 2);
      for (let k = 1; k < per; k++) { const off = oneway ? -r.w / 2 + k * (r.w / lanes) : k * (r.w / lanes); dashes(strips.mark, offsetLine(pts, off), 3, 6, 0.12); if (!oneway) dashes(strips.mark, offsetLine(pts, -off), 3, 6, 0.12); }
      if (motor || ((c === 'primary' || c === 'secondary') && !ST.has(r.i))) { dashes(strips.mark, offsetLine(pts, r.w / 2 - 0.35), 1e9, 0, 0.14); dashes(strips.mark, offsetLine(pts, -r.w / 2 + 0.35), 1e9, 0, 0.14); }
    }
  } else if (WALK.has(c)) {
    if (!ST.hide.has(r.i)) ribbon(c === 'pedestrian' ? strips.plazaWalk : strips.walk, pts, r.w, r.i);
  } else if (c === 'cycleway') {
    if (!ST.bikes.has(r.i)) ribbon(strips.cycle, pts, r.w, r.i);
  }
}
for (const r of R.list) {
  if (r.i % 200 === 0) await tick();
  const c = rcls(r), pts = r.pts;
  if (!(r.flags & 4) && DRIVE.has(c)) {
    const motor = c.startsWith('motorway') || c.startsWith('trunk');
    for (const e of [pts[0], pts[pts.length - 1]]) { const k = `${Math.round(e[0] * 2)},${Math.round(e[1] * 2)}`; const prev = roadEnds.get(k); if (!prev || prev.w < r.w) roadEnds.set(k, { p: e, w: r.w, sw: STREET.has(c) && !motor, motor, rid: r.i }); }
  }
  if (layout && layout.cellFor[r.i] >= 0 && !layout.clipped[r.i]) continue;
  BR.own(strips, r.i);
  drawRoad(r, strips);
  decks?.mark(r.i);
}
await tick();
const deadEnd = new Map(D.roadfix.ends.map((e) => [Math.round(e[0] * 2) + ',' + Math.round(e[1] * 2), e])); D.roadfix = null; // a street that ends nowhere ends square, with a kerb across it, or runs into the car park behind
function drawEnd(strips, e, q) {
  if (q) { if (q[6] && !q[5]) { disc(strips.sidewalk, e.p, e.w / 2 + 3.2, e.rid, 12); quad(strips.kerb, e.p[0] + q[2] * 0.14, e.p[1] + q[3] * 0.14, -q[3], q[2], q[4] + 0.6, 0.28); } return; } if (e.sw) disc(strips.sidewalk, e.p, e.w / 2 + 3.2, e.rid, 12); disc(e.motor ? strips.motorway : strips.asphalt, e.p, e.w / 2, e.rid, 12); }
let endsProcessed = 0;
for (const [k, e] of roadEnds) {
  if (++endsProcessed % 1500 === 0) await tick();
  const q = deadEnd.get(k), cell = layout?.cells[layout.cellFor[e.rid]];
  const order = R.list.length + endsProcessed;
  if (cell) cell.ends.push([e, q, order]);
  if (!cell || layout.clipped[e.rid]) {
    BR.own(strips, e.rid);
    drawEnd(strips, e, q);
    decks?.mark(order);
  }
}
roadEnds.clear();
deadEnd.clear();

const laneEnd = strips.mark.n;
BR.own(strips, null);
ST.bikeways();
ST.drawStops();
ST.busLanes(D.places.bus);
await tick();
ST.boulevards(D.places.boul, D.places.pave); for (const r of D.places.lots) D.areas.push({ k: 'parking', n: '', r: [r] }); ST.lots(D.areas); ST.yards(D.places);

// rails
for (const [ri, rl] of M.rails.entries()) {
  if (ri % 80 === 0) await tick();
  BR.own(strips, 't' + ri); const pts = []; for (let i = 0; i < rl.p.length; i += 2) pts.push([rl.p[i], rl.p[i + 1]]);
  if (rl.tunnel || rl.t === 'construction') continue; // underground and unbuilt track is not drawn
  const tram = rl.t === 'light_rail' && rl.p[0] < -2000; ribbon(tram ? strips.tramBed : strips.ballast, pts, tram ? 2.7 : rl.t === 'light_rail' ? 3.4 : 3.8); // in Jaffa the rails lie flush in a paved bed
  ribbon(strips.rail, offsetLine(pts, 0.72), 0.12); ribbon(strips.rail, offsetLine(pts, -0.72), 0.12);
  if (tram) continue;
  // sleepers
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0); if (L < 0.1) continue;
    const ax = (x1 - x0) / L, ay = (y1 - y0) / L;
    for (let s = 0.3; s < L; s += 0.75) quad(strips.rail, x0 + ax * s, y0 + ay * s, -ay, ax, 2.5, 0.22);
  }
}
const STRIP_MAT = {
  sidewalk: [0x9f998e, 0.08], walk: [0xb3a78f, 0.1], plazaWalk: [0xb9ae9a, 0.1], cycle: [0xb4644e, 0.11], asphalt: [0x55555a, 0.13], motorway: [0x4f4f54, 0.135],
  ballast: [0x8e8579, 0.1], rail: [0x5a5753, 0.15], mark: [0xf2f2ec, 0.17], zebra: [0xf4f4ef, 0.175], tunnel: [0xd7192d, 0.2], kerb: [0xc3bfb5, 0.12], kerbFace: [0x5f5d59, 0.122],
  kerbD: [0x55534f, 0.122], tact: [0xc9b063, 0.123], tramBed: [0x8d8a83, 0.1], arrow: [0xf0f0ea, 0.171], yell: [0xe0a92a, 0.172], stoneLane: [0x74726e, 0.1305], blvA: [0x8a7f70, 0.1], blvR: [0xa9796a, 0.1],
};
const STRIP_SURF = { sidewalk: SURF.pavers, walk: SURF.pavers, plazaWalk: SURF.slabs, cycle: SURF.redway, asphalt: SURF.asphalt, motorway: SURF.asphalt, ballast: SURF.gravel, mark: SURF.paint, zebra: SURF.paint, kerb: SURF.kerb, kerbD: SURF.kerb, tact: SURF.kerb, tramBed: SURF.slabs, arrow: SURF.paint, yell: SURF.paint, stoneLane: SURF.pavers, blvA: SURF.asphalt, blvR: SURF.pavers };
await tick();
const roadMaterials = new Map();
let tiledRoofs;
await BR.split(strips, tick);
const markOffsets = trimRoadMarks(strips.mark,laneEnd,ST.paint,Strip);
decks?.finish(markOffsets);
const roadRecipe = {
  drawRoad: (id, layers) => layout.clipped[id] ? decks.replay(id, layers) : drawRoad(R.list[id], layers),
  drawEnd: (layers, e, q, order) => layout.clipped[e.rid] ? decks.replay(order, layers) : drawEnd(layers, e, q),
};
await ST.finish();
for (const k in BR.up) {
  const [c, sf] = k === 'kerbK' ? [0xb4b1a9, SURF.kerb] : k === 'bike' ? [0x4a5a50, SURF.redway] : [STRIP_MAT[k][0], STRIP_SURF[k]];
  const m = BR.raise(k, () => surface(new Lit({ color: c, side: THREE.DoubleSide }), sf));
  await surfaces.street(m, BR.up[k], null, tick);
  delete BR.up[k];
}
for (const [k, S] of Object.entries(strips)) {
  await tick();
  delete strips[k];
  if (!STRIP_MAT[k] || (!S.n && !(layout && roadLayers.includes(k)))) continue;
  const [color, y] = STRIP_MAT[k];
  const mat = surface(new Lit({ color, side: THREE.DoubleSide, transparent: k === 'tunnel', opacity: k === 'tunnel' ? 0.55 : 1 }), STRIP_SURF[k]);
  roadMaterials.set(k, mat);
  if (!S.n) continue;
  const m = new THREE.Mesh(undefined, mat);
  m.receiveShadow = true;
  const rid = S.rid.length === S.n ? S.rid : null;
  m.userData.kind = rid ? 'road' : 'deco';
  const pos = new Float32Array(S.pos);
  const idx = S.n > 65535 ? S.idx.slice() : new Uint16Array(S.idx);
  S.pos = S.idx = S.rid = null;
  await surfaces.street(m, { pos, idx, rid }, y, tick);
}
setLoad('Raising buildings…', 0.55); await tick();
Object.assign(D, await wallsReady);
// applyFixes edits the coordinate view. The plan fingerprint must
// still see the original building survey when the tree data arrives.
const B = parseBuildings(D.buildings.slice(0));
const FIX = applyFixes(D, B); // what the aerial photograph says about doubtful footprints
await tick();
const ENT = await readEntrances(D.entb, D.entj, B.list, M.streets); // doors, listed houses and plots: known before the walls are drawn
const KD = prepareKinds(D, B); // what each building is really for, and the yards inside it
const ADDR = new Uint16Array(D.addr);
await tick();
const workers = geometryPool(THREE, LOWQ, tick);
const workersReady = Promise.all(workers.map(worker => worker.run('warm')));

// ------------------------------------------------------------------ buildings with procedural facades
const facadeUniforms = { uNight: { value: 0 }, uLate: { value: 0 }, uTime: { value: 0 }, uSky: { value: new THREE.Color(0xbfd9e6) }, uAge: { value: 0 }, uEst: { value: 0 }, uTw: { value: null }, uFront: { value: null },
  uPhMap: { value: null }, uPhRect: { value: new THREE.Vector3(0, 0, 1) }, uPhMix: { value: 0 }, uPhRoofTint: { value: new THREE.Color(1, 1, 1) }, uPhLean: { value: new THREE.Vector2(0, 0) } }; // the aerial photograph on the roofs (photographic view)
const FACADE_VERT_PARS = `attribute vec3 aWall; attribute vec4 aInfo; attribute vec4 aTint; attribute vec4 aNrm; attribute vec4 aDoor; varying vec4 vNrm; varying vec4 vDoor; varying vec3 vWall; varying vec4 vInfo; varying vec4 vTint; varying vec3 vPosW;`;
const FACADE_FRAG_PARS = `
varying vec4 vNrm; varying vec4 vDoor; varying vec3 vWall; varying vec4 vInfo; varying vec4 vTint; varying vec3 vPosW; varying float vYear;
uniform float uNight, uLate, uTime; uniform vec3 uSky; uniform float uAge; uniform float uEst;
float h1(float n){ return fract(sin(n) * 43758.5453123); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float boxAA(vec2 p, vec4 r, vec2 fw){ vec2 a = smoothstep(r.xz - fw, r.xz + fw, p); vec2 b = 1.0 - smoothstep(r.yw - fw, r.yw + fw, p); return a.x * a.y * b.x * b.y; }
vec3 palette(int s, float k){
  if (s == 1) return mix(vec3(.87,.77,.60), vec3(.80,.67,.50), k);
  if (s == 2) return mix(vec3(.96,.93,.87), vec3(.91,.84,.73), k);
  if (s == 3) return mix(vec3(.91,.86,.76), vec3(.83,.76,.65), k);
  if (s == 4) return mix(vec3(.89,.81,.68), vec3(.80,.74,.65), k);
  if (s == 5) return mix(vec3(.95,.93,.89), vec3(.85,.83,.79), k);
  if (s == 6) return mix(vec3(.30,.40,.47), vec3(.42,.50,.55), k);
  if (s == 7) return mix(vec3(.78,.77,.73), vec3(.70,.70,.68), k);
  if (s == 8) return mix(vec3(.66,.68,.70), vec3(.74,.70,.62), k);
  if (s == 9) return vec3(.70,.70,.68);
  if (s == 10) return vec3(.42,.50,.56);
  if (s == 11) return vec3(.72,.72,.70);
  return mix(vec3(.88,.84,.77), vec3(.79,.75,.68), k);
}
vec3 ageColor(float year){
  if (year < 1.0) return vec3(.80,.80,.80);
  if (year < 1931.0) return vec3(.80,.55,.30);
  if (year < 1949.0) return vec3(.97,.96,.90);
  if (year < 1972.0) return vec3(.55,.75,.85);
  if (year < 2000.0) return vec3(.35,.55,.80);
  return vec3(.20,.30,.65);
}
vec3 facadeEm = vec3(0.0);
float glassAmt = 0.0;
uniform sampler2D uPhMap; uniform vec3 uPhRect; uniform float uPhMix; uniform vec3 uPhRoofTint; uniform vec2 uPhLean;
vec4 phRoof = vec4(0.0);
${SKIN_PARS}
${MAT_GLSL}
${FRONT_GLSL}
vec3 fcN = vec3(0.0); float fcRough = 0.9, fcGlass = 0.0;
`;
const FACADE_FRAG_MAIN = `
{
  int st = int(vInfo.x + 0.5); float seed = vInfo.y / 255.0; float floors = max(1.0, vInfo.z); float flags = vInfo.w;
  bool pil = mod(flags, 2.0) > 0.5; bool estH = mod(floor(flags / 16.0), 2.0) > 0.5;
  // tv: facade variant of a 3D part or landmark (0 = the era style); tint: its real colour
  int tv = int(vTint.a * 255.0 + 0.5); vec3 tint = vTint.rgb; bool hasTint = tint.r + tint.g + tint.b > 0.01; bool lm = tv >= 1 && tv <= 8 || tv == 10 || tv == 11;
  vec3 base = palette(st, seed);
  // plaster is never one colour across a city: warm and cool whites, the odd pale yellow or pink
  if (st >= 1 && st <= 5 || st == 0) { float hj = h1(seed * 7.3), hk = h1(seed * 13.7); base *= vec3(1.0 + .035 * (hj - .4), 1.0 + .015 * (hk - .5), 1.0 - .07 * hj * hk); if (hk > .8 && st != 2) base = mix(base, hj < .3 ? vec3(.94,.83,.58) : hj < .55 ? vec3(.90,.72,.62) : hj < .75 ? vec3(.83,.64,.42) : hj < .9 ? vec3(.79,.84,.70) : vec3(.74,.82,.86), .6); }
  if (tv == 9 && hasTint) base = mix(tint, vec3(.9), .12) * mix(.97, 1.03, seed);
  vec3 col = base; vec3 doorEm = vec3(0.0), shopEm = vec3(0.0); float isDoor = 0.0, isShop = 0.0;
  if (vWall.y < -1.5) { col = base * (.62 + .06 * h2(floor(vPosW.xz * .5))); fcN = vec3(0.0, -1.0, 0.0); facadeEm = vec3(1., .80, .52) * uNight * .035; } // the ceiling over an open ground floor
  else if (vWall.y < 0.0) {
    float n = h2(floor(vPosW.xz * 1.3));
    float rk = h1(seed * 3.7);
    vec3 roof = rk < .45 ? mix(vec3(.84,.84,.82), vec3(.78,.77,.74), seed) : rk < .75 ? mix(vec3(.70,.70,.68), vec3(.62,.62,.60), seed) : rk < .9 ? vec3(.90,.90,.89) : vec3(.47,.47,.46); // sealed white, grey felt, fresh whitewash, bitumen
    roof *= 0.93 + 0.07 * h2(floor(vPosW.xz * .35));
    if (st == 6 || lm) roof = vec3(.50,.53,.56);
    if (st == 8) roof = vec3(.60,.62,.64);
    bool tl = hasTint ? mod(floor(flags / 64.0), 2.0) > 0.5 : st == 1 && seed > .55;
    if (tl) roof = vec3(.66,.38,.28);
    if (hasTint) roof = pow(tint, vec3(1.1)); // measured
    col = roof * (0.94 + 0.06 * n);
    { vec3 det, nr; mSample(tl ? 10.0 : 3.0, vPosW.xz / (tl ? 3.0 : 2.8), !tl, det, nr); if (tl) det = mix(vec3(dot(det, vec3(.33))), det, .2); col *= det; if (!tl) { float g = mV(vPosW.xz * .5 + seed * 40.0) * .6 + mV(vPosW.xz * 1.9) * .4; col *= mix(1.0, mix(.72, 1.06, smoothstep(.2, .7, g)), .42); } /* ponding stains and patched sheets */ fcN = normalize(vec3(nr.x, 1.0, -nr.y)); fcRough = nr.z; }
    if (uPhMix > 0.0 && uAge < 0.5) { // the photograph of this very roof, where the photographic view has it
      vec2 q = (vPosW.xz + uPhLean * vPosW.y - uPhRect.xy) / uPhRect.z; q = vec2(q.x + 0.5, 0.5 - q.y);
      if (q.x > 0.002 && q.x < 0.998 && q.y > 0.002 && q.y < 0.998) { vec4 t = texture2D(uPhMap, q); phRoof = vec4(t.rgb * uPhRoofTint, t.a * uPhMix); }
    }
  } else {
    float u = vWall.x, len = vWall.y, H = vWall.z, v = vPosW.y;
    // depth without geometry: how far a sight line slides along the wall (u) and up it (v) for every metre it goes in.
    // Openings are then drawn where that line lands on the plane behind the wall, so reveals, lintels and balcony
    // ceilings appear and move with the viewer.
    vec3 Nw = normalize(vNrm.xyz), Vw = normalize(vPosW - cameraPosition); float bk = dot(Nw, Vw) > 0.0 ? -1.0 : 1.0; Nw *= bk;
    vec3 Tw = normalize(cross(vec3(0.0, 1.0, 0.0), Nw));
    float su = sign(vNrm.w) * bk; // from the geometry, not from screen derivatives: those are noisy at a glancing angle
    vec2 po = vec2(dot(Vw, Tw) * su, Vw.y) / max(-dot(Vw, Nw), 0.14);
    ${SKIN_READ}
    float fh = tv == 11 ? s3.z * 5.1 : clamp(H / floors, 2.6, 4.8);
    float fi = floor((v - lob) / fh), fv = fract((v - lob) / fh);
    float cw = st == 2 ? 4.4 : st == 6 ? 1.6 : st == 7 ? 5.0 : st == 1 ? 3.0 : st == 5 ? 3.9 : 3.4; if (tv == 11) cw = s3.x * 25.5;
    float ncol = max(1.0, floor(len / cw + 0.35)); float cu = len / ncol;
    float ci = floor(u / cu), fu = fract(u / cu);
    vec4 dD = floor(vDoor + .5); int bay = 0; if (dD.w > 7.5) { int fo = int(dD.x) + 256 * int(dD.y) + 65536 * int(dD.z) + int(ci); bay = int(texelFetch(uFront, ivec2(fo & 255, fo >> 8), 0).r * 255.0 + .5); dD = vec4(bay == 1 ? ci + 1.0 : 0.0, 0.0, 0.0, dD.w - 8.0); } // a shop wall: what each bay is stands in fronts.js's texture
    vec2 fw = vec2(fwidth(u / cu), fwidth(v / fh)) * 0.8 + 1e-4;
    float lod = smoothstep(0.18, 0.55, max(fw.x, fw.y));
    float wh = h2(vec2(ci + seed * 131.0, fi + seed * 17.0));
    vec3 glass = mix(vec3(.16,.21,.25), vec3(.30,.38,.44), h2(vec2(fi, seed * 33.0)));
    glass = mix(glass, uSky * .62, .34 * (1.0 - uNight));
    float win = 0.0; vec3 winCol = glass; float coverage = .3;
    bool shopFloor = fi < 0.5 && tv != 11 && bay > 1; // a shop stands in this bay
    if (lm) {
      vec3 g0 = hasTint ? tint : vec3(.30,.42,.52);
      vec3 gl = g0 * mix(.84, 1.08, h2(vec2(fi, seed * 33.0)));
      vec2 fm = fw * vec2(cu / 1.5, 1.0);
      ${SKIN_MAIN}if (tv == 1) { // tinted curtain wall: fine vertical mullions, a line at every floor
        float mull = 1.0 - boxAA(fract(vec2(u / 1.5, v / fh)), vec4(.05, .95, .10, 1.0), fm);
        col = mix(gl, gl * 1.3 + .07, mull * .55); glassAmt = 1.0 - mull; coverage = .9; base = gl * 1.15;
      } else if (tv == 2) { // glass behind a white diagrid: diamonds about twice as tall as wide
        float mull = 1.0 - boxAA(fract(vec2(u / 1.5, v / fh)), vec4(.04, .96, .08, 1.0), fm);
        col = mix(gl, gl * 1.25 + .05, mull * .45);
        float nd = max(1.0, floor(len / 24.0 + .5)), mw = len / nd, a = u / mw, b = v / (mw * 1.9);
        float l1 = min(fract(a + b), 1.0 - fract(a + b)), l2 = min(fract(a - b), 1.0 - fract(a - b)), aa = fwidth(a + b) + fwidth(a - b) + 1e-4;
        float line = max(1.0 - smoothstep(.032, .032 + aa, l1), 1.0 - smoothstep(.032, .032 + aa, l2));
        col = mix(col, vec3(.93,.95,.96), line); glassAmt = (1.0 - mull) * (1.0 - line); coverage = .85; base = mix(gl, vec3(.93), .12);
      } else if (tv == 3) { // white grid of square windows
        float cw3 = 2.3, rows = max(1.0, floor(fh / cw3 + .5));
        vec2 cc = vec2(u / cw3, v / (fh / rows)); vec2 fq = vec2(fwidth(cc.x), fwidth(cc.y)) * .8 + 1e-4;
        float w3 = boxAA(fract(cc), vec4(.15, .85, .15, .85), fq);
        vec3 fr = vec3(.95,.96,.97);
        col = mix(fr, gl, w3); glassAmt = w3; coverage = .49; base = fr;
        wh = h2(floor(cc) + seed * 31.0); col = mix(col, mix(fr, gl, .49), smoothstep(.25, .7, max(fq.x, fq.y)));
      } else if (tv == 4) { // long horizontal bands: a solid spandrel and a ribbon window on every floor
        float rib = smoothstep(.36 - fw.y, .36 + fw.y, fv) * (1.0 - smoothstep(.84 - fw.y, .84 + fw.y, fv));
        float post = 1.0 - boxAA(vec2(fract(u / 1.4), .5), vec4(.06, .94, -1.0, 2.0), fm);
        vec3 sp = (hasTint ? tint : vec3(.88,.85,.78)) * (0.97 + .03 * sin(u * 2.1));
        col = mix(sp, mix(vec3(.17,.22,.27), sp * .8, post * .7), rib); glassAmt = rib * (1.0 - post); coverage = .45; base = sp;
      } else if (tv == 5) { // glass in a bold white frame
        float fr5 = 1.0 - boxAA(vec2(fract(u / 3.3), fv), vec4(.07, .93, .10, .90), vec2(fwidth(u / 3.3), fw.y) + 1e-4);
        col = mix(gl, vec3(.92,.93,.94), fr5); glassAmt = 1.0 - fr5; coverage = .7; base = vec3(.92,.93,.94);
      } else if (tv == 10) { // the Dan's rainbow front: fins that run from blue through yellow to red along the long seaward wall
        float q = clamp(u / len, 0.0, 1.0), on = step(38.0, len); vec3 rb = q < .25 ? mix(vec3(.38,.68,.86), vec3(.55,.80,.80), q * 4.0) : q < .5 ? mix(vec3(.55,.80,.80), vec3(.96,.85,.25), q * 4.0 - 1.0) : q < .75 ? mix(vec3(.96,.85,.25), vec3(.93,.52,.18), q * 4.0 - 2.0) : mix(vec3(.93,.52,.18), vec3(.80,.24,.18), q * 4.0 - 3.0);
        float cell = boxAA(vec2(fract(u / 2.6), fv), vec4(.16, .84, .16, .90), vec2(fwidth(u / 2.6), fw.y) + 1e-4); vec3 wc = mix(tint, rb, on * step(1.0, fi)); gl = vec3(.20,.27,.33);
        col = mix(wc, gl, cell * mix(.0, 1.0, on)); glassAmt = cell * on; coverage = .5 * on; base = wc;
      } else if (tv == 6) { // plain cast or clad surface
        col = (hasTint ? tint : vec3(.75)) * (0.96 + .04 * h2(floor(vec2(u, v) * .7))); coverage = 0.0; base = col;
      } else if (tv == 8) { // a deep concrete grid: every window set back in its own cell
        vec3 cc8 = hasTint ? tint : vec3(.76,.74,.70);
        float cell = boxAA(vec2(fract(u / 3.2), fv), vec4(.10, .90, .14, .88), vec2(fwidth(u / 3.2), fw.y) + 1e-4);
        vec3 inner = mix(vec3(.13,.16,.19), vec3(.26,.32,.37), smoothstep(.85, .25, fv)); // shadow under the lintel
        col = mix(cc8 * (0.96 + .04 * h2(floor(vec2(u / 3.2, fi)))), inner, cell); glassAmt = cell; coverage = .6; base = cc8; gl = inner;
      } else { // glass between white vertical piers
        float mull = 1.0 - boxAA(fract(vec2(u / 1.5, v / fh)), vec4(.05, .95, .10, 1.0), fm);
        float pier = 1.0 - boxAA(vec2(fract(u / 4.5), .5), vec4(.11, .89, -1.0, 2.0), vec2(fwidth(u / 4.5), 1.0) + 1e-4);
        col = mix(mix(gl, gl * 1.3 + .06, mull * .5), vec3(.93,.94,.95), pier); glassAmt = (1.0 - mull) * (1.0 - pier); coverage = .75; base = vec3(.93);
      }
      glass = gl; win = glassAmt; winCol = col;
    } else if (st == 6) {
      // towers differ: four glass tints and three wall rhythms, fixed per building
      float tk = h1(seed * 57.0), pk = h1(seed * 23.0);
      vec3 g6 = tk < .3 ? vec3(.34,.44,.53) : tk < .55 ? vec3(.42,.50,.53) : tk < .75 ? vec3(.30,.36,.42) : vec3(.54,.62,.67);
      glass = g6 * mix(.85, 1.1, h2(vec2(fi, seed * 33.0)));
      float mull = 1.0 - boxAA(fract(vec2(u / 1.5, v / fh)), vec4(.04, .96, .14, 1.0), fw * vec2(cu / 1.5, 1.0));
      if (pk < .4) { col = mix(glass * 1.1, vec3(.62,.66,.68), mull * .8); glassAmt = 1.0 - mull; }
      else if (pk < .72) { float sp = 1.0 - smoothstep(.24 - fw.y, .24 + fw.y, fv); col = mix(mix(glass * 1.1, vec3(.62,.66,.68), mull * .6), glass * .55 + .04, sp); glassAmt = (1.0 - mull) * (1.0 - sp); }
      else { float sp = 1.0 - smoothstep(.30 - fw.y, .30 + fw.y, fv); col = mix(mix(glass * 1.1, glass * 1.3, mull * .4), vec3(.84,.85,.84), sp); glassAmt = (1.0 - mull) * (1.0 - sp); }
      coverage = .85; base = glass * 1.2;
      win = glassAmt; winCol = col;
    } else if (st == 8) {
      col = base * (0.9 + 0.1 * sin(u * 14.0));
      coverage = 0.0;
    } else if (st == 9) {
      float slab = 1.0 - step(.14, fv);
      col = mix(vec3(.40,.39,.37), vec3(.78,.77,.74), slab); float cp = step(.86, fract(u / 4.2)); col = mix(col, vec3(.70,.69,.66), cp * (1.0 - slab)); // bare slabs and columns
      if (seed > .72) col = mix(col, vec3(.36,.52,.42), .55);
      coverage = .6;
    } else if (st == 10) {
      col = mix(vec3(.55,.62,.66), vec3(.25,.3,.33), step(.3, v / H)); glassAmt = .6; coverage = 0.0;
    } else if (st != 11) {
      vec4 r = vec4(.2, .8, .3, .8);
      if (st == 1) r = vec4(.3, .7, .22, .82);
      if (st == 2) r = vec4(.16, .84, .42, .82);
      if (st == 3) r = vec4(.2, .8, .3, .8);
      if (st == 4) r = vec4(.18, .82, .28, .8);
      if (st == 5) r = vec4(.08, .92, .12, .92);
      if (st == 7) r = vec4(.05, .95, .4, .78);
      if (st == 0) r = vec4(.22, .78, .32, .78);
      if (st != 1 && st != 2) { float ka = h1(seed * 41.3) - .5, kb = h1(seed * 67.7) - .5; r += vec4(-.10, .10, 0.0, 0.0) * ka + vec4(0.0, 0.0, .14, .05) * kb; } // no two houses with quite the same window (the same numbers in facades.js)
      coverage = (r.y - r.x) * (r.w - r.z);
      vec2 cellM = vec2(cu, fh); po *= 1.0 - lod;
      vec2 qi = vec2(fu, fv) + po * 0.22 / cellM; // the glass sits 22 cm behind the wall face
      float opening = boxAA(vec2(fu, fv), r, fw); win = opening * boxAA(qi, r, fw); float reveal = opening - win;
      vec3 revCol = qi.y > r.w ? base * .5 : qi.y < r.z ? base * 1.05 : base * .72; // lintel underside, sill, jambs
      { // the pane itself: an aluminium frame and a sliding-sash mullion, curtains or blinds behind some, shade from the lintel
        vec2 gp = (qi - r.xz) / (r.yw - r.xz), gw = fw / (r.yw - r.xz);
        float frameW = 1.0 - boxAA(gp, vec4(.06, .94, .07, .93), gw), sash = 1.0 - smoothstep(.012, .012 + gw.x, abs(gp.x - .5));
        float cur = step(.6, h2(vec2(ci * 3.1 + seed * 71.0, fi * 1.7)));
        vec3 curtain = mix(vec3(.82,.80,.74), vec3(.60,.65,.70), h1(wh * 31.0)) * (0.9 + 0.1 * step(.5, fract(gp.x * 9.0)));
        { float kc = h1(wh * 57.0 + seed), kd = h1(wh * 23.0 + 4.0); if (kc < .28) cur *= step(gp.x, .2 + .6 * kd); else if (kc < .5) cur *= step(.2 + .6 * kd, gp.x); else if (kc < .72) { cur *= step(.15 + .6 * kd, gp.y); curtain = mix(vec3(.86,.85,.80), vec3(.62,.60,.55), kd) * (.92 + .08 * step(.5, fract(gp.y * 14.0))); } else if (kc > .9) curtain *= mix(vec3(1.0,.78,.62), vec3(.72,.86,.96), step(.5, kd)); }
        vec3 pane = mix(glass, curtain * .82, cur * .7 * (1.0 - .45 * uNight)) * mix(1.06, .74, smoothstep(.55, 1.0, gp.y));
        if (fi < .5 && flags > 127.5 && (st == 5 || st == 7)) pane = mix(hallRoom(vec2(u, v), po, fh, seed, max(fwidth(u), fwidth(v)) * .7 + 1e-4) * .8, uSky * .6, .30 * (1.0 - uNight)); // offices and institutions show their hall, not a black pane
        winCol = mix(pane, vec3(.27,.28,.30), max(frameW, sash) * (1.0 - lod));
      }
      // shutters (tris) on residential styles
      if (st == 3 || st == 4 || st == 0 || st == 1) {
        float closed = wh * (st == 1 ? .9 : .7);
        float ty = (r.w - qi.y) / (r.w - r.z);
        float slat = 0.85 + 0.15 * step(.5, fract(v * 11.0));
        vec3 shutter = st == 1 ? mix(vec3(.34,.45,.37), vec3(.55,.40,.30), step(.5, seed)) : vec3(.83,.82,.78) * slat;
        winCol = mix(winCol, shutter, step(ty, closed));
      }
      // balconies: Bauhaus ribbons and modern glass rails
      bool stairCol = st != 1 && st < 5 && floors >= 3.0 && any(equal(dD.xyz, vec3(ci + 1.0))); float wk = dD.w;
      if (st == 2 && fi > 0.5 && !stairCol && (wk > 1.5 || mod(ci + floor(seed * 9.0), wk > .5 ? 4.0 : 3.0) < (wk > .5 ? 2.5 : 1.0))) { // International Style: a long white balcony with a deep shadow behind it
        float bay = boxAA(vec2(fu, fv), vec4(-.02, 1.02, .0, .92), fw), para = 1.0 - smoothstep(.34 - fw.y, .34 + fw.y, fv);
        vec2 qb = vec2(fu, fv) + po * 1.25 / cellM; // the back wall of the balcony, 1.25 m in
        float inb = boxAA(qb, vec4(-.02, 1.02, .0, .92), fw), door = boxAA(qb, vec4(.30, .72, .05, .84), fw), lip = smoothstep(.30, .34, fv) * para;
        vec3 inner = qb.y > .92 ? base * .45 : qb.y < 0.0 ? base * .8 : base * .58; // ceiling, floor slab, side walls
        vec3 recess = mix(inner, mix(base * .66, glass * 1.15, door), inb);
        col = mix(col, mix(recess, base * 1.05, para), bay); col = mix(col, base * .8, bay * lip * .6);
        win = bay * (1.0 - para) * inb * door; winCol = glass * 1.15; reveal *= 1.0 - bay;
      }
      if (st == 5) {
        float rail = 1.0 - step(.3, fv);
        float bal = mod(ci, 2.0) < 1.0 ? 1.0 : 0.0;
        winCol = mix(glass, glass * .8 + vec3(.15,.2,.22) * .3, rail);
        col = mix(col, col * .7, rail * bal * .6);
      }
      if (st == 4) col *= 0.96 + 0.04 * step(.5, fract(v / 0.6)) ;
      // a paler frame around each window, and on post-war blocks a balcony bay on some columns: solid parapet, deep shadow behind
      if (st != 2 && st != 5) { float frm = boxAA(vec2(fu, fv), r + vec4(-.05, .05, -.05, .05), fw) - win; col = mix(col, base * 1.07, clamp(frm, 0.0, 1.0) * .8); }
      if ((st == 3 || st == 4 || st == 0) && fi > 0.5 && !stairCol && mod(ci + floor(seed * 9.0), 3.0) < 1.0 && floors >= 3.0) {
        float bay = boxAA(vec2(fu, fv), vec4(.04, .96, .0, .9), fw), para = 1.0 - smoothstep(.36 - fw.y, .36 + fw.y, fv);
        vec2 qb = vec2(fu, fv) + po * 1.1 / cellM; // the back wall of the balcony, 1.1 m in
        float inb = boxAA(qb, vec4(.04, .96, .0, .9), fw), door = boxAA(qb, vec4(.26, .74, .05, .84), fw);
        vec3 inner = qb.y > .9 ? base * .42 : qb.y < 0.0 ? base * .8 : base * .55; // ceiling, floor slab, side walls
        vec3 recess = mix(inner, mix(base * .64, glass * 1.15, door), inb);
        float rail = smoothstep(.31, .33, fv) * para; // the capping of the parapet catches the light
        col = mix(col, mix(recess, base * (0.95 + .04 * step(.5, fract(u * 3.0))) * (1.0 + .08 * rail), para), bay);
        win = bay * (1.0 - para) * inb * door; winCol = glass * 1.15; reveal *= 1.0 - bay;
      }
      if (st == 3 && wh > .72 && fi > 0.5) { float ac = boxAA(vec2(fu, fv), vec4(.66, .86, .06, .22), fw); col = mix(col, vec3(.85,.85,.83), ac); }
      col = mix(col, revCol, clamp(reveal, 0.0, 1.0));
      col = mix(col, winCol, win);
      glassAmt = win;
    }
    // ground floor: shop fronts or pilotis
    if (fi < 0.5 && st != 6 && st != 8 && st != 10 && st != 11 && !lm) {
      if (pil) {
        // open ground floor on columns: the sight line passes between them to the shaded back wall, the soffit or the paving
        vec2 qp = vec2(fu, fv) + po * 3.4 / vec2(cu, fh);
        float column = 1.0 - boxAA(vec2(fu, fv), vec4(.13, .87, -.1, .9), fw);
        float lobby = boxAA(qp, vec4(.3, .7, .0, .78), fw) * step(.5, h1(ci + seed * 7.0)) * step(0.0, qp.y) * step(qp.y, .9);
        vec3 voidc = qp.y > .9 ? base * .24 : qp.y < 0.0 ? vec3(.40,.40,.38) : mix(base * .36, base * .46, smoothstep(.0, .9, qp.y));
        voidc = mix(voidc, mix(glass * 1.25, vec3(.2), .25), lobby);
        col = mix(voidc, base * (0.93 - .05 * smoothstep(.86, .9, fv)), column);
        glassAmt = 0.0;
      } else if (st < 8 && any(equal(dD.xyz, vec3(ci + 1.0)))) {
        // the way in: a recess with the door at its back, seen by the same sight-line slide as the shop windows (sizes as in entrances.js)
        isDoor = 1.0; float top = fh - .3, hw = st == 1 ? min(.75, cu * .4) : st == 5 ? min(1.7, cu * .44) : st == 7 ? min(1.5, cu * .4) : min(.95, cu * .4), ht = min(st == 1 ? 2.85 : st == 5 ? 3.0 : st == 7 ? 2.6 : 2.4, top), dp = st == 1 ? .3 : st == 5 ? 1.2 : st == 7 ? .8 : .9;
        vec2 dm = vec2((fu - .5) * cu, v), qm = dm + po * dp; float aw = max(fwidth(dm.x), fwidth(dm.y)) * .8 + 1e-4, yA = ht - hw;
        #define DR_IN(q) (st == 1 ? ((q).y < yA ? smoothstep(hw + aw, hw - aw, abs((q).x)) : smoothstep(hw + aw, hw - aw, length(vec2((q).x, (q).y - yA)))) : smoothstep(hw + aw, hw - aw, abs((q).x)) * smoothstep(ht + aw, ht - aw, (q).y))
        float op = DR_IN(dm), bk1 = op * DR_IN(qm) * step(0.0, qm.y); col = base; glassAmt = 0.0; float dk = h1(seed * 77.0 + ci);
        vec3 side = qm.y < 0.0 ? vec3(.58,.56,.52) : qm.y > ht ? base * .5 : base * .70, back = base * .74;
        if (st == 1) { // two leaves of painted wood or iron with raised panels, a barred light in the arch
          vec3 lf = (vPosW.x < -3700.0 && vPosW.z > 3530.0 && vPosW.z < 4620.0) ? (dk < .55 ? vec3(.16,.32,.47) : dk < .66 ? vec3(.60,.47,.22) : dk < .85 ? vec3(.30,.20,.13) : vec3(.20,.42,.44)) : dk < .3 ? vec3(.30,.42,.38) : dk < .55 ? vec3(.42,.30,.22) : dk < .8 ? vec3(.34,.44,.54) : vec3(.24,.25,.26); vec2 pq = vec2(fract((qm.x + hw) / hw), fract(qm.y / .7)); float pn = boxAA(pq, vec4(.14, .86, .12, .88), vec2(aw) / vec2(hw, .7)); lf *= mix(.78, 1.05, pn); lf = mix(lf, vec3(.1), smoothstep(.018 + aw, .008, abs(qm.x)));
          back = qm.y > yA ? mix(vec3(.16,.19,.21), lf * .7, step(.72, fract(atan(qm.y - yA, qm.x) * 2.55))) : lf;
        } else if (st == 5 || st == 7) { // glass wall and doors, a lit hall behind
          vec3 hall = hallRoom(vec2(qm.x + 7.0 * seed, max(qm.y, 0.0)), po, fh, seed, aw); float mu = max(smoothstep(.05 + aw, .03, abs(abs(qm.x) - hw * .5)), max(smoothstep(.035 + aw, .02, abs(qm.x)), smoothstep(.05 + aw, .03, abs(qm.y - 2.3))));
          back = mix(mix(hall, uSky * .6, .25 * (1.0 - uNight)), vec3(.22,.23,.24), mu); glassAmt = bk1 * (1.0 - mu) * .7;
        } else { // a metal door with glass and bars, the letter boxes on the wall beside it
          float dw = .52, dx = qm.x - (hw - dw) * (dk < .5 ? -1.0 : 1.0) * .8; vec3 fc = dk < .35 ? vec3(.80,.80,.78) : dk < .7 ? vec3(.24,.26,.27) : vec3(.34,.42,.38);
          if (abs(dx) < dw && qm.y < 2.12) { float fr = max(smoothstep(dw - .10, dw - .08, abs(dx)), max(step(2.02, qm.y), step(qm.y, .32))); fr = max(fr, step(.80, fract(qm.y / (st == 2 ? .30 : .55))) * (1.0 - lod)); back = mix(vec3(.17,.20,.22), fc, fr); glassAmt = bk1 * (1.0 - fr) * .7; }
          else { float mx = qm.x + sign(dx) * -.0; vec2 mq = vec2(fract(mx / .22), fract(qm.y / .19)); if (qm.y > 1.0 && qm.y < 1.72) back = mix(vec3(.3), vec3(.74,.75,.75), boxAA(mq, vec4(.08, .92, .1, .9), vec2(aw) / vec2(.22, .19))); }
        }
        vec3 inC = mix(side, back, bk1); col = mix(base, inC * mix(1.0, .82, step(st == 5 ? 9.0 : 0.0, 1.0)), op);
        doorEm = (st == 5 ? vec3(1., .86, .66) * .55 : st == 7 ? vec3(.9, .95, 1.) * .3 : vec3(1., .80, .52) * .42) * inC * op * (st == 1 ? .25 : 1.0);
      } else if (shopFloor) {
${FRONT_MAIN}      }
    }
    if (st == 6 && !lm && v < min(6.4, H * .3) && H > 30.0) { // the double-height lobby of a tower: clear glass between slim piers, a stone hall inside
      float lh = min(6.4, H * .3), px = fract(u / 4.8), pier = 1.0 - boxAA(vec2(px, .5), vec4(.05, .95, -1.0, 2.0), vec2(fwidth(u / 4.8), 1.0) + 1e-4), mu = 1.0 - boxAA(vec2(fract(u / 1.6), fract(v / 3.2)), vec4(.02, .98, .012, .988), vec2(fwidth(u / 1.6), fwidth(v / 3.2)) + 1e-4), hd = smoothstep(lh - .55, lh - .5, v);
      vec3 hall = hallRoom(vec2(u, v), po, lh, seed, max(fwidth(u), fwidth(v)) * .7 + 1e-4);
      vec3 g7 = mix(hall * .85, uSky * .6, .26 * (1.0 - uNight)); col = mix(mix(g7, vec3(.30,.32,.34), mu * .7), vec3(.66,.67,.67), max(pier, hd)); glassAmt = (1.0 - max(pier, hd)) * (1.0 - mu); isDoor = 1.0; doorEm = hall * hall * vec3(1., .88, .70) * .62 * glassAmt; }
    if (fi > 0.5 && !lm && st != 1 && st < 5 && floors >= 3.0 && any(equal(dD.xyz, vec3(ci + 1.0)))) { // the stairs above the door
      float du = (fu - .5) * cu, sk = h1(seed * 19.0), lum = 0.0; vec3 w0 = base; glassAmt = 0.0; vec2 a2 = vec2(fwidth(du), fwidth(v)) * .8 + 1e-4;
      if (st == 2) { // the thermometer: one tall strip of glass from the first landing to the roof, cross-barred
        float hw = min(.8, cu * .3), in1 = smoothstep(hw + a2.x, hw - a2.x, abs(du)) * smoothstep(fh + .25 - a2.y, fh + .25 + a2.y, v) * (1.0 - smoothstep(H - 1.35 - a2.y, H - 1.35 + a2.y, v)); vec2 qv = vec2(du, v) + po * .16; float in2 = in1 * smoothstep(hw + a2.x, hw - a2.x, abs(qv.x)), bar = max(smoothstep(.055, .055 - a2.y, abs(fract(v / .52) - .5) * .52 - .0) * 0.0 + step(.90, fract(v / .52)), smoothstep(.03 + a2.x, .02, abs(abs(qv.x) - hw * .34))) * (1.0 - lod);
        w0 = mix(base, base * .62, in1); w0 = mix(w0, mix(glass * 1.1, vec3(.26,.28,.29), bar), in2); glassAmt = in2 * (1.0 - bar); lum = glassAmt;
      } else if (sk < .45) { // a screen of open concrete blocks
        float hw = min(1.0, cu * .32), in1 = smoothstep(hw + a2.x, hw - a2.x, abs(du)) * boxAA(vec2(.5, fv), vec4(-1.0, 2.0, .22, .88), fw); vec2 bq = vec2(du, v) + po * .14, bc = vec2(.26, .26); float hole = boxAA(fract(vec2(du, v) / bc), vec4(.16, .84, .16, .84), a2 / bc) * boxAA(fract(bq / bc), vec4(.16, .84, .16, .84), a2 / bc);
        w0 = mix(base, mix(mix(base * .8, base * .22, hole), base * .55, lod), in1); lum = in1 * hole * .5;
      } else { // a small window at each half landing
        float hw = min(.62, cu * .24), fv2 = fract(v / fh + .5), in1 = smoothstep(hw + a2.x, hw - a2.x, abs(du)) * boxAA(vec2(.5, fv2), vec4(-1.0, 2.0, .34, .68), fw) * step(fh * 1.2, v) * step(v, H - fh * .45); vec2 qv = vec2(du, v) + po * .2; float in2 = in1 * smoothstep(hw + a2.x, hw - a2.x, abs(qv.x)), bar = smoothstep(.03 + a2.x, .015, abs(qv.x));
        w0 = mix(base, base * .6, in1); w0 = mix(w0, mix(glass, vec3(.30,.31,.32), bar), in2); glassAmt = in2 * (1.0 - bar); lum = glassAmt; }
      col = w0; isDoor = 1.0; doorEm = vec3(.86, .92, .80) * .34 * lum; }
    if (dD.w > 2.5 && !lm && !(fi < 0.5 && (shopFloor && dD.w < 3.5 || any(equal(dD.xyz, vec3(ci + 1.0)))))) { col = base; glassAmt = 0.0; isDoor = 1.0; doorEm = vec3(0.0); } // a listed front whose openings are built in listed.js
    if (v > H - 0.8 && st != 6 && !lm) { col = base * 1.02; glassAmt = 0.0; }
    if (lm && tv != 6 && tv != 11 && v > H - 1.2) { col = tv == 3 || tv == 5 || tv == 7 || tv == 2 ? vec3(.92,.93,.94) : col * .8; glassAmt = 0.0; }
    if (st == 1 && v > H - 1.4 && v < H - 0.9) col = base * .78;
    // a building is cast and plastered floor by floor: a fine joint at each slab, and each bay dries a slightly different tone
    if (!lm && st != 6 && st != 8 && st != 10 && st != 11) { col *= 1.0 - .07 * (1.0 - smoothstep(.0, .035, fv)) * (1.0 - lod) * step(.5, fi); col *= 0.975 + .05 * h2(vec2(ci + seed * 3.0, fi * 5.0 + seed)) * (1.0 - lod); }
    // weather: rain streaks below the roof line and under sills, dust near the pavement
    if (!lm && st != 6 && st != 8) { float stz = h2(vec2(floor(u * 2.3), seed * 3.0)), run = smoothstep(.55, 1.0, stz) * (1.0 - lod);
      col *= 1.0 - run * .10 * smoothstep(H - 6.0, H - .8, v) - .05 * (1.0 - smoothstep(0.0, 1.1, v)) - run * .05 * (1.0 - smoothstep(.0, .3, fv)) * step(.5, fi); }
    // ambient occlusion at corners and near the ground
    float ao = mix(0.84, 1.0, smoothstep(0.0, 0.9, min(u, len - u))) * mix(0.72, 1.0, smoothstep(0.0, 1.8, v));
    if (!lm && st != 6) ao *= 0.955 + 0.045 * h2(vec2(floor(u * .45), seed * 5.0)) + 0.02 * smoothstep(0.0, H, v);
    vec3 avg = mix(base, glass, coverage * .8);
    col = mix(col, avg, lod) * ao;
    { // the wall itself: plaster, fair-faced concrete or weathered render, with its grain, stains and relief
      float ml = st == 7 || st == 8 || st == 9 ? 8.0 : h1(seed * 61.0) > .82 && st > 2 ? 8.0 : 7.0; vec3 det, nr, d2, n2; mSample(ml, vec2(u, v) / 1.7 + seed * 7.0, true, det, nr); mSample(9.0, vec2(u, v) / 5.5 + seed * 3.0, true, d2, n2);
      float wl = 1.0 - clamp(glassAmt, 0.0, 1.0), old = clamp((1995.0 - vYear) / 70.0, 0.0, 1.0); if (vYear < 1.0) old = .5; float wear = fract(vYear); if (wear > .7) { old = 1.7; float fl = smoothstep(.60, .66, mV(vec2(u, v) * .42 + seed * 30.0) * .62 + mV(vec2(u, v) * 1.7 + seed * 11.0) * .38); col *= mix(vec3(1.0), vec3(.80, .77, .73), fl * wl * .8); } else if (wear > .4) old = -.25; /* kinds.js: bare patches on peeling houses, hardly a stain on fresh render */ col *= mix(vec3(1.0), mix(vec3(1.0), det, .55) * mix(vec3(1.0), d2, mix(.10, .32, old)), wl); /* painted render: older houses carry more stains */ nr.xy = (nr.xy * .55 + n2.xy * .3) * wl;
      fcN = normalize(Nw + Tw * su * nr.x + vec3(0.0, nr.y, 0.0)); fcGlass = glassAmt * (1.0 - lod * .5); fcRough = mix(nr.z, .07, glassAmt); }
    // night windows
    // Each lit window is a room seen through the glass: a back wall 2.6 m in, ceiling, floor and side walls found by the
    // same sight-line slide as the reveals, a lamp, dark furniture low down, and a drawn curtain that glows evenly on some.
    // Homes are mostly warm, a few white or lit by a television; offices are cool and light up a floor at a time.
    // Fewer rooms are lit as the night gets late (uLate).
    if (isDoor + isShop > .5) { facadeEm = (doorEm + shopEm) * uNight; facadeEm += col * vec3(1.0, .72, .42) * .16 * uNight * uNight * exp(-v / 4.5) * (1.0 - glassAmt); }
    else if (uNight > 0.01) {
      bool office = (st == 6 || lm) && !(tv == 11 && (sfl & 4) != 0);
      float litP = office ? mix(.44, .13, uLate) : mix(.50, .11, uLate);
      float eid = len < 9.0 ? floor(vNrm.x * 127.0 + .5) * 1.3 + floor(vNrm.z * 127.0 + .5) * 2.9 : 0.0; // a round wall is many short pieces, each counting its bays from nought: tell them apart
      float rh = h2(vec2(ci * 1.7 + seed * 57.0 + eid, fi * 2.3 + seed * 11.0));
      if (office) rh = mix(rh, h1(fi * 7.3 + seed * 5.0), .65);
      float on = step(rh, litP), k1 = h1(rh * 91.0 + seed), k2 = h1(rh * 47.0 + 9.0);
      vec3 tone = office ? mix(vec3(.84,.92,1.), vec3(1.,.94,.82), k1 * .5) : k1 < .62 ? vec3(1., .72, .40) : k1 < .84 ? vec3(1., .87, .66) : k1 < .94 ? vec3(.86, .93, 1.) : vec3(.42, .60, 1.);
      float flick = (!office && k1 >= .94) ? 0.5 + 0.5 * h1(floor(uTime * 2.5) + rh * 20.0) : 1.0; // a television
      vec2 cellM = vec2(cu, fh), qr = vec2(fu, fv) + po * (office ? 4.0 : 2.6) / cellM * (1.0 - lod);
      vec3 room;
      if (qr.y > .95) room = tone * (office ? 0.9 + 0.9 * step(.55, fract(qr.x * cu / 1.2 + k2)) : 1.15); // ceiling; offices show their rows of fittings
      else if (qr.y < .03) room = tone * .26;
      else if (!office && (qr.x < .0 || qr.x > 1.0)) room = tone * .6;
      else {
        room = tone * mix(.46, .92, smoothstep(.0, 1.0, qr.y)); // the wall is brightest near the lamp
        float fx = fract(qr.x), furn = step(qr.y, .16 + .26 * h2(vec2(floor(fx * 3.0) + ci * 7.0, fi + seed)));
        float pic = boxAA(vec2(fx, qr.y), vec4(.56 + .2 * k2, .74 + .2 * k2, .52, .72), fw * 2.0) * step(.5, k1) * (office ? 0.0 : 1.0);
        room *= mix(1.0, office ? .62 : .34, furn); room = mix(room, room * vec3(.55, .6, .7), pic);
      }
      vec2 lp = (qr - vec2(.5 + .3 * (k2 - .5), .84)) * vec2(cu / fh, 1.0);
      if (!office) room += tone * exp(-dot(lp, lp) * 46.0) * 1.5; // the lamp itself
      float cur = office ? 0.0 : step(.6, h2(vec2(ci * 3.1 + seed * 71.0, fi * 1.7)));
      vec3 lit = mix(room, tone * (.5 + .1 * sin(fu * cu * 24.0)), cur * .88) * (office ? 0.3 + 0.3 * k2 : 0.4 + 0.5 * k2) * flick;
      // the stair landing of an apartment block stays lit on every floor, pale and dim
      if (!office && floors >= 3.0 && (st == 0 || st == 3 || st == 4 || st == 5) && h1(seed * 29.0) < .6 && ncol >= 3.0 && ci == floor(h1(seed * 13.7) * ncol)) { on = 1.0; lit = vec3(.80, .92, .86) * .42; }
      vec3 farEm = (office ? vec3(.88, .94, 1.) : vec3(1., .78, .5)) * litP * coverage * (tv == 11 ? .30 : .62);
      if (lod > .02 && tv != 9) { float gl = exp2(ceil(log2(max(1.0, max(fw.x, fw.y) * 1.6)))); vec2 gq = floor(vec2(ci, fi) / gl); if (len < cu * gl * 2.0) { vec2 gp = floor(vPosW.xz / (cu * gl)); gq.x = gp.x + gp.y * 31.0; } /* short pieces: groups by place, or the whole wall falls into one */ float gr = h2(gq * 1.37 + seed * 41.0), gn = step(gr, .08 + litP * .5); // far off, groups of rooms stay lit or dark instead of the whole wall glowing evenly
        farEm = farEm * .22 + (office ? mix(vec3(.84,.92,1.), vec3(1.,.93,.80), h1(gr * 31.0)) : mix(vec3(1.,.70,.38), vec3(1.,.88,.68), h1(gr * 31.0))) * gn * min(1.0, coverage * 1.5) * (.30 + .36 * h1(gr * 77.0)); col *= mix(1.0, .5, lod * uNight); }
      if (tv == 11 && office) farEm *= mix(step(h1(fi * 7.3 + seed * 5.0), litP) * .8 / max(litP, .1) + .1, .7, smoothstep(0.22, 0.6, fw.y)); // seen along the wall a tower still shows which floors are lit
      facadeEm = mix(on * lit * glassAmt, farEm, lod) * uNight * (office ? uNight : 1.0);
      if (!lm) facadeEm += col * vec3(1.0, .72, .42) * .16 * uNight * uNight * exp(-v / 4.5) * (1.0 - glassAmt); // the street lamps on the lower walls
    }
  }
  if (uAge > 0.5) col = ageColor(vYear) * (vWall.y < 0.0 ? 0.9 : 1.0);
  if (uEst > 0.5 && estH) col = mix(col, vec3(.89,.6,.36), .75);
  #ifdef STANDARD
  col = pow(clamp(col, 0.0, 1.2), vec3(2.0)); // the tones above are written as seen on a screen; the light works on the real ones
  #endif
  diffuseColor.rgb = col;
}
`;
const facadeMat = new Lit({ flatShading: true, side: THREE.DoubleSide }); facadeMat.lampOff = true; // walls: see the shader below
facadeMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, facadeUniforms, matU);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${FACADE_VERT_PARS}\nattribute float aYear; varying float vYear;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvWall = aWall; vNrm = aNrm; vDoor = aDoor; vInfo = aInfo; vTint = aTint; vYear = aYear; vPosW = (modelMatrix * vec4(position, 1.0)).xyz;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FACADE_FRAG_PARS}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${FACADE_FRAG_MAIN}`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (dot(fcN, fcN) > 0.5) normal = normalize((viewMatrix * vec4(fcN, 0.0)).xyz);')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(fcRough, 0.06, 1.0);')
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      if (fcGlass > 0.0) { // glass mirrors the sky above the houses across the street, and their dark fronts below it
        vec3 Rw = reflect(normalize(vPosW - cameraPosition), fcN); float az = atan(Rw.z, Rw.x) * 9.0, line = 0.10 + 0.26 * mH(vec2(floor(az), floor(vPosW.x / 40.0) + floor(vPosW.z / 40.0))) - vPosW.y * 0.006;
        material.specularColor = mix(material.specularColor, vec3(0.17) * mix(0.22, 1.0, smoothstep(line - 0.02, line + 0.02, Rw.y)), fcGlass); }`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += facadeEm;
      #ifndef STANDARD
      { float fr = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0); totalEmissiveRadiance += uSky * fr * glassAmt * 0.35 * (1.0 - uNight * .7); }
      #endif`)
    .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, phRoof.rgb, phRoof.a);');
};
const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });

const TILE = 900;
const tileKey = (x, y) => `${Math.floor(x / TILE)},${Math.floor(y / TILE)}`;
const tiles = new Map(); // key -> {cx, cy, buildings: [], trees: []}
const getTile = (x, y) => { const k = tileKey(x, y); let t = tiles.get(k); if (!t) { t = { k, cx: (Math.floor(x / TILE) + 0.5) * TILE, cy: (Math.floor(y / TILE) + 0.5) * TILE, buildings: [], trees: [], meshes: [], treeMeshes: [] }; tiles.set(k, t); } return t; };
// ---- the drawn asphalt, as geometry (needed here already: a footprint lying on the carriageway is not a building)
const ACELL = 16, agrid = new Map();
for (const rd of R.list) {
  if (rd.i % 2400 === 0) await tick();
  const c = rcls(rd); if (!DRIVE.has(c) || (rd.flags & 4)) continue; const hw = rd.w / 2, P = rd.pts;
  for (let i = 0; i < P.length - 1; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1], seg = [ax, ay, bx, by, hw];
    for (let cx = Math.floor((Math.min(ax, bx) - hw) / ACELL); cx <= Math.floor((Math.max(ax, bx) + hw) / ACELL); cx++) for (let cy = Math.floor((Math.min(ay, by) - hw) / ACELL); cy <= Math.floor((Math.max(ay, by) + hw) / ACELL); cy++) { const k = cx * 100003 + cy; let a = agrid.get(k); if (!a) agrid.set(k, (a = [])); a.push(seg); } }
}
for (let i = 0, P = BR.tube; i + 1 < P.length; i++) { const seg = [...P[i], ...P[i + 1], 3.25]; for (let cx = Math.floor((P[i][0] - 3.3) / ACELL); cx <= Math.floor((P[i + 1][0] + 3.3) / ACELL); cx++) for (let cy = Math.floor((P[i][1] - 3.3) / ACELL); cy <= Math.floor((P[i + 1][1] + 3.3) / ACELL); cy++) { const k = cx * 100003 + cy; let a = agrid.get(k); if (!a) agrid.set(k, (a = [])); a.push(seg); } } // the lanes of the tunnel under Pinhas Rosen
const roadGap = roadClearance(agrid, ACELL);
function roadDepth(x, y) { // metres inside the asphalt (negative = outside, by that much)
  let best = -99; for (const [ax, ay, bx, by, hw] of agrid.get(Math.floor(x / ACELL) * 100003 + Math.floor(y / ACELL)) || []) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-6, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), d = hw - Math.hypot(x - ax - dx * t, y - ay - dy * t); if (d > best) best = d; }
  return best;
}
let buildingsOnRoad = 0, shelterFootprints = 0, buildingsOffGround = 0;
const ringHas = (r, x, y) => { let c = false; for (let i = 0, n = r.length / 2; i < n; i++) { const j = (i + 1) % n, ay = r[i * 2 + 1], by = r[j * 2 + 1]; if ((ay > y) !== (by > y) && x < r[i * 2] + (r[j * 2] - r[i * 2]) * (y - ay) / (by - ay)) c = !c; } return c; };
const BLOOM = (() => { const a = D.areas.find((q) => q.k === 'stadium' && /בלומפילד/.test(q.n || '')); if (!a) return null; const r = a.r[0];
  const p = D.areas.filter((q) => q.k === 'pitch' && q.r[0].length === 8).map((q) => q.r[0]).find((q) => ringHas(r, (q[0] + q[4]) / 2, (q[1] + q[5]) / 2)); return p ? { r, pitch: p } : null; })();
const bloomOutline = BLOOM_OUT.flat();
const rawStops = new Map(); for (const [x, y] of M.stops) { const k = Math.floor(x / 32) * 100003 + Math.floor(y / 32); let a = rawStops.get(k); if (!a) rawStops.set(k, (a = [])); a.push([x, y]); }
const stopWithin = (x, y, r) => { const cx = Math.floor(x / 32), cy = Math.floor(y / 32); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [px, py] of rawStops.get((cx + i) * 100003 + cy + j) || []) if (Math.hypot(px - x, py - y) < r) return true; return false; };
const fgrid = new Map(); // every drawn footprint, low ones included: nothing on the street may stand inside one
const BCELL = 50, bgrid = new Map();
for (const b of B.list) {
  if (b.i % 650 === 0) await tick();
  const p = KD.ring(b, ptsOf(b, B.coords)); b.pts = p;
  let cx = 0, cy = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of p) { cx += q[0]; cy += q[1]; x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
  b.cx = cx / p.length; b.cy = cy / p.length; b.bb = [x0, y0, x1, y1];
  b.hidden = D.furnInfo.hide.some(([hx, hy]) => Math.abs(hx - b.cx) < 2.5 && Math.abs(hy - b.cy) < 2.5); // the survey's solid block for a sculpture that furniture.js builds in its own form: not drawn, its ground stays taken
  if (COAST.building(b) || FIX.building(b)) { b.onRoad = true; continue; } // a parasol, a rock, a pier: not a building
  if (b.dup) { b.onRoad = true; continue; } // drawn twice: the municipal outline stays
  if (BLOOM && (ringHas(BLOOM.r, b.cx, b.cy) || ringHas(bloomOutline, b.cx, b.cy))) { // Bloomfield Stadium is surveyed as one solid block: the block is not drawn, a stadium is built in its place below
    if (x1 - x0 > 120) { BLOOM.b = b; b.pts = BLOOM_OUT.map((q) => q.slice()); x0 = y0 = Infinity; x1 = y1 = -Infinity; for (const q of b.pts) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } b.bb = [x0, y0, x1, y1]; } else { b.onRoad = true; continue; } } // the outline of the aerial photograph keeps trees and street furniture out
  { // survey leftovers such as hoardings, awnings and site huts sometimes sit on the carriageway: nothing is built in a traffic lane
    let on = roadDepth(b.cx, b.cy) > 0.3 ? 1 : 0; for (const q of p) if (roadDepth(q[0], q[1]) > 0.3) on++;
    if (on / (p.length + 1) >= 0.6 && !b.name) { b.onRoad = true; buildingsOnRoad++; continue; } }
  { // the survey draws a bus shelter as a tiny building; the stop gets its own shelter, so that box would stand beside or inside it
    let A = 0; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; A += a[0] * c[1] - c[0] * a[1]; }
    if (Math.abs(A) / 2 < 32 && b.h <= 4.6 && !b.name && stopWithin(b.cx, b.cy, 16) && roadDepth(b.cx, b.cy) > -7) { b.onRoad = true; shelterFootprints++; continue; }
    // nor does a box stand in a pond, a fountain or a pool, a hut in the middle of a sports pitch, or a floodlight mast drawn as a 13 m pillar
    if (!b.name && !b.lm) { A = Math.abs(A) / 2; let w = groundKind(b.cx, b.cy) === 'water' ? 1 : 0, pc = groundKind(b.cx, b.cy) === 'pitch' ? 1 : 0; for (const q of p) { const k = groundKind(q[0], q[1]); if (k === 'water') w++; else if (k === 'pitch') pc++; }
      if (w / (p.length + 1) >= 0.5 || (pc / (p.length + 1) >= 0.6 && A < 45) || (A < 14 && b.h >= 9)) { b.onRoad = true; buildingsOffGround++; continue; } } }
  getTile(b.cx, b.cy).buildings.push(b);
  for (let gx2 = Math.floor(x0 / BCELL); gx2 <= Math.floor(x1 / BCELL); gx2++) for (let gy2 = Math.floor(y0 / BCELL); gy2 <= Math.floor(y1 / BCELL); gy2++) { const k = gx2 * 100003 + gy2; let a = fgrid.get(k); if (!a) fgrid.set(k, (a = [])); a.push(b); }
  if (b.h > 4 && b.style !== 10) for (let gx2 = Math.floor(x0 / BCELL); gx2 <= Math.floor(x1 / BCELL); gx2++) for (let gy2 = Math.floor(y0 / BCELL); gy2 <= Math.floor(y1 / BCELL); gy2++) { const k = gx2 * 100003 + gy2; let a = bgrid.get(k); if (!a) bgrid.set(k, (a = [])); a.push(b); }
}
function inFootprint(x, y) { // inside any drawn building, whatever its height
  for (const b of fgrid.get(Math.floor(x / BCELL) * 100003 + Math.floor(y / BCELL)) || []) {
    if (x < b.bb[0] || x > b.bb[2] || y < b.bb[1] || y > b.bb[3]) continue; const p = b.pts; let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; }
    if (c) return true; }
  return false;
}
function buildingAt(x, y) { // the building whose footprint contains a point (or the nearest within 12 m)
  let best = null, bd = 12;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const b of bgrid.get((Math.floor(x / BCELL) + dx) * 100003 + Math.floor(y / BCELL) + dy) || []) {
    const p = b.pts; let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; }
    if (c) return b; const d = Math.hypot(b.cx - x, b.cy - y) - Math.sqrt(Math.abs(signedArea(p))) / 2; if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function underBuilding(x, y) { // a bus inside a terminal or a passage under a building is hidden from view
  const a = bgrid.get(Math.floor(x / BCELL) * 100003 + Math.floor(y / BCELL)); if (!a) return false;
  for (const b of a) {
    if (x < b.bb[0] || x > b.bb[2] || y < b.bb[1] || y > b.bb[3]) continue;
    const p = b.pts; let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; }
    if (c) return true;
  }
  return false;
}

const roofFixtures = { heaters: [], rooms: [] }, rkTile = (b) => roofC[b.i * 4 + 3] !== 1; // tiled roofs carry no tanks or machine rooms
await tick();
// ---- volumes: a building is one extrusion, or several (OSM 3D parts, a tower crown), each with its own colour and facade variant
const VAR = { GLASS: 1, DIAGRID: 2, WHITEGRID: 3, BANDS: 4, FRAME: 5, SOLID: 6, PIERS: 7, CONCRETE: 8, PLASTER: 9, RAINBOW: 10 };
const inPolyPt = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const insetRing = (p, k) => { let cx = 0, cy = 0; for (const q of p) { cx += q[0]; cy += q[1]; } cx /= p.length; cy /= p.length; return p.map((q) => [cx + (q[0] - cx) * k, cy + (q[1] - cy) * k]); };
const lmExtras = [], lmLog = [];
{
  // 1. OSM building parts replace the single extrusion where they cover most of the footprint
  const byB = new Map();
  let partIndex = 0;
  for (const P of D.parts) {
    if (++partIndex % 500 === 0) await tick();
    const [y0, y1, r, g, bl, glass] = P, pts = []; for (let i = 7; i < P.length; i += 2) pts.push([P[i], P[i + 1]]);
    if (signedArea(pts) < 0) pts.reverse();
    let cx = 0, cy = 0; for (const q of pts) { cx += q[0]; cy += q[1]; } cx /= pts.length; cy /= pts.length;
    let host = null; for (const b of bgrid.get(Math.floor(cx / BCELL) * 100003 + Math.floor(cy / BCELL)) || []) if (cx >= b.bb[0] && cx <= b.bb[2] && cy >= b.bb[1] && cy <= b.bb[3] && inPolyPt(cx, cy, b.pts)) { host = b; break; }
    if (!host || (host.listed && host.listed.make)) continue; // a listed house drawn from photographs keeps that drawing
    if (y0 < 1 && y1 < host.h * 0.6 && (bgrid.get(Math.floor(cx / BCELL) * 100003 + Math.floor(cy / BCELL)) || []).some((b) => b !== host && Math.abs(Math.abs(signedArea(b.pts)) / Math.abs(signedArea(pts)) - 1) < 0.1 && inPolyPt(cx, cy, b.pts))) continue; // the base under a tower has a record of its own
    if (!byB.has(host)) byB.set(host, []); byB.get(host).push({ pts, y0, y1, rgb: r ? [r, g, bl] : null, glass });
  }
  let nb = 0, np = 0;
  for (const [b, parts] of byB) {
    if (++partIndex % 40 === 0) await tick();
    const [x0, y0, x1, y1] = b.bb, step = Math.max(1.5, Math.sqrt((x1 - x0) * (y1 - y0)) / 14); let inside = 0, cov = 0;
    for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) if (inPolyPt(x, y, b.pts)) { inside++; if (parts.some((q) => q.y0 < 4 && inPolyPt(x, y, q.pts))) cov++; }
    if (!inside || cov / inside < 0.55) continue; // parts model only a corner of it: keep the surveyed block
    const top = Math.max(...parts.map((q) => q.y1)), est = b.flags & 16, k = !est && b.h > 12 && top > 6 && b.h / top > 0.75 && b.h / top < 1.35 ? b.h / top : 1; // heights follow the municipal survey where it measured
    if (est) b.h = top;
    for (const q of parts) if (q.rgb && Math.max(...q.rgb) < 70) q.rgb = q.rgb.map((v) => 62 + v * 0.5); // glass mapped as plain black still reflects the sky
    b.vols = parts.map((q) => { const bluish = q.rgb && q.rgb[2] > q.rgb[0] + 18; return { pts: q.pts, y0: q.y0 * k, y1: q.y1 * k, tint: q.rgb || [0, 0, 0], variant: q.glass || (b.style === 6 && (bluish || !q.rgb)) ? VAR.GLASS : q.rgb ? VAR.PLASTER : 0, wrap: true }; });
    nb++; np += parts.length;
  }
  M.counts.partBuildings = nb; M.counts.parts = np;
  await tick();
  // 2. landmarks: the real facade of buildings people recognise (looked up by position; colours and patterns from photographs)
  const at = (lat, lon) => [(lon - M.origin[0]) * M.k[0], (lat - M.origin[1]) * M.k[1]];
  const near = (lat, lon, R, minH) => { const [x, y] = at(lat, lon); return B.list.filter((b) => b.pts && b.h >= minH && Math.hypot(b.cx - x, b.cy - y) < R).sort((a, c) => c.h - a.h); };
  const dress = (b, variant, tint, name, opt = {}) => {
    if (!b) return; b.lm = name;
    if (b.vols) for (const v of b.vols) { v.variant = variant; v.tint = tint; v.wrap = opt.wrap ?? true; }
    else b.vols = [{ pts: b.pts, y0: 0, y1: Math.max(2.2, b.h), variant, tint, wrap: opt.wrap ?? true }];
    lmLog.push({ name, h: Math.round(b.h), x: Math.round(b.cx), y: Math.round(b.cy), vols: b.vols.length });
  };
  for (const [i, [low, top, k]] of Object.entries(D.towers)) { const b = B.list[i]; if (!b || b.vols || !b.pts || b.listed) continue; b.h = top; b.vols = [{ pts: b.pts, y0: 0, y1: low, variant: 0, tint: [0, 0, 0], wrap: false }, { pts: insetRing(b.pts, k), y0: low, y1: top, variant: 0, tint: [0, 0, 0], wrap: false }]; } // a tower standing on a wider low base
  const byId = (i, variant, tint, name, opt) => { const b = B.list[i]; if (b && b.pts && !b.lm) dress(b, variant, tint, name, opt); };
  byId(41307, VAR.CONCRETE, [204, 194, 172], 'Hilton Tel Aviv', { wrap: false });
  byId(42727, VAR.BANDS, [222, 214, 200], 'David InterContinental');
  byId(41227, VAR.CONCRETE, [214, 204, 184], 'Dan Panorama', { wrap: false });
  byId(41151, VAR.BANDS, [232, 228, 216], 'Sheraton Tel Aviv');
  byId(20887, VAR.BANDS, [226, 220, 206], 'Renaissance Hotel');
  byId(19162, VAR.BANDS, [196, 172, 140], 'Herods Hotel');
  byId(16374, VAR.BANDS, [212, 196, 168], 'Carlton Hotel');
  byId(45350, VAR.RAINBOW, [240, 240, 238], 'Dan Tel Aviv', { wrap: false });
  byId(41689, VAR.BANDS, [230, 226, 218], 'Pninat HaYam');
  byId(34829, VAR.PIERS, [52, 70, 78], 'Kirya Tower');
  // positions are the named buildings in OpenStreetMap
  await tick();
  for (const b of near(32.0744, 34.7919, 110, 140).slice(0, 4)) dress(b, VAR.WHITEGRID, [84, 112, 140], 'Azrieli Center');
  for (const b of near(32.0721, 34.7889, 50, 150)) dress(b, VAR.GLASS, [150, 170, 188], 'Azrieli Sarona');
  for (const b of near(32.0643, 34.7696, 60, 90).slice(0, 1)) dress(b, VAR.BANDS, [224, 212, 184], 'Shalom Meir Tower', { wrap: false });
  for (const b of near(32.0727, 34.7959, 50, 60).slice(0, 1)) dress(b, VAR.BANDS, [236, 237, 238], 'ToHa');
  for (const b of near(32.0632, 34.7734, 45, 100).slice(0, 1)) dress(b, VAR.FRAME, [132, 148, 146], 'Meier on Rothschild', { wrap: false });
  for (const b of near(32.0835, 34.8037, 60, 60).slice(0, 2)) dress(b, VAR.PIERS, [56, 100, 162], 'Moshe Aviv Tower');
  for (const b of near(32.0700, 34.7942, 40, 120).slice(0, 1)) dress(b, VAR.GLASS, [48, 84, 124], 'Electra Tower');
  for (const [la, lo] of [[32.0689, 34.7939], [32.0684, 34.7938]]) for (const b of near(la, lo, 30, 120).slice(0, 1)) if (!b.lm) dress(b, VAR.BANDS, [176, 184, 190], 'Alon Towers');
  // more of the skyline and the civic buildings (positions: named buildings in OpenStreetMap)
  const one = (la, lo, R, minH, variant, tint, name, opt) => { for (const b of near(la, lo, R, minH).slice(0, 1)) if (!b.lm) dress(b, variant, tint, name, opt); };
  one(32.0818, 34.7804, 60, 35, VAR.CONCRETE, [198, 192, 180], 'Tel Aviv City Hall', { wrap: false });
  one(32.0727, 34.7791, 50, 12, VAR.SOLID, [243, 243, 240], 'Habima Theatre');
  one(32.0735, 34.7799, 50, 10, VAR.BANDS, [216, 210, 198], 'Culture Palace', { wrap: false });
  one(32.0764, 34.7848, 60, 12, VAR.CONCRETE, [214, 198, 168], 'Performing Arts Center');
  one(32.0558, 34.7799, 90, 15, VAR.SOLID, [176, 172, 164], 'Central Bus Station');
  one(32.0597, 34.7668, 40, 100, VAR.BANDS, [214, 206, 188], 'Neve Tzedek Tower');
  one(32.0879, 34.7972, 35, 100, VAR.GLASS, [82, 112, 124], 'W Tower'); one(32.0875, 34.7977, 35, 100, VAR.GLASS, [82, 112, 124], 'W Prime');
  one(32.0850, 34.8017, 40, 100, VAR.GLASS, [70, 110, 150], 'Sapir Tower'); one(32.0845, 34.7995, 40, 100, VAR.GLASS, [84, 128, 168], 'Leonardo City Tower');
  one(32.0839, 34.8022, 35, 70, VAR.FRAME, [70, 96, 120], 'Diamond Tower', { wrap: false });
  for (const [la, lo] of [[32.0726, 34.7857], [32.0721, 34.7857], [32.0717, 34.7857]]) one(la, lo, 24, 120, VAR.GLASS, [88, 114, 130], 'BSR Sarona');
  for (const [la, lo] of [[32.0802, 34.7965], [32.0799, 34.7963]]) one(la, lo, 24, 100, VAR.BANDS, [236, 234, 228], 'Youth Towers');
  one(32.0639, 34.7799, 35, 90, VAR.GLASS, [62, 92, 122], 'Levinstein Tower');
  one(32.0618, 34.7706, 35, 80, VAR.CONCRETE, [206, 200, 188], 'Discount Bank Tower', { wrap: false });
  one(32.0634, 34.7693, 30, 80, VAR.GLASS, [96, 84, 72], 'Africa Israel Tower');
  one(32.0631, 34.7689, 30, 90, VAR.GLASS, [72, 86, 98], 'Rothschild 1');
  one(32.0645, 34.7703, 35, 40, VAR.GLASS, [92, 132, 152], 'Tel Aviv Stock Exchange');
  one(32.0826, 34.7800, 35, 70, VAR.BANDS, [226, 218, 198], 'Gan HaIr Tower');
  one(32.0786, 34.7870, 35, 70, VAR.GLASS, [74, 100, 118], 'Museum Tower');
  one(32.0617, 34.7882, 35, 110, VAR.GLASS, [70, 104, 132], 'Adgar 360');
  if (BLOOM && BLOOM.b) { BLOOM.b.lm = 'Bloomfield Stadium'; BLOOM.b.vols = []; }
  if (BLOOM && BLOOM.b) BLOOM.build = () => { // ---- Bloomfield Stadium (built at the end of start-up, when the shared helpers exist): the open bowl, the folded shell and the two arches are in bloomfield.js
    const q = BLOOM.pitch, P = [0, 1, 2, 3].map((i) => [q[i * 2], q[i * 2 + 1]]), cx = (P[0][0] + P[2][0]) / 2, cy = (P[0][1] + P[2][1]) / 2;
    let e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1]], e2 = [P[3][0] - P[0][0], P[3][1] - P[0][1]]; if (Math.hypot(...e1) < Math.hypot(...e2)) [e1, e2] = [e2, e1];
    const L1 = Math.hypot(...e1), ux = e1[0] / L1, uy = e1[1] / L1, vx = -uy, vy = ux, A = 52.5 + 8, Bh = 34 + 7; // the long axis of the pitch, and the edge of the stands around a 105 x 68 m pitch
    const g = stadium({ cx, cy, ux, uy, A, Bh }); // bloomfield.js
    const bowl = new THREE.Mesh(g, new Lit({ vertexColors: true, side: THREE.DoubleSide, flatShading: true })); bowl.castShadow = bowl.receiveShadow = true; world.add(bowl);
    // the pitch: mown in bands, marked out, with a strip of track round it
    const tex = canvasTex(1024, Math.round(1024 * Bh / A), (x, w, h) => { const S = w / (2 * A), X = (m) => w / 2 + m * S, Y = (m) => h / 2 + m * S;
      x.fillStyle = '#5d6660'; x.fillRect(0, 0, w, h); x.fillStyle = '#4f8f45'; x.fillRect(X(-56.5), Y(-38), 113 * S, 76 * S);
      for (let k = 0; k < 18; k++) { x.fillStyle = k % 2 ? '#4a9142' : '#57a04b'; x.fillRect(X(-52.5 + k * 105 / 18), Y(-34), 105 / 18 * S + 1, 68 * S); }
      x.strokeStyle = 'rgba(255,255,255,0.92)'; x.lineWidth = Math.max(1.5, 0.14 * S); x.strokeRect(X(-52.5), Y(-34), 105 * S, 68 * S);
      x.beginPath(); x.moveTo(X(0), Y(-34)); x.lineTo(X(0), Y(34)); x.stroke(); x.beginPath(); x.arc(X(0), Y(0), 9.15 * S, 0, 7); x.stroke();
      for (const sd of [-1, 1]) { x.strokeRect(Math.min(X(sd * 52.5), X(sd * 36)), Y(-20.16), 16.5 * S, 40.32 * S); x.strokeRect(Math.min(X(sd * 52.5), X(sd * 47)), Y(-9.16), 5.5 * S, 18.32 * S); x.beginPath(); x.arc(X(sd * 41.5), Y(0), 9.15 * S, sd > 0 ? Math.PI * 0.705 : -Math.PI * 0.295, sd > 0 ? Math.PI * 1.295 : Math.PI * 0.295); x.stroke(); } });
    const pg = new THREE.BufferGeometry(), c4 = [[-A, -Bh], [A, -Bh], [A, Bh], [-A, Bh]].map(([a, b2]) => [cx + ux * a + vx * b2, 0.08, -(cy + uy * a + vy * b2)]);
    pg.setAttribute('position', new THREE.Float32BufferAttribute([...c4[0], ...c4[1], ...c4[2], ...c4[0], ...c4[2], ...c4[3]], 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); pg.computeVertexNormals();
    const pm = new THREE.Mesh(pg, new Lit({ map: tex, side: THREE.DoubleSide })); pm.receiveShadow = true; world.add(pm);
    for (const sd of [-1, 1]) { const gx = cx + ux * sd * 52.5, gy = cy + uy * sd * 52.5, yaw = Math.atan2(uy, ux); // goals
      const goal = new THREE.Mesh(mergeGeometries([colored(boxAt(0.12, 2.44, 0.12, 0, 0, -3.66), 0xffffff), colored(boxAt(0.12, 2.44, 0.12, 0, 0, 3.66), 0xffffff), colored(boxAt(0.12, 0.12, 7.44, 0, 2.44, 0), 0xffffff), colored(boxAt(0.04, 2.3, 7.3, sd * 1.8, 0, 0), 0xdfe4e6)]), new Lit({ vertexColors: true })); goal.position.set(gx, 0.08, -gy); goal.rotation.y = yaw; world.add(goal); }
  };
  // buildings whose surveyed height is that of a tower on top of a lower body
  const lower = (b, frac, tint, name) => { b.lm = name; b.vols = [{ pts: b.pts, y0: 0, y1: Math.max(4, b.h * frac), variant: VAR.SOLID, tint, wrap: true }]; lmLog.push({ name, h: Math.round(b.h), x: Math.round(b.cx), y: Math.round(b.cy), vols: 1 }); };
  const edgePt = (b, dx, dy, k) => { let best = b.pts[0], bs = -1e9; for (const q of b.pts) { const sc = (q[0] - b.cx) * dx + (q[1] - b.cy) * dy; if (sc > bs) { bs = sc; best = q; } } return [b.cx + (best[0] - b.cx) * k, b.cy + (best[1] - b.cy) * k]; };
  await tick();
  for (const b of near(32.1055, 34.7789, 40, 120).slice(0, 1)) { b.lm = 'Reading chimney'; b.vols = []; lmExtras.push({ kind: 'chimney', x: b.cx, y: b.cy, h: b.h }); lmLog.push({ name: b.lm, h: Math.round(b.h), x: Math.round(b.cx), y: Math.round(b.cy), vols: 0 }); }
  for (const b of B.list.filter((q) => q.i === 5397)) { b.lm = 'Mahmoudiya Mosque'; b.vols = [{ pts: b.pts, y0: 0, y1: 7.5, variant: VAR.SOLID, tint: [214, 196, 162], wrap: true }]; lmExtras.push({ kind: 'dome', x: -3595.5, y: -3609, h: 7.5, r: 4.6, color: 0xe6e0d2 }, { kind: 'dome', x: -3582.5, y: -3612, h: 7.5, r: 4.6, color: 0xe6e0d2 }, { kind: 'minaret', x: -3602.5, y: -3612, h: 30, color: 0xd9c8a4 }); lmLog.push({ name: b.lm, h: 30, x: Math.round(b.cx), y: Math.round(b.cy), vols: 1 }); }
  for (const b of B.list) if (Math.hypot(b.cx + 3511, b.cy + 3600) < 6 && b.pts && b.pts.length < 9) { b.lm = 'Jaffa Clock Tower'; b.vols = []; } // the survey's stand-ins for the tower drawn next
  lmLog.push({ name: 'Jaffa Clock Tower', h: 27, x: -3511, y: -3600, vols: 0 });
  await tick();
  for (const b of near(32.0663, 34.7633, 30, 3).slice(0, 1)) { b.lm = 'Hassan Bek Mosque'; b.vols = [{ pts: b.pts, y0: 0, y1: 8, variant: VAR.SOLID, tint: [203, 180, 140], wrap: true }]; const [x, y] = edgePt(b, -0.7, 0.7, 0.85); lmExtras.push({ kind: 'minaret', x, y, h: 37, color: 0xc9b083 }, { kind: 'dome', x: b.cx, y: b.cy, h: 8, r: 4.4, color: 0xf0eee8 }); lmLog.push({ name: b.lm, h: 37, x: Math.round(b.cx), y: Math.round(b.cy), vols: 1 }); }
  lmExtras.push({ kind: 'fountain', x: -1819.2, y: -1056.2 }); // Dizengoff Square
  { const [x, y] = at(32.1035, 34.7771); lmExtras.push({ kind: 'lighthouse', x, y, h: 17 }); } // Reading lighthouse
  // Tel Aviv Port: the big sheds become hangars with pitched roofs; the carousel gets its tent
  const PORT = [-2175, -1742, 775, 1580];
  for (const b of B.list) {
    if (!b.pts || b.lm || b.cx < PORT[0] || b.cx > PORT[1] || b.cy < PORT[2] || b.cy > PORT[3]) continue;
    const A = Math.abs(signedArea(b.pts)); if (A < 220 || b.h > 18 || b.h < 3) continue;
    const hw = Math.min(b.h, 9); b.lm = 'Port hangar'; b.vols = [{ pts: b.pts, y0: 0, y1: hw, variant: VAR.SOLID, tint: [233, 231, 225], wrap: true }];
    lmExtras.push({ kind: 'gable', i: b.i, pts: b.pts, h: hw, seed: (b.i * 0.6180339) % 1 });
  }
  { const [x, y] = at(32.0991, 34.7733); for (const b of near(32.0991, 34.7733, 18, 0).slice(0, 1)) { b.lm = 'Carousel'; b.vols = []; } lmExtras.push({ kind: 'carousel', x, y }); }
}
// 3. towers and civic buildings described in tw.json and civic.js
await tick();
const twTab = skinTable(D.tw), twList = applyTowers(D.tw, B.list, lmLog, twTab, { skip: (b) => b.cx > -1050 && b.cx < 150 && b.cy > -2350 && b.cy < -1250 }); facadeUniforms.uTw.value = twTab.texture();
applyCivic(B.list, lmLog, lmExtras, VAR);
for (const i of [35212, 40624]) B.list[i].vols = []; // Holon Junction's canopies and an antenna mast: drawn by bridges.js, not as solid blocks
const roofC = new Uint8Array(D.roofc), shopHosts = new Set([...D.shops.map((s) => s[4]), ...D.fronts.b.map((s) => s[0]), ...D.fronts.n.map((s) => s[4])]); for (const b of B.list) if (/^(super|retail|mall)$/.test(b.kind) && !shopHosts.has(b.i)) { shopHosts.add(b.i); D.fronts.b.push([b.i, b.kind === 'super' ? 'GGGGGG' : b.kind === 'mall' ? 'WWPCJWLW' : 'KWLG']); }
shapeKirya({ B, VAR, log: lmLog, roofC }); // Landmark, Sarona, Azrieli
await tick();
const HUTS = prepareHuts(D.furnInfo.huts, B.list, roadGap); // kiosks, transformer rooms, guard huts: huts.js builds them
await tick();
await dressKinds(KD, { yieldBatch: tick, list: B.list, tab: twTab, roofC, shops: shopHosts, roadDepth }); facadeUniforms.uTw.value = twTab.texture();
await tick();
const IBN = [], WALKS = [], SERVED = [], MKT = new Set([6739, 6740, 831, 2987, 2988, 2989, 2990, 2991, 4301, 4302, 6134, 17641, 21952]); for (const [ri, r] of R.list.entries()) { const nm = r.name && M.streets[r.name - 1], w = rcls(r) === 'pedestrian'; const sv = MKT.has(ri) || nm === 'הכרמל' && w || nm === 'לוינסקי' && r.pts && r.pts[0][0] > -2400 && r.pts[0][0] < -1840; if (!r.pts || !w && !sv && nm !== 'אבן גבירול') continue; for (let i = 0; i + 1 < r.pts.length; i++) { const [ax, ay] = r.pts[i], [bx, by] = r.pts[i + 1], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4)); for (let k = 0; k <= m; k++) { const q = [ax + (bx - ax) * k / m, ay + (by - ay) * k / m]; if (sv) SERVED.push(q); if (w) WALKS.push(q); else if (!sv) IBN.push(q); } } }
for (const b of B.list) if (b.pts && b.pts.length > 2 && signedArea(b.pts) < 0) b.pts.reverse();
await tick();
let arcades = 0;
for (let i = 0; i < B.list.length; i += 1000) {
  arcades += planArcades(B.list.slice(i, i + 1000), b => ST.arcade(b), IBN, inFootprint);
  await tick();
}
const FRONTS = await planFronts({ yieldBatch: tick, list: B.list, shops: D.shops, fronts: D.fronts, walks: WALKS, served: SERVED, inside: inFootprint, gap: roadGap });
const GATES = await planGates(B.list, inFootprint, (x, y) => (ST.clear(x, y, .5) ? roadGap(x, y) : -1), onGreen, tick); facadeUniforms.uFront.value = FRONTS.tex; D.fronts = D.shops = null; // shops bay by bay, covered walks, main entrances: fronts.js
// offices, schools, workshops, halls: kinds.js
setBack(D.kinds.flush, D.kinds.lower, tiles); // walls of two houses in one plane
// Resolve scene-dependent rules here. Only pass the fields used by the kernel.
// Structured cloning retains shared rings, needed to distinguish the arcade walls.

const roadPages = layout && registerRoads(layout.cells, {
  stream, world, roadMeshes, materials: roadMaterials, styles: STRIP_MAT,
  kerbMaterial: ST.kerbMaterial, flatLayer, levels: LEVELS, drop: DROP,
  ...roadRecipe,
});
function buildingInputs(t, rebuild = false) {
  const rows = [];
  for (const b of t.buildings) {
    if (signedArea(b.pts) < 0) b.pts.reverse();
    if (b.listed && b.listed.vols && !b.vols) { b.vols = b.listed.vols(b); b.lm = b.lm || b.listed.name; }
    const h = Math.max(2.2, b.h); let vols = b.vols;
    if (!vols) {
      const og = b.openG = !b.arc && isOpenGround(b, FRONTS.hosts.has(b.i)); // pillars in the municipal record: the walls start at the first floor
      vols = [{ pts: b.pts, y0: og ? floorH(b) : 0, y1: h, open: og, tint: b.paint, variant: b.paint ? VAR.PLASTER : 0 }];
      if (b.arc) { const f = b.arc.y = floorH(b); vols[0].y0 = f; vols[0].open = true; vols.push({ ...vols[0], pts: b.arc.ring, y0: 0, y1: f, H: h, ry: f + .25, open: false, crown: true }); } // the upper floors over a covered walk, the shops behind it
      if (b.top) vols.push({ pts: b.top.ring, y0: b.top.y0, y1: b.top.y1, crown: true, tint: b.top.tint, variant: VAR.PLASTER }); // the set-back top floor of a new block
      // towers end in a set-back plant floor, not a flat lid
      if (b.style === 6 && h > 55 && b.pts.length < 40 && Math.abs(signedArea(b.pts)) > 250) { const sd = ((b.cx * 7.13 + b.cy * 3.71) % 1 + 1) % 1; vols.push({ pts: insetRing(b.pts, 0.55 + sd * 0.2), y0: h, y1: h + 3.5 + sd * 4, crown: true }); }
    }
    { const lv = level(b.cx, b.cy); if (lv) vols = vols.map((q) => ({ ...q, y0: q.y0 + lv, y1: q.y1 + lv })); } // a house on the beach
    const { pts, style, floors, flags, nohome, year, wear, fr, br, hidden } = b;
    if (!rebuild) {
      // The city pass needs extents, roof heights and fixture locations.
      // Preserve the random stream, but leave facade/door attributes and
      // render-only volume descriptors until this building becomes visible.
      b.seed = Math.floor(rand() * 255);
      const area = Math.abs(signedArea(pts));
      const residential = (!b.vols || b.split) && !nohome && !b.listed?.make && rkTile(b) &&
        style >= 1 && style <= 5 && area > 70 && h < 45;
      rows.push({ residential, area, i:b.i, h, box:b.box, top:!!b.top,
        split:b.split && { ring:b.split.ring }, pts, style, floors, nohome, hidden,
        arc:b.arc && { ring:b.arc.ring }, multi:!!b.vols,
        volumes:vols.map(({ pts, p1, wrap, crown, y0, y1, ry }) => ({ pts, p1, wrap, crown, y0, y1, ry })) });
      continue;
    }
    const listed = b.listed && { plain: b.listed.plain, noshop: b.listed.noshop };
    const doors = b.doors?.map(({ e, e0, c, c0 }) => ({ e, e0, c, c0 }));
    rows.push({ residential:false, i:b.i, h, box:b.box, top:!!b.top,
      split:b.split && { ring:b.split.ring }, pts, style, floors, flags, nohome, year, wear, fr, br, hidden, listed, doors,
      arc:b.arc && { ring:b.arc.ring }, multi:!!b.vols, front:vols.indexOf(b.frv),
      seed:b.seed, roof:Array.from(roofC.subarray(b.i*4,b.i*4+4)),
      volumes:vols.map(({ pts, p1, open, wrap, tint, variant, crown, y0, y1, H, ry, skE }) =>
        ({ pts, p1, open, wrap, tint, variant, crown, y0, y1, H, ry, skE })) });
  }
  return rows;
}
function installTile(t, { bounds, metadata, heaters, rooms }) {
  for (const heater of heaters) roofFixtures.heaters.push(heater);
  for (const room of rooms) roofFixtures.rooms.push(room);
  t.buildings.forEach((b, bi) => {
    const { roofY, curved } = metadata[bi];
    if (roofY !== undefined) b.roofY = roofY;
    if (curved) b.curved = curved;
    if (metadata[bi].box) b.box = metadata[bi].box;
    if (metadata[bi].hot) b.hot = metadata[bi].hot;
  });
  const box = new THREE.Box3(new THREE.Vector3().fromArray(bounds), new THREE.Vector3().fromArray(bounds, 3));
  if (box.isEmpty()) return;
  const m = new THREE.Mesh(undefined, facadeMat);
  m.castShadow = m.receiveShadow = true;
  m.customDepthMaterial = depthMat;
  m.userData = { kind: 'building', tile: t };
  world.add(m);
  function* prepare() {
    const rows = [];
    for (let i = 0; i < t.buildings.length; i += 32) {
      rows.push(...buildingInputs({ buildings:t.buildings.slice(i, i+32) }, true));
      yield;
    }
    return yield* finishBounds(wallGeometry(yield* buildTileSteps(rows, THREE)));
  }
  stream.add(m, box, worker => {
    return worker ? worker.run('buildings', buildingInputs(t, true)).then(data => { const g = wallGeometry(data); g.computeBoundingSphere(); return g; }) : prepare();
  }, () => {
    m.userData.starts = null;
    t.meshes.length = 0;
  }, null, geometry => {
    m.userData.starts = geometry.userData.starts;
    t.meshes.push(m);
  }, {
    task:'walls',
    input:() => buildingInputs(t, true),
    finish(data) {
      const g = wallGeometry(data);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3().fromArray(data.sphere), data.sphere[3]);
      return g;
    }
  });
}
function wallGeometry({ starts, pos, wall, info, nrm, door, tint, year, idx }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.userData.starts = starts;
  g.setAttribute('aWall', new THREE.BufferAttribute(wall, 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  g.setAttribute('aNrm', new THREE.BufferAttribute(nrm, 4, true));
  g.setAttribute('aDoor', new THREE.BufferAttribute(door, 4));
  g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true));
  g.setAttribute('aYear', new THREE.BufferAttribute(year, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
// Tel Aviv Port: the plaza and pier areas are one continuous wooden deck
{
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
  for (let i = 0; i < 16; i++) { const v = 0.86 + 0.14 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1); x.fillStyle = `rgb(${Math.round(150 * v)},${Math.round(144 * v)},${Math.round(136 * v)})`; x.fillRect(0, i * 16, 256, 16); x.fillStyle = 'rgba(70,45,25,.55)'; x.fillRect(0, i * 16, 256, 1.5); }
  for (let j = 0; j < 40; j++) { x.fillStyle = 'rgba(70,45,25,.45)'; x.fillRect((j * 97) % 256, Math.floor((j * 53) % 16) * 16, 1.5, 16); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1 / 5, 1 / 5); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const gs = [];
  for (const a of D.areas) {
    if (a.k !== 'plaza' && a.k !== 'pier') continue; const o = a.r[0]; let cx = 0, cy = 0; for (let i = 0; i < o.length; i += 2) { cx += o[i]; cy += o[i + 1]; } cx /= o.length / 2; cy /= o.length / 2;
    if (cx < -2175 || cx > -1760 || cy < 775 || cy > 1580) continue;
    const ring = (f) => { const p = []; for (let i = 0; i < f.length; i += 2) p.push(new THREE.Vector2(f[i], f[i + 1])); return p; };
    const sh = new THREE.Shape(ring(o)); for (const h of a.r.slice(1)) sh.holes.push(new THREE.Path(ring(h)));
    const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); gs.push(g);
  }
  if (gs.length) { const g = mergeGeometries(gs); const n = new Float32Array(g.attributes.position.count * 3); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    const m = new THREE.Mesh(g, new Lit({ map: tex, color: 0xaeb6ba, side: THREE.DoubleSide })); m.receiveShadow = true; m.userData.kind = 'area'; flatLayer(m, 0.105); world.add(m); M.counts.deckAreas = gs.length; }
}
// landmark extras that are not extrusions
for (const e of lmExtras) {
  const solid = (color) => new Lit({ color });
  const put = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, -z); o.castShadow = true; world.add(o); return o; };
  if (e.kind === 'chimney') { // Reading power station: white stack, red bands towards the top, dark cap
    const R0 = 6.2, R1 = 4.2, rAt = (k) => R0 + (R1 - R0) * k, seg = (k0, k1, c) => put(new THREE.CylinderGeometry(rAt(k1), rAt(k0), e.h * (k1 - k0), 20), solid(c), e.x, e.h * (k0 + k1) / 2, e.y);
    seg(0, 0.38, 0x9b9e9d); seg(0.38, 0.78, 0xeceae4); seg(0.78, 0.965, 0x8f9393); seg(0.965, 1, 0x6b3a33); for (const [q, c] of [[0.70, 0xb8463a], [0.955, 0xa8453a]]) put(new THREE.CylinderGeometry(rAt(q) + 1.2, rAt(q) + 0.9, 1.4, 20), solid(c), e.x, e.h * q, e.y); // as it is painted today
  }
  if (e.kind === 'spire') { const g = new THREE.ConeGeometry(e.r, e.rise, 4); g.rotateY(Math.PI / 4); put(g, solid(e.color), e.x, e.h + e.rise / 2, e.y); }
  if (e.kind === 'belltower') { // square campanile with a belfry and a short spire
    put(new THREE.BoxGeometry(e.w, e.h * 0.8, e.w), solid(e.color), e.x, e.h * 0.4, e.y);
    put(new THREE.BoxGeometry(e.w * 0.8, e.h * 0.12, e.w * 0.8), solid(0xe9d8c4), e.x, e.h * 0.86, e.y);
    const g = new THREE.ConeGeometry(e.w * 0.5, e.h * 0.1, 8); put(g, solid(0x8a9a8c), e.x, e.h * 0.97, e.y);
  }
  if (e.kind === 'minaret') { // slim stone shaft, a balcony ring, a pointed cap
    put(new THREE.CylinderGeometry(1.5, 1.9, e.h * 0.84, 10), solid(e.color || 0xeae2d0), e.x, e.h * 0.42, e.y);
    put(new THREE.CylinderGeometry(2.6, 2.2, 1.2, 12), solid(0xe0d8c6), e.x, e.h * 0.66, e.y);
    put(new THREE.ConeGeometry(1.7, e.h * 0.16, 10), solid(0x7f8f8a), e.x, e.h * 0.92, e.y);
  }
  if (e.kind === 'dome') { put(new THREE.CylinderGeometry(e.r * 1.02, e.r * 1.05, 1.2, 20), solid(0xd8ccb2), e.x, e.h + 0.6, e.y); put(new THREE.SphereGeometry(e.r, 22, 10, 0, 6.2832, 0, 1.5708), solid(e.color), e.x, e.h + 1.2, e.y); }
  if (e.kind === 'clocktower') { // Jaffa Clock Tower: three stone stages with cornices, arched windows, four dials and a green pyramid roof with a finial
    const st = solid(0xd2b98a), tr = solid(0xe0cda4), dk = solid(0x2c2a28), gr = solid(0x55655c), B3 = (w, h, y, m) => put(new THREE.BoxGeometry(w, h, w), m, e.x, y + h / 2, e.y);
    B3(5.0, 1.0, 0, tr); B3(4.5, 7.6, 1.0, st); B3(4.9, 0.45, 8.6, tr); B3(4.1, 5.6, 9.05, st); B3(4.5, 0.4, 14.65, tr); B3(3.8, 4.6, 15.05, st); B3(4.4, 0.45, 19.65, tr); B3(3.7, 1.9, 20.1, gr);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, dx = Math.sin(a), dy = Math.cos(a); for (const [w, h, y, r] of [[1.5, 3.2, 3.0, 2.26], [1.0, 3.0, 10.4, 2.06], [1.0, 2.4, 16.2, 1.91]]) { const g = new THREE.BoxGeometry(w, h, 0.06); g.rotateY(a); put(g, dk, e.x + dx * r, y + h / 2, e.y - dy * r); } const f = new THREE.CylinderGeometry(0.95, 0.95, 0.12, 24); f.rotateX(Math.PI / 2); f.rotateY(a); put(f, solid(0xf6f4ec), e.x + dx * 1.9, 21.1, e.y - dy * 1.9); for (const [len, z] of [[0.7, 0.5], [0.5, 2.3]]) { const h = new THREE.BoxGeometry(0.07, len, 0.04); h.translate(0, len / 2, 0); h.rotateZ(z); h.rotateY(a); put(h, dk, e.x + dx * 1.98, 21.1, e.y - dy * 1.98); } }
    const p = new THREE.ConeGeometry(2.9, 3.6, 4); p.rotateY(Math.PI / 4); put(p, gr, e.x, 23.8, e.y); put(new THREE.CylinderGeometry(0.45, 0.6, 1.2, 8), gr, e.x, 26.0, e.y); put(new THREE.SphereGeometry(0.5, 10, 8), gr, e.x, 26.9, e.y); put(new THREE.CylinderGeometry(0.04, 0.06, 1.8, 6), dk, e.x, 28.2, e.y);
  }
  if (e.kind === 'lighthouse') { put(new THREE.CylinderGeometry(1.6, 2.4, e.h, 10), solid(0xf0efea), e.x, e.h / 2, e.y); put(new THREE.CylinderGeometry(1.9, 1.9, 2.2, 10), solid(0x2f3a44), e.x, e.h + 1.1, e.y); put(new THREE.ConeGeometry(2.1, 1.8, 10), solid(0xc8473a), e.x, e.h + 3.1, e.y); }
  if (e.kind === 'fountain') { // Dizengoff Square: a stone-rimmed pool 17 m across, and in it the stepped drum of the kinetic fountain, bare grey metal in photographs of 2023 and 2024
    const rim = new THREE.CylinderGeometry(8.9, 8.9, 0.5, 48, 1, true), top = new THREE.RingGeometry(8.35, 8.9, 48); top.rotateX(-Math.PI / 2); put(rim, solid(0xb9b6ae), e.x, 0.25, e.y); put(top, solid(0xc4c1b8), e.x, 0.5, e.y);
    const N = 40, ring = (r0, r1, y0, y1, c) => { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, N, 1, true); put(g, new Lit({ color: c, side: THREE.DoubleSide, ...(LOWQ ? {} : { metalness: 0.35, roughness: 0.55 }) }), e.x, (y0 + y1) / 2, e.y); const t = new THREE.RingGeometry(Math.max(0.1, r1 - 0.75), r1, N); t.rotateX(-Math.PI / 2); put(t, solid(0xa9acab), e.x, y1, e.y); };
    [[3.35, 3.5, 0.3, 1.25], [2.75, 2.85, 1.2, 2.0], [2.15, 2.25, 1.95, 2.65], [1.55, 1.62, 2.6, 3.2], [0.95, 1.0, 3.15, 3.65]].forEach(([p, q, y0, y1], i) => ring(p, q, y0, y1, [0xb9bcbb, 0xc6c8c6, 0xb4b7b6, 0xcacccb, 0xbabdbc][i]));
  }
  if (e.kind === 'carousel') { // striped tent roof on a low drum
    put(new THREE.CylinderGeometry(6.4, 6.4, 3.2, 16), solid(0xf3efe6), e.x, 1.6, e.y);
    const g = new THREE.ConeGeometry(7.6, 4.2, 16, 1, true).toNonIndexed(), n = g.attributes.position.count, col = new Float32Array(n * 3), red = new THREE.Color(0xd23c3c), wht = new THREE.Color(0xf7f4ee);
    for (let i = 0; i < n; i++) { const c = Math.floor(i / 6) % 2 ? red : wht; col.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    put(g, new Lit({ vertexColors: true, side: THREE.DoubleSide }), e.x, 3.2 + 2.1, e.y);
  }
  if (e.kind === 'gable') { // a low pitched roof over the footprint's bounding box, ridge along the long side
    let cx = 0, cy = 0; for (const q of e.pts) { cx += q[0]; cy += q[1]; } cx /= e.pts.length; cy /= e.pts.length;
    let sxx = 0, sxy = 0, syy = 0; for (const q of e.pts) { const dx = q[0] - cx, dy = q[1] - cy; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(th), uy = Math.sin(th);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const q of e.pts) { const dx = q[0] - cx, dy = q[1] - cy, u = dx * ux + dy * uy, v = -dx * uy + dy * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    u0 -= 0.5; u1 += 0.5; v0 -= 0.5; v1 += 0.5; const vm = (v0 + v1) / 2, rise = Math.min(3.4, (v1 - v0) * 0.2);
    const P = (u, v, y) => [cx + u * ux - v * uy, y, -(cy + u * uy + v * ux)];
    const A = P(u0, v0, e.h), Bq = P(u1, v0, e.h), C = P(u1, v1, e.h), Dq = P(u0, v1, e.h), R1 = P(u0, vm, e.h + rise), R2 = P(u1, vm, e.h + rise);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...Bq, ...R2, ...A, ...R2, ...R1, ...C, ...Dq, ...R1, ...C, ...R1, ...R2, ...A, ...R1, ...Dq, ...Bq, ...C, ...R2], 3)); g.computeVertexNormals();
    const tone = e.seed < 0.6 ? 0xdfe1e2 : e.seed < 0.85 ? 0xc9ccce : 0xb9c4c8;
    const ro = e.i * 4, real = roofC[ro + 3] !== 255 ? new THREE.Color().setRGB(roofC[ro] / 255, roofC[ro + 1] / 255, roofC[ro + 2] / 255, THREE.SRGBColorSpace) : new THREE.Color(tone); // the hangar's own roof colour from the aerial
    const o = new THREE.Mesh(g, new Lit({ color: real, side: THREE.DoubleSide })); o.castShadow = true; world.add(o);
  }
  if (e.kind === 'mast') { // a slender concrete communications mast with antenna drums
    const conc = new Lit({ color: 0xcfcbc2 }), red = new Lit({ color: 0xc9473c });
    const add = (g, m, y) => { const o = new THREE.Mesh(g, m); o.position.set(e.x, y, -e.y); o.castShadow = true; world.add(o); };
    add(new THREE.CylinderGeometry(2.2, 3.4, e.h * 0.72, 12), conc, e.h * 0.36);
    for (const [k, r] of [[0.52, 5.2], [0.6, 4.6], [0.68, 4.0]]) add(new THREE.CylinderGeometry(r, r, 2.4, 16), conc, e.h * k);
    add(new THREE.CylinderGeometry(0.5, 1.4, e.h * 0.28, 8), red, e.h * 0.86);
  }
}
const tileList = [...tiles.values()].sort((a, b) => Math.hypot(a.cx - START[0], a.cy - START[1]) - Math.hypot(b.cx - START[0], b.cy - START[1]));
// Decode surface maps while workers build the walls so GPU staging
// can upload both arrays before the preview hands over the canvas.
loadMaterials(LOWQ, renderer).catch((e) => console.warn('materials', e)); // the drawn patterns stand in until they arrive
await workersReady;
const occupied = tileList.filter(t => t.buildings.length);
// Give the next tile to the first available worker. Allocate seeded
// inputs and install completed tiles in survey order, even if a large
// downtown tile takes longer than the next few combined.
{
  const done = new Map();
  let next = 0, installed = 0;
  async function buildTiles(worker) {
    while (next < occupied.length) {
      const index = next++, tile = occupied[index];
      const pending = worker.run('plan', buildingInputs(tile));
      for (const b of tile.buildings) if (b.openG && !b.onRoad) pillarsOf(b);
      done.set(index, await pending);
      while (done.has(installed)) {
        installTile(occupied[installed], done.get(installed));
        done.delete(installed++);
        if (installed % 6 === 0) {
          const fraction = installed / occupied.length;
          setLoad(`Raising buildings ${Math.round(fraction * 100)}%`, 0.55 + 0.25 * fraction);
        }
      }
      await tick();
    }
  }
  await Promise.all(workers.map(buildTiles));
}

// roof furniture (instanced)
const dummy = new THREE.Object3D();
{ // open ground floors: the pillars and the stair box of every house whose record says so
  const box1 = new THREE.BoxGeometry(1, 1, 1); box1.translate(0, 0.5, 0); const P = [], K = [];
  for (const b of B.list) {
    if (b.i % 650 === 0) await tick();
    if (!b.openG || b.onRoad) continue;
    const y = floorH(b), w = b.i % 3 ? [0.34, 0.34] : [0.62, 0.24];
    for (const [px, py, a] of pillarsOf(b)) P.push([px, py, a, w[0], y + 0.02, w[1]]);
    const k = lobbyBox(b); if (k) K.push([k.x, k.y, Math.atan2(k.ty, k.tx), k.hw * 2, y + 0.02, k.hd * 2]); }
  await tick();
  const AP = []; for (const b of B.list) if (b.arc && b.arc.y) { const q = arcadePiers(b), y = b.arc.y; for (const [px, py, a] of q.piers) AP.push([px, py, a, .58, y + .02, .58]); for (const [px, py, a, l] of q.beams) AP.push([px, py, a, l, .42, .30, y - .40]); } M.counts.arcades = arcades; M.counts.fronts = FRONTS.stat;
  for (const [L, hex, reach] of [[AP, 0xd8d1c3, LOWQ ? 500 : 1400], [P, 0xcfc9bd, LOWQ ? 350 : 800], [K, 0xc9c2b4, 1500]]) { const m = new THREE.InstancedMesh(box1, lampGlow(grain(new Lit({ color: hex }))), L.length); L.forEach(([px, py, a, sx, sy, sz, up = 0], i) => { dummy.position.set(px, up, -py); dummy.rotation.set(0, a, 0); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); }); m.castShadow = true; chunked(m, 420, reach); await tick(); }
  await tick();
  M.counts.openGround = K.length; M.counts.pillars = P.length;
}
{
  const { heaters, rooms } = roofFixtures;
  const panel = new THREE.BoxGeometry(1.0, 0.07, 1.9); panel.rotateX(-0.6); panel.translate(0, 0.75, 0.25);
  const tank = new THREE.CylinderGeometry(0.3, 0.3, 1.4, 8); tank.rotateZ(Math.PI / 2); tank.translate(0, 1.45, -0.55);
  const heaterGeo = mergeGeometries([panel.toNonIndexed(), tank.toNonIndexed()].map((g) => { g.deleteAttribute('uv'); return g; }), true);
  const hm = new THREE.InstancedMesh(heaterGeo, [new Lit({ color: 0x2b3f63 }), new Lit({ color: 0xf1f1ee })], heaters.length);
  heaters.forEach(([x, h, y, a], i) => { dummy.position.set(x, h, -y); dummy.rotation.set(0, a, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); hm.setMatrixAt(i, dummy.matrix); });
  hm.castShadow = true; chunked(hm, 420, 1700);
  const roomGeo = new THREE.BoxGeometry(1, 1, 1); roomGeo.translate(0, 0.5, 0);
  await tick();
  const roomTone = [0xd9d6cf, 0xb9b4a8, 0xe9e7e0, 0xc7b69a, 0x9f9d97].map((c) => new THREE.Color(c)), rm = new THREE.InstancedMesh(roomGeo, new Lit({ color: 0xffffff }), rooms.length); // stair houses in five tones, some long, some low
  rooms.forEach(([x, h, y, s, a, up], i) => { dummy.position.set(x, h, -y); dummy.rotation.set(0, a, 0); dummy.scale.set(s * (1 + .5 * (i % 3 === 1)), up, s * (1.2 - .3 * (i % 4 === 2))); dummy.updateMatrix(); rm.setMatrixAt(i, dummy.matrix); rm.setColorAt(i, roomTone[(i * 7 + (i >> 3)) % 11 % 5]); });
  rm.castShadow = true; chunked(rm, 420, 4000);
  M.counts.heaters = heaters.length;
  heaters.length = rooms.length = 0;
}
await tick();
const towerSigns = [];
// tower signs (from meta.signs): halo-lit channel letters fixed to the glass below the crown, on the two widest faces, as on a real office tower
for (const sg of M.signs || []) {
  const b = B.list[sg.b]; if (!b || !b.pts) continue;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
  try { await document.fonts.load('700 200px Quicksand'); } catch {}
  x.font = '700 190px Quicksand, Nunito, "Arial Rounded MT Bold", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineCap = 'round';
  const word = sg.text.toLowerCase();
  x.shadowColor = 'rgba(255,255,255,.9)'; x.shadowBlur = 22; x.strokeStyle = '#ffffff'; x.lineWidth = 16; x.strokeText(word, 512, 124, 940); // white halo behind the letters
  x.shadowBlur = 0; x.fillStyle = '#1f1d95'; x.fillText(word, 512, 124, 940); // brand indigo faces
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // after dark the letters are lit from inside: white faces on a dark backing plate, with a glow
  const c2 = document.createElement('canvas'); c2.width = 1024; c2.height = 256; const x2 = c2.getContext('2d');
  x2.font = x.font; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.lineJoin = 'round';
  x2.fillStyle = 'rgba(8,10,22,.82)'; x2.beginPath(); x2.roundRect(30, 22, 964, 212, 36); x2.fill();
  x2.shadowColor = 'rgba(170,180,255,1)'; x2.shadowBlur = 34; x2.fillStyle = '#ffffff'; x2.fillText(word, 512, 124, 900); x2.fillText(word, 512, 124, 900);
  const texNight = new THREE.CanvasTexture(c2); texNight.colorSpace = THREE.SRGBColorSpace; texNight.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, toneMapped: false, depthWrite: false });
  towerSigns.push({ mat, day: tex, night: texNight });
  const p = signedArea(b.pts) < 0 ? [...b.pts].reverse() : b.pts;
  const faces = b.signFaces || p.map((a, i) => { const q = p[(i + 1) % p.length]; return { a, q, len: Math.hypot(q[0] - a[0], q[1] - a[1]) }; }).filter((f) => f.len >= 14).sort((f, g) => g.len - f.len).slice(0, 2);
  for (const { a: [ax, ay], q: [bx, by], len, w: fw, up = 3.2 } of faces) {
    const w = fw || Math.min(len * 0.7, 34), h = w / 4, ox = (by - ay) / len, oy = -(bx - ax) / len; // outward normal of a CCW ring
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set((ax + bx) / 2 + ox * 0.45, b.h - h / 2 - up, -((ay + by) / 2 + oy * 0.45)); m.rotation.y = Math.atan2(ox, -oy); m.renderOrder = 3;
    world.add(m);
  }
}
Object.assign(D, await detailsReady);
await prepareTrees(tick);
const treeSource = surveyId(D, dataRelease);
addKindTrees(D);
await tick();
// ---- GTFS (MOT): routes through Tel Aviv, their shapes and stops. Open Bus line_ref == GTFS route_id.
const TR = D.transit;
const SHAPES = [];
for (const flat of TR.shapes) {
  if (SHAPES.length % 60 === 0) await tick();
  const pts = []; for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]); const cum = new Float64Array(pts.length); for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); SHAPES.push({ pts, cum, len: cum[cum.length - 1] });
}
const ROUTES = TR.routes; // route_id -> {s, a, t, d, de, o, sh, st, sd, dir}
const OP_EN = { 'דן': 'Dan', 'אגד': 'Egged', 'מטרופולין': 'Metropoline', 'סופרבוס': 'Superbus', 'קווים': 'Kavim', 'אלקטרה אפיקים': 'Electra Afikim', 'אפיקים': 'Afikim', 'תנופה': 'Tnufa', 'בית שמש אקספרס': 'Beit Shemesh Express', 'נתיב אקספרס': 'Nateev Express', 'גלים': 'Galim', 'יונייטד טורס': 'United Tours', 'רכבת ישראל': 'Israel Railways', 'אקסטרה': 'Extra', 'אקסטרה ירושלים': 'Extra Jerusalem', 'דן בדרום': 'Dan South', 'דן בצפון': 'Dan North', 'דן באר שבע': 'Dan Beer Sheva', 'תבל': 'Tevel', 'אודליה מוניות בעמ': 'Odelia', 'נסיעות ותיירות': 'Nesiot VeTayarut', 'דרך אגד עוטף ירושלים': 'Derech Egged', 'מועצה אזורית גולן': 'Golan Council', 'כפיר': 'Kfir', 'בירות התיירות': 'Birot Tourism', 'גי.בי.טורס': 'GB Tours', 'מטרופולין 15': 'Metropoline' };
function routeMeta(lineRef) {
  const rt = ROUTES[lineRef]; if (!rt) return null;
  const ag = TR.agencies[rt.a] || {};
  return { line: rt.s, op: ag.he || '', opEn: ag.en || OP_EN[ag.he] || '', to: rt.d, toEn: rt.de || '', rt, rail: rt.t === 0 };
}

setLoad('Planting trees…', 0.82); await tick();

// ------------------------------------------------------------------ trees by species
function colored(geo, hex) { const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); const c = new THREE.Color(hex); const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const trunk = (h, r) => { const g = new THREE.CylinderGeometry(r * 0.8, r, h, 5); g.translate(0, h / 2, 0); return g; };
const blob = (r, sy, y, detail = 0) => { const g = new THREE.IcosahedronGeometry(r, detail); g.scale(1, sy, 1); g.translate(0, y, 0); return g; };
const FAR = farShapes(false), FAR_ROUGH = farShapes(true); // species, sizes and shapes: trees.js
const treeMat = LOWQ ? new Lit({ vertexColors: true, flatShading: true }) : grain(new Lit({ vertexColors: true, color: 0xb4b8ac }), LAYER.grass, 2.6, 1.0);
// ---- the drawn asphalt, as geometry: every drivable, non-tunnel road ribbon (same list and widths the road mesh uses)
const TV = new DataView(D.trees); const NT = TV.getUint32(0, true); let treesOnRoad = 0, treesInBuilding = 0, treesOffGround = 0;
// the survey can be metres off: a trunk that falls on a measured parking lane or carriageway moves to the nearest free ground behind the kerb
const plan = decodePlan(await treePlanReady, treeSource, NT);
let treesMoved = 0, treesInLane = 0;
const steps = plan?.steps ?? new Uint8Array(NT);
const treeSpots = new Set();
const spot = (x, y) => Math.round(x / 3) * 100003 + Math.round(y / 3);
function offLane(x, y) {
  if (ST.clear(x, y, .35)) return 1;
  for (let step = 2; step <= 177; step++) {
    const [X, Y] = offsetTree(x, y, step);
    if (roadGap(X, Y) > .9 && !inFootprint(X, Y) && ST.clear(X, Y, .35) && !treeSpots.has(spot(X, Y))) {
      treesMoved++;
      return step;
    }
  }
  treesInLane++;
  return 0;
}
if (plan) [treesOnRoad, treesInBuilding, treesOffGround, treesMoved, treesInLane] = plan.counts;
for (let i = 0; i < NT; i++) {
  if (i % (plan ? 16000 : 1000) === 0) await tick();
  const o = 4 + i * 8, x0 = TV.getInt16(o, true) * QU, y0 = TV.getInt16(o + 2, true) * QU;
  const step = plan ? steps[i] : offLane(x0, y0);
  if (!step) continue;
  const [x, y] = offsetTree(x0, y0, step);
  if (!plan) {
    if (roadGap(x, y) < .8 || BR.above(x, y)) { treesOnRoad++; continue; }
    if (inFootprint(x, y)) { treesInBuilding++; continue; }
    if (groundKind(x, y) || railGap(x, y) < 2.2) { treesOffGround++; continue; }
    steps[i] = step;
    treeSpots.add(spot(x, y));
  }
  // Reserve the picking, colour, crown and near-model slots up front.
  const tr = new Array(16);
  tr[0] = x; tr[1] = y; tr[2] = TV.getUint8(o + 4); tr[3] = TV.getUint8(o + 5);
  tr[13] = TV.getUint8(o + 6) / 10;
  tr[14] = TV.getUint8(o + 7) / 10;
  getTile(x, y).trees.push(tr);
}
await tick();
await plantKirya(tiles, getTile, tick);
let treeTile = 0, treeCount = 0;
for (const t of tiles.values()) {
  if (++treeTile % 100 === 0) await tick();
  treeCount += t.trees.length;
  for (const tr of t.trees) if (tr[13] == null) { const K = KIND[tr[2]] || KIND[0]; tr[13] = K.R * 0.75; tr[14] = K.H * 0.75; } // trees planted by hand carry no size of their own: young ones
}
// Run the same crown-versus-wall test on the corrected tree positions.
async function prepareCrowns() {
  await tick();
  const grid = packFootprints(bgrid, BCELL);
  await tick();
  const rows = [];
  for (const t of tiles.values()) for (const tr of t.trees) rows.push(tr);
  const count = Math.ceil(rows.length / workers.length);
  await Promise.all(workers.map(async (worker, lane) => {
    const batch = rows.slice(lane * count, (lane + 1) * count);
    const trees = new Float64Array(batch.length * 3);
    batch.forEach((tr, i) => {
      const species = tr[2], scale = tr[13] / (KIND[species] || KIND[0]).R;
      trees[3*i] = tr[0];
      trees[3*i+1] = tr[1];
      trees[3*i+2] = (CROWN_R[species] || 2.6) * scale;
    });
    const { scales } = await worker.run('trees', { grid, trees });
    batch.forEach((tr, i) => { tr[15] = scales[i]; });
  }));
}
// Tile insertion order and the local planting adjustments precede the
// seeded shuffle. The crown stream follows exactly this order.
if (plan && treeCount === plan.crowns.length) {
  let i = 0;
  for (const t of tiles.values()) {
    if (++treeTile % 48 === 0) await tick();
    for (const tr of t.trees) tr[15] = plan.crowns[i++] / 100;
  }
} else {
  await prepareCrowns();
}
for (const worker of workers.slice(1)) worker.close();
const treeTint = new THREE.Color();
for (const t of tiles.values()) {
  if (!t.trees.length) continue;
  await tick();
  for (const gen of [false, true]) {
    const bySp = new Map();
    for (const tr of t.trees) { if ((tr[3] === 0) !== gen) continue; const g = (KIND[tr[2]] || KIND[0]).far; if (!bySp.has(g)) bySp.set(g, []); bySp.get(g).push(tr); }
    for (const [shape, list] of bySp) {
      for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } if (!LOWQ) { const row = new Set(list.filter((tr) => tr[3] !== 0 && tr[13] >= 3 && roadGap(tr[0], tr[1]) < 6)); if (row.size) list.sort((p, q) => row.has(q) - row.has(p)); } // any first part of the list is an even sample, after the big trees of the streets: distant tiles draw only that, and boulevards must not look half empty
      const m = new THREE.InstancedMesh(FAR[shape], treeMat, list.length);
      list.forEach((tr, i) => {
        const [x, y, sp] = tr, kd = KIND[sp] || KIND[0]; let s = tr[13] / kd.R; const rot = rand() * 6.28; let sy = tr[14] / kd.H;
        // a crown that hangs lower than a bus roof must not reach over the carriageway: the tree is drawn smaller, or (big shade trees) taller so the crown clears
        // a crown must not pass through a wall: it is drawn as small as the gap to the nearest building allows, or not at all
        { const fit = tr[15];
          if (!fit) { s = 0; sy = 0; treesInBuilding++; } else if (fit < 1) { s *= fit; sy *= Math.max(fit, 0.7); } }
        const C = CANOPY[sp]; tr[4] = 0;
        if (C) { const gap = roadGap(x, y); if (gap < 12) { const need = (gap - 0.45) / (C[0] * 0.85); /* 0.45 m spare: on a bend a bus can sit a hand's width past the sampled edge */ if (s > need) { if (C[2] && (need < 0.6 || s * C[0] > 3)) sy = Math.max(sy, 3.9 / C[1]); else { const k = Math.max(0.2, need) / s; s *= k; sy *= k; } } }
          tr[4] = C[1] * sy < 3.8 ? C[0] * s * 0.85 : 0; } // reach of a low crown, kept for the collision audit
        dummy.position.set(x, 0, -y); dummy.rotation.set(0, rot, 0); tr[11] = kd.R; tr[12] = kd.H; dummy.scale.set(s * kd.R, sy * kd.H, s * kd.R); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
        const tl = 0.85 + rand() * 0.3; treeTint.setHex(kd.c).multiplyScalar(tl * 1.25); m.setColorAt(i, treeTint);
        tr[5] = m; tr[6] = i; tr[7] = s; tr[8] = sy; tr[9] = rot; tr[10] = tl; // kept so the detailed tree near the viewer can take this one's place
      });
      m.castShadow = true; m.userData = { kind: 'tree', shape, gen, list }; m.computeBoundingSphere(); world.add(m); t.treeMeshes.push(m);
    }
  }
}
const TCELL = 8, tgrid = new Map();
for (const t of tiles.values()) {
  if (++treeTile % 32 === 0) await tick();
  for (const tr of t.trees) { const k = Math.floor(tr[0] / TCELL) * 100003 + Math.floor(tr[1] / TCELL); let a = tgrid.get(k); if (!a) tgrid.set(k, (a = [])); a.push(tr); }
}
setLoad('Placing street furniture…', 0.88); await tick();
// ------------------------------------------------------------------ street furniture: bus stops, signals, lamps, POIs
function instanced(list, geo, mat, kind, rotOf) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); m.count = list.length;
  list.forEach((p, i) => { dummy.position.set(p.x, 0, -p.y); dummy.rotation.set(0, rotOf ? rotOf(p) : 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
  m.castShadow = true; m.userData = { kind, list }; world.add(m); return m;
}
const boxAt = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); return g; };
const shelterGeo = mergeGeometries([ // a Tel Aviv shelter: thin roof on four slim posts, glass back and one glass end, a slatted bench, an advert panel, the stop flag
  colored(boxAt(4.3, 0.07, 1.7, 0, 2.55, -0.1), 0x3a4147), colored(boxAt(4.3, 0.05, 1.7, 0, 2.5, -0.1), 0xd9dde0),
  ...[[-2.05, -0.85], [2.05, -0.85], [-2.05, 0.6], [2.05, 0.6]].map(([x, z]) => colored(boxAt(0.07, 2.5, 0.07, x, 0, z), 0x4a5157)),
  colored(boxAt(4.0, 1.9, 0.025, 0, 0.45, -0.85), 0xb9d0db), colored(boxAt(4.1, 0.05, 0.05, 0, 0.42, -0.85), 0x4a5157), colored(boxAt(4.1, 0.05, 0.05, 0, 2.33, -0.85), 0x4a5157),
  colored(boxAt(0.025, 1.9, 1.35, -2.05, 0.45, -0.12), 0xb9d0db),
  colored(boxAt(1.15, 1.75, 0.09, 1.42, 0.5, -0.82), 0xeceae4), colored(boxAt(1.0, 1.55, 0.1, 1.42, 0.6, -0.81), 0x6d8fa8),
  colored(boxAt(2.3, 0.05, 0.38, -0.7, 0.47, -0.5), 0x9aa3a8), colored(boxAt(0.06, 0.47, 0.3, -1.7, 0, -0.5), 0x4a5157), colored(boxAt(0.06, 0.47, 0.3, 0.3, 0, -0.5), 0x4a5157),
  colored(boxAt(0.07, 3.3, 0.07, 2.55, 0, 0.75), 0x8b9094), colored(boxAt(0.62, 0.62, 0.05, 2.55, 2.75, 0.75), 0x1f6fb4), colored(boxAt(0.4, 0.2, 0.06, 2.55, 3.0, 0.75), 0xffffff), colored(boxAt(0.5, 0.75, 0.05, 2.55, 1.9, 0.75), 0xf2e38a)]);
const signalGeo = (() => { // a slim galvanised post, a three-lens head with visors facing the traffic, and a pedestrian head below it
  const post = new THREE.CylinderGeometry(0.06, 0.075, 3.5, 8); post.translate(0, 1.75, 0);
  const parts = [colored(post, 0x8b9094), colored(boxAt(0.3, 0.92, 0.2, 0, 2.5, 0.16), 0x1e2225), colored(boxAt(0.22, 0.44, 0.16, 0, 1.85, 0.16), 0x1e2225), colored(boxAt(0.16, 0.16, 0.03, 0, 2.08, 0.25), 0xb8402f)];
  [[3.1, 0xff4634], [2.82, 0x6b5622], [2.54, 0x1c5c38]].forEach(([y, hex]) => { parts.push(colored(boxAt(0.17, 0.17, 0.03, 0, y, 0.27), hex), colored(boxAt(0.22, 0.03, 0.14, 0, y + 0.18, 0.31), 0x1e2225)); });
  return mergeGeometries(parts);
})();
const benchGeo = mergeGeometries([0.12, 0.26, 0.4].map((z) => colored(boxAt(1.8, 0.04, 0.1, 0, 0.43, z - 0.26), 0x8a6446)).concat([0.52, 0.68].map((y) => colored(boxAt(1.8, 0.1, 0.03, 0, y, -0.28), 0x8a6446)), [-0.75, 0.75].flatMap((x) => [colored(boxAt(0.05, 0.45, 0.42, x, 0, -0.06), 0x3b4046), colored(boxAt(0.05, 0.4, 0.04, x, 0.42, -0.28), 0x3b4046)])));
const bikeGeo = mergeGeometries([colored(boxAt(3.6, 0.06, 0.08, 0, 0.02, 0), 0x6a7075), ...[-1.5, -0.9, -0.3, 0.3, 0.9, 1.5].map((x) => colored(boxAt(0.1, 0.75, 0.14, x, 0, 0), 0x2f8f3a)), colored(boxAt(0.32, 1.5, 0.22, -2.0, 0, 0), 0x2a7d26), colored(boxAt(0.26, 0.3, 0.02, -2.0, 1.05, 0.12), 0xe9efe6)]); // a docking rail with six green docks and the pay post
const poiGeo = colored(boxAt(1.4, 1.4, 1.4, 0, 1.2), 0xd9475b);
const stationGeo = colored(boxAt(6, 4, 6), 0xd7192d);
const furnMat = new Lit({ vertexColors: true });
const byK = (ks) => POINTS.filter((p) => ks.includes(p.k));

// ------------------------------------------------------------------ road graph for map matching (also orients bus stops)
await tick();
const GV = new DataView(D.graph); const GN0 = GV.getUint32(0, true), GE0 = GV.getUint32(4, true), GX = BR.tube, GN = GN0 + Math.max(0, GX.length - 2), GE = GE0 + Math.max(0, GX.length - 1); // GX: the tunnel under Pinhas Rosen, which the file leaves out
const gx = new Float32Array(GN), gy = new Float32Array(GN);
for (let i = 0; i < GN0; i++) { gx[i] = GV.getInt16(8 + i * 4, true) * QU; gy[i] = GV.getInt16(10 + i * 4, true) * QU; }
const ea = new Uint32Array(GE), eb = new Uint32Array(GE), ed = new Uint8Array(GE), ec = new Uint8Array(GE), elen = new Float32Array(GE), elanes = new Uint8Array(GE), ew = new Float32Array(GE);
const EO = 8 + GN0 * 4;
for (let i = 0; i < GE0; i++) { const o = EO + i * 12; ea[i] = GV.getUint32(o, true); eb[i] = GV.getUint32(o + 4, true); ed[i] = GV.getUint8(o + 8); ec[i] = GV.getUint8(o + 9); elanes[i] = GV.getUint8(o + 10); ew[i] = GV.getUint8(o + 11) / 4; elen[i] = Math.hypot(gx[eb[i]] - gx[ea[i]], gy[eb[i]] - gy[ea[i]]) || 0.01; }
if (GX.length) { const at = (q) => { let b = 0, d = 1e9; for (let i = 0; i < GE0; i++) if (Math.abs(ew[i] - 6.5) < 2) for (const n of [ea[i], eb[i]]) { const l = Math.hypot(gx[n] - q[0], gy[n] - q[1]); if (l < d) { d = l; b = n; } } return b; }, N = GX.map((q, k) => { if (!k || k === GX.length - 1) return at(q); const n = GN0 + k - 1; gx[n] = q[0]; gy[n] = q[1]; return n; }), c0 = ea.subarray(0, GE0).indexOf(N[0]), c = c0 < 0 ? eb.subarray(0, GE0).indexOf(N[0]) : c0; for (let k = 0; k + 1 < N.length; k++) { const i = GE0 + k; ea[i] = N[k]; eb[i] = N[k + 1]; ec[i] = ec[c]; elanes[i] = 2; ew[i] = 6.5; elen[i] = Math.hypot(gx[N[k + 1]] - gx[N[k]], gy[N[k + 1]] - gy[N[k]]) || 0.01; } }
// adjacency (CSR): moves from node -> (edge, forward)
const deg = new Uint32Array(GN + 1);
for (let i = 0; i < GE; i++) { deg[ea[i]]++; if (!ed[i]) deg[eb[i]]++; }
const adjStart = new Uint32Array(GN + 1); for (let i = 0; i < GN; i++) adjStart[i + 1] = adjStart[i] + deg[i];
const adjE = new Int32Array(adjStart[GN]); const fill = adjStart.slice(0, GN);
for (let i = 0; i < GE; i++) { adjE[fill[ea[i]]++] = i + 1; if (!ed[i]) adjE[fill[eb[i]]++] = -(i + 1); }
// any-direction adjacency for fallback routing
const adjAllStart = new Uint32Array(GN + 1); { const d2 = new Uint32Array(GN); for (let i = 0; i < GE; i++) { d2[ea[i]]++; d2[eb[i]]++; } for (let i = 0; i < GN; i++) adjAllStart[i + 1] = adjAllStart[i] + d2[i]; }
const adjAll = new Int32Array(adjAllStart[GN]); { const f2 = adjAllStart.slice(0, GN); for (let i = 0; i < GE; i++) { adjAll[f2[ea[i]]++] = i + 1; adjAll[f2[eb[i]]++] = -(i + 1); } }
const ECELL = 40, egrid = new Map();
for (let i = 0; i < GE; i++) {
  const x0 = Math.min(gx[ea[i]], gx[eb[i]]), x1 = Math.max(gx[ea[i]], gx[eb[i]]), y0 = Math.min(gy[ea[i]], gy[eb[i]]), y1 = Math.max(gy[ea[i]], gy[eb[i]]);
  for (let cx = Math.floor(x0 / ECELL); cx <= Math.floor(x1 / ECELL); cx++) for (let cy = Math.floor(y0 / ECELL); cy <= Math.floor(y1 / ECELL); cy++) { const k = cx * 100003 + cy; let a = egrid.get(k); if (!a) egrid.set(k, (a = [])); a.push(i); }
}
function nearEdges(x, y, r) {
  const out = [], seen = new Set();
  for (let cx = Math.floor((x - r) / ECELL); cx <= Math.floor((x + r) / ECELL); cx++) for (let cy = Math.floor((y - r) / ECELL); cy <= Math.floor((y + r) / ECELL); cy++) {
    const a = egrid.get(cx * 100003 + cy); if (!a) continue;
    for (const e of a) {
      if (seen.has(e)) continue; seen.add(e);
      const ax = gx[ea[e]], ay = gy[ea[e]], bx = gx[eb[e]], by = gy[eb[e]], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-6;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)); const px = ax + dx * t, py = ay + dy * t; const d = Math.hypot(x - px, y - py);
      if (d <= r) out.push({ e, t, px, py, d, dx: dx / Math.sqrt(L2), dy: dy / Math.sqrt(L2) });
    }
  }
  return out;
}
const TRAIN_ONLY = new Set([17036, 17038, 17046, 17048, 17050, 17104]); // the railway stations stand in the list of stops too: no bus calls there, so no shelter
const busStops = M.stops.filter((s) => !TRAIN_ONLY.has(+s[3])).map(([x, y, name, code, addr]) => ({ x, y, name, code, addr, rot: 0 }));
// the shelter's outline (roof, glass, flag) in its own frame: every point must be on open pavement
const SHELTER_PTS = [[-2.2, -0.95], [2.2, -0.95], [-2.2, 0.85], [2.65, 0.85], [0, -0.95], [0, 0.85], [0, 0], [-1.1, 0], [1.1, 0]];
const shelterPts = (x, y, rot) => { const c = Math.cos(rot), sn = Math.sin(rot); return SHELTER_PTS.map(([lx, lz]) => [x + lx * c + lz * sn, y + lx * sn - lz * c]); };
const placedStops = []; // shelters already standing: two stops of one pole must not put two shelters into each other
function shelterFits(x, y, rot) {
  for (const [qx, qy] of shelterPts(x, y, rot)) if (inFootprint(qx, qy) || roadGap(qx, qy) < 0.35 || groundKind(qx, qy) || railGap(qx, qy) < 1.9) return false;
  for (const q of placedStops) if (Math.hypot(q.x - x, q.y - y) < 5.6) return false;
  return true;
}
const inShelter = (x, y, pad) => { for (const q of placedStops) { if (Math.abs(q.x - x) > 4 || Math.abs(q.y - y) > 4) continue; const c = Math.cos(q.rot), sn = Math.sin(q.rot), dx = x - q.x, dy = y - q.y, lx = dx * c + dy * sn, lz = dx * sn - dy * c; if (lx > -2.2 - pad && lx < 2.65 + pad && lz > -0.95 - pad && lz < 0.85 + pad) return true; } return false; };
{
  const SC = 40, sgrid = new Map();
  for (const r of R.list) {
    if (r.i % 1800 === 0) await tick();
    const c = rcls(r); if (!DRIVE.has(c) || (r.flags & 4)) continue;
    for (let i = 0; i < r.pts.length - 1; i++) { const [ax, ay] = r.pts[i], [bx, by] = r.pts[i + 1];
      for (let cx = Math.floor(Math.min(ax, bx) / SC); cx <= Math.floor(Math.max(ax, bx) / SC); cx++) for (let cy = Math.floor(Math.min(ay, by) / SC); cy <= Math.floor(Math.max(ay, by) / SC); cy++) { const k = cx * 100003 + cy; let a = sgrid.get(k); if (!a) sgrid.set(k, (a = [])); a.push([ax, ay, bx, by, r.w]); } }
  }
  await tick();
  let stopIndex = 0;
  for (const st of busStops) {
    if (++stopIndex % 200 === 0) await tick();
    let best = null, bd = 35;
    for (let cx = Math.floor((st.x - 35) / SC); cx <= Math.floor((st.x + 35) / SC); cx++) for (let cy = Math.floor((st.y - 35) / SC); cy <= Math.floor((st.y + 35) / SC); cy++) for (const sg of sgrid.get(cx * 100003 + cy) || []) {
      const [ax, ay, bx, by, w] = sg, dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-6, t = Math.max(0, Math.min(1, ((st.x - ax) * dx + (st.y - ay) * dy) / L2));
      const px = ax + dx * t, py = ay + dy * t, d = Math.hypot(st.x - px, st.y - py) - w / 2; if (d < bd) { bd = d; best = { px, py, dx, dy, w }; }
    }
    if (!best) { st.hidden = underBuilding(st.x, st.y); continue; }
    const L = Math.hypot(best.dx, best.dy) || 1, ux = best.dx / L, uy = best.dy / L, nx = -uy, ny = ux;
    const side0 = (st.x - best.px) * nx + (st.y - best.py) * ny >= 0 ? 1 : -1;
    const clearOfRoads = (x, y) => { // metres from the nearest road edge (negative = on the road)
      let m = 99; for (let cx = Math.floor((x - 25) / SC); cx <= Math.floor((x + 25) / SC); cx++) for (let cy = Math.floor((y - 25) / SC); cy <= Math.floor((y + 25) / SC); cy++) for (const [ax, ay, bx, by, w] of sgrid.get(cx * 100003 + cy) || []) {
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-6, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)); m = Math.min(m, Math.hypot(x - ax - dx * t, y - ay - dy * t) - w / 2); }
      return m;
    };
    let placed = null;
    for (const shift of [0, 6, -6, 12, -12, 20, -20]) { for (const sd of [side0, -side0]) { for (const extra of [2.0, 3.0, 4.2]) {
      const x = best.px + ux * shift + nx * (best.w / 2 + extra) * sd, y = best.py + uy * shift + ny * (best.w / 2 + extra) * sd;
      const rot = Math.atan2(uy, ux) + (sd > 0 ? 0 : Math.PI);
      if (!underBuilding(x, y) && clearOfRoads(x, y) > 0.9 && shelterFits(x, y, rot)) { placed = { x, y, sd }; break; } } if (placed) break; } if (placed) break; }
    if (!placed) { st.hidden = true; continue; } // no free curb nearby (inside a terminal, under a building): not drawn
    st.x = placed.x; st.y = placed.y; st.rot = Math.atan2(uy, ux) + (placed.sd > 0 ? 0 : Math.PI); placedStops.push(st);
  }
}
const stopRot = (p) => { const c = nearEdges(p.x, p.y, 25).sort((a, b) => a.d - b.d)[0]; if (!c) return 0; const side = (p.x - c.px) * -c.dy + (p.y - c.py) * c.dx > 0 ? 1 : -1; return Math.atan2(c.dy, c.dx) + (side > 0 ? 0 : Math.PI); };
const shownStops = busStops.filter((p) => !p.hidden && placedStops.includes(p));
// a tree mapped where the shelter stands gives way to it
let treesAtShelters = 0; const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
for (const st of shownStops) { const cx = Math.floor(st.x / TCELL), cy = Math.floor(st.y / TCELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const tr of tgrid.get((cx + i) * 100003 + cy + j) || []) if (tr[7] && inShelter(tr[0], tr[1], 0.45)) { tr[7] = tr[8] = 0; tr[4] = 0; if (tr[5]) { tr[5].setMatrixAt(tr[6], zeroM); uploadSpan(tr[5].instanceMatrix, tr[6], tr[6] + 1); } treesAtShelters++; } }
const freeSpot = (x, y, gapRoad, gapTree) => !inFootprint(x, y) && !groundKind(x, y) && railGap(x, y) >= 2.0 && roadGap(x, y) >= gapRoad && !inShelter(x, y, 0.5) && treeNear(x, y, gapTree) >= gapTree && ST.clear(x, y, 0.25); // open pavement for a post or a bench
const stopPoleGeo = mergeGeometries([colored(boxAt(0.07, 3.3, 0.07), 0x8b9094), colored(boxAt(0.62, 0.62, 0.05, 0, 2.75), 0x1f6fb4), colored(boxAt(0.4, 0.2, 0.06, 0, 3.0), 0xffffff), colored(boxAt(0.5, 0.75, 0.05, 0, 1.9), 0xf2e38a)]); // a stop without a shelter: the pole, the flag and the timetable
const noShelter = new Set(D.furnInfo.poles), poleStops = shownStops.filter((p) => noShelter.has(p.code)).map((p) => { const c = Math.cos(p.rot), sn = Math.sin(p.rot); p.poleOnly = true; return { ...p, x: p.x + 0.55 * sn, y: p.y - 0.55 * c }; }); // OpenStreetMap: shelter=no
for (const st of busStops) { if (!st.hidden) continue; let q = null; for (let r = 0; r <= 9 && !q; r += 0.75) for (let k = 0; k < 12 && !q; k++) { const x = st.x + Math.cos(k * 0.5236) * r, y = st.y + Math.sin(k * 0.5236) * r; if (roadGap(x, y) < 1.6 && freeSpot(x, y, 0.4, 0.5)) q = [x, y]; } if (q) { const p = { ...st, x: q[0], y: q[1] }; p.rot = stopRot(p); p.found = true; poleStops.push(p); } } // no room for a shelter there: a pole still fits
// Keep each batch small enough for Three.js to cull it separately in
// both the camera and the shadow pass. The instance ID is local to its batch.
function streetBatches(list, geo, kind) {
  const cells = new Map();
  for (const p of list) {
    const key = Math.floor(p.x / 1200) * 100003 + Math.floor(p.y / 1200);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(p);
  }
  return Array.from(cells.values(), group => instanced(group, geo, furnMat, kind, p => p.rot));
}
await tick();
const stopMeshes = [
  ...streetBatches(poleStops, stopPoleGeo, 'busstop'),
  ...streetBatches(shownStops.filter(p => !p.poleOnly), shelterGeo, 'busstop'),
];

// traffic lights are mapped on the road centreline: stand a pole on each curb instead, facing the traffic
const signalPoles = [];
let signalIndex = 0;
for (const p of byK(['traffic_signals'])) {
  if (++signalIndex % 200 === 0) await tick();
  const w = p.w || 7, nx = -Math.sin(p.a), ny = Math.cos(p.a);
  for (const sd of [1, -1]) { let x, y, k = 0; // step outwards until the pole stands off the asphalt (the mapped point may sit on one side of a wide road)
    do { const d = w / 2 + 0.9 + k * 0.6; x = p.x + nx * d * sd; y = p.y + ny * d * sd; k++; } while ((roadGap(x, y) < 0.5 || !ST.clear(x, y, 0.4)) && k < 16);
    if (freeSpot(x, y, 0.5, 0.7)) signalPoles.push({ x, y, rot: p.a + (sd > 0 ? Math.PI / 2 : -Math.PI / 2) }); }
}
streetBatches(signalPoles, signalGeo, 'signal');
const benches = byK(['bench']).filter((p) => freeSpot(p.x, p.y, 0.6, 0.6)), bikeDocks = byK(['bicycle_rental']).filter((p) => freeSpot(p.x, p.y, 1.2, 0.8) && !inFootprint(p.x + 1.6, p.y) && !inFootprint(p.x - 1.6, p.y));
// benches are drawn by furniture.js; the green Tel-O-Fun docks were taken off the streets after August 2020
const poiMesh = instanced(byK(['cafe', 'restaurant', 'bar', 'fast_food']), poiGeo, furnMat, 'poi'); poiMesh.visible = false;

// street lamps: glow sprites along streets, lit at dusk and night
const furnCtx = { ped: (r) => rcls(r) === 'pedestrian' && r.w >= 3 && !(r.flags & 6), world, Lit, lowq: LOWQ, data: parseFurniture(D.furn), info: D.furnInfo, agrid, ACELL, fgrid, BCELL, roads: R.list, street: (r) => STREET.has(rcls(r)), lit: (r) => DRIVE.has(rcls(r)) && rcls(r) !== 'service' && !(r.flags & 4), streets: M.streets, streetsEn: M.streetsEn, signals: signalPoles, stops: shownStops, crossings: byK(['crossing']), areas: D.areas, onGreen, inFootprint, roadGap, groundKind: (x, y) => groundKind(x, y) || (ST.clear(x, y, 0.2) && !BR.lane(x, y) ? null : 'lane'), railGap, treeNear, inShelter }; // nothing stands in a measured parking lane
furnCtx.dropTrees = (x, y, r) => { let n = 0; const cx = Math.floor(x / TCELL), cy = Math.floor(y / TCELL); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const tr of tgrid.get((cx + i) * 100003 + cy + j) || []) if (tr[7] && Math.hypot(tr[0] - x, tr[1] - y) < r) { tr[7] = tr[8] = 0; tr[4] = 0; if (tr[5]) { tr[5].setMatrixAt(tr[6], zeroM); uploadSpan(tr[5].instanceMatrix, tr[6], tr[6] + 1); } n++; } return n; };
await tick();
const LAMPS = furnCtx.lamps = await placeLamps(furnCtx, tick, plan?.lamps), lampPos = LAMPS.pos, lampList = LAMPS.list;
await tick();
addLamps(LAMPS, (x, y) => !inFootprint(x, y) && roadGap(x, y) > 0.6 && groundKind(x, y) !== 'water');
await tick();
BR.masts(LAMPS, 2, (x, y, deck) => !inFootprint(x, y) && !inShelter(x, y, 0.3) && roadGap(x, y) > 0.32 && (deck || groundKind(x, y) !== 'water') && railGap(x, y) > 1.6);
await tick();
// Index each signal in every 8 m cell touched by its 1 m clearance.
// Keep insertion order so overlapping signals still move a lamp relative to the same pole.
{
  const cells = new Map();
  for (const p of signalPoles) {
    for (let i = Math.floor((p.x - 1) / 8); i <= Math.floor((p.x + 1) / 8); i++) {
      for (let j = Math.floor((p.y - 1) / 8); j <= Math.floor((p.y + 1) / 8); j++) {
        const key = i * 100003 + j;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(p);
      }
    }
  }
  const signalAt = (x, y, radius) => cells.get(Math.floor(x / 8) * 100003 + Math.floor(y / 8))
    ?.find(p => Math.hypot(p.x - x, p.y - y) < radius);
  lampList.forEach((l, i) => {
    const q = signalAt(l[0], l[1], 0.9);
    if (!q) return;
    for (let k = 0; k < 12; k++) {
      const x = q.x + Math.cos(k * 0.5236) * 1.3, y = q.y + Math.sin(k * 0.5236) * 1.3;
      if (roadGap(x, y) > 0.45 && !inFootprint(x, y) && !inShelter(x, y, 0.3) && !signalAt(x, y, 1)) {
        lampPos[i * 3] += x - l[0]; lampPos[i * 3 + 2] -= y - l[1]; l[0] = x; l[1] = y;
        break;
      }
    }
  });
}
for (let i = 0, p = BLOOM_OUT, n = p.length; BLOOM && i < n; i++) { const a = p[i], b = p[(i + 1) % n], c = [-3015, -3960], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 5; s < L; s += 24) { const x = a[0] + (b[0] - a[0]) * s / L, y = a[1] + (b[1] - a[1]) * s / L, r = Math.hypot(x - c[0], y - c[1]); lampPos.push(x - (x - c[0]) / r * 1.5, 5.6, -(y - (y - c[1]) / r * 1.5)); LAMPS.size.push(6); } } // Bloomfield: lights under the edge of the shell, every evening; no match nights, the site has no fixture list
await tick();
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,236,190,1)'); g.addColorStop(0.25, 'rgba(255,200,120,.55)'); g.addColorStop(1, 'rgba(255,170,80,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const lampGeo = new THREE.BufferGeometry(); lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPos, 3));
const lamps = new THREE.Points(lampGeo, new THREE.PointsMaterial({ map: glowTex, size: 5, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); lampHalo(lamps.material); // night.js
// the pool of light each street lamp throws on the ground: a soft warm disc under the lamp head, so streets are lit at night instead of black
let grids;
{ const t0 = performance.now(); const { pos, size, deck } = LAMPS;
  try {
    const [result, prepared] = await Promise.all([
      workers[0].run('lamps', { pos, size, deck }),
      streetGrids(SHAPES, R.list, rcls, LOWQ, tick),
    ]);
    grids = prepared;
    LAMPS.gain = result.gain;
  } finally {
    workers[0].close();
  }
  LAMPS.stats.msEven = Math.round(performance.now() - t0); } // night.js
const lampPools = (() => {
  const n = lampPos.length / 3, g = new THREE.CircleGeometry(1, 20); g.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: `varying vec2 vP; varying float vG; void main() { vP = position.xz; vG = length(instanceMatrix[1].xyz); /* the height of a flat disc carries its strength */ gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: POOL.frag }), n);
  const d = new THREE.Object3D(); for (let k = 0; k < n; k++) { const q = LAMPS.deck && LAMPS.deck.get(k); if (q) { d.position.set(q[0], q[1], q[2]); d.scale.set(q[3] * POOL.reach, LAMPS.gain[k], q[3] * POOL.reach); } else { d.position.set(lampPos[k * 3], 0.07, lampPos[k * 3 + 2]); d.scale.set(LAMPS.size[k] * POOL.reach, LAMPS.gain[k], LAMPS.size[k] * POOL.reach); } d.updateMatrix(); m.userData.under = true; m.setMatrixAt(k, d.matrix); }
  m.renderOrder = 3; const parts = chunked(m, 420, 2600); return { material: m.material, set visible(v) { for (const p of parts) p.userData.off = !v; } };
})();
lamps.visible = false; world.add(lamps);

// ------------------------------------------------------------------ buses: map matching onto the road graph
class Heap { constructor() { this.k = []; this.v = []; } push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; } pop() { const K = this.k, V = this.v, top = V[0], last = K.length - 1, lk = K[last], lv = V[last]; K.pop(); V.pop(); if (last > 0) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= last) break; if (c + 1 < last && K[c + 1] < K[c]) c++; if (K[c] >= lk) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = lk; V[i] = lv; } return top; } get size() { return this.k.length; } }
const dist = new Float64Array(GN).fill(Infinity), prevE = new Int32Array(GN), touched = [];
function route(A, Bc, strict) {
  // returns {cost, pts} following road edges from projection A to projection Bc
  const same = A.e === Bc.e;
  if (same && (Bc.t >= A.t || !ed[A.e] || !strict)) return { cost: Math.abs(Bc.t - A.t) * elen[A.e], pts: [[A.px, A.py], [Bc.px, Bc.py]], segE: [A.e] };
  for (const n of touched) dist[n] = Infinity; touched.length = 0;
  const h = new Heap();
  const hx = Bc.px, hy = Bc.py, heur = (n) => Math.hypot(gx[n] - hx, gy[n] - hy);
  const seed = (n, c, e) => { if (c < dist[n]) { if (dist[n] === Infinity) touched.push(n); dist[n] = c; prevE[n] = e; h.push(c + heur(n), n); } };
  seed(eb[A.e], (1 - A.t) * elen[A.e], 0); if (!ed[A.e] || !strict) seed(ea[A.e], A.t * elen[A.e], 0);
  const tgtA = ea[Bc.e], tgtB = eb[Bc.e], costA = Bc.t * elen[Bc.e], costB = (1 - Bc.t) * elen[Bc.e], canB = !ed[Bc.e] || !strict;
  const limit = Math.hypot(Bc.px - A.px, Bc.py - A.py) * 3 + 600;
  let best = Infinity, bestN = -1, it = 0;
  const S = strict ? adjStart : adjAllStart, ADJ = strict ? adjE : adjAll;
  while (h.size && it++ < 6000) {
    const f0 = h.k[0], n = h.pop(); const d0 = dist[n]; if (f0 > d0 + heur(n) + 1e-6) continue; if (f0 > limit || f0 >= best) break;
    if (n === tgtA && d0 + costA < best) { best = d0 + costA; bestN = n; }
    if (canB && n === tgtB && d0 + costB < best) { best = d0 + costB; bestN = n; }
    for (let k = S[n]; k < S[n + 1]; k++) { const se = ADJ[k], e = Math.abs(se) - 1, m = se > 0 ? eb[e] : ea[e]; seed(m, d0 + elen[e], se); }
  }
  if (bestN < 0) return null;
  const nodes = [], via = []; let n = bestN, guard = 0;
  while (guard++ < 5000) { nodes.push(n); const se = prevE[n]; if (!se) break; const e = Math.abs(se) - 1; via.push(e); n = se > 0 ? ea[e] : eb[e]; }
  nodes.reverse(); via.reverse();
  return { cost: best, pts: [[A.px, A.py], ...nodes.map((k) => [gx[k], gy[k]]), [Bc.px, Bc.py]], segE: [A.e, ...via, Bc.e] };
}
function candidates(p) {
  let c = nearEdges(p.x, p.y, 35); if (!c.length) c = nearEdges(p.x, p.y, 90);
  const hb = (p.b * Math.PI) / 180, hx = Math.sin(hb), hy = Math.cos(hb), moving = p.v > 2;
  for (const q of c) { const dot = q.dx * hx + q.dy * hy; q.score = q.d + (moving ? 10 * (1 - Math.abs(dot)) + (ed[q.e] && dot < -0.3 ? 30 : 0) : 0); }
  return c.sort((a, b) => a.score - b.score).slice(0, 4);
}
// along-route distance of a point on a shape (searching forward from sMin, so a bus never runs backwards on its route)
function projShape(S, x, y, sMin) {
  const P = S.pts, C = S.cum; let k0 = 0;
  if (sMin > 60) { let lo = 0, hi = P.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (C[m] < sMin - 60) lo = m + 1; else hi = m; } k0 = Math.max(0, lo - 1); }
  let bd = Infinity, bs = 0;
  for (let k = k0; k < P.length - 1; k++) {
    if (C[k] > sMin + 4000 && bd < 40) break;
    const [ax, ay] = P[k], [bx, by] = P[k + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-6;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
    if (d < bd) { bd = d; bs = C[k] + Math.sqrt(L2) * t; }
  }
  return { s: bs, d: bd };
}
function shapePoint(S, s) {
  const P = S.pts, C = S.cum; s = Math.max(0, Math.min(S.len, s));
  let lo = 0, hi = P.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (C[m] < s) lo = m + 1; else hi = m; } const k = Math.max(1, lo);
  const seg = C[k] - C[k - 1] || 1, u = (s - C[k - 1]) / seg;
  return [P[k - 1][0] + (P[k][0] - P[k - 1][0]) * u, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * u, k];
}
function shapeSub(S, s0, s1) { // polyline along the shape between two distances
  const a = shapePoint(S, s0), b = shapePoint(S, s1); const pts = [[a[0], a[1]]];
  for (let k = a[2]; k < b[2]; k++) pts.push(S.pts[k]);
  pts.push([b[0], b[1]]); return pts;
}
// a GTFS shape laid onto the road graph: sampled every 4 m, each sample moved to the centreline of the road it runs along
// (heading-aligned, one-way aware, preferring to stay on the same or a connected edge). Same along-route parameter as the raw shape.
function snapShape(S) {
  if (S.snap) return S.snap;
  // the cheapest row of roads over the whole line, not the nearest road at each place: hopping to a road beside it, to one that does not join, or to one on another level costs
  const pts = [], cum = [], Q = [], F = [], joined = (a, b) => a === b || ea[a] === ea[b] || ea[a] === eb[b] || eb[a] === ea[b] || eb[a] === eb[b]; let cost = [0], prev = [null]; onRamps(1);
  for (let s = 0; ; s = Math.min(S.len, s + 4)) {
    const p = shapePoint(S, s), a = shapePoint(S, Math.max(0, s - 3)), b = shapePoint(S, Math.min(S.len, s + 3));
    let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L; const near = nearEdges(p[0], p[1], 26), C = [];
    for (const q of near) { const dot = q.dx * dx + q.dy * dy, k = q.d + 12 * (1 - Math.abs(dot)) + (ed[q.e] && dot < -0.3 ? 25 : 0); C.push({ e: q.e, x: q.px, y: q.py, k, a: Math.atan2(q.dy, q.dx), z: 0 }); }
    C.sort((u, v) => u.k - v.k); if (C.length > 9) C.length = 9; if (!C.length) C.push({ e: -1, x: p[0], y: p[1], k: 0, z: 0 }); else for (const c of C) c.z = rideLevel(c.x, c.y, c.a);
    const c2 = [], f2 = []; for (const c of C) { let m = 1e9, f = 0; prev.forEach((o, j) => { let t = cost[j]; if (o && o.e >= 0 && c.e >= 0) t += Math.max(0, Math.hypot(c.x - o.x, c.y - o.y) - 5) * 1.5 + (o.e === c.e ? 0 : joined(o.e, c.e) ? 1 : 30) + Math.min(200, Math.max(0, Math.abs(c.z - o.z) - 0.7) * 14); if (t < m) { m = t; f = j; } }); c2.push(m + c.k); f2.push(f); }
    Q.push(C); F.push(f2); cost = c2; prev = C; cum.push(s); if (s >= S.len) break;
  }
  onRamps(0); for (let i = Q.length - 1, j = cost.indexOf(Math.min(...cost)); i >= 0; i--) { pts[i] = [Q[i][j].x, Q[i][j].y]; j = F[i][j]; }
  return (S.snap = { pts, cum, len: S.len });
}
function alignedEdge(x, y, dx, dy) { // the road under a point, for lane geometry
  let best = -1, bs = Infinity;
  for (const q of nearEdges(x, y, 14)) { const sc = q.d + 8 * (1 - Math.abs(q.dx * dx + q.dy * dy)); if (sc < bs) { bs = sc; best = q.e; } }
  return best;
}
function prepareShapeRide(r) {
  const S = SHAPES[r.rt.sh]; r.sp = r.sp || [];
  for (let i = r.sp.length; i < r.p.length; i++) {
    const prev = i ? r.sp[i - 1].s : 0, q = projShape(S, r.p[i].x, r.p[i].y, i ? prev : 0);
    r.sp[i] = { s: i ? Math.max(prev, q.s) : q.s, d: q.d };
  }
  const off = r.sp.filter((q) => q.d > 45).length;
  if (r.p.length >= 3 && off > r.p.length / 2) { r.noShape = true; r.legs = null; r.sp = null; return false; } // the bus is not on its published route
  r.legs = r.legs || []; const SS = r.rail ? S : snapShape(S); // buses drive the road centreline, trains their track
  for (let i = r.legs.length; i < r.p.length - 1; i++) {
    const s0 = r.sp[i].s, s1 = Math.max(s0, r.sp[i + 1].s);
    const pts = s1 - s0 < 0.5 ? [shapePoint(SS, s0).slice(0, 2), shapePoint(SS, s0).slice(0, 2)] : shapeSub(SS, s0, s1);
    const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const segE = []; for (let k = 0; k < pts.length - 1; k++) { const mx = (pts[k][0] + pts[k + 1][0]) / 2, my = (pts[k][1] + pts[k + 1][1]) / 2, L = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]) || 1; segE.push(r.rail ? -1 : alignedEdge(mx, my, (pts[k + 1][0] - pts[k][0]) / L, (pts[k + 1][1] - pts[k][1]) / L)); }
    r.legs[i] = { pts, cum, segE, s0, s1, shape: true };
    recordSpeed(r, i);
  }
  return true;
}
const edgeSpeedSum = new Float64Array(GE), edgeSpeedW = new Float64Array(GE); let speedDirty = true;
function recordSpeed(r, i) {
  const leg = r.legs[i], a = r.p[i], b = r.p[i + 1], dt = b.t - a.t, L = leg.cum[leg.cum.length - 1];
  if (r.rail || dt < 20 || dt > 300 || L < 20) return;
  const v = (L / dt) * 3.6; if (v > 90) return;
  for (let k = 0; k < leg.pts.length - 1; k++) { const e = leg.segE[Math.min(k, leg.segE.length - 1)]; if (e == null || e < 0) continue; const w = leg.cum[k + 1] - leg.cum[k]; edgeSpeedSum[e] += v * w; edgeSpeedW[e] += w; }
  speedDirty = true;
}
function prepareRide(r) {
  if (r.legs && r.legs.length === r.p.length - 1) return;
  if (r.rt && r.rt.sh >= 0 && !r.noShape && prepareShapeRide(r)) return;
  r.cand = r.cand || []; r.match = r.match || []; r.legs = r.legs || [];
  for (let i = r.match.length; i < r.p.length; i++) { r.cand[i] = candidates(r.p[i]); r.match[i] = r.cand[i][0] || { e: -1, px: r.p[i].x, py: r.p[i].y, t: 0 }; }
  for (let i = r.legs.length; i < r.p.length - 1; i++) {
    const A = r.match[i]; let best = null, bestS = Infinity, bestB = null;
    const gps = Math.hypot(r.p[i + 1].x - r.p[i].x, r.p[i + 1].y - r.p[i].y);
    // A GPS fix between carriageways must be reachable from the previous
    // report and allow onward travel. Check the next leg when the nearest
    // candidate would send the bus back along the road it just travelled.
    if (A.e >= 0) {
      const next = r.p[i + 2];
      const onward = next && Math.hypot(next.x - r.p[i + 1].x, next.y - r.p[i + 1].y);
      const offer = (from, to) => {
        const rt = route(from, to, true);
        if (!rt) return;
        let score = Math.abs(rt.cost - gps) + 2 * to.score + (from === A ? 0 : 2 * from.score);
        if (score >= bestS) return;
        if (onward > 50) {
          let detour = Infinity;
          for (const q of r.cand[i + 2]) {
            const continuation = route(to, q, true);
            if (continuation) detour = Math.min(detour, continuation.cost - onward);
            if (detour <= 50) break;
          }
          score += Math.max(0, Math.min(350, detour - 50));
        }
        if (score < bestS) { bestS = score; best = rt; bestB = to; r.match[i] = from; }
      };
      const goals = r.cand[i + 1];
      for (const to of goals) {
        offer(A, to);
        if (bestS < 25) break;
      }
      if (bestS > 110 && gps > 60) {
        const nearby = (p, existing) => {
          const seen = new Set(existing.map(q => q.e));
          return nearEdges(p.x, p.y, Math.min(70, gps / 3))
            .filter(q => !seen.has(q.e)).sort((a, b) => a.d - b.d)
            .slice(0, 10).map(q => ({ ...q, score: q.d + 12 }));
        };
        for (const to of nearby(r.p[i + 1], goals)) offer(A, to);
        // The first fix has no incoming leg to preserve.
        if (!i && bestS > 110) {
          for (const from of r.cand[0].slice(1).concat(nearby(r.p[0], r.cand[0]))) {
            for (const to of goals) offer(from, to);
            if (bestS < 50) break;
          }
        }
      }
      if (!best) for (const to of goals) {
        const rt = route(A, to, false);
        if (!rt) continue;
        const score = Math.abs(rt.cost - gps) + 2 * to.score;
        if (score < bestS) { bestS = score; best = rt; bestB = to; }
      }
    }
    if (bestB) r.match[i + 1] = bestB;
    const pts = best ? best.pts : [[A.px, A.py], [r.match[i + 1].px, r.match[i + 1].py]];
    const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    r.legs[i] = { pts, cum, segE: best ? best.segE : [r.match[i + 1].e >= 0 ? r.match[i + 1].e : A.e], fallback: !best };
    recordSpeed(r, i);
  }
}
function busAt(r, t) {
  const p = r.p; if (t < p[0].t || t > p[p.length - 1].t + 40) return null;
  prepareRide(r);
  let i = 0; while (i < p.length - 2 && p[i + 1].t <= t) i++;
  if (t >= p[p.length - 1].t) i = p.length - 2;
  const leg = r.legs[i], a = p[i], b = p[i + 1];
  const f = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 1;
  const total = leg.cum[leg.cum.length - 1], s = f * total;
  let k = 1; while (k < leg.cum.length - 1 && leg.cum[k] < s) k++;
  const p0 = leg.pts[k - 1], p1 = leg.pts[k], seg = leg.cum[k] - leg.cum[k - 1] || 1, u = Math.max(0, Math.min(1, (s - leg.cum[k - 1]) / seg));
  let dx = p1[0] - p0[0], dy = p1[1] - p0[1]; const L = Math.hypot(dx, dy);
  if (L < 0.5) { const hb = (a.b * Math.PI) / 180; dx = Math.sin(hb); dy = Math.cos(hb); } else { dx /= L; dy /= L; }
  const cx = p0[0] + (p1[0] - p0[0]) * u, cy = p0[1] + (p1[1] - p0[1]) * u;
  const kmh = b.t > a.t ? Math.round((total / (b.t - a.t)) * 3.6) : 0;
  const e = leg.segE ? leg.segE[Math.min(k - 1, leg.segE.length - 1)] : -1;
  return { cx, cy, x: cx, y: cy, dx, dy, e: e ?? -1, yaw: Math.atan2(dy, dx), kmh: f < 1 ? kmh : 0, last: a.t, sAlong: leg.shape ? leg.s0 + s : null, legI: i, sLeg: s };
}

await tick();
// ---- bus models: one livery per operator (company colours and name; approximate), LED destination sign up front
const LIVERY = {
  'דן': { name: 'דן', c: ['#ffffff', '#1d4f91', '#3fa9e0'] }, 'דן נתיבים בעמ': { name: 'דן', c: ['#ffffff', '#1d4f91', '#3fa9e0'] },
  'דן בדרום': { name: 'דן בדרום', c: ['#ffffff', '#1d4f91', '#3fa9e0'] }, 'דן בצפון': { name: 'דן בצפון', c: ['#ffffff', '#1d4f91', '#3fa9e0'] },
  'אגד': { name: 'אגד', c: ['#ffffff', '#00843d', '#7cc142'] }, 'מטרופולין': { name: 'מטרופולין', c: ['#ffffff', '#0b4ea2', '#f39200'] },
  'סופרבוס': { name: 'סופרבוס', c: ['#ffffff', '#d4202a', '#1d3f8f'] }, 'קווים': { name: 'קווים', c: ['#ffffff', '#0096c7', '#8dc63f'] },
  'אלקטרה אפיקים': { name: 'אלקטרה אפיקים', c: ['#ffffff', '#6a2c91', '#e5007d'] }, 'אקסטרה': { name: 'אקסטרה', c: ['#ffffff', '#c8102e', '#3a3a3a'] },
  'תנופה': { name: 'תנופה', c: ['#ffffff', '#00843d', '#f2c200'] }, 'בית שמש אקספרס': { name: 'בית שמש אקספרס', c: ['#ffffff', '#d71920', '#2b2b2b'] },
  'נתיב אקספרס': { name: 'נתיב אקספרס', c: ['#ffffff', '#0072bc', '#00a650'] }, 'גלים': { name: 'גלים', c: ['#ffffff', '#0072bc', '#8ccbee'] },
  'יונייטד טורס': { name: 'יונייטד טורס', c: ['#ffffff', '#273c75', '#c0392b'] }, 'רכבת ישראל': { name: 'רכבת ישראל · שאטל', c: ['#ffffff', '#1f3f73', '#e2231a'] },
};
const GENERIC = { name: '', c: ['#f1f1ef', '#59636b', '#9aa5ad'] };
const opColor = (op) => (LIVERY[op] || GENERIC).c[1];
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// Liveries are drawn at 128 px per metre. The right-hand side has the three doors; the left has the driver's window
// and an unbroken row of passenger windows. u runs rear-to-front on the right side and front-to-rear on the left.
const shade = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };
function sideTexture(L, right) {
  const [base, main, accent] = L.c;
  return canvasTex(1536, 372, (x, w, h) => {
    const X = (m) => (right ? m : 12 - m) / 12 * w, Y = (m) => h - (m - 0.25) / 2.9 * h, S = w / 12; // metres from the rear / above the road -> pixels
    const rect = (m0, m1, y0, y1, fill) => { x.fillStyle = fill; const a = Math.min(X(m0), X(m1)); x.fillRect(a, Y(y1), Math.abs(X(m1) - X(m0)), Y(y0) - Y(y1)); };
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.10)'); x.fillStyle = g; x.fillRect(0, 0, w, h); // the body curves under
    rect(0, 12, 0.25, 0.98, main); rect(0, 12, 0.25, 0.42, shade(main, 0.55)); // skirt and its dark sill
    x.fillStyle = accent; x.beginPath(); for (const [m, y] of [[2.0, 0.98], [6.6, 1.48], [11.4, 1.48], [11.4, 1.3], [7.0, 1.3], [3.6, 0.98]]) x.lineTo(X(m), Y(y)); x.fill(); // the stripe that rises towards the front
    // glazing: one dark band, panes divided by thin pillars, a hopper vent across the top of each, sky in the glass
    const gy0 = 1.55, gy1 = 2.72; rect(0.25, 11.72, gy0 - 0.03, gy1 + 0.03, '#0d1114');
    const pane = (m0, m1, y0 = gy0, y1 = gy1) => { const a = Math.min(X(m0), X(m1)), ww = Math.abs(X(m1) - X(m0)), gg = x.createLinearGradient(0, Y(y1), 0, Y(y0)); gg.addColorStop(0, '#3f5666'); gg.addColorStop(0.35, '#22313b'); gg.addColorStop(1, '#141d24'); x.fillStyle = gg; x.fillRect(a + 3, Y(y1), ww - 6, Y(y0) - Y(y1));
      x.fillStyle = 'rgba(255,255,255,0.07)'; x.beginPath(); x.moveTo(a + ww * 0.15, Y(y1)); x.lineTo(a + ww * 0.45, Y(y1)); x.lineTo(a + ww * 0.25, Y(y0)); x.lineTo(a - ww * 0.05 + 6, Y(y0)); x.fill(); };
    const doors = right ? [[1.55, 2.85], [5.75, 7.05], [10.25, 11.45]] : [], panes = [];
    let m = 0.32; while (m < 11.6) { const d = doors.find(([a, b2]) => m + 0.2 > a && m < b2); if (d) { m = d[1] + 0.05; continue; } const nextDoor = doors.find(([a]) => a > m), end = Math.min(m + 1.42, nextDoor ? nextDoor[0] - 0.05 : 11.68); if (end - m > 0.35) panes.push([m, end]); m = end + 0.06; }
    for (const [a, b2] of panes) { pane(a, b2); if (b2 - a > 0.9) rect(a + 0.03, b2 - 0.03, gy1 - 0.36, gy1 - 0.34, '#0d1114'); }
    for (const [a, b2] of doors) { // double-leaf doors glazed almost to the floor, in a dark frame, with the yellow grab rails showing
      rect(a - 0.04, b2 + 0.04, 0.4, 2.78, '#15191c'); const mid = (a + b2) / 2; pane(a, mid - 0.02, 0.62, 2.68); pane(mid + 0.02, b2, 0.62, 2.68);
      rect(mid - 0.015, mid + 0.015, 0.4, 2.78, '#07090a'); rect(a + 0.12, a + 0.15, 1.0, 1.9, '#d9b21c'); rect(b2 - 0.15, b2 - 0.12, 1.0, 1.9, '#d9b21c'); }
    if (!right) { rect(0.35, 0.37, 0.5, 2.9, 'rgba(0,0,0,0.25)'); } // driver's cab shut line
    for (const wm of [2.4, 9.6]) { x.fillStyle = '#090a0b'; x.beginPath(); x.arc(X(wm), Y(0.25), S * 0.66, Math.PI, 0); x.fill(); x.strokeStyle = shade(main, 0.4); x.lineWidth = 4; x.beginPath(); x.arc(X(wm), Y(0.25), S * 0.66, Math.PI, 0); x.stroke(); } // wheel arches
    x.strokeStyle = 'rgba(0,0,0,0.22)'; x.lineWidth = 2; for (const lm of [0.6, 3.6, 4.9, 8.2, 11.6]) { x.beginPath(); x.moveTo(X(lm), Y(0.98)); x.lineTo(X(lm), Y(0.3)); x.stroke(); } // skirt panel joints
    x.beginPath(); x.moveTo(0, Y(1.5)); x.lineTo(w, Y(1.5)); x.stroke(); x.beginPath(); x.moveTo(0, Y(2.86)); x.lineTo(w, Y(2.86)); x.stroke();
    for (const lm of [0.5, 4.3, 8.9, 11.5]) rect(lm - 0.06, lm + 0.06, 0.86, 0.92, '#f0a020'); // side marker lamps
    rect(right ? 0.5 : 0.5, 1.5, 0.5, 0.9, shade(main, 0.75)); for (let k = 0; k < 6; k++) rect(0.56, 1.44, 0.54 + k * 0.06, 0.57 + k * 0.06, shade(main, 0.45)); // engine bay louvres at the rear
    if (L.name) { x.save(); x.font = `700 ${Math.round(S * 0.34)}px Heebo, Arial, sans-serif`; x.direction = 'rtl'; x.textAlign = 'center'; x.fillStyle = main; x.fillText(L.name, X(right ? 4.3 : 4.6), Y(1.1)); x.restore(); }
  });
}
const frontTex = (L) => canvasTex(512, 584, (x, w, h) => {
  const [base, main] = L.c, Y = (m) => h - (m - 0.25) / 2.9 * h, Z = (m) => (m + 1.275) / 2.55 * w, rect = (z0, z1, y0, y1, fill) => { x.fillStyle = fill; x.fillRect(Z(z0), Y(y1), Z(z1) - Z(z0), Y(y0) - Y(y1)); };
  x.fillStyle = base; x.fillRect(0, 0, w, h); rect(-1.3, 1.3, 0.25, 0.95, main);
  rect(-1.2, 1.2, 2.58, 3.08, '#0b0d0f'); // destination box behind the LED sign
  const g = x.createLinearGradient(0, Y(2.56), 0, Y(1.12)); g.addColorStop(0, '#42596a'); g.addColorStop(0.4, '#202d36'); g.addColorStop(1, '#11181d'); x.fillStyle = '#0b0d0f'; x.fillRect(Z(-1.22), Y(2.6), Z(1.22) - Z(-1.22), Y(1.06) - Y(2.6)); x.fillStyle = g; x.fillRect(Z(-1.17), Y(2.56), Z(1.17) - Z(-1.17), Y(1.12) - Y(2.56)); // windscreen
  x.fillStyle = 'rgba(255,255,255,0.08)'; x.beginPath(); x.moveTo(Z(-0.9), Y(2.56)); x.lineTo(Z(-0.2), Y(2.56)); x.lineTo(Z(-0.7), Y(1.12)); x.lineTo(Z(-1.17), Y(1.12)); x.fill();
  rect(-0.012, 0.012, 1.12, 2.56, '#0b0d0f'); x.strokeStyle = '#07090a'; x.lineWidth = 4; for (const z of [-0.55, 0.62]) { x.beginPath(); x.moveTo(Z(z), Y(1.14)); x.lineTo(Z(z + 0.42), Y(1.75)); x.stroke(); } // centre pillar and wipers
  rect(-1.275, 1.275, 0.25, 0.5, '#1a1d20'); rect(-0.5, 0.5, 0.52, 0.86, '#15181b'); for (let k = 0; k < 5; k++) rect(-0.46, 0.46, 0.55 + k * 0.065, 0.58 + k * 0.065, '#2c3136'); // bumper and grille
  for (const sd of [-1, 1]) { x.fillStyle = '#1c2024'; x.fillRect(Z(sd * 0.92) - 44, Y(0.92), 88, Y(0.56) - Y(0.92)); for (const [dz, col, r] of [[-0.11, '#fdf6d8', 15], [0.1, '#e8f1f6', 12]]) { x.fillStyle = col; x.beginPath(); x.arc(Z(sd * 0.92 + dz * sd), Y(0.76), r, 0, 7); x.fill(); } x.fillStyle = '#f0a020'; x.fillRect(Z(sd * 1.16) - 8, Y(0.9), 16, 14); }
  rect(-0.26, 0.26, 0.3, 0.44, '#f2c81e'); x.fillStyle = '#111'; x.font = '700 22px IBM Plex Mono, monospace'; x.textAlign = 'center'; x.fillText('12-345-67', Z(0), Y(0.33)); // number plate
  if (L.name) { x.font = '700 30px Heebo, Arial, sans-serif'; x.direction = 'rtl'; x.fillStyle = base; x.fillText(L.name, Z(0), Y(0.9) + 4); }
});
const backTex = (L) => canvasTex(512, 584, (x, w, h) => {
  const [base, main] = L.c, Y = (m) => h - (m - 0.25) / 2.9 * h, Z = (m) => (m + 1.275) / 2.55 * w, rect = (z0, z1, y0, y1, fill) => { x.fillStyle = fill; x.fillRect(Z(z0), Y(y1), Z(z1) - Z(z0), Y(y0) - Y(y1)); };
  x.fillStyle = base; x.fillRect(0, 0, w, h); rect(-1.3, 1.3, 0.25, 0.95, main);
  rect(-0.98, 0.98, 1.86, 2.74, '#0b0d0f'); const g = x.createLinearGradient(0, Y(2.7), 0, Y(1.9)); g.addColorStop(0, '#3a4f5e'); g.addColorStop(1, '#141c22'); x.fillStyle = g; x.fillRect(Z(-0.93), Y(2.7), Z(0.93) - Z(-0.93), Y(1.9) - Y(2.7)); // rear window
  rect(-0.9, 0.9, 1.0, 1.72, shade(base, 0.86)); for (let k = 0; k < 9; k++) rect(-0.84, 0.84, 1.05 + k * 0.073, 1.085 + k * 0.073, shade(base, 0.55)); // engine cover louvres
  for (const sd of [-1, 1]) { x.fillStyle = '#17191c'; x.fillRect(Z(sd * 1.1) - 24, Y(1.72), 48, Y(0.98) - Y(1.72)); [['#d21f1f', 1.55], ['#f0a020', 1.34], ['#d21f1f', 1.13]].forEach(([col, y]) => { x.fillStyle = col; x.beginPath(); x.arc(Z(sd * 1.1), Y(y), 15, 0, 7); x.fill(); }); }
  rect(-0.3, 0.3, 2.8, 3.06, '#0b0d0f'); // route number box
  rect(-1.275, 1.275, 0.25, 0.5, '#1a1d20'); rect(-0.26, 0.26, 0.56, 0.7, '#f2c81e'); x.fillStyle = '#111'; x.font = '700 22px IBM Plex Mono, monospace'; x.textAlign = 'center'; x.fillText('12-345-67', Z(0), Y(0.59));
});
const roofTex = canvasTex(512, 128, (x, w, h) => { x.fillStyle = '#e3e5e4'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(0,0,0,0.12)'; x.lineWidth = 2; for (let k = 1; k < 8; k++) { x.beginPath(); x.moveTo(k * w / 8, 6); x.lineTo(k * w / 8, h - 6); x.stroke(); } x.strokeRect(6, 6, w - 12, h - 12); x.fillStyle = '#c9cdcc'; for (const u of [0.2, 0.62]) x.fillRect(u * w, h * 0.3, w * 0.06, h * 0.4); });
const busBodyGeo = new THREE.BoxGeometry(12, 2.9, 2.55); busBodyGeo.translate(0, 0.25 + 1.45, 0);
const roofMat = new Lit({ map: roofTex }), floorMat = fading(new Lit({ color: 0x15171a })); fading(roofMat);
// what a box cannot show, as shared geometry drawn with every bus: wheels, bumpers, mirrors, the roof air-conditioning pod
const busKitGeo = (() => {
  const parts = [], cyl = (r, wd, x, z, hex) => { const g = new THREE.CylinderGeometry(r, r, wd, 16); g.rotateX(Math.PI / 2); g.translate(x, 0.38, z); parts.push(colored(g, hex)); };
  for (const x of [-3.6, 3.6]) for (const z of [-1.16, 1.16]) { cyl(0.5, 0.3, x, z, 0x121316); cyl(0.3, 0.32, x, z, 0x8f9498); cyl(0.12, 0.34, x, z, 0x3a3e42); }
  parts.push(colored(boxAt(0.14, 0.3, 2.6, 6.03, 0.25, 0), 0x1b1e21), colored(boxAt(0.14, 0.3, 2.6, -6.03, 0.25, 0), 0x1b1e21), colored(boxAt(11.2, 0.18, 2.3, 0, 0.1, 0), 0x101113));
  for (const z of [-1, 1]) parts.push(colored(boxAt(0.5, 0.05, 0.05, 6.15, 2.72, z * 1.36), 0x15171a), colored(boxAt(0.09, 0.46, 0.24, 6.38, 2.28, z * 1.42), 0x15171a), colored(boxAt(0.02, 0.38, 0.18, 6.33, 2.32, z * 1.42), 0x8fa3b0));
  parts.push(colored(boxAt(2.9, 0.26, 1.7, -1.2, 3.15, 0), 0xd6d9d8), colored(boxAt(2.5, 0.05, 1.3, -1.2, 3.41, 0), 0x9ea4a6), colored(boxAt(1.2, 0.16, 1.4, 3.4, 3.15, 0), 0xd6d9d8), colored(boxAt(0.7, 0.08, 0.7, -4.6, 3.15, 0), 0xc4c8c7));
  return mergeGeometries(parts);
})();
const MAXB = 2000;
const busGroup = new THREE.Group(); scene.add(busGroup);
const busMesh = { count: 0, visible: true }; // totals across operators
const opMeshes = new Map(); let busNight = 0;
// after dark a vehicle is lit like the street around it: its paint is toned down with the night instead of glowing, so a white bus is not a white shape in a dark street
const busTone = (mt) => { if (!mt.color) return; if (!mt.userData.c0) { mt.userData.c0 = mt.color.clone(); if (mt.map && mt.emissive && !mt.emissiveMap) { mt.emissiveMap = mt.map; mt.userData.self = true; mt.needsUpdate = true; } }
  mt.color.copy(mt.userData.c0).multiplyScalar(1 - 0.28 * busNight); if (mt.userData.self) mt.emissive.setScalar(0.11 * busNight); }; // its own livery, faintly: the street light it catches
const fadeOf = () => new THREE.InstancedBufferAttribute(new Float32Array(MAXB).fill(1), 1); busKitGeo.setAttribute('aFade', fadeOf());
const busKit = new THREE.InstancedMesh(busKitGeo, fading(new Lit({ vertexColors: true })), MAXB); busKit.count = 0; Object.assign(busKit.userData, { ride: 'x', half: 4.2 }); busKit.castShadow = true; busKit.frustumCulled = false; busGroup.add(busKit);
// A single shared street probe follows the closest detailed vehicle.
let busShadow, busProbe, probeDistance = Infinity, ribs;
const probeMatrix = new THREE.Matrix4(), carProbeMatrix = new THREE.Matrix4(), busMaps = new Map();
function opMesh(op, style, detail, doors = 0, rear = false) {
  const key = style ? [style[1],detail,doors,rear].join('/') : LIVERY[op] ? op : '_generic';
  let m = opMeshes.get(key); if (m) return m;
  const L = LIVERY[op] || GENERIC, small = LOWQ || PHONE.matches;
  const model = detail && !rear ? coachModel(small, colored) : null;
  const geo = rear ? trailerGeometry(colored) : model ? model.geo : busBodyGeo.clone();
  geo.setAttribute('aFade', fadeOf());
  const face = (name, original, kind = name) => {
    const mapKey = [style?.[1],detail,name,kind === 'side' && rear, name === 'right' && doors].join('/');
    if (style && !busMaps.has(mapKey)) busMaps.set(mapKey, panel(name,small,style,doors || 3,!detail,rear));
    const material = new Lit({ map: style ? busMaps.get(mapKey) : original() });
    return fading(model && kind === 'front' ? material : litBus(material,kind));
  };
  const materials = [rear ? floorMat : face('front', () => frontTex(L)), doors && !rear ? floorMat : face('back', () => backTex(L)),
    roofMat, floorMat, face('right', () => sideTexture(L,true),'side'), face('left', () => sideTexture(L,false),'side')];
  if (detail) {
    busProbe ??= reflections(small);
    for (const i of [0,1,4,5]) if (materials[i] !== floorMat) busProbe.finish(materials[i], i === 0, busU.uBusN, SUN_DIR);
  }
  if (model || rear) {
    const hardware = new Lit({ vertexColors:true, roughness:.43, metalness:.24 });
    if (model) busProbe.lamps(hardware,busU.uBusN);
    materials.push(fading(rolling(hardware)));
    geo.setAttribute('aRoll', new THREE.InstancedBufferAttribute(new Float32Array(MAXB),1));
    if (model) materials.push(busShadow ??= fading(model.shadow));
  }
  m = new THREE.InstancedMesh(geo, materials, MAXB);
  for (const mt of m.material) busTone(mt);
  m.count = 0; m.castShadow = true; m.frustumCulled = false; m.userData = { kind: 'bus', ride: 'x', half: 4.2, slots: new Int32Array(MAXB) }; busGroup.add(m); opMeshes.set(key, m); return m;
}
// LED sign atlas: 2 columns x 64 rows of 1024x32 px slots; the shader samples it as a dot matrix and scrolls long destinations
const NUM_PX_FN = 0; const SLOT_H = 40, SIGN_DOTS_X = 110, SIGN_DOTS_Y = 20, PX_PER_DOT = SLOT_H / SIGN_DOTS_Y, NUM_DOTS = 36, SIGN_ROWS = Math.floor(2048 / SLOT_H), NUM_PX = NUM_DOTS * (SLOT_H / SIGN_DOTS_Y);
const atlasCanvas = document.createElement('canvas'); atlasCanvas.width = 2048; atlasCanvas.height = 2048;
const atlasCtx = atlasCanvas.getContext('2d'); atlasCtx.fillStyle = '#000'; atlasCtx.fillRect(0, 0, 2048, 2048);
const atlasTex = new THREE.CanvasTexture(atlasCanvas); atlasTex.minFilter = atlasTex.magFilter = THREE.NearestFilter; atlasTex.generateMipmaps = false;
const signSlots = new Map(), freeSlots = []; for (let i = SIGN_ROWS * 2 - 1; i >= 1; i--) freeSlots.push(i); // slot 0 stays blank
let atlasDirty = false, atlasUploaded = 0;
function signSlot(r) {
  const en = r.toEn && Math.floor(performance.now() / 4500) % 2 === 1, destTxt = en ? r.toEn : (r.to || '');
  const key = `${r.line}|${destTxt}`; let sl = signSlots.get(r.id);
  if (!sl) { const i = freeSlots.pop(); if (i == null) return null; sl = { i, key: '', w: 0, seen: 0 }; signSlots.set(r.id, sl); }
  sl.seen = clock;
  if (sl.key !== key) {
    sl.key = key; const col = sl.i % 2, row = Math.floor(sl.i / 2), x0 = col * 1024, y0 = row * SLOT_H, c = atlasCtx;
    c.fillStyle = '#000'; c.fillRect(x0, y0, 1024, SLOT_H); c.fillStyle = '#fff'; c.textBaseline = 'middle';
    c.font = '700 34px Heebo, Arial, sans-serif'; c.direction = 'ltr'; c.textAlign = 'center'; c.fillText(r.line === '?' ? '' : r.line, x0 + NUM_DOTS * PX_PER_DOT / 2, y0 + SLOT_H / 2 + 1, NUM_DOTS * PX_PER_DOT - 2);
    const dest = destTxt; c.font = '700 30px Heebo, Arial, sans-serif'; c.direction = en ? 'ltr' : 'rtl'; c.textAlign = 'right';
    const tw = Math.min(1024 - NUM_PX - 4, Math.ceil(c.measureText(dest).width) + 4); c.fillText(dest, x0 + NUM_PX + tw, y0 + SLOT_H / 2 + 1, 960);
    sl.w = tw; atlasDirty = true;
  }
  return sl;
}
const signGeo = (() => {
  const front = new THREE.PlaneGeometry(2.3, 0.42); front.rotateY(Math.PI / 2); front.translate(6.012, 2.82, 0);
  const side = new THREE.PlaneGeometry(1.5, 0.27); side.translate(3.2, 2.48, 1.285);
  return mergeGeometries([front, side]);
})();
const signAttr = new THREE.InstancedBufferAttribute(new Float32Array(400 * 3), 3); signGeo.setAttribute('aSign', signAttr);
const signMat = new THREE.ShaderMaterial({
  uniforms: { uAtlas: { value: atlasTex }, uTime: { value: 0 } },
  vertexShader: `attribute vec3 aSign; varying vec2 vUv; varying vec3 vSign;
    void main() { vUv = uv; vSign = aSign;
      vec3 p = position;
      // A negative slot width selects the narrower display of the detailed bodies.
      if (aSign.z < 0.) {
        vSign.z = -aSign.z;
        if (p.x > 6.) { p.z *= .54; p.y = 2.774 + (p.y - 2.82)*.8; } // between the two badges
      }
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }`,
  fragmentShader: `uniform sampler2D uAtlas; uniform float uTime; varying vec2 vUv; varying vec3 vSign;
    const float DX = ${SIGN_DOTS_X}.0, DY = ${SIGN_DOTS_Y}.0, NUM = ${NUM_DOTS}.0, PX = ${PX_PER_DOT.toFixed(5)}, SH = ${SLOT_H}.0, NP = ${NUM_DOTS * PX_PER_DOT}.0;
    void main() {
      vec2 dot = vec2(floor(vUv.x * DX), floor((1.0 - vUv.y) * DY));
      float px;
      if (dot.x < NUM) px = (dot.x + 0.5) * PX;
      else {
        float vis = (DX - NUM) * PX, w = vSign.z, local = (dot.x - NUM + 0.5) * PX;
        if (w <= vis) { px = NP + local - (vis - w); if (px < NP) px = -1.0; } // right-aligned, Hebrew reads from the right
        else { float off = mod(uTime * 26.0, w + vis); px = NP + local + w - off; if (px < NP || px > NP + w) px = -1.0; }
      }
      float lit = 0.0;
      if (px >= 0.0) { vec2 a = vec2((vSign.x * 1024.0 + px) / 2048.0, 1.0 - (vSign.y * SH + (dot.y + 0.5) * PX) / 2048.0); lit = step(0.45, texture2D(uAtlas, a).r); }
      vec2 f = fract(vec2(vUv.x * DX, (1.0 - vUv.y) * DY)) - 0.5; float round = smoothstep(0.48, 0.32, length(f));
      vec3 led = mix(vec3(0.07, 0.05, 0.03), vec3(1.0, 0.66, 0.12) * 1.6, lit) * round;
      // from further away single LEDs are smaller than a pixel and the dot grid turns to noise: blend to the filtered glyphs, drawn solid and brighter
      float far = smoothstep(0.3, 0.75, max(fwidth(vUv.x * DX), fwidth(vUv.y * DY)));
      if (far > 0.0) {
        float cxd = vUv.x * DX, pxs;
        if (cxd < NUM) pxs = cxd * PX;
        else { float vis = (DX - NUM) * PX, w = vSign.z, local = (cxd - NUM) * PX;
          if (w <= vis) { pxs = NP + local - (vis - w); if (pxs < NP) pxs = -1.0; }
          else { float off = mod(uTime * 26.0, w + vis); pxs = NP + local + w - off; if (pxs < NP || pxs > NP + w) pxs = -1.0; } }
        float ls = 0.0; if (pxs >= 0.0) { vec2 a2 = vec2((vSign.x * 1024.0 + pxs) / 2048.0, 1.0 - (vSign.y * SH + (1.0 - vUv.y) * DY * PX) / 2048.0); ls = smoothstep(0.18, 0.5, texture2D(uAtlas, a2).r); }
        led = mix(led, mix(vec3(0.05, 0.04, 0.03), vec3(1.0, 0.7, 0.16) * 1.9, ls), far);
      }
      gl_FragColor = vec4(led + vec3(0.015), 1.0);
    }`,
});
const signMesh = new THREE.InstancedMesh(signGeo, signMat, 400); signMesh.count = 0; Object.assign(signMesh.userData, { ride: 'x', half: 4.2 }); signMesh.frustumCulled = false; busGroup.add(signMesh);
// Red Line light rail (Tevel): three-car tram on its track, translucent where the track runs underground
await tick();
// ---- light rail: a five-section low-floor tram, 33 m. Each section is its own piece, so the train bends through curves.
// Sides and ends are drawn at 128 px per metre like the buses; a second drawing of the glazing alone lights the saloon at night.
const TRAM_LEN = { cab: 7.4, short: 4.9, mid: 7.6 }, TRAM_Y0 = 0.22, TRAM_H = 3.1, TRAM_W = 2.65, TRAM_RED = '#d7192d';
const TRAM_PARTS = [['cab', 12.8, 0], ['short', 6.45, 0], ['mid', 0, 0], ['short', -6.45, 0], ['cab', -12.8, Math.PI]]; // section, centre along the train, turned round
function tramSide(kind, right, glow) {
  const L = TRAM_LEN[kind];
  return canvasTex(Math.round(L * 128), 400, (x, w, h) => {
    const X = (m) => (right ? m : L - m) / L * w, Y = (m) => h - (m - TRAM_Y0) / TRAM_H * h;
    const rect = (m0, m1, y0, y1, fill) => { x.fillStyle = fill; const a = Math.min(X(m0), X(m1)); x.fillRect(a, Y(y1), Math.abs(X(m1) - X(m0)), Y(y0) - Y(y1)); };
    const poly = (pts, fill) => { x.fillStyle = fill; x.beginPath(); for (const [m, y] of pts) x.lineTo(X(m), Y(y)); x.fill(); };
    const gy0 = 1.2, gy1 = 2.62, doors = kind === 'cab' ? [[1.0, 2.4]] : kind === 'short' ? [[1.75, 3.15]] : [];
    if (glow) { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); }
    else {
      x.fillStyle = '#f3f4f2'; x.fillRect(0, 0, w, h);
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.12)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      rect(0, L, TRAM_Y0, 0.56, '#24282c'); rect(0, L, 0.56, 0.98, '#c3c8cb'); rect(0, L, 0.98, 1.02, '#9aa1a6'); // bogie skirt, grey lower panel and its upper edge
      rect(0, L, 2.84, 2.93, TRAM_RED); rect(0, L, 2.93, TRAM_Y0 + TRAM_H, '#d9dcdc'); // the line's colour along the cant rail, roof fairing above
      rect(0, L, gy0 - 0.05, gy1 + 0.05, '#0b0e11'); // one dark glazing band from end to end
      if (kind === 'cab') poly([[5.5, gy1 + 0.05], [7.4, gy1 + 0.05], [7.4, 0.98], [6.75, 0.98], [5.9, gy0 - 0.05]], '#0b0e11'); // the band sweeps down into the nose
    }
    const pane = (m0, m1, y0 = gy0, y1 = gy1) => { const a = Math.min(X(m0), X(m1)), ww = Math.abs(X(m1) - X(m0)), gg = x.createLinearGradient(0, Y(y1), 0, Y(y0));
      if (glow) { gg.addColorStop(0, '#fff3d6'); gg.addColorStop(0.45, '#c9b48e'); gg.addColorStop(1, '#5d5241'); } else { gg.addColorStop(0, '#42596a'); gg.addColorStop(0.35, '#22313b'); gg.addColorStop(1, '#131b21'); }
      x.fillStyle = gg; x.fillRect(a + 3, Y(y1), ww - 6, Y(y0) - Y(y1));
      if (!glow) { x.fillStyle = 'rgba(255,255,255,0.07)'; x.beginPath(); x.moveTo(a + ww * 0.15, Y(y1)); x.lineTo(a + ww * 0.45, Y(y1)); x.lineTo(a + ww * 0.25, Y(y0)); x.lineTo(a - ww * 0.05 + 6, Y(y0)); x.fill(); } };
    const end = kind === 'cab' ? 5.15 : L - 0.12; let m = 0.12;
    while (m < end - 0.3) { const d = doors.find(([p, q]) => m + 0.2 > p && m < q); if (d) { m = d[1] + 0.06; continue; } const nd = doors.find(([p]) => p > m), e = Math.min(m + 1.55, nd ? nd[0] - 0.06 : end); if (e - m > 0.3) pane(m, e); m = e + 0.05; }
    if (kind === 'cab' && !glow) pane(5.3, 6.5, 1.5, gy1); // the driver's side window: the cab stays dark at night
    for (const [p, q] of doors) { // sliding plug doors glazed nearly to the floor, with the open button and a door-edge strip
      const mid = (p + q) / 2;
      if (!glow) { rect(p - 0.05, q + 0.05, 0.5, 2.72, '#111417'); rect(p, q, 0.56, 0.74, '#e9eaea'); }
      pane(p, mid - 0.015, 0.76, 2.66); pane(mid + 0.015, q, 0.76, 2.66);
      if (!glow) { rect(mid - 0.012, mid + 0.012, 0.56, 2.7, '#050607'); rect(p, q, 0.5, 0.56, '#e6c21a'); x.fillStyle = '#2fbf6a'; x.beginPath(); x.arc(X(mid - 0.12), Y(1.32), 7, 0, 7); x.fill(); }
      else rect(p, q, 2.7, 2.78, '#ffb35a'); // the lamp over an open doorway
    }
    if (!glow) { x.strokeStyle = 'rgba(0,0,0,0.2)'; x.lineWidth = 2; for (let j = 1.9; j < L - 0.5; j += 1.9) { x.beginPath(); x.moveTo(X(j), Y(0.98)); x.lineTo(X(j), Y(0.3)); x.stroke(); } x.beginPath(); x.moveTo(0, Y(2.84)); x.lineTo(w, Y(2.84)); x.stroke(); }
  });
}
const tramEnd = (glow) => canvasTex(340, 400, (x, w, h) => {
  const Y = (m) => h - (m - TRAM_Y0) / TRAM_H * h, Z = (m) => (m + TRAM_W / 2) / TRAM_W * w, rect = (z0, z1, y0, y1, fill) => { x.fillStyle = fill; x.fillRect(Z(z0), Y(y1), Z(z1) - Z(z0), Y(y0) - Y(y1)); };
  x.fillStyle = glow ? '#000' : '#f3f4f2'; x.fillRect(0, 0, w, h);
  if (!glow) {
    rect(-1.4, 1.4, TRAM_Y0, 0.56, '#24282c'); rect(-1.4, 1.4, 0.56, 0.98, '#c3c8cb'); rect(-1.4, 1.4, 2.93, 3.4, '#d9dcdc'); rect(-1.4, 1.4, 2.84, 2.93, TRAM_RED);
    rect(-1.4, 1.4, 0.98, 2.84, '#0b0e11'); const g = x.createLinearGradient(0, Y(2.5), 0, Y(1.15)); g.addColorStop(0, '#465e70'); g.addColorStop(0.45, '#202d36'); g.addColorStop(1, '#10171c'); x.fillStyle = g; x.fillRect(Z(-1.2), Y(2.5), Z(1.2) - Z(-1.2), Y(1.15) - Y(2.5)); // one-piece windscreen in the dark mask
    x.fillStyle = 'rgba(255,255,255,0.08)'; x.beginPath(); x.moveTo(Z(-0.95), Y(2.5)); x.lineTo(Z(-0.3), Y(2.5)); x.lineTo(Z(-0.75), Y(1.15)); x.lineTo(Z(-1.2), Y(1.15)); x.fill();
    x.strokeStyle = '#06080a'; x.lineWidth = 4; x.beginPath(); x.moveTo(Z(0.1), Y(1.17)); x.lineTo(Z(0.75), Y(1.95)); x.stroke(); // wiper
    rect(-0.42, 0.42, 0.3, 0.62, '#9aa1a6'); rect(-0.34, 0.34, 0.36, 0.56, '#7c8388'); // coupler hatch
  }
  rect(-0.8, 0.8, 2.56, 2.78, glow ? '#000' : '#0d0f11'); x.fillStyle = glow ? '#ff9d1e' : '#ffae2e'; for (let k = 0; k < 26; k++) if ((k * 7) % 5 !== 0) x.fillRect(Z(-0.62) + k * 6.1, Y(2.72), 4, Y(2.62) - Y(2.72)); // destination display
  for (const sd of [-1, 1]) { rect(sd * 0.95 - 0.26, sd * 0.95 + 0.26, 0.7, 0.8, glow ? '#fffbe8' : '#fdf8e2'); rect(sd * 0.95 - 0.26, sd * 0.95 + 0.26, 0.84, 0.9, glow ? '#b01212' : '#c61a1a'); } // LED headlight bar with a red marker over it
  rect(-0.12, 0.12, 2.8, 2.86, glow ? '#fffbe8' : '#fdf8e2'); // third light
});
function tramGeometry(kind) {
  const L = TRAM_LEN[kind], cab = kind === 'cab', b = new THREE.BoxGeometry(L, TRAM_H, TRAM_W, cab ? 12 : 1, 5, 4); b.translate(0, TRAM_Y0 + TRAM_H / 2, 0);
  if (cab) { const p = b.attributes.position; // the nose narrows in plan, the roof drops a little and the windscreen leans back
    for (let i = 0; i < p.count; i++) { const tt = Math.max(0, (p.getX(i) - (L / 2 - 2.5)) / 2.5); if (!tt) continue; const yn = (p.getY(i) - TRAM_Y0) / TRAM_H, zn = p.getZ(i) / (TRAM_W / 2), t2 = tt * tt;
      p.setXYZ(i, p.getX(i) - t2 * (0.95 * Math.pow(yn, 1.5) + 0.28 * zn * zn + 0.1 * (1 - yn) * (1 - yn)), p.getY(i) - 0.2 * t2 * yn * yn, p.getZ(i) * (1 - 0.3 * t2)); }
    b.computeVertexNormals(); }
  const kit = [colored(boxAt(L - 0.5, 0.16, 2.2, 0, 0.06, 0), 0x121416), colored(boxAt(L * 0.55, 0.26, 1.8, cab ? -0.8 : 0, TRAM_Y0 + TRAM_H, 0), 0xc4c9ca), colored(boxAt(L * 0.3, 0.1, 1.3, cab ? -0.8 : 0, TRAM_Y0 + TRAM_H + 0.26, 0), 0x8f9698)];
  if (kind === 'short') for (const sd of [-1, 1]) kit.push(colored(boxAt(0.34, 2.75, 2.3, sd * (L / 2 + 0.08), TRAM_Y0 + 0.12, 0), 0x2c3034)); // gangway bellows to the next section
  else for (const bx of cab ? [-0.9] : [0]) for (const dx of [-0.9, 0.9]) for (const z of [-1.2, 1.2]) { const c = new THREE.CylinderGeometry(0.3, 0.3, 0.16, 14); c.rotateX(Math.PI / 2); c.translate(bx + dx, 0.3, z); kit.push(colored(c, 0x1a1c1f)); } // bogie wheels behind the skirt
  if (kind === 'mid') { // pantograph: frame, two arms and the contact strip
    const y0 = TRAM_Y0 + TRAM_H + 0.36, arm = (x0, ya, x1, yb, z) => { const len = Math.hypot(x1 - x0, yb - ya), g = new THREE.BoxGeometry(len, 0.06, 0.06); g.rotateZ(Math.atan2(yb - ya, x1 - x0)); g.translate((x0 + x1) / 2, (ya + yb) / 2, z); return colored(g, 0x3b3f44); };
    kit.push(colored(boxAt(1.5, 0.08, 1.1, 0.2, y0 - 0.08, 0), 0x55595e));
    for (const z of [-0.4, 0.4]) kit.push(arm(0.9, y0, -0.35, y0 + 0.8, z)); kit.push(arm(-0.35, y0 + 0.8, 0.45, y0 + 1.55, 0), colored(boxAt(0.07, 0.05, 0.9, -0.35, y0 + 0.78, 0), 0x3b3f44));
    for (const dx of [-0.16, 0.16]) kit.push(colored(boxAt(0.07, 0.05, 1.5, 0.45 + dx, y0 + 1.55, 0), 0x202326)); }
  if (cab) kit.push(colored(boxAt(0.5, 0.22, 0.5, L / 2 - 0.5, 0.2, 0), 0x3a3e42)); // coupler under the nose
  const body = b.toNonIndexed(), k = mergeGeometries(kit), nb = body.attributes.position.count, nk = k.attributes.position.count, out = new THREE.BufferGeometry();
  const cat = (name, size, fill) => { const arr = new Float32Array((nb + nk) * size); if (body.attributes[name]) arr.set(body.attributes[name].array, 0); else arr.fill(fill, 0, nb * size); if (k.attributes[name]) arr.set(k.attributes[name].array, nb * size); out.setAttribute(name, new THREE.BufferAttribute(arr, size)); };
  cat('position', 3, 0); cat('normal', 3, 0); cat('uv', 2, 0); cat('color', 3, 1);
  for (const g of body.groups) out.addGroup(g.start, g.count, g.materialIndex); out.addGroup(nb, nk, 6);
  return out;
}
const tramGlowMats = [];
function tramSet(ghost) {
  const set = {}, mk = (map, glow) => { if (ghost) return new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.38, depthWrite: false }); const m = new Lit({ map }); if (glow) { m.emissiveMap = glow; m.emissive.set(0xffffff); m.emissiveIntensity = 0; tramGlowMats.push(m); } return m; };
  const roof = mk(null), dark = ghost ? new THREE.MeshBasicMaterial({ color: 0x2c3034, transparent: true, opacity: 0.38, depthWrite: false }) : new Lit({ color: 0x2c3034 }); roof.color.set(0xd9dcdc);
  const kitMat = ghost ? new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false }) : new Lit({ vertexColors: true });
  for (const kind of ['cab', 'short', 'mid']) {
    const n = kind === 'mid' ? 80 : 160, front = kind === 'cab' ? mk(tramEnd(false), tramEnd(true)) : dark;
    const m = new THREE.InstancedMesh(tramGeometry(kind), [front, dark, roof, dark, mk(tramSide(kind, true, false), tramSide(kind, true, true)), mk(tramSide(kind, false, false), tramSide(kind, false, true)), kitMat], n); setTimeout(() => Object.assign(m.userData, { ride: 'x', half: 2 }));
    m.count = 0; m.castShadow = !ghost; m.frustumCulled = false; m.userData = { kind: 'bus', slots: new Int32Array(n) }; busGroup.add(m); set[kind] = m;
  }
  return set;
}
const tramSolid = tramSet(false), tramGhost = tramSet(true), tramMeshes = [...Object.values(tramSolid), ...Object.values(tramGhost)];
const RCELL = 40, railGrid = new Map();
for (const rl of M.rails) { if (rl.t !== 'light_rail' && rl.t !== 'construction') continue; for (let i = 0; i + 3 < rl.p.length; i += 2) { const ax = rl.p[i], ay = rl.p[i + 1], bx = rl.p[i + 2], by = rl.p[i + 3]; for (let cx = Math.floor(Math.min(ax, bx) / RCELL); cx <= Math.floor(Math.max(ax, bx) / RCELL); cx++) for (let cy = Math.floor(Math.min(ay, by) / RCELL); cy <= Math.floor(Math.max(ay, by) / RCELL); cy++) { const k = cx * 100003 + cy; let a = railGrid.get(k); if (!a) railGrid.set(k, (a = [])); a.push([ax, ay, bx, by, rl.tunnel]); } } }
// Keep the whole articulated tram on its driver's matched track. A
// fresh nearest-track search at every joint can jump to a parallel track.
function tramPoint(d, offset) {
  const s = d.drawS + offset, end = d.i0+d.F.length-1;
  if (s >= d.i0 && s <= end) return DRV.at(d,s);
  const edge = s < d.i0 ? d.i0 : end, sign = s < d.i0 ? 1 : -1;
  const a = DRV.at(d,edge), b = DRV.at(d,edge+sign);
  const t = (s-edge)*sign;
  return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
}
function underground(x, y) { let bd = 25, tun = false; for (const [ax, ay, bx, by, t] of railGrid.get(Math.floor(x / RCELL) * 100003 + Math.floor(y / RCELL)) || []) { const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-6, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), d = Math.hypot(x - ax - dx * u, y - ay - dy * u); if (d < bd) { bd = d; tun = !!t; } } return tun; }
// ---- line-number labels above vehicles: one WebGL draw, constant size on screen, decluttered nearest-first
const LBL_W = 128, LBL_H = 48, LBL_COLS = 16, LBL_ROWS = 40;
const lblCanvas = document.createElement('canvas'); lblCanvas.width = LBL_W * LBL_COLS; lblCanvas.height = LBL_H * LBL_ROWS;
const lblCtx = lblCanvas.getContext('2d');
const lblTex = new THREE.CanvasTexture(lblCanvas); lblTex.colorSpace = THREE.SRGBColorSpace; lblTex.generateMipmaps = false; lblTex.minFilter = THREE.LinearFilter;
const lblSlots = new Map(); let lblNext = 0, lblDirty = false; const lblKeyOf = [];
function lblSlot(text, color) {
  const key = `${text}|${color}`; let sl = lblSlots.get(key); if (sl) return sl;
  const i = lblNext++ % (LBL_COLS * LBL_ROWS); if (lblKeyOf[i]) lblSlots.delete(lblKeyOf[i]); lblKeyOf[i] = key;
  const x0 = (i % LBL_COLS) * LBL_W, y0 = Math.floor(i / LBL_COLS) * LBL_H, c = lblCtx;
  c.clearRect(x0, y0, LBL_W, LBL_H); c.font = '700 30px Heebo, Arial, sans-serif';
  const bw = Math.min(LBL_W - 4, Math.max(44, Math.ceil(c.measureText(text).width) + 22));
  c.beginPath(); c.roundRect(x0 + 2, y0 + 3, bw, LBL_H - 6, 9); c.fillStyle = color; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,0.95)'; c.stroke();
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'ltr'; c.fillText(text, x0 + 2 + bw / 2, y0 + LBL_H / 2 + 1, bw - 8);
  const W = lblCanvas.width, H = lblCanvas.height;
  sl = { u0: x0 / W, u1: (x0 + bw + 4) / W, v0: 1 - (y0 + LBL_H) / H, v1: 1 - y0 / H, w: bw + 4 }; lblSlots.set(key, sl); lblDirty = true; return sl;
}
const MAXL = 700;
const lblGeo = new THREE.InstancedBufferGeometry(); { const pl = new THREE.PlaneGeometry(1, 1); pl.translate(0, 0.5, 0); lblGeo.index = pl.index; lblGeo.setAttribute('position', pl.attributes.position); lblGeo.setAttribute('uv', pl.attributes.uv); }
const lPos = new THREE.InstancedBufferAttribute(new Float32Array(MAXL * 3), 3), lUv = new THREE.InstancedBufferAttribute(new Float32Array(MAXL * 4), 4), lSize = new THREE.InstancedBufferAttribute(new Float32Array(MAXL * 2), 2), lA = new THREE.InstancedBufferAttribute(new Float32Array(MAXL), 1);
lblGeo.setAttribute('iPos', lPos); lblGeo.setAttribute('iUv', lUv); lblGeo.setAttribute('iSize', lSize); lblGeo.setAttribute('iA', lA); lblGeo.instanceCount = 0;
const lblMat = new THREE.ShaderMaterial({
  uniforms: { uTex: { value: lblTex }, uRes: { value: new THREE.Vector2(1, 1) } }, transparent: true, depthTest: false, depthWrite: false,
  vertexShader: `attribute vec3 iPos; attribute vec4 iUv; attribute vec2 iSize; attribute float iA; uniform vec2 uRes; varying vec2 vUv; varying float vA;
    void main() { vec4 c = projectionMatrix * viewMatrix * vec4(iPos, 1.0); c.xy += position.xy * iSize * 2.0 / uRes * c.w; vUv = vec2(mix(iUv.x, iUv.z, uv.x), mix(iUv.y, iUv.w, uv.y)); vA = iA; gl_Position = c; }`,
  fragmentShader: `uniform sampler2D uTex; varying vec2 vUv; varying float vA; void main() { vec4 t = texture2D(uTex, vUv); if (t.a * vA < 0.02) discard; gl_FragColor = vec4(t.rgb, t.a * vA); }`,
});
const lblMesh = new THREE.Mesh(lblGeo, lblMat); lblMesh.frustumCulled = false; lblMesh.renderOrder = 20; scene.add(lblMesh);
let lblRects = []; let showLabels = true, lineFilter = null; const v3 = new THREE.Vector3();
function updateLabels() {
  const W = renderer.domElement.clientWidth, H = renderer.domElement.clientHeight; lblMat.uniforms.uRes.value.set(W, H);
  const camD = camera.position.distanceTo(controls.target); lblRects = []; /* labels float above the deck the vehicle is on */ let n = 0;
  if (!showLabels || cockpitOn || !busGroup.visible || (camD > 7000 && !lineFilter)) { lblGeo.instanceCount = 0; return; } // from the driver's seat the signs on the buses themselves do the job
  const cand = [];
  for (let i = 0; i < busMesh.count; i++) {
    const sl = busSlots[i]; if (!sl || !sl.r.line || sl.r.line === '?') continue;
    v3.set(sl.s.x, (sl.r.rail || sl.r.train ? 5.4 : 4.4) + busLevel(sl.r, sl.s.x, sl.s.y, sl.s.yaw), -sl.s.y); const d = v3.distanceTo(camera.position); if (camera.position.y < 25 && d > 240 && sl.r.id !== follow && !lineFilter) continue; /* down in the street, only the vehicles one could see */ v3.project(camera);
    if (v3.z > 1 || v3.x < -1.1 || v3.x > 1.1 || v3.y < -1.1 || v3.y > 1.1) continue;
    const sel = sl.r.id === follow, dim = lineFilter && !lineFilter.has(String(sl.r.lineRef));
    cand.push({ sl, d: sel ? -1 : dim ? d + 1e6 : d, sx: (v3.x + 1) / 2 * W, sy: (1 - v3.y) / 2 * H, sel, dim });
  }
  cand.sort((a, b) => a.d - b.d);
  const grid = new Map(), CS = 48; const hit = (x0, y0, x1, y1) => { for (let gx = Math.floor(x0 / CS); gx <= Math.floor(x1 / CS); gx++) for (let gy = Math.floor(y0 / CS); gy <= Math.floor(y1 / CS); gy++) for (const r of grid.get(gx * 1000 + gy) || []) if (x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]) return true; return false; };
  for (const c of cand) {
    if (n >= MAXL) break;
    const color = c.sl.r.rail ? '#d7192d' : opColor(c.sl.r.op), slot = lblSlot((c.sl.r.train ? (isEn() ? 'Train ' : 'רכבת ') : '') + c.sl.r.line, color);
    const sc = c.sel ? 0.7 : 0.5, w = slot.w * sc, h = LBL_H * sc;
    const x0 = c.sx - w / 2, y1 = c.sy, y0 = y1 - h, x1 = x0 + w;
    if (!c.sel && hit(x0, y0, x1, y1)) continue;
    for (let gx = Math.floor(x0 / CS); gx <= Math.floor(x1 / CS); gx++) for (let gy = Math.floor(y0 / CS); gy <= Math.floor(y1 / CS); gy++) { const k = gx * 1000 + gy; let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push([x0, y0, x1, y1]); }
    const fade = c.dim ? 0.3 : lineFilter ? 1 : Math.max(0, Math.min(1, 1 - (c.d - 3500) / 2500)); // a selected line keeps its labels at any distance
    lPos.setXYZ(n, c.sl.s.x, (c.sl.r.rail || c.sl.r.train ? 5.4 : 4.4), -c.sl.s.y); lUv.setXYZW(n, slot.u0, slot.v0, slot.u1, slot.v1); lSize.setXY(n, w, h); lA.setX(n, c.sel ? 1 : fade);
    lblRects.push([x0, y0, x1, y1, c.sl]); n++;
  }
  lblGeo.instanceCount = n;
  uploadPrefix(lPos, n); uploadPrefix(lUv, n); uploadPrefix(lSize, n); uploadPrefix(lA, n);
  if (lblDirty) { lblTex.needsUpdate = true; lblDirty = false; }
}
// headlights and tail lights at dusk and night (glow sprites at the front and rear corners of each bus)
const HL_MAX = 4000, headArr = new Float32Array(HL_MAX * 3), tailArr = new Float32Array(HL_MAX * 3);
const headGeo = new THREE.BufferGeometry(); headGeo.setAttribute('position', new THREE.BufferAttribute(headArr, 3));
const tailGeo = new THREE.BufferGeometry(); tailGeo.setAttribute('position', new THREE.BufferAttribute(tailArr, 3));
const headPts = new THREE.Points(headGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xfff1cc, size: 2.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
const tailPts = new THREE.Points(tailGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xff2a1a, size: 1.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
headPts.frustumCulled = tailPts.frustumCulled = false; headPts.visible = tailPts.visible = false; scene.add(headPts, tailPts);
let nLights = 0;
function addLights(x, y, yaw, len, joint) {
  if (nLights + 2 > HL_MAX) return; const cx = Math.cos(yaw), cy = Math.sin(yaw), h = len / 2, zf = rideLevel(x + cx * h, y + cy * h, yaw), bx = joint ? joint.endX : x-cx*h, by = joint ? joint.endY : y-cy*h;
  const angle = joint ? joint.angle : yaw, zb = rideLevel(bx,by,angle);
  for (const sd of [1, -1]) { const ox = cy * 0.95 * sd, oy = -cx * 0.95 * sd, i = nLights * 3;
    headArr[i] = x + cx * (h + 0.1) + ox; headArr[i + 1] = 0.9 + zf; headArr[i + 2] = -(y + cy * (h + 0.1) + oy);
    tailArr[i] = bx - Math.cos(angle)*.1 + Math.sin(angle)*.95*sd; tailArr[i + 1] = 1.0 + zb; tailArr[i + 2] = -(by - Math.sin(angle)*.1 - Math.cos(angle)*.95*sd); nLights++; }
}
function endLights(x, y, yaw, bx, by, byaw, head, tail) { // the lamps of a long train: its nose and its tail are far apart
  if (nLights + 2 > HL_MAX) return; const zf = rideLevel(x, y, yaw), zb = rideLevel(bx, by, byaw);
  for (const sd of [1, -1]) { const i = nLights * 3; headArr[i] = x + Math.cos(yaw) * 0.15 + Math.sin(yaw) * 0.75 * sd; headArr[i + 1] = head ? 1.65 + zf : -1000; headArr[i + 2] = -(y + Math.sin(yaw) * 0.15 - Math.cos(yaw) * 0.75 * sd); tailArr[i] = bx - Math.cos(byaw) * 0.15 + Math.sin(byaw) * 0.75 * sd; tailArr[i + 1] = tail ? 1.65 + zb : -1000; tailArr[i + 2] = -(by - Math.sin(byaw) * 0.15 - Math.cos(byaw) * 0.75 * sd); nLights++; }
}
const liveRides = new Map(), routeCache = new Map();
const TRN = createTrains({ J: D.trains, rails: M.rails, stops: TR.stops, routes: ROUTES, world, Lit, lowq: LOWQ, glowMats: tramGlowMats, night: () => nightF, ends: (ref) => routeCache.get(ref)?.ends });
const API = 'https://open-bus-stride-api.hasadna.org.il';
const [LON0, LAT0] = M.origin, [KX, KY] = M.k;
// ------------------------------------------------------------------ photographic ground: Google Photorealistic 3D Tiles through Cesium ion
// For Tel Aviv this tile set holds satellite imagery on bare terrain (Google has no 3D mesh of Israel), so it serves as
// the real ground under the city drawn here. From high up the photograph replaces the drawn ground, roads, parks and
// sea, and the buildings, trees and vehicles stand on it; the imagery is about 0.3-0.5 m per pixel, so on the way down
// to the street it fades into the drawn ground, which stays sharp at any distance. The token is a public, URL-restricted Cesium ion token. The first
// switch-on in a page visit counts as one session of the monthly quota, so nothing is loaded unless the visitor asks.
const ION = { asset: 2275207, token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJub25jZSI6IlNRR1doS2tfTEdlcjByS3AiLCJqdGkiOiJkYzU1ODQzZC0zZmVkLTRjNjEtOTdmMS0xZDVjNWRhZDgwZDAiLCJpZCI6NTY4NDEwLCJzdWIiOiJoYXJlbC5zYXJlbCIsImlzcyI6Imh0dHBzOi8vYXBpLmNlc2l1bS5jb20iLCJhdWQiOiJUZWxBdml2M0QiLCJpYXQiOjE3OTcyNDQ3Njh9.QDNuknmulrZCSoOFaznUxeaQqWWfDoAOyTeNfqkZsZg' };
const PH = { on: false, tiles: null, busy: false, h0: 20.7, mat: new THREE.Matrix4(), uni: { uPhW: { value: [] }, uPhTint: { value: new THREE.Color(1, 1, 1) }, uPhA: { value: 1 } }, a: 0 };
{ // the map is an equirectangular plane; the tiles are on the ellipsoid. A rigid east-north-up frame at the map origin
  // plus a small smooth correction in the vertex shader lays the tiles exactly onto the map.
  const A = 6378137, E2 = 6.69437999014e-3, D = Math.PI / 180;
  const ecef = (lon, lat, h, o) => { const la = lat * D, lo = lon * D, s = Math.sin(la), c = Math.cos(la), N = A / Math.sqrt(1 - E2 * s * s); return o.set((N + h) * c * Math.cos(lo), (N + h) * c * Math.sin(lo), (N * (1 - E2) + h) * s); };
  const la = LAT0 * D, lo = LON0 * D, O = ecef(LON0, LAT0, PH.h0, new THREE.Vector3());
  const e = new THREE.Vector3(-Math.sin(lo), Math.cos(lo), 0), u = new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)), n = new THREE.Vector3(-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la));
  PH.mat.set(e.x, e.y, e.z, -e.dot(O), u.x, u.y, u.z, -u.dot(O), -n.x, -n.y, -n.z, n.dot(O), 0, 0, 0, 1);
  PH.toRigid = (x, y, h, o) => ecef(LON0 + x / KX, LAT0 + y / KY, PH.h0 + h, o).applyMatrix4(PH.mat); // map point -> rigid frame (three axes)
  // least-squares cubic for (map - rigid) over the city
  const feats = (E, N) => [1, E, N, E * E, E * N, N * N, E * E * E, E * E * N, E * N * N, N * N * N], K = 10;
  const AtA = Array.from({ length: K }, () => new Float64Array(K)), Atb = [new Float64Array(K), new Float64Array(K), new Float64Array(K)], v = new THREE.Vector3();
  for (let x = -12000; x <= 12000; x += 1500) for (let y = -12000; y <= 12000; y += 1500) {
    PH.toRigid(x, y, 0, v); const f = feats(v.x / 1000, -v.z / 1000), b = [x - v.x, y + v.z, -v.y];
    for (let i = 0; i < K; i++) { for (let j = 0; j < K; j++) AtA[i][j] += f[i] * f[j]; for (let k = 0; k < 3; k++) Atb[k][i] += f[i] * b[k]; } }
  const solve = (rhs) => { const M2 = AtA.map((r, i) => [...r, rhs[i]]);
    for (let c = 0; c < K; c++) { let p = c; for (let r = c + 1; r < K; r++) if (Math.abs(M2[r][c]) > Math.abs(M2[p][c])) p = r; [M2[c], M2[p]] = [M2[p], M2[c]];
      for (let r = 0; r < K; r++) if (r !== c) { const f = M2[r][c] / M2[c][c]; for (let k = c; k <= K; k++) M2[r][k] -= f * M2[c][k]; } }
    return M2.map((r, i) => r[K] / r[i]); };
  const cx = solve(Atb[0]), cy = solve(Atb[1]), cu = solve(Atb[2]);
  PH.uni.uPhW.value = cx.map((_, i) => new THREE.Vector3(cx[i], cy[i], cu[i]));
  PH.fitErr = () => { let m = 0; for (let x = -8000; x <= 8000; x += 700) for (let y = -8000; y <= 8000; y += 700) { PH.toRigid(x, y, 0, v); const f = feats(v.x / 1000, -v.z / 1000); let dx = 0, dy = 0, du = 0; for (let i = 0; i < K; i++) { dx += cx[i] * f[i]; dy += cy[i] * f[i]; du += cu[i] * f[i]; } m = Math.max(m, Math.abs(v.x + dx - x), Math.abs(-v.z + dy - y), Math.abs(v.y + du)); } return m; };
}
let lagWant = 420, lagSet = false; // the time shown runs steadily: a new snapshot only changes how fast, never where it stands
const runClock = (dt) => { const e = lagWant - liveLag; if (!replayMode && e) liveLag += Math.sign(e) * Math.min(Math.abs(e), dt * (e > 0 ? 0.3 : 0.2)); clock = Math.max(clock, Date.now() / 1000 - liveLag); };
let clock = 0, liveLag = 420, liveOk = false, liveNewest = 0, follow = null;
const busSlots = []; const bcol = new THREE.Color();
// ---- traffic layer: buses keep their lane, overtake where the street has a free lane, otherwise queue behind
const BUS_LEN = 12, GAP = 3, SAFE = BUS_LEN + GAP;
function backAlong(r, s, hold) { // the point `hold` metres behind on the ride's own path (a queue bends with the street)
  let i = s.legI, d = s.sLeg - hold;
  while (d < 0 && i > 0) { i--; const lg = r.legs[i]; d += lg.cum[lg.cum.length - 1]; }
  const lg = r.legs[i]; d = Math.max(0, d);
  let k = 1; while (k < lg.cum.length - 1 && lg.cum[k] < d) k++;
  const p0 = lg.pts[k - 1], p1 = lg.pts[k], seg = lg.cum[k] - lg.cum[k - 1] || 1, u = Math.max(0, Math.min(1, (d - lg.cum[k - 1]) / seg));
  let dx = p1[0] - p0[0], dy = p1[1] - p0[1]; const L = Math.hypot(dx, dy); if (L < 0.5) { dx = s.dx; dy = s.dy; } else { dx /= L; dy /= L; }
  return [p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u, dx, dy];
}
let frameDt = 1 / 60;
function laneGeom(e) { // lanes in the bus's direction, lane width, and offset of the rightmost lane from the centreline
  if (e == null || e < 0) return { perDir: 1, laneW: 3.3, right: 1.7 };
  const w = Math.max(3, ew[e] || 7), L = Math.max(1, elanes[e] || 1);
  if (ed[e]) { const lw = w / L; return { perDir: L, laneW: lw, right: w / 2 - lw / 2 }; }
  const per = Math.max(1, Math.floor(L / 2)), lw = w / 2 / per; return { perDir: per, laneW: lw, right: w / 2 - lw / 2 };
}
await tick();
// ------------------------------------------------------------------ places: marinas, beaches, tiled roofs, the park lakes, the big wheel
{
  const o3 = new THREE.Object3D(), flat = (g, c) => colored(g.index ? g.toNonIndexed() : g, c);
  const seaRing = (D.areas.find((a) => a.k === 'sea') || { r: [[]] }).r[0];
  const inFlat = (x, y, r) => { let c = false; const n = r.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = r[i * 2], yi = r[i * 2 + 1], xj = r[j * 2], yj = r[j * 2 + 1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const ringInfo = (r) => { const n = r.length / 2; let cx = 0, cy = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, A = 0; for (let i = 0; i < n; i++) { const x = r[i * 2], y = r[i * 2 + 1], j = (i + 1) % n; cx += x; cy += y; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); A += x * r[j * 2 + 1] - r[j * 2] * y; } return { n, cx: cx / n, cy: cy / n, x0, x1, y0, y1, A: Math.abs(A) / 2 }; };
  const axisOf = (pts) => { let cx = 0, cy = 0; for (const q of pts) { cx += q[0]; cy += q[1]; } cx /= pts.length; cy /= pts.length; let sxx = 0, sxy = 0, syy = 0; for (const q of pts) { const dx = q[0] - cx, dy = q[1] - cy; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; } const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(th), uy = Math.sin(th); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const q of pts) { const dx = q[0] - cx, dy = q[1] - cy, u = dx * ux + dy * uy, v = -dx * uy + dy * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } return { cx, cy, ux, uy, th, u0, u1, v0, v1 }; };
  const hash = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const inst = (geo, mat, list, colours) => { if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, yaw, sc], i) => { o3.position.set(x, y, -z); o3.rotation.set(0, yaw, 0); o3.scale.set(sc, sc, sc); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix); if (colours) m.setColorAt(i, colours[i]); }); m.castShadow = true; m.frustumCulled = false; world.add(m); return m; };

  // ---- boats: yachts in rows in Tel Aviv Marina, fishing boats in Jaffa Port, rowing boats on the park lakes
  const hullShape = new THREE.Shape([[-3.6, -1.1], [1.8, -1.1], [3.8, 0], [1.8, 1.1], [-3.6, 1.1]].map(([x, y]) => new THREE.Vector2(x, y)));
  const hull = (c) => { const g = new THREE.ExtrudeGeometry(hullShape, { depth: 1.0, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return flat(g, c); };
  const box = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return flat(g, c); };
  const cyl = (r0, r1, h, x, y, z, c) => { const g = new THREE.CylinderGeometry(r0, r1, h, 6); g.translate(x, y, z); return flat(g, c); };
  const sailGeo = mergeGeometries([hull(0xf4f4f1), box(2.0, 0.7, 1.3, -0.8, 1.35, 0, 0xe3e6e8), cyl(0.06, 0.09, 9.5, 0.5, 5.7, 0, 0xb9bcc0), box(3.2, 0.14, 0.14, -1.1, 2.3, 0, 0x2f5f9a)]);
  const motorGeo = mergeGeometries([hull(0xf1f1ee), box(2.8, 1.1, 1.6, -0.9, 1.55, 0, 0xdfe3e6), box(1.2, 0.5, 1.5, 0.9, 1.25, 0, 0x3a4652)]);
  const rowGeo = mergeGeometries([hull(0xd8c9a8), box(0.3, 0.25, 1.9, -0.6, 1.05, 0, 0x8a6a48)]);
  const sails = [], motors = [], rows = [], planks = [];
  for (const a of D.areas) {
    if (a.k !== 'water') continue; const r = a.r[0], I = ringInfo(r);
    if (a.n.includes('מרינה')) { // finger piers every 17 m across the basin, boats moored on both sides
      const pts = []; for (let i = 0; i < r.length; i += 2) pts.push([r[i], r[i + 1]]); const X = axisOf(pts); let k = 0;
      for (let v = X.v0 + 9; v < X.v1 - 6; v += 17) for (let u = X.u0 + 6; u < X.u1 - 6; u += 4.6) { const jx = X.cx + u * X.ux - v * X.uy, jy = X.cy + u * X.uy + v * X.ux; if (inFlat(jx, jy, r)) planks.push([jx, 0.18, jy, X.th, 1]); }
      for (let v = X.v0 + 9; v < X.v1 - 6; v += 17) for (let u = X.u0 + 6; u < X.u1 - 6; u += 4.6) for (const sd of [-1, 1]) {
        k++; const vv = v + sd * 5.2, x = X.cx + u * X.ux - vv * X.uy, y = X.cy + u * X.uy + vv * X.ux; if (!inFlat(x, y, r) || hash(k) > 0.72) continue;
        (hash(k + 0.5) < 0.62 ? sails : motors).push([x, 0.12, y, X.th + (sd > 0 ? Math.PI / 2 : -Math.PI / 2), 0.85 + hash(k + 0.2) * 0.5]);
      }
    } else if (I.A > 5000 && I.A < 120000 && I.A / ((I.x1 - I.x0) * (I.y1 - I.y0)) > 0.3) { // a lake: a few rowing boats
      for (let k = 0, placed = 0; k < 60 && placed < 7; k++) { const x = I.x0 + hash(I.cx + k) * (I.x1 - I.x0), y = I.y0 + hash(I.cy + k * 1.7) * (I.y1 - I.y0); if (inFlat(x, y, r)) { rows.push([x, 0.1, y, hash(k * 3.3) * 6.28, 0.5]); placed++; } }
    }
  }
  const jaffaPier = D.areas.filter((a) => a.k === 'pier').map((a) => ({ r: a.r[0], I: ringInfo(a.r[0]) })).filter((q) => q.I.cx > -4300 && q.I.cx < -4050 && q.I.cy > -4050 && q.I.cy < -3500).sort((p, q) => q.I.A - p.I.A)[0];
  const eastOfPier = (x, y) => { if (!jaffaPier) return true; const r = jaffaPier.r, n = r.length / 2; let mx = -1e9; for (let i = 0, j = n - 1; i < n; j = i++) { const yi = r[i * 2 + 1], yj = r[j * 2 + 1]; if ((yi > y) !== (yj > y)) mx = Math.max(mx, r[i * 2] + ((y - yi) / (yj - yi)) * (r[j * 2] - r[i * 2])); } return mx > -1e8 && x > mx + 4; };
  for (let ix = 0; ix < 0; ix++) for (let iy = 0; iy < 34; iy++) { // (coast.js draws the boats of the harbours) Jaffa Port: the basin behind the breakwater
    const x = -4215 + ix * 6.5 + hash(ix * 31 + iy) * 2, y = -3990 + iy * 12.5 + hash(ix + iy * 17) * 3, k = ix * 100 + iy;
    if (hash(k) > 0.4 || !inFlat(x, y, seaRing) || !eastOfPier(x, y) || roadGap(x, y) < 6 || underBuilding(x, y)) continue;
    (hash(k + 0.5) < 0.35 ? sails : motors).push([x, 0.12, y, Math.PI / 2 + (hash(k + 0.9) - 0.5) * 0.5, 0.7 + hash(k + 0.2) * 0.4]);
  }
  noPhoto(inst(sailGeo, treeMat, sails)); noPhoto(inst(motorGeo, treeMat, motors)); noPhoto(inst(rowGeo, treeMat, rows));
  noPhoto(inst(new THREE.BoxGeometry(4.7, 0.3, 1.8), new Lit({ color: 0xb89466 }), planks)); // the jetties the boats are moored to

  // ---- beaches: parasols in clusters on the sand, a lifeguard tower on each named beach
  const umbGeo = mergeGeometries([cyl(0.05, 0.05, 2.2, 0, 1.1, 0, 0xcfd2d4), (() => { const g = new THREE.ConeGeometry(1.7, 0.7, 8); g.translate(0, 2.45, 0); return flat(g, 0xffffff); })()]);
  const hutGeo = mergeGeometries([box(0.18, 2.6, 0.18, -1.2, 1.3, -1.2, 0xd8d3c6), box(0.18, 2.6, 0.18, 1.2, 1.3, -1.2, 0xd8d3c6), box(0.18, 2.6, 0.18, -1.2, 1.3, 1.2, 0xd8d3c6), box(0.18, 2.6, 0.18, 1.2, 1.3, 1.2, 0xd8d3c6), box(3.2, 0.2, 3.2, 0, 2.7, 0, 0xcfc8b8), box(2.6, 2.0, 2.6, 0, 3.8, 0, 0xf3f1ea), box(3.4, 0.25, 3.4, 0, 4.95, 0, 0x2f6fb0)]);
  const umbs = [], ucol = [], huts = [], PAL = [0xffffff, 0xffffff, 0x2f7fc8, 0xf2c744, 0xe2574c, 0x4fb0a8].map((c) => new THREE.Color(c));
  const onSand = (x, y, r) => inFlat(x, y, r) && !inFlat(x, y, seaRing) && !underBuilding(x, y) && roadGap(x, y) > 3 && !onGreen(x, y) && !groundKind(x, y); // sand only: not the lawn of a seaside park, a car park or a pool
  for (const a of D.areas) {
    if (COAST || a.k !== 'beach' || a.r[0].length < 16) continue; /* coast.js */ const r = a.r[0], I = ringInfo(r); if (I.A < 1500) continue; // the coarse municipal zones (a handful of corners) are skipped
    for (let x = I.x0; x < I.x1; x += 6.5) for (let y = I.y0; y < I.y1; y += 6.5) {
      if (umbs.length > 4500) break; const k = Math.round(x * 7 + y * 131);
      if (hash(Math.floor(x / 42) * 13 + Math.floor(y / 42) * 7) > 0.55 || hash(k) > 0.5) continue; // clusters, with gaps
      const px = x + hash(k + 1) * 2.5, py = y + hash(k + 2) * 2.5; if (!onSand(px, py, r)) continue;
      umbs.push([px, 0, py, 0, 0.9 + hash(k + 3) * 0.25]); ucol.push(PAL[Math.floor(hash(Math.floor(x / 42) + Math.floor(y / 42) * 3) * PAL.length)]);
    }
    if (a.n && I.A > 4000) for (let k = 0; k < 40; k++) { const px = I.cx + (hash(I.cx + k) - 0.5) * (I.x1 - I.x0) * 0.5, py = I.cy + (hash(I.cy + k) - 0.5) * (I.y1 - I.y0) * 0.5; if (onSand(px, py, r)) { huts.push([px, 0, py, Math.PI / 2, 1]); break; } }
  }
  noPhoto(inst(umbGeo, new Lit({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), umbs, ucol)); inst(hutGeo, treeMat, huts);

  // ---- tiled hip roofs on small pre-1931 houses (Neve Tzedek, Jaffa, the Templer houses of Sarona)
  const tile = new THREE.Color();
  tiledRoofs = roofPages(world, stream,
    grain(new Lit({ vertexColors: true, side: THREE.DoubleSide }), LAYER.tiles, 3.0, 0.8),
    tileRoof, BR.sinkSteps); let nRoofs = 0, nCand = 0;
  await tick();
  const addHip = (b, minFill) => {
    if (!b.pts || b.lm || b.vols || b.roofed || b.pts.length > 16 || b.h > 16 || b.h < 3) return;
    const A = Math.abs(signedArea(b.pts)); if (A < 30 || A > 900) return;
    const X = axisOf(b.pts), du = X.u1 - X.u0, dv = X.v1 - X.v0; if (A / (du * dv) < minFill) return; // only near-rectangles
    let { ux, uy, u0, u1, v0, v1 } = X; if (dv > du) { [ux, uy] = [-uy, ux]; [u0, u1, v0, v1] = [v0, v1, -X.u1, -X.u0]; }
    const hv = (v1 - v0) / 2, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, rise = Math.min(3.0, hv * 0.55);
    { const o = b.i * 4; if (roofC[o + 3] !== 255) tile.setRGB(roofC[o] / 255, roofC[o + 1] / 255, roofC[o + 2] / 255, THREE.SRGBColorSpace); else tile.setHSL(0.035 + hash(b.i + 0.3) * 0.02, 0.5 + hash(b.i + 0.6) * 0.12, 0.42 + hash(b.i + 0.9) * 0.1); }
    tiledRoofs.add(b.pts, { x: X.cx + um * ux - vm * uy, y: X.cy + um * uy + vm * ux, ux, uy, hu: (u1 - u0) / 2, hv }, b.h - 0.05, rise, [tile.r, tile.g, tile.b]);
    b.roofed = true; nRoofs++;
  };
  for (const [x, y] of D.roofs) { // buildings OpenStreetMap tags with a pitched roof
    let host = null; for (const b of bgrid.get(Math.floor(x / BCELL) * 100003 + Math.floor(y / BCELL)) || []) if (x >= b.bb[0] && x <= b.bb[2] && y >= b.bb[1] && y <= b.bb[3] && inPolyPt(x, y, b.pts)) { host = b; break; }
    if (host) { nCand++; addHip(host, 0.6); }
  }
  for (const b of B.list) {
    if (b.i % 10000 === 0) await tick();
    if (!b.onRoad && (roofC[b.i * 4 + 3] === 1 || (roofC[b.i * 4 + 3] === 255 && b.style === 1 && hash(b.i) < 0.85))) addHip(b, 0.6); // and every roof that is tiled in the aerial photograph
  }
  await tick();
  const treeNearSafe = (x, y) => { for (let dx = -12; dx <= 12; dx += 6) for (let dy = -12; dy <= 12; dy += 6) if (underBuilding(x + dx, y + dy)) return true; return false; }; // room for the wheel's footprint
  // ---- the big wheel at Luna Park
  const lp = D.areas.find((a) => a.n === 'לונה פארק');
  if (lp) { const I = ringInfo(lp.r[0]); for (let k = 0; k < 80 && (underBuilding(I.cx, I.cy) || treeNearSafe(I.cx, I.cy)); k++) { I.cx += (hash(k) - 0.5) * 30; I.cy += (hash(k + 0.5) - 0.5) * 30; }
    const R = 23, cy = R + 5, steel = new Lit({ color: 0xe6e8ea }), G = new THREE.Group(); G.position.set(I.cx, 0, -I.cy); G.rotation.y = 0.5;
    const add = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; G.add(o); return o; };
    add(new THREE.TorusGeometry(R, 0.45, 6, 48), steel).position.y = cy; add(new THREE.TorusGeometry(R * 0.55, 0.25, 6, 36), steel).position.y = cy;
    for (let i = 0; i < 12; i++) { const s = add(new THREE.CylinderGeometry(0.16, 0.16, R * 2, 5), steel); s.position.y = cy; s.rotation.z = (i / 12) * Math.PI; }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = add(new THREE.CylinderGeometry(0.4, 0.55, cy * 1.06, 6), steel); leg.position.set(sx * 6.5, cy / 2, sz * 2.2); leg.rotation.z = -sx * 0.25; }
    const cols = [0xe2574c, 0xf2c744, 0x2f7fc8, 0x4fb06a];
    for (let i = 0; i < 20; i++) { const a2 = (i / 20) * Math.PI * 2, gd = add(new THREE.BoxGeometry(1.9, 1.9, 1.5), new Lit({ color: cols[i % 4] })); gd.position.set(Math.cos(a2) * R, cy + Math.sin(a2) * R - 1.4, 0); }
    world.add(G); }
  M.counts.boats = sails.length + motors.length + rows.length; M.counts.umbrellas = umbs.length; M.counts.lifeguardHuts = huts.length; M.counts.tiledRoofs = nRoofs; M.counts.tiledRoofCandidates = nCand;
  Object.defineProperty(M.counts, 'roofSamples', { enumerable:true, get:tiledRoofs.samples });
}
await tick();
const near = await createNear({ yieldBatch: tick, world, tgrid, TCELL, lamps: [], lowq: LOWQ, Lit, treeOk: (tr) => showGen || tr[3] !== 0 }); // detailed trees and lamp posts around the viewer only
await tick();
const grounds = await createGrounds({ yieldBatch: tick, rails: M.rails, standing: (list) => standingCoaches({ world, Lit, lowq: LOWQ }, list), world, Lit, grain, stone: LAYER.concrete, surface, flatLayer, lowq: LOWQ, J: D.grounds, planting: D.planting, tiles: D.gnd, areas: D.areas, paths: R.list.filter((r) => !DRIVE.has(rcls(r)) && r.pts), roadGap, railGap, inFootprint, treeNear, water: (x, y) => groundKind(x, y) === 'water',
  deck: (x, y) => { let h = 0; for (const b of fgrid.get(Math.floor(x / BCELL) * 100003 + Math.floor(y / BCELL)) || []) { let c = false; for (let i = 0, j = b.pts.length - 1; i < b.pts.length; j = i++) { const [a, e] = b.pts[i], [f, g] = b.pts[j]; if ((e > y) !== (g > y) && x < (f - a) * (y - e) / (g - e) + a) c = !c; } if (c) h = Math.max(h, b.h); } return h; },
  furn: (x, y, r, k) => { const c = furniture.cell; for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((y - r) / c); j <= Math.floor((y + r) / c); j++) for (const it of furniture.build(i, j).placements) if (it[0] === k && Math.hypot(it[1] - x, it[2] - y) < r) return true; return false; } }); // sports grounds, cemeteries, stations, depots, yards, power lines
await tick();
const planting = createPlanting({ world, leafMat: near.leafMat, lowq: LOWQ, D: D.planting, areas: D.areas, paths: R.list.filter((r) => !DRIVE.has(rcls(r))), free: (x, y) => !inFootprint(x, y) && roadGap(x, y) > 3, grassy: (x, y) => ST.at(x, y) === 6 || !ST.covers(x, y) }); // hedges, flower beds, grass blades
const waters = createWater({ world, Lit, lowq: LOWQ, areas: D.areas, kinds: D.pools });
await tick();
const kirya = await createKirya({ stream, sink: BR.sinkSteps, yieldBatch: tick, world, Lit, grain, LAYER, surface, flatLayer, lowq: LOWQ, glow: glowTex, list: B.list, rails: M.rails, inside: inFootprint, roadGap, railGap, treeGap: (x, y) => treeNear(x, y, 4) });
await tick();
const bridgeStats = await BR.build({ stream, yieldBatch: tick, world, Lit, grain, LAYER, surface, SURF, lowq: LOWQ, inside: inFootprint, roadGap }); furnCtx.solid = (x, y) => kirya.solid(x, y) || grounds.kept(x, y); furnCtx.huts = HUTS; await tick();
await tick();
const furniture = await createFurniture(furnCtx, tick); // everything that stands in the street, around the viewer only
await tick();
await buildFixes({ yieldBatch: tick, world, Lit, lowq: LOWQ, gap: roadGap }, FIX); // sun roofs, tents and building sites
await tick();
const coast = await buildCoast({ yieldBatch: tick, D, prep: COAST, levels: LEVELS, list: B.list, treeGap: (x, y) => treeNear(x, y, 4), SH: SHORE, seaU, skyU, world, Lit, grain, LAYER, surface, flatLayer, lowq: LOWQ, roadGap, inside: inFootprint, groundKind, pathGap: (() => { const G = new Map(), C = 20; for (const r of R.list) if (WALK.has(rcls(r))) for (let i = 0; i + 1 < r.pts.length; i++) { const [a, b] = r.pts[i], [c, d] = r.pts[i + 1]; if (a > -900) continue; for (let x = Math.floor((Math.min(a, c) - 3) / C); x <= Math.floor((Math.max(a, c) + 3) / C); x++) for (let y = Math.floor((Math.min(b, d) - 3) / C); y <= Math.floor((Math.max(b, d) + 3) / C); y++) { const k = x * 100003 + y; if (!G.has(k)) G.set(k, []); G.get(k).push([a, b, c, d]); } } return (x, y) => { let m = 99; for (const [a, b, c, d] of G.get(Math.floor(x / C) * 100003 + Math.floor(y / C)) || []) { const e = c - a, f = d - b, t = Math.max(0, Math.min(1, ((x - a) * e + (y - b) * f) / (e * e + f * f || 1))); m = Math.min(m, Math.hypot(x - a - e * t, y - b - f * t)); } return m; }; })() });
await tick();
const shops = createShops({ world, Lit, lowq: LOWQ, placed: FRONTS.placed }), gates = createGates({ world, Lit, grain, lowq: LOWQ, glow: lampGlow, list: GATES, names: M.names, tree: treeNear });
await tick();
const towers = createTowers({ world, Lit, grain, lowq: LOWQ, tab: twTab, list: twList, canvasTex });
await tick();
const civic = await createCivic({ yieldBatch: tick, world, Lit, grain, lowq: LOWQ, canvasTex, open: (x, y) => roadGap(x, y) > 0.6 && railGap(x, y) > 1.8 });
await tick();
const kinds = await createKinds({ yieldBatch: tick, world, Lit, grain, lowq: LOWQ, chunks, roofC, tab: twTab, list: B.list, gap: roadGap, inside: inFootprint }, KD), kindsNear = createTowers({ world, Lit, grain, lowq: LOWQ, tab: twTab, list: KD.done, canvasTex }); // roof plant, hall roofs, sails, doors; solid fins and mullions near the viewer
await tick();
const facades = createFacades({ world, Lit, grain, lowq: LOWQ, inside: inFootprint, street: (x, y) => roadGap(x, y) < 3, blocked: (x, y) => inFootprint(x, y) || roadGap(x, y) < 0.35 || railGap(x, y) < 2.2,
  cells(x, y, r) { const S = new Set(); for (let i = Math.floor((x - r) / BCELL); i <= Math.floor((x + r) / BCELL); i++) for (let j = Math.floor((y - r) / BCELL); j <= Math.floor((y + r) / BCELL); j++) for (const b of fgrid.get(i * 100003 + j) || []) if (!b.hidden) S.add(b); return [...S]; } }); // solid balconies, frames, awnings on the houses around the viewer
const cellsNear = (x, y, r) => { const S = new Set(); for (let i = Math.floor((x - r) / BCELL); i <= Math.floor((x + r) / BCELL); i++) for (let j = Math.floor((y - r) / BCELL); j <= Math.floor((y + r) / BCELL); j++) for (const b of fgrid.get(i * 100003 + j) || []) S.add(b); return [...S]; };
await tick();
const entrances = createEntrances({ world, Lit, grain, surface, flat: flatLayer, lowq: LOWQ, data: ENT, list: B.list, tiled: (b) => !rkTile(b), cells: cellsNear, inside: inFootprint, pave: (x, y, m) => ST.clear(x, y, m), gap: roadGap, wet: (x, y) => !!groundKind(x, y), rail: railGap, tree: treeNear, green: onGreen, wall: (b) => wallColour(b.style, (b.seed || 0) / 255, b.paint).map((v) => Math.pow(v, 2)),
  stop: (x, y, r) => shownStops.some((s) => Math.abs(s.x - x) < r && Math.hypot(s.x - x, s.y - y) < r) }); // doors, number plates, pillars' lobbies, front yards
const localDetail = D.entj.keys && neighborhood(D.entj.keys,
  key => fetchLayer('near-' + key, dataRelease).then(r => r.json()),
  entrances.replaceDetails,
  async error => {
    console.warn('Using original neighborhood survey', error);
    const [raw, info] = await Promise.all([
      fetch('entrances.bin?d=' + dataRelease).then(r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
      fetch('entrances.json?d=' + dataRelease).then(r => r.json()),
    ]);
    return { plots: readPlots(new DataView(raw)), barriers: info.barriers.entries() };
  });
localDetail?.update(controls.target.x, -controls.target.z, camera.position.distanceTo(controls.target));

await tick();
function treeNear(x, y, rad) { // distance to the nearest tree trunk within rad (rad <= TCELL)
  let bd = rad; const cx = Math.floor(x / TCELL), cy = Math.floor(y / TCELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const tr of tgrid.get((cx + i) * 100003 + cy + j) || []) { if (tr[7] === 0) continue; /* not drawn */ const d = Math.hypot(tr[0] - x, tr[1] - y); if (d < bd) bd = d; }
  return bd;
}
const BODY = [[6, 1.3], [6, -1.3], [-6, 1.3], [-6, -1.3], [0, 1.3], [0, -1.3], [3, 1.3], [3, -1.3], [-3, 1.3], [-3, -1.3]]; // outline sample points of a 12 x 2.6 m bus
function trunkGap(x, y, yaw) { // clearance between the bus body (12 x 2.6 m) and the nearest tree trunk centre
  const c = Math.cos(yaw), sn = Math.sin(yaw), cx = Math.floor(x / TCELL), cy = Math.floor(y / TCELL); let g = 99;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const tr of tgrid.get((cx + i) * 100003 + cy + j) || []) {
    const dx = tr[0] - x, dy = tr[1] - y, f = Math.abs(dx * c + dy * sn) - 6, l = Math.abs(-dx * sn + dy * c) - 1.3;
    g = Math.min(g, Math.hypot(Math.max(f, 0), Math.max(l, 0)) + Math.min(Math.max(f, l), 0)); }
  return g;
}
function bodyFits(x, y, yaw) { // every outline point on asphalt, none inside a building, no tree trunk touching
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  for (const [f, l] of BODY) { const px = x + c * f - sn * l, py = y + sn * f + c * l; if (roadDepth(px, py) < 0 || underBuilding(px, py)) return false; }
  return trunkGap(x, y, yaw) > 0.45;
}
function roadAxis(x, y, yaw) { // the asphalt segment under a point that best matches the heading
  const hx = Math.cos(yaw), hy = Math.sin(yaw); let best = null, bs = Infinity;
  for (const [ax, ay, bx, by, hw] of agrid.get(Math.floor(x / ACELL) * 100003 + Math.floor(y / ACELL)) || []) {
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-6, ux = dx / L, uy = dy / L, t = Math.max(0, Math.min(L, (x - ax) * ux + (y - ay) * uy));
    const px = ax + ux * t, py = ay + uy * t, d = Math.hypot(x - px, y - py), dot = ux * hx + uy * hy, sc = Math.max(0, d - hw) * 3 + 10 * (1 - Math.abs(dot));
    if (sc < bs) { bs = sc; best = { px, py, ux: dot >= 0 ? ux : -ux, uy: dot >= 0 ? uy : -uy, hw, lat: (x - px) * -uy + (y - py) * ux, flip: dot < 0 }; }
  }
  return best;
}
// last word on where a vehicle is drawn: the whole body on asphalt and clear of buildings, or the last pose that was, or not drawn
function constrainPose(r, x, y, yaw) {
  if (bodyFits(x, y, yaw)) { r.okPose = [x, y, yaw, clock]; r.pk = 'fit'; return [x, y, yaw]; }
  const ax = roadAxis(x, y, yaw);
  if (ax) {
    const ry = Math.atan2(ax.uy, ax.ux), nx = -ax.uy, ny = ax.ux, lim = Math.max(0, ax.hw - 1.4);
    let lat = (x - ax.px) * nx + (y - ax.py) * ny; lat = Math.max(-lim, Math.min(lim, lat));
    for (const along of [0, -2, 2, -4, 4]) for (const lt of [lat, lat * 0.5, 0]) for (const yy of [ry, yaw]) {
      const qx = ax.px + nx * lt + ax.ux * along, qy = ax.py + ny * lt + ax.uy * along;
      if (bodyFits(qx, qy, yy)) { r.okPose = [qx, qy, yy, clock]; r.pk = 'snap'; return [qx, qy, yy]; }
    }
  }
  if (r.okPose && clock - r.okPose[3] < 20 && Math.hypot(r.okPose[0] - x, r.okPose[1] - y) < 40) { r.pk = 'freeze'; return [r.okPose[0], r.okPose[1], r.okPose[2]]; }
  r.pk = 'none';
  return null;
}
// display pose: corrections from new GPS data ease in over ~1 s instead of jumping; trips fade in and out
function smoothPose(r, s, x, y) {
  const now = performance.now() / 1000;
  if (r.rawCX != null) {
    const jx = s.cx - r.rawCX, jy = s.cy - r.rawCY, step = Math.hypot(jx, jy), lim = Math.max(3, (Math.max(s.kmh, 30) / 3.6) * frameDt * 3 + 1.5);
    if (step >= 150) { r.offX = r.offY = 0; } else if (step > lim) { r.offX = (r.offX || 0) - jx; r.offY = (r.offY || 0) - jy; }
  }
  r.rawCX = s.cx; r.rawCY = s.cy;
  const dec = Math.exp(-frameDt / 0.9); r.offX = (r.offX || 0) * dec; r.offY = (r.offY || 0) * dec;
  let d = s.yaw - (r.dyaw ?? s.yaw); d = Math.atan2(Math.sin(d), Math.cos(d)); r.dyaw = (r.dyaw ?? s.yaw) + d * (1 - Math.exp(-frameDt / 0.22));
  if (r.born == null) r.born = now;
  const sc = 1; // full size from the first frame to the last: a trip appears and leaves at once, it never shrinks
  return [x + r.offX, y + r.offY, r.dyaw, sc];
}
function trainClear(x, y, yaw) { // no part of a 33 m train inside a building footprint
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  for (const f of [-16.5, -11, -5.5, 0, 5.5, 11, 16.5]) for (const l of [-1.36, 1.36]) if (underBuilding(x + c * f - sn * l, y + sn * f + c * l)) return false;
  return true;
}
// a bus's drawn pose for its current lane, setback and side shift: on the asphalt axis, clamped to the road edge, then constrained
function poseFor(a, update) {
  const r = a.r, lg = a.lg; let ex, ey, hdx, hdy;
  if (r.hold > 0.05) [ex, ey, hdx, hdy] = backAlong(r, a.s, r.hold); else { ex = a.s.cx; ey = a.s.cy; hdx = a.s.dx; hdy = a.s.dy; }
  const yaw0 = Math.atan2(hdy, hdx), axq = roadAxis(ex, ey, yaw0);
  let bx0 = ex, by0 = ey, ux = hdx, uy = hdy, off = lg.right - r.lane * lg.laneW + (r.side || 0);
  if (axq) { const w = axq.hw * 2, L = Math.max(1, elanes[a.s.e] || 1), one = a.s.e >= 0 && ed[a.s.e], per = one ? L : Math.max(1, Math.floor(L / 2)), lw = one ? w / L : w / 2 / per;
    const lim = Math.max(0, axq.hw - 1.4); off = Math.max(-lim, Math.min(lim, (w / 2 - lw / 2) - Math.min(r.lane, per - 1) * lw + (r.side || 0))); bx0 = axq.px; by0 = axq.py; ux = axq.ux; uy = axq.uy; }
  const px = bx0 + uy * off, py = by0 - ux * off; let sx, sy, syaw;
  if (update) { a.s.yaw = yaw0; let sc; [sx, sy, syaw, sc] = smoothPose(r, a.s, px, py); a.sc = sc; }
  else { sx = px + (r.offX || 0); sy = py + (r.offY || 0); syaw = r.dyaw ?? yaw0; }
  const cp = constrainPose(r, sx, sy, syaw); if (!cp) return null; // never off the asphalt or inside a building; null = not drawn
  r.why = update ? 'cp:' + r.pk : 'noupd:' + r.pk;
  if (update && r.drawn && clock - r.drawn[3] < 0.5) { // glide from the last drawn pose (no pops when the fitted pose shifts); every step is itself a valid pose
    const [px0, py0, pyaw0] = r.drawn; let dx = cp[0] - px0, dy = cp[1] - py0;
    if (Math.hypot(dx, dy) < 160) {
      // A bus does not reverse. When its place on the road falls behind it (the queue ahead stopped, a late correction),
      // it waits where it stands until that place is ahead again; only a small sideways drift is left to finish.
      const hx = Math.cos(pyaw0), hy = Math.sin(pyaw0), fwd = dx * hx + dy * hy, back = fwd < -0.02, opp = Math.cos(cp[2] - pyaw0) < 0;
      if (back) { dx -= fwd * hx; dy -= fwd * hy; }
      r.oppT = back && opp ? (r.oppT || 0) + frameDt : 0; // a heading that stays reversed for seconds is a real turn-round, not GPS noise at a stop: then it turns where it stands
      const d = Math.hypot(dx, dy), maxStep = back ? 0.5 * frameDt : (Math.max(0, a.s.kmh) / 3.6 + 6 + Math.max(0, d - 12) * 0.7) * frameDt; // far behind its place (it waited): it drives faster to catch up, it does not leap
      const k = d > maxStep ? maxStep / d : 1, dyaw = back && !(r.oppT > 3) ? 0 : Math.atan2(Math.sin(cp[2] - pyaw0), Math.cos(cp[2] - pyaw0)), maxY = (back ? 0.8 : 2.5) * frameDt;
      const g = [px0 + dx * k, py0 + dy * k, pyaw0 + Math.max(-maxY, Math.min(maxY, dyaw))];
      if (back || k < 1 || Math.abs(dyaw) > maxY) {
        r.stuck = r.stuck || 0;
        if (bodyFits(g[0], g[1], g[2])) { r.stuck = 0; r.why = back ? 'drift' : 'glide'; return g; }
        if (back) { r.why = 'wait'; return [px0, py0, pyaw0]; }
        if (bodyFits(g[0], g[1], cp[2])) { r.stuck = 0; return [g[0], g[1], cp[2]]; } // step with the target heading
        if (bodyFits(px0, py0, g[2])) { r.stuck = 0; return [px0, py0, g[2]]; } // turn on the spot first
        { // the straight line to its place cuts a corner: take the step along the street it is on instead
          const ax = roadAxis(g[0], g[1], pyaw0) || roadAxis(g[0], g[1], cp[2]);
          if (ax) { const nx = -ax.uy, ny = ax.ux, lim = Math.max(0, ax.hw - 1.4), lat = Math.max(-lim, Math.min(lim, (g[0] - ax.px) * nx + (g[1] - ax.py) * ny)), ry = Math.atan2(ax.uy, ax.ux);
            for (const lt of [lat, lat * 0.5, 0]) { const qx = ax.px + nx * lt, qy = ax.py + ny * lt; if ((qx - px0) * hx + (qy - py0) * hy < 0 || Math.hypot(qx - px0, qy - py0) > maxStep * 1.6 + 0.6) continue;
              for (const yy of [ry, g[2]]) if (Math.abs(Math.atan2(Math.sin(yy - pyaw0), Math.cos(yy - pyaw0))) < 0.5 && bodyFits(qx, qy, yy)) { r.stuck = 0; r.why = 'street'; return [qx, qy, yy]; } } } }
        if (d < 10 && (r.stuck += frameDt) < 1.2) return [px0, py0, pyaw0]; // wait where it stands (a valid pose) rather than pop
        r.stuck = 0; r.why = 'pop';
      }
    }
  }
  return cp;
}
const goesUp = (r) => { if (r.upK === undefined && r.rt) r.upK = r.rt.st.some((i) => /קומה [67]/.test(TR.stops[i][3])); return !!r.upK; }; // its line calls at the upper floors of the central bus station
const onWay = (r) => { const t = r.rt; if (t && t.lev === undefined) t.lev = t.sh >= 0 ? lineLevel(snapShape(SHAPES[t.sh]).pts, goesUp(r)) : null; onRamps(goesUp(r) ? 2 : 1, t ? t.lev : null); }; // the levels of the line's own route decide which of several decks above each other a bus is on
const busLevel = (r, x, y, yaw) => { onWay(r); const z = rideLevel(x, y, yaw); onRamps(0); return z; };
let busFrameNo = 0;
// Match upper-floor bus paths to the actual ramp ribbon. The road graph
// may instead have snapped them to a parallel street underneath it.
let ramps;
function alignRamp(r, path, fixed) {
  if (!BR || !goesUp(r)) return;
  // The surface lookup clips each segment at its ends. Outside a bend that
  // leaves a wedge with no hit, so use the closest point including endpoints.
  ramps ??= BR.H.ways.filter(w => w.kind === 4).flatMap(w => w.d.map(([ux, uy, length], i) => ({
    x: w.pts[i][0], y: w.pts[i][1], ux, uy, length, half: w.hw,
    height: Math.max(w.z[i], w.z[i + 1])
  })));
  const shifts = path.map(({ x, y }, i) => {
    if (i <= fixed) return null;
    const a = path[Math.max(0, i - 6)], b = path[Math.min(path.length - 1, i + 6)];
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    if (!length) return null;
    let best = Infinity, shift = null;
    for (const seg of ramps) {
      const rx = x - seg.x, ry = y - seg.y, reach = seg.half + 7;
      if (seg.height < .3 || Math.abs(rx) > reach + seg.length || Math.abs(ry) > reach + seg.length) continue;
      const { ux, uy } = seg, dot = Math.abs(ux * dx + uy * dy) / length;
      if (dot < .6) continue;
      const t = Math.max(0, Math.min(seg.length, rx * ux + ry * uy));
      const sx = t * ux - rx, sy = t * uy - ry, distance = Math.hypot(sx, sy);
      const score = distance + 3 * (1 - dot);
      if (distance > reach || score >= best) continue;
      best = score;
      const factor = Math.max(0, 1 - Math.max(0, seg.half - 3) / (distance || 1));
      shift = [sx * factor, sy * factor];
    }
    return shift;
  });
  if (!shifts.some(Boolean)) return;
  // Ease onto the deck over several metres, without moving reserved poses.
  for (let i = fixed + 1; i < path.length; i++) {
    let x = 0, y = 0, sum = 0;
    for (let j = Math.max(0, i - 6); j <= Math.min(path.length - 1, i + 6); j++) {
      const w = j === i ? 14 : 7 - Math.abs(i - j);
      sum += w;
      if (!shifts[j]) continue;
      x += shifts[j][0] * w;
      y += shifts[j][1] * w;
    }
    const scale = Math.min(1, (i - fixed) / 6) / sum;
    path[i].x += x * scale;
    path[i].y += y * scale;
  }
}
const DRV = createDrivers({ hinge: followHinge, ramp: alignRamp, long: (r) => !!(fleetStyle(r.opRef) && articulatedDoors(r.veh)), agrid, ACELL, gx, gy, ea, eb, ed, ec, ew, elanes, classes: RC, nearEdges, bodyFits, axis: roadAxis, trunk: trunkGap, treeNear, depth: roadDepth, solid: underBuilding, lev: rideLevel, level: (r, x, y, yaw) => busLevel(r, x, y, yaw), shapes: SHAPES, under: underground, snap: snapShape, route, zebras: byK(['crossing']), legs(r) { if (!r.noShape || (r.legs && r.legs[0] && r.legs[0].shape)) { r.noShape = true; r.legs = r.match = r.cand = r.sp = null; } prepareRide(r); return r.legs; },
  seen: (x, y) => camera.position.distanceTo(controls.target) < 2500 && Math.hypot(x - camera.position.x, -y - camera.position.z) < 1500, cars: () => (life && life.traffic ? life.traffic.cars : []), go: (x, y, w) => (life && life.traffic && life.traffic.goFor ? life.traffic.goFor(x, y, w) : true) });
let stepMs = 6; // milliseconds a frame for new paths and lines; a simulation takes all it needs
function* driven() { for (const r of liveRides.values()) if (r.p.length > 1) { if (r.opSeen !== r.op || r.rtSeen !== r.rt) { r.opSeen = r.op; r.rtSeen = r.rt; r.byRail = TRN.isRail(r); } if (r.byRail && TRN.classify(r)) continue; if (r.op === 'תבל' && r.rt) r.rail = true; yield r; } }
function setBusFade(geo, index, alpha) {
  const attr = geo.attributes.aFade;
  if (attr.array[index] === alpha) return;
  attr.array[index] = alpha;
  uploadSpan(attr, index, index + 1);
}
function putBody(mesh, slot, alpha, roll) {
  const turn = mesh.geometry.attributes.aRoll;
  if (turn && turn.array[mesh.count] !== roll) { turn.array[mesh.count] = roll; uploadSpan(turn,mesh.count,mesh.count+1); }
  mesh.setMatrixAt(mesh.count, dummy.matrix);
  mesh.userData.slots[mesh.count] = slot;
  setBusFade(mesh.geometry,mesh.count++,alpha);
}
const ribCount = 10;
function drawTrailer(joint, yaw, r, style, detail, slot, alpha) {
  if (!ribs) {
    const geom = bellowsGeometry();
    geom.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(MAXB*ribCount).fill(1),1));
    ribs = new THREE.InstancedMesh(geom,fading(new Lit({vertexColors:true})),MAXB*ribCount);
    ribs.count = 0; ribs.frustumCulled = false; ribs.userData.ride = 'x'; ribs.userData.half = .1;
    busGroup.add(ribs);
  }
  for (let i=0; i<ribCount; i++) {
    positionRib(dummy,joint,yaw,(i+.5)/ribCount);
    ribs.setMatrixAt(ribs.count,dummy.matrix);
    setBusFade(ribs.geometry,ribs.count++,alpha);
  }
  dummy.position.set(joint.ax,.12,-joint.ay);
  dummy.rotation.set(0,joint.angle,0); dummy.updateMatrix();
  putBody(opMesh(r.op,style,detail,joint.doors === 5 ? 2 : 1,true),slot,alpha,r.roll);
}
function updateBuses() {
  busFrameNo++;
  const live = [], railPoses = []; // drivers.js: every bus and tram has a driver; its place on its own line only ever grows
  for (const q of DRV.step(busMesh.visible ? driven() : [], clock, frameDt, stepMs)) { const { r, d, s } = q, p = DRV.display(d,frameDt); if (d.hide) continue; r.why = d.why || 'drive';
    if (d.rail) { s.under = d.under; railPoses.push({ r, d, s, x: p[0], y: p[1], yaw: p[2], sc: 1, hl: 16.5, train: true }); } else if (live.length < MAXB) live.push({ r, s, pose: p, sc: 1 }); }
  probeDistance = Infinity;
  if (ribs) ribs.count = 0;
  let n = 0, ns = 0, kits = 0; for (const m of opMeshes.values()) m.count = 0;
  nLights = 0; const lightsOn = nightF > 0.3;
  if (lightsOn) { const cd = camera.position.distanceTo(controls.target); headPts.material.size = Math.min(9, Math.max(2.4, cd * 0.012)); tailPts.material.size = headPts.material.size * 0.66; }
  const tx = controls.target.x, ty = -controls.target.z, signR = camera.position.distanceTo(controls.target) < 1200 ? 650 : 0;
  for (const a of live) {
    if (!a.pose) continue; const r = a.r, [x, y, syaw] = a.pose, sc = a.sc;
    { const o = r.drawn, d = o ? (x-o[0])*Math.cos(syaw)+(y-o[1])*Math.sin(syaw) : 0; // the wheels roll what the bus has moved
      r.roll = ((r.roll || 0) + (Math.abs(d) < 5 ? d : 0)/.5) % (2*Math.PI); }
    a.s.x = x; a.s.y = y; r.fx = x; r.fy = y; a.s.yaw = syaw; r.drawn = [x, y, syaw, clock]; r.drawnN = busFrameNo;
    dummy.position.set(x, 0.12, -y); dummy.rotation.set(0, syaw, 0); dummy.scale.set(sc, sc, sc); dummy.updateMatrix(); onWay(r);
    const style = fleetStyle(r.opRef);
    const joint = style && busPose(r,x,y,syaw,busFrameNo) || null; r.joint = joint;
    const distance = camera.position.distanceTo(dummy.position);
    const detail = !!style && distance < (LOWQ || PHONE.matches ? 55 : 115);
    if (lightsOn) addLights(x,y,syaw,12*sc,joint);
    if (joint) {
      dummy.position.set(joint.frontX,.12,-joint.frontY);
      dummy.scale.x = 10.4/12; dummy.updateMatrix();
    }
    if (detail && distance < probeDistance) {
      probeMatrix.copy(dummy.matrix); probeDistance = distance;
    }
    putBody(opMesh(r.op,style,detail,joint ? Math.min(3,joint.doors-1) : 0),n,a.s.alpha,r.roll);
    if (!detail) {
      busKit.setMatrixAt(kits, dummy.matrix);
      setBusFade(busKitGeo, kits++, a.s.alpha);
    }
    if (signR && a.s.alpha > 0.9 && ns < 400 && Math.hypot(x - tx, y - ty) < signR) { const sl = signSlot(r); if (sl) { signMesh.setMatrixAt(ns, dummy.matrix); signAttr.setXYZ(ns, sl.i % 2, Math.floor(sl.i / 2), detail ? -Math.max(.01, sl.w) : sl.w); ns++; } }
    if (joint) drawTrailer(joint,syaw,r,style,detail,n,a.s.alpha);
    onRamps(0); busSlots[n] = { r, s: a.s }; n++;
  }
  if (ribs) uploadInstances(ribs);
  busKit.count = kits; uploadInstances(busKit);
  for (const m of tramMeshes) m.count = 0;
  for (const { r, d, s, x, y, yaw, sc } of railPoses) {
    if (!trainClear(x, y, yaw)) continue; // under or through a building: not drawn
    const ghost = s.under, set = ghost ? tramGhost : tramSolid;
    if (lightsOn && !ghost) addLights(x, y, yaw, 33 * sc);
    if (set.mid.count < 80) for (const [kind, f, flip] of TRAM_PARTS) { // each section lies between two points of the train's line on the track
      const m = set[kind], hl = TRAM_LEN[kind] / 2;
      const a = tramPoint(d,f-hl), b = tramPoint(d,f+hl);
      const px = (a[0]+b[0])/2, py = (a[1]+b[1])/2, pyaw = Math.atan2(b[1]-a[1],b[0]-a[0]);
      dummy.position.set(px, 0.1, -py); dummy.rotation.set(0, pyaw + flip, 0); dummy.scale.set(sc, sc, sc); dummy.updateMatrix();
      m.setMatrixAt(m.count, dummy.matrix); m.userData.slots[m.count++] = n; }
    busSlots[n] = { r, s }; n++;
  }
  n = TRN.update(busMesh.visible ? liveRides.values() : [], clock, frameDt, busSlots, n, lightsOn ? endLights : null);
  headPts.visible = tailPts.visible = lightsOn && nLights > 0; headGeo.setDrawRange(0, nLights); tailGeo.setDrawRange(0, nLights); uploadPrefix(headGeo.attributes.position, nLights); uploadPrefix(tailGeo.attributes.position, nLights);
  for (const m of tramMeshes) uploadInstances(m);
  busMesh.count = n; busSlots.length = n; /* nobody finds a vehicle of an earlier frame */ for (const m of opMeshes.values()) uploadInstances(m);
  signMesh.count = ns; uploadInstances(signMesh, signAttr);
  for (const [id, sl] of signSlots) if (clock - sl.seen > 5) { signSlots.delete(id); freeSlots.push(sl.i); }
  if (atlasDirty && performance.now() - atlasUploaded > 250) { atlasTex.needsUpdate = true; atlasDirty = false; atlasUploaded = performance.now(); }
  signMat.uniforms.uTime.value = performance.now() / 1000; facadeUniforms.uTime.value = (performance.now() / 1000) % 1000;
  if (!liveOk) return;
  $('bus-clock').textContent = new Date(clock * 1000).toLocaleTimeString('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  $('bus-count').textContent = t('onMap', { n: nf(n) });
}
const BB = { S: 32.022, W: 34.728, N: 32.152, E: 34.86 };
async function getJSON(url, tries = 3) { // 25 s timeout per request, retried
  for (let k = 1; ; k++) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000);
    try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
    catch (e) { if (k >= tries) throw new Error(e.name === 'AbortError' ? 'the feed did not answer within 25 s' : e.message); await new Promise((res) => setTimeout(res, 1500 * k)); }
    finally { clearTimeout(timer); }
  }
}
async function pollLive() {
  // the feed runs 5-15 min behind real time. First ask Open Bus for its newest loaded snapshot and fetch only the
  // few minutes before it (about one page); afterwards continue from the newest report already received.
  let rows = null;
  if (earlyLiveP) { if (!liveOk) $('bus-note').textContent = t('stDownload'); rows = await earlyLiveP; earlyLiveP = null; }
  if (!rows) {
  let from, to = new Date();
  if (!liveNewest) {
    if (!liveOk) { $('bus-note').textContent = t('stFind'); liveStage = 'stFind'; }
    const snaps = await getJSON(`${API}/siri_snapshots/list?limit=6&order_by=id%20desc`);
    const sn = snaps.find((x) => x.etl_status === 'loaded') || snaps[0];
    const [Y, Mo, Dd, h, mi] = sn.snapshot_id.split('/').map(Number), st = Date.UTC(Y, Mo - 1, Dd, h, mi);
    from = new Date(st - 5 * 60e3); to = new Date(st + 2 * 60e3);
  } else from = new Date((liveNewest - 150) * 1000);
  rows = [];
  for (let off = 0; off < 60000; off += 5000) {
    if (!liveOk) { $('bus-note').textContent = t('stDownload'); liveStage = 'stDownload'; }
    const q = new URLSearchParams({ limit: '5000', offset: String(off), recorded_at_time_from: from.toISOString(), recorded_at_time_to: to.toISOString(), lat__greater_or_equal: BB.S, lat__lower_or_equal: BB.N, lon__greater_or_equal: BB.W, lon__lower_or_equal: BB.E });
    const page = await getJSON(`${API}/siri_vehicle_locations/list?${q}`);
    rows = rows.concat(page); if (page.length < 5000) break;
  }
  }
  if (!replayMode) ingestRows(rows, Date.now() / 1000); // a collision-audit replay owns the rides
}
function ingestRows(rows, nowS) { // SIRI rows -> rides (shared by the live poll and the collision-audit replay)
  const times = [];
  for (const w of rows) {
    const t = Math.floor(Date.parse(w.recorded_at_time) / 1000);
    if (!(t > nowS - 3600 && t < nowS + 60)) continue; // some records carry bogus future timestamps
    times.push(t);
    let r = liveRides.get(w.siri_ride__id);
    if (!r) { r = { id: w.siri_ride__id, lineRef: w.siri_route__line_ref, line: '?', op: `operator ${w.siri_route__operator_ref}`, to: '', veh: w.siri_ride__vehicle_ref, opRef: w.siri_route__operator_ref, p: [] }; const meta = routeMeta(r.lineRef); if (meta) Object.assign(r, meta); liveRides.set(r.id, r); }
    if (!r.p.some((p) => p.t === t)) {
      const pt = { t, x: (w.lon - LON0) * KX, y: (w.lat - LAT0) * KY, b: w.bearing || 0, v: w.velocity || 0 };
      if (!r.p.length || t > r.p[r.p.length - 1].t) r.p.push(pt); else { r.p.push(pt); r.p.sort((a, b) => a.t - b.t); r.legs = null; r.match = null; r.cand = null; }
    }
  }
  const now = nowS;
  if (times.length) { times.sort((a, b) => a - b); const newest = times[Math.floor(times.length * 0.98)]; liveNewest = Math.max(liveNewest, newest); lagWant = Math.max(90, now - liveNewest + 120); if (!lagSet) clock = 0; /* the delay was a guess until now: the clock may go back this once, before any vehicle is drawn, or it would stand still until the guess is made up for */ if (!lagSet || Math.abs(lagWant - liveLag) > 400) { liveLag = lagWant; lagSet = true; } }
  for (const [id, r] of liveRides) if (r.p[r.p.length - 1].t < now - 1800) liveRides.delete(id);
  // line numbers and operators: looked up in the background, buses show as soon as positions arrive
  const missing = [...new Set([...liveRides.values()].filter((r) => !r.rt || (r.train && !r.to)).map((r) => r.lineRef))].filter((l) => !routeCache.has(l));
  (async () => {
    for (let i = 0; i < missing.length; i += 80) {
      const day = new Date().toISOString().slice(0, 10);
      const gq = new URLSearchParams({ limit: '1000', line_refs: missing.slice(i, i + 80).join(','), date_from: day, date_to: day });
      const routes = await fetch(`${API}/gtfs_routes/list?${gq}`).then((r) => r.json()).catch(() => []);
      routes.forEach((g) => routeCache.set(g.line_ref, { line: /^(nan|null|none|undefined|)$/i.test(String(g.route_short_name ?? '').trim()) ? '?' : g.route_short_name, /* the feed sends NaN for a line without a number */ op: g.agency_name, to: (g.route_long_name || '').split('<->').pop().split('-')[0], ends: (g.route_long_name || '').split('<->').map((q) => q.slice(0, q.lastIndexOf('-')).trim()) }));
      for (const r of liveRides.values()) { const m = !r.rt && routeCache.get(r.lineRef); if (m) { Object.assign(r, m); r.set = null; } }
    }
  })();
  for (const r of liveRides.values()) { const m = !r.rt && routeCache.get(r.lineRef); if (m) { Object.assign(r, m); r.set = null; } }
  return times;
}
function setStatus(ok, err) {
  if (ok && !liveOk) { placeT0 = placeNt = performance.now(); placeN = 0; }
  liveErr = ok ? '' : err; liveOk = ok;
  if (!ok) toastDone = false; // a later failure shows the pill again
  const badge = $('bus-badge'); badge.textContent = ok ? t('live') : t('offline'); badge.classList.toggle('live', ok);
  $('bus-retry').hidden = ok;
  $('bus-note').textContent = ok ? t('noteOk', { m: Math.round(liveLag / 60) }) : t('noteErr', { e: err });
  if (!ok) { $('bus-clock').textContent = '--:--'; $('bus-count').textContent = ''; }
}
let polling = false;
let replayMode = false;
async function refreshLive() {
  if (polling || replayMode) return; polling = true;
  try { await pollLive(); setStatus(true); } catch (e) { setStatus(false, e && e.message ? e.message : 'blocked'); } finally { polling = false; }
}
$('bus-retry').addEventListener('click', () => { $('bus-note').textContent = t('stConnect'); refreshLive(); });
$('toast-retry').addEventListener('click', () => { liveErr = ''; liveT0 = performance.now(); liveStage = 'stConnect'; toastDone = false; refreshLive(); });
function updateToast() {
  const el = $('bus-toast'); if (!el || $('loading')) return; // the city loader is still up
  const badge = $('bus-badge');
  if (toastDone) { if (!el.hidden && performance.now() - toastDoneAt > 2600) el.hidden = true; return; }
  el.hidden = false; el.classList.remove('ok', 'err');
  if (innerWidth > 760) { const sr = $('search').getBoundingClientRect(); el.style.top = `${Math.round(sr.bottom + 10)}px`; } // just below the search box
  const secs = Math.round((performance.now() - liveT0) / 1000);
  if (liveErr) {
    el.classList.add('err'); $('toast-spin').hidden = true; $('toast-retry').hidden = false;
    $('toast-text').textContent = t('loadFail'); $('toast-sub').textContent = liveErr;
    badge.textContent = t('offline'); badge.classList.remove('loading');
    return;
  }
  $('toast-retry').hidden = true;
  if (!liveOk) {
    $('toast-spin').hidden = false; $('toast-text').textContent = t(liveStage);
    $('toast-sub').textContent = t('wait', { s: secs });
    badge.textContent = t('loading'); badge.classList.add('loading');
    return;
  }
  badge.classList.remove('loading');
  const n = busMesh.count, waiting = performance.now() - placeT0;
  if (n > placeN * 1.03 + 5) { placeN = n; placeNt = performance.now(); } // still growing
  if ((n < 20 || performance.now() - placeNt < 1500) && waiting < 15000) { $('toast-spin').hidden = false; $('toast-text').textContent = t('stPlace'); $('toast-sub').textContent = t('soFar', { n: nf(n) }); return; }
  $('toast-spin').hidden = true; el.classList.add('ok'); $('toast-text').textContent = t('liveBuses', { n: nf(n) }); $('toast-sub').textContent = t('clickFollow');
  toastDone = true; toastDoneAt = performance.now();
}
refreshLive(); setInterval(refreshLive, 60e3);

// ------------------------------------------------------------------ time of day
const TOD = {
  day: { top: 0x3f7fc6, sky: 0xc3d6e2, fog: 0xd3e2ea, hemi: [0xe2e8f0, 0xc9baa0, 0.74], sun: [0xffeccb, LOWQ ? 3.3 : 4.8], dir: [-0.45, 0.75, 0.48], night: 0, lamps: 0 },
  dusk: { top: 0x3f5c98, sky: 0xe6c3a3, fog: 0xd3b9a6, hemi: [0xf0d8c8, 0x7a6f74, 0.75], sun: [0xffb27a, LOWQ ? 1.5 : 2.6], dir: [-0.9, 0.22, -0.3], night: 0.45, lamps: 0.6 },
  night: { top: 0x080d1a, sky: 0x262e46, /* the town lights its own sky: photograph of 25 February 2026 */ fog: 0x0f1a2c, hemi: [0x75799a, 0x6a5642, 1.5], sun: [0x8fa8d8, 0.4], dir: [0.4, 0.8, -0.3], night: 1, lamps: 1 },
};
let todKey = 'now', nightF = 0, cloudF = 0; const WX_CLOUD = () => 0.28 + 0.72 * cloudF;
const cA = new THREE.Color(), cB = new THREE.Color();
const lerpHex = (a, b, f) => cA.set(a).lerp(cB.set(b), f).getHex();
function mixTod(a, b, f) { return { top: lerpHex(a.top, b.top, f), sky: lerpHex(a.sky, b.sky, f), fog: lerpHex(a.fog, b.fog, f), hemi: [lerpHex(a.hemi[0], b.hemi[0], f), lerpHex(a.hemi[1], b.hemi[1], f), a.hemi[2] + (b.hemi[2] - a.hemi[2]) * f], sun: [lerpHex(a.sun[0], b.sun[0], f), a.sun[1] + (b.sun[1] - a.sun[1]) * f], dir: a.dir.map((v, i) => v + (b.dir[i] - v) * f), night: a.night + (b.night - a.night) * f, lamps: a.lamps + (b.lamps - a.lamps) * f }; }
function sunPos(d, lat, lon) { // solar azimuth (from north, clockwise) and elevation, radians
  const rad = Math.PI / 180, n = d.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * rad, lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, eps = (23.439 - 0.0000004 * n) * rad;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const H = (((18.697374558 + 24.06570982441908 * n) % 24) * 15 + lon) * rad - ra;
  const el = Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(lat * rad) - Math.sin(lat * rad) * Math.cos(H));
  return { az: (az + 2 * Math.PI) % (2 * Math.PI), el };
}
function applyTod(T) {
  const sunI = T.sun[1] * (1 - 0.55 * cloudF);
  const grey = new THREE.Color(0x9aa4ab), kc = cloudF * 0.45 * (1 - T.night);
  scene.background = new THREE.Color(T.sky).lerp(grey, kc); scene.fog = new THREE.Fog(scene.background.getHex(), 3000, 14000 - cloudF * 5000);
  skyU.uHor.value.copy(scene.background); skyU.uTop.value.set(T.top).lerp(grey, kc * 1.4); skyU.uSunCol.value.set(T.sun[0]).multiplyScalar(1 - 0.8 * cloudF); skyU.uNight.value = T.night; skyU.uSun.value.set(...T.dir);
  hemi.color.set(T.hemi[0]); hemi.groundColor.set(T.hemi[1]); hemi.intensity = T.hemi[2] * (LOWQ ? 1 : 0.42); skyU.uCloud.value = WX_CLOUD(); updateEnv();
  sun.color.set(T.sun[0]); sun.intensity = sunI; SUN_DIR.set(...T.dir).normalize();
  facadeUniforms.uNight.value = T.night; facadeUniforms.uSky.value.set(T.sky); nightF = T.night; photoTint(T);
  { // how late it is: all evening the city is lit, by one in the morning most rooms are dark, and they come back before dawn
    const h = todKey === 'now' ? (new Date().getUTCHours() + new Date().getUTCMinutes() / 60 + 2.5) % 24 : 20, hh = h < 12 ? h + 24 : h; // close enough to Israel time in both seasons
    facadeUniforms.uLate.value = Math.max(0, Math.min(1, (hh - 21.5) / 3.5)) * (1 - Math.max(0, Math.min(1, (hh - 28.5) / 1.5)) * 0.6); }
  for (const ts of towerSigns) { const want = T.night > 0.45 ? ts.night : ts.day; if (ts.mat.map !== want) { ts.mat.map = want; ts.mat.needsUpdate = true; } }
  lamps.visible = T.lamps > 0.02; lamps.material.opacity = T.lamps; lampPools.visible = T.lamps > 0.02; lampPools.material.uniforms.uK.value = T.lamps * 0.34;
  for (const m of tramGlowMats) m.emissiveIntensity = T.night; // the saloon lights show through the glazing after dark
  busNight = busU.uBusN.value = T.night; for (const m of [...opMeshes.values(), ...Object.values(tramSolid)]) for (const mt of m.material) busTone(mt); busTone(busKit.material);
}
function nowTod() { // blend presets by the real sun over Tel Aviv
  const { az, el } = sunPos(new Date(), 32.08, 34.78), deg = el * 180 / Math.PI;
  let T = deg > 10 ? TOD.day : deg > -6 ? mixTod(TOD.dusk, TOD.day, (deg + 6) / 16) : mixTod(TOD.night, TOD.dusk, Math.max(0, (deg + 14) / 8));
  const e = Math.max(el, 0.18); T = { ...T, dir: deg > -2 ? [Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)] : T.dir };
  return T;
}
function setTod(k) {
  todKey = k; applyTod(k === 'now' ? nowTod() : TOD[k]);
  document.querySelectorAll('#tod button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === k)));
}
document.querySelectorAll('#tod button').forEach((b) => b.addEventListener('click', () => setTod(b.dataset.v)));
setTod(TOD[URLH.t] ? URLH.t : 'now');
setInterval(() => { if (todKey === 'now') setTod('now'); }, 60e3);

await tick();
// ------------------------------------------------------------------ UI
const C = M.counts;
const pct = (a, b) => `${Math.round((a / b) * 100)}%`;
const LINE_COUNT = new Set(Object.values(ROUTES).filter((r) => r.t === 3 || r.t === 0).map((r) => `${r.a}|${r.s}`)).size;
function renderStats() {
  $('stats').innerHTML = [['sBuildings', nf(C.buildings)], ['sMun', nf(C.municipal)], ['sMeasured', pct(C.measuredMunicipal, C.municipal)], ['sYear', pct(C.withYear, C.municipal)], ['sPil', nf(C.pilotis)], ['sRoads', nf(C.roads)], ['sCross', nf(C.crossings)], ['sStops', nf(C.busStops)], ['sLines', nf(LINE_COUNT)], ['sTrees', nf(C.treesSurvey + C.treesOsm)], ['sTreesGen', nf(C.treesGenerated)]].map(([k, v]) => `<dt>${t(k)}</dt><dd>${v}</dd>`).join('');
  $('age-legend').innerHTML = ['#cc8c4d', '#f7f5e6', '#8cbfd9', '#598ccc', '#334da6', '#cccccc'].map((c, i) => `<span><i class="sw" style="background:${c};border:1px solid var(--line)"></i>${t('eras')[i]}</span>`).join('');
  $('speed-legend').innerHTML = SPEED_COLORS.map((c, i) => `<span style="display:inline-flex;gap:5px;align-items:center"><i class="sw" style="background:${c}"></i>${t('spd')[i]}</span>`).join('') + `<span class="mini" id="speed-note"></span>`;
}
const SPEED_COLORS = ['#d7263d', '#f08a24', '#f2c94c', '#3aa65b'];
$('t-age').addEventListener('change', (e) => { facadeUniforms.uAge.value = e.target.checked ? 1 : 0; $('age-legend').hidden = !e.target.checked; });
$('t-est').addEventListener('change', (e) => (facadeUniforms.uEst.value = e.target.checked ? 1 : 0));
let showTrees = true, showGen = true;
$('t-trees').addEventListener('change', (e) => (showTrees = e.target.checked));
$('t-gen').addEventListener('change', (e) => (showGen = e.target.checked));
$('t-buses').addEventListener('change', (e) => { busMesh.visible = busGroup.visible = e.target.checked; });
$('t-labels').addEventListener('change', (e) => (showLabels = e.target.checked));
$('t-pois').addEventListener('change', (e) => (poiMesh.visible = e.target.checked));
const setPanelMin = (m) => { $('panel').classList.toggle('min', m); $('collapse').textContent = m ? '+' : '–'; $('collapse').setAttribute('aria-label', m ? 'Expand panel' : 'Collapse panel'); };
$('collapse').addEventListener('click', () => setPanelMin(!$('panel').classList.contains('min')));
// phones: the panel starts as a menu button; a selection folds it away again and brings its own close button
const PHONE = matchMedia('(max-width: 760px)'); if (PHONE.matches) setPanelMin(true);
new MutationObserver(() => { const el = $('info'), on = !el.hidden; document.body.classList.toggle('has-info', on);
  if (on && !$('info-x')) { const b = document.createElement('button'); b.id = 'info-x'; b.type = 'button'; b.textContent = '✕'; b.setAttribute('aria-label', isEn() ? 'Close' : 'סגירה'); el.prepend(b); }
  if (on && follow && !$('info-c')) { const b = document.createElement('button'); b.id = 'info-c'; b.type = 'button'; b.title = isEn() ? 'Back to the vehicle' : 'חזרה לכלי הרכב'; b.setAttribute('aria-label', b.title); b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>'; ($('info-x') || el.firstChild).after(b); }
  if (on && PHONE.matches) setPanelMin(true); }).observe($('info'), { childList: true, attributes: true, attributeFilter: ['hidden'] });
$('info').addEventListener('click', (e) => { if (e.target.id === 'info-x') { e.stopPropagation(); stopFollow(); show(''); } else if (e.target.closest('#info-c')) { e.stopPropagation(); recentreFollow(); } });
$('bus-toast').addEventListener('click', (e) => { if (e.target.closest('button')) return; $('bus-toast').hidden = true; toastDone = true; toastDoneAt = 0; }); // a tap puts the status pill away
renderer.domElement.addEventListener('pointerdown', () => { if (PHONE.matches && !$('panel').classList.contains('min')) setPanelMin(true); }); // touching the map closes the open menu
let fly = null;
function flyTo(x, y, dist = 650, opts = {}) { // smooth camera move to a point on the ground, keeping the viewing angle
  const to = new THREE.Vector3(x, 0, -y), off = camera.position.clone().sub(controls.target);
  if (opts.az != null) { const pol = Math.acos(Math.max(-1, Math.min(1, off.y / off.length()))); off.set(Math.sin(pol) * Math.sin(opts.az), Math.cos(pol), Math.sin(pol) * Math.cos(opts.az)); }
  off.setLength(dist); const far = controls.target.distanceTo(to);
  fly = { t0: performance.now(), fromT: controls.target.clone(), toT: to, fromP: camera.position.clone(), toP: to.clone().add(off), dur: Math.max(900, Math.min(2400, 800 + far * 0.6)), arc: Math.min(500, far * 0.18) };
}

// ------------------------------------------------------------------ picking
const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2(); let down = null;
const row = (a, b, cls = '') => `<div class="row ${cls}"><span>${a}</span><span dir="auto">${b}</span></div>`;
let panelFn = null, panelEvery = 0, panelAt = 0;
const show = (html) => { $('info').innerHTML = html; $('info').hidden = !html; if (!html) { panelFn = null; clearHighlight(); clearLine(); } };
function openPanel(fn, every = 0) { panelFn = fn; panelEvery = every; panelAt = performance.now(); $('info').innerHTML = fn(); $('info').hidden = false; }
const STYLE_LABEL = DICT.en.styles;
renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const rc = renderer.domElement.getBoundingClientRect();
  mouse.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  { const px = e.clientX - rc.left, py = e.clientY - rc.top; for (let i = lblRects.length - 1; i >= 0; i--) { const [x0, y0, x1, y1, sl] = lblRects[i]; if (px >= x0 - 3 && px <= x1 + 3 && py >= y0 - 3 && py <= y1 + 3) { startFollow(sl.r, sl.s); return; } } }
  const near = [...tiles.values()].filter((t) => t.meshes.length || t.treeMeshes.length);
  const targets = [...opMeshes.values(), ...tramMeshes, ...TRN.meshes(), ...stopMeshes, ...near.flatMap((t) => t.meshes), ...near.flatMap((t) => t.treeMeshes.filter((m) => m.visible)), ...roadMeshes];
  const hit = ray.intersectObjects(targets, false)[0];
  if (!hit) { stopFollow(); return show(''); }
  const k = hit.object.userData.kind;
  if (k !== 'bus') stopFollow();
  if (k === 'busstop') {
    const st = hit.object.userData.list[hit.instanceId]; const ti = TR_BY_CODE.get(Number(st.code));
    if (ti != null) showStop(ti, false); else openPanel(() => `<div class="t" dir="auto">${esc(st.name || t('busStop'))}</div>${st.code ? row(t('stopCode'), st.code) : ''}${st.addr ? row(t('address'), esc(st.addr)) : ''}`);
  } else if (k === 'bus') {
    const sl = busSlots[hit.object.userData.slots[hit.instanceId]]; if (!sl) return show('');
    startFollow(sl.r, sl.s);
  } else if (k === 'building') {
    const { tile, starts } = hit.object.userData; let lo = 0, hi = starts.length - 2;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= hit.face.a) lo = mid; else hi = mid - 1; }
    showBuilding(tile.buildings[lo]);
  } else if (k === 'road') {
    const r = R.list[hit.object.geometry.attributes.rid.array[hit.face.a]];
    if (!r) return show('');
    openPanel(() => { const nm = stName(r.name); return `<div class="t" dir="auto">${esc(nm || t('unnamed'))}</div>${row(t('type'), rcls(r))}${DRIVE.has(rcls(r)) ? row(t('lanes'), r.lanes || '–') + row(t('direction'), r.flags & 1 ? t('oneway') : t('twoway')) : ''}${row(t('width'), `${r.w.toFixed(1)} ${t('m')}`)}`; });
  } else if (k === 'tree') {
    const ud = hit.object.userData, src = ud.list[hit.instanceId]?.[3];
    openPanel(() => `<div class="t">${t('species')[ud.sp]}</div>${row(t('source'), src === 1 ? t('treeSurvey') : src === 2 ? t('srcOsm') : t('treeRule'))}`);
  }
});

function nearestStreet(x, y) {
  let best = '', bd = 60;
  for (const r of R.list) { if (!r.name) continue; const p = r.pts; if (!p) continue;
    for (let i = 0; i < p.length - 1; i++) { const [ax, ay] = p[i], [bx, by] = p[i + 1]; if (Math.abs(ax - x) > 200 && Math.abs(bx - x) > 200) continue; if (Math.abs(ay - y) > 200 && Math.abs(by - y) > 200) continue;
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-6, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
      if (d < bd) { bd = d; best = M.streets[r.name - 1]; } } }
  return best;
}
function nearbyBuses(st) {
  if (!liveOk) return t('offline2');
  const lines = new Set(); for (let i = 0; i < busMesh.count; i++) { const sl = busSlots[i]; if (Math.hypot(sl.s.x - st.x, sl.s.y - st.y) < 300) lines.add(sl.r.line); }
  return lines.size ? [...lines].sort((a, b) => (parseInt(a) || 0) - (parseInt(b) || 0)).join(', ') : t('noneNow');
}
// ------------------------------------------------------------------ follow a bus
let followPrev = null, followLost = 0, followYaw = null, orbiting = false, followStartT = 0, followSide = null;
// camera offset in the bus's own frame (metres forward, to its right, up)
const FOLLOW_CAM0 = { f: 17, r: 6.5, up: 4.6 }, FOLLOW_AIM = { f: 3.5, up: 2.0 }; // front three-quarter view from the bus's door side // head-on, ~4.5 m ahead of the windscreen, the bus drives towards the viewer
const FOLLOW_RAIL = { f: 36, r: 14, up: 14 }, AIM_RAIL = { f: 10, up: 1.5 }; // trains are 33 m long: stand further off and higher
const FOLLOW_TRAIN = { f: 40, r: -10, up: 7 }, AIM_TRAIN = { f: 4, up: 2.2 }; // past the nose of the first car, on the side of the free track
let followCam = { ...FOLLOW_CAM0 }, followAim = FOLLOW_AIM;
const busLocal = (x, y, yaw, f, r, up) => { const dx = Math.cos(yaw), dy = Math.sin(yaw); return new THREE.Vector3(x + dx * f + dy * r, up + followLevel(x, y, yaw), -(y + dy * f - dx * r)); };
function followLevel(x, y, yaw) { const f = follow != null && liveRides.get(follow); return f ? busLevel(f, x, y, yaw) : rideLevel(x, y, yaw); }
function busInfo(r, s) {
  let next = '';
  if (r.rt && s.sAlong != null) {
    const v = Math.max(s.kmh, r.train ? 45 : 12) / 3.6, items = [];
    for (let j = 0; j < r.rt.st.length && items.length < 5; j++) { const d = r.rt.sd[j] - s.sAlong; if (d > 15) items.push(`<div class="lrow"><span class="ds" dir="auto">${esc(trStopName(r.rt.st[j]))}</span><span class="eta">${d / v < 45 ? t('nowS') : t('mins', { m: Math.max(1, Math.round(d / v / 60)) })}</span></div>`); }
    if (items.length) next = `<div class="mini" style="margin-top:4px">${t('nextStops')}</div>${items.join('')}`;
  }
  return `<div class="t" dir="auto">${r.rail ? t('lightRail') : `${t(r.train ? 'train' : 'line')} ${esc(r.line)} · ${esc(opTxt(r))}`}</div>${r.train && r.from ? row(t('from'), esc((isEn() && r.fromEn) || r.from)) : ''}${r.to ? row(t('towards'), esc(destTxt(r))) : ''}${row(t('speed'), `${s.kmh} ${t('kmh')}`)}${r.rail || r.train ? '' : row(t('vehicle'), esc(r.veh))}${row(t('lastGps'), t('sAgo', { s: Math.max(0, Math.round(clock - s.last)) }))}${s.under ? `<div class="mini">${t('underground')}</div>` : ''}${next}<div class="seg" style="margin-top:4px">${r.rt && !r.train ? `<button data-line="${r.rt.a}|${r.rt.s}">${t('lineView')}</button>` : ''}<button data-act="view">${t('viewDriver')}</button><button data-act="unfollow">${t('stopFollow')}</button></div>`;
}
function startFollow(r, s) {
  setFollowFree(false);
  follow = r.id; followPrev = null; followLost = 0; orbiting = false; followStartT = performance.now(); followSide = null; followYaw = s.yaw; followCam = { ...(r.rail ? FOLLOW_RAIL : r.train ? FOLLOW_TRAIN : FOLLOW_CAM0) }; followAim = r.rail ? AIM_RAIL : r.train ? AIM_TRAIN : FOLLOW_AIM;
  const toT = busLocal(s.x, s.y, s.yaw, followAim.f, 0, followAim.up), far = controls.target.distanceTo(toT);
  fly = { t0: performance.now(), fromT: controls.target.clone(), toT, fromP: camera.position.clone(), toP: busLocal(s.x, s.y, s.yaw, followCam.f, followCam.r, followCam.up), follow: true, dur: Math.max(1100, Math.min(2600, 900 + far * 0.9)), arc: Math.min(380, far * 0.28) };
  panelFn = null; clearHighlight(); show(busInfo(r, s));
}
function stopFollow() { setFollowFree(false); follow = null; followPrev = null; followView = 'front'; applyCockpit(false); }
// driver's view: the camera sits at the driver's eye, just ahead of the windscreen, and looks down the road; drag to look around
let followView = 'front', cockpitOn = false, drvYaw = null, lookYaw = 0, lookPitch = 0, looking = false, lookX = 0, lookY = 0;
function applyCockpit(on) {
  if (on === cockpitOn) return; cockpitOn = on;
  $('cockpit').hidden = !on; document.body.classList.toggle('driver', on); controls.enabled = !on;
  camera.fov = on ? 66 : 38; camera.near = on ? 0.35 : 1.5; camera.updateProjectionMatrix();
  if (on) { setFollowFree(false); fly = null; orbiting = false; drvYaw = null; lookYaw = lookPitch = 0; $('ck-exit').textContent = t('viewOut'); $('ck-hint').textContent = t('ckHint'); $('ck-nextl').textContent = t('nextStop'); }
  else { followSide = null; looking = false; }
}
function setFollowView(v) { if (!follow) return; followView = v; if (v !== 'driver') applyCockpit(false); }
$('ck-exit').addEventListener('click', () => setFollowView('front'));
renderer.domElement.addEventListener('pointerdown', (e) => { if (cockpitOn) { looking = true; lookX = e.clientX; lookY = e.clientY; } });
addEventListener('pointermove', (e) => { if (!cockpitOn || !looking) return; lookYaw = Math.max(-2.3, Math.min(2.3, lookYaw - (e.clientX - lookX) * 0.005)); lookPitch = Math.max(-0.45, Math.min(0.55, lookPitch - (e.clientY - lookY) * 0.003)); lookX = e.clientX; lookY = e.clientY; });
addEventListener('pointerup', () => { looking = false; });
function driverTick(sl) {
  const { x, y, yaw } = sl.s, r = sl.r, rail = r.rail || r.op === 'תבל';
  let d = yaw - (drvYaw ?? yaw); d = Math.atan2(Math.sin(d), Math.cos(d)); drvYaw = (drvYaw ?? yaw) + d * (1 - Math.exp(-frameDt * 7));
  if (!looking) { const k = Math.exp(-frameDt * 1.8); lookYaw *= k; lookPitch *= k; } // the view drifts back to the road
  const P = busLocal(x, y, drvYaw, r.train ? sl.s.hl + 0.4 : rail ? 16.9 : 6.3, rail || r.train ? 0 : -0.7, rail || r.train ? 2.75 : 2.2), a = drvYaw + lookYaw, cp = Math.cos(lookPitch);
  camera.position.copy(P); controls.target.set(P.x + Math.cos(a) * cp * 40, P.y - 2.2 + Math.sin(lookPitch) * 40, P.z - Math.sin(a) * cp * 40); camera.lookAt(controls.target);
  followPrev = new THREE.Vector3(x, followLevel(x, y, yaw), -y);
  $('ck-wheel').style.transform = `rotate(${(-d * 520).toFixed(1)}deg)`; // the wheel turns with the bus
  if (frame % 12 === 0) {
    $('ck-speed').firstChild.textContent = sl.s.kmh; $('ck-speed').lastChild.textContent = t('kmh');
    $('ck-line').textContent = rail ? 'R' : r.line; $('ck-line').style.background = rail ? '#c0392b' : opColor(r.op);
    let nx = ''; if (r.rt && sl.s.sAlong != null) for (let j = 0; j < r.rt.st.length; j++) if (r.rt.sd[j] - sl.s.sAlong > 15) { nx = trStopName(r.rt.st[j]); break; }
    $('ck-next').textContent = nx || destTxt(r) || ''; $('ck-nextl').textContent = nx ? t('nextStop') : t('towards');
  }
}
addEventListener('keydown', (e) => {
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'Escape') { if (!$('help').hidden) { $('help').hidden = true; return; } if (followView === 'driver') { setFollowView('front'); return; } stopFollow(); show(''); }
  if (e.key.toLowerCase() === 'v' && follow && !e.ctrlKey && !e.metaKey && !e.altKey) setFollowView(followView === 'driver' ? 'front' : 'driver');
  if ((e.key === ']' || e.key === '[') && follow) stepOnLine(e.key === ']' ? 1 : -1);
});
function stepOnLine(dir) { // next / previous bus of the same line and direction, by position along the route
  const cur = busSlots.slice(0, busMesh.count).find((b) => b.r.id === follow); if (!cur) return;
  const same = busSlots.slice(0, busMesh.count).filter((b) => b.r.lineRef === cur.r.lineRef && b.s.sAlong != null && cur.s.sAlong != null);
  const pick = same.filter((b) => dir > 0 ? b.s.sAlong > cur.s.sAlong + 1 : b.s.sAlong < cur.s.sAlong - 1).sort((a, b) => dir > 0 ? a.s.sAlong - b.s.sAlong : b.s.sAlong - a.s.sAlong)[0];
  if (pick) startFollow(pick.r, pick.s);
}
// URL keeps the view: c=x,y,distance,azimuth,polar  f=vehicle  t=time of day
let lastHash = '';
function writeHash() {
  const t = controls.target, o = camera.position.clone().sub(t), dist = o.length(), az = Math.atan2(o.x, o.z), pol = Math.acos(Math.max(-1, Math.min(1, o.y / dist)));
  const parts = [`c=${Math.round(t.x)},${Math.round(-t.z)},${Math.round(dist)},${az.toFixed(2)},${pol.toFixed(2)}`];
  const fr = follow && busSlots.slice(0, busMesh.count).find((b) => b.r.id === follow); if (fr) parts.push(`f=${fr.r.veh}`);
  if (typeof todKey !== 'undefined' && todKey !== 'now') parts.push(`t=${todKey}`);
  if (typeof LANG !== 'undefined') parts.push(`l=${LANG}`);
  const h = '#' + parts.join('&'); if (h !== lastHash) { lastHash = h; history.replaceState(null, '', h); }
}
const HASH = Object.fromEntries(location.hash.slice(1).split('&').filter(Boolean).map((kv) => kv.split('=')));
// ---- touch gestures, as on a phone map. One finger pans. Two fingers: pinch zooms about the point between them, a
// twist turns the map about that point, moving both together pans, and sliding both up or down tilts. The ground
// under the fingers stays under the fingers. Double tap zooms in, a two-finger tap zooms out.
controls.touches.TWO = null; // two-finger gestures are handled here, not by the orbit controls
controls.zoomToCursor = true; // wheel and trackpad pinch zoom towards the pointer
{
  const el = renderer.domElement, pts = new Map(), gRay = new THREE.Raycaster(), gPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), nd = new THREE.Vector2(), P = new THREE.Vector3(), G1 = new THREE.Vector3(), off = new THREE.Vector3(), sph = new THREE.Spherical(), UP = new THREE.Vector3(0, 1, 0);
  const groundAt = (cx, cy, out) => { const rc = el.getBoundingClientRect(); nd.set(((cx - rc.left) / rc.width) * 2 - 1, -((cy - rc.top) / rc.height) * 2 + 1); camera.updateMatrixWorld(); gRay.setFromCamera(nd, camera); const hit = gRay.ray.intersectPlane(gPlane, out); return hit && hit.distanceTo(camera.position) < 20000 ? hit : null; };
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(b.x - a.x, b.y - a.y) || 1, ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, ay: a.y, by: b.y }; };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const zoomAbout = (pivot, k, ms) => { const d = camera.position.distanceTo(controls.target) / k; if (d < controls.minDistance || d > controls.maxDistance) return; // k > 1 zooms in
    const toP = pivot.clone().add(camera.position.clone().sub(pivot).divideScalar(k)), toT = pivot.clone().add(controls.target.clone().sub(pivot).divideScalar(k));
    if (ms) fly = { t0: performance.now(), fromT: controls.target.clone(), toT, fromP: camera.position.clone(), toP, dur: ms }; else { camera.position.copy(toP); controls.target.copy(toT); } };
  let g = null, lastTap = null, touchT = -1e9;
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || cockpitOn) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() });
    if (pts.size === 2 && !(fly && fly.follow)) { const t = two(); g = { ...t, mode: null, ay0: t.ay, by0: t.by, d0: t.d, ang0: t.ang, mx0: t.mx, my0: t.my, rot: false, t0: performance.now() }; fly = null; controls.dispatchEvent({ type: 'start' }); }
  });
  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY; if (!g || pts.size !== 2) return; const t = two();
    if (!g.mode) { // which gesture this is shows in its first centimetre
      const da = t.ay - g.ay0, db = t.by - g.by0, dd = Math.abs(t.d - g.d0), dang = Math.abs(wrap(t.ang - g.ang0));
      if (Math.abs(da) > 12 && Math.abs(db) > 12 && da * db > 0 && dd < 16 && dang < 0.12 && Math.abs(t.mx - g.mx0) < 18) g.mode = 'tilt';
      else if (dd > 10 || dang > 0.13 || Math.hypot(t.mx - g.mx0, t.my - g.my0) > 16) g.mode = 'pinch';
      if (!g.mode) return; Object.assign(g, { d: t.d, ang: t.ang, mx: t.mx, my: t.my }); return;
    }
    if (g.mode === 'tilt') { off.copy(camera.position).sub(controls.target); sph.setFromVector3(off); sph.phi = Math.max(0.03, Math.min(controls.maxPolarAngle, sph.phi - (t.my - g.my) * 0.006)); camera.position.copy(controls.target).add(off.setFromSpherical(sph)); }
    else {
      const pivot = follow ? P.copy(controls.target) : groundAt(g.mx, g.my, P) || P.copy(controls.target);
      const k = t.d / g.d, dist = camera.position.distanceTo(controls.target) / k;
      if (dist >= controls.minDistance && dist <= controls.maxDistance) { camera.position.sub(pivot).divideScalar(k).add(pivot); if (!follow) controls.target.sub(pivot).divideScalar(k).add(pivot); }
      if (!g.rot && Math.abs(wrap(t.ang - g.ang0)) > 0.17) { g.rot = true; g.ang = t.ang; } // a pinch is never quite straight: turning starts only past ten degrees
      if (g.rot) { const a = wrap(t.ang - g.ang); camera.position.sub(pivot).applyAxisAngle(UP, a).add(pivot); if (!follow) controls.target.sub(pivot).applyAxisAngle(UP, a).add(pivot); }
      camera.lookAt(controls.target); // the turn changed where the camera faces: aim it before measuring where the fingers now point
      if (!follow && groundAt(t.mx, t.my, G1)) { G1.sub(pivot).negate(); G1.y = 0; camera.position.add(G1); controls.target.add(G1); } // the point between the fingers moves with them
    }
    camera.lookAt(controls.target); Object.assign(g, { d: t.d, ang: t.ang, mx: t.mx, my: t.my });
  });
  const lift = (e) => {
    const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); const now = performance.now(); touchT = now;
    if (g) { if (!g.mode && now - g.t0 < 280 && !follow) zoomAbout(groundAt(g.mx0, g.my0, P) || controls.target, 0.5, 260); // two-finger tap
      if (pts.size < 2) { g = null; controls.dispatchEvent({ type: 'end' }); } lastTap = null; return; }
    if (e.type === 'pointerup' && pts.size === 0 && now - p.t < 260 && Math.hypot(p.x - p.x0, p.y - p.y0) < 8) { // a tap; a second one right after it at the same spot zooms in
      if (lastTap && now - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 32 && !follow && !cockpitOn) { const hit = groundAt(p.x, p.y, P); if (hit) zoomAbout(hit, 2, 260); lastTap = null; } else lastTap = { x: p.x, y: p.y, t: now }; }
  };
  el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift);
  el.addEventListener('dblclick', (e) => { if (follow || cockpitOn || performance.now() - touchT < 700) return; /* a double tap is handled above */ const hit = groundAt(e.clientX, e.clientY, P); if (hit) zoomAbout(hit, 2, 260); });
}
let pendingFollowVeh = HASH.f || null;
// while following, a rotate or zoom by the viewer becomes the new camera offset around the bus
// Following does not pin the view. Rotating or zooming re-frames the vehicle; dragging the map away lets go of it: the
// vehicle stays selected and its panel stays open, the camera is the user's, and the panel's target button flies back.
let followFree = false, dragRef = null;
const setFollowFree = (v) => { followFree = v; document.body.classList.toggle('follow-free', v); };
const followSlot = () => busSlots.slice(0, busMesh.count).find((b) => b.r.id === follow);
function recentreFollow() {
  const sl = followSlot(); if (!sl) return; const s = sl.s; setFollowFree(false); orbiting = false; followPrev = null; followSide = null; followYaw = s.yaw; followStartT = performance.now();
  const toT = busLocal(s.x, s.y, s.yaw, followAim.f, 0, followAim.up), far = controls.target.distanceTo(toT);
  fly = { t0: performance.now(), fromT: controls.target.clone(), toT, fromP: camera.position.clone(), toP: busLocal(s.x, s.y, s.yaw, followCam.f, followCam.r, followCam.up), follow: true, dur: Math.max(900, Math.min(2600, 700 + far * 0.9)), arc: Math.min(380, far * 0.28) };
}
controls.addEventListener('start', () => { if (follow && !(fly && fly.follow)) { orbiting = true; const sl = followSlot(); dragRef = sl && !cockpitOn ? [controls.target.x - sl.s.x, controls.target.z + sl.s.y, camera.position.clone().sub(controls.target)] : null; } });
controls.addEventListener('end', () => {
  if (!follow || !orbiting) return; orbiting = false;
  if (followFree) return;
  if (dragRef && !(fly && fly.follow)) { const sl = followSlot(); if (sl) { // a pan moves the point looked at and leaves the camera's offset from it alone; rotating and zooming do the opposite
    const moved = Math.hypot(controls.target.x - sl.s.x - dragRef[0], controls.target.z + sl.s.y - dragRef[1]), reframed = camera.position.clone().sub(controls.target).distanceTo(dragRef[2]);
    if (moved > Math.max(2, dragRef[2].length() * 0.03) && reframed < dragRef[2].length() * 0.02 + 0.2) { setFollowFree(true); return; } } }
  if ((fly && fly.follow) || performance.now() - followStartT < 400) return; // the click that started the follow, or input during the fly-in, never sets the framing
  const sl = busSlots.slice(0, busMesh.count).find((b) => b.r.id === follow); if (!sl) return;
  const yaw = followYaw ?? sl.s.yaw, dx = Math.cos(yaw), dy = Math.sin(yaw);
  const ox = camera.position.x - sl.s.x, oy = -camera.position.z - sl.s.y;
  followCam = { f: ox * dx + oy * dy, r: ox * dy - oy * dx, up: Math.max(1.5, camera.position.y - followLevel(sl.s.x, sl.s.y, sl.s.yaw)) }; followSide = followCam.r;
});
function followTick() {
  if (pendingFollowVeh && frame % 30 === 0) { const sl = busSlots.slice(0, busMesh.count).find((b) => String(b.r.veh) === pendingFollowVeh); if (sl) { pendingFollowVeh = null; startFollow(sl.r, sl.s); } }
  if (!follow) return;
  let sl = null; for (let i = 0; i < busMesh.count; i++) if (busSlots[i].r.id === follow) { sl = busSlots[i]; break; }
  if (!sl) { if (++followLost > 600) { stopFollow(); show(''); } return; }
  followLost = 0;
  const drv = followView === 'driver' && !sl.s.under; applyCockpit(drv); // in the tunnel the view steps outside
  if (drv) { followYaw = sl.s.yaw; driverTick(sl); return; }
  const { x, y, yaw } = sl.s;
  let d = yaw - followYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); followYaw += d * (1 - Math.exp(-frameDt * 3)); // turn with the bus, smoothly
  // the camera never sits inside a building or a tree crown: on a narrow street it swings over the road ahead of the bus (or to the other side)
  let side = followCam.r;
  if (followCam.up < 40) for (const k of [1, 0.6, 0.25, 0, -0.5, -1]) { const q = busLocal(x, y, followYaw, followCam.f, followCam.r * k, followCam.up), h = busLocal(x, y, followYaw, (followCam.f + followAim.f) / 2, followCam.r * k * 0.5, 2); side = followCam.r * k; if (!underBuilding(q.x, -q.z) && !underBuilding(h.x, -h.z) && treeNear(q.x, -q.z, 5) >= 4.5 && treeNear(h.x, -h.z, 4) >= 3) break; }
  followSide = followSide == null ? side : followSide + (side - followSide) * (1 - Math.exp(-frameDt * 3.5));
  const wantP = busLocal(x, y, followYaw, followCam.f, followSide, followCam.up), wantT = busLocal(x, y, followYaw, followAim.f, 0, followAim.up);
  if (fly && fly.follow) { fly.toP.copy(wantP); fly.toT.copy(wantT); }
  else if (followFree) followPrev = null; // the user moved the map away: the view stays where they put it
  else if (orbiting) { const pos = new THREE.Vector3(x, followLevel(x, y, yaw), -y); if (followPrev) { const dv = pos.clone().sub(followPrev); camera.position.add(dv); controls.target.add(dv); } followPrev = pos; }
  else { camera.position.copy(wantP); controls.target.copy(wantT); followPrev = new THREE.Vector3(x, followLevel(x, y, yaw), -y); } // fixed distance; only the turn is smoothed
  if (frame % 20 === 0 && !$('info').hidden && !panelFn) { $('info').innerHTML = busInfo(sl.r, sl.s); }
}


// ------------------------------------------------------------------ names in the current language
function stName(i) { return i ? (isEn() && M.streetsEn[i - 1]) || M.streets[i - 1] : ''; }
function addrTxt(a) { if (!a || !isEn()) return a || ''; return a.split(', ').map((part) => { const m = part.match(/^(.*\S)\s+(\d+\S*)$/); if (m) { const en = M.streetEnByHe[m[1]]; return en ? `${en} ${m[2]}` : part; } return part; }).join(', '); }
function opTxt(r) { return isEn() ? (r.opEn || OP_EN[r.op] || r.op) : r.op; }
function destTxt(r) { return isEn() ? (r.toEn || r.to) : r.to; }
function trStopName(i) { const st = TR.stops[i]; return (isEn() && st[4]) || st[3]; }
function agencyName(a) { const ag = TR.agencies[a] || {}; return isEn() ? (ag.en || OP_EN[ag.he] || ag.he || '') : (ag.he || ''); }
const TR_BY_CODE = new Map(TR.stops.map((st, i) => [Number(st[2]), i]));
const ROUTE_SD = new Map();
function sdOf(rt, ti) { let m = ROUTE_SD.get(rt); if (!m) { m = new Map(); rt.st.forEach((x, j) => { if (!m.has(x)) m.set(x, rt.sd[j]); }); ROUTE_SD.set(rt, m); } return m.get(ti); }
const railStop = (i) => { const q = TR.stops[i][5]; return !!q.length && q.every((id) => ROUTES[id] && ROUTES[id].t === 2); }; // a railway station
const etaTxt = (sec) => (sec < 45 ? t('nowS') : t('mins', { m: Math.max(1, Math.round(sec / 60)) }));
function notify(msg, ms = 2200) {
  let el = $('notice'); if (!el) { el = document.createElement('div'); el.id = 'notice'; el.className = 'card'; el.style.cssText = 'left:50%;bottom:calc(64px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);padding:8px 14px;font-size:13px;z-index:6'; document.body.append(el); }
  el.textContent = msg; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => (el.hidden = true), ms);
}

// ------------------------------------------------------------------ highlights: selected building outline, pulsing ring at a point
let hl = null;
function clearHighlight() { if (hl) { scene.remove(hl); hl.geometry.dispose(); hl = null; } }
function highlightBuilding(b) {
  clearHighlight(); const pos = [], P = b.pts, h = Math.max(2.2, b.h) + 0.3;
  for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; pos.push(a[0], h, -a[1], c[0], h, -c[1], a[0], 0.3, -a[1], c[0], 0.3, -c[1], a[0], 0.3, -a[1], a[0], h, -a[1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hl = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true })); hl.renderOrder = 30; scene.add(hl);
}
function ringAt(x, y) {
  clearHighlight(); const g = new THREE.RingGeometry(5, 7.5, 40); g.rotateX(-Math.PI / 2);
  hl = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true, opacity: 0.9, side: THREE.DoubleSide })); hl.position.set(x, 0.4, -y); hl.renderOrder = 30; hl.userData.pulse = true; scene.add(hl);
}

// ------------------------------------------------------------------ panels: building, stop arrivals, line view
function showBuilding(b) {
  highlightBuilding(b);
  openPanel(() => {
    const name = b.name ? M.names[b.name - 1] : '', addrHe = ADDR[b.i] ? M.addresses[ADDR[b.i] - 1] : '', addr = addrTxt(addrHe);
    const streetHe = addrHe ? addrHe.split(',')[0].replace(/\s+\d+\S*$/, '') : nearestStreet(b.cx, b.cy), street = isEn() ? (M.streetEnByHe[streetHe] || streetHe) : streetHe;
    const src = b.flags & 32 ? t('srcManual') : b.flags & 8 ? (b.flags & 16 ? t('srcOsmEst') : t('srcOsm')) : (b.flags & 16 ? t('srcEst') : t('srcSurvey'));
    const title = name && name !== '<Null>' ? name : (b.lm && b.lm !== 'Port hangar' ? b.lm : '') || addr || (street ? t('buildingOn', { s: street }) : t('styles')[b.style]);
    return `<div class="t" dir="auto">${esc(title)}</div>${addr && title !== addr ? row(t('address'), esc(addr)) : ''}${street ? row(t('street'), esc(street)) : ''}${row(t('type'), KIND_LABEL[b.kind] && b.look ? KIND_LABEL[b.kind][LANG === 'he' ? 1 : 0] : b.flags & 2 ? t('publicB') : t('styles')[b.style])}${row(t('year'), b.year || '–')}${row(t('floors'), b.fullF || b.floors)}${row(t('height'), `${(b.fullH || b.h).toFixed(1)} ${t('m')}`)}${row(t('hsrc'), src, b.flags & 16 ? 'est' : '')}${b.flags & 1 ? row(t('ground'), t('pilotis')) : ''}`;
  });
}
function showStop(ti, flyThere = true) {
  const st = TR.stops[ti]; if (flyThere) flyTo(st[0], st[1], 280); ringAt(st[0], st[1]);
  openPanel(() => {
    const lines = [...new Set(st[5].map((rid) => ROUTES[rid] && ROUTES[rid].s).filter(Boolean))].sort((a, b) => (parseInt(a) || 0) - (parseInt(b) || 0));
    const arr = [];
    if (liveOk) for (let i = 0; i < busMesh.count; i++) { const sl = busSlots[i], rt = sl.r.rt; if (!rt || sl.s.sAlong == null) continue; const sd = sdOf(rt, ti); if (sd == null) continue; const d = sd - sl.s.sAlong; if (d < 10 || d > (sl.r.train ? 25000 : 9000)) continue; arr.push({ sl, eta: d / (Math.max(sl.s.kmh, sl.r.train ? 45 : 12) / 3.6) }); }
    arr.sort((a, b) => a.eta - b.eta);
    const rows = arr.slice(0, 8).map(({ sl, eta }) => `<div class="lrow"><span class="ln" style="background:${sl.r.rail ? '#d7192d' : opColor(sl.r.op)}">${esc(sl.r.line)}</span><span class="ds" dir="auto">${esc(destTxt(sl.r))}</span><span class="eta">${etaTxt(eta)}</span><button data-follow="${sl.r.id}">${t('follow')}</button></div>`).join('');
    return `<div class="t" dir="auto">${esc(trStopName(ti))}</div>${row(t('stopCode'), st[2])}${railStop(ti) ? row(t('type'), t('stTrain')) : row(t('linesHere'), lines.join(', ') || '–')}<div class="mini" style="margin-top:4px">${t('arriving')}</div>${rows || `<div class="mini">${liveOk ? t(railStop(ti) ? 'noTrains' : 'noneNow') : t('offline2')}</div>`}`;
  }, 3000);
}
const LINE_GROUPS = new Map();
for (const [rid, rt] of Object.entries(ROUTES)) { if (rt.t !== 3 && rt.t !== 0) continue; const k = `${rt.a}|${rt.s}`; let g = LINE_GROUPS.get(k); if (!g) LINE_GROUPS.set(k, (g = { k, s: rt.s, a: rt.a, refs: [] })); g.refs.push(rid); }
let lineMesh = null;
function clearLine() { if (lineMesh) { scene.remove(lineMesh); lineMesh.geometry.dispose(); lineMesh = null; } lineFilter = null; }
function showLine(k) {
  const g = LINE_GROUPS.get(k); if (!g) return;
  clearHighlight(); clearLine(); lineFilter = new Set(g.refs.map(String));
  const S = new Strip(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const rid of g.refs) { const rt = ROUTES[rid]; if (rt.sh >= 0) { const sh = rt.t === 0 ? SHAPES[rt.sh] : snapShape(SHAPES[rt.sh]); ribbon(S, sh.pts, 9); for (const [x, y] of sh.pts) { if (Math.abs(x) > M.half[0] || Math.abs(y) > M.half[1]) continue; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } } for (const ti of rt.st) disc(S, [TR.stops[ti][0], TR.stops[ti][1]], 9, -1, 12); }
  const ag = TR.agencies[g.a] || {}, color = ROUTES[g.refs[0]].t === 0 ? '#d7192d' : opColor(ag.he);
  if (S.n) {
    S.seal();
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3)); const nrm = new Float32Array(S.n * 3); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1; geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setIndex(S.n > 65535 ? new THREE.BufferAttribute(S.idx, 1) : new THREE.Uint16BufferAttribute(S.idx, 1));
    lineMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); flatLayer(lineMesh, 0.3); scene.add(lineMesh);
  }
  if (Number.isFinite(x0)) flyTo((x0 + x1) / 2, (y0 + y1) / 2, Math.max(700, Math.min(5200, Math.max(x1 - x0, y1 - y0) * 1.05)));
  openPanel(() => {
    const live = []; for (let i = 0; i < busMesh.count; i++) { const sl = busSlots[i]; if (lineFilter && lineFilter.has(String(sl.r.lineRef))) live.push(sl); }
    const byRef = new Map(); for (const sl of live) { if (sl.s.sAlong == null) continue; let a = byRef.get(sl.r.lineRef); if (!a) byRef.set(sl.r.lineRef, (a = [])); a.push(sl); }
    const bunched = new Set(); for (const a of byRef.values()) { a.sort((p, q) => p.s.sAlong - q.s.sAlong); for (let i = 1; i < a.length; i++) if (a[i].s.sAlong - a[i - 1].s.sAlong < 250) { bunched.add(a[i].r.id); bunched.add(a[i - 1].r.id); } }
    const rows = live.slice(0, 16).map((sl) => `<div class="lrow"><span class="ln" style="background:${color}">${esc(sl.r.line)}</span><span class="ds" dir="auto">${esc(t('dirTo', { d: destTxt(sl.r) }))}${bunched.has(sl.r.id) ? ` · <b style="color:var(--warn)">${t('bunched')}</b>` : ''}</span><span class="eta">${sl.s.kmh} ${t('kmh')}</span><button data-follow="${sl.r.id}">${t('follow')}</button></div>`).join('');
    const dirs = g.refs.map((rid) => ROUTES[rid]).map((rt) => `<div class="mini" dir="auto">${esc(t('dirTo', { d: isEn() ? (rt.de || rt.d) : rt.d }))} · ${t('stopsCount', { n: rt.st.length })}</div>`).join('');
    return `<div class="t" dir="auto"><span class="ln" style="background:${color};color:#fff;border-radius:5px;padding:0 6px;margin-inline-end:6px">${esc(g.s)}</span>${esc(agencyName(g.a))}</div>${dirs}<div class="mini" style="margin-top:6px">${t('liveOnLine')}</div>${rows || `<div class="mini">${t('noneOnLine')}</div>`}<div class="mini" style="margin-top:4px">${t('routeNote')}</div><div class="seg" style="margin-top:4px"><button data-act="close">${t('close')}</button></div>`;
  }, 2500);
}
$('info').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.act === 'view') { setFollowView('driver'); return; }
  if (b.dataset.act === 'unfollow' || b.dataset.act === 'close') { stopFollow(); show(''); }
  if (b.dataset.follow) { const sl = busSlots.slice(0, busMesh.count).find((x) => String(x.r.id) === b.dataset.follow); if (sl) startFollow(sl.r, sl.s); }
  if (b.dataset.line) { stopFollow(); showLine(b.dataset.line); }
  if (b.dataset.stop) showStop(Number(b.dataset.stop));
});

// ------------------------------------------------------------------ search: lines, stops, addresses, streets, places (Hebrew and English)
const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
function norm(x) { return String(x || '').toLowerCase().normalize('NFKD').replace(/[֑-ׇ̀-ͯ]/g, '').replace(/[ךםןףץ]/g, (c) => FINALS[c]).replace(/["'`׳״’‘.\-–,()/\\]/g, ' ').replace(/(^| )שד( |$)/g, '$1שדרות$2').replace(/\s+/g, ' ').trim(); }

let IDX = null;
function buildIndex() {
  const E = [];
  for (const g of LINE_GROUPS.values()) { const ag = TR.agencies[g.a] || {}, rt = ROUTES[g.refs[0]], agEn = ag.en || OP_EN[ag.he] || ag.he || ''; E.push({ k: 'line', g: g.k, he: `קו ${g.s} · ${ag.he || ''}`, en: `Line ${g.s} · ${agEn}`, sh: `${rt.o} ↔ ${rt.d}`, se: `${rt.o} ↔ ${rt.de || rt.d}`, keys: [norm(g.s), norm(`קו ${g.s}`), norm(`line ${g.s}`), norm(`${ag.he} ${g.s}`), norm(`${agEn} ${g.s}`)], ic: g.s, col: rt.t === 0 ? '#d7192d' : opColor(ag.he) }); }
  TR.stops.forEach((st, i) => E.push({ k: 'stop', ti: i, he: st[3], en: st[4] || st[3], sh: `תחנה ${st[2]}`, se: `Stop ${st[2]}`, keys: [norm(st[3]), norm(st[4]), String(st[2])], ic: 'ת' }));
  for (const [x, y, si, hn] of M.addrPts) { const st = M.addrStreets[si], he = `${st} ${hn}`, enSt = M.streetEnByHe[st], en = enSt ? `${enSt} ${hn}` : he; E.push({ k: 'addr', p: [x, y], he, en, keys: [norm(he), norm(en)], ic: '#' }); }
  const sp = new Map(); for (const r of R.list) { if (!r.name || !r.pts) continue; let len = 0; for (let i = 1; i < r.pts.length; i++) len += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]); const cur = sp.get(r.name); if (!cur || cur.len < len) sp.set(r.name, { len, p: r.pts[Math.floor(r.pts.length / 2)] }); }
  for (const [ni, v] of sp) { if (Math.abs(v.p[0]) > M.half[0] || Math.abs(v.p[1]) > M.half[1]) continue; const he = M.streets[ni - 1], en = M.streetsEn[ni - 1] || he; E.push({ k: 'street', p: v.p, he, en, keys: [norm(he), norm(en)], ic: '═' }); }
  for (const b of B.list) if (b.name) { const nm = M.names[b.name - 1]; if (nm && nm !== '<Null>') E.push({ k: 'place', b, he: nm, en: nm, keys: [norm(nm)], ic: '★' }); }
  for (const h of M.hoods) E.push({ k: 'place', p: [h[0], h[1]], hood: true, he: h[2], en: h[3] || h[2], keys: [norm(h[2]), norm(h[3])], ic: '◎' });
  for (const pt of POINTS) if (pt.name && /cafe|restaurant|bar|fast_food|rail_station|pt_station|bicycle_rental/.test(pt.k)) { const nm = M.poiNames[pt.name - 1]; if (nm) E.push({ k: 'place', p: [pt.x, pt.y], he: nm, en: nm, keys: [norm(nm)], ic: '•' }); }
  for (const sg of M.signs || []) { const b = B.list[sg.b]; if (b) E.push({ k: 'place', b, he: `${sg.text} · ${M.names[b.name - 1] || ''}`, en: `${sg.text} · Landmark TLV Tower A`, keys: [norm(sg.text), norm('אופטיבס')], ic: '★' }); }
  IDX = E;
}
function searchIdx(q) {
  const n = norm(q); if (!n) return [];
  if (!IDX) buildIndex();
  const toks = n.split(' '), digits = /^\d+[א-ת]?$/.test(n), out = [], trains = [];
  for (let i = 0; i < busMesh.count; i++) { const r = busSlots[i].r; if (r.train) trains.push({ k: 'line', train: r.id, he: `רכבת ${r.line}`, en: `Train ${r.line}`, sh: r.to ? `${r.from} ← ${r.to}`.trim() : `מתחנת ${r.from}`, se: r.to ? `${r.fromEn} → ${r.toEn}` : `From ${r.fromEn}`, keys: [norm(r.line), norm(`רכבת ${r.line}`), norm(`train ${r.line}`), norm(`רכבת ${r.to}`), norm(`train ${r.toEn}`), norm('רכבת ישראל'), norm('Israel Railways')], ic: '🚆', col: opColor(r.op) }); }
  for (const e of [...trains, ...IDX]) {
    let best = 0;
    for (const k of e.keys) { if (!k) continue; let sc = 0; if (k === n) sc = 100; else if (k.startsWith(n)) sc = 80 - Math.min(20, (k.length - n.length) * 0.5); else if (toks.every((tk) => k.split(' ').some((w) => w.startsWith(tk)))) sc = 60; else if (n.length > 2 && k.includes(n)) sc = 35; if (sc > best) best = sc; }
    if (!best) continue;
    if (e.k === 'line') best += digits ? 25 : 4; if (e.k === 'stop' && digits && n.length >= 4) best += 22; if (e.hood) best += 8; if (e.k === 'street') best += 4;
    out.push([best, e]);
  }
  out.sort((a, b) => b[0] - a[0]);
  const lim = { line: 5, stop: 4, addr: 5, street: 3, place: 4 }, cnt = {}, res = [];
  for (const [, e] of out) { cnt[e.k] = (cnt[e.k] || 0) + 1; if (cnt[e.k] > lim[e.k]) continue; res.push(e); if (res.length >= 14) break; }
  const order = ['line', 'stop', 'addr', 'street', 'place']; return res.sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k));
}
let RES = [], resSel = -1;
const GROUP = { line: 'gLines', stop: 'gStops', addr: 'gAddr', street: 'gStreets', place: 'gPlaces' };
function renderResults() {
  const q = $('q').value, box = $('results'); RES = q.trim() ? searchIdx(q) : []; resSel = RES.length ? 0 : -1;
  if (!q.trim()) {
    const chips = M.places.map((pl, i) => `<button data-place="${i}">${esc(isEn() ? pl.n : (PLACE_HE[pl.n] || pl.n))}</button>`).join('') + ((M.signs || []).length ? `<button data-sign="0">Optibus</button>` : '');
    box.innerHTML = `<div class="res-h">${t('quick')}</div><div class="chips">${chips}</div>`; box.hidden = document.activeElement !== $('q'); return;
  }
  let html = '', last = '';
  RES.forEach((e, i) => {
    if (e.k !== last) { html += `<div class="res-h">${t(GROUP[e.k])}</div>`; last = e.k; }
    const label = isEn() ? e.en : e.he, sub = e.k === 'line' || e.k === 'stop' ? (isEn() ? e.se : e.sh) : '';
    html += `<div class="res" role="option" data-i="${i}" aria-selected="${i === resSel}"><span class="ic" style="${e.col ? `background:${e.col}` : ''}">${esc(e.ic)}</span><span class="tx"><b dir="auto">${esc(label)}</b>${sub ? `<span dir="auto">${esc(sub)}</span>` : ''}</span></div>`;
  });
  box.innerHTML = html || `<div class="res-h">${t('noRes')}</div>`; box.hidden = false;
}
function pickResult(e) {
  $('results').hidden = true; $('q').blur(); stopFollow();
  if (e.train) { const sl = busSlots.slice(0, busMesh.count).find((q) => q.r.id === e.train); if (sl) startFollow(sl.r, sl.s); }
  else if (e.k === 'line') showLine(e.g);
  else if (e.k === 'stop') showStop(e.ti);
  else if (e.b) { flyTo(e.b.cx, e.b.cy, Math.max(320, e.b.h * 3.2)); showBuilding(e.b); }
  else if (e.k === 'addr') { const b = buildingAt(e.p[0], e.p[1]); flyTo(e.p[0], e.p[1], b ? Math.max(320, b.h * 3.2) : 320); if (b) showBuilding(b); else { show(''); ringAt(e.p[0], e.p[1]); } }
  else if (e.p) { show(''); flyTo(e.p[0], e.p[1], e.hood ? 1500 : 520); ringAt(e.p[0], e.p[1]); }
}
let searchT = 0;
$('q').addEventListener('input', () => { clearTimeout(searchT); searchT = setTimeout(renderResults, 70); });
$('q').addEventListener('focus', renderResults);
$('q').addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== $('q')) $('results').hidden = true; }, 180));
$('q').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!RES.length) return; resSel = (resSel + (e.key === 'ArrowDown' ? 1 : -1) + RES.length) % RES.length; $('results').querySelectorAll('.res').forEach((el) => el.setAttribute('aria-selected', String(Number(el.dataset.i) === resSel))); }
  else if (e.key === 'Enter') { if (RES[resSel]) pickResult(RES[resSel]); }
  else if (e.key === 'Escape') { $('q').value = ''; $('results').hidden = true; $('q').blur(); }
});
$('results').addEventListener('mousedown', (e) => {
  e.preventDefault(); const r = e.target.closest('.res'); if (r) return pickResult(RES[Number(r.dataset.i)]);
  const pb = e.target.closest('button[data-place]'); if (pb) { const pl = M.places[Number(pb.dataset.place)]; $('results').hidden = true; $('q').blur(); stopFollow(); show(''); flyTo(pl.p[0], pl.p[1], 700); return; }
  const sb = e.target.closest('button[data-sign]'); if (sb) { const b = B.list[M.signs[0].b]; $('results').hidden = true; $('q').blur(); stopFollow(); flyTo(b.cx, b.cy, 900); showBuilding(b); }
});

// ------------------------------------------------------------------ neighbourhood names (HTML labels, shown when zoomed out)
const hoodOrder = M.hoods.map((h, i) => i).sort((a, b) => (M.hoods[a][4] === 'suburb' ? 0 : 1) - (M.hoods[b][4] === 'suburb' ? 0 : 1));
const hoodEls = M.hoods.map(() => { const d = document.createElement('div'); d.className = 'hood'; d.style.display = 'none'; $('hoods').append(d); return d; });
function renderHoodText() { M.hoods.forEach((h, i) => (hoodEls[i].textContent = (isEn() && h[3]) || h[2])); }
function updateHoods() {
  const camD = camera.position.distanceTo(controls.target), vis = $('t-hoods').checked && camD > 1100 && camD < 16000 && !follow, W = innerWidth, H = innerHeight, occ = [];
  for (const i of hoodOrder) {
    const h = M.hoods[i], el = hoodEls[i];
    if (!vis) { el.style.display = 'none'; continue; }
    v3.set(h[0], 25, -h[1]).project(camera);
    if (v3.z > 1 || Math.abs(v3.x) > 0.98 || Math.abs(v3.y) > 0.98) { el.style.display = 'none'; continue; }
    const x = (v3.x + 1) / 2 * W, y = (1 - v3.y) / 2 * H;
    if (occ.some(([ox, oy]) => Math.abs(ox - x) < 120 && Math.abs(oy - y) < 26)) { el.style.display = 'none'; continue; }
    occ.push([x, y]); el.style.display = ''; el.style.left = `${x}px`; el.style.top = `${y}px`; el.style.opacity = String(Math.min(1, (camD - 1100) / 700));
  }
}

// ------------------------------------------------------------------ bus speed by street: average of measured bus movement since the page opened
let speedMesh = null, speedAt = 0;
function buildSpeed() {
  if (speedMesh) { world.remove(speedMesh); speedMesh.geometry.dispose(); speedMesh = null; }
  if (!$('t-speed').checked) return;
  const pos = [], col = [], idx = []; let n = 0, cnt = 0; const C4 = SPEED_COLORS.map((c) => new THREE.Color(c));
  for (let e = 0; e < GE; e++) {
    if (edgeSpeedW[e] < 40) continue;
    const v = edgeSpeedSum[e] / edgeSpeedW[e], c = C4[v < 10 ? 0 : v < 20 ? 1 : v < 30 ? 2 : 3];
    const ax = gx[ea[e]], ay = gy[ea[e]], bx = gx[eb[e]], by = gy[eb[e]], L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L * 2.6, ny = (bx - ax) / L * 2.6;
    pos.push(ax + nx, 0, -(ay + ny), ax - nx, 0, -(ay - ny), bx - nx, 0, -(by - ny), bx + nx, 0, -(by + ny)); for (let k = 0; k < 4; k++) col.push(c.r, c.g, c.b);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; cnt++;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  speedMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); flatLayer(speedMesh, 0.25); world.add(speedMesh);
  const note = $('speed-note'); if (note) note.textContent = t('speedNote', { n: nf(cnt) }); speedDirty = false; speedAt = performance.now();
}
$('t-speed').addEventListener('change', (e) => { $('speed-legend').hidden = !e.target.checked; buildSpeed(); });

// ------------------------------------------------------------------ live weather (Open-Meteo): conditions in the panel, rain and cloud in the scene
let WX = null, raining = false;
// Rain: streaks that belong to the air, not to the screen. Every drop has a fixed place in the world and falls with the
// wind; the shader only wraps it into a box around the camera, so moving or turning the view never drags the rain along.
// Two boxes: fine streaks close by and longer, fainter ones further off.
const rainU = { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(1.5, 0.5) }, uDim: { value: 1 } };
function rainLayer(n, box, streak, alpha) {
  const pos = new Float32Array(n * 6), end = new Float32Array(n * 2), rnd = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(), k = Math.random(); pos.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1; rnd[i * 2] = rnd[i * 2 + 1] = k; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1)); g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { ...rainU, uBox: { value: new THREE.Vector3(...box) }, uStreak: { value: streak }, uAlpha: { value: alpha } }, transparent: true, depthWrite: false,
    vertexShader: `attribute float aEnd, aRnd; uniform float uT, uStreak; uniform vec3 uCam, uBox; uniform vec2 uWind; varying float vA;
      void main() { vec3 vel = vec3(uWind.x, -(8.0 + 3.0 * aRnd), uWind.y);
        vec3 w = uCam + mod(position * uBox + vel * uT - uCam, uBox) - 0.5 * uBox; // the drop's own place in the world, wrapped around the viewer
        vec3 e = abs(w - uCam) / (0.5 * uBox); float edge = 1.0 - smoothstep(0.7, 1.0, max(e.x, max(e.y, e.z))); // no pop where it wraps
        w -= vel * uStreak * aEnd; if (w.y < 0.0) w.y = 0.0; // the streak a falling drop leaves; nothing below the ground
        vA = edge * (0.55 + 0.45 * aRnd) * (1.0 - 0.6 * aEnd);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `uniform float uAlpha, uDim; varying float vA; void main() { gl_FragColor = vec4(vec3(0.78, 0.84, 0.9) * uDim, vA * uAlpha); }` });
  const o = new THREE.LineSegments(g, m); o.frustumCulled = false; o.renderOrder = 9; return o;
}
const rain = new THREE.Group(); rain.visible = false; scene.add(rain);
rain.add(rainLayer(LOWQ ? 2500 : 6000, [44, 34, 44], 0.045, 0.5), rainLayer(LOWQ ? 2500 : 7000, [300, 180, 300], 0.14, 0.3));
function wxText(code) { const m = t('wx'); let best = 0; for (const k of Object.keys(m).map(Number).sort((a, b) => a - b)) if (code >= k) best = k; return m[best]; }
function renderWeather() { const el = $('weather'); el.textContent = WX ? `${Math.round(WX.temperature_2m)}° · ${wxText(WX.weather_code)} · ${t('wind', { v: Math.round(WX.wind_speed_10m) })}` : ''; }
function applyWeather() { const on = $('t-weather').checked && WX; cloudF = on ? Math.max(0, (WX.cloud_cover - 40) / 60) : 0; raining = !!(on && (WX.precipitation > 0 || [51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(WX.weather_code))); rain.visible = raining;
  if (WX) { const sp = Math.min(6, (WX.wind_speed_10m || 0) / 3.6 * 0.6), dir = ((WX.wind_direction_10m ?? 250) + 180) * Math.PI / 180; rainU.uWind.value.set(Math.sin(dir) * sp, -Math.cos(dir) * sp); } // the wind blows from its bearing; map north is -z
  setTod(todKey); }
async function loadWeather() { try { const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=32.08&longitude=34.78&current=temperature_2m,precipitation,cloud_cover,wind_speed_10m,wind_direction_10m,weather_code'); WX = (await r.json()).current || null; } catch { WX = null; } renderWeather(); applyWeather(); }
$('t-weather').addEventListener('change', applyWeather);
loadWeather(); setInterval(loadWeather, 10 * 60e3);

// ------------------------------------------------------------------ map buttons: north, my location, share, image, tour, help
$('b-north').addEventListener('click', () => { stopFollow(); flyTo(controls.target.x, -controls.target.z, camera.position.distanceTo(controls.target), { az: 0 }); });
$('b-locate').addEventListener('click', () => {
  if (!navigator.geolocation) return notify(t('geoFail'));
  navigator.geolocation.getCurrentPosition((pos) => {
    const x = (pos.coords.longitude - LON0) * KX, y = (pos.coords.latitude - LAT0) * KY;
    if (Math.abs(x) > M.half[0] || Math.abs(y) > M.half[1]) return notify(t('outside'));
    stopFollow(); flyTo(x, y, 380); const near = TR.stops.map((st, i) => [Math.hypot(st[0] - x, st[1] - y), i]).sort((a, b) => a[0] - b[0]).slice(0, 4);
    setTimeout(() => ringAt(x, y), 50);
    openPanel(() => `<div class="t">${t('youHere')}</div><div class="mini">${t('nearest')}</div>${near.map(([d, i]) => `<div class="lrow"><span class="ds" dir="auto">${esc(trStopName(i))}</span><span class="eta">${t('walk', { m: Math.max(1, Math.round(d / 80)) })}</span><button data-stop="${i}">›</button></div>`).join('')}`);
  }, () => notify(t('geoFail')), { enableHighAccuracy: true, timeout: 10000 });
});
$('b-share').addEventListener('click', () => { writeHash(); (navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(() => notify(t('copied'))).catch(() => notify(location.href, 5000)); });
$('b-shot').addEventListener('click', () => { drawScene(); renderer.domElement.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'tel-aviv-3d.png'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }); });
function renderHelp() { const touch = matchMedia('(pointer: coarse)').matches; $('help').innerHTML = `<h2>${t(touch ? 'touchTitle' : 'helpTitle')}</h2><dl>${t(touch ? 'touchKeys' : 'keys').map(([k, d]) => `<dt>${esc(k)}</dt><dd>${esc(d)}</dd>`).join('')}</dl>`; }
$('b-help').addEventListener('click', () => { $('help').hidden = !$('help').hidden; });
$('help').addEventListener('click', () => { $('help').hidden = true; });
renderer.domElement.addEventListener('pointerdown', () => { $('help').hidden = true; });
let tourOn = false, tourTimer = 0, tourI = 0;
function stopTour() { tourOn = false; clearTimeout(tourTimer); }
function tourStep() {
  if (!tourOn) return;
  if (tourI % 3 === 2) { const movers = busSlots.slice(0, busMesh.count).filter((b) => b.s.kmh > 15 && !b.r.rail); const pick = movers[Math.floor(Math.random() * movers.length)]; tourI++; if (pick) { startFollow(pick.r, pick.s); tourTimer = setTimeout(() => { if (!tourOn) return; stopFollow(); show(''); tourStep(); }, 14000); return; } }
  const pl = M.places[tourI++ % M.places.length]; stopFollow(); show(''); flyTo(pl.p[0], pl.p[1], 750, { az: Math.random() * Math.PI * 2 }); notify(isEn() ? pl.n : (PLACE_HE[pl.n] || pl.n), 5000); tourTimer = setTimeout(tourStep, 8000);
}
$('b-tour').addEventListener('click', (e) => { e.stopPropagation(); if (tourOn) return stopTour(); tourOn = true; tourI = 0; notify(t('tourOn'), 4000); tourStep(); });
['pointerdown', 'wheel', 'keydown'].forEach((ev) => addEventListener(ev, (e) => { if (tourOn && !(e.target && e.target.closest && e.target.closest('#b-tour'))) stopTour(); }, { capture: true }));
addEventListener('keydown', (e) => {
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); $('q').focus(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'p') $('b-photo').click(); else if (k === 'n') $('b-north').click(); else if (k === 'l') $('lang').click(); else if (k === '?' || k === 'h') $('b-help').click();
  else if (['1', '2', '3', '4'].includes(k)) setTod(['now', 'day', 'dusk', 'night'][Number(k) - 1]);
  else if (k === 'f') { let best = null, bd = Infinity; for (let i = 0; i < busMesh.count; i++) { const sl = busSlots[i], d = Math.hypot(sl.s.x - controls.target.x, sl.s.y + controls.target.z); if (d < bd) { bd = d; best = sl; } } if (best) startFollow(best.r, best.s); }
});

// ------------------------------------------------------------------ apply language everywhere
function applyLang() {
  document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'he' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  $('q').placeholder = matchMedia('(pointer: coarse)').matches ? t('searchPh').replace(/\s*\(\s*\/\s*\)\s*/, '') : t('searchPh'); /* no keyboard hint where there is no keyboard */ $('lang').textContent = isEn() ? 'עב' : 'EN'; document.title = t('title');
  for (const [id, k] of [['b-photo', 'photo'], ['b-north', 'north'], ['b-locate', 'locate'], ['b-share', 'share'], ['b-shot', 'shot'], ['b-tour', 'tour'], ['b-help', 'helpT']]) { $(id).title = t(k); $(id).setAttribute('aria-label', t(k)); }
  renderStats(); renderWeather(); renderHoodText(); renderHelp();
  if (liveOk || liveErr) setStatus(liveOk, liveErr); else $('bus-note').textContent = t(liveStage);
  if (panelFn) $('info').innerHTML = panelFn(); else if (follow) { const sl = busSlots.slice(0, busMesh.count).find((b) => b.r.id === follow); if (sl) $('info').innerHTML = busInfo(sl.r, sl.s); }
  if (!$('results').hidden) renderResults();
  try { localStorage.setItem('tlv3d-lang', LANG); } catch {}
}
$('lang').addEventListener('click', () => { LANG = isEn() ? 'he' : 'en'; applyLang(); });
applyLang();

// ------------------------------------------------------------------ per-frame UI work
function uiTick(dt, now) {
  if (frame % 6 === 0) updateHoods();
  if (!cockpitOn) { const nr = Math.min(1.5, Math.max(0.4, 0.4 + (camera.position.y - 4) * 0.1)); if (Math.abs(nr - camera.near) > 0.02) { camera.near = nr; camera.updateProjectionMatrix(); } } // at eye level a passer-by must not be cut open
  if (scene.fog) { const cd = camera.position.distanceTo(controls.target); scene.fog.near = Math.max(3000, cd * 1.1); scene.fog.far = Math.max(14000 - cloudF * 5000, cd * 3); }
  if ($('t-speed').checked && speedDirty && now - speedAt > 15000) buildSpeed();
  seaU.uT.value = (now / 1000) % 5000;
  if (rain.visible) { rainU.uT.value = (rainU.uT.value + Math.min(dt, 0.1)) % 3600; rainU.uCam.value.copy(camera.position); rainU.uDim.value = 1 - 0.55 * nightF; }
  if (hl && hl.userData.pulse) { const k = 1 + 0.25 * Math.sin(now / 220); hl.scale.set(k, 1, k); }
  if (panelFn && panelEvery && now - panelAt > panelEvery) { panelAt = now; $('info').innerHTML = panelFn(); }
  const o = camera.position.clone().sub(controls.target); $('b-north').firstElementChild.style.transform = `rotate(${Math.atan2(o.x, o.z)}rad)`;
  if (tourOn && !follow && !fly) { const az = Math.atan2(o.x, o.z) + dt * 0.05, r = Math.hypot(o.x, o.z); camera.position.x = controls.target.x + r * Math.sin(az); camera.position.z = controls.target.z + r * Math.cos(az); }
}

// ------------------------------------------------------------------ loop
let lastT = performance.now(), frame = 0;
const ease = (x) => 1 - Math.pow(1 - x, 3);

function photoPatch(mat) { // lay the tile flat onto the map (vertex) and apply the time-of-day tint (fragment)
  if (mat.userData.ph) return; mat.userData.ph = true;
  mat.depthTest = false; mat.depthWrite = false; // a painted ground, like the drawn layers: nothing can z-fight with it
  mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.SrcAlphaFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; // blended, yet still drawn in ground order (not in the transparent pass)
  if (mat.map) { mat.map.anisotropy = renderer.capabilities.getMaxAnisotropy(); mat.map.needsUpdate = true; }
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPhW = PH.uni.uPhW; sh.uniforms.uPhTint = PH.uni.uPhTint; sh.uniforms.uPhA = PH.uni.uPhA;
    sh.vertexShader = 'uniform vec3 uPhW[10];\n' + sh.vertexShader.replace('#include <project_vertex>', `
      vec4 phP = modelMatrix * vec4( transformed, 1.0 );
      { float e = clamp( phP.x * 1e-3, -14.0, 14.0 ), n = clamp( -phP.z * 1e-3, -14.0, 14.0 );
        vec3 c = uPhW[0] + uPhW[1] * e + uPhW[2] * n + uPhW[3] * e * e + uPhW[4] * e * n + uPhW[5] * n * n + uPhW[6] * e * e * e + uPhW[7] * e * e * n + uPhW[8] * e * n * n + uPhW[9] * n * n * n;
        phP.x += c.x; phP.z -= c.y; phP.y = 0.0; }
      vec4 mvPosition = viewMatrix * phP; gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = 'uniform vec3 uPhTint; uniform float uPhA;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= uPhTint; diffuseColor.a = uPhA;');
  };
  mat.customProgramCacheKey = () => 'ph3'; mat.needsUpdate = true;
}
function photoTint(T) { // night darkens and cools the photograph; a low sun warms it like the walls it lights
  const n = T.night, d = 1 - 0.8 * n, w = new THREE.Color(T.sun[0]), m = Math.max(w.r, w.g, w.b, 1e-3), k = 0.55 * (1 - n);
  PH.uni.uPhTint.value.setRGB(d * (1 - 0.12 * n) * (1 + (w.r / m - 1) * k), d * (1 - 0.04 * n) * (1 + (w.g / m - 1) * k), d * (1 + 0.1 * n) * (1 + (w.b / m - 1) * k));
  if (cloudF) PH.uni.uPhTint.value.multiplyScalar(1 - 0.18 * cloudF);
}
// the same photograph, drawn straight down into a texture around the view, is what the building shader puts on the roofs
const phRT = { rt: null, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 500), cx: 1e9, cz: 1e9, size: 0, dirty: true, at: 0, clear: new THREE.Color(0, 0, 0) };
function photoRoofs(now, d) {
  const want = Math.min(9000, Math.max(1400, d * 3)), t = controls.target;
  if (!phRT.rt) { const px = Math.min(renderer.capabilities.maxTextureSize, matchMedia('(max-width: 760px)').matches ? 2048 : 4096);
    phRT.rt = new THREE.WebGLRenderTarget(px, px, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    phRT.rt.texture.colorSpace = THREE.SRGBColorSpace; phRT.rt.texture.anisotropy = renderer.capabilities.getMaxAnisotropy(); facadeUniforms.uPhMap.value = phRT.rt.texture; }
  const moved = Math.hypot(t.x - phRT.cx, t.z - phRT.cz) > phRT.size * 0.12 || Math.abs(want - phRT.size) > phRT.size * 0.25;
  if (!(moved || (phRT.dirty && now - phRT.at > 350))) return;
  phRT.dirty = false; phRT.at = now; phRT.cx = t.x; phRT.cz = t.z; phRT.size = want;
  const c = phRT.cam, h = want / 2; c.left = -h; c.right = h; c.top = h; c.bottom = -h; c.position.set(t.x, 200, t.z); c.up.set(0, 0, -1); c.lookAt(t.x, 0, t.z); c.updateProjectionMatrix(); c.updateMatrixWorld();
  const U = PH.uni, a0 = U.uPhA.value, tint0 = U.uPhTint.value.clone(), bg0 = scene.background, rt0 = renderer.getRenderTarget(), ca0 = renderer.getClearAlpha(), cc0 = renderer.getClearColor(new THREE.Color()), vis = [];
  for (const o of scene.children) if (o !== PH.tiles.group) { vis.push([o, o.visible]); o.visible = false; }
  U.uPhA.value = 1; U.uPhTint.value.setRGB(1, 1, 1); scene.background = null; PH.tiles.group.visible = true; renderer.shadowMap.autoUpdate = false; // (the fog starts far beyond this camera's 200 m)
  renderer.setRenderTarget(phRT.rt); renderer.setClearColor(phRT.clear, 0); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(rt0); renderer.setClearColor(cc0, ca0); renderer.shadowMap.autoUpdate = true;
  for (const [o, v] of vis) o.visible = v; U.uPhA.value = a0; U.uPhTint.value.copy(tint0); scene.background = bg0;
  facadeUniforms.uPhRect.value.set(t.x, t.z, want);
}
const PH_NEAR = 380, PH_FAR = 760; // camera distance: all drawn ground below the first, all photograph above the second
function photoTick() {
  const T = PH.tiles; if (!T) return;
  const d = camera.position.distanceTo(controls.target), u = Math.max(0, Math.min(1, (d - PH_NEAR) / (PH_FAR - PH_NEAR))), a = u * u * (3 - 2 * u);
  if (a !== PH.a) { PH.a = PH.uni.uPhA.value = a; T.group.visible = a > 0.004; const drawn = a < 0.996; for (const o of world.children) if (photoHides(o)) o.visible = drawn || !!o.userData.noPhoto && a < 0.5; }
  if (frame % 20 === 0) { const st = T.stats, loading = a > 0 && (!T.root || (T.visibleTiles.size === 0 && st.failed === 0) || st.downloading + st.parsing > 12);
    photoNote(PH.fail ? 'photoFail' : loading ? 'photoLoad' : a === 0 && !follow && !cockpitOn && performance.now() - PH.t0 < 9000 ? 'photoNear' : ''); }
  if (!T.group.visible) { facadeUniforms.uPhMix.value = 0; return; } // close to the street nothing is shown, so nothing is fetched either
  camera.updateMatrixWorld(); T.setResolutionFromRenderer(camera, renderer); T.update();
  photoRoofs(performance.now(), d); facadeUniforms.uPhMix.value = a; facadeUniforms.uPhRoofTint.value.copy(PH.uni.uPhTint.value);
  if (frame % 45 === 0) { const a = T.getAttributions([]); $('ph-text').textContent = a.filter((x) => x.type === 'string').map((x) => x.value).join(' · '); }
}
async function photoLoad() {
  const [{ TilesRenderer }, P, { DRACOLoader }] = await Promise.all([import('3d-tiles-renderer'), import('3d-tiles-renderer/plugins'), import('three/addons/loaders/DRACOLoader.js')]);
  const T = new TilesRenderer();
  T.registerPlugin(new P.CesiumIonAuthPlugin({ apiToken: ION.token, assetId: ION.asset, autoRefreshToken: true }));
  T.registerPlugin(new P.GLTFExtensionsPlugin({ dracoLoader: new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/') }));
  T.registerPlugin(new P.TileCompressionPlugin());
  T.group.matrixAutoUpdate = false; T.group.matrix.copy(PH.mat); T.group.updateMatrixWorld(true);
  T.setCamera(camera); T.setResolutionFromRenderer(camera, renderer);
  T.addEventListener('load-model', ({ scene: sc }) => sc.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = -800; for (const m of [].concat(o.material)) photoPatch(m); } phRT.dirty = true; }));
  const err = matchMedia('(max-width: 760px)').matches ? 16 : 8; // screen-space error in device pixels: lower is sharper
  T.addEventListener('load-tile-set', () => { T.errorTarget = err; T.lruCache.minBytesSize = 0.5 * 2 ** 30; T.lruCache.maxBytesSize = 0.7 * 2 ** 30; });
  PH.tiles = T; scene.add(T.group);
}
const photoNote = (k) => { const el = $('ph-note'); if (el.dataset.k === k) return; el.dataset.k = k; el.textContent = k ? t(k) : ''; el.hidden = !k; };
const photoHides = (o) => o.renderOrder < 0 || o.userData.noPhoto || ['area', 'road', 'deco'].includes(o.userData.kind); // the drawn ground layers the photograph replaces
async function setPhoto(on) {
  if (PH.busy || on === PH.on) return; const btn = $('b-photo');
  if (on && !PH.tiles) { PH.busy = true; btn.disabled = true; photoNote('photoLoad'); try { await photoLoad(); } catch (e) { console.error(e); PH.tiles = null; photoNote('photoFail'); setTimeout(() => photoNote(''), 5000); return; } finally { PH.busy = false; btn.disabled = false; } }
  PH.on = on; PH.a = -1; PH.t0 = performance.now(); btn.setAttribute('aria-pressed', on); $('ph-attr').hidden = !on; photoNote('');
  if (on && !follow) { const tg = controls.target, off = camera.position.clone().sub(tg), d = off.length(); // too close to see the photograph: pull back to where it shows
    if (d < PH_FAR + 120) fly = { t0: performance.now(), fromT: tg.clone(), toT: tg.clone(), fromP: camera.position.clone(), toP: tg.clone().addScaledVector(off, (PH_FAR + 160) / d), dur: 1300 }; }
  if (on && !PH.watch) PH.watch = setTimeout(() => { if (!PH.tiles.root) { PH.fail = true; photoNote('photoFail'); setTimeout(() => setPhoto(false), 5000); } }, 20000); // quota used up, token refused or no network
  if (!on) { PH.tiles.group.visible = false; facadeUniforms.uPhMix.value = 0; for (const o of world.children) if (photoHides(o)) o.visible = true; }
}
$('b-photo').addEventListener('click', () => setPhoto(!PH.on));
function updateVisibility(camDist, updateTrees, updateChunks) {
  const span = Math.min(2200, Math.max(cockpitOn ? 190 : 140, camDist * 1.1)); // close up, the shadow map covers less ground and draws crisper edges
  sun.position.copy(controls.target).addScaledVector(SUN_DIR, 3000); sun.target.position.copy(controls.target);
  const sc = sun.shadow.camera; if (sc.right !== span) { sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 100; sc.far = 6000; sc.updateProjectionMatrix(); }
  if (updateChunks) for (const m of chunks) { const b = m.boundingSphere; m.visible = !m.userData.off && camera.position.distanceTo(b.center) - b.radius < m.userData.reach; }
  if (updateTrees) {
    const reach = Math.max(1100, camDist * 1.3);
    for (const t of tiles.values()) {
      const d = Math.hypot(t.cx - controls.target.x, t.cy + controls.target.z);
      for (const m of t.treeMeshes) m.visible = showTrees && camDist < 5000 && d < reach && (showGen || !m.userData.gen);
    }
  }
}
function updateTreeModels() {
  for (const t of tiles.values()) {
    if (!t.treeMeshes.length) continue;
    const s = t.treeMeshes[0].boundingSphere.center;
    const d = Math.hypot(s.x - camera.position.x, camera.position.z - s.z, camera.position.y);
    const k = LOWQ ? (d < 500 ? 1 : d < 1000 ? 0.5 : 0.22)
      : d < 700 ? 1 : d < 900 ? 0.99 : d < 1500 ? 0.6 : d < 2600 ? 0.34 : 0.2;
    if (t.treeK === k) continue;
    t.treeK = k;
    for (const m of t.treeMeshes) {
      m.count = Math.ceil(m.userData.list.length * k);
      m.geometry = (k === 1 && !LOWQ && d < 700 ? FAR : FAR_ROUGH)[m.userData.shape];
    }
  }
}
// Mobile advances selected periodic tasks by up to five frames. The
// desktop path retains the original ordering and phase.
function layerFrame(advance) { return LOWQ ? frame + advance : frame; }
let fpsAcc = 0, fpsN = 0;
const frameLoop = (now) => {
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now; frame++;
  if (fly) { const f = Math.min(1, (now - fly.t0) / (fly.dur || 1400)), e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2; controls.target.lerpVectors(fly.fromT, fly.toT, e); camera.position.lerpVectors(fly.fromP, fly.toP, e); if (fly.arc) camera.position.y += Math.sin(Math.PI * e) * fly.arc; if (f >= 1) fly = null; }
  controls.update();
  if (PH.on) photoTick();
  runClock(dt); frameDt = dt;
  updateBuses(); followTick(); if (frame % 2 === 0) updateLabels(); if (frame % 90 === 0) writeHash(); uiTick(dt, now);
  // Start with the same culling and tree detail as a settled view.
  const updateTrees = frame === 1 || frame % 10 === 0;
  const camDist = camera.position.distanceTo(controls.target);
  const focus = cockpitOn ? camera.position : controls.target;
  localDetail?.update(focus.x, -focus.z, camDist);
  updateVisibility(camDist, updateTrees, frame === 1 || frame % 5 === 0);
  if (frame % 15 === 0) updateToast();
  skyDome.position.copy(camera.position);
  // Offset periodic work on mobile. Keep each layer's update frequency
  // and pair cache resets with the layer that consumes them.
  const x = focus.x, y = -focus.z;
  if (frame % 6 === 0) {
    if (frame % 180 === 0) near.reset();
    near.tick(x, y, showTrees && camDist < 420, now / 1000);
    planting.tick(x, y, showTrees && camDist < 300 && !PH.on, camDist < 90);
  }
  if (layerFrame(4) % 6 === 0) {
    if (layerFrame(4) % 180 === 0) facades.reset();
    facades.tick(x, y, camDist < 380 && !PH.on);
  }
  if (layerFrame(1) % 6 === 0) {
    if (layerFrame(1) % 180 === 0) entrances.reset();
    entrances.tick(x, y, camDist < 330 && !PH.on && (!localDetail || localDetail.loaded));
    entrances.night(nightF);
  }
  if (layerFrame(4) % 6 === 0) {
    gates.tick(x, y, camDist < 420 && !PH.on);
    gates.night(nightF);
    towers.tick(x, y, camDist < 1100);
    kinds.tick(x, y, camDist < 330 && !PH.on);
    kindsNear.tick(x, y, camDist < 330);
  }
  // frames running slow: draw at a lower resolution; room to spare: raise it again
  fpsAcc += dt; if (++fpsN >= 40) { const avg = fpsAcc / fpsN; fpsAcc = fpsN = 0;
    if (!document.hidden) { const want = avg > 0.024 ? Math.max(LOWQ ? 0.8 : 1, prNow - 0.15) : avg < 0.0175 ? Math.min(PR_MAX, prNow + 0.1) : prNow; if (want !== prNow) { prNow = want; renderer.setPixelRatio(prNow); } } }
  if (updateTrees) updateTreeModels();
  if (layerFrame(3) % 6 === 0) {
    shops.tick(x, y, camDist < 420 && !PH.on);
    shops.night(nightF);
    furniture.tick(x, y, camDist < 420 && !PH.on);
    furniture.night(nightF);
  }
  waters.tick(now / 1000);
  if (layerFrame(2) % 6 === 0) {
    grounds.tick(x, y, camDist, !PH.on);
    grounds.night(nightF);
    kirya.tick(x, y, camera.position.y, !PH.on);
    kirya.night(nightF);
    civic.night(nightF);
    coast.tick(x, y, camDist, !PH.on);
    coast.night(nightF);
  }
  const streetFrame = layerFrame(5);
  if (streetFrame % 12 === 0) {
    ST.tick(x, y, camDist);
    if (streetFrame % 240 === 0) S3.reset();
    S3.tick(x, y, camDist < 260 && !PH.on, camera.position);
  }
  if (street) { const f = cockpitOn ? camera.position : controls.target; street.tick(f.x, -f.z, camDist < 420 && !PH.on, now / 1000, nightF > 0.5 ? 0.35 + 0.65 * facadeUniforms.uLate.value : 0); }
  { const f = cockpitOn ? camera.position : controls.target; lampLight.tick(f.x, -f.z, lampPools.material.uniforms.uK.value / 0.34 * 1.15, hourNow(), marketNight.state()); if (frame % 20 === 0) marketNight.tick(lampPools.material.uniforms.uK.value / 0.34, camDist < 900, f.x, -f.z); }
  if (life) { const f = cockpitOn ? camera.position : controls.target; life.tick(f.x, -f.z, camDist < 420 && !PH.on, dt, now / 1000, hourNow(), nightF); }
  street?.flushWalkers();
  if (life) models.update(PH.on ? Infinity : camDist);
  if (layerFrame(1) % 12 === 0) BR.tick(camera.position, !PH.on);
  drawScene();
  if (frame === 1) {
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    finishPreview();
  }
};
await tick();
const treesAt = (x, y, r) => { const o = [], n = Math.ceil(r / TCELL), cx = Math.floor(x / TCELL), cy = Math.floor(y / TCELL); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const tr of tgrid.get((cx + i) * 100003 + cy + j) || []) if (tr[7] !== 0 && Math.hypot(tr[0] - x, tr[1] - y) <= r) o.push(tr); return o; };
ST.gap(roadGap, (x, y) => !BR.H.near(x, y) && !level(x, y)); const S3 = await createStreets3d({ yieldBatch: tick, world, Lit, lowq: LOWQ, data: D.places, R, rcls, names: M.streets, gap: roadGap, inside: inFootprint, railGap, trees: treesAt, cls: ST.at, line: ST.onStreet, roadsNear: ST.roadsNear, mids: ST.mids, clear: ST.clear, hour: () => hourNow() }); // tram stops, stalls, fences, pits and covers
await tick();
const marketNight = createMarketNight({ world, Lit, roads: R.list, cls: rcls, name: (r) => M.streets[r.name - 1], inside: inFootprint, time: () => S3.open() });
await tick();
const lampLight = createLight({ lamps: lampPos, size: LAMPS.size, gain: LAMPS.gain, shops: shops.placed, open: openAt, extra: marketNight.lights });
const post = LOWQ ? null : createPost(renderer, scene, camera);
// These parents and batches stay in world coordinates. Only the per-instance
// matrices change. Avoid forcing a full descendant transform update each draw.
scene.matrixAutoUpdate = world.matrixAutoUpdate = false;
for (const mesh of [...chunks, ...stopMeshes]) mesh.matrixAutoUpdate = false;
const drawClose = closeVisibility(world, camera, sun);
const renderCity = skipEmptyBatches(world, () => { if (post) post.render(); else renderer.render(scene, camera); });
let stillSince = 0;
const lastFocus = new THREE.Vector3();
function drawScene() {
  stream.update();
  roadPages?.flush(); surfaces.flush();
  stream.prepareNearby();
  // Share one capture and one cross-fade across both fleets. A street-level
  // inspection follows the focus point, not each vehicle crossing the frame.
  const focus = controls.target;
  if (lastFocus.distanceToSquared(focus) > .16) {
    lastFocus.copy(focus);
    stillSince = performance.now();
  }
  if (!follow && !cockpitOn && models.carsLoaded && street && busProbe && modelDistance() < (LOWQ ? 15 : 32) && !PH.on) {
    // Avoid repeated scene captures while panning. Keep the last reflection
    // until the new street has settled, then blend over to it.
    if (performance.now()-stillSince > 150) {
      carProbeMatrix.makeTranslation(focus.x,0,focus.z);
      busProbe.capture(renderer,scene,busGroup,busNight,carProbeMatrix);
    }
  } else if (busGroup.visible && probeDistance < Infinity) busProbe.capture(renderer,scene,busGroup,busNight,probeMatrix);
  skyU.uCT.value = (performance.now() / 1000) % 9000;
  try {
    const distance = camera.position.distanceTo(controls.target);
    if (distance < 420) drawClose(renderCity);
    else renderCity();
  } finally {
    stream.endFrame();
  }
}
// ---- cars and people: loaded after the city stands. A car is parked only on streets no bus route uses, and never where a bus is now
const upThere = (r, x, y, yaw) => goesUp(r) && busLevel(r, x, y, yaw) - rideLevel(x, y, yaw) > 3; // on the ramp, above the traffic of the street
const doorNear = (x, y, r = 4) => { let m = 99; for (const b of cellsNear(x, y, 24)) { if (b.gate) m = Math.min(m, Math.hypot(b.gate.x - x, b.gate.y - y) - b.gate.w / 3); if (!b.doors || !b.pts || x < b.bb[0] - r || x > b.bb[2] + r || y < b.bb[1] - r || y > b.bb[3] + r) continue; const P = b.arc ? b.arc.ring : b.pts; for (const d of b.doors) { const a = P[d.e], c = P[(d.e + 1) % P.length]; if (!a || !c) continue; const L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = nCells(b.style, L), t = (Math.min(n - 1, d.c) + .5) / n; m = Math.min(m, Math.hypot(a[0] + (c[0] - a[0]) * t - x, a[1] + (c[1] - a[1]) * t - y)); } } return m; }; // metres to the nearest house door
const deckOnly = (x, y, w) => { if (!BR.above(x, y)) return false; const z = rideLevel(x, y, w); for (const q of nearEdges(x, y, 14)) if (ed[q.e] && DRIVE.has(RC[ec[q.e]]) && Math.hypot(x - q.px, y - q.py) < (ew[q.e] || 7) / 2 + 0.6 && Math.abs(rideLevel(q.px, q.py, Math.atan2(q.dy, q.dx)) - z) < 2.5) return false; return roadGap(x, y) > 0.4 || Math.abs(z - level(x, y)) > 2 || [0, 1, 2].some((k) => Math.abs(rideLevel(x, y, w + k * 0.8) - z) > 2.5); };
const lifeCtx = { roads: R.list, rcls, deck: (...a) => deckOnly(...a), pave: (x, y, m = 0.25) => ST.clear(x, y, m), /* off the asphalt by the measured kerb */ lev: rideLevel, offDeck: (...a) => BR.offDeck(...a), gx, gy, ea, eb, ed, ec, elanes, ew, classes: RC, nearEdges, depth: roadDepth, gap: roadGap, solid: inFootprint, railGap, points: POINTS, signalPoles, shapes: SHAPES,
  busNow() { const o = []; for (let i = 0; i < busMesh.count; i++) { const q = busSlots[i]; if (q && !q.s.under && !q.r.train && !upThere(q.r, q.s.x, q.s.y, q.s.yaw)) o.push([q.s.x, q.s.y, q.s.yaw, q.r.rail || q.r.op === 'תבל' ? 16.5 : 6, q.r.id, q.r]); const j = q && !q.s.under && !q.r.train && q.r.joint; if (j && !upThere(q.r, q.s.x, q.s.y, q.s.yaw)) o.push([j.ax, j.ay, j.angle, 3, q.r.id + ':rear', q.r, 9]); } return o; }, // the rear of an articulated bus is a body of its own
  busAhead(r, t) { // where a bus will be in t seconds: its own timetable, lane and place in the queue
    if (r.train) return null; const p = DRV.ahead(r, t); return p && !upThere(r, p[0], p[1], p[2]) ? p : null; },
  rides: () => liveRides.values(), clock: () => clock }; // what life.js needs to know of the city
let street = null, life = null; let hourSet = null; const hourNow = () => (hourSet != null ? hourSet : todKey === 'day' ? 13 : todKey === 'dusk' ? 18.5 : todKey === 'night' ? 21.5 : (new Date().getUTCHours() + new Date().getUTCMinutes() / 60 + 2.5) % 24);
const shopCells = new Map(); for (const s of shops.placed) { const k = Math.floor(s.x / 60) * 100003 + Math.floor(s.y / 60); shopCells.set(k, (shopCells.get(k) || 0) + 1); } const sandCells = new Set(); for (const a of D.areas) if (a.k === 'beach') { const r = a.r[0]; for (let i = 0; i < r.length; i += 2) sandCells.add(Math.floor(r[i] / 60) * 100003 + Math.floor(r[i + 1] / 60)); }
const crowd = (r) => { const p = r.pts[r.pts.length >> 1], i = Math.floor(p[0] / 60), j = Math.floor(p[1] / 60); let n = 0, sand = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (i + a) * 100003 + j + b; n += shopCells.get(k) || 0; if (sandCells.has(k)) sand = 1; } const foot = ['pedestrian', 'footway', 'path'].includes(rcls(r)); if (r.i === 6739 || r.i === 6740) return 2.6; /* HaTikva market */ return Math.min(2.6, 0.35 + n * 0.11 + (sand && foot ? 1.1 : 0)); }; // people are where the shops, the markets and the beach are
const postCells = new Set(); for (const q of [...signalPoles.map((p) => [p.x, p.y]), ...lampList]) postCells.add(Math.floor(q[0]) * 100003 + Math.floor(q[1])); const postNear = (x, y) => { const i = Math.floor(x), j = Math.floor(y); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (postCells.has((i + a) * 100003 + j + b)) return true; return false; }, stopGrid = new Map(); for (const s of shownStops) { const k = Math.floor(s.x / 20) * 100003 + Math.floor(s.y / 20); (stopGrid.get(k) || stopGrid.set(k, []).get(k)).push(s); }
const nearStopD = (x, y) => { let d = 99; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of stopGrid.get((Math.floor(x / 20) + a) * 100003 + Math.floor(y / 20) + b) || []) d = Math.min(d, Math.hypot(s.x - x, s.y - y)); return d; };
const OUTH = [.3, .18, .1, .07, .06, .1, .25, .5, .7, .8, .85, .9, .95, .95, .9, .9, .95, 1, 1, 1, .95, .85, .7, .5]; // share of the day's people who are out, by hour
{ const BC = routeCell, busCells = grids.busCells, stopCells = new Map();
  for (const s of shownStops) { const k = Math.floor(s.x / 30) * 100003 + Math.floor(s.y / 30); let a = stopCells.get(k); if (!a) stopCells.set(k, (a = [])); a.push(s); }
  const cell = (S, x, y, c) => { const i = Math.floor(x / c), j = Math.floor(y / c); for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) if (S.has((i + p) * 100003 + j + q)) return true; return false; };
  await tick();
  busProbe ??= reflections(LOWQ || PHONE.matches);
  createStreetLife({ models, buildings: B.list, probe: busProbe.street, assets: streetModels, yieldBatch: tick, workAt: (() => { const G = new Set(); for (const w of FRONTS.works) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) G.add((Math.floor(w.x / 16) + i) * 100003 + Math.floor(w.y / 16) + j); return (x, y) => G.has(Math.floor(x / 16) * 100003 + Math.floor(y / 16)); })(), kerb: ST.parkOff, kerbOff: ST.kerbOff, kerbMax: ST.kerbMax, kerbside: (x, y) => ST.clear(x, y, 0.25), world, Lit, lowq: LOWQ, v: '?v=1', more: entrances.cars, crowd, deck: (x, y, w) => deckOnly(x, y, w), /* a deck of its own: no road at the same height */ median: (x, y) => { const E = nearEdges(x, y, 10).filter((q) => ed[q.e] && DRIVE.has(RC[ec[q.e]]) && RC[ec[q.e]] !== 'service'); for (const p of E) for (const q of E) if (p.e < q.e && p.dx * q.dx + p.dy * q.dy < -0.85 && (x - p.px) * (x - q.px) + (y - p.py) * (y - q.py) < 0) return true; return false; }, lane: (x, y, dx, dy) => life && life.inLane(x, y, dx, dy), out: () => OUTH[Math.floor(hourNow()) % 24], roads: R.list, areas: D.areas, cls: rcls, gap: roadGap, blocked: (x, y, t) => inFootprint(x, y) || grounds.solid(x, y) || kirya.solid(x, y) || !!groundKind(x, y) || railGap(x, y) < 2.4 || treeNear(x, y, 2) < t || furniture.taken(x, y, 0.3) || (life && (life.blocks(x, y) || life.onBikePath(x, y))), busNear: (x, y) => cell(busCells, x, y, BC),
    stopNear(x, y, r = 14) { const i = Math.floor(x / 30), j = Math.floor(y / 30); for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const s of stopCells.get((i + p) * 100003 + j + q) || []) if (Math.hypot(s.x - x, s.y - y) < r) return true; return false; },
    busTouch(x, y) { for (let i = 0; i < busMesh.count; i++) { const s = busSlots[i] && !busSlots[i].r.train && busSlots[i].s; if (s && Math.abs(s.x - x) < 11 && Math.abs(s.y - y) < 11) return true; } return false; } }).then((s) => { street = s;
    for (const models of s.kit.cars) for (const car of models) drawClose.register(car);
    const stopNear = (x, y, r) => shownStops.length && nearStopD(x, y) < r;
    const assets = lifeModels;
    lifeModels = null;
    return createLife({ grids, assets, yieldBatch: tick, plan, day: () => S3.open().d, doorNear, works: FRONTS.works, shopNear: (() => { const G = new Map(); for (const q of shops.placed) { const k = Math.floor(q.x / 10) * 100003 + Math.floor(q.y / 10); (G.get(k) || G.set(k, []).get(k)).push(q); } return (x, y) => { let m = 99; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of G.get((Math.floor(x / 10) + i) * 100003 + Math.floor(y / 10) + j) || []) m = Math.min(m, Math.hypot(q.x - x, q.y - y) - q.w * .4); return m; }; })(), world, Lit, lowq: LOWQ, v: '?v=1', kit: s.kit, city: lifeCtx, street: s, roads: R.list, cls: rcls, shops: shops.placed.concat(furniture.cafes), stops: shownStops, benchesNear(x, y, r) { const o = [], c = furniture.cell; for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((y - r) / c); j <= Math.floor((y + r) / c); j++) for (const it of furniture.build(i, j).placements) if (it[0] === 'bench' && Math.hypot(it[1] - x, it[2] - y) < r) o.push({ x: it[1], y: it[2], rot: furniture.yaw(it) }); return o; }, roof(x, y) { let h = 0; for (const b of fgrid.get(Math.floor(x / BCELL) * 100003 + Math.floor(y / BCELL)) || []) if (b.h > h && x >= b.bb[0] && x <= b.bb[2] && y >= b.bb[1] && y <= b.bb[3] && inPolyPt(x, y, b.pts)) h = b.h; return h; }, crossings: POINTS.filter((p) => p.k === 'crossing'), camera, stopNear, lawn: (x, y) => { if (!nogoGrid.ready) nogoBuild(); for (const P of greenGrid.get(Math.floor(x / NG_CELL) * 100003 + Math.floor(y / NG_CELL)) || []) if (P.src !== 'plaza' && inPoly(P, x, y)) return true; return false; }, blocked: (x, y, t) => inFootprint(x, y) || !!groundKind(x, y) || railGap(x, y) < 2.4 || treeNear(x, y, 2) < t || postNear(x, y) || kirya.solid(x, y) || furniture.taken(x, y, 0.3) }).then((l) => { life = l; stopPrefetch.then(stop => stop()); s.rewalk(); renderCity.refresh(); }); }).catch((e) => console.warn('street life', e));
  streetModels = null;
  // Finish geometry before staging it. Lowering stations after upload would
  // require sending the affected position buffers a second time.
  if (BLOOM && BLOOM.build) BLOOM.build();
  await tick();
  await BR.sink(world, tick);
  S3.streamFaces(stream);
  tiledRoofs.register();
  await tick();
  setLoad('Preparing graphics…', 0.95);
  updateVisibility(camera.position.distanceTo(controls.target), true, true);
  updateTreeModels();
  await tick();
  const preparedAt = camera.position.clone();
  const wallWorkers = geometryPool(THREE, LOWQ, tick);
  try {
    await stream.warm(wallWorkers, tick);
    roadPages?.flush();
    await surfaces.warm(tick);
    // Keep warm lanes instead of creating more JS heaps during interaction.
    const lanes = wallWorkers.filter(w => w.available).slice(0, LOWQ ? 1 : 2);
    stream.useWorkers(lanes);
    for (const lane of lanes) wallWorkers.splice(wallWorkers.indexOf(lane), 1);
    window.addEventListener('pagehide', event => {
      if (!event.persisted) for (const lane of lanes) lane.close();
    });
  } finally {
    for (const worker of wallWorkers) worker.close();
  }
  await localDetail?.update(controls.target.x, -controls.target.z, camera.position.distanceTo(controls.target));
  await warmGPU(renderer, scene, camera, sun, post, tick, [groundU, matU, facadeUniforms])
    .catch(e => console.warn('Graphics warm-up skipped', e));
  await tick();
  // A pinch during shader compilation can expose a new ring of cells.
  // Prepare them cooperatively before handing over the preview. Do this
  // at most once, so continuous movement cannot delay handoff forever.
  if (camera.position.distanceToSquared(preparedAt) > .01) {
    await stream.warm([null], tick);
    roadPages?.flush();
    await surfaces.warm(tick);
  }
}
if (LOWQ) followDisplay(frameLoop);
else renderer.setAnimationLoop(frameLoop);
const simulate = (sec, after) => { clock = Date.now() / 1000 - liveLag; stepMs = 1e9; for (let t = 0; t < sec; t += 1 / 60) { clock += 1 / 60; frameDt = 1 / 60; updateBuses(); if (after) after(t); } stepMs = 6; };
// collision audit: simulate live traffic and test every drawn bus each sampled frame against the drawn asphalt, buildings, trees and the other buses
function obbOverlap(a, b) {
  if (Math.abs((a.z ?? rideLevel(a.x, a.y, a.yaw)) - (b.z ?? rideLevel(b.x, b.y, b.yaw))) > 3) return false; // above and below each other
  const ax = [[Math.cos(a.yaw), Math.sin(a.yaw)], [-Math.sin(a.yaw), Math.cos(a.yaw)]], bx = [[Math.cos(b.yaw), Math.sin(b.yaw)], [-Math.sin(b.yaw), Math.cos(b.yaw)]], HA = [(a.hl || 6) - 0.05, 1.27], HB = [(b.hl || 6) - 0.05, 1.27];
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const n of [...ax, ...bx]) { const ra = HA[0] * Math.abs(ax[0][0] * n[0] + ax[0][1] * n[1]) + HA[1] * Math.abs(ax[1][0] * n[0] + ax[1][1] * n[1]), rb = HB[0] * Math.abs(bx[0][0] * n[0] + bx[0][1] * n[1]) + HB[1] * Math.abs(bx[1][0] * n[0] + bx[1][1] * n[1]); if (Math.abs(dx * n[0] + dy * n[1]) > ra + rb) return false; }
  return true;
}
async function replay(url = '.audit/fixture.json', startMin = 6) { // load a recorded snapshot and set the clock inside it
  replayMode = true; const rows = await fetch(url).then((r) => r.json());
  liveRides.clear(); TRN.reset(); const ts = rows.map((w) => Date.parse(w.recorded_at_time) / 1000).sort((a, b) => a - b), newest = ts[ts.length - 1];
  ingestRows(rows, newest + 30);
  liveLag = Date.now() / 1000 - (ts[0] + startMin * 60); return { rides: liveRides.size, from: new Date(ts[0] * 1000).toISOString(), to: new Date(newest * 1000).toISOString() };
}
function audit(sec = 30, every = 2) {
  const R0 = { frames: 0, busFrames: 0, offAsphalt: 0, offBy50cm: 0, inBuilding: 0, trunk: 0, canopy: 0, overlapPairs: 0, trainOverlap: 0, trainInBuilding: 0, reversed: 0, worstReverse: 0, jumped: 0, worstOff: 0, examples: [] };
  let f = 0; const prev = new Map();
  simulate(sec, () => {
    if (f++ % every) return; R0.frames++;
    const list = [], trains = []; for (let i = 0; i < busMesh.count; i++) { const sl = busSlots[i]; if (!sl || sl.r.train) continue; if (sl.r.rail || sl.r.op === 'תבל') { if (sl.s.under && !trainClear(sl.s.x, sl.s.y, sl.s.yaw)) R0.trainInBuilding++; if (!sl.s.under) trains.push({ x: sl.s.x, y: sl.s.y, yaw: sl.s.yaw, hl: 16.5, id: sl.r.id, train: true }); continue; } list.push({ r: sl.r, x: sl.s.x, y: sl.s.y, yaw: sl.s.yaw, z: busLevel(sl.r, sl.s.x, sl.s.y, sl.s.yaw), hl: 6, id: sl.r.id, line: sl.r.line, why: sl.r.why }); }
    const G = new Map();
    for (const b of list) { // motion: no bus may move against its own heading, or leap
      const p = prev.get(b.id); prev.set(b.id, [b.x, b.y, b.yaw, f]);
      if (p && f - p[3] <= every) { const dx = b.x - p[0], dy = b.y - p[1], d = Math.hypot(dx, dy), fwd = dx * Math.cos(p[2]) + dy * Math.sin(p[2]);
        if (d > 25) { R0.jumped++; R0.jwhy = R0.jwhy || {}; R0.jwhy[b.why] = (R0.jwhy[b.why] || 0) + 1; } else if (fwd < -0.05 && Math.cos(b.yaw - p[2]) > 0) { R0.reversed++; R0.worstReverse = Math.min(R0.worstReverse, +fwd.toFixed(2)); if (R0.examples.length < 12) R0.examples.push({ kind: 'reverse', id: b.id, line: b.line, x: Math.round(b.x), y: Math.round(b.y), by: +fwd.toFixed(2), why: b.why }); R0.why = R0.why || {}; R0.why[b.why] = (R0.why[b.why] || 0) + 1; } }
    }
    for (const b of list) {
      R0.busFrames++; { onWay(b.r); const d = BR.offDeck(b.x, b.y, b.yaw, 4.2); onRamps(0); if (b.z > 2 && !(Math.abs(rideLevel(b.x, b.y, b.yaw)) > 2)) R0.onRamps = (R0.onRamps || 0) + 1; if (Math.abs(d) > Math.abs(R0.worstDeck || 0)) R0.worstDeck = +d.toFixed(3); if (Math.abs(d) > 0.05) { R0.offDeck = (R0.offDeck || 0) + 1; if (R0.examples.length < 12) R0.examples.push({ kind: 'deck', id: b.id, x: Math.round(b.x), y: Math.round(b.y), by: +d.toFixed(2) }); } if (Math.abs(rideLevel(b.x, b.y, b.yaw)) > 0.05) R0.onBridges = (R0.onBridges || 0) + 1; } const c = Math.cos(b.yaw), sn = Math.sin(b.yaw); let minD = 99, inB = false;
      for (const [fw, l] of BODY) { const px = b.x + c * fw - sn * l, py = b.y + sn * fw + c * l; minD = Math.min(minD, roadDepth(px, py)); if (underBuilding(px, py)) inB = true; }
      { let w = 9; for (const f of [3.6, -3.6]) for (const l of [1.15, -1.15]) w = Math.min(w, roadDepth(b.x + c * f - sn * l, b.y + sn * f + c * l)); if (w < 0) R0.wheelsOff = (R0.wheelsOff || 0) + 1; if (w < -0.3) R0.wheelsOff30 = (R0.wheelsOff30 || 0) + 1; } /* the four wheels by themselves: the body may swing over a kerb, a wheel may not climb it */ if (minD < 0) { R0.offAsphalt++; R0.worstOff = Math.min(R0.worstOff, minD); } if (minD < -0.5) R0.offBy50cm++;
      if (inB) R0.inBuilding++;
      const tr = trunkGap(b.x, b.y, b.yaw); if (tr < 0.45) R0.trunk++; // trunk meshes are up to ~0.4 m in radius
      { const cx = Math.floor(b.x / TCELL), cy = Math.floor(b.y / TCELL); let hit = false;
        for (let i = -1; i <= 1 && !hit; i++) for (let j = -1; j <= 1 && !hit; j++) for (const t of tgrid.get((cx + i) * 100003 + cy + j) || []) { if (!t[4]) continue; const dx = t[0] - b.x, dy = t[1] - b.y, f = Math.abs(dx * c + dy * sn) - 6, l = Math.abs(-dx * sn + dy * c) - 1.3; if (Math.hypot(Math.max(f, 0), Math.max(l, 0)) < t[4] - 0.05) { hit = true; break; } }
        if (hit) R0.canopy = (R0.canopy || 0) + 1; }
      if ((minD < -0.5 || inB || tr < 0.45) && R0.examples.length < 12) R0.examples.push({ kind: inB ? 'building' : minD < -0.5 ? 'sidewalk' : 'tree', id: b.id, line: b.line, x: Math.round(b.x), y: Math.round(b.y), off: +minD.toFixed(2) });
      const k = Math.floor(b.x / 20) * 100003 + Math.floor(b.y / 20); let arr = G.get(k); if (!arr) G.set(k, (arr = [])); arr.push(b);
    }
    for (const t of trains) if (!trainClear(t.x, t.y, t.yaw)) R0.trainInBuilding++;
    for (const t of trains) for (const b of list) if (Math.hypot(t.x - b.x, t.y - b.y) < 24 && obbOverlap(t, b)) { R0.trainOverlap = (R0.trainOverlap || 0) + 1; }
    for (const b of list) { const gx0 = Math.floor(b.x / 20), gy0 = Math.floor(b.y / 20);
      for (let i = gx0 - 1; i <= gx0 + 1; i++) for (let j = gy0 - 1; j <= gy0 + 1; j++) for (const o of G.get(i * 100003 + j) || []) if (o.id > b.id && Math.hypot(o.x - b.x, o.y - b.y) < 13 && obbOverlap(b, o)) { R0.overlapPairs++; if (R0.examples.length < 12) R0.examples.push({ kind: 'overlap', id: b.id, other: o.id, line: b.line, x: Math.round(b.x), y: Math.round(b.y) }); } }
  });
  R0.worstOff = +R0.worstOff.toFixed(2); R0.railway = trainAudit(sec, 0.5); return R0;
}
// the trains by themselves: on their tracks, none in another, none in a building, on their deck (trains.js); sec seconds from the time shown
function trainAudit(sec = 600, step = 1) {
  const built = (x, y, z0, z1) => { for (const b of bgrid.get(Math.floor(x / BCELL) * 100003 + Math.floor(y / BCELL)) || []) { if (x < b.bb[0] || x > b.bb[2] || y < b.bb[1] || y > b.bb[3] || b.hidden) continue; const vs = b.vols || [{ pts: b.pts, y0: 0, y1: b.h }]; for (const v of vs) if (v.pts && (v.y0 || 0) < z1 - 0.1 && (v.y1 ?? b.h) > z0 + 0.3 && inPolyPt(x, y, v.pts)) return b; } return null; };
  return TRN.audit({ offDeck: (x, y, yaw, h) => BR.offDeck(x, y, yaw, h, [-h, h]), inBuilding: built }, [...liveRides.values()], clock, sec, step);
}
// ---- static scene audit: counts every street object that stands somewhere impossible (all should be zero)
function sceneAudit() {
  const o = { treeInWater: 0, treeOnPitch: 0, treeOnRail: 0, buildingInWater: 0, buildingOnPitch: 0, buildingOnRail: 0, lampInWater: 0, lampOnPitch: 0, lampOnRail: 0, shelterInWater: 0, shelterOnRail: 0, signalOnRail: 0, signalInWater: 0, benchInWater: 0, shelterInBuilding: 0, shelterOnRoad: 0, shelterOverlap: 0, shelterTree: 0, signalBad: 0, lampBad: 0, lampOnSignal: 0, benchBad: 0, treeTrunkInBuilding: 0, treeTrunkOnRoad: 0, treeCrownInWall: 0, buildingOnRoad: 0, examples: [] };
  const ex = (k, x, y) => { o[k]++; if (o.examples.length < 12) o.examples.push([k, Math.round(x), Math.round(y)]); };
  shownStops.forEach((st, i) => { const P = shelterPts(st.x, st.y, st.rot);
    if (P.some(([x, y]) => inFootprint(x, y))) ex('shelterInBuilding', st.x, st.y); if (P.some(([x, y]) => roadGap(x, y) < 0.2)) ex('shelterOnRoad', st.x, st.y);
    for (let j = i + 1; j < shownStops.length; j++) if (Math.hypot(shownStops[j].x - st.x, shownStops[j].y - st.y) < 5) ex('shelterOverlap', st.x, st.y); });
  for (const t of tiles.values()) for (const tr of t.trees) { if (!tr[7]) continue; const [x, y] = tr;
    if (inShelter(x, y, 0.3)) ex('shelterTree', x, y); if (inFootprint(x, y)) ex('treeTrunkInBuilding', x, y); if (roadGap(x, y) < 0.5) ex('treeTrunkOnRoad', x, y);
    const rr = (CROWN_R[tr[2]] || 2.6) * tr[7] * 0.95; for (let a = 0; a < 8; a++) if (underBuilding(x + Math.cos(a * 0.785) * rr, y + Math.sin(a * 0.785) * rr)) { ex('treeCrownInWall', x, y); break; } }
  for (const p of signalPoles) if (inFootprint(p.x, p.y) || roadGap(p.x, p.y) < 0.3 || inShelter(p.x, p.y, 0.2)) ex('signalBad', p.x, p.y);
  for (const l of lampList) { if (inFootprint(l[0], l[1]) || roadGap(l[0], l[1]) < 0.3 || inShelter(l[0], l[1], 0.2)) ex('lampBad', l[0], l[1]); if (signalPoles.some((q) => Math.hypot(q.x - l[0], q.y - l[1]) < 0.8)) ex('lampOnSignal', l[0], l[1]); }
  for (const p of benches) if (inFootprint(p.x, p.y) || roadGap(p.x, p.y) < 0.3) ex('benchBad', p.x, p.y);
  for (const t of tiles.values()) for (const b of t.buildings) { let on = roadDepth(b.cx, b.cy) > 0.3 ? 1 : 0; for (const q of b.pts) if (roadDepth(q[0], q[1]) > 0.3) on++; if (on / (b.pts.length + 1) >= 0.6 && !b.name) ex('buildingOnRoad', b.cx, b.cy); }
  for (const t of tiles.values()) for (const tr of t.trees) { if (!tr[7]) continue; const k = groundKind(tr[0], tr[1]); if (k === 'water') ex('treeInWater', tr[0], tr[1]); else if (k === 'pitch') ex('treeOnPitch', tr[0], tr[1]); if (railGap(tr[0], tr[1]) < 1.9) ex('treeOnRail', tr[0], tr[1]); }
  for (const t of tiles.values()) for (const b of t.buildings) { if (b.onRoad || b.hidden) continue; let w = 0, p = 0, rl = railGap(b.cx, b.cy) < 1.2 ? 1 : 0; const all = [[b.cx, b.cy], ...b.pts]; for (const q of all) { const k = groundKind(q[0], q[1]); if (k === 'water') w++; else if (k === 'pitch') p++; }
    if (w / all.length >= 0.5 && !b.name && !b.lm) ex('buildingInWater', b.cx, b.cy); if (p / all.length >= 0.6 && !b.name && !b.lm && b.pts.length < 6 && b.h >= 9 && (b.bb[2] - b.bb[0]) * (b.bb[3] - b.bb[1]) < 45) ex('buildingOnPitch', b.cx, b.cy); if (rl && !b.name && b.h < 12) ex('buildingOnRail', b.cx, b.cy); }
  for (const l of lampList) { const k = groundKind(l[0], l[1]); if (k === 'water' && !BR.above(l[0], l[1])) ex('lampInWater', l[0], l[1]); else if (k === 'pitch') ex('lampOnPitch', l[0], l[1]); if (railGap(l[0], l[1]) < 1.5) ex('lampOnRail', l[0], l[1]); }
  for (const st of shownStops) { if (groundKind(st.x, st.y) === 'water') ex('shelterInWater', st.x, st.y); if (railGap(st.x, st.y) < 1.8) ex('shelterOnRail', st.x, st.y); }
  for (const p of signalPoles) { if (groundKind(p.x, p.y) === 'water') ex('signalInWater', p.x, p.y); if (railGap(p.x, p.y) < 1.4) ex('signalOnRail', p.x, p.y); }
  for (const p of benches) if (groundKind(p.x, p.y) === 'water') ex('benchInWater', p.x, p.y);
  o.counts = { shelters: shownStops.length, signals: signalPoles.length, lamps: lampList.length, benches: benches.length, buildingsOnRoad, shelterFootprints, treesInBuilding, treesAtShelters, treesMoved, treesInLane, treesOffGround, buildingsOffGround };
  return o;
}
const trafficAudit = (sec = 60, spots) => life.audit({ simulate, sec, spots, look(x, y) { controls.target.set(x, 0, -y); camera.position.set(x + 60, 70, -y + 90); camera.updateMatrixWorld(); } }); // minutes of traffic at places all over the city: every contact and every impossible movement
window.__city = { models, localDetail, get street() { return street; }, get life() { return life; }, marketNight, GATES, LAMPS, trains: TRN, trainAudit, setHour: (v) => { hourSet = v; }, FRONTS, gates, grounds, bridges: BR, bridgeStats, rideLevel, level, fixes: FIX, KD, kinds, kindsNear, blist: B.list, lampLight, kirya, furniture, coast, planting, entrances, B, roadGap, treeNear, inFootprint, onGreen, trafficAudit, lifeCtx, towers, civic, streets: ST, streets3d: S3, shops, waters, facades, matU, drawScene, skyU, hemi, sun, updateEnv, lmLog, setFollowView, frameLoop, sceneAudit, groundKind, railGap, rainU, rain, canvas: renderer.domElement, stops: shownStops, near, getPR: () => prNow, facadeUniforms, phRT, PH, setPhoto, world, counts: M.counts, tall: (h) => B.list.filter((b) => b.pts && b.h >= h).map((b) => [+(b.cy / M.k[1] + M.origin[1]).toFixed(4), +(b.cx / M.k[0] + M.origin[0]).toFixed(4), Math.round(b.h), b.name || '', b.lm || '']), audit, replay, treesOnRoad: () => [treesOnRoad, NT], roadDepth, bodyFits, simulate, nearEdges, underBuilding, camera, controls, scene, renderer, busSlots, busMesh, tiles, setTod, updateBuses, liveRides, startFollow, getFollow: () => follow, getClock: () => clock, getLag: () => liveLag };
Object.assign(window.__city, { DRV, drv: { bodyFits, axis: roadAxis, level: busLevel, trunk: trunkGap }, ingest: ingestRows, live: { get clock() { return clock; }, get newest() { return liveNewest; }, get lag() { return liveLag; }, frame(dt) { const m = replayMode; replayMode = false; runClock(dt); replayMode = m; frameDt = dt; updateBuses(); }, hold() { replayMode = true; lagSet = false; clock = 0; liveRides.clear(); TRN.reset(); liveNewest = 0; } } }); // what the live tests need
