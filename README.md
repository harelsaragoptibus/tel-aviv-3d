# Tel Aviv in 3D

A browser map of all of Tel Aviv-Yafo in 3D, with live buses.

**Live site:** https://harelsaragoptibus.github.io/tel-aviv-3d/

## What it shows

- **Buildings.** The city includes 45,490 records from the municipal building layer. Height, floor count and age use surveyed values where available, with corrections and estimates for gaps. Façades vary by period and building use. OpenStreetMap supplies surrounding blocks.
  - **3D parts.** Where OpenStreetMap volunteers modelled a building in parts (stepped towers, drums, wings, with colours), those parts replace the single block. The measured municipal height still sets the scale.
  - **Landmarks.** Buildings people recognise get their real facade, drawn in code from photographs: the white window grid of the Azrieli towers, the diagrid of Landmark TLV, the banded Shalom Meir Tower and ToHa, the framed Matcal Tower with its landing pad, the Marganit mast, Azrieli Sarona, Meier on Rothschild, Moshe Aviv, Electra and the Alon towers. Also the concrete grid of City Hall, Habima and the Culture Palace, the Reading chimney and lighthouse, Jaffa's clock tower, St Peter's Church and the Hassan Bek minaret, the Dizengoff Square fountain, and some twenty more towers.
  - **Tel Aviv Port.** The wooden deck, the hangars with pitched roofs, the carousel and the breakwater.
  - **Terrain.** A citywide height field follows the coastal plain, inland rises and ridges in Jaffa and Ajami. Old Jaffa uses finer controls around its terraces and alleys. Each house keeps level floors as the street slopes past it.
  - **The shore.** Yachts on jetties in Tel Aviv Marina, boats in Jaffa Port, parasols in clusters and a lifeguard tower on each named beach.
  - **Old quarters.** Tiled hip roofs where OpenStreetMap tags a pitched roof, and on small pre-1931 houses.
  - **Parks.** Rowing boats on the park lakes and the big wheel at Luna Park.
  - **Everyday buildings.** Roofs sit behind a parapet and vary in tone; plaster varies from building to building; post-war blocks and White City buildings have balcony bays; towers differ in glass tint and wall rhythm and end in a set-back plant floor.
- **Streets and rail.** Streets with sidewalks, lane markings and crosswalks. Rail track, parks, beaches, the Yarkon and the sea.
- **Trees.** 25,700 trees from the municipal tree survey, drawn by species. More trees are placed by rule along streets and in parks.
- **Bus stops.** 2,300 bus stops; most have their name, stop code and address.
- **Live buses.**
  - Real positions from the Ministry of Transport SIRI feed, via Open Bus. That feed runs 5–15 minutes behind real time.
  - Each bus is matched to the street network and follows the roads between GPS reports. It keeps to its lane, overtakes where the street has a free lane, and queues behind another bus where it doesn't.
  - A vehicle is only ever drawn with its whole body on the asphalt, outside every building, clear of trees and clear of other vehicles. If no such position exists (a tunnel, a depot), it is not drawn.
  - Each bus is joined to its GTFS line and follows the line's own route shape where the feed has one.
  - Buses wear approximate operator colours and a front LED sign that alternates the destination in Hebrew and English. Line numbers float above every vehicle.
  - Red Line light rail trains run on the rails and show as translucent in the tunnel section.
  - Headlights and tail lights come on at dusk and night.
  - While following, `V` switches to the 3D cab. Drag to look at the mirrors, instruments, front door or passenger seats. The wheel, speedometer and indicators move with the bus. Wipers run in rain. `Esc` steps back outside.
  - Click a bus to follow it. The panel shows its next stops with estimated arrival times. `[` and `]` move to the previous or next bus on the same line.
- **Search.** Lines, stops, addresses, streets, neighbourhoods and places, in Hebrew or English (`/` or Ctrl+K).
- **Lines and stops.** A line view draws the route and all its live buses, and shows where they bunch. A stop panel lists the lines that serve it and the buses on the way, with estimated arrival times.
- **Speed map.** Colours streets by the average bus speed measured during your visit.
- **Time and weather.** The sun follows the real time of day ("now"), or pick day, dusk or night. Live weather from Open-Meteo, including rain.
- **Hebrew and English.** The whole interface switches language and direction (RTL/LTR).
- **Street level.** Close to the street the city gains detail built only around the viewer: textured asphalt and pavers, kerbs, windows and balconies with real depth, full trees, lamp posts and traffic lights. Phones get a lighter version and the resolution adapts to the frame rate.
- **Photographic view (`P`).** Real aerial imagery replaces the drawn ground, sea, beaches and parks, and is also laid on the roofs of the 3D buildings, so from above the city reads as a photograph with depth. Below about 400 m from the street the imagery (0.3 to 0.5 m per pixel) fades into the drawn ground, which stays sharp. Off until asked for: each first switch-on in a visit uses one session of a monthly quota.
- **Touch.** One finger pans; two fingers pinch to zoom about the point between them, twist to turn the map, and slide up or down together to tilt. Double tap zooms in, a two-finger tap zooms out. The mouse wheel and trackpad pinch zoom towards the pointer.
- **Map tools.** Face north, my location with the nearest stops, a share link that keeps the view, a screenshot, a guided tour and keyboard shortcuts (`?`).

## Data sources and licences

- Buildings, addresses, bus stops, gardens, beaches and the tree survey: [Tel Aviv-Yafo municipality open GIS data](https://opendatasource.tel-aviv.gov.il/), layers 513, 928, 956, 551, 968, 628 and 940 (English street names).
- Streets, rail, land cover and buildings outside the city: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The extract comes from [Geofabrik](https://download.geofabrik.de/).
- Live bus positions and line names: Ministry of Transport SIRI and GTFS, served by the [Open Bus Stride API](https://open-bus-stride-api.hasadna.org.il/docs) of [The Public Knowledge Workshop](https://www.hasadna.org.il/).
- Lines, stops and route shapes: the Ministry of Transport [GTFS feed](https://gtfs.mot.gov.il/gtfsfiles/israel-public-transportation.zip).
- Weather: [Open-Meteo](https://open-meteo.com/).
- Aerial imagery in the photographic view: Google Photorealistic 3D Tiles, served through [Cesium ion](https://cesium.com/platform/cesium-ion/) and drawn with [3DTilesRendererJS](https://github.com/NASA-AMMOS/3DTilesRendererJS). For Israel this tile set holds satellite imagery on terrain and no 3D building mesh, so the buildings stay the ones drawn here. The page carries a public Cesium ion token restricted to this site's address.
- Rendering: [three.js](https://threejs.org/).

Operator colours are approximations. No company logos are used.

## Rebuilding the data

The scripts in `scripts/` rebuild the files from the sources:

1. `gis_layer.py <layer> <dir> <page>` downloads a municipal layer in pages.
2. `osm_extract.py <israel.osm.pbf> <out.json>` extracts Tel Aviv from the Israel OSM file. It needs `pip install osmium`.
3. `build_city.py <src dir> <out dir>` writes `meta.json`, `areas.json` and the binary layers.
5. `build_parts.py <osm_tlv.json> <out dir>` writes `parts.json` (OpenStreetMap 3D building parts) and `roofs.json` (buildings tagged with a pitched roof).
4. `build_transit.py <gtfs dir> <out dir>` writes `transit.json` (lines, route shapes and stops) from the unzipped MOT GTFS feed.

The page loads the binary layers as base64 text (`*.b64.txt`).

## Street-level assets and credits

| What | Source | Licence |
| --- | --- | --- |
| Surface materials (`tex/`) | [Poly Haven](https://polyhaven.com) scans, packed as detail and relief layers | CC0 |
| Street skin and leaves near the viewer (`tex/scan/`, and small copies for phones in `phone/scan_*.jpg`) | [ambientCG](https://ambientcg.com): Asphalt015, Asphalt027C, PavingStones081, PavingStones099, PaintedPlaster017, Plaster007, Concrete036, LeafSet022, LeafSet024 | CC0 |
| Leaves near the viewer on desktops (`tex/scan/leaf.webp`) | [ambientCG](https://ambientcg.com): LeafSet022, LeafSet024 | CC0 |
| Cars (`mdl/cars.*`) | nine published car models from Sketchfab, see [Street fleet](#street-fleet); thinned, recoloured, given Israeli plates | CC BY 4.0 |
| People (`mdl/people.*`, `mdl/person*.webp`) | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) avatars; thinned, walk cycle stored per frame | MIT |
| Dogs, cats, pigeons, crows (`mdl/fauna.*`) | our own shapes, written by `scripts/fauna.mjs` | ours |

Cars and people are placed by rule, not from data: a car stands only on streets no bus route uses or in mapped car parks.
Everything else that makes a street lived in is typical too, never recorded: clothes, bags, prams and dogs (`passers.js`, `company.js`), cats, birds and groups on squares (`wild.js`), bins, scooters, planters and washing (`typical.js`), the halls under houses on pillars (`undercroft.js`), what the Carmel Market sells (`carmel.js`), the site on Allenby (`allenby.js`). `node scripts/check_people.mjs PORT` lets everybody walk at 26 places and fails if one person or animal stands on the road, in a wall, in a tree, in a stall or in somebody else.
Facade details (balconies, shutters, air conditioners) follow the building's era and floor count; they are typical, not surveyed.

## Where the look comes from

| What | Source |
| --- | --- |
| Roof colours (`roofs.bin`, 72,368 of 79,807 buildings) and the ground tone (`ground.webp`, 4 m per pixel) | measured from the municipal aerial of August 2022 (GIS service `IView2Ortho2023`) |
| The hill of Old Jaffa | ground level of each house (`min_height`) in the municipal building record (layer 513), smoothed over 24 m; stairways from OpenStreetMap |
| Building heights and storeys | municipal building record (layer 513), see `scripts/fix_heights.py`; tower heights checked against the published list |
| Trees (`trees.b64.txt`) | municipal tree survey, OpenStreetMap, and the municipal canopy layer of 2024 (layer 574); species of canopy trees are a guess |
| Shop names (`shops.json`) | municipal business licence register (layer 964): street level, shops and food only; names that look like a private person's are left out |
| Shops bay by bay (`fronts.json`) | municipal register of businesses by use (layer 925: address and use only, no holders) for the trades, OpenStreetMap for 2,259 names the licence register lacks; names that read as a private person's are left out |
| Entrances, house numbers, front yards (`entrances.bin`, `entrances.json`) | municipal address points (layer 527), land plots (524), building record (513), listed buildings (682), building permits (772), yard bike racks (570); mapped entrances, fences and garage entrances from OpenStreetMap. Which wall and bay the door stands in is worked out by rule; hedges, bins, letter boxes and door types are typical for the era, not surveyed |
| Listed houses (`listed.js`) | 29 well-known houses, colour and main features drawn by eye from photographs on Wikimedia Commons |
| Pools and ponds (`pools.json`) | each one classified from the aerial |
| Landmark colours | set by eye from photographs on Wikimedia Commons; no photograph is included in this repository |

| Landmark TLV | outline and entrances: OpenStreetMap; 161.7 m and 42 floors: skyscrapercenter.com; tower B 160 m: nadlancenter.co.il article 12403; façade grid, entrance gates, atrium, square: proportions read off the architects' photographs (yashararch.com) and dated photographs on project-tlv.info, 2024 to 2026 |
| Sarona | house outlines: municipal layer 513; roof ridges, sails, lanes, linear benches: municipal aerial of 2022 and OpenStreetMap; plaster and shutter colours typical except the four houses named in `kirya_data.js` |
| Azrieli, Azrieli Sarona, Kirya and Marganit towers | published heights (187, 169, 154 and 238.5 m); forms from OpenStreetMap 3D parts and the aerial, colours by eye from photographs |
| HaArba'a, Millennium, HaTichon, Platinum, Da Vinci, Matcal towers, hotel on Begin Road | outlines and heights: OpenStreetMap and municipal layer 513; steps, crowns, openings and colours by eye from dated photographs of 2010 to 2025; the hotel as it stood in November 2025 |
| HaShalom station, HaArba'a Street, Cinematheque, wall of the Kirya | platforms, tracks and wall line: OpenStreetMap; roof profile scaled off a photograph of January 2022; masts, barrier and wall panels typical |

Single building records are corrected with `scripts/patch_building.py`, which names the source of each value.

Most wall colours are inferred by era and district from dated photographs and aerial imagery (`houses.js`). Tagged OpenStreetMap colours and local measurements from licensed street photographs take priority where available. An aerial roof colour is never used as a direct wall measurement.

The heights of some 480 low buildings over 250 m² (halls, schools, port hangars) are corrected in `houses.js`: the municipal surface height was taken against a wrong ground level, and the error is read off the nearest houses with a known number of storeys. Storeys added to 100 older houses follow the municipal building permits (layer 772).

## Performance

See the [offline browser benchmark](bench/README.md) for repeatable frame timing and visual comparisons.

## City buses

All operators share a procedural city bus body. Dan (with its subsidiaries),
Egged, Kavim, Metropoline, Electra Afikim and Superbus have artwork made from
photographs. Tnufa, Beit Shemesh Express, Nateev Express, Galim and United Tours
only have a white body with a company colour, not checked against a photograph. Cab fittings, fleet markings and badges
are approximations. Both yellow plates use fictional DEMO identifiers.
The route and destination still come from the live sign atlas. Full geometry
is used within 115 m (55 m on small screens or low quality). Nearby vehicles
share a periodically refreshed reflection probe at the closest bus. The probe
excludes the bus layer, draws one cube face at a time and fades between captures. Distant vehicles use the inexpensive box and kit.

The [Ministry of Transport fleet](https://data.gov.il/datasets/ministry_of_transport/bus_fleet/91d298ed-a260-4f93-9d50-d5e3c5b82ce1)
is published under the [Data.gov.il open data licence](https://data.gov.il/he/terms-of-use).
The 26 December 2026 snapshot in `bus-sizes.js` contains FNV-1a lookup keys
for the 418 articulated records of these operators, grouped by door count.
Lookup keys are for compact matching, not anonymization. The live vehicle
reference is never painted onto the vehicle. New or unmatched registrations
default to a rigid bus until the table is refreshed. No runtime registry call.
The snapshot includes 279 Dan, 99 Egged, 30 Metropoline and 10 Kavim vehicles.
No Electra Afikim articulated record was present.

The 18 m version keeps the driver's front bumper position. A 10.4 m body
pulls a 6 m rear section across a 1.6 m flexible connector. Each frame the
last axle position determines the trailer heading. Discontinuities reset
that history. The drivers reserve the full 18 m on the road, at crossings and
towards other buses, and private cars treat the rear section as a second body.

The geometry and canvas artwork in `bus-models.js` are original procedural work
for this project. [Three.js r160](https://github.com/mrdoob/three.js/blob/r160/LICENSE)
and its RoundedBoxGeometry and BufferGeometryUtils add-ons are MIT licensed.
No photos, scanned textures, extracted logos or third-party vehicle meshes are shipped.
The lettering and symbols are approximations. The following were visual references only.

- [12094 front](https://commons.wikimedia.org/wiki/File:%D7%90%D7%95%D7%98%D7%95%D7%91%D7%95%D7%A1_%D7%93%D7%9F_%D7%AA%D7%95%D7%A6%D7%A8%D7%AA_%D7%94%D7%99%D7%99%D7%92%D7%A8.jpg), [boarding side](https://commons.wikimedia.org/wiki/File:%D7%90%D7%95%D7%98%D7%95%D7%91%D7%95%D7%A1_%D7%93%D7%9F_%D7%97%D7%A9%D7%9E%D7%9C%D7%99_%D7%AA%D7%95%D7%A6%D7%A8%D7%AA_%D7%94%D7%99%D7%99%D7%92%D7%A8_%D7%94%D7%A1%D7%99%D7%A0%D7%99%D7%AA_%D7%91%D7%94%D7%A8%D7%9B%D7%91%D7%AA_%D7%94%D7%90%D7%A8%D7%92%D7%96_%D7%94%D7%99%D7%A9%D7%A8%D7%90%D7%9C%D7%99%D7%AA.jpg) and [door detail](https://commons.wikimedia.org/wiki/File:%D7%90%D7%95%D7%98%D7%95%D7%91%D7%95%D7%A1_%D7%93%D7%9F_%D7%97%D7%A9%D7%9E%D7%9C%D7%99_%D7%AA%D7%95%D7%A6%D7%A8%D7%AA_%D7%94%D7%99%D7%99%D7%92%D7%A8_%D7%94%D7%A1%D7%99%D7%A0%D7%99%D7%AA_%D7%91%D7%94%D7%A8%D7%9B%D7%91%D7%AA_%D7%94%D7%90%D7%A8%D7%92%D7%96_%D7%94%D7%99%D7%A9%D7%A8%D7%90%D7%9C%D7%99%D7%AA_.12248.jpg) by שהם אברהם.
- [Cab](https://commons.wikimedia.org/wiki/File:Dan_company_Line_7_bus_on_Weizman_Street_Tel_Aviv,_March_2024_01.jpg), [driver side](https://commons.wikimedia.org/wiki/File:Tel_Aviv_During_the_Iron_Swords_War,_March_2024_10.jpg) and [rear context on other Dan buses](https://commons.wikimedia.org/wiki/File:The_pilots_terminal,_March_2024_13.jpg) by Chenspec.
- [Egged](https://commons.wikimedia.org/wiki/File:Golden_Dragon_electric_bus.jpg) by Yb"a stone.
- [Kavim](https://commons.wikimedia.org/wiki/File:Higer_KLQ6121YA_Kavim_ilit.jpg) by Yb"a stone.
- [Metropoline](https://commons.wikimedia.org/wiki/File:Gree_Yinlong_161-30-704_of_Metropoline.jpg) by TomGoLeen.
- [Superbus](https://commons.wikimedia.org/wiki/File:Superbus_Golden_Dragon_electric_city_bus.jpg) by TomGoLeen.
- [Electra Afikim](https://commons.wikimedia.org/wiki/File:Electra-Afikim_buses_displaying_%22V%E2%80%99shavu_banim_l%E2%80%99gvulam%22_in_Ashdod,_12_October_2025.jpg) by מקף־עברי.

All eleven photographs are [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
[Higer dimensions](https://ae.higer.com/France/Products/info_itemid_9163.html)
and [Pandan configurations](https://www.pandan.co.il/models/) informed the scale
and door layout. The exact rear and door configuration of 12094 are unconfirmed.
The [public vehicle register](https://data.gov.il/he/datasets/ministry_of_transport/kli_rechev_ciburiim)
identifies the model from the plate, not the complete body specification.

### Mediterranean surface

`ocean.js` works out one seamless 256 × 256 picture at load: the slopes and
height of many small waves and a net of foam. The sea, the film on the wet
sand and the Yarkon share it. This is original procedural material and
requires no external texture, attribution or download.
The existing shoreline and exposure survey control the surf, and its sand
mask limits the wet film. Sun and sky colors follow the scene. Night glints
sample the existing local lamp field and approximate the distant skyline.
The ten-second wave cycle uses two unequal run-ups. The sand remembers
the preceding high-water mark analytically, without a history buffer.

### Life on the shore

The bathers (`bathers.bin`, `bathers_far.bin`) are modelled by
`scripts/make_bathers.mjs`, and the parasols, loungers, wicker chairs, boats,
reeds and stones by `beachkit.js` and `rocks.js`. All of it is original work
supplied with the code. The aerial photograph of August 2022 shows the band of
sand on which people sit and the rows of hired parasols; who sits where, the
boats on the Yarkon, the reeds and the lighting of landmarks at night
(`floodlight.js`) are typical, not surveyed.

### Street fleet

The cars on the street are published models by the people below, each marked
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) by its uploader.
The files came from [Objaverse](https://huggingface.co/datasets/allenai/objaverse),
a public research copy of Sketchfab models that keeps the author and licence
of each one. The licence is the uploader's statement; models that showed
signs of being copied from someone else were left out.

| Model | Author | Size on the map | Share |
| --- | --- | --- | ---: |
| [2015 Hyundai Tucson](https://sketchfab.com/3d-models/7674a3bd168a451daf73fc0a33d39589) | razor24 | 4.47 × 1.85 × 1.66 m | 16% |
| [Mazda CX-5](https://sketchfab.com/3d-models/0ca0354c7b2a41bbb84c835ff046e8e5) | tnnv | 4.55 × 1.84 × 1.67 m | 11% |
| [Kia Sportage (SL 2011-2014)](https://sketchfab.com/3d-models/f15205a444fb42f7a2ebf6765a36026a) | farhad.Guli | 4.44 × 1.85 × 1.64 m | 15% |
| [NISSAN MICRA](https://sketchfab.com/3d-models/66aa00a8fd2c44498d1541c399df3673) | Nissan France | 4.00 × 1.74 × 1.46 m | 10% |
| [2011 Hyundai i30 FD](https://sketchfab.com/3d-models/036a13aefc3f48c5ba996aa2361b429e) | D3NK | 4.30 × 1.77 × 1.48 m | 13% |
| [Skoda Octavia RS](https://sketchfab.com/3d-models/852ea89f86e647998b11b7eb9cac6f8a) | vershinin.nvkz | 4.68 × 1.81 × 1.45 m | 15% |
| [Kia Optima (K5)](https://sketchfab.com/3d-models/a50e6423aa49488bb1e6936979884748) | Savelliy 07 | 4.84 × 1.83 × 1.46 m | 6% |
| [Citroen C1](https://sketchfab.com/3d-models/334053c217c749c2ab12f664050c9435) | 3DDomino | 3.44 × 1.63 × 1.47 m | 9% |
| [Mercedes-Benz Sprinter](https://sketchfab.com/3d-models/152f62800be34652af0545487129ca2e) | Savelliy 07 | 5.91 × 1.99 × 2.50 m | 5% |

The Octavia is also the taxi (4 of its 15 percent). Shares are a plausible
Israeli mix, not a count. Badges are part of the models; their makers are not
connected to this project. Plates read 00-000-00, a number no car has.

**What was changed.** `scripts/build_cars.mjs` scales each model to the real
length, removes everything that cannot be seen from outside (cabin, engine,
inner shells), maps the materials to paint, metal, gloss, rubber, glass and
lamps, copies the best wheel to all four corners and thins the mesh. The body
may move by about a millimetre at most and keeps the source's shading, since a
small dent is what a glossy car shows first. The distant version has plain
drawn wheels and is the only one phones download. The settings of each car are
in `scripts/cars/`. The cabin behind the glass is drawn by the shader.

To rebuild, put the source files as `<name>.glb` in a folder and run
`CAR_SOURCES=<folder> node scripts/build_cars.mjs`, then
`npm run build:districts`. It needs local Chrome and the development
dependencies. Nothing of this runs in the map.

## Survey, materials and street details

The municipal building layer supplies footprints, base elevations, roof readings
and floor counts. The surrounding ground is a fitted height field. It does
not resolve individual steps or retaining walls. The fitting process rejects
implausible bases, smooths between buildings and constrains the coast. Most
house colours, room layouts, setback depths, roof equipment and parked-car
positions remain estimates.

### Rooftop observations

`roof-observations.bin` stores candidate solar water heaters interpreted from
73 municipal orthophoto tiles (`IView2Ortho2023`, August 2022, 12.5 cm per pixel).
The detector fits each building outline to the displaced roof in the image,
then searches for a dark rectangular collector with a bright cylinder on
its north side. Nearby rows give extra support to similar orientations.
The angle and centre are estimates. Shadows, skylights, white vents and
tile boundaries can all cause errors. The file contains only numeric
observations, with no aerial pixels.

To reproduce the table from local 4096 × 4096 JPEG tiles named `x_y.jpg`,
run from this directory with C++17, Python 3, Pillow and NumPy. Each tile
index specifies its southwest corner in 512 m units.

```sh
c++ -O3 -std=c++17 -dynamiclib -fPIC scripts/collectors.cpp -o /tmp/tlv-collectors.dylib
python3 scripts/collector_survey.py /path/to/aerial/tiles --library /tmp/tlv-collectors.dylib \
  --measurements /tmp/tlv-solar.json --plan roof-observations.bin
```

The THS1 records reference existing building indices. The map discards
candidates outside the final roof, on pitched roofs or in conflict with
other equipment. In this release, 4,827 placements on 2,352 roofs survived
those checks. Dimensions and construction are representative. Additional
units on unsurveyed roofs, stairs, cabling and utility rooms are inferred.
The same plan drives both phone and desktop. Equipment shares the vertical
offset of its supporting building, including across changes in detail.

### Street and building sources

The building observations in `osm-buildings.mjs` and ride alignments in
`luna-plan.mjs` use © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
The extracts and their derived data retain that licence. The import scripts
are `scripts/osm_observations.py` and `scripts/luna_routes.py`.
[The park](https://lunapark.co.il/attractions/%D7%92%D7%9C%D7%92%D7%9C-%D7%A2%D7%A0%D7%A7/),
[Anaconda](https://rcdb.com/1560.htm) and [Rakevet Harim](https://rcdb.com/9027.htm)
were used to identify rides. Rail heights between mapped points and the
individual supports are illustrative.

The street models are original geometry. Photographs were used as visual
references only. In particular, the stepped frames of [HaYarkon 29](https://project-tlv.info/buildings/hayarkon/%D7%A4%D7%A8%D7%95%D7%99%D7%A7%D7%98-%D7%94%D7%99%D7%A8%D7%A7%D7%95%D7%9F-29/),
the adjacent limestone core and the public square were checked against
Project TLV photographs and the [developer's description](https://www.rotemshani.com/portfolio/hayarkon-tlv/).
For [14–18 Geula](https://project-tlv.info/buildings/geula/14-18/) the two wings share a ground floor.
[Location 187](https://location187.co.il/) and [Klein Group](https://kleingrp.com/geula-14/)
describe the project. The shorter wing's height is estimated from its floor
count. The façade bands of [Beit Migdalor](https://project-tlv.info/buildings/ben-yehuda/1-3/) and the podium
profile are based on dated photographs. The model represents the completed
façade. The [Tel Aviv Religious Council](https://rabanut.co.il/synagogue/%D7%A9%D7%9C%D7%95%D7%A9-%D7%9E%D7%A8%D7%9B%D7%96-%D7%A8%D7%95%D7%97%D7%A0%D7%99-%D7%9E%D7%A7%D7%93%D7%A9-%D7%9E%D7%9C%D7%9A-2/) identifies the Shlush
synagogue on Amzaleg Street.

At Allenby 1 the [Opera Tower architects](https://m-y-s.com/Opera-Tower)
document the L-shaped terraces and the arcade. The main setbacks follow
OpenStreetMap building parts, including [way 491273220](https://www.openstreetmap.org/way/491273220).
The secondary flight, the open corners and the skylight are estimates.
The sea-facing bays and upper recesses of the [David Promenade
Residences](https://www.dpresidences.co.il/) and [hotel](https://www.kempinski.com/en/press-room/kempinski-hotels-debuts-in-tel-aviv)
use the municipal footprints and roof survey, with the [façade
contractor’s photos](https://www.rytz.ch/en/referenzen/david-promenade-residences)
as visual references. Balcony and equipment dimensions are estimates.

On Kaufmann Street the two podiums use separate height estimates. The
municipal tower heights, outlines and mapped pool boundaries are retained.
The stepped bays and deck equipment are interpretations of the 2023
orthophoto, the [David InterContinental pool](https://www.ihg.com/intercontinental/hotels/gb/en/tel-aviv/tlvha/hoteldetail/amenities)
and [south façade](https://commons.wikimedia.org/wiki/File:David_InterContinental_Tel_Aviv.jpg),
the [Dan Panorama deck](https://www.danhotels.com/TelAvivHotels/DanPanoramaTelAvivHotel)
and its [pool-facing](https://commons.wikimedia.org/wiki/File:Dan_Panorama_Hotel,_Tel_Aviv_(8).JPG)
and [street-facing](https://commons.wikimedia.org/wiki/File:Dan_Panorama_Hotel,_Tel_Aviv.JPG)
elevations. The lightwell, service markings, deck finishes and layout of the
chairs and palms are approximate. All geometry was generated locally.

Wikimedia Commons visual references include the following photographs.

- [Tel Aviv Cinematheque](https://commons.wikimedia.org/wiki/File:Tel_Aviv_Cinematheque_1.jpg), Yossipik, CC BY-SA 4.0
- [Shlush Synagogue](https://commons.wikimedia.org/wiki/File:99462_tel_aviv_slush_synagogue_PikiWiki_Israel.jpg), זלר זלמנסון, CC BY 2.5
- [Shlush Bridge](https://commons.wikimedia.org/wiki/File:99478_tel_aviv_shlush_bridge_PikiWiki_Israel.jpg), israel zeller ישראל זלר, CC BY 2.5
- [11 Ruhama Street](https://commons.wikimedia.org/wiki/File:PikiWiki_Israel_51630_houses_in_jaffa.jpg), שאולה הייטנר, CC BY 2.5
- [5 Pinsker Street](https://commons.wikimedia.org/wiki/File:5_Pinsker_St.jpg), Marsupium, CC0
- [Bograshov Street](https://commons.wikimedia.org/wiki/File:Bograshov_Street,_2019_(01).jpg), Bahnfrend, CC BY-SA 4.0
- [Haviva Reik Street](https://commons.wikimedia.org/wiki/File:Haviva_Reik_St,_Tel_Aviv.jpg), Dor Shabashewitz, CC BY 4.0
- [Ben Yehuda Street](https://commons.wikimedia.org/wiki/File:Ben_Yehuda_str.,_Tel_Aviv.JPG), David Shay, CC BY-SA 4.0
- [Jabotinsky Street](https://commons.wikimedia.org/wiki/File:TLVJaborinskiStr.jpg), Ori~, Public domain
- [Yefet Street](https://commons.wikimedia.org/wiki/File:Jeffett146.jpg), Ori~, Attribution
- [St Anthony's Church in Jaffa](https://commons.wikimedia.org/wiki/File:116125_jaffa_-_the_maronite_church_PikiWiki_Israel.jpg), שלמה רודד, CC BY 2.5
- [Nahalat Binyamin](https://commons.wikimedia.org/wiki/File:Mapillary_(_Kf6CKO6RhGSmp46uQVPvg)_(richlv)_2018-12-30_04H12M20S124.jpg), richlv, CC BY-SA 4.0

The locally stored street photographs can be checked with
`python3 scripts/wall_samples.py PATH_TO_REFERENCE_PHOTOS` with Pillow.
The script reads small wall patches. It does not export an image. Measured
RGB values include shadow and the camera's white balance. The diffuse
colours and the positions of shutters, ledges and conditioners are estimates.
At HaDolphin 18 the municipal mean and peak are 13.22 m and 15.82 m above
the local base. The frontage follows the photograph, with an estimated
eaves height of 12.91 m. On Haviva Reik the extra room occupies only part
of the low roof. The signal locations use OpenStreetMap control points.
Post locations and phase durations are inferred. The median beacon is
modelled from a 2010 photograph, and its current installation is unverified.


[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/),
[CC BY 2.5](https://creativecommons.org/licenses/by/2.5/),
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) and
[CC0](https://creativecommons.org/publicdomain/zero/1.0/).

The bus cab, moving instruments, saloon and rain effects are modelled for
this map. Seat layout, equipment and materials are representative. The
live setting uses the local solar position and the most recent available
weather. Glass and paint combine sky lighting with a local reflection
field. It approximates geometry beyond its range. On phones, reduced
geometry and lighting use a cheaper reflection path.


### Market and boulevard observations

The Carmel rooflines, stalls, wares, awnings and signs are original geometry and lettering. The HaCarmel path follows the street data. The arrangement and occupations of individual stalls, customers and opening times are illustrative. The entrance was compared with [Bahnfrend's 2019 view](https://commons.wikimedia.org/wiki/File:Carmel_Market,_2019_(01).jpg) (CC BY-SA 4.0).

For palm recognition, 408 distinct canopy records were matched by eye to radial crowns in the local municipal orthophotos (IView2Ortho2023, August 2022, 12.5 cm pixels). `palm-sightings.mjs` keeps the crown and original tree coordinates separately. Buildings and tall trees can lean in the imagery. A street correction takes priority at one of those records. `avenue-palms.mjs` refines 17 records at four locations and infers three additional trunks at Jabotinsky. These updates replace only inferred species, never a municipal or OpenStreetMap species observation. Source 7 means an interpretation. Form, size and trunk offsets remain estimates. The following street views helped distinguish silhouettes and spacing.
- [Eastern Fair by Shlomo Roded, July 2024](https://commons.wikimedia.org/wiki/File:115043_port_of_tel-aviv_-_eastern_fair_PikiWiki_Israel.jpg) (CC BY 2.5). The same photograph guided the shapes of the Hebrew Worker, bicycle rack and shop awnings.
- [Jabotinsky by Ori~, 2009](https://commons.wikimedia.org/wiki/File:TLVJaborinskiStr.jpg) (public domain)
- [Nordau, 2008](https://commons.wikimedia.org/wiki/File:Shderot_Nordau.jpg) (author credited as “me”, CC BY 3.0)
- [Ramat Aviv Gimel by Mikey641, 2016](https://commons.wikimedia.org/wiki/File:RamatAvivGimelM3.jpeg) (CC BY-SA 4.0)

No photograph or image texture from these comparisons is distributed in the scene.

The KKL and Beit Tsuri corner uses the surveyed outlines and floor counts of records 40117 and 44566. The total heights of 30.07 m and 39.38 m come from the municipal Simplex field. The highest point is assigned to roof plant. Balcony positions, recessed corners, joints, upper setbacks and the two stones on the fountain are interpretations of the Ramat Aviv photograph above and local orthophotos. The planted strips on KKL and Jabotinsky follow the visible beds fitted between the modelled kerbs. Individual plants are inferred.

### Port and Yarkon outlet

The quays, basin and the mouth of the Yarkon use the mapped water and pier polygons. The coastal height boundary follows both sides of the historic port. The basin still uses the scene's 2.4 m difference between street and sea. The depth at the river mouth, fit of the banks, wear at the waterline and mooring equipment are visual estimates. The outer breakwater follows OpenStreetMap ways [180350007](https://www.openstreetmap.org/way/180350007) and [180350009](https://www.openstreetmap.org/way/180350009). See [OpenStreetMap contributors and the ODbL](https://www.openstreetmap.org/copyright).

The 34 port halls and the Eastern Fair buildings in `port-halls.mjs` use the municipal building outlines. The height entries come from the Simplex survey, except for one retained building height. Locations of major roof divisions and approximations of slopes follow the municipal orthophoto. The cladding, skylights, awnings, parapets and positions of individual machines are interpreted. The timber folds at the play area follow the mapped sandpit. Their cross sections and the lamp fittings are estimates informed by the [architects' boardwalk photographs](https://mkarchitects.com/tel-aviv-port/). The Hebrew Worker monument uses the recorded eight-metre height and the Eastern Fair photograph credited above.

The pivot of the [historic crane](https://www.openstreetmap.org/node/8264333595) and the outline of the carousel (municipal building 37254) are mapped. The truss, hook, suspended light sculpture, miniature vehicles and ponies are original models. Their scale, mechanical motion, paint and lighting are interpretations based on the [port's crane photograph](https://www.namal.co.il/en/articles/the-crane-a-monument-to-history/) and [guide to attractions](https://www.namal.co.il/en/attractions-at-the-port/). These sources were used for visual comparison only.

### Local route and traffic data

Serve the directory locally. With the server on port 8891, run `node scripts/build_route_links.mjs 8891` after changing bus shapes or their road matching. It writes `route-links.bin`. Run `npm run build:trees` and then `npm run build:lanes -- 8891` after changing survey inputs, road clearances, the data release or the placement rules. Both Playwright tools use the local copy of Three.js.

The lane builder recomputes the street graph, validates each lane metre and tests junction curves. It writes `lane-plan.bin` after checking that the stopping areas, fault counts and ordered turn choices round trip. The app checks the survey identifier and link layout before using the file. Raise the format number in `lane-plan.mjs` if lane sampling or selection rules change. The driver still checks actual turn geometry on demand. Occupancy, traffic lights, temporary blockages and driver decisions remain live. Simulated road traffic is illustrative.

### Arterial traffic and the Ayalon

Run `npm run build:arteries -- 8891` after `npm run build:lanes -- 8891`. It samples the motorway, trunk, primary, secondary and ramp lanes, then decodes the packed paths and checks the tyre positions at one-metre intervals. `arteries.bin` supplies initial traffic while individual local drivers start up. These vehicles use the map's lanes and junction rules. Their density and paths are simulated. Their positions are independent of the live public transport feed. Use `bench/traffic-motion.mjs` for comparisons by vehicle ID, since visible-array positions change when vehicles enter or leave a view.

The channel uses the measured bank path and cross sections. The dry bed and narrow stream are interpretations of the 2022 municipal aerial. The wet width and colour respond to the scene's rain setting. This is a visual approximation with no flood gauge or hydrological forecast. The construction phase of the adjacent Vertical City site follows [Nadlan Center](https://www.nadlancenter.co.il/article/15538) and [Calcalist](https://www.calcalist.co.il/real-estate/article/sjmw4i7nfx). Temporary retaining structures, excavation depths, plant and vehicle positions are illustrative.

### Civic square and Eshkol works

The municipal and OpenStreetMap areas and the 2022 aerial define the square, City Hall basin and south garden. The public monument is tied to its furniture record. The geometry around the work zone follows the [NTA notice for Rabin station](https://www.nta.co.il/חדשות/עבודות-ליציקת-קירות-תחנת-רבין-ברחוב-אבן-גבירול-11226/) and the [earlier work-site description](https://www.ynetnews.com/article/hjgd0ss8bl). The ecological pool in earlier photos is absent from the later aerial. The temporary screens, shade locations and equipment are interpretations.

For Sde Dov, `scripts/sde_survey.py` reads an existing OpenStreetMap 0.6 JSON export covering 34.7764,32.1021 to 34.7889,32.1213. To regenerate the geographic observations run `python3 scripts/sde_survey.py /path/to/dov-osm.json --out sde-survey.mjs`. The observations are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The eighteen construction ways are unfinished street alignments. They do not add routes to the live street graph. The [preserved tower](https://www.jpost.com/israel-news/defense-ministry-finishes-clearing-sde-dov-airbase-617095) uses ways [1181766461](https://www.openstreetmap.org/way/1181766461) and [95099886](https://www.openstreetmap.org/way/95099886) on municipal record 28699. The tower's peak and the low wings use the municipal height fields. Glazing, lookout, railings and antennae are interpreted from [site photographs](https://sdedov.co.il/עבר-ועתיד-בשדה-דב-פארק-מסלול-הטיסה-ומגד/).

The [district map](https://sdedov.co.il/map/), [Eshkol parcel guide](https://sdedov.co.il/פרוייקטים-מתחם-אשכול/), [autumn construction log](https://sdedov.city/en/blog/construction-log-autumn-2026) and [November 2026 aerials](https://sdedov.co.il/לצד-ערימות-העפר-והדיגומים-מנהלת-פרויק/) inform the stages depicted on five active plots. Individual slab counts, shoring, truck tracks, cranes and stockpiles are estimates. The former runway classification is suppressed within four mapped works polygons. The permits remain in the source tables. All site geometry is generated locally.

### Coastal bluff and Rokach approaches

After rebuilding the coarse 112 m city spline, run `node scripts/build_spiegel.mjs /path/to/b513.json` followed by `node scripts/terrain_tiles.mjs`. The finer 16 m spline covers the coastal ridge at Spiegel and Independence gardens. It stores the additional elevation over the broad field with zero corrections on the lower promenade. Building minima provide indirect evidence of ground height. On 41 foundations excluded from the local fit by record number, median absolute error was 1.00 m and the 90th percentile 2.66 m. The coarse model uses the full municipal source. These figures describe the local refinement on the existing base, with no separate ground survey.

The Hilton assembly retains buildings 41307, 20829 and 20830, the 69.04 m main height, 15-storey count and the footprint of pool 1960. The wing heights, room recesses, canopy, roof equipment and terrace furniture use the 2022 aerial and [Gryffindor's 2013 view](https://commons.wikimedia.org/wiki/File:Hilton_Tel_Aviv.JPG) (CC BY-SA 3.0) for visual guidance. Low scrub, individual boulders and the exact line of the bank are inferred. The original control records are preserved.

The Rokach junction uses the surveyed lane axes, widths, control nodes and pedestrian paths. The width of the refuge, palms and planting are estimated using the 2022 municipal aerial and [Ori~'s 2009 road view](https://commons.wikimedia.org/wiki/File:RokaxBd.jpg) (public domain). Paint and turning arrows are reconstructed from the junction layout. All references in these sections were used for observation only. No third-party photograph, texture or model from these comparisons is shipped.
