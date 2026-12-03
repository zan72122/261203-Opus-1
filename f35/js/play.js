/* ガントリークレーン — 主役のクレーンを自分で動かす
   どこを（トレーラー・船の列・岸壁・吊り荷・こぼれた中身）、何回（タップの数・つつく数・積む数）、
   どのタイミングで（長押し・タップ・連打、ゆれているうち／おさまってから、止めて待つ）、
   どの順に（空のコンテナを下にするか上にするか、こぼしたら拾ってから）さわるかで結果が変わる。
   失敗（割れる・傾く・止まる）はかならず直せて、直すこと自体も遊びにする。 */
(function (g) {
  'use strict';
  const GC = g.GC, U = GC.U, cam = GC.cam, CR = GC.crane, S = GC.ship, port = GC.port;
  const A = () => GC.audio || {};
  const call = (name, ...a) => { const au = GC.audio; if (au && au[name]) au[name](...a); };
  const QY = CR.QY, TIER = S.TIER;
  const HX = 36, LANE = -14, ZMIN = -46, ZMAX = 40;
  /* 船に積む数（これで満載） */
  const QUOTA = 6;
  /* 岸壁の置き場（z）。LANE はトレーラーの通り道 */
  const GSLOTS = [-5.5, -9.5, LANE, -18.5];
  /* 着地の速さのめやす（m/s）：ふんわり／ふつう／ドスン／ガシャン */
  const V_SOFT = 3.4, V_HARD = 8.6, V_CRASH = 13.2;
  /* 下ろす速さ：長押し／タップ1回／タップを足すごと */
  const V_HOLD = 2.5, V_TAP = 6, V_ADD = 3.3, V_MAX = 19;
  /* 横のずれ（m）：これより小さいとぴったり、大きいとななめ */
  const OFF_OK = 0.5, OFF_BAD = 1.05;
  /* 中身の種類：0 ボール 1 りんご 2 おさら（割れる） 3 アヒル（水に浮く） */
  const PLATE = 2;

  const P = GC.play = {
    c: null, items: [], fx: [], ground: [], falling: [], pend: [],
    active: false, inputT: 99, cnt: {}, have: {}, newStamps: [], ptrs: {}, rush: false, itemPulse: 0,
    QUOTA, HX, LANE, GSLOTS, PLATE, V_SOFT, V_HARD, V_CRASH, OFF_OK, OFF_BAD
  };

  /* ---------- スタンプ（見つけた結果を保存） ---------- */
  const STAMPS = ['soft', 'normal', 'hard', 'crash', 'bounce', 'crooked', 'wobble', 'topple', 'tall',
    'truck1', 'truck2', 'truck3', 'block', 'drop', 'swing', 'gull', 'smoke', 'fix',
    'endStar', 'endNormal', 'endTilt', 'endLight', 'endNight'];
  P.STAMPS = STAMPS;
  const KEY = 'f35_gantry_stamps_v1';
  function loadStamps() {
    try {
      if (GC.param('fresh', '')) g.localStorage.removeItem(KEY);
      const a = JSON.parse(g.localStorage.getItem(KEY) || '[]');
      for (const k of a) if (STAMPS.indexOf(k) >= 0) P.have[k] = true;
    } catch (e) { /* 保存できない環境でも遊べる */ }
  }
  function saveStamps() { try { g.localStorage.setItem(KEY, JSON.stringify(Object.keys(P.have))); } catch (e) { /* なし */ } }
  loadStamps();
  P.stamp = function (id) {
    P.cnt[id] = (P.cnt[id] || 0) + 1;
    P.log.push(id);
    if (!P.have[id]) { P.have[id] = true; saveStamps(); P.newStamps.push({ id, t: 0 }); call('stamp'); }
  };
  P.log = [];

  /* ---------- コンテナ（箱） ---------- */
  const rnd = Math.random;
  let nBox = 0;
  P.newBox = function () {
    const i = nBox++;
    let empty;
    if (i === 0) empty = false;
    else if (i <= 2) empty = i === P.emptyAt;   /* 2つ目か3つ目は、かならず空っぽ */
    else empty = rnd() < 0.33;
    return { col: Math.floor(rnd() * S.CCOL.length), empty, cargo: Math.floor(rnd() * 4), open: false, door: empty ? 1 : 0, tilt: 0, dz: 0, ta: 0, left: 0 };
  };

  /* ---------- リセット ---------- */
  P.reset = function (c) {
    P.c = c;
    Object.assign(c, {
      st: 'idle', stT: 0, box: null, load: -1, goal: null, cmdQ: null, tv: 0, tvp: 0, vSet: 0, vCur: 0, hold: 0,
      heat: 0, stuck: false, stuckT: 0, pokes: [], pokeT: 9, warn: 0, gull: null, stillT: 0, auto: false, hero: true, shake: 0
    });
    c.zt = LANE; c.hy = QY + 26;
    P.items = []; P.fx = []; P.falling = []; P.pend = [];
    P.ground = GSLOTS.map((z) => ({ z, boxes: [] }));
    P.active = false; P.inputT = 99; P.cnt = {}; P.log = []; P.newStamps = []; P.ptrs = {}; P.rush = false; P.itemPulse = 0;
    P.collected = 0; P.firstPlace = true; P.lowered = 0;
    nBox = 0; P.emptyAt = rnd() < 0.5 ? 1 : 2;
  };

  /* ---------- 場所（ターゲット） ----------
     { k:'ship', r }（主役のベイの列） / { k:'truck', t } / { k:'ground', s }（岸壁の置き場） / { k:'hover', z } */
  const G = () => GC.game;
  function stopTruck() { const t = P.c.truck; return t && t.st === 'stop' && Math.abs(t.x - HX) < 0.5 ? t : null; }
  function tZ(tg) {
    if (tg.k === 'ship') return S.rowZ(tg.r) + S.oz;
    if (tg.k === 'truck') return tg.t.z;
    if (tg.k === 'ground') return P.ground[tg.s].z;
    return tg.z;
  }
  P.tZ = tZ;
  /* その場所に置くときの、コンテナの底の高さ（＝いちばん上の箱の天井） */
  function surf(tg) {
    if (tg.k === 'ship') return S.rowTop(tg.r);
    if (tg.k === 'truck') return QY + 1.45 - (tg.t.squish || 0) * 0.35 + TIER * tg.t.boxes.length;
    if (tg.k === 'ground') return QY + TIER * P.ground[tg.s].boxes.length;
    return QY;
  }
  P.surf = surf;
  function stack(tg) { return tg.k === 'truck' ? tg.t.boxes : tg.k === 'ground' ? P.ground[tg.s].boxes : null; }
  function topOf(tg) {
    if (tg.k === 'ship') return S.topBox(tg.r);
    const a = stack(tg);
    return a && a.length ? a[a.length - 1] : null;
  }
  function same(a, b) { return a && b && a.k === b.k && a.r === b.r && a.t === b.t && a.s === b.s; }
  const rows = () => S.bays[0].rows;

  /* 空の吊り具でつかめるもの（近いもの） */
  function pickTarget(z, far) {
    let best = null, bd = 1e9, open = false;
    const tr = stopTruck();
    const consider = (tg, lim) => {
      const b = topOf(tg);
      if (!b) return;
      const d = Math.abs(tZ(tg) - z);
      if (d > lim) return;
      if (b.open) { if (d < bd) open = true; return; }
      if (d < bd) { bd = d; best = tg; open = false; }
    };
    if (tr && tr.boxes.length) consider({ k: 'truck', t: tr }, far ? 99 : 3.5);
    for (let s = 0; s < P.ground.length; s++) if (P.ground[s].boxes.length) consider({ k: 'ground', s }, far ? 99 : 2.3);
    /* 船からは、なおすときだけ（傾いた箱・ふらつく列・高すぎる列）。積んだものを勝手におろさない */
    for (let r = 0; r < S.NR; r++) {
      const row = rows()[r], tb = row.ok && S.topBox(r);
      if (tb && (tb.tilt || row.wob > 0 || row.h >= 8)) consider({ k: 'ship', r }, 1.8);
    }
    if (!best && open) return 'open';
    return best;
  }
  /* 荷を置ける場所（近いもの）。drop=true なら落ちてきたもの（えらばずに、いちばん近いところ） */
  function placeTarget(z, drop) {
    if (z > S.Z1 + S.oz - 1.2) {
      let best = null, bd = 1e9;
      for (let r = 0; r < S.NR; r++) {
        const row = rows()[r];
        if (!row.ok) continue;
        const tb = S.topBox(r);
        if (!drop && (row.h >= 10 || (tb && (tb.tilt || tb.open)))) continue;
        const d = Math.abs(S.rowZ(r) + S.oz - z);
        if (d < bd) { bd = d; best = { k: 'ship', r }; }
      }
      return best;
    }
    const tr = P.c.truck;
    if (Math.abs(z - LANE) < 2.6) {
      const st = stopTruck();
      if (st) {
        const tb = st.boxes.length ? st.boxes[st.boxes.length - 1] : null;
        if (!drop && (st.boxes.length >= 3 || (tb && tb.open) || st.leave)) return null;
        return { k: 'truck', t: st };
      }
      /* トレーラーが入ってくるところ */
      if (tr && tr.x > HX - 9 && !drop) return null;
    }
    let s = 0, bd = 1e9;
    for (let i = 0; i < GSLOTS.length; i++) {
      const d = Math.abs(GSLOTS[i] - z);
      if (d < bd && (drop || P.ground[i].boxes.length < 3)) { bd = d; s = i; }
    }
    return { k: 'ground', s };
  }
  P.placeTarget = placeTarget;
  /* 自動のときに置く列：低い列から。重いのを空っぽの上には置かない */
  const PREF = [2, 3, 0, 1, 4, 5, 6, 7, 8, 9, 10, 11];
  function autoRow(box) {
    let best = -1, bs = 1e9;
    for (let i = 0; i < PREF.length; i++) {
      const r = PREF[i], row = rows()[r];
      if (!row.ok || row.h >= 7) continue;
      const tb = S.topBox(r);
      if (tb && (tb.tilt || tb.open)) continue;
      let sc = row.h * 10 + i * 0.5;
      if (tb && tb.empty && !box.empty) sc += 100;
      if (row.wob > 0) sc += 50;
      if (sc < bs) { bs = sc; best = r; }
    }
    return best < 0 ? null : { k: 'ship', r: best };
  }
  P.autoRow = autoRow;

  /* 道具：船・岸壁・水の高さ（こぼれた中身が落ちるところ） */
  function groundY(x, z) {
    const sx = x - S.ox, sz = z - S.oz;
    if (sx > S.XB && sx < S.XS && Math.abs(sz - S.ZC) < S.halfB(sx)) {
      const bi = S.bayIndex(sx), bay = S.bays[bi];
      if (Math.abs(sx - bay.x) < S.CL * 0.5) {
        const r = Math.round((sz - S.rowZ(0)) / 2.5);
        if (r >= 0 && r < S.NR && bay.rows[r].ok && Math.abs(sz - S.rowZ(r)) < 1.3) return S.y + S.HATCH + TIER * bay.rows[r].h;
        return S.y + S.HATCH;
      }
      if (Math.abs(sx - bay.x) < S.CL * 0.5 + 0.3) return S.y + S.HATCH;
      return S.y + S.DECK;
    }
    if (x < port.QX && z < 0) return QY;
    return -1;
  }
  P.groundY = groundY;

  /* 荷が上を通れる高さ（吊り具の下） */
  function travelY() {
    let m = 0;
    const rs = rows();
    for (let r = 0; r < rs.length; r++) if (rs[r].ok) m = Math.max(m, S.rowTop(r));
    for (const gs of P.ground) m = Math.max(m, QY + TIER * gs.boxes.length);
    return Math.max(31.5, m + (P.c.box ? TIER : 0) + 2.4);
  }
  P.travelY = travelY;

  /* 画面の点 → クレーンが動く面（x=36）の上の点 */
  function planeHit(sx, sy) {
    const d = cam.ray(sx, sy);
    if (d[0] > -1e-3) return null;
    const t = (HX - cam.x) / d[0];
    if (t <= 0) return null;
    return { y: cam.y + d[1] * t, z: cam.z + d[2] * t };
  }
  P.planeHit = planeHit;
  /* 吊り荷の上をさわったか */
  function onLoad(x, y) {
    const c = P.c;
    if (!c.box) return false;
    const p = CR.hangPos(c);
    if (!cam.p(HX, p.y - TIER * 0.5, p.z)) return false;
    const k = cam.k(cam.sz);
    return Math.abs(x - cam.sx) < Math.max(56, k * 5.5) && Math.abs(y - cam.sy) < Math.max(44, k * 2.7);
  }

  /* ---------- 効果（ちり・ほし・けむり・ひやす・カモメ） ---------- */
  function fx(type, x, y, z, n, opt) {
    for (let i = 0; i < (n || 1); i++) {
      const f = { type, x, y, z, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s: 1, a: rnd() * 6.28 };
      if (type === 'dust') { f.vx = (rnd() - 0.2) * 4; f.vy = 0.6 + rnd() * 1.6; f.vz = (rnd() - 0.5) * 5; f.life = 1.2 + rnd() * 0.6; f.s = 0.8 + rnd() * 1.2; }
      else if (type === 'star') { f.vx = (rnd() - 0.5) * 3; f.vy = 2.5 + rnd() * 3; f.vz = (rnd() - 0.5) * 4; f.life = 1 + rnd() * 0.5; f.s = 0.6 + rnd() * 0.5; }
      else if (type === 'smoke') { f.vx = (rnd() - 0.5) * 1.2; f.vy = 1.6 + rnd(); f.vz = (rnd() - 0.5) * 1.2 - 0.6; f.life = 2.2 + rnd(); f.s = 1 + rnd(); }
      else if (type === 'cool') { f.vx = (rnd() - 0.5) * 3; f.vy = (rnd() - 0.2) * 3; f.vz = (rnd() - 0.5) * 3; f.life = 0.8 + rnd() * 0.4; f.s = 0.6 + rnd() * 0.4; }
      else if (type === 'gull') { f.vx = 3 + rnd() * 2; f.vy = 4; f.vz = 4 + rnd() * 3; f.life = 3.5; f.s = 1; }
      else if (type === 'ring') { f.life = 0.7; f.s = 1; }
      if (opt) Object.assign(f, opt);
      P.fx.push(f);
    }
  }
  P.addFx = fx;

  /* ---------- 着地 ---------- */
  function boxSpot(tg) { return { x: HX, y: surf(tg), z: tZ(tg) }; }
  function placeBox(tg, box, v, off, dropped) {
    const c = P.c;
    let q;
    if (v > V_CRASH) q = box.empty ? 'bounce' : 'crash';
    else if (Math.abs(off) > OFF_BAD) q = 'crooked';
    else if (v > V_HARD) q = 'hard';
    else if (v <= V_SOFT && Math.abs(off) < OFF_OK && !dropped) q = 'soft';
    else q = 'normal';
    const sp = boxSpot(tg);
    if (q === 'crooked' || q === 'bounce') {
      const sg = off > 0.05 ? 1 : off < -0.05 ? -1 : (rnd() < 0.5 ? -1 : 1);
      box.tilt = sg * (0.2 + rnd() * 0.08); box.ta = 0; box.dz = U.clamp(off, -1.3, 1.3) * 0.5 + sg * 0.3;
    }
    /* 置く */
    if (tg.k === 'ship') {
      S.putBox(tg.r, box);
      S.kick(q === 'soft' ? 0.05 : q === 'normal' ? 0.13 : q === 'hard' ? 0.34 : 0.42);
    } else {
      stack(tg).push(box);
      if (tg.k === 'truck') truckGot(tg.t, box);
    }
    box.at = tg;
    /* 効果 */
    const fy = sp.y, fz = sp.z;
    if (q === 'soft') { fx('star', HX + 6.4, fy + TIER, fz, 7); call('soft'); }
    else if (q === 'normal') { fx('dust', HX + 5.8, fy + 0.2, fz, 3); call('thud', 0, 1); }
    else if (q === 'hard') { fx('dust', HX + 5.8, fy + 0.2, fz, 9); call('thud', 0, 1.7); c.shake = 0.5; c.heat += 0.12; }
    else if (q === 'crash') { fx('dust', HX + 5.8, fy + 0.2, fz, 12); call('thud', 0, 1.8); call('crash', box.cargo); spill(box, HX, fy, fz); c.shake = 0.7; c.heat += 0.15; }
    else if (q === 'bounce') { fx('dust', HX + 5.8, fy + 0.2, fz, 8); call('boing'); }
    else if (q === 'crooked') { fx('dust', HX + 5.8, fy + 0.2, fz + box.dz, 5); call('thud', 0, 1); call('slide'); }
    P.stamp(q);
    if (!dropped && !c.auto) P.lowered++;
    if (tg.k === 'ship') checkRow(tg.r);
    if (c.gull) { gullOff(c); }
    return q;
  }
  P.placeBox = placeBox;

  /* 列のふらつき：空っぽの上に重いのを積むとふらつき、2つ積むと上が傾く。高く積みすぎても同じ */
  function checkRow(r) {
    const row = rows()[r];
    let e = -1;
    for (let t = 0; t < row.h; t++) { const m = row.meta[t]; if (m && m.empty && !m.tilt) { e = t; break; } }
    let n = 0;
    if (e >= 0) for (let t = e + 1; t < row.h; t++) { const m = row.meta[t]; if (m && !m.empty && !m.tilt) n++; }
    const tall = row.h >= 8;
    const was = row.wob;
    row.wob = (n ? 0.1 + 0.07 * n : 0) + (tall ? 0.07 + 0.04 * (row.h - 8) : 0);
    row.wb = n ? e : (tall ? 4 : 0);
    if (n >= 1 && was <= 0) { P.stamp('wobble'); call('creak'); }
    if (tall && row.h === 8) P.stamp('tall');
    if (n >= 2 || row.h >= 9) {
      const top = row.meta[row.h - 1];
      if (top && !top.tilt && !P.pend.some((p) => p.box === top)) P.pend.push({ box: top, r, t: 1.1 });
    }
  }
  P.checkRow = checkRow;
  /* 箱がある場所の、扉（+x の面）の中心 */
  function boxPos(box) {
    const tg = box.at;
    if (!tg) return null;
    if (tg.k === 'ship') {
      const row = rows()[tg.r], i = row.meta.indexOf(box);
      if (i < 0) return null;
      return { x: HX, y: S.y + S.HATCH + TIER * i, z: S.rowZ(tg.r) + S.oz + (box.tilt ? box.dz : 0) };
    }
    const a = stack(tg), i = a ? a.indexOf(box) : -1;
    if (i < 0) return null;
    if (tg.k === 'truck') return { x: tg.t.x - 0.3, y: QY + 1.45 - (tg.t.squish || 0) * 0.35 + TIER * i, z: tg.t.z };
    return { x: HX, y: QY + TIER * i, z: P.ground[tg.s].z };
  }
  P.boxPos = boxPos;

  /* ---------- 中身がこぼれる・拾う ---------- */
  const ISIZE = [0.95, 0.8, 1.0, 0.9];
  function spill(box, x, y, z) {
    box.open = true; box.left = 0;
    const n = 6 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      P.items.push({
        box, kind: box.cargo, r: ISIZE[box.cargo] * (0.85 + rnd() * 0.3), x: x + S.CL * 0.5 + 0.3, y: y + 0.6 + rnd() * 1.4, z: z + (rnd() - 0.5) * 1.8,
        vx: 2 + rnd() * 5.5, vy: 2 + rnd() * 4.5, vz: (rnd() - 0.5) * 8, st: 'fly', rot: rnd() * 6.28, vr: (rnd() - 0.5) * 8, broken: false, hue: rnd(), bt: 0, mend: 0, wet: false
      });
      box.left++;
    }
  }
  /* さわった近くの中身を1つ拾う（おさらは、まずくっつけてから） */
  function collectAt(x, y, rad) {
    let best = null, bd = rad;
    for (const it of P.items) {
      if (it.st === 'back') continue;
      if (!cam.p(it.x, it.y, it.z)) continue;
      const d = Math.hypot(cam.sx - x, cam.sy - y) - Math.min(20, cam.k(cam.sz) * it.r);
      if (d < bd) { bd = d; best = it; }
    }
    if (!best) return false;
    pickItem(best);
    return true;
  }
  function pickItem(it) {
    if (it.kind === PLATE && it.broken) {
      it.broken = false; it.mend = 1;
      fx('star', it.x, it.y, it.z, 4, { s: 0.35 });
      call('mend');
      return;
    }
    it.st = 'back'; it.bt = 0; it.fx0 = it.x; it.fy0 = it.y; it.fz0 = it.z;
    P.collected++;
    call('pop', P.collected);
  }
  P.collectAt = collectAt;

  /* ---------- トレーラー ---------- */
  function truckGot(t, box) {
    const n = t.boxes.length;
    if (n === 1) { P.stamp('truck1'); t.ret = 1.4; call('honk', 2); }          /* 空のトレーラーに積みもどす → 持って帰る */
    else if (n === 2) { P.stamp('truck2'); call('honk', 1); t.ret = 8; }     /* 2段 → ゆらゆら帰っていく */
    else { P.stamp('truck3'); call('pssh'); t.ret = 0; }                       /* 3段 → タイヤがぺしゃんこで動けない */
    void box;
  }

  /* ---------- 吊り荷をつつく・外れる ---------- */
  function poke(c, x) {
    const p = CR.hangPos(c);
    cam.p(HX, p.y - TIER * 0.5, p.z);
    const dir = x < cam.sx ? 1 : -1;
    c.swv += dir * (c.box.empty ? 0.15 : 0.1);
    c.pokeT = 0;
    const now = G().t;
    c.pokes = c.pokes.filter((q) => now - q < 1.5);
    c.pokes.push(now);
    c.heat += 0.05;
    call('poke', c.box.empty);
    if (c.gull) gullOff(c);
    if (c.pokes.length >= 3) c.warn = 1.6;
    if (c.pokes.length >= 5) release(c);
  }
  /* 吊り具が外れて、荷が落ちる */
  function release(c) {
    const p = CR.hangPos(c);
    const below = surfBelow(p.z);
    if (p.y - TIER - below < 0.6 && c.st === 'over') { land(c); return; }
    P.falling.push({ box: c.box, y: p.y - TIER, z: p.z, vy: 0, vz: c.swv * 6 });
    c.box = null; c.load = -1; c.lock = 0; c.pokes = []; c.warn = 0; c.vSet = 0; c.vCur = 0;
    call('clunk', 1.1, 0);
    P.stamp('drop');
    go(c, 'up');
  }
  function surfBelow(z) { const tg = placeTarget(z, true); return tg ? surf(tg) : QY; }

  /* ---------- カモメ ---------- */
  function gullOff(c) {
    const p = CR.hangPos(c);
    fx('gull', HX + 5.5, p.y + 1, p.z);
    c.gull = null;
    call('gull');
  }

  /* ---------- 過熱 → ひやす ---------- */
  function cool(c, x, y) {
    c.heat = Math.max(0, c.heat - 0.1);
    /* さわったところに、ひんやりした つぶ */
    const h = planeHit(x, y), hp = CR.hangPos(c);
    const z = h ? U.clamp(h.z, hp.z - 8, hp.z + 8) : hp.z, yy = h ? U.clamp(h.y, hp.y - 4, hp.y + 8) : hp.y + 1;
    fx('cool', HX + 4, yy, z, 4);
    call('cool');
  }

  /* ---------- 段取り ---------- */
  function go(c, st) { c.st = st; c.stT = 0; }
  function setGoal(c, tg) {
    if (c.goal && (c.st === 'move' || (c.st === 'over' && c.vCur > 0.5)) && Math.abs(tZ(tg) - tZ(c.goal)) > 3) {
      /* 行き先をすぐ何度も変える → モーターが熱くなる（ゆっくり変えるなら少しだけ） */
      c.heat += G().t - (c.goalT || -9) < 1.6 ? 0.26 : 0.06;
    }
    c.goalT = G().t;
    c.goal = tg; c.vSet = 0; c.vCur = 0;
    if (c.gull) gullOff(c);
    go(c, 'move');
    call('trolley', 0, Math.max(0.7, Math.abs(tZ(tg) - c.zt) / 16));
  }
  /* ふつうのタップ：どこをさわったかで、つかむ・運ぶ・置く */
  function command(c, h) {
    if (!h) return;
    /* 手伝いの時間：クレーンが自分で片づける（下ろす・拾う・つつく・ひやすは、さわってよい） */
    if (P.rush) return;
    /* 荷を持って岸壁の上の空をさわった：置き場所ではないので何もしない */
    if (c.box && h.z < S.Z1 + S.oz - 1.2 && h.y > travelY() + 6) return;
    const z = U.clamp(h.z, ZMIN, ZMAX);
    if (c.st === 'lock' || c.st === 'unlock' || c.st === 'down') { c.cmdQ = { z }; return; }
    if (c.box) {
      const tg = placeTarget(z, false);
      if (!tg) { call('nope'); return; }
      if (c.st === 'over' && same(tg, c.goal)) { tapLower(c); return; }
      setGoal(c, tg);
    } else {
      let pk = pickTarget(z);
      /* 岸壁のほうをさわった：いちばん近いトレーラーか地面の箱を取りに行く（だいたいでよい） */
      if (!pk && z < S.Z1 + S.oz - 1.2) pk = pickTarget(z, true);
      if (pk === 'open') { call('nope'); P.itemPulse = 1.5; return; }
      if (pk) { pk.pick = true; if (!same(pk, c.goal) || c.st === 'idle') setGoal(c, pk); }
    }
  }
  function tapLower(c) {
    c.vSet = c.vSet > 0 ? Math.min(V_MAX, c.vSet + V_ADD) : V_TAP;
    c.auto = false;
    if (c.vSet > 12) c.heat += 0.06;
    if (c.gull && c.vSet > 9) gullOff(c);
  }

  /* ---------- 入力 ---------- */
  P.press = function (x, y, id) {
    const c = P.c;
    P.active = true;
    const keep = P.inputT;
    P.inputT = 0;
    const pt = { x0: x, y0: y, x, y, t: 0, kind: 'cmd', moved: false };
    P.ptrs[id] = pt;
    if (G().phase !== 'work') { pt.kind = 'none'; return; }
    if (collectAt(x, y, 64)) { pt.kind = 'sweep'; return; }
    if (c.stuck) { cool(c, x, y); pt.kind = 'cool'; return; }
    if (c.box && c.st !== 'lock' && onLoad(x, y)) { pt.kind = 'load'; return; }
    const h = planeHit(x, y);
    if (c.box && c.goal && !c.goal.pick && c.goal.k !== 'hover' && (c.st === 'over' || c.st === 'move') && (!h || Math.abs(h.z - tZ(c.goal)) < 4)) {
      pt.kind = 'lower';
      return;
    }
    /* 船の上に来ているときに船のほうをさわった →「ここでいいよ」と下ろす（列をえらび直すのは運ぶ途中か、引っぱって） */
    if (c.box && c.goal && c.st === 'over' && h && !P.rush) {
      const tg = placeTarget(U.clamp(h.z, ZMIN, ZMAX), false);
      if (tg && tg.k === 'ship' && c.goal.k === 'ship') { pt.kind = 'lower'; return; }
    }
    const g0 = c.goal, s0 = c.st;
    command(c, h);
    /* 行き先も状態も変わらないタップ（同じところ・だめな所）は、自動の待ち時間をもどさない */
    if ((c.goal === g0 && c.st === s0) || (!c.box && c.goal && c.goal.k === 'hover')) P.inputT = keep;
  };
  P.drag = function (x, y, id) {
    const c = P.c, pt = P.ptrs[id];
    if (!pt || G().phase !== 'work') return;
    pt.x = x; pt.y = y;
    if (Math.hypot(x - pt.x0, y - pt.y0) > 18) pt.moved = true;
    /* なぞると、こぼれたものをまとめて拾える */
    if (pt.kind === 'sweep' || (pt.moved && pt.kind !== 'pull' && pt.kind !== 'load' && P.items.length)) {
      if (!pt.lastC || Math.hypot(x - pt.lastC[0], y - pt.lastC[1]) > 20) { if (collectAt(x, y, 46)) pt.lastC = [x, y]; }
    }
    if (c.stuck && pt.moved) {
      if (!pt.lastC || Math.hypot(x - pt.lastC[0], y - pt.lastC[1]) > 26) { cool(c, x, y); pt.lastC = [x, y]; }
    }
    /* 吊り荷をつかんで引っぱる → トロリーが指についてくる */
    if (pt.kind === 'load' && pt.moved && !c.stuck) pt.kind = 'pull';
    if (pt.kind === 'pull' && c.box && !c.stuck) {
      const h = planeHit(x, y);
      if (h) {
        const z = U.clamp(h.z, ZMIN, ZMAX);
        if (!c.goal || c.goal.k !== 'hover' || Math.abs(c.goal.z - z) > 0.3) { c.goal = { k: 'hover', z }; c.vSet = 0; c.vCur = 0; if (c.st !== 'move') go(c, 'move'); }
        if (c.gull) gullOff(c);
      }
    }
  };
  P.release = function (x, y, id) {
    const c = P.c, pt = P.ptrs[id];
    delete P.ptrs[id];
    if (!pt || G().phase !== 'work') return;
    if (pt.kind === 'load') {
      if (pt.t < 0.3 && c.box) poke(c, x);
      else if (c.st === 'over') c.vSet = 0;
    } else if (pt.kind === 'lower') {
      if (pt.t < 0.28) tapLower(c);
      else c.vSet = 0;                 /* 長押しをやめた → とちゅうで止まる */
    } else if (pt.kind === 'pull' && c.box) {
      const tg = placeTarget(c.goal ? tZ(c.goal) : c.zt, false);
      if (tg) setGoal(c, tg);
    }
  };

  /* ---------- 毎フレーム ---------- */
  function trolley(c, z, dt, k) {
    const d = z - c.zt;
    const vmax = (c.box ? (c.box.empty ? 22 : 18) : 24) * k, acc = 19 * k;
    const want = Math.sign(d) * Math.min(vmax, Math.sqrt(2 * acc * Math.abs(d)));
    c.tv = U.clamp(want, c.tv - acc * dt, c.tv + acc * dt);
    c.zt += c.tv * dt;
    if ((z - c.zt) * d <= 0 || (Math.abs(z - c.zt) < 0.03 && Math.abs(c.tv) < 0.5)) { c.zt = z; c.tv = 0; return true; }
    return false;
  }
  function swing(c, dt) {
    const acc = (c.tv - c.tvp) / Math.max(1e-4, dt);
    c.tvp = c.tv;
    const l = Math.max(3, CR.TRY - 2.5 - c.hy);
    const w2 = 9.81 / l;
    const light = c.box ? (c.box.empty ? 1.5 : 1) : 0.7;
    /* 止まっているときは、運転手がゆれを止める（下ろしているあいだは、しっかり。つついた直後はそのまま） */
    const still = Math.abs(c.tv) < 0.2 && c.pokeT > 2.2 ? (c.auto || P.watching() || c.st === 'over' ? 1 : 0.5) : 0;
    const k2 = w2 * (1 + 2 * still);
    const damp = 2 * Math.sqrt(k2) * (0.12 + 0.88 * still);
    c.swv += (-k2 * c.sw - U.clamp(acc, -40, 40) / l * 0.06 * light - damp * c.swv) * dt;
    c.sw += c.swv * dt;
    if (Math.abs(c.sw) > 0.26) { c.sw = Math.sign(c.sw) * 0.26; c.swv *= -0.3; }
  }
  /* さわらずに見ている（はじめから、または 10 秒さわっていない）→ もとの自動の速さで進める */
  P.watching = function () { return !P.active || P.inputT > 10; };
  P.speedK = function () {
    if (P.rush) return 1.9;
    if (P.watching()) return G().t > 34 ? 3.0 : 2.6;
    return 1.6;
  };
  function autoWait(kind) {
    if (P.rush) return 0;
    if (!P.active) return kind === 'idle' ? 0.4 : 0.15;
    if (P.watching()) return 0;
    return kind === 'over' ? 3 : kind === 'idle' ? 2 : 2.5;
  }

  P.update = function (dt) {
    const c = P.c;
    if (!c) return;
    const Gm = G();
    P.inputT += dt;
    P.itemPulse = Math.max(0, P.itemPulse - dt);
    for (const id in P.ptrs) P.ptrs[id].t += dt;
    for (const s of P.newStamps) s.t += dt;
    P.newStamps = P.newStamps.filter((s) => s.t < 3.2);
    updItems(dt);
    updFx(dt);
    updFalling(dt);
    /* 遅れて傾く（ふらふら → ぐらっ） */
    for (const pd of P.pend) {
      pd.t -= dt;
      if (pd.t <= 0) {
        const row = rows()[pd.r];
        if (row.meta[row.h - 1] === pd.box && !pd.box.tilt) {
          pd.box.tilt = (rnd() < 0.5 ? -1 : 1) * (0.24 + rnd() * 0.06); pd.box.ta = 0; pd.box.dz = pd.box.tilt > 0 ? 0.7 : -0.7;
          P.stamp('topple'); call('slide');
          fx('dust', HX + 5.8, S.rowTop(pd.r) - TIER, S.rowZ(pd.r) + S.oz, 5);
          checkRow(pd.r);
        }
        pd.done = true;
      }
    }
    P.pend = P.pend.filter((p) => !p.done);
    if (Gm.phase !== 'work') { park(c, dt); return; }

    c.pokeT += dt;
    c.warn = Math.max(0, c.warn - dt);
    c.shake = Math.max(0, c.shake - dt);
    /* つついて大きくゆらした（ぶらんこ） */
    if (c.pokeT > 3) c.swung = false;
    if (Math.abs(c.sw) > 0.14 && c.box && c.pokeT < 3 && !c.swung) { c.swung = true; P.stamp('swing'); }
    /* 押している指（長押しで下ろす） */
    let hold = 0;
    for (const id in P.ptrs) {
      const pt = P.ptrs[id];
      if (pt.kind === 'lower') hold = 1;
      if (pt.kind === 'load' && !pt.moved && pt.t > 0.3 && c.box) {
        if (c.st === 'carry') { const tg = placeTarget(c.zt, false); if (tg) { c.goal = tg; go(c, 'over'); } }
        if (c.st === 'over') hold = 1;
      }
    }
    c.hold = hold;
    if (c.hold && c.gull && c.vCur > 3) gullOff(c);

    /* モーターの熱 */
    c.heat = Math.max(0, c.heat - dt * (c.stuck ? (P.rush ? 0.5 : 0.09) : 0.08));
    /* 熱くなってきた：ときどき小さなけむり（そろそろ止まるよ） */
    if (!c.stuck && c.heat > 0.65 && Math.random() < dt * 1.2) { const hp = CR.hangPos(c); fx('smoke', HX + U.lerp(-2, 2, rnd()), hp.y + 0.6, hp.z, 1, { s: 0.5, life: 1.4 }); }
    if (!c.stuck && c.heat >= 1) {
      c.stuck = true; c.stuckT = 0; c.vSet = 0;
      call('fizzle'); P.stamp('smoke');
    }
    if (c.stuck) {
      c.stuckT += dt;
      c.tv = U.approach(c.tv, 0, 8, dt); c.zt += c.tv * dt;
      c.vCur = Math.max(0, c.vCur - 20 * dt); c.hy -= c.vCur * dt;
      /* けむりは吊り具のモーターから（画面の中で見えるところ） */
      if (Math.random() < dt * 5) { const hp = CR.hangPos(c); fx('smoke', HX + U.lerp(-3, 3, rnd()), hp.y + 0.6, hp.z, 1); }
      swing(c, dt);
      if (c.heat < 0.3) { c.stuck = false; c.heat = 0.15; call('restart'); P.stamp('fix'); fx('star', HX, CR.TRY + 3, c.zt, 6); }
      return;
    }
    const k = P.speedK();
    c.stT += dt;
    const ty = travelY();
    switch (c.st) {
      case 'idle': {
        if (c.hy < ty) c.hy = Math.min(ty, c.hy + 12 * k * dt); else c.hy = U.approach(c.hy, ty, 2, dt);
        if (c.cmdQ) { const q = c.cmdQ; c.cmdQ = null; command(c, { z: q.z }); break; }
        const tr = stopTruck();
        if ((P.rush ? c.stT > 0.7 : P.inputT > autoWait('idle')) && Gm.t > c.startAt && c.stT > 0.3) {
          /* 地面に置いたままの箱を先に片づける。船がいっぱいになったら、もう取りに行かない */
          let gs = -1;
          for (let s = 0; s < P.ground.length; s++) { const gb = P.ground[s].boxes; if (gb.length && !gb[gb.length - 1].open) { gs = s; if (GSLOTS[s] === LANE) break; } }
          if (gs >= 0 && (P.shipCount() < QUOTA || P.rush || GSLOTS[gs] === LANE)) setGoal(c, { k: 'ground', s: gs, pick: true });
          else if (tr && tr.boxes.length && !tr.ret && !tr.boxes[tr.boxes.length - 1].open && P.shipCount() < QUOTA) setGoal(c, { k: 'truck', t: tr, pick: true });
        }
        break;
      }
      case 'move': {
        if (c.hy < ty - 0.05) c.hy = Math.min(ty, c.hy + 13 * k * dt);
        if (c.hy > ty - 3.2 || c.goal.k === 'hover' && c.hy > ty - 6) {
          if (c.goal.k === 'truck' && !(c.goal.t.st === 'stop')) { go(c, c.box ? 'carry' : 'idle'); c.goal = null; break; }
          if (trolley(c, tZ(c.goal), dt, k)) {
            if (c.goal.pick) go(c, 'down');
            else if (c.box && c.goal.k !== 'hover') go(c, 'over');
            else go(c, c.box ? 'carry' : 'idle');
          }
        }
        break;
      }
      case 'down': {
        const tg = c.goal, b = topOf(tg);
        if (!b || b.open || (tg.k === 'truck' && tg.t.st !== 'stop')) { go(c, 'up'); break; }
        const top = surf(tg);
        c.zt = U.approach(c.zt, tZ(tg), 8, dt);
        const d = c.hy - top;
        c.hy = Math.max(top, c.hy - Math.min(15 * k, (1.4 + d * 2.4) * k) * dt);
        if (c.hy <= top + 0.01) { go(c, 'lock'); call('clunk', 0.9, 0); }
        break;
      }
      case 'lock': {
        if (c.stT > 0.18 / k) c.lock = 1;
        if (c.stT >= 0.36 / k) {
          const tg = c.goal, b = topOf(tg);
          if (b && !b.open) {
            if (tg.k === 'ship') { S.takeBox(tg.r); checkRow(tg.r); S.kick(0.06); }
            else {
              stack(tg).pop();
              if (tg.k === 'truck' && tg.t.squish > 0.3 && tg.t.boxes.length < 3) { call('pop', 3); P.stamp('fix'); }
            }
            if (b.tilt) { b.tilt = 0; b.dz = 0; b.ta = 0; P.stamp('fix'); fx('star', HX, surf(tg) + TIER, tZ(tg), 5); call('mend'); }
            b.at = null;
            c.box = b; c.load = b.col;
            /* 空っぽは軽いので、ひょいっと上がる */
            if (b.empty) c.swv += (rnd() - 0.5) * 0.08;
            call('hoist', 0, 1.2 / k);
          } else c.lock = 0;
          go(c, 'up');
        }
        break;
      }
      case 'up': {
        c.hy = Math.min(ty, c.hy + (c.box && c.box.empty ? 14 : 11) * k * dt);
        if (c.hy >= ty - 0.01) {
          go(c, c.box ? 'carry' : 'idle');
          if (c.cmdQ) { const q = c.cmdQ; c.cmdQ = null; command(c, { z: q.z }); }
        }
        break;
      }
      case 'carry': {
        c.hy = U.approach(c.hy, ty, 3, dt);
        if ((P.rush ? c.stT > 0.7 : P.inputT > autoWait('carry')) && c.stT > 0.2) {
          const tg = autoRow(c.box) || placeTarget(c.zt, false);
          if (tg) { c.auto = P.watching() || P.rush; setGoal(c, tg); }
        }
        break;
      }
      case 'over': {
        const tg = c.goal;
        if (tg.k === 'truck' && tg.t.st !== 'stop') { go(c, 'carry'); c.goal = null; break; }
        const base = surf(tg) + TIER;
        c.zt = U.approach(c.zt, tZ(tg), 6, dt);
        let vt = c.hold ? V_HOLD : c.vSet;
        if (!c.hold && c.vSet === 0 && (P.rush ? c.stT > 0.9 : P.inputT > autoWait('over')) && c.stT > 0.25) {
          c.auto = P.watching() || P.rush;
          c.vSet = c.auto ? (P.watching() ? 7.4 : 5.2) : V_TAP; vt = c.vSet;
        }
        /* 高いところは速く、着く前だけ選んだ速さに（長押しでも待たせすぎない） */
        const far = vt > 0 ? Math.max(vt, Math.min(13, (c.hy - base) * 1.5)) : 0;
        c.vCur = far > c.vCur ? Math.min(far, c.vCur + 16 * dt) : Math.max(far, c.vCur - 20 * dt);
        if (c.hold) c.auto = false;
        c.hy -= c.vCur * dt;
        if (c.hy <= base) { c.hy = base; land(c); }
        break;
      }
      case 'unlock': {
        if (c.stT > 0.15 / k) c.lock = 0;
        if (c.stT >= 0.3 / k) go(c, 'up');
        break;
      }
    }
    /* 止まったまま待つと、カモメがとまる */
    const still = c.box && (c.st === 'carry' || c.st === 'over') && c.vCur < 0.1 && Math.abs(c.sw) < 0.05;
    c.stillT = still ? c.stillT + dt : 0;
    if (c.stillT > 4.2 && !c.gull) { c.gull = { t: 0 }; }
    if (c.gull) {
      c.gull.t += dt;
      if (c.gull.t > 1.3 && !c.gull.landed) { c.gull.landed = true; P.stamp('gull'); call('gull'); }
      if (!c.box) c.gull = null;
    }
    swing(c, dt);
  };
  function land(c) {
    const p = CR.hangPos(c);
    const off = c.auto ? 0 : p.z - c.zt;
    const box = c.box;
    c.box = null; c.load = -1;
    const v = c.vCur;
    c.vSet = 0; c.vCur = 0;
    placeBox(c.goal, box, v, off, false);
    c.sw *= 0.15; c.swv *= 0.15; c.pokes = []; c.warn = 0;
    if (P.firstPlace) P.firstPlace = false;
    go(c, 'unlock');
  }
  function park(c, dt) {
    c.box = null; c.load = -1;
    c.zt = U.approach(c.zt, CR.PARK, 2, dt);
    c.hy = U.approach(c.hy, QY + 38, 1.5, dt);
    c.tv = 0;
    swing(c, dt);
  }

  /* ---------- 落ちてくる荷 ---------- */
  function updFalling(dt) {
    for (const f of P.falling) {
      f.vy -= 9.81 * 1.6 * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt; f.vz *= Math.exp(-dt * 2);
      const tg = placeTarget(f.z, true);
      const sy = tg ? surf(tg) : QY;
      if (f.y <= sy) {
        if (tg) placeBox(tg, f.box, -f.vy, U.clamp((f.z - tZ(tg)) * 2.2, -1.6, 1.6), true);
        f.dead = true;
      }
    }
    P.falling = P.falling.filter((f) => !f.dead);
  }

  /* ---------- こぼれた中身 ---------- */
  function updItems(dt) {
    let auto = P.rush;
    for (const it of P.items) {
      if (it.st === 'back') {
        it.bt += dt / 0.5;
        const bp = boxPos(it.box);
        if (!bp || it.bt >= 1) {
          it.dead = true;
          it.box.left--;
          if (it.box.left <= 0) {
            it.box.open = false;
            if (bp) fx('star', bp.x + S.CL * 0.5, bp.y + TIER * 0.6, bp.z, 6);
            call('door'); P.stamp('fix');
          }
          continue;
        }
        const u = U.easeInOut(it.bt), tx = bp.x + S.CL * 0.5 - 0.5, ty = bp.y + TIER * 0.5, tz = bp.z;
        it.x = U.lerp(it.fx0, tx, u); it.z = U.lerp(it.fz0, tz, u);
        it.y = U.lerp(it.fy0, ty, u) + Math.sin(u * Math.PI) * 3;
        it.rot += dt * 10;
        continue;
      }
      if (auto && it.st !== 'fly') { pickItem(it); auto = false; P.autoPick = 0.35; continue; }
      it.mend = Math.max(0, it.mend - dt * 2);
      const gy = groundY(it.x, it.z);
      if (it.st === 'float') {
        it.y = 0.12 + Math.sin(GC.game.t * 2 + it.hue * 6) * 0.12;
        it.x += 0.25 * dt; it.rot += Math.sin(GC.game.t + it.hue * 5) * dt * 0.5;
        continue;
      }
      if (it.st === 'rest') { if (gy > -0.5) it.y = gy + it.r * 0.7; continue; }
      it.vy -= 9.81 * 1.3 * dt;
      it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt; it.rot += it.vr * dt;
      const floor = gy > -0.5 ? gy + it.r * 0.7 : 0.1;
      if (it.y <= floor) {
        it.y = floor;
        if (gy <= -0.5) { it.st = 'float'; it.wet = true; call('splash'); continue; }
        if (it.vy < -2.2) {
          if (it.kind === PLATE && !it.broken && !it.mended) { it.broken = true; call('crack'); }
          it.vy = -it.vy * (it.kind === 0 ? 0.6 : 0.33);
          it.vx *= 0.7; it.vz *= 0.7; it.vr *= 0.6;
          if (it.kind === 0) call('bounceBall');
        } else {
          it.vy = 0; it.vx *= Math.exp(-dt * 6); it.vz *= Math.exp(-dt * 6); it.vr *= Math.exp(-dt * 5);
          if (Math.hypot(it.vx, it.vz) < 0.2) it.st = 'rest';
        }
      }
    }
    if (P.autoPick > 0) P.autoPick -= dt;
    P.items = P.items.filter((it) => !it.dead);
  }
  function updFx(dt) {
    for (const f of P.fx) {
      f.t += dt;
      if (f.type === 'star') { f.vy -= 3 * dt; }
      else if (f.type === 'dust') { f.vx *= Math.exp(-dt * 1.5); f.vz *= Math.exp(-dt * 1.5); f.vy *= Math.exp(-dt * 1.2); }
      else if (f.type === 'gull') { f.vy += 1.5 * dt; }
      else if (f.type === 'spray') { f.vy -= 9.81 * dt; }
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    }
    P.fx = P.fx.filter((f) => f.t < f.life);
  }

  /* ---------- まとめ ---------- */
  /* 船に自分で積んだ数・傾いたまま・ふらつく列 */
  P.shipCount = function () { let n = 0; for (const row of rows()) for (let t = 0; t < row.h; t++) if (row.meta[t]) n++; return n; };
  P.tilted = function () { let n = 0; for (const row of rows()) for (let t = 0; t < row.h; t++) if (row.meta[t] && row.meta[t].tilt) n++; return n; };
  P.wobbly = function () { return rows().some((r) => r.wob > 0); };
  /* 出港してよいか：数がそろって、手がすいていて、こぼれたものがない */
  P.ready = function () {
    const c = P.c;
    return P.shipCount() >= QUOTA && !c.box && (c.st === 'idle' || c.st === 'up') && !c.stuck && !P.items.length && !P.falling.length;
  };
  /* 出港の前に、残っているものを片づける（間に合わなかったとき） */
  P.tidy = function () {
    for (const it of P.items) { it.st = 'back'; it.bt = 0; it.fx0 = it.x; it.fy0 = it.y; it.fz0 = it.z; }
    if (P.c.box) { P.c.box = null; P.c.load = -1; }
    P.c.stuck = false;
  };

  /* ---------- 合図（指のヒント）を出す場所 ---------- */
  P.hint = function () {
    const c = P.c, Gm = G();
    if (Gm.phase !== 'work') return null;
    const idle = P.inputT;
    if (c.stuck) { const hp = CR.hangPos(c); return { x: HX, y: hp.y + 1, z: hp.z, kind: 'rub' }; }
    if (P.items.length && idle > 2.5) {
      const it = P.items.find((q) => q.st !== 'back' && q.st !== 'fly');
      if (it) return { x: it.x, y: it.y, z: it.z, kind: 'tap' };
    }
    const tr = stopTruck();
    if (!P.active) {
      if (Gm.t > 1.8 && c.st === 'idle' && tr && tr.boxes.length) return { x: tr.x - 0.3, y: QY + 1.45 + TIER, z: tr.z, kind: 'tap' };
      return null;
    }
    /* 上に来たら、すぐ「長押し」の合図（はじめの3回） */
    if (c.st === 'over' && c.vCur < 0.1 && P.lowered < 3 && c.stT > 0.4 && idle > 0.6) return { x: HX, y: surf(c.goal) + TIER * 0.5, z: tZ(c.goal), kind: 'hold' };
    if (idle < 2.6) return null;
    if (c.st === 'idle' && tr && tr.boxes.length && !tr.ret) return { x: tr.x - 0.3, y: QY + 1.45 + TIER * tr.boxes.length, z: tr.z, kind: 'tap' };
    if (c.st === 'carry') { const tg = autoRow(c.box); if (tg) return { x: HX, y: surf(tg) + TIER * 0.5, z: tZ(tg), kind: 'tap' }; }
    /* 道をふさいでいる箱：つかんでどかそう */
    const lb = P.ground[GSLOTS.indexOf(LANE)].boxes;
    if (!c.box && c.st === 'idle' && lb.length) return { x: HX, y: QY + TIER * lb.length - TIER * 0.5, z: LANE, kind: 'tap' };
    if (!c.box && idle > 3.5) {
      for (let r = 0; r < S.NR; r++) { const b = S.topBox(r); if (b && b.tilt) return { x: HX, y: S.rowTop(r) - TIER * 0.5, z: S.rowZ(r) + S.oz, kind: 'tap' }; }
    }
    return null;
  };
})(window);
