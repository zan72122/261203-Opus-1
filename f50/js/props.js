/* 製氷 — さわれる小道具（蛇口・排水コック・色水のびん・おもちゃかご・クレーンのボタン・雪のレバー・冷凍機の霜）と、
 * 床の水たまり・雪・シャーベット・しぶき・霜のかけら・発見の棚・出来ばえの星。
 * 当たり判定の形は、描くときに毎フレーム登録する（hit で一番優先の高いものを返す）。
 */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U, V = SEI.view, cam = SEI.cam, Wd = SEI.world, S = SEI.scene;
  var P = SEI.props = { hits: [] };
  var B = Wd.block, SH = Wd.shell, BASE = Wd.base, BOT = Wd.BOT, RIM = Wd.RIM, FC = Wd.faucet;
  var rnd = U.rng(9191), nz = U.makeNoise(4711);
  var TAU = U.TAU;
  var q = [0, 0, 0], q2 = [0, 0, 0];

  function pt(x, y, z) { return cam.p(x, y, z, [0, 0, 0]); }
  function pxm(p) { return cam.f / p[2]; }

  /* ---------- 置き場所（画面の形に合わせる） ---------- */
  var L = P.L = {};
  P.layout = function () {
    var W = V.W, H = V.H, portrait = H > W * 1.05;
    var b = cam.onPlaneY(W * (portrait ? 0.13 : 0.11), H * (portrait ? 0.86 : 0.84), 0) || [-1.45, 0, 0.2];
    L.basket = [Math.min(b[0], -1.02), 0, U.clamp(b[2], -0.9, 1.4)];
    var bb = cam.onPlaneY(W * (portrait ? 0.2 : 0.11), H * (portrait ? 0.43 : 0.5), 0) || [-1.6, 0, 1.2];
    L.ballHome = portrait ? [bb[0], 0.36, U.clamp(bb[2], 1.6, 2.6)] : [Math.min(bb[0], -1.3), 0.36, U.clamp(bb[2], 0.75, 2.0)];
    var c = cam.onPlaneY(W * (portrait ? 0.84 : 0.86), H * (portrait ? 0.86 : 0.81), 0) || [1.0, 0, -1.08];
    if (c[2] > -0.75 && c[0] < 1.25) c[0] = 1.25;
    L.cart = [c[0], 0, c[2]];
    var pd = cam.onPlaneZ(W * (portrait ? 0.13 : 0.205), H * (portrait ? 0.5 : 0.52), -0.42) || [-1.05, 0.8, -0.42];
    L.pend = [Math.min(pd[0], -0.86), U.clamp(pd[1], 0.62, 1.25), -0.42];
    L.lever = [-0.1, 1.0, Wd.ZW - 0.04];
    P.hud = null;
  };

  /* ---------- 当たり判定 ---------- */
  function hitC(k, i, pr, x, y, r, extra) { P.hits.push({ k: k, i: i, pr: pr, x: x, y: y, r: r, e: extra }); }
  function hitPoly(k, i, pr, poly, extra) { P.hits.push({ k: k, i: i, pr: pr, poly: poly, e: extra }); }
  function hull2(pts) {
    pts = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], up = [], i;
    for (i = 0; i < pts.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], pts[i]) <= 0) lo.pop(); lo.push(pts[i]); }
    for (i = pts.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], pts[i]) <= 0) up.pop(); up.push(pts[i]); }
    lo.pop(); up.pop();
    return lo.concat(up);
  }
  function boxHull(x0, y0, z0, x1, y1, z1, grow) {
    var pts = [];
    for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) for (var c = 0; c < 2; c++) {
      var p = cam.p(a ? x1 : x0, b ? y1 : y0, c ? z1 : z0, q); pts.push([p[0], p[1]]);
    }
    var h = hull2(pts);
    if (grow) {
      var cx = 0, cy = 0, i;
      for (i = 0; i < h.length; i++) { cx += h[i][0] / h.length; cy += h[i][1] / h.length; }
      for (i = 0; i < h.length; i++) { var dx = h[i][0] - cx, dy = h[i][1] - cy, l = Math.sqrt(dx * dx + dy * dy) || 1; h[i][0] += dx / l * grow; h[i][1] += dy / l * grow; }
    }
    return h;
  }
  P.boxHull = boxHull;
  function pathPts(c, pts) { c.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }

  P.hit = function (x, y) {
    var G = SEI.game, best = null, bd = 0;
    for (var i = 0; i < P.hits.length; i++) {
      var h = P.hits[i], inside = false, d = 0;
      if (h.poly) { inside = U.inPoly(h.poly, x, y); d = 0.5; }
      else { var dx = x - h.x, dy = y - h.y; d = Math.sqrt(dx * dx + dy * dy) / h.r; inside = d < 1; }
      if (!inside) continue;
      if (!best || h.pr > best.pr || h.pr === best.pr && d < bd) { best = h; bd = d; }
    }
    var res = best ? { k: best.k, i: best.i, which: best.e } : null;
    if (res && res.k === 'mold') res.w = cam.onPlaneY(x, y, B.y1);
    /* 水たまり（床の上の点で調べる） */
    if (!res || res.k === 'none') {
      var w = cam.onPlaneY(x, y, 0);
      if (w) {
        var ps = ['front', 'main'];
        for (var k = 0; k < 2; k++) {
          var pd = G.pud[ps[k]];
          if (pd.area < 0.02) continue;
          var sh = pudGeo(ps[k], pd.area);
          var ex = (w[0] - sh.cx) / sh.R, ez = (w[2] - sh.cz) / (sh.R * 0.82);
          if (ex * ex + ez * ez < 1.25) return { k: 'puddle', which: ps[k], w: w };
        }
      }
    }
    return res || { k: 'none' };
  };

  /* ---------- 小さな絵の道具 ---------- */
  function rr(c, x, y, w, h, r) {
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function sparkle(c, x, y, s, a) {
    if (a <= 0.01) return;
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, a);
    var gr = c.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.25, 'rgba(230,245,255,0.35)'); gr.addColorStop(1, 'rgba(230,245,255,0)');
    c.fillStyle = gr; c.fillRect(x - s, y - s, s * 2, s * 2);
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath(); c.moveTo(x - s, y); c.lineTo(x, y - s * 0.06); c.lineTo(x + s, y); c.lineTo(x, y + s * 0.06); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(x, y - s); c.lineTo(x - s * 0.06, y); c.lineTo(x, y + s); c.lineTo(x + s * 0.06, y); c.closePath(); c.fill();
    c.restore();
  }
  P.sparkle = sparkle;
  function glow(c, x, y, r, a, col) {
    if (a <= 0.01) return;
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, a);
    var gr = c.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col || 'rgba(255,250,225,0.55)'); gr.addColorStop(1, 'rgba(255,250,225,0)');
    c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }
  function star5(c, x, y, r, rot) {
    c.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = rot - Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r;
      if (i) c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); else c.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    c.closePath();
  }
  P.star5 = star5;

  /* おもちゃの絵（画面の上で、s = 1m あたりの px） */
  function drawDuck(c, x, y, s, dir, a, wob, under) {
    c.save(); c.translate(x, y); c.scale(dir * s, s); c.rotate(Math.sin(wob * 14) * 0.3 * wob);
    c.globalAlpha *= a;
    var gr = c.createLinearGradient(0, -0.11, 0, 0.01);
    gr.addColorStop(0, under ? '#e8e09a' : '#ffe15a'); gr.addColorStop(1, under ? '#bfae5a' : '#eeb01e');
    c.fillStyle = gr;
    c.beginPath(); c.ellipse(-0.005, -0.035, 0.088, 0.048, 0, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(-0.07, -0.05); c.quadraticCurveTo(-0.115, -0.085, -0.1, -0.035); c.closePath(); c.fill();
    c.beginPath(); c.arc(0.05, -0.098, 0.043, 0, TAU); c.fill();
    c.fillStyle = under ? '#d7a070' : '#ff8a2a';
    c.beginPath(); c.ellipse(0.098, -0.09, 0.03, 0.012, 0.1, 0, TAU); c.fill();
    c.fillStyle = '#2c2a30';
    c.beginPath(); c.arc(0.06, -0.108, 0.0075, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.beginPath(); c.arc(0.062, -0.111, 0.0025, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(190,130,20,0.55)'; c.lineWidth = 0.006;
    c.beginPath(); c.arc(-0.02, -0.04, 0.035, 0.2, 2.2); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath(); c.ellipse(0.03, -0.12, 0.016, 0.009, -0.4, 0, TAU); c.fill();
    c.restore();
  }
  function drawFlower(c, x, y, s, a, under, sway) {
    c.save(); c.translate(x, y); c.scale(s, s); c.rotate(sway || 0);
    c.globalAlpha *= a;
    c.strokeStyle = under ? '#4f8a6a' : '#3f9a42'; c.lineWidth = 0.009; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(0.012, -0.08, 0, -0.16); c.stroke();
    c.fillStyle = under ? '#5f9c7c' : '#4cae4c';
    c.beginPath(); c.ellipse(0.025, -0.06, 0.028, 0.011, -0.5, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(-0.022, -0.095, 0.024, 0.01, 0.5, 0, TAU); c.fill();
    c.translate(0, -0.17);
    for (var i = 0; i < 6; i++) {
      c.save(); c.rotate(i / 6 * TAU);
      c.fillStyle = under ? '#e7a3c3' : '#ff79a9';
      c.beginPath(); c.ellipse(0.028, 0, 0.026, 0.015, 0, 0, TAU); c.fill();
      c.restore();
    }
    c.fillStyle = under ? '#f0d68a' : '#ffd23f';
    c.beginPath(); c.arc(0, 0, 0.016, 0, TAU); c.fill();
    c.restore();
  }
  var BALLC = ['#e8453c', '#f7f4ee', '#2f7de0', '#f7f4ee', '#f5c02a', '#f7f4ee'];
  function drawBall(c, x, y, r, spin, a) {
    c.save(); c.globalAlpha *= a; c.translate(x, y);
    c.save();
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip();
    var px = -0.22 * r, py = -0.5 * r;
    for (var k = 0; k < 6; k++) {
      var a0 = spin + k / 6 * TAU, a1 = a0 + TAU / 6, am = (a0 + a1) / 2;
      c.fillStyle = BALLC[k];
      c.beginPath(); c.moveTo(px, py);
      c.quadraticCurveTo(px + Math.cos(a0 + 0.25) * r * 1.4, py + Math.sin(a0 + 0.25) * r * 1.4, px + Math.cos(a0) * r * 2.6, py + Math.sin(a0) * r * 2.6);
      c.lineTo(px + Math.cos(am) * r * 2.8, py + Math.sin(am) * r * 2.8);
      c.lineTo(px + Math.cos(a1) * r * 2.6, py + Math.sin(a1) * r * 2.6);
      c.quadraticCurveTo(px + Math.cos(a1 + 0.25) * r * 1.4, py + Math.sin(a1 + 0.25) * r * 1.4, px, py);
      c.fill();
    }
    c.fillStyle = '#f7f4ee'; c.beginPath(); c.ellipse(px, py, r * 0.16, r * 0.12, 0, 0, TAU); c.fill();
    var gr = c.createRadialGradient(-0.35 * r, -0.4 * r, r * 0.05, 0, 0, r * 1.05);
    gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.45, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(15,25,40,0.5)');
    c.fillStyle = gr; c.fillRect(-r, -r, r * 2, r * 2);
    c.restore();
    c.fillStyle = 'rgba(255,255,255,0.7)';
    c.beginPath(); c.ellipse(-0.38 * r, -0.46 * r, r * 0.16, r * 0.09, -0.6, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(30,35,45,0.35)'; c.lineWidth = 1;
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.restore();
  }
  P.drawDuck = drawDuck; P.drawFlower = drawFlower; P.drawBall = drawBall;

  /* ---------- 冷凍機の霜・つらら・ランプ ---------- */
  var icicles = null;
  P.drawCooler = function (c, G, t) {
    var CL = S.cooler, z = Wd.ZW - CL.zoff;
    var poly = V.proj([[CL.x0, CL.y0 - 0.08, z], [CL.x1, CL.y0 - 0.08, z], [CL.x1, CL.y1, z], [CL.x0, CL.y1, z]]);
    var cx = 0, cy = 0, i;
    for (i = 0; i < 4; i++) { cx += poly[i][0] / 4; cy += poly[i][1] / 4; }
    var gp = poly.map(function (p) { return [p[0] + (p[0] - cx) * 0.12, p[1] + (p[1] - cy) * 0.25]; });
    hitPoly('cooler', 0, 60, gp);
    /* 画面のはしで切れているとき（縦画面）：見えているところを広めにさわれるように */
    var cxv = U.clamp(cx, 46, V.W - 46), cyv = U.clamp(cy, 46, V.H - 46);
    if (Math.abs(cxv - cx) > 1 || Math.abs(cyv - cy) > 1) hitC('cooler', 0, 61, cxv, cyv, 90);
    var f = G.frostC;
    if (!icicles) {
      icicles = [];
      for (var x = CL.x0 + 0.03; x < CL.x1; x += 0.045 + rnd() * 0.04) icicles.push({ x: x, l: 0.4 + rnd() * 0.6, w: 0.012 + rnd() * 0.012 });
    }
    if (f > 0.02) {
      c.save();
      c.beginPath(); pathPts(c, poly.slice(0, 4)); c.clip();
      c.globalAlpha = Math.min(1, f * 1.1) * 0.85; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H);
      c.globalAlpha = f * 0.42; c.fillStyle = '#eef5fa'; c.fillRect(0, 0, V.W, V.H);
      c.restore();
      /* ファンが白く覆われる */
      if (f > 0.45) {
        for (i = 0; i < CL.fans.length; i++) {
          var F = CL.fans[i];
          c.save(); V.setLocal(c, F.m);
          c.globalAlpha = U.sat((f - 0.45) * 1.8) * 0.9;
          var gr = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.27);
          gr.addColorStop(0, 'rgba(240,247,252,0.7)'); gr.addColorStop(0.8, 'rgba(232,242,250,0.95)'); gr.addColorStop(1, 'rgba(232,242,250,0.4)');
          c.fillStyle = gr; c.beginPath(); c.arc(0, 0, 0.27, 0, TAU); c.fill();
          c.globalAlpha *= 0.6; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(-0.3, -0.3, 0.6, 0.6);
          c.restore();
        }
      }
      /* つらら */
      if (f > 0.2) {
        var k = U.sat((f - 0.2) / 0.8);
        c.fillStyle = 'rgba(232,244,252,0.92)';
        c.beginPath();
        for (i = 0; i < icicles.length; i++) {
          var ic = icicles[i], len = ic.l * 0.2 * k;
          if (len < 0.008) continue;
          var a = cam.p(ic.x - ic.w, CL.y0 - 0.03, z - 0.04, q), b = cam.p(ic.x + ic.w, CL.y0 - 0.03, z - 0.04, q2);
          var tip = cam.p(ic.x, CL.y0 - 0.03 - len, z - 0.04, [0, 0, 0]);
          c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(tip[0], tip[1]); c.closePath();
        }
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 0.8; c.stroke();
      }
    }
    /* 止まっている：やさしく点滅するランプと、たたいてほしいきらめき */
    var lp = cam.p(CL.x1 - 0.1, CL.y0 + 0.1, z - 0.01, [0, 0, 0]), ls = Math.max(3, 0.03 * pxm(lp));
    var on = G.running ? 1 : 0.5 + 0.5 * Math.sin(t * 4);
    c.fillStyle = G.running ? 'rgba(110,220,120,0.95)' : U.rgba(120, 190, 255, 0.5 + 0.5 * on);
    c.beginPath(); c.arc(lp[0], lp[1], ls, 0, TAU); c.fill();
    glow(c, lp[0], lp[1], ls * 4, 0.6 * on, G.running ? 'rgba(140,255,150,0.6)' : 'rgba(150,210,255,0.6)');
    if (!G.running) {
      var ph = (t * 0.9) % 1;
      sparkle(c, cx + (poly[1][0] - cx) * 0.6 * Math.sin(t * 1.3), cy + 10 * Math.cos(t * 2), 26, 0.7 * Math.sin(ph * Math.PI));
    }
  };

  /* ---------- 雪のレバー（奥の壁） ---------- */
  var leverAng = -1.0;
  P.drawLever = function (c, G, t, dt) {
    var p = L.lever, m = V.localAffine(p, [1, 0, 0], [0, -1, 0]);
    leverAng = U.approach(leverAng, G.snowOn ? 0.9 : -0.9, 9, dt || 0.016);
    c.save(); V.setLocal(c, m);
    /* 壁の箱 */
    c.fillStyle = 'rgba(25,35,45,0.25)'; c.beginPath(); rr(c, -0.115, -0.145, 0.25, 0.32, 0.02); c.fill();
    var gr = c.createLinearGradient(0, -0.16, 0, 0.16);
    gr.addColorStop(0, '#c9d3db'); gr.addColorStop(1, '#8794a0');
    c.fillStyle = gr; c.beginPath(); rr(c, -0.12, -0.16, 0.24, 0.32, 0.025); c.fill();
    c.strokeStyle = 'rgba(60,72,84,0.7)'; c.lineWidth = 0.008; c.stroke();
    /* 雪の結晶のしるし */
    c.save(); c.translate(0, -0.085);
    c.strokeStyle = G.snowOn ? '#ffffff' : '#3d7fc4'; c.lineWidth = 0.011; c.lineCap = 'round';
    c.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = i / 6 * TAU, ca = Math.cos(a), sa = Math.sin(a);
      c.moveTo(0, 0); c.lineTo(ca * 0.05, sa * 0.05);
      c.moveTo(ca * 0.03, sa * 0.03); c.lineTo(ca * 0.03 + Math.cos(a + 0.8) * 0.016, sa * 0.03 + Math.sin(a + 0.8) * 0.016);
      c.moveTo(ca * 0.03, sa * 0.03); c.lineTo(ca * 0.03 + Math.cos(a - 0.8) * 0.016, sa * 0.03 + Math.sin(a - 0.8) * 0.016);
    }
    c.stroke();
    if (G.snowOn) { c.fillStyle = 'rgba(120,180,240,0.6)'; c.beginPath(); c.arc(0, 0, 0.065, 0, TAU); c.globalCompositeOperation = 'destination-over'; c.fill(); }
    c.restore();
    /* レバー */
    c.save(); c.translate(0, 0.06);
    c.fillStyle = '#4f5b66'; c.beginPath(); c.arc(0, 0, 0.03, 0, TAU); c.fill();
    c.rotate(leverAng);
    c.strokeStyle = '#59636d'; c.lineWidth = 0.022; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0.15, 0); c.stroke();
    var bg = c.createRadialGradient(0.145, -0.012, 0.005, 0.15, 0, 0.04);
    bg.addColorStop(0, '#ff9c8a'); bg.addColorStop(0.5, '#e2403a'); bg.addColorStop(1, '#9e2420');
    c.fillStyle = bg; c.beginPath(); c.arc(0.15, 0, 0.038, 0, TAU); c.fill();
    c.restore();
    c.restore();
    var cp = cam.p(p[0] + 0.03, p[1], p[2], [0, 0, 0]), s = pxm(cp);
    hitC('lever', 0, 85, cp[0], cp[1], Math.max(44, 0.26 * s));
    if (G.phase === 'idle' && hintIs('lever', t)) sparkle(c, cp[0] + 0.12 * s, cp[1] - 0.04 * s, 22, hintA(t));
  };

  /* ---------- ヒント（さわれる所が、ときどきキラッ） ---------- */
  var HINTS = ['faucet', 'bottle', 'toy', 'lever', 'cooler', 'drain'];
  function hintIs(name, t) { return HINTS[Math.floor(t / 2.4) % HINTS.length] === name; }
  function hintA(t) { var u = (t / 2.4) % 1; return Math.sin(u * Math.PI) * 0.8; }

  /* ---------- 蛇口と水の流れ ---------- */
  var wheelAng = 0;
  P.drawFaucet = function (c, G, t, dt) {
    var fx = FC.x, fz = FC.z, top = FC.top, sp = FC.spout;
    wheelAng += G.flow * (dt || 0.016) * 7;
    var a = pt(fx, 0, fz), b = pt(fx, top, fz), wa = 0.055 * pxm(a), wb = 0.055 * pxm(b);
    /* 床の影 */
    c.fillStyle = 'rgba(15,22,30,0.3)';
    c.beginPath(); c.ellipse(a[0] + 4, a[1] + 2, wa * 1.8, wa * 0.6, 0, 0, TAU); c.fill();
    /* 柱 */
    var gr = c.createLinearGradient(a[0] - wa / 2, 0, a[0] + wa / 2, 0);
    gr.addColorStop(0, '#5e6a75'); gr.addColorStop(0.35, '#dfe7ed'); gr.addColorStop(0.7, '#9aa8b4'); gr.addColorStop(1, '#58646f');
    c.fillStyle = gr;
    c.beginPath(); c.moveTo(a[0] - wa / 2, a[1]); c.lineTo(b[0] - wb / 2, b[1]); c.lineTo(b[0] + wb / 2, b[1]); c.lineTo(a[0] + wa / 2, a[1]); c.closePath(); c.fill();
    c.fillStyle = '#6c7884'; c.beginPath(); c.ellipse(a[0], a[1], wa * 1.25, wa * 0.42, 0, 0, TAU); c.fill();
    /* うで */
    var s1 = pt(sp[0], top, fz), s2 = pt(sp[0], sp[1], fz), ws = 0.05 * pxm(s1);
    var ga = c.createLinearGradient(0, b[1] - ws / 2, 0, b[1] + ws / 2);
    ga.addColorStop(0, '#e9eff3'); ga.addColorStop(0.5, '#a6b3be'); ga.addColorStop(1, '#5c6873');
    c.fillStyle = ga;
    c.beginPath(); c.moveTo(b[0], b[1] - wb / 2); c.lineTo(s1[0], s1[1] - ws / 2); c.lineTo(s1[0], s1[1] + ws / 2); c.lineTo(b[0], b[1] + wb / 2); c.closePath(); c.fill();
    c.fillStyle = '#c3ced6'; c.beginPath(); c.arc(b[0], b[1], wb * 0.62, 0, TAU); c.fill();
    c.beginPath(); c.arc(s1[0], s1[1], ws * 0.55, 0, TAU); c.fill();
    c.fillStyle = gr;
    c.fillRect(s2[0] - ws * 0.4, s1[1], ws * 0.8, s2[1] - s1[1]);
    c.fillStyle = '#4a5560'; c.beginPath(); c.ellipse(s2[0], s2[1], ws * 0.5, ws * 0.18, 0, 0, TAU); c.fill();
    /* 青いハンドル（回る） */
    var hp = [fx, 0.74, fz - 0.045], m = V.localAffine(hp, [1, 0, 0], [0, -1, 0]);
    c.save(); V.setLocal(c, m);
    c.strokeStyle = '#2a64c8'; c.lineWidth = 0.02;
    c.beginPath(); c.arc(0, 0, 0.075, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(160,200,255,0.8)'; c.lineWidth = 0.006;
    c.beginPath(); c.arc(0, 0, 0.078, Math.PI * 1.1, Math.PI * 1.7); c.stroke();
    c.strokeStyle = '#2f6fd6'; c.lineWidth = 0.014;
    c.beginPath();
    for (var k = 0; k < 4; k++) { var an = wheelAng + k * Math.PI / 2; c.moveTo(0, 0); c.lineTo(Math.cos(an) * 0.072, Math.sin(an) * 0.072); }
    c.stroke();
    c.fillStyle = '#1f4f9e'; c.beginPath(); c.arc(0, 0, 0.022, 0, TAU); c.fill();
    c.restore();
    var hc = pt(hp[0], hp[1], hp[2]), hs = pxm(hc);
    hitC('faucet', 0, 65, hc[0], hc[1], Math.max(46, 0.17 * hs));
    hitC('faucet', 0, 64, (b[0] + s1[0]) / 2, b[1], Math.max(36, 0.12 * hs));
    hitC('faucet', 0, 63, (a[0] + b[0]) / 2, (a[1] + hc[1]) / 2, Math.max(30, 0.1 * hs));
    if ((G.phase === 'idle' || G.phase === 'fill') && hintIs('faucet', t)) sparkle(c, hc[0] + 0.06 * hs, hc[1] - 0.07 * hs, 24, hintA(t));
    /* 水の流れ */
    if (G.flow > 0.02) drawStream(c, [sp[0], sp[1] - 0.01, fz], faucetLanding(G), G.flow, t, 0.026);
  };
  function faucetLanding(G) {
    var ph = G.phase, y;
    if (ph === 'idle' || ph === 'fill' || ph === 'freeze' || ph === 'frozen') y = G.P >= 0.25 ? G.iceTop : Math.max(BOT, G.level);
    else if (G.blockShown()) y = G.iceTop; else y = BOT;
    return [0.5, y, FC.z + 0.02];
  }
  P.faucetLanding = faucetLanding;
  function drawStream(c, A, Bp, k, t, w0) {
    var n = 10, pts = [], i;
    for (i = 0; i <= n; i++) {
      var u = i / n;
      var x = U.lerp(A[0], Bp[0], Math.sqrt(u)), y = A[1] + (Bp[1] - A[1]) * u * u, z = U.lerp(A[2], Bp[2], u);
      var p = cam.p(x, y, z, [0, 0, 0]); pts.push(p);
    }
    var w = w0 * pxm(pts[0]) * (0.5 + 0.5 * k);
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = 'rgba(185,222,245,0.55)'; c.lineWidth = Math.max(2, w);
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (i = 1; i <= n; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = Math.max(1, w * 0.3);
    c.setLineDash([6, 9]); c.lineDashOffset = -t * 140;
    c.beginPath(); c.moveTo(pts[0][0] - w * 0.2, pts[0][1]); for (i = 1; i <= n; i++) c.lineTo(pts[i][0] - w * 0.2, pts[i][1]); c.stroke();
    c.setLineDash([]);
    /* 落ちた所のしぶき */
    var e = pts[n], sw = w * 2.2;
    c.strokeStyle = 'rgba(230,245,255,0.5)'; c.lineWidth = 1.3;
    for (i = 0; i < 2; i++) { var u2 = (t * 2.2 + i * 0.5) % 1; c.globalAlpha = 1 - u2; c.beginPath(); c.ellipse(e[0], e[1], sw * (0.6 + u2 * 1.6), sw * (0.25 + u2 * 0.6), 0, 0, TAU); c.stroke(); }
    c.restore();
  }
  P.drawStream = drawStream;

  /* ---------- 排水コック（型の前の面）と、出てくる水 ---------- */
  var cockAng = 0;
  P.drawDrain = function (c, G, t, dt) {
    var L0 = G.liftY, D = Wd.drain, y = D[1] + L0;
    if (L0 > 2.4) return;
    cockAng = U.approach(cockAng, G.drainFlow > 0.05 ? 1 : 0, 10, dt || 0.016);
    var p0 = pt(D[0], y, D[2]), s = pxm(p0), p1 = pt(D[0], y - 0.012, D[2] - 0.07);
    c.save();
    c.fillStyle = '#5a6670'; c.beginPath(); c.ellipse(p0[0], p0[1], 0.04 * s, 0.035 * s, 0, 0, TAU); c.fill();
    c.strokeStyle = '#aeb9c2'; c.lineWidth = 0.032 * s; c.lineCap = 'round';
    c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
    c.strokeStyle = 'rgba(240,245,250,0.7)'; c.lineWidth = 0.008 * s;
    c.beginPath(); c.moveTo(p0[0], p0[1] - 0.008 * s); c.lineTo(p1[0], p1[1] - 0.008 * s); c.stroke();
    c.fillStyle = '#3c464f'; c.beginPath(); c.ellipse(p1[0], p1[1] + 0.004 * s, 0.017 * s, 0.012 * s, 0, 0, TAU); c.fill();
    /* 赤いT字のハンドル（回すと横向きに） */
    var hc = pt(D[0], y + 0.045, D[2] - 0.035), hl = 0.065 * s;
    var ca = Math.cos(cockAng * Math.PI / 2);
    c.strokeStyle = '#7b8791'; c.lineWidth = 0.012 * s;
    c.beginPath(); c.moveTo(p0[0], p0[1] - 0.01 * s); c.lineTo(hc[0], hc[1]); c.stroke();
    c.strokeStyle = '#d63b32'; c.lineWidth = 0.022 * s;
    c.beginPath(); c.moveTo(hc[0] - hl * ca, hc[1] - hl * 0.35 * (1 - ca)); c.lineTo(hc[0] + hl * ca, hc[1] + hl * 0.35 * (1 - ca)); c.stroke();
    c.restore();
    hitC('drain', 0, 70, (p0[0] + hc[0]) / 2, (p0[1] + hc[1]) / 2, Math.max(34, 0.13 * s));
    if ((G.phase === 'idle' || G.phase === 'freeze') && hintIs('drain', t)) sparkle(c, hc[0], hc[1] - 6, 20, hintA(t) * 0.8);
    var water = G.level > BOT + 0.002 && (G.phase === 'idle' || G.phase === 'fill' || G.phase === 'freeze' && (G.P < 0.25 || G.hollowP > 0 && G.drainMin > 0));
    if (G.drainFlow > 0.04 && (water || G.hollowT < 0.6 && G.hollowP > 0)) {
      drawStream(c, [D[0], y - 0.015, D[2] - 0.075], [D[0] - 0.02, 0.0, D[2] - 0.34], G.drainFlow, t, 0.02);
    }
  };

  /* ---------- あふれた水：ふちから前と左の面をつたって落ちる ---------- */
  P.drawSpill = function (c, G, t) {
    var k = U.sat(G.spillT || 0);
    if (k <= 0.01 || G.liftY > 0.05) return;
    var a = [0, 0, 0], b = [0, 0, 0], i;
    c.save(); c.lineCap = 'round';
    for (i = 0; i < 16; i++) {
      var u = (i + 0.5) / 16, onFront = i < 11;
      var x = onFront ? SH.x0 + (SH.x1 - SH.x0) * (u * 16 / 11) : SH.x0 - 0.004;
      var z = onFront ? SH.z0 - 0.004 : SH.z0 + (SH.z1 - SH.z0) * ((i - 11 + 0.5) / 5);
      var wob = Math.sin(t * 7 + i * 2.3) * 0.006;
      cam.p(x + wob, RIM, z, a); cam.p(x - wob, 0.01, z - (onFront ? 0.03 : 0), b);
      var w = (0.018 + 0.012 * Math.sin(i * 3.1)) * pxm(a) * k;
      c.strokeStyle = U.rgba(190, 225, 245, 0.35 * k); c.lineWidth = Math.max(1.5, w);
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
      c.strokeStyle = U.rgba(255, 255, 255, 0.55 * k); c.lineWidth = Math.max(0.8, w * 0.25);
      c.setLineDash([5, 11]); c.lineDashOffset = -t * 160 - i * 7;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
      c.setLineDash([]);
    }
    /* ふちを越える水の帯 */
    c.strokeStyle = U.rgba(225, 242, 252, 0.5 * k); c.lineWidth = 3;
    V.path(c, [[SH.x0 - 0.005, RIM + 0.004, SH.z1], [SH.x0 - 0.005, RIM + 0.004, SH.z0 - 0.005], [SH.x1, RIM + 0.004, SH.z0 - 0.005]], false); c.stroke();
    c.restore();
  };

  /* ---------- 色水のびんと台車 ---------- */
  var tilt = [0, 0, 0], tiltT = [0, 0, 0];
  function bottlePos(k) { var cp = L.cart; return [cp[0] + (k - 1) * 0.165, 0.45, cp[2]]; }
  P.bottleMouth = function (k) {
    var b = bottlePos(k), a = Math.max(tilt[k], 0.7);
    return [b[0] - Math.sin(a) * 0.22, b[1] + Math.cos(a) * 0.22, b[2]];
  };
  P.drawCart = function (c, G, t, dt) {
    var cp = L.cart, cx = cp[0], cz = cp[2], hx = 0.29, hz = 0.2, ty = 0.43, i;
    dt = dt || 0.016;
    /* 影 */
    V.path(c, [[cx - hx - 0.05, 0, cz - hz - 0.05], [cx + hx + 0.05, 0, cz - hz - 0.05], [cx + hx + 0.05, 0, cz + hz + 0.08], [cx - hx - 0.05, 0, cz + hz + 0.08]]);
    c.fillStyle = 'rgba(15,22,30,0.28)'; c.fill();
    /* 脚と車輪 */
    c.strokeStyle = '#6b7783'; c.lineWidth = 2.5;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
      var a = pt(cx + s[0] * (hx - 0.03), 0.05, cz + s[1] * (hz - 0.03)), b = pt(cx + s[0] * (hx - 0.03), ty, cz + s[1] * (hz - 0.03));
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
      c.fillStyle = '#2f363d'; c.beginPath(); c.arc(a[0], a[1] + 2, Math.max(3, 0.035 * pxm(a)), 0, TAU); c.fill();
    });
    /* 下の棚 */
    V.path(c, [[cx - hx, 0.13, cz - hz], [cx + hx, 0.13, cz - hz], [cx + hx, 0.13, cz + hz], [cx - hx, 0.13, cz + hz]]);
    c.fillStyle = '#7d8995'; c.fill();
    /* 天板 */
    V.path(c, [[cx - hx, ty, cz - hz], [cx + hx, ty, cz - hz], [cx + hx, ty + 0.035, cz - hz], [cx - hx, ty + 0.035, cz - hz]]);
    c.fillStyle = '#6f7b86'; c.fill();
    V.path(c, [[cx - hx, ty, cz - hz], [cx - hx, ty, cz + hz], [cx - hx, ty + 0.035, cz + hz], [cx - hx, ty + 0.035, cz - hz]]);
    c.fillStyle = '#5e6a75'; c.fill();
    V.path(c, [[cx - hx, ty + 0.035, cz - hz], [cx + hx, ty + 0.035, cz - hz], [cx + hx, ty + 0.035, cz + hz], [cx - hx, ty + 0.035, cz + hz]]);
    var t0 = pt(cx, ty, cz + hz), t1 = pt(cx, ty, cz - hz);
    var gr = c.createLinearGradient(0, t0[1], 0, t1[1]);
    gr.addColorStop(0, '#c6d0d8'); gr.addColorStop(1, '#a4b0ba');
    c.fillStyle = gr; c.fill();
    c.save(); c.clip(); c.globalAlpha = 0.25; c.fillStyle = S.pattern(c, 'brush'); c.fillRect(0, 0, V.W, V.H); c.restore();
    /* びん */
    for (i = 0; i < 3; i++) {
      tiltT[i] = Math.max(0, tiltT[i] - dt);
      var held = false;
      for (var id in G.holds) { var h = G.holds[id].h; if (h.k === 'bottle' && h.i === i) held = true; }
      tilt[i] = U.approach(tilt[i], held || tiltT[i] > 0 ? 1.05 : 0, 12, dt);
      var bp = bottlePos(i), b0 = pt(bp[0], bp[1] + 0.035, bp[2]), s = pxm(b0);
      drawBottle(c, b0[0], b0[1], s, tilt[i], G.DYES[i]);
      var mid = pt(bp[0], bp[1] + 0.15, bp[2]);
      hitC('bottle', i, 80, mid[0], mid[1], Math.max(30, 0.12 * s));
      if ((G.phase === 'idle' || G.phase === 'freeze') && hintIs('bottle', t) && i === Math.floor(t / 2.4) % 3) sparkle(c, mid[0] + 0.04 * s, mid[1] - 0.08 * s, 20, hintA(t));
    }
  };
  function drawBottle(c, x, y, s, a, col) {
    c.save(); c.translate(x, y); c.scale(s, s); c.rotate(-a);
    var css = U.css(col);
    /* 中の色水 */
    c.fillStyle = css;
    c.beginPath(); rr(c, -0.04, -0.13 + Math.min(0.05, a * 0.05), 0.08, 0.125 - Math.min(0.05, a * 0.05), 0.02); c.fill();
    /* ガラス */
    c.fillStyle = 'rgba(225,238,248,0.22)';
    c.beginPath();
    c.moveTo(-0.045, -0.01); c.lineTo(-0.045, -0.15); c.quadraticCurveTo(-0.045, -0.18, -0.018, -0.195); c.lineTo(-0.018, -0.235);
    c.lineTo(0.018, -0.235); c.lineTo(0.018, -0.195); c.quadraticCurveTo(0.045, -0.18, 0.045, -0.15); c.lineTo(0.045, -0.01);
    c.quadraticCurveTo(0.045, 0, 0.035, 0); c.lineTo(-0.035, 0); c.quadraticCurveTo(-0.045, 0, -0.045, -0.01); c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(235,245,252,0.75)'; c.lineWidth = 0.005; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(-0.033, -0.15, 0.01, 0.12);
    /* ふた（同じ色） */
    c.fillStyle = U.css([col[0] * 0.75, col[1] * 0.75, col[2] * 0.75]);
    c.beginPath(); rr(c, -0.022, -0.26, 0.044, 0.03, 0.008); c.fill();
    c.restore();
  }

  /* ---------- おもちゃかご ---------- */
  P.homeOf = function (it) {
    var b = L.basket || [-1.45, 0, 0.2];
    if (it.kind === 'duck') return [b[0] - 0.07, 0.19, b[2] + 0.03];
    if (it.kind === 'flower') return [b[0] + 0.08, 0.13, b[2] + 0.06];
    return (L.ballHome || [-1.6, 0.36, 1.2]).slice();
  };
  function ring(cx, cy, cz, r, n) {
    var out = [];
    for (var i = 0; i < n; i++) { var a = i / n * TAU, p = cam.p(cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r, q); out.push([p[0], p[1], Math.sin(a)]); }
    return out;
  }
  P.drawBasket = function (c, G, t, part) {
    var b = L.basket, R = 0.22, H = 0.2, i;
    var rim = ring(b[0], H, b[2], R, 28), bot = ring(b[0], 0.02, b[2], R * 0.8, 28);
    if (part === 'back') {
      var sh = ring(b[0] + 0.05, 0.002, b[2] + 0.04, R * 1.15, 20);
      c.fillStyle = 'rgba(15,22,30,0.3)'; c.beginPath(); pathPts(c, sh); c.fill();
      var all = hull2(rim.concat(bot).map(function (p) { return [p[0], p[1]]; }));
      var top = pt(b[0], H, b[2]), btm = pt(b[0], 0, b[2]);
      var gr = c.createLinearGradient(0, top[1], 0, btm[1]);
      gr.addColorStop(0, '#c8955a'); gr.addColorStop(1, '#8a5b2e');
      c.fillStyle = gr; c.beginPath(); pathPts(c, all); c.fill();
      /* 編み目 */
      c.save(); c.beginPath(); pathPts(c, all); c.clip();
      c.strokeStyle = 'rgba(90,55,25,0.45)'; c.lineWidth = 1.2;
      for (i = 0; i < 28; i += 2) { c.beginPath(); c.moveTo(rim[i][0], rim[i][1]); c.lineTo(bot[i][0], bot[i][1]); c.stroke(); }
      c.strokeStyle = 'rgba(240,200,140,0.35)';
      for (var h = 0.05; h < H; h += 0.045) { var rg = ring(b[0], h, b[2], R * (0.8 + 0.2 * h / H), 28); c.beginPath(); pathPts(c, rg); c.stroke(); }
      c.restore();
      /* 中：奥の内がわの編み目と、底 */
      var tb = pt(b[0], H, b[2] + R), tf = pt(b[0], H, b[2] - R);
      var ig = c.createLinearGradient(0, tb[1], 0, tf[1]);
      ig.addColorStop(0, '#8d5f31'); ig.addColorStop(0.6, '#b07a42'); ig.addColorStop(1, '#c89356');
      c.fillStyle = ig; c.beginPath(); pathPts(c, rim); c.fill();
      c.save(); c.beginPath(); pathPts(c, rim); c.clip();
      var inb = ring(b[0], 0.03, b[2], R * 0.78, 28);
      c.fillStyle = 'rgba(120,78,38,0.55)'; c.beginPath(); pathPts(c, inb); c.fill();
      c.strokeStyle = 'rgba(95,60,28,0.35)'; c.lineWidth = 1;
      for (i = 0; i < 28; i += 2) { c.beginPath(); c.moveTo(rim[i][0], rim[i][1]); c.lineTo(inb[i][0], inb[i][1]); c.stroke(); }
      c.restore();
      var bc = pt(b[0], H, b[2]);
      hitC('basketArea', 0, 1, bc[0], bc[1], 0.4 * pxm(bc));
    } else {
      /* 手前のふち */
      c.strokeStyle = '#d9a86a'; c.lineWidth = Math.max(3, 0.03 * pxm(rim[7])); c.lineCap = 'round';
      c.beginPath();
      var started = false;
      for (i = 0; i <= 28; i++) { var p = rim[i % 28]; if (p[2] < 0.05) { if (!started) { c.moveTo(p[0], p[1]); started = true; } else c.lineTo(p[0], p[1]); } else started = false; }
      c.stroke();
      c.strokeStyle = 'rgba(255,230,180,0.5)'; c.lineWidth = 1; c.stroke();
    }
  };

  /* ---------- おもちゃ（かご・型・氷・とんでいる） ---------- */
  P.drawItems = function (c, G, t, layer) {
    var its = G.items, i, slide = G.phase === 'away' ? awayOff(G) : 0;
    for (i = 0; i < its.length; i++) {
      var it = its[i], st = it.st;
      var inMold = st === 'water' || st === 'ice' || st === 'top';
      var L2;
      if (it.kind === 'ball') L2 = st === 'basket' ? 'home' : 'free';
      else if (st === 'basket') L2 = 'home';
      else if (st === 'fly') L2 = 'free';
      else if (G.blockShown() || G.phase === 'away' && inMold) L2 = 'block';
      else L2 = 'mold';
      if (L2 !== layer) continue;
      var x = it.x + (L2 === 'block' ? slide : 0), y = it.y, z = it.z;
      var p = cam.p(x, y, z, [0, 0, 0]), s = pxm(p);
      if (p[1] > V.H + 300 || p[1] < -300) continue;
      var dir = (i % 2 ? -1 : 1), a = 1;
      if (L2 === 'block' && G.phase === 'away') a = 1 - U.sstep(0.5, 1, G.away);
      if (it.kind === 'duck') {
        var under = st === 'ice' && L2 === 'mold';
        if (st === 'ice' && L2 === 'block') {
          /* 氷から上半分が出ている */
          c.save(); c.beginPath(); c.rect(p[0] - s * 0.2, p[1] - s * 0.4, s * 0.4, s * 0.4 + s * 0.005); c.clip();
          drawDuck(c, p[0], p[1] + s * 0.03, s, dir, a, it.wob, false); c.restore();
          c.save(); c.beginPath(); c.rect(p[0] - s * 0.2, p[1] + s * 0.005, s * 0.4, s * 0.2); c.clip();
          drawDuck(c, p[0], p[1] + s * 0.03, s, dir, a * 0.45, it.wob, true); c.restore();
        } else drawDuck(c, p[0], p[1] + (st === 'water' ? s * 0.02 : 0), s, dir, a * (under ? 0.75 : 1), it.wob, under);
        if (st === 'water' && L2 === 'mold' && G.level > BOT + 0.03) {
          c.strokeStyle = 'rgba(220,238,250,0.35)'; c.lineWidth = 1.2;
          c.beginPath(); c.ellipse(p[0], p[1] + s * 0.02, s * 0.11, s * 0.03, 0, 0, TAU); c.stroke();
        }
        hitC('item', i, 75, p[0], p[1] - s * 0.05, Math.max(30, 0.14 * s));
      } else if (it.kind === 'flower') {
        var deep = (L2 === 'mold' && st !== 'top') || (L2 === 'block' && st === 'ice');
        var fa = deep ? (L2 === 'block' ? 0.72 : st === 'ice' ? 0.45 : 0.6) : 1;
        var sway = L2 === 'home' ? Math.sin(t * 1.3) * 0.05 : st === 'water' ? Math.sin(t * 0.8 + it.bob) * 0.12 : it.hop ? it.spin * 0.3 : 0;
        drawFlower(c, p[0], p[1] + s * 0.08, s, a * fa, deep, sway);
        hitC('item', i, 75, p[0], p[1] - s * 0.05, Math.max(30, 0.14 * s));
      } else {
        var r = 0.4 * s, spin = it.spin * 0.5;
        if (L2 === 'home' || st === 'fly') {
          c.fillStyle = 'rgba(15,22,30,0.25)';
          var fp = pt(x + 0.05, 0.002, z + 0.04);
          c.beginPath(); c.ellipse(fp[0], fp[1], r * 0.9, r * 0.3, 0, 0, TAU); c.fill();
        }
        drawBall(c, p[0], p[1], r, spin, a);
        hitC('item', i, 75, p[0], p[1], Math.max(40, r));
      }
      if (L2 === 'home') hitC('toy', i, 78, p[0], p[1] - s * 0.06, Math.max(36, (it.kind === 'ball' ? 0.42 : 0.15) * s));
      if (L2 === 'home' && G.phase === 'idle' && hintIs('toy', t) && i === Math.floor(t / 2.4) % 3) sparkle(c, p[0] + 0.06 * s, p[1] - 0.15 * s, 20, hintA(t));
    }
  };
  function awayOff(G) { return U.easeInOut(G.away) * 3.4; }
  P.awayOff = awayOff;

  /* ---------- クレーンのボタン（天井からさがる） ---------- */
  var swing = 0, swingV = 0, pressT = 0;
  P.drawPendant = function (c, G, t, dt) {
    dt = dt || 0.016;
    swingV += (-swing * 6 - swingV * 1.2) * dt; swing += swingV * dt;
    pressT = Math.max(0, pressT - dt);
    var pd = L.pend, top = pt(pd[0], 4.8, pd[2]), p = pt(pd[0] + Math.sin(swing) * 0.08, pd[1], pd[2]), s = pxm(p);
    c.strokeStyle = '#2f363d'; c.lineWidth = Math.max(1.5, 0.012 * s);
    c.beginPath(); c.moveTo(top[0], top[1]); c.lineTo(p[0], p[1] - 0.13 * s); c.stroke();
    c.save(); c.translate(p[0], p[1]); c.rotate(swing * 0.6); c.scale(s, s);
    c.fillStyle = 'rgba(15,22,30,0.25)'; c.beginPath(); rr(c, -0.07, -0.12, 0.155, 0.255, 0.03); c.fill();
    var gr = c.createLinearGradient(-0.08, 0, 0.08, 0);
    gr.addColorStop(0, '#d29a1a'); gr.addColorStop(0.4, '#f6cd4a'); gr.addColorStop(1, '#c58c12');
    c.fillStyle = gr; c.beginPath(); rr(c, -0.075, -0.13, 0.15, 0.25, 0.03); c.fill();
    c.fillStyle = '#39424b'; c.beginPath(); rr(c, -0.058, -0.1, 0.116, 0.19, 0.02); c.fill();
    /* 大きな緑のボタン（上向きの矢じるし） */
    var pr = pressT > 0 ? 0.006 : 0;
    var bg = c.createRadialGradient(-0.015, -0.02 + pr, 0.005, 0, pr, 0.05);
    bg.addColorStop(0, '#9ff0a4'); bg.addColorStop(0.55, '#3fbf55'); bg.addColorStop(1, '#22853a');
    c.fillStyle = '#1d2329'; c.beginPath(); c.arc(0, 0.006, 0.05, 0, TAU); c.fill();
    c.fillStyle = bg; c.beginPath(); c.arc(0, pr, 0.045, 0, TAU); c.fill();
    var up = G.phase === 'after' ? -1 : 1;  /* できたあとは「つぎへ」の右向き */
    c.fillStyle = 'rgba(255,255,255,0.92)'; c.beginPath();
    if (up > 0) { c.moveTo(0, -0.03 + pr); c.lineTo(0.024, -0.002 + pr); c.lineTo(0.009, -0.002 + pr); c.lineTo(0.009, 0.025 + pr); c.lineTo(-0.009, 0.025 + pr); c.lineTo(-0.009, -0.002 + pr); c.lineTo(-0.024, -0.002 + pr); }
    else { c.moveTo(0.03, pr); c.lineTo(0.002, -0.024 + pr); c.lineTo(0.002, -0.009 + pr); c.lineTo(-0.025, -0.009 + pr); c.lineTo(-0.025, 0.009 + pr); c.lineTo(0.002, 0.009 + pr); c.lineTo(0.002, 0.024 + pr); }
    c.closePath(); c.fill();
    c.restore();
    hitC('button', 0, 90, p[0], p[1], Math.max(46, 0.2 * s));
    /* 押しどき：やさしく光る */
    var ph = G.phase, want = ph === 'after' && G.pt > 3 || ph === 'frozen';
    if (want) {
      var k = 0.5 + 0.5 * Math.sin(t * 3.4);
      glow(c, p[0], p[1], 0.16 * s, 0.55 * k, 'rgba(160,255,170,0.6)');
    }
  };
  P.pokePendant = function () { swingV += 1.6; pressT = 0.18; };

  /* ---------- 床：水たまり・凍った水たまり・雪 ---------- */
  function pudGeo(which, area) {
    if (which === 'main') return { cx: 0.02, cz: 0.05, R: Math.min(2.1, 0.78 + Math.sqrt(area / Math.PI)), seed: 3 };
    return { cx: Wd.drain[0] - 0.02, cz: -0.82, R: Math.min(1.35, Math.sqrt(area / Math.PI) * 1.15 + 0.05), seed: 11 };
  }
  P.pudGeo = pudGeo;
  var rinkCracks = { main: [], front: [] };
  function pudPath(c, sh, t) {
    var n = 44;
    for (var i = 0; i < n; i++) {
      var a = i / n * TAU, ca = Math.cos(a), sa = Math.sin(a);
      var r = sh.R * (1 + 0.14 * nz(ca * 1.4 + sh.seed, sa * 1.4) + 0.05 * nz(ca * 3 + sh.seed * 2, sa * 3 + t * 0.03));
      cam.p(sh.cx + ca * r, 0.003, sh.cz + sa * r * 0.82, q);
      if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]);
    }
    c.closePath();
  }
  P.drawFloor = function (c, G, t) {
    var anyP = G.pud.main.area > 0.01 || G.pud.front.area > 0.01;
    var baseH = boxHull(BASE.x0, 0, BASE.z0, BASE.x1, BASE.y1, BASE.z1, 0);
    if (anyP) {
      ['main', 'front'].forEach(function (w) {
        var pd = G.pud[w];
        if (pd.area <= 0.01) return;
        var sh = pudGeo(w, pd.area), f = pd.frozen;
        c.save();
        c.beginPath(); c.rect(-10, -10, V.W + 20, V.H + 20); pathPts(c, baseH); c.clip('evenodd');
        c.beginPath(); pudPath(c, sh, t);
        var far = pt(sh.cx, 0, sh.cz + sh.R), near = pt(sh.cx, 0, sh.cz - sh.R);
        var gr = c.createLinearGradient(0, far[1], 0, near[1]);
        var wa = Math.min(1, pd.area / 0.5);
        /* ぬれたさかい目の外がわ（少し暗いしみ） */
        c.strokeStyle = U.rgba(40, 58, 72, (0.22 - 0.12 * f) * wa); c.lineWidth = 7; c.stroke();
        gr.addColorStop(0, U.css(U.mix3([0.6, 0.76, 0.9], [0.88, 0.94, 0.98], f), (0.6 + 0.2 * f) * wa));
        gr.addColorStop(0.55, U.css(U.mix3([0.33, 0.5, 0.66], [0.8, 0.89, 0.95], f), (0.55 + 0.2 * f) * wa));
        gr.addColorStop(1, U.css(U.mix3([0.18, 0.3, 0.42], [0.74, 0.85, 0.92], f), (0.52 + 0.22 * f) * wa));
        c.fillStyle = gr; c.fill();
        c.save(); c.clip();
        if (f > 0.05) { c.globalAlpha = f * 0.6; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H); }
        /* 光の映りこみ（右上の窓） */
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1;
        var gl = pt(sh.cx + sh.R * 0.35, 0, sh.cz + sh.R * 0.3);
        var rg = c.createRadialGradient(gl[0], gl[1], 0, gl[0], gl[1], 140);
        rg.addColorStop(0, U.rgba(255, 250, 235, (0.16 + 0.18 * f) * G.sun * wa)); rg.addColorStop(1, 'rgba(255,250,235,0)');
        c.fillStyle = rg; c.fillRect(gl[0] - 140, gl[1] - 140, 280, 280);
        /* さざ波（ゆっくり動く明るいすじ） */
        if (f < 0.5) {
          c.strokeStyle = U.rgba(220, 238, 250, 0.3 * (1 - f * 2) * wa); c.lineWidth = 1.5;
          for (var k = 0; k < 3; k++) {
            var u = (t * 0.25 + k / 3) % 1, rr2 = sh.R * (0.3 + 0.7 * u);
            c.globalAlpha = 1 - u; c.beginPath();
            for (var j = 0; j <= 24; j++) { var a2 = j / 24 * TAU; cam.p(sh.cx + Math.cos(a2) * rr2, 0.003, sh.cz + Math.sin(a2) * rr2 * 0.82, q); if (j) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }
            c.stroke();
          }
          c.globalAlpha = 1;
        }
        c.restore();
        /* ふち（ぬれたさかい目） */
        c.globalCompositeOperation = 'source-over';
        c.strokeStyle = U.rgba(225, 240, 250, (0.5 + 0.3 * f) * wa); c.lineWidth = 1.6;
        c.beginPath(); pudPath(c, sh, t); c.stroke();
        /* 割ったひび */
        var cr = rinkCracks[w];
        if (cr.length && f > 0.02) {
          c.strokeStyle = U.rgba(255, 255, 255, 0.75 * Math.min(1, f * 2)); c.lineWidth = 1.2;
          c.beginPath();
          for (var ci = 0; ci < cr.length; ci++) { var L3 = cr[ci]; for (var cj = 0; cj < L3.length; cj++) { cam.p(L3[cj][0], 0.004, L3[cj][1], q); if (cj) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); } }
          c.stroke();
        }
        if (f > 0.9 && pd.area > 0.8) {
          /* スケートリンク：つるっと光るすじ */
          var sx = pt(sh.cx - sh.R * 0.4, 0, sh.cz - sh.R * 0.2), sx2 = pt(sh.cx + sh.R * 0.2, 0, sh.cz + sh.R * 0.25);
          c.globalCompositeOperation = 'lighter';
          c.strokeStyle = U.rgba(255, 255, 255, 0.25 + 0.15 * Math.sin(t * 2)); c.lineWidth = 3;
          c.beginPath(); c.moveTo(sx[0], sx[1]); c.quadraticCurveTo((sx[0] + sx2[0]) / 2, sx[1] - 20, sx2[0], sx2[1]); c.stroke();
        }
        c.restore();
      });
    }
    /* 雪のうっすら積もった床 */
    if (G.snowFloor > 0.01) {
      c.save();
      V.path(c, [[-5.6, 0, -1.25], [Wd.XR, 0, -1.25], [Wd.XR, 0, Wd.ZW], [-5.6, 0, Wd.ZW]]);
      c.clip();
      c.globalAlpha = G.snowFloor * 0.55; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H);
      c.globalAlpha = G.snowFloor * 0.16; c.fillStyle = '#f2f7fb'; c.fillRect(0, 0, V.W, V.H);
      c.restore();
    }
    /* 底板の上：からっぽの霜・水浸しのぬれ */
    var m = G.mode, lifted = G.liftY > 0.05 && (G.phase === 'lift' || G.phase === 'after' || G.phase === 'away');
    if (lifted && (m === 'empty' || m === 'dump' || m === 'slush')) {
      var fade = G.phase === 'away' ? 1 - G.away : 1;
      c.save();
      V.path(c, [[B.x0, BASE.y1 + 0.001, B.z0], [B.x1, BASE.y1 + 0.001, B.z0], [B.x1, BASE.y1 + 0.001, B.z1], [B.x0, BASE.y1 + 0.001, B.z1]]);
      if (m === 'empty') {
        c.fillStyle = U.rgba(235, 244, 250, 0.35 * fade); c.fill();
        c.clip(); c.globalAlpha = 0.85 * fade; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H);
      } else {
        c.fillStyle = U.rgba(60, 90, 115, 0.35 * fade); c.fill();
      }
      c.restore();
    }
  };

  /* ---------- シャーベット ---------- */
  P.drawSlush = function (c, G, t) {
    if (!G.slush.length) return;
    var sl = G.slush.slice().sort(function (a, b) { return b.z - a.z; });
    var off = G.phase === 'away' ? awayOff(G) : 0, fade = G.phase === 'away' ? 1 - U.sstep(0.5, 1, G.away) : 1;
    for (var i = 0; i < sl.length; i++) {
      var s = sl[i], p = pt(s.x + off, BASE.y1, s.z), k = pxm(p), r = s.r * k, h = s.r * s.h * k * 0.9;
      c.save(); c.globalAlpha = fade;
      c.beginPath(); c.ellipse(p[0], p[1], r, r * 0.42, 0, 0, Math.PI); c.ellipse(p[0], p[1], r, h, 0, Math.PI, TAU); c.closePath();
      var gr = c.createRadialGradient(p[0] - r * 0.3, p[1] - h * 0.6, r * 0.05, p[0], p[1] - h * 0.3, r * 1.1);
      var col = s.col ? U.mix3([0.93, 0.96, 0.99], s.col, 0.35 + 0.4 * s.cc) : [0.93, 0.96, 0.99];
      gr.addColorStop(0, U.css(U.mix3(col, [1, 1, 1], 0.5))); gr.addColorStop(0.6, U.css(col)); gr.addColorStop(1, U.css(U.mix3(col, [0.45, 0.58, 0.68], 0.5)));
      c.fillStyle = gr; c.fill();
      c.clip(); c.globalAlpha = 0.5 * fade; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(p[0] - r, p[1] - h - 2, r * 2, h + r);
      c.restore();
      var si = G.slush.indexOf(s);
      hitC('slush', si, 55, p[0], p[1] - h * 0.4, Math.max(30, r * 1.1));
    }
  };

  /* ---------- つぶ（しぶき・霜のかけら・雪・モップ・色のしずく） ---------- */
  var drops = [], chunks = [], snow = [], mops = [], smokes = [];
  function splash(x, y, z, n, sp, up, col) {
    for (var i = 0; i < n; i++) {
      var a = rnd() * TAU, v = sp * (0.4 + rnd() * 0.8);
      drops.push({ x: x, y: y, z: z, vx: Math.cos(a) * v, vy: up * (0.5 + rnd() * 0.8), vz: Math.sin(a) * v, t: 0, col: col });
    }
    if (drops.length > 220) drops.splice(0, drops.length - 220);
  }
  P.update = function (dt, G) {
    var i, ev;
    for (i = 0; i < G.ev.length; i++) {
      ev = G.ev[i];
      switch (ev.type) {
        case 'splash': splash(ev.x || 0, Math.max(BOT, G.level) + 0.02, ev.z || 0, ev.big ? 40 : 14, ev.big ? 1.1 : 0.5, ev.big ? 2.4 : 1.3); break;
        case 'dropIn': splash(ev.x, G.level + 0.01, ev.z, 6, 0.25, 0.8, G.DYES[ev.k]); break;
        case 'gush': {
          for (var k = 0; k < (ev.big ? 70 : 40); k++) {
            var e = rnd(), x, z, nx = 0, nz2 = 0;
            if (e < 0.5) { x = SH.x0 + rnd() * (SH.x1 - SH.x0); z = SH.z0; nz2 = -1; } else if (e < 0.75) { x = SH.x0; z = SH.z0 + rnd() * (SH.z1 - SH.z0); nx = -1; } else { x = SH.x0 + rnd() * (SH.x1 - SH.x0); z = SH.z1; nz2 = 1; }
            var v = 0.8 + rnd() * 1.4;
            drops.push({ x: x, y: 0.08 + rnd() * 0.2, z: z, vx: nx * v + (rnd() - 0.5) * 0.4, vy: 0.4 + rnd() * 1.2, vz: nz2 * v + (rnd() - 0.5) * 0.4, t: 0 });
          }
          break;
        }
        case 'ripple': if (ev.w) ripples.push({ x: ev.w[0], z: ev.w[2], t: 0 }); if (ev.w && rnd() < 0.7) splash(ev.w[0], G.level + 0.01, ev.w[2], 5, 0.3, 0.9); break;
        case 'stir': if (ev.w) { for (var s2 = 0; s2 < 8; s2++) flecks.push({ x: ev.w[0] + (rnd() - 0.5) * 0.15, z: ev.w[2] + (rnd() - 0.5) * 0.1, t: 0, r: 0.008 + rnd() * 0.012 }); } break;
        case 'knock': {
          var CL = S.cooler, zc = Wd.ZW - CL.zoff, w = cam.onPlaneZ(ev.x, ev.y, zc);
          var cx = w ? U.clamp(w[0], CL.x0 + 0.1, CL.x1 - 0.1) : (CL.x0 + CL.x1) / 2;
          for (var n = 0; n < (ev.n || 4) + 2; n++) {
            chunks.push({ x: cx + (rnd() - 0.5) * 0.5, y: CL.y0 - 0.03 - rnd() * 0.05, z: zc - 0.06, vx: (rnd() - 0.5) * 0.6, vy: rnd() * 0.4, vz: -0.2 - rnd() * 0.5, t: 0, s: 0.03 + rnd() * 0.05, rot: rnd() * 6, vr: (rnd() - 0.5) * 9, rest: false });
          }
          if (chunks.length > 80) chunks.splice(0, chunks.length - 80);
          break;
        }
        case 'stall': smokes.push({ t: 0 }); break;
        case 'mop': if (ev.w) mops.push({ x: ev.w[0], z: ev.w[2], t: 0, which: ev.which }); else { var w2 = cam.onPlaneY(ev.x, ev.y, 0); if (w2) mops.push({ x: w2[0], z: w2[2], t: 0 }); } break;
        case 'crackRink': {
          var w3 = ev.w || cam.onPlaneY(ev.x, ev.y, 0);
          if (w3) {
            var which = ev.w && G.pud.front.area > 0.01 && Math.abs(w3[2] + 0.82) < 0.8 && w3[2] < -0.5 ? 'front' : 'main';
            for (var b2 = 0; b2 < 5; b2++) {
              var line = [[w3[0], w3[2]]], a2 = rnd() * TAU, px2 = w3[0], pz2 = w3[2];
              for (var st = 0; st < 5; st++) { a2 += (rnd() - 0.5) * 0.9; px2 += Math.cos(a2) * 0.09; pz2 += Math.sin(a2) * 0.07; line.push([px2, pz2]); }
              rinkCracks[which].push(line);
            }
            if (rinkCracks[which].length > 40) rinkCracks[which].splice(0, 5);
            splash(w3[0], 0.01, w3[2], 8, 0.5, 1.2, [0.9, 0.96, 1]);
          }
          break;
        }
        case 'scoop': if (ev.s) splash(ev.s.x, BASE.y1 + 0.05, ev.s.z, 12, 0.6, 1.4, [0.92, 0.96, 1]); break;
        case 'shatter': shards = null; break;
        case 'reveal': stars = { t: 0, n: ev.grade || 2, mode: ev.mode }; break;
        case 'lower': stars = null; rinkCracksFade(G); break;
        case 'button': P.pokePendant(); break;
        case 'buttonNo': P.pokePendant(); break;
      }
    }
    /* 水たまりが消えたら、ひびも消す */
    ['main', 'front'].forEach(function (w) { if (G.pud[w].frozen < 0.05) rinkCracks[w].length = 0; });
    for (i = drops.length - 1; i >= 0; i--) {
      var d = drops[i]; d.t += dt;
      d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < 0 || d.t > 2.5) drops.splice(i, 1);
    }
    for (i = chunks.length - 1; i >= 0; i--) {
      var ch = chunks[i]; ch.t += dt;
      if (!ch.rest) {
        ch.vy -= 9.8 * dt; ch.x += ch.vx * dt; ch.y += ch.vy * dt; ch.z += ch.vz * dt; ch.rot += ch.vr * dt;
        if (ch.y < ch.s * 0.3) { ch.y = ch.s * 0.3; if (Math.abs(ch.vy) > 1.2) { ch.vy = -ch.vy * 0.25; ch.vx *= 0.5; ch.vz *= 0.5; } else { ch.rest = true; ch.t0 = ch.t; } }
      }
      if (ch.rest && ch.t - ch.t0 > 3.5) chunks.splice(i, 1);
    }
    for (i = mops.length - 1; i >= 0; i--) { mops[i].t += dt; if (mops[i].t > 0.9) mops.splice(i, 1); }
    for (i = smokes.length - 1; i >= 0; i--) { smokes[i].t += dt; if (smokes[i].t > 3) smokes.splice(i, 1); }
    for (i = ripples.length - 1; i >= 0; i--) { ripples[i].t += dt; if (ripples[i].t > 1.4) ripples.splice(i, 1); }
    for (i = flecks.length - 1; i >= 0; i--) { flecks[i].t += dt; if (flecks[i].t > 6 || G.phase !== 'freeze') flecks.splice(i, 1); }
    if (stars) stars.t += dt;
    /* 雪 */
    if (G.snowOn) {
      snowAcc += dt * 70;
      var CLs = S.cooler;
      while (snowAcc > 1) {
        snowAcc -= 1;
        if (rnd() < 0.45) snow.push({ x: CLs.x0 + 0.2 + rnd() * (CLs.x1 - CLs.x0 - 0.3), y: CLs.y0 + 0.2 + rnd() * 0.5, z: Wd.ZW - CLs.zoff - 0.1, vx: 0.4 + rnd() * 0.5, vy: -0.1 - rnd() * 0.2, vz: -0.9 - rnd() * 0.8, t: 0, ph: rnd() * 9, s: 0.008 + rnd() * 0.012 });
        else snow.push({ x: -2.4 + rnd() * 5, y: 2.6 + rnd() * 0.6, z: -0.8 + rnd() * 3.2, vx: 0.05, vy: -0.35 - rnd() * 0.3, vz: -0.05, t: 0, ph: rnd() * 9, s: 0.007 + rnd() * 0.012 });
      }
    }
    for (i = snow.length - 1; i >= 0; i--) {
      var f = snow[i]; f.t += dt;
      f.vx *= Math.exp(-0.8 * dt); f.vz *= Math.exp(-0.8 * dt); f.vy = U.approach(f.vy, -0.4, 0.8, dt);
      f.x += (f.vx + Math.sin(f.t * 2 + f.ph) * 0.12) * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      var gy = 0;
      if (Math.abs(f.x) < SH.x1 && Math.abs(f.z) < SH.z1) gy = G.liftY > 0.2 && G.blockShown() ? G.iceTop : G.liftY > 0.2 ? BASE.y1 : RIM - 0.07;
      if (f.y < gy || f.t > 9) snow.splice(i, 1);
    }
    if (snow.length > 260) snow.splice(0, snow.length - 260);
  };
  var snowAcc = 0, ripples = [], flecks = [], stars = null, shards = null;
  function rinkCracksFade() { }

  P.drawRipples = function (c, G, t) {
    if (G.phase !== 'idle' && G.phase !== 'fill' && G.phase !== 'freeze' && !(G.mode === 'tub' && G.tubWater)) return;
    var y = G.phase === 'after' ? G.iceTop - 0.02 : G.level;
    c.save();
    c.lineWidth = 1.4;
    for (var i = 0; i < ripples.length; i++) {
      var r = ripples[i], u = r.t / 1.4;
      for (var k = 0; k < 2; k++) {
        var uu = u - k * 0.18; if (uu <= 0) continue;
        var rad = 0.02 + uu * 0.22;
        c.strokeStyle = U.rgba(230, 242, 252, 0.5 * (1 - uu));
        c.beginPath();
        for (var j = 0; j <= 20; j++) { var a = j / 20 * TAU; cam.p(r.x + Math.cos(a) * rad, y, r.z + Math.sin(a) * rad, q); if (j) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }
        c.stroke();
      }
    }
    /* かきまぜて浮いた氷のかけら */
    c.fillStyle = 'rgba(240,248,255,0.8)';
    for (i = 0; i < flecks.length; i++) {
      var fl = flecks[i], fp = cam.p(fl.x + Math.sin(fl.t + i) * 0.01, y, fl.z, q), fs = fl.r * pxm(fp);
      c.globalAlpha = 1 - U.sstep(4, 6, fl.t);
      c.beginPath(); c.ellipse(fp[0], fp[1], fs, fs * 0.5, 0.3 * i, 0, TAU); c.fill();
    }
    c.restore();
  };

  P.drawParticles = function (c, G, t) {
    var i, p;
    /* 色水のしずく（とんでいる） */
    for (i = 0; i < G.drops.length; i++) {
      var d = G.drops[i], u = d.t / d.d;
      var x = U.lerp(d.fx, d.x, u), z = U.lerp(d.fz, d.z, u), y = U.lerp(d.fy, d.y, u) + Math.sin(u * Math.PI) * 0.18;
      p = cam.p(x, y, z, q); var s = Math.max(3, 0.022 * pxm(p));
      c.fillStyle = U.css(G.DYES[d.k]);
      c.beginPath(); c.ellipse(p[0], p[1], s * 0.8, s, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(p[0] - s * 0.3, p[1] - s * 0.35, s * 0.25, 0, TAU); c.fill();
    }
    /* しぶき */
    if (drops.length) {
      c.save(); c.lineCap = 'round'; c.lineWidth = 1.6;
      for (i = 0; i < drops.length; i++) {
        var dr = drops[i];
        var a = cam.p(dr.x, dr.y, dr.z, q), b = cam.p(dr.x - dr.vx * 0.025, dr.y - dr.vy * 0.025, dr.z - dr.vz * 0.025, q2);
        c.strokeStyle = dr.col ? U.css(dr.col, 0.85) : 'rgba(215,236,250,0.75)';
        c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
      }
      c.restore();
    }
    /* 霜のかけら */
    for (i = 0; i < chunks.length; i++) {
      var ch = chunks[i]; p = cam.p(ch.x, ch.y, ch.z, q);
      var cs = ch.s * pxm(p), fa = ch.rest ? 1 - U.sstep(2, 3.5, ch.t - ch.t0) : 1;
      c.save(); c.translate(p[0], p[1]); c.rotate(ch.rot); c.globalAlpha = fa;
      c.fillStyle = '#eef6fb';
      c.beginPath(); c.moveTo(-cs * 0.6, -cs * 0.3); c.lineTo(cs * 0.1, -cs * 0.55); c.lineTo(cs * 0.6, -cs * 0.1); c.lineTo(cs * 0.3, cs * 0.45); c.lineTo(-cs * 0.4, cs * 0.35); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(170,200,220,0.7)'; c.lineWidth = 0.8; c.stroke();
      c.restore();
      if (!ch.rest && (i % 3 === 0)) sparkle(c, p[0], p[1], cs * 1.4, 0.5);
    }
    /* 止まったときの、白いけむり（ふわっ） */
    for (i = 0; i < smokes.length; i++) {
      var sm = smokes[i], CL = S.cooler, zc = Wd.ZW - CL.zoff;
      for (var k = 0; k < 5; k++) {
        var cp = cam.p(CL.x0 + (CL.x1 - CL.x0) * (0.2 + k * 0.15), CL.y1 + 0.05 + sm.t * 0.15 * (1 + k * 0.2), zc - 0.1, q);
        var rr3 = (20 + sm.t * 30) * (0.8 + 0.3 * (k % 2));
        var ga = c.createRadialGradient(cp[0], cp[1], 0, cp[0], cp[1], rr3);
        ga.addColorStop(0, U.rgba(240, 246, 250, 0.4 * (1 - sm.t / 3))); ga.addColorStop(1, 'rgba(240,246,250,0)');
        c.fillStyle = ga; c.fillRect(cp[0] - rr3, cp[1] - rr3, rr3 * 2, rr3 * 2);
      }
    }
    /* モップ（T字のスクイージー）：さっと奥へ */
    for (i = 0; i < mops.length; i++) {
      var mp = mops[i], u2 = U.easeInOut(mp.t / 0.9);
      var mx = mp.x + (mp.x * 0.15) * u2, mz = mp.z + 0.45 * u2;
      var bl = 0.22, a1 = cam.p(mx - bl, 0.01, mz, [0, 0, 0]), a2 = cam.p(mx + bl, 0.01, mz, [0, 0, 0]), hnd = cam.p(mx - 0.1, 0.95, mz - 0.35, [0, 0, 0]), mc = cam.p(mx, 0.03, mz, [0, 0, 0]);
      var al = 1 - U.sstep(0.7, 0.9, mp.t);
      c.save(); c.globalAlpha = al; c.lineCap = 'round';
      c.strokeStyle = '#3f8fd8'; c.lineWidth = Math.max(2, 0.025 * pxm(mc));
      c.beginPath(); c.moveTo(mc[0], mc[1]); c.lineTo(hnd[0], hnd[1]); c.stroke();
      c.strokeStyle = '#2b2f35'; c.lineWidth = Math.max(4, 0.05 * pxm(mc));
      c.beginPath(); c.moveTo(a1[0], a1[1]); c.lineTo(a2[0], a2[1]); c.stroke();
      c.strokeStyle = 'rgba(210,235,250,0.6)'; c.lineWidth = 2;
      var b1 = cam.p(mx - bl, 0.004, mz + 0.05, [0, 0, 0]), b2 = cam.p(mx + bl, 0.004, mz + 0.05, [0, 0, 0]);
      c.beginPath(); c.moveTo(b1[0], b1[1]); c.lineTo(b2[0], b2[1]); c.stroke();
      c.restore();
    }
    /* 雪 */
    if (snow.length) {
      c.save(); c.fillStyle = 'rgba(250,253,255,0.9)';
      c.beginPath();
      for (i = 0; i < snow.length; i++) {
        var sf = snow[i]; p = cam.p(sf.x, sf.y, sf.z, q);
        var ss = Math.max(0.8, sf.s * pxm(p)) * Math.min(1, sf.t * 3);
        c.moveTo(p[0] + ss, p[1]); c.arc(p[0], p[1], ss, 0, TAU);
      }
      c.fill();
      c.restore();
    }
  };

  /* ---------- 出来ばえの星（氷の上に） ---------- */
  P.drawStars = function (c, G, t) {
    if (!stars || stars.t > 7) return;
    var m = stars.mode;
    if (m !== 'block' && m !== 'thin' && m !== 'tub') return;
    var cp = cam.p(0, G.iceTop + 0.32, 0, [0, 0, 0]), s = pxm(cp);
    var n = stars.n, gap = 0.17 * s, out = U.sstep(5.5, 7, stars.t);
    for (var i = 0; i < 3; i++) {
      var tt = stars.t - 0.6 - i * 0.35;
      var x = cp[0] + (i - 1) * gap, y = cp[1] - out * 60;
      if (i >= n) {
        /* もらえなかった星は、うすい形だけ */
        if (tt > 0) { c.save(); c.globalAlpha = 0.25 * (1 - out); star5(c, x, y, 0.055 * s, 0); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.5; c.stroke(); c.restore(); }
        continue;
      }
      if (tt <= 0) continue;
      var pop = U.easeOut(U.sat(tt / 0.3)) * (1 + 0.25 * Math.sin(U.sat(tt / 0.5) * Math.PI));
      var r = 0.07 * s * pop;
      c.save(); c.globalAlpha = 1 - out;
      glow(c, x, y, r * 2.4, 0.7, 'rgba(255,235,150,0.6)');
      star5(c, x, y, r, Math.sin(t * 2 + i) * 0.08);
      var gr = c.createLinearGradient(x, y - r, x, y + r);
      gr.addColorStop(0, '#fff3a8'); gr.addColorStop(0.5, '#ffcf3a'); gr.addColorStop(1, '#f0a020');
      c.fillStyle = gr; c.fill();
      c.strokeStyle = 'rgba(160,100,10,0.7)'; c.lineWidth = 1.5; c.stroke();
      c.restore();
    }
  };

  /* ---------- 発見の棚（右上）：見つけた結果のしるし ---------- */
  function layoutHud(G) {
    var n = G.KINDS.length, cols = Math.ceil(n / 2), W = V.W;
    var sz = U.clamp(Math.min(W, V.H) * 0.044, 26, 40), pad = 8;
    var w = cols * sz + pad * 2, h = 2 * sz + pad * 2 + 4;
    return { x: W - w - 12, y: 10, w: w, h: h, sz: sz, cols: cols, pad: pad };
  }
  P.slotPos = function (G, kind) {
    var hd = P.hud || (P.hud = layoutHud(G)), i = G.KINDS.indexOf(kind);
    var cx = hd.x + hd.pad + (i % hd.cols + 0.5) * hd.sz, cy = hd.y + hd.pad + (Math.floor(i / hd.cols) + 0.5) * (hd.sz + 4);
    return [cx, cy];
  };
  function iso(c, cx, cy, s, h, top, left, right) {
    var w = s * 0.42, d = s * 0.22;
    c.beginPath(); c.moveTo(cx, cy - h - d); c.lineTo(cx + w, cy - h); c.lineTo(cx, cy - h + d); c.lineTo(cx - w, cy - h); c.closePath();
    c.fillStyle = top; c.fill();
    c.beginPath(); c.moveTo(cx - w, cy - h); c.lineTo(cx, cy - h + d); c.lineTo(cx, cy + d); c.lineTo(cx - w, cy); c.closePath();
    c.fillStyle = left; c.fill();
    c.beginPath(); c.moveTo(cx + w, cy - h); c.lineTo(cx, cy - h + d); c.lineTo(cx, cy + d); c.lineTo(cx + w, cy); c.closePath();
    c.fillStyle = right; c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(cx - w, cy - h); c.lineTo(cx, cy - h + d); c.lineTo(cx + w, cy - h); c.moveTo(cx, cy - h + d); c.lineTo(cx, cy + d); c.stroke();
  }
  var ICE = ['rgba(215,240,252,0.95)', 'rgba(150,200,228,0.9)', 'rgba(120,175,210,0.9)'];
  function drawIcon(c, kind, cx, cy, s) {
    var cy2 = cy + s * 0.18, h = s * 0.36;
    switch (kind) {
      case 'clear': iso(c, cx, cy2, s, h, ICE[0], ICE[1], ICE[2]); sparkle(c, cx + s * 0.12, cy2 - h - s * 0.02, s * 0.22, 0.9); break;
      case 'cloudy': iso(c, cx, cy2, s, h, '#f7fafc', '#dfe8ee', '#c9d6df'); break;
      case 'color': iso(c, cx, cy2, s, h, '#ff9aa2', '#e85a68', '#c8404f'); break;
      case 'mix': iso(c, cx, cy2, s, h, '#c79bf0', '#9a5fd0', '#7c46b0'); break;
      case 'rings':
        iso(c, cx, cy2, s, h, '#9fd0ff', '#5b9fe0', '#4486c8');
        c.save(); c.translate(cx, cy2 - h); c.scale(1, 0.52);
        [['#ff6070', 0.3], ['#ffd040', 0.2], ['#4aa0ff', 0.1]].forEach(function (r) { c.fillStyle = r[0]; c.beginPath(); c.arc(0, 0, s * r[1], 0, TAU); c.fill(); });
        c.restore(); break;
      case 'duck': iso(c, cx, cy2, s, h, ICE[0], ICE[1], ICE[2]); drawDuck(c, cx, cy2 - h + s * 0.06, s * 1.6, 1, 1, 0, false); break;
      case 'flower': iso(c, cx, cy2, s, h, ICE[0], ICE[1], ICE[2]); drawFlower(c, cx, cy2 + s * 0.06, s * 1.5, 0.85, true, 0); break;
      case 'ball': iso(c, cx, cy2, s, h, ICE[0], ICE[1], ICE[2]); drawBall(c, cx, cy2 - h - s * 0.12, s * 0.2, 0.5, 1); break;
      case 'snow':
        iso(c, cx, cy2, s, h, ICE[0], ICE[1], ICE[2]);
        c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(cx, cy2 - h - s * 0.02, s * 0.4, s * 0.17, 0, Math.PI, TAU); c.ellipse(cx, cy2 - h, s * 0.42, s * 0.2, 0, 0, Math.PI); c.fill(); break;
      case 'kakigori':
        iso(c, cx, cy2, s, h, ICE[0], ICE[1], ICE[2]);
        c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(cx, cy2 - h - s * 0.05, s * 0.36, s * 0.22, 0, Math.PI, TAU); c.ellipse(cx, cy2 - h, s * 0.4, s * 0.18, 0, 0, Math.PI); c.fill();
        c.fillStyle = '#ff4a62'; c.beginPath(); c.ellipse(cx - s * 0.05, cy2 - h - s * 0.12, s * 0.2, s * 0.09, 0, 0, TAU); c.fill();
        c.fillRect(cx - s * 0.2, cy2 - h - s * 0.08, s * 0.05, s * 0.16); break;
      case 'thin': iso(c, cx, cy2, s, s * 0.08, ICE[0], ICE[1], ICE[2]); break;
      case 'shatter':
        c.fillStyle = ICE[0]; c.strokeStyle = 'rgba(120,170,205,0.9)'; c.lineWidth = 1;
        [[-0.22, 0.05, 0.3], [0.12, -0.05, -0.4], [0.05, 0.2, 1.1]].forEach(function (a) {
          c.save(); c.translate(cx + a[0] * s, cy + a[1] * s); c.rotate(a[2]);
          c.beginPath(); c.moveTo(-s * 0.16, -s * 0.06); c.lineTo(s * 0.12, -s * 0.12); c.lineTo(s * 0.15, s * 0.08); c.lineTo(-s * 0.08, s * 0.1); c.closePath(); c.fill(); c.stroke(); c.restore();
        }); break;
      case 'crack':
        iso(c, cx, cy2, s, h, ICE[0], ICE[1], ICE[2]);
        c.strokeStyle = '#ffffff'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(cx - s * 0.25, cy2 - h * 0.3); c.lineTo(cx - s * 0.1, cy2 - h * 0.5); c.lineTo(cx - s * 0.15, cy2 - h * 0.8); c.moveTo(cx - s * 0.1, cy2 - h * 0.5); c.lineTo(cx + s * 0.02, cy2 - h * 0.35); c.stroke(); break;
      case 'tub':
        iso(c, cx, cy2, s, h, ICE[0], ICE[1], ICE[2]);
        c.fillStyle = '#4f7f9f'; c.beginPath(); c.ellipse(cx, cy2 - h, s * 0.22, s * 0.11, 0, 0, TAU); c.fill(); break;
      case 'empty':
        iso(c, cx, cy2, s, s * 0.05, '#8c98a2', '#6c7882', '#5c6872');
        c.fillStyle = 'rgba(255,255,255,0.9)';
        for (var e = 0; e < 7; e++) { c.beginPath(); c.arc(cx + Math.cos(e * 2.4) * s * 0.22, cy2 - s * 0.05 + Math.sin(e * 2.4) * s * 0.09, s * 0.04, 0, TAU); c.fill(); } break;
      case 'slush':
        c.fillStyle = '#eef6fb';
        [[-0.18, 0.12, 0.16], [0.12, 0.1, 0.18], [0, -0.02, 0.15]].forEach(function (a) { c.beginPath(); c.arc(cx + a[0] * s, cy + a[1] * s, a[2] * s, Math.PI, TAU); c.fill(); });
        c.fillStyle = 'rgba(150,195,225,0.7)'; c.fillRect(cx - s * 0.36, cy + s * 0.12, s * 0.72, s * 0.04); break;
      case 'flood':
        c.fillStyle = 'rgba(110,170,220,0.6)'; c.beginPath(); c.ellipse(cx, cy + s * 0.28, s * 0.42, s * 0.1, 0, 0, TAU); c.fill();
        c.fillStyle = '#5aa8ef'; c.beginPath(); c.moveTo(cx, cy - s * 0.34); c.quadraticCurveTo(cx + s * 0.24, cy + s * 0.02, cx, cy + s * 0.16); c.quadraticCurveTo(cx - s * 0.24, cy + s * 0.02, cx, cy - s * 0.34); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(cx - s * 0.06, cy - s * 0.02, s * 0.04, 0, TAU); c.fill(); break;
      case 'rink':
        c.fillStyle = '#cfe9f8'; c.beginPath(); c.ellipse(cx, cy + s * 0.12, s * 0.44, s * 0.2, 0, 0, TAU); c.fill();
        c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - s * 0.25, cy + s * 0.15); c.quadraticCurveTo(cx, cy + s * 0.02, cx + s * 0.22, cy + s * 0.12); c.stroke();
        sparkle(c, cx + s * 0.15, cy + s * 0.05, s * 0.2, 0.8); break;
      case 'frost':
        c.fillStyle = '#9aa8b4'; c.beginPath(); rr(c, cx - s * 0.4, cy - s * 0.3, s * 0.8, s * 0.55, s * 0.06); c.fill();
        c.fillStyle = '#e9f3f9'; c.beginPath(); c.arc(cx, cy - s * 0.02, s * 0.22, 0, TAU); c.fill();
        c.strokeStyle = '#6fb0e6'; c.lineWidth = 1.2; c.beginPath();
        for (var k2 = 0; k2 < 3; k2++) { var an = k2 * Math.PI / 3; c.moveTo(cx - Math.cos(an) * s * 0.15, cy - s * 0.02 - Math.sin(an) * s * 0.15); c.lineTo(cx + Math.cos(an) * s * 0.15, cy - s * 0.02 + Math.sin(an) * s * 0.15); }
        c.stroke();
        c.fillStyle = '#eaf4fb'; for (var k3 = 0; k3 < 4; k3++) { c.beginPath(); c.moveTo(cx - s * 0.3 + k3 * s * 0.18, cy + s * 0.25); c.lineTo(cx - s * 0.24 + k3 * s * 0.18, cy + s * 0.25); c.lineTo(cx - s * 0.27 + k3 * s * 0.18, cy + s * 0.4); c.fill(); } break;
    }
  }
  P.drawIcon = drawIcon;
  P.drawHUD = function (c, G, t) {
    var hd = P.hud || (P.hud = layoutHud(G)), i, n = G.KINDS.length;
    c.save();
    c.fillStyle = 'rgba(205,225,240,0.16)'; c.beginPath(); rr(c, hd.x, hd.y, hd.w, hd.h, 12); c.fill();
    c.strokeStyle = 'rgba(240,248,255,0.35)'; c.lineWidth = 1.2; c.stroke();
    /* 棚板 */
    c.fillStyle = 'rgba(240,248,255,0.25)';
    for (i = 0; i < 2; i++) c.fillRect(hd.x + 6, hd.y + hd.pad + (i + 1) * (hd.sz + 4) - 4, hd.w - 12, 2);
    var flying = {};
    for (i = 0; i < G.stamps.length; i++) if (G.stamps[i].t < 1.1) flying[G.stamps[i].kind] = 1;
    for (i = 0; i < n; i++) {
      var k = G.KINDS[i], sp = P.slotPos(G, k), got = G.found[k];
      if (got && !flying[k]) {
        drawIcon(c, k, sp[0], sp[1] - 2, hd.sz * 0.8);
        /* 出来ばえの点（星の数） */
        for (var j = 0; j < got; j++) { c.fillStyle = '#ffd34a'; star5(c, sp[0] + (j - (got - 1) / 2) * hd.sz * 0.2, sp[1] + hd.sz * 0.4, hd.sz * 0.07, 0); c.fill(); }
      } else {
        c.strokeStyle = 'rgba(235,245,252,0.28)'; c.lineWidth = 1; c.setLineDash([3, 3]);
        c.beginPath(); rr(c, sp[0] - hd.sz * 0.32, sp[1] - hd.sz * 0.32, hd.sz * 0.64, hd.sz * 0.64, 5); c.stroke();
        c.setLineDash([]);
      }
    }
    /* とんでくるスタンプ */
    for (i = 0; i < G.stamps.length; i++) {
      var st = G.stamps[i], sp2 = P.slotPos(G, st.kind);
      var from = cam.p(0, (G.iceTop || 0.6) + 0.2, 0, [0, 0, 0]);
      if (st.t < 1.1) {
        var u = U.easeInOut(U.sat((st.t - 0.15) / 0.95)), sc = 1 + 1.6 * (1 - u);
        var x = U.lerp(from[0], sp2[0], u), y = U.lerp(from[1], sp2[1], u) - Math.sin(u * Math.PI) * 80;
        if (st.t < 0.15) sc = 2.6 * U.easeOut(st.t / 0.15);
        glow(c, x, y, hd.sz * sc, 0.5);
        drawIcon(c, st.kind, x, y, hd.sz * 0.8 * sc);
      } else {
        var k2 = 1 - U.sat((st.t - 1.1) / 2.1);
        glow(c, sp2[0], sp2[1], hd.sz * (st.isNew ? 1.3 : 0.9), k2 * (st.isNew ? 0.9 : 0.5));
        if (st.isNew) sparkle(c, sp2[0] + hd.sz * 0.3, sp2[1] - hd.sz * 0.3, hd.sz * 0.6, k2);
      }
    }
    c.restore();
  };

  /* フレームのはじめに当たり判定を空にする */
  P.begin = function () { P.hits.length = 0; };
})(window);
