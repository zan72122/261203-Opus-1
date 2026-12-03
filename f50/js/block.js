/* 製氷 — 透明な氷のブロック
 * 起動後、すきま時間に少しずつ光線追跡で絵を作る（屈折・全反射・フレネル・氷の青い吸収・背景の床や壁）。
 * 絵は2枚：ふつうの光（A）と、窓からの日の光の分（B：日の強さに合わせて足す）。
 */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U, V = SEI.view, cam = SEI.cam, Wd = SEI.world, S = SEI.scene;
  var BK = SEI.block = { ready: false };
  var B = Wd.block, BASE = Wd.base, SUN = Wd.sun, WN = Wd.win;
  var N_ICE = 1.31;
  var ABS = [0.3, 0.12, 0.04];       /* 1m あたりの吸収（赤がよく吸われて青緑になる） */
  var job = null;
  var caus = null, causN = 0;          /* 光の模様のタイルの明るさ */
  var nz = U.makeNoise(612);

  BK.init = function () {};

  /* 屈折（d：入る向き、n：面の法線で d と逆向き、eta = n1/n2）。全反射なら null */
  function refract(d, n, eta, out) {
    var ci = -(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]);
    var k = 1 - eta * eta * (1 - ci * ci);
    if (k < 0) return null;
    var a = eta * ci - Math.sqrt(k);
    out[0] = eta * d[0] + a * n[0]; out[1] = eta * d[1] + a * n[1]; out[2] = eta * d[2] + a * n[2];
    return out;
  }
  function fresnel(ci, eta) {
    var r0 = (1 - eta) / (1 + eta); r0 *= r0;
    var m = 1 - Math.abs(ci);
    return r0 + (1 - r0) * m * m * m * m * m;
  }

  /* 背景の絵から色を読む（世界の点 → 画面） */
  var bgD = null, bgW = 0, bgH = 0, pq = [0, 0, 0];
  function bgSample(x, y, z, out, fb) {
    cam.p(x, y, z, pq);
    var dpr = V.dpr, ix = (pq[0] * dpr) | 0, iy = (pq[1] * dpr) | 0;
    if (ix < 1 || iy < 1 || ix >= bgW - 1 || iy >= bgH - 1) { out[0] = fb[0]; out[1] = fb[1]; out[2] = fb[2]; return; }
    var o = (iy * bgW + ix) * 4, o2 = o + 4, o3 = o + bgW * 4;
    out[0] = (bgD[o] + bgD[o2] + bgD[o3]) / 765; out[1] = (bgD[o + 1] + bgD[o2 + 1] + bgD[o3 + 1]) / 765; out[2] = (bgD[o + 2] + bgD[o2 + 2] + bgD[o3 + 2]) / 765;
  }
  /* 窓に当たるか（日の光が見えるか） */
  function winHit(px, py, pz, dx, dy, dz) {
    if (dx <= 0.01) return 0;
    var t = (Wd.XR - px) / dx, wy = py + dy * t, wz = pz + dz * t;
    if (wy < WN.y0 || wy > WN.y1 || wz < WN.z0 || wz > WN.z1) return 0;
    return 1;
  }
  function causAt(x, z) {
    if (!caus) return 0.5;
    var i = ((x * 260) % causN + causN) % causN | 0, j = ((z * 260) % causN + causN) % causN | 0;
    return caus[(j * causN + i) * 4 + 3] / 255;
  }

  /* 外へ出た光が当たるもの（床・底板・奥の壁・右の壁・天井）の色 */
  var FB_FLOOR = [0.33, 0.36, 0.4], FB_WALL = [0.58, 0.64, 0.69], tmpC = [0, 0, 0];
  function envColor(px, py, pz, dx, dy, dz, outA, outB) {
    /* 日の光（窓） */
    var w = winHit(px, py, pz, dx, dy, dz);
    var best = 1e9, kind = 0;
    if (dy < -1e-4) { var tf = (0 - py) / dy; if (tf > 0 && tf < best) { best = tf; kind = 1; } }
    if (dz > 1e-4) { var tw = (Wd.ZW - pz) / dz; if (tw > 0 && tw < best) { best = tw; kind = 2; } }
    if (dx > 1e-4) { var tr = (Wd.XR - px) / dx; if (tr > 0 && tr < best) { best = tr; kind = 3; } }
    if (dy > 1e-4) { var tc = (4.6 - py) / dy; if (tc > 0 && tc < best) { best = tc; kind = 4; } }
    var hx = px + dx * best, hy = py + dy * best, hz = pz + dz * best;
    if (kind === 1) {
      var onBase = hx > BASE.x0 && hx < BASE.x1 && hz > BASE.z0 && hz < BASE.z1;
      bgSample(hx, onBase ? BASE.y1 : 0, hz, outA, FB_FLOOR);
      var sl = Wd.sunAt(hx, 0, hz);
      outB[0] = 1.0 * 0.16 * sl; outB[1] = 0.93 * 0.16 * sl; outB[2] = 0.8 * 0.16 * sl;
    } else if (kind === 2 || kind === 3) {
      bgSample(hx, hy, hz, outA, FB_WALL);
      outB[0] = outB[1] = outB[2] = 0;
      if (kind === 3 && w > 0) { outB[0] = 3.2 * w; outB[1] = 3.0 * w; outB[2] = 2.6 * w; outA[0] = 0.9; outA[1] = 0.92; outA[2] = 0.95; }
    } else {
      /* 天井：うす暗い、照明の近くは明るい */
      outA[0] = 0.5; outA[1] = 0.56; outA[2] = 0.62;
      var lp = Wd.lamps;
      for (var i = 0; i < lp.length; i++) {
        var ex = hx - lp[i][0], ez = hz - lp[i][2];
        var e = Math.exp(-(ex * ex + ez * ez) / 0.12);
        outA[0] += e * 1.4; outA[1] += e * 1.45; outA[2] += e * 1.5;
      }
      outB[0] = outB[1] = outB[2] = 0;
      if (w > 0) { outB[0] = 3.2 * w; outB[1] = 3.0 * w; outB[2] = 2.6 * w; }
    }
  }

  /* 太陽の光が氷の上の面で曲がったあとの向き（氷の中） */
  var sunIn = [0, 0, 0];
  refract(SUN, [0, 1, 0], 1 / N_ICE, sunIn);

  /* 1本の光線をたどる（画面の点 sx, sy）→ A, B に色（0..1+） */
  var D = [0, 0, 0], P = [0, 0, 0], Nn = [0, 0, 0], T = [0, 0, 0], eA = [0, 0, 0], eB = [0, 0, 0];
  var out = { a: 0, rA: 0, gA: 0, bA: 0, rB: 0, gB: 0, bB: 0 };
  function trace(sx, sy) {
    var E = cam.E;
    cam.ray(sx, sy, D);
    var l = Math.sqrt(D[0] * D[0] + D[1] * D[1] + D[2] * D[2]); D[0] /= l; D[1] /= l; D[2] /= l;
    /* 箱との交わり（スラブ法） */
    var tmin = -1e9, tmax = 1e9, ax = -1, sgn = 0;
    var lo = [B.x0, B.y0, B.z0], hi = [B.x1, B.y1, B.z1];
    for (var k = 0; k < 3; k++) {
      if (Math.abs(D[k]) < 1e-9) { if (E[k] < lo[k] || E[k] > hi[k]) { out.a = 0; return out; } continue; }
      var t1 = (lo[k] - E[k]) / D[k], t2 = (hi[k] - E[k]) / D[k], s = -1;
      if (t1 > t2) { var tt = t1; t1 = t2; t2 = tt; s = 1; }
      if (t1 > tmin) { tmin = t1; ax = k; sgn = s; }
      if (t2 < tmax) tmax = t2;
    }
    if (tmax < tmin || tmax < 0 || ax < 0) { out.a = 0; return out; }
    out.a = 1;
    P[0] = E[0] + D[0] * tmin; P[1] = E[1] + D[1] * tmin; P[2] = E[2] + D[2] * tmin;
    Nn[0] = Nn[1] = Nn[2] = 0; Nn[ax] = sgn;
    var ci = -(D[0] * Nn[0] + D[1] * Nn[1] + D[2] * Nn[2]);
    var R = fresnel(ci, N_ICE);
    /* 表面の反射 */
    var rx = D[0] + 2 * ci * Nn[0], ry = D[1] + 2 * ci * Nn[1], rz = D[2] + 2 * ci * Nn[2];
    envColor(P[0], P[1], P[2], rx, ry, rz, eA, eB);
    var rA = eA[0] * R, gA = eA[1] * R, bA = eA[2] * R, rB = eB[0] * R, gB = eB[1] * R, bB = eB[2] * R;
    /* 氷の中へ */
    refract(D, Nn, 1 / N_ICE, T);
    var px = P[0], py = P[1], pz = P[2], dx = T[0], dy = T[1], dz = T[2];
    var w = 1 - R, path = 0, milk = 0, glow = 0;
    for (var bounce = 0; bounce < 5; bounce++) {
      /* 出口の面 */
      var tx = dx > 0 ? (B.x1 - px) / dx : dx < 0 ? (B.x0 - px) / dx : 1e9;
      var ty = dy > 0 ? (B.y1 - py) / dy : dy < 0 ? (B.y0 - py) / dy : 1e9;
      var tz = dz > 0 ? (B.z1 - pz) / dz : dz < 0 ? (B.z0 - pz) / dz : 1e9;
      var te = Math.min(tx, ty, tz), ea = te === tx ? 0 : te === ty ? 1 : 2;
      /* 中のにごり（まんなかの最後に凍ったところ）を通るか */
      /* にごりは z=0 の薄い板：光線が板を横切る点で、厚みの分をまとめて足す（点でしらべると、しまもようになる） */
      if (Math.abs(dz) > 1e-4) {
        var f = -pz / dz;
        if (f > 0 && f < te) {
          var qx = px + dx * f, qy = py + dy * f;
          var rad = 0.26 + 0.05 * nz(qy * 7 + 2, 4.5), hy = B.y1 - 0.11 + 0.03 * nz(qx * 6, 8.5);
          var core = U.sstep(rad, rad - 0.16, Math.abs(qx)) * U.sstep(B.y0 + 0.03, B.y0 + 0.15, qy) * U.sstep(hy + 0.06, hy - 0.04, qy);
          if (core > 0.01) milk += core * (0.55 + 0.45 * nz(qx * 14, qy * 14)) * 0.035 / Math.max(0.2, Math.abs(dz));
        }
      }
      path += te;
      px += dx * te; py += dy * te; pz += dz * te;
      if (ea === 1 && dy < 0) {
        /* 底：ステンレスの底板にのっている。板の色＋日の光が氷を通って届く */
        bgSample(px, BASE.y1, pz, eA, FB_FLOOR);
        /* 底の点から日の来る向きへたどり、氷のどの面から光が入ったか */
        var sx2 = -sunIn[0], sy2 = -sunIn[1], sz2 = -sunIn[2];
        var t1 = (B.y1 - py) / sy2, t2 = sx2 > 0 ? (B.x1 - px) / sx2 : 1e9, t3 = sz2 > 0 ? (B.z1 - pz) / sz2 : 1e9;
        var tm = Math.min(t1, t2, t3), ux = px + sx2 * tm, uy = py + sy2 * tm, uz = pz + sz2 * tm;
        var lit = Wd.sunAt(ux, uy, uz) * (tm === t1 ? 1 : 0.85);
        var cs = 0.86 + 0.28 * causAt(ux * 1.7, uz * 1.7);
        var ab0 = Math.exp(-ABS[0] * path), ab1 = Math.exp(-ABS[1] * path), ab2 = Math.exp(-ABS[2] * path);
        rA += w * eA[0] * 0.9 * ab0; gA += w * eA[1] * 0.9 * ab1; bA += w * eA[2] * 0.9 * ab2;
        rB += w * 0.3 * lit * cs * ab0; gB += w * 0.29 * lit * cs * ab1; bB += w * 0.26 * lit * cs * ab2;
        w = 0;
        break;
      }
      Nn[0] = Nn[1] = Nn[2] = 0; Nn[ea] = (ea === 0 ? dx : ea === 1 ? dy : dz) > 0 ? 1 : -1;
      /* 内側から見た法線は -Nn */
      var din = [dx, dy, dz], nin = [-Nn[0], -Nn[1], -Nn[2]];
      var co = -(din[0] * nin[0] + din[1] * nin[1] + din[2] * nin[2]);
      var tr = refract(din, nin, N_ICE, T);
      if (tr) {
        var Ro = fresnel(co, 1 / N_ICE);
        envColor(px, py, pz, T[0], T[1], T[2], eA, eB);
        var a0 = Math.exp(-ABS[0] * path), a1 = Math.exp(-ABS[1] * path), a2 = Math.exp(-ABS[2] * path);
        var ww = w * (1 - Ro);
        rA += ww * eA[0] * a0; gA += ww * eA[1] * a1; bA += ww * eA[2] * a2;
        rB += ww * eB[0] * a0; gB += ww * eB[1] * a1; bB += ww * eB[2] * a2;
        w *= Ro;
        if (w < 0.03) break;
      }
      /* 反射して中を進む（全反射ならそのまま全部） */
      dx = din[0] + 2 * co * nin[0]; dy = din[1] + 2 * co * nin[1]; dz = din[2] + 2 * co * nin[2];
    }
    if (w > 0) { rA += w * 0.3; gA += w * 0.36; bA += w * 0.42; }
    /* にごりと、氷の中で散らばる日の光 */
    milk = Math.min(0.5, milk * 3.2);
    rA = rA * (1 - milk * 0.6) + milk * 0.75; gA = gA * (1 - milk * 0.6) + milk * 0.82; bA = bA * (1 - milk * 0.6) + milk * 0.88;
    glow = path * 0.05 + milk * 1.1;
    rB += glow * 0.9; gB += glow * 0.88; bB += glow * 0.8;
    out.rA = rA; out.gA = gA; out.bA = bA; out.rB = rB; out.gB = gB; out.bB = bB;
    return out;
  }

  /* ---------- 絵づくり（少しずつ） ---------- */
  BK.resize = function () {
    var pts = [], a, b, c;
    for (a = 0; a < 2; a++) for (b = 0; b < 2; b++) for (c = 0; c < 2; c++) pts.push(cam.p(a ? B.x1 : B.x0, b ? B.y1 : B.y0, c ? B.z1 : B.z0, [0, 0, 0]));
    var mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9, d = V.dpr;
    for (a = 0; a < 8; a++) { mnx = Math.min(mnx, pts[a][0]); mxx = Math.max(mxx, pts[a][0]); mny = Math.min(mny, pts[a][1]); mxy = Math.max(mxy, pts[a][1]); }
    var x0 = Math.floor(mnx * d) - 2, y0 = Math.floor(mny * d) - 2, w = Math.ceil(mxx * d) + 3 - x0, h = Math.ceil(mxy * d) + 3 - y0;
    var cA = U.canvas(w, h), cB = U.canvas(w, h);
    job = { x0: x0, y0: y0, w: w, h: h, row: 0, A: cA.getContext('2d').createImageData(w, h), B: cB.getContext('2d').createImageData(w, h), cA: cA, cB: cB };
    BK.ready = false;
    bgD = S.bgData.data; bgW = S.bgData.width; bgH = S.bgData.height;
    if (!caus && SEI.light && SEI.light.causticTile) {
      var ct = SEI.light.causticTile(); causN = ct.width; caus = SEI.light.causData.data;
    }
  };
  /* 時間の予算（ms）の中で行を進める */
  BK.work = function (ms) {
    if (!job || BK.ready) return;
    var t0 = g.performance.now(), d = V.dpr, A = job.A.data, Bd = job.B.data, w = job.w;
    while (job.row < job.h) {
      var j = job.row++, sy = (job.y0 + j + 0.5) / d;
      for (var i = 0; i < w; i++) {
        var r = trace((job.x0 + i + 0.5) / d, sy), o = (j * w + i) * 4;
        if (!r.a) continue;
        A[o] = Math.min(255, r.rA * 255); A[o + 1] = Math.min(255, r.gA * 255); A[o + 2] = Math.min(255, r.bA * 255); A[o + 3] = 255;
        Bd[o] = Math.min(255, r.rB * 255); Bd[o + 1] = Math.min(255, r.gB * 255); Bd[o + 2] = Math.min(255, r.bB * 255); Bd[o + 3] = 255;
      }
      if (g.performance.now() - t0 > ms) break;
    }
    if (job.row >= job.h) finish();
  };
  function finish() {
    var cA = job.cA.getContext('2d'), cB = job.cB.getContext('2d');
    cA.putImageData(job.A, 0, 0); cB.putImageData(job.B, 0, 0);
    /* 小さな気泡（まんなかのにごりのまわり） */
    var r = U.rng(19), q = [0, 0, 0], d = V.dpr;
    cA.setTransform(1, 0, 0, 1, -job.x0, -job.y0);
    for (var i = 0; i < 160; i++) {
      var x = (r() - 0.5) * 0.5, y = B.y0 + 0.08 + r() * (B.y1 - B.y0 - 0.16), z = (r() - 0.5) * (r() < 0.7 ? 0.05 : 0.3);
      cam.p(x, y, z, q);
      cA.fillStyle = 'rgba(235,245,250,' + (0.12 + r() * 0.3).toFixed(2) + ')';
      cA.beginPath(); cA.arc(q[0] * d, q[1] * d, (0.3 + r() * 0.8) * d, 0, U.TAU); cA.fill();
    }
    job.A = job.B = null;
    /* 背景の読み出しはもう要らない（メモリを空ける） */
    bgD = null; S.bgData = null;
    BK.imgA = job.cA; BK.imgB = job.cB; BK.at = [job.x0, job.y0];
    BK.ready = true;
  }
  BK.finishNow = function () { while (job && !BK.ready) BK.work(1000); };
  /* 表面をゆっくりすべり落ちる水のしずく（余韻） */
  var sweat = [], rs = U.rng(808);
  BK.update = function (dt, G) {
    if (G.phase !== 'after' && G.phase !== 'lift') return;
    if (G.reveal > 0.5 && sweat.length < 4 && rs() < dt * 0.5) {
      var onFront = rs() < 0.7;
      sweat.push({ f: onFront, u: 0.06 + rs() * 0.88, v: 0, sp: 0.02 + rs() * 0.025, t: 0, wob: rs() * 9 });
    }
    for (var i = sweat.length - 1; i >= 0; i--) {
      var s2 = sweat[i];
      s2.t += dt;
      s2.v += s2.sp * dt * (0.6 + 0.8 * Math.max(0, Math.sin(s2.t * 1.3 + s2.wob)));
      if (s2.v > 1) sweat.splice(i, 1);
    }
  };
  function sweatPos(s2, k, out) {
    var y = B.y1 - 0.01 - (B.y1 - B.y0 - 0.02) * Math.max(0, s2.v - k);
    var w = 0.004 * Math.sin((s2.v - k) * 40 + s2.wob);
    if (s2.f) return cam.p(B.x0 + (B.x1 - B.x0) * s2.u + w, y, B.z0 - 0.001, out);
    return cam.p(B.x0 - 0.001, y, B.z0 + (B.z1 - B.z0) * s2.u + w, out);
  }

  /* ---------- 毎フレーム ---------- */
  var q = [0, 0, 0];
  function face(c, pts) { V.path(c, pts); }
  BK.draw = function (c, G, t) {
    if (!BK.ready) BK.finishNow();
    var d = V.dpr, sun = G.sun;
    var top = [[B.x0, B.y1, B.z0], [B.x1, B.y1, B.z0], [B.x1, B.y1, B.z1], [B.x0, B.y1, B.z1]];
    var front = [[B.x0, B.y0, B.z0], [B.x1, B.y0, B.z0], [B.x1, B.y1, B.z0], [B.x0, B.y1, B.z0]];
    var left = [[B.x0, B.y0, B.z0], [B.x0, B.y0, B.z1], [B.x0, B.y1, B.z1], [B.x0, B.y1, B.z0]];
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(BK.imgA, BK.at[0], BK.at[1]);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, sun);
    c.drawImage(BK.imgB, BK.at[0], BK.at[1]);
    c.restore();
    c.save();
    c.setTransform(d, 0, 0, d, 0, 0);
    /* 中でゆれる光 */
    var rv = U.smooth(G.reveal);
    if (rv > 0.01 && SEI.light && SEI.light.causticTile) {
      c.save();
      c.beginPath(); face(c, top); c.clip();
      if (!BK.cp) BK.cp = c.createPattern(SEI.light.causticTile(), 'repeat');
      var A2 = V.localAffine([B.x0, B.y1, B.z0], [1, 0, 0], [0, 0, 1]), sc = 0.45 / 256;
      c.setTransform(d * A2[0] * sc, d * A2[1] * sc, d * A2[2] * sc, d * A2[3] * sc, d * A2[4], d * A2[5]);
      var ox = Math.sin(t * 0.23) * 30 + t * 2.5, oz = Math.cos(t * 0.19) * 30;
      c.translate(ox, oz);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.1 * sun * rv;
      c.fillStyle = BK.cp; c.fillRect(-ox - 600, -oz - 600, 1600, 1600);
      c.restore();
    }
    /* はじめは表面に霜（白くくもる）→ とけて透きとおる */
    var fr = 1 - U.smooth(G.clear);
    if (fr > 0.01) {
      c.save();
      c.beginPath(); face(c, top); c.clip();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 0.85 * fr + 0.04;
      c.drawImage(SEI.mold.iceScr, SEI.mold.iceAt[0], SEI.mold.iceAt[1]);
      c.restore();
      c.save();
      c.beginPath(); face(c, front); face(c, left); c.clip();
      c.globalAlpha = 0.55 * fr; c.fillStyle = '#dce8f0'; c.fillRect(0, 0, V.W, V.H);
      c.globalAlpha = 0.9 * fr; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H);
      c.restore();
    }
    /* しずく：明るい点と、通ったあとの細いすじ */
    var pa = [0, 0, 0], pb = [0, 0, 0];
    for (var si = 0; si < sweat.length; si++) {
      var sw = sweat[si], kk = Math.min(sw.v, 0.3);
      /* ぬれたすじ：上ほどうすく、少しくねる */
      sweatPos(sw, kk, pb); sweatPos(sw, 0, pa);
      var gr = c.createLinearGradient(pb[0], pb[1], pa[0], pa[1]);
      gr.addColorStop(0, 'rgba(225,242,252,0)'); gr.addColorStop(1, 'rgba(225,242,252,0.16)');
      c.strokeStyle = gr; c.lineWidth = 2.2; c.lineCap = 'round';
      c.beginPath();
      for (var sk = 0; sk <= 6; sk++) { sweatPos(sw, kk * (1 - sk / 6), pb); if (sk) c.lineTo(pb[0], pb[1]); else c.moveTo(pb[0], pb[1]); }
      c.stroke();
      /* しずく：うすい水の玉と、小さな光 */
      c.fillStyle = 'rgba(205,228,242,0.3)';
      c.beginPath(); c.ellipse(pa[0], pa[1] + 0.6, 2.3, 3, 0, 0, U.TAU); c.fill();
      c.fillStyle = 'rgba(250,253,255,0.8)';
      c.beginPath(); c.arc(pa[0] - 0.7, pa[1] - 0.4, 0.9, 0, U.TAU); c.fill();
    }
    /* ぬれた表面のつや：ふちの明るい線 */
    c.lineJoin = 'round';
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = U.rgba(235, 248, 255, 0.35 + 0.25 * sun); c.lineWidth = 1.3;
    V.path(c, [[B.x0, B.y1, B.z1], [B.x0, B.y1, B.z0], [B.x1, B.y1, B.z0]], false); c.stroke();
    V.path(c, [[B.x0, B.y1, B.z0], [B.x0, B.y0, B.z0]], false); c.stroke();
    c.strokeStyle = U.rgba(235, 248, 255, 0.18 + 0.2 * sun); c.lineWidth = 1;
    V.path(c, [[B.x0, B.y1, B.z1], [B.x1, B.y1, B.z1], [B.x1, B.y1, B.z0]], false); c.stroke();
    /* ふちのにじむ光 */
    c.strokeStyle = U.rgba(230, 245, 255, 0.08 + 0.1 * sun); c.lineWidth = 5;
    V.path(c, [[B.x0, B.y1, B.z1], [B.x0, B.y1, B.z0], [B.x1, B.y1, B.z0]], false); c.stroke();
    c.restore();
  };
})(window);
