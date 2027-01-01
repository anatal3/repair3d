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
    sun: [0.58, 0.28, -0.76], sunColor: '#ffc27e', sunI: 2.05,
    hemiSky: '#adc4e8', hemiGround: '#828b58', hemiI: 0.98,
    fog: '#f4cca0', fogD: 0.0026, exposure: 1.12,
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

export interface Birds {
  c: V3;
  r: number;
  n: number;
  mode?: 'window' | 'cityPerch' | 'soar';
}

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
const WINDOW_BIRDS: Birds = { c: [500, 3.1, -10.2], r: 2, n: 4, mode: 'window' };

export const SCENES: SceneDef[] = [
  // 1 — A CITY WAITING: aerial, the student on the clean sidewalk, shopkeepers, flags over the street
  {
    id: 's01', light: ['morning', 'day'], music: 0.55, wind: 0.45, murmur: 0.28,
    shots: [
      { w: 0.33, fov: 40, st: S.flags, sp: [0, 0.5], birds: { c: [-20, 22, 40], r: 18, n: 8, mode: 'soar' }, k: [[[-112, 62, 112], [-6, 4, -10]], [[-52, 38, 84], [-8, 3, -14]], [[14, 22, 66], [-6, 3, -28]]] },
      { w: 0.25, fov: 32, st: S.streetMorning, sp: [0.1, 0.45], mix: 1.2, k: [[[-46.2, 1.38, 60.2], [-50.2, 1.02, 58.35]], [[-34.7, 1.34, 60.0], [-38.4, 1.05, 58.35]]] },
      { w: 0.21, fov: 36, st: S.cleaning, sp: [0, 0.3], mix: 0.8, k: [[[-39.2, 1.72, -47.9], [-35.2, 1.25, -51.2]], [[-36.6, 1.62, -47.4], [-35.0, 1.25, -51.2]]] },
      { w: 0.21, fov: 38, st: S.flags, sp: [0.5, 1], mix: 0.8, k: [[[-64, 7.6, 54], [-42, 5.8, 30]], [[-46, 7.4, 26], [-20, 5.6, -12]]] },
    ],
  },
  // 2 — THE CITY GETS READY: step-and-sweep cleaner (00:38), washing, decorating, children with flags
  {
    id: 's02', light: ['day', 'day'], music: 0.62, joyfulMusic: true, wind: 0.5, murmur: 0.4,
    shots: [
      { w: 0.24, fov: 36, st: S.cleaning, sp: [0, 0.25], k: [[[-17.4, 1.32, 27.6], [-20.6, 0.84, 24.4]], [[-19.1, 1.26, 28.2], [-20.2, 0.84, 24.8]]] },
      { w: 0.26, fov: 38, st: S.cleaning, sp: [0.3, 0.64], mix: 0.6, k: [[[8.6, 1.35, 35.4], [11.9, 0.82, 31.1]], [[11.4, 1.5, 36.2], [11.6, 0.82, 30.9]]] },
      { w: 0.22, fov: 36, st: S.flags, sp: [0, 0.4], mix: 0.6, k: [[[-23.8, 1.25, 21.9], [-20.0, 1.75, 17.5]], [[-22.2, 1.5, 22.4], [-19.8, 1.6, 17.5]]] },
      { w: 0.28, fov: 34, st: S.flags, sp: [0.4, 1], mix: 0.6, k: [[[-15.4, 1.35, 22.6], [-17.4, 1.02, 18.9]], [[-18.2, 1.3, 23.0], [-17.3, 1.02, 18.9]]] },
    ],
  },
  // 3 — THE SCHOOL PREPARES: varied classroom students & ergonomic desks (01:20), clock, lines in the yard
  {
    id: 's03', light: ['day', 'day'], music: 0.55, wind: 0.4, murmur: 0.3,
    shots: [
      { w: 0.26, fov: 36, st: S.school, sp: [0, 0.4], k: [[[302.5, 1.56, -3.45], [299.1, 0.78, 0.75]], [[300.1, 1.46, -3.65], [298.9, 0.8, 0.75]]] },
      { w: 0.18, fov: 30, st: S.school, sp: [0.4, 0.6], mix: 0.7, k: [[[299.75, 1.24, -1.25], [298.5, 0.86, 0.45]], [[299.15, 1.2, -1.4], [298.5, 0.88, 0.45]]] },
      { w: 0.12, fov: 30, st: S.school, sp: [0.6, 0.75], mix: 0.5, k: [[[298.4, 2.1, -1.6], [294.2, 2.75, -5.8]], [[298.0, 2.2, -2.4], [294.2, 2.8, -5.8]]] },
      { w: 0.22, fov: 42, st: S.lines, sp: [0, 0.4], walk: -100, mix: 0.9, k: [[[-70.5, 4.2, 26], [-81, 1.0, 11]], [[-86, 3.2, 25], [-82, 1.0, 11]]] },
      { w: 0.22, fov: 32, st: S.lines, sp: [0.4, 1], walk: -80, mix: 0.6, k: [[[-86.6, 1.32, 16.4], [-83.2, 1.08, 11.4]], [[-79.2, 1.28, 16.2], [-81.0, 1.08, 11.2]]] },
    ],
  },
  // 4 — THE NIGHT BEFORE (02:00 body-draped quilt & 02:20 sill-clear curtains)
  {
    id: 's04', light: ['night', 'predawn'], music: 0.45, wind: 0.18, murmur: 0,
    shots: [
      { w: 0.4, fov: 42, st: S.night, sp: [0, 0.42], k: [[[502.85, 1.52, -0.85], [504.55, 0.72, -2.0]], [[503.38, 1.32, -1.65], [504.58, 0.72, -2.25]]] },
      { w: 0.22, fov: 32, st: S.night, sp: [0.42, 0.62], mix: 1, k: [[[501.2, 2.25, -1.5], [503.7, 2.55, -4.85]], [[502.0, 2.4, -2.4], [503.7, 2.55, -4.85]]] },
      { w: 0.38, fov: 48, st: S.night, sp: [0.62, 1], mix: 1.2, k: [[[500.15, 2.0, -0.7], [500.0, 2.1, -24]], [[500.0, 2.18, -3.35], [500.0, 3.4, -42]]] },
    ],
  },
  // 5 — THE MORNING OF THE ARRIVAL (02:40 natural potted geranium & proportioned room props)
  {
    id: 's05', light: ['predawn', 'dawn'], music: 0.5, wind: 0.78, murmur: 0,
    shots: [
      { w: 0.27, fov: 40, st: S.wake, sp: [0, 0.3], birds: WINDOW_BIRDS, k: [[[498.85, 1.52, -1.65], [500.85, 1.12, -4.2]], [[499.55, 1.44, -2.45], [500.85, 1.15, -4.25]]] },
      { w: 0.42, fov: 24, st: S.wake, sp: [0.3, 0.68], birds: WINDOW_BIRDS, mix: 0.8, k: [[[500.75, 3.22, -8.3], [499.8, 3.1, -10.15]], [[499.3, 3.18, -8.45], [499.7, 3.1, -10.1]]] },
      { w: 0.31, fov: 38, st: S.wake, sp: [0.72, 1], birds: WINDOW_BIRDS, mix: 0.8, k: [[[498.3, 1.42, -13.0], [499.6, 1.2, -10.5]], [[499.1, 1.5, -13.6], [499.8, 1.45, -10.5]]] },
    ],
  },
  // 6 — THE SPARROWS AND THE CITY (03:28 sparrows perched & hopping on real city tree branches; 03:39 clean sidewalk)
  {
    id: 's06', light: ['dawn', 'morning'], music: 0.56, wind: 0.6, murmur: 0.1,
    shots: [
      { w: 0.3, fov: 26, st: S.wake, sp: [0.3, 0.6], birds: { ...WINDOW_BIRDS, n: 3 }, k: [[[498.7, 3.35, -8.2], [500.1, 3.1, -10.2]], [[500.0, 3.05, -8.0], [500.2, 3.12, -10.2]]] },
      { w: 0.38, fov: 32, st: S.walkToSchool, sp: [0.2, 0.55], birds: { c: [-54, 3.8, 49.5], r: 4, n: 7, mode: 'cityPerch' }, mix: 1.2, k: [[[-50.6, 4.15, 53.8], [-53.8, 3.72, 49.5]], [[-55.6, 4.25, 53.9], [-53.8, 3.78, 49.4]]] },
      { w: 0.32, fov: 34, st: S.walkToSchool, sp: [0.08, 0.25], birds: { c: [-40, 12, 52], r: 11, n: 6, mode: 'soar' }, mix: 1, k: [[[-34.2, 1.38, 60.35], [-30.6, 1.06, 58.35]], [[-46.6, 1.34, 60.2], [-43.4, 1.08, 58.35]]] },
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
  // 9 — THE MOMENT OF ARRIVAL (05:23–05:41 strictly anonymous: hushed faces -> crowd turns -> sunlit faces -> close-up of ONLY the calm hand on lectern!)
  {
    id: 's09', light: ['day', 'arrival'], music: 0.36, wind: 0.28, murmur: 0.7, applause: true,
    shots: [
      { w: 0.26, fov: 32, st: S.arrival, sp: [0.05, 0.36], k: [[[-6.4, 1.52, -2.9], [-5.0, 1.32, 1.2]], [[4.0, 1.5, -2.9], [3.4, 1.32, 1.2]]] },
      { w: 0.26, fov: 42, st: S.arrival, sp: [0.38, 0.62], mix: 0.7, k: [[[9, 5.2, -20], [-2, 0.9, 4]], [[2, 4.4, -22], [-2, 0.9, 6]]] },
      // 05:23–05:33: Respectful close pan across front-row students, mothers & elders looking forward as warm arrival light washes over them (guest off-screen!)
      { w: 0.25, fov: 30, st: S.arrival, sp: [0.6, 0.74], mix: 0.8, k: [[[-4.6, 1.44, -2.5], [-3.2, 1.26, 1.0]], [[2.2, 1.46, -2.5], [1.4, 1.28, 1.0]]] },
      // 05:33–05:42: Dignified close-up of ONLY the guest's hand & cuff resting calmly on the walnut lectern beside the microphone (crowd blurred beyond!)
      { w: 0.23, fov: 25, st: S.arrival, sp: [0.75, 0.98], mix: 0.8, k: [[[-0.36, 2.22, -30.68], [0.09, 2.0, -29.92]], [[-0.26, 2.2, -30.64], [0.08, 2.0, -29.88]]] },
    ],
  },
  // 10 — THE SUN AND THE SUNFLOWERS (05:53–06:00 natural heliotropic turn with flexible stem & calyx -> match cut to crowd)
  {
    id: 's10', light: ['sunrise', 'sunrise'], music: 0.6, wind: 0.4, murmur: 0.05,
    shots: [
      // Rising golden sun above the hills & field of sunflowers
      { w: 0.24, fov: 42, st: S.arrival, sp: [0.05, 0.22], k: [[[-12, 2.85, 912], [18, 2.6, 882]], [[-9, 2.65, 909], [18, 2.8, 882]]] },
      // 05:51–06:02: Sunlit 3/4 front view as the sunflowers smoothly lift & turn their golden blooms toward the morning sun!
      { w: 0.32, fov: 35, st: S.arrival, sp: [0.2, 0.52], mix: 1.0, k: [[[7.6, 2.18, 890.8], [0.2, 1.48, 899.6]], [[5.8, 2.12, 889.8], [-0.8, 1.5, 900.4]]] },
      // Visual match cut onto the crowd turning in the same 3/4 wave
      { w: 0.26, fov: 36, st: S.arrival, sp: [0.38, 0.72], light: ['arrival', 'arrival'], mix: 1.9, k: [[[5.8, 2.65, -6.2], [-0.4, 0.95, 2.0]], [[2.4, 2.5, -5.2], [-0.8, 0.95, 3.4]]] },
      { w: 0.18, fov: 46, st: S.arrival, sp: [0.72, 0.74], light: ['arrival', 'arrival'], mix: 0.9, k: [[[3, 8, -26], [0, 0.4, 6]], [[0, 11, -27], [0, 0, 10]]] },
    ],
  },
  // 11 — THE SPEECH AND THE POWER OF THINKING (06:19–06:27 strictly anonymous podium/mic/hand -> listeners -> 06:36 student squarely facing book!)
  {
    id: 's11', light: ['arrival', 'day'], music: 0.44, wind: 0.25, murmur: 0.05,
    shots: [
      // 06:18–06:27: Strictly anonymous close framing over the lectern, paper notes, microphone & subtle hand gesture toward the attentive crowd!
      { w: 0.17, fov: 26, st: S.speech, sp: [0, 0.3], k: [[[-0.32, 2.23, -30.68], [0.09, 1.98, -29.82]], [[-0.22, 2.21, -30.64], [0.07, 1.97, -29.78]]] },
      { w: 0.17, fov: 30, st: S.speech, sp: [0.3, 0.6], mix: 0.8, k: [[[-5.2, 1.5, -2.9], [-4.0, 1.32, 1.0]], [[2.6, 1.48, -2.9], [2.0, 1.32, 1.0]]] },
      // 06:35–06:45 (06:36): Student seated squarely at his desk directly facing the open illustrated Persian textbook!
      { w: 0.19, fov: 34, st: S.reading, sp: [0.05, 0.38], light: ['morning', 'day'], mix: 1.1, k: [[[500.42, 1.26, -4.08], [499.45, 0.78, -3.32]], [[500.2, 1.2, -3.96], [499.45, 0.76, -3.35]]] },
      { w: 0.17, fov: 38, st: S.school, sp: [0.2, 0.7], light: ['morning', 'day'], mix: 1.2, k: [[[299.6, 1.52, 2.5], [297.9, 1.3, -3.8]], [[300.5, 1.48, 1.7], [298.0, 1.32, -3.8]]] },
      { w: 0.14, fov: 42, st: S.reading, sp: [0.36, 0.7], light: ['morning', 'day'], mix: 1.2, birds: { ...WINDOW_BIRDS, n: 2 }, k: [[[498.8, 2.1, -6.2], [500.2, 2.2, -16.0]], [[499.6, 2.4, -7.8], [500.0, 2.6, -18.0]]] },
      { w: 0.16, fov: 30, st: S.reading, sp: [0.7, 1], light: ['morning', 'day'], mix: 1.2, k: [[[500.28, 1.16, -2.42], [499.45, 0.78, -3.44]], [[500.18, 1.22, -2.35], [499.45, 0.88, -3.55]]] },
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
      { w: 0.12, fov: 34, st: S.arrival, sp: [0.24, 0.48], light: ['sunrise', 'sunrise'], mix: 1.2, k: [[[7.2, 2.05, 891.0], [0.2, 1.52, 899.6]], [[5.8, 2.0, 890.2], [-0.6, 1.54, 900.2]]] },
      { w: 0.13, fov: 32, st: S.reading, sp: [0.7, 1], light: ['morning', 'day'], mix: 1.2, k: [[[500.32, 1.2, -3.94], [499.45, 0.76, -3.36]], [[500.18, 1.16, -3.86], [499.45, 0.82, -3.42]]] },
      { w: 0.25, fov: 50, st: S.sunset, sp: [0.4, 1], light: ['sunset', 'sunset'], birds: { c: [-50, 16, 50], r: 16, n: 10, mode: 'soar' }, mix: 1.4, k: [[[-40, 12, 60], [-4, 4, -24]], [[-86, 44, 118], [0, 4, -28]], [[-150, 92, 190], [0, 4, -30]]] },
    ],
  },
  // 13 — THINK AND UNDERSTAND (reading at sunlit desk -> gazing at sparrow on branch -> gentle pull-back)
  {
    id: 's13', light: ['sunset', 'finalWarm'], music: 0.46, wind: 0.22, murmur: 0, showEndCard: true,
    shots: [
      { w: 0.42, fov: 34, st: S.finale, sp: [0, 0.54], birds: { ...WINDOW_BIRDS, n: 1 }, k: [[[500.44, 1.28, -4.1], [499.45, 0.78, -3.32]], [[500.18, 1.2, -3.96], [499.45, 0.76, -3.38]]] },
      { w: 0.22, fov: 28, st: S.finale, sp: [0.54, 0.76], birds: { ...WINDOW_BIRDS, n: 1 }, mix: 1.2, k: [[[499.95, 1.38, -2.55], [500.35, 2.35, -8.2]], [[500.1, 1.95, -4.6], [500.6, 3.05, -10.2]]] },
      { w: 0.36, fov: 42, st: S.finale, sp: [0.76, 1], birds: { ...WINDOW_BIRDS, n: 1 }, mix: 1.4, k: [[[500.6, 1.42, -1.8], [499.5, 1.05, -3.8]], [[501.6, 1.72, 0.6], [499.65, 1.32, -4.2]]] },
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
