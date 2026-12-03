/* 観覧車 — 見つけた結果のスタンプ（絵だけ）。localStorage に保存する */
(function (g) {
  'use strict';
  const KR = g.KR, U = KR.U, V = KR.view;
  const ST = KR.stamps = {};
  const KEY = 'kr40.stamps.v1';
  /* 並び：ふつう → 速さ → 失敗となおす → イタズラ → てっぺん → 明かり */
  const IDS = ['start', 'sweet', 'safety', 'heat', 'brake', 'fixed', 'catch', 'rewind', 'merry',
    'gold', 'rainbow', 'fireS', 'fireM', 'fireL', 'lightsBig', 'lightsNorm', 'lightsWeak', 'stars'];
  ST.IDS = IDS;
  let found = {}, newT = {}, cache = null, dirty = true, cdpr = 0;
  const SZ = 24, GAP = 7, PER = 9, X0 = 14, Y0 = 14;

  function load() {
    try {
      const j = JSON.parse(g.localStorage.getItem(KEY) || '{}');
      if (j && Array.isArray(j.f)) for (const id of j.f) if (IDS.indexOf(id) >= 0) found[id] = 1;
      ST.plays = (j.plays || 0) + 1;
    } catch (e) { ST.plays = 1; }
    save();
  }
  function save() {
    try { g.localStorage.setItem(KEY, JSON.stringify({ v: 1, f: Object.keys(found), plays: ST.plays || 1 })); } catch (e) { /* 保存できなくても遊べる */ }
  }
  ST.found = function (id) {
    if (IDS.indexOf(id) < 0) return;
    if (!found[id]) {
      found[id] = 1; newT[id] = KR.game ? KR.game.t : 0; dirty = true; save();
      if (KR.audio.stamp) KR.audio.stamp();
      const p = pos(IDS.indexOf(id));
      if (KR.fx) KR.fx.sparkle(p.x, p.y, 6, 'stamp');
    }
    ST.last = id;
  };
  ST.has = (id) => !!found[id];
  ST.count = () => Object.keys(found).length;
  ST.reset = function () { found = {}; newT = {}; dirty = true; save(); };
  function pos(i) { return { x: X0 + SZ / 2 + (i % PER) * (SZ + GAP), y: Y0 + SZ / 2 + Math.floor(i / PER) * (SZ + GAP) }; }

  /* ---------- 小さな絵（中心 0,0、はば約 1） ---------- */
  const C = {
    w: '#fff', y: '#ffd860', o: '#ffa040', r: '#ff6070', p: '#ff8ad0', g: '#7fe39a', b: '#6fb6ff', v: '#b58cff', gold: '#ffd77a'
  };
  function wheel(c, col, dots) {
    c.strokeStyle = col; c.lineWidth = 0.09;
    c.beginPath(); c.arc(0, 0, 0.36, 0, U.TAU); c.stroke();
    c.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI; c.moveTo(Math.cos(a) * 0.36, Math.sin(a) * 0.36); c.lineTo(-Math.cos(a) * 0.36, -Math.sin(a) * 0.36); } c.lineWidth = 0.05; c.stroke();
    if (dots) for (let i = 0; i < 8; i++) { const a = i / 8 * U.TAU; c.fillStyle = dots[i % dots.length]; c.beginPath(); c.arc(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.075, 0, U.TAU); c.fill(); }
  }
  function gond(c, col, a) {
    c.save(); c.rotate(a || 0);
    c.fillStyle = col; c.beginPath(); c.moveTo(-0.2, -0.18); c.lineTo(0.2, -0.18); c.quadraticCurveTo(0.24, 0.2, 0.16, 0.24); c.lineTo(-0.16, 0.24); c.quadraticCurveTo(-0.24, 0.2, -0.2, -0.18); c.fill();
    c.fillStyle = 'rgba(40,50,90,0.7)'; c.fillRect(-0.14, -0.1, 0.28, 0.14);
    c.strokeStyle = col; c.lineWidth = 0.06; c.beginPath(); c.moveTo(0, -0.18); c.lineTo(0, -0.34); c.stroke();
    c.restore();
  }
  function balloon(c, col, x, y, s) {
    s = s || 1;
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 0.04;
    c.beginPath(); c.moveTo(x, y + 0.2 * s); c.quadraticCurveTo(x + 0.08, y + 0.32 * s, x - 0.02, y + 0.44 * s); c.stroke();
    c.fillStyle = col; c.beginPath(); c.ellipse(x, y, 0.16 * s, 0.2 * s, 0, 0, U.TAU); c.fill();
  }
  function burstIc(c, x, y, r, col, n) {
    c.strokeStyle = col; c.lineWidth = 0.05; c.lineCap = 'round';
    c.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * U.TAU; c.moveTo(x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.stroke();
  }
  function sparkle(c, x, y, r, col) {
    c.fillStyle = col; c.beginPath();
    c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fill();
  }
  const ICON = {
    start: (c) => wheel(c, C.w, [C.r, C.y, C.g, C.b]),
    sweet: (c) => { wheel(c, C.g); c.strokeStyle = C.g; c.lineWidth = 0.06; c.beginPath(); c.arc(0, 0, 0.44, -1.2, -0.2); c.stroke(); c.beginPath(); c.arc(0, 0, 0.44, 1.9, 2.9); c.stroke(); },
    safety: (c) => { gond(c, C.y, 0.45); c.strokeStyle = C.y; c.lineWidth = 0.05; c.beginPath(); c.moveTo(-0.42, -0.1); c.quadraticCurveTo(-0.36, 0, -0.42, 0.1); c.moveTo(0.42, -0.05); c.quadraticCurveTo(0.36, 0.05, 0.42, 0.15); c.stroke(); },
    heat: (c) => { c.fillStyle = C.o; c.beginPath(); c.arc(0, 0.18, 0.14, 0, U.TAU); c.fill(); c.fillStyle = C.w; for (const q of [[-0.12, -0.12, 0.13], [0.06, -0.2, 0.15], [0.2, -0.06, 0.11]]) { c.beginPath(); c.arc(q[0], q[1], q[2], 0, U.TAU); c.fill(); } },
    brake: (c) => { balloon(c, C.r, 0.06, -0.1); c.strokeStyle = C.w; c.lineWidth = 0.04; c.beginPath(); c.moveTo(-0.32, 0.05); c.lineTo(-0.2, -0.05); c.moveTo(-0.34, 0.2); c.lineTo(-0.22, 0.1); c.stroke(); },
    fixed: (c) => { gond(c, C.g, 0); sparkle(c, 0.3, -0.26, 0.13, C.y); },
    catch: (c) => { balloon(c, C.p, -0.04, -0.06); sparkle(c, 0.26, -0.26, 0.12, C.w); },
    rewind: (c) => { c.fillStyle = C.o; c.beginPath(); c.arc(0, 0.16, 0.2, Math.PI, 0); c.fill(); c.fillStyle = C.w; c.fillRect(-0.4, 0.15, 0.8, 0.04); c.strokeStyle = C.w; c.lineWidth = 0.05; c.beginPath(); c.arc(0, 0.05, 0.36, -0.3, -2.6, true); c.stroke(); c.fillStyle = C.w; c.beginPath(); c.moveTo(-0.36, -0.2); c.lineTo(-0.24, -0.05); c.lineTo(-0.42, -0.02); c.fill(); },
    merry: (c) => { c.fillStyle = C.r; c.beginPath(); c.moveTo(-0.36, -0.02); c.lineTo(0, -0.36); c.lineTo(0.36, -0.02); c.fill(); c.fillStyle = C.w; c.fillRect(-0.32, -0.02, 0.64, 0.06); c.fillRect(-0.3, 0.26, 0.6, 0.06); c.fillStyle = C.y; for (const x of [-0.2, 0, 0.2]) c.fillRect(x - 0.02, 0.04, 0.04, 0.22); },
    gold: (c) => { gond(c, C.gold, 0); sparkle(c, -0.3, -0.2, 0.12, C.y); sparkle(c, 0.3, 0.05, 0.1, C.y); },
    rainbow: (c) => { const cs = [C.r, C.o, C.y, C.g, C.b, C.v]; c.lineWidth = 0.055; cs.forEach((col, i) => { c.strokeStyle = col; c.beginPath(); c.arc(0, 0.25, 0.42 - i * 0.055, Math.PI, 0); c.stroke(); }); },
    fireS: (c) => burstIc(c, 0, 0, 0.22, C.p, 8),
    fireM: (c) => { burstIc(c, -0.2, 0.1, 0.18, C.b, 8); burstIc(c, 0.18, -0.15, 0.2, C.y, 8); burstIc(c, 0.2, 0.25, 0.13, C.g, 7); },
    fireL: (c) => { c.fillStyle = C.r; for (let i = 0; i < 14; i++) { const a = i / 14 * U.TAU; const x = 0.27 * Math.pow(Math.sin(a), 3), y = -0.24 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16; c.beginPath(); c.arc(x, y + 0.02, 0.045, 0, U.TAU); c.fill(); } sparkle(c, 0.34, -0.32, 0.1, C.y); },
    lightsBig: (c) => { wheel(c, 'rgba(255,255,255,0.5)', [C.r, C.o, C.y, C.g, C.b, C.v, C.p, C.w]); sparkle(c, 0.36, -0.36, 0.12, C.y); },
    lightsNorm: (c) => wheel(c, C.p, [C.p, C.b]),
    lightsWeak: (c) => { wheel(c, 'rgba(255,255,255,0.45)', [C.y, 'rgba(255,255,255,0.15)', 'rgba(255,255,255,0.15)', C.y, 'rgba(255,255,255,0.15)', C.y, 'rgba(255,255,255,0.15)', 'rgba(255,255,255,0.15)']); },
    stars: (c) => { c.fillStyle = C.y; c.beginPath(); c.arc(-0.12, 0.08, 0.2, 0, U.TAU); c.fill(); c.fillStyle = '#28305a'; c.beginPath(); c.arc(-0.03, 0.02, 0.18, 0, U.TAU); c.fill(); sparkle(c, 0.24, -0.2, 0.12, C.w); c.strokeStyle = C.w; c.lineWidth = 0.04; c.beginPath(); c.moveTo(0.38, 0.12); c.lineTo(0.12, 0.34); c.stroke(); }
  };

  function drawOne(c, id, x, y, sc, a, on) {
    c.save(); c.translate(x, y); c.scale(sc, sc);
    c.globalAlpha = a;
    c.fillStyle = on ? 'rgba(30,34,70,0.55)' : 'rgba(255,255,255,0.08)';
    c.beginPath(); c.arc(0, 0, 0.52, 0, U.TAU); c.fill();
    c.strokeStyle = on ? 'rgba(255,240,200,0.65)' : 'rgba(255,255,255,0.22)'; c.lineWidth = 0.05;
    c.beginPath(); c.arc(0, 0, 0.52, 0, U.TAU); c.stroke();
    if (on) ICON[id](c);
    c.restore();
  }
  function rebuild() {
    const n = IDS.length, rows = Math.ceil(n / PER);
    const w = X0 + PER * (SZ + GAP) + 4, h = Y0 + rows * (SZ + GAP) + 4;
    cdpr = V.dpr;
    if (!cache) cache = U.canvas(w * cdpr, h * cdpr);
    else { cache.width = Math.round(w * cdpr); cache.height = Math.round(h * cdpr); }
    const c = cache.getContext('2d');
    c.setTransform(cdpr, 0, 0, cdpr, 0, 0); c.clearRect(0, 0, w, h);
    const t = KR.game ? KR.game.t : 0;
    IDS.forEach((id, i) => { if (newT[id] !== undefined && t - newT[id] < 1.2) return; const p = pos(i); drawOne(c, id, p.x, p.y, SZ, found[id] ? 0.9 : 0.6, !!found[id]); });
    cache.cw = w; cache.ch = h;
    dirty = false;
  }
  let animating = false;
  ST.draw = function (ctx) {
    const t = KR.game ? KR.game.t : 0;
    let anim = false;
    for (const id in newT) if (t - newT[id] < 1.2) anim = true;
    if (dirty || cdpr !== V.dpr || anim !== animating) rebuild();
    animating = anim;
    ctx.drawImage(cache, 0, 0, cache.cw, cache.ch);
    /* 見つけたばかりのスタンプは、ぽんっと大きくなって戻る */
    for (const id in newT) {
      const a = t - newT[id];
      if (a >= 1.2) continue;
      const i = IDS.indexOf(id), p = pos(i);
      const sc = SZ * (1 + 0.9 * Math.sin(Math.min(1, a / 0.9) * Math.PI) * (1 - a / 1.2) + 0.15 * (1 - a / 1.2));
      drawOne(ctx, id, p.x, p.y, sc, 1, true);
      if (a > 1.15) dirty = true;
    }
  };
  load();
})(window);
