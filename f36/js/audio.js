/* 天文台の望遠鏡 — 音（WebAudio で合成。音声ファイルは使わない）
   夕方の虫の声と風、ドームが回る・シャッターが上がるモーターの音、望遠鏡のモーター、
   ランプのカチッ、土星が見えたときのやわらかい和音、夜のフクロウ、星をさわったときのきらり。音量はひかえめ。 */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U;
  var A = OB.audio = { ctx: null };
  var master, noiseBuf, wind, windF, motor, motorF, rumble, scope, scopeF, shimmer, shimF, paused = false;
  var nextBug = 1, nextOwl = 20, nextGear = 0, motorWas = 0, scopeWas = 0, phase = 'dusk';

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
    master = c.createGain(); master.gain.value = 0.85; master.connect(c.destination);
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    /* 風 */
    var ws = src(true); windF = c.createBiquadFilter(); windF.type = 'lowpass'; windF.frequency.value = 380; windF.Q.value = 0.5;
    wind = c.createGain(); wind.gain.value = 0; ws.connect(windF); windF.connect(wind); wind.connect(master); ws.start();
    /* ドームのモーター：ひくいうなりと、ごろごろ */
    var mo = c.createOscillator(); mo.type = 'sawtooth'; mo.frequency.value = 48;
    motorF = c.createBiquadFilter(); motorF.type = 'lowpass'; motorF.frequency.value = 180; motorF.Q.value = 1.2;
    motor = c.createGain(); motor.gain.value = 0; mo.connect(motorF); motorF.connect(motor); motor.connect(master); mo.start();
    var rs = src(true); var rf = c.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 140;
    rumble = c.createGain(); rumble.gain.value = 0; rs.connect(rf); rf.connect(rumble); rumble.connect(master); rs.start();
    /* 望遠鏡のモーター：少し高いウィーン */
    var so = c.createOscillator(); so.type = 'triangle'; so.frequency.value = 210;
    var so2 = c.createOscillator(); so2.type = 'sine'; so2.frequency.value = 423;
    scopeF = c.createBiquadFilter(); scopeF.type = 'bandpass'; scopeF.frequency.value = 520; scopeF.Q.value = 1.5;
    scope = c.createGain(); scope.gain.value = 0;
    so.connect(scopeF); so2.connect(scopeF); scopeF.connect(scope); scope.connect(master); so.start(); so2.start();
    A.scopeOsc = [so, so2];
    /* なぞったときの、さらさら */
    var ss = src(true); shimF = c.createBiquadFilter(); shimF.type = 'bandpass'; shimF.frequency.value = 5200; shimF.Q.value = 2.5;
    shimmer = c.createGain(); shimmer.gain.value = 0; ss.connect(shimF); shimF.connect(shimmer); shimmer.connect(master); ss.start();
  }
  function src(loop) { var s = A.ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = !!loop; return s; }
  function pan(node, p) {
    var c = A.ctx;
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = p; node.connect(s); return s; }
    return node;
  }
  function env(gn, t0, a, peak, d) {
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.linearRampToValueAtTime(peak, t0 + a);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  /* 毎フレーム：時間帯と、機械の動き */
  A.update = function (dt, G) {
    if (!ok()) return;
    var c = A.ctx, now = c.currentTime, S = G.S, t = G.t;
    var outside = 1 - U.sstep(0.2, 0.9, G.eyeK);
    wind.gain.setTargetAtTime((0.022 + 0.014 * Math.sin(t * 0.31) * Math.sin(t * 0.11 + 2)) * (0.4 + 0.6 * outside), now, 0.6);
    windF.frequency.setTargetAtTime(330 + 120 * Math.sin(t * 0.23), now, 0.8);
    /* モーター */
    var rot = U.sat(G.rate.rot / 0.5), sh = U.sat(G.rate.beta / 0.25), al = U.sat(G.rate.alt / 0.2);
    var m = Math.max(rot, sh);
    motor.gain.setTargetAtTime(0.05 * m, now, 0.15);
    rumble.gain.setTargetAtTime(0.09 * m, now, 0.15);
    motorF.frequency.setTargetAtTime(140 + 80 * m, now, 0.2);
    scope.gain.setTargetAtTime(0.022 * al, now, 0.12);
    if (A.scopeOsc) { A.scopeOsc[0].frequency.setTargetAtTime(190 + 60 * al, now, 0.2); A.scopeOsc[1].frequency.setTargetAtTime(381 + 120 * al, now, 0.2); }
    if (m > 0.2 && motorWas <= 0.2) clunk(0.7);
    if (m < 0.08 && motorWas >= 0.08) clunk(0.5);
    if (al > 0.2 && scopeWas <= 0.2) clunk(0.3);
    if (al < 0.05 && scopeWas >= 0.05) clunk(0.25);
    motorWas = m; scopeWas = al;
    /* シャッターの歯車のカタカタ */
    if (sh > 0.1) { nextGear -= dt; if (nextGear <= 0) { tick(0.25 * sh, 900 + Math.random() * 300); nextGear = 0.11 + Math.random() * 0.05; } }
    shimmer.gain.setTargetAtTime(0, now, 0.25);
    /* 虫の声（夕方〜夜のはじめ）。夜がふけると少なく */
    var bugs = (1 - U.sstep(0.75, 1, S) * 0.6) * outside;
    nextBug -= dt;
    if (nextBug <= 0) { if (bugs > 0.05) cricket(Math.random() * 1.6 - 0.8, bugs); nextBug = 0.45 + Math.random() * 1.1; }
    /* 夜のフクロウ */
    if (phase === 'after') {
      nextOwl -= dt;
      if (nextOwl <= 0) { owl(Math.random() * 1.2 - 0.6); nextOwl = 28 + Math.random() * 20; }
    }
  };
  A.phase = function (p) {
    phase = p;
    if (!ok()) return;
    if (p === 'after') nextOwl = 9 + Math.random() * 6;
  };
  A.reveal = function () { if (ok()) reveal(); };

  /* スズムシのような「リーン」 */
  function cricket(p, vol) {
    var c = A.ctx, t0 = c.currentTime + 0.02;
    var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 4300 + Math.random() * 500;
    var gn = c.createGain(); gn.gain.value = 0;
    o.connect(gn); pan(gn, p).connect(master);
    var n = 2 + Math.floor(Math.random() * 3), pk = 0.0055 * vol * (0.5 + Math.random() * 0.5), t = t0;
    for (var i = 0; i < n; i++) {
      gn.gain.setValueAtTime(0, t);
      gn.gain.linearRampToValueAtTime(pk, t + 0.02);
      gn.gain.setValueAtTime(pk, t + 0.14);
      gn.gain.linearRampToValueAtTime(0, t + 0.19);
      t += 0.24;
    }
    o.start(t0); o.stop(t + 0.1);
  }
  function clunk(v) {
    if (!ok()) return;
    var c = A.ctx, t0 = c.currentTime + 0.01;
    var o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(95, t0); o.frequency.exponentialRampToValueAtTime(50, t0 + 0.25);
    var gn = c.createGain(); env(gn, t0, 0.005, 0.12 * v, 0.3);
    o.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + 0.4);
    var s = src(false), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    var g2 = c.createGain(); env(g2, t0, 0.002, 0.08 * v, 0.12);
    s.connect(f); f.connect(g2); g2.connect(master); s.start(t0, Math.random()); s.stop(t0 + 0.2);
  }
  function tick(v, f0) {
    var c = A.ctx, t0 = c.currentTime + 0.005;
    var s = src(false), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = f0; f.Q.value = 4;
    var gn = c.createGain(); env(gn, t0, 0.001, 0.06 * v, 0.04);
    s.connect(f); f.connect(gn); gn.connect(master); s.start(t0, Math.random()); s.stop(t0 + 0.06);
  }
  A.click = function () {
    if (!ok()) return;
    var c = A.ctx, t0 = c.currentTime + 0.01;
    var s = src(false), f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500;
    var gn = c.createGain(); env(gn, t0, 0.001, 0.05, 0.03);
    s.connect(f); f.connect(gn); gn.connect(master); s.start(t0, Math.random()); s.stop(t0 + 0.05);
  };
  /* 土星が見えたとき：やわらかな和音がふくらむ */
  function reveal() {
    var c = A.ctx, t0 = c.currentTime + 0.05;
    [392, 493.9, 587.3, 740, 987.8].forEach(function (f, i) {
      var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.002);
      var gn = c.createGain();
      gn.gain.setValueAtTime(0.0001, t0 + i * 0.12);
      gn.gain.linearRampToValueAtTime(0.022 / (1 + i * 0.3), t0 + i * 0.12 + 1.6);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.12 + 7.5);
      o.connect(gn); pan(gn, (i - 2) * 0.25).connect(master); o.start(t0 + i * 0.12); o.stop(t0 + i * 0.12 + 7.8);
    });
  }
  A.twinkle = function () {
    if (!ok()) return;
    var c = A.ctx, t0 = c.currentTime + 0.01, notes = [1568, 1760, 2093, 2349, 2637, 3136];
    for (var i = 0; i < 2; i++) {
      var f = notes[Math.floor(Math.random() * notes.length)];
      var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      var gn = c.createGain(); env(gn, t0 + i * 0.09, 0.004, 0.028, 1.2);
      o.connect(gn); pan(gn, Math.random() * 1.2 - 0.6).connect(master); o.start(t0 + i * 0.09); o.stop(t0 + i * 0.09 + 1.3);
    }
  };
  A.touch = function (v) {
    if (!ok()) return;
    var c = A.ctx, t0 = c.currentTime + 0.01;
    var o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(880, t0); o.frequency.exponentialRampToValueAtTime(1320, t0 + 0.12);
    var gn = c.createGain(); env(gn, t0, 0.01, 0.025 * v, 0.5);
    o.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + 0.6);
  };
  A.trace = function (v) {
    if (!ok()) return;
    var now = A.ctx.currentTime;
    shimmer.gain.cancelScheduledValues(now);
    shimmer.gain.setTargetAtTime(0.02 * v, now, 0.03);
    shimF.frequency.setTargetAtTime(4200 + 2500 * v, now, 0.05);
  };
  /* ---------- 操作の結果の音（どれも小さく、やわらかく） ---------- */
  function tone(type, f0, f1, t0, dur, vol, p, q) {
    var c = A.ctx, o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur * (q || 0.6));
    var gn = c.createGain(); env(gn, t0, Math.min(0.02, dur * 0.2), vol, dur);
    o.connect(gn); (p ? pan(gn, p) : gn).connect(master); o.start(t0); o.stop(t0 + dur + 0.1);
    return o;
  }
  function noise(t0, dur, vol, type, f, Q, f1) {
    var c = A.ctx, s = src(false), fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = Q || 1;
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    var gn = c.createGain(); env(gn, t0, Math.min(0.05, dur * 0.3), vol, dur);
    s.connect(fl); fl.connect(gn); gn.connect(master); s.start(t0, Math.random()); s.stop(t0 + dur + 0.1);
  }
  function now() { return A.ctx.currentTime + 0.01; }
  /* 筒がシャッターにぶつかる：やわらかい「コツン」と、ばねの「ぼよん」 */
  A.bonk = function (v) {
    if (!ok()) return; var t0 = now(); v = v || 1;
    tone('sine', 190, 110, t0, 0.25, 0.09 * v);
    noise(t0, 0.08, 0.05 * v, 'lowpass', 900);
    var o = tone('sine', 330, 300, t0 + 0.05, 0.6, 0.018 * v);
    var lfo = A.ctx.createOscillator(), lg = A.ctx.createGain(); lfo.frequency.value = 9; lg.gain.value = 22;
    lfo.connect(lg); lg.connect(o.frequency); lfo.start(t0); lfo.stop(t0 + 0.8);
  };
  A.pop = function () { if (!ok()) return; var t0 = now(); tone('sine', 520, 980, t0, 0.18, 0.05); };
  A.tink = function (v) { if (!ok()) return; var t0 = now(); tone('sine', 2600 + Math.random() * 400, 0, t0, 0.12, 0.025 * Math.max(0.2, v)); };
  A.boltHome = function () {
    if (!ok()) return; var t0 = now();
    tone('sine', 480, 1250, t0, 0.3, 0.04, 0, 0.9); tone('triangle', 1600, 0, t0 + 0.68, 0.06, 0.03);
  };
  /* モーターが熱くなって止まる：「プシュー」 */
  A.steam = function (v) {
    if (!ok()) return; var t0 = now(); v = v || 1;
    noise(t0, 1.1 * v, 0.05 * v, 'bandpass', 5200, 0.8, 2600);
    tone('sine', 140, 70, t0, 0.5, 0.04 * v);
  };
  A.knock = function (v) { if (!ok()) return; var t0 = now(); v = v || 1; tone('sine', 430, 380, t0, 0.14, 0.06 * v); noise(t0, 0.04, 0.03 * v, 'bandpass', 1200, 2); };
  A.restart = function () {
    if (!ok()) return; var t0 = now();
    tone('triangle', 1400, 0, t0, 0.05, 0.03); tone('sawtooth', 50, 95, t0 + 0.08, 0.6, 0.02, 0, 0.9); tone('sine', 523, 0, t0 + 0.5, 0.3, 0.03); tone('sine', 784, 0, t0 + 0.62, 0.4, 0.03);
  };
  /* まぶしい：高い音がきらきら、ゆっくりふくらむ（こわくない） */
  A.glare = function () {
    if (!ok()) return; var t0 = now();
    [2093, 2637, 3136, 3951].forEach(function (f, i) {
      var c = A.ctx, o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      var gn = c.createGain(); gn.gain.setValueAtTime(0.0001, t0); gn.gain.linearRampToValueAtTime(0.012 / (1 + i * 0.4), t0 + 0.5 + i * 0.1);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4);
      o.connect(gn); pan(gn, (i - 1.5) * 0.3).connect(master); o.start(t0); o.stop(t0 + 2.5);
    });
  };
  A.filter = function () { if (!ok()) return; var t0 = now(); noise(t0, 0.35, 0.04, 'bandpass', 1800, 1, 600); tone('sine', 330, 0, t0 + 0.25, 0.9, 0.03); tone('sine', 495, 0, t0 + 0.35, 0.9, 0.022); };
  var lastFocus = 0;
  A.focus = function (v) {
    if (!ok()) return; var c = A.ctx; if (c.currentTime - lastFocus < 0.07) return; lastFocus = c.currentTime;
    var t0 = now(); noise(t0, 0.03, 0.025 * Math.min(1, v), 'bandpass', 3200 + Math.random() * 600, 6);
  };
  A.snap = function () { if (!ok()) return; var t0 = now(); tone('triangle', 2400, 0, t0, 0.05, 0.03); };
  /* 結果の質：大成功（きらきらの和音）・ふつう（2つの音）・いまいち（ぽわん） */
  A.great = function () {
    if (!ok()) return; var t0 = now();
    [1047, 1319, 1568, 2093, 2637].forEach(function (f, i) { tone('sine', f, 0, t0 + i * 0.09, 1.3, 0.026, (i - 2) * 0.25); });
    [523, 659, 784].forEach(function (f) { tone('triangle', f, 0, t0 + 0.1, 2.2, 0.012); });
  };
  A.good = function () { if (!ok()) return; var t0 = now(); tone('sine', 784, 0, t0, 0.9, 0.03); tone('sine', 1047, 0, t0 + 0.14, 1.1, 0.026); };
  A.meh = function () {
    if (!ok()) return; var t0 = now();
    var o = tone('sine', 360, 270, t0, 0.8, 0.035, 0, 0.9);
    var lfo = A.ctx.createOscillator(), lg = A.ctx.createGain(); lfo.frequency.value = 5; lg.gain.value = 9;
    lfo.connect(lg); lg.connect(o.frequency); lfo.start(t0); lfo.stop(t0 + 0.9);
  };
  /* 生きものたち */
  A.chirp = function (p) {
    if (!ok()) return; var t0 = now(), n = 2 + Math.floor(Math.random() * 3);
    for (var i = 0; i < n; i++) tone('sine', 3200 + Math.random() * 800, 4600 + Math.random() * 600, t0 + i * 0.11, 0.07, 0.022, p || 0, 0.8);
  };
  A.hoot = function (p) { if (ok()) owl(p || 0); };
  A.cricket = function (v) { if (ok()) cricket(Math.random() * 0.6 - 0.3, v || 3); };
  A.flutter = function () { if (!ok()) return; var t0 = now(); for (var i = 0; i < 4; i++) noise(t0 + i * 0.07, 0.05, 0.02, 'bandpass', 900, 1.5); };
  A.drop = function () { if (!ok()) return; var t0 = now(); tone('sine', 1300, 420, t0, 0.16, 0.045, 0, 0.7); };
  A.patter = function () { if (!ok()) return; var t0 = now(); for (var i = 0; i < 6; i++) tick(0.5, 3000 + Math.random() * 1500); };
  A.boing = function () { if (!ok()) return; var t0 = now(); tone('sine', 380, 900, t0, 0.32, 0.04, 0, 0.9); };
  A.meow = function () {
    if (!ok()) return; var c = A.ctx, t0 = now();
    var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t0); o.frequency.linearRampToValueAtTime(700, t0 + 0.15); o.frequency.linearRampToValueAtTime(480, t0 + 0.45);
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(800, t0); f.frequency.linearRampToValueAtTime(1300, t0 + 0.15); f.frequency.linearRampToValueAtTime(700, t0 + 0.45);
    var gn = c.createGain(); env(gn, t0, 0.05, 0.03, 0.45);
    o.connect(f); f.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + 0.6);
  };
  A.swirl = function () {
    if (!ok()) return; var c = A.ctx, t0 = now();
    var o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(500, t0);
    for (var i = 1; i <= 6; i++) o.frequency.linearRampToValueAtTime(i % 2 ? 900 : 520, t0 + i * 0.18);
    var gn = c.createGain(); env(gn, t0, 0.05, 0.03, 1.1);
    o.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + 1.2);
  };
  A.puff = function () { if (!ok()) return; var t0 = now(); noise(t0, 0.5, 0.03, 'bandpass', 1500, 0.8, 700); };
  A.meteor = function () { if (!ok()) return; var t0 = now(); tone('sine', 2637, 1568, t0, 0.7, 0.025, 0.3, 0.9); A.twinkle(); };
  /* 夜明け：鳥のさえずりと、あたたかい和音 */
  A.dawn = function () {
    if (!ok()) return; var t0 = now();
    [262, 330, 392, 523].forEach(function (f, i) {
      var c = A.ctx, o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      var gn = c.createGain(); gn.gain.setValueAtTime(0.0001, t0); gn.gain.linearRampToValueAtTime(0.016, t0 + 2.5 + i * 0.3);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 9);
      o.connect(gn); pan(gn, (i - 1.5) * 0.3).connect(master); o.start(t0); o.stop(t0 + 9.2);
    });
    for (var k = 0; k < 6; k++) (function (k) { g.setTimeout(function () { A.chirp(Math.random() * 1.2 - 0.6); }, 1500 + k * 1100 + Math.random() * 500); })(k);
  };
  A.lullaby = function () {
    if (!ok()) return; var t0 = now();
    [659, 587, 523, 392, 523].forEach(function (f, i) { tone('sine', f, 0, t0 + i * 0.45, 1.2, 0.024); });
  };

  /* フクロウ「ホー、ホッホー」 */
  function owl(p) {
    var c = A.ctx, t0 = c.currentTime + 0.05;
    [[0, 0.55], [0.75, 0.16], [0.98, 0.5]].forEach(function (s) {
      var o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(390, t0 + s[0]); o.frequency.linearRampToValueAtTime(350, t0 + s[0] + s[1]);
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      var gn = c.createGain();
      gn.gain.setValueAtTime(0.0001, t0 + s[0]);
      gn.gain.linearRampToValueAtTime(0.022, t0 + s[0] + 0.06);
      gn.gain.setValueAtTime(0.022, t0 + s[0] + s[1] - 0.06);
      gn.gain.linearRampToValueAtTime(0.0001, t0 + s[0] + s[1]);
      o.connect(f); f.connect(gn); pan(gn, p).connect(master); o.start(t0 + s[0]); o.stop(t0 + s[0] + s[1] + 0.05);
    });
  }
})(window);
