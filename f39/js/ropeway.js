/* ロープウェイ — ロープ・鉄塔・駅・ゴンドラ（線と面で描く）
   交走式：手前の線（z=-7.2）に赤いゴンドラ、奥の線（z=+7.2）に青いゴンドラ。
   それぞれ 支えるロープ（支索）2本と、引っぱるロープ（曳索）1本。 */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U, V = RW.view, W = RW.world, T = RW.terrain, S = RW.sky;
  var R = RW.rope = {};
  var B = W.BASE, SM = W.SUMMIT, TW = W.TOWER, GA = W.GAUGE;

  /* ---------- ロープの形（2つの径間、放物線のたるみ） ---------- */
  var SPANS = [
    { x1: B.ropeX, y1: B.ropeY, x2: TW.x, y2: TW.top, sag: 24 },
    { x1: TW.x, y1: TW.top, x2: SM.ropeX, y2: SM.ropeY, sag: 33 }
  ];
  R.SPANS = SPANS;
  R.y = function (x) {
    if (x <= B.ropeX) return B.ropeY;
    if (x >= SM.ropeX) return SM.ropeY;
    var s = x < TW.x ? SPANS[0] : SPANS[1], u = (x - s.x1) / (s.x2 - s.x1);
    return s.y1 + (s.y2 - s.y1) * u - 4 * s.sag * u * (1 - u);
  };
  R.dy = function (x) {
    if (x <= B.ropeX || x >= SM.ropeX) return 0;
    var s = x < TW.x ? SPANS[0] : SPANS[1], L = s.x2 - s.x1, u = (x - s.x1) / L;
    return (s.y2 - s.y1) / L - 4 * s.sag * (1 - 2 * u) / L;
  };
  /* 道のり s（m）と x の表（ゴンドラの止まる所から止まる所まで） */
  var X0 = B.dockX, X1 = SM.dockX, NS = 0, SX = null;
  (function () {
    var acc = [0], x = X0, n = Math.ceil(X1 - X0);
    for (var i = 1; i <= n; i++) {
      var xa = X0 + i - 1, xb = Math.min(X1, X0 + i), dy = R.y(xb) - R.y(xa);
      acc.push(acc[i - 1] + Math.sqrt((xb - xa) * (xb - xa) + dy * dy));
    }
    R.L = acc[n];
    /* s → x の表（1m ごと） */
    NS = Math.ceil(R.L) + 1; SX = new Float32Array(NS + 1);
    var j = 0;
    for (var s = 0; s <= NS; s++) {
      while (j < n - 1 && acc[j + 1] < s) j++;
      var t = U.clamp((s - acc[j]) / ((acc[j + 1] - acc[j]) || 1), 0, 1);
      SX[s] = X0 + j + t;
    }
  })();
  R.xAt = function (s) {
    if (s <= 0) return X0; if (s >= R.L) return X1;
    var i = s | 0, t = s - i;
    return SX[i] + (SX[i + 1] - SX[i]) * t;
  };
  /* 地面との間（確かめ用） */
  R.clearance = function () {
    var worst = 1e9, wx = 0;
    for (var x = B.ropeX + 5; x < SM.ropeX - 2; x += 2) {
      var gnd = Math.max(W.near.h(x, -GA), W.near.h(x, GA));
      var c = R.y(x) - 9.5 - gnd;
      if (c < worst) { worst = c; wx = x; }
    }
    return { min: worst, x: wx };
  };

  /* ---------- 色と光 ---------- */
  var P = {};
  var sunVis = 1;
  /* 物の面の色：base（0..255）、法線、日なたの割合 */
  function lit(base, nx, ny, nz, vis, amb) {
    var L = S.L, s = S.sun;
    var d = nx * s[0] + ny * s[1] + nz * s[2];
    var sl = (d > 0 ? d : 0) * vis;
    var a = (amb === undefined ? 1 : amb) * (0.78 + 0.22 * ny);
    return [
      base[0] * (sl * L.sun[0] + a * L.sky[0] * 1.25) / 255,
      base[1] * (sl * L.sun[1] + a * L.sky[1] * 1.25) / 255,
      base[2] * (sl * L.sun[2] + a * L.sky[2] * 1.25) / 255
    ];
  }
  R.lit = lit;
  /* かすみ */
  function hazeK(dist, y) {
    var dy = y - V.y, od, rho = T.airRho(), hs = T.airHs();
    var camA = Math.exp(-(V.y + 200) / hs) * rho * T.fogK;
    if (dy > 1 || dy < -1) { var e = dy / hs; od = camA * dist * (1 - Math.exp(-e)) / e; } else od = camA * dist;
    return 1 - Math.exp(-od);
  }
  function fogged(c, k) {
    var h = T.hz;
    return [c[0] + (h[0] - c[0]) * k, c[1] + (h[1] - c[1]) * k, c[2] + (h[2] - c[2]) * k];
  }
  R.hazeK = hazeK; R.fogged = fogged;
  /* 雲にかくれる分：カメラが雲海の上なら 雲の上面より下の物は見えない。
     カメラが雲の下なら 雲の層の向こう（上）の物は見えない。1 = 見える */
  R.cloudVis = function (x, y, z) {
    var v = 1, CB = W.CLOUD_BASE;
    if (T.cloudOn > 0.01 && V.y > y) {
      var ct = T.cloudAt(x, z);
      var thin = U.sstep(CB - 40, CB + 45, ct);
      ct -= (1 - T.cloudOn) * 260;
      v *= 1 - thin * U.sstep(ct - 3, ct - 30, y);
    }
    if (T.deck > 0.01 && V.y < CB - 3 && y > CB - 25) {
      var f = (CB - V.y) / Math.max(1, y - V.y);
      var th = T.cloudAt(V.x + (x - V.x) * f, V.z + (z - V.z) * f) - CB;
      v *= 1 - T.deck * U.sstep(CB - 25, CB + 30, y) * U.sstep(8, 45, th);
    }
    return v;
  };
  function withVis(fn, pos) {
    return function (c, a) {
      var p = pos(a), v = R.cloudVis(p[0], p[1], p[2]);
      if (v < 0.01) return;
      if (v > 0.995) { fn(c, a); return; }
      c.save(); c.globalAlpha = v; fn(c, a); c.restore();
    };
  }
  function css(c, a) { return U.rgb(c, a); }

  var o1 = {}, o2 = {}, o3 = {}, o4 = {};
  function pr(x, y, z, o) { return V.proj(x, y, z, o); }

  /* 面（世界の点の配列）を塗る。裏向きなら描かない */
  function face(c, pts, col, stroke) {
    var n = pts.length, ok = true;
    c.beginPath();
    for (var i = 0; i < n; i++) {
      var p = pts[i];
      if (!V.proj(p[0], p[1], p[2], o1)) { ok = false; break; }
      if (i === 0) c.moveTo(o1.x, o1.y); else c.lineTo(o1.x, o1.y);
    }
    if (!ok) return;
    c.closePath();
    c.fillStyle = col; c.fill();
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 0.6; c.stroke(); }
  }
  function facing(px, py, pz, nx, ny, nz) {
    return (V.x - px) * nx + (V.y - py) * ny + (V.z - pz) * nz > 0;
  }
  /* 箱（向きのある面だけ） */
  function box(c, x0, x1, y0, y1, z0, z1, base, vis, opt) {
    var cxm = (x0 + x1) / 2, cym = (y0 + y1) / 2, czm = (z0 + z1) / 2;
    var dist = Math.sqrt((cxm - V.x) * (cxm - V.x) + (czm - V.z) * (czm - V.z) + (cym - V.y) * (cym - V.y));
    var hk = hazeK(dist, cym);
    var F = [
      [0, 0, -1, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], z0, 'S'],
      [0, 0, 1, [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], z1, 'N'],
      [-1, 0, 0, [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], x0, 'W'],
      [1, 0, 0, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], x1, 'E'],
      [0, 1, 0, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], y1, 'T'],
      [0, -1, 0, [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], y0, 'B']
    ];
    for (var i = 0; i < 6; i++) {
      var f = F[i], p = f[3][0];
      if (opt && opt.skip && opt.skip.indexOf(f[5]) >= 0) continue;
      if (!facing(p[0], p[1], p[2], f[0], f[1], f[2])) continue;
      var b = opt && opt.cols && opt.cols[f[5]] || base;
      var col = fogged(lit(b, f[0], f[1], f[2], vis, f[5] === 'B' ? 0.95 : 1), hk);
      face(c, f[3], css(col), opt && opt.edge ? css(U.mul(col, 0.8)) : null);
      if (opt && opt.deco) opt.deco(c, f[5], f[3], col, hk);
    }
  }
  R.box = box; R.face = face;

  /* ---------- ロープ ---------- */
  /* 光る筋：ロープの向き t、見る向き v、太陽 s。鏡のように反射するのは t・v = -t・s のとき */
  function drawRope(c, zc, yOff, diam, xa, xb, col, glintK) {
    var s = S.sun, step = 5, first = true, prevX = 0, prevY = 0, prevOk = false;
    var baseW = diam;
    c.lineCap = 'round';
    var x = xa;
    var segs = [];
    while (x < xb) {
      var x2 = Math.min(xb, x + step);
      var y1 = R.y(x) + yOff, y2 = R.y(x2) + yOff;
      var ok1 = V.proj(x, y1, zc, o1), d1 = o1.d, k1 = o1.k, sx1 = o1.x, sy1 = o1.y;
      var ok2 = V.proj(x2, y2, zc, o2);
      if (ok1 && ok2) segs.push(sx1, sy1, o2.x, o2.y, (d1 + o2.d) * 0.5, (k1 + o2.k) * 0.5, x, (y1 + y2) * 0.5, (y2 - y1) / (x2 - x));
      /* 近いほど細かく */
      step = U.clamp(Math.abs(d1) * 0.05, 1.5, 12);
      x = x2;
    }
    /* 太さごとにまとめて描く */
    var hz = T.hz, cvOn = T.cloudOn > 0.01 || T.deck > 0.01;
    for (var i = 0; i < segs.length; i += 9) {
      var w = baseW * segs[i + 5], a = cvOn ? R.cloudVis(segs[i + 6], segs[i + 7], zc) : 1;
      if (a < 0.01) continue;
      if (w < 0.9) { a *= Math.max(0.3, w / 0.9); w = 0.9; }
      var hk = hazeK(segs[i + 4], segs[i + 7]);
      var cr = col[0] + (hz[0] - col[0]) * hk, cg = col[1] + (hz[1] - col[1]) * hk, cb = col[2] + (hz[2] - col[2]) * hk;
      /* 光る筋 */
      if (glintK > 0) {
        var tx = 1, ty = segs[i + 8], tl = Math.sqrt(1 + ty * ty); tx /= tl; ty /= tl;
        var vx = segs[i + 6] - V.x, vy = segs[i + 7] - V.y, vz = zc - V.z, vl = Math.sqrt(vx * vx + vy * vy + vz * vz);
        var tv = (tx * vx + ty * vy) / vl, ts = tx * s[0] + ty * s[1];
        var e = tv + ts, gl = Math.exp(-e * e * 900) * glintK * (s[1] > -0.02 ? 1 : 0);
        if (gl > 0.01) {
          var sc = S.L.sun;
          cr += (Math.min(255, sc[0] * 1.1) - cr) * gl; cg += (Math.min(255, sc[1] * 1.05) - cg) * gl; cb += (sc[2] - cb) * gl;
          a = Math.min(1, a + gl * 0.8);
        }
      }
      c.strokeStyle = 'rgba(' + (cr | 0) + ',' + (cg | 0) + ',' + (cb | 0) + ',' + a.toFixed(3) + ')';
      c.lineWidth = w;
      c.beginPath(); c.moveTo(segs[i], segs[i + 1]); c.lineTo(segs[i + 2], segs[i + 3]); c.stroke();
    }
  }
  /* 1つの線（2本の支索と曳索） */
  R.drawTrack = function (c, zc, haulCabS) {
    var col = [70, 72, 76];
    drawRope(c, zc - 0.42, 0, 0.055, B.ropeX - 22, SM.ropeX + 22, col, 0.9);
    drawRope(c, zc + 0.42, 0, 0.055, B.ropeX - 22, SM.ropeX + 22, col, 0.9);
    drawRope(c, zc, -1.35, 0.04, B.ropeX - 22, SM.ropeX + 22, [54, 50, 48], 0.6);
  };

  /* ---------- 鉄塔（鋼の骨組み） ---------- */
  R.drawTower = function (c) {
    var x = TW.x, y0 = TW.ground - 2, y1 = TW.top - 3.2, top = TW.top;
    var dist = Math.hypot(x - V.x, (y0 + y1) / 2 - V.y, 0 - V.z);
    if (dist > 9000) return;
    var hk = hazeK(dist, (y0 + y1) / 2);
    var base = [150, 156, 160];
    var cs = fogged(lit(base, -0.3, 0.2, -0.9, 1), hk), csh = fogged(lit(base, 0.3, 0.2, 0.9, 1, 0.7), hk);
    var k = V.f / Math.max(10, dist);
    var lw = U.clamp(0.42 * k, 0.6, 6), lw2 = U.clamp(0.16 * k, 0.4, 3);
    /* 脚：下は 10m 四方、上は 3.2m 四方 */
    var bw = 5.2, tw = 1.6, nP = 8;
    function leg(sx, sz, t) { var w = bw + (tw - bw) * t; return [x + sx * w, y0 + (y1 - y0) * t, sz * w]; }
    function line(a, b, w, col) {
      if (!V.proj(a[0], a[1], a[2], o1) || !V.proj(b[0], b[1], b[2], o2)) return;
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath(); c.moveTo(o1.x, o1.y); c.lineTo(o2.x, o2.y); c.stroke();
    }
    var corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    /* 奥の面 → 手前の面 */
    var facesOrder = [[2, 3, 'N'], [1, 2, 'E'], [3, 0, 'W'], [0, 1, 'S']];
    var cBack = css(csh), cFront = css(cs);
    c.lineCap = 'butt';
    for (var fi = 0; fi < 4; fi++) {
      var fa = corners[facesOrder[fi][0]], fb = corners[facesOrder[fi][1]], front = fi === 3 || (fi === 1 && V.x > x) || (fi === 2 && V.x < x);
      var colr = front ? cFront : cBack;
      for (var p = 0; p < nP; p++) {
        var t0 = p / nP, t1 = (p + 1) / nP;
        var a0 = leg(fa[0], fa[1], t0), b0 = leg(fb[0], fb[1], t0), a1 = leg(fa[0], fa[1], t1), b1 = leg(fb[0], fb[1], t1);
        line(a0, b1, lw2, colr); line(b0, a1, lw2, colr);
        line(a1, b1, lw2, colr);
      }
    }
    for (var li = 0; li < 4; li++) { var cc = corners[li]; line(leg(cc[0], cc[1], 0), leg(cc[0], cc[1], 1), lw, li < 2 ? cFront : cBack); }
    /* 頭の横はり（両方の線をささえる） */
    var aw = 10.4;
    box(c, x - 1.1, x + 1.1, y1, y1 + 1.6, -aw, aw, base, 1);
    box(c, x - 0.7, x + 0.7, y1 - 2.6, y1, -aw * 0.75, aw * 0.75, base, 1, { skip: ['T'] });
    /* 足場の手すり */
    line([x - 1.5, y1 + 2.6, -aw], [x - 1.5, y1 + 2.6, aw], lw2, cFront);
    line([x + 1.5, y1 + 2.6, -aw], [x + 1.5, y1 + 2.6, aw], lw2, cBack);
    /* サドル（ロープが乗るくつ） */
    for (var si = -1; si <= 1; si += 2) {
      var zc = si * GA;
      var shoe = fogged(lit([60, 60, 64], 0, 1, -0.3, 1), hk);
      c.fillStyle = css(shoe);
      c.beginPath();
      var ok = true;
      for (var q = 0; q <= 8; q++) {
        var xx = x - 4 + q, yy = top - 0.15 - 0.03 * (xx - x) * (xx - x) - 0.2;
        if (!V.proj(xx, yy, zc - 0.7, o1)) { ok = false; break; }
        if (q === 0) c.moveTo(o1.x, o1.y); else c.lineTo(o1.x, o1.y);
      }
      if (ok && V.proj(x + 2, y1 + 1.6, zc - 0.7, o1)) { c.lineTo(o1.x, o1.y); V.proj(x - 2, y1 + 1.6, zc - 0.7, o1); c.lineTo(o1.x, o1.y); c.closePath(); c.fill(); }
    }
    /* 赤いランプ（先端） */
    if (V.proj(x, y1 + 3.2, -aw, o1)) {
      var blink = 0.5 + 0.5 * Math.sin(U.now() / 600);
      c.fillStyle = 'rgba(255,60,40,' + (0.35 + 0.4 * blink * U.sstep(0.6, 1.2, S.k)).toFixed(3) + ')';
      c.beginPath(); c.arc(o1.x, o1.y, Math.max(1, 0.35 * o1.k), 0, Math.PI * 2); c.fill();
    }
  };

  /* ---------- 駅 ---------- */
  var CONC = [196, 190, 178], CONC2 = [176, 172, 164], ROOF = [92, 96, 100], GLASS = [60, 78, 92];
  function windows(c, side, pts, col, hk, opt) {
    /* 面の上に窓を並べる（壁の S/N/E/W の面だけ） */
    if (side === 'T' || side === 'B') return;
    var a = pts[0], b = pts[1], d = pts[3];
    var cols = opt.cols, rows = opt.rows;
    var sky = S.zen, wcol = [GLASS[0] * 0.6 + sky[0] * 0.25, GLASS[1] * 0.6 + sky[1] * 0.25, GLASS[2] * 0.6 + sky[2] * 0.3];
    wcol = fogged(wcol, hk);
    var warm = U.sstep(0.95, 1.35, S.k);
    if (warm > 0) wcol = U.mix(wcol, [255, 200, 130], warm * 0.75);
    var gcs = css(wcol), fcs = css(U.mul(col, 0.52)), skip = opt.skipCols || [], du = 0.03 / cols * 4;
    for (var r = 0; r < rows.length; r++) {
      for (var q = 0; q < cols; q++) {
        if (r === 0 && skip.indexOf(q) >= 0) continue;
        var u0 = (q + 0.15) / cols, u1 = (q + 0.85) / cols, v0 = rows[r][0], v1 = rows[r][1];
        /* 窓わく（少し大きい暗い四角）→ ガラス（上ほど空が映って明るい） */
        quadUV(c, a, b, d, u0 - du * 0.5, v0 - 0.025, u1 + du * 0.5, v1 + 0.025, fcs);
        quadUV(c, a, b, d, u0, v0, u1, v1, gcs);
        quadUV(c, a, b, d, u0, v0 + (v1 - v0) * 0.62, u1, v1, css(U.mix(wcol, S.hor, 0.35)));
        quadUV(c, a, b, d, (u0 + u1) / 2 - du * 0.18, v0, (u0 + u1) / 2 + du * 0.18, v1, fcs);
      }
    }
  }
  function quadUV(c, a, b, d, u0, v0, u1, v1, col) {
    face(c, [lerp3(a, b, d, u0, v0), lerp3(a, b, d, u1, v0), lerp3(a, b, d, u1, v1), lerp3(a, b, d, u0, v1)], col);
  }
  /* 案内の板（文字なし）：青い板に白いゴンドラの絵。南（-z）向き */
  function signBoard(c, x, y, z, s) {
    var dist = Math.hypot(x - V.x, y - V.y, z - V.z);
    if (dist > 900) return;
    box(c, x - 0.12, x + 0.12, -1, y - s, z + 0.05, z + 0.29, [110, 114, 118], 1);
    box(c, x - s, x + s, y - s, y + s, z - 0.1, z + 0.05, [34, 92, 168], 1, { deco: function (cc, side, pts, col, hk2) {
      if (side !== 'S') return;
      var a = pts[0], b = pts[1], d = pts[3], wh = css(fogged(lit([240, 240, 236], 0, 0, -1, 1), hk2)), bl = css(col);
      quadUV(cc, a, b, d, 0.08, 0.08, 0.92, 0.92, css(U.mul(col, 1.12)));
      /* ロープ（ななめ） */
      face(cc, [lerp3(a, b, d, 0.1, 0.72), lerp3(a, b, d, 0.9, 0.86), lerp3(a, b, d, 0.9, 0.92), lerp3(a, b, d, 0.1, 0.78)], wh);
      /* つり金具 */
      quadUV(cc, a, b, d, 0.47, 0.5, 0.53, 0.81, wh);
      /* ゴンドラの箱と窓 */
      quadUV(cc, a, b, d, 0.24, 0.18, 0.76, 0.52, wh);
      quadUV(cc, a, b, d, 0.29, 0.34, 0.71, 0.46, bl);
      quadUV(cc, a, b, d, 0.49, 0.34, 0.51, 0.46, wh);
    } });
  }
  R.signBoard = signBoard;
  function lerp3(a, b, d, u, v) {
    return [a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v, a[2] + (b[2] - a[2]) * u + (d[2] - a[2]) * v];
  }
  /* ふもとの駅：西に本館、東にゴンドラの乗り場（屋根だけの吹きぬけ） */
  R.drawBaseBack = function (c) {
    var dist = Math.hypot(-10 - V.x, 10 - V.y, -V.z);
    if (dist > 6000) return;
    var hk = hazeK(dist, 10);
    /* 本館 */
    box(c, -38, -6, -1, 19, -17, 17, CONC, 1, { cols: { T: ROOF }, deco: function (cc, side, pts, col, hk2) {
      if (side === 'S') {
        windows(cc, side, pts, col, hk2, { cols: 8, rows: [[0.12, 0.38], [0.55, 0.85]], skipCols: [2, 3] });
        /* 入口：大きなガラス戸 */
        var a = pts[0], b = pts[1], d = pts[3];
        quadUV(cc, a, b, d, 0.25, 0.05, 0.5, 0.42, css(U.mul(col, 0.5)));
        quadUV(cc, a, b, d, 0.265, 0.05, 0.485, 0.4, css(fogged(U.mix(GLASS, S.hor, 0.25), hk2)));
        quadUV(cc, a, b, d, 0.372, 0.05, 0.378, 0.4, css(U.mul(col, 0.5)));
      }
      if (side === 'N') windows(cc, side, pts, col, hk2, { cols: 8, rows: [[0.12, 0.38], [0.55, 0.85]] });
      if (side === 'W') windows(cc, side, pts, col, hk2, { cols: 5, rows: [[0.55, 0.85]] });
      if (side === 'E') { /* ロープが入る穴 */
        cc.fillStyle = css(fogged([28, 28, 30], hk2));
        for (var s2 = -1; s2 <= 1; s2 += 2) face(cc, [[-6, 10.5, s2 * GA - 1.6], [-6, 10.5, s2 * GA + 1.6], [-6, 15, s2 * GA + 1.6], [-6, 15, s2 * GA - 1.6]], cc.fillStyle);
      }
    } });
    /* 屋根のふち */
    box(c, -38.4, -5.6, 19, 19.9, -17.4, 17.4, [150, 148, 142], 1, { cols: { T: ROOF } });
    /* 入口のひさし */
    box(c, -30.5, -21.5, 7.6, 8.2, -20.5, -17, [150, 150, 146], 1, { cols: { T: ROOF } });
    /* 屋上の機械室 */
    box(c, -30, -14, 19.9, 23, -9, 9, CONC2, 1, { cols: { T: ROOF } });
    /* 乗り場のホーム（2つの線の間） */
    box(c, -6, 12, -1, 4.4, -5.5, 5.5, CONC2, 1);
    /* 奥の柱 */
    box(c, 11.6, 12.6, -1, 17, 13.6, 14.6, CONC, 1);
    box(c, 1.6, 2.6, -1, 17, 13.6, 14.6, CONC, 1);
  };
  R.drawBaseFront = function (c) {
    /* 乗り場の屋根と手前の柱 */
    box(c, -6, 15, 17, 18.4, -16, 16, CONC, 1, { cols: { T: ROOF, B: [120, 118, 114] } });
    box(c, -6, 15.4, 18.4, 19.2, -16.4, 16.4, [150, 148, 142], 1, { cols: { T: ROOF } });
    /* 入口の前の案内板 */
    signBoard(c, -14, 6.2, -23, 1.5);
    box(c, 11.6, 12.6, -1, 17, -14.6, -13.6, CONC, 1);
    box(c, 1.6, 2.6, -1, 17, -14.6, -13.6, CONC, 1);
    /* ホームの手すり */
    var hk = hazeK(Math.hypot(4 - V.x, 5 - V.y, -V.z), 5);
    c.strokeStyle = css(fogged([210, 214, 216], hk)); c.lineWidth = Math.max(0.6, 0.05 * V.f / Math.max(5, Math.hypot(4 - V.x, -V.z)));
    for (var s2 = -1; s2 <= 1; s2 += 2) {
      if (V.proj(-6, 5.5, s2 * 5.4, o1) && V.proj(12, 5.5, s2 * 5.4, o2)) { c.beginPath(); c.moveTo(o1.x, o1.y); c.lineTo(o2.x, o2.y); c.stroke(); }
    }
  };
  /* 山頂駅：東に本館（屋上は展望台）、西に乗り場 */
  R.drawSummitBack = function (c) {
    var y0 = SM.y - 3, dist = Math.hypot(1500 - V.x, SM.y - V.y, -V.z);
    if (dist > 12000) return;
    box(c, 1494, 1530, y0, SM.y + 19, -17, 17, CONC, 1, { cols: { T: ROOF }, deco: function (cc, side, pts, col, hk2) {
      if (side === 'S' || side === 'N') windows(cc, side, pts, col, hk2, { cols: 9, rows: [[0.15, 0.4], [0.55, 0.85]] });
      if (side === 'E') windows(cc, side, pts, col, hk2, { cols: 5, rows: [[0.55, 0.85]] });
      if (side === 'W') {
        cc.fillStyle = css(fogged([28, 28, 30], hk2));
        for (var s2 = -1; s2 <= 1; s2 += 2) face(cc, [[1494, SM.y + 10.5, s2 * GA + 1.6], [1494, SM.y + 10.5, s2 * GA - 1.6], [1494, SM.y + 15, s2 * GA - 1.6], [1494, SM.y + 15, s2 * GA + 1.6]], cc.fillStyle);
      }
    } });
    box(c, 1474, 1494, y0, SM.y + 4.2, -5.5, 5.5, CONC2, 1);
    box(c, 1476.4, 1477.4, y0, SM.y + 17, 13.6, 14.6, CONC, 1);
    box(c, 1486.4, 1487.4, y0, SM.y + 17, 13.6, 14.6, CONC, 1);
  };
  R.drawSummitFront = function (c) {
    box(c, 1472, 1494, SM.y + 17, SM.y + 18.4, -16, 16, CONC, 1, { cols: { T: ROOF, B: [120, 118, 114] } });
    box(c, 1476.4, 1477.4, SM.y - 3, SM.y + 17, -14.6, -13.6, CONC, 1);
    box(c, 1486.4, 1487.4, SM.y - 3, SM.y + 17, -14.6, -13.6, CONC, 1);
    /* 展望台の手すり（本館の屋上） */
    var hk = hazeK(Math.hypot(1512 - V.x, SM.y + 20 - V.y, -V.z), SM.y + 20);
    c.strokeStyle = css(fogged([220, 224, 226], hk));
    c.lineWidth = Math.max(0.6, 0.06 * V.f / Math.max(5, Math.hypot(1512 - V.x, -V.z)));
    var yy = SM.y + 20.1;
    var ring = [[1494, -17], [1530, -17], [1530, 17], [1494, 17]];
    c.beginPath();
    var started = false;
    for (var i = 0; i <= 4; i++) {
      var p = ring[i % 4];
      if (V.proj(p[0], yy, p[1], o1)) { if (!started) { c.moveTo(o1.x, o1.y); started = true; } else c.lineTo(o1.x, o1.y); }
    }
    c.stroke();
  };

  /* ---------- ゴンドラ ---------- */
  /* 平面の形（角の丸い長方形）：半長 3.8、半幅 1.5、角の半径 0.6 */
  var OUT = [];
  (function () {
    var a = 4.6, b = 1.75, r = 0.7, n = 4;
    var cs = [[a - r, b - r, 0], [-(a - r), b - r, Math.PI / 2], [-(a - r), -(b - r), Math.PI], [a - r, -(b - r), Math.PI * 1.5]];
    for (var i = 0; i < 4; i++) for (var j = 0; j <= n; j++) {
      var an = cs[i][2] + (j / n) * Math.PI / 2;
      OUT.push([cs[i][0] + r * Math.cos(an), cs[i][1] + r * Math.sin(an)]);
    }
  })();
  var HANG = 4.8, BODY = 2.9;   /* つり下げ金具の長さ・箱の高さ */
  R.HANG = HANG; R.BODY = BODY;
  /* ゴンドラの位置：s（道のり）→ 車輪の台の中心 */
  R.pose = function (s) {
    var x = R.xAt(s);
    return { x: x, y: R.y(x) + 0.35, sl: R.dy(x) };
  };
  /* cab: { s, z, col, phi（前後のゆれ）, roll（左右）, people:[], wave } */
  R.drawCabin = function (c, cab) {
    var p = R.pose(cab.s), X = p.x, Y = p.y, Z = cab.z;
    var dist = Math.hypot(X - V.x, Y - 6 - V.y, Z - V.z);
    if (V.depth(X, Z) < 3) return;
    var hk = hazeK(dist, Y - 6);
    var k = V.f / dist;
    if (k * 8 < 0.6) return;
    var ph = cab.phi || 0, cphi = Math.cos(ph), sphi = Math.sin(ph);
    var rl = cab.roll || 0;
    var piv = [X, Y - 0.9, Z];
    /* ローカル（u 前、v 上（つり点が 0）、w 横） → 世界 */
    function L2W(u, v, w, o) {
      var x = u * cphi - v * sphi, y = u * sphi + v * cphi;
      var z = w + v * rl;
      o[0] = piv[0] + x; o[1] = piv[1] + y; o[2] = piv[2] + z;
      return o;
    }
    var vis = cab.vis === undefined ? 1 : cab.vis;
    var top = -HANG, bot = -HANG - BODY;
    var bands = [[bot, bot + 1.05, 'body'], [bot + 1.05, bot + 2.45, 'glass'], [bot + 2.45, top, 'cap']];
    var colB = cab.col, white = [236, 236, 232], dark = [40, 42, 46];
    var cam = [V.x, V.y, V.z];
    var tmp = [0, 0, 0], tmp2 = [0, 0, 0];
    /* 車輪の台と金具（ゴンドラより先に、奥にあるものから） */
    drawCarriage(c, X, Y, Z, p.sl, hk, k);
    drawHanger(c, L2W, hk, k);
    /* 見えている側面 */
    var n = OUT.length, visSeg = [];
    for (var i = 0; i < n; i++) {
      var A = OUT[i], Bq = OUT[(i + 1) % n];
      var mx = (A[0] + Bq[0]) / 2, mz = (A[1] + Bq[1]) / 2;
      var ex = Bq[0] - A[0], ez = Bq[1] - A[1], nl = Math.hypot(ex, ez);
      var nx = ez / nl, nz = -ex / nl;
      /* 法線（ゆれで少し回る） */
      var Nx = nx * cphi, Ny = nx * sphi, Nz = nz;
      L2W(mx, (bot + top) / 2, mz, tmp);
      if ((cam[0] - tmp[0]) * Nx + (cam[1] - tmp[1]) * Ny + (cam[2] - tmp[2]) * Nz > 0) visSeg.push([i, Nx, Ny, Nz]);
    }
    /* 床の裏（下から見たとき） */
    L2W(0, bot - 0.3, 0, tmp);
    if (V.y < tmp[1]) {
      c.beginPath();
      for (var fi = 0; fi < n; fi++) { L2W(OUT[fi][0] * 0.94, bot - 0.3, OUT[fi][1] * 0.94, tmp); V.proj(tmp[0], tmp[1], tmp[2], o1); if (fi === 0) c.moveTo(o1.x, o1.y); else c.lineTo(o1.x, o1.y); }
      c.closePath(); c.fillStyle = css(fogged(lit(dark, 0, -1, 0, 0, 0.6), hk)); c.fill();
    }
    /* 側面を帯ごとに */
    var glassPolys = [];
    for (var si = 0; si < visSeg.length; si++) {
      var sg = visSeg[si], A2 = OUT[sg[0]], B2 = OUT[(sg[0] + 1) % n];
      for (var bi = 0; bi < bands.length; bi++) {
        var bd = bands[bi], v0 = bd[0], v1 = bd[1];
        var q = [];
        L2W(A2[0], v0, A2[1], tmp); V.proj(tmp[0], tmp[1], tmp[2], o1); q.push(o1.x, o1.y);
        L2W(B2[0], v0, B2[1], tmp); V.proj(tmp[0], tmp[1], tmp[2], o1); q.push(o1.x, o1.y);
        L2W(B2[0], v1, B2[1], tmp); V.proj(tmp[0], tmp[1], tmp[2], o1); q.push(o1.x, o1.y);
        L2W(A2[0], v1, A2[1], tmp); V.proj(tmp[0], tmp[1], tmp[2], o1); q.push(o1.x, o1.y);
        if (bd[2] === 'glass') { glassPolys.push([q, sg]); continue; }
        /* 下の帯は少し内側にすぼまる（ふくらんだ形） */
        var base = bd[2] === 'body' ? colB : colB;
        var col = fogged(lit(base, sg[1], sg[2] + (bd[2] === 'body' ? -0.25 : 0.15), sg[3], vis), hk);
        c.fillStyle = css(col);
        c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[2], q[3]); c.lineTo(q[4], q[5]); c.lineTo(q[6], q[7]); c.closePath(); c.fill();
        c.strokeStyle = c.fillStyle; c.lineWidth = 0.7; c.stroke();
        /* 白い帯（下の帯の中ほど） */
        if (bd[2] === 'body') {
          var wq = [];
          var va = v0 + 0.42, vb = v0 + 0.58;
          L2W(A2[0], va, A2[1], tmp); V.proj(tmp[0], tmp[1], tmp[2], o1); wq.push(o1.x, o1.y);
          L2W(B2[0], va, B2[1], tmp); V.proj(tmp[0], tmp[1], tmp[2], o1); wq.push(o1.x, o1.y);
          L2W(B2[0], vb, B2[1], tmp); V.proj(tmp[0], tmp[1], tmp[2], o1); wq.push(o1.x, o1.y);
          L2W(A2[0], vb, A2[1], tmp); V.proj(tmp[0], tmp[1], tmp[2], o1); wq.push(o1.x, o1.y);
          c.fillStyle = css(fogged(lit(white, sg[1], sg[2], sg[3], vis), hk));
          c.beginPath(); c.moveTo(wq[0], wq[1]); c.lineTo(wq[2], wq[3]); c.lineTo(wq[4], wq[5]); c.lineTo(wq[6], wq[7]); c.closePath(); c.fill();
        }
      }
    }
    /* 窓：中（暗い）→ 人 → 映りこみ → 窓わく */
    if (glassPolys.length) {
      c.save();
      c.beginPath();
      for (var gi = 0; gi < glassPolys.length; gi++) { var gq = glassPolys[gi][0]; c.moveTo(gq[0], gq[1]); c.lineTo(gq[2], gq[3]); c.lineTo(gq[4], gq[5]); c.lineTo(gq[6], gq[7]); c.closePath(); }
      c.clip();
      var warm = U.sstep(0.95, 1.3, S.k);
      var inner = fogged(U.mix([34, 40, 46], [255, 214, 150], warm * 0.85), hk);
      c.fillStyle = css(inner);
      L2W(0, (bot + top) / 2, 0, tmp); V.proj(tmp[0], tmp[1], tmp[2], o3);
      var big = k * 12;
      c.fillRect(o3.x - big, o3.y - big, big * 2, big * 2);
      /* 向こう側の窓から空が見える（ぬけ感） */
      var far2 = fogged(U.mix(S.hor, inner, 0.45), hk);
      c.fillStyle = css(far2, 0.7);
      L2W(0, bot + 1.1, 0, tmp); V.proj(tmp[0], tmp[1], tmp[2], o1);
      L2W(0, bot + 2.4, 0, tmp); V.proj(tmp[0], tmp[1], tmp[2], o2);
      c.fillRect(o3.x - big, o2.y, big * 2, (o1.y - o2.y) * 0.62);
      /* 乗っている人（頭と肩のかげ） */
      if (cab.people) {
        var pcol = css(fogged(U.mix([22, 22, 26], [120, 80, 50], warm * 0.6), hk));
        c.fillStyle = pcol;
        for (var pi = 0; pi < cab.people.length; pi++) {
          var pp = cab.people[pi];
          var hy = bot + pp.h + (pp.jump || 0);
          L2W(pp.u, hy, pp.w, tmp); if (!V.proj(tmp[0], tmp[1], tmp[2], o1)) continue;
          var hr = 0.12 * o1.k * pp.s;
          c.beginPath(); c.arc(o1.x, o1.y, hr, 0, Math.PI * 2); c.fill();
          /* 肩 */
          c.beginPath(); c.ellipse(o1.x, o1.y + hr * 2.6, hr * 2.0, hr * 1.5, 0, Math.PI, 0); c.fill();
          c.fillRect(o1.x - hr * 2.0, o1.y + hr * 2.6, hr * 4.0, hr * 3);
          /* 手をふる */
          if (pp.wave > 0.01) {
            var ang = Math.sin(pp.wt * 9) * 0.5 * pp.wave;
            c.save(); c.translate(o1.x + hr * 1.6, o1.y + hr * 2.2); c.rotate(-0.4 + ang);
            c.fillRect(-hr * 0.35, -hr * 3.4 * pp.wave, hr * 0.7, hr * 3.4 * pp.wave);
            c.beginPath(); c.arc(0, -hr * 3.4 * pp.wave, hr * 0.55, 0, Math.PI * 2); c.fill();
            c.restore();
          }
        }
      }
      /* 映りこみ（空の色が上に、下は暗く） */
      L2W(0, bot + 2.45, 0, tmp); V.proj(tmp[0], tmp[1], tmp[2], o1);
      L2W(0, bot + 1.05, 0, tmp); V.proj(tmp[0], tmp[1], tmp[2], o2);
      var rg = c.createLinearGradient(0, o1.y, 0, o2.y);
      var refl = fogged(U.mix(S.zen, S.hor, 0.4), hk);
      rg.addColorStop(0, css(refl, 0.55)); rg.addColorStop(0.45, css(refl, 0.18)); rg.addColorStop(1, css(refl, 0.05));
      c.fillStyle = rg;
      c.fillRect(o3.x - big, o1.y - 2, big * 2, o2.y - o1.y + 4);
      c.restore();
      /* 窓わく（たての柱） */
      c.strokeStyle = css(fogged(lit([200, 204, 208], 0, 0.3, -1, vis), hk));
      for (var gj = 0; gj < glassPolys.length; gj++) {
        var sg2 = glassPolys[gj][1], i0 = sg2[0];
        /* 角の丸い所は柱を立てない。まっすぐな側面には 4 本 */
        var A3 = OUT[i0], B3 = OUT[(i0 + 1) % n];
        var len = Math.hypot(B3[0] - A3[0], B3[1] - A3[1]);
        var nm = len > 2 ? (len > 4 ? 4 : 1) : 0;
        c.lineWidth = Math.max(0.6, 0.09 * k);
        for (var m = 1; m <= nm; m++) {
          var tt = m / (nm + 1), ux = A3[0] + (B3[0] - A3[0]) * tt, wz = A3[1] + (B3[1] - A3[1]) * tt;
          L2W(ux, bot + 1.05, wz, tmp); L2W(ux, bot + 2.45, wz, tmp2);
          if (V.proj(tmp[0], tmp[1], tmp[2], o1) && V.proj(tmp2[0], tmp2[1], tmp2[2], o2)) { c.beginPath(); c.moveTo(o1.x, o1.y); c.lineTo(o2.x, o2.y); c.stroke(); }
        }
        /* 窓の上下のふち */
        var gq2 = glassPolys[gj][0];
        c.lineWidth = Math.max(0.5, 0.05 * k);
        c.beginPath(); c.moveTo(gq2[0], gq2[1]); c.lineTo(gq2[2], gq2[3]); c.moveTo(gq2[4], gq2[5]); c.lineTo(gq2[6], gq2[7]); c.stroke();
      }
    }
    /* 屋根（上から見たとき） */
    L2W(0, top, 0, tmp);
    if (V.y > tmp[1] - 0.5) {
      c.beginPath();
      for (var ri = 0; ri < n; ri++) { L2W(OUT[ri][0] * 0.97, top + 0.12, OUT[ri][1] * 0.97, tmp); V.proj(tmp[0], tmp[1], tmp[2], o1); if (ri === 0) c.moveTo(o1.x, o1.y); else c.lineTo(o1.x, o1.y); }
      c.closePath();
      c.fillStyle = css(fogged(lit([206, 206, 204], -sphi, cphi, 0, vis), hk)); c.fill();
      /* 屋根の上の点検台（手すり） */
      c.strokeStyle = css(fogged(lit([90, 92, 96], 0, 1, 0, vis), hk)); c.lineWidth = Math.max(0.5, 0.05 * k);
      c.beginPath();
      for (var hi = 0; hi <= 4; hi++) {
        var cu = [[-3.2, -1.2], [3.2, -1.2], [3.2, 1.2], [-3.2, 1.2], [-3.2, -1.2]][hi];
        L2W(cu[0], top + 0.9, cu[1], tmp); V.proj(tmp[0], tmp[1], tmp[2], o1);
        if (hi === 0) c.moveTo(o1.x, o1.y); else c.lineTo(o1.x, o1.y);
      }
      c.stroke();
    }
    /* 夜のランプ（屋根の赤） */
    var lampA = U.sstep(1.0, 1.35, S.k);
    if (lampA > 0.01) {
      L2W(0, top + 0.5, -1.2, tmp); V.proj(tmp[0], tmp[1], tmp[2], o1);
      c.save(); c.globalCompositeOperation = 'lighter';
      var lr = Math.max(2, 0.6 * k);
      var lg = c.createRadialGradient(o1.x, o1.y, 0, o1.x, o1.y, lr * 3);
      lg.addColorStop(0, 'rgba(255,90,60,' + (0.8 * lampA).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,60,40,0)');
      c.fillStyle = lg; c.fillRect(o1.x - lr * 3, o1.y - lr * 3, lr * 6, lr * 6);
      c.restore();
    }
  };
  function drawHanger(c, L2W, hk, k) {
    var a = [0, 0, 0], b = [0, 0, 0];
    var col = css(fogged(lit([120, 124, 128], -0.5, 0.2, -0.8, 1), hk));
    c.strokeStyle = col; c.lineCap = 'round';
    /* 2本の腕（前後）が屋根から上で1本になる */
    c.lineWidth = Math.max(0.8, 0.26 * k);
    L2W(0, -0.3, 0, a); L2W(0, -HANG * 0.45, 0, b);
    if (V.proj(a[0], a[1], a[2], o1) && V.proj(b[0], b[1], b[2], o2)) { c.beginPath(); c.moveTo(o1.x, o1.y); c.lineTo(o2.x, o2.y); c.stroke(); }
    c.lineWidth = Math.max(0.7, 0.18 * k);
    for (var s = -1; s <= 1; s += 2) {
      L2W(s * 2.3, -HANG + 0.05, 0, a);
      if (V.proj(a[0], a[1], a[2], o3)) { c.beginPath(); c.moveTo(o2.x, o2.y); c.quadraticCurveTo(o2.x + (o3.x - o2.x) * 0.15, o3.y - (o3.y - o2.y) * 0.2, o3.x, o3.y); c.stroke(); }
    }
  }
  function drawCarriage(c, X, Y, Z, sl, hk, k) {
    var ca = Math.cos(Math.atan(sl)), sa = Math.sin(Math.atan(sl));
    var col = css(fogged(lit([70, 72, 76], 0, 0.5, -0.8, 1), hk)), wcol = css(fogged([30, 30, 32], hk));
    var a = [0, 0, 0];
    function P(u, v, w) { a[0] = X + u * ca - v * sa; a[1] = Y + u * sa + v * ca; a[2] = Z + w; return a; }
    c.fillStyle = col;
    /* 台の箱 */
    c.beginPath();
    var q = [[-2.9, -0.15], [2.9, -0.15], [2.6, -0.95], [-2.6, -0.95]];
    for (var i = 0; i < 4; i++) { P(q[i][0], q[i][1], -0.5); V.proj(a[0], a[1], a[2], o1); if (i === 0) c.moveTo(o1.x, o1.y); else c.lineTo(o1.x, o1.y); }
    c.closePath(); c.fill();
    /* 車輪（片側 4 つ、2 本のロープに） */
    c.fillStyle = wcol;
    for (var wi = 0; wi < 4; wi++) {
      var u = -2.3 + wi * 1.53;
      P(u, 0.05, -0.55); if (!V.proj(a[0], a[1], a[2], o1)) continue;
      c.beginPath(); c.arc(o1.x, o1.y, Math.max(0.7, 0.28 * k), 0, Math.PI * 2); c.fill();
    }
  }
  /* ---------- ふもとの町の灯り（たそがれ） ---------- */
  var LIGHTS = null;
  function makeLights() {
    LIGHTS = [];
    for (var cz = -40; cz < 40; cz++) for (var cx = 0; cx < 80; cx++) {
      var x = (cx + 0.5) * 15 - 1000, z = (cz + 0.5) * 13 - 1000;
      var tx = (x + 280) / 250, tz = (z + 60) / 270;
      if (tx * tx + tz * tz >= 0.95) continue;
      var cellx = Math.floor((x + 1000) / 15), cellz = Math.floor((z + 1000) / 13), hv = U.hash2(cellx * 3 + 1, cellz * 5 + 2);
      if (hv >= 0.5) continue;
      var y = W.near.inside(x, z) ? W.near.gAt(x, z) : W.mid.h(x, z);
      if (y > 30) continue;
      LIGHTS.push(x + 2 * (hv - 0.25), y + 2.5, z, 0.6 + 0.8 * U.hash2(cellx + 9, cellz + 4));
    }
  }
  R.drawTownLights = function (c) {
    var a = U.sstep(1.02, 1.35, S.k);
    if (a < 0.02 || V.y > W.CLOUD_BASE || !W.ready()) return;
    if (!LIGHTS) makeLights();
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < LIGHTS.length; i += 4) {
      if (!V.proj(LIGHTS[i], LIGHTS[i + 1], LIGHTS[i + 2], o1)) continue;
      if (o1.x < -4 || o1.x > V.W + 4 || o1.y < -4 || o1.y > V.H + 4) continue;
      var hk = hazeK(o1.d, LIGHTS[i + 1]), r = U.clamp(0.9 * o1.k, 0.7, 3) * LIGHTS[i + 3];
      c.fillStyle = 'rgba(255,196,120,' + (a * 0.9 * (1 - hk * 0.8)).toFixed(3) + ')';
      c.fillRect(o1.x - r, o1.y - r, r * 2, r * 2);
    }
    c.restore();
  };

  /* 雲にかくれる物はうすく（または描かない） */
  R.drawTower = withVis(R.drawTower, function () { return [TW.x, TW.top + 4, 0]; });
  R.drawBaseBack = withVis(R.drawBaseBack, function () { return [0, 12, 0]; });
  R.drawBaseFront = withVis(R.drawBaseFront, function () { return [0, 12, 0]; });
  R.drawSummitBack = withVis(R.drawSummitBack, function () { return [1505, SM.y + 10, 0]; });
  R.drawSummitFront = withVis(R.drawSummitFront, function () { return [1505, SM.y + 10, 0]; });
  R.drawCabin = withVis(R.drawCabin, function (cab) { var p = R.pose(cab.s); return [p.x, p.y - 6, cab.z]; });
})(window);
