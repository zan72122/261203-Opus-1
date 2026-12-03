/* 輪転印刷機 — 工場の建物：奥の壁（柱の間 6m ぶんを絵に焼いて並べる）、窓、柱、天井クレーン、床、照明、
   紙ロールの置き場、窓からの光の筋、ほこり */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, cam = RP.cam, D = RP.draw;
  var H = RP.hall = {};
  var WZ = H.wallZ = 7.5;          /* 奥の壁 */
  var BAY = 6;                     /* 柱の間隔 */
  var WIN0 = 4.4, WIN1 = 6.5;      /* 窓の帯（高さ） */
  var TOPY = 10.5;
  var PPM = 70;                    /* 壁の絵の解像度（画素/m） */
  var tiles = [];

  /* 壁の1区画を描く（x 0..6m、y 0..TOPY） */
  function makeTile(variant) {
    var w = BAY * PPM, h = Math.round(TOPY * PPM), c = U.canvas(w, h), x = c.getContext('2d');
    function Y(y) { return h - y * PPM; }
    /* 上の壁（スレートの波板） */
    x.fillStyle = '#b9bdb8'; x.fillRect(0, 0, w, h);
    var i;
    for (i = 0; i < w; i += 9) { x.fillStyle = (i / 9) % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.07)'; x.fillRect(i, 0, 5, Y(WIN1)); }
    /* 窓の帯 */
    var gr = x.createLinearGradient(0, Y(WIN1), 0, Y(WIN0));
    gr.addColorStop(0, '#d9ecfa'); gr.addColorStop(1, '#f2f8fc');
    x.fillStyle = gr; x.fillRect(0, Y(WIN1), w, (WIN1 - WIN0) * PPM);
    /* 遠くの木立と建物（窓の下の方にうすく） */
    x.fillStyle = 'rgba(120,150,140,0.35)';
    x.beginPath(); x.moveTo(0, Y(WIN0));
    for (i = 0; i <= 12; i++) x.lineTo(i * w / 12, Y(WIN0 + 0.35 + 0.25 * Math.sin(i * 1.7 + variant * 2) + 0.15 * Math.sin(i * 3.1)));
    x.lineTo(w, Y(WIN0)); x.closePath(); x.fill();
    /* サッシ */
    x.fillStyle = '#7d8682';
    for (i = 0; i <= 4; i++) x.fillRect(i * w / 4 - 4, Y(WIN1), 8, (WIN1 - WIN0) * PPM);
    x.fillRect(0, Y(WIN1) - 5, w, 10); x.fillRect(0, Y(WIN0) - 6, w, 12); x.fillRect(0, Y((WIN0 + WIN1) / 2) - 3, w, 6);
    /* 窓ガラスの反射 */
    x.fillStyle = 'rgba(255,255,255,0.35)';
    for (i = 0; i < 4; i++) { var x0 = i * w / 4 + 20; x.beginPath(); x.moveTo(x0, Y(WIN1) + 8); x.lineTo(x0 + 26, Y(WIN1) + 8); x.lineTo(x0 + 6, Y(WIN0) - 8); x.lineTo(x0 - 20, Y(WIN0) - 8); x.closePath(); x.fill(); }
    /* 中の壁（縦リブの鋼板） */
    x.fillStyle = '#c8ccc6'; x.fillRect(0, Y(WIN0 - 0.08), w, (WIN0 - 0.08 - 1.6) * PPM);
    for (i = 0; i < w; i += 14) { x.fillStyle = 'rgba(0,0,0,0.08)'; x.fillRect(i, Y(WIN0), 3, (WIN0 - 1.6) * PPM); x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(i + 3, Y(WIN0), 2, (WIN0 - 1.6) * PPM); }
    /* 腰壁（ペンキ） */
    x.fillStyle = '#93a39b'; x.fillRect(0, Y(1.6), w, 1.6 * PPM);
    x.fillStyle = '#6f7f78'; x.fillRect(0, Y(1.6), w, 6);
    x.fillStyle = '#56615c'; x.fillRect(0, Y(0.12), w, 0.12 * PPM);
    /* 配管：緑（水）・銀（空気）・ケーブルラック */
    x.fillStyle = '#4f8a5f'; x.fillRect(0, Y(3.55), w, 12); x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(0, Y(3.55) + 2, w, 3);
    x.fillStyle = '#a9b0b4'; x.fillRect(0, Y(3.85), w, 16); x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(0, Y(3.85) + 3, w, 4);
    x.fillStyle = '#6d7377'; x.fillRect(0, Y(3.2), w, 7);
    for (i = 10; i < w; i += 30) x.fillRect(i, Y(3.2), 3, 12);
    /* 配管の支え */
    x.fillStyle = '#5b6266'; for (i = 60; i < w; i += 140) x.fillRect(i, Y(3.95), 6, 0.5 * PPM);
    if (variant === 1) {
      /* 大きなシャッター */
      var s0 = 1.2 * PPM, s1 = 4.8 * PPM;
      x.fillStyle = '#a7aeb1'; x.fillRect(s0, Y(3.0), s1 - s0, 3.0 * PPM);
      for (i = Y(3.0); i < h; i += 10) { x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(s0, i, s1 - s0, 2); }
      x.fillStyle = '#7d8589'; x.fillRect(s0 - 8, Y(3.15), s1 - s0 + 16, 0.15 * PPM);
      x.fillStyle = '#e2b52c'; x.fillRect(s0, Y(0.25), s1 - s0, 0.25 * PPM);
      x.fillStyle = '#2c2f31'; for (i = s0; i < s1; i += 22) { x.beginPath(); x.moveTo(i, Y(0)); x.lineTo(i + 11, Y(0)); x.lineTo(i + 22, Y(0.25)); x.lineTo(i + 11, Y(0.25)); x.closePath(); x.fill(); }
    } else {
      /* 消火器の箱（赤）と緑の扉 */
      x.fillStyle = '#c8372d'; x.fillRect(4.6 * PPM, Y(1.25), 0.32 * PPM, 0.55 * PPM);
      x.fillStyle = '#e25a4c'; x.fillRect(4.6 * PPM + 3, Y(1.25) + 3, 0.32 * PPM - 6, 8);
      x.fillStyle = '#5d8c74'; x.fillRect(1.6 * PPM, Y(2.1), 0.95 * PPM, 2.1 * PPM);
      x.fillStyle = '#4c7561'; x.fillRect(1.6 * PPM + 6, Y(2.1) + 6, 0.95 * PPM - 12, 2.1 * PPM - 6);
      x.fillStyle = '#d7dcd8'; x.fillRect(1.6 * PPM + 0.75 * PPM, Y(1.05), 8, 4);
      x.fillStyle = 'rgba(220,240,250,0.8)'; x.fillRect(1.6 * PPM + 0.25 * PPM, Y(1.9), 0.45 * PPM, 0.35 * PPM);
    }
    /* クレーンの走行レール（受け梁） */
    x.fillStyle = '#5c6468'; x.fillRect(0, Y(7.35), w, 0.32 * PPM);
    x.fillStyle = '#7b8488'; x.fillRect(0, Y(7.35), w, 5);
    x.fillStyle = '#3d4447'; x.fillRect(0, Y(7.08), w, 4);
    return c;
  }

  H.init = function () {
    tiles = [makeTile(0), makeTile(1)];
    initDust();
  };

  /* ---------- 空の明るさ・時間の色 ---------- */
  H.eve = 0;   /* 0 昼 → 1 夕方 */

  /* ---------- 奥の壁と柱 ---------- */
  function drawWall(ctx) {
    var k = cam.k(WZ), L = RP.light.c, dpr = RP.view.dpr;
    var xa = cam.unx(0, WZ), xb = cam.unx(RP.view.W, WZ);
    var i0 = Math.floor(xa / BAY) - 1, i1 = Math.floor(xb / BAY) + 1;
    var top = cam.sy(TOPY, WZ), bot = cam.sy(0, WZ), tw = BAY * k;
    for (var i = i0; i <= i1; i++) {
      var sx = cam.sx(i * BAY, WZ);
      ctx.drawImage(tiles[(i % 3 === 0 && i !== 0) ? 1 : 0], sx, top, tw + 0.6, bot - top);
    }
    /* 壁の色合い（夕方は窓の光が金色に） */
    var e = H.eve;
    if (e > 0.01 && !(RP.dbgSkip || {}).wglow) {
      /* 夕日の窓：だいだい色に光る */
      var wy0 = cam.sy(WIN1, WZ), wy1 = cam.sy(WIN0, WZ);
      var gw = ctx.createLinearGradient(0, wy0, 0, wy1);
      gw.addColorStop(0, 'rgba(255,180,90,' + (0.55 * e).toFixed(3) + ')'); gw.addColorStop(1, 'rgba(255,120,60,' + (0.6 * e).toFixed(3) + ')');
      ctx.fillStyle = gw; ctx.fillRect(0, wy0, RP.view.W, wy1 - wy0);
      ctx.fillStyle = 'rgba(120,80,60,' + (0.12 * e).toFixed(3) + ')';
      ctx.fillRect(0, top, RP.view.W, wy0 - top);
      ctx.fillStyle = 'rgba(70,50,70,' + (0.12 * e).toFixed(3) + ')';
      ctx.fillRect(0, wy1, RP.view.W, bot - wy1);
    }
    /* 天井より上は暗い梁 */
    if (top > 0) {
      var gr = ctx.createLinearGradient(0, 0, 0, top);
      gr.addColorStop(0, U.lit([0.28, 0.3, 0.32], 1, L)); gr.addColorStop(1, U.lit([0.42, 0.44, 0.45], 1, L));
      ctx.fillStyle = gr; ctx.fillRect(0, 0, RP.view.W, top + 1);
    }
    /* 柱（H形鋼） */
    for (i = i0; i <= i1; i++) {
      var cx = i * BAY;
      D.box(ctx, cx - 0.2, cx + 0.2, 0, TOPY, WZ - 0.45, WZ - 0.02, [0.47, 0.55, 0.6], { kf: 0.9, ks: 0.62 });
      ctx.fillStyle = U.lit([0.36, 0.42, 0.46], 1, L);
      ctx.beginPath(); D.rectZ(ctx, cx - 0.06, 0, cx + 0.06, TOPY, WZ - 0.45); ctx.fill();
      ctx.fillStyle = U.lit([0.6, 0.66, 0.7], 1, L);
      ctx.beginPath(); D.rectZ(ctx, cx - 0.2, 0, cx - 0.17, TOPY, WZ - 0.45); ctx.fill();
      /* 足もとの安全色（黄と黒） */
      ctx.fillStyle = U.lit([0.92, 0.74, 0.18], 1, L);
      ctx.beginPath(); D.rectZ(ctx, cx - 0.2, 0, cx + 0.2, 1.0, WZ - 0.46); ctx.fill();
      ctx.fillStyle = U.lit([0.15, 0.15, 0.16], 1, L);
      ctx.beginPath();
      for (var s = 0; s < 4; s++) {
        var y0 = s * 0.25;
        D.mv(ctx, cx - 0.2, y0, WZ - 0.46); D.ln(ctx, cx - 0.2, y0 + 0.12, WZ - 0.46); D.ln(ctx, cx + 0.2, y0 + 0.25, WZ - 0.46); D.ln(ctx, cx + 0.2, y0 + 0.13, WZ - 0.46); ctx.closePath();
      }
      ctx.fill();
    }
  }

  /* ---------- 床 ---------- */
  function drawFloor(ctx) {
    var L = RP.light.c, Wd = RP.view.W, Hd = RP.view.H;
    var yb = cam.sy(0, WZ);
    var gr = ctx.createLinearGradient(0, yb, 0, Hd), ev = H.eve;
    /* 夕方：奥は金色がかり、手前は少しむらさきに暗く */
    gr.addColorStop(0, U.lit(U.mix3([0.55, 0.62, 0.58], [0.68, 0.6, 0.46], 0.35 * ev), 1, L));
    gr.addColorStop(0.35, U.lit(U.mix3([0.47, 0.55, 0.5], [0.52, 0.5, 0.44], 0.25 * ev), 1, L));
    gr.addColorStop(1, U.lit(U.mix3([0.4, 0.48, 0.44], [0.3, 0.3, 0.4], 0.45 * ev), 1, L));
    ctx.fillStyle = gr; ctx.fillRect(0, yb, Wd, Hd - yb + 1);
    /* 窓のうつりこみ（つやのある床） */
    var xa = cam.unx(0, WZ), xb = cam.unx(Wd, WZ), i0 = Math.floor(xa / BAY) - 1, i1 = Math.floor(xb / BAY) + 1, e = H.eve;
    ctx.fillStyle = e > 0.01 ? U.css(U.mix3([1, 1, 1], [1, 0.75, 0.45], e), 0.10 + 0.06 * e) : 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    for (var i = i0; i <= i1; i++) {
      for (var j = 0; j < 4; j++) {
        var x0 = i * BAY + j * 1.5 + 0.25, x1 = x0 + 1.0;
        D.mv(ctx, x0, 0, WZ - 0.05); D.ln(ctx, x1, 0, WZ - 0.05); D.ln(ctx, x1, 0, WZ - 2.4); D.ln(ctx, x0, 0, WZ - 2.4); ctx.closePath();
      }
    }
    ctx.fill();
    /* 歩く道の線（黄） */
    ctx.fillStyle = U.lit([0.86, 0.72, 0.2], 1, L);
    var lines = [-1.7, -2.75, 1.45, 5.6];
    var xL = cam.unx(-50, -1) - 50, xR = cam.unx(Wd + 50, -1) + 50;
    for (i = 0; i < lines.length; i++) {
      var z = lines[i];
      if (z - cam.z < 0.6) continue;
      ctx.beginPath(); D.flat(ctx, -40, 70, 0, z - 0.05, z + 0.05); ctx.fill();
    }
    /* 横切る線（通路の区切り） */
    for (i = -1; i <= 6; i++) {
      var xx = i * 5 - 2.5;
      ctx.beginPath(); D.flat(ctx, xx - 0.05, xx + 0.05, 0, -2.75, -1.7); ctx.fill();
    }
    /* 床のつなぎ目（うすい線） */
    ctx.strokeStyle = 'rgba(0,0,0,0.06)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (var zz = -6; zz < WZ; zz += 3) { if (zz - cam.z < 0.6) continue; var sy = cam.sy(0, zz); ctx.moveTo(0, sy); ctx.lineTo(Wd, sy); }
    ctx.stroke();
    /* 夕方の日だまり */
    if (e > 0.01 && !(RP.dbgSkip || {}).sun) {
      ctx.fillStyle = 'rgba(255,200,120,' + (0.3 * e).toFixed(3) + ')';
      ctx.beginPath();
      for (i = i0; i <= i1; i++) for (j = 0; j < 4; j++) {
        var sx0 = i * BAY + j * 1.5 + 0.15 - 2.2, sx1 = sx0 + 1.2, zf = 2.6, zn = 0.9;
        D.mv(ctx, sx0, 0, zf); D.ln(ctx, sx1, 0, zf); D.ln(ctx, sx1 - 1.1, 0, zn); D.ln(ctx, sx0 - 1.1, 0, zn); ctx.closePath();
      }
      ctx.fill();
    }
  }

  /* ---------- 置き場の紙ロール（立てて置く） ---------- */
  var stored = [];
  (function () {
    var r = U.rng(7);
    for (var i = 0; i < 9; i++) {
      var x = -9.5 + i * 1.15 + r() * 0.1, z = 5.9 + (i % 2) * 0.25;
      stored.push({ x: x, z: z, y0: 0, R: 0.55, h: 1.0, wrap: r() < 0.7 });
      if (i % 3 !== 2) stored.push({ x: x, z: z, y0: 1.0, R: 0.55, h: 1.0, wrap: r() < 0.6 });
    }
    for (i = 0; i < 4; i++) stored.push({ x: -8.9 + i * 1.15, z: 4.4, y0: 0, R: 0.55, h: 1.0, wrap: true });
    stored.sort(function (a, b) { return (b.z - a.z) || (a.y0 - b.y0); });
  })();
  /* 立てた円筒（上の面はつぶれた楕円で近似） */
  function upright(ctx, o, L) {
    var k = cam.k(o.z), cx = cam.sx(o.x, o.z), y0 = cam.sy(o.y0, o.z), y1 = cam.sy(o.y0 + o.h, o.z);
    var rx = o.R * k, fy = U.clamp((cam.y - (o.y0 + o.h)) / (o.z - cam.z), 0.05, 1), ry = rx * fy;
    var side = o.col || (o.wrap ? [0.66, 0.5, 0.34] : [0.93, 0.92, 0.89]);
    var gr = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
    gr.addColorStop(0, U.lit(side, 0.6, L)); gr.addColorStop(0.35, U.lit(side, 1.0, L)); gr.addColorStop(1, U.lit(side, 0.55, L));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(cx - rx, y1); ctx.lineTo(cx - rx, y0); ctx.ellipse(cx, y0, rx, ry, 0, Math.PI, 0, true); ctx.lineTo(cx + rx, y1); ctx.closePath(); ctx.fill();
    if (o.wrap) { ctx.fillStyle = U.lit([0.55, 0.42, 0.28], 1, L); ctx.fillRect(cx - rx, y1 + (y0 - y1) * 0.12, rx * 2, (y0 - y1) * 0.05); }
    ctx.fillStyle = U.lit(o.lid || (o.wrap ? [0.92, 0.9, 0.86] : [0.95, 0.94, 0.91]), 1.02, L);
    ctx.beginPath(); ctx.ellipse(cx, y1, rx, ry, 0, 0, U.TAU); ctx.fill();
    if (o.lid) { ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = Math.max(0.6, rx * 0.06); ctx.beginPath(); ctx.ellipse(cx, y1, rx * 0.8, ry * 0.8, 0, 0, U.TAU); ctx.stroke(); return; }
    ctx.fillStyle = U.lit([0.55, 0.42, 0.3], 1, L);
    ctx.beginPath(); ctx.ellipse(cx, y1, rx * 0.16, ry * 0.16, 0, 0, U.TAU); ctx.fill();
  }

  /* ---------- 天井の明かり ---------- */
  var lamps = [];
  for (var i = -3; i <= 10; i++) { lamps.push({ x: i * BAY + 3, z: 1.2 }); lamps.push({ x: i * BAY + 3, z: 4.8 }); }
  function drawLamps(ctx, L) {
    var on = H.lampsOn;
    for (var i = 0; i < lamps.length; i++) {
      var o = lamps[i], y = 7.6, k = cam.k(o.z), sx = cam.sx(o.x, o.z), sy = cam.sy(y, o.z);
      if (sx < -80 || sx > RP.view.W + 80 || sy < -60 || sy > RP.view.H) continue;
      var r = 0.32 * k;
      ctx.strokeStyle = U.lit([0.3, 0.3, 0.3], 1, L); ctx.lineWidth = Math.max(0.6, 0.015 * k);
      ctx.beginPath(); ctx.moveTo(sx, sy - r * 0.3); ctx.lineTo(sx, cam.sy(TOPY, o.z)); ctx.stroke();
      ctx.fillStyle = U.lit([0.36, 0.38, 0.4], 1, L);
      ctx.beginPath(); ctx.moveTo(sx - r * 0.25, sy - r * 0.55); ctx.lineTo(sx + r * 0.25, sy - r * 0.55); ctx.lineTo(sx + r, sy); ctx.lineTo(sx - r, sy); ctx.closePath(); ctx.fill();
      var gr = ctx.createRadialGradient(sx, sy + r * 0.1, 0, sx, sy + r * 0.1, r * 2.6);
      gr.addColorStop(0, 'rgba(255,252,236,' + (0.95 * on).toFixed(3) + ')');
      gr.addColorStop(0.18, 'rgba(255,248,220,' + (0.55 * on).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(sx, sy + r * 0.1, r * 2.6, r * 1.3, 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,253,240,' + (0.6 + 0.4 * on).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(sx, sy, r * 0.82, r * 0.16, 0, 0, U.TAU); ctx.fill();
    }
  }
  H.lampsOn = 1;

  /* ---------- 天井クレーン ---------- */
  function drawCrane(ctx, L) {
    var x = -3.2, y = 7.0;
    D.box(ctx, x - 0.35, x + 0.35, y, y + 0.7, -6, WZ - 0.6, [0.93, 0.74, 0.16], { kf: 0.9, ks: 0.7, kt: 1.05 });
    /* 巻き上げ機（トロリー） */
    D.box(ctx, x - 0.55, x + 0.55, y + 0.7, y + 1.15, 2.6, 3.6, [0.86, 0.66, 0.14], { kf: 0.85 });
    ctx.strokeStyle = U.lit([0.25, 0.25, 0.27], 1, L); ctx.lineWidth = Math.max(1, 0.02 * cam.k(3.1));
    ctx.beginPath(); D.mv(ctx, x - 0.08, y, 3.1); D.ln(ctx, x - 0.08, 4.2, 3.1); D.mv(ctx, x + 0.08, y, 3.1); D.ln(ctx, x + 0.08, 4.2, 3.1); ctx.stroke();
    D.box(ctx, x - 0.16, x + 0.16, 3.95, 4.25, 2.95, 3.25, [0.25, 0.26, 0.28]);
    ctx.fillStyle = U.lit([0.92, 0.75, 0.18], 1, L);
    ctx.beginPath(); ctx.arc(cam.sx(x, 3.1), cam.sy(3.78, 3.1), 0.14 * cam.k(3.1), 0.2, Math.PI * 1.6); ctx.lineWidth = 0.05 * cam.k(3.1); ctx.strokeStyle = ctx.fillStyle; ctx.stroke();
  }

  /* ---------- 窓からの光の筋 ---------- */
  function drawShafts(ctx) {
    /* 昼はうすく（回りはじめると消える）、夕方は濃い。1 本のグラデーションでまとめて塗る */
    var e = H.eve, a = 0.03 * (H.day === undefined ? 1 : H.day) + 0.2 * e;
    if (a < 0.006) return;
    var xa = cam.unx(-200, WZ), xb = cam.unx(RP.view.W + 200, WZ), i0 = Math.floor(xa / BAY) - 1, i1 = Math.floor(xb / BAY) + 1;
    var col = U.mix3([1, 0.98, 0.92], [1, 0.78, 0.45], e), dz = 6.2, dx = -2.2 - 1.2 * e;
    var ay = cam.sy((WIN0 + WIN1) / 2, WZ), by = cam.sy(0, WZ - dz);
    var gr = ctx.createLinearGradient(0, ay, 0, by);
    gr.addColorStop(0, U.css(col, a)); gr.addColorStop(0.7, U.css(col, a * 0.45)); gr.addColorStop(1, U.css(col, 0));
    ctx.fillStyle = gr;
    ctx.beginPath();
    for (var i = i0; i <= i1; i++) for (var j = 0; j < 4; j++) {
      var x0 = i * BAY + j * 1.5 + 0.2, x1 = x0 + 1.1;
      D.mv(ctx, x0, WIN1, WZ); D.ln(ctx, x1, WIN1, WZ); D.ln(ctx, x1 + dx, 0.0, WZ - dz); D.ln(ctx, x0 + dx, 0.0, WZ - dz); ctx.closePath();
    }
    ctx.fill();
  }

  /* ---------- ほこり（光の中で光る） ---------- */
  var dust = [];
  function initDust() {
    var r = U.rng(11);
    for (var i = 0; i < 70; i++) dust.push({ u: r(), v: r(), z: r(), ph: r() * 6.28, sp: 0.2 + r() * 0.5 });
  }
  H.drawDust = function (ctx, t) {
    var e = H.eve, a = 0.18 + 0.4 * e;
    var col = e > 0.01 ? U.css(U.mix3([1, 1, 1], [1, 0.82, 0.55], e), 1) : '#fff';
    ctx.fillStyle = col;
    for (var i = 0; i < dust.length; i++) {
      var d = dust[i], z = -1.5 + d.z * 7;
      var xw = cam.unx(0, z) + (cam.unx(RP.view.W, z) - cam.unx(0, z)) * U.wrap(d.u + t * 0.004 * d.sp, 1);
      var yw = 0.4 + U.wrap(d.v + t * 0.006 * d.sp, 1) * 5.5;
      var sx = cam.sx(xw + 0.15 * Math.sin(t * 0.3 + d.ph), z), sy = cam.sy(yw + 0.1 * Math.sin(t * 0.4 + d.ph * 2), z);
      var tw = 0.5 + 0.5 * Math.sin(t * 1.3 + d.ph * 3);
      ctx.globalAlpha = a * tw;
      var r = Math.max(0.5, 0.012 * cam.k(z));
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  };

  /* ---------- 手前の床に置いてある物（引いたときに見える） ---------- */
  /* 寝かせた予備の紙ロール（包装紙とはしのふた）、インキの缶、パレットの上の段ボール、ハンドリフト */
  H.drawFront = function (ctx) {
    var L = RP.light.c, i;
    if (cam.sy(1.2, -6.0) > RP.view.H + 20) return;
    var R = 0.55, wrap = { body: [0.68, 0.52, 0.35], shine: 0.12, cap: [0.93, 0.92, 0.88], kc: 1.0 };
    var rolls = [[2.6, -6.6], [3.8, -6.6], [5.0, -6.6], [3.2, -7.6], [4.4, -7.6]];
    for (i = 0; i < rolls.length; i++) {
      var o = rolls[i];
      wrap.marks = rollCap;
      D.cyl(ctx, o[0], R, R, o[1], o[1] + 1.0, wrap);
    }
    /* インキの缶（4色のふた） */
    var cans = [[9.0, -6.3], [9.7, -6.3], [9.0, -7.0], [9.7, -7.0]];
    var lids = [[0.2, 0.2, 0.22], [0.1, 0.6, 0.88], [0.88, 0.15, 0.5], [0.98, 0.85, 0.1]];
    D.box(ctx, 8.55, 10.15, 0, 0.13, -7.45, -5.85, [0.72, 0.56, 0.36]);
    for (i = 0; i < 4; i++) {
      var c = cans[i];
      upright(ctx, { x: c[0], z: c[1] + 0.2, y0: 0.13, R: 0.29, h: 0.85, wrap: false, col: [0.62, 0.65, 0.68], lid: lids[i] }, L);
    }
    /* 段ボールのパレット */
    D.box(ctx, 27.0, 28.2, 0, 0.13, -7.0, -5.9, [0.72, 0.56, 0.36]);
    for (i = 0; i < 3; i++) for (var j = 0; j < 2; j++) D.box(ctx, 27.05 + i * 0.38, 27.4 + i * 0.38, 0.13 + j * 0.34, 0.45 + j * 0.34, -6.95, -5.95, [0.74, 0.6, 0.42], { kf: 0.9 });
    /* ハンドリフト（黄） */
    D.box(ctx, 13.0, 14.3, 0.02, 0.08, -6.6, -6.45, [0.9, 0.72, 0.15]);
    D.box(ctx, 13.0, 14.3, 0.02, 0.08, -6.05, -5.9, [0.9, 0.72, 0.15]);
    D.box(ctx, 14.3, 14.6, 0.02, 0.35, -6.6, -5.9, [0.9, 0.72, 0.15]);
    ctx.strokeStyle = U.lit([0.25, 0.25, 0.27], 1, L); ctx.lineWidth = Math.max(1, 0.04 * cam.k(-6.25));
    ctx.beginPath(); D.mv(ctx, 14.5, 0.35, -6.25); D.ln(ctx, 14.9, 1.15, -6.25); ctx.stroke();
  };
  function rollCap(ctx, cx, cy, R, a, st) {
    ctx.fillStyle = U.lit([0.55, 0.42, 0.3], 1, RP.light.c);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.16, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = Math.max(0.6, R * 0.02);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.92, 0, U.TAU); ctx.stroke();
  }

  /* 奥のもの（壁・床・置き場・クレーン・明かり）を描く */
  H.drawBack = function (ctx) {
    var L = RP.light.c;
    var sk = RP.dbgSkip || {};
    if (!sk.wall) drawWall(ctx);
    if (!sk.floor) drawFloor(ctx);
    for (var i = 0; i < stored.length; i++) {
      var o = stored[i];
      if (o.y0 === 0 || true) upright(ctx, o, L);
    }
    drawCrane(ctx, L);
    if (!sk.shafts) drawShafts(ctx);
    if (!sk.lamps) drawLamps(ctx, L);
  };
  H.upright = upright;
})(window);
