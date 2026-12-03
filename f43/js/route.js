/* 新幹線 — 運転する路線：車庫（洗車機）→ 出口のカーブ → 本線（大きなカーブ・S字）→ 駅の分岐 → 4番線
   路線の終わりは駅の本線（3番線 x=-6.8）にぴったりつながる。駅の中は station.js が描く。 */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, cam = SK.cam, S = SK.sky, ST = SK.station, D = U.DEG;
  var R = SK.route = {};
  var YR = ST.YR, YS = -1.42, YD = -1.6, YG = -11.1;
  var Z_JOIN = 820, X_JOIN = ST.TR[1];
  R.Z_JOIN = Z_JOIN; R.YG = YG;

  /* ---------- 形：直線とカーブ（ang>0 は右へ曲がる） ---------- */
  var SEGS = [['S', 140], ['C', 240, 45], ['S', 170], ['C', 900, -50], ['S', 230], ['C', 1400, 20], ['S', 170]];
  var DS = 2;
  var TX = [], TZ = [], TH = [], TK = [];
  (function () {
    var x = 0, z = 0, h = 0, k = 0;
    TX.push(x); TZ.push(z); TH.push(h); TK.push(0);
    for (var i = 0; i < SEGS.length; i++) {
      var sg = SEGS[i], L = sg[0] === 'S' ? sg[1] : sg[1] * Math.abs(sg[2]) * D, n = Math.round(L / DS);
      k = sg[0] === 'S' ? 0 : (sg[2] > 0 ? 1 : -1) / sg[1];
      var dl = L / n;
      for (var j = 0; j < n; j++) {
        var hm = h + k * dl * 0.5;
        x += Math.sin(hm) * dl; z += Math.cos(hm) * dl; h += k * dl;
        TX.push(x); TZ.push(z); TH.push(h); TK.push(k);
      }
    }
    /* 終わりが駅の本線（x=-6.8, z=Z_JOIN、-z 向き）に来るように回して動かす */
    var n2 = TX.length - 1, ex = TX[n2], ez = TZ[n2], phi = Math.PI - TH[n2], c = Math.cos(phi), s = Math.sin(phi);
    for (var m = 0; m <= n2; m++) {
      var dx = TX[m] - ex, dz = TZ[m] - ez;
      TX[m] = dx * c + dz * s + X_JOIN; TZ[m] = -dx * s + dz * c + Z_JOIN; TH[m] += phi;
    }
  })();
  var L_B = (TX.length - 1) * DS;           /* 枝の長さ（車庫 → 本線のつなぎ目） */
  R.L_B = L_B;
  R.STOP_S = L_B + Z_JOIN;                  /* 駅の停止位置（運転台が z=0） */
  R.S_MAIN = 140 + 240 * 45 * D;            /* ここから本線（となりにもう1本の線路） */
  R.WASH = [44, 58];                        /* 洗車機 */
  R.SHED = [-34, 14];                       /* 車庫の屋根 */
  R.BUF = -26;                              /* 車止め（運転台からの距離。うしろ） */
  /* カーブ（ちょうどいい速さの目安つき） */
  R.curves = [];
  (function () {
    var s = 0;
    for (var i = 0; i < SEGS.length; i++) {
      var sg = SEGS[i], L = sg[0] === 'S' ? sg[1] : sg[1] * Math.abs(sg[2]) * D;
      if (sg[0] === 'C') R.curves.push({ s0: s, s1: s + L, r: sg[1], dir: sg[2] > 0 ? 1 : -1 });
      s += L;
    }
    /* 駅の分岐（S字）：z 440 → 250 */
    R.curves.push({ s0: L_B + Z_JOIN - 440, s1: L_B + Z_JOIN - 250, r: 1300, dir: 1, turnout: 1 });
    for (var k = 0; k < R.curves.length; k++) { var cv = R.curves[k]; cv.vOk = Math.sqrt(1.6 * cv.r); cv.vBig = Math.sqrt(3.2 * cv.r); }
  })();

  /* s（車庫の発車位置から進んだ m）→ 位置・向き・曲がり */
  var A0 = { x: 0, z: 0, h: 0, k: 0 };
  function at(s, o) {
    o = o || A0;
    if (s <= 0) {
      var h0 = TH[0];
      o.x = TX[0] + Math.sin(h0) * s; o.z = TZ[0] + Math.cos(h0) * s; o.h = h0; o.k = 0; return o;
    }
    if (s < L_B) {
      var f = s / DS, i = Math.floor(f), u = f - i;
      o.x = TX[i] + (TX[i + 1] - TX[i]) * u; o.z = TZ[i] + (TZ[i + 1] - TZ[i]) * u;
      o.h = TH[i] + (TH[i + 1] - TH[i]) * u; o.k = TK[i + 1];
      return o;
    }
    var z = Z_JOIN - (s - L_B);
    o.x = ST.trackX(0, z); o.z = z;
    var xa = ST.trackX(0, z - 1), xb = ST.trackX(0, z + 1);
    o.h = Math.atan2((xa - xb) * 0.5, -1);
    var xa2 = ST.trackX(0, z - 2), xb2 = ST.trackX(0, z + 2);
    o.k = -((xa2 - 2 * o.x + xb2) / 4) ;   /* 右へ曲がると正（-z 向きなので符号を合わせる） */
    if (o.h > Math.PI) o.h -= U.TAU;
    o.h = o.h < 0 ? o.h + U.TAU : o.h;
    return o;
  }
  R.at = at;
  /* 横へずらした点（lat>0 は進む向きの右） */
  function side(p, lat, out, o) { out[o] = p.x + lat * Math.cos(p.h); out[o + 1] = p.z - lat * Math.sin(p.h); }
  R.side = side;

  /* ---------- 色 ---------- */
  var C = {
    deck: [128, 126, 120], slab: [156, 154, 148], railSide: [104, 80, 62], wall: [168, 166, 158], edge: [204, 202, 194],
    girder: [176, 174, 166], pier: [160, 158, 150], pole: [158, 160, 158], wire: [52, 48, 44], beam: [176, 178, 176],
    ground: [112, 132, 86]
  };
  var tmp = [0, 0, 0], LK = 0;
  function col(alb, nx, ny, nz, sh, d, a) {
    S.light(alb, nx, ny, nz, sh, tmp, LK);
    if (d > 30) S.fog(tmp, d, tmp);
    return U.rgb(tmp, a);
  }
  function dist(x, z) { var dx = x - cam.x, dz = z - cam.z; return Math.sqrt(dx * dx + dz * dz); }
  function inFront(x, z, r) { return (x - cam.x) * cam.syw + (z - cam.z) * cam.cyw > -r; }
  var Q = new Float32Array(12);
  function quad(ctx, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) { return cam.quad(ctx, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz); }

  /* ---------- けしき（田畑・川・家・木）：決まった形をはじめに作る ---------- */
  var OBJ = [], FIELDS = [], RIVER = null;
  function nearRoute(x, z, lim) {
    /* 路線（枝＋駅の本線）から lim m より近いか */
    for (var i = 0; i < TX.length; i += 5) { var dx = TX[i] - x, dz = TZ[i] - z; if (dx * dx + dz * dz < lim * lim) return true; }
    if (z < Z_JOIN + lim && z > -900 && Math.abs(x + 8) < lim + 6) return true;
    return false;
  }
  (function () {
    var r = U.rng(5150), p = { x: 0, z: 0, h: 0, k: 0 }, pt = [0, 0];
    var sEnd = L_B + Z_JOIN - 240;
    /* 田畑：路線にそって、左右に2列 */
    var FC = [[118, 150, 80], [98, 128, 72], [176, 166, 98], [138, 120, 90], [140, 166, 96], [112, 140, 84]];
    for (var s = -60; s < sEnd; s += 46) {
      for (var sd = -1; sd <= 1; sd += 2) {
        var lat = 6;
        for (var row = 0; row < 3; row++) {
          var w = 40 + r() * 70, la = lat, lb = lat + w;
          var pts = [];
          at(s, p); side(p, sd * la, pt, 0); pts.push(pt[0], YG + 0.02, pt[1]);
          side(p, sd * lb, pt, 0); pts.push(pt[0], YG + 0.02, pt[1]);
          at(s + 46, p); side(p, sd * lb, pt, 0); pts.push(pt[0], YG + 0.02, pt[1]);
          side(p, sd * la, pt, 0); pts.push(pt[0], YG + 0.02, pt[1]);
          at(s + 23, p); side(p, sd * (la + lb) * 0.5, pt, 0);
          FIELDS.push({ p: new Float32Array(pts), c: FC[(r() * FC.length) | 0], x: pt[0], z: pt[1] });
          lat = lb + 3;
        }
      }
    }
    /* 川（路線の下を横切る） */
    at(R.S_MAIN + 250, p);
    var rp = [], hw = 26, ln = 900, ch = Math.cos(p.h), sh = Math.sin(p.h), fx = Math.sin(p.h), fz = Math.cos(p.h);
    rp.push(p.x - ch * ln - fx * hw, YG + 0.04, p.z + sh * ln - fz * hw, p.x + ch * ln - fx * hw, YG + 0.04, p.z - sh * ln - fz * hw,
      p.x + ch * ln + fx * hw, YG + 0.04, p.z - sh * ln + fz * hw, p.x - ch * ln + fx * hw, YG + 0.04, p.z + sh * ln + fz * hw);
    RIVER = { p: new Float32Array(rp), x: p.x, z: p.z, s: R.S_MAIN + 250 };
    /* 家と木 */
    for (var s2 = -40; s2 < sEnd; s2 += 9) {
      for (var sd2 = -1; sd2 <= 1; sd2 += 2) {
        if (r() < 0.45) continue;
        var lat2 = sd2 * (30 + Math.pow(r(), 1.4) * 190);
        at(s2, p); side(p, lat2, pt, 0);
        var x = pt[0], z = pt[1];
        if (nearRoute(x, z, 24)) continue;
        if (Math.abs(s2 - RIVER.s) < 34) continue;
        var town = U.fbm(x * 0.006 + 11, z * 0.006 + 3, 3);
        var o;
        if (town > 0.52 && r() < 0.75) {
          var wc = r(), rc = r();
          o = { k: 'h', x: x, z: z, w: 7 + r() * 5, d: 6 + r() * 4, hgt: 4.5 + r() * 3 + (r() < 0.12 ? 3 : 0), a: r() * U.PI,
            c: wc < 0.4 ? [222, 220, 212] : wc < 0.7 ? [204, 194, 176] : wc < 0.85 ? [186, 192, 198] : [214, 204, 178],
            rc: rc < 0.4 ? [74, 78, 88] : rc < 0.65 ? [64, 88, 126] : rc < 0.85 ? [130, 80, 64] : [150, 150, 146], win: r() };
        } else {
          o = { k: 't', x: x, z: z, r: 2.6 + r() * 2.8, hgt: 5 + r() * 6, c: r() < 0.5 ? [64, 92, 58] : [84, 108, 64], ph: r() * 10 };
        }
        OBJ.push(o);
      }
    }
  })();
  R._obj = OBJ;

  /* ---------- 描く範囲の区切り（運転台の近くは細かく） ---------- */
  var SL = [];
  function slices(s0) {
    SL.length = 0;
    var a = Math.max(-80, s0 - 40), lim = Math.min(L_B + 2, s0 + 2400);
    var s = a;
    while (s < lim) {
      var d = Math.abs(s - s0), step = d < 30 ? 3 : d < 120 ? 6 : d < 400 ? 14 : d < 1000 ? 30 : 60;
      var curv = Math.abs(at(s).k) > 1e-5;
      if (curv) step = Math.min(step, d < 400 ? 8 : 24);
      var b = Math.min(lim, s + step);
      SL.push(s, b);
      s = b;
    }
    return SL;
  }

  /* 断面の横位置 */
  function wallR(s) { return s >= R.S_MAIN ? 6.9 : 2.6; }

  /* ---------- 描く ---------- */
  var PA = { x: 0, z: 0, h: 0, k: 0 }, PB = { x: 0, z: 0, h: 0, k: 0 }, pa = [0, 0], pb = [0, 0], pc = [0, 0], pd = [0, 0];
  /* s の区間の、横 l0〜l1 の帯（高さ y）を今のパスに足す */
  function band(ctx, l0, l1, y0, y1) {
    side(PA, l0, pa, 0); side(PA, l1, pb, 0); side(PB, l1, pc, 0); side(PB, l0, pd, 0);
    return quad(ctx, pa[0], y0, pa[1], pb[0], y1, pb[1], pc[0], y1, pc[1], pd[0], y0, pd[1]);
  }
  /* たての面（横 l の位置、高さ y0〜y1） */
  function wallq(ctx, l, y0, y1) {
    side(PA, l, pa, 0); side(PB, l, pb, 0);
    return quad(ctx, pa[0], y0, pa[1], pa[0], y1, pa[1], pb[0], y1, pb[1], pb[0], y0, pb[1]);
  }

  R.drawGround = function (ctx, s0) {
    var p = S.pal, i;
    LK = 0;
    /* 地面の円盤（パノラマの足もとまで） */
    var pts = [], N = 24, RR = 240;
    for (i = 0; i < N; i++) { var an = i / N * U.TAU; pts.push(cam.x + Math.cos(an) * RR, YG, cam.z + Math.sin(an) * RR); }
    ctx.beginPath();
    if (cam.path(ctx, pts, N)) {
      S.light(C.ground, 0, 1, 0, 1, tmp); S.fog(tmp, 150, tmp); ctx.fillStyle = U.rgb(tmp); ctx.fill();
    }
    /* 田畑（色ごとにまとめる） */
    var groups = {};
    for (i = 0; i < FIELDS.length; i++) {
      var f = FIELDS[i], d = dist(f.x, f.z);
      if (d > 520 || !inFront(f.x, f.z, 80)) continue;
      var key = f.c.join(',') + (d < 200 ? 'a' : 'b');
      (groups[key] = groups[key] || { c: f.c, d: d < 200 ? 110 : 320, list: [] }).list.push(f);
    }
    for (var k in groups) {
      var gr = groups[k];
      ctx.beginPath();
      for (i = 0; i < gr.list.length; i++) cam.path(ctx, gr.list[i].p, 4);
      ctx.fillStyle = col(gr.c, 0, 1, 0, 1, gr.d); ctx.fill();
    }
    /* あぜ道（明るい線） */
    /* 川 */
    if (RIVER && dist(RIVER.x, RIVER.z) < 1400) {
      ctx.beginPath();
      if (cam.path(ctx, RIVER.p, 4)) {
        var wc = U.mix(U.mix(p.hor, p.zen, 0.45), [70, 110, 140], 0.35);
        S.fog(wc, dist(RIVER.x, RIVER.z), wc);
        ctx.fillStyle = U.rgb(wc); ctx.fill();
      }
    }
    /* 家と木（遠い順） */
    var list = [];
    for (i = 0; i < OBJ.length; i++) {
      var o = OBJ[i], dd = dist(o.x, o.z);
      if (dd > 560 || !inFront(o.x, o.z, 12)) continue;
      list.push([dd, o]);
    }
    list.sort(function (a, b) { return b[0] - a[0]; });
    for (i = 0; i < list.length; i++) drawObj(ctx, list[i][1], list[i][0]);
  };

  var BX = new Float32Array(12);
  function drawObj(ctx, o, d) {
    var p = S.pal;
    if (o.k === 't') {
      var q = cam.proj(o.x, YG + o.hgt * 0.62, o.z); if (!q) return;
      var rr = o.r * q.s; if (rr < 0.4) return;
      var qb = cam.proj(o.x, YG, o.z);
      if (qb && rr > 2) {
        ctx.strokeStyle = col([90, 70, 54], 0, 0, -1, 0.5, d); ctx.lineWidth = Math.max(0.6, 0.35 * q.s);
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(qb.x, qb.y); ctx.stroke();
      }
      ctx.fillStyle = col(o.c, 0, 0, -1, 0.6, d);
      ctx.beginPath(); ctx.ellipse(q.x, q.y, rr, rr * 1.1, 0, 0, U.TAU); ctx.fill();
      if (rr > 3) {
        ctx.fillStyle = col(U.mul(o.c, 1.25), 0, 1, 0, 1, d, 0.8);
        ctx.beginPath(); ctx.ellipse(q.x - rr * 0.2, q.y - rr * 0.35, rr * 0.6, rr * 0.5, 0, 0, U.TAU); ctx.fill();
      }
      return;
    }
    /* 家：箱と屋根 */
    var ca = Math.cos(o.a), sa = Math.sin(o.a), hw = o.w * 0.5, hd = o.d * 0.5, y0 = YG, y1 = YG + o.hgt, yr = y1 + Math.min(2.6, o.d * 0.35);
    var cx = [o.x + ca * hw - sa * hd, o.x - ca * hw - sa * hd, o.x - ca * hw + sa * hd, o.x + ca * hw + sa * hd];
    var cz = [o.z - sa * hw - ca * hd, o.z + sa * hw - ca * hd, o.z + sa * hw + ca * hd, o.z - sa * hw + ca * hd];
    for (var i = 0; i < 4; i++) {
      var j = (i + 1) & 3;
      var nx = (cz[j] - cz[i]), nz = -(cx[j] - cx[i]), nl = Math.sqrt(nx * nx + nz * nz); nx /= nl; nz /= nl;
      var mx = (cx[i] + cx[j]) * 0.5, mz = (cz[i] + cz[j]) * 0.5;
      if (nx * (cam.x - mx) + nz * (cam.z - mz) <= 0) continue;
      ctx.beginPath();
      if (quad(ctx, cx[i], y0, cz[i], cx[i], y1, cz[i], cx[j], y1, cz[j], cx[j], y0, cz[j])) { ctx.fillStyle = col(o.c, nx, 0, nz, 1, d); ctx.fill(); }
      /* 窓（夜は灯る） */
      if (d < 260 && (i & 1) === 0) {
        var lit = p.lights > 0.2 && o.win < 0.75;
        var wcol = lit ? U.rgb(U.mix([90, 100, 110], [255, 214, 140], U.sat(p.lights * 1.4))) : col([96, 112, 128], nx, 0, nz, 0.4, d);
        ctx.beginPath();
        for (var w = 0; w < 2; w++) {
          var t0 = 0.22 + w * 0.36, t1 = t0 + 0.2;
          var ax = cx[i] + (cx[j] - cx[i]) * t0, az = cz[i] + (cz[j] - cz[i]) * t0, bx = cx[i] + (cx[j] - cx[i]) * t1, bz = cz[i] + (cz[j] - cz[i]) * t1;
          ax += nx * 0.05; az += nz * 0.05; bx += nx * 0.05; bz += nz * 0.05;
          quad(ctx, ax, y0 + o.hgt * 0.45, az, ax, y0 + o.hgt * 0.75, az, bx, y0 + o.hgt * 0.75, bz, bx, y0 + o.hgt * 0.45, bz);
        }
        ctx.fillStyle = wcol; ctx.fill();
      }
    }
    /* 屋根（切妻）：棟は長い辺にそって */
    var r0x = (cx[0] + cx[3]) * 0.5, r0z = (cz[0] + cz[3]) * 0.5, r1x = (cx[1] + cx[2]) * 0.5, r1z = (cz[1] + cz[2]) * 0.5;
    var sides = [[0, 1], [2, 3]];
    for (var k = 0; k < 2; k++) {
      var a = sides[k][0], b = sides[k][1];
      var nx2 = (cz[b] - cz[a]), nz2 = -(cx[b] - cx[a]), nl2 = Math.sqrt(nx2 * nx2 + nz2 * nz2); nx2 /= nl2; nz2 /= nl2;
      ctx.beginPath();
      var ra = k === 0 ? [r0x, r0z, r1x, r1z] : [r1x, r1z, r0x, r0z];
      if (quad(ctx, cx[a] + nx2 * 0.4, y1 - 0.2, cz[a] + nz2 * 0.4, cx[b] + nx2 * 0.4, y1 - 0.2, cz[b] + nz2 * 0.4, ra[2], yr, ra[3], ra[0], yr, ra[1])) {
        ctx.fillStyle = col(o.rc, nx2 * 0.6, 0.8, nz2 * 0.6, 1, d); ctx.fill();
      }
    }
    /* 妻（三角） */
    for (var e = 0; e < 2; e++) {
      var ia = e === 0 ? 3 : 1, ib = e === 0 ? 0 : 2, rx = e === 0 ? r0x : r1x, rz = e === 0 ? r0z : r1z;
      var nx3 = (cz[ib] - cz[ia]), nz3 = -(cx[ib] - cx[ia]);
      if (nx3 * (cam.x - rx) + nz3 * (cam.z - rz) <= 0) continue;
      BX[0] = cx[ia]; BX[1] = y1; BX[2] = cz[ia]; BX[3] = cx[ib]; BX[4] = y1; BX[5] = cz[ib]; BX[6] = rx; BX[7] = yr; BX[8] = rz;
      ctx.beginPath(); if (cam.path(ctx, BX, 3)) { ctx.fillStyle = col(o.c, nx3, 0, nz3, 1, d); ctx.fill(); }
    }
  }

  /* 高架の外側の面と橋脚（カーブで見える） */
  function drawGirders(ctx, sl) {
    var i, s, d;
    ctx.beginPath();
    var any = false;
    for (s = Math.ceil((sl[0]) / 30) * 30; s < sl[sl.length - 1]; s += 30) {
      at(s, PA); if (!inFront(PA.x, PA.z, 6)) continue;
      d = dist(PA.x, PA.z); if (d > 1400) continue;
      var w = s >= R.S_MAIN ? 2.15 : 0, hw = s >= R.S_MAIN ? 3.4 : 1.3;
      side(PA, w, pa, 0);
      var ch = Math.cos(PA.h), sh = Math.sin(PA.h), fx = Math.sin(PA.h) * 0.9, fz = Math.cos(PA.h) * 0.9;
      /* 柱（四角い箱を2面だけ） */
      any = quad(ctx, pa[0] - ch * hw - fx, YG, pa[1] + sh * hw - fz, pa[0] + ch * hw - fx, YG, pa[1] - sh * hw - fz,
        pa[0] + ch * hw - fx, YD - 1.6, pa[1] - sh * hw - fz, pa[0] - ch * hw - fx, YD - 1.6, pa[1] + sh * hw - fz) || any;
    }
    if (any) { ctx.fillStyle = col(C.pier, 0, 0, -1, 0.5, 300); ctx.fill(); }
    for (var b = 0; b < 2; b++) {
      ctx.beginPath();
      for (i = 0; i < sl.length; i += 2) {
        at(sl[i], PA); at(sl[i + 1], PB);
        d = dist(PA.x, PA.z);
        if ((b === 0) !== (d < 300)) continue;
        if (!inFront(PA.x, PA.z, 30) && !inFront(PB.x, PB.z, 30)) continue;
        var wr = wallR(sl[i]);
        wallq(ctx, -2.85, YD - 1.7, YR + 2.0);
        wallq(ctx, wr + 0.25, YD - 1.7, YR + 2.0);
      }
      ctx.fillStyle = col(C.girder, 0, 0, -1, 0.7, b === 0 ? 120 : 700); ctx.fill();
    }
  }

  R.draw = function (ctx, s0) {
    if (s0 > L_B + 900) return;
    var sl = slices(s0), i, b, d;
    LK = 0.05;
    drawGirders(ctx, sl);
    var BANDS = [[0, 60, 30], [60, 400, 200], [400, 1e9, 900]];
    for (b = 0; b < 3; b++) {
      var dmin = BANDS[b][0], dmax = BANDS[b][1], dc = BANDS[b][2];
      /* 床 */
      ctx.beginPath();
      for (i = 0; i < sl.length; i += 2) {
        at(sl[i], PA); d = Math.abs((sl[i] + sl[i + 1]) * 0.5 - s0);
        if (d < dmin || d >= dmax) continue;
        at(sl[i + 1], PB);
        band(ctx, -2.6, wallR(sl[i]), YD, YD);
      }
      ctx.fillStyle = col(C.deck, 0, 1, 0, 1, dc); ctx.fill();
      /* スラブ */
      ctx.beginPath();
      for (i = 0; i < sl.length; i += 2) {
        d = Math.abs((sl[i] + sl[i + 1]) * 0.5 - s0);
        if (d < dmin || d >= dmax) continue;
        at(sl[i], PA); at(sl[i + 1], PB);
        band(ctx, -1.2, 1.2, YS, YS);
        if (sl[i] >= R.S_MAIN) band(ctx, 3.1, 5.5, YS, YS);
      }
      ctx.fillStyle = col(C.slab, 0, 1, 0, 1, dc); ctx.fill();
      /* レール：側面（さび色）と頭（光る） */
      ctx.beginPath();
      for (i = 0; i < sl.length; i += 2) {
        d = Math.abs((sl[i] + sl[i + 1]) * 0.5 - s0);
        if (d < dmin || d >= dmax) continue;
        at(sl[i], PA); at(sl[i + 1], PB);
        for (var rr = 0; rr < 4; rr++) {
          if (rr >= 2 && sl[i] < R.S_MAIN) break;
          var o = (rr & 1 ? 0.7175 : -0.7175) + (rr >= 2 ? 4.3 : 0);
          band(ctx, o - 0.04, o + 0.04, YS, YR - 0.015);
        }
      }
      ctx.fillStyle = col(C.railSide, 0, 0.3, -1, 0.7, dc); ctx.fill();
      ctx.beginPath();
      for (i = 0; i < sl.length; i += 2) {
        d = Math.abs((sl[i] + sl[i + 1]) * 0.5 - s0);
        if (d < dmin || d >= dmax) continue;
        at(sl[i], PA); at(sl[i + 1], PB);
        for (var r2 = 0; r2 < 4; r2++) {
          if (r2 >= 2 && sl[i] < R.S_MAIN) break;
          var o2 = (r2 & 1 ? 0.7175 : -0.7175) + (r2 >= 2 ? 4.3 : 0);
          band(ctx, o2 - 0.034, o2 + 0.034, YR, YR);
        }
      }
      var rc = U.mix(S.pal.hor, [230, 232, 236], 0.4 * S.pal.sunI); rc = U.mul(rc, 0.92); if (dc > 30) S.fog(rc, dc, rc);
      ctx.fillStyle = U.rgb(rc); ctx.fill();
      /* かべ（内側）と上のふち */
      ctx.beginPath();
      for (i = 0; i < sl.length; i += 2) {
        d = Math.abs((sl[i] + sl[i + 1]) * 0.5 - s0);
        if (d < dmin || d >= dmax) continue;
        at(sl[i], PA); at(sl[i + 1], PB);
        wallq(ctx, -2.6, YD, YR + 2.0);
        wallq(ctx, wallR(sl[i]), YD, YR + 2.0);
      }
      ctx.fillStyle = col(C.wall, 1, 0, 0, 0.6, dc); ctx.fill();
      ctx.beginPath();
      for (i = 0; i < sl.length; i += 2) {
        d = Math.abs((sl[i] + sl[i + 1]) * 0.5 - s0);
        if (d < dmin || d >= dmax) continue;
        at(sl[i], PA); at(sl[i + 1], PB);
        band(ctx, -2.85, -2.6, YR + 2.0, YR + 2.0);
        var w2 = wallR(sl[i]); band(ctx, w2, w2 + 0.25, YR + 2.0, YR + 2.0);
      }
      ctx.fillStyle = col(C.edge, 0, 1, 0, 1, dc); ctx.fill();
    }
    /* 近くのこまかいもの：スラブの継ぎ目・かべの継ぎ目・レールの留め金具（速さが分かる） */
    var sN = Math.floor((s0 - 10) / 5) * 5;
    ctx.beginPath();
    for (var sj = sN; sj < s0 + 90; sj += 5) {
      if (sj < -80 || sj > L_B) continue;
      at(sj, PA);
      side(PA, -1.2, pa, 0); side(PA, 1.2, pb, 0);
      cam.seg(ctx, pa[0], YS + 0.003, pa[1], pb[0], YS + 0.003, pb[1]);
      if ((sj % 10) === 0) {
        side(PA, -2.6, pa, 0); cam.seg(ctx, pa[0], YD, pa[1], pa[0], YR + 2.0, pa[1]);
        side(PA, wallR(sj), pb, 0); cam.seg(ctx, pb[0], YD, pb[1], pb[0], YR + 2.0, pb[1]);
      }
    }
    ctx.strokeStyle = 'rgba(40,40,40,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath();
    var sf = Math.floor((s0 - 4) / 0.625) * 0.625;
    for (var sk = sf; sk < s0 + 36; sk += 0.625) {
      if (sk < -80 || sk > L_B) continue;
      at(sk, PA);
      for (var r3 = -1; r3 <= 1; r3 += 2) {
        side(PA, r3 * 0.7175 - 0.11, pa, 0); side(PA, r3 * 0.7175 + 0.11, pb, 0);
        var fx = Math.sin(PA.h) * 0.04, fz = Math.cos(PA.h) * 0.04;
        quad(ctx, pa[0] - fx, YS + 0.004, pa[1] - fz, pb[0] - fx, YS + 0.004, pb[1] - fz, pb[0] + fx, YS + 0.004, pb[1] + fz, pa[0] + fx, YS + 0.004, pa[1] + fz);
      }
    }
    ctx.fillStyle = col([60, 60, 62], 0, 1, 0, 1, 10); ctx.fill();
    drawItems(ctx, s0);
    drawPoles(ctx, s0);
  };

  /* ---------- 架線柱・はり・線 ---------- */
  function drawPoles(ctx, s0) {
    var p = S.pal, i, s, d;
    LK = 0.1;
    var list = [];
    for (s = Math.ceil((s0 - 30) / 50) * 50; s < Math.min(L_B, s0 + 2000); s += 50) list.push(s);
    list.reverse();
    for (i = 0; i < list.length; i++) {
      s = list[i]; at(s, PA);
      if (!inFront(PA.x, PA.z, 6)) continue;
      d = dist(PA.x, PA.z);
      var wr = wallR(s) - 0.3;
      for (var k = 0; k < 2; k++) {
        side(PA, k ? wr : -2.3, pa, 0);
        boxAt(ctx, pa[0], pa[1], 0.2, YD, 6.0, PA.h, C.pole, d);
      }
      /* はり */
      side(PA, -2.3, pa, 0); side(PA, wr, pb, 0);
      var fx = Math.sin(PA.h) * 0.12, fz = Math.cos(PA.h) * 0.12;
      ctx.beginPath();
      if (quad(ctx, pa[0] - fx, 5.75, pa[1] - fz, pb[0] - fx, 5.75, pb[1] - fz, pb[0] - fx, 6.05, pb[1] - fz, pa[0] - fx, 6.05, pa[1] - fz)) { ctx.fillStyle = col(C.beam, 0, 0, -1, 1, d); ctx.fill(); }
      ctx.beginPath();
      if (quad(ctx, pa[0] - fx, 5.75, pa[1] - fz, pb[0] - fx, 5.75, pb[1] - fz, pb[0] + fx, 5.75, pb[1] + fz, pa[0] + fx, 5.75, pa[1] + fz)) { ctx.fillStyle = col(C.beam, 0, -1, 0, 0.3, d); ctx.fill(); }
      if (d < 300) {
        ctx.beginPath();
        for (var t = 0; t < (s >= R.S_MAIN ? 2 : 1); t++) { side(PA, t * 4.3, pa, 0); cam.seg(ctx, pa[0], 5.75, pa[1], pa[0], YR + 6.25, pa[1]); }
        ctx.strokeStyle = col(C.pole, 0, 0, -1, 1, d); ctx.lineWidth = Math.max(0.6, Math.min(3, 0.08 * cam.f / Math.max(1, d))); ctx.stroke();
      }
    }
    /* 線（遠さの帯ごと） */
    var sl = SL, WB = [[0, 40], [40, 200], [200, 700], [700, 3000]];
    for (var wb = 0; wb < WB.length; wb++) {
      var dm = Math.max(8, Math.sqrt(WB[wb][0] * WB[wb][1] + 1));
      var w = Math.max(0.35, Math.min(2.4, 0.016 * cam.f / dm)), al = Math.min(1, w * 0.9 + 0.15);
      ctx.beginPath();
      for (i = 0; i < sl.length; i += 2) {
        var dd = Math.abs((sl[i] + sl[i + 1]) * 0.5 - s0);
        if (dd < WB[wb][0] || dd >= WB[wb][1]) continue;
        at(sl[i], PA); at(sl[i + 1], PB);
        for (var t2 = 0; t2 < (sl[i] >= R.S_MAIN ? 2 : 1); t2++) {
          side(PA, t2 * 4.3, pa, 0); side(PB, t2 * 4.3, pb, 0);
          cam.seg(ctx, pa[0], YR + 5.0, pa[1], pb[0], YR + 5.0, pb[1]);
          cam.seg(ctx, pa[0], YR + 6.25, pa[1], pb[0], YR + 6.25, pb[1]);
        }
      }
      ctx.strokeStyle = U.rgb(S.fog(U.mix(C.wire, p.amb, 0.15), dm, tmp), al * 0.85); ctx.lineWidth = w; ctx.stroke();
    }
  }
  /* 向きのある柱（四角） */
  function boxAt(ctx, x, z, hw, y0, y1, h, alb, d) {
    var c = Math.cos(h), s = Math.sin(h);
    var px = [x + (c - s) * hw, x + (-c - s) * hw, x + (-c + s) * hw, x + (c + s) * hw];
    var pz = [z + (-s - c) * hw, z + (s - c) * hw, z + (s + c) * hw, z + (-s + c) * hw];
    for (var i = 0; i < 4; i++) {
      var j = (i + 1) & 3, nx = pz[j] - pz[i], nz = -(px[j] - px[i]);
      var mx = (px[i] + px[j]) * 0.5, mz = (pz[i] + pz[j]) * 0.5;
      if (nx * (cam.x - mx) + nz * (cam.z - mz) <= 0) continue;
      var nl = Math.sqrt(nx * nx + nz * nz);
      ctx.beginPath();
      if (quad(ctx, px[i], y0, pz[i], px[i], y1, pz[i], px[j], y1, pz[j], px[j], y0, pz[j])) { ctx.fillStyle = col(alb, nx / nl, 0, nz / nl, 1, d); ctx.fill(); }
    }
  }
  R.boxAt = boxAt;

  /* ---------- 車庫の屋根・車止め・洗車機・標識 ---------- */
  R.wash = { on: 0, spin: 0, lamp: 0, taps: 0, soap: 1 };
  R.boards = [];
  (function () {
    for (var i = 0; i < R.curves.length; i++) {
      var cv = R.curves[i];
      R.boards.push({ s: cv.s0 - (cv.turnout ? 380 : 220), kind: 'curve', dir: cv.dir, cv: cv });
    }
    R.boards.push({ s: R.STOP_S - 520, kind: 'station' });
  })();

  function drawItems(ctx, s0) {
    var items = [];
    var wm = (R.WASH[0] + R.WASH[1]) * 0.5;
    if (Math.abs(wm - s0) < 900) items.push([Math.abs(wm - s0), 'wash']);
    if (s0 < 400) items.push([Math.abs(R.SHED[0] - s0) + 5, 'shed']);
    for (var i = 0; i < R.boards.length; i++) {
      var bd = R.boards[i];
      if (bd.s > s0 - 5 && bd.s < s0 + 900 && bd.s < L_B) items.push([bd.s - s0, 'board', bd]);
    }
    items.sort(function (a, b) { return b[0] - a[0]; });
    for (var k = 0; k < items.length; k++) {
      if (items[k][1] === 'wash') drawWash(ctx, s0);
      else if (items[k][1] === 'shed') drawShed(ctx, s0);
      else drawBoard(ctx, items[k][2]);
    }
  }

  function drawShed(ctx, s0) {
    LK = 0.6;
    var i, a = R.SHED[0], b = R.SHED[1];
    /* 天井（下から見る面）と、出口の前のふち */
    var segs = [a, a + 12, a + 24, a + 36, b];
    for (i = 0; i < segs.length - 1; i++) {
      at(segs[i], PA); at(segs[i + 1], PB);
      ctx.beginPath();
      if (band(ctx, -4.2, 4.2, YR + 7.2, YR + 7.2)) { ctx.fillStyle = col([200, 202, 204], 0, -1, 0, 0, 20); ctx.fill(); }
      /* 横のかべ（明かりとりの窓） */
      ctx.beginPath(); wallq(ctx, -4.2, YD, YR + 7.2); wallq(ctx, 4.2, YD, YR + 7.2);
      ctx.fillStyle = col([186, 190, 194], 1, 0, 0, 0.2, 20); ctx.fill();
      ctx.beginPath(); wallq(ctx, -4.15, YR + 4.2, YR + 6.2); wallq(ctx, 4.15, YR + 4.2, YR + 6.2);
      ctx.fillStyle = U.rgb(U.mix(S.pal.hor, [255, 255, 255], 0.3), 0.8); ctx.fill();
    }
    /* 天井の明かり */
    ctx.beginPath();
    for (var s = a + 3; s < b; s += 6) {
      at(s, PA); at(s + 1.5, PB);
      band(ctx, -0.3, 0.3, YR + 7.15, YR + 7.15);
    }
    ctx.fillStyle = 'rgb(255,252,236)'; ctx.fill();
    /* 出口のふち（はり） */
    at(b, PA);
    side(PA, -4.4, pa, 0); side(PA, 4.4, pb, 0);
    ctx.beginPath();
    if (quad(ctx, pa[0], YR + 6.6, pa[1], pb[0], YR + 6.6, pb[1], pb[0], YR + 7.9, pb[1], pa[0], YR + 7.9, pa[1])) { ctx.fillStyle = col([96, 128, 176], 0, 0, -1, 0.3, 20); ctx.fill(); }
    LK = 0.05;
  }

  /* 駅の区間（station.js が描いたあと）：標識と、ホームの停止位置のしるし */
  R.drawLate = function (ctx, s0) {
    var i;
    for (i = 0; i < R.boards.length; i++) {
      var bd = R.boards[i];
      if (bd.s >= L_B && bd.s > s0 - 5 && bd.s < s0 + 900) drawBoard(ctx, bd);
    }
    if (R.STOP_S - s0 < 700 && R.STOP_S - s0 > -60) drawStopMark(ctx);
  };
  /* 停止位置：ホームのふちの黄色い線と、星のついた板（運転台の窓の横にくる） */
  function drawStopMark(ctx) {
    var d = dist(0.3, 0), t = SK.game.t;
    LK = 0.4;
    ctx.beginPath();
    if (quad(ctx, 0.02, 0.012, -0.25, 0.85, 0.012, -0.25, 0.85, 0.012, 0.25, 0.02, 0.012, 0.25)) { ctx.fillStyle = 'rgb(255,214,60)'; ctx.fill(); }
    boxAt(ctx, 0.35, 0.6, 0.05, 0, 1.9, Math.PI, [90, 92, 96], d);
    var q = cam.proj(0.35, 2.25, 0.6); if (!q) { LK = 0.05; return; }
    var r = Math.max(4, 0.42 * q.s);
    ctx.save(); ctx.translate(q.x, q.y);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#d23c3c'; ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.beginPath(); ctx.rect(-r, -r, r * 2, r * 2); ctx.fill(); ctx.stroke();
    SK.ui.star(ctx, 0, 0, r * 0.7 * (1 + 0.08 * Math.sin(t * 5)), '#ffb800');
    ctx.restore();
    /* 遠くからでも分かる光 */
    var gk = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var R2 = r * 3, gr = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, R2);
    gr.addColorStop(0, 'rgba(255,220,100,' + (0.35 * gk).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,220,100,0)');
    ctx.fillStyle = gr; ctx.fillRect(q.x - R2, q.y - R2, R2 * 2, R2 * 2);
    ctx.restore();
    LK = 0.05;
  }

  /* 洗車機：門の形の骨組み・左右の回るブラシ・上のブラシ・水 */
  var BR = [[-2.25, 0], [2.25, 0]];
  function drawWash(ctx, s0) {
    var w = R.wash, p = S.pal, a = R.WASH[0], b = R.WASH[1], i, d;
    LK = 0.3;
    at((a + b) * 0.5, PA); d = dist(PA.x, PA.z);
    /* 柱 */
    var posts = [a, b];
    for (i = 0; i < 2; i++) {
      at(posts[i], PA);
      for (var k = -1; k <= 1; k += 2) { side(PA, k * 2.75, pa, 0); boxAt(ctx, pa[0], pa[1], 0.28, YD, YR + 5.6, PA.h, [236, 238, 240], d); }
    }
    /* 上の箱（屋根） */
    at(a, PA); at(b, PB);
    ctx.beginPath(); if (band(ctx, -3.05, 3.05, YR + 5.25, YR + 5.25)) { ctx.fillStyle = col([220, 224, 228], 0, -1, 0, 0, d); ctx.fill(); }
    ctx.beginPath(); wallq(ctx, -3.05, YR + 5.25, YR + 6.2); wallq(ctx, 3.05, YR + 5.25, YR + 6.2);
    ctx.fillStyle = col([60, 120, 200], 1, 0, 0, 0.6, d); ctx.fill();
    /* 正面の看板（入口の上） */
    at(a, PA);
    side(PA, -3.05, pa, 0); side(PA, 3.05, pb, 0);
    ctx.beginPath();
    if (quad(ctx, pa[0], YR + 5.25, pa[1], pb[0], YR + 5.25, pb[1], pb[0], YR + 6.2, pb[1], pa[0], YR + 6.2, pa[1])) { ctx.fillStyle = col([70, 140, 220], 0, 0, -1, 0.8, d); ctx.fill(); }
    /* 泡の絵（白い丸3つ）とランプ */
    var lampC = w.on ? [120, 240, 140] : [150, 150, 150];
    for (var bi = 0; bi < 3; bi++) {
      var t = 0.3 + bi * 0.2;
      var bx = pa[0] + (pb[0] - pa[0]) * t, bz = pa[1] + (pb[1] - pa[1]) * t;
      var q = cam.proj(bx, YR + 5.72 + (bi === 1 ? 0.1 : 0), bz); if (!q) continue;
      var rr = (bi === 1 ? 0.3 : 0.22) * q.s;
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.arc(q.x, q.y, rr, 0, U.TAU); ctx.fill();
    }
    for (var li = -1; li <= 1; li += 2) {
      var lx = PA.x + li * 2.75 * Math.cos(PA.h) - Math.sin(PA.h) * 0.35, lz = PA.z - li * 2.75 * Math.sin(PA.h) - Math.cos(PA.h) * 0.35;
      var ql = cam.proj(lx, YR + 4.2, lz); if (!ql) continue;
      var rl = Math.max(1.5, 0.22 * ql.s);
      ctx.fillStyle = U.rgb(lampC); ctx.beginPath(); ctx.arc(ql.x, ql.y, rl, 0, U.TAU); ctx.fill();
      if (w.on) {
        var gr = ctx.createRadialGradient(ql.x, ql.y, 0, ql.x, ql.y, rl * 5);
        gr.addColorStop(0, 'rgba(140,255,160,0.5)'); gr.addColorStop(1, 'rgba(140,255,160,0)');
        ctx.fillStyle = gr; ctx.fillRect(ql.x - rl * 5, ql.y - rl * 5, rl * 10, rl * 10);
      }
    }
    /* ブラシ（たての円柱：画面では縦長の帯。回るとしまが流れる） */
    var bs = [a + 4, b - 4];
    var list = [];
    for (i = 0; i < 2; i++) for (var j = 0; j < 2; j++) list.push([bs[i], BR[j][0]]);
    list.sort(function (x, y) { at(x[0], PA); side(PA, x[1], pa, 0); var dx = dist(pa[0], pa[1]); at(y[0], PA); side(PA, y[1], pb, 0); return dist(pb[0], pb[1]) - dx; });
    for (i = 0; i < list.length; i++) {
      at(list[i][0], PA); var lat = list[i][1];
      var inward = w.brushIn || 0;
      side(PA, lat - Math.sign(lat) * inward * 0.45, pa, 0);
      drawBrush(ctx, pa[0], pa[1], YR + 0.3, YR + 4.6, 0.62, w.spin, d, list[i][0]);
    }
    /* 上のブラシ（横向き） */
    at((a + b) * 0.5, PA);
    side(PA, -2.0, pa, 0); side(PA, 2.0, pb, 0);
    var q0 = cam.proj(pa[0], YR + 4.75, pa[1], { x: 0, y: 0, d: 0, s: 0 }), q1 = cam.proj(pb[0], YR + 4.75, pb[1], { x: 0, y: 0, d: 0, s: 0 });
    if (q0 && q1) {
      var th = 0.45 * (q0.s + q1.s) * 0.5;
      ctx.save();
      ctx.strokeStyle = 'rgb(80,150,230)'; ctx.lineCap = 'round'; ctx.lineWidth = th * 2;
      ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,170,210,0.8)'; ctx.lineWidth = Math.max(1, th * 0.5);
      ctx.setLineDash([th * 0.7, th * 0.9]); ctx.lineDashOffset = -w.spin * th * 4;
      ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(q1.x, q1.y); ctx.stroke();
      ctx.restore();
    }
    LK = 0.05;
  }
  var tq = { x: 0, y: 0, d: 0, s: 0 }, tq2 = { x: 0, y: 0, d: 0, s: 0 };
  function drawBrush(ctx, x, z, y0, y1, r, spin, d, s) {
    var qa = cam.proj(x, y0, z, tq); if (!qa) return;
    var ax = qa.x, ay = qa.y, as = qa.s;
    var qb = cam.proj(x, y1, z, tq2); if (!qb) return;
    var rw = r * (as + qb.s) * 0.5;
    if (rw < 0.5) return;
    var p = S.pal, lt = 0.75 + 0.25 * p.sunI;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax - rw, ay); ctx.lineTo(qb.x - rw, qb.y); ctx.lineTo(qb.x + rw, qb.y); ctx.lineTo(ax + rw, ay); ctx.closePath();
    var gr = ctx.createLinearGradient(ax - rw, 0, ax + rw, 0);
    gr.addColorStop(0, U.rgb(U.mul([60, 110, 200], lt * 0.7))); gr.addColorStop(0.45, U.rgb(U.mul([110, 170, 250], lt))); gr.addColorStop(1, U.rgb(U.mul([50, 96, 180], lt * 0.65)));
    ctx.fillStyle = gr; ctx.fill();
    ctx.clip();
    /* しま（回ると流れる） */
    ctx.strokeStyle = 'rgba(255,170,210,0.7)'; ctx.lineWidth = Math.max(1, rw * 0.35);
    var n = 6, ph = (spin * 1.7 + s) % 1;
    ctx.beginPath();
    for (var i = -1; i < n + 1; i++) {
      var u = ((i + ph) / n) * 2 - 1, xo = Math.sin(u * Math.PI * 0.5) * rw;
      ctx.moveTo(ax + xo, ay); ctx.lineTo(qb.x + xo, qb.y);
    }
    ctx.stroke();
    /* 毛先のふち */
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(1, rw * 0.08);
    ctx.beginPath(); ctx.moveTo(ax - rw, ay); ctx.lineTo(qb.x - rw, qb.y); ctx.moveTo(ax + rw, ay); ctx.lineTo(qb.x + rw, qb.y); ctx.stroke();
  }
  /* 洗車機が画面のどこか（さわる判定用） */
  R.washScreen = function () {
    at((R.WASH[0] + R.WASH[1]) * 0.5, PA);
    var q = cam.proj(PA.x, YR + 3.2, PA.z); if (!q) return null;
    return { x: q.x, y: q.y, r: Math.max(40, 3.6 * q.s), d: q.d };
  };

  /* 標識：黄色いひし形にカーブの矢印（文字なし）／駅のしるし */
  function drawBoard(ctx, bd) {
    at(bd.s, PA); side(PA, -2.35, pa, 0);
    var d = dist(pa[0], pa[1]);
    LK = 0.2;
    boxAt(ctx, pa[0], pa[1], 0.05, YR + 2.0, YR + 3.4, PA.h, [90, 92, 96], d);
    var q = cam.proj(pa[0], YR + 3.75, pa[1]); if (!q) return;
    var r = 0.5 * q.s; if (r < 1) return;
    var lt = S.light([255, 255, 255], 0, 0, -1, 0.6, [0, 0, 0], 0.5);
    var k = U.clamp((lt[0] + lt[1] + lt[2]) / 600, 0.35, 1.05);
    ctx.save(); ctx.translate(q.x, q.y);
    if (bd.kind === 'curve') {
      ctx.fillStyle = U.rgb(U.mul([250, 200, 40], k)); ctx.strokeStyle = U.rgb(U.mul([40, 40, 40], k));
      ctx.lineWidth = Math.max(1, r * 0.1);
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      /* 曲がる矢印 */
      ctx.strokeStyle = U.rgb(U.mul([30, 30, 30], k)); ctx.lineWidth = Math.max(1, r * 0.16); ctx.lineCap = 'round';
      var dx = bd.dir;
      ctx.beginPath(); ctx.moveTo(-dx * r * 0.15, r * 0.5); ctx.lineTo(-dx * r * 0.15, 0); ctx.quadraticCurveTo(-dx * r * 0.15, -r * 0.3, dx * r * 0.3, -r * 0.3); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath(); ctx.moveTo(dx * r * 0.5, -r * 0.3); ctx.lineTo(dx * r * 0.22, -r * 0.5); ctx.lineTo(dx * r * 0.22, -r * 0.1); ctx.closePath(); ctx.fill();
    } else {
      /* 駅：青い丸に白いホームと列車の形 */
      ctx.fillStyle = U.rgb(U.mul([40, 110, 200], k)); ctx.beginPath(); ctx.arc(0, 0, r, 0, U.TAU); ctx.fill();
      ctx.fillStyle = U.rgb(U.mul([255, 255, 255], k));
      ctx.fillRect(-r * 0.6, r * 0.2, r * 1.2, r * 0.18);
      ctx.beginPath(); ctx.moveTo(-r * 0.55, r * 0.1); ctx.lineTo(r * 0.3, r * 0.1); ctx.quadraticCurveTo(r * 0.62, r * 0.05, r * 0.62, -r * 0.25); ctx.lineTo(-r * 0.55, -r * 0.25); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    LK = 0.05;
  }
})(window);
