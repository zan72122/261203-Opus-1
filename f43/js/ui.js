/* 新幹線 — 画面の上のもの：シール（結果の記録・保存）・運転士の帽子・星。文字は使わない。 */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, V = SK.view;
  var UI = SK.ui = { got: {}, order: [], newList: [], newT: 0 };
  var KEY = 'f43_shinkansen_v1';

  /* ---------- 保存（シール・列車のピカピカ・回数） ---------- */
  UI.data = { stickers: {}, shine: 0, rides: 0, endings: {} };
  UI.load = function () {
    try {
      var s = g.localStorage && g.localStorage.getItem(KEY);
      if (s) { var d = JSON.parse(s); if (d && typeof d === 'object') { UI.data.stickers = d.stickers || {}; UI.data.shine = +d.shine || 0; UI.data.rides = +d.rides || 0; UI.data.endings = d.endings || {}; } }
    } catch (e) { }
    if (SK.param('reset', '')) UI.data = { stickers: {}, shine: 0, rides: 0, endings: {} };
  };
  UI.save = function () {
    try { if (g.localStorage) g.localStorage.setItem(KEY, JSON.stringify(UI.data)); } catch (e) { }
  };
  /* シールを1枚。はじめてなら true */
  UI.add = function (k) {
    if (!ICON[k]) return false;
    var first = !UI.data.stickers[k];
    UI.data.stickers[k] = (UI.data.stickers[k] || 0) + 1;
    if (first) { UI.newList.push(k); UI.newT = 0; UI.flash[k] = 1; if (SK.game && SK.game.emit) SK.game.emit('sticker'); }
    UI.save();
    return first;
  };
  UI.flash = {};
  UI.count = function () { return Object.keys(UI.data.stickers).length; };

  /* ---------- 星 ---------- */
  UI.star = function (ctx, x, y, r, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i & 1 ? r * 0.45 : r;
      if (i) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
  };
  function spark(ctx, x, y, r, c) {
    ctx.fillStyle = c; ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
  }
  UI.spark = spark;

  /* 小さな新幹線の顔（横から） */
  function train(ctx, r, body, stripe) {
    ctx.fillStyle = body || '#f6f7f8';
    ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.3); ctx.lineTo(r * 0.05, -r * 0.3); ctx.quadraticCurveTo(r * 0.75, -r * 0.25, r * 0.85, r * 0.25); ctx.lineTo(-r * 0.8, r * 0.25); ctx.closePath(); ctx.fill();
    ctx.fillStyle = stripe || '#2d5fb4'; ctx.fillRect(-r * 0.8, r * 0.06, r * 1.45, r * 0.08);
    ctx.fillStyle = '#26303c'; ctx.beginPath(); ctx.moveTo(r * 0.12, -r * 0.24); ctx.quadraticCurveTo(r * 0.45, -r * 0.2, r * 0.55, -r * 0.02); ctx.lineTo(r * 0.12, -r * 0.02); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9fb8d8'; for (var i = 0; i < 3; i++) ctx.fillRect(-r * 0.7 + i * r * 0.26, -r * 0.18, r * 0.16, r * 0.12);
  }
  function bubble(ctx, x, y, r, hue) {
    ctx.strokeStyle = 'hsl(' + hue + ',75%,62%)'; ctx.lineWidth = Math.max(1, r * 0.18);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, U.TAU); ctx.fill();
  }
  function arrow(ctx, x0, y0, x1, y1, w, c) {
    var a = Math.atan2(y1 - y0, x1 - x0);
    ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - Math.cos(a) * w, y1 - Math.sin(a) * w); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - Math.cos(a - 0.5) * w * 2.4, y1 - Math.sin(a - 0.5) * w * 2.4); ctx.lineTo(x1 - Math.cos(a + 0.5) * w * 2.4, y1 - Math.sin(a + 0.5) * w * 2.4); ctx.closePath(); ctx.fill();
  }
  function cup(ctx, r, tip) {
    ctx.save(); ctx.rotate(tip || 0);
    ctx.fillStyle = '#ece4d2'; ctx.beginPath(); ctx.moveTo(-r * 0.35, -r * 0.4); ctx.lineTo(r * 0.35, -r * 0.4); ctx.lineTo(r * 0.27, r * 0.35); ctx.lineTo(-r * 0.27, r * 0.35); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5b8a5a'; ctx.fillRect(-r * 0.33, -r * 0.12, r * 0.66, r * 0.1);
    ctx.restore();
  }

  /* シールの絵（背景の色と中の絵） */
  var ICON = {
    hornBack: ['#ffe9c4', function (c, r) {
      c.save(); c.translate(0, -r * 0.28); c.scale(0.62, 0.62); train(c, r); c.restore();
      c.save(); c.translate(0, r * 0.3); c.scale(-0.62, 0.62); train(c, r); c.restore();
      c.strokeStyle = '#e08a2a'; c.lineWidth = r * 0.07; c.lineCap = 'round';
      for (var i = 0; i < 2; i++) { c.beginPath(); c.arc(-r * 0.62, -r * 0.28, r * (0.16 + i * 0.14), -0.7 + Math.PI, 0.7 + Math.PI); c.stroke(); c.beginPath(); c.arc(r * 0.62, r * 0.3, r * (0.16 + i * 0.14), -0.7, 0.7); c.stroke(); }
    }],
    pass: ['#bfe0ff', function (c, r) { c.translate(-r * 0.05, 0); train(c, r); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = r * 0.07; c.beginPath(); c.moveTo(-r * 0.9, -r * 0.45); c.lineTo(-r * 0.4, -r * 0.45); c.moveTo(-r * 0.95, r * 0.45); c.lineTo(-r * 0.3, r * 0.45); c.stroke(); }],
    wash_shiny: ['#d4f2ff', function (c, r) { train(c, r * 0.9); spark(c, r * 0.4, -r * 0.5, r * 0.28, '#ffd23c'); spark(c, -r * 0.45, -r * 0.45, r * 0.18, '#ffd23c'); spark(c, r * 0.1, r * 0.55, r * 0.16, '#fff3a0'); }],
    wash_double: ['#fff2b8', function (c, r) { train(c, r * 0.85); for (var i = 0; i < 5; i++) spark(c, Math.cos(i * 1.3) * r * 0.6, Math.sin(i * 1.3) * r * 0.55, r * 0.2, '#ffb800'); }],
    wash_ok: ['#d8ecff', function (c, r) { train(c, r * 0.9); bubble(c, r * 0.45, -r * 0.45, r * 0.15, 200); spark(c, -r * 0.4, -r * 0.5, r * 0.16, '#ffd23c'); }],
    wash_foam: ['#e8f0ff', function (c, r) { train(c, r * 0.9); c.fillStyle = '#fff'; for (var i = 0; i < 7; i++) { c.beginPath(); c.arc(-r * 0.6 + i * r * 0.22, -r * 0.3 + Math.sin(i * 2) * r * 0.15, r * 0.16, 0, U.TAU); c.fill(); } }],
    bubbles: ['#f0e4ff', function (c, r) { bubble(c, -r * 0.3, r * 0.15, r * 0.32, 300); bubble(c, r * 0.35, -r * 0.2, r * 0.25, 190); bubble(c, r * 0.05, -r * 0.55, r * 0.16, 60); }],
    soapMax: ['#ffe4f2', function (c, r) { for (var i = 0; i < 6; i++) bubble(c, Math.cos(i) * r * 0.5, Math.sin(i * 1.7) * r * 0.45, r * (0.14 + 0.04 * (i % 3)), i * 60); }],
    curve_smooth: ['#d8f5d8', function (c, r) { c.strokeStyle = '#3a9a46'; c.lineWidth = r * 0.16; c.lineCap = 'round'; c.beginPath(); c.moveTo(-r * 0.6, r * 0.5); c.quadraticCurveTo(-r * 0.5, -r * 0.5, r * 0.6, -r * 0.4); c.stroke(); spark(c, r * 0.45, r * 0.3, r * 0.2, '#ffd23c'); }],
    curve_sway: ['#fff2c8', function (c, r) { c.strokeStyle = '#d8a020'; c.lineWidth = r * 0.14; c.lineCap = 'round'; c.beginPath(); for (var i = 0; i <= 12; i++) { var x = -r * 0.65 + i * r * 0.11, y = Math.sin(i * 1.1) * r * 0.18; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }],
    curve_big: ['#ffe0d0', function (c, r) { c.strokeStyle = '#e06a3a'; c.lineWidth = r * 0.14; c.lineJoin = 'round'; c.beginPath(); for (var i = 0; i <= 6; i++) { var x = -r * 0.65 + i * r * 0.22, y = (i & 1 ? -1 : 1) * r * 0.35; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }],
    stop_perfect: ['#fff0a8', function (c, r) { c.fillStyle = '#8a8a8a'; c.fillRect(-r * 0.7, r * 0.35, r * 1.4, r * 0.12); UI.star(c, 0, -r * 0.08, r * 0.45, '#ffb800'); }],
    stop_good: ['#e0f4e0', function (c, r) { c.fillStyle = '#8a8a8a'; c.fillRect(-r * 0.7, r * 0.35, r * 1.4, r * 0.12); c.strokeStyle = '#3a9a46'; c.lineWidth = r * 0.14; c.beginPath(); c.arc(0, -r * 0.08, r * 0.32, 0, U.TAU); c.stroke(); }],
    stop_over: ['#ffe6d6', function (c, r) { c.fillStyle = '#8a8a8a'; c.fillRect(-r * 0.7, r * 0.35, r * 1.4, r * 0.12); arrow(c, -r * 0.5, -r * 0.2, r * 0.5, -r * 0.2, r * 0.12, '#e06a3a'); arrow(c, r * 0.3, r * 0.12, -r * 0.3, r * 0.12, r * 0.1, '#2d7fd0'); }],
    stop_short: ['#e6f0ff', function (c, r) { c.fillStyle = '#8a8a8a'; c.fillRect(-r * 0.7, r * 0.35, r * 1.4, r * 0.12); arrow(c, -r * 0.5, 0, r * 0.1, 0, r * 0.12, '#2d7fd0'); UI.star(c, r * 0.45, 0, r * 0.2, '#ffb800'); }],
    jolt: ['#ffe8e0', function (c, r) { train(c, r * 0.8); c.strokeStyle = '#e06a3a'; c.lineWidth = r * 0.08; c.beginPath(); for (var i = 0; i < 3; i++) { c.moveTo(r * 0.75, -r * 0.4 + i * r * 0.3); c.lineTo(r * 0.95, -r * 0.5 + i * r * 0.3); } c.stroke(); }],
    stop_smooth: ['#e4f6ff', function (c, r) { train(c, r * 0.8); c.strokeStyle = '#6ab0e0'; c.lineWidth = r * 0.08; c.beginPath(); c.arc(r * 0.1, r * 0.1, r * 0.75, -0.4, 0.4); c.stroke(); }],
    tea: ['#eef6dc', function (c, r) { cup(c, r * 1.1, 0.9); c.fillStyle = '#9fb85a'; c.beginPath(); c.ellipse(r * 0.25, r * 0.45, r * 0.45, r * 0.12, 0, 0, U.TAU); c.fill(); }],
    teaFix: ['#f8eef4', function (c, r) { cup(c, r * 1.1, 0); c.fillStyle = '#f0a0b8'; c.fillRect(r * 0.2, r * 0.2, r * 0.45, r * 0.28); spark(c, -r * 0.5, -r * 0.4, r * 0.18, '#ffd23c'); }],
    spark: ['#dde8ff', function (c, r) { c.strokeStyle = '#555'; c.lineWidth = r * 0.08; c.beginPath(); c.moveTo(-r * 0.7, -r * 0.4); c.lineTo(r * 0.7, -r * 0.4); c.moveTo(-r * 0.25, r * 0.5); c.lineTo(r * 0.1, 0); c.lineTo(-r * 0.1, -r * 0.38); c.stroke(); spark(c, 0, -r * 0.4, r * 0.3, '#7ab0ff'); }],
    sparkShow: ['#d8e0ff', function (c, r) { for (var i = 0; i < 6; i++) spark(c, Math.cos(i * 1.05) * r * 0.5, Math.sin(i * 1.05) * r * 0.5, r * 0.22, i & 1 ? '#7ab0ff' : '#d0e4ff'); }],
    breaker: ['#fff0d8', function (c, r) { c.strokeStyle = '#555'; c.lineWidth = r * 0.08; c.beginPath(); c.moveTo(-r * 0.6, r * 0.4); c.lineTo(r * 0.6, r * 0.4); c.moveTo(-r * 0.2, r * 0.4); c.lineTo(r * 0.15, r * 0.2); c.lineTo(-r * 0.05, 0); c.stroke(); c.fillStyle = '#ff9a30'; c.beginPath(); c.arc(r * 0.35, -r * 0.35, r * 0.2, 0, U.TAU); c.fill(); }],
    melody: ['#ffeaf6', function (c, r) { c.fillStyle = '#c04a8a'; for (var i = 0; i < 2; i++) { var x = -r * 0.3 + i * r * 0.5, y = r * 0.3 - i * r * 0.15; c.beginPath(); c.ellipse(x, y, r * 0.17, r * 0.12, -0.4, 0, U.TAU); c.fill(); c.fillRect(x + r * 0.12, y - r * 0.6, r * 0.06, r * 0.6); } c.fillRect(-r * 0.12, -r * 0.42, r * 0.56, r * 0.08); }],
    bump: ['#efe6da', function (c, r) { c.fillStyle = '#d84a3a'; c.fillRect(-r * 0.7, -r * 0.3, r * 0.22, r * 0.7); c.fillStyle = '#ffd23c'; c.fillRect(-r * 0.7, -r * 0.1, r * 0.22, r * 0.12); c.save(); c.translate(r * 0.25, 0); train(c, r * 0.6); c.restore(); c.strokeStyle = '#e06a3a'; c.lineWidth = r * 0.07; c.beginPath(); c.arc(-r * 0.38, 0, r * 0.18, -1, 1); c.stroke(); }],
    charmSpin: ['#fff4dc', function (c, r) { c.strokeStyle = '#c8a070'; c.lineWidth = r * 0.05; c.beginPath(); c.moveTo(0, -r * 0.7); c.lineTo(0, -r * 0.35); c.stroke(); c.fillStyle = '#f6f7f8'; c.beginPath(); c.ellipse(0, 0, r * 0.38, r * 0.32, 0, 0, U.TAU); c.fill(); c.strokeStyle = '#3a3a3a'; c.lineWidth = r * 0.05; c.beginPath(); c.arc(-r * 0.13, -r * 0.05, r * 0.07, 0, U.TAU); c.moveTo(r * 0.2, -r * 0.05); c.arc(r * 0.13, -r * 0.05, r * 0.07, 0, U.TAU); c.stroke(); c.strokeStyle = '#e06a3a'; c.beginPath(); c.arc(0, 0, r * 0.62, 0.3, 2.6); c.stroke(); }],
    slip: ['#e8eef4', function (c, r) { c.strokeStyle = '#555'; c.lineWidth = r * 0.12; c.beginPath(); c.arc(0, 0, r * 0.38, 0, U.TAU); c.stroke(); c.fillStyle = '#5a9ad8'; c.beginPath(); c.arc(-r * 0.55, r * 0.45, r * 0.12, 0, U.TAU); c.arc(r * 0.6, r * 0.4, r * 0.1, 0, U.TAU); c.fill(); spark(c, r * 0.4, -r * 0.45, r * 0.18, '#ffd23c'); }],
    rain: ['#dfe8f4', function (c, r) { c.fillStyle = '#5a9ad8'; for (var i = 0; i < 3; i++) { var x = -r * 0.4 + i * r * 0.4, y = -r * 0.1 + (i & 1) * r * 0.25; c.beginPath(); c.moveTo(x, y - r * 0.3); c.quadraticCurveTo(x + r * 0.17, y + r * 0.05, x, y + r * 0.12); c.quadraticCurveTo(x - r * 0.17, y + r * 0.05, x, y - r * 0.3); c.fill(); } }],
    night: ['#2a3466', function (c, r) { c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(0, 0, r * 0.42, 0, U.TAU); c.fill(); c.fillStyle = '#2a3466'; c.beginPath(); c.arc(r * 0.18, -r * 0.12, r * 0.36, 0, U.TAU); c.fill(); spark(c, -r * 0.5, -r * 0.45, r * 0.12, '#fff'); }],
    end_shiny: ['#232c5a', function (c, r) { train(c, r * 0.8); for (var i = 0; i < 4; i++) spark(c, -r * 0.6 + i * r * 0.4, -r * 0.5, r * 0.15, '#ffe680'); }],
    end_bubble: ['#283060', function (c, r) { train(c, r * 0.8); bubble(c, -r * 0.4, -r * 0.5, r * 0.16, 300); bubble(c, r * 0.3, -r * 0.55, r * 0.2, 180); }],
    end_perfect: ['#20284e', function (c, r) { for (var i = 0; i < 8; i++) { var a = i * U.TAU / 8; c.strokeStyle = 'hsl(' + i * 45 + ',90%,70%)'; c.lineWidth = r * 0.08; c.beginPath(); c.moveTo(Math.cos(a) * r * 0.15, Math.sin(a) * r * 0.15); c.lineTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6); c.stroke(); } }],
    end_sway: ['#2a2c50', function (c, r) { c.fillStyle = '#f6f7f8'; c.beginPath(); c.ellipse(0, r * 0.1, r * 0.4, r * 0.32, 0, 0, U.TAU); c.fill(); c.strokeStyle = '#3a3a3a'; c.lineWidth = r * 0.05; c.beginPath(); c.moveTo(-r * 0.2, r * 0.05); c.lineTo(-r * 0.06, r * 0.05); c.moveTo(r * 0.06, r * 0.05); c.lineTo(r * 0.2, r * 0.05); c.stroke(); c.fillStyle = '#cfe0ff'; c.beginPath(); c.arc(r * 0.45, -r * 0.4, r * 0.1, 0, U.TAU); c.arc(r * 0.6, -r * 0.6, r * 0.07, 0, U.TAU); c.fill(); }],
    end_normal: ['#262e58', function (c, r) { train(c, r * 0.8, '#e8e8f0'); c.fillStyle = '#ffe9a0'; for (var i = 0; i < 3; i++) c.fillRect(-r * 0.56 + i * r * 0.26, -r * 0.18, r * 0.16, r * 0.12); c.beginPath(); c.arc(r * 0.5, -r * 0.55, r * 0.15, 0, U.TAU); c.fill(); }]
  };
  UI.ICON = ICON;
  UI.icon = function (ctx, k, x, y, r, a) {
    var ic = ICON[k]; if (!ic) return;
    ctx.save(); ctx.translate(x, y);
    if (a !== undefined) ctx.globalAlpha *= a;
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.arc(0, r * 0.08, r, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r, 0, U.TAU); ctx.fill();
    ctx.fillStyle = ic[0]; ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, U.TAU); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, U.TAU); ctx.clip();
    ic[1](ctx, r);
    ctx.restore();
    ctx.restore();
  };

  /* ---------- シール帳（ホームの左上） ---------- */
  var ALL = Object.keys(ICON);
  UI.drawBook = function (ctx, t, alpha) {
    if (alpha < 0.01) return;
    var keys = ALL.filter(function (k) { return UI.data.stickers[k]; });
    if (!keys.length) return;
    var r = Math.max(13, Math.min(19, Math.min(V.W, V.H) * 0.022)), per = Math.max(6, Math.floor((V.W * 0.45) / (r * 2.3)));
    ctx.save(); ctx.globalAlpha = alpha;
    for (var i = 0; i < keys.length; i++) {
      var col = i % per, row = Math.floor(i / per);
      var x = 14 + r + col * r * 2.3, y = 14 + r + row * r * 2.3;
      var f = UI.flash[keys[i]] || 0, sc = 1 + 0.35 * f * Math.abs(Math.sin(t * 6));
      UI.icon(ctx, keys[i], x, y, r * sc);
    }
    ctx.restore();
  };
  UI.update = function (dt) {
    UI.newT += dt;
    for (var k in UI.flash) { UI.flash[k] -= dt * 0.25; if (UI.flash[k] <= 0) delete UI.flash[k]; }
  };
  /* 今回はじめてのシール（運転台の結果の下に並べる） */
  UI.drawNewStickers = function (ctx, x, y, t) {
    var n = UI.newList.length; if (!n) return;
    var r = 30, w = Math.min(n, 6) * r * 2.4;
    for (var i = 0; i < Math.min(n, 12); i++) {
      var k = U.sat((t - 0.4 - i * 0.18) / 0.35); if (k <= 0) continue;
      var e = 1 + Math.sin(k * Math.PI) * 0.3;
      var col = i % 6, row = Math.floor(i / 6);
      UI.icon(ctx, UI.newList[i], x - w / 2 + r * 1.2 + col * r * 2.4, y + row * r * 2.4, r * k * e);
    }
  };

  /* ---------- 運転士の帽子（さわると運転台へ） ---------- */
  UI.capPos = function () {
    var m = Math.min(V.W, V.H), r = Math.max(46, m * 0.075);
    return { x: V.W - r * 1.5, y: V.H - r * 1.5, r: r };
  };
  UI.drawCap = function (ctx, a, t) {
    if (a < 0.01) return;
    var c = UI.capPos(), x = c.x, y = c.y + Math.sin(t * 2.2) * 4, r = c.r;
    ctx.save(); ctx.globalAlpha = a;
    /* 光の輪 */
    var k = (t * 0.6) % 1;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, r * (1 + 0.5 * k), 0, U.TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
    /* 帽子：紺の山・黒いつば・金のしるし */
    ctx.fillStyle = '#1f2f5a';
    ctx.beginPath(); ctx.moveTo(x - r * 0.62, y + r * 0.05); ctx.quadraticCurveTo(x - r * 0.7, y - r * 0.55, x, y - r * 0.58); ctx.quadraticCurveTo(x + r * 0.7, y - r * 0.55, x + r * 0.62, y + r * 0.05); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#121620'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.12, r * 0.66, r * 0.16, 0, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#2b3d70'; ctx.fillRect(x - r * 0.6, y - r * 0.08, r * 1.2, r * 0.14);
    UI.star(ctx, x, y - r * 0.3, r * 0.16, '#ffcf40');
    ctx.fillStyle = '#ffcf40'; ctx.fillRect(x - r * 0.3, y - r * 0.31, r * 0.6, r * 0.04);
    ctx.restore();
  };

  UI.load();
})(window);
