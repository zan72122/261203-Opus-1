/* ジェットコースター — 画面の上の道具（文字は使わない）
   右下：操作のボタン（うしろへ・とまる・すすむ）。左下：荷物のかご（くま・ボール・かばん・風船）。
   左上：できごとのスタンプ（集めたものは保存される）。列車の上の吹き出し（汗・星・音符・ねむい・ぐるぐる・さがしもの）。 */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, cam = JC.cam;
  var UI = JC.ui = {};
  var SAVE_KEY = 'jc-f42-coaster-v1';

  /* ---------- スタンプ（できごとの記録） ---------- */
  UI.STAMPS = ['normal', 'great', 'calm', 'fell', 'found', 'balloon', 'rollback', 'recover', 'view', 'upside', 'airtime', 'super', 'revhill', 'revloop', 'repair', 'bump'];
  var COL = {
    normal: '#45b86a', great: '#f2b630', calm: '#8a9ad8', fell: '#e0662a', found: '#f06a9a', balloon: '#e8423c', rollback: '#5aa0d8', recover: '#3cb860',
    view: '#2fbfb8', upside: '#8a5ad8', airtime: '#7ac8f0', super: '#ff8a3c', revhill: '#a07ad8', revloop: '#c05ad8', repair: '#8a98a8', bump: '#f08fb8'
  };
  UI.data = { stamps: {}, lost: [] };
  try { var raw = g.localStorage && g.localStorage.getItem(SAVE_KEY); if (raw) { var d = JSON.parse(raw); if (d && d.stamps) UI.data = { stamps: d.stamps || {}, lost: d.lost || [] }; } } catch (e) { }
  if (JC.param('reset', '')) UI.data = { stamps: {}, lost: [] };
  UI.save = function () {
    try { if (JC.items) UI.data.lost = JC.items.saveList(); g.localStorage && g.localStorage.setItem(SAVE_KEY, JSON.stringify(UI.data)); } catch (e) { }
  };
  var pops = [];
  UI.award = function (k) {
    var n = UI.data.stamps[k] || 0;
    UI.data.stamps[k] = n + 1;
    if (n === 0) { pops.push({ k: k, t: 0 }); if (JC.audio && JC.audio.stamp) JC.audio.stamp(); }
    else { var s = slotOfStamp(k); if (s) glints.push({ x: s.x, y: s.y, t: 0 }); }
    UI.save();
    if (JC.game) JC.game.events.push({ t: JC.game.t, e: 'stamp:' + k, first: n === 0 });
  };
  UI.count = function () { var c = 0; for (var k in UI.data.stamps) if (UI.data.stamps[k]) c++; return c; };
  var glints = [];

  /* ---------- 置き場所 ---------- */
  var L = { s: 1, btn: {}, slots: [], stamps: [] };
  UI.layout = function () {
    var W = cam.W, H = cam.H, s = U.clamp(Math.min(W, H) / 834, 0.62, 1.35);
    L.s = s;
    var r = 40 * s, gap = 16 * s, by = H - 22 * s - r * 1.05;
    var xGo = W - 26 * s - r * 1.15;
    L.btn.go = { x: xGo, y: by, r: r * 1.15 };
    L.btn.stop = { x: xGo - r * 1.15 - gap - r, y: by, r: r };
    L.btn.rev = { x: xGo - r * 1.15 - 2 * gap - 3 * r, y: by, r: r };
    L.panel = { x0: L.btn.rev.x - r - 14 * s, x1: xGo + r * 1.15 + 14 * s, y0: by - r * 1.15 - 12 * s, y1: H - 10 * s };
    var sr = 31 * s, sx = 22 * s + sr + 10 * s, sy = H - 22 * s - sr - 6 * s;
    L.slots = [];
    for (var i = 0; i < 5; i++) L.slots.push({ x: sx + i * (sr * 2 + 12 * s), y: sy, r: sr });
    L.basket = { x0: sx - sr - 12 * s, x1: sx + 3 * (sr * 2 + 12 * s) + sr + 12 * s, y0: sy - sr - 10 * s, y1: H - 10 * s };
    L.stamps = [];
    var tr = 13 * s, tx = 16 * s + tr, ty = 14 * s + tr;
    for (i = 0; i < UI.STAMPS.length; i++) L.stamps.push({ x: tx + (i % 8) * (tr * 2 + 7 * s), y: ty + Math.floor(i / 8) * (tr * 2 + 7 * s), r: tr });
    return L;
  };
  UI.L = L;
  function slotOfStamp(k) { var i = UI.STAMPS.indexOf(k); return L.stamps[i]; }
  UI.slotCenter = function (i) { return L.slots[i]; };

  /* さわった所が道具の上か */
  UI.hit = function (x, y) {
    UI.layout();
    for (var b in L.btn) { var B = L.btn[b]; if (Math.hypot(x - B.x, y - B.y) < B.r * 1.25) return { type: 'btn', b: b }; }
    if (x > L.panel.x0 && x < L.panel.x1 && y > L.panel.y0 && y < L.panel.y1) return { type: 'panel' };
    var I = JC.items;
    for (var i = 0; i < L.slots.length; i++) {
      var S = L.slots[i];
      if (i >= 4 && !(I && I.capsLost() > 0)) continue;
      if (Math.hypot(x - S.x, y - S.y) < S.r * 1.25) return { type: 'slot', i: i };
    }
    if (x > L.basket.x0 && x < L.basket.x1 && y > L.basket.y0 && y < L.basket.y1) return { type: 'panel' };
    return null;
  };

  /* ---------- 描く ---------- */
  function rr(ctx, x0, y0, x1, y1, r) {
    ctx.beginPath(); ctx.moveTo(x0 + r, y0); ctx.lineTo(x1 - r, y0); ctx.quadraticCurveTo(x1, y0, x1, y0 + r); ctx.lineTo(x1, y1 - r);
    ctx.quadraticCurveTo(x1, y1, x1 - r, y1); ctx.lineTo(x0 + r, y1); ctx.quadraticCurveTo(x0, y1, x0, y1 - r); ctx.lineTo(x0, y0 + r); ctx.quadraticCurveTo(x0, y0, x0 + r, y0); ctx.closePath();
  }
  UI.rr = rr;
  function circle(ctx, x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r), 0, U.TAU); ctx.fillStyle = fill; ctx.fill(); }

  var BCOL = { go: ['#3cb860', '#2a8a46', '#8ee6a8'], stop: ['#f2b630', '#c48a1a', '#ffe08a'], rev: ['#8a5ad8', '#6440a8', '#c8a8f8'] };
  function button(ctx, b, B, G, t) {
    var st = G.btn[b], on = G.canUse(b), press = st.down ? 1 : 0, nope = G.nopeT[b];
    var x = B.x + (nope > 0 ? Math.sin(nope * 40) * 5 * L.s * nope : 0), y = B.y + press * 3 * L.s, r = B.r * (1 - 0.06 * press);
    var c = BCOL[b];
    /* 合図：いま押すとよいボタンがやさしく光る */
    var hint = UI.hint === b;
    if (hint) {
      for (var i = 0; i < 2; i++) {
        var u = (t * 0.7 + i * 0.5) % 1;
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * (1 - u)).toFixed(3) + ')'; ctx.lineWidth = 3 * L.s;
        ctx.beginPath(); ctx.arc(B.x, B.y, r * (1.05 + u * 0.45), 0, U.TAU); ctx.stroke();
      }
    }
    circle(ctx, x, y + 4 * L.s * (1 - press), r, 'rgba(20,30,50,0.35)');
    circle(ctx, x, y, r, on ? c[1] : '#7a8088');
    circle(ctx, x, y - r * 0.06, r * 0.9, on ? c[0] : '#a3a9b0');
    ctx.save(); ctx.globalAlpha = 0.35; circle(ctx, x - r * 0.25, y - r * 0.38, r * 0.35, '#ffffff'); ctx.restore();
    /* 長押しの輪 */
    if (st.down && st.t > 0.1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4 * L.s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y, r * 1.08, -Math.PI / 2, -Math.PI / 2 + U.TAU * U.sat((st.t - 0.1) / 0.25)); ctx.stroke();
    }
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var k = r * 0.42;
    if (b === 'go') {
      ctx.beginPath(); ctx.moveTo(x - k * 0.55, y - k * 0.95); ctx.lineTo(x + k * 1.0, y); ctx.lineTo(x - k * 0.55, y + k * 0.95); ctx.closePath(); ctx.fill();
      ctx.lineWidth = k * 0.25; ctx.stroke();
      /* チェーンを速くしたぶん（モーターの熱）を小さな点で */
      var heat = G.motor.heat;
      if (heat > 0.05 && !G.motor.broken) for (i = 0; i < 4; i++) circle(ctx, x - r * 0.45 + i * r * 0.3, y + r * 0.72, r * 0.07, heat > (i + 0.5) / 4 ? (heat > 0.75 ? '#ff6a4a' : '#ffffff') : 'rgba(255,255,255,0.3)');
    } else if (b === 'rev') {
      for (i = 0; i < 2; i++) {
        var ox = x + (i ? -k * 0.5 : k * 0.55);
        ctx.beginPath(); ctx.moveTo(ox + k * 0.45, y - k * 0.75); ctx.lineTo(ox - k * 0.55, y); ctx.lineTo(ox + k * 0.45, y + k * 0.75); ctx.closePath(); ctx.fill();
      }
    } else {
      /* てのひら */
      var hw = k * 1.15, hy = y + k * 0.25;
      rr(ctx, x - hw * 0.55, hy - hw * 0.35, x + hw * 0.55, hy + hw * 0.6, hw * 0.3); ctx.fill();
      for (i = 0; i < 4; i++) {
        var fx = x - hw * 0.45 + i * hw * 0.3, fh = [0.75, 0.95, 0.9, 0.7][i];
        rr(ctx, fx - hw * 0.12, hy - hw * (0.3 + fh), fx + hw * 0.12, hy, hw * 0.12); ctx.fill();
      }
      ctx.save(); ctx.translate(x - hw * 0.55, hy + hw * 0.05); ctx.rotate(-0.7); rr(ctx, -hw * 0.12, -hw * 0.55, hw * 0.12, hw * 0.05, hw * 0.12); ctx.fill(); ctx.restore();
    }
  }

  /* ---------- 小さな絵（スタンプ・吹き出し） ---------- */
  function face(ctx, x, y, r, mood) {
    circle(ctx, x, y, r, '#ffe08a');
    ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = Math.max(1, r * 0.12); ctx.lineCap = 'round';
    if (mood === 'sleep') {
      ctx.beginPath(); ctx.moveTo(x - r * 0.5, y - r * 0.1); ctx.lineTo(x - r * 0.2, y - r * 0.1); ctx.moveTo(x + r * 0.2, y - r * 0.1); ctx.lineTo(x + r * 0.5, y - r * 0.1); ctx.stroke();
      circle(ctx, x, y + r * 0.4, r * 0.15, '#6a4a2a');
    } else {
      circle(ctx, x - r * 0.33, y - r * 0.15, r * 0.11, '#6a4a2a'); circle(ctx, x + r * 0.33, y - r * 0.15, r * 0.11, '#6a4a2a');
      ctx.beginPath(); ctx.arc(x, y + r * 0.1, r * 0.42, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
  }
  function star(ctx, x, y, r, col) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; if (i) ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else ctx.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  }
  UI.star = star;
  function heart(ctx, x, y, r, col) {
    ctx.beginPath(); ctx.moveTo(x, y + r * 0.8);
    ctx.bezierCurveTo(x - r * 1.3, y - r * 0.1, x - r * 0.6, y - r * 1.0, x, y - r * 0.35);
    ctx.bezierCurveTo(x + r * 0.6, y - r * 1.0, x + r * 1.3, y - r * 0.1, x, y + r * 0.8);
    ctx.fillStyle = col; ctx.fill();
  }
  UI.heart = heart;
  function arrow(ctx, x0, y0, x1, y1, w, col) {
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    var a = Math.atan2(y1 - y0, x1 - x0), h = w * 2.2;
    ctx.beginPath(); ctx.moveTo(x1 + Math.cos(a) * h * 0.6, y1 + Math.sin(a) * h * 0.6);
    ctx.lineTo(x1 + Math.cos(a + 2.3) * h, y1 + Math.sin(a + 2.3) * h); ctx.lineTo(x1 + Math.cos(a - 2.3) * h, y1 + Math.sin(a - 2.3) * h); ctx.closePath(); ctx.fill();
  }
  function miniTrain(ctx, x, y, r, col) {
    rr(ctx, x - r * 0.75, y - r * 0.2, x + r * 0.75, y + r * 0.25, r * 0.12); ctx.fillStyle = col; ctx.fill();
    circle(ctx, x - r * 0.4, y - r * 0.32, r * 0.13, '#5a3a2a'); circle(ctx, x + r * 0.15, y - r * 0.32, r * 0.13, '#5a3a2a');
    circle(ctx, x - r * 0.45, y + r * 0.3, r * 0.1, '#333'); circle(ctx, x + r * 0.45, y + r * 0.3, r * 0.1, '#333');
  }
  function hill(ctx, x, y, r, col) {
    ctx.beginPath(); ctx.moveTo(x - r * 0.9, y + r * 0.5); ctx.quadraticCurveTo(x, y - r * 1.1, x + r * 0.9, y + r * 0.5); ctx.strokeStyle = col; ctx.lineWidth = r * 0.14; ctx.stroke();
  }
  function loopIcon(ctx, x, y, r, col) {
    ctx.strokeStyle = col; ctx.lineWidth = r * 0.14; ctx.beginPath(); ctx.arc(x, y - r * 0.1, r * 0.5, 0, U.TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - r * 0.9, y + r * 0.42); ctx.lineTo(x + r * 0.9, y + r * 0.42); ctx.stroke();
  }
  function wrench(ctx, x, y, r, col) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.8);
    ctx.strokeStyle = col; ctx.lineCap = 'round';
    ctx.lineWidth = r * 0.26; ctx.beginPath(); ctx.moveTo(0, -r * 0.1); ctx.lineTo(0, r * 0.8); ctx.stroke();
    ctx.lineWidth = r * 0.22; ctx.beginPath(); ctx.arc(0, -r * 0.42, r * 0.27, -Math.PI / 2 + 0.75, -Math.PI / 2 - 0.75 + U.TAU); ctx.stroke();
    ctx.restore();
  }
  UI.wrench = wrench;
  /* スタンプの絵（白い丸の中） */
  function stampIcon(ctx, k, x, y, r, on) {
    var c = on ? COL[k] : '#9aa3ab', I = JC.items, w = '#ffffff';
    ctx.save();
    if (!on) ctx.globalAlpha = 0.55;
    switch (k) {
      case 'normal': face(ctx, x, y, r * 0.72, 'smile'); break;
      case 'great': star(ctx, x, y + r * 0.05, r * 0.85, on ? '#f2b630' : c); break;
      case 'calm': face(ctx, x, y, r * 0.72, 'sleep'); break;
      case 'fell': if (I) I.drawIcon(ctx, 'bear', x + r * 0.15, y + r * 0.2, r * 1.0, { ang: 0.5, grey: !on }); arrow(ctx, x - r * 0.55, y - r * 0.6, x - r * 0.55, y + r * 0.2, r * 0.13, c); break;
      case 'found': heart(ctx, x, y, r * 0.75, on ? '#f06a9a' : c); break;
      case 'balloon': if (I) I.drawIcon(ctx, 'balloon', x, y, r * 1.2, { grey: !on }); break;
      case 'rollback': hill(ctx, x, y + r * 0.2, r, '#6a7a5a'); miniTrain(ctx, x + r * 0.2, y - r * 0.35, r * 0.45, c); arrow(ctx, x + r * 0.1, y - r * 0.05, x + r * 0.7, y + r * 0.35, r * 0.11, c); break;
      case 'recover': hill(ctx, x, y + r * 0.2, r, '#6a7a5a'); miniTrain(ctx, x, y - r * 0.55, r * 0.5, c); arrow(ctx, x - r * 0.7, y + r * 0.4, x - r * 0.3, y - r * 0.15, r * 0.11, c); break;
      case 'view':
        circle(ctx, x - r * 0.3, y, r * 0.3, c); circle(ctx, x + r * 0.3, y, r * 0.3, c);
        circle(ctx, x - r * 0.3, y, r * 0.15, w); circle(ctx, x + r * 0.3, y, r * 0.15, w); break;
      case 'upside': loopIcon(ctx, x, y, r, c); if (I) I.drawIcon(ctx, 'cap', x, y - r * 0.55, r * 0.5, { ang: Math.PI, col: '#e8423c', grey: !on }); break;
      case 'airtime': miniTrain(ctx, x, y + r * 0.4, r * 0.6, c); arrow(ctx, x - r * 0.3, y, x - r * 0.3, y - r * 0.7, r * 0.1, c); arrow(ctx, x + r * 0.3, y, x + r * 0.3, y - r * 0.7, r * 0.1, c); break;
      case 'super':
        ctx.beginPath(); ctx.moveTo(x + r * 0.15, y - r * 0.85); ctx.lineTo(x - r * 0.45, y + r * 0.1); ctx.lineTo(x - r * 0.02, y + r * 0.1); ctx.lineTo(x - r * 0.2, y + r * 0.85);
        ctx.lineTo(x + r * 0.45, y - r * 0.15); ctx.lineTo(x + r * 0.02, y - r * 0.15); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); break;
      case 'revhill': hill(ctx, x, y + r * 0.25, r, '#6a7a5a'); arrow(ctx, x + r * 0.5, y - r * 0.4, x - r * 0.5, y - r * 0.4, r * 0.14, c); break;
      case 'revloop': loopIcon(ctx, x, y, r, c); arrow(ctx, x + r * 0.35, y + r * 0.75, x - r * 0.45, y + r * 0.75, r * 0.12, c); break;
      case 'repair': wrench(ctx, x, y, r * 0.85, c); break;
      case 'bump': miniTrain(ctx, x - r * 0.42, y + r * 0.2, r * 0.42, '#1f5fbf'); miniTrain(ctx, x + r * 0.42, y + r * 0.2, r * 0.42, '#e0662a'); star(ctx, x, y - r * 0.4, r * 0.35, on ? '#ffd23c' : c); break;
    }
    ctx.restore();
  }
  UI.stampIcon = stampIcon;

  function drawStamps(ctx, t) {
    var S = L.stamps;
    var a = S[0], b = S[S.length - 1];
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    rr(ctx, a.x - a.r - 7 * L.s, a.y - a.r - 7 * L.s, b.x + b.r + 7 * L.s, b.y + b.r + 7 * L.s, 12 * L.s); ctx.fill();
    for (var i = 0; i < S.length; i++) {
      var k = UI.STAMPS[i], on = !!UI.data.stamps[k], p = S[i];
      var popping = false;
      for (var j = 0; j < pops.length; j++) if (pops[j].k === k && pops[j].t < 2.4) popping = true;
      circle(ctx, p.x, p.y, p.r, on && !popping ? '#ffffff' : 'rgba(255,255,255,0.45)');
      if (on && !popping) { ctx.strokeStyle = COL[k]; ctx.lineWidth = 2 * L.s; ctx.beginPath(); ctx.arc(p.x, p.y, p.r - 1, 0, U.TAU); ctx.stroke(); }
      stampIcon(ctx, k, p.x, p.y, p.r * 0.8, on && !popping);
    }
    /* 新しいスタンプ：まんなかで大きく → 場所へ飛んでいく */
    for (i = pops.length - 1; i >= 0; i--) {
      var P = pops[i]; P.t += UI.dt;
      if (P.t > 2.4) { glints.push({ x: slotOfStamp(P.k).x, y: slotOfStamp(P.k).y, t: 0 }); pops.splice(i, 1); continue; }
      if (i > 0 && pops[i - 1].t < 1.0) { P.t = Math.min(P.t, 0.001); continue; }  /* 順番に */
      var sp = slotOfStamp(P.k), cx = cam.W * 0.5, cy = cam.H * 0.3, R = 56 * L.s;
      var grow = U.easeOut(P.t / 0.4), fly = U.smooth((P.t - 1.6) / 0.8);
      var x = U.lerp(cx, sp.x, fly), y = U.lerp(cy, sp.y, fly) - Math.sin(fly * Math.PI) * 60 * L.s, r = U.lerp(R * (0.3 + 0.7 * grow) * (1 + 0.15 * Math.sin(Math.min(1, P.t / 0.6) * Math.PI)), sp.r, fly);
      /* きらきら */
      if (fly < 0.5) for (j = 0; j < 8; j++) { var an = j / 8 * U.TAU + P.t * 1.5, dd = r * (1.35 + 0.15 * Math.sin(P.t * 6 + j)); star(ctx, x + Math.cos(an) * dd, y + Math.sin(an) * dd, r * 0.13 * (1 - fly * 2), '#fff6b0'); }
      circle(ctx, x, y + r * 0.08, r * 1.02, 'rgba(0,0,0,0.12)');
      circle(ctx, x, y, r, '#ffffff');
      ctx.strokeStyle = COL[P.k]; ctx.lineWidth = Math.max(2, r * 0.08); ctx.beginPath(); ctx.arc(x, y, r * 0.92, 0, U.TAU); ctx.stroke();
      stampIcon(ctx, P.k, x, y, r * 0.8, true);
    }
    for (i = glints.length - 1; i >= 0; i--) {
      var G2 = glints[i]; G2.t += UI.dt; if (G2.t > 0.7) { glints.splice(i, 1); continue; }
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * (1 - G2.t / 0.7)).toFixed(3) + ')'; ctx.lineWidth = 2.5 * L.s;
      ctx.beginPath(); ctx.arc(G2.x, G2.y, (14 + 22 * G2.t) * L.s, 0, U.TAU); ctx.stroke();
    }
  }
  UI.popping = function () { return pops.length > 0; };

  /* ---------- 吹き出し（列車の上） ---------- */
  var sp = { x: 0, y: 0, d: 0 };
  function bubble(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x - r * 0.55, y + r * 1.05, r * 0.2, 0, U.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x - r * 0.8, y + r * 1.45, r * 0.11, 0, U.TAU); ctx.fill();
  }
  function drawEmote(ctx, tr, t) {
    var e = tr.emote; if (!e) return;
    var p = JC.game.trainScreen(tr, sp);
    if (p.d < 1 || p.x < -60 || p.x > cam.W + 60 || p.y < -60 || p.y > cam.H + 60) return;
    var a = U.sat(e.t / 0.25) * U.sat((e.dur - e.t) / 0.4), R = 26 * L.s * (0.6 + 0.4 * U.easeOut(e.t / 0.35));
    var x = U.clamp(p.x, 50, cam.W - 50), y = U.clamp(p.y - 30 * L.s - 6 * Math.sin(e.t * 3) * L.s, 70 * L.s, cam.H - 60);
    ctx.save(); ctx.globalAlpha = a;
    var i;
    switch (e.kind) {
      case 'oops':
        for (i = 0; i < 3; i++) {
          var dx = (i - 1) * R * 0.8, dy = -Math.abs(i - 1) * R * 0.3 + (e.t * 20 % 10) * 0.3;
          ctx.fillStyle = '#7ac8f0'; ctx.beginPath(); ctx.moveTo(x + dx, y + dy - R * 0.55);
          ctx.quadraticCurveTo(x + dx + R * 0.35, y + dy, x + dx, y + dy + R * 0.25); ctx.quadraticCurveTo(x + dx - R * 0.35, y + dy, x + dx, y + dy - R * 0.55); ctx.fill();
        }
        break;
      case 'yay': case 'star':
        for (i = 0; i < (e.kind === 'star' ? 5 : 3); i++) {
          var an = -Math.PI / 2 + (i - (e.kind === 'star' ? 2 : 1)) * 0.55, d = R * (1.0 + 0.25 * Math.sin(t * 5 + i));
          star(ctx, x + Math.cos(an) * d, y + R * 0.5 + Math.sin(an) * d, R * (e.kind === 'star' ? 0.42 : 0.34), i % 2 ? '#ffd23c' : '#fff3a0');
        }
        break;
      case 'note':
        for (i = 0; i < 2; i++) {
          var nx = x + (i ? R * 0.6 : -R * 0.5), ny = y - (i ? R * 0.3 : 0) + Math.sin(t * 4 + i * 2) * 4;
          ctx.fillStyle = i ? '#f06a9a' : '#2f8fd8'; ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = R * 0.1;
          ctx.beginPath(); ctx.ellipse(nx, ny + R * 0.35, R * 0.22, R * 0.16, -0.4, 0, U.TAU); ctx.fill();
          ctx.beginPath(); ctx.moveTo(nx + R * 0.19, ny + R * 0.3); ctx.lineTo(nx + R * 0.19, ny - R * 0.4); ctx.quadraticCurveTo(nx + R * 0.45, ny - R * 0.25, nx + R * 0.5, ny - R * 0.05); ctx.stroke();
        }
        break;
      case 'sleepy':
        bubble(ctx, x, y - R * 0.2, R * 0.95); face(ctx, x, y - R * 0.2, R * 0.62, 'sleep');
        break;
      case 'dizzy':
        ctx.strokeStyle = '#8a5ad8'; ctx.lineWidth = R * 0.11; ctx.lineCap = 'round';
        for (i = 0; i < 2; i++) {
          var cx2 = x + (i ? R * 0.6 : -R * 0.6), rot = t * 5 * (i ? 1 : -1);
          ctx.beginPath();
          for (var k = 0; k <= 24; k++) { var aa = rot + k * 0.45, rad = R * 0.04 + k * R * 0.018; if (k) ctx.lineTo(cx2 + Math.cos(aa) * rad, y + Math.sin(aa) * rad); else ctx.moveTo(cx2 + Math.cos(aa) * rad, y + Math.sin(aa) * rad); }
          ctx.stroke();
        }
        for (i = 0; i < 3; i++) { var a3 = t * 3 + i * U.TAU / 3; star(ctx, x + Math.cos(a3) * R * 1.2, y + R * 0.5 + Math.sin(a3) * R * 0.35, R * 0.22, '#ffd23c'); }
        break;
      case 'search':
        bubble(ctx, x, y - R * 0.2, R * 1.05);
        var I = JC.items, lk = I ? I.firstLostKind(tr) : null;
        if (lk && I) I.drawIcon(ctx, lk, x, y - R * 0.2, R * 1.3, {});
        else heart(ctx, x, y - R * 0.2, R * 0.6, '#f06a9a');
        break;
      case 'heart':
        for (i = 0; i < 3; i++) heart(ctx, x + (i - 1) * R * 0.85, y - Math.abs(i - 1) * R * 0.3 - (e.t * 12 % 8), R * 0.42, i === 1 ? '#f06a9a' : '#ff9ac0');
        break;
    }
    ctx.restore();
  }

  /* 止めて景色を見ているとき：乗っている人の目（先頭の車両の前の部分と、手） */
  function povOverlay(ctx, G, t) {
    var k = U.smooth(G.view.k); if (k < 0.03) return;
    var W = cam.W, H = cam.H, tr = G.trains[G.feature], pal = tr.pal;
    ctx.save(); ctx.globalAlpha = k;
    var top = H * (1 - 0.13 * k);
    ctx.fillStyle = pal.body;
    ctx.beginPath(); ctx.moveTo(-10, H + 5); ctx.lineTo(-10, top + 18); ctx.quadraticCurveTo(W * 0.5, top - 26, W + 10, top + 18); ctx.lineTo(W + 10, H + 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = pal.stripe;
    ctx.beginPath(); ctx.moveTo(-10, top + 34); ctx.quadraticCurveTo(W * 0.5, top - 8, W + 10, top + 34); ctx.lineTo(W + 10, top + 44); ctx.quadraticCurveTo(W * 0.5, top + 2, -10, top + 44); ctx.closePath(); ctx.fill();
    /* 手：景色を指さしたり、ふったり */
    var skin = '#f2cfb0';
    for (var i = 0; i < 2; i++) {
      var hx = W * (i ? 0.78 : 0.2) + Math.sin(t * 2.2 + i) * 14, hy = top - 30 - (i ? 40 : 10) * k - Math.abs(Math.sin(t * 3 + i * 2)) * 14;
      ctx.strokeStyle = skin; ctx.lineWidth = 22 * L.s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(W * (i ? 0.84 : 0.14), H + 20); ctx.lineTo(hx, hy); ctx.stroke();
      circle(ctx, hx, hy, 20 * L.s, skin);
      if (i) { ctx.lineWidth = 9 * L.s; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - 22 * L.s, hy - 30 * L.s); ctx.stroke(); }
    }
    ctx.restore();
  }

  /* 荷物のかご */
  function drawBasket(ctx, t) {
    var I = JC.items; if (!I) return;
    var B = L.basket;
    ctx.fillStyle = 'rgba(120,80,40,0.55)';
    rr(ctx, B.x0, B.y0, B.x1, B.y1, 16 * L.s); ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,180,0.35)'; ctx.lineWidth = 2 * L.s;
    for (var k = 1; k < 4; k++) { var yy = B.y0 + (B.y1 - B.y0) * k / 4; ctx.beginPath(); ctx.moveTo(B.x0 + 8, yy); ctx.lineTo(B.x1 - 8, yy); ctx.stroke(); }
    I.drawSlots(ctx, L, t);
  }

  UI.dt = 0; UI.hint = null;
  UI.draw = function (ctx, dt) {
    var G = JC.game, t = G.t;
    UI.dt = U.clamp(t - (UI.lastT === undefined ? t : UI.lastT), 0, 0.1); UI.lastT = t;
    UI.layout();
    povOverlay(ctx, G, t);
    for (var i = 0; i < G.trains.length; i++) drawEmote(ctx, G.trains[i], t);
    /* 合図：どのボタンを押すとよいか */
    var ct = G.ctl(), hint = null;
    if (ct && ct.state === 'load' && G.canUse('go') && (!G.started ? G.t > 2 : G.readyT > 1.5)) hint = 'go';
    if (ct && ct.state === 'run' && (G.helpT > 5 || (ct.held && ct.brakeT > 4))) hint = 'go';
    UI.hint = hint;
    ctx.fillStyle = 'rgba(25,35,55,0.32)';
    rr(ctx, L.panel.x0, L.panel.y0, L.panel.x1, L.panel.y1, 22 * L.s); ctx.fill();
    button(ctx, 'rev', L.btn.rev, G, t);
    button(ctx, 'stop', L.btn.stop, G, t);
    button(ctx, 'go', L.btn.go, G, t);
    drawBasket(ctx, t);
    drawStamps(ctx, t);
  };
})(window);
