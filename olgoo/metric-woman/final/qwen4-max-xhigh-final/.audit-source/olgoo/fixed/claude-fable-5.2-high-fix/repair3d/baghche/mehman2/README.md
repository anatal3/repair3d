# مهمان شهر ما · The Honored Guest of Our City

Fully automated cinematic 3D animated educational film built with Three.js, React, Vite, and Tailwind CSS, based on Lesson 7 («مهمان شهر ما») of the Iranian Grade 4 Persian textbook.

## Playback & Controls
Run locally or serve `dist/`:
```bash
npm install
npm run build
```
`dist/index.html` is a self-contained single-file film player (all 3D GLB models, PBR WebP textures, HDRI skies, and Iranian Persian narrator MP3 audio clips are bundled locally).

Playback is **100% automatic** from start to finish: the film directs its own camera. Player controls: Play, Pause, Restart, Progress bar, Volume, Subtitles on/off, Full screen, Low/Medium/High quality on the title screen, and an optional **«دوربین آزاد» (Free camera)** toggle that hands the camera to `OrbitControls` (drag to orbit, wheel to zoom, right-drag to pan) while the film keeps playing. Switch it off to return to the directed camera.

## What's new in this revision (characters · motion · rendering)

**Characters — no longer simple & geometric**
- `src/film/meshRefine.ts`: every close-up actor body is refined once per model at load time with a **skin-aware midpoint subdivision** (skin weights of edge endpoints merged, top-4 influences kept), **Taubin λ/μ smoothing** (rounds cylinder/box limbs without shrinking) and **welded smooth normals**. Part borders (sleeve/hand, collar/neck) are pinned so no cracks appear. Refined geometry is cached and shared by all clones.
- Natural child proportions (head scale 1.2 → 1.07, no bobble-heads).
- Soft cinematic **fresnel rim light** on all actor materials (skin, fabric, hair).
- Reading pose fixed: the student sits square to the desk with forearms resting and hands on the open book.

**Crowd — no robotic synchronized loops**
- New **GPU vertex-animated crowd**: 6 baked skeletal frames per archetype live in vertex attributes and are interpolated smoothly on the GPU (previously every person of an archetype snapped through the same frame at ~3.8 fps).
- Per-person **animation phase & tempo**, **clothing colours** (jacket/manteau/shirt + headscarf/trousers via a material mask), **skin tone**, height, width, lean, sway and turning delay — one draw call per archetype tier.
- Crowd and individual actors are **frustum-culled** (off-screen people skip skinning and draw calls); instance buffers upload only the used range.

**Motion & camera**
- Camera paths sampled by **arc length** (constant dolly speed, no surges between unevenly spaced keys) with a critically-damped look target; cuts and seeks still snap instantly. No per-frame allocations.
- `pose()` no longer allocates ~20 vectors/quaternions per actor per frame (removes GC hitches).
- Shadows update every frame on Medium/High (no half-rate shadow stutter) and the shadow camera is **texel-snapped in light space** with quantized extent (no shadow shimmer while the camera moves).

**Rendering**
- `BokehPass` (which re-rendered the whole scene a second time with a depth override) replaced by a **single-pass depth-of-field** that reuses the main pass depth texture, with foreground-friendly circle of confusion.
- Tighter camera depth range (0.12–2400) for better depth precision.

**Environment**
- The malformed hedge asset (rendered as sideways cactus shapes) replaced by procedural, smooth, wind-swayed leafy shrubs.
- Classroom back wall: wainscot, a pin-board of children's drawings (sun, house, sunflower, flag) and a paper bunting garland prepared for the welcome.

## Previous revision

- **Characters are no longer plain geometric dummies.** Every close-up actor gets a ray-cast, skin-fitted face rig (`src/film/faces.ts`): rounded eyes with sclera / iris / pupil / catch-lights and lash line, brows, nose, blush cheeks and a gentle smile, all attached to the Head bone so they follow the skeletal clips. Eyes blink naturally.
- **Better proportions & materials:** children get larger heads and slightly broader bodies; fabric uses velvety PBR sheen, skin has warm soft-subsurface styling, hair has soft highlights.
- **Gentle animation layer** on top of the rig clips: breathing in chest/torso, tiny weight shifts, soft head drift, blinking, breathing smile.
- **Soft lighting:** gentler key light, stronger sky/hemisphere fill, lifted blacks, softer colour grade and vignette.
- **OrbitControls** free-camera option.

## Storyboard (15 Scenes · 8 min 48 sec)
1. **خبر آمدن مهمان (News of the Arrival)** — Early morning aerial over the Iranian city & student walking in the neighborhood.
2. **آماده شدن شهر (The City Prepares)** — Street cleaning, washing sidewalks, shopkeepers, hanging flags & children watching.
3. **پرچم‌ها و سرودهای شادی (Flags and Joyful Music)** — Fluttering Iranian flags, bunting, joyful instrumental music.
4. **شور و اشتیاق در مدرسه (The Student's Excitement)** — Uniformed classmates in classroom, wall clock, excited courtyard anticipation.
5. **شب پیش از دیدار (The Night Before)** — Student in bed under moonlight, advancing wall clock, falling asleep.
6. **صبح و گنجشکان (Morning and the Sparrows)** — Sunrise, billowing curtains, animated sparrows hopping & chirping on the branch, student stepping into the courtyard.
7. **حرکت به سوی مدرسه (Leaving for School)** — Protagonist and neighborhood children walking eagerly along decorated morning streets.
8. **صف‌های منظم مدرسه (Organized School Groups)** — Uniformed students in neat lines holding small Iranian flags guided by teachers.
9. **در راه محل استقبال (The Journey to the Ceremony)** — Marching through decorated streets into gathering families and elderly citizens.
10. **جمعیت بزرگ (The Great Crowd)** — Sweeping wide aerial of the vast ocean of people descending toward the students.
11. **لحظه‌ی ورود (The Moment of Arrival)** — Sudden crowd hush, sunflower visual simile, crowd turning in unison, distant anonymous stage silhouette.
12. **سخنان مهمان (The Speech)** — Strictly anonymous rear view over the podium, close-up of microphone & hand resting on podium, attentive audience reaction shots.
13. **معنای اندیشیدن (The Meaning of Thinking)** — Reading at a sunlit desk, turning pages, shifting daylight, growing tree, clearing path.
14. **خاطره‌ای ماندگار (Final Reflection)** — Peaceful golden sunset return walk through still-decorated streets.
15. **اندیشه‌ای برای به خاطر سپردن (A Thought to Remember)** — Opening book in golden sunlight and final Persian message: «فکر کردن، راه فهمیدن و یاد گرفتن است.»

## Synchronized Narration & Subtitles
All narration is spoken by a single Iranian Persian narrator (`fa-IR-FaridNeural`, ~108.5 WPM). Timestamps are measured directly from the generated MP3 audio files and exported in:
- `public/narration/narration.txt`
- `public/narration/narration_timing.json`
- `public/subtitles/subtitles.srt`
- `public/subtitles/subtitles.vtt`
