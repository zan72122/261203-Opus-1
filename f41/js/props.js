/* メリーゴーラウンド — 手前の道具と小物の絵（すべて Canvas 2D の図形）
   ・左下の運転台：レバー（段のランプつき）・ベル・赤いブレーキボタン・向きのスイッチ
   ・右下のオルガン：パイプ（拍にあわせてふくらむ）・速さの目もり・太鼓・ふた（止めたとき）
   ・乗っている小物：シルクハット・くまのぬいぐるみ・風船・むぎわら帽子・かばん・王冠・旗
   ・左上の発見メダル（見つけたできごとの小さな絵） */
(function (g) {
  'use strict';
  var MG = g.MG, U = MG.U, V = MG.view, GL = MG.glow;
  var PR = MG.props = {};
  var LY = MG.layout = { S: 1 };
  var TAU = U.TAU;

  /* ---------- 配置（画面の大きさから） ---------- */
  LY.compute = function () {
    var W = V.W, H = V.H, S = U.clamp(Math.min(W, H) / 834, 0.62, 1.5);
    LY.S = S;
    var bx = 112 * S, by = H - 6 * S;
    LY.stand = { x: bx, y: by };
    LY.pivot = { x: bx + 36 * S, y: by - 104 * S };
    LY.bell = { x: bx - 60 * S, y: by - 168 * S };
    LY.brake = { x: bx - 36 * S, y: by - 50 * S };
    LY.dir = { x: bx + 44 * S, y: by - 50 * S };
    LY.leverLen = 100 * S;
    var ox = W - 118 * S, oy = H - 6 * S;
    LY.organ = { x: ox, y: oy };
    LY.dial = { x: ox + 46 * S, y: oy - 50 * S };
    LY.drum = { x: ox - 46 * S, y: oy - 48 * S };
    LY.medal = { x: 22 * S, y: 22 * S, r: 11 * S, dx: 27 * S, dy: 28 * S, per: 13 };
  };
  LY.leverAng = function (n) { return -0.45 + n * 0.25; };
  LY.knob = function (ang, o) {
    o = o || {};
    o.x = LY.pivot.x + Math.sin(ang) * LY.leverLen; o.y = LY.pivot.y - Math.cos(ang) * LY.leverLen;
    return o;
  };
  LY.medalPos = function (i, o) {
    var M = LY.medal, r = Math.floor(i / M.per), c = i % M.per;
    o = o || {}; o.x = M.x + c * M.dx + (r % 2) * M.dx * 0.5; o.y = M.y + r * M.dy; return o;
  };

  /* ---------- 色 ---------- */
  function rgb(c, k, a) { return U.cssk(c, k, a); }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  PR.rr = rr;
  var GOLD = [1.0, 0.78, 0.36], RED = [0.78, 0.12, 0.14], CREAM = [0.98, 0.92, 0.8], TEAL = [0.1, 0.45, 0.47], WOOD = [0.42, 0.14, 0.12];
  function glowAt(ctx, img, x, y, r, a) {
    if (a < 0.01) return;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = U.clamp(a, 0, 1);
    ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  PR.glowAt = glowAt;
  /* やわらかな合図の輪（さわってみたくなる） */
  PR.hintRing = function (ctx, x, y, r, a, t) {
    if (a < 0.01) return;
    var u = (t * 0.7) % 1;
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,236,190,' + (0.75 * a * Math.sin(Math.PI * u)).toFixed(3) + ')';
    ctx.lineWidth = 4.5 * LY.S;
    ctx.beginPath(); ctx.arc(x, y, r * (0.7 + 0.55 * u), 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,230,' + (0.5 * a * Math.sin(Math.PI * ((u + 0.5) % 1))).toFixed(3) + ')';
    ctx.lineWidth = 2.5 * LY.S;
    ctx.beginPath(); ctx.arc(x, y, r * (0.7 + 0.55 * ((u + 0.5) % 1)), 0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.35 * a * (0.6 + 0.4 * Math.sin(t * 4));
    ctx.drawImage(GL.warm, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };

  /* ---------- 運転台 ---------- */
  var NOTCH_COL = [[0.8, 0.8, 0.8], [0.45, 1.0, 0.42], [0.45, 1.0, 0.42], [1.0, 0.9, 0.3], [1.0, 0.8, 0.25], [1.0, 0.55, 0.2], [1.0, 0.3, 0.24]];
  var NOTCH_BULB = [0, 3, 3, 1, 1, 1, 2];
  PR.drawStand = function (ctx, st) {
    var S = LY.S, x = LY.stand.x, y = LY.stand.y, k = st.k, t = st.t;
    /* 足もとの影 */
    ctx.fillStyle = 'rgba(10,5,15,0.35)';
    ctx.beginPath(); ctx.ellipse(x, y - 2 * S, 100 * S, 12 * S, 0, 0, TAU); ctx.fill();
    /* 台 */
    var gr = ctx.createLinearGradient(x - 86 * S, 0, x + 86 * S, 0);
    gr.addColorStop(0, rgb(WOOD, k * 0.7)); gr.addColorStop(0.4, rgb(WOOD, k * 1.15)); gr.addColorStop(1, rgb(WOOD, k * 0.6));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(x - 80 * S, y - 104 * S); ctx.lineTo(x + 80 * S, y - 104 * S); ctx.lineTo(x + 90 * S, y); ctx.lineTo(x - 90 * S, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgb(GOLD, k);
    ctx.fillRect(x - 86 * S, y - 110 * S, 172 * S, 9 * S);
    ctx.fillRect(x - 92 * S, y - 9 * S, 184 * S, 7 * S);
    /* 前の板 */
    ctx.fillStyle = rgb(CREAM, k * 0.92);
    rr(ctx, x - 74 * S, y - 88 * S, 148 * S, 72 * S, 12 * S); ctx.fill();
    ctx.strokeStyle = rgb(GOLD, k); ctx.lineWidth = 3 * S; ctx.stroke();
    /* 段のランプ（レバーのうしろの弧） */
    var px = LY.pivot.x, py = LY.pivot.y, i;
    for (i = 0; i <= 6; i++) {
      var a = LY.leverAng(i), lx = px + Math.sin(a) * 66 * S, ly = py - Math.cos(a) * 66 * S;
      var on = i <= st.notch && (i > 0 || st.notch === 0);
      var blink = st.heat > 0.45 && i >= 5 ? 0.5 + 0.5 * Math.sin(t * 14) : 1;
      ctx.fillStyle = on ? rgb(NOTCH_COL[i], 0.95 * blink + 0.05) : rgb(NOTCH_COL[i], 0.28 * k);
      ctx.beginPath(); ctx.arc(lx, ly, (i === st.notch ? 7 : 5.5) * S, 0, TAU); ctx.fill();
      if (on) glowAt(ctx, GL.bulbs[NOTCH_BULB[i]], lx, ly, (i === st.notch ? 26 : 16) * S, 0.8 * blink);
    }
    /* レバー */
    var kn = LY.knob(st.leverA, KN);
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgb([0.45, 0.32, 0.18], k); ctx.lineWidth = 11 * S;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(kn.x, kn.y); ctx.stroke();
    ctx.strokeStyle = rgb(GOLD, k * 1.05); ctx.lineWidth = 6 * S;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(kn.x, kn.y); ctx.stroke();
    ctx.fillStyle = rgb(GOLD, k * 0.9);
    ctx.beginPath(); ctx.arc(px, py, 15 * S, Math.PI, 0); ctx.fill();
    ctx.fillStyle = rgb([0.5, 0.35, 0.18], k);
    ctx.beginPath(); ctx.arc(px, py, 6 * S, 0, TAU); ctx.fill();
    var kr = 18 * S * (1 + 0.12 * Math.max(0, st.leverAnim));
    var kg = ctx.createRadialGradient(kn.x - kr * 0.35, kn.y - kr * 0.4, kr * 0.1, kn.x, kn.y, kr);
    kg.addColorStop(0, rgb([1, 0.75, 0.7], Math.min(1.2, k * 1.2))); kg.addColorStop(0.5, rgb(RED, k * 1.1)); kg.addColorStop(1, rgb(RED, k * 0.55));
    ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(kn.x, kn.y, kr, 0, TAU); ctx.fill();
    /* ベル（柱からさがる） */
    var bxp = LY.bell.x, byp = LY.bell.y;
    ctx.strokeStyle = rgb([0.3, 0.2, 0.15], k); ctx.lineWidth = 5 * S;
    ctx.beginPath(); ctx.moveTo(bxp - 10 * S, y - 106 * S); ctx.lineTo(bxp - 10 * S, byp - 34 * S); ctx.lineTo(bxp, byp - 34 * S); ctx.stroke();
    ctx.save(); ctx.translate(bxp, byp - 34 * S); ctx.rotate(st.bellSw);
    var bh = 30 * S, bw = 24 * S;
    var bgr = ctx.createLinearGradient(-bw, 0, bw, 0);
    bgr.addColorStop(0, rgb(GOLD, k * 0.6)); bgr.addColorStop(0.35, rgb([1, 0.95, 0.7], k * 1.1)); bgr.addColorStop(1, rgb(GOLD, k * 0.55));
    ctx.fillStyle = bgr;
    ctx.beginPath(); ctx.moveTo(-bw * 0.45, 6 * S);
    ctx.quadraticCurveTo(-bw * 0.5, bh * 0.2, -bw * 0.55, bh * 0.75); ctx.quadraticCurveTo(-bw * 0.7, bh, -bw, bh + 2 * S);
    ctx.lineTo(bw, bh + 2 * S); ctx.quadraticCurveTo(bw * 0.7, bh, bw * 0.55, bh * 0.75);
    ctx.quadraticCurveTo(bw * 0.5, bh * 0.2, bw * 0.45, 6 * S); ctx.quadraticCurveTo(0, -2 * S, -bw * 0.45, 6 * S); ctx.fill();
    ctx.fillStyle = rgb([0.55, 0.4, 0.2], k);
    ctx.beginPath(); ctx.arc(Math.sin(st.bellSw * -2) * 5 * S, bh + 5 * S, 5 * S, 0, TAU); ctx.fill();
    ctx.restore();
    if (st.bellGlow > 0.01) glowAt(ctx, GL.warm, bxp, byp, 60 * S, st.bellGlow * 0.6);
    /* ブレーキ（赤いきのこのボタン） */
    var b = LY.brake, pr = st.brakeDown ? 0.86 : 1;
    ctx.fillStyle = rgb([0.25, 0.22, 0.24], k);
    ctx.beginPath(); ctx.arc(b.x, b.y + 3 * S, 26 * S, 0, TAU); ctx.fill();
    var rg = ctx.createRadialGradient(b.x - 7 * S, b.y - 8 * S * pr, 2 * S, b.x, b.y, 22 * S * pr);
    rg.addColorStop(0, rgb([1, 0.7, 0.65], k * (st.brakeDown ? 0.8 : 1.15))); rg.addColorStop(0.55, rgb([0.9, 0.1, 0.1], k * (st.brakeDown ? 0.7 : 1))); rg.addColorStop(1, rgb([0.55, 0.05, 0.06], k));
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(b.x, b.y + (1 - pr) * 10 * S, 21 * S * pr, 0, TAU); ctx.fill();
    /* 向きのスイッチ（矢印の丸いつまみ） */
    var d = LY.dir, fwd = st.dir > 0;
    ctx.fillStyle = rgb([0.25, 0.22, 0.24], k);
    ctx.beginPath(); ctx.arc(d.x, d.y + 2 * S, 23 * S, 0, TAU); ctx.fill();
    ctx.fillStyle = rgb(fwd ? [0.2, 0.7, 0.35] : [0.25, 0.45, 0.95], k * 1.05);
    ctx.beginPath(); ctx.arc(d.x, d.y, 19 * S, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(d.x, d.y); ctx.scale(Math.abs(Math.cos(st.dirA)) < 0.05 ? 0.05 : Math.cos(st.dirA), 1);
    arrowArc(ctx, 0, 0, 11 * S, 'rgba(255,255,255,0.95)', 3.2 * S, 1);
    ctx.restore();
  };
  var KN = {};
  /* 丸い矢印（時計回り：sg=1） */
  function arrowArc(ctx, x, y, r, col, lw, sg) {
    var a0 = -2.4, a1 = 0.6;
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, r, a0 * sg, a1 * sg, sg < 0); ctx.stroke();
    var ax = x + Math.cos(a1 * sg) * r, ay = y + Math.sin(a1 * sg) * r, ta = a1 * sg + Math.PI / 2 * sg;
    ctx.beginPath();
    ctx.moveTo(ax + Math.cos(ta) * lw * 2.2, ay + Math.sin(ta) * lw * 2.2);
    ctx.lineTo(ax + Math.cos(ta + 2.3) * lw * 2, ay + Math.sin(ta + 2.3) * lw * 2);
    ctx.lineTo(ax + Math.cos(ta - 2.3) * lw * 2, ay + Math.sin(ta - 2.3) * lw * 2);
    ctx.closePath(); ctx.fill();
  }
  PR.arrowArc = arrowArc;

  /* ---------- オルガン ---------- */
  var MODE_COL = [[1.0, 0.82, 0.4], [1.0, 0.6, 0.25], [1.0, 0.42, 0.72], [0.45, 0.65, 1.0], [0.6, 0.6, 0.6]];
  PR.MODE_COL = MODE_COL;
  PR.drawOrgan = function (ctx, st) {
    var S = LY.S, x = LY.organ.x, y = LY.organ.y, k = st.k, t = st.t, i;
    ctx.fillStyle = 'rgba(10,5,15,0.35)';
    ctx.beginPath(); ctx.ellipse(x, y - 2 * S, 110 * S, 13 * S, 0, 0, TAU); ctx.fill();
    /* パイプ */
    var H = [50, 60, 70, 80, 70, 60, 50];
    for (i = 0; i < 7; i++) {
      var px = x + (i - 3) * 22 * S, ph = H[i] * S, pk = st.pipe[i] || 0;
      var pw = 13 * S * (1 + 0.18 * pk), top = y - 96 * S - ph * (1 + 0.06 * pk);
      var pg = ctx.createLinearGradient(px - pw / 2, 0, px + pw / 2, 0), pc = i % 2 ? [0.85, 0.87, 0.9] : GOLD;
      pg.addColorStop(0, rgb(pc, k * 0.55)); pg.addColorStop(0.35, rgb(pc, k * 1.2)); pg.addColorStop(1, rgb(pc, k * 0.5));
      ctx.fillStyle = pg;
      rr(ctx, px - pw / 2, top, pw, y - 96 * S - top + 4 * S, pw * 0.3); ctx.fill();
      /* 口 */
      ctx.fillStyle = rgb([0.15, 0.08, 0.06], k);
      ctx.beginPath(); ctx.ellipse(px, y - 96 * S - ph * 0.22, pw * 0.3, 3.5 * S, 0, 0, TAU); ctx.fill();
      if (pk > 0.05) glowAt(ctx, GL.bulbs[[1, 5, 0, 4][i % 4]], px, top + 6 * S, 22 * S, pk * 0.7);
    }
    /* 止めたとき：パイプにふた */
    if (st.mode === 4) {
      ctx.fillStyle = rgb(RED, k);
      rr(ctx, x - 82 * S, y - 128 * S, 164 * S, 16 * S, 6 * S); ctx.fill();
      ctx.fillStyle = rgb(GOLD, k); ctx.fillRect(x - 82 * S, y - 121 * S, 164 * S, 2.5 * S);
    }
    /* 箱 */
    var bg = ctx.createLinearGradient(0, y - 100 * S, 0, y);
    bg.addColorStop(0, rgb(TEAL, k * 1.15)); bg.addColorStop(1, rgb(TEAL, k * 0.65));
    ctx.fillStyle = bg; rr(ctx, x - 96 * S, y - 100 * S, 192 * S, 98 * S, 10 * S); ctx.fill();
    ctx.fillStyle = rgb(GOLD, k); ctx.fillRect(x - 100 * S, y - 104 * S, 200 * S, 8 * S); ctx.fillRect(x - 98 * S, y - 9 * S, 196 * S, 7 * S);
    ctx.fillStyle = rgb(RED, k * 0.9);
    for (i = -1; i <= 1; i += 2) { rr(ctx, x + i * 80 * S - 9 * S, y - 90 * S, 18 * S, 76 * S, 6 * S); ctx.fill(); }
    /* 太鼓（拍でぽんぽん） */
    var dm = LY.drum, dk = 1 + 0.1 * st.drum;
    ctx.fillStyle = rgb(RED, k); ctx.beginPath(); ctx.arc(dm.x, dm.y, 26 * S * dk, 0, TAU); ctx.fill();
    ctx.fillStyle = rgb(CREAM, k * (0.95 + 0.2 * st.drum)); ctx.beginPath(); ctx.arc(dm.x, dm.y, 20 * S * dk, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgb(GOLD, k); ctx.lineWidth = 3 * S; ctx.beginPath(); ctx.arc(dm.x, dm.y, 23 * S * dk, 0, TAU); ctx.stroke();
    /* 速さの目もり：左は青（ゆっくり）、まんなか緑（ぴったり）、右は赤（はやい） */
    var dl = LY.dial, R = 26 * S;
    ctx.fillStyle = rgb(CREAM, k); ctx.beginPath(); ctx.arc(dl.x, dl.y, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgb(GOLD, k); ctx.lineWidth = 3 * S; ctx.stroke();
    var arcs = [[-2.7, -2.25, [0.6, 0.6, 0.6]], [-2.25, -1.8, [0.4, 0.6, 1.0]], [-1.8, -1.35, [0.3, 0.8, 0.4]], [-1.35, -0.75, [1.0, 0.6, 0.25]], [-0.75, -0.25, [1.0, 0.35, 0.55]]];
    ctx.lineWidth = 5 * S; ctx.lineCap = 'butt';
    for (i = 0; i < arcs.length; i++) { ctx.strokeStyle = rgb(arcs[i][2], k); ctx.beginPath(); ctx.arc(dl.x, dl.y, R * 0.72, arcs[i][0], arcs[i][1]); ctx.stroke(); }
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgb([0.25, 0.15, 0.1], k); ctx.lineWidth = 3 * S;
    ctx.beginPath(); ctx.moveTo(dl.x, dl.y); ctx.lineTo(dl.x + Math.cos(st.needle) * R * 0.78, dl.y + Math.sin(st.needle) * R * 0.78); ctx.stroke();
    ctx.fillStyle = rgb(GOLD, k); ctx.beginPath(); ctx.arc(dl.x, dl.y, 4 * S, 0, TAU); ctx.fill();
  };
  /* 目もりの針の向き（モードごと） */
  PR.needleFor = function (m) { return [-1.57, -0.95, -0.5, -2.05, -2.45][m]; };

  /* 音符（オルガンから出る） */
  PR.note = function (ctx, x, y, s, col, a) {
    ctx.globalAlpha = U.clamp(a, 0, 1);
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = s * 0.16;
    ctx.beginPath(); ctx.ellipse(x, y, s * 0.36, s * 0.27, -0.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + s * 0.3, y - s * 0.08); ctx.lineTo(x + s * 0.3, y - s * 1.1);
    ctx.quadraticCurveTo(x + s * 0.75, y - s * 0.85, x + s * 0.7, y - s * 0.45); ctx.stroke();
    ctx.globalAlpha = 1;
  };

  /* ---------- 乗っている小物（x,y は底のまんなか、s は 1m あたりの画素、b は明るさ） ---------- */
  PR.item = function (ctx, kind, x, y, s, rot, b, a) {
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
    ctx.globalAlpha = a === undefined ? 1 : a;
    switch (kind) {
      case 'tophat':
        ctx.fillStyle = rgb([0.62, 0.08, 0.12], b * 0.8); ctx.beginPath(); ctx.ellipse(0, -0.02 * s, 0.2 * s, 0.045 * s, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = rgb([0.78, 0.1, 0.16], b); rr(ctx, -0.115 * s, -0.27 * s, 0.23 * s, 0.25 * s, 0.03 * s); ctx.fill();
        ctx.fillStyle = rgb([0.9, 0.3, 0.32], b); ctx.beginPath(); ctx.ellipse(0, -0.27 * s, 0.115 * s, 0.03 * s, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = rgb(GOLD, b); ctx.fillRect(-0.115 * s, -0.09 * s, 0.23 * s, 0.045 * s);
        break;
      case 'straw':
        ctx.fillStyle = rgb([0.95, 0.82, 0.48], b); ctx.beginPath(); ctx.ellipse(0, -0.03 * s, 0.25 * s, 0.06 * s, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, -0.05 * s, 0.13 * s, 0.12 * s, 0, Math.PI, TAU); ctx.fill();
        ctx.fillStyle = rgb([0.95, 0.35, 0.5], b); ctx.fillRect(-0.13 * s, -0.09 * s, 0.26 * s, 0.04 * s);
        ctx.beginPath(); ctx.moveTo(0.1 * s, -0.07 * s); ctx.lineTo(0.2 * s, 0.03 * s); ctx.lineTo(0.15 * s, 0.04 * s); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgb([0.75, 0.6, 0.3], b); ctx.lineWidth = Math.max(1, 0.008 * s);
        ctx.beginPath(); ctx.ellipse(0, -0.03 * s, 0.2 * s, 0.045 * s, 0, 0, TAU); ctx.stroke();
        break;
      case 'teddy':
        var br = [0.62, 0.4, 0.22];
        ctx.fillStyle = rgb(br, b);
        ctx.beginPath(); ctx.ellipse(-0.07 * s, -0.025 * s, 0.05 * s, 0.035 * s, 0, 0, TAU); ctx.ellipse(0.07 * s, -0.025 * s, 0.05 * s, 0.035 * s, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, -0.12 * s, 0.1 * s, 0.11 * s, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(-0.075 * s, -0.37 * s, 0.04 * s, 0, TAU); ctx.arc(0.075 * s, -0.37 * s, 0.04 * s, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(0, -0.29 * s, 0.095 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = rgb([0.95, 0.8, 0.62], b);
        ctx.beginPath(); ctx.ellipse(0, -0.265 * s, 0.045 * s, 0.035 * s, 0, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, -0.11 * s, 0.055 * s, 0.065 * s, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = rgb([0.15, 0.08, 0.05], b);
        ctx.beginPath(); ctx.arc(-0.035 * s, -0.31 * s, 0.012 * s, 0, TAU); ctx.arc(0.035 * s, -0.31 * s, 0.012 * s, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, -0.275 * s, 0.014 * s, 0.01 * s, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = rgb([0.2, 0.45, 0.9], b);
        ctx.beginPath(); ctx.moveTo(0, -0.205 * s); ctx.lineTo(-0.05 * s, -0.23 * s); ctx.lineTo(-0.05 * s, -0.18 * s); ctx.closePath();
        ctx.moveTo(0, -0.205 * s); ctx.lineTo(0.05 * s, -0.23 * s); ctx.lineTo(0.05 * s, -0.18 * s); ctx.closePath(); ctx.fill();
        break;
      case 'bag':
        ctx.strokeStyle = rgb([0.4, 0.22, 0.1], b); ctx.lineWidth = Math.max(1.2, 0.025 * s);
        ctx.beginPath(); ctx.arc(0, -0.2 * s, 0.06 * s, Math.PI, TAU); ctx.stroke();
        ctx.fillStyle = rgb([0.2, 0.55, 0.62], b); rr(ctx, -0.15 * s, -0.2 * s, 0.3 * s, 0.19 * s, 0.035 * s); ctx.fill();
        ctx.fillStyle = rgb([0.95, 0.85, 0.6], b); ctx.fillRect(-0.15 * s, -0.13 * s, 0.3 * s, 0.03 * s);
        ctx.fillStyle = rgb(GOLD, b); ctx.fillRect(-0.025 * s, -0.15 * s, 0.05 * s, 0.05 * s);
        break;
      case 'crown':
        ctx.fillStyle = rgb(GOLD, b * 1.05);
        ctx.beginPath(); ctx.moveTo(-0.13 * s, 0); ctx.lineTo(-0.14 * s, -0.16 * s); ctx.lineTo(-0.07 * s, -0.08 * s); ctx.lineTo(0, -0.19 * s);
        ctx.lineTo(0.07 * s, -0.08 * s); ctx.lineTo(0.14 * s, -0.16 * s); ctx.lineTo(0.13 * s, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = rgb([0.9, 0.15, 0.3], b * 1.1); ctx.beginPath(); ctx.arc(0, -0.05 * s, 0.025 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = rgb([0.2, 0.5, 1.0], b * 1.1); ctx.beginPath(); ctx.arc(-0.075 * s, -0.04 * s, 0.018 * s, 0, TAU); ctx.arc(0.075 * s, -0.04 * s, 0.018 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = rgb([1, 1, 0.9], b * 1.1);
        ctx.beginPath(); ctx.arc(0, -0.19 * s, 0.018 * s, 0, TAU); ctx.arc(-0.14 * s, -0.16 * s, 0.015 * s, 0, TAU); ctx.arc(0.14 * s, -0.16 * s, 0.015 * s, 0, TAU); ctx.fill();
        break;
      case 'balloon':
        /* 底（結び目）から上に風船 */
        ctx.strokeStyle = 'rgba(240,235,225,' + (0.8 * b).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, 0.008 * s);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.05 * s, -0.3 * s, 0, -0.55 * s); ctx.stroke();
        var bg = ctx.createRadialGradient(-0.06 * s, -0.84 * s, 0.02 * s, 0, -0.77 * s, 0.24 * s);
        bg.addColorStop(0, rgb([1, 0.75, 0.8], b * 1.2)); bg.addColorStop(0.5, rgb([0.95, 0.2, 0.35], b)); bg.addColorStop(1, rgb([0.6, 0.08, 0.2], b));
        ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(0, -0.77 * s, 0.18 * s, 0.22 * s, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = rgb([0.7, 0.1, 0.22], b); ctx.beginPath(); ctx.moveTo(0, -0.56 * s); ctx.lineTo(-0.025 * s, -0.53 * s); ctx.lineTo(0.025 * s, -0.53 * s); ctx.closePath(); ctx.fill();
        break;
      case 'flag':
        ctx.strokeStyle = rgb(GOLD, b); ctx.lineWidth = Math.max(1.2, 0.04 * s);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -0.9 * s); ctx.stroke();
        ctx.fillStyle = rgb([0.85, 0.12, 0.15], b);
        ctx.beginPath(); ctx.moveTo(0, -0.9 * s); ctx.quadraticCurveTo(0.35 * s, -0.85 * s, 0.7 * s, -0.75 * s); ctx.quadraticCurveTo(0.35 * s, -0.6 * s, 0, -0.55 * s); ctx.closePath(); ctx.fill();
        ctx.fillStyle = rgb(GOLD, b * 1.1); ctx.beginPath(); ctx.arc(0, -0.92 * s, 0.06 * s, 0, TAU); ctx.fill();
        break;
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  };

  /* ---------- 発見メダルの小さな絵 ---------- */
  PR.GLYPH_COL = {
    perfect: [1, 0.85, 0.35], rush: [1, 0.6, 0.25], dark: [0.4, 0.45, 0.7], fly: [0.9, 0.3, 0.35], balloon: [1, 0.4, 0.55], lamp: [1, 0.9, 0.6],
    back: [0.5, 0.9, 0.5], broke: [0.8, 0.85, 0.95], fixed: [1, 0.7, 0.75], brake: [1, 0.35, 0.3], reverse: [0.4, 0.6, 1], tfast: [1, 0.55, 0.3],
    tslow: [0.45, 0.65, 1], tstop: [0.7, 0.7, 0.75], dance: [0.95, 0.6, 1], jump: [1, 0.95, 0.5], spin: [0.6, 1, 0.9], great: [1, 0.5, 0.8],
    sleep: [0.75, 0.75, 1], night: [0.6, 1, 0.45], upside: [1, 0.75, 0.4], rainbow: [1, 0.6, 0.5], coat: [0.9, 0.8, 0.7], star: [1, 1, 0.8],
    wheel: [0.7, 0.8, 1], allback: [1, 0.45, 0.6]
  };
  PR.glyph = function (ctx, id, x, y, r) {
    var c = PR.GLYPH_COL[id] || [1, 1, 1], w = 'rgba(255,255,255,0.95)', col = U.css(c), i;
    ctx.save(); ctx.translate(x, y);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = r * 0.16; ctx.strokeStyle = w; ctx.fillStyle = w;
    switch (id) {
      case 'perfect': star(ctx, 0, 0, r * 0.65, 5); break;
      case 'rush': ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.4); ctx.lineTo(-r * 0.1, 0.1 * r); ctx.lineTo(0.1 * r, -0.2 * r); ctx.lineTo(r * 0.6, r * 0.45); ctx.stroke(); break;
      case 'dark': ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.4, 0, TAU); ctx.stroke(); ctx.fillRect(-r * 0.18, r * 0.3, r * 0.36, r * 0.2); break;
      case 'fly': PR.item(ctx, 'tophat', -r * 0.1, r * 0.35, r * 2.2, -0.5, 1.1); ctx.beginPath(); ctx.arc(-r * 0.2, r * 0.6, r * 0.75, -1.4, -0.4); ctx.stroke(); break;
      case 'balloon': PR.item(ctx, 'balloon', 0, r * 0.8, r * 1.9, 0, 1.2); break;
      case 'lamp': ctx.fillRect(-r * 0.06, -r * 0.2, r * 0.12, r * 0.85); ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 0.18, 0, TAU); ctx.fill(); PR.item(ctx, 'tophat', 0, -r * 0.45, r * 1.5, 0.2, 1.1); break;
      case 'back': PR.item(ctx, 'straw', 0, r * 0.3, r * 2.2, 0, 1.1); ctx.beginPath(); ctx.moveTo(0, -r * 0.75); ctx.lineTo(0, -r * 0.35); ctx.stroke(); break;
      case 'broke': for (i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc((i - 1) * r * 0.35, -i % 2 * r * 0.2, r * 0.3, 0, TAU); ctx.fill(); } break;
      case 'fixed': ctx.rotate(0.6); ctx.fillStyle = U.css([1, 0.8, 0.75]); PR.rr(ctx, -r * 0.7, -r * 0.2, r * 1.4, r * 0.4, r * 0.2); ctx.fill(); ctx.fillStyle = w; ctx.fillRect(-r * 0.2, -r * 0.15, r * 0.4, r * 0.3); break;
      case 'brake': ctx.fillStyle = U.css([0.95, 0.15, 0.15]); ctx.beginPath(); ctx.arc(r * 0.15, 0, r * 0.42, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(-r * 0.75, -r * 0.25); ctx.lineTo(-r * 0.4, -r * 0.25); ctx.moveTo(-r * 0.75, r * 0.25); ctx.lineTo(-r * 0.4, r * 0.25); ctx.stroke(); break;
      case 'reverse': arrowArc(ctx, 0, 0, r * 0.5, w, r * 0.16, -1); break;
      case 'tfast': PR.note(ctx, -r * 0.05, r * 0.35, r * 0.85, w, 1); ctx.beginPath(); ctx.moveTo(-r * 0.75, -r * 0.2); ctx.lineTo(-r * 0.45, -r * 0.2); ctx.moveTo(-r * 0.8, r * 0.1); ctx.lineTo(-r * 0.5, r * 0.1); ctx.stroke(); break;
      case 'tslow': PR.note(ctx, -r * 0.1, r * 0.2, r * 0.85, w, 1); ctx.beginPath(); ctx.moveTo(-r * 0.7, r * 0.6); ctx.quadraticCurveTo(-r * 0.35, r * 0.4, 0, r * 0.6); ctx.quadraticCurveTo(r * 0.35, r * 0.8, r * 0.7, r * 0.6); ctx.stroke(); break;
      case 'tstop': PR.note(ctx, -r * 0.3, r * 0.3, r * 0.75, w, 1); ctx.fillRect(r * 0.25, -r * 0.4, r * 0.14, r * 0.7); ctx.fillRect(r * 0.5, -r * 0.4, r * 0.14, r * 0.7); break;
      case 'dance': ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 0.25, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(-r * 0.6, r * 0.55); ctx.quadraticCurveTo(-r * 0.3, -r * 0.2, 0, r * 0.55); ctx.quadraticCurveTo(r * 0.3, -r * 0.2, r * 0.6, r * 0.55); ctx.stroke(); break;
      case 'jump': ctx.beginPath(); ctx.arc(0, r * 0.55, r * 0.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); star(ctx, 0, -r * 0.35, r * 0.32, 5); break;
      case 'spin': ctx.beginPath(); for (i = 0; i <= 24; i++) { var a = i / 24 * TAU * 1.6, q = r * 0.08 + r * 0.5 * i / 24; if (i) ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); else ctx.moveTo(Math.cos(a) * q, Math.sin(a) * q); } ctx.stroke(); break;
      case 'great': for (i = 0; i < 8; i++) { var b = i / 8 * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(b) * r * 0.2, Math.sin(b) * r * 0.2); ctx.lineTo(Math.cos(b) * r * 0.65, Math.sin(b) * r * 0.65); ctx.stroke(); } break;
      case 'sleep': ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(r * 0.28, -r * 0.18, r * 0.48, 0, TAU); ctx.fill(); break;
      case 'night': ctx.fillStyle = U.css([0.8, 1, 0.5]); for (i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc([-0.4, 0.1, 0.45][i] * r, [0.2, -0.35, 0.3][i] * r, r * 0.16, 0, TAU); ctx.fill(); } break;
      case 'upside': ctx.fillRect(r * 0.3, -r * 0.65, r * 0.12, r * 1.3); ctx.beginPath(); ctx.moveTo(r * 0.3, -r * 0.6); ctx.lineTo(-r * 0.55, -r * 0.35); ctx.lineTo(r * 0.3, -r * 0.05); ctx.closePath(); ctx.fill(); break;
      case 'rainbow': var rc = ['#ff6b6b', '#ffb347', '#fff275', '#7be07b', '#6fa8ff']; ctx.lineWidth = r * 0.12; for (i = 0; i < 5; i++) { ctx.strokeStyle = rc[i]; ctx.beginPath(); ctx.arc(0, r * 0.4, r * (0.7 - i * 0.12), Math.PI, TAU); ctx.stroke(); } break;
      case 'coat': var cc = ['#f4efe4', '#9a5a2e', '#2a2630']; for (i = 0; i < 3; i++) { ctx.fillStyle = cc[i]; ctx.beginPath(); ctx.arc((i - 1) * r * 0.42, (i === 1 ? -0.2 : 0.15) * r, r * 0.25, 0, TAU); ctx.fill(); } break;
      case 'star': ctx.beginPath(); ctx.moveTo(-r * 0.65, r * 0.55); ctx.lineTo(r * 0.1, -r * 0.1); ctx.stroke(); star(ctx, r * 0.25, -r * 0.25, r * 0.35, 5); break;
      case 'wheel': ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, TAU); for (i = 0; i < 6; i++) { var e = i / 6 * TAU; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(e) * r * 0.55, Math.sin(e) * r * 0.55); } ctx.stroke(); break;
      case 'allback': ctx.fillStyle = U.css([1, 0.85, 0.9]); ctx.beginPath(); ctx.moveTo(0, r * 0.55); ctx.bezierCurveTo(-r * 0.9, -r * 0.1, -r * 0.35, -r * 0.75, 0, -r * 0.25); ctx.bezierCurveTo(r * 0.35, -r * 0.75, r * 0.9, -r * 0.1, 0, r * 0.55); ctx.fill(); break;
    }
    ctx.restore();
  };
  function star(ctx, x, y, r, n) {
    ctx.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r * 0.45 : r;
      if (i) ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else ctx.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    ctx.closePath(); ctx.fill();
  }
  PR.star = star;
})(window);
