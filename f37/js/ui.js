/* 輪転印刷機 — 手もとの操作台（右下）・見本を大きく見る・さわる所の判定・合図の輪・夕方のおまけ
   操作台：たてのレバー（下＝止まる、上ほど速い：緑・緑・緑・黄・赤）と、赤い大きなボタン（押すと止まる、もう一度で戻る）。
   文字は使わない。色と形だけ。 */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, V = RP.view, cam = RP.cam, D = RP.draw, A = RP.art, W = RP.web;
  var G = RP.game, IK = RP.ink, TR = RP.trb, DL = RP.del, GL = RP.gal, P = RP.press, LY = RP.layout, AU = RP.audio;
  var UI = RP.ui = {};
  var ptrs = {};

  /* ---------- 操作台の形 ---------- */
  function desk() {
    var Wd = V.W, Hd = V.H, s = Math.min(Wd, Hd);
    var dw = U.clamp(s * 0.25, 150, 240), dh = dw * 1.22;
    var x1 = Wd - 8, x0 = x1 - dw, y0 = Hd - dh, y1 = Hd + 20;
    var lx = x0 + dw * 0.7, ly0 = y0 + dh * 0.16, ly1 = y0 + dh * 0.84;
    return {
      x0: x0, y0: y0, x1: x1, y1: y1, w: dw, h: dh,
      lx: lx, ly0: ly0, ly1: ly1, kr: dw * 0.12,
      ky: ly1 - (ly1 - ly0) * (G.leverPos / 5),
      bx: x0 + dw * 0.27, by: y0 + dh * 0.66, br: dw * 0.15
    };
  }
  UI.desk = desk;
  var ZONE = ['#7c8287', '#5fcf6f', '#4dc463', '#3bb955', '#f2c230', '#ef5a3c'];

  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath(); }

  function drawDesk(ctx) {
    var d = desk(), L = RP.light.c, t = G.t, i;
    /* 台（手前に立っている操作スタンドの上の面） */
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; rr(ctx, d.x0 - 2, d.y0 + 6, d.w + 4, d.h + 30, 18); ctx.fill();
    var gr = ctx.createLinearGradient(0, d.y0, 0, d.y1);
    gr.addColorStop(0, U.lit([0.5, 0.56, 0.62], 1, L)); gr.addColorStop(1, U.lit([0.34, 0.38, 0.43], 1, L));
    ctx.fillStyle = gr; rr(ctx, d.x0, d.y0, d.w, d.h + 30, 16); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(ctx, d.x0 + 4, d.y0 + 3, d.w - 8, 6, 3); ctx.fill();
    /* レバーのみぞと、段の色 */
    var sw = d.w * 0.1;
    ctx.fillStyle = '#23272b'; rr(ctx, d.lx - sw / 2, d.ly0 - sw * 0.6, sw, d.ly1 - d.ly0 + sw * 1.2, sw / 2); ctx.fill();
    for (i = 0; i <= 5; i++) {
      var y = d.ly1 - (d.ly1 - d.ly0) * i / 5, on = G.lever >= i && i > 0;
      ctx.fillStyle = ZONE[i]; ctx.globalAlpha = on ? 1 : 0.45;
      rr(ctx, d.lx - d.w * 0.2, y - d.w * 0.035, d.w * 0.1, d.w * 0.07, d.w * 0.03); ctx.fill();
      ctx.globalAlpha = 1;
    }
    /* 速さの小さな波（回っているとき） */
    if (W.v > 0.05) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
      var n = Math.min(4, Math.ceil(W.v / 1.3));
      for (i = 0; i < n; i++) {
        var yy = d.ly0 + ((t * W.v * 18 + i * 22) % (d.ly1 - d.ly0));
        ctx.beginPath(); ctx.moveTo(d.x1 - d.w * 0.1, yy); ctx.lineTo(d.x1 - d.w * 0.04, yy - 6); ctx.stroke();
      }
    }
    /* レバーのつまみ */
    var ky = d.ky, kr = d.kr, shake = (G.overT > 0.3 ? Math.sin(t * 50) * 2 * U.sat(G.overT / 2) : 0);
    ctx.strokeStyle = '#9aa1a8'; ctx.lineWidth = sw * 0.45; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(d.lx, ky + kr * 0.8); ctx.lineTo(d.lx + shake, ky); ctx.stroke(); ctx.lineCap = 'butt';
    var kg = ctx.createRadialGradient(d.lx - kr * 0.35 + shake, ky - kr * 0.35, kr * 0.1, d.lx + shake, ky, kr);
    var kc = ZONE[Math.max(1, G.lever)];
    kg.addColorStop(0, '#ffffff'); kg.addColorStop(0.5, kc); kg.addColorStop(1, U.css(U.mul3(U.hex(kc), 0.6)));
    ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(d.lx + shake, ky, kr, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
    /* 赤いボタン（黄色い台） */
    var bp = G.estop ? 0.8 : 1;
    ctx.fillStyle = '#f2c230'; ctx.beginPath(); ctx.arc(d.bx, d.by, d.br * 1.28, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#8f1f18'; ctx.beginPath(); ctx.arc(d.bx, d.by + d.br * 0.12, d.br * bp, 0, U.TAU); ctx.fill();
    var bg = ctx.createRadialGradient(d.bx - d.br * 0.3, d.by - d.br * 0.35, d.br * 0.1, d.bx, d.by, d.br * bp);
    bg.addColorStop(0, G.estop ? '#ff8a70' : '#ff7a62'); bg.addColorStop(1, G.estop ? '#b0281d' : '#d33424');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(d.bx, d.by - (G.estop ? 0 : d.br * 0.06), d.br * bp * 0.94, 0, U.TAU); ctx.fill();
    if (G.estop) {
      var pul = 0.5 + 0.5 * Math.sin(t * 4);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.3 + 0.4 * pul).toFixed(3) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(d.bx, d.by, d.br * (1.45 + 0.1 * pul), 0, U.TAU); ctx.stroke();
    }
    /* 4色のインキの量（小さな管） */
    for (i = 0; i < 4; i++) {
      var o = IK.units[i], tx = d.x0 + d.w * (0.08 + i * 0.105), ty0 = d.y0 + d.h * 0.1, th = d.h * 0.27;
      ctx.fillStyle = '#c9cfd4'; rr(ctx, tx, ty0, d.w * 0.065, th, 3); ctx.fill();
      var lv = U.sat(o.amt / IK.OVER);
      if (o.id >= 0 && lv > 0) { ctx.fillStyle = A.PAL[o.id].css; rr(ctx, tx + 1.5, ty0 + th - (th - 3) * lv - 1.5, d.w * 0.065 - 3, (th - 3) * lv, 2); ctx.fill(); }
      ctx.fillStyle = U.css(A.INK[i]); ctx.fillRect(tx, ty0 + th + 3, d.w * 0.065, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(tx - 2, ty0 + th - (th - 3) / IK.OVER - 1.5, d.w * 0.065 + 4, 2);
    }
  }

  /* ---------- 見本（大きく見る） ---------- */
  function openSample(img, grade, kind, sx, sy) {
    if (!img) return;
    G.sample = { img: img, grade: grade, kind: kind, t: 0, sx: sx, sy: sy, out: 0 };
    AU.page();
  }
  function closeSample() { if (G.sample && !G.sample.out) { G.sample.out = 0.001; AU.page(); } }
  function drawSample(ctx) {
    var s = G.sample; if (!s) return;
    var q = s.out > 0 ? 1 - U.sat(s.out / 0.3) : U.easeOut(U.sat(s.t / 0.35));
    if (q <= 0.001 && s.out > 0) { G.sample = null; return; }
    ctx.fillStyle = 'rgba(240,240,236,' + (0.35 * q).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H);
    var h = Math.min(V.H * 0.78, V.W * 0.8 / 0.7), w = h * 0.7;
    var cx = U.lerp(s.sx, V.W / 2, q), cy = U.lerp(s.sy, V.H / 2, q), sc = 0.15 + 0.85 * q;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate((1 - q) * 0.6 - 0.03); ctx.scale(sc, sc);
    if (s.grade === 2) {
      /* 大成功：金の光 */
      ctx.strokeStyle = 'rgba(255,214,90,0.55)'; ctx.lineWidth = 6;
      for (var i = 0; i < 16; i++) { var an = i * Math.PI / 8 + G.t * 0.3, r0 = h * 0.58, r1 = h * (0.66 + 0.04 * Math.sin(G.t * 3 + i)); ctx.beginPath(); ctx.moveTo(Math.cos(an) * r0, Math.sin(an) * r0); ctx.lineTo(Math.cos(an) * r1, Math.sin(an) * r1); ctx.stroke(); }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(-w / 2 + 10, -h / 2 + 14, w, h);
    ctx.fillStyle = '#fbfaf6'; ctx.fillRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12);
    if (s.kind === 'ribbon') {
      for (i = 0; i < 3; i++) { var x0 = -w / 2 + w * i / 3; ctx.drawImage(s.img, s.img.width * i / 3, 0, s.img.width / 3, s.img.height, x0, -h / 2, w / 3 + 0.5, h); ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.1)'; ctx.fillRect(x0, -h / 2, w / 3, h); }
    } else ctx.drawImage(s.img, -w / 2, -h / 2, w, h);
    if (s.grade === 2) {
      ctx.fillStyle = '#ffc928';
      ctx.beginPath(); var R = w * 0.09, X = w / 2 - R * 0.6, Y = -h / 2 + R * 0.6;
      for (i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.45 : R; ctx.lineTo(X + r * Math.cos(a), Y + r * Math.sin(a)); }
      ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- 合図の輪 ---------- */
  function ring(ctx, x, y, r, a, lw, col) {
    ctx.strokeStyle = 'rgba(' + (col || '255,255,255') + ',' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  function hintAt(ctx, x, y, r0) {
    for (var i = 0; i < 2; i++) { var u = ((G.t * 0.55 + i * 0.5) % 1); ring(ctx, x, y, r0 * (1.0 + u * 0.6), 0.5 * (1 - u), 3); }
  }
  /* 今さわるとよい所（しばらく何もしていないとき・できないことをしたとき） */
  function hintTarget() {
    var d = desk(), nd = G.nudge ? G.nudge.what : null, idle = G.help(8);
    if (G.sample || G.fadeDir || G.phase === 'end') return null;
    if (TR.jam && (nd === 'jam' || idle > 8)) { var b = D.sbox(TR.jam.x - 0.4, TR.jam.x + 0.4, W.y, W.y + TR.jamHeight() + 0.1, -0.5, 0.5, 0); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, r: Math.max(30, (b.x1 - b.x0) * 0.6) }; }
    if (G.estop && (nd === 'estop' || idle > 6)) return { x: d.bx, y: d.by, r: d.br * 1.4 };
    if (nd === 'reel' || (G.rollOut && idle > 4)) { var r = LY.roll; return { x: cam.sx(r.x, -0.5), y: cam.sy(r.y, -0.5), r: Math.max(30, P.rollR * cam.k(-0.5) * 1.2) }; }
    if (G.phase === 'ready' && !G.started && idle > 2.5) {
      if (!IK.anyInk()) { for (var i = 0; i < 4; i++) { var c = IK.cans[i]; if (c.st === 'home') return { x: cam.sx(c.x, c.z), y: cam.sy(c.y + 0.22, c.z), r: Math.max(26, 0.3 * cam.k(c.z)) }; } }
      else if (IK.allInk() && !IK.busy() && idle > 3) return { x: d.lx, y: d.ky, r: d.kr * 1.3 };
    }
    if (G.phase === 'ready' && G.started && idle > 5 && !G.rollOut && G.lever === 0) return { x: d.lx, y: d.ky, r: d.kr * 1.3 };
    return null;
  }

  /* ---------- 夕方のおまけ ---------- */
  var fx = [];
  UI.startEnd = function (kind) {
    fx.length = 0;
    var r = Math.random, i;
    if (kind === 'confetti') for (i = 0; i < 70; i++) fx.push({ x: 20 + r() * 9, y: 4 + r() * 4, z: -1.5 + r() * 3, vx: (r() - 0.5) * 0.3, vy: -0.35 - r() * 0.3, a: r() * 6, va: (r() - 0.5) * 6, c: ['#ffcf2e', '#ff6fa8', '#4fb7f0', '#7fd35a', '#ffffff'][i % 5], s: 0.09 + r() * 0.06, d: r() * 4 });
    else if (kind === 'planes') for (i = 0; i < 6; i++) fx.push({ x: 18 - i * 1.4, y: 2.4 + r() * 1.6, z: -1 + r() * 2.5, vx: 0.7 + r() * 0.4, vy: 0, a: 0, ph: r() * 6, s: 0.22 + r() * 0.08, d: i * 1.6 });
    else if (kind === 'bubbles') for (i = 0; i < 26; i++) fx.push({ x: 20 + r() * 8, y: -0.3 - r() * 3, z: -1.5 + r() * 2.5, vx: (r() - 0.5) * 0.15, vy: 0.3 + r() * 0.25, s: 0.06 + r() * 0.12, ph: r() * 6, d: r() * 6 });
  };
  function updEndFx(dt) {
    if (G.phase !== 'end' || !fx.length) return;
    var e = G.ending, t = G.t;
    for (var i = 0; i < fx.length; i++) {
      var f = fx[i];
      if (f.d > 0) { f.d -= dt; continue; }
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (e === 'confetti') { f.a += f.va * dt; if (f.y < 0.02) { f.y = 0.02; f.vy = 0; f.vx = 0; f.va = 0; } }
      else if (e === 'planes') { f.y += Math.sin(t * 1.2 + f.ph) * 0.15 * dt; if (f.x > 31) f.x = 16; }
      else if (e === 'bubbles') { f.x += Math.sin(t + f.ph) * 0.1 * dt; if (f.y > 6) f.y = -0.2; }
    }
  }
  function drawEndFx(ctx) {
    if (G.phase !== 'end' || !fx.length) return;
    var e = G.ending, t = G.t, i;
    for (i = 0; i < fx.length; i++) {
      var f = fx[i];
      if (f.d > 0) continue;
      var k = cam.k(f.z), sx = cam.sx(f.x, f.z), sy = cam.sy(f.y, f.z);
      if (e === 'confetti') {
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(f.a); ctx.scale(1, Math.cos(f.a * 1.3));
        ctx.fillStyle = f.c; ctx.fillRect(-f.s * k / 2, -f.s * k * 0.3, f.s * k, f.s * k * 0.6); ctx.restore();
      } else if (e === 'planes') {
        var s = f.s * k, tilt = Math.sin(t * 1.2 + f.ph) * 0.15;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(tilt);
        ctx.fillStyle = '#fbfaf6'; ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s, -s * 0.45); ctx.lineTo(-s * 0.6, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d9d8d2'; ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.6, 0); ctx.lineTo(-s * 0.85, s * 0.3); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (e === 'bubbles') {
        var r = f.s * k;
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx, sy, r, 0, U.TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(200,230,255,0.12)'; ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(sx - r * 0.35, sy - r * 0.35, r * 0.18, 0, U.TAU); ctx.fill();
      }
    }
  }

  /* ---------- 描く（いちばん上） ---------- */
  UI.draw = function (ctx) {
    drawEndFx(ctx);
    var h = hintTarget();
    if (h) hintAt(ctx, h.x, h.y, h.r);
    for (var i = 0; i < G.rings.length; i++) {
      var q = G.rings[i], k = q.t / 0.9;
      ring(ctx, q.x, q.y, 14 + 46 * U.easeOut(k), 0.45 * (1 - k), 2.5);
    }
    if (G.phase !== 'end' || G.pt < 2) { ctx.globalAlpha = G.phase === 'end' ? 1 - G.pt / 2 : 1; drawDesk(ctx); ctx.globalAlpha = 1; }
    drawSample(ctx);
    if (G.fade > 0.003) { ctx.fillStyle = 'rgba(236,236,230,' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  };

  /* ---------- さわる ---------- */
  function collect() {
    var list = [];
    G.hits(list); IK.hits(list); TR.hits(list); DL.hits(list); GL.hits(list);
    return list;
  }
  function pick(list, x, y) {
    var best = null;
    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      if (x < h.x0 || x > h.x1 || y < h.y0 || y > h.y1) continue;
      if (!best || h.pri > best.pri || (h.pri === best.pri && (h.x1 - h.x0) * (h.y1 - h.y0) < (best.x1 - best.x0) * (best.y1 - best.y0))) best = h;
    }
    return best;
  }
  UI.pick = function (x, y) { return pick(collect(), x, y); };
  UI.targets = collect;
  function unitAt(x, y) {
    var list = []; G.hits(list);
    for (var i = 0; i < list.length; i++) if (list[i].kind === 'unit' && x >= list[i].x0 - 20 && x <= list[i].x1 + 20 && y >= list[i].y0 - 30 && y <= list[i].y1) return list[i].u;
    return -1;
  }
  function inDesk(x, y) { var d = desk(); return x >= d.x0 && x <= d.x1 && y >= d.y0 - 10; }
  function leverFromY(y) { var d = desk(); return U.clamp((d.ly1 - y) / (d.ly1 - d.ly0) * 5, 0, 5); }

  UI.down = function (id, x, y) {
    G.idle = 0;
    if (G.fadeDir > 0) return;
    if (G.sample) { closeSample(); return; }
    G.taps++;
    var p = ptrs[id] = { x0: x, y0: y, x: x, y: y, t0: G.t, moved: 0 };
    /* 操作台 */
    if (inDesk(x, y) && G.phase !== 'end') {
      var d = desk();
      if (Math.hypot(x - d.bx, y - d.by) < d.br * 1.5) { G.toggleStop(); p.desk = 'stop'; return; }
      if (Math.abs(x - d.lx) < d.w * 0.3) {
        if (Math.abs(y - d.ky) < d.kr * 1.5) { p.desk = 'knob'; p.dy = y - d.ky; return; }
        G.setLever(G.lever + (y < d.ky ? 1 : -1)); p.desk = 'step'; return;
      }
      p.desk = 'none'; return;
    }
    G.rings.push({ x: x, y: y, t: 0 }); if (G.rings.length > 8) G.rings.shift();
    AU.tap();
    var h = pick(collect(), x, y);
    if (G.phase === 'end') {
      if (h && (h.kind === 'pile' || h.kind === 'poster')) return act(h, p, x, y);
      if (G.pt > 3) G.next();
      return;
    }
    if (!h) { p.pan = true; return; }
    act(h, p, x, y);
  };
  function act(h, p, x, y) {
    p.hit = h;
    switch (h.kind) {
      case 'can': p.can = h.i; break;
      case 'unit': IK.tapUnit(h.u); p.hold = 'unit'; p.u = h.u; break;
      case 'dryer': TR.tapDryer(); p.hold = 'dryer'; break;
      case 'chill': TR.tapChill(); break;
      case 'reel': G.tapReel(); break;
      case 'pile': if (h.sheet && h.sheet.rec) openSample(h.sheet.kind === 'ribbon' ? A.page(W.set, h.sheet.rec, 0) : A.pageHi(W.set, h.sheet.rec), h.sheet.grade, h.sheet.kind, x, y); else p.pan = true; break;
      case 'poster': if (h.poster.img) openSample(h.poster.img, h.poster.kind === 'great' ? 2 : 1, h.poster.kind, x, y); break;
      default: if (h.down) h.down(); p.pan = true;
    }
  }
  UI.move = function (id, x, y) {
    var p = ptrs[id]; if (!p) return;
    var dx = x - p.x, dist = Math.hypot(x - p.x0, y - p.y0);
    p.x = x; p.y = y; p.moved = Math.max(p.moved, dist);
    if (p.desk === 'knob') { var n = Math.round(leverFromY(y - p.dy)); if (n !== G.lever) G.setLever(n); return; }
    if (p.desk) return;
    if (p.can !== undefined && dist > 14) { IK.dragCan(p.can, x, y); p.dragging = true; return; }
    if (p.hold && dist > 34) { p.hold = null; p.pan = true; }
    if (p.pan && (dist > 14 || p.panning)) { p.panning = true; G.pan(dx); }
  };
  UI.up = function (id) {
    var p = ptrs[id]; if (!p) return;
    delete ptrs[id];
    if (p.can !== undefined) {
      if (p.dragging) IK.dropCan(p.can, unitAt(p.x, p.y));
      else IK.tapCan(p.can);
    }
  };
  UI.update = function (dt) {
    for (var id in ptrs) {
      var p = ptrs[id];
      if (!p.hold) continue;
      if (G.t - p.t0 < 0.45) continue;
      if (p.hold === 'unit') IK.holdUnit(p.u, dt);
      else if (p.hold === 'dryer') TR.holdDryer(dt);
    }
    G.leverPos = U.approach(G.leverPos, G.lever, 10, dt);
    if (G.sample) { if (G.sample.out > 0) G.sample.out += dt; else { G.sample.t += dt; if (G.sample.t > 6) closeSample(); } }
    updEndFx(dt);
  };
  UI.cancelAll = function () { for (var id in ptrs) UI.up(id); };
})(window);
