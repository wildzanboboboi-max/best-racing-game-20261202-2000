// TIDELINE GP — static data: cars, tracks, palette, tuning constants, seeded RNG.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const RACE_LAPS = 3;
export const FIELD_SIZE = 6;
export const KMH_PER_PX = 0.36; // px/s -> displayed km/h

// Three player cars. Silhouettes differ in render.js: Minnow is short and round,
// Barracuda long and narrow, Manta wide with a big rear wing.
export const CARS = [
  {
    id: 'minnow', name: 'MINNOW', tagline: 'Nimble harbour sprinter',
    topSpeed: 515, accel: 300, grip: 11.5, steerRate: 3.1, driftBoostRate: 0.55,
    color: '#ffd23f', trim: '#1d3557', length: 34, width: 19,
    stats: { speed: 0.62, accel: 0.85, grip: 0.95 },
  },
  {
    id: 'barracuda', name: 'BARRACUDA', tagline: 'Balanced all-rounder',
    topSpeed: 560, accel: 285, grip: 9.0, steerRate: 2.8, driftBoostRate: 0.65,
    color: '#ef476f', trim: '#f8f9fa', length: 42, width: 18,
    stats: { speed: 0.8, accel: 0.72, grip: 0.72 },
  },
  {
    id: 'manta', name: 'MANTA', tagline: 'Fastest, slides everywhere',
    topSpeed: 612, accel: 270, grip: 6.8, steerRate: 2.6, driftBoostRate: 0.8,
    color: '#06d6a0', trim: '#073b4c', length: 40, width: 24,
    stats: { speed: 1.0, accel: 0.6, grip: 0.45 },
  },
];

// AI rival identities: name + paint. Skill scales their cornering courage.
export const RIVALS = [
  { name: 'KESTREL', color: '#4cc9f0', trim: '#0b2239', skill: 0.97 },
  { name: 'ORCA', color: '#f1fa8c', trim: '#22223b', skill: 0.94 },
  { name: 'VIPER', color: '#b388ff', trim: '#1a1a2e', skill: 0.91 },
  { name: 'BADGER', color: '#ff9f1c', trim: '#3d2c00', skill: 0.88 },
  { name: 'PIKE', color: '#e0e1dd', trim: '#415a77', skill: 0.85 },
];

// Track control points (world px). Closed Catmull-Rom loops, clockwise.
// Harbor Loop: flowing circuit around a bay, water inside and outside the top straight.
// Canyon Switchbacks: tight hairpins folded back on themselves.
export const TRACKS = [
  {
    id: 'harbor', name: 'HARBOR LOOP', theme: 'harbor',
    blurb: 'Flowing dockside circuit. Carry speed, drift the last corner onto the gantry straight.',
    halfWidth: 78,
    points: [
      [900, 300], [1500, 220], [2050, 330], [2380, 620], [2300, 980],
      [1950, 1180], [2050, 1520], [1650, 1720], [1050, 1650], [700, 1850],
      [320, 1600], [300, 1150], [520, 850], [420, 520],
    ],
  },
  {
    id: 'canyon', name: 'CANYON SWITCHBACKS', theme: 'canyon',
    blurb: 'Hairpin after hairpin. Brake early, pivot, boost out — the Manta will try to kill you.',
    halfWidth: 70,
    points: [
      [600, 400], [1150, 320], [1500, 520], [1180, 760], [1500, 980],
      [1900, 900], [2150, 1150], [1800, 1400], [1250, 1350], [900, 1600],
      [450, 1500], [380, 1100], [700, 880], [420, 640],
    ],
  },
];

export const PALETTE = {
  harbor: {
    ground: '#7fb069', groundDark: '#6a9a58', water: '#2a9d8f', waterDark: '#21867a',
    sand: '#e9d8a6', road: '#4a4e57', roadEdge: '#f1fa8c', kerbA: '#e63946', kerbB: '#f1faee',
    wall: '#264653', decor: '#386641',
  },
  canyon: {
    ground: '#d9a05b', groundDark: '#c68b45', water: '#b5651d', waterDark: '#9c4a12',
    sand: '#e9c46a', road: '#55504a', roadEdge: '#f4f1de', kerbA: '#e76f51', kerbB: '#f4f1de',
    wall: '#7f4f24', decor: '#606c38',
  },
};

// Deterministic RNG for staged screenshots and decoration placement.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatRaceTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinalSuffix(n) {
  return ['th', 'st', 'nd', 'rd'][n] ?? 'th';
}
