/* モノレール — 海：水面の色・さざ波・日の光のきらめき・防波堤と灯台・船・カモメ */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U, cam = MR.cam, light = MR.light, R = MR.route;
  var P = MR.pal, D2R = Math.PI / 180;
  var SEA = MR.sea = {};
  var WY = R.WY;

  /* ---------- 水面のもと（地平線から下をぬる） ---------- */
  SEA.drawBase = function (ctx) {
    var hy = cam.horizonY(), Hh = cam.H, W = cam.W;
    if (hy >= Hh) return;
    var top = Math.max(0, hy);
    /* 見下ろす角度で色を変える：遠く（地平線）は空の映りこみ、近くは深い色 */
    var gr = ctx.createLinearGradient(0, hy, 0, hy + cam.f * 0.55);
    gr.addColorStop(0, U.css(U.mix3(P.far, P.hor, 0.3)));
    gr.addColorStop(0.04, U.css(U.mix3(P.far, P.deep, 0.35)));
    gr.addColorStop(0.2, U.css(U.mix3(P.far, P.deep, 0.72)));
    gr.addColorStop(1, U.css(U.mix3(P.deep, [0, 0.02, 0.06], 0.25)));
    ctx.fillStyle = gr;
    ctx.fillRect(0, top, W, Hh - top);
    /* 日がしずむ方向の、水面の光の帯（地平線の下で強く、下へ行くほどうすく、横はぼんやり） */
    var S = P.S;
    if (S > 0.25 && S < 1.45 && cam.pdir(Math.sin(P.sunAz), 0, Math.cos(P.sunAz))) {
      var sx = cam.sx, k = U.sstep(0.25, 0.8, S) * (1 - U.sstep(1.1, 1.45, S));
      var w = cam.f * (0.045 + 0.05 * U.sstep(0.8, 1.1, S)), hh = (Hh - hy) * 1.1 + 10;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(sx, hy); ctx.scale(w / hh, 1);
      var g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, hh);
      g2.addColorStop(0, U.css(P.glow, 0.6 * k)); g2.addColorStop(0.12, U.css(P.glow, 0.32 * k));
      g2.addColorStop(0.5, U.css(P.glow, 0.1 * k)); g2.addColorStop(1, U.css(P.glow, 0));
      ctx.fillStyle = g2;
      ctx.fillRect(-hh, 0, hh * 2, hh);
      ctx.restore();
    }
  };

  /* ---------- さざ波（世界に固定した短い線。近いほど大きく） ---------- */
  var rings = [[4, 70], [11, 220], [32, 700]];
  var wind = 0.35, wcx = Math.cos(wind), wcz = Math.sin(wind);
  SEA.drawWaves = function (ctx, t, amount) {
    if (amount <= 0.01) return;
    var W = cam.W, Hh = cam.H, hy = cam.horizonY();
    if (hy > Hh) return;
    var sunOk = P.S > 0.2 && P.S < 1.25 && cam.pdir(Math.sin(P.sunAz), 0, Math.cos(P.sunAz));
    var sunX = cam.sx, glit = sunOk ? U.sstep(0.2, 0.7, P.S) * (1 - U.sstep(1.05, 1.25, P.S)) : 0;
    var light1 = U.mix3(P.far, [1, 1, 1], 0.25), dark1 = U.mix3(P.deep, [0, 0, 0.05], 0.35);
    var pl = [], pd = [], pg = [];
    var inner = 0;
    for (var r = 0; r < rings.length; r++) {
      var c = rings[r][0], rad = rings[r][1];
      var i0 = Math.floor((cam.x - rad) / c), i1 = Math.floor((cam.x + rad) / c);
      var j0 = Math.floor((cam.z - rad) / c), j1 = Math.floor((cam.z + rad) / c);
      for (var i = i0; i <= i1; i++) {
        for (var j = j0; j <= j1; j++) {
          var hx = U.hash(i, j, r * 7 + 1), hz = U.hash(j, i, r * 13 + 5);
          var x = (i + hx) * c, z = (j + hz) * c;
          var dx = x - cam.x, dz = z - cam.z, d2 = dx * dx + dz * dz;
          if (d2 > rad * rad || d2 < inner * inner) continue;
          if (!cam.p(x, WY, z)) continue;
          var sx = cam.sx, sy = cam.sy;
          if (sx < -40 || sx > W + 40 || sy < hy || sy > Hh + 4) continue;
          var len = c * (0.22 + 0.25 * hx) * cam.f / cam.sz;
          if (len < 1.2) continue;
          var ph = hx * 6.283 + t * (0.8 + hz * 0.6);
          var s = Math.sin(ph);
          /* 波の線はほぼ水平（遠いほど細く短い） */
          var ex = len * 0.5, ey = len * 0.04 * (hz - 0.5);
          if (glit > 0 && Math.abs(sx - sunX) < (cam.f * 0.03 + (sy - hy) * 0.55) && s > 0.35 - 0.3 * glit) pg.push(sx - ex, sy - ey, sx + ex, sy + ey);
          else if (s > 0.45) pl.push(sx - ex, sy - ey, sx + ex, sy + ey);
          else if (s < -0.5) pd.push(sx - ex, sy - ey, sx + ex, sy + ey);
        }
      }
      inner = rad * 0.9;
    }
    ctx.lineCap = 'round';
    stroke(ctx, pd, U.css(dark1, 0.45 * amount), 1.4);
    stroke(ctx, pl, U.css(light1, 0.42 * amount), 1.2);
    if (pg.length) {
      ctx.globalCompositeOperation = 'lighter';
      stroke(ctx, pg, U.css(U.mix3(P.glow, [1, 1, 0.9], 0.45), 0.9 * glit * amount), 1.6);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.lineCap = 'butt';
  };
  function stroke(ctx, a, style, lw) {
    if (!a.length) return;
    ctx.strokeStyle = style; ctx.lineWidth = lw;
    ctx.beginPath();
    for (var i = 0; i < a.length; i += 4) { ctx.moveTo(a[i], a[i + 1]); ctx.lineTo(a[i + 2], a[i + 3]); }
    ctx.stroke();
  }

  /* ---------- 海の上のもの ---------- */
  var objs = SEA.objs = [];
  var quad = MR.quad;

  /* 防波堤と灯台（赤と白） */
  objs.push({ kind: 'break', x0: 820, z0: 230, x1: 1010, z1: 300, light: 'r', lx: 1010, lz: 300 });
  objs.push({ kind: 'break', x0: 1060, z0: 330, x1: 1250, z1: 270, light: 'w', lx: 1060, lz: 330 });
  objs.push({ kind: 'break', x0: 1380, z0: -330, x1: 1560, z1: -300, light: 'w', lx: 1560, lz: -300 });
  /* 船 */
  objs.push({ kind: 'sail', x: 880, z: 150, vx: 1.2, dir: 0.3, c: [0.95, 0.95, 0.94] });
  objs.push({ kind: 'sail', x: 1330, z: 210, vx: 0.9, dir: -0.4, c: [0.95, 0.94, 0.9] });
  objs.push({ kind: 'sail', x: 1180, z: -250, vx: 1.0, dir: 2.6, c: [0.96, 0.95, 0.93] });
  objs.push({ kind: 'boat', x: 960, z: 90, vx: 3.2, dir: 0.0, c: [0.96, 0.96, 0.95] });
  objs.push({ kind: 'boat', x: 1500, z: -200, vx: 2.6, dir: 3.2, c: [0.94, 0.95, 0.96] });
  objs.push({ kind: 'ship', x: 1150, z: 900, vx: 2.0, dir: 0.02, c: [0.62, 0.18, 0.16] });
  objs.push({ kind: 'ship', x: 400, z: 1250, vx: -1.6, dir: 3.12, c: [0.16, 0.26, 0.45] });

  SEA.update = function (dt) {
    for (var i = 0; i < objs.length; i++) {
      var o = objs[i];
      if (o.kind === 'break') continue;
      o.x += Math.cos(o.dir) * Math.abs(o.vx) * dt; o.z += Math.sin(o.dir) * Math.abs(o.vx) * dt;
      /* 海の範囲にとどめる（ゆっくり行ったり来たり） */
      var xm = U.mod(o.x, R.LX);
      if (o.kind !== 'ship' && (xm < 740 || xm > 1660 || Math.abs(o.z) > 600)) { o.dir += Math.PI; o.x += Math.cos(o.dir) * 2; o.z += Math.sin(o.dir) * 2; }
    }
  };

  var PT = {};
  /* 描くもののリストに入れる（奥行きで並べるため） */
  SEA.collect = function (list) {
    for (var i = 0; i < objs.length; i++) {
      var o = objs[i], x, z, r;
      if (o.kind === 'break') { x = R.near((o.x0 + o.x1) / 2, cam.x); z = (o.z0 + o.z1) / 2; r = 110; }
      else { x = R.near(o.x, cam.x); z = o.z; r = o.kind === 'ship' ? 120 : 14; }
      if (!cam.vis(x, 6, z, r)) continue;
      var dd = cam.depth(x, 4, z);
      if (dd > 2600) continue;
      R.at(R.sOfX(x), 0, PT);
      var nn = (x - PT.x) * (-PT.sn) + (z - PT.z) * PT.c;
      list.push({ d: dd, side: nn > 0 ? 1 : -1, n: nn, fn: drawObj, o: o, ox: x - (o.kind === 'break' ? (o.x0 + o.x1) / 2 : o.x) });
    }
  };

  function sh(base, nx, ny, nz, d) { return light.css(base, nx, ny, nz, d); }

  function drawObj(ctx, it, t) {
    var o = it.o, ox = it.ox;
    if (o.kind === 'break') drawBreak(ctx, o, ox, it.d, t);
    else if (o.kind === 'sail') drawSail(ctx, o, ox, it.d, t);
    else if (o.kind === 'boat') drawBoat(ctx, o, ox, it.d, t);
    else drawShip(ctx, o, ox, it.d, t);
  }

  /* 防波堤：低いコンクリートの堤と、外側の消波ブロック。先に灯台 */
  function drawBreak(ctx, o, ox, d, t) {
    var x0 = o.x0 + ox, x1 = o.x1 + ox, z0 = o.z0, z1 = o.z1;
    var ex = x1 - x0, ez = z1 - z0, L = Math.sqrt(ex * ex + ez * ez), ux = ex / L, uz = ez / L, nx = -uz, nz = ux;
    var w = 3, top = WY + 3.2, bot = WY - 0.3;
    var conc = [0.78, 0.77, 0.73];
    /* 消波ブロック（でこぼこ）：手前側 */
    var side = ((cam.x - x0) * nx + (cam.z - z0) * nz) > 0 ? 1 : -1;
    ctx.fillStyle = sh([0.6, 0.6, 0.58], 0, 0.7, 0, d);
    ctx.beginPath();
    var step = 2.2, k;
    for (k = 0; k <= L; k += step) {
      var bx = x0 + ux * k + nx * side * (w + 1.2), bz = z0 + uz * k + nz * side * (w + 1.2);
      var hh = 1.2 + 0.6 * U.hash(k | 0, 3, 1);
      if (!cam.p(bx, WY + hh * 0.5, bz)) continue;
      var rr = 1.5 * cam.f / cam.sz;
      if (rr < 0.4) continue;
      ctx.moveTo(cam.sx + rr, cam.sy);
      ctx.ellipse(cam.sx, cam.sy, rr, rr * 0.75, 0, 0, U.TAU);
    }
    ctx.fill();
    /* 堤の上面と側面 */
    var sx0 = x0 + nx * side * w, sz0 = z0 + nz * side * w, sx1 = x1 + nx * side * w, sz1 = z1 + nz * side * w;
    ctx.fillStyle = sh(conc, nx * side, 0, nz * side, d);
    ctx.beginPath(); quad(ctx, sx0, top, sz0, sx1, top, sz1, sx1, bot, sz1, sx0, bot, sz0); ctx.fill();
    if (cam.y > top) {
      ctx.fillStyle = sh(conc, 0, 1, 0, d);
      ctx.beginPath(); quad(ctx, x0 - nx * w, top, z0 - nz * w, x1 - nx * w, top, z1 - nz * w, x1 + nx * w, top, z1 + nz * w, x0 + nx * w, top, z0 + nz * w); ctx.fill();
    }
    drawLighthouse(ctx, o.lx + ox, o.lz, top, o.light, d, t);
  }

  /* 港の灯台：円い塔（赤か白）、上に回廊と灯室 */
  function drawLighthouse(ctx, x, z, base, kind, d, t) {
    var H = 14, rad = 1.6;
    if (!cam.p(x, base, z)) return;
    var bx = cam.sx, by = cam.sy, k = cam.f / cam.sz;
    cam.p(x, base + H, z); var tyy = cam.sy;
    var rw = rad * k;
    var body = kind === 'r' ? [0.82, 0.16, 0.14] : [0.95, 0.95, 0.93];
    /* 光の当たる側と影の側（太陽の向きと、見る向きから） */
    var vx = x - cam.x, vz = z - cam.z, vl = Math.sqrt(vx * vx + vz * vz) || 1;
    var Lx = light.L[0], Lz = light.L[2];
    var side = (Lx * (vz / vl) - Lz * (vx / vl));  /* 右が明るいと + */
    var lit = light.shade(body, 0, 0.1, 0, d, [0, 0, 0]);
    var hi = light.shade(body, -vx / vl * 0.4 + side * 0.6, 0.2, -vz / vl * 0.4, d, [0, 0, 0]);
    var gr = ctx.createLinearGradient(bx - rw, 0, bx + rw, 0);
    var dk = U.mix3(lit, [0, 0, 0], 0.35);
    gr.addColorStop(0, U.css(side > 0 ? dk : hi)); gr.addColorStop(0.5, U.css(lit)); gr.addColorStop(1, U.css(side > 0 ? hi : dk));
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(bx - rw, by); ctx.lineTo(bx - rw * 0.78, tyy); ctx.lineTo(bx + rw * 0.78, tyy); ctx.lineTo(bx + rw, by); ctx.closePath();
    ctx.fill();
    /* 回廊・灯室・屋根 */
    var gy = tyy, g2 = rw * 1.15, lh = 2.2 * k;
    ctx.fillStyle = U.css(light.shade([0.25, 0.27, 0.3], 0, 0.3, 0, d, [0, 0, 0]));
    ctx.fillRect(bx - g2, gy - 0.35 * k, g2 * 2, 0.45 * k);
    var lampOn = P.night > 0.2 && (t % 4) < 0.9;
    ctx.fillStyle = lampOn ? (kind === 'r' ? '#ff6a50' : '#fff6d0') : U.css(light.shade([0.55, 0.65, 0.7], 0, 0.5, 0, d, [0, 0, 0]));
    ctx.fillRect(bx - rw * 0.55, gy - 0.35 * k - lh, rw * 1.1, lh);
    ctx.fillStyle = U.css(light.shade(body, 0, 0.6, 0, d, [0, 0, 0]));
    ctx.beginPath(); ctx.ellipse(bx, gy - 0.35 * k - lh, rw * 0.7, rw * 0.45, 0, Math.PI, U.TAU); ctx.fill();
    if (lampOn) {
      var gs = (14 + 30 * P.night) * Math.max(0.5, Math.min(2.5, k * 0.25));
      MR.glowAt(ctx, bx, gy - 0.35 * k - lh * 0.5, gs, kind === 'r' ? '#ff5a40' : '#fff0c0', 0.9);
    }
  }

  /* ヨット：白い船体、マスト、三角の帆 */
  function drawSail(ctx, o, ox, d, t) {
    var x = o.x + ox, z = o.z, c = Math.cos(o.dir), s = Math.sin(o.dir), px = -s, pz = c;
    var bob = Math.sin(t * 1.3 + o.z) * 0.15;
    var L = 9, B = 1.6, y0 = WY + bob;
    var hull = o.c;
    hullShape(ctx, x, y0, z, c, s, px, pz, L, B, 1.1, hull, d);
    /* 帆：船の向きの面の三角形 */
    var mx = x + c * 0.6, mz = z + s * 0.6, mh = 12;
    var face = ((cam.x - x) * px + (cam.z - z) * pz) > 0 ? 1 : -1;
    ctx.fillStyle = light.css([0.97, 0.97, 0.95], px * face, 0, pz * face, d);
    ctx.beginPath();
    MR.poly(ctx, tri(mx, y0 + 1.6, mz, mx, y0 + 1.6 + mh, mz, mx - c * 3.8, y0 + 1.9, mz - s * 3.8), 3);
    MR.poly(ctx, tri(mx + c * 0.3, y0 + 1.6 + mh * 0.85, mz + s * 0.3, mx + c * 3.6, y0 + 1.5, mz + s * 3.6, mx + c * 0.3, y0 + 1.6, mz + s * 0.3), 3);
    ctx.fill();
    ctx.strokeStyle = light.css([0.35, 0.35, 0.36], 0, 0.5, 0, d); ctx.lineWidth = Math.max(0.6, 0.12 * cam.f / Math.max(1, d));
    ctx.beginPath(); MR.line(ctx, mx, y0 + 1, mz, mx, y0 + 1.6 + mh, mz); ctx.stroke();
    wake(ctx, x, z, c, s, L, o.vx, d);
  }
  var TR = new Float64Array(9);
  function tri(a, b, c, d, e, f, g2, h, i) { TR[0] = a; TR[1] = b; TR[2] = c; TR[3] = d; TR[4] = e; TR[5] = f; TR[6] = g2; TR[7] = h; TR[8] = i; return TR; }

  /* 漁船・小さな船：船体と操舵室 */
  function drawBoat(ctx, o, ox, d, t) {
    var x = o.x + ox, z = o.z, c = Math.cos(o.dir), s = Math.sin(o.dir), px = -s, pz = c;
    var bob = Math.sin(t * 1.7 + o.x) * 0.18, y0 = WY + bob;
    wake(ctx, x, z, c, s, 11, o.vx, d);
    hullShape(ctx, x, y0, z, c, s, px, pz, 11, 2.2, 1.6, o.c, d);
    /* 操舵室 */
    box(ctx, x - c * 1.5, y0 + 1.6, z - s * 1.5, c, s, 3.2, 1.7, 2.0, [0.92, 0.93, 0.95], d);
    /* 窓 */
    var face = ((cam.x - x) * px + (cam.z - z) * pz) > 0 ? 1 : -1;
    ctx.fillStyle = 'rgba(30,45,60,0.85)';
    ctx.beginPath();
    var wx = x - c * 1.5 + px * face * 0.86, wz = z - s * 1.5 + pz * face * 0.86;
    quad(ctx, wx - c * 1.3, y0 + 2.8, wz - s * 1.3, wx + c * 1.3, y0 + 2.8, wz + s * 1.3, wx + c * 1.3, y0 + 3.3, wz + s * 1.3, wx - c * 1.3, y0 + 3.3, wz - s * 1.3);
    ctx.fill();
  }

  /* 大きな貨物船（遠く） */
  function drawShip(ctx, o, ox, d, t) {
    var x = o.x + ox, z = o.z, c = Math.cos(o.dir), s = Math.sin(o.dir), px = -s, pz = c;
    var y0 = WY;
    hullShape(ctx, x, y0, z, c, s, px, pz, 150, 22, 9, o.c, d);
    /* 甲板の上のコンテナ（色とりどり）と、うしろの白い船橋 */
    var cols = [[0.75, 0.3, 0.22], [0.2, 0.42, 0.62], [0.82, 0.62, 0.25], [0.35, 0.55, 0.38], [0.85, 0.85, 0.82]];
    for (var k = 0; k < 6; k++) {
      var off = 45 - k * 17;
      box(ctx, x + c * off, y0 + 9, z + s * off, c, s, 15, 18, 3 + (k % 3) * 2.4, cols[(k + (o.x > 0 ? 1 : 3)) % cols.length], d);
    }
    box(ctx, x - c * 62, y0 + 9, z - s * 62, c, s, 12, 18, 14, [0.93, 0.93, 0.92], d);
  }

  /* 船体：上から見て先がとがった形を、少し傾いた側面で */
  var HP = new Float64Array(30);
  function hullShape(ctx, x, y0, z, c, s, px, pz, L, B, Hh, col, d) {
    var hl = L / 2, hb = B / 2, top = y0 + Hh, bot = y0 - 0.2;
    /* 平面形：船首(前)・左右の肩・船尾の角 */
    var pts = [
      [hl, 0], [hl * 0.45, hb], [-hl, hb * 0.92], [-hl, -hb * 0.92], [hl * 0.45, -hb]
    ];
    var i, n = pts.length;
    /* 側面（見える側だけ） */
    for (i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      var ax = x + c * a[0] + px * a[1], az = z + s * a[0] + pz * a[1];
      var bx = x + c * b[0] + px * b[1], bz = z + s * b[0] + pz * b[1];
      var nx = bz - az, nz = -(bx - ax), nl = Math.sqrt(nx * nx + nz * nz) || 1;
      nx /= nl; nz /= nl;
      /* 外向き（中心から） */
      if ((ax + bx) / 2 - x) { /* noop */ }
      if (((ax + bx) / 2 - x) * nx + ((az + bz) / 2 - z) * nz < 0) { nx = -nx; nz = -nz; }
      if ((cam.x - ax) * nx + (cam.z - az) * nz <= 0) continue;
      ctx.fillStyle = light.css(col, nx, 0, nz, d);
      ctx.beginPath(); quad(ctx, ax, top, az, bx, top, bz, bx, bot, bz, ax, bot, az); ctx.fill();
    }
    /* 甲板 */
    if (cam.y > top) {
      for (i = 0; i < n; i++) {
        HP[i * 3] = x + c * pts[i][0] * 0.97 + px * pts[i][1] * 0.97; HP[i * 3 + 1] = top; HP[i * 3 + 2] = z + s * pts[i][0] * 0.97 + pz * pts[i][1] * 0.97;
      }
      ctx.fillStyle = light.css([0.78, 0.76, 0.72], 0, 1, 0, d);
      ctx.beginPath(); MR.poly(ctx, HP, n); ctx.fill();
    }
  }
  /* 向きのある箱（中心の下 (x,y0,z)、長さ L、幅 B、高さ Hh） */
  var BX = new Float64Array(12);
  function box(ctx, x, y0, z, c, s, L, B, Hh, col, d) {
    var px = -s, pz = c, hl = L / 2, hb = B / 2, top = y0 + Hh;
    var faces = [[c, s, hl, hb], [-c, -s, hl, hb], [px, pz, hb, hl], [-px, -pz, hb, hl]];
    for (var i = 0; i < 4; i++) {
      var f = faces[i], nx = f[0], nz = f[1];
      var fx = x + nx * f[2], fz = z + nz * f[2];
      if ((cam.x - fx) * nx + (cam.z - fz) * nz <= 0) continue;
      var tx = -nz * f[3], tz = nx * f[3];
      ctx.fillStyle = light.css(col, nx, 0, nz, d);
      ctx.beginPath(); quad(ctx, fx - tx, y0, fz - tz, fx + tx, y0, fz + tz, fx + tx, top, fz + tz, fx - tx, top, fz - tz); ctx.fill();
    }
    if (cam.y > top) {
      ctx.fillStyle = light.css(col, 0, 1, 0, d);
      ctx.beginPath();
      quad(ctx, x + c * hl + px * hb, top, z + s * hl + pz * hb, x + c * hl - px * hb, top, z + s * hl - pz * hb,
        x - c * hl - px * hb, top, z - s * hl - pz * hb, x - c * hl + px * hb, top, z - s * hl + pz * hb);
      ctx.fill();
    }
  }
  /* 船のうしろの白い波（V の字） */
  function wake(ctx, x, z, c, s, L, v, d) {
    var px = -s, pz = c, back = L * 0.5, len = 18 + v * 10;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.45 * (1 - light.hk(d))).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.8, 0.5 * cam.f / Math.max(1, d));
    ctx.beginPath();
    MR.line(ctx, x - c * back, WY + 0.05, z - s * back, x - c * (back + len) + px * len * 0.35, WY + 0.05, z - s * (back + len) + pz * len * 0.35);
    MR.line(ctx, x - c * back, WY + 0.05, z - s * back, x - c * (back + len) - px * len * 0.35, WY + 0.05, z - s * (back + len) - pz * len * 0.35);
    ctx.stroke();
  }

  /* ---------- カモメ（海の上でカメラの近くを飛ぶ） ---------- */
  var gulls = SEA.gulls = [];
  (function () {
    var r = U.rng(5);
    for (var i = 0; i < 7; i++) gulls.push({ a: r() * U.TAU, r: 20 + r() * 40, h: 3 + r() * 14, sp: 0.15 + r() * 0.2, ph: r() * 9, fl: 4 + r() * 2, ox: 0, oz: 0 });
  })();
  /* カモメはカメラのまわりの「群れの中心」に対して回る。center は線路の上の点 */
  SEA.drawGulls = function (ctx, t, amount, cx, cz, cy) {
    if (amount <= 0.01) return;
    var dark = P.night;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var i = 0; i < gulls.length; i++) {
      var gl = gulls[i];
      var a = gl.a + t * gl.sp;
      var x = cx + Math.cos(a) * gl.r + gl.ox, z = cz + Math.sin(a) * gl.r * 0.6 + gl.oz, y = cy + gl.h + Math.sin(t * 0.7 + gl.ph) * 1.5;
      if (!cam.p(x, y, z)) continue;
      var k = cam.f / cam.sz, span = 0.75 * k;
      if (span < 1.5 || cam.sz > 160) continue;
      var flap = Math.sin(t * gl.fl + gl.ph), up = flap * 0.45 * span;
      var heading = Math.cos(a) > 0 ? 1 : -1;
      ctx.globalAlpha = amount * (1 - 0.6 * dark);
      ctx.strokeStyle = U.css(U.mix3([0.97, 0.97, 0.96], [0.2, 0.22, 0.3], dark * 0.7));
      ctx.lineWidth = Math.max(1, span * 0.16);
      var sx = cam.sx, sy = cam.sy;
      ctx.beginPath();
      ctx.moveTo(sx - span, sy - up * 0.6);
      ctx.quadraticCurveTo(sx - span * 0.45, sy - up - span * 0.25, sx, sy);
      ctx.quadraticCurveTo(sx + span * 0.45, sy - up - span * 0.25, sx + span, sy - up * 0.6);
      ctx.stroke();
      /* 体 */
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath(); ctx.ellipse(sx + heading * span * 0.08, sy + span * 0.04, span * 0.22, span * 0.08, 0, 0, U.TAU); ctx.fill();
      /* 翼の先の黒 */
      ctx.strokeStyle = 'rgba(40,40,45,0.8)'; ctx.lineWidth = Math.max(1, span * 0.13);
      ctx.beginPath(); ctx.moveTo(sx - span, sy - up * 0.6); ctx.lineTo(sx - span * 0.82, sy - up * 0.75 - span * 0.04);
      ctx.moveTo(sx + span, sy - up * 0.6); ctx.lineTo(sx + span * 0.82, sy - up * 0.75 - span * 0.04); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  };
  /* さわった場所の近くからカモメが飛び立つ */
  SEA.scatter = function () {
    for (var i = 0; i < gulls.length; i++) { gulls[i].sp *= -1.0; gulls[i].h += 2; }
  };
})(window);
