/* 製氷 — 画面の大きさとカメラ（子どもが型を少し上からのぞきこむ位置） */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U;
  var V = SEI.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.7e6 };

  V.init = function (canvas) {
    V.canvas = canvas;
    V.ctx = canvas.getContext('2d', { alpha: false });
    V.resize();
  };
  V.resize = function () {
    var w = g.innerWidth || 1024, h = g.innerHeight || 768;
    var d = Math.min(g.devicePixelRatio || 1, 2);
    var lim = Math.sqrt(V.maxPix / (w * h));
    V.dpr = Math.max(0.5, Math.min(d, lim) * V.quality);
    V.W = w; V.H = h;
    V.canvas.width = Math.round(w * V.dpr); V.canvas.height = Math.round(h * V.dpr);
    V.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in V.ctx) V.ctx.imageSmoothingQuality = 'medium';
    cam.fit();
  };

  /*
   * 世界の座標（メートル）：x 右、y 上、z 奥。床は y=0。
   * 型（氷）は原点のまわり、カメラは左手前の上（目の高さ 1.9m）から見下ろす。
   */
  var cam = SEI.cam = {
    E: [-0.95, 1.78, -1.72], T: [0.02, 0.3, 0.02],
    f: 800, yaw: 0, pitch: 0, cx0: 0, cy0: 0, W: 1, H: 1,
    cyw: 1, syw: 0, cp: 1, sp: 0,
    fit: function () {
      var W = V.W, H = V.H;
      cam.W = W; cam.H = H;
      var portrait = H > W * 1.05;
      cam.f = Math.min(H * (portrait ? 0.86 : 0.83), W * (portrait ? 1.05 : 1.2));
      var dx = cam.T[0] - cam.E[0], dy = cam.T[1] - cam.E[1], dz = cam.T[2] - cam.E[2];
      cam.yaw = Math.atan2(dx, dz);
      cam.cyw = Math.cos(cam.yaw); cam.syw = Math.sin(cam.yaw);
      var dh = Math.sqrt(dx * dx + dz * dz), a = Math.atan2(dy, dh);
      var fy = portrait ? 0.6 : 0.6;
      cam.pitch = Math.atan((H * 0.5 - H * fy) / cam.f) - a;
      cam.cp = Math.cos(cam.pitch); cam.sp = Math.sin(cam.pitch);
      cam.cx0 = W * 0.5; cam.cy0 = H * 0.5;
    },
    /* 世界の点 → 画面（CSS px）。out = [sx, sy, depth] */
    p: function (x, y, z, out) {
      out = out || [0, 0, 0];
      var dx = x - cam.E[0], dy = y - cam.E[1], dz = z - cam.E[2];
      var x1 = dx * cam.cyw - dz * cam.syw, z1 = dx * cam.syw + dz * cam.cyw;
      var y2 = dy * cam.cp + z1 * cam.sp, z2 = -dy * cam.sp + z1 * cam.cp;
      if (z2 < 0.05) z2 = 0.05;
      out[0] = cam.cx0 + cam.f * x1 / z2; out[1] = cam.cy0 - cam.f * y2 / z2; out[2] = z2;
      return out;
    },
    /* 画面の点 → 世界の向き（正規化しない） */
    ray: function (sx, sy, out) {
      out = out || [0, 0, 0];
      var x1 = (sx - cam.cx0) / cam.f, y2 = -(sy - cam.cy0) / cam.f, z2 = 1;
      var dy = y2 * cam.cp - z2 * cam.sp, z1 = y2 * cam.sp + z2 * cam.cp;
      out[0] = x1 * cam.cyw + z1 * cam.syw; out[1] = dy; out[2] = -x1 * cam.syw + z1 * cam.cyw;
      return out;
    },
    /* 画面の点を高さ h の水平面に落とす。当たらなければ null */
    onPlaneY: function (sx, sy, h, out) {
      var d = cam.ray(sx, sy, tmpR);
      if (Math.abs(d[1]) < 1e-6) return null;
      var t = (h - cam.E[1]) / d[1];
      if (t <= 0) return null;
      out = out || [0, 0, 0];
      out[0] = cam.E[0] + d[0] * t; out[1] = h; out[2] = cam.E[2] + d[2] * t;
      return out;
    },
    /* 画面の点を z = zc の縦の面に落とす */
    onPlaneZ: function (sx, sy, zc, out) {
      var d = cam.ray(sx, sy, tmpR);
      if (Math.abs(d[2]) < 1e-6) return null;
      var t = (zc - cam.E[2]) / d[2];
      if (t <= 0) return null;
      out = out || [0, 0, 0];
      out[0] = cam.E[0] + d[0] * t; out[1] = cam.E[1] + d[1] * t; out[2] = zc;
      return out;
    }
  };
  var tmpR = [0, 0, 0];

  /* 3点の対応から、テクスチャ座標 → 画面 のアフィン変換を求める */
  function affine3(t1, t2, t3, s1, s2, s3) {
    var a1 = t2[0] - t1[0], b1 = t2[1] - t1[1], a2 = t3[0] - t1[0], b2 = t3[1] - t1[1];
    var det = a1 * b2 - a2 * b1;
    if (Math.abs(det) < 1e-9) return null;
    var i00 = b2 / det, i01 = -a2 / det, i10 = -b1 / det, i11 = a1 / det;
    var p1 = s2[0] - s1[0], q1 = s2[1] - s1[1], p2 = s3[0] - s1[0], q2 = s3[1] - s1[1];
    var A = p1 * i00 + p2 * i10, C = p1 * i01 + p2 * i11;
    var B = q1 * i00 + q2 * i10, D = q1 * i01 + q2 * i11;
    return [A, B, C, D, s1[0] - A * t1[0] - C * t1[1], s1[1] - B * t1[0] - D * t1[1]];
  }
  V.affine3 = affine3;

  /*
   * 水平面（高さ h）に貼ったテクスチャを、画面の帯ごとに遠近をつけて描く。
   * テクスチャの (0,0) = 世界 (x0, z1)（奥の左）、右へ x、下へ手前。
   * y0..y1：描く画面の縦の範囲（CSS px）。帯の高さ band px。
   */
  V.drawPlaneTex = function (c, img, h, x0, z0, x1, z1, y0, y1, xL, xR, band, dpr, ox, oy) {
    ox = ox || 0; oy = oy || 0;
    var iw = img.width, ih = img.height, P = [0, 0, 0], Q = [0, 0, 0], R = [0, 0, 0];
    function tex(p) { return [(p[0] - x0) / (x1 - x0) * iw, (z1 - p[2]) / (z1 - z0) * ih]; }
    for (var y = y0; y < y1; y += band) {
      var yc = y + band * 0.5;
      var a = cam.onPlaneY(xL, yc, h, P), b = cam.onPlaneY(xR, yc, h, Q), cc = cam.onPlaneY(xL, yc + 1, h, R);
      if (!a || !b || !cc) continue;
      var m = affine3(tex(a), tex(b), tex(cc), [xL, yc], [xR, yc], [xL, yc + 1]);
      if (!m) continue;
      c.save();
      c.setTransform(dpr, 0, 0, dpr, -ox * dpr, -oy * dpr);
      c.beginPath(); c.rect(xL - 1, y - 0.6, xR - xL + 2, band + 1.2); c.clip();
      c.setTransform(dpr * m[0], dpr * m[1], dpr * m[2], dpr * m[3], dpr * (m[4] - ox), dpr * (m[5] - oy));
      c.drawImage(img, 0, 0);
      c.restore();
    }
  };

  /*
   * 世界の点 o で、面の向き ax, ay（世界のベクトル、1単位 = 1m）を画面に写す局所アフィン。
   * 返す m は「面の座標（m）→ 画面 CSS px」。
   */
  V.localAffine = function (o, ax, ay, out) {
    var e = 0.02, P0 = cam.p(o[0], o[1], o[2], [0, 0, 0]);
    var P1 = cam.p(o[0] + ax[0] * e, o[1] + ax[1] * e, o[2] + ax[2] * e, [0, 0, 0]);
    var P2 = cam.p(o[0] + ay[0] * e, o[1] + ay[1] * e, o[2] + ay[2] * e, [0, 0, 0]);
    out = out || [0, 0, 0, 0, 0, 0];
    out[0] = (P1[0] - P0[0]) / e; out[1] = (P1[1] - P0[1]) / e;
    out[2] = (P2[0] - P0[0]) / e; out[3] = (P2[1] - P0[1]) / e;
    out[4] = P0[0]; out[5] = P0[1];
    return out;
  };
  V.setLocal = function (c, m) {
    var d = V.dpr;
    c.setTransform(d * m[0], d * m[1], d * m[2], d * m[3], d * m[4], d * m[5]);
  };

  /* 世界の多角形（点の配列）を画面のパスにする */
  V.path = function (c, pts, close) {
    var q = [0, 0, 0];
    c.beginPath();
    for (var i = 0; i < pts.length; i++) {
      cam.p(pts[i][0], pts[i][1], pts[i][2], q);
      if (i === 0) c.moveTo(q[0], q[1]); else c.lineTo(q[0], q[1]);
    }
    if (close !== false) c.closePath();
  };
  V.proj = function (pts) {
    var r = [];
    for (var i = 0; i < pts.length; i++) { var q = cam.p(pts[i][0], pts[i][1], pts[i][2]); r.push([q[0], q[1]]); }
    return r;
  };
})(window);
