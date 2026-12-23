// Driving model: throttle, braking, steering against the curve's outward
// push, drifting with charge tiers, off-road drag, the shore-cut shortcut,
// and kart-to-kart / barrel collisions. One racer shape serves player + AI.

import { DRIFT_TIERS, RACE, ROAD, clamp } from './config.js';
import { TRACK, segmentAt } from './track.js';
import { input } from './input.js';
import { audio } from './audio.js';

export function makeRacer(def, index) {
  return {
    ...def,
    index,
    progress: 0, // distance along the race, world units (grid is negative)
    worldZ: TRACK.startZ,
    x: 0, // lateral position, road half-widths (-1..1 on tarmac)
    speed: 0,
    place: index + 1,
    lap: 1,
    finished: false,
    finishTime: null,
    item: null,
    itemHeldFor: 0,
    boostTimer: 0,
    boostPower: 0,
    shieldTimer: 0,
    starTimer: 0,
    spinTimer: 0,
    spinAngle: 0,
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    driftTier: -1,
    lean: 0, // visual body roll
    wheelSpin: 0,
    hitCooldown: 0,
    offRoad: false,
    onShortcut: false,
    aiThink: 0,
    aiLane: def.lane || 0,
    aiItemDelay: 2,
  };
}

export function syncWorldZ(racer) {
  racer.worldZ = TRACK.startZ + racer.progress;
}

export function currentSegment(racer) {
  return segmentAt(TRACK, racer.worldZ);
}

// Is this lateral position on the narrow sandy shore cut right now?
export function onShortcutStrip(racer) {
  const seg = currentSegment(racer);
  return seg.shortcut && racer.x > 1.06 && racer.x < 1.98;
}

function advance(state, racer, dt) {
  const mult = racer.onShortcut ? RACE.shortcutMultiplier : 1;
  racer.progress += racer.speed * dt * mult;
  syncWorldZ(racer);
  racer.wheelSpin += (racer.speed * dt) / 90;
}

// Shared per-frame timers and status decay for every racer.
export function tickRacerTimers(racer, dt) {
  racer.boostTimer = Math.max(0, racer.boostTimer - dt);
  if (racer.boostTimer === 0) racer.boostPower = 0;
  racer.shieldTimer = Math.max(0, racer.shieldTimer - dt);
  racer.starTimer = Math.max(0, racer.starTimer - dt);
  racer.hitCooldown = Math.max(0, racer.hitCooldown - dt);
  if (racer.item) racer.itemHeldFor += dt;
  if (racer.spinTimer > 0) {
    racer.spinTimer -= dt;
    racer.spinAngle += dt * Math.PI * 2 / 1.15; // exactly one full spin
    if (racer.spinTimer <= 0) racer.spinAngle = 0;
  }
}

// Top speed right now, including boosts and off-road drag.
export function effectiveMaxSpeed(racer) {
  let max = RACE.maxSpeed * (racer.isPlayer ? 1 : racer.skill);
  if (racer.boostTimer > 0) max *= 1 + 0.34 * racer.boostPower;
  if (racer.offRoad && !racer.onShortcut) max = Math.min(max, RACE.maxSpeed * RACE.offRoadLimit);
  return max;
}

export function updatePlayer(state, dt) {
  const p = state.player;
  const seg = currentSegment(p);
  const speedPercent = p.speed / RACE.maxSpeed;
  const steer = input.steerAxis();
  const throttle = input.isDown('up');
  const braking = input.isDown('down');

  input.throttleHeldFor = throttle ? input.throttleHeldFor + dt : 0;

  p.onShortcut = onShortcutStrip(p);
  p.offRoad = Math.abs(p.x) > 1.02 && !p.onShortcut;

  // --- Drift state ---------------------------------------------------------
  const wantsDrift = input.isDown('drift') && steer !== 0 && p.speed > RACE.maxSpeed * 0.52 && p.spinTimer <= 0;
  if (wantsDrift && !p.drifting) {
    p.drifting = true;
    p.driftDir = steer;
    p.driftCharge = 0;
    p.driftTier = -1;
  }
  if (p.drifting) {
    if (!input.isDown('drift') || p.speed < RACE.maxSpeed * 0.3 || p.spinTimer > 0) {
      releaseDrift(state, p);
    } else {
      p.driftCharge += dt;
      const tier = driftTierFor(p.driftCharge);
      if (tier > p.driftTier) {
        p.driftTier = tier;
        if (tier >= 0) state.burst(p, DRIFT_TIERS[tier].color, 10, 240);
      }
      // Sparks stream from the rear wheels, colour-coded by charge tier.
      if (state.rng() < 0.85) {
        const color = p.driftTier >= 0 ? DRIFT_TIERS[p.driftTier].color : '#ffe9b0';
        state.spark(p, color);
      }
    }
  }

  // --- Steering ------------------------------------------------------------
  // Steering authority grows with speed; a drift turns harder and holds a
  // deliberate slide angle so the player always knows what the kart will do.
  let dx = dt * 2.15 * Math.min(1, speedPercent * 1.6);
  if (p.drifting) dx *= 1.55;
  if (p.spinTimer > 0) dx = 0;
  p.x += steer * dx;
  // The curve throws the kart outwards; counter-steering is the skill.
  p.x -= ROAD.centrifugal * speedPercent * seg.curve * dt * (p.drifting ? 0.55 : 1);
  p.x = clamp(p.x, -2.6, 2.6);
  const targetLean = p.drifting ? p.driftDir * 0.5 : steer * 0.28 * Math.min(1, speedPercent * 2);
  p.lean += (targetLean - p.lean) * Math.min(1, dt * 9);

  // --- Speed ---------------------------------------------------------------
  const maxSpeed = effectiveMaxSpeed(p);
  // Cap computed before acceleration so a boost can never ratchet speed
  // upward frame after frame once it expires.
  const speedCap = Math.max(maxSpeed, p.speed - RACE.naturalDecel * dt);
  if (p.spinTimer > 0) {
    p.speed = Math.max(0, p.speed - RACE.brake * 0.55 * dt);
  } else if (throttle) {
    const boostAccel = p.boostTimer > 0 ? 2600 * p.boostPower : 0;
    p.speed += (RACE.accel + boostAccel) * dt;
  } else if (braking) {
    p.speed -= RACE.brake * dt;
  } else {
    p.speed -= RACE.naturalDecel * dt;
  }
  if (p.offRoad && p.speed > maxSpeed) p.speed -= RACE.offRoadDecel * dt;
  if (p.drifting) p.speed -= 260 * dt; // sliding scrubs a little speed
  p.speed = clamp(p.speed, 0, speedCap);

  // Dust and spray tell the surface story at a glance.
  if (p.offRoad && p.speed > 900 && state.rng() < 0.7) state.dust(p, '#d99a52');
  if (p.onShortcut && state.rng() < 0.5) state.dust(p, '#f0cd8a');

  advance(state, p, dt);
  collideWithWorld(state, p);
}

export function driftTierFor(charge) {
  let tier = -1;
  DRIFT_TIERS.forEach((t, i) => {
    if (charge >= t.seconds) tier = i;
  });
  return tier;
}

function releaseDrift(state, racer) {
  const tier = driftTierFor(racer.driftCharge);
  racer.drifting = false;
  racer.driftCharge = 0;
  racer.driftTier = -1;
  if (tier >= 0 && racer.spinTimer <= 0) {
    const def = DRIFT_TIERS[tier];
    racer.boostTimer = Math.max(racer.boostTimer, def.boost);
    racer.boostPower = Math.max(racer.boostPower, 0.55 + tier * 0.3);
    if (racer.isPlayer) {
      audio.driftBoost(tier);
      state.announce(`${def.label} BOOST!`, 0.8, 'small');
    }
    state.burst(racer, def.color, 16, 340);
  }
}

// Barrels and friends: clipping one costs speed and shakes the camera, but
// a cooldown stops a single barrel from machine-gunning the kart.
export function collideWithWorld(state, racer) {
  if (racer.hitCooldown > 0 || racer.speed < 500) return;
  const seg = currentSegment(racer);
  for (const collider of seg.colliders) {
    if (Math.abs(racer.x - collider.x) < 0.34) {
      racer.speed *= racer.starTimer > 0 ? 0.85 : 0.42;
      racer.hitCooldown = 0.9;
      racer.x += racer.x < collider.x ? -0.22 : 0.22;
      state.burst(racer, '#c98a4a', 14, 300);
      if (racer.isPlayer) {
        audio.bump();
        state.shake = Math.max(state.shake, 0.45);
        state.announce('BARREL!', 0.8, 'small');
      }
      return;
    }
  }
}

// Kart-to-kart contact: a firm shove, a speed tax for whoever rear-ends,
// and no teleporting through each other on the racing line.
export function collideRacers(state) {
  const racers = state.racers;
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      const gap = Math.abs(a.progress - b.progress);
      if (gap > 560 || Math.abs(a.x - b.x) > 0.52) continue;
      const behind = a.progress < b.progress ? a : b;
      const ahead = behind === a ? b : a;
      if (behind.speed > ahead.speed) {
        behind.speed = ahead.speed * 0.92 + behind.speed * 0.08;
        if (behind.isPlayer || ahead.isPlayer) audio.bump();
        if (behind.isPlayer) state.shake = Math.max(state.shake, 0.3);
      }
      const push = (a.x <= b.x ? -1 : 1) * 0.012;
      a.x = clamp(a.x + push, -2.6, 2.6);
      b.x = clamp(b.x - push, -2.6, 2.6);
    }
  }
}

// AI movement lives in ai.js but shares this advance step.
export function advanceRacer(state, racer, dt) {
  racer.onShortcut = onShortcutStrip(racer);
  racer.offRoad = Math.abs(racer.x) > 1.02 && !racer.onShortcut;
  advance(state, racer, dt);
  collideWithWorld(state, racer);
}

export function respawnPlayer(state) {
  const p = state.player;
  p.x = 0;
  p.speed = Math.min(p.speed, RACE.maxSpeed * 0.35);
  p.drifting = false;
  p.driftCharge = 0;
  state.burst(p, '#5ec8e8', 18, 320);
  state.announce('BACK ON TRACK', 0.9, 'small');
}
