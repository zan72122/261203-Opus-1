/* はしご車の放水 — 水
   放水銃から出た水のかたまり（パーセル）は、重力と空気の抵抗で飛ぶ。はじめはまとまった
   ガラスのような水柱、だんだん空気にちぎられて広がり、つぶ（しずく）になって雨のように落ちる。
   落ちたところでしぶきと霧が立ち、地面がぬれる。霧の中には、太陽と反対の点から42°の円の
   ところにだけ虹が見える（太陽が低いほど虹は高い）。 */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U, cam = HS.cam, V = HS.view, SK = HS.sky, GR = HS.ground;
  var W = HS.water = {};
  var D = U.D2R, rnd = U.rng(4242);
  var o = {}, o2 = {};

  var GRAV = 9.8, V0 = 24;
  W.wind = { x: 0.8, y: 0, z: -0.9 };   /* 風は右手前へ（霧がこちらへ流れてくる） */

  /* ---- 水のかたまり（ノズルから出た順の輪） ---- */
  var NP = 420, P = {
    x: new Float32Array(NP), y: new Float32Array(NP), z: new Float32Array(NP),
    vx: new Float32Array(NP), vy: new Float32Array(NP), vz: new Float32Array(NP),
    age: new Float32Array(NP), on: new Uint8Array(NP), shed: new Float32Array(NP), seq: new Float32Array(NP)
  };
  var head = 0, emitAcc = 0, seqN = 0;
  /* ---- しずく ---- */
  var ND = 2600, Dp = {
    x: new Float32Array(ND), y: new Float32Array(ND), z: new Float32Array(ND),
    vx: new Float32Array(ND), vy: new Float32Array(ND), vz: new Float32Array(ND),
    life: new Float32Array(ND), sz: new Float32Array(ND), k: new Float32Array(ND), splash: new Uint8Array(ND)
  };
  var dHead = 0;
  /* ---- 霧 ---- */
  var NM = 220, M = {
    x: new Float32Array(NM), y: new Float32Array(NM), z: new Float32Array(NM),
    vx: new Float32Array(NM), vy: new Float32Array(NM), vz: new Float32Array(NM),
    r: new Float32Array(NM), age: new Float32Array(NM), life: new Float32Array(NM), a: new Float32Array(NM)
  };
  var mHead = 0;

  W.pressure = 0;      /* ノズルの圧力 0..1 */
  W.open = 0;          /* 開いているか（目標） */
  W.hitRate = 0; W.mist = 0; W.flow = 0;
  W.land = { x: 15, z: 18, n: 0 };

  W.reset = function () {
    P.on.fill(0); Dp.life.fill(0); M.life.fill(0); M.age.fill(0);
    W.pressure = 0; W.open = 0; emitAcc = 0; W.mist = 0; W.hitRate = 0;
    W.land.n = 0; W.spread = 0; W.spreadT = 0;
  };

  /* 空気の抵抗：水柱はちぎれるほど強くなる */
  function kOf(age) { var s = U.sat(age / 1.05); s = s * s * (3 - 2 * s); return 0.006 + 0.07 * s; }

  /* ---- ねらい：射程の表（高さ h から、仰角ごとの水平の距離） ---- */
  var rangeTab = [], tabH = -1;
  function simRange(h, pitch, v0) {
    var x = 0, y = h, vx = v0 * Math.cos(pitch), vy = v0 * Math.sin(pitch), t = 0, dt = 1 / 60;
    while (y > 0 && t < 10) {
      var k = kOf(t), sp = Math.sqrt(vx * vx + vy * vy);
      vx += (-k * sp * vx) * dt; vy += (-GRAV - k * sp * vy) * dt;
      x += vx * dt; y += vy * dt; t += dt;
    }
    return x;
  }
  W.range = function (h, pitchDeg) {
    if (Math.abs(h - tabH) > 0.5) {
      tabH = h; rangeTab.length = 0;
      for (var p = -40; p <= 20; p += 4) rangeTab.push([p, simRange(h, p * D, V0)]);
    }
    return rangeTab;
  };
  /* 地面の点 (tx, tz) に落とすための向き */
  W.aimAt = function (nz, tx, tz) {
    var dx = tx - nz.x, dz = tz - nz.z, R = Math.sqrt(dx * dx + dz * dz);
    var yaw = Math.atan2(-dz, dx), tab = W.range(nz.y, 0);
    R = U.clamp(R, tab[0][1], tab[tab.length - 1][1]);
    var pitch = tab[tab.length - 1][0];
    for (var i = 1; i < tab.length; i++) {
      if (R <= tab[i][1]) { var t = (R - tab[i - 1][1]) / Math.max(0.01, tab[i][1] - tab[i - 1][1]); pitch = U.lerp(tab[i - 1][0], tab[i][0], t); break; }
    }
    return { yaw: yaw, pitch: pitch * D };
  };

  function emit(nz, n, dtFrac) {
    var i = head; head = (head + 1) % NP;
    /* ノズルの向きのゆれは、なめらかに変わる（水柱がぎざぎざにならないように） */
    var tt = W.clock || 0;
    var sp = V0 * (0.25 + 0.75 * W.pressure) * (1 + 0.008 * Math.sin(tt * 5.1) + rnd.gauss() * 0.002);
    var jx = 0.004 * Math.sin(tt * 3.7 + 1) + 0.002 * Math.sin(tt * 9.3), jy = 0.005 * Math.sin(tt * 4.3) + 0.002 * Math.sin(tt * 11.1 + 2),
      jz = 0.004 * Math.sin(tt * 3.1 + 4) + rnd.gauss() * 0.0008;
    P.vx[i] = (nz.dx + jx) * sp; P.vy[i] = (nz.dy + jy) * sp; P.vz[i] = (nz.dz + jz) * sp;
    P.x[i] = nz.x + P.vx[i] * dtFrac; P.y[i] = nz.y + P.vy[i] * dtFrac - 0.5 * GRAV * dtFrac * dtFrac; P.z[i] = nz.z + P.vz[i] * dtFrac;
    P.vy[i] -= GRAV * dtFrac;
    P.age[i] = dtFrac; P.on[i] = 1; P.shed[i] = 0; P.seq[i] = seqN++;
  }
  function addDrop(x, y, z, vx, vy, vz, sz, k, splash, life) {
    var i = dHead; dHead = (dHead + 1) % ND;
    Dp.x[i] = x; Dp.y[i] = y; Dp.z[i] = z; Dp.vx[i] = vx; Dp.vy[i] = vy; Dp.vz[i] = vz;
    Dp.sz[i] = sz; Dp.k[i] = k; Dp.splash[i] = splash; Dp.life[i] = life;
  }
  function addVeil(x, y, z, r, a, life) {
    addMist(x, y, z, r, a, life);
    var i = (mHead + NM - 1) % NM;
    M.vx[i] *= 0.35; M.vz[i] *= 0.35; M.vy[i] = 0.08 + rnd() * 0.1;
  }
  function addMist(x, y, z, r, a, life) {
    var i = mHead; mHead = (mHead + 1) % NM;
    M.x[i] = x; M.y[i] = y; M.z[i] = z; M.r[i] = r; M.a[i] = a; M.age[i] = 0; M.life[i] = life;
    M.vx[i] = W.wind.x * 0.6 + rnd.gauss() * 0.5; M.vy[i] = 0.35 + rnd() * 0.4; M.vz[i] = W.wind.z * 0.6 + rnd.gauss() * 0.5;
  }

  /* ---------- 動かす ---------- */
  W.update = function (dt, nz) {
    W.clock = (W.clock || 0) + dt;
    W.pressure = U.approach(W.pressure, W.open, W.open > W.pressure ? 0.9 : 1.6, dt);
    if (W.open < 0.5 && W.pressure < 0.03) W.pressure = 0;
    var i, hits = 0, wx = W.wind.x, wy = W.wind.y, wz = W.wind.z;
    /* 水のかたまり（フレームが長いときは細かく分けて動かす） */
    var nsub = Math.max(1, Math.ceil(dt / 0.0175)), h = dt / nsub;
    for (i = 0; i < NP; i++) {
      if (!P.on[i]) continue;
      var a = P.age[i];
      for (var sb = 0; sb < nsub; sb++) {
        var k = kOf(a + sb * h), rx = P.vx[i] - wx, ry = P.vy[i] - wy, rz = P.vz[i] - wz, sp = Math.sqrt(rx * rx + ry * ry + rz * rz);
        P.vx[i] -= k * sp * rx * h; P.vy[i] -= (GRAV + k * sp * ry) * h; P.vz[i] -= k * sp * rz * h;
        P.x[i] += P.vx[i] * h; P.y[i] += P.vy[i] * h; P.z[i] += P.vz[i] * h;
      }
      P.age[i] = a + dt;
      /* ちぎれて、しずくを落とす */
      var shedRate = 7.5 * U.sstep(0.28, 1.3, a);
      P.shed[i] += shedRate * dt;
      while (P.shed[i] >= 1) {
        P.shed[i] -= 1;
        var spr = 0.6 + 2.2 * U.sat(a / 2.4);
        addDrop(P.x[i] + rnd.gauss() * 0.3, P.y[i] + rnd.gauss() * 0.3, P.z[i] + rnd.gauss() * 0.3,
          P.vx[i] * 0.85 + rnd.gauss() * spr, P.vy[i] * 0.85 + rnd.gauss() * spr, P.vz[i] * 0.85 + rnd.gauss() * spr,
          rnd.range(0.025, 0.06), rnd.range(0.18, 0.4), 0, 6);
      }
      /* 落ちていく水柱のまわりの細かい霧 */
      if (a > 1.5 && rnd() < dt * 1.3) addMist(P.x[i], P.y[i], P.z[i], 1.8, 0.05, rnd.range(5, 8));
      if (P.y[i] <= 0) {
        P.on[i] = 0; hits += 3;
        var lx = P.x[i], lz = P.z[i];
        W.land.x = U.lerp(W.land.x, lx, 0.05); W.land.z = U.lerp(W.land.z, lz, 0.05); W.land.n++;
        GR.wetAt(lx + rnd.gauss() * 0.6, lz + rnd.gauss() * 0.6, rnd.range(1.4, 2.4), 0.16);
        for (var s = 0; s < 6; s++) {
          var ang = rnd() * U.TAU, hv = rnd.range(0.8, 3.2);
          addDrop(lx, 0.02, lz, Math.cos(ang) * hv + P.vx[i] * 0.15, rnd.range(1.5, 4.2), Math.sin(ang) * hv + P.vz[i] * 0.15, rnd.range(0.02, 0.05), 0.35, 1, 1.2);
        }
        if (rnd() < 0.6) addMist(lx + rnd.gauss() * 1.2, rnd.range(0.3, 1.6), lz + rnd.gauss() * 1.2, rnd.range(1.6, 2.8), rnd.range(0.06, 0.1), rnd.range(7, 11));
      } else if (P.age[i] > 9) P.on[i] = 0;
    }
    /* 出す（すでに飛んでいる水を動かしたあとで。フレームの中で出た時刻のぶんだけ先へ置く） */
    var rate = 58 * U.sat(W.pressure * 3);
    W.flow = U.sat(W.pressure * 1.5);
    if (nz && rate > 0) {
      emitAcc += rate * dt;
      while (emitAcc >= 1) { emitAcc -= 1; emit(nz, 0, Math.min(dt, emitAcc / rate)); }
    }
    /* しずく */
    var wetBudget = 30;
    for (i = 0; i < ND; i++) {
      if (Dp.life[i] <= 0) continue;
      var kd = Dp.k[i], qx = Dp.vx[i] - wx, qy = Dp.vy[i] - wy, qz = Dp.vz[i] - wz, q = Math.sqrt(qx * qx + qy * qy + qz * qz);
      Dp.vx[i] -= kd * q * qx * dt; Dp.vy[i] -= (GRAV + kd * q * qy) * dt; Dp.vz[i] -= kd * q * qz * dt;
      Dp.x[i] += Dp.vx[i] * dt; Dp.y[i] += Dp.vy[i] * dt; Dp.z[i] += Dp.vz[i] * dt;
      Dp.life[i] -= dt;
      if (Dp.y[i] <= 0) {
        Dp.life[i] = 0;
        if (!Dp.splash[i]) {
          hits++;
          if (wetBudget > 0 && rnd() < 0.5) { wetBudget--; GR.wetAt(Dp.x[i], Dp.z[i], rnd.range(0.5, 1.1), 0.07); }
          if (rnd() < 0.12) addDrop(Dp.x[i], 0.01, Dp.z[i], rnd.gauss() * 0.8, rnd.range(0.8, 2.0), rnd.gauss() * 0.8, 0.02, 0.4, 1, 0.6);
        }
      }
    }
    W.hitRate = U.approach(W.hitRate, hits / Math.max(dt, 1e-3), 3, dt);
    /* 落ちたあたりには、ゆっくり残る霧のベールができる（止めたあとも少し残る＝虹が見える） */
    if (W.land.n > 0 && W.pressure > 0.4) {
      W.veilT = (W.veilT || 0) - dt;
      if (W.veilT <= 0) {
        W.veilT = 0.16;
        var hh = Math.pow(rnd(), 1.6) * 9;
        addVeil(W.land.x + rnd.gauss() * 3.5 - 1, hh + 0.8, W.land.z + rnd.gauss() * 2.5 - 1.5, rnd.range(2.8, 4.2), rnd.range(0.035, 0.06), rnd.range(13, 18));
      }
    }
    /* 地面の水は広がっていく（手前にも水たまりができる） */
    if (W.land.n > 0 && W.pressure > 0.2) {
      W.spread = Math.min(1, (W.spread || 0) + dt / 22);
      W.spreadT = (W.spreadT || 0) - dt;
      if (W.spreadT <= 0) {
        W.spreadT = 0.05;
        /* 広場はわずかに手前の排水溝へ傾いているので、水は手前へ流れてくる */
        var R = 2 + 19 * W.spread, ang2 = rnd() * U.TAU, rr = Math.sqrt(rnd()) * R;
        GR.wetAt(W.land.x + Math.cos(ang2) * rr * 1.1 - R * 0.2, W.land.z + Math.sin(ang2) * rr * 0.55 - R * 0.75, rnd.range(1.2, 3.0), 0.1);
      }
    }
    /* 霧 */
    var mist = 0;
    for (i = 0; i < NM; i++) {
      if (M.life[i] <= 0) continue;
      M.age[i] += dt;
      if (M.age[i] >= M.life[i]) { M.life[i] = 0; continue; }
      M.vx[i] = U.approach(M.vx[i], wx * 0.8, 0.5, dt); M.vy[i] = U.approach(M.vy[i], 0.12, 0.4, dt); M.vz[i] = U.approach(M.vz[i], wz * 0.8, 0.5, dt);
      M.x[i] += M.vx[i] * dt; M.y[i] += M.vy[i] * dt; M.z[i] += M.vz[i] * dt;
      M.r[i] += dt * 0.6;
      mist += M.a[i] * (1 - M.age[i] / M.life[i]);
    }
    W.mist = mist;
  };

  /* ---------- 描く ---------- */
  var seg = [];
  /* 水柱：出た順に線でつなぐ。年齢で太さ・明るさが変わる。いくつかのまとまりに分けて描く */
  function collect() {
    seg.length = 0;
    var start = head;
    for (var n = 0; n < NP; n++) {
      var i = (start + n) % NP;
      if (P.on[i]) seg.push(i);
    }
    return seg;
  }
  var puffLit = null, puffKey = '';
  function litPuff() {
    var key = Math.round(SK.elDeg * 2);
    if (key !== puffKey || !puffLit) {
      puffKey = key;
      puffLit = puffLit || U.canvas(64, 64);
      var x = puffLit.getContext('2d');
      x.globalCompositeOperation = 'copy'; x.drawImage(puff, 0, 0);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = U.css(U.mix3(SK.lit([0.96, 0.97, 1.0], -0.2, 0.3, -0.9), SK.cols[2], 0.12));
      x.fillRect(0, 0, 64, 64);
      x.globalCompositeOperation = 'source-over';
    }
    return puffLit;
  }
  W.draw = function (ctx, lod, t) {
    if (W.pressure <= 0 && !anyDrops()) return;
    cam.screen(ctx);
    var col = SK.lit([1, 1, 1], -0.3, 0.3, -0.9), shade = SK.lit([0.80, 0.85, 0.92], 0.2, -0.6, -0.6, 0.9);
    var cLit = U.css(col), cSh = U.css(shade), cCore = U.css(U.mix3(col, [1, 1, 1], 0.5));
    var s = collect(), i, j;
    /* 1. ひろがった水のやわらかなかさ（しぶきの雲） */
    if (lod > 0) {
      var pf = litPuff();
      for (j = 0; j < s.length; j++) {
        i = s[j];
        var ag = P.age[i];
        if (ag < 0.3) continue;
        var al = 0.13 * U.sstep(0.3, 0.9, ag) * (1 - U.sstep(2.4, 4.6, ag));
        if (al < 0.01) continue;
        cam.P(P.x[i], P.y[i], P.z[i], o);
        var r = (0.35 + 1.9 * U.sstep(0.3, 3.2, ag)) * o.s;
        ctx.globalAlpha = al;
        ctx.drawImage(pf, o.x - r, o.y - r, r * 2, r * 2);
      }
    }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    /* 2. 本体 → 3. 芯（明るい、若い部分だけ） */
    var layers = [
      { w: function (a) { return 0.22 + 1.0 * U.sstep(0.1, 2.4, a); }, al: function (a) { return 0.5 * (1 - U.sstep(0.9, 3.2, a)); }, c: lod > 0 ? cSh : cLit },
      { w: function (a) { return 0.13 + 0.3 * U.sstep(0, 1.3, a); }, al: function (a) { return 0.92 * (1 - U.sstep(0.35, 1.75, a)); }, c: cCore }
    ];
    if (lod === 0) layers.length = 1;
    for (var L = 0; L < layers.length; L++) {
      var Ly = layers[L];
      ctx.strokeStyle = Ly.c;
      var prev = -1, prevSeq = -9, bin = -1;
      for (j = 0; j < s.length; j++) {
        i = s[j];
        var a = P.age[i], b = Math.min(18, Math.floor(a / 0.2));
        cam.P(P.x[i], P.y[i], P.z[i], o);
        var cont = prev >= 0 && P.seq[i] - prevSeq < 2.5;
        if (!cont || b !== bin) {
          if (bin >= 0) ctx.stroke();
          var al2 = Ly.al(a);
          if (al2 < 0.01) { prev = -1; bin = -1; prevSeq = P.seq[i]; continue; }
          ctx.globalAlpha = al2;
          ctx.lineWidth = Math.max(1, Ly.w(a) * o.s);
          ctx.beginPath();
          if (cont) { cam.P(P.x[prev], P.y[prev], P.z[prev], o2); ctx.moveTo(o2.x, o2.y); ctx.lineTo(o.x, o.y); }
          else ctx.moveTo(o.x, o.y);
          bin = b;
        } else ctx.lineTo(o.x, o.y);
        prev = i; prevSeq = P.seq[i];
      }
      if (bin >= 0) ctx.stroke();
    }
    /* 4. ほつれた水のすじ（空気にちぎられはじめたところ） */
    if (lod > 1) {
      ctx.strokeStyle = cLit; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
      for (var f = 0; f < 4; f++) {
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        var started = false, pS = -9;
        for (j = 0; j < s.length; j++) {
          i = s[j];
          var ag2 = P.age[i];
          if (ag2 < 0.35 || ag2 > 2.4 || P.seq[i] - pS > 2.5) { started = false; pS = P.seq[i]; if (ag2 < 0.35 || ag2 > 2.4) continue; }
          var wdt = (0.2 + 1.0 * U.sstep(0.1, 2.4, ag2)) * 0.55;
          var off = Math.sin(P.seq[i] * 0.21 + f * 1.7 + t * 2.3) * wdt * (f % 2 ? 1 : -0.8);
          cam.P(P.x[i], P.y[i] + off, P.z[i] - off * 0.5, o);
          if (!started) { ctx.moveTo(o.x, o.y); started = true; } else ctx.lineTo(o.x, o.y);
          pS = P.seq[i];
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    /* 5. しずく：短い線（動きのぶれ） */
    drawDrops(ctx, cLit, lod);
  };
  function anyDrops() { for (var i = 0; i < ND; i += 7) if (Dp.life[i] > 0) return true; return false; }
  function drawDrops(ctx, css, lod) {
    var stepI = lod > 0 ? 1 : 2;
    ctx.strokeStyle = css;
    for (var pass = 0; pass < 2; pass++) {
      ctx.globalAlpha = pass ? 0.75 : 0.45;
      ctx.lineWidth = pass ? 1.6 : 1.0;
      ctx.beginPath();
      for (var i = 0; i < ND; i += stepI) {
        if (Dp.life[i] <= 0) continue;
        var big = Dp.sz[i] > 0.045 ? 1 : 0;
        if (big !== pass) continue;
        cam.P(Dp.x[i], Dp.y[i], Dp.z[i], o);
        var bl = 0.022;
        cam.P(Dp.x[i] - Dp.vx[i] * bl, Dp.y[i] - Dp.vy[i] * bl, Dp.z[i] - Dp.vz[i] * bl, o2);
        ctx.moveTo(o2.x, o2.y); ctx.lineTo(o.x + 0.01, o.y + 0.3);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- 霧と虹（画面の 1/4 の大きさの絵で） ---------- */
  var mc, mx, rc, rx, puff, MS = 0.25, bowKey = '', lut = null, bb = [0, 0, 0, 0];
  function grow(x0, y0, x1, y1) {
    if (x0 < bb[0]) bb[0] = x0;
    if (y0 < bb[1]) bb[1] = y0;
    if (x1 > bb[2]) bb[2] = x1;
    if (y1 > bb[3]) bb[3] = y1;
  }
  W.initMist = function () {
    mc = U.canvas(4, 4); mx = mc.getContext('2d');
    rc = U.canvas(4, 4); rx = rc.getContext('2d');
    puff = U.canvas(64, 64);
    var p = puff.getContext('2d'), gr = p.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    p.fillStyle = gr; p.fillRect(0, 0, 64, 64);
    lut = buildLut();
  };
  function sizeLayers() {
    var w = Math.max(16, Math.round(V.W * MS)), h = Math.max(16, Math.round(V.H * MS));
    if (mc.width !== w || mc.height !== h) {
      mc.width = rc.width = w; mc.height = rc.height = h; bowKey = '';
    }
  }
  /* 虹の色の表：太陽と反対の点からの角度（30°〜56°、0.2°ごと）。
     主虹（赤が外側 42.4°、紫が内側 40.5°）、副虹（色が逆、約51°、うすい）、主虹の内側は少し明るい。 */
  var TH0 = 30, TH1 = 56, TSTEP = 0.2;
  function buildLut() {
    var waves = [[42.37, [1, 0, 0]], [42.2, [1, 0.22, 0]], [41.95, [1, 0.55, 0]], [41.72, [0.95, 0.9, 0]], [41.38, [0.15, 1, 0.12]],
      [41.03, [0, 0.62, 1]], [40.72, [0.1, 0.2, 1]], [40.45, [0.42, 0, 0.9]]];
    var n = Math.round((TH1 - TH0) / TSTEP) + 1, L = [], i, k, mx2 = 0;
    for (i = 0; i < n; i++) {
      var th = TH0 + i * TSTEP, r = 0, gg = 0, b = 0;
      for (k = 0; k < waves.length; k++) {
        var d1 = (th - waves[k][0]) / 0.42, e1 = Math.exp(-d1 * d1);
        var th2 = 50.4 + (42.37 - waves[k][0]) * 1.75, d2 = (th - th2) / 0.6, e2 = 0.2 * Math.exp(-d2 * d2);
        var c = waves[k][1];
        r += c[0] * (e1 + e2); gg += c[1] * (e1 + e2); b += c[2] * (e1 + e2);
      }
      var inner = th < 40.6 ? 0.55 * Math.exp(-(40.6 - th) / 3.5) : 0;
      r += inner; gg += inner; b += inner;
      L.push([th, r, gg, b]);
      mx2 = Math.max(mx2, r, gg, b);
    }
    for (i = 0; i < n; i++) { L[i][1] /= mx2; L[i][2] /= mx2; L[i][3] /= mx2; }
    return L;
  }
  /* 虹は、太陽と反対の点を中心にした円（画面の上では、虹の頂上で合わせた円で近似）。
     円の半径は角度ごとに像面の上で計算して、放射状のグラデーションの色の止まりにする */
  var bowGrad = null;
  function makeBowGrad() {
    var el = Math.max(0.5, SK.elDeg) * D, az = SK.az, ca = Math.cos(az), k = MS;
    var ua = Math.tan(az), va = -Math.tan(el) / ca;
    var cx = (cam.ox + cam.f * ua) * k, cy = (cam.oy - cam.f * va) * k;
    function rad(thDeg) { var a = thDeg * D - el; if (a > 1.45) a = 1.45; return (Math.tan(a) + Math.tan(el)) / ca * cam.f * k; }
    var r0 = rad(TH0), r1 = rad(TH1);
    var gr = rx.createRadialGradient(cx, cy, Math.max(0, r0), cx, cy, r1);
    var sc = SK.sunCol, inten = SK.sunI, sr = sc[0] * inten, sg = sc[1] * inten, sb = sc[2] * inten;
    for (var i = 0; i < lut.length; i++) {
      var q = lut[i], r = q[1] * sr, gg = q[2] * sg, b = q[3] * sb, m = Math.max(r, gg, b, 1e-4);
      var t = (rad(q[0]) - r0) / (r1 - r0);
      gr.addColorStop(U.clamp(t, 0, 1), 'rgba(' + Math.round(r / m * 255) + ',' + Math.round(gg / m * 255) + ',' + Math.round(b / m * 255) + ',' + Math.min(1, m * 1.5).toFixed(3) + ')');
    }
    bowGrad = gr;
  }

  /* 霧を描く。虹の強さ bowK（0..1） */
  W.drawMist = function (ctx, t, bowK) {
    if (W.mist < 0.002 && W.pressure < 0.05) return;
    sizeLayers();
    mx.setTransform(1, 0, 0, 1, 0, 0);
    mx.globalCompositeOperation = 'source-over';
    mx.clearRect(0, 0, mc.width, mc.height);
    var i, k = MS;
    bb[0] = bb[1] = 1e9; bb[2] = bb[3] = -1e9;
    /* 残る霧 */
    for (i = 0; i < NM; i++) {
      if (M.life[i] <= 0) continue;
      var u = M.age[i] / M.life[i], a = M.a[i] * U.sstep(0, 0.12, u) * (1 - U.sstep(0.45, 1, u));
      if (a < 0.003 || M.z[i] < 1) continue;
      cam.P(M.x[i], M.y[i], M.z[i], o);
      var r = M.r[i] * o.s * k;
      mx.globalAlpha = Math.min(1, a);
      mx.drawImage(puff, o.x * k - r, o.y * k - r, r * 2, r * 2);
      grow(o.x * k - r, o.y * k - r, o.x * k + r, o.y * k + r);
    }
    /* 落ちていく水柱のまわりのしぶきの雲（毎回、水柱の位置に） */
    var s = collect();
    for (var j = 0; j < s.length; j += 2) {
      i = s[j];
      var ag = P.age[i];
      if (ag < 1.2) continue;
      var aa = 0.07 * U.sstep(1.2, 2.4, ag);
      cam.P(P.x[i], P.y[i], P.z[i], o);
      var rr = (1.2 + 1.4 * U.sat((ag - 1.2) / 2)) * o.s * k;
      mx.globalAlpha = aa;
      mx.drawImage(puff, o.x * k - rr, o.y * k - rr * 1.3, rr * 2, rr * 2.6);
      grow(o.x * k - rr, o.y * k - rr * 1.3, o.x * k + rr, o.y * k + rr * 1.3);
    }
    mx.globalAlpha = 1;
    /* 霧のある長方形（この外は描かない） */
    var bx0 = Math.max(0, Math.floor(bb[0]) - 2), by0 = Math.max(0, Math.floor(bb[1]) - 2);
    var bx1 = Math.min(mc.width, Math.ceil(bb[2]) + 2), by1 = Math.min(mc.height, Math.ceil(bb[3]) + 2);
    if (bx1 - bx0 < 1 || by1 - by0 < 1) return;
    var bw = bx1 - bx0, bh = by1 - by0;
    /* 虹：虹の絵を、霧のあるところだけ残す */
    var bowOn = bowK > 0.01 && SK.sunI > 0.05;
    if (bowOn) {
      var key = Math.round(SK.elDeg * 10) + ':' + Math.round(cam.f) + ':' + Math.round(cam.ox) + ':' + Math.round(cam.oy) + ':' + mc.width;
      if (key !== bowKey) { bowKey = key; makeBowGrad(); }
      rx.globalCompositeOperation = 'copy';
      rx.fillStyle = bowGrad;
      rx.fillRect(bx0, by0, bw, bh);
      rx.globalCompositeOperation = 'destination-in';
      rx.drawImage(mc, bx0, by0, bw, bh, bx0, by0, bw, bh);
      rx.globalCompositeOperation = 'source-over';
    }
    /* 霧の色：日なたの白（夕方はあたたかい色） */
    mx.globalCompositeOperation = 'source-in';
    mx.fillStyle = U.css(U.mix3(SK.lit([0.97, 0.98, 1.0], -0.2, 0.4, -0.9), SK.cols[1], 0.15));
    mx.fillRect(bx0, by0, bw, bh);
    mx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.85;
    var sx = V.canvas.width / mc.width, sy = V.canvas.height / mc.height;
    ctx.drawImage(mc, bx0, by0, bw, bh, bx0 * sx, by0 * sy, bw * sx, bh * sy);
    if (bowOn) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = U.clamp(bowK, 0, 1) * 0.95;
      ctx.drawImage(rc, bx0, by0, bw, bh, bx0 * sx, by0 * sy, bw * sx, bh * sy);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  };

  /* 確認用：いまの虹の見えぐあい（霧と虹の位置が重なっている量） */
  W.stats = function () {
    var np = 0, nd = 0, nm = 0, i;
    for (i = 0; i < NP; i++) np += P.on[i];
    for (i = 0; i < ND; i++) if (Dp.life[i] > 0) nd++;
    for (i = 0; i < NM; i++) if (M.life[i] > 0) nm++;
    return { parcels: np, drops: nd, mist: nm, mistAmt: +W.mist.toFixed(3), land: [+W.land.x.toFixed(1), +W.land.z.toFixed(1)] };
  };
})(window);
