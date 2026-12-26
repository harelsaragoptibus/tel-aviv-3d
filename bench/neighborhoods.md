# On-demand building and street detail

## What the city keeps

Routing, parking, collision tests, building selection and pedestrian destinations need access to the whole city. The global survey still includes building footprints and attributes, 5,685 building facts, 50,100 door records, lamp positions and street furniture placement inputs. The wall planner sends the worker the fields needed for bounds, heights and rooftop fixtures. It creates facade and door rendering inputs when a building becomes visible.

The build separates 21,452 plot outlines and 931 street barriers into 131 files on a 960 m grid. A feature crossing a boundary appears in every intersecting bounding box. The loader joins the files by original survey ID in source order. It fetches a 300 m margin within 650 m of the target, covering the 135 m rendering radius and neighboring placement cells. It keeps serving the previous data while that still covers the visible area, discards obsolete replies and retains up to 12 tiles for revisits. The original entrance survey provides recovery for missing files. Run `npm run build:districts` after changing the source data and `npm run check:districts` to verify it.

Street furniture placement now records scalar transforms. The renderer creates matrices and kit geometry on demand. For pitched roofs and Kirya landmarks, the view and shadow frusta determine which pages need expanded vertex buffers. Kirya retains positions and one color per triangle. The height correction runs on a fresh copy each time a page returns. Offscreen placement records, landmark source triangles, tree data and simulation assets still occupy memory.

## Benchmark protocol

The baseline is the local working tree immediately after the [district file work](districts.md), before this change. Both share Git HEAD `a51de7d`. The [benchmark commands](README.md#on-demand-building-and-street-detail) use headless Chrome 159.0.8154.113 with ANGLE Metal on an Apple M4 Pro. A fresh browser serves local assets with live services blocked. Mobile runs use a 390 × 844 touch viewport. The cold link shares 10 Mbps with 50 ms added latency.

Timing runs use device scale factor 1. Full detail includes materials and street life for the opening view. At the opening zoom there are no visible plot fences. The separate travel test includes the cost of requesting neighborhood files after zooming in. Fixed views start timing after the neighborhood is ready and 36 warm-up frames have run.

Memory runs use device scale factor 3 with rendering capped at 1.5. The peak is the largest observed Chrome main-isolate memory sample through loading and the six-stop route. GC timing can substantially change it. Retained heap and backing storage are measured after collection only at the end. Attached geometry overlaps these measures. The figures exclude a complete accounting of worker, GPU and process memory. They cannot establish iPhone Safari stability.

## Transfer and cold start

The original entrance pair used 875,180 bytes on the link. Its replacement used 326,099 bytes in the opening view, a 63% reduction. All cold-start transfers together fell from 17,381,616 to 16,836,385 bytes, a 3.1% reduction. At 10 Mbps the latter requires at least 13.47 seconds just to transfer. A ten-second budget permits 12.50 MB at most, leaving a gap of 4.34 MB even with perfect overlap. The people, pose and car files, building footprints, tree survey and transit feed are still city-wide.

| 10 Mbps cold start | Previous | On demand |
| --- | ---: | ---: |
| Preview, median | 1.57 s | 1.54 s |
| Full detail, all three trials | 16.84 / 16.74 / 16.38 s | 15.27 / 15.40 / 15.24 s |
| Full detail, median | 16.74 s | 15.27 s |
| Pinch p95, pooled | 48.3 ms | 47.4 ms |
| Completed / missed inputs | 101 / 0 | 93 / 0 |
| Worst loading frame gap | 77.0 ms | 70.6 ms |

The median full-detail time improved 8.8%. Pooled pinch p95 was under 50 ms. Individual runs varied from 38.3 to 59.9 ms before and 44.3 to 65.2 ms after.

## Memory without network shaping

Two runs per build. Values in MiB are sampled peaks except where noted.

| Metric | Previous | On demand |
| --- | ---: | ---: |
| Street furniture phase | 1,489 / 1,474 | 1,373 / 1,357 |
| Through startup | 1,689 / 1,674 | 1,403 / 1,414 |
| Through return visit | 1,846 / 1,832 | 1,576 / 1,600 |
| Attached geometry at opening | 395 | 330 |
| Attached geometry at Rothschild | 366 | 281 |
| Retained heap after GC | 532 | 516 |
| Retained backing storage after GC | 661 | 597 |

Mean route peak fell 13.6%, from 1,839 to 1,588 MiB. Building preparation alone still crossed 500 MiB in both builds. The longest synchronous camera jump rose from 79.3 to 97.6 ms. An earlier development run saw a 641 ms jump to Jaffa. It did not recur in these two final runs.

## Rendering

| Fixed view | Previous FPS | On demand FPS | Previous p95 interval | On demand p95 interval |
| --- | ---: | ---: | ---: | ---: |
| Touch close-up | 60.02 | 60.01 | 18.0 ms | 18.2 ms |
| Desktop close-up | 60.02 | 60.00 | 18.2 ms | 18.3 ms |
| Touch pan | 59.98 | 60.05 | 18.2 ms | 18.5 ms |
| Desktop pan | 59.50 | 60.04 | 23.1 ms | 19.4 ms |

Each fixed view covers 120 measured frames. Touch close-up CPU time fell from 3.44 to 3.12 ms per frame. The changed batch boundaries added six calls in that view. The four fixed views on each viewport and six high-density route images, including a return visit, were pixel-identical to the earlier build. City inventory and the placement and appearance fingerprints of 323,104 trees matched. These comparisons test settled views. A sudden jump can still show the destination before all its fences and yards arrive.

The recovery test served empty responses for district files. All four touch views still matched the pre-change images. Unit tests reassemble the entire plot and barrier survey, check the raw door and fact records, exercise prefetch, stale responses and recovery, and compare rebuilt roof and landmark geometry.

## Travel at 10 Mbps

Each location was reached by an instantaneous jump. These are deliberately harder transitions than moving across a neighborhood with the 100 m prefetch margin. The timer includes the wait for a visible entrance pass and the next animation callback, independent of the fixed-view FPS measurement.

| Median time to local detail | Previous | On demand | Additional tile bytes |
| --- | ---: | ---: | ---: |
| Rothschild | 167.3 ms | 252.5 ms | 52,526 |
| Azrieli | 136.4 ms | 172.2 ms | 14,774 |
| Jaffa | 136.9 ms | 139.7 ms | 37,047 |
| Park | 100.9 ms | 100.0 ms | 14,635 |
| Savidor | 132.6 ms | 133.4 ms | 4,125 |
| Rothschild return | 134.9 ms | 142.4 ms | 0 |

All three routes transferred 123,107 extra bytes each. The maximum interval across jumps rose from 82.7 to 108.5 ms. Azrieli exceeded 100 ms in two runs. The 252.5 ms first-visit wait at Rothschild spans multiple frames. The screenshot at each stop matched in all three pairs.

| Main-isolate memory, MiB | Previous | On demand |
| --- | ---: | ---: |
| Through startup, three trials | 1,506 / 1,792 / 1,559 | 1,581 / 1,558 / 1,589 |
| Through travel, three trials | 1,552 / 1,792 / 1,559 | 1,581 / 1,558 / 1,654 |
| Median travel peak | 1,559 | 1,581 |
| Mean travel peak | 1,634 | 1,598 |
| Worst travel peak | 1,792 | 1,654 |

The worst sample fell 7.7% and the median rose 1.5%. With just three runs and overlapping measurements, the 10 Mbps profile does not demonstrate a consistent peak reduction. Neither target was met. The next useful investigation is a retained allocation profile of building and placement objects, alongside a transfer breakdown of the city-wide model, tree and transit files. Device testing is still needed for the reported iPhone crash.
