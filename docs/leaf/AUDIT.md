# Ninja village: audit before the rebuild

Written from a full read of the old `js/village.js` (1,801 lines), the old pictures in this folder, renders of the
model on its own, and measurements in the running game. Positions below use the *plan coordinates* of the new code:
**v** runs out from the carved rock the way the faces look, **u** runs sideways, metres, origin at the site centre.

## What is imported
| | |
|---|---|
| `assets/landmarks/leaf.glb` | The village model by kyrox (Sketchfab, CC BY 4.0). Scaled to 6 km, standing in open ocean. Holds the great rock, its carved faces, and a small round town about 3 km across at 200–260 m above the sea. |
| `assets/landmarks/dragon.glb` | Black dragon by 3DHaupt (CC BY-NC 4.0), perched on the highest cell of the rock. |

Both stay exactly as they are, with their credits.

## What was generated
Everything else: a plateau to about 8.5 km, 8,441 houses, 6,993 trees, 3,546 lamps, 23 bridges, a full-circle wall,
towers, farmland, smoke, birds, people and battles, all built in code in 2.3 s.

## Which way the faces look
The old constants were `ROCK_A = -0.731` (toward the rock) and a gate at `ROCK_A + 90°`, i.e. the gate sat to the *side*
of the faces. Checks made on the loaded mesh:

1. **Front plane of the rock.** Rays were shot at the rock from the front at three heights and a straight line fitted to
   where they landed. Against a facing direction of 2.411 rad (138°, measured from +x toward +z) the front is turned by
   1.6° at 640 m, 8.3° at 600 m (the rays that hit the heads themselves) and 3.4° at 430 m (the cliff below).
2. **Wall normals.** The commonest facing of the steep triangles in the head region falls in the 130–140° bin.
   (The plain average is useless here: the heads are closed shapes, so their normals cancel.)
3. **Renders.** From (u 0, v 2300) all five faces look into the camera; from the old gate side they are seen in profile.

So the faces look along **F = 2.411 rad, vector (-0.745, 0.667)**, to within a few degrees. The new town fans out along F.

## How the old people and battles worked
Agents walked a street graph; roof runners used a graph of roof points. Every movement leg was an exact function of
time, so nobody drifted off a path. Thinking ran about 7 times a second, with four distance tiers. Effects came from
fixed pools. A scheduler started fights near the camera. The structure was sound; the bodies, poses and scale were not:
figures were small boxes, the fights too small to notice from an aircraft.

## Problems confirmed
- The town was a full ring, with houses behind the rock.
- Houses were flat-coloured boxes; trees were single blobs; the ground was plain green.
- 2.9 million triangles at every distance, because nothing had a lower level of detail.
- Some generated parts copied the source setting: a round red administration tower with a big round roof sign, vests,
  and technique names and shapes.

## Kept
The site and how it is found, the loading order and public functions of `RJ.village`, the collision grid of the model,
the dragon, the "legs as functions of time" idea, distance tiers and pooled effects.

## Replaced
All generated buildings, land, trees, walls, signs, people, outfits, techniques and effects, and the copied designs
above. The new pieces have their own names, emblem (a heron between reeds in a broken ring) and script.

## Cost of the old village (Medium, 1280×720, software rendering, village only)
| View | Draw calls | Triangles | Script per frame | Frame with / without the village |
|---|---|---|---|---|
| 2,500 m | 135 | 2,945,876 | 1.06 ms | 7,365 / 7,005 ms |
| 1,000 m | 135 | 2,914,800 | 0.27 ms | 8,964 / 7,902 ms |
| 300 m | 146 | 2,909,516 | 0.77 ms | 8,081 / 6,243 ms |
| Street | 151 | 2,916,168 | 2.31 ms | 6,541 / 5,547 ms |

There is no graphics card in the test machine, so the frame times only compare old with new; they are not what a laptop shows.
