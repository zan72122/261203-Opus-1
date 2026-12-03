/* 観覧車 — 空（夕焼け → 夜）・雲・月・星・遠くの山と街 */
(function (g) {
  'use strict';
  const KR = g.KR, U = KR.U, V = KR.view, cam = KR.cam;
  const SK = KR.sky = {};

  /* 太陽：左うしろ、地平線のすぐ上 → 沈む */
  const SUN_AZ = -1.72;
  const sunDir = { x: 0, y: 0, z: 0 };
  function setSun(S) {
    const el = U.lerp(0.055, -0.27, U.clamp(S, 0, 1));
    sunDir.x = Math.sin(SUN_AZ) * Math.cos(el); sunDir.z = Math.cos(SUN_AZ) * Math.cos(el); sunDir.y = Math.sin(el);
  }
  SK.sunDir = sunDir;

  /* 色のキーフレーム（S：0 夕日・0.3 日の入り・0.55 夕焼けの残り・0.75 青い時間・1 夜） */
  const ZEN = [[0, [54, 96, 174]], [0.3, [56, 80, 156]], [0.55, [40, 58, 124]], [0.75, [21, 32, 82]], [1, [7, 12, 36]]];
  const HOR_A = [[0, [246, 190, 164]], [0.3, [222, 160, 170]], [0.55, [128, 112, 160]], [0.75, [54, 62, 112]], [1, [20, 27, 62]]];
  const HOR_S = [[0, [255, 172, 92]], [0.3, [255, 140, 76]], [0.55, [222, 104, 84]], [0.75, [104, 66, 96]], [1, [30, 30, 64]]];
  const GLOW = [[0, [255, 214, 150]], [0.3, [255, 140, 70]], [0.55, [210, 80, 60]], [0.75, [90, 40, 70]], [1, [0, 0, 0]]];
  const GLOWK = [[0, 0.95], [0.3, 0.7], [0.55, 0.35], [0.75, 0.12], [1, 0]];
  const CL_LIT = [[0, [255, 206, 150]], [0.3, [255, 160, 120]], [0.55, [232, 118, 138]], [0.75, [96, 74, 112]], [1, [36, 34, 54]]];
  const CL_SH = [[0, [178, 146, 168]], [0.3, [156, 116, 150]], [0.55, [106, 84, 124]], [0.75, [44, 46, 78]], [1, [14, 17, 34]]];
  /* 夜の街あかり（地平線ちかくをうすく橙に） */
  const CITY = [255, 150, 90];

  SK.palette = function (S) {
    return {
      S: S, zen: U.keys(ZEN, S), horA: U.keys(HOR_A, S), horS: U.keys(HOR_S, S), glow: U.keys(GLOW, S), glowK: U.keyv(GLOWK, S),
      clLit: U.keys(CL_LIT, S), clSh: U.keys(CL_SH, S)
    };
  };

  /* ---------- 低解像度の空（1画素 = STEP px） ---------- */
  const STEP = 4, EXTRA = 64;
  let gw = 0, gh = 0, can = null, cx2 = null, img = null;
  let dirX, dirY, dirZ, sideA, vigA, dens = null, dw = 0;
  let lastS = -1, lastDrift = -9, lastT = -9;
  SK.drift = 0;

  let lastW = 0, lastH = 0;
  SK.resize = function () {
    /* 画面の大きさが同じなら（解像度だけ変わったとき）空と雲の下ごしらえはそのまま */
    if (V.W === lastW && V.H === lastH && dens) { lastS = -1; SK.buildFar(); return; }
    lastW = V.W; lastH = V.H;
    gw = Math.ceil(V.W / STEP) + 1; gh = Math.ceil(V.H / STEP) + 1;
    can = U.canvas(gw, gh); cx2 = can.getContext('2d'); img = cx2.createImageData(gw, gh);
    dirX = new Float32Array(gw * gh); dirY = new Float32Array(gw * gh); dirZ = new Float32Array(gw * gh); sideA = new Float32Array(gw * gh); vigA = new Float32Array(gw * gh);
    const r = {}, sAz = { x: Math.sin(SUN_AZ), z: Math.cos(SUN_AZ) };
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      cam.ray(i * STEP, j * STEP, r);
      const k = j * gw + i;
      dirX[k] = r.x; dirY[k] = r.y; dirZ[k] = r.z;
      const hl = Math.hypot(r.x, r.z) || 1;
      sideA[k] = ((r.x * sAz.x + r.z * sAz.z) / hl + 1) * 0.5;
      /* 画面のすみを少し暗く（周辺減光） */
      const vx = (i * STEP / V.W - 0.55) / 0.75, vy = (j * STEP / V.H - 0.45) / 0.8;
      vigA[k] = 1 - 0.3 * U.sstep(0.45, 1.05, Math.sqrt(vx * vx + vy * vy));
    }
    makeClouds();
    makeStars();
    lastS = -1;
    SK.buildFar();
  };

  /* 雲：雲の面（高さ1として）に投影した位置のノイズ。横に少し流れる分、幅を広くとる */
  function makeClouds() {
    dw = gw + EXTRA;
    dens = new Float32Array(dw * gh);
    const r = {};
    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < dw; i++) {
        cam.ray((i - EXTRA) * STEP, j * STEP, r);
        if (r.y < 0.012) { dens[j * dw + i] = 0; continue; }
        const t = 1 / r.y, px = r.x * t, pz = r.z * t;
        /* 高層の雲のすじ（横に長い）と、まとまり */
        const big = U.fbm(px * 0.16 + 3.1, pz * 0.11 + 7.7, 3);
        const n = U.fbm(px * 0.55 + 11.3, pz * 0.9 + 2.4, 5);
        let d = U.sstep(0.47, 0.72, n * 0.75 + big * 0.45 - 0.08);
        d *= U.sstep(0.012, 0.09, r.y) * (1 - 0.55 * U.sstep(0.5, 0.95, r.y));
        dens[j * dw + i] = d;
      }
    }
  }
  function cloudAt(i, j) {
    /* drift ぶん右へ流れる（左から来る） */
    const x = i + EXTRA - SK.drift;
    const x0 = Math.floor(x), fx = x - x0;
    if (x0 < 0 || x0 + 1 >= dw) return 0;
    const k = j * dw + x0;
    return dens[k] * (1 - fx) + dens[k + 1] * fx;
  }

  SK.update = function (S, t, force, wt) {
    /* 雲は「流れる時計」wt で動く（逆まわりの時間には戻っていく） */
    SK.drift = U.clamp((wt === undefined ? t : wt) * 0.11, 0, EXTRA - 2);
    if (!force && Math.abs(S - lastS) < 0.002 && Math.abs(SK.drift - lastDrift) < 0.35) return false;
    if (!force && t - lastT < 0.1) return false;
    lastS = S; lastDrift = SK.drift; lastT = t;
    setSun(S);
    const P = SK.pal = SK.palette(S), d = img.data;
    const zen = P.zen, hA = P.horA, hS = P.horS, gl = P.glow, gk = P.glowK, cl = P.clLit, cs = P.clSh;
    const city = U.sstep(0.45, 1, S) * 0.28;
    const venus = U.sstep(0.05, 0.3, S) * (1 - U.sstep(0.5, 0.75, S));
    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < gw; i++) {
        const k = j * gw + i;
        const dy = dirY[k], e = dy > 0 ? dy : 0;
        const sa = sideA[k], ss = sa * sa;
        const h = Math.exp(-e * 2.9);
        let r = zen[0] + ((hA[0] + (hS[0] - hA[0]) * ss) - zen[0]) * h;
        let gg = zen[1] + ((hA[1] + (hS[1] - hA[1]) * ss) - zen[1]) * h;
        let b = zen[2] + ((hA[2] + (hS[2] - hA[2]) * ss) - zen[2]) * h;
        /* 太陽のまわりの光 */
        const cg = dirX[k] * sunDir.x + dy * sunDir.y + dirZ[k] * sunDir.z;
        const glw = (Math.exp((cg - 1) * 2.2) * 0.75 + Math.exp((cg - 1) * 10) * 0.6) * gk * (0.35 + 0.65 * Math.exp(-e * 6));
        r += gl[0] * glw; gg += gl[1] * glw; b += gl[2] * glw;
        /* 反対側の地平線のうえのピンクの帯（ビーナスの帯） */
        if (venus > 0) {
          const vb = venus * (1 - sa) * Math.exp(-Math.pow((e - 0.07) / 0.06, 2)) * 0.35;
          r += (236 - r) * vb; gg += (160 - gg) * vb; b += (178 - b) * vb;
        }
        /* 夜の街あかり */
        if (city > 0) {
          const cb = city * Math.exp(-e * 14);
          r += (CITY[0] - r) * cb * 0.5; gg += (CITY[1] - gg) * cb * 0.4; b += (CITY[2] - b) * cb * 0.25;
        }
        /* 雲 */
        const cd = cloudAt(i, j);
        if (cd > 0.003) {
          const lt = U.clamp(0.25 + 0.75 * sa + glw * 0.6, 0, 1.25);
          let cr = cs[0] + (cl[0] - cs[0]) * lt, cgc = cs[1] + (cl[1] - cs[1]) * lt, cb2 = cs[2] + (cl[2] - cs[2]) * lt;
          /* 夜は街あかりで雲の底がうすく照らされる */
          if (city > 0) { const u = city * 0.9; cr += 60 * u; cgc += 34 * u; cb2 += 20 * u; }
          const a = cd * 0.92;
          r += (cr - r) * a; gg += (cgc - gg) * a; b += (cb2 - b) * a;
        }
        const o = k * 4, vg = vigA[k];
        d[o] = r * vg; d[o + 1] = gg * vg; d[o + 2] = b * vg; d[o + 3] = 255;
      }
    }
    cx2.putImageData(img, 0, 0);
    /* 星の見え方（雲のうしろは見えない） */
    for (const st of stars) {
      const i = Math.round(st.x / STEP), j = Math.round(st.y / STEP);
      st.occ = (i >= 0 && i < gw && j >= 0 && j < gh) ? 1 - U.clamp(cloudAt(i, j) * 1.6, 0, 1) : 0;
    }
    return true;
  };

  /* yMax より下（池）は描かない */
  SK.draw = function (ctx, yMax) {
    const rows = Math.min(gh, Math.ceil(yMax / STEP) + 2);
    ctx.drawImage(can, 0, 0, gw, rows, 0, 0, gw * STEP, rows * STEP);
  };

  /* ---------- 星 ---------- */
  let stars = [];
  function makeStars() {
    stars = [];
    const rnd = U.rng(77), o = {};
    for (let n = 0; n < 260; n++) {
      const az = (rnd() - 0.5) * 2.2, el = Math.asin(0.04 + rnd() * 0.9);
      const x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = Math.cos(az) * Math.cos(el);
      cam.proj(x * 1e5, y * 1e5 + cam.eye, z * 1e5, o);
      if (o.z <= 0 || o.x < -2 || o.x > V.W + 2 || o.y < -2 || o.y > cam.yh - 8) continue;
      const m = Math.pow(rnd(), 3);
      stars.push({ x: o.x, y: o.y, b: 0.25 + 0.75 * m, sz: m > 0.75 ? 1.6 : m > 0.35 ? 1.2 : 0.9, ph: rnd() * 6.3, sp: 1.5 + rnd() * 3, occ: 1, el: el });
    }
  }
  const starBins = [[], [], [], [], []];
  SK.drawStars = function (ctx, S, t, boost) {
    /* boost：観覧車の明かりを消すと、星がよく見える */
    boost = boost || 0;
    const vis = U.sstep(0.58, 0.95, S) * (1 + 0.9 * boost);
    if (vis <= 0.01) return;
    for (const b of starBins) b.length = 0;
    for (const s of stars) {
      const tw = 0.72 + 0.28 * Math.sin(t * s.sp + s.ph);
      /* 地平線ちかくは街あかりで見えにくい */
      const a = Math.min(1, vis * s.b * tw * s.occ * U.sstep(0.03, 0.2, s.el) + 0.18 * boost * s.occ * tw);
      if (a < 0.06) continue;
      starBins[Math.min(4, Math.floor(a * 5))].push(s);
    }
    for (let i = 0; i < 5; i++) {
      const bin = starBins[i]; if (!bin.length) continue;
      ctx.fillStyle = 'rgba(232,238,255,' + ((i + 0.6) / 5).toFixed(2) + ')';
      ctx.beginPath();
      for (const s of bin) ctx.rect(s.x - s.sz * 0.5, s.y - s.sz * 0.5, s.sz, s.sz);
      ctx.fill();
    }
  };

  /* ---------- 夕方の鳥の群れ（遠く、ねぐらへ帰る） ---------- */
  const flock = [];
  { const r = U.rng(5150); for (let i = 0; i < 7; i++) flock.push({ dx: (i === 0 ? 0 : (Math.ceil(i / 2)) * 1) * 16 + r() * 5, dy: (i === 0 ? 0 : (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 7) + r() * 3, ph: r() * 6.3, sp: 7 + r() * 1.5 }); }
  SK.drawBirds = function (ctx, S, t, wt) {
    const vis = 1 - U.sstep(0.45, 0.6, S);
    if (vis <= 0.01) return;
    /* 群れの位置は wt（逆まわりの時間には、うしろ向きに戻っていく） */
    const T = (((wt === undefined ? t : wt) - 1.2) % 70 + 70) % 70;
    const x0 = V.W + 40 - T * Math.max(28, V.W / 42), y0 = cam.yh * 0.32 + Math.sin(T * 0.15) * 12;
    if (x0 < -200 || x0 > V.W + 120) return;
    const sz = Math.max(4, cam.f * 0.0055);
    ctx.strokeStyle = 'rgba(40,34,52,' + (0.75 * vis).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1, sz * 0.22); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const b of flock) {
      const x = x0 + b.dx * sz * 0.35, y = y0 + b.dy * sz * 0.3 + Math.sin(t * 0.7 + b.ph) * 2;
      const f = Math.sin(t * b.sp + b.ph), wy = f * sz * 0.45;
      ctx.moveTo(x - sz, y - wy); ctx.quadraticCurveTo(x - sz * 0.45, y - wy * 0.3 - sz * 0.15, x, y);
      ctx.quadraticCurveTo(x + sz * 0.45, y - wy * 0.3 - sz * 0.15, x + sz, y - wy);
    }
    ctx.stroke();
  };

  /* ---------- 月（細い三日月、沈んだ太陽の上） ---------- */
  SK.drawMoon = function (ctx, S) {
    const a = U.sstep(0.3, 0.72, S);
    if (a <= 0.01) return;
    const o = {}, az = -0.46, el = 0.33;
    cam.proj(Math.sin(az) * Math.cos(el) * 1e5, Math.sin(el) * 1e5 + cam.eye, Math.cos(az) * Math.cos(el) * 1e5, o);
    if (o.x < -40) return;
    const r = Math.max(7, cam.f * 0.0105);
    const gr = ctx.createRadialGradient(o.x, o.y, r * 0.5, o.x, o.y, r * 5);
    gr.addColorStop(0, 'rgba(255,236,200,' + (0.16 * a).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(255,236,200,0)');
    ctx.fillStyle = gr; ctx.fillRect(o.x - r * 5, o.y - r * 5, r * 10, r * 10);
    /* 光っている側は太陽（左下）を向く */
    const ang = Math.atan2(0.65, -0.76);
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(70,80,120,' + (0.18 * a).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, U.TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,222,' + (0.95 * a).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    ctx.ellipse(0, 0, r * 0.42, r, 0, Math.PI / 2, -Math.PI / 2, true);
    ctx.fill();
    ctx.restore();
  };

  /* ---------- 遠くの山と街（夕方 → 夜で塗りなおす） ---------- */
  let far = null, farY0 = 0, farH = 0, towers = [];
  let farS = -1;
  const HILL = [[0, [92, 96, 132]], [0.35, [84, 78, 118]], [0.7, [34, 38, 70]], [1, [12, 15, 32]]];
  const BLD = [[0, [104, 104, 134]], [0.35, [88, 80, 116]], [0.7, [30, 34, 62]], [1, [10, 13, 28]]];
  SK.buildFar = function () {
    farY0 = Math.floor(cam.yh - cam.f * 0.07); farH = Math.ceil(cam.yh - farY0 + 3);
    far = U.canvas(V.W * V.dpr, farH * V.dpr);
    farS = -1;
    /* 街のビルの並び（約2〜4km先） */
    const rnd = U.rng(911);
    towers = []; SK.blds = [];
    const groups = [[-2300, -900], [-400, 650], [1100, 2600]];
    for (const gp of groups) {
      let x = gp[0];
      while (x < gp[1]) {
        const w = 28 + rnd() * 50, z = 2600 + rnd() * 1500;
        const hgt = (18 + Math.pow(rnd(), 2.2) * 110) * (0.6 + 0.4 * Math.cos((x - (gp[0] + gp[1]) / 2) / (gp[1] - gp[0]) * 2.6));
        SK.blds.push({ x: x, w: w, z: z, h: hgt, seed: (rnd() * 1e6) | 0 });
        if (hgt > 95 && rnd() < 0.6) towers.push({ x: x + w / 2, z: z, h: hgt + 6, ph: rnd() * 2 });
        x += w * (0.7 + rnd() * 0.9);
      }
    }
    SK.blds.sort((a, b) => b.z - a.z);
  };
  SK.updateFar = function (S, pal) {
    if (Math.abs(S - farS) < 0.01 && farS >= 0) return;
    farS = S;
    const c = far.getContext('2d'), dpr = V.dpr, o = {};
    c.setTransform(dpr, 0, 0, dpr, 0, -farY0 * dpr);
    c.clearRect(0, farY0, V.W, farH);
    const haze = U.mix(pal.horA, pal.horS, 0.35);
    /* 山の稜線（2段） */
    for (let L = 0; L < 2; L++) {
      const z = L === 0 ? 5200 : 3400, hmax = L === 0 ? 260 : 150;
      const col = U.mix(U.keys(HILL, S), haze, L === 0 ? 0.62 : 0.42);
      c.fillStyle = U.rgb(col);
      c.beginPath(); c.moveTo(-2, cam.yh + 4);
      for (let sx = -2; sx <= V.W + 8; sx += 6) {
        const xw = (sx - cam.cx) * z / cam.f;
        const n = U.fbm(xw / 900 + L * 7.3, L * 3.1, 4);
        const hh = hmax * U.clamp(n * 1.5 - 0.42, 0.04, 1) * (L === 1 ? (0.5 + 0.5 * U.sstep(-2500, -300, xw)) : 1);
        cam.proj(xw, hh, z, o);
        c.lineTo(sx, o.y);
      }
      c.lineTo(V.W + 8, cam.yh + 4); c.closePath(); c.fill();
    }
    /* ビル */
    const bcol = U.keys(BLD, S), win = U.sstep(0.25, 0.85, S);
    for (const b of SK.blds) {
      const col = U.mix(bcol, haze, 0.38 * (b.z / 4000));
      cam.proj(b.x, b.h, b.z, o); const x0 = o.x, y0 = o.y;
      cam.proj(b.x + b.w, 0, b.z, o); const x1 = o.x, y1 = o.y + 2;
      if (x1 < 0 || x0 > V.W) continue;
      c.fillStyle = U.rgb(col); c.fillRect(x0, y0, x1 - x0, y1 - y0);
      /* 窓のあかり（暗くなるにつれて少しずつ点く） */
      if (win > 0.02) {
        const r2 = U.rng(b.seed), ws = Math.max(1, (x1 - x0) / 7);
        c.fillStyle = 'rgba(255,214,150,' + (0.75 * win).toFixed(3) + ')';
        c.beginPath();
        for (let yy = y0 + 2; yy < y1 - 3; yy += 2.2) {
          for (let xx = x0 + 1; xx < x1 - 1; xx += ws) if (r2() < win * 0.42) c.rect(xx, yy, Math.min(1, ws * 0.6), 0.9);
        }
        c.fill();
      }
    }
    /* 地平線のかすみ */
    const gr = c.createLinearGradient(0, cam.yh - cam.f * 0.03, 0, cam.yh + 2);
    gr.addColorStop(0, U.rgb(haze, 0)); gr.addColorStop(1, U.rgb(haze, 0.45));
    c.fillStyle = gr; c.fillRect(0, cam.yh - cam.f * 0.03, V.W, cam.f * 0.03 + 3);
  };
  SK.drawFar = function (ctx, S, t) {
    ctx.drawImage(far, 0, farY0, V.W, farH);
    /* 高い建物のてっぺんの赤い灯（ゆっくり点滅） */
    const a = U.sstep(0.35, 0.8, S);
    if (a > 0.02) {
      const o = {};
      for (const tw of towers) {
        const on = 0.5 + 0.5 * Math.sin(t * 2.2 + tw.ph);
        cam.proj(tw.x, tw.h, tw.z, o);
        ctx.fillStyle = 'rgba(255,60,50,' + (a * on * 0.9).toFixed(3) + ')';
        ctx.fillRect(o.x - 1, o.y - 1, 2, 2);
      }
    }
  };
})(window);
