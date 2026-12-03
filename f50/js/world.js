/* 製氷 — 部屋と型と光の寸法（メートル） */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U;
  var W = SEI.world = {
    ZW: 2.9,           /* 奥の壁 z */
    XR: 3.8,           /* 右の壁 x */
    /* 氷のブロック（= 型の内のり、水面の高さ y1） */
    block: { x0: -0.62, x1: 0.62, y0: 0.04, y1: 0.60, z0: -0.38, z1: 0.38 },
    /* 型の「わく」（底のない箱。底板の上にのる） */
    shell: { x0: -0.655, x1: 0.655, y0: 0.04, y1: 0.67, z0: -0.415, z1: 0.415 },
    /* 底板 */
    base: { x0: -0.74, x1: 0.74, y0: 0, y1: 0.04, z0: -0.5, z1: 0.5 },
    /* 右の壁の高窓（x = XR）：z0..z1, y0..y1 */
    win: { z0: -0.6, z1: 2.5, y0: 2.75, y1: 4.7 },
    /* 天井の照明（床と壁を照らす） */
    lamps: [[-3.2, 4.3, 0.9], [-0.4, 4.3, 0.4], [2.2, 4.3, 1.0], [-1.6, 4.3, -1.8]],
    /* 奥にならぶ、ほかの型 */
    others: [[-2.05, 1.85, 0.72], [2.25, 1.95, 0.7]],
    /* 水の高さ：底・ふつう・ふち（block.y1 は水面／氷の上の高さで、遊びの中で変わる） */
    BOT: 0.04, LV: 0.60, RIM: 0.67,
    /* 蛇口（型の右手前に立つ柱。注ぎ口は型のふちの外） */
    faucet: { x: 0.95, z: -0.22, top: 1.02, spout: [0.74, 0.9, -0.22] },
    /* 排水コック（型の前の面、左下） */
    drain: [-0.42, 0.13, -0.415]
  };
  W.area = (W.block.x1 - W.block.x0) * (W.block.z1 - W.block.z0);
  /* 日の光の向き（窓の中心から、型の少し左手前の床へ） */
  var wc = [W.XR, (W.win.y0 + W.win.y1) * 0.5, (W.win.z0 + W.win.z1) * 0.5];
  var tgt = [-0.12, 0, -0.22];
  W.sun = U.norm([tgt[0] - wc[0], tgt[1] - wc[1], tgt[2] - wc[2]]);
  W.winC = wc;
  /* 点を日の光の向きに沿って高さ h の面へ落とす */
  W.alongSun = function (p, h, out) {
    var s = W.sun, t = (h - p[1]) / s[1];
    out = out || [0, 0, 0];
    out[0] = p[0] + s[0] * t; out[1] = h; out[2] = p[2] + s[2] * t;
    return out;
  };
  /* 床の点が窓からの光の中か（0..1、窓わくの影も） */
  W.sunAt = function (x, y, z) {
    var s = W.sun, t = (W.XR - x) / s[0];
    if (t > 0) return 0;
    var wy = y + s[1] * t, wz = z + s[2] * t, w = W.win;
    if (wy < w.y0 || wy > w.y1 || wz < w.z0 || wz > w.z1) return 0;
    /* ふちのぼかし */
    var e = Math.min(wy - w.y0, w.y1 - wy, wz - w.z0, w.z1 - wz);
    return U.sstep(0, 0.15, e);
  };
})(window);
