/* 風車 — 丘の重なり（奥の山 → 尾根 → 尾根 → 丘 → 手前の丘 → 足もとの草原）
   それぞれの層は「尾根の線（奥行き z）から手前へ下る斜面」。起動時と画面サイズが変わったときに
   地面の模様を画素ごとに作っておき、毎フレームは切りぬいて貼るだけ（夕方の色は multiply でかける）。 */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, cam = WF.cam, V = WF.view;
  var LD = WF.land = { layers: [], lights: [] };
  var N = null, N2 = null;

  /* 層の定義：z 尾根の奥行き、zN 斜面のふもとの奥行き、hv ふもとの高さ(m)、haze かすみ、tx 風車の位置(世界の x, m) */
  var DEFS = [
    { name: 'mtn', z: 14000, zN: 6000, hv: 420, haze: 0.5, tx: [] },
    { name: 'ridgeA', z: 5200, zN: 2600, hv: 110, haze: 0.36, tx: [-2050, -1420, -790, -160, 470, 1100, 1730, 2330] },
    { name: 'ridgeB', z: 2500, zN: 1200, hv: 50, haze: 0.22, tx: [-800, -250, 330, 880] },
    { name: 'hill', z: 1150, zN: 520, hv: 22, haze: 0.11, tx: [-470, 40, 500] },
    { name: 'near', z: 460, zN: 170, hv: 14, haze: 0.04, tx: [-100, 108] },
    { name: 'meadow', z: 160, zN: 22, hv: 22, haze: 0.0, tx: [] }
  ];

  function bumps(x, tx, A, w) {
    var s = 0;
    for (var i = 0; i < tx.length; i++) { var d = (x - tx[i]) / w; s += A * Math.exp(-d * d); }
    return s;
  }
  /* 木の冠が並んだような、丸い山の連なり */
  function crowns(x, w) {
    var a = Math.sqrt(Math.abs(Math.sin(x / w + 2.2 * N2(x / (w * 3), 0.3))));
    var b = Math.sqrt(Math.abs(Math.sin(x / (w * 1.7) + 1.7 * N2(x / (w * 5), 4.1))));
    return (0.45 * a + 0.55 * b) * (0.55 + 0.45 * N2(x / (w * 2.5), 9.3));
  }
  /* 尾根の高さ(m) */
  function prof(i, x) {
    var d = DEFS[i], s = Math.sin;
    switch (d.name) {
      case 'mtn': return 1080 + 300 * s(x / 2900 + 1.1) + 170 * s(x / 1200 + 2.4) + 80 * s(x / 470 + 0.7) + 110 * N.fbm(x / 800, 0.5, 4);
      case 'ridgeA': return 300 + 50 * s(x / 1500 + 0.2) + 24 * s(x / 610 + 1.9) + 16 * N.fbm(x / 330, 2.5, 3) + bumps(x, d.tx, 14, 210)
        + 7 * forestAt(i, x) * crowns(x, 7);
      case 'ridgeB': return 158 + 30 * s(x / 820 + 2.2) + 14 * s(x / 330 + 0.4) + 9 * N.fbm(x / 160, 4.5, 3) + bumps(x, d.tx, 10, 130)
        + 9 * forestAt(i, x) * crowns(x, 5);
      case 'hill': return 90 + 18 * s(x / 520 + 2.9) + 7 * s(x / 210 + 1) + 4 * N.fbm(x / 90, 6.5, 3) + bumps(x, d.tx, 8, 90)
        - 32 * U.sstep(560, 780, x) + 11 * forestAt(i, x) * crowns(x, 3.6);
      case 'near':
        return 40 + 26 * Math.exp(-Math.pow((x + 100) / 115, 2)) + 17 * Math.exp(-Math.pow((x - 108) / 70, 2))
          - 24 * U.sstep(145, 240, x) - 8 * U.sstep(-230, -330, x) + 2.2 * N.fbm(x / 40, 9.5, 3);
      default: return 21.5 + 2.4 * s(x / 55 + 0.5) + 1.2 * s(x / 19 + 2) + 0.7 * N.fbm(x / 8, 12.5, 2);
    }
  }
  /* 尾根の上が森かどうか（風車のまわりは切りひらかれている） */
  function forestAt(i, x) {
    var d = DEFS[i];
    var f = U.sstep(0.0, 0.25, N.fbm(x / 500 + i * 30, 0.7, 3) + 0.05);
    for (var k = 0; k < d.tx.length; k++) f *= U.sstep(d.z * 0.05, d.z * 0.09, Math.abs(x - d.tx[k]));
    return f;
  }
  LD.prof = prof;
  LD.DEFS = DEFS;

  LD.init = function (seed) {
    N = U.makeNoise(seed || 38);
    N2 = U.makeNoise((seed || 38) + 11);
  };

  /* 斜面の点（尾根から v=0、ふもと v=1）の画面の位置 */
  LD.ground = function (i, x, v, out) {
    var d = DEFS[i], z = U.lerp(d.z, d.zN, v), h = U.lerp(prof(i, x), d.hv, v);
    out = out || {};
    out.x = cam.sx(x, z); out.y = cam.sy(h, z); out.z = z; out.s = cam.f / z;
    return out;
  };

  /* ---------- 地面の模様をつくる ---------- */
  var GRASS_A = [0.40, 0.56, 0.21], GRASS_B = [0.56, 0.61, 0.31], GRASS_C = [0.27, 0.45, 0.17];
  var FOREST = [0.12, 0.24, 0.11], FOREST_L = [0.25, 0.39, 0.17], SASA = [0.20, 0.36, 0.15];

  LD.build = function () {
    var W = cam.W, Hh = cam.H, f = cam.f, hy = cam.hy, e = cam.e;
    var bs = V.dpr;       /* 模様の解像度（CSS px あたり）。画面と同じにして、毎フレームの拡大をなくす */
    var cols = Math.ceil(W * bs) + 1, i, j, c;
    LD.bs = bs; LD.lights.length = 0; roadPts.length = 0;
    var crest = [];
    for (i = 0; i < DEFS.length; i++) {
      var cr = new Float32Array(cols), sl = new Float32Array(cols);
      for (c = 0; c < cols; c++) {
        var sx = c / bs, x = cam.wx(sx, DEFS[i].z);
        var h = prof(i, x);
        cr[c] = cam.sy(h, DEFS[i].z);
        sl[c] = (prof(i, x + 6) - prof(i, x - 6)) / 12;
      }
      crest.push({ y: cr, sl: sl });
    }
    LD.layers.length = 0;
    for (i = 0; i < DEFS.length; i++) {
      var d = DEFS[i], cy = crest[i].y, slope = crest[i].sl;
      /* 手前の層にかくれるところまでで十分 */
      var cover = new Float32Array(cols), top = 1e9, bot = 0;
      for (c = 0; c < cols; c++) {
        var cv = Hh + 2;
        for (j = i + 1; j < DEFS.length; j++) cv = Math.min(cv, crest[j].y[c] + 6);
        cover[c] = cv;
        if (cy[c] < top) top = cy[c];
        if (cv > bot) bot = cv;
      }
      /* 画面の画素にそろえる（貼るときに拡大・縮小しない） */
      top = Math.max(-10, Math.floor((top - 4) * bs) / bs); bot = Math.min(Hh + 2, Math.ceil(bot));
      var tw = cols, th = Math.max(2, Math.ceil((bot - top) * bs));
      var tex = U.canvas(tw, th), tctx = tex.getContext('2d');
      var img = tctx.createImageData(tw, th), D = img.data;
      for (c = 0; c < cols; c++) {
        var sx2 = c / bs;
        var y0 = Math.max(top, cy[c] - 3), y1 = Math.min(bot, cover[c]);
        var hc = (hy - cy[c]) * d.z / f + e;   /* 尾根の高さ */
        var prevR = null;
        for (var py = y0; py < y1; py += 1 / bs) {
          /* この画素の斜面の上での位置 v（透視で解く） */
          var A = (hy - py) / f;
          var v = (A * d.z - (hc - e)) / ((d.hv - hc) - A * (d.zN - d.z));
          v = U.clamp(isFinite(v) ? v : 1, 0, 1);
          var col = groundColor(i, d, sx2, py, v, slope[c], cy[c], prevR);
          prevR = col.r;
          var o = (Math.round((py - top) * bs) * tw + c) * 4;
          if (o < 0 || o >= D.length) continue;
          D[o] = col[0] * 255; D[o + 1] = col[1] * 255; D[o + 2] = col[2] * 255; D[o + 3] = 255;
        }
      }
      tctx.putImageData(img, 0, 0);
      /* 道・風車の足もと・低い木・家 */
      tctx.setTransform(bs, 0, 0, bs, 0, -top * bs);
      decorate(tctx, i, d, cover, cy);
      /* 尾根の線で切りぬく（ふちはなめらかに）。毎フレームの切りぬきが要らなくなる */
      var path = new Path2D();
      path.moveTo(-2, Hh + 2);
      for (c = 0; c < cols; c += 2) path.lineTo(c / bs, cy[c]);
      path.lineTo(W + 2, cy[cols - 1]); path.lineTo(W + 2, Hh + 2); path.closePath();
      tctx.globalCompositeOperation = 'destination-in';
      tctx.fillStyle = '#000'; tctx.fill(path);
      tctx.globalCompositeOperation = 'source-over';
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      /* たての帯ごとに、見える範囲だけを貼る */
      var strips = [], SW = 48;
      for (var x0 = 0; x0 < W; x0 += SW) {
        var c0 = Math.floor(x0 * bs), c1 = Math.min(cols - 1, Math.ceil((x0 + SW) * bs));
        var st = 1e9, sb = -1e9;
        for (c = c0; c <= c1; c++) { st = Math.min(st, cy[c] - 2); sb = Math.max(sb, cover[c]); }
        st = Math.max(top, Math.floor(st * bs) / bs); sb = Math.min(bot, Math.ceil(sb * bs) / bs);
        if (sb > st) strips.push({ x: x0, w: Math.min(SW, W - x0), y: st, h: sb - st });
      }
      /* 見えている範囲（尾根から、手前の層にかくれるところまで）。影や草の光はここだけに描く */
      var vis = new Path2D();
      vis.moveTo(-2, cy[0]);
      for (c = 0; c < cols; c += 3) vis.lineTo(c / bs, cy[c]);
      vis.lineTo(W + 2, cy[cols - 1]); vis.lineTo(W + 2, Math.min(Hh + 2, cover[cols - 1]));
      for (c = cols - 1; c >= 0; c -= 3) vis.lineTo(c / bs, Math.min(Hh + 2, cover[c]));
      vis.lineTo(-2, Math.min(Hh + 2, cover[0])); vis.closePath();
      LD.layers.push({ d: d, i: i, tex: tex, tint: U.canvas(tw, th), tS: -9, top: top, bot: bot, path: path, vis: vis, crest: cy, cover: cover, strips: strips });
    }
    LD.grassInit();
  };

  var RELIEF = { near: 34, hill: 80, ridgeB: 170, meadow: 9 };
  var CROWN = { ridgeA: 7, ridgeB: 9, hill: 11 };
  var ANISO = { mtn: 0.12, ridgeA: 0.3, ridgeB: 0.45, hill: 0.8 };
  function groundColor(i, d, sx, py, v, slope, crestY, prevR) {
    var z = U.lerp(d.z, d.zN, v), wx = (sx - cam.W * 0.5) * z / cam.f;
    /* 遠い層は奥行きが数画素につまるので、奥行き方向の模様はゆるやかに（横じまを防ぐ） */
    var wz = z * (ANISO[d.name] || 1);
    var col, n1, n2, fm, sh, out;
    if (d.name === 'mtn') {
      n1 = N.fbm(wx / 900, wz / 900, 3);
      col = U.mix3([0.17, 0.27, 0.21], [0.27, 0.35, 0.25], 0.5 + 0.5 * n1);
      /* 尾根から下る谷すじ（たてのひだ） */
      var rv = N.fbm(sx / 80 + 3.3, (py - crestY) / 160, 4), rv2 = N.fbm((sx + 8) / 80 + 3.3, (py - crestY) / 160, 4);
      sh = 1 + 0.22 * U.clamp(slope * 1.4, -1, 1) * (1 - 0.6 * v) + 0.18 * U.clamp((rv - rv2) * 4, -1, 1) - 0.2 * U.sat((py - crestY) / 60);
      out = U.scale3(col, sh); out.r = 0;
      return out;
    }
    var sc = d.name === 'meadow' ? 14 : d.name === 'near' ? 40 : d.name === 'hill' ? 110 : 220;
    n1 = N.fbm(wx / sc, wz / sc, 3);
    n2 = N2(sx / 5, py / 4);
    col = U.mix3(GRASS_A, GRASS_B, U.sstep(-0.15, 0.45, n1));
    col = U.mix3(col, GRASS_C, U.sstep(0.0, 0.5, -n1 - 0.1) * 0.8);
    /* 森（遠くの尾根と丘、谷すじ）。風車の近くは草地 */
    if (d.name !== 'meadow' && d.name !== 'near') {
      fm = U.sstep(0.02, 0.16, N.fbm(wx / (sc * 2.2) + i * 30, wz / (sc * 2.2), 3) + 0.25 * v - 0.08);
      fm = Math.max(fm, v < 0.05 ? forestAt(i, wx) : 0);
      for (var k = 0; k < d.tx.length; k++) fm *= U.sstep(d.z * 0.05, d.z * 0.1, Math.hypot(wx - d.tx[k], (z - d.z) * 2));
      if (fm > 0.01) {
        var cn = N2(wx / (d.z * 0.005 + 2), wz / (d.z * 0.005 + 2));
        var fc = U.mix3(FOREST, FOREST_L, U.sat(0.5 + 0.8 * cn));
        col = U.mix3(col, fc, fm);
      }
    }
    /* 尾根の上の森の木々（こずえ）：上は日が当たって明るく、下は暗い */
    var CR = CROWN[d.name];
    if (CR) {
      var dy = py - crestY, cpx = CR * cam.f / d.z, fa = forestAt(i, (sx - cam.W * 0.5) * d.z / cam.f);
      var cb = fa * (1 - U.sstep(cpx * 0.7, cpx * 1.4, dy));
      if (cb > 0.01) {
        var ccol = U.mix3(FOREST, FOREST_L, U.sat(0.75 - dy / cpx * 0.6 + 0.35 * N2(sx / 2.2, py / 2.2)));
        col = U.mix3(col, ccol, cb);
      }
    }
    if (d.name === 'near' || d.name === 'hill') {
      /* ササの茂み（濃い緑でざらざら） */
      var sa = U.sstep(0.26, 0.46, N2.fbm(wx / (sc * 0.8) + 50, wz / (sc * 0.8), 4) - 0.1 * (1 - v));
      if (sa > 0.01) col = U.mix3(col, U.scale3(SASA, 0.9 + 0.25 * N(wx / 2.5, wz / 2.5)), sa * 0.5);
    }
    /* 地面のゆるい起伏の陰影（となりの画素との差で面の向きを出す） */
    var rr = RELIEF[d.name] || 200, r0 = N(wx / rr + 7.7, wz / rr), r1 = N((wx + rr * 0.15) / rr + 7.7, wz / rr);
    var relief = U.clamp((r0 - r1) * 3.2, -1, 1);                   /* 左（日の来る側）を向く面は明るい */
    if (d.name === 'meadow') {
      col = U.mix3(col, [0.22, 0.35, 0.13], 0.35 + 0.35 * U.sat((py - crestY) / (cam.H - crestY)));
    }
    sh = 1 + 0.2 * U.clamp(slope * 2.2, -1, 1) + 0.07 * (1 - U.sstep(0, 0.1, v)) - 0.14 * v + 0.07 * n2 + 0.2 * relief;
    out = U.scale3(col, sh); out.r = r0;
    return out;
  }

  /* ---------- 道・風車の足場・低い木・家（模様の上に描きこむ） ---------- */
  var tmpP = {}, roadPts = [];
  function decorate(c, i, d, cover, cy) {
    var k, p, r = U.rng(100 + i);
    /* 風車の足場（砂利のひろば） */
    for (k = 0; k < d.tx.length; k++) {
      p = LD.ground(i, d.tx[k], 0.012, tmpP);
      var rw = 15 * p.s, rh = Math.max(1, 15 * p.s * 0.16);
      c.fillStyle = 'rgba(170,160,134,0.9)';
      c.beginPath(); c.ellipse(p.x, p.y + rh * 0.5, rw, rh, 0, 0, U.TAU); c.fill();
    }
    if (d.name === 'near') {
      /* 管理用の道：ふもとから丘をのぼって2つの足場へ */
      road(c, i, [[330, 1.0], [210, 0.78], [90, 0.62], [150, 0.4], [108, 0.05]], 5);
      road(c, i, [[90, 0.62], [-10, 0.45], [-60, 0.3], [-100, 0.04]], 4.5);
      shrubs(c, i, d, r, 12, [0.15, 0.95], 1.8);
      houses(c, i, d, cover, r, [[175, 235]], 2, [0.5, 0.72], true);
    }
    if (d.name === 'hill') {
      road(c, i, [[-700, 0.9], [-560, 0.6], [-470, 0.05]], 5);
      road(c, i, [[260, 0.85], [120, 0.5], [40, 0.05]], 5);
      shrubs(c, i, d, r, 22, [0.1, 0.95], 3.0);
      /* 集落：手前の丘にかくれないところに家を置く */
      houses(c, i, d, cover, r, [[180, 460], [-760, -520]], 14, [0.4, 0.97]);
    }
    if (d.name === 'ridgeB') houses(c, i, d, cover, r, [[-1300, 1300]], 16, [0.35, 0.97]);
    if (d.name === 'ridgeA') townLights(i, d, cover, r);
    if (d.name === 'meadow') meadowGrass(c, cy);
  }

  function road(c, i, pts, wm) {
    var q = [], k, a, b;
    /* なめらかに（Catmull-Rom 風に細かく） */
    for (k = 0; k < pts.length - 1; k++) {
      a = pts[k]; b = pts[k + 1];
      var p0 = pts[Math.max(0, k - 1)], p3 = pts[Math.min(pts.length - 1, k + 2)];
      for (var s = 0; s < 12; s++) {
        var t = s / 12, t2 = t * t, t3 = t2 * t;
        var x = 0.5 * ((2 * a[0]) + (-p0[0] + b[0]) * t + (2 * p0[0] - 5 * a[0] + 4 * b[0] - p3[0]) * t2 + (-p0[0] + 3 * a[0] - 3 * b[0] + p3[0]) * t3);
        var v = 0.5 * ((2 * a[1]) + (-p0[1] + b[1]) * t + (2 * p0[1] - 5 * a[1] + 4 * b[1] - p3[1]) * t2 + (-p0[1] + 3 * a[1] - 3 * b[1] + p3[1]) * t3);
        q.push(LD.ground(i, x, v, {}));
      }
    }
    q.push(LD.ground(i, pts[pts.length - 1][0], pts[pts.length - 1][1], {}));
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (var pass = 0; pass < 3; pass++) {
      c.strokeStyle = pass === 0 ? 'rgba(96,98,64,0.45)' : pass === 1 ? 'rgb(170,160,136)' : 'rgba(196,188,166,0.7)';
      for (k = 0; k < q.length - 1; k++) {
        a = q[k]; b = q[k + 1];
        var lw = wm * (a.s + b.s) * 0.5 * 0.5;
        c.lineWidth = Math.max(0.8, lw * (pass === 0 ? 1.4 : pass === 1 ? 1 : 0.35));
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      }
    }
    for (k = 0; k < q.length; k++) roadPts.push({ i: i, x: q[k].x, y: q[k].y, w: wm * q[k].s * 0.5 + 4 });
  }
  function nearRoad(i, x, y, m) {
    for (var k = 0; k < roadPts.length; k++) {
      var p = roadPts[k];
      if (p.i === i && Math.abs(p.x - x) < p.w + m && Math.abs(p.y - y) < (p.w + m) * 0.5) return true;
    }
    return false;
  }

  /* 低い木・しげみ（左上から日が当たる。影は右下） */
  function shrubs(c, i, d, r, n, vr, size) {
    for (var k = 0; k < n; k++) {
      var v = r.range(vr[0], vr[1]), z = U.lerp(d.z, d.zN, v);
      var x = cam.wx(r() * cam.W, z), p = LD.ground(i, x, v, {});
      var s = p.s * size * r.range(0.6, 1.4);
      if (nearRoad(i, p.x, p.y, s) || s < 1.2) continue;
      var bad = false;
      for (var t = 0; t < d.tx.length; t++) if (Math.abs(x - d.tx[t]) < 30 && v < 0.15) bad = true;
      if (bad) continue;
      c.fillStyle = 'rgba(20,40,16,0.3)';
      c.beginPath(); c.ellipse(p.x + s * 0.6, p.y, s * 1.2, s * 0.28, 0, 0, U.TAU); c.fill();
      var nb = 3 + Math.floor(r() * 3);
      for (var b = 0; b < nb; b++) {
        var ox = (r() - 0.5) * s * 1.4, oy = -r() * s * 0.5, rr = s * r.range(0.35, 0.6);
        c.fillStyle = b % 2 ? 'rgb(44,70,30)' : 'rgb(36,60,26)';
        c.beginPath(); c.ellipse(p.x + ox, p.y - rr * 0.8 + oy, rr, rr * 0.75, 0, 0, U.TAU); c.fill();
        c.fillStyle = 'rgba(92,124,52,0.45)';
        c.beginPath(); c.ellipse(p.x + ox - rr * 0.3, p.y - rr * 1.15 + oy, rr * 0.45, rr * 0.3, 0, 0, U.TAU); c.fill();
      }
    }
  }

  /* 足もとの草の葉（遠くは細かく、手前は大きく） */
  function meadowGrass(c, cy) {
    var r = U.rng(4242), W = cam.W, Hh = cam.H, hy = cam.hy, f = cam.f;
    var cols = ['#3d5e22', '#4d7028', '#5f8030', '#728c38', '#2f4c1c', '#86984a'];
    var minC = 1e9;
    for (var q = 0; q < cy.length; q++) minC = Math.min(minC, cy[q]);
    var n = Math.round(U.clamp(W * (Hh - minC) / 26, 3000, 16000));
    var bands = 4;
    c.lineCap = 'round';
    for (var b = 0; b < bands; b++) {
      for (var k = 0; k < cols.length; k++) {
        c.strokeStyle = cols[k];
        c.beginPath();
        var lwSum = 0, cnt = 0;
        for (var m = 0; m < n / (bands * cols.length); m++) {
          var u = (b + r()) / bands;
          var sy = U.lerp(minC, Hh + 4, u);
          var sx = r() * (W + 20) - 10;
          if (sy < cy[Math.round(U.clamp(sx, 0, W) * LD.bs)] + 1) continue;
          var z = Math.max(14, f * 18.5 / Math.max(1, sy - hy)), s = f / z;
          var L = Math.min(46, r.range(0.1, 0.3) * s), a = r.range(-0.35, 0.35) + 0.08;
          c.moveTo(sx, sy);
          c.quadraticCurveTo(sx + Math.sin(a) * L * 0.3, sy - L * 0.6, sx + Math.sin(a) * L, sy - Math.cos(a) * L);
          lwSum += Math.max(0.6, s * 0.012); cnt++;
        }
        c.lineWidth = cnt ? Math.min(2.6, lwSum / cnt) : 1;
        c.stroke();
      }
    }
  }

  /* 家（白いかべ・青や赤茶の屋根）。窓の明かりの場所をおぼえておく */
  function houses(c, i, d, cover, r, ranges, n, vr, farm) {
    var roofs = ['#4a5a78', '#6a3a30', '#3a4250', '#7a4a2a', '#405a6a'];
    var walls = ['#e8e4d8', '#d8d0bc', '#efe9dc', '#c8bca4'];
    var tries = 0, made = 0;
    while (made < n && tries < 300) {
      tries++;
      var R = ranges[Math.floor(r() * ranges.length)];
      var x = r.range(R[0], R[1]), v = r.range(vr[0], vr[1]);
      var p = LD.ground(i, x, v, {});
      if (p.x < 4 || p.x > cam.W - 4) continue;
      var col = Math.round(p.x * LD.bs);
      var s = p.s, w = (farm && made === 1 ? r.range(16, 20) : r.range(8, 13)) * s, h = r.range(5, 6.5) * s, rh = h * 0.6;
      if (p.y > cover[col] - 3 - h * 0.15 || p.y - h - rh < 0) continue;
      if (nearRoad(i, p.x, p.y - h * 0.5, w * 0.6)) continue;
      var bad = false;
      for (var k = 0; k < LD.lights.length; k++) { var L = LD.lights[k]; if (L.layer === i && Math.abs(L.x - p.x) < w * 1.3 && Math.abs(L.y - p.y) < h * 2.2) bad = true; }
      if (bad) continue;
      var x0 = p.x - w * 0.5, y0 = p.y - h;
      c.fillStyle = 'rgba(20,36,16,0.35)';
      c.beginPath(); c.ellipse(p.x + w * 0.2, p.y, w * 0.75, Math.max(1, h * 0.18), 0, 0, U.TAU); c.fill();
      c.fillStyle = farm && made === 1 ? '#8a6a4a' : walls[Math.floor(r() * walls.length)];
      c.fillRect(x0, y0, w, h);
      c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(x0 + w * 0.62, y0, w * 0.38, h);   /* 日かげの面 */
      c.fillStyle = farm && made === 1 ? '#6a7a86' : roofs[Math.floor(r() * roofs.length)];
      c.beginPath(); c.moveTo(x0 - w * 0.08, y0); c.lineTo(x0 + w * 0.3, y0 - rh); c.lineTo(x0 + w * 1.08, y0 - rh * 0.92); c.lineTo(x0 + w * 1.08, y0); c.closePath(); c.fill();
      /* 窓 */
      var nw = w > 9 ? 2 : 1, wy = y0 + h * 0.42;
      for (var q = 0; q < nw; q++) {
        var wx = x0 + w * (0.18 + 0.36 * q), ws = Math.max(0.8, s * 1.1);
        c.fillStyle = 'rgba(50,60,70,0.85)'; c.fillRect(wx, wy, ws * 1.3, ws);
        if (!(farm && made === 1)) LD.lights.push({ layer: i, kind: 'win', x: wx + ws * 0.65, y: wy + ws * 0.5, s: s, w: ws * 1.3, h: ws, on: 0.9 + r() * 0.45 + made * 0.02 });
      }
      /* 庭の木 */
      if (r() < 0.7) {
        var tx = x0 + (r() < 0.5 ? -w * 0.3 : w * 1.3), tr = Math.max(1, w * 0.24);
        c.fillStyle = 'rgb(36,62,28)';
        c.beginPath(); c.ellipse(tx, p.y - h * 0.7, tr, h * 0.75, 0, 0, U.TAU); c.fill();
        c.fillStyle = 'rgba(90,126,52,0.6)';
        c.beginPath(); c.ellipse(tx - tr * 0.3, p.y - h * 1.0, tr * 0.5, h * 0.35, 0, 0, U.TAU); c.fill();
      }
      if (farm && made === 0) LD.lights.push({ layer: i, kind: 'lamp', x: x0 + w * 1.25, y: y0 - h * 0.25, s: s, on: 1.0 });
      made++;
    }
    /* 道ぞいの街灯 */
    if (d.name === 'hill') {
      for (var m = 0; m < 7; m++) {
        var pp = LD.ground(i, 170 + m * 50, 0.95 - m * 0.05, {});
        var cc = Math.round(U.clamp(pp.x, 0, cam.W) * LD.bs);
        if (pp.x > 0 && pp.x < cam.W && pp.y < cover[cc] - 4) {
          c.strokeStyle = 'rgba(60,64,70,0.8)'; c.lineWidth = Math.max(0.6, pp.s * 0.25);
          c.beginPath(); c.moveTo(pp.x, pp.y); c.lineTo(pp.x, pp.y - 7 * pp.s); c.stroke();
          LD.lights.push({ layer: i, kind: 'lamp', x: pp.x, y: pp.y - 7 * pp.s, s: pp.s, on: 1.1 + m * 0.03 });
        }
      }
    }
  }

  /* 遠くの谷の家々（昼は見えないほど小さく、夕方に点々と灯る） */
  function townLights(i, d, cover, r) {
    for (var k = 0; k < 60; k++) {
      var v = r.range(0.45, 1), x = r.range(-3000, 3000), p = LD.ground(i, x, v, {});
      if (p.x < 2 || p.x > cam.W - 2) continue;
      var cc = Math.round(p.x * LD.bs);
      if (p.y > cover[cc] - 2) continue;
      LD.lights.push({ layer: i, kind: 'far', x: p.x, y: p.y - 1, s: p.s, w: 1, h: 1, on: 1.0 + r() * 0.5 });
    }
  }

  /* ---------- 毎フレーム ---------- */
  var shImg = null;
  function shadowSprite() {
    var s = U.canvas(128, 64), c = s.getContext('2d');
    var gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(18,30,48,1)'); gr.addColorStop(0.55, 'rgba(18,30,48,0.85)'); gr.addColorStop(1, 'rgba(18,30,48,0)');
    c.setTransform(2, 0, 0, 1, 0, 0); c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    return s;
  }

  /* 夕方の色（multiply）と遠くのかすみを、模様に焼きこむ（色が変わったときだけ。1フレームに少しずつ） */
  function retint(L, p) {
    var c = L.tint.getContext('2d'), w = L.tint.width, h = L.tint.height, land = p.land, hz = L.d.haze * p.hazeK;
    c.globalCompositeOperation = 'copy'; c.drawImage(L.tex, 0, 0);
    /* 稜線のふちの半透明の画素が、色をかけたときに明るい線にならないよう、少し上まで草の色でうめておく（最後に形で切りぬく） */
    c.globalCompositeOperation = 'destination-over';
    c.drawImage(L.tex, 0, -2); c.drawImage(L.tex, -2, -1); c.drawImage(L.tex, 2, -1);
    if (land[0] < 0.995 || land[1] < 0.995 || land[2] < 0.995) {
      c.globalCompositeOperation = 'multiply'; c.fillStyle = U.css(land); c.fillRect(0, 0, w, h);
    }
    if (hz > 0.003) { c.globalCompositeOperation = 'source-over'; c.fillStyle = U.css(p.haze, hz); c.fillRect(0, 0, w, h); }
    c.globalCompositeOperation = 'destination-in'; c.drawImage(L.tex, 0, 0);
    c.globalCompositeOperation = 'source-over';
    L.tS = p.S;
  }
  LD.tint = function (p, maxN) {
    var n = 0;
    for (var k = 0; k < LD.layers.length && n < maxN; k++) {
      var L = LD.layers[k];
      if (Math.abs(L.tS - p.S) > 0.006) { retint(L, p); n++; }
    }
  };
  LD.tintAll = function (p) { for (var k = 0; k < LD.layers.length; k++) retint(LD.layers[k], p); };

  LD.drawLayer = function (ctx, k, p, sheens) {
    var L = LD.layers[k], d = L.d, bs = LD.bs, st = L.strips;
    if (L.tS < -1) retint(L, p);
    /* 画面の画素どうし 1:1 でうつす（拡大縮小なし＝いちばん軽い） */
    var dpr = V.dpr, oy = Math.round(L.top * bs), tw = L.tint.width, th = L.tint.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (var j = 0; j < st.length; j++) {
      var q = st[j];
      var x0 = Math.round(q.x * bs), y0 = Math.max(oy, Math.round(q.y * bs)), w = Math.min(tw - x0, Math.round(q.w * bs) + 1), h = Math.min(oy + th - y0, Math.round(q.h * bs) + 1);
      if (w > 0 && h > 0) ctx.drawImage(L.tint, x0, y0 - oy, w, h, x0, y0, w, h);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    /* 雲の影と、草が風になびいて光る帯（この層の形の中だけ） */
    var hasSh = (d.name === 'near' || d.name === 'hill' || d.name === 'ridgeB') && p.shadowA > 0.01;
    var hasSn = sheens && (d.name === 'near' || d.name === 'meadow' || d.name === 'hill') && WF.wind.sheens.length;
    if (!hasSh && !hasSn) return;
    ctx.save();
    ctx.clip(L.vis);
    if (hasSh) drawShadows(ctx, k, p);
    if (hasSn) sheens(ctx, k, p);
    ctx.restore();
  };

  function drawShadows(ctx, k, p) {
    if (!shImg) shImg = shadowSprite();
    var d = DEFS[k], q = tmpS;
    WF.clouds.eachShadow(p, function (xg, zg, wm, a) {
      if (zg > d.z + wm * 0.3 || zg < d.zN - wm * 0.3) return;
      var v = U.clamp((d.z - zg) / (d.z - d.zN), 0, 1);
      LD.ground(k, xg, v, q);
      var w = wm * q.s * 0.8, h = Math.max(w * 0.18, Math.min(w * 0.45, (LD.layers[k].bot - LD.layers[k].top) * 0.45));
      if (q.x + w < 0 || q.x - w > cam.W) return;
      ctx.globalAlpha = a;
      ctx.drawImage(shImg, q.x - w, q.y - h, w * 2, h * 2);
    });
    ctx.globalAlpha = 1;
  }
  var tmpS = {};

  /* 雲の影がその場所にかかっているか（風車を暗くする） */
  LD.shadowAt = function (k, x, p) {
    var d = DEFS[k], s = 0;
    WF.clouds.eachShadow(p, function (xg, zg, wm, a) {
      var dx = (x - xg) / (wm * 0.6), dz = (d.z - zg) / (wm * 0.35);
      var q = 1 - (dx * dx + dz * dz);
      if (q > 0) s = Math.max(s, a * U.sat(q * 2.2));
    });
    return s;
  };

  /* 家の窓と街灯（夕方から灯る） */
  LD.drawLights = function (ctx, k, p, t) {
    var S = p.S, i, L;
    if (S < 0.85) return;
    var lk = LD.lightK === undefined ? 1 : LD.lightK, lan = LD.lantern;
    for (i = 0; i < LD.lights.length; i++) {
      L = LD.lights[i];
      if (L.layer !== k) continue;
      var a = U.sstep(L.on - (lk > 1.1 ? 0.08 : 0), L.on + 0.12, S);
      /* 電気が少ない夜は、ともる窓が少ない。停電の夜はランタンのゆれる小さな火 */
      if (lk < 0.99) { var hsh = (i * 0.6180339) % 1; if (hsh > lk + 0.08) continue; }
      if (lan) a *= 0.55 + 0.3 * Math.sin(t * 7.3 + i * 1.7) * Math.sin(t * 3.1 + i);
      else if (lk > 1.1) a = Math.min(1.25, a * 1.2);
      if (a < 0.01) continue;
      var lamp = L.kind === 'lamp';
      if (L.kind === 'far') {
        ctx.fillStyle = 'rgba(255,206,140,' + (0.85 * a * (0.8 + 0.2 * Math.sin(t * 3 + i))).toFixed(3) + ')';
        ctx.fillRect(L.x - 0.7, L.y - 0.7, 1.4, 1.4);
        continue;
      }
      var gr = Math.max(lamp ? 5 : 3.5, L.s * (lamp ? 6 : 4));
      var col = lan ? '255,150,70' : lamp ? '255,214,150' : '255,190,110';
      var rg = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, gr);
      rg.addColorStop(0, 'rgba(' + col + ',' + (0.55 * a).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = rg; ctx.fillRect(L.x - gr, L.y - gr, gr * 2, gr * 2);
      ctx.fillStyle = lamp ? 'rgba(255,240,205,' + a.toFixed(3) + ')' : 'rgba(255,214,140,' + a.toFixed(3) + ')';
      if (lamp) { var r = Math.max(0.9, L.s * 0.6); ctx.beginPath(); ctx.arc(L.x, L.y, r, 0, U.TAU); ctx.fill(); }
      else ctx.fillRect(L.x - L.w * 0.5, L.y - L.h * 0.5, Math.max(1, L.w), Math.max(1, L.h));
    }
  };

  /* ---------- 足もとの草（風でなびく） ---------- */
  var tufts = [];
  LD.grassInit = function () {
    tufts.length = 0;
    var r = U.rng(77), k = DEFS.length - 1, L = LD.layers[k];
    var n = Math.round(U.clamp(cam.W * (cam.H - cam.hy) / 1500, 110, 300));
    for (var i = 0; i < n; i++) {
      var sx = r() * (cam.W + 40) - 20;
      var v = Math.pow(r(), 0.6);
      var x = cam.wx(sx, U.lerp(DEFS[k].z, DEFS[k].zN, v));
      var p = LD.ground(k, x, v, {});
      if (p.y < L.crest[Math.round(U.clamp(p.x, 0, cam.W) * LD.bs)] + 2) continue;
      var bl = [];
      var nb = 3 + Math.floor(r() * 5);
      for (var j = 0; j < nb; j++) bl.push({ dx: (r() - 0.5) * 0.3, h: r.range(0.22, 0.62), lean: (r() - 0.5) * 0.55, c: Math.floor(r() * 3) });
      tufts.push({ x: p.x, y: p.y, s: p.s, wx: x, bl: bl, ph: r() * 10 });
    }
    tufts.sort(function (a, b) { return a.y - b.y; });
  };
  var GC = [[0.28, 0.45, 0.16], [0.40, 0.57, 0.21], [0.56, 0.65, 0.29]];
  LD.drawGrass = function (ctx, p, wind, t) {
    var lt = p.land, cols = [], i, j, k;
    for (k = 0; k < 3; k++) cols.push(U.css(U.mul3(GC[k], lt)));
    ctx.lineCap = 'butt';
    for (var sz = 0; sz < 3; sz++) {
      for (k = 0; k < 3; k++) {
        ctx.strokeStyle = cols[k]; ctx.lineWidth = sz === 2 ? 3 : sz === 1 ? 1.8 : 1;
        ctx.beginPath();
        for (i = 0; i < tufts.length; i++) {
          var T = tufts[i], cls = T.s > 40 ? 2 : T.s > 14 ? 1 : 0;
          if (cls !== sz) continue;
          var bend = wind.bend(T.wx, T.x, t + T.ph * 0.05);
          for (j = 0; j < T.bl.length; j++) {
            var b = T.bl[j];
            if (b.c !== k) continue;
            var L = b.h * T.s, a = b.lean + bend * (0.8 + 0.4 * b.h) + 0.05 * Math.sin(t * 2.3 + T.ph + j);
            var x0 = T.x + b.dx * T.s, y0 = T.y;
            var x1 = x0 + Math.sin(a) * L, y1 = y0 - Math.cos(a) * L * 0.95;
            ctx.moveTo(x0, y0);
            ctx.quadraticCurveTo(x0 + Math.sin(a * 0.4) * L * 0.5, y0 - L * 0.55, x1, y1);
          }
        }
        ctx.stroke();
      }
    }
  };
})(window);
