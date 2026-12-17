(function () {
  'use strict';

  var midi = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };

  var CHORDS = [
    { pad: [45, 48, 52], bass: 33, arp: [69, 72, 76] },   // Am
    { pad: [41, 45, 48], bass: 29, arp: [65, 69, 72] },   // F
    { pad: [36, 40, 43], bass: 36, arp: [72, 76, 79] },   // C
    { pad: [43, 47, 50], bass: 31, arp: [67, 71, 74] }    // G
  ];

  function Techno() {
    this.ctx = null;
    this.ready = false;
    this.playing = false;
    this.bpm = 134;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
    this.intensity = 0;
    this.muted = false;
    this.musicGain = null;
    this.bar = 0;
  }

  Techno.prototype.init = function () {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ctx = new AC();
    this.ctx = ctx;

    var master = ctx.createGain();
    master.gain.value = 0.85;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 20;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    master.connect(comp);
    comp.connect(ctx.destination);
    this.master = master;

    var music = ctx.createGain();
    music.gain.value = 0;
    music.connect(master);
    this.musicGain = music;

    /* sidechain pump bus for tonal layers */
    var pump = ctx.createGain();
    pump.gain.value = 1;
    pump.connect(music);
    this.pump = pump;

    var sfx = ctx.createGain();
    sfx.gain.value = 0.8;
    sfx.connect(master);
    this.sfxGain = sfx;

    /* delay */
    var delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.3;
    var fb = ctx.createGain();
    fb.gain.value = 0.36;
    var damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2400;
    delay.connect(damp);
    damp.connect(fb);
    fb.connect(delay);
    var dOut = ctx.createGain();
    dOut.gain.value = 0.45;
    damp.connect(dOut);
    dOut.connect(pump);
    this.delay = delay;

    /* reverb */
    var conv = ctx.createConvolver();
    conv.buffer = this.impulse(ctx, 2.6, 2.2);
    var wet = ctx.createGain();
    wet.gain.value = 0.5;
    conv.connect(wet);
    wet.connect(pump);
    this.reverb = conv;

    this.noiseBuf = this.makeNoise(ctx, 2.0);
    this.ready = true;
  };

  Techno.prototype.makeNoise = function (ctx, seconds) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  };

  Techno.prototype.impulse = function (ctx, seconds, decay) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = buf.getChannelData(c);
      for (var i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  };

  Techno.prototype.noise = function (t, dur) {
    var s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    s.start(t);
    s.stop(t + dur + 0.05);
    return s;
  };

  Techno.prototype.duck = function (t, depth) {
    var p = this.pump.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(Math.max(0.08, depth == null ? 0.16 : depth), t);
    p.linearRampToValueAtTime(1, t + 0.24);
  };

  /* ---------------- drums ---------------- */

  Techno.prototype.kick = function (t, vel, sendDuck) {
    var ctx = this.ctx, v = vel == null ? 1 : vel;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(1.0 * v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g);
    g.connect(this.musicGain);
    o.start(t);
    o.stop(t + 0.32);
    if (sendDuck !== false) this.duck(t);

    var n = this.noise(t, 0.02);
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2200;
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.26 * v, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
    n.connect(hp); hp.connect(ng); ng.connect(this.musicGain);
  };

  Techno.prototype.hat = function (t, open, vel) {
    var ctx = this.ctx;
    var dur = open ? 0.2 : 0.032;
    var n = this.noise(t, dur);
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = open ? 6200 : 8800;
    hp.Q.value = 0.9;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.13 * (vel || 1), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(hp); hp.connect(g); g.connect(this.musicGain);
  };

  Techno.prototype.shaker = function (t, vel) {
    var ctx = this.ctx;
    var n = this.noise(t, 0.05);
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 5200;
    bp.Q.value = 2;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.06 * (vel || 1), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(bp); bp.connect(g); g.connect(this.musicGain);
  };

  Techno.prototype.clap = function (t, vel) {
    var ctx = this.ctx;
    var n = this.noise(t, 0.22);
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 1.6;
    var g = ctx.createGain();
    var v = vel == null ? 1 : vel;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.16 * v, t + 0.035);
    g.gain.exponentialRampToValueAtTime(0.42 * v, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    n.connect(bp); bp.connect(g);
    g.connect(this.musicGain);
    g.connect(this.reverb);
  };

  /* ---------------- tonal ---------------- */

  Techno.prototype.bass = function (t, note, dur, vel) {
    var ctx = this.ctx;
    var f = midi(note);
    var v = vel == null ? 1 : vel;
    var o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1100, t);
    lp.frequency.exponentialRampToValueAtTime(230, t + dur);
    lp.Q.value = 9;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.34 * v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(this.pump);
    o.start(t); o.stop(t + dur + 0.05);

    var sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = f / 2;
    var sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.exponentialRampToValueAtTime(0.2 * v, t + 0.01);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    sub.connect(sg); sg.connect(this.pump);
    sub.start(t); sub.stop(t + dur + 0.05);
  };

  Techno.prototype.lead = function (t, note, dur, vel, bright) {
    var ctx = this.ctx;
    var o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = midi(note);
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(bright ? 5200 : 3200, t);
    lp.frequency.exponentialRampToValueAtTime(1100, t + dur);
    var g = ctx.createGain();
    var v = vel == null ? 0.075 : vel;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g);
    g.connect(this.pump);
    g.connect(this.delay);
    o.start(t); o.stop(t + dur + 0.05);
  };

  Techno.prototype.pad = function (t, notes, dur) {
    var ctx = this.ctx;
    for (var i = 0; i < notes.length; i++) {
      for (var d = -1; d <= 1; d += 2) {
        var o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midi(notes[i]);
        o.detune.value = d * (7 + i * 2);
        var lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(500, t);
        lp.frequency.linearRampToValueAtTime(1500 + i * 300, t + dur * 0.6);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.028, t + 0.35);
        g.gain.setValueAtTime(0.028, t + dur * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
        o.connect(lp); lp.connect(g);
        g.connect(this.pump);
        g.connect(this.reverb);
        o.start(t); o.stop(t + dur + 0.2);
      }
    }
  };

  Techno.prototype.stab = function (t, notes) {
    var ctx = this.ctx;
    for (var i = 0; i < notes.length; i++) {
      var o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midi(notes[i] + 12);
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(4200, t);
      lp.frequency.exponentialRampToValueAtTime(900, t + 0.18);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.055, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(lp); lp.connect(g);
      g.connect(this.pump);
      g.connect(this.delay);
      o.start(t); o.stop(t + 0.24);
    }
  };

  Techno.prototype.boom = function (t) {
    var ctx = this.ctx;
    var o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(88, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 1.1);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g); g.connect(this.musicGain);
    o.start(t); o.stop(t + 1.25);

    var n = this.noise(t, 1.4);
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.18, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    n.connect(hp); hp.connect(ng); ng.connect(this.reverb);
  };

  Techno.prototype.riser = function (t, len) {
    var ctx = this.ctx;
    var d = len || 0.9;
    var n = this.noise(t, d);
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3;
    bp.frequency.setValueAtTime(400, t);
    bp.frequency.exponentialRampToValueAtTime(7600, t + d);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + d * 0.85);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
    n.connect(bp); bp.connect(g);
    g.connect(this.pump);
    g.connect(this.reverb);
  };

  /* ---------------- sequencer ---------------- */

  Techno.prototype.playStep = function (step, t) {
    var s = step % 16;
    var bar = Math.floor(step / 16);
    var I = this.intensity;
    var chord = CHORDS[bar % 4];
    var spb = 60 / this.bpm / 4;

    if (s % 4 === 0) this.kick(t, 1);
    else if (I >= 1 && (bar % 2 === 1) && (s === 7 || s === 15)) this.kick(t, 0.5);

    if (s === 4 || s === 12) this.clap(t);
    if (I >= 2 && s === 14 && bar % 2 === 0) this.clap(t, 0.5);

    if (s % 2 === 1) this.hat(t, s === 15, 1);
    if (I >= 1 && s % 2 === 0) this.hat(t, false, 0.4);
    if (I >= 2) this.shaker(t, s % 4 === 2 ? 1 : 0.65);

    if (s === 0) {
      this.pad(t, chord.pad, spb * 16 * 0.95);
      if (bar % 4 === 0 && I >= 1) this.boom(t);
    }

    var bassBars = [
      [0, -1, 0, -1, 12, -1, 0, 7, 0, -1, 0, -1, 3, -1, 7, -1],
      [0, -1, 0, 7, 0, -1, 3, -1, 0, -1, 12, -1, 7, -1, 3, -1],
      [0, -1, 0, -1, 0, -1, 12, -1, 0, 7, -1, 3, -1, 7, -1, 12],
      [0, 0, -1, 7, -1, 5, -1, 3, 0, 0, -1, 7, 5, -1, 3, -1]
    ];
    var bp = bassBars[bar % 4];
    if (bp[s] >= 0) {
      var dur = s % 4 === 0 ? 0.2 : 0.1;
      this.bass(t, chord.bass + bp[s], dur, I >= 2 ? 1 : 0.85);
    }

    /* arpeggio */
    if (I >= 1 && s % 2 === 0) {
      var arp = chord.arp;
      var idx = (s / 2 + bar) % arp.length;
      this.lead(t, arp[idx] + 12, 0.16, 0.05, false);
    }

    /* hook lead at high intensity */
    if (I >= 2 && bar % 4 === 2) {
      var hook = [-1, -1, 76, -1, 79, -1, -1, 74, -1, 72, -1, -1, 74, -1, 76, -1];
      if (hook[s] > 0) this.lead(t, hook[s], 0.3, 0.07, true);
    }

    /* offbeat chord stab */
    if (I >= 3 && (s === 6 || s === 14)) this.stab(t, chord.pad);

    if (s === 0 && I >= 2 && bar % 8 === 5) this.riser(t, spb * 16);
  };

  Techno.prototype.tick = function () {
    if (!this.ctx || !this.playing) return;
    var spb = 60 / this.bpm / 4;
    var ahead = this.ctx.currentTime + 0.12;
    while (this.nextTime < ahead) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += spb;
      this.step++;
    }
  };

  Techno.prototype.start = function () {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.playing) {
      this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicGain.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.2);
      return;
    }
    this.playing = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.musicGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    this.musicGain.gain.linearRampToValueAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime + 1.4);
    var self = this;
    this.timer = setInterval(function () { self.tick(); }, 25);
  };

  Techno.prototype.stop = function () {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.playing = false;
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    }
  };

  Techno.prototype.setIntensity = function (v) {
    this.intensity = Math.max(0, Math.min(3, v | 0));
    this.bpm = 132 + this.intensity * 5;
  };

  Techno.prototype.toggleMute = function () {
    this.muted = !this.muted;
    if (this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  };

  Techno.prototype.floorStart = function () {
    if (!this.ctx) return;
    var t = this.ctx.currentTime + 0.02;
    this.boom(t);
    this.riser(t, 0.7);
  };

  /* ---------------- sfx ---------------- */

  Techno.prototype.sfx = function (name) {
    if (!this.ctx) return;
    var ctx = this.ctx, t = ctx.currentTime + 0.001;
    var out = this.sfxGain, g, o, n, f;

    if (name === 'jump') {
      o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(340, t);
      o.frequency.exponentialRampToValueAtTime(780, t + 0.11);
      g = ctx.createGain();
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.16);
      n = this.noise(t, 0.12);
      f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(1800, t);
      f.frequency.exponentialRampToValueAtTime(5200, t + 0.1);
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.05, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      n.connect(f); f.connect(ng); ng.connect(out);
    } else if (name === 'land') {
      n = this.noise(t, 0.14);
      f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 700;
      g = ctx.createGain();
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      n.connect(f); f.connect(g); g.connect(out);
      o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(55, t + 0.1);
      var og = ctx.createGain();
      og.gain.setValueAtTime(0.18, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(og); og.connect(out);
      o.start(t); o.stop(t + 0.13);
    } else if (name === 'slide') {
      n = this.noise(t, 0.35);
      f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(2600, t);
      f.frequency.exponentialRampToValueAtTime(500, t + 0.32);
      g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.13, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      n.connect(f); f.connect(g); g.connect(out);
    } else if (name === 'mantle') {
      o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(520, t);
      o.frequency.exponentialRampToValueAtTime(980, t + 0.08);
      g = ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.14);
    } else if (name === 'death') {
      o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(420, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.6);
      f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(2600, t);
      f.frequency.exponentialRampToValueAtTime(300, t + 0.6);
      g = ctx.createGain();
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
      o.connect(f); f.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.65);
      n = this.noise(t, 0.5);
      var hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 1200;
      var ngg = ctx.createGain();
      ngg.gain.setValueAtTime(0.22, t);
      ngg.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      n.connect(hp); hp.connect(ngg); ngg.connect(out);
    } else if (name === 'floor') {
      this.boom(t);
      var notes = [69, 72, 76, 81];
      for (var i = 0; i < notes.length; i++) {
        o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = midi(notes[i]);
        var gg = ctx.createGain();
        var tt = t + i * 0.075;
        gg.gain.setValueAtTime(0.0001, tt);
        gg.gain.exponentialRampToValueAtTime(0.16, tt + 0.01);
        gg.gain.exponentialRampToValueAtTime(0.0001, tt + 0.3);
        o.connect(gg);
        gg.connect(out);
        gg.connect(this.delay);
        o.start(tt); o.stop(tt + 0.34);
      }
    } else if (name === 'checkpoint') {
      var cn = [76, 81];
      for (var c = 0; c < cn.length; c++) {
        o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = midi(cn[c]);
        var cg = ctx.createGain();
        var ct = t + c * 0.05;
        cg.gain.setValueAtTime(0.0001, ct);
        cg.gain.exponentialRampToValueAtTime(0.1, ct + 0.01);
        cg.gain.exponentialRampToValueAtTime(0.0001, ct + 0.35);
        o.connect(cg);
        cg.connect(out);
        cg.connect(this.delay);
        o.start(ct); o.stop(ct + 0.4);
      }
    } else if (name === 'nearmiss') {
      n = this.noise(t, 0.18);
      f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(900, t);
      f.frequency.exponentialRampToValueAtTime(3200, t + 0.14);
      g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      n.connect(f); f.connect(g); g.connect(out);
    } else if (name === 'slam') {
      o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.3);
      g = ctx.createGain();
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.36);
      n = this.noise(t, 0.2);
      f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 1600;
      var sg = ctx.createGain();
      sg.gain.setValueAtTime(0.16, t);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      n.connect(f); f.connect(sg); sg.connect(out);
    } else if (name === 'zap') {
      o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(1600, t);
      o.frequency.exponentialRampToValueAtTime(260, t + 0.12);
      g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.16);
    } else if (name === 'mine') {
      o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(1500, t);
      o.frequency.setValueAtTime(2000, t + 0.045);
      o.frequency.setValueAtTime(1500, t + 0.085);
      g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07, t + 0.004);
      g.gain.setValueAtTime(0.07, t + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.15);
    } else if (name === 'boom') {
      n = this.noise(t, 0.5);
      f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(2600, t);
      f.frequency.exponentialRampToValueAtTime(220, t + 0.42);
      var bg = ctx.createGain();
      bg.gain.setValueAtTime(0.42, t);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      n.connect(f); f.connect(bg); bg.connect(out);
      o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(32, t + 0.42);
      var og = ctx.createGain();
      og.gain.setValueAtTime(0.5, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(og); og.connect(out);
      o.start(t); o.stop(t + 0.48);
    } else if (name === 'armor') {
      var cn1 = [1180, 1760, 2340];
      for (var av = 0; av < cn1.length; av++) {
        o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(cn1[av], t);
        o.frequency.exponentialRampToValueAtTime(cn1[av] * 0.82, t + 0.35);
        var ag = ctx.createGain();
        ag.gain.setValueAtTime(0.0001, t);
        ag.gain.exponentialRampToValueAtTime(0.12 / (av + 1), t + 0.006);
        ag.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
        o.connect(ag); ag.connect(out);
        o.start(t); o.stop(t + 0.4);
      }
      n = this.noise(t, 0.22);
      var ahp = ctx.createBiquadFilter();
      ahp.type = 'bandpass';
      ahp.frequency.value = 3200;
      ahp.Q.value = 1.2;
      var ang = ctx.createGain();
      ang.gain.setValueAtTime(0.22, t);
      ang.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      n.connect(ahp); ahp.connect(ang); ang.connect(out);
    } else if (name === 'click') {
      o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = 880;
      g = ctx.createGain();
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.06);
    }
  };

  window.audio = new Techno();
})();
