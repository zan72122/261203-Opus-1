/* 製氷 — 音（WebAudio で合成）
 * 機械の低いうなり・ファンの風・泡立ての泡・冷気の吹き出し・氷のピキピキ・湯気・クレーン・できあがりの鈴の音
 */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U;
  var A = SEI.audio = { ok: false };
  var ac, master, dry, rev, white, brown, fanG, fanF, humG, airG, motorG, motorO;
  var bubT = 0, crkT = 0, pingT = 0, dripT = 3, chainT = 0, ambT = 4;
  /* C のペンタトニック（高いところ） */
  var NOTES = [1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093, 2349.3, 2637, 3136];

  function noiseBuf(sec, kind) {
    var n = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } else d[i] = w;
    }
    return b;
  }
  function makeIR(sec) {
    var sr = ac.sampleRate, n = (sr * sec) | 0, b = ac.createBuffer(2, n, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), lp = 0;
      for (var i = 0; i < n; i++) {
        var t = i / sr, cut = 0.5 * Math.exp(-t * 2) + 0.08;
        lp += (Math.random() * 2 - 1 - lp) * cut;
        d[i] = lp * Math.exp(-t * 3.2) * (t < 0.008 ? t / 0.008 : 1) * 1.4;
      }
    }
    return b;
  }
  function loop(buf, filt, f, q, gain) {
    var s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
    var fl = ac.createBiquadFilter(); fl.type = filt; fl.frequency.value = f; fl.Q.value = q;
    var gg = ac.createGain(); gg.gain.value = gain;
    s.connect(fl); fl.connect(gg); gg.connect(master);
    s.start();
    return { g: gg, f: fl };
  }

  A.unlock = function () {
    if (A.ok) { if (ac.state !== 'running') { try { ac.resume(); } catch (e) {} } return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 1.5;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      master.connect(comp); comp.connect(ac.destination);
      /* 確認用：出力の大きさを測る */
      A.an = ac.createAnalyser(); A.an.fftSize = 2048; comp.connect(A.an);
      var conv = ac.createConvolver(); conv.buffer = makeIR(1.8);
      rev = ac.createGain(); rev.gain.value = 1;
      var revOut = ac.createGain(); revOut.gain.value = 0.35;
      rev.connect(conv); conv.connect(revOut); revOut.connect(master);
      dry = ac.createGain(); dry.gain.value = 1; dry.connect(master);
      white = noiseBuf(2, 'white'); brown = noiseBuf(4, 'brown');
      /* 部屋の空気と機械のうなり */
      airG = loop(brown, 'lowpass', 380, 0.5, 0.05).g;
      var fan = loop(white, 'bandpass', 520, 0.6, 0.01); fanG = fan.g; fanF = fan.f;
      humG = ac.createGain(); humG.gain.value = 0.016;
      var hf = ac.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 200;
      [49, 98.3].forEach(function (f, i) { var o = ac.createOscillator(); o.type = i ? 'triangle' : 'sawtooth'; o.frequency.value = f; o.connect(hf); o.start(); });
      hf.connect(humG); humG.connect(master);
      /* クレーンのモーター（ふだんは無音） */
      motorG = ac.createGain(); motorG.gain.value = 0;
      var mf = ac.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 340;
      motorO = ac.createOscillator(); motorO.type = 'sawtooth'; motorO.frequency.value = 68;
      var mo2 = ac.createOscillator(); mo2.type = 'square'; mo2.frequency.value = 136.5;
      var m2g = ac.createGain(); m2g.gain.value = 0.3;
      motorO.connect(mf); mo2.connect(m2g); m2g.connect(mf); mf.connect(motorG); motorG.connect(master);
      motorO.start(); mo2.start();
      A.ok = true;
    } catch (e) { A.ok = false; }
  };
  A.level = function () {
    if (!A.an) return null;
    var b = new Float32Array(A.an.fftSize), pk = 0, s2 = 0;
    A.an.getFloatTimeDomainData(b);
    for (var i = 0; i < b.length; i++) { var v = Math.abs(b[i]); if (v > pk) pk = v; s2 += v * v; }
    return { peak: pk, rms: Math.sqrt(s2 / b.length), state: ac.state };
  };
  A.pause = function (hidden) {
    if (!A.ok) return;
    try { if (hidden) ac.suspend(); else ac.resume(); } catch (e) {}
  };

  /* ---------- 音の部品 ---------- */
  function env(gn, t, a, peak, dec) {
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(peak, t + a);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function noiseHit(t, type, f, q, peak, a, dec, toRev, f2) {
    var s = ac.createBufferSource(); s.buffer = white;
    var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + dec);
    var gn = ac.createGain(); env(gn, t, a, peak, dec);
    s.connect(fl); fl.connect(gn); gn.connect(dry); if (toRev) gn.connect(rev);
    s.start(t, Math.random() * 1.5); s.stop(t + a + dec + 0.05);
  }
  function tone(t, f, peak, a, dec, type, toRev, f2) {
    var o = ac.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + dec * 0.6);
    var gn = ac.createGain(); env(gn, t, a, peak, dec);
    o.connect(gn); gn.connect(dry); if (toRev) gn.connect(rev);
    o.start(t); o.stop(t + a + dec + 0.05);
  }
  /* 鈴（すんだ金属の音：倍音が少しずれる） */
  function bell(t, f, peak, dec) {
    tone(t, f, peak, 0.003, dec, 'sine', true);
    if (f * 2.76 < 16000) tone(t, f * 2.76, peak * 0.35, 0.002, dec * 0.45, 'sine', true);
    if (f * 5.4 < 16000) tone(t, f * 5.4, peak * 0.12, 0.001, dec * 0.2, 'sine', true);
  }
  function bubble(t, peak) {
    var f0 = 300 + Math.random() * 500;
    tone(t, f0, peak, 0.004, 0.06 + Math.random() * 0.05, 'sine', false, f0 * (1.8 + Math.random()));
  }
  function crackle(t, peak) { noiseHit(t, 'highpass', 2600 + Math.random() * 3000, 0.7, peak, 0.001, 0.004 + Math.random() * 0.01, Math.random() < 0.3); }
  function drip(t, peak) { var f = 1300 + Math.random() * 900; tone(t, f, peak, 0.002, 0.09, 'sine', true, f * 0.55); }
  function clank(t, peak) {
    [233, 611, 1297, 2210, 3170].forEach(function (f, i) { tone(t, f * (0.98 + Math.random() * 0.04), peak / (1 + i * 0.7), 0.002, 0.5 / (1 + i * 0.3), 'sine', true); });
    noiseHit(t, 'bandpass', 2500, 1.2, peak * 0.6, 0.001, 0.05, true);
  }
  function whoosh(t, peak, dur) {
    noiseHit(t, 'bandpass', 2600, 0.7, peak, 0.08, dur, true, 420);
    noiseHit(t, 'lowpass', 500, 0.5, peak * 0.8, 0.12, dur * 1.2, false);
  }
  function pad(t, notes, peak, att, hold, rel) {
    notes.forEach(function (f, i) {
      var o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      var o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 1.003;
      var gn = ac.createGain();
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.linearRampToValueAtTime(peak, t + att + i * 0.15);
      gn.gain.setValueAtTime(peak, t + att + hold);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + att + hold + rel);
      o.connect(gn); o2.connect(gn); gn.connect(rev); gn.connect(dry);
      o.start(t); o2.start(t); o.stop(t + att + hold + rel + 0.1); o2.stop(t + att + hold + rel + 0.1);
    });
  }

  /* ---------- 毎フレーム ---------- */
  A.update = function (dt, G) {
    if (!A.ok || ac.state !== 'running') return;
    var now = ac.currentTime, i, k;
    /* ファン：速さで風の音を変える */
    var fk = U.sat((G.fan - 1) / 12);
    fanG.gain.setTargetAtTime(0.008 + 0.05 * fk, now, 0.3);
    fanF.frequency.setTargetAtTime(420 + 700 * fk, now, 0.4);
    airG.gain.setTargetAtTime(0.04 + 0.04 * U.sat(G.cold), now, 0.6);
    /* 泡立て（管が水の中にある間） */
    if (G.tube < 0.9 && (G.phase === 'idle' || G.phase === 'freeze')) {
      bubT -= dt;
      while (bubT <= 0) { bubT += 0.05 + Math.random() * 0.16; bubble(now + Math.random() * 0.03, 0.012 + Math.random() * 0.02 * (1 - G.tube)); }
    }
    /* 凍っていく：ピキピキ、ときどきすんだ音 */
    if (G.phase === 'freeze') {
      var rate = 4 + 10 * U.sat(G.boost / 1.5);
      crkT -= dt;
      while (crkT <= 0) { crkT += (0.3 + Math.random()) / rate; crackle(now + Math.random() * 0.02, 0.025 + Math.random() * 0.045); }
      pingT -= dt;
      if (pingT <= 0) { pingT = 1.2 + Math.random() * 2.4; bell(now, NOTES[(Math.random() * NOTES.length) | 0] * 1.5, 0.012, 0.5); }
    }
    /* クレーンのモーター */
    var mot = G.phase === 'lift' ? U.sstep(0, 0.3, G.pt) * (1 - U.sstep(3.0, 3.6, G.pt)) : 0;
    motorG.gain.setTargetAtTime(0.05 * mot, now, 0.08);
    motorO.frequency.setTargetAtTime(62 + 14 * mot, now, 0.3);
    if (mot > 0.2) {
      chainT -= dt;
      while (chainT <= 0) { chainT += 0.06 + Math.random() * 0.08; noiseHit(now + Math.random() * 0.02, 'bandpass', 3200 + Math.random() * 1500, 2, 0.02 + Math.random() * 0.02, 0.001, 0.02, true); }
    }
    /* 余韻：ときどき、とけた水のしずく */
    if (G.phase === 'after' || G.phase === 'lift') {
      dripT -= dt;
      if (dripT <= 0) { dripT = 1.8 + Math.random() * 3.5; drip(now, 0.02 + Math.random() * 0.015); }
      ambT -= dt;
      if (ambT <= 0 && G.phase === 'after') { ambT = 4 + Math.random() * 5; bell(now, NOTES[(Math.random() * 5 + 3) | 0], 0.008, 1.2); }
    }
    /* できごと */
    for (i = 0; i < G.ev.length; i++) {
      var ev = G.ev[i];
      if (ev.type === 'start') { whoosh(now, 0.16, 1.6); noiseHit(now, 'lowpass', 160, 0.7, 0.08, 0.3, 1.4, false); }
      else if (ev.type === 'surge') { whoosh(now + 0.01, 0.12, 1.0); for (k = 0; k < 4; k++) crackle(now + 0.1 + Math.random() * 0.4, 0.05); }
      else if (ev.type === 'puff') { whoosh(now, 0.07, 0.6); }
      else if (ev.type === 'frozen') { [0, 2, 4, 5].forEach(function (n, j) { bell(now + j * 0.13, NOTES[n], 0.045, 1.6); }); }
      else if (ev.type === 'release') { noiseHit(now, 'highpass', 3000, 0.5, 0.07, 0.15, 1.5, true); for (k = 0; k < 4; k++) drip(now + 0.3 + Math.random() * 1.2, 0.025); }
      else if (ev.type === 'lift') { clank(now, 0.07); }
      else if (ev.type === 'reveal') {
        pad(now, [523.25, 783.99, 1318.51, 1975.5], 0.022, 1.4, 2.2, 3.5);
        [5, 7, 6, 8].forEach(function (n, j) { bell(now + 0.25 + j * 0.22, NOTES[n], 0.035, 2.0); });
      }
      else if (ev.type === 'sparkle') {
        var base = (Math.random() * 3) | 0;
        for (k = 0; k < 3; k++) bell(now + k * 0.09, NOTES[base + k * 2], 0.03, 1.2);
      }
    }
  };
})(window);
