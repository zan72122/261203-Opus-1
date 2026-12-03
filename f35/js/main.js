/* ガントリークレーン — 起動・描く順番・明かり・合図・入力・メインループ */
(function (g) {
  'use strict';
  const GC = g.GC, U = GC.U, V = GC.view, cam = GC.cam, L = GC.light, SKY = GC.sky, S = GC.ship, port = GC.port, CR = GC.crane, G = GC.game, FX = GC.fx;
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false });
  const speed = parseFloat(GC.param('speed', '1')) || 1;

  /* ---------- 画面とカメラ ---------- */
  /* となりの岸壁（水の上をはさんだ向こう）から、目の高さ 6m で見る */
  /* 作業中（work）：トレーラー・吊り荷・船のベイが大きく見える寄りの画角。
     出港から（wide）：もとの、水の上 6.5m からの引きの画角 */
  GC.camMode = 'work';
  function setCamera() {
    const W = V.W, H = V.H, asp = W / H;
    const cp = GC.param('cam', '');
    V.camVer = (V.camVer || 0) + 1;
    if (cp) { const a = cp.split(',').map(Number); cam.look(a[0], a[1], a[2], a[3], a[4], a[5]); cam.size(W, H, W / (2 * (a[6] || 0.75))); return; }
    if (GC.camMode === 'work') {
      if (asp >= 1.05) {
        cam.look(84, 16, -30, 32, 20, 7);
        cam.size(W, H, Math.min(W / (2 * 0.6), H / (2 * 0.43)));
      } else {
        cam.look(80, 12, -34, 30, 26, 4);
        cam.size(W, H, Math.min(W / (2 * 0.45), H / (2 * 0.66)));
      }
      return;
    }
    if (asp >= 1.05) {
      cam.look(166, 6.5, -32, 14, 36, 6);
      cam.size(W, H, W / (2 * 0.75));
    } else {
      /* 縦長：少し下がって、主役のクレーンを中心に */
      cam.look(166, 6.5, -32, 20, 42, 4);
      cam.size(W, H, Math.min(W / (2 * 0.5), H / (2 * 0.62)));
    }
  }
  GC.setCamera = setCamera;
  /* 画角を変える：いまの絵を覚えておいて、ゆっくり消す */
  let snap = null, dissolve = 0, dissolveT = -9;
  GC.switchCam = function (mode) {
    if (GC.camMode === mode) return;
    if (!snap || snap.width !== canvas.width || snap.height !== canvas.height) snap = U.canvas(canvas.width, canvas.height);
    const sc = snap.getContext('2d');
    sc.setTransform(1, 0, 0, 1, 0, 0); sc.drawImage(canvas, 0, 0);
    dissolve = 1; dissolveT = G.t;
    GC.camMode = mode;
    setCamera();
  };
  function resize() {
    const w = g.innerWidth || 1194, h = g.innerHeight || 834;
    const d = Math.min(g.devicePixelRatio || 1, 2);
    const lim = Math.sqrt(V.maxPix / (w * h));
    V.dpr = Math.max(0.6, Math.min(d, lim) * V.quality);
    V.W = w; V.H = h;
    canvas.width = Math.round(w * V.dpr); canvas.height = Math.round(h * V.dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    setCamera();
  }
  resize();
  SKY.init();
  port.init();
  G.init();
  SKY.setTod(0);

  const autotap = GC.param('autotap', '');

  /* ---------- 光のにじみの絵（作り置き） ---------- */
  const glowW = U.glow([[0, '255,250,235', 1], [0.2, '255,236,200', 0.55], [0.5, '255,220,170', 0.14], [1, '255,210,160', 0]], 64);
  const glowR = U.glow([[0, '255,120,100', 1], [0.25, '255,60,40', 0.5], [1, '255,40,30', 0]], 64);
  const glowY = U.glow([[0, '255,236,190', 1], [0.3, '255,210,140', 0.4], [1, '255,190,120', 0]], 64);
  const glowG = U.glow([[0, '140,255,150', 1], [0.3, '80,255,110', 0.35], [1, '60,255,90', 0]], 64);
  /* 下向きの光の円すい */
  const cone = (function () {
    const w = 64, h = 128, c = U.canvas(w, h), x = c.getContext('2d');
    for (let y = 0; y < h; y++) {
      const v = y / h, hw = 2 + v * (w / 2 - 2);
      const a = 0.9 * Math.pow(1 - v, 1.3) + 0.08;
      const gr = x.createLinearGradient(w / 2 - hw, 0, w / 2 + hw, 0);
      gr.addColorStop(0, 'rgba(255,240,210,0)'); gr.addColorStop(0.5, 'rgba(255,240,210,' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,240,210,0)');
      x.fillStyle = gr; x.fillRect(w / 2 - hw, y, hw * 2, 1);
    }
    return c;
  })();

  /* ---------- 世界を描く ---------- */
  const lamps = [];
  const hangIns = [];
  function render() {
    const W = V.W, H = V.H, t = G.t, pf = GC.pf || null;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    SKY.setTod(G.S);
    SKY.prepare();
    port.prepare();
    SKY.drawSky(ctx);
    SKY.drawWater(ctx, t);
    if (pf) pf('pre');
    drawRefl(ctx, t);
    if (pf) pf('refl');
    SKY.drawRipples(ctx, t);
    SKY.drawFar(ctx);
    /* タグボート（船の向こう側にいるとき） */
    for (const tg of G.tugs) if (tg.z > S.oz + S.ZC) drawTug(ctx, tg);
    /* 船：船の上にある吊り荷は、ベイの中で描く */
    hangIns.length = 0;
    for (const c of G.cranes) {
      const p = CR.hangPos(c);
      c.inShip = p.z > S.Z1 + S.oz - 0.5 && S.ox > -5;
      if (c.inShip) hangIns.push({ bay: S.bayIndex(c.x - S.ox), z: p.z, draw: (cc) => CR.drawHang(cc, c) });
    }
    S.draw(ctx, hangIns);
    drawSmoke(ctx, t);
    for (const tg of G.tugs) if (tg.z <= S.oz + S.ZC) drawTug(ctx, tg);
    /* 岸壁・ヤード */
    port.drawGround(ctx);
    port.drawLines(ctx);
    /* トレーラーと、岸壁に置いたコンテナ（遠い順） */
    const tr = G.trucks.map((k) => ({ d: cam.dist(k.x, 3, k.z), draw: (c) => port.drawTruck(c, k) }));
    FX.groundDrawables(tr);
    tr.sort((a, b) => b.d - a.d);
    for (const k of tr) k.draw(ctx);
    /* こぼれた中身・落ちている途中のコンテナ */
    FX.drawItems(ctx);
    FX.drawFalling(ctx);
    /* カモメ（クレーンより遠いもの） → クレーン（遠い順） → カモメ（手前） */
    const heroD = cam.dist(G.cranes[0].x, 40, -20);
    drawGulls(ctx, t, heroD, 1e9);
    for (let i = G.cranes.length - 1; i >= 0; i--) CR.draw(ctx, G.cranes[i], G.cranes[i].inShip);
    drawGulls(ctx, t, 0, heroD);
    FX.drawGull(ctx);
    FX.drawFx(ctx);
    if (pf) pf('scene');
    copyRefl();
    if (pf) pf('copy');
    drawLights(ctx, t);
    if (pf) pf('lights');
    FX.drawGuide(ctx);
    drawUI(ctx, t);
    /* 画角を変えたときのディゾルブ（前の絵をうすくしていく） */
    dissolve = G.t < dissolveT ? 0 : Math.max(0, 1 - (G.t - dissolveT) / 1.1);
    if (dissolve > 0 && snap) {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = U.smooth(dissolve);
      ctx.drawImage(snap, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    if (G.fade < 1) { ctx.fillStyle = 'rgba(30,24,40,' + (1 - G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  }

  /* ---------- カモメ ---------- */
  const gulls = [];
  (function () {
    const r = U.rng(17);
    for (let i = 0; i < 6; i++) gulls.push({ cx: 10 + r() * 60, cz: -10 + r() * 50, R: 18 + r() * 30, y: 22 + r() * 30, w: (r() < 0.5 ? -1 : 1) * (0.12 + r() * 0.1), ph: r() * 6.28, fl: r() * 6 });
  })();
  function drawGulls(c, t, dMin, dMax) {
    const fade = 1 - U.sstep(1.6, 2.4, G.S);
    if (fade < 0.02) return;
    c.strokeStyle = 'rgba(250,248,240,' + (0.9 * fade).toFixed(3) + ')';
    c.lineCap = 'round';
    for (const gl of gulls) {
      const a = gl.ph + t * gl.w;
      const x = gl.cx + Math.cos(a) * gl.R, z = gl.cz + Math.sin(a) * gl.R, y = gl.y + Math.sin(t * 0.4 + gl.ph) * 3;
      const d = cam.dist(x, y, z);
      if (d < dMin || d >= dMax) continue;
      if (!cam.p(x, y, z)) continue;
      const k = cam.k(cam.sz), sp = Math.max(3, k * 0.7);
      /* ときどき羽ばたく */
      const fl = Math.sin(t * 7 + gl.fl) * (Math.sin(t * 0.7 + gl.fl) > 0.3 ? 1 : 0.15);
      const wy = sp * (0.25 + 0.35 * fl);
      c.lineWidth = Math.max(1, sp * 0.16);
      c.beginPath();
      c.moveTo(cam.sx - sp, cam.sy - wy * 0.4); c.quadraticCurveTo(cam.sx - sp * 0.45, cam.sy - wy, cam.sx, cam.sy);
      c.quadraticCurveTo(cam.sx + sp * 0.45, cam.sy - wy, cam.sx + sp, cam.sy - wy * 0.4);
      c.stroke();
    }
    c.lineCap = 'butt';
  }

  function drawTug(c, tg) {
    S.drawTug(c, tg);
    /* 引き綱（タグの船尾 → 船の海側のふち） */
    if (tg.a > 0.5 && G.tHorn >= 0 && G.t - G.tHorn < 20) {
      const ca = Math.cos(tg.ang), sa = Math.sin(tg.ang);
      const ax = tg.x - ca * 13, az = tg.z - sa * 13;
      const bx = tg.tx + S.ox, bz = S.Z2 + S.oz - 0.5, by = S.y + S.DECK;
      c.strokeStyle = 'rgba(60,55,50,0.8)'; c.lineWidth = GC.lw(0.15, ax, 3, az);
      c.beginPath();
      let first = true;
      for (let i = 0; i <= 8; i++) {
        const u = i / 8, x = U.lerp(ax, bx, u), z = U.lerp(az, bz, u), y = U.lerp(3.0, by, u) - 1.6 * 4 * u * (1 - u);
        if (!cam.p(x, y, z)) continue;
        if (first) { c.moveTo(cam.sx, cam.sy); first = false; } else c.lineTo(cam.sx, cam.sy);
      }
      c.stroke();
    }
  }

  /* ---------- 水面の映りこみ（前のフレームの絵を、水ぎわで上下にひっくり返す） ---------- */
  let rcv = null, rcx = null, reflOK = false;
  const RQ = 0.5, NS = 30, mirror = new Float64Array(NS + 1);
  function copyRefl() {
    const w = Math.max(2, Math.round(V.W * RQ)), h = Math.max(2, Math.round(V.H * RQ));
    if (!rcv || rcv.width !== w || rcv.height !== h) { rcv = U.canvas(w, h); rcx = rcv.getContext('2d'); }
    rcx.setTransform(1, 0, 0, 1, 0, 0);
    rcx.drawImage(canvas, 0, 0, w, h);
    reflOK = true;
  }
  /* 水面のその点の上に、岸壁や船が立っているか */
  function blocked(x, z) {
    if (x < port.QX && z < 0) return true;
    const sx = x - S.ox, sz = z - S.oz;
    if (sx > S.XB && sx < S.XS && Math.abs(sz - S.ZC) < S.halfW(sx) + 0.5) return true;
    return false;
  }
  /* 列ごとの水ぎわの高さ（下から上へたどって、最初にぶつかるところ） */
  function mirrorLines() {
    const hy = SKY.hy, sw = V.W / NS;
    for (let i = 0; i <= NS; i++) {
      const sx = Math.min(V.W - 1, (i + 0.5) * sw);
      let m = hy;
      for (let y = V.H; y > hy + 1; y -= 3) {
        const p = cam.unproject(sx, y, 0);
        if (!p) break;
        if (blocked(p.x, p.z)) { m = y + 1; break; }
      }
      mirror[i] = m;
    }
  }
  function drawRefl(c, t) {
    if (!reflOK || SKY.hy >= V.H) return;
    mirrorLines();
    const sw = V.W / NS, k = 1.22, hy = SKY.hy;
    c.save();
    c.globalAlpha = 0.3 + 0.12 * SKY.night;
    for (let i = 0; i < NS; i++) {
      const M = mirror[i];
      /* 沖の水面（空を映すところ）は水の色にまかせる */
      if (M >= V.H - 1 || M < hy + 6) continue;
      const x0 = i * sw;
      const hs = Math.min(M, (V.H - M) / k);
      const wob = Math.sin(t * 1.4 + i * 0.9) * 1.0;
      /* 帯のさかいめは画面のピクセルにそろえる（重なりや すきまの線が出ないように） */
      const xa = Math.round(x0 * V.dpr) / V.dpr, xb = Math.round((x0 + sw) * V.dpr) / V.dpr, ya = Math.round(M * V.dpr) / V.dpr;
      c.save();
      c.beginPath(); c.rect(xa, ya, xb - xa, V.H - ya + 1); c.clip();
      c.translate(0, M); c.scale(1, -k);
      c.drawImage(rcv, (x0 - 3) * RQ, (M - hs) * RQ, (sw + 6) * RQ, hs * RQ, x0 - 3 + wob, -hs, sw + 6, hs);
      c.restore();
    }
    c.restore();
    c.globalAlpha = 1;
  }
  /* 煙突のうすい煙 */
  function drawSmoke(c, t) {
    if (S.smoke < 0.02 || !S.funnelTop) return;
    const f = S.funnelTop;
    for (let i = 0; i < 10; i++) {
      const u = ((t * 0.18 + i / 10) % 1);
      const x = f[0] + 4 + u * 26, y = f[1] + 1 + u * 10 + Math.sin(i * 2.1 + t * 0.3) * 1.5, z = f[2] - u * 4;
      if (!cam.p(x, y, z)) continue;
      const k = cam.k(cam.sz), r = (1.6 + u * 7) * k;
      c.fillStyle = U.css(U.mix(L.fog, [120, 110, 120], 0.5), 0.16 * S.smoke * (1 - u));
      c.beginPath(); c.arc(cam.sx, cam.sy, r, 0, U.TAU); c.fill();
    }
  }

  /* ---------- 明かり ---------- */
  function drawLights(c, t) {
    const lampK = SKY.lamp;
    if (lampK < 0.01) return;
    lamps.length = 0;
    for (const cr of G.cranes) CR.lamps(cr, lamps);
    S.lamps(lamps);
    /* 照明塔：灯は4つ、光の円すい・水の映りこみは1本にまとめる（種類6） */
    for (const tw of port.towers) {
      for (const dx of [-1.6, -0.5, 0.5, 1.6]) lamps.push([tw[0] + dx, CR.QY + 38.2, tw[1] + 1.25, 4, 0.9]);
      lamps.push([tw[0], CR.QY + 38.2, tw[1] + 1.25, 6, 1]);
    }
    const dark = U.sstep(0.5, 2.2, G.S);
    c.save();
    c.globalCompositeOperation = 'lighter';
    /* 下向きの光の円すいと、地面の光だまり */
    if (dark > 0.02) {
      for (const lp of lamps) {
        if (lp[3] !== 0 && lp[3] !== 6) continue;
        const crn = lp[5];
        const x = lp[0], y = lp[1], z = lp[2];
        let gy = CR.QY;
        if (z > S.Z1 + S.oz && z < S.Z2 + S.oz && x > S.XB + S.ox + 10 && x < S.XS + S.ox) gy = S.y + S.HATCH + S.TIER * 5;
        else if (z > 0) gy = 0;
        if (!cam.p(x, y, z)) continue;
        const sx = cam.sx, sy = cam.sy, kk = cam.k(cam.sz);
        if (!cam.p(x, gy, z)) continue;
        const gx = cam.sx, gyS = cam.sy, kg = cam.k(cam.sz);
        const hl = crn ? 1 + crn.hl * 1.2 : 1;
        const a = (lp[3] === 6 ? 0.19 : 0.135) * dark * hl;
        const wb = (lp[3] === 6 ? 30 : 10) * kg;
        c.globalAlpha = Math.min(1, a);
        c.drawImage(cone, sx - wb * 0.5 + (gx - sx) * 0, sy, wb, Math.max(4, gyS - sy));
        /* 光だまり */
        c.globalAlpha = Math.min(1, a * 1.6);
        const pw = wb * 1.3;
        c.drawImage(glowY, gx - pw * 0.5, gyS - pw * 0.16, pw, pw * 0.32);
        void kk;
      }
    }
    /* 光源そのもの */
    for (const lp of lamps) {
      if (lp[3] === 6 || !cam.p(lp[0], lp[1], lp[2])) continue;
      const kk = cam.k(cam.sz);
      const crn = lp[5];
      const hl = crn ? crn.hl : 0;
      let img = glowW, size = 2.8, a = 0.9;
      if (lp[3] === 1) { img = glowR; size = 3.6; a = 0.65 + 0.35 * dark; }
      else if (lp[3] === 2) { img = glowY; size = 1.6; a = 0.8; }
      else if (lp[3] === 3) { img = glowY; size = 2.4; a = 0.8; }
      else if (lp[3] === 4) { img = glowW; size = 3.4; a = 0.9; }
      const sz = Math.max(4, kk * size * lp[4] * (1 + hl * 0.8)) * (0.7 + 0.3 * dark);
      c.globalAlpha = Math.min(1, a * lampK * (1 + hl * 0.5) * (lp[3] === 2 ? 0.5 + 0.5 * Math.sin(t * 3 + lp[0]) * hl + 0.5 : 1));
      c.drawImage(img, cam.sx - sz / 2, cam.sy - sz / 2, sz, sz);
    }
    /* 水に映る明かり（手前の水面に、ゆらゆらした縦の光） */
    if (dark > 0.05) {
      for (const lp of lamps) {
        if ((lp[3] === 2 && lp[4] < 0.6) || lp[3] === 4) continue;
        const x = lp[0], y = lp[1], z = lp[2];
        const tt = cam.y / (cam.y + y);
        const px = cam.x + (x - cam.x) * tt, pz = cam.z + (z - cam.z) * tt;
        const onWater = px > port.QX + 1 || (pz > 0.5 && (pz < S.Z1 + S.oz - 0.5 || S.oz > 30 || px < S.XB + S.ox || px > S.XS + S.ox));
        if (!onWater) continue;
        if (!cam.p(x, -y, z)) continue;
        const kk = cam.k(cam.sz);
        const len = Math.max(6, kk * Math.min(20, y * 0.35));
        const img = lp[3] === 1 ? glowR : glowY;
        const wide = lp[3] === 6 ? 2.2 : 1;
        c.globalAlpha = Math.min(1, 0.32 * dark * lampK * (lp[3] === 6 ? 1.6 : 1));
        const n = kk > 8 ? 3 : kk > 3 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const yy = cam.sy - len * 0.5 + i * len / n;
          const wob = Math.sin(t * 2.2 + i * 1.7 + x) * kk * 0.5;
          const w = Math.max(3, kk * 1.6 * wide);
          c.drawImage(img, cam.sx - w / 2 + wob, yy, w, Math.max(2, len * 1.2 / n));
        }
      }
    }
    c.restore();
    c.globalAlpha = 1;
    void glowG;
  }

  /* ---------- 合図・UI（文字なし） ---------- */
  function ring(x, y, r, a, lw) {
    ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  function replayRect() { const s = Math.min(V.W, V.H) * 0.1; return { x: V.W - s - 22, y: V.H - s - 22, s }; }
  let lastHint = null;
  function drawUI(c, t) {
    /* 合図（文字なし）：tap＝輪と指、hold＝指で押しつづける、rub＝指でこする */
    const hp = G.hintP || lastHint;
    if (G.hintP) lastHint = G.hintP;
    if (G.hint > 0.01 && hp && cam.p(hp.x, hp.y, hp.z)) {
      const x = cam.sx, y = cam.sy, R = Math.max(34, Math.min(V.W, V.H) * 0.07);
      let fx = x + R * 0.55, fy = y + R * 0.5;
      if (hp.kind === 'hold') {
        const u = (t * 0.6) % 1;
        ring(x, y, R * 0.9, 0.5 * G.hint, 4);
        ctx.strokeStyle = 'rgba(150,255,170,' + (0.9 * G.hint).toFixed(3) + ')'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(x, y, R * 0.9, -Math.PI / 2, -Math.PI / 2 + U.TAU * u); ctx.stroke();
        fy += Math.min(1, u * 4) * 6;
      } else if (hp.kind === 'rub') {
        fx += Math.sin(t * 7) * R * 0.6;
        for (let i = 0; i < 2; i++) { const u = ((t * 0.8 + i * 0.5) % 1); ring(x, y, R * (0.7 + u * 0.8), 0.5 * (1 - u) * G.hint, 3); }
      } else {
        for (let i = 0; i < 2; i++) {
          const u = ((t * 0.8 + i * 0.5) % 1);
          ring(x, y, R * (0.7 + u * 0.8), 0.7 * (1 - u) * G.hint, 4);
        }
        fy += Math.sin(t * 5) * 6;
      }
      c.save(); c.globalAlpha = G.hint;
      c.translate(fx, fy); c.rotate(-0.5);
      c.fillStyle = 'rgba(255,255,255,0.95)'; c.strokeStyle = 'rgba(60,60,70,0.6)'; c.lineWidth = 2;
      c.beginPath(); U.rrect(c, -R * 0.13, -R * 0.75, R * 0.26, R * 0.8, R * 0.13); c.fill(); c.stroke();
      c.beginPath(); U.rrect(c, -R * 0.34, -R * 0.15, R * 0.68, R * 0.6, R * 0.22); c.fill(); c.stroke();
      c.restore();
    }
    /* さわったところの小さな輪 */
    for (const q of G.rings) { const k = q.t / 0.9; ring(q.x, q.y, 14 + 46 * U.easeOut(k), 0.45 * (1 - k), 2.5); }
    /* 見つけたスタンプ（新しいもの）と、余韻のときのスタンプ帳 */
    FX.drawNewStamps(c);
    if (G.phase === 'after') FX.drawBoard(c, U.sat((G.t - G.tHorn - 28) / 2));
    /* もう一度（矢印の輪） */
    const a = G.replay.a;
    if (a > 0.01) {
      const r = replayRect(), cx = r.x + r.s / 2, cy = r.y + r.s / 2, R = r.s / 2;
      c.save(); c.globalAlpha = a * 0.9;
      c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(cx, cy, R, 0, U.TAU); c.fill();
      c.strokeStyle = 'rgba(60,80,130,0.95)'; c.lineWidth = R * 0.16; c.lineCap = 'round';
      c.beginPath(); c.arc(cx, cy, R * 0.5, -Math.PI * 0.35, Math.PI * 1.3); c.stroke();
      const ax = cx + Math.cos(-Math.PI * 0.35) * R * 0.5, ay = cy + Math.sin(-Math.PI * 0.35) * R * 0.5;
      c.fillStyle = 'rgba(60,80,130,0.95)';
      c.beginPath(); c.moveTo(ax + R * 0.22, ay - R * 0.02); c.lineTo(ax - R * 0.12, ay - R * 0.2); c.lineTo(ax - R * 0.02, ay + R * 0.2); c.fill();
      c.restore();
    }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  /* 押した・動かした・離したをそのまま渡す（長押し・なぞる・連打を区別するのはゲームの側） */
  const downs = {};
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    GC.audio.unlock();
    const p = pos(e);
    if (G.replay.a > 0.5) {
      const r = replayRect();
      if (Math.hypot(p.x - (r.x + r.s / 2), p.y - (r.y + r.s / 2)) < r.s * 0.75) { if (!G.fadeOut) { G.fadeOut = true; GC.audio.tap(); } return; }
    }
    downs[e.pointerId] = p;
    G.press(p.x, p.y, e.pointerId);
  }, { passive: false });
  canvas.addEventListener('pointermove', (e) => {
    if (!downs[e.pointerId]) return;
    const p = pos(e);
    G.drag(p.x, p.y, e.pointerId);
  });
  function release(e) {
    if (!downs[e.pointerId]) return;
    const p = pos(e);
    delete downs[e.pointerId];
    G.release(p.x, p.y, e.pointerId);
  }
  canvas.addEventListener('pointerup', (e) => { GC.audio.unlock(); release(e); });
  canvas.addEventListener('pointercancel', release);
  document.addEventListener('touchend', () => GC.audio.unlock(), { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach((n) => document.addEventListener(n, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }));

  /* ---------- 画面サイズ ---------- */
  let resizeT = 0;
  g.addEventListener('resize', () => { resizeT = 0.25; });
  document.addEventListener('visibilitychange', () => { GC.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  const ft = []; let lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; resize(); }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    const a = ft.slice().sort((x, y) => x - y), n = a.length - 8;
    let avg = 0;
    for (let i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.45) { ceil = V.quality * 0.95; setQuality(V.quality * 0.82); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.12));
    else lastAdapt = now;
  }

  /* 確認用：子どもが適当にさわり続ける */
  let atT = 0;
  function autoTap(dt) {
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.4 : 1.2;
    const x = Math.random() * V.W, y = Math.random() * V.H;
    G.press(x, y, 99); G.release(x, y, 99);
  }

  /* 確認用：?skip=秒 でその時刻まで進める */
  const skip = parseFloat(GC.param('skip', '0')) || 0;
  if (skip > 0) for (let s = 0; s < skip * 30; s++) { if (autotap) autoTap(1 / 30); G.update(1 / 30); }

  /* 確認用：?pause=1 で時間を止める（外から GC.step で進める） */
  const paused = GC.param('pause', '') === '1';
  let last = 0;
  GC.stats = { upd: 0, ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) resize(); }
    const t0 = g.performance.now();
    const steps = speed > 1 ? Math.round(speed) : 1;
    if (!paused) for (let s = 0; s < steps; s++) { if (autotap) autoTap(dt); G.update(dt); }
    const t1 = g.performance.now();
    render();
    const t2 = g.performance.now();
    const st = GC.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  GC.render = render;
  GC.step = function (sec, dt) { dt = dt || 1 / 30; for (let t = 0; t < sec; t += dt) { if (autotap) autoTap(dt); G.update(dt); } render(); };
})(window);
