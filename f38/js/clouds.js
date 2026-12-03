/* 風車 — わた雲（積雲）。起動時に雲の絵を数値で作り、風に流す。
   1つの雲に「形」「昼の光」「低い太陽の光」の3枚のマスクを持ち、時間帯の色で塗りなおして使う。 */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, cam = WF.cam;
  var CL = WF.clouds = { list: [], over: [] };
  var TIME_K = 7;        /* 雲の流れは少し早回し（目で見てわかるように） */
  var tmpA = null, tmpB = null;

  /* 雲の絵を作る（w×h の画素） */
  function bake(seed, w, h, tall) {
    var r = U.rng(seed), N = U.makeNoise(seed * 7 + 3);
    var yb = h * 0.84;                 /* 平らな雲底 */
    var blobs = [], nb = 6 + Math.floor(r() * 4), i;
    for (i = 0; i < nb; i++) {
      var u = 0.17 + 0.66 * (i + r() * 0.8) / nb;
      var dome = Math.sin(Math.PI * U.clamp((u - 0.1) / 0.8, 0, 1));
      var rr = w * (0.075 + 0.1 * dome * (0.7 + 0.5 * r())) * (0.85 + 0.25 * tall);
      rr = Math.min(rr, u * w - w * 0.07, w * 0.93 - u * w);
      var cy = yb - rr * (0.45 + 0.35 * r() * dome);
      cy = Math.max(cy, h * 0.12 + rr);
      blobs.push({ x: u * w, y: cy, r: rr });
    }
    /* てっぺんの小さなもくもく */
    var nt = 2 + Math.floor(r() * 3);
    for (i = 0; i < nt; i++) {
      var b0 = blobs[1 + Math.floor(r() * (nb - 2))];
      var rr2 = b0.r * (0.45 + 0.3 * r());
      blobs.push({ x: b0.x + (r() - 0.5) * b0.r, y: Math.max(h * 0.12 + rr2, b0.y - b0.r * (0.55 + 0.3 * r()) * tall), r: rr2 });
    }
    var den = new Float32Array(w * h), x, y, k;
    var sc = 5.5 / w;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        var d = 0;
        for (k = 0; k < blobs.length; k++) {
          var b = blobs[k], dx = x - b.x, dy = (y - b.y) * 1.05;
          var q = 1 - Math.sqrt(dx * dx + dy * dy) / b.r;
          if (q > d) d = q;
        }
        if (d < -0.35) { den[y * w + x] = 0; continue; }
        /* ふちをもくもくにする */
        var n = N.fbm(x * sc, y * sc, 4, 2.1, 0.55);
        d += (0.3 * n + 0.03) * U.sstep(-0.08, 0.1, d);
        /* 雲底は平らに切る（少しだけやわらかく） */
        d *= U.sstep(yb + h * 0.012, yb - h * 0.035, y);
        /* 絵のふちでは必ず消す（四角く切れないように） */
        d *= U.sstep(0, w * 0.06, x) * U.sstep(w, w * 0.94, x) * U.sstep(0, h * 0.1, y);
        den[y * w + x] = d > 0 ? d : 0;
      }
    }
    /* 光：太陽のほうへ向かって雲の濃さを足す → 透けて届く光 */
    function march(px, py, sx, sy, steps, stp) {
      var s = 0;
      for (var j = 1; j <= steps; j++) {
        var qx = Math.round(px + sx * stp * j), qy = Math.round(py + sy * stp * j);
        if (qx < 0 || qy < 0 || qx >= w || qy >= h) break;
        s += den[qy * w + qx];
      }
      return s;
    }
    var cA = U.canvas(w, h), cD = U.canvas(w, h), cL = U.canvas(w, h);
    var iA = cA.getContext('2d').createImageData(w, h), iD = cD.getContext('2d').createImageData(w, h), iL = cL.getContext('2d').createImageData(w, h);
    var stp = w * 0.022;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        var o = y * w + x, dd = den[o];
        var a = U.sstep(0.07, 0.25, dd);
        var p4 = o * 4;
        iA.data[p4] = iA.data[p4 + 1] = iA.data[p4 + 2] = 255;
        iD.data[p4] = iD.data[p4 + 1] = iD.data[p4 + 2] = 255;
        iL.data[p4] = iL.data[p4 + 1] = iL.data[p4 + 2] = 255;
        if (a <= 0) continue;
        iA.data[p4 + 3] = Math.round(a * 255);
        /* 昼：左上うしろからの光。底のほうは灰色 */
        var od = march(x, y, -0.55, -0.83, 7, stp);
        var lit = Math.exp(-0.55 * od);
        var base = 0.5 + 0.5 * U.sstep(yb, yb - h * 0.42, y);
        var Ld = U.sat((0.25 + 0.85 * lit) * base);
        iD.data[p4 + 3] = Math.round(a * Ld * 255);
        /* 低い太陽：左下からの光（ふちと底が夕日に染まる） */
        var ol = march(x, y, -0.92, 0.38, 7, stp);
        var lit2 = Math.exp(-0.7 * ol);
        var Ll = U.sat(0.12 + 0.95 * lit2 * (0.7 + 0.3 * U.sstep(yb - h * 0.5, yb, y)));
        iL.data[p4 + 3] = Math.round(a * Ll * 255);
      }
    }
    cA.getContext('2d').putImageData(iA, 0, 0);
    cD.getContext('2d').putImageData(iD, 0, 0);
    cL.getContext('2d').putImageData(iL, 0, 0);
    return { A: cA, D: cD, L: cL, w: w, h: h, yb: yb / h, cache: U.canvas(w, h), lastS: -9, flip: false };
  }

  function tinted(src, col, flip, w, h, into) {
    var c = into.getContext('2d');
    c.globalCompositeOperation = 'copy';
    if (flip) { c.setTransform(-1, 0, 0, 1, w, 0); c.drawImage(src, 0, 0); c.setTransform(1, 0, 0, 1, 0, 0); }
    else c.drawImage(src, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = col; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    return into;
  }

  /* 雲を時間帯の色で塗りなおす */
  function retint(sp, p, flip) {
    var w = sp.w, h = sp.h, c = sp.cache.getContext('2d');
    if (!tmpA || tmpA.width < w || tmpA.height < h) { tmpA = U.canvas(Math.max(w, tmpA ? tmpA.width : 0), Math.max(h, tmpA ? tmpA.height : 0)); }
    c.globalCompositeOperation = 'copy';
    c.drawImage(tinted(sp.A, U.css(p.cSh), false, w, h, tmpA), 0, 0, w, h, 0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    var wl = p.cLow;
    if (wl < 0.999) { c.globalAlpha = 1 - wl; c.drawImage(tinted(sp.D, U.css(p.cLit), false, w, h, tmpA), 0, 0, w, h, 0, 0, w, h); }
    if (wl > 0.001) { c.globalAlpha = wl; c.drawImage(tinted(sp.L, U.css(p.cLit), flip, w, h, tmpA), 0, 0, w, h, 0, 0, w, h); }
    c.globalAlpha = 1;
    sp.lastS = p.S; sp.flip = flip;
  }

  CL.init = function (seed) {
    var r = U.rng(seed || 3801), i;
    CL.list.length = 0; CL.over.length = 0;
    var devW = cam.W * Math.min(2, g.devicePixelRatio || 1);
    /* 見える雲：遠いほど多く */
    var n = 8;
    for (i = 0; i < n; i++) {
      var z = U.lerp(3900, 21000, Math.pow((i + r() * 0.7) / n, 1.25));
      var wm = r.range(800, 1700) * (z > 12000 ? 1.25 : 1);
      var alt = r.range(1250, 1900);
      var scrW = wm * cam.f / z;
      var pw = Math.round(U.clamp(scrW * Math.min(1.5, devW / cam.W), 140, 560));
      var ph = Math.round(pw * 0.62);
      var sp = bake(Math.floor(r() * 1e6), pw, ph, r.range(0.6, 1.2));
      CL.list.push({ x: 0, z: z, alt: alt, wm: wm, sp: sp, u: r() });
    }
    /* 近くて高い雲（縦長の画面の上のほうの空に見える） */
    for (i = 0; i < 3; i++) {
      var z2 = r.range(2300, 3500), wm2 = r.range(1000, 1500), alt2 = r.range(1500, 1900);
      var pw2 = Math.round(U.clamp(wm2 * cam.f / z2 * Math.min(1.5, devW / cam.W), 200, 560));
      CL.list.push({ x: 0, z: z2, alt: alt2, wm: wm2, sp: bake(Math.floor(r() * 1e6), pw2, Math.round(pw2 * 0.62), r.range(0.7, 1.1)), u: (i + 0.3 + r() * 0.4) / 3 });
    }
    CL.list.sort(function (a, b) { return b.z - a.z; });
    CL.place(true);
    /* 頭の上の雲（画面には見えず、丘に影だけ落とす） */
    for (i = 0; i < 5; i++) {
      CL.over.push({ x: 0, z: r.range(150, 2600), alt: r.range(1300, 1800), wm: r.range(500, 1200), u: r() });
    }
    for (i = 0; i < CL.over.length; i++) {
      var o = CL.over[i], half = cam.W * 0.5 / cam.f * (o.z + 900) + o.wm + 1600;
      o.x = U.lerp(-half, half, o.u) - 900;
    }
  };

  /* 画面の横いっぱいに、雲をちらす */
  CL.place = function () {
    for (var i = 0; i < CL.list.length; i++) {
      var c = CL.list[i], half = (cam.W * 0.5 + 60) / cam.f * c.z + c.wm * 0.5;
      c.x = U.lerp(-half, half, c.u);
    }
  };

  CL.update = function (dt, wind, dir) {
    var v = wind * dir * TIME_K, i, c, half;
    for (i = 0; i < CL.list.length; i++) {
      c = CL.list[i];
      if (c.hide > 0) {
        /* わたあめになった雲は、しばらくして風上からまた流れてくる */
        c.hide -= dt;
        if (c.hide <= 0) { half = (cam.W * 0.5 + 40) / cam.f * c.z + c.wm * 0.6; c.x = -dir * half * 0.98; c.fadeIn = 1; c.dark = 0; c.taps = 0; }
        continue;
      }
      if (c.fadeIn > 0) c.fadeIn = Math.max(0, c.fadeIn - dt / 2.5);
      if (c.held) continue;
      c.x += (v * (1 + c.alt / 4000) + (c.vx || 0)) * dt;
      if (c.vx) c.vx *= Math.exp(-0.8 * dt);
      half = (cam.W * 0.5 + 40) / cam.f * c.z + c.wm * 0.6;
      if (c.x > half) c.x -= half * 2; else if (c.x < -half) c.x += half * 2;
    }
    for (i = 0; i < CL.over.length; i++) {
      c = CL.over[i];
      c.x += v * 1.3 * dt;
      half = cam.W * 0.5 / cam.f * (c.z + 900) + c.wm + 1600;
      if (c.x > half) c.x -= half * 2; else if (c.x < -half) c.x += half * 2;
    }
  };

  /* 時間帯の色に（1フレームに2つまで塗りなおす） */
  CL.tint = function (p, maxN) {
    var n = 0;
    for (var i = 0; i < CL.list.length && n < maxN; i++) {
      var c = CL.list[i], sp = c.sp;
      var flip = p.cLow > 0.01 && cam.sx(c.x, c.z) < p.sunX;
      if (Math.abs(sp.lastS - p.S) > 0.012 || (flip !== sp.flip && p.cLow > 0.01)) { retint(sp, p, flip); n++; }
    }
  };
  CL.tintAll = function (p) { for (var i = 0; i < CL.list.length; i++) CL.list[i].sp.lastS = -9; CL.tint(p, 99); };

  CL.stormDark = 0;
  CL.draw = function (ctx, p) {
    for (var i = 0; i < CL.list.length; i++) {
      var c = CL.list[i], sp = c.sp, s = cam.f / c.z;
      if (c.hide > 0) continue;
      var w = c.wm * s, h = w * sp.h / sp.w;
      var x = cam.sx(c.x, c.z) - w * 0.5, yb = cam.sy(c.alt, c.z);
      var y = yb - h * sp.yb;
      if (x > cam.W || x + w < 0 || y > cam.hy) continue;
      /* 遠い雲は空にとけこむ */
      var a0 = (1 - 0.5 * U.sstep(7000, 22000, c.z)) * (1 - (c.fadeIn || 0));
      ctx.globalAlpha = a0;
      ctx.drawImage(sp.cache, x, y, w, h);
      /* 雨雲・嵐の日の雲は、灰色を重ねる */
      var dk = Math.max((c.dark || 0) * 0.72, CL.stormDark * 0.5);
      if (dk > 0.01) {
        if (!sp.dk) { sp.dk = U.canvas(sp.w, sp.h); tinted(sp.A, 'rgb(78,86,102)', false, sp.w, sp.h, sp.dk); }
        ctx.globalAlpha = a0 * dk;
        ctx.drawImage(sp.dk, x, y, w, h);
      }
    }
    ctx.globalAlpha = 1;
  };

  /* ---------- さわる ---------- */
  CL.rect = function (c) {
    var sp = c.sp, s = cam.f / c.z, w = c.wm * s, h = w * sp.h / sp.w;
    var x = cam.sx(c.x, c.z) - w * 0.5, y = cam.sy(c.alt, c.z) - h * sp.yb;
    if (x > cam.W || x + w < 0 || y > cam.hy) return null;
    return { x: x, y: y, w: w, h: h, cx: x + w * 0.5, cy: y + h * 0.58 };
  };
  /* 画面の点にある雲（近い雲が優先） */
  CL.pick = function (px, py) {
    var best = null, bz = 1e9;
    for (var i = 0; i < CL.list.length; i++) {
      var c = CL.list[i];
      if (c.hide > 0 || c.fadeIn > 0.5) continue;
      var r = CL.rect(c);
      if (!r || r.w < 40) continue;
      var dx = (px - r.cx) / (r.w * 0.42), dy = (py - r.cy) / (r.h * 0.4);
      if (dx * dx + dy * dy < 1 && c.z < bz) { best = c; bz = c.z; }
    }
    return best;
  };
  CL.drag = function (c, dx, dy) {
    c.x += dx * c.z / cam.f;
    c.alt = U.clamp(c.alt - dy * c.z / cam.f, 600, 2700);
  };
  CL.darkCount = function () { var n = 0; for (var i = 0; i < CL.list.length; i++) if (CL.list[i].dark > 0.9 && !(CL.list[i].hide > 0)) n++; return n; };
  CL.resetPlay = function () {
    for (var i = 0; i < CL.list.length; i++) { var c = CL.list[i]; c.dark = 0; c.taps = 0; c.vx = 0; c.held = false; if (c.hide > 0) { c.hide = 0; c.fadeIn = 1; } }
  };

  /* 雲の影が地面に落ちる場所（世界の x, z）と大きさ。cb(xg, zg, wm, alpha) */
  CL.eachShadow = function (p, cb) {
    if (p.shadowA < 0.01 || p.L[1] < 0.05) return;
    var kx = -p.L[0] / p.L[1], kz = -p.L[2] / p.L[1], i, c;
    for (i = 0; i < CL.list.length; i++) { c = CL.list[i]; cb(c.x + kx * c.alt, c.z + kz * c.alt, c.wm, p.shadowA); }
    for (i = 0; i < CL.over.length; i++) { c = CL.over[i]; cb(c.x + kx * c.alt, c.z + kz * c.alt, c.wm, p.shadowA); }
  };
})(window);
