# Speed: the first four locations

Measured without a graphics card (software renderer, 640 x 360), so only the ratio before : after says something; these are not real frame rates. "Before" is the same build without the four location files.

Method: two games side by side, one before and one after, frozen between measurements so that they do not disturb each other. They take turns, four frames each, 8 rounds on Low and 5 on Medium. The machine can only make a frame slower, never faster, so the figure is the mean of the 10th, 20th and 30th percentile of all frames. Repeating a view gives the same percentage within about 1 to 3 points. "Was" is the state before this speed pass (processor time per frame, less exact: about 5 points).

| View | Low, was | Low, now (ms) | Medium, was | Medium, now (ms) | Draw calls (Medium) | Triangles (Medium) |
|---|---|---|---|---|---|---|
| Great Dam, far | +7% | 119 → 119 (**+1%**) | +4% | 379 → 385 (**+1%**) | 296 → 324 | 989k → 1002k |
| Great Dam, 1,000 m | +7% | 94 → 98 (**+4%**) | +12% | 367 → 394 (**+8%**) | 328 → 384 | 1059k → 1156k |
| Great Dam, 300 m | +19% | 110 → 117 (**+6%**) | +6% | 428 → 448 (**+5%**) | 324 → 383 | 1077k → 1231k |
| Great Dam, close | +12% | 111 → 119 (**+7%**) | +2% | 504 → 554 (**+10%**) | 317 → 356 | 1088k → 1306k |
| Sea Cliff Lighthouse, far | +0% | 141 → 146 (**+4%**) | +0% | 438 → 442 (**+2%**) | 370 → 393 | 1101k → 1130k |
| Sea Cliff Lighthouse, 1,000 m | +8% | 116 → 124 (**+6%**) | +13% | 357 → 382 (**+7%**) | 339 → 400 | 1084k → 1233k |
| Sea Cliff Lighthouse, 300 m | +13% | 111 → 119 (**+8%**) | -4% | 505 → 490 (**-3%**) | 342 → 388 | 1112k → 1309k |
| Sea Cliff Lighthouse, close | +18% | 133 → 138 (**+4%**) | -25% | 773 → 547 (**-29%**) | 335 → 363 | 1168k → 1471k |
| Alpine Lake, far | +4% | 136 → 140 (**+3%**) | +2% | 511 → 516 (**+1%**) | 318 → 339 | 1163k → 1190k |
| Alpine Lake, 1,000 m | +10% | 137 → 142 (**+4%**) | +9% | 602 → 608 (**+1%**) | 321 → 388 | 1194k → 1277k |
| Alpine Lake, 300 m | +13% | 143 → 149 (**+4%**) | +0% | 477 → 483 (**+1%**) | 349 → 419 | 1242k → 1373k |
| Alpine Lake, close | +12% | 144 → 150 (**+5%**) | +5% | 443 → 472 (**+7%**) | 345 → 407 | 1224k → 1354k |
| Canyon Bridge, far | +8% | 104 → 107 (**+3%**) | +9% | 323 → 338 (**+5%**) | 319 → 327 | 1072k → 1083k |
| Canyon Bridge, 1,000 m | -4% | 96 → 98 (**+3%**) | +12% | 523 → 547 (**+5%**) | 314 → 363 | 1134k → 1253k |
| Canyon Bridge, 300 m | +17% | 101 → 114 (**+13%**) | -11% | 956 → 761 (**-20%**) | 324 → 375 | 1216k → 1419k |
| Canyon Bridge, close | +21% | 105 → 123 (**+17%**) | -1% | 546 → 514 (**-6%**) | 346 → 389 | 1218k → 1723k |
| Valley of the home airbase (air start) |  | 131 → 135 (**+3%**) |  | 863 → 857 (**-1%**) | 325 → 342 | 1244k → 1246k |
| Far from all four |  | 140 → 142 (**+2%**) |  | 453 → 469 (**+3%**) | 363 → 370 | 1258k → 1264k |

## Verdict (target: no more than about 10% over before)
- **Away from the locations: met**, 0 to 3%.
- **Great Dam, Sea Cliff Lighthouse, Alpine Lake: met** on Low and Medium. The road on the dam sits exactly on the limit on Medium (+9% and +11% in two runs; the table shows their mean).
- **Canyon Bridge: met on Medium, not met on Low** at 300 m (+13%) and on the bridge itself (+17% and +19% in two runs, was +21%). What is left is the bridge itself: cables, railings and lattice towers, plus the people on it. Cutting further takes the railings or the crowd away, so it stays.
- Not measured: a real graphics card, a phone.

## What was done
- The fixed buildings of a place are joined and cut into squares (`cells`, see LIFEKIT.md): full detail only in the squares round you, hidden squares cost nothing, one simple mesh from far away.
- Low: detail within 12 m, the simplest version sooner, distant people are three blocks and end at 450 m, vehicles switch to their simple model sooner and small ones end sooner (their riders with them).
- Big surfaces that cross a square's border belong to all squares they touch, so no holes open where two detail levels meet.

## What people and traffic cost (Medium)
| | Draw calls | Triangles | Calculation |
|---|---|---|---|
| 372 people | 7 | 209k | about 0.1 ms |
| 453 people | 7 | 225k | about 0.1 ms |
| 85 to 96 vehicles, boats, animals | 17 to 25 | 39k | 0.1 to 0.3 ms |
