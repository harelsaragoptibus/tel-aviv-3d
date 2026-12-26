# Physical phone diagnostics

From the repository root, with dependencies installed, run
`node bench/phone.mjs 192.168.1.23` with the Mac’s current private Wi-Fi IPv4
address. The default is loopback. Open the printed link on the same trusted
network. Keep the Mac awake. The HTTP link expires after four hours or when
the server stops. Anyone with the link and network access can read the app
snapshot and submit checkpoints. Keep it private.

The server injects the probe into a snapshot at startup. Restart after changing
the app. It writes to the printed local file under `.bench/phone/` and never
serves that file. The probe sends stage transitions, selected events and
half-second heartbeats for up to five minutes per page load. Background tabs
pause heartbeats. Live services used by the map are unchanged.

Use `tail -f` on the printed JSONL file. Group records by `run`, then sort by
`seq` since network deliveries can arrive out of order. Reloads have new IDs.
`received` is UTC on the Mac, `ms` is time since navigation on the client, and
`phone` is a user-agent hint for iPhone. Do not infer the browser from that hint.

- A stage normally marks entry. The detailed stage follows the first city
  draw. Simulation runs concurrently and emits separate life events.
- `geometryBytes` and `buffers` cover distinct backing stores attached to the
  city group at `sampledMs`. Zero sample time means no sample yet. The
  preview, worker scratch space and unattached data are excluded.
- `workers` and `busy` are current pool workers and outstanding tasks.
  `jobs` and `fallback` are cumulative.
- `uploadBytes` counts submitted WebGL buffer payloads, including rewrites.
  Numeric allocations have no payload. `textureCalls` counts observed texture
  calls. Neither counter measures GPU residency. Avoid adding these figures
  to geometry bytes or comparing them directly with Jetsam process totals.

The last saved stage narrows the investigation. A stall, loss of connectivity,
tab close or process kill can interrupt delivery. Check for missing sequence
numbers and correlate with device logs. Instrumentation adds overhead, so
use the regular benchmark suite for performance comparisons.

## Sustained navigation on the phone

Append `?sweep=1` before the fragment in the printed URL. This opts into a
five-minute camera sweep after the first detailed draw and simulation startup.
Leave the tab in the foreground. The probe logs `sweep-start`, elapsed time,
frame count, number of intervals over 100 ms, worst interval and `sweep-end`.
The final display shows the average frame rate. Exclude interrupted runs
(including hidden tabs) from FPS comparisons and preserve them for diagnosis.
The safety timeout is ten minutes from navigation in this mode. The ordinary
URL still allows manual exploration. An optional port follows the IP address.

The sweep reports the maximum duration for each phase (`*MaxMs`) and
the phase durations recorded in the frame that preceded the longest
callback interval (`*AtWorstMs`). All are rounded to whole milliseconds.

- `simulation` includes frame logic and camera updates up to the scene draw.
- `stream` includes synchronous cell activation and eviction for the scene.
- `roads` covers updating the ordered road layers, including index changes.
- `surfaces` covers the other street and terrain pages.
- `prefetch` covers speculative preparation across all streamed geometry layers.
- `render` includes culling, WebGL submission and any synchronous waits.

These are elapsed CPU-side timings. GPU execution, browser scheduling,
time between callbacks and unrelated work can contribute to a gap outside
these measurements. A page marked hidden during movement is a partial test.

### Scene and WebGL lifetime

The probe tracks resources created on the map context after renderer
construction. Each category (Buffer, Texture, VertexArray, Program,
Framebuffer, Renderbuffer) reports cumulative creations and explicit deletes
as well as their balance. Weak keys avoid retaining removed handles. A
context loss ends the usable series. GL resources freed only by garbage
collection may remain in the balance.

- `liveBufferBytes` records the requested buffer storage still outstanding.
  A second bufferData replaces the prior size. bufferSubData leaves it alone.
  `peakBufferBytes` includes startup. `freedBufferBytes` measures explicit
  deletes and `resizedBufferBytes` counts storage replaced by bufferData.
  These figures exclude texture bytes, driver copies and deferred releases.
- `resident` counts active scene pages including the eviction margin.
  `hits` and `misses` count fully staged and unfinished or cold entries in
  the synchronous update. `evicted` and `cancelled` cover released active
  and abandoned speculative pages. `readyBytes` estimates typed arrays
  waiting for activation, excluding in-progress work and object overhead.
- `ratio100` is the renderer pixel ratio multiplied by 100. `closeFrames`
  and `closeMs` cover intervals starting within 150 m of the camera target.
  `sweepP95Ms` is the cumulative 95th percentile of frame intervals rounded
  to milliseconds. 1001 represents everything over 1000 ms.
- Each phase reports its highest observed duration since the preceding
  checkpoint in `*WindowMs`. This separates isolated jumps from repeated
  stalls later in the run. A missing checkpoint loses that window only.

### Predictive zoom-out counters

- `predicted` counts preparation jobs started beyond the usual 160 m band.
  A job can be cancelled if the camera changes direction.
- `early` counts road and terrain cells merged ahead of visibility. These
  bypass the synchronous hit and miss counters. Include them when computing
  the fraction of entries ready on time, using (hits + early) divided by
  (hits + early + misses). An early entry can be evicted without being seen.
- `uploads` counts large mesh pages queued for early vertex upload. It
  measures requests. The GL counters separately record actual buffer bytes.
- As before, compare equal foreground intervals from `sweep-start`. The
  outward half of each 30-second cycle begins at 15 seconds. Inspect
  `streamWindowMs`, `prefetchWindowMs` and `renderWindowMs` near 25–29
  seconds into each lap. Do not add maxima from different frames.

### Runtime workers and per-lap timings (v93)

- `runtimeJobs` counts dispatches after startup. `runtimeHits` counts results
  consumed on entry or early activation, including those that still need a
  local correction. `runtimeLate` counts arrivals that required a synchronous
  rebuild while the lane was busy. `runtimeDropped` counts replies ignored
  after cancellation or a late arrival. The same job can be both late and
  dropped. A completed page can also be evicted before use. `runtimeFailed`
  includes cloning, kernel and reconstruction failures.
- `outFrames` and `outMs` give the exact count and rounded total duration of
  intervals starting in the outward half of the route. Calculate zoom-out
  FPS as 1000 × outFrames / outMs. `outSlow` counts gaps over 100 ms before
  rounding. `outWorstMs` and `outP95Ms` report the longest and 95th percentile
  intervals rounded to milliseconds. The percentile histogram caps at 1001.
  `*AtOutMs` gives the phase timings for the longest rounded outward interval.
- Each checkpoint retains the previous completed 30-second lap number in
  `lap`. For each distinct lap 1–10, inspect `lapWorstMs`, its start offset
  `lapAtMs`, the count `lapSlow`, and the maximum synchronous page update
  `lapStreamMs`. These cover zoom-out only. The maximum update and longest
  gap can occur on different frames. Checkpoint windows are still useful
  for comparing to earlier builds that lacked exact outward counters.

### GPU and pacing diagnostics (v94)

The automatic sweep enables the profiler only after simulation startup.
`node bench/phone-summary.mjs old.jsonl new.jsonl` separates reloads and
reports phone runs. Add `--desktop` to select local smoke runs instead.
Compare only completed foreground runs and check missing sequence numbers,
events and pixel ratios first. A page with no sweep or an incomplete
recording alone cannot establish a crash.

- `timingFrames` counts draws. Divide `drawTotalUs`, `shadowTotalUs`,
  `colorTriangles` and `shadowTriangles` by this count for per-frame
  averages. Shadow submission time is part of CPU draw time. Submitted
  triangles include geometry ultimately clipped by the GPU.
- `timerSupported` indicates EXT_disjoint_timer_query_webgl2. With a
  nonzero `timerSamples`, divide `gpuTotalUs` by that count for mean
  elapsed GPU microseconds across sampled draws. `gpuMaxUs` is a sampled
  maximum. `gpuDisjoint` counts discarded disjoint samples. `outGpu*`
  covers samples started while zooming out. Missing samples mean unknown.
- `fenceSupported` indicates sync availability. `fencePending` counts
  non-signalled fences at the next callback out of `fenceSamples`.
  `outFencePending` and `outFenceSamples` cover the outward half.
  `fenceMaxFrames` counts callbacks through the last poll, capped at 12.
  `fenceErrors` counts creation failures and failed waits. `pollMaxUs`
  helps identify diagnostic overhead. Even a zero-timeout call has a cost.
- At the longest outward gap (`outGapUs`), `drawAtOutUs` includes
  `shadowAtOutUs`. `outsideAtOutUs` runs from the end of draw submission
  to the next frame callback. It includes other browser work, scheduling,
  GC and possible GPU backpressure. `fenceAtOut` is 0 for unknown, 1 for
  signalled or 2 for pending. A signalled fence at the next callback cannot
  tell how long completion took or when a frame reached the screen.

These counters do not measure Safari process memory. Geometry samples exclude
transient packed copies restored before sampling. GL buffer accounting covers
their uploaded storage. See [GPU timing and pacing](gpu-pacing.md).

### Display cadence in v96

Use `?sweep=1&pace=1` before the fragment to include calibration. On the LAN
preview only, the preview module waits for 250 ms of warm-up and at least
1,500 ms of animation callbacks before creating WebGL. A visibility change
restarts that measurement. This adds time to startup. Exclude these runs
from ordinary load-time comparisons. The same five-minute sweep begins when
detail and simulation are ready. Run `node bench/phone-summary.mjs <log>`.

- `idleFrames / idleMs × 1000` measures unloaded callback cadence.
  `idleFast` counts timestamp intervals up to 21 ms and `idle30` counts
  29–37 ms intervals. `idleOther` covers the remainder.
- `rafFast`, `raf30` and `rafOther` use the same bins during the sweep.
  `entryFast` and `entry30` measure actual callback arrival times instead.
  `fastStreak` is the longest sequence of entries at most 21 ms apart.
- `shortWork` counts intervals whose previous callback took at most 12 ms
  through draw submission. `shortThenLate` counts those that still took at
  least 29 ms to the next callback. Work after submission and delays in
  presentation or callback scheduling can all affect that count.
- `firstPhase` and `prepUs0` through `prepUs5` group cumulative pre-draw
  time by application frame modulo six. This preserves the offset between
  simulation readiness and periodic layer updates.

An unloaded result near 60 with regular fast intervals under load argues
against a fixed 30 Hz callback limit. A calibration near 30 merits a repeat
with the same browser and power settings. Neither result measures the
display's actual presentation rate or identifies a particular iOS policy.
