// TIDELINE GP — boot, menus, race state creation, fixed-step race loop,
// camera, particles, standings, results. Screenshot staging lives in shots.js.

import { CARS, RIVALS, TRACKS, RACE_LAPS, VIEW_W, VIEW_H, mulberry32, formatRaceTime, ordinalSuffix } from './config.js';
import { buildCircuit, pointAt, locateOnCircuit } from './track.js';
import { createCar, stepCar, resolveCarContacts, updateLapProgress } from './physics.js';
import { aiInputFor } from './ai.js';
import { drawWorld, drawSpeedLines } from './render.js';
import { drawHud } from './hud.js';
import { RaceAudio } from './audio.js';
import { Input } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new RaceAudio();
const input = new Input();

let selectedTrack = 0;
let selectedCar = 1;
let state = null;
let lastTimestamp = 0;
let accumulator = 0;
const STEP = 1 / 60;

// ---------- race state ----------

export function createRaceState(trackIndex, carIndex, seed = 7) {
  const circuit = buildCircuit(TRACKS[trackIndex], seed);
  const playerSpec = CARS[carIndex];
  const cars = [];
  const player = createCar(playerSpec, { name: 'YOU', color: playerSpec.color, trim: playerSpec.trim }, true);
  cars.push(player);
  RIVALS.forEach((rival, i) => {
    cars.push(createCar(CARS[i % CARS.length], rival, false));
  });
  // Grid order: KESTREL, ORCA, YOU, VIPER, BADGER, PIKE.
  const gridOrder = [cars[1], cars[2], cars[0], cars[3], cars[4], cars[5]];
  gridOrder.forEach((car, slot) => {
    car.gridSlot = slot;
    const row = Math.floor(slot / 2), col = slot % 2;
    const back = 70 + row * 62;
    placeCarOnTrack(car, circuit, -back, (col === 0 ? -1 : 1) * circuit.halfWidth * 0.42, 0);
  });
  const raceState = {
    circuit, cars, trackIndex, carIndex,
    camera: { x: 0, y: 0, zoom: 1, shake: 0 },
    particles: [], tireMarks: [],
    time: 0, phase: 'countdown', countdownStep: 3, countdownTimer: 0.9,
    message: '', messageTime: 0, messageColor: '#ffd23f',
    standings: [...cars], playerPosition: 3,
    rng: mulberry32(seed), results: null,
  };
  computeStandings(raceState);
  focusCameraOnPlayer(raceState, true);
  return raceState;
}

// Place a car at unwrapped arc distance s (negative = grid, > length = later laps).
export function placeCarOnTrack(car, circuit, s, lateral, forwardSpeed, slipAngle = 0, slipSpeed = 0) {
  const wrapped = ((s % circuit.length) + circuit.length) % circuit.length;
  const p = pointAt(circuit, wrapped, lateral);
  car.x = p.x; car.y = p.y;
  car.angle = p.angle + slipAngle;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  car.vx = fx * forwardSpeed + -fy * slipSpeed;
  car.vy = fy * forwardSpeed + fx * slipSpeed;
  car.forwardSpeed = forwardSpeed;
  car.speed = Math.hypot(car.vx, car.vy);
  car.slip = slipSpeed;
  car.unwrappedS = s;
  car.totalProgress = s;
  car.lap = Math.max(1, Math.floor(s / circuit.length) + 1);
  const loc = locateOnCircuit(circuit, car.x, car.y, Math.floor(wrapped / circuit.spacing));
  car.s = loc.s; car.prevS = loc.s; car.lateral = loc.lateral; car.sampleIndex = loc.index;
}

export function computeStandings(raceState) {
  raceState.standings = [...raceState.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  const player = raceState.cars.find((c) => c.isPlayer);
  raceState.playerPosition = raceState.standings.indexOf(player) + 1;
}

function focusCameraOnPlayer(raceState, snap = false) {
  const player = raceState.cars.find((c) => c.isPlayer);
  const lookX = player.x + Math.cos(player.angle) * 90;
  const lookY = player.y + Math.sin(player.angle) * 90;
  const cam = raceState.camera;
  if (snap) { cam.x = lookX; cam.y = lookY; }
  else {
    cam.x += (lookX - cam.x) * 0.12;
    cam.y += (lookY - cam.y) * 0.12;
  }
  const targetZoom = 1.02 - Math.min(0.14, player.speed / 4200) - (player.boostTime > 0 ? 0.03 : 0);
  cam.zoom += (targetZoom - cam.zoom) * 0.06;
  cam.shake = player.shake;
}

// ---------- particles & marks ----------

function spawnParticlesForCar(raceState, car, events) {
  const rng = raceState.rng;
  const backX = car.x - Math.cos(car.angle) * car.spec.length * 0.4;
  const backY = car.y - Math.sin(car.angle) * car.spec.length * 0.4;
  if (car.drifting && car.speed > 140) {
    for (let i = 0; i < 2; i++) {
      raceState.particles.push({
        kind: 'smoke', x: backX + (rng() - 0.5) * 16, y: backY + (rng() - 0.5) * 16,
        vx: -car.vx * 0.12 + (rng() - 0.5) * 30, vy: -car.vy * 0.12 + (rng() - 0.5) * 30,
        life: 0.7 + rng() * 0.5, maxLife: 1.1, size: 9 + rng() * 8,
      });
    }
    raceState.tireMarks.push({
      x1: backX - Math.cos(car.angle) * 8, y1: backY - Math.sin(car.angle) * 8, x2: backX, y2: backY,
    });
  }
  if (car.braking && car.speed > 260) {
    raceState.tireMarks.push({
      x1: backX - Math.cos(car.angle) * 10, y1: backY - Math.sin(car.angle) * 10, x2: backX, y2: backY,
    });
  }
  if (car.offTrack && car.speed > 120) {
    raceState.particles.push({
      kind: 'dust', x: backX, y: backY,
      vx: -car.vx * 0.2 + (rng() - 0.5) * 40, vy: -car.vy * 0.2 + (rng() - 0.5) * 40,
      life: 0.5 + rng() * 0.4, maxLife: 0.9, size: 8 + rng() * 7,
    });
  }
  if (events.includes('scrape')) {
    for (let i = 0; i < 7; i++) {
      raceState.particles.push({
        kind: 'spark', x: car.x, y: car.y,
        vx: (rng() - 0.5) * 320 - car.vx * 0.3, vy: (rng() - 0.5) * 320 - car.vy * 0.3,
        life: 0.25 + rng() * 0.2, maxLife: 0.45, size: 2,
      });
    }
  }
  if (raceState.tireMarks.length > 1400) raceState.tireMarks.splice(0, 300);
}

function updateParticles(raceState, dt) {
  for (const p of raceState.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'confetti') { p.vy += 130 * dt; p.vx *= 0.99; }
  }
  raceState.particles = raceState.particles.filter((p) => p.life > 0);
}

export function burstConfetti(raceState, x, y, count = 90) {
  const colors = ['#ffd23f', '#ef476f', '#06d6a0', '#4cc9f0', '#f8f9fa', '#ff9f1c'];
  const rng = raceState.rng;
  for (let i = 0; i < count; i++) {
    raceState.particles.push({
      kind: 'confetti', x: x + (rng() - 0.5) * 220, y: y + (rng() - 0.5) * 60,
      vx: (rng() - 0.5) * 160, vy: -60 - rng() * 160,
      life: 1.6 + rng() * 1.6, maxLife: 3.2, size: 4, rot: rng() * Math.PI,
      color: colors[Math.floor(rng() * colors.length)],
    });
  }
}

// ---------- race flow ----------

function showMessage(raceState, text, color = '#ffd23f', seconds = 1.6) {
  raceState.message = text;
  raceState.messageColor = color;
  raceState.messageTime = seconds;
}

function stepRace(raceState, dt) {
  const player = raceState.cars.find((c) => c.isPlayer);
  if (raceState.phase === 'countdown') {
    raceState.countdownTimer -= dt;
    if (raceState.countdownTimer <= 0) {
      if (raceState.countdownStep > 0) {
        raceState.countdownStep -= 1;
        raceState.countdownTimer = raceState.countdownStep === 0 ? 0.7 : 0.85;
        audio.countdownBeep(raceState.countdownStep === 0);
        if (raceState.countdownStep === 0) raceState.phase = 'racing';
      }
    }
    focusCameraOnPlayer(raceState);
    return;
  }
  if (raceState.phase !== 'racing') return;

  raceState.time += dt;
  raceState.messageTime = Math.max(0, raceState.messageTime - dt);

  const playerEvents = [];
  for (const car of raceState.cars) {
    if (car.finished) continue;
    const events = car.isPlayer ? playerEvents : [];
    const carInput = car.isPlayer
      ? input.drivingInput()
      : aiInputFor(car, raceState.circuit, raceState, dt);
    stepCar(car, carInput, raceState.circuit, dt, events);
    spawnParticlesForCar(raceState, car, events);
    const lapEvent = updateLapProgress(car, raceState.circuit, raceState.time, RACE_LAPS);
    if (car.isPlayer && lapEvent === 'lap') {
      audio.lapChime();
      if (car.lap === RACE_LAPS) showMessage(raceState, 'FINAL LAP!', '#ff5964', 2.0);
      else showMessage(raceState, `LAP ${car.lap} — ${formatRaceTime(car.lastLapTime)}`, '#8ecae6', 1.8);
    }
    if (car.isPlayer && events.includes('boost')) {
      audio.boostWhoosh();
      showMessage(raceState, 'DRIFT BOOST!', '#ff9f1c', 1.1);
    }
    if (car.isPlayer && lapEvent === 'finish') finishRace(raceState);
  }
  resolveCarContacts(raceState.cars.filter((c) => !c.finished));
  computeStandings(raceState);
  updateParticles(raceState, dt);
  focusCameraOnPlayer(raceState);

  const speedRatio = Math.min(1, Math.max(0, player.forwardSpeed) / 640);
  audio.updateEngine(speedRatio, player.drifting, player.scrapeTime > 0, true);
}

function finishRace(raceState) {
  raceState.phase = 'finished';
  const player = raceState.cars.find((c) => c.isPlayer);
  // Project unfinished rivals' times from remaining distance at their average pace.
  for (const car of raceState.cars) {
    if (!car.finished) {
      const remaining = RACE_LAPS * raceState.circuit.length - car.totalProgress;
      const pace = Math.max(200, car.totalProgress / Math.max(1, raceState.time));
      car.finishTime = raceState.time + remaining / pace;
      car.finished = true;
      car.projected = true;
    }
  }
  computeStandings(raceState);
  raceState.results = raceState.standings.map((car, i) => ({
    position: i + 1, name: car.name, color: car.color, isPlayer: car.isPlayer,
    time: car.finishTime, bestLap: car.bestLapTime, projected: !!car.projected,
  }));
  const s0 = pointAt(raceState.circuit, 0, 0);
  burstConfetti(raceState, s0.x, s0.y, 120);
  audio.finishFanfare();
  audio.updateEngine(0, false, false, false);
  showResults(raceState);
  void player;
}

// ---------- rendering ----------

function renderFrame(raceState) {
  drawWorld(ctx, raceState);
  if (raceState.phase !== 'finished') {
    drawSpeedLines(ctx, raceState);
    drawHud(ctx, raceState);
  }
}

// ---------- DOM: menus & results ----------

const $ = (id) => document.getElementById(id);

function buildMenu() {
  const trackWrap = $('track-cards');
  trackWrap.innerHTML = '';
  TRACKS.forEach((track, i) => {
    const btn = document.createElement('button');
    btn.className = 'card' + (i === selectedTrack ? ' selected' : '');
    btn.innerHTML = `<strong>${track.name}</strong><span>${track.blurb}</span>`;
    btn.addEventListener('click', () => { selectedTrack = i; audio.ensureStarted(); audio.uiClick(); buildMenu(); refreshMenuPreview(); });
    trackWrap.appendChild(btn);
  });
  const carWrap = $('car-cards');
  carWrap.innerHTML = '';
  CARS.forEach((car, i) => {
    const btn = document.createElement('button');
    btn.className = 'card car-card' + (i === selectedCar ? ' selected' : '');
    const bar = (label, v) => `<span class="stat"><em>${label}</em><span class="bar"><span style="width:${Math.round(v * 100)}%"></span></span></span>`;
    btn.innerHTML = `<strong style="color:${car.color}">${car.name}</strong><span>${car.tagline}</span>` +
      bar('SPEED', car.stats.speed) + bar('ACCEL', car.stats.accel) + bar('GRIP', car.stats.grip);
    btn.addEventListener('click', () => { selectedCar = i; audio.ensureStarted(); audio.uiClick(); buildMenu(); refreshMenuPreview(); });
    carWrap.appendChild(btn);
  });
}

function refreshMenuPreview() {
  state = createRaceState(selectedTrack, selectedCar, 7);
  state.phase = 'menu';
  const b = state.circuit.bounds;
  const w = b.maxX - b.minX + 300, h = b.maxY - b.minY + 300;
  state.camera.zoom = Math.min(VIEW_W / w, VIEW_H / h);
  state.camera.x = (b.minX + b.maxX) / 2;
  state.camera.y = (b.minY + b.maxY) / 2;
  drawWorld(ctx, state);
}

function startRace() {
  audio.ensureStarted();
  audio.uiClick();
  state = createRaceState(selectedTrack, selectedCar, 7);
  $('menu').classList.add('hidden');
  $('results').classList.add('hidden');
  $('pause').classList.add('hidden');
  audio.countdownBeep(false);
}

export function showResults(raceState) {
  const rows = raceState.results.map((r) => {
    const gap = r.position === 1 ? formatRaceTime(r.time) : `+${(r.time - raceState.results[0].time).toFixed(1)}s`;
    const cls = [r.isPlayer ? 'you' : '', r.position <= 3 ? 'podium' : ''].join(' ');
    return `<tr class="${cls}"><td>${r.position}</td><td><span class="dot" style="background:${r.color}"></span>${r.name}</td>` +
      `<td>${gap}</td><td>${r.bestLap ? formatRaceTime(r.bestLap) : '--:--.-'}</td></tr>`;
  }).join('');
  $('results-body').innerHTML = rows;
  const playerRow = raceState.results.find((r) => r.isPlayer);
  $('results-title').textContent = playerRow.position === 1
    ? '🏆 VICTORY — P1'
    : `FINISHED P${playerRow.position}${ordinalSuffix(playerRow.position)}`;
  $('results-sub').textContent = `${raceState.circuit.def.name} · best lap ${formatRaceTime(playerRow.bestLap)}`;
  $('results').classList.remove('hidden');
}

function wireButtons() {
  $('start-race').addEventListener('click', startRace);
  $('race-again').addEventListener('click', startRace);
  $('change-setup').addEventListener('click', () => {
    audio.uiClick();
    $('results').classList.add('hidden');
    $('menu').classList.remove('hidden');
    buildMenu(); refreshMenuPreview();
  });
  $('resume').addEventListener('click', () => togglePause(false));
  $('quit-to-menu').addEventListener('click', () => {
    audio.uiClick();
    $('pause').classList.add('hidden');
    $('menu').classList.remove('hidden');
    buildMenu(); refreshMenuPreview();
  });
  $('mute-btn').addEventListener('click', () => {
    audio.ensureStarted();
    audio.setMuted(!audio.muted);
    $('mute-btn').textContent = audio.muted ? 'SOUND: OFF' : 'SOUND: ON';
  });
}

function togglePause(force) {
  if (!state || state.phase === 'menu' || state.phase === 'finished') return;
  const pause = force !== undefined ? force : state.phase !== 'paused';
  if (pause) {
    state.phaseBeforePause = state.phase;
    state.phase = 'paused';
    $('pause').classList.remove('hidden');
    audio.updateEngine(0, false, false, false);
  } else {
    state.phase = state.phaseBeforePause || 'racing';
    $('pause').classList.add('hidden');
  }
}

// ---------- main loop ----------

function frame(timestamp) {
  requestAnimationFrame(frame);
  if (!state) return;
  const dt = Math.min(0.1, (timestamp - lastTimestamp) / 1000 || 0);
  lastTimestamp = timestamp;
  if (input.wasPressed('p') || input.wasPressed('escape')) togglePause();
  if (input.wasPressed('m')) {
    audio.ensureStarted();
    audio.setMuted(!audio.muted);
    $('mute-btn').textContent = audio.muted ? 'SOUND: OFF' : 'SOUND: ON';
  }
  if (state.phase === 'menu') {
    state.camera.x += Math.sin(timestamp / 9000) * 0.6;
    drawWorld(ctx, state);
    return;
  }
  if (state.phase === 'finished') {
    updateParticles(state, dt);
    renderFrame(state);
    return;
  }
  if (state.phase === 'paused') { renderFrame(state); return; }
  accumulator += dt;
  while (accumulator >= STEP) {
    stepRace(state, STEP);
    accumulator -= STEP;
  }
  renderFrame(state);
}

// ---------- boot ----------

function boot() {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  wireButtons();
  if (shot) {
    const seed = Number(params.get('seed') || 7);
    state = stageShot(shot, seed, { createRaceState, placeCarOnTrack, computeStandings, burstConfetti, showResults });
    $('menu').classList.add('hidden');
    renderFrame(state);
    if (state.phase === 'finished') showResults(state);
    // One more render after fonts/layout settle for a crisp capture.
    requestAnimationFrame(() => { renderFrame(state); if (state.phase === 'finished') showResults(state); });
    return;
  }
  buildMenu();
  refreshMenuPreview();
  requestAnimationFrame(frame);
}

boot();
