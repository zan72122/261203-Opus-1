/* ロープウェイ — 雲
   drawHigh : 空の高い雲（すじ雲）と星
   drawBand : 下や横から見た雲の層（やわらかいかたまり。手前の山にかくれる）
   fogBack / fogFront : カメラが雲の中にいるとき（白くかすむ・雲のきれはしが流れる）
   雲の上から見た雲海は、地形と同じしくみ（terrain.js）で描く。 */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U, V = RW.view, W = RW.world, T = RW.terrain, S = RW.sky;
  var C = RW.cloud = { fog: 0 };

  /* ---------- 雲の帯の絵（平たくやわらかい。光の向きと色が変わったら描き直す） ---------- */
  var SPR = [], sprK = -1, NSPR = 4;
  function makeSprites() {
    var k = S.k;
    var top = U.mix(S.L.cSun, [255, 255, 255], 0.3 * (1 - U.sat(k)));
    var under = U.mix(U.mix(S.L.cSky, S.hor, 0.4), [150, 158, 172], 0.4 * (1 - U.sat(k)));
    for (var i = 0; i < NSPR; i++) {
      var w = 320, h = 96, cv = SPR[i] && SPR[i].cv || U.makeCanvas(w, h), c = cv.getContext('2d');
      c.clearRect(0, 0, w, h);
      var r = U.rng(31 + i * 17), n = 22;
      var blobs = [];
      for (var j = 0; j < n; j++) {
        var u = r.range(0.08, 0.92), bx = u * w, edge = 1 - Math.abs(u - 0.5) * 2;
        var by = h * (0.62 - 0.26 * Math.pow(edge, 0.6) * r.range(0.4, 1.0)), br = h * r.range(0.2, 0.36) * (0.45 + 0.55 * edge);
        blobs.push([bx, by, br]);
      }
      for (j = 0; j < n; j++) {
        var b = blobs[j], gr = c.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]);
        gr.addColorStop(0, U.rgb(under, 0.55)); gr.addColorStop(0.6, U.rgb(under, 0.3)); gr.addColorStop(1, U.rgb(under, 0));
        c.fillStyle = gr; c.beginPath(); c.arc(b[0], b[1], b[2], 0, Math.PI * 2); c.fill();
      }
      for (j = 0; j < n; j++) {
        var b2 = blobs[j], ox = b2[0], oy = b2[1] - b2[2] * 0.4;
        var gr2 = c.createRadialGradient(ox, oy, 0, ox, oy, b2[2] * 0.8);
        gr2.addColorStop(0, U.rgb(top, 0.6)); gr2.addColorStop(0.55, U.rgb(top, 0.22)); gr2.addColorStop(1, U.rgb(top, 0));
        c.fillStyle = gr2; c.beginPath(); c.arc(ox, oy, b2[2] * 0.8, 0, Math.PI * 2); c.fill();
      }
      c.globalCompositeOperation = 'destination-out';
      var fade = c.createLinearGradient(0, h * 0.6, 0, h * 0.92);
      fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
      c.fillStyle = fade; c.fillRect(0, h * 0.6, w, h * 0.4);
      c.globalCompositeOperation = 'source-over';
      SPR[i] = { cv: cv, w: w, h: h };
    }
    sprK = k;
  }

  /* ---------- 雲の帯の置き場所（雲の層の中、谷の上） ---------- */
  var PUFFS = null;
  function place() {
    PUFFS = [];
    var r = U.rng(4242), tries = 0;
    while (PUFFS.length < 170 && tries < 6000) {
      tries++;
      var x = r.range(-3000, 6000), z = r.range(-400, 7000);
      if (z > 3000 && r() < 0.45) continue;
      var ct = W.cloudTop(x, z);
      if (ct < W.CLOUD_BASE + 50) continue;
      var gnd = W.hAny(x, z);
      var y = U.lerp(W.CLOUD_BASE + 40, Math.min(ct, W.CLOUD_TOP + 10), r.range(0.3, 0.9));
      if (gnd > y + 40) continue;
      if (Math.abs(z) < 260 && x > 500 && x < 1550) continue;
      PUFFS.push({ x: x, y: y, z: z, s: r.range(500, 1300), v: (r() * NSPR) | 0, ph: r() * 6.28 });
    }
  }

  /* ---------- 高い雲と星 ---------- */
  var HIGH = null, STARS = null;
  function makeHigh() {
    HIGH = [];
    var r = U.rng(77);
    for (var i = 0; i < 12; i++) HIGH.push({ az: r.range(-1.8, 1.4), el: r.range(0.22, 0.55), w: r.range(0.2, 0.42), h: r.range(0.015, 0.035), rot: r.range(-0.15, 0.15), a: r.range(0.25, 0.55) });
    STARS = [];
    for (var j = 0; j < 160; j++) STARS.push({ az: r.range(-Math.PI, Math.PI), el: Math.asin(r.range(0.04, 0.95)), b: r() });
  }
  function dirToScreen(az, el, o) {
    /* az：北から東へ（ラジアン） */
    var dx = Math.sin(az) * Math.cos(el), dy = Math.sin(el), dz = Math.cos(az) * Math.cos(el);
    var d = dx * V.fx + dz * V.fz;
    if (d < 0.05) return false;
    var r = dx * V.rx + dz * V.rz;
    o.x = V.ox + V.f * r / d; o.y = V.oy - V.f * dy / d; o.k = V.f / d;
    return true;
  }
  var o = {}, o2 = {};
  C.drawHigh = function (c) {
    if (!HIGH) makeHigh();
    var k = S.k;
    /* すじ雲（夕方は染まる） */
    var col = k < 0.7 ? [255, 255, 255] : U.mix([255, 200, 160], [255, 140, 110], U.sat((k - 0.9) / 0.4));
    if (k > 1.25) col = U.mix(col, [90, 70, 100], U.sat((k - 1.25) / 0.3));
    c.save();
    for (var i = 0; i < HIGH.length; i++) {
      var h = HIGH[i];
      if (!dirToScreen(h.az, h.el, o)) continue;
      var w = h.w * o.k, hh = h.h * o.k;
      if (o.x < -w || o.x > V.W + w || o.y < -hh * 4 || o.y > V.H) continue;
      c.translate(o.x, o.y); c.rotate(h.rot); c.scale(1, hh / w);
      var gr = c.createRadialGradient(0, 0, 0, 0, 0, w);
      gr.addColorStop(0, U.rgb(col, h.a * 0.5)); gr.addColorStop(0.5, U.rgb(col, h.a * 0.18)); gr.addColorStop(1, U.rgb(col, 0));
      c.fillStyle = gr; c.fillRect(-w, -w, w * 2, w * 2);
      c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    }
    c.restore();
    /* 星（たそがれ） */
    var sa = U.sstep(1.3, 1.6, k);
    if (sa > 0.01) {
      c.fillStyle = '#fff';
      for (var j = 0; j < STARS.length; j++) {
        var st = STARS[j];
        if (!dirToScreen(st.az, st.el, o)) continue;
        if (o.x < 0 || o.x > V.W || o.y < 0 || o.y > V.oy) continue;
        c.globalAlpha = sa * (0.25 + 0.75 * st.b) * (0.8 + 0.2 * Math.sin(U.now() / 400 + j));
        var r2 = 0.5 + st.b * 0.9;
        c.fillRect(o.x - r2 / 2, o.y - r2 / 2, r2, r2);
      }
      c.globalAlpha = 1;
    }
  };

  /* ---------- 雲の層（下・横から） ---------- */
  var order = [];
  C.drawBand = function (c, B) {
    if (!C.useSprites || !W.cloudsReady()) return;
    if (!PUFFS) place();
    var vis = 1 - T.cloudOn;
    if (vis < 0.01) return;
    if (Math.abs(S.k - sprK) > 0.03) makeSprites();
    /* 見えるものを奥から */
    order.length = 0;
    for (var i = 0; i < PUFFS.length; i++) {
      var p = PUFFS[i];
      var dx = Math.sin(p.ph + U.now() / 60000) * 30;
      if (!V.proj(p.x + dx, p.y, p.z, o)) continue;
      var w = p.s * o.k;
      if (o.x < -w || o.x > V.W + w || o.y < -w * 0.3 || o.y > V.H + w * 0.3) continue;
      if (o.d < 250) continue;
      order.push([o.d, o.x, o.y, w, p.v, U.sstep(250, 700, o.d)]);
    }
    order.sort(function (a, b) { return b[0] - a[0]; });
    /* 手前の山にかくれる：深さの段ごとに、その段より手前の地形の線で切る */
    var snaps = B.snaps, snT = T.snapsT, rs = B.rs, curSnap = -2;
    c.save();
    for (var j = 0; j < order.length; j++) {
      var q = order[j];
      var si = -1;
      for (var m = snT.length - 1; m >= 0; m--) if (q[0] > snT[m]) { si = m; break; }
      if (si !== curSnap) {
        c.restore(); c.save();
        if (si >= 0) {
          var sn = snaps[si], bw = B.w;
          c.beginPath(); c.moveTo(0, 0);
          for (var u = 0; u < bw; u += 2) c.lineTo(u / rs, sn[u] / rs);
          c.lineTo(V.W, sn[bw - 1] / rs); c.lineTo(V.W, 0); c.closePath();
          c.clip();
        }
        curSnap = si;
      }
      var sp = SPR[q[4]];
      /* 遠いほどかすむ */
      var hk = RW.rope.hazeK(q[0], W.CLOUD_BASE + 80);
      c.globalAlpha = vis * q[5] * (0.9 - 0.45 * hk);
      c.drawImage(sp.cv, q[1] - q[3] * 0.5, q[2] - q[3] * 0.19, q[3], q[3] * 0.3);
    }
    c.restore();
    c.globalAlpha = 1;
  };

  /* ---------- 雲の中 ---------- */
  var WISP = null, wisps = [];
  function makeWisp() {
    var n = 128; WISP = U.makeCanvas(n, n);
    var c = WISP.getContext('2d'), gr = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, n, n);
  }
  /* カメラのまわりの雲の濃さ（0..1） */
  C.density = function (x, y, z) {
    if (!W.cloudsReady()) return 0;
    var gr = W.mid.inside(x, z) ? W.mid : W.far;
    var fx = Math.round((x - gr.x0) * gr.inv), fz = Math.round((z - gr.z0) * gr.inv);
    var top = gr.CH[U.clamp(fz, 0, gr.nz - 1) * gr.nx + U.clamp(fx, 0, gr.nx - 1)];
    var lo = U.sstep(W.CLOUD_BASE - 25, W.CLOUD_BASE + 45, y), hi = 1 - U.sstep(top - 45, top + 25, y);
    return lo * hi;
  };
  var lastCam = null;
  C.update = function (dt) {
    var d = C.density(V.x, V.y, V.z);
    C.fog = U.approach(C.fog, d, 3, dt);
    if (!WISP) makeWisp();
    /* 雲のきれはし：カメラが動くと流れる */
    var mvx = 0, mvy = 0;
    if (lastCam) { mvx = (V.x - lastCam[0]); mvy = (V.y - lastCam[1]); }
    lastCam = [V.x, V.y];
    var near = C.fog > 0.02 || (V.y > W.CLOUD_BASE - 80 && V.y < W.CLOUD_TOP + 120 && T.cloudOn < 0.99);
    if (near && wisps.length < 14) {
      wisps.push({ x: V.W * (0.6 + Math.random() * 0.9), y: V.H * (Math.random() * 1.1 - 0.05), r: V.H * (0.25 + Math.random() * 0.45), a: 0, life: 0, L: 2.5 + Math.random() * 2.5 });
    }
    var k = V.f / 60;
    for (var i = wisps.length - 1; i >= 0; i--) {
      var w = wisps[i];
      w.life += dt;
      w.x -= mvx * k * 1.2 + dt * 12; w.y += mvy * k * 1.2;
      w.a = Math.min(1, w.life / 0.8) * Math.min(1, (w.L - w.life) / 0.8);
      if (w.life > w.L || w.x < -w.r * 1.2) wisps.splice(i, 1);
    }
  };
  C.fogColor = function () {
    var a = U.mix(S.L.cSun, [255, 255, 255], 0.3), b = U.mix(S.L.cSky, S.hor, 0.5);
    return U.mix(b, a, 0.62);
  };
  /* 手前のゴンドラより奥 */
  C.fogBack = function (c) {
    var f = C.fog;
    if (f < 0.01) return;
    c.fillStyle = U.rgb(C.fogColor(), U.sstep(0, 0.85, f));
    c.fillRect(0, 0, V.W, V.H);
  };
  /* いちばん手前 */
  C.fogFront = function (c) {
    var f = C.fog, col = C.fogColor();
    if (f > 0.01) { c.fillStyle = U.rgb(col, f * 0.42); c.fillRect(0, 0, V.W, V.H); }
    if (!wisps.length || !WISP) return;
    var amt = Math.max(f, 0.35 * (1 - T.cloudOn) * U.sstep(W.CLOUD_BASE - 80, W.CLOUD_BASE, V.y) * (1 - U.sstep(W.CLOUD_TOP + 40, W.CLOUD_TOP + 120, V.y)));
    if (amt < 0.01) return;
    c.save();
    for (var i = 0; i < wisps.length; i++) {
      var w = wisps[i];
      c.globalAlpha = w.a * amt * 0.55;
      c.drawImage(WISP, w.x - w.r * 1.4, w.y - w.r * 0.6, w.r * 2.8, w.r * 1.2);
    }
    c.restore();
  };
})(window);
