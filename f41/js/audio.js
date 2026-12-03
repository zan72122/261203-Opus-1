/* メリーゴーラウンド — 音（WebAudio で合成。音声ファイルは使わない）
   ・自作のワルツ（3拍子）をオルガン風の音で：旋律（パイプ）、ズン・チャッ・チャッ（低音と和音）、
     にぎやかなときは鉄琴・大太鼓・小太鼓・シンバル、そして半音2つ上がる。
   ・止まるときは、だんだんゆっくり終わりの旋律を弾いて、和音をのばして消える。
   ・はじまりのベル、さわったときの鉄琴、回る機械のごうごう、夕方の遊園地のざわめき、夜の虫。 */
(function (g) {
  'use strict';
  var MG = g.MG, U = MG.U;
  var A = MG.audio = { ctx: null, beat: 0, playing: false };
  var master, musicBus, sfxBus, revIn, trem, noiseBuf, rumble, rumbleF, crowd, cric = 0, paused = false;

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
    var c = A.ctx, i;
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    master = c.createGain(); master.gain.value = 0.85; A.master = master;
    master.connect(comp); comp.connect(c.destination);
    /* 残響（短い屋外の響き） */
    var len = Math.floor(c.sampleRate * 1.6), ir = c.createBuffer(2, len, c.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = ir.getChannelData(ch);
      for (i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < 200 ? i / 200 : 1);
    }
    var conv = c.createConvolver(); conv.buffer = ir;
    revIn = c.createGain(); revIn.gain.value = 0.22;
    var revOut = c.createGain(); revOut.gain.value = 0.55;
    revIn.connect(conv); conv.connect(revOut); revOut.connect(master);
    /* 音楽：オルガンのトレモロ（ゆれ） */
    musicBus = c.createGain(); musicBus.gain.value = 0;
    trem = c.createGain(); trem.gain.value = 1;
    var lfo = c.createOscillator(); lfo.frequency.value = 5.6;
    var lg = c.createGain(); lg.gain.value = 0.07; lfo.connect(lg); lg.connect(trem.gain); lfo.start();
    musicBus.connect(trem); trem.connect(master); trem.connect(revIn);
    sfxBus = c.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master); sfxBus.connect(revIn);
    /* 雑音のもと */
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), dd = b.getChannelData(0);
    for (i = 0; i < n; i++) dd[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    /* 回る機械の音（ひくいごうごう） */
    var ns = c.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true;
    rumbleF = c.createBiquadFilter(); rumbleF.type = 'lowpass'; rumbleF.frequency.value = 140; rumbleF.Q.value = 0.8;
    rumble = c.createGain(); rumble.gain.value = 0;
    ns.connect(rumbleF); rumbleF.connect(rumble); rumble.connect(master); ns.start();
    /* 遠くの人のざわめき */
    var cs = c.createBufferSource(); cs.buffer = noiseBuf; cs.loop = true; cs.playbackRate.value = 0.8;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.9;
    crowd = c.createGain(); crowd.gain.value = 0;
    cs.connect(bp); bp.connect(crowd); crowd.connect(master); cs.start();
  }

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function pan(node, p) {
    var c = A.ctx;
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = p; node.connect(s); return s; }
    return node;
  }

  /* ---------- 楽器 ---------- */
  /* パイプ（旋律）：のこぎり波＋矩形波を少しずらし、こもらせる。オルガンらしく立ち上がり・切れが速い */
  function pipe(t, m, dur, vol, bright) {
    var c = A.ctx, f = mtof(m);
    var o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'square'; o3.type = 'sine';
    o1.frequency.value = f; o2.frequency.value = f * 1.003; o3.frequency.value = f * 2;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(9000, f * (3.2 + 2.5 * bright)); lp.Q.value = 0.9;
    var g1 = c.createGain(), g2 = c.createGain(), g3 = c.createGain();
    g1.gain.value = 0.55; g2.gain.value = 0.22; g3.gain.value = 0.3;
    var env = c.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.018);
    env.gain.setValueAtTime(vol, t + Math.max(0.03, dur - 0.05));
    env.gain.linearRampToValueAtTime(0, t + dur + 0.04);
    o1.connect(g1); o2.connect(g2); o3.connect(g3); g1.connect(lp); g2.connect(lp); g3.connect(env); lp.connect(env);
    env.connect(musicBus);
    o1.start(t); o2.start(t); o3.start(t); o1.stop(t + dur + 0.08); o2.stop(t + dur + 0.08); o3.stop(t + dur + 0.08);
  }
  /* 低音（ズン）：やわらかいパイプ */
  function bass(t, m, dur, vol) {
    var c = A.ctx, f = mtof(m);
    var o = c.createOscillator(), o2 = c.createOscillator(); o.type = 'triangle'; o2.type = 'sine';
    o.frequency.value = f; o2.frequency.value = f * 0.5;
    var env = c.createGain(), g2 = c.createGain(); g2.gain.value = 0.6;
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vol, t + 0.02);
    env.gain.setTargetAtTime(vol * 0.55, t + 0.05, 0.12); env.gain.setTargetAtTime(0, t + dur, 0.04);
    o.connect(env); o2.connect(g2); g2.connect(env); env.connect(musicBus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.3); o2.stop(t + dur + 0.3);
  }
  /* 和音（チャッ）：短く */
  function chord(t, ms, dur, vol, p) {
    var c = A.ctx, out = c.createGain(); out.gain.value = 1;
    var env = c.createGain();
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vol, t + 0.012);
    env.gain.setTargetAtTime(vol * 0.5, t + 0.03, 0.06); env.gain.setTargetAtTime(0, t + dur, 0.03);
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.Q.value = 0.5;
    for (var i = 0; i < ms.length; i++) {
      var o = c.createOscillator(); o.type = i % 2 ? 'square' : 'sawtooth'; o.frequency.value = mtof(ms[i]);
      var gg = c.createGain(); gg.gain.value = 0.3;
      o.connect(gg); gg.connect(lp); o.start(t); o.stop(t + dur + 0.2);
    }
    lp.connect(env); pan(env, p || -0.15).connect(musicBus);
  }
  /* 鉄琴：金属の板（倍音がずれた正弦波）、すぐ消える */
  function glock(t, m, vol, p, dest) {
    var c = A.ctx, f = mtof(m);
    var o1 = c.createOscillator(), o2 = c.createOscillator(); o1.type = 'sine'; o2.type = 'sine';
    o1.frequency.value = f; o2.frequency.value = f * 2.76;
    var e1 = c.createGain(), e2 = c.createGain();
    e1.gain.setValueAtTime(0, t); e1.gain.linearRampToValueAtTime(vol, t + 0.003); e1.gain.exponentialRampToValueAtTime(0.0008, t + 1.4);
    e2.gain.setValueAtTime(0, t); e2.gain.linearRampToValueAtTime(vol * 0.35, t + 0.002); e2.gain.exponentialRampToValueAtTime(0.0005, t + 0.35);
    o1.connect(e1); o2.connect(e2);
    var mix = c.createGain(); e1.connect(mix); e2.connect(mix);
    pan(mix, p || 0.2).connect(dest || musicBus);
    o1.start(t); o2.start(t); o1.stop(t + 1.5); o2.stop(t + 0.4);
  }
  function noise(t, dur, type, freq, q, vol, decay, dest, p) {
    var c = A.ctx, s = c.createBufferSource(); s.buffer = noiseBuf;
    s.playbackRate.value = 1;
    var f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    var e = c.createGain();
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + 0.004); e.gain.setTargetAtTime(0, t + 0.01, decay);
    s.connect(f); f.connect(e); pan(e, p || 0).connect(dest || musicBus);
    s.start(t, Math.random() * 1.5); s.stop(t + dur);
  }
  function kick(t, vol) {
    var c = A.ctx, o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.2);
    var e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + 0.005); e.gain.setTargetAtTime(0, t + 0.02, 0.09);
    o.connect(e); e.connect(musicBus); o.start(t); o.stop(t + 0.6);
  }
  function snare(t, vol) { noise(t, 0.25, 'bandpass', 2300, 0.8, vol, 0.05); }
  function crash(t, vol) { noise(t, 2.5, 'highpass', 5500, 0.5, vol, 0.55, musicBus, 0.25); noise(t, 1.2, 'bandpass', 3000, 1.2, vol * 0.4, 0.3); }
  /* ベル：金属のかね（FM）を2回 */
  function bellHit(t, vol) {
    var c = A.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), e = c.createGain();
    car.type = 'sine'; mod.type = 'sine';
    car.frequency.value = 1318; mod.frequency.value = 1318 * 1.41;
    mg.gain.setValueAtTime(1800, t); mg.gain.exponentialRampToValueAtTime(60, t + 1.2);
    mod.connect(mg); mg.connect(car.frequency);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0006, t + 1.6);
    car.connect(e); e.connect(sfxBus);
    car.start(t); mod.start(t); car.stop(t + 1.7); mod.stop(t + 1.7);
  }

  /* ---------- 楽譜（ヘ長調の自作ワルツ）：小節ごとに [和音, 旋律 [[拍, 長さ, 音], ...]] ---------- */
  var CH = {
    F: [53, [57, 60, 65]], C7: [48, [58, 60, 64]], Bb: [46, [58, 62, 65]], Gm: [43, [58, 62, 67]],
    D7: [50, [57, 60, 66]], Dm: [50, [57, 62, 65]]
  };
  var A_SEC = [
    ['F', [[0, 2, 69], [2, 1, 72]]], ['F', [[0, 2, 77], [2, 1, 76]]], ['F', [[0, 1, 77], [1, 1, 81], [2, 1, 77]]], ['C7', [[0, 3, 76]]],
    ['C7', [[0, 2, 67], [2, 1, 70]]], ['C7', [[0, 2, 76], [2, 1, 74]]], ['C7', [[0, 1, 76], [1, 1, 79], [2, 1, 76]]], ['F', [[0, 3, 77]]],
    ['F', [[0, 2, 69], [2, 1, 72]]], ['F', [[0, 2, 77], [2, 1, 76]]], ['Bb', [[0, 1, 74], [1, 1, 77], [2, 1, 82]]], ['Bb', [[0, 2, 82], [2, 1, 81]]],
    ['F', [[0, 1, 81], [1, 1, 79], [2, 1, 77]]], ['C7', [[0, 1, 76], [1, 1, 74], [2, 1, 72]]], ['C7', [[0, 2, 79], [2, 1, 76]]], ['F', [[0, 2, 77]]]
  ];
  var B_SEC = [
    ['Bb', [[0, 1, 74], [1, 1, 74], [2, 1, 77]]], ['Bb', [[0, 2, 82], [2, 1, 77]]], ['F', [[0, 1, 72], [1, 1, 72], [2, 1, 77]]], ['F', [[0, 2, 81], [2, 1, 77]]],
    ['Gm', [[0, 1, 79], [1, 1, 81], [2, 1, 82]]], ['C7', [[0, 2, 84], [2, 1, 82]]], ['F', [[0, 1, 81], [1, 1, 79], [2, 1, 77]]], ['C7', [[0, 3, 79]]],
    ['Bb', [[0, 1, 74], [1, 1, 74], [2, 1, 77]]], ['Bb', [[0, 2, 82], [2, 1, 81]]], ['F', [[0, 1, 81], [1, 1, 79], [2, 1, 77]]], ['D7', [[0, 2, 78], [2, 1, 81]]],
    ['Gm', [[0, 2, 79], [2, 1, 82]]], ['C7', [[0, 1, 76], [1, 1, 79], [2, 1, 70]]], ['C7', [[0, 2, 76], [2, 1, 79]]], ['F', [[0, 3, 77]]]
  ];
  var MAIN = A_SEC.concat(B_SEC);
  var CODA = [
    ['Bb', [[0, 2, 74], [2, 1, 77]]], ['F', [[0, 2, 81], [2, 1, 84]]], ['C7', [[0, 1, 82], [1, 1, 79], [2, 1, 76]]], ['C7', [[0, 3, 79]]],
    ['F', [[0, 3, 77]]], ['F', [[0, 3, 77]]]
  ];

  /* ---------- 演奏の進み ---------- */
  var seq = null, bar = 0, bt = 0, nextT = 0, key = 0, bpm = 104, beatsDone = 0, pendClimax = false, pendCoda = false, curChord = 'F';
  var musicOnAt = -1, lastPhase = '', phaseAt = 0, wantMusic = false;

  A.phase = function (ph) {
    lastPhase = ph; phaseAt = A.ctx ? A.ctx.currentTime : 0;
    if (ph === 'start') { wantMusic = true; musicOnAt = (A.ctx ? A.ctx.currentTime : 0) + 1.9; if (seq === 'coda' || !seq) { seq = null; } key = 0; pendClimax = false; pendCoda = false; }
    if (ph === 'climax') pendClimax = true;
    if (ph === 'slow') pendCoda = true;
    if (ph === 'rest' || ph === 'idle') wantMusic = false;
  };
  A.bell = function () {
    if (!A.ctx || A.ctx.state !== 'running') return;
    var t = A.ctx.currentTime + 0.03;
    bellHit(t, 0.16); bellHit(t + 0.42, 0.13);
  };
  /* さわったときの鉄琴：今の和音の音から、横の位置で高さを選ぶ */
  A.chime = function (xr) {
    if (!A.ctx || A.ctx.state !== 'running') return;
    var t = A.ctx.currentTime + 0.01;
    var ch = CH[curChord] || CH.F, tones = [];
    for (var o = 0; o < 3; o++) for (var i = 0; i < 3; i++) tones.push(ch[1][i] + 12 + o * 12);
    tones.sort(function (a, b) { return a - b; });
    var m = tones[Math.max(0, Math.min(tones.length - 1, Math.floor(U.sat(xr) * tones.length)))] + (seq ? key : 0);
    glock(t, m, 0.12, (xr - 0.5) * 0.8, sfxBus);
  };

  function playBeat(t, bd, G) {
    var list = seq === 'coda' ? CODA : MAIN, B = list[bar], ch = CH[B[0]], k = key, loud = G.party;
    curChord = B[0];
    var vol = 0.11 + 0.03 * loud;
    /* 旋律 */
    var mel = B[1];
    for (var i = 0; i < mel.length; i++) {
      if (mel[i][0] !== bt) continue;
      var dur = mel[i][1] * bd * (seq === 'coda' && bar >= list.length - 2 ? 1.6 : 0.93);
      pipe(t, mel[i][2] + k, dur, vol, 0.5 + 0.5 * loud);
      /* にぎやかなときは1オクターブ下も重ね、鉄琴も鳴る */
      if (loud > 0.3) { pipe(t, mel[i][2] + k - 12, dur, vol * 0.45 * loud, 0.3); glock(t, mel[i][2] + k + 12, 0.07 * loud, 0.3); }
    }
    /* ズン・チャッ・チャッ */
    var last = seq === 'coda' && bar === list.length - 1;
    if (bt === 0) {
      var root = ch[0] + k + ((bar % 2) && !last ? 7 : 0);
      if (root > 55 + k) root -= 12;
      bass(t, root, last ? bd * 3.5 : bd * 0.9, 0.2);
      if (last) chord(t, ch[1].map(function (m) { return m + k; }), bd * 3.5, 0.06, -0.15);
      if (loud > 0.3) kick(t, 0.32 * loud);
    } else if (!last) {
      chord(t, ch[1].map(function (m) { return m + k; }), bd * 0.45, 0.05 + 0.015 * loud, -0.15);
      if (loud > 0.3) snare(t, 0.08 * loud);
    }
  }

  A.update = function (dt, G) {
    if (!A.ctx || A.ctx.state !== 'running') { A.playing = false; return; }
    var c = A.ctx, now = c.currentTime;
    /* まわりの音 */
    var wk = U.sat(G.w / (U.TAU / 7.2));
    rumble.gain.setTargetAtTime(0.06 * wk, now, 0.4);
    rumbleF.frequency.setTargetAtTime(90 + 90 * wk, now, 0.5);
    crowd.gain.setTargetAtTime(0.011 * (1 - 0.6 * U.sstep(0.7, 1, G.dusk)) * (0.8 + 0.2 * Math.sin(G.t * 0.3)), now, 1.2);
    /* 夜の虫（止まったあと、静かなとき） */
    if (G.phase === 'rest' || (G.phase === 'idle' && G.dusk > 0.6)) {
      cric -= dt;
      if (cric <= 0) {
        cric = 0.9 + Math.random() * 1.6;
        var f0 = 4200 + Math.random() * 500, p = Math.random() * 1.2 - 0.6;
        for (var k = 0; k < 3; k++) cricket(now + 0.05 + k * 0.075, f0, p);
      }
    }
    /* 音楽を始める（さわる前に動き出していたら、さわったときから） */
    if (wantMusic && !seq && (G.phase === 'start' || G.phase === 'ride' || G.phase === 'climax')) {
      if (musicOnAt < 0) musicOnAt = now + 0.3;
      if (now >= musicOnAt - 0.05) {
        seq = 'main'; bar = 0; bt = 0; nextT = Math.max(now + 0.05, musicOnAt); beatsDone = 0; musicOnAt = -1;
        key = G.phase === 'climax' ? 2 : 0;
        musicBus.gain.cancelScheduledValues(now); musicBus.gain.setValueAtTime(musicBus.gain.value, now);
        musicBus.gain.linearRampToValueAtTime(1, now + 0.6);
      }
    }
    if (lastPhase === '' && G.phase !== 'idle') A.phase(G.phase);
    if (!seq) { A.playing = false; return; }
    A.playing = true;
    /* 速さ（テンポ） */
    if (seq === 'main') {
      if (key === 2) bpm = U.lerp(108, 152, U.sat(G.phT / 5) * (G.phase === 'climax' ? 1 : 1));
      else bpm = G.phase === 'start' ? 98 + 10 * U.sat(G.phT / 6) : 108;
    }
    var bd = 60 / bpm;
    while (nextT < now + 0.2) {
      if (bt === 0) {
        /* 小節のはじめで、盛り上がり・終わりへ切りかえる */
        if (pendClimax && seq === 'main' && key === 0) { pendClimax = false; key = 2; bar = 0; crash(nextT, 0.14); }
        else pendClimax = false;
        if (pendCoda && seq === 'main') { pendCoda = false; seq = 'coda'; bar = 0; }
      }
      if (seq === 'coda') { bpm = U.lerp(132, 66, bar / (CODA.length - 1)); bd = 60 / bpm; }
      playBeat(nextT, bd, G);
      nextT += bd; beatsDone++;
      bt++;
      if (bt >= 3) {
        bt = 0; bar++;
        var list = seq === 'coda' ? CODA : MAIN;
        if (bar >= list.length) {
          if (seq === 'coda') {
            seq = null; musicBus.gain.setTargetAtTime(0, nextT + 2.5, 0.8);
            break;
          }
          bar = 0;
          if (key === 2 && G.party > 0.5) crash(nextT, 0.12);
        }
        /* 盛り上がりのときは8小節ごとにシンバル */
        if (seq === 'main' && key === 2 && bar % 8 === 0 && bar) crash(nextT, 0.1);
      }
    }
    A.beat = beatsDone - Math.max(0, (nextT - now) / bd);
  };

  function cricket(t, f, p) {
    var c = A.ctx, o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    var e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.008, t + 0.008); e.gain.linearRampToValueAtTime(0, t + 0.05);
    o.connect(e); pan(e, p).connect(master); o.start(t); o.stop(t + 0.06);
  }
})(window);
