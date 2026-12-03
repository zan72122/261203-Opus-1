/* 潜水艦の浮上 — 水の効果。
   泡（さわった所の小さな泡、盛り上がりで噴き出す空気のかたまり）、海面の白い泡のもよう、
   しぶき（水滴の筋）、白い水のかたまり、霧、甲板やフラッドホールから流れ落ちる水、船のまわりの白い波。
   ぜんぶ海の上の座標（X, Y, Z）で動かし、カメラで画面に投影する。 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, cam = SB.cam, V = SB.view, K = SB.sky;
  var F = SB.fx = { cascade: 0, sheet: 0, wash: 0, rainbow: 0, rbX: 0, rbZ: 180 };
  var GRAV = 9.81, rnd = Math.random;

  var drops = [], blobs = [], mists = [], foams = [], bubbles = [], bursts = [];
  var MAXD = 900, MAXB = 140, MAXM = 40, MAXF = 90;

  /* ---------- 絵の作りおき ---------- */
  var blobImgs = [], foamImgs = [], mistImg = null, bubImg = null;
  var tBlob = [], tFoam = [], tMist = null, tBub = null;
  function makeBlob(seed) {
    /* 白い水のかたまり：ふちは細かいしぶきの指のようにほどけ、中は明るく少し透ける。
       下側だけ少し青みの影（tint でそまる） */
    var N = 128, c = U.canvas(N, N), x = c.getContext('2d'), r = U.rng(seed);
    var img = x.createImageData(N, N), d = img.data, nz = U.makeNoise(seed * 7 + 1);
    var cs = [];
    for (var k = 0; k < 7; k++) cs.push([0.5 + (r() - 0.5) * 0.36, 0.55 + (r() - 0.5) * 0.3, 0.13 + r() * 0.13]);
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) {
      var u = i / N, v = j / N, best = 0, ny = 0;
      for (k = 0; k < cs.length; k++) {
        var dx = (u - cs[k][0]) / cs[k][2], dy = (v - cs[k][1]) / cs[k][2], q = 1 - dx * dx - dy * dy;
        if (q > best) { best = q; ny = -dy; }
      }
      var ang = Math.atan2(v - 0.55, u - 0.5);
      var n = nz.fbm(u * 10, v * 10, 3), streak = nz(ang * 9 + 50, 3) * 0.5 + nz(ang * 23, 7) * 0.35;
      var edge = best + n * 0.22 + streak * 0.28 * (1 - U.sat(best * 3));
      var a = U.sstep(0.0, 0.42, edge);
      var L = U.clamp(0.86 + 0.16 * ny + n * 0.12, 0.72, 1);
      var o = (j * N + i) * 4;
      d[o] = 255 * L; d[o + 1] = 255 * L; d[o + 2] = 255 * Math.min(1, L * 1.03);
      d[o + 3] = 255 * a * (0.72 + 0.3 * U.sat(best * 2.5) + 0.1 * n);
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  function makeFoam(seed) {
    /* 海面の泡：網の目のような白いもよう（ふちはうすい） */
    var N = 192, c = U.canvas(N, N), x = c.getContext('2d'), nz = U.makeNoise(seed);
    var img = x.createImageData(N, N), d = img.data;
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) {
      var u = i / N - 0.5, v = j / N - 0.5, rr = Math.sqrt(u * u + v * v) * 2;
      var edge = U.sstep(1.0, 0.35, rr + nz.fbm(u * 4 + 3, v * 4, 2) * 0.35);
      var cell = Math.abs(nz.fbm(u * 14, v * 14, 4));
      var lace = U.sstep(0.05, 0.0, cell - 0.05) * 0.9 + U.sstep(0.35, 0.0, cell) * 0.35;
      var a = U.sat(lace * edge * 1.2);
      var o = (j * N + i) * 4;
      d[o] = 255; d[o + 1] = 255; d[o + 2] = 255; d[o + 3] = 255 * a;
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  function makeMist() {
    var N = 96, c = U.canvas(N, N), x = c.getContext('2d');
    var gr = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, N, N);
    return c;
  }
  function makeBubble() {
    /* 海面に浮かぶ泡：うすい膜のふちが光り、上に小さなてかり */
    var N = 48, c = U.canvas(N, N), x = c.getContext('2d');
    x.lineWidth = 2.5; x.strokeStyle = 'rgba(255,255,255,0.85)';
    x.beginPath(); x.arc(N / 2, N / 2, N / 2 - 3, 0, U.TAU); x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.12)'; x.beginPath(); x.arc(N / 2, N / 2, N / 2 - 3, 0, U.TAU); x.fill();
    x.fillStyle = 'rgba(255,255,255,1)'; x.beginPath(); x.arc(N * 0.36, N * 0.32, N * 0.09, 0, U.TAU); x.fill();
    return c;
  }
  F.init = function () {
    for (var k = 0; k < 3; k++) { blobImgs.push(makeBlob(31 + k * 13)); tBlob.push(U.tinter(blobImgs[k])); }
    for (k = 0; k < 3; k++) { foamImgs.push(makeFoam(101 + k * 17)); tFoam.push(U.tinter(foamImgs[k])); }
    mistImg = makeMist(); tMist = U.tinter(mistImg);
    bubImg = makeBubble(); tBub = U.tinter(bubImg);
  };

  /* 光の色：水しぶきは太陽と空の光で白く、夕方はだいだい色にそまる */
  var colLit = [1, 1, 1], colMist = [1, 1, 1], colFoam = [1, 1, 1];
  function colors() {
    var p = K.pal, s = K.S;
    colLit = U.mix3(U.mix3(p.amb, [1, 1, 1], 0.55), p.sun, 0.35);
    colLit = U.mix3(colLit, U.mix3(p.glow, p.amb, 0.4), U.sstep(0.3, 1, s) * 0.55);
    colMist = U.mix3(colLit, p.hor, 0.35);
    colFoam = U.mix3(colLit, p.amb, 0.25);
  }

  /* ---------- 作る ---------- */
  F.drop = function (X, Y, Z, vx, vy, vz, s, life) {
    if (drops.length >= MAXD) return;
    drops.push({ X: X, Y: Y, Z: Z, vx: vx, vy: vy, vz: vz, s: s, age: 0, life: life || 3 });
  };
  F.blob = function (X, Y, Z, vx, vy, vz, r, life, grow) {
    if (blobs.length >= MAXB) blobs.shift();
    blobs.push({ X: X, Y: Y, Z: Z, vx: vx, vy: vy, vz: vz, r: r, dr: grow === undefined ? 0.8 : grow, age: 0, life: life || 2, v: (rnd() * 3) | 0, flip: rnd() < 0.5 });
  };
  F.mist = function (X, Y, Z, r, life) {
    if (mists.length >= MAXM) mists.shift();
    mists.push({ X: X, Y: Y, Z: Z, r: r, age: 0, life: life || 5, vx: 0.8 + rnd() * 0.8, vy: 0.4 + rnd() * 0.5 });
  };
  F.foam = function (X, Z, r, life, a) {
    if (foams.length >= MAXF) foams.shift();
    foams.push({ X: X, Z: Z, r: r, age: 0, life: life || 20, a: a || 0.8, v: (rnd() * 3) | 0, grow: 0.06 + rnd() * 0.08 });
  };
  /* 泡のむれ：海の中から少しずつ上がってきて、海面ではじける */
  F.bubbles = function (X, Z, n, size) {
    for (var k = 0; k < n; k++) {
      if (bubbles.length > 160) break;
      var a = rnd() * U.TAU, rr = Math.sqrt(rnd()) * size * 4;
      bubbles.push({ X: X + Math.cos(a) * rr, Z: Z + Math.sin(a) * rr * 0.8, r: size * (0.4 + rnd() * 0.9), delay: rnd() * 1.4, age: 0, life: 0.35 + rnd() * 0.9 });
    }
  };
  /* 空気のかたまりが海面でふくれてはじける（遠くでも見える大きさ） */
  F.burst = function (X, Z, R) {
    if (bursts.length > 30) return;
    bursts.push({ X: X, Z: Z, R: R, age: 0, life: 0.9 + rnd() * 0.5, v: (rnd() * 3) | 0 });
  };

  /* ---------- 動かす ---------- */
  F.update = function (dt, t) {
    var sea = SB.sea, k;
    for (k = drops.length - 1; k >= 0; k--) {
      var d = drops[k];
      d.age += dt; d.vy -= GRAV * dt;
      var dr = Math.exp(-0.25 * dt); d.vx *= dr; d.vz *= dr;
      d.X += d.vx * dt; d.Y += d.vy * dt; d.Z += d.vz * dt;
      if (d.Y < 0 && d.vy < 0 || d.age > d.life) {
        if (d.s > 0.25 && rnd() < 0.08) F.foam(d.X, d.Z, 1.2 + rnd() * 2, 10, 0.5);
        drops[k] = drops[drops.length - 1]; drops.pop();
      }
    }
    for (k = blobs.length - 1; k >= 0; k--) {
      var b = blobs[k];
      b.age += dt; b.vy -= GRAV * 0.95 * dt;
      var bd = Math.exp(-0.7 * dt); b.vx *= bd; b.vz *= bd;
      b.X += b.vx * dt; b.Y += b.vy * dt; b.Z += b.vz * dt; b.r += b.dr * dt;
      if (b.Y < -b.r * 0.6 && b.vy < 0) { b.age = Math.max(b.age, b.life - 0.25); b.vy *= 0.3; }
      if (b.age > b.life) {
        if (rnd() < 0.5) F.foam(b.X, b.Z, b.r * 1.6, 18 + rnd() * 10, 0.75);
        blobs.splice(k, 1);
      }
    }
    for (k = mists.length - 1; k >= 0; k--) {
      var m = mists[k]; m.age += dt; m.X += m.vx * dt; m.Y += m.vy * dt; m.r += 0.9 * dt;
      if (m.age > m.life) mists.splice(k, 1);
    }
    for (k = foams.length - 1; k >= 0; k--) {
      var f = foams[k]; f.age += dt; f.r += f.grow * dt; f.X += 0.15 * dt;
      if (f.age > f.life) foams.splice(k, 1);
    }
    for (k = bubbles.length - 1; k >= 0; k--) {
      var q = bubbles[k];
      if (q.delay > 0) { q.delay -= dt; continue; }
      q.age += dt;
      if (q.age > q.life) {
        /* はじける：小さな輪 */
        if (q.Z < 90 && rnd() < 0.5) sea.addRing(q.X, q.Z, { r0: q.r, v: 0.9, lam: 0.35, amp: 0.012, w: 0.25, life: 1.6, grow: 0.12 });
        bubbles.splice(k, 1);
      }
    }
    for (k = bursts.length - 1; k >= 0; k--) {
      var s = bursts[k]; s.age += dt;
      if (s.age > s.life) {
        F.foam(s.X, s.Z, s.R * 2.2, 14 + rnd() * 8, 0.8);
        sea.addRing(s.X, s.Z, { r0: s.R, v: 2.2, lam: 3, amp: 0.05, w: 1.6, life: 5, grow: 0.3 });
        bursts.splice(k, 1);
      }
    }
    colors();
    F.updateMore(dt);
  };

  /* ---------- 描く ---------- */
  function proj(X, Y, Z) { return [cam.px(X, Z), cam.py(Y, Z), cam.f / Z]; }

  /* 海面の上のもの（泡のもよう・泡・ふくらむ空気）。潜水艦より前に描く */
  F.drawSurface = function (ctx, t) {
    var sea = SB.sea, k, p;
    var imgs = [tFoam[0](colFoam), tFoam[1](colFoam), tFoam[2](colFoam)];
    ctx.save();
    for (k = 0; k < foams.length; k++) {
      var f = foams[k], u = f.age / f.life;
      var a = f.a * Math.min(1, f.age * 2) * (1 - u) * (1 - u * 0.3);
      if (a < 0.01) continue;
      var y = cam.py(sea.height(f.X, f.Z, t) * 0.6, f.Z), x = cam.px(f.X, f.Z), sc = cam.f / f.Z;
      var w = f.r * 2 * sc, h = Math.max(1, w * (cam.h / f.Z) * 1.1);
      ctx.globalAlpha = a;
      ctx.drawImage(imgs[f.v], x - w / 2, y - h / 2, w, h);
    }
    /* 空気のかたまり：海面がもこっとふくれて白くはじける */
    var bimgs = [tBlob[0](colLit), tBlob[1](colLit), tBlob[2](colLit)];
    for (k = 0; k < bursts.length; k++) {
      var s = bursts[k], uu = s.age / s.life, sc2 = cam.f / s.Z;
      var hh = s.R * (0.15 + 0.55 * Math.sin(Math.PI * Math.min(1, uu * 1.3))), ww = s.R * (1.2 + uu * 1.6);
      var x2 = cam.px(s.X, s.Z), y2 = cam.py(0, s.Z);
      ctx.globalAlpha = 0.6 * (1 - uu) * Math.min(1, uu * 8);
      ctx.drawImage(bimgs[s.v], x2 - ww * sc2, y2 - hh * 2 * sc2 + ww * sc2 * cam.h / s.Z * 0.5, ww * 2 * sc2, hh * 2 * sc2);
    }
    /* 小さな泡 */
    var bi = tBub(colLit);
    for (k = 0; k < bubbles.length; k++) {
      var q = bubbles[k];
      if (q.delay > 0) continue;
      var sc3 = cam.f / q.Z, r = q.r * sc3 * (1 + 0.15 * q.age);
      if (r < 0.6) continue;
      var x3 = cam.px(q.X, q.Z), y3 = cam.py(sea.height(q.X, q.Z, t), q.Z);
      ctx.globalAlpha = Math.min(1, q.age * 8) * (q.age > q.life - 0.08 ? 0.3 : 0.85);
      ctx.drawImage(bi, x3 - r, y3 - r * 0.75, r * 2, r * 1.2);
    }
    ctx.restore();
  };

  /* しぶき・水のかたまり（back：潜水艦の向こう側、front：手前） */
  var buckets = [[], [], [], []];
  function drawParticles(ctx, back) {
    var Zs = SB.sub.Z, k;
    var bimgs = [tBlob[0](colLit), tBlob[1](colLit), tBlob[2](colLit)];
    ctx.save();
    for (k = 0; k < blobs.length; k++) {
      var b = blobs[k];
      if ((b.Z > Zs) !== back) continue;
      var u = b.age / b.life, a = Math.min(1, b.age * 8) * (1 - u) * (1 - 0.4 * u);
      var sc = cam.f / b.Z, x = cam.px(b.X, b.Z), y = cam.py(b.Y, b.Z), r = b.r * sc;
      ctx.globalAlpha = a > 1 ? 1 : a;
      if (b.flip) { ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(bimgs[b.v], -r, -r, r * 2, r * 2); ctx.restore(); }
      else ctx.drawImage(bimgs[b.v], x - r, y - r, r * 2, r * 2);
    }
    /* 水滴は速さの向きにのびた線。太さごとにまとめて1回で描く */
    for (k = 0; k < 4; k++) buckets[k].length = 0;
    for (k = 0; k < drops.length; k++) {
      var d = drops[k];
      if ((d.Z > Zs) !== back) continue;
      var w = d.s * cam.f / d.Z, bi = w < 1.2 ? 0 : w < 2.2 ? 1 : w < 3.5 ? 2 : 3;
      buckets[bi].push(d);
    }
    ctx.lineCap = 'butt';
    var widths = [0.6, 1.0, 1.6, 2.4];
    for (var bb = 0; bb < 4; bb++) {
      var L = buckets[bb];
      if (!L.length) continue;
      ctx.globalAlpha = bb === 0 ? 0.75 : 0.85;
      ctx.strokeStyle = U.css(colLit);
      ctx.lineWidth = widths[bb];
      ctx.beginPath();
      for (k = 0; k < L.length; k++) {
        var q = L[k], x0 = cam.px(q.X, q.Z), y0 = cam.py(q.Y, q.Z);
        var x1 = cam.px(q.X - q.vx * 0.05, q.Z - q.vz * 0.05), y1 = cam.py(q.Y - q.vy * 0.05 - 0.15, q.Z - q.vz * 0.05);
        ctx.moveTo(x0, y0); ctx.lineTo(x1 + 0.01, y1);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  F.drawBack = function (ctx) { drawParticles(ctx, true); };
  F.drawFront = function (ctx, t) { drawStreams(ctx, t); drawParticles(ctx, false); };

  F.drawMist = function (ctx) {
    if (!mists.length) return;
    var img = tMist(colMist);
    ctx.save();
    for (var k = 0; k < mists.length; k++) {
      var m = mists[k], u = m.age / m.life, a = Math.min(1, m.age * 1.5) * (1 - u) * (1 - u);
      var sc = cam.f / m.Z, r = m.r * sc;
      ctx.globalAlpha = a * 0.3;
      ctx.drawImage(img, cam.px(m.X, m.Z) - r, cam.py(m.Y, m.Z) - r, r * 2, r * 2);
    }
    ctx.restore();
  };

  /* ---------- 船から流れ落ちる水・船のまわりの白い波 ---------- */
  var wp = {};
  function drawStreams(ctx, t) {
    var S = SB.sub;
    if (S.vis <= 0) return;
    var Z = S.Z, sc = cam.f / Z, k;
    ctx.save();
    ctx.lineCap = 'butt';
    /* フラッドホールから流れ出る水（細い白い滝） */
    if (F.cascade > 0.01) {
      ctx.strokeStyle = U.css(colLit);
      for (var pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (k = 0; k < 37; k++) {
          var u = 9.2 + k * 1.35;
          if (u > 58.8) break;
          var fl = 0.5 + 0.5 * Math.sin(t * (5 + (k % 5)) + k * 1.7);
          if ((pass === 0) !== (fl > 0.5)) continue;
          var top = S.deckTop(u) - 0.95;
          S.toWorld(u, top, wp);
          if (wp.Y < 0.1) continue;
          var x = cam.px(wp.X, Z), y0 = cam.py(wp.Y, Z), y1 = cam.py(0, Z) + 1;
          ctx.moveTo(x + 0.15 * sc, y0); ctx.lineTo(x + 0.15 * sc + Math.sin(t * 7 + k) * 0.3, y1);
        }
        ctx.globalAlpha = F.cascade * (pass ? 0.45 : 0.7);
        ctx.lineWidth = Math.max(0.7, 0.24 * sc);
        ctx.stroke();
      }
    }
    /* 甲板のふちから流れ落ちる水（浮上した直後）。すじの長さはばらばらで、途中でしずくにほどける */
    if (F.sheet > 0.01) {
      ctx.lineWidth = Math.max(0.6, 0.16 * sc);
      ctx.strokeStyle = U.css(colLit);
      ctx.beginPath();
      for (var uu = 4; uu < 66; uu += 1.05) {
        var top2 = S.deckTop(uu);
        if (top2 <= 0) continue;
        var j1 = uu * 13.7 + Math.floor(t * 3 + uu) * 7.1, rr = (Math.sin(j1) * 43758.5453) % 1;
        rr = rr < 0 ? -rr : rr;
        if (rr > 0.25 + F.sheet * 0.55) continue;
        S.toWorld(uu + rr * 0.6, top2, wp);
        if (wp.Y < 0.05) continue;
        var xx = cam.px(wp.X, Z), yy0 = cam.py(wp.Y, Z), yy1 = cam.py(0, Z);
        var len = 0.35 + 0.65 * ((rr * 7.3) % 1);
        ctx.moveTo(xx, yy0); ctx.lineTo(xx + 0.2, yy0 + (yy1 - yy0) * len);
      }
      /* セイルのふちからも */
      var ed = S.sailEdges(S.SAIL.top - 0.3);
      for (uu = ed[0] + 0.4; uu < ed[1] - 0.2; uu += 0.9) {
        var fl2 = Math.sin(uu * 5.1 + t * 8);
        if (fl2 < 0.2 - F.sheet * 0.7) continue;
        S.toWorld(uu, S.SAIL.top, wp); var xa = cam.px(wp.X, Z), ya = cam.py(wp.Y, Z);
        S.toWorld(uu, S.DECK + (S.SAIL.top - S.DECK) * (0.2 + 0.5 * (0.5 + 0.5 * fl2)), wp); var yb = cam.py(wp.Y, Z), xb = cam.px(wp.X, Z);
        ctx.moveTo(xa, ya); ctx.lineTo(xb, yb);
      }
      ctx.globalAlpha = 0.28 * F.sheet;
      ctx.stroke();
    }
    /* 喫水線の白い波（船体が水を押しのける所）：とぎれとぎれの泡の線を2本、ゆっくり流す */
    if (F.wash > 0.01 && S.clipPts.length) {
      var bx0 = cam.px(S.toWorld(2.5, 0, wp).X, Z), bx1 = cam.px(S.toWorld(70, 0, wp).X, Z);
      var rx0 = cam.px(S.toWorld(74.5, 0, wp).X, Z), rx1 = cam.px(S.toWorld(82, 0, wp).X, Z);
      var P = S.clipPts;
      ctx.strokeStyle = U.css(colFoam); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (var ps = 0; ps < 2; ps++) {
        ctx.beginPath();
        var on = false;
        for (k = 0; k < P.length; k += 2) {
          var x2 = P[k], inside = (x2 > bx0 && x2 < bx1) || (x2 > rx0 && x2 < rx1);
          if (!inside) { on = false; continue; }
          var yy2 = P[k + 1] - (ps ? 0.2 : 0.05) * sc;
          if (!on) { ctx.moveTo(x2, yy2); on = true; } else ctx.lineTo(x2, yy2);
        }
        ctx.setLineDash(ps ? [0.6 * sc, 1.7 * sc, 2.2 * sc, 0.9 * sc] : [2.5 * sc, 0.8 * sc, 1.1 * sc, 1.3 * sc]);
        ctx.lineDashOffset = (ps ? -1 : 1) * t * 0.9 * sc;
        ctx.lineWidth = Math.max(1, (ps ? 0.28 : 0.42) * sc);
        ctx.globalAlpha = F.wash * (ps ? 0.45 : 0.65);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  /* ---------- 虹（いちばん上手に浮上したときの、しぶきの霧にかかる虹） ---------- */
  var RB = [[255, 70, 60], [255, 150, 40], [255, 230, 60], [90, 210, 90], [70, 150, 255], [90, 90, 220], [160, 90, 210]];
  F.drawRainbow = function (ctx) {
    if (F.rainbow < 0.01) return;
    var Z = F.rbZ, sc = cam.f / Z, x = cam.px(F.rbX, Z), yc = cam.py(-14, Z), yw = cam.py(0, Z);
    var R = 46 * sc, bw = 0.9 * sc;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, cam.W, yw); ctx.clip();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineWidth = bw * 1.15;
    for (var k = 0; k < RB.length; k++) {
      var c = RB[k], rr = R - k * bw;
      var gr = ctx.createLinearGradient(x - rr, 0, x + rr, 0);
      var a = 0.34 * F.rainbow;
      gr.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      gr.addColorStop(0.22, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')');
      gr.addColorStop(0.78, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      ctx.strokeStyle = gr;
      ctx.beginPath(); ctx.arc(x, yc, rr, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke();
    }
    ctx.restore();
  };

  /* ---------- きらきら（海をなでた所・直したとき） ---------- */
  var glints = [];
  F.glint = function (x, y, s, col) {
    if (glints.length >= 90) glints.shift();
    glints.push({ x: x, y: y, s: s || 5 + rnd() * 6, age: 0, life: 0.5 + rnd() * 0.5, col: col || '255,255,240', rot: rnd() * 0.8 });
  };
  function updateGlints(dt) {
    for (var k = glints.length - 1; k >= 0; k--) { glints[k].age += dt; glints[k].y -= 6 * dt; if (glints[k].age > glints[k].life) glints.splice(k, 1); }
  }
  F.drawGlints = function (ctx) {
    if (!glints.length) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (var k = 0; k < glints.length; k++) {
      var q = glints[k], u = q.age / q.life, a = Math.sin(Math.PI * u), s = q.s * (0.6 + 0.6 * a);
      ctx.strokeStyle = 'rgba(' + q.col + ',' + (0.85 * a).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, s * 0.16);
      var c = Math.cos(q.rot) * s, n = Math.sin(q.rot) * s;
      ctx.beginPath(); ctx.moveTo(q.x - c, q.y - n); ctx.lineTo(q.x + c, q.y + n);
      ctx.moveTo(q.x + n * 0.7, q.y - c * 0.7); ctx.lineTo(q.x - n * 0.7, q.y + c * 0.7); ctx.stroke();
    }
    ctx.restore();
  };
  F.updateMore = function (dt) {
    updateGlints(dt);
    if (F.rainbow > 0) F.rainbow = Math.max(0, F.rainbow - dt / 11);
  };

  F.count = function () { return drops.length + blobs.length + mists.length + foams.length + bubbles.length + bursts.length; };
  F.clear = function () { drops.length = 0; blobs.length = 0; mists.length = 0; foams.length = 0; bubbles.length = 0; bursts.length = 0; glints.length = 0; F.rainbow = 0; };
})(window);
