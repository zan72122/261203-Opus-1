/* 閘門 — 音（WebAudio で合成。外部の音声ファイルは使わない）
   風・水の音・満ちる水のごうごう・門のモーター・合図のベル・船の汽笛とエンジン・水が上まで届いたときの音・さわった音。音量はひかえめ。 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U;
  var A = LK.audio = { ctx: null };
  var master, noiseBuf, wind, windF, rush, rushF, splash, motor, motorG, eng, engG, engF, rainG, paused = false, nextBird = 4;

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
    var rn = loopNoise('highpass', 3200, 0.3, 1.3); rainG = rn.g;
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
    var q = st.q || {}, big = Math.min(1, (Math.abs(q.U || 0) + Math.abs(q.L || 0)) / 6);
    rush.gain.setTargetAtTime(0.012 + 0.11 * flow + 0.05 * Math.min(1, drain) + 0.12 * big, now, 0.4);
    rushF.frequency.setTargetAtTime(380 + 420 * flow, now, 0.5);
    splash.gain.setTargetAtTime(0.05 * jet * (st.lv[1] < LK.water.JET_Y - 0.3 ? 1 : 0.25), now, 0.3);
    motorG.gain.setTargetAtTime(st.gateMoving ? 0.035 : 0, now, 0.25);
    var v = Math.abs(LK.ship.v);
    engG.gain.setTargetAtTime(0.02 + 0.05 * Math.min(1, v / 5), now, 0.6);
    eng.frequency.setTargetAtTime(38 + 6 * Math.min(1, v / 5), now, 0.8);
    nextBird -= dt;
    if (nextBird < 0) { nextBird = 5 + Math.random() * 9; A.bird(Math.random() * 1.4 - 0.7, 0.5); }
    /* 雨のさあさあ */
    var ra = LK.props ? (LK.props.rainA || 0) : 0;
    rainG.gain.setTargetAtTime(0.05 * ra, now, 0.4);
  };

  /* ---- 小さな音の部品 ---- */
  function tone(type, f0, f1, t0, len, vol, p) {
    var c = A.ctx, o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + len);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t0);
    gn.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.02, len * 0.2)); gn.gain.exponentialRampToValueAtTime(0.0005, t0 + len);
    o.connect(gn); (p !== undefined ? pan(gn, p) : gn).connect(master); o.start(t0); o.stop(t0 + len + 0.05);
  }
  function noise(type, f, q, t0, len, vol, f1) {
    var c = A.ctx, s = c.createBufferSource(); s.buffer = noiseBuf;
    var fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = q || 0.7;
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t0 + len);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t0);
    gn.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.05, len * 0.2)); gn.gain.exponentialRampToValueAtTime(0.0005, t0 + len);
    s.connect(fl); fl.connect(gn); gn.connect(master); s.start(t0, Math.random()); s.stop(t0 + len + 0.05);
  }
  function now0() { return A.ctx.currentTime + 0.01; }

  /* 水がどっと流れる「ざばーっ」（こわくない、ひくめの水音） */
  A.rush = function (k) {
    if (!ok()) return;
    var t = now0();
    noise('lowpass', 900, 0.6, t, 2.6 + k * 1.5, 0.16 + 0.12 * k, 300);
    noise('bandpass', 1800, 0.8, t + 0.05, 1.6, 0.06 + 0.05 * k, 600);
  };
  A.splashSmall = function () { if (!ok()) return; noise('bandpass', 1400, 0.9, now0(), 0.8, 0.07, 500); };
  A.splashBig = function (k) { if (!ok()) return; var t = now0(); noise('lowpass', 700, 0.8, t, 0.9, 0.12 * (k || 1), 200); tone('sine', 220, 90, t, 0.3, 0.07); };
  /* ぴったり：きらりん */
  A.perfect = function () {
    if (!ok()) return;
    var t = now0();
    [1046.5, 1318.5, 1568, 2093].forEach(function (f, i) { tone('sine', f, f, t + i * 0.07, 0.6, 0.05); });
  };
  /* ごつん（やわらかいゴムに当たったような「ぼよん」） */
  A.bonk = function (k) {
    if (!ok()) return;
    var t = now0(), c = A.ctx;
    var o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(95, t + 0.25); o.frequency.exponentialRampToValueAtTime(140, t + 0.4);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.16 * (0.5 + 0.5 * (k || 0.5)), t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0005, t + 0.5);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.55);
    noise('lowpass', 400, 0.7, t, 0.25, 0.06);
  };
  A.boing = function (k) {
    if (!ok()) return;
    var t = now0(), c = A.ctx, o = c.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(330, t);
    var lfo = c.createOscillator(); lfo.frequency.value = 14; var lg = c.createGain(); lg.gain.value = 60;
    lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + 0.5);
    o.frequency.exponentialRampToValueAtTime(220, t + 0.45);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.09 * (k || 1), t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0005, t + 0.5);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.55);
  };
  /* 門のモーターが熱くなった「ぷすー」 */
  A.overheat = function () {
    if (!ok()) return;
    var t = now0();
    tone('square', 520, 520, t, 0.12, 0.025); tone('square', 420, 420, t + 0.16, 0.14, 0.025);
    noise('highpass', 1500, 0.5, t + 0.2, 1.4, 0.05, 700);
    tone('sawtooth', 90, 40, t, 0.8, 0.03);
  };
  A.fizz = function () { if (!ok()) return; noise('highpass', 2500, 0.5, now0(), 0.35, 0.035); };
  A.cool = function () { if (!ok()) return; noise('highpass', 2200, 0.4, now0(), 0.9, 0.05, 900); };
  A.clunk = function () { if (!ok()) return; var t = now0(); tone('triangle', 160, 80, t, 0.18, 0.08); noise('lowpass', 600, 0.7, t, 0.12, 0.05); };
  /* トン（かなづち） */
  A.hammer = function () { if (!ok()) return; var t = now0(); tone('triangle', 900, 600, t, 0.09, 0.08); tone('sine', 1800, 1500, t, 0.05, 0.03); };
  /* なおった：ピロリン */
  A.fixed = function () {
    if (!ok()) return;
    var t = now0();
    [784, 988, 1175, 1568].forEach(function (f, i) { tone('triangle', f, f, t + i * 0.08, 0.35, 0.045); });
  };
  /* ハンドルのカチャ（段ごとに少し高く） */
  A.clank = function (n) {
    if (!ok()) return;
    var t = now0(), f = 500 + (n || 1) * 120;
    tone('square', f, f * 0.8, t, 0.07, 0.03); noise('bandpass', 3000, 2, t, 0.06, 0.05);
    tone('triangle', f * 1.5, f * 1.5, t + 0.08, 0.1, 0.025);
  };
  A.squeak = function () { if (!ok()) return; var t = now0(); tone('triangle', 900, 500, t, 0.35, 0.035); tone('triangle', 800, 450, t + 0.15, 0.3, 0.03); };
  A.hiss = function () { if (!ok()) return; noise('highpass', 1800, 0.4, now0(), 0.6, 0.025, 900); };
  /* ハンドルがぽーん */
  A.pop = function () {
    if (!ok()) return;
    var t = now0();
    tone('sine', 300, 1400, t, 0.18, 0.12);
    tone('triangle', 700, 350, t + 0.2, 0.5, 0.05);
  };
  A.boop = function (k) { if (!ok()) return; var f = 420 * (k || 1); tone('sine', f, f * 1.6, now0(), 0.14, 0.08); };
  A.pip = function () { if (!ok()) return; tone('sine', 1320, 1760, now0(), 0.12, 0.05); };
  A.whoosh = function () { if (!ok()) return; noise('bandpass', 600, 1.2, now0(), 0.5, 0.06, 2000); };
  /* 船：ボッ？（川底について動けない） */
  A.toot2 = function () {
    if (!ok()) return;
    var c = A.ctx, t = now0();
    [0, 0.3].forEach(function (d, k) {
      var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(k ? 125 : 110, t + d); o.frequency.linearRampToValueAtTime(k ? 140 : 110, t + d + 0.2);
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
      var gn = c.createGain(); gn.gain.setValueAtTime(0, t + d); gn.gain.linearRampToValueAtTime(0.08, t + d + 0.03); gn.gain.linearRampToValueAtTime(0, t + d + 0.22);
      o.connect(f); f.connect(gn); gn.connect(master); o.start(t + d); o.stop(t + d + 0.25);
    });
  };
  /* ポッポッポー（たのしい・わらう） */
  A.toot3 = function () {
    if (!ok()) return;
    var c = A.ctx, t = now0();
    [[0, 0.15, 165], [0.22, 0.15, 165], [0.44, 0.5, 196]].forEach(function (a) {
      var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = a[2];
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 800;
      var gn = c.createGain(); gn.gain.setValueAtTime(0, t + a[0]); gn.gain.linearRampToValueAtTime(0.07, t + a[0] + 0.03); gn.gain.setValueAtTime(0.07, t + a[0] + a[1] - 0.05); gn.gain.linearRampToValueAtTime(0, t + a[0] + a[1]);
      o.connect(f); f.connect(gn); gn.connect(master); o.start(t + a[0]); o.stop(t + a[0] + a[1] + 0.05);
    });
  };
  /* バックのピッピッ */
  A.beeps = function (n) { if (!ok()) return; var t = now0(); for (var i = 0; i < (n || 3); i++) tone('square', 1100, 1100, t + i * 0.32, 0.14, 0.022); };
  /* 船が川底について「ぎぎ…」 */
  A.creak = function () { if (!ok()) return; var t = now0(); tone('sawtooth', 70, 55, t, 0.9, 0.04); noise('lowpass', 300, 1, t, 0.8, 0.05); };
  A.floatUp = function () { if (!ok()) return; var t = now0(); tone('sine', 300, 600, t, 0.3, 0.07); tone('sine', 450, 900, t + 0.12, 0.3, 0.05); };
  /* 大成功のファンファーレ（やさしく） */
  A.fanfare = function () {
    if (!ok()) return;
    var t = now0(), mel = [[523.3, 0, 0.18], [659.3, 0.18, 0.18], [784, 0.36, 0.18], [1046.5, 0.54, 0.6], [784, 0.9, 0.16], [1046.5, 1.08, 0.8]];
    mel.forEach(function (m) { tone('triangle', m[0], m[0], t + m[1], m[2] + 0.25, 0.07); tone('sine', m[0] * 2, m[0] * 2, t + m[1], m[2], 0.02); });
    A.toot3();
  };
  /* いまいち：ぷぇ〜（おどけた音） */
  A.meh = function () {
    if (!ok()) return;
    var c = A.ctx, t = now0(), o = c.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(392, t); o.frequency.linearRampToValueAtTime(330, t + 0.3); o.frequency.linearRampToValueAtTime(262, t + 0.9);
    var lfo = c.createOscillator(); lfo.frequency.value = 6; var lg = c.createGain(); lg.gain.value = 8; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + 1);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.07, t + 0.05); gn.gain.linearRampToValueAtTime(0, t + 1.0);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 1.05);
  };
  /* 水が下までぬけた：さがっていくチャイム */
  A.chimeDown = function () {
    if (!ok()) return;
    var t = now0();
    [1046.5, 784, 659.3, 523.3].forEach(function (f, i) { tone('sine', f, f, t + i * 0.16, 1.2, 0.06); });
  };
  A.bedReveal = function () { if (!ok()) return; var t = now0(); [392, 523.3, 659.3].forEach(function (f, i) { tone('triangle', f, f, t + i * 0.12, 0.5, 0.04); }); };
  A.treasure = function () {
    if (!ok()) return;
    var t = now0();
    [1318.5, 1568, 2093, 2637, 3136].forEach(function (f, i) { tone('sine', f, f, t + i * 0.06, 0.5, 0.04); });
  };
  A.rainStart = function () { if (!ok()) return; noise('highpass', 2500, 0.3, now0(), 1.2, 0.03); };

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
