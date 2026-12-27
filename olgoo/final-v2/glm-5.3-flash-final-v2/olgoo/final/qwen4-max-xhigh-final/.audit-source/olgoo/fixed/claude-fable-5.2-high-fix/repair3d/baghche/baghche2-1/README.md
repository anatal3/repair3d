# باغچه‌ی اطفال — a Three.js film about Jabbar Baghcheban

An automatically playing, real-time 3D film (about 10 min 56 s, 16 scenes) based on Lesson 10,
«باغچه‌ی اطفال», of the Iranian Grade 4 Persian textbook. One Persian narrator, exact Persian subtitles,
generated score and ambience, and a minimal film-player interface.

This repository is the Next.js (App Router) + PostgreSQL port of
`github.com/anatal3/repair3d/baghche`, with the cast rebuilt: the sphere-and-box heads were replaced by
parametric human heads that are modelled against authentic photographs where photographs exist.

## Run

```
npm install
npm run dev      # http://localhost:3000
npm run build && npm run start
```

| Route | What it is |
| --- | --- |
| `/` | The film player (Play / Pause, Restart, Volume, Subtitles, Full screen, progress, Low / Medium / High) |
| `/characters` | Character studio: turntable busts with orbit controls, soft lighting and gentle idle animation, next to the dossier that states what every face is based on |
| `/api/characters` | The dossier as JSON (PostgreSQL table `character_dossier`, seeded from `src/lib/dossier.ts`) |
| `/api/health` | Health check |

**Camera control.** The brief contains two contradictory instructions ("no OrbitControls" and "add orbit
controls"). They are reconciled like this: during playback the camera is fully automatic; OrbitControls are
enabled only while the film is paused (drag to look around the frozen frame), and they are always available
in the character studio, which is not part of the film.

## Characters — what changed

### Research

| Reference | What it documents | Licence |
| --- | --- | --- |
| Portrait, late life (`public/refs/baghcheban-portrait.jpg`) | The face: long oval face, high broad forehead, long nose with a broad rounded tip and wide alae, large ears with long lobes, deep-set dark eyes under hooded lids, brows sloping down at the outer ends, white swept-back hair, full white moustache, light suit and dark tie | Wikimedia Commons, public domain |
| Baghcheh-ye Atfal group photograph, Tabriz (`public/refs/baghcheh-atfal-tabriz.jpg`) | The Tabriz years: short dark hair with receding temples, dark moustache, dark suit, white shirt and tie; children with cropped hair and smocks | Wikimedia Commons, public domain (Ettela'at, 1976 reprint) |
| School for the deaf, Tehran, 1319 (`public/refs/baghcheban-tehran-1319.jpg`) | Build and dress at about 55 | Wikimedia Commons, public domain |

No photograph of Baghcheban as a child, teenager or young man was found, and none of his father.

### Method

* **Geometry** — the CC0 MakeHuman base mesh (artist-made facial topology with proper eye, mouth and ear
  loops) and 311 of its CC0 morph targets, baked by `tools/bake_heads.mjs` into
  `public/film/heads/head.{json,bin}` (1.9 MB).
* **Identity** — `JABBAR_SHAPE` in `src/film/heads.ts` is one set of modifier weights (nose, ears, forehead,
  eyes, brows, jaw) tuned by rendering the bust and comparing it with the portrait.
* **Age progression** — the same identity is combined with MakeHuman's age macros to give the boy (9), the
  teenager (15), the young teacher (27), the Tabriz years (41) and late life (75). Hair, moustache, brow
  colour, skin lines and clothing change with age; the bone structure does not.
* **Surface** — per-vertex skin tones with cavity shading, a painted face decal per character (brow hairs,
  lash line, lip line, stubble, age lines), a pore normal map and a physically based skin material with
  sheen. Eyes are separate glossy spheres with painted irises.
* **Hair** — scalp hair, moustaches and beards are alpha-tested shell layers grown from the head surface.
* **Rigging** — the head is a `SkinnedMesh` bound to the body skeleton (head, neck and upper-spine weights)
  with five morph targets taken from MakeHuman's expression units: blink, smile, brows up, brows down,
  inner brows up. Sleeping characters keep their eyes closed.
* **Everyone else** — unnamed characters get a seeded mix of ~30 facial modifiers, age, skin tone, hair and
  facial hair, so faces do not repeat.

### Documented versus reconstructed

| Character | Basis |
| --- | --- |
| Jabbar, late life (75) | Photograph-referenced |
| Jabbar, Tabriz years (41) | Photograph-referenced for dress, hair and moustache; facial detail de-aged from the portrait |
| Jabbar at 27, 15 and 9 | Age regression of the documented face — **not documented appearance** |
| His father | Artistic reconstruction (assumed family resemblance) — **no photograph known** |
| Maktab teacher, mother, deaf child, children, townspeople | Unnamed composites; not portraits of real people |

The same table, with the reference photographs, is shown to viewers at `/characters`.

## Where things are

| Path | Contents |
| --- | --- |
| `src/film/heads.ts` | Head builder: morphing, landmarks, skin, decal, hair shells, expression morphs |
| `src/film/animation-manager.ts` | Rigged characters, clothing, clip mapping, deterministic AnimationMixer, look-at, cast |
| `src/film/main.ts`, `timeline-manager.ts`, `scene-manager.ts`, `camera-manager.ts`, `audio-manager.ts`, `subtitle-manager.ts`, `asset-loader.ts`, `scenes-a.ts`, `scenes-b.ts`, `sets.ts` | Film core, the 16 scenes and the set toolkit (unchanged in structure) |
| `src/components/FilmPlayer.tsx`, `CharacterStudio.tsx` | Player UI and the character studio |
| `src/lib/dossier.ts`, `src/lib/dossier-store.ts`, `src/db/schema.ts` | Research dossier and its PostgreSQL store |
| `public/film/` | Locally packaged models, animation clips, textures, narration audio and the baked heads |
| `public/narration`, `public/subtitles`, `public/credits` | narration.txt, narration_timing.json, subtitles.srt / .vtt, CREDITS.md |
| `tools/` | `fetch_makehuman.sh` + `bake_heads.mjs` (heads), `build_narration.py` (narration, timing, SRT/VTT), Poly Haven fetchers |

## What was verified

* Type generation, `tsc --noEmit` and the production build pass.
* The character studio and the film were loaded in headless Chromium (software WebGL2). Busts of the cast
  and frames from nine points of the film were rendered and inspected, and the defects found were fixed
  (hair missing around the ears, lash strips reading as dark bags, stretched brow tails, block-shaped
  moustaches, oversized hats, a hole and a torn collar at the neck, a floating shirt front).
* The film builds all 16 scenes and reports no console errors.
* Against the production build: `/api/health`, `/api/characters` (12 dossier rows read back from PostgreSQL),
  the character studio and the film poster were loaded and checked.

## Limitations — please read

* **These are not 3D scans.** No photogrammetry was done. The likeness is a parametric sculpt whose
  proportions were adjusted by eye against three photographs, only one of which shows the face in detail.
  It is recognisably the same type of face; it is not a forensic reconstruction.
* **Skin is procedural.** MakeHuman's photographic skin textures are not in its public repository, so skin
  tone, lines and stubble are painted in code. Close-ups look clean rather than photographic.
* **Hair is shell-based.** It reads well at film distances; in extreme close-up the layers are visible.
* **Bodies and clothing** are still the original lofted garments on the CC0 Mesh2Motion body. They remain
  simpler than the heads; a few thin garment artefacts from the original project are still visible in some
  poses. The Tabriz-era Jabbar now wears a dark suit with shirt front and tie instead of a robe and sash.
* **The narrator is a synthetic neural voice** (Microsoft `fa-IR-FaridNeural`), unchanged from the original
  project; pronunciation has not been checked by ear.
* **No MP4 was rendered.** The film is delivered as the real-time Three.js build only.
* **Performance on real GPUs was not measured**; testing used software rendering. Every character now has
  a ~9k-triangle head, which is heavier than before.
* **Reading list.** Of the references supplied with the brief, these were read and applied: three.js
  `llms.txt` (addon import paths, WebGLRenderer), the GLTFLoader and CCDIKSolver docs, the skinning +
  morph-target example (expressions as morph targets on a skinned mesh), the threejs-skills notes on r188
  (e.g. `PCFSoftShadowMap` removal) and the headless-Chrome WebGL flags used for the render checks. The
  remaining links (asset marketplaces, KTX2 / glTF-Transform optimisation, camera-controls, toon shading,
  MCP tooling, lip-sync) were not needed for this change and were not worked through; CCDIK was read but is
  not used.
