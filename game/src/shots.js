// Deterministic screenshot staging. Each ?shot= scene places the real
// racers, items and HUD into a representative race moment — no fake
// overlays, no cover art — then the main loop simulates a few fixed steps
// so sparks, planes and confetti are genuinely mid-flight in the frame.

import { RACE, clamp } from './config.js';
import { TRACK } from './track.js';
import { syncWorldZ } from './physics.js';

export const SHOT_INPUTS = {
  cover: ['up'],
  grid: [],
  drift: ['up', 'left', 'drift'],
  finish: ['up'],
  results: [],
};

export const SHOT_STEPS = {
  cover: 34,
  grid: 0,
  drift: 20,
  finish: 16,
  results: 0,
};

function place(state, racer, progress, x, speedFrac) {
  racer.progress = progress;
  racer.x = x;
  racer.speed = RACE.maxSpeed * speedFrac;
  racer.lap = clamp(Math.floor(progress / TRACK.length) + 1, 1, RACE.laps);
  syncWorldZ(racer);
}

// Find a segment matching a predicate, searching from a lap fraction.
function findSegment(fromFrac, predicate) {
  const start = Math.floor(TRACK.totalSegments * fromFrac);
  for (let i = 0; i < TRACK.totalSegments; i++) {
    const seg = TRACK.segments[(start + i) % TRACK.totalSegments];
    if (predicate(seg)) return seg;
  }
  return TRACK.segments[start];
}

function progressAtSegment(segIndex, lap = 1) {
  return (lap - 1) * TRACK.length + segIndex * 200 - TRACK.startZ;
}

export function setupShot(state, name) {
  state.mode = 'race';
  state.raceTime = 74.6;
  state.bestLap = 41.2;
  state.lapTimes = [43.4];
  const [player, pico, sana, bruno, noa, felix, ivy, taro] = state.racers;

  if (name === 'grid') {
    state.mode = 'countdown';
    state.countdownTimer = 0.35; // the GO! frame
    state.raceTime = 0;
    state.bestLap = null;
    state.lapTimes = [];
    const gridOrder = [pico, sana, bruno, noa, felix, ivy, taro];
    gridOrder.forEach((racer, i) => {
      const row = Math.floor(i / 2);
      const col = i % 2;
      place(state, racer, -750 - row * 950, col === 0 ? -0.46 : 0.46, 0);
      racer.lean = 0;
    });
    // Player centred behind the pack so all eight karts read in frame.
    place(state, player, -4750, 0, 0);
    player.lean = 0;
    player.item = null;
    return;
  }

  if (name === 'cover') {
    // Lap 2, mid-pack on a fast right-hander with an item row coming up,
    // boost flames lit, rivals ahead and alongside.
    const seg = findSegment(0.5, (s) => s.boxes.length === 5);
    const base = progressAtSegment(seg.index - 36, 2);
    place(state, player, base, -0.3, 0.94);
    player.item = 'plane';
    player.boostTimer = 1.2;
    player.boostPower = 0.9;
    player.shieldTimer = 6;
    place(state, pico, base + 1950, 0.3, 0.93);
    place(state, sana, base + 1150, -0.55, 0.92);
    place(state, bruno, base + 620, 0.8, 0.94);
    place(state, noa, base - 520, -0.62, 0.95);
    place(state, felix, base - 1250, 0.3, 0.93);
    place(state, ivy, base - 2100, -0.25, 0.92);
    place(state, taro, base - 3050, 0.55, 0.9);
    pico.item = 'bubble';
    sana.item = null;
    return;
  }

  if (name === 'drift') {
    // Orange-tier drift through the harbour hairpin; a paper plane has
    // just spun the rival ahead while another kart challenges alongside.
    const seg = findSegment(0.5, (s) => s.curve < -3.8);
    const base = progressAtSegment(seg.index - 12, 2);
    place(state, player, base, 0.34, 0.88);
    player.item = 'bubble';
    player.drifting = true;
    player.driftDir = -1;
    player.driftCharge = 1.55;
    player.driftTier = 1;
    player.lean = -0.5;
    place(state, sana, base + 2250, -0.1, 0.4);
    sana.spinTimer = 0.85;
    sana.spinAngle = 2.4;
    place(state, pico, base + 4100, 0.45, 0.92);
    place(state, bruno, base + 980, -0.7, 0.9);
    place(state, noa, base - 780, 0.52, 0.93);
    place(state, felix, base - 1700, -0.4, 0.91);
    place(state, ivy, base - 2600, 0.15, 0.9);
    place(state, taro, base - 3600, -0.55, 0.88);
    state.planes.push({
      progress: sana.progress - 650,
      x: sana.x + 0.15,
      speed: 9800,
      owner: player,
      target: sana,
      age: 0.6,
      bank: 0.4,
    });
    for (let i = 0; i < 26; i++) state.spark(player, i % 3 ? '#f28c28' : '#ffd76a');
    return;
  }

  if (name === 'finish') {
    // Final lap, leading, gantry ahead, confetti already in the air and
    // the pack close enough behind to make first place feel earned.
    const total = RACE.laps * TRACK.length;
    const base = total - 4300;
    place(state, player, base, 0.05, 0.97);
    player.item = 'star';
    player.starTimer = 3.2;
    player.boostTimer = 1.4;
    player.boostPower = 0.8;
    place(state, pico, base - 980, -0.48, 0.95);
    place(state, sana, base - 1650, 0.5, 0.94);
    place(state, bruno, base - 2500, -0.2, 0.93);
    place(state, noa, base - 3400, 0.62, 0.92);
    place(state, felix, base - 4400, -0.58, 0.91);
    place(state, ivy, base - 5500, 0.25, 0.9);
    place(state, taro, base - 6700, -0.35, 0.89);
    state.raceTime = 128.4;
    state.lapTimes = [43.4, 42.1];
    state.bestLap = 42.1;
    for (let i = 0; i < 90; i++) state.confetti(player);
    return;
  }

  if (name === 'results') {
    const total = RACE.laps * TRACK.length;
    const order = [player, pico, sana, bruno, noa, felix, ivy, taro];
    order.forEach((racer, i) => {
      place(state, racer, total + 900 - i * 1500, (i % 2 ? 0.45 : -0.45), 0.35);
      racer.finished = true;
      racer.finishTime = 128.4 + i * 2.7 + (i % 3) * 0.4;
      racer.lap = RACE.laps;
    });
    place(state, player, total + 900, 0, 0.3);
    state.mode = 'finished';
    state.raceTime = 128.4;
    state.lapTimes = [43.4, 42.1, 42.9];
    state.bestLap = 42.1;
    for (let i = 0; i < 70; i++) state.confetti(player);
  }
}

// Messages and timers are set after the warm-up steps so they are at full
// strength in the captured frame.
export function finalizeShot(state, name) {
  if (name === 'cover') state.announce('LAP 2 — PAPER PLANE READY!', 3, 'small');
  if (name === 'drift') state.announce('PLANE DOWNED SANA!', 3, 'small');
  if (name === 'finish') state.announce('FINISH! 1st', 3, 'big');
  if (name === 'grid') state.countdownTimer = 0.35;
  if (name === 'drift') for (let i = 0; i < 34; i++) state.spark(state.player, i % 3 ? '#f28c28' : '#ffd76a');
  if (name === 'finish') for (let i = 0; i < 60; i++) state.confetti(state.player);
  state.message && (state.message.timer = state.message.duration);
}
