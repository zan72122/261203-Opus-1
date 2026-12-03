/* ガントリークレーン — 進行（はじめ → 積みこみ → 満載・汽笛 → 出港 → 夕暮れ）とクレーンの段取り */
(function (g) {
  'use strict';
  const GC = g.GC, U = GC.U, cam = GC.cam, CR = GC.crane, S = GC.ship, port = GC.port;
  const QY = CR.QY;
  const A = () => GC.audio;

  const G = GC.game = {
    t: 0, phase: 'work', S: 0, cranes: [], trucks: [], taps: 0, rings: [],
    tFull: -1, tHorn: -1, fade: 0, fadeOut: false, replay: { a: 0 }, tugs: [], hint: 0, boostAll: 0
  };
  /* 段取りの時間（秒）：おろす・つかむ・上げる・運ぶ・おろす・はなす・もどる */
  const T = { down1: 0.9, lock: 0.3, up1: 1.0, move: 1.7, down2: 0.9, unlock: 0.3, back: 1.1 };
  const LANES = [-14, -19.5, -25];
  const TRAVEL_Y = 31.5;

  /* 受け持ちのくぼみ（列, 段）：積む順番。主役は海側の列（トロリーが長く走る） */
  const HOLES = [
    [[9, 3], [8, 3], [11, 2], [10, 2], [11, 3], [10, 3]],
    [[2, 4], [1, 3], [0, 3], [1, 4], [0, 4]]
  ];
  const BASE = [4, 5];
  const CRANE_X = [36, -48];
  /* 遠くで休んでいるクレーン（ブームを上げている） */
  const IDLE_X = [-205, -268];

  G.init = function () {
    G.t = 0; G.phase = 'work'; G.S = 0; G.taps = 0; G.rings = []; G.tFull = -1; G.tHorn = -1;
    G.fade = 1; G.fadeOut = false; G.replay.a = 0; G.hint = 0; G.trucks = []; G.tugs = []; G.boostAll = 0;
    S.init(1 + Math.floor(Math.random() * 1000));
    port.initLines();
    G.cranes = [];
    for (let i = 0; i < CRANE_X.length; i++) {
      const c = CR.make(CRANE_X[i], i ? 1 : 0);
      c.idx = i;
      c.lane = LANES[i];
      c.jobs = S.makeHole(S.bayIndex(CRANE_X[i]), HOLES[i], BASE[i]);
      c.job = 0; c.st = 'wait'; c.stT = 0; c.k = 1; c.boost = 0; c.idle = 0;
      c.zt = c.lane; c.hy = QY + 9 + i * 2; c.from = { z: c.zt, y: c.hy };
      c.truck = null;
      /* 奥の2基は、はじめから動いている */
      c.auto = i > 0;
      c.startAt = i === 0 ? 4.2 : 0.6 + i * 1.4;
      G.cranes.push(c);
      c.truck = spawnTruck(c, 'stop');
      c.queue = c.jobs.length > 1 ? spawnTruck(c, 'queue') : null;
      if (c.queue) c.queue.st = 'in';
    }
    for (let i = 0; i < IDLE_X.length; i++) {
      const c = CR.make(IDLE_X[i], 1);
      c.idx = 2 + i; c.rest = true; c.idle = 0; c.jobs = []; c.job = 0; c.st = 'done'; c.boom = 1; c.zt = CR.PARK; c.hy = QY + 38; c.k = 1; c.boost = 0;
      G.cranes.push(c);
    }
  };

  /* ---------- トレーラー ---------- */
  /* クレーンの下に1台止まり、うしろにもう1台が並んで待つ */
  const QGAP = 21;
  function spawnTruck(c, where) {
    const r = Math.random;
    const t = {
      cr: c, x: c.x - (where === 'stop' ? 0 : where === 'queue' ? QGAP : 95), z: c.lane, ang: 0, col: Math.floor(r() * 4), cont: Math.floor(r() * S.CCOL.length),
      st: where === 'stop' ? 'stop' : 'in', v: 0, a: where === 'far' ? 0 : 1, s: 0, tx: c.x - QGAP
    };
    G.trucks.push(t);
    return t;
  }
  function updTruck(t, dt) {
    const c = t.cr;
    if (t.st === 'in') {
      /* 止まる位置（前があいていればクレーンの下、ふさがっていれば列のうしろ） */
      t.tx = (c.truck === t) ? c.x : c.x - QGAP;
      const d = t.tx - t.x;
      const vmax = Math.min(10, Math.sqrt(2 * 2.6 * Math.max(0, d)) + 0.3);
      t.v = Math.min(vmax, t.v + 4.5 * dt);
      t.x += t.v * dt;
      t.a = Math.min(1, t.a + dt * 0.8);
      if (d <= 0.05) { t.x = t.tx; t.v = 0; if (c.truck === t) t.st = 'stop'; }
    } else if (t.st === 'out') {
      /* 前へ進んで、左（ヤードの方）へ曲がる */
      t.v = Math.min(8, t.v + dt * 2.5);
      t.s += t.v * dt;
      const turnX = c.x + 20, R = 10;
      const s1 = turnX - c.x;
      if (t.s < s1) { t.x = c.x + t.s; t.z = c.lane; t.ang = 0; }
      else if (t.s < s1 + R * Math.PI / 2) {
        const a = (t.s - s1) / R;
        t.x = turnX + Math.sin(a) * R; t.z = c.lane - (1 - Math.cos(a)) * R; t.ang = -a;
      } else {
        const s2 = t.s - s1 - R * Math.PI / 2;
        t.x = turnX + R; t.z = c.lane - R - s2; t.ang = -Math.PI / 2;
      }
      if (t.z < -36) t.a = Math.max(0, t.a - dt * 1.2);
      if (t.a <= 0) t.dead = true;
    }
  }
  /* 前のトレーラーが出たら、並んでいたのを前へ。新しい1台を列に呼ぶ */
  function nextTruck(c) {
    const q = c.queue;
    c.truck = q || null;
    if (q) q.st = 'in';
    c.queue = null;
    const left = c.jobs.length - c.job - (c.truck ? 2 : 1);
    if (left > 0) c.queue = spawnTruck(c, 'far');
  }

  /* ---------- クレーンの段取り ---------- */
  function go(c, st) { c.st = st; c.stT = 0; c.from = { z: c.zt, y: c.hy }; }
  function startJob(c) {
    if (c.st !== 'wait' || c.job >= c.jobs.length || G.phase !== 'work') return false;
    go(c, 'down1');
    A().clunk && A().clunk(0.4, c.idx);
    return true;
  }
  G.startJob = startJob;

  function slotOf(c) { return c.jobs[c.job]; }
  const SP = {};
  function pickY(c) { return QY + 1.45 + S.TIER + 0.03; }

  function updCrane(c, dt) {
    if (c.rest) { c.hl = Math.max(0, c.hl - dt * 1.5); return; }
    /* 速さ：さわると速くなる、奥のクレーンは主役に合わせる */
    c.boost = Math.max(0, c.boost - dt);
    let k = 1 + 0.75 * U.sat(c.boost / 0.8);
    if (c.auto) {
      const hero = G.cranes[0];
      const hp = hero.job / hero.jobs.length, mp = c.job / c.jobs.length;
      k *= U.clamp(1 + (hp - mp) * 4, 0.85, 2.6);
    }
    if (G.boostAll > 0) k = Math.max(k, 2.2);
    c.k = k;
    const dtk = dt * k;
    c.stT += dtk;
    const prevZ = c.zt;
    const tr = c.truck;
    switch (c.st) {
      case 'wait': {
        c.idle += dt;
        if (c.job < c.jobs.length && G.phase === 'work') {
          /* はじめの1回は合図を出して待つ。そのあとは少し待って自動で続ける */
          const first = c.idx === 0 && c.job === 0;
          const wait = c.auto ? 0.5 : (first ? Math.max(0, c.startAt - G.t + c.idle) : 0.8);
          if (G.t > c.startAt && c.idle > wait) startJob(c);
        }
        break;
      }
      case 'down1': {
        const ty = pickY(c);
        const ready = tr && tr.st === 'stop';
        const u = U.easeInOut(c.stT / T.down1);
        c.zt = U.lerp(c.from.z, c.lane, u);
        c.hy = U.lerp(c.from.y, ready ? ty : Math.max(ty + 4, c.from.y), u);
        if (c.stT >= T.down1 && ready) { c.hy = ty; go(c, 'lock'); A().clunk && A().clunk(0.9, c.idx); }
        break;
      }
      case 'lock': {
        if (c.stT > T.lock * 0.5) c.lock = 1;
        if (c.stT >= T.lock) {
          c.load = tr.cont; tr.cont = -1; tr.st = 'out'; tr.v = 0;
          nextTruck(c);
          go(c, 'up1');
          A().hoist && A().hoist(c.idx, T.up1 / c.k);
        }
        break;
      }
      case 'up1': {
        const u = U.easeInOut(c.stT / T.up1);
        c.hy = U.lerp(c.from.y, TRAVEL_Y, u);
        if (c.stT >= T.up1) { go(c, 'move'); A().trolley && A().trolley(c.idx, T.move / c.k); }
        break;
      }
      case 'move': {
        S.slotPos(slotOf(c), SP);
        const u = U.easeInOut(c.stT / T.move);
        c.zt = U.lerp(c.from.z, SP.z, u);
        c.hy = Math.max(c.hy, TRAVEL_Y);
        if (c.stT >= T.move) go(c, 'down2');
        break;
      }
      case 'down2': {
        S.slotPos(slotOf(c), SP);
        const ty = SP.y + S.TIER * 0.5 + 0.02;
        const u = U.easeInOut(c.stT / T.down2);
        c.zt = U.approach(c.zt, SP.z, 6, dt);
        c.hy = U.lerp(c.from.y, ty, u);
        if (c.stT >= T.down2) {
          c.hy = ty; go(c, 'unlock');
          S.place(slotOf(c), c.load); c.load = -1;
          A().thud && A().thud(c.idx);
          c.sw *= 0.3; c.swv *= 0.3;
        }
        break;
      }
      case 'unlock': {
        if (c.stT > T.unlock * 0.5) c.lock = 0;
        if (c.stT >= T.unlock) { c.job++; c.called = false; go(c, 'back'); }
        break;
      }
      case 'back': {
        const u = U.easeInOut(c.stT / T.back);
        const done = c.job >= c.jobs.length;
        const tz = done ? CR.PARK : c.lane;
        c.zt = U.lerp(c.from.z, tz, u);
        c.hy = U.lerp(c.from.y, done ? QY + 34 : TRAVEL_Y - 6, Math.min(1, u * 1.6));
        if (c.stT >= T.back) { c.idle = 0; go(c, done ? 'done' : 'wait'); }
        break;
      }
      case 'done': {
        c.zt = U.approach(c.zt, CR.PARK, 2, dt);
        c.hy = U.approach(c.hy, QY + 38, 1.5, dt);
        break;
      }
    }
    /* 荷の振れ（ふりこ） */
    const v = (c.zt - prevZ) / Math.max(1e-4, dt);
    const acc = (v - c.zv) / Math.max(1e-4, dt);
    c.zv = v;
    const l = Math.max(3, CR.TRY - c.hy);
    const w2 = 9.81 / l;
    const accC = U.clamp(acc, -40, 40);
    c.swv += (-w2 * c.sw - accC / l * 0.55 - 2 * 0.22 * Math.sqrt(w2) * c.swv) * dt;
    c.sw += c.swv * dt;
    c.sw = U.clamp(c.sw, -0.12, 0.12);
    c.hl = Math.max(0, c.hl - dt * 1.5);
  }

  /* ---------- タグボート ---------- */
  function spawnTugs() {
    if (G.tugs.length) return;
    G.tugs.push({ x: 170, z: 190, tx: 54, tz: 64, ang: -2.3, fa: 1.45, a: 0, v: 0 });
    G.tugs.push({ x: -40, z: 300, tx: -118, tz: 62, ang: -1.8, fa: 1.75, a: 0, v: 0 });
  }

  /* ---------- 入力 ---------- */
  /* さわった場所からクレーンを選ぶ（主役がいちばん選ばれやすい） */
  function pickCrane(x, y) {
    let best = G.cranes[0], bd = 1e9;
    for (const c of G.cranes) {
      if (c.rest) continue;
      const p = CR.hangPos(c);
      let d = 1e9;
      if (cam.p(p.x, p.y, p.z)) d = Math.hypot(cam.sx - x, cam.sy - y);
      if (cam.p(c.x, CR.TRY, c.zt)) d = Math.min(d, Math.hypot(cam.sx - x, cam.sy - y));
      const lim = c.idx === 0 ? 1e9 : 70;
      if (d < lim && d - (c.idx === 0 ? 80 : 0) < bd) { bd = d - (c.idx === 0 ? 80 : 0); best = c; }
    }
    return best;
  }
  G.tap = function (x, y, drag) {
    G.taps++;
    if (!drag) G.rings.push({ x, y, t: 0 });
    if (G.phase === 'work') {
      const c = pickCrane(x, y);
      if (c.st === 'wait') { if (G.t > 0.6) { c.startAt = Math.min(c.startAt, G.t); c.idle = 99; startJob(c); } }
      c.boost = Math.max(c.boost, drag ? 0.5 : 1.6);
      c.hl = 1;
      if (!drag) A().tap && A().tap();
    } else if (G.phase === 'after' || G.phase === 'depart') {
      /* 夕暮れ：さわったクレーンの明かりがきらめく */
      const c = pickCrane(x, y);
      c.hl = 1;
      if (!drag) A().chime && A().chime(c.idx);
    }
  };

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt;
    if (G.fadeOut) { G.fade = Math.max(0, G.fade - dt * 0.7); if (G.fade <= 0) { G.init(); return; } }
    else G.fade = Math.min(1, G.fade + dt * 0.9);
    for (const c of G.cranes) updCrane(c, dt);
    for (const t of G.trucks) updTruck(t, dt);
    G.trucks = G.trucks.filter((t) => !t.dead);
    for (const r of G.rings) r.t += dt;
    G.rings = G.rings.filter((r) => r.t < 0.9);
    G.boostAll = Math.max(0, G.boostAll - dt);
    S.update(dt);

    const left = G.cranes.reduce((n, c) => n + (c.jobs.length - c.job), 0);
    if (G.phase === 'work') {
      G.S = Math.max(G.S, 0.85 * U.sat(G.t / 52));
      if (left <= 4) spawnTugs();
      /* 保険：44秒をこえたら全部のクレーンを急がせる（汽笛が60秒をこえないように） */
      if (G.t > 44) G.boostAll = 0.5;
      if (left === 0 && G.cranes.every((c) => c.st === 'done' || c.st === 'back')) { G.phase = 'full'; G.tFull = G.t; A().full && A().full(); }
    }
    if (G.tFull >= 0) {
      const tf = G.t - G.tFull;
      /* 最後にもう少し沈む */
      const settle = 0.55 * U.easeInOut(tf / 2.6);
      S.sink = S.loaded * S.PER + settle;
      /* ブームを上げる（少しずつずらして） */
      for (const c of G.cranes) {
        if (c.rest) continue;
        const b0 = 1.6 + c.idx * 0.9;
        const u = U.sat((tf - b0) / 7.5);
        c.boom = U.easeInOut(u);
        if (tf > b0 && !c.boomSnd) { c.boomSnd = true; A().boom && A().boom(c.idx); }
      }
      if (tf > 3.6 && G.tHorn < 0) { G.tHorn = G.t; G.phase = 'depart'; S.horn = 5; A().horn && A().horn(); }
    }
    if (G.tHorn >= 0) {
      const th = G.t - G.tHorn;
      G.S = Math.max(G.S, 0.9 + 1.45 * U.easeOut(U.sat(th / 48)) + 0.15 * U.sat((th - 48) / 60));
      /* もやい綱を外す */
      for (const ln of port.lines) ln.rel = U.sat((th - 1.5 - ln.order * 0.9) / 2.2);
      /* 横に離れてから、前（夕日のほう）へ */
      S.oz = 46 * U.easeInOut(U.sat((th - 4) / 20));
      const tg = th - 15;
      if (tg > 0) S.ox = -(0.5 * 0.32 * Math.min(tg, 22) * Math.min(tg, 22) + 7 * Math.max(0, tg - 22));
      S.smoke = U.sat((th - 2) / 3) * (1 - U.sat((th - 50) / 20));
      if (th > 26 && G.phase === 'depart') G.phase = 'after';
      if (th > 24) G.replay.a = Math.min(1, G.replay.a + dt * 0.8);
      if (th > 125 && !G.fadeOut) G.fadeOut = true;
    }
    /* タグボート */
    for (let i = 0; i < G.tugs.length; i++) {
      const tg = G.tugs[i];
      const px = tg.x, pz = tg.z;
      tg.a = Math.min(1, tg.a + dt * 0.5);
      if (G.tHorn < 0 || G.t - G.tHorn < 3) {
        tg.x = U.approach(tg.x, tg.tx, 0.35, dt); tg.z = U.approach(tg.z, tg.tz, 0.35, dt);
      } else {
        const th = G.t - G.tHorn;
        if (th < 20) { tg.x = U.approach(tg.x, tg.tx + S.ox, 2, dt); tg.z = U.approach(tg.z, tg.tz + S.oz + Math.min(12, th), 1.2, dt); }
        else { tg.x += (i ? -4 : 3) * dt; tg.z += 3 * dt; tg.a = Math.max(0, 1 - (th - 20) / 25); }
      }
      /* 向き：走っているあいだは進む方へ、着いたら船から離れる向き（綱を引く） */
      const vx = (tg.x - px) / dt, vz = (tg.z - pz) / dt, sp = Math.hypot(vx, vz);
      const want = sp > 2.5 && Math.hypot(tg.x - tg.tx - S.ox, tg.z - tg.tz - S.oz) > 10 ? Math.atan2(vz, vx) : tg.fa;
      tg.ang = U.lerpAngle(tg.ang, want, Math.min(1, dt * 0.8));
    }
    S.lights = U.sstep(0.4, 1.4, G.S);
    G.hint = (G.phase === 'work' && G.cranes[0].job === 0 && G.cranes[0].st === 'wait' && G.t > 1.8) ? Math.min(1, G.hint + dt * 2) : Math.max(0, G.hint - dt * 3);
    if (GC.audio && GC.audio.update) GC.audio.update(dt, G);
  };
})(window);
