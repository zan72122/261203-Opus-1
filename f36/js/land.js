/* 天文台の望遠鏡 — 地上（遠くの山・町の灯り・手前の丘・木・小道・手前のススキ）
   座標は「引きの構図」の CSS px。層ごとに視差 p をもつ。
   丘は草の模様（小さな絵をくり返し）と大きなむらで、木は起動時に枝葉の形を描いた型を時間帯の色で塗る。 */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view, L = OB.layout, cam = OB.cam, SKY = OB.sky;
  var LD = OB.land = {};
  var hex = U.hex;
  var ridges = [], town = [], hill = [], blades = [], trees = [], susuki = [], path = null, patches = [], foot = [];
  var grassPat = null, grassCv = null, hillPath = null;

  function K(list) { return list.map(function (a) { return [a[0], typeof a[1] === 'string' ? hex(a[1]) : a[1]]; }); }
  var KDARK = K([[0, '#3a3854'], [0.25, '#2b2a45'], [0.5, '#181b33'], [0.75, '#0c1022'], [1, '#060914']]);
  var KHT = K([[0, '#3d4530'], [0.22, '#323b2c'], [0.5, '#1b2125'], [0.75, '#0e1218'], [1, '#090c12']]);
  var KHB = K([[0, '#1e251a'], [0.22, '#1a2018'], [0.5, '#0f1416'], [0.75, '#080b10'], [1, '#05070b']]);
  var KTREE = K([[0, '#1d2419'], [0.22, '#181e17'], [0.5, '#0e1317'], [0.75, '#070a0f'], [1, '#04060a']]);

  LD.hillY = function (x) {
    var W = V.W, H = V.H, X0 = L.X0, r = L.rW, gy = L.groundY;
    var flat = r * 1.5, y = gy;
    if (x < X0 - flat) {
      var u = (X0 - flat - x) / (W * (L.land ? 0.62 : 0.6));
      y += H * (L.land ? 0.3 : 0.24) * Math.pow(U.smooth(Math.min(1, u)), 0.9) + H * 0.05 * Math.max(0, u - 1);
    } else if (x > X0 + flat) {
      var v = (x - X0 - flat) / (W * (L.land ? 0.42 : 0.5));
      y += H * (L.land ? 0.17 : 0.15) * Math.pow(U.smooth(Math.min(1, v)), 0.85) + H * 0.04 * Math.max(0, v - 1);
    }
    return y + LD.bump(x);
  };
  var bumpN = U.makeNoise(5);
  LD.bump = function (x) {
    var d = Math.abs(x - L.X0) / L.rW, k = U.sstep(1.2, 2.2, d);
    return (bumpN(x / 90, 0.3) * 5 + bumpN(x / 23, 2.1) * 1.4) * k;
  };

  /* ---------- 草の模様（くり返して使う小さな絵） ---------- */
  function makeGrass() {
    var N = 256, cv = U.canvas(N, N), x = cv.getContext('2d'), id = x.createImageData(N, N), d = id.data;
    var n = U.makeNoise(91), r = U.rng(3);
    /* くり返しても継ぎ目が出ないノイズ（4すみをまぜる） */
    function tn(px, py, s) {
      var u = px / N, v = py / N;
      var a = n.fbm(px / s, py / s, 3), b = n.fbm((px - N) / s, py / s, 3), c = n.fbm(px / s, (py - N) / s, 3), e = n.fbm((px - N) / s, (py - N) / s, 3);
      return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + e * u) * v;
    }
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) {
      var v = tn(i, j, 34) * 0.6 + tn(i, j, 8) * 0.4, o = (j * N + i) * 4;
      var c = v < 0 ? 0 : 255;
      d[o] = d[o + 1] = d[o + 2] = c; d[o + 3] = Math.round(Math.min(1, Math.abs(v) * 1.5) * 34);
    }
    x.putImageData(id, 0, 0);
    /* 草の葉 */
    x.lineCap = 'round';
    for (var k = 0; k < 1400; k++) {
      var bx = r() * N, by = r() * N, h = 3 + r() * 7, lean = (r() - 0.5) * 4, dark = r() < 0.6;
      x.strokeStyle = dark ? 'rgba(0,0,0,' + (0.1 + r() * 0.16).toFixed(3) + ')' : 'rgba(255,255,230,' + (0.05 + r() * 0.08).toFixed(3) + ')';
      x.lineWidth = 0.6 + r() * 0.7;
      for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
        var X = bx + ox * N, Y = by + oy * N;
        if (X < -10 || X > N + 10 || Y < -10 || Y > N + 10) continue;
        x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + lean * 0.3, Y - h * 0.6, X + lean, Y - h); x.stroke();
      }
    }
    grassCv = cv;
  }

  /* ---------- 木：枝葉の形（白い型）と、夕日の当たるふち ---------- */
  function treeMask(type, h, w, seed) {
    var q = Math.min(2, V.dpr * 1.4), r = U.rng(seed), n = U.makeNoise(seed);
    var cw = Math.ceil(w * 2.7 * q), ch = Math.ceil(h * 1.08 * q);
    var cv = U.canvas(cw, ch), x = cv.getContext('2d');
    x.setTransform(q, 0, 0, q, cw / 2, ch - 2 * q);   /* 原点：根もと */
    x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.lineCap = 'round';
    var i, k;
    if (type === 'b') {
      /* 広葉樹：幹と太い枝、もこもこの葉のかたまり、すきまから空がのぞく */
      var tw = w * 0.1;
      x.beginPath(); x.moveTo(-tw, 0); x.quadraticCurveTo(-tw * 0.6, -h * 0.25, -tw * 0.45, -h * 0.42);
      x.lineTo(tw * 0.45, -h * 0.42); x.quadraticCurveTo(tw * 0.6, -h * 0.25, tw * 1.1, 0); x.closePath(); x.fill();
      for (i = 0; i < 6; i++) {
        var ang = -Math.PI / 2 + (i - 2.5) * 0.36 + (r() - 0.5) * 0.2, len = h * (0.3 + r() * 0.2);
        x.lineWidth = tw * (0.7 - i * 0.05);
        x.beginPath(); x.moveTo(0, -h * 0.38);
        x.quadraticCurveTo(Math.cos(ang) * len * 0.4, -h * 0.38 + Math.sin(ang) * len * 0.6, Math.cos(ang) * len, -h * 0.4 + Math.sin(ang) * len * 0.9);
        x.stroke();
      }
      var cy = -h * 0.64, rx = w * 0.98, ry = h * 0.36;
      /* 葉のかたまり：ふちがぎざぎざの丸をたくさん重ねる */
      for (k = 0; k < 34; k++) {
        var a = r() * U.TAU, rr = Math.sqrt(r()) * 0.8;
        var px = Math.cos(a) * rx * rr, py = cy + Math.sin(a) * ry * rr * (Math.sin(a) < 0 ? 1.05 : 0.75) - ry * 0.05;
        var cr = w * (0.13 + r() * 0.13), ph = r() * 100;
        x.beginPath();
        for (i = 0; i <= 48; i++) {
          var b = i / 48 * U.TAU;
          var rad = cr * (1 + 0.16 * n(Math.cos(b) * 3 + ph, Math.sin(b) * 3) + 0.09 * n(Math.cos(b) * 9 + ph, Math.sin(b) * 9 + 4) + 0.05 * n(Math.cos(b) * 22, Math.sin(b) * 22 + ph));
          x[i ? 'lineTo' : 'moveTo'](px + Math.cos(b) * rad, py + Math.sin(b) * rad * 0.82);
        }
        x.closePath(); x.fill();
      }
    } else {
      /* 針葉樹（スギ）：細い幹、段になった枝、とがった先 */
      x.lineWidth = w * 0.06;
      x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -h * 0.98); x.stroke();
      var tiers = 34;
      for (i = 0; i < tiers; i++) {
        var u = i / (tiers - 1), y = -h * (0.1 + 0.88 * u);
        var hw = w * Math.pow(1 - u, 0.8) * (0.8 + 0.35 * r()) + w * 0.05;
        for (var s = -1; s <= 1; s += 2) {
          var L2 = hw * (0.7 + 0.3 * r()), droop = h * (0.012 + 0.025 * r());
          x.beginPath();
          x.moveTo(0, y - h * 0.015);
          x.quadraticCurveTo(s * L2 * 0.6, y - h * 0.02, s * L2, y + droop);
          x.quadraticCurveTo(s * L2 * 0.5, y + droop + h * 0.03, 0, y + h * 0.03);
          x.closePath(); x.fill();
          /* 葉先のこまかいでこぼこ */
          for (k = 0; k < 4; k++) {
            var t2 = 0.45 + r() * 0.55;
            x.beginPath(); x.arc(s * L2 * t2, y + droop * t2 + (r() - 0.3) * h * 0.012, w * (0.03 + r() * 0.035), 0, U.TAU); x.fill();
          }
        }
      }
      x.beginPath(); x.moveTo(-w * 0.03, -h * 0.9); x.lineTo(0, -h * 1.0); x.lineTo(w * 0.03, -h * 0.9); x.fill();
    }
    /* 右うしろからの光が当たるふち：型から、左へずらした型を引く */
    var rim = U.canvas(cw, ch), rx2 = rim.getContext('2d');
    rx2.drawImage(cv, 0, 0);
    rx2.globalCompositeOperation = 'destination-out';
    rx2.drawImage(cv, -Math.max(1.2, 1.5 * q), -0.3 * q);
    if (type === 'b') {
      /* 葉のすきま（空がのぞく）は、ふちを作ったあとで両方に */
      [x, rx2].forEach(function (c2) {
        var hr = U.rng(seed + 5);
        c2.setTransform(q, 0, 0, q, cw / 2, ch - 2 * q);
        c2.globalCompositeOperation = 'destination-out';
        for (var k2 = 0; k2 < 6; k2++) {
          var a2 = hr() * U.TAU, r2 = 0.45 + hr() * 0.35, hx = Math.cos(a2) * w * 0.98 * r2, hy = -h * 0.62 + Math.sin(a2) * h * 0.32 * r2;
          for (var j2 = 0; j2 < 3; j2++) {
            c2.beginPath(); c2.arc(hx + (hr() - 0.5) * w * 0.05, hy + (hr() - 0.5) * w * 0.035, w * (0.01 + hr() * 0.012), 0, U.TAU); c2.fill();
          }
        }
        c2.globalCompositeOperation = 'source-over';
      });
    }
    return { body: cv, rim: rim, tb: U.canvas(cw, ch), tr: U.canvas(cw, ch), q: q, cw: cw, ch: ch, key: -1 };
  }
  function tint(src, dst, col) {
    var x = dst.getContext('2d');
    x.globalCompositeOperation = 'copy'; x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, dst.width, dst.height);
    x.globalCompositeOperation = 'source-over';
  }

  LD.resize = function () {
    var W = V.W, H = V.H, n = U.makeNoise(11), r = U.rng(7);
    if (!grassCv) makeGrass();
    grassPat = null;
    ridges = [];
    /* 遠くの山：3列。太陽のあたりは低く（太陽がそこに沈む） */
    var defs = [
      { p: 0.04, base: L.horizon + 2, hgt: H * 0.075, sc: 300, seed: 1, mix: 0.3 },
      { p: 0.09, base: L.horizon + H * 0.012, hgt: H * 0.05, sc: 170, seed: 2, mix: 0.52 },
      { p: 0.2, base: L.horizon + H * 0.03, hgt: H * 0.03, sc: 80, seed: 3, mix: 0.76 }
    ];
    for (var k = 0; k < defs.length; k++) {
      var D = defs[k], pts = [];
      for (var x = -W * 0.4; x <= W * 1.4; x += 3) {
        var u = x / D.sc + D.seed * 13;
        var r1 = 1 - Math.abs(n(u, D.seed)), r2 = 1 - Math.abs(n(u * 2.1, D.seed + 9));
        var h = 0.3 * (0.5 + 0.5 * n.fbm(u * 0.3, D.seed + 4, 3)) + 0.45 * r1 * r1 + 0.18 * r2 * r2 + 0.05 * n.fbm(u * 9, D.seed, 3);
        if (k === 2) h = 0.45 + 0.35 * n.fbm(u * 0.5, 7, 3) + 0.12 * Math.abs(n(u * 7, 3)) + 0.06 * Math.abs(n(u * 19, 5)); /* 木におおわれた丘 */
        var ds = Math.abs(x - SKY.sunX) / W;
        if (k === 0) h *= 0.42 + 0.58 * U.sstep(0.02, 0.16, ds);
        pts.push(x, D.base - D.hgt * U.clamp(h, 0.04, 1.2));
      }
      ridges.push({ p: D.p, pts: pts, base: D.base, mix: D.mix, top: D.base - D.hgt });
    }
    /* 町の灯り */
    town = [];
    var tN = Math.round(120 * W / 1366);
    for (var i = 0; i < tN; i++) {
      var tx = W * (-0.05 + Math.pow(r(), 1.3) * 0.75);
      var ty = L.horizon + H * (0.016 + 0.022 * r());
      var warm = r();
      town.push({ x: tx, y: ty, on: 0.3 + 0.4 * r(), c: warm < 0.55 ? '255,190,110' : warm < 0.85 ? '255,236,200' : '200,225,255', s: 0.8 + r() * 1.3, ph: r() * 50 });
    }
    /* 手前の丘の輪郭と、ふちの草 */
    hill = [];
    for (x = -W * 0.6; x <= W * 1.6; x += 4) hill.push(x, LD.hillY(x));
    hillPath = new Path2D();
    hillPath.moveTo(hill[0], hill[1]);
    for (i = 2; i < hill.length; i += 2) hillPath.lineTo(hill[i], hill[i + 1]);
    hillPath.lineTo(hill[hill.length - 2], V.H * 3); hillPath.lineTo(hill[0], V.H * 3); hillPath.closePath();
    blades = [];
    for (x = -W * 0.3; x <= W * 1.3; x += 1.2 + r() * 2.2) {
      var y = LD.hillY(x), dd = Math.abs(x - L.X0) / L.rW;
      var hh = (1.5 + r() * r() * 7) * (dd < 1.7 ? 0.7 : 1);
      blades.push(x, y + 1, x + (r() - 0.45) * 3.5, y - hh);
    }
    /* 丘の大きなむら */
    patches = [];
    for (i = 0; i < 9; i++) patches.push({ x: L.X0 + (r() - 0.5) * W * 1.3, y: L.groundY + r() * H * 0.35, r: W * (0.08 + r() * 0.12), d: r() < 0.55 });
    /* 木：天文台の右うしろに針葉樹、左に広葉樹 */
    var R = L.rW;
    trees = [
      /* 左から順に描く（ふちの光が、となりの木の上に出ないように） */
      placeTree(L.X0 + R * 1.72, R * 1.5, R * 0.3, 'c', 23),
      placeTree(L.X0 + R * 2.05, R * 2.5, R * 0.42, 'c', 21),
      placeTree(L.X0 + R * 2.75, R * 1.85, R * 0.36, 'c', 22),
      placeTree(L.X0 - R * 2.9, R * 1.75, R * 0.95, 'b', 24)
    ];
    /* 小道：ドアから左下へ（遠いほど細い） */
    var dx = L.X0 - R * 0.42, dy = L.groundY + R * 0.01;
    path = { x0: dx, y0: dy, c1x: dx - R * 0.5, c1y: dy + R * 0.55, c2x: L.X0 - W * 0.1, c2y: dy + H * 0.1, x1: L.X0 - W * 0.42, y1: V.H * 1.12 };
    /* 小道の足もとの赤い灯り（夜の観測のじゃまにならない暗い赤） */
    foot = [];
    [0.16, 0.34, 0.56].forEach(function (t, j) {
      var p = bez(path, t), w = pathW(t);
      foot.push({ x: p.x + (j % 2 ? 1 : -1) * w * 0.62, y: p.y, s: 0.6 + t * 1.4 });
    });
    /* ススキ（手前のすみ） */
    susuki = [];
    var sr = U.rng(31), base = Math.max(W, H);
    function clump(cx, cnt, hgt, lean) {
      for (var j = 0; j < cnt; j++) {
        var hh2 = hgt * (0.65 + 0.45 * sr());
        susuki.push({ x: cx + (sr() - 0.5) * base * 0.06, h: hh2, lean: lean + (sr() - 0.5) * 0.35, ph: sr() * 10, plume: sr() < 0.85, w: 1.1 + sr() * 1.2 });
      }
    }
    clump(W * 0.04, 10, H * 0.3, 0.18);
    clump(W * 0.97, 8, H * 0.26, -0.15);
    if (!L.land) clump(W * 0.5, 3, H * 0.14, 0.05);
  };
  /* ---------- ほかのモジュールから使う（さわった所の判定） ---------- */
  LD.trees = function () { return trees; };
  /* 層1の点が、どの木の上か（なければ -1） */
  LD.treeAt = function (x, y) {
    for (var i = trees.length - 1; i >= 0; i--) {
      var T = trees[i], top = T.by - T.h * 1.02, u = (y - top) / (T.h * 1.02);
      if (u < 0 || u > 1) continue;
      var half = T.type === 'b' ? (u < 0.62 ? T.w * 1.0 : T.w * 0.25) : T.w * (0.15 + 0.95 * u);
      if (Math.abs(x - T.x) < half + 6) return i;
    }
    return -1;
  };
  /* 層1の点と小道の近さ（1 で小道のふち） */
  LD.pathDist = function (x, y) {
    if (!path) return 9;
    var best = 9;
    for (var i = 0; i <= 24; i++) {
      var t = i / 24, q = bez(path, t), w = pathW(t) * 1.3;
      var dx = (x - q.x) / w, dy = (y - q.y) / (w * 0.45 + 8);
      best = Math.min(best, Math.sqrt(dx * dx + dy * dy));
    }
    return best;
  };
  /* ススキ（層1.35）：さわった所の近くをゆらす。ゆらした本数を返す */
  LD.pokeSusuki = function (x, y, k) {
    var n = 0, bottom = V.H * 1.05;
    for (var i = 0; i < susuki.length; i++) {
      var s = susuki[i], tx = s.x + Math.sin(s.lean) * s.h, ty = bottom - Math.cos(s.lean) * s.h;
      var d = Math.min(Math.abs(x - s.x), Math.abs(x - tx));
      if (d < V.W * 0.035 && y > ty - 24) { s.kick = (s.kick || 0) + (k || 1) * (x < tx ? 0.5 : -0.5); n++; }
    }
    return n;
  };
  LD.susukiTips = function () {
    var out = [], bottom = V.H * 1.05;
    for (var i = 0; i < susuki.length; i++) { var s = susuki[i]; if (s.plume) out.push({ x: s.x + Math.sin(s.lean) * s.h, y: bottom - Math.cos(s.lean) * s.h }); }
    return out;
  };
  LD.updateSusuki = function (dt) {
    for (var i = 0; i < susuki.length; i++) {
      var s = susuki[i];
      if (!s.kick && !s.kv) continue;
      /* ばねのようにゆれて、もどる */
      s.kv = (s.kv || 0) + (-s.kick * 14 - (s.kv || 0) * 2.2) * dt;
      s.kick += s.kv * dt;
      if (Math.abs(s.kick) < 0.002 && Math.abs(s.kv) < 0.01) { s.kick = 0; s.kv = 0; }
    }
  };

  function placeTree(x, h, w, type, seed) {
    var T = treeMask(type, h, w, seed);
    T.x = x; T.h = h; T.w = w; T.by = LD.hillY(x) + 3; T.type = type;
    return T;
  }
  function bez(P, t) {
    var u = 1 - t;
    return {
      x: u * u * u * P.x0 + 3 * u * u * t * P.c1x + 3 * u * t * t * P.c2x + t * t * t * P.x1,
      y: u * u * u * P.y0 + 3 * u * u * t * P.c1y + 3 * u * t * t * P.c2y + t * t * t * P.y1
    };
  }
  function pathW(t) { return L.rW * 0.11 + V.W * 0.11 * Math.pow(t, 1.8); }

  LD.colors = function (p) {
    return { dark: U.keyed(KDARK, p.S, true), ht: U.keyed(KHT, p.S, true), hb: U.keyed(KHB, p.S, true), tree: U.keyed(KTREE, p.S, true) };
  };
  /* 丘と同じぬり（手前のふくらみにも使う） */
  LD.hillFill = function (ctx, C) {
    var gy = L.groundY;
    var gr = ctx.createLinearGradient(0, gy - 10, 0, V.H * 1.1);
    gr.addColorStop(0, U.css(C.ht)); gr.addColorStop(0.3, U.css(U.mix3(C.ht, C.hb, 0.55))); gr.addColorStop(1, U.css(C.hb));
    return gr;
  };
  /* 草の模様を、形 shape（Path2D）の中に重ねる */
  LD.grassTex = function (ctx, S, shape) {
    if (!grassPat) grassPat = ctx.createPattern(grassCv, 'repeat');
    ctx.save();
    ctx.clip(shape);
    ctx.globalAlpha = 1 - 0.55 * U.sstep(0.4, 1, S);
    var s = 0.5 + 0.5 / Math.max(1, V.dpr);
    ctx.scale(s, s);
    ctx.fillStyle = grassPat; ctx.fillRect(-V.W / s, 0, V.W * 3 / s, V.H * 3 / s);
    ctx.restore();
  };

  /* 遠くの山・町の灯り・近い丘 */
  LD.drawFar = function (ctx, p, t) {
    var C = LD.colors(p), W = V.W;
    for (var k = 0; k < ridges.length; k++) {
      var R = ridges[k];
      cam.layer(ctx, R.p);
      var top = U.mix3(p.hor, C.dark, R.mix), botc = U.mix3(U.mix3(p.hor, p.low, 0.4), C.dark, R.mix * 0.72);
      var gr = ctx.createLinearGradient(0, R.top, 0, R.base + 30);
      gr.addColorStop(0, U.css(top)); gr.addColorStop(0.7, U.css(U.mix3(top, botc, 0.6))); gr.addColorStop(1, U.css(botc));
      ctx.fillStyle = gr;
      ctx.beginPath();
      var P = R.pts;
      ctx.moveTo(P[0], P[1]);
      for (var i = 2; i < P.length; i += 2) ctx.lineTo(P[i], P[i + 1]);
      ctx.lineTo(P[P.length - 2], V.H * 3); ctx.lineTo(P[0], V.H * 3); ctx.closePath();
      ctx.fill();
      if (p.glowI > 0.05 && k < 2) {
        var gx = SKY.glowX(), sg = ctx.createRadialGradient(gx, R.base, 0, gx, R.base, W * 0.5);
        sg.addColorStop(0, U.css(p.glow, 0.28 * p.glowI * (1 - k * 0.5)));
        sg.addColorStop(1, U.css(p.glow, 0));
        ctx.fillStyle = sg; ctx.fill();
      }
      if (k === 1) drawTown(ctx, p, t);
    }
  };

  function drawTown(ctx, p, t) {
    var S = p.S;
    if (S < 0.28) return;
    cam.layer(ctx, 0.15);
    for (var i = 0; i < town.length; i++) {
      var q = town[i], a = U.sat((S - q.on) / 0.06);
      if (a <= 0) continue;
      a *= 0.75 + 0.25 * Math.sin(t * 2.3 + q.ph) * Math.sin(t * 5.1 + q.ph * 2);
      ctx.fillStyle = 'rgba(' + q.c + ',' + (a * 0.9).toFixed(3) + ')';
      ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s);
      if (q.s > 1.7) {
        ctx.fillStyle = 'rgba(' + q.c + ',' + (a * 0.12).toFixed(3) + ')';
        ctx.fillRect(q.x - q.s * 1.5, q.y - q.s * 1.5, q.s * 3, q.s * 3);
      }
    }
  }

  /* 手前の丘（天文台が立つ丘）と、そのうしろの木 */
  LD.drawHill = function (ctx, p, t) {
    var C = LD.colors(p), S = p.S, i;
    cam.layer(ctx, 1);
    var key = Math.round(S * 150);
    for (i = 0; i < trees.length; i++) drawTree(ctx, trees[i], C, p, t, key);
    ctx.fillStyle = LD.hillFill(ctx, C);
    ctx.fill(hillPath);
    /* 大きなむら（草の濃いところ・うすいところ） */
    ctx.save(); ctx.clip(hillPath);
    for (i = 0; i < patches.length; i++) {
      var q = patches[i], pg = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r);
      pg.addColorStop(0, q.d ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,220,0.05)'); pg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg; ctx.fillRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2);
    }
    drawPath(ctx, p, C);
    ctx.restore();
    LD.grassTex(ctx, S, hillPath);
    /* ふちの草：空を背に細かく */
    ctx.strokeStyle = U.css(C.ht); ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (i = 0; i < blades.length; i += 4) { ctx.moveTo(blades[i], blades[i + 1]); ctx.lineTo(blades[i + 2], blades[i + 3]); }
    ctx.stroke();
    /* 夕日側（右）のふちの穂先が少し光る */
    if (p.glowI > 0.1) {
      ctx.strokeStyle = U.css(U.mix3(C.ht, p.glow, 0.6), 0.4 * p.glowI);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (i = 0; i < blades.length; i += 4) {
        if (blades[i] < L.X0 + L.rW * 1.3) continue;
        ctx.moveTo(blades[i + 2] - 0.6, blades[i + 3] + 2); ctx.lineTo(blades[i + 2], blades[i + 3]);
      }
      ctx.stroke();
    }
    drawFootLights(ctx, p, t);
  };

  function drawPath(ctx, p, C) {
    var S = p.S, P = path;
    var dirt = U.mix3(U.mix3(C.ht, [0.42, 0.38, 0.32], 0.35 * (1 - S * 0.7)), p.low, 0.05);
    function band(k, a) {
      ctx.beginPath();
      var N = 28, i, q, w, l = [], rr = [];
      for (i = 0; i <= N; i++) {
        var t = i / N; q = bez(P, t); var q2 = bez(P, Math.min(1, t + 0.01)), q1 = bez(P, Math.max(0, t - 0.01));
        var tx = q2.x - q1.x, ty = q2.y - q1.y, tl = Math.sqrt(tx * tx + ty * ty) || 1;
        w = pathW(t) * k;
        l.push([q.x - ty / tl * w, q.y + tx / tl * w * 0.25]); rr.push([q.x + ty / tl * w, q.y - tx / tl * w * 0.25]);
      }
      ctx.moveTo(l[0][0], l[0][1]);
      for (i = 1; i < l.length; i++) ctx.lineTo(l[i][0], l[i][1]);
      for (i = rr.length - 1; i >= 0; i--) ctx.lineTo(rr[i][0], rr[i][1]);
      ctx.closePath();
      ctx.fillStyle = U.css(dirt, a); ctx.fill();
    }
    band(1.2, 0.12); band(0.95, 0.16); band(0.65, 0.16);
    /* わだち（少し暗い2本の線） */
    ctx.strokeStyle = 'rgba(0,0,0,0.07)';
    for (var s = -1; s <= 1; s += 2) {
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (var i = 0; i <= 20; i++) {
        var t = 0.1 + i / 20 * 0.9, q = bez(P, t), w = pathW(t) * 0.42 * s;
        ctx[i ? 'lineTo' : 'moveTo'](q.x + w, q.y);
      }
      ctx.stroke();
    }
  }

  function drawFootLights(ctx, p, t) {
    var a = U.sstep(0.55, 0.75, p.S);
    if (a < 0.01) return;
    for (var i = 0; i < foot.length; i++) {
      var f = foot[i], r = 1.1 * f.s;
      ctx.fillStyle = 'rgba(20,18,18,1)'; ctx.fillRect(f.x - r * 0.7, f.y - r * 2.6, r * 1.4, r * 2.6);
      var gr = ctx.createRadialGradient(f.x, f.y - r * 2.2, 0, f.x, f.y - r * 2.2, r * 5);
      gr.addColorStop(0, 'rgba(255,90,70,' + (0.8 * a).toFixed(3) + ')'); gr.addColorStop(0.14, 'rgba(255,50,40,' + (0.22 * a).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,40,30,0)');
      ctx.fillStyle = gr; ctx.fillRect(f.x - r * 5, f.y - r * 7.2, r * 10, r * 10);
      /* 地面にうっすら */
      ctx.save(); ctx.translate(f.x, f.y); ctx.scale(1, 0.3);
      var g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 9);
      g2.addColorStop(0, 'rgba(255,50,40,' + (0.12 * a).toFixed(3) + ')'); g2.addColorStop(1, 'rgba(255,40,30,0)');
      ctx.fillStyle = g2; ctx.fillRect(-r * 9, -r * 9, r * 18, r * 18);
      ctx.restore();
    }
  }

  function drawTree(ctx, T, C, p, t, key) {
    if (T.key !== key) {
      tint(T.body, T.tb, U.css(C.tree));
      tint(T.rim, T.tr, U.css(U.mix3(C.tree, p.glow, 0.45 + 0.2 * (1 - p.S))));
      T.key = key;
    }
    var sw = Math.sin(t * 0.7 + T.x * 0.01) * 0.012 + Math.sin(t * 1.9 + T.x) * 0.004;
    var w = T.cw / T.q, h = T.ch / T.q;
    ctx.save();
    ctx.translate(T.x, T.by);
    ctx.transform(1, 0, sw, 1, 0, 0);   /* 風でわずかにゆれる */
    ctx.drawImage(T.tb, -w / 2, -h + 2, w, h);
    if (p.glowI > 0.08) { ctx.globalAlpha = U.sat(p.glowI * 0.8); ctx.drawImage(T.tr, -w / 2, -h + 2, w, h); ctx.globalAlpha = 1; }
    ctx.restore();
  }

  /* 手前のススキ：夕方は穂が光り、夜は影になる */
  LD.drawFore = function (ctx, p, t) {
    var S = p.S, C = LD.colors(p);
    cam.layer(ctx, 1.35);
    var H = V.H, stem = U.mix3(C.hb, [0.08, 0.08, 0.06], 0.3);
    var plumeC = U.mix3(U.mix3([0.9, 0.8, 0.64], p.glow, 0.45), C.ht, U.sstep(0.15, 0.7, S) * 0.85);
    var bottom = H * 1.05;
    ctx.lineCap = 'round';
    for (var i = 0; i < susuki.length; i++) {
      var s = susuki[i];
      var w = Math.sin(t * 0.9 + s.ph) * 0.06 + Math.sin(t * 2.1 + s.ph * 1.7) * 0.025;
      var lean = s.lean + w + U.clamp(s.kick || 0, -0.6, 0.6);
      var tx = s.x + Math.sin(lean) * s.h, ty = bottom - Math.cos(lean) * s.h;
      var cx = s.x + Math.sin(lean * 0.4) * s.h * 0.5, cy = bottom - s.h * 0.55;
      ctx.strokeStyle = U.css(stem); ctx.lineWidth = s.w;
      ctx.beginPath(); ctx.moveTo(s.x, bottom); ctx.quadraticCurveTo(cx, cy, tx, ty); ctx.stroke();
      /* 葉：根もとから弓なりに */
      ctx.lineWidth = s.w * 1.4;
      var sd = lean > 0 ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(s.x, bottom);
      ctx.quadraticCurveTo(s.x + sd * s.h * 0.2, bottom - s.h * 0.5, s.x + sd * s.h * 0.36, bottom - s.h * 0.22 + w * 30);
      ctx.stroke();
      if (!s.plume) continue;
      /* 穂：先から垂れる細い毛（夕日をうけて光る） */
      ctx.strokeStyle = U.css(plumeC, 0.6); ctx.lineWidth = 0.9;
      ctx.beginPath();
      var dx = Math.sin(lean), dy = -Math.cos(lean), L2 = s.h * 0.24;
      for (var j = 0; j < 14; j++) {
        var u = j / 13, bx = tx - dx * L2 * u, by = ty - dy * L2 * u;
        var side = (j % 2 ? 1 : -1), fl = L2 * (0.4 + 0.3 * Math.sin(j * 2.3 + s.ph)) * (1 - u * 0.3);
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + side * fl * 0.3 + dx * fl * 0.2, by + fl * 0.12, bx + side * fl * 0.42 + w * 40, by + fl * 0.8);
      }
      ctx.stroke();
    }
  };
})(window);
