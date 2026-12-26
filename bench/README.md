# Browser benchmark

See [the v96 comparison with main and the iPhone sweep](v96.md) for the
latest measurements, limitations and reproduction steps. Earlier reports
below describe individual experiments along the way.

Use Node 20+ and Chrome. Run from the repository root on a quiet machine, with the same power and display settings. Each run creates a new directory. Nothing is sent to a server.

```sh
npm ci
npm test
npm run bench -- --out .bench/before
# Make a change, then measure it in a fresh Chrome process
npm run bench -- --out .bench/after
npm run bench:compare -- .bench/before .bench/after
```

To measure another local checkout with this same harness, add `--root /path/to/checkout`. For a machine without Chrome, use `npx playwright install chromium` and pass `--channel chromium` on every run. Add `--mobile` on both sides to exercise the touch/low-quality path at 390 × 844 on the same GPU. This does not emulate a phone's processor. Desktop uses 1280 × 720. Both use one device pixel per CSS pixel.

## Reading the results

- Chrome runs headless. Playwright serves repository files and the matching Three.js build locally. Live transit, external fonts, weather and aerial imagery are excluded. Local cars and pedestrians remain enabled. Startup includes local file delivery, decoding, city construction and shader work. It does not predict download time on GitHub Pages.
- `dataMs`, `initMs` and `firstMs` are times from navigation to data ready, scene setup complete and first render submission complete. `drawMs` is the time spent in the first frame callback. GPU execution and display may finish later.
- On the first detailed draw, the runner also counts WebGL program links, bytes passed as typed arrays to `bufferData`, and `texSubImage2D` calls. These describe work left at handoff. They exclude earlier uploads, allocation-only calls, `bufferSubData` updates and driver-side copies. The runner restores the WebGL methods before measuring sustained FPS. Use `--loading` for the frame gap under input, including the paint opportunity.
- After the first frame and street assets load, each scenario gets 36 warmup frames, a timing anchor and 120 measured intervals by default. Use `--frames 240` for longer runs. Simulation advances by 1/60 s per frame so the camera path, animation and resolution are repeatable. Real wall time drives frame measurements. Adaptive resolution under real frame drops is outside this test.
- `report.json` includes the revision, renderer, raw intervals and counters. FPS uses total elapsed time. p50 and p95 are frame intervals in milliseconds. CPU time measures the frame callback, including any driver stalls. Draw calls and triangles are means across all passes, including shadows. Geometry and texture counts are Three.js allocations, not bytes.
- `shadowTriangles` counts the triangles submitted during Three.js shadow rendering each frame. This is a subset of the total triangle count. A scissor can reduce fragment work without changing that count. Comparisons show this metric when both runs recorded it.
- Compare several runs, alternating revisions. A steady 60 FPS can hide GPU savings at the refresh cap. Inspect the tail times and submitted work as well.
- Each PNG is the WebGL canvas at the end of the scene, outside the measured intervals. Comparison requires matching settings, GPU, browser and pixel ratio. It exits nonzero for any changed RGBA pixel and writes red-on-black difference PNGs next to the candidate. Repeat the baseline first to check determinism. Review any mismatches and check transitions and live traffic manually before release. These snapshots cover specific views, not every camera position.

The runner uses a separate random stream for cars so changing the number of Three.js objects cannot change traffic through UUID generation. After timing, it checks stop and signal instance positions against their lookup lists and counts all road and decoration triangles. The comparison rejects mismatched totals even if the missing objects were outside the screenshots.

Open `comparison.html` in the candidate directory for the metrics and side-by-side captures. Keep the two output directories in their relative locations so the report can load both sets of images. The report is local and does not contain the images inline.

See the [first optimization results](results.md) for measured savings, visual checks and trade-offs.

## Progressive loading

Run a separate browser session for the interaction budget. This leaves the fixed camera paths and pixel comparisons unchanged.

```sh
npm run bench -- --interaction --out .bench/drag
npm run bench -- --interaction --mobile --out .bench/pinch
npm run bench -- --interaction --network --out .bench/transfer
```

Add `--root /path/to/previous/checkout` for the baseline. The test still saves its results when the three-second budget is exceeded and exits with status 1. Each session writes `interaction.json` and an `interactive.png` screenshot taken after the timed gestures.

- `visibleMs` measures navigation to the first drawn map with an unobstructed canvas centre. The test waits for the next animation frame after submission to allow a paint. This is a browser timing proxy for display.
- `panMs` includes a mouse or one-finger drag moving the map target by over one metre. `usableMs` includes that drag followed by a wheel or two-finger pinch reducing camera distance by at least 1%. Both movements must appear in rendered poses. The test includes automation overhead.
- `detailedMs` uses the same observation for the detailed scene. When the preview appears, the test requires both gestures to complete there. The first detailed pose must preserve every camera and target coordinate within one centimetre.
- `--network` uses the [shared mobile link](#touch-zoom-on-a-mobile-connection) for the local interaction test.
- The regular fixed-camera report also records `navigableMs` from the preview's first paint opportunity. It uses full frame submission as a fallback for older builds. Use the interaction test to decide whether navigation meets the budget.

### Updating the preview

The static site serves the checked-in `preview/` directory. After changing the building, road, roof or tree surveys, their corrections or the places list, run `npm run build:preview` and `npm test`. Commit the updated tiles and index together. Each 2 km tile contains gzip-compressed JSON. Serve the bytes as ordinary binary files without assigning a gzip content encoding. The browser decompresses them with DecompressionStream.

The preview uses surveyed outlines, simplified façades and trees, street labels, and the existing ground texture. It fetches the closest tile first, then visible neighbours one at a time, retaining up to six tiles. A missing or corrupt first tile or unsupported decoder leaves startup to the detailed scene. A stalled preview stops holding up the full data requests after 1.5 seconds. The two scenes share the camera and controls. The preview releases its geometry, materials and textures after the first detailed draw.

See [progressive loading measurements](progressive.md) for the results and limitations.

## Responsiveness throughout loading

Run the current harness against both checkouts. The older checkout must have the interactive preview. Keep the browser, GPU, power state and viewport the same. Use a new output directory for every run. Add `--mobile` to both benchmark commands for the touch profile.

```sh
npm run bench -- --loading --root ../previous --out .bench/load-before
npm run bench -- --loading --out .bench/load-after
npm run bench:loading -- .bench/load-before --after .bench/load-after
```

Pass multiple directories on each side of `--after` to compare medians across runs. The first candidate directory receives a standalone `loading.html` with a timeline for each run. The raw `loading.json` includes timestamps, loading stages, worker URLs and counters.

- The test starts at the first visible preview. It sends a synthetic wheel input at the centre after 100 ms, then alternates direction every 450 ms through the first detailed render. By default the touch profile runs the same workload to isolate viewport and quality settings. Use `--interaction --mobile` separately for browser touch and pinch events.
- Each response runs from the scheduled deadline through a changed camera distance in a submitted frame and the next animation frame. This includes time spent waiting for the browser to dispatch the event. Paint timing is approximate. A blocked event loop skips overdue slots, and a pending zoom must render before the next reversal. The report counts skipped and unfinished slots separately from completed response percentiles.
- A separate animation-frame trace covers the entire interval including the final draw. Every 10 ms of elapsed time, the analysis estimates the wait to the next callback. It also sums the portion of each gap above 50 ms. Both measurements include time when no inputs could be sent. They can include GPU and scheduling delays. They are not CPU profiler measurements.
- The final gap ends at the first detailed frame's paint opportunity. The pre-handoff maximum excludes just that gap. The overview, close-up, pan and night pixel tests still run independently.
- The loading comparison counts all gaps of at least 100 ms and reports the longest gap that started during street furniture placement. Check each timeline for outliers even when the median count is zero.
- Use `--loading --fallback` on the candidate to disable Worker construction and run the same geometry code on the main thread. This keeps the new batching and scheduling policies in place. Normal benchmarks fail if the pool falls back unexpectedly or if the worker build launches no geometry workers.

See the [worker measurements](workers.md), [GPU staging results](gpu.md) and [street furniture and shadow benchmarks](street.md) for the measured changes and remaining stalls.

## Full detail and tree placement

Use the same harness on both checkouts. The full test keeps sending zoom inputs after the first city frame until the renderer has drawn with the surface maps and the street simulation has initialized. Timing ends at the next animation frame. This includes setup that previously ran after preview handoff. The comparison rejects mixed timing modes.

```sh
npm run bench -- --root /path/to/old-checkout --loading --full --out .bench/full-before
npm run bench -- --loading --full --out .bench/full-after
npm run bench:loading -- .bench/full-before --after .bench/full-after
```

Add `--mobile` to both browser runs for the touch profile. The tree stage and its longest gap use the progress label at the beginning of each animation interval. A stage boundary can shift by one frame. Loading gaps start at the first preview and include the last draw. Inspect the individual runs for the worst gap.

Fixed-camera tests also validate the tree picking links and fingerprint every tile's ordered tree records after timing. This checks position, type, scale, crown clearance, rotation, tint and the index in the picking mesh, including trees outside the camera paths. Compare the normal and fallback paths with the same baseline.

```sh
npm run bench -- --no-tree-plan --out .bench/no-plan
npm run bench:compare -- .bench/before .bench/no-plan
```

### Updating the placement asset

Run `npm run build:trees` after changing survey data or placement rules. The generator uses Chrome and local fixtures, disables the plan, and records the live calculations. Commit `tree-plan.bin` with its input changes. Run `npm run build:trees -- --check` to verify the decompressed bytes against a fresh build.

Change the data release in `app.js` when publishing new data, including JSON inputs. Bump the version in `tree-plan.mjs` for changes to placement logic, candidate order or binary format. The loader checks the version, release, binary survey fingerprint, counts and code ranges. With a missing or unusable asset the browser runs the original placement calculations. The fallback is slower.

See the [tree preparation measurements](trees.md) for results and limitations.

## Touch zoom on a mobile connection

Use the same harness for both checkouts. Run one browser at a time. Each output directory must be new.

```sh
npm run bench -- --mobile --loading --full --pinch --network --root ../previous --out .bench/pinch-before
npm run bench -- --mobile --loading --full --pinch --network --out .bench/pinch-after
npm run bench:loading -- .bench/pinch-before --after .bench/pinch-after
npm run bench -- --mobile --loading --full --pinch --network --mbps 50 --latency 30 --out .bench/fast
npm run bench -- --mobile --loading --full --pinch --network --warm --out .bench/repeat
```

- `--pinch` starts two touch points 96 CSS pixels apart. Chrome receives trusted two-finger moves alternating between 128 and 96 pixels. An external timer schedules the first move 100 ms after the preview and subsequent moves every 450 ms, even when page JavaScript is blocked. This tests repeated zoom steps during loading. It does not measure continuous gesture tracking or physical touchscreen latency.
- `loading.json` includes the deadline, browser timestamp, event receipt, first submitted frame with a camera distance change over one metre and the following animation frame. The response includes injection and queueing. Missed or unfinished moves are reported separately. With fewer than 20 responses the nearest-rank p95 is the maximum.
- `--network` adds 50 ms per request and shares 10 Mbit/s across active responses on a loopback HTTP server. Set `--mbps` and `--latency` to vary the link. Chrome loads the pinned Three.js modules from the same origin. The server gzips text and streams binary assets as stored. `transfers` records requested body sizes before benchmark instrumentation, excluding headers. `minTransferMs` estimates how long these bodies alone take at the configured bandwidth. Connection setup, mobile CPU/GPU limits, radio variability, packet loss and live data services are outside this model.
- `--warm` loads the full scene once without gestures and navigates away before measuring a fresh document in the same browser context. The fixture server gives static assets an hour of cache freshness. Check the measured bytes for cache misses. A deployed site's cache policy can differ.
- Run `--mobile --interaction --network` separately to check panning, pinch and camera continuity. Retain `--mobile --loading --full` for the historical wheel comparison. Loading comparisons reject different inputs, link settings and cache modes.

See [touch zoom measurements](zoom.md) for results.

## On-demand building and street detail

See [the neighborhood comparison](neighborhoods.md) for the results. Use the same harness against two local trees. Fixed camera runs wait for the selected neighborhood before warm-up. To include the first visit and the return after travel, use the following separate runs.

```sh
npm run bench -- --memory --mobile --network --root ../baseline --out .bench/route-before
npm run bench -- --memory --mobile --network --out .bench/route-after
node bench/compare-memory.mjs .bench/route-before .bench/route-after
```

The default link shares 10 Mbps with 50 ms added latency. Each visit reports compressed neighborhood bytes, decoded tile cache size, synchronous first draw time, the largest frame interval and `detailMs`. That timer starts at the camera jump and stops at the first animation callback following a visible entrance pass with local data installed. This includes the six-frame refresh cadence in both builds. It measures an opportunity to present a frame and excludes display latency. The check fails if detail does not settle within 24 frames. Continue to use the separate `--loading --full --mobile --pinch --network` run for initial full detail and input latency.

## Spatial streaming and memory

Use a fresh output directory for each run. For a checkout at `../baseline` with the previous app, run the same harness on both builds.

```sh
npm run bench -- --memory --mobile --root ../baseline --out .bench/memory-before
npm run bench -- --memory --mobile --out .bench/memory-after
node bench/compare-memory.mjs .bench/memory-before .bench/memory-after
```

The mobile memory run uses a 390 × 844 touch viewport with device scale factor 3. The app caps rendering at 1.5. The regular timing and screenshot workloads still use 1. Run them separately. The harness blocks external services and serves the app from loopback.

Chrome runs with precise memory information enabled. The benchmark samples `performance.memory.usedJSHeapSize` at animation frames, at cooperative yields at least 2 ms apart and after each camera step. It records a high-water mark per loading stage and visit. Sampling can miss short-lived allocations. This main-thread Chrome counter can include external allocations. It does not measure total process RAM, worker heaps, GPU allocations or iOS memory limits.

After startup, the benchmark jumps between five locations and returns to the first. Each stop gets 24 frames at the same camera offset. The report includes first-step CPU time, the resident building tile keys, and the bytes in unique backing buffers attached to world geometry, indices and instance attributes. This subset excludes compressed or procedural sources, detached objects, textures, and staging buffers. A collection requested after the last stop measures retained V8 heap and backing storage separately. Avoid adding these readings to the sampled peak.

The comparison checks the Chrome version, GPU, benchmark configuration, city inventory and tree fingerprint before comparing every pixel at each stop. It exits with an error on a changed image. Review `report.json` for changes in memory and tile residency. For measured results and remaining limits, see [the streaming report](streaming.md).

## District data

[Measurements and trade-offs](districts.md) compare the partitioned data with the preceding geometry-streaming build. Keep the original surveys and models in the static site for recovery.

```sh
npm run build:districts
npm run check:districts
npm test
```

The build includes the preview generator. It needs Chrome to run the actual road corrections and deck clipping against local files. Regenerate after changes to road ownership, ribbon widths, junctions, clipping, preview inputs, the packed surveys or the models. For placement changes also rebuild the tree plan. Publish the generated files together with the new JS, and update the data release and model URL versions when replacing inputs. The check reads the generated files, compares preview records, decodes the survey and model bytes and recomputes the road cells from the unpartitioned sources.

To exercise recovery from missing district files, compare a regular render to a run that returns empty district responses. Both use the current preview tiles.

```sh
npm run bench -- --mobile --out .bench/partitioned
npm run bench -- --mobile --no-districts --out .bench/recovery
npm run bench:compare -- .bench/recovery .bench/partitioned
```

The inventory step regenerates nonresident streets one cell at a time after the timing and memory measurements. This checks the whole city's triangle totals without making the timing test pay for offscreen geometry. The memory route still measures the actual attached scene, including the resident road buffers.

## Simulation streaming

See [simulation measurements](simulation.md). Use separate cold starts for the default overview, for the original all-assets requirement, and for a live street-level approach. Repeat against a local baseline with `--root` on the benchmark runner or the optional final directory argument on the live test.

```sh
npm run bench -- --mobile --network --loading --pinch --out .bench/overview
npm run bench -- --mobile --network --loading --pinch --full --out .bench/all-models
npm run bench -- --mobile --network --memory --out .bench/cold-route
node bench/simulation.mjs chrome .bench/chrome-travel.json
npx playwright install webkit
node bench/simulation.mjs webkit .bench/webkit-travel.json
```

The default loading test stops on city handoff. With `--full` the harness requests models during preview, keeps them resident and requires all textures, animation and model groups to finish. Fixed-camera and memory runs hold the simulated clock during a model download so the same traffic frame is compared. The memory sampler continues running, and each visit records `modelWaitMs` separately from the 24-frame draw sequence. Use the live test for elapsed zoom latency. It runs the real app loop, waits nine seconds at a wide view, then revisits Rothschild. Browser routing blocks external requests and can disable HTTP caching. Treat the repeat visit as a cache stress test.

## Road and terrain initialization

See [the benchmark results and limits of these measurements](surfaces.md). Use a checkout of the comparison build as the first root and the current checkout as the second. Keep the same harness for both.

```sh
npm test
npm run check:districts
npm run bench -- --mobile --surfaces --frames 40 --root ../baseline --out .bench/surfaces-before
npm run bench -- --mobile --surfaces --frames 40 --out .bench/surfaces-after
npm run bench:compare -- .bench/surfaces-before .bench/surfaces-after
```

These additional views cover the coast, decks, channel at night and river. Run the normal desktop and mobile comparisons too. Desktop has raised curbs that the mobile renderer omits. The memory route's `surfaceMiB` counts distinct scene geometry buffers for the road, area and decoration categories, including their lower beach copies. It is a subset of `geometryMiB`. Neither includes offscreen source records, textures or driver buffers.

On macOS, measure WebContent resident memory separately. Close other Playwright WebKit tests and run each command one at a time. Use three cold starts per build and keep the individual values to show variation.

```sh
npx playwright install webkit
for i in 1 2 3; do
  node bench/webkit-memory.mjs ".bench/before-webkit-$i.json" ../baseline
  node bench/webkit-memory.mjs ".bench/after-webkit-$i.json"
done
```

The script samples the largest new WebContent process from that Playwright installation, excluding PIDs already present at launch. It stops one second after street life is available and records elapsed milliseconds and RSS in MiB. It uses the mobile viewport and the same shared 10 Mbps link with 50 ms of added latency. This test allows the regular animation loop to run. It excludes separate GPU and networking processes. The units and accounting differ from Chrome's JS memory counter and from iOS jetsam.

## Five-minute pan and zoom

See [results and limitations](endurance.md) for the dynamic buffer comparison.

Run the same harness on both revisions. Use an idle Mac for WebKit and keep
each run in its own browser process. The default is 300 seconds of movement,
starting once the simulation and city animation loop are running. Camera
positions are sampled by elapsed time so slower frames cannot shorten the path.

```sh
node bench/endurance.mjs webkit .bench/endurance/before.json /path/to/baseline
node bench/endurance.mjs webkit .bench/endurance/after.json .
node bench/compare-endurance.mjs .bench/endurance/before.json .bench/endurance/after.json
```

Set `PLAYWRIGHT_BROWSERS_PATH` if your WebKit installation is outside the
default location. Use `chrome` in place of `webkit` for JS heap sampling in
installed Chrome. For smoke tests only, pass a shorter duration in seconds
after the root. Use [phone diagnostics](phone.md) for the physical device.

- The camera pans continuously through a 30-second loop while zooming from
  the opening overview to street level and back. The animation loop, dynamic
  resolution, shadows, streamed assets, simulation and GPU uploads stay active.
  The harness uses scripted camera positions, so this does not measure touch latency.
- A 390 × 844 CSS viewport, device scale 3, a shared 10 Mbps link and 50 ms
  request delay exercise the mobile path. Daylight and traffic seeds are fixed.
  External services, including live bus feeds, are blocked. Empty batches can
  therefore account for a larger share of wasted writes than in production.
- Compare callback intervals, cumulative WebGL buffer writes, new buffer
  payloads and time series separately. The per-size histogram groups writes by
  source array capacity. It cannot disambiguate two attributes with the same size.
  Cumulative traffic includes repeated updates and cannot measure live GPU memory.
- On macOS the harness samples the largest new Playwright WebContent process
  about every 400 ms, including Enhanced Security processes. Shorter spikes may
  be missed. This is resident memory for the process. Chrome's JS heap series
  and a physical device's Jetsam footprint use different accounting.
- Run the deterministic scene and memory comparisons separately for visual
  checks. The real-time sweep neither captures frames nor forces garbage
  collection. Lap resource counters use the first periodic sample on or after
  each 30-second boundary. Overall FPS uses every measured interval.
  Close-up FPS uses the intervals beginning below 150 m camera distance,
  replayed from the recorded timestamps and verified against the browser count.

For an additional visual test, use `npm run bench -- --mobile --fleet --root
/path/to/build --out .bench/fleet-before` and repeat with the candidate
root and a new output directory. Compare the two directories with
`npm run bench:compare -- .bench/fleet-before .bench/fleet-after`.
This fixture cycles through zero to 48 synthetic buses, including changes to
opacity, headlights and signs. It runs only in the fixed scene benchmark.

### Road buffer reuse

See the [measurements and trade-offs](road-reuse.md).

The endurance harness also marks the backing arrays of the streamed road
meshes and their beach copies. Use the same harness on both versions. Run
`node bench/compare-roads.mjs before.json after.json` on the two WebKit
files. It compares the smaller number of complete laps, ending at the first
sample on or after the last shared lap boundary. Check the printed durations
and use equal-length runs for frame rate comparisons.

`roadNewMiB` measures bufferData payloads. `roadUpdateMiB` measures
bufferSubData payloads. Their sum counts submitted bytes, including repeated
writes. The streaming CPU time includes the road flush. Ahead-of-camera
preparation runs separately and is added once in `streamAndPrepareMs`.
The surface and terrain flush, simulation, rendering and GPU execution are
outside this timer. Short operations can round to zero in WebKit.

For a visual check of the shoreline, decks, Ayalon channel and river use
`npm run bench -- --mobile --surfaces --root /path/to/build --out .bench/shore-before`,
repeat for the candidate, then run `npm run bench:compare` with the two
directories. The inventory counts live triangles inside the draw range.

### Scene streaming and resource lifetime

Run the [endurance benchmark](endurance.md) on the two builds in sequence,
using the current benchmark harness for both. Compare the two JSON files with
`node bench/compare-scene.mjs before.json after.json` as well as
`node bench/compare-endurance.mjs before.json after.json`.
The first command checks the buffer balance against independently counted
bufferData sizes at each sample. It shows explicit GL lifetimes, streaming
time through road flush and the first sample at or after each lap boundary.
The second command reports frame intervals and process memory. The camera
path and the renderer pixel ratio should match. Phone logs have their
[own data definitions](phone.md#scene-and-webgl-lifetime).

See [scene streaming results](scene-streaming.md) for the device limitations,
image comparisons and measurements.

### Predictive zoom-out

See [predictive streaming](predictive-streaming.md) for the implementation
and results. For an additional CPU stress test, run these commands sequentially.

```sh
node bench/endurance.mjs chrome .bench/cpu-before.json path/to/control 60 4
node bench/endurance.mjs chrome .bench/cpu-after.json . 60 4
node bench/compare-endurance.mjs .bench/cpu-before.json .bench/cpu-after.json
node bench/compare-scene.mjs .bench/cpu-before.json .bench/cpu-after.json
```

The optional final argument applies Chrome CPU throttling before navigation.
The default is 1. Keep the engine, rate, duration and network identical in
both runs. The zoom-out statistics cover the second half of each 30-second
lap. Rates above 1 exercise scheduling with less CPU time. They do not
emulate iOS memory limits or GPU performance.

### Persistent geometry workers

Run `node bench/check-runtime.mjs` to verify the real worker messages and
transferred arrays against cooperative preparation for every registered
worker recipe. This pass intentionally builds pages twice and must run
separately from timing tests. See [the v93 measurements](runtime-workers.md)
and [physical device diagnostics](phone.md) for the comparison and counters.

### GPU timing and frame pacing

See [v94 profiling and measurements](gpu-pacing.md) for the optional
`--gpu` endurance trace and [phone diagnostics](phone.md) for the
corresponding physical iPhone counters.

### Instance buffer reuse

See [the v93 and v95 comparison](instance-reuse.md) for CPU submission
time, WebGL buffer updates, zoom-out intervals and image comparisons.

### Display cadence and phase scheduling

Run `node bench/compare-pacing.mjs before.json after.json` on two
`--gpu` endurance runs recorded with the v96 harness. The traces include
browser timestamps, callback entry and application frame number.
See [frame pacing results](frame-pacing.md) and the optional
[phone calibration](phone.md#display-cadence-in-v96).
