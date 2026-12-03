/* メリーゴーラウンド — 夕方の遊園地（空・雲・星・観覧車・コースター・木々・広場・街灯・さく） */
(function (g) {
  'use strict';
  var MG = g.MG, U = MG.U, V = MG.view, cam = MG.cam, GL = MG.glow;
  var SC = MG.scene = {};
  var P = { x: 0, y: 0, d: 0, s: 0 }, P2 = { x: 0, y: 0, d: 0, s: 0 };

  /* 空の色：dusk 0（日が沈んだすぐあと）→ 1（夜）。[高さの角度(度), 色] */
  var SKY = [
    [0, [[0, [1.0, 0.7, 0.47]], [3, [0.98, 0.6, 0.47]], [9, [0.78, 0.47, 0.55]], [20, [0.45, 0.36, 0.6]], [45, [0.22, 0.24, 0.48]], [80, [0.13, 0.15, 0.36]]]],
    [0.5, [[0, [0.72, 0.45, 0.45]], [3, [0.6, 0.38, 0.46]], [9, [0.4, 0.29, 0.47]], [20, [0.24, 0.2, 0.42]], [45, [0.12, 0.13, 0.31]], [80, [0.07, 0.08, 0.22]]]],
    [1, [[0, [0.22, 0.17, 0.3]], [3, [0.18, 0.15, 0.29]], [9, [0.12, 0.11, 0.25]], [20, [0.07, 0.08, 0.2]], [45, [0.04, 0.05, 0.14]], [80, [0.02, 0.03, 0.09]]]]
  ];
  function skyAt(dusk, i) {
    var a, b, t;
    if (dusk <= 0.5) { a = SKY[0][1]; b = SKY[1][1]; t = dusk / 0.5; } else { a = SKY[1][1]; b = SKY[2][1]; t = (dusk - 0.5) / 0.5; }
    t = U.smooth(t);
    return [a[i][0], U.mix3(a[i][1], b[i][1], t)];
  }
  SC.horizonY = function () { return cam.cy + cam.F * Math.tan(cam.pitch); };
  function elevY(deg) { return cam.cy - cam.F * Math.tan(deg * Math.PI / 180 - cam.pitch); }

  var stars = [], clouds = [], trees = null, coaster = null, coasterSup = null, rnd = U.rng(41);
  SC.init = function () {
    var r = U.rng(4141), i;
    stars.length = 0;
    for (i = 0; i < 170; i++) stars.push({ az: r.range(-1.2, 1.2), el: Math.asin(r.range(0.06, 0.98)), m: Math.pow(r(), 2.2), ph: r() * 6.28, sp: r.range(0.6, 2.2) });
    clouds = [
      { az: -0.62, el: 0.2, w: 0.42, h: 0.022, a: 0.75 }, { az: -0.35, el: 0.26, w: 0.3, h: 0.018, a: 0.6 },
      { az: 0.05, el: 0.33, w: 0.36, h: 0.02, a: 0.55 }, { az: 0.42, el: 0.23, w: 0.4, h: 0.02, a: 0.6 },
      { az: 0.7, el: 0.15, w: 0.3, h: 0.016, a: 0.55 }, { az: -0.8, el: 0.12, w: 0.26, h: 0.015, a: 0.7 },
      { az: 0.2, el: 0.12, w: 0.24, h: 0.012, a: 0.5 }
    ];
  };
  SC.resize = function () {
    /* 木々のふち（遠くの林）：丸い木と、ときどきとがった木 */
    var W = V.W, hy = SC.horizonY(), p = new Path2D(), nz = U.rng(77), i;
    var k = cam.F / 70;
    p.moveTo(-20, hy + 2);
    var x = -20;
    while (x < W + 20) {
      var w = nz.range(3.5, 8) * k, h = nz.range(5, 10.5) * k * (0.85 + 0.3 * Math.sin(x * 0.004));
      if (nz() < 0.22) {
        /* とがった木 */
        var cw = w * 0.6;
        p.lineTo(x, hy - h * 0.25); p.lineTo(x + cw * 0.5, hy - h * 1.15); p.lineTo(x + cw, hy - h * 0.25);
        x += cw * 0.8;
      } else {
        var r = w / 2, cy = hy - h + r;
        p.lineTo(x, cy + r * 0.15);
        p.arc(x + r, cy, r, Math.PI, 0, false);
        x += w * nz.range(0.55, 0.8);
      }
    }
    p.lineTo(W + 20, hy + 2); p.closePath();
    trees = p;
    /* ジェットコースター（右の奥）：線路と、たての支柱 */
    var c = new Path2D(), pts = [], x0 = 17, x1 = 62, zc = -70, j;
    for (j = 0; j <= 90; j++) {
      var u = j / 90, X = U.lerp(x0, x1, u);
      var Y = 2 + 17 * U.sstep(0.0, 0.2, u) * (1 - U.sstep(0.22, 0.36, u)) + 9 * Math.pow(Math.max(0, Math.sin((u - 0.36) / 0.64 * Math.PI * 2.5)), 1.3) * (1 - 0.5 * u);
      cam.proj(X, Y, zc, P); pts.push([P.x, P.y, X, Y]);
    }
    for (j = 0; j < pts.length; j++) { if (j === 0) c.moveTo(pts[j][0], pts[j][1]); else c.lineTo(pts[j][0], pts[j][1]); }
    var sup = new Path2D();
    for (j = 0; j < pts.length; j += 3) {
      cam.proj(pts[j][2], 0, zc, P2);
      sup.moveTo(pts[j][0], pts[j][1]); sup.lineTo(P2.x, P2.y);
    }
    coaster = c; coasterSup = sup;
  };

  /* ---------- 空 ---------- */
  SC.drawSky = function (ctx, dusk, t) {
    var W = V.W, H = V.H, hy = SC.horizonY();
    var top = elevY(80);
    var gr = ctx.createLinearGradient(0, hy, 0, Math.min(top, -10));
    var span = hy - Math.min(top, -10);
    for (var i = 0; i < 6; i++) {
      var s = skyAt(dusk, i), y = elevY(s[0]);
      gr.addColorStop(U.clamp((hy - y) / span, 0, 1), U.css(s[1]));
    }
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, hy + 2);
    /* 左の地平に沈んだ夕日のなごり */
    var glow = (1 - U.sstep(0.1, 0.85, dusk));
    if (glow > 0.01) {
      var R = Math.max(W, H) * 0.9, gx = W * -0.05, gy = hy;
      var g2 = ctx.createRadialGradient(gx, gy, 0, gx, gy, R);
      g2.addColorStop(0, 'rgba(255,170,90,' + (0.55 * glow).toFixed(3) + ')');
      g2.addColorStop(0.25, 'rgba(255,140,100,' + (0.25 * glow).toFixed(3) + ')');
      g2.addColorStop(0.6, 'rgba(230,110,140,' + (0.08 * glow).toFixed(3) + ')');
      g2.addColorStop(1, 'rgba(200,100,150,0)');
      ctx.fillStyle = g2; ctx.fillRect(0, 0, W, hy + 2);
    }
  };
  function dirY(az, el) {
    /* 方位 az（右が +）・高さ el の向き → 画面 */
    var x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = -Math.cos(az) * Math.cos(el);
    var d = y * cam.sp - z * cam.cp, up = y * cam.cp + z * cam.sp;
    if (d <= 0.01) return null;
    return [cam.cx + cam.F * x / d, cam.cy - cam.F * up / d];
  }
  SC.drawStars = function (ctx, dusk, t) {
    var a0 = U.sstep(0.35, 0.95, dusk);
    if (a0 < 0.01) return;
    ctx.fillStyle = '#fff';
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i], p = dirY(s.az, s.el); if (!p) continue;
      var tw = 0.7 + 0.3 * Math.sin(t * s.sp + s.ph);
      var a = a0 * (0.25 + 0.75 * s.m) * tw * U.sstep(0.05, 0.25, s.el);
      if (a < 0.03) continue;
      var r = 0.6 + 1.1 * s.m;
      ctx.globalAlpha = a; ctx.fillRect(p[0] - r * 0.5, p[1] - r * 0.5, r, r);
    }
    ctx.globalAlpha = 1;
  };
  SC.drawClouds = function (ctx, dusk) {
    var lit = 1 - U.sstep(0.05, 0.7, dusk);
    var cLit = U.mix3([0.62, 0.42, 0.55], [1.0, 0.66, 0.55], lit), cDark = U.mix3([0.1, 0.1, 0.2], [0.42, 0.3, 0.48], lit);
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i], p = dirY(c.az, c.el); if (!p) continue;
      var w = c.w * cam.F, h = c.h * cam.F * 1.6;
      ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(1, h / w);
      var gr = ctx.createRadialGradient(0, w * 0.25, 0, 0, 0, w);
      var col = U.mix3(cDark, cLit, 0.55 + 0.45 * lit);
      gr.addColorStop(0, U.css(col, c.a * (0.55 + 0.35 * lit)));
      gr.addColorStop(0.5, U.css(U.mix3(cDark, col, 0.6), c.a * 0.35));
      gr.addColorStop(1, U.css(cDark, 0));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, w, 0, U.TAU); ctx.fill();
      ctx.restore();
    }
  };

  /* ---------- サーチライト（にぎやかなとき、空をなでる光の帯） ---------- */
  var BEAMS = [[-34, 0.0, [0.75, 0.85, 1.0]], [-14, 2.1, [1.0, 0.6, 0.85]], [14, 4.2, [0.75, 0.85, 1.0]], [34, 1.3, [1.0, 0.85, 0.55]]];
  SC.drawBeams = function (ctx, k, t) {
    if (k < 0.01) return;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < BEAMS.length; i++) {
      var b = BEAMS[i], ang = Math.sin(t * 0.42 + b[1]) * 0.55 + (b[0] < 0 ? 0.15 : -0.15);
      var ox = b[0], oz = -55, L = 260;
      var dx = Math.sin(ang), dy = Math.cos(ang);
      cam.proj(ox, 0, oz, P); var x0 = P.x, y0 = P.y;
      cam.proj(ox + dx * L, dy * L, oz - 30, P2);
      var w = 0.045 * Math.hypot(P2.x - x0, P2.y - y0), nx = -(P2.y - y0), ny = P2.x - x0, nl = Math.hypot(nx, ny) || 1;
      nx = nx / nl * w; ny = ny / nl * w;
      var gr = ctx.createLinearGradient(x0, y0, P2.x, P2.y), c = b[2];
      gr.addColorStop(0, U.css(c, 0.2 * k)); gr.addColorStop(0.35, U.css(c, 0.075 * k)); gr.addColorStop(1, U.css(c, 0));
      ctx.fillStyle = gr;
      /* 外側のうすい光と、内側の芯 */
      for (var q = 0; q < 2; q++) {
        var kq = q ? 0.4 : 1;
        ctx.beginPath(); ctx.moveTo(x0 - nx * 0.04 * kq, y0 - ny * 0.04 * kq); ctx.lineTo(P2.x - nx * kq, P2.y - ny * kq);
        ctx.lineTo(P2.x + nx * kq, P2.y + ny * kq); ctx.lineTo(x0 + nx * 0.04 * kq, y0 + ny * 0.04 * kq);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  /* ---------- 遠くの観覧車・コースター・木々 ---------- */
  var FW = { x: -27, z: -58, hub: 17, R: 14.5, n: 24 };
  SC.drawFar = function (ctx, dusk, t, parkLit, party) {
    var hy = SC.horizonY(), farCol = U.mix3([0.32, 0.24, 0.38], [0.1, 0.09, 0.17], U.smooth(dusk));
    var treeCol = U.mix3([0.2, 0.14, 0.24], [0.05, 0.05, 0.1], U.smooth(dusk));
    /* 観覧車：ゆっくり回る */
    cam.proj(FW.x, FW.hub, FW.z, P);
    var hx = P.x, hyy = P.y, R = FW.R * P.s, rx = R * 0.86, i, a;
    var rot = SC.wheelA === undefined ? t * 0.035 : SC.wheelA, wb = SC.wheelBoost || 0;
    party = Math.max(party, wb); parkLit = Math.max(parkLit, wb);
    SC.wheelX = hx; SC.wheelY = hyy; SC.wheelR = R;
    ctx.strokeStyle = U.css(farCol); ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, 0.35 * P.s);
    ctx.beginPath();
    cam.proj(FW.x - 6, 0, FW.z, P2); ctx.moveTo(P2.x, P2.y); ctx.lineTo(hx, hyy);
    cam.proj(FW.x + 6, 0, FW.z, P2); ctx.lineTo(P2.x, P2.y);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, 0.22 * P.s);
    ctx.beginPath(); ctx.ellipse(hx, hyy, rx, R, 0, 0, U.TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(hx, hyy, rx * 0.93, R * 0.93, 0, 0, U.TAU);
    for (i = 0; i < FW.n; i++) {
      a = rot + i * U.TAU / FW.n;
      ctx.moveTo(hx, hyy); ctx.lineTo(hx + Math.cos(a) * rx, hyy + Math.sin(a) * R);
    }
    ctx.lineWidth = Math.max(0.7, 0.1 * P.s); ctx.stroke();
    ctx.fillStyle = U.css(farCol);
    for (i = 0; i < FW.n; i++) {
      a = rot + i * U.TAU / FW.n;
      var gx = hx + Math.cos(a) * rx, gy = hyy + Math.sin(a) * R, gw = 1.5 * P.s;
      ctx.fillRect(gx - gw * 0.5, gy, gw, gw * 1.1);
    }
    ctx.beginPath(); ctx.arc(hx, hyy, 0.9 * P.s, 0, U.TAU); ctx.fill();
    /* コースター */
    ctx.strokeStyle = U.css(U.mix3(farCol, treeCol, 0.3));
    if (coasterSup) { ctx.lineWidth = Math.max(0.6, cam.F / 70 * 0.12); ctx.stroke(coasterSup); }
    if (coaster) { ctx.lineWidth = Math.max(1, cam.F / 70 * 0.35); ctx.stroke(coaster); }
    /* 林 */
    ctx.fillStyle = U.css(treeCol);
    if (trees) ctx.fill(trees);
    /* 観覧車の明かり（暗くなると点き、にぎやかなときは色がめぐる） */
    if (parkLit > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      var n = 48, sz = Math.max(5, 1.6 * P.s);
      for (i = 0; i < n; i++) {
        a = rot + i * U.TAU / n;
        var ci = party > 0.05 ? ((i + Math.floor(t * 4)) % 5) + 1 : 1;
        var k = parkLit * (party > 0.05 ? 0.75 + 0.25 * Math.sin(i * 0.8 - t * 6) : 0.75);
        ctx.globalAlpha = U.clamp(k, 0, 1);
        ctx.drawImage(GL.bulbs[ci], hx + Math.cos(a) * rx - sz, hyy + Math.sin(a) * R - sz, sz * 2, sz * 2);
      }
      /* スポークの明かり */
      if (party > 0.02) {
        for (i = 0; i < FW.n; i += 2) {
          a = rot + i * U.TAU / FW.n;
          for (var j = 1; j < 5; j++) {
            ctx.globalAlpha = party * parkLit * 0.6;
            ctx.drawImage(GL.bulbs[(i / 2 + j) % 5 + 1], hx + Math.cos(a) * rx * j / 5 - sz * 0.7, hyy + Math.sin(a) * R * j / 5 - sz * 0.7, sz * 1.4, sz * 1.4);
          }
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  };

  /* ---------- 空と地面は、夕暮れの色が少し変わったときだけ描きなおす（重くならないように） ---------- */
  var bgc = null, bgx = null, bgDusk = -1, bgW = 0, bgH = 0;
  SC.drawBackground = function (ctx, dusk) {
    var cw = V.canvas.width, ch = V.canvas.height;
    if (!bgc || bgW !== cw || bgH !== ch) { bgc = U.canvas(cw, ch); bgx = bgc.getContext('2d', { alpha: false }); bgW = cw; bgH = ch; bgDusk = -1; }
    if (Math.abs(dusk - bgDusk) > 0.004) {
      bgx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
      SC.drawSky(bgx, dusk);
      SC.drawClouds(bgx, dusk);
      SC.drawGround(bgx, dusk);
      bgDusk = dusk;
    }
    ctx.drawImage(bgc, 0, 0, V.W, V.H);
  };
  SC.invalidate = function () { bgDusk = -1; };

  /* ---------- 広場 ---------- */
  SC.drawGround = function (ctx, dusk, lit) {
    var W = V.W, H = V.H, hy = SC.horizonY();
    var far = U.mix3([0.3, 0.22, 0.28], [0.08, 0.07, 0.11], U.smooth(dusk));
    var near = U.mix3([0.22, 0.17, 0.2], [0.06, 0.055, 0.08], U.smooth(dusk));
    var gr = ctx.createLinearGradient(0, hy, 0, H);
    gr.addColorStop(0, U.css(far)); gr.addColorStop(1, U.css(near));
    ctx.fillStyle = gr; ctx.fillRect(0, hy, W, H - hy);
    /* 石だたみの輪（回転木馬を囲む） */
    ctx.strokeStyle = U.css(U.mix3(near, [0, 0, 0], 0.35), 0.55); ctx.lineWidth = 1;
    for (var r = 8.2; r < 26; r *= 1.16) ringPath(ctx, r, 0, 64), ctx.stroke();
  };
  function ringPath(ctx, r, y, n) {
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var a = i / n * U.TAU;
      cam.proj(Math.sin(a) * r, y, Math.cos(a) * r, P);
      if (i === 0) ctx.moveTo(P.x, P.y); else ctx.lineTo(P.x, P.y);
    }
  }
  SC.ringPath = ringPath;
  /* 明かりが地面を照らす */
  SC.drawGroundGlow = function (ctx, lit, party, t) {
    if (lit < 0.01) return;
    cam.proj(0, 0, 0, P);
    var cx = P.x, cy = P.y;
    cam.proj(0, 0, 13, P2);
    var ry = (P2.y - cy), rx = 13 * cam.proj(13, 0, 0, P).s;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, Math.max(0.05, ry / rx));
    ctx.globalCompositeOperation = 'lighter';
    var gr = ctx.createRadialGradient(0, 0, rx * 0.3, 0, 0, rx);
    var a = lit * (0.3 + 0.1 * party);
    gr.addColorStop(0, 'rgba(255,170,90,' + a.toFixed(3) + ')');
    gr.addColorStop(0.5, 'rgba(255,140,70,' + (a * 0.4).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, rx, 0, U.TAU); ctx.fill();
    ctx.restore();
  };

  /* ---------- 街灯（左右の奥）：夕方から灯っている ---------- */
  var LAMPS = [[-10.2, -4.5], [10.2, -4.5]];
  SC.LAMPS = LAMPS;
  SC.drawLamps = function (ctx, dusk, lampOn) {
    var col = U.mix3([0.16, 0.12, 0.18], [0.05, 0.045, 0.07], U.smooth(dusk));
    for (var i = 0; i < LAMPS.length; i++) {
      var x = LAMPS[i][0], z = LAMPS[i][1];
      cam.proj(x, 0, z, P); var bx = P.x, by = P.y, s = P.s;
      cam.proj(x, 3.9, z, P2);
      ctx.fillStyle = U.css(col);
      ctx.fillRect(bx - 0.07 * s, P2.y, 0.14 * s, by - P2.y);
      ctx.fillRect(bx - 0.16 * s, by - 0.35 * s, 0.32 * s, 0.35 * s);
      /* 灯具 */
      ctx.beginPath(); ctx.moveTo(bx - 0.22 * s, P2.y - 0.05 * s); ctx.lineTo(bx + 0.22 * s, P2.y - 0.05 * s);
      ctx.lineTo(bx + 0.12 * s, P2.y + 0.05 * s); ctx.lineTo(bx - 0.12 * s, P2.y + 0.05 * s); ctx.fill();
      var gy = P2.y - 0.32 * s;
      ctx.fillStyle = U.css(U.mix3([0.75, 0.7, 0.6], [1, 0.93, 0.75], lampOn));
      ctx.beginPath(); ctx.arc(bx, gy, 0.24 * s, 0, U.TAU); ctx.fill();
      ctx.fillStyle = U.css(col);
      ctx.fillRect(bx - 0.17 * s, gy - 0.32 * s, 0.34 * s, 0.08 * s);
      if (lampOn > 0.01) {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = lampOn;
        var R = 2.2 * s; ctx.drawImage(GL.warm, bx - R, gy - R, R * 2, R * 2);
        R = 0.9 * s; ctx.drawImage(GL.bulbs[0], bx - R, gy - R, R * 2, R * 2);
        /* 足もとの明かり */
        ctx.globalAlpha = lampOn * 0.35;
        ctx.save(); ctx.translate(bx, by); ctx.scale(1, 0.18);
        R = 3.5 * s; ctx.drawImage(GL.warm, -R, -R, R * 2, R * 2); ctx.restore();
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
    }
  };

  /* ---------- さく（回転木馬のまわり、低い鉄のさくと真ちゅうの手すり） ---------- */
  var FR = 7.5, FH = 0.88;
  SC.drawFence = function (ctx, front, dusk, lit) {
    var post = U.mix3([0.16, 0.2, 0.18], [0.07, 0.08, 0.08], U.smooth(dusk));
    post = U.mix3(post, [0.35, 0.28, 0.2], lit * (front ? 0.5 : 0.35));
    var brass = U.mix3(U.mix3([0.55, 0.45, 0.35], [0.25, 0.22, 0.22], U.smooth(dusk)), [1.0, 0.78, 0.45], lit * (front ? 0.85 : 0.6));
    var a0 = front ? -1.75 : 1.75, a1 = front ? 1.75 : U.TAU - 1.75, gate = 0.09, gc = -0.62;
    var n = 56, i, a, segs = [[a0, gc - gate], [gc + gate, a1]];
    if (!front) segs = [[a0, a1]];
    ctx.lineCap = 'round';
    for (var sI = 0; sI < segs.length; sI++) {
      var b0 = segs[sI][0], b1 = segs[sI][1];
      /* 支柱 */
      var np = Math.max(2, Math.round((b1 - b0) / 0.13));
      ctx.strokeStyle = U.css(post);
      for (i = 0; i <= np; i++) {
        a = b0 + (b1 - b0) * i / np;
        cam.proj(Math.sin(a) * FR, 0, Math.cos(a) * FR, P); cam.proj(Math.sin(a) * FR, FH, Math.cos(a) * FR, P2);
        ctx.lineWidth = Math.max(1, 0.045 * P.s);
        ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(P2.x, P2.y); ctx.stroke();
      }
      /* 中の手すり・上の手すり */
      for (var k = 0; k < 2; k++) {
        var y = k ? FH : 0.42;
        ctx.strokeStyle = U.css(k ? brass : post);
        ctx.beginPath();
        var nn = Math.max(4, Math.round((b1 - b0) / (U.TAU / n)));
        for (i = 0; i <= nn; i++) {
          a = b0 + (b1 - b0) * i / nn;
          cam.proj(Math.sin(a) * FR, y, Math.cos(a) * FR, P);
          if (i === 0) { ctx.moveTo(P.x, P.y); ctx.lineWidth = Math.max(1, (k ? 0.06 : 0.035) * P.s); } else ctx.lineTo(P.x, P.y);
        }
        ctx.stroke();
        /* 手すりのつや（明かりの映りこみ） */
        if (k && lit > 0.02 && front) {
          ctx.strokeStyle = 'rgba(255,240,200,' + (0.5 * lit).toFixed(3) + ')';
          ctx.lineWidth = Math.max(0.6, 0.018 * P.s);
          ctx.beginPath();
          for (i = 0; i <= nn; i++) {
            a = b0 + (b1 - b0) * i / nn;
            cam.proj(Math.sin(a) * FR, y + 0.018, Math.cos(a) * FR, P);
            if (i === 0) ctx.moveTo(P.x, P.y); else ctx.lineTo(P.x, P.y);
          }
          ctx.stroke();
        }
      }
    }
    /* 入口の門柱と金の玉 */
    if (front) {
      for (var sg = -1; sg <= 1; sg += 2) {
        a = gc + sg * gate;
        cam.proj(Math.sin(a) * FR, 0, Math.cos(a) * FR, P); cam.proj(Math.sin(a) * FR, FH + 0.12, Math.cos(a) * FR, P2);
        ctx.fillStyle = U.css(post);
        var w = 0.08 * P.s; ctx.fillRect(P2.x - w / 2, P2.y, w, P.y - P2.y);
        ctx.fillStyle = U.css(brass);
        ctx.beginPath(); ctx.arc(P2.x, P2.y - 0.04 * P.s, 0.065 * P.s, 0, U.TAU); ctx.fill();
      }
    }
  };
})(window);
