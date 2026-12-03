/* モノレール — 小さな効果：煙（白っぽい・こわくない）・あおいだ風・塗料のしぶき・きらきら・紙ふぶき・音符・花火 */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U, cam = MR.cam;
  var FX = MR.fx = {};
  var L = [], SK = [], MAX = 420, SKMAX = 400;
  FX.list = L;
  function rnd(a, b) { return a + (b - a) * Math.random(); }
  function add(o) { if (L.length >= MAX) L.shift(); L.push(o); return o; }
  var CONF = ['#ff5a5a', '#ffb020', '#ffe040', '#50d060', '#40a0ff', '#b070ff', '#ff80c0', '#ffffff'];

  /* 煙：dark=1 はモーターが熱いときの少し灰色の煙 */
  FX.smoke = function (x, y, z, dark) {
    add({ k: 0, x: x, y: y, z: z, vx: rnd(-0.5, 0.5), vy: rnd(0.8, 1.5), vz: rnd(-0.8, 0.3), t: 0, m: rnd(2.2, 3.4), r: rnd(0.5, 0.9), c: dark ? 0.72 : 0.94 });
  };
  /* あおいだ風：まわりの煙をはらう */
  FX.blow = function (x, y, z) {
    for (var i = 0; i < L.length; i++) {
      var p = L[i];
      if (p.k !== 0) continue;
      var dx = p.x - x, dz = p.z - z, d = Math.sqrt(dx * dx + dz * dz) + 0.5;
      if (d > 26) continue;
      p.vx += dx / d * 5 + rnd(-1, 1); p.vz += dz / d * 3 - 3; p.vy += 1.2; p.t = Math.max(p.t, p.m * 0.55);
    }
    for (var j = 0; j < 6; j++) add({ k: 5, x: x + rnd(-3, 3), y: y + rnd(-0.5, 1.5), z: z - 2, vx: rnd(-6, 6), vy: rnd(0, 2), vz: rnd(-6, -2), t: 0, m: 0.6, r: 0.25 });
  };
  /* 塗料のしぶき */
  FX.drop = function (x, y, z, hex) {
    add({ k: 1, x: x + rnd(-4, 4), y: y, z: z + rnd(-1, 1), vx: rnd(-3, 3), vy: rnd(2, 6), vz: rnd(-3, 1), t: 0, m: rnd(0.8, 1.3), r: rnd(0.15, 0.3), col: hex });
  };
  /* きらきら */
  FX.spark = function (x, y, z, hex) {
    add({ k: 2, x: x, y: y, z: z, vx: rnd(-0.5, 0.5), vy: rnd(0.2, 1.2), vz: rnd(-0.5, 0.5), t: -rnd(0, 0.4), m: rnd(0.8, 1.3), r: rnd(0.35, 0.6), col: hex || '#fff2a0' });
  };
  /* 紙ふぶき */
  FX.confetti = function (x, y, z) {
    add({ k: 3, x: x, y: y, z: z, vx: rnd(-1.5, 1.5), vy: rnd(0, 2.5), vz: rnd(-1.5, 1.5), t: 0, m: rnd(3, 4.5), r: rnd(0.14, 0.22), col: CONF[(Math.random() * CONF.length) | 0], ph: rnd(0, 9) });
  };
  /* 音符 */
  FX.note = function (x, y, z) {
    add({ k: 4, x: x + rnd(-1, 1), y: y, z: z, vx: rnd(-0.6, 0.6), vy: rnd(1.5, 2.4), vz: rnd(-1.2, -0.4), t: 0, m: 1.7, r: 0.7, col: CONF[(Math.random() * 7) | 0] });
  };
  /* 花火（空：方向で） */
  FX.firework = function (az, el) {
    var col = CONF[(Math.random() * 7) | 0], col2 = CONF[(Math.random() * 7) | 0];
    SK.push({ rise: true, az: az, el: el - 0.16, el1: el, t: 0, m: 0.9, col: col, col2: col2 });
    if (MR.audio.whistle) MR.audio.whistle();
  };
  function burst(f) {
    var n = 34;
    for (var i = 0; i < n && SK.length < SKMAX; i++) {
      var a = i / n * U.TAU + rnd(-0.08, 0.08), sp = rnd(0.055, 0.075);
      SK.push({ az: f.az, el: f.el1, va: Math.cos(a) * sp / Math.max(0.3, Math.cos(f.el1)), ve: Math.sin(a) * sp, t: 0, m: rnd(1.4, 2.0), col: i % 2 ? f.col : f.col2 });
    }
    MR.audio.pop();
  }

  FX.update = function (dt) {
    var i, p;
    for (i = L.length - 1; i >= 0; i--) {
      p = L[i]; p.t += dt;
      if (p.t > p.m) { L.splice(i, 1); continue; }
      if (p.t < 0) continue;
      if (p.k === 0) { p.vx *= 1 - dt * 0.8; p.vz *= 1 - dt * 0.8; p.vy = Math.max(0.5, p.vy - dt * 0.2); }
      else if (p.k === 1) { p.vy -= 9.8 * dt; }
      else if (p.k === 3) { p.vy = Math.max(-1.3, p.vy - 3 * dt); p.vx += Math.sin(p.t * 5 + p.ph) * dt * 2; }
      else if (p.k === 5) { p.vx *= 1 - dt * 3; p.vz *= 1 - dt * 3; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    for (i = SK.length - 1; i >= 0; i--) {
      p = SK[i]; p.t += dt;
      if (p.rise) {
        p.el = p.el + (p.el1 - p.el) * Math.min(1, dt * 4);
        if (p.t > p.m) { SK.splice(i, 1); burst(p); }
        continue;
      }
      if (p.t > p.m) { SK.splice(i, 1); continue; }
      var k = Math.exp(-p.t * 2.2);
      p.az += p.va * k * dt * 3; p.el += p.ve * k * dt * 3 - dt * 0.012;
    }
  };

  /* 空の花火（建物より先に描く） */
  FX.drawSky = function (ctx) {
    if (!SK.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < SK.length; i++) {
      var p = SK[i], ce = Math.cos(p.el);
      if (!cam.pdir(Math.sin(p.az) * ce, Math.sin(p.el), Math.cos(p.az) * ce)) continue;
      var s, a;
      if (p.rise) { s = 7; a = 0.8; }
      else { var u = p.t / p.m; s = 6 + 10 * (1 - u); a = (1 - u) * (u < 0.1 ? u * 10 : 1); }
      ctx.globalAlpha = U.clamp(a, 0, 1);
      ctx.drawImage(MR.glow(p.col), cam.sx - s, cam.sy - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };

  /* 手前の効果 */
  FX.draw = function (ctx) {
    for (var i = 0; i < L.length; i++) {
      var p = L[i];
      if (p.t < 0) continue;
      if (!cam.p(p.x, p.y, p.z)) continue;
      var u = p.t / p.m, k = cam.f / cam.sz, x = cam.sx, y = cam.sy, r;
      if (p.k === 0) {
        r = Math.min(260, p.r * (1 + u * 2.2) * k);
        if (r < 0.8) continue;
        var a = 0.5 * (1 - u) * Math.min(1, u * 6);
        ctx.fillStyle = U.css3(p.c, p.c, p.c * 1.02, a);
        ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
      } else if (p.k === 1) {
        r = Math.max(1.2, Math.min(30, p.r * k));
        ctx.globalAlpha = 1 - u * u; ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill(); ctx.globalAlpha = 1;
      } else if (p.k === 2) {
        r = Math.max(3, Math.min(40, p.r * k)) * Math.sin(Math.PI * u);
        if (r < 0.5) continue;
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
        ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
        MR.glowAt(ctx, x, y, r * 1.6, '#fff6c0', 0.5);
      } else if (p.k === 3) {
        r = Math.max(1.5, Math.min(14, p.r * k));
        var fl = Math.cos(p.t * 9 + p.ph);
        ctx.globalAlpha = Math.min(1, (1 - u) * 3); ctx.fillStyle = p.col;
        ctx.fillRect(x - r, y - r * Math.abs(fl) * 0.6, r * 2, r * Math.abs(fl) * 1.2 + 0.6);
        ctx.globalAlpha = 1;
      } else if (p.k === 4) {
        r = Math.max(8, Math.min(36, p.r * k));
        ctx.globalAlpha = Math.min(1, (1 - u) * 2.5);
        ctx.fillStyle = p.col; ctx.strokeStyle = p.col; ctx.lineWidth = Math.max(1.5, r * 0.14);
        ctx.beginPath(); ctx.ellipse(x, y, r * 0.42, r * 0.3, -0.4, 0, U.TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x + r * 0.36, y - r * 0.05); ctx.lineTo(x + r * 0.36, y - r * 1.2);
        ctx.quadraticCurveTo(x + r * 0.8, y - r * 0.9, x + r * 0.75, y - r * 0.55); ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (p.k === 5) {
        r = Math.max(2, Math.min(30, 1.2 * k));
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - u)).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, r * 0.12);
        ctx.beginPath(); ctx.arc(x, y, r, -0.6, 1.2); ctx.stroke();
      }
    }
  };
  FX.clear = function () { L.length = 0; SK.length = 0; };
})(window);
