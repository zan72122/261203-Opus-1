/* 観覧車 — 進み方（止まっている夕方 → 回り出す → 夜になって光る）と、さわり方による分岐
 *
 * さわり方（4つの軸）
 *  どこ   ：観覧車（ゴンドラのあたり）／ハブ（まんなか）／乗り場のランプ／池／空／メリーゴーランド・コースター
 *  何回   ：さわるたびに少し速くなる。湯気はさわった回数で冷める。ゆれるゴンドラは1台ずつ落ち着かせる
 *  間隔   ：ゆっくり＝ちょうどいい速さ／連打＝速すぎ（ゆれすぎストップ・湯気ストップ）／長押し＝ブレーキ（てっぺんで止める）／なぞる＝回す向き
 *  順番   ：ゆれを止めてから乗り場のボタン（逆だと「まだだよ」）／てっぺんで止めてから空をさわる → そこに花火
 */
(function (g) {
  'use strict';
  const KR = g.KR, U = KR.U, WH = KR.wheel, A = KR.audio;
  const G = KR.game = {
    phase: 'still', t: 0, tStart: -1, N: 0, S: 0, taps: 0, rings: [],
    lightsT: -1, parkK: 0, turn: 0,
    spd: 0,          /* 回る速さ（ふつう＝1、＋：時計まわり、−：逆まわり） */
    dir: 1, boost: 0, heat: 0, swingT: 0, maxSwing: 0,
    fail: null,      /* { type: 'safety' | 'heat', t0, ready } */
    hold: null,      /* 長押し中（ブレーキ・てっぺん） */
    flow: 1,         /* 時間の流れ（逆まわりのとき −1 へ） */
    wt: 0,           /* 雲・鳥・人の時計（逆まわりで戻る） */
    idle: 0, grade: '', lightsOff: false, sweetT: 0, zone: 0, rewound: 0, nMax: 0,
    lastTop: -9, revT: [], grace: 0, waveT: -9
  };
  const AUTO_START = 6.5;      /* さわらなくても回り出す */
  const OMEGA = U.TAU / 110;   /* ひとまわり 110 秒（ふつうの速さ） */
  const DUR_N = 21;            /* 回り出してから明かりまで（さわらない場合） */
  const N_LIGHTS = 0.72;       /* 明かりがつく暗さ */
  const N_AFTER = 13;          /* 明かりのあと夜になりきるまで */
  const SWEET_LO = 1.6, SWEET_HI = 4.6, HARD_BRAKE = 3.2, SWING_MAX = 0.5, SPD_MAX = 9;
  G.OMEGA = OMEGA;
  const FX = () => KR.fx, ST = () => KR.stamps;
  function stamp(id) { if (ST()) ST().found(id); }

  G.start = function () {
    if (G.phase !== 'still') return;
    G.phase = 'turn'; G.tStart = G.t;
    A.start();
    stamp('start');
  };
  G.isNight = () => G.S > 0.62 && G.lightsT >= 0;

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt; G.idle += dt;
    const t = G.t;
    if (G.phase === 'still' && t > AUTO_START) G.start();
    const H = G.hold, F = G.fail;
    /* ねらう速さと、変わる速さ */
    let target = 0, rate = 1;
    if (G.phase === 'still') { target = 0; rate = 1; }
    else if (F) { target = 0; rate = F.type === 'safety' ? 1.6 : 1.1; }
    else if (H) { target = 0; rate = H.hard ? 10 : 1.15; }
    else {
      target = G.dir * (1 + G.boost);
      rate = 0.22 + 0.4 * Math.abs(target - G.spd);
    }
    const prev = WH.omega;
    const d = target - G.spd;
    G.spd += U.clamp(d, -rate * dt, rate * dt);
    WH.omega = G.spd * OMEGA;
    const odot = (WH.omega - prev) / Math.max(dt, 1e-3);
    const as = Math.abs(G.spd);
    G.turn = as;
    G.boost *= Math.exp(-dt / 6);
    /* 時間の流れ（逆まわりで巻きもどる） */
    const flowT = G.spd < -0.15 ? -1 : 1;
    G.flow += U.clamp(flowT - G.flow, -dt * 1.5, dt * 1.5);
    G.wt += dt * G.flow;
    /* 逆まわりのまま、しばらくさわらなければ元の向きへ */
    if (G.dir < 0 && G.idle > 20 && !F && !H) { G.dir = 1; G.boost = 0; A.reverse(false); }

    /* 速さのゾーン：ちょうどいい・速い */
    const zone = F || H ? 0 : as >= SWEET_HI ? 2 : as >= SWEET_LO ? 1 : 0;
    if (zone === 2 && G.zone < 2) A.warn();
    G.zone = zone;
    if (zone === 1) { G.sweetT += dt; if (G.sweetT > 1.4 && G.sweetT - dt <= 1.4) { A.sweet(); stamp('sweet'); } }
    else G.sweetT = 0;

    /* モーターの熱（速いまま回し続けると上がる） */
    if (!F) {
      G.heat += dt * Math.max(0, as - 4.2) / 14;
      if (as < 3) G.heat = Math.max(0, G.heat - dt * 0.05);
      if (G.heat >= 1) failStart('heat');
    } else if (F.type === 'heat') {
      G.heat = Math.max(0, G.heat - dt * 0.018);
      if (FX() && Math.random() < dt * (2 + 8 * G.heat)) FX().steam(G.heat);
      if (G.heat <= 0.15) fixed('heat');
    }

    /* ゴンドラのゆれ（速すぎ・急に向きを変える → 安全のため止まる） */
    let mx = 0;
    for (const gd of WH.gond) { const a = Math.abs(gd.a); if (a > mx) mx = a; }
    G.maxSwing = mx;
    if (!F && !H && G.phase !== 'still') {
      /* ブレーキや向きを変えた直後のゆれは、しばらく見のがす */
      const sw = G.t > G.grace && mx > SWING_MAX;
      if (sw || as > SPD_MAX) G.swingT += dt; else G.swingT = Math.max(0, G.swingT - dt);
      if (G.swingT > 0.3) failStart('safety');
    }
    if (F && F.type === 'safety') {
      F.ready = !WH.gond.some((gd) => gd.wob > 0 || Math.abs(gd.tiltT) > 0.01);
      /* だれもさわらなければ、ゆっくり自然に落ち着く */
      if (t - F.t0 > 26) for (const gd of WH.gond) { gd.wob = Math.max(0, gd.wob - dt * 0.2); if (gd.wob === 0) gd.tiltT = 0; }
      /* 落ち着いたのに乗り場のボタンが押されなければ、しばらくして係の人が動かす */
      if (F.ready) { if (F.readyT < 0) F.readyT = t; if (t - F.readyT > 14) restart(false); }
      else F.readyT = -1;
    }

    /* 長押し：止まったら、てっぺんのゴンドラを見る */
    if (H) holdUpdate(dt);

    /* 日が暮れる（前に回すと進み、逆に回すと戻る） */
    if (G.phase === 'still') G.N = Math.min(0.06, G.N + dt * 0.004);
    else {
      const sp = G.spd;
      let r;
      if (sp >= -0.15) r = (0.25 + 0.75 * Math.min(Math.max(sp, 0), 3)) / DUR_N;
      else r = -1.15 * Math.min(-sp, 4) / DUR_N;
      if (G.phase !== 'turn' && r > 0) r *= (1 - N_LIGHTS) / N_AFTER * DUR_N;
      if (G.phase === 'turn') G.N = U.clamp(G.N + r * dt, 0, r > 0 ? Math.max(G.N, capN()) : 1);
      else G.N = U.clamp(G.N + r * dt, 0, 1);
      if (r < 0) {
        G.rewound += -r * dt;
        if (G.rewound > 0.12) { stamp('rewind'); }
        /* 夕日がすっかり戻った：光の筋がさしこむ */
        if (G.N <= 0.02 && !G.sunBack) { G.sunBack = true; if (FX()) FX().rays(); A.sweet(); }
      } else G.rewound = Math.max(0, G.rewound - dt * 0.004);
      if (G.N > 0.2) G.sunBack = false;
      if (G.phase === 'turn' && G.N >= N_LIGHTS) lightsOn();
      if (G.phase === 'lights' && t - G.lightsT > 5) G.phase = 'night';
    }
    G.S = G.N;
    G.nMax = Math.max(G.nMax, G.N);
    /* 遊園地の明かりは観覧車のあとで */
    if (G.lightsT >= 0) G.parkK = U.clamp((t - G.lightsT - 2.6) / 1.2, 0, 1);
    WH.update(dt, t, odot);
    WH.updateLights(dt, t);
    /* 寝ぼけた明かり：ちゃんと回っていると、ひとつずつ目をさます */
    const Ls = WH.lights;
    if (Ls.dark && !F && !H && as > 0.8) {
      G.wakeT = (G.wakeT || 0) + dt;
      if (G.wakeT > 1.6) { G.wakeT = 0; wakeSector(-1); }
    }
    for (let i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 1) G.rings.splice(i, 1); }
    /* ゴンドラの中の明かりは、ゆっくりつく */
    for (const gd of WH.gond) {
      if (gd.litT >= 0 && gd.lit < 1) gd.lit = Math.min(1, gd.lit + dt * 3);
    }
    /* 明かりを消しているあいだは流れ星 */
    if (G.lightsOff && FX() && Math.random() < dt / 3.2) FX().shootingStar(-1, -1);
  };

  /* たくさんさわっても、回り出してから MIN_TURN 秒は夕方の観覧車を見られるように */
  const MIN_TURN = 10;
  function capN() { return G.tStart < 0 ? N_LIGHTS : Math.min(1, N_LIGHTS * Math.max(0, G.t - G.tStart) / MIN_TURN + 0.02); }

  /* ---------- 明かり：そのときの回り方で、大成功／ふつう／いまいち ---------- */
  function lightsOn() {
    if (G.phase !== 'turn') return;
    G.phase = 'lights'; G.lightsT = G.t;
    const as = Math.abs(G.spd);
    let grade = 'norm';
    if (G.fail || G.hold || as < 0.35) grade = 'weak';
    else if (as >= SWEET_LO && as <= 6.5) grade = 'big';
    G.grade = grade;
    WH.lightsStart(G.t, grade);
    A.lights(grade);
    if (grade === 'big') {
      for (const gd of WH.gond) { gd.litT = G.t; gd.lit = Math.max(gd.lit, 0.5); }
      if (FX()) FX().burstHub(G.t);
      stamp('lightsBig');
    } else if (grade === 'weak') stamp('lightsWeak');
    else stamp('lightsNorm');
  }
  /* 暗い区画をひとつ起こす（i < 0：どれか） */
  function wakeSector(i) {
    const Ls = WH.lights;
    if (!Ls.dark) return false;
    if (i < 0) { const c = []; Ls.dark.forEach((d, k) => { if (d) c.push(k); }); if (!c.length) return false; i = c[Math.floor(Math.random() * c.length)]; }
    if (!Ls.dark[i]) return false;
    Ls.dark[i] = false; Ls.wake[i] = G.t;
    A.wake(i);
    if (!Ls.dark.some((d) => d)) { Ls.dark = null; A.wave(); WH.wave(G.t); if (FX()) FX().burstHub(G.t); }
    return true;
  }

  /* ---------- 失敗と、なおす ---------- */
  function failStart(type) {
    if (G.fail) return;
    G.fail = { type: type, t0: G.t, ready: false, readyT: -1, no: 0 };
    G.boost = 0; G.swingT = 0;
    if (G.hold) G.hold = null;
    if (type === 'safety') {
      /* あちこちのゴンドラが、ゆれ続ける（1台は少し傾く）。速いほどたくさん */
      const n = U.clamp(Math.round(3 + (Math.abs(G.spd) - 4) * 0.7), 3, 6), NGd = WH.NG;
      const base = Math.floor(Math.random() * NGd), pickd = [];
      for (let k = 0; k < n; k++) {
        const i = (base + Math.round(k * NGd / n) + Math.floor(Math.random() * 2)) % NGd;
        WH.gond[i].wob = 0.75 + Math.random() * 0.35; pickd.push(i);
      }
      const tg = WH.gond[pickd[Math.floor(Math.random() * n)]];
      tg.tiltT = (Math.random() < 0.5 ? -1 : 1) * 0.3;
      G.heat *= 0.5;
      A.safety();
      stamp('safety');
    } else {
      A.heat();
      if (FX()) for (let i = 0; i < 8; i++) FX().steam(1);
      stamp('heat');
    }
  }
  function fixed(type) {
    if (!G.fail || G.fail.type !== type) return;
    restart(true);
  }
  function restart(byHand) {
    const F = G.fail;
    if (!F) return;
    const quick = G.t - F.t0 < 14 && F.no === 0;
    G.fail = null; G.boost = 0.3; G.heat = Math.min(G.heat, 0.2); G.swingT = 0; G.grace = G.t + 4;
    for (const gd of WH.gond) { gd.wob = 0; gd.tiltT = 0; }
    A.restart(quick && byHand);
    if (FX()) { FX().burstHub(G.t); if (quick && byHand) FX().confettiHub(); }
    if (byHand) stamp('fixed');
  }

  /* ---------- 長押し ---------- */
  G.holdStart = function (x, y, id) {
    if (G.phase === 'still' || G.fail || G.hold) return;
    const hard = Math.abs(G.spd) >= HARD_BRAKE;
    G.hold = { t0: G.t, id: id, hard: hard, topT: 0, stage: 0, bal: false, gi: -1, x: x, y: y };
    G.idle = 0;
    A.brake(hard);
    if (hard) stamp('brake');
  };
  G.holdEnd = function (id) {
    const H = G.hold;
    if (!H || (id !== undefined && H.id !== id)) return;
    G.hold = null;
    G.boost = 0; G.grace = G.t + 4.5;
    if (H.stage > 0) G.lastTop = G.t;
    A.release();
  };
  function holdUpdate(dt) {
    const H = G.hold;
    /* 急ブレーキ：ガクン → ゴンドラから風船がとんでいく */
    if (H.hard && !H.bal && G.t - H.t0 > 0.22) {
      H.bal = true;
      const up = WH.gond.map((gd, i) => i).filter((i) => Math.sin(WH.gond[i].th) > 0.1);
      const gi = up.length ? up[Math.floor(Math.random() * up.length)] : 0;
      if (FX()) FX().lostBalloon(gi);
      A.balloonUp();
    }
    if (Math.abs(G.spd) > 0.04) return;
    /* 止まった：いちばん上に近いゴンドラへ、そっと合わせる */
    const tp = WH.topIdx();
    H.gi = tp.i;
    const step = U.clamp(tp.off, -0.035 * dt, 0.035 * dt);
    WH.angle -= step;
    const align = 1 - U.clamp(Math.abs(tp.off) / 0.09, 0, 1);
    H.topT += dt * (0.45 + 0.55 * align);
    const TH = [1.0, 2.8, 5.0];
    while (H.stage < 3 && H.topT >= TH[H.stage]) { H.stage++; topEvent(H.stage, tp.i); }
  }
  /* てっぺんの眺め：夕方は金色 → 光の筋 → 虹、夜は花火（小 → 中 → 大会） */
  function topEvent(stage, gi) {
    const fx = FX(); if (!fx) return;
    WH.gond[gi].flash = 1; WH.gond[gi].litT = G.t;
    if (G.S > 0.62) {
      if (stage === 1) { fx.fireworks(1, 'small'); stamp('fireS'); }
      else if (stage === 2) { fx.fireworks(3, 'mid'); stamp('fireM'); }
      else { fx.show(14); stamp('fireL'); }
      A.top(stage, true);
    } else {
      if (stage === 1) { fx.goldTop(gi); stamp('gold'); }
      else if (stage === 2) { fx.rays(); fx.goldTop(gi); }
      else { fx.rainbow(); stamp('rainbow'); }
      A.top(stage, false);
    }
  }

  /* ---------- なぞる：回す向き ---------- */
  G.swipe = function (dAng, acc) {
    G.idle = 0;
    if (G.phase === 'still') { G.start(); }
    if (G.fail || G.hold) return 0;
    const sg = Math.sign(acc);
    if (sg === G.dir) {
      /* 同じ向きになぞる：勢いをつける */
      G.boost = Math.min(10, G.boost + Math.abs(dAng) * 2.2);
      return acc;
    }
    if (Math.abs(acc) > 0.32) {
      G.dir = -G.dir; G.boost = 0.5; G.grace = G.t + 2.5;
      A.reverse(G.dir < 0);
      /* 行ったり来たりしすぎると、ゴンドラがゆれる */
      G.revT.push(G.t); while (G.revT.length && G.t - G.revT[0] > 7) G.revT.shift();
      if (G.revT.length >= 4) for (const gd of WH.gond) gd.v += (Math.random() - 0.5) * 0.5;
      return 0;
    }
    return acc;
  };

  /* ---------- さわる ---------- */
  G.zoneAt = function (x, y) {
    if (WH.stationHit(x, y)) return 'station';
    const hb = WH.hub(), d = Math.hypot(x - hb.x, y - hb.y) / hb.r;
    if (d < 0.2) return 'hub';
    if (d < 1.12) return 'wheel';
    if (KR.water.isWater(y)) return 'pond';
    const pk = KR.park.hit(x, y);
    if (pk) return pk;
    return 'sky';
  };
  G.tap = function (x, y) {
    G.taps++; G.idle = 0;
    const V = KR.view, z = G.zoneAt(x, y), F = G.fail, fx = FX();
    /* 飛んでいった風船をつかまえる（どこにあっても先に） */
    if (fx && fx.catchBalloon(x, y)) { A.catchB(); stamp('catch'); return z; }
    if (z !== 'pond') { if (G.rings.length > 6) G.rings.shift(); G.rings.push({ x: x, y: y, t: 0 }); }
    if (G.phase === 'still') {
      if (z === 'pond') KR.water.ripple(x, y, G.t);
      if (z === 'wheel' || z === 'hub') { const ng = WH.nearest(x, y); if (ng.i >= 0) { WH.push(ng.i, 0.35); WH.gond[ng.i].flash = 0.8; } }
      if (z === 'merry' || z === 'coaster') parkTap(z);
      G.start();
      return z;
    }
    switch (z) {
      case 'station': stationTap(); break;
      case 'hub': hubTap(x, y); break;
      case 'wheel': wheelTap(x, y); break;
      case 'pond': KR.water.ripple(x, y, G.t); A.drop(1 - (y - KR.water.yW) / Math.max(1, V.H - KR.water.yW)); break;
      case 'merry': case 'coaster': parkTap(z); break;
      default: skyTap(x, y);
    }
    return z;
  };
  function wheelTap(x, y) {
    const F = G.fail, V = KR.view;
    if (F && F.type === 'safety') {
      /* ゆれているゴンドラを、1台ずつ落ち着かせる（近くの「ゆれている子」を優先） */
      const ng = WH.nearest(x, y, (gd) => gd.wob > 0 || Math.abs(gd.tiltT) > 0.01);
      const hb = WH.hub();
      if (ng.i >= 0 && ng.d < hb.r * 0.75) {
        const gd = WH.gond[ng.i];
        gd.wob = 0; gd.tiltT = 0; gd.v *= 0.2; gd.a *= 0.4; gd.flash = 1;
        if (FX()) FX().sparkle(x, y, 6, 'calm');
        A.calm();
      } else { const n2 = WH.nearest(x, y); if (n2.i >= 0) { WH.push(n2.i, 0.12); WH.gond[n2.i].flash = 0.6; } A.tap(1 - y / V.H); }
      return;
    }
    if (F && F.type === 'heat') { fan(x, y, false); return; }
    const ng = WH.nearest(x, y);
    if (ng.i >= 0) {
      WH.push(ng.i, 0.3 * (Math.random() < 0.5 ? -1 : 1));
      WH.gond[ng.i].flash = 0.9;
      if (G.phase === 'turn' && WH.gond[ng.i].litT < 0) WH.gond[ng.i].litT = G.t;
    }
    /* 寝ぼけた明かり：さわったところの区画が目をさます */
    if (WH.lights.dark) { const sec = WH.sectorAt(x, y); if (wakeSector(sec)) return; }
    if (G.hold) { A.tap(1 - y / V.H); return; }
    G.boost = Math.min(10, G.boost + 0.85);
    if (G.phase === 'turn') A.tap(1 - y / V.H);
    else if (!G.lightsOff && G.t - G.waveT > 0.3) { G.waveT = G.t; WH.wave(G.t); A.wave(); }
    else A.tap(1 - y / V.H);
  }
  function hubTap(x, y) {
    const F = G.fail;
    if (F && F.type === 'heat') { fan(x, y, true); return; }
    if (F) { wheelTap(x, y); return; }
    if (G.hold) { A.tap(0.5); return; }
    G.boost = Math.min(10, G.boost + 1.25);
    A.hub(Math.abs(G.spd));
    if (G.phase !== 'turn' && !G.lightsOff) WH.wave(G.t);
  }
  /* 湯気をとばす（ハブはよく効く） */
  function fan(x, y, onHub) {
    G.heat = Math.max(0, G.heat - (onHub ? 0.15 : 0.08));
    G.fail.no = G.fail.no || 0;
    if (FX()) FX().blowSteam(x, y);
    A.fan();
    if (G.heat <= 0.15) fixed('heat');
  }
  function stationTap() {
    const F = G.fail;
    WH.lamp.push = G.t;
    if (F) {
      if (F.type === 'safety' && F.ready) { restart(true); return; }
      /* 順番ちがい：まだゆれている（まだ熱い） → 「まだだよ」 */
      F.no = (F.no || 0) + 1;
      WH.lamp.shake = G.t;
      A.notYet();
      if (FX()) FX().hintFail();
      return;
    }
    if (G.phase !== 'turn' && G.lightsT >= 0) {
      /* 夜のスイッチ：観覧車の明かりを消す → 星空。もう一度で新しい模様 */
      G.lightsOff = !G.lightsOff;
      WH.setLightsOff(G.lightsOff, G.t);
      A.switchLights(!G.lightsOff);
      if (G.lightsOff) { stamp('stars'); if (FX()) FX().shootingStar(-1, -1); }
      else if (FX()) FX().burstHub(G.t);
      return;
    }
    /* 夕方：発車のベル → いちばん下のゴンドラに人が乗る */
    A.bell();
    const bi = WH.bottomIdx();
    const gd = WH.gond[bi];
    gd.flash = 1; gd.litT = G.t; WH.push(bi, 0.2);
  }
  function skyTap(x, y) {
    const fx = FX(); if (!fx) return;
    const H = G.hold;
    const night = G.S > 0.62;
    if (night && ((H && H.stage >= 1) || fx.showOn() || G.t - G.lastTop < 6)) {
      /* てっぺんで止めてから空をさわる → そこに花火 */
      fx.fireworkAt(x, y);
      return;
    }
    if (night && G.lightsOff) { fx.shootingStar(x, y); A.shoot(); return; }
    if (night) { fx.twinkle(x, y); A.tap(1 - y / KR.view.H); return; }
    fx.sparkle(x, y, 5, 'gold'); A.tap(1 - y / KR.view.H);
  }
  function parkTap(z) {
    if (z === 'merry') { KR.park.merryGo(); A.merry(); stamp('merry'); }
    else { if (KR.park.coasterGo()) { A.whoosh(); stamp('merry'); } else A.tap(0.3); }
  }

  /* 確認用 */
  G.debug = { failStart: failStart, lightsOn: lightsOn, restart: restart };
})(window);
