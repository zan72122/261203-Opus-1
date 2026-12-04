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
  A.land = function (grade) {
    if (!ok()) return;
    var now = A.ctx.currentTime; if (now - lastLand < 0.12) return; lastLand = now;
    burst(now + 0.005, 0.07, 'bandpass', 1500, 0.7, 0.018, 0.5);
    if (grade === 2 && Math.random() < 0.5) tone(now + 0.02, 2093, 2093, 0.2, 0.008);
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
  /* ---------- あそびの音（どれもやさしく、短く） ---------- */
  function lim(key, gap) { var now = A.ctx.currentTime; if (now - (lims[key] || 0) < gap) return false; lims[key] = now; return true; }
  var lims = {};
  /* 缶を持ち上げる「ひょい」 */
  A.lift = function () { if (!ok() || !lim('lift', 0.08)) return; var t = A.ctx.currentTime + 0.01; tone(t, 420, 760, 0.22, 0.035, 'triangle'); };
  /* 缶をもどす「コトン」 */
  A.clink = function () { if (!ok() || !lim('clink', 0.08)) return; var t = A.ctx.currentTime + 0.01; tone(t, 1300, 1250, 0.12, 0.02); burst(t, 0.05, 'bandpass', 900, 2, 0.02, -0.2); };
  /* 注ぐ「とくとく」 */
  A.pour = function () {
    if (!ok()) return; var t = A.ctx.currentTime + 0.05;
    for (var i = 0; i < 6; i++) tone(t + i * 0.12, 260 + Math.random() * 80, 180, 0.1, 0.035);
    burst(t, 0.8, 'lowpass', 500, 0.7, 0.012, 0);
  };
  /* ポンプから足す「とぷん」（たまるほど高く） */
  A.glug = function (lv) { if (!ok() || !lim('glug', 0.1)) return; var t = A.ctx.currentTime + 0.005; tone(t, 200 + 260 * lv, 140 + 200 * lv, 0.14, 0.045); };
  /* 空っぽ「ぽふ」 */
  A.empty = function () { if (!ok() || !lim('empty', 0.15)) return; var t = A.ctx.currentTime + 0.005; tone(t, 330, 300, 0.12, 0.03, 'triangle'); tone(t + 0.13, 300, 250, 0.16, 0.025, 'triangle'); };
  /* はねる「ぴちゃぴちゃ」 */
  A.splash = function () {
    if (!ok() || !lim('splash', 0.3)) return; var t = A.ctx.currentTime + 0.01;
    for (var i = 0; i < 7; i++) { tone(t + i * 0.06 + Math.random() * 0.03, 900 + Math.random() * 700, 500, 0.08, 0.025); }
    burst(t, 0.25, 'bandpass', 1800, 1.2, 0.03, 0);
  };
  /* ふく「きゅっきゅっ」 */
  A.wipe = function () { if (!ok() || !lim('wipe', 0.08)) return; var t = A.ctx.currentTime + 0.005; tone(t, 1500, 2300, 0.09, 0.018, 'triangle'); tone(t + 0.12, 1600, 2500, 0.09, 0.018, 'triangle'); };
  /* きらっ */
  A.sparkle = function () { if (!ok() || !lim('spk', 0.07)) return; var t = A.ctx.currentTime + 0.01; tone(t, 1760, 1760, 0.25, 0.018); tone(t + 0.07, 2640, 2640, 0.3, 0.012); };
  /* 紙がつまる「くしゃっ」と、やさしい「ポン・ポン」 */
  A.jam = function () {
    if (!ok()) return; var t = A.ctx.currentTime + 0.01;
    for (var i = 0; i < 5; i++) burst(t + i * 0.05, 0.08, 'bandpass', 2500 + Math.random() * 1500, 1, 0.03, 0);
    tone(t + 0.35, 523, 523, 0.4, 0.045); tone(t + 0.6, 392, 392, 0.55, 0.045);
  };
  /* 引き出す「ずるっ」 */
  A.pull = function () { if (!ok() || !lim('pull', 0.08)) return; var t = A.ctx.currentTime + 0.005; burst(t, 0.18, 'bandpass', 1800, 0.8, 0.03, 0.1); tone(t, 300, 600, 0.15, 0.02, 'triangle'); };
  /* 直った「ピロリン」 */
  A.fixed = function () { if (!ok()) return; var t = A.ctx.currentTime + 0.05; [659, 784, 1046].forEach(function (f, i) { tone(t + i * 0.12, f, f, 0.5, 0.045); }); };
  /* 熱くする「ぼわっ」 */
  A.heat = function () { if (!ok() || !lim('heat', 0.1)) return; var t = A.ctx.currentTime + 0.005; burst(t, 0.4, 'lowpass', 400, 0.7, 0.04, 0); tone(t, 180, 260, 0.3, 0.02, 'triangle'); };
  /* 水「しゃわっ」 */
  A.water = function () { if (!ok() || !lim('water', 0.15)) return; var t = A.ctx.currentTime + 0.005; burst(t, 0.45, 'highpass', 3000, 0.5, 0.03, 0); for (var i = 0; i < 4; i++) tone(t + i * 0.07, 1400 + i * 200, 1100, 0.07, 0.012); };
  /* カッター「カチッ」（止めると低く） */
  A.knife = function (on) { if (!ok()) return; var t = A.ctx.currentTime + 0.005; tone(t, on ? 1200 : 600, on ? 1500 : 450, 0.1, 0.035, 'square'); burst(t, 0.04, 'highpass', 3000, 0.7, 0.02, 0.3); };
  /* レバー「カチ」（段で高さが変わる） */
  A.click = function (n) { if (!ok()) return; var t = A.ctx.currentTime + 0.003; tone(t, 380 + n * 110, 380 + n * 110, 0.07, 0.03, 'square'); };
  /* できない「ぶぶ」（やさしく） */
  A.nope = function () { if (!ok() || !lim('nope', 0.25)) return; var t = A.ctx.currentTime + 0.005; tone(t, 220, 200, 0.12, 0.03, 'triangle'); tone(t + 0.15, 220, 196, 0.14, 0.03, 'triangle'); };
  /* 赤いボタン「プシュー」 */
  A.estop = function () { if (!ok()) return; var t = A.ctx.currentTime + 0.01; burst(t, 1.1, 'highpass', 2500, 0.4, 0.04, 0); tone(t, 660, 330, 0.5, 0.04); };
  A.release = function () { if (!ok()) return; var t = A.ctx.currentTime + 0.01; tone(t, 440, 660, 0.25, 0.035); };
  /* ロールを裏返す「くるりん」 */
  A.flip = function () { if (!ok()) return; var t = A.ctx.currentTime + 0.01; tone(t, 300, 900, 0.5, 0.04, 'triangle'); burst(t + 0.9, 0.15, 'lowpass', 200, 1, 0.05, -0.3); };
  /* ぐいっ */
  A.boing = function () { if (!ok() || !lim('boing', 0.2)) return; var t = A.ctx.currentTime + 0.005; tone(t, 180, 420, 0.25, 0.04, 'triangle'); };
  /* 新しいロール */
  A.splice = function () { if (!ok()) return; var t = A.ctx.currentTime + 0.01; burst(t, 0.6, 'lowpass', 250, 1, 0.05, -0.3); tone(t + 0.8, 523, 784, 0.3, 0.035); };
  /* はじめての種類「キラリン」、かべに飾る「ぺた」 */
  A.discover = function () { if (!ok()) return; var t = A.ctx.currentTime + 0.05; [784, 988, 1175, 1568].forEach(function (f, i) { tone(t + i * 0.09, f, f, 0.6, 0.035); }); };
  A.pin = function () { if (!ok()) return; var t = A.ctx.currentTime + 0.005; burst(t, 0.06, 'bandpass', 1200, 1.5, 0.04, 0); tone(t, 1046, 1046, 0.3, 0.025); };
  /* 見本をめくる「ぴらっ」 */
  A.page = function () { if (!ok()) return; var t = A.ctx.currentTime + 0.005; burst(t, 0.18, 'bandpass', 2600, 0.8, 0.03, 0); };
  /* 夕方（終わり方で少しちがう） */
  A.evening = function (kind) {
    if (!ok()) return; var t = A.ctx.currentTime + 0.4;
    var seq = kind === 'confetti' ? [523, 659, 784, 1046] : kind === 'funny' ? [523, 466, 587, 523] : kind === 'planes' ? [659, 784, 880, 784] : kind === 'bubbles' ? [784, 659, 698, 784] : [523, 587, 659, 523];
    seq.forEach(function (f, i) { tone(t + i * 0.28, f, f, 0.9, 0.035); });
  };
  /* さわった音「ぽこ」 */
  A.tap = function () {
    if (!ok()) return;
    var t = A.ctx.currentTime + 0.005;
    tone(t, 620, 330, 0.18, 0.05);
  };
})(window);
