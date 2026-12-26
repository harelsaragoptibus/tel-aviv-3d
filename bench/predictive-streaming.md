# Predictive streaming during zoom-out

## What changed

A zoom-out exposes new shadows and surfaces on opposite sides of the
camera. The scheduler estimates how fast each page is approaching either
the camera or the shadow frustum. As the orbit distance increases it looks
up to 1.8 seconds ahead, capped at 480 metres. A pan toward one side of the
city can therefore prioritize different pages than a centered zoom.

- During expansion, the queue holds at most 24 candidates. The scheduler
  stops admitting jobs at 8 MiB of completed arrays and checks a 2.5 ms or
  96-batch budget between steps. Otherwise it uses 12 candidates, 6 MiB,
  1 ms and 48 batches. One large result can exceed the byte threshold.
  Partial jobs and scratch storage are separate.
- CPU preparation can pause during normal generation, bounds calculation,
  track-height correction, road and shoreline processing, surface attribute
  copies, terrain tests and landmark, bridge and street-solid expansion.
  The normal calculation rounds the face cross product to Float32 before
  normalization to preserve lighting. The scheduler can abandon work when
  the camera changes direction.
- A completed road or terrain cell can join the ordered mesh up to 12 m
  and 180 ms before entry. At most one such cell is merged per frame,
  only when there are no compulsory activations. Completed meshes of at
  least 64 KiB can stage vertex attributes one mesh per frame within 60 m
  and 500 ms of entry. Three r160 uploads attributes during projection
  even when the material is invisible. The staging mesh is removed after
  the draw. The actual mesh reuses its geometry or releases it on cancellation.
  Index uploads still happen on the first draw.
- The camera, detail thresholds, adaptive resolution policy, shadows and
  simulation are unchanged. If a jump outruns prediction, the first visible
  frame still waits for all required pages. A polygon triangulation, buffer
  allocation or merged index update can also exceed the soft budget.

## Benchmark design

The control is the previous incremental scene streaming build (app.js v91).
The candidate is v92. The five-minute WebKit run reuses the recorded v91
baseline on the same M4 Pro. Both use WebKit 26.5, a 390 × 844 touch viewport,
device scale 3, 10 Mbps and 50 ms added latency with external feeds blocked.
Each run covers ten identical 30-second laps after simulation startup. The
last 15 seconds of each lap are the zoom-out. Frame intervals measure callback
spacing. The synchronous streaming timer includes the road flush and excludes
the later surface flush, advance preparation, simulation and rendering.

## Visual checks and memory

Fixed-clock Chrome captures matched in all 18 views (10,763,340 pixels).
Checks include mobile and desktop overview, close, pan and night captures,
six neighborhood stops and four bridge, shoreline and waterway views.
City inventory and tree checks passed. Static samples cannot rule out
transient differences during every gesture.

In a separate Chrome neighborhood jump test, the peak main-isolate reading
during loading fell from 1,395.7 to 1,320.6 MiB, but the overall route peak
rose from 1,395.7 to 1,527.8 MiB. Retained heap after collection was 505.3
versus 505.8 MiB and retained backing storage was 442.6 MiB on both builds.
The jump at Azrieli fell from 117.6 to 90.5 ms. The park jump went from
56.0 to 111.3 ms. These are single observations. Neither the heap nor the
WebGL counters measure total iOS process memory.

## CPU stress test

Under 4× Chrome CPU throttling the largest observed preparation slice
was 25.7 ms on v91 and 12.3 ms on v92. The maximum synchronous update
through the road flush during zoom-out was 31.5 and 9.4 ms respectively.
The first sample with simulation models loaded occurred at 42.4 s on v91
and 23.2 s on v92. The minimum sampled render scales were 0.8 and 1.2.
The control failed the full-detail check in the first lap, so this pair
is diagnostic only. It is excluded from the full-detail FPS comparison.

## Five minutes of WebKit on macOS

| Measurement | v91 | v92 |
| --- | ---: | ---: |
| Average FPS | 58.56 | 58.97 |
| Close-up FPS | 58.30 | 58.56 |
| Frame interval p95 | 19 ms | 19 ms |
| Frame gaps above 100 ms | 17 | 11 |
| Worst frame gap | 389 ms | 114 ms |
| Zoom-out FPS | 58.32 | 58.65 |
| Zoom-out gaps above 100 ms | 8 | 6 |
| Worst zoom-out gap | 162 ms | 114 ms |
| Worst synchronous update through road flush | 6 ms | 5 ms |
| Worst such update during zoom-out | 3 ms | 5 ms |
| Worst advance preparation slice | 7 ms | 4 ms |
| Combined measured streaming time | 11,335 ms | 10,630 ms |
| Peak sampled ready arrays | 8.72 MiB | 11.41 MiB |
| WebGL buffer creations | 3,512 | 3,535 |
| Buffer traffic | 1,177.55 MiB | 1,189.26 MiB |
| Peak requested WebGL buffer capacity | 220.33 MiB | 220.33 MiB |
| Final live buffer capacity | 171.19 MiB | 171.50 MiB |
| Peak WebContent RSS | 2,461 MiB | 2,438 MiB |

Both runs maintained a sampled render scale of 1.5. The new build activated
611 cells early, requested 394 early vertex uploads and started 121 jobs
beyond the normal band. The number of pages requiring synchronous completion
rose from 18 to 26 out of 1,512, and cancellations rose from 703 to 1,069.
Speculation costs memory and bandwidth. The live buffer balance stayed
between 171.47 and 171.51 MiB at the lap checkpoints from lap two onward.
The comparison script verified buffer accounting at every sample. Both
runs finished with 84 tracked textures and 131 programs.

The measured streaming work fell 6.2%. The worst v91 gap was an outlier
during zoom-in. All 11 remaining v92 gaps above 100 ms recorded at most
1 ms through the road flush. Their cause is unresolved. The comparison
cannot attribute the entire change in worst frame time to the scheduler.
Each build ran once. These are desktop browser measurements with mobile
viewports. The iPhone requires its own test.

## Unthrottled Chrome cross-check

In two 30-second laps at a sampled render scale of 1.5, both builds
averaged 59.92 FPS, including 60.00 FPS during zoom-out. Close-up FPS
was 59.98 and 60.00. Neither had gaps over 100 ms. The worst interval
fell from 65 to 53 ms and the largest advance slice from 5.6 to 2.8 ms.
Total measured streaming work increased from 1,525 to 1,776 ms, and the
sampled peak JS heap rose from 1,321 to 1,390 MiB. Both Chrome and WebKit
completed their standard runs without recorded errors or context loss.
