/* 天文台の望遠鏡 — 空（夕焼け → 青い時間 → 夜）、太陽、細い月、雲、星、天の川、土星の点、流れ星
   S：時間帯（0=日の入りの直前、0.22=日の入りのすぐあと、0.5=青い時間、1=夜） */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view, L = OB.layout, cam = OB.cam;
  var SKY = OB.sky = { meteors: [], dawn: 0, boost: 0, phase: 0.2 };
  var hex = U.hex;

  /* ---------- 色のキーフレーム ---------- */
  function K(list) { return list.map(function (a) { return [a[0], typeof a[1] === 'string' ? hex(a[1]) : a[1]]; }); }
  var KZ = K([[0, '#3d5d96'], [0.22, '#2b4780'], [0.5, '#14265a'], [0.75, '#0a1536'], [1, '#050a19']]);
  var KU = K([[0, '#6886be'], [0.22, '#4a66a2'], [0.5, '#22387a'], [0.75, '#111f4a'], [1, '#08102a']]);
  var KM = K([[0, '#b09fc0'], [0.22, '#9480ac'], [0.5, '#44508e'], [0.75, '#1c295b'], [1, '#0b1534']]);
  var KL = K([[0, '#eeb08e'], [0.22, '#e0907e'], [0.5, '#866c93'], [0.75, '#36376a'], [1, '#131c3e']]);
  var KH = K([[0, '#ffcf8c'], [0.22, '#ffaa6c'], [0.5, '#dc8466'], [0.75, '#6a475c'], [1, '#232a47']]);
  var KG = K([[0, '#ffdca4'], [0.22, '#ff9e68'], [0.5, '#e0705c'], [0.75, '#8a4058'], [1, '#402846']]);
  var KGI = [[0, 1], [0.22, 0.78], [0.5, 0.38], [0.75, 0.1], [1, 0]];
  var KBELT = [[0, 0.45], [0.2, 0.55], [0.4, 0.22], [0.6, 0]];

  /* 仰角（度）ごとの色の止まり */
  var ELEV = [0, 4, 12, 28, 70];

  SKY.pal = function (S) {
    var p = {
      S: S,
      zen: U.keyed(KZ, S, true), up: U.keyed(KU, S, true), mid: U.keyed(KM, S, true),
      low: U.keyed(KL, S, true), hor: U.keyed(KH, S, true),
      glow: U.keyed(KG, S, true), glowI: U.keyed(KGI, S), belt: U.keyed(KBELT, S),
      stars: U.sstep(0.28, 0.95, S),
      sunE: 4.2 + (L.land ? 0 : 1.6) - S * 20,           /* 太陽の仰角（度） */
      sunAz: SKY.dawn > 0.5 ? -52 : 52   /* 太陽の方位（見ている向きから右へ、度）。夜明けは左から */
    };
    p.stops = [p.hor, p.low, p.mid, p.up, p.zen];
    return p;
  };

  /* 空の明るさ（ドームの光の計算にも使う）。dir は単位ベクトル（x 右、y 上、z 向こう） */
  SKY.radiance = function (p, x, y, z, out) {
    var e = Math.asin(U.clamp(y, -1, 1)) / U.D2R, c;
    if (e < 0) {
      /* 地面：暗い草地に空の光が少し */
      var k = U.sat(-e / 20);
      out[0] = p.hor[0] * 0.16 * (1 - k * 0.4); out[1] = p.hor[1] * 0.17 * (1 - k * 0.4); out[2] = p.hor[2] * 0.14 * (1 - k * 0.4);
      return out;
    }
    var i = 1; while (i < ELEV.length - 1 && e > ELEV[i]) i++;
    var t = U.sat((e - ELEV[i - 1]) / (ELEV[i] - ELEV[i - 1])); t = t * t * (3 - 2 * t);
    var a = p.stops[i - 1], b = p.stops[i];
    out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t;
    /* 太陽のほうの明るい光 */
    var sa = p.sunAz * U.D2R, se = Math.max(p.sunE, -6) * U.D2R;
    var sx = Math.cos(se) * Math.sin(sa), sy = Math.sin(se), sz = Math.cos(se) * Math.cos(sa);
    var d = x * sx + y * sy + z * sz;
    var gl = p.glowI * (0.9 * Math.pow(Math.max(0, d), 4) * Math.exp(-e / 16) + 0.4 * Math.exp(-e / 9) * Math.max(0, d));
    out[0] += p.glow[0] * gl; out[1] += p.glow[1] * gl; out[2] += p.glow[2] * gl;
    /* 反対側の「ビーナスの帯」（もも色） */
    if (p.belt > 0) {
      var bb = p.belt * Math.max(0, -d) * Math.exp(-Math.pow((e - 9) / 6, 2)) * 0.35;
      out[0] += 0.95 * bb; out[1] += 0.55 * bb; out[2] += 0.6 * bb;
    }
    return out;
  };

  /* ---------- 画面の配置 ---------- */
  var stars = [], faintCv = null, mwCv = null, sprites = [], noiseCv = null, clouds = [];
  SKY.kpx = 1;   /* 1ラジアンの画面の高さ */

  SKY.resize = function () {
    var W = V.W, H = V.H;
    SKY.kpx = Math.max(H, W * 0.75) * 1.05;
    /* 縦長では、スギの木にかくれないよう、ドームとスギのあいだに沈む */
    SKY.sunX = W * (L.land ? 0.9 : 0.718);
    makeStars();
    makeMilkyWay();
    makeClouds();
  };
  /* 太陽のある側（夕方は右、夜明けは左） */
  SKY.glowX = function () { return SKY.dawn > 0.5 ? V.W * 0.1 : SKY.sunX; };
  SKY.elevY = function (eDeg) { return L.horizon - Math.tan(eDeg * U.D2R) * SKY.kpx; };
  SKY.yElev = function (y) { return Math.atan((L.horizon - y) / SKY.kpx) / U.D2R; };

  SKY.init = function () {
    /* 星の絵（4色） */
    var cols = [[0.75, 0.85, 1], [1, 1, 1], [1, 0.95, 0.82], [1, 0.8, 0.6]];
    for (var c = 0; c < cols.length; c++) {
      var cv = U.canvas(32, 32), x = cv.getContext('2d');
      var gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
      var col = cols[c];
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.1, U.css(col, 0.95));
      gr.addColorStop(0.22, U.css(col, 0.35));
      gr.addColorStop(0.5, U.css(col, 0.07));
      gr.addColorStop(1, U.css(col, 0));
      x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
      sprites.push(cv);
    }
    /* 空のしま模様（色の段）を消すための、ごく小さなざらつき */
    noiseCv = U.canvas(128, 128);
    var nx = noiseCv.getContext('2d'), id = nx.createImageData(128, 128), r = U.rng(99);
    for (var i = 0; i < id.data.length; i += 4) {
      var v = r() < 0.5 ? 0 : 255;
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = Math.round(r() * 9);
    }
    nx.putImageData(id, 0, 0);
    SKY.noisePat = null;
  };

  /* 天の川の中心線（画面の座標）：左の地平線から右上へ */
  function mwLine() {
    var W = V.W, H = V.H;
    return { x0: -0.05 * W, y0: L.horizon + 0.02 * H, x1: 0.95 * W, y1: -0.12 * H, w: Math.max(W, H) * 0.075 };
  }
  function mwDist(x, y, M) {
    var dx = M.x1 - M.x0, dy = M.y1 - M.y0, l = Math.sqrt(dx * dx + dy * dy);
    var t = ((x - M.x0) * dx + (y - M.y0) * dy) / (l * l);
    var px = M.x0 + dx * t, py = M.y0 + dy * t;
    var s = ((x - px) * -dy + (y - py) * dx) / l;
    return { t: t, s: s };
  }

  function makeStars() {
    var W = V.W, H = V.H, r = U.rng(2026), M = mwLine();
    stars = [];
    var top = -H * 0.05, bot = L.horizon + 4, area = W * (bot - top);
    var N = Math.round(560 * area / (1366 * 700));
    function add(x, y, m) {
      var e = SKY.yElev(y); if (e < 0.3) return;
      var air = 1 / Math.max(0.06, Math.sin((e + 1.5) * U.D2R));
      m += 0.22 * (air - 1) + 1.6 * Math.exp(-e / 5);   /* 地平線の近くは暗い */
      if (m > 6.4) return;
      var bv = r(), col = bv < 0.18 ? 0 : bv < 0.62 ? 1 : bv < 0.86 ? 2 : 3;
      stars.push({ x: x, y: y, m: m, e: e, col: col, ph: r() * 100, f: 0.7 + r() * 1.6, ap: r() < 0.5 ? 1 : 0 });
    }
    for (var i = 0; i < N; i++) {
      var m = 6.3 + Math.log(r() || 1e-6) / Math.LN10 / 0.42;
      if (m < -0.6) m = -0.6 + r();
      add(r() * W, top + r() * (bot - top), m);
    }
    /* 天の川のなかは、うすい星がたくさん */
    for (i = 0; i < N * 0.9; i++) {
      var t = r(), s = r.gauss() * M.w * 0.5;
      var dx = M.x1 - M.x0, dy = M.y1 - M.y0, l = Math.sqrt(dx * dx + dy * dy);
      add(M.x0 + dx * t + (-dy / l) * s, M.y0 + dy * t + (dx / l) * s, 5.2 + r() * 1.2);
    }
    stars.sort(function (a, b) { return a.m - b.m; });
    /* うすい星は1枚の絵にまとめる */
    var q = Math.min(V.dpr, 1.5);
    faintCv = U.canvas(W * q, (bot - top) * q);
    var x = faintCv.getContext('2d');
    x.setTransform(q, 0, 0, q, 0, -top * q);
    SKY.faintTop = top; SKY.faintQ = q;
    var bright = [];
    for (i = 0; i < stars.length; i++) {
      var st = stars[i];
      if (st.m < 3.6) { bright.push(st); continue; }
      var a = U.clamp(Math.pow(10, -0.4 * (st.m - 3.6)) * 0.85, 0.06, 0.85);
      var cc = st.col === 0 ? '200,215,255' : st.col === 3 ? '255,220,190' : st.col === 2 ? '255,245,225' : '255,255,255';
      x.fillStyle = 'rgba(' + cc + ',' + a.toFixed(3) + ')';
      var sz = st.m < 4.6 ? 1.35 : 1.0;
      x.fillRect(st.x - sz / 2, st.y - sz / 2, sz, sz);
    }
    stars = bright;
  }

  function makeMilkyWay() {
    var W = V.W, H = V.H, M = mwLine();
    var n = U.makeNoise(17), w = 360, h = Math.round(360 * H / W);
    mwCv = U.canvas(w, h);
    var x = mwCv.getContext('2d'), id = x.createImageData(w, h), d = id.data;
    var sc = 360 / W;
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) {
      var px = (i + 0.5) / w * W, py = (j + 0.5) / h * H;
      var q = mwDist(px, py, M), s = q.s / M.w;
      /* 帯のはば：場所によって太さがかわる */
      var wv = 1 + 0.35 * n(q.t * 3, 7);
      var band = Math.exp(-s * s * 1.3 / (wv * wv)) * (0.45 + 0.55 * U.sat(q.t * 1.4));
      if (band < 0.01) continue;
      /* むら：雲のようなかたまり（向きをもたない） */
      var cl = 0.5 + 0.5 * n.fbm(px * sc / 18, py * sc / 18, 5) + 0.35 * n.fbm(px * sc / 6, py * sc / 6, 3);
      /* 暗い筋（ちりの帯）：中心のすこし片側にそって、ところどころ切れる */
      var lanePos = s - 0.12 - 0.3 * n(q.t * 4, 3);
      var lane = 1 - 0.75 * Math.exp(-lanePos * lanePos / 0.03) * U.sat(0.4 + n.fbm(px * sc / 10, py * sc / 10, 3) * 1.6);
      var b = band * U.clamp(cl, 0, 1.6) * lane;
      var o = (j * w + i) * 4;
      d[o] = 232; d[o + 1] = 226 + 10 * s; d[o + 2] = 214 + 30 * Math.abs(s);
      d[o + 3] = Math.round(U.clamp(b * 0.85, 0, 1) * 255);
    }
    x.putImageData(id, 0, 0);
  }

  /* 雲：うすく横にのびた雲の形（白い型）を作り、色は時間帯ごとに塗りなおす */
  function makeClouds() {
    var W = V.W, n = U.makeNoise(41);
    clouds = [];
    var defs = L.land
      ? [[0.62, 3.2, 0.5, 0.11, 0], [0.9, 7.5, 0.42, 0.09, 1], [0.3, 11, 0.36, 0.07, 2], [0.74, 15, 0.3, 0.05, 3]]
      : [[0.55, 3.6, 0.6, 0.06, 0], [0.88, 8, 0.5, 0.05, 1], [0.32, 13, 0.45, 0.04, 2]];
    for (var k = 0; k < defs.length; k++) {
      var D = defs[k], cw = Math.round(W * D[2]), ch = Math.round(W * D[3]);
      var q = 0.5, w = Math.max(8, Math.round(cw * q)), h = Math.max(4, Math.round(ch * q));
      var base = U.canvas(w, h), rim = U.canvas(w, h);
      var bd = base.getContext('2d').createImageData(w, h), rd = rim.getContext('2d').createImageData(w, h);
      for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) {
        var u = i / w, v = j / h;
        var env = Math.sin(Math.PI * u) * Math.exp(-Math.pow((v - 0.5) / 0.26, 2));
        var f = n.fbm(u * 7 + k * 5, v * 2.2 + k, 5) * 0.9 + n.fbm(u * 18 + k, v * 5, 3) * 0.35;
        var a = U.sat((env * 1.3 + f - 0.55) * 2.2);
        /* 下のふち（夕日に照らされるところ） */
        var below = U.sat((env * 1.3 + n.fbm(u * 7 + k * 5, (v - 0.12) * 2.2 + k, 5) * 0.9 + n.fbm(u * 18 + k, (v - 0.12) * 5, 3) * 0.35 - 0.55) * 2.2);
        var rr = U.sat(a - below * 0.85) * U.sat(v * 1.6);
        var o = (j * w + i) * 4;
        bd.data[o] = bd.data[o + 1] = bd.data[o + 2] = 255; bd.data[o + 3] = Math.round(a * 255);
        rd.data[o] = rd.data[o + 1] = rd.data[o + 2] = 255; rd.data[o + 3] = Math.round(U.sat(rr * 1.6 + a * 0.25) * a * 255);
      }
      base.getContext('2d').putImageData(bd, 0, 0); rim.getContext('2d').putImageData(rd, 0, 0);
      clouds.push({ x: W * D[0], e: D[1], w: cw, h: ch, base: base, rim: rim, tb: U.canvas(w, h), tr: U.canvas(w, h), key: -1, drift: (k % 2 ? 1 : -1) * (1.5 + k) });
    }
  }
  function tint(src, dst, col) {
    var x = dst.getContext('2d');
    x.globalCompositeOperation = 'copy'; x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, dst.width, dst.height);
    x.globalCompositeOperation = 'source-over';
  }

  var KCB = K([[0, '#a395ae'], [0.22, '#8a7698'], [0.5, '#3c4170'], [0.75, '#161d3e'], [1, '#0a1029']]);
  var KCR = K([[0, '#ffc596'], [0.22, '#ff8c6e'], [0.5, '#b56a7a'], [0.75, '#3a2f50'], [1, '#0d1430']]);
  var KCA = [[0, 0.95], [0.5, 0.85], [0.8, 0.45], [1, 0.25]];

  /* ---------- 描く ---------- */
  var tmp = [0, 0, 0];
  SKY.drawSky = function (ctx, p) {
    var W = V.W, H = V.H;
    cam.layer(ctx, 0);
    var top = -H * 0.6, bot = L.horizon + H * 0.6;
    var gr = ctx.createLinearGradient(0, bot, 0, top);
    function stop(e) { var y = SKY.elevY(e); return U.clamp((bot - y) / (bot - top), 0, 1); }
    gr.addColorStop(0, U.css(p.hor));
    for (var i = 0; i < ELEV.length; i++) gr.addColorStop(stop(ELEV[i]), U.css(p.stops[i]));
    ctx.fillStyle = gr;
    ctx.fillRect(-W, top, W * 3, bot - top);
    /* 太陽のほうの光 */
    var sx = SKY.glowX(), sy = SKY.elevY(Math.max(p.sunE, -3));
    if (p.glowI > 0.01) {
      var R = Math.max(W, H) * 0.9;
      var rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, R);
      rg.addColorStop(0, U.css(p.glow, 0.55 * p.glowI));
      rg.addColorStop(0.12, U.css(p.glow, 0.3 * p.glowI));
      rg.addColorStop(0.4, U.css(p.glow, 0.1 * p.glowI));
      rg.addColorStop(1, U.css(p.glow, 0));
      ctx.fillStyle = rg;
      ctx.save(); ctx.translate(sx, sy); ctx.scale(1.6, 0.62); ctx.translate(-sx, -sy);
      ctx.fillRect(sx - R, sy - R, R * 2, R * 2);
      ctx.restore();
    }
    /* 反対側（左）：地球の影の青い帯と、その上のもも色の帯（ビーナスの帯） */
    if (p.belt > 0.01) {
      var hh = SKY.elevY(0) - SKY.elevY(16);
      var bx = SKY.dawn > 0.5 ? W * 1.08 : -W * 0.08;
      band(ctx, bx, SKY.elevY(8.5), W * 1.05, hh * 0.55, '238,150,170', 0.3 * p.belt);
      band(ctx, bx, SKY.elevY(0.5), W * 0.95, hh * 0.28, '72,82,138', 0.32 * p.belt);
    }
  };
  function band(ctx, cx, cy, rx, ry, rgb, a) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(rx, ry);
    var rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    rg.addColorStop(0, 'rgba(' + rgb + ',' + a.toFixed(3) + ')');
    rg.addColorStop(0.55, 'rgba(' + rgb + ',' + (a * 0.45).toFixed(3) + ')');
    rg.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = rg; ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  /* 太陽：地平線の近くでは少しつぶれて見える */
  SKY.drawSun = function (ctx, p) {
    if (p.sunE < -1.2 || SKY.dawn > 0.5) return;
    cam.layer(ctx, 0);
    var q = SKY.sunPos(p), sx = q.x, sy = q.y, r = q.r;
    var hg = ctx.createRadialGradient(sx, sy, r * 0.5, sx, sy, r * 7);
    hg.addColorStop(0, 'rgba(255,236,190,0.8)'); hg.addColorStop(0.3, 'rgba(255,200,130,0.25)'); hg.addColorStop(1, 'rgba(255,170,110,0)');
    ctx.fillStyle = hg; ctx.fillRect(sx - r * 7, sy - r * 7, r * 14, r * 14);
    var dg = ctx.createLinearGradient(0, sy - r, 0, sy + r);
    dg.addColorStop(0, '#fff6dc'); dg.addColorStop(0.6, '#ffe0a0'); dg.addColorStop(1, '#ffb868');
    ctx.fillStyle = dg;
    ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.9, 0, 0, U.TAU); ctx.fill();
  };

  /* 太陽・月の位置（層0の座標）。子どもがさわりやすいように、本物より少し大きく描く */
  SKY.sunPos = function (p) { return { x: SKY.sunX, y: SKY.elevY(p.sunE), r: 0.36 * U.D2R * SKY.kpx * 2 }; };
  SKY.sunUp = function (p) { return p.sunE > -0.5 && SKY.dawn < 0.5; };
  SKY.moonPos = function (p) {
    var e = 26 - 10 * p.S;
    return { x: V.W * (L.land ? 0.3 : 0.24), y: SKY.elevY(e), r: Math.max(9, 0.27 * U.D2R * SKY.kpx * 3), e: e };
  };
  SKY.brightStars = function () { return stars; };

  SKY.drawClouds = function (ctx, p, t) {
    var S = p.S, a = U.keyed(KCA, S);
    if (a < 0.02) return;
    var key = Math.round(S * 200);
    cam.layer(ctx, 0.02);
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      if (c.key !== key) {
        /* 太陽に近い雲ほど、下のふちが明るい */
        var near = U.sat(1 - Math.abs(c.x - SKY.glowX()) / (V.W * 0.8));
        var rimc = U.mix3(U.keyed(KCB, S, true), U.keyed(KCR, S, true), 0.55 + 0.45 * near);
        tint(c.base, c.tb, U.css(U.keyed(KCB, S, true)));
        tint(c.rim, c.tr, U.css(rimc));
        c.key = key;
      }
      var x = c.x + c.drift * t * 0.6 - c.w / 2, y = SKY.elevY(c.e) - c.h / 2;
      ctx.globalAlpha = a * (1 - 0.35 * U.sat(c.e / 18));
      ctx.drawImage(c.tb, x, y, c.w, c.h);
      ctx.drawImage(c.tr, x, y, c.w, c.h);
    }
    ctx.globalAlpha = 1;
  };

  /* 月：夜ごとに形がかわる（三日月 → 半月 → 満月）。細いときは地球照で暗いところもうっすら見える */
  SKY.drawMoon = function (ctx, p) {
    var S = p.S, q = SKY.moonPos(p);
    if (q.e < -1.5) return;
    cam.layer(ctx, 0.01);
    var x = q.x, y = q.y, r = q.r, ph = SKY.phase;
    var vis = U.sstep(0.02, 0.2, S) * 0.9 + 0.1;
    /* 月のまわりのうすい光（満ちているほど広い） */
    var hr = r * (6 + 4 * ph);
    var hg = ctx.createRadialGradient(x, y, r, x, y, hr);
    hg.addColorStop(0, 'rgba(255,240,210,' + ((0.12 + 0.14 * ph) * vis).toFixed(3) + ')'); hg.addColorStop(1, 'rgba(255,240,210,0)');
    ctx.fillStyle = hg; ctx.fillRect(x - hr, y - hr, hr * 2, hr * 2);
    /* 地球照（細いときだけ） */
    if (ph < 0.45) {
      ctx.fillStyle = 'rgba(120,130,150,' + (0.22 * U.sstep(0.15, 0.6, S) * (1 - ph * 2)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
    }
    /* 光っている部分：太陽のほう（右下）が明るい */
    var ang = Math.atan2(SKY.elevY(p.sunE) - y, SKY.sunX - x);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    SKY.litPath(ctx, r, ph);
    ctx.fillStyle = 'rgba(255,246,222,' + (0.55 + 0.45 * vis).toFixed(3) + ')';
    ctx.fill();
    /* 満月に近いときは、うさぎの模様（海）がうっすら */
    if (ph > 0.7) {
      ctx.rotate(-ang);
      ctx.fillStyle = 'rgba(150,140,125,' + (0.35 * vis * U.sstep(0.7, 0.95, ph)).toFixed(3) + ')';
      for (var i = 0; i < MARIA.length; i++) { var m = MARIA[i]; ctx.beginPath(); ctx.ellipse(m[0] * r, m[1] * r, m[2] * r, m[3] * r, m[4], 0, U.TAU); ctx.fill(); }
    }
    ctx.restore();
  };
  /* 光っている形（右がわが光る）。ph：0=新月、0.5=半月、1=満月 */
  SKY.litPath = function (ctx, r, ph) {
    ctx.beginPath();
    if (ph >= 0.98) { ctx.arc(0, 0, r, 0, U.TAU); return; }
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    var rx = r * Math.abs(1 - 2 * ph);
    if (ph < 0.5) ctx.ellipse(0, 0, Math.max(0.01, rx), r, 0, Math.PI / 2, -Math.PI / 2, true);
    else ctx.ellipse(0, 0, Math.max(0.01, rx), r, 0, Math.PI / 2, Math.PI * 1.5, false);
    ctx.closePath();
  };
  /* 月の海（うさぎのもちつきに見える形）：[x, y, rx, ry, 回転]（月の半径=1） */
  var MARIA = SKY.MARIA = [
    [-0.32, -0.38, 0.2, 0.13, 0.5], [-0.12, -0.5, 0.1, 0.16, -0.3], [0.05, -0.18, 0.24, 0.17, 0.2],
    [-0.38, 0.02, 0.16, 0.2, 0.1], [0.3, -0.02, 0.16, 0.13, -0.4], [0.12, 0.28, 0.2, 0.12, 0.3], [-0.18, 0.38, 0.12, 0.09, 0]
  ];

  SKY.drawMilkyWay = function (ctx, p) {
    var a = U.sstep(0.6, 1, p.S) * 0.24 * (1 + 0.6 * SKY.boost);
    if (a < 0.01) return;
    cam.layer(ctx, 0);
    ctx.globalAlpha = a; ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(mwCv, 0, 0, V.W, V.H);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };

  /* 星：うすい星は1枚の絵、明るい星は1つずつまたたく */
  SKY.drawStars = function (ctx, p, t) {
    var vis = p.stars;
    if (vis < 0.01) return;
    cam.layer(ctx, 0);
    ctx.globalAlpha = U.sat(U.sstep(0.35, 1, vis) * (1 + 0.5 * SKY.boost));
    ctx.drawImage(faintCv, 0, SKY.faintTop, V.W, faintCv.height / SKY.faintQ);
    if (SKY.boost > 0.01) { ctx.globalAlpha = 0.5 * SKY.boost * vis; ctx.drawImage(faintCv, 0.5, SKY.faintTop + 0.5, V.W, faintCv.height / SKY.faintQ); }
    var lim = 0.6 + 4.2 * vis + 0.8 * SKY.boost;   /* だんだん暗い星まで見えてくる（ランプを消すともっと） */
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      if (s.m > lim) break;
      var f = Math.pow(10, -0.4 * (s.m - 1)), fade = U.sat((lim - s.m) / 0.8);
      /* またたき：地平線に近いほど大きい */
      var amp = 0.2 + 0.55 * Math.exp(-s.e / 12);
      var tw = 1 + amp * (Math.sin(t * 7.1 * s.f + s.ph) * 0.55 + Math.sin(t * 13.3 * s.f + s.ph * 1.7) * 0.3 + Math.sin(t * 3.1 + s.ph * 2.3) * 0.25);
      tw = Math.max(0.15, tw);
      var col = s.col;
      if (s.m < 1.5 && s.e < 14 && Math.sin(t * 9 * s.f + s.ph * 3) > 0.6) col = (col + 2) % 4;   /* 低い明るい星は色もちらつく */
      var sz = 5 + 9 * Math.pow(f, 0.35);
      ctx.globalAlpha = U.clamp(0.25 + 0.75 * Math.pow(f, 0.5), 0, 1) * fade * vis * Math.min(1.2, tw);
      ctx.drawImage(sprites[col], s.x - sz / 2, s.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  };

  /* 土星：またたかない、少し黄色い明るい点 */
  SKY.drawSaturn = function (ctx, p, t, boost) {
    var a = U.sstep(0.2, 0.42, p.S);
    if (a < 0.01) return;
    cam.layer(ctx, 0);
    var x = L.satX, y = L.satY, sz = 13 + 4 * (boost || 0);
    ctx.globalAlpha = a;
    ctx.drawImage(sprites[2], x - sz / 2, y - sz / 2, sz, sz);
    ctx.drawImage(sprites[2], x - sz * 0.3, y - sz * 0.3, sz * 0.6, sz * 0.6);
    ctx.globalAlpha = 1;
  };

  /* 流れ星 */
  SKY.meteor = function (x, y) {
    var r = Math.random, ang = (L.land ? 0.55 : 0.75) * Math.PI + (r() - 0.5) * 0.7;
    if (x === undefined) { x = V.W * (0.2 + 0.7 * r()); y = V.H * (0.05 + 0.25 * r()); }
    var sp = Math.max(V.W, V.H) * (0.5 + 0.35 * r());
    SKY.meteors.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, t: 0, d: 0.55 + 0.35 * r(), b: 0.7 + 0.3 * r() });
  };
  SKY.updateMeteors = function (dt) {
    for (var i = SKY.meteors.length - 1; i >= 0; i--) {
      var m = SKY.meteors[i]; m.t += dt;
      if (m.t > m.d) SKY.meteors.splice(i, 1);
    }
  };
  SKY.drawMeteors = function (ctx) {
    if (!SKY.meteors.length) return;
    cam.layer(ctx, 0);
    ctx.lineCap = 'round';
    for (var i = 0; i < SKY.meteors.length; i++) {
      var m = SKY.meteors[i], k = m.t / m.d;
      var hx = m.x + m.vx * m.t, hy = m.y + m.vy * m.t;
      var tl = Math.min(m.t, 0.22), tx = hx - m.vx * tl, ty = hy - m.vy * tl;
      var a = Math.sin(Math.PI * Math.min(1, k * 1.15)) * m.b;
      var gr = ctx.createLinearGradient(tx, ty, hx, hy);
      gr.addColorStop(0, 'rgba(200,220,255,0)'); gr.addColorStop(0.8, 'rgba(225,235,255,' + (0.5 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,255,255,' + a.toFixed(3) + ')');
      ctx.strokeStyle = gr; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.globalAlpha = a; ctx.drawImage(sprites[1], hx - 5, hy - 5, 10, 10); ctx.globalAlpha = 1;
    }
  };

  /* 空のざらつき（色の段を目立たなくする） */
  SKY.dither = function (ctx) {
    if (!SKY.noisePat) SKY.noisePat = ctx.createPattern(noiseCv, 'repeat');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = SKY.noisePat;
    ctx.fillRect(0, 0, V.canvas.width, Math.min(V.canvas.height, (L.horizon + 40) * V.dpr * 1.5));
  };
})(window);
