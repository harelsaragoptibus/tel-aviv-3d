# Display scheduling and frame pacing in v96

The [subsequent iPhone run and final comparison with main](v96.md)
cover the full five-minute route and startup memory.

## What the phone data says about a 30 FPS ceiling

The completed v95 iPhone sweep recorded 8,982 callbacks in 300.009 seconds
(29.94 FPS). Grouping consecutive checkpoints 400–650 ms apart during the
sweep gave 576 windows. Of those, 49 exceeded 35 FPS and the highest was
39.67 FPS. That makes a continuous hard 30 Hz application callback limit
unlikely. Checkpoints cannot establish presentation rate or whether the
browser sometimes changes its cadence. The old render loop used Three's
animation loop directly without an explicit frame limiter.

The v96 [phone test](phone.md#display-cadence-in-v96) measures unloaded
animation callbacks, loaded browser timestamps, actual callback arrival and
how often a frame with up to 12 ms of work still sees a gap of 29 ms or
longer. The optional calibration is only in the LAN test build. It delays
renderer creation for a short measurement, so compare interaction once
the sweep starts.

## Changes

- The mobile loop reserves the next animation callback before doing work.
  It maintains one request, cancels while hidden, resumes on visibility and
  cancels on a thrown render error. There is no interval timer or extra draw.
  Desktop keeps the Three animation loop.
- v95 scheduled the nearby layers together every sixth frame and added
  street and bridge work every twelfth frame. On mobile, v96 spreads these
  tasks across phases and advances cache resets with their consumers.
  Models, layer update frequencies, culling distances, simulation step,
  adaptive resolution policy, lighting and shadow settings stay the same.
- The first trial still showed a preparation spike when facades and
  entrances ran together. The final trial separates those updates and
  avoids temporary colour arrays and repeated distance calculations
  when refreshing facade instances.

## Reproduction

Use the v96 benchmark scripts with separate app roots for v95 and v96.
Run sequentially on a quiet Mac with the same browsers. Each 60-second
trial covers two laps on a 390 × 844 touch viewport under the harness's
10 Mbps and 50 ms latency profile. Sweeps begin after simulation startup.
WebKit runs at native desktop speed. Chrome runs with 3× CPU slowdown.
Both include GPU probes.

```sh
npm test
node bench/endurance.mjs chrome .bench/cpu95.json "$V95" 60 3 --gpu
node bench/endurance.mjs webkit .bench/web95.json "$V95" 60 1 --gpu
node bench/endurance.mjs webkit .bench/web96.json . 60 1 --gpu
node bench/endurance.mjs chrome .bench/cpu96.json . 60 3 --gpu
for browser in web cpu; do
  for metric in endurance scene gpu pacing; do
    node bench/compare-"$metric".mjs ".bench/${browser}95.json" ".bench/${browser}96.json"
  done
done
```

In the pacing report, `prepP95` measures entry to draw submission start.
`workP95` ends at submission completion and `afterP95` covers the
remaining time to the next callback. Each phase column gives preparation
p95 for that application frame number modulo six. Times are in ms.
`rafFastPct` uses positive timestamp differences up to 21 ms and
`raf30Pct` uses 29–37 ms. `entryFastPct` uses actual callback arrival
time. `lateAfterShortPct` is the percentage of short callbacks (at most
12 ms) followed by a callback interval of at least 29 ms. The final interval
is excluded from cadence bins because the final callback has no draw row.

## Chrome results

| Chrome 3× CPU, 60 s per build | v95 | v96 |
|---|---:|---:|
| Mean FPS | 58.30 | 59.20 |
| Close-up FPS | 58.77 | 59.55 |
| Zoom-out FPS | 58.54 | 59.74 |
| FPS during 19–21 s of each lap | 54.61 | 58.97 |
| Zoom-out gap p95 (ms) | 20.6 | 18.6 |
| Worst zoom-out gap (ms) | 57.9 | 47.6 |
| Zoom-out gaps over 100 ms | 0 | 0 |
| All gaps over 100 ms | 2 | 2 |
| Longest gap overall (ms) | 152.0 | 155.7 |
| Pre-draw work p95 (ms) | 5.4 | 4.6 |
| Entry to submission completion p95 (ms) | 17.7 | 15.5 |
| Highest of six phase preparation p95s (ms) | 15.5 | 9.4 |
| Callback timestamp intervals up to 21 ms | 97.97% | 99.18% |
| Callback entry intervals up to 21 ms | 96.00% | 97.69% |
| Sampled pixel ratio | 1.35–1.50 | 1.50 |
| Peak tracked WebGL buffers (MiB) | 199.7 | 199.7 |

Both long Chrome gaps occurred on the inward leg around 6.9 and 8.3 s.
The sampled zoom-out GPU mean rose from 3.63 to 4.79 ms, and p95 rose from
5.28 to 8.69 ms. The adaptive resolution difference affects GPU comparisons.
One run per build cannot establish a stable speedup.

## Visual checks

Compared against the saved v95 outputs for the default desktop, mobile,
mobile surface and mobile memory-route suites. For reproduction run
`node bench/run.mjs --root <build> --out <unique-directory>` with no
flags, `--mobile`, `--mobile --surfaces` and
`--mobile --memory --network` respectively. Compare with
`bench/compare.mjs` or `bench/compare-memory.mjs` for the last pair.
Sixteen images matched exactly. Out of 10,763,340 pixels, 45 differed
in the mobile pan and 3 in mobile night (0.000446% of all pixels, largest
channel difference 50/255). Inspection showed no visible loss of detail.
Timing of moving layers differs, so do not assume bitwise parity for all
frames. These screenshots do not verify the physical device.

## WebKit results

We repeated the 60-second WebKit pair in reverse order. Both builds held
a pixel ratio of 1.5. Pooled FPS uses total frames divided by elapsed time.
Gaps are pooled across the four laps per build. The v96 prototype that
combined facade and entrance work is excluded from the final comparison.

| WebKit metric | v95 first | v96 first | v95 repeat | v96 repeat | v95 pooled | v96 pooled |
|---|---:|---:|---:|---:|---:|---:|
| Mean FPS | 58.38 | 57.74 | 57.97 | 58.45 | 58.18 | 58.09 |
| Zoom-out FPS | 58.20 | 57.68 | 57.97 | 58.50 | 58.09 | 58.09 |
| Zoom-out p95 (ms) | 19 | 20 | 19 | 19 | 19 | 19 |
| Worst zoom-out gap (ms) | 128 | 337 | 235 | 153 | 235 | 337 |
| Zoom-out gaps over 100 ms | 2 | 2 | 1 | 1 | 3 | 3 |
| All gaps over 100 ms | 4 | 6 | 5 | 4 | 9 | 10 |

Pooled WebKit FPS during the 19–21 s transition rose from 54.89 to
55.72. Neither build stalled above 100 ms within this narrow band. The
largest v96 zoom-out gap began at 26.066 s. It included 1 ms before draw,
5 ms in draw and 331 ms after submission. The next rAF timestamp advanced
337 ms. The repeat's worst gap at 27.000 s had 146 ms after submission.
v95 also had a long gap at 27.049 s with 231 ms after submission. These
three frames lacked individual fence samples. The trace cannot distinguish
GPU completion time, browser scheduling, garbage collection or other work
between callbacks. WebKit exposed no GPU timer.

The mobile schedule improved the throttled Chrome trial. WebKit results
do not show a sustained improvement. Neither desktop engine establishes
the actual iPhone rate. The 60 FPS and sub-100 ms goals remain unverified
on the phone.
