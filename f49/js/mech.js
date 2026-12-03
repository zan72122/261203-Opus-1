/* からくり時計台 — からくりの部品：大きな歯車（金）・小さな歯車（赤）・ぜんまい（青）。
   画面の左下の木箱から、さわった順に時計台の丸窓へ飛んでいって付く（付ける順番でからくりの動きが変わる）。
   ぜんまいを付けると丸窓に鍵が出て、丸窓をさわるたびに巻ける（巻きすぎると、ぜんまいが飛び出す）。
   落ちた部品は広場ではねて転がり、さわると戻る。 */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, L = KT.L, T = KT.tower, G = T.G, cam = KT.cam, V = KT.view;
  var M = KT.mech = {};
  var PI = Math.PI, TAU = PI * 2;
  var OK = 'BSK';
  M.OK = OK;

  /* 丸窓の中の場所（窓の中心から、メートル。y は下向き） */
  var PD = {
    B: { r: 0.5, sx: -0.2, sy: 0.06, n: 24, col: [1.0, 0.80, 0.36], tray: 0.30 },
    S: { r: 0.27, sx: 0.36, sy: -0.42, n: 13, col: [0.95, 0.38, 0.30], tray: 0.62 },
    K: { r: 0.25, sx: 0.42, sy: 0.44, n: 16, col: [0.30, 0.52, 0.95], tray: 0.86 }
  };
  M.PD = PD;
  var parts = {};
  M.parts = parts;
  M.order = [];
  M.wind = 0; M.keyAng = 0; M.keyTo = 0; M.rattle = 0; M.glow = 0;

  M.reset = function () {
    ['B', 'S', 'K'].forEach(function (id) { parts[id] = { id: id, st: 'tray', t: 0, ang: Math.random() * TAU, bob: Math.random() * TAU, flash: 0 }; });
    M.order = []; M.wind = 0; M.keyAng = M.keyTo = 0;
  };
  M.reset();

  /* ---------- 画面の位置 ---------- */
  /* 時計台の座標（x, 高さ h, 手前 z）→ 画面の点 */
  function scr(x, h, z, out) {
    out = out || {};
    var s = L.D / (L.D - (z || 0));
    var bx = L.cx + x * s * L.k, by = L.hy - (h - L.eye) * s * L.k;
    out.x = (bx - cam.x) * cam.zoom + L.W * 0.5;
    out.y = (by - cam.y) * cam.zoom + L.H * 0.5;
    out.s = s * L.k * cam.zoom;           /* 1メートルの画面の長さ */
    return out;
  }
  KT.scr = scr;
  /* 画面の点 → 時計台の正面の座標（メートル） */
  KT.unscr = function (px, py) {
    var b = cam.unproj(px, py);
    return { x: (b.x - L.cx) / L.k, h: (L.yb - b.y) / L.k };
  };
  function slotScr(id, out) {
    var W = G.gearWin, p = PD[id];
    return scr(W.x + p.sx, W.h - p.sy, 0.12, out);
  }
  M.winScr = function () { return scr(G.gearWin.x, G.gearWin.h, 0.1); };

  /* 木箱（画面の左下） */
  var TR = {};
  M.layout = function () {
    var u = Math.min(L.W, L.H), w = u * 0.36, h = u * 0.15;
    TR.w = w; TR.h = h; TR.x = u * 0.035; TR.y = L.H - h - u * 0.03;
    TR.u = u;
    TR.top = TR.y + h * 0.46;            /* 前板の上のふち */
    for (var id in PD) {
      var p = PD[id];
      TR[id] = { x: TR.x + w * p.tray, y: TR.y + h * 0.36, r: u * (id === 'B' ? 0.068 : 0.048) };
    }
    return TR;
  };
  M.tray = TR;

  /* ---------- 操作 ---------- */
  M.hitTray = function (px, py) {
    M.layout();
    var best = null, bd = 1e9;
    for (var id in PD) {
      var q = TR[id], d = Math.hypot(px - q.x, py - q.y);
      if (parts[id].st === 'tray' && d < Math.max(q.r * 1.35, TR.u * 0.06) && d < bd) { best = id; bd = d; }
    }
    if (best) return { part: best };
    if (px > TR.x - 12 && px < TR.x + TR.w + 12 && py > TR.y - TR.h * 0.5 && py < TR.y + TR.h + 14) return { tray: true };
    return null;
  };
  M.attach = function (id) {
    var p = parts[id];
    if (!p || p.st !== 'tray') return false;
    M.layout();
    p.st = 'fly'; p.t = 0; p.fx = TR[id].x; p.fy = TR[id].y + Math.sin(p.bob) * 2; p.fr = TR[id].r;
    M.order.push(id);
    if (id === 'K') { M.wind = 3; M.keyTo = M.keyAng + PI * 1.5; }
    if (KT.audio) KT.audio.sfx('whoosh');
    return true;
  };
  /* 付けた部品をぜんぶ木箱にもどす */
  M.recall = function () {
    var n = 0;
    for (var id in parts) {
      var p = parts[id];
      if (p.st === 'in' || p.st === 'fly') { home(p, true); n++; }
    }
    M.order = []; M.wind = 0;
    return n;
  };
  function home(p, fromWin) {
    var o = {};
    if (fromWin) slotScr(p.id, o); else scr(p.x, p.h, p.z, o);
    p.fx = o.x; p.fy = o.y; p.fr = PD[p.id].r * o.s * (fromWin ? 1 : 1.25);
    p.st = 'home'; p.t = 0;
  }
  M.goHome = function (id) { var p = parts[id]; if (p.st !== 'tray' && p.st !== 'home') home(p, p.st === 'in' || p.st === 'fly'); };
  M.allIn = function () { return M.order.length === 3 && parts.B.st === 'in' && parts.S.st === 'in' && parts.K.st === 'in'; };
  M.complete = function () { return M.order.length === 3; };
  M.orderStr = function () { return M.order.join(''); };
  M.missing = function () { return OK.split('').filter(function (id) { return M.order.indexOf(id) < 0; }); };
  M.inTray = function () { var n = 0; for (var id in parts) if (parts[id].st === 'tray') n++; return n; };
  M.has = function (id) { return parts[id].st === 'in'; };

  /* ぜんまいを巻く（丸窓をさわる）。巻きすぎると飛び出す */
  M.windUp = function () {
    if (parts.K.st !== 'in') { M.rattle = 1; if (KT.audio) KT.audio.sfx('rattle'); return 'rattle'; }
    M.wind++; M.keyTo += PI / 2;
    if (KT.audio) KT.audio.sfx('ratchet', M.wind);
    if (M.wind >= 9) { M.popOut('K', 'boing'); M.wind = 0; return 'pop'; }
    return 'wind';
  };
  /* 部品が丸窓から飛び出す。how: 'boing'（ぜんまい）/ 'fall'（歯車が落ちる） */
  M.popOut = function (id, how) {
    var p = parts[id], W = G.gearWin, d = PD[id];
    var i = M.order.indexOf(id);
    if (how === 'boing') { if (i >= 0) M.order.splice(i, 1); }
    p.st = 'drop'; p.t = 0; p.how = how;
    p.x = W.x + d.sx; p.h = W.h - d.sy; p.z = 0.15;
    var side = Math.random() < 0.5 ? -1 : 1;
    if (how === 'boing') { p.vx = side * (2.2 + Math.random()); p.vh = 6.5; p.vz = 2.6; }
    else { p.vx = side * 0.6; p.vh = 2.2; p.vz = 1.8; p.side = side; }
    p.va = side * 6;
    if (KT.fx) KT.fx.smoke(W.x + d.sx, W.h - d.sy, 3, 0.8);
    if (KT.audio) KT.audio.sfx(how === 'boing' ? 'boing' : 'clank');
  };
  /* 広場に落ちた部品をさわる */
  M.hitDrop = function (px, py) {
    var o = {};
    for (var id in parts) {
      var p = parts[id];
      if (p.st !== 'ground' && p.st !== 'drop') continue;
      scr(p.x, p.h, p.z, o);
      if (Math.hypot(px - o.x, py - o.y) < Math.max(PD[id].r * o.s * 2.2, TR.u * 0.075)) return id;
    }
    return null;
  };
  /* 落ちた部品をはねさせて丸窓にもどす */
  M.hopBack = function (id) {
    var p = parts[id];
    if (p.st !== 'ground' && p.st !== 'drop') return false;
    p.st = 'hop'; p.t = 0; p.hx = p.x; p.hh = p.h; p.hz = p.z;
    if (KT.audio) KT.audio.sfx('hop');
    return true;
  };
  M.dropped = function () { for (var id in parts) if (parts[id].st === 'ground' || parts[id].st === 'drop') return id; return null; };
  /* 落ちた部品の画面の位置（合図の輪のため） */
  M.dropScr = function (id) { var p = parts[id]; return scr(p.x, p.h, p.z); };

  /* ---------- 動き ---------- */
  M.update = function (dt, GM) {
    M.layout();
    M.keyAng = U.approach(M.keyAng, M.keyTo, 9, dt);
    M.rattle = Math.max(0, M.rattle - dt * 2.5);
    M.glow = Math.max(0, M.glow - dt * 1.5);
    var W = G.gearWin;
    for (var id in parts) {
      var p = parts[id];
      p.bob += dt * 2.2;
      p.flash = Math.max(0, p.flash - dt * 2);
      if (p.st === 'fly') {
        p.t += dt / 0.75;
        if (p.t >= 1) {
          p.st = 'in'; p.flash = 1; M.glow = 1;
          if (KT.audio) KT.audio.sfx('clack', id);
          if (KT.fx) KT.fx.spark(W.x + PD[id].sx, W.h - PD[id].sy, 7, 1.0);
        }
      } else if (p.st === 'home') {
        p.t += dt / 0.7;
        if (p.t >= 1) { p.st = 'tray'; p.flash = 1; if (KT.audio) KT.audio.sfx('plop'); }
      } else if (p.st === 'drop') {
        p.t += dt;
        var r = PD[id].r * (p.how === 'boing' ? 1.2 : 1.25);
        p.vh -= 9.8 * dt;
        p.x += p.vx * dt; p.h += p.vh * dt; p.z += p.vz * dt;
        p.vz *= Math.exp(-dt * 1.2);
        p.ang += p.va * dt;
        if (p.h < r) {
          p.h = r;
          if (Math.abs(p.vh) > 1.2) {
            p.vh = -p.vh * 0.42; p.va = p.vx / r;
            if (KT.audio) KT.audio.sfx(p.how === 'boing' ? 'bounce' : 'clunkSoft', Math.min(1, Math.abs(p.vh) / 3));
          } else {
            p.vh = 0;
            if (p.how !== 'boing' && p.t < 3) { p.vx = U.approach(p.vx, (p.side || 1) * 1.2, 2, dt); }
            else p.vx *= Math.exp(-dt * 2.5);
            p.va = p.vx / r;
            if (Math.abs(p.x) > 3.6) p.vx *= Math.exp(-dt * 6);
            if (Math.abs(p.vx) < 0.05 && p.t > 1.2) { p.st = 'ground'; p.t = 0; }
          }
        }
        p.x = U.clamp(p.x, -6, 6);
      } else if (p.st === 'ground') {
        p.t += dt;
        /* ぜんまいは、少しして木箱にもどる */
        if (p.how === 'boing' && p.t > 0.8) home(p, false);
      } else if (p.st === 'hop') {
        p.t += dt / 1.0;
        if (p.t >= 1) {
          p.st = 'in'; p.flash = 1; M.glow = 1;
          if (KT.audio) KT.audio.sfx('clack', id);
          if (KT.fx) KT.fx.spark(W.x + PD[id].sx, W.h - PD[id].sy, 9, 1.2);
        }
      }
    }
  };

  /* ---------- 絵 ---------- */
  function css(c, k, a) { return U.css([c[0] * k, c[1] * k, c[2] * k], a); }
  /* 歯車：cf(色, 明るさ) が色の文字を返す */
  function gearShape(ctx, r, n, a, col, cf, spokes) {
    var rr = r - Math.max(0.03, r * 0.11);
    ctx.save(); ctx.rotate(a);
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var a0 = i / n * TAU, w = TAU / n;
      ctx.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr);
      ctx.lineTo(Math.cos(a0 + w * 0.2) * r, Math.sin(a0 + w * 0.2) * r);
      ctx.lineTo(Math.cos(a0 + w * 0.5) * r, Math.sin(a0 + w * 0.5) * r);
      ctx.lineTo(Math.cos(a0 + w * 0.7) * rr, Math.sin(a0 + w * 0.7) * rr);
    }
    ctx.closePath();
    var gr = ctx.createLinearGradient(-r, -r, r, r);
    gr.addColorStop(0, cf(col, 1.15)); gr.addColorStop(0.45, cf(col, 0.85)); gr.addColorStop(1, cf(col, 0.45));
    ctx.fillStyle = gr; ctx.fill();
    ctx.lineWidth = r * 0.025; ctx.strokeStyle = cf(col, 0.3); ctx.stroke();
    if (spokes) {
      var ri = rr * 0.8, rh = r * 0.24;
      ctx.fillStyle = cf([0.1, 0.07, 0.05], 1);
      for (var k = 0; k < spokes; k++) {
        var b0 = k / spokes * TAU + 0.2, b1 = (k + 1) / spokes * TAU - 0.2;
        ctx.beginPath(); ctx.arc(0, 0, ri, b0, b1); ctx.arc(0, 0, rh, b1 - 0.1, b0 + 0.1, true); ctx.closePath(); ctx.fill();
      }
    }
    ctx.beginPath(); ctx.arc(0, 0, r * 0.15, 0, TAU); ctx.fillStyle = cf([0.75, 0.75, 0.78], 1); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.06, 0, TAU); ctx.fillStyle = cf([0.25, 0.25, 0.28], 1); ctx.fill();
    ctx.restore();
  }
  /* ぜんまい：青い筒に銀のうずまき */
  function springShape(ctx, r, turns, a, col, cf) {
    ctx.save(); ctx.rotate(a);
    var n = 18, rr = r * 0.88;
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var a0 = i / n * TAU, w = TAU / n;
      ctx.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr); ctx.lineTo(Math.cos(a0 + w * 0.25) * r, Math.sin(a0 + w * 0.25) * r);
      ctx.lineTo(Math.cos(a0 + w * 0.5) * r, Math.sin(a0 + w * 0.5) * r); ctx.lineTo(Math.cos(a0 + w * 0.75) * rr, Math.sin(a0 + w * 0.75) * rr);
    }
    ctx.closePath(); ctx.fillStyle = cf([0.85, 0.72, 0.35], 0.9); ctx.fill();
    var gr = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.05, 0, 0, rr);
    gr.addColorStop(0, cf(col, 1.3)); gr.addColorStop(0.7, cf(col, 0.85)); gr.addColorStop(1, cf(col, 0.5));
    ctx.beginPath(); ctx.arc(0, 0, rr * 0.94, 0, TAU); ctx.fillStyle = gr; ctx.fill();
    /* うずまき */
    ctx.beginPath();
    var m = 60, rmax = rr * 0.82;
    for (i = 0; i <= m; i++) { var u = i / m, an = u * turns * TAU, rad = r * 0.12 + (rmax - r * 0.12) * u; ctx.lineTo(Math.cos(an) * rad, Math.sin(an) * rad); }
    ctx.strokeStyle = cf([0.92, 0.93, 0.97], 1); ctx.lineWidth = r * 0.07; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.13, 0, TAU); ctx.fillStyle = cf([0.8, 0.8, 0.84], 1); ctx.fill();
    ctx.restore();
  }
  /* ねじの鍵（手前に出た持ち手） */
  function keyShape(ctx, r, a, cf) {
    ctx.save(); ctx.rotate(a);
    var col = [1.0, 0.82, 0.4];
    ctx.fillStyle = cf([0.2, 0.14, 0.05], 1);
    ctx.beginPath(); ctx.ellipse(r * 0.08, r * 0.1, r * 1.0, r * 0.42, 0, 0, TAU); ctx.globalAlpha = 0.3; ctx.fill(); ctx.globalAlpha = 1;
    var gr = ctx.createLinearGradient(-r, -r * 0.4, r, r * 0.4);
    gr.addColorStop(0, cf(col, 1.2)); gr.addColorStop(0.5, cf(col, 0.85)); gr.addColorStop(1, cf(col, 0.55));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.ellipse(-r * 0.55, 0, r * 0.45, r * 0.36, 0, 0, TAU); ctx.ellipse(r * 0.55, 0, r * 0.45, r * 0.36, 0, 0, TAU); ctx.fill();
    ctx.fillRect(-r * 0.3, -r * 0.14, r * 0.6, r * 0.28);
    ctx.fillStyle = cf([0.15, 0.1, 0.04], 1);
    ctx.beginPath(); ctx.ellipse(-r * 0.6, 0, r * 0.2, r * 0.15, 0, 0, TAU); ctx.ellipse(r * 0.6, 0, r * 0.2, r * 0.15, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, TAU); ctx.fillStyle = cf(col, 1.25); ctx.fill();
    ctx.restore();
  }
  function drawPart(ctx, id, r, a, cf, wind) {
    var d = PD[id];
    if (id === 'K') springShape(ctx, r, 2.2 + (wind === undefined ? 3 : wind) * 0.45, a, d.col, cf);
    else gearShape(ctx, r, d.n, a, d.col, cf, id === 'B' ? 5 : 0);
  }
  M.drawPart = drawPart;

  /* 丸窓の中（時計台の座標で）。o: { stall 0..1, shake, wobble } */
  M.drawWindow = function (ctx, gearA, esc, lamps, o, t) {
    var F = KT.figs, W = G.gearWin, cx = W.x, cy = -W.h, R = W.r, i;
    F.useTint('c');
    var cf = F.C;
    o = o || {};
    ctx.save();
    var sh = (o.shake || 0) + M.rattle * 0.03;
    if (sh > 0) ctx.translate(Math.sin(t * 60) * sh, Math.cos(t * 47) * sh * 0.6);
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
    var bg = ctx.createRadialGradient(cx - 0.1, cy - 0.1, 0.05, cx, cy, R);
    bg.addColorStop(0, cf([0.22, 0.17, 0.12], 1 + lamps * 1.5)); bg.addColorStop(1, cf([0.07, 0.05, 0.04], 1 + lamps));
    ctx.fillStyle = bg; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    /* 奥の板の飾り（同心円）と軸の穴 */
    ctx.strokeStyle = cf([0.3, 0.22, 0.12], 1 + lamps); ctx.lineWidth = 0.012;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.72, 0, TAU); ctx.stroke();
    for (var id in PD) {
      var d = PD[id];
      ctx.beginPath(); ctx.arc(cx + d.sx, cy + d.sy, d.r * 0.92, 0, TAU);
      ctx.setLineDash([0.04, 0.04]); ctx.strokeStyle = cf([0.6, 0.48, 0.3], 0.55 + lamps * 0.6); ctx.lineWidth = 0.02; ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(cx + d.sx, cy + d.sy, 0.04, 0, TAU); ctx.fillStyle = cf([0.6, 0.6, 0.62], 1); ctx.fill();
    }
    /* がんぎ車（いつも動いている）とアンクル */
    var ex = cx - 0.47, ey = cy - 0.45;
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(esc * TAU / 15 + gearA * 3);
    ctx.beginPath();
    for (i = 0; i < 15; i++) {
      var a0 = i / 15 * TAU;
      ctx.lineTo(Math.cos(a0) * 0.12, Math.sin(a0) * 0.12); ctx.lineTo(Math.cos(a0 + 0.3) * 0.18, Math.sin(a0 + 0.3) * 0.18); ctx.lineTo(Math.cos(a0 + 0.42) * 0.12, Math.sin(a0 + 0.42) * 0.12);
    }
    ctx.closePath(); ctx.fillStyle = cf([0.86, 0.66, 0.3], 0.8); ctx.fill();
    ctx.restore();
    var rock = Math.sin(esc * PI) * 0.12;
    ctx.save(); ctx.translate(ex, ey - 0.24); ctx.rotate(rock);
    ctx.strokeStyle = cf([0.55, 0.55, 0.58], 1); ctx.lineWidth = 0.03; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.14, 0.16); ctx.lineTo(0, 0); ctx.lineTo(0.14, 0.16); ctx.moveTo(0, 0); ctx.lineTo(0, -0.18); ctx.stroke();
    ctx.restore();
    /* 付いている部品（付けた順番がちがうと、少しずれてがたつく） */
    var drawOrder = ['K', 'S', 'B'];
    for (var k = 0; k < 3; k++) {
      id = drawOrder[k];
      var p = parts[id];
      if (p.st !== 'in') continue;
      d = PD[id];
      var idx = M.order.indexOf(id), bad = idx >= 0 && idx !== OK.indexOf(id);
      var dx = 0, dy = 0, rot = 0;
      if (bad) { dx = 0.035 * (id === 'S' ? 1 : -1); dy = 0.03; rot = Math.sin(t * 5 + k) * 0.06 * (o.wobble || 0.5); }
      if (id === 'S' && o.stall) { dx += 0.09 * o.stall; dy += 0.07 * o.stall; rot += 0.4 * o.stall; }
      var ratio = id === 'B' ? 1 : id === 'S' ? -PD.B.r / PD.S.r : -PD.B.r / PD.K.r * 0.25;
      var spin = gearA * ratio;
      if (id === 'S' && o.stall) spin = gearA * ratio * (1 - o.stall);
      ctx.save(); ctx.translate(cx + d.sx + dx, cy + d.sy + dy);
      if (rot) ctx.rotate(rot);
      if (p.flash > 0) { ctx.beginPath(); ctx.arc(0, 0, d.r * (1.1 + p.flash * 0.3), 0, TAU); ctx.fillStyle = 'rgba(255,240,180,' + (0.5 * p.flash).toFixed(3) + ')'; ctx.fill(); }
      drawPart(ctx, id, d.r, spin + p.ang * 0, cf, o.wind !== undefined ? o.wind : M.wind);
      ctx.restore();
    }
    /* ガラスの映り込み */
    var rg = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rg.addColorStop(0, 'rgba(220,235,250,0.26)'); rg.addColorStop(0.35, 'rgba(220,235,250,0.05)'); rg.addColorStop(0.6, 'rgba(220,235,250,0.0)'); rg.addColorStop(1, 'rgba(220,235,250,0.09)');
    ctx.fillStyle = rg; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.84, PI * 1.08, PI * 1.42); ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 0.035; ctx.stroke();
    if (M.glow > 0) {
      ctx.globalCompositeOperation = 'lighter';
      var gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      gg.addColorStop(0, 'rgba(255,220,150,' + (0.35 * M.glow).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = gg; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
    /* 巻き具合のあかり（窓のふちの下に9つ） */
    for (i = 0; i < 9; i++) {
      var an = PI * (0.18 + 0.64 * (1 - i / 8)), rx = cx + Math.cos(an) * (R + 0.13), ry = cy + Math.sin(an) * (R + 0.13);
      var on = M.has('K') && i < M.wind;
      var lc = !on ? [0.25, 0.22, 0.2] : i < 5 ? [1.0, 0.85, 0.35] : i < 7 ? [1.0, 0.55, 0.2] : [1.0, 0.3, 0.25];
      ctx.beginPath(); ctx.arc(rx, ry, 0.045, 0, TAU); ctx.fillStyle = on ? U.css(lc) : cf(lc, 1); ctx.fill();
      if (on) { ctx.beginPath(); ctx.arc(rx, ry, 0.09, 0, TAU); ctx.fillStyle = U.css(lc, 0.25); ctx.fill(); }
    }
    /* ねじの鍵（ぜんまいが付いているとき、手前に出る） */
    if (parts.K.st === 'in') {
      var dk = PD.K;
      ctx.save(); ctx.translate(cx + dk.sx + 0.02, cy + dk.sy + 0.02);
      keyShape(ctx, 0.3, M.keyAng, cf);
      ctx.restore();
    }
  };

  /* 広場に落ちた・はねている部品（時計台の座標で、遠近あり） */
  M.drawWorld = function (ctx, t) {
    var F = KT.figs, cf = F.C;
    F.useTint('c');
    for (var id in parts) {
      var p = parts[id];
      if (p.st !== 'drop' && p.st !== 'ground' && p.st !== 'hop') continue;
      var x = p.x, h = p.h, z = p.z, a = p.ang;
      if (p.st === 'hop') {
        var u = U.easeInOut(p.t), W = G.gearWin, d = PD[id];
        x = U.lerp(p.hx, W.x + d.sx, u); z = U.lerp(p.hz, 0.12, u);
        h = U.lerp(p.hh, W.h - d.sy, u) + Math.sin(u * PI) * 3.2;
        a = p.ang + u * TAU * 2;
      }
      var o = F.P3(x, h, z), s = o.s;
      var r = PD[id].r * (p.st === 'hop' ? U.lerp(1.25, 1, p.t) : 1.25);
      var ox = o.x, oy = o.y;
      /* 地面の影 */
      if (p.st !== 'hop') {
        var g0 = F.P3(x, 0, z);
        ctx.fillStyle = 'rgba(30,30,40,' + (0.25 * U.sat(1.5 - (h - r))).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(g0.x, g0.y, r * s * 1.0, r * s * 0.22, 0, 0, TAU); ctx.fill();
      }
      ctx.save(); ctx.translate(ox, oy); ctx.scale(s, s);
      if (p.st === 'ground' && id !== 'K') {
        /* 合図：ふんわり光る */
        var pu = 0.5 + 0.5 * Math.sin(t * 4);
        ctx.beginPath(); ctx.arc(0, 0, r * (1.25 + pu * 0.15), 0, TAU); ctx.fillStyle = 'rgba(255,235,160,' + (0.22 + 0.15 * pu).toFixed(3) + ')'; ctx.fill();
      }
      drawPart(ctx, id, r, a, cf, 0);
      ctx.restore();
    }
  };

  /* ---------- 木箱（画面の座標） ---------- */
  function plain(c, k) { return css(c, k); }
  M.drawTray = function (ctx, t, hint, night) {
    M.layout();
    var x = TR.x, y = TR.y, w = TR.w, h = TR.h, id, p, q;
    var dk = night ? 0.62 : 1;
    function wood(k) { return css([0.62, 0.42, 0.24], k * dk); }
    ctx.save();
    /* 影 */
    ctx.fillStyle = 'rgba(20,20,30,0.28)';
    ctx.beginPath(); ctx.ellipse(x + w * 0.52, y + h * 1.0, w * 0.56, h * 0.12, 0, 0, TAU); ctx.fill();
    /* 奥の板と中 */
    ctx.fillStyle = wood(0.62); ctx.fillRect(x + w * 0.02, y + h * 0.02, w * 0.96, h * 0.5);
    ctx.fillStyle = wood(0.78); ctx.fillRect(x + w * 0.02, y + h * 0.02, w * 0.96, h * 0.07);
    ctx.fillStyle = css([0.18, 0.12, 0.07], dk); ctx.fillRect(x + w * 0.05, y + h * 0.1, w * 0.9, h * 0.38);
    /* 部品のくぼみ（ないときの形） */
    for (id in PD) {
      q = TR[id];
      ctx.beginPath(); ctx.arc(q.x, q.y + 2, q.r * 0.95, PI, TAU); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
    }
    /* 木箱にある部品 */
    for (id in PD) {
      p = parts[id]; q = TR[id];
      if (p.st !== 'tray') continue;
      var bob = Math.sin(p.bob) * 2.5 * (hint ? 1.6 : 1);
      if (hint) {
        var pu = 0.5 + 0.5 * Math.sin(t * 4 + q.x * 0.02);
        ctx.beginPath(); ctx.arc(q.x, q.y + bob, q.r * (1.25 + 0.12 * pu), 0, TAU);
        ctx.fillStyle = 'rgba(255,240,170,' + (0.18 + 0.2 * pu).toFixed(3) + ')'; ctx.fill();
      }
      if (p.flash > 0) { ctx.beginPath(); ctx.arc(q.x, q.y + bob, q.r * 1.3, 0, TAU); ctx.fillStyle = 'rgba(255,255,220,' + (0.4 * p.flash).toFixed(3) + ')'; ctx.fill(); }
      ctx.save(); ctx.translate(q.x, q.y + bob);
      drawPart(ctx, id, q.r, p.ang + Math.sin(p.bob * 0.5) * 0.15, function (c, k) { return css(c, k * dk); }, 3);
      ctx.restore();
    }
    /* 前の板 */
    var fy = TR.top;
    var gr = ctx.createLinearGradient(0, fy, 0, y + h);
    gr.addColorStop(0, wood(1.12)); gr.addColorStop(1, wood(0.82));
    ctx.fillStyle = gr; ctx.fillRect(x, fy, w, y + h - fy);
    ctx.fillStyle = wood(0.55);
    var nb = 3, ph = (y + h - fy) / nb;
    for (var i = 1; i < nb; i++) ctx.fillRect(x, fy + i * ph - 1, w, 2);
    ctx.strokeStyle = wood(0.7); ctx.lineWidth = 1;
    for (i = 0; i < 7; i++) { var yy = fy + 4 + i * (y + h - fy - 8) / 6; ctx.beginPath(); ctx.moveTo(x + w * 0.08 + (i % 3) * 9, yy); ctx.quadraticCurveTo(x + w * 0.5, yy + 2, x + w * 0.9 - (i % 2) * 12, yy - 1); ctx.stroke(); }
    ctx.fillStyle = wood(1.3); ctx.fillRect(x, fy, w, 2.5);
    /* 金具 */
    ctx.fillStyle = css([0.35, 0.33, 0.32], dk);
    ctx.fillRect(x, fy, w * 0.06, y + h - fy); ctx.fillRect(x + w * 0.94, fy, w * 0.06, y + h - fy);
    ctx.fillStyle = css([0.75, 0.72, 0.65], dk);
    for (i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + w * 0.03, fy + 6 + i * (y + h - fy - 12) / 2, 2, 0, TAU); ctx.arc(x + w * 0.97, fy + 6 + i * (y + h - fy - 12) / 2, 2, 0, TAU); ctx.fill(); }
    ctx.restore();
    /* 飛んでいる部品 */
    for (id in parts) {
      p = parts[id];
      if (p.st !== 'fly' && p.st !== 'home') continue;
      var to = {}, fx, fy2, tx, ty, r0, r1;
      if (p.st === 'fly') {
        slotScr(id, to);
        fx = p.fx; fy2 = p.fy; tx = to.x; ty = to.y; r0 = p.fr; r1 = PD[id].r * to.s;
      } else {
        q = TR[id];
        fx = p.fx; fy2 = p.fy; tx = q.x; ty = q.y; r0 = p.fr; r1 = q.r;
      }
      var u = U.easeInOut(p.t);
      var px = U.lerp(fx, tx, u), py = U.lerp(fy2, ty, u) - Math.sin(u * PI) * TR.u * 0.22;
      var rr = U.lerp(r0, r1, u);
      ctx.save(); ctx.translate(px, py);
      drawPart(ctx, id, rr, p.ang + u * TAU * 1.5, function (c, k) { return css(c, k * (night ? 0.8 : 1)); }, 3);
      ctx.restore();
    }
  };
})(window);
