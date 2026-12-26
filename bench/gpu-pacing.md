# Mobile GPU work and frame pacing (v94)

The camera and sun now share one packed instance buffer for static roof
fixtures, bus shelters and building details. In the shadow pass Three r160
uses the camera-visible prefix and additional potential shadow casters. The
colour pass draws the prefix in original order. Picking and simulation see
the full source order after the render, including if a callback throws.
The mobile path covers close views and pullbacks up to 1 km. City-wide
coast and correction meshes are split by location on mobile. Each part
stays intact and the actual vertex bounds drive culling.

The guard band varies from 32 to 48 metres across batches to stagger
refreshes. The cache checks how far each frustum plane could move inward
over the entire original tile sphere. When that could reveal an omitted
object, the batch is rebuilt. The first frame uses warmed buffers. New
packed buffers start in batches of about 4,096 instance rows per frame,
with a whole tile allowed to cross the budget. Pending tiles draw in full.
No model resolution, lighting, shadow resolution, simulation update interval
or screen resolution policy was changed.

## Reproduction

Run commands from the current checkout using the same Mac, browser build
and viewport. Supply a separate v93 map directory with its matching assets
as the control. Run the browsers sequentially and keep visual checks separate
from timing measurements. One lap takes 30 seconds. The outward half starts
at 15 seconds, with the previously problematic interval at 19–21 seconds.

```sh
node bench/endurance.mjs webkit .bench/before.json /path/to/v93 90 1 --gpu
node bench/endurance.mjs webkit .bench/after.json . 90 1 --gpu
node bench/compare-endurance.mjs .bench/before.json .bench/after.json
node bench/compare-gpu.mjs .bench/before.json .bench/after.json
```

Substitute `chrome` and a slowdown of 3 for the throttled check. Omit
`--gpu` from both recordings for normal endurance timing. The phone
snapshot has [its own recording instructions](phone.md).

GPU queries and sync objects are sampled every seventh frame if the previous
pair has retired. The poll uses a zero timeout, with at most one poll per
callback for twelve callbacks. The diagnostic never calls finish or flush.
A pending fence only means the submitted work hadn't signalled when checked.
The time after submission also includes unrelated browser activity. Timer
queries use GPU elapsed time, draw and shadow submission use CPU wall time,
and the route intervals use frame callbacks. These values overlap.

## Measured runs

Apple M4 Pro, 390 × 844 CSS pixels, mobile profile, same 30-second route
and local assets. Each pair uses matching diagnostics. These are desktop
browser measurements. The v93 iPhone completed ten laps at 25.3 FPS with
91 zoom-out gaps above 100 ms and a 191 ms worst zoom-out. No v94 iPhone
results are included below.

| Test | FPS before → after | Zoom-out p95 (ms) | Worst zoom-out (ms) | Zoom-out gaps >100 ms |
| --- | ---: | ---: | ---: | ---: |
| Chrome, 30 s, GPU and layer sampling | 59.77 → 59.83 | 18.4 → 18.4 | 18.7 → 18.7 | 0 → 0 |
| WebKit, 90 s, GPU probes | 58.63 → 58.09 | 19 → 19 | 106 → 130 | 1 → 2 |
| Chrome, 3× CPU, 60 s, GPU probes | 58.92 → 53.92 | 18.7 → 24.4 | 49.9 → 55.3 | 0 → 0 |
| WebKit, 60 s, probes off, reverse order | 58.59 → 58.65 | 19 → 19 | 94 → 119 | 0 → 1 |
| Chrome, 3× CPU, 30 s, reverse order | 58.44 → 58.17 | 19 → 19.1 | 44.6 → 40.7 | 0 → 0 |

In Chrome at normal speed, the sampled mean GPU interval went from 6.08 to
5.43 ms (257 samples each). GPU p95 went from 10.04 to 10.10 ms. Outward
GPU means went from 6.15 to 5.33 ms. The camera and shadow passes together
submitted 3.47 million triangles per frame before and 2.45 million after.
Mean CPU draw submission rose from 3.38 to 3.56 ms. The number of fences
pending at the next callback was unchanged at 16/257. The per-layer profile
also sampled triangle totals every 25 frames during this pair.

In WebKit, timer queries were unavailable. During the instrumented run 2/373
outward fence polls were pending in v94 versus 0/375 in v93. Mean CPU draw
submission increased from 4.57 to 5.48 ms. In the longest outward interval,
6 ms went to draw submission and 122 ms elapsed after it. At 19–21 seconds
the worst outward frame went from 58 to 65 ms. The two new outward gaps
above 100 ms occurred around 27.8 and 28.0 seconds into their laps. This
does not establish a single cause. The v94 repeat without probes still
had a 119 ms outward gap. Keep the iPhone test as a separate acceptance check.

Both throttled v94 runs dipped to the pre-existing adaptive
scale of 1.35, while both controls held 1.5. Treat GPU times in those pairs
as different workloads. Normal-speed Chrome and the profiled WebKit sweeps
held 1.5. The 30-second Chrome run used 51.0 KiB of buffer updates per frame
versus 36.8 KiB previously, down from 167.3 KiB in a prototype without
reuse. The lifetime high-water mark for tracked GL buffers went from 220.3
to 199.7 MiB. This does not bound total process memory. The profiled WebKit
process peaked at 2,462 MiB versus 2,530 MiB previously on the Mac. The repeat without probes reversed that
direction with 2,565 versus 2,320 MiB overall. Total memory improvement
is inconclusive.

## Visual validation

The four mobile, four desktop, four surface and six neighbourhood captures
matched v93 in all RGBA channels across 10,763,340 pixels. The separate
neighbourhood capture overlapped the LAN smoke test and is used only for
visual parity. Timings above come from sequential endurance runs. An
experiment staggering neighbourhood simulation updates changed pan and
night pixels and was removed before the final runs.
