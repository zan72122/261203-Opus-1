/* からくり時計台 — 空・雲・まわりの家なみ・石だたみの広場・木・街灯。時間帯（S）で色が変わる。
   S：0 = 昼（2時すぎ）、1 = 夕方の金色、1.6 = 夕焼け、2 = たそがれ（街灯がつく）、3 = 真夜中（星と月） */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, L = KT.L, V = KT.view;
  var SC = KT.scene = {};
  var PI = Math.PI, TAU = PI * 2;
  var hex = U.hex;

  /* ---------- 色のキーフレーム ---------- */
  var K = {
    top: [[0, hex('#3d72c4')], [1, hex('#4a6fae')], [1.6, hex('#3c4f8a')], [2, hex('#232f60')], [2.4, hex('#18204a')], [3, hex('#0a1029')]],
    mid: [[0, hex('#7aa7df')], [1, hex('#9fb4d2')], [1.6, hex('#b08aa4')], [2, hex('#6c5780')], [2.4, hex('#43406a')], [3, hex('#16204a')]],
    hor: [[0, hex('#cfe0ee')], [1, hex('#f6d9a8')], [1.6, hex('#ffb070')], [2, hex('#f08a62')], [2.4, hex('#b06a68')], [3, hex('#2b3966')]],
    /* 地面の色をかける */
    gnd: [[0, [1, 1, 1]], [0.7, [0.86, 0.80, 0.74]], [1.2, [0.62, 0.56, 0.56]], [1.7, [0.46, 0.42, 0.48]], [2.1, [0.30, 0.30, 0.40]], [2.4, [0.24, 0.25, 0.36]], [3, [0.17, 0.18, 0.31]]],
    sunA: [[0, 0], [0.7, 0.15], [1.2, 0.55], [1.7, 0.9], [2.1, 0.55], [2.4, 0.3], [2.9, 0]]
  };
  SC.pal = function (S) {
    var P = SC.P || (SC.P = {});
    P.S = S;
    P.top = U.keyed(K.top, S, true); P.mid = U.keyed(K.mid, S, true); P.hor = U.keyed(K.hor, S, true);
    P.gnd = U.keyed(K.gnd, S, true);
    P.sunA = U.keyed(K.sunA, S);
    /* 絵の切りかえの重み：a1 昼→夕方、a2 夕方→たそがれ */
    P.a1 = U.sstep(0.15, 1.15, S); P.a2 = U.sstep(1.15, 1.95, S);
    /* 夜の深さ（星・月・さらに暗く） */
    P.n = U.sstep(2.3, 3.0, S); P.star = U.sstep(2.05, 2.8, S);
    return P;
  };

  /* ---------- 空 ---------- */
  SC.drawSky = function (ctx, P) {
    var W = L.W, H = L.H, hy = L.hy;
    var gr = ctx.createLinearGradient(0, 0, 0, hy + 40);
    gr.addColorStop(0, U.css(P.top));
    gr.addColorStop(0.55, U.css(P.mid));
    gr.addColorStop(1, U.css(P.hor));
    ctx.fillStyle = gr;
    ctx.fillRect(-2, -2, W + 4, H + 4);
    /* 昼：左上の高い太陽の明るさ */
    var dayA = 1 - P.a1;
    if (dayA > 0.01) {
      var rg = ctx.createRadialGradient(-W * 0.1, -H * 0.25, 0, -W * 0.1, -H * 0.25, W * 0.9);
      rg.addColorStop(0, 'rgba(255,255,245,' + (0.42 * dayA).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(255,255,245,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    }
    /* 夕方：左の低い太陽（家なみのかげに沈む） */
    if (P.sunA > 0.01) {
      var sx = W * 0.08, sy = hy - L.k * 3;
      var rg2 = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.75);
      rg2.addColorStop(0, 'rgba(255,214,150,' + (0.75 * P.sunA).toFixed(3) + ')');
      rg2.addColorStop(0.25, 'rgba(255,170,110,' + (0.35 * P.sunA).toFixed(3) + ')');
      rg2.addColorStop(1, 'rgba(255,150,100,0)');
      ctx.fillStyle = rg2; ctx.fillRect(0, 0, W, H);
    }
    if (P.star > 0.01) drawStars(ctx, P);
  };
  /* ---------- 星と月 ---------- */
  var stars = [];
  function makeStars() {
    var r = U.rng(909), n = Math.round(150 * Math.max(1, L.W * L.H / (1194 * 834)));
    stars = [];
    for (var i = 0; i < n; i++) {
      var y = Math.pow(r(), 1.4) * (L.hy - 10);
      stars.push({ x: r() * L.W, y: y, r: 0.6 + Math.pow(r(), 3) * 1.6, f: 0.8 + r() * 2.5, ph: r() * 6.3, c: r() });
    }
  }
  SC.t = 0;
  SC.extraStars = 0;           /* 星空のからくりのときに増える */
  function drawStars(ctx, P) {
    var a = P.star, t = SC.t, i, boost = SC.extraStars;
    for (i = 0; i < stars.length; i++) {
      var s0 = stars[i];
      var tw = 0.55 + 0.45 * Math.sin(t * s0.f + s0.ph);
      var al = a * (0.35 + 0.65 * tw) * (s0.r > 1.3 ? 1 : 0.8);
      if (al < 0.02) continue;
      var rr = s0.r * (1 + boost * 0.8 * tw);
      ctx.fillStyle = s0.c < 0.2 ? 'rgba(255,225,190,' + al.toFixed(3) + ')' : s0.c > 0.85 ? 'rgba(200,220,255,' + al.toFixed(3) + ')' : 'rgba(255,255,245,' + al.toFixed(3) + ')';
      ctx.fillRect(s0.x - rr * 0.5, s0.y - rr * 0.5, rr, rr);
      if (s0.r > 1.6 || boost > 0.05 && s0.r > 1.1) {
        var k = (s0.r > 1.6 ? 0.35 : 0) + boost * 0.5;
        ctx.fillStyle = 'rgba(255,255,240,' + (al * k).toFixed(3) + ')';
        ctx.fillRect(s0.x - rr * 2.2, s0.y - 0.35, rr * 4.4, 0.7); ctx.fillRect(s0.x - 0.35, s0.y - rr * 2.2, 0.7, rr * 4.4);
      }
    }
    /* 月（三日月）とそのまわりの光 */
    var mx = L.W * 0.84, my = L.H * 0.13, mr = Math.min(L.W, L.H) * 0.035;
    var gl = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 5);
    gl.addColorStop(0, 'rgba(255,245,210,' + (0.28 * P.n).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,245,210,0)');
    ctx.fillStyle = gl; ctx.fillRect(mx - mr * 5, my - mr * 5, mr * 10, mr * 10);
    var ms = moonSprite(mr);
    ctx.globalAlpha = U.sstep(0.0, 0.6, P.n);
    ctx.drawImage(ms, mx - mr * 1.1, my - mr * 1.1, mr * 2.2, mr * 2.2);
    ctx.globalAlpha = 1;
  }
  var moonC = null, moonR = 0;
  function moonSprite(mr) {
    if (moonC && moonR === mr) return moonC;
    var sc = 2 * Math.max(1, V.dpr0), n = Math.ceil(mr * 2.2 * sc);
    moonC = U.canvas(n, n); moonR = mr;
    var c = moonC.getContext('2d'), R = n / 2.2;
    c.translate(n / 2, n / 2);
    var gr = c.createRadialGradient(-R * 0.3, R * 0.2, R * 0.1, 0, 0, R);
    gr.addColorStop(0, 'rgb(255,250,222)'); gr.addColorStop(1, 'rgb(240,226,178)');
    c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fillStyle = gr; c.fill();
    c.globalCompositeOperation = 'destination-out';
    c.beginPath(); c.arc(R * 0.48, -R * 0.26, R * 0.9, 0, TAU); c.fill();
    return moonC;
  }
  SC.moonPos = function () { return { x: L.W * 0.84, y: L.H * 0.13 }; };

  /* ---------- 雲（わた雲。焼いた絵を3色ぶん持つ） ---------- */
  var clouds = [];
  /* 雲の密度と光（画素ごと）。光は「太陽の方向にどれだけ雲が少ないか」で決める */
  function cloudField(w, h, seed) {
    var sc = Math.min(1, V.dpr0) * 0.6;
    var cw = Math.round(w * sc * 1.25), ch = Math.round(h * sc * 1.7);
    var r = U.rng(seed), puffs = [], i, j, nz = U.makeNoise(seed * 7 + 3);
    var baseY = ch * 0.8, W2 = w * sc;
    /* 大きな山 → その上に小さなこぶ（カリフラワーの形） */
    for (i = 0; i < 16; i++) {
      var u = r() * 2 - 1, top = Math.sqrt(Math.max(0, 1 - u * u));
      var rad = (0.13 + 0.12 * top * (0.5 + r())) * W2 * 0.55;
      puffs.push([cw * 0.5 + u * W2 * 0.44, baseY - rad * 0.5 - r() * top * h * sc * 0.45, rad]);
    }
    var n0 = puffs.length;
    for (i = 0; i < 34; i++) {
      var pp = puffs[Math.floor(r() * n0)], an = -PI * (0.1 + 0.8 * r());
      var rr2 = pp[2] * (0.3 + 0.25 * r());
      puffs.push([pp[0] + Math.cos(an) * pp[2] * 0.85, pp[1] + Math.sin(an) * pp[2] * 0.8, rr2]);
    }
    var D = new Float32Array(cw * ch);
    for (j = 0; j < ch; j++) for (i = 0; i < cw; i++) {
      var d = 0;
      for (var k = 0; k < puffs.length; k++) {
        var p = puffs[k], dx = (i - p[0]) / p[2], dy = (j - p[1]) / p[2], q = dx * dx + dy * dy;
        if (q < 3) d += Math.exp(-q * 2.2) * (k < n0 ? 1 : 0.8);
      }
      var n = nz.fbm(i / (W2 * 0.07), j / (W2 * 0.07), 4) * 0.5;
      d = d * (1 + n);
      d *= U.sstep(baseY + h * sc * 0.04, baseY - h * sc * 0.1, j);
      D[j * cw + i] = d;
    }
    /* 光：面の向き（密度の傾き）＋ 太陽までの雲の厚み */
    var Lm = new Float32Array(cw * ch), st = Math.max(2, W2 * 0.02);
    for (j = 1; j < ch - 1; j++) for (i = 1; i < cw - 1; i++) {
      var kk = j * cw + i;
      var gx = D[kk + 1] - D[kk - 1], gy = D[kk + cw] - D[kk - cw];
      var nx = -gx, ny = -gy, nzv = 0.06, nl = Math.sqrt(nx * nx + ny * ny + nzv * nzv);
      var lam = Math.max(0, (nx * -0.62 + ny * -0.68 + nzv * 0.4) / nl);
      var acc = 0;
      for (var s2 = 1; s2 <= 5; s2++) {
        var xi = Math.round(i - s2 * st * 0.7), yi = Math.round(j - s2 * st * 0.8);
        if (xi < 0 || yi < 0) break;
        acc += D[yi * cw + xi];
      }
      var tr = Math.exp(-acc * 0.2);
      Lm[kk] = U.clamp(0.25 + 0.5 * lam + 0.45 * tr, 0, 1.2);
    }
    return { w: cw, h: ch, D: D, Lm: Lm, sc: sc, baseY: baseY };
  }
  function cloudColor(f, shade, litc, rim) {
    var cv = U.canvas(f.w, f.h), c = cv.getContext('2d'), im = c.createImageData(f.w, f.h), d = im.data;
    for (var j = 0; j < f.h; j++) for (var i = 0; i < f.w; i++) {
      var k = j * f.w + i, den = f.D[k];
      var a = U.sstep(0.22, 0.6, den);
      if (a <= 0.002) continue;
      var l = f.Lm[k], bot = U.sstep(f.baseY - f.h * 0.4, f.baseY, j) * 0.3;
      var e = U.clamp(l - bot, 0, 1);
      var edge = (1 - U.sstep(0.22, 0.5, den)) * U.sat(l);
      var p = k * 4;
      for (var ch2 = 0; ch2 < 3; ch2++) {
        var v = shade[ch2] + (litc[ch2] - shade[ch2]) * e + (rim ? rim[ch2] * edge * 0.5 : 0);
        d[p + ch2] = U.clamp(v, 0, 1) * 255;
      }
      d[p + 3] = a * 255;
    }
    c.putImageData(im, 0, 0);
    cv.sc = f.sc;
    return cv;
  }

  /* ---------- 家なみ ---------- */
  var ZB = 44;                    /* 家なみの正面までの距離 */
  var houses = [], wins = [];
  var bld = {};                   /* 焼いた絵：day / flat / eve / dusk */
  var HCOL = ['#e6c88f', '#e9b9a2', '#f0e3c6', '#c9d7b8', '#d6c3a5', '#b9c8d6', '#e8d39a', '#dca98e', '#efe8dc'];
  var SHUT = ['#3f6b4e', '#5b7f9a', '#7a4a32', '#46655c', '#8c3b33'];
  function makeHouses() {
    houses = [];
    var r = U.rng(4242), x = -40;
    var vis = (L.W * 0.5) * ZB / L.f + 3;
    x = -Math.max(vis, 18);
    while (x < Math.max(vis, 18)) {
      var w = 6.4 + r() * 3.4;
      var hgt = 10.5 + r() * 4.5;
      houses.push({
        x0: x, x1: x + w, h: hgt, col: hex(HCOL[Math.floor(r() * HCOL.length)]),
        floors: Math.max(3, Math.min(4, Math.floor((hgt - 1) / 3.1))),
        roof: r() < 0.6 ? 'eaves' : 'gable', roofH: 2.6 + r() * 1.6,
        shut: r() < 0.55 ? hex(SHUT[Math.floor(r() * SHUT.length)]) : null,
        awn: r() < 0.6 ? Math.floor(r() * 4) : -1, nwin: Math.max(2, Math.round(w / 2.2)),
        seed: Math.floor(r() * 1e6)
      });
      x += w;
    }
  }

  /* 家なみの絵の範囲（基準の座標） */
  function bldRect() {
    var top = L.hy - (17.5 + 4.5 - L.eye) * L.f / ZB;
    var bot = L.hy + L.eye * L.f / ZB + 2;
    return { x: 0, y: Math.floor(top), w: L.W, h: Math.ceil(bot - top) };
  }

  function bakeBuildings(dpr) {
    var R = bldRect(), cv = U.canvas(R.w * dpr, R.h * dpr), c = cv.getContext('2d');
    var k = L.f / ZB;               /* 1m の画素（基準） */
    /* 家の座標（x 右、h 上、メートル）→ 画素 */
    c.setTransform(dpr * k, 0, 0, dpr * k, dpr * (L.cx - R.x), dpr * (L.hy + L.eye * k - R.y));
    wins = [];
    var grain = c.createPattern(KT.tex.grain(128), 'repeat');
    for (var i = 0; i < houses.length; i++) drawHouse(c, houses[i], k, dpr, R, grain);
    cv.R = R;
    return cv;
  }
  function rgb(c, m) { return U.css(m === undefined ? c : U.scl3(c, m)); }
  function drawHouse(c, Hs, k, dpr, R, grain) {
    var x0 = Hs.x0, x1 = Hs.x1, H = Hs.h, w = x1 - x0, col = Hs.col, r = U.rng(Hs.seed), i, j;
    /* 屋根 */
    var tile = hex('#a2533a'), tileD = hex('#6e3426');
    if (Hs.roof === 'eaves') {
      var rh = Hs.roofH;
      c.beginPath(); c.moveTo(x0 - 0.25, -H - 0.1); c.lineTo(x1 + 0.25, -H - 0.1); c.lineTo(x1 - 0.6, -H - rh); c.lineTo(x0 + 0.6, -H - rh); c.closePath();
      var rg = c.createLinearGradient(0, -H - rh, 0, -H);
      rg.addColorStop(0, rgb(tile, 0.8)); rg.addColorStop(1, rgb(tile, 1.05));
      c.fillStyle = rg; c.fill();
      c.save(); c.clip();
      for (var ty = H + 0.25; ty < H + rh; ty += 0.22) {
        c.fillStyle = 'rgba(60,25,15,0.35)'; c.fillRect(x0 - 1, -ty, w + 2, 0.04);
      }
      for (var tx = x0; tx < x1; tx += 0.3) { c.fillStyle = 'rgba(60,25,15,0.12)'; c.fillRect(tx + r() * 0.1, -H - rh, 0.025, rh); }
      c.restore();
      /* 屋根窓 */
      var nd = Math.max(1, Math.round(w / 3.2));
      for (i = 0; i < nd; i++) {
        var dx = x0 + w * (i + 0.5) / nd, dh = H + rh * 0.35;
        c.fillStyle = rgb(col, 0.95); c.fillRect(dx - 0.45, -dh - 1.0, 0.9, 1.0);
        c.fillStyle = rgb(hex('#2a3340')); c.fillRect(dx - 0.3, -dh - 0.85, 0.6, 0.75);
        c.fillStyle = 'rgba(190,210,230,0.35)'; c.fillRect(dx - 0.3, -dh - 0.85, 0.6, 0.25);
        wins.push([dx - 0.3, dh + 0.1, 0.6, 0.75, r()]);
        c.beginPath(); c.moveTo(dx - 0.6, -dh - 0.95); c.lineTo(dx, -dh - 1.45); c.lineTo(dx + 0.6, -dh - 0.95); c.closePath();
        c.fillStyle = rgb(tileD, 1.1); c.fill();
      }
      /* えんとつ */
      if (r() < 0.7) {
        var cx2 = x0 + w * (0.2 + r() * 0.6);
        c.fillStyle = rgb(hex('#8a5a48')); c.fillRect(cx2, -H - rh - 0.9, 0.55, 1.4);
        c.fillStyle = rgb(hex('#5a3a30')); c.fillRect(cx2 - 0.06, -H - rh - 1.0, 0.67, 0.14);
      }
    } else {
      /* 正面が三角の切妻 */
      var gh = Hs.roofH + 1.2;
      c.beginPath(); c.moveTo(x0 - 0.15, -H); c.lineTo((x0 + x1) / 2, -H - gh); c.lineTo(x1 + 0.15, -H); c.closePath();
      c.fillStyle = rgb(col, 0.98); c.fill();
      c.strokeStyle = rgb(hex('#f2ece0')); c.lineWidth = 0.18; c.stroke();
      c.fillStyle = rgb(hex('#2a3340'));
      c.beginPath(); c.arc((x0 + x1) / 2, -H - gh * 0.42, 0.42, 0, TAU); c.fill();
      wins.push([(x0 + x1) / 2 - 0.3, H + gh * 0.42 + 0.3, 0.6, 0.6, r()]);
      c.strokeStyle = rgb(hex('#f2ece0')); c.lineWidth = 0.1; c.stroke();
    }
    /* 壁 */
    c.fillStyle = rgb(col); c.fillRect(x0, -H, w, H);
    c.save();
    c.beginPath(); c.rect(x0, -H, w, H); c.clip();
    c.globalCompositeOperation = 'multiply';
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = grain; c.globalAlpha = 0.8; c.fill(); c.restore();
    var vg = c.createLinearGradient(0, -H, 0, 0);
    vg.addColorStop(0, 'rgb(255,255,255)'); vg.addColorStop(0.8, 'rgb(240,238,236)'); vg.addColorStop(1, 'rgb(200,196,196)');
    c.fillStyle = vg; c.fillRect(x0, -H, w, H);
    c.restore();
    /* 軒のじゃばら */
    c.fillStyle = rgb(hex('#f4efe4')); c.fillRect(x0 - 0.12, -H, w + 0.24, 0.32);
    c.fillStyle = 'rgba(60,50,60,0.35)'; c.fillRect(x0, -H + 0.32, w, 0.16);
    /* 階のさかいの帯 */
    var fh = (H - 4.2) / (Hs.floors - 1);
    for (j = 1; j < Hs.floors; j++) {
      var bh = 4.0 + (j - 1) * fh;
      c.fillStyle = 'rgba(255,250,240,0.55)'; c.fillRect(x0, -bh - 0.18, w, 0.18);
      c.fillStyle = 'rgba(60,50,60,0.18)'; c.fillRect(x0, -bh, w, 0.08);
    }
    /* 窓 */
    var nw = Hs.nwin, ww = 0.95;
    for (j = 1; j < Hs.floors; j++) {
      var fb = 4.0 + (j - 1) * fh + 0.75, wh = Math.min(1.9, fh - 1.1);
      for (i = 0; i < nw; i++) {
        var wx = x0 + w * (i + 0.5) / nw - ww / 2;
        if (Hs.shut) {
          c.fillStyle = rgb(Hs.shut); c.fillRect(wx - 0.48, -fb - wh, 0.44, wh); c.fillRect(wx + ww + 0.04, -fb - wh, 0.44, wh);
          c.fillStyle = 'rgba(0,0,0,0.18)';
          for (var sl = 0; sl < wh; sl += 0.12) { c.fillRect(wx - 0.48, -fb - wh + sl, 0.44, 0.03); c.fillRect(wx + ww + 0.04, -fb - wh + sl, 0.44, 0.03); }
        }
        c.fillStyle = rgb(hex('#f3eee4')); c.fillRect(wx - 0.09, -fb - wh - 0.09, ww + 0.18, wh + 0.18);
        var gg = c.createLinearGradient(0, -fb - wh, 0, -fb);
        gg.addColorStop(0, 'rgb(120,140,165)'); gg.addColorStop(0.45, 'rgb(52,62,78)'); gg.addColorStop(1, 'rgb(34,38,46)');
        c.fillStyle = gg; c.fillRect(wx, -fb - wh, ww, wh);
        /* カーテンや部屋の奥 */
        if (r() < 0.5) { c.fillStyle = 'rgba(230,220,200,0.25)'; c.fillRect(wx + (r() < 0.5 ? 0 : ww * 0.6), -fb - wh, ww * 0.4, wh); }
        c.fillStyle = rgb(hex('#f3eee4')); c.fillRect(wx + ww / 2 - 0.03, -fb - wh, 0.06, wh); c.fillRect(wx, -fb - wh * 0.62, ww, 0.05);
        wins.push([wx, fb + wh, ww, wh, r()]);
        /* 窓台と上の飾り */
        c.fillStyle = rgb(hex('#f6f1e6')); c.fillRect(wx - 0.16, -fb + 0.02, ww + 0.32, 0.1);
        c.fillStyle = 'rgba(50,40,50,0.3)'; c.fillRect(wx - 0.12, -fb + 0.12, ww + 0.24, 0.12);
        if (j === 1 && Hs.floors > 3) {
          c.beginPath(); c.moveTo(wx - 0.2, -fb - wh - 0.15); c.lineTo(wx + ww / 2, -fb - wh - 0.55); c.lineTo(wx + ww + 0.2, -fb - wh - 0.15); c.closePath();
          c.fillStyle = rgb(hex('#f6f1e6')); c.fill();
        }
        /* 植木ばち */
        if (r() < 0.3) {
          c.fillStyle = rgb(hex('#7a4a32')); c.fillRect(wx - 0.05, -fb - 0.2, ww + 0.1, 0.2);
          for (var fl = 0; fl < 7; fl++) {
            c.fillStyle = fl % 2 ? 'rgb(200,50,60)' : 'rgb(60,110,50)';
            c.beginPath(); c.arc(wx + (fl + 0.5) / 7 * ww, -fb - 0.24 - r() * 0.08, 0.09, 0, TAU); c.fill();
          }
        }
      }
    }
    /* 1階：店の窓と日よけ、入口 */
    var awnCols = [['#b8322e', '#f1ead8'], ['#2f5f8a', '#f1ead8'], ['#3d6b3f', '#efe6cf'], ['#c47a2a', '#f3ecd8']];
    c.fillStyle = rgb(col, 0.9); c.fillRect(x0, -3.9, w, 3.9);
    var nsh = Math.max(1, Math.round(w / 3.4));
    for (i = 0; i < nsh; i++) {
      var sx0 = x0 + w * i / nsh + 0.35, sw = w / nsh - 0.7;
      c.fillStyle = rgb(hex('#3a2c24')); c.fillRect(sx0 - 0.08, -3.1, sw + 0.16, 3.1);
      var sg = c.createLinearGradient(0, -3.0, 0, 0);
      sg.addColorStop(0, 'rgb(70,80,92)'); sg.addColorStop(0.5, 'rgb(40,44,52)'); sg.addColorStop(1, 'rgb(28,30,34)');
      c.fillStyle = sg; c.fillRect(sx0, -3.0, sw, 2.5);
      wins.push([sx0, 3.0, sw, 2.5, r(), 1]);
      c.fillStyle = rgb(hex('#2a201a')); c.fillRect(sx0 + sw * 0.62, -2.9, sw * 0.3, 2.9);
      if (Hs.awn >= 0) {
        var ac = awnCols[(Hs.awn + i) % awnCols.length];
        c.beginPath(); c.moveTo(sx0 - 0.25, -3.55); c.lineTo(sx0 + sw + 0.25, -3.55); c.lineTo(sx0 + sw + 0.4, -2.75); c.lineTo(sx0 - 0.4, -2.75); c.closePath();
        c.save(); c.clip();
        for (var st = sx0 - 0.5; st < sx0 + sw + 0.5; st += 0.5) { c.fillStyle = hex2(ac[(Math.round((st - sx0) / 0.5) & 1)]); c.fillRect(st, -3.6, 0.25, 0.9); c.fillStyle = hex2(ac[1 - (Math.round((st - sx0) / 0.5) & 1)]); c.fillRect(st + 0.25, -3.6, 0.25, 0.9); }
        var ag = c.createLinearGradient(0, -3.55, 0, -2.75); ag.addColorStop(0, 'rgba(255,255,255,0.15)'); ag.addColorStop(1, 'rgba(0,0,0,0.25)');
        c.fillStyle = ag; c.fillRect(sx0 - 0.5, -3.6, sw + 1, 0.9);
        c.restore();
        /* ひだのふち */
        for (st = sx0 - 0.4; st < sx0 + sw + 0.4; st += 0.25) { c.fillStyle = hex2(ac[(Math.round((st - sx0) / 0.25) & 1)]); c.beginPath(); c.arc(st + 0.125, -2.75, 0.125, 0, PI); c.fill(); }
        c.fillStyle = 'rgba(30,20,20,0.3)'; c.fillRect(sx0 - 0.4, -2.62, sw + 0.8, 0.4);
      }
    }
    /* 壁のつなぎめ（となりとの境の影） */
    c.fillStyle = 'rgba(40,35,45,0.25)'; c.fillRect(x1 - 0.1, -H, 0.1, H);
    c.fillStyle = 'rgba(255,250,240,0.15)'; c.fillRect(x0, -H, 0.08, H);
    /* 歩道との境 */
    c.fillStyle = 'rgba(40,35,40,0.35)'; c.fillRect(x0, -0.12, w, 0.12);
  }
  function hex2(h) { return h; }

  /* 太陽の向き（光が進む向き：右・下・奥） */
  var SUNDIR = [0.45, -0.62, 0.64];
  /* 時計台の影（地面と家なみの壁に落ちる）の形：画面の点の凸包 */
  function towerShadowPoly() {
    var pts = [], P = [], o = {};
    var box = [[-3.9, 0], [3.9, 0], [-3.4, 19.4], [3.4, 19.4], [-3.9, 12], [3.9, 12]];
    for (var i = 0; i < box.length; i++) for (var zz = 0; zz < 2; zz++) P.push([box[i][0], box[i][1], 30 + zz * 7]);
    P.push([0, 25.2, 33.5]); P.push([-1.5, 21.5, 33.5]); P.push([1.5, 21.5, 33.5]);
    for (i = 0; i < P.length; i++) {
      var p = P[i], tg = p[1] / -SUNDIR[1], tw = (ZB - p[2]) / SUNDIR[2], t = Math.min(tg, tw);
      var X = p[0] + SUNDIR[0] * t, Y = p[1] + SUNDIR[1] * t, Z = p[2] + SUNDIR[2] * t;
      L.world(X, Y, Z, o); pts.push([o.x, o.y]);
      /* 根もと（影の始まり）も入れる */
      L.world(p[0], 0, p[2], o); pts.push([o.x, o.y]);
    }
    return hull(pts);
  }
  function hull(p) {
    p.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], up = [], i;
    for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }
  /* やわらかいふちの影（少しずつずらして重ねる） */
  function softPoly(c, poly, ox, oy, sc, col, a, soft) {
    c.save();
    c.globalCompositeOperation = 'multiply';
    var n = 6;
    for (var k = 0; k < n; k++) {
      var an = k / n * TAU, dx = Math.cos(an) * soft, dy = Math.sin(an) * soft;
      c.globalAlpha = a / n * 1.6;
      c.beginPath();
      for (var i = 0; i < poly.length; i++) c.lineTo((poly[i][0] - ox + dx) * sc, (poly[i][1] - oy + dy) * sc);
      c.closePath(); c.fillStyle = col; c.fill();
    }
    c.restore();
  }

  /* ---------- 広場の石だたみ（画素ごとに計算） ---------- */
  var gnd = {};
  var TC = 33.5;   /* 時計台の中心までの距離 */
  function bakeGround(dpr) {
    var y0 = Math.floor(L.hy + L.eye * L.f / ZB - 3), y1 = L.H;
    var w = Math.round(L.W * dpr), h = Math.round((y1 - y0) * dpr);
    var cv = U.canvas(w, h), c = cv.getContext('2d'), im = c.createImageData(w, h), d = im.data;
    var nz = U.makeNoise(909), f = L.f, eye = L.eye, hy = L.hy, cx = L.cx;
    var RW = 0.62, H2 = U.hash2;
    for (var j = 0; j < h; j++) {
      var by = y0 + (j + 0.5) / dpr, dyh = by - hy;
      var Z = f * eye / Math.max(0.3, dyh);
      var fpZ = Z * Z / (f * eye * dpr), fpX = Z / (f * dpr);       /* 1画素あたりのメートル */
      var fp = Math.max(fpZ, fpX);
      var det = U.clamp(0.06 / fp, 0, 1);                             /* 細部の見え方 */
      for (var i = 0; i < w; i++) {
        var bx = (i + 0.5) / dpr, X = (bx - cx) * Z / f;
        var dz = Z - TC, rr = Math.sqrt(X * X + dz * dz);
        var r0, g0, b0;
        if (Z > ZB - 1.6) {
          /* 家の前の歩道（四角い敷石）と縁石 */
          var sxv = X / 0.9, szv = (Z - (ZB - 1.6)) / 0.5;
          var ci = Math.floor(sxv), cj = Math.floor(szv), hs = H2(ci, cj, 3);
          var tone = 0.66 + 0.08 * hs;
          r0 = tone * 1.0; g0 = tone * 0.97; b0 = tone * 0.93;
          var jx = Math.min(sxv - ci, 1 - (sxv - ci)) * 0.9, jz = Math.min(szv - cj, 1 - (szv - cj)) * 0.5;
          var jl = Math.min(jx / fpX, jz / fpZ);
          if (jl < 0.8) { var kk = 1 - 0.25 * det; r0 *= kk; g0 *= kk; b0 *= kk; }
          if (Z < ZB - 1.45) { r0 *= 0.7; g0 *= 0.7; b0 *= 0.72; }
        } else {
          var ring = Math.floor(rr / RW), fr = rr / RW - ring;
          var circ = TAU * (ring + 0.5) * RW, nA = Math.max(10, Math.round(circ / 0.78));
          var ang = Math.atan2(X, -dz) / TAU + 0.5 + (ring & 1) * 0.5 / nA;
          var fa = ang * nA, ai = Math.floor(fa), fa2 = fa - ai;
          var band = (ring % 7) === 3 || (ring % 7) === 4;
          var hs2 = H2(ai, ring, 7);
          var tone2, cr0, cg0, cb0;
          if (band) { tone2 = 0.40 + 0.08 * hs2; cr0 = 0.92; cg0 = 0.92; cb0 = 0.98; }
          else { tone2 = 0.70 + 0.12 * hs2 + 0.06 * (H2(ai, ring, 8) - 0.5); cr0 = 1.0; cg0 = 0.95; cb0 = 0.86 + 0.06 * H2(ai, ring, 9); }
          /* 目地までの距離（メートル）→ 画素 */
          var djr = Math.min(fr, 1 - fr) * RW, dja = Math.min(fa2, 1 - fa2) * circ / nA;
          var pjr = djr / Math.max(fpZ * Math.abs(dz) / Math.max(rr, 0.01) + fpX * Math.abs(X) / Math.max(rr, 0.01), 1e-4);
          var pja = dja / Math.max(fpX * Math.abs(dz) / Math.max(rr, 0.01) + fpZ * Math.abs(X) / Math.max(rr, 0.01), 1e-4);
          var jj = Math.min(pjr, pja);
          var joint = U.clamp(1.2 - jj, 0, 1) * (0.25 + 0.75 * det);
          var speck = (H2(i, j, 11) - 0.5) * 0.10 * det;
          var t2 = tone2 * (1 - joint * 0.32) * (1 + speck);
          r0 = t2 * cr0; g0 = t2 * cg0; b0 = t2 * cb0;
        }
        /* 大きなむら（よごれ・すりへり） */
        var nn = nz.fbm(X * 0.35, Z * 0.35, 3) * 0.10 + nz(X * 2.1, Z * 2.1) * 0.04 * det;
        var km = 1 + nn;
        /* 日なたの色 */
        r0 *= km * 1.02; g0 *= km * 1.0; b0 *= km * 0.97;
        var p = (j * w + i) * 4;
        d[p] = U.clamp(r0, 0, 1) * 255; d[p + 1] = U.clamp(g0, 0, 1) * 255; d[p + 2] = U.clamp(b0, 0, 1) * 255; d[p + 3] = 255;
      }
    }
    c.putImageData(im, 0, 0);
    /* 遠くは空気で少しかすむ */
    var hg = c.createLinearGradient(0, 0, 0, h);
    hg.addColorStop(0, 'rgba(200,210,225,0.22)'); hg.addColorStop(0.35, 'rgba(200,210,225,0.06)'); hg.addColorStop(1, 'rgba(200,210,225,0)');
    c.fillStyle = hg; c.fillRect(0, 0, w, h);
    var flat = U.canvas(w, h); flat.getContext('2d').drawImage(cv, 0, 0);
    /* 影：時計台・木・街灯（日なたの絵だけ） */
    softPoly(c, towerShadowPoly(), 0, y0, dpr, SHADE, 1, 1.2);
    baseAO(c, y0, dpr);
    for (var t = 0; t < trees.length; t++) treeShadow(c, trees[t], y0, dpr);
    for (var l = 0; l < lamps.length; l++) lampShadow(c, lamps[l], y0, dpr);
    baseAO(flat.getContext('2d'), y0, dpr);
    gnd.day = cv; gnd.flat = flat; gnd.y0 = y0; gnd.h = y1 - y0;
  }
  var SHADE = 'rgb(140,148,170)';
  /* 時計台と家なみの足もとの、うすい影（接地感） */
  function baseAO(c, y0, dpr) {
    var o = {}, o2 = {};
    L.world(-4.6, 0, 30, o); L.world(4.6, 0, 30, o2);
    c.save(); c.globalCompositeOperation = 'multiply';
    var yb = (o.y - y0) * dpr, hh = 6 * dpr;
    var gr = c.createLinearGradient(0, yb - 1, 0, yb + hh);
    gr.addColorStop(0, 'rgb(120,122,135)'); gr.addColorStop(1, 'rgb(255,255,255)');
    c.fillStyle = gr; c.fillRect(o.x * dpr, yb - 1, (o2.x - o.x) * dpr, hh + 1);
    L.world(0, 0, ZB, o);
    yb = (o.y - y0) * dpr; hh = 3 * dpr;
    gr = c.createLinearGradient(0, yb - 1, 0, yb + hh);
    gr.addColorStop(0, 'rgb(150,150,160)'); gr.addColorStop(1, 'rgb(255,255,255)');
    c.fillStyle = gr; c.fillRect(0, yb - 1, L.W * dpr, hh + 1);
    c.restore();
  }

  /* ---------- 木（プラタナス） ---------- */
  var trees = [], lamps = [];
  function layoutProps() {
    var o = {};
    var vis22 = (L.W * 0.5) * 22 / L.f;
    var tx = Math.min(10.5, vis22 - 0.6);
    trees = [{ X: -tx, Z: 22, h: 11.5, r: 3.6, seed: 5 }, { X: tx + 0.4, Z: 23, h: 12, r: 3.8, seed: 9 }];
    var vis17 = (L.W * 0.5) * 17 / L.f;
    var lx = Math.min(5.8, vis17 - 0.8);
    lamps = [{ X: -lx, Z: 17 }, { X: lx, Z: 17 }];
    for (var i = 0; i < trees.length; i++) { L.world(trees[i].X, 0, trees[i].Z, o); trees[i].sx = o.x; trees[i].sy = o.y; trees[i].k = o.s; }
    for (i = 0; i < lamps.length; i++) { L.world(lamps[i].X, 0, lamps[i].Z, o); lamps[i].sx = o.x; lamps[i].sy = o.y; lamps[i].k = o.s; }
  }
  function treeShadow(c, T0, y0, dpr) {
    var o = {}, poly = [];
    var t = 7.5 / -SUNDIR[1], X = T0.X + SUNDIR[0] * t, Z = T0.Z + SUNDIR[2] * t;
    for (var i = 0; i < 20; i++) {
      var an = i / 20 * TAU, rr = T0.r * (0.9 + 0.12 * Math.sin(an * 3 + T0.seed));
      L.world(X + Math.cos(an) * rr, 0, Z + Math.sin(an) * rr * 1.4, o); poly.push([o.x, o.y]);
    }
    softPoly(c, poly, 0, y0, dpr, SHADE, 0.85, 2.5);
    var p1 = {}, p2 = {};
    L.world(T0.X, 0, T0.Z, p1); L.world(T0.X + SUNDIR[0] * 6, 0, T0.Z + SUNDIR[2] * 6, p2);
    softPoly(c, [[p1.x - 2, p1.y], [p1.x + 2, p1.y], [p2.x + 2, p2.y], [p2.x - 2, p2.y]], 0, y0, dpr, SHADE, 0.9, 0.8);
  }
  function lampShadow(c, Lp, y0, dpr) {
    var p1 = {}, p2 = {};
    L.world(Lp.X, 0, Lp.Z, p1); L.world(Lp.X + SUNDIR[0] * 6.4, 0, Lp.Z + SUNDIR[2] * 6.4, p2);
    softPoly(c, [[p1.x - 1, p1.y], [p1.x + 1, p1.y], [p2.x + 1.4, p2.y], [p2.x - 1.4, p2.y]], 0, y0, dpr, SHADE, 0.8, 0.6);
  }

  function bakeTree(T0, dpr) {
    var k = T0.k, R0 = T0.r, Hh = T0.h;
    var w = (R0 * 2.6) * k, h = (Hh + 0.6) * k;
    var cv = U.canvas(w * dpr, h * dpr), c = cv.getContext('2d');
    c.setTransform(dpr * k, 0, 0, dpr * k, w * dpr / 2, (Hh + 0.3) * k * dpr);
    var r = U.rng(T0.seed * 77 + 1), i;
    /* 幹（プラタナスのまだらな樹皮） */
    var trunkTop = Hh - R0 * 1.3;
    c.beginPath(); c.moveTo(-0.42, 0); c.quadraticCurveTo(-0.24, -0.25, -0.24, -0.8); c.lineTo(-0.17, -trunkTop); c.lineTo(0.17, -trunkTop); c.lineTo(0.25, -0.8); c.quadraticCurveTo(0.25, -0.25, 0.44, 0); c.closePath();
    var tg = c.createLinearGradient(-0.35, 0, 0.35, 0);
    tg.addColorStop(0, 'rgb(170,165,140)'); tg.addColorStop(0.5, 'rgb(150,145,118)'); tg.addColorStop(1, 'rgb(92,90,80)');
    c.fillStyle = tg; c.fill();
    c.save(); c.clip();
    for (i = 0; i < 40; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(220,215,190,0.55)' : 'rgba(110,105,80,0.45)';
      c.beginPath(); c.ellipse((r() - 0.5) * 0.6, -r() * trunkTop, 0.05 + r() * 0.1, 0.1 + r() * 0.2, 0, 0, TAU); c.fill();
    }
    c.restore();
    /* 葉のかたまりの中心 */
    var cy = -(Hh - R0), cl = [];
    for (i = 0; i < 11; i++) {
      var an = r() * TAU, d = Math.sqrt(r()) * R0 * 0.62;
      cl.push([Math.cos(an) * d * 1.1, cy + Math.sin(an) * d * 0.8 - 0.2, R0 * (0.36 + r() * 0.18)]);
    }
    cl.sort(function (a, b) { return a[1] - b[1]; });
    /* 枝（かたまりへ向かってのびる） */
    c.strokeStyle = 'rgb(118,112,92)'; c.lineCap = 'round';
    for (i = 0; i < cl.length; i++) {
      c.lineWidth = 0.09 + r() * 0.06;
      c.beginPath(); c.moveTo(0, -trunkTop + 0.3);
      c.quadraticCurveTo(cl[i][0] * 0.3, -trunkTop - 0.4 + (cl[i][1] + trunkTop) * 0.3, cl[i][0] * 0.8, cl[i][1] + 0.3); c.stroke();
    }
    /* 葉：かたまりごとに、奥（暗い）→ 手前（明るい）の順に小さな葉を重ねる */
    var leafL = 0.15;
    for (var pass = 0; pass < 3; pass++) {
      for (i = 0; i < cl.length; i++) {
        var C0 = cl[i], n = pass === 0 ? 150 : pass === 1 ? 170 : 110;
        for (var q = 0; q < n; q++) {
          var a2 = r() * TAU, dd = Math.sqrt(r()) * C0[2];
          var lx = Math.cos(a2) * dd, ly = Math.sin(a2) * dd * 0.85;
          /* 光：かたまりの左上が明るい、全体でも上が明るい */
          var lit = (-lx * 0.6 - ly * 0.8) / C0[2];
          var glob = (-(C0[1] + ly - cy) / R0) * 0.35 - (C0[0] + lx) / R0 * 0.2;
          var v = U.clamp(0.45 + 0.35 * lit + glob + (r() - 0.5) * 0.25 + (pass - 1) * 0.18, 0, 1);
          if (pass === 2 && v < 0.55) continue;
          var R1 = Math.round(34 + v * 96), G1 = Math.round(58 + v * 112), B1 = Math.round(28 + v * 48);
          c.fillStyle = 'rgb(' + R1 + ',' + G1 + ',' + B1 + ')';
          var sz = leafL * (0.7 + r() * 0.6);
          c.beginPath(); c.ellipse(C0[0] + lx, C0[1] + ly, sz, sz * 0.55, r() * PI, 0, TAU); c.fill();
        }
      }
    }
    /* ふちを少し透かす */
    c.globalCompositeOperation = 'destination-out';
    for (i = 0; i < 60; i++) {
      var an3 = r() * TAU, d3 = (0.55 + r() * 0.5) * R0;
      c.beginPath(); c.arc(Math.cos(an3) * d3 * 1.05, cy + Math.sin(an3) * d3 * 0.85, 0.05 + r() * 0.12, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    cv.ox = w / 2; cv.oy = (Hh + 0.3) * k; cv.w = w; cv.h = h;
    return cv;
  }

  /* ---------- 焼く（画面の大きさが変わるたび） ---------- */
  function tintCanvas(src, stops, R) {
    var c2 = U.canvas(src.width, src.height), x = c2.getContext('2d');
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'multiply';
    var gr = x.createLinearGradient(0, 0, 0, src.height);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], U.css(stops[i][1]));
    x.fillStyle = gr; x.fillRect(0, 0, src.width, src.height);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(src, 0, 0);
    if (R) c2.R = R;
    return c2;
  }
  SC.tintCanvas = tintCanvas;
  SC.EVE = [[0, [1.0, 0.80, 0.62]], [0.45, [0.80, 0.66, 0.60]], [1, [0.55, 0.50, 0.55]]];
  SC.DUSK = [[0, [0.42, 0.40, 0.55]], [1, [0.26, 0.27, 0.40]]];

  SC.bake = function () {
    var dpr = V.dpr0;
    makeHouses(); layoutProps(); makeStars();
    /* 雲 */
    var sizes = [[300, 90, 0.10, 0.16], [210, 70, 0.42, 0.10], [380, 110, 0.74, 0.20], [170, 55, 0.95, 0.07], [260, 80, 0.25, 0.30]];
    clouds = [];
    for (var i = 0; i < sizes.length; i++) {
      var s0 = sizes[i], kk = L.H / 834;
      var w = s0[0] * kk, h = s0[1] * kk;
      clouds.push({
        x: s0[2] * L.W, y: L.H * s0[3] + 20, w: w, h: h, v: (2.2 + i * 0.6) * kk,
        f: null
      });
      var cf = cloudField(w, h, 100 + i), cl = clouds[clouds.length - 1];
      cl.day = cloudColor(cf, [0.70, 0.75, 0.85], [1, 1, 1], [0.1, 0.1, 0.1]);
      cl.eve = cloudColor(cf, [0.66, 0.54, 0.62], [1.0, 0.84, 0.66], [0.3, 0.2, 0.1]);
      cl.dusk = cloudColor(cf, [0.38, 0.32, 0.46], [1.0, 0.62, 0.5], [0.4, 0.2, 0.1]);
      cl.night = cloudColor(cf, [0.10, 0.12, 0.22], [0.30, 0.33, 0.48], [0.25, 0.25, 0.3]);
    }
    /* 家なみ */
    var flat = bakeBuildings(dpr), R = flat.R;
    var day = U.canvas(flat.width, flat.height), dc = day.getContext('2d');
    dc.drawImage(flat, 0, 0);
    dc.globalCompositeOperation = 'source-atop';
    softPoly(dc, towerShadowPoly(), R.x, R.y, dpr, SHADE, 1, 1.0);
    day.R = R;
    bld.day = day;
    bld.eve = tintCanvas(flat, SC.EVE, R);
    bld.dusk = tintCanvas(flat, SC.DUSK, R);
    /* 窓あかりの位置（基準の座標） */
    var k = L.f / ZB, y00 = L.hy + L.eye * k;
    SC.wins = wins.map(function (wv) { return { x: L.cx + wv[0] * k, y: y00 - wv[1] * k, w: wv[2] * k, h: wv[3] * k, r: wv[4], shop: !!wv[5] }; });
    /* 木 */
    for (i = 0; i < trees.length; i++) {
      var tr = trees[i], tday = bakeTree(tr, dpr);
      tr.day = tday;
      tr.eve = tintCanvas(tday, [[0, [0.95, 0.75, 0.6]], [0.5, [0.62, 0.55, 0.55]], [1, [0.5, 0.46, 0.5]]]);
      tr.dusk = tintCanvas(tday, [[0, [0.3, 0.3, 0.42]], [1, [0.22, 0.23, 0.33]]]);
    }
    /* 広場 */
    bakeGround(dpr);
  };

  /* ---------- 毎フレーム ---------- */
  SC.drawClouds = function (ctx, P, t, dt) {
    for (var i = 0; i < clouds.length; i++) {
      var cl = clouds[i];
      cl.x += cl.v * dt;
      var cw = cl.day.width / cl.day.sc, ch = cl.day.height / cl.day.sc;
      if (cl.x - cw / 2 > L.W + 20) cl.x = -cw / 2 - 20;
      var x = cl.x - cw / 2, y = cl.y - ch * 0.5;
      ctx.globalAlpha = 1;
      if (P.n < 0.99) xfade(ctx, cl, P, x, y, cw, ch, 1 - P.n, true);
      if (P.n > 0.01) { ctx.globalAlpha = P.n * 0.8; ctx.drawImage(cl.night, x, y, cw, ch); }
    }
    ctx.globalAlpha = 1;
  };
  /* 昼 → 夕方 → たそがれ の絵を重ねて切りかえる */
  function xfade(ctx, o, P, x, y, w, h, al, noDark) {
    /* 重ねるのは隣りあう2枚だけ（半透明のふちが濃くならないように） */
    al = al === undefined ? 1 : al;
    ctx.globalAlpha = al;
    if (P.a2 >= 0.997) ctx.drawImage(o.dusk, x, y, w, h);
    else if (P.a2 > 0.003) { ctx.drawImage(o.eve, x, y, w, h); ctx.globalAlpha = P.a2 * al; ctx.drawImage(o.dusk, x, y, w, h); }
    else if (P.a1 >= 0.997) ctx.drawImage(o.eve, x, y, w, h);
    else { ctx.drawImage(o.day, x, y, w, h); if (P.a1 > 0.003) { ctx.globalAlpha = P.a1 * al; ctx.drawImage(o.eve, x, y, w, h); } }
    /* 夜：同じ絵を乗算で重ねて、さらに暗く（形のあるところだけ暗くなる） */
    if (P.n > 0.01 && !noDark) {
      ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.75 * P.n * al;
      ctx.drawImage(o.dusk, x, y, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }
  SC.xfade = xfade;

  SC.drawGround = function (ctx, P) {
    var y0 = gnd.y0, h = gnd.h;
    var a = U.sstep(0.2, 0.9, P.S);
    ctx.globalAlpha = 1;
    ctx.drawImage(a < 0.999 ? gnd.day : gnd.flat, 0, y0, L.W, h);
    if (a > 0.001 && a < 0.999) { ctx.globalAlpha = a; ctx.drawImage(gnd.flat, 0, y0, L.W, h); ctx.globalAlpha = 1; }
    if (P.gnd[0] < 0.995) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = U.css(P.gnd); ctx.fillRect(-1, y0, L.W + 2, h + 2);
      ctx.globalCompositeOperation = 'source-over';
    }
  };
  SC.drawBuildings = function (ctx, P, lamps) {
    var R = bld.day.R;
    xfade(ctx, bld, P, R.x, R.y, R.w, R.h);
    /* 窓あかり（夕方からひとつずつ） */
    if (lamps > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < SC.wins.length; i++) {
        var wv = SC.wins[i], on = U.sat((lamps - wv.r * 0.7) * 4) * (wv.r < 0.72 ? 1 : 0);
        if (on <= 0.01) continue;
        var al = (0.3 + 0.5 * U.hash2(i, 5, 77)) * on;
        if (wv.shop) {
          var sg = ctx.createLinearGradient(0, wv.y, 0, wv.y + wv.h);
          sg.addColorStop(0, 'rgba(255,205,130,' + (0.85 * al).toFixed(3) + ')'); sg.addColorStop(1, 'rgba(230,140,70,' + (0.35 * al).toFixed(3) + ')');
          ctx.fillStyle = sg;
        } else ctx.fillStyle = 'rgba(255,176,92,' + (0.8 * al).toFixed(3) + ')';
        ctx.fillRect(wv.x, wv.y, wv.w, wv.h);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  };
  SC.drawTrees = function (ctx, P, t) {
    for (var i = 0; i < trees.length; i++) {
      var tr = trees[i], sw = Math.sin(t * 0.6 + i * 2) * 0.004;
      ctx.save();
      ctx.translate(tr.sx, tr.sy); ctx.rotate(sw); ctx.translate(-tr.sx, -tr.sy);
      xfade(ctx, tr, P, tr.sx - tr.day.ox, tr.sy - tr.day.oy, tr.day.w, tr.day.h);
      ctx.restore();
    }
  };

  /* 街灯（鋳鉄の柱とランタン）：ベクターで描く */
  SC.drawLamps = function (ctx, P, lampsOn) {
    var m = U.mix3([1, 1, 1], P.gnd, 0.85);
    for (var i = 0; i < lamps.length; i++) {
      var lp = lamps[i], k = lp.k, x = lp.sx, y = lp.sy;
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
      var dark = U.css(U.mul3([0.13, 0.16, 0.15], m)), mid = U.css(U.mul3([0.26, 0.31, 0.29], m));
      /* 台 */
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-0.22, 0); ctx.lineTo(-0.16, -0.55); ctx.lineTo(0.16, -0.55); ctx.lineTo(0.22, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = mid; ctx.fillRect(-0.16, -0.55, 0.06, 0.5);
      /* 柱 */
      ctx.fillStyle = dark; ctx.fillRect(-0.055, -3.6, 0.11, 3.1);
      ctx.fillStyle = mid; ctx.fillRect(-0.055, -3.6, 0.03, 3.1);
      for (var r = 0; r < 3; r++) { ctx.fillStyle = dark; ctx.fillRect(-0.09, -1.0 - r * 1.1, 0.18, 0.06); }
      /* 腕と飾り */
      ctx.strokeStyle = dark; ctx.lineWidth = 0.04;
      ctx.beginPath(); ctx.moveTo(0, -3.4); ctx.quadraticCurveTo(-0.25, -3.5, -0.2, -3.25); ctx.moveTo(0, -3.4); ctx.quadraticCurveTo(0.25, -3.5, 0.2, -3.25); ctx.stroke();
      /* ランタン */
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-0.2, -3.62); ctx.lineTo(0.2, -3.62); ctx.lineTo(0.26, -3.7); ctx.lineTo(-0.26, -3.7); ctx.closePath(); ctx.fill();
      var glass = lampsOn > 0.02 ? U.css(U.mix3(U.mul3([0.62, 0.68, 0.72], m), [1.0, 0.86, 0.55], lampsOn)) : U.css(U.mul3([0.62, 0.68, 0.72], m));
      ctx.beginPath(); ctx.moveTo(-0.2, -3.7); ctx.lineTo(0.2, -3.7); ctx.lineTo(0.27, -4.18); ctx.lineTo(-0.27, -4.18); ctx.closePath();
      ctx.fillStyle = glass; ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 0.035; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -3.7); ctx.lineTo(0, -4.18); ctx.stroke();
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-0.32, -4.18); ctx.lineTo(0.32, -4.18); ctx.lineTo(0.08, -4.42); ctx.lineTo(-0.08, -4.42); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -4.47, 0.06, 0, TAU); ctx.fill();
      ctx.restore();
    }
  };
  /* 街灯のあかり（地面の光だまりと、ランタンのまわりのにじみ） */
  SC.drawLampGlow = function (ctx, lampsOn) {
    if (lampsOn < 0.01) return;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < lamps.length; i++) {
      var lp = lamps[i], k = lp.k, x = lp.sx, y = lp.sy, gy = y - 3.94 * k;
      var rg = ctx.createRadialGradient(x, gy, 0, x, gy, 2.2 * k);
      rg.addColorStop(0, 'rgba(255,210,140,' + (0.55 * lampsOn).toFixed(3) + ')');
      rg.addColorStop(0.2, 'rgba(255,170,90,' + (0.22 * lampsOn).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(255,150,80,0)');
      ctx.fillStyle = rg; ctx.fillRect(x - 2.2 * k, gy - 2.2 * k, 4.4 * k, 4.4 * k);
      ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.28);
      var pg = ctx.createRadialGradient(0, 0, 0, 0, 0, 3.4 * k);
      pg.addColorStop(0, 'rgba(255,190,110,' + (0.34 * lampsOn).toFixed(3) + ')');
      pg.addColorStop(1, 'rgba(255,170,90,0)');
      ctx.fillStyle = pg; ctx.fillRect(-3.4 * k, -3.4 * k, 6.8 * k, 6.8 * k);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  SC.lampsList = function () { return lamps; };
})(window);
