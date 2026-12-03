/* ロープウェイ — 世界の形（地形の高さ・色・光）と雲海の上面
   地図は3枚：近く（2m 間隔、ロープウェイのまわり）・中（16m）・遠く（100m）。
   各地図に 高さ H、地表の色 ALB、日なたの量（昼 SD・夕 SS）、空の光 AMB、
   雲海の上面 CH とその光（昼 CD・夕 CSS）を持つ。いまの光で色をまとめた COL / CCOL を毎回の描画で使う。 */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U;
  var W = RW.world = {};

  /* ---------- ロープウェイの位置 ---------- */
  W.BASE = { x: 0, y: 0, ropeX: 14, ropeY: 13, dockX: 4 };
  W.TOWER = { x: 620, ground: 226, top: 274 };
  W.SUMMIT = { x: 1500, y: 884, ropeX: 1474, ropeY: 897, dockX: 1484 };
  W.GAUGE = 7.2;            /* 2本の線の間（中心から片側）。手前 z=-7.2、奥 z=+7.2 */
  W.RIVER_Y = -178;
  W.CLOUD_TOP = 520;        /* 雲海の上面のだいたいの高さ */
  W.CLOUD_BASE = 395;       /* 雲の底 */

  /* ---------- 太陽 ---------- */
  function sunVec(azDeg, elDeg) {
    var a = azDeg * U.DEG, e = elDeg * U.DEG;
    return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  }
  W.SUN_DAY = sunVec(146, 36);
  W.SUN_SET = sunVec(281, 2.5);

  /* ---------- 尾根（支柱の丘 → 山頂駅）の高さ ---------- */
  var CREST = [
    [250, -170], [380, -40], [450, 35], [530, 125], [620, 222], [690, 214], [780, 238], [900, 300],
    [1020, 372], [1140, 466], [1250, 570], [1340, 668], [1405, 760], [1450, 832], [1476, 872], [1520, 886],
    [1640, 905], [1820, 950], [2100, 1040], [2450, 1160], [2800, 1220], [3300, 1150]
  ];
  function crest(x) {
    var P = CREST, n = P.length;
    if (x <= P[0][0]) return P[0][1] - (P[0][0] - x) * 0.6;
    if (x >= P[n - 1][0]) return P[n - 1][1] - (x - P[n - 1][0]) * 0.35;
    var i = 1;
    while (P[i][0] < x) i++;
    var p1 = P[i - 1], p2 = P[i], p0 = P[Math.max(0, i - 2)], p3 = P[Math.min(n - 1, i + 1)];
    var t = (x - p1[0]) / (p2[0] - p1[0]);
    /* 単調なエルミート補間（角を作らずに、行き過ぎない） */
    var m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0] || 1)) * (p2[0] - p1[0]);
    var m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0] || 1)) * (p2[0] - p1[0]);
    var t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  }
  function crestZ(x) { return 22 * Math.sin(x / 310 + 0.6) + 10 * Math.sin(x / 97); }
  W.riverX = function (z) { return 222 + 75 * Math.sin(z / 640) - 0.04 * z + 18 * Math.sin(z / 170); };

  /* ---------- 高さ ---------- */
  var n2 = U.n2, fbm = U.fbm, ridged = U.ridged, sst = U.sstep;
  /* 大まかな地形（山なみ・谷）。detail: 細かさの段階 0..2 */
  function regional(x, z, detail) {
    var h = -165 + 70 * fbm(x / 1100 + 3.1, z / 1100 + 1.7, 3);
    /* 北の山なみ（谷のむこう） */
    var nm = sst(700, 2300, z);
    if (nm > 0) h += nm * (180 + 1050 * ridged(x / 1900 + 4.1, z / 1900 + 2.7, 3 + detail, 1.7));
    /* 遠くのアルプス（雪をかぶる） */
    var fa = sst(4500, 11000, z);
    if (fa > 0) h += fa * (520 + 1750 * ridged(x / 3300 + 7.7, z / 3300 + 1.3, 4 + detail, 1.8));
    /* 西の丘（ふもとの町のうしろ） */
    var wh = sst(-200, -1600, x);
    if (wh > 0) h += wh * (160 + 420 * ridged(x / 1400 + 2.2, z / 1400 + 9.4, 3 + detail, 1.5));
    /* 南の山（背中側） */
    var sh = sst(-1300, -4200, z);
    if (sh > 0) h += sh * (260 + 820 * ridged(x / 2100 + 5.5, z / 2100 + 6.1, 3 + detail, 1.6));
    /* 東の山（山頂駅のさらに奥） */
    var eh = sst(2000, 4200, x) * (1 - sst(-2500, -4500, z) * 0.5);
    if (eh > 0) h += eh * (300 + 900 * ridged(x / 2300 + 8.8, z / 2300 + 3.3, 3 + detail, 1.6));
    return h;
  }
  function spur(x, z) {
    var c = crest(x), d = Math.abs(z - crestZ(x));
    /* 南側はやや急、北側はゆるやか */
    var k = z < crestZ(x) ? 0.62 : 0.56;
    return c - (k * d + 0.00026 * d * d);
  }
  /* 地面の高さのうち大きな形（粗い格子で計算する） */
  function groundCoarse(x, z, detail) {
    var h = regional(x, z, detail);
    if (x > 150 && x < 4200 && z > -1700 && z < 1900) h = U.smax(h, spur(x, z), 90);
    /* ふもとの台地（駅と町） */
    var bx = (x + 120) / 330, bz = z / 420, bd = Math.sqrt(bx * bx + bz * bz);
    if (bd < 1.6) {
      var m = 1 - sst(0.7, 1.6, bd);
      var terr = 0 + (x < -100 ? (-100 - x) * 0.05 : 0) + 4 * (n2(x / 60, z / 60) - 0.5);
      h = h + (terr - h) * m;
    }
    /* 谷（川）を刻む */
    var rx = W.riverX(z), dr = Math.abs(x - rx);
    /* 谷の断面：川ぞいは急（岩の峡谷）、上へいくほどゆるやか（V字の谷） */
    var du = dr - 8, gv;
    if (du <= 0) gv = W.RIVER_Y;
    else if (du < 392) gv = W.RIVER_Y + 1.62 * du - 0.00115 * du * du;
    else gv = W.RIVER_Y + 458 + 0.72 * (du - 392);
    h = U.smin(h, gv, 50);
    /* 山頂駅の平らな岩棚 */
    var px = (x - 1508) / 46, pz = z / 40, pd = px * px + pz * pz;
    if (pd < 2.2) { var pm = 1 - sst(0.8, 2.2, pd); h += (W.SUMMIT.y - 1 - h) * pm; }
    /* 沢・尾根のひだ（駅のまわりは弱く） */
    var rel = U.clamp((h - W.RIVER_Y) / 500, 0.15, 1.6);
    var calm = 1;
    if (pd < 3) calm *= sst(0.6, 3, pd);
    var bq = (x + 15) * (x + 15) / 3600 + z * z / 3600;
    if (bq < 3) calm *= 0.25 + 0.75 * sst(0.7, 3, bq);
    h += calm * rel * (34 * (ridged(x / 330 + 1.3, z / 330 + 7.9, 2 + detail, 1.4) - 0.42));
    /* 山頂駅の手前：ゴンドラの通り道の下は 崖のように切れ落ちる */
    if (x > 1200 && x < 1480 && z > -90 && z < 90) {
      var tr = (x - 620) / 854, ry = 274 + 623 * tr - 132 * tr * (1 - tr);
      var cut = ry - 36 + 0.85 * Math.max(0, Math.abs(z) - 16) + Math.max(0, x - 1463) * 10;
      h = U.smin(h, cut, 6);
    }
    return h;
  }
  function groundFine(x, z, h, detail) {
    if (detail <= 0) return 0;
    var rel = U.clamp((h - W.RIVER_Y) / 500, 0.15, 1.6);
    if (Math.abs(x + 15) < 70 && Math.abs(z) < 60) rel *= 0.2;
    if (Math.abs(x - 1508) < 60 && Math.abs(z) < 50) rel *= 0.2;
    return rel * 11 * (fbm(x / 70 + 5, z / 70 + 2, 1 + detail) - 0.5);
  }
  function ground(x, z, detail) { var h = groundCoarse(x, z, detail); return h + groundFine(x, z, h, detail); }
  W.ground = ground;
  W.crest = crest;

  /* ---------- 地表の種類と色 ---------- */
  var COLS = {
    conifer: [30, 46, 30], conifer2: [42, 60, 36],
    maple: [148, 60, 36], larch: [166, 126, 58], birch: [168, 148, 84], oak: [114, 88, 52],
    meadow: [140, 128, 78], haimatsu: [46, 66, 40],
    rock: [124, 118, 108], rockD: [100, 96, 90], scree: [150, 144, 132],
    snow: [236, 240, 246], river: [74, 104, 112], gravel: [182, 176, 164],
    road: [96, 96, 98], field: [126, 120, 72]
  };
  W.COLS = COLS;
  var SPECIES = [COLS.maple, COLS.larch, COLS.birch, COLS.oak, COLS.conifer, COLS.conifer2];
  /* 木の種類：まとまった群れになるように（j: 1本ごとのばらつき 0..1） */
  function species(x, z, hiF, j) {
    var r1 = n2(x / 46 + 3.3, z / 46 + 7.1) * 0.6 + n2(x / 15 + 1.7, z / 15 + 2.9) * 0.4;
    r1 = r1 * 0.7 + j * 0.3;
    var con = 0.6 + 0.3 * hiF;
    if (r1 < con) return j < 0.6 ? 4 : 5;
    var r2 = n2(x / 33 + 9.1, z / 33 + 4.3) * 0.7 + j * 0.3;
    return r2 < 0.36 ? 0 : r2 < 0.62 ? 1 : r2 < 0.74 ? 2 : 3;
  }
  /* 木（森の天井）：1本ずつの丸い樹冠。高さと、どの木か を返す */
  var crown = { h: 0, id: 0, d: 1 };
  /* 樹冠の並びは 32×32 本（204.8m）でくり返す。近くの地面に重ねる「木の丸み」の模様（W.CROWN）と ぴったり合わせるため */
  var CELL = 6.4;
  function canopy(x, z) {
    var cx = x / CELL, cz = z / CELL, ix = Math.floor(cx), iz = Math.floor(cz);
    var best = -1, bid = 0, hash2 = U.hash2;
    for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) {
      var hx = ix + i, hz = iz + j, qx = hx & 31, qz = hz & 31;
      var px = hx + 0.2 + 0.6 * hash2(qx + 91, qz + 17), pz = hz + 0.2 + 0.6 * hash2(qx + 33, qz + 71);
      var r = hash2(qx * 7 + 3, qz * 13 + 5);
      var dx = cx - px, dz = cz - pz, d2 = (dx * dx + dz * dz) * (1.6 + 0.8 * r);
      var v = (1 - d2) * (0.7 + 0.6 * r);
      if (v > best) { best = v; bid = qx * 7 + qz * 13; }
    }
    crown.h = best > 0 ? best : 0; crown.id = bid;
    return crown;
  }
  /* 木の丸みの模様：512×512（0.4m ごと、204.8m でくり返し）。値 /128 が明るさの倍率。
     上からのやわらかい光で、てっぺんは明るく、すきまは暗い */
  W.CROWN = (function () {
    var N = 512, S = 0.4, hgt = new Float32Array(N * N), out = new Uint8Array(N * N);
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) hgt[j * N + i] = canopy((i + 0.5) * S, (j + 0.5) * S).h;
    var lx = 0.32, ly = 0.86, lz = -0.4;
    for (var j2 = 0; j2 < N; j2++) for (var i2 = 0; i2 < N; i2++) {
      var k = j2 * N + i2, hc = hgt[k];
      var gx = (hgt[j2 * N + ((i2 + 1) & 511)] - hgt[j2 * N + ((i2 - 1) & 511)]) * 6;
      var gz = (hgt[((j2 + 1) & 511) * N + i2] - hgt[((j2 - 1) & 511) * N + i2]) * 6;
      var nl = Math.sqrt(gx * gx + 1 + gz * gz);
      var lam = (-gx * lx + ly - gz * lz) / nl;
      var sh = (0.42 + 0.62 * (lam > 0 ? lam : 0)) * (0.62 + 0.38 * Math.min(1, hc * 2.2));
      out[k] = Math.max(0, Math.min(255, Math.round(sh * 128)));
    }
    return out;
  })();

  /* ---------- 地図 ---------- */
  function Grid(name, x0, z0, x1, z1, step, detail, F) {
    this.name = name; this.x0 = x0; this.z0 = z0; this.step = step; this.detail = detail;
    this.nx = Math.round((x1 - x0) / step) + 1; this.nz = Math.round((z1 - z0) / step) + 1;
    this.x1 = x0 + (this.nx - 1) * step; this.z1 = z0 + (this.nz - 1) * step;
    var n = this.nx * this.nz;
    this.H = new Float32Array(n);      /* 地面＋木 */
    this.G = new Float32Array(n);      /* 地面だけ */
    this.ALB = new Uint32Array(n);
    this.SD = new Uint8Array(n); this.SS = new Uint8Array(n); this.AMB = new Uint8Array(n);
    this.CH = new Float32Array(n);     /* 雲海の上面 */
    this.CD = new Uint8Array(n); this.CSS = new Uint8Array(n);
    this.COL = new Uint32Array(n); this.CCOL = new Uint32Array(n);
    this.CH.fill(-1e4);
    this.row = 0;
    this.inv = 1 / step;
    /* 粗い格子 */
    this.F = F;
    this.cnx = Math.ceil((this.nx - 1) / F) + 1; this.cnz = Math.ceil((this.nz - 1) / F) + 1;
    var cn = this.cnx * this.cnz;
    this.cG = new Float32Array(cn); this.cA = new Float32Array(cn); this.cM = new Float32Array(cn);
  }
  Grid.prototype.inside = function (x, z) { return x >= this.x0 && x <= this.x1 && z >= this.z0 && z <= this.z1; };
  Grid.prototype.h = function (x, z) {
    var fx = (x - this.x0) * this.inv, fz = (z - this.z0) * this.inv;
    var nx = this.nx, ix = fx | 0, iz = fz | 0;
    if (ix < 0) ix = 0; else if (ix > nx - 2) ix = nx - 2;
    if (iz < 0) iz = 0; else if (iz > this.nz - 2) iz = this.nz - 2;
    var tx = fx - ix, tz = fz - iz, k = iz * nx + ix, H = this.H;
    var a = H[k], b = H[k + 1], c = H[k + nx], d = H[k + nx + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  };
  Grid.prototype.gAt = function (x, z) {
    var fx = (x - this.x0) * this.inv, fz = (z - this.z0) * this.inv;
    var nx = this.nx, ix = fx | 0, iz = fz | 0;
    if (ix < 0) ix = 0; else if (ix > nx - 2) ix = nx - 2;
    if (iz < 0) iz = 0; else if (iz > this.nz - 2) iz = this.nz - 2;
    var tx = fx - ix, tz = fz - iz, k = iz * nx + ix, H = this.G;
    var a = H[k], b = H[k + 1], c = H[k + nx], d = H[k + nx + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  };
  /* 粗い格子の値を、細かい格子の (i,j) で双線形に */
  Grid.prototype.up = function (A, i, j) {
    var F = this.F, fi = i / F, fj = j / F, ci = fi | 0, cj = fj | 0, cnx = this.cnx;
    if (ci > cnx - 2) ci = cnx - 2; if (cj > this.cnz - 2) cj = this.cnz - 2;
    var tx = fi - ci, tz = fj - cj, k = cj * cnx + ci;
    var a = A[k], b = A[k + 1], c = A[k + cnx], d = A[k + cnx + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  };

  /* 1) 粗い格子：大きな形・色のまだら */
  Grid.prototype.buildCoarse = function (rows) {
    var cnx = this.cnx, end = Math.min(this.cnz, this.row + rows), cs = this.step * this.F, det = this.detail;
    for (var j = this.row; j < end; j++) {
      var z = this.z0 + j * cs;
      for (var i = 0; i < cnx; i++) {
        var x = this.x0 + i * cs, k = j * cnx + i;
        this.cG[k] = groundCoarse(x, z, det);
        this.cA[k] = fbm(x / 260 + 11, z / 260 + 3, 3);
        this.cM[k] = fbm(x / 140 + 2, z / 140 + 6, 2);
      }
    }
    this.row = end;
    return end >= this.cnz;
  };
  /* 2) 細かい格子：高さ */
  Grid.prototype.buildH = function (rows) {
    var nx = this.nx, end = Math.min(this.nz, this.row + rows), det = this.detail, st = this.step;
    for (var j = this.row; j < end; j++) {
      var z = this.z0 + j * st;
      for (var i = 0; i < nx; i++) {
        var x = this.x0 + i * st, h = this.up(this.cG, i, j), k = j * nx + i;
        h += groundFine(x, z, h, det);
        this.G[k] = h; this.H[k] = h;
      }
    }
    this.row = end;
    return end >= this.nz;
  };
  /* 3) 色と木の高さ */
  Grid.prototype.buildC = function (rows) {
    var nx = this.nx, nz = this.nz, end = Math.min(nz, this.row + rows), st = this.step, G = this.G;
    for (var j = this.row; j < end; j++) {
      var z = this.z0 + j * st, jm = j > 0 ? j - 1 : j, jp = j < nz - 1 ? j + 1 : j;
      var rx = W.riverX(z);
      for (var i = 0; i < nx; i++) {
        var x = this.x0 + i * st, k = j * nx + i;
        var im = i > 0 ? i - 1 : i, ip = i < nx - 1 ? i + 1 : i;
        var gx = (G[j * nx + ip] - G[j * nx + im]) / ((ip - im) * st || 1);
        var gz = (G[jp * nx + i] - G[jm * nx + i]) / ((jp - jm) * st || 1);
        var slope = Math.sqrt(gx * gx + gz * gz), h = G[k];
        var c = surface(x, z, h, slope, gz, st, this.up(this.cA, i, j), this.up(this.cM, i, j), rx);
        this.ALB[k] = c.col;
        this.H[k] = h + c.can;
      }
    }
    this.row = end;
    return end >= nz;
  };

  var tmpC = { col: 0, can: 0 };
  function pack(r, gg, b) { return (255 << 24) | (U.clamp(b, 0, 255) << 16) | (U.clamp(gg, 0, 255) << 8) | U.clamp(r, 0, 255); }
  W.pack = pack;
  /* 地表の色（アルベド 0..255）と木の高さ */
  function surface(x, z, h, slope, gz, st, nA, mix, rx) {
    var C = COLS, r, gg, b, can = 0, i;
    var nB = n2(x / 37 + 5, z / 37 + 8);
    var dr = Math.abs(x - rx);
    var hiF = sst(620, 950, h);
    /* 急な所は岩。低い所の急な谷の斜面にも木がしがみつく */
    var rk0 = 1.75 - 0.6 * hiF;
    var forestK = (1 - sst(rk0 - 0.05, rk0 + 0.35, slope)) * (1 - sst(1100, 1350, h));
    if (st <= 4) {
      /* 1本ずつ：樹冠ごとに種類を決める（地図のはしでは細かさを弱める） */
      var cr = canopy(x, z), jit = U.hash2(cr.id & 255, (cr.id >> 8) + 77);
      var edge = U.sat(Math.min(x - W.near.x0, W.near.x1 - x, z - W.near.z0, W.near.z1 - z) / 140);
      var col = SPECIES[species(x, z, hiF, jit)];
      var sh = 0.86 + edge * (-0.14 + 0.26 * U.sat(cr.h * 1.6)) + 0.08 * (U.hash2(cr.id & 255, 3) - 0.5);
      r = col[0] * sh; gg = col[1] * sh; b = col[2] * sh;
      can = forestK * (12 + edge * (3.5 * cr.h - 1.5));
    } else {
      /* 遠く：その場所の木の種類（となりと少しまぜる） */
      var c1 = SPECIES[species(x, z, hiF, nB)], c2 = SPECIES[species(x + st * 0.5, z - st * 0.5, hiF, 1 - nB)];
      var v = 0.84 + 0.2 * nB;
      r = (c1[0] + c2[0]) * 0.5 * v; gg = (c1[1] + c2[1]) * 0.5 * v; b = (c1[2] + c2[2]) * 0.5 * v;
      can = forestK * 12;
    }
    /* 草地（高い所・ゆるい所） */
    var mead = sst(830, 900, h) * (1 - sst(0.5, 0.9, slope)) * sst(0.35, 0.6, nA);
    if (mead > 0.5) { var m = 0.85 + 0.3 * nB; r = C.meadow[0] * m; gg = C.meadow[1] * m; b = C.meadow[2] * m; can = 0; }
    /* 岩（急な所・高い所） */
    var rockK = sst(rk0, rk0 + 0.45, slope + 0.3 * (nA - 0.5)) + sst(1550, 1950, h) * 0.8;
    if (rockK > 0.5 || (h > 1350 && slope > 0.75 + 0.3 * nA)) {
      var rc = slope > 1.6 ? C.rockD : (nB > 0.6 ? C.scree : C.rock);
      var lay = 0.85 + 0.3 * n2(x / 20, h / 6);
      r = rc[0] * lay; gg = rc[1] * lay; b = rc[2] * lay; can = 0;
    }
    /* 雪（遠くの高い山） */
    var snowLine = 1420 + 160 * nA - 80 * (gz > 0 ? 1 : 0);
    if (h > snowLine && slope < 1.4 + 0.4 * nB) {
      var sk = U.clamp((h - snowLine) / 120, 0, 1) * (1 - sst(1.1, 1.6, slope));
      r += (C.snow[0] - r) * sk; gg += (C.snow[1] - gg) * sk; b += (C.snow[2] - b) * sk;
      if (sk > 0.4) can = 0;
    }
    /* 川と河原 */
    if (dr < 30 && h < W.RIVER_Y + 16) {
      var nC = n2(x / 9 + 1, z / 9 + 4);
      if (dr < 9 + 4 * nB) { r = C.river[0]; gg = C.river[1] + 10 * nC; b = C.river[2] + 8 * nC; }
      else { r = C.gravel[0] * (0.8 + 0.3 * nC); gg = C.gravel[1] * (0.8 + 0.3 * nC); b = C.gravel[2] * (0.8 + 0.3 * nC); }
      can = 0;
    }
    /* ふもとの町（屋根と道と畑） */
    var tx = (x + 280) / 250, tz = (z + 60) / 270;
    if (tx * tx + tz * tz < 1 && h < 30) {
      var cellx = Math.floor((x + 1000) / 15), cellz = Math.floor((z + 1000) / 13), hv2 = U.hash2(cellx * 3 + 1, cellz * 5 + 2);
      var inx = ((x + 1000) / 15) - cellx, inz = ((z + 1000) / 13) - cellz;
      if (Math.abs(z + 30 + 0.2 * x) < 3.5 || Math.abs(x + 150) < 3) { r = C.road[0]; gg = C.road[1]; b = C.road[2]; can = 0; }
      else if (hv2 < 0.5 && inx > 0.2 && inx < 0.85 && inz > 0.2 && inz < 0.8) {
        var roofs = [[150, 62, 52], [72, 92, 122], [112, 112, 114], [162, 142, 112], [62, 102, 82]];
        var rc2 = roofs[(hv2 * 9 | 0) % 5], lit = inx < 0.52 ? 1.05 : 0.8;
        r = rc2[0] * lit; gg = rc2[1] * lit; b = rc2[2] * lit; can = 5;
      } else if (hv2 > 0.86) { can *= 0.8; }
      else { var f2 = 0.8 + 0.3 * nB; r = C.field[0] * f2; gg = C.field[1] * f2; b = C.field[2] * f2; can = 0; }
    }
    /* ふもとの駅のまわりは木を切りひらいた広場 */
    var bdx = (x + 30) / 150, bdz = (z + 20) / 120, bd2 = bdx * bdx + bdz * bdz;
    if (bd2 < 1.6 && h > -40) {
      /* 切りひらいた所は 秋の草地（低い木がところどころ） */
      var gk = bd2 < 1 ? 1 : 1 - (bd2 - 1) / 0.6, gq = 0.86 + 0.28 * nB, gq2 = n2(x / 9 + 4, z / 9 + 2);
      var grs = [118 * gq + 22 * gq2, 116 * gq + 6 * gq2, 66 * gq];
      r += (grs[0] - r) * gk; gg += (grs[1] - gg) * gk; b += (grs[2] - b) * gk;
      can *= 1 - gk;
    }
    /* 山頂のまわりは背の低いハイマツと草（高い木はない） */
    var sdx = x - W.SUMMIT.x, sdz = z, sdd = Math.sqrt(sdx * sdx + sdz * sdz);
    var alp = (1 - sst(150, 280, sdd)) * sst(720, 800, h);
    if (alp > 0 && can > 0) {
      var hm = nB > 0.45 ? C.haimatsu : C.meadow, q = 0.9 + 0.2 * nB;
      r += (hm[0] * q - r) * alp; gg += (hm[1] * q - gg) * alp; b += (hm[2] * q - b) * alp;
      can *= 1 - alp * 0.88;
    }
    /* 駅・支柱のまわりは土と舗装 */
    if (Math.abs(x + 12) < 48 && Math.abs(z) < 40) { var p = 0.92 + 0.15 * nB; r = 122 * p; gg = 118 * p; b = 110 * p; can = 0; }
    if (Math.abs(x - W.TOWER.x) < 11 && Math.abs(z) < 17) { r = 120; gg = 108; b = 90; can = 0; }
    if (Math.abs(x - W.SUMMIT.x - 22) < 50 && Math.abs(z) < 40 && h > 850) { var p2 = 0.9 + 0.2 * nB; r = 128 * p2; gg = 122 * p2; b = 112 * p2; can = 0; }
    tmpC.col = pack(r | 0, gg | 0, b | 0);
    tmpC.can = can;
    return tmpC;
  }

  /* ---------- 雲海の上面 ---------- */
  W.cloudTop = function (x, z) {
    var cov = fbm(x / 1700 + 8.3, z / 1700 + 2.9, 3);
    var bil = fbm(x / 230 + 1.1, z / 230 + 4.7, 3);
    var d1 = n2(x / 95 + 3.3, z / 95 + 9.1), d2 = n2(x / 41 + 7.7, z / 41 + 1.3);
    var top = W.CLOUD_TOP - 36 + 60 * bil + 30 * d1 * d1 + 9 * d2 * d2 + 40 * (cov - 0.5);
    /* 切れ間：ふもとの南西はやや多い。ゴンドラの通り道の雲はかならずある */
    var dx = (x + 600) / 1300, dz = (z + 900) / 1300, near = Math.exp(-(dx * dx + dz * dz));
    var px = (x - 900) / 380, pz = z / 420, path = Math.exp(-(px * px + pz * pz));
    var thr = 0.27 + 0.05 * near - 0.4 * path;
    /* 切れ間：雲の上面がなだらかに下がり、底より下は透けて消える（描くときに薄くする） */
    var hole = sst(thr + 0.1, thr - 0.06, cov);
    return top - hole * hole * (3 - 2 * hole) * 240;
  };

  /* ---------- 影（太陽の方を見上げて地形にさえぎられるか） ---------- */
  var grids = W.grids = [];
  function hAny(x, z) {
    for (var i = 1; i < grids.length; i++) { var gr = grids[i]; if (gr.inside(x, z)) return gr.h(x, z); }
    return regional(x, z, 0);
  }
  W.hAny = hAny;
  /* 太陽の方向の最大の見上げ（tan）を返す。0 以上なら影 */
  function horizon(x, z, h0, sv, dmax, fac) {
    var hl = Math.sqrt(sv[0] * sv[0] + sv[2] * sv[2]), sx = sv[0] / hl, sz = sv[2] / hl, tanS = sv[1] / hl;
    var best = -10, d = 10;
    while (d < dmax) {
      var hh = hAny(x + sx * d, z + sz * d);
      var a = (hh - h0) / d - tanS;
      if (a > best) best = a;
      d *= fac;
    }
    return best;
  }

  /* 日なた量（向き）と空の光 */
  Grid.prototype.buildL = function (rows) {
    var nx = this.nx, nz = this.nz, end = Math.min(nz, this.row + rows), st = this.step, G = this.H;
    var sd = W.SUN_DAY, ss = W.SUN_SET;
    for (var j = this.row; j < end; j++) {
      var jm = j > 0 ? j - 1 : j, jp = j < nz - 1 ? j + 1 : j;
      for (var i = 0; i < nx; i++) {
        var k = j * nx + i, im = i > 0 ? i - 1 : i, ip = i < nx - 1 ? i + 1 : i;
        var gx = (G[j * nx + ip] - G[j * nx + im]) / ((ip - im) * st || 1);
        var gz = (G[jp * nx + i] - G[jm * nx + i]) / ((jp - jm) * st || 1);
        var inv = 1 / Math.sqrt(gx * gx + gz * gz + 1), Nx = -gx * inv, Ny = inv, Nz = -gz * inv;
        var ld = Nx * sd[0] + Ny * sd[1] + Nz * sd[2], ls = Nx * ss[0] + Ny * ss[1] + Nz * ss[2];
        this.SD[k] = U.clamp(ld * 255, 0, 255) | 0;
        /* 夕日は低いので、少し向こうを向いた面も うすく光る */
        this.SS[k] = U.clamp((ls + 0.08) / 1.08 * 255, 0, 255) | 0;
        this.AMB[k] = U.clamp((0.55 + 0.45 * Ny) * 255, 0, 255) | 0;
      }
    }
    this.row = end;
    return end >= nz;
  };
  /* 影：粗い格子で計算して、細かい格子へ広げる */
  Grid.prototype.buildShadow = function (sun, field, rows, dmax, cs, fac) {
    if (!this.sh) { this.sh = {}; this.shRow = {}; this.shDim = {}; }
    if (!this.sh[field]) {
      var snx = Math.ceil((this.x1 - this.x0) / cs) + 1, snz = Math.ceil((this.z1 - this.z0) / cs) + 1;
      this.sh[field] = new Float32Array(snx * snz); this.shRow[field] = 0; this.shDim[field] = [snx, snz, cs];
    }
    var dim = this.shDim[field], arr = this.sh[field], j0 = this.shRow[field], end = Math.min(dim[1], j0 + rows);
    for (var j = j0; j < end; j++) {
      var z = Math.min(this.z1, this.z0 + j * dim[2]);
      for (var i = 0; i < dim[0]; i++) {
        var x = Math.min(this.x1, this.x0 + i * dim[2]);
        arr[j * dim[0] + i] = horizon(x, z, this.h(x, z) + 3, sun, dmax, fac);
      }
    }
    this.shRow[field] = end;
    return end >= dim[1];
  };
  Grid.prototype.applyShadow = function (field, rows) {
    var arr = this.sh[field], dim = this.shDim[field], nx = this.nx, nz = this.nz, st = this.step, cs = dim[2], snx = dim[0], snz = dim[1];
    var Tt = field === 'day' ? this.SD : this.SS, soft = field === 'day' ? 0.05 : 0.025;
    if (this.apRow === undefined || this.apField !== field) { this.apRow = 0; this.apField = field; }
    var end = Math.min(nz, this.apRow + rows);
    for (var j = this.apRow; j < end; j++) {
      var fz = j * st / cs, jz = Math.min(snz - 2, fz | 0), tz = fz - jz;
      for (var i = 0; i < nx; i++) {
        var fx = i * st / cs, ix = Math.min(snx - 2, fx | 0), tx = fx - ix, q = jz * snx + ix;
        var a = arr[q], b = arr[q + 1], c = arr[q + snx], d = arr[q + snx + 1];
        var v = (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
        var lit = 1 - U.sstep(-soft, soft * 0.6, v);
        var k = j * nx + i;
        Tt[k] = (Tt[k] * lit) | 0;
      }
    }
    this.apRow = end;
    if (end >= nz) { this.apRow = undefined; return true; }
    return false;
  };

  /* 雲海の上面：粗い格子で高さと光を計算して広げる */
  Grid.prototype.buildCloud = function (rows) {
    var F = this.cF || (this.cF = Math.max(1, Math.round((this.step <= 4 ? 6 : this.step) / this.step)));
    var cs = this.step * F;
    if (!this.cc) {
      this.ccnx = Math.ceil((this.nx - 1) / F) + 1; this.ccnz = Math.ceil((this.nz - 1) / F) + 1;
      var n = this.ccnx * this.ccnz;
      this.cc = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
      this.cRow = 0;
    }
    var cnx = this.ccnx, end = Math.min(this.ccnz, this.cRow + rows), sd = W.SUN_DAY, ss = W.SUN_SET, e = Math.max(cs, 6);
    for (var j = this.cRow; j < end; j++) {
      var z = this.z0 + j * cs;
      for (var i = 0; i < cnx; i++) {
        var x = this.x0 + i * cs, k = j * cnx + i;
        var ct = W.cloudTop(x, z);
        var gx = (W.cloudTop(x + e, z) - ct) / e, gz = (W.cloudTop(x, z + e) - ct) / e;
        var inv = 1 / Math.sqrt(gx * gx + gz * gz + 1), Nx = -gx * inv, Ny = inv, Nz = -gz * inv;
        var ld = Nx * sd[0] + Ny * sd[1] + Nz * sd[2], ls = Nx * ss[0] + Ny * ss[1] + Nz * ss[2];
        this.cc[0][k] = ct;
        this.cc[1][k] = U.clamp((0.18 + 0.82 * Math.pow(Math.max(0, ld), 1.25)) * 255, 0, 255);
        this.cc[2][k] = U.clamp((0.16 + 4.2 * Math.max(0, ls + 0.05)) * 255, 0, 255);
      }
    }
    this.cRow = end;
    return end >= this.ccnz;
  };
  Grid.prototype.upCloud = function (rows) {
    var F = this.cF, nx = this.nx, end = Math.min(this.nz, this.row + rows), cnx = this.ccnx, cnz = this.ccnz;
    var A = this.cc[0], B = this.cc[1], C = this.cc[2];
    for (var j = this.row; j < end; j++) {
      var fj = j / F, cj = Math.min(cnz - 2, fj | 0), tz = fj - cj;
      for (var i = 0; i < nx; i++) {
        var fi = i / F, ci = Math.min(cnx - 2, fi | 0), tx = fi - ci, q = cj * cnx + ci, k = j * nx + i;
        var w0 = (1 - tx) * (1 - tz), w1 = tx * (1 - tz), w2 = (1 - tx) * tz, w3 = tx * tz;
        this.CH[k] = A[q] * w0 + A[q + 1] * w1 + A[q + cnx] * w2 + A[q + cnx + 1] * w3;
        this.CD[k] = B[q] * w0 + B[q + 1] * w1 + B[q + cnx] * w2 + B[q + cnx + 1] * w3;
        this.CSS[k] = C[q] * w0 + C[q + 1] * w1 + C[q + cnx] * w2 + C[q + cnx + 1] * w3;
      }
    }
    this.row = end;
    return end >= this.nz;
  };

  /* ---------- いまの光で色をまとめる ---------- */
  /* L: { sunK(0..1 夕方の割合), sun:[r,g,b], sky:[r,g,b], cSun, cSky } 色は 0..? の倍率 */
  Grid.prototype.relight = function (L, j0, j1) {
    var nx = this.nx, ALB = this.ALB, SD = this.SD, SS = this.SS, AMB = this.AMB, COL = this.COL;
    var CD = this.CD, CSS = this.CSS, CCOL = this.CCOL;
    var k1 = L.sunK, k0 = 1 - k1;
    var sr = L.sun[0] / 255, sg = L.sun[1] / 255, sb = L.sun[2] / 255;
    var ar = L.sky[0] / 255, ag = L.sky[1] / 255, ab = L.sky[2] / 255;
    var cr = L.cSun[0] / 255, cg = L.cSun[1] / 255, cb = L.cSun[2] / 255;
    var qr = L.cSky[0] / 255, qg = L.cSky[1] / 255, qb = L.cSky[2] / 255;
    for (var k = j0 * nx, e = Math.min(this.nz, j1) * nx; k < e; k++) {
      var a = ALB[k], s = SD[k] * k0 + SS[k] * k1, m = AMB[k];
      var R = (a & 255) * (s * sr + m * ar), Gc = ((a >> 8) & 255) * (s * sg + m * ag), B = ((a >> 16) & 255) * (s * sb + m * ab);
      R = R > 65025 ? 255 : R / 255; Gc = Gc > 65025 ? 255 : Gc / 255; B = B > 65025 ? 255 : B / 255;
      COL[k] = (255 << 24) | ((B | 0) << 16) | ((Gc | 0) << 8) | (R | 0);
      var c = (CD[k] * k0 + CSS[k] * k1) * 0.86;
      var r2 = c * cr + 150 * qr, g2 = c * cg + 150 * qg, b2 = c * cb + 165 * qb;
      CCOL[k] = (255 << 24) | ((b2 > 255 ? 255 : b2 | 0) << 16) | ((g2 > 255 ? 255 : g2 | 0) << 8) | (r2 > 255 ? 255 : r2 | 0);
    }
  };

  /* ---------- 作る順番（少しずつ） ---------- */
  W.jobs = [];
  function rowJob(gr, fn, rows) { return function () { if (gr.row === -1) gr.row = 0; var d = fn.call(gr, rows); if (d) gr.row = 0; return d; }; }
  W.make = function () {
    grids.length = 0;
    var near = new Grid('near', -420, -520, 1920, 520, 2, 2, 4);
    var mid = new Grid('mid', -7000, -6000, 9000, 9000, 16, 1, 3);
    var far = new Grid('far', -42000, -40000, 42000, 62000, 120, 0, 2);
    grids.push(near, mid, far);
    W.near = near; W.mid = mid; W.far = far;
    var J = W.jobs = [];
    [far, mid, near].forEach(function (gr) {
      J.push(rowJob(gr, gr.buildCoarse, 16));
      J.push(rowJob(gr, gr.buildH, 40));
      J.push(rowJob(gr, gr.buildC, 30));
      J.push(rowJob(gr, gr.buildL, 60));
    });
    J.push(function () { return far.buildShadow(W.SUN_DAY, 'day', 20, 6000, 480, 1.22); });
    J.push(function () { return far.applyShadow('day', 120); });
    J.push(function () { return mid.buildShadow(W.SUN_DAY, 'day', 10, 6000, 64, 1.22); });
    J.push(function () { return mid.applyShadow('day', 120); });
    J.push(function () { return near.buildShadow(W.SUN_DAY, 'day', 10, 6000, 8, 1.2); });
    J.push(function () { return near.applyShadow('day', 120); });
    /* 雲（ふもとから雲の底が見えるので、はじめに作る） */
    [far, mid, near].forEach(function (gr) {
      J.push(function () { return gr.buildCloud(8); });
      J.push(rowJob(gr, gr.upCloud, 60));
    });
    W.cloudReady = J.length;
    W.dayReady = J.length;
    /* ここからは遊んでいる間に少しずつ */
    J.push(function () { return far.buildShadow(W.SUN_SET, 'set', 6, 40000, 480, 1.14); });
    J.push(function () { return far.applyShadow('set', 120); });
    J.push(function () { return mid.buildShadow(W.SUN_SET, 'set', 4, 30000, 64, 1.14); });
    J.push(function () { return mid.applyShadow('set', 120); });
    J.push(function () { return near.buildShadow(W.SUN_SET, 'set', 6, 30000, 8, 1.14); });
    J.push(function () { return near.applyShadow('set', 120); });
    W.jobI = 0;
  };
  W.prof = [];
  W.step = function (budget) {
    var t0 = U.now();
    while (W.jobI < W.jobs.length) {
      var a = U.now();
      if (W.jobs[W.jobI]()) W.jobI++;
      W.prof[W.jobI] = (W.prof[W.jobI] || 0) + U.now() - a;
      if (U.now() - t0 > budget) break;
    }
    return W.jobI >= W.jobs.length;
  };
  W.ready = function () { return W.jobI >= W.dayReady; };
  W.cloudsReady = function () { return W.jobI >= W.cloudReady; };
  W.done = function () { return W.jobI >= W.jobs.length; };
  W.hmax = 2600;
})(window);
