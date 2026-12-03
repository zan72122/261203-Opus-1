/* からくり時計台 — 鳩。時計台の軒や広場にいて、ファンファーレで飛び立ち、夕方にもどってくる。 */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, L = KT.L;
  var B = KT.birds = {};
  var PI = Math.PI, TAU = PI * 2;
  var tb = [], gb = [];
  /* 止まる場所（時計台の座標：x, 高さ, 手前 z） */
  var PERCH = [[-3.05, 19.42, 0.3], [-2.45, 19.42, 0.3], [2.75, 19.42, 0.3], [-3.45, 16.22, 0.3], [-1.2, 16.22, 0.3], [3.1, 16.22, 0.3],
    [-3.7, 4.62, 0.25], [3.55, 4.62, 0.25], [0.02, 25.15, 0], [2.95, 4.62, 0.25]];
  var COL = { body: [0.56, 0.59, 0.66], wing: [0.64, 0.67, 0.72], bar: [0.16, 0.16, 0.19], head: [0.46, 0.49, 0.57], neck: [0.32, 0.46, 0.42] };

  B.init = function () {
    var r = U.rng(31);
    tb = [];
    for (var i = 0; i < PERCH.length; i++) {
      if (i === 9 && r() < 2) { }
      tb.push({ p: PERCH[i], x: PERCH[i][0], h: PERCH[i][1], z: PERCH[i][2], dir: r() < 0.5 ? -1 : 1, st: 'perch', t: r() * 5, peck: 0, nextPeck: 1 + r() * 4, vx: 0, vy: 0, wait: 0, flap: 0, ret: i < 7 });
    }
    gb = [];
    for (i = 0; i < 6; i++) gb.push({ X: (r() * 2 - 1) * 5.5, Z: 11.5 + r() * 9, dir: r() < 0.5 ? -1 : 1, st: 'walk', t: r() * 5, vx: 0, vz: 0, peck: 0, nextPeck: r() * 3, flap: 0, sx: 0, sy: 0, k: 1, ret: i < 4 });
  };
  B.relayout = function () { };
  B.perched = function () { var n = 0; for (var i = 0; i < tb.length; i++) if (tb[i].st === 'perch') n++; return n; };
  B.scare = function () {
    var r = Math.random;
    for (var i = 0; i < tb.length; i++) {
      var b = tb[i]; if (b.st !== 'perch') continue;
      b.st = 'wait'; b.wait = r() * 0.5;
      var away = b.x < 0 ? -1 : 1;
      b.vx = away * (2.5 + r() * 3); b.vy = 1.5 + r() * 2.5; b.dir = away;
    }
    for (i = 0; i < gb.length; i++) {
      var q = gb[i]; if (q.st === 'fly') continue;
      q.st = 'wait'; q.wait = 0.2 + r() * 0.6;
      q.dir = q.X < 0 ? -1 : 1; q.vx = q.dir * (2 + r() * 2); q.vy = 3 + r() * 2; q.vz = 2 + r() * 3; q.Y = 0;
    }
  };

  B.update = function (dt) {
    var GM = KT.game, S = GM ? GM.S : 0, i;
    for (i = 0; i < tb.length; i++) {
      var b = tb[i];
      b.t += dt;
      if (b.st === 'perch') {
        b.nextPeck -= dt;
        if (b.nextPeck <= 0) { b.peck = 1; b.nextPeck = 2 + Math.random() * 5; if (Math.random() < 0.3) b.dir = -b.dir; }
        b.peck = Math.max(0, b.peck - dt * 2.5);
      } else if (b.st === 'wait') {
        b.wait -= dt; if (b.wait <= 0) b.st = 'fly';
      } else if (b.st === 'fly') {
        b.flap += dt * 14;
        b.vy += dt * 1.2; b.x += b.vx * dt; b.h += b.vy * dt;
        if (Math.abs(b.x) > 30 || b.h > 45) { b.st = 'gone'; b.wait = 6 + Math.random() * 10; }
      } else if (b.st === 'gone') {
        if (S > 1.2 && b.ret && GM.phase !== 'show') {
          b.wait -= dt;
          if (b.wait <= 0) {
            b.st = 'land'; b.lt = 0; b.dur = 3.2 + Math.random() * 1.5;
            var side = b.p[0] < 0 ? -1 : 1;
            b.sx0 = side * (14 + Math.random() * 6); b.sh0 = b.p[1] + 6 + Math.random() * 6; b.dir = -side;
          }
        }
      } else if (b.st === 'land') {
        b.lt += dt; b.flap += dt * (b.lt / b.dur > 0.75 ? 16 : 9);
        var u = U.sat(b.lt / b.dur), e = 1 - (1 - u) * (1 - u);
        b.x = U.lerp(b.sx0, b.p[0], e); b.h = U.lerp(b.sh0, b.p[1], e) + Math.sin(u * PI) * 1.5;
        if (u >= 1) { b.st = 'perch'; b.x = b.p[0]; b.h = b.p[1]; b.dir = Math.random() < 0.5 ? -1 : 1; }
      }
    }
    for (i = 0; i < gb.length; i++) {
      var q = gb[i];
      q.t += dt;
      if (q.st === 'walk') {
        q.nextPeck -= dt;
        if (q.nextPeck <= 0) {
          if (Math.random() < 0.5) { q.peck = 1; } else { q.vx = (Math.random() * 2 - 1) * 0.35; q.vz = (Math.random() * 2 - 1) * 0.25; if (q.vx) q.dir = q.vx < 0 ? -1 : 1; }
          q.nextPeck = 0.8 + Math.random() * 2.5;
        }
        q.peck = Math.max(0, q.peck - dt * 2.2);
        if (q.peck <= 0) { q.X += q.vx * dt; q.Z += q.vz * dt; }
        q.X = U.clamp(q.X, -7, 7); q.Z = U.clamp(q.Z, 10.5, 22);
        q.vx *= Math.exp(-dt * 0.6); q.vz *= Math.exp(-dt * 0.6);
      } else if (q.st === 'wait') {
        q.wait -= dt; if (q.wait <= 0) q.st = 'fly';
      } else if (q.st === 'fly') {
        q.flap += dt * 15;
        q.X += q.vx * dt; q.Y += q.vy * dt; q.Z += q.vz * dt; q.vy += dt * 0.5;
        if (q.Y > 30 || Math.abs(q.X) > 40) { q.st = 'gone'; q.wait = 8 + Math.random() * 10; }
      } else if (q.st === 'gone') {
        if (S > 1.2 && q.ret && GM.phase !== 'show') {
          q.wait -= dt;
          if (q.wait <= 0) { q.st = 'walk'; q.X = (Math.random() * 2 - 1) * 5; q.Z = 13 + Math.random() * 7; q.Y = 0; q.landT = 0.8; }
        }
      }
      if (q.landT > 0) q.landT -= dt;
    }
  };

  /* 鳩1羽（横向き。長さ約0.33m。足もとが原点、y は下向き） */
  function pigeon(ctx, C, dir, peck, fly, flap) {
    ctx.save(); ctx.scale(dir, 1);
    if (!fly) {
      ctx.strokeStyle = C([0.85, 0.45, 0.45]); ctx.lineWidth = 0.014;
      ctx.beginPath(); ctx.moveTo(-0.01, -0.07); ctx.lineTo(-0.02, 0); ctx.moveTo(0.03, -0.07); ctx.lineTo(0.04, 0); ctx.stroke();
    }
    var by = fly ? -0.1 : -0.12;
    /* 尾 */
    ctx.beginPath(); ctx.moveTo(-0.09, by - 0.02); ctx.lineTo(-0.22, by + (fly ? -0.01 : 0.03)); ctx.lineTo(-0.22, by + (fly ? 0.03 : 0.07)); ctx.lineTo(-0.08, by + 0.04); ctx.closePath();
    ctx.fillStyle = C([0.45, 0.47, 0.53]); ctx.fill();
    ctx.fillStyle = C([0.15, 0.15, 0.18]); ctx.fillRect(-0.22, by + (fly ? -0.01 : 0.03), 0.03, 0.04);
    /* 体 */
    ctx.beginPath(); ctx.ellipse(0, by, 0.13, 0.075, fly ? 0 : -0.15, 0, TAU); ctx.fillStyle = C(COL.body); ctx.fill();
    /* 首と頭 */
    var hx = 0.1 + peck * 0.05, hy = by - 0.08 + peck * 0.12;
    ctx.beginPath(); ctx.moveTo(0.04, by - 0.04); ctx.quadraticCurveTo(hx - 0.02, hy + 0.02, hx, hy); ctx.lineTo(hx + 0.03, hy + 0.04); ctx.quadraticCurveTo(0.1, by + 0.02, 0.07, by + 0.03); ctx.closePath();
    ctx.fillStyle = C(COL.neck); ctx.fill();
    ctx.fillStyle = C([0.55, 0.38, 0.6]); ctx.beginPath(); ctx.ellipse(0.075, by - 0.02, 0.025, 0.03, 0.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(hx, hy, 0.038, 0, TAU); ctx.fillStyle = C(COL.head); ctx.fill();
    ctx.beginPath(); ctx.moveTo(hx + 0.03, hy - 0.005); ctx.lineTo(hx + 0.065, hy + 0.008); ctx.lineTo(hx + 0.03, hy + 0.014); ctx.closePath(); ctx.fillStyle = C([0.3, 0.28, 0.28]); ctx.fill();
    ctx.beginPath(); ctx.arc(hx + 0.012, hy - 0.008, 0.009, 0, TAU); ctx.fillStyle = C([0.95, 0.55, 0.15]); ctx.fill();
    /* つばさ */
    if (!fly) {
      ctx.beginPath(); ctx.ellipse(-0.03, by - 0.01, 0.1, 0.05, -0.12, 0, TAU); ctx.fillStyle = C(COL.wing); ctx.fill();
      ctx.fillStyle = C(COL.bar); ctx.fillRect(-0.07, by - 0.005, 0.07, 0.012); ctx.fillRect(-0.09, by + 0.02, 0.07, 0.012);
    } else {
      var a = Math.sin(flap) * 1.0;
      for (var s = 0; s < 2; s++) {
        var k = s ? 0.75 : 1;
        ctx.beginPath(); ctx.moveTo(0.04, by - 0.02); ctx.lineTo(-0.05, by - 0.02);
        ctx.lineTo(-0.12 * k, by - 0.02 - Math.cos(a) * 0.0 - Math.sin(a) * 0.24 * k); ctx.lineTo(0.02, by - 0.02 - Math.sin(a) * 0.2 * k); ctx.closePath();
        ctx.fillStyle = C(s ? [0.5, 0.53, 0.58] : COL.wing); ctx.fill();
      }
    }
    ctx.restore();
  }

  B.drawTower = function (ctx, P) {
    var F = KT.figs, i, o;
    F.useTint('b');
    for (i = 0; i < tb.length; i++) {
      var b = tb[i];
      if (b.st === 'gone') continue;
      var fly = b.st === 'fly' || b.st === 'land' && b.lt / b.dur < 0.97;
      o = F.P3(b.x, b.h, b.z);
      ctx.save(); ctx.translate(o.x, o.y);
      var s = 1.05 * o.s; ctx.scale(s, s);
      pigeon(ctx, F.C, b.dir, b.peck > 0 ? Math.sin(b.peck * PI) : 0, fly, b.flap);
      ctx.restore();
    }
  };
  B.drawFree = function (ctx, P) {
    var o = {}, i, m = P.gnd;
    function C(c, k) { k = k || 1; return U.css([c[0] * m[0] * k, c[1] * m[1] * k, c[2] * m[2] * k]); }
    var list = gb.slice().sort(function (a, b) { return b.Z - a.Z; });
    for (i = 0; i < list.length; i++) {
      var q = list[i];
      if (q.st === 'gone') continue;
      var Y = q.st === 'fly' ? q.Y : 0;
      L.world(q.X, Y, q.Z, o);
      /* 足もとの影 */
      if (q.st !== 'fly' || Y < 2) {
        var sh = {}; L.world(q.X, 0, q.Z, sh);
        ctx.fillStyle = 'rgba(30,30,40,' + (0.18 * (1 - U.sat(Y / 2))).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(sh.x + 0.03 * sh.s, sh.y, 0.14 * sh.s, 0.03 * sh.s, 0, 0, TAU); ctx.fill();
      }
      ctx.save(); ctx.translate(o.x, o.y); ctx.scale(o.s, o.s);
      pigeon(ctx, C, q.dir, q.peck > 0 ? Math.sin(q.peck * PI) : 0, q.st === 'fly', q.flap);
      ctx.restore();
    }
  };
})(window);
