/* ガントリークレーン — 岸壁クレーン（STS）の形・動き・照明 */
(function (g) {
  'use strict';
  const GC = g.GC, U = GC.U, cam = GC.cam, L = GC.light;
  const H = U.hex;
  const QY = 3.5;
  /* 寸法（メートル） */
  const LX = 8.6, ZS = -3, ZL = -33.48;
  const YG0 = QY + 43.5, YG1 = QY + 47.5;       /* ガーダーの下・上 */
  const ZH = -1.5, YH = (YG0 + YG1) / 2;        /* ブームの付け根 */
  const ZBACK = -51.5, BOOM = 47.5;             /* 後ろの端・ブームの長さ */
  const APX = [3.2, QY + 75, -9];               /* アペックスの頂点 */
  const TRY = YG1;                              /* トロリーの車輪の高さ */
  const PARK = -40;                             /* 休むときのトロリーの位置 */
  const BLUE = H('#6b9ed4'), BLUE2 = H('#5a8ac0'), WHITE = H('#e9e8e2'), RED = H('#c8392e'), YEL = H('#e2b12c'),
    DARK = H('#3a3d44'), SPR = H('#e6a82a'), GLASS = H('#2a3a52'), ROOF = H('#4a7ab6');

  const CR = GC.crane = {
    LX, ZS, ZL, YG0, YG1, ZH, YH, ZBACK, BOOM, TRY, PARK, QY,
    list: []
  };

  CR.make = function (x, lod) {
    return {
      x, lod,
      zt: -16, zv: 0, za: 0,        /* トロリーの位置・速さ・加速度 */
      hy: QY + 26,                  /* スプレッダーの下の高さ */
      sw: 0, swv: 0,                /* 荷の振れ（ラジアン） */
      boom: 0,                      /* 0=水平 1=上がりきり */
      load: -1,                     /* つかんでいるコンテナの色（-1 はなし） */
      lock: 0,                      /* 0=赤（はずれ） 1=緑（ロック） */
      hl: 0,                        /* さわったときの光 */
      lampK: 0
    };
  };

  /* ブームの角度での変換：付け根からの距離 d・上下 v → (y, z) */
  function boomPt(c, d, v, out) {
    const a = c.boom * 80 * U.DEG, ca = Math.cos(a), sa = Math.sin(a);
    out[0] = YH + d * sa + v * ca; out[1] = ZH + d * ca - v * sa;
    return out;
  }
  CR.boomPt = boomPt;

  /* ---------- 部材リスト ---------- */
  const items = [];
  let nItems = 0;
  function it() {
    if (nItems >= items.length) items.push({ d: 0, k: 0, a: null, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, w: 0, h: 0, col: null, opt: null, fn: null });
    return items[nItems++];
  }
  /* はり（長いものは区切る） */
  function beam(x0, y0, z0, x1, y1, z1, w, h, col, seg, opt) {
    const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const n = Math.max(1, Math.ceil(len / seg));
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n;
      /* 継ぎ目が見えないように少し重ねる */
      const e = i < n - 1 ? 0.04 / n : 0;
      const q = it();
      q.k = 0;
      q.x0 = x0 + (x1 - x0) * u0; q.y0 = y0 + (y1 - y0) * u0; q.z0 = z0 + (z1 - z0) * u0;
      q.x1 = x0 + (x1 - x0) * (u1 + e); q.y1 = y0 + (y1 - y0) * (u1 + e); q.z1 = z0 + (z1 - z0) * (u1 + e);
      q.w = w; q.h = h; q.col = typeof col === 'function' ? col((u0 + u1) * 0.5) : col; q.opt = opt || null;
      q.d = cam.dist((q.x0 + q.x1) * 0.5, (q.y0 + q.y1) * 0.5, (q.z0 + q.z1) * 0.5);
    }
  }
  /* 線（ワイヤー・ステイ・手すり）：pts = [x,y,z,...] の折れ線 */
  function line(pts, th, col, alpha) {
    const q = it();
    q.k = 1; q.a = pts; q.w = th; q.col = col; q.h = alpha === undefined ? 1 : alpha;
    const m = (pts.length / 3) >> 1;
    q.d = cam.dist(pts[m * 3], pts[m * 3 + 1], pts[m * 3 + 2]);
  }
  function fn(d, f, arg) { const q = it(); q.k = 2; q.d = d; q.fn = f; q.a = arg; }

  const GDECO = { deco: girderDeco }, BSIDE = { side: [1, 0, 0] }, BDECO = { side: [1, 0, 0], deco: girderDeco };
  /* 航空障害の赤白のしま（u: 0..1 の位置） */
  const stripes = (n) => (u) => ((Math.floor(u * n) % 2) ? WHITE : RED);

  /* ---------- 1基のクレーンを部材に分ける ---------- */
  function build(c, hang) {
    const cx = c.x, lod = c.lod, seg = lod ? 18 : 7;
    const bp = [0, 0], bp2 = [0, 0];
    /* 脚と台車 */
    for (const sx of [-1, 1]) {
      const x = cx + sx * LX;
      for (const zz of [ZS, ZL]) {
        /* 台車（つりあいばり・車輪） */
        beam(x - 4.6, QY + 2.3, zz, x + 4.6, QY + 2.3, zz, 1.6, 1.4, BLUE2, 20);
        if (!lod) {
          beam(x - 4.4, QY + 0.8, zz, x - 1.0, QY + 0.8, zz, 1.2, 1.3, DARK, 20);
          beam(x + 1.0, QY + 0.8, zz, x + 4.4, QY + 0.8, zz, 1.2, 1.3, DARK, 20);
          /* 端の緩衝器（黄色） */
          beam(x - 5.2, QY + 2.3, zz, x - 4.6, QY + 2.3, zz, 1.0, 1.0, YEL, 20);
          beam(x + 4.6, QY + 2.3, zz, x + 5.2, QY + 2.3, zz, 1.0, 1.0, YEL, 20);
        }
        /* 脚（下が少し細い） */
        beam(x, QY + 3.0, zz, x, YG0 + 0.2, zz, 2.6, 2.1, BLUE, seg, { side: [0, 0, 1] });
      }
      /* 門のはり（低いところ） */
      beam(x, QY + 15.2, ZL + 1.2, x, QY + 15.2, ZS - 1.2, 1.7, 2.4, BLUE, seg);
      /* 斜めの支え */
      beam(x, QY + 16.4, ZL + 1.6, x, YG0 - 0.2, ZL + 13.5, 1.2, 1.4, BLUE, seg);
      /* ガーダー（後ろの端 → ブームの付け根） */
      beam(x, YH, ZBACK, x, YH, ZH, 1.8, YG1 - YG0, BLUE, seg, lod ? null : GDECO);
      /* ブーム（付け根 → 先、先は細い） */
      const nb = lod ? 3 : 6;
      for (let i = 0; i < nb; i++) {
        const d0 = BOOM * i / nb, d1 = BOOM * (i + 1) / nb + (i < nb - 1 ? 0.05 : 0);
        const hh = (YG1 - YG0) * (1 - 0.35 * (i + 0.5) / nb);
        boomPt(c, d0, 0, bp); boomPt(c, d1, 0, bp2);
        const tip = i === nb - 1;
        beam(x, bp[0], bp[1], x, bp2[0], bp2[1], 1.7, hh, tip ? stripes(lod ? 2 : 4) : BLUE, 60, lod ? BSIDE : BDECO);
      }
      /* アペックス（前の柱・後ろの柱） */
      const ax = cx + sx * APX[0];
      beam(x, YG1, ZS - 0.5, ax, APX[1], APX[2], 1.7, 1.7, (u) => (u > 0.55 ? stripes(4)((u - 0.55) / 0.45) : BLUE), lod ? 14 : 5.5);
      beam(x, YG1, ZL + 0.6, ax, APX[1], APX[2] - 0.6, 1.5, 1.5, (u) => (u > 0.72 ? stripes(3)((u - 0.72) / 0.28) : BLUE), lod ? 18 : 7);
      /* バックステイ（アペックス → 後ろの端） */
      line([ax, APX[1] - 0.4, APX[2] - 0.8, x, YG1 + 0.3, ZBACK + 3], 0.45, BLUE2);
      /* フォアステイ（アペックス → ブーム 2か所）：ブームを上げると折れる */
      for (const d of [17, 33]) {
        boomPt(c, d, (YG1 - YG0) * 0.5, bp);
        const A = [ax, APX[1] - 0.4, APX[2] + 0.4], B = [x, bp[0], bp[1]];
        const L0 = Math.hypot(LX - APX[0], YG1 - APX[1], (ZH + d) - APX[2]);
        const D = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
        if (D < L0 - 0.05) {
          const half = L0 * 0.5, off = Math.sqrt(Math.max(0, half * half - D * D * 0.25));
          /* 折れ目は海側の上へ */
          let nz = (B[1] - A[1]), ny = -(B[2] - A[2]); const nl = Math.hypot(ny, nz) || 1; ny /= nl; nz /= nl;
          if (nz < 0) { ny = -ny; nz = -nz; }
          const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + ny * off, (A[2] + B[2]) / 2 + nz * off];
          line([A[0], A[1], A[2], M[0], M[1], M[2], B[0], B[1], B[2]], 0.5, BLUE2);
        } else line([A[0], A[1], A[2], B[0], B[1], B[2]], 0.5, BLUE2);
      }
      /* ブームを上げるワイヤー（アペックス → ブームの先） */
      boomPt(c, BOOM - 2, (YG1 - YG0) * 0.4, bp);
      line([ax, APX[1] + 0.6, APX[2] + 0.6, x, bp[0], bp[1]], 0.1, DARK, 0.8);
      /* 手すり（歩廊）：ガーダーとブームの外側 */
      if (!lod) {
        const hx = cx + sx * (LX + 1.15);
        boomPt(c, 0, (YG1 - YG0) * 0.5 + 1.1, bp); boomPt(c, BOOM - 1, (YG1 - YG0) * 0.32 + 1.1, bp2);
        line([hx, YG1 + 1.1, ZBACK + 1, hx, YG1 + 1.1, ZH, hx, bp2[0], bp2[1]], 0.07, YEL);
        line([hx, YG1 + 0.1, ZBACK + 1, hx, YG1 + 0.1, ZH, hx, bp2[0] - 1, bp2[1]], 0.18, DARK, 0.6);
      }
    }
    /* 上の横ばり（海側・陸側） */
    beam(cx - LX - 0.3, YG0 - 1.4, ZS, cx + LX + 0.3, YG0 - 1.4, ZS, 2.4, 2.8, BLUE, seg);
    beam(cx - LX - 0.3, YG0 - 1.4, ZL, cx + LX + 0.3, YG0 - 1.4, ZL, 2.4, 2.8, BLUE, seg);
    /* アペックスの上（横ばり・滑車の小屋） */
    beam(cx - APX[0] - 0.8, APX[1] + 0.4, APX[2] - 0.3, cx + APX[0] + 0.8, APX[1] + 0.4, APX[2] - 0.3, 2.2, 1.6, stripes(3), 30);
    beam(cx - 2, APX[1] + 1.8, APX[2] - 0.3, cx + 2, APX[1] + 1.8, APX[2] - 0.3, 2.6, 1.4, WHITE, 30);
    /* アペックスの中ほどの横つなぎ */
    beam(cx - 6.2, QY + 61, -6.2, cx + 6.2, QY + 61, -6.2, 1.0, 1.0, BLUE, 30);
    /* ブームの横つなぎと先端 */
    for (const d of (lod ? [12, 30, BOOM - 0.8] : [6, 14, 22, 30, 38, BOOM - 0.8])) {
      boomPt(c, d, -(YG1 - YG0) * 0.25, bp);
      beam(cx - LX, bp[0], bp[1], cx + LX, bp[0], bp[1], 0.8, 0.8, d > BOOM - 2 ? stripes(4) : BLUE2, 40);
    }
    /* ガーダーの横つなぎ */
    for (const z of [-46, -26, -12]) beam(cx - LX, YG0 + 0.6, z, cx + LX, YG0 + 0.6, z, 0.8, 0.8, BLUE2, 40);
    /* 機械室（後ろの上） */
    beam(cx - 7.6, YG1 + 3.4, -45, cx + 7.6, YG1 + 3.4, -45, 12, 6.8, WHITE, 40, { side: [0, 0, 1], deco: lod ? null : houseDeco });
    beam(cx - 7.8, YG1 + 7.0, -45, cx + 7.8, YG1 + 7.0, -45, 12.4, 0.5, ROOF, 40, { side: [0, 0, 1] });
    /* 電気室（ガーダーの下にぶら下がる箱） */
    if (!lod) beam(cx - 4, YG0 - 1.6, -38, cx + 4, YG0 - 1.6, -38, 5, 3.0, WHITE, 40, { side: [0, 0, 1] });
    /* 階段の塔（手前の陸側の脚の外） */
    if (!lod) {
      const sx = cx + LX + 2.2;
      beam(sx, QY, ZL, sx, QY + 15.2, ZL, 2.2, 2.6, [190, 190, 180], 6, { side: [0, 0, 1], deco: stairDeco });
    }
    /* トロリー（ガーダーの上を走る） */
    const zt = c.zt;
    beam(cx - LX + 0.4, TRY + 1.3, zt, cx + LX - 0.4, TRY + 1.3, zt, 8.5, 2.6, WHITE, 40, { side: [0, 0, 1] });
    beam(cx - 2, TRY + 3.0, zt - 1.5, cx + 3, TRY + 3.0, zt - 1.5, 3, 1.0, [200, 200, 195], 40, { side: [0, 0, 1] });
    /* 運転室（トロリーの下、海側） */
    if (true) {
      const cz = zt + 2.2, cxx = cx + 3.0;
      beam(cxx - 0.6, YG0 - 0.3, cz - 1.0, cxx - 0.6, TRY, cz - 1.0, 0.3, 0.3, DARK, 40);
      beam(cxx + 0.6, YG0 - 0.3, cz + 1.0, cxx + 0.6, TRY, cz + 1.0, 0.3, 0.3, DARK, 40);
      beam(cxx - 1.6, YG0 - 1.9, cz, cxx + 1.6, YG0 - 1.9, cz, 3.0, 2.8, WHITE, 40, { side: [0, 0, 1], deco: cabDeco });
    }
    /* 吊り荷（ワイヤー・ヘッドブロック・スプレッダー・コンテナ） */
    if (!hang) {
      const p = CR.hangPos(c);
      fn(cam.dist(p.x, p.y + 1, p.z), drawHang, c);
    }
  }

  /* 箱げたの横の面に、補強のすじ（縦の線）と下のフランジの線 */
  function girderDeco(ctx, f, SX, SY, q, nx, ny, nz, dist) {
    if (f < 4) return;
    const k = cam.k(dist);
    if (k < 2.2) return;
    const a0x = SX[q[0]], a0y = SY[q[0]], a1x = SX[q[1]], a1y = SY[q[1]], b0x = SX[q[3]], b0y = SY[q[3]], b1x = SX[q[2]], b1y = SY[q[2]];
    ctx.strokeStyle = 'rgba(20,30,60,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i <= 2; i++) {
      const v = i / 3;
      ctx.moveTo(a0x + (a1x - a0x) * v, a0y + (a1y - a0y) * v); ctx.lineTo(b0x + (b1x - b0x) * v, b0y + (b1y - b0y) * v);
    }
    /* 下のふち（少し暗い帯） */
    const u = 0.14;
    ctx.moveTo(a0x + (b0x - a0x) * u, a0y + (b0y - a0y) * u); ctx.lineTo(a1x + (b1x - a1x) * u, a1y + (b1y - a1y) * u);
    ctx.stroke();
    void nx; void ny; void nz;
  }
  /* 機械室の窓・ガラリ */
  function houseDeco(ctx, f, SX, SY, q, nx, ny, nz, dist) {
    if (Math.abs(ny) > 0.5) return;
    const on = L.lamp;
    ctx.fillStyle = on > 0.1 ? 'rgba(255,220,160,' + (0.25 + 0.6 * on).toFixed(3) + ')' : 'rgba(50,60,80,0.45)';
    const ax = SX[q[0]], ay = SY[q[0]], bx = SX[q[1]], by = SY[q[1]], dx = SX[q[3]], dy = SY[q[3]];
    /* 横の窓を3つ */
    for (let i = 0; i < 3; i++) {
      const u = 0.15 + i * 0.28, v = 0.35;
      const px = ax + (bx - ax) * u + (dx - ax) * v, py = ay + (by - ay) * u + (dy - ay) * v;
      const w = Math.hypot(bx - ax, by - ay) * 0.12, h = Math.hypot(dx - ax, dy - ay) * 0.18;
      ctx.fillRect(px, py, Math.max(1, w), Math.max(1, h));
    }
    void dist; void nx; void nz;
  }
  /* 運転室の窓 */
  function cabDeco(ctx, f, SX, SY, q, nx, ny, nz) {
    if (ny > 0.5) return;
    const on = L.lamp;
    ctx.fillStyle = on > 0.1 ? 'rgba(255,226,170,' + (0.4 + 0.5 * on).toFixed(3) + ')' : 'rgba(40,58,86,0.85)';
    ctx.beginPath();
    const m = 0.15;
    const P = (u, v) => [SX[q[0]] + (SX[q[1]] - SX[q[0]]) * u + (SX[q[3]] - SX[q[0]]) * v, SY[q[0]] + (SY[q[1]] - SY[q[0]]) * u + (SY[q[3]] - SY[q[0]]) * v];
    const a = P(m, m), b = P(1 - m, m), c = P(1 - m, 1 - m), d = P(m, 1 - m);
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath();
    ctx.fill();
    void nx; void nz;
  }
  /* 階段（斜めの線） */
  function stairDeco(ctx, f, SX, SY, q, nx, ny) {
    if (Math.abs(ny) > 0.5) return;
    ctx.strokeStyle = 'rgba(60,60,60,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath();
    const P = (u, v) => [SX[q[0]] + (SX[q[1]] - SX[q[0]]) * u + (SX[q[3]] - SX[q[0]]) * v, SY[q[0]] + (SY[q[1]] - SY[q[0]]) * u + (SY[q[3]] - SY[q[0]]) * v];
    for (let i = 0; i < 6; i++) {
      const a = P(i / 6, 0), b = P((i + 1) / 6, 1);
      const a2 = P(i / 6, i % 2 ? 0 : 1), b2 = P((i + 1) / 6, i % 2 ? 1 : 0);
      void a; void b;
      ctx.moveTo(a2[0], a2[1]); ctx.lineTo(b2[0], b2[1]);
    }
    ctx.stroke();
  }

  /* 吊り荷の位置（スプレッダーの下の中心） */
  const HP = { x: 0, y: 0, z: 0, ropeL: 0 };
  CR.hangPos = function (c) {
    const ropeL = Math.max(2, TRY - 0.5 - (c.hy + 2.0));
    HP.ropeL = ropeL;
    HP.x = c.x; HP.z = c.zt + Math.sin(c.sw) * ropeL; HP.y = c.hy + (1 - Math.cos(c.sw)) * ropeL;
    return HP;
  };
  /* 吊り荷を描く */
  function drawHang(ctx, c) {
    const p = CR.hangPos(c);
    const x = p.x, y = p.y, z = p.z;
    const dist = cam.dist(x, y, z);
    const zt = c.zt;
    /* コンテナ（スプレッダーの下） */
    if (c.load >= 0) {
      const S = GC.ship;
      S.cont(ctx, x, y - S.TIER + 0.02, z, c.load, 1 | 2 | (cam.y < y - S.TIER ? 4 : 0), dist);
      if (!c.lod) S.contDetail(ctx, x, y - S.TIER + 0.02, z, 3, dist);
      /* 空っぽのコンテナは扉がひらいている */
      if (c.box && c.box.door > 0.02) S.contDoors(ctx, x, y - S.TIER + 0.02, z, c.load, c.box.door, dist);
    }
    /* ワイヤー（トロリーの滑車 → ヘッドブロック） */
    ctx.strokeStyle = L.col(DARK, 0, 0, -1, dist, null);
    ctx.lineWidth = GC.lw(0.09, x, (y + TRY) / 2, z);
    ctx.beginPath();
    for (const ax of [-1.9, 1.9]) for (const az of [-1.0, 1.0]) GC.line(ctx, x + ax, TRY - 0.2, zt + az, x + ax * 0.75, y + 2.0, z + az * 0.7);
    ctx.stroke();
    /* ヘッドブロック */
    GC.beam(ctx, x - 2.2, y + 1.55, z, x + 2.2, y + 1.55, z, 2.0, 0.9, DARK, { side: [0, 0, 1] });
    /* スプレッダー（黄色い枠） */
    GC.beam(ctx, x - 6.1, y + 0.45, z, x + 6.1, y + 0.45, z, 2.44, 0.9, SPR, { side: [0, 0, 1] });
    GC.beam(ctx, x - 1.4, y + 1.0, z, x + 1.4, y + 1.0, z, 2.3, 0.4, SPR, { side: [0, 0, 1] });
    /* ロックの合図の明かり（両端） */
    const on = c.lock > 0.5;
    /* つつきすぎ・熱いとき：黄色く点滅 */
    const warn = (c.warn > 0 || c.stuck) && (Math.floor(GC.game.t * 6) % 2 === 0);
    for (const ex of [-6.1, 6.1]) {
      if (!cam.p(x + ex, y + 1.0, z - 1.3)) continue;
      const k = cam.k(cam.sz);
      const r = Math.max(1.4, k * 0.28) * (warn ? 1.4 : 1);
      ctx.fillStyle = warn ? 'rgb(255,214,80)' : on ? 'rgb(120,255,140)' : 'rgb(255,90,70)';
      ctx.beginPath(); ctx.arc(cam.sx, cam.sy, r, 0, U.TAU); ctx.fill();
      ctx.fillStyle = warn ? 'rgba(255,214,80,0.3)' : on ? 'rgba(120,255,140,0.25)' : 'rgba(255,90,70,0.22)';
      ctx.beginPath(); ctx.arc(cam.sx, cam.sy, r * 3, 0, U.TAU); ctx.fill();
    }
  }
  CR.drawHang = drawHang;

  /* ---------- 描く ---------- */
  /* hang=true なら吊り荷は船の中で描くのでここでは描かない */
  CR.draw = function (ctx, c, hang) {
    nItems = 0;
    build(c, hang);
    const arr = items.slice(0, nItems);
    arr.sort((a, b) => b.d - a.d);
    for (const q of arr) {
      if (q.k === 0) GC.beam(ctx, q.x0, q.y0, q.z0, q.x1, q.y1, q.z1, q.w, q.h, q.col, q.opt);
      else if (q.k === 1) {
        const p = q.a;
        ctx.strokeStyle = L.col(q.col, 0, 0, -1, q.d);
        ctx.globalAlpha = q.h;
        ctx.lineWidth = GC.lw(q.w, p[0], p[1], p[2]);
        ctx.beginPath();
        let first = true;
        for (let i = 0; i < p.length; i += 3) {
          if (!cam.p(p[i], p[i + 1], p[i + 2])) continue;
          if (first) { ctx.moveTo(cam.sx, cam.sy); first = false; } else ctx.lineTo(cam.sx, cam.sy);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else q.fn(ctx, q.a);
    }
  };

  /* ---------- 明かりの位置 ---------- */
  /* out に [x, y, z, 種類, 大きさ] を足す。種類 0=白い照明（下向き） 1=赤い航空障害灯 2=あたたかい小さな灯 */
  const bpL = [0, 0];
  CR.lamps = function (c, out) {
    const cx = c.x;
    /* 航空障害灯 */
    out.push([cx, APX[1] + 2.8, APX[2] - 0.3, 1, 1.2]);
    boomPt(c, BOOM, (YG1 - YG0) * 0.4, bpL); out.push([cx - LX, bpL[0], bpL[1], 1, 0.9]); out.push([cx + LX, bpL[0], bpL[1], 1, 0.9]);
    out.push([cx - 7.6, YG1 + 7.4, -51, 1, 0.8]); out.push([cx + 7.6, YG1 + 7.4, -51, 1, 0.8]);
    /* ブームの下の投光器 */
    /* （種類0は光の円すいつき、種類7は灯だけ：円すいは重いので半分にする） */
    for (const d of [8, 20, 32, 44]) {
      boomPt(c, d, -(YG1 - YG0) * 0.5 - 0.2, bpL);
      const ty = c.boom >= 0.15 ? 2 : (d === 20 || d === 44) ? 0 : 7;
      out.push([cx - LX + 0.6, bpL[0], bpL[1], ty, 1, c]);
      out.push([cx + LX - 0.6, bpL[0], bpL[1], ty, 1, c]);
    }
    /* ガーダーの下の投光器 */
    for (const z of [-8, -24, -44]) { const ty = z === -24 ? 7 : 0; out.push([cx - LX + 0.6, YG0 - 0.3, z, ty, 1, c]); out.push([cx + LX - 0.6, YG0 - 0.3, z, ty, 1, c]); }
    /* トロリーの下 */
    out.push([cx, YG0 - 0.5, c.zt - 2, 0, 0.8, c]);
    /* 手すりの小さな灯 */
    if (!c.lod) {
      for (let d = 10; d < BOOM; d += 16) { boomPt(c, d, (YG1 - YG0) * 0.5 + 1.1, bpL); out.push([cx + LX + 1.15, bpL[0], bpL[1], 2, 0.4]); }
      for (let z = ZBACK + 6; z < ZH; z += 16) out.push([cx + LX + 1.15, YG1 + 1.1, z, 2, 0.4]);
    }
    return out;
  };
})(window);
