// Lantern Bay Grand Prix — main loop and race state machine.
// Title (attract scene) -> countdown on the grid -> 3-lap race -> results.
// Fixed-timestep simulation keeps physics identical at any refresh rate.

import { RACE, RACER_DEFS, VIEW, clamp, makeRng, ordinal } from './config.js';
import { TRACK } from './track.js';
import { input, installInput } from './input.js';
import { audio } from './audio.js';
import {
  advanceRacer, collideRacers, makeRacer, respawnPlayer,
  syncWorldZ, tickRacerTimers, updatePlayer,
} from './physics.js';
import { updateAI } from './ai.js';
import { updateBoxes, updatePeels, updatePlanes, updateStarContact, tryPickup, useItem } from './items.js';
import { renderScene } from './render.js';
import { drawHud, drawTitle } from './hud.js';
import { SHOT_INPUTS, SHOT_STEPS, finalizeShot, setupShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const startButton = document.getElementById('start-btn');

const CONFETTI_COLORS = ['#ffd76a', '#e85d9e', '#5ec8e8', '#f28c28', '#3f9e4d', '#fff6e3'];

function createState() {
  const racers = RACER_DEFS.map((def, i) => makeRacer(def, i));
  const state = {
    mode: 'title', // title | countdown | race | finished
    paused: false,
    showHelp: false,
    time: 0,
    raceTime: 0,
    countdownTimer: 0,
    lastCountBeep: 99,
    racers,
    player: racers[0],
    planes: [],
    peels: [],
    particles: [],
    message: null,
    shake: 0,
    skyOffset: 0,
    lapTimes: [],
    lapStartTime: 0,
    bestLap: null,
    playerLapSeen: 1,
    rng: makeRng(987654321),
    shotMode: null,

    announce(text, duration = 1.6, size = 'big') {
      this.message = { text, duration, timer: duration, size };
    },

    burst(racer, color, count, power) {
      for (let i = 0; i < count; i++) {
        const angle = this.rng() * Math.PI * 2;
        this.particles.push({
          progress: racer.progress + (this.rng() - 0.5) * 300,
          x: racer.x + (this.rng() - 0.5) * 0.4,
          height: 140 + this.rng() * 260,
          vProgress: Math.cos(angle) * power * 0.6 + racer.speed * 0.45,
          vX: Math.sin(angle) * 0.9,
          vHeight: 160 + this.rng() * power,
          gravity: 620,
          life: 0.55 + this.rng() * 0.5,
          maxLife: 1.05,
          color,
          size: 42 + this.rng() * 60,
          shape: 'dot',
          rotation: 0,
        });
      }
    },

    spark(racer, color) {
      const side = this.rng() < 0.5 ? -1 : 1;
      this.particles.push({
        progress: racer.progress - 110,
        x: racer.x + side * 0.34,
        height: 50,
        vProgress: racer.speed * 0.42,
        vX: side * (0.7 + this.rng() * 0.9) - (racer.driftDir || 0) * 0.5,
        vHeight: 120 + this.rng() * 260,
        gravity: 900,
        life: 0.4 + this.rng() * 0.35,
        maxLife: 0.75,
        color,
        size: 30 + this.rng() * 42,
        shape: 'dot',
        rotation: 0,
      });
    },

    dust(racer, color) {
      this.particles.push({
        progress: racer.progress - 300,
        x: racer.x + (this.rng() - 0.5) * 0.6,
        height: 70 + this.rng() * 90,
        vProgress: racer.speed * 0.35,
        vX: (this.rng() - 0.5) * 0.8,
        vHeight: 90 + this.rng() * 130,
        gravity: 240,
        life: 0.6 + this.rng() * 0.5,
        maxLife: 1.1,
        color,
        size: 80 + this.rng() * 110,
        shape: 'dot',
        rotation: 0,
      });
    },

    confetti(racer) {
      this.particles.push({
        progress: racer.progress + (this.rng() - 0.5) * 2600,
        x: racer.x + (this.rng() - 0.5) * 2.2,
        height: 520 + this.rng() * 950,
        vProgress: racer.speed * 0.55,
        vX: (this.rng() - 0.5) * 0.7,
        vHeight: -60 - this.rng() * 160,
        gravity: 300,
        life: 1.6 + this.rng() * 1.4,
        maxLife: 3,
        color: CONFETTI_COLORS[Math.floor(this.rng() * CONFETTI_COLORS.length)],
        size: 70 + this.rng() * 70,
        shape: 'confetti',
        rotation: this.rng() * Math.PI * 2,
      });
    },
  };
  return state;
}

const state = createState();

// ------------------------------------------------------------ race setup ---
function resetTrackPickups() {
  for (const seg of TRACK.segments) {
    for (const box of seg.boxes) {
      box.active = true;
      box.timer = 0;
    }
  }
}

function placeOnGrid() {
  // Player starts seventh: close enough to fight for the lead by lap one,
  // far enough back that the opening corners are busy.
  const gridOrder = [1, 2, 3, 4, 5, 6, 0, 7];
  gridOrder.forEach((racerIndex, slot) => {
    const racer = state.racers[racerIndex];
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    racer.progress = -750 - row * 950;
    racer.x = col === 0 ? -0.46 : 0.46;
    racer.speed = 0;
    racer.lap = 1;
    racer.finished = false;
    racer.finishTime = null;
    racer.item = null;
    racer.boostTimer = 0;
    racer.shieldTimer = 0;
    racer.starTimer = 0;
    racer.spinTimer = 0;
    racer.drifting = false;
    racer.driftCharge = 0;
    racer.lean = 0;
    racer.aiLane = racer.x;
    syncWorldZ(racer);
  });
  state.planes = [];
  state.peels = [];
  state.particles = [];
  resetTrackPickups();
  computePlaces();
}

function startRace() {
  audio.ensureStarted();
  placeOnGrid();
  state.mode = 'countdown';
  state.countdownTimer = 3.4;
  state.lastCountBeep = 99;
  state.raceTime = 0;
  state.lapTimes = [];
  state.bestLap = null;
  state.lapStartTime = 0;
  state.playerLapSeen = 1;
  state.paused = false;
  state.message = null;
  input.throttleHeldFor = 0;
  syncStartButton();
}

function computePlaces() {
  const ordered = [...state.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ordered.forEach((racer, i) => { racer.place = i + 1; });
}

// --------------------------------------------------------------- updates ---
function updateParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    p.progress += p.vProgress * dt;
    p.x += p.vX * dt;
    p.height += p.vHeight * dt;
    p.vHeight -= p.gravity * dt;
    if (p.height < 20) {
      p.height = 20;
      p.vHeight = Math.abs(p.vHeight) * 0.35;
    }
    p.rotation += dt * 7;
  }
}

function checkLapAndFinish() {
  const total = RACE.laps * TRACK.length;
  for (const racer of state.racers) {
    racer.lap = clamp(Math.floor(racer.progress / TRACK.length) + 1, 1, RACE.laps);
    if (!racer.finished && racer.progress >= total) {
      racer.finished = true;
      racer.finishTime = state.raceTime;
      if (!racer.isPlayer && state.mode === 'race') {
        state.announce(`${racer.name} FINISHED ${ordinal(racer.place)}`, 1.6, 'small');
      }
    }
  }

  const player = state.player;
  if (player.lap > state.playerLapSeen && state.mode === 'race') {
    const lapTime = state.raceTime - state.lapStartTime;
    state.lapTimes.push(lapTime);
    if (!state.bestLap || lapTime < state.bestLap) state.bestLap = lapTime;
    state.lapStartTime = state.raceTime;
    state.playerLapSeen = player.lap;
    audio.lap();
    if (player.lap === RACE.laps) state.announce('FINAL LAP!', 1.8, 'big');
    else state.announce(`LAP ${player.lap}`, 1.5, 'big');
  }

  if (player.finished && state.mode === 'race') {
    state.mode = 'finished';
    audio.finish();
    for (let i = 0; i < 130; i++) state.confetti(player);
    state.announce(player.place === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(player.place)}`, 2.4, 'big');
    // Projected times for rivals still on track, so the board is complete.
    for (const racer of state.racers) {
      if (!racer.finished) {
        racer.finishTime = state.raceTime + (total - racer.progress) / (RACE.maxSpeed * 0.8);
      }
    }
    computePlaces();
    syncStartButton();
  }
}

function updateRace(dt) {
  state.raceTime += dt;
  for (const racer of state.racers) tickRacerTimers(racer, dt);

  updatePlayer(state, dt);
  tryPickup(state, state.player);
  for (const racer of state.racers) {
    if (!racer.isPlayer) updateAI(state, racer, dt);
  }
  collideRacers(state);
  updatePlanes(state, dt);
  updatePeels(state, dt);
  updateStarContact(state);
  updateBoxes(dt);
  computePlaces();
  checkLapAndFinish();
}

function updateCountdown(dt) {
  state.countdownTimer -= dt;
  const whole = Math.ceil(state.countdownTimer - 0.4);
  if (whole !== state.lastCountBeep && whole >= 0) {
    state.lastCountBeep = whole;
    audio.countBeep(whole === 0);
  }
  // Karts rock on their brakes, engines revving.
  for (const racer of state.racers) {
    racer.lean = Math.sin(state.time * 9 + racer.index * 1.7) * 0.03;
  }
  if (input.isDown('up')) input.throttleHeldFor += dt;
  else input.throttleHeldFor = 0;

  if (state.countdownTimer <= 0) {
    state.mode = 'race';
    state.raceTime = 0;
    state.lapStartTime = 0;
    // Rocket start: throttle tapped in just before GO, not held throughout.
    if (input.isDown('up') && input.throttleHeldFor > 0.04 && input.throttleHeldFor < 1.05) {
      state.player.boostTimer = 1.1;
      state.player.boostPower = 0.85;
      state.announce('ROCKET START!', 1.3, 'big');
      audio.boost();
    } else {
      state.announce('GO!', 0.9, 'big');
    }
    syncStartButton();
  }
}

function updateFinished(dt) {
  // The player coasts down while rivals complete their laps behind the
  // results board; confetti keeps falling for the winner.
  const player = state.player;
  player.speed = Math.max(0, player.speed - RACE.naturalDecel * 1.4 * dt);
  player.x += (0 - player.x) * dt * 0.8;
  advanceRacer(state, player, dt);
  for (const racer of state.racers) {
    tickRacerTimers(racer, dt);
    if (!racer.isPlayer) updateAI(state, racer, dt);
  }
  updatePlanes(state, dt);
  updatePeels(state, dt);
  if (state.rng() < 0.25) state.confetti(player);
}

function update(dt) {
  state.time += dt;
  state.shake = Math.max(0, state.shake - dt * 1.9);
  if (state.message) {
    state.message.timer -= dt;
    if (state.message.timer <= 0) state.message = null;
  }
  const playerSeg = TRACK.segments[
    ((Math.floor(state.player.worldZ / 200) % TRACK.totalSegments) + TRACK.totalSegments) % TRACK.totalSegments
  ];
  const speedPercent = state.player.speed / RACE.maxSpeed;
  state.skyOffset += playerSeg.curve * speedPercent * dt * 0.16 + input.steerAxis() * speedPercent * dt * 0.05;

  if (state.paused) return;
  if (state.mode === 'countdown') updateCountdown(dt);
  else if (state.mode === 'race') updateRace(dt);
  else if (state.mode === 'finished') updateFinished(dt);
  else {
    // Title attract: gentle camera sway over the parked grid.
    state.player.x = Math.sin(state.time * 0.4) * 0.22;
    state.skyOffset += dt * 0.012;
  }
  updateParticles(dt);
  audio.updateEngine(
    clamp(state.player.speed / RACE.maxSpeed, 0, 1.3),
    state.mode === 'race' || state.mode === 'finished',
    state.player.drifting,
  );
}

// ----------------------------------------------------------------- input ---
function handleEvents() {
  for (const event of input.drainEvents()) {
    if (event === 'mute') {
      audio.setMuted(!audio.muted);
      state.announce(audio.muted ? 'SOUND OFF' : 'SOUND ON', 0.9, 'small');
    } else if (event === 'help') {
      state.showHelp = !state.showHelp;
    } else if (event === 'pause') {
      if (state.mode === 'race' || state.mode === 'countdown') state.paused = !state.paused;
    } else if (event === 'respawn') {
      if (state.mode === 'race') respawnPlayer(state);
    } else if (event === 'item') {
      if (state.mode === 'title' || state.mode === 'finished') startRace();
      else if (state.mode === 'race' && !state.paused) useItem(state, state.player);
    }
  }
}

function syncStartButton() {
  if (state.mode === 'title') {
    startButton.textContent = '🏁 START RACE';
    startButton.classList.remove('hidden');
  } else if (state.mode === 'finished') {
    startButton.textContent = '🏁 RACE AGAIN';
    startButton.classList.remove('hidden');
    startButton.classList.add('results');
  } else {
    startButton.classList.add('hidden');
    startButton.classList.remove('results');
  }
}

startButton.addEventListener('click', () => {
  audio.ensureStarted();
  if (state.mode === 'title' || state.mode === 'finished') startRace();
});

installInput(canvas, () => audio.ensureStarted());

// ------------------------------------------------------------------ boot ---
placeOnGrid();
state.mode = 'title';
syncStartButton();

const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam && SHOT_INPUTS[shotParam]) {
  state.shotMode = shotParam;
  state.rng = makeRng(424242);
  setupShot(state, shotParam);
  computePlaces();
  for (const action of SHOT_INPUTS[shotParam]) input.held.add(action);
  const steps = SHOT_STEPS[shotParam];
  for (let i = 0; i < steps; i++) update(1 / 60);
  input.held.clear();
  computePlaces();
  finalizeShot(state, shotParam);
  startButton.classList.add('hidden');
}

function frame() {
  renderScene(ctx, state);
  if (state.mode === 'title' && !state.shotMode) drawTitle(ctx, state);
  else drawHud(ctx, state);
}

if (state.shotMode) {
  // Frozen deterministic frame for screenshots: render the staged moment.
  frame();
  window.setInterval(frame, 250);
} else {
  let last = performance.now();
  let accumulator = 0;
  const step = 1 / 60;
  const loop = (now) => {
    accumulator += Math.min(0.12, (now - last) / 1000);
    last = now;
    handleEvents();
    while (accumulator >= step) {
      update(step);
      accumulator -= step;
    }
    frame();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
