# Speed: the first four locations

Measured without a graphics card (software renderer, 640 x 360), so only the ratio before : after says something. "Before" is the same build without the four location files. Milliseconds per frame, middle value of three alternating rounds. Two rounds of the same build differ by 15 to 30%, single values more.

| View | Medium | Low | Draw calls (Medium) | Triangles (Medium) |
|---|---|---|---|---|
| Great Dam, far | 405 → 422 (+4%) | 138 → 160 (+16%) | 315 → 342 | 1007k → 1023k |
| Great Dam, 1,000 m | 381 → 431 (+13%) | 118 → 139 (+18%) | 313 → 365 | 1046k → 1154k |
| Great Dam, 300 m | 438 → 480 (+10%) | 129 → 147 (+14%) | 312 → 378 | 1069k → 1290k |
| Great Dam, close | 468 → 645 (+38%) | 132 → 153 (+16%) | 315 → 366 | 1088k → 1418k |
| Sea Cliff Lighthouse, far | 461 → 451 (-2%) | 166 → 200 (+20%) | 380 → 402 | 1101k → 1139k |
| Sea Cliff Lighthouse, 1,000 m | 443 → 404 (-9%) | 147 → 154 (+5%) | 347 → 387 | 1084k → 1215k |
| Sea Cliff Lighthouse, 300 m | 527 → 501 (-5%) | 148 → 167 (+13%) | 350 → 377 | 1112k → 1328k |
| Sea Cliff Lighthouse, close | 776 → 624 (-20%) | 175 → 164 (-6%) | 343 → 359 | 1168k → 1512k |
| Alpine Lake, far | 646 → 603 (-7%) | 156 → 193 (+24%) | 330 → 350 | 1195k → 1222k |
| Alpine Lake, 1,000 m | 699 → 636 (-9%) | 190 → 198 (+4%) | 330 → 377 | 1209k → 1317k |
| Alpine Lake, 300 m | 504 → 619 (+23%) | 196 → 217 (+11%) | 356 → 413 | 1242k → 1384k |
| Alpine Lake, close | 479 → 610 (+27%) | 153 → 211 (+38%) | 352 → 403 | 1224k → 1364k |
| Canyon Bridge, far | 432 → 362 (-16%) | 141 → 131 (-7%) | 328 → 339 | 1075k → 1090k |
| Canyon Bridge, 1,000 m | 545 → 676 (+24%) | 136 → 118 (-13%) | 323 → 347 | 1140k → 1269k |
| Canyon Bridge, 300 m | 1140 → 1016 (-11%) | 133 → 139 (+5%) | 333 → 368 | 1222k → 1646k |
| Canyon Bridge, close | 672 → 586 (-13%) | 115 → 165 (+43%) | 354 → 381 | 1222k → 1924k |
| Home airbase | 500 → 459 (-8%) | 135 → 129 (-4%) | 369 → 388 | 1213k → 1248k |
| Far from all four | 444 → 469 (+6%) | 149 → 194 (+30%) | 357 → 355 | 1257k → 1263k |

## The same view with and without the new objects, in one running game
This removes the difference between two separately started games, but does not count the reshaped ground. Low, middle value of 7 to 13 pairs. It is lower than in the table above, so part of those differences is chance:

| View | Extra cost |
|---|---|
| Far from all four | 2% |
| Home airbase | 4% |
| Great Dam, close / 300 m | 8% / 14% |
| Alpine Lake, close | 9% |
| Sea Cliff Lighthouse, close | 23% |
| Canyon Bridge, close / 300 m | 29% / 23% |

The lighthouse, bridge and 300 m values are from the build one step earlier (since then: people moved onto real ground, some rocks and beach things added).

## Verdict
- **Away from the locations: target met.** 2 to 4% in the direct comparison; the kit's own calculation takes about 0.1 ms per frame or less.
- **At the locations: the 10% target is not met everywhere.** Medium: 5 of 16 views are over it (dam at 1,000 m and close, lake at 300 m and close, bridge at 1,000 m), 8 are faster than before. Low: 10 of 16 are over it, the worst being the bridge close up (+43%) and the lake shore (+38%). At the lake shore and the dam crest no single thing is expensive; people, traffic, buildings and shadows share the cost.
- Not measured: a real graphics card, a phone.

## What people and traffic cost (Medium)
| | Draw calls | Triangles | Calculation |
|---|---|---|---|
| 372 people | 7 | 209k | about 0.1 ms |
| 453 people | 7 | 225k | about 0.1 ms |
| 85 to 96 vehicles, boats, animals | 17 to 25 | 39k | 0.1 to 0.3 ms |
