/* ヘリコプター — 草（そよ風と、ローターの風でなびく） */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, TAU = U.TAU;
  var PZ = HL.PAD_Z;
  var gr = HL.grass = { clumps: [], rustles: [] };
  /* 色：0 こい緑 1 緑 2 明るい緑 3 黄みどり 4 枯れ色 */
  var BASE = [[44, 84, 32], [70, 116, 44], [104, 150, 62], [146, 168, 76], [168, 150, 98]];
  var NC = BASE.length;

  gr.init = function () {
    var r = U.rng(4242), c = [], i, n;
    function add(x, z, h, nb, kind) {
      c.push({ x: x, z: z, h: h, nb: nb, kind: kind, ph: r() * TAU, seed: (r() * 1e9) | 0, lean: 0, flat: 0 });
    }
    /* 手前の、刈っていない背の高い草（花も少し） */
    n = 520;
    for (i = 0; i < n; i++) {
      var z = 10.2 + Math.pow(r(), 0.9) * 8.2;
      var x = -0.55 * z - 1.5 + r() * (1.3 * z + 3);
      var a = Math.hypot(x, z - PZ);
      if (a < 12.6) continue;
      var tall = 0.26 + r() * 0.34 * (1 - (z - 10) / 14);
      add(x, z, tall, 4 + ((r() * 3) | 0), r() < 0.06 ? 2 : 1);
    }
    /* まわりの短い芝（砂利の外） */
    n = 560;
    for (i = 0; i < n; i++) {
      var ang = r() * TAU, d = 12.4 + Math.pow(r(), 1.4) * 20;
      var xx = Math.cos(ang) * d * 1.15, zz = PZ + Math.sin(ang) * d;
      if (zz < 17.5) continue;
      add(xx, zz, 0.12 + r() * 0.1, 3, 0);
    }
    /* もっと手前（広く写す余韻のときに見える） */
    n = 380;
    for (i = 0; i < n; i++) {
      var z3 = 3.2 + r() * 7.0;
      var x3 = -0.6 * z3 - 1 + r() * (1.65 * z3 + 2);
      add(x3, z3, 0.3 + r() * 0.35, 5 + ((r() * 3) | 0), r() < 0.07 ? 2 : 1);
    }
    /* 横の手前（カメラが左右を向いた時に見える） */
    n = 420;
    for (i = 0; i < n; i++) {
      var az = (r() < 0.5 ? -1 : 1) * (28 + r() * 46) * Math.PI / 180, dd = 10 + Math.pow(r(), 0.8) * 10;
      var x4 = Math.sin(az) * dd, z4 = Math.cos(az) * dd;
      if (az > 0 && az < 37 * Math.PI / 180) continue;
      add(x4, z4, 0.24 + r() * 0.3, 4 + ((r() * 3) | 0), r() < 0.06 ? 2 : 1);
    }
    /* 池・マット・小屋・物の置き場には生やさない */
    var Wd = HL.world;
    c = c.filter(function (k) {
      if (!Wd) return true;
      if (Wd.inPond(k.x, k.z, 1.0) || Wd.onMat(k.x, k.z, 0.6) || Wd.inHouse(k.x, k.z, 1.6)) return false;
      if (Math.hypot(k.x - Wd.BUCKET_HOME.x, k.z - Wd.BUCKET_HOME.z) < 1.2) return false;
      if (Wd.hillH(k.x, k.z) > 0) return false;
      return true;
    });
    for (i = 0; i < c.length; i++) c[i].d = Math.hypot(c[i].x, c[i].z);
    c.sort(function (a, b) { return b.d - a.d; });
    this.clumps = c;
    /* 草の1本1本（決まった形） */
    this.blades = [];
    for (i = 0; i < c.length; i++) {
      var cl = c[i], rr = U.rng(cl.seed), bl = [];
      for (var k = 0; k < cl.nb; k++) {
        bl.push({
          dx: (rr() - 0.5) * (cl.kind ? 0.22 : 0.12),
          h: cl.h * (0.55 + 0.45 * rr()),
          l0: (rr() - 0.5) * 0.5,
          col: cl.kind ? ((rr() * 4) | 0) + (rr() < 0.15 ? 1 : 0) : 1 + ((rr() * 3) | 0),
          w: 0.7 + rr() * 0.6,
          head: cl.kind === 1 && rr() < 0.22
        });
      }
      cl.bl = bl;
      cl.flower = cl.kind === 2 ? (rr() < 0.5 ? [250, 250, 244] : [250, 214, 60]) : null;
    }
  };

  /* さわった所の草がゆれる */
  gr.rustle = function (x, z) {
    this.rustles.push({ x: x, z: z, t: 0 });
    if (this.rustles.length > 6) this.rustles.shift();
  };

  /* 風の強さ：ローターの下ほど強く、外へ広がる */
  gr.washAt = function (d, R) {
    var a = Math.min(1, d / (0.55 * R));
    return a * Math.exp(-Math.max(0, d - R) / (2.0 * R));
  };

  var P = {}, COLS = [], CS = [];
  for (var i = 0; i < NC; i++) COLS.push([0, 0, 0]);
  var PATHS = [];
  /* side: 'back' はヘリより奥、'front' は手前 */
  gr.draw = function (ctx, w, side) {
    var e = HL.sky.env, t = HL.time, cl = this.clumps, W = V.W, H = V.H;
    var hx = w.x, hz = w.z, hd = w.d === undefined ? Math.hypot(w.x, w.z) : w.d, wash = w.wash, R = w.R, breeze = w.breeze, gust = w.gust || 0;
    for (var c = 0; c < NC; c++) { HL.land.lit(BASE[c], 20, COLS[c]); CS[c] = U.rgb(COLS[c]); }
    var rs = this.rustles;
    /* 色ごとに1本の道にまとめて描く（近い草は太く） */
    for (var pass = 0; pass < NC * 2; pass++) {
      var colIx = pass % NC, thick = pass >= NC;
      ctx.beginPath();
      var any = false;
      for (var i = 0; i < cl.length; i++) {
        var k = cl[i];
        if ((side === 'back') !== (k.d > hd)) continue;
        if (pass === 0) {
          /* 1つのかたまりの傾き：そよ風 ＋ ローターの風 ＋ さわった所 */
          cam.proj(k.x, 0, k.z, P);
          k.sx = P.x; k.sy = P.y; k.s = P.s; k.vis = P.z > 1 && P.x > -80 && P.x < W + 80 && P.y > -20 && P.y < H + 260;
          k.thick = P.s > 110;
          if (!k.vis) continue;
          var lean = breeze * (0.18 + 0.1 * Math.sin(t * 1.3 + k.x * 0.35 + k.z * 0.21)) + 0.05 * breeze * Math.sin(t * 2.6 + k.ph);
          var flat = 0;
          /* 突風：左から右へ波が走る */
          if (gust > 0.01) lean += gust * (0.55 + 0.45 * Math.sin(k.x * 0.25 + k.z * 0.08 - t * 7)) * 1.1 + gust * 0.25 * Math.sin(t * 15 + k.ph);
          if (wash > 0.003) {
            var dx = k.x - hx, dz = k.z - hz, d = Math.sqrt(dx * dx + dz * dz) + 0.01;
            var wv = wash * gr.washAt(d, R);
            if (wv > 0.002) {
              /* 外へ広がる波と、ばたばたする細かいゆれ */
              var wave = 0.55 + 0.45 * Math.sin(d * 1.1 - t * 9 + k.ph * 0.3);
              var turb = Math.sin(t * 13 + k.x * 1.7 + k.ph) * 0.6 + Math.sin(t * 21 + k.z * 2.3 + k.ph * 2) * 0.4;
              var str = wv * wave;
              lean += (dx / d) * str * 1.7 + turb * Math.min(0.95, wv * 2.6);
              flat += str * (0.3 + 0.45 * Math.abs(dz / d));
            }
          }
          for (var j = 0; j < rs.length; j++) {
            var q = rs[j], rd = Math.hypot(k.x - q.x, k.z - q.z);
            if (rd < 3) {
              var amp = Math.exp(-q.t * 2.2) * (1 - rd / 3);
              lean += Math.sin(q.t * 16 - rd * 3) * 0.6 * amp;
            }
          }
          k.lean = U.clamp(lean, -1.35, 1.35);
          k.flat = U.clamp(flat, 0, 0.8);
        }
        if (!k.vis || k.thick !== thick) continue;
        var bl = k.bl, s = k.s, big = s * k.h > 14;
        for (var b = 0; b < bl.length; b++) {
          var B = bl[b];
          if (B.col !== colIx) continue;
          var L = B.h * s * (1 - k.flat), a = k.lean + B.l0 * (1 - Math.min(1, Math.abs(k.lean))), bx = k.sx + B.dx * s;
          if (L < 0.7) continue;
          var sa = Math.sin(a), ca = Math.cos(a);
          var tx = bx + sa * L, ty = k.sy - ca * L;
          ctx.moveTo(bx, k.sy);
          if (big) {
            var a2 = a * 0.35;
            ctx.quadraticCurveTo(bx + Math.sin(a2) * L * 0.55, k.sy - Math.cos(a2) * L * 0.55, tx, ty);
          } else ctx.lineTo(tx, ty);
          any = true;
        }
      }
      if (any) {
        ctx.strokeStyle = CS[colIx];
        ctx.lineWidth = thick ? 2.6 : (side === 'front' ? 1.5 : 1);
        ctx.stroke();
      }
    }
    /* 穂（手前の草の先） */
    if (side === 'front') {
      ctx.beginPath();
      for (i = 0; i < cl.length; i++) {
        k = cl[i];
        if (!k.vis || k.kind !== 1 || k.d > hd) continue;
        for (b = 0; b < k.bl.length; b++) {
          B = k.bl[b]; if (!B.head) continue;
          L = B.h * k.s * (1 - k.flat); a = k.lean + B.l0 * (1 - Math.min(1, Math.abs(k.lean)));
          bx = k.sx + B.dx * k.s;
          var x1 = bx + Math.sin(a) * L, y1 = k.sy - Math.cos(a) * L, hl = 0.07 * k.s;
          ctx.moveTo(x1, y1); ctx.lineTo(x1 + Math.sin(a) * hl, y1 - Math.cos(a) * hl);
        }
      }
      ctx.strokeStyle = U.rgb(HL.land.lit([186, 170, 120], 20));
      ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt';
      /* 小さな花 */
      for (i = 0; i < cl.length; i++) {
        k = cl[i];
        if (!k.vis || !k.flower || k.d > hd) continue;
        L = k.h * 0.8 * k.s * (1 - k.flat); a = k.lean;
        var fx = k.sx + Math.sin(a) * L, fy = k.sy - Math.cos(a) * L, fr = Math.max(1.5, 0.035 * k.s);
        ctx.fillStyle = U.rgb(HL.land.lit(k.flower, 20));
        ctx.beginPath();
        for (var p = 0; p < 5; p++) { var pa = p / 5 * TAU + k.ph; ctx.moveTo(fx + Math.cos(pa) * fr * 1.6 + fr * 0.8, fy + Math.sin(pa) * fr * 1.1); ctx.ellipse(fx + Math.cos(pa) * fr * 1.6, fy + Math.sin(pa) * fr * 1.1, fr * 0.8, fr * 0.6, pa, 0, TAU); }
        ctx.fill();
        ctx.fillStyle = U.rgb(HL.land.lit([240, 180, 40], 20));
        ctx.beginPath(); ctx.arc(fx, fy, fr * 0.6, 0, TAU); ctx.fill();
      }
    }
  };

  gr.update = function (dt) {
    for (var i = this.rustles.length - 1; i >= 0; i--) {
      this.rustles[i].t += dt;
      if (this.rustles[i].t > 2) this.rustles.splice(i, 1);
    }
  };
})(window);
