/* 風車 — 3枚羽根の水平軸風車（ハブの高さ 80m・ローター直径 86m・定格 19rpm）
   塔（上ほど細い円筒）、ナセル（箱）、ハブ（スピナー）、羽根（ねじれのある翼。ピッチで向きが変わる）を
   3次元の点として透視投影して描く。前（風上）から見て時計回り。
   止まっているときは羽根をフェザリング（風に向けて細く見える）。風が吹くとピッチが入り、ゆっくり回りだす。 */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, cam = WF.cam, LD = WF.land;
  var TB = WF.turbines = { list: [] };
  var D2R = Math.PI / 180;
  var HUB = 81.3, R = 43, OVER = 4.6;
  var RPM_MIN = 6, RPM_RATED = 19, CUT_IN = 3.0, RATED_U = 11;

  /* 羽根の形（スパン方向の位置 s、翼弦/R、厚み/翼弦、ねじれ角°） */
  var ST = [0.045, 0.08, 0.13, 0.2, 0.27, 0.36, 0.48, 0.6, 0.72, 0.8, 0.86, 0.91, 0.95, 0.98, 1.0];
  var PL = [[0.045, 0.056, 1.0, 14], [0.08, 0.058, 0.95, 14], [0.13, 0.068, 0.6, 12.5], [0.2, 0.082, 0.38, 10], [0.27, 0.08, 0.3, 8],
    [0.36, 0.072, 0.25, 6], [0.48, 0.062, 0.21, 4], [0.6, 0.052, 0.19, 2.6], [0.72, 0.043, 0.18, 1.5], [0.8, 0.037, 0.17, 1],
    [0.86, 0.033, 0.17, 0.6], [0.91, 0.029, 0.16, 0.3], [0.95, 0.025, 0.16, 0.1], [0.98, 0.019, 0.15, 0], [1.0, 0.006, 0.15, 0]];
  var NS = ST.length;
  var IDX_ALL = [], IDX_FAR = [0, 3, 6, 9, 10, 11, 12, 13, 14];
  for (var i0 = 0; i0 < NS; i0++) IDX_ALL.push(i0);
  var RED = [0.80, 0.17, 0.14], WHITE = [0.92, 0.93, 0.94];

  TB.init = function (seed) {
    var r = U.rng(seed || 5), D = LD.DEFS, id = 0;
    TB.list.length = 0;
    for (var k = 0; k < D.length; k++) {
      for (var j = 0; j < D[k].tx.length; j++) {
        var x = D[k].tx[j];
        TB.list.push({
          id: id++, k: k, x: x, z: D[k].z, hb: LD.prof(k, x),
          yaw: r.range(-38, 38), th: r() * U.TAU, om: 0, pitch: 86, run: false, runT: 0, stopT: 0,
          cutIn: CUT_IN + r.range(-0.35, 0.45), gust: 0, gustQ: [], yawOff: r.range(-3, 3), turb: r() * 100, Uloc: 0
        });
      }
    }
    TB.byLayer = [];
    for (k = 0; k < D.length; k++) TB.byLayer.push(TB.list.filter(function (t) { return t.k === k; }));
  };

  /* 止まった状態にもどす（朝） */
  TB.reset = function (seed) {
    var r = U.rng(seed || 9);
    for (var i = 0; i < TB.list.length; i++) {
      var t = TB.list[i];
      t.om = 0; t.pitch = 86; t.run = false; t.runT = 0; t.stopT = 0; t.gust = 0; t.gustQ.length = 0;
      t.yaw = U.clamp(t.yaw + r.range(-25, 25), -40, 40);
    }
  };

  function rpmFor(u) {
    if (u < CUT_IN) return RPM_MIN * 0.8;
    if (u >= RATED_U) return RPM_RATED;
    return RPM_MIN + (RPM_RATED - RPM_MIN) * (u - CUT_IN) / (RATED_U - CUT_IN);
  }
  TB.rpmFor = rpmFor;

  /* 局所の風（さわったところの近くは強く） */
  TB.addGust = function (t, amount, delay) { t.gustQ.push({ d: delay, a: amount }); };

  TB.update = function (dt, W, time) {
    for (var i = 0; i < TB.list.length; i++) {
      var t = TB.list[i], q;
      for (var j = t.gustQ.length - 1; j >= 0; j--) {
        q = t.gustQ[j]; q.d -= dt;
        if (q.d <= 0) { t.gust = Math.min(W.gustMax * 1.25, t.gust + q.a); t.gustQ.splice(j, 1); }
      }
      t.gust = U.approach(t.gust, 0, 0.32, dt);
      /* 風のむら（尾根の上は少し強い） */
      var turb = 1 + 0.07 * Math.sin(time * 0.53 + t.turb) + 0.05 * Math.sin(time * 1.31 + t.turb * 2.1);
      var u = W.speed * turb * (1 + 0.06 * (3 - Math.min(3, Math.abs(t.k - 3)))) + t.gust;
      t.Uloc = u;
      /* 運転の開始・停止（少し待ってから） */
      if (!t.run) {
        if (u > t.cutIn) { t.runT += dt; if (t.runT > 0.35) { t.run = true; t.stopT = 0; } } else t.runT = Math.max(0, t.runT - dt);
      } else {
        if (u < t.cutIn - 0.8) { t.stopT += dt; if (t.stopT > 5) { t.run = false; t.runT = 0; } } else t.stopT = 0;
      }
      /* ピッチ：止まるときはフェザリング、定格をこえると少し逃がす */
      var pT = t.run ? (u > RATED_U ? Math.min(12, (u - RATED_U) * 3.2) : 0) : 86;
      var pr = (t.pitch > 40 ? 16 : 8) * dt;
      t.pitch += U.clamp(pT - t.pitch, -pr, pr);
      /* 回転：ピッチが入るほど回る力が出る */
      var drive = Math.pow(U.sat((86 - t.pitch) / 52), 1.3);
      var target = t.run ? rpmFor(u) * drive : 0;
      var omT = target * U.TAU / 60;
      t.om = U.approach(t.om, omT, omT > t.om ? 0.45 : 0.16, dt);
      t.th -= t.om * dt;
      if (t.th < -1000) t.th += U.TAU * 100;
      /* ヨー：風が吹くと、風の来るほうへゆっくり向く */
      if (W.speed > 1.6) {
        var yT = W.yaw + t.yawOff, dy = yT - t.yaw;
        if (Math.abs(dy) > 1.5) t.yaw += U.clamp(dy, -1, 1) * Math.min(Math.abs(dy), 5.5) * dt;
      }
    }
  };

  /* ---------- 描く ---------- */
  var P = {}, Q = {};
  function pr(t, dx, dy, dz, out) { return cam.proj(t.x + dx, t.hb + dy, t.z + dz, out); }

  /* 白い塗装の明るさ（法線 n） */
  function shade(n, L, base, p, lit) {
    var dif = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
    /* 空からの光（上を向くほど明るい）＋地面からの照り返し（下を向くと少し緑がかる） */
    var sky = 0.8 + 0.3 * n[1], gnd = Math.max(0, -n[1]) * 0.22;
    var k = p.sunI * lit;
    return [
      base[0] * (p.amb[0] * sky + p.land[0] * 0.42 * gnd + p.sun[0] * dif * k * 0.95),
      base[1] * (p.amb[1] * sky + p.land[1] * 0.56 * gnd + p.sun[1] * dif * k * 0.95),
      base[2] * (p.amb[2] * sky + p.land[2] * 0.25 * gnd + p.sun[2] * dif * k * 0.95)
    ];
  }
  function hz(c, p, a) { return a > 0 ? U.mix3(c, p.haze, a) : c; }
  /* 明るすぎる色は白にまるめる（白い塗装が日なたで白くとぶ） */
  function tone(c) {
    var m = Math.max(c[0], c[1], c[2]);
    if (m > 1) { var o = (m - 1) * 0.6; return [Math.min(1, c[0] + o), Math.min(1, c[1] + o), Math.min(1, c[2] + o)]; }
    return c;
  }

  var outL = [], outR = [], sxs = [], sys = [];
  for (var ii = 0; ii < NS; ii++) { outL.push({ x: 0, y: 0 }); outR.push({ x: 0, y: 0 }); }

  TB.drawLayer = function (ctx, k, p, time) {
    var arr = TB.byLayer[k];
    if (!arr || !arr.length) return;
    var hzA = LD.DEFS[k].haze * p.hazeK;
    for (var i = 0; i < arr.length; i++) drawOne(ctx, arr[i], p, time, hzA);
  };

  function drawOne(ctx, t, p, time, hzA) {
    var L = p.L, s = cam.f / t.z, Rpx = R * s;
    var lit = 1 - (p.shadowA > 0.01 ? LD.shadowAt(t.k, t.x, p) * 2.2 : 0);
    lit = U.clamp(lit, 0.25, 1);
    var psi = t.yaw * D2R, sp = Math.sin(psi), cp = Math.cos(psi);
    var d = [-sp, 0, -cp], u = [cp, 0, -sp];
    var b0 = pr(t, 0, 0, 0, P), bx = b0.x, by = b0.y;
    var tp = pr(t, 0, 80, 0, Q), tx = tp.x, ty = tp.y;
    var rb = 2.1 * s, rt = 1.35 * s;
    if (bx + Rpx * 1.2 < 0 || bx - Rpx * 1.2 > cam.W) return;
    /* 塔の影（地面に。昼は右うしろへ、夕方は手前へ長く） */
    if (p.shadowA > 0.02 && Rpx > 20 && p.L[1] > 0.08) {
      var kl = 80 / Math.max(0.35, p.L[1] / Math.hypot(p.L[0], p.L[2]));
      kl = Math.min(kl, 260);
      var ex = -p.L[0] / Math.hypot(p.L[0], p.L[2]), ez = -p.L[2] / Math.hypot(p.L[0], p.L[2]);
      var e1 = pr(t, ex * kl, -2, ez * kl, {});
      ctx.fillStyle = 'rgba(20,34,40,' + (p.shadowA * 0.55 * lit).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(bx - rb, by); ctx.lineTo(bx + rb, by); ctx.lineTo(e1.x + rt * 0.4, e1.y); ctx.lineTo(e1.x - rt * 0.4, e1.y); ctx.closePath(); ctx.fill();
    }
    /* ---- 塔：まるい円筒の明るさをグラデーションで ---- */
    var tc = [-t.x, cam.e - t.hb - 40, -t.z], tl = Math.hypot(tc[0], tc[2]);
    var fwd = [tc[0] / tl, 0, tc[2] / tl], rgt = [-fwd[2], 0, fwd[0]];
    if (Rpx > 6) {
      var gx = ctx.createLinearGradient((bx + tx) * 0.5 - (rb + rt) * 0.5, 0, (bx + tx) * 0.5 + (rb + rt) * 0.5, 0);
      for (var a = -2; a <= 2; a++) {
        var ang = a * 0.7, n = [fwd[0] * Math.cos(ang) - rgt[0] * Math.sin(ang), 0, fwd[2] * Math.cos(ang) - rgt[2] * Math.sin(ang)];
        gx.addColorStop((a + 2) / 4, U.css(hz(tone(shade(n, L, WHITE, p, lit)), p, hzA)));
      }
      ctx.fillStyle = gx;
    } else ctx.fillStyle = U.css(hz(tone(shade(fwd, L, WHITE, p, lit)), p, hzA));
    ctx.beginPath(); ctx.moveTo(bx - rb, by + 1); ctx.lineTo(tx - rt, ty); ctx.lineTo(tx + rt, ty); ctx.lineTo(bx + rb, by + 1); ctx.closePath(); ctx.fill();
    if (Rpx > 60) {
      /* 塔のつなぎ目と、足もとの扉・変圧器 */
      ctx.strokeStyle = 'rgba(80,90,100,0.22)'; ctx.lineWidth = 1;
      for (var f = 1; f <= 2; f++) {
        var yy = by + (ty - by) * f * 0.34, ww = rb + (rt - rb) * f * 0.34;
        ctx.beginPath(); ctx.moveTo(bx - ww, yy); ctx.lineTo(bx + ww, yy); ctx.stroke();
      }
      var dc = hz(U.scale3(p.amb, 0.45), p, hzA);
      ctx.fillStyle = U.css(dc);
      ctx.fillRect(bx - rb * 0.32, by - 2.4 * s, rb * 0.5, 2.3 * s);
      var bxc = hz(tone(shade(fwd, L, [0.62, 0.66, 0.62], p, lit)), p, hzA);
      ctx.fillStyle = U.css(bxc);
      ctx.fillRect(bx + rb * 1.6, by - 2.2 * s, 2.8 * s, 2.2 * s);
      ctx.fillStyle = U.css(U.scale3(bxc, 0.78));
      ctx.fillRect(bx + rb * 1.6 + 2.8 * s, by - 2.2 * s, 0.9 * s, 2.2 * s);
    }
    /* ---- ナセル（箱）：見える面だけ描く ---- */
    var hubP = { x: d[0] * OVER, y: HUB, z: d[2] * OVER };
    drawNacelle(ctx, t, p, d, u, s, lit, hzA);
    /* ---- 羽根 ---- */
    var hc = pr(t, hubP.x, hubP.y, hubP.z, {});
    for (var bI = 0; bI < 3; bI++) drawBlade(ctx, t, p, t.th + bI * U.TAU / 3, d, u, hubP, s, lit, hzA, Rpx);
    /* ---- ハブ（スピナー） ---- */
    var nose = pr(t, hubP.x + d[0] * 2.6, hubP.y, hubP.z + d[2] * 2.6, {});
    var rs = 1.95 * s;
    var sc = hz(tone(shade(d, L, WHITE, p, lit)), p, hzA), sc2 = hz(tone(shade([d[0] * 0.3 - u[0] * 0.7, 0.5, d[2] * 0.3 - u[2] * 0.7], L, WHITE, p, lit)), p, hzA);
    if (Rpx > 14) {
      var rg = ctx.createRadialGradient(nose.x - rs * 0.3, nose.y - rs * 0.35, rs * 0.1, hc.x, hc.y, rs * 1.25);
      rg.addColorStop(0, U.css(sc2)); rg.addColorStop(1, U.css(U.scale3(sc, 0.9)));
      ctx.fillStyle = rg;
    } else ctx.fillStyle = U.css(sc);
    ctx.beginPath(); ctx.arc(hc.x, hc.y, rs, 0, U.TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse((hc.x + nose.x) * 0.5, (hc.y + nose.y) * 0.5, rs * 0.55 + Math.abs(nose.x - hc.x) * 0.5, rs * 0.85, 0, 0, U.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(nose.x, nose.y, rs * 0.42, 0, U.TAU); ctx.fill();
    /* ---- 航空障害灯（赤。夕方から、全部いっしょに点滅） ---- */
    var la = U.sstep(0.82, 1.05, p.S);
    if (la > 0.01) {
      var ph = (time % 2.0) / 2.0;
      var on = U.sstep(0.0, 0.06, ph) * (1 - U.sstep(0.42, 0.52, ph));
      if (on > 0.01) {
        var lp = pr(t, -d[0] * 6.2, HUB + 2.6, -d[2] * 6.2, {});
        var gr = Math.max(4, s * 9) * (0.7 + 0.3 * on);
        var lg = ctx.createRadialGradient(lp.x, lp.y, 0, lp.x, lp.y, gr);
        lg.addColorStop(0, 'rgba(255,60,40,' + (0.85 * la * on).toFixed(3) + ')');
        lg.addColorStop(0.25, 'rgba(255,40,30,' + (0.35 * la * on).toFixed(3) + ')');
        lg.addColorStop(1, 'rgba(255,30,20,0)');
        ctx.fillStyle = lg; ctx.fillRect(lp.x - gr, lp.y - gr, gr * 2, gr * 2);
        ctx.fillStyle = 'rgba(255,190,170,' + (la * on).toFixed(3) + ')';
        var lr = Math.max(1.1, s * 0.8);
        ctx.beginPath(); ctx.arc(lp.x, lp.y, lr, 0, U.TAU); ctx.fill();
      }
    }
  }

  /* ナセル：前後 -8..3.2m、幅 3.7m、高さ 79.4..83.2m の箱 */
  var NB = [[-8, -1.85, 79.4], [3.2, -1.5, 79.7], [3.2, 1.5, 79.7], [-8, 1.85, 79.4], [-8, -1.85, 83.3], [3.2, -1.5, 82.9], [3.2, 1.5, 82.9], [-8, 1.85, 83.3]];
  var NF = [[0, 1, 2, 3, [0, -1, 0]], [4, 7, 6, 5, [0, 1, 0]], [1, 5, 6, 2, 'd'], [0, 3, 7, 4, '-d'], [0, 4, 5, 1, '-u'], [3, 2, 6, 7, 'u']];
  var nb = [];
  for (ii = 0; ii < 8; ii++) nb.push({ x: 0, y: 0 });
  function drawNacelle(ctx, t, p, d, u, s, lit, hzA) {
    var i, c;
    for (i = 0; i < 8; i++) {
      c = NB[i];
      pr(t, d[0] * c[0] + u[0] * c[1], c[2], d[2] * c[0] + u[2] * c[1], nb[i]);
    }
    for (i = 0; i < NF.length; i++) {
      var F = NF[i], a = nb[F[0]], b = nb[F[1]], cc = nb[F[2]];
      /* 画面での向き（裏の面は描かない） */
      var cr = (b.x - a.x) * (cc.y - a.y) - (b.y - a.y) * (cc.x - a.x);
      if (cr <= 0) continue;
      var n = F[4];
      if (n === 'd') n = d; else if (n === '-d') n = [-d[0], 0, -d[2]]; else if (n === 'u') n = u; else if (n === '-u') n = [-u[0], 0, -u[2]];
      var col = hz(tone(shade(n, p.L, [0.90, 0.91, 0.92], p, lit)), p, hzA);
      ctx.fillStyle = U.css(col);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(cc.x, cc.y); ctx.lineTo(nb[F[3]].x, nb[F[3]].y); ctx.closePath(); ctx.fill();
    }
  }

  /* 1枚の羽根 */
  var tmp1 = {}, tmp2 = {}, tmp3 = {}, tmp4 = {}, tmpC = {};
  function drawBlade(ctx, t, p, th, d, u, hubP, s, lit, hzA, Rpx) {
    var ct = Math.cos(th), st = Math.sin(th);
    var r = [u[0] * ct, st, u[2] * ct];              /* 羽根の向き */
    var tg = [-u[0] * st, ct, -u[2] * st];           /* 回る向きの反対（接線） */
    var root = pr(t, hubP.x + r[0] * R * 0.05, hubP.y + r[1] * R * 0.05, hubP.z + r[2] * R * 0.05, tmp1);
    var tip = pr(t, hubP.x + r[0] * R, hubP.y + r[1] * R, hubP.z + r[2] * R, tmp2);
    var ax = tip.x - root.x, ay = tip.y - root.y, al = Math.hypot(ax, ay) || 1;
    var nx = -ay / al, ny = ax / al;
    var idx = Rpx < 18 ? IDX_FAR : IDX_ALL;
    var cnt = 0, leSide = 0, i, ii2;
    var nVis = null;
    for (ii2 = 0; ii2 < idx.length; ii2++) {
      i = idx[ii2];
      var pl = PL[i], sR = pl[0] * R, ch = pl[1] * R, th2 = pl[2] * ch;
      var beta = (t.pitch + pl[3]) * D2R, cb = Math.cos(beta), sb = Math.sin(beta);
      /* 前縁への向き c と、面の向き q */
      var c = [-tg[0] * cb + d[0] * sb, -tg[1] * cb, -tg[2] * cb + d[2] * sb];
      var q = [tg[0] * sb + d[0] * cb, tg[1] * sb, tg[2] * sb + d[2] * cb];
      var cx = hubP.x + r[0] * sR, cy = hubP.y + r[1] * sR, cz = hubP.z + r[2] * sR;
      var C = pr(t, cx, cy, cz, tmpC);
      var Cx = C.x, Cy = C.y;
      var le = pr(t, cx + c[0] * ch * 0.3, cy + c[1] * ch * 0.3, cz + c[2] * ch * 0.3, tmp3);
      var dle = (le.x - Cx) * nx + (le.y - Cy) * ny;
      var te = pr(t, cx - c[0] * ch * 0.7, cy - c[1] * ch * 0.7, cz - c[2] * ch * 0.7, tmp3);
      var dte = (te.x - Cx) * nx + (te.y - Cy) * ny;
      var qq = pr(t, cx + q[0] * th2 * 0.5, cy + q[1] * th2 * 0.5, cz + q[2] * th2 * 0.5, tmp4);
      var dq = Math.abs((qq.x - Cx) * nx + (qq.y - Cy) * ny);
      var mx = Math.max(dle, dte) + dq, mn = Math.min(dle, dte) - dq;
      /* 細すぎると消えるので、最低の幅 */
      if (mx - mn < 0.9) { var mid = (mx + mn) * 0.5; mx = mid + 0.45; mn = mid - 0.45; }
      outL[cnt].x = Cx + nx * mx; outL[cnt].y = Cy + ny * mx;
      outR[cnt].x = Cx + nx * mn; outR[cnt].y = Cy + ny * mn;
      sxs[cnt] = pl[0];
      cnt++;
      if (i === 5 || (i === 6 && !nVis)) { leSide = dle > dte ? 1 : -1; nVis = q; }
    }
    if (!nVis) {
      var b5 = (t.pitch + PL[5][3]) * D2R;
      nVis = [tg[0] * Math.sin(b5) + d[0] * Math.cos(b5), tg[1] * Math.sin(b5), tg[2] * Math.sin(b5) + d[2] * Math.cos(b5)];
      leSide = 1;
    }
    /* カメラのほうを向く面 */
    var toC = [-t.x, cam.e - t.hb - HUB, -t.z], tl = Math.hypot(toC[0], toC[1], toC[2]);
    if (nVis[0] * toC[0] + nVis[1] * toC[1] + nVis[2] * toC[2] < 0) nVis = [-nVis[0], -nVis[1], -nVis[2]];
    var face = hz(tone(shade(nVis, p.L, WHITE, p, lit)), p, hzA);
    var edgeN = [nVis[0] * 0.4 + r[0] * 0, nVis[1] * 0.4 + 0.6, nVis[2] * 0.4];
    var edge = hz(tone(shade(edgeN, p.L, WHITE, p, lit)), p, hzA);
    /* 形 */
    ctx.beginPath();
    ctx.moveTo(outL[0].x, outL[0].y);
    for (i = 1; i < cnt; i++) ctx.lineTo(outL[i].x, outL[i].y);
    for (i = cnt - 1; i >= 0; i--) ctx.lineTo(outR[i].x, outR[i].y);
    ctx.closePath();
    if (Rpx > 30) {
      var m = Math.min(5, cnt - 1);
      var gl = ctx.createLinearGradient(outL[m].x, outL[m].y, outR[m].x, outR[m].y);
      gl.addColorStop(0, U.css(leSide > 0 ? edge : U.scale3(face, 0.93)));
      gl.addColorStop(0.5, U.css(face));
      gl.addColorStop(1, U.css(leSide > 0 ? U.scale3(face, 0.93) : edge));
      ctx.fillStyle = gl;
    } else ctx.fillStyle = U.css(face);
    ctx.fill();
    /* 先端の赤白赤の帯（昼間障害標識） */
    var red = hz(tone(shade(nVis, p.L, RED, p, lit)), p, hzA);
    ctx.fillStyle = U.css(red);
    band(ctx, cnt, 0.86, 0.91);
    band(ctx, cnt, 0.95, 1.01);
  }
  function band(ctx, cnt, a, b) {
    var i0 = -1, i1 = -1, i;
    for (i = 0; i < cnt; i++) { if (i0 < 0 && sxs[i] >= a - 1e-6) i0 = i; if (sxs[i] <= b + 1e-6) i1 = i; }
    if (i0 < 0 || i1 <= i0) return;
    ctx.beginPath();
    ctx.moveTo(outL[i0].x, outL[i0].y);
    for (i = i0 + 1; i <= i1; i++) ctx.lineTo(outL[i].x, outL[i].y);
    for (i = i1; i >= i0; i--) ctx.lineTo(outR[i].x, outR[i].y);
    ctx.closePath(); ctx.fill();
  }

  /* 画面の点から、いちばん近い風車のローターまでの距離（px）とその風車 */
  TB.hubScreen = function (t, out) {
    var psi = t.yaw * D2R;
    return cam.proj(t.x - Math.sin(psi) * OVER, t.hb + HUB, t.z - Math.cos(psi) * OVER, out || {});
  };
  TB.R = R;
})(window);
