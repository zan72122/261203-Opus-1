/* 輪転印刷機 — こまったこと：紙づまり（くしゃくしゃの紙をさわって取り出す）、乾燥機の熱すぎ（湯気・こげ色）、冷却ローラーの水
   こわい音・暗い画面は使わない。どれも、さわって直せる。 */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, cam = RP.cam, D = RP.draw, W = RP.web, LY = RP.layout, A = RP.art;
  var TR = RP.trb = {};
  var JAMX = [5.2, 7.5, 9.8, 12.0, 20.45];

  TR.reset = function () {
    TR.jam = null;
    TR.heat = 0; TR.boost = 0; TR.hotT = 0;
    TR.puffs = []; TR.balls = []; TR.water = []; TR.flare = 0;
    TR.jams = 0;
  };

  /* ---------- 紙づまり ---------- */
  TR.startJam = function (why) {
    if (TR.jam) return;
    var x = JAMX[Math.floor(Math.random() * JAMX.length)];
    /* カメラに近いほうを少し選びやすく */
    if (Math.random() < 0.5) { var best = JAMX[0], bd = 1e9; for (var i = 0; i < JAMX.length; i++) { var d = Math.abs(JAMX[i] - cam.x); if (d < bd) { bd = d; best = JAMX[i]; } } x = best; }
    TR.jam = { x: x, n: 5, grow: 0, t: 0, shake: 0, out: 0, bits: [], why: why };
    var r = Math.random;
    for (i = 0; i < 14; i++) TR.jam.bits.push({ x: x + (r() - 0.5) * 0.3, y: W.y + 0.1, z: (r() - 0.5) * 0.8, vx: (r() - 0.5) * 2, vy: 1 + r() * 2.5, vz: -r() * 1.5, t: 0, s: 0.03 + r() * 0.04, a: r() * 6 });
    TR.jams++;
    RP.audio.jam();
  };
  TR.tapJam = function () {
    var j = TR.jam;
    if (!j || j.out > 0) return;
    if (j.grow < 0.5) { j.shake = 1; return; }
    j.n--; j.shake = 1;
    var r = Math.random;
    TR.balls.push({ x: j.x + (r() - 0.5) * 0.2, y: W.y + 0.35, z: -0.3, vx: (r() - 0.5) * 2.5, vy: 2.6 + r(), vz: -1.6 - r(), t: 0, r: 0.07 + 0.04 * r(), rot: r() * 6, bounce: 0 });
    RP.audio.pull();
    if (j.n <= 0) { j.out = 0.001; RP.audio.fixed(); RP.game.event && RP.game.event('unjam'); }
  };
  TR.jamHeight = function () { var j = TR.jam; if (!j) return 0; return 0.62 * U.easeOut(j.grow) * (0.35 + 0.65 * j.n / 5) * (j.out > 0 ? 1 - U.sat(j.out / 0.5) : 1); };

  /* ---------- 乾燥機の熱 ---------- */
  TR.tapDryer = function () { TR.boost = Math.min(2.2, TR.boost + 0.42); TR.flare = 1; RP.audio.heat(); };
  TR.holdDryer = function (dt) { TR.boost = Math.min(2.2, TR.boost + 0.6 * dt); TR.flare = Math.max(TR.flare, 0.6); };
  TR.tapChill = function () {
    TR.boost = Math.max(0, TR.boost - 0.7); TR.heat = Math.max(0, TR.heat - 0.35);
    var ch = LY.chill, r = Math.random;
    for (var i = 0; i < 18; i++) { var c = ch[i % 3]; TR.water.push({ x: c.x + (r() - 0.5) * 0.3, y: c.y + c.r, z: -0.6 + r() * 0.2, vx: (r() - 0.5) * 1.5, vy: 1 + r() * 2, vz: -r() * 1.2, t: 0 }); }
    RP.audio.water();
  };
  TR.toast = function () { return TR.heat > 2.2 ? 2 : TR.heat > 1.6 ? 1 : 0; };

  TR.update = function (dt, run, v) {
    var i;
    /* 熱：回っていると温まる。さわるともっと（熱すぎると湯気・紙がこげ色に） */
    TR.boost = Math.max(0, TR.boost - dt * 0.055);
    var target = run * (0.85 + 0.2 * U.sat(v / 4)) + TR.boost;
    TR.heat = U.approach(TR.heat, target, 0.45, dt);
    TR.flare = Math.max(0, TR.flare - dt * 1.5);
    if (TR.heat > 1.6) {
      TR.hotT += dt;
      var rate = 3 + 5 * U.sat(TR.heat - 1.6);
      if (Math.random() < rate * dt) {
        var d = LY.dryer, r = Math.random, fromDuct = r() < 0.35;
        TR.puffs.push({ x: fromDuct ? (d.x0 + d.x1) / 2 + 0.4 + (r() - 0.5) * 0.3 : d.x0 + 0.3 + r() * (d.x1 - d.x0 - 0.6), y: fromDuct ? 3.2 + r() * 0.5 : d.y1 + 0.05, z: fromDuct ? 0.35 : (r() - 0.6) * 1.2, r: 0.12 + r() * 0.1, t: 0, vx: (r() - 0.5) * 0.25, vy: 0.4 + r() * 0.4, life: 2.2 + r() });
      }
    } else TR.hotT = 0;
    for (i = TR.puffs.length - 1; i >= 0; i--) { var p = TR.puffs[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 0.25; if (p.t > p.life) TR.puffs.splice(i, 1); }
    /* 紙づまり */
    var j = TR.jam;
    if (j) {
      j.t += dt;
      j.grow = Math.min(1, j.grow + dt * (0.7 + v * 0.3));
      j.shake = Math.max(0, j.shake - dt * 3);
      for (i = j.bits.length - 1; i >= 0; i--) { var b = j.bits[i]; b.t += dt; b.vy -= 6 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += dt * 5; if (b.y < 0.02) { b.y = 0.02; b.vx *= 0.3; b.vz *= 0.3; b.vy = 0; } if (b.t > 2.4) j.bits.splice(i, 1); }
      if (j.out > 0) { j.out += dt; if (j.out > 0.6) TR.jam = null; }
    }
    for (i = TR.balls.length - 1; i >= 0; i--) {
      var o = TR.balls[i]; o.t += dt; o.vy -= 9 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rot += dt * 8;
      if (o.y < o.r) { o.y = o.r; o.vy = -o.vy * 0.45; o.vx *= 0.7; o.vz *= 0.7; o.bounce++; }
      if (o.t > 1.6) { RP.ink.sparkle(o.x, o.y, o.z); TR.balls.splice(i, 1); }
    }
    for (i = TR.water.length - 1; i >= 0; i--) { var w = TR.water[i]; w.t += dt; w.vy -= 9 * dt; w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt; if (w.t > 0.8 || w.y < 0) TR.water.splice(i, 1); }
  };

  /* ---------- さわる所 ---------- */
  TR.hits = function (list) {
    var j = TR.jam;
    if (j && j.out === 0) {
      var h = Math.max(0.3, TR.jamHeight());
      var b = D.sbox(j.x - 0.55, j.x + 0.55, W.y - 0.15, W.y + h + 0.25, -0.6, 0.6, 18);
      list.push({ pri: 70, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, kind: 'jam', down: function () { TR.tapJam(); } });
    }
  };

  /* ---------- 描く ---------- */
  /* くしゃくしゃの紙（じゃばら） */
  function drawWad(ctx) {
    var j = TR.jam; if (!j) return;
    var L = RP.light.c, h = TR.jamHeight(), x = j.x + Math.sin(j.t * 40) * 0.03 * j.shake, K = 6;
    if (h < 0.01) return;
    var a = 0.16 + 0.12 * U.easeOut(j.grow), set = W.set;
    var tints = [[1, 1, 1], [0.9, 0.96, 1], [1, 0.93, 0.97], [1, 0.99, 0.9]];
    for (var i = 0; i < K; i++) {
      var y0 = W.y + h * i / K, y1 = W.y + h * (i + 1) / K;
      var xa = x + (i % 2 ? a : -a) * (1 - i * 0.06), xb = x + (i % 2 ? -a : a) * (1 - (i + 1) * 0.06);
      var za = -0.5 + 0.05 * Math.sin(i * 2.1), zb = 0.5 - 0.05 * Math.cos(i * 1.7);
      var face = (i % 2 ? 0.86 : 1.0);
      ctx.fillStyle = U.lit(U.tint3(A.PAPER, tints[i % 4]), face, L);
      ctx.beginPath(); D.mv(ctx, xa, y0, za); D.ln(ctx, xb, y1, za + 0.03); D.ln(ctx, xb, y1, zb - 0.03); D.ln(ctx, xa, y0, zb); ctx.closePath(); ctx.fill();
      /* 刷ってあった色のすじ */
      ctx.strokeStyle = 'rgba(' + (i % 3 === 0 ? '40,150,230' : i % 3 === 1 ? '230,60,140' : '240,200,30') + ',0.35)';
      ctx.lineWidth = Math.max(1, 0.03 * cam.k(0));
      ctx.beginPath(); D.mv(ctx, U.lerp(xa, xb, 0.5), U.lerp(y0, y1, 0.5), -0.3); D.ln(ctx, U.lerp(xa, xb, 0.5), U.lerp(y0, y1, 0.5), 0.25); ctx.stroke();
      /* 折り目のかげ */
      ctx.strokeStyle = 'rgba(0,0,0,0.13)'; ctx.lineWidth = 1;
      ctx.beginPath(); D.mv(ctx, xb, y1, za + 0.03); D.ln(ctx, xb, y1, zb - 0.03); ctx.stroke();
    }
    /* 前のはしの、くしゃっとしたふち */
    ctx.strokeStyle = 'rgba(90,90,90,0.25)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (i = 0; i <= K; i++) { var yy = W.y + h * i / K, xx = x + (i % 2 ? a : -a) * (1 - i * 0.06); if (i === 0) D.mv(ctx, xx, yy, -0.5); else D.ln(ctx, xx, yy, -0.5 + 0.05 * Math.sin(i * 2.1)); }
    ctx.stroke();
    /* 合図の黄色いふち（さわってほしい所） */
    if (j.out === 0 && j.grow >= 1) {
      var pul = 0.5 + 0.5 * Math.sin(RP.game.t * 4);
      var b = D.sbox(x - a - 0.1, x + a + 0.1, W.y - 0.05, W.y + h + 0.08, -0.55, -0.5, 0);
      ctx.strokeStyle = 'rgba(255,214,60,' + (0.35 + 0.35 * pul).toFixed(3) + ')'; ctx.lineWidth = 3;
      var cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rx = (b.x1 - b.x0) / 2 + 8, ry = (b.y1 - b.y0) / 2 + 8;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, U.TAU); ctx.stroke();
    }
    for (i = 0; i < j.bits.length; i++) {
      var bt = j.bits[i], k = cam.k(bt.z), s = bt.s * k;
      ctx.save(); ctx.translate(cam.sx(bt.x, bt.z), cam.sy(bt.y, bt.z)); ctx.rotate(bt.a);
      ctx.fillStyle = U.lit(A.PAPER, 0.95, L); ctx.fillRect(-s, -s * 0.6, s * 2, s * 1.2);
      ctx.restore();
    }
  }
  function drawBalls(ctx) {
    var L = RP.light.c;
    for (var i = 0; i < TR.balls.length; i++) {
      var o = TR.balls[i], k = cam.k(o.z), sx = cam.sx(o.x, o.z), sy = cam.sy(o.y, o.z), r = o.r * k;
      ctx.fillStyle = 'rgba(20,28,24,0.12)'; ctx.beginPath(); ctx.ellipse(cam.sx(o.x, o.z), cam.sy(0, o.z), r, r * 0.3, 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = U.lit(A.PAPER, 1, L); ctx.beginPath(); ctx.arc(sx, sy, r, 0, U.TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (var q = 0; q < 3; q++) { var an = o.rot + q * 2.1; ctx.moveTo(sx + Math.cos(an) * r * 0.2, sy + Math.sin(an) * r * 0.2); ctx.lineTo(sx + Math.cos(an + 0.7) * r * 0.85, sy + Math.sin(an + 0.7) * r * 0.85); }
      ctx.stroke();
    }
  }
  function drawPuffs(ctx) {
    for (var i = 0; i < TR.puffs.length; i++) {
      var p = TR.puffs[i], k = cam.k(p.z), q = p.t / p.life, a = 0.42 * Math.sin(Math.PI * Math.min(1, q * 1.3)) * (1 - q);
      if (a <= 0.005) continue;
      ctx.fillStyle = 'rgba(248,248,250,' + a.toFixed(3) + ')';
      var sx = cam.sx(p.x, p.z), sy = cam.sy(p.y, p.z), r = p.r * k;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, U.TAU); ctx.arc(sx + r * 0.7, sy + r * 0.2, r * 0.7, 0, U.TAU); ctx.arc(sx - r * 0.6, sy + r * 0.25, r * 0.6, 0, U.TAU); ctx.fill();
    }
    for (i = 0; i < TR.water.length; i++) {
      var w = TR.water[i], kk = cam.k(w.z);
      ctx.fillStyle = 'rgba(150,210,255,' + (0.8 * (1 - w.t / 0.8)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(cam.sx(w.x, w.z), cam.sy(w.y, w.z), Math.max(1.5, 0.025 * kk), 0, U.TAU); ctx.fill();
    }
  }
  TR.drawFront = function (ctx) { drawWad(ctx); drawBalls(ctx); drawPuffs(ctx); };
  TR.JAMX = JAMX;
})(window);
