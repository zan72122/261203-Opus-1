/* 大型フェリーの出港 — フェリー本体（3Dの立体を、見えている面だけ光をつけて描く）
   船の中の座標：a = 前（船首が +）、b = 右舷（+）、y = 上。長さ約193m・幅27m・煙突の上まで約39m */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, V = FE.view, cam = FE.cam, DEG = U.DEG;
  var SH = FE.ship = { x: 0, z: 0, psi: 0, roll: 0, heave: 0, v: 0, radar: 0, lightsOn: 0, stripe: 0, pitch: 0, rise: 0, prop: 0 };
  /* 前後のかたむき（pitch：船首が上で＋）の中心 */
  var PIV = -20;
  SH.PIV = PIV;

  var WHITE = [246, 247, 249];
  var STRIPES = [
    { main: [22, 82, 168], thin: [70, 160, 214], funnel: [22, 82, 168] },
    { main: [24, 128, 96], thin: [120, 196, 120], funnel: [24, 128, 96] },
    { main: [196, 48, 54], thin: [240, 150, 60], funnel: [196, 48, 54] }
  ];
  var BOOT = [34, 42, 66];

  var parts = [];
  function mirrorHalf(half, stemA, stemB) {
    /* 右舷を船尾→船首、船首の先、左舷を船首→船尾 */
    var out = [], i;
    for (i = 0; i < half.length; i++) out.push([half[i][0], half[i][1]]);
    if (stemA !== undefined) out.push([stemA, stemB || 0]);
    for (i = half.length - 1; i >= 0; i--) out.push([half[i][0], -half[i][1]]);
    return out;
  }
  function mirrorVals(half, stem) {
    var out = half.slice();
    if (stem !== undefined) out.push(stem);
    for (var i = half.length - 1; i >= 0; i--) out.push(half[i]);
    return out;
  }
  /* 立体（下の形と上の形をつなぐ） */
  function loft(o) {
    var n = o.bot.length, p = {
      name: o.name, n: n, bot: o.bot, top: o.top || o.bot,
      y0: typeof o.y0 === 'number' ? fill(n, o.y0) : o.y0, y1: typeof o.y1 === 'number' ? fill(n, o.y1) : o.y1,
      paint: o.paint || WHITE, bands: o.bands || null, win: o.win || null, side: o.side || 0, faces: [],
      kind: o.kind || 'loft', dark: o.dark || 0
    };
    p.ymin = Math.min.apply(null, p.y0); p.ymax = Math.max.apply(null, p.y1);
    /* まん中 */
    var ca = 0, cb = 0, i;
    for (i = 0; i < n; i++) { ca += p.bot[i][0]; cb += p.bot[i][1]; }
    ca /= n; cb /= n;
    for (i = 0; i < n; i++) {
      var j = (i + 1) % n;
      var B0 = [p.bot[i][0], p.bot[i][1], p.y0[i]], B1 = [p.bot[j][0], p.bot[j][1], p.y0[j]], T0 = [p.top[i][0], p.top[i][1], p.y1[i]];
      /* 法線（a, b, y） */
      var ea = [B1[0] - B0[0], B1[1] - B0[1], B1[2] - B0[2]], eb = [T0[0] - B0[0], T0[1] - B0[1], T0[2] - B0[2]];
      var na = ea[1] * eb[2] - ea[2] * eb[1], nb = ea[2] * eb[0] - ea[0] * eb[2], ny = ea[0] * eb[1] - ea[1] * eb[0];
      var nl = Math.hypot(na, nb, ny); if (nl < 1e-9) continue;
      na /= nl; nb /= nl; ny /= nl;
      var ma = (B0[0] + B1[0]) / 2 - ca, mb = (B0[1] + B1[1]) / 2 - cb;
      if (ma * na + mb * nb < 0) { na = -na; nb = -nb; ny = -ny; }
      var len = Math.hypot(B1[0] - B0[0], B1[1] - B0[1]);
      p.faces.push({ i: i, j: j, na: na, nb: nb, ny: ny, len: len, front: Math.abs(na) > 0.5 && (B0[0] + B1[0]) / 2 > ca });
    }
    var hs = [0, 1];
    if (p.bands) for (i = 0; i < p.bands.length; i++) hs.push(p.bands[i][0], p.bands[i][1]);
    p.H = n;
    p.px = new Float32Array(n * 2); p.py = new Float32Array(n * 2); p.pz = new Float32Array(n * 2);
    p.wx = new Float32Array(n * 2); p.wy = new Float32Array(n * 2); p.wz = new Float32Array(n * 2);
    parts.push(p);
    return p;
  }
  function fill(n, v) { var a = []; for (var i = 0; i < n; i++) a.push(v); return a; }

  /* ---------- 形を作る ---------- */
  var HULL;
  function build() {
    parts.length = 0;
    var wl = [[-92.5, 12.4], [-86, 13.2], [-60, 13.5], [20, 13.5], [42, 13.15], [57, 11.8], [69, 9.2], [79, 5.9], [85.5, 2.9]];
    var dk = [[-96.2, 12.9], [-88, 13.5], [-60, 13.5], [20, 13.5], [42, 13.5], [57, 12.9], [69, 11.1], [80, 7.9], [89.5, 4.0]];
    var dh = [13.2, 13.2, 13.2, 13.2, 13.4, 13.9, 14.6, 15.4, 15.9];
    HULL = loft({
      name: 'hull', bot: mirrorHalf(wl, 88.6), top: mirrorHalf(dk, 96.6), y0: 0, y1: mirrorVals(dh, 16.1),
      bands: [[0, 0.95, 'boot'], [5.7, 7.75, 'main'], [8.35, 8.95, 'thin']]
    });
    /* 水の中の船底（赤い塗料）。ふだんは水に隠れ、軽いときやかたむいたときに見える */
    var wlK = [];
    for (var q = 0; q < wl.length; q++) wlK.push([wl[q][0] * (wl[q][0] < 0 ? 0.985 : 0.955), wl[q][1] * 0.8]);
    loft({ name: 'keel', bot: mirrorHalf(wlK, 84.5), top: mirrorHalf(wl, 88.6), y0: -4.8, y1: 0, paint: [184, 62, 52] });
    /* かじ */
    loft({ name: 'rudder', bot: [[-97.5, -0.45], [-92, -0.45], [-92, 0.45], [-97.5, 0.45]], y0: -4.4, y1: -0.9, paint: [184, 62, 52] });
    /* 上の段（客室）：前は丸い */
    function tier(name, a0, a1, hw, y0, y1, win, round) {
      var r = round || 11, half = [[a0, hw], [a1 - r, hw]];
      for (var k = 1; k <= 4; k++) {
        var th = k / 4 * Math.PI / 2;
        half.push([a1 - r + Math.sin(th) * r, Math.cos(th) * hw * (k < 4 ? 1 : 0.25) + (k === 4 ? 0 : 0)]);
      }
      half[half.length - 1][1] = hw * 0.24;
      return loft({ name: name, bot: mirrorHalf(half, a1 + 0.4), y0: y0, y1: y1, win: win });
    }
    tier('t1', -85, 67.5, 13.5, 13.2, 16.4, { y0: 0.95, y1: 2.45, step: 2.5, frontY0: 0.6, frontY1: 2.8 });
    tier('t2', -77, 65, 13.5, 16.4, 19.6, { y0: 0.95, y1: 2.45, step: 2.5, frontY0: 0.6, frontY1: 2.8 });
    tier('t3', -63, 62, 13.2, 19.6, 22.8, { y0: 0.95, y1: 2.45, step: 2.5, frontY0: 0.6, frontY1: 2.8 });
    tier('t4', -47, 58.5, 12.4, 22.8, 26.0, { y0: 0.95, y1: 2.45, step: 2.8, frontY0: 0.6, frontY1: 2.8 });
    tier('bridge', 34, 55.5, 10.6, 26.0, 29.4, { y0: 1.25, y1: 2.85, step: 1.9, frontY0: 1.1, frontY1: 2.95, bridge: true }, 8);
    /* 煙突のまわりの部屋 */
    loft({ name: 'casing', bot: mirrorHalf([[-36, 7.2], [-8, 7.2], [-4, 4]], -2.5), y0: 26.0, y1: 27.6 });
    /* 煙突（だ円、うしろへ傾く） */
    var fb = [], ft = [], N = 14;
    for (var i = 0; i < N; i++) {
      var th = i / N * Math.PI * 2;
      fb.push([-22 + Math.cos(th) * 7.0, Math.sin(th) * 4.4]);
      ft.push([-24.8 + Math.cos(th) * 6.0, Math.sin(th) * 3.9]);
    }
    loft({ name: 'funnel', bot: fb, top: ft, y0: 27.6, y1: 39.2, kind: 'funnel', bands: [[33.0, 35.6, 'fun'], [38.0, 39.2, 'cap']] });
    /* ブリッジの両わきに張り出した翼 */
    loft({ name: 'wingS', bot: [[47, 10.4], [54.5, 10.4], [54.5, 13.7], [47, 13.7]], y0: 26.2, y1: 29.0, side: 1, win: { y0: 1.0, y1: 2.5, step: 2.5, onlyOut: true } });
    loft({ name: 'wingP', bot: [[47, -13.7], [54.5, -13.7], [54.5, -10.4], [47, -10.4]], y0: 26.2, y1: 29.0, side: -1, win: { y0: 1.0, y1: 2.5, step: 2.5, onlyOut: true } });
    /* 救助艇（オレンジ） */
    [[-12, 1], [-12, -1], [20, 1], [20, -1]].forEach(function (q) {
      var s = q[1], b0 = s * 13.8, b1 = s * 16.4, a0 = q[0] - 4.2, a1 = q[0] + 4.2;
      var bot = s > 0 ? [[a0, b0], [a1, b0], [a1 + 1.2, (b0 + b1) / 2], [a1, b1], [a0, b1], [a0 - 1.2, (b0 + b1) / 2]]
        : [[a0, b1], [a1, b1], [a1 + 1.2, (b0 + b1) / 2], [a1, b0], [a0, b0], [a0 - 1.2, (b0 + b1) / 2]];
      loft({ name: 'boat', bot: bot, y0: 20.0, y1: 22.4, side: s, paint: [255, 120, 30] });
    });
    /* 救命いかだの箱（白い筒が並ぶ台） */
    [1, -1].forEach(function (s) {
      loft({ name: 'rafts', bot: s > 0 ? [[-56, 13.5], [-30, 13.5], [-30, 14.6], [-56, 14.6]] : [[-56, -14.6], [-30, -14.6], [-30, -13.5], [-56, -13.5]], y0: 20.6, y1: 21.8, side: s, paint: [236, 236, 232] });
    });
  }

  /* ---------- 毎フレーム ---------- */
  var FX = 0, FZ = 1, SX = 1, SZ = 0, CR = 1, SR = 0, CP = 1, SP = 0;
  /* 船の中の点 (a, b, y) → 世界。前後のかたむき → 横のかたむき → 上下 の順 */
  function xfv(a, b, y, o) {
    var da = a - PIV, a2 = PIV + da * CP - y * SP, y2 = y * CP + da * SP;
    var bb = b * CR - y2 * SR;
    o.x = SH.x + a2 * FX + bb * SX; o.y = y2 * CR + b * SR + SH.heave + SH.rise; o.z = SH.z + a2 * FZ + bb * SZ;
    return o;
  }
  SH.prep = function () {
    FX = Math.sin(SH.psi); FZ = Math.cos(SH.psi); SX = FZ; SZ = -FX;
    CR = Math.cos(SH.roll); SR = Math.sin(SH.roll); CP = Math.cos(SH.pitch); SP = Math.sin(SH.pitch);
  };
  var TW = {};
  function toWorld(a, b, y, p, k) {
    xfv(a, b, y, TW);
    p.wx[k] = TW.x; p.wy[k] = TW.y; p.wz[k] = TW.z;
  }
  var PP = {};
  function projectPart(p) {
    var n = p.n;
    for (var i = 0; i < n; i++) {
      toWorld(p.bot[i][0], p.bot[i][1], p.y0[i], p, i);
      toWorld(p.top[i][0], p.top[i][1], p.y1[i], p, i + n);
    }
    for (i = 0; i < n * 2; i++) {
      cam.proj(p.wx[i], p.wy[i], p.wz[i], PP);
      p.px[i] = PP.x; p.py[i] = PP.y; p.pz[i] = PP.z;
    }
  }
  /* 面の上の点（i→j の割合 u、高さ y）を画面に */
  var Q1 = {};
  function facePt(p, i, j, u, y, o) {
    var n = p.n;
    var a = U.lerp(p.bot[i][0], p.bot[j][0], u), b = U.lerp(p.bot[i][1], p.bot[j][1], u);
    var at = U.lerp(p.top[i][0], p.top[j][0], u), bt = U.lerp(p.top[i][1], p.top[j][1], u);
    var y0 = U.lerp(p.y0[i], p.y0[j], u), y1 = U.lerp(p.y1[i], p.y1[j], u);
    var f = (y - y0) / (y1 - y0);
    var aa = U.lerp(a, at, f), bb = U.lerp(b, bt, f);
    xfv(aa, bb, y, TW);
    return cam.proj(TW.x, TW.y, TW.z, o);
  }

  var C = [0, 0, 0], C2 = [0, 0, 0], HZ = [0, 0, 0], GL = [0, 0, 0];
  var A0 = {}, A1 = {}, B0 = {}, B1 = {};
  var litPath = [];
  function visible(p, f) {
    var nx = f.na * FX + f.nb * SX, nz = f.na * FZ + f.nb * SZ, ny = f.ny;
    var i = f.i, j = f.j, n = p.n;
    var mx = (p.wx[i] + p.wx[j] + p.wx[i + n] + p.wx[j + n]) * 0.25;
    var my = (p.wy[i] + p.wy[j] + p.wy[i + n] + p.wy[j + n]) * 0.25;
    var mz = (p.wz[i] + p.wz[j] + p.wz[i + n] + p.wz[j + n]) * 0.25;
    var ey = cam.mirror ? -cam.ey : cam.ey;
    f.wx = nx; f.wy = ny; f.wz = nz;
    return (cam.ex - mx) * nx + (ey - my) * ny + (cam.ez - mz) * nz > 0;
  }
  function quadPts(ax, ay, bx, by, cx, cy, dx, dy) { return [ax, ay, bx, by, cx, cy, dx, dy]; }
  function fillQuad(ctx, a, b, c, d) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill(); }

  function paintOf(p, which) {
    var st = STRIPES[SH.stripe % STRIPES.length];
    if (which === 'boot') return BOOT;
    if (which === 'main') return st.main;
    if (which === 'thin') return st.thin;
    if (which === 'fun') return st.funnel;
    if (which === 'cap') return [30, 32, 36];
    return p.paint;
  }

  var hz = 0, night = 0;
  function drawPart(ctx, p) {
    var n = p.n, k;
    for (k = 0; k < p.faces.length; k++) {
      var f = p.faces[k];
      if (!visible(p, f)) continue;
      var i = f.i, j = f.j;
      if (p.pz[i] < 2 || p.pz[j] < 2) continue;
      FE.shade(p.paint, f.wx, f.wy, f.wz, C);
      /* 下の方は少し暗い（海の照り返しが少ない） */
      U.mix(C, HZ, hz, C);
      ctx.fillStyle = U.rgb(C);
      ctx.beginPath();
      ctx.moveTo(p.px[i], p.py[i]); ctx.lineTo(p.px[j], p.py[j]); ctx.lineTo(p.px[j + n], p.py[j + n]); ctx.lineTo(p.px[i + n], p.py[i + n]);
      ctx.closePath(); ctx.fill();
      if (p.bands) {
        for (var b = 0; b < p.bands.length; b++) {
          var bd = p.bands[b];
          FE.shade(paintOf(p, bd[2]), f.wx, f.wy, f.wz, C2); U.mix(C2, HZ, hz, C2);
          ctx.fillStyle = U.rgb(C2);
          facePt(p, i, j, 0, bd[0], A0); facePt(p, i, j, 1, bd[0], A1);
          facePt(p, i, j, 1, Math.min(bd[1], U.lerp(p.y1[i], p.y1[j], 1)), B1); facePt(p, i, j, 0, Math.min(bd[1], p.y1[i]), B0);
          fillQuad(ctx, A0, A1, B1, B0);
        }
      }
      if (p.win && !(p.win.onlyOut && Math.abs(f.nb) < 0.7)) windows(ctx, p, f);
      /* 面の境目のうすい影（立体らしく） */
      if (p.name !== 'funnel' && f.len > 3 && !cam.mirror) {
        ctx.strokeStyle = 'rgba(40,50,70,' + (0.12 * (1 - hz)).toFixed(3) + ')';
        ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.moveTo(p.px[i + n], p.py[i + n]); ctx.lineTo(p.px[j + n], p.py[j + n]); ctx.stroke();
      }
    }
  }

  /* 窓：ガラスの帯 ＋ 白い柱 ＋ 夜は明かり */
  var MUL = [];
  function windows(ctx, p, f) {
    var w = p.win, i = f.i, j = f.j;
    var big = f.front || f.len < 8;
    var wy0 = (big ? w.frontY0 || w.y0 : w.y0), wy1 = (big ? w.frontY1 || w.y1 : w.y1);
    var base0 = U.lerp(p.y0[i], p.y0[j], 0);
    var e = FE.sky.env;
    /* ガラスの色：空が映った暗い青。日がガラスに当たると夕日色に光る */
    var dsun = f.wx * e.sunDir[0] + f.wz * e.sunDir[2];
    FE.sky.colAt(14, GL); U.mix(GL, [26, 40, 58], 0.62, GL);
    var glare = Math.max(0, dsun) * U.smooth(0.7, 1.0, e.S) * e.sunI;
    if (glare > 0) U.mix(GL, [255, 170, 90], Math.min(0.75, glare * 1.1), GL);
    if (w.bridge) U.mix(GL, [20, 28, 40], 0.3, GL);
    U.mix(GL, HZ, hz, GL);
    ctx.fillStyle = U.rgb(GL);
    facePt(p, i, j, 0, base0 + wy0, A0); facePt(p, i, j, 1, base0 + wy0, A1);
    facePt(p, i, j, 1, base0 + wy1, B1); facePt(p, i, j, 0, base0 + wy1, B0);
    fillQuad(ctx, A0, A1, B1, B0);
    /* 柱（窓の区切り） */
    var cnt = Math.max(1, Math.round(f.len / w.step));
    if (A0.s * w.step < 1.6 && !night) return;
    MUL.length = 0;
    for (var m = 0; m <= cnt; m++) {
      var u = m / cnt;
      facePt(p, i, j, u, base0 + wy0, A0); facePt(p, i, j, u, base0 + wy1, B0);
      MUL.push(A0.x, A0.y, B0.x, B0.y);
    }
    if (night > 0.02 && !w.bridge) {
      for (m = 0; m < cnt; m++) {
        var hsh = U.hash(i * 131 + m * 7 + (p.name.charCodeAt(1) * 17));
        if (hsh > night * 0.95) continue;
        litPath.push(MUL[m * 4], MUL[m * 4 + 1], MUL[m * 4 + 4], MUL[m * 4 + 5], MUL[m * 4 + 6], MUL[m * 4 + 7], MUL[m * 4 + 2], MUL[m * 4 + 3]);
      }
    }
    if (A0.s * w.step >= 1.6) {
      FE.shade(WHITE, f.wx, f.wy, f.wz, C); U.mix(C, HZ, hz, C);
      ctx.strokeStyle = U.rgb(C);
      ctx.lineWidth = Math.max(0.5, Math.min(1.6, A0.s * 0.28));
      ctx.beginPath();
      for (m = 1; m < cnt; m++) { ctx.moveTo(MUL[m * 4], MUL[m * 4 + 1]); ctx.lineTo(MUL[m * 4 + 2], MUL[m * 4 + 3]); }
      ctx.stroke();
    }
  }

  /* 船の上の細いもの（マスト・レーダー・手すり） */
  var M0 = {}, M1 = {};
  function line3(ctx, a0, b0, y0, a1, b1, y1) {
    xfv(a0, b0, y0, TW); cam.proj(TW.x, TW.y, TW.z, M0);
    xfv(a1, b1, y1, TW); cam.proj(TW.x, TW.y, TW.z, M1);
    ctx.moveTo(M0.x, M0.y); ctx.lineTo(M1.x, M1.y);
  }
  SH.local = xfv;
  SH.line3 = line3;
  function mast(ctx) {
    FE.shade([60, 64, 72], -0.6, 0.3, -0.6, C); U.mix(C, HZ, hz, C);
    ctx.strokeStyle = U.rgb(C);
    var s = cam.F / Math.max(30, Math.hypot(SH.x - cam.ex, SH.z - cam.ez));
    ctx.lineWidth = Math.max(0.7, 0.45 * s);
    ctx.beginPath();
    line3(ctx, 45, 0, 29.4, 44, 0, 39.0);
    line3(ctx, 44.6, -3.4, 36.2, 44.6, 3.4, 36.2);
    line3(ctx, 46, 0, 29.4, 46, 0, 33.0); line3(ctx, 43.6, -1.6, 33.6, 46.2, 1.6, 33.6);
    /* 後ろのマスト（煙突の前） */
    line3(ctx, -10, 0, 27.6, -10, 0, 34.5);
    ctx.stroke();
    /* レーダー（回る） */
    var r = SH.radar, ca = Math.cos(r) * 2.6, cb = Math.sin(r) * 2.6;
    ctx.lineWidth = Math.max(0.8, 0.7 * s);
    ctx.beginPath(); line3(ctx, 45 - ca, -cb, 34.6, 45 + ca, cb, 34.6); ctx.stroke();
    /* 手すり（船尾のデッキ） */
    FE.shade(WHITE, 0, 0.5, 0, C); U.mix(C, HZ, hz, C);
    ctx.strokeStyle = U.rgb(C); ctx.lineWidth = Math.max(0.4, 0.12 * s);
    ctx.beginPath();
    line3(ctx, -96, -12.8, 14.3, -85, -13.5, 14.3); line3(ctx, -96, 12.8, 14.3, -85, 13.5, 14.3); line3(ctx, -96, -12.8, 14.3, -96, 12.8, 14.3);
    line3(ctx, -85, -13.5, 17.5, -77, -13.5, 17.5); line3(ctx, -85, 13.5, 17.5, -77, 13.5, 17.5); line3(ctx, -85, -13.5, 17.5, -85, 13.5, 17.5);
    line3(ctx, -77, -13.5, 20.7, -63, -13.2, 20.7); line3(ctx, -77, 13.5, 20.7, -63, 13.2, 20.7); line3(ctx, -77, -13.5, 20.7, -77, 13.5, 20.7);
    ctx.stroke();
  }

  /* 船尾の扉（車の出入り口）と、船首の錨・係留口 */
  function decals(ctx) {
    var ey = cam.mirror ? -cam.ey : cam.ey;
    /* 船尾：法線 -a */
    var nx = -FX, nz = -FZ, P = {};
    SH.local(-94, 0, 7, P);
    if ((cam.ex - P.x) * nx + (cam.ez - P.z) * nz > 0) {
      ctx.strokeStyle = 'rgba(60,70,90,0.55)'; ctx.lineWidth = Math.max(0.5, 0.15 * cam.F / Math.max(30, Math.hypot(P.x - cam.ex, P.z - cam.ez)));
      ctx.beginPath();
      line3(ctx, -96.0, -6.5, 1.4, -96.0, 6.5, 1.4); line3(ctx, -96.0, 6.5, 1.4, -96.1, 6.5, 10.5);
      line3(ctx, -96.1, 6.5, 10.5, -96.1, -6.5, 10.5); line3(ctx, -96.1, -6.5, 10.5, -96.0, -6.5, 1.4);
      ctx.stroke();
    }
    /* 錨（両舷） */
    [1, -1].forEach(function (s) {
      var sx = SX * s, sz = SZ * s;
      SH.local(80, s * 8, 11, P);
      if ((cam.ex - P.x) * (sx * 0.9 + FX * 0.4) + (cam.ez - P.z) * (sz * 0.9 + FZ * 0.4) <= 0) return;
      ctx.fillStyle = 'rgba(36,40,48,0.85)';
      ctx.beginPath();
      var Q = {};
      SH.local(78.5, s * 8.4, 12.4, Q); ctx.moveTo(Q.x, Q.y);
      SH.local(81.5, s * 7.2, 12.4, Q); ctx.lineTo(Q.x, Q.y);
      SH.local(81.0, s * 7.4, 9.6, Q); ctx.lineTo(Q.x, Q.y);
      SH.local(79.0, s * 8.3, 9.9, Q); ctx.lineTo(Q.x, Q.y);
      ctx.closePath(); ctx.fill();
    });
  }

  /* ---------- 水面で切る（水の中の船底は見えない） ---------- */
  var WLX = [], WLY = [], PW = {};
  function waterClip(ctx) {
    var wl = HULL.bot, n = wl.length, i, iL = 0, iR = 0;
    for (i = 0; i < n; i++) {
      xfv(wl[i][0], wl[i][1], 0, TW); cam.proj(TW.x, 0, TW.z, PW);
      if (PW.z < 3) return false;
      WLX[i] = PW.x; WLY[i] = PW.y;
      if (PW.x < WLX[iL]) iL = i; if (PW.x > WLX[iR]) iR = i;
    }
    /* L→R の2本の道のうち、手前（画面の下）側を使う。映り込みは上側 */
    var sa = 0, na = 0, sb = 0, nb = 0;
    for (i = iL; i !== iR; i = (i + 1) % n) { sa += WLY[i]; na++; }
    for (i = iL; i !== iR; i = (i - 1 + n) % n) { sb += WLY[i]; nb++; }
    var fwd = (sa / Math.max(1, na) > sb / Math.max(1, nb)) !== cam.mirror;
    var BIG = 1e5, yb = cam.mirror ? -BIG : BIG;
    ctx.beginPath();
    ctx.moveTo(WLX[iL], WLY[iL]); ctx.lineTo(WLX[iL], yb); ctx.lineTo(-BIG, yb); ctx.lineTo(-BIG, -yb);
    ctx.lineTo(BIG, -yb); ctx.lineTo(BIG, yb); ctx.lineTo(WLX[iR], yb); ctx.lineTo(WLX[iR], WLY[iR]);
    /* R から L へ、選んだ道を逆にたどる */
    if (fwd) { for (i = iR; i !== iL; i = (i - 1 + n) % n) ctx.lineTo(WLX[i], WLY[i]); }
    else { for (i = iR; i !== iL; i = (i + 1) % n) ctx.lineTo(WLX[i], WLY[i]); }
    ctx.closePath();
    ctx.clip();
    return true;
  }

  /* ---------- 車の甲板（船体の横の大きな窓。中に車が見える） ---------- */
  var DECK = { a0: -84, a1: 44, y0: 9.2, y1: 12.7 };
  SH.DECK = DECK;
  var visSide = -1;
  function deckFaceVisible(side) {
    xfv(-20, side * 13.5, 10, TW);
    var nx = SX * side, nz = SZ * side, ey = cam.mirror ? -cam.ey : cam.ey;
    return (cam.ex - TW.x) * nx + (cam.ez - TW.z) * nz > 0 && ey === ey;
  }
  function deckQuad(ctx, a0, a1, y0, y1, b) {
    facePtL(a0, b, y0, A0); facePtL(a1, b, y0, A1); facePtL(a1, b, y1, B1); facePtL(a0, b, y1, B0);
    ctx.beginPath(); ctx.moveTo(A0.x, A0.y); ctx.lineTo(A1.x, A1.y); ctx.lineTo(B1.x, B1.y); ctx.lineTo(B0.x, B0.y); ctx.closePath();
  }
  function facePtL(a, b, y, o) { xfv(a, b, y, TW); return cam.proj(TW.x, TW.y, TW.z, o); }
  SH.proj = facePtL;
  var DC = [0, 0, 0];
  function carDeck(ctx, side) {
    if (!deckFaceVisible(side)) return;
    var b = side * 13.56, e = FE.sky.env;
    /* 中の暗がり（夜は明かり） */
    FE.shade([86, 94, 108], 0, 0.2, 0, DC); U.mix(DC, HZ, hz, DC);
    if (night > 0.02) U.mix(DC, [250, 214, 150], night * 0.55, DC);
    ctx.fillStyle = U.rgb(DC);
    deckQuad(ctx, DECK.a0, DECK.a1, DECK.y0, DECK.y1, b); ctx.fill();
    if (cam.mirror) return;
    ctx.save();
    ctx.clip();
    /* 天井の影 */
    ctx.fillStyle = 'rgba(20,24,34,0.35)';
    deckQuad(ctx, DECK.a0, DECK.a1, DECK.y1 - 0.7, DECK.y1, b); ctx.fill();
    if (FE.cars) FE.cars.drawInShip(ctx, side);
    ctx.restore();
    /* 柱（車をとめる場所の区切り） */
    FE.shade(WHITE, SX * side, 0, SZ * side, C); U.mix(C, HZ, hz, C);
    ctx.fillStyle = U.rgb(C);
    for (var a = DECK.a0; a <= DECK.a1 + 0.1; a += 16) {
      deckQuad(ctx, a - (a === DECK.a0 ? 0 : 0.7), a + (a >= DECK.a1 - 0.1 ? 0 : 0.7), DECK.y0, DECK.y1, b); ctx.fill();
    }
    /* ふち */
    ctx.strokeStyle = 'rgba(40,50,70,0.35)'; ctx.lineWidth = 0.8;
    deckQuad(ctx, DECK.a0, DECK.a1, DECK.y0, DECK.y1, b); ctx.stroke();
  }

  /* スクリュー（船尾が持ち上がったときだけ見える。回る） */
  function propeller(ctx, side) {
    xfv(-90, 0, -2.6, TW);
    if (TW.y < -3.4) return;
    var P = {}; cam.proj(TW.x, TW.y, TW.z, P); if (P.z < 3) return;
    var r = 2.0 * P.s, ang = SH.prop;
    ctx.fillStyle = 'rgb(200,160,70)';
    for (var k = 0; k < 4; k++) {
      var t = ang + k * Math.PI / 2, cx = P.x + Math.cos(t) * r * 0.5, cy = P.y + Math.sin(t) * r * 0.5 * 0.9;
      ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.5, r * 0.2, t, 0, U.TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgb(150,120,60)';
    ctx.beginPath(); ctx.arc(P.x, P.y, r * 0.18, 0, U.TAU); ctx.fill();
  }

  /* 描く順番：目より上の段は上から、目より下は下から、またぐものは最後 */
  var order = [];
  SH.draw = function (ctx) {
    SH.prep();
    var dist = Math.hypot(SH.x - cam.ex, SH.z - cam.ez);
    hz = FE.harbor.hazeAmt(dist) * (cam.mirror ? 0.6 : 1) * (1 - 0.65 * U.smooth(0.7, 1.0, FE.sky.env.S));
    FE.land.hazeCol(HZ);
    night = SH.lightsOn;
    litPath.length = 0;
    var ey = cam.mirror ? -cam.ey : cam.ey;
    /* どちらの舷が見えているか */
    var side = ((cam.ex - SH.x) * SX + (cam.ez - SH.z) * SZ) > 0 ? 1 : -1;
    if (!cam.mirror) visSide = side;
    order.length = 0;
    var i, p;
    for (i = 0; i < parts.length; i++) { p = parts[i]; projectPart(p); }
    ctx.save();
    waterClip(ctx);
    var above = [], below = [], mid = [], far = [], near = [];
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      if (p.side) { (p.side === side ? near : far).push(p); continue; }
      if (p.ymin >= ey) above.push(p); else if (p.ymax <= ey) below.push(p); else mid.push(p);
    }
    above.sort(function (a, b) { return b.ymin - a.ymin; });
    below.sort(function (a, b) { return a.ymin - b.ymin; });
    for (i = 0; i < far.length; i++) drawPart(ctx, far[i]);
    for (i = 0; i < above.length; i++) {
      if (above[i].name === 'funnel') { ctx.beginPath(); mastBefore(ctx); }
      drawPart(ctx, above[i]);
    }
    for (i = 0; i < below.length; i++) drawPart(ctx, below[i]);
    for (i = 0; i < mid.length; i++) drawPart(ctx, mid[i]);
    for (i = 0; i < near.length; i++) drawPart(ctx, near[i]);
    carDeck(ctx, side);
    if (!cam.mirror) { decals(ctx); propeller(ctx, side); }
    /* 窓の明かり */
    if (litPath.length) {
      ctx.fillStyle = U.rgb([255, 222, 160], Math.min(1, night * 1.2));
      ctx.beginPath();
      for (i = 0; i < litPath.length; i += 8) {
        ctx.moveTo(litPath[i], litPath[i + 1]); ctx.lineTo(litPath[i + 2], litPath[i + 3]);
        ctx.lineTo(litPath[i + 4], litPath[i + 5]); ctx.lineTo(litPath[i + 6], litPath[i + 7]); ctx.closePath();
      }
      ctx.fill();
    }
    if (!cam.mirror && FE.fx && FE.fx.drawStreamers) FE.fx.drawStreamers(ctx);
    ctx.restore();
  };

  /* ---------- さわった場所：船体（a の位置）／上の部屋・煙突／なし ---------- */
  var HW = {}, HD = {}, HT = {}, HIT = { zone: null, a: 0 };
  SH.hit = function (x, y) {
    SH.prep();
    HIT.zone = null;
    var side = visSide, b = side * 13.4, prevX = null, prevA = 0;
    var pw = {}, pd = {}, pt = {}, qw = {}, qd = {}, qt = {};
    for (var a = -96; a <= 96.01; a += 6) {
      facePtL(a, b, 0, qw); facePtL(a, b, 13.4, qd); facePtL(a, 0, 39, qt);
      if (qw.z < 3) { prevX = null; continue; }
      if (prevX !== null) {
        var x0 = Math.min(prevX, qw.x), x1 = Math.max(prevX, qw.x);
        if (x >= x0 - 1 && x <= x1 + 1 && x1 - x0 > 0.5) {
          var t = (x - pw.x) / (qw.x - pw.x);
          t = U.clamp(t, 0, 1);
          var aa = U.lerp(prevA, a, t), wy = U.lerp(pw.y, qw.y, t), dy = U.lerp(pd.y, qd.y, t), ty = U.lerp(pt.y, qt.y, t);
          var hh = wy - dy;
          if (y <= wy + Math.max(14, hh * 0.25) && y >= dy - Math.max(6, hh * 0.08)) { HIT.zone = 'hull'; HIT.a = aa; return HIT; }
          if (y < dy && y >= ty - Math.max(16, hh * 0.3) && aa > -90 && aa < 72) { HIT.zone = 'upper'; HIT.a = aa; return HIT; }
          if (y < dy && y >= dy - hh * 1.2) { HIT.zone = 'upper'; HIT.a = aa; return HIT; }
          return HIT;
        }
      }
      prevX = qw.x; prevA = a;
      pw.x = qw.x; pw.y = qw.y; pd.x = qd.x; pd.y = qd.y; pt.x = qt.x; pt.y = qt.y;
    }
    return HIT;
  };
  SH.visSide = function () { return visSide; };

  function mastBefore(ctx) { mast(ctx); }

  /* 画面の上での船のかたまり（タップの判定・カメラ用） */
  var BB = {};
  SH.bbox = function () {
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.name !== 'hull' && p.name !== 'funnel') continue;
      for (var k = 0; k < p.n * 2; k++) {
        if (p.pz[k] < 2) continue;
        if (p.px[k] < x0) x0 = p.px[k]; if (p.px[k] > x1) x1 = p.px[k];
        if (p.py[k] < y0) y0 = p.py[k]; if (p.py[k] > y1) y1 = p.py[k];
      }
    }
    BB.x0 = x0; BB.x1 = x1; BB.y0 = y0; BB.y1 = y1;
    return BB;
  };

  /* 航海灯など（光の輪） */
  var L0 = {};
  SH.drawLights = function (ctx) {
    var on = SH.lightsOn; if (on < 0.02) return;
    SH.prep();
    var gl = FE.spr.glows, s = cam.F / Math.max(30, Math.hypot(SH.x - cam.ex, SH.z - cam.ez));
    var side = ((cam.ex - SH.x) * SX + (cam.ez - SH.z) * SZ) > 0 ? 1 : -1;
    var astern = ((cam.ex - SH.x) * FX + (cam.ez - SH.z) * FZ) < -40;
    ctx.globalCompositeOperation = 'lighter';
    function dot(a, b, y, col, r, al) {
      SH.local(a, b, y, L0); cam.proj(L0.x, L0.y, L0.z, L0); if (L0.z < 2) return;
      var rr = Math.max(3, r * s);
      ctx.globalAlpha = al * on; ctx.drawImage(gl[col], L0.x - rr, L0.y - rr, rr * 2, rr * 2);
    }
    dot(44, 0, 39.2, 'white', 4, 1);
    dot(-10, 0, 34.8, 'white', 3.4, 0.9);
    dot(52, side * 13.8, 28.6, side > 0 ? 'green' : 'red', 3.2, 1);
    if (astern) dot(-96, 0, 14.5, 'white', 3, 0.9);
    /* 煙突を照らす明かり・デッキの明かり */
    dot(-22, side * 6, 30, 'lamp', 6, 0.35);
    dot(-80, side * 13.5, 17.2, 'lamp', 3, 0.5); dot(-70, side * 13.5, 20.4, 'lamp', 3, 0.5); dot(-50, side * 13.2, 23.6, 'lamp', 3, 0.5);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };

  SH.init = function () { build(); };
  SH.parts = parts;
})(window);
