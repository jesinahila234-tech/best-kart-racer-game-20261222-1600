// Items: the pick-up lottery, using each tool, homing paper planes and
// dropped slip peels. Effects are deliberately readable — a hit spins the
// victim exactly once and costs a couple of seconds, never a whole race.

import { ITEM_DEFS, ITEM_IDS, RACE, clamp } from './config.js';
import { TRACK, segmentAt } from './track.js';
import { audio } from './audio.js';

// Position-aware lottery: the leader draws mostly defence, the tail draws
// the comeback tools. `place` is 1-based among the eight racers.
export function rollItem(place, rng) {
  const band = place <= 2 ? 'front' : place <= 5 ? 'mid' : 'back';
  let total = 0;
  for (const id of ITEM_IDS) total += ITEM_DEFS[id].weights[band];
  let pick = rng() * total;
  for (const id of ITEM_IDS) {
    pick -= ITEM_DEFS[id].weights[band];
    if (pick <= 0) return id;
  }
  return 'chili';
}

// A racer crosses an item-box row: claim a box if they are lined up with
// one and their hands are empty. Boxes refill after a few seconds so the
// next lap (and the tail of this one) still has something to fight over.
export function tryPickup(state, racer) {
  if (racer.item || racer.spinTimer > 0) return false;
  const seg = segmentAt(TRACK, racer.worldZ);
  for (const box of seg.boxes) {
    if (!box.active) continue;
    if (Math.abs(racer.x - box.x) < 0.42) {
      box.active = false;
      box.timer = 6;
      racer.item = rollItem(racer.place, state.rng);
      racer.itemHeldFor = 0;
      if (racer.isPlayer) {
        audio.pickup();
        state.announce(`${ITEM_DEFS[racer.item].name}!`, 1.1, 'small');
        state.burst(racer, '#ffd76a', 14, 260);
      }
      return true;
    }
  }
  return false;
}

export function updateBoxes(dt) {
  for (const seg of TRACK.segments) {
    for (const box of seg.boxes) {
      if (!box.active) {
        box.timer -= dt;
        if (box.timer <= 0) box.active = true;
      }
    }
  }
}

// The nearest rival strictly ahead, within homing range.
export function targetAhead(state, racer, maxGap = 11000) {
  let best = null;
  let bestGap = Infinity;
  for (const other of state.racers) {
    if (other === racer || other.finished) continue;
    const gap = other.progress - racer.progress;
    if (gap > 300 && gap < maxGap && gap < bestGap) {
      best = other;
      bestGap = gap;
    }
  }
  return best;
}

export function rivalBehind(state, racer, maxGap = 5000) {
  let best = null;
  let bestGap = Infinity;
  for (const other of state.racers) {
    if (other === racer) continue;
    const gap = racer.progress - other.progress;
    if (gap > 0 && gap < maxGap && gap < bestGap) {
      best = other;
      bestGap = gap;
    }
  }
  return best;
}

// Apply a hit to a racer, respecting comet-star immunity and bubble shield.
export function applyHit(state, victim, sourceLabel) {
  if (victim.starTimer > 0 || victim.spinTimer > 0) return 'immune';
  if (victim.shieldTimer > 0) {
    victim.shieldTimer = 0;
    state.burst(victim, '#5ec8e8', 22, 380);
    if (victim.isPlayer) {
      audio.shieldPop();
      state.announce('SHIELD SAVED YOU!', 1.2, 'small');
    }
    return 'shielded';
  }
  victim.spinTimer = 1.15;
  victim.spinAngle = 0;
  victim.speed *= 0.22;
  victim.driftCharge = 0;
  victim.drifting = false;
  state.burst(victim, '#fff6e3', 18, 320);
  if (victim.isPlayer) {
    audio.hit();
    state.shake = Math.max(state.shake, 0.55);
    state.announce(sourceLabel || 'SPUN OUT!', 1.3, 'small');
  }
  return 'spun';
}

export function useItem(state, racer) {
  const item = racer.item;
  if (!item || racer.spinTimer > 0) return false;
  racer.item = null;

  switch (item) {
    case 'chili':
      racer.boostTimer = Math.max(racer.boostTimer, 1.7);
      racer.boostPower = Math.max(racer.boostPower, 1.0);
      if (racer.isPlayer) { audio.boost(); state.announce('EMBER CHILI!', 0.9, 'small'); }
      state.burst(racer, '#f28c28', 16, 300);
      break;
    case 'bubble':
      racer.shieldTimer = 9;
      if (racer.isPlayer) { audio.itemReady(); state.announce('BUBBLE SHIELD UP', 1.0, 'small'); }
      break;
    case 'star':
      racer.starTimer = 5.5;
      racer.boostTimer = Math.max(racer.boostTimer, 5.5);
      racer.boostPower = Math.max(racer.boostPower, 0.72);
      if (racer.isPlayer) { audio.star(); state.announce('COMET STAR!', 1.1, 'small'); }
      state.burst(racer, '#ffd76a', 26, 420);
      break;
    case 'peel':
      state.peels.push({
        progress: racer.progress - 700,
        x: racer.x,
        owner: racer,
        age: 0,
        wobble: state.rng() * Math.PI * 2,
      });
      if (racer.isPlayer) state.announce('PEEL DROPPED', 0.9, 'small');
      break;
    case 'plane': {
      const target = targetAhead(state, racer, 16000);
      state.planes.push({
        progress: racer.progress + 500,
        x: racer.x,
        speed: Math.max(racer.speed + 3200, 9800),
        owner: racer,
        target,
        age: 0,
        bank: 0,
      });
      if (racer.isPlayer) { audio.planeLaunch(); state.announce('PAPER PLANE AWAY!', 1.0, 'small'); }
      break;
    }
    default:
      break;
  }
  return true;
}

// Paper planes home in on their target's line and spin them on arrival.
// With nobody ahead they simply sail on and fizzle out.
export function updatePlanes(state, dt) {
  for (let i = state.planes.length - 1; i >= 0; i--) {
    const plane = state.planes[i];
    plane.age += dt;
    plane.progress += plane.speed * dt;
    plane.bank = Math.sin(plane.age * 9) * 0.5;

    const target = plane.target && !plane.target.finished ? plane.target : null;
    if (target) {
      const gap = target.progress - plane.progress;
      plane.x += clamp(target.x - plane.x, -dt * 2.4, dt * 2.4);
      if (gap < 420 && Math.abs(target.x - plane.x) < 0.62) {
        const result = applyHit(state, target, 'PAPER PLANE HIT!');
        if (plane.owner.isPlayer && result === 'spun') {
          state.announce(`PLANE DOWNED ${target.name}!`, 1.4, 'small');
          audio.hit();
        }
        state.planes.splice(i, 1);
        continue;
      }
      if (gap < -1600) { // overshot: circle back once, then give up
        plane.target = null;
      }
    }
    if (plane.age > 4.5) state.planes.splice(i, 1);
  }
}

// Dropped peels wait on the tarmac. Anyone who clips one spins once; the
// owner is safe for the first second so dropping at speed is never suicide.
export function updatePeels(state, dt) {
  for (let i = state.peels.length - 1; i >= 0; i--) {
    const peel = state.peels[i];
    peel.age += dt;
    if (peel.age > 45) {
      state.peels.splice(i, 1);
      continue;
    }
    for (const racer of state.racers) {
      if (racer === peel.owner && peel.age < 1.2) continue;
      if (Math.abs(racer.progress - peel.progress) < 300 && Math.abs(racer.x - peel.x) < 0.4) {
        if (racer.speed > RACE.maxSpeed * 0.18) {
          const result = applyHit(state, racer, 'SLIP PEEL!');
          if (result === 'spun' && racer.isPlayer) audio.slip();
          if (result === 'spun' && peel.owner.isPlayer && !racer.isPlayer) {
            state.announce(`${racer.name} SLIPPED!`, 1.3, 'small');
          }
          state.peels.splice(i, 1);
          break;
        }
      }
    }
  }
}

// Comet-star contact: brushing a rival while invincible spins them.
export function updateStarContact(state) {
  for (const racer of state.racers) {
    if (racer.starTimer <= 0) continue;
    for (const other of state.racers) {
      if (other === racer) continue;
      if (Math.abs(other.progress - racer.progress) < 520 && Math.abs(other.x - racer.x) < 0.6) {
        applyHit(state, other, 'COMET STAR!');
      }
    }
  }
}
