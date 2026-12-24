# The ten hangars

Before (left) and after (right), the same jet and the same settings (Medium): `<hangar>.jpg`. `paints.jpg` shows black, gold, white and chrome jets.

| Hangar | Centrepiece | Small events |
|---|---|---|
| Airbase | yellow bridge crane with an engine on its hook, open doors at dusk | scramble alarm, runway takeoff |
| Carrier | the island tower, sun low over a glittering sea | catapult launch |
| Bunker | round blast door with a lit shaft behind it | red alert |
| Stealth | a flying wing of light behind a wall of fins | searchlight |
| Desert | natural rock arch and mesas | runway takeoff, dust twister |
| Arctic | timber arch hall, glacier and aurora | snowstorm |
| Sci-fi | plasma column, ringed planet outside | scan sweep |
| Jungle | giant tree growing through a ruined hangar, waterfall | lightning |
| Cave | cave mouth onto snowy peaks, meltwater fall | fly-by |
| Flying | cloud canyon at sunset, islands on a real sea | wingman |

## How it is built
- `js/hangars-kit.js`: building kit. Light is baked into the corner points, everything with the same surface is one mesh, surfaces and skies are painted once on the graphics card.
- `js/hangars-scenes.js`: the ten scenes, each returns its camera (`view`), lights, `studio` (what metal reflects) and `grade`.
- `js/hangars.js`: crew, vehicles, events, sound, trophies, loading and freeing. `js/main.js` (HV part): camera, reflections, contact shadow, wheels on the ground.

## Cost, before and after
Software renderer, F-22, 1366x768: only the ratio means something, not a frame rate. Two views each (front / turned).

| Hangar | Medium | Low | Draw calls, turned view, Medium |
|---|---|---|---|
| Airbase | -17 % / -20 % | -37 % / -40 % | 882 to 336 |
| Carrier | +6 % / -3 % | +11 % / +6 % | 793 to 234 |
| Bunker | -12 % / -14 % | -20 % / -30 % | 674 to 343 |
| Stealth | -21 % / -24 % | -38 % / -38 % | 638 to 290 |
| Desert | -6 % / -10 % | +5 % / -7 % | 573 to 212 |
| Arctic | -1 % / -11 % | -7 % / -22 % | 962 to 313 |
| Sci-fi | -18 % / -19 % | -31 % / -34 % | 584 to 333 |
| Jungle | +10 % / -2 % | +22 % / +1 % | 265 to 227 |
| Cave | -1 % / 0 % | -19 % / -21 % | 313 to 266 |
| Flying | +1 % / +6 % | -39 % / -27 % | 147 to 133 |

Memory: five rounds through all ten hangars end with the same number of textures (101). Before, about one was left behind at every change.

Known weak points: the jungle's opening view on Low costs about a fifth more than the old, nearly empty scene; snow on the peaks outside the cave is soft; not timed on a real graphics card.
