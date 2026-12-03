/* はしご車の放水 — 操作パネル（文字なし、絵のボタン）・水圧メーター・スタンプ・保存
   左：ジャッキ／はしご↑／はしご↓。右：水圧メーター／水（ポンプ）／止める／ノズル（棒⇔霧）。
   ボタンは「押した瞬間」に効く。長押しすると続けて効く（はしごが動きつづける・圧が上がりつづける）。 */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U, V = HS.view, cam = HS.cam, T = HS.truck, W = HS.water;
  var PN = HS.panel = {};
  function G() { return HS.game; }

  /* ---------- 保存（見つけた結果と、終わり方） ---------- */
  var KEY = 'f52.hashigo.v1';
  var SV = HS.save = { data: { got: {}, ends: {}, days: 0 } };
  SV.load = function () {
    try { var s = g.localStorage && g.localStorage.getItem(KEY); if (s) { var d = JSON.parse(s); if (d && d.got) SV.data = { got: d.got || {}, ends: d.ends || {}, days: d.days || 0 }; } } catch (e) { }
  };
  SV.store = function () { try { if (g.localStorage) g.localStorage.setItem(KEY, JSON.stringify(SV.data)); } catch (e) { } };
  /* 記録して、はじめてかどうかを返す */
  SV.got = function (id, grade) {
    var d = SV.data.got, isNew = !(id in d);
    if (isNew || grade > d[id]) { d[id] = grade; SV.store(); }
    return isNew;
  };
  SV.load();

  /* 結果の種類：good（うまくいった）・prank（イタズラ）・oops（しっぱい） */
  PN.ORDER = ['hit', 'all', 'wobble', 'short', 'knock', 'bow', 'bow2', 'wash', 'shiny', 'bloom', 'sign', 'pot', 'hose', 'tilt', 'smoke', 'umb', 'birds', 'balls', 'flood', 'fix'];
  PN.ENDS = ['e_all', 'e_bow', 'e_shiny', 'e_bloom', 'e_flood', 'e_calm'];
  var KIND = { hit: 'good', all: 'good', bow: 'good', bow2: 'good', shiny: 'good', bloom: 'good', fix: 'good',
    wash: 'prank', birds: 'prank', balls: 'prank', umb: 'prank',
    wobble: 'oops', short: 'oops', knock: 'oops', sign: 'oops', pot: 'oops', hose: 'oops', tilt: 'oops', smoke: 'oops', flood: 'oops' };
  PN.KIND = KIND;

  /* ---------- ボタンの配置 ---------- */
  var B = PN.btns = {};
  ['jack', 'up', 'down', 'water', 'stop', 'mode'].forEach(function (id) { B[id] = { id: id, x: 0, y: 0, r: 40, press: 0, shake: 0, hint: 0, ptr: null, t0: 0, held: 0 }; });
  var gauge = { x: 0, y: 0, r: 50 };
  var plates = [];
  PN.show = 0;   /* パネルの出ぐあい 0..1 */
  PN.layout = function () {
    var w = V.W, h = V.H;
    var R = U.clamp(Math.min(w, h) * 0.05, 30, 48), gap = R * 0.32, m = Math.max(14, R * 0.36);
    var y = h - m - R * 1.02;
    var x = m + R + 6;
    B.jack.x = x; B.up.x = x + (2 * R + gap); B.down.x = x + 2 * (2 * R + gap);
    B.jack.y = B.up.y = B.down.y = y;
    B.jack.r = B.up.r = B.down.r = R;
    var xr = w - m - R - 6;
    B.mode.x = xr; B.stop.x = xr - (2 * R + gap); B.water.x = xr - 2 * (2 * R + gap) - R * 0.12;
    B.mode.y = B.stop.y = B.water.y = y;
    B.mode.r = R * 0.9; B.stop.r = R * 0.9; B.water.r = R * 1.12;
    gauge.r = R * 1.1; gauge.x = B.water.x - B.water.r - gap - gauge.r; gauge.y = y + R * 0.45;
    plates = [
      { x0: B.jack.x - R - 10, x1: B.down.x + R + 10, y0: y - R - 10, y1: y + R + 10 },
      { x0: gauge.x - gauge.r - 10, x1: B.mode.x + R + 10, y0: y - R * 1.12 - 10, y1: y + R + 10 }
    ];
    PN.top = y - R * 1.2 - 12;
  };

  /* ---------- 入力 ---------- */
  function hitBtn(x, y) {
    var dy = (1 - PN.show) * 160;
    for (var id in B) {
      var b = B[id], dx = x - b.x, dyy = y - (b.y + dy);
      if (dx * dx + dyy * dyy < (b.r + 12) * (b.r + 12)) return b;
    }
    var gx = x - gauge.x, gy = y - (gauge.y + dy);
    if (gx * gx + gy * gy < gauge.r * gauge.r && gy < 10) return B.water;
    return null;
  }
  PN.down = function (pid, x, y) {
    if (PN.show < 0.6) return false;
    var b = hitBtn(x, y);
    if (!b) {
      /* パネルの板の上（ボタンのすき間）は、ほかの物をさわらない */
      for (var i = 0; i < plates.length; i++) { var p = plates[i]; if (x > p.x0 && x < p.x1 && y > p.y0 && y < p.y1) return true; }
      return false;
    }
    b.ptr = pid; b.t0 = 0; b.held = 0; b.press = 1;
    G().cmd(b.id, 'down');
    return true;
  };
  PN.up = function (pid) {
    for (var id in B) { var b = B[id]; if (b.ptr === pid) { G().cmd(id, 'up', b.held); b.ptr = null; } }
  };
  PN.cancelAll = function () { for (var id in B) { var b = B[id]; if (b.ptr !== null) { G().cmd(id, 'up', b.held); b.ptr = null; } } };
  PN.refuse = function (id) { if (B[id]) B[id].shake = 1; };
  PN.update = function (dt) {
    var want = G().phase === 'work' ? 1 : 0;
    PN.show = U.approach(PN.show, want, 5, dt);
    for (var id in B) {
      var b = B[id];
      if (b.ptr !== null) {
        b.held += dt;
        if (b.held > 0.35) G().cmd(id, 'hold', dt);
      } else b.press = U.approach(b.press, 0, 14, dt);
      b.shake = Math.max(0, b.shake - dt * 2.2);
      b.hint = U.approach(b.hint, G().hint === id ? 1 : 0, 3, dt);
    }
    for (var i = fly.length - 1; i >= 0; i--) { fly[i].t += dt; if (fly[i].t > 1.1) fly.splice(i, 1); }
  };

  /* ---------- 描く ---------- */
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  var COL = { jack: ['#ffd34d', '#e0a419'], up: ['#dfe7ef', '#a9b7c6'], down: ['#dfe7ef', '#a9b7c6'], water: ['#6cc3ff', '#2f86d6'], stop: ['#b9dcf4', '#7fa9c9'], mode: ['#c9f0e0', '#86c4aa'] };
  PN.draw = function (ctx, t) {
    if (PN.show < 0.01) return;
    cam.screen(ctx);
    var dy = (1 - PN.show) * 160;
    ctx.save(); ctx.translate(0, dy);
    ctx.globalAlpha = U.sat(PN.show * 1.5);
    for (var i = 0; i < plates.length; i++) {
      var p = plates[i];
      ctx.fillStyle = 'rgba(38,44,56,0.55)';
      rr(ctx, p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0, 22); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.stroke();
    }
    drawGauge(ctx, t);
    for (var id in B) drawBtn(ctx, B[id], t);
    ctx.restore();
    ctx.globalAlpha = 1;
  };
  function drawBtn(ctx, b, t) {
    var sx = b.shake > 0 ? Math.sin(b.shake * 40) * 7 * b.shake : 0;
    var x = b.x + sx, y = b.y + b.press * 3, r = b.r * (1 - 0.05 * b.press);
    /* ヒント：やさしく広がる輪 */
    if (b.hint > 0.02) {
      for (var k = 0; k < 2; k++) {
        var u = (t * 0.7 + k * 0.5) % 1;
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - u) * b.hint).toFixed(3) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, r * (1.05 + u * 0.45), 0, U.TAU); ctx.stroke();
      }
    }
    var dis = G().disabled(b.id);
    var c = COL[b.id];
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.arc(x, y + 4 - b.press * 3, r, 0, U.TAU); ctx.fill();
    var gr = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.18, c[0]); gr.addColorStop(1, c[1]);
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); ctx.globalAlpha *= dis ? 0.45 : 1;
    btnIcon(ctx, b.id, x, y, r, t);
    ctx.restore();
  }
  /* ボタンの絵 */
  var DARK = '#2b3442';
  function arrow(ctx, x, y, s, up) {
    ctx.beginPath();
    var d = up ? -1 : 1;
    ctx.moveTo(x, y + d * s); ctx.lineTo(x - s * 0.75, y); ctx.lineTo(x - s * 0.28, y); ctx.lineTo(x - s * 0.28, y - d * s * 0.8);
    ctx.lineTo(x + s * 0.28, y - d * s * 0.8); ctx.lineTo(x + s * 0.28, y); ctx.lineTo(x + s * 0.75, y); ctx.closePath(); ctx.fill();
  }
  function miniTruck(ctx, x, y, s, legs) {
    ctx.fillStyle = '#d8312b';
    rr(ctx, x - s * 0.95, y - s * 0.32, s * 1.35, s * 0.42, s * 0.06); ctx.fill();
    rr(ctx, x + s * 0.38, y - s * 0.5, s * 0.55, s * 0.6, s * 0.08); ctx.fill();
    ctx.fillStyle = '#bfe3ff'; ctx.fillRect(x + s * 0.55, y - s * 0.42, s * 0.3, s * 0.22);
    ctx.strokeStyle = '#eef2f6'; ctx.lineWidth = s * 0.08;
    ctx.beginPath(); ctx.moveTo(x - s * 0.9, y - s * 0.42); ctx.lineTo(x + s * 0.3, y - s * 0.42); ctx.stroke();
    ctx.fillStyle = DARK;
    ctx.beginPath(); ctx.arc(x - s * 0.55, y + s * 0.14, s * 0.16, 0, U.TAU); ctx.arc(x + s * 0.6, y + s * 0.14, s * 0.16, 0, U.TAU); ctx.fill();
    if (legs > 0) {
      ctx.fillStyle = '#5b6472';
      var L = s * 0.42 * legs;
      ctx.fillRect(x - s * 0.95, y + s * 0.04, s * 0.09, L); ctx.fillRect(x + s * 0.2, y + s * 0.04, s * 0.09, L);
      ctx.fillRect(x - s * 1.02, y + s * 0.04 + L, s * 0.23, s * 0.06); ctx.fillRect(x + s * 0.13, y + s * 0.04 + L, s * 0.23, s * 0.06);
    }
  }
  function ladderIcon(ctx, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.85);
    ctx.strokeStyle = '#5b6472'; ctx.lineWidth = s * 0.09; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.75, -s * 0.16); ctx.lineTo(s * 0.75, -s * 0.16); ctx.moveTo(-s * 0.75, s * 0.16); ctx.lineTo(s * 0.75, s * 0.16);
    for (var i = -3; i <= 3; i++) { ctx.moveTo(i * s * 0.22, -s * 0.16); ctx.lineTo(i * s * 0.22, s * 0.16); }
    ctx.stroke(); ctx.restore();
  }
  function drop(ctx, x, y, s, col) {
    ctx.fillStyle = col || '#ffffff';
    ctx.beginPath(); ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x + s * 0.75, y - s * 0.05, x + s * 0.62, y + s * 0.3);
    ctx.arc(x, y + s * 0.3, s * 0.62, 0, Math.PI); ctx.quadraticCurveTo(x - s * 0.75, y - s * 0.05, x, y - s); ctx.fill();
  }
  function btnIcon(ctx, id, x, y, r, t) {
    var s = r * 0.55;
    if (id === 'jack') {
      var down = G().jackOn;
      miniTruck(ctx, x, y - s * 0.25, s * 0.95, down ? 1 : 0.45);
      ctx.fillStyle = DARK;
      arrow(ctx, x + s * 0.95, y + s * 0.55, s * 0.36, down);
    } else if (id === 'up' || id === 'down') {
      ladderIcon(ctx, x - s * 0.2, y, s * 0.95);
      ctx.fillStyle = DARK;
      arrow(ctx, x + s * 0.62, y + (id === 'up' ? -s * 0.1 : s * 0.15), s * 0.42, id === 'up');
    } else if (id === 'water') {
      drop(ctx, x - s * 0.15, y + s * 0.05, s * 0.78, '#ffffff');
      ctx.fillStyle = '#1f5fa8';
      ctx.fillRect(x + s * 0.42, y - s * 0.62, s * 0.5, s * 0.14); ctx.fillRect(x + s * 0.6, y - s * 0.8, s * 0.14, s * 0.5);
    } else if (id === 'stop') {
      drop(ctx, x - s * 0.1, y + s * 0.05, s * 0.62, '#ffffff');
      ctx.fillStyle = '#1f5fa8';
      ctx.fillRect(x + s * 0.32, y - s * 0.6, s * 0.52, s * 0.15);
    } else if (id === 'mode') {
      /* いまのノズル：棒（まっすぐ）か霧（ひろがる） */
      ctx.fillStyle = '#5b6472';
      rr(ctx, x - s * 0.95, y - s * 0.16, s * 0.6, s * 0.32, s * 0.08); ctx.fill();
      ctx.fillStyle = '#2f86d6'; ctx.strokeStyle = '#2f86d6'; ctx.lineCap = 'round';
      if (W.fog) {
        for (var i = 0; i < 9; i++) {
          var a = -0.55 + i * 0.1375, d = s * (0.55 + (i % 3) * 0.2);
          ctx.beginPath(); ctx.arc(x - s * 0.25 + Math.cos(a) * d, y + Math.sin(a) * d, s * 0.08, 0, U.TAU); ctx.fill();
        }
      } else {
        ctx.lineWidth = s * 0.2;
        ctx.beginPath(); ctx.moveTo(x - s * 0.3, y); ctx.lineTo(x + s * 0.95, y); ctx.stroke();
      }
    }
  }
  /* 水圧メーター：水色（弱い）・緑（ちょうど）・黄（強い）・赤（強すぎ） */
  function drawGauge(ctx, t) {
    var x = gauge.x, y = gauge.y, r = gauge.r;
    ctx.fillStyle = 'rgba(250,250,248,0.95)';
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI, 0); ctx.closePath(); ctx.fill();
    var zones = [['#9fd4ff', 0, 1.5], ['#5fd07a', 1.5, 2.5], ['#ffd34d', 2.5, 3.5], ['#ff7a6b', 3.5, 4.2]];
    ctx.lineWidth = r * 0.2;
    for (var i = 0; i < zones.length; i++) {
      ctx.strokeStyle = zones[i][0];
      ctx.beginPath(); ctx.arc(x, y, r * 0.78, Math.PI + zones[i][1] / 4.2 * Math.PI, Math.PI + zones[i][2] / 4.2 * Math.PI); ctx.stroke();
    }
    var lv = G().needle || 0, red = lv > 3.5;
    var a = Math.PI + U.clamp(lv, 0, 4.2) / 4.2 * Math.PI + (red ? Math.sin(t * 40) * 0.04 : 0);
    ctx.strokeStyle = '#2b3442'; ctx.lineWidth = Math.max(3, r * 0.08); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); ctx.stroke();
    ctx.fillStyle = '#2b3442'; ctx.beginPath(); ctx.arc(x, y, r * 0.11, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI, 0); ctx.closePath(); ctx.stroke();
  }

  /* ---------- スタンプ（結果の絵） ---------- */
  var RING = { good: ['#ffd447', '#e6e9ee', '#d9a46a'], prank: '#ff9ccf', oops: '#8fd0ff' };
  PN.ringCol = function (id, grade) { var k = KIND[id] || 'good'; return k === 'good' ? RING.good[2 - U.clamp(grade, 0, 2)] : RING[k]; };
  PN.stampAt = function (ctx, id, grade, x, y, r, alpha) {
    ctx.save(); ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    var end = id.indexOf('e_') === 0;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(x, y + r * 0.08, r, 0, U.TAU); ctx.fill();
    ctx.fillStyle = end ? '#fff6d8' : '#ffffff'; ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = end ? '#ffc02e' : PN.ringCol(id, grade); ctx.lineWidth = Math.max(3, r * 0.16); ctx.stroke();
    PN.icon(ctx, end ? id.slice(2) : id, x, y, r * 0.7);
    /* 成功の質：小さな星 1〜3 こ */
    if ((KIND[id] === 'good') && grade >= 0) {
      for (var i = 0; i <= grade; i++) { ctx.fillStyle = '#ffc02e'; T.star4(ctx, x + (i - grade * 0.5) * r * 0.42, y + r * 0.98, r * 0.2); }
    }
    ctx.restore();
  };
  function target(ctx, x, y, s) {
    var c = ['#ffffff', '#e0332b', '#ffffff', '#e0332b'];
    for (var i = 0; i < 4; i++) { ctx.fillStyle = c[i]; ctx.beginPath(); ctx.arc(x, y, s * (1 - i * 0.24), 0, U.TAU); ctx.fill(); }
    ctx.strokeStyle = '#9aa3ad'; ctx.lineWidth = Math.max(1, s * 0.08); ctx.beginPath(); ctx.arc(x, y, s, 0, U.TAU); ctx.stroke();
  }
  function bowIcon(ctx, x, y, s, two) {
    var cols = ['#ff5a4e', '#ffb13b', '#ffe14d', '#59d36a', '#4aa8ff', '#8a63ff'];
    ctx.lineWidth = s * 0.13;
    for (var i = 0; i < cols.length; i++) { ctx.strokeStyle = cols[i]; ctx.beginPath(); ctx.arc(x, y + s * 0.5, s * (1.0 - i * 0.13), Math.PI, 0); ctx.stroke(); }
    if (two) { ctx.globalAlpha *= 0.5; ctx.lineWidth = s * 0.07; for (i = 0; i < 3; i++) { ctx.strokeStyle = cols[5 - i * 2]; ctx.beginPath(); ctx.arc(x, y + s * 0.5, s * (1.25 + i * 0.08), Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); } ctx.globalAlpha /= 0.5; }
  }
  function flower(ctx, x, y, s, col) {
    ctx.fillStyle = col || '#ff8fc0';
    for (var k = 0; k < 5; k++) { var a = k * U.TAU / 5; ctx.beginPath(); ctx.arc(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5, s * 0.38, 0, U.TAU); ctx.fill(); }
    ctx.fillStyle = '#ffcf2e'; ctx.beginPath(); ctx.arc(x, y, s * 0.3, 0, U.TAU); ctx.fill();
  }
  function bird(ctx, x, y, s) {
    ctx.strokeStyle = '#3b4250'; ctx.lineWidth = s * 0.16; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - s, y - s * 0.2); ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.6, x, y); ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.6, x + s, y - s * 0.2); ctx.stroke();
  }
  function umbIcon(ctx, x, y, s) {
    ctx.fillStyle = '#ffc928';
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.quadraticCurveTo(x, y - s * 1.3, x + s, y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3b4250'; ctx.lineWidth = s * 0.1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + s * 0.8); ctx.arc(x - s * 0.15, y + s * 0.8, s * 0.15, 0, Math.PI); ctx.stroke();
  }
  PN.icon = function (ctx, id, x, y, s) {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    switch (id) {
      case 'hit': target(ctx, x - s * 0.1, y + s * 0.05, s * 0.72); ctx.fillStyle = '#ffc928'; ctx.fillRect(x + s * 0.5, y - s * 0.85, s * 0.08, s * 1.2); ctx.beginPath(); ctx.moveTo(x + s * 0.58, y - s * 0.85); ctx.lineTo(x + s * 1.0, y - s * 0.7); ctx.lineTo(x + s * 0.58, y - s * 0.52); ctx.fill(); break;
      case 'all': target(ctx, x - s * 0.62, y + s * 0.3, s * 0.36); target(ctx, x, y + s * 0.3, s * 0.36); target(ctx, x + s * 0.62, y + s * 0.3, s * 0.36); ctx.fillStyle = '#ffc02e'; T.star4(ctx, x, y - s * 0.45, s * 0.45); break;
      case 'wobble': ctx.save(); ctx.translate(x, y); ctx.rotate(0.3); target(ctx, 0, 0, s * 0.62); ctx.restore(); ctx.strokeStyle = '#7aa7c8'; ctx.lineWidth = s * 0.08; ctx.beginPath(); ctx.arc(x, y, s * 0.88, -2.6, -2.0); ctx.arc(x, y, s * 0.88, -1.1, -0.5); ctx.stroke(); break;
      case 'short': target(ctx, x + s * 0.55, y + s * 0.1, s * 0.4); ctx.fillStyle = '#4aa8ff'; for (var i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x - s * 0.9 + i * s * 0.22, y - s * 0.6 + i * i * s * 0.09, s * 0.08, 0, U.TAU); ctx.fill(); } ctx.fillStyle = 'rgba(74,168,255,0.5)'; ctx.beginPath(); ctx.ellipse(x - s * 0.05, y + s * 0.55, s * 0.3, s * 0.1, 0, 0, U.TAU); ctx.fill(); break;
      case 'knock': ctx.save(); ctx.translate(x, y + s * 0.5); ctx.rotate(-1.3); target(ctx, 0, -s * 0.5, s * 0.48); ctx.fillStyle = '#6b7380'; ctx.fillRect(-s * 0.05, -s * 0.05, s * 0.1, s * 0.1); ctx.restore(); ctx.fillStyle = '#5b6472'; ctx.fillRect(x - s * 0.9, y + s * 0.55, s * 1.8, s * 0.08); break;
      case 'bow': bowIcon(ctx, x, y + s * 0.1, s * 0.9, false); break;
      case 'bow2': bowIcon(ctx, x, y + s * 0.25, s * 0.75, true); break;
      case 'wash': case 'shiny': case 'tilt': case 'calm':
        ctx.save(); ctx.translate(x, y + s * 0.2); if (id === 'tilt') ctx.rotate(0.22);
        miniTruck(ctx, 0, 0, s * 0.8, 0); ctx.restore();
        if (id === 'wash') { ctx.fillStyle = '#4aa8ff'; for (i = 0; i < 4; i++) drop(ctx, x - s * 0.6 + i * s * 0.4, y - s * 0.62 + (i % 2) * s * 0.15, s * 0.14, '#4aa8ff'); }
        if (id === 'shiny') { ctx.fillStyle = '#ffc02e'; T.star4(ctx, x - s * 0.5, y - s * 0.5, s * 0.3); T.star4(ctx, x + s * 0.55, y - s * 0.35, s * 0.22); }
        if (id === 'tilt') { ctx.strokeStyle = '#7aa7c8'; ctx.lineWidth = s * 0.08; ctx.beginPath(); ctx.moveTo(x - s * 0.95, y + s * 0.8); ctx.lineTo(x + s * 0.95, y + s * 0.8); ctx.stroke(); }
        if (id === 'calm') { ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.arc(x + s * 0.55, y - s * 0.6, s * 0.28, 0, U.TAU); ctx.fill(); }
        break;
      case 'bloom': flower(ctx, x - s * 0.35, y - s * 0.1, s * 0.42, '#ff8fc0'); flower(ctx, x + s * 0.4, y - s * 0.25, s * 0.36, '#ffd84a'); ctx.fillStyle = '#c4683c'; ctx.beginPath(); ctx.moveTo(x - s * 0.5, y + s * 0.35); ctx.lineTo(x + s * 0.5, y + s * 0.35); ctx.lineTo(x + s * 0.38, y + s * 0.9); ctx.lineTo(x - s * 0.38, y + s * 0.9); ctx.fill(); break;
      case 'pot': ctx.save(); ctx.translate(x, y + s * 0.2); ctx.rotate(-1.2); ctx.fillStyle = '#c4683c'; ctx.beginPath(); ctx.moveTo(-s * 0.45, -s * 0.1); ctx.lineTo(s * 0.45, -s * 0.1); ctx.lineTo(s * 0.32, s * 0.5); ctx.lineTo(-s * 0.32, s * 0.5); ctx.fill(); ctx.fillStyle = '#3d9a45'; ctx.beginPath(); ctx.arc(0, -s * 0.3, s * 0.35, 0, U.TAU); ctx.fill(); ctx.restore(); ctx.fillStyle = '#6b4a2e'; ctx.beginPath(); ctx.ellipse(x + s * 0.45, y + s * 0.7, s * 0.45, s * 0.14, 0, 0, U.TAU); ctx.fill(); break;
      case 'sign': ctx.save(); ctx.translate(x - s * 0.2, y + s * 0.6); ctx.rotate(-1.25); ctx.fillStyle = '#2f6fd0'; ctx.fillRect(-s * 0.1, -s * 0.15, s * 1.2, s * 0.85); ctx.fillStyle = '#ffffff'; ctx.fillRect(-s * 0.02, -s * 0.07, s * 1.04, s * 0.69); drop(ctx, s * 0.5, s * 0.28, s * 0.2, '#2f86d6'); ctx.restore(); break;
      case 'hose': ctx.strokeStyle = '#e9e4d8'; ctx.lineWidth = s * 0.26; ctx.beginPath(); ctx.moveTo(x - s * 0.95, y + s * 0.6); ctx.quadraticCurveTo(x - s * 0.1, y + s * 0.7, x + s * 0.1, y + s * 0.1); ctx.stroke(); ctx.fillStyle = '#9aa3ad'; ctx.beginPath(); ctx.arc(x + s * 0.12, y + s * 0.05, s * 0.17, 0, U.TAU); ctx.fill(); for (i = 0; i < 5; i++) drop(ctx, x + s * (0.0 + 0.2 * i - 0.2), y - s * (0.4 + (i % 2) * 0.3), s * 0.12, '#4aa8ff'); break;
      case 'smoke': ctx.fillStyle = '#d4dbe3'; ctx.beginPath(); ctx.arc(x - s * 0.35, y + s * 0.1, s * 0.4, 0, U.TAU); ctx.arc(x + s * 0.2, y - s * 0.15, s * 0.48, 0, U.TAU); ctx.arc(x + s * 0.5, y + s * 0.25, s * 0.35, 0, U.TAU); ctx.fill(); ctx.fillStyle = '#9aa3ad'; ctx.fillRect(x - s * 0.7, y + s * 0.6, s * 1.4, s * 0.2); break;
      case 'umb': umbIcon(ctx, x, y + s * 0.05, s * 0.85); ctx.fillStyle = '#4aa8ff'; drop(ctx, x - s * 0.6, y - s * 0.75, s * 0.13, '#4aa8ff'); drop(ctx, x + s * 0.5, y - s * 0.85, s * 0.13, '#4aa8ff'); break;
      case 'birds': bird(ctx, x - s * 0.35, y - s * 0.2, s * 0.45); bird(ctx, x + s * 0.4, y - s * 0.5, s * 0.36); bird(ctx, x + s * 0.1, y + s * 0.35, s * 0.32); break;
      case 'balls': for (i = 0; i < 3; i++) { ctx.fillStyle = '#4aa8ff'; ctx.beginPath(); ctx.arc(x - s * 0.6 + i * s * 0.6, y + s * 0.3 - Math.sin(i * 1.4) * s * 0.55, s * 0.26, 0, U.TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(x - s * 0.67 + i * s * 0.6, y + s * 0.23 - Math.sin(i * 1.4) * s * 0.55, s * 0.08, 0, U.TAU); ctx.fill(); } break;
      case 'flood': ctx.fillStyle = 'rgba(74,168,255,0.45)'; ctx.beginPath(); ctx.ellipse(x, y + s * 0.55, s * 0.95, s * 0.28, 0, 0, U.TAU); ctx.fill(); ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.ellipse(x, y + s * 0.3, s * 0.42, s * 0.25, 0, 0, U.TAU); ctx.fill(); ctx.beginPath(); ctx.arc(x + s * 0.32, y - s * 0.08, s * 0.22, 0, U.TAU); ctx.fill(); ctx.fillStyle = '#ff9a2a'; ctx.beginPath(); ctx.moveTo(x + s * 0.5, y - s * 0.08); ctx.lineTo(x + s * 0.75, y - s * 0.02); ctx.lineTo(x + s * 0.5, y + s * 0.04); ctx.fill(); ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(x + s * 0.38, y - s * 0.12, s * 0.04, 0, U.TAU); ctx.fill(); break;
      case 'fix': ctx.save(); ctx.translate(x, y); ctx.rotate(-0.7); ctx.fillStyle = '#9aa3ad'; ctx.fillRect(-s * 0.09, -s * 0.2, s * 0.18, s * 1.0); ctx.fillStyle = '#5b6472'; rr(ctx, -s * 0.45, -s * 0.55, s * 0.9, s * 0.38, s * 0.08); ctx.fill(); ctx.restore(); ctx.fillStyle = '#ffc02e'; T.star4(ctx, x + s * 0.6, y - s * 0.55, s * 0.25); break;
    }
    ctx.restore();
  };

  /* 結果が出たとき：その場所から、上の「きょうのスタンプ」の列へ飛んでいく */
  var fly = [];
  PN.fly = function (id, grade, sx, sy, isNew) { fly.push({ id: id, grade: grade, sx: sx, sy: sy, t: 0, isNew: isNew, slot: G().day.list.length - 1 }); };
  function slotPos(i, n, big) {
    var r = big ? U.clamp(V.W * 0.032, 24, 38) : U.clamp(Math.min(V.W, V.H) * 0.024, 16, 24);
    var gap = r * 2.35;
    if (big) { var x0 = V.W * 0.5 - (n - 1) * gap * 0.5; return { x: x0 + i * gap, y: V.H * 0.13, r: r }; }
    return { x: 14 + r + i * gap, y: 14 + r, r: r };
  }
  /* きょうのスタンプの列（遊んでいるあいだは左上に小さく、夕方は上のまんなかに大きく） */
  PN.drawDay = function (ctx, t) {
    var day = G().day, list = day.list, n = list.length;
    cam.screen(ctx);
    var big = G().eveK2 || 0;
    for (var i = 0; i < n; i++) {
      var it = list[i], flying = false;
      for (var k = 0; k < fly.length; k++) if (fly[k].slot === i && fly[k].t < 0.8) flying = true;
      if (flying) continue;
      var a = slotPos(i, n, false), b = slotPos(i, n, true), e = U.smooth(big);
      var x = U.lerp(a.x, b.x, e), y = U.lerp(a.y, b.y, e), r = U.lerp(a.r, b.r, e);
      var pop = big > 0.5 ? U.sat((G().eveT - 3 - i * 0.35) * 3) : 1;
      if (pop <= 0) continue;
      PN.stampAt(ctx, it.id, it.grade, x, y, r * (0.6 + 0.4 * U.easeOut(pop)), U.sat(pop * 2));
      if (it.isNew && big > 0.5) { ctx.fillStyle = 'rgba(255,230,120,' + (0.5 + 0.5 * Math.sin(t * 6 + i)).toFixed(3) + ')'; T.star4(ctx, x + r * 0.8, y - r * 0.8, r * 0.3); }
    }
    /* 終わり方のメダル */
    if (day.ending && big > 0.5) {
      var pe = U.sat((G().eveT - 3 - n * 0.35 - 0.4) * 2.5);
      if (pe > 0) {
        var R = U.clamp(V.W * 0.05, 34, 58), cx = V.W * 0.5, cy = V.H * 0.13 + U.clamp(V.W * 0.032, 24, 38) + R * 1.35;
        ctx.strokeStyle = '#ffc02e'; ctx.lineWidth = R * 0.14;
        ctx.beginPath(); ctx.moveTo(cx - R * 0.4, cy - R * 1.1); ctx.lineTo(cx - R * 0.2, cy - R * 0.6); ctx.moveTo(cx + R * 0.4, cy - R * 1.1); ctx.lineTo(cx + R * 0.2, cy - R * 0.6); ctx.stroke();
        PN.stampAt(ctx, day.ending, 2, cx, cy, R * (0.7 + 0.3 * U.easeOut(pe)), U.sat(pe * 2));
      }
    }
    for (var j = 0; j < fly.length; j++) {
      var f = fly[j], u = U.easeInOut(U.sat(f.t / 0.8)), sp = slotPos(f.slot, n, false);
      var fx = U.lerp(f.sx, sp.x, u), fy = U.lerp(f.sy, sp.y, u) - Math.sin(u * Math.PI) * 60;
      var fr = U.lerp(sp.r * 1.9, sp.r, u) * (f.t < 0.15 ? U.easeOut(f.t / 0.15) : 1);
      PN.stampAt(ctx, f.id, f.grade, fx, fy, fr, 1);
      if (f.isNew) { ctx.fillStyle = 'rgba(255,236,140,0.9)'; T.star4(ctx, fx + fr, fy - fr, fr * 0.35 * (1 + 0.3 * Math.sin(f.t * 20))); }
    }
  };
  /* これまでに見つけたもの（はじめの画面の右上に、小さく。まだのものはうすい輪） */
  PN.drawBook = function (ctx, alpha) {
    if (alpha < 0.01) return;
    cam.screen(ctx);
    var ids = PN.ORDER.concat(PN.ENDS), r = U.clamp(Math.min(V.W, V.H) * 0.019, 12, 19), gap = r * 2.3, cols = 7;
    var x0 = V.W - 14 - r - (cols - 1) * gap, y0 = 14 + r;
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i], x = x0 + (i % cols) * gap, y = y0 + Math.floor(i / cols) * gap;
      var end = id.indexOf('e_') === 0, has = end ? SV.data.ends[id] : (id in SV.data.got);
      if (has) PN.stampAt(ctx, id, end ? 2 : SV.data.got[id], x, y, r, alpha);
      else { ctx.strokeStyle = 'rgba(255,255,255,' + (0.45 * alpha).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.arc(x, y, r * 0.85, 0, U.TAU); ctx.stroke(); ctx.setLineDash([]); }
    }
  };
  PN.slotScreen = slotPos;
})(window);
