/* 閘門 — かもめ・さわった場所の輪・さわる合図（文字は使わない） */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, cam = LK.cam, D = LK.D;
  var LF = LK.life = { gulls: [], rings: [] };
  var rnd = U.rng(808), tmp = {};

  LF.init = function () {
    for (var i = 0; i < 4; i++) {
      LF.gulls.push({ cx: 10 + rnd() * 140, cz: -10 + rnd() * 50, cy: 34 + rnd() * 22, R: 18 + rnd() * 25, a: rnd() * U.TAU, w: (rnd() < 0.5 ? -1 : 1) * (0.18 + rnd() * 0.12), ph: rnd() * 9, fly: null });
    }
  };

  /* 空をさわった：そのあたりを、かもめが横切る */
  LF.gullAt = function (sx, sy) {
    /* 画面の点の向きに 90m 先 */
    var rx = (sx - cam.hx) / cam.f, ry = -(sy - cam.hy) / cam.f;
    var y1 = ry * cam.cp - cam.sp, z1 = ry * cam.sp + cam.cp;
    var dx = rx * cam.cy_ + z1 * cam.sy_, dz = -rx * cam.sy_ + z1 * cam.cy_, dy = y1, l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var d = 90, px = cam.x + dx / l * d, py = Math.max(D.yTop + 12, cam.y + dy / l * d), pz = cam.z + dz / l * d;
    var side = rnd() < 0.5 ? -1 : 1, vx = cam.cy_ * side * 9, vz = -cam.sy_ * side * 9;
    LF.gulls.push({ fly: { x: px - vx * 2.2, y: py, z: pz - vz * 2.2, vx: vx, vz: vz, t: 0 }, ph: rnd() * 9 });
    if (LF.gulls.length > 10) { for (var i = 0; i < LF.gulls.length; i++) if (LF.gulls[i].fly) { LF.gulls.splice(i, 1); break; } }
    if (LK.audio) LK.audio.gull((sx / cam.W) * 1.4 - 0.7);
  };

  LF.update = function (dt) {
    for (var i = LF.gulls.length - 1; i >= 0; i--) {
      var b = LF.gulls[i];
      b.ph += dt * (b.fly ? 9 : 5.5);
      if (b.fly) {
        var f = b.fly; f.t += dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += Math.sin(f.t * 1.3) * 0.6 * dt;
        if (f.t > 9) LF.gulls.splice(i, 1);
      } else b.a += b.w * dt;
    }
    for (i = LF.rings.length - 1; i >= 0; i--) { LF.rings[i].t += dt; if (LF.rings[i].t > 0.9) LF.rings.splice(i, 1); }
  };

  LF.draw = function (ctx) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var i = 0; i < LF.gulls.length; i++) {
      var b = LF.gulls[i], x, y, z;
      if (b.fly) { x = b.fly.x; y = b.fly.y; z = b.fly.z; }
      else { x = b.cx + Math.cos(b.a) * b.R; z = b.cz + Math.sin(b.a) * b.R; y = b.cy + Math.sin(b.a * 2) * 2; }
      cam.proj(x, y, z, tmp);
      if (tmp.z < 3) continue;
      var s = Math.max(5, 1.9 * tmp.s), fl = Math.sin(b.ph), gl = Math.sin(b.ph * 0.5) > 0.3 ? 0.15 : 1;
      var wy = -fl * 0.35 * s * gl, tip = -fl * 0.15 * s * gl;
      ctx.beginPath();
      ctx.moveTo(tmp.sx - s, tmp.sy + tip);
      ctx.quadraticCurveTo(tmp.sx - s * 0.45, tmp.sy + wy - s * 0.18, tmp.sx, tmp.sy);
      ctx.quadraticCurveTo(tmp.sx + s * 0.45, tmp.sy + wy - s * 0.18, tmp.sx + s, tmp.sy + tip);
      ctx.strokeStyle = 'rgba(250,250,248,0.95)'; ctx.lineWidth = Math.max(1.6, s * 0.16); ctx.stroke();
      ctx.strokeStyle = 'rgba(70,74,80,0.7)'; ctx.lineWidth = Math.max(0.8, s * 0.05);
      ctx.beginPath(); ctx.moveTo(tmp.sx - s, tmp.sy + tip); ctx.lineTo(tmp.sx - s * 0.8, tmp.sy + tip * 0.8 + wy * 0.2); ctx.moveTo(tmp.sx + s, tmp.sy + tip); ctx.lineTo(tmp.sx + s * 0.8, tmp.sy + tip * 0.8 + wy * 0.2); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  };

  /* さわったところの小さな輪 */
  LF.ring = function (x, y) { LF.rings.push({ x: x, y: y, t: 0 }); };
  function ring(ctx, x, y, r, a, lw) {
    ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  LF.drawUI = function (ctx, G, S) {
    var i;
    /* はじめ：船のまわりに、やさしく広がる輪（さわってね） */
    if (G.phase === 'wait' && G.pt > 2.2 && G.t > 1.5) {
      var b = S.screenBox(), cx = (b.x0 + b.x1) * 0.5, cy = b.y0 * 0.62 + b.y1 * 0.38, rr = Math.max(50, Math.min(220, (b.x1 - b.x0) * 0.32));
      var k = U.sstep(2.2, 3.2, G.pt);
      for (i = 0; i < 2; i++) {
        var u = ((G.t * 0.55 + i * 0.5) % 1);
        ring(ctx, cx, cy, rr * (0.85 + u * 0.6), 0.45 * (1 - u) * k, 3.5);
      }
    }
    for (i = 0; i < LF.rings.length; i++) {
      var q = LF.rings[i], t = q.t / 0.9;
      ring(ctx, q.x, q.y, 14 + 46 * U.easeOut(t), 0.5 * (1 - t), 3);
    }
  };
})(window);
