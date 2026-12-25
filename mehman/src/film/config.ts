// ---------------------------------------------------------------------------
// Film configuration: 15-scene storyboard, lighting presets, quality presets.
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
    sun: [-0.45, 0.42, -0.75], sunColor: '#9fb8ee', sunI: 0.42,
    hemiSky: '#1c2b52', hemiGround: '#0b1020', hemiI: 0.55,
    fog: '#0b1328', fogD: 0.011, exposure: 1.0,
  },
  predawn: {
    sun: [0.85, 0.14, -0.35], sunColor: '#ffb37d', sunI: 0.95,
    hemiSky: '#344c7a', hemiGround: '#2d2633', hemiI: 0.68,
    fog: '#414a6c', fogD: 0.0085, exposure: 1.25,
  },
  dawn: {
    sun: [0.82, 0.28, -0.35], sunColor: '#ffc288', sunI: 1.65,
    hemiSky: '#aac2ea', hemiGround: '#826b58', hemiI: 0.82,
    fog: '#eab990', fogD: 0.0068, exposure: 1.18,
  },
  morning: {
    sun: [0.68, 0.48, 0.25], sunColor: '#ffe2ba', sunI: 2.05,
    hemiSky: '#b7d2f5', hemiGround: '#b89e7c', hemiI: 0.9,
    fog: '#ebd8bc', fogD: 0.0052, exposure: 1.04,
  },
  day: {
    sun: [0.45, 0.85, 0.3], sunColor: '#fff3dc', sunI: 2.55,
    hemiSky: '#bcd9f5', hemiGround: '#c8b08a', hemiI: 1.0,
    fog: '#e4e3d6', fogD: 0.0044, exposure: 1.0,
  },
  sunrise: {
    sun: [0.0, 0.24, -1], sunColor: '#ffb474', sunI: 1.75,
    hemiSky: '#9fb8df', hemiGround: '#727e4d', hemiI: 0.92,
    fog: '#f4c694', fogD: 0.0058, exposure: 1.08,
  },
  arrival: {
    sun: [0.22, 0.78, 0.45], sunColor: '#fff0d8', sunI: 2.35,
    hemiSky: '#c4dcf2', hemiGround: '#cbb799', hemiI: 1.0,
    fog: '#e8dcc9', fogD: 0.004, exposure: 1.0,
  },
  sunset: {
    sun: [-0.85, 0.22, 0.42], sunColor: '#ff9d5c', sunI: 1.95,
    hemiSky: '#d49982', hemiGround: '#7a5946', hemiI: 0.85,
    fog: '#e2a47c', fogD: 0.0056, exposure: 1.08,
  },
  finalWarm: {
    sun: [-0.65, 0.38, -0.55], sunColor: '#ffc98c', sunI: 1.85,
    hemiSky: '#ccd9ea', hemiGround: '#9f8266', hemiI: 0.9,
    fog: '#e8d4b7', fogD: 0.0055, exposure: 1.06,
  },
};

export const SET_CENTERS: Record<SetName, V3> = {
  city: [0, 0, 0],
  sunfield: [0, 0, 900],
  classroom: [300, 0, 0],
  bedroom: [500, 0, 0],
  nightsky: [500, 0, 0],
};

export interface Shot {
  w: number;
  fov: number;
  k: [V3, V3][];
}

export interface SceneDef {
  id: string;
  sets: SetName[];
  lightFrom: LightName;
  lightTo: LightName;
  shots: Shot[];
  birds?: { c: V3; r: number; n: number };
  music: number;
  joyfulMusic?: boolean;
  wind: number;
  murmur: number;
  applause?: boolean;
  showEndCard?: boolean;
}

export const SCENES: SceneDef[] = [
  // SCENE 1 — NEWS OF THE ARRIVAL (early morning peaceful city, aerial -> student on way)
  {
    id: 's01',
    sets: ['city'], lightFrom: 'morning', lightTo: 'day',
    birds: { c: [-54, 10, 14], r: 10, n: 6 },
    shots: [
      { w: 0.62, fov: 42, k: [[[-118, 76, 118], [0, 4, -12]], [[-42, 46, 78], [-6, 3, -10]], [[36, 34, 52], [-12, 2, -24]]] },
      { w: 0.38, fov: 38, k: [[[-56, 2.1, 69], [-42, 1.2, 62]], [[-38, 1.9, 68], [-22, 1.2, 61]]] },
    ],
    music: 0.55, wind: 0.45, murmur: 0.28,
  },
  // SCENE 2 — THE CITY PREPARES (sweeper, washing sidewalk, shopkeepers, flags, children watching)
  {
    id: 's02',
    sets: ['city'], lightFrom: 'day', lightTo: 'day',
    shots: [
      { w: 0.32, fov: 38, k: [[[-16.8, 2.15, 30.2], [-20.8, 1.05, 24.2]], [[-23.6, 1.95, 28.6], [-20.4, 1.1, 23.8]]] },
      { w: 0.30, fov: 36, k: [[[9.8, 1.95, 37.6], [11.7, 0.85, 31.2]], [[13.2, 2.2, 36.8], [11.5, 0.75, 31.0]]] },
      { w: 0.38, fov: 36, k: [[[-38.4, 1.78, -46.8], [-35.4, 1.3, -51.6]], [[-32.2, 1.82, -46.8], [-35.2, 1.3, -51.6]]] },
    ],
    music: 0.6, wind: 0.5, murmur: 0.42,
  },
  // SCENE 3 — FLAGS AND JOYFUL MUSIC (flags above streets, children preparing flags, wide joyful view)
  {
    id: 's03',
    sets: ['city'], lightFrom: 'day', lightTo: 'day',
    shots: [
      { w: 0.35, fov: 38, k: [[[-64, 8.2, 56], [-40, 6.2, 34]], [[-42, 8.0, 20], [-20, 6.5, -18]]] },
      { w: 0.30, fov: 38, k: [[[-15.6, 1.78, 22.8], [-19.2, 1.25, 18.0]], [[-22.4, 1.82, 22.4], [-19.0, 1.25, 18.0]]] },
      { w: 0.35, fov: 48, k: [[[66, 26, 62], [-4, 4, -22]], [[12, 34, 88], [0, 4, -28]]] },
    ],
    music: 0.75, joyfulMusic: true, wind: 0.72, murmur: 0.38,
  },
  // SCENE 4 — THE STUDENT'S EXCITEMENT (classroom gestures + checking clock + courtyard anticipation)
  {
    id: 's04',
    sets: ['classroom', 'city'], lightFrom: 'day', lightTo: 'day',
    shots: [
      { w: 0.45, fov: 46, k: [[[303.6, 2.0, -4.6], [299.4, 1.0, 0.4]], [[296.8, 1.8, -3.6], [299.2, 1.1, 0.4]]] },
      { w: 0.22, fov: 32, k: [[[299.5, 2.2, -1.8], [294.2, 2.85, -5.8]], [[298.8, 2.35, -2.8], [294.2, 2.85, -5.8]]] },
      { w: 0.33, fov: 40, k: [[[-74, 2.3, 24], [-83, 1.1, 10]], [[-88, 2.1, 22], [-73, 1.4, 28]]] },
    ],
    music: 0.55, wind: 0.4, murmur: 0.28,
  },
  // SCENE 5 — THE NIGHT BEFORE (student in bed under moonlight, clock advancing, falling asleep)
  {
    id: 's05',
    sets: ['bedroom', 'nightsky'], lightFrom: 'night', lightTo: 'predawn',
    shots: [
      { w: 0.40, fov: 48, k: [[[502.2, 1.75, 1.2], [504.4, 0.9, -1.7]], [[501.4, 1.9, -0.5], [500.4, 1.9, -5.0]]] },
      { w: 0.28, fov: 32, k: [[[501.2, 2.25, -1.5], [503.7, 2.55, -4.85]], [[502.0, 2.4, -2.4], [503.7, 2.55, -4.85]]] },
      { w: 0.32, fov: 50, k: [[[500.2, 2.05, -0.6], [500.0, 2.1, -24]], [[500.0, 2.25, -3.5], [500.0, 3.6, -42]]] },
    ],
    music: 0.45, wind: 0.18, murmur: 0.0,
  },
  // SCENE 6 — MORNING AND THE SPARROWS (sunrise, waking early, sparrows hopping/chirping, stepping to courtyard)
  {
    id: 's06',
    sets: ['bedroom', 'nightsky'], lightFrom: 'predawn', lightTo: 'dawn',
    birds: { c: [500, 3.1, -10.2], r: 2.0, n: 4 },
    shots: [
      { w: 0.26, fov: 46, k: [[[498.5, 1.75, -0.8], [500.6, 1.45, -4.3]], [[499.3, 1.65, -2.2], [500.7, 1.4, -4.4]]] },
      { w: 0.44, fov: 28, k: [[[500.75, 3.25, -8.3], [499.9, 3.08, -10.15]], [[499.2, 3.22, -8.35], [499.8, 3.08, -10.15]]] },
      { w: 0.30, fov: 46, k: [[[496.6, 1.55, -13.2], [499.6, 1.4, -10.4]], [[498.2, 1.75, -15.4], [500.2, 2.6, -10.4]]] },
    ],
    music: 0.5, wind: 0.78, murmur: 0.0,
  },
  // SCENE 7 — LEAVING FOR SCHOOL (mother waving goodbye -> protagonist & children walking to school)
  {
    id: 's07',
    sets: ['city'], lightFrom: 'dawn', lightTo: 'morning',
    birds: { c: [-54, 8.5, 42], r: 10, n: 8 },
    shots: [
      { w: 0.55, fov: 40, k: [[[-29.2, 1.72, 62.2], [-22.2, 1.3, 60.2]], [[-58.0, 1.88, 62.4], [-68.0, 1.25, 60.0]]] },
      { w: 0.45, fov: 44, k: [[[-68, 3.2, 62], [-80, 1.8, 34]], [[-74, 3.6, 46], [-82, 2.2, 14]]] },
    ],
    music: 0.58, wind: 0.55, murmur: 0.22,
  },
  // SCENE 8 — ORGANIZED SCHOOL GROUPS (courtyard neat lines, uniforms, small flags, teacher guiding, close-ups)
  {
    id: 's08',
    sets: ['city'], lightFrom: 'morning', lightTo: 'day',
    shots: [
      { w: 0.42, fov: 44, k: [[[-67, 6.2, 34], [-82, 1.6, 10]], [[-92, 4.4, 28], [-80, 1.6, 10]]] },
      { w: 0.34, fov: 40, k: [[[-88.8, 1.82, 21.5], [-84.2, 1.25, 12.2]], [[-74.8, 1.82, 21.5], [-79.2, 1.25, 12.2]]] },
      { w: 0.24, fov: 40, k: [[[-70, 2.6, 25], [-82, 1.4, 12]], [[-74, 2.8, 21], [-82, 1.4, 10]]] },
    ],
    music: 0.56, wind: 0.42, murmur: 0.36,
  },
  // SCENE 9 — THE JOURNEY TO THE CEREMONY (walking from school gate into decorated crowded streets)
  {
    id: 's09',
    sets: ['city'], lightFrom: 'day', lightTo: 'day',
    shots: [
      { w: 0.38, fov: 42, k: [[[-62, 3.1, 35], [-74, 1.1, 20]], [[-62, 2.5, 42], [-70, 1.1, 30]]] },
      { w: 0.32, fov: 38, k: [[[-56, 2.4, 46], [-64, 1.1, 34]], [[-42, 2.5, 43], [-50, 1.1, 34]]] },
      { w: 0.30, fov: 50, k: [[[-28, 15, 62], [-44, 0.8, 28]], [[-6, 28, 58], [-12, 0.8, 12]]] },
    ],
    music: 0.58, wind: 0.4, murmur: 0.68,
  },
  // SCENE 10 — THE GREAT CROWD (spectacular wide aerial above sea of people -> descending toward students)
  {
    id: 's10',
    sets: ['city'], lightFrom: 'day', lightTo: 'day',
    shots: [
      { w: 0.52, fov: 50, k: [[[-92, 66, 86], [0, 0, 4]], [[36, 52, 82], [0, 0, 2]]] },
      { w: 0.48, fov: 42, k: [[[16, 24, 52], [-6, 1.2, 4]], [[-4, 3.2, 16], [-6, 1.3, 1.5]]] },
    ],
    music: 0.62, wind: 0.42, murmur: 1.0,
  },
  // SCENE 11 — THE MOMENT OF ARRIVAL (hush -> sunflower visual simile -> crowd turns -> distant backlit silhouette, NO FACE!)
  {
    id: 's11',
    sets: ['city', 'sunfield'], lightFrom: 'day', lightTo: 'arrival',
    shots: [
      { w: 0.26, fov: 36, k: [[[-10.5, 1.9, -6.2], [-7.5, 1.35, 1.2]], [[4.5, 1.85, -6.2], [1.8, 1.35, 1.2]]] },
      { w: 0.24, fov: 42, k: [[[2.6, 2.7, 886], [0, 1.4, 902]], [[-2.4, 2.4, 890], [0, 1.5, 905]]] },
      { w: 0.28, fov: 44, k: [[[4.5, 4.4, -22], [0, 1.2, 4]], [[-3.5, 6.2, -25], [0, 1.0, 10]]] },
      // Distant rear-angle / side silhouette from behind stage columns — never a frontal face
      { w: 0.22, fov: 44, k: [[[6.5, 3.1, -37.2], [0, 1.6, 2.0]], [[3.8, 2.9, -36.5], [-1.0, 1.4, 6.0]]] },
    ],
    music: 0.34, wind: 0.28, murmur: 0.22, applause: true,
  },
  // SCENE 12 — THE SPEECH (STRICT ANONYMITY: rear over-shoulder view, podium+mic+hand close-up, audience reactions)
  {
    id: 's12',
    sets: ['city'], lightFrom: 'arrival', lightTo: 'day',
    shots: [
      // Rear over-shoulder view behind the guest looking out across the podium and vast crowd
      { w: 0.30, fov: 44, k: [[[1.55, 2.38, -33.2], [-0.4, 1.45, 6.0]], [[1.15, 2.3, -33.0], [0.2, 1.35, 10.0]]] },
      // Close-up of the wooden podium, microphone, floral edge & calm hand (angled down, zero head/face!)
      { w: 0.22, fov: 26, k: [[[0.92, 2.26, -29.12], [-0.02, 1.94, -30.15]], [[0.76, 2.22, -29.08], [-0.04, 1.92, -30.15]]] },
      // Audience reaction close-up: protagonist, classmates, families, elderly listening attentively
      { w: 0.28, fov: 36, k: [[[-7.8, 1.85, -4.6], [-5.2, 1.32, 1.2]], [[2.4, 1.85, -4.6], [0.4, 1.32, 1.2]]] },
      // Wide distant side view of the stage & attentive crowd
      { w: 0.20, fov: 48, k: [[[-32, 7.5, -10], [0, 2.0, -30]], [[-24, 9.0, -2], [0, 1.6, -24]]] },
    ],
    music: 0.42, wind: 0.25, murmur: 0.06,
  },
  // SCENE 13 — THE MEANING OF THINKING (student reading at desk, turning pages, shifting sunlight, growing tree & clear path)
  {
    id: 's13',
    sets: ['bedroom', 'nightsky'], lightFrom: 'morning', lightTo: 'day',
    birds: { c: [500, 3.3, -10.2], r: 2.0, n: 2 },
    shots: [
      { w: 0.36, fov: 40, k: [[[500.8, 1.65, -1.6], [498.9, 1.0, -3.4]], [[499.9, 1.4, -2.1], [499.0, 0.9, -3.45]]] },
      // Growing sunlit tree & clearing tree-lined path outside the window
      { w: 0.36, fov: 42, k: [[[498.8, 2.1, -6.2], [500.2, 2.2, -16.0]], [[499.6, 2.4, -7.8], [500.0, 2.6, -18.0]]] },
      // Student looking thoughtfully from illuminated pages toward the warm light
      { w: 0.28, fov: 38, k: [[[500.5, 1.48, -2.0], [498.9, 1.05, -3.4]], [[501.4, 1.62, -1.2], [499.4, 1.4, -4.6]]] },
    ],
    music: 0.48, wind: 0.35, murmur: 0.0,
  },
  // SCENE 14 — FINAL REFLECTION (sunset after ceremony, students walking back together, streets decorated, golden crane out)
  {
    id: 's14',
    sets: ['city'], lightFrom: 'day', lightTo: 'sunset',
    birds: { c: [-50, 9, 44], r: 12, n: 8 },
    shots: [
      { w: 0.46, fov: 42, k: [[[-32, 2.3, 44], [-52, 1.2, 34]], [[-58, 2.4, 46], [-72, 1.2, 32]]] },
      { w: 0.24, fov: 38, k: [[[-46, 1.65, 39], [-30, 2.5, -12]], [[-45, 1.75, 38], [-12, 4.0, -34]]] },
      { w: 0.30, fov: 52, k: [[[-36, 14, 58], [0, 3, -24]], [[-150, 92, 180], [0, 4, -30]]] },
    ],
    music: 0.54, wind: 0.42, murmur: 0.16,
  },
  // FINAL SCENE — A THOUGHT TO REMEMBER (student at desk opening book, dolly toward sunlit pages, final Persian sentence)
  {
    id: 's15',
    sets: ['bedroom', 'nightsky'], lightFrom: 'sunset', lightTo: 'finalWarm',
    birds: { c: [500, 3.1, -10.2], r: 1.0, n: 1 },
    shots: [
      { w: 0.55, fov: 42, k: [[[501.2, 1.7, -1.2], [499.1, 0.92, -3.45]], [[500.05, 1.28, -2.55], [499.35, 0.78, -3.45]]] },
      { w: 0.45, fov: 40, k: [[[500.05, 1.28, -2.55], [499.35, 0.78, -3.45]], [[500.3, 1.85, -1.2], [500.0, 2.2, -10.0]]] },
    ],
    music: 0.42, wind: 0.2, murmur: 0.0, showEndCard: true,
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
  low: { id: 'low', label: 'کم', pixelRatio: 0.85, shadowMap: 1024, farCrowd: 260, birdCount: 6, treeCount: 120 },
  medium: { id: 'medium', label: 'متوسط', pixelRatio: Math.min(window.devicePixelRatio || 1, 1.25), shadowMap: 2048, farCrowd: 520, birdCount: 10, treeCount: 170 },
  high: { id: 'high', label: 'بالا', pixelRatio: Math.min(window.devicePixelRatio || 1, 1.75), shadowMap: 4096, farCrowd: 800, birdCount: 12, treeCount: 230 },
};
