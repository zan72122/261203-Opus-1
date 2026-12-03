/* はしご車の放水 — 音（WebAudio で合成。音声ファイルは使わない）
   ディーゼルのアイドリング（作業中は回転が上がる）、アウトリガーの注意のブザー、油圧のうなり、
   ジャッキが地面につく「ゴン」、はしごが止まる「カチャン」、ホースに水が入る音、
   放水の「ゴーッ」、地面に降る水の「ザーッ」、昼のスズメ、夕方のヒグラシ。音量はひかえめ。 */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U;
  var A = HS.audio = { ctx: null };
  var master, noiseBuf, paused = false;
  var eng, engF, engG, engN, hyd, hydG, hydF, jet, jetG, jetF, rain, rainG, rainF, amb, ambG, buzzG, buzzO;
  var nextBird = 2, nextHigu = 4, buzzT = 0;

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

  function noiseSrc(rate) {
    var s = A.ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate || 1; s.start(); return s;
  }
  function setup() {
    var c = A.ctx;
    master = c.createGain(); master.gain.value = 0.85;
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3;
    master.connect(comp); comp.connect(c.destination);
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    /* 街の空気（遠くの車のざわめき） */
    amb = noiseSrc(1); var af = c.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 500; af.Q.value = 0.3;
    ambG = c.createGain(); ambG.gain.value = 0.02; amb.connect(af); af.connect(ambG); ambG.connect(master);
    /* エンジン：のこぎり波 + 低い雑音を、爆発の回数でふるわせる */
    eng = c.createOscillator(); eng.type = 'sawtooth'; eng.frequency.value = 42;
    engF = c.createBiquadFilter(); engF.type = 'lowpass'; engF.frequency.value = 160; engF.Q.value = 1.2;
    engG = c.createGain(); engG.gain.value = 0;
    var am = c.createGain(); am.gain.value = 0.6;
    var lfo = c.createOscillator(); lfo.frequency.value = 7; var lg = c.createGain(); lg.gain.value = 0.25; lfo.connect(lg); lg.connect(am.gain); lfo.start();
    eng.connect(engF); engF.connect(am); am.connect(engG); engG.connect(master); eng.start();
    engN = noiseSrc(0.5); var nf = c.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 220;
    var ng = c.createGain(); ng.gain.value = 0.5; engN.connect(nf); nf.connect(ng); ng.connect(am);
    /* 油圧のうなり */
    hyd = c.createOscillator(); hyd.type = 'triangle'; hyd.frequency.value = 340;
    var h2 = c.createOscillator(); h2.type = 'sine'; h2.frequency.value = 683;
    hydF = c.createBiquadFilter(); hydF.type = 'bandpass'; hydF.frequency.value = 500; hydF.Q.value = 1.5;
    hydG = c.createGain(); hydG.gain.value = 0;
    hyd.connect(hydF); h2.connect(hydF); hydF.connect(hydG); hydG.connect(master); hyd.start(); h2.start();
    /* 放水の音 */
    jet = noiseSrc(1); jetF = c.createBiquadFilter(); jetF.type = 'bandpass'; jetF.frequency.value = 900; jetF.Q.value = 0.5;
    var jl = c.createBiquadFilter(); jl.type = 'lowpass'; jl.frequency.value = 3500;
    jetG = c.createGain(); jetG.gain.value = 0;
    jet.connect(jetF); jetF.connect(jl); jl.connect(jetG); jetG.connect(master);
    /* 地面に降る水（雨のような音） */
    rain = noiseSrc(1.13); rainF = c.createBiquadFilter(); rainF.type = 'highpass'; rainF.frequency.value = 1400;
    var rp = c.createBiquadFilter(); rp.type = 'peaking'; rp.frequency.value = 4200; rp.gain.value = 4;
    rainG = c.createGain(); rainG.gain.value = 0;
    rain.connect(rainF); rainF.connect(rp); rp.connect(rainG); rainG.connect(master);
    /* 注意のブザー */
    buzzO = c.createOscillator(); buzzO.type = 'square'; buzzO.frequency.value = 2050;
    var bf = c.createBiquadFilter(); bf.type = 'lowpass'; bf.frequency.value = 3000;
    buzzG = c.createGain(); buzzG.gain.value = 0;
    buzzO.connect(bf); bf.connect(buzzG); buzzG.connect(master); buzzO.start();
  }

  function pan(node, p) {
    var c = A.ctx;
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = p; node.connect(s); return s; }
    return node;
  }
  function ok() { return A.ctx && A.ctx.state === 'running'; }

  /* 毎フレーム：s = { engine 0..1, rpm 0..1, hyd 0..1, hydPitch, buzz, jet, rain, day, eve } */
  A.update = function (dt, s) {
    if (!ok()) return;
    var c = A.ctx, now = c.currentTime;
    ambG.gain.setTargetAtTime(0.018 + 0.01 * s.day, now, 0.8);
    engG.gain.setTargetAtTime(0.05 * s.engine + 0.03 * s.rpm, now, 0.4);
    eng.frequency.setTargetAtTime(42 + 24 * s.rpm, now, 0.6);
    engF.frequency.setTargetAtTime(150 + 90 * s.rpm, now, 0.6);
    hydG.gain.setTargetAtTime(0.022 * s.hyd, now, 0.12);
    hyd.frequency.setTargetAtTime(300 + 110 * s.hydPitch, now, 0.2);
    jetG.gain.setTargetAtTime(0.16 * s.jet, now, 0.25);
    jetF.frequency.setTargetAtTime(700 + 500 * s.jet, now, 0.3);
    rainG.gain.setTargetAtTime(0.10 * s.rain, now, 0.3);
    /* ブザー：ピーッ、ピーッ */
    if (s.buzz > 0) {
      buzzT += dt;
      var on = (buzzT % 1.0) < 0.42 ? 1 : 0;
      buzzG.gain.setTargetAtTime(0.012 * on * s.buzz, now, 0.01);
    } else { buzzT = 0; buzzG.gain.setTargetAtTime(0, now, 0.03); }
    /* 昼のスズメ、夕方のヒグラシ */
    nextBird -= dt;
    if (nextBird <= 0) { nextBird = 2.5 + Math.random() * 5; if (s.day > 0.4) sparrow(Math.random() * 1.4 - 0.7, s.day); }
    if (s.eve > 0.5 && s.eve < 1.6) {
      nextHigu -= dt;
      if (nextHigu <= 0) { higurashi(Math.random() * 1.2 - 0.6, 0.6 + 0.4 * Math.random()); nextHigu = 6 + Math.random() * 7; }
    }
  };

  /* チュン、チュチュン */
  function sparrow(p, vol) {
    var c = A.ctx, t = c.currentTime + 0.02, n = 1 + Math.floor(Math.random() * 3);
    var o = c.createOscillator(); o.type = 'sine';
    var gn = c.createGain(); gn.gain.value = 0;
    o.connect(gn); pan(gn, p).connect(master);
    for (var i = 0; i < n; i++) {
      var tt = t + i * 0.16, f = 3900 + Math.random() * 900;
      o.frequency.setValueAtTime(f, tt); o.frequency.exponentialRampToValueAtTime(f * 0.62, tt + 0.07);
      gn.gain.setValueAtTime(0, tt); gn.gain.linearRampToValueAtTime(0.018 * vol, tt + 0.01); gn.gain.exponentialRampToValueAtTime(0.0005, tt + 0.08);
    }
    o.start(t); o.stop(t + n * 0.16 + 0.1);
  }
  /* カナカナカナ… */
  function higurashi(p, vol) {
    var c = A.ctx, t0 = c.currentTime + 0.05;
    var o = c.createOscillator(); o.type = 'sine';
    var gn = c.createGain(); gn.gain.value = 0;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
    o.connect(gn); gn.connect(hp); pan(hp, p).connect(master);
    var N = 14 + Math.floor(Math.random() * 8), t = t0, f0 = 4650 + Math.random() * 300;
    for (var i = 0; i < N; i++) {
      var u = i / (N - 1), env = Math.sin(Math.PI * Math.min(1, u * 1.6 + 0.05)) * (1 - 0.6 * u);
      var pk = 0.010 * vol * Math.max(0.15, env), f = f0 - u * 450;
      o.frequency.setValueAtTime(f + 220, t);
      o.frequency.linearRampToValueAtTime(f - 280, t + 0.075);
      gn.gain.setValueAtTime(0, t);
      gn.gain.linearRampToValueAtTime(pk, t + 0.012);
      gn.gain.linearRampToValueAtTime(pk * 0.45, t + 0.05);
      gn.gain.linearRampToValueAtTime(0, t + 0.085);
      t += 0.098 + u * 0.03;
    }
    o.start(t0); o.stop(t + 0.1);
  }
  /* ゴン（ジャッキが地面につく・はしごが止まる） */
  A.clunk = function (heavy) {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.01;
    var o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(heavy ? 95 : 180, t); o.frequency.exponentialRampToValueAtTime(heavy ? 48 : 90, t + 0.25);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(heavy ? 0.16 : 0.09, t + 0.008); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.45);
    /* 金属の「カチャ」 */
    var s = c.createBufferSource(); s.buffer = noiseBuf;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = heavy ? 1800 : 3200; bp.Q.value = 3;
    var g2 = c.createGain(); g2.gain.setValueAtTime(heavy ? 0.06 : 0.08, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    s.connect(bp); bp.connect(g2); g2.connect(master); s.start(t, Math.random()); s.stop(t + 0.12);
  };
  /* ピッ（さわったとき） */
  A.pip = function (hi) {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.01;
    var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = hi ? 1560 : 1170;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.05, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.2);
  };
  /* ホースに水が入る「ボコボコ…シュー」 */
  A.hoseFill = function () {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.02;
    for (var i = 0; i < 7; i++) {
      var tt = t + i * 0.17 + Math.random() * 0.05;
      var o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70 + Math.random() * 40, tt); o.frequency.exponentialRampToValueAtTime(45, tt + 0.12);
      var gn = c.createGain(); gn.gain.setValueAtTime(0, tt); gn.gain.linearRampToValueAtTime(0.07, tt + 0.01); gn.gain.exponentialRampToValueAtTime(0.001, tt + 0.15);
      o.connect(gn); pan(gn, -0.5).connect(master); o.start(tt); o.stop(tt + 0.17);
    }
  };
  /* 夕方の作業灯がつく「カチッ」 */
  A.click = function () {
    if (!ok()) return;
    var c = A.ctx, t = c.currentTime + 0.01, s = c.createBufferSource(); s.buffer = noiseBuf;
    var bp = c.createBiquadFilter(); bp.type = 'highpass'; bp.frequency.value = 2500;
    var g2 = c.createGain(); g2.gain.setValueAtTime(0.05, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    s.connect(bp); bp.connect(g2); g2.connect(master); s.start(t, Math.random()); s.stop(t + 0.05);
  };
})(window);
