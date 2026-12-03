/* 大型フェリーの出港 — 音（WebAudio だけで作る）
   汽笛（港にこだまする）・短い汽笛・ロープの水音・ウインチ・エンジン・スクリュー・波・風・カモメ */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U;
  var AC = g.AudioContext || g.webkitAudioContext;
  var A = FE.audio = { ok: false };
  var ctx = null, master, comp, rev, revIn, echoIn, noiseW, noiseB;
  var amb = {}, eng = {}, tick = 0, lapT = 1, gullT = 6, last = {};

  function now() { return ctx.currentTime; }
  function gain(v, to) { var n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; }
  function filt(type, f, q, to) { var n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q || 0.7; if (to) n.connect(to); return n; }
  function osc(type, f, to) { var o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (to) o.connect(to); return o; }
  function pan(p, to) {
    if (!ctx.createStereoPanner) return to;
    var n = ctx.createStereoPanner(); n.pan.value = p; n.connect(to); return n;
  }
  function noiseSrc(buf, to) { var s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; if (to) s.connect(to); return s; }
  /* 遠いほど小さく（でも聞こえなくはしない） */
  function far(d) { return 1 / (1 + Math.max(0, d - 150) / 380); }

  function makeNoise(sec, brown) {
    var n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), l = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      if (brown) { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; } else d[i] = w;
    }
    /* つなぎ目をなめらかに */
    var f = Math.min(2000, n >> 3);
    for (i = 0; i < f; i++) { var k = i / f; d[n - f + i] = d[n - f + i] * (1 - k) + d[i] * k; }
    return b;
  }
  /* 港のひびき（短い残響） */
  function makeIR(sec) {
    var n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c);
      for (var i = 0; i < n; i++) { var t = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 400 ? i / 400 : 1); }
    }
    return b;
  }

  function build() {
    ctx = new AC();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.25;
    comp.connect(ctx.destination);
    master = gain(0, comp);
    master.gain.setTargetAtTime(0.6, now(), 0.4);
    noiseW = makeNoise(3, false); noiseB = makeNoise(4, true);
    /* 残響 */
    rev = ctx.createConvolver(); rev.buffer = makeIR(2.2);
    revIn = gain(1, rev); rev.connect(gain(0.32, master));
    /* 建物からのこだま（汽笛用） */
    var dl = ctx.createDelay(2.0); dl.delayTime.value = 0.62;
    var fb = gain(0.32), lp = filt('lowpass', 650, 0.5);
    echoIn = gain(1, dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(gain(0.5, master)); lp.connect(gain(0.3, revIn));

    /* ---- ずっと鳴っている音 ---- */
    /* 遠い波のざわめき */
    amb.sea = gain(0.0, master);
    noiseSrc(noiseB, filt('lowpass', 520, 0.5, amb.sea)).start();
    /* 岸壁にあたる、ちゃぷちゃぷ */
    amb.lap = gain(0.0, master);
    amb.lapF = filt('bandpass', 700, 1.2, amb.lap);
    noiseSrc(noiseW, amb.lapF).start();
    /* 風 */
    amb.wind = gain(0.0, master);
    amb.windF = filt('bandpass', 380, 0.6, amb.wind);
    noiseSrc(noiseB, amb.windF).start();

    /* エンジン（低いうなり＋ドドドという脈） */
    eng.out = gain(0, master);
    eng.throb = gain(0.7, eng.out);
    var elp = filt('lowpass', 240, 1.1, eng.throb);
    eng.o1 = osc('sawtooth', 46, gain(0.5, elp)); eng.o2 = osc('sawtooth', 69.3, gain(0.25, elp));
    noiseSrc(noiseB, gain(0.8, filt('lowpass', 160, 0.7, elp))).start();
    var lfo = osc('sine', 6.2), lg = gain(0.3); lfo.connect(lg); lg.connect(eng.throb.gain);
    eng.o1.start(); eng.o2.start(); lfo.start(); eng.lfo = lfo;
    /* スクリューがかき回す水 */
    A._dbg = { amb: amb, eng: eng };
    eng.churn = gain(0, master);
    noiseSrc(noiseW, filt('bandpass', 420, 0.6, eng.churn)).start();
    noiseSrc(noiseB, filt('lowpass', 300, 0.6, eng.churn)).start();
  }

  A.unlock = function () {
    if (!AC) return;
    try {
      if (!ctx) { build(); A.ok = true; }
      if (ctx.state !== 'running') ctx.resume();
    } catch (e) { A.ok = false; }
  };
  A.pause = function (hidden) {
    if (!ctx) return;
    try { if (hidden) ctx.suspend(); else ctx.resume(); } catch (e) {}
  };

  /* ---------- 汽笛（pm：音の高さの倍率。港の小さな船は高い） ---------- */
  function hornVoice(vol, d, pm, lp) {
    var t = now() + 0.02, g = vol * far(d || 200);
    pm = pm || 1;
    var out = gain(0, master), tone = filt('lowpass', 300 * pm, 2.2, out);
    var body = filt('peaking', 330 * pm, 1.4); body.gain.value = 6; body.connect(tone);
    out.connect(echoIn); out.connect(gain(0.55, revIn));
    var fs = [98, 123.5, 196.4], vs = [0.5, 0.42, 0.12], os = [];
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i] * pm, o = osc('sawtooth', f * 0.95, gain(vs[i], body));
      o.detune.value = (i - 1) * 4;
      o.frequency.setValueAtTime(f * 0.95, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.35);
      o.start(t); os.push(o);
    }
    var air = noiseSrc(noiseW), ag = gain(0, master); air.connect(filt('bandpass', 1500, 0.8, ag));
    ag.gain.setValueAtTime(0, t); ag.gain.linearRampToValueAtTime(0.05 * g, t + 0.15); ag.gain.setTargetAtTime(0.012 * g, t + 0.2, 0.3);
    air.start(t);
    tone.frequency.setValueAtTime(260 * pm, t);
    tone.frequency.exponentialRampToValueAtTime((lp || 1300) * Math.sqrt(pm), t + 0.45);
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.34 * g, t + 0.3);
    var done = false;
    function stop(len, sput) {
      if (done) return; done = true;
      var te = Math.max(now() + 0.01, t + (len || 0));
      for (var i = 0; i < os.length; i++) {
        os[i].frequency.cancelScheduledValues(te); os[i].frequency.setValueAtTime(fs[i] * pm, te);
        os[i].frequency.exponentialRampToValueAtTime(fs[i] * pm * (sput ? 0.62 : 0.96), te + (sput ? 0.9 : 0.5));
        os[i].stop(te + (sput ? 1.3 : 0.7));
      }
      tone.frequency.cancelScheduledValues(te); tone.frequency.setValueAtTime(1300 * Math.sqrt(pm), te);
      tone.frequency.exponentialRampToValueAtTime(320 * pm, te + 0.5);
      out.gain.cancelScheduledValues(te); out.gain.setValueAtTime(0.34 * g, te);
      if (sput) {
        /* ぷす、ぷす、ぷすー */
        for (var k = 0; k < 4; k++) { out.gain.setValueAtTime(k % 2 ? 0.05 * g : 0.3 * g, te + k * 0.16); }
        out.gain.linearRampToValueAtTime(0, te + 1.2);
        ag.gain.setTargetAtTime(0.05 * g, te, 0.05); ag.gain.setTargetAtTime(0, te + 0.7, 0.2);
      } else {
        out.gain.linearRampToValueAtTime(0, te + 0.55);
        ag.gain.setTargetAtTime(0, te, 0.15);
      }
      air.stop(te + 1.4);
    }
    return { stop: stop };
  }
  function horn(len, vol, d, pm) { hornVoice(vol, d, pm).stop(len); }
  /* 押しているあいだ鳴る汽笛 */
  A.hornStart = function (pm) {
    if (!ctx) return { stop: function () {}, sputter: function () {} };
    var v = hornVoice(1, 200, pm);
    return { stop: function () { v.stop(0); }, sputter: function () { v.stop(0, true); puffs(0.15); } };
  };
  function puffs(delay) {
    for (var i = 0; i < 3; i++) {
      var t = now() + delay + i * 0.22;
      var s = noiseSrc(noiseW), out = gain(0, master), lp = filt('lowpass', 600, 0.8, out); s.connect(lp);
      out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.16, t + 0.02); out.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      s.start(t, Math.random() * 2); s.stop(t + 0.25);
    }
  }

  /* 小さな音を作る道具：周波数の動き・長さ・波形 */
  function blip(type, f0, f1, len, vol, at, to) {
    var t = now() + (at || 0) + 0.005;
    var o = osc(type, f0), out = gain(0, to || master); o.connect(out);
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + len);
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, len * 0.2));
    out.gain.setValueAtTime(vol, t + len * 0.6); out.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.start(t); o.stop(t + len + 0.02);
    return out;
  }
  function noiseHit(type, f, q, len, vol, at, f1) {
    var t = now() + (at || 0) + 0.005;
    var s = noiseSrc(noiseW), out = gain(0, master), bp = filt(type, f, q, out); s.connect(bp);
    if (f1) { bp.frequency.setValueAtTime(f, t); bp.frequency.exponentialRampToValueAtTime(f1, t + len); }
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vol, t + Math.min(0.03, len * 0.2)); out.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.start(t, Math.random() * 2); s.stop(t + len + 0.05);
    return out;
  }
  function bell(f, vol, at, p) {
    var o = gain(1, pan(p || 0, master));
    o.connect(gain(0.4, revIn));
    blip('sine', f, f, 1.4, vol, at, o); blip('sine', f * 2.76, f * 2.76, 0.5, vol * 0.3, at, o); blip('triangle', f * 2, f * 2, 0.8, vol * 0.2, at, o);
  }
  A.bell = function (f, vol, at, p) { if (ctx) bell(f || 1300, vol || 0.08, at, p); };
  /* 港の船の汽笛（高さ・長さ・左右） */
  A.boatHorn = function (pm, len, vol, p, at) {
    if (!ctx) return;
    var t0 = (at || 0);
    setTimeout(function () {
      var v = hornVoice(vol || 0.5, 300, pm, 900);
      v.stop(len || 0.8);
    }, t0 * 1000);
  };

  /* ---------- ロープが水に落ちる ---------- */
  function splash(d) {
    var t = now() + 0.01, g = far(d) * 1.1;
    var s = noiseSrc(noiseW), out = gain(0, master), bp = filt('bandpass', 1400, 0.9, out);
    s.connect(bp); out.connect(gain(0.4, revIn));
    bp.frequency.setValueAtTime(1800, t); bp.frequency.exponentialRampToValueAtTime(420, t + 0.7);
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.22 * g, t + 0.02); out.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    s.start(t, Math.random() * 2); s.stop(t + 1);
    /* ドボン */
    var o = osc('sine', 140), og = gain(0, master); o.connect(og);
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.25);
    og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.2 * g, t + 0.01); og.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.start(t); o.stop(t + 0.35);
  }

  /* ---------- ロープを巻くウインチ ---------- */
  function winch() {
    var t = now() + 0.3, len = 2.6, g = 0.7;
    var o = osc('sawtooth', 50), out = gain(0, master), lp = filt('lowpass', 420, 2, out);
    var trem = gain(0.6, lp); o.connect(trem);
    var lfo = osc('square', 17), lg = gain(0.4); lfo.connect(lg); lg.connect(trem.gain);
    o.frequency.setValueAtTime(38, t); o.frequency.linearRampToValueAtTime(64, t + 0.8); o.frequency.setValueAtTime(64, t + len - 0.5); o.frequency.linearRampToValueAtTime(40, t + len);
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.08 * g, t + 0.4); out.gain.setValueAtTime(0.08 * g, t + len - 0.4); out.gain.linearRampToValueAtTime(0, t + len);
    o.start(t); lfo.start(t); o.stop(t + len + 0.05); lfo.stop(t + len + 0.05);
  }

  /* ---------- 水をさわった：ぽちゃん ---------- */
  function plop(d) {
    var t = now() + 0.005, g = 0.6 + 0.4 * far(d), f = U.rand(700, 1000);
    var o = osc('sine', f), out = gain(0, master); o.connect(out); out.connect(gain(0.25, revIn));
    o.frequency.setValueAtTime(f * 0.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03); o.frequency.exponentialRampToValueAtTime(f * 0.35, t + 0.16);
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.13 * g, t + 0.012); out.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.start(t); o.stop(t + 0.22);
    var s = noiseSrc(noiseW), ng = gain(0, master); s.connect(filt('highpass', 2500, 0.7, ng));
    ng.gain.setValueAtTime(0.04 * g, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    s.start(t, Math.random() * 2); s.stop(t + 0.15);
  }

  /* ---------- カモメ（キャーオ、キャーオ） ---------- */
  function gull(vol, p) {
    var t = now() + 0.02, n = 2 + ((Math.random() * 2) | 0), base = U.rand(0.9, 1.15);
    var out = gain(vol, pan(p, master)), bp = filt('bandpass', 2100 * base, 3, out);
    out.connect(gain(0.3, revIn));
    for (var i = 0; i < n; i++) {
      var t0 = t + i * U.rand(0.32, 0.42), L = i === n - 1 ? 0.38 : 0.26;
      var o = osc('sawtooth', 1200), og = gain(0, bp); o.connect(og);
      o.frequency.setValueAtTime(1150 * base, t0);
      o.frequency.linearRampToValueAtTime(1650 * base, t0 + 0.06);
      o.frequency.exponentialRampToValueAtTime(820 * base, t0 + L);
      og.gain.setValueAtTime(0, t0); og.gain.linearRampToValueAtTime(0.5, t0 + 0.03); og.gain.setValueAtTime(0.5, t0 + L * 0.5); og.gain.exponentialRampToValueAtTime(0.001, t0 + L);
      o.start(t0); o.stop(t0 + L + 0.02);
    }
  }

  A.play = function (name, d) {
    /* 鳴らしはじめ直後（まだ suspended）でも予約しておけば、動き出したときに鳴る */
    if (!ctx || ctx.state === 'closed') return;
    /* 同じ音がつづけて重なりすぎないように */
    var tn = now(), gap = { horn: 1, toot: 0.8, tootS: 0.18, splash: 0.15, winch: 2, plop: 0.07, gull: 0.35, beep: 0.3, honk: 0.25, creak: 1.2, twang: 0.4, squirt: 0.3, cough: 0.4, chime: 1, boom: 0.15, whoosh: 0.2 }[name] || 0.1;
    if (last[name] && tn - last[name] < gap) return;
    last[name] = tn;
    var v = d;
    switch (name) {
      case 'horn': horn(2.4, 1, 200); break;
      case 'toot': horn(1.0, 0.85, d); break;
      case 'tootS': horn(0.32, 0.8, d); break;
      /* 車：ぷっぷー */
      case 'honk': blip('square', 520, 500, 0.12, 0.035, 0, filt('lowpass', 1800, 0.7, master)); blip('square', 440, 420, 0.22, 0.035, 0.16, filt('lowpass', 1800, 0.7, master)); break;
      /* バック：ぴー */
      case 'beep': blip('sine', 1180, 1180, 0.22, 0.05); break;
      /* ごっつん：ぽこん */
      case 'bump': blip('sine', 420, 170, 0.22, 0.2); noiseHit('bandpass', 900, 2, 0.08, 0.12); blip('triangle', 880, 660, 0.12, 0.06, 0.05); break;
      /* エンジンがかかる：ぶるるん */
      case 'vroom': blip('sawtooth', 60, 110, 0.55, 0.08, 0, filt('lowpass', 500, 1, master)); break;
      /* 坂をするする：すべり笛 */
      case 'slide': blip('sine', 900, 260, 1.0, 0.07); blip('sine', 1800, 520, 1.0, 0.02); break;
      /* ロープ：びよーん */
      case 'twang': blip('sine', 170, 150, 0.25, 0.14); blip('sine', 150, 135, 0.3, 0.12, 0.2); blip('sine', 140, 110, 0.5, 0.1, 0.42); break;
      /* ロープをかけた：ごとん */
      case 'thunk': blip('sine', 200, 90, 0.18, 0.16); noiseHit('lowpass', 500, 0.7, 0.12, 0.08); break;
      case 'toss': noiseHit('bandpass', 700, 1, 0.5, 0.05, 0, 1500); break;
      /* 船がきしむ：ぎぃ～（やさしく小さく） */
      case 'creak': blip('sawtooth', 95, 72, 1.1, 0.05, 0, filt('bandpass', 420, 4, master)); break;
      /* バラスト水：しゃーっ */
      case 'squirt': noiseHit('bandpass', 1600, 0.8, 1.3, 0.12, 0, 900); break;
      /* 水を吸う：ごぼごぼ */
      case 'gurgle': for (var k = 0; k < 5; k++) blip('sine', U.rand(180, 260), U.rand(380, 520), 0.12, 0.08, k * 0.13); break;
      case 'pfft': noiseHit('lowpass', 900, 0.7, 0.25, 0.08); break;
      /* せき：ぽふっ */
      case 'cough': noiseHit('lowpass', 500, 0.9, 0.22, 0.16); blip('sine', 130, 80, 0.15, 0.08); break;
      /* 結果：大成功＝ドミソド、ふつう＝ドソ、いまいち＝ぽわん */
      case 'chime': {
        var n = v || 2, base = 784;
        if (n >= 3) { bell(base, 0.07, 0); bell(base * 1.26, 0.07, 0.16); bell(base * 1.5, 0.07, 0.32); bell(base * 2, 0.08, 0.5); }
        else if (n === 2) { bell(base, 0.07, 0); bell(base * 1.5, 0.07, 0.2); }
        else { bell(base * 0.75, 0.06, 0); bell(base * 0.67, 0.05, 0.25); }
        break;
      }
      case 'ding': bell(1046, 0.06, 0); bell(1318, 0.05, 0.12); break;
      case 'stamp': bell(1568, 0.05, 0); bell(2093, 0.04, 0.09); break;
      /* 空：ぽろん（さわるほど高く） */
      case 'skyNote': { var sc = [523, 587, 659, 784, 880, 1046, 1175, 1318, 1568, 1760]; bell(sc[Math.min(9, (v || 1) - 1)], 0.05, 0, U.rand(-0.5, 0.5)); break; }
      /* 花火：しゅるる → ぽん（こわくない、やわらかい音） */
      case 'whoosh': noiseHit('bandpass', 1200, 1.5, 1.3, 0.025, 0, 3000); break;
      case 'boom': { var fd2 = 0.6 + 0.4 * far(v || 1000); blip('sine', 110, 55, 0.5, 0.18 * fd2); noiseHit('lowpass', 900, 0.6, 0.6, 0.05 * fd2); for (var c = 0; c < 6; c++) noiseHit('highpass', 3000, 0.7, 0.05, 0.02, 0.15 + Math.random() * 0.6); break; }
      case 'splash': splash(d); break;
      case 'winch': winch(); break;
      case 'plop': plop(d); break;
      case 'gull': gull(0.07, U.rand(-0.5, 0.5)); break;
    }
  };

  /* ---------- 毎フレーム：つづく音の大きさ ---------- */
  A.update = function (s, dt) {
    if (!ctx || ctx.state !== 'running') return;
    tick += dt; lapT -= dt; gullT -= dt;
    var t = now();
    /* ちゃぷちゃぷ（ときどき） */
    if (lapT <= 0) {
      lapT = U.rand(0.5, 1.6) * (1 + s.dusk * 0.5);
      var a = U.rand(0.015, 0.04) * (1 - 0.4 * s.dusk);
      amb.lapF.frequency.setTargetAtTime(U.rand(450, 1100), t, 0.05);
      amb.lap.gain.setTargetAtTime(a, t, 0.08);
      amb.lap.gain.setTargetAtTime(0.004, t + U.rand(0.2, 0.45), 0.18);
    }
    /* 遠くのカモメ（昼間だけ） */
    if (gullT <= 0) {
      gullT = U.rand(7, 16);
      if (s.dusk < 0.6) gull(0.025 * (1 - s.dusk), U.rand(-0.8, 0.8));
    }
    if (tick < 0.1) return;
    tick = 0;
    var fd = far(s.dist);
    amb.sea.gain.setTargetAtTime(0.06 + 0.03 * Math.sin(t * 0.37) * Math.sin(t * 0.23), t, 0.5);
    amb.wind.gain.setTargetAtTime((0.025 + 0.015 * Math.sin(t * 0.17)) * (1 - 0.5 * s.dusk), t, 0.8);
    amb.windF.frequency.setTargetAtTime(330 + 90 * Math.sin(t * 0.11), t, 1);
    var e = U.clamp(s.engine, 0, 1);
    eng.out.gain.setTargetAtTime((0.05 + 0.13 * e) * fd * (s.engine > 0.001 || s.S < 1 ? 1 : 0), t, 0.4);
    eng.o1.frequency.setTargetAtTime(44 + 14 * e, t, 0.6);
    eng.o2.frequency.setTargetAtTime((44 + 14 * e) * 1.5, t, 0.6);
    eng.lfo.frequency.setTargetAtTime(5.5 + 4 * e, t, 0.6);
    eng.churn.gain.setTargetAtTime(0.2 * U.clamp(s.churn, 0, 1) * fd, t, 0.3);
  };
})(window);
