/* 観覧車 — 本体（リム・ケーブル・ハブ・脚・乗り場・ゴンドラ）と、夜の明かり */
(function (g) {
  'use strict';
  const KR = g.KR, U = KR.U, V = KR.view, cam = KR.cam, w = KR.world;
  const WH = KR.wheel = {};

  /* ---------- 形（m） ---------- */
  const PSI = 0.49;                           /* 観覧車の面のななめ（約28°） */
  const UX = Math.cos(PSI), UZ = -Math.sin(PSI); /* 面の中の横方向（右・手前） */
  const NX = Math.sin(PSI), NZ = Math.cos(PSI);  /* 軸の方向（奥へ） */
  const CY = w.Hc, CZ = w.D;
  const R = w.R, RI = R - 1.05, RP = R + 0.55, RH = 1.9;
  const RIM = 2.0, HUB = 3.3, AX = 5.4;
  const K = 96, NG = 32, NSP = 32, DEL = 0.17;
  WH.NG = NG;
  WH.angle = 0.03;   /* 回った角度（時計まわりに減る） */
  WH.omega = 0;

  const o = { x: 0, y: 0, z: 0, s: 0 };
  /* 観覧車の座標（u：面の横, y：高さ, a：軸方向）→ 画面 */
  function P(u, y, a) {
    return cam.proj(u * UX + a * NX, y, CZ + u * UZ + a * NZ, o);
  }
  /* 半径 r・角度 th・軸方向 a */
  function Pr(r, th, a) { return P(r * Math.cos(th), CY + r * Math.sin(th), a); }

  /* ---------- 光の当たり方 ---------- */
  const AMB = [[0, [106, 112, 156]], [0.3, [104, 98, 146]], [0.55, [84, 80, 124]], [0.75, [46, 52, 90]], [1, [22, 26, 52]]];
  const SUN = [[0, [255, 184, 116]], [0.15, [255, 150, 92]], [0.3, [255, 112, 72]]];
  let L = null;
  function lighting(S, glowK) {
    const amb = U.keys(AMB, S), sun = U.keys(SUN, Math.min(S, 0.3)), dirK = U.sstep(0.3, 0.0, S);
    /* 夜は明かりの照り返しで、うっすら形が見える */
    const em = [46 * glowK, 38 * glowK, 64 * glowK];
    return { amb: amb, sun: sun, dirK: dirK, em: em };
  }
  function shade(alb, ndl, k) {
    k = k === undefined ? 1 : k;
    const d = L.dirK * Math.max(0, ndl);
    return [
      alb[0] * (L.amb[0] * k + L.sun[0] * d + L.em[0]),
      alb[1] * (L.amb[1] * k + L.sun[1] * d + L.em[1]),
      alb[2] * (L.amb[2] * k + L.sun[2] * d + L.em[2])
    ];
  }
  const STEEL = [0.88, 0.875, 0.85];

  /* ---------- 毎フレームの点（画面座標） ---------- */
  const mk = (n) => ({ x: new Float32Array(n), y: new Float32Array(n), s: new Float32Array(n) });
  const FO = mk(K), FI = mk(K), BO = mk(K), BI = mk(K);
  const FH = mk(NSP * 2), BH = mk(NSP * 2);   /* ハブ側のケーブルの付け根 */
  const FS = mk(NSP), BS = mk(NSP);           /* リム側のケーブルの付け根 */
  const GP = mk(NG), GF = mk(NG), GB = mk(NG); /* ゴンドラの軸（まんなか・前・後ろ） */
  function put(A, i) { A.x[i] = o.x; A.y[i] = o.y; A.s[i] = o.s; }

  WH.bbox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  function project() {
    const ph = WH.angle, dk = U.TAU / K;
    for (let k = 0; k < K; k++) {
      const th = ph + k * dk, th2 = th + dk * 0.5;
      Pr(R, th, -RIM); put(FO, k); Pr(RI, th2, -RIM); put(FI, k);
      Pr(R, th, RIM); put(BO, k); Pr(RI, th2, RIM); put(BI, k);
    }
    for (let j = 0; j < NSP; j++) {
      const th = ph + (j + 0.5) * U.TAU / NSP;
      Pr(RI, th, -RIM); put(FS, j); Pr(RI, th, RIM); put(BS, j);
      Pr(RH, th - DEL, -HUB); put(FH, j * 2); Pr(RH, th + DEL, -HUB); put(FH, j * 2 + 1);
      Pr(RH, th - DEL, HUB); put(BH, j * 2); Pr(RH, th + DEL, HUB); put(BH, j * 2 + 1);
    }
    for (let i = 0; i < NG; i++) {
      const th = ph + i * U.TAU / NG;
      Pr(RP, th, 0); put(GP, i); Pr(RP, th, -RIM); put(GF, i); Pr(RP, th, RIM); put(GB, i);
    }
    const bb = WH.bbox; bb.x0 = bb.y0 = 1e9; bb.x1 = bb.y1 = -1e9;
    for (let k = 0; k < K; k += 3) {
      const x = FO.x[k], y = FO.y[k], x2 = BO.x[k], y2 = BO.y[k];
      if (x < bb.x0) bb.x0 = x; if (x > bb.x1) bb.x1 = x; if (y < bb.y0) bb.y0 = y; if (y > bb.y1) bb.y1 = y;
      if (x2 < bb.x0) bb.x0 = x2; if (x2 > bb.x1) bb.x1 = x2; if (y2 < bb.y0) bb.y0 = y2; if (y2 > bb.y1) bb.y1 = y2;
    }
  }

  /* ---------- ゴンドラ ---------- */
  const GCOL = [[232, 70, 62], [246, 156, 46], [244, 208, 60], [92, 190, 92], [44, 178, 176], [62, 126, 216], [146, 92, 204], [236, 110, 168]];
  const gond = [];
  for (let i = 0; i < NG; i++) gond.push({ c: i % 8, a: 0, v: 0, lit: 0, litT: -1, flash: 0, th: 0, wob: 0, tilt: 0, tiltT: 0 });
  WH.gond = gond;
  let gk = 10, spr = [], sprS = -1, sprG = -1;
  const GW = 3.5, GHt = 4.1, GPX = 1.75, GPY = 0.18;

  function rr(c, x, y, w2, h, r) {
    r = Math.min(r, w2 / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w2 - r, y); c.quadraticCurveTo(x + w2, y, x + w2, y + r);
    c.lineTo(x + w2, y + h - r); c.quadraticCurveTo(x + w2, y + h, x + w2 - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  /* ゴンドラの絵（前の面＋右の横の面）。lit：中の明かり */
  function drawGondola(c, ci, lit, S, skyP) {
    const k = gk;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(k, 0, 0, k, GPX * k, GPY * k);
    const wf = 2.45 * Math.cos(PSI), ds = 1.05 * Math.sin(PSI);
    const fx0 = -wf / 2 - ds, fx1 = wf / 2 - ds, sx1 = wf / 2 + ds;
    const body = GCOL[ci].map((v) => v / 255);
    const ndlF = 0.6, ndlS = -0.5;
    const night = U.sstep(0.6, 1, S);
    const fcol = shade(body, ndlF), scol = shade(body, ndlS, 0.95);
    const roofF = shade(body.map((v) => v * 0.78), 0.75), roofS = shade(body.map((v) => v * 0.7), -0.2, 0.75);
    const trim = shade(STEEL, ndlF), trimS = shade(STEEL, ndlS, 0.8);
    /* つり下げの金具 */
    c.fillStyle = U.rgb(shade([0.55, 0.56, 0.6], 0.5));
    c.fillRect(-0.08, 0, 0.16, 0.62);
    c.beginPath(); c.arc(0, 0, 0.2, 0, U.TAU); c.fill();
    c.strokeStyle = c.fillStyle; c.lineWidth = 0.11;
    c.beginPath(); c.moveTo(fx0 + 0.25, 0.85); c.quadraticCurveTo(fx0 + 0.3, 0.3, 0, 0.32); c.quadraticCurveTo(sx1 - 0.3, 0.3, sx1 - 0.2, 0.85); c.stroke();
    /* 屋根（まるい） */
    c.fillStyle = U.rgb(roofS);
    c.beginPath(); c.moveTo(fx1, 0.95); c.quadraticCurveTo(fx1 + 0.05, 0.62, fx1 + 0.3, 0.6); c.lineTo(sx1 - 0.25, 0.62); c.quadraticCurveTo(sx1, 0.68, sx1, 0.95); c.closePath(); c.fill();
    c.fillStyle = U.rgb(roofF);
    c.beginPath(); c.moveTo(fx0, 0.97); c.quadraticCurveTo(fx0 + 0.05, 0.6, fx0 + 0.5, 0.56); c.lineTo(fx1 - 0.15, 0.56); c.quadraticCurveTo(fx1 + 0.12, 0.6, fx1 + 0.12, 0.97); c.closePath(); c.fill();
    /* 屋根のつや */
    c.fillStyle = U.rgb(shade([1, 1, 1], 0.9), 0.22 * (1 - night));
    c.beginPath(); c.ellipse(fx0 + wf * 0.42, 0.66, wf * 0.3, 0.06, 0, 0, U.TAU); c.fill();
    /* 横の面 */
    c.fillStyle = U.rgb(scol); rr(c, fx1 - 0.2, 0.9, sx1 - fx1 + 0.2, 2.75, 0.42); c.fill();
    /* 前の面 */
    c.fillStyle = U.rgb(fcol); rr(c, fx0, 0.9, wf, 2.75, 0.45); c.fill();
    /* 白いふち（屋根の下） */
    c.fillStyle = U.rgb(trim); c.fillRect(fx0 + 0.05, 0.92, wf - 0.1, 0.13);
    c.fillStyle = U.rgb(trimS); c.fillRect(fx1, 0.92, sx1 - fx1 - 0.08, 0.13);
    /* 窓 */
    const gy0 = 1.14, gy1 = 2.6;
    let gTop, gBot;
    if (lit) { gTop = [255, 222, 160]; gBot = [226, 146, 76]; }
    else {
      gTop = U.mix(U.mix(skyP.zen, skyP.horA, 0.55), [255, 255, 255], 0.12 * (1 - night));
      gBot = U.mul(U.mix(skyP.zen, [20, 24, 40], 0.4), 0.7);
    }
    let gr = c.createLinearGradient(0, gy0, 0, gy1);
    gr.addColorStop(0, U.rgb(gTop)); gr.addColorStop(1, U.rgb(gBot));
    c.fillStyle = gr; rr(c, fx0 + 0.2, gy0, wf - 0.4, gy1 - gy0, 0.28); c.fill();
    gr = c.createLinearGradient(0, gy0, 0, gy1);
    gr.addColorStop(0, U.rgb(U.mul(gTop, lit ? 0.92 : 0.8))); gr.addColorStop(1, U.rgb(U.mul(gBot, lit ? 0.85 : 0.75)));
    c.fillStyle = gr; rr(c, fx1 + 0.06, gy0 + 0.04, sx1 - fx1 - 0.24, gy1 - gy0 - 0.08, 0.16); c.fill();
    if (lit) {
      /* 中の人影（すわっている頭のかたち）と座席 */
      c.fillStyle = 'rgba(120,70,40,0.55)';
      c.fillRect(fx0 + 0.25, 2.25, wf - 0.5, 0.35);
      c.fillStyle = 'rgba(90,52,34,0.6)';
      c.beginPath(); c.arc(fx0 + wf * 0.32, 2.0, 0.2, 0, U.TAU); c.arc(fx0 + wf * 0.68, 2.05, 0.17, 0, U.TAU); c.fill();
    } else if (S < 0.5) {
      /* 空がうつるつや（ななめの光） */
      c.fillStyle = 'rgba(255,255,255,' + (0.13 * (1 - U.sstep(0.15, 0.5, S))).toFixed(3) + ')';
      c.beginPath(); c.moveTo(fx0 + 0.35, gy1 - 0.1); c.lineTo(fx0 + 0.75, gy0 + 0.05); c.lineTo(fx0 + 0.98, gy0 + 0.05); c.lineTo(fx0 + 0.58, gy1 - 0.1); c.closePath(); c.fill();
    }
    /* 窓のまんなかの柱 */
    c.fillStyle = U.rgb(trim); c.fillRect(fx0 + wf / 2 - 0.05, gy0, 0.1, gy1 - gy0);
    /* 下のおび（少し濃い色） */
    c.fillStyle = U.rgb(U.mul(fcol, 0.78)); rr(c, fx0, 3.0, wf, 0.65, 0.4); c.fill();
    c.fillStyle = U.rgb(U.mul(scol, 0.8)); rr(c, fx1 - 0.15, 3.0, sx1 - fx1 + 0.15, 0.62, 0.35); c.fill();
    c.fillStyle = U.rgb(trim, 0.85); c.fillRect(fx0 + 0.1, 2.88, wf - 0.2, 0.08);
  }
  function buildSprites(S, skyP) {
    const nk = Math.max(6, Math.ceil(cam.f / (CZ - R * 0.5) * V.dpr * 1.05));
    if (nk !== gk || spr.length === 0) {
      gk = nk; spr = [];
      for (let i = 0; i < 16; i++) spr.push(U.canvas(GW * gk, GHt * gk));
    }
    for (let ci = 0; ci < 8; ci++) {
      drawGondola(spr[ci * 2].getContext('2d'), ci, false, S, skyP);
      drawGondola(spr[ci * 2 + 1].getContext('2d'), ci, true, S, skyP);
    }
    sprS = S; sprG = gk;
  }

  /* ---------- ゆれ（振り子） ---------- */
  let windT = 0;
  WH.update = function (dt, t, omegaDot) {
    WH.angle -= WH.omega * dt;
    windT += dt;
    const om = WH.omega, Lp = 2.1, damp = 0.55;
    for (let i = 0; i < NG; i++) {
      const G = gond[i];
      const th = WH.angle + i * U.TAU / NG;
      G.th = th;
      /* 軸の加速度（観覧車の面の中、時計まわり：角度が減る） */
      const at = -RP * omegaDot, ac = RP * om * om;
      const ax = -Math.sin(th) * at - Math.cos(th) * ac, ay = Math.cos(th) * at - Math.sin(th) * ac;
      /* そよ風 */
      const wind = 0.05 * (U.noise(windT * 0.35 + i * 3.7, 1.3) - 0.5);
      let acc = (-ax * Math.cos(G.a) - (9.8 + ay) * Math.sin(G.a)) / Lp + wind - damp * G.v;
      /* ゆれが止まらないゴンドラ（安全停止のとき）：ゆれの大きさを保つ */
      if (G.wob > 0) {
        const amp = 0.36 * G.wob, w0 = 2.16, E = G.a * G.a + (G.v / w0) * (G.v / w0);
        acc += damp * G.v + 1.6 * (amp * amp - E) / (amp * amp) * G.v;
        if (E < 0.0004) G.v += 0.3;
      }
      G.v += acc * dt; G.a += G.v * dt;
      /* 大きくゆれすぎない（ゴンドラがひっくり返らない） */
      if (G.a > 1.0) { G.a = 1.0; G.v = -Math.abs(G.v) * 0.3; } else if (G.a < -1.0) { G.a = -1.0; G.v = Math.abs(G.v) * 0.3; }
      G.tilt += (G.tiltT - G.tilt) * Math.min(1, dt * (G.tiltT ? 2.5 : 5));
      if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 1.2);
    }
  };
  WH.push = function (i, k) { gond[i].v += k; };

  /* さわった場所にいちばん近いゴンドラ */
  WH.nearest = function (sx, sy, filter) {
    let best = -1, bd = 1e18;
    for (let i = 0; i < NG; i++) {
      if (filter && !filter(gond[i])) continue;
      const dx = GP.x[i] - sx, dy = GP.y[i] + GP.s[i] * 2 - sy, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    return { i: best, d: Math.sqrt(bd) };
  };
  /* はじめの合図：観覧車の面の上の光の輪（半径 fr、0〜1） */
  WH.hintRing = function (ctx, fr, a, lw, col) {
    ctx.strokeStyle = 'rgba(' + col + ',' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) { Pr(R * fr, i / 48 * U.TAU, -RIM - 0.3); if (i) ctx.lineTo(o.x, o.y); else ctx.moveTo(o.x, o.y); }
    ctx.stroke();
  };
  WH.hub = function () { Pr(0, 0, -HUB); return { x: o.x, y: o.y, s: o.s, r: R * o.s }; };
  /* 観覧車の面の上の点（半径の割合 fr、角度 th） */
  WH.pt = function (fr, th) { Pr(R * fr, th, -RIM - 0.3); return { x: o.x, y: o.y, s: o.s }; };
  /* ゴンドラの画面の位置（つり下げの軸と、箱のまんなか） */
  WH.gpos = function (i) { const s = GP.s[i]; return { x: GP.x[i], y: GP.y[i], s: s, cx: GP.x[i] - Math.sin(gond[i].a * 0.9 + gond[i].tilt) * s * 2, cy: GP.y[i] + Math.cos(gond[i].a * 0.9 + gond[i].tilt) * s * 2 }; };
  /* いちばん上（下）に近いゴンドラと、上までの角度 */
  WH.topIdx = function () {
    let best = 0, bo = 9;
    for (let i = 0; i < NG; i++) { const d = U.adiff(WH.angle + i * U.TAU / NG, Math.PI / 2); if (Math.abs(d) < Math.abs(bo)) { bo = d; best = i; } }
    return { i: best, off: bo };
  };
  WH.bottomIdx = function () {
    let best = 0, bo = 9;
    for (let i = 0; i < NG; i++) { const d = Math.abs(U.adiff(WH.angle + i * U.TAU / NG, -Math.PI / 2)); if (d < bo) { bo = d; best = i; } }
    return best;
  };
  /* さわった場所が、明かりの8つの区画のどれか */
  WH.sectorAt = function (sx, sy) {
    const hb = WH.hub(), th = Math.atan2(-(sy - hb.y), sx - hb.x);
    return Math.floor(U.fract((th - WH.angle) / U.TAU) * 8) % 8;
  };
  /* 乗り場のランプ（さわれる所） */
  WH.lamp = { x: -999, y: -999, s: 1, push: -9, shake: -9, mode: 'green', box: [0, 0, 0, 0] };
  WH.stationHit = function (sx, sy) {
    const L = WH.lamp, r = Math.max(46, 2.6 * L.s), b = L.box;
    if (Math.hypot(sx - L.x, sy - L.y) < r || Math.hypot(sx - L.hx, sy - L.hy) < r) return true;
    return sx > b[0] - 8 && sx < b[2] + 8 && sy > b[1] - 8 && sy < b[3] + 6;
  };

  /* ---------- 線をまとめて描く ---------- */
  let simple = false;
  function strokeTube(ctx, build, lit, dark, wdt, offs) {
    if (simple) { ctx.lineWidth = wdt; ctx.strokeStyle = lit; ctx.beginPath(); build(); ctx.stroke(); return; }
    ctx.lineWidth = wdt * 1.15; ctx.strokeStyle = dark;
    ctx.save(); ctx.translate(offs * 0.35, offs * 0.2); ctx.beginPath(); build(); ctx.stroke(); ctx.restore();
    ctx.lineWidth = wdt * 0.72; ctx.strokeStyle = lit;
    ctx.save(); ctx.translate(-offs * 0.25, -offs * 0.05); ctx.beginPath(); build(); ctx.stroke(); ctx.restore();
  }
  function poly(A, n, close) {
    return function () {
      const c = WH.ctx;
      c.moveTo(A.x[0], A.y[0]);
      for (let i = 1; i < n; i++) c.lineTo(A.x[i], A.y[i]);
      if (close) c.closePath();
    };
  }

  function drawRim(ctx, side, cols) {
    const O = side ? BO : FO, I = side ? BI : FI, s = cam.f / CZ;
    const lit = cols.lit, dark = cols.dark;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    /* トラスのななめ材 */
    ctx.lineWidth = Math.max(0.7, 0.16 * s); ctx.strokeStyle = cols.mid;
    ctx.beginPath();
    for (let k = 0; k < K; k++) {
      const k1 = (k + 1) % K;
      ctx.moveTo(O.x[k], O.y[k]); ctx.lineTo(I.x[k], I.y[k]); ctx.lineTo(O.x[k1], O.y[k1]);
    }
    ctx.stroke();
    /* 内側と外側の弦材 */
    /* 内側の弦材は1本で、外側の弦材だけ日の当たる明るい線を重ねる（線を描く回数を減らす） */
    ctx.lineWidth = Math.max(0.9, 0.3 * s); ctx.strokeStyle = cols.mid;
    ctx.beginPath(); poly(I, K, true)(); ctx.stroke();
    strokeTube(ctx, poly(O, K, true), lit, dark, Math.max(1.1, 0.42 * s), Math.max(0.6, 0.16 * s));
  }
  function drawSpokes(ctx, side, col) {
    const Hh = side ? BH : FH, Sx = side ? BS : FS, s = cam.f / CZ;
    ctx.lineWidth = Math.max(0.55, 0.085 * s); ctx.strokeStyle = col;
    ctx.beginPath();
    for (let j = 0; j < NSP; j++) {
      ctx.moveTo(Hh.x[j * 2], Hh.y[j * 2]); ctx.lineTo(Sx.x[j], Sx.y[j]);
      ctx.moveTo(Hh.x[j * 2 + 1], Hh.y[j * 2 + 1]); ctx.lineTo(Sx.x[j], Sx.y[j]);
    }
    ctx.stroke();
  }
  /* 前と後ろのリムをつなぐ材（ゴンドラの軸・ななめ材） */
  function drawTies(ctx, col, col2) {
    const s = cam.f / CZ;
    ctx.lineWidth = Math.max(0.6, 0.12 * s); ctx.strokeStyle = col2;
    ctx.beginPath();
    for (let k = 0; k < K; k += 3) {
      const k1 = (k + 3) % K;
      ctx.moveTo(FO.x[k], FO.y[k]); ctx.lineTo(BO.x[k1], BO.y[k1]);
    }
    ctx.stroke();
    ctx.lineWidth = Math.max(0.8, 0.22 * s); ctx.strokeStyle = col;
    ctx.beginPath();
    for (let i = 0; i < NG; i++) { ctx.moveTo(GF.x[i], GF.y[i]); ctx.lineTo(GB.x[i], GB.y[i]); }
    ctx.stroke();
  }

  /* 太い管（脚など）：画面の2点の間を、はばを変えながら */
  function tube(ctx, x0, y0, w0, x1, y1, w1, lit, dark) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2); ctx.lineTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2);
    ctx.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2); ctx.lineTo(x0 - nx * w0 / 2, y0 - ny * w0 / 2); ctx.closePath(); ctx.fill();
    /* 日の当たる左がわ */
    const sg = nx < 0 ? 1 : -1;
    ctx.fillStyle = lit;
    ctx.beginPath();
    ctx.moveTo(x0 + sg * nx * w0 / 2, y0 + sg * ny * w0 / 2); ctx.lineTo(x1 + sg * nx * w1 / 2, y1 + sg * ny * w1 / 2);
    ctx.lineTo(x1 - sg * nx * w1 * 0.1, y1 - sg * ny * w1 * 0.1); ctx.lineTo(x0 - sg * nx * w0 * 0.1, y0 - sg * ny * w0 * 0.1); ctx.closePath(); ctx.fill();
  }
  const LEGU = 17.5, LEGA = 3.4;
  function legPts(sideA, sgnU) {
    const a0 = sideA * AX, a1 = sideA * (AX + LEGA);
    P(0, CY, a0); const x0 = o.x, y0 = o.y, s0 = o.s;
    P(sgnU * LEGU, 0, a1); const x1 = o.x, y1 = o.y, s1 = o.s;
    return [x0, y0, s0, x1, y1, s1];
  }
  function drawFrame(ctx, sideA, cols) {
    const Lp = legPts(sideA, -1), Rp = legPts(sideA, 1);
    /* 横のつなぎ */
    ctx.lineCap = 'butt';
    for (const hf of [0.28, 0.62]) {
      const ax = U.lerp(Lp[3], Lp[0], hf), ay = U.lerp(Lp[4], Lp[1], hf), bx = U.lerp(Rp[3], Rp[0], hf), by = U.lerp(Rp[4], Rp[1], hf);
      const s = U.lerp(Lp[5], Lp[2], hf);
      tube(ctx, ax, ay, 0.5 * s, bx, by, 0.5 * s, cols.lit, cols.dark);
    }
    for (const p of [Lp, Rp]) tube(ctx, p[3], p[4], 1.25 * p[5], p[0], p[1], 0.85 * p[2], cols.lit, cols.dark);
    /* 軸受け */
    ctx.fillStyle = cols.dark;
    ctx.beginPath(); ctx.arc(Lp[0], Lp[1], 1.15 * Lp[2], 0, U.TAU); ctx.fill();
    /* 足もとの台 */
    for (const p of [Lp, Rp]) { ctx.fillStyle = cols.base; ctx.fillRect(p[3] - 1.3 * p[5], p[4] - 0.7 * p[5], 2.6 * p[5], 0.8 * p[5]); }
  }

  /* ハブ（軸の太い筒）と軸 */
  function disc(ctx, r, a, n) {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) { const th = i / n * U.TAU; Pr(r, th, a); if (i) ctx.lineTo(o.x, o.y); else ctx.moveTo(o.x, o.y); }
    ctx.closePath();
  }
  /* 点の集まりの外形（凸包） */
  const hullPts = [];
  function hull(pts) {
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o2, a, b) => (a[0] - o2[0]) * (b[1] - o2[1]) - (a[1] - o2[1]) * (b[0] - o2[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }
  function drawHub(ctx, cols) {
    /* 軸（前後の脚の上の軸受けまで） */
    P(0, CY, -AX); const ax0 = o.x, ay0 = o.y, as0 = o.s;
    P(0, CY, AX); const ax1 = o.x, ay1 = o.y, as1 = o.s;
    tube(ctx, ax1, ay1, 0.9 * as1, ax0, ay0, 0.9 * as0, cols.lit, cols.dark);
    /* 太い筒（前後の円の外形） */
    hullPts.length = 0;
    for (let i = 0; i < 20; i++) {
      const th = i / 20 * U.TAU;
      Pr(2.0, th, HUB); hullPts.push([o.x, o.y]); Pr(2.0, th, -HUB); hullPts.push([o.x, o.y]);
    }
    const hp = hull(hullPts);
    P(0, CY + 2, 0); const gy0 = o.y; P(0, CY - 2, 0); const gy1 = o.y;
    const gr = ctx.createLinearGradient(0, gy0, 0, gy1);
    gr.addColorStop(0, cols.lit); gr.addColorStop(0.45, cols.mid); gr.addColorStop(1, cols.dark);
    ctx.fillStyle = gr;
    ctx.beginPath(); hp.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill();
    /* 前のつば（ケーブルの付け根の円盤） */
    ctx.fillStyle = cols.lit; disc(ctx, 2.35, -HUB, 24); ctx.fill();
    ctx.strokeStyle = cols.dark; ctx.lineWidth = Math.max(0.6, 0.12 * as0); disc(ctx, 2.35, -HUB, 24); ctx.stroke();
    ctx.fillStyle = cols.mid; disc(ctx, 1.2, -HUB - 0.2, 16); ctx.fill();
    ctx.fillStyle = cols.dark; disc(ctx, 0.5, -HUB - 0.35, 12); ctx.fill();
  }

  /* ---------- 乗り場（箱を組み合わせる） ---------- */
  function box(ctx, u0, u1, y0, y1, a0, a1, cF, cS, cT) {
    /* 見える面：手前（a0）、右（u1）、上（目より低いとき） */
    const corner = (u, y, a) => { P(u, y, a); return [o.x, o.y]; };
    const A = corner(u0, y0, a0), B = corner(u1, y0, a0), Cc = corner(u1, y1, a0), D = corner(u0, y1, a0);
    const E = corner(u1, y0, a1), F = corner(u1, y1, a1), G = corner(u0, y1, a1);
    /* 右の面が見えるか（カメラが右の面の外側にいるか） */
    const fx = (u1 * UX + ((a0 + a1) / 2) * NX), fz = CZ + u1 * UZ + ((a0 + a1) / 2) * NZ;
    if (cS && (-fx) * UX + (-fz) * UZ > 0) { ctx.fillStyle = cS; quad(ctx, B, E, F, Cc); }
    if (cT && y1 < cam.eye) { ctx.fillStyle = cT; quad(ctx, D, Cc, F, G); }
    ctx.fillStyle = cF; quad(ctx, A, B, Cc, D);
    return { A: A, B: B, C: Cc, D: D };
  }
  function quad(ctx, a, b, c, d) {
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
  }
  function drawStation(ctx, S, lightsK) {
    const wall = [0.93, 0.89, 0.8], roof = [0.62, 0.22, 0.2], deck = [0.6, 0.6, 0.64];
    const cF = (a, k) => U.rgb(shade(a, 0.6, k)), cS = (a) => U.rgb(shade(a, -0.4, 0.8));
    /* 乗り場の台 */
    box(ctx, -8.5, 8.5, 0, 1.35, -4.6, 4.6, cF(deck), cS(deck), U.rgb(shade(deck, 0.3, 1.05)));
    /* 手すり */
    P(-8.3, 1.35, -4.5); const r0x = o.x, r0y = o.y, rs = o.s; P(8.3, 1.35, -4.5); const r1x = o.x, r1y = o.y;
    ctx.strokeStyle = U.rgb(shade(STEEL, 0.6)); ctx.lineWidth = Math.max(0.6, 0.08 * rs);
    ctx.beginPath(); ctx.moveTo(r0x, r0y - 1.0 * rs); ctx.lineTo(r1x, r1y - 1.0 * rs);
    for (let i = 0; i <= 12; i++) { const x = U.lerp(r0x, r1x, i / 12), y = U.lerp(r0y, r1y, i / 12); ctx.moveTo(x, y); ctx.lineTo(x, y - 1.0 * rs); }
    ctx.stroke();
    /* 階段（右） */
    ctx.fillStyle = cF(deck, 0.9);
    for (let i = 0; i < 5; i++) box(ctx, 8.5 + i * 0.7, 9.2 + i * 0.7, 0, 1.35 - i * 0.27, -4.2, -1.2, cF(deck, 0.95 - i * 0.02), cS(deck), null);
    /* 切符売り場の建物（左） */
    const bq = box(ctx, -16.5, -8.8, 0, 3.6, -4.2, 3.0, cF(wall), cS(wall), null);
    WH.lamp.box = [Math.min(bq.A[0], bq.D[0]), Math.min(bq.C[1], bq.D[1]) - 0.6 * (bq.A[1] - bq.D[1]) / 3.6, Math.max(bq.B[0], bq.C[0]), Math.max(bq.A[1], bq.B[1])];
    /* 屋根 */
    box(ctx, -17.1, -8.3, 3.6, 4.15, -4.8, 3.4, cF(roof), cS(roof), null);
    /* 窓（夜は明るい） */
    const wl = Math.max(U.sstep(0.45, 0.8, S), lightsK);
    for (let i = 0; i < 3; i++) {
      const u0 = -15.8 + i * 2.4, u1 = u0 + 1.6;
      P(u0, 2.6, -4.25); const ax = o.x, ay = o.y; P(u1, 1.2, -4.25); const bx = o.x, by = o.y;
      const glass = U.mix(shade([0.3, 0.36, 0.45], 0.5), [255, 214, 150], wl);
      ctx.fillStyle = U.rgb(glass); ctx.fillRect(ax, ay, bx - ax, by - ay);
    }
    /* 屋根の上の小さな旗 */
    const fl = [[0.95, 0.3, 0.3], [0.98, 0.82, 0.25], [0.3, 0.6, 0.95]];
    for (let i = 0; i < 3; i++) {
      P(-15.5 + i * 3, 4.15, -4.0); const px = o.x, py = o.y, ps = o.s;
      ctx.strokeStyle = U.rgb(shade(STEEL, 0.5)); ctx.lineWidth = Math.max(0.5, 0.07 * ps);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 2.6 * ps); ctx.stroke();
      const wv = Math.sin(WH.time * 3 + i) * 0.15;
      ctx.fillStyle = U.rgb(shade(fl[i], 0.7));
      ctx.beginPath(); ctx.moveTo(px, py - 2.6 * ps); ctx.lineTo(px + 1.2 * ps, py - (2.35 + wv) * ps); ctx.lineTo(px, py - 2.05 * ps); ctx.closePath(); ctx.fill();
    }
  }

  /* ---------- 乗り場の操作ランプ（信号のような柱と、大きなボタン） ---------- */
  const LAMPC = { green: [90, 232, 120], yellow: [255, 206, 60], ready: [110, 255, 150], orange: [255, 150, 64], off: [130, 150, 255] };
  function drawLamp(ctx, gctx, gs, t) {
    const L = WH.lamp, Gm = KR.game;
    let mode = 'green', col, k = 1;
    const F = Gm && Gm.fail;
    if (F && F.type === 'safety') mode = F.ready ? 'ready' : 'yellow';
    else if (F) mode = 'orange';
    else if (Gm && Gm.lightsOff) mode = 'off';
    else if (Gm && Gm.lightsT >= 0 && Gm.phase !== 'turn') mode = 'night';
    else if (Gm && Gm.zone === 2) mode = 'yellow';
    L.mode = mode;
    if (mode === 'night') col = U.hsv(t * 0.08, 0.55, 1);
    else col = LAMPC[mode];
    if (mode === 'yellow' && F) k = 0.35 + 0.65 * (Math.sin(t * 6.3) > 0 ? 1 : 0);
    else if (mode === 'yellow') k = 0.7 + 0.3 * Math.sin(t * 5);
    else if (mode === 'ready') k = 0.6 + 0.4 * Math.sin(t * 9);
    else if (mode === 'orange') k = 0.45 + 0.55 * (Math.sin(t * 3.5) > 0 ? 1 : 0);
    const sh = t - L.shake < 0.6 ? Math.sin(t * 45) * 3 * (1 - (t - L.shake) / 0.6) : 0;
    const pushK = U.clamp(1 - (t - L.push) / 0.3, 0, 1);
    P(-7.4, 0, -5.6); const bx = o.x + sh, by = o.y, s = o.s;
    L.s = s;
    /* 柱 */
    ctx.fillStyle = U.rgb(shade([0.3, 0.32, 0.36], 0.5));
    ctx.fillRect(bx - 0.12 * s, by - 6.2 * s, 0.24 * s, 6.2 * s);
    /* ボタンの箱 */
    ctx.fillStyle = U.rgb(shade([0.92, 0.9, 0.84], 0.6));
    rr(ctx, bx - 0.55 * s, by - 2.1 * s, 1.1 * s, 1.0 * s, 0.15 * s); ctx.fill();
    ctx.fillStyle = U.rgb(U.mix(shade([0.85, 0.22, 0.2], 0.6), [255, 120, 110], pushK * 0.6));
    ctx.beginPath(); ctx.arc(bx, by - (1.6 - 0.05 * pushK) * s, 0.3 * s, 0, U.TAU); ctx.fill();
    /* ランプ（まるい頭） */
    const hy = by - 6.9 * s, hr = 1.05 * s;
    ctx.fillStyle = U.rgb(shade([0.25, 0.27, 0.3], 0.5));
    ctx.beginPath(); ctx.arc(bx, hy, hr * 1.25, 0, U.TAU); ctx.fill();
    /* ひさし */
    ctx.beginPath(); ctx.ellipse(bx, hy - hr * 0.95, hr * 1.4, hr * 0.32, 0, Math.PI, U.TAU); ctx.fill();
    const lc = U.mix(U.mul(col, 0.35), col, k);
    ctx.fillStyle = U.rgb(U.mix(lc, [255, 255, 255], 0.25 * k));
    ctx.beginPath(); ctx.arc(bx, hy, hr, 0, U.TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.35 * k).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(bx - hr * 0.3, hy - hr * 0.3, hr * 0.32, 0, U.TAU); ctx.fill();
    gctx.fillStyle = U.rgb(col, 0.5 * k);
    gctx.beginPath(); gctx.arc(bx * gs, hy * gs, hr * 2.6 * gs + 1, 0, U.TAU); gctx.fill();
    L.x = bx; L.y = by - 4 * s; L.hx = bx; L.hy = hy; L.hr = hr; L.col = col; L.k = k;
  }

  /* ---------- 夜の明かり ---------- */
  const PAL = [[255, 46, 70], [255, 140, 26], [255, 222, 46], [70, 240, 90], [40, 220, 255], [60, 100, 255], [160, 80, 255], [255, 70, 210], [255, 150, 200], [255, 255, 255], [255, 206, 140], [170, 220, 255]];
  const NC = PAL.length, NLV = 5;
  const PALs = PAL.map((c) => U.rgb(c)), CORE = PAL.map((c) => U.mix(c, [255, 255, 255], 0.5));
  const buckets = [], gbuckets = [];
  for (let i = 0; i < NC * NLV; i++) { buckets.push([]); gbuckets.push([]); }
  const LV = [0, 0.25, 0.5, 0.75, 1];
  WH.lights = { on: 0, t0: -1, pat: 0, patT: 0, next: 1, wipe: 1, waves: [], grade: 'norm', dark: null, wake: [], offK: 1, offT: 1 };
  const RB = [0, 1, 2, 3, 4, 5, 6, 7];
  /* 模様：色の番号と明るさ（0〜4）を返す。f：角度（0〜1、観覧車と一緒に回る）、r：半径の割合 */
  const out = { c: 0, l: 0 };
  function pattern(p, f, r, t, id) {
    switch (p) {
      case 0: { /* 虹がゆっくり回る */
        out.c = RB[Math.floor(U.fract(f + t * 0.025) * 8) % 8]; out.l = 4; break;
      }
      case 1: { /* まんなかから外へ広がる色の輪 */
        const q = U.fract(r * 1.25 - t * 0.32);
        out.c = [7, 6, 5, 4, 3, 2][Math.floor(q * 6) % 6]; out.l = q % (1 / 6) < 0.13 ? 3 : 4; break;
      }
      case 2: { /* うずまき */
        const q = U.fract(f * 2 + r * 0.7 - t * 0.2);
        out.c = [0, 2, 4, 7][Math.floor(q * 4) % 4]; out.l = 4; break;
      }
      case 3: { /* 白い光にきらきら */
        const h = U.hash(id, Math.floor(t * 5 + U.hash(id, 7) * 5));
        out.c = h < 0.1 ? 9 : 11; out.l = h < 0.1 ? 4 : 2; break;
      }
      case 4: { /* 2色の扇が回る */
        const q = Math.floor(f * 8 + t * 0.6);
        out.c = (q & 1) ? 10 : 7; out.l = 4; break;
      }
      default: { /* ピンクと水色のまだら */
        const q = U.fract(f * 4 - t * 0.15 + r * 0.3);
        out.c = q < 0.5 ? 8 : 4; out.l = 3 + ((q * 8) & 1); break;
      }
    }
    return out;
  }
  const NPAT = 6;
  /* 点灯の順番：ハブ → ケーブルが外へ → リムが上から一周 */
  function onLevel(T, r, fTop) {
    if (T < 0) return 0;
    const ton = r < 0.99 ? 0.2 + r * 1.5 : 1.75 + fTop * 1.25;
    const d = T - ton;
    if (d < 0) return 0;
    return d < 0.18 ? 2 : 1; /* 2：点いた瞬間の白い光 */
  }
  function evalLight(f, r, t, id, fTop, sideK) {
    const Ls = WH.lights, T = (t - Ls.t0) * (Ls.grade === 'big' ? 1.7 : 1);
    const on = onLevel(T, r, fTop);
    if (on === 0) { out.c = 0; out.l = 0; return out; }
    if (on === 2) { out.c = 9; out.l = 4; return out; }
    /* 寝ぼけた区画：ときどきチカッとするだけ。起きた瞬間は白く光る */
    const sec = Math.floor(f * 8) % 8;
    if (Ls.wake[sec] !== undefined && t - Ls.wake[sec] < 0.4) { out.c = 9; out.l = 4; return out; }
    if (Ls.dark && Ls.dark[sec]) {
      const h = U.hash(sec * 7 + 3, Math.floor(t * 6));
      if (h < 0.16) { out.c = 10; out.l = r > 0.5 ? 2 : 1; } else { out.c = 0; out.l = 0; }
      return out;
    }
    /* 模様の切りかえ：新しい模様が上からぐるっと広がる */
    let p = Ls.pat;
    if (Ls.wipe < 1) {
      const key = (Ls.pat & 1) ? r : fTop;
      if (key < Ls.wipe) p = Ls.pat; else p = Ls.prev;
    }
    pattern(p, f, r, t, id);
    /* さわったときの波 */
    for (const wv of Ls.waves) {
      const rr2 = (t - wv.t0) * 0.85;
      if (Math.abs(r - rr2) < 0.085) { out.c = wv.c; out.l = 4; }
    }
    if (sideK < 1 && out.l > 1) out.l -= 1;
    return out;
  }
  /* g：にじみにも入れるか（まんなかは線が集まって白くとびやすいので入れない） */
  function addSeg(c, l, x0, y0, x1, y1, gl) {
    if (l <= 0) return;
    buckets[c * NLV + l].push(x0, y0, x1, y1);
    if (gl) gbuckets[c * NLV + l].push(x0, y0, x1, y1);
  }
  /* 角度 th の「上からの距離」0〜1 */
  function fTopOf(th) { return Math.abs(U.adiff(th, Math.PI / 2)) / Math.PI; }

  function collectLights(t, side) {
    const ph = WH.angle, Hh = side ? BH : FH, Sx = side ? BS : FS, O = side ? BO : FO;
    const sideK = side ? 0.8 : 1, NSEG = 6;
    /* ケーブル */
    for (let j = 0; j < NSP; j++) {
      const f = (j + 0.5) / NSP, th = ph + f * U.TAU, ft = fTopOf(th);
      for (let d = 0; d < 2; d++) {
        const hx = Hh.x[j * 2 + d], hy = Hh.y[j * 2 + d], ex = Sx.x[j], ey = Sx.y[j];
        /* 同じ色・明るさが続くところは1本の線にまとめる */
        let rc = -1, rl = 0, rg = false, rt0 = 0, rt1 = 0;
        for (let q = 0; q <= NSEG; q++) {
          let c = -2, lv = 0, gl = false, t0 = 0, t1 = 0;
          if (q < NSEG) {
            t0 = 0.16 + 0.84 * q / NSEG; t1 = 0.16 + 0.84 * (q + 1) / NSEG;
            const rm = (t0 + t1) * 0.5;
            const L2 = evalLight(f, rm * 0.96, t, j * 13 + d * 7 + q + side * 991, ft, sideK);
            c = L2.c; gl = rm > 0.42;
            lv = L2.l <= 0 ? 0 : rm < 0.32 ? Math.max(1, L2.l - 2) : rm < 0.5 ? Math.max(1, L2.l - 1) : L2.l;
          }
          if (c === rc && lv === rl && gl === rg) { rt1 = t1; continue; }
          if (rc >= 0) addSeg(rc, rl, U.lerp(hx, ex, rt0), U.lerp(hy, ey, rt0), U.lerp(hx, ex, rt1), U.lerp(hy, ey, rt1), rg);
          rc = c; rl = lv; rg = gl; rt0 = t0; rt1 = t1;
        }
      }
    }
    /* リムの外側 */
    for (let k = 0; k < K; k++) {
      const k1 = (k + 1) % K, f = (k + 0.5) / K, th = ph + f * U.TAU;
      const L2 = evalLight(f, 1, t, 5000 + k + side * 211, fTopOf(th), sideK);
      addSeg(L2.c, L2.l, O.x[k], O.y[k], O.x[k1], O.y[k1], true);
    }
  }
  function strokeBuckets(ctx, wide, scale, alphaK, core) {
    if (!on(core ? 'lcore' : 'lglow')) return;
    ctx.lineCap = core ? 'butt' : 'round';
    const bk = core ? buckets : gbuckets;
    for (let c = 0; c < NC; c++) {
      for (let l = 1; l < NLV; l++) {
        const b = bk[c * NLV + l]; if (!b.length) continue;
        const col = core ? CORE[c] : PAL[c];
        ctx.strokeStyle = U.rgb(col, LV[l] * alphaK);
        ctx.lineWidth = wide;
        ctx.beginPath();
        for (let i = 0; i < b.length; i += 4) { ctx.moveTo(b[i] * scale, b[i + 1] * scale); ctx.lineTo(b[i + 2] * scale, b[i + 3] * scale); }
        ctx.stroke();
      }
    }
  }
  function clearBuckets() { for (const b of buckets) b.length = 0; for (const b of gbuckets) b.length = 0; }

  /* ハブの花の明かり */
  function hubLights(ctx, gctx, gs, t, k) {
    const Ls = WH.lights, T = t - Ls.t0;
    if (T < 0) return;
    const a = U.clamp(T / 0.3, 0, 1) * k;
    P(0, CY, -HUB - 0.35); const hx = o.x, hy = o.y, hs = o.s;
    const pv = pattern(Ls.pat, U.fract(t * 0.05), 0, t, 1);
    const col = PAL[pv.c];
    gctx.fillStyle = U.rgb(col, 0.3 * a);
    gctx.beginPath(); gctx.arc(hx * gs, hy * gs, 2.4 * hs * gs, 0, U.TAU); gctx.fill();
    ctx.strokeStyle = U.rgb(U.mix(col, [255, 255, 255], 0.5), a);
    ctx.lineWidth = Math.max(1, 0.22 * hs);
    disc(ctx, 2.15, -HUB - 0.2, 24); ctx.stroke();
    /* 花びら */
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const th = WH.angle + i * U.TAU / 12;
      Pr(0.7, th, -HUB - 0.3); ctx.moveTo(o.x, o.y); Pr(1.9, th + 0.12, -HUB - 0.3); ctx.lineTo(o.x, o.y);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
    disc(ctx, 0.5, -HUB - 0.35, 12); ctx.fill();
  }

  /* ---------- 描く ---------- */
  WH.time = 0;
  const OFF = (KR.param('off', '') || '').split(','), on = (k) => OFF.indexOf(k) < 0;
  WH.draw = function (ctx, gctx, gs, S, t, skyP, lightsK) {
    WH.ctx = ctx; WH.time = t;
    const glowK = U.clamp(lightsK, 0, 1);
    /* 照り返しは、ついている明かりの分だけ（寝ぼけた区画・消灯のときは暗く） */
    const Ls0 = WH.lights;
    const darkF = Ls0.dark ? Ls0.dark.filter((d) => d).length / 8 : 0;
    L = lighting(S, glowK * (0.15 + 0.85 * Ls0.offK) * (1 - 0.7 * darkF));
    simple = S > 0.86;
    if (Math.abs(S - sprS) > 0.012 || sprG !== Math.max(6, Math.ceil(cam.f / (CZ - R * 0.5) * V.dpr * 1.05)) || (glowK > 0 && sprS < 0.99 && Math.abs(S - sprS) > 0.004)) buildSprites(S, skyP);
    project();
    const cLit = U.rgb(shade(STEEL, 0.8)), cDark = U.rgb(shade(STEEL, -0.2, 0.78)), cMid = U.rgb(shade(STEEL, 0.25, 0.9));
    const bLit = U.rgb(U.mul(shade(STEEL, 0.75), 0.93)), bDark = U.rgb(U.mul(shade(STEEL, -0.2, 0.74), 0.93)), bMid = U.rgb(U.mul(shade(STEEL, 0.2, 0.86), 0.93));
    const legC = { lit: U.rgb(shade(STEEL, 0.85)), dark: U.rgb(shade(STEEL, -0.1, 0.72)), base: U.rgb(shade([0.6, 0.6, 0.62], 0.4)) };
    const legB = { lit: bLit, dark: bDark, base: legC.base };
    const lightsOn = WH.lights.t0 >= 0 && t >= WH.lights.t0 && on('lights');
    if (lightsOn) clearBuckets();

    /* 後ろ */
    drawFrame(ctx, 1, legB);
    drawSpokes(ctx, 1, U.rgb(U.mul(shade(STEEL, 0.4, 0.85), 0.9), 0.85));
    drawRim(ctx, 1, { lit: bLit, dark: bDark, mid: bMid });
    drawTies(ctx, cMid, bMid);
    /* ゴンドラ */
    for (let i = 0; i < (on('gond') ? NG : 0); i++) {
      const G = gond[i], sc = GP.s[i] / gk;
      const litK = Math.max(G.lit, U.sstep(0.6, 0.95, S) * (lightsOn ? 1 : 0));
      const img = spr[G.c * 2 + (litK > 0.5 ? 1 : 0)];
      const ga = G.a * 0.9 + G.tilt, gc = Math.cos(ga), gsn = Math.sin(ga);
      ctx.setTransform(V.dpr * sc * gc, V.dpr * sc * gsn, -V.dpr * sc * gsn, V.dpr * sc * gc, V.dpr * GP.x[i], V.dpr * GP.y[i]);
      ctx.drawImage(img, -GPX * gk, -GPY * gk);
      if (G.flash > 0.01) {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = G.flash * 0.6;
        ctx.drawImage(img, -GPX * gk, -GPY * gk);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    /* ゴンドラの窓のあかり（にじみ） */
    if (lightsOn || gond.some((G) => G.lit > 0)) {
      gctx.fillStyle = 'rgba(255,190,120,0.22)';
      gctx.beginPath();
      for (let i = 0; i < NG; i++) {
        const G = gond[i], litK = Math.max(G.lit, lightsOn ? 1 : 0);
        if (litK < 0.5) continue;
        const s = GP.s[i];
        gctx.moveTo((GP.x[i] + s * 1.0) * gs, (GP.y[i] + s * 1.9) * gs);
        gctx.arc((GP.x[i]) * gs, (GP.y[i] + s * 1.9) * gs, s * 1.0 * gs, 0, U.TAU);
      }
      gctx.fill();
    }
    /* 前 */
    drawSpokes(ctx, 0, U.rgb(shade(STEEL, 0.5, 0.9), 0.9));
    drawRim(ctx, 0, { lit: cLit, dark: cDark, mid: cMid });
    drawHub(ctx, { lit: cLit, dark: cDark, mid: cMid });
    /* モーターが熱いときは、ハブがほんのり橙色 */
    if (WH.heatK > 0.02) {
      ctx.fillStyle = 'rgba(255,150,90,' + (0.5 * WH.heatK).toFixed(3) + ')';
      disc(ctx, 2.35, -HUB - 0.05, 24); ctx.fill();
      P(0, CY, -HUB); gctx.fillStyle = 'rgba(255,140,80,' + (0.35 * WH.heatK).toFixed(3) + ')';
      gctx.beginPath(); gctx.arc(o.x * gs, o.y * gs, 3.2 * o.s * gs, 0, U.TAU); gctx.fill();
    }
    const lk = WH.lights.offK;
    if (lightsOn && lk > 0.01) {
      /* 前と後ろの明かりをまとめて描く（後ろは1段暗い） */
      collectLights(t, 1);
      collectLights(t, 0);
      strokeBuckets(ctx, Math.max(1.1, 0.13 * cam.f / CZ), 1, lk, true);
      strokeBuckets(gctx, 2.5, gs, 0.56 * lk, false);
      clearBuckets();
      hubLights(ctx, gctx, gs, t, lk);
      /* 観覧車のまわりの空気がうっすら光る（いまの模様の色をまぜた色） */
      let ar = 0, ag = 0, ab = 0;
      for (let i = 0; i < 8; i++) { const pv = pattern(WH.lights.pat, i / 8, 0.6, t, i); const c = PAL[pv.c]; ar += c[0]; ag += c[1]; ab += c[2]; }
      Pr(0, 0, 0); const hx = o.x * gs, hy = o.y * gs, hr = R * o.s * gs * 1.3;
      const ha = 0.2 * glowK * lk;
      const hg = gctx.createRadialGradient(hx, hy, hr * 0.15, hx, hy, hr);
      hg.addColorStop(0, U.rgb([ar / 8, ag / 8, ab / 8], ha * 0.5)); hg.addColorStop(0.55, U.rgb([ar / 8, ag / 8, ab / 8], ha * 0.45)); hg.addColorStop(1, U.rgb([ar / 8, ag / 8, ab / 8], 0));
      gctx.fillStyle = hg; gctx.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);
    }
    drawStation(ctx, S, glowK);
    drawLamp(ctx, gctx, gs, t);
    drawFrame(ctx, -1, legC);
    /* 脚の白い明かり（夜） */
    if (lightsOn) {
      const a = U.clamp((t - WH.lights.t0 - 2.6) / 0.6, 0, 1) * lk;
      if (a > 0) {
        ctx.strokeStyle = 'rgba(255,236,214,' + (0.42 * a).toFixed(3) + ')';
        gctx.strokeStyle = 'rgba(255,220,180,' + (0.16 * a).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, 0.12 * cam.f / CZ); gctx.lineWidth = 2;
        ctx.beginPath(); gctx.beginPath();
        for (const sa of [-1, 1]) for (const su of [-1, 1]) {
          const p = legPts(sa, su);
          ctx.moveTo(U.lerp(p[3], p[0], 0.05), U.lerp(p[4], p[1], 0.05)); ctx.lineTo(U.lerp(p[3], p[0], 0.93), U.lerp(p[4], p[1], 0.93));
          gctx.moveTo(U.lerp(p[3], p[0], 0.05) * gs, U.lerp(p[4], p[1], 0.05) * gs); gctx.lineTo(U.lerp(p[3], p[0], 0.93) * gs, U.lerp(p[4], p[1], 0.93) * gs);
        }
        ctx.stroke(); gctx.stroke();
      }
    }
  };

  /* 模様を進める（main から毎フレーム） */
  WH.updateLights = function (dt, t) {
    const Ls = WH.lights;
    Ls.offK += U.clamp(Ls.offT - Ls.offK, -dt * 1.4, dt * 1.4);
    if (Ls.t0 < 0 || t < Ls.t0 + 4) return;
    Ls.patT += dt;
    if (Ls.wipe < 1) Ls.wipe = Math.min(1, Ls.wipe + dt / 2.2);
    if (Ls.patT > 13) { Ls.patT = 0; Ls.prev = Ls.pat; Ls.pat = (Ls.pat + 1) % NPAT; Ls.wipe = 0; }
    for (let i = Ls.waves.length - 1; i >= 0; i--) if (t - Ls.waves[i].t0 > 1.6) Ls.waves.splice(i, 1);
  };
  WH.wave = function (t) {
    const Ls = WH.lights;
    if (Ls.waves.length > 3) Ls.waves.shift();
    const cs = [9, 2, 7, 4, 3, 0, 6, 1];
    Ls.waves.push({ t0: t, c: cs[(Ls.waves.length + Math.floor(t * 3)) % cs.length] });
  };
  WH.lightsStart = function (t, grade) {
    const Ls = WH.lights; Ls.t0 = t; Ls.pat = 0; Ls.prev = 0; Ls.patT = 0; Ls.wipe = 1;
    Ls.grade = grade || 'norm'; Ls.wake = []; Ls.dark = null;
    if (Ls.grade === 'weak') {
      /* 8つの区画のうち5つが寝ぼけて暗いまま */
      const idx = [0, 1, 2, 3, 4, 5, 6, 7].sort(() => Math.random() - 0.5);
      Ls.dark = [false, false, false, false, false, false, false, false];
      for (let i = 0; i < 5; i++) Ls.dark[idx[i]] = true;
    }
  };
  /* 夜のスイッチ：消す／新しい模様でつける */
  WH.setLightsOff = function (off, t) {
    const Ls = WH.lights;
    Ls.offT = off ? 0 : 1;
    if (!off) {
      let p = Math.floor(Math.random() * NPAT);
      if (p === Ls.pat) p = (p + 1 + Math.floor(Math.random() * (NPAT - 1))) % NPAT;
      Ls.prev = Ls.pat; Ls.pat = p; Ls.wipe = 0; Ls.patT = 0;
      WH.wave(t);
    }
  };
  WH.heatK = 0;
})(window);
