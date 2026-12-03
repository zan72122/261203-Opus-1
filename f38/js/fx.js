/* 風車 — 演出（煙・湯気・きらきら・逆回しの風・雲のわたあめ・雲の帽子が飛ぶ・雨・虹・凧・夜の光の花・さわった輪）
   どれも数を決めておき、ふえ続けない。ぼかしの丸は起動時に作った小さな絵を貼るだけ（軽い）。 */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, cam = WF.cam;
  var FX = WF.fx = { parts: [], sparks: [], rings: [], blooms: [], rain: 0, rainbow: 0, kiteOn: false, flowers: false };
  var D2R = Math.PI / 180, HUB = 81.3;
  var MAXP = 220, MAXS = 90;
  var rnd = U.rng(4242);

  /* ぼかした丸の絵（白・灰・うすいピンク） */
  var SPR = {};
  function blob(r, g2, b) {
    var c = U.canvas(64, 64), x = c.getContext('2d');
    var gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(' + r + ',' + g2 + ',' + b + ',1)');
    gr.addColorStop(0.45, 'rgba(' + r + ',' + g2 + ',' + b + ',0.75)');
    gr.addColorStop(1, 'rgba(' + r + ',' + g2 + ',' + b + ',0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return c;
  }
  FX.init = function () { SPR.w = blob(255, 255, 255); SPR.g = blob(196, 198, 204); SPR.p = blob(255, 222, 238); SPR.y = blob(255, 236, 170); };

  function add(p) { if (FX.parts.length >= MAXP) FX.parts.shift(); FX.parts.push(p); return p; }
  function rearOf(t, back, up) {
    var psi = t.yaw * D2R, d = [-Math.sin(psi), 0, -Math.cos(psi)];
    return cam.proj(t.x - d[0] * back, t.hb + HUB + up, t.z - d[2] * back, {});
  }

  /* ---------- 風車からの煙・湯気 ---------- */
  FX.smoke = function (t) {
    var q = rearOf(t, 5, 2.5), s = cam.f / t.z;
    add({ k: t.k, spr: 'g', x: q.x, y: q.y, vx: 0, vy: -8 * Math.max(0.6, s), r: 2.2 * s + 2, gr: 3.2 * s + 2, life: 2.4 + rnd(), age: 0, a: 0.75 });
  };
  FX.steam = function (t) {
    var q = rearOf(t, 2, 3), s = cam.f / t.z;
    add({ k: t.k, spr: 'w', x: q.x + rnd.range(-6, 6) * s * 0.3, y: q.y, vx: 0, vy: -14 * Math.max(0.6, s), r: 1.4 * s + 1.5, gr: 2.4 * s + 1, life: 0.9 + rnd() * 0.5, age: 0, a: 0.7 });
  };
  FX.puffAt = function (t, h, n, size) {
    var s = cam.f / t.z;
    for (var i = 0; i < n; i++) add({ k: t.k, spr: 'g', x: h.x + rnd.range(-4, 4) * s, y: h.y + rnd.range(-3, 3) * s, vx: rnd.range(-12, 12) * s * 0.4, vy: rnd.range(-18, -6) * s * 0.4, r: 2 * s * size + 2, gr: 3 * s * size, life: 1.1 + rnd() * 0.5, age: 0, a: 0.7 });
  };
  /* 安全ブレーキ：ぽふっと煙の玉がいくつか */
  FX.tripBurst = function (t, h) {
    var s = cam.f / t.z;
    var q = rearOf(t, 3, 1.5);
    for (var i = 0; i < 7; i++) {
      var a = rnd() * U.TAU, sp = rnd.range(6, 16) * s * 0.5;
      add({ k: t.k, spr: i % 3 ? 'g' : 'w', x: q.x, y: q.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 6 * s * 0.4, r: 2.5 * s + 2, gr: 4.5 * s + 2, life: 1.8 + rnd() * 0.8, age: 0, a: 0.8 });
    }
    FX.ring(h.x, h.y, 255, 210, 120, Math.max(30, s * 30));
  };
  /* 雲の帽子が飛んでいく */
  FX.hatFly = function (t) {
    var psi = t.yaw * D2R, d = [-Math.sin(psi), 0, -Math.cos(psi)];
    var q = cam.proj(t.x - d[0] * 2, t.hb + HUB + 5.5, t.z - d[2] * 2, {}), s = cam.f / t.z;
    for (var i = 0; i < 4; i++) add({ k: t.k, spr: 'w', x: q.x + (i - 1.5) * 4 * s, y: q.y, vx: (WF.wind.dir * 18 + rnd.range(-6, 6)) * Math.max(0.6, s), vy: -16 * Math.max(0.6, s), r: 6 * s + 3, gr: 3 * s, life: 3.2 + rnd(), age: 0, a: 0.95 });
    if (WF.audio) WF.audio.fluff();
  };
  /* 雲のわたあめ：回っている羽根に雲が入ると、くるくる小さなわたになって飛びちる */
  FX.cotton = function (t, h) {
    var s = cam.f / t.z, R = 43 * s;
    for (var i = 0; i < 46; i++) {
      var a = rnd() * U.TAU, rr = rnd() * R * 0.9;
      var tx = Math.sin(a), ty = -Math.cos(a);      /* 時計回りの向き */
      var sp = rnd.range(0.6, 1.4) * R * 0.9;
      add({ k: t.k, spr: i % 4 === 0 ? 'p' : 'w', x: h.x + Math.cos(a) * rr, y: h.y + Math.sin(a) * rr, vx: tx * sp + Math.cos(a) * sp * 0.4, vy: ty * sp + Math.sin(a) * sp * 0.4, r: rnd.range(2.5, 6) * Math.max(0.7, s), gr: 1.5 * s, life: rnd.range(2.5, 4.5), age: 0, a: 0.95, drag: 1.4, fall: 5 * s });
    }
    FX.sparkleAt(h, 10, 1.4);
    FX.ring(h.x, h.y, 255, 240, 250, R * 1.3);
  };
  /* 逆回しの風車から吹き出す空気のすじ */
  FX.fanAir = function (t, dt) {
    t.airT = (t.airT || 0) - dt;
    if (t.airT > 0) return;
    t.airT = 0.07;
    var h = WF.turbines.hubScreen(t, {}), s = cam.f / t.z, R = 43 * s;
    var a = rnd() * U.TAU, rr = R * rnd.range(0.3, 0.9);
    add({ k: t.k, air: 1, x: h.x + Math.cos(a) * rr, y: h.y + Math.sin(a) * rr, vx: Math.cos(a) * R * 0.9 - WF.wind.dir * R * 0.5, vy: Math.sin(a) * R * 0.5 + R * 0.2, r: R * 0.18, gr: R * 0.25, life: 0.9, age: 0, a: 0.5, ang: a });
    /* 綿毛も逆向きに */
    var W = WF.wind;
    if (W.bits.length < 90 && rnd() < 0.5) W.bits.push({ x: h.x + rnd.range(-R, R) * 0.5, y: h.y + rnd.range(-R, R) * 0.5, vx: -W.dir * rnd.range(150, 300), vy: rnd.range(-20, 40), life: rnd.range(2, 3.5), age: 0, s: rnd.range(1, 2.4), ph: rnd() * 10 });
  };

  /* ---------- きらきら・輪 ---------- */
  FX.sparkleAt = function (h, n, size) {
    for (var i = 0; i < n; i++) {
      if (FX.sparks.length >= MAXS) FX.sparks.shift();
      var a = rnd() * U.TAU, sp = rnd.range(30, 90) * size;
      FX.sparks.push({ x: h.x, y: h.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, s: rnd.range(2, 4.2) * size, life: rnd.range(0.7, 1.2), age: 0, c: rnd() < 0.5 ? '255,250,210' : '255,255,255' });
    }
  };
  FX.ring = function (x, y, r, g2, b, size) {
    if (FX.rings.length > 16) FX.rings.shift();
    FX.rings.push({ x: x, y: y, c: r + ',' + g2 + ',' + b, s: size || 40, age: 0, life: 0.7 });
  };

  /* ---------- 夜の光の花（大成功の夜） ---------- */
  var bloomT = 0;
  var BC = ['255,220,120', '255,150,180', '150,210,255', '190,255,160', '255,190,120'];
  function bloom() {
    var x = cam.W * rnd.range(0.5, 0.95), y = cam.hy - cam.H * rnd.range(0.12, 0.36);
    var c = BC[Math.floor(rnd() * BC.length)], n = 22;
    var b = { x: x, y: y, c: c, c2: BC[Math.floor(rnd() * BC.length)], R: cam.H * rnd.range(0.05, 0.085), age: 0, life: 2.4, n: n, rot: rnd() * 6 };
    if (FX.blooms.length > 8) FX.blooms.shift();
    FX.blooms.push(b);
    if (WF.audio) WF.audio.bloom(x / cam.W * 2 - 1);
  }

  /* ---------- 凧 ---------- */
  var kite = { a: 0, x: 0, y: 0, vx: 0, vy: 0, tail: [], init: false };
  function kiteUpdate(dt, t) {
    var W = WF.wind;
    kite.a = U.approach(kite.a, FX.kiteOn ? 1 : 0, FX.kiteOn ? 0.5 : 0.35, dt);
    var x0 = cam.W * 0.2, y0 = cam.H + 30;
    if (!kite.init || kite.a < 0.01) { kite.x = x0; kite.y = y0; kite.vx = 0; kite.vy = 0; kite.init = true; kite.tail.length = 0; }
    var lift = U.sat(W.speed / 12) * kite.a;
    var tx = x0 + W.dir * cam.W * 0.2 + Math.sin(t * 0.7) * 40 + Math.sin(t * 2.3) * 12;
    var ty = U.lerp(y0, cam.H * 0.14 + Math.sin(t * 0.9) * 25, lift);
    kite.vx += ((tx - kite.x) * 1.6 - kite.vx * 1.4) * dt;
    kite.vy += ((ty - kite.y) * 1.6 - kite.vy * 1.4) * dt;
    kite.x += kite.vx * dt; kite.y += kite.vy * dt;
    if (!kite.tail.length) for (var i = 0; i < 9; i++) kite.tail.push({ x: kite.x, y: kite.y });
    var px = kite.x, py = kite.y + 18;
    for (var j = 0; j < kite.tail.length; j++) {
      var q = kite.tail[j];
      var wx = px - W.dir * 9 + Math.sin(t * 6 + j * 0.8) * 4, wy = py + 9;
      q.x += (wx - q.x) * Math.min(1, dt * 14); q.y += (wy - q.y) * Math.min(1, dt * 14);
      px = q.x; py = q.y;
    }
  }
  function kiteDraw(ctx, p) {
    if (kite.a < 0.02 || kite.y > cam.H + 20) return;
    var x = kite.x, y = kite.y, s = U.clamp(cam.H / 834, 0.8, 1.3) * 22, tilt = U.clamp(kite.vx * 0.003, -0.4, 0.4) + Math.sin(WF.game.t * 3) * 0.06;
    var lt = U.mix3([1, 1, 1], p.land, 0.6);
    /* 糸（下の画面の外へ） */
    ctx.strokeStyle = 'rgba(60,60,60,' + (0.45 * kite.a).toFixed(3) + ')'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y + s * 0.4); ctx.quadraticCurveTo(x - WF.wind.dir * 60, (y + cam.H) * 0.6, cam.W * 0.16, cam.H + 30); ctx.stroke();
    /* しっぽ */
    ctx.strokeStyle = U.css(U.mul3([1, 0.95, 0.7], lt), kite.a); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y + s);
    for (var i = 0; i < kite.tail.length; i++) ctx.lineTo(kite.tail[i].x, kite.tail[i].y);
    ctx.stroke();
    for (i = 1; i < kite.tail.length; i += 2) {
      var q = kite.tail[i];
      ctx.fillStyle = U.css(U.mul3(i % 4 === 1 ? [0.35, 0.65, 0.95] : [0.98, 0.82, 0.3], lt), kite.a);
      ctx.beginPath(); ctx.moveTo(q.x - 5, q.y - 3); ctx.lineTo(q.x + 5, q.y + 3); ctx.lineTo(q.x + 5, q.y - 3); ctx.lineTo(q.x - 5, q.y + 3); ctx.closePath(); ctx.fill();
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
    var c1 = U.css(U.mul3([0.92, 0.3, 0.27], lt), kite.a), c2 = U.css(U.mul3([0.98, 0.78, 0.25], lt), kite.a);
    ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, -s * 0.15); ctx.lineTo(0, s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(-s * 0.7, -s * 0.15); ctx.lineTo(0, s); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,40,' + (0.7 * kite.a).toFixed(3) + ')'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.moveTo(-s * 0.7, -s * 0.15); ctx.lineTo(s * 0.7, -s * 0.15); ctx.stroke();
    ctx.restore();
  }

  /* ---------- 毎フレーム ---------- */
  FX.update = function (dt, t) {
    var W = WF.wind, i, p;
    var drift = W.dir * (10 + W.speed * 5);
    for (i = FX.parts.length - 1; i >= 0; i--) {
      p = FX.parts[i];
      p.age += dt;
      if (p.age > p.life) { FX.parts.splice(i, 1); continue; }
      if (p.air) { p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.gr * dt; continue; }
      var dr = p.drag || 0.5;
      p.vx += (drift - p.vx) * Math.min(1, dr * dt);
      p.vy += ((p.fall || -4) - p.vy) * Math.min(1, dr * 0.6 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.gr * dt;
    }
    for (i = FX.sparks.length - 1; i >= 0; i--) {
      p = FX.sparks[i]; p.age += dt;
      if (p.age > p.life) { FX.sparks.splice(i, 1); continue; }
      p.vx *= Math.exp(-2.5 * dt); p.vy = p.vy * Math.exp(-2.5 * dt) + 30 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (i = FX.rings.length - 1; i >= 0; i--) { FX.rings[i].age += dt; if (FX.rings[i].age > FX.rings[i].life) FX.rings.splice(i, 1); }
    for (i = FX.blooms.length - 1; i >= 0; i--) { FX.blooms[i].age += dt; if (FX.blooms[i].age > FX.blooms[i].life) FX.blooms.splice(i, 1); }
    if (FX.flowers) { bloomT -= dt; if (bloomT <= 0) { bloomT = rnd.range(0.7, 1.6); bloom(); } }
    kiteUpdate(dt, t);
  };

  function drawPart(ctx, p) {
    var k = p.age / p.life, a = p.a * Math.sin(Math.PI * Math.min(1, k * 1.15 + 0.05)) * (1 - k * 0.3);
    if (a < 0.01) return;
    if (p.air) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, p.ang - 0.5, p.ang + 0.5); ctx.stroke();
      return;
    }
    ctx.globalAlpha = a;
    ctx.drawImage(SPR[p.spr], p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    ctx.globalAlpha = 1;
  }
  /* 風車の層ごと（手前の丘にかくれるように） */
  FX.drawLayer = function (ctx, k) {
    for (var i = 0; i < FX.parts.length; i++) if (FX.parts[i].k === k) drawPart(ctx, FX.parts[i]);
  };

  /* 空：虹・夜の光の花・雨雲の下の雨 */
  FX.drawSky = function (ctx, p, t) {
    if (FX.rainbow > 0.01) {
      var cx = cam.W * 0.78, cy = cam.hy + cam.H * 0.3, R = cam.H * 0.78;
      var cols = ['232,80,74', '242,150,58', '242,222,90', '108,196,106', '90,160,224', '120,110,210'];
      var bw = Math.max(5, cam.H * 0.012);
      ctx.lineWidth = bw;
      for (var i = 0; i < cols.length; i++) {
        ctx.strokeStyle = 'rgba(' + cols[i] + ',' + (0.3 * FX.rainbow).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(cx, cy, R - i * bw, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      }
    }
    if (FX.blooms.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (var j = 0; j < FX.blooms.length; j++) {
        var b = FX.blooms[j], k = b.age / b.life, rr = b.R * U.easeOut(Math.min(1, k * 1.6)), al = (1 - k) * (k < 0.08 ? k / 0.08 : 1);
        for (var m = 0; m < b.n; m++) {
          var an = b.rot + m / b.n * U.TAU, x = b.x + Math.cos(an) * rr, y = b.y + Math.sin(an) * rr + k * k * 18;
          ctx.fillStyle = 'rgba(' + (m % 2 ? b.c : b.c2) + ',' + (0.85 * al).toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(x, y, 1.8 + (1 - k) * 1.2, 0, U.TAU); ctx.fill();
        }
        if (k < 0.3) {
          var gg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.R * 0.8);
          gg.addColorStop(0, 'rgba(' + b.c + ',' + (0.3 * (1 - k / 0.3)).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(' + b.c + ',0)');
          ctx.fillStyle = gg; ctx.fillRect(b.x - b.R, b.y - b.R, b.R * 2, b.R * 2);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    /* 雨雲の下の雨のすじ（遠くの雨） */
    var CL = WF.clouds, W = WF.wind;
    ctx.strokeStyle = 'rgba(200,212,230,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath();
    var any = false;
    for (var c = 0; c < CL.list.length; c++) {
      var cl = CL.list[c];
      if (!(cl.dark > 0.5) || cl.hide > 0) continue;
      var r = CL.rect(cl);
      if (!r) continue;
      any = true;
      var y0 = r.y + r.h * 0.75, y1 = cam.hy + 4, n = 14;
      for (var q = 0; q < n; q++) {
        var fx2 = ((q * 0.618 + c * 0.37) % 1), x0 = r.x + r.w * (0.15 + 0.7 * fx2);
        var ph = ((t * 1.6 + q * 0.37) % 1), ya = y0 + (y1 - y0) * ph, yb = Math.min(y1, ya + (y1 - y0) * 0.18);
        ctx.moveTo(x0 + W.dir * (ya - y0) * 0.08, ya); ctx.lineTo(x0 + W.dir * (yb - y0) * 0.08, yb);
      }
    }
    if (any) ctx.stroke();
  };

  /* 手前：雨・凧・きらきら・輪 */
  FX.drawFront = function (ctx, p, t) {
    var i;
    if (FX.rain > 0.02) {
      var W = WF.wind, n = Math.round(150 * FX.rain), sl = W.dir * 0.35;
      ctx.strokeStyle = 'rgba(225,232,245,' + (0.28 * FX.rain).toFixed(3) + ')'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (i = 0; i < n; i++) {
        var h1 = (i * 0.7548) % 1, h2 = (i * 0.5698 + 0.3) % 1;
        var len = 14 + h2 * 16, y = ((h2 * cam.H * 1.3 + t * (520 + h1 * 260)) % (cam.H * 1.3)) - cam.H * 0.15;
        var x = ((h1 * cam.W * 1.4 + y * sl) % (cam.W * 1.4)) - cam.W * 0.2;
        ctx.moveTo(x, y); ctx.lineTo(x + sl * len, y + len);
      }
      ctx.stroke();
    }
    kiteDraw(ctx, p);
    for (i = 0; i < FX.rings.length; i++) {
      var r = FX.rings[i], k = r.age / r.life;
      ctx.strokeStyle = 'rgba(' + r.c + ',' + (0.6 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 2.5 * (1 - k) + 0.5;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.s * (0.3 + 0.7 * U.easeOut(k)), 0, U.TAU); ctx.stroke();
    }
    for (i = 0; i < FX.sparks.length; i++) {
      var s = FX.sparks[i], kk = s.age / s.life, a = Math.sin(Math.PI * kk);
      WF.rec.star(ctx, s.x, s.y, s.s * (0.6 + 0.4 * a), 'rgba(' + s.c + ',' + (0.95 * a).toFixed(3) + ')');
    }
  };

  FX.reset = function () { FX.parts.length = 0; FX.sparks.length = 0; FX.rings.length = 0; FX.blooms.length = 0; FX.kiteOn = false; FX.flowers = false; };
})(window);
