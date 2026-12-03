/* からくり時計台 — 時計台の本体（起動時に絵を焼く）と、時計の針・歯車・扉・鐘の動く部分。
   座標：x は右、h は地面からの高さ（上）、z は正面の壁から手前へ（メートル）。
   焼くときも画面に描くときも「1メートル = 1」で、上下だけ反転（-h）して描く。 */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, TX = KT.tex, L = KT.L;
  var T = KT.tower = {};
  var PI = Math.PI, TAU = PI * 2;

  /* ---------- 形の寸法（メートル） ---------- */
  var G = T.G = {
    X0: -5, X1: 5, H0: -0.6, H1: 26,
    plinth: { h0: 0, h1: 0.5, hw: 4.3 },
    base: { h0: 0.5, h1: 4.3, hw: 3.9 },
    door: { hw: 1.0, h0: 0.5, spring: 2.55 },
    sc1: { h0: 4.3, h1: 4.62, hw: 4.08, p: 0.3 },
    shaft: { h0: 4.62, h1: 12.2, hw: 3.4 },
    gearWin: { x: 0, h: 5.85, r: 0.66, rf: 0.92 },
    clock: { x: 0, h: 9.5, r: 1.9, rb: 2.07, hw: 2.42 },
    c1: { h0: 12.2, h1: 12.78, hw: 3.82, p: 0.45 },
    stage: { h0: 12.78, h1: 15.75, hw: 3.6, floor: 12.85 },
    ctr: { hw: 0.9, spring: 14.55 },
    side: { x: 2.4, hw: 0.55, spring: 14.2 },
    balc: { depth: 1.38, slab: 0.2, rail: 0.46, hw: 3.95 },
    c2: { h0: 15.75, h1: 16.22, hw: 3.78, p: 0.4 },
    belfry: { h0: 16.22, h1: 19.05, hw: 3.25, sill: 16.48 },
    bctr: { hw: 0.86, spring: 17.92 },
    bside: { x: 2.06, hw: 0.46, spring: 17.72 },
    c3: { h0: 19.05, h1: 19.42, hw: 3.58, p: 0.42 },
    roof: { h0: 19.42, hw: 3.38, neck: 22.5, nhw: 0.6 }
  };

  /* 光：左上・手前から日が当たる */
  var SUN = [1.0, 0.965, 0.9], AMB = [0.54, 0.57, 0.66], BOUNCE = [0.66, 0.60, 0.54];
  var SHADE_MUL = 'rgb(' + [Math.round(AMB[0] / SUN[0] * 255), Math.round(AMB[1] / SUN[1] * 255), Math.round(AMB[2] / SUN[2] * 255)].join(',') + ')';
  T.SHADE_MUL = SHADE_MUL;
  var STONE = [0.82, 0.75, 0.62], STONE2 = [0.79, 0.72, 0.60], STUCCO = [0.88, 0.70, 0.46];
  var GOLD = [1.0, 0.80, 0.40];

  function css(c, k, a) { return U.css(k === undefined ? c : [c[0] * k, c[1] * k, c[2] * k], a); }
  function lit(c, k) { k = k === undefined ? 1 : k; return css([c[0] * SUN[0] * k, c[1] * SUN[1] * k, c[2] * SUN[2] * k]); }
  function shd(c, k) { k = k === undefined ? 1 : k; return css([c[0] * AMB[0] * k, c[1] * AMB[1] * k, c[2] * AMB[2] * k]); }
  function bnc(c, k) { k = k === undefined ? 1 : k; return css([c[0] * BOUNCE[0] * k, c[1] * BOUNCE[1] * k, c[2] * BOUNCE[2] * k]); }
  T.lit = lit; T.shd = shd;

  /* パスの道具（h は上向き） */
  function R(c, x0, h0, x1, h1) { c.rect(x0, -h1, x1 - x0, h1 - h0); }
  function fillR(c, x0, h0, x1, h1, st) { c.fillStyle = st; c.fillRect(x0, -h1, x1 - x0, h1 - h0); }
  /* アーチの開口（下 h0、アーチの始まり spring、半幅 hw） */
  function archPath(c, xc, h0, spring, hw) {
    c.moveTo(xc - hw, -h0); c.lineTo(xc - hw, -spring);
    c.arc(xc, -spring, hw, PI, 0, false);
    c.lineTo(xc + hw, -h0); c.closePath();
  }
  T.archPath = archPath;
  /* 縦のグラデーション（h0 → h1） */
  function vgrad(c, h0, h1, stops) {
    var gr = c.createLinearGradient(0, -h0, 0, -h1);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    return gr;
  }
  function hgrad(c, x0, x1, stops) {
    var gr = c.createLinearGradient(x0, 0, x1, 0);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    return gr;
  }
  /* 金ぱく */
  function goldGrad(c, x0, y0, x1, y1, k) {
    k = k || 1;
    var gr = c.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, css([0.50, 0.33, 0.10], k));
    gr.addColorStop(0.28, css([1.0, 0.88, 0.52], k));
    gr.addColorStop(0.5, css([0.78, 0.56, 0.20], k));
    gr.addColorStop(0.74, css([1.0, 0.92, 0.62], k));
    gr.addColorStop(1, css([0.46, 0.30, 0.09], k));
    return gr;
  }
  T.goldGrad = goldGrad;

  /* 影を乗算でかける */
  function shadowBand(c, x0, x1, hTop, len, a) {
    c.save();
    c.globalCompositeOperation = 'multiply';
    c.globalAlpha = a === undefined ? 1 : a;
    var hb = hTop - len;
    c.fillStyle = vgrad(c, hTop, hb - 0.05, [[0, SHADE_MUL], [len / (len + 0.05) * 0.9, SHADE_MUL], [1, 'rgb(255,255,255)']]);
    c.fillRect(x0, -hTop, x1 - x0, len + 0.05);
    c.restore();
  }

  /* 軒じゃばら（コーニス）：上から 縁・波形・張り出し・軒裏・歯形 */
  function cornice(c, h0, h1, hw, p, col, dent) {
    var H = h1 - h0;
    var a = h1 - H * 0.16, b = a - H * 0.26, d = b - H * 0.30, e = h0 + H * 0.0;
    fillR(c, -hw, a, hw, h1, lit(col, 1.02));
    fillR(c, -hw, a - 0.012, hw, a, shd(col, 0.9));
    c.fillStyle = vgrad(c, a, b, [[0, lit(col, 1.08)], [0.45, lit(col, 0.92)], [1, shd(col, 1.05)]]);
    c.fillRect(-hw, -a, hw * 2, a - b);
    fillR(c, -hw + 0.03, d, hw - 0.03, b, lit(col, 0.98));
    fillR(c, -hw + 0.03, d, hw - 0.03, d + 0.015, shd(col, 1.1));
    /* 軒裏：下から見上げるので少し見える（地面の照り返しで少し明るい） */
    var hw2 = hw - p * 0.55;
    c.fillStyle = vgrad(c, d, e, [[0, bnc(col, 0.95)], [1, bnc(col, 0.75)]]);
    c.fillRect(-hw2, -d, hw2 * 2, d - e);
    if (dent) {
      var n = Math.floor(hw2 * 2 / dent), w = hw2 * 2 / n;
      for (var i = 0; i < n; i++) {
        var x = -hw2 + i * w;
        fillR(c, x + w * 0.18, e, x + w * 0.62, d - 0.01, lit(col, 0.9));
        fillR(c, x + w * 0.62, e, x + w * 0.72, d - 0.01, shd(col, 0.95));
      }
    }
  }

  /* 角の隅石（長短を交互に） */
  function quoins(c, h0, h1, xEdge, dir, pat, s) {
    var hq = 0.42, n = Math.floor((h1 - h0) / hq);
    for (var i = 0; i < n; i++) {
      var w = (i & 1) ? 0.4 : 0.66, hb = h0 + i * hq, ht = hb + hq;
      var x0 = dir < 0 ? xEdge : xEdge - w, x1 = dir < 0 ? xEdge + w : xEdge;
      /* 内側の縁がれんがに落とす影（左の列は右へ、下へ） */
      if (dir < 0) fillR(c, x1, hb - 0.03, x1 + 0.035, ht - 0.02, 'rgba(60,50,55,0.28)');
      fillR(c, x0 + (dir < 0 ? 0.02 : 0), hb - 0.035, x1 + (dir < 0 ? 0.03 : 0), hb, 'rgba(60,50,55,0.22)');
      c.beginPath(); R(c, x0, hb + 0.008, x1, ht - 0.008);
      TX.fillPat(c, pat, (5 + x0) * s - i * 37, (26 - ht) * s);
      fillR(c, x0, ht - 0.008, x1, ht, 'rgba(110,100,90,0.5)');
      fillR(c, x0, ht - 0.03, x1, ht - 0.008, 'rgba(255,248,230,0.18)');
      if (dir > 0) fillR(c, x0, hb, x0 + 0.025, ht, 'rgba(255,248,230,0.22)');
      else fillR(c, x1 - 0.025, hb, x1, ht, 'rgba(70,60,60,0.18)');
    }
  }

  /* 小さな雨だれのすじ（汚れ） */
  function streaks(c, x0, x1, hTop, len, n, seed, a) {
    var r = U.rng(seed);
    c.save(); c.globalCompositeOperation = 'multiply';
    for (var i = 0; i < n; i++) {
      var x = x0 + (x1 - x0) * r(), w = 0.04 + r() * 0.16, l = len * (0.4 + r() * 0.6);
      c.fillStyle = vgrad(c, hTop, hTop - l, [[0, 'rgba(120,110,100,' + (a * (0.5 + r() * 0.5)).toFixed(3) + ')'], [1, 'rgba(120,110,100,0)']]);
      c.fillRect(x, -hTop, w, l);
    }
    c.restore();
  }

  /* ---------- ローマ数字（線で描く。文字のフォントは使わない） ---------- */
  function roman(c, str, hgt) {
    var thick = hgt * 0.15, thin = hgt * 0.06, ws = { I: hgt * 0.19, V: hgt * 0.56, X: hgt * 0.56 }, gap = hgt * 0.06;
    var tot = 0, i;
    for (i = 0; i < str.length; i++) tot += ws[str[i]] + (i ? gap : 0);
    var x = -tot / 2, top = -hgt / 2, bot = hgt / 2, sh = thin * 1.1;
    c.lineCap = 'butt';
    for (i = 0; i < str.length; i++) {
      var ch = str[i], w = ws[ch], xc = x + w / 2;
      if (ch === 'I') {
        c.fillRect(xc - thick / 2, top, thick, hgt);
        c.fillRect(x - gap * 0.3, top, w + gap * 0.6, sh);
        c.fillRect(x - gap * 0.3, bot - sh, w + gap * 0.6, sh);
      } else if (ch === 'V') {
        c.lineWidth = thick; c.beginPath(); c.moveTo(x + thick * 0.55, top + sh * 0.5); c.lineTo(xc, bot); c.stroke();
        c.lineWidth = thin; c.beginPath(); c.moveTo(x + w - thin * 0.5, top + sh * 0.5); c.lineTo(xc, bot); c.stroke();
        c.fillRect(x - gap * 0.3, top, thick * 1.9, sh);
        c.fillRect(x + w - thick * 1.1, top, thick * 1.3, sh);
      } else {
        c.lineWidth = thick; c.beginPath(); c.moveTo(x + thick * 0.5, top + sh * 0.4); c.lineTo(x + w - thick * 0.5, bot - sh * 0.4); c.stroke();
        c.lineWidth = thin; c.beginPath(); c.moveTo(x + w - thin * 0.8, top + sh * 0.4); c.lineTo(x + thin * 0.8, bot - sh * 0.4); c.stroke();
        c.fillRect(x - gap * 0.3, top, thick * 1.8, sh); c.fillRect(x + w - thick * 1.5, top, thick * 1.8, sh);
        c.fillRect(x - gap * 0.3, bot - sh, thick * 1.8, sh); c.fillRect(x + w - thick * 1.5, bot - sh, thick * 1.8, sh);
      }
      x += w + gap;
    }
  }
  var NUMS = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

  /* 文字盤（象牙色のほうろう・ローマ数字・分の目もり） */
  function dial(c) {
    var C = G.clock, cx = C.x, cy = -C.h, R0 = C.r;
    /* 四すみの青いすき間に金の飾り */
    var hw = C.hw;
    c.fillStyle = css([0.10, 0.17, 0.38]);
    c.fillRect(cx - hw + 0.12, cy - hw + 0.12, hw * 2 - 0.24, hw * 2 - 0.24);
    for (var q = 0; q < 4; q++) {
      var sxq = q & 1 ? 1 : -1, syq = q & 2 ? 1 : -1;
      var ox = cx + sxq * (hw - 0.5), oy = cy + syq * (hw - 0.5);
      c.save(); c.translate(ox, oy); c.scale(sxq, syq);
      c.strokeStyle = goldGrad(c, -0.4, -0.4, 0.4, 0.4); c.lineWidth = 0.045; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0.28, 0.06); c.bezierCurveTo(0.16, -0.22, -0.18, -0.22, -0.2, 0.02); c.bezierCurveTo(-0.22, 0.18, -0.02, 0.22, 0.02, 0.08); c.stroke();
      c.beginPath(); c.moveTo(0.06, 0.28); c.bezierCurveTo(-0.22, 0.16, -0.22, -0.18, 0.02, -0.2); c.stroke();
      c.fillStyle = goldGrad(c, -0.1, -0.1, 0.1, 0.1);
      /* 小さな星 */
      c.beginPath();
      for (var k = 0; k < 10; k++) {
        var rr = k & 1 ? 0.03 : 0.085, an = k / 10 * TAU - PI / 2;
        c.lineTo(-0.02 + Math.cos(an) * rr, -0.02 + Math.sin(an) * rr);
      }
      c.closePath(); c.fill();
      c.restore();
    }
    /* 枠のふち（石の額縁） */
    c.lineWidth = 0.12; c.strokeStyle = lit(STONE, 0.98); c.strokeRect(cx - hw + 0.06, cy - hw + 0.06, hw * 2 - 0.12, hw * 2 - 0.12);
    c.lineWidth = 0.025; c.strokeStyle = goldGrad(c, cx - hw, cy - hw, cx + hw, cy + hw);
    c.strokeRect(cx - hw + 0.13, cy - hw + 0.13, hw * 2 - 0.26, hw * 2 - 0.26);
    /* 外の金の縁（ベゼル）：太い輪に光の帯 */
    c.beginPath(); c.arc(cx, cy, C.rb + 0.04, 0, TAU); c.fillStyle = css([0.22, 0.16, 0.08]); c.fill();
    c.beginPath(); c.arc(cx, cy, C.rb, 0, TAU);
    var bg = c.createLinearGradient(cx - C.rb, cy - C.rb, cx + C.rb, cy + C.rb);
    bg.addColorStop(0, css([1.0, 0.9, 0.58])); bg.addColorStop(0.35, css([0.85, 0.63, 0.24])); bg.addColorStop(0.55, css([0.98, 0.84, 0.46]));
    bg.addColorStop(0.8, css([0.55, 0.37, 0.12])); bg.addColorStop(1, css([0.40, 0.26, 0.08]));
    c.fillStyle = bg; c.fill();
    c.beginPath(); c.arc(cx, cy, C.rb - 0.07, 0, TAU); c.lineWidth = 0.02; c.strokeStyle = 'rgba(80,50,10,0.6)'; c.stroke();
    /* ほうろうの面 */
    c.beginPath(); c.arc(cx, cy, R0, 0, TAU);
    var eg = c.createRadialGradient(cx - 0.4, cy - 0.5, 0.2, cx, cy, R0);
    eg.addColorStop(0, css([0.985, 0.965, 0.90])); eg.addColorStop(0.75, css([0.95, 0.92, 0.83])); eg.addColorStop(1, css([0.86, 0.82, 0.72]));
    c.fillStyle = eg; c.fill();
    /* 分の目もり */
    c.strokeStyle = css([0.1, 0.09, 0.08]); c.fillStyle = css([0.1, 0.09, 0.08]);
    c.lineWidth = 0.022;
    c.beginPath(); c.arc(cx, cy, 1.83, 0, TAU); c.stroke();
    c.beginPath(); c.arc(cx, cy, 1.71, 0, TAU); c.stroke();
    c.lineWidth = 0.016;
    for (var m = 0; m < 60; m++) {
      var an2 = m / 60 * TAU, ca = Math.sin(an2), sa = -Math.cos(an2);
      if (m % 5 === 0) {
        c.beginPath(); c.arc(cx + ca * 1.77, cy + sa * 1.77, 0.042, 0, TAU); c.fill();
      } else {
        c.beginPath(); c.moveTo(cx + ca * 1.71, cy + sa * 1.71); c.lineTo(cx + ca * 1.83, cy + sa * 1.83); c.stroke();
      }
    }
    /* ローマ数字（台座を中心に向けて放射状に） */
    for (var hn = 0; hn < 12; hn++) {
      c.save(); c.translate(cx, cy); c.rotate(hn / 12 * TAU); c.translate(0, -1.47);
      roman(c, NUMS[hn], 0.4);
      c.restore();
    }
    c.lineWidth = 0.014;
    c.beginPath(); c.arc(cx, cy, 1.23, 0, TAU); c.stroke();
    /* まんなかの飾り（細い花形） */
    c.strokeStyle = css([0.55, 0.40, 0.18]); c.lineWidth = 0.012;
    for (var p = 0; p < 12; p++) {
      var a1 = p / 12 * TAU;
      c.beginPath(); c.ellipse(cx + Math.sin(a1) * 0.34, cy - Math.cos(a1) * 0.34, 0.07, 0.2, a1, 0, TAU); c.stroke();
    }
    c.beginPath(); c.arc(cx, cy, 0.58, 0, TAU); c.stroke();
    /* 縁の影（左上の縁が文字盤に影を落とす） */
    c.save(); c.beginPath(); c.arc(cx, cy, R0, 0, TAU); c.clip();
    c.globalCompositeOperation = 'multiply';
    c.beginPath(); c.arc(cx, cy, R0 + 0.3, 0, TAU); c.arc(cx + 0.09, cy + 0.11, R0 - 0.02, 0, TAU, true);
    c.fillStyle = SHADE_MUL; c.fill();
    c.restore();
    /* ほうろうのつや（ぼんやり） */
    c.save(); c.beginPath(); c.arc(cx, cy, R0, 0, TAU); c.clip();
    var sg = c.createRadialGradient(cx - 0.9, cy - 1.0, 0.05, cx - 0.9, cy - 1.0, 1.4);
    sg.addColorStop(0, 'rgba(255,255,255,0.20)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sg; c.fillRect(cx - R0, cy - R0, R0 * 2, R0 * 2);
    c.restore();
  }

  /* 壁かけランタン */
  function lantern(c, x, h, dir) {
    c.save(); c.translate(x, -h);
    c.strokeStyle = css([0.10, 0.10, 0.10]); c.lineWidth = 0.04; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-dir * 0.42, -0.25); c.quadraticCurveTo(-dir * 0.2, -0.36, 0, -0.33); c.stroke();
    c.lineWidth = 0.02;
    c.beginPath(); c.moveTo(-dir * 0.42, -0.05); c.quadraticCurveTo(-dir * 0.3, -0.3, -dir * 0.12, -0.32); c.stroke();
    c.fillStyle = css([0.12, 0.12, 0.12]);
    c.fillRect(-dir * 0.46, -0.32, dir * 0.06, 0.34);
    /* 本体 */
    c.beginPath(); c.moveTo(-0.13, -0.28); c.lineTo(0.13, -0.28); c.lineTo(0.17, -0.22); c.lineTo(-0.17, -0.22); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-0.03, -0.36); c.lineTo(0.03, -0.36); c.lineTo(0.05, -0.28); c.lineTo(-0.05, -0.28); c.fill();
    c.beginPath(); c.moveTo(-0.15, -0.22); c.lineTo(0.15, -0.22); c.lineTo(0.11, 0.12); c.lineTo(-0.11, 0.12); c.closePath();
    var gg = c.createLinearGradient(-0.15, 0, 0.15, 0);
    gg.addColorStop(0, 'rgb(210,222,230)'); gg.addColorStop(0.35, 'rgb(150,162,172)'); gg.addColorStop(1, 'rgb(90,98,110)');
    c.fillStyle = gg; c.fill();
    c.strokeStyle = css([0.1, 0.1, 0.1]); c.lineWidth = 0.022; c.stroke();
    c.beginPath(); c.moveTo(0, -0.22); c.lineTo(0, 0.12); c.stroke();
    c.fillStyle = css([0.12, 0.12, 0.12]);
    c.beginPath(); c.moveTo(-0.12, 0.12); c.lineTo(0.12, 0.12); c.lineTo(0.05, 0.2); c.lineTo(-0.05, 0.2); c.fill();
    c.restore();
  }

  /* 屋根の幅（高さ → 半幅） */
  function roofHW(h) {
    var R = G.roof, u = U.clamp((h - R.h0) / (R.neck - R.h0), 0, 1);
    var f = (1 - u) * (1 - u) * (1 + 2.1 * u);
    return R.nhw + (R.hw - R.nhw) * f;
  }
  function onionHW(h) {
    var u = U.clamp((h - 23.58) / (24.72 - 23.58), 0, 1);
    return Math.max(0.04, 0.74 * (1 - u) * (1 + 1.45 * u) * (1 - 0.15 * u));
  }

  /* ---------- 本体を焼く ---------- */
  T.bake = function (s) {
    var W = (G.X1 - G.X0) * s, Hh = (G.H1 - G.H0) * s;
    var cv = U.canvas(W, Hh), c = cv.getContext('2d');
    c.setTransform(s, 0, 0, s, -G.X0 * s, G.H1 * s);
    T.s = s;
    var pBrick = c.createPattern(TX.brick(s), 'repeat');
    var pStone = c.createPattern(TX.stone(s, { col: STONE }), 'repeat');
    var pRust = c.createPattern(TX.stone(s, { col: STONE2, rustic: 1, bl: 1.1, bh: 0.54, nx: 6, ny: 7, seed: 51 }), 'repeat');
    var pQuoin = c.createPattern(TX.stone(s, { col: [0.84, 0.79, 0.68], bl: 1.4, bh: 0.42, nx: 3, ny: 6, seed: 61 }), 'repeat');
    var pStucco = c.createPattern(TX.stucco(s, STUCCO), 'repeat');
    var pBel = c.createPattern(TX.stone(s, { col: [0.82, 0.77, 0.66], bl: 0.75, bh: 0.38, nx: 8, ny: 8, seed: 71 }), 'repeat');
    function pat(p, x, h) { TX.fillPat(c, p, (x - G.X0) * s, (G.H1 - h) * s); }

    var B = G.base, S = G.shaft, P = G.plinth, D = G.door;

    /* 台座 */
    c.beginPath(); R(c, -P.hw, P.h0, P.hw, P.h1); c.fillStyle = shd([0.62, 0.60, 0.57], 1.1); c.fill();
    c.beginPath(); R(c, -P.hw, P.h0, P.hw, P.h1 - 0.06); pat(pRust, -P.hw, P.h1);
    c.save(); c.globalCompositeOperation = 'multiply'; fillR(c, -P.hw, P.h0, P.hw, P.h1, 'rgb(170,170,175)'); c.restore();
    fillR(c, -P.hw, P.h1 - 0.06, P.hw, P.h1, lit([0.7, 0.68, 0.64]));
    /* 入口の石段 */
    fillR(c, -1.55, 0, 1.55, 0.18, lit([0.66, 0.64, 0.6], 0.95));
    fillR(c, -1.4, 0.18, 1.4, 0.36, lit([0.68, 0.66, 0.62], 1.0));
    fillR(c, -1.55, 0.16, 1.55, 0.18, 'rgba(40,40,45,0.5)'); fillR(c, -1.4, 0.34, 1.4, 0.36, 'rgba(40,40,45,0.5)');

    /* 1階：粗い切り石 */
    c.beginPath(); R(c, -B.hw, B.h0, B.hw, B.h1); pat(pRust, -B.hw, B.h1);
    /* 入口のアーチ（奥まった木の扉） */
    c.beginPath(); archPath(c, 0, D.h0, D.spring, D.hw + 0.42);
    c.fillStyle = lit(STONE, 0.98); c.fill();
    /* 迫石（くさび形の石の輪） */
    var nv = 13;
    for (var i = 0; i < nv; i++) {
      var a0 = PI + i / nv * PI, a1 = PI + (i + 1) / nv * PI, r0 = D.hw, r1 = D.hw + (i === 6 ? 0.55 : 0.42);
      c.beginPath();
      c.moveTo(Math.cos(a0) * r0, -D.spring + Math.sin(a0) * r0); c.lineTo(Math.cos(a0) * r1, -D.spring + Math.sin(a0) * r1);
      c.lineTo(Math.cos(a1) * r1, -D.spring + Math.sin(a1) * r1); c.lineTo(Math.cos(a1) * r0, -D.spring + Math.sin(a1) * r0); c.closePath();
      c.fillStyle = lit(STONE, i === 6 ? 1.06 : 0.92 + 0.1 * U.hash2(i, 3, 9)); c.fill();
      c.strokeStyle = 'rgba(90,80,70,0.6)'; c.lineWidth = 0.012; c.stroke();
    }
    c.beginPath(); archPath(c, 0, D.h0, D.spring, D.hw); c.fillStyle = css([0.12, 0.09, 0.07]); c.fill();
    /* 扉：木の板・鉄の鋲 */
    c.save(); c.beginPath(); archPath(c, 0, D.h0 + 0.36, D.spring, D.hw - 0.12); c.clip();
    c.fillStyle = hgrad(c, -1, 1, [[0, css([0.30, 0.18, 0.10])], [0.5, css([0.36, 0.22, 0.12])], [1, css([0.24, 0.14, 0.08])]]);
    c.fillRect(-1, -4, 2, 4);
    for (var bx = -0.88; bx < 0.9; bx += 0.16) {
      fillR(c, bx, 0, bx + 0.01, 4, 'rgba(20,10,5,0.55)');
      fillR(c, bx + 0.01, 0, bx + 0.025, 4, 'rgba(255,220,180,0.08)');
    }
    fillR(c, -0.006, 0, 0.006, 4, 'rgba(10,5,0,0.8)');
    for (var hh = 1.0; hh < 3.4; hh += 0.8) {
      fillR(c, -0.9, hh, 0.9, hh + 0.05, css([0.12, 0.11, 0.1]));
      for (var sx2 = -0.8; sx2 < 0.85; sx2 += 0.2) { c.beginPath(); c.arc(sx2, -hh - 0.025, 0.018, 0, TAU); c.fillStyle = css([0.3, 0.28, 0.26]); c.fill(); }
    }
    /* 取っ手 */
    c.strokeStyle = css([0.62, 0.48, 0.22]); c.lineWidth = 0.025;
    c.beginPath(); c.arc(-0.12, -1.55, 0.07, 0, TAU); c.stroke(); c.beginPath(); c.arc(0.12, -1.55, 0.07, 0, TAU); c.stroke();
    /* アーチの上の影と、左の側面の影 */
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = vgrad(c, 3.6, 2.4, [[0, 'rgb(90,100,130)'], [1, 'rgb(170,178,198)']]); c.fillRect(-1, -3.6, 2, 1.2);
    c.fillStyle = hgrad(c, -0.9, -0.5, [[0, 'rgb(110,118,150)'], [1, 'rgb(255,255,255)']]); c.fillRect(-1, -3.6, 0.5, 3.2);
    c.restore();
    /* 扉の脇の石の側面（奥行き）：左は影、右は日なた */
    c.fillStyle = shd(STONE, 0.95); c.beginPath(); c.moveTo(-D.hw, -D.h0); c.lineTo(-D.hw, -D.spring); c.lineTo(-D.hw + 0.12, -D.spring); c.lineTo(-D.hw + 0.12, -D.h0 - 0.36); c.closePath(); c.fill();
    c.fillStyle = lit(STONE, 0.9); c.beginPath(); c.moveTo(D.hw, -D.h0); c.lineTo(D.hw, -D.spring); c.lineTo(D.hw - 0.12, -D.spring); c.lineTo(D.hw - 0.12, -D.h0 - 0.36); c.closePath(); c.fill();
    lantern(c, -2.2, 2.75, -1); lantern(c, 2.2, 2.75, 1);
    streaks(c, -B.hw, B.hw, B.h1 - 0.02, 1.2, 26, 5, 0.18);
    /* 地面ぎわの汚れ */
    c.save(); c.globalCompositeOperation = 'multiply';
    c.fillStyle = vgrad(c, B.h0, B.h0 + 0.9, [[0, 'rgb(150,145,140)'], [1, 'rgb(255,255,255)']]); c.fillRect(-B.hw, -B.h0 - 0.9, B.hw * 2, 0.9);
    c.restore();

    /* 胴：れんがと隅石 */
    c.beginPath(); R(c, -S.hw, S.h0, S.hw, S.h1); pat(pBrick, -S.hw, S.h1);
    quoins(c, S.h0, S.h1, -S.hw, -1, pQuoin, s);
    quoins(c, S.h0, S.h1, S.hw, 1, pQuoin, s);
    /* 胴の左右の縁：わずかな陰影（右側はやや暗く） */
    c.save(); c.globalCompositeOperation = 'multiply';
    c.fillStyle = hgrad(c, -S.hw, S.hw, [[0, 'rgb(255,255,255)'], [0.7, 'rgb(250,248,246)'], [1, 'rgb(225,224,230)']]);
    c.fillRect(-S.hw, -S.h1, S.hw * 2, S.h1 - S.h0);
    c.restore();
    /* 歯車の丸窓 */
    var GW = G.gearWin;
    c.beginPath(); c.arc(GW.x, -GW.h, GW.rf, 0, TAU); c.fillStyle = lit(STONE, 0.98); c.fill();
    c.beginPath(); c.arc(GW.x, -GW.h, GW.rf, 0, TAU); c.lineWidth = 0.02; c.strokeStyle = 'rgba(80,70,60,0.6)'; c.stroke();
    for (var kq = 0; kq < 4; kq++) {
      c.save(); c.translate(GW.x, -GW.h); c.rotate(kq * PI / 2);
      c.beginPath(); c.moveTo(-0.11, -GW.rf - 0.05); c.lineTo(0.11, -GW.rf - 0.05); c.lineTo(0.08, -GW.r + 0.02); c.lineTo(-0.08, -GW.r + 0.02); c.closePath();
      c.fillStyle = lit(STONE, 1.04); c.fill(); c.strokeStyle = 'rgba(80,70,60,0.5)'; c.lineWidth = 0.012; c.stroke();
      c.restore();
    }
    c.beginPath(); c.arc(GW.x, -GW.h, GW.r + 0.04, 0, TAU); c.fillStyle = css([0.2, 0.17, 0.14]); c.fill();
    c.beginPath(); c.arc(GW.x, -GW.h, GW.r, 0, TAU);
    var ig = c.createRadialGradient(GW.x + 0.1, -GW.h + 0.1, 0.05, GW.x, -GW.h, GW.r);
    ig.addColorStop(0, css([0.20, 0.15, 0.10])); ig.addColorStop(1, css([0.07, 0.05, 0.04]));
    c.fillStyle = ig; c.fill();
    streaks(c, -0.5, 0.5, GW.h - GW.rf, 0.9, 6, 17, 0.12);
    /* 時計の額と文字盤 */
    var C = G.clock;
    c.beginPath(); R(c, -C.hw - 0.08, C.h - C.hw - 0.08, C.hw + 0.08, C.h + C.hw + 0.08); pat(pStone, -C.hw, C.h + C.hw);
    c.save(); c.translate(0, 0); dial(c); c.restore();
    fillR(c, -C.hw - 0.08, C.h + C.hw + 0.02, C.hw + 0.08, C.h + C.hw + 0.08, lit(STONE, 1.05));
    shadowBand(c, -C.hw - 0.08, C.hw + 0.08, C.h - C.hw - 0.08, 0.07, 0.8);
    streaks(c, -C.hw, C.hw, C.h - C.hw - 0.08, 1.0, 14, 23, 0.16);
    /* 胴の下の水平な帯 */
    cornice(c, G.sc1.h0, G.sc1.h1, G.sc1.hw, G.sc1.p, STONE, 0);

    /* 2階の下のコーニス */
    var c1 = G.c1;
    shadowBand(c, -S.hw, S.hw, c1.h0, 0.34, 1);
    cornice(c, c1.h0, c1.h1, c1.hw, c1.p, STONE, 0.22);
    /* バルコニーの床が落とす影（左上からの光で、右下へずれる） */
    c.save(); c.globalCompositeOperation = 'multiply';
    var bx0 = -G.balc.hw + G.balc.depth * 0.64, bt = G.stage.floor - G.balc.slab, bb = bt - G.balc.depth * 0.8;
    c.fillStyle = vgrad(c, bt, bb - 0.08, [[0, SHADE_MUL], [0.88, SHADE_MUL], [1, 'rgb(255,255,255)']]);
    c.beginPath(); c.rect(-c1.hw, -c1.h1, c1.hw * 2, (c1.h1 - c1.h0) * 0.42); c.rect(-c1.hw + c1.p, -c1.h1, (c1.hw - c1.p) * 2, c1.h1 - c1.h0); c.rect(-G.shaft.hw, -c1.h0, G.shaft.hw * 2, c1.h0 - bb + 0.2); c.clip();
    c.beginPath(); c.moveTo(bx0, -bt); c.lineTo(c1.hw, -bt); c.lineTo(c1.hw, -(bb - 0.08)); c.lineTo(bx0 + 0.35, -(bb - 0.08)); c.closePath();
    c.globalAlpha = 0.7; c.fill();
    c.restore();

    /* からくり舞台の階（しっくいの壁・石の柱） */
    var ST = G.stage, CT = G.ctr, SD = G.side;
    c.beginPath(); R(c, -ST.hw, ST.h0, ST.hw, ST.h1); pat(pStucco, -ST.hw, ST.h1);
    /* 柱（端と、開口のあいだ） */
    var pil = [[-ST.hw, -ST.hw + 0.5], [ST.hw - 0.5, ST.hw], [-1.52, -1.12], [1.12, 1.52]];
    for (i = 0; i < pil.length; i++) {
      c.beginPath(); R(c, pil[i][0], ST.h0, pil[i][1], ST.h1); pat(pStone, pil[i][0], ST.h1);
      fillR(c, pil[i][1] - 0.035, ST.h0, pil[i][1], ST.h1, 'rgba(60,55,70,0.35)');
      fillR(c, pil[i][0], ST.h0, pil[i][0] + 0.03, ST.h1, 'rgba(255,248,230,0.35)');
    }
    /* 開口の中（暗い舞台裏。赤い布と金の縁） */
    function stageHole(xc, hw, spring) {
      c.save(); c.beginPath(); archPath(c, xc, ST.floor, spring, hw); c.clip();
      c.fillStyle = vgrad(c, ST.floor, spring + hw, [[0, css([0.10, 0.05, 0.04])], [0.5, css([0.05, 0.03, 0.03])], [1, css([0.03, 0.02, 0.02])]]);
      c.fillRect(xc - hw, -spring - hw, hw * 2, spring + hw - ST.floor);
      /* 奥の幕（暗い赤、ひだ） */
      for (var fx = xc - hw * 0.8; fx < xc + hw * 0.8; fx += 0.12) {
        c.fillStyle = 'rgba(90,15,20,0.35)'; c.fillRect(fx, -spring - hw * 0.4, 0.05, spring + hw * 0.4 - ST.floor - 0.1);
      }
      /* 奥の床（ほんのり明るい） */
      c.fillStyle = vgrad(c, ST.floor, ST.floor + 0.35, [[0, 'rgba(120,80,50,0.5)'], [1, 'rgba(120,80,50,0)']]);
      c.fillRect(xc - hw, -ST.floor - 0.35, hw * 2, 0.35);
      /* 側面（壁の厚み）：左は影、右は少し明るい、上の影 */
      c.fillStyle = shd(STUCCO, 0.7); c.fillRect(xc - hw, -spring - hw, 0.13, spring + hw - ST.floor);
      c.fillStyle = lit(STUCCO, 0.55); c.fillRect(xc + hw - 0.1, -spring - hw, 0.1, spring + hw - ST.floor);
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = vgrad(c, spring + hw, spring - 0.3, [[0, 'rgb(80,80,100)'], [1, 'rgb(255,255,255)']]);
      c.fillRect(xc - hw, -spring - hw, hw * 2, hw + 0.3);
      c.restore();
      /* 石の額縁と要石 */
      c.beginPath(); c.moveTo(xc - hw - 0.14, -ST.floor); c.lineTo(xc - hw - 0.14, -spring); c.arc(xc, -spring, hw + 0.14, PI, 0, false);
      c.lineTo(xc + hw + 0.14, -ST.floor); c.lineTo(xc + hw, -ST.floor); c.lineTo(xc + hw, -spring); c.arc(xc, -spring, hw, 0, PI, true); c.lineTo(xc - hw, -ST.floor); c.closePath();
      c.fillStyle = lit(STONE, 1.0); c.fill(); c.strokeStyle = 'rgba(90,80,70,0.5)'; c.lineWidth = 0.012; c.stroke();
      c.beginPath(); c.moveTo(xc - 0.11, -spring - hw - 0.2); c.lineTo(xc + 0.11, -spring - hw - 0.2); c.lineTo(xc + 0.08, -spring - hw + 0.02); c.lineTo(xc - 0.08, -spring - hw + 0.02); c.closePath();
      c.fillStyle = lit(STONE, 1.08); c.fill(); c.stroke();
      /* 額縁の内側の金の細い線 */
      c.beginPath(); c.moveTo(xc - hw - 0.03, -ST.floor); c.lineTo(xc - hw - 0.03, -spring); c.arc(xc, -spring, hw + 0.03, PI, 0, false); c.lineTo(xc + hw + 0.03, -ST.floor);
      c.strokeStyle = goldGrad(c, xc - hw, -spring - hw, xc + hw, -ST.floor); c.lineWidth = 0.03; c.stroke();
    }
    stageHole(0, CT.hw, CT.spring);
    stageHole(-SD.x, SD.hw, SD.spring);
    stageHole(SD.x, SD.hw, SD.spring);
    /* 太陽と月の飾り（金） */
    function medal(x, h, moon) {
      c.save(); c.translate(x, -h);
      c.beginPath(); c.arc(0, 0, 0.27, 0, TAU); c.fillStyle = css([0.10, 0.17, 0.38]); c.fill();
      c.lineWidth = 0.03; c.strokeStyle = goldGrad(c, -0.3, -0.3, 0.3, 0.3); c.stroke();
      c.fillStyle = goldGrad(c, -0.2, -0.2, 0.2, 0.2);
      if (!moon) {
        c.beginPath();
        for (var k2 = 0; k2 < 24; k2++) { var rr = k2 & 1 ? 0.12 : 0.21, an = k2 / 24 * TAU; c.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); }
        c.closePath(); c.fill();
        c.beginPath(); c.arc(0, 0, 0.1, 0, TAU); c.fillStyle = goldGrad(c, -0.1, -0.1, 0.1, 0.1, 1.05); c.fill();
      } else {
        c.beginPath(); c.arc(0, 0, 0.18, 0, TAU); c.arc(0.08, -0.05, 0.15, 0, TAU, true); c.fill('evenodd');
        for (var k3 = 0; k3 < 3; k3++) { c.beginPath(); c.arc(0.06 + k3 * 0.05, 0.1 - k3 * 0.09, 0.016, 0, TAU); c.fill(); }
      }
      c.restore();
    }
    medal(-SD.x, 15.24, false); medal(SD.x, 15.24, true);
    /* 舞台の壁の汚れと、上のコーニスの影 */
    streaks(c, -ST.hw, ST.hw, ST.h1, 0.8, 18, 31, 0.12);

    /* 2階の上のコーニス */
    var c2 = G.c2;
    shadowBand(c, -ST.hw, ST.hw, c2.h0, 0.3, 1);
    cornice(c, c2.h0, c2.h1, c2.hw, c2.p, STONE, 0.18);

    /* 鐘楼 */
    var BF = G.belfry, BC = G.bctr, BS = G.bside;
    c.beginPath(); R(c, -BF.hw, BF.h0, BF.hw, BF.h1); pat(pBel, -BF.hw, BF.h1);
    function bellHole(xc, hw, spring) {
      c.save(); c.beginPath(); archPath(c, xc, BF.sill, spring, hw); c.clip();
      c.fillStyle = vgrad(c, BF.sill, spring + hw, [[0, css([0.10, 0.09, 0.09])], [1, css([0.05, 0.05, 0.06])]]);
      c.fillRect(xc - hw, -spring - hw, hw * 2, spring + hw - BF.sill);
      /* 奥の窓（向こう側の開口。よろい戸のすき間から空がうっすら） */
      c.fillStyle = css([0.26, 0.31, 0.38]);
      c.beginPath(); archPath(c, xc, BF.sill + 0.2, spring - 0.05, hw * 0.62); c.fill();
      for (var lv = BF.sill + 0.28; lv < spring + hw * 0.5; lv += 0.13) {
        c.fillStyle = css([0.09, 0.08, 0.08]); c.fillRect(xc - hw, -lv - 0.075, hw * 2, 0.075);
      }
      /* 鐘をつるす木組み */
      c.fillStyle = css([0.22, 0.15, 0.10]);
      c.fillRect(xc - hw, -spring + 0.02, hw * 2, 0.1);
      c.save(); c.lineWidth = 0.07; c.strokeStyle = css([0.18, 0.12, 0.08]);
      c.beginPath(); c.moveTo(xc - hw, -BF.sill - 0.2); c.lineTo(xc - hw * 0.3, -spring + 0.05); c.moveTo(xc + hw, -BF.sill - 0.2); c.lineTo(xc + hw * 0.3, -spring + 0.05); c.stroke();
      c.restore();
      c.fillStyle = shd(STONE, 0.6); c.fillRect(xc - hw, -spring - hw, 0.12, spring + hw - BF.sill);
      c.fillStyle = lit(STONE, 0.45); c.fillRect(xc + hw - 0.08, -spring - hw, 0.08, spring + hw - BF.sill);
      c.restore();
      c.beginPath(); c.moveTo(xc - hw - 0.12, -BF.sill); c.lineTo(xc - hw - 0.12, -spring); c.arc(xc, -spring, hw + 0.12, PI, 0, false);
      c.lineTo(xc + hw + 0.12, -BF.sill); c.lineTo(xc + hw, -BF.sill); c.lineTo(xc + hw, -spring); c.arc(xc, -spring, hw, 0, PI, true); c.lineTo(xc - hw, -BF.sill); c.closePath();
      c.fillStyle = lit(STONE, 1.03); c.fill(); c.strokeStyle = 'rgba(90,80,70,0.5)'; c.lineWidth = 0.012; c.stroke();
      /* 窓台 */
      fillR(c, xc - hw - 0.2, BF.sill - 0.1, xc + hw + 0.2, BF.sill, lit(STONE, 1.05));
      fillR(c, xc - hw - 0.2, BF.sill - 0.14, xc + hw + 0.2, BF.sill - 0.1, bnc(STONE, 0.9));
    }
    bellHole(0, BC.hw, BC.spring); bellHole(-BS.x, BS.hw, BS.spring); bellHole(BS.x, BS.hw, BS.spring);
    streaks(c, -BF.hw, BF.hw, BF.sill - 0.14, 0.7, 12, 41, 0.14);
    /* 鐘楼の上のコーニス */
    var c3 = G.c3;
    shadowBand(c, -BF.hw, BF.hw, c3.h0, 0.32, 1);
    cornice(c, c3.h0, c3.h1, c3.hw, c3.p, STONE, 0.16);

    /* 銅ぶきの屋根（緑青） */
    roof(c, s);
    /* 全体の光のむら：左上が明るく、下は広場や家なみにさえぎられて少し暗い */
    c.save();
    c.globalCompositeOperation = 'source-atop';
    var lg = c.createLinearGradient(-5, -26, 5, 0);
    lg.addColorStop(0, 'rgba(255,250,235,0.10)'); lg.addColorStop(0.5, 'rgba(255,250,235,0)'); lg.addColorStop(1, 'rgba(40,45,70,0.10)');
    c.fillStyle = lg; c.fillRect(-5, -26, 10, 26.6);
    var bg = c.createLinearGradient(0, 0, 0, -6);
    bg.addColorStop(0, 'rgba(50,50,70,0.16)'); bg.addColorStop(1, 'rgba(50,50,70,0)');
    c.fillStyle = bg; c.fillRect(-5, -6, 10, 6.6);
    c.restore();
    T.day = cv;
    return cv;
  };

  /* 屋根：ふくらんだ兜形 → 小さな塔 → 玉ねぎ形 → 金の玉 → 風見鶏 */
  function roof(c, s) {
    var R0 = G.roof, h, i, n = 48;
    var CU = [0.40, 0.66, 0.58], CU2 = [0.24, 0.44, 0.42];
    function body(h0, h1, fhw) {
      c.beginPath();
      for (i = 0; i <= n; i++) { h = h0 + (h1 - h0) * i / n; c.lineTo(-fhw(h), -h); }
      for (i = n; i >= 0; i--) { h = h0 + (h1 - h0) * i / n; c.lineTo(fhw(h), -h); }
      c.closePath();
    }
    body(R0.h0, R0.neck + 0.02, roofHW);
    c.save(); c.clip();
    /* 左が明るく、右が暗い。上を向いた面は空の光で明るい */
    c.fillStyle = hgrad(c, -R0.hw, R0.hw, [[0, lit(CU, 1.12)], [0.3, lit(CU, 1.0)], [0.55, lit(CU, 0.85)], [0.8, lit(CU2, 0.85)], [1, shd(CU2, 0.9)]]);
    c.fillRect(-R0.hw, -R0.neck - 0.1, R0.hw * 2, R0.neck - R0.h0 + 0.2);
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = vgrad(c, R0.h0, R0.neck, [[0, 'rgb(205,210,215)'], [0.25, 'rgb(255,255,255)'], [1, 'rgb(240,245,245)']]);
    c.fillRect(-R0.hw, -R0.neck - 0.1, R0.hw * 2, R0.neck - R0.h0 + 0.2);
    c.globalCompositeOperation = 'source-over';
    /* 縦のはぎ目（立てはぜ） */
    for (var k = -9; k <= 9; k++) {
      var f = k / 9.6;
      c.beginPath();
      for (i = 0; i <= n; i++) { h = R0.h0 + (R0.neck - R0.h0) * i / n; c.lineTo(f * roofHW(h), -h); }
      c.strokeStyle = 'rgba(30,60,55,0.45)'; c.lineWidth = 0.025; c.stroke();
      c.beginPath();
      for (i = 0; i <= n; i++) { h = R0.h0 + (R0.neck - R0.h0) * i / n; c.lineTo(f * roofHW(h) - 0.025, -h); }
      c.strokeStyle = 'rgba(210,240,225,' + (0.22 * (1 - Math.max(0, f))).toFixed(3) + ')'; c.lineWidth = 0.015; c.stroke();
    }
    /* 緑青のむら（上から流れたすじ） */
    var r = U.rng(77);
    for (i = 0; i < 90; i++) {
      var f2 = r() * 2 - 1, h0 = R0.h0 + 0.1 + r() * 2.6, l = 0.4 + r() * 1.4, w = 0.03 + r() * 0.1;
      var xA = f2 * roofHW(h0 + l), xB = f2 * roofHW(h0);
      var dk = r() < 0.55;
      var sg = c.createLinearGradient(0, -h0 - l, 0, -h0);
      sg.addColorStop(0, dk ? 'rgba(20,55,50,0)' : 'rgba(190,235,215,0)');
      sg.addColorStop(0.5, dk ? 'rgba(20,55,50,0.16)' : 'rgba(190,235,215,0.13)');
      sg.addColorStop(1, dk ? 'rgba(20,55,50,0.0)' : 'rgba(190,235,215,0)');
      c.fillStyle = sg;
      c.beginPath(); c.moveTo(xA - w * 0.5, -h0 - l); c.lineTo(xA + w * 0.5, -h0 - l); c.lineTo(xB + w, -h0); c.lineTo(xB - w, -h0); c.closePath(); c.fill();
    }
    c.restore();
    /* 軒先の縁 */
    fillR(c, -R0.hw - 0.05, R0.h0, R0.hw + 0.05, R0.h0 + 0.1, lit(CU2, 0.9));
    fillR(c, -R0.hw - 0.05, R0.h0, R0.hw + 0.05, R0.h0 + 0.03, 'rgba(20,40,40,0.6)');
    /* 丸い屋根窓（屋根から少し出た銅のかぶと） */
    c.save(); c.translate(0, -20.35);
    c.beginPath(); c.moveTo(-0.6, 0.5); c.bezierCurveTo(-0.62, -0.1, -0.4, -0.5, 0, -0.52); c.bezierCurveTo(0.4, -0.5, 0.62, -0.1, 0.6, 0.5);
    c.quadraticCurveTo(0, 0.38, -0.6, 0.5); c.closePath();
    c.fillStyle = hgrad(c, -0.62, 0.62, [[0, lit(CU, 1.18)], [0.5, lit(CU, 0.98)], [1, shd(CU2, 0.95)]]); c.fill();
    c.strokeStyle = 'rgba(25,55,50,0.5)'; c.lineWidth = 0.02; c.stroke();
    c.beginPath(); c.arc(0, 0.06, 0.34, 0, TAU); c.fillStyle = lit(STONE, 1); c.fill();
    c.beginPath(); c.arc(0, 0.06, 0.26, 0, TAU); c.fillStyle = css([0.14, 0.16, 0.2]); c.fill();
    c.beginPath(); c.arc(-0.05, 0.0, 0.19, PI * 1.05, PI * 1.6); c.strokeStyle = 'rgba(200,220,240,0.35)'; c.lineWidth = 0.03; c.stroke();
    c.fillStyle = css([0.25, 0.25, 0.27]); c.fillRect(-0.012, -0.2, 0.024, 0.52); c.fillRect(-0.26, 0.045, 0.52, 0.024);
    c.restore();
    /* 小さな塔（ランタン） */
    var lh0 = R0.neck, lh1 = 23.42;
    fillR(c, -0.62, lh0, 0.62, lh1, lit(STONE, 0.96));
    for (i = -1; i <= 1; i += 2) {
      c.beginPath(); archPath(c, i * 0.27, lh0 + 0.18, lh1 - 0.35, 0.13); c.fillStyle = css([0.1, 0.1, 0.12]); c.fill();
    }
    fillR(c, -0.62, lh0, -0.5, lh1, 'rgba(255,250,235,0.3)');
    fillR(c, 0.5, lh0, 0.62, lh1, 'rgba(50,50,70,0.3)');
    cornice(c, lh1, lh1 + 0.16, 0.76, 0.1, STONE, 0);
    /* 玉ねぎ形 */
    var oh0 = lh1 + 0.16;
    body(oh0, 24.72, function (hh) { return onionHW(hh - (oh0 - 23.58)); });
    c.save(); c.clip();
    c.fillStyle = hgrad(c, -0.86, 0.86, [[0, lit(CU, 1.15)], [0.35, lit(CU, 1.02)], [0.7, lit(CU2, 0.85)], [1, shd(CU2, 0.85)]]);
    c.fillRect(-1, -25, 2, 25 - oh0 + 0.1);
    for (k = -3; k <= 3; k++) {
      c.beginPath();
      for (i = 0; i <= 24; i++) { h = oh0 + (24.72 - oh0) * i / 24; c.lineTo(k / 3.5 * onionHW(h - (oh0 - 23.58)), -h); }
      c.strokeStyle = 'rgba(30,60,55,0.4)'; c.lineWidth = 0.02; c.stroke();
    }
    c.restore();
    /* 金の棒・玉・風見鶏 */
    c.fillStyle = goldGrad(c, -0.05, 0, 0.05, 0); c.fillRect(-0.035, -25.42, 0.07, 25.42 - 24.6);
    c.beginPath(); c.arc(0, -24.98, 0.17, 0, TAU);
    var bg = c.createRadialGradient(-0.06, -25.05, 0.01, 0, -24.98, 0.17);
    bg.addColorStop(0, 'rgb(255,248,205)'); bg.addColorStop(0.4, 'rgb(236,190,88)'); bg.addColorStop(1, 'rgb(120,78,20)');
    c.fillStyle = bg; c.fill();
    c.save(); c.translate(0, -25.62); c.scale(0.55, 0.55);
    c.fillStyle = goldGrad(c, -0.6, -0.4, 0.6, 0.4);
    c.beginPath();
    c.moveTo(0.42, -0.08); c.quadraticCurveTo(0.5, -0.32, 0.36, -0.4); c.lineTo(0.3, -0.5); c.lineTo(0.27, -0.39);
    c.quadraticCurveTo(0.18, -0.38, 0.2, -0.2); c.quadraticCurveTo(0.1, 0.02, -0.18, 0.0);
    c.quadraticCurveTo(-0.38, -0.25, -0.62, -0.42); c.quadraticCurveTo(-0.58, -0.1, -0.52, 0.02);
    c.quadraticCurveTo(-0.45, 0.25, -0.1, 0.3); c.lineTo(-0.06, 0.4); c.lineTo(0.06, 0.4); c.lineTo(0.08, 0.3);
    c.quadraticCurveTo(0.32, 0.22, 0.42, -0.08); c.closePath(); c.fill();
    c.fillStyle = 'rgb(200,60,40)'; c.beginPath(); c.arc(0.35, -0.33, 0.04, 0, TAU); c.fill();
    c.restore();
    /* 矢 */
    c.fillStyle = goldGrad(c, -0.5, 0, 0.5, 0, 0.95);
    c.fillRect(-0.55, -25.32, 1.1, 0.03);
    c.beginPath(); c.moveTo(0.62, -25.305); c.lineTo(0.48, -25.38); c.lineTo(0.48, -25.23); c.fill();
    c.beginPath(); c.moveTo(-0.56, -25.305); c.lineTo(-0.66, -25.39); c.lineTo(-0.48, -25.39); c.lineTo(-0.46, -25.305); c.lineTo(-0.48, -25.22); c.lineTo(-0.66, -25.22); c.fill();
  }

  /* ---------- 時間帯の変化：乗算した別の絵を作る ---------- */
  /* stops：[[高さ, 色(0..1)], ...]  色をかけ合わせた絵を返す */
  T.tinted = function (src, s, hTop, stops, extra) {
    var c2 = U.canvas(src.width, src.height), x = c2.getContext('2d');
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'multiply';
    var gr = x.createLinearGradient(0, 0, 0, src.height);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(U.clamp((hTop - stops[i][0]) * s / src.height, 0, 1), U.css(stops[i][1]));
    x.fillStyle = gr; x.fillRect(0, 0, src.width, src.height);
    if (extra) extra(x);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(src, 0, 0);
    return c2;
  };
})(window);

/* ---------- 時間帯ごとの絵（夕方・たそがれ・夜の照明）をまとめて作る ---------- */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, T = KT.tower, G = T.G;
  var TAU = Math.PI * 2;
  /* 夕方：上は夕日で金色、下は家なみのかげ。たそがれ：全体に青く暗い */
  T.EVE = [[26, [1.12, 0.86, 0.62]], [17, [1.06, 0.80, 0.60]], [12, [0.86, 0.70, 0.62]], [7, [0.66, 0.58, 0.60]], [0, [0.56, 0.52, 0.58]]];
  T.DUSK = [[26, [0.52, 0.46, 0.58]], [16, [0.40, 0.38, 0.52]], [0, [0.30, 0.30, 0.42]]];
  T.bakeAll = function (s) {
    var day = T.bake(s);
    T.eve = T.tinted(day, s, G.H1, T.EVE);
    T.dusk = T.tinted(day, s, G.H1, T.DUSK);
    /* 照明：下から照らす投光器・文字盤のうしろの明かり・入口のランタン（半分の解像度） */
    var hs = 0.5, lw = Math.round(day.width * hs), lh = Math.round(day.height * hs);
    var lc = U.canvas(lw, lh), x = lc.getContext('2d');
    var map = U.canvas(lw, lh), m = map.getContext('2d');
    var ss = s * hs;
    m.fillStyle = '#000'; m.fillRect(0, 0, lw, lh);
    m.setTransform(ss, 0, 0, ss, -G.X0 * ss, G.H1 * ss);
    m.globalCompositeOperation = 'lighter';
    function blob(xc, h, rx, ry, col, a) {
      m.save(); m.translate(xc, -h); m.scale(rx, ry);
      var gr = m.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, U.css(col, a)); gr.addColorStop(0.5, U.css(col, a * 0.5)); gr.addColorStop(1, U.css(col, 0));
      m.fillStyle = gr; m.beginPath(); m.arc(0, 0, 1, 0, TAU); m.fill(); m.restore();
    }
    var WARM = [1.0, 0.78, 0.5];
    blob(-2.2, 1.0, 3.0, 9.0, WARM, 0.55); blob(2.2, 1.0, 3.0, 9.0, WARM, 0.55);
    blob(0, 4.5, 4.4, 6.0, WARM, 0.35);
    blob(-2.2, 2.75, 1.1, 1.3, [1, 0.8, 0.5], 0.9); blob(2.2, 2.75, 1.1, 1.3, [1, 0.8, 0.5], 0.9);
    blob(0, 13.2, 4.0, 2.6, WARM, 0.55);
    blob(0, 16.4, 3.4, 2.0, WARM, 0.35);
    blob(0, 19.6, 3.6, 1.6, WARM, 0.25);
    /* 文字盤はうしろから光る */
    var C = G.clock;
    m.beginPath(); m.arc(C.x, -C.h, C.r, 0, TAU); m.fillStyle = U.css([1.0, 0.92, 0.72], 0.95); m.fill();
    /* 歯車の窓の中 */
    m.beginPath(); m.arc(G.gearWin.x, -G.gearWin.h, G.gearWin.r, 0, TAU); m.fillStyle = U.css([1, 0.75, 0.45], 0.7); m.fill();
    x.drawImage(day, 0, 0, lw, lh);
    x.globalCompositeOperation = 'multiply';
    x.drawImage(map, 0, 0);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(day, 0, 0, lw, lh);
    /* 文字盤とランタンのガラスは、それ自体が光る */
    x.globalCompositeOperation = 'lighter';
    x.setTransform(ss, 0, 0, ss, -G.X0 * ss, G.H1 * ss);
    x.beginPath(); x.arc(C.x, -C.h, C.r, 0, TAU); x.fillStyle = 'rgba(120,90,40,0.55)'; x.fill();
    for (var i = -1; i <= 1; i += 2) {
      x.beginPath(); x.moveTo(i * 2.2 - 0.15, -2.75 + 0.22); x.lineTo(i * 2.2 + 0.15, -2.75 + 0.22); x.lineTo(i * 2.2 + 0.11, -2.75 - 0.12); x.lineTo(i * 2.2 - 0.11, -2.75 - 0.12); x.closePath();
      x.fillStyle = 'rgba(255,200,120,0.95)'; x.fill();
    }
    T.light = lc;
    return day;
  };

  /* 画面に置く（基準の座標） */
  T.place = function () {
    var L = KT.L;
    return { x: L.sx(G.X0), y: L.sy(G.H1), w: (G.X1 - G.X0) * L.k, h: (G.H1 - G.H0) * L.k };
  };
  T.drawBody = function (ctx, P, lamps) {
    var r = T.place();
    KT.scene.xfade(ctx, { day: T.day, eve: T.eve, dusk: T.dusk }, P, r.x, r.y, r.w, r.h);
    if (lamps > 0.01) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = lamps;
      ctx.drawImage(T.light, r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  };
  /* 時計台の座標（メートル、h 上向き）で描くための変換 */
  T.apply = function (ctx) {
    var L = KT.L;
    KT.cam.apply(ctx);
    ctx.transform(L.k, 0, 0, L.k, L.cx, L.yb);
  };
})(window);
