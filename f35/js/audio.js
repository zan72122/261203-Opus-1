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
  A.thud = function (idx, strength) {
    if (!A.on) return;
    const t = ac.currentTime, k = vol(idx) * Math.min(1.6, strength || 1);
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
  A.horn = function (kind) {
    if (!A.on) return;
    const t = ac.currentTime + 0.05, dur = kind === 'light' ? 2.6 : 4.2;
    /* かるがる＝少し高い音、ななめ＝ふにゃっとゆれる音 */
    const pk = kind === 'light' ? 1.5 : 1, wob = kind === 'tilt' ? 0.05 : 0.004;
    const f = filt('lowpass', 900, 0.8), gg = gain(0);
    f.connect(gg); gg.connect(master); gg.connect(echo.d);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.13, t + 0.45); gg.gain.setValueAtTime(0.13, t + dur - 0.6); gg.gain.linearRampToValueAtTime(0, t + dur);
    [[110 * pk, 'sawtooth', 0.5], [138.6 * pk, 'sawtooth', 0.32], [55 * pk, 'sine', 0.6]].forEach((p) => {
      const o = ac.createOscillator(), og = gain(p[2]);
      o.type = p[1];
      o.frequency.setValueAtTime(p[0] * 0.94, t); o.frequency.linearRampToValueAtTime(p[0], t + 0.35);
      const lfo = ac.createOscillator(), lg = gain(p[0] * wob); lfo.frequency.value = kind === 'tilt' ? 2.2 : 5.2; lfo.connect(lg); lg.connect(o.frequency);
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

  /* ---------- 遊びの音（こわくない、やわらかい音だけ） ---------- */
  function blip(f0, f1, dur, v, type, when) {
    const t = ac.currentTime + (when || 0), o = ac.createOscillator(), gg = gain(0);
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(v, t + 0.012); gg.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(gg); gg.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(dur, f, v, when, f1) {
    const t = ac.currentTime + (when || 0), s = src(), fl = filt('bandpass', f, 0.9), gg = gain(0);
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(v, t + 0.03); gg.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(fl); fl.connect(gg); gg.connect(master); s.start(t); s.stop(t + dur + 0.05);
  }
  /* ふんわり着地：コトン＋きらきら */
  A.soft = function () { if (!A.on) return; blip(520, 380, 0.18, 0.05, 'triangle'); [4, 6, 7].forEach((k, i) => note(SC[k], 0.08 + i * 0.09, 0.03, 1.0)); };
  /* 中身がこぼれた：ガラガラ（おもちゃ箱をひっくり返したような音）。おさらは小さくパリン */
  A.crash = function (cargo) {
    if (!A.on) return;
    hiss(0.35, 900, 0.05);
    for (let i = 0; i < 6; i++) blip(300 + Math.random() * 500, 200, 0.12, 0.03, 'triangle', 0.05 + i * 0.07);
    if (cargo === 2) for (let i = 0; i < 4; i++) note(1800 + Math.random() * 900, 0.12 + i * 0.05, 0.012, 0.3);
  };
  A.crack = function () { if (!A.on) return; note(2000 + Math.random() * 500, 0, 0.012, 0.25); note(2600, 0.04, 0.008, 0.2); };
  A.bounceBall = function () { if (!A.on) return; blip(700 + Math.random() * 200, 350, 0.12, 0.015, 'sine'); };
  A.splash = function () { if (!A.on) return; hiss(0.4, 1400, 0.03, 0, 500); };
  /* 空っぽが落ちて、はねる：ボヨーン */
  A.boing = function () {
    if (!A.on) return;
    const t = ac.currentTime, o = ac.createOscillator(), gg = gain(0), l = ac.createOscillator(), lg = gain(40);
    o.type = 'sine'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.7);
    l.frequency.value = 11; l.connect(lg); lg.connect(o.frequency);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.09, t + 0.02); gg.gain.exponentialRampToValueAtTime(0.0005, t + 0.8);
    o.connect(gg); gg.connect(master); o.start(t); o.stop(t + 0.85); l.start(t); l.stop(t + 0.85);
  };
  /* ずずっ（ずれる・傾く） */
  A.slide = function () { if (!A.on) return; hiss(0.5, 380, 0.05, 0.05, 220); };
  /* ギィ…（ふらつく） */
  A.creak = function () { if (!A.on) return; blip(240, 170, 0.6, 0.018, 'sawtooth'); blip(200, 150, 0.5, 0.012, 'sawtooth', 0.5); };
  /* 拾う：だんだん高くなるポン */
  A.pop = function (n) { if (!A.on) return; note(SC[Math.min(SC.length - 1, (n || 0) % 8)], 0, 0.03, 0.4); blip(900, 1500, 0.06, 0.015, 'sine'); };
  A.mend = function () { if (!A.on) return; note(SC[6], 0, 0.025, 0.6); note(SC[7], 0.07, 0.02, 0.7); };
  /* 扉がしまる：パタン */
  A.door = function () { if (!A.on) return; blip(240, 120, 0.12, 0.08, 'triangle'); blip(180, 90, 0.1, 0.05, 'triangle', 0.08); [2, 4].forEach((k, i) => note(SC[k], 0.2 + i * 0.1, 0.025, 0.8)); };
  /* トレーラーの警笛：プップー */
  A.honk = function (n) {
    if (!A.on) return;
    for (let i = 0; i < (n || 1); i++) {
      const t = ac.currentTime + i * 0.28, len = i === (n || 1) - 1 ? 0.32 : 0.14;
      const f = filt('lowpass', 1600, 0.8), gg = gain(0);
      f.connect(gg); gg.connect(master);
      gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.035, t + 0.02); gg.gain.setValueAtTime(0.035, t + len - 0.04); gg.gain.linearRampToValueAtTime(0, t + len);
      [392, 494].forEach((fr) => { const o = ac.createOscillator(); o.type = 'square'; o.frequency.value = fr; o.connect(f); o.start(t); o.stop(t + len + 0.02); });
    }
  };
  /* タイヤがぺしゃんこ：ぷしゅー */
  A.pssh = function () { if (!A.on) return; hiss(0.9, 2600, 0.035, 0, 700); };
  /* 吊り荷をつつく：ゆらっ */
  A.poke = function (light) { if (!A.on) return; blip(light ? 520 : 330, light ? 420 : 260, 0.25, 0.04, 'triangle'); };
  /* モーターが熱くなって止まる：ぷすん → ひやす：ひゅるん → また動く：ブーン♪ */
  A.fizzle = function () { if (!A.on) return; blip(160, 60, 0.5, 0.06, 'sawtooth'); hiss(1.2, 1800, 0.025, 0.2, 900); };
  A.cool = function () { if (!A.on) return; blip(1300 + Math.random() * 300, 2100, 0.14, 0.012, 'sine'); };
  A.restart = function () { if (!A.on) return; blip(70, 140, 0.6, 0.04, 'sawtooth'); [0, 4, 7].forEach((k, i) => note(SC[k], 0.3 + i * 0.1, 0.03, 0.9)); };
  /* だめ（置けない・拾ってから）：やさしいブブ */
  A.nope = function () { if (!A.on) return; blip(300, 280, 0.09, 0.03, 'triangle'); blip(260, 240, 0.12, 0.03, 'triangle', 0.13); };
  A.gull = function () {
    if (!A.on) return;
    const t = ac.currentTime, f0 = 1300;
    for (let i = 0; i < 2; i++) {
      const o = ac.createOscillator(), gg = gain(0), s = t + i * 0.25, f = filt('bandpass', 1500, 2.2);
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, s); o.frequency.linearRampToValueAtTime(f0 * 1.25, s + 0.06); o.frequency.exponentialRampToValueAtTime(f0 * 0.72, s + 0.24);
      gg.gain.setValueAtTime(0, s); gg.gain.linearRampToValueAtTime(0.016, s + 0.04); gg.gain.exponentialRampToValueAtTime(0.0004, s + 0.26);
      o.connect(f); f.connect(gg); gg.connect(master); o.start(s); o.stop(s + 0.3);
    }
  };
  /* 新しいスタンプ：キラン */
  A.stamp = function () { if (!A.on) return; [5, 7].forEach((k, i) => note(SC[k], i * 0.08, 0.028, 0.9)); };
  /* 時間切れが近い：船のポッポッ */
  A.toot2 = function () { if (!A.on) return; toot(0); toot(0.55); };
  /* ピカピカ出港：ファンファーレ */
  A.fanfare = function () { if (!A.on) return; [0, 2, 4, 2, 4, 7].forEach((k, i) => note(SC[k], i * 0.16, 0.035, i === 5 ? 1.8 : 0.5)); };
  A.chime = function (i) { if (!A.on) return; note(SC[(5 + (i || 0) * 2) % SC.length], 0, 0.03, 1.6); note(SC[(2 + (i || 0)) % SC.length], 0.12, 0.02, 1.6); };
})(window);
