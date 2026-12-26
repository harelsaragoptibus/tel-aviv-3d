# Streaming detailed geometry

The first detailed view used **17 of 195 building tiles**. Its attached scene geometry fell from 778 to 478 MiB. The wider Chrome memory measurement still exceeded the 500 MiB target before building construction finished.

## Memory

These are two fresh runs per build, with the baseline and candidate order reversed in the second pair. The baseline was `a51de7d`. Chrome 159.0.8154.113 ran on an Apple M4 Pro using ANGLE Metal. The [memory route](README.md#spatial-streaming-and-memory) used a 390 × 844 touch viewport at device scale factor 3, rendered at 1.5.

| Metric in MiB | Baseline runs | Streaming runs | Change in average |
| --- | ---: | ---: | ---: |
| Highest main-thread reading during loading | 2,480 / 2,578 | 1,776 / 1,795 | −29% |
| Highest reading including travel | 2,480 / 2,578 | 1,930 / 1,950 | −23% |
| Geometry attached at first detailed view | 778 / 778 | 478 / 478 | −39% |
| Retained V8 heap after travel and collection | 1,017 / 1,017 | 533 / 533 | −48% |
| Retained backing storage after collection | 1,022 / 1,022 | 735 / 735 | −28% |

The values measure overlapping parts of memory. The attached geometry reading alone cannot establish compliance with the 500 MiB budget. The experiment did not measure a physical iPhone or establish whether Safari still terminates the tab.

## What loads and when

Workers plan building bounds, roofs and fixtures in survey order. A wall mesh is built when its bounds intersect the camera or the sun's shadow volume. Keeping a 160 m margin for already resident tiles limits rebuilding at boundaries. The app keeps the original materials and picking order, releases geometry and picking ranges on eviction, and reuses each building's original seed.

Bridge tiles store four corners and a colour per quad. Street solids store one normal and colour per triangle. Both expand to the original vertex order when needed. Street construction uses paged columns and compacts indices in place. The road network, survey data, vegetation, simulation, compact source records and other city layers still span the city. A wide view can make many tiles resident at once. Streaming happens locally after downloading the survey.

| Close-up | Resident building tiles | Wall MiB | All attached geometry MiB |
| --- | ---: | ---: | ---: |
| Rothschild | 9 | 22.8 | 449.5 |
| Azrieli | 4 | 7.7 | 408.7 |
| Old Jaffa | 3 | 3.7 | 401.0 |
| Yarkon Park | 4 | 2.7 | 406.3 |
| Savidor | 5 | 7.1 | 414.2 |
| Rothschild again | 4 | 13.8 | 417.0 |

Both baseline runs kept all 195 tiles and 155 MiB of wall buffers throughout. Both streaming runs dropped all four final Rothschild tiles at Jaffa and rebuilt them for the return. All six images matched their baseline images exactly in both pairs.

The initial wall build runs on workers. During navigation the app rebuilds missing geometry synchronously to avoid holes and missing shadows in the current frame. The return jump took 60.6 and 63.7 ms versus 4.1 and 4.0 ms. Across all six jumps the slowest streaming step took 69.2 ms, compared with 429.1 and 51.0 ms for the two baseline runs. These are abrupt jumps measured through CPU submission, separate from continuous panning.

## Rendering

One fixed-camera run per profile, with 36 warm-up frames and 120 timed intervals per view at device scale factor 1. The overview, close-up, pan and night captures each had zero changed pixels on both profiles. City totals for roads, markings, stops and signals matched. So did the ordered fingerprint of 323,104 trees. A shorter worker-disabled smoke test also rendered all four views with matching inventory and tree fingerprint.

| Close-up metric | Touch before → after | Desktop before → after |
| --- | ---: | ---: |
| Average FPS | 60.03 → 60.00 | 60.02 → 60.03 |
| Frame p95 in ms | 18.1 → 18.3 | 18.3 → 18.3 |
| Mean CPU submission in ms | 3.50 → 3.46 | 6.34 → 4.94 |
| Draw calls | 447 → 434 | 735 → 721 |
| Triangles including shadows | 3,688,057 → 3,247,351 | 7,446,203 → 6,975,718 |

The average reached 60 FPS. Individual frames still exceeded 16.7 ms. The fixed-time benchmark excludes live transit, weather and external imagery. Pixel comparisons cover the tested cameras and lighting, including an evicted and rebuilt neighborhood.

## Loading and touch

The separate loading runs use device scale factor 1, a two-finger gesture every 450 ms and the first city draw with both street life and materials followed by an animation frame. The network profile shares 10 Mbit/s across requests with 50 ms of request latency. Run with `npm run bench -- --mobile --loading --full --pinch --network --out .bench/cold` and omit `--network` for loopback. Use fresh directories and the same harness for the baseline.

Two fresh touch runs per build. Load times are the means of each pair, p95 pools completed gestures and the longest gap is the maximum across both trials.

| Metric | Loopback before → after | 10 Mbit/s before → after |
| --- | ---: | ---: |
| Preview in seconds | 0.20 → 0.17 | 1.66 → 1.68 |
| Full detail in seconds | 9.43 → 8.34 | 23.06 → 21.98 |
| Pinch p95 in ms | 47.5 → 51.8 | 48.9 → 45.6 |
| Completed / missed | 41 / 0 → 36 / 1 | 96 / 0 → 91 / 0 |
| Longest gap in ms | 84.8 → 70.5 | 70.6 → 78.2 |

The streaming build took 7.95 and 8.74 seconds locally, and 21.84 and 22.12 seconds on the slower connection. At 23,333,203 transferred bytes the link alone takes at least 18.67 seconds. Meeting 10 seconds there requires reducing the initial payload. Local pinch p95 exceeded 50 ms and one scheduled move had no measured response before handoff.

Desktop wheel runs on loopback averaged 10.78 → 10.45 seconds to full detail. The final gap was 87 and 62 ms before, then 236 and 67 ms with streaming. Both streaming runs had one unfinished wheel probe at handoff, compared with zero before. A separate fixed-camera startup also had a longer first draw of 134 ms versus 57 ms. The desktop stall was intermittent. These tests do not isolate its cause.

## Remaining work

The first stage that exceeds the memory goal is laying out streets. It reached about 790 MiB in the first streaming trial, with the building and detail downloads overlapping it. For lower peaks, partition the street survey and its picking indices at build time, keeping triangle ordering and a border for crossing features. The street network and tree and transit records currently survive even after scene eviction. Moving them into separately requested spatial files would also reduce the initial transfer.

Recheck navigation to uncached tiles, desktop handoff and physical iPhone Safari before making a stability claim. The benchmark uses desktop Chrome for both profiles.
