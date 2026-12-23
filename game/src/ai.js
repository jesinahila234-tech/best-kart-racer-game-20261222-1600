// Rival drivers: each follows a racing line that leans into curves, lifts
// for the sharp bends, threads item rows and the shore cut, uses items with
// intent, and gets a gentle rubber-band so the pack stays in the story
// without ever feeling scripted.

import { RACE, clamp } from './config.js';
import { TRACK, curveAhead, segmentAt } from './track.js';
import { advanceRacer, effectiveMaxSpeed } from './physics.js';
import { rivalBehind, targetAhead, tryPickup, useItem } from './items.js';

export function updateAI(state, racer, dt) {
  const seg = segmentAt(TRACK, racer.worldZ);
  const aheadCurve = curveAhead(TRACK, racer.worldZ, 46);

  racer.aiThink -= dt;
  if (racer.aiThink <= 0) {
    racer.aiThink = 0.35 + state.rng() * 0.4;
    chooseLane(state, racer, aheadCurve);
    maybeUseItem(state, racer);
  }

  // --- Target speed ---------------------------------------------------------
  let target = RACE.maxSpeed * racer.skill;
  // Lift for bends in proportion to sharpness and personal bravery.
  const bend = Math.abs(aheadCurve);
  if (bend > 2.2) {
    const lift = clamp((bend - 2.2) / 3.2, 0, 1) * (1.06 - racer.cornering);
    target *= 1 - lift * 0.85;
  }
  // Gentle rubber-banding around the player: close enough to matter,
  // never so strong that driving well stops counting.
  const gapToPlayer = racer.progress - state.player.progress;
  if (gapToPlayer > 9000) target *= 0.965;
  else if (gapToPlayer < -9000) target *= 1.035;
  else if (gapToPlayer < -20000) target *= 1.055;

  if (racer.boostTimer > 0) target *= 1 + 0.34 * racer.boostPower;
  if (racer.offRoad && !racer.onShortcut) target = Math.min(target, RACE.maxSpeed * 0.4);
  target = Math.min(target, effectiveMaxSpeed(racer) * 1.02);

  if (racer.spinTimer > 0) {
    racer.speed = Math.max(0, racer.speed - RACE.brake * 0.55 * dt);
  } else if (racer.speed < target) {
    racer.speed = Math.min(target, racer.speed + RACE.accel * 0.82 * dt);
  } else {
    racer.speed = Math.max(target, racer.speed - RACE.brake * 0.6 * dt);
  }

  // --- Steering toward the chosen line -------------------------------------
  const speedPercent = racer.speed / RACE.maxSpeed;
  const steerRate = dt * (1.5 + speedPercent * 1.1);
  const delta = clamp(racer.aiLane - racer.x, -steerRate, steerRate);
  racer.x += delta;
  // Rivals feel the same outward push as the player and fight it visibly.
  racer.x -= 0.31 * speedPercent * seg.curve * dt * 0.82;
  racer.x = clamp(racer.x, -1.9, 2.1);
  racer.lean += ((delta / Math.max(dt, 0.001)) * 0.09 - racer.lean) * Math.min(1, dt * 6);
  racer.lean = clamp(racer.lean, -0.45, 0.45);

  // Drift the sharp bends for show (and a little charge of their own).
  const drifting = bend > 3.1 && racer.speed > RACE.maxSpeed * 0.55 && racer.spinTimer <= 0;
  if (drifting && state.rng() < 0.6) state.spark(racer, '#ffe9b0');
  racer.drifting = drifting;
  racer.driftDir = aheadCurve > 0 ? 1 : -1;

  advanceRacer(state, racer, dt);
  tryPickup(state, racer);
}

function chooseLane(state, racer, aheadCurve) {
  const seg = segmentAt(TRACK, racer.worldZ);
  // Racing line: apex on the inside of the coming bend.
  let lane = clamp(-aheadCurve * 0.16, -0.72, 0.72) + racer.lane * 0.35;

  // Some rivals know the shore cut and dive for it when it opens.
  const segIndex = seg.index;
  const cutSoon = segIndex > TRACK.shortcutStart - 60 && segIndex < TRACK.shortcutEnd - 20;
  if (cutSoon && (racer.index === 1 || racer.index === 4 || racer.index === 6)) {
    lane = 1.52;
  }

  // Aim at an item box when empty-handed and a row is coming up.
  if (!racer.item) {
    for (let ahead = 6; ahead < 70; ahead += 6) {
      const look = TRACK.segments[(segIndex + ahead) % TRACK.totalSegments];
      const open = look.boxes.filter((b) => b.active);
      if (open.length) {
        lane = open[Math.floor(state.rng() * open.length)].x;
        break;
      }
    }
  }

  // Do not drive through the kart in front: offset to pass.
  for (const other of state.racers) {
    if (other === racer) continue;
    const gap = other.progress - racer.progress;
    if (gap > 0 && gap < 2600 && Math.abs(other.x - lane) < 0.5) {
      lane = clamp(other.x + (racer.x <= other.x ? -0.68 : 0.68), -0.85, 1.6);
    }
  }

  // Steer around visible peels and barrels on the line.
  for (const peel of state.peels) {
    const gap = peel.progress - racer.progress;
    if (gap > 0 && gap < 2400 && Math.abs(peel.x - lane) < 0.55) {
      lane = clamp(peel.x + (lane <= peel.x ? -0.8 : 0.8), -0.9, 1.9);
    }
  }
  for (let ahead = 2; ahead < 26; ahead += 4) {
    const look = TRACK.segments[(segIndex + ahead) % TRACK.totalSegments];
    for (const collider of look.colliders) {
      if (Math.abs(collider.x - lane) < 0.5) {
        lane = clamp(collider.x + (lane <= collider.x ? -0.72 : 0.72), -0.9, 1.95);
      }
    }
  }

  racer.aiLane = clamp(lane, -0.95, 1.95);
}

function maybeUseItem(state, racer) {
  if (!racer.item || racer.spinTimer > 0) return;
  // A beat of "thinking" after pickup, shorter when the moment is perfect.
  const held = racer.itemHeldFor;
  switch (racer.item) {
    case 'chili':
    case 'star':
      if (held > 0.7) useItem(state, racer);
      break;
    case 'bubble':
      if (held > 1.2) useItem(state, racer);
      break;
    case 'peel':
      if (rivalBehind(state, racer, 4200) || held > 6) useItem(state, racer);
      break;
    case 'plane':
      if (targetAhead(state, racer, 12000) && held > 0.5) useItem(state, racer);
      else if (held > 9) useItem(state, racer);
      break;
    default:
      break;
  }
}
