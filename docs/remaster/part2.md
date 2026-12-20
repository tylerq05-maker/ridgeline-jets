# Remaster part 2: bug sweep and menu/text clean-up

No new features. Website commits `c4f40e9`..`2c961cd` (plus this file); Claude app artifact version 143.

## How it was tested

A headless Chromium + Playwright script (SwiftShader software GL, local `python3 -m http.server`), a fresh page
per mode. Each run starts the mode from its menu button and setup screen, flies with scripted keys (throttle,
afterburner, rolls, pulls, guns, missile), pauses, opens and closes every pause-menu screen (Replay, Photo mode,
Controls, Squadron, Settings), resumes with Escape, flies again and quits to the menu. It records console errors
and warnings, uncaught exceptions, NaN positions, modes that never start, screens that can't be left and buttons
that do nothing.

Software GL is very slow in flight (0.3 fps on High at 1280×800), so the sweep ran on the Low preset at 480×300
(4–5 fps); touch tests ran at 844×390. Flights are therefore short in game time (a few seconds per 30 s run).

| Covered | Result |
|---|---|
| Free Flight, Dogfight, Multiplayer (solo host → lobby → START), Challenges 1–2 (Castle Gate Run, Canyon Runner), Jet Combat Simulator, Squadron (2 wingmen, auto-join, in a Dogfight) | start, fly, full pause cycle, quit: clean |
| Ace Campaign: all 10 aces and all 5 lessons; Beast Hunt: all 9 beasts (locked ones opened in the test) | start, fly 10 s, quit: clean |
| Menu screens: Hangar (3 jets, 3 settings, ‹ ›), Settings (6 tabs), How to fly (4 tabs, Change keys), Atlas, Pilot record, Challenges list, Squadron, Beast select, Ace Campaign, Sound button, Watch intro (+ skip), Restart | all work |
| Escape on every setup screen | back to the menu (after fix 2) |
| Cockpit radio (`.` key, 3 stations) | works |
| Gamepad (faked `navigator.getGamepads`): stick, throttle trigger, guns (A), Start pauses and resumes | works |
| Touch (phone emulation): floating stick, throttle lever (incl. afterburner detent), GUN hold, MSL tap, pause button, Resume | works |

## Bugs

| # | Bug | Cause | Fix | Verified |
|---|---|---|---|---|
| 1 | Pause screen said "Dogfight · …" in Beast Hunt, Ace Campaign, lessons and Multiplayer | `RJ.pause` only knew Free Flight, challenges and the combat sim | names each mode: "Beast Hunt · Cinderhound", "Ace Campaign · Grinder", "Ace Campaign · Lock and launch", "Multiplayer" (`js/main.js`) | yes |
| 2 | Escape did nothing on the Squadron, Jet Combat Simulator, Beast Hunt and Ace Campaign screens (it worked on the older screens) | the Escape → Back map in `main.js` predates those screens | added them to the map (`js/main.js`) | yes, all 13 screens |
| 3 | `THREE.Texture: Unable to serialize Texture.` in Ace Campaign fights, and whole materials serialised to JSON whenever a wreck part was made | `Object3D.clone` deep-copies `userData` through JSON; a jet's root `userData` holds its materials and flame meshes | `cloneAirframe` clones with `userData` emptied, then restores it; the wreck never reads it (`js/wreck.js`) | yes: wreck prep ran for both jets of Ace 3, 0 warnings, originals keep their `userData` |
| 4 | First-fight tips and the Free Flight take-off note named keyboard keys on touch screens and gamepads ("Press X to fire a missile") | hard-coded `keyLabel` | tips name the gamepad button (A/B/X) or the touch pad (GUN/MSL/FLR, "Push the throttle lever to the top") (`js/bfm.js`, `js/modes.js`) | yes: keyboard "Press X", gamepad "Press B", touch "Tap MSL" |
| 5 | Challenges card showed "/ 30 MEDALS"; there are 11 events (33 medals) | hard-coded total | computed from the challenge list (`js/ui.js`) | yes ("0 / 33 MEDALS") |

Checked and not bugs: Replay from pause shows "Nothing to replay yet" in very short flights (needs 40 recorded
frames; works once there is enough, seen in Combat Sim, Squadron and Multiplayer runs). The first Escape in Beast
Hunt skips the beast's intro cinematic; the second pauses. Missiles need a lock, which the scripted missile presses
(keyboard, gamepad B, touch MSL) didn't have, so no missile left the rail; firing itself wasn't confirmed. Locked aces and beasts have no launch button until the previous one is beaten.

## Text and menu changes

- Mode numbers follow the menu order on the cards and the setup screens: 01 Free Flight, 02 Dogfight,
  03 Multiplayer (was 04), 04 Challenges (was 03), 05 Jet Combat Simulator (had none: "MODE 05 · SPECTATOR"),
  06 Squadron (was 07), 07 Ace Campaign (was 05), 08 Beast Hunt (was 06).
- Challenges card: "Ten medal events" → the real count (11) and medal total (33), both read from the data.
- Atlas: "Ten landmarks are hidden across the range" → "The range hides 43 landmarks, giant castles among them",
  the number read from the atlas list.
- Page description: "22 landmarks" → "dozens of landmarks".
- Main menu sound button: "Sound: OFF (tap to turn on)" → "Sound: off (tap to turn on)", matching "Sound: on".
- Drag race leftovers: the Squadron's dead `kind !== "drag"` check and its "drag strip" comment removed; a source
  comment "THE TEN CHALLENGES" → "THE CHALLENGES". The Squadron radio still understands "drag race" as a request
  to race the wingmen in a straight line; that is the Squadron race, not the removed mode, so it stays.
- Naming checked and already consistent: mode names, Arthur (always "Arthur"), Back/Done buttons. A spell check of
  every prose string (codespell) found no typos.

## Claude app artifact

Version 143: the same changes in its own copies of `index.html` and nine JS files (`main.js`, `ui.js`, `bfm.js`,
`modes.js`, `wreck.js`, `combatsim.js`, `squadron.js`, `campaign.js`, `beasts.js`, plus the `challenges.js`
comment). Seven of those files were identical to the website's; `index.html`, `main.js` and `combatsim.js`
differ, and the same hunks applied cleanly at small offsets. The page description there never had "22 landmarks".
Syntax-checked; not run in a browser (the artifact's r128 build with its base64 assets can't be served here).

## Not fixed

- Other in-flight hints still name keyboard keys on touch and gamepad (the Free Flight objective line, challenge
  brake prompts, lesson lines, the "5 Cobra · 6 Kulbit · 7 Post-stall mode" banner, bomb hints). Each needs its own
  wording; left for a later pass rather than a blanket change.
- A gamepad can't move through the menus (flight only). That would be a new feature.
- The pause menu in Multiplayer still offers Restart and Squadron (Squadron is off in Multiplayer). Not changed:
  what Restart should do in a shared match is a design question.
- Longer flights (landings, kills, challenge completion, beast fights to the end) were not reached: the software
  renderer gives only a few seconds of game time per run.
