/* モノレール — 操作盤（文字なし・図形だけ）
   右下：すすむ（▶▶）・ブレーキ（手のひら）・ドア・警笛、ときどきバック（↶）。下のまんなか：リセットつまみ（失敗したとき）。
   左下：速度計（カーブでは赤い所がふえる）・モーターの温度。左上：編成図（さわると色が変わる・＋−で連結）。
   上：駅に近づくと「止まる位置」のメーター。右上：スタンプ帳。 */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U, V = MR.view, TR = MR.train;
  var UI = MR.ui = {};
  var B = {}, u = 1, T = 0;
  var shakes = {}, bumps = {}, pops = [], fans = [], book = { open: false, k: 0 };
  var SLOT = 58, CW = 52, CH = 28;

  UI.reset = function () { pops.length = 0; fans.length = 0; };
  UI.shake = function (id) { if (id) shakes[id] = 0.4; };
  UI.bump = function (id) { bumps[id] = 0.35; };
  UI.fanAt = function (x, y) { fans.push({ x: x, y: y, t: 0 }); };
  UI.popStamp = function (id, first) { pops.push({ id: id, first: first, t: -0.55 * pops.length }); };
  UI.bookOpen = function () { return book.open; };
  UI.toggleBook = function (on) { book.open = on === undefined ? !book.open : on; if (MR.audio.notch) MR.audio.notch(book.open ? 2 : 1); };

  UI.layout = function () {
    var W = V.W, H = V.H;
    u = U.clamp(Math.min(W, H) / 834, 0.62, 1.35);
    B.go = { x: W - 108 * u, y: H - 112 * u, r: 68 * u };
    B.brake = { x: W - 264 * u, y: H - 84 * u, r: 55 * u };
    B.horn = { x: W - 94 * u, y: H - 268 * u, r: 42 * u };
    B.door = { x: W - 240 * u, y: H - 226 * u, r: 45 * u };
    B.back = { x: W - 400 * u, y: H - 76 * u, r: 44 * u };
    B.knob = { x: W * 0.5, y: H - 118 * u, r: 64 * u };
    B.book = { x: W - 50 * u, y: 50 * u, r: 33 * u };
    B.rem = { x: 34 * u, y: 40 * u, r: 22 * u };
    B.add = { x: 84 * u, y: 40 * u, r: 22 * u };
    B.strip = { x0: 116 * u, y: 40 * u };
  };
  /* 編成図の車両 k（0 = 先頭）の中心 */
  function carPos(k) { return { x: B.strip.x0 + (7 - k) * SLOT * u + SLOT * u / 2, y: B.strip.y }; }

  /* ---------- さわった場所 ---------- */
  function inC(b, x, y, extra) { if (!b) return false; var dx = x - b.x, dy = y - b.y; return dx * dx + dy * dy < Math.pow(b.r + (extra || 10) * u, 2); }
  UI.hit = function (x, y) {
    var G = MR.game;
    if (book.open) return 'bookclose';
    if (G.phase === 'play' && G.fault && G.fault !== 'heat' && inC(B.knob, x, y, 18)) return 'knob';
    if (G.canBack() && inC(B.back, x, y)) return 'back';
    if (inC(B.go, x, y)) return 'go';
    if (inC(B.brake, x, y)) return 'brake';
    if (inC(B.door, x, y)) return 'door';
    if (inC(B.horn, x, y)) return 'horn';
    if (inC(B.book, x, y)) return 'book';
    if (G.canCouple()) { if (inC(B.add, x, y, 6)) return 'add'; if (inC(B.rem, x, y, 6)) return 'rem'; }
    for (var k = 0; k < G.tr.nc; k++) {
      var p = carPos(k);
      if (Math.abs(x - p.x) < SLOT * u / 2 && Math.abs(y - p.y) < 30 * u) return 'car' + k;
    }
    return null;
  };

  /* ---------- 描く ---------- */
  /* 時間を進める（ゲームの時間で） */
  UI.tick = function (dt) {
    T += dt;
    for (var k in shakes) shakes[k] = Math.max(0, shakes[k] - dt);
    for (k in bumps) bumps[k] = Math.max(0, bumps[k] - dt);
    book.k = U.approach(book.k, book.open ? 1 : 0, 10, dt);
    if (pops.length) { pops[0].t += dt; for (var i = 1; i < pops.length; i++) if (pops[i].t < 0) pops[i].t = Math.min(0, pops[i].t + dt); if (pops[0].t > 2.2) pops.shift(); }
    for (i = fans.length - 1; i >= 0; i--) { fans[i].t += dt; if (fans[i].t > 0.6) fans.splice(i, 1); }
  };
  UI.draw = function (ctx) {
    var G = MR.game, tr = G.tr;
    var playing = G.phase === 'play';
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    drawStrip(ctx, G, tr, playing);
    drawGauge(ctx, G, tr);
    drawMeter(ctx, G, tr);
    var stopped = Math.abs(tr.v) < 0.2;
    button(ctx, 'go', '#36b24a', playing && !G.tail, iconGo, G.pow, 4, G.fault ? 1 : 0);
    button(ctx, 'brake', '#ee6a2c', playing, iconHand, G.brk, 3, 0);
    button(ctx, 'door', '#2f9fe0', playing && stopped, iconDoor, 0, 0, 0);
    button(ctx, 'horn', '#f2b82a', true, iconHorn, 0, 0, 0);
    if (G.canBack()) button(ctx, 'back', '#8a62d6', true, iconBack, 0, 0, 0);
    if (playing && G.fault && G.fault !== 'heat') drawKnob(ctx, G, tr);
    drawFans(ctx);
    drawHint(ctx, G, tr);
    drawBookBtn(ctx, G);
    drawPops(ctx);
    if (book.k > 0.01) drawBook(ctx, G);
    ctx.restore();
  };

  function shk(id) { var s = shakes[id] || 0; return s > 0 ? Math.sin(s * 60) * 7 * u * (s / 0.4) : 0; }
  function disc(ctx, x, y, r, col, a) {
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(x, y + r * 0.08, r * 1.02, 0, U.TAU); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.35, r * 0.72, r * 0.45, 0, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(2, r * 0.07);
    ctx.beginPath(); ctx.arc(x, y, r * 0.96, 0, U.TAU); ctx.stroke();
  }
  function button(ctx, id, col, en, icon, lev, levMax, warn) {
    var G = MR.game, b = B[id], held = G.held[id] !== undefined;
    var sc = held ? 0.9 : 1 + (bumps[id] || 0) * 0.4;
    var x = b.x + shk(id), y = b.y, r = b.r * sc;
    disc(ctx, x, y, r, col, en ? 0.95 : 0.42);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff';
    icon(ctx, x, y, r, G);
    /* 段の明かり（ノッチ・ブレーキの強さ） */
    for (var i = 0; i < levMax; i++) {
      var a = -Math.PI * 0.5 + (i - (levMax - 1) / 2) * 0.42, on = i < lev;
      var px = x + Math.cos(a) * r * 1.2, py = y + Math.sin(a) * r * 1.2;
      ctx.fillStyle = on ? '#fff6a0' : 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.arc(px, py, r * 0.085, 0, U.TAU); ctx.fill();
    }
    if (warn) {
      ctx.strokeStyle = 'rgba(255,190,60,' + (0.5 + 0.4 * Math.sin(T * 8)).toFixed(3) + ')'; ctx.lineWidth = 4 * u;
      ctx.beginPath(); ctx.arc(x, y, r * 1.08, 0, U.TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* アイコン */
  function iconGo(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.42, y - r * 0.36); ctx.lineTo(x + r * 0.02, y); ctx.lineTo(x - r * 0.42, y + r * 0.36); ctx.closePath();
    ctx.moveTo(x + r * 0.0, y - r * 0.36); ctx.lineTo(x + r * 0.44, y); ctx.lineTo(x + r * 0.0, y + r * 0.36); ctx.closePath();
    ctx.fill();
  }
  function iconHand(ctx, x, y, r) {
    var s = r / 50;
    ctx.beginPath();
    rr(ctx, x - 17 * s, y - 6 * s, 34 * s, 30 * s, 10 * s);
    var fx = [-15, -6, 3, 12];
    for (var i = 0; i < 4; i++) rr(ctx, x + fx[i] * s - 3.5 * s, y - (26 - Math.abs(i - 1.5) * 3) * s, 8 * s, 26 * s, 4 * s);
    ctx.fill();
    ctx.save(); ctx.translate(x - 17 * s, y + 6 * s); ctx.rotate(-0.7);
    ctx.beginPath(); rr(ctx, -4 * s, -18 * s, 8 * s, 22 * s, 4 * s); ctx.fill(); ctx.restore();
  }
  function iconDoor(ctx, x, y, r, G) {
    var o = G.tr.doors, w = r * 0.25, h = r * 0.82, gap = o * r * 0.22;
    ctx.fillStyle = 'rgba(255,235,170,' + (0.9 * o).toFixed(3) + ')';
    if (o > 0.02) ctx.fillRect(x - gap, y - h / 2, gap * 2, h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - gap - w, y - h / 2, w, h); ctx.fillRect(x + gap, y - h / 2, w, h);
    ctx.fillStyle = 'rgba(47,159,224,0.9)';
    ctx.fillRect(x - gap - w + w * 0.2, y - h * 0.38, w * 0.6, h * 0.34); ctx.fillRect(x + gap + w * 0.2, y - h * 0.38, w * 0.6, h * 0.34);
    /* 矢印：開いているときは「とじる」、閉じているときは「あける」向き */
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, r * 0.08);
    var ay = y + h * 0.62, dir = o > 0.5 ? -1 : 1;
    for (var sd = -1; sd <= 1; sd += 2) {
      var x0 = x + sd * r * 0.3, x1 = x + sd * r * (0.3 + 0.22 * dir);
      ctx.beginPath(); ctx.moveTo(x0, ay); ctx.lineTo(x1, ay); ctx.moveTo(x1 - sd * dir * r * 0.08, ay - r * 0.08); ctx.lineTo(x1, ay); ctx.lineTo(x1 - sd * dir * r * 0.08, ay + r * 0.08); ctx.stroke();
    }
  }
  function iconHorn(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.5, y - r * 0.12); ctx.lineTo(x - r * 0.05, y - r * 0.12); ctx.lineTo(x + r * 0.25, y - r * 0.38);
    ctx.lineTo(x + r * 0.25, y + r * 0.38); ctx.lineTo(x - r * 0.05, y + r * 0.12); ctx.lineTo(x - r * 0.5, y + r * 0.12); ctx.closePath(); ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.08);
    for (var i = 1; i <= 2; i++) { ctx.beginPath(); ctx.arc(x + r * 0.25, y, r * (0.16 + i * 0.16), -0.7, 0.7); ctx.stroke(); }
  }
  function iconBack(ctx, x, y, r) {
    ctx.lineWidth = Math.max(3, r * 0.14);
    ctx.beginPath(); ctx.arc(x + r * 0.05, y + r * 0.05, r * 0.38, -Math.PI * 0.95, Math.PI * 0.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - r * 0.55, y - r * 0.2); ctx.lineTo(x - r * 0.33, y + r * 0.12); ctx.lineTo(x - r * 0.08, y - r * 0.15); ctx.stroke();
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  UI.rr = rr;

  /* ---------- 編成図 ---------- */
  var PALA = ['#1f5fae', '#fff6ee', '#fff6ee', '#3a6fb8', '#fff6ee', '#fff6ee', '#fff6ee', '#fff6ee'];
  function drawStrip(ctx, G, tr, playing) {
    var cc = G.canCouple(), stopped = Math.abs(tr.v) < 0.3 && playing;
    /* 下じき */
    ctx.fillStyle = 'rgba(20,40,70,0.28)';
    ctx.beginPath(); rr(ctx, (cc ? 8 : B.strip.x0 - 8 * u), B.strip.y - 26 * u, (cc ? B.strip.x0 - 8 * u : 0) + 8 * SLOT * u + 16 * u, 52 * u, 16 * u); ctx.fill();
    if (cc) {
      smallBtn(ctx, 'rem', tr.nc > TR.MINC, false);
      smallBtn(ctx, 'add', tr.nc < TR.MAXC, true);
    }
    for (var k = 7; k >= 0; k--) {
      var p = carPos(k), w = CW * u, h = CH * u;
      if (k >= tr.nc) {
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5 * u; ctx.setLineDash([4 * u, 4 * u]);
        ctx.beginPath(); rr(ctx, p.x - w / 2, p.y - h / 2, w, h, 8 * u); ctx.stroke(); ctx.setLineDash([]);
        continue;
      }
      var bp = bumps['car' + k] || 0, sc = 1 + bp * 0.6;
      var dx = 0;
      if (k === tr.nc - 1 && tr.tailOff > 0) dx = -Math.min(1, tr.tailOff / 24) * SLOT * u * 0.8;
      miniCar(ctx, p.x + dx, p.y, w * sc, h * sc, tr.col[k], k === 0, k === tr.nc - 1, stopped ? 1 : 0.85, (G.lean > 0.3 ? Math.sin(T * 20) * 0.05 * G.lean : 0) + (tr.wob ? tr.wob * Math.sin(T * 9 + k) * 2 : 0));
    }
  }
  function smallBtn(ctx, id, en, plus) {
    var b = B[id], x = b.x + shk(id), y = b.y;
    disc(ctx, x, y, b.r, plus ? '#36b24a' : '#7b8a9a', en ? 0.95 : 0.4);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(3, b.r * 0.2);
    ctx.beginPath(); ctx.moveTo(x - b.r * 0.45, y); ctx.lineTo(x + b.r * 0.45, y);
    if (plus) { ctx.moveTo(x, y - b.r * 0.45); ctx.lineTo(x, y + b.r * 0.45); }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  function miniCar(ctx, x, y, w, h, ci, front, rear, a, rot) {
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); rr(ctx, -w / 2, -h / 2 + 2, w, h, h * 0.3); ctx.fill();
    ctx.fillStyle = TR.PALHEX[ci];
    ctx.beginPath();
    var nl = front ? h * 0.55 : h * 0.25, nr = rear ? h * 0.55 : h * 0.25;
    ctx.moveTo(-w / 2 + nr, -h / 2); ctx.lineTo(w / 2 - nl, -h / 2);
    ctx.quadraticCurveTo(w / 2, -h / 2, w / 2, front ? h * 0.15 : 0); ctx.lineTo(w / 2, h / 2 - h * 0.15); ctx.quadraticCurveTo(w / 2, h / 2, w / 2 - h * 0.2, h / 2);
    ctx.lineTo(-w / 2 + h * 0.2, h / 2); ctx.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - h * 0.15); ctx.lineTo(-w / 2, rear ? h * 0.15 : 0);
    ctx.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + nr, -h / 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALA[ci]; ctx.fillRect(-w / 2 + 2, h * 0.12, w - 4, h * 0.14);
    ctx.fillStyle = '#26323e';
    for (var i = 0; i < 3; i++) ctx.fillRect(-w * 0.36 + i * w * 0.26, -h * 0.28, w * 0.17, h * 0.3);
    if (front) { ctx.beginPath(); ctx.moveTo(w / 2 - nl * 0.9, -h * 0.32); ctx.lineTo(w / 2 - h * 0.08, -h * 0.05); ctx.lineTo(w / 2 - nl * 0.9, -h * 0.05); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); rr(ctx, -w / 2, -h / 2, w, h, h * 0.3); ctx.stroke();
    ctx.restore(); ctx.globalAlpha = 1;
  }

  /* ---------- 速度計・温度・カーブの合図 ---------- */
  function drawGauge(ctx, G, tr) {
    var cx = 118 * u, cy = V.H - 30 * u, R = 92 * u, vmax = 25, v = Math.abs(tr.v);
    function ang(s) { return Math.PI + Math.PI * U.clamp(s / vmax, 0, 1); }
    ctx.fillStyle = 'rgba(20,30,50,0.55)';
    ctx.beginPath(); ctx.arc(cx, cy, R + 12 * u, Math.PI, U.TAU); ctx.closePath(); ctx.fill();
    var lim = Math.min(G.vlim, G.vlimAhead || 26);
    ctx.lineWidth = 14 * u; ctx.lineCap = 'butt';
    ctx.strokeStyle = '#4fc26a'; ctx.beginPath(); ctx.arc(cx, cy, R - 4 * u, Math.PI, ang(lim)); ctx.stroke();
    if (lim < vmax) { ctx.strokeStyle = '#ef5a4a'; ctx.beginPath(); ctx.arc(cx, cy, R - 4 * u, ang(lim), U.TAU); ctx.stroke(); }
    ctx.lineCap = 'round';
    /* 目盛り */
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2 * u;
    ctx.beginPath();
    for (var s = 0; s <= vmax; s += 5) { var a = ang(s); ctx.moveTo(cx + Math.cos(a) * (R - 24 * u), cy + Math.sin(a) * (R - 24 * u)); ctx.lineTo(cx + Math.cos(a) * (R - 16 * u), cy + Math.sin(a) * (R - 16 * u)); }
    ctx.stroke();
    /* 針 */
    var na = ang(v) + (G.lean > 0.4 ? Math.sin(T * 30) * 0.03 : 0);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 5 * u;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (R - 20 * u), cy + Math.sin(na) * (R - 20 * u)); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 9 * u, 0, U.TAU); ctx.fill();
    /* 小さな列車（速さで傾く・カーブで傾く） */
    var tx = cx, ty = cy - R * 0.42;
    miniCar(ctx, tx, ty, 40 * u, 20 * u, tr.col[0], true, false, 0.95, -tr.roll * 6);
    /* カーブの合図（黄色いひし形に曲がった矢印） */
    if ((G.curveAhead || G.curve > 0.35) && G.phase === 'play') {
      var over = v > lim + 0.5, bl = over ? (Math.sin(T * 10) > 0 ? 1 : 0.35) : 0.9;
      var sx = cx + R + 40 * u, sy = cy - R * 0.75, ss = 26 * u;
      ctx.globalAlpha = bl;
      ctx.fillStyle = '#f5c518'; ctx.strokeStyle = '#3a2a00'; ctx.lineWidth = 2.5 * u;
      ctx.beginPath(); ctx.moveTo(sx, sy - ss); ctx.lineTo(sx + ss, sy); ctx.lineTo(sx, sy + ss); ctx.lineTo(sx - ss, sy); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.moveTo(sx - ss * 0.35, sy + ss * 0.45); ctx.quadraticCurveTo(sx - ss * 0.35, sy - ss * 0.3, sx + ss * 0.25, sy - ss * 0.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx + ss * 0.08, sy - ss * 0.5); ctx.lineTo(sx + ss * 0.3, sy - ss * 0.3); ctx.lineTo(sx + ss * 0.08, sy - ss * 0.1); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    /* モーターの温度（長い列車のとき） */
    if (tr.nc >= 6 || G.heat > 0.02) {
      var hx = cx + R + 40 * u, hy = cy - 6 * u, hh = 70 * u, hw = 14 * u, hk = U.clamp(G.heat, 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); rr(ctx, hx - hw / 2 - 3 * u, hy - hh - 3 * u, hw + 6 * u, hh + 6 * u, hw); ctx.fill();
      var hc = hk < 0.5 ? U.css(U.mix3([0.3, 0.6, 1], [1, 0.75, 0.2], hk * 2)) : U.css(U.mix3([1, 0.75, 0.2], [1, 0.3, 0.25], (hk - 0.5) * 2));
      ctx.fillStyle = hc; ctx.beginPath(); rr(ctx, hx - hw / 2, hy - hh * Math.max(0.12, hk), hw, hh * Math.max(0.12, hk), hw / 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hx, hy + 2 * u, hw * 0.85, 0, U.TAU); ctx.fill();
      if (hk > 0.6) { ctx.fillStyle = 'rgba(230,230,230,' + (0.4 + 0.3 * Math.sin(T * 5)).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(hx + 4 * u, hy - hh - 14 * u, 8 * u, 0, U.TAU); ctx.arc(hx - 5 * u, hy - hh - 24 * u, 6 * u, 0, U.TAU); ctx.fill(); }
    }
  }

  /* ---------- 止まる位置のメーター（駅に近づくと） ---------- */
  function mapE(e) { var s = e < 0 ? -1 : 1; return s * Math.sqrt(Math.abs(e)); }
  function drawMeter(ctx, G, tr) {
    var e = G.e, show = (G.phase === 'play' || G.phase === 'end') && e > -260 && e < 62 && (G.stK !== G.k0 || G.D > 400);
    if (!show) return;
    var x0 = Math.max(V.W * 0.45, B.strip.x0 + 8 * SLOT * u + 36 * u), x1 = V.W - 110 * u, y = 46 * u;
    if (x1 - x0 < 260 * u) { x0 = x1 - 260 * u; }
    var m0 = mapE(-260), m1 = mapE(62);
    function X(ev) { return x0 + (mapE(ev) - m0) / (m1 - m0) * (x1 - x0); }
    ctx.fillStyle = 'rgba(20,30,50,0.45)'; ctx.beginPath(); rr(ctx, x0 - 16 * u, y - 24 * u, x1 - x0 + 32 * u, 48 * u, 18 * u); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x0, y - 3 * u, x1 - x0, 6 * u);
    /* よいところ（広い順に） */
    var zones = [[6, '#bfe8a8'], [3, '#6fd06a'], [1, '#ffd84a']];
    for (var i = 0; i < zones.length; i++) { ctx.fillStyle = zones[i][1]; ctx.fillRect(X(-zones[i][0]), y - 8 * u, X(zones[i][0]) - X(-zones[i][0]), 16 * u); }
    /* 旗 */
    var fx = X(0);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(fx, y + 10 * u); ctx.lineTo(fx, y - 22 * u); ctx.stroke();
    ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.moveTo(fx, y - 22 * u); ctx.lineTo(fx + 18 * u, y - 16 * u); ctx.lineTo(fx, y - 10 * u); ctx.closePath(); ctx.fill();
    /* 列車（先頭の位置） */
    var tx = X(U.clamp(e, -260, 62));
    miniCar(ctx, tx - 18 * u, y, 36 * u, 18 * u, tr.col[0], true, false, 1, 0);
    /* 出来ばえ：星 3・2・1 */
    var lg = G.lastGrade;
    if (lg && G.t - lg.t < 30 && Math.abs(tr.v) < 0.2) {
      var n = lg.g === 'perfect' ? 3 : lg.g === 'ok' || lg.g === 'auto' ? 2 : lg.g === 'meh' ? 1 : 0;
      var k = U.easeOut(U.clamp((G.t - lg.t) / 0.5, 0, 1));
      for (i = 0; i < n; i++) star(ctx, fx + (i - (n - 1) / 2) * 30 * u, y + 40 * u, 13 * u * k * (1 + (lg.g === 'perfect' ? 0.15 * Math.sin(T * 6 + i) : 0)), '#ffd23a');
      if (n === 0) {
        /* 行きすぎ・手前すぎ：矢印で教える */
        var dir = lg.g === 'over' ? -1 : 1;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 4 * u;
        var ax = tx + dir * 20 * u + Math.sin(T * 6) * 5 * u * dir;
        ctx.beginPath(); ctx.moveTo(ax, y + 34 * u); ctx.lineTo(ax + dir * 30 * u, y + 34 * u); ctx.lineTo(ax + dir * 20 * u, y + 26 * u); ctx.moveTo(ax + dir * 30 * u, y + 34 * u); ctx.lineTo(ax + dir * 20 * u, y + 42 * u); ctx.stroke();
      }
    }
  }
  function star(ctx, x, y, r, col) {
    if (r < 0.5) return;
    ctx.fillStyle = col; ctx.strokeStyle = 'rgba(120,80,0,0.6)'; ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  /* ---------- リセットつまみ（失敗したとき） ---------- */
  function drawKnob(ctx, G, tr) {
    var b = B.knob, x = b.x + shk('knob'), y = b.y, r = b.r;
    var ok = !(G.fault === 'safety' && (tr.doorOff || tr.doors > 0.04 || G.doorT > 0.5)) && Math.abs(tr.v) < 0.05;
    var pulse = 0.5 + 0.5 * Math.sin(T * 5);
    ctx.fillStyle = 'rgba(255,180,40,' + (0.18 + 0.22 * pulse).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(x, y, r * 1.35, 0, U.TAU); ctx.fill();
    disc(ctx, x, y, r, '#8a939c', ok ? 1 : 0.6);
    /* 3つの点（回した数） */
    for (var i = 0; i < 3; i++) {
      var a = -Math.PI / 2 + i * U.TAU / 3;
      ctx.fillStyle = i < G.knob ? '#7cff7a' : 'rgba(255,255,255,0.4)';
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 1.16, y + Math.sin(a) * r * 1.16, r * 0.09, 0, U.TAU); ctx.fill();
    }
    /* つまみ（回る） */
    var ang = G.knob * U.TAU / 3 - G.knobAnim * U.TAU / 3 * 0.3 + Math.sin(G.knobSpring * 18) * 0.35 * G.knobSpring;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = '#e8ecef'; ctx.beginPath(); rr(ctx, -r * 0.2, -r * 0.72, r * 0.4, r * 1.44, r * 0.2); ctx.fill();
    ctx.fillStyle = '#ff7a3a'; ctx.beginPath(); ctx.arc(0, -r * 0.5, r * 0.11, 0, U.TAU); ctx.fill();
    ctx.restore();
    /* ランプ：赤 → 黄 → 緑 */
    var lc = G.knob >= 3 ? '#5cff6a' : G.knob >= 1 ? '#ffd23a' : '#ff6a4a';
    var lx = x, ly = y - r * 1.62;
    ctx.fillStyle = 'rgba(40,40,50,0.7)'; ctx.beginPath(); ctx.arc(lx, ly, r * 0.3, 0, U.TAU); ctx.fill();
    ctx.fillStyle = lc; ctx.beginPath(); ctx.arc(lx, ly, r * 0.22, 0, U.TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.3 * pulse;
    ctx.drawImage(MR.glow(lc), lx - r * 0.7, ly - r * 0.7, r * 1.4, r * 1.4);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  /* あおいだ手の動き（うちわ） */
  function drawFans(ctx) {
    for (var i = fans.length - 1; i >= 0; i--) {
      var f = fans[i];
      var a = Math.sin(f.t / 0.6 * Math.PI * 2) * 0.6, s = 34 * u;
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(a); ctx.globalAlpha = 1 - f.t / 0.6;
      ctx.fillStyle = '#ff8fb0'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, s, -Math.PI * 0.8, -Math.PI * 0.2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * u; ctx.stroke();
      ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 4 * u; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, s * 0.6); ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- 「ここをさわってね」の輪 ---------- */
  var HP = {};
  function hintTarget(G, tr) {
    if (G.phase === 'end') return G.endT > 8 ? { x: V.W / 2, y: V.H / 2, r: 70 * u, soft: true } : null;
    if (G.phase !== 'play') return null;
    var stopped = Math.abs(tr.v) < 0.05;
    if (G.fault === 'safety') {
      if (tr.doorOff && TR.doorScreen(tr, tr.doorOff.k, tr.doorOff.j, HP)) return { x: HP.x, y: HP.y, r: Math.max(30 * u, HP.r * 1.6) };
      if (tr.doors > 0.04 || G.doorT > 0.5) return B.door;
      return B.knob;
    }
    if (G.fault === 'estop') return stopped ? B.knob : null;
    if (G.fault === 'heat') {
      var k = Math.min(1, tr.nc - 1);
      if (TR.carScreen(tr, k, HP)) return { x: HP.cx, y: HP.cy, r: 60 * u };
      return null;
    }
    if (G.idle < 3) return null;
    var e = G.e, atStart = G.stK === G.k0 && G.D < R().LS * 0.5;
    if (atStart && stopped && Math.abs(e) < 8) {
      if (G.doorT > 0.5 && G.t > 5) return B.door;
      if (tr.doors < 0.02 && G.gate < 0.02) return B.go;
      return null;
    }
    if (!atStart && e > -160 && e < -12 && tr.v > 4) return B.brake;
    if (stopped && !atStart && Math.abs(e) <= 6 && !G.trip.opened[G.stK]) return B.door;
    if (stopped && G.canBack()) return B.back;
    if (stopped && G.idle > 4) return B.go;
    return null;
  }
  function R() { return MR.route; }
  function drawHint(ctx, G, tr) {
    if (book.open) return;
    var h = hintTarget(G, tr);
    if (!h) return;
    for (var i = 0; i < 2; i++) {
      var k = (T * 0.8 + i * 0.5) % 1;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - k) * (h.soft ? 0.5 : 1)).toFixed(3) + ')';
      ctx.lineWidth = 4 * u;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r * (1.05 + k * 0.45), 0, U.TAU); ctx.stroke();
    }
  }
  UI.hintTarget = function () { var G = MR.game; return hintTarget(G, G.tr); };

  /* ---------- スタンプ ---------- */
  function drawBookBtn(ctx, G) {
    var b = B.book, x = b.x, y = b.y, r = b.r, n = 0;
    for (var i = 0; i < G.STAMPS.length; i++) if (G.save.st[G.STAMPS[i]]) n++;
    disc(ctx, x, y, r, '#c2477a', 0.95);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); rr(ctx, x - r * 0.5, y - r * 0.42, r * 0.46, r * 0.84, r * 0.08); rr(ctx, x + r * 0.04, y - r * 0.42, r * 0.46, r * 0.84, r * 0.08); ctx.fill();
    star(ctx, x, y, r * 0.3, '#ffd23a');
    /* 集めた数を、まわりの小さな点で */
    for (i = 0; i < G.STAMPS.length; i++) {
      var a = -Math.PI / 2 + i / G.STAMPS.length * U.TAU;
      ctx.fillStyle = i < n ? '#ffd23a' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 1.22, y + Math.sin(a) * r * 1.22, r * 0.07, 0, U.TAU); ctx.fill();
    }
  }
  function drawPops(ctx) {
    if (!pops.length) return;
    var p = pops[0];
    if (p.t < 0) return;
    var cx = V.W / 2, cy = 150 * u, b = B.book, x, y, s;
    if (p.t < 0.35) { var k = U.easeOut(p.t / 0.35); x = cx; y = cy; s = 1.25 * k; }
    else if (p.t < 1.6) { x = cx; y = cy; s = 1 + 0.06 * Math.sin(p.t * 8); }
    else if (p.t < 2.2) { var k2 = U.easeInOut((p.t - 1.6) / 0.6); x = U.lerp(cx, b.x, k2); y = U.lerp(cy, b.y, k2); s = U.lerp(1, 0.4, k2); }
    else return;
    if (p.first && p.t < 1.6) {
      for (var j = 0; j < 10; j++) { var a = j / 10 * U.TAU + T, rr2 = 70 * u * (1 + 0.2 * Math.sin(T * 6 + j)); star(ctx, x + Math.cos(a) * rr2, y + Math.sin(a) * rr2, 7 * u, '#fff3a0'); }
    }
    stampIcon(ctx, p.id, x, y, 52 * u * s, false);
  }
  function drawBook(ctx, G) {
    var k = book.k, W = V.W, H = V.H;
    ctx.fillStyle = 'rgba(10,20,40,' + (0.55 * k).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    var cols = 5, rows = 4, cs = Math.min((W - 120 * u) / cols, (H - 140 * u) / rows), pw = cs * cols + 40 * u, ph = cs * rows + 40 * u;
    var px = W / 2 - pw / 2, py = H / 2 - ph / 2 + (1 - k) * 40 * u;
    ctx.globalAlpha = k;
    ctx.fillStyle = '#fff7ea'; ctx.beginPath(); rr(ctx, px, py, pw, ph, 24 * u); ctx.fill();
    ctx.strokeStyle = '#c2477a'; ctx.lineWidth = 5 * u; ctx.stroke();
    for (var i = 0; i < G.STAMPS.length; i++) {
      var id = G.STAMPS[i], c = i % cols, r = (i / cols) | 0;
      var x = px + 20 * u + cs * (c + 0.5), y = py + 20 * u + cs * (r + 0.5), got = G.save.st[id] || 0;
      stampIcon(ctx, id, x, y, cs * 0.38, !got);
      for (var d = 0; d < Math.min(3, got); d++) { ctx.fillStyle = '#c2477a'; ctx.beginPath(); ctx.arc(x + (d - 1) * 10 * u, y + cs * 0.44, 3.5 * u, 0, U.TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }

  /* スタンプの絵（丸の中に、図形だけ） */
  var SC = { perfect: '#e8a400', ok: '#3aa84a', meh: '#7a8aa0', back: '#8a62d6', safety: '#e88a1a', doorfix: '#2f9fe0', bounce: '#2fb5c0',
    lean: '#e0602a', heat: '#d0483a', lurch: '#c05a9a', long: '#3a7ad0', pass: '#4a6ae0', allnight: '#2a3a7a', rainbow: '#e04a8a',
    copy: '#d04ad0', colorful: '#f07a2a', gulls: '#3aa0d0', gullride: '#2a8ab0', melody: '#a04ad0', hanabi: '#d02a5a' };
  function stampIcon(ctx, id, x, y, r, gray) {
    ctx.save(); ctx.translate(x, y);
    var col = gray ? 'rgba(120,120,130,0.25)' : SC[id] || '#888';
    ctx.fillStyle = gray ? 'rgba(200,200,210,0.35)' : '#fff';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = r * 0.1; ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, U.TAU); ctx.stroke();
    ctx.scale(r / 50, r / 50);
    var ink = gray ? 'rgba(110,110,120,0.35)' : col;
    ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var GY = gray;
    function tri(cx, cy, w, h, c) { miniCar(ctx, cx, cy, w, h, c, true, true, GY ? 0.35 : 1, 0); }
    switch (id) {
      case 'perfect': star(ctx, -20, 6, 13, GY ? ink : '#ffd23a'); star(ctx, 0, -8, 15, GY ? ink : '#ffd23a'); star(ctx, 20, 6, 13, GY ? ink : '#ffd23a'); break;
      case 'ok': star(ctx, -12, 0, 15, GY ? ink : '#ffd23a'); star(ctx, 12, 0, 15, GY ? ink : '#ffd23a'); break;
      case 'meh': star(ctx, 0, 0, 17, GY ? ink : '#ffd23a'); break;
      case 'back': tri(4, 10, 44, 18, 0); ctx.beginPath(); ctx.arc(6, -6, 14, -Math.PI, -0.1); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-16, -14); ctx.lineTo(-8, -4); ctx.lineTo(-2, -14); ctx.stroke(); break;
      case 'safety': ctx.beginPath(); ctx.arc(0, 8, 18, Math.PI, U.TAU); ctx.fill(); ctx.fillRect(-24, 8, 48, 8); ctx.beginPath(); ctx.moveTo(-28, -18); ctx.lineTo(-20, -12); ctx.moveTo(28, -18); ctx.lineTo(20, -12); ctx.moveTo(0, -30); ctx.lineTo(0, -20); ctx.stroke(); break;
      case 'doorfix': ctx.strokeRect(-16, -24, 32, 46); ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(0, 22); ctx.stroke(); star(ctx, 22, -22, 9, GY ? ink : '#ffd23a'); break;
      case 'bounce': ctx.strokeRect(-14, -24, 28, 46); ctx.beginPath(); ctx.arc(-22, 0, 8, -1, 1); ctx.arc(-22, 0, 14, -1, 1); ctx.stroke(); ctx.beginPath(); ctx.arc(22, 0, 8, Math.PI - 1, Math.PI + 1); ctx.stroke(); break;
      case 'lean': ctx.save(); ctx.rotate(-0.35); tri(0, 0, 50, 22, 0); ctx.restore(); ctx.beginPath(); ctx.moveTo(-30, 26); ctx.lineTo(30, 26); ctx.stroke(); break;
      case 'heat': ctx.beginPath(); rr(ctx, -6, -26, 12, 36, 6); ctx.fill(); ctx.beginPath(); ctx.arc(0, 14, 10, 0, U.TAU); ctx.fill(); ctx.beginPath(); ctx.arc(18, -18, 8, 0, U.TAU); ctx.arc(24, -6, 6, 0, U.TAU); ctx.fill(); break;
      case 'lurch': ctx.beginPath(); ctx.arc(6, -10, 10, 0, U.TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-6, 24); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-22, -16); ctx.lineTo(-12, -16); ctx.moveTo(-26, -4); ctx.lineTo(-14, -4); ctx.stroke(); break;
      case 'long': for (var i = 0; i < 4; i++) miniCar(ctx, -27 + i * 18, 0, 17, 14, (i * 3) % 8, i === 3, i === 0, GY ? 0.35 : 1, 0); break;
      case 'pass': tri(8, 0, 44, 20, 0); ctx.beginPath(); ctx.moveTo(-34, -8); ctx.lineTo(-18, -8); ctx.moveTo(-38, 2); ctx.lineTo(-18, 2); ctx.moveTo(-34, 12); ctx.lineTo(-18, 12); ctx.stroke(); break;
      case 'allnight': ctx.beginPath(); ctx.arc(-10, -6, 16, 0, U.TAU); ctx.fill(); if (!GY) { ctx.fillStyle = '#fff'; } else ctx.fillStyle = 'rgba(200,200,210,0.6)'; ctx.beginPath(); ctx.arc(-3, -11, 14, 0, U.TAU); ctx.fill(); ctx.fillStyle = GY ? ink : '#ffb020'; ctx.beginPath(); ctx.arc(18, 14, 11, 0, U.TAU); ctx.fill(); break;
      case 'rainbow': var rc = ['#ff4a4a', '#ffb020', '#ffe040', '#4fd05a', '#3a9aff', '#a05ae0']; for (var j = 0; j < 6; j++) { ctx.strokeStyle = GY ? ink : rc[j]; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 14, 34 - j * 5, Math.PI, U.TAU); ctx.stroke(); } break;
      case 'copy': tri(0, -12, 44, 16, 1); tri(0, 12, 44, 16, 1); break;
      case 'colorful': var cc = ['#ff4a4a', '#ffb020', '#4fd05a', '#3a9aff', '#ff80c0', '#a05ae0']; for (var q = 0; q < 12; q++) { ctx.fillStyle = GY ? ink : cc[q % 6]; ctx.save(); ctx.translate(Math.cos(q * 2.4) * 24 * ((q % 3) / 3 + 0.4), Math.sin(q * 2.4) * 24 * ((q % 3) / 3 + 0.4)); ctx.rotate(q); ctx.fillRect(-5, -3, 10, 6); ctx.restore(); } break;
      case 'gulls': tri(0, 14, 48, 18, 0); ctx.beginPath(); ctx.moveTo(-18, -14); ctx.quadraticCurveTo(-9, -24, 0, -12); ctx.quadraticCurveTo(9, -24, 18, -14); ctx.stroke(); break;
      case 'gullride': ctx.fillRect(-30, 12, 60, 8); ctx.beginPath(); ctx.moveTo(-18, -6); ctx.quadraticCurveTo(-9, -16, 0, -4); ctx.quadraticCurveTo(9, -16, 18, -6); ctx.stroke(); ctx.beginPath(); ctx.moveTo(4, -24); ctx.quadraticCurveTo(10, -30, 16, -22); ctx.quadraticCurveTo(22, -30, 28, -24); ctx.stroke(); break;
      case 'melody': ctx.beginPath(); ctx.ellipse(-14, 14, 9, 7, -0.4, 0, U.TAU); ctx.ellipse(14, 8, 9, 7, -0.4, 0, U.TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(-6, 12); ctx.lineTo(-6, -20); ctx.lineTo(22, -26); ctx.lineTo(22, 6); ctx.stroke(); break;
      case 'hanabi': var hc = ['#ff4a4a', '#ffd23a', '#3a9aff', '#4fd05a']; for (var a = 0; a < 12; a++) { ctx.strokeStyle = GY ? ink : hc[a % 4]; ctx.beginPath(); ctx.moveTo(Math.cos(a * 0.52) * 8, Math.sin(a * 0.52) * 8); ctx.lineTo(Math.cos(a * 0.52) * 28, Math.sin(a * 0.52) * 28); ctx.stroke(); } break;
    }
    ctx.restore();
  }
  UI.stampIcon = stampIcon;
})(window);
