/* 製氷 — 窓からの日の光（床の日だまり・影・氷を通った光の模様・光の柱・ダイヤモンドダスト・きらめき） */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U, V = SEI.view, cam = SEI.cam, Wd = SEI.world;
  var L = SEI.light = {};
  var SH = Wd.shell, B = Wd.block, WN = Wd.win, SUN = Wd.sun;
  var rnd = U.rng(77);
  var q = [0, 0, 0];

  /* 窓の4枚のガラス（窓わくで区切る） */
  var panes = [];
  (function () {
    panes.push([[Wd.XR, WN.y0, WN.z0], [Wd.XR, WN.y0, WN.z1], [Wd.XR, WN.y1, WN.z1], [Wd.XR, WN.y1, WN.z0]]);
  })();
  function toFloor(p) { return Wd.alongSun(p, 0); }

  /* 凸包（xz） */
  function hull(pts) {
    pts = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[2] - b[2]; });
    function cross(o, a, b) { return (a[0] - o[0]) * (b[2] - o[2]) - (a[2] - o[2]) * (b[0] - o[0]); }
    var lo = [], up = [], i;
    for (i = 0; i < pts.length; i++) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], pts[i]) <= 0) lo.pop(); lo.push(pts[i]); }
    for (i = pts.length - 1; i >= 0; i--) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], pts[i]) <= 0) up.pop(); up.push(pts[i]); }
    lo.pop(); up.pop();
    return lo.concat(up);
  }
  function boxShadow(x0, y0, z0, x1, y1, z1) {
    var pts = [];
    for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) for (var c = 0; c < 2; c++) {
      pts.push(toFloor([a ? x1 : x0, b ? y1 : y0, c ? z1 : z0]));
    }
    return hull(pts);
  }

  /* 光の模様（コースティクス）のタイル：明るい網目 */
  var caustic = null, star = null, dot = null;
  function makeCaustic() {
    var n = 256, cv = U.canvas(n, n), c = cv.getContext('2d'), id = c.createImageData(n, n), d = id.data;
    var r = U.rng(4), GN = 6, seeds = [], wn = U.makeNoise(8);
    for (var j = 0; j < GN; j++) for (var i = 0; i < GN; i++) seeds.push([(i + r()) / GN, (j + r()) / GN]);
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var a0 = x / n * U.TAU, b0 = y / n * U.TAU;
      /* 座標をゆがめて、線をくねらせる（くりかえしを保つ） */
      var u = x / n + 0.045 * wn(Math.cos(a0) * 2 + 3, Math.sin(b0) * 2), v = y / n + 0.045 * wn(Math.sin(a0) * 2, Math.cos(b0) * 2 + 7);
      var d1 = 9, d2 = 9;
      for (var k = 0; k < seeds.length; k++) {
        for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
          var dx = seeds[k][0] + ox - u, dy = seeds[k][1] + oy - v, dd = Math.sqrt(dx * dx + dy * dy);
          if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
        }
      }
      var e = d2 - d1, br = 0.45 + 0.55 * (0.5 + 0.5 * wn(Math.cos(a0) * 1.3 + 11, Math.sin(b0) * 1.3 + 5));
      var a = (Math.exp(-e * 45) * 0.85 + Math.exp(-e * 14) * 0.22) * br;
      var o = (y * n + x) * 4;
      d[o] = 255; d[o + 1] = 250; d[o + 2] = 236; d[o + 3] = U.sat(a) * 255;
    }
    c.putImageData(id, 0, 0);
    caustic = cv; L.causData = id;
  }
  function makeStar() {
    var n = 64; star = U.canvas(n, n);
    var c = star.getContext('2d'), h = n / 2;
    var gr = c.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,252,240,0.7)'); gr.addColorStop(0.4, 'rgba(220,240,255,0.12)'); gr.addColorStop(1, 'rgba(220,240,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, n, n);
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath(); c.moveTo(0, h); c.lineTo(h, h - 1.6); c.lineTo(n, h); c.lineTo(h, h + 1.6); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(h, 0); c.lineTo(h - 1.6, h); c.lineTo(h, n); c.lineTo(h + 1.6, h); c.closePath(); c.fill();
    dot = U.canvas(16, 16);
    c = dot.getContext('2d');
    gr = c.createRadialGradient(8, 8, 0, 8, 8, 8);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,250,235,0.6)'); gr.addColorStop(1, 'rgba(255,250,235,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 16, 16);
  }

  /* ダイヤモンドダスト（光の中で光る小さな氷の粒） */
  var dust = [];
  function newDust(p) {
    for (var tries = 0; tries < 12; tries++) {
      var wy = WN.y0 + rnd() * (WN.y1 - WN.y0), wz = WN.z0 + rnd() * (WN.z1 - WN.z0);
      var tt = 0.25 + rnd() * 0.73;
      /* 窓から床までの間 */
      var tF = (0 - wy) / SUN[1];
      var x = Wd.XR + SUN[0] * tF * tt, y = wy + SUN[1] * tF * tt, z = wz + SUN[2] * tF * tt;
      if (y < 0.1 || y > 2.6) continue;
      p.x = x; p.y = y; p.z = z; p.ph = rnd() * U.TAU; p.fr = 1.5 + rnd() * 3; p.sz = 0.6 + rnd() * 1.1;
      p.vx = (rnd() - 0.5) * 0.04; p.vy = -0.015 - rnd() * 0.03; p.vz = (rnd() - 0.5) * 0.04;
      return p;
    }
    p.y = -1;
    return p;
  }
  L.init = function () {
    makeCaustic(); makeStar();
    for (var i = 0; i < 110; i++) dust.push(newDust({}));
  };
  /* 光の柱と日だまりは形が動かないので、絵にしておく（毎フレームは濃さだけ変える） */
  var BS = 2;
  L.resize = function () {
    L.causPat = null;
    /* 光の柱（低い解像度） */
    var w = Math.ceil(V.W / BS), h = Math.ceil(V.H / BS);
    L.beamCv = U.canvas(w, h);
    var c = L.beamCv.getContext('2d');
    c.setTransform(1 / BS, 0, 0, 1 / BS, 0, 0);
    drawBeam(c);
    /* 日だまり（床）：画面の解像度で、はみ出さない範囲だけ */
    var f = [], cx = 0, cz = 0, j, mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9;
    for (j = 0; j < 4; j++) { f.push(toFloor(panes[0][j])); cx += f[j][0] / 4; cz += f[j][2] / 4; }
    L.patchFloor = f;
    for (j = 0; j < 4; j++) {
      var e = [cx + (f[j][0] - cx) * 1.06, 0, cz + (f[j][2] - cz) * 1.06], pp = cam.p(e[0], 0, e[2], [0, 0, 0]);
      mnx = Math.min(mnx, pp[0]); mxx = Math.max(mxx, pp[0]); mny = Math.min(mny, pp[1]); mxy = Math.max(mxy, pp[1]);
    }
    var d = V.dpr;
    mnx = Math.max(0, mnx); mny = Math.max(0, mny); mxx = Math.min(V.W, mxx); mxy = Math.min(V.H, mxy);
    var x0 = Math.floor(mnx * d), y0 = Math.floor(mny * d), pw = Math.max(1, Math.ceil(mxx * d) - x0), ph = Math.max(1, Math.ceil(mxy * d) - y0);
    L.patchCv = U.canvas(pw, ph); L.patchAt = [x0, y0];
    c = L.patchCv.getContext('2d');
    c.setTransform(d, 0, 0, d, -x0, -y0);
    c.globalCompositeOperation = 'lighter';
    var sizes = [1.05, 1.025, 1.0, 0.975, 0.95];
    for (var k = 0; k < sizes.length; k++) {
      c.fillStyle = 'rgba(255,236,200,0.036)';
      c.beginPath();
      var ff = [];
      for (j = 0; j < 4; j++) ff.push([cx + (f[j][0] - cx) * sizes[k], 0, cz + (f[j][2] - cz) * sizes[k]]);
      pathPoly(c, ff);
      c.fill();
    }
  };
  function drawBeam(c) {
    var a0 = cam.p(Wd.winC[0], Wd.winC[1], Wd.winC[2], [0, 0, 0]);
    var fc = toFloor(Wd.winC), a1 = cam.p(fc[0], 0.0, fc[2], [0, 0, 0]);
    var gr = c.createLinearGradient(a0[0], a0[1], a1[0], a1[1]);
    gr.addColorStop(0, 'rgba(255,244,220,0)');
    gr.addColorStop(0.45, 'rgba(255,244,220,0.04)');
    gr.addColorStop(0.8, 'rgba(255,244,220,0.1)');
    gr.addColorStop(1, 'rgba(255,244,220,0.066)');
    c.fillStyle = gr;
    c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < panes.length; i++) {
      var pn = panes[i], pts = [], j;
      for (j = 0; j < 4; j++) { pts.push(pn[j]); pts.push(toFloor(pn[j])); }
      var sp = [];
      for (j = 0; j < pts.length; j++) { var pp = cam.p(pts[j][0], pts[j][1], pts[j][2], [0, 0, 0]); sp.push([pp[0], 0, pp[1]]); }
      var h = hull(sp), cx = 0, cy = 0;
      for (j = 0; j < h.length; j++) { cx += h[j][0] / h.length; cy += h[j][2] / h.length; }
      for (var e = 0; e < 3; e++) {
        var sc = 1.03 - e * 0.05;
        c.beginPath();
        for (j = 0; j < h.length; j++) {
          var X = cx + (h[j][0] - cx) * sc, Y = cy + (h[j][2] - cy) * sc;
          if (j === 0) c.moveTo(X, Y); else c.lineTo(X, Y);
        }
        c.closePath(); c.fill();
      }
    }
  }
  L.causticTile = function () { return caustic; };

  /* きらめき（氷の表面） */
  var glints = [];
  function blockPoint(sx, sy) {
    /* 画面の点に近い、氷の見える面の上の点 */
    if (sx !== undefined) {
      var pt = cam.onPlaneY(sx, sy, B.y1);
      if (pt && pt[0] > B.x0 && pt[0] < B.x1 && pt[2] > B.z0 && pt[2] < B.z1) return pt;
      pt = cam.onPlaneZ(sx, sy, B.z0);
      if (pt && pt[0] > B.x0 && pt[0] < B.x1 && pt[1] > B.y0 && pt[1] < B.y1) return pt;
    }
    /* 見つからなければ、ふちのどこか */
    var k = rnd();
    if (k < 0.4) return [B.x0 + rnd() * (B.x1 - B.x0), B.y1, B.z0];
    if (k < 0.6) return [B.x0, B.y0 + rnd() * (B.y1 - B.y0), B.z0];
    if (k < 0.8) return [B.x0, B.y1, B.z0 + rnd() * (B.z1 - B.z0)];
    return [B.x0 + rnd() * (B.x1 - B.x0), B.y1, B.z0 + rnd() * (B.z1 - B.z0)];
  }
  function addGlint(p, big) {
    glints.push({ x: p[0], y: p[1], z: p[2], t: 0, life: 0.9 + rnd() * 0.9, s: (big ? 1.4 : 0.8) * (0.7 + rnd() * 0.6), rot: rnd() * 0.6 - 0.3 });
    if (glints.length > 60) glints.shift();
  }
  L.glints = glints;

  var nextGlint = 0;
  L.update = function (dt, G) {
    var i;
    for (i = 0; i < dust.length; i++) {
      var p = dust[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.05 || Wd.sunAt(p.x, p.y, p.z) <= 0.01) newDust(p);
    }
    for (i = glints.length - 1; i >= 0; i--) { glints[i].t += dt; if (glints[i].t > glints[i].life) glints.splice(i, 1); }
    for (i = 0; i < G.ev.length; i++) {
      var ev = G.ev[i];
      if (ev.type === 'sparkle' && G.blockShown()) { for (var k = 0; k < 7; k++) { var bp = blockPoint(ev.x + (rnd() - 0.5) * 120, ev.y + (rnd() - 0.5) * 90); addGlint(bp, k < 2); } }
      if (ev.type === 'reveal' && G.blockShown()) { for (k = 0; k < 5; k++) addGlint(blockPoint(), k < 2); }
      if (ev.type === 'frozen') { for (k = 0; k < 6; k++) addGlint([B.x0 + rnd() * (B.x1 - B.x0), B.y1, (rnd() - 0.5) * 0.1], false); }
    }
    /* 余韻：ときどき光の当たるふちがきらっと光る */
    if (G.reveal > 0.3 && G.blockShown() && G.phase !== 'away') {
      nextGlint -= dt;
      if (nextGlint <= 0) { nextGlint = 0.35 + rnd() * 0.9; addGlint(blockPoint(), false); }
    }
  };

  function pathPoly(c, pts) {
    for (var i = 0; i < pts.length; i++) {
      cam.p(pts[i][0], pts[i][1], pts[i][2], q);
      if (i === 0) c.moveTo(q[0], q[1]); else c.lineTo(q[0], q[1]);
    }
    c.closePath();
  }

  /* ---------- 床：日だまり・影・光の模様 ---------- */
  L.drawFloor = function (c, G, t) {
    var sun = G.sun, d = V.dpr;
    if (sun < 0.01) return;
    var L0 = G.liftY;
    var showShell = SH.y0 + L0 < 3.2;
    var blockOn = G.blockShown() && G.phase !== 'away';
    var shellSh = showShell ? boxShadow(SH.x0, SH.y0 + L0, SH.z0, SH.x1, SH.y1 + L0, SH.z1) : null;
    var blockSh = blockOn ? boxShadow(B.x0, B.y0, B.z0, B.x1, B.y1, B.z1) : null;
    /* 背が低い板の影は日だまりから外す */
    c.save();
    if (shellSh) { c.beginPath(); c.rect(-10, -10, V.W + 20, V.H + 20); pathPoly(c, shellSh); c.clip('evenodd'); }
    if (blockSh) { c.beginPath(); c.rect(-10, -10, V.W + 20, V.H + 20); pathPoly(c, blockSh); c.clip('evenodd'); }
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, sun);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(L.patchCv, L.patchAt[0], L.patchAt[1]);
    var f = L.patchFloor, i, j;
    c.restore();
    /* 透明な氷の影：少し暗いが、光が集まった明るい網目がゆれる */
    if (blockSh && G.liftY > 0.05) {
      var rv = U.smooth(G.reveal);
      c.save();
      c.beginPath(); pathPoly(c, blockSh); c.clip();
      /* 日だまりの中だけ */
      c.beginPath(); pathPoly(c, f); c.clip();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = U.rgba(220, 238, 250, 0.11 * sun * rv); c.fillRect(0, 0, V.W, V.H);
      if (!L.causPat) L.causPat = c.createPattern(caustic, 'repeat');
      var A = V.localAffine([-0.6, 0, -0.4], [1, 0, 0], [0, 0, 1]), sc = 0.26 / 256;
      for (var ly = 0; ly < 2; ly++) {
        c.setTransform(d * A[0] * sc, d * A[1] * sc, d * A[2] * sc, d * A[3] * sc, d * A[4], d * A[5]);
        var ox = Math.sin(t * 0.21 + ly * 2) * 40 + t * (ly ? 3 : -2), oz = Math.cos(t * 0.17 + ly) * 40 + t * 1.5;
        c.translate(ox, oz);
        if (ly) c.scale(1.37, 1.21);
        c.globalAlpha = (ly ? 0.11 : 0.16) * sun * rv;
        c.fillStyle = L.causPat; c.fillRect(-ox - 1200, -oz - 1200, 2400, 2400);
        c.setTransform(d, 0, 0, d, 0, 0);
      }
      c.restore();
      /* 影のふちに光が集まる */
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = U.rgba(255, 246, 225, 0.14 * sun * rv); c.lineWidth = 2.5;
      c.beginPath(); pathPoly(c, blockSh); c.stroke();
      c.restore();
    }
  };

  /* ---------- 光の柱（もやに当たって見える光） ---------- */
  L.drawAir = function (c, G, t) {
    var sun = G.sun, fogK = 0.45 + 0.55 * U.sat(G.cold);
    if (sun < 0.02 || !L.beamCv) return;
    c.save();
    c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, sun * fogK * 0.42);
    c.drawImage(L.beamCv, 0, 0, L.beamCv.width * BS, L.beamCv.height * BS);
    c.restore();
  };

  /* ---------- ダイヤモンドダストと、氷のきらめき ---------- */
  var halo = null;
  function makeHalo() {
    var n = 128; halo = U.canvas(n, n);
    var c = halo.getContext('2d'), gr = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(235,248,255,0.55)'); gr.addColorStop(0.35, 'rgba(220,240,255,0.2)'); gr.addColorStop(1, 'rgba(220,240,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, n, n);
  }
  L.drawSparks = function (c, G, t) {
    var sun = G.sun, i;
    c.save();
    c.globalCompositeOperation = 'lighter';
    /* 透明な氷ができた瞬間、ふわっと光る */
    if (G.turnAt > 0 && G.blockShown() && G.phase !== 'away') {
      if (!halo) makeHalo();
      var since = G.t - G.turnAt, pulse = U.sstep(0, 1.2, since) * (0.35 + 0.65 * Math.exp(-Math.max(0, since - 1.2) / 2.5));
      var hc = cam.p(0, (B.y0 + B.y1) * 0.5, 0, [0, 0, 0]), he = cam.p(B.x1, B.y1, 0, [0, 0, 0]);
      var hr = Math.abs(he[0] - hc[0]) * 2.1;
      c.globalAlpha = Math.min(1, 0.5 * pulse * sun);
      c.drawImage(halo, hc[0] - hr, hc[1] - hr * 0.75, hr * 2, hr * 1.5);
    }
    var vis = U.sat((sun - 0.4) / 0.5);
    if (vis > 0.01) {
      for (i = 0; i < dust.length; i++) {
        var p = dust[i];
        if (p.y < 0) continue;
        var tw = Math.sin(p.ph + t * p.fr); tw = tw > 0 ? Math.pow(tw, 10) : 0;
        var a = (0.12 + tw * 0.9) * vis * Wd.sunAt(p.x, p.y, p.z);
        if (a < 0.02) continue;
        cam.p(p.x, p.y, p.z, q);
        var s = p.sz * (1 + tw * 2.2) * 2.2;
        c.globalAlpha = Math.min(1, a);
        c.drawImage(tw > 0.4 ? star : dot, q[0] - s, q[1] - s, s * 2, s * 2);
      }
    }
    for (i = 0; i < glints.length; i++) {
      var gl = glints[i], u = gl.t / gl.life;
      var e = Math.sin(u * Math.PI);
      cam.p(gl.x, gl.y, gl.z, q);
      var sz = gl.s * 15 * (0.5 + e) * Math.min(1.25, cam.f / 750);
      c.globalAlpha = Math.min(1, e * 0.95);
      c.save(); c.translate(q[0], q[1]); c.rotate(gl.rot + u * 0.4);
      c.drawImage(star, -sz, -sz, sz * 2, sz * 2);
      c.restore();
    }
    c.restore();
  };
})(window);
