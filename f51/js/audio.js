/* モノレール — 音（WebAudio で合成。外部の音声ファイルは使わない）
   モーターのうなり（速さで音が上がる）・ゴムタイヤのごろごろ・桁の継ぎ目の「ととん」・風
   駅のチャイム「ピンポーン」・発車のメロディ（オリジナル）・扉の「プシュー」・警笛「ファーン」・波とカモメ・街のざわめき */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U;
  var A = MR.audio = { ctx: null };
  var master, noiseBuf, paused = false;
  var motor1, motor2, motorG, motorF, rumbleG, rumbleF, windG, windF, seaG, seaF, cityG, sqO, sqG, hornHoldN = null;
  var lastS = 0, gullT = 4, joint = 0;

  A.unlock = function () {
    try {
      if (!A.ctx) {
        var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
        A.ctx = new AC(); setup();
      }
      if (A.ctx.state === 'suspended' && !paused) A.ctx.resume();
    } catch (e) { /* 音が出せなくても遊べる */ }
  };
  A.pause = function (p) {
    paused = p; if (!A.ctx) return;
    try { if (p) A.ctx.suspend(); else A.ctx.resume(); } catch (e) { }
  };
  function ok() { return A.ctx && A.ctx.state === 'running'; }

  function noiseSrc(rate) {
    var s = A.ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; if (rate) s.playbackRate.value = rate; s.start(); return s;
  }
  function setup() {
    var c = A.ctx;
    /* 全体の音量。大きな音（警笛・メロディ）が割れないように、最後にコンプレッサーを通す */
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(c.destination);
    master = c.createGain(); master.gain.value = 3.4; master.connect(comp);
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    /* モーター（VVVF インバーターのような、速さで上がるうなり） */
    motorG = c.createGain(); motorG.gain.value = 0;
    motorF = c.createBiquadFilter(); motorF.type = 'lowpass'; motorF.frequency.value = 1400; motorF.Q.value = 0.7;
    motor1 = c.createOscillator(); motor1.type = 'sawtooth'; motor1.frequency.value = 200;
    motor2 = c.createOscillator(); motor2.type = 'triangle'; motor2.frequency.value = 400;
    var m2g = c.createGain(); m2g.gain.value = 0.6;
    motor1.connect(motorF); motor2.connect(m2g); m2g.connect(motorF); motorF.connect(motorG); motorG.connect(master);
    motor1.start(); motor2.start();
    /* ゴムタイヤのごろごろ */
    rumbleF = c.createBiquadFilter(); rumbleF.type = 'lowpass'; rumbleF.frequency.value = 200; rumbleF.Q.value = 0.5;
    rumbleG = c.createGain(); rumbleG.gain.value = 0;
    noiseSrc(0.7).connect(rumbleF); rumbleF.connect(rumbleG); rumbleG.connect(master);
    /* 風 */
    windF = c.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 900; windF.Q.value = 0.4;
    windG = c.createGain(); windG.gain.value = 0;
    noiseSrc(1).connect(windF); windF.connect(windG); windG.connect(master);
    /* 波（ゆっくりよせては返す） */
    seaF = c.createBiquadFilter(); seaF.type = 'lowpass'; seaF.frequency.value = 600;
    seaG = c.createGain(); seaG.gain.value = 0;
    noiseSrc(0.9).connect(seaF); seaF.connect(seaG); seaG.connect(master);
    /* 街のざわめき */
    var cf = c.createBiquadFilter(); cf.type = 'lowpass'; cf.frequency.value = 380;
    cityG = c.createGain(); cityG.gain.value = 0;
    noiseSrc(0.5).connect(cf); cf.connect(cityG); cityG.connect(master);
    /* カーブのきしみ（やさしい「キー」）：速すぎ・重すぎのときだけ */
    sqO = c.createOscillator(); sqO.type = 'sine'; sqO.frequency.value = 2100;
    var lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 7; lg.gain.value = 60; lfo.connect(lg); lg.connect(sqO.frequency);
    sqG = c.createGain(); sqG.gain.value = 0; sqO.connect(sqG); sqG.connect(master); sqO.start(); lfo.start();
  }

  function tone(f, t0, dur, vol, type, attack, dest) {
    var c = A.ctx, o = c.createOscillator(), gn = c.createGain();
    o.type = type || 'sine'; o.frequency.value = f;
    gn.gain.setValueAtTime(0, t0);
    gn.gain.linearRampToValueAtTime(vol, t0 + (attack || 0.01));
    gn.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    o.connect(gn); gn.connect(dest || master); o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }
  function noiseHit(t0, dur, vol, ftype, f, q) {
    var c = A.ctx, s = c.createBufferSource(); s.buffer = noiseBuf;
    var fl = c.createBiquadFilter(); fl.type = ftype; fl.frequency.value = f; fl.Q.value = q || 0.7;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    gn.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    s.connect(fl); fl.connect(gn); gn.connect(master); s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
    return fl;
  }

  /* 駅のチャイム「ピンポーン」 */
  A.chime = function () {
    if (!ok()) return;
    var t = A.ctx.currentTime + 0.05;
    tone(1318.5, t, 1.2, 0.07, 'sine', 0.005); tone(2637, t, 0.5, 0.012, 'sine', 0.005);
    tone(1046.5, t + 0.42, 1.6, 0.07, 'sine', 0.005); tone(2093, t + 0.42, 0.6, 0.012, 'sine', 0.005);
  };
  /* 発車のメロディ（短い、オリジナルの曲） */
  A.melody = function () {
    if (!ok()) return;
    var t = A.ctx.currentTime + 0.9;
    var notes = [[72, 0.25], [76, 0.25], [79, 0.25], [84, 0.5], [83, 0.25], [79, 0.25], [81, 0.5], [77, 0.25], [74, 0.25], [79, 0.75]];
    var bass = [[48, 1.0], [53, 1.0], [55, 1.5]];
    var bt = 0.42, tt = t, i;
    for (i = 0; i < notes.length; i++) {
      var f = 440 * Math.pow(2, (notes[i][0] - 69) / 12), du = notes[i][1] * bt * 2;
      tone(f, tt, du * 0.95, 0.05, 'triangle', 0.01); tone(f * 2, tt, du * 0.5, 0.012, 'sine', 0.01);
      tt += du;
    }
    tt = t;
    for (i = 0; i < bass.length; i++) {
      var fb = 440 * Math.pow(2, (bass[i][0] - 69) / 12), db = bass[i][1] * bt * 2;
      tone(fb, tt, db * 0.9, 0.035, 'sine', 0.02); tt += db;
    }
  };
  /* 扉がしまる「プシュー、トン」 */
  A.doorClose = function () {
    if (!ok()) return;
    var t = A.ctx.currentTime + 0.02;
    noiseHit(t, 0.9, 0.06, 'bandpass', 2600, 0.6);
    noiseHit(t + 1.1, 0.25, 0.08, 'lowpass', 260, 0.8);
    tone(90, t + 1.1, 0.25, 0.05, 'sine', 0.005);
  };
  A.depart = function () { };
  /* 止まったとき：空気の音 */
  A.stop = function () {
    if (!ok()) return;
    var t = A.ctx.currentTime + 0.05;
    noiseHit(t, 1.4, 0.05, 'highpass', 3000, 0.5);
  };
  /* 警笛「ファーン」 */
  var hornT = 0;
  A.horn = function () {
    A.unlock(); if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.02;
    if (t - hornT < 0.5) return;
    hornT = t;
    var fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1800; fl.Q.value = 1.2;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.085, t + 0.04);
    gn.gain.setValueAtTime(0.085, t + 0.55); gn.gain.exponentialRampToValueAtTime(0.0005, t + 0.95);
    fl.connect(gn); gn.connect(master);
    [[587.3, 'square', 0.5], [740, 'square', 0.4], [880, 'sawtooth', 0.15]].forEach(function (v) {
      var o = c.createOscillator(), og = c.createGain(); o.type = v[1]; o.frequency.value = v[0]; og.gain.value = v[2];
      o.connect(og); og.connect(fl); o.start(t); o.stop(t + 1);
    });
  };
  /* カモメ「ミャーオ」 */
  function gull(p) {
    var c = A.ctx, t = c.currentTime + 0.05, o = c.createOscillator(), gn = c.createGain();
    var fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 1900; fl.Q.value = 2;
    o.type = 'sawtooth';
    var f0 = 1100 + Math.random() * 300;
    for (var k = 0; k < 2 + (Math.random() * 2 | 0); k++) {
      var tk = t + k * 0.36;
      o.frequency.setValueAtTime(f0 * 1.25, tk); o.frequency.linearRampToValueAtTime(f0 * 0.7, tk + 0.28);
      gn.gain.setValueAtTime(0, tk); gn.gain.linearRampToValueAtTime(0.018 * p, tk + 0.04); gn.gain.linearRampToValueAtTime(0, tk + 0.3);
    }
    o.connect(fl); fl.connect(gn); gn.connect(master); o.start(t); o.stop(t + 1.4);
  }
  /* 桁の継ぎ目：台車が通るたびに「ととん」 */
  function thumps(v) {
    var t = A.ctx.currentTime + 0.03, cars = MR.game.tr.cars;
    for (var k = 0; k < cars.length; k++) {
      var off = cars[k].off + 2.4, off2 = cars[k].off + cars[k].lb - 2.4;
      var t1 = t + off / v, t2 = t + off2 / v;
      if (t2 - t > 4) break;
      tone(70, t1, 0.16, 0.05, 'sine', 0.004); noiseHit(t1, 0.09, 0.03, 'lowpass', 400, 0.7);
      tone(66, t2, 0.16, 0.05, 'sine', 0.004); noiseHit(t2, 0.09, 0.03, 'lowpass', 400, 0.7);
    }
  }

  /* 毎フレーム：速さ・時間帯・場所に合わせて */
  A.update = function (dt, G) {
    if (!ok()) return;
    var c = A.ctx, now = c.currentTime, tr = G.tr, v = tr.v;
    var acc = (v - lastS) / Math.max(1e-3, dt); lastS = v;
    var mv = Math.abs(v) > 0.05 ? 1 : 0;
    v = Math.abs(v);
    var f1 = 160 + v * 38 + (v < 4 ? 40 * (1 - v / 4) : 0) - (G.drag ? 25 : 0) - G.heat * 30;
    motor1.frequency.setTargetAtTime(f1, now, 0.08);
    motor2.frequency.setTargetAtTime(f1 * 2.01, now, 0.08);
    var loud = mv * (acc > 0.05 ? 0.026 : acc < -0.05 ? 0.018 : 0.009) * U.clamp(0.4 + v / 10, 0, 1) * (G.drag ? 1.6 : 1);
    var sq = U.clamp((G.lean - 0.15) * 0.8, 0, 1) + (G.drag ? 0.35 : 0) + (G.brk === 3 && v > 2 ? 0.5 : 0);
    sqG.gain.setTargetAtTime(0.012 * Math.min(1, sq) * (v > 0.5 ? 1 : 0), now, 0.15);
    sqO.frequency.setTargetAtTime(1900 + v * 25, now, 0.2);
    motorG.gain.setTargetAtTime(loud, now, 0.25);
    motorF.frequency.setTargetAtTime(900 + v * 60, now, 0.2);
    rumbleG.gain.setTargetAtTime(0.034 * U.clamp(v / 18, 0, 1), now, 0.3);
    rumbleF.frequency.setTargetAtTime(150 + v * 14, now, 0.3);
    windG.gain.setTargetAtTime(0.022 * U.clamp(v / 20, 0, 1) * U.clamp(v / 20, 0, 1) + 0.006, now, 0.4);
    var sea = G.u > 380 && G.u < 1400 ? 1 : 0;
    var swell = 0.5 + 0.5 * Math.sin(G.t * 0.55) * Math.sin(G.t * 0.21 + 1);
    seaG.gain.setTargetAtTime(sea * (0.02 + 0.03 * swell), now, 0.8);
    seaF.frequency.setTargetAtTime(400 + 500 * swell, now, 0.5);
    cityG.gain.setTargetAtTime((1 - sea) * 0.03, now, 1.2);
    /* 継ぎ目 */
    if (v > 1) {
      var k = Math.floor(tr.s / R().PSTEP);
      if (k !== joint) { joint = k; thumps(v); }
    } else joint = Math.floor(tr.s / R().PSTEP);
    /* カモメ */
    if (sea) { gullT -= dt; if (gullT <= 0) { gull(0.7 + Math.random() * 0.6); gullT = 3 + Math.random() * 6; } }
  };
  function R() { return MR.route; }

  /* ---------- 遊びの音（どれもやさしく、こわくない音） ---------- */
  function T0(d) { return A.ctx.currentTime + (d || 0.02); }
  function mid(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function glide(f0, f1, t, dur, vol, type) {
    var c = A.ctx, o = c.createOscillator(), gn = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  /* ノッチ：すすむ「カチ」（段が上がるほど高い）、ブレーキ「シュッ」 */
  A.notch = function (n) {
    if (!ok()) return; var t = T0();
    if (n > 0) { tone(500 + n * 130, t, 0.09, 0.05, 'triangle', 0.003); tone(1000 + n * 260, t, 0.05, 0.015, 'sine', 0.003); }
    else { noiseHit(t, 0.25, 0.03 + 0.012 * -n, 'highpass', 2500, 0.6); tone(300, t, 0.06, 0.03, 'triangle', 0.003); }
  };
  /* できないとき「ぽこぽこ」 */
  A.deny = function () { if (!ok()) return; var t = T0(); tone(392, t, 0.12, 0.045, 'sine', 0.005); tone(330, t + 0.12, 0.16, 0.045, 'sine', 0.005); };
  /* 安全装置：やわらかい「ピロロン」2回と空気の音 */
  A.safety = function () {
    if (!ok()) return; var t = T0();
    for (var r = 0; r < 2; r++) { var tt = t + r * 0.55; tone(880, tt, 0.16, 0.04, 'triangle', 0.005); tone(1109, tt + 0.13, 0.16, 0.04, 'triangle', 0.005); tone(880, tt + 0.26, 0.22, 0.04, 'triangle', 0.005); }
    noiseHit(t, 1.2, 0.045, 'highpass', 2800, 0.5);
  };
  A.clunk = function () { if (!ok()) return; var t = T0(); tone(72, t, 0.32, 0.08, 'sine', 0.004); noiseHit(t, 0.18, 0.05, 'lowpass', 320, 0.8); };
  A.boing = function () {
    if (!ok()) return; var t = T0(), c = A.ctx, o = c.createOscillator(), gn = c.createGain();
    o.frequency.setValueAtTime(260, t);
    for (var i = 0; i < 6; i++) o.frequency.linearRampToValueAtTime(i % 2 ? 260 : 520 - i * 30, t + 0.08 * (i + 1));
    gn.gain.setValueAtTime(0.05, t); gn.gain.exponentialRampToValueAtTime(0.0005, t + 0.6);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.65);
  };
  A.squeal = function (x) { if (!ok()) return; var t = T0(); glide(2300, 1700, t, 1.2 * x, 0.014, 'sine'); noiseHit(t, 1.2, 0.02, 'bandpass', 3200, 2); };
  /* モーターが熱い：「ひゅるる…」と止まって、空気が抜ける */
  A.overheat = function () { if (!ok()) return; var t = T0(); glide(420, 110, t, 1.4, 0.03, 'triangle'); noiseHit(t + 0.3, 1.6, 0.05, 'highpass', 1800, 0.5); };
  A.ok = function () { if (!ok()) return; var t = T0(); tone(1046.5, t, 0.5, 0.05, 'sine', 0.005); tone(1568, t + 0.16, 0.8, 0.05, 'sine', 0.005); tone(2093, t + 0.16, 0.5, 0.012, 'sine', 0.005); };
  /* 停車の出来：2 大成功（ファンファーレ）、1 ふつう、0 いまいち（ぽわん） */
  A.fanfare = function (lv) {
    if (!ok()) return; var t = T0(0.1);
    if (lv >= 2) {
      var ns = [72, 76, 79, 84], i;
      for (i = 0; i < ns.length; i++) { tone(mid(ns[i]), t + i * 0.12, 0.4, 0.05, 'triangle', 0.01); tone(mid(ns[i] + 12), t + i * 0.12, 0.25, 0.012, 'sine', 0.01); }
      [72, 76, 79, 84].forEach(function (n) { tone(mid(n), t + 0.5, 1.4, 0.03, 'triangle', 0.02); });
      for (i = 0; i < 6; i++) tone(mid(96 + (i % 3) * 4), t + 0.6 + i * 0.09, 0.2, 0.01, 'sine', 0.005);
    } else if (lv === 1) { tone(mid(79), t, 0.3, 0.05, 'triangle', 0.01); tone(mid(84), t + 0.18, 0.6, 0.05, 'triangle', 0.01); }
    else glide(560, 400, t, 0.6, 0.045, 'sine');
  };
  /* おっとっと（急ブレーキ・行きすぎ） */
  A.oops = function () { if (!ok()) return; var t = T0(); glide(720, 300, t, 0.45, 0.04, 'sine'); glide(600, 260, t + 0.18, 0.4, 0.03, 'sine'); };
  A.whoosh = function () { if (!ok()) return; var t = T0(), f = noiseHit(t, 0.9, 0.05, 'bandpass', 600, 1.2); f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2400, t + 0.8); };
  /* 人の「わー」と拍手 */
  A.cheer = function (x) {
    if (!ok()) return; var t = T0();
    var f = noiseHit(t, 1.5, 0.035 * x, 'bandpass', 900, 1.5); f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(1100, t + 0.6);
    for (var i = 0; i < 10 * x; i++) noiseHit(t + 0.2 + Math.random() * 1.4, 0.05, 0.03, 'bandpass', 1800 + Math.random() * 1500, 1.5);
  };
  A.doorOpen = function () { if (!ok()) return; var t = T0(); noiseHit(t, 0.7, 0.05, 'bandpass', 2400, 0.6); tone(110, t + 0.75, 0.2, 0.04, 'sine', 0.005); };
  /* 長い警笛（押しているあいだ） */
  A.hornHold = function (on) {
    if (!ok()) return; var c = A.ctx, t = c.currentTime + 0.02;
    if (on) {
      if (hornHoldN) return;
      var fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1800; fl.Q.value = 1.2;
      var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.075, t + 0.08);
      fl.connect(gn); gn.connect(master);
      var os = [[587.3, 'square', 0.5], [740, 'square', 0.4], [880, 'sawtooth', 0.15]].map(function (v) {
        var o = c.createOscillator(), og = c.createGain(); o.type = v[1]; o.frequency.value = v[0]; og.gain.value = v[2];
        o.connect(og); og.connect(fl); o.start(t); return o;
      });
      hornHoldN = { g: gn, os: os };
    } else if (hornHoldN) {
      var h = hornHoldN; hornHoldN = null;
      h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.exponentialRampToValueAtTime(0.0005, t + 0.35);
      h.os.forEach(function (o) { o.stop(t + 0.4); });
    }
  };
  /* 警笛の連打：1音ずつメロディ（ド ミ ソ ド ソ ミ レ ド） */
  var HM = [72, 76, 79, 84, 79, 76, 74, 72];
  function hornTone(f, t, dur, vol) {
    var c = A.ctx, fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 2200; fl.Q.value = 1;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + 0.03);
    gn.gain.setValueAtTime(vol, t + dur * 0.7); gn.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    fl.connect(gn); gn.connect(master);
    [[1, 'square', 0.5], [1.26, 'square', 0.3]].forEach(function (v) {
      var o = c.createOscillator(), og = c.createGain(); o.type = v[1]; o.frequency.value = f * v[0]; og.gain.value = v[2];
      o.connect(og); og.connect(fl); o.start(t); o.stop(t + dur + 0.05);
    });
  }
  A.hornNote = function (i) { if (!ok()) return; hornTone(mid(HM[i % HM.length] - 12), T0(), 0.32, 0.06); };
  /* メロディへの返事：海なら船の「ボー ボー」、街なら向こうの電車がまねっこ */
  A.answer = function (sea) {
    if (!ok()) return; var t = T0();
    if (sea) {
      for (var r = 0; r < 2; r++) {
        var c = A.ctx, fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 500;
        var gn = c.createGain(), tt = t + r * 1.1; gn.gain.setValueAtTime(0, tt); gn.gain.linearRampToValueAtTime(0.09, tt + 0.1); gn.gain.setValueAtTime(0.09, tt + 0.7); gn.gain.exponentialRampToValueAtTime(0.0005, tt + 1.0);
        fl.connect(gn); gn.connect(master);
        [110, 138.6].forEach(function (f) { var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(fl); o.start(tt); o.stop(tt + 1.05); });
      }
    } else for (var i = 0; i < HM.length; i++) hornTone(mid(HM[i]), t + i * 0.2, 0.18, 0.035);
  };
  A.gull = function () { if (!ok()) return; gull(1); setTimeout(function () { if (ok()) gull(0.8); }, 500); };
  A.gullCry = function () { if (!ok()) return; gull(0.9); };
  A.copy = function () { if (!ok()) return; var t = T0(); tone(mid(84), t, 0.2, 0.04, 'sine'); tone(mid(88), t + 0.12, 0.2, 0.04, 'sine'); tone(mid(91), t + 0.24, 0.4, 0.04, 'sine'); };
  A.rattle = function () { if (!ok()) return; var t = T0(); for (var i = 0; i < 4; i++) noiseHit(t + i * 0.09, 0.07, 0.05, 'bandpass', 900, 2); };
  A.poyon = function () {
    if (!ok()) return; var t = T0(), c = A.ctx, o = c.createOscillator(), gn = c.createGain();
    o.frequency.setValueAtTime(380, t); o.frequency.exponentialRampToValueAtTime(760, t + 0.12); o.frequency.exponentialRampToValueAtTime(500, t + 0.35);
    gn.gain.setValueAtTime(0.05, t); gn.gain.exponentialRampToValueAtTime(0.0005, t + 0.45);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.5);
  };
  A.knob = function (i) { if (!ok()) return; var t = T0(); noiseHit(t, 0.04, 0.06, 'highpass', 3000, 1); tone(700 + i * 220, t, 0.25, 0.045, 'triangle', 0.003); };
  /* 塗りかえ「ポン」：色ごとに音の高さ */
  A.paint = function (c) { if (!ok()) return; var t = T0(); var f = mid(67 + [0, 2, 4, 5, 7, 9, 11, 12][c % 8]); glide(f * 0.7, f, t, 0.22, 0.05, 'sine'); tone(f * 2, t + 0.05, 0.15, 0.012, 'sine'); noiseHit(t, 0.12, 0.02, 'bandpass', 1500, 1); };
  A.sparkle = function () { if (!ok()) return; var t = T0(); for (var i = 0; i < 6; i++) tone(mid(91 + [0, 4, 7, 12, 7, 12][i]), t + i * 0.07, 0.3, 0.018, 'sine', 0.004); };
  A.roll = function () { if (!ok()) return; var t = T0(); var f = noiseHit(t, 1.6, 0.06, 'lowpass', 180, 0.6); for (var i = 0; i < 5; i++) tone(68, t + i * 0.28, 0.12, 0.03, 'sine', 0.004); };
  A.uncouple = function () { if (!ok()) return; var t = T0(); noiseHit(t, 0.08, 0.06, 'bandpass', 1400, 2); noiseHit(t + 0.1, 0.8, 0.04, 'highpass', 2600, 0.5); };
  A.couple = function () { if (!ok()) return; var t = T0(); noiseHit(t, 0.12, 0.09, 'bandpass', 1300, 1.5); tone(180, t, 0.25, 0.05, 'triangle', 0.003); tone(240, t + 0.02, 0.2, 0.03, 'triangle', 0.003); tone(72, t, 0.3, 0.06, 'sine', 0.004); };
  A.fan = function () { if (!ok()) return; var t = T0(), f = noiseHit(t, 0.4, 0.05, 'bandpass', 900, 0.8); f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.35); };
  A.clonk = function (i) { if (!ok()) return; var t = T0(); tone(110 + i * 20, t, 0.25, 0.06, 'triangle', 0.003); noiseHit(t, 0.1, 0.05, 'lowpass', 600, 1); };
  A.hop = function () { if (!ok()) return; glide(500, 900, T0(), 0.18, 0.035, 'sine'); };
  A.stamp = function (first) {
    if (!ok()) return; var t = T0(0.25);
    tone(mid(84), t, 0.3, first ? 0.045 : 0.025, 'triangle', 0.003);
    if (first) { tone(mid(91), t + 0.1, 0.5, 0.035, 'sine', 0.003); tone(mid(96), t + 0.2, 0.7, 0.025, 'sine', 0.003); }
  };
  A.whistle = function () { if (!ok()) return; glide(700, 1500, T0(), 0.8, 0.012, 'sine'); };
  A.pop = function () { if (!ok()) return; var t = T0(); noiseHit(t, 0.35, 0.05, 'lowpass', 500, 0.7); for (var i = 0; i < 8; i++) noiseHit(t + 0.15 + Math.random() * 0.6, 0.04, 0.015, 'highpass', 4000, 1); };
})(window);
