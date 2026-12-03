/* はしご車の放水 — 広場のまわり（遠くの街と山・消防署・ホース乾燥塔・訓練塔・木・街灯） */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U, cam = HS.cam, V = HS.view, SK = HS.sky;
  var CT = HS.city = {};
  var o = {}, o2 = {}, o3 = {}, o4 = {};

  var far = [], trees = [], treeSpr = [], treeKey = '', lamps = [], ridgeNoise = U.makeNoise(5);
  CT.lamps = lamps;
  CT.trees = trees;

  CT.init = function (seed) {
    var r = U.rng(seed), x;
    /* 遠くの街：600m 先のビル */
    far.length = 0;
    for (x = -900; x < 1500;) {
      var w = r.range(18, 55), h = r.range(10, 34) + (r() < 0.18 ? r.range(20, 45) : 0);
      far.push({ x0: x, x1: x + w, h: h, z: r.range(520, 700), tone: r.range(-0.04, 0.05), win: r() });
      x += w + r.range(-4, 14);
    }
    far.sort(function (a, b) { return b.z - a.z; });
    /* 広場のおくの並木（ケヤキ） */
    trees.length = 0;
    for (x = -66; x < 84; x += r.range(7.5, 10.5)) {
      if (x > 22 && x < 36) continue;                       /* 訓練塔の前はあける */
      trees.push({ x: x + r.range(-1, 1), z: r.range(50, 55), h: r.range(8.5, 12), k: Math.floor(r() * 3), fl: r() < 0.5 });
    }
    trees.sort(function (a, b) { return b.z - a.z; });
    /* 街灯 */
    lamps.length = 0;
    lamps.push({ x: -29, z: 17 }, { x: 15, z: 44 }, { x: 39, z: 28 }, { x: -2, z: 47 });
    treeKey = '';
  };

  /* ---------- 木の絵 ----------
     樹冠は小さな葉のかたまりの集まり（ノイズで細かい凹凸）。光は左うしろ上から。
     形と日なたの2枚のアルファの絵を作っておき、時間帯の色で塗りなおす。幹と枝は毎回描く。 */
  var TW_ = 300, TH_ = 266, NF = 230 / 300;   /* NF：ノイズの細かさを絵の大きさにあわせる */
  function bakeTreeMasks(k) {
    var w = TW_, h = TH_, r = U.rng(101 + k * 37), n = U.makeNoise(300 + k), i;
    var cl = [], nc = 9 + k * 2;
    for (i = 0; i < nc; i++) {
      var a = r() * U.TAU, rr = Math.sqrt(r()) * 0.33;
      cl.push({ x: w * (0.5 + Math.cos(a) * rr * 1.1), y: h * (0.5 + Math.sin(a) * rr * 0.75 - 0.02), r: w * r.range(0.14, 0.22) });
    }
    cl.push({ x: w * 0.5, y: h * 0.42, r: w * 0.26 });
    var A = new Float32Array(w * h), B = new Float32Array(w * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        /* かたまりの法線を、近いものほど重くまぜる（境目が割れ目に見えないように）。
           2つのかたまりの境目は、少し影になる */
        var best = -9, sec = -9, nx = 0, ny = 0, ws = 0;
        for (i = 0; i < cl.length; i++) {
          var q = cl[i], dx = (x - q.x) / q.r, dy = (y - q.y) / q.r, d = 1 - (dx * dx + dy * dy);
          if (d > best) { sec = best; best = d; } else if (d > sec) sec = d;
          if (d > -0.6) { var wgt = Math.exp(d * 9); nx += dx * wgt; ny += dy * wgt; ws += wgt; }
        }
        if (ws > 0) { nx /= ws; ny /= ws; }
        var crease = 0.78 + 0.22 * U.sstep(0, 0.22, best - sec);
        /* 葉のかたまり（数画素より大きく：縮めて描いてもざらつかない）と、ごく細かい葉 */
        var rx = x * 0.857 - y * 0.515, ry = x * 0.515 + y * 0.857;   /* 格子の向きが見えないよう回す */
        var fine = n(rx * 0.15 * NF * 1.53, ry * 0.15 * NF * 1.53) * 0.75 + n(ry * 0.4 * NF + 50, -rx * 0.4 * NF) * 0.25;
        var mid = n.fbm(x * 0.09 * NF, y * 0.09 * NF, 3);
        var dens = U.sstep(0.0, 0.16, best + mid * 0.35 + fine * 0.2 - 0.04);
        /* 球の法線の向きで明るさ（左上が明るい）＋ 葉のかたまりの陰 */
        var lit = U.sat(0.5 - nx * 0.38 - ny * 0.5 + fine * 0.5 + mid * 0.2);
        var outer = U.sstep(0.15, 0.9, 1 - best);
        lit = lit * (0.55 + 0.45 * outer) * U.sstep(h * 0.95, h * 0.35, y) * crease;
        A[y * w + x] = dens; B[y * w + x] = dens * U.sat(lit * 1.15);
      }
    }
    treeSpr[k] = { a: U.alphaCanvas(w, h, A), b: U.alphaCanvas(w, h, B), out: U.canvas(w, h) };
  }
  function tintTrees() {
    var dark = U.css(SK.lit([0.11, 0.22, 0.10], 0.2, -0.2, -0.8, 0.75));
    var lit = U.css(SK.lit([0.40, 0.60, 0.26], -0.4, 0.5, -0.75));
    for (var k = 0; k < 3; k++) U.tint2(treeSpr[k], dark, lit);
  }

  /* 箱（建物）：正面と見える横の面。cols: {front, side, top} の rgb */
  function box(ctx, x0, x1, y0, y1, z0, z1, base) {
    cam.P(x0, y0, z0, o); cam.P(x1, y1, z0, o2);
    ctx.fillStyle = SK.front(base);
    ctx.fillRect(o.x, o2.y, o2.x - o.x, o.y - o2.y);
    var sideX = cam.ex > x1 ? x1 : cam.ex < x0 ? x0 : null;
    if (sideX !== null) {
      cam.P(sideX, y0, z0, o); cam.P(sideX, y1, z0, o2); cam.P(sideX, y1, z1, o3); cam.P(sideX, y0, z1, o4);
      ctx.fillStyle = SK.litCss(base, sideX === x1 ? 1 : -1, 0, 0, 0.9);
      ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o2.x, o2.y); ctx.lineTo(o3.x, o3.y); ctx.lineTo(o4.x, o4.y); ctx.closePath(); ctx.fill();
    }
  }

  /* 遠くの山と街（空気のかすみで空の色に近い） */
  function drawFar(ctx) {
    cam.screen(ctx);
    var hz = SK.haze, i;
    /* 山の稜線 */
    ctx.fillStyle = U.css(U.mix3(SK.lit([0.42, 0.50, 0.58], 0, 0, -1), hz, 0.78));
    ctx.beginPath(); ctx.moveTo(-10, cam.oy + 2);
    var n = ridgeNoise;
    for (var sx = -10; sx <= V.W + 20; sx += 20) {
      var u = cam.sx2u(sx), v = 0.028 + 0.03 * Math.max(0, n.fbm(u * 2.2 + 3, 0.5, 3)) + 0.012 * Math.sin(u * 3 + 1);
      ctx.lineTo(sx, cam.oy - cam.f * v * cam.my);
    }
    ctx.lineTo(V.W + 20, cam.oy + 2); ctx.closePath(); ctx.fill();
    /* ビル */
    for (i = 0; i < far.length; i++) {
      var b = far[i];
      cam.P(b.x0, 0, b.z, o); cam.P(b.x1, b.h, b.z, o2);
      if (o2.x < -4 || o.x > V.W + 4) continue;
      var c = U.mix3(SK.lit([0.62 + b.tone, 0.64 + b.tone, 0.66 + b.tone], 0, 0, -1), hz, 0.62);
      ctx.fillStyle = U.css(c);
      ctx.fillRect(o.x, Math.min(o.y, o2.y), o2.x - o.x + 0.6, Math.abs(o.y - o2.y));
      /* 夕方は窓の灯りが少しずつ */
      if (SK.night > 0.05 && b.win > 0.35) {
        ctx.fillStyle = U.css([1, 0.82, 0.55], 0.35 * SK.night * b.win);
        var wy = Math.min(o.y, o2.y) + 2, hh = Math.abs(o.y - o2.y) - 3;
        for (var k = 0; k < 3; k++) ctx.fillRect(o.x + (o2.x - o.x) * (0.2 + k * 0.25), wy + hh * ((k * 0.37 + b.win) % 0.8), 1.2, 1.2);
      }
    }
  }

  /* 消防署（3階建て、車庫が4つ）とホース乾燥塔 */
  var ST = { x0: -46, x1: -13, z0: 70, z1: 86, h: 12.6 };
  function drawStation(ctx, t) {
    var wall = [0.86, 0.84, 0.80], i;
    cam.screen(ctx);
    box(ctx, ST.x0, ST.x1, 0, ST.h, ST.z0, ST.z1, wall);
    /* ホース乾燥塔 */
    box(ctx, ST.x0 - 5.5, ST.x0 - 1.0, 0, 23.5, ST.z0 + 1.5, ST.z0 + 5.5, [0.80, 0.78, 0.74]);
    cam.plane(ctx, ST.z0 + 1.5);
    ctx.fillStyle = SK.front([0.42, 0.42, 0.44], 0.8);
    for (i = 0; i < 9; i++) ctx.fillRect(ST.x0 - 4.6, 13.5 + i * 0.95, 2.7, 0.35);
    ctx.fillStyle = SK.front([0.70, 0.12, 0.12]);
    ctx.fillRect(ST.x0 - 5.7, 23.3, 4.9, 0.5);
    cam.plane(ctx, ST.z0);
    /* 屋上の手すり、階の帯 */
    ctx.fillStyle = SK.front([0.74, 0.73, 0.70], 0.9);
    ctx.fillRect(ST.x0, ST.h - 0.35, ST.x1 - ST.x0, 0.35);
    ctx.fillRect(ST.x0, 4.9, ST.x1 - ST.x0, 0.35);
    ctx.fillRect(ST.x0, 8.75, ST.x1 - ST.x0, 0.3);
    /* 上の階の窓（空が映る） */
    var glass = U.mix3(SK.cols[2], [0.25, 0.32, 0.40], 0.55), lit = [1.0, 0.84, 0.55];
    for (var fl = 0; fl < 2; fl++) {
      var wy = 5.9 + fl * 3.6;
      for (i = 0; i < 9; i++) {
        var wx = ST.x0 + 1.2 + i * 3.55;
        var on = SK.night > 0.15 && U.hash2(i, fl + 7) < 0.6;
        ctx.fillStyle = on ? U.css(U.mix3(glass, lit, U.sat(SK.night * 1.4))) : U.css(glass);
        ctx.fillRect(wx, wy, 2.6, 1.9);
        ctx.fillStyle = SK.front([0.55, 0.56, 0.58]);
        ctx.fillRect(wx + 1.27, wy, 0.06, 1.9);
      }
    }
    /* 車庫：赤い枠、開いたシャッターの中は暗い。1つにはポンプ車の顔が見える */
    for (i = 0; i < 4; i++) {
      var bx = ST.x0 + 2.2 + i * 7.6;
      ctx.fillStyle = SK.front([0.10, 0.10, 0.12]);
      ctx.fillRect(bx, 0, 6.2, 4.3);
      ctx.fillStyle = SK.front([0.62, 0.62, 0.64]);
      ctx.fillRect(bx, 3.75, 6.2, 0.55);
      ctx.fillStyle = SK.front([0.25, 0.25, 0.27]);
      for (var s = 0; s < 4; s++) ctx.fillRect(bx, 3.8 + s * 0.13, 6.2, 0.03);
      if (i === 1 || i === 3) {
        ctx.fillStyle = U.css(U.mul3([0.70, 0.08, 0.08], U.mix3(SK.amb, [0.5, 0.5, 0.5], 0.3)));
        ctx.fillRect(bx + 1.0, 0.35, 4.2, 2.9);
        ctx.fillStyle = 'rgba(20,24,30,0.85)';
        ctx.fillRect(bx + 1.25, 1.95, 3.7, 1.05);
        ctx.fillStyle = 'rgba(230,230,220,0.6)';
        ctx.fillRect(bx + 1.2, 0.85, 0.5, 0.25); ctx.fillRect(bx + 4.5, 0.85, 0.5, 0.25);
      }
      ctx.fillStyle = SK.front([0.78, 0.10, 0.10]);
      ctx.fillRect(bx - 0.35, 0, 0.35, 4.6); ctx.fillRect(bx + 6.2, 0, 0.35, 4.6);
      ctx.fillRect(bx - 0.35, 4.3, 6.9, 0.3);
    }
    /* 赤色灯（車庫の上） */
    ctx.fillStyle = U.css([1, 0.25, 0.2], 0.6 + 0.4 * SK.night);
    ctx.beginPath(); ctx.arc(ST.x1 - 2.2, 5.6, 0.3, 0, U.TAU); ctx.fill();
  }

  /* 訓練塔（6階、窓の開口とベランダ） */
  var TW = { x0: 25, x1: 33, z0: 64, z1: 71, h: 21.5 };
  function drawTower(ctx) {
    var wall = [0.78, 0.77, 0.74], i;
    cam.screen(ctx);
    box(ctx, TW.x0, TW.x1, 0, TW.h, TW.z0, TW.z1, wall);
    cam.plane(ctx, TW.z0);
    for (i = 0; i < 6; i++) {
      var y = 0.9 + i * 3.4;
      ctx.fillStyle = SK.front([0.18, 0.18, 0.2]);
      ctx.fillRect(TW.x0 + 1.0, y, 2.3, 2.1);
      ctx.fillRect(TW.x0 + 4.7, y, 2.3, 2.1);
      if (i > 0) {
        /* ベランダの手すり */
        ctx.fillStyle = SK.front([0.62, 0.62, 0.62]);
        ctx.fillRect(TW.x0 + 0.6, y - 0.15, 3.1, 0.12);
        ctx.fillRect(TW.x0 + 0.6, y + 0.85, 3.1, 0.08);
        for (var k = 0; k < 7; k++) ctx.fillRect(TW.x0 + 0.65 + k * 0.5, y - 0.15, 0.05, 1.05);
      }
    }
    ctx.fillStyle = SK.front([0.66, 0.65, 0.62]);
    ctx.fillRect(TW.x0 - 0.2, TW.h - 0.4, TW.x1 - TW.x0 + 0.4, 0.4);
    /* 屋上のアンテナ */
    ctx.fillStyle = SK.front([0.45, 0.45, 0.47]);
    ctx.fillRect(TW.x1 - 1.6, TW.h, 0.12, 3.2);
  }

  /* 奥のへい（生け垣） */
  function drawHedge(ctx) {
    cam.screen(ctx);
    cam.P(-120, 0, 57, o); cam.P(160, 1.8, 57, o2);
    ctx.fillStyle = SK.front([0.20, 0.34, 0.18], 0.85);
    ctx.fillRect(o.x, o2.y, o2.x - o.x, o.y - o2.y);
    ctx.fillStyle = SK.front([0.30, 0.46, 0.24]);
    ctx.fillRect(o.x, o2.y, o2.x - o.x, (o.y - o2.y) * 0.25);
  }

  function drawTrees(ctx) {
    if (!treeSpr[0]) for (var k = 0; k < 3; k++) bakeTreeMasks(k);
    var key = Math.round(SK.elDeg * 2);
    if (key !== treeKey) { treeKey = key; tintTrees(); }
    var trunk = SK.front([0.30, 0.26, 0.22], 0.75), branch = SK.front([0.26, 0.22, 0.19], 0.6);
    for (var i = 0; i < trees.length; i++) {
      var tr = trees[i];
      cam.P(tr.x, 0, tr.z, o);
      var s = o.s, cw = tr.h * 1.05 * s, ch = cw * TH_ / TW_;
      if (o.x + cw < 0 || o.x - cw > V.W) continue;
      /* 幹と枝（地面からの高さで描くので、映りこみでもそのまま） */
      cam.plane(ctx, tr.z);
      ctx.fillStyle = trunk;
      ctx.beginPath(); ctx.moveTo(tr.x - 0.22, 0); ctx.lineTo(tr.x - 0.13, tr.h * 0.42); ctx.lineTo(tr.x + 0.13, tr.h * 0.42); ctx.lineTo(tr.x + 0.22, 0); ctx.fill();
      ctx.strokeStyle = branch; ctx.lineWidth = 0.12;
      ctx.beginPath();
      ctx.moveTo(tr.x, tr.h * 0.38); ctx.lineTo(tr.x - tr.h * 0.18, tr.h * 0.66);
      ctx.moveTo(tr.x, tr.h * 0.4); ctx.lineTo(tr.x + tr.h * 0.16, tr.h * 0.7);
      ctx.moveTo(tr.x, tr.h * 0.42); ctx.lineTo(tr.x + 0.05, tr.h * 0.75);
      ctx.stroke();
      /* 樹冠 */
      cam.screen(ctx);
      var cy = cam.P(tr.x, tr.h * 0.66, tr.z, o2).y, spr = treeSpr[tr.k].out;
      ctx.save(); ctx.translate(o.x, cy);
      ctx.scale(tr.fl ? -1 : 1, cam.my < 0 ? -1 : 1);
      ctx.drawImage(spr, -cw * 0.5, -ch * 0.55, cw, ch);
      ctx.restore();
    }
  }

  /* 背景（奥から）：遠くの山と街・消防署・訓練塔・生け垣。木は地面のあと */
  CT.drawFar = function (ctx) {
    drawFar(ctx);
    drawStation(ctx);
    drawTower(ctx);
    drawHedge(ctx);
  };
  CT.drawFarMirror = CT.drawFar;
  CT.drawTrees = function (ctx) { drawTrees(ctx); };

  /* 街灯：zMin..zMax のものだけ描く（手前と奥で分ける） */
  CT.drawLamps = function (ctx, zMin, zMax) {
    for (var i = 0; i < lamps.length; i++) {
      var L = lamps[i];
      if (L.z < zMin || L.z >= zMax) continue;
      cam.plane(ctx, L.z);
      ctx.fillStyle = SK.front([0.30, 0.31, 0.33]);
      ctx.fillRect(L.x - 0.07, 0, 0.14, 4.6);
      ctx.fillRect(L.x - 0.11, 0, 0.22, 0.5);
      ctx.fillRect(L.x - 0.07, 4.5, 0.75, 0.09);
      ctx.fillStyle = SK.front([0.25, 0.26, 0.28]);
      ctx.fillRect(L.x + 0.35, 4.32, 0.5, 0.2);
      var on = SK.night;
      ctx.fillStyle = U.css(U.mix3([0.85, 0.86, 0.84], [1.0, 0.92, 0.7], on));
      ctx.fillRect(L.x + 0.38, 4.27, 0.44, 0.06);
    }
  };
  /* 夜の灯り（加算で光らせる） */
  CT.drawLampGlow = function (ctx) {
    var on = SK.night;
    if (on < 0.03) return;
    cam.screen(ctx);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < lamps.length; i++) {
      var L = lamps[i];
      cam.P(L.x + 0.6, 4.28, L.z, o);
      var r = 2.6 * o.s;
      var gr = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
      gr.addColorStop(0, 'rgba(255,220,160,' + (0.55 * on).toFixed(3) + ')');
      gr.addColorStop(0.25, 'rgba(255,190,120,' + (0.18 * on).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,170,100,0)');
      ctx.fillStyle = gr; ctx.fillRect(o.x - r, o.y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  CT.ST = ST; CT.TW = TW;
})(window);
