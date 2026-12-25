# آرش کمان‌گیر — Arash the Archer

A self-playing 3D film (about 9 minutes, 17 scenes) rendered live with three.js (WebGL2),
with one Persian narrator and matching Persian subtitles.

## Build
    npm install
    npm run build        # -> dist/index.html (single self-contained file, about 13 MB)

## Player
Play / pause, restart, progress bar, volume, subtitles, quality (low / medium / high),
film camera or free orbit camera, full screen. Keys: Space, C, M, F.

## Layout
    src/film/engine.ts          renderer, post-processing, film clock
    src/film/sets/              the ten sets, per-scene acting and camera shots
    src/film/actor.ts           rigged characters, wardrobe, cloak, face morphs, walking, props in hand
    src/film/motion.ts          pose transitions, breathing, planted feet (IK), simulated skirts
    src/film/world/             terrain, sky, vegetation, water, buildings
    src/film/audio.ts           narrator playback, music, sound effects
    src/film/timeline.json      generated: scene and subtitle times measured from the audio
    src/assets/                 optimised models, textures, skies, animations, voice clips
    public/narration, public/subtitles, public/credits
    scripts/prepare-assets.mjs  rebuilds src/assets from the upstream CC0 sources
    scripts/motion-probe.mjs    measures joint jumps, foot sliding and foot height for every scene
    scripts/make_narration.py   regenerates the voice, timeline, SRT, VTT and timing JSON

To change a sentence, edit `scripts/make_narration.py` and run it again; scene lengths and
subtitle times follow the new audio.

## Known limits
- No MP4: the film is rendered in real time in the browser.
- The narrator is synthetic, not a professional human reader. Pronunciation was checked from
  the phoneme output only and needs a listening review by a Persian speaker.
- Characters are stylised CC0 fantasy models dressed in code-built Persian-inspired robes and
  helmets; they are not a historical costume reconstruction.
- Faces have brow, mouth and blink shapes only; there is no detailed facial acting.
- Tested with software WebGL in headless Chrome; frame rate on real hardware is not measured.
