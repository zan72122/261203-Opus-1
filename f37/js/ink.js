/* 輪転印刷機 — インキ：台車の上の4色の缶、各ユニットのインキ壺（量と色）、注ぐ・あふれる・飛び散る・ふく
   缶をさわると、左から順に「まだインキの入っていないユニット」へ飛んでいって注ぐ（さわる順番で、どの版にどの色が入るかが決まる）。
   缶を指で運んで、好きなユニットに入れることもできる。インキの入ったユニットに別の色を入れると、まざった色になる。
   ユニットをさわるとインキが少したされる。たしすぎ・押しつづけるとあふれて、インキが飛び散る（ユニットの前・床・紙に）。 */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, cam = RP.cam, D = RP.draw, A = RP.art, LY = RP.layout, W = RP.web;
  var IK = RP.ink = {};
  var UH = 2.5, ZF = -0.85;
  var CART = IK.CART = { x0: 4.05, x1: 6.25, z0: -2.35, z1: -1.7, h: 0.32 };
  var CAN_R = 0.19, CAN_H = 0.42;
  var OVER = IK.OVER = 1.5;

  IK.reset = function () {
    IK.units = [];
    for (var u = 0; u < 4; u++) IK.units.push({ amt: 0, f: [0, 0, 0, 0], id: -1, up: 0, blots: [], wob: 0, mist: 0, flow: 0, flowCol: null, lid: 0, empt: 0 });
    IK.cans = [];
    for (var i = 0; i < 4; i++) {
      var c = { i: i, hx: CART.x0 + 0.35 + i * 0.5, hz: (CART.z0 + CART.z1) / 2, st: 'home', t: 0, tilt: 0, u: -1, wig: 0, poured: 0, used: 0 };
      home(c); IK.cans.push(c);
    }
    IK.drops = []; IK.puddles = []; IK.fx = [];
    IK.rr = 0;
  };
  function home(c) { c.x = c.hx; c.y = CART.h; c.z = c.hz; c.tilt = 0; }
  function fountain(u) { var xc = LY.units[u].xc; return { x: xc + 0.14, y: UH, z: 0 }; }

  /* インキの量 → 刷れる濃さ（ちょうど＝1、少ないとうすい、多いと少しこい） */
  var DK = [[0, 0], [0.02, 0.2], [0.3, 0.45], [0.6, 0.72], [0.85, 0.92], [0.92, 1.0], [1.15, 1.0], [1.32, 1.12], [1.6, 1.22]];
  function dfun(a) {
    if (a <= 0.02) return 0;
    for (var i = 1; i < DK.length; i++) if (a <= DK[i][0]) return U.lerp(DK[i - 1][1], DK[i][1], (a - DK[i - 1][0]) / (DK[i][0] - DK[i - 1][0]));
    return DK[DK.length - 1][1];
  }
  IK.dfun = dfun;
  IK.dens = function (u) { var o = IK.units[u]; return o.id < 0 ? 0 : dfun(o.amt) * U.smooth(o.up); };
  IK.dirty = function (u) { return IK.units[u].blots.length > 0; };
  IK.color = function (u) { var o = IK.units[u]; return o.id >= 0 ? A.PAL[o.id].col : null; };
  IK.anyInk = function () { for (var u = 0; u < 4; u++) if (IK.units[u].amt > 0.02) return true; return false; };
  IK.allInk = function () { for (var u = 0; u < 4; u++) if (IK.units[u].amt < 0.02) return false; return true; };
  IK.busy = function () { for (var i = 0; i < 4; i++) if (IK.cans[i].st !== 'home') return true; return false; };

  /* インキをたす（色 k の缶から、または今の色のまま） */
  function addInk(u, add, k) {
    var o = IK.units[u];
    if (add <= 0) return;
    var tot = o.amt + add;
    for (var j = 0; j < 4; j++) o.f[j] = (o.f[j] * o.amt + (k === undefined ? o.f[j] * add : (j === k ? add : 0))) / tot;
    o.amt = tot;
    o.id = A.inkId(o.f);
    if (o.amt > OVER) IK.splash(u, 1);
  }
  IK.addInk = addInk;

  /* ---------- 缶 ---------- */
  function nextTarget() {
    var res = {}, i, u;
    for (i = 0; i < 4; i++) if (IK.cans[i].st !== 'home' && IK.cans[i].u >= 0) res[IK.cans[i].u] = 1;
    for (u = 0; u < 4; u++) if (IK.units[u].amt < 0.3 && !res[u]) return u;
    /* ぜんぶ入っているときは、順番に（まぜる） */
    for (var k = 0; k < 4; k++) { u = (IK.rr + k) % 4; if (!res[u]) { IK.rr = u + 1; return u; } }
    return 0;
  }
  IK.tapCan = function (i, u) {
    var c = IK.cans[i];
    if (c.st !== 'home') { c.wig = 1; return false; }
    c.u = u === undefined ? nextTarget() : u;
    c.st = 'fly'; c.t = 0; c.sx = c.x; c.sy = c.y; c.sz = c.z;
    RP.audio.lift();
    return true;
  };
  /* 指で運ぶ */
  IK.dragCan = function (i, sx, sy) {
    var c = IK.cans[i];
    if (c.st !== 'home' && c.st !== 'drag') return;
    c.st = 'drag';
    var z = -1.2;
    c.x = cam.unx(sx, z); c.y = Math.max(0.3, cam.uny(sy + 20, z)); c.z = z; c.tilt = 0.15 * Math.sin(RP.game.t * 9);
  };
  IK.dropCan = function (i, u) {
    var c = IK.cans[i];
    if (c.st !== 'drag') return;
    if (u >= 0) { c.u = u; c.st = 'fly'; c.t = 0; c.sx = c.x; c.sy = c.y; c.sz = c.z; RP.audio.lift(); }
    else { c.st = 'back'; c.t = 0; c.sx = c.x; c.sy = c.y; c.sz = c.z; }
  };
  /* 空のユニットをさわったとき：その色の缶がぴょこっと（合図） */
  IK.hintCan = function (u) {
    var c = IK.cans[u];
    if (c && c.st === 'home') c.wig = 1;
    else for (var i = 0; i < 4; i++) if (IK.cans[i].st === 'home') { IK.cans[i].wig = 1; break; }
  };

  /* ---------- ユニットをさわる ---------- */
  IK.tapUnit = function (u) {
    var o = IK.units[u];
    o.lid = 1;
    if (o.id < 0 || o.amt < 0.02) { o.empt = 1; IK.hintCan(u); RP.audio.empty(); return 'empty'; }
    o.flow = 0.35; o.flowCol = A.PAL[o.id].css;
    addInk(u, 0.2);
    RP.audio.glug(0.6 + 0.4 * Math.min(1, o.amt / OVER));
    return 'add';
  };
  /* 押しつづけると、どんどん入る */
  IK.holdUnit = function (u, dt) {
    var o = IK.units[u];
    if (o.id < 0 || o.amt < 0.02) return;
    o.flow = 0.2; o.flowCol = A.PAL[o.id].css;
    var before = o.amt;
    addInk(u, 0.5 * dt);
    if (Math.floor(before * 6) !== Math.floor(o.amt * 6)) RP.audio.glug(0.6 + 0.4 * Math.min(1, o.amt / OVER));
  };

  /* ---------- 飛び散る ---------- */
  IK.splash = function (u, power) {
    var o = IK.units[u], f = fountain(u), col = o.id >= 0 ? A.PAL[o.id] : A.PAL[u], n = Math.round(16 + 10 * power);
    o.amt = Math.min(o.amt, 1.18);
    o.wob = 1;
    var r = Math.random;
    for (var i = 0; i < n; i++) {
      var toFace = i % 3 !== 2;
      IK.drops.push({
        x: f.x + (r() - 0.5) * 0.3, y: f.y + 0.05, z: f.z + (r() - 0.5) * 0.4,
        vx: (r() - 0.5) * 1.8, vy: 1.6 + r() * 2.4, vz: toFace ? -(1.6 + r() * 1.6) : -(0.4 + r() * 2.6) * (r() < 0.5 ? 1 : 0.4),
        r: 0.025 + r() * 0.04, col: col.css, rgb: col.col, u: u, t: 0
      });
    }
    RP.audio.splash();
    RP.game.event && RP.game.event('splash', u);
  };

  /* ---------- 毎フレーム ---------- */
  IK.update = function (dt, run, v, lever) {
    var i, u, o, c;
    for (u = 0; u < 4; u++) {
      o = IK.units[u];
      var going = v > 0.05 && run > 0.5;
      if (o.amt > 0.02 && going) o.up = Math.min(1, o.up + dt * 0.42);
      else if (o.amt <= 0.02) o.up = Math.max(0, o.up - dt * 0.8);
      o.wob = Math.max(0, o.wob - dt * 1.5);
      o.lid = Math.max(0, o.lid - dt * 2);
      o.empt = Math.max(0, o.empt - dt * 1.2);
      o.flow = Math.max(0, o.flow - dt);
      /* 速すぎて、インキが多いと、霧になって飛ぶ */
      if (lever >= 4 && v > 3.4 && o.amt > 1.25) { o.mist += dt; if (o.mist > 2.6) { o.mist = 0; IK.splash(u, 0.4); } }
      else o.mist = Math.max(0, o.mist - dt);
      /* 垂れる */
      for (i = 0; i < o.blots.length; i++) { var b = o.blots[i]; b.drip = Math.min(b.dmax, b.drip + dt * 0.04); if (b.wipe > 0) { b.wipe += dt; if (b.wipe > 0.45) { sparkle(b.x, b.y, ZF - 0.02); o.blots.splice(i, 1); i--; RP.game.event && RP.game.event('wiped', u); } } }
    }
    for (i = IK.puddles.length - 1; i >= 0; i--) { var pd = IK.puddles[i]; pd.g = Math.min(1, pd.g + dt * 3); if (pd.wipe > 0) { pd.wipe += dt; if (pd.wipe > 0.5) { sparkle(pd.x, 0.05, pd.z); IK.puddles.splice(i, 1); } } }
    /* 缶 */
    for (i = 0; i < 4; i++) {
      c = IK.cans[i];
      c.wig = Math.max(0, c.wig - dt * 1.6);
      if (c.st === 'fly') {
        c.t += dt / 0.85;
        var f = fountain(c.u), k = U.easeInOut(c.t), tx = f.x - 0.38, ty = f.y + 0.62, tz = -0.25;
        c.x = U.lerp(c.sx, tx, k); c.z = U.lerp(c.sz, tz, k); c.y = U.lerp(c.sy, ty, k) + Math.sin(Math.PI * Math.min(1, c.t)) * 0.9;
        c.tilt = 0;
        if (c.t >= 1) { c.st = 'pour'; c.t = 0; c.poured = 0; c.add = Math.max(0.35, 1.05 - IK.units[c.u].amt); RP.audio.pour(); }
      } else if (c.st === 'pour') {
        c.t += dt / 1.0;
        c.tilt = 1.95 * U.easeOut(Math.min(1, c.t * 2.2)) * (c.t > 0.8 ? 1 - (c.t - 0.8) * 5 : 1);
        var want = c.add * U.sat((c.t - 0.2) / 0.6), dd = want - c.poured;
        if (dd > 0) { addInk(c.u, dd, c.i); c.poured = want; IK.units[c.u].flow = 0.1; IK.units[c.u].flowCol = A.PAL[c.i].css; }
        if (c.t >= 1) { c.st = 'back'; c.t = 0; c.sx = c.x; c.sy = c.y; c.sz = c.z; c.used++; RP.game.event && RP.game.event('poured', c.u); }
      } else if (c.st === 'back') {
        c.t += dt / 0.8;
        var kk = U.easeInOut(c.t);
        c.x = U.lerp(c.sx, c.hx, kk); c.z = U.lerp(c.sz, c.hz, kk); c.y = U.lerp(c.sy, CART.h, kk) + Math.sin(Math.PI * Math.min(1, c.t)) * 0.5;
        c.tilt = U.lerp(c.tilt, 0, Math.min(1, dt * 8));
        if (c.t >= 1) { c.st = 'home'; home(c); RP.audio.clink(); }
      }
    }
    /* しずく */
    for (i = IK.drops.length - 1; i >= 0; i--) {
      var d = IK.drops[i];
      d.t += dt; d.vy -= 9.8 * dt;
      var nx = d.x + d.vx * dt, ny = d.y + d.vy * dt, nz = d.z + d.vz * dt;
      var uu = LY.units[d.u];
      if (d.z > ZF && nz <= ZF && ny > 0.05 && ny < UH - 0.05 && nx > uu.x0 + 0.03 && nx < uu.x1 - 0.03) {
        var ob = IK.units[d.u].blots;
        if (ob.length < 14) ob.push({ x: nx, y: ny, r: d.r * 1.6, col: d.col, drip: 0, dmax: 0.04 + Math.random() * 0.14, wipe: 0, seed: Math.random() * 6 });
        IK.drops.splice(i, 1); continue;
      }
      if (ny <= 0.01) {
        if (nz < -0.9 && IK.puddles.length < 16) IK.puddles.push({ x: nx, z: nz, r: d.r * 3.2, col: d.col, g: 0, wipe: 0, seed: Math.random() * 6 });
        IK.drops.splice(i, 1); continue;
      }
      d.x = nx; d.y = ny; d.z = nz;
      if (d.t > 3) IK.drops.splice(i, 1);
    }
    for (i = IK.fx.length - 1; i >= 0; i--) { IK.fx[i].t += dt; if (IK.fx[i].t > 0.7) IK.fx.splice(i, 1); }
  };
  function sparkle(x, y, z) { IK.fx.push({ x: x, y: y, z: z, t: 0 }); RP.audio.sparkle(); }
  IK.sparkle = function (x, y, z) { IK.fx.push({ x: x, y: y, z: z, t: 0 }); };

  /* インキを使う（ページ1枚ごと） */
  IK.use = function (u, d) { var o = IK.units[u]; o.amt = Math.max(0, o.amt - 0.0025 * d); if (o.amt <= 0.02) { o.amt = 0; } };

  /* ---------- ふく ---------- */
  IK.wipeBlot = function (u, j) { var b = IK.units[u].blots[j]; if (b && !b.wipe) { b.wipe = 0.001; RP.audio.wipe(); } };
  IK.wipePuddle = function (j) { var p = IK.puddles[j]; if (p && !p.wipe) { p.wipe = 0.001; RP.audio.wipe(); } };

  /* ---------- さわる所 ---------- */
  IK.hits = function (list) {
    var i, u, c;
    for (u = 0; u < 4; u++) {
      var bl = IK.units[u].blots;
      for (i = 0; i < bl.length; i++) (function (uu, j, b) {
        var k = cam.k(ZF), r = Math.max(26, b.r * k * 1.6), sx = cam.sx(b.x, ZF), sy = cam.sy(b.y, ZF);
        list.push({ pri: 60, x0: sx - r, y0: sy - r, x1: sx + r, y1: sy + r + b.drip * k, kind: 'blot', down: function () { IK.wipeBlot(uu, j); } });
      })(u, i, bl[i]);
    }
    for (i = 0; i < IK.puddles.length; i++) (function (j, p) {
      var k = cam.k(p.z), r = Math.max(26, p.r * k * 1.3), sx = cam.sx(p.x, p.z), sy = cam.sy(0, p.z);
      list.push({ pri: 58, x0: sx - r, y0: sy - r * 0.6, x1: sx + r, y1: sy + r * 0.6, kind: 'puddle', down: function () { IK.wipePuddle(j); } });
    })(i, IK.puddles[i]);
    for (i = 0; i < 4; i++) (function (cc) {
      if (cc.st !== 'home') return;
      var b = D.sbox(cc.x - CAN_R, cc.x + CAN_R, cc.y, cc.y + CAN_H, cc.z - CAN_R, cc.z + CAN_R, 10);
      var cx = (b.x0 + b.x1) / 2, w = Math.max(b.x1 - b.x0, 46) / 2;
      list.push({ pri: 50, x0: cx - w, y0: Math.min(b.y0, b.y1 - 52), x1: cx + w, y1: b.y1, kind: 'can', i: cc.i });
    })(IK.cans[i]);
  };

  /* ---------- 描く ---------- */
  /* 缶（画面の上で、かたむけて描く） */
  function drawCan(ctx, c) {
    var L = RP.light.c, k = cam.k(c.z), cx = cam.sx(c.x, c.z), by = cam.sy(c.y, c.z);
    var r = CAN_R * k, h = CAN_H * k, ink = A.PAL[c.i];
    var wig = c.wig > 0 ? Math.sin(c.wig * 30) * 0.12 * c.wig : 0;
    var hop = c.wig > 0 ? Math.abs(Math.sin(c.wig * 15)) * 0.18 * k * c.wig : 0;
    ctx.save();
    ctx.translate(cx, by - hop);
    /* かたむきの中心は缶のまん中 */
    ctx.translate(0, -h * 0.5); ctx.rotate(c.tilt + wig); ctx.translate(0, h * 0.5);
    var ry = r * 0.32;
    var gr = ctx.createLinearGradient(-r, 0, r, 0);
    gr.addColorStop(0, U.lit([0.55, 0.57, 0.6], 0.7, L)); gr.addColorStop(0.35, U.lit([0.85, 0.87, 0.9], 1.05, L)); gr.addColorStop(1, U.lit([0.5, 0.52, 0.55], 0.6, L));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(-r, -h); ctx.lineTo(-r, 0); ctx.ellipse(0, 0, r, ry, 0, Math.PI, 0, true); ctx.lineTo(r, -h); ctx.closePath(); ctx.fill();
    /* 色の帯（ラベル） */
    ctx.fillStyle = U.lit(ink.col, 1, L);
    ctx.beginPath(); ctx.moveTo(-r, -h * 0.72); ctx.lineTo(-r, -h * 0.22); ctx.ellipse(0, -h * 0.22, r, ry, 0, Math.PI, 0, true); ctx.lineTo(r, -h * 0.72); ctx.ellipse(0, -h * 0.72, r, ry, 0, 0, Math.PI, false); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(-r * 0.55, -h * 0.7, r * 0.22, h * 0.46);
    /* 口（中のインキ） */
    ctx.fillStyle = U.lit([0.7, 0.72, 0.75], 1, L);
    ctx.beginPath(); ctx.ellipse(0, -h, r, ry, 0, 0, U.TAU); ctx.fill();
    ctx.fillStyle = U.css(U.mul3(ink.col, 0.85));
    ctx.beginPath(); ctx.ellipse(0, -h, r * 0.84, ry * 0.8, 0, 0, U.TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.ellipse(-r * 0.3, -h - ry * 0.15, r * 0.25, ry * 0.25, 0, 0, U.TAU); ctx.fill();
    /* 取っ手 */
    ctx.strokeStyle = U.lit([0.3, 0.31, 0.33], 1, L); ctx.lineWidth = Math.max(1, r * 0.09);
    ctx.beginPath(); ctx.ellipse(0, -h, r * 1.02, r * 0.9, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.restore();
    return { lx: cx + Math.cos(c.tilt - Math.PI / 2) * h * 0.5 + Math.cos(c.tilt) * r * 0.9, ly: by - h * 0.5 + Math.sin(c.tilt - Math.PI / 2) * h * 0.5 + Math.sin(c.tilt) * r * 0.9 };
  }
  /* 台車と、置いてある缶（手前） */
  IK.drawCart = function (ctx) {
    var L = RP.light.c, C = CART, col = [0.86, 0.55, 0.2];
    if (cam.sy(0, C.z0) < -50) return;
    ctx.fillStyle = 'rgba(20,28,24,0.14)'; ctx.beginPath(); D.flat(ctx, C.x0 - 0.05, C.x1 + 0.05, 0.003, C.z0 - 0.05, C.z1 + 0.1); ctx.fill();
    D.box(ctx, C.x0, C.x1, C.h - 0.05, C.h, C.z0, C.z1, col, { kf: 0.85, ks: 0.7, kt: 1.08 });
    D.box(ctx, C.x0 + 0.05, C.x1 - 0.05, 0.08, 0.11, C.z0 + 0.05, C.z1 - 0.05, [0.5, 0.52, 0.55], { kf: 0.8 });
    var legs = [[C.x0 + 0.06, C.z0 + 0.06], [C.x1 - 0.1, C.z0 + 0.06]];
    for (var i = 0; i < legs.length; i++) D.box(ctx, legs[i][0], legs[i][0] + 0.04, 0.06, C.h - 0.05, legs[i][1], legs[i][1] + 0.04, [0.45, 0.47, 0.5]);
    /* 持ち手 */
    ctx.strokeStyle = U.lit([0.3, 0.32, 0.35], 1, L); ctx.lineWidth = Math.max(1, 0.03 * cam.k(C.z0)); ctx.lineCap = 'round';
    ctx.beginPath(); D.mv(ctx, C.x1, C.h, C.z0 + 0.08); D.ln(ctx, C.x1 + 0.18, C.h + 0.55, C.z0 + 0.08); D.ln(ctx, C.x1 + 0.18, C.h + 0.55, C.z1 - 0.08); D.ln(ctx, C.x1, C.h, C.z1 - 0.08); ctx.stroke();
    ctx.lineCap = 'butt';
    /* 車輪 */
    ctx.fillStyle = U.lit([0.15, 0.15, 0.16], 1, L);
    [C.x0 + 0.12, C.x1 - 0.12].forEach(function (x) { var k = cam.k(C.z0); ctx.beginPath(); ctx.arc(cam.sx(x, C.z0 - 0.01), cam.sy(0.06, C.z0 - 0.01), 0.06 * k, 0, U.TAU); ctx.fill(); });
    /* 缶の置き場所の色の丸（どの缶がどこにあったか） */
    for (i = 0; i < 4; i++) {
      var c = IK.cans[i];
      ctx.fillStyle = U.css(U.mix3(A.PAL[i].col, [0.9, 0.6, 0.25], 0.55), 0.85);
      ctx.beginPath(); var k2 = cam.k(c.hz); ctx.ellipse(cam.sx(c.hx, c.hz), cam.sy(C.h + 0.002, c.hz), CAN_R * 1.05 * k2, CAN_R * 0.33 * k2, 0, 0, U.TAU); ctx.fill();
    }
    for (i = 0; i < 4; i++) if (IK.cans[i].st === 'home') drawCan(ctx, IK.cans[i]);
  };
  /* 床のインキのしみ */
  IK.drawPuddles = function (ctx) {
    for (var i = 0; i < IK.puddles.length; i++) {
      var p = IK.puddles[i], k = cam.k(p.z), sx = cam.sx(p.x, p.z), sy = cam.sy(0.002, p.z);
      var a = p.wipe > 0 ? 1 - p.wipe / 0.5 : 1, r = p.r * k * (0.4 + 0.6 * p.g);
      ctx.fillStyle = p.col; ctx.globalAlpha = 0.8 * a;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * 0.38, 0, 0, U.TAU);
      for (var j = 0; j < 3; j++) { var an = p.seed + j * 2.1; ctx.moveTo(sx + Math.cos(an) * r * 1.2 + r * 0.25, sy + Math.sin(an) * r * 0.45); ctx.ellipse(sx + Math.cos(an) * r * 1.2, sy + Math.sin(an) * r * 0.45, r * 0.25, r * 0.1, 0, 0, U.TAU); }
      ctx.fill();
      ctx.globalAlpha = 0.35 * a; ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(sx - r * 0.3, sy - r * 0.1, r * 0.3, r * 0.08, 0, 0, U.TAU); ctx.fill();
      if (p.wipe > 0) mop(ctx, sx, sy, r, p.wipe / 0.5);
      ctx.globalAlpha = 1;
    }
  };
  /* ふく布（くるくる） */
  function mop(ctx, sx, sy, r, k) {
    ctx.globalAlpha = 1;
    var a = k * 10, rr = Math.max(12, r * 0.9);
    ctx.fillStyle = '#f4f6f8';
    ctx.beginPath(); ctx.ellipse(sx + Math.cos(a) * rr * 0.4, sy + Math.sin(a) * rr * 0.2, rr * 0.7, rr * 0.45, a * 0.3, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,150,200,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(sx + Math.cos(a) * rr * 0.4, sy + Math.sin(a) * rr * 0.2, rr * 0.45, rr * 0.25, a * 0.3, 0, U.TAU); ctx.stroke();
  }
  /* ユニットの前面：インキの量の目もり、ついたインキのしみ */
  IK.drawUnitFront = function (ctx, u) {
    var o = IK.units[u], uu = LY.units[u], L = RP.light.c, k = cam.k(ZF);
    /* 目もり（窓の左の細い管） */
    var gx0 = uu.x0 + 0.03, gx1 = uu.x0 + 0.1, gy0 = 0.95, gy1 = 2.1, z = ZF - 0.005;
    ctx.fillStyle = U.lit([0.22, 0.23, 0.25], 1, L); ctx.beginPath(); D.rectZ(ctx, gx0, gy0, gx1, gy1, z); ctx.fill();
    var lv = U.sat(o.amt / OVER);
    if (o.id >= 0 && lv > 0.002) {
      ctx.fillStyle = A.PAL[o.id].css;
      ctx.beginPath(); D.rectZ(ctx, gx0 + 0.012, gy0 + 0.012, gx1 - 0.012, gy0 + 0.012 + (gy1 - gy0 - 0.024) * lv, z); ctx.fill();
    }
    /* ちょうどの所に白い印 */
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    var yi = gy0 + (gy1 - gy0) * (1.0 / OVER);
    ctx.beginPath(); D.rectZ(ctx, gx0 - 0.015, yi - 0.008, gx1 + 0.015, yi + 0.008, z - 0.002); ctx.fill();
    if (o.empt > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.8 * o.empt).toFixed(3) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); D.rectZ(ctx, gx0 - 0.02, gy0 - 0.02, gx1 + 0.02, gy1 + 0.02, z - 0.003); ctx.stroke();
    }
    /* しみ */
    for (var i = 0; i < o.blots.length; i++) {
      var b = o.blots[i], sx = cam.sx(b.x, ZF - 0.01), sy = cam.sy(b.y, ZF - 0.01), r = b.r * k;
      var a = b.wipe > 0 ? 1 - b.wipe / 0.45 : 1;
      ctx.globalAlpha = a;
      ctx.fillStyle = b.col;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, U.TAU);
      for (var j = 0; j < 4; j++) { var an = b.seed + j * 1.7, d = r * (1.3 + 0.3 * Math.sin(j * 3 + b.seed)); ctx.moveTo(sx + Math.cos(an) * d + r * 0.28, sy + Math.sin(an) * d); ctx.arc(sx + Math.cos(an) * d, sy + Math.sin(an) * d, r * 0.28, 0, U.TAU); }
      /* たれ */
      var dl = b.drip * k;
      if (dl > 1) { ctx.moveTo(sx - r * 0.25, sy); ctx.lineTo(sx - r * 0.18, sy + dl); ctx.arc(sx, sy + dl, r * 0.18, Math.PI, 0, true); ctx.lineTo(sx + r * 0.25, sy); }
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(sx - r * 0.35, sy - r * 0.35, r * 0.28, 0, U.TAU); ctx.fill();
      if (b.wipe > 0) mop(ctx, sx, sy, r, b.wipe / 0.45);
      ctx.globalAlpha = 1;
    }
  };
  /* インキ壺の上の面（press.js から） */
  IK.fountainColor = function (u) {
    var o = IK.units[u];
    if (o.id < 0 || o.amt < 0.02) return null;
    return A.PAL[o.id].col;
  };
  /* 空を飛ぶ缶・注ぐインキ・しずく・きらきら（いちばん上に） */
  IK.drawAir = function (ctx) {
    var i, c, L = RP.light.c;
    for (i = 0; i < 4; i++) {
      c = IK.cans[i];
      if (c.st === 'home') continue;
      var lip = drawCan(ctx, c);
      if (c.st === 'pour' && c.t > 0.18 && c.t < 0.85) {
        var f = fountain(c.u), fx = cam.sx(f.x, f.z), fy = cam.sy(f.y + 0.02, f.z), w = Math.max(2, 0.05 * cam.k(f.z));
        ctx.strokeStyle = A.PAL[c.i].css; ctx.lineWidth = w; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(lip.lx, lip.ly); ctx.quadraticCurveTo(lip.lx + (fx - lip.lx) * 0.2, fy - (fy - lip.ly) * 0.1, fx, fy); ctx.stroke();
        ctx.lineCap = 'butt';
      }
    }
    /* ポンプから注ぐ（ユニットをさわったとき） */
    for (var u = 0; u < 4; u++) {
      var o = IK.units[u];
      if (o.flow > 0 && o.flowCol) {
        var ff = fountain(u), x = ff.x, z = ff.z, kk = cam.k(z);
        ctx.strokeStyle = o.flowCol; ctx.lineWidth = Math.max(2, 0.035 * kk); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cam.sx(x, z), cam.sy(UH + 0.42, z)); ctx.lineTo(cam.sx(x, z), cam.sy(UH + 0.02, z)); ctx.stroke();
        ctx.lineCap = 'butt';
      }
    }
    for (i = 0; i < IK.drops.length; i++) {
      var d = IK.drops[i], k = cam.k(d.z);
      ctx.fillStyle = d.col;
      ctx.beginPath(); ctx.arc(cam.sx(d.x, d.z), cam.sy(d.y, d.z), Math.max(1.5, d.r * k), 0, U.TAU); ctx.fill();
    }
    drawSparkles(ctx, IK.fx);
  };
  function drawSparkles(ctx, list) {
    for (var i = 0; i < list.length; i++) {
      var s = list[i], k = cam.k(s.z), sx = cam.sx(s.x, s.z), sy = cam.sy(s.y, s.z), q = s.t / 0.7;
      var r = (10 + 0.25 * k) * (0.4 + q), a = 1 - q;
      ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (var j = 0; j < 4; j++) { var an = j * Math.PI / 2 + q; ctx.moveTo(sx + Math.cos(an) * r * 0.3, sy + Math.sin(an) * r * 0.3); ctx.lineTo(sx + Math.cos(an) * r, sy + Math.sin(an) * r); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,240,' + (a * 0.9).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(sx, sy, 3 * (1 - q) + 1, 0, U.TAU); ctx.fill();
    }
  }
  IK.drawSparkles = drawSparkles;
  IK.UH = UH; IK.ZF = ZF;
})(window);
