# Remaster part 1: smaller files, faster start

## Asset shrink (website)

`assets/` went from **316.2 MiB to 236.0 MiB** (−80.2 MiB, −25%). 71 of 91 GLB files changed; the full
before-table is in [sizes-before.md](sizes-before.md).

How (gltf-transform 4.5, scripted):

- `dedup` (accessors, meshes, textures only: materials are kept apart because the game finds some by name),
  `prune` (unused vertex attributes such as spare UV sets; empty nodes kept), `weld` (identical vertices; this also
  drops degenerate triangles).
- Textures: JPEG/PNG re-encoded to WebP (quality 90), max 2048 px (1024 for hangar props and crew). Files that were
  already WebP (most castles) were not re-encoded. Both three.js r170 (website) and the vendored r128 GLTFLoader
  (Claude app) read `EXT_texture_webp`; checked by loading the new files in both.
- Simplify (meshoptimizer, error limit 0.1% of the model radius) only for aircraft/weapons above 150k triangles:
  A-10 384k→150k, Fat Man 378k→150k, F-117 267k→166k (stopped by the error limit), F-15EX 204k→150k.
  Rigged beasts were never simplified.
- No mesh compression (meshopt/Draco/quantization): neither build has a decoder wired in, and quantized positions
  would change what the game's own geometry code reads.
- Four aircraft (B-1B, J-10, F-104, EA-18G) had image buffer views running past the end of the file (left over
  from an earlier in-place recompression); the pipeline clamps them before processing.
- Only kept when the file shrank by at least 5%.

Biggest savings: A-10 19.2→7.5 MB, Fat Man 15.5→5.8, F-117 18.8→12.4, F-15EX 10.8→7.2, Mirage 2000 4.1→0.9,
Tidewyrm 4.9→1.8, Rafale 4.2→1.4, Mirrorwing 6.4→3.7, Leaf village 5.9→3.9, P-51 4.1→2.3.

Reverted: `hangar/palm.glb` (fronds rendered visibly darker after WebP; saving was only 0.1 MB).

Audio was left alone: the music is already 96 kb/s and the voice clips total 0.7 MB, so re-encoding would save
little and cost quality.

## Visual check

[compare/](compare/) has before (top) / after (bottom) renders of every changed model from four angles, the last
one a close-up for texture sharpness; skinned beasts are posed 0.7 s into their first animation. Rendered in
headless Chromium (SwiftShader), three.js r170.

## Loading

Changes (js/models.js, js/main.js, js/castles-giant.js, js/village.js):

- The player's jet starts downloading when Start is pressed (before: only after the world was generated, ~5-20 s later).
- Giant castles, the Leaf village and its dragon are background downloads: they wait until the flight has been
  running for 3 s (or the lobby has been idle for 15 s), so neither their download nor their set-up (GLB parse,
  castle height fields) competes with the start.
- Shaders are compiled on the loading screen (`renderer.compile`). `compileAsync` was tried and dropped: in r170
  it throws (`reading 'isReady'`) on this scene.

Measured in headless Chromium with a software GPU (SwiftShader, 4 CPU cores), gzip like GitHub Pages, 20 Mb/s and
20 ms latency simulated, `?nointro`, Free Flight started the moment the lobby opens:

| | before | after |
|---|---:|---:|
| downloaded before the lobby (gzip) | 26.6 MB | 18.4 MB |
| downloaded while the flight starts | 1.0 MB* | 0.8 MB |
| lobby open | 17.0-18.4 s | 17.4-17.7 s |
| flying (state "playing") | 42.2-47.8 s | 43.8-50.9 s |

\* before, the castles/village (about 7 MB more) were downloading at the same time, started from the lobby.

Honest reading: in this container the time is almost all CPU (software rendering, terrain generation, shader
compiles), and run-to-run noise (±4 s) is larger than any difference, so no speed-up could be shown here. The
byte savings are real; on a real GPU and a 20 Mb/s line the network share is what they shrink.

## Claude app artifact (three.js r128)

Published as versions 140-142 of the artifact (only changed files sent).

- 27 models replaced by the website's new files (base64 copies), e.g. Fat Man 20.7→7.7 MB, A-10 15.7→10.0 MB,
  Tidewyrm 6.5→2.5 MB, Mirrorwing 8.6→4.9 MB, Leaf village 7.8→5.2 MB. A-10 and Fat Man are now single files
  (their old numbered parts were removed).
- 6 big jets whose artifact copies were already lighter than the website's (F-117, B-1B, J-10, XB-70, F-15EX,
  Su-57) were run through the same pipeline from the artifact's own files: F-117 13.4→9.8 MB, J-10 9.3→7.3,
  F-15EX 7.2→5.4 (before/after: compare/artifact-1.jpg, artifact-2.jpg).
- The other 41 artifact models were left as they were (already lighter than the website's versions, or not worth
  the download to reprocess).
- Freed 47.6 MB of base64; spent 21.2 MB of it on the ten radio tracks the artifact lacked (the website's files,
  unchanged) and on `js/fm.js`. Net: about 26.5 MB smaller.
- Bug found: the artifact's page loads `js/fm.js` (the cockpit radio) but the file had never been published,
  so the radio was missing there entirely. It is published now.

WebP textures were checked to decode with the vendored r128 GLTFLoader (A-10, Mirage 2000, Tidewyrm, crew).

## Errors seen while testing

- Four website GLBs (B-1B, J-10, F-104, EA-18G) had image buffer views longer than the file; browsers tolerated
  it, glTF tools refused to read them. The rewritten files are valid.
- `renderer.compileAsync` in r170 throws `Cannot read properties of undefined (reading 'isReady')` on this scene;
  not used.
- No console errors in the measured Free Flight runs or in the A-10 in-game check.
