# Remaster part 3: consistent look, sound mix, flight feel, code tidy

No new features. Everything below was measured or rendered in headless Chromium (SwiftShader software GL, local
`python3 -m http.server`), three.js r170, on the website build.

## 1. Consistent look

**How it was checked.** A scripted tour started Free Flight at a fixed time of day (Afternoon, clear, time frozen),
parked a fixed camera at each place (the jet held out of shot), waited for streamed models to load and captured the
3D view with the HUD hidden. Places: home airbase, Highkeep castle, the giant castles, the carrier at sea, the summit
range, Rio, New York, San Francisco and the Golden Gate, and the Leaf village. Because a 640×360 screenshot hides a
lot, every castle and landmark model was also measured: mean linear albedo (colour × texture, weighted by visible
area), roughness, metalness, emissive and unlit materials.

Measured (before):

| Asset | Albedo | Notes |
|---|---:|---|
| Castles (8 of 9, after their existing per-castle lift) | 0.13–0.37 | consistent |
| Crane Peak castle | **1.37** | lift 2.4 on a file whose big walls are already white: brighter than white |
| Sunring, Altavetta castles | 0.26, 0.20 | **unlit** (MeshBasic) materials: no sun, no shadow, they glow at night |
| Leaf village | 0.11 | **unlit** file |
| Landmarks: Brooklyn, ESB, Liberty, Tokyo Tower, Burj | 0.37–0.54 | consistent |
| Transamerica | **1.00** | untextured pure white |
| Chrysler | **0.81** | near-white |
| Golden Gate | **0.08** | near-black red |

Fixes (per asset, no global changes):

- Crane Peak: lift 2.4 → 1.6 (`js/castles-giant.js`); 1.0 was tried first and its roofs went near-black.
- Unlit exports get real shading: `RJ.models.litMesh()` (new, `js/models.js`) swaps a mesh's MeshBasic materials for
  MeshStandard copies (rough 0.9, metal 0) and computes normals if the file has none; used for the giant castles and
  the Leaf village (`js/castles-giant.js`, `js/village.js`).
- Landmark albedo trims (`js/landmark-models.js`): Transamerica ×0.6, Chrysler ×0.7, Golden Gate set to its real International Orange (#C0362C; multiplying the pure-red file only made it neon).
- Checked and fine: no landmark or castle material has fog switched off (the giant castles' far copies turn fog off on
  purpose: they draw on the far-horizon layer); no stray emissive glow except Crane Peak's lanterns and the Tidewatch
  beacon, which are meant to glow; beasts are deliberately tinted and glow by design.

Before/after sheets: [look/](look/).

| Sheet | Places |
|---|---|
| [look-01](look/look-01.jpg) | Crane Peak, Sunring, Altavetta (changed) |
| [look-02](look/look-02.jpg) | Golden Gate, Leaf village, San Francisco (changed) |
| [look-03](look/look-03.jpg) | home airbase valley, Highkeep, Emberspire (unchanged, for reference) |
| [look-04](look/look-04.jpg) | Tidewatch at sea, the carrier, the summit range (unchanged) |
| [look-05](look/look-05.jpg) | Rio, New York (unchanged; Chrysler trimmed) |

Measured after: Crane Peak 1.37 → 0.91 by area (0.2 → 0.14 weighted by vertices, as the castles were first
calibrated), Golden Gate 0.08 → 0.32, Transamerica 1.0 → 0.6, Chrysler 0.81 → 0.57 (in-game audit: 0.53); no unlit
materials left on any castle, landmark or the village. The Transamerica and Chrysler trims are too small to see at the
tour's 2.6–3 km distances; they are verified by the numbers only. The first attempt at shading the unlit castles drew
them solid black (those files carry no normals); `RJ.models.litMesh` now computes normals when it converts, and the
sheets show the fixed result. Not covered: the Beast Hunt arena (beasts are tinted and glow on purpose, and the arena
is generated terrain like the rest), night-time views, and the Hangar.

## 2. Sound mix

**What was there already:** a brick-wall limiter on the master bus (−2 dB threshold, ratio 20, 2 ms attack), a bus
compressor (−14 dB, 4:1) for engines/weapons/ambience, and an engine duck (0.6) under Arthur's voice. Voices and UI go
straight to the master, past the compressor.

**Every sound, measured.** Each sound was rendered on its own through the game's real audio graph in an
OfflineAudioContext at the default settings (master 0.8, engines 0.8, ambience 0.7, effects 0.85, voice 0.9) and
metered on the master bus before the limiter: peak and loudest 50 ms RMS, in dBFS. Noise-based sounds start at a
random point in their noise loop, so repeated renders differ by about ±1.5 dB. The loudest thing measured after the
limiter was −0.5 dBFS (a nuke at 200 m): nothing clips.

| Group | Sound | Before: peak / loudest 50 ms RMS (dBFS) | After |
|---|---|---:|---:|
| engine | Engine F-16 mil (cockpit) | -11.3 / -21.9 | -11.6 / -21.3 |
| engine | Engine F-16 mil (outside) | -11.6 / -21.8 | -11.1 / -21.5 |
| afterburner | Afterburner F-16 (cockpit) | -5.6 / -15.7 | -6.1 / -17.2 |
| afterburner | Afterburner F-16 (outside) | -6.5 / -17.1 | -5.6 / -16.3 |
| afterburner | Afterburner light-off thump | -15.9 / -21.1 | -15.1 / -20.8 |
| engine | Engine 737 (cabin) | -15.2 / -23.8 | -15.5 / -24.2 |
| guns | Guns F-16 | -11.1 / -24.7 | -8.3 / -22.1 |
| guns | Guns A-10 (BRRT) | -13.2 / -25.8 | -10 / -23.6 |
| missiles | Missile launch (own) | -6.4 / -16.9 | -6.6 / -15.5 |
| missiles | Missile fly-by 30 m | -13 / -24.1 | -12.1 / -24.8 |
| explosions | Explosion 0 m, big 1 | -9.7 / -17.2 | -11 / -17.6 |
| explosions | Explosion 0 m, big 2.4 | -8.6 / -15.5 | -6.7 / -14.8 |
| explosions | Explosion 200 m, big 1 | -7.2 / -14.8 | -7.8 / -14.2 |
| explosions | Nuke (200 m, big 6) | -2 / -9.1 | -2.3 / -9.2 |
| explosions | Sonic boom 0 m | -4.4 / -10 | -4.9 / -10.1 |
| guns | Hit (taking damage) | -24 / -33.1 | -23.7 / -33.1 |
| ui | Hit marker | -35 / -50.5 | -29.5 / -48.9 |
| beast | Beast roar 500 m | -3.2 / -9.6 | -5 / -12.2 |
| beast | Beast roar 3 km | -4.5 / -12.3 | -8.4 / -15 |
| beast | Beast charge-up | -5.5 / -15 | -7.8 / -17.7 |
| ui | UI click | -30.8 / -44 | -30.8 / -44 |
| ui | UI beep | -24.7 / -37.1 | -24.7 / -37.1 |
| ui | Ring (unlock) | -15.1 / -25.1 | -15.1 / -25.1 |
| ui | Lock tone (locked) | -24.2 / -28.3 | -24.2 / -28.3 |
| ui | Missile warning | -25 / -28.8 | -22 / -25.7 |
| voice | Radio key-up + bed | -33.9 / -44.3 | -33.1 / -43.8 |
| voice | Arthur clip (cockpit) | -5.2 / -10.6 | -5.2 / -10.6 |
| voice | Arthur clip (radio) | -6.1 / -9.5 | -6.1 / -9.5 |
| ambient | Free Flight chime + bed | -19.1 / -26.4 | -19.2 / -26.3 |
| afterburner | Afterburner F-16 (cockpit) ducked under voice | -9.8 / -19.4 | -10.6 / -20.7 |
| explosions | Explosion 0 m, big 1, ducked under voice | -8.9 / -17.6 | -9.2 / -16.4 |
| missiles | Flare | -30.2 / -42.3 | -31.5 / -42.1 |

**Problems found and fixed** (`js/audio.js`, `js/beast-score.js`, `js/beasts.js`):

| Problem | Fix |
|---|---|
| Beast roars peaked at −3 dBFS with −9.6 dB RMS: as loud as Arthur, and they play during his lines | roar −3 dB (body 0.9 → 0.64, ground thump 0.55 → 0.4); charge-up −3 dB (0.28 → 0.2) |
| Beast Hunt boss music never ducked under speech (`BeastScore.duck` existed but nothing called it) | new music bus; every voice ducks it 8 dB |
| Menu music was routed through the UI bus, so the *effects* slider changed the music volume | music goes to the music bus; same default level (0.7 × 0.85 × 0.6 ≈ 0.36 → 0.36) |
| Under a voice only the engines dipped (−4.4 dB); weapons and ambience stayed | voices now duck engines by the existing 0.6 plus 2 dB for everything on the compressor: measured −6.5 dB for the military-power engine and −5.9 dB for afterburner (last second of a 4 s render) |
| Gunfire sat 3–4 dB under the military-power engine in the cockpit | gun +2.7 dB (0.55 → 0.75) |
| Missile warning (−28 dB RMS) was the one safety cue that afterburner (−16 dB RMS) could cover | +2.5 dB (0.06 → 0.08) |
| A beast's armour part breaking played two explosions at once (BB.blast's own and the "explosion" event's) | the blast's own sound is off there; the event's plays |

Checked and left: UI clicks (−31 dBFS peak) are already 20 dB under gunfire; explosions and sonic booms are capped by
the limiter; the player's own missile launch already suppresses the generic ignition sound; the cockpit radio music
already ducks to 25 % under any voice (`js/fm.js`). Browser speech (voices without a recorded clip) can't be routed
through Web Audio, so its level is the browser's; the ducking still applies to everything else while it talks.

Final mix, by group (peak / loudest RMS on the master bus, default settings):

| Group | Level |
|---|---|
| Arthur / radio voice clips | −5 / −10 |
| Explosions (0–200 m, size 1–2.4) | −7…−11 / −14…−18 |
| Sonic boom (close) | −5 / −10 |
| Beast roar (500 m) | −5 / −12 |
| Afterburner (cockpit) | −6 / −17 (about 6 dB lower under a voice) |
| Missile launch (own) | −7 / −16 |
| Guns | −8…−10 / −22…−24 |
| Engine at military power | −11 / −21 (about 6.5 dB lower under a voice) |
| Missile warning | −22 / −26 |
| Lock tone | −24 / −28 |
| Ambience (Free Flight chime + airfield bed) | −19 / −26 |
| UI click | −31 / −44 |
| Music (menu score, boss themes, cockpit radio) | own sliders; −8 dB under speech (radio: −12 dB) |

## 3. Flight feel

**Test.** Each jet was spawned at 2.5 km above the ground at a speed where roll authority is full
(1.25 × its best-turn speed, capped at 0.7 × top speed) and flown by a script with no rendering: full roll stick for
1.2 s then neutral for 1 s, and separately full aft stick for 1.5 s from wings level. Recorded: peak roll rate, time to
63 % of it (stick response), time to 90° of bank, how far it keeps rolling after release (damping), G reached and
time to 90 % of it (G onset).

| Jet | Class | Test speed (m/s) | Peak roll (°/s) | Time to 63 % of peak (s) | Time to 90° bank (s) | Bank coasted after release (°) | G after 1.5 s full aft stick | Time to 90 % of that G (s) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| f16 | modern | 248 | 278 | 0.1 | 0.42 | 22 | 6.5 | 0.32 |
| f22 | modern | 202 | 247 | 0.1 | 0.45 | 21 | 7.2 | 0.33 |
| typhoon | europe | 221 | 260 | 0.1 | 0.43 | 22 | 7.5 | 0.35 |
| gripen | europe | 205 | 265 | 0.1 | 0.43 | 21 | 7.5 | 0.32 |
| fa18e | modern | 187 | 217 | 0.13 | 0.53 | 24 | 5.3 | 0.37 |
| f15c | modern | 240 | 200 | 0.13 | 0.58 | 24 | 6.3 | 0.4 |
| f35a | modern | 236 | 208 | 0.12 | 0.55 | 22 | 6 | 0.35 |
| a10 | modern | 137 | 147 | 0.22 | 0.82 | 28 | 3.5 | 0.48 |
| f14 | historic | 208 | 173 | 0.17 | 0.68 | 27 | 5.4 | 0.48 |
| f4 | historic | 247 | 147 | 0.2 | 0.8 | 26 | 4.9 | 0.52 |
| p51 | historic | 137 | 156 | 0.13 | 0.7 | 18 | 4.3 | 0.33 |
| f117 | special | 203 | 103 → **129** | 0.27 → **0.22** | 1.12 → **0.9** | 25 | 2.7 | 0.58 → **0.48** |
| ea18g | special | 191 | 208 | 0.13 | 0.55 | 25 → **24** | 5.3 | 0.38 |
| yf23 | special | 230 | 199 → **200** | 0.13 | 0.57 | 23 | 5.4 | 0.38 |
| mig29 | eastern | 236 | 243 | 0.1 | 0.47 | 23 | 7.5 | 0.37 |
| su27 | eastern | 228 | 234 | 0.13 | 0.5 | 28 | 7.4 | 0.43 |
| mig31 | coldwar | 235 | 129 | 0.25 | 0.93 | 31 | 4.2 | 0.73 |
| b1b | bomber | 168 | 59 | 0.43 | – | 25 | 1.9 | 0.98 |
| b52 | bomber | 132 | 26 | 0.57 | – | 5 | 1.3 | 1.18 |
| sr71 | recon | 200 | 60 | 0.43 | – | 24 | 1.8 | 0.93 |
| e175 | airliner | 116 | 38 | 0.42 | – | 16 | 1.8 | 0.93 |
| b738 | airliner | 127 | 30 | 0.48 | – | 14 | 1.7 | 1.07 |
| a380 | airliner | 143 | 16 | 0.58 | – | 2 | 1.5 | 1.23 |
| c17 | civil | 120 | 15 | 0.58 | – | 2 | 1.8 | 1.37 |

(All 51 fixed-wing aircraft were measured; this is a selection. "→" marks a change.)

**Reading.** Within each class the jets line up with their real reputations: light fighters (F-16, Gripen, Typhoon)
roll 260–280 °/s and reach 90° in ~0.43 s; heavier fighters (F-15C, F-35A, Super Hornet) 200–220 °/s, ~0.55 s; the
A-10 147 °/s, 0.82 s; bombers 26–60 °/s; airliners 16–38 °/s with the A380 slowest. Release overshoot is 18–30° for
every fighter, so no jet is twitchy or floaty relative to its peers. Camera lag and shake are shared code that scales
with the jet's size, not per-jet numbers, so there was nothing to normalise there.

The one outlier was the **F-117**: half the roll rate of the rest of its class (103 °/s, 1.12 s to 90°, against about
200 °/s and 0.55 s for the EA-18G and YF-23). Changed roll 120 → 150, inertia 1.6 → 1.4, G limit 5 → 6 (the real
jet's +6 G): now 129 °/s and 0.9 s, still the slowest of its group. Left alone on purpose: MiG-31 (heavy interceptor),
J-36 (big tailless strike jet), A-10, bombers and airliners: slow by design.

**Keyboard, gamepad and touch.** They used different curves: gamepad linear with a 0.12 deadzone, touch an expo curve
with no deadzone, keys full deflection. Now gamepad and touch share `RJ.input.stick`: a 0.1 deadzone and the same
gentle expo (0.55·x + 0.45·x³), full deflection at the edge, so all three inputs reach the same maximum rate and the
two analogue sticks feel the same (`js/core.js`). The touch sensitivity setting still scales the touch stick.
Measured: stick(0.05) = 0, stick(0.5) = 0.284, stick(±1) = ±1.

## 4. Code tidy

Removed 1,207 lines (all checked unreferenced across `js/`, `index.html` and the artifact's file list):

- `js/intro-30s.js` (544 lines) and `js/intro-beach-show.js` (590): earlier versions of the start-up cinematic. The
  page loads `intro.js` and `intro-strike.js`; nothing loads these two.
- `hangars.js` `personOld()` (37 lines) and `cities.js` `cityMat()` with its private `NIGHT` uniform (28 lines): never
  called (the live versions are elsewhere: `RJ.cityKit.NIGHT`).
- Seven unused one-line helpers (`mergeG`, `dirFromYaw`, `yawTo`, `hex`, `hh`, `G`, `shockAt`).
- No drag race code was left in `main.js` (part 2 removed the last of it). No duplicates were merged: none was
  obvious enough to be risk-free.

## 5. Verification

- **Mode smoke test**, run twice (after the sound/flight/tidy commits, and again on the final code with the look fixes) (script: start each mode, hold throttle + afterburner, roll, pull, fire guns,
  move the touch stick, pause, resume, quit): Free Flight (runway start and air start, F-16 and A-10), Dogfight,
  Challenge (Castle Gate), Jet Combat Simulator, Ace Campaign (first ace), Lesson 1, Beast Hunt (first beast). All 8
  started, flew, paused, resumed and returned to the menu both times; no console errors or page errors (only SwiftShader's
  "GPU stall due to ReadPixels" driver notes), no NaN positions.
- Audio: every sound rendered before and after; ducking measured.
- Flight: rates measured before and after for every jet; only the F-117 changed.
- Not verified: Multiplayer and Squadron formation weren't in this run (Squadron wingmen use the AI path, which
  doesn't go through the changed stick curve; the F-117 change also applies to AI F-117s). Landings and take-offs
  weren't flown to completion: software GL gives a few frames per second. A real gamepad and phone weren't
  available; the stick curve was checked by value and by the touch stick in the smoke test.

## Claude app artifact

Version 144: 17 JS files. Fourteen (`audio`, `beast-score`, `beasts`, `core`, `aircraft` and the nine tidied files) were
byte-identical to the website's before this part (same SHA-256), so they carry exactly the website changes. `models.js`,
`castles-giant.js` and `village.js` differ there (r128 loader paths); the same hunks were applied to the artifact's own
copies. `landmark-models.js` and the two old intro files aren't part of the artifact, so the landmark trims don't apply
there. All 17 files pass `node --check`; not run in a browser (the artifact's r128 build with its base64 assets can't
be served here).
