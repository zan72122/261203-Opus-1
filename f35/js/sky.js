/* ガントリークレーン — 時刻（夕方→たそがれ）の色・空・太陽・雲・遠くの景色・水面 */
(function (g) {
  'use strict';
  const GC = g.GC, U = GC.U, cam = GC.cam, L = GC.light, V = GC.view;
  const H = U.hex;
  const DEG = U.DEG;

  /* ---------- 時刻 S のキーフレーム ---------- */
  /* S=0 はじめ（太陽 高さ6°）、S=1 汽笛（太陽が水平線にふれる）、S=2 日の入りのあと、S=2.6 たそがれ */
  const KS = [0, 0.5, 1, 1.5, 2, 2.6, 3.2];
  const K = (arr) => arr.map((v, i) => [KS[i], typeof v === 'string' ? H(v) : v]);
  const PAL = {
    zen: K(['#4a70a6', '#456aa0', '#3e5f98', '#34508a', '#2b3f78', '#1c2a5a', '#111a3c']),
    up: K(['#9aa6c4', '#a3a2be', '#a897b4', '#9b86ac', '#7c6a9c', '#4c4880', '#2a2c5a']),
    low: K(['#f0bc8c', '#f2ad7e', '#f29c6e', '#ea8a68', '#da7268', '#a65b6e', '#5a3f62']),
    hor: K(['#ffcf8e', '#ffc07c', '#ffac6a', '#ff985a', '#f68054', '#c9624f', '#78485a']),
    glow: K(['#fff2c8', '#ffe2a4', '#ffc275', '#ff9c4c', '#f27c42', '#c45c3c', '#7a3a3a']),
    disc: K(['#fff8e2', '#fff0c6', '#ffdc98', '#ffb46a', '#ff9a5a', '#ff8a50', '#ff8a50']),
    sunEl: K([4.6, 2.6, 0.45, -1.6, -4.2, -7, -10]),
    sunI: K([1.0, 0.95, 0.78, 0.2, 0, 0, 0]),
    sunC: K(['#ffd8a6', '#ffc890', '#ffac70', '#ff9058', '#ff8050', '#ff8050', '#ff8050']),
    top: K(['#a2b0d4', '#a0aad0', '#9c9ec6', '#8a8ab6', '#6c6c9c', '#43497a', '#272d55']),
    horL: K(['#e8b090', '#eaa682', '#ea9676', '#d88272', '#b06a6e', '#6c4e68', '#3a3450']),
    bot: K(['#5a4a48', '#584646', '#544040', '#4a3a40', '#3a3040', '#262236', '#16162a']),
    wNear: K(['#2f4a64', '#2d465f', '#2b3f5a', '#283954', '#22304c', '#18223c', '#0f162a']),
    fogD: K([950, 900, 850, 800, 760, 720, 680])
  };
  const SKY = GC.sky = { S: 0, pal: {}, night: 0, lamp: 0, sunEl: 0, sunAz: 31 * DEG, sunDir: [0, 0, 0], hy: 0 };

  SKY.setTod = function (S) {
    SKY.S = S;
    const p = SKY.pal;
    for (const k in PAL) p[k] = U.keys(PAL[k], S);
    SKY.sunEl = p.sunEl * DEG;
    /* 太陽はしずみながら少し右へ */
    const az = SKY.sunAz + (S * 0.6) * DEG;
    cam.dirAE(az, SKY.sunEl, SKY.sunDir);
    /* 光：陰影用の太陽の向きは、見える太陽より少しこちら側から（夕日の横からの光） */
    const lAz = az + 6 * DEG, lEl = Math.max(SKY.sunEl, 2 * DEG) + 3 * DEG;
    cam.dirAE(lAz, lEl, L.S);
    const I = p.sunI;
    L.sun = U.mul(p.sunC, 0.95 * I);
    L.top = U.mul(p.top, 0.68);
    L.hor = U.mul(p.horL, 0.78);
    L.bot = U.mul(p.bot, 0.7);
    L.fog = U.mix(p.low, p.hor, 0.55);
    L.fogD = p.fogD;
    SKY.night = U.sstep(1.1, 2.6, S);
    SKY.lamp = U.sstep(0.15, 1.7, S);
    L.night = SKY.night; L.lamp = SKY.lamp;
    L.update();
  };

  /* ---------- 画面の高さと仰角 ---------- */
  let hfx = -1, hfz = 0;
  function elevY(e) {
    cam.pdir(hfx * Math.cos(e), Math.sin(e), hfz * Math.cos(e));
    return cam.sy;
  }
  SKY.elevY = elevY;
  /* 方位 az・仰角 el → 画面 */
  const DIR = [0, 0, 0];
  function ae(az, el) {
    cam.dirAE(az, el, DIR);
    return cam.pdir(DIR[0], DIR[1], DIR[2]);
  }
  SKY.ae = ae;

  /* ---------- 雲（低い太陽に下から照らされる、横に長い雲） ---------- */
  const clouds = [];
  function makeClouds() {
    const r = U.rng(7);
    clouds.length = 0;
    /* [方位の中心°, 仰角°, はば°, 厚み°, 数] */
    const banks = [
      [-38, 11, 40, 1.4, 14], [8, 17, 46, 1.8, 16], [44, 9, 34, 1.2, 12], [-6, 26, 36, 2.2, 12],
      [30, 4.2, 28, 0.6, 12], [-55, 5, 22, 0.7, 9], [60, 21, 30, 1.6, 10], [70, 6, 20, 0.6, 8]
    ];
    for (const b of banks) {
      const puffs = [];
      for (let i = 0; i < b[4]; i++) {
        const u = (i + r() * 0.6) / b[4] - 0.5;
        puffs.push({
          az: (b[0] + u * b[2]) * DEG, el: (b[1] + (r() - 0.5) * b[3] * 1.2) * DEG,
          w: (b[2] / b[4]) * (1.1 + r() * 1.4) * DEG, h: b[3] * (0.35 + r() * 0.5) * DEG
        });
      }
      clouds.push({ el: b[1] * DEG, puffs });
    }
  }

  /* ふちのやわらかい楕円 */
  function softPuff(c, x, y, w, h, col, a) {
    c.save();
    c.translate(x, y); c.scale(1, h / w);
    const gr = c.createRadialGradient(0, 0, 0, 0, 0, w);
    gr.addColorStop(0, U.css(col, a)); gr.addColorStop(0.55, U.css(col, a * 0.75)); gr.addColorStop(1, U.css(col, 0));
    c.fillStyle = gr; c.fillRect(-w, -w, w * 2, w * 2);
    c.restore();
  }
  /* ---------- 空のキャンバス（半分の解像度で作って引きのばす） ---------- */
  let skyCv = null, skyKey = '', skyQ = 0.5;
  function buildSky() {
    const W = V.W, Hh = V.H, q = skyQ;
    const w = Math.max(2, Math.round(W * q)), h = Math.max(2, Math.round(Hh * q));
    if (!skyCv || skyCv.width !== w || skyCv.height !== h) skyCv = U.canvas(w, h);
    const c = skyCv.getContext('2d');
    c.setTransform(q, 0, 0, q, 0, 0);
    const p = SKY.pal;
    const hy = SKY.hy;
    const y20 = elevY(20 * DEG), y6 = elevY(6 * DEG), y45 = elevY(50 * DEG);
    const gr = c.createLinearGradient(0, Math.min(y45, 0), 0, hy);
    const span = hy - Math.min(y45, 0);
    const at = (y) => U.clamp((y - Math.min(y45, 0)) / span, 0, 1);
    gr.addColorStop(0, U.css(p.zen));
    gr.addColorStop(at(y20), U.css(p.up));
    gr.addColorStop(at(y6), U.css(p.low));
    gr.addColorStop(1, U.css(p.hor));
    c.fillStyle = gr; c.fillRect(0, 0, W, hy + 2);
    /* 太陽のまわりの光（横に広い） */
    cam.pdir(SKY.sunDir[0], SKY.sunDir[1], SKY.sunDir[2]);
    const sx = cam.sx, sy = cam.sy;
    const R = W * 0.75;
    c.save();
    c.translate(sx, Math.min(sy, hy)); c.scale(1, 0.42);
    const gg = c.createRadialGradient(0, 0, 0, 0, 0, R);
    const ga = 0.85 * (1 - 0.55 * U.sstep(1.5, 3, SKY.S));
    gg.addColorStop(0, U.css(p.glow, ga));
    gg.addColorStop(0.25, U.css(p.glow, ga * 0.45));
    gg.addColorStop(0.6, U.css(p.hor, ga * 0.15));
    gg.addColorStop(1, U.css(p.hor, 0));
    c.fillStyle = gg; c.fillRect(-R, -R, R * 2, R * 2);
    c.restore();
    /* 太陽 */
    if (SKY.sunEl > -1.2 * DEG) {
      const sr = cam.f * Math.tan(0.27 * DEG) * 1.8;
      const g2 = c.createRadialGradient(sx, sy, 0, sx, sy, sr * 7);
      g2.addColorStop(0, U.css(p.disc, 0.95));
      g2.addColorStop(0.18, U.css(p.glow, 0.55));
      g2.addColorStop(1, U.css(p.glow, 0));
      c.fillStyle = g2; c.fillRect(sx - sr * 7, sy - sr * 7, sr * 14, sr * 14);
      /* 水平線の近くでは少しつぶれる */
      const flat = 1 - 0.18 * U.sstep(3, 0, SKY.sunEl / DEG);
      c.save();
      c.beginPath(); c.rect(0, 0, W, hy); c.clip();
      c.fillStyle = U.css(p.disc);
      c.beginPath(); c.ellipse(sx, sy, sr, sr * flat, 0, 0, U.TAU); c.fill();
      c.restore();
    }
    /* 雲 */
    const sunI = U.sat(1 - SKY.S / 2.9);
    for (const cl of clouds) {
      for (const pf of cl.puffs) {
        if (!ae(pf.az, pf.el)) continue;
        const x = cam.sx, y = cam.sy;
        if (y > hy) continue;
        const w = cam.f * Math.tan(pf.w), h = Math.max(1.5, cam.f * Math.tan(pf.h));
        /* 太陽に近い雲ほど明るい */
        const dx = Math.cos(pf.az - SKY.sunAz);
        const near = U.sat((dx - 0.6) / 0.4);
        const hi = U.sat(pf.el / (28 * DEG));
        /* 日の入りのあとは、高い雲ほど長く夕焼けに染まる */
        const lit = U.sat(sunI * (0.65 + 0.35 * near) + hi * 0.5 * U.sstep(0.8, 2.0, SKY.S) * (1 - U.sstep(2.3, 3.1, SKY.S)));
        const base = U.mix(U.mix(p.up, p.zen, 0.3), [128, 112, 138], 0.3);
        const litC = U.mix(U.mix(p.hor, p.glow, near * 0.7), [255, 160, 150], 0.35 * U.sstep(1.0, 2.2, SKY.S));
        softPuff(c, x, y, w, h, U.mix(base, litC, lit * 0.35), 0.5);
        softPuff(c, x + w * 0.04, y + h * 0.4, w * 0.85, h * 0.5, U.mix(base, litC, 0.3 + lit * 0.7), 0.55 * (0.35 + lit * 0.65));
      }
    }
    /* 星（たそがれ） */
    if (SKY.night > 0.4) {
      const r = U.rng(3);
      c.fillStyle = 'rgba(255,250,235,' + (0.7 * U.sstep(0.4, 1, SKY.night)).toFixed(3) + ')';
      for (let i = 0; i < 40; i++) {
        const x = r() * W, y = r() * (elevY(14 * DEG));
        const s = 0.6 + r() * 1.1;
        c.fillRect(x, y, s, s);
      }
    }
  }

  /* ---------- 遠くの景色（陸・町・山・向こう岸のクレーン・橋） ---------- */
  const far = { hills: [], hills2: [], city: [], cranes: [], bridge: null, lights: [] };
  function makeFar() {
    const r = U.rng(11);
    /* 山（遠い・うすい）：方位 -80°〜+20° */
    far.hills2 = [];
    for (let a = -55; a <= 25; a += 2.5) {
      const e = 0.55 + 0.9 * (0.5 + 0.5 * Math.sin(a * 0.09 + 1.3)) * (0.6 + 0.4 * Math.sin(a * 0.23)) + r() * 0.15;
      far.hills2.push([a * DEG, Math.max(0.2, e) * DEG]);
    }
    /* 近い丘：-55°〜-8° */
    far.hills = [];
    for (let a = -55; a <= -6; a += 1.5) {
      const e = 0.32 + 0.35 * (0.5 + 0.5 * Math.sin(a * 0.15 + 0.4)) + r() * 0.06;
      far.hills.push([a * DEG, e * DEG]);
    }
    /* 町のビル：-70°〜-4° */
    far.city = [];
    for (let a = -52; a < -3;) {
      const w = (0.3 + r() * 0.9);
      const tall = r() < 0.12;
      const h = (tall ? 0.55 + r() * 0.5 : 0.12 + r() * 0.3) * (1 - 0.4 * U.sstep(-20, -4, a));
      far.city.push([a * DEG, (a + w) * DEG, h * DEG, r()]);
      a += w + r() * 0.25;
    }
    /* 向こう岸のふ頭のクレーン（ブームを上げている） 方位 4°〜22° */
    far.cranes = [];
    for (let i = 0; i < 7; i++) far.cranes.push([(5 + i * 2.4 + r() * 0.6) * DEG, 0.7 + r() * 0.15, r() < 0.5]);
    /* 遠くの橋：方位 40°〜82° */
    far.bridge = { a0: 38 * DEG, a1: 66 * DEG, deck: 0.55 * DEG, t1: 46 * DEG, t2: 58 * DEG, th: 2.3 * DEG };
    /* 町の明かり */
    far.lights = [];
    for (let i = 0; i < 260; i++) {
      const a = (-52 + r() * 48) * DEG, e = (0.03 + r() * 0.42) * DEG;
      far.lights.push([a, e, r()]);
    }
  }
  /* 稜線（方位・仰角の点の列）を水平線までの面にする */
  function ridge(c, pts, hy) {
    c.beginPath();
    let first = true, lx = 0;
    for (const pt of pts) {
      if (!ae(pt[0], pt[1])) continue;
      if (first) { c.moveTo(cam.sx, hy + 1); first = false; }
      c.lineTo(cam.sx, cam.sy); lx = cam.sx;
    }
    c.lineTo(lx, hy + 1); c.closePath();
  }
  /* 遠景は水平線のまわりの細い帯だけ（画面と同じ解像度） */
  let farCv = null, farY0 = 0;
  function buildFar() {
    const W = V.W, q = V.dpr, hy = SKY.hy;
    let top = hy;
    for (let a = -70; a <= 80; a += 5) if (ae(a * DEG, 2.8 * DEG)) top = Math.min(top, cam.sy);
    const Y0 = Math.max(0, Math.floor((top - 3) * q)), Y1 = Math.min(Math.round(V.H * q), Math.ceil((hy + 3) * q));
    farY0 = Y0;
    if (Y1 - Y0 < 2) { farCv = null; return; }
    const w = Math.max(2, Math.round(W * q)), h = Y1 - Y0;
    if (!farCv || farCv.width !== w || farCv.height !== h) farCv = U.canvas(w, h);
    const c = farCv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
    c.setTransform(q, 0, 0, q, 0, -Y0);
    const p = SKY.pal;
    const hazeC = U.mix(p.hor, p.low, 0.4);
    const silhouette = (k) => U.mix(U.mix([70, 62, 96], [40, 40, 70], SKY.night), hazeC, k);
    /* 遠い山 */
    c.fillStyle = U.css(silhouette(0.72));
    ridge(c, far.hills2, hy); c.fill();
    /* 町 */
    c.fillStyle = U.css(silhouette(0.52));
    c.beginPath();
    for (const b of far.city) {
      ae(b[0], 0); const x0 = cam.sx, y0 = cam.sy;
      ae(b[1], b[2]); const x1 = cam.sx, y1 = cam.sy;
      c.rect(x0, y1, x1 - x0, y0 - y1 + 1);
    }
    c.fill();
    /* 近い丘 */
    c.fillStyle = U.css(silhouette(0.45));
    ridge(c, far.hills, hy); c.fill();
    /* 向こう岸の低い陸（ふ頭） */
    c.fillStyle = U.css(silhouette(0.5));
    c.beginPath();
    ae(3 * DEG, 0); const xa = cam.sx;
    ae(24 * DEG, 0); const xb = cam.sx;
    ae(10 * DEG, 0.12 * DEG); const yb = cam.sy;
    c.rect(xa, yb, xb - xa, hy - yb + 1); c.fill();
    /* 向こう岸のクレーン（小さなシルエット） */
    c.strokeStyle = U.css(silhouette(0.5)); c.fillStyle = c.strokeStyle;
    c.lineWidth = 1;
    for (const cr of far.cranes) {
      ae(cr[0], 0.12 * DEG); const bx = cam.sx, by = cam.sy;
      const s = cam.f * Math.tan(0.0016) * 3.2 * cr[1];
      c.beginPath();
      /* 脚 */
      c.moveTo(bx - s * 0.6, by); c.lineTo(bx - s * 0.6, by - s * 1.6);
      c.moveTo(bx + s * 0.6, by); c.lineTo(bx + s * 0.6, by - s * 1.6);
      c.moveTo(bx - s * 1.2, by - s * 1.6); c.lineTo(bx + s * 1.4, by - s * 1.6);
      /* 上げたブーム */
      if (cr[2]) { c.moveTo(bx + s * 0.6, by - s * 1.6); c.lineTo(bx + s * 1.1, by - s * 3.3); }
      else { c.moveTo(bx + s * 0.6, by - s * 1.6); c.lineTo(bx + s * 2.6, by - s * 1.6); }
      c.moveTo(bx, by - s * 1.6); c.lineTo(bx + s * 0.2, by - s * 2.5);
      c.stroke();
    }
    /* 橋 */
    const B = far.bridge;
    c.strokeStyle = U.css(silhouette(0.58)); c.lineWidth = 1.6;
    c.beginPath();
    ae(B.a0, 0); c.moveTo(cam.sx, cam.sy);
    ae(B.a0 + 2 * DEG, B.deck); c.lineTo(cam.sx, cam.sy);
    ae(B.a1 - 2 * DEG, B.deck); c.lineTo(cam.sx, cam.sy);
    ae(B.a1, 0); c.lineTo(cam.sx, cam.sy);
    c.stroke();
    c.lineWidth = 0.8;
    for (const ta of [B.t1, B.t2]) {
      ae(ta, 0); const x0 = cam.sx, y0 = cam.sy;
      ae(ta, B.th); const x1 = cam.sx, y1 = cam.sy;
      c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      c.lineWidth = 0.6; c.beginPath();
      for (let k = 1; k <= 7; k++) {
        const yy = y1 + (y0 - y1) * (0.05 + k * 0.04);
        ae(ta - k * 1.0 * DEG, B.deck); c.moveTo(x1, yy); c.lineTo(cam.sx, cam.sy);
        ae(ta + k * 1.0 * DEG, B.deck); c.moveTo(x1, yy); c.lineTo(cam.sx, cam.sy);
      }
      c.stroke();
    }
    /* 町の明かり（たそがれ） */
    const lamp = SKY.lamp;
    if (lamp > 0.05) {
      for (const l of far.lights) {
        if (!ae(l[0], l[1])) continue;
        const warm = l[2] < 0.6;
        c.fillStyle = warm ? 'rgba(255,214,150,' + (lamp * (0.4 + 0.6 * l[2])).toFixed(3) + ')' : 'rgba(225,235,255,' + (lamp * 0.7).toFixed(3) + ')';
        c.fillRect(cam.sx - 0.6, cam.sy - 0.6, 1.3, 1.3);
      }
      /* 橋の明かり */
      c.fillStyle = 'rgba(255,230,170,' + (lamp * 0.9).toFixed(3) + ')';
      for (let a = B.a0 + 2 * DEG; a < B.a1 - 2 * DEG; a += 0.9 * DEG) { ae(a, B.deck); c.fillRect(cam.sx - 0.7, cam.sy - 0.7, 1.4, 1.4); }
    }
  }

  /* ---------- 水面 ---------- */
  const glints = [];
  function makeGlints() {
    const r = U.rng(5);
    glints.length = 0;
    for (let i = 0; i < 150; i++) glints.push({ u: r(), v: Math.pow(r(), 1.7), ph: r() * 10, sp: 0.6 + r() * 1.2, w: 0.5 + r() });
  }
  const ripples = [];
  function makeRipples() {
    const r = U.rng(9);
    ripples.length = 0;
    for (let i = 0; i < 150; i++) ripples.push({ u: r(), v: Math.pow(r(), 1.2), ph: r() * 6, len: 0.5 + r() * 1.0, l: r() < 0.4 });
  }

  SKY.init = function () { makeClouds(); makeFar(); makeGlints(); makeRipples(); };

  /* 毎フレーム：必要なら空と遠景を作りなおす */
  SKY.prepare = function () {
    hfx = cam.fx; hfz = cam.fz; const hl = Math.hypot(hfx, hfz); hfx /= hl; hfz /= hl;
    SKY.hy = elevY(0);
    const key = V.W + 'x' + V.H + ':' + V.dpr.toFixed(3) + ':' + Math.round(SKY.S * 70) + ':' + (V.camVer || 0);
    if (key !== skyKey) { skyKey = key; buildSky(); buildFar(); buildBg(); }
  };
  /* 空・遠景・水の地の色をまとめた背景（画面と同じ解像度で 1:1 に貼る） */
  let bgCv = null;
  function buildBg() {
    const q = V.dpr, w = Math.max(2, Math.round(V.W * q)), h = Math.max(2, Math.round(V.H * q));
    if (!bgCv || bgCv.width !== w || bgCv.height !== h) bgCv = U.canvas(w, h);
    const c = bgCv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    const hy = SKY.hy;
    const ys = U.clamp(Math.ceil((hy + 2) * q), 1, h);
    c.drawImage(skyCv, 0, 0, skyCv.width, Math.min(skyCv.height, ys / q * skyQ), 0, 0, w, ys);
    c.setTransform(q, 0, 0, q, 0, 0);
    waterBase(c);
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (farCv) c.drawImage(farCv, 0, farY0);
  }
  SKY.drawSky = function (ctx) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bgCv, 0, 0);
    ctx.restore();
  };
  SKY.drawFar = function () {};

  /* 水面：遠くは空を映して明るく、手前は暗い。太陽の光の道と、さざなみ */
  function waterBase(ctx) {
    const W = V.W, Hh = V.H, hy = SKY.hy, p = SKY.pal;
    if (hy >= Hh) return;
    const gr = ctx.createLinearGradient(0, hy, 0, Hh);
    const farC = U.mix(p.hor, p.low, 0.5);
    gr.addColorStop(0, U.css(U.mul(farC, 0.92)));
    gr.addColorStop(0.08, U.css(U.mix(U.mul(p.low, 0.8), p.wNear, 0.35)));
    gr.addColorStop(0.35, U.css(U.mix(U.mul(p.up, 0.62), p.wNear, 0.6)));
    gr.addColorStop(1, U.css(p.wNear));
    ctx.fillStyle = gr; ctx.fillRect(0, hy, W, Hh - hy);
    /* 太陽の光の道のぼんやりした帯 */
    cam.pdir(SKY.sunDir[0], Math.max(0.002, SKY.sunDir[1]), SKY.sunDir[2]);
    const sx = cam.sx;
    const gI = U.sat(1 - SKY.S / 1.9) * 0.9 + 0.25 * U.sat(1 - Math.abs(SKY.S - 2) / 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bw = W * 0.06;
    const g3 = ctx.createLinearGradient(sx - bw * 3, 0, sx + bw * 3, 0);
    g3.addColorStop(0, U.css(p.glow, 0)); g3.addColorStop(0.5, U.css(p.glow, 0.28 * gI)); g3.addColorStop(1, U.css(p.glow, 0));
    ctx.fillStyle = g3; ctx.fillRect(sx - bw * 3, hy, bw * 6, (Hh - hy));
    ctx.restore();
  }
  /* 水面のきらきら（毎フレーム） */
  SKY.drawWater = function (ctx, t) {
    const W = V.W, Hh = V.H, hy = SKY.hy, p = SKY.pal;
    if (hy >= Hh) return;
    cam.pdir(SKY.sunDir[0], Math.max(0.002, SKY.sunDir[1]), SKY.sunDir[2]);
    const sx = cam.sx;
    const gI = U.sat(1 - SKY.S / 1.9) * 0.9 + 0.25 * U.sat(1 - Math.abs(SKY.S - 2) / 1);
    if (gI < 0.03) return;
    const gc = U.mix(p.glow, p.disc, 0.5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bw = W * 0.06;
    /* きらきら */
    ctx.fillStyle = U.css(gc, 1);
    for (const gl of glints) {
      const v = gl.v; /* 0=水平線 */
      const y = hy + 1 + v * (Hh - hy) * 0.95;
      const spread = (bw * 0.5 + v * W * 0.22);
      const x = sx + (gl.u - 0.5) * 2 * spread * (0.6 + 0.4 * Math.sin(gl.ph + t * 0.3));
      const a = gI * (0.5 + 0.5 * Math.sin(gl.ph * 3 + t * gl.sp * 3)) * (1 - Math.abs(gl.u - 0.5) * 1.6);
      if (a < 0.03) continue;
      ctx.globalAlpha = Math.min(1, a);
      const lw = (2 + v * 30) * gl.w, lh = Math.max(0.8, 0.6 + v * 3);
      ctx.fillRect(x - lw * 0.5, y, lw, lh);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  };
  /* さざなみ（少し明るい線・暗い線）：映りこみの上に重ねる */
  SKY.drawRipples = function (ctx, t) {
    const W = V.W, Hh = V.H, hy = SKY.hy;
    for (const rp of ripples) {
      const v = rp.v;
      const y = hy + 2 + v * (Hh - hy);
      const x = ((rp.u + t * 0.004 * (rp.l ? 1 : -1)) % 1 + 1) % 1 * W;
      const len = (8 + v * 90) * rp.len;
      ctx.fillStyle = rp.l ? 'rgba(255,220,200,' + (0.05 + 0.05 * Math.sin(rp.ph + t)).toFixed(3) + ')' : 'rgba(14,18,44,' + (0.16 + 0.06 * Math.sin(rp.ph + t)).toFixed(3) + ')';
      ctx.fillRect(x - len * 0.5, y, len, Math.max(0.8, v * 3.2));
    }
  };
})(window);
