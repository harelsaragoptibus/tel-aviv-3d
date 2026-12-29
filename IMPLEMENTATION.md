# Implementation plan

Working plan for the improvements listed in the product plan. Each task has a status:
`todo`, `doing`, `done`, or `skipped` (with the reason). A feature ships only when real data supports it.

## Data pipeline

| Task | Status | Notes |
| --- | --- | --- |
| GTFS: routes in Tel Aviv (short/long name, agency, type) | done | `scripts/build_transit.py`; Open Bus `line_ref` equals GTFS `route_id`. 1,440 of 1,443 live trips matched in testing |
| GTFS: one shape per route, clipped to the city, simplified | done | routes without a shape (mostly trains) keep stop distances and use road routing |
| GTFS: stops with code, Hebrew and English names, route order | done | English names from `translations.txt` |
| English street names | done | municipal streets layer 940 (`shem_angli`), OSM `name:en` as fallback |
| Neighbourhood names for map labels | done | OSM `place=neighbourhood/suburb/quarter` |
| Search index (lines, stops, addresses, places) | done | built in the page from the loaded data; all 46,617 address points are searchable |

## Vehicles

| Task | Status | Notes |
| --- | --- | --- |
| Line-number labels above every vehicle (WebGL, constant size, declutter) | done | operator colour; clickable; a selected line keeps its labels at any distance |
| Follow the GTFS shape of the trip when available | done | forward-only projection on the shape; road-graph routing as fallback |
| Rubber-band correction instead of jumps | done | offset decays over a few seconds |
| Fade/scale in and out at trip start and end | done | |
| Light rail (Tevel) on the rails, ghosted underground | done | Red Line trains from the SIRI feed; translucent in the tunnel section |
| Light-rail model | done | five-section low-floor tram, 33 m: each section is its own piece placed along the track, so the train bends through curves; tapered cab, glazing band, doors, bellows, roof equipment, pantograph; the saloon is lit through the glazing at night |
| A bus never reverses | done | when its place on the road falls behind it (queue ahead, late correction) it waits where it stands; in a conflict the bus that gives way stays at its previous pose; a bus that waited drives faster to catch up instead of leaping |
| Headlights and tail lights at night | done | glow sprites, shown at dusk and night |
| LED sign alternates Hebrew and English | done | every 4.5 s |

## Camera and follow

| Task | Status | Notes |
| --- | --- | --- |
| Cinematic fly-to with an arc | done | |
| Click another bus while following switches smoothly | done | |
| Next / previous bus on the same line (`[` `]`) | done | |
| URL keeps camera, followed vehicle, language, layers | done | `#c=x,y,dist,az,pol&f=vehicle&t=time&l=lang` |
| Wider, higher follow camera for 33 m trains | done | |
| Following does not pin the view | done | rotating or zooming re-frames the vehicle; dragging the map away releases the camera while the vehicle stays selected and its panel open; the target button in the panel flies back to it |
| Driver's view while following (`V`) | done | camera at the driver's eye just ahead of the windscreen; drag to look around; cockpit overlay with speed, line and next stop; steps outside in the rail tunnel |

## Language

| Task | Status | Notes |
| --- | --- | --- |
| Hebrew and English UI with RTL/LTR layout | done | logical CSS properties; `L` switches |
| Data names in both languages | done | streets, stops, operators, destinations, styles |

## Search and panels

| Task | Status | Notes |
| --- | --- | --- |
| Unified search (`/`, Ctrl+K): lines, stops, addresses, places | done | Hebrew normalisation, keyboard navigation |
| Line view: route on the map, all its buses, bunching | done | |
| Stop panel: lines serving it, live buses on the way with ETA | done | ETA = distance along the route / recent speed; marked as an estimate |
| Vehicle panel: next stops with ETA | done | |
| Building highlight on selection | done | |

## City and atmosphere

| Task | Status | Notes |
| --- | --- | --- |
| Real sun position and a "now" mode | done | "now" is the default |
| Live weather from Open-Meteo (rain, clouds) | done | rain is streaks fixed in the world and wrapped around the camera in the shader, slanted by the live wind; it no longer follows the view |
| Night | done | every lit window is a room (back wall, ceiling, lamp, furniture, drawn curtains, a few televisions; offices cool and by floor; stair landings); fewer rooms lit late at night; a pool of light under every street lamp |
| Sea | done | turquoise shallows to deep blue by distance from the shore (10 m grid measured at load), slow swell, surf at the waterline |
| Bus speed by street (session average from live movement) | done | built from bus movement during the visit; Open Bus speed aggregation is too coarse (~14 km cells) |
| Neighbourhood labels when zoomed out | done | |

## UX

| Task | Status | Notes |
| --- | --- | --- |
| Compass (face north) and "my location" with nearest stops | done | |
| Share link and screenshot | done | |
| Keyboard shortcuts and a help overlay | done | |
| Guided tour | done | names each place as it flies there; follows a moving bus every third stop |

## Buildings: accuracy and looks

| Task | Status | Notes |
| --- | --- | --- |
| OSM 3D building parts (shape, min height, colour, glass) | done | `scripts/build_parts.py` -> `parts.json`, 1,021 parts; used only where they cover at least 55% of the surveyed footprint |
| Landmark facades from photographs | done | seven facade variants in the shader; 17 buildings found by their OpenStreetMap name; helipad and mast as extra geometry |
| Tower variety and crowns | done | four glass tints, three wall rhythms, set-back plant floor |
| Parapets, roof tones, balcony bays, window frames, sky-tinted glass | done | all in the facade shader plus a lowered roof polygon |
| Tel Aviv Port: wooden deck, hangars with pitched roofs, carousel | done | deck = the plaza and pier areas inside the port; hangars = the large low sheds there |
| More landmarks (about 45 buildings in all) | done | an eighth facade variant (concrete grid); chimney, lighthouse, bell tower, minaret, spire and fountain as extra geometry |
| Sea drawn over the coarse municipal bathing zones; triangles outside an area's outline dropped; scanline sea underlay | done | fixed a sand-coloured wedge over the water off the port |
| Marina and Jaffa Port boats, beach parasols and lifeguard towers, lake boats, the Luna Park wheel | done | placed by rule on real areas (marina basin, sea behind the Jaffa breakwater, named OSM beaches); not individual real objects |
| Bloomfield Stadium | done | the surveyed solid block is not drawn; in its place an open bowl on the real outline: two tiers of seats round the real pitch rectangle, box level between them, white cladding, one continuous roof ring open above the pitch, marked pitch and goals. Seat colours and roof heights are estimates |
| Tiled hip roofs | done | 318 buildings tagged in OSM (`roofs.json`) plus small pre-1931 houses; near-rectangular footprints only |
| Domes, elevated interchanges, Rabin and Habima squares, HaTachana, boulevard kiosks | todo | next candidates |

Facades are drawn in code from what photographs show; no imagery or third-party 3D model is copied.

## Street-level realism

| Task | Status | Notes |
| --- | --- | --- |
| Code split | done | `index.html` (markup), `style.css`, `app.js` (the city), `near.js` (detail built only around the viewer) |
| Sky, light and tone | done | gradient sky dome with the sun's disc and glow, stars at night; ACES filmic tone mapping; warmer, stronger sun against a cooler sky fill; the shadow map tightens to 140 m when close |
| Ground surfaces | done | world-space shader detail per surface: asphalt aggregate, patches and sealed cracks, interlocking pavers, slabs, grass, sand, gravel, worn road paint; anti-aliased by screen footprint |
| Kerbs | done | a kerb-stone strip and a dark kerb face along ordinary streets; a crossing street's asphalt covers them at junctions |
| Facade depth | done | parallax in the facade shader: glass set 22 cm in with jambs, sill and lintel; balconies with a back wall 1.1 to 1.25 m in, ceiling and side walls; shop windows 45 cm in; open ground floors on columns with a back wall, soffit and paving |
| Facade detail | done | aluminium frames and sash mullions, curtains behind some panes, slab joints, bay-to-bay plaster tone, rain streaks, muted shop fascias with a lettering block, awnings |
| Trees near the viewer | done | within 150 m (75 m on phones) the low stand-in is swapped for a full tree: noise-shaped crown masses inside the same radius, trunk with root flare and limbs, palms with arched fronds, leaf mottling, light sway |
| Street furniture | done | lamp posts with arm and head within 260 m; three-lens signal heads with visors and a pedestrian head, moved off the asphalt; a slimmer glass bus shelter with bench and advert panel |
| Phones | done | lighter shadow map and near radius on small or touch screens; the drawing resolution steps down when frames run slow and back up when there is room |
| Parked cars | removed | tried and taken out: the models did not look real enough to help |
| Bus model | done | liveries at 128 px per metre: doors on the right side only, glazing with pillars and vents, wheel arches, lamps, grille, number plate; wheels, bumpers, mirrors and the roof air-conditioning pod as shared geometry |
| Nothing stands where it cannot | done | footprints on the carriageway (250) and the survey's own bus-shelter boxes (200) are not drawn; a tree whose trunk is in a building or whose crown cannot fit beside a wall is dropped or drawn smaller; shelters, signals, lamp posts, benches and bike docks must stand on open pavement, clear of buildings of any height, roads, trees and each other |
| No-go ground | done | no tree, lamp post, signal, shelter or bench in water, on a sports pitch or on the rails (1,482 trees dropped); no unnamed building in a pond, fountain or pool, no hut on a pitch, no floodlight mast drawn as a pillar (550 footprints); beach parasols on sand only; the Ayalon is a concrete channel, not a blue river |
| Scanned materials | done | `look.js`: 15 Poly Haven materials as texture arrays (6.6 MB desktop, 1.5 MB phones); each adds grain and relief, the surface keeps its own colour |
| Light from the sky | done | desktop: physically based shading, reflections from the drawn sky with clouds, contact shadows from depth; phones keep the cheaper shading |
| Solid facades near the viewer | done | `facades.js`: balconies, railings, window frames, shutter boxes, air conditioners, awnings, planters, drainpipes within 150 m (55 m on phones), set on the openings the wall shader draws |
| Leaves and bark | done | crowns of leaf sprays cut from a drawn sheet, scanned bark, within 300 m |
| Parked cars and people | done | `streetlife.js`: ten car models, eight walkers with a recorded walk. Audit over 256 places: 27,747 cars, none in a bus's way over 21,760 bus samples, no walker in a building or on the road |
| Real roof colours and tiled roofs | done | `roofs.bin`: sRGB and kind (tiled, planted, blue) per building; hipped roofs only where the aerial shows tiles |
| Roofs as they are used | done | `rooftops.js`: heaters on stands facing south, stair houses with door, slab and vents for the whole town; within 640 m of the viewer pipes, vents, condensers, aerials, dishes, pergolas, washing lines, pots and copings, by age and use of the house. Positions are invented (hash), not surveyed. `roof-skin.js`: sheeting, whitewash, patches and stains along each house's own walls, clay tiles in rows down each slope, distance haze |
| Line numbers over vehicles | done | none at street level or through houses; from the air only near ones, few and apart; a chosen line or vehicle keeps them all |
| Heights rebuilt | done | the 2019 field is the highest point over a footprint (trees, aerials); roofs now follow mean height and storeys. 20,617 buildings came down by more than 3 m; podiums split from their towers (`towers.json`) |
| Real shop names | done | `shops.js`: 4,900 names, one text atlas for the nearest 160 |
| Shop fronts by trade | done | `fronts.js`: a plan per wall bay (one byte in a small texture), eleven rooms behind the glass, a market stall front and rolled shutters in the wall shader; the covered walks of Ibn Gabirol; main entrances of towers, hospitals, malls and offices |
| Pools and ponds | done | `water.js`: dark lily ponds, fountains, swimming pools, planted beds |
| Real tree cover | done | 258,038 trees; distant tiles draw an even sample |
| Data files carry a date in the URL | rule | change `?d=` in `app.js` whenever a data file changes |
| Landmark TLV, Sarona, Azrieli | done | `kirya.js` (Landmark and its square), `kirya_sarona.js` (Templer houses, sails, lanes, market, towers around), `kirya_azrieli.js` (mall, bridges, station, Azrieli Sarona, Marganit), `kirya_kit.js` (furniture), `kirya_data.js` (all measurements); small parts are drawn only within about 300 m |
| Entrances and ground floors | done | `entrances.js`: a door per address on the wall that faces its street, number plate, stair windows above; 6,030 houses really stand on pillars; the wall shader gets the door bays in `aDoor` |
| Front yards | done | paths, hedges, walls, bins, racks and drives inside each land plot, built only around the viewer |
| Listed houses | done | `listed.js`; `paint`, `plain` (edges whose openings are built as geometry), `make` |
| Towers and streets of the Sarona block | done | `kirya_towers.js` (HaArba'a, Millennium, HaTichon, Platinum and their podium, Da Vinci and its court, the hotel, Matcal), `kirya_street.js` (HaArba'a Street, Cinematheque, HaShalom station, platforms, overhead line, wall of the Kirya); these buildings have empty `vols` and are drawn whole |
| Still plain | todo | moving cars, landmark towers up close, shop interiors |

### Static scene audit

`window.__city.sceneAudit()` counts every shelter, signal, lamp post, bench, tree and building that stands somewhere
impossible (inside a building, on the asphalt, inside a shelter, on top of another, in water, on a pitch, on the rails).
Last run: zero in 25 of 26 checks, over 2,267 shelters, 1,317 signals, 51,355 lamp posts and 770 benches. The one
non-zero check lists 4 low buildings over a track; the one looked at is a station.

## Photographic view

| Task | Status | Notes |
| --- | --- | --- |
| Load Google Photorealistic 3D Tiles through Cesium ion, only on request | done | `3d-tiles-renderer` 0.3.46 (the last line that supports three r160), imported dynamically; one quota session per first switch-on in a visit |
| Lay the tiles exactly on the map | done | rigid east-north-up frame at the map origin plus a least-squares cubic correction in the vertex shader (the map is equirectangular); fit error under 0.01 mm over the city; checked against the building footprints from straight above |
| Use the tiles as ground | done | for Israel the set has satellite imagery on terrain and no 3D mesh (measured: flat height profile across a street, leaf tiles at 4 m geometric error), so tiles are flattened to the map plane and painted in ground order under the drawn city |
| Photograph on the roofs | done | the tiles are rendered straight down into a 4096 px texture around the view (2048 px on phones) and the building shader samples it on roof faces |
| Fade to the drawn ground near the street | done | full photograph beyond 760 m camera distance, none below 380 m; nothing is fetched while none is shown |
| Time of day | done | night darkens and cools the imagery, a low sun warms it |
| Attribution, loading and failure notes | done | Google logo and data credits from the tiles, Cesium ion link; the view switches itself off if the tile set does not arrive in 20 s |
| Vehicles | unchanged | vehicles keep the positions and rules below in both views |

Not possible with this source: photographed 3D buildings and street-level detail. Google publishes no 3D mesh for Israel.

## Where a vehicle may be drawn

A vehicle is drawn only in a pose that passes every rule below; otherwise it keeps its last valid pose, or is not drawn.

| Rule | How |
| --- | --- |
| Whole body on the drawn asphalt | GTFS shapes are snapped to road centrelines; the lane offset is measured from the asphalt under the bus and clamped to its edge; ten outline points are tested each frame (`bodyFits`) |
| Never inside a building | the same outline points against building footprints; trains (33 m) are tested too and not drawn under or through a building |
| Never through a tree | trees within 0.8 m of the asphalt are not drawn; a low crown is drawn smaller or taller so it does not reach over the carriageway; trunk clearance is part of `bodyFits` |
| Never on another vehicle | a final pass on each frame's poses: the vehicle that should give way steps back along its own path; buses give way to trains |
| A queue bends with the street | the setback follows the ride's path instead of a straight line |
| No pops, no shrinking | the drawn pose glides to the fitted pose through valid poses only; vehicles are always full size |
| Follow camera | always flies in to the front of the vehicle; never inside a building or a tree crown |

### Collision audit

`window.__city.replay(url, startMin)` loads a recorded SIRI snapshot through the same ingest code as the live feed, and
`window.__city.audit(seconds, every)` simulates traffic and tests every drawn vehicle on every sampled frame.
It also counts every bus that moved against its own heading (`reversed`) or leapt more than 25 m in a frame (`jumped`).
Last run: every frame, about 1.53 million bus-frames, zero in every column (off asphalt, in building, trunk, crown,
bus on bus, bus on train, train in building, reversed), and 8 leaps.
Record a snapshot with the Open Bus `siri_vehicle_locations` query into `.audit/fixture.json` (not committed).

## What is drawn, and how much of it

- `occlusion.mjs`: after each picture the card is asked, with an invisible box per batch, whether anything of the batch could be seen. What stands behind the houses leaves the next pictures, never the shadow maps. Off with `?gfx=` without `hide`, or `__city.gfx.set({ hide: 0 })`.
- `casters.mjs`: shadow maps are drawn from lighter bodies (cars, grown trees) and without what stands too far off for the fine map. A new heavy model should name its lighter one with `shadowShape`.
- `pace.mjs` and `governor` in `frame-pacing.mjs`: seven levels of detail that hold 60 pictures a second. Pictures and measurements on a busy machine need `pace=0` in the address (`?pace=0` or `#...&pace=0`), which holds full detail.
- `turns.mjs`: layers that follow the viewer build new houses in small turns, the nearest first.
- `tick()` of `preview.js` gives loading work about 5 ms after each picture once the city runs. As a background task it waited for idle time that never came.

## Not possible with available data (for now)

- Israel Railways trains: not in the SIRI bus feed. Timetable-only trains were left out because the map shows live data only.
- Trip planning: no open journey-planner API for Israel; link out instead.
- Feed delay under ~5 minutes: needs registered direct access to MOT SIRI.
- Shared cache in front of Open Bus: needs a hosting account (e.g. Cloudflare).
