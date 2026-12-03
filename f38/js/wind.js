/* 風車 — 風（なぞった指から風が生まれる）。草の波・指のあとの空気のすじ・綿毛、さわる合図 */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, cam = WF.cam, LD = WF.land, TB = WF.turbines;
  var W = WF.wind = {
    speed: 0.6, base: 0.6, boost: 0, boostMax: 3, gustMax: 4, dir: 1, dirT: 1, yaw: 28, energy: 0,
    trails: [], sheens: [], bits: [], strokes: 0
  };
  var rnd = U.rng(31);
  var CLOUD_K = 1;

  W.reset = function () {
    W.speed = 0.6; W.base = 0.6; W.boost = 0; W.energy = 0; W.strokes = 0;
    W.trails.length = 0; W.sheens.length = 0; W.bits.length = 0;
  };

  /* ---------- なぞる（指ごとに1本のすじ） ---------- */
  W.down = function (x, y) {
    var tr = { pts: [{ x: x, y: y, a: 1 }], age: 0, last: 0, live: true };
    W.trails.push(tr);
    if (W.trails.length > 10) W.trails.shift();
    /* さわっただけでも、ふわっと小さな風 */
    W.push(x, y, 0, 0, 40, 200);
    return tr;
  };
  W.move = function (tr, x, y, dt) {
    var l = tr.pts[tr.pts.length - 1], dx = x - l.x, dy = y - l.y, len = Math.hypot(dx, dy);
    if (len < 4) return 0;
    tr.pts.push({ x: x, y: y, a: 1 });
    if (tr.pts.length > 60) tr.pts.shift();
    tr.last = 0;
    var v = len / Math.max(0.008, dt);
    W.push(x, y, dx, dy, len, v);
    return v;
  };
  W.up = function (tr) { if (tr) tr.live = false; };

  /* 風を足す。len は動いた長さ(px)、v は速さ(px/s) */
  W.push = function (x, y, dx, dy, len, v) {
    var diag = Math.hypot(cam.W, cam.H), k = len / diag;
    W.energy += k;
    W.strokes += k;
    W.boost = Math.min(W.boostMax, W.boost + k * 2.4);
    if (Math.abs(dx) > Math.abs(dy) * 0.35 && Math.abs(dx) > 6) W.dirT = U.clamp(W.dirT + dx / diag * 3.2, -1, 1);
    /* 近くの風車に、すぐ強い風。遠くの風車には、少しおくれて弱い風 */
    for (var i = 0; i < TB.list.length; i++) {
      var t = TB.list[i], h = TB.hubScreen(t, tmpH), rp = TB.R * cam.f / t.z;
      var dd = Math.hypot(h.x - x, h.y - y);
      var near = U.sat(1 - (dd - rp) / (rp * 1.2 + 140));
      var amt = k * (2.0 + 9 * near) * (W.gustK === undefined ? 1 : W.gustK);
      TB.addGust(t, Math.min(amt, W.gustMax), 0.05 + dd / 900);
    }
    /* 草の上を走る風の帯 */
    if (len > 0 && rnd() < Math.min(1, len / 60)) spawnSheen(x, rnd() < 0.5 ? 4 : 5, 0.6 + Math.min(1, v / 1500));
    /* 綿毛 */
    var nb = Math.min(3, Math.floor(len / 30 + rnd()));
    for (var j = 0; j < nb && W.bits.length < 90; j++) {
      W.bits.push({ x: x + rnd.range(-20, 20), y: y + rnd.range(-20, 20), vx: dx * 4 + W.dir * 40, vy: dy * 2 - 10, life: rnd.range(3, 5.5), age: 0, s: rnd.range(1, 2.4), ph: rnd() * 10 });
    }
  };
  var tmpH = {};

  function spawnSheen(sx, k, strength) {
    if (W.sheens.length > 26) return;
    var d = LD.DEFS[k], v = rnd.range(0.15, 0.85), z = U.lerp(d.z, d.zN, v);
    W.sheens.push({ k: k, x: cam.wx(sx, z) + rnd.range(-10, 10), v: v, w: rnd.range(0.35, 0.7) * z * 0.35, age: 0, life: rnd.range(2.2, 3.6), a: strength });
  }
  /* 強い風の前ぶれ：手前の丘と草原いっぱいに */
  W.front = function () {
    for (var i = 0; i < 14; i++) spawnSheen(rnd() * cam.W * 1.2 - (W.dir > 0 ? cam.W * 0.3 : -cam.W * 0.1), i % 3 === 0 ? 3 : i % 2 ? 4 : 5, 1.2);
  };

  W.update = function (dt, t) {
    W.boost = U.approach(W.boost, 0, 0.09, dt);
    var target = W.base + W.boost;
    W.speed = U.approach(W.speed, target, target > W.speed ? 0.9 : 0.35, dt);
    W.dir = U.approach(W.dir, W.dirT >= 0 ? 1 : -1, 0.5, dt);
    W.yaw = 28 * W.dir;
    var i;
    /* 指のあとは、風に流されながら消える */
    for (i = W.trails.length - 1; i >= 0; i--) {
      var tr = W.trails[i];
      tr.age += dt; tr.last += dt;
      for (var j = 0; j < tr.pts.length; j++) { tr.pts[j].a -= dt / 1.1; tr.pts[j].x += W.dir * (20 + W.speed * 6) * dt; }
      while (tr.pts.length && tr.pts[0].a <= 0) tr.pts.shift();
      if (!tr.pts.length && !tr.live) W.trails.splice(i, 1);
    }
    for (i = W.sheens.length - 1; i >= 0; i--) {
      var s = W.sheens[i];
      s.age += dt;
      s.x += W.dir * (3 + W.speed * 1.6) * (LD.DEFS[s.k].z / 300) * dt;
      if (s.age > s.life) W.sheens.splice(i, 1);
    }
    /* 風があると、草の上をときどき風の帯が走る */
    if (W.speed > 2.5 && rnd() < dt * (W.speed - 2) * 0.22) spawnSheen(rnd() * cam.W, rnd() < 0.3 ? 3 : rnd() < 0.5 ? 4 : 5, 0.35 + W.speed * 0.05);
    for (i = W.bits.length - 1; i >= 0; i--) {
      var b = W.bits[i];
      b.age += dt;
      var wv = W.dir * (30 + W.speed * 14);
      b.vx = U.approach(b.vx, wv, 0.8, dt);
      b.vy = U.approach(b.vy, -8 + 18 * Math.sin(t * 1.7 + b.ph), 1.2, dt);
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.age > b.life || b.x < -30 || b.x > cam.W + 30) W.bits.splice(i, 1);
    }
    /* 強い風のときは、遠くからも綿毛がとんでくる */
    if (W.speed > 8 && W.bits.length < 40 && rnd() < dt * 2.2) {
      W.bits.push({ x: W.dir > 0 ? -10 : cam.W + 10, y: cam.hy + rnd() * (cam.H - cam.hy) * 0.8 - 40, vx: W.dir * 200, vy: 0, life: 8, age: 0, s: rnd.range(1, 2), ph: rnd() * 10 });
    }
  };

  /* 草のたおれる角度（ラジアン） */
  W.bend = function (wx, sx, t) {
    var sp = W.speed;
    var gust = 0.5 + 0.5 * Math.sin(wx * 0.11 - t * (0.8 + sp * 0.18) * W.dir) * Math.sin(wx * 0.037 + t * 0.4);
    var b = W.dir * (0.06 + 0.03 * sp) * (0.6 + 0.8 * gust);
    for (var i = 0; i < W.sheens.length; i++) {
      var s = W.sheens[i];
      if (s.k !== 5) continue;
      var q = LD.ground(5, s.x, s.v, tmpG), dx = (sx - q.x) / (s.w * q.s * 0.7 + 30);
      if (dx > -2 && dx < 2) b += W.dir * 0.32 * s.a * Math.exp(-dx * dx * 2) * Math.sin(Math.PI * U.sat(s.age / s.life));
    }
    return b;
  };
  var tmpG = {};

  /* 草の上の風の帯（その層の切りぬきの中で呼ばれる） */
  W.drawSheens = function (ctx, k, p) {
    var col = U.mix3(U.mix3([1, 1, 0.92], p.sun, 0.4), p.land, 0.4);
    for (var i = 0; i < W.sheens.length; i++) {
      var s = W.sheens[i];
      if (s.k !== k) continue;
      var q = LD.ground(k, s.x, s.v, tmpG), life = Math.sin(Math.PI * U.sat(s.age / s.life));
      var w = s.w * q.s, h = Math.max(4, w * 0.16);
      if (q.x + w < 0 || q.x - w > cam.W) continue;
      var a = 0.13 * s.a * life * (0.4 + 0.6 * p.sunI);
      if (a < 0.005) continue;
      ctx.save();
      ctx.translate(q.x, q.y); ctx.scale(1, h / w);
      var rg = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
      rg.addColorStop(0, U.css(col, a)); rg.addColorStop(0.6, U.css(col, a * 0.45)); rg.addColorStop(1, U.css(col, 0));
      ctx.fillStyle = rg; ctx.fillRect(-w, -w, w * 2, w * 2);
      ctx.restore();
    }
  };

  /* 指のあとの空気のすじと綿毛 */
  W.drawAir = function (ctx, p) {
    var i, j;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var c = U.mix3([1, 1, 1], p.glow, 0.3 * U.sat(p.S));
    for (i = 0; i < W.trails.length; i++) {
      var pts = W.trails[i].pts;
      if (pts.length < 2) continue;
      for (var pass = 0; pass < 2; pass++) {
        ctx.lineWidth = pass ? 3 : 14;
        for (j = 1; j < pts.length; j++) {
          var a = Math.min(pts[j].a, pts[j - 1].a);
          if (a <= 0) continue;
          ctx.strokeStyle = U.css(c, (pass ? 0.28 : 0.09) * a * a);
          ctx.beginPath(); ctx.moveTo(pts[j - 1].x, pts[j - 1].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke();
        }
      }
    }
    var bc = U.mix3([1, 1, 0.96], p.sun, 0.3);
    for (i = 0; i < W.bits.length; i++) {
      var b = W.bits[i], aa = Math.sin(Math.PI * U.sat(b.age / b.life)) * (0.35 + 0.5 * p.sunI);
      ctx.fillStyle = U.css(bc, aa * 0.8);
      ctx.beginPath(); ctx.arc(b.x, b.y, b.s, 0, U.TAU); ctx.fill();
    }
  };

  /* さわる合図：空を光の点がすーっとなぞっていく（文字は使わない） */
  W.drawHint = function (ctx, t, a) {
    if (a < 0.01) return;
    var per = 3.8, u = (t % per) / per;
    if (u > 0.78) return;
    var k = u / 0.78;
    var x0 = cam.W * 0.16, x1 = cam.W * 0.84, yb = cam.hy * 0.4, amp = cam.hy * 0.1;
    var fade = a * Math.sin(Math.PI * Math.min(1, k * 1.1));
    function at(kk) { var e = U.easeOut(U.sat(kk)); return [U.lerp(x0, x1, e), yb - Math.sin(e * Math.PI) * amp]; }
    /* 光のすじ（うしろほど細く、うすく） */
    ctx.lineCap = 'round';
    var n = 26, prev = at(k - 0.3);
    for (var i = 1; i <= n; i++) {
      var kk = k - 0.3 + 0.3 * i / n;
      if (kk < 0) { prev = at(kk); continue; }
      var q = at(kk), w = i / n;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.42 * fade * w * w).toFixed(3) + ')';
      ctx.lineWidth = 2 + 9 * w;
      ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
      prev = q;
    }
    /* 先頭のやわらかい光 */
    var h = at(k), r = 26;
    var rg = ctx.createRadialGradient(h[0], h[1], 0, h[0], h[1], r);
    rg.addColorStop(0, 'rgba(255,255,255,' + (0.85 * fade).toFixed(3) + ')');
    rg.addColorStop(0.35, 'rgba(255,255,255,' + (0.35 * fade).toFixed(3) + ')');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(h[0] - r, h[1] - r, r * 2, r * 2);
  };
  W.CLOUD_K = CLOUD_K;
})(window);
