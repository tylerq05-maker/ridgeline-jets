# The two monasteries

Code: js/loc-monasteries.js (life kit). The great halls of the Sky Monastery stay in js/monastery.js; position, collisions, discovery and XP of both places are unchanged.

| Place | What is new | Event |
|---|---|---|
| Sky Monastery (`skymonastery`) | garden terraces along the hill's contour lines, monks' houses, groves, blossom trees in tubs, drums and long horns before the steps, goats and cows, stone lamps, a wheel 144 m across between two towers | The wheel of winds: horns, drums, the wheel turns, colours over the court. Flying through the wheel spins it up at any time |
| Cliffside Monastery (`cliffside`) | the whole place: four terraces on rock brackets, halls, cells on struts, covered stairs, garden with pagoda and pond on top, two falls, a hermitage on the next pillar and a footbridge jets can pass under | The kite spiral: sixteen kites wind down round the pillar (lamps on them at night) |

## Speed (old to new, same view, software renderer: relative only, never frame rates)
| View | Medium | Low |
|---|---|---|
| Sky, 600 m | +3 % | +7 % |
| Sky, 2 km | +2 % | +2 % |
| Sky, beside the wheel | +5 % | +10 % |
| Cliffside, 700 m | +7 % | +4 % |
| Cliffside, 1.5 km | +1 % | 0 % |
| Cliffside, close | +6 % | +10 % |

Fly-ins at 250 m/s on Low, old against new: no new kind of freeze at either place.

Checked: both events to the end on r170 and r128; feet.js (at the Sky Monastery it reports people on the court as floating 21 m because it cannot see the court of js/monastery.js; they stand on it); sound with sound.js, nobody has listened to it.
