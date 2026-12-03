/* 輪転印刷機 — 音（WebAudio で合成。音声ファイルは使わない）
   工場の空気の音、モーターのうなり、胴が1回転するごとの「トン」、断裁の「シャッ」、紙が積もる「パサッ」、
   起動の合図「ポーン」、止まったときの空気の「プシュー」、さわった音。音量はひかえめ。 */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U;
  var A = RP.audio = { ctx: null };
  var master, noiseBuf, room, rum, rumF, hum, humO1, humO2, humF, whine, whineO, paused = false, ph = 0, lastCut = 0, lastLand = 0;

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

  function setup() {
    var c = A.ctx;
    master = c.createGain(); master.gain.value = 0.85;
    var comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
    master.connect(comp); comp.connect(c.destination);
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    /* 工場の空気（換気のひくい音） */
    var rs = src(true), rf = c.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 260;
    room = c.createGain(); room.gain.value = 0.035;
    rs.connect(rf); rf.connect(room); room.connect(master); rs.start();
    /* 機械のごうごう */
    var ms = src(true); ms.playbackRate.value = 0.8;
    rumF = c.createBiquadFilter(); rumF.type = 'bandpass'; rumF.frequency.value = 180; rumF.Q.value = 0.7;
    rum = c.createGain(); rum.gain.value = 0;
    ms.connect(rumF); rumF.connect(rum); rum.connect(master); ms.start();
    /* モーターのうなり */
    humO1 = c.createOscillator(); humO1.type = 'sawtooth'; humO1.frequency.value = 40;
    humO2 = c.createOscillator(); humO2.type = 'triangle'; humO2.frequency.value = 80;
    humF = c.createBiquadFilter(); humF.type = 'lowpass'; humF.frequency.value = 300;
    hum = c.createGain(); hum.gain.value = 0;
    humO1.connect(humF); humO2.connect(humF); humF.connect(hum); hum.connect(master); humO1.start(); humO2.start();
    /* 歯車のかすかな高い音 */
    whineO = c.createOscillator(); whineO.type = 'sine'; whineO.frequency.value = 300;
    whine = c.createGain(); whine.gain.value = 0;
    whineO.connect(whine); whine.connect(master); whineO.start();
  }
  function src(loop) { var s = A.ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = !!loop; return s; }
  function pan(node, p) {
    var c = A.ctx;
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = p; node.connect(s); return s; }
    return node;
  }
  /* 短いノイズのかたまり */
  function burst(t0, dur, type, freq, q, vol, p) {
    var c = A.ctx, s = src(false), f = c.createBiquadFilter(), gn = c.createGain();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.004); gn.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    s.connect(f); f.connect(gn); pan(gn, p || 0).connect(master);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
  }
  function tone(t0, f0, f1, dur, vol, type) {
    var c = A.ctx, o = c.createOscillator(), gn = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.6);
    gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    o.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  /* 毎フレーム：速さ v（m/s）に合わせる */
  A.update = function (dt, v, run) {
    if (!ok()) return;
    var c = A.ctx, now = c.currentTime, vn = U.sat(v / 4.2);
    rum.gain.setTargetAtTime(0.05 * Math.sqrt(vn) + 0.01 * run, now, 0.15);
    rumF.frequency.setTargetAtTime(140 + 260 * vn, now, 0.2);
    hum.gain.setTargetAtTime(0.025 * run * (0.5 + 0.5 * vn), now, 0.2);
    humO1.frequency.setTargetAtTime(38 + 34 * vn, now, 0.15);
    humO2.frequency.setTargetAtTime(76 + 68 * vn, now, 0.15);
    humF.frequency.setTargetAtTime(220 + 500 * vn, now, 0.2);
    whine.gain.setTargetAtTime(0.0035 * vn, now, 0.3);
    whineO.frequency.setTargetAtTime(260 + 520 * vn, now, 0.2);
    /* 胴が1回転するごとの「トン」（速くなると細かく、小さく） */
    var rate = v / RP.web.L;
    ph += rate * dt;
    if (ph >= 1) {
      ph -= Math.floor(ph);
      var vol = 0.05 * (1 - U.sstep(4, 7, rate)) + 0.012;
      if (rate > 0.05) burst(now + 0.01, 0.09, 'lowpass', 220, 0.8, vol, -0.2);
    }
  };
  /* 断裁「シャッ」 */
  A.cut = function () {
    if (!ok()) return;
    var now = A.ctx.currentTime; if (now - lastCut < 0.09) return; lastCut = now;
    burst(now + 0.005, 0.05, 'highpass', 3200, 0.6, 0.02, 0.4);
  };
  /* 紙がパイルに積もる「パサッ」 */
  A.land = function () {
    if (!ok()) return;
    var now = A.ctx.currentTime; if (now - lastLand < 0.12) return; lastLand = now;
    burst(now + 0.005, 0.07, 'bandpass', 1500, 0.7, 0.018, 0.5);
  };
  /* 起動の合図「ポーン ポーン」 */
  A.chime = function () {
    if (!ok()) return;
    var t = A.ctx.currentTime + 0.05;
    tone(t, 784, 784, 1.1, 0.06); tone(t, 1568, 1568, 0.6, 0.015);
    tone(t + 0.55, 659, 659, 1.4, 0.06); tone(t + 0.55, 1318, 1318, 0.7, 0.015);
  };
  /* 回りはじめの「ガチャン」と空気 */
  A.start = function () {
    if (!ok()) return;
    var t = A.ctx.currentTime + 0.02;
    burst(t, 0.18, 'lowpass', 300, 1, 0.08, 0);
    burst(t + 0.05, 0.5, 'highpass', 2500, 0.5, 0.015, 0);
  };
  /* 止まったときの「プシュー」 */
  A.hiss = function () {
    if (!ok()) return;
    var t = A.ctx.currentTime + 0.02;
    burst(t, 1.6, 'highpass', 2200, 0.4, 0.035, -0.3);
    burst(t, 0.25, 'lowpass', 160, 1, 0.05, 0);
  };
  /* パイルが運ばれる「ゴロゴロ」 */
  A.roll = function () {
    if (!ok()) return;
    var t = A.ctx.currentTime + 0.02;
    for (var i = 0; i < 14; i++) burst(t + i * 0.17, 0.12, 'lowpass', 180, 1, 0.025, 0.5);
  };
  /* さわった音「ぽこ」 */
  A.tap = function () {
    if (!ok()) return;
    var t = A.ctx.currentTime + 0.005;
    tone(t, 620, 330, 0.18, 0.05);
  };
})(window);
