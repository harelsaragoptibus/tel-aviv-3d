# Streaming street simulation assets

## Stability findings

The test used the [neighborhood streaming build](neighborhoods.md) as the baseline. Both local trees share Git HEAD `a51de7d`. The goal is a peak below 500 MiB through startup and travel. The current build still exceeds that budget.

The default map keeps the traffic simulation, collision queries and pedestrian clocks available. It starts loading cars and people within 650 m of the target, ahead of the original 420 m draw distance. Close initial views and zooms during preview request data while the rest of the city loads. Cars and people become visible independently as their shaders and textures finish. After eight seconds beyond 800 m the renderer releases these buffers, materials and 25 textures. The simulation keeps its instance state. The two distances reduce repeated loads near the visibility boundary.

The original mobile path has no moving car traffic and uses only the second car mesh for parking. Its separate file is 285,455 bytes versus 895,734 bytes for the full pack. Tests compare every selected mesh byte with the original. Desktop still loads both levels of detail. Model loading retains every pedestrian, texture, pose and animation frame. Texture preparation reuses a single scratch canvas and releases decoded bitmaps.

The old collision grid reserved 87.9 MiB for half-meter cells across street, underpass and bridge elevations. The new grid allocates 8 m squares on writes, expires empty pages and preserves reservations made by pedestrians. Reading a free cell allocates nothing. The grid starts empty on mobile. The diagnostic `traffic.own` getter materializes a dense snapshot only when inspected.

## Live street-level approach

The [live test](README.md#simulation-streaming) ran in fresh desktop Chrome 159 and Playwright WebKit 26.5 browsers on an Apple M4 Pro, with a 390 × 844 touch viewport, device scale factor 3, adaptive rendering and a shared 10 Mbps link with 50 ms added latency. It used normal animation time. Each browser visited Rothschild, Azrieli and Jaffa, zoomed out for nine seconds, then returned to Rothschild. One run per build per browser. No tested session crashed or lost its WebGL context. Neither engine reproduced the reported iPhone failure on the baseline.

| Live route | Chrome before | Chrome after | WebKit before | WebKit after |
| --- | ---: | ---: | ---: | ---: |
| First close-up ready | 184 ms | 3,513 ms | 821 ms | 3,536 ms |
| Longest interval during first visit | 68 ms | 69 ms | 449 ms | 86 ms |
| Longest interval on route | 329 ms | 347 ms | 619 ms | 481 ms |
| Textures after zooming out | 90 | 65 | 90 | 65 |
| Return ready | 28 ms | 2,176 ms | 77 ms | 2,197 ms |

The first cold jump requested 3,774,179 bytes. The app continued rendering, with cars and people missing until the corresponding assets arrived. Readiness includes both groups, local data and visible parked cars at Rothschild. The largest hitch was the abrupt move to the wide view. Both return trips restored 90 textures and the original count of 29 parked cars. Playwright request interception can disable HTTP caching. Both browsers transferred 2,388,847 bytes again on return, so a real cache hit may behave differently.


## Visual parity and frame pacing

Chrome rendered four fixed views on touch and desktop after warming the active models. Every pixel matched, with identical draw calls, visible triangles and shadow triangles. City inventory and tree fingerprints also matched. Six high-density travel views, including the return visit, matched the earlier build. The deterministic route pauses simulation time during a model download. The live test above measures the real wait with the app running.

| Close-up, 120 measured frames | Previous | On demand |
| --- | ---: | ---: |
| Touch FPS | 60.02 | 60.00 |
| Touch p95 frame time | 18.3 ms | 18.4 ms |
| Touch mean CPU per frame | 2.97 ms | 3.24 ms |
| Desktop FPS | 60.03 | 59.99 |
| Desktop p95 frame time | 18.3 ms | 18.3 ms |

## Memory measurement

Chrome's precise main-isolate samples include some external allocations and can miss short peaks. Each cold route sampled throughout loading and travel, including the first model download. The retained measurements use forced collection once after the route. Attached geometry, retained storage and sampled peaks overlap. No metric here measures total iOS process or GPU memory.

| MiB, 10 Mbps cold route | Previous, two trials | On demand, three trials |
| --- | ---: | ---: |
| Startup peak | 1,548 / 1,585 | 1,562 / 1,560 / 1,434 |
| Peak through return | 1,548 / 1,650 | 1,562 / 1,560 / 1,629 |
| Retained heap | 516 | 516 |
| Retained backing storage | 596.6 | 499.2 |
| Attached geometry in opening view | 330.1 | 324.1 |
| Attached geometry at Rothschild | 281.4 | 277.2 |

Retained backing storage fell 97.4 MiB (16.3%). The mean route peak changed from 1,599 to 1,583 MiB, about 1%. The ranges overlap. This is insufficient evidence of a reliable peak improvement. Even the retained heap alone is over the 500 MiB target. The next investigation should measure the city-wide object graphs and geometry retained through graphics preparation on a physical device.

## Cold loading and input

Each test used a fresh Chrome session, 10 Mbps shared bandwidth, 50 ms added latency and 390 × 844 touch input at device scale factor 1. One baseline run per mode. Overview reports the actual city handoff. The full test explicitly requests models during preview and waits for materials and both model groups. This keeps the old readiness requirement even though the opening camera does not show street life.

| Test | Preview | Handoff or all models ready | Transfer | Pinch p95 pooled | Worst gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Previous overview | 1.54 s | 15.12 s | 16.84 MB | 28.8 ms | 54.5 ms |
| On-demand overview, three trials | 1.56 s median | 15.06 s median | 12.46 MB | 40.1 ms | 143.2 ms |
| Previous full | 1.59 s | 15.31 s | 16.84 MB | 53.2 ms | 71.7 ms |
| On-demand full, two trials | 1.60 s median | 15.27 s median | 16.30 MB | 41.7 ms | 135.4 ms |

No missed inputs. The overview saved 26% of transferred bytes. Its three worst gaps were 143.2, 57.5 and 134.8 ms. The two longer gaps occurred at handoff. Individual full runs had pinch p95 of 41.1 and 52.3 ms. The loading stall and pinch goals were not consistently met. Results do not establish stability on a physical iPhone.

All 49 unit tests passed, including the traffic grid comparison against dense arrays and the residency and eviction tests. The district verification also reproduced 2,365,149 road triangles.
