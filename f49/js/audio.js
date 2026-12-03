/* からくり時計台 — 音（WebAudio で合成。外部の音声ファイルは使わない）
   鐘（鐘の倍音で作る）・ラッパ・小太鼓・針が進むカチッ・歯車・扉・鳩のはばたき・広場の空気。 */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U;
  var A = KT.audio = { ctx: null };
  var c, master, rev, revIn, noiseBuf, paused = false;
  var bufs = {}, queue = [], amb = {};
  var NOTEF = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  A.unlock = function () {
    try {
      if (!A.ctx) {
        var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
        A.ctx = c = new AC(); setup();
      }
      if (c.state === 'suspended' && !paused) c.resume();
    } catch (e) { /* 音が出なくても遊べる */ }
  };
  A.pause = function (p) {
    paused = p; if (!c) return;
    try { if (p) c.suspend(); else c.resume(); } catch (e) { }
  };

  function setup() {
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
    comp.connect(c.destination);
    master = c.createGain(); master.gain.value = 0.85; master.connect(comp);
    A._out = comp;
    /* 広場の響き（合成した残響） */
    rev = c.createConvolver();
    var len = Math.round(c.sampleRate * 2.6), ib = c.createBuffer(2, len, c.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = ib.getChannelData(ch);
      for (var i = 0; i < len; i++) {
        var tt = i / c.sampleRate;
        d[i] = (Math.random() * 2 - 1) * Math.exp(-tt * 2.4) * (tt < 0.012 ? tt / 0.012 : 1) * 0.5;
      }
    }
    rev.buffer = ib;
    revIn = c.createGain(); revIn.gain.value = 0.32;
    revIn.connect(rev); rev.connect(master);
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), dd = b.getChannelData(0);
    for (i = 0; i < n; i++) dd[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    /* 鐘の音は、少しずつ作る（1フレームに1つ） */
    for (i = 0; i < 6; i++) queue.push(['n' + i, NOTEF[i], 2.8, 1]);
    queue.push(['bass', 130.81, 3.2, 1.25]);
    queue.push(['big', 196.0, 9.0, 2.2]);
    ambience();
  }

  /* 鐘の音（倍音：ハム・プライム・短3度・5度・ナミナル…） */
  var PARTS = [[0.5, 0.42, 1.6], [1.0, 0.9, 1.0], [1.19, 0.42, 0.7], [1.5, 0.25, 0.55], [2.0, 0.55, 0.45], [2.51, 0.22, 0.28], [3.0, 0.16, 0.2], [4.07, 0.1, 0.13], [5.4, 0.06, 0.08]];
  function makeBell(f, dur, dk) {
    var sr = c.sampleRate, n = Math.round(sr * dur), b = c.createBuffer(1, n, sr), d = b.getChannelData(0);
    var scale = Math.pow(523 / f, 0.35) * dk * 2.2, i, k;
    for (k = 0; k < PARTS.length; k++) {
      var p = PARTS[k], fr = f * p[0] * (1 + (Math.random() - 0.5) * 0.002), w = 2 * Math.PI * fr / sr, amp = p[1];
      var tau = p[2] * scale, beat = 0.6 + Math.random() * 1.2;
      if (fr > sr * 0.45) continue;
      var c1 = Math.cos(w), s1 = Math.sin(w), x = 0, y = 1;   /* 回転で sin を作る */
      for (i = 0; i < n; i++) {
        var tt = i / sr, nx = x * c1 + y * s1; y = y * c1 - x * s1; x = nx;
        d[i] += x * amp * Math.exp(-tt / tau) * (1 + 0.08 * Math.sin(tt * beat * 6.28));
      }
    }
    /* 打った瞬間のカン */
    var nn = Math.round(sr * 0.02);
    for (i = 0; i < nn; i++) d[i] += (Math.random() * 2 - 1) * 0.25 * (1 - i / nn) * (1 - i / nn);
    var mx = 0;
    for (i = 0; i < n; i++) mx = Math.max(mx, Math.abs(d[i]));
    for (i = 0; i < n; i++) { d[i] /= mx; if (i < 24) d[i] *= i / 24; }
    return b;
  }

  /* 逆再生の鐘（巻き戻しのからくり用） */
  function reverse(b) {
    var n = b.length, r = c.createBuffer(1, n, b.sampleRate), s0 = b.getChannelData(0), d = r.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = s0[n - 1 - i];
    return r;
  }
  function pan(node, p) {
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = p; node.connect(s); return s; }
    return node;
  }
  function out(node, p, wet) {
    var o = pan(node, p || 0);
    o.connect(master);
    if (wet) { var w = c.createGain(); w.gain.value = wet; o.connect(w); w.connect(revIn); }
  }
  function play(name, rate, vol, p, wet, when) {
    var b = bufs[name]; if (!b) return;
    var s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate || 1;
    var gn = c.createGain(); gn.gain.value = vol;
    s.connect(gn); out(gn, p, wet === undefined ? 0.6 : wet);
    s.start(when || c.currentTime);
  }
  function noise(dur, type, f, q, vol, p, when, wet) {
    var t0 = when || c.currentTime;
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || 0.7;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.01, dur * 0.2));
    gn.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    s.connect(fl); fl.connect(gn); out(gn, p, wet);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
    return { f: fl, g: gn };
  }
  function tone(type, f0, f1, dur, vol, p, when, wet) {
    var t0 = when || c.currentTime;
    var o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.006);
    gn.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    o.connect(gn); out(gn, p, wet); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  /* ---------- 広場の空気 ---------- */
  function ambience() {
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 0.3;
    amb.wind = c.createGain(); amb.wind.gain.value = 0.0;
    s.connect(lp); lp.connect(amb.wind); amb.wind.connect(master); s.start();
    amb.windF = lp;
    var s2 = c.createBufferSource(); s2.buffer = noiseBuf; s2.loop = true; s2.playbackRate.value = 0.8;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.5;
    amb.town = c.createGain(); amb.town.gain.value = 0.0;
    s2.connect(bp); bp.connect(amb.town); amb.town.connect(master); s2.start(0, 0.7);
    amb.nextBird = 2; amb.nextCoo = 5;
  }
  /* 小鳥（昼：すずめ／夕方：くろうたどりの口笛） */
  function chirp(evening) {
    var t0 = c.currentTime + 0.02, p = Math.random() * 1.6 - 0.8, i;
    if (!evening) {
      var n = 2 + Math.floor(Math.random() * 4);
      for (i = 0; i < n; i++) tone('sine', 3800 + Math.random() * 900, 2900 + Math.random() * 600, 0.07, 0.012, p, t0 + i * 0.13, 0.3);
    } else {
      var f = 1500 + Math.random() * 600, m = 3 + Math.floor(Math.random() * 3);
      for (i = 0; i < m; i++) {
        var f2 = f * (0.85 + Math.random() * 0.5);
        tone('sine', f2, f2 * (0.8 + Math.random() * 0.5), 0.22, 0.011, p, t0 + i * 0.26, 0.5);
      }
    }
  }
  /* 鳩の声「クルックー」 */
  function coo(p) {
    var t0 = c.currentTime + 0.02;
    var o = c.createOscillator(); o.type = 'sine';
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    var gn = c.createGain(); gn.gain.value = 0;
    o.connect(lp); lp.connect(gn); out(gn, p, 0.3);
    var seg = [[0, 0.32, 470, 420], [0.38, 0.12, 430, 410], [0.52, 0.12, 430, 410], [0.7, 0.45, 460, 380]];
    for (var i = 0; i < seg.length; i++) {
      var s = seg[i], ts = t0 + s[0];
      o.frequency.setValueAtTime(s[2], ts); o.frequency.linearRampToValueAtTime(s[3], ts + s[1]);
      gn.gain.setValueAtTime(0, ts); gn.gain.linearRampToValueAtTime(0.03, ts + 0.04); gn.gain.linearRampToValueAtTime(0.0, ts + s[1]);
    }
    o.start(t0); o.stop(t0 + 1.3);
  }

  A.update = function (dt, GM) {
    if (!c || c.state !== 'running') return;
    if (queue.length) { var q = queue.shift(); bufs[q[0]] = makeBell(q[1], q[2], q[3]); bufs['r' + q[0]] = reverse(bufs[q[0]]); }
    var now = c.currentTime, t = GM.t, S = GM.S;
    amb.wind.gain.setTargetAtTime(0.022 + 0.012 * Math.sin(t * 0.31) * Math.sin(t * 0.11 + 1), now, 0.6);
    amb.windF.frequency.setTargetAtTime(340 + 120 * Math.sin(t * 0.23), now, 0.8);
    amb.town.gain.setTargetAtTime(0.010 * (1 - 0.4 * U.sat(S - 1)), now, 1.0);
    if (GM.phase !== 'show') {
      amb.nextBird -= dt;
      if (amb.nextBird <= 0) { if (S < 2.4) chirp(S > 1.2); else if (Math.random() < 0.35) owl(); amb.nextBird = 3 + Math.random() * 6; }
      amb.nextCoo -= dt;
      if (amb.nextCoo <= 0) { if (KT.birds && KT.birds.perched() > 0) coo(Math.random() * 0.8 - 0.4); amb.nextCoo = 7 + Math.random() * 9; }
    }
  };

  /* 夜：ふくろう「ホー、ホー」 */
  function owl() {
    var t0 = c.currentTime + 0.05, p = Math.random() * 1.2 - 0.6;
    tone('sine', 400, 370, 0.45, 0.02, p, t0, 0.6);
    tone('sine', 410, 360, 0.7, 0.022, p, t0 + 0.7, 0.6);
  }

  /* ---------- からくりの音 ---------- */
  /* 針が5分進む：カチッ＋歯車のうなり */
  A.tick = function (byTap) {
    if (!c) return;
    var t0 = c.currentTime + 0.01, v = byTap ? 1.5 : 0.8;
    noise(0.02, 'highpass', 2800, 0.7, 0.09 * v, 0.05, t0, 0.2);
    tone('triangle', 2100, 1900, 0.04, 0.05 * v, 0.05, t0, 0.2);
    var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(48, t0); o.frequency.linearRampToValueAtTime(62, t0 + 0.6);
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 340; bp.Q.value = 1.2;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(0.05 * v, t0 + 0.08); gn.gain.linearRampToValueAtTime(0.0, t0 + 0.7);
    o.connect(bp); bp.connect(gn); out(gn, 0, 0.15); o.start(t0); o.stop(t0 + 0.75);
    for (var i = 1; i < 6; i++) noise(0.012, 'highpass', 3500, 0.7, 0.03 * v, 0.05, t0 + 0.1 * i, 0.1);
    noise(0.04, 'bandpass', 900, 1.5, 0.07 * v, 0.05, t0 + 0.68, 0.3);
  };
  A.chime = function (n, vol, rate) { if (!c) return; play('n' + n, rate || 1, 0.22 * (vol || 1), n < 3 ? -0.4 : 0.4, 0.7); };
  A.ev = function (e, o) {
    if (!c || c.state !== 'running') return;
    o = o || {};
    var t0 = c.currentTime + 0.01, r = o.rate || 1, pre = o.rev ? 'r' : '';
    var wr = o.wob ? 1 + (Math.random() - 0.5) * 0.1 : 1;
    switch (e.k) {
      case 'note': play(pre + 'n' + e.n, r * wr, 0.36 * e.v, e.n < 3 ? -0.35 : 0.35, 0.65); break;
      case 'bass': play(pre + 'bass', e.f / 130.81 * r, 0.24 * e.v, 0, 0.6); break;
      case 'big': play(pre + 'big', 1, 0.62, 0, 0.9); noise(0.03, 'highpass', 1800, 0.7, 0.06, 0, t0, 0.5); break;
      case 'drum':
        noise(0.12, 'bandpass', 1700, 0.8, 0.07 * e.v, -0.1, t0, 0.25);
        tone('sine', 150 * r, 80 * r, 0.12, 0.08 * e.v, -0.1, t0, 0.2);
        break;
      case 'tr': trumpet(e.f.map(function (f) { return f * r * wr; }), e.d / Math.max(0.5, r), t0, o.mute); break;
      case 'clunk':
        tone('sine', 140, 60, 0.35, 0.16, 0, t0, 0.5);
        noise(0.18, 'lowpass', 700, 0.8, 0.12, 0, t0, 0.5);
        noise(0.05, 'highpass', 2500, 0.7, 0.05, 0, t0 + 0.02, 0.3);
        break;
      case 'door': door(e.v || 1, t0); break;
      case 'slide':
        noise(1.1, 'lowpass', 420, 0.9, 0.05, 0, t0, 0.3);
        for (var i = 0; i < 12; i++) noise(0.015, 'bandpass', 1500, 2, 0.025, 0, t0 + i * 0.085, 0.2);
        break;
      case 'birds':
        for (var k = 0; k < 7; k++) flutter(t0 + k * 0.12 + Math.random() * 0.1, Math.random() * 1.6 - 0.8);
        break;
    }
  };
  function trumpet(fs, dur, t0, mute) {
    for (var v = 0; v < fs.length; v++) {
      var f = fs[v];
      var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      var o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = f * 1.002;
      var vib = c.createOscillator(); vib.frequency.value = 5.4; var vg = c.createGain(); vg.gain.value = 0;
      vg.gain.setValueAtTime(0, t0); vg.gain.linearRampToValueAtTime(f * 0.005, t0 + Math.min(0.3, dur));
      vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.5;
      lp.frequency.setValueAtTime(700, t0); lp.frequency.linearRampToValueAtTime(3200, t0 + 0.04); lp.frequency.setTargetAtTime(1900, t0 + 0.05, 0.12);
      if (mute) lp.frequency.setTargetAtTime(650, t0 + 0.01, 0.02);
      var gn = c.createGain(), vol = (v ? 0.1 : 0.14) * (mute ? 0.6 : 1);
      gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.03); gn.gain.setValueAtTime(vol * 0.85, t0 + Math.max(0.05, dur - 0.06));
      gn.gain.linearRampToValueAtTime(0, t0 + dur + 0.05);
      var mix = c.createGain(); mix.gain.value = 0.5;
      o.connect(lp); o2.connect(mix); mix.connect(lp); lp.connect(gn); out(gn, v ? -0.25 : 0.25, 0.5);
      o.start(t0); o2.start(t0); vib.start(t0); o.stop(t0 + dur + 0.1); o2.stop(t0 + dur + 0.1); vib.stop(t0 + dur + 0.1);
    }
  }
  function door(v, t0) {
    var o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(60, t0); o.frequency.linearRampToValueAtTime(95, t0 + 0.5); o.frequency.linearRampToValueAtTime(75, t0 + 0.9);
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 5;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(0.025 * v, t0 + 0.1);
    gn.gain.linearRampToValueAtTime(0.012 * v, t0 + 0.6); gn.gain.linearRampToValueAtTime(0, t0 + 0.95);
    o.connect(bp); bp.connect(gn); out(gn, 0, 0.4); o.start(t0); o.stop(t0 + 1);
    noise(0.12, 'lowpass', 300, 0.8, 0.09 * v, 0, t0 + 1.0, 0.4);
  }
  function flutter(t0, p) {
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100 + Math.random() * 500; bp.Q.value = 0.8;
    var gn = c.createGain(); gn.gain.value = 0;
    var n = 10 + Math.floor(Math.random() * 6), r = 11 + Math.random() * 5;
    for (var i = 0; i < n; i++) {
      var ts = t0 + i / r, a = 0.05 * (1 - i / n);
      gn.gain.setValueAtTime(0, ts); gn.gain.linearRampToValueAtTime(a, ts + 0.015); gn.gain.linearRampToValueAtTime(0, ts + 0.06);
    }
    s.connect(bp); bp.connect(gn); out(gn, p, 0.3); s.start(t0, Math.random()); s.stop(t0 + n / r + 0.1);
  }

  /* ---------- 遊びの効果音（やさしい音だけ） ---------- */
  var whirrN = null;
  A.whirr = function (on, k) {
    if (!c || c.state !== 'running') return;
    var now = c.currentTime;
    if (on && !whirrN) {
      var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 60;
      var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 2;
      var gn = c.createGain(); gn.gain.value = 0;
      o.connect(bp); bp.connect(gn); out(gn, 0, 0.1); o.start();
      whirrN = { o: o, g: gn, f: bp };
    }
    if (whirrN) {
      if (on) {
        k = k || 0.3;
        whirrN.o.frequency.setTargetAtTime(50 + 90 * k, now, 0.1);
        whirrN.f.frequency.setTargetAtTime(400 + 700 * k, now, 0.1);
        whirrN.g.gain.setTargetAtTime(0.035 + 0.02 * k, now, 0.08);
        if (Math.random() < 0.25) noise(0.012, 'highpass', 3000, 0.7, 0.025, 0.05, now, 0.1);
      } else {
        whirrN.g.gain.setTargetAtTime(0, now, 0.06);
        var w = whirrN; whirrN = null;
        setTimeout(function () { try { w.o.stop(); } catch (e) { } }, 400);
      }
    }
  };
  function knock(t0, v, p) {
    noise(0.05, 'bandpass', 900, 3, 0.12 * v, p || 0, t0, 0.3);
    tone('sine', 240, 150, 0.08, 0.1 * v, p || 0, t0, 0.2);
  }
  function boing(t0, f0, f1, dur, vol) {
    var o = c.createOscillator(); o.type = 'sine';
    var lfo = c.createOscillator(); lfo.frequency.value = 14; var lg = c.createGain(); lg.gain.value = f0 * 0.15;
    lfo.connect(lg); lg.connect(o.frequency);
    o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.4); o.frequency.exponentialRampToValueAtTime(f0 * 0.8, t0 + dur);
    lg.gain.setValueAtTime(f0 * 0.15, t0); lg.gain.linearRampToValueAtTime(0, t0 + dur);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    o.connect(gn); out(gn, 0, 0.3); o.start(t0); lfo.start(t0); o.stop(t0 + dur + 0.05); lfo.stop(t0 + dur + 0.05);
  }
  function bark(t0, p) {
    for (var i = 0; i < 2; i++) {
      var ts = t0 + i * 0.2;
      var o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(520, ts); o.frequency.exponentialRampToValueAtTime(300, ts + 0.1);
      var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.5;
      var gn = c.createGain(); gn.gain.setValueAtTime(0, ts); gn.gain.linearRampToValueAtTime(0.06, ts + 0.012); gn.gain.exponentialRampToValueAtTime(0.0005, ts + 0.13);
      o.connect(bp); bp.connect(gn); out(gn, p, 0.3); o.start(ts); o.stop(ts + 0.15);
      noise(0.06, 'bandpass', 1400, 1, 0.03, p, ts, 0.2);
    }
  }
  A.sfx = function (name, v) {
    if (!c || c.state !== 'running') return;
    var t0 = c.currentTime + 0.01, i;
    switch (name) {
      case 'whoosh': noise(0.35, 'bandpass', 900, 0.8, 0.05, -0.3, t0, 0.2); tone('sine', 500, 900, 0.3, 0.02, -0.3, t0, 0.2); break;
      case 'clack': noise(0.03, 'highpass', 2500, 0.7, 0.09, 0, t0, 0.3); tone('triangle', v === 'B' ? 700 : v === 'S' ? 1100 : 900, 600, 0.08, 0.06, 0, t0, 0.3);
        play('n' + (v === 'B' ? 0 : v === 'S' ? 2 : 4), 2, 0.12, 0, 0.5); break;
      case 'plop': tone('sine', 300, 520, 0.12, 0.06, -0.5, t0, 0.2); noise(0.03, 'lowpass', 900, 0.8, 0.05, -0.5, t0, 0.1); break;
      case 'rattle': for (i = 0; i < 4; i++) noise(0.03, 'bandpass', 1400 + i * 200, 2, 0.05, 0, t0 + i * 0.06, 0.2); break;
      case 'ratchet': for (i = 0; i < 3; i++) noise(0.018, 'highpass', 2600, 0.7, 0.07, 0.1, t0 + i * 0.05, 0.15);
        tone('triangle', 900 + (v || 1) * 90, 1000 + (v || 1) * 90, 0.06, 0.04, 0.1, t0 + 0.15, 0.2); break;
      case 'boing': boing(t0, 180, 620, 0.9, 0.13); noise(0.08, 'highpass', 2000, 0.7, 0.05, 0, t0, 0.3); break;
      case 'clank': noise(0.08, 'bandpass', 1600, 3, 0.09, 0, t0, 0.4); tone('triangle', 820, 760, 0.3, 0.05, 0, t0, 0.5); break;
      case 'bounce': boing(t0, 260, 420, 0.25, 0.06 * (v || 1)); break;
      case 'clunkSoft': tone('sine', 180, 120, 0.15, 0.08 * (v || 1), 0, t0, 0.3); noise(0.04, 'bandpass', 1200, 2, 0.05 * (v || 1), 0, t0, 0.3); break;
      case 'hop': boing(t0, 300, 900, 0.5, 0.07); break;
      case 'puff': noise(0.45, 'lowpass', 900, 0.6, 0.06, 0, t0, 0.3); tone('sine', 200, 140, 0.2, 0.04, 0, t0, 0.2); break;
      case 'stall': tone('sine', 300, 160, 0.4, 0.06, 0, t0, 0.3); noise(0.6, 'lowpass', 800, 0.6, 0.06, 0, t0 + 0.15, 0.3); break;
      case 'wind-down': for (i = 0; i < 6; i++) tone('sine', 700 - i * 80, 650 - i * 80, 0.18, 0.03, 0, t0 + i * (0.12 + i * 0.05), 0.4); break;
      case 'tilt': tone('triangle', 300, 220, 0.3, 0.06, 0, t0, 0.3); noise(0.15, 'bandpass', 700, 1.5, 0.08, 0, t0, 0.3); break;
      case 'fixed': noise(0.02, 'highpass', 3000, 0.7, 0.08, 0, t0, 0.3); play('n2', 1, 0.2, 0, 0.6, t0 + 0.05); play('n4', 1, 0.2, 0, 0.6, t0 + 0.17); play('n5', 1, 0.22, 0, 0.6, t0 + 0.29); break;
      case 'knock': knock(t0, v || 1, 0); knock(t0 + 0.13, (v || 1) * 0.8, 0); break;
      case 'turn': tone('sine', 400, 900, 0.18, 0.05, 0, t0, 0.3); play('n5', 1.5, 0.12, 0, 0.5, t0 + 0.12); break;
      case 'boop': tone('sine', 500 + Math.random() * 200, 800, 0.12, 0.05, 0, t0, 0.2); break;
      case 'recall': for (i = 0; i < 3; i++) tone('sine', 700 - i * 120, 500 - i * 100, 0.12, 0.04, -0.4, t0 + i * 0.1, 0.2); break;
      case 'click': noise(0.012, 'highpass', 3200, 0.7, 0.05, 0.05, t0, 0.1); break;
      case 'ding': play('n5', 1, 0.14, 0.2, 0.6); break;
      case 'bigbell': play('big', 1, 0.45, 0, 0.9); break;
      case 'cool': noise(0.5, 'bandpass', 1500, 0.6, 0.05, 0, t0, 0.2); break;
      case 'overheat': noise(1.2, 'highpass', 1800, 0.5, 0.05, 0, t0, 0.3); tone('sine', 520, 300, 0.6, 0.04, 0, t0 + 0.1, 0.3); break;
      case 'dizzy': for (i = 0; i < 8; i++) tone('sine', 900 - i * 60 + (i & 1) * 120, 850 - i * 60, 0.12, 0.035, (i & 1) ? -0.5 : 0.5, t0 + i * 0.1, 0.3); break;
      case 'great': for (i = 0; i < 6; i++) play('n' + i, 1, 0.2, (i - 2.5) * 0.15, 0.7, t0 + i * 0.07); for (i = 0; i < 6; i++) play('n' + (5 - i), 2, 0.1, 0, 0.7, t0 + 0.5 + i * 0.07); noise(0.3, 'highpass', 4000, 0.7, 0.04, 0, t0, 0.4); break;
      case 'wah': trumpet([392, 466], 0.25, t0); trumpet([370, 440], 0.6, t0 + 0.28); break;
      case 'medal': play('n3', 2, 0.1, 0, 0.6, t0); play('n5', 2, 0.1, 0, 0.6, t0 + 0.09); break;
      case 'creak': door(0.5, t0); break;
      case 'yawn': tone('sine', 350, 500, 0.4, 0.03, 0, t0, 0.3); tone('sine', 500, 260, 0.7, 0.03, 0, t0 + 0.4, 0.3); break;
      case 'bark': bark(t0, (Math.random() - 0.5) * 0.6); break;
      case 'pop': tone('sine', 300, 900, 0.08, 0.07, 0, t0, 0.2); break;
      case 'question': tone('sine', 500, 520, 0.12, 0.05, 0, t0, 0.3); tone('sine', 560, 820, 0.22, 0.05, 0, t0 + 0.16, 0.3); break;
      case 'oops-tr': trumpet([392, 415], 0.3, t0); trumpet([370, 392], 0.5, t0 + 0.32); break;
      case 'scurry': for (i = 0; i < 12; i++) noise(0.02, 'bandpass', 1800 + (i % 3) * 300, 2, 0.04, (i & 1) ? -0.3 : 0.3, t0 + i * 0.07, 0.1); break;
      case 'bonk': boing(t0, 150, 300, 0.5, 0.12); noise(0.06, 'lowpass', 600, 0.8, 0.1, 0, t0, 0.3); break;
      case 'twinkle': for (i = 0; i < 8; i++) play('n' + [0, 2, 4, 5, 3, 5, 4, 5][i], 2, 0.1, (i & 1) ? -0.4 : 0.4, 0.8, t0 + i * 0.09); play('big', 1, 0.3, 0, 0.9, t0); break;
      case 'sparkle': for (i = 0; i < 5; i++) play('n' + (1 + Math.floor(Math.random() * 5)), 2, 0.07, (Math.random() - 0.5), 0.8, t0 + i * 0.06); break;
    }
  };
})(window);
