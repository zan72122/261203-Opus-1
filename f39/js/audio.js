/* ロープウェイ — 音（WebAudio で作る。音のファイルは使わない）
   風・ゴンドラが動くときのうなり・発車のベル・鉄塔をこえるガタン・着いたときのチャイム・夕方の和音・ふもとの鳥 */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U, W = RW.world;
  var A = RW.audio = {};
  var ctx = null, master = null, ok = false, noiseBuf = null;
  var wind = null, hum = null, pad = null;
  var birdT = 3, lastPhase = '';

  function makeNoise() {
    var n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) {
      /* やや低い音の多い雑音（ブラウン寄り） */
      var w = Math.random() * 2 - 1;
      last = (last + 0.04 * w) / 1.04;
      d[i] = last * 3.2 + w * 0.12;
    }
    return b;
  }
  function noiseSrc() {
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf; s.loop = true;
    s.loopStart = Math.random(); s.loopEnd = 1.9;
    return s;
  }
  function setup() {
    master = ctx.createGain(); master.gain.value = 0.0;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    master.gain.setTargetAtTime(0.55, ctx.currentTime, 0.8);
    noiseBuf = makeNoise();
    /* 風：雑音を帯域フィルタで。高い所ほど強く、ゆっくりうねる */
    var ws = noiseSrc(), wf = ctx.createBiquadFilter(), wg = ctx.createGain();
    wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = 0.6;
    wg.gain.value = 0.0;
    ws.connect(wf); wf.connect(wg); wg.connect(master); ws.start();
    wind = { f: wf, g: wg };
    /* うなり：ロープの上を車輪がころがる低い音 ＋ 小さな高いうなり */
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), hf = ctx.createBiquadFilter(), hg = ctx.createGain();
    o1.type = 'sawtooth'; o1.frequency.value = 55;
    o2.type = 'triangle'; o2.frequency.value = 220;
    hf.type = 'lowpass'; hf.frequency.value = 260; hf.Q.value = 0.8;
    var o2g = ctx.createGain(); o2g.gain.value = 0.18;
    o1.connect(hf); o2.connect(o2g); o2g.connect(hf); hf.connect(hg); hg.gain.value = 0;
    var rs = noiseSrc(), rf = ctx.createBiquadFilter(), rg = ctx.createGain();
    rf.type = 'lowpass'; rf.frequency.value = 180; rg.gain.value = 0.5;
    rs.connect(rf); rf.connect(rg); rg.connect(hg);
    hg.connect(master); o1.start(); o2.start(); rs.start();
    hum = { o1: o1, o2: o2, g: hg, f: hf };
    /* 夕方の和音（やわらかく） */
    var pg = ctx.createGain(); pg.gain.value = 0;
    var pf = ctx.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 900;
    pf.connect(pg); pg.connect(master);
    var notes = [196.0, 246.94, 293.66, 392.0, 493.88];
    for (var i = 0; i < notes.length; i++) {
      for (var j = 0; j < 2; j++) {
        var o = ctx.createOscillator(); o.type = j ? 'sine' : 'triangle';
        o.frequency.value = notes[i] * (j ? 1.003 : 0.998);
        var og = ctx.createGain(); og.gain.value = 0.05 / (1 + i * 0.3);
        o.connect(og); og.connect(pf); o.start();
      }
    }
    pad = { g: pg, f: pf };
    ok = true;
  }

  A.unlock = function () {
    try {
      if (!ctx) {
        var AC = g.AudioContext || g.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        setup();
      }
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { ok = false; }
  };
  A.state = function () { return ctx ? ctx.state + (ok ? '' : ' (no)') : 'none'; };
  A.pause = function (hidden) {
    if (!ctx) return;
    try { if (hidden) ctx.suspend(); else ctx.resume(); } catch (e) { /* なにもしない */ }
  };

  /* ---------- 短い音 ---------- */
  function env(gn, t, a, peak, dec) {
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(peak, t + a);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  /* 鐘（倍音がずれた金属の音） */
  function bell(t, f, vol) {
    var parts = [[1, 1, 2.2], [2.0, 0.5, 1.6], [2.76, 0.35, 1.1], [5.4, 0.16, 0.6], [0.5, 0.25, 2.6]];
    for (var i = 0; i < parts.length; i++) {
      var o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * parts[i][0];
      env(gn, t, 0.004, vol * parts[i][1], parts[i][2]);
      o.connect(gn); gn.connect(master); o.start(t); o.stop(t + parts[i][2] + 0.1);
    }
  }
  /* チャイム（やさしい3つの音） */
  function chime(t, notes, vol) {
    for (var i = 0; i < notes.length; i++) {
      var o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = 'sine'; o.frequency.value = notes[i];
      env(gn, t + i * 0.32, 0.01, vol, 1.6);
      o.connect(gn); gn.connect(master); o.start(t + i * 0.32); o.stop(t + i * 0.32 + 1.8);
      var o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'sine'; o2.frequency.value = notes[i] * 3;
      env(g2, t + i * 0.32, 0.005, vol * 0.12, 0.5);
      o2.connect(g2); g2.connect(master); o2.start(t + i * 0.32); o2.stop(t + i * 0.32 + 0.7);
    }
  }
  /* ガタン（車輪がサドルをこえる） */
  function thump(t, vol) {
    for (var i = 0; i < 2; i++) {
      var s = noiseSrc(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
      f.type = 'lowpass'; f.frequency.value = 520 - i * 120;
      env(gn, t + i * 0.2, 0.004, vol * (1 - i * 0.25), 0.22);
      s.connect(f); f.connect(gn); gn.connect(master); s.start(t + i * 0.2); s.stop(t + i * 0.2 + 0.4);
      var o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(140 - i * 20, t + i * 0.2); o.frequency.exponentialRampToValueAtTime(60, t + i * 0.2 + 0.2);
      env(og, t + i * 0.2, 0.004, vol * 0.8, 0.25);
      o.connect(og); og.connect(master); o.start(t + i * 0.2); o.stop(t + i * 0.2 + 0.35);
    }
  }
  /* 鳥のさえずり（短く上がって下がる） */
  function bird(t, vol) {
    var n = 2 + (Math.random() * 3 | 0), base = 2600 + Math.random() * 1400;
    for (var i = 0; i < n; i++) {
      var o = ctx.createOscillator(), gn = ctx.createGain(), tt = t + i * (0.11 + Math.random() * 0.05);
      o.type = 'sine';
      o.frequency.setValueAtTime(base * 0.8, tt);
      o.frequency.exponentialRampToValueAtTime(base * 1.25, tt + 0.04);
      o.frequency.exponentialRampToValueAtTime(base * 0.9, tt + 0.09);
      env(gn, tt, 0.008, vol, 0.09);
      o.connect(gn); gn.connect(master); o.start(tt); o.stop(tt + 0.15);
    }
  }
  /* 手をふる：小さなうれしい音 */
  function wave(t, vol) {
    var ns = [784, 988, 1175];
    for (var i = 0; i < ns.length; i++) {
      var o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = ns[i];
      env(gn, t + i * 0.09, 0.005, vol, 0.25);
      o.connect(gn); gn.connect(master); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.35);
    }
  }

  /* ---------- 遊びの音（どれも やわらかく短い） ---------- */
  function tone(t, type, f0, f1, dur, vol, att) {
    var o = ctx.createOscillator(), gn = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(gn, t, att || 0.006, vol, dur);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + (att || 0.006) + 0.05);
    return o;
  }
  function noiseHit(t, type, freq, q, dur, vol) {
    var sN = noiseSrc(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
    env(gn, t, 0.004, vol, dur);
    sN.connect(f); f.connect(gn); gn.connect(master); sN.start(t); sN.stop(t + dur + 0.1);
    return f;
  }
  function notes(t, list, step, type, vol, dur) {
    for (var i = 0; i < list.length; i++) tone(t + i * step, type || 'triangle', list[i], 0, dur || 0.3, vol);
  }
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5];
  var lastAt = {};
  function rate(n, gap, t) { if (lastAt[n] && t - lastAt[n] < gap) return false; lastAt[n] = t; return true; }
  var SFX = {
    load: function (t) { tone(t, 'sine', 320, 640, 0.12, 0.09); noiseHit(t, 'bandpass', 1200, 1, 0.05, 0.03); },
    unload: function (t) { tone(t, 'sine', 640, 300, 0.14, 0.08); },
    hop: function (t, a) { if (a === 'ball') tone(t, 'sine', 760, 380, 0.18, 0.07); else tone(t, 'triangle', 520, 560, 0.08, 0.05); },
    bounce: function (t) { if (rate('bounce', 0.12, t)) tone(t, 'sine', 700, 420, 0.12, 0.04); },
    boing: function (t) {
      var o = tone(t, 'sine', 220, 520, 0.35, 0.08);
      var lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 18; lg.gain.value = 40;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + 0.4);
    },
    knock: function (t, a) { if (rate('knock', 0.09, t)) { noiseHit(t, 'lowpass', 700, 0.8, 0.08, Math.min(0.12, 0.04 + (a || 0) * 0.03)); tone(t, 'sine', 210, 150, 0.08, 0.04); } },
    bump: function (t, a) { if (rate('bump', 0.09, t)) { noiseHit(t, 'lowpass', 500, 0.8, 0.1, Math.min(0.14, 0.05 + (a || 0) * 0.04)); tone(t, 'sine', 160, 110, 0.1, 0.05); } },
    topple: function (t) { notes(t, [520, 392], 0.11, 'triangle', 0.06, 0.2); },
    spill: function (t) { for (var i = 0; i < 6; i++) tone(t + i * 0.07 + Math.random() * 0.03, 'triangle', 700 + Math.random() * 400, 0, 0.08, 0.035); },
    apple: function (t) { tone(t, 'sine', 880 + Math.random() * 300, 1400, 0.1, 0.06); },
    crack: function (t) { noiseHit(t, 'bandpass', 1600, 1.2, 0.12, 0.12); tone(t + 0.02, 'sine', 180, 90, 0.18, 0.08); notes(t + 0.25, [659.25, 783.99, 1046.5], 0.09, 'triangle', 0.05, 0.25); },
    thunk: function (t) { if (rate('thunk', 0.2, t)) tone(t, 'sine', 140, 90, 0.14, 0.08); },
    yum: function (t) { for (var i = 0; i < 4; i++) tone(t + i * 0.14, 'sine', 600 + (i % 2) * 180, 0, 0.08, 0.05); },
    meow: function (t) {
      if (!rate('meow', 0.6, t)) return;
      var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(760, t + 0.18); o.frequency.linearRampToValueAtTime(480, t + 0.5);
      f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1500, t + 0.2); f.frequency.linearRampToValueAtTime(800, t + 0.5);
      env(gn, t, 0.05, 0.05, 0.5);
      o.connect(f); f.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.6);
    },
    squeak: function (t) { tone(t, 'sine', 900, 1300, 0.12, 0.04); },
    push: function (t) { if (rate('push', 0.08, t)) noiseHit(t, 'lowpass', 380, 0.7, 0.16, 0.06); },
    calm: function (t) { noiseHit(t, 'lowpass', 300, 0.5, 0.5, 0.04); },
    sparkle: function (t) { for (var i = 0; i < 6; i++) tone(t + i * 0.07, 'sine', PENTA[(Math.random() * PENTA.length) | 0] * 2, 0, 0.4, 0.035); },
    light: function (t) { notes(t, [523.25, 659.25, 783.99, 1046.5], 0.1, 'triangle', 0.06, 0.4); },
    whoosh: function (t) { var f = noiseHit(t, 'bandpass', 400, 1.5, 0.5, 0.07); f.frequency.exponentialRampToValueAtTime(1600, t + 0.45); },
    brake: function (t) { tone(t, 'sine', 900, 600, 0.35, 0.025); noiseHit(t, 'bandpass', 2400, 4, 0.3, 0.025); },
    reverse: function (t) { notes(t, [784, 587], 0.18, 'sine', 0.06, 0.25); },
    scenic: function (t) { for (var i = 0; i < 4; i++) tone(t + i * 0.18, 'sine', [392, 493.88, 587.33, 783.99][i], 0, 2.2, 0.035, 0.3); },
    ding: function (t) { tone(t, 'sine', 659.25, 0, 1.2, 0.08); tone(t + 0.45, 'sine', 523.25, 0, 1.4, 0.08); },
    ding2: function (t) { tone(t, 'sine', 523.25, 0, 0.8, 0.07); tone(t + 0.3, 'sine', 659.25, 0, 1.0, 0.07); },
    stall: function (t) { var f = noiseHit(t, 'lowpass', 1400, 0.6, 1.6, 0.09); f.frequency.exponentialRampToValueAtTime(200, t + 1.5); tone(t, 'sawtooth', 80, 40, 1.2, 0.03); },
    rollback: function (t) { notes(t, [659.25, 587.33, 523.25], 0.22, 'sine', 0.05, 0.35); },
    thud: function (t) { noiseHit(t, 'lowpass', 300, 0.7, 0.3, 0.12); tone(t, 'sine', 110, 60, 0.3, 0.1); },
    fanfare: function (t) { notes(t, [523.25, 659.25, 783.99, 1046.5], 0.13, 'triangle', 0.08, 0.5); notes(t + 0.6, [523.25, 659.25, 783.99], 0, 'triangle', 0.05, 1.4); SFX.sparkle(t + 0.6); },
    jingle: function (t) { notes(t, [523.25, 659.25, 783.99], 0.15, 'triangle', 0.07, 0.5); },
    pom: function (t) { notes(t, [587.33, 523.25], 0.22, 'sine', 0.07, 0.4); },
    draw: function (t) { if (rate('draw', 0.3, t)) tone(t, 'sine', 1800, 2300, 0.1, 0.02); },
    pop: function (t, first) { notes(t, first ? [783.99, 987.77, 1174.7, 1567.98] : [987.77, 1318.5], 0.07, 'sine', 0.05, 0.35); }
  };

  A.update = function (dt, G) {
    if (!ok || !ctx || ctx.state !== 'running') return;
    var t = ctx.currentTime, k = G.k, cam = G.cam;
    /* 出来事 */
    for (var i = 0; i < G.events.length; i++) {
      var e = G.events[i];
      if (e.n === 'bell') { bell(t + 0.02, 660, 0.16); bell(t + 0.62, 660, 0.12); }
      else if (e.n === 'arrive') chime(t + 0.1, k > 1 ? [523.25, 659.25, 783.99] : [659.25, 783.99, 1046.5], 0.08);
      else if (e.n === 'tower' && e.a === 'A') thump(t + 0.01, 0.32);
      else if (e.n === 'wave') wave(t + 0.01, 0.05);
      else if (SFX[e.n]) SFX[e.n](t + 0.01, e.a);
    }
    /* 風：高い所・雲の上で強く。夕方は少し静か */
    var hgt = U.sat((cam.y - 20) / 600);
    var fog = RW.cloud ? RW.cloud.fog || 0 : 0;
    var wv = 0.05 + 0.16 * hgt + 0.1 * fog;
    wv *= 0.75 + 0.25 * Math.sin(t * 0.23) * Math.sin(t * 0.071 + 1);
    wv *= 1 - 0.35 * U.sstep(1.1, 1.5, k);
    wind.g.gain.setTargetAtTime(wv, t, 0.4);
    wind.f.frequency.setTargetAtTime(380 + 300 * hgt + 140 * Math.sin(t * 0.17), t, 0.5);
    /* うなり：ゴンドラの速さ */
    var v = Math.abs(G.vA || 0), moving = G.phase === 'up' || G.phase === 'down' || G.phase === 'dusk' || G.phase === 'back' || G.phase === 'stop' || G.phase === 'safety';
    var hv = moving ? U.sat(v / 64) : 0;
    /* 重いと うなりが低く、がんばる音に */
    var sw = U.sat(G.strain || 0) * (G.phase === 'up' ? 1 : 0);
    hum.g.gain.setTargetAtTime(0.06 * hv + (moving && v > 0.5 ? 0.015 : 0) + 0.03 * sw, t, 0.3);
    hum.o1.frequency.setTargetAtTime((48 + 30 * hv) * (1 - 0.25 * sw), t, 0.3);
    hum.o2.frequency.setTargetAtTime((180 + 140 * hv) * (1 - 0.3 * sw), t, 0.3);
    hum.f.frequency.setTargetAtTime(180 + 220 * hv, t, 0.3);
    /* 夕方の和音 */
    var pv = 0.5 * U.sstep(0.45, 0.95, k) * (1 - 0.4 * U.sstep(1.45, 1.6, k)) * (1 - (G.fade || 0));
    pad.g.gain.setTargetAtTime(pv, t, 1.2);
    pad.f.frequency.setTargetAtTime(500 + 700 * U.sstep(0.4, 1.0, k) - 300 * U.sstep(1.2, 1.6, k), t, 1.5);
    /* ふもとの朝は鳥 */
    if (k < 0.3 && cam.y < 140) {
      birdT -= dt;
      if (birdT <= 0) { bird(t + 0.02, 0.025 + 0.02 * Math.random()); birdT = 2.5 + Math.random() * 5; }
    }
    lastPhase = G.phase;
  };
})(window);
