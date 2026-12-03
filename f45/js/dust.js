/* ヘリコプター — 砂ぼこり・草くず・排気のけむり */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, TAU = U.TAU;
  var PZ = HL.PAD_Z;
  var MAX = 380, MAXB = 110;
  var D = HL.dust = { n: 0, nb: 0 };
  /* 粒（配列でまとめて持つ） */
  var px = new Float32Array(MAX), py = new Float32Array(MAX), pz = new Float32Array(MAX);
  var vx = new Float32Array(MAX), vy = new Float32Array(MAX), vz = new Float32Array(MAX);
  var age = new Float32Array(MAX), life = new Float32Array(MAX), sz = new Float32Array(MAX), gr = new Float32Array(MAX);
  var al = new Float32Array(MAX), kind = new Uint8Array(MAX), spr = new Uint8Array(MAX);
  /* 草くず */
  var bx = new Float32Array(MAXB), by = new Float32Array(MAXB), bz = new Float32Array(MAXB);
  var bvx = new Float32Array(MAXB), bvy = new Float32Array(MAXB), bvz = new Float32Array(MAXB);
  var ba = new Float32Array(MAXB), bw = new Float32Array(MAXB), bage = new Float32Array(MAXB), bcol = new Uint8Array(MAXB), bsz = new Float32Array(MAXB);

  var sprites = [], layers = [null, null], LR = 0.38, boxes = [[0, 0, 0, 0], [0, 0, 0, 0]];
  D.init = function () {
    /* 砂ぼこりの丸（明るい・暗い）と、けむりの丸 */
    sprites = [puff([214, 196, 160], 1), puff([186, 166, 130], 2), puff([200, 200, 204], 3)];
    this.resize();
  };
  function puff(col, seed) {
    var S = 96, c = U.canvas(S, S), x = c.getContext('2d'), r = U.rng(seed * 31), h = S / 2;
    for (var i = 0; i < 9; i++) {
      var a = r() * TAU, d = r() * S * 0.16, bx0 = h + Math.cos(a) * d, by0 = h + Math.sin(a) * d, br = S * (0.2 + r() * 0.16);
      var gg = x.createRadialGradient(bx0, by0, 0, bx0, by0, br);
      gg.addColorStop(0, U.rgb(col, 0.28)); gg.addColorStop(0.5, U.rgb(col, 0.15)); gg.addColorStop(1, U.rgb(col, 0));
      x.fillStyle = gg; x.beginPath(); x.arc(bx0, by0, br, 0, TAU); x.fill();
    }
    return c;
  }
  D.resize = function () {
    var w = Math.ceil(V.W * LR), h = Math.ceil(V.H * LR);
    for (var i = 0; i < 2; i++) {
      if (!layers[i]) layers[i] = U.canvas(w, h);
      else if (layers[i].width !== w || layers[i].height !== h) { layers[i].width = w; layers[i].height = h; }
      boxes[i][0] = 0; boxes[i][1] = 0; boxes[i][2] = w; boxes[i][3] = h;
    }
  };
  D.clear = function () { this.n = 0; this.nb = 0; };

  function add(x, y, z, ux, uy, uz, size, grow, lf, a, k) {
    if (D.n >= MAX) return;
    var i = D.n++;
    px[i] = x; py[i] = y; pz[i] = z; vx[i] = ux; vy[i] = uy; vz[i] = uz;
    age[i] = 0; life[i] = lf; sz[i] = size; gr[i] = grow; al[i] = a; kind[i] = k;
    spr[i] = k === 1 ? 2 : (Math.random() < 0.55 ? 0 : 1);
  }
  function addBit(x, y, z, ux, uy, uz, c) {
    if (D.nb >= MAXB) return;
    var i = D.nb++;
    bx[i] = x; by[i] = y; bz[i] = z; bvx[i] = ux; bvy[i] = uy; bvz[i] = uz;
    ba[i] = Math.random() * TAU; bw[i] = (Math.random() - 0.5) * 30; bage[i] = 0; bcol[i] = c; bsz[i] = 0.04 + Math.random() * 0.06;
  }

  /* 排気のけむり（エンジンがかかる時） */
  D.exhaust = function (x, y, z, amt) {
    for (var i = 0; i < amt; i++) add(x - 0.1 - Math.random() * 0.2, y + Math.random() * 0.1, z + (Math.random() - 0.5) * 0.3,
      -0.9 - Math.random(), 0.4 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4, 0.12, 0.45, 1.6 + Math.random(), 0.22, 1);
  };

  var acc = 0, accB = 0;
  /* w: { x, z, hgt（ローターの地面からの高さ）, wash（0..1）, R, wind } */
  D.update = function (dt, w) {
    var R = w.R;
    /* 地面に近いほど強く巻き上げる */
    var ge = w.wash * Math.exp(-Math.max(0, w.hgt - 3.5) / (1.6 * R));
    if (ge > 0.05) {
      acc += dt * 64 * ge * ge;
      while (acc >= 1) {
        acc -= 1;
        var a = Math.random() * TAU, d = R * (0.55 + Math.random() * 0.85);
        var sx = w.x + Math.cos(a) * d, sz0 = w.z + Math.sin(a) * d;
        var onSand = Math.hypot(sx, sz0 - PZ) < 12.5;
        var sp = (7 + Math.random() * 6) * ge;
        add(sx, 0.15 + Math.random() * 0.25, sz0, Math.cos(a) * sp, (0.15 + Math.random() * 0.6) * ge, Math.sin(a) * sp,
          0.45 + Math.random() * 0.5, 0.6 + Math.random() * 0.8, 1.6 + Math.random() * 1.6, (onSand ? 0.55 : 0.16) * (0.6 + 0.4 * ge), 0);
      }
      accB += dt * 40 * ge;
      while (accB >= 1) {
        accB -= 1;
        var a2 = Math.random() * TAU, d2 = R * (0.8 + Math.random() * 1.2);
        var sp2 = (5 + Math.random() * 6) * ge;
        addBit(w.x + Math.cos(a2) * d2, 0.05, w.z + Math.sin(a2) * d2, Math.cos(a2) * sp2, 1.5 + Math.random() * 3 * ge, Math.sin(a2) * sp2, Math.random() < 0.7 ? 0 : 1);
      }
    }
    var i, wind = w.wind || 0.4;
    for (i = 0; i < this.n; i++) {
      age[i] += dt;
      if (age[i] >= life[i]) { this.n--; copy(i, this.n); i--; continue; }
      var dx = px[i] - w.x, dz = pz[i] - w.z, d = Math.sqrt(dx * dx + dz * dz) + 0.01;
      var drag = Math.exp(-(kind[i] ? 0.6 : 0.95) * dt);
      vx[i] *= drag; vz[i] *= drag; vy[i] *= Math.exp(-0.7 * dt);
      /* 外側でもくもく上がる */
      if (!kind[i] && d > R * 1.3) vy[i] += 0.45 * dt * ge;
      /* まだ下で回っていれば外へ押し続ける */
      if (!kind[i] && ge > 0.05 && d < R * 2.2) { vx[i] += dx / d * 4 * ge * dt; vz[i] += dz / d * 4 * ge * dt; }
      vx[i] += (wind - vx[i]) * 0.1 * dt;
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
      if (py[i] < 0.15) { py[i] = 0.15; vy[i] = Math.abs(vy[i]) * 0.3; }
      sz[i] += gr[i] * dt;
    }
    for (i = 0; i < this.nb; i++) {
      bage[i] += dt;
      bvy[i] -= 6.5 * dt;
      var dr = Math.exp(-1.4 * dt);
      bvx[i] *= dr; bvz[i] *= dr; bvy[i] *= Math.exp(-0.5 * dt);
      bx[i] += bvx[i] * dt; by[i] += bvy[i] * dt; bz[i] += bvz[i] * dt;
      ba[i] += bw[i] * dt;
      if (by[i] < 0.02 || bage[i] > 6) { this.nb--; copyB(i, this.nb); i--; }
    }
  };
  function copy(i, j) {
    px[i] = px[j]; py[i] = py[j]; pz[i] = pz[j]; vx[i] = vx[j]; vy[i] = vy[j]; vz[i] = vz[j];
    age[i] = age[j]; life[i] = life[j]; sz[i] = sz[j]; gr[i] = gr[j]; al[i] = al[j]; kind[i] = kind[j]; spr[i] = spr[j];
  }
  function copyB(i, j) {
    bx[i] = bx[j]; by[i] = by[j]; bz[i] = bz[j]; bvx[i] = bvx[j]; bvy[i] = bvy[j]; bvz[i] = bvz[j];
    ba[i] = ba[j]; bw[i] = bw[j]; bage[i] = bage[j]; bcol[i] = bcol[j]; bsz[i] = bsz[j];
  }

  /* 奥（ヘリより向こう）と手前に分けて、低い解像度の下書きに描いてから重ねる */
  var P = {};
  D.draw = function (ctx, front, splitZ) {
    if (this.n === 0) return;
    var L = layers[front ? 1 : 0], x = L.getContext('2d'), any = false;
    /* 前のフレームで描いた所だけ消す */
    var bb = boxes[front ? 1 : 0];
    x.setTransform(1, 0, 0, 1, 0, 0);
    if (bb[2] > bb[0]) x.clearRect(bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]);
    bb[0] = 1e9; bb[1] = 1e9; bb[2] = -1e9; bb[3] = -1e9;
    x.setTransform(LR, 0, 0, LR, 0, 0);
    var light = HL.sky.env.light, W = V.W, H = V.H;
    for (var i = 0; i < this.n; i++) {
      if ((Math.sqrt(px[i] * px[i] + pz[i] * pz[i]) <= splitZ) !== front) continue;
      cam.proj(px[i], py[i], pz[i], P);
      if (P.z < 1) continue;
      var r = Math.min(sz[i] * P.s, V.H * 0.3);
      if (r < 1 || P.x + r < 0 || P.x - r > W || P.y + r < 0 || P.y - r > H) continue;
      var u = age[i] / life[i];
      var a = al[i] * Math.min(1, u * 6) * Math.pow(1 - u, 1.4);
      if (a < 0.01) continue;
      x.globalAlpha = Math.min(1, a);
      x.drawImage(sprites[spr[i]], P.x - r, P.y - r * 0.85, r * 2, r * 1.7);
      if (P.x - r < bb[0]) bb[0] = P.x - r; if (P.y - r < bb[1]) bb[1] = P.y - r;
      if (P.x + r > bb[2]) bb[2] = P.x + r; if (P.y + r > bb[3]) bb[3] = P.y + r;
      any = true;
    }
    if (!any) return;
    x.globalAlpha = 1;
    /* 下書きの、描いた所だけを重ねる */
    var x0 = Math.max(0, Math.floor(bb[0] * LR) - 1), y0 = Math.max(0, Math.floor(bb[1] * LR) - 1);
    var x1 = Math.min(L.width, Math.ceil(bb[2] * LR) + 1), y1 = Math.min(L.height, Math.ceil(bb[3] * LR) + 1);
    bb[0] = x0; bb[1] = y0; bb[2] = x1; bb[3] = y1;
    if (x1 <= x0 || y1 <= y0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, 0.4 + 0.6 * light);
    ctx.drawImage(L, x0, y0, x1 - x0, y1 - y0, x0 / LR, y0 / LR, (x1 - x0) / LR, (y1 - y0) / LR);
    ctx.restore();
  };
  D.drawBits = function (ctx) {
    if (this.nb === 0) return;
    var cols = [U.rgb(HL.land.lit([74, 112, 46], 20)), U.rgb(HL.land.lit([150, 130, 90], 20))];
    for (var c = 0; c < 2; c++) {
      ctx.fillStyle = cols[c];
      ctx.beginPath();
      for (var i = 0; i < this.nb; i++) {
        if (bcol[i] !== c) continue;
        cam.proj(bx[i], by[i], bz[i], P);
        if (P.z < 1) continue;
        var l = Math.max(1, bsz[i] * P.s), w = Math.max(0.8, l * 0.35), ca = Math.cos(ba[i]), sa = Math.sin(ba[i]);
        ctx.moveTo(P.x - ca * l, P.y - sa * l); ctx.lineTo(P.x - sa * w, P.y + ca * w);
        ctx.lineTo(P.x + ca * l, P.y + sa * l); ctx.lineTo(P.x + sa * w, P.y - ca * w); ctx.closePath();
      }
      ctx.fill();
    }
  };
})(window);
