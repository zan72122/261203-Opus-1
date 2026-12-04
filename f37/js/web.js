/* 輪転印刷機 — 紙の通り道（ウェブ）と、紙に刷られたインキの記録
   通り道は「円（ローラー）と点」を順につないだもの。円には巻きつく向き（左回り／右回り）がある。
   紙の上の位置 s（送った長さから数える）ごとに、1ページ（切り長さ L）ずつインキの濃さを覚える。 */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, cam = RP.cam, A = RP.art;
  var W = RP.web = {};
  var L = W.L = 0.7;            /* 切り長さ（版胴1回転） */
  W.y = 1.2;                    /* 紙が水平に流れる高さ */
  W.z0 = -0.5; W.z1 = 0.5;      /* 紙の幅 1m */

  /* 機械の並び（m） */
  var LY = RP.layout = {
    roll: { x: 0.9, y: 0.78, R0: 0.6, core: 0.085 },
    idler1: { x: 1.95, y: 1.66, r: 0.07 },
    dancer: { x: 2.42, y: 0.98, r: 0.085 },
    idler2: { x: 2.9, y: 1.13, r: 0.07 },
    units: [{ x0: 3.4, x1: 4.7 }, { x0: 5.7, x1: 7.0 }, { x0: 8.0, x1: 9.3 }, { x0: 10.3, x1: 11.6 }],
    dryer: { x0: 12.4, x1: 16.3, y0: 0.5, y1: 2.05 },
    chill: [{ x: 16.95, y: 0.98, r: 0.22, d: -1 }, { x: 17.5, y: 1.48, r: 0.22, d: 1 }, { x: 18.05, y: 0.98, r: 0.22, d: -1 }],
    cut: { x: 21.3 },
    del: { x0: 21.7, x1: 23.25, pile: 23.3 }
  };
  LY.units.forEach(function (u, i) { u.xc = (u.x0 + u.x1) * 0.5; u.i = i; });

  /* ---------- 通り道の計算 ---------- */
  var nodes = [], pieces = [];
  W.len = 0;
  function tangent(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, Ld = Math.sqrt(dx * dx + dy * dy);
    var phi = Math.atan2(dy, dx), th = phi - Math.asin(U.clamp((b.s - a.s) / Ld, -1, 1));
    var nx = -Math.sin(th), ny = Math.cos(th);
    return { th: th, x0: a.x - a.s * nx, y0: a.y - a.s * ny, x1: b.x - b.s * nx, y1: b.y - b.s * ny };
  }
  W.build = function (rollR, dancerY) {
    var r = LY.roll, ch = LY.chill;
    nodes.length = 0;
    var fl = W.flip ? 1 : -1;
    nodes.push({ x: r.x, y: r.y, r: rollR, s: fl * rollR, d: fl });
    nodes.push({ x: LY.idler1.x, y: LY.idler1.y, r: LY.idler1.r, s: -LY.idler1.r, d: -1 });
    nodes.push({ x: LY.dancer.x, y: dancerY, r: LY.dancer.r, s: LY.dancer.r, d: 1 });
    nodes.push({ x: LY.idler2.x, y: LY.idler2.y, r: LY.idler2.r, s: -LY.idler2.r, d: -1 });
    for (var i = 0; i < ch.length; i++) nodes.push({ x: ch[i].x, y: ch[i].y, r: ch[i].r, s: ch[i].d * ch[i].r, d: ch[i].d });
    nodes.push({ x: LY.cut.x, y: W.y, r: 0, s: 0, d: 0 });
    pieces.length = 0;
    var l = 0, prevT = null;
    for (i = 0; i < nodes.length - 1; i++) {
      var t = tangent(nodes[i], nodes[i + 1]);
      if (prevT && nodes[i].r > 0) {
        /* 円に巻きつく部分 */
        var n = nodes[i], a0 = Math.atan2(prevT.y1 - n.y, prevT.x1 - n.x), a1 = Math.atan2(t.y0 - n.y, t.x0 - n.x);
        var sw = n.d > 0 ? U.wrap(a1 - a0, U.TAU) : -U.wrap(a0 - a1, U.TAU);
        if (Math.abs(sw) > U.TAU - 0.02) sw = 0;
        var al = Math.abs(sw) * n.r;
        if (al > 1e-4) { pieces.push({ arc: true, cx: n.x, cy: n.y, r: n.r, a0: a0, sw: sw, l0: l, len: al, d: n.d }); l += al; }
      }
      var dx = t.x1 - t.x0, dy = t.y1 - t.y0, ll = Math.sqrt(dx * dx + dy * dy);
      pieces.push({ arc: false, x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, ux: dx / ll, uy: dy / ll, l0: l, len: ll });
      l += ll; prevT = t;
    }
    W.len = l;
    /* 水平に流れる区間（インフィード〜冷却ローラー）の始まり */
    var h = pieces[firstHorizontal()];
    W.hl0 = h.l0; W.hx0 = h.x0;
    return pieces;
  };
  function firstHorizontal() {
    for (var i = 0; i < pieces.length; i++) if (!pieces[i].arc && Math.abs(pieces[i].uy) < 1e-3 && pieces[i].len > 5) return i;
    return 0;
  }
  /* 水平区間の x → 通り道の位置 */
  W.lAtX = function (x) { return W.hl0 + (x - W.hx0); };
  /* 最後の水平区間（冷却ローラー → カッター） */
  W.lAtXEnd = function (x) { var p = pieces[pieces.length - 1]; return p.l0 + (x - p.x0); };
  W.pieces = function () { return pieces; };
  /* 通り道の位置 l の点と向き */
  W.at = function (l, out) {
    out = out || {};
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      if (l <= p.l0 + p.len || i === pieces.length - 1) {
        var t = U.clamp(l - p.l0, 0, p.len);
        if (p.arc) {
          var a = p.a0 + p.sw * (t / p.len);
          out.x = p.cx + p.r * Math.cos(a); out.y = p.cy + p.r * Math.sin(a);
          var sg = p.sw > 0 ? 1 : -1; out.ux = -Math.sin(a) * sg; out.uy = Math.cos(a) * sg;
        } else { out.x = p.x0 + p.ux * t; out.y = p.y0 + p.uy * t; out.ux = p.ux; out.uy = p.uy; }
        return out;
      }
    }
    return out;
  };

  /* ---------- 紙とインキの記録 ---------- */
  W.reset = function (set) {
    W.set = set;
    W.feed = 0;              /* 送った長さ */
    W.v = 0;                 /* 紙の速さ m/s */
    W.pages = {};            /* ページ番号 → [k,c,m,y] */
    W.lastS = {};
    W.blur = 0;
  };
  W.rec = function (p) { return W.pages[p] || A.EMPTY; };
  W.recNew = function (p) { return W.pages[p] || (W.pages[p] = A.newRec()); };
  /* 紙を送る */
  W.advance = function (ds) {
    W.feed += ds;
    /* 古いページの記録はすてる */
    if ((Math.floor(W.feed / L) & 63) === 0) {
      var lim = Math.floor((W.feed - W.len) / L) - 4;
      for (var k in W.pages) if (+k < lim) delete W.pages[k];
    }
  };
  /* 通り道の位置 l を、ページのまん中が通りすぎたら fn(記録, ページ番号)。
     ダンサーが動くと通り道の長さが変わるので、前のフレームの位置を覚えておいて、その間を全部 */
  W.pass = function (id, l, fn) {
    var sNew = W.feed - l, sOld = W.lastS[id];
    if (sOld === undefined) sOld = sNew;
    var pA = Math.ceil(sOld / L - 0.5 + 1e-9), pB = Math.floor(sNew / L - 0.5);
    for (var p = pA; p <= pB; p++) fn(W.recNew(p), p);
    W.lastS[id] = Math.max(sOld, sNew);
  };
  /* ---------- 描く ---------- */
  var tmp = {}, PAPER = A.PAPER;
  /* 平らな紙の一部（直線区間の l0..l1）を、ページごと・奥行きの帯ごとに貼る */
  function drawStraight(ctx, p, la, lb, blur, shade) {
    var dpr = RP.view.dpr, set = W.set;
    var tx = p.x0 + p.ux * (la - p.l0), ty = p.y0 + p.uy * (la - p.l0);
    var bx = p.x0 + p.ux * (lb - p.l0), by = p.y0 + p.uy * (lb - p.l0);
    /* どちらの面が見えるか：刷った面は進む向きの左側 */
    var nx = -p.uy, ny = p.ux, mx = (tx + bx) * 0.5, my = (ty + by) * 0.5;
    var face = nx * (cam.x - mx) + ny * (cam.y - my);
    var z0 = W.z0, z1 = W.z1;
    if (face <= 0) {
      /* 裏側：白い紙（少し暗い） */
      ctx.fillStyle = U.lit(PAPER, 0.62 + 0.15 * Math.max(0, -ny), null);
      ctx.beginPath();
      RP.draw.mv(ctx, tx, ty, z0); RP.draw.ln(ctx, bx, by, z0); RP.draw.ln(ctx, bx, by, z1); RP.draw.ln(ctx, tx, ty, z1); ctx.closePath(); ctx.fill();
      return;
    }
    /* 画面上の大きさで帯の数を決める */
    var hpx = Math.abs(cam.sy(my, z0) - cam.sy(my, z1)) + Math.abs(cam.sx(mx, z0) - cam.sx(mx, z1));
    var ns = U.clamp(Math.round(hpx / 26), 1, 7);
    var feed = W.feed, TW = A.TW, TH = A.TH;
    /* 下地の紙（継ぎ目のすきまをうめる） */
    ctx.fillStyle = U.css(PAPER);
    ctx.beginPath();
    RP.draw.mv(ctx, tx, ty, z0); RP.draw.ln(ctx, bx, by, z0); RP.draw.ln(ctx, bx, by, z1); RP.draw.ln(ctx, tx, ty, z1); ctx.closePath(); ctx.fill();
    var sA = feed - lb, sB = feed - la;     /* 下流の端（小さい s）〜上流の端 */
    var p0 = Math.floor(sA / L), p1 = Math.floor((sB - 1e-6) / L);
    for (var pg = p0; pg <= p1; pg++) {
      var s0 = Math.max(sA, pg * L), s1 = Math.min(sB, (pg + 1) * L);
      if (s1 - s0 < 1e-5) continue;
      var rc = W.pages[pg];
      if (!rc || (A.isBlank(rc) && !rc.toast)) continue;   /* 何も刷っていない所は下地のまま */
      var img = A.page(set, rc, blur);
      /* s が大きい＝上流＝絵の左 */
      var u0 = TW * (1 - (s1 / L - pg)), u1 = TW * (1 - (s0 / L - pg));
      var l0 = feed - s1, l1 = feed - s0;        /* l0 < l1 */
      var x0 = p.x0 + p.ux * (l0 - p.l0), y0 = p.y0 + p.uy * (l0 - p.l0);
      var x1 = p.x0 + p.ux * (l1 - p.l0), y1 = p.y0 + p.uy * (l1 - p.l0);
      var du = u1 - u0; if (du < 0.05) continue;
      for (var i = 0; i < ns; i++) {
        var za = z0 + (z1 - z0) * i / ns, zb = z0 + (z1 - z0) * (i + 1) / ns;
        var va = TH * (0.5 - za), vb = TH * (0.5 - zb);   /* va > vb */
        var Cx = cam.sx(x0, zb), Cy = cam.sy(y0, zb), Dx = cam.sx(x1, zb), Dy = cam.sy(y1, zb);
        var Ax = cam.sx(x0, za), Ay = cam.sy(y0, za);
        var dv = va - vb;
        /* 継ぎ目が見えないよう少し重ねる */
        var ex = 1.2, ey = 0.6;
        ctx.setTransform(dpr * (Dx - Cx) / du, dpr * (Dy - Cy) / du, dpr * (Ax - Cx) / dv, dpr * (Ay - Cy) / dv, dpr * Cx, dpr * Cy);
        ctx.drawImage(img, u0, vb, du, dv, -ex * 0.5, -ey * 0.5, du + ex, dv + ey);
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (shade > 0.01) {
      ctx.fillStyle = 'rgba(20,22,26,' + shade.toFixed(3) + ')';
      ctx.beginPath();
      RP.draw.mv(ctx, tx, ty, z0); RP.draw.ln(ctx, bx, by, z0); RP.draw.ln(ctx, bx, by, z1); RP.draw.ln(ctx, tx, ty, z1); ctx.closePath(); ctx.fill();
    }
  }
  /* カッターの先（切らずに流れる紙の帯）：直線の区間を描く */
  W.drawPiece = function (ctx, p, la, lb, shade) {
    if (lb - la < 1e-4) return;
    drawStraight(ctx, p, la, lb, W.blurLevel(), shade || 0);
  };
  /* 速さに合わせたぼかしの段階 */
  W.blurLevel = function () {
    var px = W.v * (1 / 60) * A.TW / L;   /* 1フレームで動くテクスチャの画素 */
    var b = A.BLUR, best = 0;
    for (var i = 1; i < b.length; i++) if (b[i] <= px * 0.75 + 0.5) best = i;
    return best;
  };
  /* 通り道の la..lb の区間を描く */
  W.drawRange = function (ctx, la, lb, opt) {
    opt = opt || {};
    var blur = W.blurLevel(), base = opt.shade || 0;
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i], a = Math.max(la, p.l0), b = Math.min(lb, p.l0 + p.len);
      if (b - a < 1e-4) continue;
      if (!p.arc) {
        /* 上を向いた面ほど明るい（天井の明かり） */
        var sh = base + (p.ux * 1 >= 0 ? 0.28 * (1 - Math.max(0, p.ux)) : 0.28) * 0.9;
        drawStraight(ctx, p, a, b, blur, sh);
      } else {
        /* 巻きつく部分は短い直線に分けて */
        var nseg = Math.max(2, Math.ceil(Math.abs(p.sw) / 0.35));
        for (var k = 0; k < nseg; k++) {
          var ta = U.clamp((a - p.l0) / p.len, 0, 1), tb = U.clamp((b - p.l0) / p.len, 0, 1);
          var t0 = ta + (tb - ta) * k / nseg, t1 = ta + (tb - ta) * (k + 1) / nseg;
          var ang0 = p.a0 + p.sw * t0, ang1 = p.a0 + p.sw * t1;
          var sp = { x0: p.cx + p.r * Math.cos(ang0), y0: p.cy + p.r * Math.sin(ang0) };
          var ex = p.cx + p.r * Math.cos(ang1), ey = p.cy + p.r * Math.sin(ang1);
          var dx = ex - sp.x0, dy = ey - sp.y0, ll = Math.sqrt(dx * dx + dy * dy) || 1e-4;
          sp.ux = dx / ll; sp.uy = dy / ll; sp.l0 = p.l0 + t0 * p.len; sp.len = (t1 - t0) * p.len;
          /* 弦の長さを弧の長さに合わせる（テクスチャの位置がずれないよう） */
          sp.ux *= ll / sp.len; sp.uy *= ll / sp.len;
          var mid = (ang0 + ang1) * 0.5, up = Math.sin(mid) * (p.d < 0 ? 1 : -1);
          drawStraight(ctx, sp, sp.l0, sp.l0 + sp.len, blur, base + 0.12 + 0.22 * (1 - Math.max(0, up)));
        }
      }
    }
  };
})(window);
