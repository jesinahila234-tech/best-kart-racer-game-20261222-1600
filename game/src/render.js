// Pseudo-3D renderer: the track is projected segment by segment (the
// classic OutRun-style road), with a procedural sunset sky, sea on the left,
// grass on the right, and every kart, sign and palm drawn in canvas paths.
// No images are loaded; a screenshot is always the real game.

import { PALETTE, RACE, ROAD, VIEW, clamp, lerp } from './config.js';
import { TRACK } from './track.js';

const W = VIEW.width;
const H = VIEW.height;

// Sprite footprint in world units (width, height). Screen size comes from
// the segment projection, so a palm is the same palm near or far.
const SPRITE_SIZE = {
  palm: [1150, 1500],
  pine: [950, 1450],
  lantern: [300, 1150],
  billboard: [1900, 1050],
  grandstand: [2600, 1250],
  lighthouse: [1100, 2600],
  boat: [1300, 1150],
  umbrella: [950, 720],
  rock: [800, 520],
  barrel: [430, 560],
  cone: [300, 430],
  arrowLeft: [620, 700],
  arrowRight: [620, 700],
  crabSign: [700, 820],
  shortcutSign: [900, 820],
  gantry: [5600, 1900],
};

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// ---------------------------------------------------------------- sky ------
function drawSky(ctx, state) {
  const horizon = H * 0.42;
  const grad = ctx.createLinearGradient(0, 0, 0, horizon * 1.25);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.42, PALETTE.skyMid);
  grad.addColorStop(0.78, PALETTE.skyLow);
  grad.addColorStop(1, PALETTE.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Early stars in the purple part of the sky.
  ctx.fillStyle = 'rgba(255,246,227,0.75)';
  for (let i = 0; i < 46; i++) {
    const sx = ((i * 173.3 + state.skyOffset * 12) % W + W) % W;
    const sy = (i * 61.7) % (horizon * 0.5);
    const tw = 0.5 + 0.5 * Math.sin(state.time * 2 + i);
    ctx.globalAlpha = 0.25 + tw * 0.55;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // The sun, low over the sea, drifting against the curves.
  const sunX = W * 0.30 + Math.sin(state.skyOffset * 0.6) * 60;
  const sunY = horizon - 46;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
  glow.addColorStop(0, 'rgba(255,215,106,0.95)');
  glow.addColorStop(0.25, 'rgba(255,160,80,0.55)');
  glow.addColorStop(1, 'rgba(255,120,70,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
  ctx.fill();
  // Sunset banding across the sun disc.
  ctx.fillStyle = 'rgba(226,96,63,0.55)';
  ctx.fillRect(sunX - 54, sunY + 16, 108, 5);
  ctx.fillRect(sunX - 54, sunY + 30, 108, 7);

  drawClouds(ctx, state, horizon);
  drawHeadland(ctx, state, horizon);

  // Distant sea band; the segment ground paints over the near part.
  const sea = ctx.createLinearGradient(0, horizon, 0, H);
  sea.addColorStop(0, '#e8835a');
  sea.addColorStop(0.18, PALETTE.seaLight);
  sea.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, W, H - horizon);
  // Sun glitter path on the water.
  ctx.fillStyle = 'rgba(255,215,106,0.5)';
  for (let i = 0; i < 26; i++) {
    const gy = horizon + 8 + i * 7;
    const gw = 26 + i * 5 + Math.sin(state.time * 3 + i * 1.7) * 14;
    ctx.globalAlpha = Math.max(0, 0.55 - i * 0.02);
    ctx.fillRect(sunX - gw / 2, gy, gw, 2.5);
  }
  ctx.globalAlpha = 1;

  // Gulls wheeling over the bay.
  ctx.strokeStyle = 'rgba(29,26,46,0.8)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 5; i++) {
    const gx = ((i * 291 + state.time * (14 + i * 3)) % (W + 120)) - 60;
    const gy = 90 + i * 34 + Math.sin(state.time * 1.6 + i * 2) * 9;
    const flap = Math.sin(state.time * 7 + i * 1.9) * 6;
    ctx.beginPath();
    ctx.moveTo(gx - 13, gy + flap);
    ctx.quadraticCurveTo(gx - 4, gy - 5, gx, gy);
    ctx.quadraticCurveTo(gx + 4, gy - 5, gx + 13, gy + flap);
    ctx.stroke();
  }
}

function drawClouds(ctx, state, horizon) {
  const clouds = [
    { x: 0.12, y: 0.16, s: 1.25, c: 'rgba(122,59,120,0.75)' },
    { x: 0.52, y: 0.10, s: 0.9, c: 'rgba(90,50,110,0.7)' },
    { x: 0.78, y: 0.22, s: 1.5, c: 'rgba(226,96,63,0.55)' },
    { x: 0.34, y: 0.30, s: 0.75, c: 'rgba(255,179,71,0.5)' },
    { x: 0.92, y: 0.08, s: 0.8, c: 'rgba(70,45,105,0.7)' },
  ];
  for (const cloud of clouds) {
    const cx = (((cloud.x * W - state.skyOffset * 46 * cloud.s) % (W + 420)) + W + 420) % (W + 420) - 210;
    const cy = cloud.y * horizon * 1.6;
    const s = cloud.s * 54;
    ctx.fillStyle = cloud.c;
    ctx.beginPath();
    ctx.ellipse(cx, cy, s * 1.9, s * 0.42, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - s * 0.9, cy + s * 0.12, s * 1.1, s * 0.32, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + s * 0.95, cy + s * 0.1, s * 1.2, s * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHeadland(ctx, state, horizon) {
  const off = (state.skyOffset * 90) % 1600;
  ctx.fillStyle = 'rgba(58,42,96,0.92)';
  ctx.beginPath();
  ctx.moveTo(-80 - off * 0.2, horizon + 2);
  ctx.quadraticCurveTo(W * 0.16 - off * 0.2, horizon - 118, W * 0.34 - off * 0.2, horizon - 34);
  ctx.quadraticCurveTo(W * 0.44 - off * 0.2, horizon - 8, W * 0.55 - off * 0.2, horizon + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(43,42,99,0.95)';
  ctx.beginPath();
  ctx.moveTo(W * 0.58 + off * 0.12, horizon + 2);
  ctx.quadraticCurveTo(W * 0.78 + off * 0.12, horizon - 86, W * 0.97 + off * 0.12, horizon - 22);
  ctx.lineTo(W + 80, horizon + 2);
  ctx.closePath();
  ctx.fill();
  // Tiny distant lighthouse silhouette with a sweeping beam.
  const lx = W * 0.205 - off * 0.2;
  const ly = horizon - 96;
  ctx.fillStyle = '#241f47';
  ctx.fillRect(lx - 5, ly, 10, 44);
  ctx.fillRect(lx - 8, ly - 8, 16, 9);
  const beamAngle = Math.sin(state.time * 0.55) * 0.5;
  const beamGrad = ctx.createLinearGradient(lx, ly - 4, lx + Math.cos(beamAngle) * 340, ly - 4 + Math.sin(beamAngle) * 90);
  beamGrad.addColorStop(0, 'rgba(255,230,160,0.5)');
  beamGrad.addColorStop(1, 'rgba(255,230,160,0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(lx, ly - 4);
  ctx.lineTo(lx + Math.cos(beamAngle - 0.07) * 340, ly - 4 + Math.sin(beamAngle - 0.07) * 340);
  ctx.lineTo(lx + Math.cos(beamAngle + 0.07) * 340, ly - 4 + Math.sin(beamAngle + 0.07) * 340);
  ctx.closePath();
  ctx.fill();
}

// ---------------------------------------------------------------- road -----
function projectSegment(seg, camX, camY, camZ, absZ) {
  const relZ1 = absZ - camZ;
  const relZ2 = absZ + ROAD.segmentLength - camZ;
  const scale1 = ROAD.cameraDepth / Math.max(1, relZ1);
  const scale2 = ROAD.cameraDepth / Math.max(1, relZ2);
  return {
    x1: W / 2 + scale1 * (0 - camX) * (W / 2),
    y1: H / 2 - scale1 * (seg.y1 - camY) * (H / 2),
    w1: scale1 * ROAD.roadWidth * (W / 2),
    x2: W / 2 + scale2 * (0 - camX) * (W / 2),
    y2: H / 2 - scale2 * (seg.y2 - camY) * (H / 2),
    w2: scale2 * ROAD.roadWidth * (W / 2),
    relZ1,
    clip: H,
    fog: 0,
    visible: false,
  };
}

function drawSegmentGround(ctx, seg, r) {
  const alt = Math.floor(seg.index / ROAD.rumbleLength) % 2 === 0;
  const { x1, y1, w1, x2, y2, w2 } = r;

  // Sea and sand on the left, grass on the right: the coast is the track.
  polygon(ctx, 0, y1, x1 - w1 * 1.22, y1, x2 - w2 * 1.22, y2, 0, y2,
    alt ? PALETTE.seaLight : '#257d99');
  polygon(ctx, x1 - w1 * 1.22, y1, x1 - w1 * 1.02, y1, x2 - w2 * 1.02, y2, x2 - w2 * 1.22, y2,
    alt ? PALETTE.sand : PALETTE.sandDark);
  // Foam line where the sea meets the sand.
  polygon(ctx, x1 - w1 * 1.26, y1, x1 - w1 * 1.22, y1, x2 - w2 * 1.22, y2, x2 - w2 * 1.26, y2,
    'rgba(255,246,227,0.85)');
  polygon(ctx, x1 + w1 * 1.02, y1, W, y1, W, y2, x2 + w2 * 1.02, y2,
    alt ? PALETTE.grass : PALETTE.grassDark);

  // The shore cut: a pale sandy strip inside the right kerb.
  if (seg.shortcut) {
    polygon(ctx, x1 + w1 * 1.04, y1, x1 + w1 * 2.0, y1, x2 + w2 * 2.0, y2, x2 + w2 * 1.04, y2,
      alt ? '#f0cd8a' : '#e4ba72');
    polygon(ctx, x1 + w1 * 1.98, y1, x1 + w1 * 2.04, y1, x2 + w2 * 2.04, y2, x2 + w2 * 1.98, y2,
      PALETTE.kerbRed);
  }

  // Kerbs.
  const kerb = alt ? PALETTE.kerbRed : PALETTE.kerbWhite;
  polygon(ctx, x1 - w1 * 1.14, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 * 1.14, y2, kerb);
  polygon(ctx, x1 + w1, y1, x1 + w1 * 1.14, y1, x2 + w2 * 1.14, y2, x2 + w2, y2, kerb);

  // Tarmac.
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2,
    alt ? PALETTE.road : PALETTE.roadDark);

  // Edge lines and dashed lane markers.
  const edge = Math.max(1, w1 * 0.022);
  polygon(ctx, x1 - w1 * 0.97, y1, x1 - w1 * 0.97 + edge, y1, x2 - w2 * 0.97 + edge * (w2 / w1), y2, x2 - w2 * 0.97, y2, '#f4ead8');
  polygon(ctx, x1 + w1 * 0.97 - edge, y1, x1 + w1 * 0.97, y1, x2 + w2 * 0.97, y2, x2 + w2 * 0.97 - edge * (w2 / w1), y2, '#f4ead8');
  if (alt) {
    for (const laneX of [-0.36, 0.36]) {
      const lw1 = Math.max(1, w1 * 0.03);
      const lw2 = Math.max(1, w2 * 0.03);
      polygon(ctx,
        x1 + w1 * laneX - lw1 / 2, y1, x1 + w1 * laneX + lw1 / 2, y1,
        x2 + w2 * laneX + lw2 / 2, y2, x2 + w2 * laneX - lw2 / 2, y2,
        PALETTE.lane);
    }
  }

  // Start/finish chequers.
  if (seg.index === TRACK.startSegment) {
    const cols = 10;
    for (let c = 0; c < cols; c++) {
      for (let row = 0; row < 2; row++) {
        const t0 = row / 2;
        const t1 = (row + 1) / 2;
        const fx0 = -1 + (c / cols) * 2;
        const fx1 = -1 + ((c + 1) / cols) * 2;
        const ax = lerp(x1, x2, t0) + fx0 * lerp(w1, w2, t0);
        const bx = lerp(x1, x2, t0) + fx1 * lerp(w1, w2, t0);
        const cx = lerp(x1, x2, t1) + fx1 * lerp(w1, w2, t1);
        const dx = lerp(x1, x2, t1) + fx0 * lerp(w1, w2, t1);
        polygon(ctx, ax, lerp(y1, y2, t0), bx, lerp(y1, y2, t0), cx, lerp(y1, y2, t1), dx, lerp(y1, y2, t1),
          (c + row) % 2 === 0 ? '#1d1a2e' : '#fff6e3');
      }
    }
  }
}

// -------------------------------------------------------------- sprites ----
function drawSprite(ctx, state, seg, sprite, centerX, baseY, pxPerWorld) {
  const [worldW, worldH] = SPRITE_SIZE[sprite.type] || [600, 600];
  const w = worldW * pxPerWorld * (sprite.scale || 1);
  const h = worldH * pxPerWorld * (sprite.scale || 1);
  if (w < 2 || centerX < -w || centerX > W + w) return;
  const x = centerX - w / 2;
  const y = baseY - h;

  // Soft contact shadow (the gantry spans the road, so it gets none).
  if (sprite.type !== 'gantry' && sprite.type !== 'boat') {
    ctx.fillStyle = 'rgba(29,26,46,0.28)';
    ctx.beginPath();
    ctx.ellipse(centerX, baseY, w * 0.42, Math.max(2, h * 0.045), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  switch (sprite.type) {
    case 'palm': drawPalm(ctx, centerX, baseY, w, h, seg.index); break;
    case 'pine': drawPine(ctx, centerX, baseY, w, h); break;
    case 'lantern': drawLanternPole(ctx, state, centerX, baseY, w, h, seg.index); break;
    case 'billboard': drawBillboard(ctx, x, y, w, h, sprite.text); break;
    case 'grandstand': drawGrandstand(ctx, x, y, w, h, seg.index); break;
    case 'lighthouse': drawLighthouse(ctx, state, centerX, baseY, w, h); break;
    case 'boat': drawBoat(ctx, state, centerX, baseY, w, h, seg.index); break;
    case 'umbrella': drawUmbrella(ctx, centerX, baseY, w, h, seg.index); break;
    case 'rock': drawRock(ctx, x, y, w, h, seg.index); break;
    case 'barrel': drawBarrel(ctx, x, y, w, h); break;
    case 'cone': drawCone(ctx, centerX, baseY, w, h); break;
    case 'arrowLeft': drawArrowSign(ctx, x, y, w, h, -1); break;
    case 'arrowRight': drawArrowSign(ctx, x, y, w, h, 1); break;
    case 'crabSign': drawCrabSign(ctx, x, y, w, h); break;
    case 'shortcutSign': drawShortcutSign(ctx, x, y, w, h); break;
    case 'gantry': drawGantry(ctx, state, centerX, baseY, pxPerWorld); break;
    default: break;
  }
}

function drawPalm(ctx, cx, baseY, w, h, seed) {
  const lean = (seed % 5 - 2) * w * 0.05 + w * 0.16;
  ctx.strokeStyle = '#7a4a26';
  ctx.lineWidth = Math.max(2, w * 0.055);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.quadraticCurveTo(cx + lean * 0.3, baseY - h * 0.55, cx + lean, baseY - h * 0.88);
  ctx.stroke();
  const topX = cx + lean;
  const topY = baseY - h * 0.88;
  ctx.strokeStyle = '#1e7d4f';
  ctx.lineWidth = Math.max(2, w * 0.045);
  for (let i = 0; i < 7; i++) {
    const angle = -Math.PI * 0.92 + i * (Math.PI * 0.85 / 6);
    const len = w * (0.52 + (i % 3) * 0.08);
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + Math.cos(angle) * len * 0.6, topY + Math.sin(angle) * len * 0.55 - h * 0.06,
      topX + Math.cos(angle) * len, topY + Math.sin(angle) * len * 0.4 + h * 0.13);
    ctx.stroke();
  }
  ctx.fillStyle = '#5e3c1a';
  for (const dx of [-0.05, 0.05, 0]) {
    ctx.beginPath();
    ctx.arc(topX + dx * w, topY + h * 0.035, Math.max(2, w * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPine(ctx, cx, baseY, w, h) {
  ctx.fillStyle = '#5e3c1a';
  ctx.fillRect(cx - w * 0.04, baseY - h * 0.22, w * 0.08, h * 0.22);
  const layers = [
    [0.95, 0.18, '#1c5c40'], [0.78, 0.42, '#22704c'], [0.58, 0.64, '#2a8558'], [0.36, 0.84, '#339a66'],
  ];
  for (const [widthFrac, baseFrac, color] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - w * widthFrac / 2, baseY - h * baseFrac);
    ctx.lineTo(cx + w * widthFrac / 2, baseY - h * baseFrac);
    ctx.lineTo(cx, baseY - h * (baseFrac + 0.3));
    ctx.closePath();
    ctx.fill();
  }
}

function drawLanternPole(ctx, state, cx, baseY, w, h, seed) {
  ctx.strokeStyle = '#33304d';
  ctx.lineWidth = Math.max(2, w * 0.09);
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.lineTo(cx, baseY - h * 0.92);
  ctx.stroke();
  const flicker = 0.85 + 0.15 * Math.sin(state.time * 6 + seed * 1.7);
  const lampY = baseY - h * 0.86;
  const glow = ctx.createRadialGradient(cx, lampY, 2, cx, lampY, w * 1.5);
  glow.addColorStop(0, `rgba(255,190,90,${0.55 * flicker})`);
  glow.addColorStop(1, 'rgba(255,160,70,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - w * 1.5, lampY - w * 1.5, w * 3, w * 3);
  // Paper lantern: ribbed oval, warm core.
  ctx.fillStyle = '#e85d3f';
  ctx.beginPath();
  ctx.ellipse(cx, lampY, w * 0.34, h * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.ellipse(cx, lampY, w * 0.2, h * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,40,30,0.7)';
  ctx.lineWidth = Math.max(1, w * 0.03);
  for (const fx of [-0.18, 0, 0.18]) {
    ctx.beginPath();
    ctx.ellipse(cx, lampY, Math.abs(fx) * w + w * 0.02, h * 0.085, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd76a';
  ctx.fillRect(cx - w * 0.03, lampY + h * 0.085, w * 0.06, h * 0.07);
}

function drawBillboard(ctx, x, y, w, h, text) {
  ctx.fillStyle = '#4a3a2e';
  ctx.fillRect(x + w * 0.16, y + h * 0.62, w * 0.06, h * 0.38);
  ctx.fillRect(x + w * 0.78, y + h * 0.62, w * 0.06, h * 0.38);
  const grad = ctx.createLinearGradient(x, y, x, y + h * 0.68);
  grad.addColorStop(0, '#fff6e3');
  grad.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h * 0.68, h * 0.06);
  ctx.fill();
  ctx.strokeStyle = '#e2603f';
  ctx.lineWidth = Math.max(2, h * 0.035);
  roundRect(ctx, x + h * 0.03, y + h * 0.03, w - h * 0.06, h * 0.62, h * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#2b2a63';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fontSize = h * 0.3;
  ctx.font = `900 ${fontSize}px "Arial Black", Arial, sans-serif`;
  const textWidth = ctx.measureText(text).width;
  if (textWidth > w * 0.88) {
    fontSize *= (w * 0.88) / textWidth;
    ctx.font = `900 ${fontSize}px "Arial Black", Arial, sans-serif`;
  }
  ctx.fillText(text, x + w / 2, y + h * 0.36);
  // Little lantern dots along the top edge.
  ctx.fillStyle = '#e85d3f';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(x + w * (0.08 + i * 0.14), y + h * 0.075, Math.max(1.5, h * 0.028), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGrandstand(ctx, x, y, w, h, seed) {
  // Roof and banner.
  ctx.fillStyle = '#2b2a63';
  polygon(ctx, x - w * 0.04, y + h * 0.16, x + w * 1.04, y + h * 0.16, x + w * 0.94, y, x + w * 0.06, y, '#2b2a63');
  ctx.fillStyle = '#e2603f';
  ctx.fillRect(x, y + h * 0.16, w, h * 0.13);
  ctx.fillStyle = '#fff6e3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${h * 0.1}px "Arial Black", Arial, sans-serif`;
  ctx.fillText('LANTERN BAY', x + w / 2, y + h * 0.225);
  // Tiered seats with a speckled crowd.
  const crowdColors = ['#ffd76a', '#5ec8e8', '#e85d9e', '#fff6e3', '#f28c28', '#3f9e4d'];
  for (let row = 0; row < 5; row++) {
    const rowY = y + h * (0.32 + row * 0.135);
    ctx.fillStyle = row % 2 ? '#5a5578' : '#6b6690';
    ctx.fillRect(x + w * 0.03, rowY, w * 0.94, h * 0.13);
    const heads = 26;
    for (let i = 0; i < heads; i++) {
      const hx = x + w * 0.06 + (i / heads) * w * 0.88;
      const bob = Math.sin(seed + i * 2.3 + row) > 0.4 ? -h * 0.012 : 0;
      ctx.fillStyle = crowdColors[(i * 7 + row * 3 + seed) % crowdColors.length];
      ctx.beginPath();
      ctx.arc(hx, rowY + h * 0.055 + bob, Math.max(1.2, w * 0.011), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#33304d';
  ctx.fillRect(x + w * 0.02, y + h * 0.97, w * 0.96, h * 0.03);
}

function drawLighthouse(ctx, state, cx, baseY, w, h) {
  // Rocky plinth.
  ctx.fillStyle = '#4a4468';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.62, baseY);
  ctx.lineTo(cx - w * 0.3, baseY - h * 0.1);
  ctx.lineTo(cx + w * 0.34, baseY - h * 0.1);
  ctx.lineTo(cx + w * 0.62, baseY);
  ctx.closePath();
  ctx.fill();
  // Tapered striped tower.
  const towerTop = baseY - h * 0.86;
  const stripes = 5;
  for (let i = 0; i < stripes; i++) {
    const t0 = i / stripes;
    const t1 = (i + 1) / stripes;
    const y0 = lerp(baseY - h * 0.08, towerTop, t0);
    const y1 = lerp(baseY - h * 0.08, towerTop, t1);
    const hw0 = lerp(w * 0.3, w * 0.19, t0);
    const hw1 = lerp(w * 0.3, w * 0.19, t1);
    polygon(ctx, cx - hw0, y0, cx + hw0, y0, cx + hw1, y1, cx - hw1, y1,
      i % 2 ? '#fff6e3' : '#d8402e');
  }
  // Gallery, lamp room and cap.
  ctx.fillStyle = '#2b2a63';
  ctx.fillRect(cx - w * 0.27, towerTop - h * 0.025, w * 0.54, h * 0.03);
  const lampY = towerTop - h * 0.075;
  const glow = ctx.createRadialGradient(cx, lampY, 2, cx, lampY, w * 0.9);
  glow.addColorStop(0, 'rgba(255,235,170,0.9)');
  glow.addColorStop(1, 'rgba(255,210,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - w * 0.9, lampY - w * 0.9, w * 1.8, w * 1.8);
  ctx.fillStyle = '#ffd76a';
  ctx.fillRect(cx - w * 0.15, towerTop - h * 0.11, w * 0.3, h * 0.085);
  ctx.strokeStyle = '#2b2a63';
  ctx.lineWidth = Math.max(1.5, w * 0.025);
  ctx.strokeRect(cx - w * 0.15, towerTop - h * 0.11, w * 0.3, h * 0.085);
  ctx.fillStyle = '#2b2a63';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.24, towerTop - h * 0.11);
  ctx.lineTo(cx + w * 0.24, towerTop - h * 0.11);
  ctx.lineTo(cx, towerTop - h * 0.19);
  ctx.closePath();
  ctx.fill();
  // Slow sweeping beam.
  const angle = Math.sin(state.time * 0.5) * 0.65;
  const beam = ctx.createLinearGradient(cx, lampY, cx + Math.cos(angle) * w * 4.4, lampY + Math.sin(angle) * w * 1.6);
  beam.addColorStop(0, 'rgba(255,235,170,0.35)');
  beam.addColorStop(1, 'rgba(255,235,170,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx, lampY);
  ctx.lineTo(cx + Math.cos(angle - 0.06) * w * 4.4, lampY + Math.sin(angle - 0.06) * w * 4.4 * 0.36);
  ctx.lineTo(cx + Math.cos(angle + 0.06) * w * 4.4, lampY + Math.sin(angle + 0.06) * w * 4.4 * 0.36);
  ctx.closePath();
  ctx.fill();
}

function drawBoat(ctx, state, cx, baseY, w, h, seed) {
  const bob = Math.sin(state.time * 1.8 + seed) * h * 0.02;
  const y = baseY + bob;
  ctx.fillStyle = 'rgba(255,246,227,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, y + h * 0.03, w * 0.5, h * 0.045, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a4a2b';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.46, y - h * 0.16);
  ctx.lineTo(cx + w * 0.46, y - h * 0.16);
  ctx.lineTo(cx + w * 0.3, y);
  ctx.lineTo(cx - w * 0.3, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e2603f';
  ctx.fillRect(cx - w * 0.46, y - h * 0.2, w * 0.92, h * 0.045);
  ctx.strokeStyle = '#5e3c1a';
  ctx.lineWidth = Math.max(2, w * 0.025);
  ctx.beginPath();
  ctx.moveTo(cx, y - h * 0.18);
  ctx.lineTo(cx, y - h * 0.92);
  ctx.stroke();
  ctx.fillStyle = '#fff6e3';
  ctx.beginPath();
  ctx.moveTo(cx + w * 0.03, y - h * 0.9);
  ctx.lineTo(cx + w * 0.03, y - h * 0.24);
  ctx.lineTo(cx + w * 0.4, y - h * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.03, y - h * 0.82);
  ctx.lineTo(cx - w * 0.03, y - h * 0.24);
  ctx.lineTo(cx - w * 0.32, y - h * 0.24);
  ctx.closePath();
  ctx.fill();
}

function drawUmbrella(ctx, cx, baseY, w, h, seed) {
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = Math.max(2, w * 0.03);
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.lineTo(cx + w * 0.08, baseY - h * 0.72);
  ctx.stroke();
  const topX = cx + w * 0.08;
  const topY = baseY - h * 0.72;
  const colors = seed % 2 ? ['#e85d9e', '#fff6e3'] : ['#1fa8a0', '#fff6e3'];
  for (let i = 0; i < 6; i++) {
    const a0 = Math.PI + (i / 6) * Math.PI;
    const a1 = Math.PI + ((i + 1) / 6) * Math.PI;
    ctx.fillStyle = colors[i % 2];
    ctx.beginPath();
    ctx.moveTo(topX, topY - h * 0.16);
    ctx.lineTo(topX + Math.cos(a0) * w * 0.5, topY + Math.sin(a0) * h * 0.16);
    ctx.lineTo(topX + Math.cos(a1) * w * 0.5, topY + Math.sin(a1) * h * 0.16);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRock(ctx, x, y, w, h, seed) {
  ctx.fillStyle = '#6b6690';
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x + w * 0.18, y + h * 0.38);
  ctx.lineTo(x + w * 0.48, y + h * 0.12);
  ctx.lineTo(x + w * 0.82, y + h * 0.34);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,246,227,0.28)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.48, y + h * 0.12);
  ctx.lineTo(x + w * 0.82, y + h * 0.34);
  ctx.lineTo(x + w * 0.55, y + h * 0.55);
  ctx.closePath();
  ctx.fill();
  if (seed % 3 === 0) {
    ctx.fillStyle = '#2a8558';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.4, y + h * 0.3, w * 0.16, h * 0.09, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBarrel(ctx, x, y, w, h) {
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#a8642e');
  grad.addColorStop(0.5, '#d08a42');
  grad.addColorStop(1, '#8a4f22');
  ctx.fillStyle = grad;
  roundRect(ctx, x + w * 0.06, y, w * 0.88, h, w * 0.16);
  ctx.fill();
  ctx.fillStyle = '#5e3c1a';
  for (const fy of [0.16, 0.5, 0.84]) ctx.fillRect(x + w * 0.04, y + h * fy, w * 0.92, h * 0.07);
  ctx.fillStyle = '#e8b06a';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h * 0.03, w * 0.42, h * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCone(ctx, cx, baseY, w, h) {
  ctx.fillStyle = '#e2603f';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.34, baseY);
  ctx.lineTo(cx, baseY - h);
  ctx.lineTo(cx + w * 0.34, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff6e3';
  const stripeY = baseY - h * 0.48;
  const stripeHalf = w * 0.34 * 0.52;
  polygon(ctx, cx - stripeHalf, stripeY, cx + stripeHalf, stripeY,
    cx + stripeHalf * 0.72, stripeY - h * 0.2, cx - stripeHalf * 0.72, stripeY - h * 0.2, '#fff6e3');
  ctx.fillStyle = '#c94a30';
  ctx.fillRect(cx - w * 0.46, baseY - h * 0.05, w * 0.92, h * 0.05);
}

function drawArrowSign(ctx, x, y, w, h, dir) {
  ctx.fillStyle = '#4a3a2e';
  ctx.fillRect(x + w * 0.46, y + h * 0.4, w * 0.08, h * 0.6);
  ctx.fillStyle = '#ffd76a';
  roundRect(ctx, x, y, w, h * 0.46, h * 0.06);
  ctx.fill();
  ctx.strokeStyle = '#1d1a2e';
  ctx.lineWidth = Math.max(2, h * 0.03);
  roundRect(ctx, x, y, w, h * 0.46, h * 0.06);
  ctx.stroke();
  ctx.fillStyle = '#d8402e';
  const cy = y + h * 0.23;
  const tipX = dir > 0 ? x + w * 0.82 : x + w * 0.18;
  const tailX = dir > 0 ? x + w * 0.2 : x + w * 0.8;
  ctx.beginPath();
  ctx.moveTo(tipX, cy);
  ctx.lineTo(tipX - dir * w * 0.3, cy - h * 0.15);
  ctx.lineTo(tipX - dir * w * 0.3, cy - h * 0.055);
  ctx.lineTo(tailX, cy - h * 0.055);
  ctx.lineTo(tailX, cy + h * 0.055);
  ctx.lineTo(tipX - dir * w * 0.3, cy + h * 0.055);
  ctx.lineTo(tipX - dir * w * 0.3, cy + h * 0.15);
  ctx.closePath();
  ctx.fill();
}

function drawCrabSign(ctx, x, y, w, h) {
  ctx.fillStyle = '#4a3a2e';
  ctx.fillRect(x + w * 0.46, y + h * 0.52, w * 0.08, h * 0.48);
  ctx.fillStyle = '#fff6e3';
  roundRect(ctx, x, y, w, h * 0.56, h * 0.07);
  ctx.fill();
  ctx.strokeStyle = '#d8402e';
  ctx.lineWidth = Math.max(2, h * 0.035);
  roundRect(ctx, x, y, w, h * 0.56, h * 0.07);
  ctx.stroke();
  // A cheerful crab: body, claws, stalk eyes.
  const cx = x + w / 2;
  const cy = y + h * 0.3;
  ctx.fillStyle = '#e2603f';
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.2, h * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * w * 0.3, cy - h * 0.1, w * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e2603f';
    ctx.lineWidth = Math.max(2, w * 0.035);
    for (let leg = 0; leg < 3; leg++) {
      ctx.beginPath();
      ctx.moveTo(cx + side * w * 0.16, cy + h * 0.04 + leg * h * 0.035);
      ctx.lineTo(cx + side * w * 0.34, cy + h * 0.1 + leg * h * 0.045);
      ctx.stroke();
    }
    ctx.strokeStyle = '#1d1a2e';
    ctx.beginPath();
    ctx.moveTo(cx + side * w * 0.06, cy - h * 0.08);
    ctx.lineTo(cx + side * w * 0.08, cy - h * 0.16);
    ctx.stroke();
    ctx.fillStyle = '#1d1a2e';
    ctx.beginPath();
    ctx.arc(cx + side * w * 0.08, cy - h * 0.17, Math.max(1.5, w * 0.028), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#2b2a63';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${h * 0.09}px "Arial Black", Arial, sans-serif`;
  ctx.fillText('CRAB XING', cx, y + h * 0.49);
}

function drawShortcutSign(ctx, x, y, w, h) {
  ctx.fillStyle = '#4a3a2e';
  ctx.fillRect(x + w * 0.2, y + h * 0.5, w * 0.07, h * 0.5);
  ctx.fillRect(x + w * 0.73, y + h * 0.5, w * 0.07, h * 0.5);
  const grad = ctx.createLinearGradient(x, y, x, y + h * 0.56);
  grad.addColorStop(0, '#1fa8a0');
  grad.addColorStop(1, '#14756f');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h * 0.56, h * 0.07);
  ctx.fill();
  ctx.fillStyle = '#fff6e3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${h * 0.17}px "Arial Black", Arial, sans-serif`;
  ctx.fillText('SHORTCUT', x + w / 2, y + h * 0.19);
  ctx.font = `700 ${h * 0.1}px Arial, sans-serif`;
  ctx.fillText('shore cut →', x + w / 2, y + h * 0.4);
}

function drawGantry(ctx, state, centerX, baseY, pxPerWorld) {
  const halfSpan = ROAD.roadWidth * 1.32 * pxPerWorld;
  const topY = baseY - 1750 * pxPerWorld;
  const postW = Math.max(3, 130 * pxPerWorld);
  // Posts with lantern strings.
  for (const side of [-1, 1]) {
    const px = centerX + side * halfSpan;
    ctx.fillStyle = '#33304d';
    ctx.fillRect(px - postW / 2, topY, postW, baseY - topY);
    ctx.fillStyle = '#e2603f';
    ctx.fillRect(px - postW / 2, topY, postW, Math.max(3, 90 * pxPerWorld));
  }
  // Banner.
  const bannerH = 430 * pxPerWorld;
  const grad = ctx.createLinearGradient(0, topY, 0, topY + bannerH);
  grad.addColorStop(0, '#2b2a63');
  grad.addColorStop(1, '#4a2a6e');
  ctx.fillStyle = grad;
  roundRect(ctx, centerX - halfSpan, topY, halfSpan * 2, bannerH, bannerH * 0.12);
  ctx.fill();
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = Math.max(2, bannerH * 0.045);
  roundRect(ctx, centerX - halfSpan, topY, halfSpan * 2, bannerH, bannerH * 0.12);
  ctx.stroke();
  ctx.fillStyle = '#fff6e3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fontSize = bannerH * 0.42;
  ctx.font = `900 ${fontSize}px "Arial Black", Arial, sans-serif`;
  const label = 'LANTERN BAY GRAND PRIX';
  const tw = ctx.measureText(label).width;
  if (tw > halfSpan * 1.82) {
    fontSize *= (halfSpan * 1.82) / tw;
    ctx.font = `900 ${fontSize}px "Arial Black", Arial, sans-serif`;
  }
  ctx.fillText(label, centerX, topY + bannerH * 0.4);
  // Chequer strip under the title.
  const stripY = topY + bannerH * 0.68;
  const stripH = bannerH * 0.2;
  const cols = 24;
  const colW = (halfSpan * 2) / cols;
  for (let c = 0; c < cols; c++) {
    ctx.fillStyle = c % 2 ? '#1d1a2e' : '#fff6e3';
    ctx.fillRect(centerX - halfSpan + c * colW, stripY, colW + 1, stripH / 2);
    ctx.fillStyle = c % 2 ? '#fff6e3' : '#1d1a2e';
    ctx.fillRect(centerX - halfSpan + c * colW, stripY + stripH / 2, colW + 1, stripH / 2);
  }
  // Hanging lanterns swaying under the banner.
  for (let i = 0; i < 9; i++) {
    const fx = -0.88 + i * 0.22;
    const sway = Math.sin(state.time * 2.2 + i * 1.3) * bannerH * 0.05;
    const lx = centerX + fx * halfSpan + sway;
    const ly = topY + bannerH + bannerH * 0.24;
    ctx.strokeStyle = 'rgba(29,26,46,0.7)';
    ctx.lineWidth = Math.max(1, bannerH * 0.02);
    ctx.beginPath();
    ctx.moveTo(centerX + fx * halfSpan, topY + bannerH);
    ctx.lineTo(lx, ly - bannerH * 0.14);
    ctx.stroke();
    ctx.fillStyle = i % 2 ? '#e85d3f' : '#ffb347';
    ctx.beginPath();
    ctx.ellipse(lx, ly, bannerH * 0.11, bannerH * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,230,170,0.85)';
    ctx.beginPath();
    ctx.ellipse(lx, ly, bannerH * 0.055, bannerH * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- karts ----
export function drawKart(ctx, state, racer, cx, baseY, width, opts = {}) {
  const w = width;
  const h = w * 0.78;
  const topY = baseY - h;
  ctx.save();
  ctx.translate(cx, baseY - h * 0.42);
  if (racer.spinTimer > 0) ctx.rotate(Math.sin(racer.spinAngle) * 0.9);
  else ctx.rotate((racer.lean || 0) * 0.22);
  ctx.translate(-cx, -(baseY - h * 0.42));

  // Shadow.
  ctx.fillStyle = 'rgba(29,26,46,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY - h * 0.015, w * 0.52, h * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();

  const tire = '#26232f';
  const hub = '#d8d2c4';
  // Rear tyres (big, close to camera) and front tyres peeking out.
  for (const side of [-1, 1]) {
    ctx.fillStyle = tire;
    roundRect(ctx, cx + side * w * 0.40 - w * 0.115, baseY - h * 0.34, w * 0.23, h * 0.34, w * 0.07);
    ctx.fill();
    ctx.fillStyle = hub;
    ctx.beginPath();
    ctx.ellipse(cx + side * w * 0.40, baseY - h * 0.17, w * 0.062, h * 0.085, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.ellipse(cx + side * w * 0.40, baseY - h * 0.17, w * 0.03, h * 0.042, 0, 0, Math.PI * 2);
    ctx.fill();
    // Front tyre.
    ctx.fillStyle = tire;
    roundRect(ctx, cx + side * w * 0.335 - w * 0.075, baseY - h * 0.30, w * 0.15, h * 0.24, w * 0.05);
    ctx.fill();
  }

  // Chassis body with a glossy top.
  const bodyGrad = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  bodyGrad.addColorStop(0, shade(racer.color, -34));
  bodyGrad.addColorStop(0.5, racer.color);
  bodyGrad.addColorStop(1, shade(racer.color, -34));
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.42, baseY - h * 0.10);
  ctx.lineTo(cx - w * 0.34, baseY - h * 0.44);
  ctx.quadraticCurveTo(cx, baseY - h * 0.54, cx + w * 0.34, baseY - h * 0.44);
  ctx.lineTo(cx + w * 0.42, baseY - h * 0.10);
  ctx.quadraticCurveTo(cx, baseY - h * 0.02, cx - w * 0.42, baseY - h * 0.10);
  ctx.closePath();
  ctx.fill();
  // Accent stripe and number plate.
  ctx.fillStyle = racer.accent;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.10, baseY - h * 0.47);
  ctx.lineTo(cx + w * 0.10, baseY - h * 0.47);
  ctx.lineTo(cx + w * 0.13, baseY - h * 0.12);
  ctx.lineTo(cx - w * 0.13, baseY - h * 0.12);
  ctx.closePath();
  ctx.fill();
  if (w > 56) {
    ctx.fillStyle = '#fff6e3';
    roundRect(ctx, cx - w * 0.085, baseY - h * 0.40, w * 0.17, h * 0.19, w * 0.03);
    ctx.fill();
    ctx.fillStyle = '#1d1a2e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${h * 0.15}px "Arial Black", Arial, sans-serif`;
    ctx.fillText(String(racer.index + 1), cx, baseY - h * 0.30);
  }
  // Side pods.
  for (const side of [-1, 1]) {
    ctx.fillStyle = shade(racer.color, -18);
    roundRect(ctx, cx + side * w * 0.30 - (side > 0 ? 0 : w * 0.14), baseY - h * 0.36, w * 0.14, h * 0.2, w * 0.045);
    ctx.fill();
  }

  // Rear wing on struts.
  ctx.fillStyle = '#33304d';
  ctx.fillRect(cx - w * 0.16, baseY - h * 0.62, w * 0.045, h * 0.18);
  ctx.fillRect(cx + w * 0.115, baseY - h * 0.62, w * 0.045, h * 0.18);
  ctx.fillStyle = racer.accent;
  roundRect(ctx, cx - w * 0.34, baseY - h * 0.70, w * 0.68, h * 0.11, w * 0.035);
  ctx.fill();
  ctx.fillStyle = shade(racer.accent, -30);
  ctx.fillRect(cx - w * 0.34, baseY - h * 0.615, w * 0.68, h * 0.028);
  for (const side of [-1, 1]) {
    ctx.fillStyle = shade(racer.color, -22);
    roundRect(ctx, cx + side * w * 0.34 - w * 0.022, baseY - h * 0.735, w * 0.044, h * 0.17, w * 0.018);
    ctx.fill();
  }

  // Exhausts and boost flames.
  for (const side of [-1, 1]) {
    const ex = cx + side * w * 0.20;
    const ey = baseY - h * 0.13;
    if (racer.boostTimer > 0) {
      const flick = 0.8 + Math.sin(state.time * 46 + side * 2) * 0.28;
      const flameLen = h * 0.42 * flick * (0.6 + racer.boostPower * 0.55);
      const flame = ctx.createLinearGradient(0, ey, 0, ey + flameLen);
      flame.addColorStop(0, '#fff3b0');
      flame.addColorStop(0.35, '#f28c28');
      flame.addColorStop(1, 'rgba(216,64,46,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(ex - w * 0.045, ey);
      ctx.quadraticCurveTo(ex, ey + flameLen, ex + w * 0.045, ey);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#8f8aa3';
    ctx.beginPath();
    ctx.ellipse(ex, ey, w * 0.038, h * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#33304d';
    ctx.beginPath();
    ctx.ellipse(ex, ey, w * 0.022, h * 0.027, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Driver: suit, arms to the wheel, helmet with a racing stripe.
  const suit = shade(racer.color, 26);
  ctx.fillStyle = suit;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.17, baseY - h * 0.40);
  ctx.quadraticCurveTo(cx - w * 0.19, baseY - h * 0.66, cx - w * 0.10, baseY - h * 0.72);
  ctx.lineTo(cx + w * 0.10, baseY - h * 0.72);
  ctx.quadraticCurveTo(cx + w * 0.19, baseY - h * 0.66, cx + w * 0.17, baseY - h * 0.40);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = suit;
  ctx.lineWidth = Math.max(2, w * 0.075);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * w * 0.14, baseY - h * 0.66);
    ctx.quadraticCurveTo(cx + side * w * 0.24, baseY - h * 0.58, cx + side * w * 0.17, baseY - h * 0.50);
    ctx.stroke();
    ctx.fillStyle = '#f2c49b';
    ctx.beginPath();
    ctx.arc(cx + side * w * 0.17, baseY - h * 0.50, w * 0.042, 0, Math.PI * 2);
    ctx.fill();
  }
  // Steering wheel.
  ctx.strokeStyle = '#26232f';
  ctx.lineWidth = Math.max(2, w * 0.035);
  ctx.beginPath();
  ctx.ellipse(cx, baseY - h * 0.52, w * 0.17, h * 0.075, 0, 0, Math.PI * 2);
  ctx.stroke();

  const helmetY = baseY - h * 0.845;
  const helmetR = w * 0.155;
  const helmetGrad = ctx.createRadialGradient(cx - helmetR * 0.35, helmetY - helmetR * 0.4, helmetR * 0.2, cx, helmetY, helmetR * 1.25);
  helmetGrad.addColorStop(0, shade(racer.helmet, 42));
  helmetGrad.addColorStop(1, shade(racer.helmet, -26));
  ctx.fillStyle = helmetGrad;
  ctx.beginPath();
  ctx.arc(cx, helmetY, helmetR, 0, Math.PI * 2);
  ctx.fill();
  // Centre stripe over the helmet.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, helmetY, helmetR, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = racer.accent;
  ctx.fillRect(cx - helmetR * 0.3, helmetY - helmetR, helmetR * 0.6, helmetR * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx - helmetR * 0.45, helmetY - helmetR * 0.5, helmetR * 0.34, helmetR * 0.18, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(29,26,46,0.35)';
  ctx.lineWidth = Math.max(1, w * 0.012);
  ctx.beginPath();
  ctx.arc(cx, helmetY, helmetR, 0, Math.PI * 2);
  ctx.stroke();

  // Bubble shield.
  if (racer.shieldTimer > 0) {
    const pulse = 1 + Math.sin(state.time * 5) * 0.02;
    ctx.fillStyle = 'rgba(94,200,232,0.16)';
    ctx.strokeStyle = 'rgba(160,230,255,0.85)';
    ctx.lineWidth = Math.max(2, w * 0.016);
    ctx.beginPath();
    ctx.ellipse(cx, baseY - h * 0.46, w * 0.56 * pulse, h * 0.58 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.3, baseY - h * 0.78, w * 0.1, h * 0.05, -0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Comet-star sparkles and golden aura.
  if (racer.starTimer > 0) {
    ctx.fillStyle = 'rgba(255,215,106,0.10)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - h * 0.46, w * 0.54, h * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 7; i++) {
      const angle = state.time * 6 + i * (Math.PI * 2 / 7);
      const sx = cx + Math.cos(angle) * w * 0.52;
      const sy = baseY - h * 0.46 + Math.sin(angle) * h * 0.52;
      drawStar(ctx, sx, sy, w * 0.055, '#ffd76a');
    }
  }

  // Spin stars circling the helmet.
  if (racer.spinTimer > 0) {
    for (let i = 0; i < 3; i++) {
      const angle = state.time * 9 + i * (Math.PI * 2 / 3);
      drawStar(ctx, cx + Math.cos(angle) * helmetR * 1.5, helmetY - helmetR * 0.9 + Math.sin(angle) * helmetR * 0.35, w * 0.05, '#ffd76a');
    }
  }

  ctx.restore();

  // Name tag for rivals close enough to read.
  if (opts.nameTag && w > 64) {
    ctx.font = `800 ${clamp(w * 0.13, 11, 19)}px Arial, sans-serif`;
    const label = `${racer.place}. ${racer.name}`;
    const tw = ctx.measureText(label).width + 16;
    const tx = cx - tw / 2;
    const ty = topY - 30;
    ctx.fillStyle = 'rgba(29,26,46,0.72)';
    roundRect(ctx, tx, ty, tw, 22, 11);
    ctx.fill();
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.arc(tx + 12, ty + 11, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6e3';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, tx + 22, ty + 11.5);
  }
}

export function drawStar(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + i * (Math.PI / 5);
    const radius = i % 2 === 0 ? r : r * 0.45;
    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

// Lighten/darken a #rrggbb colour by an amount in [-255, 255].
export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amount, 0, 255);
  const g = clamp(((n >> 8) & 0xff) + amount, 0, 255);
  const b = clamp((n & 0xff) + amount, 0, 255);
  return `rgb(${r},${g},${b})`;
}

// ------------------------------------------------------------ entities -----
function drawItemBox(ctx, state, cx, baseY, size, seed) {
  const bob = Math.sin(state.time * 3.2 + seed * 1.3) * size * 0.09;
  const cy = baseY - size * 0.72 + bob;
  const hue = (state.time * 90 + seed * 40) % 360;
  // Shadow and glow.
  ctx.fillStyle = 'rgba(29,26,46,0.3)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY, size * 0.42, size * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 1.05);
  glow.addColorStop(0, `hsla(${hue}, 95%, 72%, 0.5)`);
  glow.addColorStop(1, 'rgba(255,215,106,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - size * 1.05, cy - size * 1.05, size * 2.1, size * 2.1);
  // A slowly tumbling cube: front, top and side faces.
  const s = size * 0.5;
  const skew = Math.sin(state.time * 2.4 + seed) * s * 0.22;
  ctx.fillStyle = `hsl(${hue}, 85%, 62%)`;
  polygon(ctx, cx - s, cy - s * 0.82, cx + s, cy - s * 0.82, cx + s, cy + s * 0.82, cx - s, cy + s * 0.82, `hsl(${hue}, 85%, 60%)`);
  polygon(ctx, cx - s, cy - s * 0.82, cx - s + skew, cy - s * 1.14, cx + s + skew, cy - s * 1.14, cx + s, cy - s * 0.82, `hsl(${(hue + 40) % 360}, 90%, 74%)`);
  polygon(ctx, cx + s, cy - s * 0.82, cx + s + skew, cy - s * 1.14, cx + s + skew, cy + s * 0.5, cx + s, cy + s * 0.82, `hsl(${(hue + 80) % 360}, 80%, 48%)`);
  ctx.strokeStyle = 'rgba(255,246,227,0.9)';
  ctx.lineWidth = Math.max(1.5, size * 0.035);
  ctx.strokeRect(cx - s, cy - s * 0.82, s * 2, s * 1.64);
  ctx.fillStyle = '#fff6e3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${size * 0.72}px "Arial Black", Arial, sans-serif`;
  ctx.fillText('?', cx, cy + size * 0.03);
}

function drawPeel(ctx, cx, baseY, size, wobble, time) {
  const s = size;
  ctx.fillStyle = 'rgba(29,26,46,0.3)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY, s * 0.5, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(Math.sin(time * 2 + wobble) * 0.06);
  ctx.fillStyle = '#f2c531';
  for (const dir of [-1, -0.35, 0.35, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(dir * s * 0.42, -s * 0.34, dir * s * 0.55, -s * 0.06);
    ctx.quadraticCurveTo(dir * s * 0.3, -s * 0.1, 0, -s * 0.05);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#d8a812';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.1, s * 0.16, s * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a5a2b';
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.16);
  ctx.quadraticCurveTo(s * 0.05, -s * 0.34, s * 0.14, -s * 0.4);
  ctx.stroke();
  ctx.restore();
}

function drawPaperPlane(ctx, cx, baseY, size, bank, time) {
  const cy = baseY - size * 1.15 + Math.sin(time * 7) * size * 0.08;
  ctx.fillStyle = 'rgba(29,26,46,0.25)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY, size * 0.4, size * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank * 0.6);
  const s = size;
  // Folded paper: two wings and a keel, nose pointing away from camera.
  ctx.fillStyle = '#fff6e3';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.62);
  ctx.lineTo(-s * 0.78, s * 0.42);
  ctx.lineTo(-s * 0.12, s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8dcc2';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.62);
  ctx.lineTo(s * 0.78, s * 0.42);
  ctx.lineTo(s * 0.12, s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#cbbd9c';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.62);
  ctx.lineTo(-s * 0.12, s * 0.2);
  ctx.lineTo(0, s * 0.5);
  ctx.lineTo(s * 0.12, s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,80,60,0.6)';
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.62);
  ctx.lineTo(0, s * 0.5);
  ctx.stroke();
  // Red stripe so it reads as a weapon, not litter.
  ctx.fillStyle = '#d8402e';
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, -s * 0.05);
  ctx.lineTo(s * 0.3, -s * 0.05);
  ctx.lineTo(s * 0.2, s * 0.12);
  ctx.lineTo(-s * 0.2, s * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------- particles ---
function drawParticles(ctx, state, projectEntity) {
  for (const p of state.particles) {
    const pos = projectEntity(p.progress, p.x, p.height);
    if (!pos) continue;
    const lifeFrac = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = lifeFrac;
    ctx.fillStyle = p.color;
    if (p.shape === 'confetti') {
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(p.rotation);
      const cw = Math.min(30, p.size * pos.scale);
      ctx.fillRect(-cw / 2, -cw / 4, cw, cw / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, Math.max(1, p.size * pos.scale * lifeFrac), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- scene ----
export function renderScene(ctx, state) {
  drawSky(ctx, state);

  const player = state.player;
  const camProgress = player.progress - RACE.playerZ;
  const camZ = TRACK.startZ + camProgress;
  const absBase = Math.floor(camZ / ROAD.segmentLength);
  const basePercent = (camZ % ROAD.segmentLength) / ROAD.segmentLength;
  const playerSegIndex = Math.floor(player.worldZ / ROAD.segmentLength);
  const playerPercent = (player.worldZ % ROAD.segmentLength) / ROAD.segmentLength;
  const playerSeg = TRACK.segments[((playerSegIndex % TRACK.totalSegments) + TRACK.totalSegments) % TRACK.totalSegments];
  const playerY = lerp(playerSeg.y1, playerSeg.y2, playerPercent);
  const camY = playerY + ROAD.cameraHeight;

  // Project the visible ribbon of segments, accumulating curve offset.
  let x = 0;
  let dx = -(TRACK.segments[((absBase % TRACK.totalSegments) + TRACK.totalSegments) % TRACK.totalSegments].curve * basePercent);
  let maxY = H;
  const visible = [];
  for (let n = 0; n < ROAD.drawDistance; n++) {
    const abs = absBase + n;
    const seg = TRACK.segments[((abs % TRACK.totalSegments) + TRACK.totalSegments) % TRACK.totalSegments];
    const camX = player.x * ROAD.roadWidth - x;
    const r = projectSegment(seg, camX, camY, camZ, abs * ROAD.segmentLength);
    r.clip = maxY;
    const fogT = n / ROAD.drawDistance;
    r.fog = 1 - Math.exp(-ROAD.fogDensity * fogT * fogT);
    r.absIndex = abs;
    seg.render = r;
    x += dx;
    dx += seg.curve;
    if (r.relZ1 <= ROAD.cameraDepth || r.y2 >= r.y1 || r.y2 >= maxY) {
      r.visible = false;
    } else {
      r.visible = true;
      maxY = r.y2;
      visible.push(seg);
    }
  }

  // Entities grouped by the segment they currently occupy.
  const entitiesBySegment = new Map();
  const addEntity = (progress, entity) => {
    const worldZ = TRACK.startZ + progress;
    const idx = ((Math.floor(worldZ / ROAD.segmentLength) % TRACK.totalSegments) + TRACK.totalSegments) % TRACK.totalSegments;
    if (!entitiesBySegment.has(idx)) entitiesBySegment.set(idx, []);
    entitiesBySegment.get(idx).push(entity);
  };
  for (const racer of state.racers) {
    if (racer !== player) addEntity(racer.progress, { kind: 'kart', racer });
  }
  for (const plane of state.planes) addEntity(plane.progress, { kind: 'plane', plane });
  for (const peel of state.peels) addEntity(peel.progress, { kind: 'peel', peel });

  // Project an arbitrary race position onto the screen using its segment.
  const projectEntity = (progress, entityX, height = 0) => {
    const worldZ = TRACK.startZ + progress;
    const abs = Math.floor(worldZ / ROAD.segmentLength);
    const idx = ((abs % TRACK.totalSegments) + TRACK.totalSegments) % TRACK.totalSegments;
    const seg = TRACK.segments[idx];
    const r = seg.render;
    if (!r || !r.visible) return null;
    const percent = (worldZ - abs * ROAD.segmentLength) / ROAD.segmentLength;
    const centerX = lerp(r.x1, r.x2, percent);
    const roadHalf = lerp(r.w1, r.w2, percent);
    const baseY = lerp(r.y1, r.y2, percent);
    const pxPerWorld = roadHalf / ROAD.roadWidth;
    return {
      x: centerX + entityX * roadHalf,
      y: baseY - height * pxPerWorld,
      baseY,
      roadHalf,
      pxPerWorld,
      scale: pxPerWorld,
      clip: r.clip,
    };
  };

  // Paint far to near so nearer geometry overdraws correctly.
  for (let i = visible.length - 1; i >= 0; i--) {
    const seg = visible[i];
    const r = seg.render;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, r.clip);
    ctx.clip();
    drawSegmentGround(ctx, seg, r);

    // Roadside sprites.
    for (const sprite of seg.sprites) {
      const centerX = r.x1 + sprite.x * r.w1;
      drawSprite(ctx, state, seg, sprite, centerX, r.y1, r.w1 / ROAD.roadWidth);
    }
    // Item boxes waiting on this segment.
    for (const box of seg.boxes) {
      if (!box.active) continue;
      const pos = projectEntity(seg.index * ROAD.segmentLength - TRACK.startZ + ROAD.segmentLength / 2, box.x);
      if (pos) drawItemBox(ctx, state, pos.x, pos.baseY, 460 * pos.pxPerWorld, seg.index + box.x * 10);
    }
    // Karts, planes and peels, sorted so lower (nearer) ones paint last.
    const entities = entitiesBySegment.get(seg.index) || [];
    entities.sort((a, b) => entityProgress(a) - entityProgress(b));
    for (const entity of entities) {
      if (entity.kind === 'kart') {
        const racer = entity.racer;
        const pos = projectEntity(racer.progress, racer.x);
        if (!pos) continue;
        const kartWidth = 600 * pos.pxPerWorld;
        if (kartWidth < 4) continue;
        drawKart(ctx, state, racer, pos.x, pos.baseY, kartWidth, { nameTag: true });
      } else if (entity.kind === 'plane') {
        const pos = projectEntity(entity.plane.progress, entity.plane.x);
        if (pos) drawPaperPlane(ctx, pos.x, pos.baseY, 380 * pos.pxPerWorld, entity.plane.bank, state.time);
      } else if (entity.kind === 'peel') {
        const pos = projectEntity(entity.peel.progress, entity.peel.x);
        if (pos) drawPeel(ctx, pos.x, pos.baseY, 420 * pos.pxPerWorld, entity.peel.wobble, state.time);
      }
    }

    if (r.fog > 0.02) {
      ctx.fillStyle = `rgba(232,131,90,${(r.fog * 0.82).toFixed(3)})`;
      ctx.fillRect(0, r.y2, W, r.y1 - r.y2);
    }
    ctx.restore();
  }

  drawParticles(ctx, state, projectEntity);

  // The player's own kart, large in the foreground.
  const shakeX = state.shake > 0 ? (state.rng() - 0.5) * state.shake * 26 : 0;
  const shakeY = state.shake > 0 ? (state.rng() - 0.5) * state.shake * 18 : 0;
  const speedPercent = player.speed / RACE.maxSpeed;
  const bounce = Math.sin(state.time * (10 + speedPercent * 22)) * (player.offRoad ? 5 : 1.6) * speedPercent;
  const playerCx = W / 2 + player.lean * 46 + shakeX;
  const playerBaseY = H - 26 + bounce + shakeY;
  drawKart(ctx, state, player, playerCx, playerBaseY, 372, {});

  // Drift smoke curling off the rear tyres.
  if (player.drifting) {
    ctx.fillStyle = 'rgba(244,234,216,0.35)';
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const puff = (state.time * 3 + i * 0.27) % 1;
        ctx.globalAlpha = 0.32 * (1 - puff);
        ctx.beginPath();
        ctx.arc(
          playerCx + side * (150 + puff * 90) - player.driftDir * puff * 60,
          playerBaseY - 16 - puff * 46,
          16 + puff * 34, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Boost speed lines at the screen edges.
  if (player.boostTimer > 0 && speedPercent > 0.75) {
    ctx.strokeStyle = 'rgba(255,246,227,0.22)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      if (Math.abs(Math.cos((i / 14) * Math.PI * 2 + state.time * 0.7)) < 0.62) continue;
      const angle = (i / 14) * Math.PI * 2 + state.time * 0.7;
      const r0 = 430 + Math.sin(state.time * 18 + i * 2.4) * 60;
      const cx = W / 2 + Math.cos(angle) * r0 * 1.25;
      const cy = H / 2 + Math.sin(angle) * r0 * 0.72;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * 74, cy + Math.sin(angle) * 44);
      ctx.stroke();
    }
  }

  // Gentle vignette to seat the HUD.
  const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, H * 1.05);
  vignette.addColorStop(0, 'rgba(29,26,46,0)');
  vignette.addColorStop(1, 'rgba(29,26,46,0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}

function entityProgress(entity) {
  if (entity.kind === 'kart') return entity.racer.progress;
  if (entity.kind === 'plane') return entity.plane.progress;
  return entity.peel.progress;
}
