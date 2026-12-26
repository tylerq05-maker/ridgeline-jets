# Estates: gigantic mansions near the start (wave 1 of filling the open land)

Shared tools: `js/estate-kit.js` (`RJ.estate`), on top of the life kit: outlines, decks, glass walls, palace facades, domes, hedges, mazes, pools (`EK.water`), parked jets (`B.jet`), reactions to a low jet (`EK.react`), map entry (`EK.mark`), ground works in local metres (`EK.works`).

| Place | File | Where (x, z) | Fly through |
|---|---|---|---|
| Valmorane Palace | js/est-palace.js | -12150, 14700 | - |
| Casa Meridian (sea cliff) | js/est-cliff.js | 1745, 5350 | the ring house |
| Contrail House (jets) | js/est-jet.js, runway `contrail` in js/airports.js | -1000, -11000 | the gap under the wing |
| Mistfall House (waterfall) | js/est-falls.js | -11274, -1051 | the canyon, under the long bridge |

Checks: `estate.js` (pictures, cost), `feet.js`, `redo.js`, `runways.js contrail`, all in tools/transform. Swimmers are listed by feet.js because it does not know the pools.

Cost, same views before and after, software renderer (relative only), ms per frame:

| View | Low before | Low after | Medium before | Medium after |
|---|---|---|---|---|
| Palace, near | 98 | 115 | 334 | 357 |
| Palace, low | 125 | 123 | 583 | 575 |
| Cliff | 135 | 134 | 441 | 453 |
| Contrail House | 104 | 120 | 312 | 335 |
| Mistfall House | 132 | 134 | 407 | 442 |
| Castle (reference, unchanged) | 133 | 132 | 631 | 646 |
