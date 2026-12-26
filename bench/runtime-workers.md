# Scheduling runtime geometry on persistent workers

The v92 control builds pages in generator slices. v93 retains one warm
geometry worker on the mobile path and up to two on desktop. A lane
accepts only one task at a time. The page sends a snapshot of the input,
keeping its original for the next visit or an urgent fallback. The worker
transfers ownership of output arrays to the renderer. Entering the back
and forward cache preserves the lanes. A non-persisted pagehide closes them.

## Scheduling and correctness

The scheduler estimates time to entry from consecutive distances to the
camera and shadow frusta. It subtracts a moving estimate of worker latency
from the priority of an approaching page. The initial lead is 180 ms for
walls and 70 ms otherwise. Lookahead ranges from 1.8 to 2.4 seconds and
stops at 480 m. A separate shortlist keeps nearby inexpensive cells from
crowding out a fast approaching mesh. Receding pages outside 32 m are
skipped for new worker requests.

The regular queue holds 24 candidates while zooming out and 12 otherwise.
Worker candidates add up to 12 or 5 respectively. With active workers,
admission pauses at 16 or 8 MiB of staged arrays. These are soft thresholds.
An individual page can cross the threshold, and in-flight clones, worker
scratch space and partial CPU builds are additional allocations. Without
workers the staging thresholds remain 8 and 6 MiB.

Walls, terrain triangulation, landmark vertex colors and normals, bridge
quads and street solids use the shared kernels. Live shoreline and station
corrections, pitched roofs, road strips, mesh activation, picking and WebGL
uploads still run on the main thread. Input construction and postMessage
can exceed the target preparation slice. There is no change to the detail
thresholds, adaptive resolution policy, render order, materials or shadows.

When a page becomes visible before a worker replies, the renderer finishes
the full page locally for that frame. A request identity check rejects
stale replies even if the page is already wanted again. A failed job switches
that recipe to its generator. This preserves complete first frames at the
cost of a possible stall on a sudden jump.

## Reproduction

Use the same benchmark harness for both builds in sequence on an idle Mac.
The first argument after the output path is the application root.

```sh
npm test
node bench/check-runtime.mjs
node bench/endurance.mjs chrome .bench/cpu-before.json ../v92 60 3
node bench/endurance.mjs chrome .bench/cpu-after.json . 60 3
node bench/compare-endurance.mjs .bench/cpu-before.json .bench/cpu-after.json
node bench/compare-scene.mjs .bench/cpu-before.json .bench/cpu-after.json
node bench/endurance.mjs webkit .bench/before.json ../v92 300
node bench/endurance.mjs webkit .bench/after.json . 300
node bench/compare-endurance.mjs .bench/before.json .bench/after.json
node bench/compare-scene.mjs .bench/before.json .bench/after.json
```

Each lap starts wide, moves to street level and zooms out from 15 to 30
seconds. The sweep begins after simulation startup, with a 390 × 844 touch
viewport, device scale 3, 10 Mbps shared bandwidth, 50 ms added request
latency and external feeds blocked. Intervals measure animation callback
spacing. Chrome uses 3× CPU throttling. WebKit runs on macOS. Neither
reproduces the physical phone's GPU or process memory limits.

## Results

One sweep per build and engine. The WebKit control is the archived v92
sweep and the Chrome control is a fresh run of the saved v92 source.

| Measurement | WebKit v92 | WebKit v93 | Chrome 3× v92 | Chrome 3× v93 |
|---|---:|---:|---:|---:|
| Duration (s) | 300 | 300 | 60 | 60 |
| Average FPS | 58.97 | 58.20 | 59.32 | 59.15 |
| Close FPS | 58.56 | 56.99 | 59.72 | 59.40 |
| Zoom-out FPS | 58.65 | 57.78 | 59.60 | 59.60 |
| Zoom-out p95 (ms) | 19 | 19 | 18.6 | 18.8 |
| Worst zoom-out (ms) | 114 | 168 | 50.7 | 41.6 |
| Zoom-out intervals over 100 ms | 6 | 13 | 0 | 0 |
| All intervals over 100 ms | 11 | 26 | 2 | 2 |
| Max zoom-out stream plus roads (ms) | 5 | 7 | 6.9 | 7.0 |
| Worst preparation slice (ms) | 4 | 15 | 7.9 | 22.7 |
| Cold or unfinished entries | 26 | 0 | 5 | 0 |
| Early cell activations | 611 | 611 | 123 | 123 |
| Hits on synchronous entry | 875 | 901 | 192 | 197 |
| Peak sampled staged arrays (MiB) | 11.41 | 16.38 | 11.43 | 14.91 |
| Peak requested GL buffer capacity (MiB) | 220.33 | 220.33 | 220.33 | 220.33 |
| Final GL buffer capacity (MiB) | 171.50 | 171.50 | 171.48 | 171.49 |

The worker completed 1,043 speculative jobs on WebKit. The scene consumed
625 results. Chrome consumed 129 of 233. Neither sweep recorded a worker
failure or an entry while its worker was still running. Both engines
retained a 1.5 renderer pixel ratio throughout. All measured GL resource
balances reconciled. The sampled WebKit WebContent RSS peak fell from
2,437.73 to 2,254.06 MiB. Chrome's sampled JS heap peak rose from 1,441.93
to 1,487.41 MiB. These metrics measure different things. Neither is a
physical iPhone measurement.

The worst synchronous update in seconds 24–26 of each WebKit lap fell
from 2 ms to 1 ms across the run. Both measurements were already far below
the earlier phone's recurring spike. All 1,512 WebKit page entries were
prepared in time, yet end-to-end zoom-out regressed. The 60 FPS and
sub-100 ms goals remain open. Verify on a physical device before shipping.

All 18 fixed-clock Chrome images matched v92 byte-for-byte after RGBA
decoding (10,763,340 pixels total). The comparisons include desktop and
mobile overview, close, pan and night views, neighborhood travel and
surface checks. The timing runs do not capture images.

In a separate Chrome pass, the real worker and the cooperative generator
agreed on 417,857,930 bytes of typed arrays across all 2,884 registered
worker pages. These covered 2,064 terrain cells, 195 wall tiles, 145
landmark meshes, 371 bridge tiles and 109 street meshes. The audit also
checks draw order, picking offsets and bounding volumes where applicable.

A separate two-lap WebKit run with extra phase timing reached 58.65 FPS.
Both intervals above 100 ms started on the inward leg. In the 113 ms
interval, the street update took 37 ms and rendering took 58 ms. In the
105 ms interval, about 100 ms fell outside the instrumented frame work.
The phase trace did not reproduce the 168 ms outward gap, so it cannot
identify that gap's cause. A single run per build cannot separate changes
in browser scheduling and memory collection from the effect of the patch.
