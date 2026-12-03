/* 観覧車 — 遊園地（地面・木・ジェットコースター・メリーゴーランド・屋台・風船・街灯・電球のひも・人） */
(function (g) {
  'use strict';
  const KR = g.KR, U = KR.U, V = KR.view, cam = KR.cam, w = KR.world;
  const PK = KR.park = {};
  const o = { x: 0, y: 0, z: 0, s: 0 };
  const pr = (x, y, z) => cam.proj(x, y, z, o);

  /* 光（夕日は左から） */
  const AMB = [[0, [106, 112, 156]], [0.3, [104, 98, 146]], [0.55, [84, 80, 124]], [0.75, [46, 52, 90]], [1, [20, 24, 48]]];
  const SUN = [[0, [255, 184, 116]], [0.15, [255, 150, 92]], [0.3, [255, 112, 72]]];
  function mkLight(S) {
    const amb = U.keys(AMB, S), sun = U.keys(SUN, Math.min(S, 0.3)), k = U.sstep(0.3, 0, S);
    return function (alb, ndl, ka) {
      ka = ka === undefined ? 1 : ka;
      const d = k * Math.max(0, ndl);
      return [alb[0] * (amb[0] * ka + sun[0] * d), alb[1] * (amb[1] * ka + sun[1] * d), alb[2] * (amb[2] * ka + sun[2] * d)];
    };
  }

  /* ---------- 置くもの ---------- */
  const rnd = U.rng(4242);
  const trees = [];
  function addTree(x, z, h, type, layer) { trees.push({ x: x, z: z, h: h, type: type, layer: layer, seed: (rnd() * 1e6) | 0 }); }
  /* 遠くの木の列（観覧車の後ろ） */
  for (let x = -260; x < 260; x += 7 + rnd() * 9) addTree(x, 175 + rnd() * 60, 9 + rnd() * 7, rnd() < 0.3 ? 1 : 0, 0);
  /* 観覧車のまわり（後ろ・横） */
  [[-58, 112, 13, 0], [-66, 104, 10, 1], [-27, 116, 11, 0], [33, 118, 12, 0], [44, 108, 14, 1], [24, 104, 9, 0], [-50, 96, 9, 0], [62, 100, 12, 0], [75, 96, 10, 1]].forEach((t) => addTree(t[0], t[1], t[2], t[3], 0));
  /* 手前（観覧車の前） */
  [[-82, 74, 13, 0], [-70, 70, 10, 0], [-20, 76, 7.5, 0], [14, 78, 7, 0], [58, 74, 12, 0], [86, 70, 11, 1], [104, 74, 13, 0], [-100, 72, 12, 1]].forEach((t) => addTree(t[0], t[1], t[2], t[3], 1));

  const stalls = [
    { x: 23, z: 70, w: 4.2, d: 3, h: 2.7, c: [[0.9, 0.24, 0.22], [0.98, 0.96, 0.92]] },
    { x: 28.6, z: 70.5, w: 4.0, d: 3, h: 2.7, c: [[0.2, 0.45, 0.85], [0.98, 0.96, 0.92]] },
    { x: 34, z: 71, w: 4.2, d: 3, h: 2.7, c: [[0.95, 0.65, 0.15], [0.98, 0.96, 0.92]] },
    { x: 40, z: 71.5, w: 4.0, d: 3, h: 2.7, c: [[0.3, 0.7, 0.35], [0.98, 0.96, 0.92]] }
  ];
  const lamps = [];
  for (let x = -96; x <= 100; x += 15) lamps.push({ x: x + (rnd() - 0.5) * 2, z: 64.5 });

  /* ---------- 重ねる絵（夕方 → 夜で塗りなおす） ---------- */
  let back = null, front = null, ly0 = 0, lh = 0, backS = -1, frontS = -1;
  PK.resize = function () {
    ly0 = Math.floor(cam.yh - cam.f * 0.21);
    PK.bandY0 = ly0;
    PK.shoreY = cam.groundY(w.shoreZ, 0);
    lh = Math.ceil(PK.shoreY + 16 - ly0);
    back = U.canvas(V.W * V.dpr, lh * V.dpr);
    front = U.canvas(V.W * V.dpr, lh * V.dpr);
    backS = frontS = -1;
    buildCoaster();
  };

  /* 地面の帯 */
  const GRASS = [0.30, 0.42, 0.26], PAVE = [0.72, 0.68, 0.62], STONE = [0.5, 0.5, 0.52];
  function drawGround(c, sh, S, pal) {
    const haze = U.mix(pal.horA, pal.horS, 0.3);
    const yH = cam.yh, yS = PK.shoreY;
    /* 遠くの地面：かすみ */
    const gfar = U.mix(sh(GRASS, 0.3), haze, 0.55), gnear = sh(GRASS, 0.35);
    let gr = c.createLinearGradient(0, yH, 0, yS);
    gr.addColorStop(0, U.rgb(gfar)); gr.addColorStop(0.5, U.rgb(U.mix(gfar, gnear, 0.6))); gr.addColorStop(1, U.rgb(gnear));
    c.fillStyle = gr; c.fillRect(0, yH - 1, V.W, yS - yH + 2);
    /* 観覧車のまわりの広場（舗装） */
    const yA = cam.groundY(118, 0), yB = cam.groundY(80, 0);
    pr(-42, 0, 100); const xa = o.x; pr(36, 0, 100); const xb = o.x;
    c.fillStyle = U.rgb(U.mix(sh(PAVE, 0.3), haze, 0.25));
    c.beginPath(); c.moveTo(xa + 20, yA); c.lineTo(xb - 10, yA); c.lineTo(xb + 30, yB); c.lineTo(xa - 30, yB); c.closePath(); c.fill();
    /* ほとりの遊歩道 */
    const yP = cam.groundY(67, 0);
    c.fillStyle = U.rgb(sh(PAVE, 0.3)); c.fillRect(0, yP, V.W, yS - yP + 0.5);
  }
  function drawShore(c, sh) {
    /* 石の護岸（水面から0.6m） */
    const yS = PK.shoreY, yW = cam.groundY(w.shoreZ - 0.3, -0.6);
    const col = sh(STONE, 0.2);
    c.fillStyle = U.rgb(col); c.fillRect(0, yS - 0.5, V.W, yW - yS + 1);
    c.fillStyle = U.rgb(U.mul(col, 0.7));
    c.beginPath();
    for (let x = 0; x < V.W; x += 9) c.rect(x, yS + 0.5, 0.8, yW - yS);
    c.fill();
    c.fillStyle = U.rgb(U.mul(col, 1.25)); c.fillRect(0, yS - 0.8, V.W, 1.2);
  }

  /* 木 */
  function drawTree(c, sh, t, S) {
    const r2 = U.rng(t.seed);
    pr(t.x, 0, t.z); const bx = o.x, by = o.y, s = o.s;
    if (bx < -t.h * s || bx > V.W + t.h * s) return;
    const h = t.h * s, haze = t.z > 150 ? 0.45 : t.z > 95 ? 0.18 : 0;
    const hz = SH.haze;
    const mixH = (cc) => U.mix(cc, hz, haze);
    if (t.type === 1) {
      /* 針葉樹 */
      c.fillStyle = U.rgb(mixH(sh([0.3, 0.2, 0.14], 0.2))); c.fillRect(bx - 0.06 * h, by - 0.2 * h, 0.12 * h, 0.2 * h);
      const dk = mixH(sh([0.12, 0.24, 0.16], 0.0, 0.9)), lt = mixH(sh([0.2, 0.34, 0.2], 0.8));
      for (let i = 0; i < 4; i++) {
        const y0 = by - 0.12 * h - i * 0.22 * h, wd = (0.36 - i * 0.07) * h;
        c.fillStyle = U.rgb(dk);
        c.beginPath(); c.moveTo(bx - wd, y0); c.lineTo(bx, y0 - 0.42 * h); c.lineTo(bx + wd, y0); c.closePath(); c.fill();
        c.fillStyle = U.rgb(lt);
        c.beginPath(); c.moveTo(bx - wd, y0); c.lineTo(bx, y0 - 0.42 * h); c.lineTo(bx - wd * 0.15, y0); c.closePath(); c.fill();
      }
      return;
    }
    /* 広葉樹：幹と枝、小さな葉のかたまりをたくさん（日の当たる左上は明るく） */
    const trunk = U.rgb(mixH(sh([0.3, 0.22, 0.16], 0.3)));
    c.strokeStyle = trunk; c.lineCap = 'round';
    c.lineWidth = Math.max(1, 0.07 * h);
    c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + 0.01 * h, by - 0.5 * h);
    c.moveTo(bx, by - 0.32 * h); c.lineTo(bx - 0.12 * h, by - 0.55 * h);
    c.moveTo(bx + 0.005 * h, by - 0.38 * h); c.lineTo(bx + 0.13 * h, by - 0.6 * h); c.stroke();
    const cy0 = by - 0.64 * h, rx = (0.3 + r2() * 0.08) * h, ry = 0.34 * h;
    const cl = [];
    const n = 30;
    for (let i = 0; i < n; i++) {
      const a = r2() * U.TAU, d = Math.sqrt(r2()) * 0.85;
      const ox = Math.cos(a) * d, oy = Math.sin(a) * d * (oy0(a));
      cl.push({ x: bx + ox * rx, y: cy0 + oy * ry, r: (0.09 + r2() * 0.07) * h, l: -0.72 * ox - 0.7 * oy + (r2() - 0.5) * 0.4 });
    }
    function oy0(a) { return Math.sin(a) > 0 ? 0.8 : 1.05; }
    cl.sort((p, q) => p.l - q.l);
    const hue = (r2() - 0.5) * 0.06;
    const dk = mixH(sh([0.17 + hue, 0.28, 0.16], 0.0, 0.8)), md = mixH(sh([0.24 + hue, 0.37, 0.19], 0.4)), lt = mixH(sh([0.33 + hue, 0.45, 0.22], 1.0));
    c.fillStyle = U.rgb(dk);
    c.beginPath(); for (const b of cl) { c.moveTo(b.x + b.r, b.y); c.arc(b.x, b.y, b.r, 0, U.TAU); } c.fill();
    c.fillStyle = U.rgb(md);
    c.beginPath(); for (const b of cl) { if (b.l < -0.35) continue; const x = b.x - b.r * 0.18, y = b.y - b.r * 0.18, r = b.r * 0.8; c.moveTo(x + r, y); c.arc(x, y, r, 0, U.TAU); } c.fill();
    if (SH.dirK > 0.02) {
      c.fillStyle = U.rgb(lt, 0.85);
      c.beginPath(); for (const b of cl) { if (b.l < 0.15) continue; const x = b.x - b.r * 0.32, y = b.y - b.r * 0.3, r = b.r * 0.5; c.moveTo(x + r, y); c.arc(x, y, r, 0, U.TAU); } c.fill();
    }
  }
  const SH = { haze: [0, 0, 0], dirK: 1 };

  /* ---------- ジェットコースター（約150m先） ---------- */
  const CZ1 = 150, CZ2 = 160, CXO = 22;
  let track = null;
  function buildCoaster() {
    /* (x, y) の制御点 → なめらかな線 */
    const pts = [];
    const seg = (a) => { for (const p of a) pts.push(p); };
    seg([[-46, 2.6], [-52, 2.6], [-58, 2.8]]);
    for (let i = 1; i <= 8; i++) pts.push([-58 - i * 2.75, 2.8 + i * 2.45]);
    seg([[-82.5, 23], [-84.5, 23.2], [-86.5, 22], [-90, 15], [-94, 6], [-98, 2.8], [-104, 2.6]]);
    /* 宙返り */
    const lc = [-112, 10.4], lr = 7.6;
    /* 下から入って左を上り、上で右向き、右を下りてまた左へ（時計まわり） */
    for (let i = 0; i <= 24; i++) {
      const a = -Math.PI / 2 - (i / 24) * U.TAU;
      pts.push([lc[0] + lr * Math.cos(a) - i / 24 * 1.5, lc[1] + lr * Math.sin(a)]);
    }
    seg([[-121, 2.8], [-127, 6], [-132, 11.5], [-137, 12], [-142, 8], [-148, 4]]);
    /* 線を細かく */
    const fine = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < 6; k++) {
        const t = k / 6, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c2, d) => 0.5 * ((2 * b) + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t2 + (-a + 3 * b - 3 * c2 + d) * t3);
        fine.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), CZ1]);
      }
    }
    fine.push([pts[pts.length - 1][0], pts[pts.length - 1][1], CZ1]);
    /* 折り返して奥の線（低い）で戻る */
    for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI; fine.push([-148 - Math.sin(a) * 4, 4 - i * 0.1, CZ1 + (1 - Math.cos(a)) * 5]); }
    for (let x = -148; x <= -44; x += 2) fine.push([x, 3.2 + 2.2 * Math.sin((x + 148) / 104 * Math.PI * 2) * U.sstep(-148, -120, x) * (1 - U.sstep(-70, -50, x)), CZ2]);
    for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI; fine.push([-44 + Math.sin(a) * 3, 2.8 - (1 - Math.cos(a)) * 0.05, CZ2 - (1 - Math.cos(a)) * 5]); }
    /* 長さ */
    const len = [0];
    for (let i = 1; i < fine.length; i++) {
      const a = fine[i - 1], b = fine[i];
      len.push(len[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
    track = { p: fine, len: len, L: len[len.length - 1], liftA: 0, liftB: 0 };
    /* 巻き上げの区間 */
    for (let i = 0; i < fine.length; i++) { if (fine[i][0] <= -58 && !track.liftA) track.liftA = len[i]; if (fine[i][0] <= -82 && !track.liftB) { track.liftB = len[i]; break; } }
    /* 全体を少し右へ（宙返りが画面に入るように） */
    for (const q of fine) q[0] += CXO;
    PK.coaster = { s: 0, v: 0, wait: 3, lift: false, fast: 0 };
    /* 画面の上での線路の範囲（さわる判定用） */
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const q of fine) { pr(q[0], q[1], q[2]); x0 = Math.min(x0, o.x); x1 = Math.max(x1, o.x); y0 = Math.min(y0, o.y); y1 = Math.max(y1, o.y); }
    PK.coasterBox = [x0, y0, x1, y1];
  }
  function trackAt(s, out) {
    const L = track.len; s = U.clamp(s, 0, track.L);
    let lo = 0, hi = L.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= s) lo = m; else hi = m; }
    const t = (s - L[lo]) / ((L[hi] - L[lo]) || 1), a = track.p[lo], b = track.p[hi];
    out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t;
    return out;
  }
  function drawCoasterTrack(c, sh) {
    const p = track.p;
    const post = U.rgb(sh([0.86, 0.86, 0.84], 0.5)), postD = U.rgb(sh([0.8, 0.8, 0.8], -0.2, 0.85));
    /* 支柱 */
    c.lineWidth = 1; c.strokeStyle = postD;
    c.beginPath();
    for (let i = 0; i < p.length; i += 3) {
      const q = p[i]; if (q[1] < 3.4) continue;
      pr(q[0], q[1] - 0.4, q[2]); const x0 = o.x, y0 = o.y;
      pr(q[0], 0, q[2]); c.moveTo(x0, y0); c.lineTo(o.x, o.y);
    }
    c.stroke();
    /* 巻き上げの坂は格子の支え */
    c.strokeStyle = post; c.lineWidth = 0.8;
    c.beginPath();
    for (let i = 0; i < p.length - 6; i += 6) {
      const q = p[i], q2 = p[i + 6]; if (q[1] < 6 || q[2] !== CZ1) continue;
      pr(q[0], q[1] * 0.5, q[2]); const xa = o.x, ya = o.y; pr(q2[0], q2[1] - 0.4, q2[2]); c.moveTo(xa, ya); c.lineTo(o.x, o.y);
      pr(q2[0], q2[1] * 0.5, q2[2]); const xb = o.x, yb = o.y; pr(q[0], q[1] - 0.4, q[2]); c.moveTo(xb, yb); c.lineTo(o.x, o.y);
    }
    c.stroke();
    /* レール（赤） */
    const rail = sh([0.82, 0.16, 0.14], 0.6), railD = sh([0.6, 0.1, 0.1], 0, 0.8);
    for (const pass of [0, 1]) {
      c.strokeStyle = U.rgb(pass ? rail : railD); c.lineWidth = pass ? 1.2 : 2.4;
      c.lineJoin = 'round';
      c.beginPath();
      for (let i = 0; i < p.length; i++) { pr(p[i][0], p[i][1], p[i][2]); if (i) c.lineTo(o.x, o.y); else c.moveTo(o.x, o.y); }
      c.stroke();
    }
    /* 乗り場の屋根 */
    pr(-58 + CXO, 5.2, CZ1 - 2); const ax = o.x, ay = o.y; pr(-42 + CXO, 0, CZ1 - 2); const bx = o.x, by = o.y;
    c.fillStyle = U.rgb(sh([0.85, 0.82, 0.74], 0.5)); c.fillRect(ax, ay + (by - ay) * 0.25, bx - ax, (by - ay) * 0.75);
    c.fillStyle = U.rgb(sh([0.2, 0.42, 0.75], 0.6)); c.fillRect(ax - 2, ay, bx - ax + 4, (by - ay) * 0.25);
  }
  PK.updateCoaster = function (dt) {
    const C = PK.coaster;
    if (!track) return;
    if (C.wait > 0) { C.wait -= dt; C.v = 0; C.lift = false; return; }
    const q = trackAt(C.s, [0, 0, 0]);
    C.lift = C.s > track.liftA - 2 && C.s < track.liftB;
    let v;
    if (C.s < track.liftA - 2) v = Math.min(3, C.v + dt * 1.5);
    else if (C.lift) v = 2.6;
    else {
      v = Math.sqrt(Math.max(4, 2 * 9.8 * (23.4 - q[1]) * 0.86 + 6.8));
      if (C.s > track.L - 30) v = Math.max(1.5, Math.min(v, (track.L - C.s) * 0.4));
    }
    C.v = v; C.fast = U.clamp((v - 4) / 12, 0, 1);
    C.s += v * dt;
    if (C.s >= track.L - 0.4) { C.s = 0; C.wait = 9 + Math.random() * 5; }
  };
  const tq = [0, 0, 0], tq2 = [0, 0, 0];
  function drawTrain(c, sh) {
    const C = PK.coaster;
    if (!track) return;
    const cars = [[0.98, 0.8, 0.2], [0.2, 0.5, 0.9], [0.98, 0.8, 0.2], [0.2, 0.5, 0.9]];
    for (let i = 0; i < 4; i++) {
      const s = C.s - i * 2.6;
      if (s < 0 && C.wait <= 0 && C.s < 10) continue;
      trackAt(Math.max(0, s) + (s < 0 ? 0 : 0), tq); trackAt(Math.max(0, s) + 1, tq2);
      pr(tq[0], tq[1], tq[2]); const x0 = o.x, y0 = o.y, sc = o.s;
      pr(tq2[0], tq2[1], tq2[2]);
      const ang = Math.atan2(o.y - y0, o.x - x0);
      c.save(); c.translate(x0, y0); c.rotate(ang);
      /* 車体は線路の上（ループの内側でもレールの外側＝上） */
      c.fillStyle = U.rgb(sh(cars[i], 0.6));
      c.fillRect(-1.1 * sc, -1.05 * sc, 2.2 * sc, 0.8 * sc);
      c.fillStyle = U.rgb(sh([0.95, 0.85, 0.7], 0.6));
      c.beginPath(); c.arc(-0.4 * sc, -1.3 * sc, 0.26 * sc, 0, U.TAU); c.arc(0.45 * sc, -1.3 * sc, 0.26 * sc, 0, U.TAU); c.fill();
      c.restore();
    }
  }

  /* ---------- メリーゴーランド（約78m先） ---------- */
  const MG = { x: -40, z: 78, R: 7.0, rot: 0, horses: [], boost: 0 };
  for (let i = 0; i < 12; i++) MG.horses.push({ a: i / 12 * U.TAU, r: 5.5, ph: i * 1.7, c: i % 3 });
  for (let i = 0; i < 8; i++) MG.horses.push({ a: (i + 0.5) / 8 * U.TAU, r: 3.9, ph: i * 2.3 + 1, c: (i + 1) % 3 });
  PK.MG = MG;
  /* 馬のかたち（横から、1m単位、頭が +x） */
  function horse(c, x, y, sc, fx, body, mane, saddle) {
    c.save(); c.translate(x, y); c.scale(sc * fx, sc);
    c.fillStyle = body;
    c.beginPath();
    c.ellipse(0, 0, 0.62, 0.27, 0, 0, U.TAU);
    c.moveTo(0.42, -0.1); c.lineTo(0.72, -0.62); c.lineTo(0.95, -0.55); c.lineTo(0.66, -0.05); c.closePath();
    c.moveTo(0.66, -0.66); c.ellipse(0.86, -0.6, 0.2, 0.11, 0.5, 0, U.TAU);
    c.fill();
    c.strokeStyle = body; c.lineWidth = 0.1; c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0.38, 0.15); c.lineTo(0.62, 0.36); c.lineTo(0.55, 0.58);
    c.moveTo(0.28, 0.18); c.lineTo(0.3, 0.6);
    c.moveTo(-0.42, 0.15); c.lineTo(-0.65, 0.42); c.lineTo(-0.58, 0.6);
    c.moveTo(-0.32, 0.18); c.lineTo(-0.2, 0.56);
    c.stroke();
    c.strokeStyle = mane; c.lineWidth = 0.12;
    c.beginPath(); c.moveTo(-0.6, -0.05); c.quadraticCurveTo(-0.82, 0.05, -0.8, 0.35); c.moveTo(0.7, -0.66); c.lineTo(0.5, -0.25); c.stroke();
    c.fillStyle = saddle; c.fillRect(-0.18, -0.3, 0.36, 0.14);
    c.restore();
  }
  const SADDLE = [[0.85, 0.2, 0.25], [0.2, 0.45, 0.85], [0.95, 0.7, 0.15]];
  const mgBulbs = [];
  function drawCarousel(c, sh, S, t, gctx, gs) {
    const x0 = MG.x, z0 = MG.z, Rr = MG.R, rot = MG.rot;
    pr(x0, 0, z0); if (o.x < -Rr * o.s * 1.5) return;
    const bulbK = Math.min(1.2, 0.55 + 0.45 * U.sstep(0.35, 0.8, S) + 0.4 * MG.boost * (0.5 + 0.5 * Math.sin(t * 14)));
    mgBulbs.length = 0;
    const ring = (r, y, n, off) => {
      const a = [];
      for (let i = 0; i <= n; i++) { const an = (i / n) * U.TAU + (off || 0); pr(x0 + Math.cos(an) * r, y, z0 + Math.sin(an) * r); a.push([o.x, o.y, o.s, an]); }
      return a;
    };
    /* 天井（下から見える） */
    const rim = ring(Rr, 5.3, 32, rot);
    const ceil = sh([0.72, 0.55, 0.42], 0.0, 0.8);
    c.fillStyle = U.rgb(U.mix(ceil, [255, 200, 130], 0.35 * U.sstep(0.3, 0.9, S)));
    c.beginPath(); rim.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.fill();
    /* 天井のはり */
    pr(x0, 6.0, z0); const cx0 = o.x, cy0 = o.y;
    c.strokeStyle = U.rgb(U.mul(ceil, 0.7)); c.lineWidth = 1;
    c.beginPath(); for (let i = 0; i < 32; i += 2) { c.moveTo(cx0, cy0); c.lineTo(rim[i][0], rim[i][1]); } c.stroke();
    /* 奥の飾り幕（内側から見える） */
    const val = ring(Rr, 5.3, 32, rot), valB = ring(Rr, 4.6, 32, rot);
    const vc = [sh([0.86, 0.2, 0.22], -0.1, 0.8), sh([0.95, 0.9, 0.8], -0.1, 0.8)];
    for (let i = 0; i < 32; i++) {
      if (Math.sin(val[i][3]) < 0) continue;
      c.fillStyle = U.rgb(vc[i & 1]);
      c.beginPath(); c.moveTo(val[i][0], val[i][1]); c.lineTo(val[i + 1][0], val[i + 1][1]); c.lineTo(valB[i + 1][0], valB[i + 1][1]); c.quadraticCurveTo((valB[i][0] + valB[i + 1][0]) / 2, (valB[i][1] + valB[i + 1][1]) / 2 + 0.25 * valB[i][2], valB[i][0], valB[i][1]); c.closePath(); c.fill();
    }
    /* 床 */
    const flo = ring(Rr * 0.97, 0.75, 32, 0);
    c.fillStyle = U.rgb(sh([0.55, 0.36, 0.26], 0.3));
    c.beginPath(); flo.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.fill();
    /* 馬（奥 → まんなかの柱 → 手前） */
    const hs = MG.horses.map((h) => {
      const a = h.a + rot, hx = x0 + Math.cos(a) * h.r, hz = z0 + Math.sin(a) * h.r;
      return { h: h, a: a, x: hx, z: hz };
    }).sort((p, q) => q.z - p.z);
    const pole = U.rgb(sh([0.85, 0.72, 0.35], 0.7));
    const drawH = (p) => {
      const up = Math.sin(t * 1.6 + p.h.ph) * 0.28;
      pr(p.x, 0.75, p.z); const fy = o.y, sc = o.s, px = o.x;
      pr(p.x, 5.3, p.z); const ty = o.y;
      c.strokeStyle = pole; c.lineWidth = Math.max(0.6, 0.09 * sc);
      c.beginPath(); c.moveTo(px, fy); c.lineTo(px, ty); c.stroke();
      /* 進む向き（回転の接線）の画面の横成分で、向きと縮みが決まる */
      const tx = -Math.sin(p.a), fx = Math.abs(tx) < 0.3 ? 0.3 * Math.sign(tx || 1) : tx;
      const back2 = p.z > z0;
      const bcol = U.rgb(U.mul(sh([0.95, 0.93, 0.88], 0.6), back2 ? 0.82 : 1));
      pr(p.x, 1.85 + up, p.z);
      horse(c, o.x, o.y, sc, fx, bcol, U.rgb(sh([0.75, 0.55, 0.3], 0.5)), U.rgb(sh(SADDLE[p.h.c], 0.6)));
    };
    for (const p of hs) if (p.z > z0) drawH(p);
    /* まんなかの柱（鏡の板） */
    pr(x0 - 1.7, 5.3, z0); const ca = o.x, cya = o.y; pr(x0 + 1.7, 0.75, z0); const cb = o.x, cyb = o.y;
    const colm = c.createLinearGradient(ca, 0, cb, 0);
    const cc1 = sh([0.9, 0.78, 0.55], 0.7), cc2 = sh([0.6, 0.45, 0.35], 0.1, 0.8);
    colm.addColorStop(0, U.rgb(U.mix(cc1, [255, 220, 160], 0.4 * bulbK))); colm.addColorStop(1, U.rgb(cc2));
    c.fillStyle = colm; c.fillRect(ca, cya, cb - ca, cyb - cya);
    c.fillStyle = 'rgba(255,240,210,' + (0.25 + 0.3 * bulbK).toFixed(2) + ')';
    for (let i = 0; i < 6; i++) { const xx = U.lerp(ca, cb, (i + 0.3) / 6); c.fillRect(xx, U.lerp(cya, cyb, 0.15), (cb - ca) / 12, (cyb - cya) * 0.5); }
    for (const p of hs) if (p.z <= z0) drawH(p);
    /* 床のふち */
    c.fillStyle = U.rgb(sh([0.85, 0.75, 0.45], 0.4));
    c.beginPath();
    for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; pr(x0 + Math.cos(a + Math.PI) * Rr, 0.75, z0 - Math.sin(a) * Rr); if (i) c.lineTo(o.x, o.y); else c.moveTo(o.x, o.y); }
    for (let i = 16; i >= 0; i--) { const a = Math.PI * i / 16; pr(x0 + Math.cos(a + Math.PI) * Rr, 0.1, z0 - Math.sin(a) * Rr); c.lineTo(o.x, o.y); }
    c.fill();
    /* 屋根（円すい・赤と白の帯） */
    pr(x0, 8.6, z0); const kx = o.x, ky = o.y;
    for (let i = 0; i < 32; i++) {
      const a0 = rim[i][3], a1 = rim[i + 1][3];
      if (Math.sin((a0 + a1) / 2) > 0.25) continue;
      const nd = -Math.cos((a0 + a1) / 2) * 0.9;
      c.fillStyle = U.rgb(sh((i >> 1) & 1 ? [0.96, 0.92, 0.86] : [0.84, 0.18, 0.2], 0.3 + nd * 0.6, 0.95));
      c.beginPath(); c.moveTo(rim[i][0], rim[i][1]); c.lineTo(rim[i + 1][0], rim[i + 1][1]); c.lineTo(kx, ky); c.closePath(); c.fill();
    }
    /* 手前の飾り幕 */
    for (let i = 0; i < 32; i++) {
      if (Math.sin(val[i][3]) >= 0) continue;
      const nd = -Math.cos(val[i][3]);
      c.fillStyle = U.rgb(sh(i & 1 ? [0.95, 0.9, 0.8] : [0.88, 0.22, 0.22], nd, 0.95));
      c.beginPath(); c.moveTo(val[i][0], val[i][1]); c.lineTo(val[i + 1][0], val[i + 1][1]); c.lineTo(valB[i + 1][0], valB[i + 1][1]); c.quadraticCurveTo((valB[i][0] + valB[i + 1][0]) / 2, (valB[i][1] + valB[i + 1][1]) / 2 + 0.25 * valB[i][2], valB[i][0], valB[i][1]); c.closePath(); c.fill();
    }
    /* てっぺんの飾りと旗 */
    pr(x0, 9.7, z0); const tx2 = o.x, ty2 = o.y, ts = o.s;
    c.fillStyle = U.rgb(sh([0.95, 0.75, 0.25], 0.7));
    c.beginPath(); c.arc(kx, ky, 0.45 * ts, 0, U.TAU); c.fill();
    c.strokeStyle = c.fillStyle; c.lineWidth = Math.max(0.6, 0.08 * ts); c.beginPath(); c.moveTo(kx, ky); c.lineTo(tx2, ty2); c.stroke();
    c.fillStyle = U.rgb(sh([0.25, 0.55, 0.95], 0.7));
    const fw = Math.sin(t * 3.1) * 0.1;
    c.beginPath(); c.moveTo(tx2, ty2); c.lineTo(tx2 + 1.1 * ts, ty2 + (0.25 + fw) * ts); c.lineTo(tx2, ty2 + 0.5 * ts); c.closePath(); c.fill();
    /* 電球：幕のふち・屋根のすじ */
    for (let i = 0; i < 32; i++) if (Math.sin(rim[i][3]) < 0.15) mgBulbs.push(rim[i][0], rim[i][1] + 0.05 * rim[i][2], (i + Math.floor(t * 4)) % 3 === 0 ? 1 : 0.8);
    for (let i = 0; i < 32; i += 4) {
      if (Math.sin(rim[i][3]) > 0.1) continue;
      for (let k = 1; k < 4; k++) mgBulbs.push(U.lerp(rim[i][0], kx, k / 4), U.lerp(rim[i][1], ky, k / 4), 0.85);
    }
    for (let i = 0; i < 32; i++) if (Math.sin(valB[i][3]) < 0.1) mgBulbs.push(valB[i][0], valB[i][1] + 0.22 * valB[i][2], 0.9);
    PK.bulbs(c, gctx, gs, mgBulbs, [255, 214, 150], bulbK, Math.max(1.1, 0.13 * rim[0][2]));
  }
  /* 電球をまとめて描く（[x,y,明るさ]...） */
  PK.bulbs = function (c, gctx, gs, arr, col, k, r) {
    if (k <= 0.01 || !arr.length) return;
    c.fillStyle = U.rgb(U.mix(col, [255, 255, 255], 0.55), Math.min(1, k * 1.1));
    c.beginPath();
    for (let i = 0; i < arr.length; i += 3) { const rr = r * (0.75 + 0.25 * arr[i + 2]); c.moveTo(arr[i] + rr, arr[i + 1]); c.arc(arr[i], arr[i + 1], rr, 0, U.TAU); }
    c.fill();
    if (gctx) {
      gctx.fillStyle = U.rgb(col, 0.55 * k);
      gctx.beginPath();
      const gr = Math.max(0.8, r * 2.2 * gs);
      for (let i = 0; i < arr.length; i += 3) { const x = arr[i] * gs, y = arr[i + 1] * gs; gctx.moveTo(x + gr, y); gctx.arc(x, y, gr, 0, U.TAU); }
      gctx.fill();
    }
  };

  /* ---------- 屋台と風船 ---------- */
  function drawStall(c, sh, st, S) {
    const x0 = st.x - st.w / 2, x1 = st.x + st.w / 2, z0 = st.z, z1 = st.z + st.d;
    const wall = [0.9, 0.86, 0.78];
    const P = (x, y, z) => { pr(x, y, z); return [o.x, o.y]; };
    const A = P(x0, 0, z0), B = P(x1, 0, z0), C = P(x1, st.h, z0), D = P(x0, st.h, z0), E = P(x0, 0, z1), F = P(x0, st.h, z1);
    /* 左の横の面（夕日が当たる） */
    c.fillStyle = U.rgb(sh(wall, 0.9)); c.beginPath(); c.moveTo(E[0], E[1]); c.lineTo(A[0], A[1]); c.lineTo(D[0], D[1]); c.lineTo(F[0], F[1]); c.fill();
    c.fillStyle = U.rgb(sh(wall, 0.25)); c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.lineTo(C[0], C[1]); c.lineTo(D[0], D[1]); c.fill();
    /* お店の中（あかり） */
    const I0 = P(x0 + 0.3, st.h - 0.5, z0), I1 = P(x1 - 0.3, 1.0, z0);
    const inner = U.mix(sh([0.5, 0.42, 0.35], 0.2), [255, 206, 140], 0.55 + 0.45 * U.sstep(0.3, 0.8, S));
    c.fillStyle = U.rgb(inner); c.fillRect(I0[0], I0[1], I1[0] - I0[0], I1[1] - I0[1]);
    /* 品物（色の点） */
    const r2 = U.rng(st.x * 100 | 0);
    for (let i = 0; i < 7; i++) {
      const gx = U.lerp(I0[0], I1[0], (i + 0.5) / 7), gy = U.lerp(I0[1], I1[1], 0.82);
      c.fillStyle = U.rgb(U.hsv(r2(), 0.6, 0.9)); c.fillRect(gx - 1.5, gy - 3, 3, 3);
    }
    /* カウンター */
    const K0 = P(x0, 1.05, z0 - 0.2), K1 = P(x1, 0, z0 - 0.2);
    c.fillStyle = U.rgb(sh(st.c[0], 0.3, 0.9)); c.fillRect(K0[0], K0[1], K1[0] - K0[0], K1[1] - K0[1]);
    /* しまのひさし（手前へ傾く） */
    const a0 = P(x0 - 0.2, st.h + 0.15, z0 + 0.3), a1 = P(x1 + 0.2, st.h + 0.15, z0 + 0.3), b1 = P(x1 + 0.2, st.h - 0.55, z0 - 1.1), b0 = P(x0 - 0.2, st.h - 0.55, z0 - 1.1);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      c.fillStyle = U.rgb(sh(st.c[i & 1], 0.55));
      c.beginPath();
      c.moveTo(U.lerp(a0[0], a1[0], t0), U.lerp(a0[1], a1[1], t0)); c.lineTo(U.lerp(a0[0], a1[0], t1), U.lerp(a0[1], a1[1], t1));
      c.lineTo(U.lerp(b0[0], b1[0], t1), U.lerp(b0[1], b1[1], t1)); c.lineTo(U.lerp(b0[0], b1[0], t0), U.lerp(b0[1], b1[1], t0)); c.fill();
      /* なみなみのふち */
      const mx = (U.lerp(b0[0], b1[0], t0) + U.lerp(b0[0], b1[0], t1)) / 2, my = U.lerp(b0[1], b1[1], (t0 + t1) / 2);
      c.beginPath(); c.arc(mx, my, (b1[0] - b0[0]) / n / 2, 0, Math.PI); c.fill();
    }
  }
  const balloons = [];
  { const r2 = U.rng(55); for (let i = 0; i < 9; i++) balloons.push({ dx: (r2() - 0.5) * 1.3, dy: 3.7 + r2() * 1.3, ph: r2() * 6, c: U.hsv(r2(), 0.75, 0.95) }); }
  function drawBalloons(c, sh, t) {
    pr(45.5, 1.0, 71); const hx = o.x, hy = o.y, s = o.s;
    c.strokeStyle = 'rgba(240,240,240,0.5)'; c.lineWidth = 0.5;
    c.beginPath();
    const bp = balloons.map((b) => {
      const sw = Math.sin(t * 0.9 + b.ph) * 0.18;
      const x = hx + (b.dx + sw) * s, y = hy - b.dy * s;
      c.moveTo(hx, hy); c.quadraticCurveTo(hx + b.dx * s * 0.3, hy - b.dy * s * 0.5, x, y + 0.35 * s);
      return [x, y, b];
    });
    c.stroke();
    for (const p of bp) {
      c.fillStyle = U.rgb(sh(p[2].c.map((v) => v / 255), 0.7, 1.05));
      c.beginPath(); c.ellipse(p[0], p[1], 0.36 * s, 0.44 * s, 0, 0, U.TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.beginPath(); c.arc(p[0] - 0.12 * s, p[1] - 0.15 * s, 0.09 * s, 0, U.TAU); c.fill();
    }
    /* 風船屋さん */
    pr(46, 0, 71); const px = o.x, py = o.y;
    c.fillStyle = U.rgb(sh([0.25, 0.3, 0.45], 0.5));
    c.fillRect(px - 0.25 * s, py - 1.5 * s, 0.5 * s, 1.0 * s);
    c.fillStyle = U.rgb(sh([0.3, 0.3, 0.32], 0.4)); c.fillRect(px - 0.2 * s, py - 0.55 * s, 0.15 * s, 0.55 * s); c.fillRect(px + 0.05 * s, py - 0.55 * s, 0.15 * s, 0.55 * s);
    c.fillStyle = U.rgb(sh([0.85, 0.68, 0.55], 0.6)); c.beginPath(); c.arc(px, py - 1.7 * s, 0.2 * s, 0, U.TAU); c.fill();
  }

  /* ---------- 街灯と電球のひも ---------- */
  function drawLampPosts(c, sh) {
    const col = U.rgb(sh([0.22, 0.24, 0.26], 0.5));
    for (const L of lamps) {
      pr(L.x, 0, L.z); const bx = o.x, by = o.y, s = o.s;
      if (bx < -20 || bx > V.W + 20) continue;
      c.fillStyle = col;
      c.fillRect(bx - 0.07 * s, by - 4.0 * s, 0.14 * s, 4.0 * s);
      c.fillRect(bx - 0.16 * s, by - 0.5 * s, 0.32 * s, 0.5 * s);
      /* 灯具の笠 */
      c.beginPath(); c.moveTo(bx - 0.32 * s, by - 4.35 * s); c.lineTo(bx + 0.32 * s, by - 4.35 * s); c.lineTo(bx, by - 4.75 * s); c.closePath(); c.fill();
      /* ガラスの玉（夜は明かり） */
      c.fillStyle = U.rgb(sh([0.85, 0.85, 0.8], 0.6));
      c.beginPath(); c.arc(bx, by - 4.15 * s, 0.22 * s, 0, U.TAU); c.fill();
    }
  }
  const fest = [];
  function festoon() {
    if (fest.length) return fest;
    const cols = [[255, 80, 80], [255, 210, 70], [90, 220, 120], [80, 160, 255], [255, 255, 240]];
    for (let i = 0; i < lamps.length - 1; i++) {
      if (i % 2) continue;
      const a = lamps[i], b = lamps[i + 1];
      const n = Math.round((b.x - a.x) / 0.9);
      for (let k = 1; k < n; k++) {
        const t = k / n, x = U.lerp(a.x, b.x, t), y = 3.75 - Math.sin(t * Math.PI) * 0.9;
        fest.push({ x: x, y: y, z: a.z, c: cols[k % cols.length], ph: k * 0.7 });
      }
    }
    return fest;
  }
  function drawFestoonWire(c, sh) {
    c.strokeStyle = U.rgb(sh([0.2, 0.2, 0.22], 0.3), 0.8); c.lineWidth = 0.6;
    c.beginPath();
    for (let i = 0; i < lamps.length - 1; i += 2) {
      const a = lamps[i], b = lamps[i + 1];
      for (let k = 0; k <= 12; k++) {
        const t = k / 12; pr(U.lerp(a.x, b.x, t), 3.75 - Math.sin(t * Math.PI) * 0.9 + 0.08, a.z);
        if (k) c.lineTo(o.x, o.y); else c.moveTo(o.x, o.y);
      }
    }
    c.stroke();
  }

  /* ---------- 歩く人（向こう岸の遊歩道） ---------- */
  const people = [];
  { const r2 = U.rng(321);
    for (let i = 0; i < 9; i++) {
      const kid = r2() < 0.35;
      people.push({ x: -110 + r2() * 220, z: 63.6 + r2() * 2.4, v: (r2() < 0.5 ? -1 : 1) * (0.55 + r2() * 0.35), h: kid ? 1.1 + r2() * 0.15 : 1.6 + r2() * 0.2,
        c: U.hsv(r2(), 0.35 + r2() * 0.3, 0.45 + r2() * 0.35).map((v) => v / 255), ph: r2() * 6, bal: kid && r2() < 0.6 ? U.hsv(r2(), 0.8, 0.95).map((v) => v / 255) : null });
    } }
  PK.updatePeople = function (dt) {
    for (const p of people) { p.x += p.v * dt; if (p.x > 120) p.x = -120; if (p.x < -120) p.x = 120; }
  };
  function drawPeople(c, sh, t) {
    people.sort((a, b) => b.z - a.z);
    for (const p of people) {
      pr(p.x, 0, p.z); const x = o.x, y = o.y, s = o.s;
      if (x < -20 || x > V.W + 20) continue;
      const h = p.h * s, st = Math.sin(t * 5.5 * Math.abs(p.v) + p.ph);
      const body = U.rgb(sh(p.c, 0.6)), skin = U.rgb(sh([0.85, 0.68, 0.55], 0.6)), leg = U.rgb(sh([0.22, 0.22, 0.28], 0.4));
      c.strokeStyle = leg; c.lineWidth = Math.max(0.8, 0.13 * s); c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y - 0.47 * h); c.lineTo(x + st * 0.12 * h, y); c.moveTo(x, y - 0.47 * h); c.lineTo(x - st * 0.12 * h, y); c.stroke();
      c.fillStyle = body;
      c.beginPath(); c.moveTo(x - 0.12 * h, y - 0.45 * h); c.lineTo(x - 0.1 * h, y - 0.82 * h); c.lineTo(x + 0.1 * h, y - 0.82 * h); c.lineTo(x + 0.12 * h, y - 0.45 * h); c.closePath(); c.fill();
      c.fillStyle = skin; c.beginPath(); c.arc(x, y - 0.9 * h, 0.075 * h + 0.06 * s, 0, U.TAU); c.fill();
      if (p.bal) {
        const bx = x + 0.15 * h + Math.sin(t * 1.3 + p.ph) * 0.1 * s, by = y - 2.2 * s;
        c.strokeStyle = 'rgba(240,240,240,0.5)'; c.lineWidth = 0.5;
        c.beginPath(); c.moveTo(x + 0.1 * h, y - 0.6 * h); c.lineTo(bx, by + 0.3 * s); c.stroke();
        c.fillStyle = U.rgb(sh(p.bal, 0.7, 1.05)); c.beginPath(); c.ellipse(bx, by, 0.3 * s, 0.36 * s, 0, 0, U.TAU); c.fill();
      }
    }
  }

  /* ---------- 塗りなおし ---------- */
  function setupLayer(cv) {
    const c = cv.getContext('2d');
    c.setTransform(V.dpr, 0, 0, V.dpr, 0, -ly0 * V.dpr);
    c.clearRect(0, ly0, V.W, lh);
    return c;
  }
  PK.updateLayers = function (S, pal, which) {
    const sh = mkLight(S);
    SH.haze = U.mix(pal.horA, pal.horS, 0.3); SH.dirK = U.sstep(0.3, 0, S);
    if ((which === 0 || which === 2) && Math.abs(S - backS) >= 0.01) {
      backS = S;
      const c = setupLayer(back);
      drawGround(c, sh, S, pal);
      for (const t of trees) if (t.layer === 0 && t.z > 140) drawTree(c, sh, t, S);
      drawCoasterTrack(c, sh);
      const near = trees.filter((t) => t.layer === 0 && t.z <= 140).sort((a, b) => b.z - a.z);
      for (const t of near) drawTree(c, sh, t, S);
    }
    if ((which === 1 || which === 2) && Math.abs(S - frontS) >= 0.01) {
      frontS = S;
      const c = setupLayer(front);
      for (const st of stalls) drawStall(c, sh, st, S);
      const fr = trees.filter((t) => t.layer === 1).sort((a, b) => b.z - a.z);
      for (const t of fr) drawTree(c, sh, t, S);
      drawShore(c, sh);
      drawLampPosts(c, sh);
      drawFestoonWire(c, sh);
    }
  };
  PK.drawBack = function (ctx, S, t) {
    ctx.drawImage(back, 0, ly0, V.W, lh);
    drawTrain(ctx, mkLightCached(S));
  };
  let lcS = -1, lcF = null;
  function mkLightCached(S) { if (Math.abs(S - lcS) > 0.005 || !lcF) { lcS = S; lcF = mkLight(S); } return lcF; }
  const fb = [], lampB = [], stallB = [];
  PK.drawFront = function (ctx, gctx, gs, S, t, parkK) {
    const sh = mkLightCached(S);
    drawCarousel(ctx, sh, S, t, gctx, gs);
    ctx.drawImage(front, 0, ly0, V.W, lh);
    drawBalloons(ctx, sh, t);
    drawPeople(ctx, sh, t);
    /* 夜の明かり：街灯・電球のひも・屋台のひさし */
    if (parkK > 0.01) {
      lampB.length = 0;
      let rad = 3;
      for (const L of lamps) { pr(L.x, 4.15, L.z); rad = 0.2 * o.s; lampB.push(o.x, o.y, 1); }
      PK.bulbs(ctx, null, gs, lampB, [255, 230, 190], parkK, rad);
      gctx.fillStyle = 'rgba(255,214,160,' + (0.4 * parkK).toFixed(3) + ')';
      gctx.beginPath();
      for (let i = 0; i < lampB.length; i += 3) { const x = lampB[i] * gs, y = lampB[i + 1] * gs, r = rad * 3.2 * gs; gctx.moveTo(x + r, y); gctx.arc(x, y, r, 0, U.TAU); }
      gctx.fill();
      const F = festoon();
      const groups = {};
      for (const b of F) {
        pr(b.x, b.y, b.z);
        const key = b.c.join(',');
        (groups[key] = groups[key] || { c: b.c, a: [] }).a.push(o.x, o.y, 0.7 + 0.3 * Math.sin(t * 2 + b.ph));
      }
      for (const k in groups) PK.bulbs(ctx, gctx, gs, groups[k].a, groups[k].c, parkK, Math.max(0.8, 0.09 * o.s));
      stallB.length = 0;
      for (const st of stalls) for (let i = 0; i <= 8; i++) { pr(st.x - st.w / 2 - 0.2 + (st.w + 0.4) * i / 8, st.h - 0.6, st.z - 1.15); stallB.push(o.x, o.y, (i + Math.floor(t * 3)) % 2 ? 1 : 0.7); }
      PK.bulbs(ctx, gctx, gs, stallB, [255, 220, 150], parkK, Math.max(0.8, 0.08 * o.s));
    }
    /* 屋台の中のあかり（にじみ） */
    const sk = 0.3 + 0.7 * U.sstep(0.3, 0.85, S);
    gctx.fillStyle = 'rgba(255,190,120,' + (0.2 * sk).toFixed(3) + ')';
    gctx.beginPath();
    for (const st of stalls) { pr(st.x, 1.6, st.z - 0.5); const r = 1.3 * o.s * gs; gctx.moveTo(o.x * gs + r, o.y * gs); gctx.arc(o.x * gs, o.y * gs, r, 0, U.TAU); }
    gctx.fill();
  };
  /* ---------- 手前の岸の草とガマ（画面の下のすみ） ---------- */
  const blades = [];
  { const r = U.rng(808);
    for (let side = 0; side < 2; side++) for (let i = 0; i < 22; i++) {
      const u = Math.pow(r(), 1.3);
      blades.push({ side: side, u: u, h: (0.3 + 0.7 * r()) * (1 - u * 0.7), bend: (0.15 + r() * 0.5) * (r() < 0.75 ? 1 : -1), ph: r() * 6.3, w: 0.5 + r() * 0.5, k: r(), cat: i % 7 === 3 });
    } }
  PK.drawForeground = function (ctx, S, t) {
    const H = V.H, W = V.W, hmax = Math.min(H * 0.16, W * 0.13), span = Math.min(W * 0.18, 240);
    const sh = mkLightCached(S);
    const dark = U.rgb(U.mul(sh([0.2, 0.26, 0.14], 0.0, 0.7), 0.7)), lit = U.rgb(sh([0.38, 0.44, 0.2], 0.9, 0.75));
    const cat = U.rgb(U.mul(sh([0.42, 0.28, 0.16], 0.5, 0.8), 0.8));
    const tip = (b) => {
      const dir = b.side ? -1 : 1, bx = b.side ? W - b.u * span : b.u * span, h = b.h * hmax;
      const sw = Math.sin(t * 1.0 + b.ph) * 0.04 * h;
      return [bx, H + 4, bx + dir * b.bend * h * 0.45 + sw, H + 4 - h, h, dir];
    };
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass ? lit : dark;
      ctx.beginPath();
      for (const b of blades) {
        if (pass && b.k < 0.5) continue;
        const q = tip(b), wd = Math.max(1, b.w * hmax * 0.028);
        const mx = q[0] + (q[2] - q[0]) * 0.15, my = q[1] - q[4] * 0.6;
        ctx.moveTo(q[0] - wd, q[1]);
        ctx.quadraticCurveTo(mx - wd * 0.5, my, q[2], q[3]);
        ctx.quadraticCurveTo(mx + wd * 0.5, my, q[0] + wd, q[1]);
      }
      ctx.fill();
    }
    /* ガマの穂 */
    ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1, hmax * 0.012);
    ctx.fillStyle = cat;
    for (const b of blades) {
      if (!b.cat) continue;
      const q = tip(b), x = q[2] * 0.6 + q[0] * 0.4, y = q[3] - q[4] * 0.25, sw = Math.sin(t * 0.9 + b.ph) * 0.03 * q[4];
      ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.quadraticCurveTo(q[0], y + q[4] * 0.5, x + sw, y); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x + sw, y + hmax * 0.07, hmax * 0.018, hmax * 0.075, 0, 0, U.TAU); ctx.fill();
    }
  };
  PK.update = function (dt, t, flow) {
    flow = flow === undefined ? 1 : flow;
    /* さわると少しのあいだ速く回る（逆まわりの時間には、いっしょに逆へ） */
    MG.boost = Math.max(0, MG.boost - dt / 6);
    MG.rot += dt * flow * U.TAU / 16 * (1 + 2.2 * U.smooth(MG.boost));
    if (flow > 0) PK.updateCoaster(dt);
    PK.updatePeople(dt * flow);
  };
  /* ---------- さわれる所 ---------- */
  PK.hit = function (x, y) {
    if (y < PK.bandY0 || y > PK.shoreY + 10) return null;
    pr(MG.x, 3.2, MG.z);
    const rx = MG.R * o.s * 1.25, ry = 5.5 * o.s;
    if (Math.abs(x - o.x) < rx && Math.abs(y - o.y) < ry) return 'merry';
    const b = PK.coasterBox;
    if (b && x > b[0] - 10 && x < b[2] + 10 && y > b[1] - 10 && y < b[3]) return 'coaster';
    return null;
  };
  PK.merryGo = function () { MG.boost = 1; };
  PK.coasterGo = function () { const C = PK.coaster; if (C.wait > 0.3) { C.wait = 0.3; return true; } return false; };
})(window);
