/* からくり時計台 — 進行：
   はじめ（静かな昼）→ さわると針が5分ずつ進む（さわらなくても少しずつ進む）
   → 3時ちょうど：扉が開き、ラッパ・人形の行列・鐘の音楽、大きな鐘が3回
   → 仕掛けがもどり、時間が流れて夕方の広場へ。 */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U;
  var PI = Math.PI, TAU = PI * 2;

  var GM = KT.game = {
    t: 0, phase: 'calm', minutes: 860, target: 860, hour: 900, startMin: 860,
    idle: 0, taps: 0, autoT: 7.0, showT: -1, afterT: 0, S: 0, Sbase: 0, lamps: 0,
    gearA: 0, esc: 0, shows: 0, hintA: 0,
    st: { doorC: 0, doorL: 0, doorR: 0, trumpZ: -0.6, trumpRaise: 0, bigAng: 0, clapAng: 0, bigGlow: 0, bellAge: [9, 9, 9, 9, 9, 9], dolls: [], beat: 0 },
    camZ: 1, camY: 0.5, ripples: [], hourCount: 3, silent: false
  };
  var anim = null;

  /* ---------- 音楽（オリジナルの短い曲。6つの鐘：ド レ ミ ソ ラ ド） ---------- */
  var BPM = 112, BEAT = 60 / BPM, MS = 6.6;
  var MEL = [
    [0, 1], [2, 1], [3, 1], [2, 1], [4, 1], [3, 1], [2, 2], [3, 1], [4, 1], [5, 1], [4, 1], [3, 3], [-1, 1],
    [2, 1], [3, 1], [4, 1], [3, 1], [2, 1], [1, 1], [0, 2], [1, 1], [2, 1], [3, 1], [2, 1], [0, 3], [-1, 1]
  ];
  var HARM = { 2: 0, 3: 2, 4: 2, 5: 3 };
  var BASS = [130.81, 110.0, 87.31, 98.0, 130.81, 110.0, 98.0, 130.81];
  var SHOW = GM.SHOW = { MS: MS, BEAT: BEAT, end: 50, strikes: [], fan: 3.4 };
  var EV = [];
  function buildScore() {
    EV = [];
    var t, b, i, pass;
    for (pass = 0; pass < 2; pass++) {
      b = pass * 32;
      for (i = 0; i < MEL.length; i++) {
        var n = MEL[i][0];
        t = MS + b * BEAT;
        if (n >= 0) {
          EV.push({ t: t, k: 'note', n: n, v: 1 });
          if (pass === 1 && HARM[n] !== undefined && MEL[i][1] >= 1) EV.push({ t: t + 0.01, k: 'note', n: HARM[n], v: 0.55 });
        }
        b += MEL[i][1];
      }
      for (var bar = 0; bar < 8; bar++) {
        var tb = MS + (pass * 32 + bar * 4) * BEAT;
        EV.push({ t: tb, k: 'bass', f: BASS[bar], v: pass ? 1 : 0.8 });
        if (pass) EV.push({ t: tb + 2 * BEAT, k: 'bass', f: BASS[bar] * (bar === 3 || bar === 6 ? 1.5 : 1), v: 0.6 });
        for (var bt = 0; bt < 4; bt++) if (pass || !(bt & 1)) EV.push({ t: tb + bt * BEAT, k: 'drum', v: bt === 0 ? 1 : 0.6 });
        /* 4小節目・8小節目はラッパも */
        if (bar === 3 || bar === 7) EV.push({ t: tb, k: 'tr', f: bar === 3 ? [392.0, 493.88] : [523.25, 659.25], d: BEAT * 2.8 });
      }
    }
    /* ファンファーレ */
    var FN = [[0, 392.0, 329.63, 0.16], [0.2, 392.0, 329.63, 0.16], [0.4, 392.0, 329.63, 0.16], [0.6, 523.25, 392.0, 0.5], [1.15, 659.25, 523.25, 0.3], [1.5, 783.99, 659.25, 1.1]];
    for (i = 0; i < FN.length; i++) EV.push({ t: SHOW.fan + FN[i][0], k: 'tr', f: [FN[i][1], FN[i][2]], d: FN[i][3] });
    /* からくりの音 */
    EV.push({ t: 0.0, k: 'clunk' });
    EV.push({ t: 0.6, k: 'door', v: 1 }); EV.push({ t: 4.8, k: 'door', v: 0.7 }); EV.push({ t: 5.2, k: 'door', v: 0.7 });
    EV.push({ t: 1.8, k: 'slide' });
    EV.push({ t: 40.8, k: 'door', v: 0.6 }); EV.push({ t: 41.2, k: 'door', v: 0.6 }); EV.push({ t: 44.2, k: 'slide' }); EV.push({ t: 47.6, k: 'door', v: 0.9 });
    EV.push({ t: SHOW.fan, k: 'birds' });
    /* 大きな鐘（時の数だけ） */
    SHOW.strikes = [];
    for (i = 0; i < GM.hourCount; i++) { SHOW.strikes.push(41.6 + i * 2.8); EV.push({ t: 41.6 + i * 2.8, k: 'big', n: i }); }
    SHOW.end = 41.6 + (GM.hourCount - 1) * 2.8 + 5.0;
    EV.sort(function (a, b2) { return a.t - b2.t; });
  }

  /* ---------- 人形の行列 ---------- */
  var TYPES = ['drum', 'dancer', 'flag', 'flower', 'dog'];
  var PAR = { first: 7.4, gap: 2.3, cycle: 14.5, last: 32, emerge: 1.0, arc: 8.0, R: 2.4, z0: 0.12, bulge: 1.0 };
  function parade(T, out) {
    out.length = 0;
    for (var k = 0; k < TYPES.length; k++) {
      for (var c = 0; c < 3; c++) {
        var e = PAR.first + k * PAR.gap + c * PAR.cycle;
        if (e > PAR.last) break;
        var tau = T - e;
        if (tau < 0 || tau > PAR.emerge * 2 + PAR.arc) continue;
        var x, z, psi, side;
        if (tau < PAR.emerge) {
          var u = U.smooth(tau / PAR.emerge);
          x = -PAR.R; z = -0.7 + (PAR.z0 + 0.7) * u; psi = PI / 2 * u; side = -1;
        } else if (tau < PAR.emerge + PAR.arc) {
          var v = (tau - PAR.emerge) / PAR.arc, th = PI * (1 - v);
          x = PAR.R * Math.cos(th); z = PAR.z0 + PAR.bulge * Math.sin(th); psi = th - PI / 2; side = x < 0 ? -1 : 1;
        } else {
          var w = U.smooth((tau - PAR.emerge - PAR.arc) / PAR.emerge);
          x = PAR.R; z = PAR.z0 - (PAR.z0 + 0.7) * w; psi = -PI / 2 * (1 - w) - PI * 0.5 * w; side = 1;
        }
        out.push({ type: TYPES[k], x: x, z: z, psi: psi, side: side, t: T, spin: TYPES[k] === 'dancer' ? Math.max(0, tau - PAR.emerge) * 2.4 : 0 });
      }
    }
    return out;
  }

  /* ---------- 進行 ---------- */
  GM.init = function () { buildScore(); };
  GM.tap = function (x, y) {
    GM.ripples.push({ x: x, y: y, t: 0 });
    if (GM.ripples.length > 8) GM.ripples.shift();
    GM.idle = 0; GM.taps++;
    if (GM.phase === 'calm' || GM.phase === 'advance' || GM.phase === 'evening') {
      if (GM.phase === 'evening') { GM.phase = 'advance'; GM.startMin = GM.minutes; }
      GM.phase = 'advance';
      step(5, true);
    } else if (GM.phase === 'show') {
      if (KT.audio) KT.audio.chime(Math.floor(Math.random() * 6));
    }
  };
  function step(m, byTap) {
    var to = Math.min(GM.hour, Math.round((GM.target + m) / 5) * 5);
    if (to <= GM.target + 0.01 && GM.target >= GM.hour) return;
    GM.target = to;
    anim = { from: GM.minutes, to: to, t: 0, dur: 0.75 };
    if (KT.audio && !GM.silent) KT.audio.tick(byTap);
  }
  function startShow() {
    GM.phase = 'show'; GM.showT = 0; GM.shows++;
    GM.hourCount = ((Math.round(GM.hour / 60) + 11) % 12) + 1;
    buildScore();
    GM.evi = 0;
  }
  GM.update = function (dt) {
    GM.t += dt; GM.idle += dt;
    var prev = GM.minutes;
    /* 針の動き */
    if (anim) {
      anim.t += dt;
      var k = anim.t / anim.dur;
      GM.minutes = anim.from + (anim.to - anim.from) * U.easeOutBack(k, 1.1);
      if (k >= 1) { GM.minutes = anim.to; anim = null; }
    }
    if (GM.phase === 'calm' || GM.phase === 'advance') {
      /* さわらなくても、少しずつ進む */
      GM.autoT -= dt;
      if (GM.autoT <= 0 && GM.idle > 4.5) { step(5, false); GM.autoT = 4.0; }
      else if (GM.autoT <= 0) GM.autoT = 0.5;
      if (!anim && GM.minutes >= GM.hour - 0.001) startShow();
    } else if (GM.phase === 'show') {
      var T0 = GM.showT;
      GM.showT += dt;
      showUpdate(T0, GM.showT, dt);
      GM.minutes += dt / 60;
      if (GM.showT >= SHOW.end) { GM.phase = 'after'; GM.afterT = 0; GM.afterFrom = GM.minutes; GM.Sfrom = GM.S; }
    } else if (GM.phase === 'after') {
      GM.afterT += dt;
      var a = GM.afterT, dur = 24;
      var first = GM.shows === 1;
      var mTo = first ? 1050 : GM.afterFrom + 12;
      GM.minutes = GM.afterFrom + (mTo - GM.afterFrom) * U.easeInOut(a / dur);
      var sTo = first ? 2.0 : Math.min(2.3, GM.Sfrom + 0.12);
      GM.S = GM.Sfrom + (sTo - GM.Sfrom) * U.smooth(a / (dur + 2));
      if (a > dur + 2) { GM.phase = 'evening'; GM.hour = Math.floor(GM.minutes / 60 + 1) * 60; GM.target = GM.minutes; }
    } else if (GM.phase === 'evening') {
      GM.minutes += dt / 60;
      GM.target = GM.minutes;
    }
    GM.lamps = U.sstep(1.45, 1.9, GM.S);
    /* 歯車：針といっしょに回る。がんぎ車は1秒ごとにカチッ */
    GM.gearA += (GM.minutes - prev) * TAU / 60 * 2.5;
    var ft = GM.t % 1;
    GM.esc = Math.floor(GM.t) + Math.min(1, ft * 7);
    /* カメラ */
    camTarget(dt);
    /* 合図の輪 */
    var wantHint = (GM.phase === 'calm' || GM.phase === 'advance') && GM.idle > 2.6 && !anim;
    GM.hintA = U.approach(GM.hintA, wantHint ? 1 : 0, wantHint ? 1.5 : 6, dt);
    for (var i = GM.ripples.length - 1; i >= 0; i--) { GM.ripples[i].t += dt; if (GM.ripples[i].t > 1.0) GM.ripples.splice(i, 1); }
    var ba = GM.st.bellAge;
    for (i = 0; i < 6; i++) ba[i] += dt;
  };

  function showUpdate(T0, T, dt) {
    var st = GM.st;
    /* できごと（音） */
    while (GM.evi < EV.length && EV[GM.evi].t <= T) {
      var e = EV[GM.evi++];
      if (e.k === 'note') st.bellAge[e.n] = T - e.t;
      if (KT.audio && !GM.silent && T - e.t < 0.25) KT.audio.ev(e);
      if (e.k === 'birds' && KT.birds) KT.birds.scare();
    }
    /* 扉 */
    st.doorC = U.sstep(0.6, 1.9, T) * (1 - U.sstep(47.6, 49.0, T));
    st.doorL = U.sstep(4.8, 5.9, T) * (1 - U.sstep(41.2, 42.3, T));
    st.doorR = U.sstep(5.2, 6.3, T) * (1 - U.sstep(40.8, 41.9, T));
    /* ラッパ吹き */
    st.trumpZ = -0.6 + 0.92 * U.sstep(1.8, 3.0, T) * (1 - U.sstep(44.2, 45.6, T));
    var fan = U.sstep(3.0, 3.35, T) * (1 - U.sstep(5.6, 6.1, T));
    var ph = (T - MS) / BEAT, phr = 0;
    if (ph > 0 && ph < 64) {
      var inBar = ph % 16;
      phr = U.sstep(11.6, 12.0, inBar) * (1 - U.sstep(14.8, 15.3, inBar));
    }
    st.trumpRaise = Math.max(fan, phr);
    st.beat = ph;
    /* 行列 */
    parade(T, st.dolls);
    /* 大きな鐘 */
    var S = SHOW.strikes, s1 = S[0], sN = S[S.length - 1], P = 2.8;
    var A = 0.62 * U.sstep(s1 - 1.7, s1, T) * (1 - U.sstep(sN + 0.4, sN + 4.2, T));
    st.bigAng = -A * Math.cos(TAU * (T - s1) / P);
    st.clapAng = -A * 0.5 * Math.cos(TAU * (T - s1) / P - 0.5);
    var gl = 0;
    for (var i = 0; i < S.length; i++) if (T >= S[i]) gl = Math.max(gl, Math.exp(-(T - S[i]) * 1.6));
    st.bigGlow = gl;
  }

  /* カメラ：はじめは全体、針が進むほど寄る。からくりの間は舞台に寄る。夕方は全体 */
  function camTarget(dt) {
    var L = KT.L, z = 1, cy = L.H / 2;
    var zs = Math.min(2.3, L.H * 0.94 / ((19.5 - 8.4) * L.k), L.W * 0.95 / (9.2 * L.k));
    zs = Math.max(1.15, zs);
    if (GM.phase === 'calm' || GM.phase === 'advance') {
      var p = U.sat((GM.minutes - GM.startMin) / Math.max(5, GM.hour - GM.startMin));
      z = 1 + (Math.min(1.45, zs) - 1) * U.smooth(p);
      cy = U.lerp(L.H / 2, L.sy(12.0), U.smooth(p));
    } else if (GM.phase === 'show') {
      z = zs; cy = L.sy(13.9);
      if (GM.showT > SHOW.end - 4) { z = U.lerp(zs, 1.2, U.sstep(SHOW.end - 4, SHOW.end, GM.showT)); }
    } else if (GM.phase === 'after') {
      z = 1; cy = L.H / 2;
    }
    var r = GM.phase === 'show' ? 0.9 : 0.6;
    GM.camZ = U.approach(GM.camZ, z, r, dt);
    GM.camY = U.approach(GM.camY, cy, r, dt);
  }

  /* 確認用：T 秒まで一気に進める */
  GM.skip = function (sec) {
    GM.silent = true;
    var n = Math.round(sec * 30);
    for (var i = 0; i < n; i++) { GM.update(1 / 30); if (KT.birds) KT.birds.update(1 / 30); }
    GM.silent = false;
  };
})(window);
