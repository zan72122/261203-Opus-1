/* ジェットコースター — 音（WebAudio で合成。音声ファイルは使わない）
   公園のざわめきと風・小鳥／発車のベル／巻き上げのカタカタ（逆走止めの爪）とチェーンのうなり／
   走る音（速さで高く大きく）／ブレーキの「シュー」／さわったときの「ぽろん」。遠いほど小さく。 */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, cam = JC.cam, TR = JC.track;
  var A = JC.audio = { ctx: null };
  var master, noiseBuf, amb, ambF, crowd, crowdF, paused = false, nextBird = 4;
  var voices = [];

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
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
    master = c.createGain(); master.gain.value = 1.7; master.connect(comp); comp.connect(c.destination);
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    /* 風 */
    var ws = c.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
    ambF = c.createBiquadFilter(); ambF.type = 'lowpass'; ambF.frequency.value = 380; ambF.Q.value = 0.3;
    amb = c.createGain(); amb.gain.value = 0.025;
    ws.connect(ambF); ambF.connect(amb); amb.connect(master); ws.start();
    /* 遠くの人のざわめき */
    var cs = c.createBufferSource(); cs.buffer = noiseBuf; cs.loop = true; cs.playbackRate.value = 0.8;
    crowdF = c.createBiquadFilter(); crowdF.type = 'bandpass'; crowdF.frequency.value = 700; crowdF.Q.value = 1.2;
    crowd = c.createGain(); crowd.gain.value = 0.012;
    cs.connect(crowdF); crowdF.connect(crowd); crowd.connect(master); cs.start(0, 0.7);
    /* 列車ごとの走る音とチェーンのうなり */
    for (var k = 0; k < 2; k++) {
      var src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true; src.playbackRate.value = 0.7 + k * 0.1;
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 0.9;
      var lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 900;
      var gn = c.createGain(); gn.gain.value = 0;
      src.connect(lp); lp.connect(lp2); lp2.connect(gn);
      var out = pan(gn);
      out.connect(master); src.start(0, k * 0.6);
      /* 鉄のうなり（車輪の低い音） */
      var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 40;
      var of = c.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 180;
      var og = c.createGain(); og.gain.value = 0;
      o.connect(of); of.connect(og); og.connect(gn.__pan || master); o.start();
      /* チェーンのうなり */
      var cs2 = c.createBufferSource(); cs2.buffer = noiseBuf; cs2.loop = true; cs2.playbackRate.value = 0.5;
      var cb = c.createBiquadFilter(); cb.type = 'bandpass'; cb.frequency.value = 160; cb.Q.value = 3;
      var cg = c.createGain(); cg.gain.value = 0;
      cs2.connect(cb); cb.connect(cg); cg.connect(gn.__pan || master); cs2.start(0, 0.3 + k);
      voices.push({ lp: lp, lp2: lp2, gn: gn, o: o, og: og, cg: cg, panner: gn.__pan, clickPh: 0, lastState: '' });
    }
  }

  function pan(node) {
    var c = A.ctx;
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = 0; node.connect(s); node.__pan = s; return s; }
    return node;
  }

  /* 列車ごとに、距離と速さで音を変える */
  var F = { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] }, sp = { x: 0, y: 0, d: 0 };
  A.update = function (dt, G) {
    if (!A.ctx || A.ctx.state !== 'running' || !voices.length) return;
    var now = A.ctx.currentTime, t = G.t;
    amb.gain.setTargetAtTime(0.022 + 0.012 * Math.sin(t * 0.31) * Math.sin(t * 0.11 + 1), now, 0.5);
    ambF.frequency.setTargetAtTime(330 + 120 * Math.sin(t * 0.17), now, 0.8);
    crowd.gain.setTargetAtTime(0.01 + 0.004 * Math.sin(t * 0.23 + 2), now, 0.8);
    nextBird -= dt;
    if (nextBird <= 0) { bird(Math.random() * 1.4 - 0.7); nextBird = 5 + Math.random() * 9; }
    for (var k = 0; k < G.trains.length; k++) {
      var tr = G.trains[k], vc = voices[k];
      var o = TR.at(tr.carS(2), F);
      var dx = o.p[0] - cam.x, dy = o.p[1] - cam.y, dz = o.p[2] - cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var vol = 1 / (1 + d / 28);
      cam.proj(o.p[0], o.p[1], o.p[2], sp);
      var pn = sp.d > 0 ? U.clamp((sp.x / cam.W - 0.5) * 1.6, -0.9, 0.9) : 0;
      if (vc.panner) vc.panner.pan.setTargetAtTime(pn, now, 0.1);
      var v = tr.v, sv = Math.pow(U.sat(v / 27), 1.5);
      vc.gn.gain.setTargetAtTime(vol * (0.03 * U.sat(v / 2) + 0.75 * sv), now, 0.08);
      vc.lp.frequency.setTargetAtTime(160 + v * 38, now, 0.1);
      vc.lp2.frequency.setTargetAtTime(500 + v * 60, now, 0.1);
      vc.o.frequency.setTargetAtTime(28 + v * 2.2, now, 0.1);
      vc.og.gain.setTargetAtTime(vol * 0.2 * U.sat(v / 18), now, 0.1);
      /* 巻き上げ：カタカタ */
      var onChain = tr.chainOn && tr.state === 'run' && v < 4;
      vc.cg.gain.setTargetAtTime(onChain ? vol * 0.12 : 0, now, 0.2);
      if (onChain) {
        vc.clickPh += v * dt / 0.5;
        while (vc.clickPh >= 1) { vc.clickPh -= 1; clack(vol, pn); }
      } else vc.clickPh = 0.5;
      if (tr.state !== vc.lastState) {
        if (tr.state === 'brake') hiss(vol, pn, 1.6);
        if (tr.state === 'go') hiss(vol * 0.6, pn, 0.6);
        vc.lastState = tr.state;
      }
    }
  };

  function out(pn) {
    var c = A.ctx;
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = pn || 0; s.connect(master); return s; }
    return master;
  }

  /* カタッ（逆走止めの爪がはねる音） */
  function clack(vol, pn) {
    var c = A.ctx, t = c.currentTime + 0.005, dst = out(pn);
    var s = c.createBufferSource(); s.buffer = noiseBuf;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700 + Math.random() * 500; bp.Q.value = 2.5;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.5 * vol, t + 0.002); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(bp); bp.connect(gn); gn.connect(dst); s.start(t, Math.random() * 1.5); s.stop(t + 0.07);
    var o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.05);
    var og = c.createGain(); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.3 * vol, t + 0.003); og.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.connect(og); og.connect(dst); o.start(t); o.stop(t + 0.09);
  }

  /* シュー（ブレーキ・空気） */
  function hiss(vol, pn, dur) {
    var c = A.ctx, t = c.currentTime + 0.01, dst = out(pn);
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.16 * vol, t + 0.05); gn.gain.setTargetAtTime(0, t + dur * 0.5, dur * 0.25);
    s.connect(hp); hp.connect(gn); gn.connect(dst); s.start(t, Math.random()); s.stop(t + dur + 0.6);
  }

  /* 発車のベル（ピンポーン、ピンポーン） */
  A.bell = function () {
    if (!A.ctx) return;
    var c = A.ctx, t0 = c.currentTime + 0.05;
    var notes = [[988, 0], [784, 0.38], [988, 0.9], [784, 1.28]];
    notes.forEach(function (n) {
      var t = t0 + n[1];
      [1, 2.01, 3.0].forEach(function (h, i) {
        var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = n[0] * h;
        var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
        gn.gain.linearRampToValueAtTime([0.09, 0.025, 0.012][i], t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0008, t + 1.1);
        o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 1.2);
      });
    });
  };

  /* ぽろん（さわったとき） */
  A.chime = function () {
    if (!A.ctx) return;
    var c = A.ctx, t = c.currentTime + 0.01, base = [523, 659, 784, 1047][Math.floor(Math.random() * 4)];
    [0, 0.07].forEach(function (dt, i) {
      var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = base * (i ? 1.5 : 1);
      var gn = c.createGain(); gn.gain.setValueAtTime(0, t + dt);
      gn.gain.linearRampToValueAtTime(0.06, t + dt + 0.01); gn.gain.exponentialRampToValueAtTime(0.0008, t + dt + 0.6);
      o.connect(gn); gn.connect(master); o.start(t + dt); o.stop(t + dt + 0.7);
    });
  };

  /* 小鳥のさえずり */
  function bird(pn) {
    var c = A.ctx, t = c.currentTime + 0.05, dst = out(pn), n = 3 + Math.floor(Math.random() * 4), f0 = 3200 + Math.random() * 1500;
    var o = c.createOscillator(); o.type = 'sine';
    var gn = c.createGain(); gn.gain.value = 0;
    o.connect(gn); gn.connect(dst);
    for (var i = 0; i < n; i++) {
      var tt = t + i * 0.13;
      o.frequency.setValueAtTime(f0 * 1.15, tt); o.frequency.exponentialRampToValueAtTime(f0 * 0.8, tt + 0.08);
      gn.gain.setValueAtTime(0, tt); gn.gain.linearRampToValueAtTime(0.012, tt + 0.015); gn.gain.linearRampToValueAtTime(0, tt + 0.09);
    }
    o.start(t); o.stop(t + n * 0.13 + 0.1);
  }
})(window);
