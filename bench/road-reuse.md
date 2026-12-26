# Road buffer reuse and incremental preparation

**The renderer sent less geometry to WebGL. The five-minute run still missed both the 60 FPS and 100 ms frame targets.** Performance on the physical iPhone needs a new device run.

## Five minutes in WebKit

| Metric | Previous dynamic buffers | Reusable road layers |
| --- | ---: | ---: |
| Laps completed | 10 | 10 |
| FPS | 58.70 | 58.21 |
| Close-up FPS | 58.59 | 58.23 |
| Frame interval p95 | 19 ms | 19 ms |
| Longest interval | 119 ms | 379 ms |
| Intervals over 100 ms | 10 | 19 |
| New buffer payload | 1,533.8 MiB | 648.8 MiB |
| Existing buffer updates | 379.3 MiB | 593.4 MiB |
| Total buffer traffic | 1,913.0 MiB | 1,242.2 MiB |
| WebContent peak during movement | 2,508 MiB | 2,007 MiB |
| WebContent peak including startup | 2,508 MiB | 2,308 MiB |

Reusing existing allocations shifts work from new buffers to updates. Combined transfer volume fell 35.1%. The longest callback gap included 1 ms of scene streaming and road flushing, with road flushing alone below timer resolution. The maximum measured flush was 9 ms and the maximum speculative batch was 3 ms. The trace does not isolate simulation, GPU execution or OS scheduling as the source of the remaining gaps.

These are single runs. The previous five-minute recording used the same route and dynamic buffer build before road timing probes were added. The new recording includes the extra probes and predates the final adjustment to equal-distance picking order. Both sampled a constant 1.5 render scale. RSS can fluctuate substantially with memory reclamation. The separate Chrome neighborhood test saw a higher main-isolate peak of 1,512 MiB versus 1,382 MiB. Attached opening geometry rose from 274.6 to 275.7 MiB and retained backing storage rose from 440.7 to 442.6 MiB. Avoid inferring a general memory reduction from the WebKit peak alone.

## Matched two-lap comparison

Both 60-second runs used the same road probes. The candidate includes the picking correction.

| Metric | Before | After |
| --- | ---: | ---: |
| New road buffers | 187.12 MiB | 9.14 MiB |
| Road buffer updates | 0 MiB | 45.15 MiB |
| Total road transfers | 187.12 MiB | 54.29 MiB |
| Total road flush time | 431 ms | 99 ms |
| Worst road flush | 22 ms | 10 ms |
| Synchronous scene streaming including road flush | 2,243 ms | 2,228 ms |
| Additional preparation ahead of the camera | 0 ms | 260 ms |
| Streaming plus advance preparation | 2,243 ms | 2,488 ms |
| Worst advance preparation slice | — | 5 ms |
| FPS | 57.85 | 57.32 |
| Gaps over 100 ms | 5 | 5 |
| Longest gap | 178 ms | 290 ms |

The road transfers fell 71.0% and the road flush took 77% less time. Including advance work, the broader streaming timer increased 10.9%. Each figure comes from one run. The 1 ms budget is checked between batches. In this run a single slice took up to 5 ms. The camera can also jump across the preparation band. For example, the separate Chrome Azrieli jump took 135 ms versus 110 ms previously.

## Image checks

All 18 Chrome captures matched pixel for pixel. They cover four standard mobile scenes, four desktop scenes, four targeted shoreline, bridge, channel and river views, and six mobile neighborhood visits. Scene inventory, tree checks and rendering scale matched. For desktop the reference was rerun with the same draw-range-aware inventory code because the historical count included unused curb slots. Fixed captures check these views only. They cannot establish parity at every intermediate position or on a physical iPhone.

## How the renderer works

Each material keeps a mesh with stable per-cell vertex locations. A departing cell leaves a gap that another cell can occupy. The renderer updates changed attributes and the span of indices that changed, retaining survey order for overlapping paint. It repacks fragmented storage in place. Exceeding capacity triggers allocation with 25% headroom. An empty layer releases its buffers. A layer with over 32,768 reserved vertices also shrinks when it uses less than a quarter of them.

The shoreline test runs during cell preparation. The lower beach copy shares the town attributes and keeps its own sorted index range. Picking and benchmark inventory use the live range. The picking set keeps layer priority when two surfaces are at the same distance from the camera.

Startup yields between batches. During movement, the renderer ranks cells within 160 m of the view frustum every six frames and when residency changes. It prepares up to six nearby cells with a 1 ms soft budget per frame. A batch can overrun that budget. A jump into an unprepared area completes visible geometry synchronously to avoid gaps. This trades some CPU memory for lower work when moving into a prepared area.

## Reproduction and limits

Use the [endurance and road benchmarks](README.md#road-buffer-reuse) and [phone diagnostics](phone.md). The reference build includes the previous dynamic buffer changes. Measurements used macOS Playwright WebKit 26.5 on an Apple M4 Pro, a 390 × 844 CSS pixel touch viewport, device scale 3, a shared 10 Mbps connection and 50 ms request delay. Each 30-second lap pans and zooms from the same daylight overview to street level and back. External services are blocked. FPS measures animation callback intervals. The camera path is scripted and does not measure gesture latency.

The new phone link uses the same route with real Wi-Fi and live services. It sends timing and buffer counters to the Mac. The prior phone run was interrupted after 68.88 seconds at 18.9 FPS with 92 gaps over 100 ms. Mac timings cannot establish an improvement over that run. Check for hidden tabs, restarts and the sweep-end event on the phone before comparing results.
