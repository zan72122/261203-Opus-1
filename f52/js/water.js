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
    age: new Float32Array(NP), on: new Uint8Array(NP), shed: new Float32Array(NP), seq: new Float32Array(NP),
    pw: new Float32Array(NP), fog: new Uint8Array(NP), ball: new Uint8Array(NP)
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
  /* 遊びのための水の性質 */
  W.power = 1;         /* 水の勢い（ポンプの圧）。0.62 弱い・1 ちょうど・1.28 強い・1.55 強すぎ */
  W.fog = 0;           /* 1：霧のノズル（ひろがる・遠くへ届かない・霧がたくさん） */
  W.pulse = 0;         /* 連打のあと：水がおだんごになって出る残り時間 */
  W.leak = null;       /* ホースが外れたとき、外れた口 {x,y,z} から水がふき出す */
  W.hit = null;        /* 物への当たり判定 (x,y,z,pw,fog) → true で、そこでしぶき */
  W.onLand = null;     /* 地面に落ちたとき (x,z,pw,fog) */
  W.bowAmt = 0;        /* 霧が虹の角度（太陽と反対の点から約42°）にある量 */
  W.landed = 0;        /* 落ちた水の量（水たまりの目安） */
  W.topY = 0;          /* 飛んでいる水のいちばん高い所 */

  W.reset = function () {
    P.on.fill(0); Dp.life.fill(0); M.life.fill(0); M.age.fill(0);
    W.pressure = 0; W.open = 0; emitAcc = 0; W.mist = 0; W.hitRate = 0;
    W.land.n = 0; W.spread = 0; W.spreadT = 0;
    W.power = 1; W.fog = 0; W.pulse = 0; W.leak = null; W.bowAmt = 0; W.landed = 0; leakAcc = 0;
  };

  /* 空気の抵抗：水柱はちぎれるほど強くなる */
  function kOf(age) { var s = U.sat(age / 1.05); s = s * s * (3 - 2 * s); return 0.006 + 0.07 * s; }
  /* 霧のノズルの水は、すぐにちぎれて止まりやすい */
  function kP(i, a) { return P.fog[i] ? kOf(a * 2.4 + 0.45) * 1.35 : kOf(a); }
  var leakAcc = 0, gap = false;

  /* ---- ねらい：射程の表（高さ h から、仰角ごとの水平の距離） ---- */
  var tabs = {};
  function simRange(h, pitch, v0, fog) {
    var x = 0, y = h, vx = v0 * Math.cos(pitch), vy = v0 * Math.sin(pitch), t = 0, dt = 1 / 60;
    while (y > 0 && t < 12) {
      var k = fog ? kOf(t * 2.4 + 0.45) * 1.35 : kOf(t), sp = Math.sqrt(vx * vx + vy * vy);
      vx += (-k * sp * vx) * dt; vy += (-GRAV - k * sp * vy) * dt;
      x += vx * dt; y += vy * dt; t += dt;
    }
    return x;
  }
  /* 霧のノズルは遠くへ飛ばないので、べつの表。pw：勢い（ふつうの水は「ちょうど」の 1 で考える） */
  W.range = function (h, fog, pw) {
    h = Math.max(0.3, h);
    pw = Math.round((pw || 1) * 10) / 10;
    var key = (fog ? 'f' : 'j') + pw, tb = tabs[key] || (tabs[key] = { h: -1, t: [] });
    if (Math.abs(h - tb.h) > 0.5) {
      tb.h = h; tb.t.length = 0;
      var best = -1;
      for (var p = -80; p <= 20; p += 4) {
        var r = simRange(h, p * D, (fog ? V0 * 0.72 : V0) * pw, fog);
        /* 射程がのびなくなったら（霧は上へ向けても遠くへ行かない）そこで打ち切る */
        if (r <= best + 0.05) break;
        best = r; tb.t.push([p, r]);
      }
    }
    return tb.t;
  };
  /* 地面の点 (tx, tz)（高さ ty）に落とすための向き。ふつうの水は「ちょうど」の圧で考える
     （だから、弱いと手前に落ち、強いと向こうへ飛びこす）。霧はいまの勢いで、とどく所まで */
  W.aimAt = function (nz, tx, tz, ty) {
    var dx = tx - nz.x, dz = tz - nz.z, R = Math.sqrt(dx * dx + dz * dz);
    var yaw = Math.atan2(-dz, dx), tab = W.range(nz.y - (ty || 0), W.fog, W.fog ? W.power : 1);
    R = U.clamp(R, tab[0][1], tab[tab.length - 1][1]);
    var pitch = tab[tab.length - 1][0];
    for (var i = 1; i < tab.length; i++) {
      if (R <= tab[i][1]) { var t = (R - tab[i - 1][1]) / Math.max(0.01, tab[i][1] - tab[i - 1][1]); pitch = U.lerp(tab[i - 1][0], tab[i][0], t); break; }
    }
    return { yaw: yaw, pitch: pitch * D };
  };

  function emit(nz, n, dtFrac, fog, pw, sp0, ball) {
    var i = head; head = (head + 1) % NP;
    /* ノズルの向きのゆれは、なめらかに変わる（水柱がぎざぎざにならないように） */
    var tt = W.clock || 0;
    var sp = (sp0 || V0 * pw * (0.25 + 0.75 * W.pressure)) * (1 + 0.008 * Math.sin(tt * 5.1) + rnd.gauss() * 0.002);
    var jx = 0.004 * Math.sin(tt * 3.7 + 1) + 0.002 * Math.sin(tt * 9.3), jy = 0.005 * Math.sin(tt * 4.3) + 0.002 * Math.sin(tt * 11.1 + 2),
      jz = 0.004 * Math.sin(tt * 3.1 + 4) + rnd.gauss() * 0.0008;
    /* 強すぎると水柱がふるえる */
    var sh = U.sat((pw - 1.3) * 3) * 0.02;
    jx += sh * Math.sin(tt * 31); jy += sh * Math.sin(tt * 27 + 1);
    if (fog) { jx += rnd.gauss() * 0.15; jy += rnd.gauss() * 0.15; jz += rnd.gauss() * 0.15; sp *= 0.72 * rnd.range(0.82, 1.12); seqN += 4; }
    /* おだんご：まとめて出る水。少しずつばらけて、まるいかたまりになる */
    if (ball) { jx += rnd.gauss() * 0.014; jy += rnd.gauss() * 0.014; jz += rnd.gauss() * 0.014; sp *= 1 + rnd.gauss() * 0.012; seqN += 4; }
    P.vx[i] = (nz.dx + jx) * sp; P.vy[i] = (nz.dy + jy) * sp; P.vz[i] = (nz.dz + jz) * sp;
    P.x[i] = nz.x + P.vx[i] * dtFrac; P.y[i] = nz.y + P.vy[i] * dtFrac - 0.5 * GRAV * dtFrac * dtFrac; P.z[i] = nz.z + P.vz[i] * dtFrac;
    P.vy[i] -= GRAV * dtFrac;
    P.age[i] = dtFrac; P.on[i] = 1; P.shed[i] = 0; P.seq[i] = seqN++;
    P.pw[i] = pw; P.fog[i] = fog ? 1 : 0; P.ball[i] = ball ? 1 : 0;
  }
  function addDrop(x, y, z, vx, vy, vz, sz, k, splash, life) {
    var i = dHead; dHead = (dHead + 1) % ND;
    Dp.x[i] = x; Dp.y[i] = y; Dp.z[i] = z; Dp.vx[i] = vx; Dp.vy[i] = vy; Dp.vz[i] = vz;
    Dp.sz[i] = sz; Dp.k[i] = k; Dp.splash[i] = splash; Dp.life[i] = life;
  }
  /* 外から霧を足す（夕方の虹の見せ場） */
  W.puff = function (x, y, z, r, a, life) { addVeil(x, y, z, r, a, life); };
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
    var tbx = HS.truck && HS.truck.box ? HS.truck.box() : null;
    /* 水のかたまり（フレームが長いときは細かく分けて動かす） */
    var nsub = Math.max(1, Math.ceil(dt / 0.0175)), h = dt / nsub;
    for (i = 0; i < NP; i++) {
      if (!P.on[i]) continue;
      var a = P.age[i];
      for (var sb = 0; sb < nsub; sb++) {
        var k = kP(i, a + sb * h), rx = P.vx[i] - wx, ry = P.vy[i] - wy, rz = P.vz[i] - wz, sp = Math.sqrt(rx * rx + ry * ry + rz * rz);
        P.vx[i] -= k * sp * rx * h; P.vy[i] -= (GRAV + k * sp * ry) * h; P.vz[i] -= k * sp * rz * h;
        P.x[i] += P.vx[i] * h; P.y[i] += P.vy[i] * h; P.z[i] += P.vz[i] * h;
      }
      P.age[i] = a + dt;
      /* ちぎれて、しずくを落とす */
      var fg = P.fog[i];
      var shedRate = fg ? 9 * U.sstep(0.02, 0.25, a) : 7.5 * U.sstep(0.28, 1.3, a);
      P.shed[i] += shedRate * dt;
      while (P.shed[i] >= 1) {
        P.shed[i] -= 1;
        var spr = fg ? 1.2 + 1.5 * U.sat(a / 1.2) : 0.6 + 2.2 * U.sat(a / 2.4);
        addDrop(P.x[i] + rnd.gauss() * 0.3, P.y[i] + rnd.gauss() * 0.3, P.z[i] + rnd.gauss() * 0.3,
          P.vx[i] * 0.85 + rnd.gauss() * spr, P.vy[i] * 0.85 + rnd.gauss() * spr, P.vz[i] * 0.85 + rnd.gauss() * spr,
          rnd.range(0.025, 0.06), rnd.range(0.18, 0.4), 0, 6);
      }
      /* 落ちていく水柱のまわりの細かい霧（霧のノズルはずっと多い） */
      if (fg ? a > 0.25 && rnd() < dt * 2.6 : a > 1.5 && rnd() < dt * 1.3) addMist(P.x[i], P.y[i], P.z[i], fg ? 2.3 : 1.8, fg ? 0.07 : 0.05, rnd.range(5, 9));
      /* 物に当たる（的・看板・植木・消防車・隊員・木…） */
      if (W.hit && P.y[i] < 13 && W.hit(P.x[i], P.y[i], P.z[i], P.pw[i], fg, P.vx[i], P.vz[i])) {
        P.on[i] = 0; hits += 2;
        for (var s2 = 0; s2 < 4; s2++) {
          var an2 = rnd() * U.TAU, hv2 = rnd.range(0.6, 2.4) * (0.6 + 0.5 * P.pw[i]);
          addDrop(P.x[i], P.y[i], P.z[i], Math.cos(an2) * hv2 - P.vx[i] * 0.08, rnd.range(1.0, 3.4), Math.sin(an2) * hv2, rnd.range(0.02, 0.045), 0.35, 1, 1.3);
        }
        if (rnd() < 0.05) addMist(P.x[i], P.y[i] + 0.3, P.z[i], rnd.range(1.0, 1.6), 0.04, rnd.range(3, 5));
        continue;
      }
      if (P.y[i] <= 0) {
        P.on[i] = 0; hits += 3;
        var lx = P.x[i], lz = P.z[i];
        W.landed += 1;
        if (W.onLand) W.onLand(lx, lz, P.pw[i], fg);
        W.land.x = U.lerp(W.land.x, lx, 0.05); W.land.z = U.lerp(W.land.z, lz, 0.05); W.land.n++;
        GR.wetAt(lx + rnd.gauss() * 0.6, lz + rnd.gauss() * 0.6, rnd.range(1.4, 2.4), 0.16);
        for (var s = 0; s < 6; s++) {
          var ang = rnd() * U.TAU, hv = rnd.range(0.8, 3.2);
          addDrop(lx, 0.02, lz, Math.cos(ang) * hv + P.vx[i] * 0.15, rnd.range(1.5, 4.2), Math.sin(ang) * hv + P.vz[i] * 0.15, rnd.range(0.02, 0.05), 0.35, 1, 1.2);
        }
        /* 手前（消防車のそば）に落ちる水の霧は、画面で大きく見えるのでうすく少なく */
        var nearK = (tbx && lx > tbx.x0 - 2 && lx < tbx.x1 + 4 && lz > tbx.z0 - 8 && lz < tbx.z1 + 3) ? 0.25 : 1;
        if (rnd() < 0.45 * nearK) addMist(lx + rnd.gauss() * 1.2, rnd.range(0.6, 2.2), lz + rnd.gauss() * 1.2, rnd.range(1.6, 2.6), rnd.range(0.035, 0.065) * (0.5 + 0.5 * nearK), rnd.range(7, 11));
      } else if (P.age[i] > 9) P.on[i] = 0;
    }
    /* 出す（すでに飛んでいる水を動かしたあとで。フレームの中で出た時刻のぶんだけ先へ置く） */
    var rate = 58 * U.sat(W.pressure * 3);
    W.flow = U.sat(W.pressure * 1.5) * (0.75 + 0.25 * W.power);
    /* 連打のあと：水は「ドッ、ドッ」とおだんごになって出る */
    var gate = true;
    if (W.pulse > 0) {
      W.pulse -= dt;
      var ph = Math.sin(W.clock * U.TAU * 2.2);
      gate = false;
      if (ph > 0.2) {
        if (!W.ballOut && nz && rate > 0) {
          /* ためた水を、まとめて「ドッ」と出す */
          W.ballOut = true; W.balls = (W.balls || 0) + 1;
          var nb = W.fog ? 10 : 14;
          for (var bi = 0; bi < nb; bi++) emit(nz, 0, rnd() * Math.min(dt, 0.03), W.fog, W.power, 0, !W.fog);
          seqN += 6;
        }
      } else W.ballOut = false;
    }
    if (!gate) gap = true;
    if (nz && rate > 0 && gate) {
      if (gap) { seqN += 6; gap = false; }
      emitAcc += rate * dt;
      while (emitAcc >= 1) { emitAcc -= 1; emit(nz, 0, Math.min(dt, emitAcc / rate), W.fog, W.power); }
    }
    /* 外れたホースの口から、くねくねとふき出す水 */
    if (W.leak) {
      var L = W.leak, lr = 34;
      leakAcc += lr * dt;
      while (leakAcc >= 1) {
        leakAcc -= 1;
        var th = W.clock * 1.7 + Math.sin(W.clock * 3.1) * 1.2, up = 0.75 + 0.2 * Math.sin(W.clock * 2.3);
        var lnz = { x: L.x, y: L.y, z: L.z, dx: Math.cos(th) * (1 - up * 0.6), dy: up, dz: Math.sin(th) * (1 - up * 0.6) };
        var ln = Math.sqrt(lnz.dx * lnz.dx + lnz.dy * lnz.dy + lnz.dz * lnz.dz);
        lnz.dx /= ln; lnz.dy /= ln; lnz.dz /= ln;
        emit(lnz, 0, Math.min(dt, leakAcc / lr), 0, 0.45, rnd.range(6.2, 7.6));
      }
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
        var vk = (tbx && W.land.x > tbx.x0 - 2 && W.land.x < tbx.x1 + 4 && W.land.z > tbx.z0 - 8 && W.land.z < tbx.z1 + 3) ? 0.15 : 1;
        addVeil(W.land.x + rnd.gauss() * 3.5 - 1, hh + 0.8, W.land.z + rnd.gauss() * 2.5 - 1.5, rnd.range(2.8, 4.2), rnd.range(0.035, 0.06) * vk, rnd.range(13, 18));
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
    /* 霧。太陽と反対の点から 42° 前後の所にある霧の量も数える（虹が見える量） */
    var mist = 0, bow = 0, L0 = -SK.L[0], L1 = -SK.L[1], L2 = -SK.L[2];
    for (i = 0; i < NM; i++) {
      if (M.life[i] <= 0) continue;
      M.age[i] += dt;
      if (M.age[i] >= M.life[i]) { M.life[i] = 0; continue; }
      M.vx[i] = U.approach(M.vx[i], wx * 0.8, 0.5, dt); M.vy[i] = U.approach(M.vy[i], 0.12, 0.4, dt); M.vz[i] = U.approach(M.vz[i], wz * 0.8, 0.5, dt);
      M.x[i] += M.vx[i] * dt; M.y[i] += M.vy[i] * dt; M.z[i] += M.vz[i] * dt;
      M.r[i] += dt * 0.6;
      var am = M.a[i] * (1 - M.age[i] / M.life[i]);
      mist += am;
      var ex = M.x[i] - cam.ex, ey = M.y[i] - cam.ey, ez = M.z[i];
      if (ez > 1) {
        var cs = (ex * L0 + ey * L1 + ez * L2) / Math.sqrt(ex * ex + ey * ey + ez * ez), thd = Math.acos(U.clamp(cs, -1, 1)) / D - 41.5;
        bow += am * Math.exp(-thd * thd / 9) * Math.min(2.5, M.r[i] * 0.5);
      }
    }
    /* 落ちてくる水のつぶ（ちぎれた水柱）にも虹は出る。霧のノズルの細かいつぶはよく光る */
    var top = 0;
    for (i = 0; i < NP; i++) {
      if (!P.on[i]) continue;
      if (P.y[i] > top) top = P.y[i];
      var ag = P.age[i], fgp = P.fog[i];
      if (ag < (fgp ? 0.3 : 1.0)) continue;
      var px = P.x[i] - cam.ex, py = P.y[i] - cam.ey, pz = P.z[i];
      if (pz < 1) continue;
      var c2 = (px * L0 + py * L1 + pz * L2) / Math.sqrt(px * px + py * py + pz * pz), th2 = Math.acos(U.clamp(c2, -1, 1)) / D - 41.5;
      bow += (fgp ? 0.16 : 0.06) * Math.exp(-th2 * th2 / 9) * U.sstep(1.0, 2.0, fgp ? ag + 0.8 : ag);
    }
    W.topY = top;
    W.mist = mist;
    W.bowAmt = bow;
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
    if (W.pressure <= 0 && !W.leak && !anyDrops() && !anyParcels()) return;
    cam.screen(ctx);
    var col = SK.lit([1, 1, 1], -0.3, 0.3, -0.9), shade = SK.lit([0.80, 0.85, 0.92], 0.2, -0.6, -0.6, 0.9);
    var cLit = U.css(col), cSh = U.css(shade), cCore = U.css(U.mix3(col, [1, 1, 1], 0.5));
    var s = collect(), i, j;
    /* 1. ひろがった水のやわらかなかさ（しぶきの雲） */
    if (lod > 0) {
      var pf = litPuff();
      for (j = 0; j < s.length; j++) {
        i = s[j];
        var ag = P.age[i], fp = P.fog[i];
        if (ag < (fp ? 0.03 : 0.3)) continue;
        var al = fp ? 0.2 * U.sstep(0.03, 0.3, ag) * (1 - U.sstep(1.6, 3.6, ag)) : 0.13 * U.sstep(0.3, 0.9, ag) * (1 - U.sstep(2.4, 4.6, ag)) * (0.4 + 0.6 * U.sstep(0.3, 3, P.y[i]));
        if (al < 0.01) continue;
        cam.P(P.x[i], P.y[i], P.z[i], o);
        var r = (fp ? 0.3 + 2.4 * U.sstep(0.03, 1.6, ag) : 0.35 + 1.9 * U.sstep(0.3, 3.2, ag)) * o.s;
        ctx.globalAlpha = al;
        ctx.drawImage(pf, o.x - r, o.y - r, r * 2, r * 2);
      }
    }
    /* 1b. 水のおだんご（まるい水のかたまり） */
    var anyBall = false;
    for (j = 0; j < s.length; j++) if (P.ball[s[j]]) { anyBall = true; break; }
    if (anyBall) {
      for (var bp = 0; bp < 2; bp++) {
        ctx.fillStyle = bp ? cCore : cSh;
        for (j = 0; j < s.length; j++) {
          i = s[j];
          if (!P.ball[i]) continue;
          var bag = P.age[i], bal = (bp ? 0.75 : 0.45) * (1 - U.sstep(2.2, 3.6, bag));
          if (bal < 0.01) continue;
          cam.P(P.x[i], P.y[i], P.z[i], o);
          var br = (bp ? 0.2 : 0.32) * (1 + 0.6 * U.sstep(0, 2.5, bag)) * o.s;
          ctx.globalAlpha = bal;
          ctx.beginPath(); ctx.arc(o.x, o.y, Math.max(1.5, br), 0, U.TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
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
        if (P.fog[i] || P.ball[i]) { if (bin >= 0) ctx.stroke(); prev = -1; bin = -1; prevSeq = -9; continue; }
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
          var ag2 = P.fog[i] || P.ball[i] ? 9 : P.age[i];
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
  function anyParcels() { for (var i = 0; i < NP; i += 3) if (P.on[i]) return true; return false; }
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
    lut = buildLut(0.2); lut2 = buildLut(0.6);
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
  var lut2 = null;
  function buildLut(sec) {
    var waves = [[42.37, [1, 0, 0]], [42.2, [1, 0.22, 0]], [41.95, [1, 0.55, 0]], [41.72, [0.95, 0.9, 0]], [41.38, [0.15, 1, 0.12]],
      [41.03, [0, 0.62, 1]], [40.72, [0.1, 0.2, 1]], [40.45, [0.42, 0, 0.9]]];
    var n = Math.round((TH1 - TH0) / TSTEP) + 1, L = [], i, k, mx2 = 0;
    for (i = 0; i < n; i++) {
      var th = TH0 + i * TSTEP, r = 0, gg = 0, b = 0;
      for (k = 0; k < waves.length; k++) {
        var d1 = (th - waves[k][0]) / 0.42, e1 = Math.exp(-d1 * d1);
        var th2 = 50.4 + (42.37 - waves[k][0]) * 1.75, d2 = (th - th2) / 0.6, e2 = sec * Math.exp(-d2 * d2);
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
    var sc = SK.sunCol, inten = SK.sunI, sr = sc[0] * inten, sg = sc[1] * inten, sb = sc[2] * inten, L = W.dbl ? lut2 : lut;
    for (var i = 0; i < L.length; i++) {
      var q = L[i], r = q[1] * sr, gg = q[2] * sg, b = q[3] * sb, m = Math.max(r, gg, b, 1e-4);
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
      var ag = P.age[i] + (P.fog[i] ? 0.9 : 0);
      if (ag < 1.2) continue;
      /* 地面すれすれでは薄く（落ちたところの的や植木ばちが見えるように） */
      var aa = (P.fog[i] ? 0.1 : 0.07) * U.sstep(1.2, 2.4, ag) * (0.35 + 0.65 * U.sstep(0.5, 3.5, P.y[i]));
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
      var key = (W.dbl ? 'd' : 's') + Math.round(SK.elDeg * 10) + ':' + Math.round(cam.f) + ':' + Math.round(cam.ox) + ':' + Math.round(cam.oy) + ':' + mc.width;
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
    var cov = 0, zs = [0, 0, 0, 0];
    for (i = 0; i < NM; i++) if (M.life[i] > 0) {
      nm++;
      var zz = Math.max(1, M.z[i]); cov += M.a[i] * M.r[i] * M.r[i] / (zz * zz);
      zs[M.z[i] < 12 ? 0 : M.z[i] < 22 ? 1 : M.z[i] < 32 ? 2 : 3]++;
    }
    return { parcels: np, drops: nd, mist: nm, cov: +(cov * 1000).toFixed(2), mistZ: zs, mistAmt: +W.mist.toFixed(3), land: [+W.land.x.toFixed(1), +W.land.z.toFixed(1)] };
  };
})(window);
