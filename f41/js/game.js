/* メリーゴーラウンド — 進行と運転
   ・運転台のレバー（段 0〜6）でモーターの速さ、赤いボタンでブレーキ、向きのスイッチで逆回転。
     てっぺんで明かり（あたたか → にじいろ → きらきら → けす）、オルガンで音楽の速さ（回転とは別にできる）。
   ・さわらなければ、もとの見せ場どおり：8秒で動き出し → 約22秒ゆっくり → 速くにぎやかに（転機）→ ゆっくり止まる → 明かりだけ。
     運転の操作をすると、その間は自動の運転係はお休み（6秒さわらないと続きから自動にもどる）。
   ・速すぎると乗っている帽子や荷物が飛ぶ（play.js）。もっとやりすぎると湯気・傾き・電球が消える・旗が外れる（直せる）。 */
(function (g) {
  'use strict';
  var MG = g.MG, U = MG.U, TAU = U.TAU;
  var G = MG.game = {};

  G.AUTO_START = 8;      /* さわらなくても、この秒数で動きはじめる */
  G.SPIN_UP = 6.5;       /* ゆっくりの速さになるまで */
  G.RIDE = 15.5;         /* ゆっくり回っている時間（さわると短くなる） */
  G.CLIMAX = 24;         /* 速く回っている時間 */
  G.W_SLOW = TAU / 19;   /* ゆっくり：1周19秒 */
  G.W_FAST = TAU / 7.2;  /* 速い：1周7.2秒（いちばん楽しい速さ） */
  /* レバーの段：0 止める・1 ゆっくり・2 ふつう・3 速い・4 とても速い（帽子がゆれる）・5 速すぎ（飛ぶ）・6 もっと（熱くなる） */
  G.NOTCH_W = [0, TAU / 19, TAU / 11, TAU / 7.2, TAU / 5.4, TAU / 4.2, TAU / 3.1];
  G.W_HOT = 1.38;        /* これより速いと熱がたまる */
  /* オルガン：0 回転にぴったり、1 はやい、2 すごくはやい、3 ゆっくり、4 とまる */
  G.TEMPO = [1, 1.65, 2.5, 0.5, 0];

  /* ---------- できごとの知らせ（音・演出が受けとる） ---------- */
  var subs = {};
  G.on = function (n, f) { (subs[n] = subs[n] || []).push(f); };
  G.emit = function (n, a, b, c) { var l = subs[n]; if (l) for (var i = 0; i < l.length; i++) l[i](a, b, c); };

  function newRide() {
    return { moveT: 0, partyT: 0, lost: 0, sudden: false, broke: false, revT: 0, maxNotch: 0, start: '', syncT: 0, offT: 0, jumps: 0 };
  }
  G.init = function () {
    G.t = 0; G.rot = 0; G.w = 0; G.onT = -1; G.lit = 0; G.litFade = 0; G.litMul = 1; G.party = 0; G.dusk = 0.08; G.hint = 0;
    G.taps = 0; G.sparks = []; G.rings = []; G.rounds = 0;
    G.notch = 0; G.dir = 1; G.motorT = 99; G.ctlT = 99; G.lastTouch = -99; G.jerkT = 0;
    G.brakeHold = false; G.suddenT = 0; G.leverAnim = 0;
    G.lightOn = false; G.lightMode = 0; G.lightUser = false; G.autoLightT = -1; G.flicker = 0;
    G.tempoMode = 0; G.bobPh = 0; G.bobAmp = 0.17;
    G.progT = 0; G.tapBonus = 0; G.everStarted = false; G.phase = 'idle'; G.phT = 0; G.startFromStop = false;
    G.heat = 0; G.broken = false; G.tilt = 0; G.wob = 0; G.wobV = 0; G.lean = 0; G.outFrac = 0; G.steam = 0; G.flagOff = false;
    G.ending = null; G.endT = 0; G.fixedT = -1; G.bandage = false; G.relapseT = 0;
    G.ride = newRide();
    G.bellT = -99; G.lightT = -99; G.leverTaps = [];
  };

  /* ---------- 明かり ---------- */
  function lightsOn(flick) {
    if (G.lightOn) return;
    G.litFade = G.lit;
    G.lightOn = true; G.onT = 0; G.flicker = flick ? 1 : 0;
    G.emit('lights', true);
  }
  function lightsOff() {
    if (!G.lightOn) return;
    G.lightOn = false; G.emit('lights', false);
  }
  /* てっぺんをさわる：明かりの模様が順番にかわる */
  G.topTap = function () {
    touch();
    G.lightUser = true;
    if (!G.lightOn) { G.lightMode = 0; lightsOn(false); G.lightT = G.t; }
    else {
      G.lightMode = (G.lightMode + 1) % 4;
      if (G.lightMode === 3) lightsOff();
    }
    G.emit('lightMode', G.lightOn ? G.lightMode : 3);
  };

  /* ---------- 運転 ---------- */
  function touch() { G.lastTouch = G.t; }
  function ctl() { G.ctlT = 0; touch(); }
  function category(n) { return n === 0 ? 0 : n < 3 ? 1 : 2; }
  function setNotch(n, manual) {
    n = U.clamp(n, 0, 6);
    if (n === G.notch) return;
    var was = G.notch;
    if (category(n) !== category(was)) { G.progT = 0; G.tapBonus = 0; }
    if (was === 0 && n > 0) {
      G.motorT = 0; G.startFromStop = Math.abs(G.w) < 0.1;
      G.brakeHold = false; G.suddenT = 0;
      if (G.ending) endEnding();
      G.ride = G.startFromStop || !G.everStarted ? newRide() : G.ride;
      G.everStarted = true; G.rounds++;
    }
    G.notch = n;
    G.ride.maxNotch = Math.max(G.ride.maxNotch, n);
    G.emit('notch', n, was, manual);
  }
  G.setNotch = setNotch;

  /* ふつうの出発：ベル・明かり・ゆっくり回り出す（もとの動き） */
  G.start = function (how) {
    if (G.broken) return;
    G.bellT = G.t;
    G.emit('bell', how === 'auto' ? 0 : 1);
    if (!G.lightUser || G.lightMode !== 3) { G.lightMode = G.lightOn ? G.lightMode : 0; lightsOn(false); }
    setNotch(Math.max(1, G.notch), false);
    G.ride.start = 'normal';
    G.emit('start', 'normal');
  };

  /* レバー：さわるたびに1段ずつ速く。止まっているときは出発のしかたで始まり方がかわる */
  G.leverTap = function () {
    ctl();
    if (G.broken) { G.emit('puff'); return; }
    var t = G.t;
    G.leverTaps.push(t);
    while (G.leverTaps.length && t - G.leverTaps[0] > 1.3) G.leverTaps.shift();
    var stopped = G.notch === 0 && Math.abs(G.w) < 0.2;
    if (G.notch >= 6) {
      /* いちばん上でまだ押す：やりすぎ（熱がたまる） */
      G.heat += 0.13; G.emit('overpush'); G.leverAnim = 1; return;
    }
    setNotch(G.notch + 1, true);
    G.leverAnim = 1;
    if (stopped) {
      /* 出発の手順：明かり → ベル → レバー の順なら大成功 */
      var how;
      if (G.lightOn && G.lightT > -50 && G.bellT > G.lightT && t - G.bellT < 9) how = 'perfect';
      else if (!G.lightOn) how = 'dark';
      else how = 'plain';
      G.ride.start = how;
      if (how === 'dark' && !(G.lightUser && G.lightMode === 3)) G.autoLightT = 4.5;
      G.emit('start', how);
    } else if (G.leverTaps.length >= 3 && G.ride.moveT < 2.5 && G.notch >= 3 && G.ride.start !== 'rush') {
      /* 止まっていたところから、あわてて何回も：ガクンと飛び出す */
      G.ride.start = 'rush'; G.jerkT = 1.1;
      G.jolt(0.75, 1);
      G.emit('start', 'rush');
    }
  };
  /* レバーを長くおさえる：1段ずつもどす */
  G.leverDown = function () {
    ctl();
    if (G.notch > 0) { setNotch(G.notch - 1, true); G.leverAnim = -1; G.emit('leverDown'); }
  };

  /* 赤いボタン：ちょんと押す＝急ブレーキ、長く押す＝やさしく止める */
  G.brakeTap = function () {
    ctl();
    var aw = Math.abs(G.w);
    setNotch(0, true);
    if (aw > 0.42) {
      G.suddenT = 0.45; G.ride.sudden = true;
      G.jolt(U.clamp(aw / G.W_FAST, 0.5, 1.6), G.w > 0 ? 1 : -1);
      G.emit('sudden', aw);
    } else {
      G.brakeHold = true;
      G.emit('brake', 0);
    }
  };
  G.brakeStart = function () { ctl(); setNotch(0, true); G.brakeHold = true; G.emit('brake', 1); };
  /* はなしても、止まるまでやさしくブレーキ */
  G.brakeEnd = function () { };

  /* 向きのスイッチ：逆回り */
  G.dirTap = function () {
    ctl();
    G.dir = -G.dir;
    var aw = Math.abs(G.w);
    if (aw > 0.6 && G.notch > 0) G.jolt(U.clamp(aw / G.W_FAST * 0.7, 0.3, 1.2), G.w > 0 ? 1 : -1);
    G.emit('dir', G.dir);
  };
  /* 手で回す（横にすべらせる）：v は角速度の変化 */
  G.push = function (v) {
    ctl();
    if (G.broken) { v *= 0.25; }
    G.w = U.clamp(G.w + v, -2.6, 2.6);
    if (Math.abs(v) > 0.3 && v * G.dir < 0 && (G.notch > 0 || Math.abs(G.w) > 0.1)) { G.dir = -G.dir; G.emit('dir', G.dir); }
    if (G.notch === 0) { G.brakeHold = false; G.suddenT = 0; if (!G.everStarted) { G.everStarted = true; if (!G.lightUser) lightsOn(false); } }
    if (G.ending) endEnding();
    G.emit('push', v);
  };
  /* ベル：出発の合図。回っているときに鳴らすと、木馬がつぎつぎはねる */
  G.bellTap = function () {
    touch();
    G.bellT = G.t;
    G.emit('bell', 1);
  };
  /* オルガン：ちょんと押すたびに速さがかわる。長く押すと回転にぴったりへもどる */
  G.organTap = function () { touch(); G.tempoMode = (G.tempoMode + 1) % G.TEMPO.length; G.emit('tempo', G.tempoMode); };
  G.organHold = function () { touch(); if (G.tempoMode !== 0) { G.tempoMode = 0; G.emit('tempo', 0, true); } };

  /* ゆさぶり（ガクン）：かたむきのばねをはじき、乗っているものを落とす */
  G.jolt = function (s, sg) {
    G.wobV += (sg || 1) * s * 0.22;
    G.emit('jolt', s, sg || 1);
  };

  /* ---------- こわれる・直す ---------- */
  G.breakDown = function () {
    if (G.broken) return;
    G.broken = true; G.heat = 0; G.brakeHold = false; G.suddenT = 0;
    setNotch(0, false);
    G.lean = (Math.random() < 0.5 ? -1 : 1) * 0.06; G.wobV += G.lean * 2.5;
    G.outFrac = 0.55; G.steam = 1; G.flagOff = true;
    G.ride.broke = true;
    G.emit('broke');
  };
  G.fixSteam = function () {
    touch(); if (G.steam <= 0) return false;
    G.steam = Math.max(0, G.steam - 0.26); G.emit('fix', 'steam', G.steam); checkFixed(); return true;
  };
  G.fixBulbs = function () {
    touch(); if (G.outFrac <= 0) return false;
    var before = G.outFrac;
    G.outFrac = Math.max(0, G.outFrac - 0.12);
    /* 湯気が残っているうちは、直した電球がまた少し消える */
    var relapse = G.steam > 0.3;
    if (relapse) G.relapseT = 0.7;
    G.emit('fix', 'bulbs', G.outFrac, relapse, before); checkFixed(); return true;
  };
  G.fixLean = function () {
    touch(); if (Math.abs(G.lean) < 0.004) return false;
    G.lean *= 0.5; if (Math.abs(G.lean) < 0.009) G.lean = 0;
    G.wobV += -Math.sign(G.lean || 1) * 0.03;
    G.emit('fix', 'lean', Math.abs(G.lean)); checkFixed(); return true;
  };
  G.flagBack = function () { G.flagOff = false; G.emit('fix', 'flag', 0); checkFixed(); };
  function checkFixed() {
    if (G.broken && G.steam <= 0 && G.outFrac <= 0 && G.lean === 0 && !G.flagOff) {
      G.broken = false; G.fixedT = G.t; G.bandage = true; G.heat = 0;
      G.emit('fixed');
      setEnding('fixed');
    }
  }
  G.repairs = function () {
    return { steam: G.steam > 0, bulbs: G.outFrac > 0, lean: G.lean !== 0, flag: G.flagOff };
  };

  /* ---------- 終わり方 ---------- */
  function setEnding(type) {
    G.ending = type; G.endT = 0; G.emit('ending', type);
  }
  function endEnding() { if (G.ending) { G.emit('endingOff', G.ending); G.ending = null; } G.litMul = 1; }
  function judgeEnding() {
    var R = G.ride;
    if (R.moveT < 6) return;
    var type;
    if (!G.lightOn) type = 'night';
    else if (G.dir < 0 || R.revT > R.moveT * 0.5) type = 'upside';
    else if (G.tempoMode === 3 || G.tempoMode === 4) type = 'sleep';
    else if (G.lightMode === 1) type = 'rainbow';
    /* 大成功：手順どおりに出発するか、木馬を2回以上大ジャンプさせて、何も落とさず・急に止めず・音楽ぴったりで盛り上がった */
    else if (R.partyT >= 6 && R.lost === 0 && !R.sudden && !R.broke && R.syncT > R.partyT * 0.7 && (R.start === 'perfect' || R.jumps >= 2)) type = 'great';
    else if (R.partyT >= 4) type = 'normal';
    else type = 'meh';
    setEnding(type);
  }

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt; G.phT += dt; G.ctlT += dt; G.progT += dt;
    if (G.onT >= 0) G.onT += dt;
    if (G.relapseT > 0) G.relapseT -= dt;
    /* 明かり */
    if (G.autoLightT > 0) { G.autoLightT -= dt; if (G.autoLightT <= 0) { G.autoLightT = -1; if (!G.lightOn) lightsOn(true); } }
    if (G.lightOn) {
      var on = U.smooth(G.onT / 2.2);
      if (G.flicker > 0) { G.flicker = Math.max(0, G.flicker - dt * 0.4); on *= 1 - G.flicker * (0.5 + 0.5 * Math.sin(G.t * 31) * Math.sin(G.t * 7.3)); }
      G.litFade = Math.max(0, G.litFade - dt * 1.5);
      G.lit = Math.max(on, G.litFade);
    } else G.lit = U.approach(G.lit, 0, 3, dt);

    /* 自動の運転係（さわらなければ、もとの見せ場どおり） */
    if (!G.everStarted && !G.broken && G.notch === 0 && G.t > Math.max(G.AUTO_START, G.lastTouch + 7)) G.start('auto');
    if (!G.broken && G.ctlT > 6) {
      if (G.notch > 0 && G.notch < 3 && G.progT >= G.SPIN_UP + G.RIDE - G.tapBonus) setNotch(3, false);
      else if (G.notch >= 3 && G.progT >= G.CLIMAX) setNotch(0, false);
    }

    /* 回る速さ */
    var w = G.w, aw = Math.abs(w), f;
    G.motorT += dt;
    if (G.jerkT > 0) G.jerkT -= dt;
    if (G.suddenT > 0) {
      G.suddenT -= dt; w *= Math.exp(-9 * dt);
      if (G.suddenT <= 0 || Math.abs(w) < 0.01) { w = 0; G.suddenT = 0; }
    } else if (G.brakeHold) {
      f = (0.26 + 0.7 * aw) * dt; w = aw <= f ? 0 : w - Math.sign(w) * f;
      if (w === 0) G.brakeHold = false;
    } else if (G.notch > 0 && !G.broken) {
      var target = G.dir * G.NOTCH_W[G.notch], diff = target - w;
      var amax = (0.07 + 0.09 * Math.abs(target)) * (G.jerkT > 0 ? 3.5 : 1) * (w * target < 0 ? 2.5 : 1);
      var a = U.clamp(diff * 0.55, -amax, amax) * (G.jerkT > 0 ? 1 : U.smooth(G.motorT / 1.5));
      w += a * dt;
    } else {
      f = (G.broken ? 0.09 + 0.25 * aw : 0.03 + 0.065 * aw) * dt;
      w = aw <= f ? 0 : w - Math.sign(w) * f;
    }
    G.w = w; aw = Math.abs(w);
    G.rot += w * dt;

    /* 熱：速すぎるとたまる（湯気の合図）、いっぱいになるとこわれる */
    if (aw > G.W_HOT) G.heat += ((aw - G.W_HOT) * 0.34 + (G.notch >= 6 ? 0.04 : 0)) * dt;
    else G.heat = Math.max(0, G.heat - 0.07 * dt);
    if (G.heat >= 1 && !G.broken) G.breakDown();

    /* かたむき：ばねのゆれ＋こわれたときの傾き */
    G.wobV += (-42 * G.wob - 2.4 * G.wobV) * dt; G.wob += G.wobV * dt;
    G.tilt = G.lean + G.wob;

    /* 木馬の上下：ふつうは回転にぴったり。オルガンを別の速さにすると、音楽にあわせてはねる */
    var mode = G.tempoMode, ampT = [0.17, 0.23, 0.27, 0.21, 0.17][mode];
    if (mode === 0) G.bobPh += 4 * w * dt;
    else {
      var bpm = 108 * G.TEMPO[mode];
      G.bobPh += TAU * bpm / 180 * dt;
    }
    G.bobAmp = U.approach(G.bobAmp, ampT, 3, dt);

    /* にぎやかさ（速さで決まる） */
    var pt = G.broken ? 0 : U.sstep(0.62, 0.84, aw);
    G.party = U.approach(G.party, pt, 2.5, dt);

    /* 場面 */
    var ph;
    if (G.broken) ph = 'broken';
    else if (!G.everStarted && aw < 0.01) ph = 'idle';
    else if (G.notch === 0) ph = aw < 0.004 ? 'rest' : 'slow';
    else if (G.party > 0.5) ph = 'climax';
    else if (G.motorT < G.SPIN_UP && G.startFromStop) ph = 'start';
    else ph = 'ride';
    if (ph !== G.phase) {
      var was = G.phase;
      G.phase = ph; G.phT = 0;
      if (ph === 'rest' && (was === 'slow' || was === 'ride' || was === 'climax' || was === 'start')) judgeEnding();
      G.emit('phase', ph, was);
    }
    /* この回の記録 */
    var R = G.ride;
    if (aw > 0.05) { R.moveT += dt; if (w < 0) R.revT += dt; }
    if (G.party > 0.5) { R.partyT += dt; if (G.tempoMode === 0) R.syncT += dt; }
    if (G.ending) G.endT += dt;

    /* 空はだんだん夜へ（もどらない） */
    var dT = !G.everStarted ? 0.12 : { idle: 0.12, start: 0.35, ride: 0.5, climax: 0.72, slow: 0.92, rest: 1, broken: 0.85 }[ph];
    if (ph === 'slow' && G.rounds === 0) dT = 0.4;
    G.dusk = Math.max(G.dusk, U.approach(G.dusk, dT, 0.05, dt));
    /* さわる前の合図（てっぺんが息をする） */
    G.hint = ph === 'idle' && !G.lightOn && G.t > 2.2 ? Math.min(1, G.hint + dt) : Math.max(0, G.hint - dt * 2);
    if (G.leverAnim) G.leverAnim = U.approach(G.leverAnim, 0, 6, dt);
    /* 終わり方：おやすみは明かりがゆっくり息をする */
    G.litMul = G.ending === 'sleep' ? U.lerp(1, 0.42 + 0.08 * Math.sin(G.t * 1.1), U.sat(G.endT / 3)) : 1;

    /* きらきら */
    for (var i = G.sparks.length - 1; i >= 0; i--) {
      var s = G.sparks[i]; s.t += dt;
      s.vy += 260 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= Math.exp(-1.5 * dt);
      if (s.t > s.life) G.sparks.splice(i, 1);
    }
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 0.9) G.rings.splice(i, 1); }
  };

  /* 回転木馬そのものをさわった（木馬・屋根など）：止まっていれば出発、回っていれば見せ場が少し早く来る */
  G.rideTap = function (x, y) {
    touch();
    var ph = G.phase;
    if (G.broken) return 'broken';
    if ((ph === 'idle' || ph === 'rest') && G.notch === 0 && Math.abs(G.w) < 0.2) { G.start('tap'); return 'start'; }
    if (G.notch > 0 && G.notch < 3) G.tapBonus += 2.2;
    return 'ride';
  };
  G.burst = function (x, y, n) {
    if (G.sparks.length > 160) G.sparks.splice(0, n);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * U.TAU, v = 120 + Math.random() * 260;
      G.sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, t: 0, life: 0.9 + Math.random() * 0.7, sz: 10 + Math.random() * 16, ci: Math.floor(Math.random() * 6) });
    }
  };
  G.ring = function (x, y) { G.taps++; G.rings.push({ x: x, y: y, t: 0 }); };
})(window);
