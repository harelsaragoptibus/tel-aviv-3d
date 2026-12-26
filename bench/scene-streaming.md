# Incremental scene streaming

## What changed

A shared scheduler ranks pending geometry by distance outside the camera
and light frusta. A shadow caster can be prepared before it enters the
camera view. The queue covers the existing spatial pages for roads, raised
decks, painted streets, terrain, building walls, roofs, bridges, street
solids and landmarks. Tree and vehicle instances and simulation assets
continue to use their existing visibility and residency logic.

The scheduler starts work within 160 m of a frustum, ranks at most 12
candidates for preparation and rechecks priorities every six draws or on
new entries. It checks a 1 ms soft budget between batches. It stops
admitting work at 6 MiB of completed typed arrays. A single result can
overshoot this threshold. Temporary objects, unfinished pages and resident
geometry are additional. Preparation publishes no pick targets or draw
calls. A camera jump resumes unfinished work synchronously before rendering
to avoid holes or missing shadows. An individual batch, final geometry
conversion or sudden jump can still block the main thread.

Street and land layers share the road buffer allocator. New parts occupy
vacant vertex slots and indices restore survey order, including lower beach
copies. Draw ranges exclude unused slots. A layer releases its old buffers
on growth and when emptied. Wall vertices now write directly to typed
arrays. Buildings keep their original grouping and picking order. A trial
with smaller wall groups changed overlapping pixels in overview captures
and was excluded from the final build.

## Method

The control is the previous road reuse build. Both five-minute runs use
Playwright WebKit on macOS, a 390 × 844 touch viewport, device scale 3,
10 Mbps shared throughput and 50 ms of request latency. External services
are blocked. The simulation runs during ten 30-second camera loops between
an overview and a close-up. The camera follows elapsed time and does not
wait for work to finish before advancing. FPS is measured between animation
callbacks. The 150 m close-up threshold uses the camera position at the
beginning of each interval. The test does not measure physical touch latency.

The lifetime probe counts WebGL creates and explicit deletes after renderer
initialization. Buffer sizes describe storage requested from the API.
Driver-side retention, implicit garbage collection, texture storage and
other processes can differ. WebContent RSS is sampled separately at about
400 ms intervals. These measurements overlap and should never be added.
Each build had one timed run. Results can vary with memory collection and
OS scheduling. Only a new physical test can establish how long the iPhone
stays responsive.

## Five minutes in WebKit 26.5 on an Apple M4 Pro

| Measurement | Road reuse | Scene streaming |
| --- | ---: | ---: |
| Average FPS | 58.01 | 58.56 |
| Close-up FPS | 57.92 | 58.30 |
| Frame interval p95 | 19 ms | 19 ms |
| Close-up p95 | 20 ms | 20 ms |
| Intervals above 100 ms | 17 | 17 |
| Longest interval | 199 ms | 389 ms |
| Longest synchronous update through road flush | 73 ms | 6 ms |
| Total synchronous updates through road flush | 10,992 ms | 6,937 ms |
| Total preparation ahead of the camera | 1,135 ms | 4,398 ms |
| Longest advance preparation slice | 4 ms | 7 ms |
| Combined measured streaming work | 12,127 ms | 11,335 ms |
| WebGL buffer creations during movement | 8,306 | 3,512 |
| Explicit buffer deletions during movement | 7,849 | 3,059 |
| New buffer payload | 648.8 MiB | 560.3 MiB |
| Updates to existing buffers | 592.0 MiB | 617.2 MiB |
| Total buffer traffic | 1,240.8 MiB | 1,177.5 MiB |
| Peak live buffer capacity including startup | 220.20 MiB | 220.33 MiB |
| Live capacity at finish | 170.96 MiB | 171.19 MiB |
| Peak WebContent RSS | 2,576 MiB | 2,461 MiB |

Both runs maintained the same 1.5 render scale. The candidate had 1,494
fully staged entries and 18 cold or unfinished entries during synchronous
updates. The highest sampled ready queue was 8.72 MiB. The synchronous
timer ends after the road flush and excludes the final merged surface
flush. Preparation time is measured separately. The combined timer sums
those two measurements and fell 6.5%.

The long interval at 129.5 s in the new build recorded 0 ms through road
flush at the browser's timer resolution. All 17 long intervals recorded
3 ms or less there. The data does not identify the cause. Simulation,
surface merging, drawing, collection and browser scheduling can all
contribute. The phone probe records per-window phase maxima to investigate
this separately.

After lap two the candidate's live buffer balance stayed at 171.19 MiB
at each lap checkpoint. The final balance was 2,296 buffers, 716 vertex
arrays, 84 textures and 131 programs. The reference also had a stable
balance. The reduced allocation rate did little to the live footprint.
WebContent still exceeded 2 GiB on the Mac. These results provide no
guarantee against a memory termination on iOS.

## Independent Chrome checks

On the six-neighborhood route the peak main-isolate reading went from
1,512.4 to 1,395.7 MiB. After explicit collection the heap was 505.0
versus 505.3 MiB and backing storage was 442.6 MiB on both builds.
Initial attached geometry rose from 275.7 to 275.8 MiB. The slowest
camera jump went from 134.7 to 117.6 ms at Azrieli. A jump can still
exceed 100 ms.

## Visual and functional checks

Fixed-clock Chrome captures matched exactly in 15 of 18 views, including
both close-ups, night scenes, six neighborhoods and four shoreline, bridge
and waterway checks. Of 10,763,340 pixels, 57 differed (0.00053%). All
were within 9 pixels of a frame edge. The mobile overview had 3 changed
pixels, the desktop overview 53 and the desktop pan 1. The largest
single-channel change was 34 out of 255. Repeating both standard suites
reproduced those differences, so the strict pixel comparison still fails.
Tree placement and inventory matched. No rendering settings were lowered.

All 74 automated tests passed. The diagnostic build also sent frame and
resource samples during a local browser smoke test. The iPhone sweep
starts once detail and simulation are ready. Keep the tab in the foreground
and avoid touching the map until the five minutes are up.
