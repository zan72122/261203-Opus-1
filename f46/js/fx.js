/* 大型フェリーの出港 — 煙突の煙・汽笛の白い息・水しぶき・波紋 */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, cam = FE.cam, SH = FE.ship;
  var FX = FE.fx = { ps: [], rings: [], smokeRate: 2, dark: 0 };
  var DARK = [];
  FX.init = function () {
    for (var i = 0; i < FE.spr.puffs.length; i++) {
      var s = FE.spr.puffs[i], c = U.canvas(s.width, s.height), x = c.getContext('2d');
      x.drawImage(s, 0, 0); x.globalCompositeOperation = 'source-atop';
      x.fillStyle = 'rgba(70,68,70,0.8)'; x.fillRect(0, 0, c.width, c.height);
      DARK.push(c);
    }
  };
  FX.reset = function () { FX.ps.length = 0; FX.rings.length = 0; };
  function add(o) { if (FX.ps.length > 380) FX.ps.shift(); FX.ps.push(o); return o; }

  var T = {};
  FX.hornPuff = function () {
    SH.local(-15.6, 0, 37.4, T);
    for (var i = 0; i < 7; i++) add({ k: 'vapor', x: T.x, y: T.y, z: T.z, vx: U.rand(-1, 1) + Math.sin(SH.psi) * 4, vy: U.rand(1, 3), vz: U.rand(-1, 1) + Math.cos(SH.psi) * 4, age: 0, life: U.rand(2.2, 3.4), size: 2, grow: 3.4, s: (Math.random() * 5) | 0 });
  };
  FX.splash = function (x, z, k) {
    for (var i = 0; i < 18 * k; i++) {
      var a = Math.random() * U.TAU, sp = U.rand(0.6, 3.2);
      add({ k: 'drop', x: x, y: 0.2, z: z, vx: Math.cos(a) * sp, vy: U.rand(2.5, 6.5), vz: Math.sin(a) * sp, age: 0, life: 3, size: U.rand(0.12, 0.3) });
    }
    for (i = 0; i < 4; i++) add({ k: 'vapor', x: x, y: 0.6, z: z, vx: U.rand(-0.5, 0.5), vy: U.rand(0.5, 1.4), vz: U.rand(-0.5, 0.5), age: 0, life: 1.4, size: 1.2, grow: 2.2, s: (Math.random() * 5) | 0, white: 1 });
    FX.ripple(x, z, 1.4); FX.ripple(x, z, 0.8, 0.3);
    FE.wake.boil(x, z, 3, 4, 0.8);
  };
  FX.drip = function (x, z) {
    for (var i = 0; i < 8; i++) add({ k: 'drop', x: x, y: 3 + Math.random() * 4, z: z, vx: U.rand(-0.3, 0.3), vy: U.rand(-0.5, 0.5), vz: U.rand(-0.3, 0.3), age: 0, life: 3, size: U.rand(0.08, 0.18) });
  };
  FX.ripple = function (x, z, k, delay) {
    if (FX.rings.length > 40) FX.rings.shift();
    FX.rings.push({ x: x, z: z, age: -(delay || 0), k: k || 1 });
  };

  var emitT = 0, WIND = [3.2, 0, 0.8];
  FX.update = function (dt) {
    emitT += dt;
    var rate = FX.smokeRate;
    while (emitT > 1 / rate) {
      emitT -= 1 / rate;
      SH.local(-25, U.rand(-1.5, 1.5), 39.4, T);
      add({ k: 'smoke', x: T.x, y: T.y, z: T.z, vx: U.rand(-0.3, 0.3), vy: U.rand(2.5, 4.0) * (1 + 0.5 * FX.dark), vz: U.rand(-0.3, 0.3), age: 0, life: U.rand(4, 6.5), size: 2.2, grow: 1.5 + FX.dark * 0.8, s: (Math.random() * 5) | 0, dk: FX.dark });
    }
    for (var i = FX.ps.length - 1; i >= 0; i--) {
      var p = FX.ps[i];
      p.age += dt;
      if (p.age > p.life) { FX.ps.splice(i, 1); continue; }
      if (p.k === 'drop') {
        p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0) { FX.ps.splice(i, 1); continue; }
      } else {
        var dr = Math.exp(-dt * 0.6);
        p.vx = p.vx * dr + WIND[0] * (1 - dr); p.vy *= Math.exp(-dt * 0.35); p.vz = p.vz * dr + WIND[2] * (1 - dr);
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
    }
    for (i = FX.rings.length - 1; i >= 0; i--) { FX.rings[i].age += dt; if (FX.rings[i].age > 4) FX.rings.splice(i, 1); }
  };

  var P = {};
  FX.drawRings = function (ctx) {
    var e = FE.sky.env;
    ctx.lineWidth = 1.2;
    for (var i = 0; i < FX.rings.length; i++) {
      var r = FX.rings[i]; if (r.age < 0) continue;
      cam.proj(r.x, 0, r.z, P); if (P.z < 2) continue;
      var rad = (0.5 + r.age * 2.2) * r.k * P.s, fl = U.clamp(FE.EYE / P.z, 0.05, 0.7);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * (1 - r.age / 4) * (1 - 0.5 * e.dusk)).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(P.x, P.y, rad, rad * fl, 0, 0, U.TAU); ctx.stroke();
    }
  };
  FX.draw = function (ctx) {
    var e = FE.sky.env, puffs = FE.spr.puffs;
    var tint = U.smooth(0.85, 1.15, e.S);
    for (var i = 0; i < FX.ps.length; i++) {
      var p = FX.ps[i];
      if (p.k === 'drop') continue;
      cam.proj(p.x, p.y, p.z, P); if (P.z < 2) continue;
      var k = p.age / p.life, sz = (p.size + p.grow * p.age) * P.s;
      var al;
      if (p.k === 'smoke') al = (0.16 + 0.22 * p.dk) * Math.min(1, p.age * 2) * (1 - k) * (1 - k);
      else al = 0.8 * Math.min(1, p.age * 8) * (1 - k) * (1 - k);
      ctx.globalAlpha = al * (1 - 0.5 * tint);
      ctx.drawImage(p.k === 'smoke' && p.dk > 0.3 ? DARK[p.s] : puffs[p.s], P.x - sz, P.y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;
    /* しずく */
    ctx.fillStyle = U.rgb(U.mix([255, 255, 255], e.amb, 0.3 + 0.4 * e.dusk));
    ctx.beginPath();
    for (i = 0; i < FX.ps.length; i++) {
      var d = FX.ps[i]; if (d.k !== 'drop') continue;
      cam.proj(d.x, d.y, d.z, P); if (P.z < 2) continue;
      var r = Math.max(0.7, d.size * P.s);
      ctx.moveTo(P.x + r, P.y); ctx.arc(P.x, P.y, r, 0, U.TAU);
    }
    ctx.fill();
  };
})(window);
