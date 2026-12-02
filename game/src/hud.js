// TIDELINE GP — canvas HUD: big lap/position/speed numerals, boost meter,
// race clock, minimap with racer dots, center messages, countdown lights.

import { VIEW_W, VIEW_H, KMH_PER_PX, RACE_LAPS, formatRaceTime } from './config.js';
import { minimapTransform, sampleAt } from './track.js';

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(10,16,28,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawHud(ctx, state) {
  const player = state.cars.find((c) => c.isPlayer);
  if (!player) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Top-left: LAP + race time.
  panel(ctx, 18, 16, 252, 104);
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(`LAP ${Math.min(player.lap, RACE_LAPS)}/${RACE_LAPS}`, 34, 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px ui-monospace, monospace';
  ctx.fillText(formatRaceTime(state.time), 34, 100);
  if (player.bestLapTime) {
    ctx.fillStyle = '#8ecae6';
    ctx.font = '600 16px ui-monospace, monospace';
    ctx.fillText(`BEST ${formatRaceTime(player.bestLapTime)}`, 150, 100);
  }

  // Top-right: position + gap list.
  panel(ctx, VIEW_W - 270, 16, 252, 104);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`P${state.playerPosition}`, VIEW_W - 130, 70);
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(`/ ${state.cars.length}`, VIEW_W - 34, 70);
  const leader = state.standings[0];
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '600 17px system-ui, sans-serif';
  if (leader && leader !== player) {
    const gapM = Math.round((leader.totalProgress - player.totalProgress) / 9);
    ctx.fillText(`${leader.name} +${gapM}m`, VIEW_W - 34, 102);
  } else {
    ctx.fillText('LEADING', VIEW_W - 34, 102);
  }

  // Bottom-right: speed + boost.
  panel(ctx, VIEW_W - 300, VIEW_H - 150, 282, 132);
  const kmh = Math.round(Math.max(0, player.forwardSpeed) * KMH_PER_PX);
  ctx.fillStyle = player.boostTime > 0 ? '#ff9f1c' : '#ffffff';
  ctx.font = '900 62px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW_W - 108, VIEW_H - 78);
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8ff';
  ctx.fillText('km/h', VIEW_W - 36, VIEW_H - 78);
  // Speed bar.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(VIEW_W - 282, VIEW_H - 62, 246, 10);
  ctx.fillStyle = '#4cc9f0';
  ctx.fillRect(VIEW_W - 282, VIEW_H - 62, 246 * Math.min(1, kmh / 260), 10);
  // Boost meter.
  ctx.fillStyle = '#ffd23f';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(player.boostTime > 0 ? 'BOOST!' : 'DRIFT BOOST', VIEW_W - 282, VIEW_H - 34);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(VIEW_W - 282, VIEW_H - 28, 246, 12);
  const boostFrac = player.boostTime > 0 ? Math.min(1, player.boostTime / 2) : player.boostMeter;
  ctx.fillStyle = player.boostTime > 0 ? '#ff8500' : '#ffd23f';
  ctx.fillRect(VIEW_W - 282, VIEW_H - 28, 246 * boostFrac, 12);

  // Bottom-left: minimap.
  drawMinimap(ctx, state, 18, VIEW_H - 196, 240, 178);

  // Center message.
  if (state.message && state.messageTime > 0) {
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(state.message).width + 56;
    panel(ctx, VIEW_W / 2 - w / 2, 118, w, 78, 0.7);
    ctx.fillStyle = state.messageColor || '#ffd23f';
    ctx.fillText(state.message, VIEW_W / 2, 174);
  }
  if (player.wrongWay && state.phase === 'racing') {
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5964';
    ctx.fillText('WRONG WAY!', VIEW_W / 2, 250);
  }

  // Countdown lights + number.
  if (state.phase === 'countdown') {
    const step = state.countdownStep; // 3,2,1,0(GO)
    panel(ctx, VIEW_W / 2 - 150, 120, 300, 120, 0.75);
    for (let i = 0; i < 3; i++) {
      const lit = step === 0 ? false : i < (4 - step);
      ctx.fillStyle = step === 0 ? '#06d6a0' : lit ? '#ff2e2e' : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(VIEW_W / 2 - 70 + i * 70, 158, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = '900 56px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = step === 0 ? '#06d6a0' : '#ffffff';
    ctx.fillText(step === 0 ? 'GO!' : String(step), VIEW_W / 2, 228);
  }
  ctx.restore();
}

function drawMinimap(ctx, state, x, y, w, h) {
  const circuit = state.circuit;
  panel(ctx, x, y, w, h, 0.66);
  const pad = 14;
  const t = minimapTransform(circuit, w - pad * 2, h - pad * 2);
  const px = (wx) => x + pad + wx * t.scale + t.ox;
  const py = (wy) => y + pad + wy * t.scale + t.oy;
  // Track outline.
  ctx.strokeStyle = '#f8f9fa';
  ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.beginPath();
  circuit.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(px(s.x), py(s.y)); else ctx.lineTo(px(s.x), py(s.y));
  });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#4a4e57'; ctx.lineWidth = 3.5;
  ctx.stroke();
  // Finish marker.
  const s0 = sampleAt(circuit, 0);
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(px(s0.x) - 5, py(s0.y) - 5, 10, 10);
  ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5;
  ctx.strokeRect(px(s0.x) - 5, py(s0.y) - 5, 10, 10);
  // Racer dots.
  for (const car of state.cars) {
    ctx.fillStyle = car.color;
    ctx.strokeStyle = car.isPlayer ? '#ffffff' : '#111111';
    ctx.lineWidth = car.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(px(car.x), py(car.y), car.isPlayer ? 6.5 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(circuit.def.name, x + 12, y + h - 10);
}
