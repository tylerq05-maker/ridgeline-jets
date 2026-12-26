# Homes, farms, small towns and roads (wave 2 of filling the open land)

596 places and 170 pieces of road between the big locations. Engine `js/homes.js` (`RJ.homes`), shared buildings `js/homes-models.js`, layouts `js/homes-green.js`, `js/homes-wild.js` and `js/homes-small.js`, positions `js/homes-data.js`. How to add a kind: docs/transform/LIFEKIT.md, "Homes, farms and small towns".

| Group | Kinds |
|---|---|
| Big places, 155 (about 850 m across, on the roads) | market town, dairy farm, orchard, flower farm, winery, horse ranch, country palace, manor, hilltop villa, garden ring, maze, golf course, open-air concert, drive-in cinema, glasshouses, forest lodge, lake house, campsite, treetop village, hacienda, mud-brick village, oasis, roadside stop with a giant (doughnut, cup, boot, cone, cactus), mirror power station, circle farm |
| Single homes, 441 (about 270 m across, `s-…`) | farm, hamlet, pool villa, disc house, turned house, sky gate, country seat, windmill, chapel, standing stones, field pattern, nursery, vineyard, star watch, forest cabin, hull house, adobe house, desert villa, glass pyramid, cattle ranch, desert camp |

Left open on purpose: mountains and steep land, rivers and valleys, runway ends, and the two areas reserved for the racetrack (2400, -13400, radius 1500) and the safari park (1800, -25400, radius 1700).

**Loading in two steps.** `S.build` makes only the far version, one mesh (about 0.07 s). `S.close()` makes the rest (copies of the buildings, gardens, people, animals, cars) when the jet comes near; test tools must wait for it as well.

**Size.** Single homes are laid out at 1 and then made 1.6 times larger (`grow` in js/homes.js), so they can be seen from a jet. People, animals and cars keep their size.

**Fly through:** open barns, the garden ring's arches, the doughnut, all sky gates (about 90 m between the towers, 39 m of height below the house).

Flat dry land with nothing within about 600 m, measured on a grid, before and after wave 2:

| Round the map's middle | Before | After |
|---|---|---|
| 15 km | 83 % | 15 % |
| 30 km | 82 % | 32 % |
| 60 km | 76 % | 63 % |

