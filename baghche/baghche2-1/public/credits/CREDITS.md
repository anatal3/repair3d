# CREDITS — «باغچه‌ی اطفال»

Every external asset used by the film is listed here with its source and licence.
All of them are bundled locally (inlined into the build); nothing is fetched at playback time.

## 3D models (GLB, loaded with GLTFLoader)

Source: **Poly Haven** — https://polyhaven.com — licence: **CC0 1.0** (public domain).
Downloaded as 1k glTF through the Poly Haven API and optimised with glTF-Transform
(512 px WebP textures, Meshopt compression). Files: `src/assets/models/*.glb`.

| File | Poly Haven asset | Used for |
| --- | --- | --- |
| vintage_oil_lamp.glb | vintage_oil_lamp | oil lamp in the home, study and workshop |
| book_encyclopedia_set_01.glb | book_encyclopedia_set_01 | leather-bound books on niches, desks, shelves |
| wooden_table_02.glb | wooden_table_02 | teacher's desk, study desk, examiners' table |
| painted_wooden_table.glb | painted_wooden_table | small kindergarten tables |
| painted_wooden_chair_01.glb | painted_wooden_chair_01 | kindergarten chairs, study chair |
| painted_wooden_bench.glb | painted_wooden_bench | bench in the classrooms |
| wooden_bookshelf_worn.glb | wooden_bookshelf_worn | shelves in the kindergarten and study |
| wooden_ladder.glb | wooden_ladder | construction site |
| wooden_bucket_01.glb | wooden_bucket_01 | construction site, workshop |
| wooden_bowl_01.glb | wooden_bowl_01 | plaster bowl |
| brass_pot_01.glb / brass_pan_01.glb | brass_pot_01 / brass_pan_01 | confectionery workshop, bazaar |
| brass_vase_01.glb / ceramic_vase_01.glb / jug_01.glb | same names | niches, bazaar stalls |
| wicker_basket_01.glb / wooden_crate_01.glb / Barrel_01.glb | same names | bazaar stalls, workshop |
| planter_pot_clay.glb | planter_pot_clay | flower pots |

## Characters, animation clips and horse

Source: **Mesh2Motion** — https://github.com/Mesh2Motion/mesh2motion-app (art assets licensed **CC0 1.0**).
Files: `src/assets/characters/`.

- `human.glb` — rigged human base mesh (66-bone skeleton). Every person in the film is a clone of this
  model (`SkeletonUtils.clone`). The skin is this mesh; clothing, hair, faces and hats are geometry built
  for this film, lofted along the same skeleton and merged into one SkinnedMesh per character.
- `anim_*.glb` — animation clips played with `AnimationMixer`: idle-subtle, walk, walk-female, walk-carry,
  meditate (cross-legged floor sitting), fixing-kneeling (floor writing/drawing), sitting-idle,
  sitting-writing, sitting-talking, knock (writing on the wall/board), idle-talking (teaching),
  hammering (plasterwork), interact (stirring), idle-listening, greeting, kneel, idle-lantern
  (holding a book), clapping, sleeping.
- `horse.glb` + `anim_horse-walk.glb` — rigged horse with its walk cycle (scene 7 carriage).

## PBR textures

Source: **Poly Haven** — licence **CC0 1.0**. Diffuse + normal maps, resized to 512 px JPEG.
Files: `src/assets/textures/*`.

clay_plaster (adobe walls) · white_plaster_02 (interior plaster) · yellow_bricks (brickwork) ·
brick_floor_003 (floors, courtyard) · cobblestone_floor_04 (streets) · weathered_brown_planks (doors, floors) ·
dry_ground_01 (earth) · snow_02 (winter scene)

## Font

**Vazirmatn** by Saber Rastikerdar — SIL Open Font License 1.1 — via `@fontsource/vazirmatn`.

## Narration

One narrator for the whole film: the synthetic neural voice **fa-IR-FaridNeural** (Microsoft Edge
online text-to-speech), generated with the open-source `edge-tts` Python package (LGPL-3.0) by
`tools/build_narration.py`. It is a text-to-speech voice, **not a human voice actor**.
The narration text is the script supplied in the brief (based on Lesson 10 of the Iranian Grade 4 Persian textbook).

## Music and sound

No recorded music or sound libraries are used. The instrumental score (santur-like plucks, drone,
ney-like lead in Persian-flavoured modes) and all ambience (wind, fire, charcoal/pencil, footsteps,
hooves, birds, room tone) are synthesised at playback with the Web Audio API (`src/film/audio-manager.ts`).

## Made for this film (no third-party source)

- Clothing regions, coat skirts, faces, hair, hats and the four ages of Jabbar (one face design) — `src/film/animation-manager.ts`
- Architecture, furniture not listed above, landscape and carriage — `src/film/sets.ts`
- Carpet, kilim, tile, orosi-glass, quilt, card and drawing textures (painted on canvas) — `src/film/asset-loader.ts`
- The couplet written on the wall in scene 2 («اگر هر خانه را باشد چراغی / شود دنیای ما سرسبز باغی») is an
  **original line written for this film**. It is not a historical poem by Jabbar Baghcheban.
- The letter cards show ordinary Persian letters with abstract decorative marks. They are **not** a
  reconstruction of Baghcheban's actual alphabet for the deaf.

## Software

three.js (MIT) · React (MIT) · Vite (MIT) · Tailwind CSS (MIT) · glTF-Transform (MIT) · sharp (Apache-2.0) ·
ffmpeg-static / FFmpeg (GPL/LGPL, build tool only) · Playwright (Apache-2.0, QA only)

## Character heads (added in the character rebuild)

| Asset | Used for | Source | Licence |
| --- | --- | --- | --- |
| MakeHuman base mesh `base.obj` (head, neck and upper chest only) | Facial geometry and topology of every character | https://github.com/makehumancommunity/makehuman — `makehuman/data/3dobjs/base.obj` | CC0 1.0 (explicitly released as CC0, September 2020) |
| MakeHuman modifier targets (head, forehead, eyebrows, eyes, nose, mouth, ears, chin, cheek, neck) and `macrodetails/caucasian-*` age/sex macros | Identity, variation between characters and age progression | same repository — `makehuman/data/targets/` | CC0 1.0 |
| MakeHuman expression units (`eye-*-closure`, `eye-*-slit`, `eyebrows-*`, `mouth-corner-puller`) | Blink, smile and brow morph targets | same repository — `makehuman/data/targets/expression/units/caucasian/` | CC0 1.0 |
| MakeHuman default skin weights `default_weights.mhw` | Selecting the head/neck region and blending the neck into the body skeleton | same repository — `makehuman/data/rigs/` | CC0 1.0 |

The MakeHuman licence (LICENSE.md, sections C and D) places the base mesh, targets, textures and
expressions under CC0. Nothing from MakeHuman's AGPL source code is used. The baked file is
`public/film/heads/head.bin` + `head.json`; it is produced by `tools/fetch_makehuman.sh` and
`tools/bake_heads.mjs`.

Skin shading, face decals, irises, hair, moustaches and beards are generated in code (`src/film/heads.ts`).

## Reference photographs

Used as modelling references and shown on the `/characters` page.

| File | Subject | Source | Licence |
| --- | --- | --- | --- |
| `public/refs/baghcheban-portrait.jpg` | Jabbar Baghcheban, late life | https://commons.wikimedia.org/wiki/File:Jabbar_Baghtcheban.jpg | Public domain (as stated on Wikimedia Commons) |
| `public/refs/baghcheh-atfal-tabriz.jpg` | Kindergarten of Tabriz (Baghcheh-ye Atfal); reprinted in Ettela'at, 22 July 1976 | Wikimedia Commons, «کودکستان تبریز - روزنامه اطلاعات، ۳۱ تیر ۱۳۵۵» | Public domain (as stated on Wikimedia Commons) |
| `public/refs/baghcheban-tehran-1319.jpg` | Baghcheban with pupils of the school for the deaf, Tehran, 1319 | https://commons.wikimedia.org/wiki/File:باغچه‌بان.jpg | Public domain (as stated on Wikimedia Commons) |

The photo gallery of the Institute for Research on the History of Children's Literature in Iran
(iranak.org) was consulted for captions and dates only; none of its images are included.
