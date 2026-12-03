/* はしご車の放水 — 広場の石だたみ・ぬれた地面・水たまりの映りこみ・影
   カメラの位置は動かない（切り抜きが変わるだけ）ので、地面の模様・ぬれ・水たまりは
   「像面」の座標で絵にしておき、そのまま拡大縮小して重ねられる。 */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U, cam = HS.cam, V = HS.view, SK = HS.sky;
  var GR = HS.ground = {};
  var o = {}, o2 = {};

  /* 像面での範囲：u0..u1、v0..0（地平線） */
  var IU0 = -1.7, IU1 = 2.0, IV0 = -0.9;
  GR.HEDGE_Z = 57;
  var stain, wet, wetX, puddle, rmask, rmaskX;
  var WW = 640, WH = 220;   /* ぬれの絵の大きさ */

  function uvToGround(u, v) { var z = cam.ey / -v; return { x: cam.ex + u * z, z: z }; }

  GR.init = function () {
    var n = U.makeNoise(31), n2 = U.makeNoise(77);
    /* 石の色むら・しみ（遠くはうすく） */
    var SW = 900, SH = 300;
    stain = U.canvas(SW, SH);
    var sx = stain.getContext('2d'), im = sx.createImageData(SW, SH), d = im.data, i, j;
    for (j = 0; j < SH; j++) {
      var v = IV0 * (j + 0.5) / SH;
      v = -v < 0.0005 ? -0.0005 : v;
      for (i = 0; i < SW; i++) {
        var u = IU0 + (IU1 - IU0) * (i + 0.5) / SW, z = cam.ey / -v, x = cam.ex + u * z;
        var near = U.sstep(26, 6, z);
        /* 石1枚ごとの明るさ（0.9m × 0.45m、半分ずらし） */
        var row = Math.floor(z / 0.45), col = Math.floor((x + (row & 1) * 0.45) / 0.9);
        var h = (U.hash2(col, row) - 0.5) * 0.22 * near;
        var big = n.fbm(x * 0.12, z * 0.12, 3) * 0.16 + n2(x * 0.6, z * 0.6) * 0.05 * near;
        var val = h + big;
        var p = (j * SW + i) * 4, c = val > 0 ? 255 : 0;
        d[p] = c; d[p + 1] = c; d[p + 2] = c; d[p + 3] = Math.min(255, Math.abs(val) * 255 * 0.85);
      }
    }
    sx.putImageData(im, 0, 0);

    /* 水たまりのできやすさ（くぼみ）× 映りこみの強さ（浅い角度ほど強い：フレネル） */
    puddle = U.canvas(WW, WH);
    var px = puddle.getContext('2d'), pim = px.createImageData(WW, WH), pd = pim.data;
    for (j = 0; j < WH; j++) {
      var vv = IV0 * (j + 0.5) / WH, zz = cam.ey / -vv;
      var sd = Math.sin(Math.atan(cam.ey / zz)), fr = 0.03 + 0.97 * Math.pow(1 - sd, 5);
      for (i = 0; i < WW; i++) {
        var uu = IU0 + (IU1 - IU0) * (i + 0.5) / WW, xx = cam.ex + uu * zz;
        var pn = n2.fbm(xx * 0.22 + 4, zz * 0.3 - 2, 3);
        var pud = U.sstep(0.04, 0.11, pn);
        var a = Math.min(1, fr * 1.25) * (0.22 + 0.78 * pud);
        var q = (j * WW + i) * 4;
        pd[q] = 255; pd[q + 1] = 255; pd[q + 2] = 255; pd[q + 3] = Math.min(255, a * 255);
      }
    }
    px.putImageData(pim, 0, 0);
    wet = U.canvas(WW, WH); wetX = wet.getContext('2d');
    rmask = U.canvas(WW, WH); rmaskX = rmask.getContext('2d');
    GR.blob = makeBlob();
    GR.clearWet();
  };
  function makeBlob() {
    var c = U.canvas(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return c;
  }
  /* ぬれている範囲（ぬれの絵の画素で）。映りこみはこの中だけ描く */
  var wb = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
  GR.clearWet = function () { wetX.clearRect(0, 0, WW, WH); GR.wetAmt = 0; GR.maskDirty = true; wb.x0 = wb.y0 = 1e9; wb.x1 = wb.y1 = -1e9; };

  /* 乾かす（排水口から水がひいていく）：a は 1 回でへらす割合 */
  GR.dry = function (a) {
    if (GR.wetAmt <= 0) return;
    wetX.globalCompositeOperation = 'destination-out';
    wetX.fillStyle = 'rgba(0,0,0,' + U.clamp(a, 0, 1).toFixed(3) + ')';
    wetX.fillRect(0, 0, WW, WH);
    wetX.globalCompositeOperation = 'source-over';
    GR.wetAmt *= 1 - a;
    if (GR.wetAmt < 0.002) GR.clearWet();
    GR.maskDirty = true;
  };

  /* 地面の点 (x, z) を半径 r[m] だけぬらす（a：濃さ） */
  GR.wetAt = function (x, z, r, a) {
    if (z < 1.8) return;
    var u = (x - cam.ex) / z, v = -cam.ey / z;
    var px = (u - IU0) / (IU1 - IU0) * WW, py = v / IV0 * WH;
    var rw = r / z / (IU1 - IU0) * WW, rh = r * cam.ey / (z * z) / -IV0 * WH;
    rh = Math.max(rh, 0.7);
    if (px + rw < 0 || px - rw > WW) return;
    wetX.globalAlpha = a;
    wetX.drawImage(GR.blob, px - rw, py - rh, rw * 2, rh * 2);
    wetX.globalAlpha = 1;
    if (px - rw < wb.x0) wb.x0 = px - rw;
    if (px + rw > wb.x1) wb.x1 = px + rw;
    if (py - rh < wb.y0) wb.y0 = py - rh;
    if (py + rh > wb.y1) wb.y1 = py + rh;
    GR.wetAmt += a * 0.001;
    GR.maskDirty = true;
  };

  function imgRect() {
    return { x: cam.u2sx(IU0), y: cam.v2sy(0), w: cam.f * (IU1 - IU0), h: cam.f * -IV0 };
  }

  /* ---------- 地面 ---------- */
  GR.drawGround = function (ctx) {
    cam.screen(ctx);
    var yH = cam.oy + cam.f * cam.ey / GR.HEDGE_Z, yB = V.H;
    if (yH >= yB) return;
    /* 石の色：日の光 + 空の光、浅い角度では空の色が少し映る。夕方は日の色を少し強めに */
    var c0 = SK.lit([0.70, 0.67, 0.62], 0, 1, 0);
    c0 = U.mix3(c0, SK.horizon, 0.14);
    c0 = [c0[0] + SK.sun[0] * 0.16 * SK.eve, c0[1] + SK.sun[1] * 0.16 * SK.eve, c0[2] + SK.sun[2] * 0.16 * SK.eve];
    var cFar = U.mix3(c0, SK.haze, 0.35), cNear = U.mix3(c0, [0.5, 0.48, 0.45], 0.12);
    var gr = ctx.createLinearGradient(0, yH, 0, Math.max(yB, yH + 1));
    gr.addColorStop(0, U.css(cFar)); gr.addColorStop(0.18, U.css(c0)); gr.addColorStop(1, U.css(cNear));
    ctx.fillStyle = gr; ctx.fillRect(0, yH, V.W, yB - yH);
    /* 石の色むら */
    var r = imgRect();
    ctx.save();
    ctx.beginPath(); ctx.rect(0, yH, V.W, yB - yH); ctx.clip();
    ctx.globalAlpha = 0.9;
    ctx.drawImage(stain, r.x, r.y, r.w, r.h);
    ctx.globalAlpha = 1;
    drawJoints(ctx, yH, yB);
    drawManhole(ctx);
    ctx.restore();
  };

  /* 目地：横の線（奥行き一定）と、消失点へ向かう縦の線。細かくなりすぎる所はうすく */
  function drawJoints(ctx, yH, yB) {
    var f = cam.f, ey = cam.ey, zFar = GR.HEDGE_Z, i;
    var col = U.css(U.mul3(SK.lit([0.46, 0.44, 0.41], 0, 1, 0), [1, 1, 1]));
    ctx.strokeStyle = col; ctx.lineWidth = 1;
    /* 横の目地 0.45m ごと：間隔が 2.5px 未満の所はかかない */
    var zNear = ey * f / Math.max(1, yB - cam.oy);
    var bands = [[0.45, 0.35, 2.8], [0.45 * 8, 0.6, 1.2]];
    for (var b = 0; b < bands.length; b++) {
      var step = bands[b][0], aMax = bands[b][1];
      var k0 = Math.max(1, Math.floor(zNear / step)), k1 = Math.ceil(zFar / step);
      for (var k = k0; k <= k1; k++) {
        var z = k * step, gap = f * ey * step / (z * z);
        var a = aMax * U.sstep(bands[b][2], bands[b][2] * 3, gap);
        if (a < 0.02) break;
        var y = cam.oy + f * ey / z;
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(V.W, y); ctx.stroke();
      }
    }
    /* 縦の目地 0.9m ごと（2列で半分ずれるので、ここでは 1.8m おきの通し目地と 7.2m の帯） */
    var x0 = cam.ex + cam.sx2u(0) * zFar, x1 = cam.ex + cam.sx2u(V.W) * zFar;
    var yN = yB, zN = Math.max(0.5, ey * f / Math.max(1, yN - cam.oy));
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    for (i = Math.floor(x0 / 1.8); i <= Math.ceil(x1 / 1.8); i++) {
      var x = i * 1.8;
      cam.P(x, 0, zN, o); cam.P(x, 0, zFar, o2);
      if (Math.abs((o2.x - o.x)) > 1e5) continue;
      ctx.moveTo(o.x, o.y); ctx.lineTo(o2.x, o2.y);
    }
    ctx.stroke();
    /* 7.2m ごとの、色のちがう石の帯（地面の大きな模様） */
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = U.css(SK.lit([0.42, 0.40, 0.37], 0, 1, 0));
    ctx.beginPath();
    for (i = Math.floor(x0 / 7.2); i <= Math.ceil(x1 / 7.2); i++) {
      var xa = i * 7.2, xb = xa + 0.6;
      cam.P(xa, 0, zN, o); ctx.moveTo(o.x, o.y);
      cam.P(xb, 0, zN, o); ctx.lineTo(o.x, o.y);
      cam.P(xb, 0, zFar, o); ctx.lineTo(o.x, o.y);
      cam.P(xa, 0, zFar, o); ctx.lineTo(o.x, o.y); ctx.closePath();
    }
    for (var zb = 7.2; zb < zFar; zb += 7.2) {
      var ya = cam.oy + f * ey / zb, yb2 = cam.oy + f * ey / (zb + 0.6);
      if (ya < yH) continue;
      ctx.rect(0, yb2, V.W, ya - yb2);
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /* マンホールのふた（手前の地面） */
  function drawManhole(ctx) {
    var x = -2.2, z = 8.5, r = 0.32;
    cam.P(x, 0, z, o);
    var rx = r * o.s, ry = r * o.s * cam.ey / z;
    if (o.y > V.H + ry || o.y < 0) return;
    ctx.fillStyle = U.css(SK.lit([0.24, 0.23, 0.22], 0, 1, 0));
    ctx.beginPath(); ctx.ellipse(o.x, o.y, rx, ry, 0, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = U.css(SK.lit([0.42, 0.40, 0.37], 0, 1, 0)); ctx.lineWidth = Math.max(1, rx * 0.05);
    ctx.beginPath();
    for (var k = 1; k <= 3; k++) ctx.ellipse(o.x, o.y, rx * k / 4, ry * k / 4, 0, 0, U.TAU);
    ctx.stroke();
  }

  /* ---------- ぬれた地面と映りこみ ---------- */
  GR.updateMask = function () {
    if (!GR.maskDirty) return;
    GR.maskDirty = false;
    rmaskX.globalCompositeOperation = 'copy';
    rmaskX.drawImage(wet, 0, 0);
    rmaskX.globalCompositeOperation = 'destination-in';
    rmaskX.drawImage(puddle, 0, 0);
    rmaskX.globalCompositeOperation = 'source-over';
  };
  /* ぬれている範囲を画面の長方形で（CSS px、画面の外は切る）。なければ null */
  GR.wetRect = function () {
    if (GR.wetAmt <= 0 || wb.x1 < wb.x0) return null;
    var r = imgRect(), yH = cam.oy + cam.f * cam.ey / GR.HEDGE_Z;
    var x0 = Math.max(0, r.x + Math.max(0, wb.x0) / WW * r.w), x1 = Math.min(V.W, r.x + Math.min(WW, wb.x1) / WW * r.w);
    var y0 = Math.max(0, yH, r.y + Math.max(0, wb.y0) / WH * r.h), y1 = Math.min(V.H, r.y + Math.min(WH, wb.y1) / WH * r.h);
    if (x1 - x0 < 1 || y1 - y0 < 1) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  GR.drawWet = function (ctx, dark) {
    var q = GR.wetRect();
    if (!q) return;
    cam.screen(ctx);
    var r = imgRect();
    /* 絵のうち、画面のこの長方形に当たる部分だけを拡大して重ねる */
    var sx = (q.x - r.x) / r.w * WW, sy = (q.y - r.y) / r.h * WH, sw = q.w / r.w * WW, sh = q.h / r.h * WH;
    ctx.globalAlpha = dark;
    ctx.drawImage(wet, sx, sy, sw, sh, q.x, q.y, q.w, q.h);
    ctx.globalAlpha = 1;
  };
  /* 映りこみの面（ふつうの絵を上下さかさに描いたもの）に、水たまりのマスクをかける */
  GR.maskReflection = function (rctx, k) {
    var r = imgRect();
    rctx.setTransform(k, 0, 0, k, 0, 0);
    rctx.globalCompositeOperation = 'destination-in';
    rctx.drawImage(rmask, r.x, r.y, r.w, r.h);
    /* マスクの外側（範囲外）は消す */
    rctx.fillStyle = '#000';
    rctx.globalCompositeOperation = 'destination-out';
    if (r.x > 0) rctx.fillRect(0, r.y, r.x, V.H);
    if (r.x + r.w < V.W) rctx.fillRect(r.x + r.w, r.y, V.W, V.H);
    rctx.globalCompositeOperation = 'source-over';
  };

  /* ---------- 影 ---------- */
  /* 地面の点への影のずれ：高さ y の点の影は (dx, dz) = y * sh */
  GR.shadowDir = function () {
    var el = Math.max(2.2, SK.elDeg) * U.D2R, k = 1 / Math.tan(el);
    return { x: Math.sin(SK.az) * k, z: Math.cos(SK.az) * k };
  };
  /* 点の集まり（x,y,z の配列）の影の凸包を path に足す */
  var hullPts = [];
  GR.hullPath = function (ctx, pts, sd) {
    hullPts.length = 0;
    for (var i = 0; i < pts.length; i += 3) {
      var x = pts[i] + pts[i + 1] * sd.x, z = pts[i + 2] + pts[i + 1] * sd.z;
      z = Math.min(z, GR.HEDGE_Z);
      cam.P(x, 0, z, o);
      hullPts.push([o.x, o.y]);
    }
    var h = hull(hullPts);
    if (h.length < 3) return;
    ctx.moveTo(h[0][0], h[0][1]);
    for (var j = 1; j < h.length; j++) ctx.lineTo(h[j][0], h[j][1]);
    ctx.closePath();
  };
  function cross(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
  function hull(p) {
    p.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var lo = [], up = [], i;
    for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }
  /* 箱の8つの角 */
  GR.boxPts = function (x0, x1, y0, y1, z0, z1) {
    return [x0, y0, z0, x1, y0, z0, x0, y0, z1, x1, y0, z1, x0, y1, z0, x1, y1, z0, x0, y1, z1, x1, y1, z1];
  };
  /* 地面のやわらかな接地の影（車の下など） */
  GR.contact = function (ctx, x, z, rx, rz, a) {
    cam.P(x, 0, z, o);
    var sx = rx * o.s, sy = Math.max(1, rz * o.s * cam.ey / z);
    var gr = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, sx);
    gr.addColorStop(0, 'rgba(20,18,24,' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(20,18,24,0)');
    ctx.save(); ctx.translate(o.x, o.y); ctx.scale(1, sy / sx); ctx.translate(-o.x, -o.y);
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(o.x, o.y, sx, 0, U.TAU); ctx.fill();
    ctx.restore();
  };
  GR.IU0 = IU0; GR.IU1 = IU1; GR.IV0 = IV0;
})(window);
