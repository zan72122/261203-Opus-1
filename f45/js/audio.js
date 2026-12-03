/* ヘリコプター — 音（WebAudio で合成。耳にやさしい大きさで） */
(function (g) {
  'use strict';
  var HL = g.HL;
  var A = HL.audio = { ok: false };
  var ac, master, bus, busF, white, brown, n = {};

  function makeNoise(sec, brownian) {
    var len = (ac.sampleRate * sec) | 0, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      if (brownian) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return b;
  }
  function loop(buf, rate, type, f, q, gain, dest) {
    var s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
    var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    var gn = ac.createGain(); gn.gain.value = gain;
    s.connect(fl); fl.connect(gn); gn.connect(dest || master); s.start(0, Math.random() * 2);
    return { g: gn, f: fl, s: s };
  }

  A.unlock = function () {
    if (this.ok) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0.55;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.knee.value = 10;
      master.connect(comp); comp.connect(ac.destination);
      /* ヘリの音は遠くなると高い音から消える */
      busF = ac.createBiquadFilter(); busF.type = 'lowpass'; busF.frequency.value = 9000; busF.Q.value = 0.5;
      bus = ac.createGain(); bus.gain.value = 1;
      busF.connect(bus); bus.connect(master);
      white = makeNoise(3, false); brown = makeNoise(4, true);
      n.wind = loop(brown, 0.5, 'lowpass', 420, 0.4, 0.04);
      n.leaves = loop(white, 0.7, 'bandpass', 2400, 0.5, 0.004);
      /* ローターの風（ごうごう） */
      n.wash = loop(brown, 0.9, 'lowpass', 600, 0.5, 0, busF);
      /* ローターのバタバタ：雑音を、羽根が通るたびに強くする */
      var slapSrc = ac.createBufferSource(); slapSrc.buffer = white; slapSrc.loop = true;
      var slapF = ac.createBiquadFilter(); slapF.type = 'lowpass'; slapF.frequency.value = 700; slapF.Q.value = 0.8;
      var slapG = ac.createGain(); slapG.gain.value = 0;
      slapSrc.connect(slapF); slapF.connect(slapG);
      var slapOut = ac.createGain(); slapOut.gain.value = 0;
      slapG.connect(slapOut); slapOut.connect(busF);
      var lfo = ac.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 1;
      var shaper = ac.createWaveShaper(), curve = new Float32Array(256);
      for (var i = 0; i < 256; i++) { var x = i / 127.5 - 1; curve[i] = Math.pow(Math.max(0, x), 3); }
      shaper.curve = curve;
      lfo.connect(shaper); shaper.connect(slapG.gain);
      slapSrc.start(); lfo.start();
      n.slap = { g: slapOut, lfo: lfo, f: slapF };
      /* 低いどんどん */
      var thump = ac.createOscillator(); thump.type = 'triangle'; thump.frequency.value = 70;
      var thG = ac.createGain(); thG.gain.value = 0;
      var thOut = ac.createGain(); thOut.gain.value = 0;
      thump.connect(thG); thG.connect(thOut); thOut.connect(busF);
      shaper.connect(thG.gain);
      thump.start();
      n.thump = { g: thOut, o: thump };
      /* エンジン（タービン）のキーン */
      var o1 = ac.createOscillator(), o2 = ac.createOscillator(), tf = ac.createBiquadFilter(), tg = ac.createGain();
      o1.type = 'sine'; o2.type = 'triangle'; o1.frequency.value = 200; o2.frequency.value = 100;
      tf.type = 'bandpass'; tf.frequency.value = 900; tf.Q.value = 0.7; tg.gain.value = 0;
      o1.connect(tf); o2.connect(tf); tf.connect(tg); tg.connect(busF); o1.start(); o2.start();
      n.turb = { g: tg, o1: o1, o2: o2 };
      n.jet = loop(white, 1, 'highpass', 2600, 0.5, 0, busF);
      /* 夕方の虫 */
      n.bug = loop(white, 1, 'bandpass', 4600, 18, 0);
      this.ok = true;
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { this.ok = false; }
  };
  A.pause = function (h) { if (!this.ok) return; try { if (h) ac.suspend(); else ac.resume(); } catch (e) {} };

  function set(node, v, tc) { if (node) node.g.gain.setTargetAtTime(v, ac.currentTime, tc || 0.15); }

  /* s: { w（ローターの速さ rad/s）, turb（エンジン 0..1）, wash（0..1）, dist（m）, dusk（0..1）, calm（0..1） } */
  var birdT = 2, bugT = 0;
  A.update = function (s, dt) {
    if (!this.ok) return;
    var t = ac.currentTime;
    var near = 1 / (1 + Math.max(0, s.dist - 25) / 45);
    bus.gain.setTargetAtTime(near, t, 0.3);
    busF.frequency.setTargetAtTime(Math.max(500, 9000 * Math.pow(near, 1.1)), t, 0.3);
    var wf = Math.min(1, s.w / 41);
    var bpf = Math.max(0.2, 4 * s.w / (2 * Math.PI));
    n.slap.lfo.frequency.setTargetAtTime(bpf, t, 0.08);
    set(n.slap, 0.55 * Math.pow(wf, 1.3), 0.2);
    n.slap.f.frequency.setTargetAtTime(380 + 520 * wf, t, 0.2);
    n.thump.o.frequency.setTargetAtTime(48 + 30 * wf, t, 0.2);
    set(n.thump, 0.35 * Math.pow(wf, 1.5), 0.2);
    set(n.wash, 0.22 * s.wash, 0.3);
    var tf = 160 + 1050 * s.turb;
    n.turb.o1.frequency.setTargetAtTime(tf, t, 0.5);
    n.turb.o2.frequency.setTargetAtTime(tf * 0.5, t, 0.5);
    set(n.turb, 0.045 * Math.min(1, s.turb * 2.5), 0.4);
    set(n.jet, 0.03 * s.turb, 0.4);
    set(n.wind, 0.03 + 0.025 * s.calm, 0.6);
    set(n.leaves, 0.006 + 0.02 * s.wash, 0.4);
    set(n.bug, 0, 0.2);
    /* 鳥（昼）・虫（夕方） */
    birdT -= dt;
    if (birdT <= 0) { birdT = 2.5 + Math.random() * 5; if (s.dusk < 0.7 && s.calm > 0.3) this.play('chirp'); }
    if (s.dusk > 0.6 && s.calm > 0.5) {
      bugT -= dt;
      if (bugT <= 0) { bugT = 0.16 + Math.random() * 0.1; n.bug.g.gain.setValueAtTime(0.0001, t); n.bug.g.gain.linearRampToValueAtTime(0.03 * s.dusk, t + 0.02); n.bug.g.gain.linearRampToValueAtTime(0.0001, t + 0.09); }
    }
  };

  function env(gn, t, a, d, peak) {
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(type, f, vol, when, dec, f2) {
    var t = ac.currentTime + (when || 0), o = ac.createOscillator(), gn = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dec);
    env(gn, t, 0.006, dec, vol); o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dec + 0.05);
  }
  function burst(f, q, vol, dec, when, type) {
    var t = ac.currentTime + (when || 0), s = ac.createBufferSource(), fl = ac.createBiquadFilter(), gn = ac.createGain();
    s.buffer = white; fl.type = type || 'bandpass'; fl.frequency.value = f; fl.Q.value = q;
    env(gn, t, 0.005, dec, vol); s.connect(fl); fl.connect(gn); gn.connect(master); s.start(t, Math.random() * 2); s.stop(t + dec + 0.05);
  }

  A.play = function (name) {
    if (!this.ok) return;
    switch (name) {
      case 'start':   /* スイッチ → カチカチ → ふおーん */
        tone('square', 1400, 0.02, 0, 0.03); tone('square', 1400, 0.02, 0.12, 0.03);
        for (var i = 0; i < 6; i++) burst(3200, 3, 0.03, 0.03, 0.5 + i * 0.11);
        burst(600, 0.6, 0.12, 1.2, 0.9);
        break;
      case 'boost':   /* さわるたびに少し回りが上がる */
        tone('sine', 300, 0.05, 0, 0.25, 520); burst(1800, 1, 0.04, 0.2); break;
      case 'tap':     /* ぽん */
        tone('sine', 660, 0.05, 0, 0.16, 880); break;
      case 'lift':    /* 浮く瞬間のふわっ */
        burst(400, 0.5, 0.1, 1.5); break;
      case 'chirp':   /* 鳥 */
        var f0 = 2800 + Math.random() * 1500;
        for (var k = 0; k < 2 + (Math.random() * 3 | 0); k++) tone('sine', f0, 0.02, k * 0.13, 0.09, f0 * 1.3);
        break;
    }
  };
})(window);
