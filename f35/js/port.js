/* ガントリークレーン — 岸壁・ヤード（コンテナ置き場）・照明塔・係船柱ともやい綱・トレーラー */
(function (g) {
  'use strict';
  const GC = g.GC, U = GC.U, cam = GC.cam, L = GC.light, V = GC.view, SKY = GC.sky;
  const H = U.hex;
  const QY = 3.5, QX = 75;
  const CONC = H('#b9b0a2'), CONC2 = H('#8f877c'), WALL = H('#7d766c'), RAIL = H('#4a4744'), WHITE = H('#ecebe6'), YEL = H('#e0b52a');
  const FENDER = H('#1d1d20'), BOLL = H('#2a2a2e');

  const port = GC.port = { QY, QX, trucks: [] };

  /* ---------- ヤードのコンテナの山 ---------- */
  const yard = [];
  const towers = [];
  function makeYard() {
    const r = U.rng(21);
    yard.length = 0;
    /* ブロック：x0,x1, z0,z1, 段数, 色の並び */
    const zs = [[-72, -57], [-98, -83], [-124, -109], [-150, -135]];
    for (let zi = 0; zi < zs.length; zi++) {
      for (let x0 = -560; x0 < 40;) {
        const len = 60 + r() * 50;
        const x1 = Math.min(42 - zi * 8, x0 + len);
        if (x1 - x0 > 20) {
          const cols = [];
          for (let i = 0; i < 160; i++) cols.push(r.int(0, GC.ship.CCOL.length - 1));
          yard.push({ x0, x1, z0: zs[zi][0], z1: zs[zi][1], tiers: 3 + (r() < 0.6 ? 1 : 0) + (r() < 0.2 ? 1 : 0), cols, step: r() });
        }
        x0 += len + 14;
      }
    }
    towers.length = 0;
    for (let x = 40; x > -600; x -= 95) towers.push([x - 10, -78]);
    for (let x = 10; x > -600; x -= 110) towers.push([x, -130]);
  }
  port.towers = towers;

  /* ---------- 地面（キャッシュに描く） ---------- */
  let gCv = null, gKey = '', gX0 = 0, gY0 = 0;
  function quad(c, a, b, cc, d) {
    c.beginPath();
    if (!cam.p(a[0], a[1], a[2])) return false; c.moveTo(cam.sx, cam.sy);
    if (!cam.p(b[0], b[1], b[2])) return false; c.lineTo(cam.sx, cam.sy);
    if (!cam.p(cc[0], cc[1], cc[2])) return false; c.lineTo(cam.sx, cam.sy);
    if (!cam.p(d[0], d[1], d[2])) return false; c.lineTo(cam.sx, cam.sy);
    c.closePath();
    return true;
  }
  /* 地面の上の細い帯（線） */
  function stripe(c, x0, x1, z, w) {
    return quad(c, [x0, QY + 0.01, z - w], [x1, QY + 0.01, z - w], [x1, QY + 0.01, z + w], [x0, QY + 0.01, z + w]);
  }
  function buildGround() {
    const W = V.W, Hh = V.H, q = V.dpr;
    /* 岸壁・ヤードが入る四角だけを作る：右はしは岸壁の端（x=QX）、上は照明塔のてっぺん */
    let x0 = 0, y0 = SKY.hy, x1 = -1e9, y1 = Hh, ok = true;
    for (const X of [-3000, QX + 3]) for (const Y of [0, 45]) {
      if (!cam.p(X, Y, 2.5)) { ok = false; break; }
      x1 = Math.max(x1, cam.sx); y0 = Math.min(y0, cam.sy);
    }
    for (const t of towers) if (cam.p(t[0], QY + 40, t[1])) { x1 = Math.max(x1, cam.sx); y0 = Math.min(y0, cam.sy); }
    if (!ok) { x0 = 0; y0 = 0; x1 = W; }
    const X0 = Math.max(0, Math.floor((x0 - 2) * q)), Y0 = Math.max(0, Math.floor((y0 - 2) * q));
    const X1 = Math.min(Math.round(W * q), Math.ceil((x1 + 2) * q)), Y1 = Math.min(Math.round(Hh * q), Math.ceil((y1 + 2) * q));
    gX0 = X0; gY0 = Y0;
    const w = Math.max(2, X1 - X0), h = Math.max(2, Y1 - Y0);
    if (!gCv || gCv.width !== w || gCv.height !== h) gCv = U.canvas(w, h);
    const c = gCv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
    c.setTransform(q, 0, 0, q, -X0, -Y0);
    /* エプロン（岸壁の上）：遠いほどかすむ */
    const top = L.colRGB(CONC, 0, 1, 0, 0);
    const pts = [QX, QY, 0, -3000, QY, 0, -3000, QY, -3000, QX, QY, -3000];
    c.beginPath(); GC.polyClip(c, pts, 4);
    cam.p(QX, QY, -20); const yNear = cam.sy;
    const hy = SKY.hy;
    const gr = c.createLinearGradient(0, hy, 0, yNear + 40);
    gr.addColorStop(0, U.css(L.haze(top, 2500)));
    gr.addColorStop(0.15, U.css(L.haze(top, 700)));
    gr.addColorStop(0.5, U.css(L.haze(top, 220)));
    gr.addColorStop(1, U.css(L.haze(top, 80)));
    c.fillStyle = gr; c.fill();
    /* 舗装の継ぎ目（うすい線） */
    c.strokeStyle = U.css(L.haze(U.mul(top, 0.86), 300), 0.5); c.lineWidth = 0.7;
    c.beginPath();
    for (let z = -6; z > -60; z -= 9) GC.line(c, QX, QY + 0.01, z, -900, QY + 0.01, z);
    for (let x = QX - 12; x > -500; x -= 12) GC.line(c, x, QY + 0.01, 0, x, QY + 0.01, -45);
    c.stroke();
    /* クレーンのレール（海側 z=-3、陸側 z=-33.5） */
    for (const rz of [-3, -33.48]) {
      c.fillStyle = U.css(L.haze(U.mul(top, 0.55), 200));
      if (stripe(c, QX - 0.5, -1500, rz, 0.45)) c.fill();
      c.fillStyle = U.css(L.haze([210, 200, 190], 200), 0.9);
      if (stripe(c, QX - 0.5, -1500, rz, 0.08)) c.fill();
    }
    /* 車線（白い破線）と黄色い線 */
    c.fillStyle = U.css(L.haze(WHITE, 200), 0.85);
    for (const lz of [-9, -16.5, -24]) {
      for (let x = QX - 4; x > -700; x -= 12) { if (stripe(c, x - 6, x, lz, 0.12)) c.fill(); }
    }
    c.fillStyle = U.css(L.haze(YEL, 200), 0.9);
    for (const lz of [-1.2, -5.2, -31.3, -35.7]) { if (stripe(c, QX - 1, -900, lz, 0.13)) c.fill(); }
    /* クレーンの脚の長い影（低い夕日なので、ずっと長くのびる） */
    const sd = SKY.sunDir, sunI = U.sat(1 - SKY.S / 1.25);
    if (sunI > 0.02 && GC.game && GC.game.cranes) {
      let dx = -sd[0], dz = -sd[2]; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const len = Math.min(420, 46 / Math.tan(Math.max(1.2 * U.DEG, Math.asin(sd[1]))));
      c.save();
      c.beginPath(); GC.polyClip(c, pts, 4); c.clip();
      c.fillStyle = 'rgba(30,26,50,' + (0.32 * sunI).toFixed(3) + ')';
      c.beginPath();
      const px = -dz, pz = dx;
      for (const cr of GC.game.cranes) {
        for (const sx of [-1, 1]) for (const lz of [-3, -33.48]) {
          const x = cr.x + sx * 8.6, z = lz, w = 1.3;
          const ex = x + dx * len, ez = z + dz * len;
          GC.polyClip(c, [x + px * w, QY + 0.02, z + pz * w, ex + px * w * 1.4, QY + 0.02, ez + pz * w * 1.4, ex - px * w * 1.4, QY + 0.02, ez - pz * w * 1.4, x - px * w, QY + 0.02, z - pz * w], 4);
        }
      }
      c.fill();
      c.restore();
    }
    /* 岸壁の端の壁（x=QX、海に面した側） */
    /* （カメラが岸壁の端に近いときもあるので、近い面で切り取って描く） */
    c.beginPath();
    if (GC.polyClip(c, [QX, QY, 0, QX, QY, -260, QX, 0, -260, QX, 0, 0], 4)) {
      c.fillStyle = L.col(WALL, 1, 0, 0, 120); c.fill();
    }
    /* 水ぎわのぬれた色 */
    c.beginPath();
    if (GC.polyClip(c, [QX, 1.1, 0, QX, 1.1, -260, QX, 0, -260, QX, 0, 0], 4)) { c.fillStyle = 'rgba(20,25,30,0.35)'; c.fill(); }
    /* 防舷材（黒いゴム） */
    for (let z = -8; z > -200; z -= 16) {
      c.beginPath();
      if (quad(c, [QX + 0.5, QY - 0.5, z + 0.7], [QX + 0.5, QY - 0.5, z - 0.7], [QX + 0.5, 1.2, z - 0.7], [QX + 0.5, 1.2, z + 0.7])) { c.fillStyle = L.col(FENDER, 1, 0, 0, 120); c.fill(); }
    }
    /* 岸壁の上のふち（明るい線） */
    c.strokeStyle = L.col(CONC, 0.5, 1, 0, 120); c.lineWidth = 1;
    c.beginPath(); GC.line(c, QX, QY, 0, QX, QY, -80); c.stroke();
    /* 岸壁のふち（海側の縁石） */
    c.beginPath();
    if (GC.polyClip(c, [QX, QY + 0.25, 0, -1500, QY + 0.25, 0, -1500, QY, -0.3, QX, QY, -0.3], 4)) { c.fillStyle = L.col(CONC2, 0, 0.3, -1, 150); c.fill(); }
    /* 係船柱 */
    for (const bx of port.bollards) {
      const d = cam.dist(bx, QY, -1);
      GC.box(c, bx, QY + 0.45, -1.1, 0.35, 0.45, 0.35, BOLL);
      GC.box(c, bx, QY + 0.95, -1.1, 0.5, 0.12, 0.5, BOLL);
      void d;
    }
    /* ヤードのコンテナ（遠い列から） */
    const blocks = yard.slice().sort((a, b) => cam.dist((b.x0 + b.x1) / 2, 6, (b.z0 + b.z1) / 2) - cam.dist((a.x0 + a.x1) / 2, 6, (a.z0 + a.z1) / 2));
    for (const b of blocks) drawBlock(c, b);
    /* 照明塔（柱） */
    for (const t of towers) {
      const d = cam.dist(t[0], 20, t[1]);
      GC.beam(c, t[0], QY, t[1], t[0], QY + 37.6, t[1], 0.8, 0.8, [150, 150, 150]);
      GC.box(c, t[0], QY + 38.2, t[1], 2.2, 0.35, 0.6, [110, 110, 115]);
      GC.box(c, t[0], QY + 38.9, t[1] + 0.2, 2.0, 0.35, 0.15, [90, 90, 95]);
      void d;
    }
    /* 遠くのヤードのクレーン（RTG：門の形） */
    for (let x = -120; x > -700; x -= 140) {
      for (const zc of [-90, -142]) {
        const col = [215, 160, 60];
        GC.beam(c, x, QY, zc + 13, x, QY + 22, zc + 13, 1, 1, col);
        GC.beam(c, x, QY, zc - 13, x, QY + 22, zc - 13, 1, 1, col);
        GC.beam(c, x + 6, QY, zc + 13, x + 6, QY + 22, zc + 13, 1, 1, col);
        GC.beam(c, x + 6, QY, zc - 13, x + 6, QY + 22, zc - 13, 1, 1, col);
        GC.beam(c, x - 0.5, QY + 22.5, zc - 14, x - 0.5, QY + 22.5, zc + 14, 1.2, 1.6, col);
        GC.beam(c, x + 6.5, QY + 22.5, zc - 14, x + 6.5, QY + 22.5, zc + 14, 1.2, 1.6, col);
      }
    }
  }
  /* コンテナの山（+z の面と +x の面を、色の格子で） */
  function drawBlock(c, b) {
    const t = b.tiers, TH = 2.59, x0 = b.x0, x1 = b.x1, z0 = b.z0, z1 = b.z1;
    const d = cam.dist((x0 + x1) / 2, 6, z1);
    const n = Math.max(1, Math.round((x1 - x0) / 6.4));
    const cc = GC.ship.CCOL;
    /* 上の面（見えない高さなら描かない） */
    if (cam.y > QY + t * TH) {
      c.beginPath();
      if (quad(c, [x0, QY + t * TH, z1], [x1, QY + t * TH, z1], [x1, QY + t * TH, z0], [x0, QY + t * TH, z0])) { c.fillStyle = L.col([140, 120, 110], 0, 1, 0, d); c.fill(); }
    }
    /* +z の面（海側を向いた長い面）：段×列のます目 */
    const tmp = [0, 0, 0];
    for (let k = 0; k < t; k++) {
      for (let i = 0; i < n; i++) {
        const xa = x0 + (x1 - x0) * i / n, xb = x0 + (x1 - x0) * (i + 1) / n - 0.15;
        const ya = QY + k * TH, yb = ya + TH - 0.05;
        if (k === t - 1 && ((i * 7 + b.step * 10) % 5) < 1) continue;
        c.beginPath();
        if (!quad(c, [xa, ya, z1], [xb, ya, z1], [xb, yb, z1], [xa, yb, z1])) continue;
        L.col(cc[b.cols[(k * 37 + i) % b.cols.length]], 0, 0, 1, d, tmp);
        c.fillStyle = U.css(tmp); c.fill();
      }
    }
    /* +x の端の面 */
    const nz = Math.max(1, Math.round((z1 - z0) / 2.5));
    if (cam.x > x1) {
      for (let k = 0; k < t; k++) {
        for (let j = 0; j < nz; j++) {
          const za = z0 + (z1 - z0) * j / nz, zb = z0 + (z1 - z0) * (j + 1) / nz - 0.1;
          const ya = QY + k * TH, yb = ya + TH - 0.05;
          c.beginPath();
          if (!quad(c, [x1, ya, za], [x1, ya, zb], [x1, yb, zb], [x1, yb, za])) continue;
          L.col(cc[b.cols[(k * 13 + j + 50) % b.cols.length]], 1, 0, 0, d, tmp);
          c.fillStyle = U.css(U.mul(tmp, 0.9)); c.fill();
        }
      }
    }
  }

  port.init = function () {
    port.bollards = [];
    for (let x = -150; x <= 70; x += 22) port.bollards.push(x);
    makeYard();
  };
  port.prepare = function () {
    const key = V.W + 'x' + V.H + ':' + V.dpr.toFixed(3) + ':' + Math.round(SKY.S * 30) + ':' + (V.camVer || 0);
    if (key !== gKey) { gKey = key; buildGround(); }
  };
  port.drawGround = function (ctx) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(gCv, gX0, gY0);
    ctx.restore();
  };

  /* ---------- もやい綱（係船柱 → 船のふち） ---------- */
  port.lines = [];
  port.initLines = function () {
    const S = GC.ship;
    port.lines = [];
    /* [係船柱の x, 船の上の x, 外す順] */
    const defs = [[-150, -132, 3], [-128, -118, 2], [-84, -70, 4], [26, 44, 1], [48, 60, 0], [70, 64, 0]];
    for (const d of defs) port.lines.push({ bx: d[0], sx: d[1], rel: 0, order: d[2] });
    void S;
  };
  port.drawLines = function (ctx) {
    const S = GC.ship;
    ctx.strokeStyle = L.col([200, 190, 170], 0, 1, 0, 120);
    for (const ln of port.lines) {
      if (ln.rel >= 1) continue;
      const ax = ln.bx, ay = QY + 0.9, az = -1.1;
      const sx = ln.sx + S.ox, sz = S.ZC - S.halfB(ln.sx) + S.oz + 0.3, sy = S.y + S.DECK - 0.6;
      /* 外すときは綱がゆるんで、船のほうへ引きこまれる */
      const k = ln.rel;
      const ex = U.lerp(ax, sx, k), ey = U.lerp(ay, sy - 3, k), ez = U.lerp(az, sz, k);
      const sag = 0.6 + 3 * k;
      ctx.lineWidth = GC.lw(0.12, ax, ay, az);
      ctx.beginPath();
      let first = true;
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const x = U.lerp(ex, sx, u), y = U.lerp(ey, sy, u) - sag * 4 * u * (1 - u), z = U.lerp(ez, sz, u);
        if (!cam.p(x, y, z)) continue;
        if (first) { ctx.moveTo(cam.sx, cam.sy); first = false; } else ctx.lineTo(cam.sx, cam.sy);
      }
      ctx.stroke();
    }
  };

  /* ---------- 岸壁に直接置いたコンテナの山 ---------- */
  port.drawStack = function (ctx, x, z, boxes) {
    const S = GC.ship, dist = cam.dist(x, QY + 2, z);
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i], y = QY + S.TIER * i;
      if (b.tilt) { S.contTilted(ctx, x, y, z, b, dist); continue; }
      const top = i === boxes.length - 1 && cam.y > y + S.TIER ? 8 : 0;
      S.cont(ctx, x, y, z, b.col, 3 | top, dist);
      S.contDetail(ctx, x, y, z, 3, dist);
      if (b.door > 0.02) S.contDoors(ctx, x, y, z, b.col, b.door, dist);
    }
  };

  /* ---------- トレーラー（ヘッド＋シャーシ＋コンテナ） ---------- */
  const CAB = [H('#e8e6e0'), H('#e0a92a'), H('#3e6fb0'), H('#d65a2a')];
  /* t: { x, z, dir(+1/-1), ang, col, cont(色番号 or -1), a(不透明度) } */
  port.drawTruck = function (ctx, t) {
    const dist = cam.dist(t.x, QY + 2, t.z);
    if (t.a < 0.02) return;
    ctx.globalAlpha = t.a;
    const ca = Math.cos(t.ang), sa = Math.sin(t.ang);
    /* 前向き f=(ca,0,sa)。点 (前, 高さ, 横) → 世界 */
    const P = (fw, y, sd) => [t.x + ca * fw - sa * sd, QY + y, t.z + sa * fw + ca * sd];
    const bm = (a0, a1, w, h, col) => { const p0 = P(a0[0], a0[1], a0[2]), p1 = P(a1[0], a1[1], a1[2]); GC.beam(ctx, p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], w, h, col); };
    /* 車輪（黒い箱）：積みすぎるとぺしゃんこ */
    const tire = [30, 30, 32], sq = t.squish || 0, th = 1.1 * (1 - 0.55 * sq), dn = sq * 0.35;
    bm([-5.5, th * 0.5, 0], [-3.6, th * 0.5, 0], 2.5 + sq * 0.5, th, tire);
    bm([6.2, th * 0.5, 0], [7.4, th * 0.5, 0], 2.3 + sq * 0.4, th, tire);
    /* シャーシ */
    bm([-6.2, 1.25 - dn, 0], [5.6, 1.25 - dn, 0], 2.2, 0.35, [60, 62, 66]);
    /* ヘッド（運転台） */
    const cc = CAB[t.col % CAB.length];
    bm([5.4, 1.4, 0], [8.0, 1.4, 0], 2.4, 1.1, [70, 72, 76]);
    bm([6.3, 2.75, 0], [8.0, 2.75, 0], 2.3, 1.8, cc);
    /* 運転台の窓（前） */
    const pW = P(8.02, 2.95, 0);
    if (cam.p(pW[0], pW[1], pW[2]) && (ca * (cam.x - pW[0]) + sa * (cam.z - pW[2])) > 0) {
      const k = cam.k(cam.sz);
      ctx.fillStyle = 'rgba(30,40,60,0.75)'; ctx.fillRect(cam.sx - k * 0.9, cam.sy - k * 0.45, k * 1.8, k * 0.7);
    }
    /* コンテナ（下から順に。2段より上はゆらゆら） */
    const bx = t.boxes || [];
    for (let i = 0; i < bx.length; i++) {
      const b = bx[i];
      const c = P(-0.3, 1.45 - dn + i * GC.ship.TIER, i ? (t.sway || 0) * i : 0);
      const top = i === bx.length - 1 && cam.y > c[1] + GC.ship.TIER ? 8 : 0;
      GC.ship.cont(ctx, c[0], c[1], c[2], b.col, (ca > 0 ? 3 : 1) | top, dist);
      GC.ship.contDetail(ctx, c[0], c[1], c[2], 3, dist);
      if (b.door > 0.02 && ca > 0.98) GC.ship.contDoors(ctx, c[0], c[1], c[2], b.col, b.door, dist);
    }
    ctx.globalAlpha = 1;
    void WHITE; void RAIL;
  };
})(window);
