# Peak memory during road and terrain initialization

The change reduced Chrome's mean sampled initialization peak by **177 MiB (11.6%)**, from 1,531 to 1,354 MiB. It retained 49.5 MiB less geometry in the opening scene. **The 500 MiB goal remains unmet.** This is a local candidate. No physical iPhone result is available.

## Memory

Values are MiB. The peak rows show three cold starts per browser with the range in parentheses.

| Measurement | Before | After |
| --- | ---: | ---: |
| Chrome initialization peak | 1,531 (1,463–1,598) | 1,354 (1,305–1,387) |
| Chrome peak including travel | 1,540 (1,488–1,598) | 1,354 (1,305–1,387) |
| macOS WebKit WebContent RSS peak | 2,902 (2,510–3,617) | 2,477 (2,454–2,506) |
| Opening scene geometry | 324.1 | 274.6 |
| Road, area and decoration geometry in that scene | 60.5 | 10.9 |
| Geometry on return to Rothschild | 239.8 | 190.0 |
| Chrome retained heap after travel | 515.6 | 504.7 |
| Chrome retained backing storage after travel | 499.2 | 440.8 |

WebKit's baseline included one unusually high run at 3,617 MiB. The median fell from 2,579 to 2,472 MiB (4.2%), a smaller gain than the 14.6% drop in the mean. The two lower baseline runs were close to the candidate. WebContent RSS was still near its high point when sampling ended. This is a startup measurement, and longer sessions may peak higher.

The geometry measurement counts only buffers attached to the world. The three surface categories together fell by 82%. An extra baseline run with the new per-category counter confirmed the breakdown and recorded a 1,541 MiB startup peak. That check is outside the three-run average.

### Where Chrome memory rises

| Loading phase | Mean peak before | Mean peak after |
| --- | ---: | ---: |
| Street layout | 426 | 376 |
| Buildings including the end of the pass | 732 | 637 |
| Trees | 838 | 714 |
| Street furniture and subsequent scene setup | 1,334 | 1,286 |
| Graphics preparation | 1,531 | 1,280 |

Each phase includes memory retained from previous phases. The highest phase varied between runs. The street phase is below 500 MiB, but the build crosses the budget during buildings. Two candidate runs peaked during graphics preparation and one during street furniture. The latter phase also includes setup of other scene layers. A phase name alone cannot identify the largest allocator.

The next measurement should separate building preparation, street objects, simulation setup and GPU staging inside these phases. The remaining resident road and area buffers are too small for further culling there alone to close the gap. Before treating this as a crash fix, repeat a cold opening, close zoom and neighborhood changes on the affected iPhone.

## Responsiveness

| Measurement | Before | After |
| --- | ---: | ---: |
| Mobile close-up FPS | 60.01 | 60.05 |
| Desktop close-up FPS | 59.97 | 60.00 |
| Mobile close-up p95 frame interval | 18.3 ms | 18.1 ms |
| Desktop close-up p95 frame interval | 18.3 ms | 18.4 ms |
| Mobile close-up draw calls | 437 | 392 |
| Mobile close-up triangles | 3,009,001 | 2,500,912 |
| Mobile close-up CPU callback | 3.13 ms | 3.74 ms |
| First draw after a jump, mean | 71.8 ms | 83.4 ms |
| Local detail after a jump, mean | 150.9 ms | 154.8 ms |

The tradeoff is more work on entry to a new area. The largest increase was the park jump, from 33.6 to 56.3 ms. Azrieli was the slowest destination at 114.4 ms on average, up from 100.9 ms. All six destinations kept the same resident building tile counts in the comparison.

### Touch during loading at 10 Mbps

| Measure | Default before | Default after | All models before | All models after |
| --- | ---: | ---: | ---: | ---: |
| Usable preview, mean | 1.56 s | 1.58 s | 1.57 s | 1.78 s |
| Detail ready, mean | 15.01 s | 15.72 s | 15.04 s | 15.58 s |
| Pinch p95 | 37.7 ms | 41.3 ms | 40.9 ms | 51.4 ms |
| Worst frame gap | 140.4 ms | 95.4 ms | 61.9 ms | 115.1 ms |
| Rendered / missed probes | 60 / 1 | 63 / 0 | 60 / 0 | 62 / 0 |

The default view met the input and loading gap goals, with a slower handoff. Forcing all models exceeded both targets. One all-model touch took 168 ms. The two modes ran separately, and the timing differences between them are within the observed run-to-run spread. Neither met the 10 s detail target. The all-model workload transferred 16.31 MB, which takes at least 13.04 s over this link before accounting for latency.

A prototype that stored trees in numeric slabs increased the worst tree-stage gap to 134 ms, so the final build keeps the previous tree representation. An early camera test also showed up to 159 ms of delay on handoff. The final build makes one extra cooperative pass if the camera moved while graphics were being prepared. The touch rows above use this pass. The stationary camera comparisons and memory runs did not exercise it. The memory peak under continuous input could differ from the stationary measurement.

## What changed

The previous build already generated ordinary street surfaces from district cells. This pass extends camera-based residency to raised roads, rail surfaces, crossings, painted curbs, bike lanes, parking markings and non-sea land cover.

- Each residual road triangle belongs to one 480 m cell. Its bounds include all three corners. The renderer merges active runs in survey order to keep overlapping paint and road picking consistent. It disposes the previous geometry and its lower beach copy together.
- Land cover uses 600 m cells sized by the full extent of their polygons. The renderer triangulates rings with holes when a cell enters the view, filters triangles that span self-touching outlines and releases the results on eviction. The sea keeps its specialized mesh.
- Station, park and fence geometry keeps box corners, primitive colors and face normals until the renderer needs the expanded triangles. The road pass releases its intersection index after painting arrows. Desktop keeps the crossing data until it has recorded where to lower 3D curbs.

This streams the **render geometry**. The browser still loads the survey rings, road centerlines and clipped surface records for local rebuilds and simulation. No additional district requests are required. The renderer still uses the original pixel ratio, materials, shadows and model distances.

## Visual and data checks

The comparisons require matching scene inventory, renderer settings and all 323,104 trees, including their picking references. The Chrome checks used fixed camera paths and simulation time.

| Comparison | Views | Changed pixels |
| --- | ---: | ---: |
| Mobile overview, close-up, pan and night | 4 | 0 |
| Desktop overview, close-up, pan and night | 4 | 0 |
| Mobile coast, bridges, night channel and river | 4 | 0 |
| Cold neighborhood visits including return | 6 per run | 0 |
| Missing district files versus normal mobile rendering | 4 | 0 |

All 56 tests passed. The desktop images caught an early version that cleared crossing data too soon. With the fix, both close-up and night matched. The district check matched 2,365,149 road triangles including their coordinates and applicable picking or paint attributes. The unit suite compared all 8,135 non-sea survey polygons against the previous Three.js triangulation and centroid filter. These checks cover the captured scenes and source data. Other views, especially on a physical iPhone, may differ.

## Test conditions

Both local builds used Git HEAD `a51de7d` plus uncommitted work. The baseline was a snapshot of the [simulation streaming build](simulation.md) before this pass. Tests ran on an Apple M4 Pro with Chrome 159 using Metal and Playwright WebKit 26.5 on macOS. All services and data were served locally with outside requests blocked. See [reproduction commands](README.md#road-and-terrain-initialization).

Each memory run used a fresh browser with a 390 × 844 touch viewport and device scale factor 3. The map caps the rendering ratio at 1.5. Both browsers used 10 Mbps shared across requests with 50 ms added latency. Chrome samples the main isolate during frames and cooperative yields. The counter can include external buffers and misses workers, GPU allocations and some short peaks. Retained values come from a separate collection after travel. Geometry, retained memory and peak measurements overlap and must not be added.

The WebKit sampler recorded the largest new Playwright WebContent process from navigation through one second after street life became available. This includes native process overhead and excludes separate GPU and network processes. The spread between runs matters. macOS RSS and iOS jetsam use different accounting, so these runs cannot establish whether the iPhone will still terminate the tab.

Chrome frame-rate tests ran separately, using 36 warm-up frames followed by 120 measured frames per standard view at scale 1. The four extra surface views used 40 measured frames. Mobile touch timing used two cold runs per mode with the network profile above. Pinch p95 pools rendered probes using the nearest rank. Missed inputs are counted separately. The all-model test forces close-range assets to load at overview distance and waits for textures and street life. Camera jumps are abrupt teleports, timed from the first synchronous update. They include more work than continuous panning.
