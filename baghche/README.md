# باغچه‌ی اطفال — a Three.js film about Jabbar Baghcheban

An automatically playing, real-time 3D film (about 10 min 56 s, 16 scenes) based on Lesson 10,
«باغچه‌ی اطفال», of the Iranian Grade 4 Persian textbook. One Persian narrator, exact Persian
subtitles, generated score and ambience, and a minimal film-player interface.

## Run

```bash
npm install
npm run dev        # development
npm run build      # production build -> dist/index.html (single self-contained file)
```

`dist/index.html` contains everything (code, models, textures, font, narration audio), so it can be
opened or served on its own. `dist/narration`, `dist/subtitles`, `dist/credits` and
`dist/assets/audio` hold the deliverable text/audio files next to it.

## Player

Play / Pause (Space), Restart, Volume, Subtitles on/off, Full screen, progress bar (click to seek),
and Low / Medium / High render quality.

- **Low** — no shadows, no post-processing, pixel ratio 1.
- **Medium** (default) — soft shadows, MSAA, colour grade, vignette, film grain.
- **High** — adds depth of field, 4096 px shadow map, pixel ratio up to 2.

**Camera control.** During playback the camera is fully automatic. The brief contained two
contradictory instructions ("no OrbitControls" and "add orbit controls"); they are reconciled like
this: OrbitControls exist but are enabled **only while the film is paused** (drag to look around the
frozen frame). Pressing Play returns to the directed camera. There are no clickable objects.

## Where things are

The requested folder layout is mapped onto the React + Vite template this project had to use:

| Requested | In this project |
| --- | --- |
| `index.html`, `css/style.css`, `css/subtitles.css` | `index.html`, `src/css/style.css`, `src/css/subtitles.css` |
| `js/main.js` | `src/film/main.ts` (film core, render loop, post-processing) + `src/App.tsx` (player UI) |
| `js/timeline-manager.js` | `src/film/timeline-manager.ts` |
| `js/scene-manager.js` | `src/film/scene-manager.ts` (+ `scenes-a.ts`, `scenes-b.ts`: the 16 scenes, `sets.ts`: set toolkit) |
| `js/camera-manager.js` | `src/film/camera-manager.ts` |
| `js/animation-manager.js` | `src/film/animation-manager.ts` (rigged characters, clip mapping, deterministic AnimationMixer, look-at) |
| `js/audio-manager.js` | `src/film/audio-manager.ts` |
| `js/subtitle-manager.js` | `src/film/subtitle-manager.ts` |
| `js/asset-loader.js` | `src/film/asset-loader.ts` |
| `assets/models`, `assets/textures`, `assets/audio` | `src/assets/models`, `src/assets/textures`, `src/assets/audio` (+ copy in `public/assets/audio`) |
| `assets/fonts` | `@fontsource/vazirmatn` (bundled) |
| `narration/narration.txt`, `narration_timing.json` | `public/narration/` |
| `subtitles/subtitles.srt`, `subtitles.vtt` | `public/subtitles/` |
| `credits/CREDITS.md` | `public/credits/CREDITS.md` (copy at `CREDITS.md`) |
| `renders/baghcheh-ye-atfal.mp4` | **not produced** — see "Not done" |

`tools/` holds the pipelines: `build_narration.py` (narration + timing + SRT/VTT),
`fetch_assets.mjs` / `fetch_tex.mjs` (Poly Haven downloads), `shots.mjs` / `playtest.mjs` (QA).

## How timing works

1. `tools/build_narration.py` holds the final script (the narration text from the brief, unchanged).
2. Each sentence is synthesised with one voice, decoded to PCM and laid on a single track with
   1.2 s pauses between sentences and picture-only lead-in/out per scene.
3. Sentence start/end are the first/last audible samples of each clip; long sentences are split
   into two-line cues at a clause mark using the synthesiser's word-boundary offsets.
4. That one measurement produces `narration.mp3`, `narration_timing.json`, `subtitles.srt` and
   `subtitles.vtt`, and the film timeline is built from the same JSON — scene lengths follow the
   audio, not the other way round.
5. During playback the narrator's audio position is the clock; picture and subtitles follow it.

Measured result: 642 words, 61 cues, 100.5 words/min including pauses (127.6 while speaking),
longest cue 84 characters. Every film state is a pure function of film time, so seeking is exact.

## What was verified

- Production build succeeds.
- Loaded in headless Chromium (software WebGL): no console errors; frames from all 16 scenes were
  rendered and inspected, and the problems found were fixed (occluded shots, overlapping sets,
  paths through the pool, dark frames).
- Play starts the narrator and the clock follows it; the subtitle on screen matched the sentence
  being spoken at the sampled time; pause → drag → resume works; Low and High modes render.

## Not done / limitations — please read

- **The narrator is a synthetic neural voice** (Microsoft `fa-IR-FaridNeural`), not a human
  professional. I could not listen to the audio, so pronunciation (including names) has **not been
  checked by ear**; only timing and pace were measured.
- **No MP4 was rendered.** The film is delivered as the real-time Three.js build only.
- **Characters**: every person is the CC0 Mesh2Motion rigged human. Clothing is real geometry now, not
  paint: a tunic, sleeves, sash with knot and tails, trousers, shoes and a coat skirt are lofted along the
  skeleton (radii measured from the base mesh), skinned to the same bones, given pleats and a shared cloth
  wrinkle normal map, and merged into one SkinnedMesh per character. Heads are sculpted from skull, jaw,
  cheeks, nose bridge, lids, lashes, lips, ears and layered hair, merged into one mesh; background
  characters use a simplified head. Faces are still stylised (brows, blink, mouth) with no lip-sync,
  which the brief requires.
- **Motion**: real CC0 clips (sitting, writing, kneeling, teaching, hammering, greeting, clapping,
  sleeping, walking) plus procedural breathing, weight shift and hand micro-motion applied after the mixer.
- **Head motion**: look-at and head-bend layers run after the mixer on a base pose restored for every bone
  each frame, so nothing accumulates. Verified numerically: seeking back to the same time reproduces the
  exact head rotations; at 1/30 s sampling the fastest head motion measured 0.67° per frame.
- **Visual defects found by inspecting rendered frames and fixed**: garment vertices bound to wrong bones
  made cloth explode into slabs when sitting or gesturing (fixed by transferring skin weights from the
  nearest body vertex); a lip torus scaled vertically hung below the chin like a tongue (rebuilt small on
  the face); hair was a helmet with bald patches (now one shaped cap with a temple-dipped hairline,
  sideburns and dark-brown colour); eyes and brows were half-buried in the skull (now placed on its
  surface, with nostrils and fuller lips); coat skirts flared into dark fins at the feet (narrowed,
  centred on the pelvis, and coloured as robe); the tunic ended mid-chest leaving a dark band (extended
  to the shoulders, underlayer recoloured to robe, neck wrap added); chador drapes poked above the head
  (shortened); scarves sat too tall (flattened). Clothing also gained a fabric weave texture, a waistcoat
  layer, buttons, hem trim and a collar V, and adults were slimmed so they no longer read as heroic
  mannequins. The Mesh2Motion character variations (Sophia, Sintel, Jay) were inspected and rejected:
  they are modern/fantasy characters that do not fit a historical Iranian film.
- **Checked**: full-resolution frames were rendered and inspected in the final pass; garment vertices were
  also probed numerically (114 stray vertices reduced to 9 of 1857); every camera was tested against posed
  character vertices so no shot sits inside a body (one deliberate macro close-up remains).