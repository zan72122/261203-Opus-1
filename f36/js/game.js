/* 天文台の望遠鏡 — 進行と操作
   外（out）：ドームをなぞるとシャッターが開く。空・地面・木・町をさわると、望遠鏡がそこへ向き、止まると少ししてのぞく。
   のぞく（zoom → eye → back）：接眼レンズの視界。上下にこするとピント、タップで中の生きものが反応、外の黒い所でもどる。
   さわらなくても、8秒で開きはじめ、夜になると土星へ向いて、60秒以内に土星が見える。
   失敗：閉じたまま動かすと「コツン」（かたむく・2回目からネジがとれる）、ゴシゴシこすりすぎるとモーターが熱くなって止まる、
         夕方に太陽をのぞくとまぶしい（視界の中でフィルターをタップ）。
   イタズラ：地面をのぞく（蟻・花）、ドームを長押し／はじくと、くるくる回る、ランプを消す、ススキをゆらす。
   終わり方：夜が長くなると夜明け、たくさん見つけると流星群、ランプを消すと「おやすみ」、さわらないと次の夕方へ。 */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view, L = OB.layout, cam = OB.cam, SKY = OB.sky, LD = OB.land, D = OB.dome, FX = OB.fx;
  var G = OB.game = {};
  var D2R = U.D2R, PI = Math.PI, TAU = U.TAU;
  function AU() { return OB.audio; }
  function EY() { return OB.eye; }

  G.AUTO_START = 8;       /* さわらなくても、この秒数で開きはじめる */
  G.AUTO_RATE = 1 / 16;   /* ひとりでに開く速さ */
  G.MAX_RATE = 1 / 7;     /* いちばん速く開くとき */
  G.GAMMA0 = 75 * D2R;    /* はじめのスリットの向き（右がわ） */
  G.NIGHT_LEN = 150;      /* 夜の長さ（秒）。すぎると夜明け */
  G.VSAFE = 4.2;          /* これより速くこする（ドームの半径/秒）とモーターが熱くなる */

  G.log = [];
  function log(e) { G.log.push([Math.round(G.t * 10) / 10, e]); if (G.log.length > 600) G.log.shift(); }
  G.logEv = log;

  G.init = function () {
    G.t = 0; G.mode = 'out'; G.modeT = 0; G.P = 0; G.Pt = 0; G.S = 0; G.k = 0; G.eyeK = 0;
    G.touched = false; G.idle = 0; G.trail = []; G.taps = 0; G.nextMeteor = 6; G.fadeDir = 0;
    G.fade = G.fade || 0; G.fadeCol = G.fadeCol || '104,110,168';
    G.nightOn = false; G.nightT = 0; G.ending = null; G.endT = 0; G.endKey = null;
    G.heat = 0; G.jam = false; G.jamTaps = 0; G.lastDomeTap = -9; G.steamT = 0; G.lastTrace = -9;
    G.aim = null; G.settled = 0; G.autoLook = false; G.autoAimed = false;
    G.wob = 0; G.bolts = 0; G.bonkN = 0; G.pushing = false; G.bonkArmed = false;
    G.spin = 0; G.spinHold = 0; G.spinDir = 1; G.dizzy = 0;
    G.seen = {}; G.seenN = 0; G.lampOff = false; G.lampForce = false; G.lampOffT = 0; G.openT = 0;
    G.shower = 0; G.showerDone = false; G.hintT = 0; G.hintI = 0;
    G.view = null; G.zoomAt = { x: L.satX, y: L.satY }; G.lastLook = null;
    G.rate = { rot: 0, beta: 0, alt: 0 };
    var st = D.state;
    st.gamma = G.GAMMA0; st.beta = 0; st.alt = 0; st.red = 0; st.lamp = 0; st.win = 0; st.tilt = 0; st.wob = 0; st.shake = 0;
    SKY.meteors.length = 0; SKY.dawn = 0; SKY.boost = 0;
    if (OB.shelf) SKY.phase = OB.shelf.moonPhase();
    FX.reset();
    cam.set(0); cam.ez = 1;
    down = null;
    log('init');
  };

  function setMode(m) { G.mode = m; G.modeT = 0; log('mode:' + m); }

  /* ---------- さわった所の判定（どこを） ---------- */
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function pal() { return SKY.pal(G.S); }
  /* 目標：id（何か）、pos()（いまの画面の点） */
  function T(id, o) {
    o = o || {}; o.id = id;
    if (!o.pos) {
      if (o.lp !== undefined) o.pos = function () { return { x: cam.tx(o.lx, o.lp), y: cam.ty(o.ly, o.lp) }; };
      else o.pos = function () { return { x: o.x, y: o.y }; };
    }
    return o;
  }
  G.targets = {
    sun: function () { return T('sun', { pos: function () { var q = SKY.sunPos(pal()); return { x: q.x, y: q.y }; } }); },
    moon: function () { return T('moon', { pos: function () { var q = SKY.moonPos(pal()); return { x: cam.tx(q.x, 0.01), y: cam.ty(q.y, 0.01) }; } }); },
    saturn: function () { return T('saturn', { pos: function () { return { x: L.satX, y: L.satY }; } }); }
  };
  G.pick = function (sx, sy) {
    var p = pal(), q;
    if (SKY.sunUp(p)) { q = SKY.sunPos(p); if (dist(sx, sy, q.x, q.y) < Math.max(80, q.r * 4)) return G.targets.sun(); }
    q = SKY.moonPos(p);
    if (q.e > 0 && dist(sx, sy, cam.tx(q.x, 0.01), cam.ty(q.y, 0.01)) < Math.max(70, q.r * 3.5)) return G.targets.moon();
    if (G.S > 0.16 && dist(sx, sy, L.satX, L.satY) < 70) return G.targets.saturn();
    var w = cam.inv(sx, sy, 1);
    var ti = LD.treeAt(w.x, w.y);
    if (ti >= 0) return T('tree', { lx: w.x, ly: w.y, lp: 1, tree: ti });
    if (w.y > LD.hillY(w.x) - 2) {
      if (LD.pathDist(w.x, w.y) < 1.25) return T('path', { lx: w.x, ly: w.y, lp: 1 });
      return T('meadow', { lx: w.x, ly: w.y, lp: 1, left: w.x < L.X0 });
    }
    var w2 = cam.inv(sx, sy, 0.15);
    if (w2.y > L.horizon - V.H * 0.045) return T('town', { lx: w2.x, ly: w2.y, lp: 0.15 });
    /* 空：明るい星の近く／それ以外 */
    if (G.S > 0.35) {
      var stars = SKY.brightStars(), best = null, bd = 44;
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i]; if (s.m > 2.6) break;
        var d = dist(sx, sy, s.x, s.y); if (d < bd) { bd = d; best = s; }
      }
      if (best) return T('star', { x: best.x, y: best.y, col: best.col, low: best.e < 14 });
    }
    return T('sky', { x: sx, y: sy, low: SKY.yElev(sy) < 14 });
  };

  /* 見えるもの（時間帯でかわる） */
  G.sceneOf = function (tg) {
    var S = G.S, night = S >= 0.45;
    switch (tg.id) {
      case 'sun': return 'sun';
      case 'moon': return 'moon';
      case 'saturn': return S < 0.16 ? 'sky' : 'saturn';
      case 'tree': return night ? 'owl' : 'bird';
      case 'path': return night ? 'cricket' : 'ants';
      case 'meadow': return night ? 'nflowers' : 'flowers';
      case 'town': return 'town';
      case 'star': return S < 0.35 ? 'sky' : 'stars';
      default: return S < 0.38 ? 'sky' : 'stars';
    }
  };

  /* ---------- 望遠鏡を向ける ---------- */
  G.aimAt = function (tg, fromDrag) {
    var moving = G.rate.rot > 0.25 || G.rate.alt > 0.25;
    /* 急いで何度も向きを変えると、筒がぶるぶるゆれる（のぞくとゆれて見える） */
    if (!fromDrag && G.aim && moving) G.wob = Math.min(1.5, G.wob + 0.38);
    /* つかえているのに、またさわる：筒が少しもどって、もう一度「コツン」 */
    if (!fromDrag && G.pushing) D.state.alt -= 0.08 * (G.pushDir || 1);
    G.aim = tg; G.settled = 0; G.autoLook = true; G.bonkArmed = true;
    FX.ring = { t: fromDrag && FX.ring ? FX.ring.t : 0, tg: tg };
    if (!fromDrag) log('aim:' + tg.id);
  };
  function defaultTarget() { return G.S > 0.16 ? G.targets.saturn() : G.targets.moon(); }

  function bonk(dir) {
    var st = D.state;
    G.bonkN++; G.pushing = true; G.pushDir = dir;
    st.shake = 1; G.wob = Math.max(G.wob, 1.2);
    st.alt -= dir * 0.05;
    var top = D.slitTop();
    FX.dust(top.x, top.y, 6 + Math.min(6, G.bonkN * 2), 1);
    st.tilt = Math.min(0.22, st.tilt + 0.1);
    if (G.bonkN >= 2 && G.bolts < 2) {
      FX.popBolt(top.x, top.y); G.bolts++;
      if (AU()) AU().pop();
      log('bolt');
    }
    if (AU()) AU().bonk(1);
    G.found('bonk', 1);
    log('bonk');
  }

  function scopeUpdate(dt) {
    var st = D.state, lim = D.altLimits(), gT, aT, g0 = st.gamma, a0 = st.alt;
    if (G.ending) { gT = D.aimGamma; aT = 0; }
    else if (G.aim) { var sp = G.aim.pos(), s = D.solveAim(sp.x, sp.y); gT = s.gm; aT = s.alt; }
    else if (G.P > 0.01 || G.touched) { gT = D.aimGamma; aT = 0; }
    else { gT = st.gamma; aT = 0; }
    /* ドームの向き：くるくる回しているとき以外は、目標へ（近いまわり方で） */
    if (Math.abs(G.spin) > 0.12) st.gamma += G.spin * dt;
    else {
      var d = gT - st.gamma; d = ((d + PI) % TAU + TAU) % TAU - PI;
      st.gamma += U.clamp(d, -1, 1) * Math.min(1, dt * 3.2) * (Math.abs(d) > 0.6 ? 0.6 / Math.abs(d) * 1.4 : 1);
    }
    /* 筒の高さ：シャッターが開いている範囲まで */
    var target = U.clamp(aT, lim.lo, lim.hi);
    var da = target - st.alt, spd = Math.min(0.8, Math.abs(da) * 3 + 0.05);
    var before = st.alt;
    st.alt = U.toward(st.alt, target, spd * dt);
    var blocked = aT > lim.hi + 0.02 || aT < lim.lo - 0.02;
    if (blocked && Math.abs(st.alt - target) < 1e-4 && Math.abs(before - target) > 1e-5 && G.bonkArmed && G.mode === 'out') {
      G.bonkArmed = false; bonk(aT > lim.hi ? 1 : -1);
    }
    if (!blocked && G.pushing) {
      G.pushing = false;
      /* 開いたら、続きが動く。ネジがそろっていれば、かたむきも直る（ぷるん） */
      if (G.bolts === 0 && st.tilt > 0) { G.wob = Math.max(G.wob, 0.8); log('straighten'); }
    }
    if (G.bolts === 0 && !G.pushing) st.tilt = U.approach(st.tilt, 0, 2.2, dt);
    /* 止まったか */
    var still = Math.abs(st.alt - target) < 0.01 && Math.abs(G.spin) < 0.12;
    var dg = gT - st.gamma; dg = ((dg + PI) % TAU + TAU) % TAU - PI;
    if (Math.abs(dg) > 0.02) still = false;
    G.settled = still ? G.settled + dt : 0;
    if (dt > 0) { G.rate.rot = Math.abs(st.gamma - g0) / dt; G.rate.alt = Math.abs(st.alt - a0) / dt; }
    G.blocked = blocked;
  }

  /* ---------- シャッター・モーターの熱 ---------- */
  function shutterUpdate(dt) {
    var st = D.state, b0 = st.beta;
    if (!G.jam && !G.ending) {
      /* さわらないとき：ひとりでに開く。さわったあとも、しばらく休むと続きを開く */
      if ((!G.touched && G.t > G.AUTO_START) || (G.touched && G.idle > 5 && G.t > G.AUTO_START)) G.Pt = Math.min(1, G.Pt + dt * G.AUTO_RATE);
      if (G.Pt < G.P) G.Pt = G.P;
      G.P = U.toward(G.P, Math.min(1, G.Pt), dt * G.MAX_RATE);
    } else if (G.ending) {
      G.Pt = 0; G.P = U.toward(G.P, 0, dt / 9);
    }
    st.beta = D.SLIT_END * 0.97 * U.smooth(G.P);
    G.rate.beta = dt > 0 ? Math.abs(st.beta - b0) / dt : 0;
    G.openT = G.P > 0.5 ? G.openT + dt : 0;
    /* 熱：こすりすぎ・連打で上がり、休むと下がる */
    var top;
    if (G.jam) {
      G.heat = Math.max(0, G.heat - dt * 0.13);
      G.steamT -= dt;
      if (G.steamT <= 0) { top = D.slitTop(); FX.steam(top.x, top.y, 1, 0.6 + G.heat * 0.6); G.steamT = 0.2 + (1 - U.sat(G.heat)) * 0.5; }
      /* ときどき「うーん」と動こうとして、ガタッ */
      G.jigT = (G.jigT || 0) - dt;
      if (G.jigT <= 0) { D.state.shake = Math.max(D.state.shake, 0.18); G.jigT = 1.4 + Math.random() * 0.8; }
      if ((G.jamTaps >= 3 && G.heat < 0.9) || G.heat <= 0.12) unjam();
    } else {
      G.heat = Math.max(0, G.heat - dt * 0.22);
      if (G.heat > 0.5) {
        G.steamT -= dt;
        if (G.steamT <= 0) { top = D.slitTop(); FX.steam(top.x, top.y, 1, 0.5); G.steamT = 0.7 - G.heat * 0.4; }
      }
      if (G.heat >= 1) jam();
    }
  }
  function jam() {
    G.jam = true; G.jamTaps = 0; G.Pt = G.P; G.heat = Math.max(G.heat, 1.05);
    var top = D.slitTop(); FX.steam(top.x, top.y, 7, 1.2);
    D.state.shake = 0.5;
    if (AU()) AU().steam(1);
    G.found('jam', 1); log('jam');
  }
  function unjam() {
    G.jam = false; G.heat = Math.min(G.heat, 0.3); G.jamTaps = 0;
    D.state.shake = 0.35;
    if (AU()) AU().restart();
    log('unjam');
  }

  /* ---------- くるくる ---------- */
  function spinUpdate(dt) {
    if (G.spinHold) G.spin = U.clamp(G.spin + G.spinDir * dt * 2.6, -7.5, 7.5);
    else G.spin *= Math.exp(-0.9 * dt);
    if (!G.spinHold && Math.abs(G.spin) < 0.05) G.spin = 0;
    if (Math.abs(G.spin) > 3) G.dizzy = Math.min(1, G.dizzy + dt * 0.4);
    else G.dizzy = Math.max(0, G.dizzy - dt * 0.09);
    if (G.dizzy > 0.2) G.wob = Math.max(G.wob, G.dizzy * 0.7);
  }

  /* ---------- 空の時間 ---------- */
  function skyUpdate(dt) {
    if (G.ending === 'dawn') { SKY.dawn = 1; G.S = Math.max(0.25, G.S - dt / 12); return; }
    if (!G.nightOn) {
      /* 夕方：ゆっくり日がかたむく（太陽はまだ見える） */
      var dayS = Math.min(0.1, G.t * 0.0035);
      G.S = U.approach(G.S, Math.max(G.S, dayS), 1.5, dt);
      if ((G.P >= 0.999 && (G.t > 22 || G.seenN >= 2)) || G.t > 75) { G.nightOn = true; log('night'); if (AU()) AU().phase('after'); }
    } else {
      G.S = Math.min(1, G.S + dt / 13);
      if (G.S > 0.9) G.nightT += dt;
    }
  }

  /* ---------- 見つけたもの ---------- */
  G.found = function (key, tier) {
    tier = tier || 1;
    var isNew = !G.seen[key];
    G.seen[key] = Math.max(G.seen[key] || 0, tier);
    if (isNew) G.seenN++;
    if (OB.shelf) OB.shelf.add(key, tier);
    log('found:' + key + ':' + tier);
  };

  /* ---------- のぞく ---------- */
  G.look = function () {
    if (G.mode !== 'out' || G.ending) return;
    if (!G.aim) { G.aimAt(defaultTarget()); return; }
    var tg = G.aim, key = G.sceneOf(tg), st = D.state, half = 0;
    if (st.beta < 12 * D2R) key = 'closed';
    else if (G.dizzy > 0.3 || Math.abs(G.spin) > 1.5) key = 'swirl';
    else if (G.pushing || G.blocked) half = 0.5 + 0.2 * Math.random();
    var sp = tg.pos();
    G.zoomAt = { x: U.clamp(sp.x, 0, V.W), y: U.clamp(sp.y, 0, V.H) };
    G.view = EY().create(key, tg, { half: half, G: G });
    G.lastLook = key;
    G.autoLook = false;
    setMode('zoom');
    if (FX.ring) FX.ring.fade = true;
    if (AU()) AU().touch(1);
    log('look:' + key + (half ? ':half' : ''));
  };
  G.back = function () {
    if (G.mode !== 'eye' && G.mode !== 'zoom') return;
    setMode('back');
    if (G.view && G.view.key === 'sun' && !G.view.filter && G.view.glare > 0.3) { FX.afterimage(); log('afterimage'); }
  };

  /* ---------- 終わり方 ---------- */
  function startEnding(kind) {
    if (G.ending) return;
    G.ending = kind; G.endT = 0; G.aim = null; G.spinHold = 0; FX.ring = null; FX.hint = null;
    log('ending:' + kind);
    if (kind === 'dawn') { if (AU()) AU().dawn(); G.found('dawn', 1); }
    else if (kind === 'sleep') { if (AU()) AU().lullaby(); G.found('sleep', 1); }
  }
  function endingUpdate(dt) {
    G.endT += dt;
    var k = G.ending;
    if (k === 'dawn') {
      if (G.endT > 3 && !G.flocked) { G.flocked = true; FX.flock(7); }
      if (G.endT > 15 && !G.fadeDir) { G.fadeDir = 1; G.fadeCol = '255,232,206'; G.endKey = 'dawn'; }
    } else if (k === 'sleep') {
      if (G.endT > 7 && !G.bigMeteor) { G.bigMeteor = true; SKY.meteor(V.W * 0.25, V.H * 0.08); if (AU()) AU().meteor(); }
      if (G.endT > 12 && !G.fadeDir) { G.fadeDir = 1; G.fadeCol = '104,110,168'; G.endKey = 'sleep'; }
    } else if (k === 'idle') {
      if (!G.fadeDir) { G.fadeDir = 1; G.fadeCol = '104,110,168'; G.endKey = 'idle'; }
    }
  }

  /* さそい：しばらくさわらないと、見どころがそっと光る */
  var hintList = ['moon', 'saturn', 'tree', 'path', 'meadow', 'sun'];
  function hintUpdate(dt) {
    var want = G.mode === 'out' && !G.ending && G.touched && G.idle > 7 && G.P > 0.3 && !down;
    if (want && !FX.hint) {
      for (var n = 0; n < hintList.length; n++) {
        var id = hintList[(G.hintI++) % hintList.length], tg = null;
        if (id === 'sun' && SKY.sunUp(pal())) tg = G.targets.sun();
        else if (id === 'moon') tg = G.targets.moon();
        else if (id === 'saturn' && G.S > 0.3) tg = G.targets.saturn();
        else if (id === 'tree') { var T0 = LD.trees()[3]; if (T0) tg = T('tree', { lx: T0.x, ly: T0.by - T0.h * 0.6, lp: 1 }); }
        else if (id === 'path') tg = T('path', { lx: L.X0 - L.rW * 0.9, ly: L.groundY + L.rW * 0.45, lp: 1 });
        else if (id === 'meadow') tg = T('meadow', { lx: L.X0 - L.rW * 3.2, ly: LD.hillY(L.X0 - L.rW * 3.2) + L.rW * 0.6, lp: 1 });
        if (tg && !(G.seen[G.sceneOf(tg)])) { FX.hint = { tg: tg, a: 0 }; break; }
      }
    }
    if (FX.hint) {
      FX.hint.a = U.approach(FX.hint.a, want ? 1 : 0, 2, dt);
      if (!want && FX.hint.a < 0.02) FX.hint = null;
    }
  }

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt; G.idle += dt; G.modeT += dt;
    var st = D.state;
    st.t = G.t;
    for (var i = G.trail.length - 1; i >= 0; i--) { G.trail[i].a -= dt / 0.7; if (G.trail[i].a <= 0) G.trail.splice(i, 1); }
    SKY.updateMeteors(dt);
    FX.update(dt, G.S);
    LD.updateSusuki(dt);
    /* 指の速さ（こする速さ）と、長押し */
    if (down) {
      down.v = U.approach(down.v || 0, down.fd / Math.max(dt, 1e-3), 10, dt); down.fd = 0;
      if (G.mode === 'out' && down.what === 'dome' && !down.traced && !down.long && down.moved < 12 && G.t - down.t > 0.45) {
        down.long = true; G.spinHold = 1;
        G.spinDir = down.x0 < cam.tx(L.X0, 1) ? -1 : 1;
        log('spin');
      }
      if (G.mode === 'out' && down.what === 'dome' && down.traced && G.P < 0.999) {
        var rS = L.rW * cam.m(1), vn = down.v / rS;
        if (vn > G.VSAFE && !G.jam) G.heat += (vn - G.VSAFE) * 0.06 * vn * dt;
      }
    }

    skyUpdate(dt);
    if (G.mode === 'out' || G.mode === 'back') { shutterUpdate(dt); spinUpdate(dt); scopeUpdate(dt); }
    else { G.rate.rot = G.rate.beta = G.rate.alt = 0; }
    /* 筒のゆれ：時間とともにおさまる */
    G.wob *= Math.exp(-(G.mode === 'eye' ? 0.55 : 0.9) * dt);
    st.wob = Math.min(1.5, G.wob);
    st.shake *= Math.exp(-4 * dt);

    if (G.mode === 'out') {
      /* さわらないとき：夜になったら土星へ */
      if (!G.aim && !G.ending && G.nightOn && G.S > 0.42 && G.P > 0.98 && !down && (!G.touched || G.idle > 6)) { G.aimAt(G.targets.saturn()); G.autoAimed = true; }
      /* 止まって少ししたら、のぞく */
      var wait = G.blocked ? 2.4 : 1.3;
      if (G.aim && G.autoLook && !down && G.settled > wait && !G.ending) G.look();
      /* 流れ星 */
      if (G.S > 0.8) {
        G.nextMeteor -= dt;
        if (G.nextMeteor <= 0) { SKY.meteor(); G.nextMeteor = G.shower > 0 ? 0.25 + Math.random() * 0.4 : 7 + Math.random() * 9; }
      }
      /* 終わり方 */
      if (!G.ending) {
        if (G.seenN >= 6 && G.S > 0.9 && !G.showerDone && G.shower <= 0) {
          G.shower = 14; G.nextMeteor = 0; G.found('shower', 1); log('shower');
          if (AU()) AU().great();
        }
        if (G.nightT > G.NIGHT_LEN && !down) startEnding('dawn');
        else if (G.nightOn && G.idle > 75) startEnding('idle');
        else if (G.lampOff && G.nightOn && G.S > 0.85 && G.seenN >= 3 && G.idle > 12 && G.t - G.lampOffT > 12) startEnding('sleep');
      }
    } else if (G.mode === 'zoom') {
      G.eyeK = Math.min(1, G.eyeK + dt / 2.6);
      if (G.eyeK >= 1) { setMode('eye'); EY().enter(G.view); }
    } else if (G.mode === 'eye') {
      EY().update(G.view, dt, G);
      if (G.view.wantBack) G.back();
    } else if (G.mode === 'back') {
      G.eyeK = Math.max(0, G.eyeK - dt / 2.4);
      if (G.eyeK <= 0) { setMode('out'); G.idle = Math.min(G.idle, 2); }
    }
    if (G.shower > 0) { G.shower -= dt; if (G.shower <= 0) { G.showerDone = true; G.nightT = Math.max(G.nightT, G.NIGHT_LEN - 25); log('showerEnd'); } }
    if (G.ending) endingUpdate(dt);
    hintUpdate(dt);

    /* カメラ：開けているあいだは寄り、遊ぶときは少し引いて、空と丘がよく見えるように */
    var kT = G.k;
    if (G.mode === 'out' || G.mode === 'back') {
      var opening = G.P < 0.999 && !G.jam && !G.ending && (G.t - G.lastTrace < 2.5 || G.Pt > G.P + 0.01);
      kT = opening ? 0.85 : G.ending === 'dawn' ? 0.05 : G.S > 0.45 ? 0.55 : 0.15;
      if (G.jam || G.pushing || G.bolts > 0) kT = Math.max(kT, 0.5);
    }
    G.k = U.approach(G.k, kT, 0.6, dt);

    /* 夜の明かり（ランプは子どもが消せる） */
    st.red = U.approach(st.red, (G.P > 0.45 && G.S > 0.35) ? 1 : 0, 1.2, dt);
    var lampOn = ((G.S > 0.5 && !G.lampOff) || G.lampForce) && G.ending !== 'sleep' ? 1 : 0;
    if (lampOn && st.lamp < 0.02 && AU()) AU().click();
    st.lamp = U.approach(st.lamp, lampOn, 9, dt);
    st.win = U.approach(st.win, G.S > 0.58 && G.ending !== 'sleep' ? 1 : 0, 5, dt);
    SKY.boost = U.approach(SKY.boost, (G.lampOff || G.ending === 'sleep') && G.S > 0.6 ? 1 : 0, 0.8, dt);
    cam.set(G.k);
    /* 望遠鏡の視界へのズーム：目標の点を大きくしながら画面のまんなかへ */
    var e1 = U.sstep(0, 0.6, G.eyeK);
    cam.ez = 1 + 5 * e1 * e1;
    cam.ex = G.zoomAt.x; cam.ey = G.zoomAt.y;
    cam.ecx = U.lerp(G.zoomAt.x, V.W / 2, e1); cam.ecy = U.lerp(G.zoomAt.y, V.H / 2, e1);

    if (G.fadeDir) {
      G.fade = U.clamp(G.fade + G.fadeDir * dt / 2.2, 0, 1);
      if (G.fadeDir > 0 && G.fade >= 1) {
        if (OB.shelf) OB.shelf.endNight(G.endKey);
        log('next:' + G.endKey);
        G.init(); G.fade = 1; G.fadeDir = -1;
      } else if (G.fadeDir < 0 && G.fade <= 0) G.fadeDir = 0;
    }
  };

  /* ---------- さわる ---------- */
  var down = null;
  function lampHit(x, y) {
    var lp = D.lampPos(), sx = cam.tx(lp.x, 1), sy = cam.ty(lp.y, 1);
    return dist(x, y, sx, sy) < Math.max(28, L.rW * cam.m(1) * 0.2);
  }
  function toggleLamp() {
    var st = D.state;
    if (st.lamp > 0.5) {
      G.lampOff = true; G.lampForce = false;
      log('lamp:off');
      if (AU()) AU().click();
      /* 星がふえる。夜に、いくつか見たあとで消したまま静かに待つと「おやすみ」（下の update） */
      G.lampOffT = G.t;
      G.found('lampoff', 1);
    } else {
      G.lampOff = false; G.lampForce = true;
      log('lamp:on');
    }
  }
  function domeTap() {
    var gap = G.t - G.lastDomeTap; G.lastDomeTap = G.t;
    var st = D.state;
    if (G.jam) {
      /* ゆっくりトントンすると直る。あわてて連打すると、また湯気 */
      if (gap > 0.28) { G.jamTaps++; G.heat = Math.max(0, G.heat - 0.32); if (AU()) AU().knock(1); st.shake = 0.25; log('jamTap:' + G.jamTaps); }
      else { G.heat = Math.min(1.6, G.heat + 0.12); var top = D.slitTop(); FX.steam(top.x, top.y, 2, 0.8); if (AU()) AU().knock(0.5); }
      return;
    }
    if (G.P < 0.999) {
      G.Pt = Math.min(1.2, Math.max(G.Pt, G.P) + 0.07);
      G.heat += gap < 0.3 ? 0.2 : 0.05;
      G.lastTrace = G.t;
      if (AU()) AU().touch(1);
      return;
    }
    /* まわしたあと（目が回っている）にのぞくと、星がうずまき */
    if (G.dizzy > 0.3 || Math.abs(G.spin) > 1.5) { if (!G.aim) G.aim = defaultTarget(); G.look(); return; }
    if (G.aim && G.settled > 0.2) G.look();
    else if (!G.aim) G.aimAt(defaultTarget());
    else G.autoLook = true;
  }

  G.press = function (x, y) {
    G.touched = true; G.idle = 0; G.taps++;
    down = { x: x, y: y, x0: x, y0: y, t: G.t, moved: 0, fd: 0, v: 0, what: 'none' };
    G.trail.push({ x: x, y: y, a: 1 });
    if (G.fadeDir > 0 && G.endKey === 'idle') { G.fadeDir = -1; G.ending = null; }
    if (G.mode === 'eye') { down.what = EY().press(G.view, x, y); return; }
    if (G.mode !== 'out') return;
    if (G.ending) { if (AU()) AU().twinkle(); return; }
    var bi = FX.boltAt(x, y);
    if (bi >= 0) {
      FX.boltHome(bi, D.slitTop()); G.bolts = Math.max(0, G.bolts - 1);
      if (AU()) AU().boltHome();
      FX.sparkle(x, y, 8, 50);
      down.what = 'bolt'; log('boltHome');
      if (G.bolts === 0) { G.found('fix', 1); G.wob = Math.max(G.wob, 0.8); }
      return;
    }
    if (lampHit(x, y)) { down.what = 'lamp'; toggleLamp(); return; }
    if (D.near(x, y, 1.3)) { down.what = 'dome'; return; }
    var w = cam.inv(x, y, 1.35);
    if (y > V.H * 0.55 && LD.pokeSusuki(w.x, w.y, 1) > 0) {
      down.what = 'susuki';
      var tips = LD.susukiTips(), near = null, bd = 1e9;
      for (var i = 0; i < tips.length; i++) { var d = Math.abs(tips[i].x - w.x); if (d < bd) { bd = d; near = tips[i]; } }
      if (near) FX.seeds(near.x, near.y, 6);
      if (AU()) AU().puff();
      G.found('susuki', 1);
      return;
    }
    var tg = G.pick(x, y);
    down.what = 'aim';
    G.aimAt(tg);
    if (G.S > 0.45 && (tg.id === 'sky' || tg.id === 'star')) { if (AU()) AU().twinkle(); if (Math.random() < 0.35) SKY.meteor(x, y); }
    else if (AU()) AU().touch(0.7);
  };
  G.move = function (x, y) {
    if (!down) return;
    var dx = x - down.x, dy = y - down.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1.5) return;
    G.idle = 0;
    down.x = x; down.y = y; down.moved += d; down.fd += d;
    var last = G.trail[G.trail.length - 1];
    if (!last || Math.abs(last.x - x) + Math.abs(last.y - y) > 6) G.trail.push({ x: x, y: y, a: 1 });
    if (G.trail.length > 60) G.trail.shift();
    if (G.mode === 'eye') { EY().drag(G.view, dx, dy, d); return; }
    if (G.mode !== 'out' || G.ending) return;
    var rS = L.rW * cam.m(1);
    if (down.what === 'dome') {
      if (down.long) return;
      if (down.moved < 10) return;
      down.traced = true;
      if (G.jam) {
        /* 止まっているのにこすると、湯気がふえるだけ */
        G.heat = Math.min(1.6, G.heat + d / rS * 0.03);
        return;
      }
      if (G.P < 0.999) {
        G.Pt = Math.min(1.2, Math.max(G.Pt, G.P) + d / (rS * 8));
        G.lastTrace = G.t;
        if (AU()) AU().trace(Math.min(1, d / 20));
      } else {
        /* 開いたあとは、なぞるとドームが回る（はじくと勢いよく） */
        G.spin = U.clamp(G.spin + dx / rS * 1.5, -7.5, 7.5);
        if (Math.abs(G.spin) > 2.5 && !G.spinLogged) { G.spinLogged = true; log('flick'); }
      }
    } else if (down.what === 'aim' && down.moved > 14) {
      /* なぞると、望遠鏡が指についてくる */
      G.aimAt(G.pick(x, y), true);
      down.dragged = true;
    } else if (down.what === 'susuki') {
      var w = cam.inv(x, y, 1.35);
      if (LD.pokeSusuki(w.x, w.y, 0.4) > 0 && Math.random() < 0.3) FX.seeds(w.x, w.y - 40, 2);
    }
  };
  G.release = function () {
    if (!down) return;
    var dur = G.t - down.t, d0 = down;
    down = null;
    if (G.mode === 'eye') { EY().release(G.view, d0, dur); return; }
    if (d0.what === 'dome' && !d0.traced && !d0.long && G.mode === 'out' && !G.ending) domeTap();
    if (d0.long) G.spinHold = 0;
    if (d0.what === 'aim' && d0.dragged && G.aim) log('aim:' + G.aim.id);
    G.spinLogged = false;
  };
  G.isDown = function () { return !!down; };
})(window);
