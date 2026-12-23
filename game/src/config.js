// Lantern Bay Grand Prix — shared constants, racers and item definitions.
// Everything visual is drawn procedurally; there are no external assets.

export const VIEW = {
  width: 1280,
  height: 720,
};

export const ROAD = {
  segmentLength: 200, // world units per track segment
  roadWidth: 2100, // half-width of the drivable road, world units
  rumbleLength: 3, // segments per red/white kerb alternation
  drawDistance: 175, // segments rendered ahead of the camera
  cameraHeight: 1050,
  cameraDepth: 0.84, // 1 / tan(fov/2) for a ~100 degree field of view
  fogDensity: 4.6,
  centrifugal: 0.31, // how hard a curve pushes the kart outwards
};

export const RACE = {
  laps: 3,
  racers: 8,
  maxSpeed: 6600, // world units per second at full throttle
  accel: 3400,
  brake: 7600,
  naturalDecel: 1500,
  offRoadLimit: 0.36, // fraction of max speed allowed off the tarmac
  offRoadDecel: 5200,
  shortcutMultiplier: 1.38, // the narrow shore cut is genuinely shorter
  playerZ: ROAD.cameraHeight * ROAD.cameraDepth, // camera sits this far behind the kart
};

// Sunset-over-the-bay palette. Kerbs and tarmac alternate per rumble group so
// speed is readable even in a still screenshot.
export const PALETTE = {
  skyTop: '#2b2a63',
  skyMid: '#7a3b78',
  skyLow: '#e2603f',
  skyHorizon: '#ffb347',
  sun: '#ffd76a',
  seaDeep: '#175d7a',
  seaLight: '#2b8aa5',
  sand: '#e8b06a',
  sandDark: '#d99a52',
  grass: '#2e7d5b',
  grassDark: '#276b4e',
  road: '#4a4a58',
  roadDark: '#434350',
  kerbRed: '#d8402e',
  kerbWhite: '#f4ead8',
  lane: '#f7e8b0',
  fog: '#e8835a',
  ink: '#1d1a2e',
  paper: '#fff6e3',
};

// The eight entrants. Names, colours and personalities are original to this
// game. `skill` scales top speed, `cornering` how little a rival lifts for a
// bend, `lane` is their favourite line across the road (-1 left .. 1 right).
export const RACER_DEFS = [
  { name: 'YOU', color: '#e23b2e', accent: '#ffd76a', helmet: '#fff6e3', skill: 1.0, cornering: 1.0, lane: 0.0, isPlayer: true },
  { name: 'PICO', color: '#f28c28', accent: '#2b2a63', helmet: '#f28c28', skill: 0.965, cornering: 0.94, lane: -0.35 },
  { name: 'SANA', color: '#1fa8a0', accent: '#fff6e3', helmet: '#1fa8a0', skill: 0.955, cornering: 0.97, lane: 0.3 },
  { name: 'BRUNO', color: '#5b4bc4', accent: '#ffd76a', helmet: '#3a2f8a', skill: 0.95, cornering: 0.9, lane: 0.55 },
  { name: 'NOA', color: '#e85d9e', accent: '#2b2a63', helmet: '#fff6e3', skill: 0.945, cornering: 0.96, lane: -0.55 },
  { name: 'FELIX', color: '#3f9e4d', accent: '#ffd76a', helmet: '#2c6e36', skill: 0.94, cornering: 0.92, lane: 0.12 },
  { name: 'IVY', color: '#2e7fd8', accent: '#fff6e3', helmet: '#2e7fd8', skill: 0.935, cornering: 0.95, lane: -0.15 },
  { name: 'TARO', color: '#8a5a2b', accent: '#f28c28', helmet: '#5e3c1a', skill: 0.925, cornering: 0.91, lane: 0.45 },
];

// Pick-up items. Weights shift with race position: leaders mostly get
// defensive tools, the back of the pack gets the comeback tools, so a race
// can always turn around in the last lap.
export const ITEM_DEFS = {
  chili: {
    id: 'chili',
    name: 'Ember Chili',
    blurb: 'Fiery speed burst',
    color: '#e23b2e',
    weights: { front: 34, mid: 30, back: 18 },
  },
  bubble: {
    id: 'bubble',
    name: 'Bubble Shield',
    blurb: 'Blocks one hit',
    color: '#5ec8e8',
    weights: { front: 34, mid: 24, back: 12 },
  },
  peel: {
    id: 'peel',
    name: 'Slip Peel',
    blurb: 'Drop it behind you',
    color: '#f2c531',
    weights: { front: 26, mid: 20, back: 10 },
  },
  plane: {
    id: 'plane',
    name: 'Paper Plane',
    blurb: 'Homes in ahead',
    color: '#fff6e3',
    weights: { front: 4, mid: 18, back: 34 },
  },
  star: {
    id: 'star',
    name: 'Comet Star',
    blurb: 'Untouchable + quick',
    color: '#ffd76a',
    weights: { front: 2, mid: 8, back: 26 },
  },
};

export const ITEM_IDS = Object.keys(ITEM_DEFS);

// Drift charge tiers: hold a drift this long, release, get the boost.
export const DRIFT_TIERS = [
  { seconds: 0.65, boost: 0.55, color: '#5ec8e8', label: 'SPARK' },
  { seconds: 1.35, boost: 1.0, color: '#f28c28', label: 'FLAME' },
  { seconds: 2.2, boost: 1.6, color: '#c86ae8', label: 'COMET' },
];

export const CONTROLS_TEXT = [
  ['Drive', 'W A S D / Arrow keys'],
  ['Drift (hold, then release)', 'Space / Shift'],
  ['Use item', 'E / Enter / Click'],
  ['Respawn on road', 'R'],
  ['Pause', 'P / Esc'],
  ['Mute', 'M'],
];

// Deterministic RNG so screenshot staging and AI flavour are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeIn = (a, b, t) => a + (b - a) * t * t;
export const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
export const overlap = (x1, w1, x2, w2, percent = 1) => {
  const half = (percent / 2) || 0.5;
  const min1 = x1 - w1 * half;
  const max1 = x1 + w1 * half;
  const min2 = x2 - w2 * half;
  const max2 = x2 + w2 * half;
  return !(max1 < min2 || min1 > max2);
};

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  const suffix = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (suffix[(v - 20) % 10] || suffix[v] || suffix[0]);
}
