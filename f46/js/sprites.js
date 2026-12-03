/* 大型フェリーの出港 — 光・煙・泡・雲の絵（起動時に作っておく） */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, TAU = U.TAU;
  var S = FE.spr = { puffs: [], foams: [], clouds: [], glows: {} };

  /* もこもこの煙：小さな丸をたくさん重ね、下を影に */
  function puff(seed, size, o) {
    var c = U.canvas(size, size), x = c.getContext('2d'), r = U.rng(seed), h = size / 2;
    for (var i = 0; i < o.n; i++) {
      var a = r() * TAU, d = Math.pow(r(), o.spread) * size * o.rad;
      var bx = h + Math.cos(a) * d, by = h + Math.sin(a) * d * 0.85;
      var br = size * (o.b0 + r() * o.b1);
      var dd = Math.hypot(bx - h, by - h);
      if (dd + br > h * 0.98) br = Math.max(size * 0.05, h * 0.98 - dd);
      var gr = x.createRadialGradient(bx, by, 0, bx, by, br), al = o.alpha * (0.6 + r() * 0.4);
      gr.addColorStop(0, 'rgba(255,255,255,' + al.toFixed(3) + ')');
      gr.addColorStop(o.core, 'rgba(255,255,255,' + (al * 0.7).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(bx, by, br, 0, TAU); x.fill();
    }
    x.globalCompositeOperation = 'source-atop';
    var lg = x.createLinearGradient(size * 0.3, size * 0.15, size * 0.65, size * 0.95);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.5, U.rgb(o.shade, o.shadeA * 0.35));
    lg.addColorStop(1, U.rgb(o.shade, o.shadeA));
    x.fillStyle = lg; x.fillRect(0, 0, size, size);
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  /* 泡：白いまだら（横長の楕円にして水面に寝かせる） */
  function foam(seed, size) {
    var c = U.canvas(size, size), x = c.getContext('2d'), r = U.rng(seed), h = size / 2;
    for (var i = 0; i < 70; i++) {
      var a = r() * TAU, d = Math.pow(r(), 0.55) * h * 0.82;
      var bx = h + Math.cos(a) * d, by = h + Math.sin(a) * d;
      var br = size * (0.03 + r() * 0.09) * (1 - 0.5 * d / h);
      var al = (0.35 + r() * 0.5) * (1 - 0.6 * d / h);
      var gr = x.createRadialGradient(bx, by, 0, bx, by, br);
      gr.addColorStop(0, 'rgba(255,255,255,' + al.toFixed(3) + ')');
      gr.addColorStop(0.6, 'rgba(255,255,255,' + (al * 0.6).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(bx, by, br, 0, TAU); x.fill();
    }
    /* すじ状の泡のレース */
    x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = size * 0.012;
    for (var k = 0; k < 14; k++) {
      var cx = h + (r() - 0.5) * size * 0.7, cy = h + (r() - 0.5) * size * 0.7, rr = size * (0.04 + r() * 0.12);
      x.beginPath(); x.arc(cx, cy, rr, r() * TAU, r() * TAU + 2 + r() * 2.5); x.stroke();
    }
    return c;
  }

  /* まるい光 */
  function glow(rgb, size, core) {
    var c = U.canvas(size, size), x = c.getContext('2d'), h = size / 2;
    var gr = x.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(core || 0.06, U.rgb([Math.min(255, rgb[0] + 60), Math.min(255, rgb[1] + 60), Math.min(255, rgb[2] + 60)], 1));
    gr.addColorStop(0.16, U.rgb(rgb, 0.7));
    gr.addColorStop(0.38, U.rgb(rgb, 0.22));
    gr.addColorStop(0.7, U.rgb(rgb, 0.05));
    gr.addColorStop(1, U.rgb(rgb, 0));
    x.fillStyle = gr; x.fillRect(0, 0, size, size);
    return c;
  }
  /* やわらかい光の輪（中心から外へなだらか） */
  function soft(size) {
    var c = U.canvas(size, size), x = c.getContext('2d'), h = size / 2;
    var gr = x.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, size, size);
    return c;
  }

  /* 雲：横に長いかたまり。body（形）と top（上が明るい）と bot（下が明るい：夕日）の3枚
     ふちの線（高さの形）にそって丸を並べ、中をうめる。最後に少しぼかす */
  function cloud(seed, w, h, kind) {
    var r = U.rng(seed), body = U.canvas(w, h), bx = body.getContext('2d');
    var top = U.canvas(w, h), tx = top.getContext('2d'), bot = U.canvas(w, h), ox = bot.getContext('2d');
    var base = h * 0.8, cu = kind === 'cu';
    var hmax = cu ? h * 0.66 : h * 0.34, blobs = [], i;
    var ph1 = r() * 10, ph2 = r() * 10;
    function prof(u) {
      var env = Math.pow(Math.sin(Math.PI * U.clamp((u - 0.04) / 0.92, 0, 1)), cu ? 0.75 : 0.45);
      var bump = 0.72 + 0.28 * U.fbm1(ph1 + u * (cu ? 5 : 9), 3) + 0.15 * Math.sin(u * 17 + ph2);
      return hmax * env * bump;
    }
    var n = cu ? 70 : 90;
    for (i = 0; i < n; i++) {
      var u = 0.06 + 0.88 * (i + r() * 0.8) / n, H = prof(u);
      if (H < h * 0.04) continue;
      var rad = Math.max(h * 0.05, Math.min(H * 0.55, (cu ? h * 0.13 : h * 0.09) * (0.7 + 0.6 * r())));
      blobs.push([w * u, base - H + rad * 0.95, rad]);
      /* 中をうめる大きな丸 */
      if (i % 2 === 0 && H > rad * 1.6) { var r2 = Math.min(H * 0.5, rad * 1.5); blobs.push([w * u, base - r2 * 0.8, r2]); }
    }
    blobs.sort(function (a, b) { return a[1] - b[1]; });
    /* 中身をうめる（丸のすき間から空がのぞいて「穴」にならないように） */
    bx.fillStyle = '#fff'; bx.beginPath(); bx.moveTo(w * 0.08, base);
    for (i = 0; i <= 60; i++) { var uu = 0.08 + 0.84 * i / 60; bx.lineTo(w * uu, base - prof(uu) * 0.72); }
    bx.lineTo(w * 0.92, base); bx.closePath(); bx.fill();
    for (var j = 0; j < blobs.length; j++) {
      var b = blobs[j];
      var gr = bx.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.92)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      bx.fillStyle = gr; bx.beginPath(); bx.arc(b[0], b[1], b[2], 0, TAU); bx.fill();
      var g2 = tx.createRadialGradient(b[0] - b[2] * 0.2, b[1] - b[2] * 0.5, 0, b[0], b[1] - b[2] * 0.25, b[2]);
      g2.addColorStop(0, 'rgba(255,255,255,0.95)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
      tx.fillStyle = g2; tx.beginPath(); tx.arc(b[0], b[1], b[2], 0, TAU); tx.fill();
      var g3 = ox.createRadialGradient(b[0], b[1] + b[2] * 0.55, 0, b[0], b[1] + b[2] * 0.3, b[2]);
      g3.addColorStop(0, 'rgba(255,255,255,0.9)'); g3.addColorStop(1, 'rgba(255,255,255,0)');
      ox.fillStyle = g3; ox.beginPath(); ox.arc(b[0], b[1], b[2], 0, TAU); ox.fill();
    }
    /* 底を平らに・少しぼかす */
    var tmp = U.canvas(w / 2, h / 2), tc = tmp.getContext('2d');
    [bx, tx, ox].forEach(function (cx) {
      cx.globalCompositeOperation = 'destination-out';
      var lg = cx.createLinearGradient(0, base - h * 0.05, 0, base + h * 0.04);
      lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,1)');
      cx.fillStyle = lg; cx.fillRect(0, base - h * 0.05, w, h);
      cx.globalCompositeOperation = 'source-over';
      tc.clearRect(0, 0, w / 2, h / 2); tc.drawImage(cx.canvas, 0, 0, w / 2, h / 2);
      cx.clearRect(0, 0, w, h); cx.drawImage(tmp, 0, 0, w, h);
    });
    tx.globalCompositeOperation = 'destination-in'; tx.drawImage(body, 0, 0); tx.globalCompositeOperation = 'source-over';
    ox.globalCompositeOperation = 'destination-in'; ox.drawImage(body, 0, 0);
    /* 下の影・夕日の色は雲の下のほうだけ（中に丸い「目」ができないように） */
    var vg = ox.createLinearGradient(0, base - hmax * 0.75, 0, base);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.6, 'rgba(0,0,0,0.6)'); vg.addColorStop(1, 'rgba(0,0,0,1)');
    ox.fillStyle = vg; ox.fillRect(0, 0, w, h);
    ox.globalCompositeOperation = 'source-over';
    return { body: body, top: top, bot: bot, w: w, h: h, tint: U.canvas(w, h), key: -1 };
  }

  S.COL = {
    white: [255, 244, 222], warm: [255, 196, 120], red: [255, 60, 50], green: [80, 255, 150],
    sun: [255, 200, 140], lamp: [255, 205, 140], blue: [170, 200, 255]
  };

  S.init = function () {
    var i;
    for (i = 0; i < 5; i++) S.puffs.push(puff(101 + i * 7, 128, { n: 24, spread: 0.7, rad: 0.24, b0: 0.12, b1: 0.15, core: 0.5, alpha: 0.85, shade: [110, 110, 118], shadeA: 0.55 }));
    for (i = 0; i < 4; i++) S.foams.push(foam(501 + i * 13, 128));
    for (var k in S.COL) S.glows[k] = glow(S.COL[k], 64);
    S.soft = soft(128);
    S.clouds.push(cloud(11, 512, 128, 'sc'), cloud(23, 512, 128, 'sc'), cloud(37, 384, 160, 'cu'), cloud(41, 384, 160, 'cu'), cloud(59, 512, 96, 'sc'));
  };
})(window);
