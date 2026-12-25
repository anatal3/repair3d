# Credits & Asset Sources

## 3D Character Models & Animations (CC0 1.0)
- **Modular Human Characters & Animation Clips:** Quaternius *Ultimate Modular Men* & *Ultimate Modular Women* (https://quaternius.com), CC0 1.0 Universal, sourced via `agentkaerf/FreeModels`.
  - Custom-assembled and crease-smoothed into 9 culturally and occupationally authentic Iranian roles (`Char_StudentBoy`, `Char_StudentHome`, `Char_StudentGirl`, `Char_Worker`, `Char_Shopkeeper`, `Char_TeacherMale`, `Char_CitizenMale`, `Char_WomanModest`, `Char_WomanChador`) plus shared animation library (`Char_Anims`: `Idle`, `Idle_Neutral`, `Walk`, `Run`, `Interact`, `Wave`), with custom-skinned modest school/adult manteaus, headscarves (`مقنعه / روسری`), and traditional Iranian chador (`چادر`).

## Urban Environment & Props (CC0 1.0)
- **Hedge shrubs:** procedural (noise-displaced icosphere clusters generated in `src/film/world.ts`; the packed Bush GLB is still bundled but no longer rendered).
- **Buildings, Vehicles, Furniture, Flowers, Streetlights:** Quaternius (https://quaternius.com), CC0 1.0 Universal, via Hugging Face mirror (`codepawl/quaternius-glb`), re-textured with PBR surfaces and optimized with glTF-Transform & meshoptimizer.
- **Custom 3D Architecture & Occupational Props:** Iranian elementary school («دبستان دانش»), turquoise-domed mosque with minarets, ceremonial stage with walnut podium, gooseneck microphone and floral display, municipal sanitation cart, A-frame technician ladder, small-flag vendor table, wooden walking canes, animated wall clocks, turning-page study book, growing courtyard tree, sunflowers, house sparrows, and Iranian flags.

## PBR Textures & HDRI Sky Panoramas (CC0)
- **Poly Haven** (https://polyhaven.com), CC0 1.0:
  - Textures: `brick_pavement_02`, `asphalt_02`, `aerial_grass_rock`, `coast_sand_01`, `red_brick_03`, `beige_wall_001`, `wood_floor_deck`, `fabric_pattern_05`
  - Skies: `kloofendal_48d_partly_cloudy_puresky`, `kiara_1_dawn`, `satara_night_no_lamps`, `belfast_sunset_puresky`

## Narrator Audio & Subtitles
- **Persian Narrator:** Single Iranian Persian neural narrator (`fa-IR-FaridNeural`, ~108.5 WPM), synthesized sentence-by-sentence with measured MP3 durations and WordBoundary-synchronized timestamps exported to `narration/narration.txt`, `narration/narration_timing.json`, `subtitles/subtitles.srt`, and `subtitles/subtitles.vtt`.
- **Music & Environmental Audio:** Original procedural instrumental underscore and ambient sounds (sparrows, morning breeze, distant crowd ambience, soft applause) synthesized via Web Audio API.

## Software & Typography
- three.js, meshoptimizer, React, Vite, Tailwind CSS (MIT)
- Vazirmatn Persian font (SIL Open Font License 1.1)
- Textbook lesson basis: Lesson 7, "مهمان شهر ما", Iranian Grade 4 Persian textbook.

## Revision notes
- Procedural face rig, soft PBR character materials, gentle idle layer, soft lighting grade and optional OrbitControls free camera were added on top of the original CC0 Quaternius rigs (no new third-party assets).
- Reference docs consulted: three.js docs (GLTFLoader, SkinnedMesh, OrbitControls, MeshPhysicalMaterial sheen).
