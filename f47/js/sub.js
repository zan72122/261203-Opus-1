/* 潜水艦の浮上 — 潜水艦。
   全長 84m・直径 9.2m の船体（回転体）、上の甲板（ケーシング）とフラッドホールの列、セイル（司令塔）と潜舵、
   船尾の縦舵。横から見た絵を1画素ずつ「面の向き × 空の映り込み × 太陽」で作りおく（午後・金色・夕日の3枚）。
   画面では、へさき上げの傾きと上下の位置をつけて描き、海面より下は海で隠す。海への映り込みと水の中の影も描く。 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, cam = SB.cam, V = SB.view, K = SB.sky;

  var L = 84, R = 4.6, CU = 42;            /* 全長・半径・まんなか（回転の中心） */
  var DECK = 5.6, CAS_HALF = 1.5;          /* 甲板の高さ（軸から）・ケーシングの半幅 */
  var SAIL = { u0: 19, u1: 31, top: 12.4, lead: 1.6, rake: 0.7 };
  var U0 = -1.5, U1 = 86, W0 = -5.6, W1 = 13.4;

  var S = SB.sub = {
    L: L, R: R, CU: CU, DECK: DECK, SAIL: SAIL,
    X: 4, Y: -40, Z: 180, th: 0.1,     /* まんなかの位置（Y は軸の高さ）と、へさき上げの角度 */
    scope: 0, mast: 0, lights: 0, wet: 1, vis: 0, shadowA: 0,
    keys: [0, 0.5, 1], sprites: [], ready: false
  };

  /* ---------- 形 ---------- */
  function rad(u) {
    if (u < 0 || u > L) return 0;
    if (u < 12.5) { var a = 1 - u / 12.5; return R * Math.pow(1 - Math.pow(a, 2.15), 0.5); }
    if (u < 55) return R;
    var s = (u - 55) / (L - 55);
    return R * Math.pow(Math.max(0, 1 - Math.pow(s, 1.75)), 0.85) + 0.35 * s;
  }
  function radD(u) { return (rad(u + 0.05) - rad(u - 0.05)) / 0.1; }
  /* 甲板（ケーシング）の上面の高さ：両端は船体へなめらかに下りる */
  function casIn(u) { return U.sstep(3.5, 10, u) * (1 - U.sstep(57, 66, u)); }
  function deckTop(u) { var c = casIn(u); return Math.min(DECK, rad(u) + 1.05 * c) * (c > 0 ? 1 : 0); }
  function sailEdges(w) {
    /* セイルの前のふちは下が丸く広がる（根元のすみ肉）。後ろはほぼ垂直で少し前に傾く */
    var y = (w - DECK) / (SAIL.top - DECK);
    var f = 1 - Math.sqrt(U.sat(1 - (1 - U.sat(y * 3.2)) * (1 - U.sat(y * 3.2))));
    var lead = SAIL.u0 + SAIL.lead * U.sat(y) * 0.6 - 2.2 * f * f;
    var trail = SAIL.u1 - SAIL.rake * U.sat(y) + 1.0 * Math.pow(1 - U.sat(y * 4), 2);
    return [lead, trail];
  }
  function rudder(u, w) {
    /* 上の縦舵：根元 u 75..81.5、前のふちは後ろへ傾き、上は細い */
    if (u < 74.5 || u > 82.5) return false;
    var r0 = rad(u), h = w - r0;
    if (h < -0.3 || w > 5.9) return false;
    var y = U.sat((w - 2.0) / 3.9);
    var lead = 75 + 3.3 * y, trail = 81.5 + 0.6 * y;
    return u > lead && u < trail;
  }

  /* ---------- 光の計算（午後・金色・夕日のどれか S で） ---------- */
  var envN = 24, envM = 48, env = new Float32Array(envN * envM * 3);
  var tmp = [0, 0, 0];
  function buildEnv(P) {
    for (var i = 0; i < envN; i++) {
      var e = -Math.PI / 2 + Math.PI * (i + 0.5) / envN;
      for (var j = 0; j < envM; j++) {
        var a = -Math.PI + U.TAU * (j + 0.5) / envM, o = (i * envM + j) * 3;
        if (e > 0) K.col(e, a, tmp);
        else {
          /* 下向き：海。水平に近いほど空を映して明るい */
          K.col(0.01, a, tmp);
          var k = Math.exp(e / 0.07);
          tmp[0] = P.water[0] + (tmp[0] * 0.75 - P.water[0]) * k;
          tmp[1] = P.water[1] + (tmp[1] * 0.75 - P.water[1]) * k;
          tmp[2] = P.water[2] + (tmp[2] * 0.75 - P.water[2]) * k;
        }
        env[o] = tmp[0]; env[o + 1] = tmp[1]; env[o + 2] = tmp[2];
      }
    }
  }
  function envAt(x, y, z, out) {
    var e = Math.asin(U.clamp(y, -1, 1)), a = Math.atan2(x, z);
    var fi = (e + Math.PI / 2) / Math.PI * envN - 0.5, fj = (a + Math.PI) / U.TAU * envM - 0.5;
    var i0 = Math.floor(fi), j0 = Math.floor(fj), ti = fi - i0, tj = fj - j0;
    if (i0 < 0) { i0 = 0; ti = 0; } if (i0 > envN - 2) { i0 = envN - 2; ti = 1; }
    var j1 = (j0 + 1 + envM) % envM; j0 = (j0 + envM) % envM;
    var o00 = (i0 * envM + j0) * 3, o01 = (i0 * envM + j1) * 3, o10 = o00 + envM * 3, o11 = o01 + envM * 3;
    for (var c = 0; c < 3; c++) {
      var a0 = env[o00 + c] + (env[o01 + c] - env[o00 + c]) * tj, a1 = env[o10 + c] + (env[o11 + c] - env[o10 + c]) * tj;
      out[c] = a0 + (a1 - a0) * ti;
    }
    return out;
  }

  /* 1枚分の絵を作る準備：形と面の向き（S によらない）を先に1回だけ計算 */
  var ppm = 10, sw = 0, sh = 0, geo = null;
  var Ex = 0, Ey = 0.066, Ez = -0.998;  /* 目の向き（少し見下ろす） */
  function buildGeo() {
    var n = sw * sh;
    geo = { nx: new Float32Array(n), ny: new Float32Array(n), nz: new Float32Array(n), alb: new Float32Array(n), gl: new Float32Array(n), a: new Uint8Array(n), ao: new Float32Array(n), rim: new Float32Array(n) };
    var noise = U.makeNoise(77), i, j, k = 0;
    for (j = 0; j < sh; j++) {
      var w = W1 - (j + 0.5) / ppm;
      for (i = 0; i < sw; i++, k++) {
        var u = U0 + (i + 0.5) / ppm;
        var best = -1e9, nx = 0, ny = 0, nz = -1, alb = 0.055, gl = 0.55, ao = 1, hit = false;
        /* 船体（回転体） */
        var r = rad(u);
        if (r > 0 && Math.abs(w) < r) {
          var sp = w / r, cp = Math.sqrt(1 - sp * sp), d = r * cp;
          if (d > best) {
            best = d; hit = true;
            var dr = radD(u), ln = Math.sqrt(dr * dr + 1);
            nx = -dr / ln; ny = sp / ln; nz = -cp / ln;
            alb = 0.085; gl = 0.6;
            /* 船体の下のほうは少し暗い（海面からの照り返しが少ない） */
            ao = 0.75 + 0.25 * U.sat(0.5 + sp);
          }
        }
        /* ケーシングの側面と甲板の上面 */
        var c = casIn(u), dt = deckTop(u);
        if (c > 0.02 && w <= dt + 0.24 && w > dt - 2.6) {
          if (w > dt) {
            /* 甲板の上面（少し見下ろしているので細く見える） */
            if (CAS_HALF > best - 0.01) { best = CAS_HALF + 0.01; hit = true; nx = 0; ny = 0.97; nz = -0.24; alb = 0.09; gl = 0.45; ao = 1; }
          } else if (CAS_HALF > best) {
            best = CAS_HALF; hit = true;
            nx = -radD(u) * 0.25; ny = 0.16; nz = -0.98; alb = 0.095; gl = 0.5;
            ao = 0.82 + 0.18 * U.sat((w - (dt - 2.6)) / 1.4);
            /* フラッドホール（水の抜ける穴）の列 */
            if (u > 9 && u < 59) {
              var ph = (u - 9) % 1.35, hw = dt - w;
              if (ph < 0.42 && hw > 0.5 && hw < 1.25) { alb = 0.004; gl = 0.05; ao = 0.3; }
              /* 穴のふちの小さな影 */
              else if (ph >= 0.42 && ph < 0.52 && hw > 0.5 && hw < 1.25) ao *= 0.8;
            }
          }
        }
        /* セイル */
        if (w > DECK - 0.4 && w < SAIL.top) {
          var ed = sailEdges(w);
          if (u > ed[0] && u < ed[1]) {
            var dl = u - ed[0], dtp = SAIL.top - w, dtr = ed[1] - u;
            hit = true; best = 1.4;
            nx = 0; ny = 0.04; nz = -1; alb = 0.09; gl = 0.5; ao = 1;
            /* 前のふちの丸み・上のふちの丸み */
            if (dl < 1.3) { var q = 1 - dl / 1.3, an = q * q * 1.35; nx = -Math.sin(an); nz = -Math.cos(an); }
            if (dtp < 0.45) { var q2 = 1 - dtp / 0.45, an2 = q2 * 1.3; ny = Math.sin(an2); nz *= Math.cos(an2); nx *= Math.cos(an2); }
            if (dtr < 0.25) { nx = 0.5 * (1 - dtr / 0.25); }
            /* 上の前のほうに艦橋の窓のすきま（暗い細い帯） */
            if (dtp > 0.5 && dtp < 0.85 && dl > 1.2 && dl < 4.2) { alb = 0.01; gl = 0.25; }
            /* 根元のすみ */
            ao = 0.8 + 0.2 * U.sat((w - DECK) / 1.2);
            /* 潜舵（セイルの横から張り出す水平のひれ）。下のセイルの面に影 */
            var pu = u - (ed[0] + 1.2);
            if (pu > 0 && pu < 5.2 && w > 9.05 && w < 9.75) {
              alb = 0.095; gl = 0.55; ao = 1;
              if (w > 9.55) { nx = 0; ny = 0.9; nz = -0.43; } else { nx = 0; ny = -0.2; nz = -0.98; ao = 0.85; }
              if (pu < 0.5) { nx = -0.7; nz = -0.7; }
            } else if (pu > 0.4 && pu < 5.6 && w > 8.0 && w <= 9.05) {
              ao *= 0.55 + 0.45 * U.sat((9.05 - w) / 1.05);
            }
          }
        }
        /* 船尾の縦舵 */
        if (rudder(u, w)) {
          hit = true; nx = 0; ny = 0.05; nz = -1; alb = 0.085; gl = 0.5; ao = 0.95;
          if (5.9 - w < 0.3) { ny = 0.8; nz = -0.6; }
        }
        if (!hit) { geo.a[k] = 0; continue; }
        /* 吸音タイルの目地とむら（近いと見える細かさ） */
        var tu = u / 0.62, tw = w / 0.62, fu = tu - Math.floor(tu), fw = tw - Math.floor(tw);
        var joint = (fu < 0.07 || fw < 0.07) ? 0.82 : 1;
        var mott = 1 + 0.12 * noise(Math.floor(tu) * 0.71, Math.floor(tw) * 0.71) + 0.08 * noise.fbm(u * 0.15, w * 0.3, 3);
        /* うっすら白い塩のすじ（甲板のふち近く） */
        alb *= joint * mott;
        geo.nx[k] = nx; geo.ny[k] = ny; geo.nz[k] = nz; geo.alb[k] = alb; geo.gl[k] = gl; geo.ao[k] = ao;
        /* ふちのなめらかさ（アンチエイリアス）：船体の上下のふちだけ近似 */
        var cov = 1;
        if (r > 0 && Math.abs(w) < r && Math.abs(w) > r - 1.2 / ppm && !(c > 0.02 && w > 0)) cov = U.sat((r - Math.abs(w)) * ppm + 0.3);
        geo.a[k] = Math.round(255 * cov);
      }
    }
    /* 上のふち（空に接する所）：細く明るい線になる（ぬれた丸いふちが空を映す） */
    var rw = Math.max(1.5, 0.32 * ppm);
    for (i = 0; i < sw; i++) {
      var inside = 0;
      for (j = 0; j < sh; j++) {
        var kk = j * sw + i;
        if (geo.a[kk] > 40) { inside++; if (inside <= rw + 1) geo.rim[kk] = Math.max(geo.rim[kk], 1 - (inside - 1) / rw); }
        else inside = 0;
      }
    }
  }

  function bakeRows(key, j0, j1) {
    var sp = S.sprites[key], P = sp.P;
    var oldPal = K.pal, oldE = K.sunE;
    K.pal = P; K.sunE = sp.sunE;
    if (j0 === 0) buildEnv(P);
    var ce = Math.cos(sp.sunE), Lx = ce * Math.sin(K.sunA), Ly = Math.sin(sp.sunE), Lz = ce * Math.cos(K.sunA);
    var Hx = Lx + Ex, Hy = Ly + Ey, Hz = Lz + Ez, hl = Math.sqrt(Hx * Hx + Hy * Hy + Hz * Hz); Hx /= hl; Hy /= hl; Hz /= hl;
    var sun = P.sun, amb = P.amb, sI = P.sunI;
    var buf = sp.buf, i, j, k, hz = K.col(0.02, 0.05, [0, 0, 0]);
    for (j = j0; j < j1; j++) {
      k = j * sw;
      for (i = 0; i < sw; i++, k++) {
        var a = geo.a[k];
        if (!a) { buf[k] = 0; continue; }
        var nx = geo.nx[k], ny = geo.ny[k], nz = geo.nz[k], alb = geo.alb[k], gl = geo.gl[k], ao = geo.ao[k];
        var nl = nx * Lx + ny * Ly + nz * Lz, ne = nx * Ex + ny * Ey + nz * Ez;
        if (ne < 0.02) ne = 0.02;
        /* 日なたは日かげの数倍明るい（太陽の照度は空よりずっと大きい） */
        var dif = Math.max(0, nl) * sI * 3.6, sky = (0.45 + 0.55 * ny) * ao * 1.25;
        var r = alb * (amb[0] * sky + sun[0] * dif), gg = alb * (amb[1] * sky + sun[1] * dif), b = alb * (amb[2] * sky + sun[2] * dif);
        /* ぬれた面の映り込み（フレネル） */
        var rx = 2 * ne * nx - Ex, ry = 2 * ne * ny - Ey, rz = 2 * ne * nz - Ez;
        envAt(rx, ry, rz, tmp);
        var m = 1 - ne, F = 0.04 + 0.96 * m * m * m * m * m;
        var ek = (F * gl + 0.035) * ao;
        r += tmp[0] * ek; gg += tmp[1] * ek; b += tmp[2] * ek;
        /* 太陽のてかり */
        var nh = nx * Hx + ny * Hy + nz * Hz;
        if (nh > 0.9) {
          var s = Math.pow(nh, 90) * 2.2 * sI * (0.3 + F) * gl;
          r += s * sun[0]; gg += s * sun[1]; b += s * sun[2];
        }
        var rm = geo.rim[k];
        if (rm > 0) {
          var rk = rm * (0.16 + 0.42 * sp.S);
          r += (P.glow[0] * 0.5 + P.hor[0] * 0.5) * rk; gg += (P.glow[1] * 0.5 + P.hor[1] * 0.5) * rk; b += (P.glow[2] * 0.5 + P.hor[2] * 0.5) * rk;
        }
        /* 180m 先の空気のかすみ（ほんの少し） */
        r += (hz[0] - r) * 0.05; gg += (hz[1] - gg) * 0.05; b += (hz[2] - b) * 0.05;
        var R8 = r * 255 + 0.5, G8 = gg * 255 + 0.5, B8 = b * 255 + 0.5;
        buf[k] = (a << 24) | ((B8 > 255 ? 255 : B8) << 16) | ((G8 > 255 ? 255 : G8) << 8) | (R8 > 255 ? 255 : R8);
      }
    }
    K.pal = oldPal; K.sunE = oldE;
    if (j1 >= sh) { sp.cx.putImageData(sp.img, 0, 0); sp.done = true; }
  }

  /* 影（水の中に見える黒い形）：ぼかしたシルエット */
  var shadowCv = null, shadowPpm = 2;
  function buildShadow() {
    var w = Math.ceil((U1 - U0) * shadowPpm) + 16, h = Math.ceil((W1 - W0) * shadowPpm) + 16;
    var A = new Float32Array(w * h), i, j;
    for (j = 0; j < h; j++) {
      var ww = W1 - (j - 8 + 0.5) / shadowPpm;
      for (i = 0; i < w; i++) {
        var u = U0 + (i - 8 + 0.5) / shadowPpm, r = rad(u), v = 0;
        if (Math.abs(ww) < r) v = 1;
        if (casIn(u) > 0.05 && ww > 0 && ww < deckTop(u)) v = 1;
        if (ww > DECK - 0.4 && ww < SAIL.top) { var ed = sailEdges(ww); if (u > ed[0] && u < ed[1]) v = 1; }
        A[j * w + i] = v;
      }
    }
    /* 3回の箱ぼかし */
    var B = new Float32Array(w * h), rr = 3;
    for (var pass = 0; pass < 3; pass++) {
      for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
        var s = 0, n = 0;
        for (var d = -rr; d <= rr; d++) { var x = i + d; if (x >= 0 && x < w) { s += A[j * w + x]; n++; } }
        B[j * w + i] = s / n;
      }
      for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
        var s2 = 0, n2 = 0;
        for (var d2 = -rr; d2 <= rr; d2++) { var y = j + d2; if (y >= 0 && y < h) { s2 += B[y * w + i]; n2++; } }
        A[j * w + i] = s2 / n2;
      }
    }
    shadowCv = U.canvas(w, h);
    var cx = shadowCv.getContext('2d'), img = cx.createImageData(w, h);
    for (i = 0; i < w * h; i++) { img.data[i * 4] = 4; img.data[i * 4 + 1] = 22; img.data[i * 4 + 2] = 30; img.data[i * 4 + 3] = Math.round(255 * A[i]); }
    cx.putImageData(img, 0, 0);
  }

  S.resize = function () {
    var np = U.clamp(Math.round(cam.f / S.Z * V.dpr * 1.05), 6, 22);
    if (np === ppm && S.sprites.length) return;
    ppm = np;
    sw = Math.ceil((U1 - U0) * ppm); sh = Math.ceil((W1 - W0) * ppm);
    buildGeo();
    S.sprites = [];
    for (var n = 0; n < S.keys.length; n++) {
      var cv = U.canvas(sw, sh), cx = cv.getContext('2d'), img = cx.createImageData(sw, sh);
      S.sprites.push({ S: S.keys[n], P: K.palette(S.keys[n]), sunE: K.sunElev(S.keys[n]), cv: cv, cx: cx, img: img,
        buf: new Uint32Array(img.data.buffer), row: 0, done: false });
    }
    if (!shadowCv) buildShadow();
  };
  /* 少しずつ作る（1フレームあたり ms ミリ秒まで） */
  S.bakeStep = function (ms) {
    var t0 = g.performance.now();
    for (var n = 0; n < S.sprites.length; n++) {
      var sp = S.sprites[n];
      while (!sp.done) {
        var j1 = Math.min(sh, sp.row + 8);
        bakeRows(n, sp.row, j1); sp.row = j1;
        if (g.performance.now() - t0 > ms) return false;
      }
    }
    return true;
  };
  S.bakedAll = function () { for (var n = 0; n < S.sprites.length; n++) if (!S.sprites[n].done) return false; return true; };

  /* ---------- 位置の計算 ---------- */
  /* 船の上の点（u：へさきから m、w：軸から上へ m）→ 海の上の座標 X, Y */
  S.toWorld = function (u, w, out) {
    var c = Math.cos(S.th), s = Math.sin(S.th), du = u - CU;
    out = out || {};
    out.X = S.X + du * c - w * s;
    out.Y = S.Y - du * s + w * c;
    return out;
  };
  S.rad = rad; S.deckTop = deckTop; S.sailEdges = sailEdges;
  /* 潜望鏡の柱の位置（へさきから m） */
  var scopeU0 = -1;
  S.scopeU = function () { if (scopeU0 < 0) scopeU0 = sailEdges(SAIL.top)[0] + 2.6; return scopeU0; };
  /* 潜望鏡のてっぺん（海の上の座標） */
  S.scopeTop = function (out) { return S.toWorld(S.scopeU(), SAIL.top + 4.6 * S.scope, out); };

  function setXform(ctx, mirror, y0) {
    var sc = cam.f / S.Z, x = cam.px(S.X, S.Z), y = cam.py(S.Y, S.Z);
    if (mirror) {
      ctx.setTransform(V.dpr, 0, 0, -V.dpr, 0, 2 * y0 * V.dpr);
    } else ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.translate(x, y); ctx.rotate(S.th); ctx.scale(sc, sc);
  }
  /* 船の絵（3枚を時間帯で重ねる）。座標は m（u, -w） */
  function drawHull(ctx, Sday) {
    var ks = S.keys, a = 0, b = 0, t = 0, n;
    for (n = 0; n < ks.length - 1; n++) if (Sday >= ks[n]) a = n;
    b = Math.min(ks.length - 1, a + 1); t = U.sat((Sday - ks[a]) / (ks[b] - ks[a] || 1));
    var w = sw / ppm, h = sh / ppm, x0 = U0 - CU, y0 = -W1;
    var spA = S.sprites[a], spB = S.sprites[b];
    if (!spA || !spA.done) return;
    ctx.drawImage(spA.cv, x0, y0, w, h);
    if (t > 0.01 && spB.done) { var ga = ctx.globalAlpha; ctx.globalAlpha = ga * t; ctx.drawImage(spB.cv, x0, y0, w, h); ctx.globalAlpha = ga; }
  }
  /* マスト（潜望鏡など）と灯り。セイルの上から伸びる */
  function drawMasts(ctx, P, t) {
    var top = SAIL.top, ed = sailEdges(top);
    var dark = U.css(U.mix3([0.05, 0.055, 0.06], P.amb, 0.12)), lit = U.css(U.mix3([0.12, 0.13, 0.14], P.sun, 0.25));
    function pole(u, wdt, hgt, head) {
      if (hgt <= 0.02) return;
      ctx.fillStyle = dark; ctx.fillRect(u - wdt / 2, -(top + hgt), wdt, hgt + 0.2);
      ctx.fillStyle = lit; ctx.fillRect(u - wdt / 2, -(top + hgt), wdt * 0.3, hgt + 0.2);
      if (head) { ctx.fillStyle = dark; ctx.fillRect(u - head[0] / 2, -(top + hgt), head[0], head[1]); }
    }
    /* 潜望鏡：細い柱と、少し太い頭 */
    var b = ed[0] - CU;
    pole(b + 2.6, 0.32, 4.6 * S.scope, [0.5, 0.9]);
    /* アンテナのマスト（浮上したあとに上がる） */
    pole(b + 4.4, 0.42, 3.4 * S.mast, [0.7, 0.55]);
    pole(b + 6.2, 0.22, 5.2 * S.mast, null);
  }
  function drawLights(ctx, t) {
    if (S.lights < 0.01) return;
    var top = SAIL.top, ed = sailEdges(top);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    function glow(u, w, col, r, a) {
      var gr = ctx.createRadialGradient(u, -w, 0, u, -w, r);
      gr.addColorStop(0, 'rgba(' + col + ',' + (a).toFixed(3) + ')');
      gr.addColorStop(0.18, 'rgba(' + col + ',' + (a * 0.5).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = gr; ctx.fillRect(u - r, -w - r, r * 2, r * 2);
    }
    var a = S.lights;
    /* マストのてっぺんの白い灯り、セイルの横の赤い灯り（こちらは左舷） */
    glow(ed[0] - CU + 6.2, top + 5.2 * S.mast + 0.2, '255,250,235', 2.2, 0.95 * a);
    glow(ed[0] - CU + 1.6, top - 1.4, '255,70,50', 1.8, 0.9 * a);
    ctx.restore();
  }

  /* 喫水線：画面の x で、その場所の海面の高さを船の面（距離 Z）で投影した y */
  S.waterY = function (x, t) {
    var X = (x - cam.cx) * S.Z / cam.f;
    var eta = SB.sea.height(X, S.Z - 3.2, t) + (S.bulge ? S.bulge(X) : 0);
    return cam.py(eta, S.Z);
  };
  /* 船の画面上の範囲 */
  S.screenBox = function () {
    var sc = cam.f / S.Z, x = cam.px(S.X, S.Z), y = cam.py(S.Y, S.Z), c = Math.abs(Math.cos(S.th)), s = Math.abs(Math.sin(S.th));
    var hw = (CU + 4) * sc, hh = 18 * sc;
    return { x0: x - hw * c - hh * s, x1: x + hw * c + hh * s, y0: y - hw * s - hh, y1: y + hw * s + hh };
  };

  var clipPts = [];
  function waterPath(ctx, t, below) {
    var b = S.screenBox(), x0 = Math.max(-10, b.x0 - 20), x1 = Math.min(cam.W + 10, b.x1 + 20);
    var n = Math.max(8, Math.ceil((x1 - x0) / 7)), i;
    clipPts.length = 0;
    for (i = 0; i <= n; i++) { var x = x0 + (x1 - x0) * i / n; clipPts.push(x, S.waterY(x, t)); }
    ctx.beginPath();
    ctx.moveTo(x0, below ? cam.H + 10 : Math.min(b.y0, cam.yh) - 400);
    for (i = 0; i < clipPts.length; i += 2) ctx.lineTo(clipPts[i], clipPts[i + 1]);
    ctx.lineTo(x1, below ? cam.H + 10 : Math.min(b.y0, cam.yh) - 400);
    ctx.closePath();
  }
  S.clipPts = clipPts;

  /* 本体：海面より上だけ */
  S.draw = function (ctx, t, Sday) {
    if (S.vis <= 0) return;
    var P = K.pal;
    ctx.save();
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    waterPath(ctx, t, false); ctx.clip();
    setXform(ctx, false);
    drawMasts(ctx, P, t);
    drawHull(ctx, Sday);
    drawLights(ctx, t);
    ctx.restore();
  };
  S.drawLightsOnly = drawLights;

  /* 水の中の影：浅い所を斜めから見ると、光が水面で曲がるので、船は水面のすぐ下に「横に長く、縦にうすく」見える。
     深さ d の点は、水面の上で約 1.15d 手前の所に見える（遠い所ほど縦につぶれる）。 */
  S.drawShadow = function (ctx, t) {
    if (S.shadowA <= 0.01 || !shadowCv) return;
    var sc = cam.f / S.Z, y0 = cam.py(0, S.Z);
    var perM = cam.f * cam.h * 1.15 / (S.Z * S.Z);      /* 深さ 1m あたりの画面の下がり */
    var topDepth = Math.max(0.3, -(S.Y + Math.cos(S.th) * SAIL.top));
    ctx.save();
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    waterPath(ctx, t, true); ctx.clip();
    /* 横は船の縮尺、縦は深さの縮尺。浅いほど濃い */
    var k = perM / sc * 2.2;
    ctx.translate(cam.px(S.X, S.Z), y0 + perM * (-S.Y));
    ctx.scale(sc, sc * k); ctx.rotate(S.th);
    ctx.globalAlpha = S.shadowA * U.clamp(1.6 - topDepth / 9, 0.2, 1);
    var w = shadowCv.width / shadowPpm, h = shadowCv.height / shadowPpm;
    ctx.drawImage(shadowCv, (U0 - CU) - 8 / shadowPpm, -W1 - 8 / shadowPpm, w, h);
    ctx.restore();
  };

  /* 海への映り込み：上下反転して、波で横にゆれる帯に分けて描く */
  var refCv = null, refCx = null;
  S.drawReflection = function (ctx, t, Sday, calm) {
    if (S.vis <= 0) return;
    var b = S.screenBox(), y0 = cam.py(0, S.Z);
    if (b.y0 > y0) return;
    var hgt = Math.min(cam.H - y0, (y0 - b.y0) * 1.0 + 6);
    var wid = Math.min(cam.W, b.x1 - b.x0 + 60), xl = Math.max(0, b.x0 - 30);
    var dw = Math.ceil(wid * V.dpr), dh = Math.ceil(hgt * V.dpr);
    if (dw < 2 || dh < 2) return;
    if (!refCv || refCv.width < dw || refCv.height < dh) { refCv = U.canvas(Math.max(dw, refCv ? refCv.width : 0), Math.max(dh, refCv ? refCv.height : 0)); refCx = refCv.getContext('2d'); }
    refCx.setTransform(1, 0, 0, 1, 0, 0);
    refCx.clearRect(0, 0, dw + 2, dh + 2);
    /* 鏡像：海面 y0 を軸に反転（オフスクリーンの左上 = (xl, y0)） */
    var sc = cam.f / S.Z, x = cam.px(S.X, S.Z), y = cam.py(S.Y, S.Z);
    refCx.setTransform(V.dpr, 0, 0, -V.dpr, -xl * V.dpr, (y0 * 2 - y0) * V.dpr);
    refCx.translate(x, y); refCx.rotate(S.th); refCx.scale(sc, sc);
    drawMasts(refCx, K.pal, t);
    drawHull(refCx, Sday);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var strip = Math.max(2, Math.round(2.5 * V.dpr)), n = Math.ceil(dh / strip);
    for (var k = 0; k < n; k++) {
      var sy = k * strip, yy = y0 * V.dpr + sy;
      var fall = 1 - sy / dh;
      var off = (Math.sin(t * 1.7 + k * 0.9) * 0.6 + Math.sin(t * 2.9 - k * 0.43) * 0.4) * (1.5 + k * 0.25) * V.dpr * (0.5 + 0.5 * calm);
      ctx.globalAlpha = (0.30 + 0.12 * (1 - calm)) * (0.55 + 0.45 * fall) * (0.75 + 0.25 * Math.sin(k * 2.1 + t * 3));
      ctx.drawImage(refCv, 0, sy, dw, Math.min(strip, dh - sy), xl * V.dpr + off, yy, dw, Math.min(strip, dh - sy));
    }
    ctx.restore();
  };
})(window);
