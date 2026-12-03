/* 飛行機の離陸 — 音（WebAudio で合成。外部の音声ファイルは使わない）
   ジェットエンジン：高い「キーン」（タービン）、ファンの「ブーン」、離陸の「ゴーッ」、低い地ひびき。
   音は空気を伝わって遅れて届く（遠くの飛行機の音は数秒おくれる）。近づくと高く、遠ざかると低く聞こえる。 */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, cam = AP.cam;
  var A = AP.audio = { ctx: null };
  var master, comp, noiseBuf, paused = false;
  var eng = null, amb = null;
  var hist = [], histT = 0;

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

  function setup() {
    var c = A.ctx;
    comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
    master = c.createGain(); master.gain.value = 0.85;
    master.connect(comp); comp.connect(c.destination);
    var n = c.sampleRate * 3, b = c.createBuffer(2, n, c.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), last = 0;
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    noiseBuf = b;

    /* ---- エンジン ---- */
    eng = {};
    eng.out = c.createGain(); eng.out.gain.value = 0;
    eng.air = c.createBiquadFilter(); eng.air.type = 'lowpass'; eng.air.frequency.value = 9000; eng.air.Q.value = 0.5;
    eng.pan = c.createStereoPanner ? c.createStereoPanner() : null;
    eng.out.connect(eng.air);
    if (eng.pan) { eng.air.connect(eng.pan); eng.pan.connect(master); } else eng.air.connect(master);
    /* タービンの高い音（キーン） */
    eng.wh = c.createOscillator(); eng.wh.type = 'sine'; eng.wh.frequency.value = 2600;
    eng.wh2 = c.createOscillator(); eng.wh2.type = 'sine'; eng.wh2.frequency.value = 3900;
    eng.whG = c.createGain(); eng.whG.gain.value = 0.0;
    var wg2 = c.createGain(); wg2.gain.value = 0.45;
    eng.wh.connect(eng.whG); eng.wh2.connect(wg2); wg2.connect(eng.whG); eng.whG.connect(eng.out);
    eng.wh.start(); eng.wh2.start();
    /* ファンの音（ブーン：のこぎり波を少しまるめて） */
    eng.fan = c.createOscillator(); eng.fan.type = 'sawtooth'; eng.fan.frequency.value = 180;
    eng.fanF = c.createBiquadFilter(); eng.fanF.type = 'lowpass'; eng.fanF.frequency.value = 900;
    eng.fanG = c.createGain(); eng.fanG.gain.value = 0;
    eng.fan.connect(eng.fanF); eng.fanF.connect(eng.fanG); eng.fanG.connect(eng.out); eng.fan.start();
    /* 噴き出す空気のゴーッ */
    eng.jet = c.createBufferSource(); eng.jet.buffer = noiseBuf; eng.jet.loop = true;
    eng.jetF = c.createBiquadFilter(); eng.jetF.type = 'lowpass'; eng.jetF.frequency.value = 600; eng.jetF.Q.value = 0.3;
    eng.jetF2 = c.createBiquadFilter(); eng.jetF2.type = 'highpass'; eng.jetF2.frequency.value = 60;
    eng.jetG = c.createGain(); eng.jetG.gain.value = 0;
    eng.jet.connect(eng.jetF); eng.jetF.connect(eng.jetF2); eng.jetF2.connect(eng.jetG); eng.jetG.connect(eng.out); eng.jet.start();
    /* 低い地ひびき（ゆらぎつき） */
    eng.rum = c.createBufferSource(); eng.rum.buffer = noiseBuf; eng.rum.loop = true; eng.rum.playbackRate.value = 0.5;
    eng.rumF = c.createBiquadFilter(); eng.rumF.type = 'lowpass'; eng.rumF.frequency.value = 110;
    eng.rumG = c.createGain(); eng.rumG.gain.value = 0;
    var lfo = c.createOscillator(); lfo.frequency.value = 3.1; var lg = c.createGain(); lg.gain.value = 0.35;
    var rumAM = c.createGain(); rumAM.gain.value = 0.65;
    lfo.connect(lg); lg.connect(rumAM.gain); lfo.start();
    eng.rum.connect(eng.rumF); eng.rumF.connect(rumAM); rumAM.connect(eng.rumG); eng.rumG.connect(master); eng.rum.start(0.7);

    /* ---- まわりの音：風と、遠くの町のざわめき ---- */
    amb = {};
    var ws = c.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
    amb.wf = c.createBiquadFilter(); amb.wf.type = 'lowpass'; amb.wf.frequency.value = 380; amb.wf.Q.value = 0.4;
    amb.w = c.createGain(); amb.w.gain.value = 0;
    ws.connect(amb.wf); amb.wf.connect(amb.w); amb.w.connect(master); ws.start(0, 1.3);
  }

  /* 飛行機の位置とエンジンの強さの記録（音が届くまでの遅れのため） */
  A.record = function (t, x, y, z, n1) {
    if (t - histT < 0.05 && hist.length) return;
    histT = t;
    hist.push([t, x, y, z, n1]);
    if (hist.length > 1400) hist.splice(0, 200);
  };
  A.clear = function () { hist.length = 0; histT = -1; };
  function stateAt(tq) {
    if (!hist.length) return null;
    if (tq <= hist[0][0]) return hist[0];
    for (var i = hist.length - 1; i > 0; i--) {
      if (hist[i - 1][0] <= tq) {
        var a = hist[i - 1], b = hist[i], k = (tq - a[0]) / Math.max(1e-6, b[0] - a[0]);
        return [tq, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k, a[4] + (b[4] - a[4]) * k];
      }
    }
    return hist[hist.length - 1];
  }

  var prevD = -1, dop = 1;
  A.update = function (dt, t) {
    if (!A.ctx || A.ctx.state !== 'running' || !eng) return;
    var c = A.ctx, now = c.currentTime;
    /* 音の届く時刻をさがす */
    var tr = t, s = null;
    for (var k = 0; k < 4; k++) {
      s = stateAt(tr); if (!s) return;
      var dx = s[1] - cam.x, dy = s[2] + 5 - cam.y, dz = s[3] - cam.z;
      tr = t - Math.sqrt(dx * dx + dy * dy + dz * dz) / 343;
    }
    s = stateAt(tr);
    var ex = s[1] - cam.x, ey = s[2] + 5 - cam.y, ez = s[3] - cam.z, d = Math.sqrt(ex * ex + ey * ey + ez * ez);
    /* 近づくと高く、遠ざかると低く（ドップラー） */
    if (prevD >= 0 && dt > 0) {
      var vr = (d - prevD) / dt;
      dop = U.approach(dop, U.clamp(343 / (343 + vr), 0.75, 1.3), 6, dt);
    }
    prevD = d;
    var n1 = s[4], pw = U.clamp((n1 - 0.22) / 0.78, 0, 1.06);
    var att = U.clamp(160 / Math.max(d, 60), 0, 2.6);
    eng.out.gain.setTargetAtTime(att, now, 0.08);
    eng.air.frequency.setTargetAtTime(500 + 16000 * Math.exp(-d / 900), now, 0.1);
    eng.wh.frequency.setTargetAtTime((2300 + 1700 * pw) * dop, now, 0.1);
    eng.wh2.frequency.setTargetAtTime((3500 + 2400 * pw) * dop, now, 0.1);
    eng.whG.gain.setTargetAtTime(0.010 + 0.016 * pw, now, 0.15);
    eng.fan.frequency.setTargetAtTime((110 + 260 * pw) * dop, now, 0.1);
    eng.fanF.frequency.setTargetAtTime(400 + 1500 * pw, now, 0.2);
    eng.fanG.gain.setTargetAtTime(0.006 + 0.02 * pw * pw, now, 0.15);
    eng.jet.playbackRate.setTargetAtTime(0.85 + 0.3 * pw * dop, now, 0.2);
    eng.jetF.frequency.setTargetAtTime(350 + 1300 * pw, now, 0.2);
    eng.jetG.gain.setTargetAtTime(0.02 + 0.2 * pw * pw * pw, now, 0.2);
    /* 地ひびきは遠くまで届く（高い音ほど早く消える） */
    var ratt = U.clamp(300 / Math.max(d, 80), 0, 2);
    eng.rumG.gain.setTargetAtTime(0.18 * pw * pw * pw * ratt, now, 0.25);
    /* 左右：カメラの向きとのちがい */
    if (eng.pan) {
      var az = Math.atan2(ex, ez), rel = U.adiff(az, cam.yaw);
      eng.pan.pan.setTargetAtTime(U.clamp(Math.sin(rel) * 0.85, -0.85, 0.85), now, 0.1);
    }
    var wv = 0.035 + 0.02 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1);
    amb.w.gain.setTargetAtTime(wv, now, 0.5);
    amb.wf.frequency.setTargetAtTime(340 + 140 * Math.sin(t * 0.21), now, 0.8);
  };

  /* さわった音：やさしい「ぽーん」 */
  A.tap = function () {
    if (!A.ctx || !master) return;
    var c = A.ctx, t = c.currentTime + 0.01;
    var notes = [880, 1318.5], base = Math.random() < 0.5 ? 1 : 0.84;
    for (var i = 0; i < 2; i++) {
      var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = notes[i] * base;
      var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
      gn.gain.linearRampToValueAtTime(0.05 / (i + 1), t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
      o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.95);
    }
  };
  /* 動きだす合図：エンジンが少し強くなる（音は record から自然に） */
  A.go = function () { };
  A.lift = function () { };
})(window);
