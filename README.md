# Tel Aviv in 3D

A browser map of all of Tel Aviv-Yafo in 3D, with live buses.

**Live site:** https://harelsaragoptibus.github.io/tel-aviv-3d/

## What it shows

- **Buildings.** Every building in the municipality's open GIS layer (45,490), each with its measured height (2019 survey), floor count and year built. Facades follow the building's era: early eclectic, International Style (White City), early statehood, 1970s–90s, contemporary, and high-rise glass. Buildings around the city edge come from OpenStreetMap.
  - **3D parts.** Where OpenStreetMap volunteers modelled a building in parts (stepped towers, drums, wings, with colours), those parts replace the single block. The measured municipal height still sets the scale.
  - **Landmarks.** Buildings people recognise get their real facade, drawn in code from photographs: the white window grid of the Azrieli towers, the diagrid of Landmark TLV, the banded Shalom Meir Tower and ToHa, the framed Matcal Tower with its landing pad, the Marganit mast, Azrieli Sarona, Meier on Rothschild, Moshe Aviv, Electra and the Alon towers. Also the concrete grid of City Hall, Habima and the Culture Palace, the Reading chimney and lighthouse, Jaffa's clock tower, St Peter's Church and the Hassan Bek minaret, the Dizengoff Square fountain, and some twenty more towers.
  - **Tel Aviv Port.** The wooden deck, the hangars with pitched roofs, the carousel and the breakwater.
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
  - While following, `V` switches to the driver's view: the road through the windscreen, a dashboard with speed, line and next stop, and drag to look around. `Esc` steps back outside.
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
| Cars (`mdl/cars.*`) | Original logo-free fleet by OpenAI Codex, see below | CC0 1.0 |
| People (`mdl/people.*`, `mdl/person*.webp`) | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) avatars; thinned, walk cycle stored per frame | MIT |

Cars and people are placed by rule, not from data: a car stands only on streets no bus route uses or in mapped car parks.
Facade details (balconies, shutters, air conditioners) follow the building's era and floor count; they are typical, not surveyed.

## Where the look comes from

| What | Source |
| --- | --- |
| Roof colours (`roofs.bin`, 72,368 of 79,807 buildings) and the ground tone (`ground.webp`, 4 m per pixel) | measured from the municipal aerial of August 2022 (GIS service `IView2Ortho2023`) |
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

Wall colours of ordinary buildings are typical for the building's era, not measured: no open source covers them.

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

`coast.js` generates a seeded 128 × 128 RGBA noise texture at runtime with
mipmaps for distant ripples. This is original procedural material supplied
with the code. It requires no external texture, attribution or download.
The existing shoreline and exposure survey control the surf, and its sand
mask limits the wet film. Sun and sky colors follow the scene. Night glints
sample the existing local lamp field and approximate the distant skyline.
The ten-second wave cycle uses two unequal run-ups. The sand remembers
the preceding high-water mark analytically, without a history buffer.

### Street fleet

[israeli-cars.js](israeli-cars.js) generates all fourteen original procedural models
authored by OpenAI Codex for this project. The geometry and materials of
every model are provided under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
No manufacturer emblems or real registration numbers appear on the meshes.
Names below identify the design references. The proposed sampling weights
draw on the [Israeli registration dataset](https://data.gov.il/datasets/ministry_of_transport/private-and-commercial-vehicles/053cea08-09bc-40ec-8f7a-156f0677aff3).
They are not observed Tel Aviv market shares. The workshop van preference
and local duplicate avoidance also affect the distribution.

Model dimensions in mm exclude mirrors and the taxi roof sign.
The links give reference specifications. Trim and market variants differ.

| Reference | Length | Width | Height | Wheelbase | Weight |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Toyota Corolla E210 sedan](https://www.toyota-guadeloupe.fr/beta/wp-content/uploads/2019/06/corolla_03_2019.pdf#page=39) | 4630 | 1780 | 1435 | 2700 | 15% |
| [Kia Picanto JA facelift](https://www.autostahl.com/wp-content/uploads/2021/05/Kia_Picanto_Preisliste_Modelljahr21_6.pdf#page=8) | 3595 | 1595 | 1485 | 2400 | 12% |
| [Hyundai i10 AC3](https://www.hyundai.news/newsroom/dam/eu/press-kits/20200113_the_i10/20200110_Technical_Data_i10.pdf#page=1) | 3670 | 1680 | 1480 | 2425 | 6% |
| [Hyundai i20 BC3](https://www.hyundai.news/newsroom/dam/eu/models/20210610_sop_i20_n_and_i20_n_line/hyundai-sop-i20-and-i20-n-line-tech-data.pdf#page=1) | 4040 | 1750 | 1450 | 2580 | 5% |
| [Mazda 3 BP sedan](https://xr793.com/wp-content/uploads/2023/04/2019-Mazda-Mazda3-Sedan-AUS.pdf#page=22) | 4660 | 1795 | 1440 | 2725 | 9% |
| [Škoda Octavia NX](https://cdn.skoda-storyboard.com/2020/07/TD-OCTAVIA-diesel-en.pdf#page=2) | 4689 | 1829 | 1470 | 2686 | 7% |
| [Kia Sportage QL facelift](https://cdn.modera.org/original/i/kia-baltic/Brochures/EE/kia_sportage_my19_product_brochure__13915_79671.pdf#page=25) | 4485 | 1855 | 1645 | 2670 | 10% |
| [Hyundai Tucson NX4](https://www.hyundai.news/newsroom/dam/eu/uk/20201211_tucson_prices_specifications/hyundai-uk-tucson-technical-data-1220.pdf#page=4) | 4500 | 1865 | 1650 | 2680 | 9% |
| [Toyota Yaris XP210](https://irp-cdn.multiscreensite.com/9d689d99/files/uploaded/EuroCarBody2020_Benchmark_Data_Toyota_Yaris_PDF.pdf#page=1) | 3940 | 1745 | 1500 | 2560 | 6% |
| [BYD Atto 3 (2022)](https://www.byd.com/material/byd-site/eu/product/atto3/BYD%20ATTO%203.pdf#page=5) | 4455 | 1875 | 1615 | 2720 | 5% |
| [Geely Geometry C](https://geely.co.il/wp-content/uploads/2025/01/Geometry-C-Workshop-Manual.pdf#page=58) | 4432 | 1833 | 1560 | 2700 | 5% |
| [Kia Niro DE facelift](https://www.kia.com/content/dam/kwcms/kme/ie/en/assets/contents/utilty/brochure/model-brochures/Niro-Family-Brochure-2020.pdf#page=12) | 4355 | 1805 | 1545 | 2700 | 3% |
| [Octavia NX taxi](https://cdn.skoda-storyboard.com/2020/07/TD-OCTAVIA-diesel-en.pdf#page=2) | 4689 | 1829 | 1470 | 2686 | 4% |
| [Citroën Berlingo K9 M](https://www.citroenvansales.com/wp-content/uploads/2024/03/Citroen-Berlingo-2019-Brochure-PV.pdf#page=44) | 4403 | 1848 | 1840 | 2785 | 4% |

To regenerate offline, run `node scripts/build_cars.mjs` with local Chrome
and the development dependencies installed, then `npm run build:districts`.
The script simplifies the meshes using meshoptimizer, packs the two levels
and generates a small colour atlas. Chrome encodes the WebP. Neither the
authoring module nor meshoptimizer loads in the map.

| Model | Shape references (Wikimedia Commons) |
| --- | --- |
| Toyota Corolla E210 European sedan, 2019 | [Side](https://commons.wikimedia.org/wiki/File:Toyota_Corolla_Monrepos_2019_IMG_1932.jpg) and [front quarter](https://commons.wikimedia.org/wiki/File:Toyota_Corolla_Limousine_Monrepos_2019_IMG_1908.jpg) by Alexander Migl, CC BY-SA 4.0 |
| BYD Atto 3, first generation, 2022–23 | [Front](https://commons.wikimedia.org/wiki/File:2024_BYD_Atto_3_Comfort.jpg) by Calreyn88 and [rear](https://commons.wikimedia.org/wiki/File:BYD_ATTO_3_in_Brisbane,_Australia,_2022,_06.jpg) by Kgbo, CC BY-SA 4.0 |

The photographs are visual references only. No photograph, third-party mesh
or external texture is bundled with the cars.

Outdoor review renders use [Urban Street 01](https://polyhaven.com/a/urban_street_01)
by Andreas Mischok via Poly Haven ([CC0](https://polyhaven.com/license))
for the background and reflections. The HDRI is only used outside the site.

On the map, nearby paint and glass sample the same local street reflection
as the buses. The renderer captures six directions over successive frames
after the focus settles. It blends between captures and fades to sky shading
at distance. This is an approximation shared by the block, so the alignment
of reflected objects is best near the focus. No HDRI is loaded by the site.
The normal and material code share four bytes per vertex, and moving copies
use one symmetric axle record per batch. The near mesh preserves extra trim
and running-light detail. The front and rear wheel openings use a shoulder profile scaled to the
available panel height to prevent the body folding over itself. Windscreen
wipers, faceted headlamp reflectors and diffusers are near-only details.
Both detail levels use the same underlying body profile.

Each passenger design and the van have their own section heights, roof
taper, bonnet crown, corner sweep, arch flare and rim proportions. The taxi
uses the Octavia body. Tyres use a revolved sidewall and shoulder with two
circumferential grooves at close range. Glass vertices store body width and
roof height in the existing UV pair (32,000 units per metre). The map
projects seats, headrests, a mirror and a steering wheel behind the glass
using the eye direction in cabin space. Phones use the simpler far-window
projection. Neither path needs a separate transparent cabin pass.

The outer shell is welded at the panel edges before either detail level
is simplified. Its simplifier also considers the surface normals so a
small change in geometry does not introduce a sharp bend in a reflection.
The wheel openings cut through the side profile. Their borders and the
underside are the only intentional openings in this shell.

The map uses original procedural optics in [car-details.js](car-details.js).
Negative signed material IDs identify the outer headlight lens (−1) and
four intake patterns (−2 through −5). Lens UVs span the full enclosure,
including the return around the fender. The shader shades projector cups,
flutes and a light guide under a local street reflection. The offline car generator
draws original upholstery, seams and headrests in the lower half of
`mdl/cars.webp`, under the same terms as the fleet. Near cabins project
front and side views onto two rows at different depths. The compact shader
skips those projections. These effects use no external images or additional
transparent draw passes.

The generator shapes the door skins, trim, fenders and lower bumper before
packing. It smooths normals on nearby faces with similar orientations.
The wheels retain their round profiles with single visible disc faces.
Parked and moving cars use the detailed mesh within 30 m of the map focus
on desktop. Phones retain the compact mesh.
