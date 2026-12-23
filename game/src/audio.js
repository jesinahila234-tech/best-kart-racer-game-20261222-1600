// All sound is synthesised with WebAudio: a puttering kart engine whose
// pitch follows speed, item jingles, thuds, countdown beeps and a gentle
// seaside melody loop. No audio files, no network.

class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.melodyTimer = null;
    this.melodyStep = 0;
  }

  // Browsers require a user gesture before audio can start.
  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    this.startEngine();
    this.startMelody();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  startEngine() {
    const ctx = this.ctx;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 28;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    this.engineOsc.connect(this.engineFilter);
    sub.connect(subGain).connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    sub.start();
    this.engineSub = sub;
  }

  // Called every frame with the player's speed fraction and drift state.
  updateEngine(speedPercent, racing, drifting) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const base = 52 + speedPercent * 165 + (drifting ? 22 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.06);
    this.engineSub.frequency.setTargetAtTime(base / 2, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(380 + speedPercent * 1500, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.045 + speedPercent * 0.05 : 0.012, t, 0.1);
  }

  tone(freq, duration, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  noise(duration, { gain = 0.14, filterFreq = 900, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const env = ctx.createGain();
    env.gain.value = gain;
    source.connect(filter).connect(env).connect(this.master);
    source.start(start);
  }

  pickup() {
    this.tone(880, 0.12, { type: 'triangle', gain: 0.18 });
    this.tone(1318, 0.16, { type: 'triangle', gain: 0.16, delay: 0.07 });
  }

  itemReady() {
    this.tone(1568, 0.14, { type: 'triangle', gain: 0.12 });
  }

  boost() {
    this.noise(0.5, { gain: 0.12, filterFreq: 1400 });
    this.tone(320, 0.45, { type: 'sawtooth', gain: 0.06, slideTo: 940 });
  }

  driftBoost(tier) {
    this.boost();
    if (tier >= 1) this.tone(1046, 0.2, { type: 'triangle', gain: 0.12, delay: 0.05 });
    if (tier >= 2) this.tone(1568, 0.3, { type: 'triangle', gain: 0.12, delay: 0.12 });
  }

  hit() {
    this.noise(0.25, { gain: 0.2, filterFreq: 300 });
    this.tone(220, 0.35, { type: 'square', gain: 0.1, slideTo: 70 });
  }

  shieldPop() {
    this.tone(1200, 0.25, { type: 'sine', gain: 0.16, slideTo: 2400 });
    this.noise(0.18, { gain: 0.08, filterFreq: 2600 });
  }

  slip() {
    this.tone(900, 0.4, { type: 'sine', gain: 0.14, slideTo: 180 });
  }

  planeLaunch() {
    this.noise(0.4, { gain: 0.07, filterFreq: 2200 });
    this.tone(660, 0.35, { type: 'triangle', gain: 0.08, slideTo: 1320 });
  }

  star() {
    [1046, 1318, 1568, 2093].forEach((f, i) =>
      this.tone(f, 0.22, { type: 'triangle', gain: 0.12, delay: i * 0.08 }));
  }

  bump() {
    this.noise(0.12, { gain: 0.14, filterFreq: 420 });
  }

  countBeep(final) {
    this.tone(final ? 1046 : 523, final ? 0.55 : 0.22, { type: 'square', gain: 0.12 });
  }

  lap() {
    this.tone(784, 0.16, { type: 'triangle', gain: 0.14 });
    this.tone(1046, 0.24, { type: 'triangle', gain: 0.14, delay: 0.12 });
  }

  finish() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.32, { type: 'triangle', gain: 0.15, delay: i * 0.16 }));
  }

  // A lazy pentatonic loop, like a music box drifting over the bay.
  startMelody() {
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const pattern = [0, 2, 4, 3, 2, 1, 2, 0, 0, 2, 4, 5, 4, 3, 2, 1];
    const bass = [130.81, 174.61, 196.0, 164.81];
    this.melodyTimer = window.setInterval(() => {
      if (!this.ctx || this.muted) return;
      const step = this.melodyStep++;
      const note = scale[pattern[step % pattern.length]];
      this.tone(note, 0.5, { type: 'triangle', gain: 0.045 });
      if (step % 4 === 0) {
        this.tone(bass[(step / 4) % bass.length], 1.4, { type: 'sine', gain: 0.06 });
      }
    }, 340);
  }
}

export const audio = new KartAudio();
