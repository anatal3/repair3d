# مهمان شهر ما · A Guest in Our City

An automatic 3D film (8 min 32 s, 13 scenes) for Lesson 7 of the Iranian Grade 4 Persian textbook. Built with Three.js r188, React and Vite. Based on `anatal3/repair3d/mehman`.

```bash
npm install
npm run build   # dist/index.html is one self-contained file
```

## Playback
The film plays by itself once "پخش فیلم" is pressed (browsers require one click before sound). Controls: play, pause, restart, progress, volume, subtitles, quality (low / medium / high), full screen, and "دوربین آزاد", an optional orbit camera that is off by default.

## Code map
| Part | File |
|---|---|
| Timeline (scenes, narration, subtitles) | `src/film/timeline.ts`, `narrationData.ts` |
| Storyboard: shots, lighting, quality presets | `src/film/config.ts` |
| Camera manager (splines, tracking shots) | `src/film/camera.ts` |
| Human models: garment tint, LODs, GPU crowd skinning | `src/film/humans.ts` |
| Actors, animation layers, choreography, crowd | `src/film/characters.ts` |
| Sparrows | `src/film/sparrow.ts` |
| Sets and environment animation | `src/film/world.ts` |
| Ambient occlusion, depth of field, bloom, grade, dissolves | `src/film/postfx.ts` |
| Audio (narrator, music, ambience, footsteps) | `src/film/audio.ts` |
| Scene manager / frame loop | `src/film/engine.ts` |

## Characters
- 12 rigged people from Microsoft Rocketbox (MIT), 54 joints, about 7,000 triangles each, with blinking and smiling blend shapes.
- 24 motion-capture takes, cross-faded. The walk cycle is driven by distance travelled, so feet do not slide.
- Clothes are recoloured in the shader through garment masks; height, build, skin tone and face shape also vary.
- Crowd: 1,100 / 2,600 / 3,600 people (low / medium / high), skinned on the GPU from a pose texture, with three mesh LODs and per-person culling.

## Narration and subtitles
One synthetic narrator (`fa-IR-FaridNeural`), about 100 words per minute while speaking. Subtitle times come from the word boundaries reported with the audio.
Files: `public/narration/narration.txt`, `public/narration/narration_timing.json`, `public/subtitles/subtitles.srt`, `public/subtitles/subtitles.vtt`.

Licences and sources: `public/credits/CREDITS.md`.
