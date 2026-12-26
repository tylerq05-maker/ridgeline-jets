# Goalhaven, the soccer city

A city built round one match, 5 km from the first runway, at -2050 / -4620. Everything in it is original: the clubs (Embers and Tide), their crests, the statues and the buildings. One soccer metre is 2.8 m in the world (`GK.K`), so the players can be seen from a jet.

![Day and night](day-night.jpg)

| File | What |
|---|---|
| `js/goal-kit.js` | the plan (`GK.at`, `GK.gate`), team colours, materials drawn by the graphics card: crowd, facade, pitch, screens, flags; ball builder and sculptor (`GK.limb`) |
| `js/goal-stadium.js` | the stadium: three tiers, two open ends, roof, 22 ribs of light, goals, screens, map entry |
| `js/goal-match.js` | the match: two teams of eleven, three referees, passes, tackles, corners, saves, goals, half-time, scoreboard |
| `js/goal-park.js` | trophy loop, statues, museum, hotel, gardens, fan village, training pitches, monorail, airship, traffic, people, lights |

## Flying
- Straight through on the axis: trophy, stadium, split ball. Free from 35 to 110 m above the plaza, 25 m to each side.
- Under the crossbar of the hotel, west: free from 60 to 110 m, above the net.
- A jet inside the stadium wakes the crowd and makes goals a little more likely.

## The match
90 minutes last 9 real minutes. After a goal: cards and waves in the stands, coloured smoke, confetti, fireworks after dark, and the name of the scorer on every screen. `RJ.goal.S.game` holds score, clock and counts.

## Cost
Same views, before and after, software renderer, old three.js (relative only): from the start runway no difference on Low or Medium. Next to the city 10 to 13 percent more on Medium, 13 to 23 percent more on Low, against an empty field. The crowd is a few flat strips; no lights, passes or textures were added per spectator.

The shared sound system now works out crowd voices and music in slices: up to 100 ms in one go before, under 15 ms now, the same samples.

## Checked
Three r128 and r170, Low and Medium, day, sunset and night pictures; 25 to 30 minutes of play without anything stuck or out of bounds; people stand on the ground; unload and rebuild. Not checked: frame rate on a real graphics card, sound by ear.
