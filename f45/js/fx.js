/* ヘリコプター — 小さな効果：水のしずく・きらきら・紙ふぶき・けむり・葉っぱ・花びら */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, TAU = U.TAU;
  var FX = HL.fx = { list: [], wind: { x: 0, z: 0 } };
  var MAX = 460;
  /* 種類 */
  var DROP = 0, SPARK = 1, CONF = 2, PUFF = 3, LEAF = 4, MIST = 5, PETAL = 6, STAR = 7;
  FX.K = { DROP: DROP, SPARK: SPARK, CONF: CONF, PUFF: PUFF, LEAF: LEAF, MIST: MIST, PETAL: PETAL, STAR: STAR };
  var CONF_COL = ['#ff6b6b', '#ffd23f', '#4ecdc4', '#5b8def', '#ff9ff3', '#9be564', '#ffffff'];
  var PETAL_COL = ['#ffffff', '#ffe066', '#ff9ec7', '#c9a7ff'];
  var puffImg = null, mistImg = null, sparkImg = null;

  FX.init = function () {
    puffImg = U.blob(64, [236, 236, 238], 0.35, 0.8);
    mistImg = U.blob(64, [235, 244, 255], 0.3, 0.7);
    sparkImg = U.blob(32, [255, 250, 220], 0.2, 1);
  };

  FX.add = function (k, x, y, z, vx, vy, vz, life, size, c) {
    if (this.list.length >= MAX) return null;
    var p = { k: k, x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, t: 0, life: life, s: size, c: c || 0,
      a: Math.random() * TAU, w: (Math.random() - 0.5) * 12, gy: 0 };
    this.list.push(p);
    return p;
  };
  function r(a, b) { return a + Math.random() * (b - a); }

  /* ---------- まとめて出す ---------- */
  FX.splash = function (x, y, z, n, sp) {
    sp = sp || 2.5;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, s = r(0.4, 1) * sp;
      this.add(DROP, x, y, z, Math.cos(a) * s, r(1.5, 4.2) * (sp / 2.5), Math.sin(a) * s, r(0.6, 1.1), r(0.05, 0.09));
    }
    for (i = 0; i < (n >> 2); i++) this.add(MIST, x + r(-0.4, 0.4), y + 0.2, z + r(-0.4, 0.4), r(-0.4, 0.4), r(0.2, 0.7), r(-0.4, 0.4), r(0.8, 1.4), r(0.5, 0.9));
  };
  FX.drip = function (x, y, z) { this.add(DROP, x + r(-0.3, 0.3), y, z + r(-0.3, 0.3), 0, -0.5, 0, 1.2, 0.05); };
  FX.sparkle = function (x, y, z, n, spread, col) {
    for (var i = 0; i < n; i++) {
      this.add(SPARK, x + r(-spread, spread), y + r(-spread * 0.5, spread), z + r(-spread, spread), r(-0.3, 0.3), r(0.2, 0.9), r(-0.3, 0.3), r(0.7, 1.4), r(0.18, 0.34), col || 0);
    }
  };
  FX.confetti = function (x, y, z, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, s = r(1, 4);
      this.add(CONF, x, y, z, Math.cos(a) * s, r(4, 8), Math.sin(a) * s, r(2.2, 3.6), r(0.1, 0.16), (Math.random() * CONF_COL.length) | 0);
    }
  };
  FX.puff = function (x, y, z, n, size, dark) {
    for (var i = 0; i < n; i++) this.add(PUFF, x + r(-0.2, 0.2), y + r(-0.1, 0.2), z + r(-0.2, 0.2), r(-0.5, 0.5), r(0.3, 0.9), r(-0.5, 0.5), r(1.4, 2.4), size * r(0.8, 1.2), dark ? 1 : 0);
  };
  FX.leaves = function (x, y, z, n, vx) {
    for (var i = 0; i < n; i++) this.add(LEAF, x + r(-3, 3), y + r(0, 3), z + r(-3, 3), vx * r(0.6, 1.2), r(-0.5, 1.5), r(-1, 1), r(2, 4), r(0.08, 0.14), Math.random() < 0.6 ? 0 : 1);
  };
  FX.petals = function (x, y, z, n) {
    for (var i = 0; i < n; i++) this.add(PETAL, x + r(-1, 1), y + r(0, 0.5), z + r(-1, 1), r(-1.5, 1.5), r(1.5, 3.5), r(-1.5, 1.5), r(2, 3.5), r(0.07, 0.11), (Math.random() * PETAL_COL.length) | 0);
  };
  FX.mist = function (x, y, z, n, sp) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, s = r(0.5, 1) * (sp || 4);
      this.add(MIST, x + Math.cos(a) * 1.5, y, z + Math.sin(a) * 1.5, Math.cos(a) * s, r(0.3, 1.2), Math.sin(a) * s, r(0.9, 1.6), r(0.5, 1.0));
    }
  };
  FX.clear = function () { this.list.length = 0; };

  /* ---------- 動かす ---------- */
  FX.update = function (dt) {
    var L = this.list, wx = this.wind.x, wz = this.wind.z;
    for (var i = L.length - 1; i >= 0; i--) {
      var p = L[i];
      p.t += dt;
      if (p.t >= p.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
      switch (p.k) {
        case DROP:
          p.vy -= 9.8 * dt; p.vx += (wx - p.vx) * 0.6 * dt; p.vz += (wz - p.vz) * 0.6 * dt;
          if (p.y < p.gy + 0.02 && p.vy < 0) {
            p.y = p.gy + 0.02;
            if (Math.random() < 0.08) this.add(MIST, p.x, p.y, p.z, 0, 0.3, 0, 0.6, 0.25);
            p.t = p.life; continue;
          }
          break;
        case CONF: case PETAL:
          p.vy = Math.max(p.vy - 7 * dt, -1.1); p.vx += (wx - p.vx) * 0.9 * dt; p.vz += (wz - p.vz) * 0.9 * dt;
          p.a += p.w * dt;
          if (p.y < 0.03) { p.y = 0.03; p.vx *= 0.5; p.vz *= 0.5; p.vy = 0; }
          break;
        case PUFF:
          p.vx += (wx * 0.6 - p.vx) * 0.5 * dt; p.vz += (wz * 0.6 - p.vz) * 0.5 * dt; p.vy *= Math.exp(-0.5 * dt);
          p.s += 0.6 * dt;
          break;
        case LEAF:
          p.vy -= 1.2 * dt; p.vx += (wx * 1.5 - p.vx) * 0.8 * dt; p.vz += (wz * 1.5 - p.vz) * 0.8 * dt;
          p.a += p.w * dt;
          if (p.y < 0.03) { p.y = 0.03; p.vy = 0; p.vx *= 0.9; }
          break;
        case MIST:
          p.vx *= Math.exp(-1.2 * dt); p.vz *= Math.exp(-1.2 * dt); p.vy *= Math.exp(-1 * dt);
          p.s += 0.8 * dt;
          break;
        case SPARK: case STAR:
          p.vx *= Math.exp(-1.5 * dt); p.vy *= Math.exp(-1.5 * dt); p.vz *= Math.exp(-1.5 * dt);
          break;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
  };

  /* ---------- 描く ---------- */
  var P = {}, Q = {};
  FX.draw = function (ctx) {
    var L = this.list, n = L.length;
    if (!n) return;
    var light = HL.sky.env.light, W = V.W, Hh = V.H, i, p, u, a;
    /* しずく（線）はまとめて */
    ctx.strokeStyle = 'rgba(214,236,255,' + (0.55 + 0.35 * light).toFixed(3) + ')';
    ctx.lineCap = 'round';
    ctx.beginPath();
    var any = false;
    for (i = 0; i < n; i++) {
      p = L[i]; if (p.k !== DROP) continue;
      cam.proj(p.x, p.y, p.z, P); if (P.z < 1) continue;
      cam.proj(p.x - p.vx * 0.035, p.y - p.vy * 0.035, p.z - p.vz * 0.035, Q);
      if (P.x < -20 || P.x > W + 20 || P.y < -20 || P.y > Hh + 20) continue;
      ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x + 0.01, Q.y + 0.5); any = true;
    }
    if (any) { ctx.lineWidth = 2; ctx.stroke(); }
    ctx.lineCap = 'butt';
    for (i = 0; i < n; i++) {
      p = L[i];
      if (p.k === DROP) continue;
      cam.proj(p.x, p.y, p.z, P); if (P.z < 1) continue;
      if (P.x < -60 || P.x > W + 60 || P.y < -60 || P.y > Hh + 60) continue;
      u = p.t / p.life;
      var s = Math.max(1, p.s * P.s);
      switch (p.k) {
        case PUFF:
          a = Math.min(1, u * 5) * (1 - u) * (p.c ? 0.5 : 0.6);
          ctx.globalAlpha = a; s *= 1.6;
          ctx.drawImage(puffImg, P.x - s, P.y - s, s * 2, s * 2);
          if (p.c) { ctx.globalAlpha = a * 0.35; ctx.fillStyle = '#6a6c72'; ctx.beginPath(); ctx.arc(P.x, P.y, s * 0.45, 0, TAU); ctx.fill(); }
          break;
        case MIST:
          ctx.globalAlpha = Math.min(1, u * 4) * (1 - u) * 0.45; s *= 1.6;
          ctx.drawImage(mistImg, P.x - s, P.y - s, s * 2, s * 2);
          break;
        case SPARK: case STAR:
          a = Math.sin(Math.min(1, u) * Math.PI) * (0.7 + 0.3 * Math.sin(p.t * 20 + p.a));
          s = Math.max(5, s);
          star(ctx, P.x, P.y, s, a, p.c);
          break;
        case CONF:
          ctx.globalAlpha = Math.min(1, (1 - u) * 3);
          ctx.fillStyle = CONF_COL[p.c];
          ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(p.a); ctx.scale(1, Math.abs(Math.cos(p.a * 1.7)) * 0.8 + 0.2);
          ctx.fillRect(-s * 0.6, -s * 0.35, s * 1.2, s * 0.7); ctx.restore();
          break;
        case PETAL:
          ctx.globalAlpha = Math.min(1, (1 - u) * 3);
          ctx.fillStyle = PETAL_COL[p.c];
          ctx.beginPath(); ctx.ellipse(P.x, P.y, s * 0.7, s * 0.4, p.a, 0, TAU); ctx.fill();
          break;
        case LEAF:
          ctx.globalAlpha = Math.min(1, (1 - u) * 3) * 0.9;
          ctx.fillStyle = p.c ? U.rgb(HL.land.lit([160, 140, 80], 20)) : U.rgb(HL.land.lit([86, 132, 52], 20));
          var ca = Math.cos(p.a), sa = Math.sin(p.a), l = Math.max(2, s), w = l * 0.4;
          ctx.beginPath(); ctx.moveTo(P.x - ca * l, P.y - sa * l); ctx.lineTo(P.x - sa * w, P.y + ca * w);
          ctx.lineTo(P.x + ca * l, P.y + sa * l); ctx.lineTo(P.x + sa * w, P.y - ca * w); ctx.closePath(); ctx.fill();
          break;
      }
    }
    ctx.globalAlpha = 1;
  };
  /* 4つの角の星（きらきら） */
  function star(ctx, x, y, s, a, c) {
    if (a <= 0.02) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(sparkImg, x - s * 1.1, y - s * 1.1, s * 2.2, s * 2.2);
    ctx.fillStyle = c === 1 ? '#ffe680' : c === 2 ? '#bfe8ff' : '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x, y, x + s * 0.28, y); ctx.quadraticCurveTo(x, y, x, y + s);
    ctx.quadraticCurveTo(x, y, x - s * 0.28, y); ctx.quadraticCurveTo(x, y, x, y - s);
    ctx.moveTo(x - s * 0.8, y); ctx.quadraticCurveTo(x, y, x, y + s * 0.22); ctx.quadraticCurveTo(x, y, x + s * 0.8, y);
    ctx.quadraticCurveTo(x, y, x, y - s * 0.22); ctx.quadraticCurveTo(x, y, x - s * 0.8, y);
    ctx.fill();
  }
  FX.star = star;
})(window);
