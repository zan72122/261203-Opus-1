/* 輪転印刷機 — 印刷する絵（文字は使わない）
   絵は「色の面」と「黒い線」で描き、色の面を C・M・Y に、線を K（墨）に分ける（色分解）。
   4色のインキを順に重ねた段階（墨だけ → +藍 → +紅 → +黄）の絵を起動時に作る。
   紙の上で x（流れる向き）＝絵の横、z（奥）＝絵の上。 */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U;
  var A = RP.art = {};
  var TW = A.TW = 224, TH = A.TH = 320;          /* 1ページ（0.7m × 1.0m）のテクスチャ */
  /* インキ（全面に刷ったときに通す光の割合）と紙の色 */
  var INK = A.INK = [
    [0.13, 0.13, 0.15],   /* K 墨 */
    [0.00, 0.66, 0.95],   /* C 藍 */
    [0.96, 0.16, 0.56],   /* M 紅 */
    [1.00, 0.92, 0.05]    /* Y 黄 */
  ];
  var PAPER = A.PAPER = [0.975, 0.972, 0.96];
  A.inkCss = INK.map(function (c) { return U.css(c); });

  /* ---------- 絵の部品 ---------- */
  function circ(c, x, y, r) { c.moveTo(x + r, y); c.arc(x, y, r, 0, U.TAU); }
  function ell(c, x, y, rx, ry, rot) { c.moveTo(x + rx * Math.cos(rot || 0), y + rx * Math.sin(rot || 0)); c.ellipse(x, y, rx, ry, rot || 0, 0, U.TAU); }
  function poly(c, pts) { c.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); }
  /* もこもこの雲 */
  function cloud(c, x, y, s) {
    circ(c, x, y, 52 * s); circ(c, x + 60 * s, y - 22 * s, 62 * s); circ(c, x + 125 * s, y, 50 * s);
    c.moveTo(x - 40 * s, y + 20 * s); c.rect(x - 40 * s, y, 205 * s, 48 * s);
  }
  function cloudOutline(c, x, y, s) {
    c.moveTo(x - 50 * s, y + 46 * s);
    c.arc(x, y, 52 * s, Math.PI * 0.85, Math.PI * 1.62);
    c.arc(x + 60 * s, y - 22 * s, 62 * s, Math.PI * 1.12, Math.PI * 1.88);
    c.arc(x + 125 * s, y, 50 * s, Math.PI * 1.4, Math.PI * 2.2);
    c.lineTo(x - 50 * s, y + 46 * s);
  }
  function star(c, x, y, r, rot) {
    for (var i = 0; i < 10; i++) {
      var a = rot + i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      if (i === 0) c.moveTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); else c.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
    }
    c.closePath();
  }
  function vgrad(c, y0, y1, stops) {
    var gr = c.createLinearGradient(0, y0, 0, y1);
    for (var i = 0; i < stops.length; i += 2) gr.addColorStop(stops[i], stops[i + 1]);
    return gr;
  }

  /* 1つの絵：els は [path(c), 塗り, 線の太さ] の並び。mode='fill' は色の面、'line' は黒い線だけ */
  function paint(c, els, mode) {
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      c.beginPath(); e[0](c);
      if (mode === 'fill') { if (e[1]) { c.fillStyle = typeof e[1] === 'function' ? e[1](c) : e[1]; c.fill('nonzero'); } }
      else if (e[2]) { c.lineWidth = e[2]; c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = '#000'; c.stroke(); }
      if (mode === 'line' && e[3]) { c.fillStyle = '#000'; c.fill(); }   /* 目など、墨でぬる所 */
    }
  }

  var DESIGNS = A.DESIGNS = [];

  /* 1. くじらの海 */
  DESIGNS.push(function () {
    var E = [];
    E.push([function (c) { c.rect(0, 0, 1000, 470); }, function (c) { return vgrad(c, 0, 470, [0, '#5fb7ef', 1, '#d9f1ff']); }]);
    E.push([function (c) { circ(c, 805, 150, 78); }, '#ffcf2e', 7]);
    E.push([function (c) { cloud(c, 150, 150, 1.0); }, '#ffffff', 0]);
    E.push([function (c) { cloudOutline(c, 150, 150, 1.0); }, null, 6]);
    E.push([function (c) { cloud(c, 480, 250, 0.75); }, '#ffffff', 0]);
    E.push([function (c) { cloudOutline(c, 480, 250, 0.75); }, null, 6]);
    E.push([function (c) { c.rect(0, 470, 1000, 530); }, function (c) { return vgrad(c, 470, 1000, [0, '#2a96e0', 1, '#0f5aa6']); }]);
    E.push([function (c) { c.moveTo(0, 470); c.lineTo(1000, 470); }, null, 6]);
    /* 波 */
    E.push([function (c) {
      for (var j = 0; j < 4; j++) for (var i = 0; i < 6; i++) {
        var x = i * 190 + (j % 2) * 95 - 40, y = 560 + j * 120;
        c.moveTo(x, y); c.quadraticCurveTo(x + 45, y - 34, x + 90, y); c.quadraticCurveTo(x + 45, y - 14, x, y);
      }
    }, '#8fd6ff', 0]);
    /* ヨット */
    E.push([function (c) { poly(c, [760, 455, 905, 455, 880, 488, 785, 488]); }, '#d9452b', 6]);
    E.push([function (c) { poly(c, [830, 300, 830, 448, 900, 448]); }, '#ffffff', 6]);
    E.push([function (c) { poly(c, [820, 320, 820, 448, 770, 448]); }, '#ff7a3d', 6]);
    /* しお（くじらの潮） */
    E.push([function (c) {
      c.moveTo(395, 520); c.bezierCurveTo(370, 430, 300, 400, 270, 430); c.bezierCurveTo(320, 420, 360, 470, 385, 530);
      c.moveTo(405, 520); c.bezierCurveTo(430, 430, 500, 400, 530, 430); c.bezierCurveTo(480, 420, 440, 470, 415, 530);
      circ(c, 262, 440, 16); circ(c, 540, 440, 16); circ(c, 300, 470, 11); circ(c, 505, 470, 11);
    }, '#c9f0ff', 6]);
    /* くじら */
    var whale = function (c) {
      c.moveTo(150, 720);
      c.bezierCurveTo(160, 580, 330, 520, 470, 540);
      c.bezierCurveTo(640, 560, 720, 640, 760, 700);
      c.bezierCurveTo(800, 690, 850, 620, 905, 600);
      c.bezierCurveTo(890, 660, 880, 690, 915, 760);
      c.bezierCurveTo(860, 750, 820, 740, 775, 760);
      c.bezierCurveTo(700, 850, 500, 880, 330, 860);
      c.bezierCurveTo(220, 845, 150, 800, 150, 720);
      c.closePath();
    };
    E.push([whale, '#3c6dc4', 7]);
    E.push([function (c) {
      c.moveTo(175, 770); c.bezierCurveTo(260, 850, 520, 870, 690, 800); c.bezierCurveTo(560, 820, 330, 815, 175, 770); c.closePath();
    }, '#d8ecfb', 5]);
    E.push([function (c) { for (var i = 0; i < 4; i++) { c.moveTo(250 + i * 90, 805 + i * 6); c.lineTo(300 + i * 90, 815 + i * 6); } }, null, 4]);
    E.push([function (c) { poly(c, [420, 790, 520, 800, 470, 870]); }, '#2f5aa8', 6]);
    E.push([function (c) { circ(c, 260, 690, 20); }, '#ffffff', 5]);
    E.push([function (c) { circ(c, 265, 693, 10); }, '#111', 0, true]);
    E.push([function (c) { c.moveTo(175, 745); c.quadraticCurveTo(220, 770, 270, 752); }, null, 6]);
    E.push([function (c) { circ(c, 225, 730, 14); }, '#ff9fb4', 0]);
    return E;
  });

  /* 2. ひまわり畑 */
  DESIGNS.push(function () {
    var E = [];
    E.push([function (c) { c.rect(0, 0, 1000, 600); }, function (c) { return vgrad(c, 0, 600, [0, '#4fb0f0', 1, '#d6f0ff']); }]);
    E.push([function (c) { cloud(c, 620, 120, 0.9); }, '#ffffff', 0]);
    E.push([function (c) { cloudOutline(c, 620, 120, 0.9); }, null, 6]);
    E.push([function (c) { cloud(c, 120, 230, 0.6); }, '#ffffff', 0]);
    E.push([function (c) { cloudOutline(c, 120, 230, 0.6); }, null, 5]);
    E.push([function (c) { c.moveTo(0, 520); c.quadraticCurveTo(250, 400, 520, 500); c.quadraticCurveTo(780, 420, 1000, 490); c.lineTo(1000, 1000); c.lineTo(0, 1000); c.closePath(); }, '#7fc15a', 6]);
    E.push([function (c) { c.moveTo(0, 640); c.quadraticCurveTo(300, 560, 600, 630); c.quadraticCurveTo(820, 680, 1000, 610); c.lineTo(1000, 1000); c.lineTo(0, 1000); c.closePath(); }, '#4f9e36', 6]);
    var flowers = [[150, 560, 70], [420, 520, 92], [720, 560, 78], [880, 700, 110], [280, 760, 120], [600, 800, 130]];
    for (var i = 0; i < flowers.length; i++) (function (f) {
      var x = f[0], y = f[1], r = f[2];
      E.push([function (c) { c.rect(x - r * 0.08, y, r * 0.16, 1000 - y); }, '#2f8a2a', 5]);
      E.push([function (c) { ell(c, x + r * 0.45, y + r * 1.5, r * 0.45, r * 0.2, -0.5); ell(c, x - r * 0.45, y + r * 2.1, r * 0.45, r * 0.2, 0.5); }, '#3fa236', 5]);
      E.push([function (c) { for (var k = 0; k < 12; k++) { var a = k / 12 * U.TAU; ell(c, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.42, r * 0.18, a); } }, '#ffd21a', 5]);
      E.push([function (c) { circ(c, x, y, r * 0.42); }, '#8a521d', 6]);
      E.push([function (c) { for (var k = 0; k < 7; k++) { var a = k / 7 * U.TAU; circ(c, x + Math.cos(a) * r * 0.22, y + Math.sin(a) * r * 0.22, r * 0.05); } }, '#4a2a10', 0, true]);
    })(flowers[i]);
    return E;
  });

  /* 3. ききゅう */
  DESIGNS.push(function () {
    var E = [];
    E.push([function (c) { c.rect(0, 0, 1000, 1000); }, function (c) { return vgrad(c, 0, 800, [0, '#6ec3f2', 0.7, '#cfeefd', 1, '#fff2cf']); }]);
    E.push([function (c) { c.moveTo(0, 760); c.lineTo(170, 560); c.lineTo(300, 680); c.lineTo(470, 500); c.lineTo(650, 700); c.lineTo(800, 580); c.lineTo(1000, 720); c.lineTo(1000, 1000); c.lineTo(0, 1000); c.closePath(); }, '#8a8fd6', 6]);
    E.push([function (c) { poly(c, [470, 500, 520, 560, 490, 550, 455, 575, 430, 545]); poly(c, [170, 560, 205, 600, 175, 595, 145, 615]); }, '#ffffff', 5]);
    E.push([function (c) { c.moveTo(0, 820); c.quadraticCurveTo(300, 720, 600, 820); c.quadraticCurveTo(800, 880, 1000, 800); c.lineTo(1000, 1000); c.lineTo(0, 1000); c.closePath(); }, '#5fb14d', 6]);
    var bl = [[300, 330, 150, ['#ff4a3d', '#ffd31f']], [700, 230, 115, ['#2f7fe0', '#ffffff']], [760, 560, 80, ['#ff7ab8', '#ffe66a']]];
    for (var i = 0; i < bl.length; i++) (function (b) {
      var x = b[0], y = b[1], r = b[2];
      var env = function (c) { c.moveTo(x - r * 0.42, y + r * 1.05); c.bezierCurveTo(x - r * 1.35, y + r * 0.3, x - r * 1.1, y - r * 1.05, x, y - r * 1.02); c.bezierCurveTo(x + r * 1.1, y - r * 1.05, x + r * 1.35, y + r * 0.3, x + r * 0.42, y + r * 1.05); c.closePath(); };
      E.push([env, b[3][0], 0]);
      /* しま */
      E.push([function (c) {
        for (var k = -2; k <= 2; k += 2) {
          var w = r * 0.22, xx = x + k * r * 0.33;
          c.moveTo(xx - w * 0.6, y + r * 1.0); c.bezierCurveTo(xx - w * 1.8, y + r * 0.2, xx - w * 1.4, y - r * 0.8, xx, y - r * 1.02);
          c.bezierCurveTo(xx + w * 1.4, y - r * 0.8, xx + w * 1.8, y + r * 0.2, xx + w * 0.6, y + r * 1.0); c.closePath();
        }
      }, b[3][1], 0]);
      E.push([env, null, 7]);
      E.push([function (c) { c.moveTo(x - r * 0.4, y + r * 1.05); c.lineTo(x - r * 0.18, y + r * 1.45); c.moveTo(x + r * 0.4, y + r * 1.05); c.lineTo(x + r * 0.18, y + r * 1.45); }, null, 4]);
      E.push([function (c) { c.rect(x - r * 0.2, y + r * 1.45, r * 0.4, r * 0.3); }, '#b06a2a', 5]);
    })(bl[i]);
    E.push([function (c) { var bs = [[520, 150], [570, 185], [130, 640]]; for (var i = 0; i < bs.length; i++) { var x = bs[i][0], y = bs[i][1]; c.moveTo(x - 22, y - 10); c.quadraticCurveTo(x - 10, y - 14, x, y); c.quadraticCurveTo(x + 10, y - 14, x + 22, y - 10); } }, null, 5]);
    return E;
  });

  /* 4. にじの丘 */
  DESIGNS.push(function () {
    var E = [];
    E.push([function (c) { c.rect(0, 0, 1000, 1000); }, function (c) { return vgrad(c, 0, 700, [0, '#62bdf2', 1, '#e4f6ff']); }]);
    var rb = ['#ff4b3e', '#ff9a26', '#ffe02a', '#57c24a', '#2f9be8', '#3c5bd6', '#9a5bd8'];
    for (var i = 0; i < rb.length; i++) (function (k) {
      E.push([function (c) { var r0 = 470 - k * 38, r1 = r0 - 38; c.moveTo(500 - r0, 720); c.arc(500, 720, r0, Math.PI, 0); c.lineTo(500 + r1, 720); c.arc(500, 720, r1, 0, Math.PI, true); c.closePath(); }, rb[k], 0]);
    })(i);
    E.push([function (c) { c.moveTo(30, 720); c.arc(500, 720, 470, Math.PI, 0); c.moveTo(234, 720); c.arc(500, 720, 204, Math.PI, 0); }, null, 6]);
    E.push([function (c) { circ(c, 120, 120, 70); }, '#ffd02a', 6]);
    E.push([function (c) { cloud(c, 700, 140, 0.7); }, '#ffffff', 0]);
    E.push([function (c) { cloudOutline(c, 700, 140, 0.7); }, null, 5]);
    E.push([function (c) { c.moveTo(0, 690); c.quadraticCurveTo(260, 560, 520, 690); c.lineTo(520, 1000); c.lineTo(0, 1000); c.closePath(); }, '#6cc04e', 6]);
    E.push([function (c) { c.moveTo(380, 720); c.quadraticCurveTo(700, 560, 1000, 680); c.lineTo(1000, 1000); c.lineTo(380, 1000); c.closePath(); }, '#55ad3c', 6]);
    E.push([function (c) { c.moveTo(0, 860); c.quadraticCurveTo(500, 760, 1000, 870); c.lineTo(1000, 1000); c.lineTo(0, 1000); c.closePath(); }, '#7bd05a', 6]);
    /* いえ */
    E.push([function (c) { c.rect(600, 640, 170, 140); }, '#fff3d8', 6]);
    E.push([function (c) { poly(c, [580, 650, 685, 560, 790, 650]); }, '#e53d36', 6]);
    E.push([function (c) { c.rect(625, 690, 46, 46); }, '#7fd0ff', 5]);
    E.push([function (c) { c.rect(700, 700, 46, 80); }, '#b0662a', 5]);
    /* 木 */
    E.push([function (c) { c.rect(205, 700, 30, 110); }, '#8a5a2b', 5]);
    E.push([function (c) { circ(c, 220, 660, 75); }, '#3f9a35', 6]);
    E.push([function (c) { circ(c, 195, 640, 10); circ(c, 245, 670, 10); circ(c, 215, 690, 10); }, '#ff5a5a', 0]);
    /* 花 */
    E.push([function (c) { var fs = [[90, 900], [330, 880], [470, 930], [860, 905], [950, 950], [150, 960]]; for (var i = 0; i < fs.length; i++) for (var k = 0; k < 5; k++) { var a = k / 5 * U.TAU; circ(c, fs[i][0] + Math.cos(a) * 16, fs[i][1] + Math.sin(a) * 16, 12); } }, '#ff7fb6', 4]);
    E.push([function (c) { var fs = [[90, 900], [330, 880], [470, 930], [860, 905], [950, 950], [150, 960]]; for (var i = 0; i < fs.length; i++) circ(c, fs[i][0], fs[i][1], 9); }, '#ffe02a', 0]);
    return E;
  });

  /* 5. さかなの海 */
  DESIGNS.push(function () {
    var E = [];
    E.push([function (c) { c.rect(0, 0, 1000, 1000); }, function (c) { return vgrad(c, 0, 1000, [0, '#47c7e6', 0.6, '#1b7fc4', 1, '#105c9e']); }]);
    E.push([function (c) { poly(c, [150, 0, 260, 0, 420, 900, 330, 900]); poly(c, [560, 0, 640, 0, 760, 850, 690, 850]); }, 'rgba(255,255,255,0.25)', 0]);
    E.push([function (c) { c.moveTo(0, 860); c.quadraticCurveTo(300, 800, 560, 870); c.quadraticCurveTo(800, 930, 1000, 850); c.lineTo(1000, 1000); c.lineTo(0, 1000); c.closePath(); }, '#f4d891', 6]);
    E.push([function (c) {
      var sw = [[80, 880, 300], [140, 900, 220], [880, 870, 330], [930, 880, 230]];
      for (var i = 0; i < sw.length; i++) { var x = sw[i][0], y = sw[i][1], h = sw[i][2]; c.moveTo(x - 14, y); c.bezierCurveTo(x - 60, y - h * 0.3, x + 40, y - h * 0.6, x - 10, y - h); c.bezierCurveTo(x + 50, y - h * 0.62, x - 30, y - h * 0.3, x + 14, y); c.closePath(); }
    }, '#2fae5e', 5]);
    var fish = [[330, 300, 120, '#ff8a1e', true], [690, 480, 95, '#ffd436', false], [380, 640, 105, '#ff6fae', false], [780, 230, 70, '#ff8a1e', true]];
    for (var i = 0; i < fish.length; i++) (function (f) {
      var x = f[0], y = f[1], s = f[2], dir = (i % 2 ? -1 : 1);
      var body = function (c) { c.moveTo(x + dir * s, y); c.bezierCurveTo(x + dir * s * 0.6, y - s * 0.7, x - dir * s * 0.6, y - s * 0.6, x - dir * s * 0.75, y); c.bezierCurveTo(x - dir * s * 0.6, y + s * 0.6, x + dir * s * 0.6, y + s * 0.7, x + dir * s, y); c.closePath(); };
      E.push([function (c) { poly(c, [x - dir * s * 0.7, y, x - dir * s * 1.35, y - s * 0.5, x - dir * s * 1.25, y, x - dir * s * 1.35, y + s * 0.5]); }, f[3], 6]);
      E.push([body, f[3], 0]);
      if (f[4]) E.push([function (c) { c.rect(x - s * 0.12, y - s * 0.7, s * 0.24, s * 1.4); c.rect(x - dir * s * 0.5 - s * 0.08, y - s * 0.6, s * 0.16, s * 1.2); }, '#ffffff', 0]);
      E.push([body, null, 6]);
      E.push([function (c) { circ(c, x + dir * s * 0.55, y - s * 0.12, s * 0.12); }, '#ffffff', 4]);
      E.push([function (c) { circ(c, x + dir * s * 0.57, y - s * 0.12, s * 0.06); }, '#000', 0, true]);
    })(fish[i]);
    E.push([function (c) { var bb = [[560, 300, 18], [585, 230, 12], [570, 170, 9], [180, 520, 15], [200, 460, 10], [860, 650, 16], [880, 590, 11]]; for (var i = 0; i < bb.length; i++) circ(c, bb[i][0], bb[i][1], bb[i][2]); }, '#d8f6ff', 4]);
    return E;
  });

  /* 6. よぞら */
  DESIGNS.push(function () {
    var E = [];
    E.push([function (c) { c.rect(0, 0, 1000, 1000); }, function (c) { return vgrad(c, 0, 800, [0, '#1a2d78', 1, '#4b6fc6']); }]);
    E.push([function (c) { circ(c, 720, 220, 130); }, '#fff0a8', 7]);
    E.push([function (c) { circ(c, 680, 190, 22); circ(c, 760, 260, 16); circ(c, 700, 290, 12); }, '#f0d886', 0]);
    var st = [[120, 120, 34], [300, 240, 26], [470, 110, 30], [220, 420, 22], [920, 120, 24], [420, 380, 18], [900, 420, 26], [80, 330, 16]];
    E.push([function (c) { for (var i = 0; i < st.length; i++) star(c, st[i][0], st[i][1], st[i][2], i * 0.3); }, '#ffe14a', 5]);
    /* ながれぼし */
    E.push([function (c) { c.moveTo(560, 470); c.lineTo(400, 560); c.lineTo(410, 575); c.closePath(); }, '#fff6c0', 0]);
    E.push([function (c) { star(c, 570, 462, 24, 0.4); }, '#ffe14a', 5]);
    E.push([function (c) { c.moveTo(0, 700); c.quadraticCurveTo(300, 590, 620, 700); c.quadraticCurveTo(820, 760, 1000, 690); c.lineTo(1000, 1000); c.lineTo(0, 1000); c.closePath(); }, '#2b6d4f', 6]);
    E.push([function (c) { c.moveTo(0, 830); c.quadraticCurveTo(500, 740, 1000, 840); c.lineTo(1000, 1000); c.lineTo(0, 1000); c.closePath(); }, '#3d8a5c', 6]);
    E.push([function (c) { c.rect(180, 610, 150, 120); }, '#f6e3c0', 6]);
    E.push([function (c) { poly(c, [160, 620, 255, 535, 350, 620]); }, '#c9473a', 6]);
    E.push([function (c) { c.rect(205, 645, 44, 44); c.rect(270, 645, 40, 44); }, '#ffc93a', 5]);
    E.push([function (c) { c.rect(760, 660, 26, 120); }, '#6b4426', 5]);
    E.push([function (c) { poly(c, [773, 520, 840, 640, 800, 630, 855, 720, 691, 720, 746, 630, 706, 640]); }, '#2f8a4a', 6]);
    return E;
  });

  /* ---------- 色分解と刷りの段階 ---------- */
  function drawDesign(els, w, h, mode) {
    var c = U.canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    if (mode === 'fill') { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
    x.scale(w / 1000, h / 1000);
    paint(x, els, mode);
    return x.getImageData(0, 0, w, h).data;
  }
  /* 色の面 → C,M,Y と線 → K（0..1 の濃さ）。暗い色は少し墨にまわす */
  function separate(els, w, h) {
    var f = drawDesign(els, w, h, 'fill'), l = drawDesign(els, w, h, 'line');
    var n = w * h, S = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    for (var i = 0; i < n; i++) {
      var j = i * 4;
      var c = 1 - f[j] / 255, m = 1 - f[j + 1] / 255, y = 1 - f[j + 2] / 255;
      var kx = Math.max(0, Math.min(c, m, y) - 0.55) * 1.6;
      c -= kx * 0.35; m -= kx * 0.35; y -= kx * 0.35;
      /* 網点の太り（ドットゲイン）の分だけ中間を軽く */
      c = Math.pow(U.sat(c), 1.25); m = Math.pow(U.sat(m), 1.4); y = Math.pow(U.sat(y), 1.1);
      var la = l[j + 3] / 255;
      S[0][i] = 1 - (1 - la) * (1 - U.sat(kx)); S[1][i] = c; S[2][i] = m; S[3][i] = y;
    }
    return S;
  }
  /* 段階 s（0..4）の絵：紙 × 刷ったインキの透過 */
  function compose(S, w, h, stage) {
    var c = U.canvas(w, h), x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data, n = w * h;
    for (var i = 0; i < n; i++) {
      var r = PAPER[0], gg = PAPER[1], b = PAPER[2];
      for (var k = 0; k < stage; k++) {
        var a = S[k][i]; if (a <= 0) continue;
        var T = INK[k];
        r *= 1 - a * (1 - T[0]); gg *= 1 - a * (1 - T[1]); b *= 1 - a * (1 - T[2]);
      }
      var j = i * 4; d[j] = r * 255; d[j + 1] = gg * 255; d[j + 2] = b * 255; d[j + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  /* 1色だけの層（白地に、そのインキの透過）。multiply で重ねる */
  function layer(S, w, h, k) {
    var c = U.canvas(w, h), x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data, n = w * h, T = INK[k];
    for (var i = 0; i < n; i++) {
      var a = S[k][i], j = i * 4;
      d[j] = (1 - a * (1 - T[0])) * 255; d[j + 1] = (1 - a * (1 - T[1])) * 255; d[j + 2] = (1 - a * (1 - T[2])) * 255; d[j + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  /* 流れる向き（横）にぼかす（ページはつながっているので、はしは反対側へまわす） */
  function blurX(src, rad) {
    var w = src.width, h = src.height, x = src.getContext('2d', { willReadFrequently: true }), s = x.getImageData(0, 0, w, h).data;
    var c = U.canvas(w, h), cx = c.getContext('2d'), im = cx.createImageData(w, h), d = im.data;
    var n = rad * 2 + 1;
    for (var y = 0; y < h; y++) {
      var row = y * w * 4, sr = 0, sg = 0, sb = 0, i;
      for (i = -rad; i <= rad; i++) { var j = row + U.wrap(i, w) * 4; sr += s[j]; sg += s[j + 1]; sb += s[j + 2]; }
      for (var xx = 0; xx < w; xx++) {
        var o = row + xx * 4; d[o] = sr / n; d[o + 1] = sg / n; d[o + 2] = sb / n; d[o + 3] = 255;
        var ja = row + U.wrap(xx + rad + 1, w) * 4, jb = row + U.wrap(xx - rad, w) * 4;
        sr += s[ja] - s[jb]; sg += s[ja + 1] - s[jb + 1]; sb += s[ja + 2] - s[jb + 2];
      }
    }
    cx.putImageData(im, 0, 0);
    return c;
  }

  A.BLUR = [0, 4, 12, 34, 90];   /* ぼかしの段階（テクスチャの画素） */

  /* ---------- インキのパレット（4色と、まぜた色） ----------
     インキは「4色の割合」f=[k,c,m,y]（合計1）であらわす。色＝各インキの透過を割合でかけあわせたもの（まぜると暗く・にごる） */
  var PAL = A.PAL = [], palKey = {};
  A.inkId = function (f) {
    var s = f[0] + f[1] + f[2] + f[3]; if (!(s > 0)) return -1;
    var q = [0, 0, 0, 0], key = '';
    for (var k = 0; k < 4; k++) { q[k] = Math.round(f[k] / s * 6); key += q[k]; }
    if (palKey[key] !== undefined) return palKey[key];
    var qs = q[0] + q[1] + q[2] + q[3], col = [1, 1, 1];
    for (k = 0; k < 4; k++) if (q[k]) for (var j = 0; j < 3; j++) col[j] *= Math.pow(INK[k][j] + 0.05, q[k] / qs);
    for (j = 0; j < 3; j++) col[j] = U.clamp(col[j] - 0.05 * (1 - 0.6 * (q[0] / qs)), 0, 1);
    var pure = -1; for (k = 0; k < 4; k++) if (q[k] === qs) pure = k;
    var id = PAL.length;
    PAL.push({ id: id, q: q, col: col, css: U.css(col), pure: pure });
    palKey[key] = id;
    return id;
  };
  for (var pk = 0; pk < 4; pk++) { var ff = [0, 0, 0, 0]; ff[pk] = 1; A.inkId(ff); }   /* 0..3 = 墨・藍・紅・黄 */

  /* ---------- 刷りの記録（1ページ分） ----------
     d: 各ユニットの濃さ（0..1.25）、ink: 各ユニットに入っていたインキ、rot: さかさま、dot: 飛んだインキの水玉（ユニットのビット）、
     reg: 見当ずれ（0..2）、toast: こげ色（0..2）、ramp: 刷りはじめ（損紙）、hit: どこかのユニットを通った */
  A.newRec = function () { return { d: [0, 0, 0, 0], ink: [-1, -1, -1, -1], rot: 0, dot: 0, reg: 0, toast: 0, ramp: false, hit: false, seen: 0 }; };
  A.copyRec = function (r) { return { d: r.d.slice(), ink: r.ink.slice(), rot: r.rot, dot: r.dot, reg: r.reg, toast: r.toast, ramp: r.ramp, hit: r.hit, seen: r.seen || 0 }; };
  A.EMPTY = A.newRec();
  function qd(v) { return Math.max(0, Math.min(10, Math.round(v * 8))); }
  A.recKey = function (r) {
    var k = '';
    for (var u = 0; u < 4; u++) { var q = qd(r.d[u]); k += q ? q + ':' + r.ink[u] + ',' : '0,'; }
    return k + (r.rot ? 'r' : '') + (r.dot ? 'd' + r.dot : '') + (r.reg ? 'g' + r.reg : '') + (r.toast ? 't' + r.toast : '');
  };
  /* 段階どおり（正しい色・ちょうどの濃さ・ほかの変化なし）なら 0..4、ちがえば -1 */
  function stdStage(r) {
    if (r.rot || r.dot || r.reg || r.toast) return -1;
    var n = 0;
    for (var u = 0; u < 4; u++) {
      var q = qd(r.d[u]);
      if (q === 0) { if (n === u) continue; else return -1; }
      if (q !== 8 || r.ink[u] !== u) return -1;
      if (n !== u) return -1;
      n++;
    }
    for (u = n; u < 4; u++) if (qd(r.d[u]) !== 0) return -1;
    return n;
  }
  A.stdStage = stdStage;
  A.isBlank = function (r) { return qd(r.d[0]) + qd(r.d[1]) + qd(r.d[2]) + qd(r.d[3]) === 0; };

  /* 版ごとの「インキの濃さ」マスク（アルファ＝濃さ） */
  function alphaMask(S, w, h, k) {
    var c = U.canvas(w, h), x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data, n = w * h;
    for (var i = 0; i < n; i++) { d[i * 4 + 3] = Math.round(U.sat(S[k][i]) * 255); }
    x.putImageData(im, 0, 0);
    return c;
  }
  /* 版 u をインキ id の色で（色＝インキ、アルファ＝濃さ） */
  function colorLayer(set, u, id, hi) {
    var key = u + '_' + id + (hi ? 'h' : ''), c = set.lay[key];
    if (c) return c;
    var m = hi ? set.alpha2[u] : set.alpha[u];
    c = U.canvas(m.width, m.height); var x = c.getContext('2d');
    x.fillStyle = PAL[id] ? PAL[id].css : '#888'; x.fillRect(0, 0, m.width, m.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(m, 0, 0);
    set.lay[key] = c;
    return c;
  }
  /* 水玉（飛んだインキ）の並び：ページの番号で3通り */
  var DOTS = [];
  (function () {
    for (var p = 0; p < 3; p++) {
      var r = U.rng(31 + p * 17), list = [];
      for (var i = 0; i < 26; i++) list.push([r(), r(), 0.012 + r() * r() * 0.05, r()]);
      DOTS.push(list);
    }
  })();
  var REGOFF = [[0, 0], [5, 2], [-4, 4], [3, -5]];   /* 見当ずれ：版ごとのずれの向き */
  var TOAST = [null, [1, 0.88, 0.66], [0.93, 0.72, 0.45]];
  /* 記録 r の絵を合成する */
  function composeRec(set, r, hi) {
    var w = hi ? TW * 2 : TW, h = hi ? TH * 2 : TH, sc = hi ? 2 : 1;
    var c = U.canvas(w, h), x = c.getContext('2d');
    x.fillStyle = U.css(PAPER); x.fillRect(0, 0, w, h);
    if (r.rot) { x.translate(w, h); x.rotate(Math.PI); }
    x.globalCompositeOperation = 'multiply';
    for (var u = 0; u < 4; u++) {
      var d = r.d[u]; if (qd(d) === 0 || r.ink[u] < 0) continue;
      var lay = colorLayer(set, u, r.ink[u], hi), off = r.reg && u > 0 ? REGOFF[u] : REGOFF[0], g = r.reg * 0.8 * sc;
      var ox = off[0] * g, oy = off[1] * g;
      x.globalAlpha = Math.min(1, d); x.drawImage(lay, ox, oy, w, h);
      if (d > 1.01) { x.globalAlpha = Math.min(1, d - 1); x.drawImage(lay, ox, oy, w, h); }
    }
    if (r.dot) {
      var pat = DOTS[(r.dot >> 4) % 3];
      for (u = 0; u < 4; u++) {
        if (!(r.dot & (1 << u))) continue;
        var id = r.ink[u] >= 0 ? r.ink[u] : u;
        x.globalAlpha = 0.9; x.fillStyle = PAL[id].css;
        x.beginPath();
        for (var i = u; i < pat.length; i += 2) {
          var q = pat[(i + u * 7) % pat.length], cx = q[0] * w, cy = q[1] * h, rr = q[2] * w * 1.6;
          x.moveTo(cx + rr, cy); x.arc(cx, cy, rr, 0, U.TAU);
          x.moveTo(cx + rr * 1.9, cy + rr * 0.6); x.arc(cx + rr * 1.5, cy + rr * 0.6, rr * 0.35, 0, U.TAU);
        }
        x.fill();
      }
    }
    if (r.toast) {
      x.globalAlpha = 1; x.fillStyle = U.css(TOAST[Math.min(2, r.toast)]);
      x.fillRect(-w, -h, w * 3, h * 3);
      var gr = x.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.85);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, r.toast > 1 ? 'rgba(150,90,40,0.55)' : 'rgba(190,130,70,0.35)');
      x.fillStyle = gr; x.fillRect(-w, -h, w * 3, h * 3);
    }
    return c;
  }

  /* 絵柄 i の一式を作る */
  A.make = function (i) {
    var els = DESIGNS[i % DESIGNS.length]();
    var S = separate(els, TW, TH), set = { id: i, stage: [], blur: [], layer: [], alpha: [], alpha2: [], lay: {} };
    for (var s = 0; s <= 4; s++) set.stage.push(compose(S, TW, TH, s));
    for (var k = 0; k < 4; k++) set.alpha.push(alphaMask(S, TW, TH, k));
    for (s = 1; s <= 4; s++) {
      set.blur[s] = [set.stage[s]];
      for (var b = 1; b < A.BLUR.length; b++) set.blur[s].push(blurX(set.stage[s], A.BLUR[b]));
    }
    /* 近くで見る用の大きい絵 */
    var S2 = separate(els, TW * 2, TH * 2);
    set.hi = compose(S2, TW * 2, TH * 2, 4);
    for (k = 0; k < 4; k++) set.alpha2.push(alphaMask(S2, TW * 2, TH * 2, k));
    set.cache = new Map(); set.hiCache = new Map();
    return set;
  };
  /* かべに飾る用：小さい一式（版のマスクだけ） */
  var lite = {};
  A.lite = function (i) {
    if (lite[i]) return lite[i];
    var els = DESIGNS[i % DESIGNS.length](), S = separate(els, TW, TH), set = { id: i, alpha: [], lay: {} };
    for (var k = 0; k < 4; k++) set.alpha.push(alphaMask(S, TW, TH, k));
    lite[i] = set;
    return set;
  };
  A.thumb = function (design, r) { return composeRec(A.lite(design), r, false); };

  function cacheGet(m, key, make) {
    var c = m.get(key);
    if (c) return c;
    if (m.size > 56) { var n = 0; m.forEach(function (v, k) { if (n++ < 20) m.delete(k); }); }
    c = make(); m.set(key, c);
    return c;
  }
  /* 記録 r のページの絵（段階どおりならできあいを、そうでなければ合成してためておく） */
  A.page = function (set, r, blurLevel) {
    var st = stdStage(r);
    if (st === 0) return set.stage[0];
    if (st > 0) return blurLevel ? set.blur[st][blurLevel] : set.stage[st];
    var key = A.recKey(r);
    var base = cacheGet(set.cache, key, function () { return composeRec(set, r, false); });
    if (!blurLevel) return base;
    return cacheGet(set.cache, key + '~' + blurLevel, function () { return blurX(base, A.BLUR[blurLevel]); });
  };
  /* 大きい絵（パイルの上・見本・かべ） */
  A.pageHi = function (set, r) {
    if (stdStage(r) === 4) return set.hi;
    var key = A.recKey(r);
    return cacheGet(set.hiCache, key, function () { return composeRec(set, r, true); });
  };

  /* ---------- 刷り上がりの種類と出来 ----------
     kind：どんな絵か（かべに飾る種類）。grade：2=大成功 1=ふつう 0=いまいち */
  A.KINDS = ['great', 'good', 'pale', 'shift', 'swap', 'mix', 'upside', 'dots', 'lines', 'nolines', 'blank', 'toast', 'ribbon', 'crumple'];
  A.judge = function (r) {
    var u, has = 0, n = 0, swap = false, mix = false, lo = 9, hi = 0;
    for (u = 0; u < 4; u++) {
      var q = qd(r.d[u]);
      if (q === 0) continue;
      has |= 1 << u; n++;
      var p = PAL[r.ink[u]];
      if (!p) continue;
      if (p.pure < 0) mix = true; else if (p.pure !== u) swap = true;
      lo = Math.min(lo, r.d[u]); hi = Math.max(hi, r.d[u]);
    }
    var kind, grade = 1;
    if (n === 0) kind = 'blank';
    else if (mix) kind = 'mix';
    else if (swap) kind = 'swap';
    else if (r.rot) kind = 'upside';
    else if (r.dot) kind = 'dots';
    else if (r.toast) kind = 'toast';
    else if (has === 1) kind = 'lines';
    else if (!(has & 1)) kind = 'nolines';
    else if (r.reg >= 1) { kind = 'shift'; grade = 0; }
    else if (lo < 0.8) { kind = 'pale'; grade = 0; }
    else if (has === 15 && lo >= 0.87 && hi <= 1.13) { kind = 'great'; grade = 2; }
    else kind = 'good';
    if (kind !== 'great' && kind !== 'good' && kind !== 'pale' && kind !== 'shift') grade = (lo < 0.8 || r.reg) ? 0 : 1;
    return { kind: kind, grade: grade };
  };
})(window);
