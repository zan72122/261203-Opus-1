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
    /* ゆっくりのとき：ふにゃふにゃと音がゆれる */
    if (wob) {
      var lf = c.createOscillator(), lg = c.createGain(); lf.frequency.value = 2.3; lg.gain.value = 45;
      lf.connect(lg); lg.connect(o1.detune); lg.connect(o2.detune); lg.connect(o3.detune);
      lf.start(t); lf.stop(t + dur + 0.08);
    }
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

  /* ---------- 演奏の進み ----------
     オルガンが「ぴったり」のときは回転の速さに合わせてテンポが変わり、止まるときは終わりの節。
     オルガンを別の速さにすると、回転と関係なくそのテンポ（はやいと高く、ゆっくりだと低くゆらぐ）。
     逆回りのときは、旋律を後ろから（小節も拍も逆さまに）弾く。 */
  var seq = null, bar = 0, bt = 0, nextT = 0, key = 0, keyBase = 0, bpm = 104, beatsDone = 0, pendKey = 0, pendCoda = false, curChord = 'F';
  var musicOnAt = -1, rev = false, wob = 0;

  A.bell = function () {
    if (!A.ctx || A.ctx.state !== 'running') return;
    var t = A.ctx.currentTime + 0.03;
    bellHit(t, 0.16); bellHit(t + 0.42, 0.13);
  };
  /* さわったときの鉄琴：今の和音の音から、横の位置で高さを選ぶ */
  A.chime = function (xr, up) {
    if (!A.ctx || A.ctx.state !== 'running') return;
    var t = A.ctx.currentTime + 0.01;
    var ch = CH[curChord] || CH.F, tones = [];
    for (var o = 0; o < 3; o++) for (var i = 0; i < 3; i++) tones.push(ch[1][i] + 12 + o * 12);
    tones.sort(function (a, b) { return a - b; });
    var m = tones[Math.max(0, Math.min(tones.length - 1, Math.floor(U.sat(xr) * tones.length)))] + (seq ? key : 0) + (up || 0);
    glock(t, m, 0.12, (xr - 0.5) * 0.8, sfxBus);
  };

  function playBeat(t, bd, G) {
    var list = seq === 'coda' ? CODA : MAIN, bi = rev ? list.length - 1 - bar : bar, B = list[bi], ch = CH[B[0]], k = key, loud = G.party;
    curChord = B[0];
    var vol = 0.11 + 0.03 * loud;
    var b = rev ? 2 - bt : bt;
    /* 旋律 */
    var mel = B[1];
    for (var i = 0; i < mel.length; i++) {
      var st = rev ? 3 - mel[i][0] - mel[i][1] : mel[i][0];
      if (st !== bt) continue;
      var dur = mel[i][1] * bd * (seq === 'coda' && bar >= list.length - 2 ? 1.6 : 0.93);
      pipe(t, mel[i][2] + k, dur, vol, 0.5 + 0.5 * loud);
      /* にぎやかなときは1オクターブ下も重ね、鉄琴も鳴る */
      if (loud > 0.3) { pipe(t, mel[i][2] + k - 12, dur, vol * 0.45 * loud, 0.3); glock(t, mel[i][2] + k + 12, 0.07 * loud, 0.3); }
    }
    /* ズン・チャッ・チャッ（逆さまだと チャッ・チャッ・ズン） */
    var last = seq === 'coda' && bar === list.length - 1;
    if (b === 0) {
      var root = ch[0] + k + ((bi % 2) && !last ? 7 : 0);
      if (root > 55 + k) root -= 12;
      bass(t, root, last ? bd * 3.5 : bd * 0.9, 0.2);
      if (last) chord(t, ch[1].map(function (m) { return m + k; }), bd * 3.5, 0.06, -0.15);
      if (loud > 0.3) kick(t, 0.32 * loud);
    } else if (!last) {
      chord(t, ch[1].map(function (m) { return m + k; }), bd * 0.45, 0.05 + 0.015 * loud, -0.15);
      if (loud > 0.3) snare(t, 0.08 * loud);
    }
  }
  function musicOff(now, tape) {
    if (!seq) return;
    seq = null; pendCoda = false;
    musicBus.gain.cancelScheduledValues(now); musicBus.gain.setValueAtTime(musicBus.gain.value, now);
    musicBus.gain.linearRampToValueAtTime(0, now + (tape ? 0.7 : 0.35));
    if (tape) slide(now, 520, 140, 0.8, 0.07, 'triangle');
  }
  A.stopMusic = function (tape) { if (A.ctx && A.ctx.state === 'running') musicOff(A.ctx.currentTime, tape); };

  A.update = function (dt, G) {
    if (!A.ctx || A.ctx.state !== 'running') { A.playing = false; return; }
    var c = A.ctx, now = c.currentTime, aw = Math.abs(G.w);
    /* まわりの音 */
    var wk = U.sat(aw / (U.TAU / 7.2));
    rumble.gain.setTargetAtTime(0.06 * Math.min(1.6, wk), now, 0.4);
    rumbleF.frequency.setTargetAtTime(90 + 90 * Math.min(1.8, wk), now, 0.5);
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
    /* 熱いとき：ぽっぽっと湯気の音 */
    if (G.heat > 0.3 || G.steam > 0) {
      steamT -= dt;
      if (steamT <= 0) { steamT = 0.9 - 0.5 * Math.min(1, G.heat + G.steam * 0.5); puff(now + 0.02, 0.025 + 0.03 * Math.max(G.heat, G.steam * 0.6), 0.35); }
    }
    /* 音楽を鳴らすか */
    var mode = G.tempoMode, sync = mode === 0;
    var want = mode === 4 ? false : sync ? (G.everStarted && !G.broken && (aw > 0.05 || seq === 'coda')) : true;
    if (sync && G.phase === 'slow' && seq === 'main' && G.ride.moveT > 4) pendCoda = true;
    if (seq === 'coda' && (G.phase === 'ride' || G.phase === 'climax' || G.phase === 'start' || !sync)) { seq = 'main'; bar = 0; bt = 0; }
    if (!want && seq) musicOff(now, mode === 4 || G.broken || G.suddenT > 0);
    if (want && !seq) {
      if (musicOnAt < 0) musicOnAt = now + (G.t - G.bellT < 1 ? 1.6 : 0.25);
      if (now >= musicOnAt - 0.05) {
        seq = 'main'; bar = 0; bt = 0; nextT = Math.max(now + 0.05, musicOnAt); beatsDone = 0; musicOnAt = -1;
        keyBase = G.party > 0.5 ? 2 : 0; pendKey = 0;
        musicBus.gain.cancelScheduledValues(now); musicBus.gain.setValueAtTime(musicBus.gain.value, now);
        musicBus.gain.linearRampToValueAtTime(1, now + 0.5);
      }
    }
    if (!want) musicOnAt = -1;
    if (!seq) { A.playing = false; return; }
    A.playing = true;
    /* 速さ（テンポ）と高さ */
    if (seq === 'main') {
      if (sync) bpm = U.clamp(108 * Math.pow(Math.max(0.05, aw) / G.W_SLOW, 0.35), 62, 205);
      else bpm = 108 * G.TEMPO[mode];
    }
    var shift = [0, 3, 7, -5, 0][mode];
    wob = mode === 3 ? 1 : 0;
    rev = G.w < -0.05;
    if (G.party > 0.5 && keyBase === 0) pendKey = 2;
    else if (G.party < 0.2 && keyBase === 2) pendKey = -2;
    var bd = 60 / bpm;
    while (nextT < now + 0.2) {
      if (bt === 0) {
        /* 小節のはじめで、盛り上がり・終わりへ切りかえる */
        if (pendKey && seq === 'main') { keyBase += pendKey; if (pendKey > 0) crash(nextT, 0.14); pendKey = 0; if (keyBase > 0) bar = 0; }
        if (pendCoda && seq === 'main') { pendCoda = false; seq = 'coda'; bar = 0; }
      }
      key = keyBase + shift;
      if (seq === 'coda') { bpm = U.lerp(132, 66, bar / (CODA.length - 1)) * (sync ? 1 : G.TEMPO[mode]); bd = 60 / bpm; }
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
          if (keyBase === 2 && G.party > 0.5) crash(nextT, 0.12);
        }
        /* 盛り上がりのときは8小節ごとにシンバル */
        if (seq === 'main' && keyBase === 2 && bar % 8 === 0 && bar) crash(nextT, 0.1);
      }
    }
    A.beat = beatsDone - Math.max(0, (nextT - now) / bd);
    A.bpm = bpm;
  };

  /* ---------- 効果音（やさしい音だけ） ---------- */
  var steamT = 0;
  function env(t, vol, a, d) { var e = A.ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + a); e.gain.setTargetAtTime(0, t + a, d); return e; }
  function tone(t, f, dur, vol, type, dest, f1) {
    var c = A.ctx, o = c.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var e = env(t, vol, 0.006, dur * 0.35); o.connect(e); e.connect(dest || sfxBus); o.start(t); o.stop(t + dur * 2 + 0.1);
  }
  /* すべり笛：ひゅーっ（上がる／下がる） */
  function slide(t, f0, f1, dur, vol, type) {
    var c = A.ctx, o = c.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 7; vg.gain.value = f0 * 0.02; v.connect(vg); vg.connect(o.frequency);
    var e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + 0.04);
    e.gain.setValueAtTime(vol, t + dur * 0.8); e.gain.linearRampToValueAtTime(0, t + dur + 0.05);
    o.connect(e); e.connect(sfxBus); o.start(t); v.start(t); o.stop(t + dur + 0.1); v.stop(t + dur + 0.1);
  }
  /* ぽよん：ばねの音 */
  function boing(t, f, vol) {
    var c = A.ctx, o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
    var v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 13; vg.gain.setValueAtTime(f * 0.35, t); vg.gain.exponentialRampToValueAtTime(f * 0.01, t + 0.5);
    v.connect(vg); vg.connect(o.frequency);
    var e = env(t, vol, 0.005, 0.16); o.connect(e); e.connect(sfxBus); o.start(t); v.start(t); o.stop(t + 0.7); v.stop(t + 0.7);
  }
  /* ぷしゅー：やわらかい湯気の音 */
  function puff(t, vol, dur) {
    var c = A.ctx, s = c.createBufferSource(); s.buffer = noiseBuf;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(600, t + dur); f.Q.value = 0.7;
    var e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + 0.05); e.gain.setTargetAtTime(0, t + 0.06, dur * 0.4);
    s.connect(f); f.connect(e); e.connect(sfxBus); s.start(t, Math.random() * 1.2); s.stop(t + dur * 2 + 0.2);
  }
  function click(t, vol, f) {
    noise(t, 0.05, 'highpass', 2500, 0.7, vol * 0.7, 0.008, sfxBus);
    tone(t, f || 1700, 0.03, vol * 0.5, 'square');
  }
  function thud(t, vol) { tone(t, 150, 0.12, vol, 'sine', sfxBus, 80); noise(t, 0.1, 'lowpass', 500, 0.7, vol * 0.5, 0.03, sfxBus); }
  function pop(t, vol) { tone(t, 700, 0.09, vol, 'sine', sfxBus, 220); }
  function ping(t, m, vol, p) { glock(t, m, vol, p || 0, sfxBus); }
  var SCALE = [77, 79, 81, 82, 84, 86, 88, 89, 91, 93];
  A.sfx = function (name, a, b) {
    if (!A.ctx || A.ctx.state !== 'running') return;
    var t = A.ctx.currentTime + 0.01, i, k = (seq ? key : 0);
    switch (name) {
      case 'lever': click(t, 0.12, 1500 + 120 * (a || 0)); tone(t + 0.02, 220 + 40 * (a || 0), 0.12, 0.05, 'triangle'); break;
      case 'leverDown': for (i = 0; i < 2; i++) click(t + i * 0.05, 0.08, 1200); break;
      case 'overpush': click(t, 0.1, 900); puff(t + 0.05, 0.05, 0.3); break;
      case 'switch': click(t, 0.12, 2200); slide(t + 0.03, a > 0 ? 400 : 900, a > 0 ? 900 : 400, 0.25, 0.05, 'triangle'); break;
      case 'brakePress': click(t, 0.1, 1000); break;
      case 'squeak': slide(t, 1300, 1900, 0.16, 0.035, 'sine'); thud(t + 0.05, 0.12); break;
      case 'brakeSoft': puff(t, 0.05, 0.6); break;
      case 'boing': boing(t, a || 330, b || 0.08); break;
      case 'whoosh': slide(t, 500, 1500, 0.45, 0.045, 'sine'); break;
      case 'land': thud(t, 0.1); break;
      case 'landSoft': pop(t, 0.05); break;
      case 'back': ping(t, 84 + k, 0.1, a); ping(t + 0.09, 89 + k, 0.09, a); break;
      case 'backOk': ping(t, 81 + k, 0.08, a); boing(t + 0.05, 520, 0.04); break;
      case 'miss': boing(t, 260, 0.08); break;
      case 'balloon': slide(t, 700, 1400, 1.2, 0.035, 'sine'); break;
      case 'puff': puff(t, 0.07, 0.5); pop(t, 0.03); break;
      case 'broke':
        pop(t, 0.09); puff(t + 0.05, 0.12, 1.2); slide(t + 0.3, 900, 200, 1.4, 0.06, 'triangle');
        break;
      case 'steam': puff(t, 0.06, 0.5); slide(t, 600, 1100, 0.3, 0.025, 'sine'); break;
      case 'bulb': ping(t, SCALE[U.clamp(a | 0, 0, 9)] + 12, 0.09, b || 0); break;
      case 'fizzle': for (i = 0; i < 4; i++) noise(t + i * 0.04, 0.04, 'highpass', 4000, 0.7, 0.04, 0.01, sfxBus); break;
      case 'push': boing(t, 160 + 60 * (a || 0), 0.1); thud(t, 0.06); break;
      case 'fixed':
        for (i = 0; i < 5; i++) ping(t + i * 0.1, [77, 81, 84, 89, 93][i] + k, 0.1, (i - 2) * 0.2);
        bellHit(t + 0.5, 0.08);
        break;
      case 'fanfare':
        for (i = 0; i < 4; i++) ping(t + i * 0.09, [77, 81, 84, 89][i], 0.1, (i - 1.5) * 0.25);
        crash(t + 0.36, 0.08);
        break;
      case 'jump': slide(t, 400, 1200, 0.28, 0.04, 'triangle'); ping(t + 0.25, 89 + k, 0.08, a); break;
      case 'hop': boing(t, 420 + 80 * (a || 0), 0.05); break;
      case 'spin': for (i = 0; i < 6; i++) ping(t + i * 0.06, SCALE[i + 2] + k, 0.07, (i - 3) * 0.2); break;
      case 'coat': ping(t, 84 + k, 0.08); ping(t + 0.12, 88 + k, 0.08); pop(t, 0.03); break;
      case 'star': for (i = 0; i < 5; i++) ping(t + i * 0.07, SCALE[9 - i] + 12, 0.05, 0.4 - i * 0.2); break;
      case 'firework': pop(t, 0.05); for (i = 0; i < 6; i++) noise(t + 0.15 + Math.random() * 0.5, 0.05, 'highpass', 5000, 0.7, 0.03, 0.015, sfxBus, Math.random() - 0.5); break;
      case 'tempo': for (i = 0; i < 2; i++) ping(t + i * 0.08 / Math.max(0.5, G_TEMPO(a)), 77 + [0, 4, 7, -5, -12][a] + i * 5, 0.08, 0.5); break;
      case 'tempoReset': slide(t, 300, 600, 0.3, 0.04, 'triangle'); ping(t + 0.3, 84, 0.08, 0.5); break;
      case 'wheel': for (i = 0; i < 4; i++) ping(t + i * 0.08, SCALE[i * 2], 0.06, -0.6); break;
      case 'lights': for (i = 0; i < 3; i++) ping(t + i * 0.07, [84, 88, 91][i] + (a === 3 ? -12 : 0), 0.06, 0); break;
      case 'found': ping(t, 93, 0.06, -0.6); ping(t + 0.1, 98, 0.05, -0.6); break;
      case 'yawn': slide(t, 500, 260, 1.0, 0.04, 'triangle'); break;
      case 'turn': ping(t, 79 + (a || 0) % 8, 0.04, b || 0); break;
      case 'tap': thud(t, 0.05); break;
    }
  };
  function G_TEMPO(m) { return [1, 1.65, 2.5, 0.5, 0.5][m] || 1; }

  function cricket(t, f, p) {
    var c = A.ctx, o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    var e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.008, t + 0.008); e.gain.linearRampToValueAtTime(0, t + 0.05);
    o.connect(e); pan(e, p).connect(master); o.start(t); o.stop(t + 0.06);
  }
})(window);
