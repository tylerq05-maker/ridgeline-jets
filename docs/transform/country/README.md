# The open country

`js/loc-country.js`: 44 villages in land that had nothing, 14 of them beside the motorways and railways, 30 in the wide gaps around the start area. Pictures: `before-after.jpg` (left before, right after).

- Four kinds: church, windmill (turning), wind farm (turning), football pitch with players; in dry land mud houses, palms and round irrigated fields.
- Each has two streets with cars and lamps, 20 to 30 homes, two farms, hedged fields, a tractor, walkers, a green with people, grazing animals, lit windows at night, birds and voices. Houses, barns, mills and masts are solid.
- Wild trees are kept off by one `works` site per village; terrain heights are unchanged by it.
- The motorways, railways (8 routes, trains and traffic) and the ships were already there. Four open-sea spots were tested: six ships round the player each time.

## Cost
All villages share one set of models. A village is about 0.3 to 0.7 MB (the first of each kind up to 1.4 MB), no new textures. The longest single building step in the test was 12 ms.

Software renderer, relative only, these are not frame rates; views at 380 m to 1.6 km from a village:

| | Low | Medium |
|---|---|---|
| two closest views, 6 alternating runs, median | +4 to +8 % (best times +1 to +9 %) | |
| five views, best times | | -11 to +3 % |

A flight at 250 m/s past three villages on Low: frames over 16 ms 3 and 7 before, 3 and 6 after (408 steps each).

## Fixed on the way
Solid boxes further out than a location's radius did nothing: the lower half of the castle ramps at Emberspire, Hearthfire and Sunring. `js/lifekit.js` now checks as far out as the boxes reach. Castle village houses and the Tidewatch harbour are solid too.

Not tested: a real graphics card, a phone.
