/* ガントリークレーン — WebAudio で合成する音（波・カモメ・モーター・ツイストロック・コンテナを置く音・汽笛・タグボート） */
(function (g) {
  'use strict';
  const GC = g.GC;
  const A = GC.audio = { on: false };
  let ac, master, noiseBuf, sea, hum, echo;

  function noise() {
    const len = ac.sampleRate * 2, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last; }
    return b;
  }
  function src() { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }
  function gain(v) { const n = ac.createGain(); n.gain.value = v; return n; }
  function filt(type, f, q) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; return b; }
  /* 奥のクレーンの音は小さく */
  const vol = (idx) => (idx ? 0.32 / idx : 1);

  A.state = function () { return ac ? ac.state : 'none'; };
  A.unlock = function () {
    if (A.on) { if (ac.state === 'suspended') ac.resume(); return; }
    const C = g.AudioContext || g.webkitAudioContext;
    if (!C) return;
    try { ac = new C(); } catch (e) { return; }
    A.on = true;
    master = gain(0);
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3;
    master.connect(comp); comp.connect(ac.destination);
    master.gain.setTargetAtTime(0.75, ac.currentTime, 0.6);
    noiseBuf = noise();
    /* 岸壁に寄せる波（ちゃぷちゃぷ） */
    sea = { s: src(), f: filt('lowpass', 420, 0.6), g: gain(0.05), lfo: ac.createOscillator(), lg: gain(0.03) };
    sea.lfo.frequency.value = 0.23; sea.lfo.connect(sea.lg); sea.lg.connect(sea.g.gain);
    sea.s.connect(sea.f); sea.f.connect(sea.g); sea.g.connect(master); sea.s.start(); sea.lfo.start();
    /* 港の遠いざわめき */
    hum = { s: src(), f: filt('lowpass', 160, 0.5), g: gain(0.05) };
    hum.s.connect(hum.f); hum.f.connect(hum.g); hum.g.connect(master); hum.s.start();
    /* 港にひびくこだま（汽笛用） */
    echo = { d: ac.createDelay(2), fb: gain(0.32), f: filt('lowpass', 700, 0.5), out: gain(0.5) };
    echo.d.delayTime.value = 0.55;
    echo.d.connect(echo.f); echo.f.connect(echo.fb); echo.fb.connect(echo.d); echo.f.connect(echo.out); echo.out.connect(master);
  };
  A.pause = function (b) { if (!A.on) return; if (b) ac.suspend(); else ac.resume(); };

  let gullT = 3;
  A.update = function (dt, G) {
    if (!A.on) return;
    const night = GC.sky ? GC.sky.night : 0;
    hum.g.gain.setTargetAtTime(0.045 * (1 - 0.4 * night), ac.currentTime, 0.5);
    gullT -= dt;
    if (gullT < 0) { gullT = 6 + Math.random() * 9; if (night < 0.7) gull(); }
    void G;
  };
  /* カモメ（遠くで2〜3回） */
  function gull() {
    const t = ac.currentTime, n = 2 + Math.floor(Math.random() * 2), f0 = 1150 + Math.random() * 300;
    for (let i = 0; i < n; i++) {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), gg = gain(0), s = t + i * 0.32;
      o.type = 'sawtooth'; o2.type = 'sine';
      o.frequency.setValueAtTime(f0, s); o.frequency.linearRampToValueAtTime(f0 * 1.25, s + 0.06); o.frequency.exponentialRampToValueAtTime(f0 * 0.72, s + 0.26);
      o2.frequency.value = 7;
      const f = filt('bandpass', 1500, 2.2);
      gg.gain.setValueAtTime(0, s); gg.gain.linearRampToValueAtTime(0.012, s + 0.04); gg.gain.exponentialRampToValueAtTime(0.0004, s + 0.28);
      o.connect(f); f.connect(gg); gg.connect(master); o.start(s); o.stop(s + 0.3);
    }
  }
  /* モーターのうなり（dur 秒、f0→f1） */
  function motor(f0, f1, dur, v) {
    const t = ac.currentTime, o = ac.createOscillator(), o2 = ac.createOscillator(), f = filt('bandpass', 300, 1.6), gg = gain(0);
    o.type = 'sawtooth'; o2.type = 'square';
    o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + dur * 0.4); o.frequency.linearRampToValueAtTime(f0 * 1.05, t + dur);
    o2.frequency.setValueAtTime(f0 * 2.01, t); o2.frequency.linearRampToValueAtTime(f1 * 2.01, t + dur * 0.4); o2.frequency.linearRampToValueAtTime(f0 * 2.1, t + dur);
    f.frequency.setValueAtTime(240, t); f.frequency.linearRampToValueAtTime(520, t + dur * 0.4); f.frequency.linearRampToValueAtTime(260, t + dur);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.03 * v, t + 0.25); gg.gain.setValueAtTime(0.03 * v, t + dur - 0.3); gg.gain.linearRampToValueAtTime(0, t + dur);
    const og = gain(0.4);
    o.connect(f); o2.connect(og); og.connect(f); f.connect(gg); gg.connect(master);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  A.hoist = function (idx, dur) { if (!A.on) return; motor(70, 104, Math.max(0.5, dur), vol(idx)); };
  A.trolley = function (idx, dur) {
    if (!A.on) return;
    motor(88, 150, Math.max(0.6, dur), vol(idx));
    /* レールを走る音 */
    const t = ac.currentTime, s = src(), f = filt('bandpass', 900, 0.9), gg = gain(0), d = Math.max(0.6, dur);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.012 * vol(idx), t + d * 0.4); gg.gain.linearRampToValueAtTime(0, t + d);
    s.connect(f); f.connect(gg); gg.connect(master); s.start(t); s.stop(t + d + 0.05);
  };
  /* ツイストロックの「ガチャン」 */
  A.clunk = function (v, idx) {
    if (!A.on) return;
    const t = ac.currentTime, k = (v || 1) * vol(idx);
    const s = src(), f = filt('bandpass', 1900, 1.4), gg = gain(0);
    gg.gain.setValueAtTime(0.09 * k, t); gg.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
    s.connect(f); f.connect(gg); gg.connect(master); s.start(t); s.stop(t + 0.12);
    [520, 1340, 2210].forEach((fr, i) => {
      const o = ac.createOscillator(), g2 = gain(0), st = t + 0.03 * (i % 2);
      o.type = 'sine'; o.frequency.value = fr;
      g2.gain.setValueAtTime(0, st); g2.gain.linearRampToValueAtTime(0.025 * k / (i + 1), st + 0.003); g2.gain.exponentialRampToValueAtTime(0.0004, st + 0.35);
      o.connect(g2); g2.connect(master); o.start(st); o.stop(st + 0.4);
    });
  };
  /* コンテナを置く「ドン」 */
  A.thud = function (idx) {
    if (!A.on) return;
    const t = ac.currentTime, k = vol(idx);
    const o = ac.createOscillator(), gg = gain(0);
    o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.25);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.2 * k, t + 0.01); gg.gain.exponentialRampToValueAtTime(0.0006, t + 0.6);
    o.connect(gg); gg.connect(master); o.start(t); o.stop(t + 0.65);
    const s = src(), f = filt('lowpass', 600, 0.8), g2 = gain(0);
    g2.gain.setValueAtTime(0.12 * k, t); g2.gain.exponentialRampToValueAtTime(0.0005, t + 0.2);
    s.connect(f); f.connect(g2); g2.connect(master); s.start(t); s.stop(t + 0.25);
    /* 鉄の箱のひびき */
    [180, 297, 431].forEach((fr, i) => {
      const o2 = ac.createOscillator(), g3 = gain(0);
      o2.type = 'triangle'; o2.frequency.value = fr;
      g3.gain.setValueAtTime(0, t); g3.gain.linearRampToValueAtTime(0.022 * k / (i + 1), t + 0.01); g3.gain.exponentialRampToValueAtTime(0.0004, t + 0.9);
      o2.connect(g3); g3.connect(master); o2.start(t); o2.stop(t + 1);
    });
  };
  /* ブームを上げる長いうなり */
  A.boom = function (idx) { if (!A.on) return; motor(48, 72, 7.5, 0.9 * vol(idx) + 0.2); };
  /* 出港の汽笛（長く1回）。こわくないよう、やわらかく立ち上げる */
  A.horn = function () {
    if (!A.on) return;
    const t = ac.currentTime + 0.05, dur = 4.2;
    const f = filt('lowpass', 900, 0.8), gg = gain(0);
    f.connect(gg); gg.connect(master); gg.connect(echo.d);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.13, t + 0.45); gg.gain.setValueAtTime(0.13, t + dur - 0.6); gg.gain.linearRampToValueAtTime(0, t + dur);
    [[110, 'sawtooth', 0.5], [138.6, 'sawtooth', 0.32], [55, 'sine', 0.6]].forEach((p) => {
      const o = ac.createOscillator(), og = gain(p[2]);
      o.type = p[1];
      o.frequency.setValueAtTime(p[0] * 0.94, t); o.frequency.linearRampToValueAtTime(p[0], t + 0.35);
      const lfo = ac.createOscillator(), lg = gain(p[0] * 0.004); lfo.frequency.value = 5.2; lfo.connect(lg); lg.connect(o.frequency);
      o.connect(og); og.connect(f); o.start(t); o.stop(t + dur + 0.1); lfo.start(t); lfo.stop(t + dur + 0.1);
    });
    /* タグボートの短い返事（少しあとで2回） */
    [dur + 1.0, dur + 1.6].forEach((d) => toot(d));
  };
  function toot(when) {
    const t = ac.currentTime + when, f = filt('lowpass', 1400, 0.8), gg = gain(0);
    f.connect(gg); gg.connect(master);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.045, t + 0.06); gg.gain.setValueAtTime(0.045, t + 0.32); gg.gain.linearRampToValueAtTime(0, t + 0.42);
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 233;
    o.connect(f); o.start(t); o.stop(t + 0.5);
  }
  function note(f, when, v, len) {
    const t = ac.currentTime + (when || 0), o = ac.createOscillator(), o2 = ac.createOscillator(), gg = gain(0), g2 = gain(0);
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.76;
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(v, t + 0.01); gg.gain.exponentialRampToValueAtTime(0.0005, t + len);
    g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(v * 0.25, t + 0.005); g2.gain.exponentialRampToValueAtTime(0.0005, t + len * 0.4);
    o.connect(gg); o2.connect(g2); gg.connect(master); g2.connect(master);
    o.start(t); o2.start(t); o.stop(t + len + 0.05); o2.stop(t + len * 0.4 + 0.05);
  }
  const SC = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
  A.tap = function () { if (!A.on) return; note(SC[4], 0, 0.025, 0.35); };
  A.full = function () { if (!A.on) return; [0, 2, 4, 7].forEach((k, i) => note(SC[k], i * 0.14, 0.035, 1.4)); };
  A.chime = function (i) { if (!A.on) return; note(SC[(5 + (i || 0) * 2) % SC.length], 0, 0.03, 1.6); note(SC[(2 + (i || 0)) % SC.length], 0.12, 0.02, 1.6); };
})(window);
