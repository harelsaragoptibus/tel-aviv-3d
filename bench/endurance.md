# Sustained pan and zoom

The dynamic buffer changes cut WebGL update traffic by **92.9%** in the five-minute sweep. **Neither the 500 MiB memory goal nor a sustained 60 FPS was reached.** The resident memory peak barely changed and the updated build spent longer at high memory. This result does not establish a fix for iPhone tab termination.

## Five minutes per build

One sequential pair on an Apple M4 Pro using macOS Playwright WebKit 26.5, with the road and terrain streaming build as the baseline. Each run moved the camera continuously through ten 30-second laps after the simulation became available. The test used a 390 × 844 touch viewport at device scale 3, daylight, a shared 10 Mbps connection and 50 ms request delay. Both runs kept the same sampled render scale of 1.5. The camera was scripted, so the timings exclude touch input latency.

| Measurement | Before | After |
| --- | ---: | ---: |
| Completed laps | 10 | 10 |
| Frame intervals | 17,580 | 17,612 |
| Average FPS | 58.60 | 58.70 |
| Close-up FPS below 150 m camera distance | 58.55 | 58.59 |
| Frame time p95 | 19 ms | 19 ms |
| Close-up frame time p95 | 19 ms | 20 ms |
| Worst interval | 140 ms | 119 ms |
| Intervals over 100 ms | 8 | 10 |
| Dynamic updates, MiB | 5,307.2 | 379.3 |
| Dynamic updates, KiB per frame | 309.1 | 22.1 |
| Dynamic update calls | 724,624 | 250,862 |
| New buffer payload, MiB | 1,533.7 | 1,533.8 |
| Peak WebContent RSS, MiB | 2,506 | 2,508 |
| Median WebContent RSS, MiB | 1,856 | 2,321 |
| Final WebContent RSS sample, MiB | 1,858 | 1,502 |

The frame rate difference is too small to infer a speedup from one pair. Neither run reported a crash, context loss or missing simulation models. Both peaked at 449 geometries and 84 textures in Three's renderer counters. Close-ups took about 51.5 seconds of each run.

| Median WebContent RSS, MiB | Minute 1 | Minute 2 | Minute 3 | Minute 4 | Minute 5 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before | 1,818 | 1,851 | 1,856 | 1,856 | 1,858 |
| After | 2,504 | 2,506 | 2,319 | 2,322 | 1,498 |

The timing of memory drops differed substantially. The final sample alone would make this look like an improvement. The updated run peaked 83 seconds into the sweep and stayed above budget even after the last drop. The test used no forced garbage collection. RSS samples cover one WebContent process, exclude the separate GPU process and can miss brief spikes. iOS uses different memory accounting.

## What changed

- Packed instance arrays now submit only the active prefix. Empty batches skip updates. Pedestrian uploads happen after the last simulation writer, including people added at crossings and terraces.
- Tree edits accumulate a pending span across hidden frames. The close-up renderer reuses a row index array, allocates compact copies only for partially visible batches and skips unchanged rows. Picking still uses the original instance order.
- The app keeps the same models, camera thresholds, lighting, shadows and resolution policy. Unit tests exercise the installed Three.js upload code against a mock WebGL2 buffer and check the visible bytes, including shrink and regrowth.

The WebGL figures count cumulative payloads. Repeated writes to existing buffers use `bufferSubData`. New data stores use `bufferData`. A large fall in the former can coexist with high resident memory. The latter still accounted for roughly 151.5 MiB per lap after the first. External services were blocked in the sweep, so the empty live transit batches exaggerate the potential savings on a busy live feed.

See [benchmark commands](README.md#five-minute-pan-and-zoom) and [physical phone diagnostics](phone.md) for reproduction.

## Visual checks and independent Chrome measurements

All **18 fixed captures** had zero changed pixels and zero channel difference. The inventory and tree checks matched across builds, including the placement and picking order of 323,104 trees. These Chrome comparisons ran separately from the timed sweep.

| Check | Views | Changed pixels |
| --- | ---: | ---: |
| Desktop overview, close, pan and night | 4 | 0 |
| Mobile equivalents | 4 | 0 |
| Mobile with a synthetic fleet of 0–48 buses, including fades and signs | 4 | 0 |
| Rothschild, Azrieli, Jaffa, park, Savidor and return | 6 | 0 |

The synthetic vehicles exercise the rendering code. Their placement follows the camera target without road matching. The short Chrome mobile close-up measured 60.01 FPS on both builds. The separate mobile neighborhood run recorded a main-isolate memory peak of 1,371.1 → 1,382.2 MiB. After travel and collection, retained heap was 504.7 MiB on both builds and backing storage was 440.8 → 440.7 MiB. Initial attached geometry stayed at 274.6 MiB. These measures overlap and cannot be added to WebContent RSS.

## Remaining uploads

A separate two-lap Chrome trace tagged Three.js attribute arrays of at least 32 KiB with their creation stacks using a WeakMap. The first lap issued 170.66 MiB of `bufferData` payloads and the second issued 151.43 MiB. On lap two, **87.72 MiB (57.9%)** traced to [merged road geometry](../road-surfaces.mjs#L163). Another 10.31 MiB was untagged. The extra stack instrumentation ran outside both five-minute measurements.

When the active set changes, `flush()` disposes the previous road meshes and rebuilds the merged layers, including the contributions of unchanged cells. A follow-up experiment could reuse bounded buffers for these layers while checking survey order, picking, markings and beach copies. The trace identifies allocation traffic. It does not prove a leak or identify the cause of the phone termination.

## Physical iPhone follow-up

The first on-device sweep recorded 1,303 frame intervals in 68.88 seconds before the page reported that it was hidden. That is **18.9 FPS**, with 92 intervals over 100 ms and a worst interval of 1,712 ms. The phone completed two 30-second laps. There was no recorded context loss or script error during that interval. The tester reported choppy movement with no observed crash.

This is a partial run. A new page load appeared later, with no recorded cause. The phone used the diagnostic server over Wi-Fi with live services enabled. Its checkpoints measure attached geometry and cumulative uploads, and cannot establish whole-process memory usage. There is no matched physical-device baseline for this route.
