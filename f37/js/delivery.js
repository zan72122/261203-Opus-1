/* 輪転印刷機 — デリバリー：断裁された紙がテープで運ばれ、減速してパイル（パレットの上）に積まれる。
   刷りはじめの色の薄い紙は損紙として手前の箱へ。パイルがいっぱいになると、ローラーコンベヤで横へ送られて並ぶ。 */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, cam = RP.cam, D = RP.draw, W = RP.web, A = RP.art, LY = RP.layout;
  var DL = RP.del = {};
  var TOPY = 1.02, PH = 0.14, HS = 0.0095;       /* パイルの上の高さ・パレットの高さ・1枚の厚み（見た目） */
  var XT = 23.25, XP0 = 23.3, XP1 = 24.0;         /* テープの終わり・パイルの位置 */
  var BIN = { x0: 21.95, x1: 22.85, z0: -1.55, z1: -0.85, h: 0.55 };
  var SLOT0 = 24.75, SLOTW = 1.05;
  var FULL = Math.floor((TOPY - PH) / HS);
  DL.FULL = FULL;

  DL.reset = function () {
    DL.sheets = [];
    DL.lastS = undefined;
    DL.count = 0;            /* いまのパイルの枚数 */
    DL.rack = 0;             /* パイル交換中に、仮の棒の上にたまる枚数 */
    DL.waste = 0;
    DL.good = 0;             /* できた紙の合計 */
    DL.top = null;           /* いちばん上の紙の絵 */
    DL.done = [];            /* 送り出したパイル { x, n, img } */
    DL.change = 0;           /* 交換の進み 0=なし */
    DL.newPal = 1;           /* 新しいパレットの上がり具合 */
    DL.jog = 0;
    DL.landT = 0;
  };

  /* 紙を切る：カッターを通ったページの切れ目ごとに1枚 */
  DL.cut = function () {
    var L = W.L, s1 = W.feed - W.len, s0 = DL.lastS === undefined ? s1 : DL.lastS;
    DL.lastS = Math.max(s0, s1);
    var pA = Math.floor(s0 / L) + 1, pB = Math.floor(s1 / L);
    for (var p = pA; p <= pB; p++) {
      var q = p - 1, ink = W.ink(q).slice();
      var full = Math.min(ink[0], ink[1], ink[2], ink[3]) > 0.82;
      var lead = LY.cut.x + L + (s1 - p * L);
      DL.sheets.push({ p: q, ink: ink, full: full, x: lead, y: W.y + 0.004, z: 0, st: 0, t: 0, v: W.v * 1.15, ang: 0 });
      RP.audio && RP.audio.cut && RP.audio.cut();
    }
  };

  DL.update = function (dt) {
    var v = W.v, i, s;
    DL.jog += dt * (8 + v * 4) * (v > 0.05 ? 1 : 0);
    for (i = DL.sheets.length - 1; i >= 0; i--) {
      s = DL.sheets[i];
      if (s.st === 0) {
        /* テープの上：紙より少し速く、終わりに近づくと減速 */
        var sp = v * 1.15;
        if (!s.full && s.x > 22.75) { s.st = 2; s.t = 0; s.x0 = s.x; continue; }
        if (s.x > 23.45) sp = Math.min(sp, Math.max(0.35, (XP1 - s.x) * 9));
        if (v < 0.02 && s.x < 23.45) sp = 0;
        s.v = sp; s.x += sp * dt;
        /* 最後はパイルの上へすべりこむ */
        var u = U.sat((s.x - (XT + W.L - 0.05)) / (XP1 - (XT + W.L - 0.05)));
        s.y = U.lerp(W.y + 0.004, topNow() + 0.004, u);
        if (s.x >= XP1 - 0.004) { land(s); DL.sheets.splice(i, 1); }
      } else if (s.st === 2) {
        /* 損紙：手前の箱へ落ちる */
        s.t += dt * (0.9 + Math.min(2, v * 0.6));
        var k = U.sat(s.t);
        s.x = U.lerp(s.x0, (BIN.x0 + BIN.x1) / 2 + 0.35, k);
        s.y = U.lerp(W.y, 0.12 + Math.min(0.32, DL.waste * 0.004), k * k);
        s.z = U.lerp(0, (BIN.z0 + BIN.z1) / 2, U.easeInOut(k));
        if (k >= 1) { DL.waste++; DL.sheets.splice(i, 1); }
      }
    }
    /* パイル交換 */
    if (DL.change > 0) {
      DL.change += dt;
      var mv = U.sat((DL.change - 0.6) / 2.4);
      DL.moving.x = U.lerp(XP0 - 0.05, DL.moving.tx, U.easeInOut(mv));
      if (DL.change > 3.0) {
        DL.newPal = U.sat((DL.change - 3.0) / 1.6);
        if (DL.newPal >= 1) { DL.change = 0; DL.count = DL.rack; DL.rack = 0; }
      }
    }
    for (i = 0; i < DL.done.length; i++) {
      var d = DL.done[i]; if (d === DL.moving && DL.change > 0) continue;
      d.x = U.approach(d.x, SLOT0 + i * SLOTW, 2, dt);
    }
    DL.landT = Math.max(0, DL.landT - dt);
  };
  function topNow() { return TOPY; }
  function land(s) {
    DL.good++;
    DL.top = s;
    DL.landT = 0.25;
    RP.audio.land();
    if (DL.change > 0 && DL.newPal < 1) { DL.rack++; return; }
    DL.count++;
    if (DL.count >= FULL) startChange();
  }
  function startChange() {
    var slots = DL.done.length;
    var pile = { x: XP0 - 0.05, n: DL.count, s: DL.top, tx: SLOT0 + Math.min(slots, 3) * SLOTW };
    if (DL.done.length >= 4) DL.done.pop();
    /* いちばん新しいものを左に、古いものは右へ押される */
    DL.done.unshift(pile);
    DL.moving = pile; pile.tx = SLOT0;
    DL.change = 0.001; DL.newPal = 0; DL.count = 0; DL.rack = 0;
    RP.audio.roll();
  }

  /* ---------- 描く ---------- */
  function sheetImg(s, blur) {
    var set = W.set;
    if (s.full && !blur && set.hi) return set.hi;
    return A.page(set, s.ink, blur);
  }
  function drawSheetFlat(ctx, s, x0, x1, y, z0, z1, blur) {
    var img = sheetImg(s, blur), iw = img.width, ih = img.height;
    D.texFlat(ctx, img, 0, 0, iw, ih, x0, x1, y, z0, z1);
  }
  /* 紙の山（上の面に絵、手前の面に紙のはしのしま） */
  function drawStack(ctx, x0, x1, yb, yt, s, lidOnly) {
    var L = RP.light.c, z0 = -0.5, z1 = 0.5, h = yt - yb;
    if (h > 0.002 && s) {
      var set = W.set, img = (s.full ? set.stage[4] : A.page(set, s.ink, 0));
      /* 横の面 */
      if (cam.x < x0 || cam.x > x1) {
        var xs = cam.x < x0 ? x0 : x1;
        ctx.fillStyle = U.lit([0.9, 0.89, 0.86], 0.78, L);
        ctx.beginPath(); D.side(ctx, xs, yb, yt, z0, z1); ctx.fill();
      }
      /* 手前の面：絵の下のふちの色が、紙の重なりで細いしまになって見える */
      var ax = cam.sx(x0, z0), bx = cam.sx(x1, z0), ay = cam.sy(yt, z0), by = cam.sy(yb, z0);
      ctx.drawImage(img, 0, img.height - 3, img.width, 2, ax, ay, bx - ax, by - ay);
      ctx.fillStyle = U.lit([0.96, 0.95, 0.93], 1, L, 0.5);
      ctx.fillRect(ax, ay, bx - ax, by - ay);
      if (by - ay > 6) {
        ctx.strokeStyle = 'rgba(80,80,80,0.10)'; ctx.lineWidth = 1;
        ctx.beginPath();
        for (var yy = ay + 2; yy < by; yy += 3) { ctx.moveTo(ax, yy); ctx.lineTo(bx, yy); }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(ax, ay, bx - ax, Math.max(1, (by - ay) * 0.04));
    }
    if (s) drawSheetFlat(ctx, s, x0, x1, yt, z0, z1, 0);
  }
  function pallet(ctx, x0, x1, y, z0, z1) {
    var L = RP.light.c, wood = [0.72, 0.56, 0.36];
    D.box(ctx, x0, x1, y + PH - 0.025, y + PH, z0, z1, wood, { kf: 0.85, ks: 0.7 });
    var n = 3;
    for (var i = 0; i < n; i++) {
      var bx = x0 + (x1 - x0) * (i / (n - 1)) * 0.86 + (x1 - x0) * 0.0;
      var w = (x1 - x0) * 0.14;
      D.box(ctx, bx, bx + w, y + 0.025, y + PH - 0.025, z0, z1, wood, { kf: 0.75, ks: 0.6 });
    }
    D.box(ctx, x0, x1, y, y + 0.025, z0, z1, wood, { kf: 0.8 });
  }

  /* テープの台・パイル・リフト・ジョガー */
  DL.drawMain = function (ctx) {
    var L = RP.light.c, i, s, blur = W.blurLevel();
    /* リフトの柱（奥） */
    D.box(ctx, 23.14, 23.2, 0, 1.5, 0.7, 0.76, [0.36, 0.46, 0.6]);
    D.box(ctx, 24.18, 24.24, 0, 1.5, 0.7, 0.76, [0.36, 0.46, 0.6]);
    D.box(ctx, 23.14, 24.24, 1.44, 1.5, 0.7, 0.76, [0.36, 0.46, 0.6]);
    /* テープの台 */
    var tx0 = 21.7, ty = W.y - 0.025;
    D.box(ctx, tx0, XT, ty - 0.09, ty - 0.02, -0.6, 0.6, [0.36, 0.46, 0.6], { kt: 1.0 });
    D.box(ctx, tx0 + 0.3, tx0 + 0.4, 0, ty - 0.09, -0.55, -0.45, FRAMEc());
    D.box(ctx, XT - 0.3, XT - 0.2, 0, ty - 0.09, -0.55, -0.45, FRAMEc());
    ctx.fillStyle = U.lit([0.18, 0.19, 0.2], 1, L);
    var ph = (W.feed * 1.15) % 0.12;
    for (i = 0; i < 6; i++) {
      var z = -0.48 + i * 0.19;
      ctx.beginPath(); D.flat(ctx, tx0, XT, ty, z, z + 0.07); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    for (i = 0; i < 6; i++) { var z2 = -0.48 + i * 0.19; for (var xx = tx0 + ph; xx < XT; xx += 0.12) D.flat(ctx, xx, xx + 0.015, ty + 0.001, z2, z2 + 0.07); }
    ctx.fill();
    /* パレットとパイル */
    var h = DL.count * HS, palY = TOPY - h - PH;
    var newY = palY;
    if (DL.change > 0) {
      /* 新しいパレットは奥から来て、上がる */
      var zIn = U.lerp(-2.4, 0, U.easeInOut(U.sat((DL.change - 1.4) / 1.6)));
      var up = DL.newPal;
      newY = U.lerp(0, TOPY - PH, U.easeInOut(up));
      pallet(ctx, XP0 - 0.05, XP1 + 0.05, newY, -0.55 + zIn, 0.55 + zIn);
      /* 仮の棒 */
      ctx.fillStyle = U.lit([0.75, 0.77, 0.8], 1, L);
      if (up < 1) for (i = 0; i < 5; i++) { var bz = -0.45 + i * 0.22; ctx.beginPath(); D.flat(ctx, XP0 - 0.1, XP1 + 0.08, TOPY - 0.005, bz, bz + 0.035); ctx.fill(); }
      if (DL.rack > 0 && DL.top) drawStack(ctx, XP0, XP1, TOPY - DL.rack * HS, TOPY, DL.top);
    } else {
      /* リフトの台 */
      D.box(ctx, XP0 - 0.1, XP1 + 0.1, palY - 0.05, palY, -0.6, 0.6, [0.4, 0.42, 0.45]);
      pallet(ctx, XP0 - 0.05, XP1 + 0.05, palY, -0.55, 0.55);
      if (DL.count > 0 && DL.top) drawStack(ctx, XP0, XP1, TOPY - h, TOPY, DL.top);
    }
    /* 飛んでくる紙（古いものから） */
    for (i = 0; i < DL.sheets.length; i++) {
      s = DL.sheets[i];
      if (s.st !== 0) continue;
      var sb = 0, px = s.v * (1 / 60) * A.TW / W.L;
      for (var b = 1; b < A.BLUR.length; b++) if (A.BLUR[b] <= px * 0.75 + 0.5) sb = b;
      if (!s.full) sb = 0;
      drawSheetFlat(ctx, s, s.x - W.L, s.x, s.y, -0.5, 0.5, sb);
    }
    /* 前のストッパーとジョガー */
    var jz = 0.008 * Math.sin(DL.jog * 6.28) * U.sat(W.v * 2);
    D.box(ctx, XP1 + 0.015, XP1 + 0.035, TOPY - 0.05, TOPY + 0.05, -0.48, 0.48, [0.42, 0.45, 0.5], { kt: 0.9 });
    /* リフトの柱（手前） */
    D.box(ctx, 23.14, 23.2, 0, 0.95, -0.82, -0.76, [0.36, 0.46, 0.6]);
    D.box(ctx, 24.18, 24.24, 0, 1.5, -0.82, -0.76, [0.36, 0.46, 0.6]);

    /* 着地したときの小さな風（紙の粉） */
    if (DL.landT > 0 && W.v > 0.3) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.08 * DL.landT / 0.25).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(cam.sx(XP1, -0.1), cam.sy(TOPY + 0.05, -0.1), 0.35 * cam.k(-0.1), 0.08 * cam.k(-0.1), 0, 0, U.TAU); ctx.fill();
    }
  };
  function FRAMEc() { return [0.27, 0.29, 0.31]; }

  /* 損紙の箱（手前）と、落ちていく紙 */
  DL.drawWaste = function (ctx) {
    var L = RP.light.c, b = BIN, i, s;
    var col = [0.3, 0.5, 0.75];
    /* 箱の中と後ろの壁 */
    D.box(ctx, b.x0, b.x1, 0.06, b.h, b.z1 - 0.03, b.z1, col, { kf: 0.7 });
    ctx.fillStyle = U.lit([0.2, 0.3, 0.42], 1, L); ctx.beginPath(); D.flat(ctx, b.x0, b.x1, 0.08, b.z0, b.z1); ctx.fill();
    /* たまった紙 */
    var n = Math.min(80, DL.waste), hh = 0.08 + n * 0.004;
    if (n > 0) {
      ctx.fillStyle = U.lit([0.92, 0.9, 0.86], 1, L);
      ctx.beginPath(); D.flat(ctx, b.x0 + 0.04, b.x1 - 0.04, hh, b.z0 + 0.04, b.z1 - 0.04); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1;
      ctx.beginPath(); for (i = 0; i < Math.min(6, n); i++) { var yy = hh - i * 0.012; D.mv(ctx, b.x0 + 0.05, yy, b.z0 + 0.05 + i * 0.03); D.ln(ctx, b.x1 - 0.06, yy, b.z0 + 0.06 + i * 0.02); } ctx.stroke();
    }
    for (i = 0; i < DL.sheets.length; i++) {
      s = DL.sheets[i];
      if (s.st !== 2) continue;
      var k = U.sat(s.t), w = W.L * (1 - 0.15 * k);
      var img = A.page(W.set, s.ink, 0);
      D.texFlat(ctx, img, 0, 0, img.width, img.height, s.x - w, s.x, s.y + 0.05 * Math.sin(k * 3), s.z - 0.5 * (1 - 0.3 * k), s.z + 0.5 * (1 - 0.3 * k), 2);
    }
    /* 手前と横の壁 */
    D.box(ctx, b.x0, b.x0 + 0.03, 0.06, b.h, b.z0, b.z1, col);
    D.box(ctx, b.x1 - 0.03, b.x1, 0.06, b.h, b.z0, b.z1, col);
    D.box(ctx, b.x0, b.x1, 0.06, b.h, b.z0, b.z0 + 0.03, col, { kf: 0.95 });
    /* 車輪 */
    ctx.fillStyle = U.lit([0.15, 0.15, 0.16], 1, L);
    var wk = cam.k(b.z0);
    [b.x0 + 0.1, b.x1 - 0.1].forEach(function (x) { ctx.beginPath(); ctx.arc(cam.sx(x, b.z0 - 0.01), cam.sy(0.04, b.z0 - 0.01), 0.04 * wk, 0, U.TAU); ctx.fill(); });
  };

  /* できた山（ローラーコンベヤの上） */
  DL.drawDone = function (ctx) {
    var L = RP.light.c;
    /* コンベヤ */
    D.box(ctx, 24.35, 29.2, 0, 0.1, -0.62, 0.62, [0.36, 0.38, 0.4], { kt: 0.9 });
    ctx.fillStyle = U.lit([0.75, 0.77, 0.8], 1, L);
    ctx.beginPath();
    for (var x = 24.45; x < 29.1; x += 0.16) D.flat(ctx, x, x + 0.06, 0.101, -0.6, 0.6);
    ctx.fill();
    var list = DL.done.slice().sort(function (a, b) { return Math.abs(b.x + 0.35 - cam.x) - Math.abs(a.x + 0.35 - cam.x); });
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (d === DL.moving && DL.change > 0 && DL.change < 0.6) continue;
      var x0 = d.x, x1 = d.x + 0.7, yb = 0.1;
      pallet(ctx, x0 - 0.05, x1 + 0.05, yb, -0.55, 0.55);
      drawStack(ctx, x0, x1, yb + PH, yb + PH + d.n * HS, d.s);
    }
  };

  /* 交換中に動いている山（コンベヤに乗る前） */
  DL.drawMoving = function (ctx) {
    if (!(DL.change > 0 && DL.change < 0.6) || !DL.moving) return;
    var d = DL.moving;
    pallet(ctx, d.x, d.x + 0.8, 0, -0.55, 0.55);
    drawStack(ctx, d.x + 0.05, d.x + 0.75, PH, PH + d.n * HS, d.s);
  };

  DL.objects = function () {
    return [
      { x0: 21.7, x1: 24.2, f: function (ctx) { DL.drawMoving(ctx); DL.drawMain(ctx); } },
      { x0: 24.35, x1: 29.2, f: DL.drawDone }
    ];
  };
  DL.TOPY = TOPY; DL.HS = HS;
})(window);
