/* からくり時計台 — 動く部分：時計の針・歯車・舞台の扉・人形・バルコニー・鐘。
   すべて時計台の座標（メートル。x 右、y = -高さ）で、毎フレーム描く。 */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, L = KT.L, T = KT.tower, G = T.G;
  var F = KT.figs = {};
  var PI = Math.PI, TAU = PI * 2;

  /* 光の色（舞台・鐘楼・文字盤の高さごと）：毎フレーム決める */
  var tint = [1, 1, 1], tintB = [1, 1, 1], tintC = [1, 1, 1], cur = tint;
  function C(c, k) { k = k === undefined ? 1 : k; return U.css([c[0] * cur[0] * k, c[1] * cur[1] * k, c[2] * cur[2] * k]); }
  function CA(c, a, k) { k = k === undefined ? 1 : k; return U.css([c[0] * cur[0] * k, c[1] * cur[1] * k, c[2] * cur[2] * k], a); }
  /* 高さ h の光の色（焼いた絵の切りかえと同じ割合） */
  function keyAt(stops, h) {
    if (h >= stops[0][0]) return stops[0][1];
    for (var i = 1; i < stops.length; i++) if (h >= stops[i][0]) {
      var t = (h - stops[i][0]) / (stops[i - 1][0] - stops[i][0]);
      return U.mix3(stops[i][1], stops[i - 1][1], t);
    }
    return stops[stops.length - 1][1];
  }
  function tintAt(P, h, lamps, add, out) {
    var e = keyAt(T.EVE, h), d = keyAt(T.DUSK, h);
    for (var i = 0; i < 3; i++) {
      var v = 1 + (e[i] - 1) * P.a1;
      v = v + (d[i] - v) * P.a2;
      out[i] = v + lamps * add[i];
    }
    return out;
  }

  /* 遠近：正面から z 手前の点 → 時計台の座標 */
  var po = { x: 0, y: 0, s: 1 };
  function P3(x, h, z) { var s = L.D / (L.D - z); po.x = x * s; po.y = -(L.eye + (h - L.eye) * s); po.s = s; return po; }
  F.P3 = P3;

  function hgr(ctx, x0, x1, c, k0, k1, k2) {
    var gr = ctx.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, C(c, k0)); gr.addColorStop(0.35, C(c, k1)); gr.addColorStop(1, C(c, k2));
    return gr;
  }

  /* ================= 時計の針 ================= */
  function hourHand(ctx) {
    ctx.beginPath();
    ctx.moveTo(-0.035, 0.26); ctx.lineTo(-0.045, 0); ctx.lineTo(-0.032, -0.6);
    ctx.bezierCurveTo(-0.16, -0.66, -0.2, -0.82, -0.09, -0.9);
    ctx.lineTo(0, -1.08);
    ctx.lineTo(0.09, -0.9);
    ctx.bezierCurveTo(0.2, -0.82, 0.16, -0.66, 0.032, -0.6);
    ctx.lineTo(0.045, 0); ctx.lineTo(0.035, 0.26); ctx.closePath();
    ctx.moveTo(0.1, 0.32); ctx.arc(0, 0.32, 0.1, 0, TAU);
  }
  function minuteHand(ctx) {
    ctx.beginPath();
    ctx.moveTo(-0.03, 0.42); ctx.lineTo(-0.036, 0); ctx.lineTo(-0.024, -0.38);
    ctx.lineTo(-0.1, -0.5); ctx.lineTo(-0.02, -0.62);
    ctx.lineTo(-0.014, -1.5); ctx.lineTo(-0.06, -1.52); ctx.lineTo(0, -1.74); ctx.lineTo(0.06, -1.52); ctx.lineTo(0.014, -1.5);
    ctx.lineTo(0.02, -0.62); ctx.lineTo(0.1, -0.5); ctx.lineTo(0.024, -0.38);
    ctx.lineTo(0.036, 0); ctx.lineTo(0.03, 0.42); ctx.closePath();
    ctx.moveTo(0.085, 0.46); ctx.arc(0, 0.46, 0.085, 0, TAU);
  }
  F.drawHands = function (ctx, minutes) {
    var cy = -G.clock.h;
    var mA = (minutes % 60) / 60 * TAU, hA = ((minutes / 60) % 12) / 12 * TAU;
    cur = tintC;
    /* 影（左上からの光で右下へ） */
    ctx.fillStyle = 'rgba(40,30,20,0.22)';
    ctx.save(); ctx.translate(0.05, cy + 0.06); ctx.rotate(hA); hourHand(ctx); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(0.08, cy + 0.1); ctx.rotate(mA); minuteHand(ctx); ctx.fill(); ctx.restore();
    ctx.fillStyle = 'rgba(40,30,20,0.12)';
    ctx.save(); ctx.translate(0.11, cy + 0.14); ctx.rotate(mA); minuteHand(ctx); ctx.fill(); ctx.restore();
    var ink = C([0.08, 0.07, 0.06]), rim = C([0.85, 0.66, 0.3]);
    ctx.lineJoin = 'round';
    ctx.save(); ctx.translate(0, cy); ctx.rotate(hA); hourHand(ctx); ctx.fillStyle = ink; ctx.fill(); ctx.strokeStyle = rim; ctx.lineWidth = 0.014; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -0.86, 0.045, 0, TAU); ctx.fillStyle = C([0.92, 0.89, 0.8]); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(0, cy); ctx.rotate(mA); minuteHand(ctx); ctx.fillStyle = ink; ctx.fill(); ctx.strokeStyle = rim; ctx.lineWidth = 0.012; ctx.stroke(); ctx.restore();
    /* まんなかの金のつまみ */
    var bg = ctx.createRadialGradient(-0.03, cy - 0.04, 0.005, 0, cy, 0.11);
    bg.addColorStop(0, C([1, 0.95, 0.75])); bg.addColorStop(0.5, C([0.86, 0.64, 0.26])); bg.addColorStop(1, C([0.42, 0.28, 0.08]));
    ctx.beginPath(); ctx.arc(0, cy, 0.11, 0, TAU); ctx.fillStyle = bg; ctx.fill();
  };

  /* ================= 歯車の窓 ================= */
  function gear(ctx, x, y, r, n, a, spokes, depth) {
    var rt = r, rr = r - 0.05;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var a0 = i / n * TAU, w = TAU / n;
      ctx.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr);
      ctx.lineTo(Math.cos(a0 + w * 0.2) * rt, Math.sin(a0 + w * 0.2) * rt);
      ctx.lineTo(Math.cos(a0 + w * 0.5) * rt, Math.sin(a0 + w * 0.5) * rt);
      ctx.lineTo(Math.cos(a0 + w * 0.7) * rr, Math.sin(a0 + w * 0.7) * rr);
    }
    ctx.closePath();
    var gr = ctx.createLinearGradient(-r, -r, r, r);
    gr.addColorStop(0, C([1.0, 0.86, 0.5], depth)); gr.addColorStop(0.45, C([0.78, 0.56, 0.22], depth)); gr.addColorStop(1, C([0.36, 0.24, 0.08], depth));
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = C([0.25, 0.16, 0.05], depth); ctx.lineWidth = 0.008; ctx.stroke();
    /* すかし（スポークのあいだ） */
    if (spokes) {
      var ri = rr - 0.06, rh = Math.max(0.05, r * 0.18);
      ctx.fillStyle = C([0.08, 0.06, 0.04]);
      for (var k = 0; k < spokes; k++) {
        var b0 = k / spokes * TAU + 0.16, b1 = (k + 1) / spokes * TAU - 0.16;
        ctx.beginPath(); ctx.arc(0, 0, ri, b0, b1); ctx.arc(0, 0, rh + 0.03, b1 - 0.05, b0 + 0.05, true); ctx.closePath(); ctx.fill();
      }
    }
    ctx.beginPath(); ctx.arc(0, 0, Math.max(0.03, r * 0.12), 0, TAU); ctx.fillStyle = C([0.3, 0.3, 0.32]); ctx.fill();
    ctx.restore();
  }
  F.drawGears = function (ctx, gearA, esc, lamps) {
    var W = G.gearWin, cx = W.x, cy = -W.h;
    cur = tintC;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, W.r, 0, TAU); ctx.clip();
    /* 奥の板 */
    var bg = ctx.createRadialGradient(cx - 0.1, cy - 0.1, 0.05, cx, cy, W.r);
    bg.addColorStop(0, C([0.2, 0.15, 0.1], 1 + lamps * 1.5)); bg.addColorStop(1, C([0.07, 0.05, 0.04], 1 + lamps));
    ctx.fillStyle = bg; ctx.fillRect(cx - W.r, cy - W.r, W.r * 2, W.r * 2);
    gear(ctx, cx + 0.42, cy - 0.36, 0.24, 18, -gearA * 2 + 0.1, 4, 0.75);
    gear(ctx, cx - 0.12, cy + 0.08, 0.42, 36, gearA, 6, 1.0);
    gear(ctx, cx + 0.36, cy + 0.42, 0.2, 14, -gearA * 36 / 14, 0, 0.85);
    /* がんぎ車（1秒ごとにカチッと進む）とアンクル */
    var ex = cx - 0.32, ey = cy - 0.42;
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(esc * TAU / 15 + gearA * 3);
    ctx.beginPath();
    for (var i = 0; i < 15; i++) {
      var a0 = i / 15 * TAU;
      ctx.lineTo(Math.cos(a0) * 0.13, Math.sin(a0) * 0.13);
      ctx.lineTo(Math.cos(a0 + 0.3) * 0.19, Math.sin(a0 + 0.3) * 0.19);
      ctx.lineTo(Math.cos(a0 + 0.42) * 0.13, Math.sin(a0 + 0.42) * 0.13);
    }
    ctx.closePath(); ctx.fillStyle = C([0.86, 0.66, 0.3], 0.9); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, 0.03, 0, TAU); ctx.fillStyle = C([0.3, 0.3, 0.32]); ctx.fill();
    ctx.restore();
    var rock = Math.sin(esc * PI) * 0.12;
    ctx.save(); ctx.translate(ex, ey - 0.25); ctx.rotate(rock);
    ctx.strokeStyle = C([0.55, 0.55, 0.58]); ctx.lineWidth = 0.03; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.15, 0.17); ctx.lineTo(0, 0); ctx.lineTo(0.15, 0.17); ctx.moveTo(0, 0); ctx.lineTo(0, -0.18); ctx.stroke();
    ctx.restore();
    /* ガラスの映り込み */
    var rg = ctx.createLinearGradient(cx - W.r, cy - W.r, cx + W.r, cy + W.r);
    rg.addColorStop(0, 'rgba(220,235,250,0.30)'); rg.addColorStop(0.35, 'rgba(220,235,250,0.06)'); rg.addColorStop(0.6, 'rgba(220,235,250,0.0)'); rg.addColorStop(1, 'rgba(220,235,250,0.10)');
    ctx.fillStyle = rg; ctx.fillRect(cx - W.r, cy - W.r, W.r * 2, W.r * 2);
    ctx.beginPath(); ctx.arc(cx, cy, W.r * 0.82, PI * 1.08, PI * 1.42); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.035; ctx.stroke();
    ctx.restore();
  };

  /* ================= 扉 ================= */
  /* 扉の板：蝶番 hx、向き dir（+1 なら右へのびる）、幅 w、外開き out=1／内開き -1、角度 ph */
  function leaf(ctx, xc, spring, R, hx, dir, w, ph, out, col, deco) {
    var floor = G.stage.floor, N = 12, i, pts = [];
    var cph = Math.cos(ph), sph = Math.sin(ph) * out;
    function mp(u, h) { var X = hx + dir * u * cph, Z = u * sph; P3(X, h, Z); return [po.x, po.y]; }
    function topH(u) { var x = hx + dir * u, dx = x - xc; return spring + Math.sqrt(Math.max(0, R * R - dx * dx)); }
    pts.push(mp(0, floor)); pts.push(mp(w, floor));
    for (i = 0; i <= N; i++) { var u = w * (1 - i / N); pts.push(mp(u, topH(u))); }
    /* 光の当たり方：外開きで左を向くと明るい */
    var nx = -dir * Math.sin(ph) * out, nz = Math.cos(ph);
    var lam = U.clamp((nx * -0.44 + nz * 0.69) / 0.69, 0.15, 1.25);
    var k = 0.45 + 0.55 * lam;
    if (out < 0) k *= 1 - 0.55 * U.sat(ph / 1.2);
    ctx.beginPath(); for (i = 0; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
    var a = pts[0], b = pts[1];
    var gr = ctx.createLinearGradient(a[0], 0, b[0], 0);
    gr.addColorStop(0, C(col, k * 1.08)); gr.addColorStop(1, C(col, k * 0.82));
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = C([0.2, 0.12, 0.05], k); ctx.lineWidth = 0.025; ctx.stroke();
    /* 金のふちどりの板（上下2枚） */
    var gk = k * 1.05;
    ctx.strokeStyle = C([0.95, 0.74, 0.32], gk); ctx.lineWidth = 0.022;
    function panel(u0, u1, h0, h1, arch) {
      ctx.beginPath();
      var q = mp(u0, h0); ctx.moveTo(q[0], q[1]);
      q = mp(u1, h0); ctx.lineTo(q[0], q[1]);
      for (var j = 0; j <= 8; j++) {
        var u = u1 + (u0 - u1) * j / 8, hh = arch ? Math.min(h1, topH(u) - 0.14) : h1;
        q = mp(u, hh); ctx.lineTo(q[0], q[1]);
      }
      ctx.closePath(); ctx.stroke();
    }
    panel(w * 0.16, w * 0.84, floor + 0.14, floor + 0.62, false);
    panel(w * 0.16, w * 0.84, floor + 0.76, 99, true);
    if (deco) {
      var c0 = mp(w * 0.5, floor + 1.25);
      ctx.save(); ctx.translate(c0[0], c0[1]); ctx.scale(Math.max(0.15, Math.abs(cph)), 1);
      ctx.beginPath();
      for (var s = 0; s < 10; s++) { var rr = s & 1 ? 0.05 : 0.12, an = s / 10 * TAU - PI / 2; ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); }
      ctx.closePath(); ctx.fillStyle = C([1, 0.8, 0.35], gk); ctx.fill();
      ctx.restore();
    }
    /* 取っ手 */
    var hd = mp(w * 0.9, floor + 0.95);
    ctx.beginPath(); ctx.arc(hd[0], hd[1], 0.03, 0, TAU); ctx.fillStyle = C([0.95, 0.75, 0.3], gk); ctx.fill();
  }
  var RED = [0.56, 0.11, 0.10], GRN = [0.11, 0.33, 0.25];
  F.drawDoorsBack = function (ctx, st) {
    /* 内開きの横の扉（壁の開口で切る） */
    cur = tint;
    var SD = G.side, i;
    for (i = -1; i <= 1; i += 2) {
      var o = i < 0 ? st.doorL : st.doorR, xc = i * SD.x, ph = U.easeInOut(o) * 1.75;
      ctx.save(); ctx.beginPath(); T.archPath(ctx, xc, G.stage.floor, SD.spring, SD.hw); ctx.clip();
      if (o > 0.001) {
        /* 中の明かり */
        var lg = ctx.createRadialGradient(xc, -14.5, 0.02, xc, -14.3, 0.9);
        lg.addColorStop(0, 'rgba(255,200,120,' + (0.32 * o).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,190,110,0)');
        ctx.fillStyle = lg; ctx.fillRect(xc - 0.7, -15, 1.4, 2.2);
        ctx.beginPath(); ctx.arc(xc, -14.55, 0.05, 0, TAU); ctx.fillStyle = 'rgba(255,230,170,' + (0.9 * o).toFixed(3) + ')'; ctx.fill();
      }
      leaf(ctx, xc, SD.spring, SD.hw, xc - SD.hw, 1, SD.hw, ph, -1, GRN, true);
      leaf(ctx, xc, SD.spring, SD.hw, xc + SD.hw, -1, SD.hw, ph, -1, GRN, true);
      ctx.restore();
    }
    /* まんなかの扉の奥の明かり */
    if (st.doorC > 0.001) {
      ctx.save(); ctx.beginPath(); T.archPath(ctx, 0, G.stage.floor, G.ctr.spring, G.ctr.hw); ctx.clip();
      var lg2 = ctx.createRadialGradient(0, -15.0, 0.02, 0, -14.6, 1.3);
      lg2.addColorStop(0, 'rgba(255,205,130,' + (0.34 * st.doorC).toFixed(3) + ')'); lg2.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = lg2; ctx.fillRect(-1, -15.6, 2, 2.9);
      /* 天井からつるした小さなランプ */
      ctx.strokeStyle = 'rgba(40,30,20,' + st.doorC.toFixed(3) + ')'; ctx.lineWidth = 0.015;
      ctx.beginPath(); ctx.moveTo(0, -15.42); ctx.lineTo(0, -15.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -15.04, 0.07, 0, TAU); ctx.fillStyle = 'rgba(255,230,170,' + (0.95 * st.doorC).toFixed(3) + ')'; ctx.fill();
      ctx.restore();
    }
  };
  F.drawDoorsCenter = function (ctx, st) {
    cur = tint;
    var CT = G.ctr, o = st.doorC, ph = U.easeInOut(o) * 1.38;
    if (o < 0.001) {
      leaf(ctx, 0, CT.spring, CT.hw, -CT.hw, 1, CT.hw, 0, 1, RED, true);
      leaf(ctx, 0, CT.spring, CT.hw, CT.hw, -1, CT.hw, 0, 1, RED, true);
      return;
    }
    /* 開いた扉は壁から手前に出る */
    leaf(ctx, 0, CT.spring, CT.hw, -CT.hw, 1, CT.hw, ph, 1, RED, true);
    leaf(ctx, 0, CT.spring, CT.hw, CT.hw, -1, CT.hw, ph, 1, RED, true);
  };

  /* ================= 人形 ================= */
  var SKIN = [0.97, 0.80, 0.66], CHEEK = [0.95, 0.52, 0.5];
  /* 頭（ψ：向き。0 で正面、+ で左を向く） */
  function head(ctx, y, r, psi, hair, hat) {
    var q = Math.cos(psi), sn = Math.sin(psi);
    ctx.beginPath(); ctx.arc(0, y, r, 0, TAU);
    var gr = ctx.createRadialGradient(-r * 0.35, y - r * 0.35, r * 0.1, 0, y, r);
    gr.addColorStop(0, C(SKIN, 1.12)); gr.addColorStop(0.7, C(SKIN, 0.95)); gr.addColorStop(1, C(SKIN, 0.72));
    ctx.fillStyle = gr; ctx.fill();
    /* 髪 */
    if (hair) {
      ctx.beginPath(); ctx.arc(0, y, r * 1.02, PI * 1.02, TAU * 0.99); ctx.quadraticCurveTo(r * 0.4 - sn * r * 0.4, y - r * 0.55, -r, y - r * 0.05);
      ctx.fillStyle = C(hair); ctx.fill();
    }
    /* 後ろ向き：髪で頭の後ろをおおう */
    if (q <= -0.2 && hair) {
      ctx.beginPath(); ctx.arc(0, y, r * 1.02, 0, TAU); ctx.fillStyle = C(hair); ctx.fill();
      ctx.strokeStyle = C(hair, 0.7); ctx.lineWidth = r * 0.08;
      ctx.beginPath(); ctx.arc(r * 0.1, y - r * 0.1, r * 0.35, -0.5, 2.6); ctx.stroke();
    }
    /* 顔（向きに合わせて横にずれる） */
    if (q > -0.2) {
      var fx = -sn * r * 0.62, sx = Math.max(0.25, q);
      ctx.fillStyle = C([0.12, 0.08, 0.06]);
      ctx.beginPath(); ctx.ellipse(fx - r * 0.33 * sx, y - r * 0.05, r * 0.09 * sx, r * 0.12, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(fx + r * 0.33 * sx, y - r * 0.05, r * 0.09 * sx, r * 0.12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = CA(CHEEK, 0.55);
      ctx.beginPath(); ctx.ellipse(fx - r * 0.5 * sx, y + r * 0.25, r * 0.17 * sx, r * 0.11, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(fx + r * 0.5 * sx, y + r * 0.25, r * 0.17 * sx, r * 0.11, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = C([0.6, 0.2, 0.15]); ctx.lineWidth = r * 0.08;
      ctx.beginPath(); ctx.arc(fx, y + r * 0.22, r * 0.22 * sx, 0.2 * PI, 0.8 * PI); ctx.stroke();
    }
    /* つや */
    ctx.beginPath(); ctx.ellipse(-r * 0.4, y - r * 0.45, r * 0.18, r * 0.1, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
  }
  function limb(ctx, x, y, len, w, ang, col, handCol) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = hgr(ctx, -w / 2, w / 2, col, 1.15, 1, 0.7);
    ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.lineTo(w * 0.42, len); ctx.lineTo(-w * 0.42, len); ctx.closePath(); ctx.fill();
    if (handCol) { ctx.beginPath(); ctx.arc(0, len + w * 0.3, w * 0.42, 0, TAU); ctx.fillStyle = C(handCol); ctx.fill(); }
    ctx.restore();
  }
  function torso(ctx, y0, y1, wB, wT, col) {
    ctx.beginPath(); ctx.moveTo(-wB / 2, y0); ctx.lineTo(-wT / 2, y1 + 0.03); ctx.quadraticCurveTo(0, y1 - 0.03, wT / 2, y1 + 0.03); ctx.lineTo(wB / 2, y0); ctx.closePath();
    ctx.fillStyle = hgr(ctx, -wB / 2, wB / 2, col, 1.18, 1.0, 0.66); ctx.fill();
  }
  function legs(ctx, col, shoe, step) {
    ctx.fillStyle = hgr(ctx, -0.12, 0.12, col, 1.1, 1, 0.7);
    ctx.fillRect(-0.105, -0.4 + step * 0.03, 0.085, 0.36);
    ctx.fillRect(0.02, -0.4 - step * 0.03, 0.085, 0.36);
    ctx.fillStyle = C(shoe);
    ctx.beginPath(); ctx.ellipse(-0.065, -0.03 + step * 0.03, 0.07, 0.04, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0.065, -0.03 - step * 0.03, 0.07, 0.04, 0, 0, TAU); ctx.fill();
  }
  function buttons(ctx, x, y0, n, dy) {
    ctx.fillStyle = C([1, 0.85, 0.4]);
    for (var i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(x, y0 + i * dy, 0.014, 0, TAU); ctx.fill(); }
  }
  function base(ctx) {
    ctx.beginPath(); ctx.ellipse(0, 0.0, 0.2, 0.05, 0, 0, TAU);
    ctx.fillStyle = C([0.75, 0.55, 0.2]); ctx.fill();
    ctx.fillStyle = C([0.45, 0.3, 0.1]); ctx.fillRect(-0.2, 0, 0.4, 0.07);
  }

  /* 種類ごと：p = { psi, ph（音楽の拍の位相）, t, raise } */
  var DOLLS = {
    drum: function (ctx, p) {
      var beat = Math.abs(Math.sin(p.ph * PI)), bob = beat * 0.02;
      ctx.translate(0, -bob);
      legs(ctx, [0.92, 0.9, 0.86], [0.1, 0.08, 0.07], Math.sin(p.ph * PI));
      torso(ctx, -0.38, -0.74, 0.3, 0.27, [0.16, 0.26, 0.6]);
      ctx.fillStyle = C([0.92, 0.9, 0.86]); ctx.fillRect(-0.135, -0.48, 0.27, 0.04);
      var bk = Math.cos(p.psi) < -0.2;
      if (!bk) {
        ctx.strokeStyle = C([0.95, 0.92, 0.85]); ctx.lineWidth = 0.025;
        ctx.beginPath(); ctx.moveTo(-0.12, -0.72); ctx.lineTo(0.12, -0.45); ctx.stroke();
        buttons(ctx, 0.0, -0.68, 3, 0.07);
      }
      /* 太鼓 */
      if (!bk) ctx.beginPath(); ctx.ellipse(0, -0.42, 0.17, 0.05, 0, 0, TAU); ctx.fillStyle = C([0.95, 0.93, 0.88]); ctx.fill();
      ctx.fillStyle = hgr(ctx, -0.17, 0.17, [0.75, 0.14, 0.12], 1.2, 1, 0.65); ctx.fillRect(-0.17, -0.42, 0.34, 0.17);
      ctx.beginPath(); ctx.ellipse(0, -0.25, 0.17, 0.05, 0, 0, PI); ctx.fill();
      ctx.strokeStyle = C([0.95, 0.85, 0.5]); ctx.lineWidth = 0.012;
      ctx.beginPath(); for (var z = 0; z < 6; z++) { ctx.moveTo(-0.17 + z * 0.068, -0.41); ctx.lineTo(-0.136 + z * 0.068, -0.26); } ctx.stroke();
      if (bk) { ctx.fillStyle = hgr(ctx, -0.15, 0.15, [0.16, 0.26, 0.6], 1.1, 1, 0.7); ctx.fillRect(-0.15, -0.72, 0.3, 0.36); ctx.fillStyle = C([0.92, 0.9, 0.86]); ctx.fillRect(-0.15, -0.48, 0.3, 0.04); }
      /* うで・ばち */
      var aL = -0.9 + beat * 0.9 * (Math.sin(p.ph * PI) > 0 ? 1 : 0.3), aR = 0.9 - beat * 0.9 * (Math.sin(p.ph * PI) < 0 ? 1 : 0.3);
      limb(ctx, -0.15, -0.7, 0.22, 0.07, aL, [0.16, 0.26, 0.6], SKIN);
      limb(ctx, 0.15, -0.7, 0.22, 0.07, aR, [0.16, 0.26, 0.6], SKIN);
      ctx.strokeStyle = C([0.85, 0.7, 0.45]); ctx.lineWidth = 0.018;
      [[-0.15, aL], [0.15, aR]].forEach(function (s) {
        var hx = s[0] - Math.sin(s[1]) * 0.25, hy = -0.7 + Math.cos(s[1]) * 0.25;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + (s[0] < 0 ? 0.12 : -0.12), hy + 0.1); ctx.stroke();
      });
      head(ctx, -0.86, 0.11, p.psi, [0.35, 0.22, 0.12]);
      if (p.hatOff || p.cap) return;
      /* 筒形の帽子と羽根 */
      ctx.fillStyle = hgr(ctx, -0.1, 0.1, [0.08, 0.08, 0.1], 1.6, 1, 0.8);
      ctx.fillRect(-0.09, -1.12, 0.18, 0.2);
      ctx.fillStyle = C([0.95, 0.78, 0.3]); ctx.fillRect(-0.095, -0.95, 0.19, 0.03);
      ctx.beginPath(); ctx.ellipse(0.02, -1.17, 0.04, 0.08, 0.2, 0, TAU); ctx.fillStyle = C([0.92, 0.2, 0.18]); ctx.fill();
    },
    dancer: function (ctx, p) {
      var bk = Math.cos(p.psi) < -0.2, spin = bk ? 0 : p.spin || 0, flare = 1 + 0.25 * Math.abs(Math.sin(spin * 2));
      legs(ctx, [0.97, 0.95, 0.92], [0.55, 0.12, 0.1], 0);
      /* スカート */
      ctx.beginPath(); ctx.moveTo(-0.22 * flare, -0.3); ctx.quadraticCurveTo(-0.15, -0.55, -0.1, -0.6); ctx.lineTo(0.1, -0.6); ctx.quadraticCurveTo(0.15, -0.55, 0.22 * flare, -0.3);
      ctx.quadraticCurveTo(0, -0.26, -0.22 * flare, -0.3); ctx.closePath();
      ctx.fillStyle = hgr(ctx, -0.22, 0.22, [0.82, 0.16, 0.18], 1.2, 1, 0.65); ctx.fill();
      /* 白いエプロン */
      var ax = Math.sin(spin) * 0.08;
      if (!bk) {
        ctx.beginPath(); ctx.moveTo(ax - 0.07, -0.58); ctx.lineTo(ax + 0.07, -0.58); ctx.lineTo(ax + 0.1, -0.33); ctx.lineTo(ax - 0.1, -0.33); ctx.closePath();
        ctx.fillStyle = C([0.97, 0.96, 0.92]); ctx.fill();
      }
      torso(ctx, -0.58, -0.75, 0.2, 0.2, [0.15, 0.12, 0.12]);
      ctx.fillStyle = C([0.97, 0.96, 0.92]); ctx.beginPath(); ctx.ellipse(0, -0.74, 0.11, 0.04, 0, 0, TAU); ctx.fill();
      var arm = -2.5 + Math.sin(p.t * 3) * 0.15;
      limb(ctx, -0.1, -0.72, 0.22, 0.06, -arm, [0.97, 0.96, 0.92], SKIN);
      limb(ctx, 0.1, -0.72, 0.22, 0.06, arm, [0.97, 0.96, 0.92], SKIN);
      head(ctx, -0.86, 0.105, p.psi + spin, [0.95, 0.78, 0.35]);
      /* 三つ編みと花かざり */
      var bx = -Math.sin(p.psi + spin) * 0.06;
      ctx.fillStyle = C([0.95, 0.78, 0.35]);
      ctx.beginPath(); ctx.ellipse(bx - 0.11, -0.76, 0.03, 0.08, 0.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(bx + 0.11, -0.76, 0.03, 0.08, -0.2, 0, TAU); ctx.fill();
      if (p.hatOff || p.cap) return;
      ctx.fillStyle = C([0.95, 0.3, 0.4]); ctx.beginPath(); ctx.arc(bx - 0.06, -0.96, 0.03, 0, TAU); ctx.fill();
      ctx.fillStyle = C([1, 0.9, 0.3]); ctx.beginPath(); ctx.arc(bx + 0.0, -0.975, 0.03, 0, TAU); ctx.fill();
      ctx.fillStyle = C([0.4, 0.6, 0.95]); ctx.beginPath(); ctx.arc(bx + 0.06, -0.96, 0.03, 0, TAU); ctx.fill();
    },
    flag: function (ctx, p) {
      legs(ctx, [0.2, 0.18, 0.16], [0.1, 0.08, 0.07], Math.sin(p.ph * PI));
      torso(ctx, -0.38, -0.74, 0.3, 0.27, [0.12, 0.42, 0.26]);
      ctx.fillStyle = C([0.95, 0.85, 0.45]); ctx.fillRect(-0.14, -0.47, 0.28, 0.035);
      if (Math.cos(p.psi) >= -0.2) { buttons(ctx, -0.04, -0.68, 3, 0.07); buttons(ctx, 0.04, -0.68, 3, 0.07); }
      /* 旗ざお */
      ctx.fillStyle = C([0.6, 0.42, 0.22]); ctx.fillRect(0.17, -1.45, 0.025, 1.12);
      ctx.beginPath(); ctx.arc(0.182, -1.46, 0.025, 0, TAU); ctx.fillStyle = C([1, 0.82, 0.35]); ctx.fill();
      /* なびく旗 */
      var n = 10, w0 = 0.42, h0 = 0.28, ph = p.t * 5;
      ctx.beginPath();
      for (var i = 0; i <= n; i++) { var u = i / n; ctx.lineTo(0.19 + u * w0, -1.42 + Math.sin(ph - u * 4) * 0.04 * u); }
      for (i = n; i >= 0; i--) { var u2 = i / n; ctx.lineTo(0.19 + u2 * w0, -1.42 + h0 + Math.sin(ph - u2 * 4) * 0.04 * u2); }
      ctx.closePath(); ctx.fillStyle = C([0.92, 0.2, 0.2]); ctx.fill();
      ctx.beginPath();
      for (i = 0; i <= n; i++) { var u3 = i / n; ctx.lineTo(0.19 + u3 * w0, -1.42 + h0 * 0.36 + Math.sin(ph - u3 * 4) * 0.04 * u3); }
      for (i = n; i >= 0; i--) { var u4 = i / n; ctx.lineTo(0.19 + u4 * w0, -1.42 + h0 * 0.64 + Math.sin(ph - u4 * 4) * 0.04 * u4); }
      ctx.closePath(); ctx.fillStyle = C([1, 0.92, 0.6]); ctx.fill();
      limb(ctx, -0.15, -0.7, 0.3, 0.07, 0.15, [0.12, 0.42, 0.26], SKIN);
      limb(ctx, 0.15, -0.7, 0.2, 0.07, -0.6, [0.12, 0.42, 0.26], SKIN);
      head(ctx, -0.86, 0.11, p.psi, [0.4, 0.25, 0.12]);
      if (p.hatOff || p.cap) return;
      /* 羽根つき帽子 */
      ctx.beginPath(); ctx.ellipse(0, -0.94, 0.16, 0.035, 0, 0, TAU); ctx.fillStyle = C([0.12, 0.3, 0.2]); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -0.99, 0.09, 0.07, 0, PI, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-0.07, -1.03, 0.025, 0.08, -0.6, 0, TAU); ctx.fillStyle = C([0.97, 0.95, 0.9]); ctx.fill();
    },
    flower: function (ctx, p) {
      var wave = Math.sin(p.t * 6) * 0.45;
      ctx.beginPath(); ctx.moveTo(-0.2, -0.05); ctx.quadraticCurveTo(-0.13, -0.45, -0.1, -0.6); ctx.lineTo(0.1, -0.6); ctx.quadraticCurveTo(0.13, -0.45, 0.2, -0.05); ctx.closePath();
      ctx.fillStyle = hgr(ctx, -0.2, 0.2, [0.98, 0.82, 0.25], 1.15, 1, 0.68); ctx.fill();
      ctx.fillStyle = C([0.97, 0.97, 0.95]);
      for (var d = 0; d < 5; d++) { ctx.beginPath(); ctx.arc(-0.12 + d * 0.06, -0.1 - (d & 1) * 0.12, 0.012, 0, TAU); ctx.fill(); }
      torso(ctx, -0.58, -0.75, 0.2, 0.2, [0.98, 0.82, 0.25]);
      ctx.fillStyle = C([0.97, 0.97, 0.95]); ctx.beginPath(); ctx.ellipse(0, -0.74, 0.1, 0.035, 0, 0, TAU); ctx.fill();
      /* かご */
      limb(ctx, -0.1, -0.72, 0.2, 0.06, 0.5, [0.98, 0.82, 0.25], SKIN);
      ctx.beginPath(); ctx.moveTo(-0.32, -0.6); ctx.lineTo(-0.12, -0.6); ctx.lineTo(-0.15, -0.48); ctx.lineTo(-0.29, -0.48); ctx.closePath();
      ctx.fillStyle = C([0.65, 0.45, 0.22]); ctx.fill();
      ctx.strokeStyle = C([0.5, 0.32, 0.15]); ctx.lineWidth = 0.012; ctx.beginPath(); ctx.arc(-0.22, -0.6, 0.09, PI, TAU); ctx.stroke();
      var fc = [[0.95, 0.3, 0.4], [1, 1, 1], [0.95, 0.6, 0.2], [0.6, 0.4, 0.9]];
      for (var f = 0; f < 4; f++) { ctx.beginPath(); ctx.arc(-0.29 + f * 0.05, -0.62 - (f & 1) * 0.02, 0.025, 0, TAU); ctx.fillStyle = C(fc[f]); ctx.fill(); }
      limb(ctx, 0.1, -0.72, 0.22, 0.06, -2.6 + wave, [0.98, 0.82, 0.25], SKIN);
      head(ctx, -0.86, 0.105, p.psi, [0.45, 0.25, 0.12]);
      if (p.hatOff || p.cap) return;
      /* ずきん */
      ctx.beginPath(); ctx.arc(0, -0.87, 0.125, PI * 0.95, PI * 2.05); ctx.lineTo(0.1, -0.8); ctx.quadraticCurveTo(0, -0.97, -0.1, -0.8); ctx.closePath();
      ctx.fillStyle = C([0.2, 0.45, 0.8]); ctx.fill();
    },
    dog: function (ctx, p) {
      var hop = Math.abs(Math.sin(p.t * 5)) * 0.06, q = Math.max(0.35, Math.abs(Math.cos(p.psi)));
      ctx.translate(0, -hop);
      var dir = Math.sin(p.psi) > 0 ? -1 : 1;
      ctx.scale(dir * (0.5 + 0.5 * (1 - q)) + (dir > 0 ? 0 : 0), 1);
      /* 体（横向きの白い犬、茶色のぶち） */
      ctx.fillStyle = C([0.97, 0.95, 0.9]);
      ctx.beginPath(); ctx.ellipse(0, -0.22, 0.22, 0.1, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = C([0.62, 0.38, 0.2]); ctx.beginPath(); ctx.ellipse(-0.05, -0.27, 0.08, 0.05, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = C([0.92, 0.9, 0.85]);
      ctx.fillRect(-0.16, -0.18, 0.05, 0.17); ctx.fillRect(-0.08, -0.18, 0.05, 0.17); ctx.fillRect(0.08, -0.18, 0.05, 0.17); ctx.fillRect(0.14, -0.18, 0.05, 0.17);
      ctx.beginPath(); ctx.arc(0.24, -0.36, 0.1, 0, TAU); ctx.fillStyle = C([0.97, 0.95, 0.9]); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0.33, -0.33, 0.06, 0.04, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(0.385, -0.34, 0.018, 0, TAU); ctx.fillStyle = C([0.1, 0.08, 0.08]); ctx.fill();
      ctx.beginPath(); ctx.arc(0.27, -0.39, 0.016, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0.19, -0.37, 0.04, 0.08, 0.3, 0, TAU); ctx.fillStyle = C([0.55, 0.32, 0.18]); ctx.fill();
      ctx.strokeStyle = C([0.97, 0.95, 0.9]); ctx.lineWidth = 0.03; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-0.21, -0.25); ctx.quadraticCurveTo(-0.3, -0.35 + Math.sin(p.t * 14) * 0.05, -0.28, -0.42); ctx.stroke();
      ctx.fillStyle = C([0.85, 0.2, 0.2]); ctx.fillRect(0.16, -0.31, 0.12, 0.025);
    },
    trumpet: function (ctx, p) {
      var col = p.col || [0.75, 0.12, 0.12];
      legs(ctx, [0.95, 0.93, 0.88], [0.1, 0.08, 0.07], 0);
      torso(ctx, -0.38, -0.74, 0.3, 0.27, col);
      ctx.fillStyle = C([0.95, 0.85, 0.45]); ctx.fillRect(-0.14, -0.47, 0.28, 0.035);
      if (Math.cos(p.psi) >= -0.2) buttons(ctx, 0, -0.68, 3, 0.07);
      ctx.fillStyle = C([0.95, 0.85, 0.45]); ctx.fillRect(-0.15, -0.74, 0.07, 0.03); ctx.fillRect(0.08, -0.74, 0.07, 0.03);
      var r = p.raise, side = p.side || 1;
      /* ラッパを持つ腕（下 → 口もとへ） */
      var aArm = side * (0.3 - r * 1.75);
      limb(ctx, side * 0.15, -0.7, 0.2, 0.07, aArm, col, SKIN);
      limb(ctx, -side * 0.15, -0.7, 0.24, 0.07, -side * 0.2, col, SKIN);
      head(ctx, -0.86, 0.11, p.psi, [0.3, 0.2, 0.12]);
      /* 帽子 */
      if (!p.hatOff && !p.cap) {
        ctx.fillStyle = hgr(ctx, -0.12, 0.12, col, 1.3, 1, 0.7);
        ctx.beginPath(); ctx.moveTo(-0.11, -0.93); ctx.lineTo(-0.08, -1.08); ctx.lineTo(0.08, -1.08); ctx.lineTo(0.11, -0.93); ctx.closePath(); ctx.fill();
        ctx.fillStyle = C([0.1, 0.08, 0.08]); ctx.fillRect(-0.125, -0.95, 0.25, 0.03);
        ctx.beginPath(); ctx.arc(0, -1.1, 0.03, 0, TAU); ctx.fillStyle = C([1, 0.85, 0.35]); ctx.fill();
      }
      /* ラッパ（口から斜め上へ）と旗 */
      var ang = -side * (0.15 + 0.45 * (1 - r)) - side * 0.1 * r, L0 = 0.5;
      ctx.save(); ctx.translate(side * 0.04, -0.83); ctx.rotate(ang + (side > 0 ? -PI / 2 : PI / 2) * r);
      var dir = side;
      ctx.fillStyle = C([1, 0.84, 0.4]);
      ctx.fillRect(0, -0.012, dir * L0, 0.024);
      ctx.beginPath(); ctx.moveTo(dir * L0 * 0.75, -0.015); ctx.lineTo(dir * L0, -0.07); ctx.lineTo(dir * L0, 0.07); ctx.lineTo(dir * L0 * 0.75, 0.015); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C([0.75, 0.55, 0.2]); ctx.fillRect(dir * L0 - dir * 0.01, -0.07, dir * 0.015, 0.14);
      /* 旗（ラッパにぶら下がる） */
      var wv = Math.sin(p.t * 4) * 0.02;
      ctx.beginPath(); ctx.moveTo(dir * 0.15, 0.01); ctx.lineTo(dir * 0.42, 0.01); ctx.lineTo(dir * 0.42 + wv, 0.2); ctx.lineTo(dir * 0.285, 0.15 + wv); ctx.lineTo(dir * 0.15 + wv, 0.2); ctx.closePath();
      ctx.fillStyle = C(p.flag || [0.12, 0.2, 0.55]); ctx.fill();
      ctx.beginPath(); ctx.arc(dir * 0.285, 0.08 + wv * 0.5, 0.035, 0, TAU); ctx.fillStyle = C([1, 0.85, 0.35]); ctx.fill();
      ctx.restore();
    }
  };

  /* 人形を1体描く：舞台の床の上、手前 z、向き psi */
  F.drawDoll = function (ctx, type, x, z, psi, pose, hgtK) {
    var floor = G.stage.floor + 0.08, up = pose.up || 0;
    P3(x, floor + up, z);
    var s = po.s * (hgtK || 1.0);
    ctx.save(); ctx.translate(po.x, po.y); ctx.scale(s, s);
    if (pose.rot) ctx.rotate(pose.rot);
    if (up < 0.05) base(ctx);
    else {
      /* 宙に浮いている：台の下にやわらかい光 */
      ctx.beginPath(); ctx.ellipse(0, 0.02, 0.22, 0.05, 0, 0, TAU); ctx.fillStyle = CA([1, 0.9, 0.6], 0.35); ctx.fill();
      base(ctx);
    }
    var q = Math.max(0.5, Math.abs(Math.cos(psi)));
    ctx.save();
    if (type !== 'dog') ctx.scale(q, 1);
    pose.psi = psi;
    DOLLS[type](ctx, pose);
    ctx.restore();
    var back = Math.cos(psi) < -0.2 && type !== 'dog';
    /* 後ろ向き：背中のねじ（くるくる回る） */
    if (back) {
      ctx.save(); ctx.translate(0, -0.56); ctx.rotate(pose.t * 4);
      ctx.fillStyle = C([1, 0.82, 0.38]);
      ctx.beginPath(); ctx.ellipse(-0.075, 0, 0.065, 0.045, 0, 0, TAU); ctx.ellipse(0.075, 0, 0.065, 0.045, 0, 0, TAU); ctx.fill();
      ctx.fillRect(-0.03, -0.018, 0.06, 0.036);
      ctx.beginPath(); ctx.arc(0, 0, 0.022, 0, TAU); ctx.fillStyle = C([0.55, 0.4, 0.15]); ctx.fill();
      ctx.restore();
    }
    var hy = type === 'dog' ? -0.36 : -0.86, hx = type === 'dog' ? 0.24 * (Math.sin(psi) > 0 ? -1 : 1) * (0.5 + 0.5 * (1 - Math.max(0.35, Math.abs(Math.cos(psi))))) : 0;
    /* ナイトキャップ（夜） */
    if (pose.cap && type !== 'dog') nightcap(ctx, hx, hy, pose.t);
    /* 汗（慌てている） */
    if (pose.sweat) {
      var sw = (pose.t * 3) % 1;
      ctx.fillStyle = 'rgba(150,205,255,' + (0.9 * (1 - sw)).toFixed(3) + ')';
      for (var k = -1; k <= 1; k += 2) {
        ctx.save(); ctx.translate(hx + k * 0.17, hy - 0.08 + sw * 0.08);
        ctx.beginPath(); ctx.moveTo(0, -0.05); ctx.quadraticCurveTo(0.03, 0, 0, 0.025); ctx.quadraticCurveTo(-0.03, 0, 0, -0.05); ctx.fill();
        ctx.restore();
      }
    }
    /* 星を持つ（星空のからくり） */
    if (pose.star) {
      ctx.strokeStyle = C([0.9, 0.75, 0.4]); ctx.lineWidth = 0.02;
      ctx.beginPath(); ctx.moveTo(0.16, -0.68); ctx.lineTo(0.05, -1.22); ctx.stroke();
      ctx.save(); ctx.translate(0.04, -1.3);
      ctx.globalCompositeOperation = 'lighter';
      var tw = 0.8 + 0.2 * Math.sin(pose.t * 5 + x * 3);
      var sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.42);
      sg.addColorStop(0, 'rgba(255,240,170,' + (0.6 * tw).toFixed(3) + ')'); sg.addColorStop(1, 'rgba(255,220,140,0)');
      ctx.fillStyle = sg; ctx.fillRect(-0.42, -0.42, 0.84, 0.84);
      ctx.globalCompositeOperation = 'source-over';
      ctx.rotate(Math.sin(pose.t * 2 + x) * 0.3);
      ctx.beginPath();
      for (var j = 0; j < 10; j++) { var rr = j & 1 ? 0.06 : 0.14, an = j / 10 * TAU - PI / 2; ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); }
      ctx.closePath(); ctx.fillStyle = 'rgb(255,236,140)'; ctx.fill();
      ctx.restore();
    }
    /* ランタン（夜のからくり） */
    if (pose.lantern) {
      var lx = -0.24, ly = -0.42 + Math.sin(pose.t * 3 + x) * 0.01;
      ctx.strokeStyle = C([0.2, 0.15, 0.1]); ctx.lineWidth = 0.015;
      ctx.beginPath(); ctx.moveTo(-0.14, -0.55); ctx.lineTo(lx, ly - 0.12); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      var lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, 0.32);
      lg.addColorStop(0, 'rgba(255,200,110,0.55)'); lg.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = lg; ctx.fillRect(lx - 0.32, ly - 0.32, 0.64, 0.64);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgb(255,214,130)'; ctx.fillRect(lx - 0.045, ly - 0.07, 0.09, 0.12);
      ctx.fillStyle = C([0.2, 0.15, 0.1]); ctx.fillRect(lx - 0.055, ly - 0.09, 0.11, 0.025); ctx.fillRect(lx - 0.055, ly + 0.05, 0.11, 0.02);
    }
    ctx.restore();
  };
  function nightcap(ctx, x, y, t) {
    var sw = Math.sin(t * 2) * 0.04;
    ctx.beginPath(); ctx.moveTo(x - 0.12, y - 0.04); ctx.quadraticCurveTo(x - 0.06, y - 0.26, x + 0.12 + sw, y - 0.3);
    ctx.quadraticCurveTo(x + 0.2 + sw, y - 0.18, x + 0.24 + sw, y - 0.1);
    ctx.quadraticCurveTo(x + 0.1, y - 0.16, x + 0.12, y - 0.04); ctx.closePath();
    ctx.fillStyle = C([0.55, 0.7, 0.95]); ctx.fill();
    ctx.fillStyle = C([0.97, 0.97, 1]); ctx.fillRect(x - 0.125, y - 0.07, 0.25, 0.045);
    ctx.beginPath(); ctx.arc(x + 0.24 + sw, y - 0.09, 0.04, 0, TAU); ctx.fill();
  }

  /* ================= バルコニー（人形の前に描く） ================= */
  F.drawBalcony = function (ctx, lamps) {
    cur = tint;
    var B = G.balc, fl = G.stage.floor, h0 = fl - B.slab, hw = B.hw, i;
    var a = {}, b = {}, c = {}, d = {};
    function cp(o) { return { x: po.x, y: po.y }; }
    /* 持ち送り（バルコニーを支える石の腕） */
    var cons = [-3.2, -1.3, 1.3, 3.2];
    for (i = 0; i < cons.length; i++) {
      var x = cons[i];
      P3(x, h0 - 0.55, 0.02); a = cp(); P3(x, h0, 0.02); b = cp(); P3(x, h0, B.depth - 0.12); c = cp();
      ctx.beginPath(); ctx.moveTo(a.x - 0.09, a.y); ctx.quadraticCurveTo(a.x - 0.1, c.y + 0.02, c.x - 0.11, c.y); ctx.lineTo(c.x + 0.11, c.y); ctx.quadraticCurveTo(a.x + 0.1, c.y + 0.02, a.x + 0.09, a.y); ctx.closePath();
      ctx.fillStyle = C([0.80, 0.74, 0.62], 0.98); ctx.fill();
      ctx.fillStyle = C([0.5, 0.48, 0.5], 0.9); ctx.fillRect(a.x + 0.05, c.y, 0.06, a.y - c.y);
      ctx.beginPath(); ctx.arc(a.x, a.y - 0.08, 0.06, 0, TAU); ctx.fillStyle = C([0.7, 0.64, 0.55]); ctx.fill();
    }
    /* 床板の裏（下から見える。かげで暗く、格間の飾り） */
    P3(-hw, h0, 0); a = cp(); P3(hw, h0, 0); b = cp(); P3(hw, h0, B.depth); c = cp(); P3(-hw, h0, B.depth); d = cp();
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath();
    var gr = ctx.createLinearGradient(0, a.y, 0, c.y);
    gr.addColorStop(0, C([0.30, 0.29, 0.31])); gr.addColorStop(0.5, C([0.44, 0.42, 0.41])); gr.addColorStop(1, C([0.56, 0.52, 0.47]));
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = C([0.25, 0.24, 0.26], 1); ctx.lineWidth = 0.02;
    for (i = 0; i < 9; i++) {
      var xx = -hw + 0.35 + i * (hw * 2 - 0.7) / 8;
      P3(xx, h0, 0.12); var e1 = cp(); P3(xx, h0, B.depth - 0.12);
      ctx.beginPath(); ctx.moveTo(e1.x, e1.y); ctx.lineTo(po.x, po.y); ctx.stroke();
    }
    P3(-hw + 0.2, h0, B.depth * 0.5); var m1 = cp(); P3(hw - 0.2, h0, B.depth * 0.5);
    ctx.beginPath(); ctx.moveTo(m1.x, m1.y); ctx.lineTo(po.x, po.y); ctx.stroke();
    /* 床板の前の面 */
    P3(-hw, fl, B.depth); a = cp(); P3(hw, fl, B.depth); b = cp();
    ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(c.x, c.y); ctx.lineTo(b.x, b.y); ctx.lineTo(a.x, a.y); ctx.closePath();
    ctx.fillStyle = C([0.84, 0.77, 0.64]); ctx.fill();
    ctx.fillStyle = C([0.6, 0.56, 0.52]); ctx.fillRect(d.x, d.y - 0.03, c.x - d.x, 0.03);
    ctx.fillStyle = C([0.95, 0.75, 0.32]); ctx.fillRect(a.x, a.y + (d.y - a.y) * 0.45, b.x - a.x, 0.025);
    /* 鉄の手すり（すき間から人形が見える） */
    var rz = B.depth - 0.06, rt = fl + B.rail;
    var iron = C([0.12, 0.15, 0.14]);
    P3(-hw + 0.05, rt, rz); a = cp(); P3(hw - 0.05, rt, rz); b = cp();
    P3(-hw + 0.05, fl + 0.06, rz); c = cp();
    ctx.fillStyle = iron;
    ctx.fillRect(a.x, a.y - 0.025, b.x - a.x, 0.05);
    ctx.fillRect(a.x, c.y - 0.02, b.x - a.x, 0.035);
    for (var x2 = -hw + 0.05; x2 <= hw - 0.04; x2 += 0.2) {
      P3(x2, rt, rz); var t0 = cp(); P3(x2, fl + 0.06, rz);
      ctx.fillRect(t0.x - 0.009, t0.y, 0.018, po.y - t0.y);
    }
    /* 柱と金の玉 */
    var posts = [-hw + 0.05, -1.28, 1.28, hw - 0.05];
    for (i = 0; i < posts.length; i++) {
      P3(posts[i], rt + 0.08, rz); var p0 = cp(); P3(posts[i], fl + 0.02, rz);
      ctx.fillStyle = iron; ctx.fillRect(p0.x - 0.035, p0.y, 0.07, po.y - p0.y);
      ctx.beginPath(); ctx.arc(p0.x, p0.y - 0.04, 0.05, 0, TAU); ctx.fillStyle = C([1, 0.82, 0.38]); ctx.fill();
    }
    /* 夜：手すりの下の小さな明かり */
    if (lamps > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      for (i = -3; i <= 3; i++) {
        P3(i * 1.1, fl + 0.02, B.depth); var q = cp();
        var lg = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 0.45);
        lg.addColorStop(0, 'rgba(255,200,120,' + (0.5 * lamps).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,190,110,0)');
        ctx.fillStyle = lg; ctx.fillRect(q.x - 0.45, q.y - 0.45, 0.9, 0.9);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  };

  /* ================= 鐘 ================= */
  function bellPath(ctx, W, H) {
    ctx.beginPath();
    ctx.moveTo(-0.26 * W, 0.08 * H);
    ctx.bezierCurveTo(-0.24 * W, -0.03 * H, 0.24 * W, -0.03 * H, 0.26 * W, 0.08 * H);
    ctx.bezierCurveTo(0.31 * W, 0.36 * H, 0.29 * W, 0.6 * H, 0.38 * W, 0.8 * H);
    ctx.bezierCurveTo(0.45 * W, 0.92 * H, 0.5 * W, 0.95 * H, 0.5 * W, H);
    ctx.quadraticCurveTo(0, H + 0.06 * W, -0.5 * W, H);
    ctx.bezierCurveTo(-0.5 * W, 0.95 * H, -0.45 * W, 0.92 * H, -0.38 * W, 0.8 * H);
    ctx.bezierCurveTo(-0.29 * W, 0.6 * H, -0.31 * W, 0.36 * H, -0.26 * W, 0.08 * H);
    ctx.closePath();
  }
  function drawBell(ctx, W, H, glow) {
    /* 口の中（暗い） */
    ctx.beginPath(); ctx.ellipse(0, H, 0.5 * W, 0.08 * W, 0, 0, TAU); ctx.fillStyle = C([0.08, 0.06, 0.04]); ctx.fill();
    bellPath(ctx, W, H);
    var k = 1 + glow * 0.5;
    var gr = ctx.createLinearGradient(-0.5 * W, 0, 0.5 * W, 0);
    gr.addColorStop(0, C([0.42, 0.32, 0.18], k)); gr.addColorStop(0.22, C([0.95, 0.78, 0.45], k)); gr.addColorStop(0.4, C([0.62, 0.45, 0.22], k));
    gr.addColorStop(0.75, C([0.34, 0.24, 0.12], k)); gr.addColorStop(1, C([0.5, 0.4, 0.26], k));
    ctx.fillStyle = gr; ctx.fill();
    /* 帯の飾り */
    ctx.strokeStyle = C([0.3, 0.2, 0.1], k); ctx.lineWidth = 0.012 * W / 0.5;
    ctx.beginPath(); ctx.moveTo(-0.27 * W, 0.2 * H); ctx.quadraticCurveTo(0, 0.24 * H, 0.27 * W, 0.2 * H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.44 * W, 0.88 * H); ctx.quadraticCurveTo(0, 0.93 * H, 0.44 * W, 0.88 * H); ctx.stroke();
    /* 緑青のうすいしみ */
    ctx.fillStyle = CA([0.35, 0.6, 0.5], 0.18);
    ctx.beginPath(); ctx.ellipse(0.1 * W, 0.5 * H, 0.12 * W, 0.25 * H, 0, 0, TAU); ctx.fill();
    /* 頭の金具 */
    ctx.fillStyle = C([0.3, 0.22, 0.12], k);
    ctx.fillRect(-0.08 * W, -0.06 * H, 0.16 * W, 0.08 * H);
  }
  /* 大きな鐘：振れる。小さな鐘：槌でたたく */
  var NOTEBELLS = [
    { x: -2.06, h: 17.62, W: 0.36, H: 0.38 }, { x: -2.27, h: 17.06, W: 0.27, H: 0.29 }, { x: -1.85, h: 17.06, W: 0.25, H: 0.27 },
    { x: 2.06, h: 17.62, W: 0.32, H: 0.34 }, { x: 1.85, h: 17.06, W: 0.24, H: 0.26 }, { x: 2.27, h: 17.06, W: 0.22, H: 0.24 }
  ];
  F.NOTEBELLS = NOTEBELLS;
  F.drawBells = function (ctx, st, lamps) {
    cur = tintB;
    var BC = G.bctr, BS = G.bside, i;
    /* 大きな鐘 */
    ctx.save(); ctx.beginPath(); T.archPath(ctx, 0, G.belfry.sill, BC.spring, BC.hw); ctx.clip();
    var piv = -17.98, ang = st.bigAng;
    ctx.save(); ctx.translate(0, piv); ctx.rotate(ang);
    /* 舌（振り子）：少し遅れてゆれる */
    ctx.save(); ctx.translate(0, 0.12); ctx.rotate(st.clapAng - ang);
    ctx.strokeStyle = C([0.18, 0.16, 0.15]); ctx.lineWidth = 0.035;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 0.86); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0.9, 0.065, 0, TAU); ctx.fillStyle = C([0.22, 0.2, 0.18]); ctx.fill();
    ctx.restore();
    /* 木のくびき */
    ctx.fillStyle = C([0.32, 0.22, 0.13]); ctx.fillRect(-0.42, -0.12, 0.84, 0.16);
    ctx.fillStyle = C([0.2, 0.14, 0.08]); ctx.fillRect(-0.42, 0.02, 0.84, 0.03);
    ctx.save(); ctx.translate(0, 0.04);
    drawBell(ctx, 1.02, 0.98, st.bigGlow);
    ctx.restore();
    ctx.restore();
    /* 軸受け */
    ctx.fillStyle = C([0.15, 0.13, 0.12]); ctx.beginPath(); ctx.arc(0, piv, 0.06, 0, TAU); ctx.fill();
    ctx.restore();
    /* 小さな鐘（音階） */
    for (i = 0; i < NOTEBELLS.length; i++) {
      var nb = NOTEBELLS[i], age = st.bellAge[i], amp = age < 3 ? Math.exp(-age * 2.2) : 0;
      var wob = amp * 0.12 * Math.sin(age * 26), xc = nb.x < 0 ? -BS.x : BS.x;
      ctx.save(); ctx.beginPath(); T.archPath(ctx, xc, G.belfry.sill, BS.spring, BS.hw + 0.05); ctx.clip();
      ctx.fillStyle = C([0.15, 0.12, 0.1]); ctx.fillRect(nb.x - 0.015, -nb.h - 0.16, 0.03, 0.16);
      ctx.save(); ctx.translate(nb.x, -nb.h); ctx.rotate(wob);
      drawBell(ctx, nb.W, nb.H, amp * 1.4);
      ctx.restore();
      /* 槌（外側から内へたたく） */
      var side = (nb.x < xc - 0.05) ? -1 : (nb.x > xc + 0.05) ? 1 : (nb.x < 0 ? -1 : 1);
      var hit = age < 0.25 ? Math.sin(Math.min(1, age / 0.25) * PI) : 0;
      var hx = nb.x + side * (nb.W * 0.5 + 0.06), hy = -nb.h - nb.H * 0.85;
      ctx.save(); ctx.translate(hx + side * 0.02, hy - 0.18); ctx.rotate(side * (0.35 - hit * 0.35));
      ctx.fillStyle = C([0.2, 0.18, 0.16]); ctx.fillRect(-0.01, 0, 0.02, 0.2);
      ctx.beginPath(); ctx.arc(0, 0.2, 0.035, 0, TAU); ctx.fillStyle = C([0.35, 0.32, 0.3]); ctx.fill();
      ctx.restore();
      ctx.restore();
      /* 鳴った瞬間のきらめき */
      if (amp > 0.05) {
        ctx.globalCompositeOperation = 'lighter';
        var gx = nb.x, gy = -nb.h + nb.H * 0.5;
        var lg = ctx.createRadialGradient(gx, gy, 0, gx, gy, nb.W * 1.3);
        lg.addColorStop(0, 'rgba(255,220,140,' + (0.45 * amp).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,200,120,0)');
        ctx.fillStyle = lg; ctx.fillRect(gx - nb.W * 1.3, gy - nb.W * 1.3, nb.W * 2.6, nb.W * 2.6);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    if (st.bigGlow > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      var lg2 = ctx.createRadialGradient(0, -17.4, 0, 0, -17.4, 1.4);
      lg2.addColorStop(0, 'rgba(255,215,140,' + (0.35 * st.bigGlow).toFixed(3) + ')'); lg2.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = lg2; ctx.fillRect(-1.4, -18.8, 2.8, 2.8);
      ctx.globalCompositeOperation = 'source-over';
    }
  };

  /* ================= 全体 ================= */
  F.setLight = function (P, lamps) {
    tintAt(P, 13.6, lamps, [0.42, 0.33, 0.2], tint);
    tintAt(P, 17.4, lamps, [0.3, 0.24, 0.15], tintB);
    tintAt(P, 9.5, lamps, [0.2, 0.16, 0.1], tintC);
  };
  F.tintStage = function () { return tint; };
  F.useTint = function (which) { cur = which === 'b' ? tintB : which === 'c' ? tintC : tint; };
  F.C = function (c, k) { return C(c, k); };
})(window);
