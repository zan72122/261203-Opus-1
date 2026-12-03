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

  /* ---------- いろいろな やさしい効果音（こわい音は使わない） ---------- */
  function tone(f0, f1, t0, dur, vol, type, f2) {
    var c = A.ctx, o = c.createOscillator(), gn = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t0);
    if (f2) { o.frequency.linearRampToValueAtTime(f1, t0 + dur * 0.45); o.frequency.linearRampToValueAtTime(f2, t0 + dur); }
    else if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    gn.gain.setValueAtTime(0, t0);
    gn.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.02, dur * 0.2));
    gn.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
    o.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function hiss(t0, dur, vol, f0, f1, q, type) {
    var c = A.ctx, src = c.createBufferSource(); src.buffer = noiseBuf;
    var f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.Q.value = q || 0.8;
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t0);
    gn.gain.linearRampToValueAtTime(vol, t0 + dur * 0.25); gn.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
    src.connect(f); f.connect(gn); gn.connect(master); src.start(t0, Math.random() * 2); src.stop(t0 + dur + 0.05);
  }
  var NOTE = function (n) { return 523.25 * Math.pow(2, n / 12); };
  A.sfx = function (name, k) {
    if (!A.ctx || !master || A.ctx.state !== 'running') return;
    var t = A.ctx.currentTime + 0.01, i;
    switch (name) {
      case 'load': tone(420, 640, t, 0.16, 0.07); tone(980, 980, t + 0.06, 0.12, 0.025); break;          /* ぽこっ */
      case 'in': tone(300, 220, t, 0.14, 0.05, 'triangle'); break;                                      /* ごとん */
      case 'spill': for (i = 0; i < 4; i++) tone(NOTE(7 - i * 3), NOTE(6 - i * 3), t + i * 0.09, 0.14, 0.05, 'triangle'); break; /* ころころ */
      case 'pick': tone(NOTE(0), NOTE(0), t, 0.1, 0.05); tone(NOTE(7), NOTE(7), t + 0.08, 0.14, 0.05); break;
      case 'door': tone(180, 150, t, 0.18, 0.06, 'triangle'); hiss(t, 0.2, 0.03, 900, 500); break;
      case 'wind': hiss(t, 1.1 + 0.4 * (k || 0), 0.11, 300, 1400, 0.6); break;                        /* ひゅーっ */
      case 'tail': hiss(t, 1.1, 0.1, 1400, 300, 0.6); tone(NOTE(7), NOTE(0), t + 0.1, 0.5, 0.03); break; /* 逆向き */
      case 'calm': tone(NOTE(4), NOTE(-5), t, 0.5, 0.04); break;                                         /* しゅん */
      case 'bounce': tone(200, 420, t, 0.42, 0.08, 'sine', 180); break;                                  /* ぼよん */
      case 'great': for (i = 0; i < 4; i++) tone(NOTE([0, 4, 7, 12][i]), NOTE([0, 4, 7, 12][i]), t + i * 0.09, 0.5, 0.05); break;
      case 'ok': tone(NOTE(4), NOTE(4), t, 0.3, 0.045); tone(NOTE(9), NOTE(9), t + 0.12, 0.4, 0.045); break;
      case 'cue': tone(NOTE(12), NOTE(12), t, 0.22, 0.035); tone(NOTE(19), NOTE(19), t + 0.11, 0.25, 0.03); break;
      case 'abort': tone(880, 440, t, 0.6, 0.04); hiss(t, 0.9, 0.06, 2000, 600, 0.7); break;              /* きゅー（やさしく） */
      case 'back': tone(NOTE(0), NOTE(0), t, 0.16, 0.03, 'triangle'); tone(NOTE(0), NOTE(0), t + 0.32, 0.16, 0.03, 'triangle'); break; /* ぴっ ぴっ */
      case 'pull': tone(NOTE(-5), NOTE(0), t, 0.18, 0.05, 'triangle'); tone(NOTE(2), NOTE(7), t + 0.16, 0.22, 0.05, 'triangle'); break; /* うんとこしょ */
      case 'spin': tone(110, 95, t, 0.35, 0.05, 'sawtooth'); hiss(t, 0.35, 0.04, 400, 300, 1); break;     /* ぶるるん（からまわり） */
      case 'puff': hiss(t, 0.9, 0.07, 1800, 400, 0.5); break;                                             /* ぷしゅー */
      case 'scrape': hiss(t, 0.35, 0.06, 3000, 1500, 1.2); break;                                         /* しゅっ */
      case 'strain': tone(150, 175, t, 0.9, 0.04, 'triangle'); tone(150, 140, t + 0.9, 0.7, 0.035, 'triangle'); break; /* うーん */
      case 'cloud': hiss(t, 1.4, 0.06, 500, 2400, 0.4); break;                                          /* ふわっ */
      case 'pop': for (i = 0; i < 3; i++) tone(NOTE(i * 4), NOTE(i * 4 + 5), t + i * 0.14, 0.12, 0.06); break; /* ぽこぽこぽこ */
      case 'pink': for (i = 0; i < 5; i++) tone(NOTE(12 + [0, 2, 4, 7, 9][i]), NOTE(12 + [0, 2, 4, 7, 9][i]), t + i * 0.07, 0.35, 0.025); break;
      case 'rain': hiss(t, 1.6, 0.05, 4000, 2500, 0.3, 'highpass'); break;
      case 'rainbow': for (i = 0; i < 7; i++) tone(NOTE([0, 2, 4, 5, 7, 9, 12][i]), NOTE([0, 2, 4, 5, 7, 9, 12][i]), t + i * 0.12, 0.7, 0.04); break;
      case 'fuu': hiss(t, 0.5, 0.06, 900, 700, 0.5); break;                                             /* ふーっ */
      case 'star': tone(NOTE(19), NOTE(19), t, 0.3, 0.03); tone(NOTE(24), NOTE(24), t + 0.1, 0.4, 0.03); break;
      default: break;
    }
  };
  /* 雨の音（まわりに雨が来ているとき） */
  var rainG = null;
  A.rain = function (k) {
    if (!A.ctx || !master || A.ctx.state !== 'running') return;
    if (!rainG) {
      var c = A.ctx, src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      var f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2200;
      rainG = c.createGain(); rainG.gain.value = 0;
      src.connect(f); f.connect(rainG); rainG.connect(master); src.start();
    }
    rainG.gain.setTargetAtTime(0.06 * k, A.ctx.currentTime, 0.4);
  };
})(window);
