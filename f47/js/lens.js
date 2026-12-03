/* 潜水艦の浮上 — カメラのレンズについた水滴。
   大きな波が岸の岩にあたると、しぶきがとんできてレンズに水滴がつく（景色が丸くゆがんで映る）。
   指でなでるとふきとれる（キュッ）。そのままでも、ゆっくりたれて、乾いて消える。 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, cam = SB.cam, V = SB.view;
  var rnd = Math.random, TAU = Math.PI * 2;
  var L = SB.lens = { drops: [], smears: [] };
  var snap = null, sctx = null, SC = 0.25;

  L.clear = function () { L.drops.length = 0; L.smears.length = 0; };
  L.splash = function (n, power) {
    var k0 = Math.min(1.3, Math.min(cam.W, cam.H) / 834);
    for (var k = 0; k < n && L.drops.length < 26; k++) {
      var r = (10 + Math.pow(rnd(), 1.6) * 26) * (0.8 + 0.3 * (power || 1)) * k0;
      L.drops.push({ x: r + rnd() * (cam.W - 2 * r), y: cam.H * (0.28 + 0.7 * Math.pow(rnd(), 0.6)), r: r, vy: 0, age: -rnd() * 0.5, life: 22 + rnd() * 14, stick: 0.5 + rnd() * 2.5, sx: 1 + (rnd() - 0.5) * 0.15 });
    }
  };
  L.update = function (dt) {
    for (var k = L.drops.length - 1; k >= 0; k--) {
      var d = L.drops[k];
      d.age += dt; if (d.age < 0) continue;
      /* ときどき、つーっとたれる */
      d.stick -= dt;
      if (d.stick < 0) { d.vy = (d.r > 20 ? 22 : 8) * (0.5 + rnd()); d.stick = 0.4 + rnd() * 2; }
      else d.vy *= Math.exp(-3 * dt);
      d.y += d.vy * dt;
      if (d.age > d.life) d.r -= 5 * dt;
      if (d.r < 3 || d.y - d.r > cam.H) L.drops.splice(k, 1);
    }
    for (k = L.smears.length - 1; k >= 0; k--) { L.smears[k].age += dt; if (L.smears[k].age > 0.9) L.smears.splice(k, 1); }
  };
  /* 線分（指の動き）の近くの水滴をふきとる。ふいた数をかえす */
  L.wipe = function (x0, y0, x1, y1) {
    var n = 0, dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy + 1e-6;
    for (var k = L.drops.length - 1; k >= 0; k--) {
      var d = L.drops[k], t = U.clamp(((d.x - x0) * dx + (d.y - y0) * dy) / l2, 0, 1);
      var px = x0 + dx * t - d.x, py = y0 + dy * t - d.y;
      if (px * px + py * py < (d.r + 30) * (d.r + 30)) {
        L.smears.push({ x: d.x, y: d.y, r: d.r, dx: dx, dy: dy, age: 0 });
        L.drops.splice(k, 1); n++;
      }
    }
    return n;
  };

  L.draw = function (ctx) {
    if (!L.drops.length && !L.smears.length) return;
    var cv = V.canvas, w = Math.max(2, Math.ceil(cv.width * SC)), h = Math.max(2, Math.ceil(cv.height * SC)), k;
    if (!snap || snap.width !== w || snap.height !== h) { snap = U.canvas(w, h); sctx = snap.getContext('2d'); }
    sctx.drawImage(cv, 0, 0, w, h);
    var m = V.dpr * SC;
    ctx.save();
    for (k = 0; k < L.smears.length; k++) {
      var s = L.smears[k], a = 0.22 * (1 - s.age / 0.9), len = Math.sqrt(s.dx * s.dx + s.dy * s.dy) + 1e-6;
      ctx.strokeStyle = 'rgba(235,245,255,' + a.toFixed(3) + ')'; ctx.lineWidth = s.r * 0.9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + s.dx / len * s.r * 2.2, s.y + s.dy / len * s.r * 2.2); ctx.stroke();
    }
    for (k = 0; k < L.drops.length; k++) {
      var d = L.drops[k];
      if (d.age < 0) continue;
      var r = d.r * Math.min(1, 0.4 + d.age * 5), ry = r * 1.06;
      /* 屈折：まわりの少し広い景色を、上下さかさまに小さく映す */
      var sr = r * 2.3, sx = U.clamp((d.x - sr) * m, 0, w - 2), sy = U.clamp((d.y - sr) * m, 0, h - 2), ss = Math.max(2, Math.min(2 * sr * m, w - sx, h - sy));
      ctx.save();
      ctx.beginPath(); ctx.ellipse(d.x, d.y, r * d.sx, ry, 0, 0, TAU); ctx.clip();
      ctx.translate(d.x, d.y); ctx.scale(1, -1);
      ctx.globalAlpha = 0.92;
      ctx.drawImage(snap, sx, sy, ss, ss, -r * d.sx, -ry, 2 * r * d.sx, 2 * ry);
      ctx.restore();
      ctx.globalAlpha = 1;
      /* ふちの影・下の明るい光・てかり */
      ctx.strokeStyle = 'rgba(10,25,40,0.22)'; ctx.lineWidth = Math.max(1, r * 0.1);
      ctx.beginPath(); ctx.ellipse(d.x, d.y, r * d.sx, ry, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(1, r * 0.08);
      ctx.beginPath(); ctx.ellipse(d.x, d.y, r * d.sx * 0.86, ry * 0.86, 0, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(d.x - r * 0.38, d.y - r * 0.42, r * 0.2, r * 0.12, -0.6, 0, TAU); ctx.fill();
    }
    ctx.restore();
  };
})(window);
