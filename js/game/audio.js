// Procedural audio (no sound files), built on the Meadowfield sound system's approach: a Web Audio graph unlocked on the
// first click/key, shaped oscillator tones and filtered-noise bursts. Buses: master -> music / sfx. Sounds in the world
// are panned and attenuated by distance from the listener (the local player), relative to the camera's heading.
export class Sound {
  constructor(settings) {
    this.set = settings; this.ctx = null; this.listener = { x: 0, z: 0, yaw: 0 }; this.voices = 0;
    const tap = () => this.unlock();
    for (const ev of ['click', 'keydown', 'pointerup', 'touchend']) document.addEventListener(ev, tap, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend(); else this.ctx.resume(); });
  }
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    if (!this.ctx) {
      try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { this.ctx = new AC(); }
      const c = this.ctx;
      this.master = c.createGain(); this.master.connect(c.destination);
      this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.connect(this.master);
      this.sfx = c.createGain(); this.sfx.connect(this.comp);
      this.music = c.createGain(); this.music.connect(this.master);
      this.meter = c.createAnalyser(); this.meter.fftSize = 512; this.master.connect(this.meter);
      const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;
      this.apply();
    }
    if (this.ctx.state !== 'running') { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => { }); }
  }
  get ok() { return this.ctx && this.ctx.state === 'running'; }
  level() { if (!this.meter) return 0; const a = new Float32Array(this.meter.fftSize); this.meter.getFloatTimeDomainData(a); let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length); }
  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, S = this.set;
    this.master.gain.setTargetAtTime(S.mute ? 0 : (S.master ?? 0.8), t, 0.05);
    this.sfx.gain.setTargetAtTime(S.sfx ?? 0.8, t, 0.05);
    this.music.gain.setTargetAtTime((S.music ?? 0.5) * 0.55, t, 0.2);
  }
  // spatial output node for a world position (null = 2D)
  out(x, z, range = 120, vol = 1) {
    const c = this.ctx, g = c.createGain();
    let gain = vol, pan = 0;
    if (x !== undefined && x !== null) {
      const L = this.listener, dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz);
      if (d > range) return null;
      gain *= Math.pow(1 - d / range, 1.6);
      const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
      pan = Math.max(-1, Math.min(1, (dx * rx + dz * rz) / 30));
    }
    if (gain < 0.004) return null;
    g.gain.value = gain;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfx); }
    else g.connect(this.sfx);
    setTimeout(() => { try { g.disconnect(); } catch (e) { } }, 4000);
    return g;
  }
  tone(dst, { f0, f1 = f0, type = 'sine', at = 0, dur = 0.3, vol = 0.2, lp = 2000, att = 0.005, q = 0.7 }) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(dst); o.start(t); o.stop(t + dur + 0.05);
  }
  burst(dst, { at = 0, dur = 0.15, vol = 0.3, type = 'lowpass', f = 1200, q = 0.7, f1 = null, att = 0.002 }) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), g = c.createGain(), fl = c.createBiquadFilter();
    s.buffer = this.noise; fl.type = type; fl.frequency.setValueAtTime(f, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur); fl.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dst); s.start(t, Math.random() * 0.6); s.stop(t + dur + 0.05);
  }

  // ------------------------------------------------------------------ guns
  shot(w, x, z, local = false) {
    if (!this.ok) return;
    const o = this.out(local ? null : x, z, 160, local ? 0.9 : 0.75); if (!o) return;
    const P = {
      pistol: [2200, 0.13, 0.55, 150, 0.12], smg: [2600, 0.09, 0.45, 170, 0.08], shotgun: [1300, 0.4, 0.8, 90, 0.3],
      rifle: [2400, 0.14, 0.6, 130, 0.12], dmr: [1900, 0.5, 0.75, 95, 0.32], lmg: [2000, 0.15, 0.62, 110, 0.13],
    }[w] || [2000, 0.12, 0.5, 140, 0.1];
    this.burst(o, { dur: P[1], vol: P[2], f: P[0], f1: 500, type: 'lowpass' });
    this.burst(o, { dur: 0.03, vol: P[2] * 0.6, f: 4500, type: 'highpass' });
    this.tone(o, { f0: P[3], f1: 40, type: 'sine', dur: P[4] + 0.05, vol: 0.55, lp: 400 });
    if (w === 'dmr' || w === 'shotgun') this.burst(o, { at: 0.08, dur: 0.6, vol: 0.12, f: 700, f1: 200 });   // tail / echo
  }
  dry() { if (!this.ok) return; const o = this.out(null); this.tone(o, { f0: 1800, f1: 1200, type: 'square', dur: 0.04, vol: 0.06, lp: 3000 }); }
  reload(w) {
    if (!this.ok) return; const o = this.out(null);
    this.burst(o, { dur: 0.05, vol: 0.18, f: 3000, type: 'bandpass', q: 3 }); this.tone(o, { f0: 600, f1: 300, type: 'square', dur: 0.05, vol: 0.05, lp: 1500 });
    const t2 = w === 'shotgun' ? 0.5 : 0.55;
    this.burst(o, { at: t2, dur: 0.06, vol: 0.22, f: 2600, type: 'bandpass', q: 3 }); this.tone(o, { at: t2, f0: 900, f1: 500, type: 'square', dur: 0.05, vol: 0.05, lp: 1800 });
  }
  reloadDone() { if (!this.ok) return; const o = this.out(null); this.burst(o, { dur: 0.04, vol: 0.2, f: 3500, type: 'bandpass', q: 4 }); this.tone(o, { at: 0.06, f0: 1200, f1: 700, type: 'square', dur: 0.04, vol: 0.05, lp: 2500 }); }
  hitmark(head) { if (!this.ok) return; const o = this.out(null); this.tone(o, { f0: head ? 1500 : 1100, f1: head ? 1300 : 950, type: 'triangle', dur: 0.05, vol: head ? 0.16 : 0.09, lp: 4000 }); if (head) this.burst(o, { dur: 0.12, vol: 0.2, f: 900, f1: 300 }); }
  melee(hit) { if (!this.ok) return; const o = this.out(null); this.burst(o, { dur: 0.14, vol: 0.2, f: 2500, f1: 600, type: 'bandpass', q: 1.5 }); if (hit) { this.burst(o, { at: 0.05, dur: 0.12, vol: 0.4, f: 500 }); this.tone(o, { at: 0.05, f0: 120, f1: 60, dur: 0.15, vol: 0.4, lp: 300 }); } }
  boom(x, z) {
    if (!this.ok) return; const o = this.out(x, z, 260, 1.2); if (!o) return;
    this.burst(o, { dur: 1.4, vol: 0.9, f: 900, f1: 80 }); this.tone(o, { f0: 90, f1: 28, dur: 1.0, vol: 0.9, lp: 200 }); this.burst(o, { at: 0.02, dur: 0.08, vol: 0.5, f: 5000, type: 'highpass' });
  }
  thrown() { if (!this.ok) return; const o = this.out(null); this.burst(o, { dur: 0.2, vol: 0.12, f: 1500, f1: 400, type: 'bandpass' }); }

  // ------------------------------------------------------------------ zombies & players
  groan(x, z, runner) {
    if (!this.ok || this.voices > 5) return;
    const o = this.out(x, z, 70, runner ? 0.55 : 0.45); if (!o) return;
    const c = this.ctx, t = c.currentTime, dur = 0.8 + Math.random() * 0.9, f = (runner ? 110 : 70) + Math.random() * 40;
    const osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.setValueAtTime(f, t); osc.frequency.linearRampToValueAtTime(f * (0.75 + Math.random() * 0.2), t + dur);
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5 + Math.random() * 4; vg.gain.value = f * 0.06; vib.connect(vg); vg.connect(osc.frequency);
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 4; f1.frequency.setValueAtTime(450 + Math.random() * 200, t); f1.frequency.linearRampToValueAtTime(700 + Math.random() * 300, t + dur * 0.5); f1.frequency.linearRampToValueAtTime(380, t + dur);
    const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 6; f2.frequency.value = 1100 + Math.random() * 400;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.12); g.gain.setValueAtTime(0.5, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const g2 = c.createGain(); g2.gain.value = 0.35;
    osc.connect(f1); osc.connect(f2); f1.connect(g); f2.connect(g2); g2.connect(g); g.connect(o);
    this.burst(o, { dur: dur * 0.9, vol: 0.08, f: 800, type: 'bandpass', q: 1.2, att: 0.1 });
    osc.start(t); vib.start(t); osc.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
    this.voices++; setTimeout(() => this.voices--, dur * 1000);
  }
  zattack(x, z) { if (!this.ok) return; const o = this.out(x, z, 50, 0.6); if (!o) return; this.tone(o, { f0: 160, f1: 90, type: 'sawtooth', dur: 0.35, vol: 0.3, lp: 900, att: 0.03 }); this.burst(o, { dur: 0.3, vol: 0.18, f: 1400, type: 'bandpass', q: 2 }); }
  hurt() { if (!this.ok) return; const o = this.out(null); this.burst(o, { dur: 0.18, vol: 0.5, f: 600, f1: 150 }); this.tone(o, { f0: 140, f1: 70, type: 'triangle', dur: 0.25, vol: 0.45, lp: 600 }); }
  zdeath(x, z) { if (!this.ok) return; const o = this.out(x, z, 70, 0.5); if (!o) return; this.tone(o, { f0: 120, f1: 45, type: 'sawtooth', dur: 0.6, vol: 0.25, lp: 700, att: 0.02 }); this.burst(o, { at: 0.35, dur: 0.15, vol: 0.25, f: 400 }); }
  splat(x, z) { if (!this.ok) return; const o = this.out(x, z, 60, 0.5); if (!o) return; this.burst(o, { dur: 0.18, vol: 0.35, f: 700, f1: 180 }); }
  rise(x, z) { if (!this.ok) return; const o = this.out(x, z, 50, 0.4); if (!o) return; this.burst(o, { dur: 0.7, vol: 0.25, f: 300, f1: 120, att: 0.1 }); }
  down() { if (!this.ok) return; const o = this.out(null); [196, 185, 165, 147].forEach((f, i) => this.tone(o, { f0: f, type: 'sawtooth', at: i * 0.25, dur: 0.6, vol: 0.12, lp: 700 })); }

  // ------------------------------------------------------------------ UI / stings
  buy() { if (!this.ok) return; const o = this.out(null); this.burst(o, { dur: 0.08, vol: 0.25, f: 4000, type: 'bandpass', q: 3 }); this.tone(o, { f0: 1320, type: 'triangle', at: 0.04, dur: 0.25, vol: 0.18, lp: 5000 }); this.tone(o, { f0: 1760, type: 'triangle', at: 0.13, dur: 0.4, vol: 0.18, lp: 5000 }); }
  denied() { if (!this.ok) return; const o = this.out(null); this.tone(o, { f0: 110, type: 'square', dur: 0.25, vol: 0.12, lp: 600 }); this.tone(o, { f0: 104, type: 'square', at: 0.02, dur: 0.25, vol: 0.12, lp: 600 }); }
  door() { if (!this.ok) return; const o = this.out(null); this.burst(o, { dur: 1.2, vol: 0.3, f: 300, f1: 120, att: 0.05 }); for (let i = 0; i < 8; i++) this.burst(o, { at: i * 0.11, dur: 0.06, vol: 0.12, f: 2200, type: 'bandpass', q: 4 }); this.tone(o, { f0: 60, f1: 40, dur: 1.0, vol: 0.3, lp: 200 }); }
  perk() { if (!this.ok) return; const o = this.out(null); [523, 659, 784, 1047].forEach((f, i) => this.tone(o, { f0: f, type: 'triangle', at: i * 0.07, dur: 0.6, vol: 0.12, lp: 5000 })); }
  click() { if (!this.ok) return; const o = this.out(null); this.tone(o, { f0: 700, type: 'triangle', dur: 0.05, vol: 0.06, lp: 3000 }); }
  roundStart() {
    if (!this.ok) return; const o = this.out(null);
    // an ominous low brass stab and a timpani roll: D minor with a flat-five shiver
    this.tone(o, { f0: 55, f1: 50, type: 'sine', dur: 2.2, vol: 0.6, lp: 200, att: 0.02 });
    for (let i = 0; i < 10; i++) this.burst(o, { at: i * 0.06, dur: 0.25, vol: 0.05 + i * 0.02, f: 220 });
    [73.4, 87.3, 110, 103.8].forEach((f, i) => { this.tone(o, { f0: f, type: 'sawtooth', at: 0.6, dur: 2.4, vol: 0.12, lp: 600 + i * 100, att: 0.15 }); this.tone(o, { f0: f * 2, type: 'sawtooth', at: 0.6, dur: 2.2, vol: 0.05, lp: 900, att: 0.2 }); });
    this.burst(o, { at: 0.6, dur: 1.6, vol: 0.35, f: 160, f1: 60 });
  }
  roundEnd() {
    if (!this.ok) return; const o = this.out(null);
    [[146.8, 0], [130.8, 0.45], [110, 0.9], [98, 1.35]].forEach(([f, a]) => { this.tone(o, { f0: f, type: 'sawtooth', at: a, dur: 1.2, vol: 0.12, lp: 800, att: 0.05 }); this.tone(o, { f0: f * 1.5, type: 'triangle', at: a, dur: 1.2, vol: 0.06, lp: 1200 }); });
  }
  over() { if (!this.ok) return; const o = this.out(null); [[98, 0], [92.5, 0.6], [73.4, 1.2]].forEach(([f, a]) => this.tone(o, { f0: f, f1: f * 0.98, type: 'sawtooth', at: a, dur: 2.2, vol: 0.18, lp: 600, att: 0.1 })); this.tone(o, { f0: 41, f1: 30, dur: 4, vol: 0.5, lp: 150, at: 1.2 }); }

  // ------------------------------------------------------------------ opening cutscene (all generated)
  // continuous layers: cabin hum, engines (pitch = thrust), runway/taxi rumble. setCine({hum, eng, pitch, rumble}) every frame.
  cineStart() {
    if (!this.ctx || this.cine) return;
    const c = this.ctx, bus = c.createGain(); bus.gain.value = 1; bus.connect(this.sfx);
    const noise = () => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(); return s; };
    const mk = (f, type) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
    // hum: low air noise + a soft tone
    const hn = noise(), hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 380; const hg = c.createGain(); hg.gain.value = 0;
    const ht = mk(118, 'sine'), htg = c.createGain(); htg.gain.value = 0.12; ht.connect(htg); htg.connect(hg);
    hn.connect(hf); hf.connect(hg); hg.connect(bus);
    // engines: a whine + a roar
    const en = noise(), ef = c.createBiquadFilter(); ef.type = 'bandpass'; ef.frequency.value = 900; ef.Q.value = 0.8;
    const ew = mk(1800, 'sine'), ewg = c.createGain(); ewg.gain.value = 0.03; ew.connect(ewg);
    const eb = mk(55, 'sawtooth'), ebf = c.createBiquadFilter(); ebf.type = 'lowpass'; ebf.frequency.value = 180; const ebg = c.createGain(); ebg.gain.value = 0.25; eb.connect(ebf); ebf.connect(ebg);
    const eg = c.createGain(); eg.gain.value = 0; en.connect(ef); ef.connect(eg); ewg.connect(eg); ebg.connect(eg); eg.connect(bus);
    // rumble: rolling on concrete, with little bumps
    const rn = noise(), rf = c.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 140; const rg = c.createGain(); rg.gain.value = 0;
    const lfo = mk(7, 'square'), lg = c.createGain(); lg.gain.value = 0.25; lfo.connect(lg); lg.connect(rg.gain);
    rn.connect(rf); rf.connect(rg); rg.connect(bus);
    this.cine = { bus, hg, eg, ef, ew, eb, rg, lfo, nodes: [hn, ht, en, ew, eb, rn, lfo] };
  }
  setCine({ hum = 0, eng = 0, pitch = 0.5, rumble = 0 }) {
    const C = this.cine; if (!C) return; const t = this.ctx.currentTime;
    C.hg.gain.setTargetAtTime(hum * 0.5, t, 0.3);
    C.eg.gain.setTargetAtTime(eng * 0.42, t, 0.25);
    C.ef.frequency.setTargetAtTime(500 + pitch * 1500, t, 0.4); C.ew.frequency.setTargetAtTime(900 + pitch * 2600, t, 0.6); C.eb.frequency.setTargetAtTime(40 + pitch * 50, t, 0.5);
    C.rg.gain.setTargetAtTime(rumble * 0.6, t, 0.15); C.lfo.frequency.setTargetAtTime(3 + rumble * 9, t, 0.3);
  }
  cineStop(fade = 0.6) {
    const C = this.cine; if (!C) return; this.cine = null; const t = this.ctx.currentTime;
    C.bus.gain.setTargetAtTime(0.0001, t, fade / 3);
    setTimeout(() => { for (const n of C.nodes) { try { n.stop(); } catch (e) { } } try { C.bus.disconnect(); } catch (e) { } }, fade * 1000 + 400);
  }
  ding(off = false) { if (!this.ok) return; const o = this.out(null); const [a, b] = off ? [880, 660] : [660, 880]; this.tone(o, { f0: a, type: 'sine', dur: 1.2, vol: 0.18, lp: 5000 }); if (!off) this.tone(o, { f0: b, type: 'sine', at: 0.0, dur: 0.01, vol: 0.0001 }); this.tone(o, { f0: a * 2, type: 'sine', dur: 0.6, vol: 0.03, lp: 6000 }); }
  // a muffled PA voice: formant-filtered chirps, no words (the subtitle carries them)
  pa(dur = 3) {
    if (!this.ok) return; const c = this.ctx, o = this.out(null), t = c.currentTime;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1200; bp.Q.value = 1.1; const g = c.createGain(); g.gain.value = 0.0001; bp.connect(g); g.connect(o);
    const v = c.createOscillator(); v.type = 'sawtooth'; v.frequency.value = 125; v.connect(bp);
    const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const ng = c.createGain(); ng.gain.value = 0.25; n.connect(ng); ng.connect(bp);
    for (let k = 0; k < dur * 4.5; k++) {   // syllables
      const at = t + 0.15 + k / 4.5 + Math.random() * 0.05, on = Math.random() > 0.12;
      g.gain.setTargetAtTime(on ? 0.16 + Math.random() * 0.06 : 0.0001, at, 0.02); g.gain.setTargetAtTime(0.02, at + 0.13, 0.03);
      v.frequency.setTargetAtTime(105 + Math.random() * 45, at, 0.04); bp.frequency.setTargetAtTime(700 + Math.random() * 1400, at, 0.03);
    }
    g.gain.setTargetAtTime(0.0001, t + dur + 0.2, 0.05);
    this.burst(o, { dur: 0.08, vol: 0.12, f: 3000, type: 'bandpass' }); this.burst(o, { at: dur + 0.25, dur: 0.08, vol: 0.12, f: 3000, type: 'bandpass' });   // PA click on / off
    v.start(t); n.start(t); v.stop(t + dur + 0.6); n.stop(t + dur + 0.6);
  }
  touchdown() { if (!this.ok) return; const o = this.out(null); this.tone(o, { f0: 70, f1: 35, dur: 0.6, vol: 0.7, lp: 250 }); this.burst(o, { dur: 0.5, vol: 0.4, f: 400, f1: 120 }); for (const a of [0, 0.12]) this.burst(o, { at: a, dur: 0.25, vol: 0.2, f: 2600, type: 'bandpass', q: 3 }); }
  thud(v = 0.5) { if (!this.ok) return; const o = this.out(null); this.tone(o, { f0: 90, f1: 45, dur: 0.25, vol: v, lp: 300 }); this.burst(o, { dur: 0.15, vol: v * 0.5, f: 500 }); }
  scream(far = false) {
    if (!this.ok) return; const c = this.ctx, o = this.out(null), t = c.currentTime, dur = 0.7 + Math.random() * 0.8, f = 520 + Math.random() * 350;
    const osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.setValueAtTime(f * 0.8, t); osc.frequency.linearRampToValueAtTime(f * 1.2, t + 0.15); osc.frequency.linearRampToValueAtTime(f * 0.9, t + dur);
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 7 + Math.random() * 3; vg.gain.value = f * 0.04; vib.connect(vg); vg.connect(osc.frequency);
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 1000 + Math.random() * 400; f1.Q.value = 3;
    const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = far ? 900 : 3500;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(far ? 0.12 : 0.28, t + 0.06); g.gain.setValueAtTime(far ? 0.12 : 0.28, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(f1); f1.connect(f2); f2.connect(g); g.connect(o); osc.start(t); vib.start(t); osc.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
  }
  groan2d(v = 0.5) { const L = this.listener; this.groan(L.x, L.z, Math.random() < 0.4); void v; }
  doorPop() { if (!this.ok) return; const o = this.out(null); this.thud(0.6); this.burst(o, { at: 0.05, dur: 0.5, vol: 0.3, f: 3000, f1: 800, type: 'bandpass' }); }
  slideWhoosh() { if (!this.ok) return; const o = this.out(null); this.burst(o, { dur: 1.6, vol: 0.45, f: 600, f1: 3500, type: 'bandpass', q: 0.8, att: 0.05 }); this.burst(o, { at: 0.1, dur: 1.4, vol: 0.2, f: 6000, type: 'highpass' }); this.tone(o, { f0: 80, f1: 55, dur: 1.2, vol: 0.25, lp: 200, att: 0.2 }); }
  slideRide() { if (!this.ok) return; const o = this.out(null); this.burst(o, { dur: 2.2, vol: 0.3, f: 900, f1: 400, type: 'bandpass', q: 1, att: 0.1 }); }
  steps(n = 6, gap = 0.28) { if (!this.ok) return; const o = this.out(null); for (let k = 0; k < n; k++) { this.tone(o, { f0: 110, f1: 60, at: k * gap, dur: 0.1, vol: 0.25, lp: 300 }); this.burst(o, { at: k * gap, dur: 0.05, vol: 0.08, f: 1500 }); } }
  bang() { if (!this.ok) return; const o = this.out(null); this.tone(o, { f0: 60, f1: 30, dur: 0.5, vol: 0.8, lp: 220 }); this.burst(o, { dur: 0.35, vol: 0.6, f: 1200, f1: 200 }); }
  sting() { if (!this.ok) return; const o = this.out(null); [73.4, 77.8, 110].forEach(f => this.tone(o, { f0: f, type: 'sawtooth', dur: 2.5, vol: 0.12, lp: 900, att: 0.02 })); this.tone(o, { f0: 41, f1: 36, dur: 2.5, vol: 0.5, lp: 160 }); }

  // ------------------------------------------------------------------ low background music: a slow minor drone, a heartbeat
  // pulse and sparse music-box notes. Scheduled ahead on a timer; intensity rises during a round.
  startMusic() {
    if (!this.ctx || this.musicOn) return; this.musicOn = true;
    const c = this.ctx;
    this.pad = []; const chord = [73.4, 110, 146.8];
    this.padBus = c.createGain(); this.padBus.gain.value = 0.0001; this.padBus.gain.setTargetAtTime(0.11, c.currentTime, 2);
    this.padFilt = c.createBiquadFilter(); this.padFilt.type = 'lowpass'; this.padFilt.frequency.value = 380; this.padFilt.Q.value = 2;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 160; lfo.connect(lg); lg.connect(this.padFilt.frequency); lfo.start();
    this.padFilt.connect(this.padBus); this.padBus.connect(this.music);
    for (const f of chord) for (const det of [-6, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(this.padFilt); o.start(); this.pad.push(o); }
    this.pad.push(lfo);
    this.step = 0; this.next = c.currentTime + 0.5; this.intensity = 0;
    this.mt = setInterval(() => this.musicTick(), 100);
  }
  stopMusic() {
    if (!this.musicOn) return; this.musicOn = false; clearInterval(this.mt);
    const t = this.ctx.currentTime; this.padBus.gain.setTargetAtTime(0.0001, t, 0.4);
    const pad = this.pad; setTimeout(() => { for (const o of pad) { try { o.stop(); } catch (e) { } } try { this.padBus.disconnect(); } catch (e) { } }, 1500);
  }
  setIntensity(k) { this.intensity = k; }
  musicTick() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const prog = [[73.4, 110, 146.8], [69.3, 103.8, 138.6], [65.4, 98, 130.8], [69.3, 110, 138.6]];   // Dm, C#dim-ish, Cm, A-ish
    const bar = 2.4;
    while (this.next < c.currentTime + 0.4) {
      const t = this.next, s = this.step, beat = s % 8;
      if (beat === 0) { const ch = prog[Math.floor(s / 8) % prog.length]; this.pad.slice(0, 6).forEach((o, i) => o.frequency.setTargetAtTime(ch[Math.floor(i / 2)], t, 0.6)); }
      // heartbeat: lub-dub on 0 and 4, louder with intensity
      if (beat === 0 || beat === 4) {
        const v = 0.1 + this.intensity * 0.18;
        for (const [a, f] of [[0, 62], [0.16, 55]]) {
          const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t + a); o.frequency.exponentialRampToValueAtTime(32, t + a + 0.2);
          g.gain.setValueAtTime(0.0001, t + a); g.gain.linearRampToValueAtTime(v, t + a + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + a + 0.25);
          o.connect(g); g.connect(this.music); o.start(t + a); o.stop(t + a + 0.3);
        }
      }
      // music-box notes (D harmonic minor), sparse
      if (Math.random() < 0.22 + this.intensity * 0.1) {
        const notes = [587, 659, 698, 784, 880, 932, 1109, 1175], f = notes[Math.floor(Math.random() * notes.length)];
        const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
        o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 1.7);
      }
      this.next += bar / 8; this.step++;
    }
  }
}
