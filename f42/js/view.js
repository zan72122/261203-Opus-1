/* ジェットコースター — 画面とカメラ（地面に立つ見物人の目。左右を向き、見上げ、ズームする） */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U;
  var V = JC.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.7e6 };

  V.init = function (canvas) {
    V.canvas = canvas;
    V.ctx = canvas.getContext('2d', { alpha: false });
    V.resize();
  };
  V.resize = function () {
    var w = g.innerWidth || 1024, h = g.innerHeight || 768;
    var d = Math.min(g.devicePixelRatio || 1, 2);
    var lim = Math.sqrt(V.maxPix / (w * h));
    V.dpr = Math.max(0.6, Math.min(d, lim) * V.quality);
    V.W = w; V.H = h;
    V.canvas.width = Math.round(w * V.dpr); V.canvas.height = Math.round(h * V.dpr);
    V.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in V.ctx) V.ctx.imageSmoothingQuality = 'medium';
    cam.W = w; cam.H = h; cam.update();
  };

  /* カメラ：位置 (x,y,z)、yaw（0 で +z の奥を向く、+ で右へ）、pitch（+ で見上げる）、fov（横長 4:3 での横の画角） */
  var cam = JC.cam = {
    x: 0, y: 1.7, z: -40, yaw: 0, pitch: 0, fov: 60, W: 1, H: 1, f: 800, near: 0.3,
    update: function () {
      /* 縦長の画面では縦の画角を少し広げる（横はせまくなる） */
      var ref = Math.max(cam.W, cam.H * 0.78);
      cam.f = 0.5 * ref / Math.tan(cam.fov * U.D2R * 0.5);
      cam.cy = Math.cos(cam.yaw); cam.sy = Math.sin(cam.yaw);
      cam.cp = Math.cos(cam.pitch); cam.sp = Math.sin(cam.pitch);
      cam.hx = cam.W * 0.5; cam.hy = cam.H * 0.5;
      /* 前・右・上の向き（世界） */
      cam.fw = [cam.sy * cam.cp, cam.sp, cam.cy * cam.cp];
    },
    /* 世界 → カメラ空間（x 右, y 上, z 前） */
    toCam: function (px, py, pz, out) {
      var dx = px - cam.x, dy = py - cam.y, dz = pz - cam.z;
      var x1 = dx * cam.cy - dz * cam.sy, z1 = dx * cam.sy + dz * cam.cy;
      out[0] = x1; out[1] = dy * cam.cp - z1 * cam.sp; out[2] = dy * cam.sp + z1 * cam.cp;
      return out;
    },
    /* 世界の点 → 画面 out={x,y,d}（d は前向きの奥行き。d<near なら見えない） */
    proj: function (px, py, pz, out) {
      var dx = px - cam.x, dy = py - cam.y, dz = pz - cam.z;
      var x1 = dx * cam.cy - dz * cam.sy, z1 = dx * cam.sy + dz * cam.cy;
      var y2 = dy * cam.cp - z1 * cam.sp, z2 = dy * cam.sp + z1 * cam.cp;
      out.d = z2;
      var k = cam.f / (z2 > 0.05 ? z2 : 0.05);
      out.x = cam.hx + x1 * k; out.y = cam.hy - y2 * k;
      return out;
    },
    /* 方向（無限遠）→ 画面 */
    projDir: function (dx, dy, dz, out) {
      var x1 = dx * cam.cy - dz * cam.sy, z1 = dx * cam.sy + dz * cam.cy;
      var y2 = dy * cam.cp - z1 * cam.sp, z2 = dy * cam.sp + z1 * cam.cp;
      out.d = z2;
      var k = cam.f / (z2 > 1e-4 ? z2 : 1e-4);
      out.x = cam.hx + x1 * k; out.y = cam.hy - y2 * k;
      return out;
    },
    /* 地平線の画面の高さ */
    horizonY: function () { return cam.hy + cam.f * Math.tan(cam.pitch); },
    /* 画面の点 → 方向（世界） */
    rayDir: function (sx, sy) {
      var x = (sx - cam.hx) / cam.f, y = (cam.hy - sy) / cam.f, z = 1;
      /* pitch を戻す */
      var y1 = y * cam.cp + z * cam.sp, z1 = -y * cam.sp + z * cam.cp;
      /* yaw を戻す */
      var dx = x * cam.cy + z1 * cam.sy, dz = -x * cam.sy + z1 * cam.cy;
      return U.norm([dx, y1, dz]);
    }
  };
})(window);
