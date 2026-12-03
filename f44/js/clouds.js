/* 飛行機の離陸 — 夕方の雲（遠くに浮かぶ雲を、起動時に数値で絵にする）
   雲のかたち（こさ）と、光の通りやすさ（左・右・下から）を一度だけ計算し、
   太陽の高さが変わったら色だけ塗りなおす。 */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, cam = AP.cam, SK = AP.sky;
  var D = U.DEG;
  var CL = AP.clouds = { list: [] };
  var noise = U.makeNoise(4401);

  /* 絵のふちでは必ず 0（四角い線が出ないように） */
  function edge(u, v) { return U.sstep(0, 0.1, u) * U.sstep(1, 0.9, u) * U.sstep(0, 0.12, v) * U.sstep(1, 0.92, v); }
  /* かたちを作る。kind: 'cu'（わた雲）'sc'（横に広い雲のかたまり）'ci'（すじ雲） */
  function makeShape(kind, w, h, seed) {
    var r = U.rng(seed), n = w * h, den = new Float32Array(n), i, x, y;
    var ox = r() * 100, oy = r() * 100;
    if (kind === 'ci') {
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        var u = x / w, v = y / h;
        var env = Math.sin(Math.PI * u) * Math.exp(-Math.pow((v - 0.5 - 0.18 * Math.sin(u * 5 + ox)) / 0.24, 2));
        var nn = noise.fbm(u * 3 + ox, v * 14 + oy, 4) * 0.5 + 0.5;
        var st = noise.fbm(u * 9 + ox * 2, v * 3, 3) * 0.5 + 0.5;
        den[y * w + x] = U.sat((env * (0.55 + 0.6 * nn) * st - 0.18) * 1.6) * 0.7 * edge(u, v);
      }
      return den;
    }
    /* 底のそろった、もこもこの塊をいくつか並べる（絵のふちには届かない大きさで） */
    var blobs = [], nb = kind === 'cu' ? 4 + Math.floor(r() * 3) : 7 + Math.floor(r() * 5);
    var base = kind === 'cu' ? 0.8 : 0.7;
    var asp = w / h, sx = kind === 'cu' ? 2 : 2.6;
    for (i = 0; i < nb; i++) {
      var bx = 0.24 + 0.52 * (i / (nb - 1)) + r.range(-0.03, 0.03);
      var mid = 1 - Math.abs(bx - 0.5) * 2;
      var br = kind === 'cu' ? (0.17 + 0.2 * mid) * r.range(0.8, 1.15) : (0.16 + 0.15 * mid) * r.range(0.75, 1.2);
      /* 横にはみ出さない */
      br = Math.min(br, (Math.min(bx, 1 - bx) - 0.05) * asp / sx);
      blobs.push([bx, base - br * (kind === 'cu' ? 0.95 : 0.6) * r.range(0.75, 1.1), br]);
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var u2 = x / w, v2 = y / h, e = 0;
      for (i = 0; i < nb; i++) {
        var b = blobs[i], dx = (u2 - b[0]) * asp / sx, dy = (v2 - b[1]) / (kind === 'cu' ? 1 : 1.25);
        var q = 1 - (dx * dx + dy * dy) / (b[2] * b[2]);
        if (q > e) e = q;
      }
      var nz = noise.fbm(u2 * asp * 2.2 + ox, v2 * 2.6 + oy, 5);
      var nz2 = noise.fbm(u2 * asp * 7 + oy, v2 * 8 + ox, 3);
      var bottom = U.sstep(base + 0.05, base - 0.04, v2);
      /* ざらざらは塊のまわりだけ（外に雲のかけらを作らない） */
      var near = U.sat(e * 4 + 0.15);
      var dd = (e * 1.45 + (nz * 0.7 + nz2 * 0.2) * near - 0.24) * bottom;
      den[y * w + x] = U.sat(dd * 1.5) * edge(u2, v2);
    }
    return den;
  }

  /* 光の通りやすさ：方向 (lx, ly)［画素］へ数歩たどって、こさをためる */
  function transmit(den, w, h, lx, ly) {
    var out = new Float32Array(w * h), steps = 7;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var acc = 0, px = x, py = y;
      for (var s = 1; s <= steps; s++) {
        px += lx; py += ly;
        var ix = px | 0, iy = py | 0;
        if (ix < 0 || iy < 0 || ix >= w || iy >= h) break;
        acc += den[iy * w + ix];
      }
      out[y * w + x] = Math.exp(-acc * 0.75);
    }
    return out;
  }

  /* もこもこの向き：ぼかしたこさの傾き（光の来る方を向いた面が明るい） */
  function relief(c) {
    var w = c.sw, h = c.sh, den = c.den, n = w * h, bl = new Float32Array(n), tmp2 = new Float32Array(n), R = 3, x, y, k;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var s = 0, m = 0;
      for (k = -R; k <= R; k++) { var xx = x + k; if (xx >= 0 && xx < w) { s += den[y * w + xx]; m++; } }
      tmp2[y * w + x] = s / m;
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var s2 = 0, m2 = 0;
      for (k = -R; k <= R; k++) { var yy = y + k; if (yy >= 0 && yy < h) { s2 += tmp2[yy * w + x]; m2++; } }
      bl[y * w + x] = s2 / m2;
    }
    c.gx = new Float32Array(n); c.gy = new Float32Array(n);
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      var i = y * w + x;
      c.gx[i] = (bl[i + 1] - bl[i - 1]) * 4; c.gy[i] = (bl[i + w] - bl[i - w]) * 4;
    }
  }

  function Cloud(o) {
    this.kind = o.kind; this.x = o.x; this.y = o.y; this.z = o.z; this.wm = o.wm; this.hm = o.hm;
    /* 遊べる雲：'grey'（あめ雲）'white'（わた雲）'pink'（夕やけ雲） */
    this.play = o.play || ''; this.pop = 0; this.rain = o.play === 'grey' ? 0.22 : 0; this.vx = 0; this.vz = 0; this.fa = 1; this.inP = 0;
    var sw = o.kind === 'cu' ? 224 : o.kind === 'sc' ? 320 : 288, sh = o.kind === 'cu' ? 112 : o.kind === 'sc' ? 96 : 56;
    this.sw = sw; this.sh = sh;
    this.den = makeShape(o.kind, sw, sh, o.seed);
    var st = o.kind === 'ci' ? 2.5 : 3.2;
    this.tl = transmit(this.den, sw, sh, -st, st * 0.35);   /* 左下から */
    this.tr = transmit(this.den, sw, sh, st, st * 0.35);    /* 右下から */
    this.tb = transmit(this.den, sw, sh, 0, st);            /* 真下から */
    relief(this);
    this.pf = new Float32Array(sw * sh);
    for (var yy = 0; yy < sh; yy++) for (var xx = 0; xx < sw; xx++) this.pf[yy * sw + xx] = noise.fbm(xx / sw * 14 * sw / sh * 0.5 + o.seed % 97, yy / sh * 7, 3);
    this.cv = document.createElement('canvas'); this.cv.width = sw; this.cv.height = sh;
    this.cx = this.cv.getContext('2d');
    this.img = this.cx.createImageData(sw, sh);
    this.key = -1; this.age = 99;
  }

  CL.init = function () {
    var r = U.rng(2026), L = CL.list;
    L.length = 0;
    function add(kind, az, dist, alt, wm, hm) {
      L.push(new Cloud({ kind: kind, x: Math.sin(az) * dist, z: Math.cos(az) * dist, y: alt, wm: wm, hm: hm, seed: Math.floor(r() * 1e6) }));
    }
    var i, az;
    /* 西（夕日の方）：飛行機が上がっていく先。ひくい雲の間を通っていく */
    add('cu', -99 * D, 5600, 800, 1500, 480);
    add('cu', -93.5 * D, 4300, 160, 900, 300);
    add('sc', -104 * D, 6800, 280, 3400, 260);
    add('cu', -106 * D, 8400, 880, 2300, 650);
    add('sc', -87 * D, 7200, 1000, 2900, 640);
    add('cu', -113 * D, 10500, 1150, 2600, 760);
    add('sc', -98 * D, 13000, 1500, 5200, 900);
    add('sc', -76 * D, 12500, 1500, 4600, 900);
    add('sc', -124 * D, 15000, 1700, 5600, 1000);
    add('ci', -96 * D, 26000, 6500, 16000, 2200);
    add('ci', -66 * D, 30000, 7000, 18000, 2400);
    /* 北から東：夕日に照らされてもも色に光る */
    for (i = 0; i < 9; i++) {
      az = (-40 + i * 17 + r.range(-6, 6)) * D;
      var dist = r.range(9000, 22000);
      add(r() < 0.55 ? 'cu' : 'sc', az, dist, r.range(1300, 2300), r.range(1800, 4200), r.range(600, 1100));
    }
    add('ci', 20 * D, 28000, 6800, 17000, 2200);
    add('ci', 75 * D, 26000, 7200, 16000, 2000);
    add('sc', 110 * D, 16000, 2000, 5200, 1000);
    /* 遊べる雲（飛び立ったあと、さわると飛行機がくぐりにいく）。場所は placePlay で決める */
    CL.play = {};
    var pk = [['grey', 560, 250], ['white', 560, 340], ['pink', 700, 300]];
    for (i = 0; i < pk.length; i++) {
      var c = new Cloud({ kind: 'cu', x: 0, y: 0, z: 0, wm: pk[i][1], hm: pk[i][2], seed: 7100 + i * 977, play: pk[i][0] });
      L.push(c); CL.play[pk[i][0]] = c;
    }
    CL.placePlay(-1, -520);
  };

  /* 遊べる雲を、飛び立つ向き（dir：-1 西へ・+1 東へ）と、離陸のあたり x0 から決めた場所におく */
  CL.placePlay = function (dir, x0, fadeIn) {
    var P = CL.play, z0 = 205;
    /* [方位（飛ぶ向きから右へ＋）、きょり、高さ] */
    /* ふつうに飛ぶ道（西へ：左へゆるく曲がる／東へ：右へゆるく曲がる）にはかからない側に、まとめておく */
    var spec = dir < 0 ? { white: [14, 1800, 260], grey: [30, 2300, 220], pink: [8, 3000, 420] }
      : { white: [-14, 1800, 260], grey: [-30, 2300, 220], pink: [-8, 3000, 420] };
    var h0 = dir < 0 ? -90 * D : 90 * D;
    for (var k in spec) {
      var c = P[k], sp = spec[k], az = h0 + sp[0] * D;
      c.x = x0 + Math.sin(az) * sp[1]; c.z = z0 + Math.cos(az) * sp[1]; c.y = sp[2];
      c.pop = 0; c.vx = 0; c.vz = 0; c.inP = 0; c.rain = k === 'grey' ? 0.22 : 0;
      c.fa = fadeIn ? 0 : 1; c.age = 99;
    }
  };

  /* 雲の色：日の当たる色・かげの色 */
  var sunC = [0, 0, 0], ambC = [0, 0, 0], hazC = [0, 0, 0], tmp = [0, 0, 0];
  function bake(c) {
    var P = SK.pal;
    var dist = Math.sqrt(c.x * c.x + c.z * c.z), az = Math.atan2(c.x, c.z);
    /* 高い雲ほど、日が沈んでもしばらく照らされる */
    var dip = Math.sqrt(2 * c.y / 6.371e6);
    var se = SK.sunEl + dip;
    var lit = U.sstep(-0.6 * D, 0.8 * D, se);
    var redden = U.sstep(4 * D, -0.4 * D, se);
    sunC[0] = 1.35 * lit; sunC[1] = (0.80 - 0.42 * redden) * lit; sunC[2] = (0.55 - 0.30 * redden) * lit;
    /* 日の当たらない側：空の色を少し暗く */
    SK.color(Math.sin(az) * 0.95, 0.3, Math.cos(az) * 0.95, ambC);
    ambC[0] = ambC[0] * 0.5 + 0.03; ambC[1] = ambC[1] * 0.5 + 0.035; ambC[2] = ambC[2] * 0.6 + 0.06;
    /* 遠いほど、うしろの空の色にとける */
    var el = Math.atan2(c.y, dist);
    SK.color(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el), hazC);
    var haze = 1 - Math.exp(-dist / 45000);
    /* 太陽との位置：横（左右どちらから光るか）と、逆光ぐあい */
    var da = U.adiff(SK.sunAz, az);
    var side = Math.sin(da);                 /* +：太陽は雲の右 */
    var back = U.sat(Math.cos(da));          /* 1：雲の向こうに太陽 */
    var wl = U.sat(-side) * (1 - back * 0.7), wr = U.sat(side) * (1 - back * 0.7), wb = 1 - wl - wr;
    var front = 1 - back;
    var d = c.img.data, den = c.den, tl = c.tl, tr = c.tr, tb = c.tb, gx = c.gx, gy = c.gy, pf = c.pf, n = c.sw * c.sh, k = 0;
    var dk = c.kind === 'ci' ? 0.75 : 1;
    /* 遊べる雲の色：あめ雲は暗い灰色、わた雲は明るく、夕やけ雲はもも色に */
    var sk = 1, ak = [1, 1, 1], sc = [1, 1, 1], tint = null, tk = 0;
    if (c.play === 'grey') { sk = 0.5; ak = [0.82, 0.86, 0.98]; sc = [0.85, 0.95, 1.1]; dk = 1.15; }
    else if (c.play === 'white') { sk = 1.25; ak = [1.15, 1.15, 1.2]; sc = [0.9, 1.08, 1.25]; tint = [1, 1, 1]; tk = 0.42; }
    else if (c.play === 'pink') { sk = 1.3; ak = [1.1, 0.95, 1.05]; sc = [1.05, 0.82, 1.0]; tint = [1, 0.5, 0.76]; tk = 0.45; }
    /* 夜は、まっ白・もも色も ひかえめに */
    var tb0 = 0.28 + 0.72 * lit;
    /* 光の来る向き（絵の上で。y は下が＋） */
    var lx = U.clamp(side * 1.2, -0.8, 0.8) * (1 - back * 0.5), ly = 0.75;
    var ll = Math.sqrt(lx * lx + ly * ly); lx /= ll; ly /= ll;
    for (var i = 0; i < n; i++, k += 4) {
      var a = den[i];
      if (a < 0.004) { d[k + 3] = 0; continue; }
      /* 日は雲より低い：下から照らされる（底が明るく、上はかげ）。横からの光もまぜる */
      var l = tb[i] * (1 - wl - wr) + tl[i] * wl + tr[i] * wr;
      var lb = Math.pow(tb[i], 0.55);
      /* もこもこ：光の来る方（下と、太陽のある横）を向いた所が明るい */
      var rel = -(gx[i] * lx + gy[i] * ly);
      rel = rel > 1 ? 1 : rel < -1 ? -1 : rel;
      /* 逆光のときは、うすいふちが光る（銀のふち） */
      var rim = back * Math.pow(1 - a, 1.5) * 1.3 * (rel > -0.2 ? (rel + 0.2) * 0.85 : 0);
      var s = lb * (0.45 + 0.5 * back) + l * 0.2 + (0.3 + 0.7 * rel) * (0.42 - 0.25 * back) + front * 0.15 + rim;
      s *= 0.78 + 0.4 * (pf[i] + 0.5) * (0.5 + 0.5 * a);
      if (s < 0) s = 0;
      s *= sk;
      var cr = ambC[0] * ak[0] + sunC[0] * s * sc[0], cg = ambC[1] * ak[1] + sunC[1] * s * sc[1], cb = ambC[2] * ak[2] + sunC[2] * s * sc[2];
      cr += (hazC[0] - cr) * haze; cg += (hazC[1] - cg) * haze; cb += (hazC[2] - cb) * haze;
      tmp[0] = cr; tmp[1] = cg; tmp[2] = cb;
      var t = U.tone(tmp);
      if (tint) { var tv = tb0 * Math.min(1.05, 0.5 + 0.55 * s); t = [t[0] + (tint[0] * tv - t[0]) * tk, t[1] + (tint[1] * tv - t[1]) * tk, t[2] + (tint[2] * tv - t[2]) * tk]; }
      d[k] = t[0] * 255; d[k + 1] = t[1] * 255; d[k + 2] = t[2] * 255;
      d[k + 3] = Math.min(1, a * 1.3) * 255 * dk * (1 - haze * 0.5);
    }
    c.cx.putImageData(c.img, 0, 0);
  }

  CL.bakeAll = function () { for (var i = 0; i < CL.list.length; i++) { bake(CL.list[i]); CL.list[i].age = 0; } };
  /* 1フレームに少しずつ塗りなおす */
  var rr = 0;
  CL.update = function (dt, n) {
    var L = CL.list;
    for (var i = 0; i < L.length; i++) {
      var c = L[i];
      c.x += (7 + c.vx) * dt; c.z += c.vz * dt; c.age += dt;
      if (c.fa < 1) c.fa = Math.min(1, c.fa + dt / 3);
      if (c.pop > 0) c.pop += dt;
    }
    for (var j = 0; j < n; j++) { rr = (rr + 1) % L.length; if (L[rr].age > 0.6) { bake(L[rr]); L[rr].age = 0; } }
  };

  /* 画面に出す雲を奥から順に並べる */
  var p = {}, vis = [];
  CL.prepare = function () {
    vis.length = 0;
    var L = CL.list;
    for (var i = 0; i < L.length; i++) {
      var c = L[i];
      cam.proj(c.x, c.y + c.hm * 0.5, c.z, p);
      if (p.s <= 0) continue;
      var w = c.wm * p.s, h = c.hm * p.s;
      if (p.x + w < 0 || p.x - w > cam.W || p.y + h < 0 || p.y - h > cam.H) continue;
      c.sx = p.x; c.sy = p.y; c.w = w; c.h = h; c.d = p.d;
      vis.push(c);
    }
    vis.sort(function (a, b) { return b.d - a.d; });
    return vis;
  };
  /* 奥行き dMin より遠い（または近い）雲を描く */
  CL.draw = function (ctx, farThan, nearThan) {
    for (var i = 0; i < vis.length; i++) {
      var c = vis[i];
      if (c.d <= farThan || c.d > nearThan) continue;
      if (c.fa < 1) ctx.globalAlpha = c.fa;
      if (c.pop > 0) drawPop(ctx, c);
      else ctx.drawImage(c.cv, c.sx - c.w * 0.5, c.sy - c.h * 0.5, c.w, c.h);
      ctx.globalAlpha = 1;
    }
  };
  /* わた雲が、ぽこん・ぽこん・ぽこんと3つに分かれる */
  var POP = [[-0.42, 0.06, 0.58], [0.4, 0.1, 0.55], [0.02, -0.3, 0.5]];
  function drawPop(ctx, c) {
    var k = U.easeOut(c.pop / 2.2), a0 = ctx.globalAlpha;
    /* はじめに、もとの形がふくらんで消える */
    if (k < 1) {
      var sc0 = 1 + 0.18 * k;
      ctx.globalAlpha = a0 * (1 - k);
      ctx.drawImage(c.cv, c.sx - c.w * 0.5 * sc0, c.sy - c.h * 0.5 * sc0, c.w * sc0, c.h * sc0);
    }
    for (var i = 0; i < 3; i++) {
      var q = POP[i], sc = q[2] * (0.6 + 0.4 * k), bob = Math.sin(c.pop * 1.3 + i * 2) * 0.02 * c.h;
      ctx.globalAlpha = a0 * Math.min(1, k * 1.6);
      ctx.drawImage(c.cv, c.sx + q[0] * c.w * k - c.w * 0.5 * sc, c.sy + q[1] * c.h * k * 1.6 - c.h * 0.5 * sc + bob, c.w * sc, c.h * sc);
    }
    ctx.globalAlpha = a0;
  }

  /* あめ雲の下の雨（たてのすじ）。k：強さ。風で少しななめに */
  var rp = {}, rq = {};
  CL.drawRain = function (ctx, t, windV) {
    var c = CL.play && CL.play.grey;
    if (!c || c.rain < 0.02) return;
    cam.proj(c.x, c.y + c.hm * 0.28, c.z, rp);
    cam.proj(c.x, 0, c.z, rq);
    if (rp.s <= 0 || rq.s <= 0) return;
    var w = c.wm * 0.5 * rp.s, top = rp.y, bot = Math.max(rq.y, top + 4), hgt = bot - top;
    if (rp.x + w < 0 || rp.x - w > cam.W || bot < 0 || top > cam.H) return;
    var k = Math.min(1.6, c.rain) * c.fa, P = SK.pal;
    var col = U.tone(U.mix3(U.scale3(P.ambTop, 1.1), [0.75, 0.8, 0.9], 0.4));
    /* うすい雨のカーテン */
    var gr = ctx.createLinearGradient(0, top, 0, bot);
    gr.addColorStop(0, U.css(col, 0.2 * Math.min(1, k)));
    gr.addColorStop(1, U.css(col, 0.04 * Math.min(1, k)));
    ctx.fillStyle = gr;
    var sl = U.clamp(windV / 25, -0.4, 0.5) * hgt * 0.25;
    ctx.beginPath();
    ctx.moveTo(rp.x - w * 0.8, top); ctx.lineTo(rp.x + w * 0.8, top);
    ctx.lineTo(rp.x + w * 0.95 + sl, bot); ctx.lineTo(rp.x - w * 0.95 + sl, bot); ctx.closePath(); ctx.fill();
    /* 雨のすじ */
    var n = Math.round(14 + 46 * Math.min(1, k)), len = Math.max(3, hgt * 0.06);
    ctx.strokeStyle = U.css(U.tone(U.scale3(col, 1.15)), 0.32 * Math.min(1, k * 1.3));
    ctx.lineWidth = Math.max(0.7, Math.min(1.6, rp.s * 1.2));
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var fx = (Math.sin(i * 12.9898) * 43758.5453) % 1; fx = fx < 0 ? fx + 1 : fx;
      var ph = ((t * (0.9 + 0.3 * ((i * 7) % 5) / 5) + i * 0.137) % 1);
      var yy = top + ph * hgt, xx = rp.x + (fx - 0.5) * 1.8 * w * (0.85 + 0.15 * ph) + sl * ph;
      ctx.moveTo(xx, yy); ctx.lineTo(xx + sl / hgt * len, yy + len);
    }
    ctx.stroke();
  };
  /* 点 (x,y,z) がどれだけ雲にかくれているか（0..1）：飛行機が雲に入るとき */
  CL.cover = function (x, y, z) {
    var best = 0, L = CL.list;
    for (var i = 0; i < L.length; i++) {
      var c = L[i];
      if (c.kind === 'ci' || c.pop > 0) continue;
      var q = inside(c, x, y, z);
      if (q > best) best = q;
    }
    return U.sat(best * 2.5);
  };
  function inside(c, x, y, z) {
    /* 遊べる雲は、通りぬけやすいように少し大きめに */
    var e = c.play ? 1.25 : 1;
    var dx = (x - c.x) / (c.wm * 0.45 * e), dy = (y - (c.y + c.hm * 0.45)) / (c.hm * 0.5 * e), dz = (z - c.z) / (c.wm * 0.3 * e);
    return 1 - (dx * dx + dy * dy + dz * dz);
  }
  CL.coverOne = function (c, x, y, z) { return U.sat(inside(c, x, y, z) * 2.5); };
  /* 画面の点 (x,y) にある遊べる雲 */
  CL.hitPlay = function (x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < vis.length; i++) {
      var c = vis[i];
      if (!c.play || c.fa < 0.5) continue;
      var rx = Math.max(60, c.w * (c.pop > 0 ? 0.75 : 0.42)), ry = Math.max(50, c.h * 0.45);
      var dx = (x - c.sx) / rx, dy = (y - c.sy) / ry, d = dx * dx + dy * dy;
      if (d < 1 && d < bd) { bd = d; best = c; }
    }
    return best;
  };
})(window);
