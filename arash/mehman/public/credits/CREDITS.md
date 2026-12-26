# Credits & Asset Sources

## People, motion capture and sparrow (MIT)
- **Microsoft Rocketbox Avatar Library** - https://github.com/microsoft/Microsoft-Rocketbox - Copyright (c) 2020 Microsoft Corporation, MIT License.
  - Avatars: Male_Child_01, Female_Child_02, Female_Adult_06, Female_Adult_10, Male_Adult_02/03/07/08/14, Business_Male_04/06, Construction_Male_07.
  - 24 motion-capture takes (walks, idles, listening, clapping, waving, sitting, thinking, talking, presenting).
  - Bird_Sparrow_01.
  - Changes made here: converted from FBX to GLB, facial helper bones merged into the head, five blend shapes kept or derived (blink, smile, brow, two face-shape variations), garment masks added for recolouring, textures resized to WebP, geometry compressed with meshopt, clips trimmed and made loopable.

## Urban Environment & Props (CC0 1.0)
- **Buildings, Vehicles, Furniture, Bushes, Flowers, Streetlights:** Quaternius (https://quaternius.com), CC0 1.0 Universal, via Hugging Face mirror (`codepawl/quaternius-glb`), re-textured with PBR surfaces and optimized with glTF-Transform & meshoptimizer.
- **Custom 3D Architecture & Occupational Props:** Iranian elementary school («دبستان دانش»), turquoise-domed mosque with minarets, ceremonial stage with walnut podium, gooseneck microphone and floral display, municipal sanitation cart, A-frame technician ladder, small-flag vendor table, wooden walking canes, animated wall clocks, turning-page study book, growing courtyard tree, sunflowers, school bags, and Iranian flags.

## PBR Textures & HDRI Sky Panoramas (CC0)
- **Poly Haven** (https://polyhaven.com), CC0 1.0:
  - Textures: `brick_pavement_02`, `asphalt_02`, `aerial_grass_rock`, `coast_sand_01`, `red_brick_03`, `beige_wall_001`, `wood_floor_deck`, `fabric_pattern_05`
  - Skies: `kloofendal_48d_partly_cloudy_puresky`, `kiara_1_dawn`, `satara_night_no_lamps`, `belfast_sunset_puresky`

## Narrator Audio & Subtitles
- **Persian Narrator:** Single Iranian Persian neural narrator (`fa-IR-FaridNeural`, about 100 words per minute), synthesized sentence-by-sentence with measured MP3 durations and WordBoundary-synchronized timestamps exported to `narration/narration.txt`, `narration/narration_timing.json`, `subtitles/subtitles.srt`, and `subtitles/subtitles.vtt`.
- **Music & Environmental Audio:** Original procedural instrumental underscore and ambient sounds (sparrows, morning breeze, distant crowd ambience, soft applause) synthesized via Web Audio API.

## Software & Typography
- three.js, meshoptimizer, React, Vite, Tailwind CSS (MIT)
- Vazirmatn Persian font (SIL Open Font License 1.1)
- Textbook lesson basis: Lesson 7, "مهمان شهر ما", Iranian Grade 4 Persian textbook.

## Reference material consulted
- three.js documentation (llms.txt), Mesh2Motion asset repository page, Microsoft Rocketbox documentation.
