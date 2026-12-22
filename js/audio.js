// Procedural sound: everything is synthesised with Web Audio, so there are no sound files to download.
export class GameAudio {
  constructor() { this.ctx = null; this.master = null; this.ready = false; this._hb = 0; }

  init(volume = 0.8) {
    if (this.ready) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = volume; this.master.connect(this.ctx.destination);
    this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.ready = true;
  }
  resume() { this.ctx?.resume?.(); }
  setVolume(v) { if (this.master) this.master.gain.value = v; }

  noise(dur, { type = 'lowpass', freq = 800, q = 1, gain = 0.3, attack = 0.005, out = this.master, when = 0 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + when, src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out); src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  tone(freq, dur, { type = 'sine', gain = 0.2, attack = 0.01, out = this.master, when = 0, slide = 0 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + when, o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  }

  // low drone + wind that runs for the whole night
  startAmbience() {
    if (!this.ready || this.amb) return;
    const c = this.ctx, bus = c.createGain(); bus.gain.value = 0.0; bus.connect(this.master);
    for (const [f, det] of [[55, 0], [55.4, 0], [82.5, 0], [110.3, 0]]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
      const g = c.createGain(); g.gain.value = 0.05; o.connect(lp).connect(g).connect(bus); o.start();
    }
    const wind = c.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 400; bp.Q.value = 0.6;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lg = c.createGain(); lg.gain.value = 250; lfo.connect(lg).connect(bp.frequency); lfo.start();
    const wg = c.createGain(); wg.gain.value = 0.06; wind.connect(bp).connect(wg).connect(bus); wind.start();
    bus.gain.linearRampToValueAtTime(1, c.currentTime + 4);
    // entity voice: filtered noise with a slow formant wobble, positioned in 3D
    const v = c.createBufferSource(); v.buffer = this.noiseBuf; v.loop = true;
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 300; f1.Q.value = 8;
    const vl = c.createOscillator(); vl.frequency.value = 0.4; const vlg = c.createGain(); vlg.gain.value = 140; vl.connect(vlg).connect(f1.frequency); vl.start();
    const growl = c.createOscillator(); growl.type = 'sawtooth'; growl.frequency.value = 48; const gg = c.createGain(); gg.gain.value = 0.25;
    this.voiceGain = c.createGain(); this.voiceGain.gain.value = 0;
    this.panner = c.createPanner(); this.panner.panningModel = 'HRTF'; this.panner.distanceModel = 'inverse'; this.panner.refDistance = 2; this.panner.rolloffFactor = 1.3;
    v.connect(f1).connect(this.voiceGain); growl.connect(gg).connect(this.voiceGain);
    this.voiceGain.connect(this.panner).connect(this.master); v.start(); growl.start();
    this.amb = { bus, stop: () => { bus.gain.linearRampToValueAtTime(0, c.currentTime + 2); } };
  }
  stopAmbience() { if (this.amb) { this.amb.stop(); this.voiceGain.gain.value = 0; this.amb = null; } }

  setListener(cam) {
    if (!this.ready) return;
    const l = this.ctx.listener, p = cam.position, f = cam.getWorldDirection(cam.userData._f || (cam.userData._f = cam.position.clone()));
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
    else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  }
  setEntity(pos, loud) {
    if (!this.panner) return;
    const pn = this.panner; if (pn.positionX) { pn.positionX.value = pos.x; pn.positionY.value = pos.y + 1.6; pn.positionZ.value = pos.z; } else pn.setPosition(pos.x, pos.y + 1.6, pos.z);
    this.voiceGain.gain.setTargetAtTime(loud, this.ctx.currentTime, 0.3);
  }
  // heartbeat speeds up with fear
  heartbeat(dt, fear) {
    if (!this.ready || fear < 0.25) { this._hb = 0; return; }
    this._hb -= dt; if (this._hb > 0) return;
    const bpm = 60 + fear * 90; this._hb = 60 / bpm;
    const g = 0.15 + fear * 0.35;
    this.tone(60, 0.18, { gain: g, slide: 0.6 }); this.tone(55, 0.16, { gain: g * 0.7, slide: 0.6, when: 0.16 });
  }
  footstep(kind) { this.noise(kind === 'run' ? 0.12 : 0.09, { freq: kind === 'run' ? 900 : 600, gain: kind === 'run' ? 0.22 : kind === 'crouch' ? 0.03 : 0.1, q: 0.7 }); }
  click() { this.tone(1800, 0.03, { type: 'square', gain: 0.05 }); this.noise(0.03, { type: 'highpass', freq: 3000, gain: 0.08 }); }
  pickup() { this.tone(660, 0.12, { type: 'triangle', gain: 0.15 }); this.tone(990, 0.18, { type: 'triangle', gain: 0.12, when: 0.08 }); }
  chime() { for (const [f, w] of [[523, 0], [659, 0.5], [784, 1.0], [523, 1.6]]) { this.tone(f, 2.2, { gain: 0.12, when: w }); this.tone(f * 2.01, 1.2, { gain: 0.04, when: w }); } }
  stinger() { this.tone(110, 1.6, { type: 'sawtooth', gain: 0.18, slide: 0.5 }); this.noise(1.2, { type: 'bandpass', freq: 2400, q: 3, gain: 0.25, attack: 0.02 }); this.tone(1400, 0.9, { type: 'square', gain: 0.04, slide: 1.4 }); }
  whisper() { for (let i = 0; i < 4; i++) this.noise(0.4, { type: 'bandpass', freq: 1800 + Math.random() * 1500, q: 6, gain: 0.08, when: i * 0.22, attack: 0.08 }); }
  banish() { this.tone(300, 1.0, { type: 'sawtooth', gain: 0.15, slide: 0.2 }); this.noise(0.8, { type: 'highpass', freq: 1500, gain: 0.2, attack: 0.01 }); }
  scream() { this.noise(1.6, { type: 'bandpass', freq: 1600, q: 1.2, gain: 0.9, attack: 0.01 }); this.tone(880, 1.4, { type: 'sawtooth', gain: 0.4, slide: 0.35 }); this.tone(140, 1.6, { type: 'square', gain: 0.35, slide: 0.5 }); }
  // light tarantella-style loop for the day service
  startMusic() {
    if (!this.ready || this.music) return;
    const bus = this.ctx.createGain(); bus.gain.value = 0; bus.connect(this.master); bus.gain.linearRampToValueAtTime(0.5, this.ctx.currentTime + 2);
    const prog = [[57, 60, 64], [62, 65, 69], [64, 68, 71], [57, 60, 64], [60, 64, 67], [65, 69, 72], [64, 68, 71], [64, 68, 71]];
    const mel = [76, 74, 72, 71, 72, 74, 76, 77, 76, 74, 72, 71, 69, 71, 72, 74, 76, 72, 69, 72, 76, 79, 77, 76, 74, 76, 74, 72, 71, 72, 71, 69];
    let step = 0;
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    const id = setInterval(() => {
      if (this.ctx.state !== 'running') return;
      const chord = prog[Math.floor(step / 6) % prog.length], beat = step % 6;
      this.tone(hz(chord[beat % 3] - 12), 0.25, { type: 'triangle', gain: 0.05, out: bus });
      if (beat === 0) this.tone(hz(chord[0] - 24), 0.5, { type: 'sine', gain: 0.08, out: bus });
      if (step % 2 === 0) { const n = mel[(step / 2) % mel.length]; this.tone(hz(n), 0.18, { type: 'triangle', gain: 0.045, out: bus }); this.tone(hz(n), 0.14, { type: 'triangle', gain: 0.03, out: bus, when: 0.07 }); }
      step++;
    }, 150);
    this.music = { bus, id };
  }
  stopMusic() { if (!this.music) return; const m = this.music; this.music = null; m.bus.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 2); setTimeout(() => clearInterval(m.id), 2200); }
  dawn() { for (const [f, w] of [[392, 0], [494, 0.4], [587, 0.8], [784, 1.3]]) this.tone(f, 3, { type: 'triangle', gain: 0.1, when: w, attack: 0.3 }); }
}
