// TIDELINE GP — procedural WebAudio: engine, drift hiss, scrape, beeps, chimes.
// Starts only after the first user interaction; M toggles mute.

export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.noiseGain = null;
  }

  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);
    // Engine: sawtooth + lowpass, pitch follows speed.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter); filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start();
    // Noise loop for drift/scrape.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 1800;
    this.noiseGain = ctx.createGain(); this.noiseGain.gain.value = 0;
    noise.connect(band); band.connect(this.noiseGain); this.noiseGain.connect(this.master);
    noise.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  updateEngine(speedRatio, drifting, scraping, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 65 + speedRatio * 210;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedRatio * 0.05 : 0, t, 0.08);
    this.noiseGain.gain.setTargetAtTime(drifting ? 0.12 : scraping ? 0.2 : 0, t, 0.05);
  }

  beep(freq, dur = 0.14, type = 'square', gain = 0.16) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  countdownBeep(final) { this.beep(final ? 880 : 440, final ? 0.4 : 0.16); }
  lapChime() { this.beep(660, 0.12, 'triangle'); setTimeout(() => this.beep(990, 0.18, 'triangle'), 110); }
  boostWhoosh() { this.beep(220, 0.3, 'sawtooth', 0.1); }
  uiClick() { this.beep(520, 0.06, 'triangle', 0.1); }
  finishFanfare() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.beep(f, 0.28, 'triangle', 0.18), i * 130));
  }
}
