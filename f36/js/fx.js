/* 天文台の望遠鏡 — 外の小さなできごと
   ほこり（筒がシャッターにぶつかった）、湯気（モーターが熱くなった）、とれたネジ（丘をころがる・タップでもどる）、
   ススキの綿毛、まぶしかったあとの目の残像、さわった所の目印、流れ星のきらめき、夜明けの鳥。
   座標は層ごと（p=1 が天文台の丘、p=1.35 が手前のススキ、p<0 は画面そのもの）。 */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view, L = OB.layout, cam = OB.cam;
  var FX = OB.fx = { parts: [], bolts: [], birds: [], after: [], ring: null, hint: null };
  var R = Math.random;

  FX.reset = function () {
    FX.parts.length = 0; FX.bolts.length = 0; FX.birds.length = 0; FX.after.length = 0; FX.ring = null; FX.hint = null;
  };
  function sc() { return L.rW / 120; }
  function part(o) { o.age = 0; FX.parts.push(o); if (FX.parts.length > 220) FX.parts.shift(); }

  /* ほこり：やわらかい灰色のぽわぽわ（層1） */
  FX.dust = function (x, y, n, k) {
    var s = sc() * (k || 1);
    for (var i = 0; i < n; i++) {
      part({ kind: 'dust', p: 1, x: x + (R() - 0.5) * 30 * s, y: y + (R() - 0.5) * 10 * s, vx: (R() - 0.5) * 60 * s, vy: -(8 + R() * 26) * s,
        r: (5 + R() * 7) * s, life: 1.1 + R() * 0.9 });
    }
  };
  /* 湯気：白くふわっとのぼって広がる（層1） */
  FX.steam = function (x, y, n, k) {
    var s = sc() * (k || 1);
    for (var i = 0; i < n; i++) {
      part({ kind: 'steam', p: 1, x: x + (R() - 0.5) * 16 * s, y: y, vx: (R() - 0.5) * 14 * s + 6 * s, vy: -(28 + R() * 22) * s,
        r: (5 + R() * 5) * s, grow: (14 + R() * 10) * s, life: 1.6 + R() * 1.0, ph: R() * 9 });
    }
  };
  /* ススキの綿毛（層1.35）：風にのって右へ */
  FX.seeds = function (x, y, n) {
    for (var i = 0; i < n; i++) {
      part({ kind: 'seed', p: 1.35, x: x + (R() - 0.5) * 30, y: y + (R() - 0.5) * 30, vx: 20 + R() * 40, vy: -(10 + R() * 25),
        r: 2.2 + R() * 1.6, life: 3 + R() * 2.5, ph: R() * 9 });
    }
  };
  /* きらめき（画面の座標） */
  FX.sparkle = function (x, y, n, rad, col) {
    for (var i = 0; i < n; i++) {
      var a = R() * U.TAU, v = (0.3 + R()) * (rad || 60);
      part({ kind: 'spark', p: -1, x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + R() * 3, life: 0.7 + R() * 0.6, col: col || '255,244,210' });
    }
  };
  /* まぶしいものを見たあとの残像：みどり・むらさきのやわらかい丸がふわふわ消える（画面） */
  FX.afterimage = function () {
    for (var i = 0; i < 5; i++) {
      FX.after.push({ x: V.W * (0.35 + R() * 0.3), y: V.H * (0.3 + R() * 0.35), r: Math.min(V.W, V.H) * (0.05 + R() * 0.06),
        vx: (R() - 0.5) * 30, vy: (R() - 0.5) * 20, t: 0, life: 2.6 + R() * 1.4, c: i % 2 ? '170,255,200' : '215,180,255' });
    }
  };

  /* ---------- ネジ：とれて、丘をころがって止まる。タップで、ぴょんと戻る ---------- */
  FX.popBolt = function (x, y) {
    var s = sc(), dir = R() < 0.5 ? -1 : 1;
    FX.bolts.push({ x: x, y: y, vx: dir * (55 + R() * 45) * s, vy: -(130 + R() * 40) * s, rot: 0, vr: dir * 9, st: 'fly', t: 0, gl: R() * 3, bounces: 0 });
  };
  FX.boltsResting = function () { var n = 0; for (var i = 0; i < FX.bolts.length; i++) if (FX.bolts[i].st !== 'home') n++; return n; };
  /* 画面の点の近くにあるネジ（大きめにとる） */
  FX.boltAt = function (sx, sy) {
    var best = -1, bd = 1e9;
    for (var i = 0; i < FX.bolts.length; i++) {
      var b = FX.bolts[i];
      if (b.st === 'home') continue;
      var x = cam.tx(b.x, 1), y = cam.ty(b.y, 1), d = Math.sqrt((x - sx) * (x - sx) + (y - sy) * (y - sy));
      if (d < Math.max(46, L.rW * cam.m(1) * 0.3) && d < bd) { bd = d; best = i; }
    }
    return best;
  };
  FX.boltHome = function (i, to) {
    var b = FX.bolts[i];
    b.st = 'home'; b.t = 0; b.hx = b.x; b.hy = b.y; b.tx = to.x; b.ty = to.y;
  };

  FX.update = function (dt, S) {
    var i, s = sc();
    for (i = FX.parts.length - 1; i >= 0; i--) {
      var q = FX.parts[i];
      q.age += dt;
      if (q.age > q.life) { FX.parts.splice(i, 1); continue; }
      if (q.kind === 'seed') { q.vx += (Math.sin(q.age * 2 + q.ph) * 12) * dt; q.vy += (Math.cos(q.age * 1.7 + q.ph) * 10 - 2) * dt; }
      else if (q.kind === 'steam') { q.vx += Math.sin(q.age * 3 + q.ph) * 10 * s * dt; q.vy *= Math.exp(-0.6 * dt); }
      else if (q.kind === 'dust') { q.vx *= Math.exp(-1.5 * dt); q.vy = q.vy * Math.exp(-1.2 * dt) + 6 * s * dt; }
      else if (q.kind === 'spark') { q.vx *= Math.exp(-2.5 * dt); q.vy = q.vy * Math.exp(-2.5 * dt) + 30 * dt; }
      q.x += q.vx * dt; q.y += q.vy * dt;
    }
    for (i = FX.after.length - 1; i >= 0; i--) {
      var a = FX.after[i]; a.t += dt; a.x += a.vx * dt; a.y += a.vy * dt;
      if (a.t > a.life) FX.after.splice(i, 1);
    }
    for (i = FX.bolts.length - 1; i >= 0; i--) {
      var b = FX.bolts[i];
      b.t += dt; b.gl += dt;
      if (b.st === 'fly') {
        b.vy += 520 * s * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
        var gy = OB.land.hillY(b.x) - 2.5 * s;
        if (b.y > gy && b.vy > 0) {
          b.y = gy; b.bounces++;
          if (OB.audio) OB.audio.tink(0.8 / b.bounces);
          if (b.bounces > 2 || Math.abs(b.vy) < 60 * s) { b.st = 'roll'; b.vy = 0; }
          else { b.vy = -b.vy * 0.38; b.vx *= 0.7; }
        }
      } else if (b.st === 'roll') {
        /* 坂をころがって、草で止まる */
        var slope = (OB.land.hillY(b.x + 2) - OB.land.hillY(b.x - 2)) / 4;
        b.rt = (b.rt || 0) + dt;
        b.vx += slope * 160 * s * dt; b.vx *= Math.exp(-(2.5 + b.rt * 3) * dt);
        b.x += b.vx * dt; b.y = OB.land.hillY(b.x) - 2.5 * s; b.rot += b.vx * dt / (3 * s);
        if (Math.abs(b.vx) < 3 * s || b.rt > 1.6) { b.vx = 0; b.st = 'rest'; }
      } else if (b.st === 'home') {
        var u = U.sat(b.t / 0.7), e = U.easeInOut(u);
        b.x = U.lerp(b.hx, b.tx, e); b.y = U.lerp(b.hy, b.ty, e) - Math.sin(Math.PI * u) * 90 * s; b.rot += 14 * dt;
        if (u >= 1) FX.bolts.splice(i, 1);
      }
    }
    for (i = FX.birds.length - 1; i >= 0; i--) {
      var d = FX.birds[i]; d.t += dt; d.x += d.vx * dt; d.y += Math.sin(d.t * 2 + d.ph) * 8 * dt;
      if (d.x > V.W + 60 || d.x < -60) FX.birds.splice(i, 1);
    }
    if (FX.ring) { FX.ring.t += dt; if (FX.ring.fade) { FX.ring.a = (FX.ring.a || 1) - dt / 0.5; if (FX.ring.a <= 0) FX.ring = null; } }
  };

  /* 夜明けの鳥の群れ */
  FX.flock = function (n) {
    var y0 = V.H * (0.15 + R() * 0.15), dir = 1;
    for (var i = 0; i < n; i++) FX.birds.push({ x: -40 - i * 26 - R() * 30, y: y0 + (R() - 0.5) * 60 + Math.abs(i - n / 2) * 8, vx: dir * (70 + R() * 20), t: 0, ph: R() * 6, s: 0.8 + R() * 0.5 });
  };

  /* ---------- 描く ---------- */
  function softDot(ctx, x, y, r, rgb, a) {
    var gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(' + rgb + ',' + a.toFixed(3) + ')');
    gr.addColorStop(0.55, 'rgba(' + rgb + ',' + (a * 0.45).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  /* 層1（天文台の丘）：ほこり・湯気・ネジ */
  FX.drawWorld = function (ctx, pal, t) {
    var S = pal.S, i, s = sc();
    cam.layer(ctx, 1);
    var night = U.sstep(0.4, 1, S);
    var dustC = night > 0.5 ? '150,155,175' : '232,226,214', steamC = night > 0.5 ? '200,206,225' : '255,255,255';
    for (i = 0; i < FX.parts.length; i++) {
      var q = FX.parts[i];
      if (q.p !== 1) continue;
      var u = q.age / q.life;
      if (q.kind === 'dust') softDot(ctx, q.x, q.y, q.r * (1 + u * 1.4), dustC, 0.42 * (1 - u) * Math.min(1, q.age * 8));
      else if (q.kind === 'steam') {
        /* 明るい夕空でも見えるよう、うすい影をしいてから白いけむり */
        var sr = q.r + q.grow * u, sa = (1 - u) * Math.min(1, q.age * 5) * (1 - 0.35 * night);
        softDot(ctx, q.x + sr * 0.12, q.y + sr * 0.18, sr * 1.05, '120,124,140', 0.22 * sa);
        softDot(ctx, q.x, q.y, sr, steamC, 0.68 * sa);
      }
    }
    /* ネジ：銀色の六角ナット。ときどきキラッと光って、ここだよと知らせる */
    for (i = 0; i < FX.bolts.length; i++) {
      var b = FX.bolts[i], r = 0.045 * L.rW;
      ctx.save(); ctx.translate(b.x, b.y - r * 0.3); ctx.rotate(b.rot);
      var lit = 1 - 0.55 * night;
      ctx.fillStyle = U.css([0.72 * lit, 0.74 * lit, 0.78 * lit]);
      ctx.beginPath();
      for (var k = 0; k < 6; k++) { var a = k / 6 * U.TAU; ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = U.css([0.25 * lit, 0.26 * lit, 0.3 * lit]);
      ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.55 * lit).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(-r * 0.4, -r * 0.4, r * 0.22, 0, U.TAU); ctx.fill();
      ctx.restore();
      if (b.st === 'rest' || b.st === 'roll') {
        var gl = Math.max(0, Math.sin(b.gl * 2.4)), ga = Math.pow(gl, 6);
        if (ga > 0.02) {
          var gx = b.x - r * 0.4, gy = b.y - r * 0.9, L2 = r * (2.2 + 1.6 * ga);
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          softDot(ctx, gx, gy, L2 * 1.4, '255,250,220', 0.5 * ga);
          ctx.strokeStyle = 'rgba(255,252,235,' + (0.85 * ga).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, r * 0.18);
          ctx.beginPath(); ctx.moveTo(gx - L2, gy); ctx.lineTo(gx + L2, gy); ctx.moveTo(gx, gy - L2); ctx.lineTo(gx, gy + L2); ctx.stroke();
          ctx.restore();
        }
      }
    }
  };
  /* 層1.35（手前）：綿毛 */
  FX.drawFore = function (ctx, pal) {
    cam.layer(ctx, 1.35);
    var night = U.sstep(0.4, 1, pal.S), c = night > 0.5 ? '200,205,225' : '255,246,228';
    for (var i = 0; i < FX.parts.length; i++) {
      var q = FX.parts[i];
      if (q.kind !== 'seed') continue;
      var u = q.age / q.life, a = Math.min(1, q.age * 4) * (1 - u * u) * (1 - 0.4 * night);
      softDot(ctx, q.x, q.y, q.r * 2.4, c, 0.55 * a);
      ctx.strokeStyle = 'rgba(' + c + ',' + (0.5 * a).toFixed(3) + ')'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - 1.5, q.y + q.r * 2.2); ctx.stroke();
    }
  };
  /* 画面：目印、きらめき、残像、鳥 */
  FX.drawScreen = function (ctx, pal, t) {
    var i;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    /* 夜明けの鳥 */
    if (FX.birds.length) {
      ctx.strokeStyle = 'rgba(40,36,50,0.75)'; ctx.lineCap = 'round'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (i = 0; i < FX.birds.length; i++) {
        var d = FX.birds[i], f = Math.sin(d.t * 9 + d.ph) * 4 * d.s, w = 7 * d.s;
        ctx.moveTo(d.x - w, d.y - f); ctx.quadraticCurveTo(d.x - w * 0.4, d.y - f * 0.3 - 2, d.x, d.y);
        ctx.quadraticCurveTo(d.x + w * 0.4, d.y - f * 0.3 - 2, d.x + w, d.y - f);
      }
      ctx.stroke();
    }
    /* 目印：さわった所に、やわらかな輪（望遠鏡が向かう先） */
    var rg = FX.ring;
    if (rg && rg.tg) {
      var p = rg.tg.pos(), a = (rg.a === undefined ? 1 : rg.a) * Math.min(1, rg.t * 5);
      var rr = 22 + 4 * Math.sin(rg.t * 5) + 10 * Math.exp(-rg.t * 6);
      ctx.strokeStyle = 'rgba(255,248,220,' + (0.55 * a).toFixed(3) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, U.TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,248,220,' + (0.22 * a).toFixed(3) + ')'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(p.x, p.y, rr + 3, 0, U.TAU); ctx.stroke();
    }
    /* さそい：しばらくさわらないとき、見どころがそっと光る */
    var h = FX.hint;
    if (h && h.a > 0.01) {
      var hp = h.tg.pos(), pa = h.a * (0.5 + 0.5 * Math.sin(t * 2.6));
      softDot(ctx, hp.x, hp.y, 46, '255,246,210', 0.28 * pa);
      ctx.strokeStyle = 'rgba(255,246,210,' + (0.3 * pa).toFixed(3) + ')'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(hp.x, hp.y, 26 + 6 * Math.sin(t * 2.6), 0, U.TAU); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < FX.parts.length; i++) {
      var q = FX.parts[i];
      if (q.kind !== 'spark') continue;
      var u = q.age / q.life;
      softDot(ctx, q.x, q.y, q.r * 3, q.col, 0.8 * (1 - u));
    }
    for (i = 0; i < FX.after.length; i++) {
      var o = FX.after[i], k = o.t / o.life, aa = Math.sin(Math.PI * Math.min(1, k * 1.3)) * 0.22;
      softDot(ctx, o.x, o.y, o.r * (1 + k * 0.5), o.c, aa);
    }
    ctx.globalCompositeOperation = 'source-over';
  };
})(window);
