/* 飛行機の離陸 — 小道具（荷物のカート・けん引車・荷物・けむり・きらきら）と、画面の手前のもの
   （デッキの吹き流し＝風をかえる所、風のすじ、霧雨、さわってねの合図） */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, V = AP.view, cam = AP.cam, SK = AP.sky, PL = AP.plane;
  var D = U.DEG, PI = Math.PI, TAU = U.TAU;
  var PR = AP.props = {};
  var pr = {}, pr2 = {}, poly = [], tp = [0, 0, 0];

  /* ---------- 箱（車のからだ）：見える面だけ、光の向きで色をつける ---------- */
  var cn = [];
  for (var ci = 0; ci < 8; ci++) cn.push([0, 0, 0]);
  var FACES = [[4, 5, 7, 6, 0, 1, 0], [1, 3, 7, 5, 1, 0, 0], [0, 4, 6, 2, -1, 0, 0], [2, 6, 7, 3, 0, 0, 1], [0, 1, 5, 4, 0, 0, -1]];
  /* FACES：4つの角の番号と、向き（u 前・v 上・w 右） */
  var quad4 = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  function lightCol(col, nx, ny, nz) {
    var P = SK.pal, L = SK.dir, d = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
    var k = ny > 0.5 ? 1.05 : 0.78, n = P.night;
    return U.tone([
      col[0] * (P.ambTop[0] * k + P.sun[0] * d * 1.1 + 0.07 * n),
      col[1] * (P.ambTop[1] * k + P.sun[1] * d * 1.1 + 0.06 * n),
      col[2] * (P.ambTop[2] * k + P.sun[2] * d * 1.1 + 0.05 * n)]);
  }
  function box(ctx, cx, y0, cz, hdg, ou, L, Wd, H, col) {
    var sh = Math.sin(hdg), ch = Math.cos(hdg), i;
    for (i = 0; i < 8; i++) {
      var u = ou + ((i & 1) ? L / 2 : -L / 2), v = y0 + ((i & 4) ? H : 0), w = (i & 2) ? Wd / 2 : -Wd / 2;
      cn[i][0] = cx + sh * u + ch * w; cn[i][1] = v; cn[i][2] = cz + ch * u - sh * w;
    }
    var mx = cx + sh * ou, mz = cz + ch * ou;
    for (var f = 0; f < 5; f++) {
      var F = FACES[f], nu = F[4], nv = F[5], nw = F[6];
      var nx = sh * nu + ch * nw, ny = nv, nz = ch * nu - sh * nw;
      /* 面の中心からカメラへ */
      var fx = mx + (sh * nu * L / 2 + ch * nw * Wd / 2), fy = y0 + H / 2 + nv * H / 2, fz = mz + (ch * nu * L / 2 - sh * nw * Wd / 2);
      if (nx * (cam.x - fx) + ny * (cam.y - fy) + nz * (cam.z - fz) <= 0) continue;
      for (i = 0; i < 4; i++) quad4[i] = cn[F[i]];
      if (V.projPoly(quad4, poly) < 3) continue;
      ctx.fillStyle = U.css(lightCol(col, nx, ny, nz));
      V.path(ctx, poly); ctx.fill();
    }
  }
  PR.box = box;

  /* ---------- 荷物（大きめのおもちゃのようなスーツケース） ---------- */
  function bag(ctx, x, y, z, col, rot, a) {
    cam.proj(x, y, z, pr);
    if (pr.s <= 0) return;
    var w = PR.BAGW * pr.s, h = PR.BAGH * pr.s;
    if (a === undefined) a = 1;
    var c = lightCol(col, 0, 0.3, -1), n = SK.pal.night;
    c = U.tone(U.mix3(c, col, 0.25 + 0.25 * n));
    if (w < 3) { ctx.globalAlpha = a; ctx.fillStyle = U.css(c); ctx.fillRect(pr.x - 1.2, pr.y - 1, 2.4, 2); ctx.globalAlpha = 1; return; }
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(pr.x, pr.y); ctx.rotate(rot || 0);
    var r = Math.min(w, h) * 0.22;
    ctx.fillStyle = U.css(c);
    ctx.beginPath();
    ctx.moveTo(-w / 2 + r, -h / 2); ctx.lineTo(w / 2 - r, -h / 2); ctx.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    ctx.lineTo(w / 2, h / 2 - r); ctx.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    ctx.lineTo(-w / 2 + r, h / 2); ctx.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    ctx.lineTo(-w / 2, -h / 2 + r); ctx.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    ctx.fill();
    /* 帯と取っ手 */
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-w / 2, -h * 0.08, w, h * 0.16);
    if (w > 8) {
      ctx.strokeStyle = U.css(U.scale3(c, 0.55)); ctx.lineWidth = Math.max(1, w * 0.07);
      ctx.beginPath(); ctx.moveTo(-w * 0.18, -h / 2); ctx.lineTo(-w * 0.18, -h * 0.72); ctx.lineTo(w * 0.18, -h * 0.72); ctx.lineTo(w * 0.18, -h / 2); ctx.stroke();
    }
    ctx.restore();
  }
  PR.bag = bag;

  /* 荷物のカート（小さなトラクターと、荷台） */
  var CART = [0.36, 0.38, 0.42], TUGC = [0.98, 0.74, 0.16], DARK = [0.12, 0.12, 0.13];
  PR.BAGW = 2.4; PR.BAGH = 1.7;
  PR.drawCart = function (ctx, G) {
    var c = G.cart;
    if (!c || c.vis < 0.02) return;
    ctx.globalAlpha = c.vis;
    var bounce = c.moving ? Math.sin(G.t * 23) * 0.04 : 0;
    /* 車輪 */
    box(ctx, c.x, 0, c.z, c.hdg, -3.1, 1.2, 4.3, 0.95, DARK);
    box(ctx, c.x, 0, c.z, c.hdg, 3.1, 1.2, 4.3, 0.95, DARK);
    box(ctx, c.x, 0.95 + bounce, c.z, c.hdg, 0, 8.8, 4.2, 0.45, CART);
    /* 前の小さなトラクター */
    box(ctx, c.x, 0, c.z, c.hdg, 7.6, 1.2, 3.6, 0.9, DARK);
    box(ctx, c.x, 0.4, c.z, c.hdg, 7.6, 3.6, 3.2, 1.6, TUGC);
    box(ctx, c.x, 2.0, c.z, c.hdg, 6.9, 2.0, 2.9, 1.4, U.scale3(TUGC, 0.85));
    ctx.globalAlpha = 1;
    /* 荷台の荷物 */
    var s = [0, 0, 0];
    for (var i = 0; i < G.cartN; i++) {
      G.cartSlot(i, s);
      bag(ctx, s[0], s[1] + bounce, s[2], G.cartCols[i] || [0.8, 0.3, 0.2], 0, c.vis);
    }
  };
  /* けん引車（草の上から引きもどす） */
  PR.drawTug = function (ctx, G) {
    var t = G.tug;
    if (!t || t.vis < 0.02) return;
    var jit = G.spin > 0 ? Math.sin(G.t * 60) * 0.15 : 0;
    ctx.globalAlpha = t.vis;
    /* 機体の前脚へのびる棒 */
    if (G.phase === 'stuck' && t.mode === 'stay') {
      PL.axes(); PL.toWorld(27.6, 0.7, 0, tp);
      var sh = Math.sin(t.hdg), ch = Math.cos(t.hdg);
      cam.proj(t.x - sh * 2.6, 0.8, t.z - ch * 2.6, pr); cam.proj(tp[0], tp[1], tp[2], pr2);
      if (pr.s > 0 && pr2.s > 0) {
        ctx.strokeStyle = U.css(lightCol([0.3, 0.3, 0.32], 0, 1, 0)); ctx.lineWidth = Math.max(1, 0.25 * pr.s);
        ctx.beginPath(); ctx.moveTo(pr.x, pr.y); ctx.lineTo(pr2.x, pr2.y); ctx.stroke();
      }
    }
    box(ctx, t.x + jit, 0, t.z, t.hdg, 0, 5.2, 3.0, 0.8, DARK);
    box(ctx, t.x + jit, 0.5, t.z, t.hdg, 0, 5.6, 2.8, 1.1, TUGC);
    box(ctx, t.x + jit, 1.6, t.z, t.hdg, 0.9, 1.8, 2.4, 1.2, U.scale3(TUGC, 0.85));
    /* 黄色い回転灯 */
    cam.proj(t.x, 3.0, t.z, pr);
    if (pr.s > 0 && AP.world.tint) {
      var ph = (G.t * 1.6) % 1, a = ph < 0.5 ? 1 - ph * 2 : 0, sz = Math.max(3, 1.6 * pr.s);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = t.vis * (0.3 + 0.7 * a);
      ctx.drawImage(AP.world.tint.amber, pr.x - sz, pr.y - sz, sz * 2, sz * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  };
  PR.drawBags = function (ctx, G) {
    for (var i = 0; i < G.bags.length; i++) {
      var b = G.bags[i], hop = b.hop > 0 ? Math.sin(b.hop / 0.45 * PI) * 1.2 : 0;
      bag(ctx, b.x, b.y + hop, b.z, b.col, b.rot, 1);
    }
  };

  /* ---------- けむり（やわらかな まるいもや） ---------- */
  var puffSpr = {};
  var PCOL = { white: [1, 1, 1], steam: [0.93, 0.96, 1], dust: [0.74, 0.64, 0.5], grass: [0.5, 0.68, 0.34], rev: [0.86, 0.9, 0.97] };
  function makePuff(col) {
    var c = document.createElement('canvas'), n = 48; c.width = c.height = n;
    var x = c.getContext('2d'), gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    var cs = function (a) { return U.css(col, a); };
    gr.addColorStop(0, cs(0.85)); gr.addColorStop(0.45, cs(0.55)); gr.addColorStop(0.8, cs(0.15)); gr.addColorStop(1, cs(0));
    x.fillStyle = gr; x.fillRect(0, 0, n, n);
    return c;
  }
  PR.drawFx = function (ctx, G) {
    var n = SK.pal.night, lk = 0.45 + 0.55 * (1 - n), i;
    for (i = 0; i < G.fx.length; i++) {
      var f = G.fx[i];
      cam.proj(f.x, f.y, f.z, pr);
      if (pr.s <= 0) continue;
      var sz = Math.max(1.5, f.r * pr.s);
      if (pr.x < -sz || pr.x > cam.W + sz || pr.y < -sz || pr.y > cam.H + sz) continue;
      var k = f.t / f.life, a = f.a * Math.pow(1 - k, 1.3) * Math.min(1, f.t * 6) * lk;
      if (a < 0.01) continue;
      var spr = puffSpr[f.c] || (puffSpr[f.c] = makePuff(PCOL[f.c] || PCOL.white));
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(spr, pr.x - sz, pr.y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;
    /* きらきら（金色の小さな星） */
    if (!G.sparks.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgb(255,226,140)';
    for (i = 0; i < G.sparks.length; i++) {
      var s = G.sparks[i];
      cam.proj(s.x, s.y, s.z, pr);
      if (pr.s <= 0) continue;
      var kk = s.t / s.life, r = (3 + 6 * s.s) * Math.sin(PI * kk);
      if (r < 0.5) continue;
      ctx.globalAlpha = 0.85 * Math.sin(PI * kk);
      ctx.lineWidth = Math.max(1, r * 0.22);
      ctx.beginPath(); ctx.moveTo(pr.x - r, pr.y); ctx.lineTo(pr.x + r, pr.y); ctx.moveTo(pr.x, pr.y - r); ctx.lineTo(pr.x, pr.y + r); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  /* ---------- 風のすじ（空を流れる、うすい線） ---------- */
  PR.drawWind = function (ctx, t, windV, gust) {
    var a0 = U.sat(Math.abs(windV) / 14) * 0.6 + gust * 0.5;
    if (a0 < 0.03) return;
    var sg = windV < 0 ? -1 : 1, hz = cam.horizonY(), top = 0, bot = Math.min(cam.H, hz - 10);
    if (bot - top < 40) return;
    var n = Math.round(4 + 10 * U.sat(Math.abs(windV) / 14) + 8 * gust), spd = 0.08 + 0.02 * Math.abs(windV) + 0.15 * gust;
    var nt = SK.pal.night;
    ctx.lineCap = 'round';
    ctx.strokeStyle = nt > 0.5 ? 'rgb(200,210,235)' : 'rgb(255,252,245)';
    for (var i = 0; i < n; i++) {
      var r1 = (Math.sin(i * 91.7) * 43758.5) % 1, r2 = (Math.sin(i * 37.3 + 1) * 24634.6) % 1;
      r1 = Math.abs(r1); r2 = Math.abs(r2);
      var ph = (t * spd * (0.7 + 0.6 * r2) + r1) % 1;
      var x = sg > 0 ? -200 + ph * (cam.W + 400) : cam.W + 200 - ph * (cam.W + 400);
      var y = top + 30 + r2 * (bot - top - 60), len = 50 + 110 * r1;
      ctx.globalAlpha = Math.min(0.32, a0 * 0.35) * Math.sin(PI * ph) * (1 - nt * 0.4);
      ctx.lineWidth = 1.2 + r1;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - sg * len * 0.5, y - 6 * Math.sin(t * 2 + i), x - sg * len, y + 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  /* ---------- 霧雨（雨雲が真上を通るとき） ---------- */
  PR.drawDrizzle = function (ctx, t, k, windV) {
    if (k < 0.02) return;
    var n = Math.round(80 * k), sl = U.clamp(windV / 20, -0.5, 0.6);
    ctx.strokeStyle = 'rgba(225,232,245,' + (0.28 * k).toFixed(3) + ')';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var r1 = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1), r2 = Math.abs((Math.sin(i * 78.233) * 12345.678) % 1);
      var ph = (t * (1.4 + r2) + r1) % 1, x = r1 * (cam.W + 100) - 50 + sl * ph * 120, y = ph * (cam.H + 60) - 30, len = 14 + 14 * r2;
      ctx.moveTo(x, y); ctx.lineTo(x + sl * len, y + len);
    }
    ctx.stroke();
  };

  /* ---------- デッキの吹き流し（画面の左下）：さわると風が変わる ---------- */
  var sockP = { x: 0, y: 0, S: 1, cx: 0, cy: 0 };
  function sockGeom() {
    var S = Math.min(cam.W, cam.H);
    sockP.S = S; sockP.x = Math.max(44, cam.W * 0.04) + S * 0.11; sockP.y = cam.H - S * 0.22;
    return sockP;
  }
  PR.sockHit = function (x, y) {
    var p = sockGeom(), S = p.S;
    if (Math.abs(x - p.cx) < S * 0.12 && Math.abs(y - p.cy) < S * 0.09) return true;
    return Math.abs(x - p.x) < Math.max(28, S * 0.035) && y > p.y - 10 && y < cam.H;
  };
  PR.drawDeckSock = function (ctx, t, windV, gust, hint) {
    var p = sockGeom(), S = p.S, P = SK.pal, n = P.night;
    var k = U.sat(Math.abs(windV) / 12), sg = windV < -0.5 ? -1 : 1;
    var lit = U.add3(U.scale3(P.ambTop, 0.9), U.scale3(P.sun, 0.5));
    lit = U.add3(lit, [0.25 * n, 0.22 * n, 0.18 * n]);   /* 夜は、デッキの明かりに照らされる */
    /* 柱 */
    ctx.strokeStyle = U.css(U.tone(U.mul3([0.62, 0.64, 0.68], lit)));
    ctx.lineWidth = Math.max(3, S * 0.008); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x, cam.H + 4); ctx.lineTo(p.x, p.y); ctx.stroke();
    /* 吹き流し：風が強いほど横に、ないと下へたれる */
    var L = S * 0.14, w0 = S * 0.042, w1 = S * 0.02;
    var wob = (Math.sin(t * 2.6) * 0.06 + Math.sin(t * 6.3) * 0.03) * (0.6 + 1.6 * gust + 0.8 * k);
    var aDir = sg > 0 ? 0 : PI, aDown = PI / 2;
    var base = U.lerp(aDown, aDir, Math.pow(k, 0.6));
    if (sg < 0 && k > 0.05) base = U.lerp(aDown, PI, Math.pow(k, 0.6));
    var segs = 5, px = p.x, py = p.y, ang = base, pts = [];
    pts.push([px, py, w0]);
    for (var i = 1; i <= segs; i++) {
      var u = i / segs;
      ang += (wob * (0.5 + u) + (1 - k) * 0.12 * (sg > 0 ? 1 : -1) * u) * (sg > 0 ? 1 : -1);
      px += Math.cos(ang) * L / segs; py += Math.sin(ang) * L / segs;
      pts.push([px, py, U.lerp(w0, w1, u) * (0.75 + 0.25 * k)]);
    }
    p.cx = (p.x + px) / 2; p.cy = (p.y + py) / 2;
    for (i = 0; i < segs; i++) {
      var a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dl = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / dl, ny = dx / dl;
      var col = i % 2 ? [0.96, 0.96, 0.95] : [1.0, 0.42, 0.12];
      ctx.fillStyle = U.css(U.tone(U.mul3(col, lit)));
      ctx.beginPath();
      ctx.moveTo(a[0] + nx * a[2] / 2, a[1] + ny * a[2] / 2); ctx.lineTo(b[0] + nx * b[2] / 2, b[1] + ny * b[2] / 2);
      ctx.lineTo(b[0] - nx * b[2] / 2, b[1] - ny * b[2] / 2); ctx.lineTo(a[0] - nx * a[2] / 2, a[1] - ny * a[2] / 2);
      ctx.closePath(); ctx.fill();
    }
    /* 輪っか */
    ctx.strokeStyle = U.css(U.tone(U.mul3([0.5, 0.52, 0.56], lit))); ctx.lineWidth = Math.max(2, S * 0.005);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, w0 * 0.2, w0 * 0.5, 0, 0, TAU); ctx.stroke();
    /* 夜：柱の上の小さな赤い灯 */
    if (n > 0.2 && AP.world.tint) {
      var sz = S * 0.018;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8 * n * (0.75 + 0.25 * Math.sin(t * 2));
      ctx.drawImage(AP.world.tint.red, p.x - sz, p.y - S * 0.012 - sz, sz * 2, sz * 2);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    if (hint > 0) PR.ring(ctx, p.cx, p.cy, S * 0.1, hint, t);
  };

  /* ---------- 合図の輪（さわってね） ---------- */
  PR.ring = function (ctx, x, y, r, a, t, col) {
    for (var i = 0; i < 2; i++) {
      var u = ((t * 0.6 + i * 0.5) % 1);
      ctx.strokeStyle = (col || 'rgba(255,255,255,') + (0.34 * a * (1 - u)).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, r * (0.85 + u * 0.5), 0, TAU); ctx.stroke();
    }
  };
  /* 「いま！」：機首の上の、上向きの山の形と金色の輪 */
  PR.cue = function (ctx, x, y, r, t, k) {
    var pulse = 0.5 + 0.5 * Math.sin(t * 14);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,224,120,' + (0.6 * k * (0.6 + 0.4 * pulse)).toFixed(3) + ')';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y, r * (1 + 0.08 * pulse), 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgb(255,226,130)'; ctx.lineWidth = 7;
    for (var i = 0; i < 2; i++) {
      var yy = y - r - 18 - i * 24 - pulse * 8, ww = 26;
      ctx.globalAlpha = k * (0.95 - i * 0.35);
      ctx.beginPath(); ctx.moveTo(x - ww, yy + ww * 0.6); ctx.lineTo(x, yy); ctx.lineTo(x + ww, yy + ww * 0.6); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  /* 管制塔：さわると窓が赤く光る（とまれ） */
  PR.towerFlash = function (ctx, k, t) {
    if (k <= 0) return;
    var T = AP.world.tower;
    cam.proj(T.x, T.h + 3.5, T.z - 2, pr);
    if (pr.s <= 0 || !AP.world.tint) return;
    var sz = Math.max(14, 16 * pr.s), a = U.sat(k) * (Math.sin(t * 18) > 0 ? 1 : 0.4);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
    ctx.drawImage(AP.world.tint.red, pr.x - sz, pr.y - sz, sz * 2, sz * 2);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  };
})(window);
