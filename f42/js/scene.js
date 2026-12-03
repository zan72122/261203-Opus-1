/* ジェットコースター — まわりの景色（空・雲・遠くの丘と森・観覧車・地面・道・木・駅・柵・待っている人） */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, cam = JC.cam;
  var SC = JC.scene = {};
  var NEAR = 0.4;

  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  var pa = { x: 0, y: 0, d: 0 }, pb = { x: 0, y: 0, d: 0 };

  /* ---------- 世界の多角形を、カメラの前で切りとって描く ---------- */
  var cs = [], outp = [];
  for (var q = 0; q < 24; q++) { cs.push([0, 0, 0]); outp.push([0, 0, 0]); }
  function polyWorld(ctx, pts, fill) {
    var n = pts.length, i, m = 0;
    for (i = 0; i < n; i++) cam.toCam(pts[i][0], pts[i][1], pts[i][2], cs[i]);
    for (i = 0; i < n; i++) {
      var a = cs[i], b = cs[(i + 1) % n], ina = a[2] > NEAR, inb = b[2] > NEAR;
      if (ina) { var o = outp[m++]; o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; }
      if (ina !== inb) {
        var t = (NEAR - a[2]) / (b[2] - a[2]), o2 = outp[m++];
        o2[0] = a[0] + (b[0] - a[0]) * t; o2[1] = a[1] + (b[1] - a[1]) * t; o2[2] = NEAR;
      }
    }
    if (m < 3) return false;
    ctx.beginPath();
    for (i = 0; i < m; i++) {
      var p = outp[i], k = cam.f / p[2], x = cam.hx + p[0] * k, y = cam.hy - p[1] * k;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    return true;
  }
  SC.polyWorld = polyWorld;
  function lightK(n) { var D = JC.draw, d = n[0] * D.SUN[0] + n[1] * D.SUN[1] + n[2] * D.SUN[2]; return 0.6 + 0.4 * Math.max(0, d) + 0.1 * Math.max(0, n[1]); }
  var shadeCache = {};
  function shade(hex, k, fogT) {
    var key = hex + '|' + Math.round(k * 25) + '|' + Math.round(fogT * 12);
    var v = shadeCache[key];
    if (!v) v = shadeCache[key] = U.css(U.mix3(U.mul3(U.hex(hex), Math.round(k * 25) / 25), JC.draw.HAZE, Math.round(fogT * 12) / 12));
    return v;
  }
  SC.shade = shade;

  /* ---------- 凸な立体（面のリスト）：見える面だけ描く ---------- */
  function solid(faces) {
    for (var i = 0; i < faces.length; i++) {
      var f = faces[i], c = [0, 0, 0];
      for (var j = 0; j < f.pts.length; j++) { c[0] += f.pts[j][0]; c[1] += f.pts[j][1]; c[2] += f.pts[j][2]; }
      f.c = U.scl(c, 1 / f.pts.length);
      if (!f.n) f.n = U.norm(U.cross(U.sub(f.pts[1], f.pts[0]), U.sub(f.pts[2], f.pts[0])));
      f.k = lightK(f.n);
    }
    return faces;
  }
  function boxFaces(x0, x1, y0, y1, z0, z1, col, opt) {
    opt = opt || {};
    var F = [
      { pts: [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], n: [0, 1, 0], col: opt.top || col },
      { pts: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], n: [0, -1, 0], col: opt.bottom || col },
      { pts: [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], n: [0, 0, -1], col: opt.front || col },
      { pts: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], n: [0, 0, 1], col: opt.back || col },
      { pts: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], n: [-1, 0, 0], col: opt.left || col },
      { pts: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], n: [1, 0, 0], col: opt.right || col }
    ];
    return solid(F);
  }
  SC.drawSolid = function (ctx, S) {
    var d = S.dref, fogT = JC.draw.fogT(d);
    for (var i = 0; i < S.faces.length; i++) {
      var f = S.faces[i];
      var vx = cam.x - f.c[0], vy = cam.y - f.c[1], vz = cam.z - f.c[2];
      if (vx * f.n[0] + vy * f.n[1] + vz * f.n[2] <= 0) continue;
      polyWorld(ctx, f.pts, shade(f.col, f.n[1] < -0.5 ? 0.78 : f.k, fogT));
      if (f.deco) f.deco(ctx, fogT);
    }
  };

  /* ---------- 雲（起動時に数値で作る） ---------- */
  var clouds = [], cloudImgs = [];
  function bakeCloud(seed) {
    var W = 384, H = 160, c = canvas(W, H), x = c.getContext('2d'), n = U.makeNoise(seed), r = U.rng(seed);
    var img = x.createImageData(W, H), dd = img.data;
    var blobs = [];
    var nb = 5 + Math.floor(r() * 4);
    for (var i = 0; i < nb; i++) blobs.push([W * (0.18 + 0.64 * r()), H * (0.45 + 0.25 * r()), H * (0.16 + 0.2 * r())]);
    for (var yy = 0; yy < H; yy++) for (var xx = 0; xx < W; xx++) {
      var dens = 0;
      for (i = 0; i < blobs.length; i++) {
        var b = blobs[i], dx = (xx - b[0]) / (b[2] * 1.5), dy = (yy - b[1]) / b[2];
        dens = Math.max(dens, 1 - (dx * dx + dy * dy));
      }
      dens += 0.35 * n.fbm(xx / 38, yy / 38, 4) * U.sstep(-0.35, 0.15, dens) - 0.05;
      var ex = Math.min(xx, W - 1 - xx) / (W * 0.1), ey = Math.min(yy, H - 1 - yy) / (H * 0.14);
      dens -= 0.6 * (1 - U.sat(Math.min(ex, ey)));
      /* 底は平ら */
      var flat = U.sstep(H * 0.82, H * 0.7, yy);
      dens *= flat;
      var a = U.sstep(0.02, 0.32, dens);
      var shadeV = U.sstep(H * 0.85, H * 0.25, yy) * 0.55 + 0.45 + 0.15 * n.fbm(xx / 20 + 5, yy / 20, 3);
      var col = U.mix3([0.70, 0.76, 0.86], [1, 1, 1], U.clamp(shadeV, 0, 1));
      var o = (yy * W + xx) * 4;
      dd[o] = col[0] * 255; dd[o + 1] = col[1] * 255; dd[o + 2] = col[2] * 255; dd[o + 3] = a * 235;
    }
    x.putImageData(img, 0, 0);
    return c;
  }

  /* ---------- 木（起動時に作る絵） ---------- */
  var treeImgs = [];
  function bakeTree(seed, conifer) {
    var W = 160, H = 220, c = canvas(W, H), x = c.getContext('2d'), r = U.rng(seed);
    /* 幹 */
    x.fillStyle = '#5a4330'; x.fillRect(W * 0.47, H * 0.62, W * 0.07, H * 0.38);
    x.fillStyle = '#3e2e22'; x.fillRect(W * 0.51, H * 0.62, W * 0.03, H * 0.38);
    var greens = conifer ? ['#2f5a2e', '#3c6e36', '#4d8240', '#264a26'] : ['#3f7a32', '#4f8f3c', '#69a84a', '#2f5e28'];
    var n = conifer ? 60 : 90;
    for (var i = 0; i < n; i++) {
      var tt = r(), px, py, rad;
      if (conifer) { py = H * (0.08 + 0.72 * tt); var wdt = W * 0.06 + W * 0.36 * tt; px = W * 0.5 + (r() - 0.5) * wdt; rad = W * (0.05 + 0.05 * tt); }
      else { var ang = r() * U.TAU, rr = Math.sqrt(r()); px = W * 0.5 + Math.cos(ang) * rr * W * 0.36; py = H * 0.38 + Math.sin(ang) * rr * H * 0.27; rad = W * (0.07 + 0.07 * r()); }
      /* 左上が明るい */
      var lit = U.clamp(0.5 + (W * 0.5 - px) / W * 0.9 + (H * 0.4 - py) / H * 0.9 + (r() - 0.5) * 0.4, 0, 1);
      var col = lit > 0.72 ? greens[2] : lit > 0.45 ? greens[1] : lit > 0.22 ? greens[0] : greens[3];
      x.fillStyle = col; x.beginPath(); x.arc(px, py, rad, 0, U.TAU); x.fill();
    }
    /* 葉のつぶつぶ */
    var px0 = x.getImageData(0, 0, W, H).data;
    for (i = 0; i < 260; i++) {
      var a2 = r() * U.TAU, r2 = Math.sqrt(r());
      var qx = conifer ? W * 0.5 + (r() - 0.5) * W * 0.4 : W * 0.5 + Math.cos(a2) * r2 * W * 0.4, qy = conifer ? H * (0.1 + 0.7 * r()) : H * 0.38 + Math.sin(a2) * r2 * H * 0.3;
      if (px0[(Math.round(U.clamp(qy, 0, H - 1)) * W + Math.round(U.clamp(qx, 0, W - 1))) * 4 + 3] < 200) continue;
      x.fillStyle = r() < 0.5 ? 'rgba(140,190,90,0.5)' : 'rgba(20,50,20,0.45)';
      x.beginPath(); x.arc(qx, qy, 1.5 + r() * 2.5, 0, U.TAU); x.fill();
    }
    return c;
  }

  /* ---------- 配置 ---------- */
  var rx0s = 0, rx1s = 0, trees = [], patches = [], paths = [], stripes = [], people = [], stationSolids = [], poles = [], fences = [], wheel = null;
  SC.init = function () {
    var r = U.rng(4242), i;
    for (i = 0; i < 6; i++) cloudImgs.push(bakeCloud(77 + i * 13));
    for (i = 0; i < 9; i++) clouds.push({ az: -1.4 + i * 0.42 + r() * 0.2, el: 0.09 + r() * 0.22, w: 0.32 + r() * 0.3, img: cloudImgs[i % cloudImgs.length] });
    for (i = 0; i < 5; i++) treeImgs.push(bakeTree(900 + i * 31, i >= 3));
    var TR = JC.track, SX0 = TR.stationX[0] - 0.5, SX1 = TR.stationX[1] + 0.5, OX = SX0 + 52.5;
    /* 木：線路から離れたところ */
    function farFromTrack(x, z, m) {
      for (var j = 0; j < TR.N; j += 6) {
        var dx = TR.P[j * 3] - x, dz = TR.P[j * 3 + 2] - z;
        if (dx * dx + dz * dz < m * m) return false;
      }
      if (x > SX0 - 10 && x < SX1 + 10 && z > -16 && z < 14) return false;
      return true;
    }
    var tries = 0;
    while (trees.length < 70 && tries < 3000) {
      tries++;
      var zone = r(), x, z;
      if (zone < 0.62) { x = -230 + r() * 330; z = 56 + r() * 90; }
      else if (zone < 0.66) { x = -60 + r() * 60; z = 14 + r() * 10; }
      else if (zone < 0.83) { x = -270 + r() * 90; z = -70 + r() * 150; }
      else { x = 62 + r() * 90; z = -40 + r() * 120; }
      if (!farFromTrack(x, z, zone >= 0.62 && zone < 0.66 ? 6 : 9)) continue;
      var h = zone >= 0.62 && zone < 0.66 ? 4 + r() * 2 : 9 + r() * 7;
      trees.push({ x: x, z: z, h: h, img: treeImgs[Math.floor(r() * treeImgs.length)], flip: r() < 0.5 });
    }
    /* 芝生のまだら */
    for (i = 0; i < 70; i++) {
      var px = -220 + r() * 420, pz = -4 + r() * 160, rad = 6 + r() * 18, pts = [];
      for (var k = 0; k < 9; k++) { var an = k / 9 * U.TAU; pts.push([px + Math.cos(an) * rad * (0.7 + 0.5 * r()), 0, pz + Math.sin(an) * rad * 0.6 * (0.7 + 0.5 * r())]); }
      patches.push({ pts: pts, col: r() < 0.5 ? 'rgba(50,95,30,0.18)' : 'rgba(150,180,80,0.14)' });
    }
    /* 歩道（見物人の立つ道）と駅前の広場 */
    paths.push({ pts: [[-260, 0.01, -14], [300, 0.01, -14], [300, 0.01, -10.5], [-260, 0.01, -10.5]], col: '#c9bfa6', edge: true });
    paths.push({ pts: [[SX0 - 6, 0.01, -10.5], [SX1 + 6, 0.01, -10.5], [SX1 + 6, 0.01, -4], [SX0 - 6, 0.01, -4]], col: '#cfc6b2' });
    /* 芝刈りのしま */
    for (i = 0; i < 16; i++) {
      var z0 = -5 + i * 10;
      stripes.push([[-260, 0, z0], [300, 0, z0], [300, 0, z0 + 5], [-260, 0, z0 + 5]]);
    }
    paths.push({ pts: [[SX0 - 6, 0.012, 8], [SX1 + 6, 0.012, 8], [SX1 + 4, 0.012, 14], [SX0 - 4, 0.012, 14]], col: '#cfc6b2' });

    /* 駅 */
    var X0 = SX0, X1 = SX1, XM = (X0 + X1) / 2;
    stationSolids.push({ faces: boxFaces(X0, X1, 0, 1.25, 0.95, 6.6, '#bdb7ab', { top: '#d2ccc0' }), c: [XM, 0.6, 3.8] });
    stationSolids[0].faces[0].deco = function (ctx, fogT) {
      polyWorld(ctx, [[X0, 1.26, 0.95], [X1, 1.26, 0.95], [X1, 1.26, 1.2], [X0, 1.26, 1.2]], shade('#f2c230', 1, fogT));
    };
    /* 奥の壁（入口の窓） */
    var wall = { faces: boxFaces(X0, X1, 1.25, 5.0, 6.6, 7.0, '#e9dfc7'), c: [XM, 3, 6.8] };
    wall.faces[2].deco = function (ctx, fogT) {
      for (var w = 0; w < 4; w++) {
        var xa = X0 + 2.5 + w * 6, xb = xa + 3.2;
        polyWorld(ctx, [[xa, 1.25, 6.58], [xb, 1.25, 6.58], [xb, 3.6, 6.58], [xa, 3.6, 6.58]], shade('#3a3a40', 1, fogT));
      }
    };
    stationSolids.push(wall);
    /* 屋根（三角の屋根：凸の立体） */
    var rx0 = X0 - 1.5, rx1 = X1 + 1.5, rz0 = -3.8, rz1 = 7.8, ry0 = 5.0, ry1 = 5.5, ridge = 7.4, rzm = (rz0 + rz1) / 2;
    var roofFaces = solid([
      { pts: [[rx0, ry0, rz0], [rx1, ry0, rz0], [rx1, ry0, rz1], [rx0, ry0, rz1]], n: [0, -1, 0], col: '#d9d4c8' },
      { pts: [[rx0, ry0, rz0], [rx0, ry1, rz0], [rx1, ry1, rz0], [rx1, ry0, rz0]], n: [0, 0, -1], col: '#f4f2ea' },
      { pts: [[rx0, ry0, rz1], [rx1, ry0, rz1], [rx1, ry1, rz1], [rx0, ry1, rz1]], n: [0, 0, 1], col: '#f4f2ea' },
      { pts: [[rx0, ry1, rz0], [rx0, ridge, rzm], [rx1, ridge, rzm], [rx1, ry1, rz0]], col: '#2f7a72' },
      { pts: [[rx0, ry1, rz1], [rx1, ry1, rz1], [rx1, ridge, rzm], [rx0, ridge, rzm]], col: '#2f7a72' },
      { pts: [[rx0, ry0, rz0], [rx0, ry0, rz1], [rx0, ry1, rz1], [rx0, ridge, rzm], [rx0, ry1, rz0]], n: [-1, 0, 0], col: '#f4f2ea' },
      { pts: [[rx1, ry0, rz0], [rx1, ry1, rz0], [rx1, ridge, rzm], [rx1, ry1, rz1], [rx1, ry0, rz1]], n: [1, 0, 0], col: '#f4f2ea' }
    ]);
    /* 法線の向きを外向きにそろえる */
    roofFaces.forEach(function (f) { var v = U.sub(f.c, [(rx0 + rx1) / 2, (ry0 + ridge) / 2, rzm]); if (U.dot(v, f.n) < 0) { f.n = U.scl(f.n, -1); f.k = lightK(f.n); } });
    stationSolids.push({ faces: roofFaces, c: [XM, 6, rzm] });
    rx0s = rx0; rx1s = rx1;
    /* 運転室 */
    var bx = X1 - 0.9;
    var booth = { faces: boxFaces(bx - 2.8, bx, 1.25, 3.7, 2.0, 4.8, '#e9dfc7', { top: '#9aa0a6' }), c: [bx - 1.4, 2.4, 3.4] };
    booth.faces[2].deco = function (ctx, fogT) { polyWorld(ctx, [[bx - 2.5, 2.3, 1.98], [bx - 0.3, 2.3, 1.98], [bx - 0.3, 3.4, 1.98], [bx - 2.5, 3.4, 1.98]], shade('#4a6a8a', 1, fogT)); };
    booth.faces[4].deco = function (ctx, fogT) { polyWorld(ctx, [[bx - 2.82, 2.3, 2.3], [bx - 2.82, 2.3, 4.5], [bx - 2.82, 3.4, 4.5], [bx - 2.82, 3.4, 2.3]], shade('#5a7a9a', 1, fogT)); };
    stationSolids.push(booth);
    stationSolids.forEach(function (s) { s.kind = 'solid'; });
    /* 屋根の柱 */
    for (i = 0; i < 5; i++) {
      var cx = X0 + 0.5 + i * 6;
      poles.push({ top: [cx, 5.0, -3.0], bot: [cx, 0, -3.0], r: 0.16, col: '#f0efe8' });
      poles.push({ top: [cx, 5.0, 7.2], bot: [cx, 1.25, 7.2], r: 0.16, col: '#f0efe8' });
    }
    /* 乗り場のゲート（低い柵） */
    var gate = [];
    for (var gx = X0 + 1; gx <= X1 - 1; gx += 1.22) gate.push([[gx, 1.25, 1.65], [gx, 2.25, 1.65]]);
    gate.push([[X0 + 1, 2.25, 1.65], [X1 - 1, 2.25, 1.65]]);
    fences.push({ segs: gate, col: '#9aa3aa', w: 0.05, c: [XM, 1.8, 1.65] });
    /* 公園の柵（見物人の前） */
    for (var fx = -230; fx < 280; fx += 10) {
      if (fx >= SX0 - 10 && fx < SX1 + 6) continue;
      var sg = [];
      for (var px2 = fx; px2 < fx + 10; px2 += 2.5) sg.push([[px2, 0, -8.5], [px2, 1.1, -8.5]]);
      sg.push([[fx, 1.05, -8.5], [fx + 10, 1.05, -8.5]]); sg.push([[fx, 0.55, -8.5], [fx + 10, 0.55, -8.5]]);
      fences.push({ segs: sg, col: '#3d5246', w: 0.06, c: [fx + 5, 0.6, -8.5] });
    }
    /* 乗り場で待っている人 */
    var shirts = ['#e8423c', '#2f8fd8', '#45b86a', '#f2c230', '#f08fb8', '#8a5ad8', '#ffffff', '#ff8a3c'];
    for (i = 0; i < 9; i++) {
      var kid = r() < 0.45;
      people.push({ x: X0 + 2 + i * 2.6 + r() * 1.2, z: 2.6 + r() * 3.2, base: 1.25, h: kid ? 1.1 + r() * 0.2 : 1.6 + r() * 0.2,
        shirt: shirts[Math.floor(r() * shirts.length)], pants: r() < 0.5 ? '#2c3e5c' : '#5a4a3a', hair: r() < 0.7 ? '#2a1d16' : '#7a5030',
        skin: ['#f2cfb0', '#e8b894', '#d9a47c'][Math.floor(r() * 3)], ph: r() * 6.28, wave: r() < 0.6 });
    }
    /* 遠くの観覧車 */
    wheel = { x: 120, z: 380, r: 26, hub: 31, n: 24 };
  };

  /* ---------- 空 ---------- */
  SC.drawSky = function (ctx) {
    var W = cam.W, H = cam.H, hy = cam.horizonY();
    /* 画面の上と下の仰角 */
    var elTop = Math.atan((cam.hy) / cam.f) + cam.pitch;
    var y0 = Math.min(H, hy);
    var gr = ctx.createLinearGradient(0, hy - cam.f * Math.tan(Math.max(0.01, elTop)) , 0, hy);
    gr.addColorStop(0, '#3f7fd0');
    gr.addColorStop(0.45, '#6fa3dc');
    gr.addColorStop(0.8, '#a9cbe9');
    gr.addColorStop(1, '#d6e6f1');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Math.max(0, y0) + 2);
    /* 雲 */
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i], az = c.az + SC.t * 0.0012;
      var dx = Math.sin(az) * Math.cos(c.el), dy = Math.sin(c.el), dz = Math.cos(az) * Math.cos(c.el);
      cam.projDir(dx, dy, dz, pa);
      if (pa.d <= 0.05) continue;
      var w = c.w * cam.f, h = w * c.img.height / c.img.width;
      if (pa.x + w < 0 || pa.x - w > W || pa.y + h < 0 || pa.y - h > H) continue;
      ctx.drawImage(c.img, pa.x - w / 2, pa.y - h * 0.8, w, h);
    }
  };

  /* ---------- 遠くの丘・森・観覧車 ---------- */
  var hillN = U.makeNoise(31);
  function hillEl(az, layer) {
    if (layer === 0) return 0.018 + 0.03 * Math.max(0, hillN.fbm(az * 1.3 + 3, 0.5, 3)) + 0.012 * hillN(az * 4, 1.5);
    return 0.012 + 0.008 * hillN.fbm(az * 9 + 11, 2.5, 3) + 0.004 * Math.abs(hillN(az * 40, 7));
  }
  SC.drawFar = function (ctx) {
    var W = cam.W, H = cam.H, hy = cam.horizonY();
    if (hy < -50) return;
    /* 画面の左右の方位 */
    var aL = cam.yaw - Math.atan((cam.hx + 40) / cam.f) / Math.max(0.3, cam.cp), aR = cam.yaw + Math.atan((cam.hx + 40) / cam.f) / Math.max(0.3, cam.cp);
    var cols = ['#9fb6c3', '#6f8f6a'];
    for (var layer = 0; layer < 2; layer++) {
      ctx.beginPath();
      var n = 64, first = true;
      for (var i = 0; i <= n; i++) {
        var az = aL + (aR - aL) * i / n, el = hillEl(az, layer);
        cam.projDir(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el), pa);
        if (first) { ctx.moveTo(pa.x, pa.y); first = false; } else ctx.lineTo(pa.x, pa.y);
      }
      ctx.lineTo(W + 50, hy + 4); ctx.lineTo(-50, hy + 4); ctx.closePath();
      ctx.fillStyle = cols[layer]; ctx.fill();
    }
    drawWheel(ctx);
  };
  function drawWheel(ctx) {
    var w = wheel; if (!w) return;
    cam.proj(w.x, w.hub, w.z, pa);
    if (pa.d < 10) return;
    var R = w.r * cam.f / pa.d;
    if (pa.x + R < 0 || pa.x - R > cam.W || pa.y + R * 2 < 0 || pa.y - R > cam.H) return;
    var col = '#8aa0b0', ang = SC.t * 0.05;
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.6, 0.5 * cam.f / pa.d);
    /* 脚 */
    cam.proj(w.x - 14, 0, w.z, pb); ctx.beginPath(); ctx.moveTo(pb.x, pb.y); ctx.lineTo(pa.x, pa.y);
    cam.proj(w.x + 14, 0, w.z, pb); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    ctx.beginPath(); ctx.arc(pa.x, pa.y, R, 0, U.TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(pa.x, pa.y, R * 0.92, 0, U.TAU); ctx.lineWidth *= 0.6; ctx.stroke();
    ctx.beginPath();
    for (var i = 0; i < w.n; i++) { var a = ang + i / w.n * U.TAU; ctx.moveTo(pa.x, pa.y); ctx.lineTo(pa.x + Math.cos(a) * R, pa.y + Math.sin(a) * R); }
    ctx.stroke();
    var gcols = ['#d98a8a', '#d9c27a', '#8ab0d9', '#9ad98a'];
    for (i = 0; i < w.n; i++) {
      var a2 = ang + i / w.n * U.TAU, gx = pa.x + Math.cos(a2) * R, gy = pa.y + Math.sin(a2) * R, gs = R * 0.07;
      ctx.fillStyle = gcols[i % 4]; ctx.fillRect(gx - gs * 0.6, gy, gs * 1.2, gs * 1.3);
    }
  }

  /* ---------- 地面 ---------- */
  SC.drawGround = function (ctx) {
    var W = cam.W, H = cam.H, hy = cam.horizonY();
    if (hy >= H) return;
    var y0 = Math.max(-10, hy);
    /* 画面の高さ → 地面までの距離 で色を決める */
    function yAtDist(d) { var el = Math.atan2(cam.y, d); return cam.hy + cam.f * Math.tan(el + cam.pitch); }
    var gr = ctx.createLinearGradient(0, hy, 0, Math.max(hy + 2, yAtDist(4)));
    var stops = [[1e9, '#b6c8a8'], [600, '#9cb67c'], [200, '#84aa58'], [80, '#73a046'], [30, '#66963c'], [4, '#5a8a34']];
    var span = Math.max(2, yAtDist(4) - hy);
    for (var i = 0; i < stops.length; i++) {
      var yy = i === 0 ? hy : yAtDist(stops[i][0]);
      gr.addColorStop(U.clamp((yy - hy) / span, 0, 1), stops[i][1]);
    }
    ctx.fillStyle = gr; ctx.fillRect(0, y0, W, H - y0 + 1);
    /* 芝刈りのしま・まだら・道 */
    for (i = 0; i < stripes.length; i++) polyWorld(ctx, stripes[i], 'rgba(255,255,210,0.045)');
    for (i = 0; i < patches.length; i++) polyWorld(ctx, patches[i].pts, patches[i].col);
    for (i = 0; i < paths.length; i++) {
      var p = paths[i];
      polyWorld(ctx, p.pts, p.col);
    }
    /* 歩道のふち */
    ctx.strokeStyle = 'rgba(120,110,90,0.35)';
    edge(ctx, -260, 300, -14); edge(ctx, -260, 300, -10.5);
    grass(ctx);
  };
  /* 近くの草（カメラのまわりだけ、場所から決まる乱数で） */
  function hash(x, z) { var h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); }
  function grass(ctx) {
    var cell = 0.9, R = 22, cx = Math.floor(cam.x / cell), cz = Math.floor(cam.z / cell), n = Math.ceil(R / cell);
    var fx = cam.fw[0], fz = cam.fw[2], fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    var dark = new Path2D(), light = new Path2D(), any = false;
    for (var i = -n; i <= n; i++) for (var j = -n; j <= n; j++) {
      var gx = (cx + i) * cell, gz = (cz + j) * cell;
      var rx = gx - cam.x, rz = gz - cam.z;
      if (rx * fx + rz * fz < 1.5) continue;
      if (rx * rx + rz * rz > R * R) continue;
      if (gz > -14.3 && gz < -10.2) continue;
      var h1 = hash(gx, gz), h2 = hash(gz + 3.1, gx - 7.7);
      var x = gx + h1 * cell, z = gz + h2 * cell;
      cam.proj(x, 0, z, pa);
      if (pa.d < 1.5 || pa.x < -10 || pa.x > cam.W + 10 || pa.y > cam.H + 10) continue;
      var k = cam.f / pa.d, hh = (0.06 + 0.1 * h1) * k, P = h2 < 0.55 ? dark : light, lean = (h2 - 0.5) * 0.08 * k;
      for (var b = -2; b <= 2; b++) { var hb = hash(gx + b, gz - b); P.moveTo(pa.x + b * 0.035 * k, pa.y); P.lineTo(pa.x + b * 0.06 * k + lean, pa.y - hh * (0.55 + 0.5 * hb)); }
      any = true;
    }
    if (!any) return;
    ctx.lineCap = 'round'; ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(45,85,28,0.32)'; ctx.stroke(dark);
    ctx.strokeStyle = 'rgba(140,180,85,0.3)'; ctx.stroke(light);
  }
  function edge(ctx, x0, x1, z) {
    /* 近くは切りとる */
    var a = [0, 0, 0], b = [0, 0, 0];
    cam.toCam(x0, 0.02, z, a); cam.toCam(x1, 0.02, z, b);
    if (a[2] < NEAR && b[2] < NEAR) return;
    if (a[2] < NEAR) { var t = (NEAR - a[2]) / (b[2] - a[2]); a = U.add(a, U.scl(U.sub(b, a), t)); }
    if (b[2] < NEAR) { var t2 = (NEAR - b[2]) / (a[2] - b[2]); b = U.add(b, U.scl(U.sub(a, b), t2)); }
    ctx.lineWidth = 1.5; ctx.beginPath();
    ctx.moveTo(cam.hx + a[0] * cam.f / a[2], cam.hy - a[1] * cam.f / a[2]); ctx.lineTo(cam.hx + b[0] * cam.f / b[2], cam.hy - b[1] * cam.f / b[2]); ctx.stroke();
  }
  /* 地面の影（木・駅の屋根） */
  SC.drawShadows = function (ctx) {
    var D = JC.draw, i;
    ctx.fillStyle = 'rgba(28,48,18,0.2)';
    for (i = 0; i < trees.length; i++) {
      var t = trees[i], c = D.groundShadow([t.x, t.h * 0.6, t.z]), rr = t.h * 0.33;
      var pts = [];
      for (var k = 0; k < 8; k++) { var a = k / 8 * U.TAU; pts.push([c[0] + Math.cos(a) * rr * 1.3, 0.02, c[2] + Math.sin(a) * rr]); }
      polyWorld(ctx, pts, 'rgba(28,48,18,0.2)');
    }
    var R = [[rx0s, 5, -3.8], [rx1s, 5, -3.8], [rx1s, 5, 7.8], [rx0s, 5, 7.8]].map(D.groundShadow);
    polyWorld(ctx, R, 'rgba(28,48,18,0.18)');
  };

  /* ---------- 並べて描く物 ---------- */
  SC.push = function (D) {
    var i, W = cam.W, H = cam.H;
    for (i = 0; i < trees.length; i++) {
      var t = trees[i];
      cam.proj(t.x, 0, t.z, pa);
      if (pa.d < 2) continue;
      var h = t.h * cam.f / pa.d, w = h * t.img.width / t.img.height;
      if (pa.x + w < 0 || pa.x - w > W || pa.y < 0 || pa.y - h > H) continue;
      D.push(pa.d, 'tree', t, null, null);
    }
    for (i = 0; i < stationSolids.length; i++) {
      var s = stationSolids[i];
      cam.proj(s.c[0], s.c[1], s.c[2], pa);
      if (pa.d < 2) continue;
      s.dref = pa.d;
      D.push(pa.d, 'solid', s, null, null);
    }
    for (i = 0; i < poles.length; i++) {
      var p = poles[i]; cam.proj(p.top[0], 2.5, p.top[2], pa);
      if (pa.d < 2) continue;
      D.push(pa.d, 'pole', p, null, null);
    }
    for (i = 0; i < fences.length; i++) {
      var f = fences[i]; cam.proj(f.c[0], f.c[1], f.c[2], pa);
      if (pa.d < 1 || pa.x < -cam.W || pa.x > 2 * cam.W) continue;
      D.push(pa.d, 'fence', f, null, null);
    }
    for (i = 0; i < people.length; i++) {
      var q = people[i]; cam.proj(q.x, q.base + 1, q.z, pa);
      if (pa.d < 2 || pa.x < -50 || pa.x > W + 50) continue;
      D.push(pa.d, 'person', q, null, null);
    }
  };

  SC.kinds = {
    tree: function (ctx, t) {
      cam.proj(t.x, 0, t.z, pa);
      var h = t.h * cam.f / pa.d, w = h * t.img.width / t.img.height, fogT = JC.draw.fogT(pa.d);
      ctx.globalAlpha = 1 - 0.75 * fogT;
      ctx.drawImage(t.img, pa.x - w / 2, pa.y - h, w, h);
      ctx.globalAlpha = 1;
    },
    solid: function (ctx, s) { SC.drawSolid(ctx, s); },
    pole: function (ctx, p) {
      cam.proj(p.top[0], p.top[1], p.top[2], pa); cam.proj(p.bot[0], p.bot[1], p.bot[2], pb);
      var w = 2 * p.r * cam.f / ((pa.d + pb.d) / 2);
      ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y);
      ctx.strokeStyle = '#a9aaa4'; ctx.lineWidth = Math.max(0.7, w); ctx.stroke();
      ctx.save(); ctx.translate(-w * 0.18, 0); ctx.strokeStyle = p.col; ctx.lineWidth = Math.max(0.5, w * 0.55); ctx.stroke(); ctx.restore();
    },
    fence: function (ctx, f) {
      ctx.beginPath();
      var wsum = 0, n = 0;
      for (var i = 0; i < f.segs.length; i++) {
        var a = f.segs[i][0], b = f.segs[i][1];
        cam.proj(a[0], a[1], a[2], pa); cam.proj(b[0], b[1], b[2], pb);
        if (pa.d < NEAR || pb.d < NEAR) continue;
        ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); wsum += f.w * cam.f / ((pa.d + pb.d) / 2); n++;
      }
      if (!n) return;
      ctx.lineCap = 'butt'; ctx.strokeStyle = f.col; ctx.lineWidth = Math.max(0.6, wsum / n); ctx.stroke();
    },
    person: function (ctx, q) {
      var t = SC.t, sway = Math.sin(t * 1.3 + q.ph) * 0.03;
      var foot = cam.proj(q.x, q.base, q.z, { x: 0, y: 0, d: 0 }), k = cam.f / foot.d, h = q.h;
      var hip = cam.proj(q.x + sway * 0.3, q.base + h * 0.48, q.z, { x: 0, y: 0, d: 0 });
      var neck = cam.proj(q.x + sway, q.base + h * 0.82, q.z, { x: 0, y: 0, d: 0 });
      var head = cam.proj(q.x + sway, q.base + h * 0.9, q.z, { x: 0, y: 0, d: 0 });
      ctx.lineCap = 'round';
      var lw = h * 0.09 * k;
      ctx.strokeStyle = q.pants; ctx.lineWidth = Math.max(0.8, lw);
      ctx.beginPath(); ctx.moveTo(hip.x - lw * 0.4, hip.y); ctx.lineTo(foot.x - lw * 0.5, foot.y); ctx.moveTo(hip.x + lw * 0.4, hip.y); ctx.lineTo(foot.x + lw * 0.5, foot.y); ctx.stroke();
      ctx.strokeStyle = q.shirt; ctx.lineWidth = Math.max(1, h * 0.2 * k);
      ctx.beginPath(); ctx.moveTo(hip.x, hip.y - lw); ctx.lineTo(neck.x, neck.y + lw * 0.5); ctx.stroke();
      /* 腕：ときどき手をふる */
      var wave = q.wave && JC.game && (JC.game.cheerT > 0 || JC.game.waveT > 0) ? 1 : (q.wave ? U.sstep(0.6, 1, Math.sin(t * 0.4 + q.ph)) : 0);
      ctx.strokeStyle = q.skin; ctx.lineWidth = Math.max(0.7, lw * 0.75);
      ctx.beginPath();
      ctx.moveTo(neck.x - lw * 1.1, neck.y + lw); ctx.lineTo(neck.x - lw * 1.6, hip.y);
      var wx = Math.sin(t * 8 + q.ph) * lw * 0.8 * wave;
      ctx.moveTo(neck.x + lw * 1.1, neck.y + lw);
      ctx.lineTo(U.lerp(neck.x + lw * 1.6, neck.x + lw * 2.0 + wx, wave), U.lerp(hip.y, neck.y - h * 0.25 * k, wave));
      ctx.stroke();
      var hr = h * 0.075 * k;
      ctx.fillStyle = q.skin; ctx.beginPath(); ctx.arc(head.x, head.y, Math.max(0.8, hr), 0, U.TAU); ctx.fill();
      ctx.fillStyle = q.hair; ctx.beginPath(); ctx.arc(head.x, head.y - hr * 0.25, Math.max(0.8, hr * 0.95), Math.PI, U.TAU); ctx.fill();
    }
  };
  SC.t = 0;
})(window);
