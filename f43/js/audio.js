/* 新幹線 — 音（WebAudio で合成。音声ファイルは使わない）
   まわりの音（風・遠くの町・鳥／夕方は虫）、接近のチャイム、レールの音、通過の轟音（ドップラー）、警笛、風圧。 */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, cam = SK.cam, S = SK.sky;
  var A = SK.audio = { ctx: null };
  var C, master, comp, noiseBuf, paused = false;
  var amb, ambF, city, hiss, hissF, hissP, roar, roarF, roarP, thump, thumpF, whine, whineG, whineF, whineP, bird = 2, bug, bugAM;

  A.unlock = function () {
    try {
      if (!A.ctx) {
        var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
        A.ctx = C = new AC(); setup();
      }
      if (A.ctx.state === 'suspended' && !paused) A.ctx.resume();
    } catch (e) { /* 音が出せなくても遊べる */ }
  };
  A.pause = function (p) {
    paused = p; if (!A.ctx) return;
    try { if (p) A.ctx.suspend(); else A.ctx.resume(); } catch (e) { }
  };

  function noiseSrc(rate) {
    var s = C.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate || 1; s.start(); return s;
  }
  function panner(p) {
    if (C.createStereoPanner) { var s = C.createStereoPanner(); s.pan.value = p || 0; return s; }
    var gN = C.createGain(); gN.pan = { setTargetAtTime: function () { }, value: 0 }; return gN;
  }
  function setup() {
    comp = C.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.25;
    master = C.createGain(); master.gain.value = 0.85;
    master.connect(comp); comp.connect(C.destination);
    var n = C.sampleRate * 2, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0);
    /* ピンクっぽいノイズ */
    var b0 = 0, b1 = 0, b2 = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
    noiseBuf = b;
    /* 風（やわらかい低い音） */
    ambF = C.createBiquadFilter(); ambF.type = 'lowpass'; ambF.frequency.value = 500;
    amb = C.createGain(); amb.gain.value = 0;
    noiseSrc(0.6).connect(ambF); ambF.connect(amb); amb.connect(master);
    /* 遠くの町のざわめき */
    var cf = C.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 260; cf.Q.value = 0.6;
    city = C.createGain(); city.gain.value = 0;
    noiseSrc(0.8).connect(cf); cf.connect(city); city.connect(master);
    /* レールの鳴る音（高いシャー） */
    hissF = C.createBiquadFilter(); hissF.type = 'bandpass'; hissF.frequency.value = 3200; hissF.Q.value = 0.9;
    hiss = C.createGain(); hiss.gain.value = 0; hissP = panner(0);
    noiseSrc(1).connect(hissF); hissF.connect(hiss); hiss.connect(hissP); hissP.connect(master);
    /* 通過のごう音 */
    roarF = C.createBiquadFilter(); roarF.type = 'lowpass'; roarF.frequency.value = 900; roarF.Q.value = 0.3;
    roar = C.createGain(); roar.gain.value = 0; roarP = panner(0);
    noiseSrc(0.9).connect(roarF); roarF.connect(roar); roar.connect(roarP); roarP.connect(master);
    /* 台車が通るときのドドン */
    thumpF = C.createBiquadFilter(); thumpF.type = 'lowpass'; thumpF.frequency.value = 180;
    thump = C.createGain(); thump.gain.value = 0;
    noiseSrc(0.7).connect(thumpF); thumpF.connect(thump); thump.connect(roarP);
    /* モーターのうなり（ドップラーで音の高さが下がる） */
    whine = C.createOscillator(); whine.type = 'sawtooth'; whine.frequency.value = 620;
    var w2 = C.createOscillator(); w2.type = 'sawtooth'; w2.frequency.value = 931;
    whineF = C.createBiquadFilter(); whineF.type = 'bandpass'; whineF.frequency.value = 800; whineF.Q.value = 2;
    whineG = C.createGain(); whineG.gain.value = 0; whineP = panner(0);
    var w2g = C.createGain(); w2g.gain.value = 0.5;
    whine.connect(whineF); w2.connect(w2g); w2g.connect(whineF); whineF.connect(whineG); whineG.connect(whineP); whineP.connect(master);
    whine.start(); w2.start();
    A._w2 = w2;
    /* 夕方の虫（リーン…） */
    bug = C.createGain(); bug.gain.value = 0;
    var bo = C.createOscillator(); bo.type = 'sine'; bo.frequency.value = 4100;
    bugAM = C.createGain(); bugAM.gain.value = 0;
    var lfo = C.createOscillator(); lfo.frequency.value = 38; var lg = C.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg); lg.connect(bugAM.gain);
    bo.connect(bugAM); bugAM.connect(bug); bug.connect(master); bo.start(); lfo.start();
  }

  /* ---------- 一回だけの音 ---------- */
  function bell(f, t, a, dur) {
    var o = C.createOscillator(), o2 = C.createOscillator(), gg = C.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.76;
    var g2 = C.createGain(); g2.gain.value = 0.18;
    o.connect(gg); o2.connect(g2); g2.connect(gg); gg.connect(master);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(a, t + 0.012);
    gg.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function chime() {
    /* オリジナルの短いチャイム（ホームの接近の合図） */
    var t = C.currentTime + 0.05, N = [1046.5, 880, 698.5, 880, 1046.5, 1318.5];
    var T = [0, 0.28, 0.56, 0.84, 1.12, 1.4];
    for (var i = 0; i < N.length; i++) bell(N[i], t + T[i], i === N.length - 1 ? 0.11 : 0.09, i === N.length - 1 ? 2.2 : 1.1);
  }
  var hornF = 1;
  function horn(dur) {
    /* 警笛「ファーン」（2つの音の和音） */
    var t = C.currentTime + 0.02;
    var gg = C.createGain(), f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.11 * A.hornLevel, t + 0.06);
    gg.gain.setValueAtTime(0.11 * A.hornLevel, t + dur - 0.15); gg.gain.linearRampToValueAtTime(0, t + dur);
    var fs = [349.2, 440, 523.3];
    for (var i = 0; i < fs.length; i++) {
      var o = C.createOscillator(); o.type = i === 1 ? 'sawtooth' : 'square';
      o.frequency.value = fs[i] * hornF;
      var og = C.createGain(); og.gain.value = i === 1 ? 0.5 : 0.25;
      o.connect(og); og.connect(f); o.start(t); o.stop(t + dur + 0.05);
      A._horn = A._horn || []; A._horn.push(o);
      if (A._horn.length > 9) A._horn.shift();
    }
    f.connect(gg); gg.connect(whineP);
  }
  A.hornLevel = 0.5;
  function boom(a) {
    var t = C.currentTime + 0.01;
    var s = C.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.5;
    var f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(90, t + 0.6);
    var gg = C.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(a, t + 0.03); gg.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    s.connect(f); f.connect(gg); gg.connect(master); s.start(t); s.stop(t + 1.2);
  }
  function gust(a, dur) {
    var t = C.currentTime + 0.01;
    var s = C.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 1;
    var f = C.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(300, t + dur);
    var gg = C.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(a, t + 0.25); gg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(gg); gg.connect(master); s.start(t); s.stop(t + dur + 0.1);
  }
  function chirp(t, f0, pan) {
    var o = C.createOscillator(), gg = C.createGain(), p = panner(pan);
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.45, t + 0.05); o.frequency.exponentialRampToValueAtTime(f0 * 0.9, t + 0.11);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.018, t + 0.01); gg.gain.exponentialRampToValueAtTime(0.0005, t + 0.13);
    o.connect(gg); gg.connect(p); p.connect(master); o.start(t); o.stop(t + 0.15);
  }

  A.event = function (name, data) {
    if (!C || C.state !== 'running') return;
    try {
      if (name === 'chime') chime();
      else if (name === 'horn') horn(1.1);
      else if (name === 'nose') { boom(0.32); gust(0.16, 1.6); }
      else if (name === 'tail') { gust(0.26, 2.6); }
    } catch (e) { }
  };

  /* ---------- 毎フレーム：列車との距離で音を変える ---------- */
  var prevD = 0;
  A.update = function (dt, G) {
    if (!C || C.state !== 'running') return;
    var now = C.currentTime, p = S.pal, tr = G.train;
    try {
      amb.gain.setTargetAtTime(0.05 + 0.02 * Math.sin(G.t * 0.3), now, 0.6);
      city.gain.setTargetAtTime(0.03 * (1 - 0.4 * p.night), now, 1);
      /* 鳥（昼）と虫（夕方から） */
      bird -= dt;
      if (bird < 0 && p.tod < 0.8) {
        bird = 2 + Math.random() * 5;
        var f0 = 2600 + Math.random() * 1800, pn = Math.random() * 1.6 - 0.8, n = 2 + (Math.random() * 3 | 0);
        for (var i = 0; i < n; i++) chirp(now + 0.05 + i * 0.16, f0 * (1 + (Math.random() - 0.5) * 0.1), pn);
      }
      var bv = 0.012 * U.sstep(0.9, 1.4, p.tod) * (0.6 + 0.4 * Math.sin(G.t * 0.7));
      bug.gain.setTargetAtTime(bv, now, 0.8);

      if (!tr) {
        hiss.gain.setTargetAtTime(0, now, 0.4); roar.gain.setTargetAtTime(0, now, 0.4); thump.gain.setTargetAtTime(0, now, 0.3); whineG.gain.setTargetAtTime(0, now, 0.4);
        return;
      }
      /* 列車でいちばん近い点 */
      var zN = tr.z, zT = tr.z + (tr.len || SK.train.LEN);
      var zc = U.clamp(cam.z, zN, zT), dx = tr.x - cam.x, dz = zc - cam.z;
      var dn = Math.sqrt(dx * dx + dz * dz + 1.2);
      var vk = U.sat(tr.v / 79);
      /* 向き（左右） */
      var az = Math.atan2(dx, dz) - cam.yaw, pan = U.clamp(Math.sin(az) * 0.8, -0.9, 0.9);
      if (hissP.pan) hissP.pan.setTargetAtTime(pan, now, 0.05);
      if (roarP.pan) roarP.pan.setTargetAtTime(pan, now, 0.05);
      if (whineP.pan) whineP.pan.setTargetAtTime(pan, now, 0.05);
      var near = 1 / (1 + Math.pow(dn / 14, 2));
      var farv = Math.exp(-dn / 700);
      hiss.gain.setTargetAtTime(vk * (0.05 * farv + 0.12 * near), now, 0.08);
      hissF.frequency.setTargetAtTime(2600 + 1600 * near, now, 0.1);
      roar.gain.setTargetAtTime(vk * (0.02 * farv + 0.55 * near), now, 0.05);
      roarF.frequency.setTargetAtTime(500 + 1600 * near, now, 0.08);
      /* 台車（車両の両端）が前を通るときのドドン */
      var th = 0;
      if (dn < 30 && vk > 0.3) {
        var rel = cam.z - zN;
        for (var k = 0; k < (tr.ncar || SK.train.NCAR); k++) {
          var sp = SK.train.carSpan(k, tr.ncar);
          var b1 = Math.abs(rel - (sp[0] + 3.6)), b2 = Math.abs(rel - (sp[1] - 3.6));
          th += Math.exp(-b1 * b1 / 1.8) + Math.exp(-b2 * b2 / 1.8);
        }
      }
      thump.gain.setTargetAtTime(0.5 * Math.min(1.2, th) * near * vk, now, 0.012);
      /* ドップラー：近づくと高く、離れると低く */
      var dN = Math.sqrt(dx * dx + (zN - cam.z) * (zN - cam.z)), vr = (dN - prevD) / Math.max(1e-3, dt);
      prevD = dN;
      var src = U.clamp(-vr, -90, 90), fac = 343 / (343 - src * 0.95);
      var dW = Math.sqrt(dx * dx + Math.pow(zN + 30 - cam.z, 2));
      whine.frequency.setTargetAtTime(560 * fac, now, 0.05);
      A._w2.frequency.setTargetAtTime(842 * fac, now, 0.05);
      hornF = fac;
      whineG.gain.setTargetAtTime(vk * 0.035 / (1 + Math.pow(dW / 40, 2)) + vk * 0.006 * farv, now, 0.06);
      A.hornLevel = U.clamp(1.4 / (1 + dN / 250), 0.15, 1);
    } catch (e) { }
  };
})(window);
