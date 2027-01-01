# Credits — آرش کمان‌گیر

Story: Iranian Grade 4 Persian textbook, lesson 6 (a national legend, not verified history).
Narration text: as supplied in the project storyboard.

## 3D characters and animation
| Asset | Author / source | License |
|---|---|---|
| Universal Base Characters (Standard): heads, eyes, eyebrows, hair, beard | Quaternius — via github.com/WASDEngine/WASD-Engine release `universal-base-characters-godot-1.0` | CC0 1.0 |
| Modular Character Outfits – Fantasy (Standard): Ranger, Peasant | Quaternius — via github.com/Mesh2Motion/mesh2motion-assets | CC0 1.0 |
| Human and horse animation clips, horse model | github.com/Mesh2Motion/mesh2motion-app (`static/assets`) | CC0 1.0 |

Modifications: bodies cut to head and neck; textures resized to WebP; meshopt compression; fabric
colours changed at run time; long Persian robes, veils, helmets, turbans, cloaks, bow, arrow,
quiver, shields, spears and banners are built in code (`src/film/actor.ts`, `weapons.ts`).

## Environment
| Asset | Source | License |
|---|---|---|
| Textures: aerial_grass_rock, sparse_grass, dirt, rock_face, aerial_rocks_02, snow_02, medieval_wall_02, sandstone_blocks_08, cobblestone_floor_08, weathered_brown_planks, rough_linen, bark_brown_02 | polyhaven.com | CC0 |
| Skies: qwantani_sunrise/noon/dusk_2, overcast_soil, kloofendal_48d, kloppenheim_06 (puresky) | polyhaven.com | CC0 |
| Models: boulder_01, namaqualand_boulder_02, rock_moss_set_01, tree_stump_01, brass_pot_01, ceramic_vase_01, brass_vase_01, wicker_basket_01, stone_fire_pit, brass_diya_lantern | polyhaven.com | CC0 |
| Oak leaf texture | github.com/dgreenheck/ez-tree (`@dgreenheck/ez-tree`) | MIT |
| Water normal map | three.js examples | MIT |

## Narration, music, sound
- Narrator: one synthetic neural voice, **Piper `fa_IR-ganji_adabi-medium`** (rhasspy/piper-voices).
  The model card lists its dataset (tts.datacula.com) as CC0. The Piper engine was used only
  offline to generate the audio files; it is not shipped with the film.
- Music and sound effects: synthesised in the browser with the Web Audio API (`src/film/audio.ts`).

## Code and fonts
three.js (MIT), React (MIT), lucide (ISC), Vazirmatn and Lalezar (SIL OFL 1.1, via Fontsource).
