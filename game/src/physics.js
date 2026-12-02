// TIDELINE GP — car physics: grip/drift velocity model, boost, walls, off-track, car contact.

import { locateOnCircuit } from './track.js';

export function createCar(spec, identity, isPlayer) {
  return {
    spec, name: identity.name, color: identity.color, trim: identity.trim,
    isPlayer, skill: identity.skill ?? 1,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    s: 0, lateral: 0, sampleIndex: 0,
    lap: 1, totalProgress: 0, unwrappedS: 0, prevS: 0,
    lapStartTime: 0, lastLapTime: null, bestLapTime: null, finishTime: null,
    boostMeter: 0, boostTime: 0, drifting: false, wasHandbrake: false,
    braking: false, offTrack: false, scrapeTime: 0, shake: 0,
    speed: 0, forwardSpeed: 0, slip: 0, wrongWay: false,
    gridSlot: 0, finished: false,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// input: { throttle 0..1, brake 0..1, steer -1..1, handbrake bool }
// events: array collecting 'scrape' | 'boost' | 'drift' for audio/particles.
export function stepCar(car, input, circuit, dt, events) {
  const spec = car.spec;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const rx = -fy, ry = fx;
  let vf = car.vx * fx + car.vy * fy;
  let vr = car.vx * rx + car.vy * ry;

  const boosting = car.boostTime > 0;
  if (boosting) car.boostTime -= dt;
  const topSpeed = spec.topSpeed * (boosting ? 1.28 : 1) * (car.offTrack ? 0.55 : 1);

  // Steering: less authority at crawl, more while drifting.
  const steerAuthority = clamp(Math.abs(vf) / 140, 0, 1) * (vf < 0 ? -1 : 1);
  const driftingNow = Math.abs(vr) > 55 && Math.abs(vf) > 120;
  car.angle += input.steer * spec.steerRate * steerAuthority * (driftingNow ? 1.3 : 1) * dt;

  // Longitudinal forces.
  if (input.throttle > 0) {
    const headroom = clamp(1 - vf / topSpeed, 0, 1);
    vf += spec.accel * input.throttle * (0.35 + 0.65 * headroom) * dt;
    if (boosting) vf += 320 * dt;
  }
  car.braking = input.brake > 0 && vf > 30;
  if (input.brake > 0) {
    vf -= (vf > 0 ? 520 : 200) * input.brake * dt;
    vf = Math.max(vf, -95);
  }
  // Drag + rolling resistance.
  vf -= vf * 0.22 * dt + Math.sign(vf) * Math.min(Math.abs(vf), 14 * dt);
  if (car.offTrack) vf -= vf * 1.5 * dt;
  if (input.handbrake) vf -= vf * 0.9 * dt;
  vf = clamp(vf, -95, topSpeed * 1.05);

  // Lateral grip: handbrake dumps grip so the car slides; drifting charges boost.
  const grip = input.handbrake ? 1.1 : spec.grip;
  vr *= Math.exp(-grip * dt);
  car.drifting = driftingNow && (input.handbrake || Math.abs(vr) > 90);
  if (car.drifting) {
    car.boostMeter = clamp(car.boostMeter + spec.driftBoostRate * dt * (Math.abs(vr) / 160), 0, 1);
    events.push('drift');
  }
  // Release the handbrake with charge -> boost fires.
  if (car.wasHandbrake && !input.handbrake && car.boostMeter > 0.22 && !boosting) {
    car.boostTime = 0.5 + car.boostMeter * 1.5;
    car.boostMeter = 0;
    events.push('boost');
  }
  if (car.boostMeter >= 1 && !boosting) { // full meter auto-fires
    car.boostTime = 2.0; car.boostMeter = 0; events.push('boost');
  }
  car.wasHandbrake = input.handbrake;

  // Recompose velocity in the (possibly rotated) frame.
  const nfx = Math.cos(car.angle), nfy = Math.sin(car.angle);
  car.vx = nfx * vf + -nfy * vr;
  car.vy = nfy * vf + nfx * vr;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.forwardSpeed = vf;
  car.slip = vr;

  // Track location, off-track and walls.
  const loc = locateOnCircuit(circuit, car.x, car.y, car.sampleIndex);
  car.sampleIndex = loc.index;
  car.s = loc.s;
  car.lateral = loc.lateral;
  car.offTrack = Math.abs(loc.lateral) > circuit.halfWidth;
  car.wrongWay = vf > 60 && Math.abs(angleDelta(car.angle, loc.angle)) > 2.2;

  if (Math.abs(loc.lateral) > circuit.wallLat) {
    const side = Math.sign(loc.lateral);
    const over = Math.abs(loc.lateral) - circuit.wallLat;
    const wrx = -Math.sin(loc.angle), wry = Math.cos(loc.angle);
    car.x -= wrx * side * over;
    car.y -= wry * side * over;
    const outward = car.vx * wrx * side + car.vy * wry * side;
    if (outward > 0) { car.vx -= wrx * side * outward * 1.4; car.vy -= wry * side * outward * 1.4; }
    car.vx *= 0.82; car.vy *= 0.82;
    if (car.speed > 90) {
      car.scrapeTime = 0.25;
      car.shake = Math.min(1, car.shake + 0.5);
      events.push('scrape');
    }
    const reloc = locateOnCircuit(circuit, car.x, car.y, car.sampleIndex);
    car.s = reloc.s; car.lateral = reloc.lateral; car.sampleIndex = reloc.index;
  }
  car.scrapeTime = Math.max(0, car.scrapeTime - dt);
  car.shake = Math.max(0, car.shake - dt * 2.2);
  // Unwrapped progress: negative on the grid, grows past lap boundaries.
  let deltaS = car.s - car.prevS;
  if (deltaS < -circuit.length / 2) deltaS += circuit.length;
  if (deltaS > circuit.length / 2) deltaS -= circuit.length;
  car.unwrappedS += deltaS;
  car.prevS = car.s;
  car.totalProgress = car.unwrappedS;
}

export function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// Simple circle contact between cars: separate and bleed speed.
export function resolveCarContacts(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const minD = 30;
      if (d2 > minD * minD || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (minD - d) / 2;
      const nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        a.vx += nx * rel * 0.4; a.vy += ny * rel * 0.4;
        b.vx -= nx * rel * 0.4; b.vy -= ny * rel * 0.4;
      }
    }
  }
}

// Lap bookkeeping: call after stepCar; returns 'lap' | 'finish' | null.
export function updateLapProgress(car, circuit, raceTime, totalLaps) {
  const lapsDone = Math.floor(car.unwrappedS / circuit.length);
  if (lapsDone >= car.lap && car.unwrappedS > 0) {
    const lapTime = raceTime - car.lapStartTime;
    if (lapTime > 5) {
      car.lastLapTime = lapTime;
      if (car.bestLapTime === null || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
    }
    car.lapStartTime = raceTime;
    if (car.lap >= totalLaps) {
      car.finished = true;
      car.finishTime = raceTime;
      return 'finish';
    }
    car.lap += 1;
    return 'lap';
  }
  return null;
}
