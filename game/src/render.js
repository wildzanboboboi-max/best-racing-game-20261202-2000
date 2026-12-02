// TIDELINE GP — world rendering: ground, water/rock features, road + kerbs,
// start gantry, decorations, tire marks, particles, car silhouettes, speed lines.

import { PALETTE, VIEW_W, VIEW_H, mulberry32 } from './config.js';
import { sampleAt } from './track.js';

const groundCache = new WeakMap();

function groundFeatures(circuit) {
  let feats = groundCache.get(circuit);
  if (feats) return feats;
  const rng = mulberry32(circuit.count * 7 + 13);
  const b = circuit.bounds;
  feats = { patches: [], water: [], mesas: [] };
  for (let i = 0; i < 90; i++) {
    feats.patches.push({
      x: b.minX - 300 + rng() * (b.maxX - b.minX + 600),
      y: b.minY - 300 + rng() * (b.maxY - b.minY + 600),
      r: 60 + rng() * 190,
    });
  }
  // Centroid of the loop: harbor water sits inside it; canyon gets a mesa cluster.
  let cx = 0, cy = 0;
  for (const s of circuit.samples) { cx += s.x; cy += s.y; }
  cx /= circuit.count; cy /= circuit.count;
  for (let i = 0; i < 16; i++) {
    feats.water.push({ x: cx + (rng() - 0.5) * 700, y: cy + (rng() - 0.5) * 500, r: 130 + rng() * 230 });
  }
  feats.water.push({ x: b.minX + 200, y: b.minY - 160, r: 320 });
  feats.water.push({ x: b.maxX - 100, y: b.minY - 120, r: 280 });
  for (let i = 0; i < 9; i++) {
    feats.mesas.push({ x: cx + (rng() - 0.5) * 760, y: cy + (rng() - 0.5) * 560, r: 55 + rng() * 85, h: 8 + rng() * 14 });
  }
  groundCache.set(circuit, feats);
  return feats;
}

function quad(ctx, ax, ay, bx, by, cx, cy, dx, dy) {
  ctx.beginPath();
  ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.lineTo(dx, dy);
  ctx.closePath(); ctx.fill();
}

function edgePoint(sample, lateral) {
  return [sample.x - Math.sin(sample.angle) * lateral, sample.y + Math.cos(sample.angle) * lateral];
}

export function drawWorld(ctx, state) {
  const { circuit, camera } = state;
  const pal = PALETTE[circuit.def.theme];
  const feats = groundFeatures(circuit);
  const zoom = camera.zoom;
  const shakeX = camera.shake > 0 ? (state.rng() - 0.5) * 14 * camera.shake : 0;
  const shakeY = camera.shake > 0 ? (state.rng() - 0.5) * 14 * camera.shake : 0;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = pal.ground;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.setTransform(zoom, 0, 0, zoom,
    VIEW_W / 2 - camera.x * zoom + shakeX, VIEW_H / 2 - camera.y * zoom + shakeY);

  // Visible world rect for culling.
  const vw = VIEW_W / zoom + 240, vh = VIEW_H / zoom + 240;
  const vx0 = camera.x - vw / 2, vy0 = camera.y - vh / 2;
  const visible = (x, y, r = 0) => x + r > vx0 && x - r < vx0 + vw && y + r > vy0 && y - r < vy0 + vh;

  // Ground patches.
  ctx.fillStyle = pal.groundDark;
  for (const p of feats.patches) {
    if (!visible(p.x, p.y, p.r)) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  // Harbor water / canyon mesas.
  if (circuit.def.theme === 'harbor') {
    ctx.fillStyle = pal.water;
    for (const w of feats.water) {
      if (!visible(w.x, w.y, w.r)) continue;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = pal.waterDark; ctx.lineWidth = 5;
    for (const w of feats.water) {
      if (!visible(w.x, w.y, w.r)) continue;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r * 0.72, 0.4, 2.4); ctx.stroke();
    }
  } else {
    for (const ms of feats.mesas) {
      if (!visible(ms.x, ms.y, ms.r)) continue;
      ctx.fillStyle = pal.waterDark;
      ctx.beginPath(); ctx.arc(ms.x, ms.y + ms.h, ms.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.water;
      ctx.beginPath(); ctx.arc(ms.x, ms.y, ms.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.sand;
      ctx.beginPath(); ctx.arc(ms.x, ms.y - ms.h * 0.4, ms.r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Sandy apron under the road, then kerbs, then asphalt.
  const samples = circuit.samples, m = circuit.count;
  const hw = circuit.halfWidth;
  ctx.fillStyle = pal.sand;
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 1) % m];
    if (!visible(a.x, a.y, hw + 60)) continue;
    const [ax, ay] = edgePoint(a, -hw - 26), [bx, by] = edgePoint(b, -hw - 26);
    const [cx, cy] = edgePoint(b, hw + 26), [dx, dy] = edgePoint(a, hw + 26);
    quad(ctx, ax, ay, bx, by, cx, cy, dx, dy);
  }
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 1) % m];
    if (!visible(a.x, a.y, hw + 40)) continue;
    ctx.fillStyle = (Math.floor(i / 4) % 2 === 0) ? pal.kerbA : pal.kerbB;
    let [ax, ay] = edgePoint(a, -hw - 11), [bx, by] = edgePoint(b, -hw - 11);
    let [cx, cy] = edgePoint(b, -hw), [dx, dy] = edgePoint(a, -hw);
    quad(ctx, ax, ay, bx, by, cx, cy, dx, dy);
    [ax, ay] = edgePoint(a, hw); [bx, by] = edgePoint(b, hw);
    [cx, cy] = edgePoint(b, hw + 11); [dx, dy] = edgePoint(a, hw + 11);
    quad(ctx, ax, ay, bx, by, cx, cy, dx, dy);
  }
  ctx.fillStyle = pal.road;
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 1) % m];
    if (!visible(a.x, a.y, hw + 40)) continue;
    const [ax, ay] = edgePoint(a, -hw), [bx, by] = edgePoint(b, -hw);
    const [cx, cy] = edgePoint(b, hw), [dx, dy] = edgePoint(a, hw);
    quad(ctx, ax, ay, bx, by, cx, cy, dx, dy);
  }
  // Center dashes.
  ctx.fillStyle = pal.roadEdge;
  for (let i = 0; i < m; i += 6) {
    const a = samples[i], b = samples[(i + 3) % m];
    if (!visible(a.x, a.y, 60)) continue;
    const [ax, ay] = edgePoint(a, -3), [bx, by] = edgePoint(b, -3);
    const [cx, cy] = edgePoint(b, 3), [dx, dy] = edgePoint(a, 3);
    quad(ctx, ax, ay, bx, by, cx, cy, dx, dy);
  }
  // Barriers at wallLat.
  ctx.strokeStyle = pal.wall; ctx.lineWidth = 9; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i <= m; i++) {
      const s = samples[i % m];
      const [x, y] = edgePoint(s, side * circuit.wallLat);
      if (!visible(x, y, 80)) { pen = false; continue; }
      if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  drawStartLine(ctx, circuit);
  if (state.phase === 'countdown' || state.phase === 'menu') drawGridSlots(ctx, circuit);
  drawDecorations(ctx, circuit, pal, visible);
  drawTireMarks(ctx, state);
  drawParticles(ctx, state, 'under');
  for (const car of state.cars) drawCar(ctx, car, state);
  drawParticles(ctx, state, 'over');
  drawGantry(ctx, circuit);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function drawStartLine(ctx, circuit) {
  const s0 = sampleAt(circuit, 0);
  const hw = circuit.halfWidth;
  const cols = 8, rows = 2, cell = (hw * 2) / cols;
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f8f9fa';
      ctx.fillRect(-cell * 0.5 + r * cell * 0.5 - cell / 2, -hw + c * cell, cell / 2 + 1, cell + 1);
    }
  }
  ctx.restore();
}

function drawGridSlots(ctx, circuit) {
  ctx.save();
  ctx.strokeStyle = 'rgba(248,249,250,0.85)';
  ctx.lineWidth = 3;
  for (let slot = 0; slot < 6; slot++) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const back = 70 + row * 62;
    const s = sampleAt(circuit, -back / circuit.spacing);
    const lat = (col === 0 ? -1 : 1) * circuit.halfWidth * 0.42;
    const [x, y] = edgePoint(s, lat);
    ctx.save();
    ctx.translate(x, y); ctx.rotate(s.angle);
    ctx.strokeRect(-26, -15, 52, 30);
    ctx.restore();
  }
  ctx.restore();
}

function drawGantry(ctx, circuit) {
  const s0 = sampleAt(circuit, 0);
  const hw = circuit.halfWidth + 34;
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  // Posts.
  ctx.fillStyle = '#212529';
  ctx.fillRect(-7, -hw - 8, 14, 16);
  ctx.fillRect(-7, hw - 8, 14, 16);
  // Banner beam across the road.
  ctx.fillStyle = '#14213d';
  ctx.fillRect(-16, -hw, 32, hw * 2);
  ctx.fillStyle = '#fca311';
  ctx.fillRect(-16, -hw, 5, hw * 2);
  ctx.fillRect(11, -hw, 5, hw * 2);
  // Checker strip on the beam.
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f8f9fa' : '#111111';
    ctx.fillRect(-16, -hw + i * (hw * 2 / 14), 5, hw * 2 / 14);
  }
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('FINISH', 0, 1);
  ctx.restore();
  ctx.restore();
}

function drawDecorations(ctx, circuit, pal, visible) {
  for (const d of circuit.decor) {
    if (!visible(d.x, d.y, 70)) continue;
    ctx.save();
    ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.scale(d.scale, d.scale);
    if (d.kind === 'palm') {
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal.decor; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(Math.cos(a) * 16, Math.sin(a) * 16, Math.cos(a) * 26, Math.sin(a) * 26 + 6);
        ctx.stroke();
      }
    } else if (d.kind === 'cactus') {
      ctx.fillStyle = pal.decor;
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(10, -6, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-9, 7, 5, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'rock') {
      ctx.fillStyle = '#6c757d';
      ctx.beginPath();
      ctx.moveTo(-14, 8); ctx.lineTo(-6, -10); ctx.lineTo(8, -12); ctx.lineTo(15, 6); ctx.lineTo(4, 12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#adb5bd';
      ctx.beginPath(); ctx.moveTo(-6, -10); ctx.lineTo(8, -12); ctx.lineTo(4, 0); ctx.closePath(); ctx.fill();
    } else if (d.kind === 'buoy') {
      ctx.fillStyle = '#e63946';
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f1faee';
      ctx.fillRect(-9, -3, 18, 6);
    } else if (d.kind === 'crate') {
      ctx.fillStyle = '#bc6c25'; ctx.fillRect(-11, -11, 22, 22);
      ctx.strokeStyle = '#7f4f24'; ctx.lineWidth = 3; ctx.strokeRect(-11, -11, 22, 22);
      ctx.beginPath(); ctx.moveTo(-11, -11); ctx.lineTo(11, 11); ctx.moveTo(11, -11); ctx.lineTo(-11, 11); ctx.stroke();
    } else if (d.kind === 'lamp') {
      ctx.fillStyle = '#343a40'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe66d'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'shrub') {
      ctx.fillStyle = pal.decor;
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(9, 4, 7, 0, Math.PI * 2); ctx.fill();
    } else { // sign
      ctx.fillStyle = '#f4f1de'; ctx.fillRect(-12, -7, 24, 14);
      ctx.fillStyle = '#bc4749'; ctx.fillRect(-12, -7, 24, 5);
    }
    ctx.restore();
  }
}

function drawTireMarks(ctx, state) {
  ctx.strokeStyle = 'rgba(20,20,20,0.5)';
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const t of state.tireMarks) {
    ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2);
  }
  ctx.stroke();
}

function drawParticles(ctx, state, layer) {
  for (const p of state.particles) {
    const over = p.kind === 'confetti' || p.kind === 'spark';
    if ((layer === 'over') !== over) continue;
    const f = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(230,230,230,${0.35 * f})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - f * 0.6), 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(210,180,120,${0.4 * f})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.strokeStyle = `rgba(255,190,60,${f})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
    } else if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot + (1 - f) * 6);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.min(1, f * 2);
      ctx.fillRect(-4, -2.5, 8, 5);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}

// Car silhouettes by spec id — Minnow round/short, Barracuda long/pointed, Manta wide/winged.
function drawCar(ctx, car, state) {
  const spec = car.spec;
  const L = spec.length, W = spec.width;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(3, 4, L * 0.52, W * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  // Boost flames.
  if (car.boostTime > 0) {
    const flick = 0.8 + state.rng() * 0.5;
    for (const side of [-1, 1]) {
      const grad = ctx.createLinearGradient(-L / 2, side * W * 0.25, -L / 2 - 34 * flick, side * W * 0.25);
      grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.4, '#ff8500'); grad.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-L / 2, side * W * 0.25 - 4);
      ctx.lineTo(-L / 2 - 34 * flick, side * W * 0.25);
      ctx.lineTo(-L / 2, side * W * 0.25 + 4);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels.
  ctx.fillStyle = '#141414';
  const wx = L * 0.32, wy = W * 0.52;
  for (const [x, y] of [[wx, -wy], [wx, wy], [-wx, -wy], [-wx, wy]]) {
    ctx.fillRect(x - 5, y - 3.5, 10, 7);
  }
  // Body by silhouette.
  ctx.fillStyle = car.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath();
  if (spec.id === 'minnow') {
    ctx.moveTo(L * 0.5, 0);
    ctx.quadraticCurveTo(L * 0.42, -W * 0.52, L * 0.05, -W * 0.5);
    ctx.lineTo(-L * 0.42, -W * 0.46);
    ctx.quadraticCurveTo(-L * 0.52, 0, -L * 0.42, W * 0.46);
    ctx.lineTo(L * 0.05, W * 0.5);
    ctx.quadraticCurveTo(L * 0.42, W * 0.52, L * 0.5, 0);
  } else if (spec.id === 'barracuda') {
    ctx.moveTo(L * 0.55, 0);
    ctx.lineTo(L * 0.18, -W * 0.34);
    ctx.lineTo(-L * 0.1, -W * 0.5);
    ctx.lineTo(-L * 0.5, -W * 0.42);
    ctx.lineTo(-L * 0.5, W * 0.42);
    ctx.lineTo(-L * 0.1, W * 0.5);
    ctx.lineTo(L * 0.18, W * 0.34);
    ctx.closePath();
  } else { // manta
    ctx.moveTo(L * 0.48, 0);
    ctx.lineTo(L * 0.3, -W * 0.55);
    ctx.lineTo(-L * 0.05, -W * 0.55);
    ctx.lineTo(-L * 0.2, -W * 0.34);
    ctx.lineTo(-L * 0.2, W * 0.34);
    ctx.lineTo(-L * 0.05, W * 0.55);
    ctx.lineTo(L * 0.3, W * 0.55);
    ctx.closePath();
  }
  ctx.fill(); ctx.stroke();
  // Cockpit + trim stripe.
  ctx.fillStyle = car.trim;
  ctx.beginPath(); ctx.ellipse(-L * 0.02, 0, L * 0.17, W * 0.27, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(L * 0.16, -W * 0.09, L * 0.3, W * 0.18);
  // Rear wing (Manta big, others small).
  ctx.fillStyle = '#212529';
  const wingW = spec.id === 'manta' ? W * 1.25 : W * 0.95;
  ctx.fillRect(-L * 0.52, -wingW / 2, 6, wingW);
  ctx.fillStyle = car.trim;
  ctx.fillRect(-L * 0.52, -wingW / 2, 6, 5);
  ctx.fillRect(-L * 0.52, wingW / 2 - 5, 6, 5);
  // Brake glow.
  if (car.braking) {
    ctx.fillStyle = 'rgba(255,40,40,0.9)';
    ctx.beginPath(); ctx.arc(-L * 0.5, -W * 0.3, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-L * 0.5, W * 0.3, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,40,40,0.25)';
    ctx.beginPath(); ctx.arc(-L * 0.5, 0, W * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  // Player marker chevron.
  if (car.isPlayer) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -W * 0.95); ctx.lineTo(-8, -W * 1.35); ctx.lineTo(8, -W * 1.35);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#14213d'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.restore();
  // Name tag (screen-upright, small).
  if (!car.isPlayer) {
    ctx.save();
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,15,25,0.55)';
    const w = ctx.measureText(car.name).width + 10;
    ctx.fillRect(car.x - w / 2, car.y - 34, w, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(car.name, car.x, car.y - 22);
    ctx.restore();
  }
}

// Radial speed streaks at the screen edges — speed that reads in a still frame.
export function drawSpeedLines(ctx, state) {
  const player = state.cars.find((c) => c.isPlayer);
  if (!player) return;
  const intensity = Math.max(0, (player.speed - 330) / 380) + (player.boostTime > 0 ? 0.35 : 0);
  if (intensity <= 0.02) return;
  const rng = mulberry32(99);
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.55, intensity * 0.6)})`;
  ctx.lineWidth = 3; ctx.lineCap = 'round';
  const cx = VIEW_W / 2, cy = VIEW_H / 2;
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2;
    const r0 = 330 + rng() * 240;
    const len = 40 + intensity * 90 * rng();
    const x0 = cx + Math.cos(a) * r0 * 1.35, y0 = cy + Math.sin(a) * r0;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + Math.cos(a) * len * 1.35, y0 + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
}
