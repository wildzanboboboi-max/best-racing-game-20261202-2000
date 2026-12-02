// TIDELINE GP — circuit geometry: closed Catmull-Rom spline resampled to uniform
// arc-length samples, curvature, nearest-sample lookup, decorations, minimap path.

import { mulberry32 } from './config.js';

const SAMPLE_SPACING = 9; // px between samples

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build a circuit: { samples, length, halfWidth, theme, decor, bounds, minimap }
export function buildCircuit(trackDef, seed = 7) {
  const pts = trackDef.points;
  const n = pts.length;
  const dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < 40; j++) dense.push(catmullRom(p0, p1, p2, p3, j / 40));
  }
  // Resample to uniform spacing.
  const samples = [];
  let acc = 0, prev = dense[dense.length - 1];
  for (const p of dense) {
    acc += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
    if (acc >= SAMPLE_SPACING) { samples.push({ x: p[0], y: p[1] }); acc = 0; }
  }
  const m = samples.length;
  for (let i = 0; i < m; i++) {
    const a = samples[(i - 1 + m) % m], b = samples[(i + 1) % m];
    samples[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < m; i++) {
    const a = samples[(i - 2 + m) % m], b = samples[(i + 2) % m];
    let d = b.angle - a.angle;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    samples[i].curv = d / (4 * SAMPLE_SPACING); // rad per px
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x); minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x); maxY = Math.max(maxY, s.y);
  }
  const circuit = {
    def: trackDef, samples, count: m, spacing: SAMPLE_SPACING,
    length: m * SAMPLE_SPACING, halfWidth: trackDef.halfWidth,
    wallLat: trackDef.halfWidth + 30,
    bounds: { minX, minY, maxX, maxY },
    decor: [],
  };
  circuit.decor = scatterDecorations(circuit, seed);
  return circuit;
}

// Sample at fractional index (wraps).
export function sampleAt(circuit, indexFloat) {
  const m = circuit.count;
  const i = ((Math.floor(indexFloat) % m) + m) % m;
  const j = (i + 1) % m;
  const f = indexFloat - Math.floor(indexFloat);
  const a = circuit.samples[i], b = circuit.samples[j];
  let da = b.angle - a.angle;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  return {
    x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
    angle: a.angle + da * f, curv: a.curv + (b.curv - a.curv) * f, index: i + f,
  };
}

// Position at arc distance s (px from start line) with lateral offset (px, + = right of travel).
export function pointAt(circuit, s, lateral = 0) {
  const sm = sampleAt(circuit, s / circuit.spacing);
  const rx = -Math.sin(sm.angle), ry = Math.cos(sm.angle);
  return { x: sm.x + rx * lateral, y: sm.y + ry * lateral, angle: sm.angle, curv: sm.curv };
}

// Nearest sample near a hint index: returns { s, lateral, dist, index }.
export function locateOnCircuit(circuit, x, y, hintIndex = 0) {
  const m = circuit.count;
  let best = -1, bestD = Infinity;
  const window = 60;
  for (let k = -window; k <= window; k++) {
    const i = (((hintIndex + k) % m) + m) % m;
    const s = circuit.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  const s = circuit.samples[best];
  const rx = -Math.sin(s.angle), ry = Math.cos(s.angle);
  const lateral = (x - s.x) * rx + (y - s.y) * ry;
  return { s: best * circuit.spacing, lateral, dist: Math.sqrt(bestD), index: best, angle: s.angle, curv: s.curv };
}

// Worst curvature magnitude within [s, s+lookahead] — AI braking and corner warnings.
export function maxCurvatureAhead(circuit, s, lookaheadPx) {
  const steps = Math.ceil(lookaheadPx / circuit.spacing);
  let worst = 0, worstAt = 0;
  for (let k = 0; k <= steps; k++) {
    const sm = sampleAt(circuit, s / circuit.spacing + k);
    const c = Math.abs(sm.curv);
    if (c > worst) { worst = c; worstAt = k * circuit.spacing; }
  }
  return { curv: worst, at: worstAt };
}

// Index of the tightest corner (for screenshot staging).
export function tightestCornerS(circuit) {
  let best = 0, bestC = -1;
  circuit.samples.forEach((s, i) => {
    if (Math.abs(s.curv) > bestC) { bestC = Math.abs(s.curv); best = i; }
  });
  return best * circuit.spacing;
}

// Seeded trackside decoration: palms/rocks/buoys/cacti placed clear of the road.
function scatterDecorations(circuit, seed) {
  const rng = mulberry32(seed * 31 + circuit.count);
  const decor = [];
  const b = circuit.bounds;
  const kinds = circuit.def.theme === 'harbor'
    ? ['palm', 'palm', 'rock', 'buoy', 'crate', 'lamp']
    : ['cactus', 'cactus', 'rock', 'rock', 'shrub', 'sign'];
  for (let tries = 0; tries < 900 && decor.length < 240; tries++) {
    const x = b.minX - 260 + rng() * (b.maxX - b.minX + 520);
    const y = b.minY - 260 + rng() * (b.maxY - b.minY + 520);
    let clear = true;
    for (let i = 0; i < circuit.count; i += 6) {
      const s = circuit.samples[i];
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < (circuit.halfWidth + 55) ** 2) { clear = false; break; }
    }
    if (!clear) continue;
    decor.push({ x, y, kind: kinds[Math.floor(rng() * kinds.length)], scale: 0.7 + rng() * 0.7, rot: rng() * Math.PI * 2 });
  }
  return decor;
}

// Minimap transform: fit circuit bounds into a box, keep aspect.
export function minimapTransform(circuit, boxW, boxH) {
  const b = circuit.bounds;
  const w = b.maxX - b.minX, h = b.maxY - b.minY;
  const scale = Math.min(boxW / w, boxH / h);
  return {
    scale,
    ox: (boxW - w * scale) / 2 - b.minX * scale,
    oy: (boxH - h * scale) / 2 - b.minY * scale,
  };
}
