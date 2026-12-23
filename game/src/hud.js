// Heads-up display: position, lap counter, race clock, item slot,
// speedometer, live standings, minimap, announcements, countdown and the
// results board. Everything a screenshot needs to read as a complete race.

import { CONTROLS_TEXT, DRIFT_TIERS, ITEM_DEFS, RACE, VIEW, clamp, formatTime, ordinal } from './config.js';
import { TRACK } from './track.js';
import { drawStar, shade } from './render.js';

const W = VIEW.width;
const H = VIEW.height;

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.fillStyle = 'rgba(29,26,46,0.66)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, value, x, y, { size = 20, color = '#fff6e3', align = 'left', weight = 800, font = 'Arial' } = {}) {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.font = `${weight} ${size}px ${font}, sans-serif`;
  ctx.fillText(value, x, y);
}

// ------------------------------------------------------------- item icons --
export function drawItemIcon(ctx, itemId, cx, cy, size, time = 0) {
  const s = size;
  ctx.save();
  ctx.translate(cx, cy);
  switch (itemId) {
    case 'chili': {
      ctx.rotate(-0.5 + Math.sin(time * 4) * 0.06);
      ctx.fillStyle = '#e23b2e';
      ctx.beginPath();
      ctx.moveTo(-s * 0.1, -s * 0.42);
      ctx.quadraticCurveTo(s * 0.52, -s * 0.3, s * 0.34, s * 0.34);
      ctx.quadraticCurveTo(s * 0.22, s * 0.52, -s * 0.02, s * 0.46);
      ctx.quadraticCurveTo(s * 0.24, s * 0.05, -s * 0.24, -s * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.ellipse(s * 0.12, -s * 0.12, s * 0.09, s * 0.2, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a8558';
      ctx.beginPath();
      ctx.ellipse(-s * 0.14, -s * 0.4, s * 0.2, s * 0.1, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e7d4f';
      ctx.lineWidth = s * 0.07;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-s * 0.14, -s * 0.44);
      ctx.quadraticCurveTo(-s * 0.3, -s * 0.62, -s * 0.12, -s * 0.68);
      ctx.stroke();
      // Little flame licking off the tip.
      ctx.fillStyle = '#f28c28';
      ctx.beginPath();
      ctx.moveTo(-s * 0.02, s * 0.48);
      ctx.quadraticCurveTo(s * 0.3, s * 0.62, s * 0.16, s * 0.82);
      ctx.quadraticCurveTo(s * 0.02, s * 0.66, -s * 0.12, s * 0.66);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'bubble': {
      const grad = ctx.createRadialGradient(-s * 0.2, -s * 0.25, s * 0.1, 0, 0, s * 0.62);
      grad.addColorStop(0, 'rgba(220,245,255,0.95)');
      grad.addColorStop(0.55, 'rgba(94,200,232,0.45)');
      grad.addColorStop(1, 'rgba(46,127,216,0.55)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(200,240,255,0.95)';
      ctx.lineWidth = s * 0.045;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(-s * 0.24, -s * 0.3, s * 0.16, s * 0.08, -0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s * 0.26, s * 0.3, s * 0.07, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'peel': {
      ctx.fillStyle = '#f2c531';
      for (const dir of [-1, -0.35, 0.35, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, s * 0.34);
        ctx.quadraticCurveTo(dir * s * 0.5, -s * 0.28, dir * s * 0.64, s * 0.22);
        ctx.quadraticCurveTo(dir * s * 0.34, s * 0.16, 0, s * 0.22);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#d8a812';
      ctx.beginPath();
      ctx.ellipse(0, s * 0.2, s * 0.19, s * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a5a2b';
      ctx.lineWidth = s * 0.07;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, s * 0.1);
      ctx.quadraticCurveTo(s * 0.04, -s * 0.2, s * 0.18, -s * 0.34);
      ctx.stroke();
      break;
    }
    case 'plane': {
      ctx.rotate(-0.35);
      ctx.fillStyle = '#fff6e3';
      ctx.beginPath();
      ctx.moveTo(s * 0.66, -s * 0.5);
      ctx.lineTo(-s * 0.6, s * 0.34);
      ctx.lineTo(-s * 0.16, s * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8dcc2';
      ctx.beginPath();
      ctx.moveTo(s * 0.66, -s * 0.5);
      ctx.lineTo(-s * 0.16, s * 0.1);
      ctx.lineTo(s * 0.08, s * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d8402e';
      ctx.beginPath();
      ctx.moveTo(s * 0.18, -s * 0.16);
      ctx.lineTo(-s * 0.3, s * 0.2);
      ctx.lineTo(-s * 0.16, s * 0.3);
      ctx.lineTo(s * 0.3, -s * 0.04);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'star': {
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.85);
      glow.addColorStop(0, 'rgba(255,215,106,0.75)');
      glow.addColorStop(1, 'rgba(255,215,106,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-s * 0.85, -s * 0.85, s * 1.7, s * 1.7);
      ctx.rotate(Math.sin(time * 3) * 0.18);
      drawStar(ctx, 0, 0, s * 0.62, '#ffd76a');
      drawStar(ctx, 0, 0, s * 0.4, '#ffb347');
      ctx.fillStyle = '#1d1a2e';
      ctx.beginPath();
      ctx.arc(-s * 0.13, -s * 0.05, s * 0.045, 0, Math.PI * 2);
      ctx.arc(s * 0.13, -s * 0.05, s * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1d1a2e';
      ctx.lineWidth = s * 0.04;
      ctx.beginPath();
      ctx.arc(0, s * 0.05, s * 0.14, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

// ------------------------------------------------------------------- HUD ---
export function drawHud(ctx, state) {
  const player = state.player;
  drawPositionAndLap(ctx, state);
  drawClock(ctx, state);
  drawMinimap(ctx, state);
  drawStandings(ctx, state);
  drawItemSlot(ctx, state);
  drawSpeedometer(ctx, state);
  if (player.drifting || player.driftCharge > 0) drawDriftMeter(ctx, state);
  if (state.message && state.message.timer > 0) drawAnnouncement(ctx, state);
  if (state.mode === 'countdown') drawCountdown(ctx, state);
  if (state.mode === 'finished') drawResults(ctx, state);
  if (state.paused) drawPause(ctx, state);
  if (state.showHelp) drawHelp(ctx);
}

function drawPositionAndLap(ctx, state) {
  const player = state.player;
  panel(ctx, 22, 20, 308, 104);
  const place = player.place;
  const placeColor = place === 1 ? '#ffd76a' : place <= 3 ? '#ffb347' : '#fff6e3';
  text(ctx, ordinal(place), 44, 60, { size: 54, color: placeColor, weight: 900, font: '"Arial Black", Arial' });
  const placeWidth = ctx.measureText(ordinal(place)).width;
  text(ctx, `/ ${RACE.racers}`, 50 + placeWidth, 72, { size: 21, color: 'rgba(255,246,227,0.75)' });
  text(ctx, 'POSITION', 46, 104, { size: 13, color: 'rgba(255,246,227,0.7)', weight: 700 });

  const lap = clamp(player.lap, 1, RACE.laps);
  text(ctx, `LAP ${lap}/${RACE.laps}`, 314, 50, { size: 30, color: '#fff6e3', align: 'right', weight: 900, font: '"Arial Black", Arial' });
  // Lap progress pips.
  for (let i = 0; i < RACE.laps; i++) {
    ctx.fillStyle = i < lap - 1 ? '#ffd76a' : i === lap - 1 ? '#f28c28' : 'rgba(255,246,227,0.25)';
    ctx.beginPath();
    ctx.roundRect(232 + i * 30, 78, 24, 9, 4);
    ctx.fill();
  }
  if (lap === RACE.laps && state.mode === 'race') {
    text(ctx, 'FINAL LAP', 314, 104, { size: 13, color: '#ffd76a', align: 'right', weight: 900 });
  }
}

function drawClock(ctx, state) {
  panel(ctx, W / 2 - 118, 20, 236, 64);
  text(ctx, formatTime(state.raceTime), W / 2, 46, { size: 34, align: 'center', weight: 900, font: '"Arial Black", Arial' });
  const best = state.bestLap ? `BEST LAP ${formatTime(state.bestLap)}` : 'LANTERN BAY GP';
  text(ctx, best, W / 2, 72, { size: 12.5, align: 'center', color: 'rgba(255,246,227,0.72)', weight: 700 });
}

function drawMinimap(ctx, state) {
  const boxW = 196;
  const boxH = 168;
  const x = W - boxW - 22;
  const y = 20;
  panel(ctx, x, y, boxW, boxH);
  text(ctx, 'LANTERN BAY', x + boxW / 2, y + 17, { size: 12, align: 'center', color: 'rgba(255,246,227,0.75)', weight: 900 });

  const pad = 22;
  const mapX = x + pad;
  const mapY = y + 30;
  const mapW = boxW - pad * 2;
  const mapH = boxH - 52;
  const toScreen = (p) => [mapX + p.x * mapW, mapY + p.y * mapH];

  // Track ribbon: dark casing, pale core, chequer tick at the line.
  const points = TRACK.minimap;
  for (const [width, color] of [[9, 'rgba(29,26,46,0.9)'], [5.5, '#f4ead8']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((p, i) => {
      const [sx, sy] = toScreen(p);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.stroke();
  }
  const startPoint = points[TRACK.startSegment];
  const [stx, sty] = toScreen(startPoint);
  ctx.fillStyle = '#1d1a2e';
  ctx.fillRect(stx - 5, sty - 5, 10, 10);
  ctx.fillStyle = '#fff6e3';
  ctx.fillRect(stx - 5, sty - 5, 5, 5);
  ctx.fillRect(stx, sty, 5, 5);

  // Every racer as a coloured dot; the player gets a white ring.
  for (const racer of state.racers) {
    const frac = ((racer.progress % TRACK.length) + TRACK.length) % TRACK.length / TRACK.length;
    const idx = Math.floor(((TRACK.startSegment / TRACK.totalSegments) + frac) % 1 * points.length);
    const [sx, sy] = toScreen(points[idx]);
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.arc(sx, sy, racer.isPlayer ? 6 : 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = racer.isPlayer ? '#fff6e3' : 'rgba(29,26,46,0.8)';
    ctx.lineWidth = racer.isPlayer ? 2.4 : 1.2;
    ctx.stroke();
  }
}

function drawStandings(ctx, state) {
  const x = W - 218;
  const y = 200;
  const rowH = 25;
  panel(ctx, x, y, 196, rowH * 8 + 16, 12);
  const ordered = [...state.racers].sort((a, b) => a.place - b.place);
  ordered.forEach((racer, i) => {
    const ry = y + 20 + i * rowH;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255,215,106,0.2)';
      ctx.beginPath();
      ctx.roundRect(x + 6, ry - 11, 184, 22, 8);
      ctx.fill();
    }
    text(ctx, `${racer.place}`, x + 18, ry, { size: 15, weight: 900, color: racer.place === 1 ? '#ffd76a' : '#fff6e3' });
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.roundRect(x + 38, ry - 7, 16, 14, 4);
    ctx.fill();
    text(ctx, racer.name, x + 62, ry, { size: 14.5, weight: racer.isPlayer ? 900 : 700 });
    const gap = racer.progress - state.player.progress;
    const gapText = racer.isPlayer ? '—' : `${gap >= 0 ? '+' : ''}${(gap / 1000).toFixed(1)}`;
    text(ctx, gapText, x + 182, ry, { size: 12.5, align: 'right', color: 'rgba(255,246,227,0.7)', weight: 700 });
  });
}

function drawItemSlot(ctx, state) {
  const player = state.player;
  const x = 22;
  const y = H - 138;
  const size = 116;
  panel(ctx, x, y, size, size, 18);
  // Corner screws for a toy-like frame.
  ctx.fillStyle = 'rgba(255,215,106,0.8)';
  for (const [cx, cy] of [[x + 12, y + 12], [x + size - 12, y + 12], [x + 12, y + size - 12], [x + size - 12, y + size - 12]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (player.item) {
    const def = ITEM_DEFS[player.item];
    const pulse = 1 + Math.sin(state.time * 5) * 0.045;
    drawItemIcon(ctx, player.item, x + size / 2, y + size / 2 - 8, 62 * pulse, state.time);
    text(ctx, def.name.toUpperCase(), x + size / 2, y + size - 17, { size: 12.5, align: 'center', weight: 900, color: '#ffd76a' });
  } else {
    ctx.strokeStyle = 'rgba(255,246,227,0.28)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.roundRect(x + 18, y + 18, size - 36, size - 52, 12);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, 'NO ITEM', x + size / 2, y + size - 17, { size: 12.5, align: 'center', weight: 900, color: 'rgba(255,246,227,0.55)' });
  }
  text(ctx, 'ITEM  [E]', x + size / 2, y - 14, { size: 12, align: 'center', weight: 900, color: 'rgba(255,246,227,0.8)' });

  // Active status chips beside the slot.
  const chips = [];
  if (player.shieldTimer > 0) chips.push(['bubble', `SHIELD ${player.shieldTimer.toFixed(0)}s`, '#5ec8e8']);
  if (player.starTimer > 0) chips.push(['star', `COMET ${player.starTimer.toFixed(0)}s`, '#ffd76a']);
  if (player.boostTimer > 0) chips.push(['chili', 'BOOST!', '#f28c28']);
  chips.forEach(([icon, label, color], i) => {
    const cy = y + 16 + i * 38;
    panel(ctx, x + size + 12, cy - 16, 138, 32, 10);
    drawItemIcon(ctx, icon, x + size + 32, cy, 26, state.time);
    text(ctx, label, x + size + 52, cy, { size: 13.5, weight: 900, color });
  });
}

function drawSpeedometer(ctx, state) {
  const player = state.player;
  const cx = W - 112;
  const cy = H - 96;
  const radius = 78;
  panel(ctx, cx - 92, cy - 92, 184, 184, 92);
  const startAngle = Math.PI * 0.78;
  const endAngle = Math.PI * 2.22;
  const frac = clamp(player.speed / (RACE.maxSpeed * 1.38), 0, 1);
  // Dial ticks.
  for (let i = 0; i <= 10; i++) {
    const angle = startAngle + (endAngle - startAngle) * (i / 10);
    const inner = radius - (i % 5 === 0 ? 16 : 10);
    ctx.strokeStyle = i >= 8 ? '#e85d3f' : 'rgba(255,246,227,0.75)';
    ctx.lineWidth = i % 5 === 0 ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.stroke();
  }
  // Speed arc.
  const arcGrad = ctx.createLinearGradient(cx - radius, cy, cx + radius, cy);
  arcGrad.addColorStop(0, '#1fa8a0');
  arcGrad.addColorStop(0.6, '#ffd76a');
  arcGrad.addColorStop(1, '#e23b2e');
  ctx.strokeStyle = arcGrad;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 24, startAngle, startAngle + (endAngle - startAngle) * frac);
  ctx.stroke();
  // Needle.
  const needleAngle = startAngle + (endAngle - startAngle) * frac;
  ctx.strokeStyle = '#fff6e3';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needleAngle) * 12, cy - Math.sin(needleAngle) * 12);
  ctx.lineTo(cx + Math.cos(needleAngle) * (radius - 30), cy + Math.sin(needleAngle) * (radius - 30));
  ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();
  const kmh = Math.round((player.speed / RACE.maxSpeed) * 168);
  text(ctx, `${kmh}`, cx, cy + 40, { size: 34, align: 'center', weight: 900, font: '"Arial Black", Arial', color: player.boostTimer > 0 ? '#ffd76a' : '#fff6e3' });
  text(ctx, 'km/h', cx, cy + 64, { size: 13, align: 'center', color: 'rgba(255,246,227,0.7)', weight: 700 });
}

function drawDriftMeter(ctx, state) {
  const player = state.player;
  const w = 300;
  const x = W / 2 - w / 2;
  const y = H - 52;
  panel(ctx, x, y, w, 34, 12);
  const tier = player.driftTier;
  const next = DRIFT_TIERS[Math.min(tier + 1, DRIFT_TIERS.length - 1)];
  const frac = clamp(player.driftCharge / DRIFT_TIERS[DRIFT_TIERS.length - 1].seconds, 0, 1);
  const color = tier >= 0 ? DRIFT_TIERS[tier].color : '#ffe9b0';
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 20, (w - 12) * frac, 8, 4);
  ctx.fill();
  // Tier notches.
  ctx.fillStyle = 'rgba(29,26,46,0.8)';
  for (const t of DRIFT_TIERS) {
    const nx = x + 6 + (w - 12) * (t.seconds / DRIFT_TIERS[DRIFT_TIERS.length - 1].seconds);
    ctx.fillRect(nx - 1, y + 18, 2, 12);
  }
  const label = tier >= 0
    ? `DRIFT ${DRIFT_TIERS[tier].label} — RELEASE FOR BOOST!`
    : 'DRIFTING… HOLD TO CHARGE';
  text(ctx, label, W / 2, y + 11, { size: 13, align: 'center', weight: 900, color });
  void next;
}

function drawAnnouncement(ctx, state) {
  const msg = state.message;
  const age = msg.duration - msg.timer;
  const pop = age < 0.18 ? 0.7 + (age / 0.18) * 0.3 : 1;
  const fade = msg.timer < 0.3 ? msg.timer / 0.3 : 1;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(W / 2, msg.size === 'small' ? 148 : 158);
  ctx.scale(pop, pop);
  const size = msg.size === 'small' ? 34 : 64;
  ctx.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.16;
  ctx.strokeStyle = 'rgba(29,26,46,0.9)';
  ctx.strokeText(msg.text, 0, 0);
  const grad = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
  grad.addColorStop(0, '#fff6e3');
  grad.addColorStop(1, '#ffb347');
  ctx.fillStyle = grad;
  ctx.fillText(msg.text, 0, 0);
  ctx.restore();
}

function drawCountdown(ctx, state) {
  const t = state.countdownTimer; // counts down from 3.4
  let label = '';
  let color = '#fff6e3';
  if (t > 2.4) { label = '3'; color = '#e85d3f'; }
  else if (t > 1.4) { label = '2'; color = '#f28c28'; }
  else if (t > 0.4) { label = '1'; color = '#ffd76a'; }
  else { label = 'GO!'; color = '#3f9e4d'; }
  const within = 1 - ((t - 0.4) % 1);
  const scale = label === 'GO!' ? 1.15 : 1.25 - within * 0.25;
  ctx.save();
  ctx.translate(W / 2, 338);
  ctx.scale(scale, scale);
  ctx.font = '900 112px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 20;
  ctx.strokeStyle = 'rgba(29,26,46,0.92)';
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = color;
  ctx.fillText(label, 0, 0);
  ctx.restore();
  // Start lights.
  const lit = t > 2.4 ? 1 : t > 1.4 ? 2 : t > 0.4 ? 3 : 0;
  panel(ctx, W / 2 - 86, 118, 172, 46, 23);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = label === 'GO!' ? '#3f9e4d' : i < lit ? '#e23b2e' : 'rgba(255,246,227,0.18)';
    ctx.beginPath();
    ctx.arc(W / 2 - 48 + i * 48, 141, 15, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawResults(ctx, state) {
  const w = 560;
  const h = 470;
  const x = W / 2 - w / 2;
  const y = 118;
  ctx.fillStyle = 'rgba(29,26,46,0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(29,26,46,0.92)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const place = state.player.place;
  const headline = place === 1 ? 'YOU WIN THE BAY!' : `FINISHED ${ordinal(place).toUpperCase()}`;
  text(ctx, headline, W / 2, y + 46, { size: 40, align: 'center', weight: 900, font: '"Arial Black", Arial', color: place === 1 ? '#ffd76a' : '#fff6e3' });
  text(ctx, 'LANTERN BAY GRAND PRIX · 3 LAPS', W / 2, y + 80, { size: 13, align: 'center', color: 'rgba(255,246,227,0.7)', weight: 900 });

  const ordered = [...state.racers].sort((a, b) => a.place - b.place);
  ordered.forEach((racer, i) => {
    const ry = y + 122 + i * 36;
    if (racer.isPlayer) {
      ctx.fillStyle = 'rgba(255,215,106,0.22)';
      ctx.beginPath();
      ctx.roundRect(x + 22, ry - 16, w - 44, 32, 10);
      ctx.fill();
    }
    text(ctx, ordinal(racer.place), x + 64, ry, { size: 19, weight: 900, align: 'right', color: racer.place === 1 ? '#ffd76a' : '#fff6e3' });
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.roundRect(x + 82, ry - 10, 30, 20, 6);
    ctx.fill();
    ctx.fillStyle = racer.accent;
    ctx.fillRect(x + 82, ry - 3, 30, 5);
    text(ctx, racer.name, x + 128, ry, { size: 19, weight: racer.isPlayer ? 900 : 700 });
    const timeText = racer.finishTime != null ? formatTime(racer.finishTime) : 'DNF';
    text(ctx, timeText, x + w - 44, ry, { size: 17, align: 'right', weight: 800, color: 'rgba(255,246,227,0.85)' });
  });

  const lapLine = state.lapTimes.length
    ? `YOUR LAPS  ${state.lapTimes.map(formatTime).join('   ·   ')}`
    : '';
  text(ctx, lapLine, W / 2, y + h - 58, { size: 14.5, align: 'center', weight: 800, color: '#ffd76a' });
  text(ctx, 'Press ENTER or click RACE AGAIN for another Grand Prix', W / 2, y + h - 28, { size: 14, align: 'center', color: 'rgba(255,246,227,0.8)', weight: 700 });
}

function drawPause(ctx, state) {
  ctx.fillStyle = 'rgba(29,26,46,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 230, H / 2 - 150, 460, 300, 22);
  text(ctx, 'PAUSED', W / 2, H / 2 - 104, { size: 44, align: 'center', weight: 900, font: '"Arial Black", Arial', color: '#ffd76a' });
  CONTROLS_TEXT.forEach(([action, keys], i) => {
    const ry = H / 2 - 52 + i * 30;
    text(ctx, action, W / 2 - 190, ry, { size: 16, weight: 700 });
    text(ctx, keys, W / 2 + 190, ry, { size: 16, align: 'right', weight: 900, color: '#ffd76a' });
  });
  text(ctx, 'P / Esc to resume', W / 2, H / 2 + 122, { size: 14, align: 'center', color: 'rgba(255,246,227,0.75)', weight: 700 });
  void state;
}

function drawHelp(ctx) {
  panel(ctx, W / 2 - 250, 150, 500, 330, 22);
  text(ctx, 'HOW TO RACE', W / 2, 192, { size: 32, align: 'center', weight: 900, font: '"Arial Black", Arial', color: '#ffd76a' });
  const lines = [
    'Finish 3 laps of Lantern Bay before your seven rivals.',
    'Grab the glowing ? boxes for chili boosts, bubble shields,',
    'slip peels, homing paper planes and comet stars.',
    'Hold SPACE while steering to drift; release for a boost —',
    'blue, orange and purple sparks mean bigger boosts.',
    'The sandy shore cut inside the fast right-hander is a real',
    'shortcut, but it is narrow and guarded by barrels.',
    'Time the accelerator at GO for a rocket start!',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, W / 2, 238 + i * 27, { size: 16.5, align: 'center', weight: 600 });
  });
  text(ctx, 'H to close', W / 2, 458, { size: 13, align: 'center', color: 'rgba(255,246,227,0.7)', weight: 700 });
}

// Title lettering drawn over the live attract scene.
export function drawTitle(ctx, state) {
  ctx.save();
  const bob = Math.sin(state.time * 1.6) * 5;
  ctx.translate(W / 2, 158 + bob);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 92px "Arial Black", Arial, sans-serif';
  ctx.lineWidth = 18;
  ctx.strokeStyle = 'rgba(29,26,46,0.92)';
  ctx.strokeText('LANTERN BAY', 0, 0);
  const grad = ctx.createLinearGradient(0, -46, 0, 46);
  grad.addColorStop(0, '#fff6e3');
  grad.addColorStop(0.55, '#ffb347');
  grad.addColorStop(1, '#e2603f');
  ctx.fillStyle = grad;
  ctx.fillText('LANTERN BAY', 0, 0);
  ctx.font = '900 44px "Arial Black", Arial, sans-serif';
  ctx.lineWidth = 11;
  ctx.strokeText('GRAND PRIX', 0, 74);
  ctx.fillStyle = '#5ec8e8';
  ctx.fillText('GRAND PRIX', 0, 74);
  ctx.font = '700 21px Arial, sans-serif';
  ctx.fillStyle = '#fff6e3';
  ctx.lineWidth = 6;
  const sub = '灯塔湾大奖赛 · 8 karts · 3 laps · one sunset';
  ctx.strokeText(sub, 0, 122);
  ctx.fillText(sub, 0, 122);
  ctx.restore();

  // Item legend along the bottom so the tools read before the start.
  const items = Object.values(ITEM_DEFS);
  const totalW = items.length * 168;
  let ix = W / 2 - totalW / 2 + 84;
  for (const def of items) {
    panel(ctx, ix - 78, H - 104, 156, 82, 14);
    drawItemIcon(ctx, def.id, ix - 44, H - 63, 44, state.time);
    text(ctx, def.name, ix + 68, H - 74, { size: 12.5, align: 'right', weight: 900, color: '#ffd76a' });
    ctx.font = '600 11px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,246,227,0.78)';
    ctx.textAlign = 'right';
    const words = def.blurb.split(' ');
    let line = '';
    let ly = H - 52;
    for (const word of words) {
      if (ctx.measureText(`${line} ${word}`).width > 88 && line) {
        ctx.fillText(line, ix + 66, ly);
        ly += 14;
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) ctx.fillText(line, ix + 66, ly);
    ix += 168;
  }
}

export { shade };
