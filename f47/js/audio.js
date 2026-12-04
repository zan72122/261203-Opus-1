/* 潜水艦の浮上 — 音（WebAudio で合成。音声ファイルは使わない）
   波の音、さわった所の泡「ぽこぽこ」、盛り上がる海の低いゴーッという音と泡立ち、
   浮上の水の音、へさきが落ちる「ドーン」、流れ落ちる水、汽笛（潜水艦をさわったとき）。音量はひかえめ。 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U;
  var A = SB.audio = { ctx: null };
  var master, noiseBuf, sea, seaF, lap, lapF, rum, rumF, pour, pourF, paused = false;
  var boil = 0, pourLv = 0, nextBloop = 0, nextWash = 0;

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

  function loopNoise(filterType, freq, q) {
    var c = A.ctx, s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    s.playbackRate.value = 0.9 + Math.random() * 0.2;
    var f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    var gn = c.createGain(); gn.gain.value = 0;
    s.connect(f); f.connect(gn); gn.connect(master); s.start(0, Math.random() * 1.5);
    return [gn, f];
  }
  function setup() {
    var c = A.ctx;
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
    master = c.createGain(); master.gain.value = 0.9; master.connect(comp); comp.connect(c.destination);
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; last = last * 0.4 + w * 0.6; d[i] = last; }
    noiseBuf = b;
    var x = loopNoise('lowpass', 520, 0.5); sea = x[0]; seaF = x[1];
    x = loopNoise('bandpass', 1500, 0.6); lap = x[0]; lapF = x[1];
    x = loopNoise('lowpass', 85, 0.9); rum = x[0]; rumF = x[1];
    x = loopNoise('bandpass', 2600, 0.45); pour = x[0]; pourF = x[1];
  }

  A.setBoil = function (v) { boil = v; };
  A.setPour = function (v) { pourLv = v; };

  /* 毎フレーム：波の音（ゆっくり寄せては返す）、泡立ち、流れる水 */
  A.update = function (dt, t, calm) {
    if (!ok()) return;
    var c = A.ctx, now = c.currentTime;
    var wave = 0.5 + 0.5 * Math.sin(t * 0.9) * Math.sin(t * 0.31 + 1.3);
    sea.gain.setTargetAtTime((0.05 + 0.04 * wave) * (0.6 + 0.4 * calm), now, 0.4);
    seaF.frequency.setTargetAtTime(380 + 260 * wave, now, 0.5);
    lap.gain.setTargetAtTime(0.012 * (0.5 + wave) * calm, now, 0.3);
    rum.gain.setTargetAtTime(0.35 * boil * boil, now, 0.5);
    rumF.frequency.setTargetAtTime(60 + 60 * boil, now, 0.5);
    pour.gain.setTargetAtTime(0.06 * pourLv, now, 0.3);
    /* 泡立ちの「ごぼごぼ」 */
    if (boil > 0.05) {
      nextBloop -= dt;
      if (nextBloop <= 0) { bloop(0.06 + 0.12 * boil, 140 + Math.random() * 220, (Math.random() - 0.5) * 0.4, 0.06); nextBloop = 0.5 / (0.3 + boil * 6) * (0.4 + Math.random()); }
    }
    /* 時々、岸の岩に波が当たる音 */
    nextWash -= dt;
    if (nextWash <= 0) { wash(0.5 + 0.5 * calm); nextWash = 4 + Math.random() * 5; }
  };

  function panNode(node, p) {
    var c = A.ctx;
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = U.clamp(p, -1, 1); node.connect(s); return s; }
    return node;
  }
  function bloop(vol, f0, p, len) {
    var c = A.ctx, t = c.currentTime + 0.005;
    var o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.9, t + len);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(vol, t + 0.006); gn.gain.exponentialRampToValueAtTime(0.0008, t + len * 1.6);
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    o.connect(gn); gn.connect(lp); panNode(lp, p).connect(master);
    o.start(t); o.stop(t + len * 1.7);
  }
  function wash(v) {
    var c = A.ctx, t = c.currentTime + 0.02, dur = 2.2 + Math.random();
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.5;
    f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(1400, t + dur * 0.3); f.frequency.linearRampToValueAtTime(600, t + dur);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.03 * v, t + dur * 0.3); gn.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f); f.connect(gn); panNode(gn, (Math.random() - 0.5) * 1.2).connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.1);
  }

  /* さわった所の泡：ぽこぽこ（近いほど大きく高い） */
  A.bubbles = function (near, p) {
    if (!ok()) return;
    var n = 3 + Math.floor(Math.random() * 3);
    for (var k = 0; k < n; k++) {
      (function (k) {
        g.setTimeout(function () {
          if (ok()) bloop(0.07 + 0.12 * near, (300 + 500 * near) * (0.7 + Math.random() * 0.6), p * 1.4, 0.045 + Math.random() * 0.04);
        }, k * (60 + Math.random() * 120) + 80);
      })(k);
    }
  };

  /* 浮上：水がわき上がる大きな音 */
  A.breach = function (P) {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.02, pw = U.clamp(P === undefined ? 1 : P, 0.5, 1.4);
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.6;
    f.frequency.setValueAtTime(220, t); f.frequency.exponentialRampToValueAtTime(1300, t + 1.6); f.frequency.exponentialRampToValueAtTime(500, t + 3.2);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.22 * pw, t + 0.9); gn.gain.linearRampToValueAtTime(0.16 * pw, t + 2.4); gn.gain.linearRampToValueAtTime(0, t + 3.6);
    s.connect(f); f.connect(gn); gn.connect(master); s.start(t); s.stop(t + 3.7);
    var o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(48, t); o.frequency.linearRampToValueAtTime(62, t + 1.5);
    var og = c.createGain(); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.18, t + 0.8); og.gain.linearRampToValueAtTime(0, t + 2.6);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + 2.7);
  };

  /* へさきが落ちる：ドーン＋ザバーン＋ぱらぱら */
  A.slam = function (P) {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.01, pw = U.clamp(P === undefined ? 1 : P, 0.5, 1.3);
    var o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(75, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.9);
    var og = c.createGain(); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.42 * pw, t + 0.02); og.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + 1.7);
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(380, t + 2.5);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.3 * pw, t + 0.05); gn.gain.exponentialRampToValueAtTime(0.002, t + 3);
    s.connect(f); f.connect(gn); gn.connect(master); s.start(t); s.stop(t + 3.1);
    var s2 = c.createBufferSource(); s2.buffer = noiseBuf; s2.loop = true;
    var f2 = c.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 2200;
    var g2 = c.createGain(); g2.gain.setValueAtTime(0, t + 0.6); g2.gain.linearRampToValueAtTime(0.06, t + 1.2); g2.gain.linearRampToValueAtTime(0, t + 4);
    s2.connect(f2); f2.connect(g2); g2.connect(master); s2.start(t + 0.6); s2.stop(t + 4.1);
  };

  /* 汽笛：低くやわらかい「ボーッ」 */
  A.horn = function (dur) {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.02;
    dur = dur || 1.6;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 0.8;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.11, t + 0.18); gn.gain.setValueAtTime(0.11, t + dur); gn.gain.linearRampToValueAtTime(0, t + dur + 0.45);
    [[110, 'sawtooth', 0.5], [110.7, 'sawtooth', 0.5], [55, 'square', 0.25]].forEach(function (v) {
      var o = c.createOscillator(); o.type = v[1]; o.frequency.value = v[0];
      var og = c.createGain(); og.gain.value = v[2];
      o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.5);
    });
    lp.connect(gn); gn.connect(master);
  };
  /* ---------- ここから：遊びの反応の音（どれもやさしく、短く） ---------- */
  function env(gn, t, a, peak, dec) {
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(peak, t + a);
    gn.gain.exponentialRampToValueAtTime(0.0006, t + a + dec);
  }
  function osc(type, f0, f1, t, dur, vol, pan, a) {
    var c = A.ctx, o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gn = c.createGain(); env(gn, t, a || 0.008, vol, dur);
    o.connect(gn); panNode(gn, pan || 0).connect(master);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  function noiseHit(t, type, f0, f1, q, dur, vol, pan) {
    var c = A.ctx, s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gn = c.createGain(); env(gn, t, 0.01, vol, dur);
    s.connect(f); f.connect(gn); panNode(gn, pan || 0).connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function now(d) { return A.ctx.currentTime + 0.01 + (d || 0); }

  /* アヒル：ピュッ・ピュッ */
  A.squeak = function (pan) {
    if (!ok()) return;
    for (var k = 0; k < 2; k++) {
      var t = now(k * 0.16), c = A.ctx, o = c.createOscillator(); o.type = 'square';
      o.frequency.setValueAtTime(1050, t); o.frequency.linearRampToValueAtTime(1500, t + 0.05); o.frequency.linearRampToValueAtTime(1150, t + 0.11);
      var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 2.5;
      var gn = c.createGain(); env(gn, t, 0.01, 0.09, 0.12);
      o.connect(bp); bp.connect(gn); panNode(gn, pan || 0).connect(master); o.start(t); o.stop(t + 0.16);
    }
  };
  /* ブイの鐘：チーン */
  A.bell = function (pan) {
    if (!ok()) return;
    var t = now(), base = 820;
    [[1, 0.05, 2.2], [2.76, 0.022, 1.2], [5.4, 0.012, 0.6]].forEach(function (p) { osc('sine', base * p[0], 0, t, p[2], p[1], pan, 0.004); });
  };
  /* 船の汽笛：プッ・プッ（n 回、高さ f） */
  A.toot = function (n, f, pan, delay) {
    if (!ok()) return;
    var c = A.ctx;
    for (var k = 0; k < n; k++) {
      var t = now((delay || 0) + k * 0.42), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300;
      var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.05, t + 0.04); gn.gain.setValueAtTime(0.05, t + 0.24); gn.gain.linearRampToValueAtTime(0, t + 0.32);
      [f, f * 1.006].forEach(function (fr) { var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(lp); o.start(t); o.stop(t + 0.35); });
      lp.connect(gn); panNode(gn, pan || 0).connect(master);
    }
  };
  /* カモメ：キュー、キュー */
  A.gull = function (pan) {
    if (!ok()) return;
    var n = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (var k = 0; k < n; k++) {
      var t = now(k * 0.24), c = A.ctx, o = c.createOscillator(); o.type = 'triangle';
      var f0 = 1500 + Math.random() * 300;
      o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.15, t + 0.04); o.frequency.exponentialRampToValueAtTime(f0 * 0.62, t + 0.19);
      var gn = c.createGain(); env(gn, t, 0.015, 0.035, 0.18);
      o.connect(gn); panNode(gn, pan || 0).connect(master); o.start(t); o.stop(t + 0.24);
    }
  };
  /* 見つけた！：キラン */
  A.chime = function () {
    if (!ok()) return;
    [1046.5, 1318.5, 1568, 2093].forEach(function (f, k) { osc('sine', f, 0, now(k * 0.09), 0.9, 0.045, 0, 0.005); osc('triangle', f * 2, 0, now(k * 0.09), 0.3, 0.012, 0, 0.005); });
  };
  /* ソナー：ピーン…（深いところ） */
  A.sonar = function () {
    if (!ok()) return;
    osc('sine', 1180, 1170, now(), 1.6, 0.05, 0, 0.01);
    osc('sine', 1180, 1170, now(0.55), 1.2, 0.018, 0.2, 0.01);
  };
  /* 空気を抜いて潜る：プシュー＋ごぼごぼ */
  A.vent = function () {
    if (!ok()) return;
    noiseHit(now(), 'highpass', 1800, 2400, 0.5, 1.3, 0.09, 0);
    for (var k = 0; k < 5; k++) bloop(0.08, 120 + Math.random() * 120, (Math.random() - 0.5) * 0.4, 0.08);
  };
  /* ぷかっ（ゆっくり浮かぶ） */
  A.pop = function () {
    if (!ok()) return;
    osc('sine', 170, 520, now(), 0.16, 0.16, 0, 0.01);
    noiseHit(now(0.05), 'lowpass', 1600, 500, 0.7, 0.6, 0.05, 0);
  };
  /* 小さなものが水に落ちる：ちゃぽん */
  A.plop = function (size, pan) {
    if (!ok()) return;
    size = size || 1;
    osc('sine', 600 / size, 1300 / size, now(), 0.09, 0.1, pan, 0.004);
    noiseHit(now(0.02), 'lowpass', 2200, 600, 0.7, 0.35 * size, 0.04 * size, pan);
  };
  /* レンズをふく：キュッ */
  A.wipe = function () {
    if (!ok()) return;
    noiseHit(now(), 'bandpass', 3200, 1600, 3, 0.16, 0.05, 0);
    osc('sine', 2200, 2900, now(), 0.08, 0.015, 0, 0.004);
  };
  /* よいしょ（ゆれる船をささえる） */
  A.heave = function (pan) {
    if (!ok()) return;
    osc('sine', 150, 105, now(), 0.22, 0.12, pan, 0.01);
    noiseHit(now(0.03), 'bandpass', 700, 500, 4, 0.18, 0.03, pan);
  };
  /* きらきら（大成功・直った） */
  A.sparkle = function () {
    if (!ok()) return;
    [784, 988, 1175, 1568, 1976, 2349].forEach(function (f, k) { osc('triangle', f, 0, now(k * 0.07), 0.55, 0.028, (k % 2 ? 0.3 : -0.3), 0.004); });
  };
  /* ぽよん（浮き輪） */
  A.boing = function (pan) {
    if (!ok()) return;
    var t = now(), c = A.ctx, o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(420, t + 0.08); o.frequency.exponentialRampToValueAtTime(260, t + 0.35);
    var lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 18; lg.gain.value = 25; lfo.connect(lg); lg.connect(o.frequency);
    var gn = c.createGain(); env(gn, t, 0.01, 0.12, 0.4);
    o.connect(gn); panNode(gn, pan || 0).connect(master); o.start(t); o.stop(t + 0.45); lfo.start(t); lfo.stop(t + 0.45);
  };
  /* 大きな波が岸の岩にあたる：ザッパーン */
  A.shore = function () {
    if (!ok()) return;
    noiseHit(now(), 'lowpass', 3200, 380, 0.6, 2.4, 0.2, 0);
    noiseHit(now(0.4), 'highpass', 2500, 2500, 0.5, 1.8, 0.05, 0);
    osc('sine', 70, 40, now(), 0.9, 0.18, 0, 0.02);
  };
  /* 海をなでる：さらさら */
  A.shh = function (pan) {
    if (!ok()) return;
    noiseHit(now(), 'bandpass', 1100, 800, 0.8, 0.45, 0.03, pan);
  };
  /* 丸窓のあかり：ポッ */
  A.lamp = function () {
    if (!ok()) return;
    osc('sine', 880, 1320, now(), 0.09, 0.06, 0.4, 0.004);
  };
  /* ハート：ポロン */
  A.heart = function () {
    if (!ok()) return;
    osc('sine', 880, 0, now(), 0.5, 0.04, 0, 0.005); osc('sine', 1318.5, 0, now(0.12), 0.6, 0.035, 0, 0.005);
  };
  /* ありがとう：ポッポー（漁船）とチリン */
  A.thanks = function () {
    if (!ok()) return;
    A.toot(2, 392, -0.3); A.sparkle();
  };
})(window);
