// TIDELINE GP — AI rival drivers: racing-line following, curvature braking,
// overtaking offsets and mild rubber-banding so the field stays close.

import { pointAt, maxCurvatureAhead } from './track.js';
import { angleDelta } from './physics.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// state: full race state (for rubber-banding vs the player).
export function aiInputFor(car, circuit, state, dt) {
  const spec = car.spec;
  const speed = Math.max(car.forwardSpeed, 0);

  // Lookahead grows with speed; aim at a point on the racing line.
  const lookahead = 90 + speed * 0.55;
  const ahead = maxCurvatureAhead(circuit, car.s, lookahead + 260);
  // Racing line: hug the inside of the upcoming corner.
  const cornerDir = Math.sign(pointAt(circuit, car.s + ahead.at).curv || 1);
  let targetLat = -cornerDir * circuit.halfWidth * 0.42;

  // Overtaking: if a slower car is just ahead in our lane, swing wide.
  for (const other of state.cars) {
    if (other === car) continue;
    let gap = other.totalProgress - car.totalProgress;
    if (gap > 0 && gap < 130 && Math.abs(other.lateral - car.lateral) < 34) {
      targetLat = clamp(other.lateral + (car.lateral <= other.lateral ? -46 : 46),
        -circuit.halfWidth * 0.8, circuit.halfWidth * 0.8);
      break;
    }
  }
  // Personal lane wobble so rivals don't stack on one line (seeded per car).
  targetLat += Math.sin(state.time * 0.35 + car.gridSlot * 2.1) * 7;

  const target = pointAt(circuit, car.s + lookahead, targetLat);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const steer = clamp(angleDelta(desired, car.angle) * 2.4, -1, 1);

  // Corner speed from lateral-grip budget; skill = how close to the limit they dare.
  const latBudget = 640 * car.skill * (spec.grip / 9);
  let cornerSpeed = ahead.curv > 0.0004 ? Math.sqrt(latBudget / ahead.curv) : spec.topSpeed;
  cornerSpeed = clamp(cornerSpeed, 120, spec.topSpeed);

  // Rubber-banding: trail the player -> a little quicker; far ahead -> a little slower.
  const player = state.cars.find((c) => c.isPlayer);
  let band = 1;
  if (player && !car.isPlayer) {
    const gap = player.totalProgress - car.totalProgress;
    if (gap > 500) band = 1.05;
    else if (gap > 200) band = 1.025;
    else if (gap < -600) band = 0.96;
    else if (gap < -300) band = 0.98;
  }
  const targetSpeed = cornerSpeed * band;

  let throttle = 0, brake = 0, handbrake = false;
  if (speed < targetSpeed - 8) throttle = 1;
  else if (speed > targetSpeed + 26) brake = clamp((speed - targetSpeed) / 160, 0.25, 1);
  else throttle = 0.45;
  // Hairpins: a dab of handbrake to rotate, which also charges their boost.
  if (ahead.curv > 0.0045 && speed > cornerSpeed * 0.92 && Math.abs(steer) > 0.55) handbrake = true;
  if (car.boostMeter > 0.5 && ahead.curv < 0.0012) handbrake = false; // release -> boost on straights

  return { throttle, brake, steer, handbrake };
}
