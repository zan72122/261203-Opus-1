/* 閘門 — 音（WebAudio で合成。外部の音声ファイルは使わない）
   風・水の音・満ちる水のごうごう・門のモーター・合図のベル・船の汽笛とエンジン・水が上まで届いたときの音・さわった音。音量はひかえめ。 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U;
  var A = LK.audio = { ctx: null };
  var master, noiseBuf, wind, windF, rush, rushF, splash, motor, motorG, eng, engG, engF, paused = false, nextBird = 4;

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

  function loopNoise(type, f, q, rate) {
    var c = A.ctx, s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate || 1;
    var fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    var gn = c.createGain(); gn.gain.value = 0;
    s.connect(fl); fl.connect(gn); gn.connect(master); s.start(0, Math.random() * 1.5);
    return { g: gn, f: fl };
  }

  function setup() {
    var c = A.ctx;
    master = c.createGain(); master.gain.value = 0.85; master.connect(c.destination);
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    var w = loopNoise('lowpass', 380, 0.4); wind = w.g; windF = w.f;
    var r = loopNoise('bandpass', 520, 0.6, 0.8); rush = r.g; rushF = r.f;
    var sp = loopNoise('highpass', 1800, 0.5); splash = sp.g;
    /* 門のモーター：ひくいうなり */
    motor = c.createOscillator(); motor.type = 'sawtooth'; motor.frequency.value = 58;
    var mf = c.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 240;
    motorG = c.createGain(); motorG.gain.value = 0;
    motor.connect(mf); mf.connect(motorG); motorG.connect(master); motor.start();
    /* 船のエンジン：とおくでドドド */
    eng = c.createOscillator(); eng.type = 'triangle'; eng.frequency.value = 42;
    var am = c.createGain(); am.gain.value = 0.6;
    var lfo = c.createOscillator(); lfo.frequency.value = 7; var lg = c.createGain(); lg.gain.value = 0.4;
    lfo.connect(lg); lg.connect(am.gain); lfo.start();
    engF = c.createBiquadFilter(); engF.type = 'lowpass'; engF.frequency.value = 180;
    engG = c.createGain(); engG.gain.value = 0;
    eng.connect(am); am.connect(engF); engF.connect(engG); engG.connect(master); eng.start();
  }

  /* 毎フレーム：状態にあわせて音量を変える */
  A.update = function (dt, st) {
    if (!ok()) return;
    var now = A.ctx.currentTime, t = st.t;
    wind.gain.setTargetAtTime(0.035 + 0.02 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1), now, 0.5);
    windF.frequency.setTargetAtTime(360 + 140 * Math.sin(t * 0.21), now, 0.8);
    var flow = (LK.water.flow || 0), jet = LK.water.jet || 0, drain = st.drainValve || 0;
    rush.gain.setTargetAtTime(0.012 + 0.11 * flow + 0.06 * drain, now, 0.4);
    rushF.frequency.setTargetAtTime(380 + 420 * flow, now, 0.5);
    splash.gain.setTargetAtTime(0.05 * jet * (st.lv[1] < LK.water.JET_Y - 0.3 ? 1 : 0.25), now, 0.3);
    motorG.gain.setTargetAtTime(st.gateMoving ? 0.035 : 0, now, 0.25);
    var v = Math.abs(LK.ship.v);
    engG.gain.setTargetAtTime(0.02 + 0.05 * Math.min(1, v / 5), now, 0.6);
    eng.frequency.setTargetAtTime(38 + 6 * Math.min(1, v / 5), now, 0.8);
    nextBird -= dt;
    if (nextBird < 0) { nextBird = 5 + Math.random() * 9; A.bird(Math.random() * 1.4 - 0.7, 0.5); }
  };

  function pan(node, p) {
    var c = A.ctx;
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = p; node.connect(s); return s; }
    return node;
  }

  /* 汽笛「ボーーッ」 */
  A.horn = function (len) {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.02, L = len || 1.8;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.11, t + 0.18); gn.gain.setValueAtTime(0.11, t + L - 0.3); gn.gain.linearRampToValueAtTime(0, t + L);
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 1.2;
    f.connect(gn); gn.connect(master);
    [110, 165.5, 220.4].forEach(function (fr, i) {
      var o = c.createOscillator(); o.type = i === 0 ? 'sawtooth' : 'square';
      o.frequency.setValueAtTime(fr * 0.985, t); o.frequency.linearRampToValueAtTime(fr, t + 0.25);
      var og = c.createGain(); og.gain.value = [0.6, 0.25, 0.12][i];
      o.connect(og); og.connect(f); o.start(t); o.stop(t + L + 0.05);
    });
  };

  /* 合図のベル「ポーン、ポーン」（門が動く前） */
  A.bell = function () {
    if (!ok()) return;
    var c = A.ctx;
    [0, 0.7].forEach(function (dly, k) {
      var t = c.currentTime + 0.02 + dly;
      [1, 2.76, 5.4].forEach(function (m, i) {
        var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = (k ? 784 : 988) * m;
        var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
        gn.gain.linearRampToValueAtTime(0.06 / (i + 1), t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0005, t + 1.6 / (i + 1));
        o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 1.7);
      });
    });
  };

  /* 水が上まで届いた：明るく上がっていく音 */
  A.chime = function () {
    if (!ok()) return;
    var c = A.ctx, notes = [523.3, 659.3, 784, 1046.5];
    notes.forEach(function (fr, i) {
      var t = c.currentTime + 0.05 + i * 0.16;
      var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = fr;
      var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = fr * 3.01;
      var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
      gn.gain.linearRampToValueAtTime(0.07, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0005, t + 1.4);
      var g2 = c.createGain(); g2.gain.value = 0.25;
      o.connect(gn); o2.connect(g2); g2.connect(gn); gn.connect(master);
      o.start(t); o2.start(t); o.stop(t + 1.5); o2.stop(t + 1.5);
    });
  };

  /* ぽちゃん（水をさわった） */
  A.plop = function (p) {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.01;
    var o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(380 + Math.random() * 120, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.09);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.12, t + 0.008); gn.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
    o.connect(gn); pan(gn, p || 0).connect(master); o.start(t); o.stop(t + 0.2);
  };

  /* 鳥のさえずり（小さく、とおくで） */
  A.bird = function (p, vol) {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.02, n = 2 + Math.floor(Math.random() * 3), f0 = 2600 + Math.random() * 1200;
    var o = c.createOscillator(); o.type = 'sine';
    var gn = c.createGain(); gn.gain.value = 0;
    o.connect(gn); pan(gn, p).connect(master);
    for (var i = 0; i < n; i++) {
      var tt = t + i * 0.16;
      o.frequency.setValueAtTime(f0, tt); o.frequency.exponentialRampToValueAtTime(f0 * 1.5, tt + 0.07);
      gn.gain.setValueAtTime(0, tt); gn.gain.linearRampToValueAtTime(0.018 * vol, tt + 0.015); gn.gain.linearRampToValueAtTime(0, tt + 0.1);
    }
    o.start(t); o.stop(t + n * 0.16 + 0.1);
  };

  /* かもめ「ミャーオ」 */
  A.gull = function (p) {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.02;
    for (var k = 0; k < 2; k++) {
      var tt = t + k * 0.42;
      var o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(1300, tt); o.frequency.linearRampToValueAtTime(1750, tt + 0.08); o.frequency.exponentialRampToValueAtTime(900, tt + 0.34);
      var f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1600; f.Q.value = 3;
      var gn = c.createGain(); gn.gain.setValueAtTime(0, tt);
      gn.gain.linearRampToValueAtTime(0.03, tt + 0.04); gn.gain.linearRampToValueAtTime(0, tt + 0.36);
      o.connect(f); f.connect(gn); pan(gn, p).connect(master); o.start(tt); o.stop(tt + 0.4);
    }
  };

  /* とん（地面や壁をさわった） */
  A.tick = function () {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.01;
    var o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(660, t); o.frequency.exponentialRampToValueAtTime(330, t + 0.08);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.06, t + 0.005); gn.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.16);
  };
})(window);
