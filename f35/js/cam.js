/* ガントリークレーン — 透視カメラ・投影・近面での切り取り・光と材質・箱の描き方 */
(function (g) {
  'use strict';
  const GC = g.GC, U = GC.U;

  /* ---------- 画面 ---------- */
  const V = GC.view = { W: 1194, H: 834, dpr: 1, quality: 1, maxPix: 2.6e6 };

  /* ---------- カメラ ---------- */
  /* 世界座標（メートル）: x=岸壁にそって（船首は -x）, y=上（海面が 0）, z=海の方（岸壁のふちが z=0） */
  const cam = GC.cam = {
    W: 1194, H: 834, cx: 597, cy: 417, f: 900, near: 0.5,
    x: 150, y: 6, z: -25,
    fx: -1, fy: 0, fz: 0, rx: 0, ry: 0, rz: 1, ux: 0, uy: 1, uz: 0,
    sx: 0, sy: 0, sz: 1,
    /* 位置 p から t を見る。fh = 横の画角の半分の tan */
    look(px, py, pz, tx, ty, tz) {
      this.x = px; this.y = py; this.z = pz;
      let fx = tx - px, fy = ty - py, fz = tz - pz;
      const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
      /* right = up × forward（+z が画面の右になる向き） */
      let rx = fz, rz = -fx; const rl = Math.hypot(rx, rz); rx /= rl; rz /= rl;
      this.fx = fx; this.fy = fy; this.fz = fz; this.rx = rx; this.ry = 0; this.rz = rz;
      /* up = forward × right */
      this.ux = fy * rz; this.uy = fz * rx - fx * rz; this.uz = -fy * rx;
      if (this.uy < 0) { this.ux = -this.ux; this.uy = -this.uy; this.uz = -this.uz; }
    },
    size(W, H, f) { this.W = W; this.H = H; this.cx = W * 0.5; this.cy = H * 0.5; this.f = f; },
    /* 投影：結果は sx, sy, sz（奥行き）。手前すぎるときは false */
    p(x, y, z) {
      const dx = x - this.x, dy = y - this.y, dz = z - this.z;
      const zc = dx * this.fx + dy * this.fy + dz * this.fz;
      this.sz = zc;
      if (zc < this.near) return false;
      const k = this.f / zc;
      this.sx = this.cx + (dx * this.rx + dz * this.rz) * k;
      this.sy = this.cy - (dx * this.ux + dy * this.uy + dz * this.uz) * k;
      return true;
    },
    depth(x, y, z) { return (x - this.x) * this.fx + (y - this.y) * this.fy + (z - this.z) * this.fz; },
    dist(x, y, z) { return Math.hypot(x - this.x, y - this.y, z - this.z); },
    /* 奥行き d での 1m の画面上の長さ */
    k(d) { return this.f / Math.max(this.near, d); },
    /* 無限遠の方向（地平線・太陽） */
    pdir(dx, dy, dz) {
      const zc = dx * this.fx + dy * this.fy + dz * this.fz;
      this.sz = zc;
      if (zc <= 1e-4) return false;
      const k = this.f / zc;
      this.sx = this.cx + (dx * this.rx + dz * this.rz) * k;
      this.sy = this.cy - (dx * this.ux + dy * this.uy + dz * this.uz) * k;
      return true;
    },
    /* 方位 az（-x から +z へまわる角度）・仰角 el の方向 */
    dirAE(az, el, out) {
      const ce = Math.cos(el);
      out[0] = -Math.cos(az) * ce; out[1] = Math.sin(el); out[2] = Math.sin(az) * ce;
      return out;
    },
    /* 画面の点 → 高さ h の水平面との交点 */
    unproject(sx, sy, h) {
      const xs = (sx - this.cx) / this.f, ys = -(sy - this.cy) / this.f;
      const dx = this.fx + this.rx * xs + this.ux * ys;
      const dy = this.fy + this.uy * ys;
      const dz = this.fz + this.rz * xs + this.uz * ys;
      if (Math.abs(dy) < 1e-6) return null;
      const t = (h - this.y) / dy;
      if (t <= 0) return null;
      return { x: this.x + dx * t, y: h, z: this.z + dz * t };
    },
    /* 画面の点を通る視線の向き */
    ray(sx, sy) {
      const xs = (sx - this.cx) / this.f, ys = -(sy - this.cy) / this.f;
      return [this.fx + this.rx * xs + this.ux * ys, this.fy + this.uy * ys, this.fz + this.rz * xs + this.uz * ys];
    }
  };

  /* ---------- 近面で切り取りながらパスを作る（地面など大きな面） ---------- */
  const CX = new Float64Array(64), CY = new Float64Array(64), CZ = new Float64Array(64);
  const OX = new Float64Array(80), OY = new Float64Array(80), OZ = new Float64Array(80);
  /* pts: [x,y,z, ...]（n 点）を今のパスに追加。描けたら true */
  GC.polyClip = function (ctx, pts, n) {
    for (let i = 0; i < n; i++) {
      const dx = pts[i * 3] - cam.x, dy = pts[i * 3 + 1] - cam.y, dz = pts[i * 3 + 2] - cam.z;
      CX[i] = dx * cam.rx + dz * cam.rz;
      CY[i] = dx * cam.ux + dy * cam.uy + dz * cam.uz;
      CZ[i] = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    }
    const nr = cam.near;
    let m = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ai = CZ[i] >= nr, aj = CZ[j] >= nr;
      if (ai) { OX[m] = CX[i]; OY[m] = CY[i]; OZ[m] = CZ[i]; m++; }
      if (ai !== aj) {
        const t = (nr - CZ[i]) / (CZ[j] - CZ[i]);
        OX[m] = CX[i] + (CX[j] - CX[i]) * t; OY[m] = CY[i] + (CY[j] - CY[i]) * t; OZ[m] = nr; m++;
      }
    }
    if (m < 3) return false;
    for (let i = 0; i < m; i++) {
      const k = cam.f / OZ[i], x = cam.cx + OX[i] * k, y = cam.cy - OY[i] * k;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    return true;
  };

  /* ---------- 光 ---------- */
  /* 夕方の光：太陽（向き S・色 sun）、空の上からの光、地平線まわりの光（太陽側があたたかい）、下からの照り返し */
  const L = GC.light = {
    S: [-0.85, 0.06, 0.52], sun: [255, 190, 120], top: [120, 130, 170], hor: [200, 150, 140], bot: [60, 50, 50],
    fog: [230, 170, 130], fogD: 1400, night: 0, lamp: 0,
    m: []
  };
  /* 法線 n の明るさ（0..1 くらいの倍率 [r,g,b]） */
  L.lit = function (nx, ny, nz, out) {
    const S = L.S;
    const d = nx * S[0] + ny * S[1] + nz * S[2];
    const ds = d > 0 ? d : 0;
    /* 横向きの面は、太陽のある側の空からの光を多くもらう */
    const hl = Math.hypot(S[0], S[2]) || 1;
    const hd = (nx * S[0] + nz * S[2]) / hl;
    const side = 1 - Math.abs(ny);
    const w = 0.45 + 0.55 * (0.5 + 0.5 * hd);
    const up = ny > 0 ? ny : 0, dn = ny < 0 ? -ny : 0;
    for (let i = 0; i < 3; i++) {
      out[i] = (L.sun[i] * ds + L.top[i] * (0.6 + 0.4 * up) * (1 - 0.55 * dn) + L.hor[i] * side * w + L.bot[i] * dn) / 255;
    }
    return out;
  };
  const tmp = [0, 0, 0];
  /* 6 方向の法線の明るさを先に計算しておく（+x,-x,+y,-y,+z,-z） */
  L.update = function () {
    const N = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (let i = 0; i < 6; i++) { L.m[i] = L.lit(N[i][0], N[i][1], N[i][2], [0, 0, 0]); }
  };
  /* 色 base を法線 n で照らし、距離 dist のかすみをかける → css */
  L.col = function (base, nx, ny, nz, dist, out) {
    const m = L.lit(nx, ny, nz, tmp);
    let r = base[0] * m[0], gg = base[1] * m[1], b = base[2] * m[2];
    if (dist > 0) {
      const f = 1 - Math.exp(-dist / L.fogD);
      r += (L.fog[0] - r) * f; gg += (L.fog[1] - gg) * f; b += (L.fog[2] - b) * f;
    }
    if (out) { out[0] = r; out[1] = gg; out[2] = b; return out; }
    return U.css([r, gg, b]);
  };
  L.colRGB = function (base, nx, ny, nz, dist) { return L.col(base, nx, ny, nz, dist, [0, 0, 0]); };
  /* かすみだけ */
  L.haze = function (c, dist) {
    const f = 1 - Math.exp(-dist / L.fogD);
    return [c[0] + (L.fog[0] - c[0]) * f, c[1] + (L.fog[1] - c[1]) * f, c[2] + (L.fog[2] - c[2]) * f];
  };

  /* ---------- 向きのある箱（はり・柱・ブーム） ---------- */
  /* p0→p1 を軸にした、はば w・高さ h の箱。sv は横向きの目安（null なら水平に横） */
  const P = new Float64Array(24), SX = new Float64Array(8), SY = new Float64Array(8), OK = [];
  const FACES = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]];
  const FN = new Float64Array(18), FC = new Float64Array(18);
  const fcol = [0, 0, 0];
  /* 面ごとの色を変えたいとき（窓・しま模様）に呼ばれる */
  GC.beam = function (ctx, x0, y0, z0, x1, y1, z1, w, h, base, opt) {
    let ax = x1 - x0, ay = y1 - y0, az = z1 - z0;
    const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
    /* 横向き s：軸と上向きの外積（軸が真上のときは x） */
    let sx, sy, sz;
    if (opt && opt.side) { sx = opt.side[0]; sy = opt.side[1]; sz = opt.side[2]; }
    else { sx = -az; sy = 0; sz = ax; }
    let sl = Math.hypot(sx, sy, sz);
    if (sl < 1e-4) { sx = 1; sy = 0; sz = 0; sl = 1; }
    sx /= sl; sy /= sl; sz /= sl;
    /* 上向き u = s × a */
    const ux = sy * az - sz * ay, uy = sz * ax - sx * az, uz = sx * ay - sy * ax;
    const hw = w * 0.5, hh = h * 0.5;
    /* 8つの角：i&1 → 軸の終わり、i&2 → 上、i&4 → 横 */
    let allOk = true;
    for (let i = 0; i < 8; i++) {
      const e = (i & 1) ? 1 : 0, uu = (i & 2) ? hh : -hh, ss = (i & 4) ? hw : -hw;
      const px = x0 + (x1 - x0) * e + ux * uu + sx * ss;
      const py = y0 + (y1 - y0) * e + uy * uu + sy * ss;
      const pz = z0 + (z1 - z0) * e + uz * uu + sz * ss;
      P[i * 3] = px; P[i * 3 + 1] = py; P[i * 3 + 2] = pz;
      const ok = cam.p(px, py, pz);
      if (!ok) allOk = false;
      SX[i] = cam.sx; SY[i] = cam.sy;
    }
    if (!allOk) return;
    /* 面の法線：-a, +a, -u, +u, -s, +s */
    FN[0] = -ax; FN[1] = -ay; FN[2] = -az; FN[3] = ax; FN[4] = ay; FN[5] = az;
    FN[6] = -ux; FN[7] = -uy; FN[8] = -uz; FN[9] = ux; FN[10] = uy; FN[11] = uz;
    FN[12] = -sx; FN[13] = -sy; FN[14] = -sz; FN[15] = sx; FN[16] = sy; FN[17] = sz;
    const dist = cam.dist((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
    const skipEnds = opt && opt.noEnds;
    let nvis = 0;
    for (let f = 0; f < 6; f++) {
      OK[f] = false;
      if (skipEnds && f < 2) continue;
      const q = FACES[f];
      /* 面の中心 */
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < 4; k++) { cx += P[q[k] * 3]; cy += P[q[k] * 3 + 1]; cz += P[q[k] * 3 + 2]; }
      cx *= 0.25; cy *= 0.25; cz *= 0.25;
      const vx = cam.x - cx, vy = cam.y - cy, vz = cam.z - cz;
      if (vx * FN[f * 3] + vy * FN[f * 3 + 1] + vz * FN[f * 3 + 2] > 0) { OK[f] = true; nvis++; }
    }
    if (!nvis) return;
    const pix = cam.k(cam.depth((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5)) * Math.min(w, h);
    /* 下地（面のすき間から背景が見えないように）：大きいときだけ */
    if (nvis > 1 && pix > 5) {
      ctx.beginPath();
      for (let f = 0; f < 6; f++) {
        if (!OK[f]) continue;
        const q = FACES[f];
        ctx.moveTo(SX[q[0]], SY[q[0]]); ctx.lineTo(SX[q[1]], SY[q[1]]); ctx.lineTo(SX[q[2]], SY[q[2]]); ctx.lineTo(SX[q[3]], SY[q[3]]); ctx.closePath();
      }
      L.col(base, 0, -1, 0, dist, fcol);
      ctx.fillStyle = U.css(U.mul(fcol, 0.85));
      ctx.fill();
    }
    for (let f = 0; f < 6; f++) {
      if (!OK[f]) continue;
      const q = FACES[f];
      let col = base;
      if (opt && opt.faceCol) col = opt.faceCol(f, base) || base;
      ctx.fillStyle = L.col(col, FN[f * 3], FN[f * 3 + 1], FN[f * 3 + 2], dist);
      ctx.beginPath();
      ctx.moveTo(SX[q[0]], SY[q[0]]); ctx.lineTo(SX[q[1]], SY[q[1]]); ctx.lineTo(SX[q[2]], SY[q[2]]); ctx.lineTo(SX[q[3]], SY[q[3]]); ctx.closePath();
      ctx.fill();
      if (opt && opt.deco) opt.deco(ctx, f, SX, SY, q, FN[f * 3], FN[f * 3 + 1], FN[f * 3 + 2], dist);
    }
  };
  /* 軸にそった箱（中心と半分の大きさ） */
  const SIDE_X = [0, 0, 1];
  GC.box = function (ctx, cx, cy, cz, hx, hy, hz, base, opt) {
    /* x 方向の軸で、横は z、上は y */
    const o = opt || {};
    o.side = SIDE_X;
    GC.beam(ctx, cx - hx, cy, cz, cx + hx, cy, cz, hz * 2, hy * 2, base, o);
    o.side = null;
  };

  /* ---------- 線（ワイヤー・手すり） ---------- */
  /* 太さ th（メートル）を距離に合わせて px に */
  GC.lw = function (th, x, y, z) {
    const d = cam.depth(x, y, z);
    return Math.max(0.6, cam.k(d) * th);
  };
  GC.line = function (ctx, x0, y0, z0, x1, y1, z1) {
    if (!cam.p(x0, y0, z0)) return false;
    const ax = cam.sx, ay = cam.sy;
    if (!cam.p(x1, y1, z1)) return false;
    ctx.moveTo(ax, ay); ctx.lineTo(cam.sx, cam.sy);
    return true;
  };
})(window);
