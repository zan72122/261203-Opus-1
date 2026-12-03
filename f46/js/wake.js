/* 大型フェリーの出港 — 引き波
   船尾から出た点ごとに：中央の白い泡＋スクリューがかき回した明るい水＋左右へ広がるハの字の波（ケルビン波 19.5°） */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, cam = FE.cam, SH = FE.ship;
  var WK = FE.wake = { pts: [], boils: [] };
  var EMIT = 0.3, emitT = 0, BOIL;
  var TAN = Math.tan(19.47 * U.DEG);

  WK.init = function () {
    BOIL = U.canvas(96, 96);
    var x = BOIL.getContext('2d'), gr = x.createRadialGradient(48, 48, 0, 48, 48, 48);
    gr.addColorStop(0, 'rgba(150,220,210,0.85)'); gr.addColorStop(0.5, 'rgba(120,200,196,0.45)'); gr.addColorStop(1, 'rgba(110,190,190,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 96, 96);
    WK.reset();
  };
  var serial = 0;
  WK.reset = function () { WK.pts.length = 0; WK.boils.length = 0; emitT = 0; };

  /* かき回された水（スラスター・スクリュー） */
  WK.boil = function (x, z, r, life, white) {
    if (WK.boils.length > 160) WK.boils.shift();
    WK.boils.push({ x: x, z: z, r: r, age: 0, life: life, white: white || 0.5, k: (Math.random() * 4) | 0, rot: Math.random() });
  };

  var ST = {};
  WK.update = function (dt, thrust) {
    var i;
    for (i = 0; i < WK.pts.length; i++) WK.pts[i].age += dt;
    while (WK.pts.length && WK.pts[0].age > 150) WK.pts.shift();
    for (i = WK.boils.length - 1; i >= 0; i--) { var b = WK.boils[i]; b.age += dt; if (b.age > b.life) WK.boils.splice(i, 1); }
    var v = SH.v;
    emitT += dt;
    if (emitT >= EMIT) {
      emitT = 0;
      if (v > 0.25) {
        SH.local(-90, 0, 0, ST);
        var fx = Math.sin(SH.psi), fz = Math.cos(SH.psi);
        WK.pts.push({ x: ST.x, z: ST.z, nx: fz, nz: -fx, v: v, age: 0, th: thrust, id: serial++, h: [Math.random(), Math.random()] });
        if (WK.pts.length > 520) WK.pts.shift();
      }
    }
  };

  var P = {}, Q = {}, R = {};
  function flat(z, y) { return U.clamp(FE.EYE / Math.max(1, Math.sqrt(z * z)), 0.02, 0.6); }

  WK.draw = function (ctx) {
    var pts = WK.pts, n = pts.length, i, p, e = FE.sky.env;
    var foams = FE.spr.foams;
    var lit = [0, 0, 0]; U.mix([255, 255, 255], e.sunCol, 0.35, lit); U.mix(lit, e.amb, 0.25 + 0.5 * e.dusk, lit);
    /* かき回された水（明るいエメラルド） */
    for (i = 0; i < WK.boils.length; i++) {
      var b = WK.boils[i], k = b.age / b.life;
      cam.proj(b.x, 0, b.z, P); if (P.z < 3) continue;
      var r = b.r * (0.5 + 1.1 * Math.sqrt(k)) * P.s, fl = flat(P.z);
      var al = Math.sin(Math.min(1, k * 6) * Math.PI / 2) * (1 - k);
      ctx.globalAlpha = al * 0.75 * (1 - 0.6 * e.dusk);
      ctx.drawImage(BOIL, P.x - r, P.y - r * fl, r * 2, r * 2 * fl);
      ctx.globalAlpha = al * b.white * 0.55;
      ctx.drawImage(foams[b.k], P.x - r * 0.8, P.y - r * 0.8 * fl, r * 1.6, r * 1.6 * fl);
    }
    if (n < 2) { ctx.globalAlpha = 1; return; }
    /* ハの字の波 */
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    var CH = 6;
    for (var side = -1; side <= 1; side += 2) {
      for (var lay = 0; lay < 2; lay++) {
        var frac = lay === 0 ? 1 : 0.72;
        for (var s0 = 0; s0 < n - 1; s0 += CH) {
          var s1 = Math.min(n - 1, s0 + CH), pm = pts[(s0 + s1) >> 1];
          var d = Math.min(240, TAN * pm.v * pm.age * frac);
          var amp = Math.min(1, pm.v / 6) * Math.exp(-pm.age / 70) / (1 + d / 120) * U.smooth(0, 2.5, pm.age);
          if (amp < 0.02) continue;
          var started = false;
          ctx.beginPath();
          for (i = s0; i <= s1; i++) {
            p = pts[i];
            var dd = Math.min(240, TAN * p.v * p.age * frac);
            cam.proj(p.x + p.nx * dd * side, 0, p.z + p.nz * dd * side, P);
            if (P.z < 3) { started = false; continue; }
            if (!started) { ctx.moveTo(P.x, P.y); started = true; } else ctx.lineTo(P.x, P.y);
          }
          cam.proj(pm.x + pm.nx * d * side, 0, pm.z + pm.nz * d * side, Q);
          var lw = U.clamp((2 + d * 0.015) * Q.s * flat(Q.z) * 2.2, 1.2, 7);
          /* 波の影（暗いすじ）と泡の頭 */
          ctx.strokeStyle = 'rgba(8,24,44,' + (amp * 0.4 * (1 - lay * 0.4)).toFixed(3) + ')';
          ctx.lineWidth = lw * 2.6; ctx.stroke();
          ctx.strokeStyle = U.rgb(lit, amp * (0.5 - lay * 0.2));
          ctx.lineWidth = lw; ctx.stroke();
        }
      }
    }
    /* ふちの短い波頭（羽根のように） */
    for (var bin = 0; bin < 4; bin++) {
      for (var sd = -1; sd <= 1; sd += 2) {
        ctx.beginPath();
        var any = false, lwb = 1;
        for (i = 0; i < n; i++) {
          p = pts[i];
          if ((p.id & 3) !== bin) continue;
          var amp2 = Math.min(1, p.v / 6) * Math.exp(-p.age / 70) * U.smooth(0, 2.5, p.age);
          var dd2 = Math.min(240, TAN * p.v * p.age);
          amp2 /= (1 + dd2 / 120);
          if (amp2 < 0.04) continue;
          var hsh = p.h[sd > 0 ? 1 : 0];
          if (hsh < 0.3) continue;
          var ax = p.x + p.nx * (dd2 - hsh * 14) * sd, az = p.z + p.nz * (dd2 - hsh * 14) * sd;
          var fxx = -p.nz, fzz = p.nx, ell = (4 + 0.07 * dd2) * (0.6 + hsh);
          cam.proj(ax, 0, az, P); if (P.z < 3) continue;
          cam.proj(ax - p.nx * sd * ell * 0.55 - fxx * ell * 0.85, 0, az - p.nz * sd * ell * 0.55 - fzz * ell * 0.85, Q);
          if (Q.z < 3) continue;
          ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y); any = true;
          lwb = Math.max(lwb, U.clamp(1.6 * P.s * flat(P.z) * 2, 1, 5));
        }
        if (!any) continue;
        ctx.lineWidth = lwb;
        ctx.strokeStyle = U.rgb(lit, 0.12 + 0.07 * (3 - bin));
        ctx.stroke();
      }
    }
    /* まん中の泡の帯 */
    for (i = 0; i < n; i++) {
      p = pts[i];
      var a = p.age;
      var wm = 7 + 5 * Math.min(1, p.v / 8) + a * 0.2;
      var fo = Math.min(1, 0.2 + p.v / 6) * Math.exp(-a / 34) * U.smooth(0, 0.6, a);
      if (fo < 0.035) continue;
      /* 古い泡は広がって重なるので、間引いて濃くする（重さ対策） */
      var st = a > 40 ? 3 : a > 12 ? 2 : 1;
      if (p.id % st) continue;
      fo = Math.min(0.75, fo * (st === 1 ? 1 : st === 2 ? 1.6 : 2.2));
      /* まん中が濃く、ふちはまだら */
      for (var q = 0; q < 2; q++) {
        var off = (U.hash(i * 3 + q) - 0.5) * wm * 1.1;
        cam.proj(p.x + p.nx * off, 0, p.z + p.nz * off, P); if (P.z < 3) continue;
        var w = wm * (0.7 + 0.5 * U.hash(i * 5 + q + 77)) * P.s, fl2 = flat(P.z);
        if (w * fl2 < 0.35) continue;  /* 遠すぎて見えない泡は描かない */
        if (q === 0 && a < 16 && p.th > 0.05) {
          ctx.globalAlpha = Math.min(0.7, p.th) * (1 - a / 16) * (1 - 0.6 * e.dusk);
          ctx.drawImage(BOIL, P.x - w * 1.3, P.y - w * 1.3 * fl2, w * 2.6, w * 2.6 * fl2);
        }
        ctx.globalAlpha = fo * (q === 0 ? 0.42 : 0.3);
        ctx.drawImage(foams[(i + q) & 3], P.x - w, P.y - w * fl2, w * 2, w * 2 * fl2);
      }
    }
    ctx.globalAlpha = 1; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  };

  /* 船首の波と、船の横の白い泡（船の手前に描く） */
  var SIDE_A = [88, 80, 70, 56, 38, 14, -14, -44, -74];
  WK.drawFront = function (ctx) {
    var v = SH.v;
    if (v < 0.4) return;
    var foams = FE.spr.foams, e = FE.sky.env;
    var fx = Math.sin(SH.psi), fz = Math.cos(SH.psi), sx = fz, sz = -fx;
    var side = ((cam.ex - SH.x) * sx + (cam.ez - SH.z) * sz) > 0 ? 1 : -1;
    var k = Math.min(1, v / 7);
    for (var i = 0; i < SIDE_A.length; i++) {
      var a = SIDE_A[i], b = i === 0 ? 0 : side * (i < 4 ? [0, 6, 9.5, 12.2][i] + 0.8 : 14.2);
      SH.local(a, b, 0, R); cam.proj(R.x, 0.2, R.z, P); if (P.z < 3) continue;
      var size = (i === 0 ? 10 : i < 4 ? 8 : 6) * (0.5 + k) * P.s, fl = flat(P.z) * 1.6;
      ctx.globalAlpha = k * (i < 4 ? 0.95 : 0.6) * (0.8 + 0.2 * Math.sin(FE.water.t * 5 + i));
      ctx.drawImage(foams[i & 3], P.x - size, P.y - size * fl * 0.9, size * 2, size * 2 * fl);
    }
    ctx.globalAlpha = 1;
  };
})(window);
