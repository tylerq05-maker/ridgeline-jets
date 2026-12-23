# Jet City

Browser jet game: plain JavaScript and three.js, no build step. Pushing `main` publishes the website.

## Rules that override any skill
- Two builds must work: the website on three r170 (js/three-boot.js) and the Claude app on three r128. Test both. Skill examples target newer versions (r184 to r188): check that an API exists in r128 before using it.
- Lag and short freezes are the main complaint. Measure the same views before and after, on Low and Medium. Do not add a full-screen pass, depth pre-pass, extra lights or a bloom change without showing that it costs no more than before.
- Software-renderer timings are relative only; never report them as real frame rates.
- Prepare shaders and models before they are needed. Avoid transmissive materials, and GLSL names such as `r1` that clash with r128 macros.
- Build in code; the Claude app is near its size limit. No external asset generators, no new packages, no TypeScript, no Vite.
- New content is original: no brands or copyrighted characters. Third-party assets only under CC BY or CC0, with credit.
- Never put API keys in the page. Never claim that something works when it was not tested.

## Shared systems: extend these, never build a second one
- People, vehicles, events, location sound: js/lifekit*.js, guide docs/transform/LIFEKIT.md
- Post-processing: js/post.js. Effects: js/fx.js, js/missilefx.js. Audio: js/audio.js
- Location progress and rules: docs/transform/CHECKLIST.md

## Which skill for what (.claude/skills)
- Slow or stuttering: threejs-performance, then threejs-debug-profiler
- Black screen or rendering error: threejs-debug-profiler
- Models, materials or lighting look weak: threejs-aaa-graphics-builder
- Weapons, explosions, beasts, weather effects: threejs-aaa-vfx-builder
- Hits, landings and controls feel flat: game-feel (its code is for other engines; use the ideas). Keep hit-stop out of multiplayer and flight physics.
Read only the reference file the task needs.
