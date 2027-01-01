// Manifest of the locally packaged film assets (served from /public/film). No external URLs are used at playback.
const map = (dir: string, ext: string, names: string[]) =>
  Object.fromEntries(names.map((n) => [`${dir}/${n}${ext}`, `${dir}/${n}${ext}`])) as Record<string, string>;

export const modelUrls = map('/film/models', '.glb', ["Barrel_01", "book_encyclopedia_set_01", "brass_pan_01", "brass_pot_01", "brass_vase_01", "ceramic_vase_01", "jug_01", "painted_wooden_bench", "painted_wooden_chair_01", "painted_wooden_table", "planter_pot_clay", "vintage_oil_lamp", "wicker_basket_01", "wooden_bookshelf_worn", "wooden_bowl_01", "wooden_bucket_01", "wooden_crate_01", "wooden_ladder", "wooden_table_02"]);
export const charUrls = map('/film/characters', '.glb', ["anim_clapping", "anim_fixing-kneeling", "anim_greeting", "anim_hammering", "anim_horse-walk", "anim_idle-lantern", "anim_idle-listening", "anim_idle-subtle", "anim_idle-talking", "anim_interact", "anim_kneel", "anim_knock", "anim_meditate", "anim_sitting-idle", "anim_sitting-talking", "anim_sitting-writing", "anim_sleeping", "anim_walk", "anim_walk-carry", "anim_walk-female", "horse", "human"]);
export const texUrls = map('/film/textures', '.jpg', ["brick_floor_003_diff", "brick_floor_003_nor", "clay_plaster_diff", "clay_plaster_nor", "cobblestone_floor_04_diff", "cobblestone_floor_04_nor", "dry_ground_01_diff", "dry_ground_01_nor", "snow_02_diff", "snow_02_nor", "weathered_brown_planks_diff", "weathered_brown_planks_nor", "white_plaster_02_diff", "white_plaster_02_nor", "yellow_bricks_diff", "yellow_bricks_nor"]);
export const narrationUrl = '/film/audio/narration.mp3';
export const headUrls = { meta: '/film/heads/head.json', bin: '/film/heads/head.bin' };
