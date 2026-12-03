/* ロープウェイ — 地形を毎フレーム描く（画面の1列ずつ、手前から奥へたどる）
   小さい解像度の画像に描いて、画面に拡大して貼る。カメラが止まっている間は
   細かい解像度で少しずつ描き直して、ふわっと入れかえる。 */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U, V = RW.view, W = RW.world, NT = U.NT;
  var T = RW.terrain = {
    rs: 0.42,              /* 画面1px あたりの画素（動いているとき） */
    stat: { ms: 0, samples: 0 },
    cloudOn: 0,           /* 雲海を地面として描く（カメラが雲の上） */
    deck: 0,              /* 雲の底を描く（カメラが雲の下） */
    deckLo: [150, 156, 168], deckHi: [232, 234, 238],
    snapsT: [300, 700, 1500, 3200],
    hz: [200, 210, 220],  /* かすみの色（地平線） */
    hzSun: [255, 230, 200],
    fogK: 1
  };

  function Buf(w, h) {
    this.w = w; this.h = h;
    this.cv = U.makeCanvas(w, h);
    this.cx = this.cv.getContext('2d');
    this.img = this.cx.createImageData(w, h);
    this.pix = new Uint32Array(this.img.data.buffer);
    this.top = new Float32Array(w);
    this.snaps = T.snapsT.map(function () { return new Float32Array(w); });
    this.cam = null;
  }
  T.lo = null; T.hi = null;
  T.ensure = function (which, rs) {
    var w = Math.max(8, Math.round(V.W * rs)), h = Math.max(8, Math.round(V.H * rs));
    var b = T[which];
    if (!b || b.w !== w || b.h !== h) { b = T[which] = new Buf(w, h); b.rs = rs; }
    b.rs = w / V.W;
    return b;
  };

  /* 大気：高さで薄くなるかすみ */
  var Y0 = -200, HS = 900, RHO = 1 / 9000;
  T.setAir = function (rho, hs) { RHO = rho; HS = hs; };
  T.airRho = function () { return RHO; };
  T.airHs = function () { return HS; };
  var EXPT = new Float32Array(1025);
  for (var i = 0; i <= 1024; i++) EXPT[i] = Math.exp(-i / 64);
  function ex(x) { /* exp(-x) を表で（0..16） */
    if (x >= 16) return 0;
    var f = x * 64, k = f | 0;
    return EXPT[k] + (EXPT[k + 1] - EXPT[k]) * (f - k);
  }

  /* 光線と地図の長方形の交わり [t0,t1] */
  function slab(gr, cx, cz, dx, dz) {
    var t0 = 0, t1 = 1e9, a, b, tmp;
    if (Math.abs(dx) < 1e-9) { if (cx < gr.x0 || cx > gr.x1) return null; }
    else { a = (gr.x0 - cx) / dx; b = (gr.x1 - cx) / dx; if (a > b) { tmp = a; a = b; b = tmp; } if (a > t0) t0 = a; if (b < t1) t1 = b; }
    if (Math.abs(dz) < 1e-9) { if (cz < gr.z0 || cz > gr.z1) return null; }
    else { a = (gr.z0 - cz) / dz; b = (gr.z1 - cz) / dz; if (a > b) { tmp = a; a = b; b = tmp; } if (a > t0) t0 = a; if (b < t1) t1 = b; }
    return t1 > t0 ? [t0, t1] : null;
  }

  /* 列 u0..u1 を描く */
  T.render = function (B, u0, u1, opt) {
    var t0ms = U.now();
    var bw = B.w, bh = B.h, rs = B.rs, pix = B.pix, top = B.top, snaps = B.snaps, nS = snaps.length, snT = T.snapsT;
    var fb = V.f * rs, oxb = V.ox * rs, oyb = V.oy * rs;
    var cx = V.x, cy = V.y, cz = V.z, fx = V.fx, fz = V.fz, rx = V.rx, rz = V.rz;
    var near = W.near, mid = W.mid, far = W.far;
    var cloud = T.cloudOn > 0.01, cLift = (1 - T.cloudOn) * 260;
    /* 雲の層の底（カメラが雲より下のとき） */
    var deck = T.deck > 0.01 && cy < W.CLOUD_BASE - 3, dBase = W.CLOUD_BASE, dA = T.deck;
    var dLo = T.deckLo, dHi = T.deckHi, CB = W.CLOUD_BASE, dTop = W.CLOUD_TOP;
    var hz = T.hz, hzS = T.hzSun, sunX = T.sunDirX, sunZ = T.sunDirZ, sunPow = T.sunPow;
    /* 奥へ進む歩はばは 画素の大きさに合わせる（粗い絵なら大きく） */
    var STEP = opt && opt.step || Math.min(0.016, 0.0055 / rs), tMax = 36000;
    var camA = Math.exp(-(cy - Y0) / HS) * RHO * T.fogK;
    var hmax = W.hmax, samples = 0;
    var CROWN = W.CROWN, nG = near.G;
    var nCOL = near.COL, nH = near.H, nCH = near.CH, nCC = near.CCOL, nnx = near.nx, nx0 = near.x0, nz0 = near.z0, ninv = near.inv, nnz = near.nz;
    for (var u = u0; u < u1; u++) {
      var k = (u + 0.5 - oxb) / fb;
      var dX = fx + k * rx, dZ = fz + k * rz, q = Math.sqrt(dX * dX + dZ * dZ);
      /* この列のかすみの色（太陽の方ほど明るい） */
      var cosS = (dX * sunX + dZ * sunZ) / q, sk = cosS > 0 ? Math.pow(cosS, 6) * sunPow : 0;
      var hr = hz[0] + (hzS[0] - hz[0]) * sk, hg = hz[1] + (hzS[1] - hz[1]) * sk, hb = hz[2] + (hzS[2] - hz[2]) * sk;
      var sN = slab(near, cx, cz, dX, dZ), sM = slab(mid, cx, cz, dX, dZ);
      var nA = sN ? sN[0] : 1e9, nB = sN ? Math.min(sN[1], 1400) : -1, nBl = nB - 380;
      var mB = sM ? Math.min(sM[1], 7000) : -1, mBl = mB - 1800;
      var ybuf = bh, si = 0, prevR = -1, prevG = 0, prevB = 0, prevY = bh, cont = false;
      for (var r0 = 0; r0 < nS; r0++) snaps[r0][u] = bh;
      var t = opt && opt.t0 || 12;
      while (t < tMax) {
        var X = cx + dX * t, Z = cz + dZ * t, h, ch = -1e9, gr, col = 0, ccol = 0, bl = 0;
        samples++;
        if (t >= nA && t < nB) {
          /* 近くの地図：高さも色も双線形 */
          var fxx = (X - nx0) * ninv, fzz = (Z - nz0) * ninv, ix = fxx | 0, iz = fzz | 0;
          if (ix > nnx - 2) ix = nnx - 2; if (iz > nnz - 2) iz = nnz - 2; if (ix < 0) ix = 0; if (iz < 0) iz = 0;
          var tx = fxx - ix, tz = fzz - iz, kk = iz * nnx + ix;
          var a0 = nH[kk], a1 = nH[kk + 1], a2 = nH[kk + nnx], a3 = nH[kk + nnx + 1];
          h = (a0 + (a1 - a0) * tx) * (1 - tz) + (a2 + (a3 - a2) * tx) * tz;
          if (cloud) { a0 = nCH[kk]; a1 = nCH[kk + 1]; a2 = nCH[kk + nnx]; a3 = nCH[kk + nnx + 1]; ch = (a0 + (a1 - a0) * tx) * (1 - tz) + (a2 + (a3 - a2) * tx) * tz - cLift; }
          gr = near;
          if (t > nBl) { bl = (t - nBl) / 380; var hm = mid.h(X, Z); h += (hm - h) * bl; }
        } else if (sM && t < mB) {
          gr = mid;
          h = mid.h(X, Z);
          if (cloud) ch = cloudH(mid, X, Z) - cLift;
          if (t > mBl) { bl = (t - mBl) / 1800; var hf = far.h(X, Z); h += (hf - h) * bl; }
        } else {
          gr = far;
          h = far.h(X, Z);
          if (cloud) ch = cloudH(far, X, Z) - cLift;
        }
        /* 雲の切れ間：雲の底の高さに うすい面をおき、下の地面を（雲のかげで暗く）すかして見せる。
           こうすると切れ間のふちが 地面までの白いかべ にならない */
        var ca = 1;
        if (cloud) {
          var raw = ch + cLift;
          if (raw < CB + 45) {
            ca = raw <= CB - 40 ? 0 : (raw - CB + 40) / 85; ca = ca * ca * (3 - 2 * ca);
            if (raw < CB + 20) ch = CB + 20 - cLift;
          }
        }
        /* 地球の丸み（遠くは少し下がる） */
        var dist = t * q;
        var drop = dist * dist * 6.7e-8;
        var hh = (ch > h ? ch : h) - drop;
        var ys = oyb - fb * (hh - cy) / t;
        if (ys < ybuf) {
          /* 色 */
          var cr, cg, cb, c, shd;
          if (gr === near) c = bilCol(near.COL, kk, tx, tz, nnx); else if (gr === mid || t < 14000) c = bilColG(gr.COL, gr, X, Z); else c = nearestCol(gr.COL, gr, X, Z);
          if (bl > 0 && gr === near) { var c2 = nearestCol(mid.COL, mid, X, Z); c = lerpCol(c, c2, bl); }
          if (ch > h - 30) {
            var cc = gr === near ? bilCol(nCC, kk, tx, tz, nnx) : (t < 16000 ? bilColG(gr.CCOL, gr, X, Z) : nearestCol(gr.CCOL, gr, X, Z));
            /* 雲が地面にかかる所は、うすくとける */
            var th = U.sstep(-12, 30, ch - h);
            c = lerpCol(c, cc, th * ca);
            var shd = 1 - 0.3 * th * (1 - ca);
          } else shd = 1;
          cr = (c & 255) * shd; cg = ((c >> 8) & 255) * shd; cb = ((c >> 16) & 255) * shd;
          /* 近くは細かいむら（葉・草・石のつぶ） */
          if (t < 700 && ch < h - 30) {
            var dk = NT[((Z * 1.3) & 255) << 8 | ((X * 1.3) & 255)] * 0.6 + NT[((Z * 0.43 + 77) & 255) << 8 | ((X * 0.43 + 31) & 255)] * 0.4;
            var amp = 1 - t / 700;
            var m = 1 + 0.34 * amp * (dk - 0.5);
            /* 森：1本ずつの木の丸み（てっぺんは明るく、すきまは暗い） */
            if (gr === near) {
              var fk = (nH[kk] - nG[kk]) * 0.1;
              if (fk > 0.05) {
                if (fk > 1) fk = 1;
                var cs = CROWN[(((Z * 2.5) & 511) << 9) | ((X * 2.5) & 511)] * 0.0078125;
                var ak = amp * 1.7; if (ak > 1) ak = 1;
                m *= 1 + (cs - 1) * fk * ak;
              }
            }
            cr *= m; cg *= m; cb *= m;
          }
          /* 雲の底より上の山は雲にかくれる */
          if (deck && hh > dBase - 25) {
            var tc = t * (dBase - cy) / Math.max(1, hh - cy);
            var thk = deckThick(cx + dX * tc, cz + dZ * tc);
            if (hh > dBase + 15) {
              /* 雲の層をななめに長くぬける線は、切れ間があっても どこかで雲にかかる */
              var tt2 = t * ((hh < dTop ? hh : dTop) - cy) / Math.max(1, hh - cy), tm2 = (tc + tt2) * 0.5;
              var k2 = deckThick(cx + dX * tt2, cz + dZ * tt2), k3 = deckThick(cx + dX * tm2, cz + dZ * tm2);
              if (k2 > thk) thk = k2; if (k3 > thk) thk = k3;
              if ((tt2 - tc) * q > 2600 && thk < 120) thk = 120;
            }
            /* 雲の底より上の山は、切れ間ごしでもほとんど見えない（ふちのギザギザを出さない） */
            var dvk = U.sstep(8, 45, thk); if (dvk < 0.92) dvk = 0.92 * U.sstep(dBase - 10, dBase + 40, hh) + dvk * (1 - U.sstep(dBase - 10, dBase + 40, hh)) ;
            var dv = U.sstep(-25, 30, hh - dBase) * dvk * dA;
            if (dv > 0.003) {
              var dl = U.sstep(50, 175, thk);
              cr += (dHi[0] + (dLo[0] - dHi[0]) * dl - cr) * dv; cg += (dHi[1] + (dLo[1] - dHi[1]) * dl - cg) * dv; cb += (dHi[2] + (dLo[2] - dHi[2]) * dl - cb) * dv;
            }
          }
          /* かすみ */
          var dy = hh - cy, od;
          if (dy > 1 || dy < -1) { var e = dy / HS; od = camA * dist * (1 - Math.exp(-e)) / e; } else od = camA * dist;
          var fa = 1 - ex(od);
          cr += (hr - cr) * fa; cg += (hg - cg) * fa; cb += (hb - cb) * fa;
          /* 塗る（前の点とつながっているなら縦になめらかに） */
          var yTop = ys < 0 ? 0 : Math.ceil(ys), yBot = Math.ceil(ybuf);
          if (yBot > bh) yBot = bh;
          var n = yBot - yTop;
          if (n > 0) {
            var base = yTop * bw + u;
            if (cont && n > 1) {
              var dr = (prevR - cr) / n, dg = (prevG - cg) / n, db = (prevB - cb) / n, rr = cr, g2 = cg, b2 = cb;
              for (var y = 0; y < n; y++) {
                pix[base] = (255 << 24) | ((b2 | 0) << 16) | ((g2 | 0) << 8) | (rr | 0);
                rr += dr; g2 += dg; b2 += db; base += bw;
              }
            } else {
              var pv = (255 << 24) | ((cb | 0) << 16) | ((cg | 0) << 8) | (cr | 0);
              for (var y2 = 0; y2 < n; y2++) { pix[base] = pv; base += bw; }
            }
          }
          /* 上のはしの1画素はかかった分だけ（あとで α に） */
          ybuf = ys;
          prevR = cr; prevG = cg; prevB = cb; cont = true;
          if (ybuf <= 0) break;
        } else cont = false;
        while (si < nS && t > snT[si]) { snaps[si][u] = ybuf; si++; }
        var dt = t * STEP;
        if (dt < 0.6) dt = 0.6;
        t += dt;
        /* これより奥はもう見えない（いちばん高い山でも今の線より下） */
        if (hmax > cy && oyb - fb * (hmax - cy) / t >= ybuf) break;
      }
      for (; si < nS; si++) snaps[si][u] = ybuf;
      top[u] = ybuf;
      /* 空の部分は透明に（雲の底が見えるときは雲）。上のはしは半透明 */
      var yt = ybuf < 0 ? 0 : ybuf, yi = Math.ceil(yt);
      if (deck) {
        var hzy = oyb - 1;
        for (var y3 = 0, p = u; y3 < yi && y3 < bh; y3++, p += bw) {
          var el = oyb - (y3 + 0.5);
          if (el <= 0.5) { pix[p] = 0; continue; }
          var td = fb * (dBase - cy) / el;
          if (td > 30000) td = 30000;
          var th2 = deckThick(cx + dX * td, cz + dZ * td);
          var tdT = fb * (dTop - cy) / el;
          if (tdT < 30000) { var th2b = deckThick(cx + dX * tdT, cz + dZ * tdT); if (th2b > th2) th2 = th2b; } else if (th2 < 120) th2 = 120;
          var av = U.sstep(8, 45, th2) * dA;
          if (av < 0.004) { pix[p] = 0; continue; }
          var dl2 = U.sstep(50, 175, th2);
          var r3 = dHi[0] + (dLo[0] - dHi[0]) * dl2, g3 = dHi[1] + (dLo[1] - dHi[1]) * dl2, b3 = dHi[2] + (dLo[2] - dHi[2]) * dl2;
          var od2 = camA * td * q, fa2 = 1 - ex(od2 * 0.8);
          r3 += (hr - r3) * fa2; g3 += (hg - g3) * fa2; b3 += (hb - b3) * fa2;
          /* 遠くの地平線近くは雲が重なって見える */
          av = Math.min(1, av * (1 + td / 6000));
          pix[p] = ((av * 255 | 0) << 24 | ((b3 | 0) << 16) | ((g3 | 0) << 8) | (r3 | 0)) >>> 0;
        }
      } else {
        for (var y4 = 0, p4 = u; y4 < yi - 1 && y4 < bh; y4++, p4 += bw) pix[p4] = 0;
      }
      if (yi - 1 >= 0 && yi - 1 < bh) {
        var cov = yi - yt;
        var pp = (yi - 1) * bw + u;
        if (cov > 0.02 && prevR >= 0) {
          /* 雲の底の上に重ねるときは まぜる（山のふちに空色の線が出ないように） */
          var dp = deck ? pix[pp] : 0, da = (dp >>> 24) / 255;
          if (da > 0.004) {
            var oa = cov + da * (1 - cov), wt = cov / oa, wd = 1 - wt;
            var r5 = prevR * wt + (dp & 255) * wd, g5 = prevG * wt + ((dp >> 8) & 255) * wd, b5 = prevB * wt + ((dp >> 16) & 255) * wd;
            pix[pp] = ((Math.round(oa * 255) << 24) | ((b5 | 0) << 16) | ((g5 | 0) << 8) | (r5 | 0)) >>> 0;
          } else pix[pp] = ((Math.round(cov * 255) << 24) | ((prevB | 0) << 16) | ((prevG | 0) << 8) | (prevR | 0)) >>> 0;
        } else if (!deck) pix[pp] = 0;
      }
    }
    T.stat.samples = samples;
    T.stat.ms = U.now() - t0ms;
  };

  /* 雲の上面の高さ（物を雲に隠すため） */
  T.cloudAt = function (x, z) { return W.cloudsReady() ? cloudH(W.mid.inside(x, z) ? W.mid : W.far, x, z) : -1e4; };
  /* 雲の厚さ（雲の底から上面まで） */
  function deckThick(x, z) {
    var gr = W.mid.inside(x, z) ? W.mid : W.far;
    return cloudH(gr, x, z) - W.CLOUD_BASE;
  }
  function cloudH(gr, x, z) {
    var fx = (x - gr.x0) * gr.inv, fz = (z - gr.z0) * gr.inv;
    var nx = gr.nx, ix = fx | 0, iz = fz | 0;
    if (ix < 0) ix = 0; else if (ix > nx - 2) ix = nx - 2;
    if (iz < 0) iz = 0; else if (iz > gr.nz - 2) iz = gr.nz - 2;
    var tx = fx - ix, tz = fz - iz, k = iz * nx + ix, H = gr.CH;
    var a = H[k], b = H[k + 1], c = H[k + nx], d = H[k + nx + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  }
  function nearestCol(A, gr, x, z) {
    var ix = Math.round((x - gr.x0) * gr.inv), iz = Math.round((z - gr.z0) * gr.inv);
    if (ix < 0) ix = 0; else if (ix > gr.nx - 1) ix = gr.nx - 1;
    if (iz < 0) iz = 0; else if (iz > gr.nz - 1) iz = gr.nz - 1;
    return A[iz * gr.nx + ix];
  }
  function bilColG(A, gr, x, z) {
    var fx = (x - gr.x0) * gr.inv, fz = (z - gr.z0) * gr.inv, nx = gr.nx, ix = fx | 0, iz = fz | 0;
    if (ix < 0) ix = 0; else if (ix > nx - 2) ix = nx - 2;
    if (iz < 0) iz = 0; else if (iz > gr.nz - 2) iz = gr.nz - 2;
    return bilCol(A, iz * nx + ix, fx - ix, fz - iz, nx);
  }
  function bilCol(A, k, tx, tz, nx) {
    var a = A[k], b = A[k + 1], c = A[k + nx], d = A[k + nx + 1];
    var w0 = (1 - tx) * (1 - tz), w1 = tx * (1 - tz), w2 = (1 - tx) * tz, w3 = tx * tz;
    var r = (a & 255) * w0 + (b & 255) * w1 + (c & 255) * w2 + (d & 255) * w3;
    var gg = ((a >> 8) & 255) * w0 + ((b >> 8) & 255) * w1 + ((c >> 8) & 255) * w2 + ((d >> 8) & 255) * w3;
    var bb = ((a >> 16) & 255) * w0 + ((b >> 16) & 255) * w1 + ((c >> 16) & 255) * w2 + ((d >> 16) & 255) * w3;
    return (255 << 24) | ((bb | 0) << 16) | ((gg | 0) << 8) | (r | 0);
  }
  function lerpCol(a, b, t) {
    var r = (a & 255) + ((b & 255) - (a & 255)) * t;
    var gg = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t;
    var bb = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
    return (255 << 24) | ((bb | 0) << 16) | ((gg | 0) << 8) | (r | 0);
  }

  /* 全部を描いて画像にする */
  T.full = function (B) {
    T.render(B, 0, B.w);
    B.cx.putImageData(B.img, 0, 0);
  };
})(window);
