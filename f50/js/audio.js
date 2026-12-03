/* 製氷 — 音（WebAudio で合成）
 * 機械の低いうなり・ファンの風・泡立ての泡・冷気の吹き出し・氷のピキピキ・湯気・クレーン・できあがりの鈴の音
 */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U;
  var A = SEI.audio = { ok: false };
  var ac, master, dry, rev, white, brown, fanG, fanF, humG, airG, motorG, motorO;
  var pourG, pourF, drainG, spillG, snowG;
  var bubT = 0, crkT = 0, pingT = 0, dripT = 3, chainT = 0, ambT = 4, pourT = 0, gurT = 0, spillT2 = 0, snowT = 0;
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
      /* 水の音（蛇口・排水・あふれ）と雪の風：ふだんは無音 */
      var pr = loop(white, 'bandpass', 1300, 0.7, 0); pourG = pr.g; pourF = pr.f;
      drainG = loop(brown, 'bandpass', 380, 1.1, 0).g;
      spillG = loop(white, 'highpass', 2400, 0.5, 0).g;
      snowG = loop(white, 'bandpass', 5200, 0.8, 0).g;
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

  function gurgle(t, peak) { var f = 140 + Math.random() * 160; tone(t, f, peak, 0.006, 0.08 + Math.random() * 0.06, 'sine', false, f * (1.6 + Math.random())); }
  function slide(t, f1, f2, peak, dur, type) { tone(t, f1, peak, 0.01, dur, type || 'sine', true, f2); }
  function splash(t, big) {
    noiseHit(t, 'lowpass', big ? 1400 : 2200, 0.6, big ? 0.16 : 0.08, 0.005, big ? 0.7 : 0.3, true, big ? 260 : 600);
    noiseHit(t, 'bandpass', 2600, 0.9, big ? 0.06 : 0.04, 0.003, big ? 0.35 : 0.15, false);
    for (var k = 0; k < (big ? 8 : 4); k++) bubble(t + 0.05 + Math.random() * (big ? 0.6 : 0.3), 0.025);
  }
  function chime(t, ns, peak, gap, mul) { ns.forEach(function (n, j) { bell(t + j * gap, NOTES[n] * (mul || 1), peak, 1.2); }); }
  /* 新しい遊びの音（どれも、やさしく、こわくない音） */
  function newSound(ev, now) {
    var k, it = ev.it;
    switch (ev.type) {
      case 'faucet': case 'fill': tone(now, 760, 0.03, 0.01, 0.12, 'triangle', false, 1150); return true;
      case 'drainTap': noiseHit(now, 'bandpass', 3200, 1.5, 0.05, 0.001, 0.03, false); tone(now, 520, 0.03, 0.002, 0.08, 'triangle'); return true;
      case 'drop': tone(now, 640, 0.03, 0.004, 0.07, 'sine', false, 1250); return true;
      case 'dropIn': drip(now, 0.05); tone(now + 0.01, 420, 0.03, 0.003, 0.1, 'sine', true, 260); return true;
      case 'dropOn': tone(now, 900, 0.035, 0.003, 0.08, 'sine', true, 700); return true;
      case 'toyGo': slide(now, 320, 980, 0.04, 0.28); return true;
      case 'toyHome': case 'toyBack': slide(now, 900, 420, 0.035, 0.25); return true;
      case 'toyFreeze': for (k = 0; k < 6; k++) crackle(now + Math.random() * 0.3, 0.05); bell(now + 0.2, NOTES[6], 0.025, 1.0); return true;
      case 'splash':
        if (ev.dry) { tone(now, 170, 0.08, 0.003, 0.14, 'sine', false, 110); noiseHit(now, 'lowpass', 700, 0.6, 0.05, 0.002, 0.08, false); }
        else splash(now, !!ev.big);
        return true;
      case 'overflow': for (k = 0; k < 5; k++) drip(now + k * 0.09 + Math.random() * 0.05, 0.035); return true;
      case 'stall':
        /* ぷしゅー…（止まった）：やわらかい下がり音 */
        noiseHit(now, 'bandpass', 1600, 0.8, 0.07, 0.05, 1.1, true, 300);
        slide(now + 0.05, 420, 210, 0.03, 0.9);
        return true;
      case 'knock':
        clank(now, 0.035);
        for (k = 0; k < (ev.n || 3); k++) crackle(now + 0.03 + Math.random() * 0.2, 0.06);
        return true;
      case 'restart':
        slide(now, 110, 220, 0.05, 0.9, 'triangle');
        chime(now + 0.3, [2, 4, 7], 0.03, 0.12);
        return true;
      case 'snowOn': chime(now, [3, 5, 6, 8], 0.025, 0.08, 1.5); return true;
      case 'snowOff': chime(now, [8, 6, 5], 0.018, 0.1, 1.5); return true;
      case 'button': noiseHit(now, 'bandpass', 2400, 2, 0.05, 0.001, 0.025, false); tone(now, 1180, 0.025, 0.002, 0.06, 'square'); return true;
      case 'buttonNo': tone(now, 330, 0.03, 0.004, 0.1, 'triangle'); return true;
      case 'mop': noiseHit(now, 'bandpass', 1700, 0.9, 0.07, 0.02, 0.18, false); noiseHit(now + 0.2, 'bandpass', 1500, 0.9, 0.05, 0.02, 0.16, false); return true;
      case 'crackRink': for (k = 0; k < 5; k++) crackle(now + Math.random() * 0.15, 0.08); bell(now + 0.05, NOTES[1], 0.025, 0.8); return true;
      case 'scoop': noiseHit(now, 'highpass', 2600, 0.7, 0.06, 0.005, 0.1, false); for (k = 0; k < 3; k++) crackle(now + Math.random() * 0.08, 0.05); return true;
      case 'crack':
        for (k = 0; k < (ev.soft ? 4 : 8); k++) crackle(now + Math.random() * 0.12, ev.soft ? 0.07 : 0.1);
        bell(now + 0.02, NOTES[(Math.random() * 4 + 4) | 0] * 1.5, 0.02, 0.6);
        return true;
      case 'shatter':
        /* しゃらーん（ガラスのような、やわらかい音の雨） */
        for (k = 0; k < 10; k++) bell(now + k * 0.05 + Math.random() * 0.04, NOTES[(Math.random() * NOTES.length) | 0] * 1.5, 0.018, 0.9);
        for (k = 0; k < 10; k++) crackle(now + Math.random() * 0.3, 0.07);
        return true;
      case 'squeak': tone(now, 1300, 0.04, 0.01, 0.16, 'triangle', false, 1750); tone(now + 0.15, 1650, 0.03, 0.01, 0.12, 'triangle', false, 1200); return true;
      case 'pop': tone(now, 520, 0.07, 0.002, 0.12, 'sine', true, 260); noiseHit(now, 'bandpass', 1200, 1, 0.05, 0.001, 0.05, false); chime(now + 0.12, [4, 6], 0.02, 0.08); return true;
      case 'bounce': tone(now, 200, 0.07, 0.004, 0.22, 'sine', false, 130); tone(now + 0.02, 300, 0.03, 0.004, 0.18, 'sine', false, 420); return true;
      case 'knockIce': tone(now, 1800, 0.03, 0.001, 0.06, 'sine', true); tone(now, 2950, 0.015, 0.001, 0.04, 'sine'); return true;
      case 'ripple': drip(now, 0.03); return true;
      case 'stir': for (k = 0; k < 4; k++) bubble(now + Math.random() * 0.15, 0.03); return true;
      case 'away': whoosh(now, 0.05, 0.8); return true;
      case 'lower': case 'clunk': clank(now, 0.04); return true;
      case 'filled': bell(now, NOTES[2], 0.02, 0.8); return true;
      case 'hollow': for (k = 0; k < 8; k++) gurgle(now + k * 0.07 + Math.random() * 0.04, 0.045); return true;
      case 'drainDry': noiseHit(now, 'bandpass', 800, 1, 0.03, 0.01, 0.12, false); return true;
      case 'gush':
        noiseHit(now, 'lowpass', 1000, 0.6, ev.big ? 0.2 : 0.14, 0.03, 1.6, true, 240);
        noiseHit(now, 'bandpass', 2100, 0.7, 0.07, 0.02, 1.0, false, 900);
        for (k = 0; k < 10; k++) bubble(now + 0.1 + Math.random() * 1.0, 0.03);
        return true;
      case 'grade':
        for (k = 0; k < (ev.grade || 0); k++) bell(now + 0.9 + k * 0.26, NOTES[3 + k * 2], 0.04, 1.4);
        return true;
      case 'stamp':
        if (ev.isNew) chime(now + 0.2, [4, 6, 8], 0.03, 0.1, 1.0); else bell(now + 0.2, NOTES[6], 0.018, 0.8);
        return true;
      case 'tubFill': bubble(now, 0.03); return true;
      case 'rink': for (k = 0; k < 6; k++) bell(now + k * 0.06, NOTES[8 - k] * 1.5, 0.018, 0.9); return true;
    }
    void it;
    return false;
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
    /* 機械が止まっている間は、うなりも静か */
    humG.gain.setTargetAtTime(G.running ? 0.016 : 0.003, now, 0.5);
    /* 蛇口の水：じゃーっ（水があるところへは、ときどき泡の音） */
    var fl = U.sat(G.flow || 0);
    pourG.gain.setTargetAtTime(0.06 * fl, now, 0.06);
    pourF.frequency.setTargetAtTime(1100 + 500 * U.sat((G.level - 0.04) / 0.6), now, 0.3);
    if (fl > 0.3) { pourT -= dt; while (pourT <= 0) { pourT += 0.05 + Math.random() * 0.1; bubble(now + Math.random() * 0.03, 0.012 * fl); } }
    /* 排水コック：ごぼごぼ */
    var dfl = U.sat(G.drainFlow || 0) * (G.level > 0.06 ? 1 : 0.2);
    drainG.gain.setTargetAtTime(0.08 * dfl, now, 0.08);
    if (dfl > 0.3) { gurT -= dt; while (gurT <= 0) { gurT += 0.08 + Math.random() * 0.14; gurgle(now + Math.random() * 0.03, 0.03 * dfl); } }
    /* あふれた水：ちょろちょろ */
    var sp = U.sat((G.spillT || 0) / 0.6);
    spillG.gain.setTargetAtTime(0.03 * sp, now, 0.15);
    if (sp > 0.2) { spillT2 -= dt; while (spillT2 <= 0) { spillT2 += 0.07 + Math.random() * 0.12; drip(now + Math.random() * 0.03, 0.012 * sp); } }
    /* 雪：さらさらと、ときどき小さな鈴 */
    snowG.gain.setTargetAtTime(G.snowOn ? 0.012 : 0, now, 0.5);
    if (G.snowOn) { snowT -= dt; if (snowT <= 0) { snowT = 0.25 + Math.random() * 0.5; bell(now, NOTES[(Math.random() * 4 + 5) | 0] * 1.5, 0.006, 0.6); } }

    /* できごと */
    for (i = 0; i < G.ev.length; i++) {
      var ev = G.ev[i];
      if (newSound(ev, now)) continue;
      if (ev.type === 'start') { whoosh(now, 0.16, 1.6); noiseHit(now, 'lowpass', 160, 0.7, 0.08, 0.3, 1.4, false); }
      else if (ev.type === 'surge') { whoosh(now + 0.01, 0.12, 1.0); for (k = 0; k < 4; k++) crackle(now + 0.1 + Math.random() * 0.4, 0.05); }
      else if (ev.type === 'puff') { whoosh(now, 0.07, 0.6); }
      else if (ev.type === 'frozen') { [0, 2, 4, 5].forEach(function (n, j) { bell(now + j * 0.13, NOTES[n], 0.045, 1.6); }); }
      else if (ev.type === 'release') { noiseHit(now, 'highpass', 3000, 0.5, 0.07, 0.15, 1.5, true); for (k = 0; k < 4; k++) drip(now + 0.3 + Math.random() * 1.2, 0.025); }
      else if (ev.type === 'lift') { clank(now, 0.07); }
      else if (ev.type === 'reveal') {
        var gd = ev.grade || 2;
        if (gd >= 2) {
          pad(now, [523.25, 783.99, 1318.51, 1975.5], 0.022, 1.4, 2.2, 3.5);
          [5, 7, 6, 8].forEach(function (n, j) { bell(now + 0.25 + j * 0.22, NOTES[n], 0.035, 2.0); });
          if (gd >= 3) [3, 5, 6, 7, 8].forEach(function (n, j) { bell(now + 1.3 + j * 0.09, NOTES[n] * 1.5, 0.02, 1.4); });
        } else {
          /* いまいち：おどけた「ぽろろん」（かなしい音にはしない） */
          [4, 2, 3, 5].forEach(function (n, j) { bell(now + 0.15 + j * 0.16, NOTES[n] * 0.5, 0.04, 0.9); });
          pad(now, [392, 659.25], 0.012, 0.6, 0.8, 1.6);
        }
      }
      else if (ev.type === 'sparkle') {
        var base = (Math.random() * 3) | 0;
        for (k = 0; k < 3; k++) bell(now + k * 0.09, NOTES[base + k * 2], 0.03, 1.2);
      }
    }
  };
})(window);
