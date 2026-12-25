// ---------------------------------------------------------------------------
// Film configuration: 13-scene storyboard, lighting presets, quality presets.
// Lesson 7 "مهمان شهر ما" (The Honored Guest of Our City) — Grade 4 Persian.
// ---------------------------------------------------------------------------

export type V3 = [number, number, number];
export type SetName = 'city' | 'sunfield' | 'classroom' | 'bedroom' | 'nightsky';
export type LightName =
  | 'night'
  | 'predawn'
  | 'dawn'
  | 'morning'
  | 'day'
  | 'sunrise'
  | 'arrival'
  | 'sunset'
  | 'finalWarm';

export interface LightPreset {
  sun: V3;
  sunColor: string;
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  fog: string;
  fogD: number;
  exposure: number;
}

export const LIGHTS: Record<LightName, LightPreset> = {
  night: {
    sun: [-0.45, 0.42, -0.75], sunColor: '#9fb8ee', sunI: 0.7,
    hemiSky: '#1c2b52', hemiGround: '#0b1020', hemiI: 1.0,
    fog: '#0b1328', fogD: 0.0060, exposure: 1.75,
  },
  predawn: {
    sun: [0.85, 0.14, -0.35], sunColor: '#ffb37d', sunI: 0.95,
    hemiSky: '#344c7a', hemiGround: '#2d2633', hemiI: 0.68,
    fog: '#414a6c', fogD: 0.0047, exposure: 1.55,
  },
  dawn: {
    sun: [0.82, 0.28, -0.35], sunColor: '#ffc288', sunI: 1.65,
    hemiSky: '#aac2ea', hemiGround: '#826b58', hemiI: 0.82,
    fog: '#eab990', fogD: 0.0037, exposure: 1.18,
  },
  morning: {
    sun: [0.68, 0.48, 0.25], sunColor: '#ffe2ba', sunI: 2.05,
    hemiSky: '#b7d2f5', hemiGround: '#b89e7c', hemiI: 0.9,
    fog: '#dfd8cf', fogD: 0.0029, exposure: 1.04,
  },
  day: {
    sun: [0.45, 0.85, 0.3], sunColor: '#fff3dc', sunI: 2.55,
    hemiSky: '#bcd9f5', hemiGround: '#c8b08a', hemiI: 1.0,
    fog: '#cfdbe4', fogD: 0.0024, exposure: 1.0,
  },
  sunrise: {
    sun: [0.0, 0.24, -1], sunColor: '#ffb474', sunI: 1.75,
    hemiSky: '#9fb8df', hemiGround: '#727e4d', hemiI: 0.92,
    fog: '#f4c694', fogD: 0.0032, exposure: 1.08,
  },
  arrival: {
    sun: [0.42, 0.72, -0.38], sunColor: '#fff0d8', sunI: 2.35,
    hemiSky: '#c4dcf2', hemiGround: '#cbb799', hemiI: 1.0,
    fog: '#d6dde2', fogD: 0.0022, exposure: 1.0,
  },
  sunset: {
    sun: [-0.85, 0.22, 0.42], sunColor: '#ff9d5c', sunI: 1.95,
    hemiSky: '#d49982', hemiGround: '#7a5946', hemiI: 0.85,
    fog: '#e2a47c', fogD: 0.0031, exposure: 1.08,
  },
  finalWarm: {
    sun: [-0.65, 0.38, -0.55], sunColor: '#ffc98c', sunI: 1.85,
    hemiSky: '#ccd9ea', hemiGround: '#9f8266', hemiI: 0.9,
    fog: '#e8d4b7', fogD: 0.0030, exposure: 1.06,
  },
};

export const SET_CENTERS: Record<SetName, V3> = {
  city: [0, 0, 0],
  sunfield: [0, 0, 900],
  classroom: [300, 0, 0],
  bedroom: [500, 0, 0],
  nightsky: [500, 0, 0],
};

export interface Birds { c: V3; r: number; n: number }

/** Which choreography ("stage") a shot films. */
export const STAGE = {
  streetMorning: 0, cleaning: 1, flags: 2, school: 3, night: 4, wake: 5, walkToSchool: 6, lines: 7, journey: 8,
  crowd: 9, arrival: 10, speech: 11, reading: 12, sunset: 13, finale: 14,
} as const;

export interface Shot {
  w: number;
  fov: number;
  /** [camera, look-at] keyframes */
  k: [V3, V3][];
  st: number;
  /** progress range of the stage choreography covered by this shot */
  sp?: [number, number];
  /** seconds into the school's walk at the start of the shot (stages lines / journey) */
  walk?: number;
  /** keyframes are offsets from the walking group */
  follow?: boolean;
  light?: [LightName, LightName];
  birds?: Birds;
  /** dissolve length from the previous shot in seconds (0 = straight cut) */
  mix?: number;
}

export interface SceneDef {
  id: string;
  light: [LightName, LightName];
  shots: Shot[];
  music: number;
  joyfulMusic?: boolean;
  wind: number;
  murmur: number;
  steps?: boolean;
  applause?: boolean;
  showEndCard?: boolean;
}

const S = STAGE;
const WINDOW_BIRDS: Birds = { c: [500, 3.1, -10.2], r: 2, n: 4 };

export const SCENES: SceneDef[] = [
  // 1 — A CITY WAITING: aerial, the student on his way, shopkeepers, flags over the street
  {
    id: 's01', light: ['morning', 'day'], music: 0.55, wind: 0.45, murmur: 0.28,
    shots: [
      { w: 0.33, fov: 40, st: S.flags, sp: [0, 0.5], birds: { c: [-20, 24, 40], r: 16, n: 8 }, k: [[[-112, 62, 112], [-6, 4, -10]], [[-52, 38, 84], [-8, 3, -14]], [[14, 22, 66], [-6, 3, -28]]] },
      { w: 0.25, fov: 32, st: S.streetMorning, sp: [0.1, 0.45], mix: 1.2, k: [[[-46.4, 1.42, 64.7], [-50.2, 1.02, 62.6]], [[-34.9, 1.36, 64.4], [-38.4, 1.05, 62.6]]] },
      { w: 0.21, fov: 36, st: S.cleaning, sp: [0, 0.3], mix: 0.8, k: [[[-39.2, 1.72, -47.9], [-35.2, 1.25, -51.2]], [[-36.6, 1.62, -47.4], [-35.0, 1.25, -51.2]]] },
      { w: 0.21, fov: 38, st: S.flags, sp: [0.5, 1], mix: 0.8, k: [[[-64, 7.6, 54], [-42, 5.8, 30]], [[-46, 7.4, 26], [-20, 5.6, -12]]] },
    ],
  },
  // 2 — THE CITY GETS READY: sweeping, washing, decorating, children with flags, families watching
  {
    id: 's02', light: ['day', 'day'], music: 0.62, joyfulMusic: true, wind: 0.5, murmur: 0.4,
    shots: [
      { w: 0.24, fov: 36, st: S.cleaning, sp: [0, 0.25], k: [[[-17.2, 1.35, 28.4], [-20.2, 0.86, 24.6]], [[-19.8, 1.25, 28.9], [-20.6, 0.86, 24.6]]] },
      { w: 0.26, fov: 38, st: S.cleaning, sp: [0.3, 0.64], mix: 0.6, k: [[[8.6, 1.35, 35.4], [11.9, 0.82, 31.1]], [[11.4, 1.5, 36.2], [11.6, 0.82, 30.9]]] },
      { w: 0.22, fov: 36, st: S.flags, sp: [0, 0.4], mix: 0.6, k: [[[-23.8, 1.25, 21.9], [-20.0, 1.75, 17.5]], [[-22.2, 1.5, 22.4], [-19.8, 1.6, 17.5]]] },
      { w: 0.28, fov: 34, st: S.flags, sp: [0.4, 1], mix: 0.6, k: [[[-15.4, 1.35, 22.6], [-17.4, 1.02, 18.9]], [[-18.2, 1.3, 23.0], [-17.3, 1.02, 18.9]]] },
    ],
  },
  // 3 — THE SCHOOL PREPARES: classroom, the student, the clock, lines in the yard, faces
  {
    id: 's03', light: ['day', 'day'], music: 0.55, wind: 0.4, murmur: 0.3,
    shots: [
      { w: 0.26, fov: 36, st: S.school, sp: [0, 0.4], k: [[[302.4, 1.65, -3.6], [299.0, 0.85, 0.9]], [[299.8, 1.5, -3.8], [298.9, 0.88, 0.9]]] },
      { w: 0.18, fov: 30, st: S.school, sp: [0.4, 0.6], mix: 0.7, k: [[[299.9, 1.32, -1.7], [298.5, 0.98, 0.6]], [[299.3, 1.28, -1.9], [298.5, 1.0, 0.6]]] },
      { w: 0.12, fov: 30, st: S.school, sp: [0.6, 0.75], mix: 0.5, k: [[[298.4, 2.1, -1.6], [294.2, 2.75, -5.8]], [[298.0, 2.2, -2.4], [294.2, 2.8, -5.8]]] },
      { w: 0.22, fov: 42, st: S.lines, sp: [0, 0.4], walk: -100, mix: 0.9, k: [[[-70.5, 4.2, 26], [-81, 1.0, 11]], [[-86, 3.2, 25], [-82, 1.0, 11]]] },
      { w: 0.22, fov: 32, st: S.lines, sp: [0.4, 1], walk: -80, mix: 0.6, k: [[[-86.6, 1.32, 16.4], [-83.2, 1.08, 11.4]], [[-79.2, 1.28, 16.2], [-81.0, 1.08, 11.2]]] },
    ],
  },
  // 4 — THE NIGHT BEFORE
  {
    id: 's04', light: ['night', 'predawn'], music: 0.45, wind: 0.18, murmur: 0,
    shots: [
      { w: 0.4, fov: 44, st: S.night, sp: [0, 0.42], k: [[[502.9, 1.7, -0.9], [504.5, 0.85, -2.2]], [[503.45, 1.5, -1.75], [504.6, 0.9, -2.5]]] },
      { w: 0.22, fov: 32, st: S.night, sp: [0.42, 0.62], mix: 1, k: [[[501.2, 2.25, -1.5], [503.7, 2.55, -4.85]], [[502.0, 2.4, -2.4], [503.7, 2.55, -4.85]]] },
      { w: 0.38, fov: 50, st: S.night, sp: [0.62, 1], mix: 1.2, k: [[[500.2, 2.05, -0.6], [500.0, 2.1, -24]], [[500.0, 2.25, -3.5], [500.0, 3.6, -42]]] },
    ],
  },
  // 5 — THE MORNING OF THE ARRIVAL
  {
    id: 's05', light: ['predawn', 'dawn'], music: 0.5, wind: 0.78, murmur: 0,
    shots: [
      { w: 0.27, fov: 40, st: S.wake, sp: [0, 0.3], birds: WINDOW_BIRDS, k: [[[498.7, 1.62, -1.5], [500.7, 1.2, -4.3]], [[499.5, 1.5, -2.4], [500.75, 1.22, -4.4]]] },
      { w: 0.42, fov: 24, st: S.wake, sp: [0.3, 0.68], birds: WINDOW_BIRDS, mix: 0.8, k: [[[500.75, 3.22, -8.3], [499.8, 3.1, -10.15]], [[499.3, 3.18, -8.45], [499.7, 3.1, -10.1]]] },
      { w: 0.31, fov: 38, st: S.wake, sp: [0.72, 1], birds: WINDOW_BIRDS, mix: 0.8, k: [[[498.3, 1.42, -13.0], [499.6, 1.2, -10.5]], [[499.1, 1.5, -13.6], [499.8, 1.45, -10.5]]] },
    ],
  },
  // 6 — THE SPARROWS AND THE CITY
  {
    id: 's06', light: ['dawn', 'morning'], music: 0.56, wind: 0.6, murmur: 0.1,
    shots: [
      { w: 0.3, fov: 26, st: S.wake, sp: [0.3, 0.6], birds: { ...WINDOW_BIRDS, n: 3 }, k: [[[498.7, 3.35, -8.2], [500.1, 3.1, -10.2]], [[500.0, 3.05, -8.0], [500.2, 3.12, -10.2]]] },
      { w: 0.38, fov: 44, st: S.walkToSchool, sp: [0.2, 0.55], birds: { c: [-66, 13, 44], r: 13, n: 12 }, mix: 1.2, k: [[[-34, 17, 72], [-58, 9, 40]], [[-52, 15, 56], [-78, 7, 14]], [[-58, 12, 44], [-30, 3, 0]]] },
      { w: 0.32, fov: 34, st: S.walkToSchool, sp: [0.08, 0.25], birds: { c: [-40, 6.5, 55], r: 5, n: 6 }, mix: 1, k: [[[-34.4, 1.42, 63.0], [-30.8, 1.08, 60.4]], [[-46.9, 1.36, 62.8], [-43.8, 1.1, 60.4]]] },
    ],
  },
  // 7 — STUDENTS BEGIN THEIR JOURNEY
  {
    id: 's07', light: ['morning', 'day'], music: 0.6, wind: 0.42, murmur: 0.45, steps: true,
    shots: [
      { w: 0.22, fov: 36, st: S.lines, sp: [0.6, 1], walk: -9, k: [[[-74.8, 1.7, 17.6], [-80.5, 1.05, 11.2]], [[-75.6, 1.6, 17.0], [-81.5, 1.05, 11.2]]] },
      { w: 0.26, fov: 38, st: S.journey, sp: [0, 0.3], walk: 9, follow: true, mix: 0.7, k: [[[4.6, 1.5, 6.4], [0, 0.98, 0.6]], [[5.2, 1.45, 4.6], [0, 1.0, 0.4]]] },
      { w: 0.27, fov: 36, st: S.journey, sp: [0.3, 0.6], walk: 34, follow: true, mix: 0.7, k: [[[5.0, 1.35, 3.4], [0.4, 1.02, 0]], [[4.4, 1.4, 4.2], [0.6, 1.02, 0]]] },
      { w: 0.25, fov: 46, st: S.journey, sp: [0.6, 1], walk: 50, follow: true, mix: 0.7, k: [[[3, 4.2, 9], [0, 0.8, 0]], [[6, 15, 24], [8, 0.4, -9]]] },
    ],
  },
  // 8 — THE GREAT CROWD
  {
    id: 's08', light: ['day', 'day'], music: 0.64, wind: 0.42, murmur: 1,
    shots: [
      { w: 0.34, fov: 46, st: S.crowd, sp: [0.2, 0.7], k: [[[-46, 21, 45], [-2, 0, -8]], [[-12, 18, 46], [0, 0, -9]], [[24, 15, 38], [0, 0, -10]]] },
      { w: 0.34, fov: 40, st: S.crowd, sp: [0.7, 1], mix: 0.9, k: [[[24, 13, 40], [0, 0.6, 6]], [[8, 3.6, 24], [-6, 1.1, 6]], [[-1, 2.3, 16], [-10, 1.2, 4]]] },
      { w: 0.32, fov: 34, st: S.crowd, sp: [0.9, 1], mix: 0.8, k: [[[14, 1.75, 10.5], [8, 1.35, 16]], [[4, 1.8, 11.5], [-2, 1.35, 17.5]]] },
    ],
  },
  // 9 — THE MOMENT OF ARRIVAL (hush, faces, everyone turns, distant dignified silhouette)
  {
    id: 's09', light: ['day', 'arrival'], music: 0.36, wind: 0.28, murmur: 0.7, applause: true,
    shots: [
      { w: 0.27, fov: 32, st: S.arrival, sp: [0.05, 0.36], k: [[[-6.4, 1.52, -2.9], [-5.0, 1.32, 1.2]], [[4.0, 1.5, -2.9], [3.4, 1.32, 1.2]]] },
      { w: 0.25, fov: 42, st: S.arrival, sp: [0.38, 0.62], mix: 0.7, k: [[[9, 5.2, -20], [-2, 0.9, 4]], [[2, 4.4, -22], [-2, 0.9, 6]]] },
      { w: 0.25, fov: 34, st: S.arrival, sp: [0.55, 0.8], mix: 0.7, k: [[[12, 2.6, -14], [-19, 1.5, -40]], [[14, 2.8, -15], [-6, 1.9, -33]]] },
      { w: 0.23, fov: 44, st: S.arrival, sp: [0.8, 1], mix: 0.8, k: [[[4.6, 3.0, -36.4], [0, 1.7, 0]], [[3.0, 2.95, -35.8], [-0.6, 1.6, 6]]] },
    ],
  },
  // 10 — THE SUN AND THE SUNFLOWERS (match cut: flower heads -> people)
  {
    id: 's10', light: ['sunrise', 'sunrise'], music: 0.6, wind: 0.4, murmur: 0.05,
    shots: [
      { w: 0.26, fov: 44, st: S.arrival, sp: [0.2, 0.3], k: [[[4.6, 3.6, 915], [0, 3.0, 880]], [[2.8, 2.9, 912], [0, 2.7, 880]]] },
      { w: 0.3, fov: 38, st: S.arrival, sp: [0.27, 0.48], mix: 1, k: [[[2.2, 3.0, 887.4], [0, 1.0, 896]], [[-0.8, 2.75, 889.4], [0, 1.0, 898]]] },
      { w: 0.26, fov: 38, st: S.arrival, sp: [0.38, 0.72], light: ['arrival', 'arrival'], mix: 2.2, k: [[[2.2, 2.75, -6.6], [0, 0.85, 1.6]], [[-0.8, 2.55, -5.0], [0, 0.85, 3.4]]] },
      { w: 0.18, fov: 46, st: S.arrival, sp: [0.72, 0.74], light: ['arrival', 'arrival'], mix: 0.9, k: [[[3, 8, -26], [0, 0.4, 6]], [[0, 11, -27], [0, 0, 10]]] },
    ],
  },
  // 11 — THE SPEECH AND THE POWER OF THINKING (rear view, listeners, then images of thought)
  {
    id: 's11', light: ['arrival', 'day'], music: 0.44, wind: 0.25, murmur: 0.05,
    shots: [
      { w: 0.17, fov: 42, st: S.speech, sp: [0, 0.3], k: [[[1.9, 2.75, -34.4], [-0.5, 1.75, -10]], [[1.3, 2.7, -34.1], [0.1, 1.65, -8]]] },
      { w: 0.17, fov: 30, st: S.speech, sp: [0.3, 0.6], mix: 0.8, k: [[[-5.2, 1.5, -2.9], [-4.0, 1.32, 1.0]], [[2.6, 1.48, -2.9], [2.0, 1.32, 1.0]]] },
      { w: 0.19, fov: 34, st: S.reading, sp: [0.05, 0.36], light: ['morning', 'day'], mix: 1.2, k: [[[500.6, 1.5, -1.9], [499.0, 0.9, -3.45]], [[500.0, 1.34, -2.2], [499.0, 0.88, -3.45]]] },
      { w: 0.17, fov: 40, st: S.school, sp: [0.2, 0.7], light: ['morning', 'day'], mix: 1.2, k: [[[299.6, 1.55, 2.6], [297.8, 1.32, -3.9]], [[300.6, 1.5, 1.7], [297.9, 1.35, -3.9]]] },
      { w: 0.14, fov: 42, st: S.reading, sp: [0.36, 0.7], light: ['morning', 'day'], mix: 1.2, birds: { ...WINDOW_BIRDS, n: 2 }, k: [[[498.8, 2.1, -6.2], [500.2, 2.2, -16.0]], [[499.6, 2.4, -7.8], [500.0, 2.6, -18.0]]] },
      { w: 0.16, fov: 30, st: S.reading, sp: [0.7, 1], light: ['morning', 'day'], mix: 1.2, k: [[[500.4, 1.3, -2.1], [498.95, 1.0, -3.42]], [[500.1, 1.34, -2.0], [498.95, 1.04, -3.42]]] },
    ],
  },
  // 12 — THE MEANING OF THE LESSON (montage, then the city from the hills)
  {
    id: 's12', light: ['day', 'sunset'], music: 0.62, wind: 0.42, murmur: 0.14,
    shots: [
      { w: 0.12, fov: 36, st: S.flags, sp: [0.1, 0.4], light: ['day', 'day'], k: [[[-42, 3.2, 57], [-24, 2.4, 60]], [[-36, 3.0, 57], [-18, 2.4, 60.6]]] },
      { w: 0.13, fov: 34, st: S.journey, sp: [0.3, 0.5], walk: 40, follow: true, light: ['morning', 'morning'], mix: 1.2, k: [[[4.8, 1.3, 2.6], [0.4, 1.0, 0]], [[4.2, 1.35, 3.6], [0.4, 1.0, 0]]] },
      { w: 0.12, fov: 24, st: S.wake, sp: [0.35, 0.6], light: ['dawn', 'dawn'], birds: WINDOW_BIRDS, mix: 1.2, k: [[[499.2, 3.2, -8.4], [499.75, 3.12, -10.1]], [[500.0, 3.2, -8.5], [499.8, 3.12, -10.1]]] },
      { w: 0.13, fov: 42, st: S.crowd, sp: [0.8, 1], light: ['day', 'day'], mix: 1.2, k: [[[-14, 6, 30], [2, 0.8, 0]], [[-6, 9, 32], [2, 0.6, -4]]] },
      { w: 0.12, fov: 38, st: S.arrival, sp: [0.3, 0.46], light: ['sunrise', 'sunrise'], mix: 1.2, k: [[[1.4, 2.9, 888], [0, 1.0, 896.5]], [[-0.4, 2.7, 889], [0, 1.0, 897.5]]] },
      { w: 0.13, fov: 32, st: S.reading, sp: [0.7, 1], light: ['morning', 'day'], mix: 1.2, k: [[[500.7, 1.4, -2.3], [499.0, 0.96, -3.42]], [[500.3, 1.36, -2.1], [499.0, 0.98, -3.42]]] },
      { w: 0.25, fov: 50, st: S.sunset, sp: [0.4, 1], light: ['sunset', 'sunset'], birds: { c: [-50, 14, 50], r: 14, n: 10 }, mix: 1.4, k: [[[-40, 12, 60], [-4, 4, -24]], [[-86, 44, 118], [0, 4, -28]], [[-150, 92, 190], [0, 4, -30]]] },
    ],
  },
  // 13 — THINK AND UNDERSTAND
  {
    id: 's13', light: ['sunset', 'finalWarm'], music: 0.46, wind: 0.22, murmur: 0, showEndCard: true,
    shots: [
      { w: 0.42, fov: 34, st: S.finale, sp: [0, 0.55], birds: { ...WINDOW_BIRDS, n: 1 }, k: [[[500.5, 1.42, -2.0], [499.0, 0.88, -3.45]], [[500.1, 1.3, -2.25], [499.05, 0.9, -3.45]]] },
      { w: 0.2, fov: 26, st: S.finale, sp: [0.55, 0.75], birds: { ...WINDOW_BIRDS, n: 1 }, mix: 1.2, k: [[[500.3, 2.05, -5.0], [500.8, 3.1, -10.25]], [[500.4, 2.15, -5.3], [500.8, 3.1, -10.25]]] },
      { w: 0.38, fov: 44, st: S.finale, sp: [0.75, 1], birds: { ...WINDOW_BIRDS, n: 1 }, mix: 1.4, k: [[[500.9, 1.45, -1.5], [499.4, 1.15, -4.0]], [[501.8, 1.75, 0.8], [499.7, 1.4, -4.4]]] },
    ],
  },
];

export interface QualityPreset {
  id: 'low' | 'medium' | 'high';
  label: string;
  pixelRatio: number;
  shadowMap: number;
  farCrowd: number;
  birdCount: number;
  treeCount: number;
}

export const QUALITY: Record<'low' | 'medium' | 'high', QualityPreset> = {
  low: { id: 'low', label: 'کم', pixelRatio: 0.85, shadowMap: 1024, farCrowd: 1100, birdCount: 6, treeCount: 120 },
  medium: { id: 'medium', label: 'متوسط', pixelRatio: Math.min(window.devicePixelRatio || 1, 1.25), shadowMap: 2048, farCrowd: 2600, birdCount: 10, treeCount: 170 },
  high: { id: 'high', label: 'بالا', pixelRatio: Math.min(window.devicePixelRatio || 1, 1.75), shadowMap: 4096, farCrowd: 3600, birdCount: 12, treeCount: 230 },
};
