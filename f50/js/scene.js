/* 製氷 — 冷凍室の背景（起動時と画面サイズが変わったときに1枚の絵にする）とファン */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U, V = SEI.view, cam = SEI.cam, Wd = SEI.world;
  var S = SEI.scene = { bg: null, bgData: null, floorTex: null };
  var noise = U.makeNoise(17), noise2 = U.makeNoise(91);

  /* ---------- 小さな模様（タイル） ---------- */
  var tiles = {};
  function makeTiles() {
    var r = U.rng(5), c, i, x, y;
    /* 細かなざらつき */
    var grain = U.canvas(256, 256); c = grain.getContext('2d');
    var id = c.createImageData(256, 256), d = id.data;
    for (i = 0; i < 256 * 256; i++) {
      var v = r() < 0.5 ? 0 : 255;
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = (r() * r() * 60) | 0;
    }
    c.putImageData(id, 0, 0); tiles.grain = grain;
    /* 霜（白い結晶の粒と小さな羽） */
    var fr = U.canvas(256, 256); c = fr.getContext('2d');
    for (i = 0; i < 5200; i++) {
      x = r() * 256; y = r() * 256;
      var s = r() * r();
      c.fillStyle = 'rgba(255,255,255,' + (0.12 + s * 0.5).toFixed(2) + ')';
      c.fillRect(x, y, 0.5 + s * 1.1, 0.5 + s * 1.0);
    }
    c.strokeStyle = 'rgba(255,255,255,0.32)'; c.lineWidth = 0.5;
    for (i = 0; i < 220; i++) {
      x = r() * 256; y = r() * 256;
      var a = r() * U.TAU, L = 2 + r() * 5;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
      for (var k = 1; k < 4; k++) {
        var bx = x + Math.cos(a) * L * k / 4, by = y + Math.sin(a) * L * k / 4, bl = L * 0.35 * (1 - k / 5);
        c.moveTo(bx, by); c.lineTo(bx + Math.cos(a + 1.05) * bl, by + Math.sin(a + 1.05) * bl);
        c.moveTo(bx, by); c.lineTo(bx + Math.cos(a - 1.05) * bl, by + Math.sin(a - 1.05) * bl);
      }
      c.stroke();
    }
    tiles.frost = fr;
    /* ステンレスのヘアライン（横のすじ） */
    var br = U.canvas(256, 128); c = br.getContext('2d');
    for (i = 0; i < 520; i++) {
      y = r() * 128; var w = 30 + r() * 220; x = r() * 256;
      var lv = r() < 0.5 ? 255 : 0;
      c.fillStyle = 'rgba(' + lv + ',' + lv + ',' + lv + ',' + (0.03 + r() * 0.07).toFixed(3) + ')';
      c.fillRect(x, y, w, 0.6 + r() * 0.8);
      c.fillRect(x - 256, y, w, 0.6 + r() * 0.8);
    }
    tiles.brush = br;
  }
  S.tiles = tiles;
  S.pattern = function (c, name) { return c.createPattern(tiles[name], 'repeat'); };

  /* ---------- 床の模様（真上から見た絵） ---------- */
  var FX0 = -5.6, FX1 = Wd.XR, FZ0 = -3.2, FZ1 = Wd.ZW;
  S.floorRect = [FX0, FZ0, FX1, FZ1];
  /* 床の明るさ（天井の照明） */
  function floorLight(x, z) {
    var L = 0.42, lp = Wd.lamps;
    for (var i = 0; i < lp.length; i++) {
      var dx = x - lp[i][0], dz = z - lp[i][2], dy = lp[i][1];
      var d2 = dx * dx + dz * dz + dy * dy;
      L += 0.16 * dy * dy * dy / Math.pow(d2, 1.5);
    }
    /* 壁ぎわは少し暗い */
    L *= 0.72 + 0.28 * U.sstep(0, 0.9, Wd.ZW - z) ;
    L *= 0.75 + 0.25 * U.sstep(0, 0.8, Wd.XR - x);
    return L;
  }
  S.floorLight = floorLight;
  function makeFloor() {
    var ppm = 92, w = Math.round((FX1 - FX0) * ppm), h = Math.round((FZ1 - FZ0) * ppm);
    var cv = U.canvas(w, h), c = cv.getContext('2d'), id = c.createImageData(w, h), d = id.data;
    var r = U.rng(33);
    for (var j = 0; j < h; j++) {
      var z = FZ1 - (j + 0.5) / ppm;
      for (var i = 0; i < w; i++) {
        var x = FX0 + (i + 0.5) / ppm;
        var n1 = noise.fbm(x * 0.9, z * 0.9, 4), n2 = noise2(x * 11, z * 11), sp = r() - 0.5;
        var cr = 0.44 + n1 * 0.07 + n2 * 0.022 + sp * 0.05, cg = cr + 0.025, cb = cr + 0.05;
        /* 濡れたところ（少し暗く青い） */
        var wet = U.sstep(0.12, 0.42, noise2.fbm(x * 0.45 + 7, z * 0.45 - 3, 3));
        cr -= wet * 0.08; cg -= wet * 0.06; cb -= wet * 0.03;
        /* 霜（壁ぎわと奥） */
        var fr = Math.max(U.sstep(0.9, 0.0, Wd.ZW - z), U.sstep(0.8, 0.0, Wd.XR - x)) * (0.55 + 0.45 * noise.fbm(x * 3, z * 3, 3));
        fr = U.sat(fr + (r() - 0.5) * 0.25 * fr);
        cr += (0.8 - cr) * fr * 0.7; cg += (0.86 - cg) * fr * 0.7; cb += (0.92 - cb) * fr * 0.7;
        /* 切れ目（2m ごと） */
        var jx = Math.abs(((x + 2.1) % 2.4 + 2.4) % 2.4 - 1.2), jz = Math.abs(((z - 1.7) % 2.4 + 2.4) % 2.4 - 1.2);
        var cut = Math.max(U.sstep(1.192, 1.2, jx), U.sstep(1.192, 1.2, jz));
        if (Math.abs(x) < 0.9 && Math.abs(z) < 0.62) cut = 0;
        cr *= 1 - cut * 0.45; cg *= 1 - cut * 0.45; cb *= 1 - cut * 0.42;
        /* 黄色い線（通路） */
        var yl = 0, pw = 1.2 / ppm;
        if (x < Wd.XR - 0.6) yl = Math.max(yl, U.sstep(0.05 + pw, 0.05 - pw, Math.abs(z - 2.25)));
        if (z < 2.3) yl = Math.max(yl, U.sstep(0.05 + pw, 0.05 - pw, Math.abs(x - (Wd.XR - 0.65))));
        if (yl) {
          var worn = U.sat(0.55 + noise2.fbm(x * 6, z * 6, 3) * 1.1 + sp * 0.3);
          worn *= yl;
          cr += (0.8 - cr) * worn; cg += (0.62 - cg) * worn; cb += (0.14 - cb) * worn;
        }
        /* 排水みぞ（型のうしろ） */
        if (Math.abs(z - 1.02) < 0.07 && Math.abs(x) < 1.5) {
          var bar = 0.5 + 0.5 * Math.cos(x * 22 * U.TAU);
          var edge = Math.abs(z - 1.02) > 0.055;
          var gv = edge ? 0.6 : 0.12 + 0.3 * bar * bar;
          cr = gv; cg = gv + 0.02; cb = gv + 0.04;
        }
        var L = floorLight(x, z);
        var k = (j * w + i) * 4;
        d[k] = U.clamp(cr * L, 0, 1) * 255; d[k + 1] = U.clamp(cg * L, 0, 1) * 255; d[k + 2] = U.clamp(cb * L, 0, 1) * 255; d[k + 3] = 255;
      }
    }
    c.putImageData(id, 0, 0);
    S.floorTex = cv; S.floorPPM = ppm;
  }

  /* ---------- 背景を描く ---------- */
  function lin(c, x0, y0, x1, y1, stops) {
    var gr = c.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    return gr;
  }
  function P(x, y, z) { return cam.p(x, y, z, [0, 0, 0]); }

  function drawWalls(c) {
    var ZW = Wd.ZW, XR = Wd.XR, i;
    var W = V.W, H = V.H;
    /* 奥の壁 */
    var a = P(-7, 0, ZW), b = P(XR, 0, ZW), top = P(-1, 4.6, ZW);
    V.path(c, [[-7, 0, ZW], [XR, 0, ZW], [XR, 6, ZW], [-7, 6, ZW]]);
    c.fillStyle = lin(c, 0, top[1], 0, b[1], [[0, '#a9b6c0'], [0.45, '#8f9ea9'], [1, '#6f7e8a']]);
    c.fill();
    /* パネル（1.2m ごと）すこしずつ明るさがちがう */
    var r = U.rng(8);
    for (var x = -7; x < XR; x += 1.2) {
      var x2 = Math.min(XR, x + 1.2);
      V.path(c, [[x, 0.3, ZW], [x2, 0.3, ZW], [x2, 6, ZW], [x, 6, ZW]]);
      c.fillStyle = 'rgba(' + (r() < 0.5 ? '255,255,255' : '20,30,40') + ',' + (0.02 + r() * 0.05).toFixed(3) + ')';
      c.fill();
      /* 継ぎ目：暗い線と明るい線 */
      if (x > -7) {
        var s0 = P(x, 0.3, ZW), s1 = P(x, 6, ZW);
        c.strokeStyle = 'rgba(40,52,62,0.55)'; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(s0[0], s0[1]); c.lineTo(s1[0], s1[1]); c.stroke();
        c.strokeStyle = 'rgba(235,242,248,0.35)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(s0[0] + 1.4, s0[1]); c.lineTo(s1[0] + 1.4, s1[1]); c.stroke();
      }
    }
    /* 右の壁（日の当たらない面なので少し暗い） */
    V.path(c, [[XR, 0, -3.5], [XR, 0, ZW], [XR, 6, ZW], [XR, 6, -3.5]]);
    var rb = P(XR, 0, -1), rt = P(XR, 3, 1);
    c.fillStyle = lin(c, 0, rt[1], 0, rb[1], [[0, '#8796a2'], [1, '#5d6b77']]);
    c.fill();
    for (var z = ZW - 1.2; z > -3.5; z -= 1.2) {
      var q0 = P(XR, 0.3, z), q1 = P(XR, 6, z);
      c.strokeStyle = 'rgba(36,46,56,0.5)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(q0[0], q0[1]); c.lineTo(q1[0], q1[1]); c.stroke();
      c.strokeStyle = 'rgba(220,230,238,0.25)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(q0[0] - 1.3, q0[1]); c.lineTo(q1[0] - 1.3, q1[1]); c.stroke();
    }
    /* すみ（壁と壁）の影 */
    var k0 = P(XR, 0, ZW), k1 = P(XR, 6, ZW);
    var ag = c.createLinearGradient(k0[0] - 60, 0, k0[0] + 40, 0);
    ag.addColorStop(0, 'rgba(20,30,40,0)'); ag.addColorStop(0.6, 'rgba(20,30,40,0.25)'); ag.addColorStop(1, 'rgba(20,30,40,0)');
    c.fillStyle = ag; c.fillRect(k0[0] - 60, k1[1], 100, k0[1] - k1[1]);
    /* けこみ板（下 30cm のステンレス） */
    V.path(c, [[-7, 0, ZW - 0.005], [XR, 0, ZW - 0.005], [XR, 0.3, ZW - 0.005], [-7, 0.3, ZW - 0.005]]);
    var kb = P(0, 0, ZW), kt = P(0, 0.3, ZW);
    c.fillStyle = lin(c, 0, kt[1], 0, kb[1], [[0, '#8a959e'], [0.08, '#6c7882'], [1, '#56616b']]); c.fill();
    V.path(c, [[XR - 0.005, 0, -3.5], [XR - 0.005, 0, ZW], [XR - 0.005, 0.3, ZW], [XR - 0.005, 0.3, -3.5]]);
    c.fillStyle = '#4e5963'; c.fill();
    /* 上のふち（明るいすじ） */
    c.strokeStyle = 'rgba(220,228,235,0.5)'; c.lineWidth = 1.2;
    V.path(c, [[-7, 0.3, ZW - 0.005], [XR, 0.3, ZW - 0.005], [XR - 0.005, 0.3, -3.5]], false); c.stroke();
    /* 床とのさかい目 */
    c.strokeStyle = 'rgba(25,32,40,0.6)'; c.lineWidth = 2;
    V.path(c, [[-7, 0, ZW], [XR, 0, ZW], [XR, 0, -3.5]], false); c.stroke();
    /* ざらつき */
    c.save();
    V.path(c, [[-7, 0, ZW], [XR, 0, ZW], [XR, 0, -3.5], [XR, 6, -3.5], [XR, 6, ZW], [-7, 6, ZW]]);
    c.clip();
    c.globalAlpha = 0.35; c.fillStyle = S.pattern(c, 'grain'); c.fillRect(0, 0, W, H);
    /* 下のほうの霜 */
    var fb = P(0, 0, ZW), ft = P(0, 1.0, ZW);
    var fcv = U.canvas(V.canvas.width, V.canvas.height), fc = fcv.getContext('2d');
    fc.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    fc.fillStyle = S.pattern(fc, 'frost'); fc.fillRect(0, 0, W, H);
    fc.globalCompositeOperation = 'destination-in';
    fc.fillStyle = lin(fc, 0, ft[1], 0, fb[1], [[0, 'rgba(0,0,0,0)'], [0.7, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0.9)']]);
    fc.fillRect(0, 0, W, H);
    c.globalAlpha = 0.6;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(fcv, 0, 0);
    c.restore();
  }

  /* 霜のついた冷媒の配管（横） */
  function pipeH(c, y, zoff, rad, x0, x1, seed) {
    var ZW = Wd.ZW, z = ZW - zoff, n = Math.ceil((x1 - x0) / 0.06), i, q = [0, 0, 0];
    var up = [], dn = [];
    for (i = 0; i <= n; i++) {
      var x = x0 + (x1 - x0) * i / n;
      var lump = 1 + 0.18 * noise(x * 9 + seed, seed) + 0.08 * noise(x * 31, seed * 3);
      cam.p(x, y + rad * lump, z, q); up.push([q[0], q[1]]);
      cam.p(x, y - rad * lump * 0.95, z, q); dn.push([q[0], q[1]]);
    }
    c.beginPath();
    c.moveTo(up[0][0], up[0][1]);
    for (i = 1; i <= n; i++) c.lineTo(up[i][0], up[i][1]);
    for (i = n; i >= 0; i--) c.lineTo(dn[i][0], dn[i][1]);
    c.closePath();
    var m = P((x0 + x1) * 0.5, y, z), mt = P((x0 + x1) * 0.5, y + rad, z), mb = P((x0 + x1) * 0.5, y - rad, z);
    c.fillStyle = lin(c, 0, mt[1], 0, mb[1], [[0, '#f4f8fb'], [0.35, '#dbe5ec'], [0.75, '#a9b8c4'], [1, '#7d8d9a']]);
    c.fill();
    c.save(); c.clip();
    c.globalAlpha = 0.7; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H);
    c.restore();
    /* 壁に落ちる影 */
    c.strokeStyle = 'rgba(30,40,50,0.18)'; c.lineWidth = Math.max(1, (mb[1] - mt[1]) * 0.35);
    c.beginPath();
    for (i = 0; i <= n; i++) { var p2 = dn[i]; if (i === 0) c.moveTo(p2[0], p2[1] + c.lineWidth * 0.8); else c.lineTo(p2[0], p2[1] + c.lineWidth * 0.8); }
    c.stroke();
    /* 金具 */
    c.fillStyle = '#4a5560';
    for (var bx = Math.ceil(x0 / 1.5) * 1.5; bx < x1; bx += 1.5) {
      V.path(c, [[bx - 0.03, y + rad * 1.25, z], [bx + 0.03, y + rad * 1.25, z], [bx + 0.03, y - rad * 1.25, z], [bx - 0.03, y - rad * 1.25, z]]);
      c.fill();
    }
  }
  /* たての配管とバルブ */
  function pipeV(c, x, zoff, rad, y0, y1) {
    var z = Wd.ZW - zoff;
    var a = P(x - rad, y0, z), b = P(x + rad, y0, z), cc = P(x + rad, y1, z), d = P(x - rad, y1, z);
    c.beginPath(); c.moveTo(a[0], a[1]);
    var n = 24, i, q = [0, 0, 0];
    for (i = 0; i <= n; i++) { var yy = y0 + (y1 - y0) * i / n; cam.p(x - rad * (1 + 0.15 * noise(yy * 8, 4)), yy, z, q); c.lineTo(q[0], q[1]); }
    for (i = n; i >= 0; i--) { var y2 = y0 + (y1 - y0) * i / n; cam.p(x + rad * (1 + 0.15 * noise(y2 * 8, 9)), y2, z, q); c.lineTo(q[0], q[1]); }
    c.closePath();
    c.fillStyle = lin(c, a[0], 0, b[0], 0, [[0, '#9fb0bd'], [0.35, '#eef4f8'], [0.7, '#c5d2dc'], [1, '#7c8c99']]);
    c.fill();
    c.save(); c.clip(); c.globalAlpha = 0.6; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H); c.restore();
  }
  function valve(c, x, y, zoff) {
    var z = Wd.ZW - zoff, m = V.localAffine([x, y, z], [1, 0, 0], [0, -1, 0]);
    c.save();
    V.setLocal(c, m);
    /* 胴 */
    c.fillStyle = '#7b8792'; c.fillRect(-0.06, -0.05, 0.12, 0.1);
    c.fillStyle = '#5c6873'; c.fillRect(-0.012, -0.16, 0.024, 0.12);
    /* ハンドル（赤） */
    c.translate(0, -0.17);
    c.strokeStyle = '#b8402f'; c.lineWidth = 0.022;
    c.beginPath(); c.ellipse(0, 0, 0.1, 0.03, 0, 0, U.TAU); c.stroke();
    c.strokeStyle = 'rgba(255,190,170,0.6)'; c.lineWidth = 0.008;
    c.beginPath(); c.ellipse(0, -0.006, 0.1, 0.03, 0, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    /* 霜 */
    c.fillStyle = 'rgba(240,246,250,0.55)'; c.beginPath(); c.ellipse(0, -0.02, 0.06, 0.012, 0, 0, U.TAU); c.fill();
    c.restore();
  }

  /* ユニットクーラー（前の面だけ見える） */
  var CL = { x0: -2.15, x1: -0.25, y0: 1.28, y1: 2.06, zoff: 0.62, fans: [] };
  S.cooler = CL;
  function drawCooler(c) {
    var z = Wd.ZW - CL.zoff, x0 = CL.x0, x1 = CL.x1, y0 = CL.y0, y1 = CL.y1;
    /* 壁に落ちる影 */
    V.path(c, [[x0 - 0.05, y0 - 0.12, Wd.ZW], [x1 + 0.12, y0 - 0.12, Wd.ZW], [x1 + 0.12, y1, Wd.ZW], [x0 - 0.05, y1, Wd.ZW]]);
    c.fillStyle = 'rgba(30,40,50,0.22)'; c.fill();
    /* 右の側面（少しだけ見える） */
    V.path(c, [[x1, y0, z], [x1, y0, Wd.ZW], [x1, y1, Wd.ZW], [x1, y1, z]]);
    c.fillStyle = '#7e8a95'; c.fill();
    /* 下の面（受け皿） */
    V.path(c, [[x0, y0, z], [x1, y0, z], [x1, y0, Wd.ZW], [x0, y0, Wd.ZW]]);
    c.fillStyle = '#6b7783'; c.fill();
    /* 前の面 */
    var t = P(x0, y1, z), b = P(x0, y0, z);
    V.path(c, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]);
    c.fillStyle = lin(c, 0, t[1], 0, b[1], [[0, '#d4dbe1'], [0.5, '#bcc6ce'], [1, '#9eaab4']]);
    c.fill();
    c.save(); c.clip(); c.globalAlpha = 0.25; c.fillStyle = S.pattern(c, 'grain'); c.fillRect(0, 0, V.W, V.H); c.restore();
    /* ふちの線 */
    c.strokeStyle = 'rgba(70,82,94,0.6)'; c.lineWidth = 1.2;
    V.path(c, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]); c.stroke();
    /* 受け皿（下の出っぱり）と霜 */
    V.path(c, [[x0 - 0.03, y0 + 0.05, z - 0.04], [x1 + 0.03, y0 + 0.05, z - 0.04], [x1 + 0.03, y0 - 0.03, z - 0.04], [x0 - 0.03, y0 - 0.03, z - 0.04]]);
    c.fillStyle = '#8a96a1'; c.fill();
    c.save(); c.clip(); c.globalAlpha = 0.85; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H); c.restore();
    /* ファンの穴（羽根は毎フレーム描く） */
    CL.fans.length = 0;
    var nf = 3, i;
    for (i = 0; i < nf; i++) {
      var fx = x0 + (x1 - x0) * (i + 0.5) / nf, fy = (y0 + y1) * 0.5 + 0.01;
      var m = V.localAffine([fx, fy, z], [1, 0, 0], [0, -1, 0]);
      CL.fans.push({ x: fx, y: fy, z: z, m: m, r: 0.25 });
      c.save(); V.setLocal(c, m);
      /* 外の輪（ベルマウス） */
      var gr = c.createRadialGradient(0, 0, 0.2, 0, 0, 0.3);
      gr.addColorStop(0, '#2b333b'); gr.addColorStop(0.75, '#7f8b96'); gr.addColorStop(1, '#c9d2d9');
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, 0.3, 0, U.TAU); c.fill();
      c.fillStyle = '#1c232a'; c.beginPath(); c.arc(0, 0, 0.255, 0, U.TAU); c.fill();
      /* 奥のフィン（たてのすじ） */
      c.strokeStyle = 'rgba(120,135,148,0.35)'; c.lineWidth = 0.004;
      c.beginPath();
      for (var fxx = -0.25; fxx <= 0.25; fxx += 0.012) { var hh = Math.sqrt(Math.max(0, 0.065 - fxx * fxx)); c.moveTo(fxx, -hh); c.lineTo(fxx, hh); }
      c.stroke();
      /* 霜の輪 */
      c.strokeStyle = 'rgba(240,246,250,0.55)'; c.lineWidth = 0.02;
      c.beginPath(); c.arc(0, 0, 0.285, Math.PI * 0.15, Math.PI * 0.85); c.stroke();
      c.restore();
    }
    /* 霜（下のふちに厚く） */
    c.save();
    V.path(c, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]); c.clip();
    var fb = P(0, y0, z), ft = P(0, y0 + 0.25, z);
    c.globalAlpha = 0.5;
    c.fillStyle = S.pattern(c, 'frost');
    c.beginPath(); c.rect(0, ft[1], V.W, fb[1] - ft[1] + 2); c.fill();
    c.restore();
    /* 冷媒の管がクーラーへ入る */
    pipeH(c, 1.9, 0.25, 0.05, x1, Wd.XR, 4);
  }

  /* ファンのガード（金網）の絵 */
  var guard = null;
  function makeGuard() {
    var n = 256; guard = U.canvas(n, n);
    var c = guard.getContext('2d'), R = n / 2;
    c.translate(R, R);
    c.strokeStyle = 'rgba(150,162,172,0.95)'; c.lineWidth = 2;
    for (var r = 10; r < R - 6; r += 11) { c.beginPath(); c.arc(0, 0, r, 0, U.TAU); c.stroke(); }
    c.lineWidth = 3;
    for (var k = 0; k < 8; k++) { var a = k / 8 * U.TAU; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * (R - 6), Math.sin(a) * (R - 6)); c.stroke(); }
    c.fillStyle = 'rgba(170,180,190,1)'; c.beginPath(); c.arc(0, 0, 12, 0, U.TAU); c.fill();
    /* 霜の粒 */
    var rr = U.rng(3);
    c.fillStyle = 'rgba(245,250,252,0.8)';
    for (var i = 0; i < 260; i++) {
      var a2 = rr() * U.TAU, d2 = (0.3 + 0.7 * Math.sqrt(rr())) * (R - 6);
      if (Math.sin(a2) < -0.2 && rr() < 0.6) continue;
      c.fillRect(Math.cos(a2) * d2, Math.sin(a2) * d2, 1.5 + rr() * 2, 1.5 + rr() * 2);
    }
  }
  /* ファンの羽根（毎フレーム） */
  S.drawFans = function (c, ang, speed) {
    var fans = CL.fans, d = V.dpr;
    for (var i = 0; i < fans.length; i++) {
      var F = fans[i];
      c.save(); V.setLocal(c, F.m);
      /* 回転のぶれ：速いほど羽根がぼやけて円盤に見える */
      var blur = U.sat((speed - 2) / 10);
      c.fillStyle = 'rgba(70,80,90,' + (0.35 * blur).toFixed(3) + ')';
      c.beginPath(); c.arc(0, 0, 0.235, 0, U.TAU); c.fill();
      c.fillStyle = 'rgba(62,72,82,' + (0.95 - 0.7 * blur).toFixed(3) + ')';
      var a0 = ang * (i % 2 ? 1.07 : 1) + i;
      for (var k = 0; k < 5; k++) {
        var a = a0 + k / 5 * U.TAU;
        c.beginPath();
        c.moveTo(Math.cos(a) * 0.04, Math.sin(a) * 0.04);
        c.quadraticCurveTo(Math.cos(a + 0.35) * 0.2, Math.sin(a + 0.35) * 0.2, Math.cos(a + 0.5) * 0.23, Math.sin(a + 0.5) * 0.23);
        c.quadraticCurveTo(Math.cos(a + 0.05) * 0.2, Math.sin(a + 0.05) * 0.2, Math.cos(a - 0.3) * 0.04, Math.sin(a - 0.3) * 0.04);
        c.fill();
      }
      c.fillStyle = '#566270'; c.beginPath(); c.arc(0, 0, 0.045, 0, U.TAU); c.fill();
      c.drawImage(guard, -0.3, -0.3, 0.6, 0.6);
      c.restore();
    }
  };

  /* 奥の、ほかの型（もう凍って霜がついている） */
  function drawOtherMold(c, cx, cz, s) {
    var hx = 0.66 * s, hz = 0.42 * s, h0 = 0.04, h1 = 0.67 * s;
    /* 底板と床の影 */
    V.path(c, [[cx - hx - 0.12, 0, cz - hz - 0.12], [cx + hx + 0.12, 0, cz - hz - 0.12], [cx + hx + 0.12, 0, cz + hz + 0.12], [cx - hx - 0.12, 0, cz + hz + 0.12]]);
    c.fillStyle = 'rgba(20,28,36,0.25)'; c.fill();
    V.path(c, [[cx - hx - 0.06, 0, cz - hz - 0.06], [cx + hx + 0.06, 0, cz - hz - 0.06], [cx + hx + 0.06, h0, cz - hz - 0.06], [cx - hx - 0.06, h0, cz - hz - 0.06]]);
    c.fillStyle = '#56616b'; c.fill();
    /* 見える側面 */
    var leftVisible = cam.E[0] < cx - hx, rightVisible = cam.E[0] > cx + hx;
    var t = P(cx, h1, cz - hz), b = P(cx, h0, cz - hz);
    V.path(c, [[cx - hx, h0, cz - hz], [cx + hx, h0, cz - hz], [cx + hx, h1, cz - hz], [cx - hx, h1, cz - hz]]);
    c.fillStyle = lin(c, 0, t[1], 0, b[1], [[0, '#8794a0'], [0.5, '#6d7a86'], [1, '#56626d']]); c.fill();
    for (var rb = 0; rb < 2; rb++) {
      var yb = h0 + (h1 - h0) * (rb ? 0.73 : 0.32);
      c.strokeStyle = 'rgba(200,212,222,0.5)'; c.lineWidth = 1;
      V.path(c, [[cx - hx, yb, cz - hz], [cx + hx, yb, cz - hz]], false); c.stroke();
    }
    if (leftVisible) {
      V.path(c, [[cx - hx, h0, cz - hz], [cx - hx, h0, cz + hz], [cx - hx, h1, cz + hz], [cx - hx, h1, cz - hz]]);
      c.fillStyle = '#5f6c77'; c.fill();
    }
    if (rightVisible) {
      V.path(c, [[cx + hx, h0, cz - hz], [cx + hx, h0, cz + hz], [cx + hx, h1, cz + hz], [cx + hx, h1, cz - hz]]);
      c.fillStyle = '#7f8b96'; c.fill();
    }
    /* 上の面（凍った面） */
    V.path(c, [[cx - hx, h1, cz - hz], [cx + hx, h1, cz - hz], [cx + hx, h1, cz + hz], [cx - hx, h1, cz + hz]]);
    c.fillStyle = '#c9d4dc'; c.fill();
    V.path(c, [[cx - hx + 0.035, h1 - 0.005, cz - hz + 0.035], [cx + hx - 0.035, h1 - 0.005, cz - hz + 0.035], [cx + hx - 0.035, h1 - 0.005, cz + hz - 0.035], [cx - hx + 0.035, h1 - 0.005, cz + hz - 0.035]]);
    var it = P(cx, h1, cz + hz), ib = P(cx, h1, cz - hz);
    c.fillStyle = lin(c, 0, it[1], 0, ib[1], [[0, '#c6d8e4'], [1, '#93aebf']]); c.fill();
    /* 霜（下のほうに） */
    c.save();
    V.path(c, [[cx - hx, h0, cz - hz], [cx + hx, h0, cz - hz], [cx + hx, h1, cz - hz], [cx + hx, h1, cz + hz], [cx - hx, h1, cz + hz], [cx - hx, h0, cz + hz]]);
    c.clip();
    var fb = P(cx, h0, cz - hz), ft = P(cx, h1, cz - hz);
    var fcv = c.createLinearGradient(0, ft[1], 0, fb[1]);
    fcv.addColorStop(0, 'rgba(230,238,244,0.02)'); fcv.addColorStop(1, 'rgba(230,238,244,0.2)');
    c.fillStyle = fcv; c.fillRect(0, 0, V.W, V.H);
    c.globalAlpha = 0.22; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H);
    c.restore();
    /* ふちの線 */
    c.strokeStyle = 'rgba(235,242,247,0.7)'; c.lineWidth = 1;
    V.path(c, [[cx - hx, h1, cz + hz], [cx - hx, h1, cz - hz], [cx + hx, h1, cz - hz]], false); c.stroke();
  }

  /* 底板（動かない）と、その下の影 */
  function drawBase(c) {
    var B = Wd.base;
    V.path(c, [[B.x0 - 0.2, 0, B.z0 - 0.15], [B.x1 + 0.2, 0, B.z0 - 0.15], [B.x1 + 0.2, 0, B.z1 + 0.2], [B.x0 - 0.2, 0, B.z1 + 0.2]]);
    var ctr = P(0, 0, 0), e = P(B.x1 + 0.3, 0, 0);
    var gr = c.createRadialGradient(ctr[0], ctr[1], 0, ctr[0], ctr[1], Math.abs(e[0] - ctr[0]) * 1.05);
    gr.addColorStop(0, 'rgba(15,22,30,0.55)'); gr.addColorStop(0.7, 'rgba(15,22,30,0.35)'); gr.addColorStop(1, 'rgba(15,22,30,0)');
    c.save(); c.translate(ctr[0], ctr[1]); c.scale(1, 0.45); c.translate(-ctr[0], -ctr[1]);
    c.fillStyle = gr; c.beginPath(); c.arc(ctr[0], ctr[1], Math.abs(e[0] - ctr[0]) * 1.05, 0, U.TAU); c.fill();
    c.restore();
    /* 前と左の側面 */
    V.path(c, [[B.x0, B.y0, B.z0], [B.x1, B.y0, B.z0], [B.x1, B.y1, B.z0], [B.x0, B.y1, B.z0]]);
    c.fillStyle = '#3e4851'; c.fill();
    V.path(c, [[B.x0, B.y0, B.z0], [B.x0, B.y0, B.z1], [B.x0, B.y1, B.z1], [B.x0, B.y1, B.z0]]);
    c.fillStyle = '#353e47'; c.fill();
    /* 上の面 */
    V.path(c, [[B.x0, B.y1, B.z0], [B.x1, B.y1, B.z0], [B.x1, B.y1, B.z1], [B.x0, B.y1, B.z1]]);
    var t = P(0, B.y1, B.z1), b = P(0, B.y1, B.z0);
    c.fillStyle = lin(c, 0, t[1], 0, b[1], [[0, '#4f5a64'], [1, '#414c56']]); c.fill();
    c.save(); c.clip(); c.globalAlpha = 0.22; c.fillStyle = S.pattern(c, 'brush'); c.fillRect(0, 0, V.W, V.H); c.restore();
    c.strokeStyle = 'rgba(210,220,228,0.55)'; c.lineWidth = 1;
    V.path(c, [[B.x0, B.y1, B.z1], [B.x0, B.y1, B.z0], [B.x1, B.y1, B.z0]], false); c.stroke();
  }

  /* 天井の照明のにじみ（画面の上のほうを少し明るく） */
  function drawCeilingGlow(c) {
    var gr = c.createLinearGradient(0, 0, 0, V.H * 0.35);
    gr.addColorStop(0, 'rgba(225,236,245,0.22)'); gr.addColorStop(1, 'rgba(225,236,245,0)');
    c.fillStyle = gr; c.fillRect(0, 0, V.W, V.H * 0.35);
  }

  S.init = function () {
    makeTiles();
    makeGuard();
    makeFloor();
  };

  S.bake = function () {
    var cw = V.canvas.width, ch = V.canvas.height;
    /* 読み出しは1枚につき1回だけ（毎回新しいキャンバス） */
    S.bg = U.canvas(cw, ch);
    var c = S.bg.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#3b4650'; c.fillRect(0, 0, cw, ch);
    /* 床（遠近をつけて帯ごとに） */
    var horizon = cam.p(0, 0, Wd.ZW)[1];
    var yTop = Math.max(0, Math.min(horizon, cam.p(Wd.XR, 0, -1)[1]) - 40);
    V.drawPlaneTex(c, S.floorTex, 0, FX0, FZ0, FX1, FZ1, yTop, V.H + 2, -2, V.W + 2, 3, V.dpr);
    c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    /* 床のざらつき */
    c.globalAlpha = 0.3; c.fillStyle = S.pattern(c, 'grain'); c.fillRect(0, horizon - 20, V.W, V.H - horizon + 20); c.globalAlpha = 1;
    drawWalls(c);
    /* 配管 */
    pipeH(c, 2.2, 0.16, 0.065, -7, Wd.XR, 1);
    pipeH(c, 0.95, 0.12, 0.05, 0.3, Wd.XR, 2);
    pipeV(c, -3.2, 0.16, 0.06, 0.35, 2.2);
    valve(c, -3.2, 1.05, 0.16);
    drawCooler(c);
    /* 奥のほかの型 */
    var o = Wd.others;
    for (var i = 0; i < o.length; i++) drawOtherMold(c, o[i][0], o[i][1], o[i][2]);
    drawBase(c);
    drawCeilingGlow(c);
    /* 光線追跡で背景の色を読むためにとっておく */
    S.bgData = c.getImageData(0, 0, cw, ch);
  };
})(window);
