# Spatial data files on mobile

## What changed

The road compiler runs the original survey, corrections and bridge pass in local Chrome. It records the outer limits of the actual triangles, including offset pavement edges and junction discs. Long roads get separate boxes so their length does not enlarge a whole neighborhood. Roads crossing a cell edge have one owner.

The four district files contain 597 spatial groups covering 25,405 independent roads and 890 roads affected by deck or channel clipping. The app restores the original road IDs and survey order, including roads without a visible surface. It runs the bridge pass for affected roads and saves the flat fragments. Only cells that enter the view expand into flat surfaces. Eviction uses the existing 160 m margin. Batches merge indices in survey order with junctions last, preserving overlapping paint and picking IDs. A change in the resident set requires a synchronous merge and upload.

The preview requests nearby tiles using the existing camera selection. All 52 tiles decoded to the same records as the earlier JSON files, including face order, coordinates, names and tree sizes. They shrank from 5,498,558 to 3,332,041 bytes in aggregate. Only the tiles actually requested count toward the network results.

The detail loader fetches **all four road files**. Navigation, collisions, traffic and placement still use the city-wide centerlines. The remaining packed surveys and models use reversible byte planes, signed deltas and gzip. The original files are available for fallback. Model downloads follow the detail survey and run during vegetation and furniture work. All model textures, animation frames, shadows and levels of detail are retained.

## How the comparison was run

The baseline was a snapshot of the working tree with [geometry streaming](streaming.md) already in place, before adding the district files. Both builds share Git HEAD `a51de7d`. Comparing against that commit alone would include the prior streaming work. Tests used headless Chrome 159.0.8154.113 on an Apple M4 Pro with ANGLE Metal. Each run opened a fresh browser. The harness serves local fixtures and blocks external services, including live traffic and weather.

The touch viewport was 390 × 844. Timing runs used scale factor 1. The separate memory route used device scale factor 3 with the app's 1.5 rendering cap. The first detailed frame had to include the material maps and street life. Pinch p95 pools completed probes, while the worst gap is the longest frame interval across runs, including handoff. See the [benchmark instructions](README.md) for the full protocol.

## Cold loading

| Connection | Preview median, seconds | Full detail median, seconds | Pinch p95, ms | Completed / missed | Worst gap, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10 Mbit/s, 50 ms | 1.68 → 1.51 | 21.86 → 15.81 | 41.0 → 43.6 | 136 / 0 → 97 / 1 | 73.1 → 141.0 |
| 50 Mbit/s, 30 ms | 0.82 → 0.79 | 9.87 → 9.25 | 46.3 → 48.7 | 41 / 0 → 38 / 0 | 69.9 → 68.8 |
| Loopback | 0.19 → 0.16 | 8.58 → 7.86 | 58.3 → 52.4 | 38 / 0 → 35 / 0 | 69.8 → 68.0 |

On the 10 Mbit/s profile the baseline took 21.86, 22.20 and 21.72 seconds. The new build took 16.78, 15.81 and 15.59 seconds. The 141 ms gap occurred at handoff in the first run. The next two runs peaked at 58.5 and 63.2 ms. The median of the longest gaps increased from 60.3 to 63.2 ms. One pinch had no measured response before the test ended in the third run. The faster profile took 10.02 and 9.72 seconds before, then 9.38 and 9.12 seconds. Its first candidate run included an 80.6 ms pinch during street furniture placement.

The transfer fell from 23.33 MB to 17.38 MB (25.5%). At 10 Mbit/s the new payload takes at least 13.9 seconds to transfer. Another 4.88 MB would have to leave the initial download just to fit within ten seconds of continuous transfer, before allowing for request delays, processing and rendering.

## Memory in MiB

| Metric | Streaming baseline | Partitioned |
| --- | ---: | ---: |
| Street layout | 757 / 764 | 463 / 449 |
| Building placement | 1,066 / 1,065 | 773 / 761 |
| Trees | 1,219 / 1,219 | 929 / 915 |
| Street furniture | 1,570 / 1,566 | 1,475 / 1,504 |
| Peak during loading | 1,754 / 1,761 | 1,670 / 1,702 |
| Peak including travel | 1,915 / 1,924 | 1,830 / 1,865 |
| Geometry attached to first view | 478 / 478 | 395 / 395 |
| Retained V8 heap after collection | 533 / 533 | 532 / 532 |
| Retained backing storage after collection | 735 / 735 | 661 / 661 |

Street layout peaked 40% lower on average. The route peak declined only 3.7%, from 1,919 to 1,847 MiB. Building placement is now the first phase above 500 MiB. The largest subsequent increase occurs during street furniture placement. These are samples of Chrome's main-isolate memory during each phase. They include allocations made in earlier phases and can miss transient peaks. Attached geometry, heap and backing storage overlap. None of these measurements establishes total process or GPU memory, or stability on an iPhone.

## Rendering and navigation

The four fixed views used 36 warm-up frames and 120 measured frame intervals each. Close-up performance was 59.95 → 60.00 FPS on touch and 60.00 → 60.02 FPS on desktop. The touch close-up submitted 3.25 → 3.00 million triangles. Shadow triangle counts matched. Touch frame interval p95 fell from 18.4 to 16.7 ms. Desktop p95 rose from 18.3 to 18.5 ms. On the memory route the worst synchronous jump increased from 64.0 to 73.5 ms.

All eight fixed captures and the six higher-density travel captures matched pixel for pixel, including the return after eviction. Tree placement and appearance fingerprints for 323,104 trees and city inventory totals matched. The offline street check compared 2,365,149 triangles across eleven surface layers, including ordered positions, picking IDs and kerb paint attributes. It runs separately from the performance measurements. With every district request returning an empty response, the original survey and model fallback also reproduced all four touch captures and the inventory.

To reduce the remaining memory and transfer costs, the city-wide simulation needs compact collision and route data that can operate independently of the detailed building and street furniture records. That would allow offscreen detail files to remain on the server. A physical iPhone Safari run is still needed to check the reported crash.
