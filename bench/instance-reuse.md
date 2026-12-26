# CPU rendering and instance reuse in v95

The reference is v93, the persistent worker build. This comparison measures
the whole revision, including the spatial coast and correction meshes kept
from v94. It cannot isolate the contribution of each change.

- Vehicles and pedestrians keep the last published Float32 bit patterns per
  attribute. Unchanged rows at either end of the active prefix require no
  upload. A changed span is merged with any unconsumed span from a culled
  draw. The range record is reused. Snapshot capacity grows geometrically
  up to the attribute size and is collectible with the attribute.
- Close views reuse packed tree matrices and colours within a conservative
  14–21 m guard band. Camera and shadow coverage, source versions, geometry
  and counts determine when to rebuild. The original rows are restored for
  picking and simulation. Roof and stop batches use their original buffers
  again, removing the repeated packing introduced in v94.
- The scene, world and fixed batches avoid recomputing constant local
  transforms. Empty, uncullable instance leaves skip material setup during
  rendering. Their previous visibility is restored even if rendering throws.

## Matched measurements

Each run uses two 30-second laps after simulation startup, with the same
mobile camera path, scene settings and GPU instrumentation on the same Mac.
The zoom-out is the second half of each lap. Each pair is a single trial.
These are desktop browser measurements. Device validation requires a
separate five-minute foreground sweep.

| Metric | Chrome 3× CPU v93 | Chrome 3× CPU v95 | WebKit v93 | WebKit v95 |
|---|---:|---:|---:|---:|
| Mean FPS | 58.82 | 59.37 | 58.47 | 58.00 |
| Close-up FPS | 59.18 | 59.56 | 58.44 | 57.53 |
| Zoom-out FPS | 59.20 | 59.83 | 58.13 | 58.13 |
| Zoom-out p95 gap (ms) | 19.1 | 18.6 | 19 | 19 |
| Longest zoom-out gap (ms) | 49.4 | 40.6 | 148 | 119 |
| Zoom-out gaps over 100 ms | 0 | 0 | 2 | 1 |
| All gaps over 100 ms | 2 | 2 | 4 | 8 |
| Longest gap (ms) | 174.5 | 158.8 | 148 | 124 |
| Mean draw submission (ms) | 10.74 | 7.87 | 4.34 | 3.87 |
| Mean zoom-out submission (ms) | 10.89 | 7.89 | 4.42 | 3.83 |
| Zoom-out p95 submission (ms) | 13.6 | 9.9 | 5 | 5 |
| Buffer updates per frame | 14.03 | 7.90 | 14.17 | 7.93 |
| Updated KiB per frame | 36.20 | 25.13 | 36.06 | 25.50 |
| Buffer allocation traffic (MiB) | 127.47 | 127.77 | 127.44 | 127.76 |
| Peak tracked WebGL buffers (MiB) | 220.3 | 199.7 | 220.3 | 199.7 |
| Tracked buffers at finish (MiB) | 171.5 | 151.2 | 171.5 | 151.1 |

Rendering used a pixel ratio of 1.5 throughout both pairs. Both builds had
129 runtime worker hits per run, with no failures or late results. Per-frame
updates count `bufferSubData`. Allocation traffic counts cumulative
`bufferData` bytes, including replacement storage. The gain came from
sending fewer updates. Total new buffer traffic stayed almost flat.
Chrome created 1,251 → 1,296 buffers and WebKit created 1,248 → 1,295.
The CPU snapshots also cost some memory. Peak sampled Chrome JS heap was
1,472 → 1,506 MiB and WebKit WebContent RSS was 2,447 → 2,108 MiB.
The buffer figures alone cannot establish total application memory or iOS
stability.

Draw submission measures elapsed CPU-side time including any synchronous
waits. The Chrome GPU timer increased from 4.10 to 4.74 ms on average
and 6.78 to 8.90 ms at p95. Fences pending at the first poll on zoom-out
fell from 227/254 to 114/256. WebKit exposed fences only. In the first
v95 WebKit trial the 119 ms zoom-out gap at 24.95 s included 4 ms in draw
submission, then 114 ms between submission and the next callback. That
frame had no fence sample. None of 249 sampled zoom-out fences was pending.
Time after submission may include deferred GPU work, browser scheduling,
presentation or garbage collection. The trace cannot distinguish them.

## Reverse-order WebKit check

We repeated the same 60-second sweep with v95 first. Both runs held the
same 1.5 pixel ratio. Below, pooled FPS divides total frames by total elapsed
time, means weight each draw equally, and stall counts sum both runs.

| WebKit metric | Repeat v93 | Repeat v95 | Pooled v93 | Pooled v95 |
|---|---:|---:|---:|---:|
| Mean FPS | 58.45 | 58.17 | 58.46 | 58.08 |
| Zoom-out FPS | 58.40 | 57.80 | 58.27 | 57.96 |
| Mean submission (ms) | 4.47 | 3.84 | 4.41 | 3.85 |
| Mean zoom-out submission (ms) | 4.46 | 4.03 | 4.44 | 3.93 |
| Buffer updates per frame | 14.22 | 7.97 | 14.19 | 7.95 |
| Updated KiB per frame | 36.25 | 25.49 | 36.15 | 25.50 |
| Worst zoom-out gap (ms) | 107 | 165 | 148 | 165 |
| Zoom-out gaps over 100 ms | 1 | 3 | 3 | 4 |
| All gaps over 100 ms | 2 | 6 | 6 | 14 |

The 19–21 s transition improved from 53.76 to 55.48 FPS across four laps,
with a worst gap of 148 → 77 ms. The v95 pullback stalls were later, around
24–25 s and 28–29 s. The three repeat stalls spent 3–4 ms in submission
and 102–160 ms after it. No sampled outward fence was pending in the repeat
(0/247 for v95), but none of the four v95 stalls had a fence measurement
on its own frame. The fixed transition improved while the overall zoom-out
goal remains unmet. The repeat WebContent RSS peaks went the other way,
2,340 → 2,552 MiB, so the smaller tracked buffer peak did not establish a
reduction in total process memory.

## Visual checks and reproduction

All 18 deterministic Chrome images matched the archived v93 RGBA output
exactly across 10,763,340 pixels. These include mobile and desktop day,
night and close views, mobile surface checks and six memory-route views.
This tests the selected poses. It cannot establish parity on every animation
frame or on a physical iPhone.

Run each pair sequentially on a quiet machine. Point V93 at the saved
reference application directory, including its original assets. The repeat
uses separate output paths and runs the candidate first.

```sh
npm test
node bench/endurance.mjs chrome .bench/cpu93.json "$V93" 60 3 --gpu
node bench/endurance.mjs chrome .bench/cpu95.json . 60 3 --gpu
node bench/endurance.mjs webkit .bench/web93.json "$V93" 60 1 --gpu
node bench/endurance.mjs webkit .bench/web95.json . 60 1 --gpu
for pair in cpu web; do
  for report in endurance scene gpu; do
    node bench/compare-"$report".mjs ".bench/${pair}93.json" ".bench/${pair}95.json"
  done
done
```

For each build run `node bench/run.mjs --root <build> --out <unique-dir>`
separately with no flags, with `--mobile`, with `--mobile --surfaces` and
with `--mobile --memory --network`. Compare each pair with
`node bench/compare.mjs <before> <after>`, using `bench/compare-memory.mjs`
for the last pair. Keep the [iPhone sweep](phone.md) separate and check for
missing checkpoints, background time and changes to render scale.
