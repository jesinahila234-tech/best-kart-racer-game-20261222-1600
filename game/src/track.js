// Track construction for Lantern Bay: a sunset coastal loop built from
// segments. Each segment carries a curve, a height, roadside sprites,
// item-box slots, colliders, and (on the shore cut) a shortcut flag.

import { ROAD, easeIn, easeInOut, makeRng } from './config.js';

const BILLBOARD_TEXTS = [
  'LANTERN BAY',
  'TURBO TEA',
  'CRAB & CO.',
  'SEAGULL AIR',
  '灯塔湾大奖赛',
  'EMBER CHILI',
  'PAPER PLANE POST',
  'BUBBLE BAY SPA',
];

function emptySegment(index) {
  return {
    index,
    curve: 0,
    y1: 0,
    y2: 0,
    sprites: [], // { type, x, scale, text } — x in road half-widths from centre
    boxes: [], // { x, active, timer } item-box slots on the tarmac
    colliders: [], // { x, type } things that slow you down if clipped
    shortcut: false, // narrow shore cut runs along the right edge here
    render: null, // filled in by the renderer each frame
  };
}

export function buildTrack() {
  const segments = [];
  const rng = makeRng(20261222);
  let lastY = 0;

  const addSegment = (curve, y) => {
    const seg = emptySegment(segments.length);
    seg.curve = curve;
    seg.y1 = lastY;
    seg.y2 = y;
    lastY = y;
    segments.push(seg);
    return seg;
  };

  // A road section: ease the curve in, hold it, ease it out, while the
  // height glides from the current level to `y` (relative delta).
  const addRoad = (enter, hold, leave, curve, yDelta) => {
    const startY = lastY;
    const endY = startY + yDelta;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) {
      addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    }
    for (let n = 0; n < hold; n++) {
      addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    }
    for (let n = 0; n < leave; n++) {
      addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
    }
  };

  const straight = (n, yDelta = 0) => addRoad(n / 3, n / 3, n / 3, 0, yDelta);
  const curveRoad = (n, curve, yDelta = 0) => addRoad(n / 3, n / 3, n / 3, curve, yDelta);
  const hill = (n, yDelta) => addRoad(n / 3, n / 3, n / 3, 0, yDelta);
  const sCurves = () => {
    addRoad(28, 28, 28, -2.4, 900);
    addRoad(28, 28, 28, 3.2, -500);
    addRoad(28, 28, 28, -3.6, 300);
    addRoad(28, 28, 28, 1.8, -700);
  };

  // --- The lap, described as a drive -------------------------------------
  // Start/finish straight past the grandstand, sea on the left.
  straight(90, 0);
  // Gentle right sweeper climbing away from the bay.
  curveRoad(120, 2.2, 1400);
  // Downhill left into the lantern village.
  curveRoad(110, -3.4, -1600);
  straight(70, 0);
  // S-curves through the palm grove: the drift practice corner.
  sCurves();
  // Long fast right along the cliff, lighthouse watching.
  curveRoad(150, 3.0, 900);
  hill(90, -1200);
  // Tight left hairpin above the harbour.
  curveRoad(105, -4.6, 500);
  straight(80, -300);
  // The shore cut lives on this fast right: a narrow sandy strip inside
  // the kerb that is genuinely shorter, guarded by barrels.
  curveRoad(150, 2.6, -600);
  // Climbing left, then a crest and a plunge back to the bay.
  curveRoad(120, -2.8, 1500);
  hill(80, -1400);
  // Final right-hander onto the home straight.
  curveRoad(110, 2.0, 0);
  // Settle the height exactly back to the start line level.
  straight(60, -lastY);

  const total = segments.length;
  const startSegment = 24; // start/finish line, on the opening straight
  // The fast right-hander after the harbour hairpin (see the lap above).
  const shortcutStart = 1175;
  const shortcutEnd = 1290;

  // --- Roadside dressing ---------------------------------------------------
  let billboard = 0;
  for (let i = 0; i < total; i++) {
    const seg = segments[i];
    const r = rng();

    // Lantern poles line both edges at a steady rhythm: the bay's namesake.
    if (i % 9 === 0) {
      seg.sprites.push({ type: 'lantern', x: -1.55, scale: 1 });
      seg.sprites.push({ type: 'lantern', x: 1.55, scale: 1 });
    }
    // Palms lean over the sea side, pines guard the hill side.
    if (i % 7 === 3) seg.sprites.push({ type: 'palm', x: -2.1 - rng() * 0.9, scale: 0.9 + rng() * 0.5 });
    if (i % 11 === 5) seg.sprites.push({ type: 'pine', x: 2.2 + rng() * 1.1, scale: 0.9 + rng() * 0.6 });
    if (i % 13 === 6) seg.sprites.push({ type: 'palm', x: 2.5 + rng(), scale: 0.8 + rng() * 0.4 });
    // Beach clutter on the sand, rocks on the grass.
    if (i % 17 === 8) seg.sprites.push({ type: 'umbrella', x: -2.6 - rng(), scale: 1 });
    if (i % 19 === 10) seg.sprites.push({ type: 'rock', x: 2.4 + rng() * 1.4, scale: 0.7 + rng() * 0.7 });
    if (i % 23 === 12) seg.sprites.push({ type: 'boat', x: -4.6 - rng() * 1.5, scale: 1.1 });
    // Billboards with original bay businesses.
    if (i % 46 === 20) {
      const side = billboard % 2 === 0 ? 1 : -1;
      seg.sprites.push({
        type: 'billboard',
        x: side * 2.7,
        scale: 1,
        text: BILLBOARD_TEXTS[billboard % BILLBOARD_TEXTS.length],
      });
      billboard++;
    }
    // Direction arrows warn of the sharper bends.
    if (Math.abs(seg.curve) > 3.4 && i % 6 === 0) {
      seg.sprites.push({ type: seg.curve > 0 ? 'arrowRight' : 'arrowLeft', x: seg.curve > 0 ? -1.7 : 1.7, scale: 1 });
    }
    // Occasional barrels pinch the racing line on straights.
    if (Math.abs(seg.curve) < 0.4 && r < 0.012 && i > startSegment + 30) {
      const bx = (rng() - 0.5) * 1.1;
      seg.sprites.push({ type: 'barrel', x: bx, scale: 1 });
      seg.colliders.push({ x: bx, type: 'barrel' });
    }
  }

  // Landmarks: grandstand and gantry at the line, lighthouse on the cliff.
  for (let i = startSegment - 14; i < startSegment + 16; i += 6) {
    segments[wrapIndex(i, total)].sprites.push({ type: 'grandstand', x: 3.1, scale: 1.15 });
    segments[wrapIndex(i + 3, total)].sprites.push({ type: 'grandstand', x: -3.3, scale: 1.0 });
  }
  segments[startSegment].sprites.push({ type: 'gantry', x: 0, scale: 1 });
  const lighthouseSeg = Math.floor(total * 0.47);
  segments[lighthouseSeg].sprites.push({ type: 'lighthouse', x: -3.4, scale: 1.6 });
  segments[lighthouseSeg + 26].sprites.push({ type: 'crabSign', x: 2.3, scale: 1 });

  // The shore cut: sandy strip inside the right kerb, barrels to thread.
  for (let i = shortcutStart; i < shortcutEnd; i++) {
    const seg = segments[i];
    seg.shortcut = true;
    if (i % 8 === 0) {
      const bx = 1.28 + (i % 16 === 0 ? 0.34 : 0);
      seg.sprites.push({ type: 'barrel', x: bx, scale: 0.95 });
      seg.colliders.push({ x: bx, type: 'barrel' });
    }
    if (i % 5 === 0) seg.sprites.push({ type: 'cone', x: 2.02, scale: 1 });
  }
  segments[shortcutStart - 4].sprites.push({ type: 'shortcutSign', x: 1.85, scale: 1.1 });

  // Item-box rows: five across the road, spaced around the lap so there is
  // always a reason to change line. One row sits on the shore cut itself.
  const boxRows = [0.09, 0.2, 0.31, 0.43, 0.54, 0.72, 0.83, 0.93];
  for (const frac of boxRows) {
    const seg = segments[Math.floor(total * frac)];
    for (const x of [-0.72, -0.36, 0, 0.36, 0.72]) {
      seg.boxes.push({ x, active: true, timer: 0 });
    }
  }
  const cutRow = segments[Math.floor((shortcutStart + shortcutEnd) / 2)];
  cutRow.boxes.push({ x: 1.52, active: true, timer: 0 });

  const track = {
    segments,
    totalSegments: total,
    length: total * ROAD.segmentLength,
    startSegment,
    startZ: startSegment * ROAD.segmentLength,
    shortcutStart,
    shortcutEnd,
    lighthouseSeg,
    minimap: buildMinimap(segments),
  };
  return track;
}

function wrapIndex(i, total) {
  return ((i % total) + total) % total;
}

// Integrate segment curves into a closed 2D outline for the minimap. The
// raw integration rarely closes perfectly, so a linear correction is spread
// around the lap to pull the end back onto the start.
function buildMinimap(segments) {
  const points = [];
  let heading = -Math.PI / 2;
  let x = 0;
  let y = 0;
  const baseTurn = (Math.PI * 2) / segments.length;
  for (const seg of segments) {
    heading += baseTurn + seg.curve * 0.0038;
    x += Math.cos(heading);
    y += Math.sin(heading);
    points.push({ x, y });
  }
  const end = points[points.length - 1];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    points[i].x -= end.x * t;
    points[i].y -= end.y * t;
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  return points.map((p) => ({
    x: (p.x - minX) / span,
    y: (p.y - minY) / span,
  }));
}

export function segmentAt(track, worldZ) {
  const idx = Math.floor(worldZ / ROAD.segmentLength);
  return track.segments[wrapIndex(idx, track.totalSegments)];
}

export function segmentIndexAt(track, worldZ) {
  return wrapIndex(Math.floor(worldZ / ROAD.segmentLength), track.totalSegments);
}

// Curve strength a little way ahead — used by AI braking and drift hints.
export function curveAhead(track, worldZ, segmentsAhead) {
  let worst = 0;
  const base = Math.floor(worldZ / ROAD.segmentLength);
  for (let i = 4; i < segmentsAhead; i += 4) {
    const seg = track.segments[wrapIndex(base + i, track.totalSegments)];
    if (Math.abs(seg.curve) > Math.abs(worst)) worst = seg.curve;
  }
  return worst;
}

export const TRACK = buildTrack();
