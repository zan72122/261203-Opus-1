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
  FX.reset = function () { FX.ps.length = 0; FX.rings.length = 0; FX.jets.length = 0; FX.spk.length = 0; FX.str.length = 0; FX.salutes.length = 0; FX.strAge = 0; };
  FX.jets = []; FX.spk = []; FX.str = []; FX.salutes = []; FX.strAge = 0;
  function add(o) { if (FX.ps.length > 520) FX.ps.shift(); FX.ps.push(o); return o; }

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
  /* 小さなけむり（せき・ごっつん） */
  FX.puff = function (x, y, z, k, dark) {
    for (var i = 0; i < 4 * k + 2; i++) add({ k: dark ? 'smoke' : 'vapor', x: x, y: y, z: z, vx: U.rand(-1, 1) * k, vy: U.rand(0.5, 2) * k, vz: U.rand(-1, 1) * k, age: 0, life: U.rand(1.2, 2.2), size: 0.6 * k + 0.3, grow: 1.2 * k, s: (Math.random() * 5) | 0, dk: dark ? 1 : 0, white: 1 });
  };
  /* バラスト水の噴射（船の横から、外へ弧をえがいて）。船の中の座標で持つ */
  FX.jet = function (a, b, y, side, dur) { FX.jets.push({ a: a, b: b, y: y, side: side, t: dur || 1.2, e: 0 }); };
  /* 水を吸いこむ渦 */
  FX.intake = function (x, z) {
    for (var i = 0; i < 5; i++) FX.ripple(x + U.rand(-2, 2), z + U.rand(-2, 2), 0.6 + i * 0.25, i * 0.18);
    FE.wake.boil(x, z, 5, 3, 0.4);
  };
  /* 汽笛がかすれたときの、黒い煙の輪 */
  FX.smokeRing = function () {
    SH.local(-24.8, 0, 39.5, T);
    add({ k: 'ring', x: T.x, y: T.y, z: T.z, vx: 0.5, vy: 3.2, vz: 0.2, age: 0, life: 4.5, size: 2.2, grow: 1.1 });
    for (var i = 0; i < 6; i++) add({ k: 'smoke', x: T.x, y: T.y, z: T.z, vx: U.rand(-1.5, 1.5), vy: U.rand(0.5, 2.5), vz: U.rand(-1.5, 1.5), age: 0, life: 2.5, size: 1.5, grow: 1.6, s: (Math.random() * 5) | 0, dk: 1 });
  };
  /* 空をさわったときのきらきら（画面の座標） */
  FX.sparkle = function (sx, sy) {
    for (var i = 0; i < 9; i++) { var a = i / 9 * U.TAU + Math.random() * 0.3; FX.spk.push({ x: sx, y: sy, vx: Math.cos(a) * U.rand(40, 90), vy: Math.sin(a) * U.rand(40, 90), age: 0, life: 0.9 }); }
  };
  /* 紙テープ（出港のとき、デッキからたくさん） */
  var STRC = [[255, 90, 110], [255, 210, 60], [90, 180, 255], [120, 220, 120], [255, 150, 60], [230, 120, 230], [255, 255, 255]];
  FX.streamers = function (n) {
    FX.str.length = 0; FX.strAge = 0;
    var r = U.rng(77 + n);
    for (var i = 0; i < n; i++) {
      var deck = [17.5, 20.7, 23.9][(r() * 3) | 0];
      FX.str.push({ a: U.lerp(-80, 50, (i + r() * 0.8) / Math.max(1, n)), y: deck, len: 7 + r() * 7, col: STRC[(r() * STRC.length) | 0], ph: r() * 6, cut: 18 + r() * 14 });
    }
  };
  /* タグボートの放水（2本のアーチ） */
  FX.salute = function (x, y, z, dx, dz, dt) {
    var n = Math.random() < dt * 45 ? 2 : 1;
    for (var i = 0; i < n; i++) {
      var s = i ? -1 : 1, sp = U.rand(8, 10);
      add({ k: 'drop', x: x, y: y, z: z, vx: dx * sp + dz * s * 3 + U.rand(-0.6, 0.6), vy: U.rand(14, 16.5), vz: dz * sp - dx * s * 3 + U.rand(-0.6, 0.6), age: 0, life: 4, size: U.rand(0.3, 0.6), big: 1 });
    }
  };
  /* 花火（打ち上げ → ぱっと開く） */
  var FWC = [[235, 40, 90], [255, 200, 30], [40, 120, 255], [30, 200, 90], [200, 60, 230], [255, 110, 20]];
  FX.firework = function (x, y, z) {
    add({ k: 'rocket', x: x, y: 0, z: z, vx: 0, vy: y / 1.4, vz: 0, age: 0, life: 1.4, size: 1, ty: y, col: FWC[(Math.random() * FWC.length) | 0] });
    FE.audio.play('whoosh');
  };
  function burst(p) {
    var c = p.col, c2 = FWC[(Math.random() * FWC.length) | 0];
    for (var i = 0; i < 90; i++) {
      var th = Math.random() * U.TAU, ph = Math.acos(U.rand(-1, 1)), sp = (i % 3 ? U.rand(62, 72) : U.rand(34, 40));
      add({ k: 'spark', x: p.x, y: p.y, z: p.z, vx: Math.sin(ph) * Math.cos(th) * sp, vy: Math.cos(ph) * sp, vz: Math.sin(ph) * Math.sin(th) * sp, age: 0, life: U.rand(1.8, 2.6), size: 1.4, col: i % 3 ? c : c2 });
    }
    FE.audio.play('boom', Math.hypot(p.x - cam.ex, p.z - cam.ez));
  }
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
    /* 噴射 */
    for (var j = FX.jets.length - 1; j >= 0; j--) {
      var J = FX.jets[j];
      J.t -= dt; J.e += dt;
      if (J.t <= 0) { FX.jets.splice(j, 1); continue; }
      SH.local(J.a, J.b, J.y, T);
      var nx = Math.cos(SH.psi) * J.side, nz = -Math.sin(SH.psi) * J.side, fx = Math.sin(SH.psi), fz = Math.cos(SH.psi);
      while (J.e > 1 / 50) {
        J.e -= 1 / 50;
        var sp = U.rand(6, 8.5), al = U.rand(-0.6, 0.6);
        add({ k: 'drop', x: T.x, y: T.y, z: T.z, vx: nx * sp + fx * al + fx * SH.v, vy: U.rand(2.5, 4.5), vz: nz * sp + fz * al + fz * SH.v, age: 0, life: 3, size: U.rand(0.3, 0.55), big: 1 });
      }
      if (Math.random() < dt * 4) add({ k: 'vapor', x: T.x + nx * 4, y: T.y + 1, z: T.z + nz * 4, vx: nx * 2, vy: 1, vz: nz * 2, age: 0, life: 1.2, size: 1, grow: 2, s: (Math.random() * 5) | 0, white: 1 });
    }
    for (j = FX.spk.length - 1; j >= 0; j--) { var k = FX.spk[j]; k.age += dt; k.x += k.vx * dt; k.y += k.vy * dt; k.vx *= 0.92; k.vy = k.vy * 0.92 + 30 * dt; if (k.age > k.life) FX.spk.splice(j, 1); }
    FX.strAge += dt;
    for (var i = FX.ps.length - 1; i >= 0; i--) {
      var p = FX.ps[i];
      p.age += dt;
      if (p.age > p.life) { if (p.k === 'rocket') burst(p); FX.ps.splice(i, 1); continue; }
      if (p.k === 'drop') {
        p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0) {
          if (p.big && Math.random() < 0.12) { FX.ripple(p.x, p.z, 0.5); if (Math.random() < 0.3) FE.wake.boil(p.x, p.z, 2, 2, 0.9); }
          FX.ps.splice(i, 1); continue;
        }
      } else if (p.k === 'rocket') {
        p.x += p.vx * dt; p.y += p.vy * dt * (1 - p.age / p.life * 0.6); p.z += p.vz * dt;
      } else if (p.k === 'spark') {
        var dr2 = Math.exp(-dt * 1.6);
        p.vx *= dr2; p.vy = p.vy * dr2 - 6 * dt; p.vz *= dr2;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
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
    var fw = false;
    for (var i = 0; i < FX.ps.length; i++) {
      var p = FX.ps[i];
      if (p.k === 'drop') continue;
      if (p.k === 'spark' || p.k === 'rocket') { fw = true; continue; }
      if (p.k === 'ring') {
        cam.proj(p.x, p.y, p.z, P); if (P.z < 2) continue;
        var rr = (p.size + p.grow * p.age) * P.s, kk = p.age / p.life;
        ctx.globalAlpha = 0.75 * (1 - kk) * Math.min(1, p.age * 4);
        ctx.strokeStyle = 'rgb(70,66,70)'; ctx.lineWidth = Math.max(1.5, 0.9 * P.s * (1 + p.age * 0.4));
        ctx.beginPath(); ctx.ellipse(P.x, P.y, rr, rr * 0.45, 0, 0, U.TAU); ctx.stroke();
        continue;
      }
      cam.proj(p.x, p.y, p.z, P); if (P.z < 2) continue;
      var k = p.age / p.life, sz = (p.size + p.grow * p.age) * P.s;
      var al;
      if (p.k === 'smoke') al = (0.16 + 0.22 * p.dk) * Math.min(1, p.age * 2) * (1 - k) * (1 - k);
      else al = 0.8 * Math.min(1, p.age * 8) * (1 - k) * (1 - k);
      ctx.globalAlpha = al * (1 - 0.5 * tint);
      ctx.drawImage(p.k === 'smoke' && p.dk > 0.3 ? DARK[p.s] : puffs[p.s], P.x - sz, P.y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;
    if (fw) {
      /* 明るい夕方の空では、色が白く飛ばないように重ねるだけ */
      var lit = e.S > 1.25;
      ctx.globalCompositeOperation = lit ? 'lighter' : 'source-over';
      for (i = 0; i < FX.ps.length; i++) {
        var q = FX.ps[i]; if (q.k !== 'spark' && q.k !== 'rocket') continue;
        cam.proj(q.x, q.y, q.z, P); if (P.z < 2) continue;
        var kq = q.age / q.life, al2 = q.k === 'rocket' ? 0.9 : (1 - kq) * (kq > 0.7 ? 0.6 + 0.4 * Math.sin(q.age * 40) : 1);
        ctx.globalAlpha = Math.max(0, al2);
        ctx.fillStyle = U.rgb(q.col);
        var rq = Math.max(1.4, (q.k === 'rocket' ? 2 : 2.4) * P.s);
        ctx.fillRect(P.x - rq, P.y - rq, rq * 2, rq * 2);
        if (q.k === 'spark') { ctx.globalAlpha *= 0.4; ctx.fillRect(P.x - q.vx * 0.08 * P.s - rq * 0.6, P.y + q.vy * 0.08 * P.s - rq * 0.6, rq * 1.2, rq * 1.2); }
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    /* しずく */
    ctx.fillStyle = U.rgb(U.mix([255, 255, 255], e.amb, 0.3 + 0.4 * e.dusk));
    ctx.beginPath();
    for (i = 0; i < FX.ps.length; i++) {
      var d = FX.ps[i]; if (d.k !== 'drop') continue;
      cam.proj(d.x, d.y, d.z, P); if (P.z < 2) continue;
      var r = Math.max(d.big ? 1.1 : 0.7, d.size * P.s);
      ctx.moveTo(P.x + r, P.y); ctx.arc(P.x, P.y, r, 0, U.TAU);
    }
    ctx.fill();
  };
  /* 画面の上のきらきら */
  FX.drawScreen = function (ctx) {
    if (!FX.spk.length) return;
    ctx.fillStyle = 'rgb(255,248,200)';
    for (var i = 0; i < FX.spk.length; i++) {
      var k = FX.spk[i], a = 1 - k.age / k.life, r = 2 + 3 * a;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.moveTo(k.x, k.y - r * 1.8); ctx.lineTo(k.x + r * 0.5, k.y); ctx.lineTo(k.x, k.y + r * 1.8); ctx.lineTo(k.x - r * 0.5, k.y); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(k.x - r * 1.8, k.y); ctx.lineTo(k.x, k.y + r * 0.5); ctx.lineTo(k.x + r * 1.8, k.y); ctx.lineTo(k.x, k.y - r * 0.5); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  /* 紙テープ（ship.js の中から：船と一緒にかたむく） */
  var SA = {}, SB = {};
  FX.drawStreamers = function (ctx) {
    if (!FX.str.length) return;
    var side = SH.visSide(), t = FE.game ? FE.game.t : 0, v = SH.v;
    var fade = 1 - U.smooth(0, 1, (FX.strAge - 26) / 8);
    if (fade <= 0) return;
    ctx.lineCap = 'round';
    for (var i = 0; i < FX.str.length; i++) {
      var S = FX.str[i];
      if (FX.strAge > S.cut + 8) continue;
      var drop = FX.strAge > S.cut ? (FX.strAge - S.cut) : 0;
      SH.local(S.a, side * 13.7, S.y, SA); cam.proj(SA.x, SA.y, SA.z, SB); if (SB.z < 3) continue;
      var sc = SB.s, n = 7, back = Math.min(1, 0.15 + v / 4);
      ctx.beginPath(); ctx.moveTo(SB.x, SB.y);
      for (var k = 1; k <= n; k++) {
        var f = k / n, wig = Math.sin(t * 5 + S.ph + k * 0.9) * 0.9 * f;
        var aa = S.a - f * S.len * back * 0.9, yy = S.y - f * S.len * (1 - back * 0.6) - drop * drop * 1.5, bb = side * (13.7 + f * 2 + wig);
        SH.local(aa + wig, bb, yy, SA); cam.proj(SA.x, SA.y, SA.z, SB);
        ctx.lineTo(SB.x, SB.y);
      }
      ctx.globalAlpha = fade * (drop ? Math.max(0, 1 - drop / 8) : 1);
      ctx.strokeStyle = U.rgb(S.col); ctx.lineWidth = Math.max(1.3, 0.32 * sc);
      ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineCap = 'butt';
  };
})(window);
