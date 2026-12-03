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
  A.breach = function () {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.02;
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.6;
    f.frequency.setValueAtTime(220, t); f.frequency.exponentialRampToValueAtTime(1300, t + 1.6); f.frequency.exponentialRampToValueAtTime(500, t + 3.2);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.22, t + 0.9); gn.gain.linearRampToValueAtTime(0.16, t + 2.4); gn.gain.linearRampToValueAtTime(0, t + 3.6);
    s.connect(f); f.connect(gn); gn.connect(master); s.start(t); s.stop(t + 3.7);
    var o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(48, t); o.frequency.linearRampToValueAtTime(62, t + 1.5);
    var og = c.createGain(); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.18, t + 0.8); og.gain.linearRampToValueAtTime(0, t + 2.6);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + 2.7);
  };

  /* へさきが落ちる：ドーン＋ザバーン＋ぱらぱら */
  A.slam = function () {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.01;
    var o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(75, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.9);
    var og = c.createGain(); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.42, t + 0.02); og.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + 1.7);
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(380, t + 2.5);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.3, t + 0.05); gn.gain.exponentialRampToValueAtTime(0.002, t + 3);
    s.connect(f); f.connect(gn); gn.connect(master); s.start(t); s.stop(t + 3.1);
    var s2 = c.createBufferSource(); s2.buffer = noiseBuf; s2.loop = true;
    var f2 = c.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 2200;
    var g2 = c.createGain(); g2.gain.setValueAtTime(0, t + 0.6); g2.gain.linearRampToValueAtTime(0.06, t + 1.2); g2.gain.linearRampToValueAtTime(0, t + 4);
    s2.connect(f2); f2.connect(g2); g2.connect(master); s2.start(t + 0.6); s2.stop(t + 4.1);
  };

  /* 汽笛：低くやわらかい「ボーッ」 */
  A.horn = function () {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.02, dur = 1.6;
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
})(window);
