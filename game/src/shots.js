// TIDELINE GP — deterministic screenshot staging. Each ?shot=<name>&seed=7 URL
// builds one exact frame: seeded RNG, cars placed at scripted race moments,
// particles pre-laid, animations frozen. No wall-clock or unseeded randomness.

import { RACE_LAPS, mulberry32 } from './config.js';
import { pointAt, tightestCornerS } from './track.js';

function playerOf(state) { return state.cars.find((c) => c.isPlayer); }
function rivalOf(state, name) { return state.cars.find((c) => c.name === name); }

function frameOn(state, car, lookAheadPx, zoom) {
  const p = pointAt(state.circuit, ((car.unwrappedS + lookAheadPx) % state.circuit.length + state.circuit.length) % state.circuit.length, 0);
  state.camera.x = car.x * 0.45 + p.x * 0.55;
  state.camera.y = car.y * 0.45 + p.y * 0.55;
  state.camera.zoom = zoom;
  state.camera.shake = 0;
}

function layDriftTrail(state, car, backPx, smokeCount) {
  const rng = state.rng;
  const circuit = state.circuit;
  for (let d = 14; d < backPx; d += 16) {
    const p = pointAt(circuit, ((car.unwrappedS - d) % circuit.length + circuit.length) % circuit.length, car.lateral + d * 0.06);
    state.tireMarks.push({
      x1: p.x - Math.cos(p.angle) * 9, y1: p.y - Math.sin(p.angle) * 9,
      x2: p.x + Math.cos(p.angle) * 9, y2: p.y + Math.sin(p.angle) * 9,
    });
  }
  for (let i = 0; i < smokeCount; i++) {
    const d = 12 + rng() * backPx;
    const p = pointAt(circuit, ((car.unwrappedS - d) % circuit.length + circuit.length) % circuit.length, car.lateral + d * 0.06 + (rng() - 0.5) * 14);
    state.particles.push({
      kind: 'smoke', x: p.x, y: p.y, vx: (rng() - 0.5) * 20, vy: -8 - rng() * 14,
      life: 0.5 + rng() * 0.7, maxLife: 1.2, size: 10 + rng() * 12,
    });
  }
}

function layBrakeMarks(state, car, backPx) {
  const circuit = state.circuit;
  for (let d = 10; d < backPx; d += 15) {
    const p = pointAt(circuit, ((car.unwrappedS - d) % circuit.length + circuit.length) % circuit.length, car.lateral);
    for (const side of [-9, 9]) {
      const q = pointAt(circuit, ((car.unwrappedS - d) % circuit.length + circuit.length) % circuit.length, car.lateral + side);
      state.tireMarks.push({
        x1: q.x - Math.cos(q.angle) * 8, y1: q.y - Math.sin(q.angle) * 8,
        x2: q.x + Math.cos(q.angle) * 8, y2: q.y + Math.sin(q.angle) * 8,
      });
    }
    void p;
  }
}

// COVER: Harbor Loop, lap 2, player drifting beside rivals toward the FINISH gantry.
function stageDriftBattle(seed, helpers) {
  const state = helpers.createRaceState(0, 2, seed); // Harbor, Manta
  const circuit = state.circuit;
  const len = circuit.length;
  const player = playerOf(state);
  const sPlayer = len + (len - 310); // lap 2, 310px before the gantry
  helpers.placeCarOnTrack(player, circuit, sPlayer, 26, 517, 0.52, -185);
  player.drifting = true;
  player.boostTime = 1.35;
  player.boostMeter = 0.82;
  player.bestLapTime = 32.8;
  player.lastLapTime = 33.1;
  helpers.placeCarOnTrack(rivalOf(state, 'KESTREL'), circuit, sPlayer + 62, -36, 505, 0.18, -60);
  helpers.placeCarOnTrack(rivalOf(state, 'ORCA'), circuit, sPlayer - 42, 54, 498, 0.3, -90);
  rivalOf(state, 'ORCA').drifting = true;
  helpers.placeCarOnTrack(rivalOf(state, 'VIPER'), circuit, sPlayer - 165, -22, 480, 0.1, -30);
  helpers.placeCarOnTrack(rivalOf(state, 'BADGER'), circuit, sPlayer - 260, 30, 455, 0, 0);
  helpers.placeCarOnTrack(rivalOf(state, 'PIKE'), circuit, sPlayer - 430, -40, 440, 0, 0);
  state.phase = 'racing';
  state.time = 64.2;
  state.message = 'DRIFT BOOST!';
  state.messageColor = '#ff9f1c';
  state.messageTime = 1.4;
  layDriftTrail(state, player, 150, 30);
  layDriftTrail(state, rivalOf(state, 'ORCA'), 90, 12);
  helpers.computeStandings(state);
  frameOn(state, player, 190, 0.99);
  return state;
}

// Start grid under the gantry, countdown at "1".
function stageStartGrid(seed, helpers) {
  const state = helpers.createRaceState(0, 1, seed); // Harbor, Barracuda
  state.phase = 'countdown';
  state.countdownStep = 1;
  state.countdownTimer = 0.4;
  state.time = 0;
  helpers.computeStandings(state);
  const gantry = pointAt(state.circuit, -30, 0);
  state.camera.x = gantry.x;
  state.camera.y = gantry.y;
  state.camera.zoom = 0.92;
  state.camera.shake = 0;
  return state;
}

// Canyon hairpin: player braking late, rivals stacked close behind.
function stageCanyonHairpin(seed, helpers) {
  const state = helpers.createRaceState(1, 0, seed); // Canyon, Minnow
  const circuit = state.circuit;
  const cornerS = tightestCornerS(circuit);
  const player = playerOf(state);
  const sPlayer = cornerS - 105;
  helpers.placeCarOnTrack(player, circuit, sPlayer, -14, 238, 0.06, -18);
  player.braking = true;
  player.boostMeter = 0.34;
  helpers.placeCarOnTrack(rivalOf(state, 'KESTREL'), circuit, sPlayer + 64, 22, 262, 0.1, -25);
  helpers.placeCarOnTrack(rivalOf(state, 'VIPER'), circuit, sPlayer - 58, 30, 252, 0.05, -10);
  rivalOf(state, 'VIPER').braking = true;
  helpers.placeCarOnTrack(rivalOf(state, 'ORCA'), circuit, sPlayer - 118, -34, 246, 0, 0);
  helpers.placeCarOnTrack(rivalOf(state, 'BADGER'), circuit, sPlayer - 190, 8, 232, 0, 0);
  helpers.placeCarOnTrack(rivalOf(state, 'PIKE'), circuit, sPlayer - 270, -20, 224, 0, 0);
  state.phase = 'racing';
  state.time = 18.4;
  layBrakeMarks(state, player, 120);
  layBrakeMarks(state, rivalOf(state, 'VIPER'), 80);
  const rng = state.rng;
  for (let i = 0; i < 8; i++) {
    state.particles.push({
      kind: 'dust', x: player.x - Math.cos(player.angle) * 20 + (rng() - 0.5) * 20,
      y: player.y - Math.sin(player.angle) * 20 + (rng() - 0.5) * 20,
      vx: (rng() - 0.5) * 30, vy: (rng() - 0.5) * 30,
      life: 0.4 + rng() * 0.4, maxLife: 0.8, size: 7 + rng() * 6,
    });
  }
  helpers.computeStandings(state);
  frameOn(state, player, 130, 1.0);
  return state;
}

// Finish: player crosses under the gantry, confetti up, classification on screen.
function stageFinishResults(seed, helpers) {
  const state = helpers.createRaceState(0, 1, seed); // Harbor, Barracuda
  const circuit = state.circuit;
  const len = circuit.length;
  const player = playerOf(state);
  const finishS = RACE_LAPS * len;
  helpers.placeCarOnTrack(player, circuit, finishS + 46, -6, 470, 0, 0);
  player.finished = true;
  player.finishTime = 98.6;
  player.bestLapTime = 31.9;
  player.lap = RACE_LAPS;
  const gaps = { KESTREL: 0.9, ORCA: 2.4, VIPER: 5.1, BADGER: 8.7, PIKE: 12.3 };
  const bests = { KESTREL: 32.4, ORCA: 33.0, VIPER: 33.8, BADGER: 34.6, PIKE: 35.5 };
  for (const [name, gap] of Object.entries(gaps)) {
    const car = rivalOf(state, name);
    const back = gap * 330;
    helpers.placeCarOnTrack(car, circuit, finishS - back + 46, (name.length % 3 - 1) * 30, 450, 0, 0);
    car.finished = true;
    car.finishTime = 98.6 + gap;
    car.bestLapTime = bests[name];
    car.lap = RACE_LAPS;
  }
  state.phase = 'finished';
  state.time = 98.6;
  helpers.computeStandings(state);
  state.results = state.standings.map((car, i) => ({
    position: i + 1, name: car.name, color: car.color, isPlayer: car.isPlayer,
    time: car.finishTime, bestLap: car.bestLapTime, projected: false,
  }));
  const gantry = pointAt(circuit, 10, 0);
  helpers.burstConfetti(state, gantry.x, gantry.y - 30, 170);
  // Freeze confetti mid-air at varied heights, biased above the gantry.
  const rng = state.rng;
  for (const p of state.particles) {
    p.x += p.vx * rng() * 0.9;
    p.y += p.vy * rng() * 0.6 - rng() * 90;
    p.life = 1.2 + rng() * 1.4;
  }
  // Frame the gantry + winning car in the strip above the results panel:
  // camera sits below-right of the gantry so the road band lands near the top.
  state.camera.x = gantry.x - 40;
  state.camera.y = gantry.y + 235;
  state.camera.zoom = 0.92;
  state.camera.shake = 0;
  return state;
}

export function stageShot(name, seed, helpers) {
  const staged = {
    'drift-battle': stageDriftBattle,
    'start-grid': stageStartGrid,
    'canyon-hairpin': stageCanyonHairpin,
    'finish-results': stageFinishResults,
  }[name];
  if (!staged) return helpers.createRaceState(0, 1, seed);
  const state = staged(seed, helpers);
  state.rng = mulberry32(seed); // re-seed so render-time flicker is frozen too
  return state;
}
