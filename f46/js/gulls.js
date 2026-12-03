/* 大型フェリーの出港 — 手前のくい（杭）とカモメ */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, cam = FE.cam, SH = FE.ship, TAU = U.TAU;
  var GU = FE.gulls = { list: [] };
  /* 手前の水に立つくい（上にカモメがとまる） */
  var POSTS = [[-31, 57, 3.2, 0.36], [-23.5, 60, 2.6, 0.34], [-15, 63.5, 3.0, 0.36]];
  GU.POSTS = POSTS;

  GU.init = function () { GU.reset(); };
  GU.reset = function () {
    GU.list.length = 0;
    var r = U.rng(31);
    for (var i = 0; i < POSTS.length; i++) {
      var p = POSTS[i];
      GU.list.push({ x: p[0], y: p[2] + 0.02, z: p[1], vx: 0, vy: 0, vz: 0, st: 'perch', ph: r() * TAU, face: i % 2 ? 1 : -1, t: 0, cx: 0, cz: 0, cr: 0, ang: 0, alt: 0, wob: r() * 9 });
    }
    for (i = 0; i < 5; i++) {
      var cx = U.lerp(-60, 40, r()), cz = U.lerp(40, 120, r());
      GU.list.push({ x: cx, y: 10, z: cz, vx: 0, vy: 0, vz: 0, st: 'fly', ph: r() * TAU, face: 1, t: 0, cx: cx, cz: cz, cr: 12 + r() * 22, ang: r() * TAU, alt: 6 + r() * 14, dir: r() < 0.5 ? 1 : -1, wob: r() * 9, spd: 0.3 + r() * 0.2 });
    }
  };
  /* 汽笛でとまっていたカモメが飛び立つ */
  GU.scare = function () {
    for (var i = 0; i < GU.list.length; i++) {
      var b = GU.list[i];
      if (b.st !== 'perch') continue;
      b.st = 'takeoff'; b.t = -i * 0.25; b.cx = b.x + U.rand(-30, 30); b.cz = b.z + U.rand(30, 70); b.cr = 15 + Math.random() * 15; b.ang = Math.random() * TAU; b.alt = 10 + Math.random() * 14; b.dir = Math.random() < 0.5 ? 1 : -1; b.spd = 0.3 + Math.random() * 0.15;
    }
  };
  /* 何羽かは船を追いかける */
  GU.follow = function () {
    var n = 0;
    for (var i = 0; i < GU.list.length && n < 3; i++) { var b = GU.list[i]; if (b.st === 'fly' && i % 2 === 0) { b.st = 'follow'; b.fo = n * 11 + 6; n++; } }
  };
  GU.tapAt = function (sx, sy) {
    var P = {}, hit = false;
    for (var i = 0; i < GU.list.length; i++) {
      var b = GU.list[i];
      cam.proj(b.x, b.y, b.z, P); if (P.z < 2) continue;
      var r = Math.max(26, 1.2 * P.s);
      if (Math.hypot(P.x - sx, P.y - sy) < r) {
        if (b.st === 'perch') { GU.scareOne(b); } else { b.vy += 4; b.flap = 1.5; }
        hit = true;
      }
    }
    return hit;
  };
  GU.scareOne = function (b) { b.st = 'takeoff'; b.t = 0; b.cx = b.x + U.rand(-30, 30); b.cz = b.z + U.rand(30, 70); b.cr = 15 + Math.random() * 15; b.ang = Math.random() * TAU; b.alt = 10 + Math.random() * 14; b.dir = 1; b.spd = 0.35; };

  var T = {};
  GU.update = function (dt) {
    for (var i = 0; i < GU.list.length; i++) {
      var b = GU.list[i];
      b.t += dt; b.ph += dt * (b.flap > 0 ? 15 : 9);
      if (b.flap > 0) b.flap -= dt;
      if (b.st === 'perch') { b.ph = 0; continue; }
      var tx, ty, tz;
      if (b.st === 'takeoff') {
        if (b.t < 0) continue;
        b.flap = 0.5;
        tx = b.x + (b.cx - b.x) * 0.3; tz = b.z + (b.cz - b.z) * 0.3; ty = b.y + 6;
        if (b.t > 2.2) b.st = 'fly';
      } else if (b.st === 'follow') {
        SH.local(-110 - b.fo, (b.fo % 2 ? 1 : -1) * 18, 0, T);
        tx = T.x + Math.sin(b.t * 0.7 + b.wob) * 12; tz = T.z + Math.cos(b.t * 0.5 + b.wob) * 12; ty = 14 + Math.sin(b.t * 0.9) * 4;
      } else {
        b.ang += dt * b.spd * b.dir;
        tx = b.cx + Math.cos(b.ang) * b.cr; tz = b.cz + Math.sin(b.ang) * b.cr * 0.7; ty = b.alt + Math.sin(b.t * 0.6 + b.wob) * 3;
      }
      var k = b.st === 'follow' ? 0.9 : 1.5;
      var ax = (tx - b.x) * k - b.vx * 1.2, ay = (ty - b.y) * k - b.vy * 1.4, az = (tz - b.z) * k - b.vz * 1.2;
      b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
      var sp = Math.hypot(b.vx, b.vz), mx = b.st === 'follow' ? 22 : 11;
      if (sp > mx) { b.vx *= mx / sp; b.vz *= mx / sp; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y < 2) { b.y = 2; b.vy = Math.abs(b.vy); }
      /* 羽ばたき：のぼる時は羽ばたき、それ以外はときどき滑空 */
      b.glide = (b.vy < 0.5 && Math.sin(b.t * 0.45 + b.wob) > -0.2 && !(b.flap > 0)) ? 1 : 0;
    }
  };

  var P = {}, Q = {};
  function post(ctx, p, mirror) {
    cam.proj(p[0], p[2], p[1], P); cam.proj(p[0], 0, p[1], Q);
    if (P.z < 2) return;
    var w = p[3] * 2 * P.s, e = FE.sky.env;
    var c1 = [0, 0, 0], c2 = [0, 0, 0];
    FE.shade([120, 100, 80], -0.7, 0, -0.7, c1); FE.shade([120, 100, 80], 0.7, 0, -0.7, c2);
    var gr = ctx.createLinearGradient(P.x - w / 2, 0, P.x + w / 2, 0);
    gr.addColorStop(0, U.rgb(c1)); gr.addColorStop(1, U.rgb(c2));
    ctx.fillStyle = gr;
    ctx.fillRect(P.x - w / 2, Math.min(P.y, Q.y), w, Math.abs(Q.y - P.y));
    if (!mirror) {
      /* 上の切り口と、水ぎわの濃い色 */
      ctx.fillStyle = U.rgb(U.mix(c1, [255, 255, 255], 0.2));
      ctx.beginPath(); ctx.ellipse(P.x, P.y, w / 2, w * 0.18, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(30,40,30,0.5)';
      ctx.fillRect(P.x - w / 2, Q.y - 0.5 * P.s, w, 0.5 * P.s);
    }
  }
  GU.drawPosts = function (ctx) { for (var i = 0; i < POSTS.length; i++) post(ctx, POSTS[i], cam.mirror); };

  function bird(ctx, b) {
    cam.proj(b.x, b.y, b.z, P); if (P.z < 2) return;
    var s = P.s, e = FE.sky.env;
    if (s < 0.8) return;
    var x = P.x, y = P.y;
    var sil = U.smooth(0.95, 1.15, e.S);
    var white = U.mix([250, 250, 250], [60, 50, 60], sil), gray = U.mix([168, 176, 188], [50, 44, 54], sil);
    var bc = [0, 0, 0]; FE.shade(white, 0, 0.4, -0.9, bc);
    if (b.st === 'perch') {
      /* とまっている：横向きの体 */
      var f = b.face;
      ctx.fillStyle = U.rgb(bc);
      ctx.beginPath(); ctx.ellipse(x, y - 0.2 * s, 0.24 * s, 0.11 * s, -0.15 * f, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 0.2 * s * f, y - 0.33 * s, 0.075 * s, 0, TAU); ctx.fill();
      ctx.fillStyle = U.rgb(gray);
      ctx.beginPath(); ctx.ellipse(x - 0.05 * s * f, y - 0.24 * s, 0.2 * s, 0.07 * s, -0.2 * f, 0, TAU); ctx.fill();
      ctx.fillStyle = '#20242a';
      ctx.beginPath(); ctx.moveTo(x - 0.15 * s * f, y - 0.24 * s); ctx.lineTo(x - 0.36 * s * f, y - 0.2 * s); ctx.lineTo(x - 0.15 * s * f, y - 0.18 * s); ctx.fill();
      ctx.fillStyle = '#e8b830';
      ctx.fillRect(x + 0.26 * s * f - (f < 0 ? 0.08 * s : 0), y - 0.34 * s, 0.08 * s, 0.025 * s + 0.5);
      return;
    }
    /* 飛んでいる：M の形。羽ばたきで翼の先が上下する */
    var fl = b.glide ? Math.sin(b.t * 2) * 0.05 + 0.12 : Math.sin(b.ph) * 0.55;
    var span = 0.68 * s, lw = Math.max(1, 0.11 * s);
    var ex = span, ey = -fl * span, mx = span * 0.45, my = -fl * span * 0.4 - 0.08 * s;
    ctx.strokeStyle = U.rgb(gray); ctx.lineWidth = lw * 1.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x - ex, y + ey); ctx.lineTo(x - mx, y + my); ctx.lineTo(x, y);
    ctx.lineTo(x + mx, y + my); ctx.lineTo(x + ex, y + ey);
    ctx.stroke();
    /* 翼の先の黒 */
    ctx.strokeStyle = '#1c1e24'; ctx.lineWidth = lw * 1.2;
    ctx.beginPath();
    ctx.moveTo(x - ex, y + ey); ctx.lineTo(x - ex + (ex - mx) * 0.3, y + ey + (my - ey) * 0.3);
    ctx.moveTo(x + ex, y + ey); ctx.lineTo(x + ex - (ex - mx) * 0.3, y + ey + (my - ey) * 0.3);
    ctx.stroke();
    ctx.fillStyle = U.rgb(bc);
    ctx.beginPath(); ctx.ellipse(x, y + 0.02 * s, 0.1 * s, 0.07 * s, 0, 0, TAU); ctx.fill();
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  }
  GU.draw = function (ctx) {
    GU.drawPosts(ctx);
    /* 遠いものから */
    var L = GU.list.slice().sort(function (a, b) { return (b.x * b.x + b.z * b.z) - (a.x * a.x + a.z * a.z); });
    for (var i = 0; i < L.length; i++) bird(ctx, L[i]);
  };
})(window);
