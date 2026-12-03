/* ガントリークレーン — 進行（積みこみ → 満載・汽笛 → 出港 → 夕暮れ）、トレーラーの列、奥のクレーン、終わり方の分岐 */
(function (g) {
  'use strict';
  const GC = g.GC, U = GC.U, cam = GC.cam, CR = GC.crane, S = GC.ship, port = GC.port, P = GC.play;
  const QY = CR.QY;
  const call = (name, ...a) => { const au = GC.audio; if (au && au[name]) au[name](...a); };

  const G = GC.game = {
    t: 0, phase: 'work', S: 0, cranes: [], trucks: [], taps: 0, rings: [],
    tFull: -1, tHorn: -1, fade: 0, fadeOut: false, replay: { a: 0 }, tugs: [], hint: 0, hintP: null, boostAll: 0,
    end: '', night: false, camAt: -1, readyT: 0, warned: false, sink0: 0
  };
  /* 奥のクレーン（自動）の段取りの時間（秒） */
  const T = { down1: 0.9, lock: 0.3, up1: 1.0, move: 1.7, down2: 0.9, unlock: 0.3, back: 1.1 };
  const TRAVEL_Y = 31.5;
  /* 主役のベイのくぼみ（列, 段）と、奥のクレーンが積む順番 */
  const HOLES0 = [[2, 3], [3, 3], [0, 2], [1, 2], [0, 3], [1, 3]];
  const HOLES1 = [[2, 4], [1, 3], [0, 3], [1, 4], [0, 4]];
  const CRANE_X = [36, -48], LANES = [P.LANE, -19.5];
  /* 遠くで休んでいるクレーン（ブームを上げている） */
  const IDLE_X = [-205, -268];

  G.init = function () {
    G.t = 0; G.phase = 'work'; G.S = 0; G.taps = 0; G.rings = []; G.tFull = -1; G.tHorn = -1;
    G.fade = 1; G.fadeOut = false; G.replay.a = 0; G.hint = 0; G.hintP = null; G.trucks = []; G.tugs = []; G.boostAll = 0;
    G.end = ''; G.night = false; G.camAt = -1; G.readyT = 0; G.warned = false; G.sink0 = 0; G.endT = 0;
    S.init(1 + Math.floor(Math.random() * 1000));
    port.initLines();
    G.cranes = [];
    /* 主役（手前）：さわって動かす */
    const h = CR.make(CRANE_X[0], 0);
    h.idx = 0; h.lane = LANES[0];
    S.makeHole(0, HOLES0, 4);
    P.reset(h);
    h.startAt = 3.4;
    G.cranes.push(h);
    h.truck = spawnTruck(h, 'stop');
    h.queue = spawnTruck(h, 'queue'); h.queue.st = 'in';
    /* 奥：自動で積む */
    const c = CR.make(CRANE_X[1], 1);
    c.idx = 1; c.lane = LANES[1];
    c.jobs = S.makeHole(S.bayIndex(CRANE_X[1]), HOLES1, 5);
    c.job = 0; c.st = 'wait'; c.stT = 0; c.k = 1; c.boost = 0; c.idle = 0; c.auto = true; c.startAt = 2.0;
    c.zt = c.lane; c.hy = QY + 11; c.from = { z: c.zt, y: c.hy };
    G.cranes.push(c);
    c.truck = spawnTruck(c, 'stop');
    c.queue = spawnTruck(c, 'queue'); c.queue.st = 'in';
    for (let i = 0; i < IDLE_X.length; i++) {
      const r = CR.make(IDLE_X[i], 1);
      r.idx = 2 + i; r.rest = true; r.idle = 0; r.jobs = []; r.job = 0; r.st = 'done'; r.boom = 1; r.zt = CR.PARK; r.hy = QY + 38; r.k = 1; r.boost = 0;
      G.cranes.push(r);
    }
    GC.camMode = 'work';
    if (GC.setCamera) GC.setCamera();
  };

  /* ---------- トレーラー ---------- */
  /* クレーンの下に1台止まり、うしろにもう1台が並んで待つ */
  const QGAP = 21;
  function spawnTruck(c, where) {
    const r = Math.random;
    const box = c.idx === 0 ? P.newBox() : { col: Math.floor(r() * S.CCOL.length), empty: false, door: 0, open: false, tilt: 0 };
    const t = {
      cr: c, x: c.x - (where === 'stop' ? 0 : where === 'queue' ? QGAP : 95), z: c.lane, ang: 0, col: Math.floor(r() * 4), boxes: [box],
      st: where === 'stop' ? 'stop' : 'in', v: 0, a: where === 'far' ? 0 : 1, s: 0, tx: c.x - QGAP,
      squish: 0, sway: 0, wait: 0, ret: 0, honkT: 1.5, ph: r() * 6
    };
    G.trucks.push(t);
    return t;
  }
  function laneBlocked() { return P.ground[P.GSLOTS.indexOf(P.LANE)].boxes.length > 0; }
  function updTruck(t, dt) {
    const c = t.cr;
    t.ph += dt;
    if (t.st === 'in') {
      /* 止まる位置（前があいていればクレーンの下、ふさがっていれば列のうしろ） */
      /* （主役のクレーンが荷を持って道の上にいるあいだは、手前で待ってくれる） */
      const wait = c.idx === 0 && (laneBlocked() || (P.c.box && Math.abs(P.c.zt - c.lane) < 4 && t.x < c.x - 9));
      if (c.truck === t) t.tx = wait ? c.x - 17 : c.x;
      else t.tx = Math.min(c.x - QGAP, c.truck ? c.truck.x - QGAP : c.x - QGAP);
      const d = t.tx - t.x;
      /* （何もさわらないときは少し急ぐ） */
      const hurry = c.idx === 0 && P.watching() ? 1.5 : 1;
      const vmax = Math.min(11 * hurry, Math.sqrt(2 * 3.2 * hurry * Math.max(0, d)) + 0.3);
      t.v = Math.min(vmax, t.v + 5 * hurry * dt);
      if (d <= 0.05) t.v = 0;
      t.x += t.v * dt;
      t.a = Math.min(1, t.a + dt * 0.8);
      if (d <= 0.05) {
        if (c.truck === t && Math.abs(t.tx - c.x) < 0.01) { t.x = c.x; t.st = 'stop'; }
        /* 道がふさがれている：プップー */
        if (c.truck === t && c.idx === 0 && laneBlocked() && G.phase === 'work') {
          t.honkT -= dt;
          if (t.honkT <= 0) { t.honkT = 2.8; call('honk', 2); P.stamp('block'); t.beep = 0.6; }
        }
      }
    } else if (t.st === 'stop') {
      if (c.idx === 0) {
        const n = t.boxes.length, open = t.boxes.some((b) => b.open);
        t.squish = U.approach(t.squish, n >= 3 ? 1 : 0, n >= 3 ? 5 : 9, dt);
        t.sway = n >= 2 ? Math.sin(t.ph * 2.6) * (0.08 + 0.07 * (n - 2)) : 0;
        if (t.ret > 0) {
          /* もう1つ積もうと運んでくるあいだは待つ */
          const coming = P.c.box && ((P.c.goal && P.c.goal.k === 'truck') || Math.abs(P.c.zt - c.lane) < 3);
          if (!coming) t.ret -= dt;
          if (t.ret <= 0 && !open) leave(t, true);
          else if (t.ret <= 0) t.ret = 0.5;
        } else if (n === 0) {
          const above = c.box && Math.abs(c.zt - c.lane) < 3;
          t.wait = above ? 0 : t.wait + dt;
          if (t.wait > (P.watching() ? 0.25 : 0.7) || G.phase !== 'work') leave(t, false);
        }
      }
    } else if (t.st === 'out') {
      /* 前へ進んで、左（ヤードの方）へ曲がる */
      t.sway = t.boxes.length >= 2 ? Math.sin(t.ph * 3.2) * 0.12 : 0;
      t.v = Math.min(t.boxes.length >= 2 ? 5 : 8, t.v + dt * 2.5);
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
    t.beep = Math.max(0, (t.beep || 0) - dt);
  }
  function leave(t, honk) {
    if (t.st !== 'stop') return;
    t.st = 'out'; t.v = 0; t.s = 0;
    if (honk) call('honk', 2);
    nextTruck(t.cr);
  }
  /* 前のトレーラーが出たら、並んでいたのを前へ。新しい1台を列に呼ぶ */
  function nextTruck(c) {
    const q = c.queue;
    c.truck = q || null;
    if (q) q.st = 'in';
    c.queue = null;
    let more;
    if (c.idx === 0) more = G.phase === 'work';
    else more = c.jobs.length - c.job - (c.truck ? 2 : 1) > 0;
    if (more) c.queue = spawnTruck(c, 'far');
  }

  /* ---------- 奥のクレーン（自動）の段取り ---------- */
  function go(c, st) { c.st = st; c.stT = 0; c.from = { z: c.zt, y: c.hy }; }
  function startJob(c) {
    if (c.st !== 'wait' || c.job >= c.jobs.length || G.phase !== 'work') return false;
    go(c, 'down1');
    call('clunk', 0.4, c.idx);
    return true;
  }
  function slotOf(c) { return c.jobs[c.job]; }
  const SP = {};
  function pickY() { return QY + 1.45 + S.TIER + 0.03; }

  function updCrane(c, dt) {
    if (c.rest) { c.hl = Math.max(0, c.hl - dt * 1.5); return; }
    /* 主役の進みぐあいに合わせる */
    c.boost = Math.max(0, c.boost - dt);
    let k = 1 + 0.75 * U.sat(c.boost / 0.8);
    const hp = Math.min(1, P.shipCount() / P.QUOTA), mp = c.job / c.jobs.length;
    k *= U.clamp(1 + (hp - mp) * 4, 0.7, 2.6);
    if (G.boostAll > 0) k = Math.max(k, 2.2);
    c.k = k;
    const dtk = dt * k;
    c.stT += dtk;
    const prevZ = c.zt;
    const tr = c.truck;
    switch (c.st) {
      case 'wait': {
        c.idle += dt;
        if (c.job < c.jobs.length && G.phase === 'work' && G.t > c.startAt && c.idle > 0.5) startJob(c);
        break;
      }
      case 'down1': {
        const ty = pickY();
        const ready = tr && tr.st === 'stop';
        const u = U.easeInOut(c.stT / T.down1);
        c.zt = U.lerp(c.from.z, c.lane, u);
        c.hy = U.lerp(c.from.y, ready ? ty : Math.max(ty + 4, c.from.y), u);
        if (c.stT >= T.down1 && ready) { c.hy = ty; go(c, 'lock'); call('clunk', 0.9, c.idx); }
        break;
      }
      case 'lock': {
        if (c.stT > T.lock * 0.5) c.lock = 1;
        if (c.stT >= T.lock) {
          const b = tr.boxes.pop();
          c.load = b ? b.col : 0; tr.st = 'out'; tr.v = 0;
          nextTruck(c);
          go(c, 'up1');
          call('hoist', c.idx, T.up1 / c.k);
        }
        break;
      }
      case 'up1': {
        const u = U.easeInOut(c.stT / T.up1);
        c.hy = U.lerp(c.from.y, TRAVEL_Y, u);
        if (c.stT >= T.up1) { go(c, 'move'); call('trolley', c.idx, T.move / c.k); }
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
          call('thud', c.idx, 1);
          c.sw *= 0.3; c.swv *= 0.3;
        }
        break;
      }
      case 'unlock': {
        if (c.stT > T.unlock * 0.5) c.lock = 0;
        if (c.stT >= T.unlock) { c.job++; go(c, 'back'); }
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
  /* 夕暮れ：さわった場所から近いクレーンを選ぶ（主役がいちばん選ばれやすい） */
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
  G.press = function (x, y, id) {
    G.taps++;
    G.rings.push({ x, y, t: 0 });
    if (G.phase === 'work') { P.press(x, y, id); call('tap'); }
    else if (G.phase === 'after' || G.phase === 'depart') {
      /* 夕暮れ：さわったクレーンの明かりがきらめく */
      const c = pickCrane(x, y);
      c.hl = 1;
      call('chime', c.idx);
    }
  };
  G.drag = function (x, y, id) { if (G.phase === 'work') P.drag(x, y, id); };
  G.release = function (x, y, id) { if (G.phase === 'work') P.release(x, y, id); };

  /* ---------- 終わり方 ---------- */
  function decideEnd() {
    const n = P.shipCount(), cnt = P.cnt;
    let empties = 0;
    for (const row of S.bays[0].rows) for (let t = 0; t < row.h; t++) if (row.meta[t] && row.meta[t].empty) empties++;
    const bad = (cnt.crash || 0) + (cnt.crooked || 0) + (cnt.bounce || 0) + (cnt.topple || 0) + (cnt.drop || 0) + (cnt.hard || 0);
    if (P.tilted() > 0) return 'tilt';                     /* 傾いたまま → ななめ出港 */
    if (n < P.QUOTA || empties >= 4) return 'light';       /* 軽い（空っぽが多い・少ない） → かるがる出港 */
    if ((cnt.soft || 0) >= 4 && bad === 0 && !P.wobbly()) return 'star';   /* ふんわりばかり → ピカピカ出港 */
    return 'normal';
  }
  const END_STAMP = { star: 'endStar', normal: 'endNormal', tilt: 'endTilt', light: 'endLight' };
  function toFull() {
    G.phase = 'full'; G.tFull = G.t;
    G.end = decideEnd();
    G.night = G.t > 100;
    P.tidy();
    G.sink0 = S.sink;
    call('full', G.end);
    /* 少しあとで、引きの画角へ（ブームが上がるところと出港を見せる） */
    G.camAt = G.t + 0.9;
    /* 傾いたコンテナは、出港のあいだゆらゆら */
    if (G.end === 'tilt') for (const row of S.bays[0].rows) if (row.meta.some((m) => m && m.tilt)) { row.wob = Math.max(row.wob, 0.12); row.wb = 0; }
  }

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt;
    if (G.fadeOut) { G.fade = Math.max(0, G.fade - dt * 0.7); if (G.fade <= 0) { G.init(); return; } }
    else G.fade = Math.min(1, G.fade + dt * 0.9);
    P.update(dt);
    for (let i = 1; i < G.cranes.length; i++) updCrane(G.cranes[i], dt);
    G.cranes[0].hl = Math.max(0, (G.cranes[0].hl || 0) - dt * 1.5);
    for (const t of G.trucks) updTruck(t, dt);
    G.trucks = G.trucks.filter((t) => !t.dead);
    for (const r of G.rings) r.t += dt;
    G.rings = G.rings.filter((r) => r.t < 0.9);
    G.boostAll = Math.max(0, G.boostAll - dt);
    S.update(dt);

    if (G.phase === 'work') {
      /* 空：60 秒までに夕焼け。長く遊ぶと、そのまま日が暮れていく */
      G.S = Math.max(G.S, 0.85 * U.sat(G.t / 52), G.t > 62 ? 0.85 + 0.8 * U.sat((G.t - 62) / 90) : 0);
      const c2 = G.cranes[1];
      const n = P.shipCount();
      if (n >= P.QUOTA - 2) spawnTugs();
      /* 何もさわらないとき：44 秒をこえたら奥のクレーンも急ぐ（汽笛が 60 秒をこえないように） */
      if (!P.active && G.t > 44) G.boostAll = 0.5;
      if (n >= P.QUOTA - 1) G.boostAll = Math.max(G.boostAll, 0.3);
      const c2done = c2.st === 'done' || c2.st === 'back' && c2.job >= c2.jobs.length;
      /* 時間切れが近い：船の汽笛がポッポッ → クレーンが手伝って片づける */
      if (G.t > 110 && !G.warned) { G.warned = true; P.rush = true; call('toot2'); }
      /* 数がそろった：手があいたら出港。傾いたままなら、直すための時間を少し（8 秒）待つ */
      if (n >= P.QUOTA && c2done) {
        G.readyT += dt;
        if (P.ready() && (P.tilted() === 0 || G.readyT > 8 || P.rush)) toFull();
      } else G.readyT = 0;
      if (G.phase === 'work' && G.t > 155 && c2done) toFull();
    }
    if (G.camAt > 0 && G.t >= G.camAt) { G.camAt = -1; if (GC.switchCam) GC.switchCam('wide'); }
    if (G.tFull >= 0) {
      const tf = G.t - G.tFull;
      /* 最後にもう少し沈む */
      const settle = 0.55 * U.easeInOut(tf / 2.6);
      S.sink = G.sink0 + settle;
      /* ブームを上げる（少しずつずらして） */
      for (const c of G.cranes) {
        if (c.rest) continue;
        const b0 = 1.6 + c.idx * 0.9;
        const u = U.sat((tf - b0) / 7.5);
        c.boom = U.easeInOut(u);
        if (tf > b0 && !c.boomSnd) { c.boomSnd = true; call('boom', c.idx); }
      }
      if (tf > 3.6 && G.tHorn < 0) {
        G.tHorn = G.t; G.phase = 'depart'; S.horn = 5; call('horn', G.end);
        P.stamp(END_STAMP[G.end]);
        if (G.night) P.stamp('endNight');
      }
    }
    if (G.tHorn >= 0) {
      const th = G.t - G.tHorn;
      /* 長く遊んだ日は、星の出る夜の出港に */
      if (G.night) G.S = Math.max(G.S, 1.3 + 1.3 * U.easeOut(U.sat(th / 22)));
      else G.S = Math.max(G.S, 0.9 + 1.45 * U.easeOut(U.sat(th / 48)) + 0.15 * U.sat((th - 48) / 60));
      /* もやい綱を外す */
      for (const ln of port.lines) ln.rel = U.sat((th - 1.5 - ln.order * 0.9) / 2.2);
      /* 横に離れてから、前（夕日のほう）へ。軽い船は足が速い */
      const fast = G.end === 'light' ? 1.35 : 1;
      S.oz = 46 * U.easeInOut(U.sat((th - 4) / 20));
      const tg = (th - 15) * fast;
      if (tg > 0) S.ox = -(0.5 * 0.32 * Math.min(tg, 22) * Math.min(tg, 22) + 7 * Math.max(0, tg - 22));
      S.smoke = U.sat((th - 2) / 3) * (1 - U.sat((th - 50) / 20));
      /* 終わり方ごとの見せ場 */
      endShow(th, dt);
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
    G.hintP = P.hint();
    G.hint = G.hintP ? Math.min(1, G.hint + dt * 2) : Math.max(0, G.hint - dt * 3);
    if (GC.audio && GC.audio.update) GC.audio.update(dt, G);
  };

  /* 終わり方ごとの見せ場：ピカピカ＝タグボートの放水と明かりのきらめき、ななめ＝ゆらゆら、かるがる＝ぷかぷか */
  function endShow(th, dt) {
    if (G.end === 'star') {
      if (th > 3 && th < 30) {
        for (const tg of G.tugs) {
          if (tg.a < 0.5 || !tg.mast) continue;
          if (Math.random() < dt * 22) {
            for (const sg of [-1, 1]) {
              const ca = Math.cos(tg.ang), sa = Math.sin(tg.ang);
              P.addFx('spray', tg.mast[0] - sa * sg * 0.8, tg.mast[1] - 1, tg.mast[2] + ca * sg * 0.8, 1,
                { vx: -sa * sg * 7 + ca * 2 + (Math.random() - 0.5), vy: 14 + Math.random() * 3, vz: ca * sg * 7 + sa * 2 + (Math.random() - 0.5), life: 2.6, s: 0.7 + Math.random() * 0.5 });
            }
          }
        }
      }
      /* クレーンの明かりが順番にきらめく */
      const k = Math.floor(th * 1.5) % 2;
      for (const c of G.cranes) if (!c.rest && th > 2 && th < 40 && c.idx === k) c.hl = Math.max(c.hl, 0.8);
      if (th > 1 && !G.fanfare) { G.fanfare = true; call('fanfare'); }
    } else if (G.end === 'light' || G.end === 'tilt') {
      G.endT = (G.endT || 0) - dt;
      if (G.endT <= 0 && th < 40) { G.endT = G.end === 'light' ? 2.2 : 3; S.kick(G.end === 'light' ? 0.35 : 0.22); }
    }
    if (th < 1) G.fanfare = false;
  }
})(window);
