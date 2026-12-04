/* 輪転印刷機 — 機械の本体
   給紙部（巻取紙・ダンサー）、印刷ユニット4台（墨・藍・紅・黄）、乾燥機、冷却ローラー、検査灯、シーター、操作盤 */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, cam = RP.cam, D = RP.draw, W = RP.web, A = RP.art, LY = RP.layout;
  var P = RP.press = {};
  var IVORY = [0.89, 0.88, 0.83], FRAME = [0.27, 0.29, 0.31], STEEL = [0.72, 0.74, 0.76], DARK = [0.16, 0.17, 0.18];
  var CHROME = [0.8, 0.82, 0.85], RUBBER = [0.3, 0.31, 0.33], BLANKET = [0.24, 0.3, 0.38];
  var UH = 2.5, UZ = 0.85;           /* ユニットの高さ・奥行きの半分 */
  var RB = W.L / U.TAU;               /* ブランケット胴・版胴の半径（1回転で1ページ） */
  P.RB = RB;

  P.reset = function () {
    P.rollR = LY.roll.R0;
    P.rollAng = 0;
    P.inkUp = [0, 0, 0, 0];      /* ローラーにインキが回った量 */
    P.imp = [0, 0, 0, 0];        /* 胴入れ（ブランケットが紙に当たる）0..1 */
    P.dancer = 0;
    P.warn = 0;                  /* 起動前の注意（黄色い灯） */
    P.run = 0;                   /* 回っている（緑の灯） */
    P.knife = 0;
    P.flipA = 0; P.spliceA = 0; P.tug = 0; P.red = 0; P.orange = 0; P.heat = 0; P.lift = 0;
  };
  P.update = function (dt, t) {
    var v = W.v;
    var G = RP.game, fl = W.flip ? 1 : -1;
    P.rollAng += -fl * v * dt / P.rollR;
    /* 紙を送るほどロールが細くなる（1本で1日ぶん） */
    var c2 = 0.13 * 0.13, left = G.rollLeft === undefined ? 1 : G.rollLeft;
    P.rollR = Math.sqrt(c2 + (LY.roll.R0 * LY.roll.R0 - c2) * left);
    /* ロールを裏返す：持ち上げて、くるっと回して、もどす */
    P.lift = 0;
    if (P.flipA > 0) {
      P.flipA += dt / 1.1;
      P.lift = Math.sin(Math.PI * Math.min(1, P.flipA)) * 0.22;
      P.rollAng += dt * 14 * Math.sin(Math.PI * Math.min(1, P.flipA));
      if (P.flipA >= 0.5 && !P.flipDone) { P.flipDone = 1; G.flipNow(); }
      if (P.flipA >= 1) { P.flipA = 0; P.flipDone = 0; }
    }
    /* 新しいロールにつなぐ：古いロールが下がって、新しいロールが上がる */
    if (P.spliceA > 0) {
      P.spliceA += dt / 1.6;
      if (P.spliceA >= 0.5 && !P.spliceDone) { P.spliceDone = 1; G.newRoll(); }
      P.lift = -Math.sin(Math.PI * Math.min(1, P.spliceA)) * 0.12;
      if (P.spliceA >= 1) { P.spliceA = 0; P.spliceDone = 0; }
    }
    P.tug = Math.max(0, P.tug - dt * 2);
    P.dancer = U.approach(P.dancer, 0.035 * Math.sin(t * 0.9) * U.sat(v) + 0.05 * U.sat(P.accel || 0) + 0.12 * Math.sin(P.tug * 12) * P.tug, 3, dt);
  };
  P.dancerY = function () { return LY.dancer.y + P.dancer; };

  function pt(cx, cy, R, a) { return [cx + R * Math.cos(a), cy - R * Math.sin(a)]; }

  /* ---------- 円筒の端面の模様 ---------- */
  /* 版胴・ブランケット胴：ベアラー（みがいた輪）、ボルト、胴のすきま */
  function marksCyl(ctx, cx, cy, R, a, st) {
    var L = RP.light.c;
    ctx.fillStyle = U.lit(STEEL, 1.05, L);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.97, 0, U.TAU); ctx.fill();
    ctx.fillStyle = U.lit(st.face || [0.38, 0.4, 0.42], 1, L);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.8, 0, U.TAU); ctx.fill();
    if (R < 5) return;
    ctx.fillStyle = U.lit([0.55, 0.57, 0.6], 1, L);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.34, 0, U.TAU); ctx.fill();
    ctx.fillStyle = U.lit(DARK, 1, L);
    for (var i = 0; i < 4; i++) { var p = pt(cx, cy, R * 0.58, a + i * Math.PI / 2); ctx.beginPath(); ctx.arc(p[0], p[1], R * 0.07, 0, U.TAU); ctx.fill(); }
    /* 胴のすきま（版をとめる溝） */
    var q = pt(cx, cy, R * 0.88, a + 0.9);
    ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(-(a + 0.9));
    ctx.fillRect(-R * 0.1, -R * 0.05, R * 0.2, R * 0.1);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.92, Math.PI * 1.1, Math.PI * 1.45); ctx.arc(cx, cy, R * 0.85, Math.PI * 1.45, Math.PI * 1.1, true); ctx.fill();
  }
  /* インキローラー：軸と、はしにたまったインキの輪 */
  function marksRoller(ctx, cx, cy, R, a, st) {
    var L = RP.light.c;
    if (st.inkC && st.ink > 0.02) {
      ctx.fillStyle = U.css(U.mix3(st.capBase || RUBBER, st.inkC, U.sat(st.ink)), 1);
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, U.TAU); ctx.arc(cx, cy, R * 0.72, 0, U.TAU, true); ctx.fill();
    }
    ctx.fillStyle = U.lit(STEEL, 0.95, L);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.3, 0, U.TAU); ctx.fill();
    if (R > 4) {
      ctx.fillStyle = U.lit(DARK, 1, L);
      var p = pt(cx, cy, R * 0.5, a); ctx.beginPath(); ctx.arc(p[0], p[1], R * 0.09, 0, U.TAU); ctx.fill();
    }
  }
  function capOnly(ctx, x, y, r, z, st) {
    var k = cam.k(z), cx = cam.sx(x, z), cy = cam.sy(y, z), R = r * k;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, U.TAU);
    ctx.fillStyle = st.capCss || U.lit(st.cap || st.body, st.kc || 0.8, RP.light.c); ctx.fill();
    if (st.marks && R > 1.5) st.marks(ctx, cx, cy, R, st.a || 0, st);
  }

  /* ---------- 床の影 ---------- */
  function shadow(ctx, x0, x1, z0, z1, a) {
    ctx.fillStyle = 'rgba(20,28,24,' + a + ')';
    ctx.beginPath(); D.flat(ctx, x0 - 0.12, x1 + 0.12, 0.003, z0 - 0.12, z1 + 0.18); ctx.fill();
    ctx.beginPath(); D.flat(ctx, x0, x1, 0.004, z0, z1); ctx.fill();
  }
  P.drawShadows = function (ctx) {
    shadow(ctx, -0.1, 3.2, -0.75, 0.75, 0.12);
    for (var i = 0; i < 4; i++) shadow(ctx, LY.units[i].x0, LY.units[i].x1, -UZ, UZ, 0.16);
    shadow(ctx, LY.dryer.x0, LY.dryer.x1, -0.95, 0.95, 0.14);
    shadow(ctx, 16.6, 18.4, -0.65, 0.65, 0.12);
    shadow(ctx, 20.9, 24.2, -0.7, 0.7, 0.13);
  };

  /* ---------- 給紙部（巻取紙・ロールスタンド・ダンサー） ---------- */
  var rollMarkCache = null;
  function rollFace(ctx, cx, cy, R, a, st) {
    /* 紙の巻きの輪（うすく）、紙管、チャック、つなぎ用のテープ */
    var L = RP.light.c, k = st.k, core = LY.roll.core * k;
    var gr = ctx.createRadialGradient(cx - R * 0.2, cy - R * 0.25, R * 0.1, cx, cy, R);
    gr.addColorStop(0, U.lit([0.99, 0.985, 0.97], 1, L)); gr.addColorStop(1, U.lit([0.9, 0.89, 0.86], 1, L));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, R, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,115,100,0.10)'; ctx.lineWidth = Math.max(0.5, R * 0.006);
    ctx.beginPath();
    for (var i = 1; i < 9; i++) { var rr = core + (R - core) * (i / 9 + 0.03 * Math.sin(i * 2.1)); ctx.moveTo(cx + rr, cy); ctx.arc(cx, cy, rr, 0, U.TAU); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150,140,120,0.25)'; ctx.lineWidth = Math.max(0.8, R * 0.012);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.995, 0, U.TAU); ctx.stroke();
    /* つなぎ用のテープ（回っているのがわかる） */
    var p0 = pt(cx, cy, R * 0.98, a), p1 = pt(cx, cy, R * 0.55, a + 0.08);
    ctx.strokeStyle = 'rgba(210,90,60,0.55)'; ctx.lineWidth = Math.max(1, R * 0.03);
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    /* 向きのシール（ふつう＝水色の丸、裏返し＝だいだいの三角） */
    var sp = pt(cx, cy, R * 0.42, a + 2.2), sr = Math.max(2, R * 0.12);
    ctx.fillStyle = st.flip ? '#ff8a2a' : '#3fb0e8';
    ctx.beginPath();
    if (st.flip) { ctx.moveTo(sp[0], sp[1] - sr * 1.2); ctx.lineTo(sp[0] + sr * 1.1, sp[1] + sr * 0.8); ctx.lineTo(sp[0] - sr * 1.1, sp[1] + sr * 0.8); ctx.closePath(); }
    else ctx.arc(sp[0], sp[1], sr, 0, U.TAU);
    ctx.fill();
    /* 紙管 */
    ctx.fillStyle = U.lit([0.62, 0.47, 0.3], 1, L); ctx.beginPath(); ctx.arc(cx, cy, core, 0, U.TAU); ctx.fill();
    ctx.fillStyle = U.lit([0.45, 0.33, 0.2], 1, L); ctx.beginPath(); ctx.arc(cx, cy, core * 0.78, 0, U.TAU); ctx.fill();
  }
  function drawReel(ctx) {
    var L = RP.light.c, r0 = LY.roll, R = P.rollR, t = RP.game.t;
    var r = { x: r0.x, y: r0.y + P.lift, core: r0.core };
    var colStand = [0.33, 0.45, 0.62];
    /* 奥のスタンド */
    D.box(ctx, r.x - 0.12, r.x + 0.12, 0, r.y, 0.6, 0.72, colStand, { ks: 0.6 });
    D.box(ctx, r.x - 0.55, r.x + 0.55, 0, 0.12, 0.52, 0.78, colStand);
    /* ロール */
    D.cyl(ctx, r.x, r.y, R, -0.5, 0.5, { body: [0.95, 0.94, 0.91], shine: 0.15, noCap: true });
    var k = cam.k(-0.5), cx = cam.sx(r.x, -0.5), cy = cam.sy(r.y, -0.5);
    rollFace(ctx, cx, cy, R * k, -P.rollAng, { k: k, flip: W.flip });
    /* 紙が出ていく所からインフィードまで */
    W.drawRange(ctx, 0, W.lAtX(LY.units[0].x0 + 0.02));
    /* アイドラー・ダンサー（細いローラー） */
    var sts = { body: CHROME, shine: 0.9, cap: STEEL, marks: marksRoller };
    var ids = [[LY.idler1.x, LY.idler1.y, LY.idler1.r, -1], [LY.dancer.x, P.dancerY(), LY.dancer.r, 1], [LY.idler2.x, LY.idler2.y, LY.idler2.r, -1]];
    for (var i = 0; i < ids.length; i++) {
      sts.a = ids[i][3] * W.feed / ids[i][2];
      D.cyl(ctx, ids[i][0], ids[i][1], ids[i][2], -0.6, 0.6, sts);
    }
    /* ダンサーのうで（空気シリンダーでささえる） */
    var dX = LY.dancer.x, dY = P.dancerY();
    ctx.strokeStyle = U.lit(FRAME, 1, L); ctx.lineCap = 'round'; ctx.lineWidth = 0.05 * cam.k(-0.66);
    ctx.beginPath(); D.mv(ctx, dX, dY, -0.66); D.ln(ctx, dX - 0.55, 0.62, -0.66); ctx.stroke();
    ctx.lineWidth = 0.035 * cam.k(-0.66); ctx.strokeStyle = U.lit(CHROME, 1, L);
    ctx.beginPath(); D.mv(ctx, dX - 0.25, dY - 0.16, -0.67); D.ln(ctx, dX - 0.2, 0.2, -0.67); ctx.stroke();
    ctx.lineCap = 'butt';
    /* インフィードの枠（手前の板は低く） */
    D.box(ctx, 1.75, 3.25, 0, 0.42, -0.7, -0.62, FRAME, { kf: 0.9 });
    D.box(ctx, 1.85, 1.98, 0.42, LY.idler1.y, -0.7, -0.64, FRAME);
    D.box(ctx, 2.8, 2.95, 0.42, 1.08, -0.7, -0.64, FRAME);
    /* 手前のスタンド（チャック） */
    D.box(ctx, r.x - 0.11, r.x + 0.11, 0, r.y - 0.05, -0.74, -0.6, colStand, { ks: 0.6 });
    D.box(ctx, r.x - 0.55, r.x + 0.55, 0, 0.12, -0.8, -0.52, colStand);
    var ck = cam.k(-0.62);
    ctx.fillStyle = U.lit(STEEL, 1, L); ctx.beginPath(); ctx.arc(cam.sx(r.x, -0.62), cam.sy(r.y, -0.62), 0.13 * ck, 0, U.TAU); ctx.fill();
    ctx.fillStyle = U.lit([0.45, 0.47, 0.5], 1, L); ctx.beginPath(); ctx.arc(cam.sx(r.x, -0.66), cam.sy(r.y, -0.66), 0.09 * cam.k(-0.66), 0, U.TAU); ctx.fill();
    ctx.fillStyle = U.lit(DARK, 1, L);
    for (i = 0; i < 3; i++) { var q = pt(cam.sx(r.x, -0.66), cam.sy(r.y, -0.66), 0.055 * cam.k(-0.66), -P.rollAng + i * U.TAU / 3); ctx.beginPath(); ctx.arc(q[0], q[1], 0.012 * ck + 0.4, 0, U.TAU); ctx.fill(); }
  }

  /* ---------- 印刷ユニット ---------- */
  /* 胴とローラーの並び（ニップからの位置）。上の組：版胴 P1 と、その上のインキローラー */
  var TRAIN = (function () {
    var list = [], px = -0.076, py = 0.111 + RB * 2 * Math.sin(110 * Math.PI / 180) * 0 + 0.32 - 0.111 + 0.111;
    /* 版胴の中心（ブランケットに接する：110°の向き） */
    var bx = 0, by = RB, a = 110 * Math.PI / 180;
    px = bx + 2 * RB * Math.cos(a); py = by + 2 * RB * Math.sin(a);
    list.push({ n: 'B', x: bx, y: by, r: RB, s: 1, depth: 9 });
    list.push({ n: 'P', x: px, y: py, r: RB, s: -1, depth: 8 });
    var fr = 0.046, fd = RB + fr;
    [48, 100, 150].forEach(function (d, i) { var aa = d * Math.PI / 180; list.push({ n: 'F', x: px + fd * Math.cos(aa), y: py + fd * Math.sin(aa), r: fr, s: 1, depth: 6 }); });
    list.push({ n: 'O', x: px + 0.27 * Math.cos(1.25), y: py + 0.27 * Math.sin(1.25), r: 0.062, s: -1, depth: 5, chrome: true });
    list.push({ n: 'D', x: px + 0.17, y: py + 0.44, r: 0.05, s: 1, depth: 3 });
    list.push({ n: 'O', x: px - 0.06, y: py + 0.47, r: 0.056, s: -1, depth: 3, chrome: true });
    list.push({ n: 'T', x: px + 0.08, y: py + 0.6, r: 0.036, s: 1, depth: 2 });   /* ダクター */
    list.push({ n: 'K', x: px + 0.2, y: py + 0.7, r: 0.064, s: -1, depth: 1, chrome: true });   /* 元ローラー（インキ壺） */
    list.push({ n: 'W', x: px - 0.2, y: py - 0.05, r: 0.045, s: 1, depth: 7, water: true, chrome: true });
    return list;
  })();
  P.TRAIN = TRAIN;

  function drawUnit(ctx, u) {
    var U0 = LY.units[u], x0 = U0.x0, x1 = U0.x1, xc = U0.xc, L = RP.light.c, inkC = RP.ink.color(u) || [0.45, 0.46, 0.48], plateC = A.INK[u];
    var zF = -UZ, zi0 = -0.74, zi1 = 0.74;
    var wx0 = x0 + 0.13, wx1 = x1 - 0.13, wy0 = 0.86, wy1 = 2.18;
    var feed = W.feed, iu = P.inkUp[u];
    /* --- 窓の中（中の胴とローラー） --- */
    ctx.save();
    ctx.beginPath(); D.rectZ(ctx, wx0, wy0, wx1, wy1, zF); ctx.clip();
    /* 奥の壁（ギヤ側のフレーム） */
    ctx.fillStyle = U.lit([0.2, 0.21, 0.23], 1, L);
    ctx.beginPath(); D.rectZ(ctx, x0, 0, x1, UH, zF); ctx.fill();
    ctx.fillStyle = U.lit([0.3, 0.31, 0.33], 1, L);
    ctx.beginPath(); D.rectZ(ctx, x0, 0.2, x1, UH - 0.2, zi1 + 0.05); ctx.fill();
    var y0 = W.y, i, e, st;
    /* 下の組（紙の下）：ブランケット・版胴・ローラー（インキはついていない） */
    var low = [], up = [];
    for (i = 0; i < TRAIN.length; i++) {
      e = TRAIN[i];
      if (e.n === 'B' || e.n === 'P') low.push({ e: e, x: xc + e.x, y: y0 - e.y, sgn: -e.s });
      up.push({ e: e, x: xc + e.x, y: y0 + e.y, sgn: e.s });
    }
    var bodies = function (arr, lower) {
      arr.sort(function (a, b) { return a.y - b.y; });
      for (var j = 0; j < arr.length; j++) {
        var o = arr[j], e = o.e;
        var stl = styleFor(e, u, lower, o.sgn * feed / e.r, iu, inkC);
        stl.noCap = true;
        D.cyl(ctx, o.x, o.y, e.r, zi0, zi1, stl);
      }
    };
    bodies(low, true);
    /* 紙（窓から見える所） */
    W.drawRange(ctx, W.lAtX(x0), W.lAtX(x1));
    bodies(up, false);
    /* 手前の端面 */
    var caps = low.concat(up);
    for (i = 0; i < caps.length; i++) {
      var o = caps[i];
      st = styleFor(o.e, u, o.y < y0, o.sgn * feed / o.e.r, iu, inkC);
      capOnly(ctx, o.x, o.y, o.e.r * (o.e.n === 'B' || o.e.n === 'P' ? 1.0 : 1.0), zi0, st);
    }
    /* インキ壺（上の窓のふちにかくれる所） */
    ctx.restore();

    /* --- 箱 --- */
    D.box(ctx, x0, x1, 0, UH, zF, UZ, IVORY, { front: false, kt: 1.06, ks: 0.8 });
    /* 横の面の紙の通る口 */
    if (cam.x < x0 || cam.x > x1) {
      var sxp = cam.x < x0 ? x0 : x1;
      ctx.fillStyle = U.lit(DARK, 1, L);
      ctx.beginPath(); D.side(ctx, sxp, W.y - 0.06, W.y + 0.06, -0.56, 0.56); ctx.fill();
      ctx.fillStyle = U.lit(FRAME, 0.9, L);
      ctx.beginPath(); D.side(ctx, sxp, 0, 0.16, zF, UZ); ctx.fill();
    }
    /* 上の面：インキ壺（ふたを開けてある）と、ふちの色 */
    if (cam.y > UH) {
      var fx0 = xc - 0.02, fx1 = xc + 0.3;
      ctx.fillStyle = U.lit(FRAME, 0.8, L);
      ctx.beginPath(); D.flat(ctx, fx0 - 0.03, fx1 + 0.03, UH + 0.001, -0.66, 0.66); ctx.fill();
      /* インキ壺の中：空なら暗い底、入っていればインキ（量で明るさが変わり、多いとふちまで） */
      var fc = RP.ink.fountainColor(u), io = RP.ink.units[u];
      if (!fc) {
        ctx.fillStyle = U.lit([0.2, 0.21, 0.22], 1.0, L);
        ctx.beginPath(); D.flat(ctx, fx0 + 0.02, fx1 - 0.02, UH, -0.6, 0.6); ctx.fill();
        ctx.fillStyle = U.lit([0.3, 0.31, 0.33], 1.0, L);
        ctx.beginPath(); D.flat(ctx, fx0 + 0.04, fx1 - 0.04, UH, -0.56, -0.5); ctx.fill();
      } else {
        var lv = U.sat(io.amt / 1.5);
        ctx.fillStyle = U.lit(U.mix3([0.25, 0.26, 0.27], fc, 0.55 + 0.45 * lv), 1.0, L);
        ctx.beginPath(); D.flat(ctx, fx0 + 0.02 - 0.02 * lv, fx1 - 0.02 + 0.02 * lv, UH, -0.6, 0.6); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        var ph = (W.feed * 0.05) % 0.24;
        ctx.beginPath();
        for (var s = -0.6 + ph; s < 0.58; s += 0.24) { D.mv(ctx, fx0 + 0.05, UH, s); D.ln(ctx, fx1 - 0.08, UH, s + 0.05); D.ln(ctx, fx1 - 0.08, UH, s + 0.08); D.ln(ctx, fx0 + 0.05, UH, s + 0.03); ctx.closePath(); }
        ctx.fill();
      }
      /* 開けたふた（後ろへ倒れている） */
      ctx.fillStyle = U.lit(IVORY, 0.92, L);
      var lidA = 0.22 + 0.16 * Math.sin(RP.ink.units[u].lid * 10) * RP.ink.units[u].lid;
      ctx.beginPath(); D.mv(ctx, fx1 + 0.03, UH, -0.66); D.ln(ctx, fx1 + 0.03, UH, 0.66); D.ln(ctx, fx1 + 0.33, UH + lidA, 0.66); D.ln(ctx, fx1 + 0.33, UH + lidA, -0.66); ctx.closePath(); ctx.fill();
      /* インキを足すポンプの口 */
      ctx.strokeStyle = U.lit([0.35, 0.37, 0.4], 1, L); ctx.lineWidth = Math.max(1.5, 0.04 * cam.k(0)); ctx.lineCap = 'round';
      ctx.beginPath(); D.mv(ctx, xc + 0.14, UH + 0.42, 0.6); D.ln(ctx, xc + 0.14, UH + 0.42, 0); D.ln(ctx, xc + 0.14, UH + 0.34, 0); ctx.stroke(); ctx.lineCap = 'butt';
      ctx.fillStyle = U.lit(plateC, 1, L);
      ctx.beginPath(); D.flat(ctx, x0 + 0.06, x0 + 0.22, UH + 0.002, -0.7, -0.6); ctx.fill();
    }
    /* --- 前の面（窓の穴をあける） --- */
    ctx.fillStyle = U.lit(IVORY, 0.93, L);
    ctx.beginPath(); D.rectZ(ctx, x0, 0, x1, UH, zF); D.rectZ(ctx, wx0, wy0, wx1, wy1, zF); ctx.fill('evenodd');
    /* 窓のわく */
    ctx.strokeStyle = U.lit(FRAME, 1, L); ctx.lineWidth = Math.max(1, 0.035 * cam.k(zF));
    ctx.beginPath(); D.rectZ(ctx, wx0, wy0, wx1, wy1, zF); ctx.stroke();
    /* 窓のガラスの照りかえし */
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath(); D.rectZ(ctx, wx0, wy0, wx1, wy1, zF); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath(); D.mv(ctx, wx0 + 0.15, wy1, zF); D.ln(ctx, wx0 + 0.42, wy1, zF); D.ln(ctx, wx0 + 0.12, wy0, zF); D.ln(ctx, wx0, wy0, zF); D.ln(ctx, wx0, wy0 + 0.3, zF); ctx.closePath(); ctx.fill();
    /* 下の台・色の帯・ボタン */
    ctx.fillStyle = U.lit(FRAME, 0.85, L); ctx.beginPath(); D.rectZ(ctx, x0, 0, x1, 0.16, zF); ctx.fill();
    ctx.fillStyle = U.lit(plateC, 1, L); ctx.beginPath(); D.rectZ(ctx, x0, 2.27, x1, 2.36, zF); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath(); for (i = 0; i < 5; i++) D.rectZ(ctx, x0 + 0.2 + i * 0.2, 0.25, x0 + 0.32 + i * 0.2, 0.42, zF); ctx.fill();
    /* 下の扉のつなぎ目と取っ手 */
    ctx.strokeStyle = 'rgba(0,0,0,0.14)'; ctx.lineWidth = Math.max(0.8, 0.012 * cam.k(zF));
    ctx.beginPath(); D.mv(ctx, xc, 0.18, zF); D.ln(ctx, xc, 0.74, zF); D.mv(ctx, x0 + 0.05, 0.76, zF); D.ln(ctx, x1 - 0.05, 0.76, zF); ctx.stroke();
    ctx.fillStyle = U.lit([0.5, 0.52, 0.55], 1, L); ctx.beginPath(); D.rectZ(ctx, xc - 0.1, 0.5, xc - 0.04, 0.6, zF); D.rectZ(ctx, xc + 0.04, 0.5, xc + 0.1, 0.6, zF); ctx.fill();
    /* 小さな操作箱 */
    var bk = cam.k(zF);
    ctx.fillStyle = U.lit([0.36, 0.38, 0.4], 1, L); ctx.beginPath(); D.rectZ(ctx, x1 - 0.12, 0.62, x1 - 0.02, 1.0, zF - 0.01); ctx.fill();
    ctx.fillStyle = P.run > 0.5 ? '#46d36a' : U.lit([0.2, 0.45, 0.25], 1, L);
    ctx.beginPath(); ctx.arc(cam.sx(x1 - 0.07, zF - 0.02), cam.sy(0.9, zF - 0.02), 0.022 * bk, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#c8392e'; ctx.beginPath(); ctx.arc(cam.sx(x1 - 0.07, zF - 0.02), cam.sy(0.76, zF - 0.02), 0.026 * bk, 0, U.TAU); ctx.fill();
    /* 信号灯（赤・黄・緑） */
    drawTower(ctx, x1 - 0.12, UH, -0.66, u);
    /* 前面の目もり・インキのしみ */
    RP.ink.drawUnitFront(ctx, u);
  }
  /* ローラーの色：インキがどれだけ回ったか（上のローラーから先に色がつく） */
  var STY = {};
  function styleFor(e, u, lower, ang, iu, inkC) {
    var st = STY; st.a = ang; st.marks = null; st.shine = 0; st.face = null; st.flat = false; st.capBase = null; st.inkC = null; st.ink = 0; st.cap = null; st.capCss = null; st.kc = 0.8;
    var lvl = lower ? 0 : U.sat(iu * 2.2 - (e.depth - 1) * 0.12);
    if (e.n === 'B') {
      st.body = lower ? BLANKET : U.mix3(BLANKET, U.mix3(inkC, BLANKET, 0.35), lvl * 0.8); st.shine = 0.2; st.marks = marksCyl; st.face = [0.36, 0.38, 0.41];
    } else if (e.n === 'P') {
      st.body = lower ? [0.66, 0.68, 0.72] : U.mix3([0.68, 0.71, 0.76], U.mix3(inkC, [0.7, 0.72, 0.75], 0.45), lvl * 0.8); st.shine = 0.6; st.marks = marksCyl;
    } else if (e.water) {
      st.body = e.chrome ? CHROME : [0.42, 0.5, 0.55]; st.shine = e.chrome ? 1 : 0.3; st.marks = marksRoller; st.cap = STEEL;
    } else {
      var base = e.chrome ? CHROME : RUBBER;
      st.body = U.mix3(base, inkC, lvl * (e.chrome ? 0.75 : 0.92)); st.shine = e.chrome ? 0.9 : 0.35 + 0.4 * lvl;
      st.marks = marksRoller; st.cap = [0.4, 0.42, 0.44]; st.capBase = base; st.inkC = inkC; st.ink = lvl;
    }
    return st;
  }
  /* 信号灯 */
  function drawTower(ctx, x, y, z, idx) {
    var L = RP.light.c, k = cam.k(z), sx = cam.sx(x, z);
    var w = 0.05 * k;
    ctx.fillStyle = U.lit([0.3, 0.31, 0.33], 1, L);
    ctx.fillRect(sx - w * 0.25, cam.sy(y + 0.2, z), w * 0.5, cam.sy(y, z) - cam.sy(y + 0.2, z));
    var gl = P.run, yl = Math.max(P.warn, idx === 9 ? P.orange : 0), rl = P.red;
    if (RP.game.ending === 'funny' && RP.game.phase === 'end') {
      /* へんてこな日の夕方：灯りが順番にくるくる */
      var ph = Math.floor(RP.game.t * 5 + (idx || 0)) % 3;
      gl = ph === 0 ? 1 : 0; yl = ph === 1 ? 1 : 0; rl = ph === 2 ? 1 : 0;
    }
    var cols = [[0.25, 0.85, 0.35, gl], [1.0, 0.78, 0.15, yl], [0.9, 0.2, 0.15, rl]];
    for (var i = 0; i < 3; i++) {
      var c = cols[i], on = c[3], yy = y + 0.2 + i * 0.075, sy0 = cam.sy(yy + 0.07, z), sy1 = cam.sy(yy, z);
      var col = [c[0], c[1], c[2]];
      ctx.fillStyle = on > 0.05 ? U.css(U.mix3(U.mul3(col, 0.45), U.mix3(col, [1, 1, 1], 0.35), on)) : U.css(U.mul3(col, 0.4));
      ctx.fillRect(sx - w * 0.5, sy0, w, sy1 - sy0);
      if (on > 0.05) {
        var gr = ctx.createRadialGradient(sx, (sy0 + sy1) / 2, 0, sx, (sy0 + sy1) / 2, w * 2.2);
        gr.addColorStop(0, U.css(col, 0.45 * on)); gr.addColorStop(1, U.css(col, 0));
        ctx.fillStyle = gr; ctx.fillRect(sx - w * 2.2, (sy0 + sy1) / 2 - w * 2.2, w * 4.4, w * 4.4);
      }
    }
    ctx.fillStyle = U.lit([0.85, 0.86, 0.87], 1, L);
    ctx.fillRect(sx - w * 0.55, cam.sy(y + 0.45, z), w * 1.1, cam.sy(y + 0.425, z) - cam.sy(y + 0.45, z));
  }

  /* ---------- ユニットの間の紙 ---------- */
  function drawSpan(ctx, xa, xb) { W.drawRange(ctx, W.lAtX(xa), W.lAtX(xb)); }

  /* ---------- 乾燥機 ---------- */
  function drawDryer(ctx) {
    var d = LY.dryer, L = RP.light.c, col = [0.8, 0.82, 0.82], zF = -0.95, t = RP.game.t;
    /* 脚 */
    for (var i = 0; i < 4; i++) { var lx = d.x0 + 0.2 + i * (d.x1 - d.x0 - 0.4) / 3; D.box(ctx, lx - 0.06, lx + 0.06, 0, d.y0, zF + 0.1, zF + 0.22, FRAME); }
    D.box(ctx, d.x0, d.x1, d.y0, d.y1, zF, 0.95, col, { kt: 1.05 });
    if (cam.x < d.x0 || cam.x > d.x1) {
      var sxp = cam.x < d.x0 ? d.x0 : d.x1;
      ctx.fillStyle = U.lit(DARK, 1, L); ctx.beginPath(); D.side(ctx, sxp, W.y - 0.05, W.y + 0.05, -0.56, 0.56); ctx.fill();
    }
    /* 前の面のパネルの継ぎ目 */
    ctx.strokeStyle = 'rgba(0,0,0,0.13)'; ctx.lineWidth = Math.max(0.6, 0.012 * cam.k(zF));
    ctx.beginPath();
    for (i = 1; i < 5; i++) { var xx = d.x0 + i * (d.x1 - d.x0) / 5; D.mv(ctx, xx, d.y0 + 0.05, zF); D.ln(ctx, xx, d.y1 - 0.05, zF); }
    D.mv(ctx, d.x0 + 0.05, 1.3, zF); D.ln(ctx, d.x1 - 0.05, 1.3, zF);
    ctx.stroke();
    /* 丸い窓（中が温かく光る） */
    var hraw = P.heat || 0, heat = Math.min(1, hraw), hot = U.sat((hraw - 1.3) / 0.9), k = cam.k(zF), flare = RP.trb.flare || 0;
    for (i = 0; i < 2; i++) {
      var wx = d.x0 + 1.0 + i * 1.9, wy = 0.95, sx = cam.sx(wx, zF), sy = cam.sy(wy, zF), r = 0.16 * k;
      ctx.fillStyle = U.lit(FRAME, 1, L); ctx.beginPath(); ctx.arc(sx, sy, r * 1.25, 0, U.TAU); ctx.fill();
      var gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      gr.addColorStop(0, U.css(U.mix3(U.mix3([0.35, 0.3, 0.28], [1, 0.72, 0.32], heat), [1, 0.45, 0.25], hot)));
      gr.addColorStop(1, U.css(U.mix3(U.mix3([0.2, 0.18, 0.18], [0.75, 0.32, 0.12], heat), [0.9, 0.2, 0.1], hot)));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sx, sy, r, 0, U.TAU); ctx.fill();
      if (heat > 0.05) {
        ctx.fillStyle = 'rgba(255,' + Math.round(200 - 80 * hot) + ',120,' + ((0.14 * heat + 0.2 * hot + 0.2 * flare) * (0.8 + 0.2 * Math.sin(t * (3 + 5 * hot) + i))).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(sx, sy, r * (2.2 + 0.8 * hot), 0, U.TAU); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(sx - r * 0.3, sy - r * 0.3, r * 0.25, 0, U.TAU); ctx.fill();
    }
    /* 温度計の小さな窓（色の帯で） */
    ctx.fillStyle = U.lit([0.3, 0.32, 0.34], 1, L); ctx.beginPath(); D.rectZ(ctx, d.x1 - 0.7, 1.45, d.x1 - 0.25, 1.85, zF - 0.01); ctx.fill();
    ctx.fillStyle = U.css(U.mix3(U.mix3([0.2, 0.45, 0.6], [0.95, 0.55, 0.15], heat), [0.95, 0.2, 0.15], hot)); ctx.beginPath(); D.rectZ(ctx, d.x1 - 0.64, 1.52, d.x1 - 0.64 + 0.33 * U.sat(0.15 + 0.38 * hraw), 1.6, zF - 0.02); ctx.fill();
    ctx.fillStyle = P.run > 0.5 ? '#ffb347' : '#6a5a40'; ctx.beginPath(); ctx.arc(cam.sx(d.x1 - 0.36, zF - 0.02), cam.sy(1.74, zF - 0.02), 0.03 * k, 0, U.TAU); ctx.fill();
    /* 排気のダクト（天井へ） */
    duct(ctx, (d.x0 + d.x1) / 2 + 0.4, d.y1, 0.35, 0.2);

  }
  function duct(ctx, x, y0, z, r) {
    var L = RP.light.c, k = cam.k(z), sx = cam.sx(x, z), y1 = 10.5, sy0 = cam.sy(y0, z), sy1 = Math.max(-10, cam.sy(y1, z)), R = r * k;
    var gr = ctx.createLinearGradient(sx - R, 0, sx + R, 0);
    gr.addColorStop(0, U.lit(CHROME, 0.55, L)); gr.addColorStop(0.3, U.lit(CHROME, 1.08, L)); gr.addColorStop(0.45, U.lit(CHROME, 0.9, L)); gr.addColorStop(1, U.lit(CHROME, 0.5, L));
    ctx.fillStyle = gr; ctx.fillRect(sx - R, sy1, R * 2, sy0 - sy1);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1;
    ctx.beginPath(); for (var yy = y0 + 0.6; yy < y1; yy += 0.8) { var s = cam.sy(yy, z); ctx.moveTo(sx - R, s); ctx.lineTo(sx + R, s); } ctx.stroke();
  }

  /* ---------- 冷却ローラー ---------- */
  function drawChill(ctx) {
    var L = RP.light.c, ch = LY.chill, feed = W.feed;
    var x0 = 16.55, x1 = 18.45;
    /* 奥の枠 */
    D.box(ctx, x0, x0 + 0.1, 0, 2.0, 0.62, 0.74, [0.4, 0.43, 0.46], { ks: 0.6 });
    D.box(ctx, x1 - 0.1, x1, 0, 2.0, 0.62, 0.74, [0.4, 0.43, 0.46], { ks: 0.6 });
    D.box(ctx, x0, x1, 0.5, 0.62, 0.62, 0.74, [0.4, 0.43, 0.46], { ks: 0.6 });
    var st = { body: CHROME, shine: 1, cap: [0.55, 0.57, 0.6], marks: marksCyl, face: [0.5, 0.52, 0.55], noCap: true };
    st.a = 0; D.cyl(ctx, ch[0].x, ch[0].y, ch[0].r, -0.56, 0.56, st);
    D.cyl(ctx, ch[2].x, ch[2].y, ch[2].r, -0.56, 0.56, st);
    W.drawRange(ctx, W.lAtX(LY.dryer.x1 - 0.02), W.lAtXEnd(18.5));
    D.cyl(ctx, ch[1].x, ch[1].y, ch[1].r, -0.56, 0.56, st);
    for (var i = 0; i < 3; i++) {
      st.a = -ch[i].d * feed / ch[i].r;
      capOnly(ctx, ch[i].x, ch[i].y, ch[i].r, -0.56, st);
      /* 冷却水の回転継手 */
      D.cyl(ctx, ch[i].x, ch[i].y, 0.05, -0.75, -0.56, { body: [0.55, 0.57, 0.6], shine: 0.6, cap: [0.6, 0.62, 0.65] });
    }
    /* 冷却水の管（青と赤） */
    ctx.lineWidth = Math.max(1, 0.03 * cam.k(-0.78)); ctx.lineCap = 'round';
    ctx.strokeStyle = U.lit([0.25, 0.5, 0.8], 1, L);
    ctx.beginPath(); D.mv(ctx, ch[0].x, ch[0].y, -0.78); D.ln(ctx, ch[0].x - 0.15, 0.3, -0.78); D.ln(ctx, ch[0].x - 0.15, 0.05, -0.78); ctx.stroke();
    ctx.strokeStyle = U.lit([0.8, 0.3, 0.25], 1, L);
    ctx.beginPath(); D.mv(ctx, ch[2].x, ch[2].y, -0.78); D.ln(ctx, ch[2].x + 0.15, 0.3, -0.78); D.ln(ctx, ch[2].x + 0.15, 0.05, -0.78); ctx.stroke();
    ctx.lineCap = 'butt';
    /* 手前の枠（柱と梁だけ） */
    D.box(ctx, x0, x0 + 0.1, 0, 2.0, -0.72, -0.62, [0.4, 0.43, 0.46]);
    D.box(ctx, x1 - 0.1, x1, 0, 2.0, -0.72, -0.62, [0.4, 0.43, 0.46]);
    D.box(ctx, x0, x0 + 0.1, 1.9, 2.0, -0.72, 0.74, [0.4, 0.43, 0.46]);
    D.box(ctx, x1 - 0.1, x1, 1.9, 2.0, -0.72, 0.74, [0.4, 0.43, 0.46]);
    D.box(ctx, x0, x1, 1.9, 2.0, -0.72, -0.62, [0.4, 0.43, 0.46]);
    D.box(ctx, x0, x1, 0, 0.12, -0.72, -0.62, [0.4, 0.43, 0.46]);
  }

  /* ---------- 冷却ローラーからシーターまで（検査灯つき） ---------- */
  function drawRun(ctx) {
    var L = RP.light.c;
    var la = W.lAtXEnd(18.45), lb = W.lAtXEnd(21.02);
    /* 紙の下の受けローラー */
    var sts = { body: CHROME, shine: 0.9, cap: STEEL, marks: marksRoller };
    sts.a = -W.feed / 0.05;
    D.cyl(ctx, 19.75, W.y - 0.05, 0.05, -0.58, 0.58, sts);
    D.box(ctx, 19.66, 19.84, 0, W.y - 0.1, -0.64, -0.58, FRAME);
    D.box(ctx, 19.66, 19.84, 0, W.y - 0.1, 0.58, 0.64, FRAME);
    W.drawRange(ctx, la, lb);
    /* 検査用のストロボ灯（紙の上の横長の箱） */
    var by = W.y + 0.55;
    D.box(ctx, 19.2, 19.25, W.y - 0.05, by, 0.62, 0.68, FRAME);
    D.box(ctx, 19.2, 19.25, W.y - 0.05, by, -0.68, -0.62, FRAME);
    D.box(ctx, 19.12, 19.38, by, by + 0.12, -0.68, 0.68, [0.3, 0.32, 0.35]);
    var on = P.run;
    if (on > 0.05) {
      ctx.fillStyle = 'rgba(235,245,255,' + (0.10 * on).toFixed(3) + ')';
      ctx.beginPath(); D.mv(ctx, 19.14, by, -0.6); D.ln(ctx, 19.36, by, -0.6); D.ln(ctx, 19.6, W.y + 0.01, -0.5); D.ln(ctx, 18.9, W.y + 0.01, -0.5); ctx.closePath(); ctx.fill();
    }
  }

  /* ---------- シーター（回転刃） ---------- */
  function drawSheeter(ctx) {
    var L = RP.light.c, x0 = 21.02, x1 = 21.7, xc = LY.cut.x, zF = -0.75, feed = W.feed;
    var wx0 = x0 + 0.1, wx1 = x1 - 0.1, wy0 = 0.7, wy1 = 1.75;
    ctx.save(); ctx.beginPath(); D.rectZ(ctx, wx0, wy0, wx1, wy1, zF); ctx.clip();
    ctx.fillStyle = U.lit([0.2, 0.21, 0.23], 1, L); ctx.beginPath(); D.rectZ(ctx, x0, 0, x1, 2, zF); ctx.fill();
    /* 下の受け胴 → 紙 → 刃のついた上の胴 */
    var a = feed / RB;
    D.cyl(ctx, xc, W.y - RB, RB, -0.66, 0.66, { body: STEEL, shine: 0.6, noCap: true });
    W.drawRange(ctx, W.lAtXEnd(x0), W.len);
    var kup = (1 - RP.del.knifeA) * 0.12;
    D.cyl(ctx, xc, W.y + RB + kup, RB, -0.66, 0.66, { body: [0.62, 0.64, 0.68], shine: 0.7, noCap: true });
    capOnly(ctx, xc, W.y - RB, RB, -0.66, { body: STEEL, cap: STEEL, marks: marksCyl, a: -a, face: [0.45, 0.47, 0.5] });
    var kst = { body: STEEL, cap: [0.5, 0.52, 0.56], a: a, face: [0.4, 0.42, 0.45] };
    kst.marks = function (ctx, cx, cy, R, ang) {
      marksCyl(ctx, cx, cy, R, ang, kst);
      /* 刃 */
      var p0 = pt(cx, cy, R * 0.3, ang - Math.PI / 2), p1 = pt(cx, cy, R * 1.12, ang - Math.PI / 2);
      ctx.strokeStyle = RP.del.knife ? '#e8edf2' : '#ffb04a'; ctx.lineWidth = Math.max(1, R * 0.08);
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    };
    capOnly(ctx, xc, W.y + RB + kup, RB, -0.66, kst);
    ctx.restore();
    D.box(ctx, x0, x1, 0, 2.0, zF, 0.78, [0.36, 0.46, 0.6], { front: false });
    if (cam.x < x0) { ctx.fillStyle = U.lit(DARK, 1, L); ctx.beginPath(); D.side(ctx, x0, W.y - 0.05, W.y + 0.05, -0.56, 0.56); ctx.fill(); }
    ctx.fillStyle = U.lit([0.36, 0.46, 0.6], 0.92, L);
    ctx.beginPath(); D.rectZ(ctx, x0, 0, x1, 2.0, zF); D.rectZ(ctx, wx0, wy0, wx1, wy1, zF); ctx.fill('evenodd');
    ctx.strokeStyle = U.lit(FRAME, 1, L); ctx.lineWidth = Math.max(1, 0.03 * cam.k(zF));
    ctx.beginPath(); D.rectZ(ctx, wx0, wy0, wx1, wy1, zF); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.beginPath(); D.rectZ(ctx, wx0, wy0, wx1, wy1, zF); ctx.fill();
    ctx.fillStyle = U.lit([0.95, 0.75, 0.18], 1, L); ctx.beginPath(); D.rectZ(ctx, x0, 1.86, x1, 1.92, zF); ctx.fill();
    ctx.fillStyle = U.lit(FRAME, 0.85, L); ctx.beginPath(); D.rectZ(ctx, x0, 0, x1, 0.14, zF); ctx.fill();
    drawTower(ctx, x1 - 0.1, 2.0, -0.6, 9);
  }

  /* ---------- 操作盤（画面に刷り上がりの絵とインキの量の棒） ---------- */
  function drawConsole(ctx) {
    var L = RP.light.c, x0 = 16.9, x1 = 18.3, z0 = -2.55, z1 = -1.95, h = 0.95;
    D.box(ctx, x0, x1, 0, h, z0, z1, [0.6, 0.63, 0.64], { kt: 1.0 });
    /* ななめの操作面 */
    ctx.fillStyle = U.lit([0.45, 0.48, 0.5], 1, L);
    ctx.beginPath(); D.mv(ctx, x0, h, z0); D.ln(ctx, x1, h, z0); D.ln(ctx, x1, h + 0.12, z1); D.ln(ctx, x0, h + 0.12, z1); ctx.closePath(); ctx.fill();
    /* ボタン */
    var cols = ['#46c35f', '#e0463a', '#f2c230', '#4a8fe0', '#e8e8e8'];
    for (var i = 0; i < 10; i++) {
      var bx = x0 + 0.12 + (i % 5) * 0.12, bz = z0 + 0.12 + Math.floor(i / 5) * 0.18, by = h + 0.12 * (bz - z0) / (z1 - z0);
      ctx.fillStyle = cols[i % 5]; ctx.beginPath(); ctx.arc(cam.sx(bx, bz), cam.sy(by + 0.01, bz), 0.025 * cam.k(bz), 0, U.TAU); ctx.fill();
    }
    /* 画面（2つ） */
    var sz = z1 - 0.05;
    D.box(ctx, x0 + 0.05, x1 - 0.05, h + 0.12, h + 0.62, sz - 0.04, sz, [0.18, 0.19, 0.2]);
    var set = W.set, k = cam.k(sz - 0.045);
    if (set) {
      /* 左：検査カメラの絵（止まって見える） */
      var ax = cam.sx(x0 + 0.1, sz - 0.045), ay = cam.sy(h + 0.58, sz - 0.045), aw = 0.42 * k, ah = 0.42 * k;
      ctx.fillStyle = '#0d1418'; ctx.fillRect(ax, ay, aw * 1.0 + 0.24 * k, ah);
      var pg = Math.floor((W.feed - W.lAtXEnd(19.3)) / W.L) - 1, rc = W.rec(pg);
      var img = A.page(set, rc, 0);
      if (!A.isBlank(rc)) {
        ctx.save(); ctx.translate(ax + aw * 0.5 + 0.02 * k, ay + ah * 0.5); ctx.drawImage(img, -ah * 0.35, -ah * 0.47, ah * 0.7, ah * 0.94); ctx.restore();
      }
      /* 右：インキの量（4色の棒） */
      var bx0 = cam.sx(x0 + 0.72, sz - 0.045), by0 = cam.sy(h + 0.58, sz - 0.045), bw = 0.52 * k, bh = 0.42 * k;
      ctx.fillStyle = '#0d1418'; ctx.fillRect(bx0, by0, bw, bh);
      for (var c = 0; c < 4; c++) {
        var lvl = P.inkUp[c];
        var icol = RP.ink.color(c);
        ctx.fillStyle = !icol ? '#444' : (RP.ink.units[c].id === 0 ? '#8a8f96' : U.css(icol));
        for (var j = 0; j < 6; j++) {
          var hh = bh * 0.18 * lvl * (0.6 + 0.4 * Math.sin(j * 1.7 + c * 2.3 + set.id));
          ctx.fillRect(bx0 + bw * (0.06 + j * 0.155), by0 + bh * (0.24 * c + 0.2) - hh, bw * 0.12, hh + 1);
        }
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.beginPath(); D.rectZ(ctx, x0 + 0.08, h + 0.15, x1 - 0.08, h + 0.6, sz - 0.05); ctx.fill();
  }

  /* 描く物の一覧（x の範囲つき）。カメラから x がはなれている物から順に描く */
  P.objects = function () {
    var o = [], uu = LY.units;
    o.push({ x0: -0.2, x1: 3.38, f: drawReel });
    for (var i = 0; i < 4; i++) (function (k) { o.push({ x0: uu[k].x0, x1: uu[k].x1, f: function (ctx) { drawUnit(ctx, k); } }); })(i);
    for (i = 0; i < 3; i++) (function (k) { o.push({ x0: uu[k].x1, x1: uu[k + 1].x0, f: function (ctx) { drawSpan(ctx, uu[k].x1 - 0.02, uu[k + 1].x0 + 0.02); } }); })(i);
    o.push({ x0: uu[3].x1, x1: LY.dryer.x0, f: function (ctx) { drawSpan(ctx, uu[3].x1 - 0.02, LY.dryer.x0 + 0.02); } });
    o.push({ x0: LY.dryer.x0, x1: LY.dryer.x1, f: drawDryer });
    o.push({ x0: 16.4, x1: 18.45, f: drawChill });
    o.push({ x0: 18.45, x1: 21.02, f: drawRun });
    o.push({ x0: 21.02, x1: 21.7, f: drawSheeter });
    return o;
  };
  P.drawConsole = drawConsole;
  P.marksRoller = marksRoller; P.marksCyl = marksCyl; P.capOnly = capOnly; P.drawTower = drawTower;
})(window);
