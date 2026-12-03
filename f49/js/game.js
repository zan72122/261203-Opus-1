/* からくり時計台 — 進行と遊びの決まり。
   はじめ（静かな昼 2時20分）→ 針を進める・部品を付ける・鐘を鳴らす・扉をたたく…
   → 正時：付けた部品の順番・巻き具合・針を回した向き・時間帯で、からくりの出方が変わる
   （ふつう／大成功／いまいち／速すぎ／途中で止まる／後ろ向き／あべこべ／ぜんまい切れ／傾いて歯車が落ちる／巻き戻し、夜はランタン、真夜中はナイトキャップ）
   → 部品は木箱にもどり、時間が流れて次の正時へ。夕方 → 夜 → 真夜中 → 次の日の昼。 */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, M = KT.mech, FX = KT.fx;
  var PI = Math.PI, TAU = PI * 2;

  var GM = KT.game = {
    t: 0, phase: 'set', minutes: 860, idle: 0, taps: 0, autoT: 7.0, S: 0, lamps: 0,
    gearA: 0, esc: 0, shows: 0, hintA: 0, hint: null, hintPos: null,
    st: { doorC: 0, doorL: 0, doorR: 0, bigAng: 0, clapAng: 0, bigGlow: 0, glowAge: 9, bellAge: [9, 9, 9, 9, 9, 9], dolls: [], trump: [], beat: 0,
      tilt: 0, slide: 0, droop: 0, jiggle: 0, shiver: 0 },
    camZ: 1, camY: 0.5, ripples: [], silent: false,
    lastTrig: -1, arriveDir: 1, heat: 0, dizzy: 0, waitT: 0, lastPartT: -9,
    bellChain: { n: 0, last: -9 }, knock: { n: 0, last: -9 }, ptr: null
  };
  var anim = null;
  function mod(m) { return ((m % 1440) + 1440) % 1440; }
  GM.mod = mod;

  /* ---------- 時刻 → 空の色（S） ---------- */
  var SKEY = [[0, 3.0], [180, 3.0], [300, 2.3], [360, 1.5], [450, 0.6], [540, 0], [900, 0.02], [960, 0.45], [1050, 1.78], [1080, 1.95], [1170, 2.25], [1260, 2.6], [1350, 3.0], [1440, 3.0]];
  GM.skyS = function (m) { return U.keyed(SKEY, mod(m)); };
  function isMidnight(m) { var d = mod(m); return d >= 22 * 60 || d < 3 * 60; }
  GM.isMidnight = function () { return isMidnight(GM.minutes); };

  /* ---------- 音楽（オリジナルの短い曲。6つの鐘：ド レ ミ ソ ラ ド） ---------- */
  var BPM = 112, BEAT = 60 / BPM, MS = 6.6;
  var MEL = [
    [0, 1], [2, 1], [3, 1], [2, 1], [4, 1], [3, 1], [2, 2], [3, 1], [4, 1], [5, 1], [4, 1], [3, 3], [-1, 1],
    [2, 1], [3, 1], [4, 1], [3, 1], [2, 1], [1, 1], [0, 2], [1, 1], [2, 1], [3, 1], [2, 1], [0, 3], [-1, 1]
  ];
  var HARM = { 2: 0, 3: 2, 4: 2, 5: 3 };
  var BASS = [130.81, 110.0, 87.31, 98.0, 130.81, 110.0, 98.0, 130.81];
  var SHOW = GM.SHOW = { MS: MS, BEAT: BEAT, end: 50, strikes: [], fan: 3.4, musicEnd: MS + 64 * BEAT };
  var EV = [], BEATNOTE = [];
  function buildScore(o) {
    EV = []; BEATNOTE = [];
    var t, b, i, pass, mel = o.mirror ? MEL.slice().reverse() : MEL;
    for (pass = 0; pass < 2; pass++) {
      b = pass * 32;
      for (i = 0; i < mel.length; i++) {
        var n = mel[i][0];
        t = MS + b * BEAT;
        if (n >= 0) {
          EV.push({ t: t, k: 'note', n: n, v: 1 });
          for (var q = 0; q < mel[i][1]; q++) BEATNOTE[b + q] = n;
          if (pass === 1 && HARM[n] !== undefined) EV.push({ t: t + 0.01, k: 'note', n: HARM[n], v: 0.55 });
        }
        b += mel[i][1];
      }
      for (var bar = 0; bar < 8; bar++) {
        var tb = MS + (pass * 32 + bar * 4) * BEAT;
        EV.push({ t: tb, k: 'bass', f: BASS[bar], v: pass ? 1 : 0.8 });
        if (pass) EV.push({ t: tb + 2 * BEAT, k: 'bass', f: BASS[bar] * (bar === 3 || bar === 6 ? 1.5 : 1), v: 0.6 });
        for (var bt = 0; bt < 4; bt++) if (pass || !(bt & 1)) EV.push({ t: tb + bt * BEAT, k: 'drum', v: bt === 0 ? 1 : 0.6 });
        if (bar === 3 || bar === 7) EV.push({ t: tb, k: 'tr', f: bar === 3 ? [392.0, 493.88] : [523.25, 659.25], d: BEAT * 2.8 });
      }
    }
    var FN = [[0, 392.0, 329.63, 0.16], [0.2, 392.0, 329.63, 0.16], [0.4, 392.0, 329.63, 0.16], [0.6, 523.25, 392.0, 0.5], [1.15, 659.25, 523.25, 0.3], [1.5, 783.99, 659.25, 1.1]];
    for (i = 0; i < FN.length; i++) EV.push({ t: SHOW.fan + FN[i][0], k: 'tr', f: [FN[i][1], FN[i][2]], d: FN[i][3] });
    EV.push({ t: 0.0, k: 'clunk' });
    EV.push({ t: 0.6, k: 'door', v: 1 }); EV.push({ t: 4.8, k: 'door', v: 0.7 }); EV.push({ t: 5.2, k: 'door', v: 0.7 });
    EV.push({ t: 1.8, k: 'slide' });
    EV.push({ t: 40.8, k: 'door', v: 0.6 }); EV.push({ t: 41.2, k: 'door', v: 0.6 }); EV.push({ t: 44.2, k: 'slide' }); EV.push({ t: 47.6, k: 'door', v: 0.9 });
    EV.push({ t: SHOW.fan, k: 'birds' });
    SHOW.strikes = [];
    var SI = o.hours > 8 ? 1.6 : 2.4;
    for (i = 0; i < o.hours; i++) { SHOW.strikes.push(41.6 + i * SI); EV.push({ t: 41.6 + i * SI, k: 'big', n: i }); }
    SHOW.SI = SI;
    SHOW.end = Math.max(50.5, 41.6 + (o.hours - 1) * SI + 4.5);
    EV.sort(function (a, b2) { return a.t - b2.t; });
  }

  /* ---------- 人形の行列 ---------- */
  var TYPES = ['drum', 'dancer', 'flag', 'flower', 'dog'];
  var PAR = { first: 7.4, gap: 2.3, cycle: 14.5, last: 32, emerge: 1.0, arc: 8.0, R: 2.4, z0: 0.12, bulge: 1.0 };
  GM.PAR = PAR;
  var pool = [];
  function parade(T, out) {
    out.length = 0;
    var n = 0;
    for (var k = 0; k < TYPES.length; k++) {
      for (var c = 0; c < 3; c++) {
        var e = PAR.first + k * PAR.gap + c * PAR.cycle;
        if (e > PAR.last) break;
        var tau = T - e;
        if (tau < 0 || tau > PAR.emerge * 2 + PAR.arc) continue;
        var x, z, psi, side;
        if (tau < PAR.emerge) {
          var u = U.smooth(tau / PAR.emerge);
          x = -PAR.R; z = -0.7 + (PAR.z0 + 0.7) * u; psi = PI / 2 * u; side = -1;
        } else if (tau < PAR.emerge + PAR.arc) {
          var v = (tau - PAR.emerge) / PAR.arc, th = PI * (1 - v);
          x = PAR.R * Math.cos(th); z = PAR.z0 + PAR.bulge * Math.sin(th); psi = th - PI / 2; side = x < 0 ? -1 : 1;
        } else {
          var w = U.smooth((tau - PAR.emerge - PAR.arc) / PAR.emerge);
          x = PAR.R; z = PAR.z0 - (PAR.z0 + 0.7) * w; psi = -PI / 2 * (1 - w) - PI * 0.5 * w; side = 1;
        }
        var d = pool[n] || (pool[n] = {});
        n++;
        d.id = TYPES[k] + c; d.type = TYPES[k]; d.x = x; d.z = z; d.psi = psi; d.side = side; d.t = T;
        d.spin = TYPES[k] === 'dancer' ? Math.max(0, tau - PAR.emerge) * 2.4 : 0;
        d.up = 0; d.rot = 0; d.back = false; d.cap = false; d.lantern = false; d.sweat = false; d.star = false; d.hatOff = false; d.clip = null;
        out.push(d);
      }
    }
    return out;
  }
  GM.parade = parade;
  function trumpDefault(st) {
    if (!st.trump.length) st.trump.push({ id: 'tL', x: -0.34, z: -0.6, psi: 0.12, side: -1 }, { id: 'tR', x: 0.34, z: -0.6, psi: -0.12, side: 1 });
    return st.trump;
  }
  GM.trumpDefault = trumpDefault;

  /* ========== 状態のリセット ========== */
  function calmStage() {
    var st = GM.st, tr = trumpDefault(st);
    st.doorC = st.doorL = st.doorR = 0; st.dolls.length = 0;
    tr[0].z = tr[1].z = -0.6; tr[0].raise = tr[1].raise = 0;
    st.tilt = st.slide = st.droop = st.shiver = 0;
  }

  /* ========== 針を進める ========== */
  function nextHourOf(m) { return Math.floor(m / 60 + 1e-6) * 60 + 60; }
  function step(m, byTap) {
    var base = anim ? anim.to : GM.minutes;
    var to = Math.round((base + m) / 5) * 5;
    var nh = nextHourOf(base);
    if (to > nh) to = nh;
    if (to <= base + 0.01) return;
    anim = { from: GM.minutes, to: to, t: 0, dur: 0.75 };
    GM.arriveDir = 1;
    if (KT.audio && !GM.silent) KT.audio.tick(byTap);
  }
  GM.step = step;
  function snapTo(to, dir) {
    anim = { from: GM.minutes, to: to, t: 0, dur: 0.35 };
    GM.arriveDir = dir;
  }

  /* ========== 正時：からくりが動きだす（部品がそろうまで待つ） ========== */
  function trigger() {
    GM.lastTrig = GM.minutes;
    GM.trigDir = GM.arriveDir;
    GM.phase = 'wait'; GM.waitT = 0; GM.helpT = 0; GM.puffT = 0;
    if (KT.audio && !GM.silent) KT.audio.ev({ k: 'clunk' });
  }
  function waitUpdate(dt) {
    GM.waitT += dt;
    var st = GM.st;
    if (M.allIn()) {
      st.jiggle = 0;
      GM.readyT = (GM.readyT || 0) + dt;
      if (GM.readyT > 0.5) { GM.readyT = 0; startShow(); }
      return;
    }
    GM.readyT = 0;
    /* 部品が足りない：扉がガタガタ、丸窓から「ぷすん」 */
    GM.puffT -= dt;
    if (GM.puffT <= 0 && !M.complete()) {
      GM.puffT = 3.2;
      st.jiggle = 1;
      var W = KT.tower.G.gearWin;
      FX.smoke(W.x, W.h + 0.3, 2, 0.7);
      if (KT.audio && !GM.silent) KT.audio.sfx('puff');
    }
    st.jiggle = Math.max(0, st.jiggle - dt * 1.1);
    st.doorC = 0.05 * st.jiggle * Math.abs(Math.sin(GM.t * 22));
    /* しばらく待つと、部品が自分で正しい順に飛んでいく */
    if (GM.waitT > 2.6 && GM.t - GM.lastPartT > 2.4) {
      GM.helpT -= dt;
      if (GM.helpT <= 0) {
        var miss = M.missing();
        if (miss.length) {
          var id = miss[0];
          if (M.parts[id].st === 'tray') { M.attach(id); GM.helped = true; }
        }
        GM.helpT = 0.8;
      }
    }
  }

  /* ========== からくりの本番 ========== */
  var MODES = { BSK: 'normal', BKS: 'stall', SBK: 'back', SKB: 'mirror', KBS: 'run', KSB: 'tilt' };
  GM.MODES = MODES;
  var SH = GM.sh = {};
  function startShow(force) {
    var hourOfDay = Math.floor(mod(GM.minutes) / 60 + 1e-6) % 24;
    var mode = force || MODES[M.orderStr()] || 'normal';
    if (!force && mode === 'normal' && M.wind >= 6) mode = 'fast';
    if (!force && GM.trigDir < 0) mode = 'rewind';
    var hours = ((hourOfDay + 11) % 12) + 1;
    GM.phase = 'show'; GM.shows++;
    FX.stats.shows++; FX.save();
    for (var k in SH) delete SH[k];
    SH.mode = mode; SH.hours = hours;
    SH.night = GM.S >= 1.9; SH.mid = hourOfDay === 0;
    SH.dir = mode === 'rewind' ? -1 : 1;
    SH.rate = SH.rateT = mode === 'fast' ? 1.4 : mode === 'run' ? 1.9 : 1;
    SH.rk = 4;
    SH.on = 0; SH.off = 0; SH.lastTap = -9; SH.flip = {}; SH.hops = {}; SH.medals = {};
    SH.stuck = null; SH.fixed = false; SH.fixN = 0; SH.stuckT = 0; SH.age = 0; SH.grade = null;
    buildScore({ mirror: mode === 'mirror', hours: hours });
    SH.T = SH.dir > 0 ? 0 : SHOW.end;
    SH.evi = SH.dir > 0 ? 0 : EV.length - 1;
    GM.st.glowAge = 9;
    calmStage();
  }
  GM.startShow = startShow;
  function award(id, x, h) {
    if (SH.medals && SH.medals[id]) return;
    if (SH.medals) SH.medals[id] = 1;
    var o = KT.scr(x || 0, h === undefined ? 14 : h, 0.5);
    FX.found(id, o.x, o.y);
  }
  GM.award = award;
  function getStuck(kind) {
    SH.stuck = kind; SH.stuckT = 0; SH.fixN = 0; SH.rateT = 0;
    var W = KT.tower.G.gearWin;
    if (kind === 'stall') {
      SH.rk = 7;
      FX.smoke(W.x + 0.36, W.h + 0.42, 4, 1);
      if (KT.audio && !GM.silent) KT.audio.sfx('stall');
      award('stall', 0, W.h);
    } else if (kind === 'run') {
      SH.rk = 1.1;
      if (KT.audio && !GM.silent) KT.audio.sfx('wind-down');
    } else if (kind === 'tilt') {
      SH.rk = 6;
      M.popOut('B', 'fall');
      if (KT.audio && !GM.silent) KT.audio.sfx('tilt');
      award('tilt', 0, 13);
    }
  }
  function fixStuck() {
    var W = KT.tower.G.gearWin;
    if (SH.stuck === 'run') award('run', 0, W.h);
    SH.stuck = null; SH.fixed = true; SH.rateT = 1; SH.rk = 2.5;
    M.glow = 1;
    FX.spark(W.x, W.h, 12, 1.6);
    if (KT.audio && !GM.silent) KT.audio.sfx('fixed');
  }
  /* 丸窓をさわる（本番中の直し方） */
  function repairTap() {
    var W = KT.tower.G.gearWin;
    if (SH.stuck === 'stall') {
      SH.fixN++; M.rattle = 1;
      if (KT.audio) KT.audio.sfx('knock', 1.2);
      FX.spark(W.x + 0.36, W.h + 0.42, 3, 0.6);
      if (SH.fixN >= 3) fixStuck();
      return true;
    }
    if (SH.stuck === 'run' || SH.mode === 'run' && !SH.fixed && SH.T > 12) {
      SH.fixN++; M.keyTo += PI / 2;
      if (KT.audio) KT.audio.sfx('ratchet', 3 + SH.fixN);
      if (!SH.stuck) { SH.stuck = 'run'; SH.stuckT = 0; }
      if (SH.fixN >= 3) fixStuck();
      return true;
    }
    return false;
  }

  function fire(e, lag) {
    var st = GM.st;
    if (e.k === 'note') st.bellAge[e.n] = 0;
    if (e.k === 'big') st.glowAge = 0;
    if (e.k === 'birds' && KT.birds && !GM.silent) KT.birds.scare();
    if (KT.audio && !GM.silent && lag < 0.25) {
      var r = U.clamp(SH.rate, 0.45, 2.0);
      KT.audio.ev(e, { rate: SH.mode === 'rewind' ? 1 : r, rev: SH.mode === 'rewind', wob: SH.wobbly, mute: SH.mode === 'back' && e.k === 'tr' });
    }
  }
  function showUpdate(dt) {
    var st = GM.st;
    SH.age += dt;
    /* 速さ（止まる・ぜんまい切れ・直る） */
    if (SH.mode === 'stall' && !SH.fixed && !SH.stuck && SH.T >= 19.5) getStuck('stall');
    if (SH.mode === 'tilt' && !SH.fixed && !SH.stuck && SH.T >= 9.5) getStuck('tilt');
    if (SH.mode === 'run' && !SH.fixed && !SH.stuck) {
      if (SH.T >= 13 && SH.rateT > 0) { SH.rateT = 0; SH.rk = 0.9; if (KT.audio && !GM.silent) KT.audio.sfx('wind-down'); }
      if (SH.T >= 13 && SH.rate < 0.06) { SH.stuck = 'run'; SH.stuckT = 0; }
    }
    if (SH.stuck) {
      SH.stuckT += dt;
      if (SH.stuck === 'stall' && Math.floor(SH.stuckT / 2.2) !== Math.floor((SH.stuckT - dt) / 2.2)) {
        var W = KT.tower.G.gearWin; FX.smoke(W.x + 0.36, W.h + 0.42, 1, 0.7);
      }
      if (SH.stuck === 'tilt' && M.has('B')) fixStuck();
      /* 直されなくても、しばらくすると自分で直る */
      if (SH.stuckT > 12) {
        if (SH.stuck === 'tilt') { if (M.parts.B.st === 'ground' || M.parts.B.st === 'drop') M.hopBack('B'); }
        else fixStuck();
      }
    }
    SH.rate = U.approach(SH.rate, SH.rateT, SH.rk, dt);
    if (SH.rate < 0.01 && SH.rateT === 0) SH.rate = 0;
    var T0 = SH.T;
    SH.T += dt * SH.rate * SH.dir;
    var T = SH.T;
    /* できごと（音） */
    if (SH.dir > 0) {
      while (SH.evi < EV.length && EV[SH.evi].t <= T) { var e = EV[SH.evi++]; fire(e, T - e.t); }
    } else {
      while (SH.evi >= 0 && EV[SH.evi].t >= T) { var e2 = EV[SH.evi--]; fire(e2, e2.t - T); }
    }
    stageAt(T, st);
    /* 速さで変わるところ */
    var stuckK = SH.stuck === 'run' ? U.sat(1 - SH.rate * 6) : 0;
    st.droop = U.approach(st.droop, SH.stuck === 'run' || SH.meh && T > SHOW.musicEnd && T < SHOW.musicEnd + 3 ? 1 : 0, 3, dt);
    st.tilt = U.approach(st.tilt, SH.stuck === 'tilt' ? 0.1 : 0, SH.stuck === 'tilt' ? 5 : 2.5, dt);
    st.slide = U.approach(st.slide, SH.stuck === 'tilt' ? 0.55 : 0, SH.stuck === 'tilt' ? 0.8 : 2, dt);
    st.shiver = SH.stuck === 'stall' ? 1 : 0;
    st.stallK = U.approach(st.stallK || 0, SH.stuck === 'stall' ? 1 : 0, 6, dt);
    void stuckK;
    /* できごとのメダル */
    var m = SH.mode;
    if (SH.age > 2.5 && (m === 'back' || m === 'mirror' || m === 'rewind' || m === 'fast') && !SH.medals[m]) award(m === 'rewind' ? 'rewind' : m, 0, 14);
    /* 大成功・いまいち（音楽の終わりで決まる） */
    if ((m === 'normal') && !SH.grade && T >= SHOW.musicEnd - 0.2) {
      SH.grade = SH.on >= 6 && SH.on >= SH.off ? 'great' : SH.off >= 8 && SH.off > SH.on * 1.5 ? 'meh' : 'good';
      if (SH.grade === 'great') {
        FX.confetti(0, 15.2, 60, 1.2); FX.spark(-2.1, 17.4, 10, 2); FX.spark(2.1, 17.4, 10, 2); FX.spark(0, 17.5, 14, 2.4);
        if (KT.audio && !GM.silent) KT.audio.sfx('great');
        st.cheer = 1;
      } else if (SH.grade === 'meh') {
        SH.meh = true;
        FX.smoke(0, 15.3, 4, 1.4);
        if (KT.audio && !GM.silent) KT.audio.sfx('wah');
      }
      award(SH.grade, 0, 15);
    }
    st.cheer = Math.max(0, (st.cheer || 0) - dt * 0.4);
    /* 終わり */
    var done = SH.dir > 0 ? T >= SHOW.end : T <= 0;
    if (done) endShow();
  }
  /* T の時の舞台（扉・ラッパ吹き・人形・大きな鐘） */
  function stageAt(T, st) {
    var mir = SH.mode === 'mirror';
    st.doorC = U.sstep(0.6, 1.9, T) * (1 - U.sstep(47.6, 49.0, T));
    var dl = U.sstep(4.8, 5.9, T) * (1 - U.sstep(41.2, 42.3, T)), dr = U.sstep(5.2, 6.3, T) * (1 - U.sstep(40.8, 41.9, T));
    st.doorL = mir ? dr : dl; st.doorR = mir ? dl : dr;
    var tz = -0.6 + 0.92 * U.sstep(1.8, 3.0, T) * (1 - U.sstep(44.2, 45.6, T));
    var fan = U.sstep(3.0, 3.35, T) * (1 - U.sstep(5.6, 6.1, T));
    var ph = (T - MS) / BEAT, phr = 0;
    if (ph > 0 && ph < 64) { var inBar = ph % 16; phr = U.sstep(11.6, 12.0, inBar) * (1 - U.sstep(14.8, 15.3, inBar)); }
    st.beat = ph;
    var tr = trumpDefault(st), now = GM.t;
    for (var i = 0; i < 2; i++) {
      var q = tr[i];
      q.z = tz; q.raise = Math.max(fan, phr); q.psi = i ? -0.12 : 0.12; q.back = false; q.up = 0;
      q.cap = SH.mid; q.sweat = SH.mode === 'fast' || SH.mode === 'run' && SH.rate > 1.3;
      if (SH.mode === 'back') backFlip(q, now);
      q.up += hopUp(q.id, now);
    }
    parade(T, st.dolls);
    for (i = 0; i < st.dolls.length; i++) {
      var d = st.dolls[i];
      if (mir) { d.x = -d.x; d.psi = -d.psi; d.side = -d.side; }
      d.lantern = SH.night && d.type !== 'dog'; d.cap = SH.mid && d.type !== 'dog';
      d.sweat = q.sweat;
      if (SH.mode === 'back') backFlip(d, now);
      d.up += hopUp(d.id, now);
      if (st.droop > 0.01) d.rot = 0.18 * st.droop * (i & 1 ? 1 : -1);
      if (st.cheer > 0.01) d.up += Math.abs(Math.sin(now * 7 + i)) * 0.18 * st.cheer;
    }
    /* 大きな鐘 */
    var S = SHOW.strikes, s1 = S[0], sN = S[S.length - 1], P = SHOW.SI * 2 > 3.6 ? 2.8 : SHOW.SI * 1.75;
    var A = 0.62 * U.sstep(s1 - 1.7, s1, T) * (1 - U.sstep(sN + 0.4, sN + 4.2, T));
    st.bigAng = -A * Math.cos(TAU * (T - s1) / P);
    st.clapAng = -A * 0.5 * Math.cos(TAU * (T - s1) / P - 0.5);
  }
  /* 後ろ向きの人形：さわるとくるっと前を向く */
  function backFlip(d, now) {
    var f = SH.flip[d.id];
    var pb = PI - d.psi * 0.3;
    if (f === undefined) { d.psi = pb; d.back = true; return; }
    var u = U.sat((now - f) / 0.55);
    d.psi = U.lerp(pb, d.psi, U.easeOutBack(u, 1.2));
    d.back = u < 0.5;
    d.up += Math.sin(u * PI) * 0.28;
  }
  function hopUp(id, now) {
    var h = SH.hops[id];
    if (h === undefined) return 0;
    var u = (now - h) / 0.45;
    return u > 1 ? 0 : Math.sin(u * PI) * 0.22;
  }
  function endShow() {
    var m = SH.mode;
    if (m === 'back' && Object.keys(SH.flip).length >= 6) FX.spark(0, 14.5, 16, 2);
    if (SH.night && !SH.mid) award('night', 0, 13);
    if (SH.mid) award('midnight', 0, 13);
    GM.phase = 'after'; GM.afterT = 0; GM.afterFrom = GM.minutes;
    GM.afterTo = nextStop(GM.lastTrig);
    var span = GM.afterTo - GM.afterFrom;
    GM.afterDur = U.clamp(span / 60 * 3.2, 8, 18);
    calmStage();
    /* 部品は木箱にもどる（次はまた好きな順に付けられる） */
    var ids = ['B', 'S', 'K'], k = 0;
    GM.homeQ = [];
    for (var i = 0; i < 3; i++) if (M.parts[ids[i]].st !== 'tray') GM.homeQ.push({ id: ids[i], t: 0.6 + (k++) * 0.35 });
    M.order = []; M.wind = 0;
  }
  function nextStop(m) {
    var md = mod(m), day0 = m - md;
    if (md >= 14 * 60 + 20 && md < 21 * 60) return m + 150;
    if (md >= 21 * 60 && md < 23 * 60 + 30) return day0 + 23 * 60 + 30;
    return (md < 14 * 60 + 20 ? day0 : day0 + 1440) + 14 * 60 + 20;
  }

  /* ========== 小さなできごと（ミニ） ========== */
  function startMini(kind, opt) {
    if (!KT.mini) return;
    GM.phase = 'mini';
    calmStage();
    KT.mini.start(kind, opt || {});
  }
  GM.startMini = startMini;

  /* ========== 入力 ========== */
  /* さわった場所 → 何をさわったか */
  function hitTest(px, py) {
    var tr = M.hitTray(px, py);
    if (tr) return tr.part ? { k: 'part', id: tr.part } : { k: 'tray' };
    var dp = M.hitDrop(px, py);
    if (dp) return { k: 'drop', id: dp };
    var q = KT.unscr(px, py), x = q.x, h = q.h;
    var C = KT.tower.G.clock, W = KT.tower.G.gearWin;
    if (Math.hypot(x - C.x, h - C.h) < 2.75) return { k: 'clock' };
    if (Math.abs(x) < 1.8 && h > 4.4 && h < 7.1) return { k: 'win' };
    if (Math.abs(x) < 3.7 && h >= 16.05 && h < 19.7) {
      var n = Math.abs(x) < 1.1 ? -1 : x < 0 ? (h > 17.4 ? 0 : x < -2.06 ? 1 : 2) : (h > 17.4 ? 3 : x > 2.06 ? 5 : 4);
      return { k: 'bell', n: n };
    }
    if (Math.abs(x) < 4.1 && h >= 12.2 && h < 16.05) return { k: 'stage', x: x, h: h };
    void W;
    return { k: 'empty' };
  }
  GM.hitTest = hitTest;
  /* 本番中・ミニの人形をさわったか */
  function hitDoll(px, py) {
    var st = GM.st, best = null, bd = 1e9, o = {}, list = st.dolls.concat(st.trump), G = KT.tower.G;
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (d.z < -0.3) continue;
      KT.scr(d.x + (st.slide || 0), G.stage.floor + 0.08 + 0.85 + (d.up || 0), d.z, o);
      var r = Math.max(0.75 * o.s, 34), dd = Math.hypot(px - o.x, py - o.y);
      if (dd < r && dd < bd) { bd = dd; best = d; }
    }
    return best;
  }
  GM.hitDoll = hitDoll;

  function clockAngle(px, py) { var c = KT.scr(0, KT.tower.G.clock.h, 0); return Math.atan2(py - c.y, px - c.x); }

  GM.down = function (pid, px, py) {
    GM.ripples.push({ x: px, y: py, t: 0 });
    if (GM.ripples.length > 8) GM.ripples.shift();
    GM.idle = 0; GM.taps++;
    var h = hitTest(px, py), ph = GM.phase;
    GM.lastHit = h.k;
    /* 部品と木箱（いつでも） */
    if (h.k === 'part') {
      if (ph === 'set' || ph === 'wait' || ph === 'mini') { M.attach(h.id); GM.lastPartT = GM.t; }
      return;
    }
    if (h.k === 'tray') {
      if ((ph === 'set' || ph === 'mini') && M.order.length) { M.recall(); if (KT.audio) KT.audio.sfx('recall'); }
      else if (KT.audio) KT.audio.sfx('rattle');
      return;
    }
    if (h.k === 'drop') {
      var p = M.parts[h.id];
      if (h.id === 'K') M.goHome('K');
      else if (ph === 'show' || p.st === 'ground') M.hopBack(h.id);
      return;
    }
    if (ph === 'show') { showTap(h, px, py); return; }
    if (ph === 'after') { if (h.k === 'bell') ringBell(h.n, false); return; }
    if (ph === 'mini') {
      if (h.k === 'bell') ringBell(h.n, false);
      if (KT.mini && KT.mini.tap) KT.mini.tap(h, px, py);
      return;
    }
    if (ph === 'wait') {
      if (h.k === 'bell') ringBell(h.n, false);
      else if (h.k === 'win') { M.rattle = 1; if (KT.audio) KT.audio.sfx('rattle'); }
      return;
    }
    /* ph === 'set' */
    switch (h.k) {
      case 'clock':
        GM.ptr = { id: pid, x0: px, y0: py, t0: GM.t, mode: 'press', ang: clockAngle(px, py), spin: 0, dir: 0, dizzied: false };
        break;
      case 'win':
        if (GM.heat > 0) { GM.heat = Math.max(0, GM.heat - 1.4); FX.smoke(0, 6.4, 1, 0.6); if (KT.audio) KT.audio.sfx('cool'); }
        else {
          var r = M.windUp();
          if (r === 'pop') { var o = M.winScr(); FX.found('pop', o.x, o.y); }
        }
        break;
      case 'bell': ringBell(h.n, true); break;
      case 'stage': knockDoor(h); break;
      default: if (GM.heat > 0) heatPuff(); else step(5, true);
    }
  };
  GM.move = function (pid, px, py) {
    var P = GM.ptr;
    if (!P || P.id !== pid || GM.phase !== 'set') return;
    if (P.mode === 'press' && Math.hypot(px - P.x0, py - P.y0) > 14) { P.mode = 'drag'; anim = null; P.ang = clockAngle(px, py); }
    if (P.mode === 'drag') {
      var a = clockAngle(px, py), d = a - P.ang;
      while (d > PI) d -= TAU; while (d < -PI) d += TAU;
      P.ang = a;
      if (GM.heat > 0) return;
      GM.minutes += d / TAU * 60;
      if (Math.abs(d) > 0.002) P.dir = d > 0 ? 1 : -1;
      P.spin += Math.abs(d);
      if (KT.audio && Math.floor(GM.minutes / 5) !== Math.floor((GM.minutes - d / TAU * 60) / 5)) KT.audio.sfx('click');
      GM.passHours(GM.minutes - d / TAU * 60, GM.minutes);
    }
  };
  GM.up = function (pid) {
    var P = GM.ptr;
    if (!P || P.id !== pid) return;
    GM.ptr = null;
    if (GM.phase !== 'set') return;
    if (P.mode === 'press') { if (GM.heat > 0) heatPuff(); else step(5, true); }
    else if (P.mode === 'hold') {
      if (KT.audio) KT.audio.whirr(false);
      snapTo(Math.ceil(GM.minutes / 5 - 1e-6) * 5, 1);
    } else if (P.mode === 'drag') {
      snapTo(Math.round(GM.minutes / 5) * 5, P.dir < 0 ? -1 : 1);
    }
  };
  function heatPuff() {
    FX.smoke(0, 6.3, 1, 0.6);
    if (KT.audio) KT.audio.sfx('puff');
  }
  /* 針が正時を通りすぎたとき（早回し）：小さくチン */
  GM.passHours = function (a, b) {
    if (Math.floor(a / 60) !== Math.floor(b / 60) && KT.audio && !GM.silent) KT.audio.sfx('ding');
  };

  /* 鐘：1つ鳴らす。連打すると、人形たちが慌てる／真夜中は星空 */
  function ringBell(n, chain) {
    var st = GM.st;
    if (n < 0) { st.glowAge = 0; st.bigKick = 1; if (KT.audio) KT.audio.sfx('bigbell'); }
    else { st.bellAge[n] = 0; if (KT.audio) KT.audio.chime(n); }
    if (!chain) return;
    var bc = GM.bellChain;
    bc.n = GM.t - bc.last < 0.75 ? bc.n + 1 : 1;
    bc.last = GM.t;
  }
  function knockDoor(h) {
    var k = GM.knock;
    k.n = GM.t - k.last < 0.8 ? k.n + 1 : 1;
    k.last = GM.t;
    GM.st.jiggle = 1;
    if (KT.audio) KT.audio.sfx('knock', 1);
  }
  /* 本番中にさわる */
  function showTap(h, px, py) {
    var W = KT.tower.G.gearWin;
    if (h.k === 'win' && repairTap()) return;
    var d = hitDoll(px, py);
    if (d && SH.mode === 'back' && SH.flip[d.id] === undefined && SH.medals) {
      SH.flip[d.id] = GM.t;
      if (KT.audio) KT.audio.sfx('turn');
      FX.spark(d.x, 14.2, 5, 0.8);
      return;
    }
    if (d) { SH.hops[d.id] = GM.t; if (KT.audio) KT.audio.sfx('boop', d.id); }
    if (h.k === 'win') { M.rattle = 1; if (KT.audio) KT.audio.sfx('rattle'); return; }
    /* 音楽に合わせて鐘を鳴らす（拍に合うときれいに重なる） */
    var T = SH.T, ph = (T - MS) / BEAT;
    if (SH.stuck || ph < -0.3 || ph > 64.3 || SH.mode === 'rewind') {
      if (h.k === 'bell') ringBell(h.n, false);
      return;
    }
    var nb = Math.round(ph), off = Math.abs(ph - nb) * BEAT / Math.max(0.3, SH.rate);
    var mash = GM.t - SH.lastTap < 0.16;
    SH.lastTap = GM.t;
    var on = off < 0.11 && !mash;
    var n = h.k === 'bell' && h.n >= 0 ? h.n : -1;
    if (on) {
      SH.on++;
      var mel = BEATNOTE[U.clamp(nb, 0, 63)];
      if (n < 0) n = mel !== undefined ? (HARM[mel] !== undefined ? HARM[mel] : mel) : 2;
      GM.st.bellAge[n] = 0;
      if (KT.audio) KT.audio.chime(n, 1.15);
      var nbp = KT.figs.NOTEBELLS[n];
      FX.spark(nbp.x, nbp.h - 0.2, 5, 1.0);
      FX.note(nbp.x, nbp.h + 0.4);
    } else {
      SH.off++;
      if (n < 0) n = Math.floor(Math.random() * 6);
      GM.st.bellAge[n] = 0;
      if (KT.audio) KT.audio.chime(n, 0.8);
      if (SH.off >= 8 && SH.off > SH.on * 1.5) SH.wobbly = true;
    }
    void W;
  }

  /* ========== 毎フレーム ========== */
  GM.init = function () { buildScore({ hours: 3 }); trumpDefault(GM.st); };
  GM.update = function (dt) {
    GM.t += dt; GM.idle += dt;
    var prev = GM.minutes, st = GM.st, P = GM.ptr;
    /* 針の動き */
    if (anim) {
      anim.t += dt;
      var k = anim.t / anim.dur;
      GM.minutes = anim.from + (anim.to - anim.from) * U.easeOutBack(k, 1.1);
      if (k >= 1) { GM.minutes = anim.to; anim = null; }
    }
    GM.heat = Math.max(0, GM.heat - dt);
    GM.dizzy = Math.max(0, GM.dizzy - dt);
    if (GM.phase === 'set') {
      /* 長押し：針がどんどん進む（長すぎると歯車が熱くなって止まる） */
      if (P && P.mode === 'press' && GM.t - P.t0 > 0.45) { P.mode = 'hold'; P.hold = 0; if (KT.audio) KT.audio.whirr(true); }
      if (P && P.mode === 'hold' && GM.heat <= 0) {
        P.hold += dt;
        var sp = U.lerp(25, 95, U.sstep(0.2, 2.5, P.hold));
        var m0 = GM.minutes;
        GM.minutes += sp * dt;
        GM.passHours(m0, GM.minutes);
        if (KT.audio) KT.audio.whirr(true, sp / 95);
        if (P.hold > 7.5) {
          GM.heat = 4.5; P.mode = 'heated';
          var W = KT.tower.G.gearWin;
          FX.smoke(W.x, W.h + 0.2, 5, 1.1);
          if (KT.audio) { KT.audio.whirr(false); KT.audio.sfx('overheat'); }
          var o = KT.scr(0, KT.tower.G.clock.h, 0);
          FX.found('heat', o.x, o.y);
        }
      }
      if (P && P.mode === 'drag') {
        P.spin *= Math.exp(-dt * 1.2);
        if (P.spin > TAU * 1.6 && !P.dizzied) {
          P.dizzied = true; GM.dizzy = 3.2;
          FX.dizzy(0, KT.tower.G.clock.h, 2.3, 3.2, 5);
          if (KT.audio) KT.audio.sfx('dizzy');
          var o2 = KT.scr(0, KT.tower.G.clock.h + 2, 0);
          FX.found('dizzy', o2.x, o2.y);
        }
      }
      if (P && P.mode === 'heated' && GM.heat > 0 && Math.random() < dt * 1.5) FX.smoke(0, 6.5, 1, 0.5);
      /* さわらなくても、少しずつ進む */
      GM.autoT -= dt;
      if (GM.autoT <= 0 && GM.idle > 4.5 && !P && GM.heat <= 0) { step(5, false); GM.autoT = 4.0; }
      else if (GM.autoT <= 0) GM.autoT = 0.5;
      /* 正時になったら */
      if (GM.lastTrig >= 0 && Math.abs(GM.minutes - GM.lastTrig) >= 4.9) GM.lastTrig = -1;
      var onHour = Math.abs(GM.minutes - Math.round(GM.minutes / 60) * 60) < 0.01;
      if (!anim && !P && onHour && Math.round(GM.minutes) !== GM.lastTrig) { GM.minutes = Math.round(GM.minutes); trigger(); }
      /* 鐘の連打・扉のノックの結果（手を止めたとき） */
      var bc = GM.bellChain;
      if (bc.n > 0 && GM.t - bc.last > 0.85 && GM.phase === 'set') {
        var n = bc.n; bc.n = 0;
        if (isMidnight(GM.minutes) && n >= 2) startMini('starry');
        else if (n >= 13) startMini('pile', { n: n });
        else if (n >= 8) startMini('rush', { n: n });
        else if (n >= 5) startMini('peekall', { n: n });
      }
      var kn = GM.knock;
      if (kn.n > 0 && GM.t - kn.last > 0.9 && GM.phase === 'set') {
        var c = kn.n; kn.n = 0;
        if (c >= 3) startMini('dog'); else if (c === 2) startMini('peek', { sleepy: GM.S > 2.2 });
      }
      st.jiggle = Math.max(0, st.jiggle - dt * 2);
      st.doorC = 0.035 * st.jiggle * Math.abs(Math.sin(GM.t * 26));
    } else if (GM.phase === 'wait') {
      waitUpdate(dt);
      GM.minutes = Math.round(GM.minutes);
    } else if (GM.phase === 'show') {
      showUpdate(dt);
      GM.minutes += dt / 60;
    } else if (GM.phase === 'mini') {
      if (!KT.mini.update(dt, st)) { GM.phase = 'set'; calmStage(); GM.idle = 0; GM.autoT = 3; }
    } else if (GM.phase === 'after') {
      GM.afterT += dt;
      var a = GM.afterT, dur = GM.afterDur;
      GM.minutes = GM.afterFrom + (GM.afterTo - GM.afterFrom) * U.easeInOut(a / dur);
      if (GM.homeQ) for (var i = GM.homeQ.length - 1; i >= 0; i--) { var hq = GM.homeQ[i]; hq.t -= dt; if (hq.t <= 0) { M.goHome(hq.id); GM.homeQ.splice(i, 1); } }
      if (a > dur + 0.5) {
        GM.minutes = GM.afterTo; GM.phase = 'set'; GM.lastTrig = -1; GM.idle = 0; GM.autoT = 4;
        if (GM.homeQ) { GM.homeQ.forEach(function (q) { M.goHome(q.id); }); GM.homeQ = null; }
      }
    }
    GM.S = GM.skyS(GM.minutes);
    GM.lamps = U.sstep(1.45, 1.9, GM.S);
    M.update(dt, GM);
    /* 歯車：針といっしょに回る。がんぎ車は1秒ごとにカチッ */
    var dm = GM.minutes - prev;
    if (GM.phase === 'show') dm = dt * SH.rate * SH.dir * 0.4;
    GM.gearA += dm * TAU / 60 * 2.5;
    var ft = GM.t % 1;
    GM.esc = (GM.phase === 'show' && SH.stuck) ? GM.esc : Math.floor(GM.t) + Math.min(1, ft * 7);
    camTarget(dt);
    hintUpdate(dt);
    for (i = GM.ripples.length - 1; i >= 0; i--) { GM.ripples[i].t += dt; if (GM.ripples[i].t > 1.0) GM.ripples.splice(i, 1); }
    var ba = st.bellAge;
    for (i = 0; i < 6; i++) ba[i] += dt;
    st.glowAge += dt;
    st.bigGlow = Math.exp(-st.glowAge * 1.6) * (st.glowAge < 6 ? 1 : 0);
    st.bigKick = Math.max(0, (st.bigKick || 0) - dt * 0.5);
    if (GM.phase !== 'show' && GM.phase !== 'mini') {
      /* 大きな鐘を手で鳴らしたときのゆれ */
      st.bigAng = -0.25 * st.bigKick * Math.sin(GM.t * 5.5); st.clapAng = st.bigAng * 0.6;
    }
    FX.update(dt);
  };

  /* 合図：いま、さわってほしいところ */
  function hintUpdate(dt) {
    var want = null;
    if (GM.phase === 'set' && GM.idle > 2.6 && !anim && !GM.ptr) {
      if (!M.complete() && M.inTray() > 0) want = Math.floor(GM.t / 4.5) % 2 === 0 ? 'tray' : 'clock';
      else want = 'clock';
    } else if (GM.phase === 'wait') want = 'tray';
    else if (GM.phase === 'show' && SH.stuck) want = SH.stuck === 'tilt' ? 'drop' : 'win';
    if (want !== GM.hint && GM.hintA < 0.05) GM.hint = want;
    GM.hintA = U.approach(GM.hintA, want && want === GM.hint ? 1 : 0, want ? 2 : 6, dt);
  }

  /* カメラ */
  function camTarget(dt) {
    var L = KT.L, z = 1, cy = L.H / 2;
    var zs = Math.min(2.3, L.H * 0.94 / ((19.5 - 8.4) * L.k), L.W * 0.95 / (9.2 * L.k));
    zs = Math.max(1.15, zs);
    var r = 0.6;
    if (GM.phase === 'set') {
      var nh = nextHourOf(GM.minutes), p = U.sat(1 - (nh - GM.minutes) / 12);
      if (GM.ptr) p = 0;
      z = 1 + (Math.min(1.3, zs) - 1) * U.smooth(p);
      cy = U.lerp(L.H / 2, L.sy(12.2), U.smooth(p));
    } else if (GM.phase === 'wait') {
      z = Math.min(1.2, zs); cy = L.sy(10.5); r = 0.9;
    } else if (GM.phase === 'show') {
      r = 0.9;
      if (SH.stuck === 'tilt') { z = 1.0; cy = L.H / 2; }
      else if (SH.stuck) { z = Math.min(1.35, zs); cy = L.sy(10.6); }
      else {
        z = zs; cy = L.sy(13.9);
        var tEnd = SH.dir > 0 ? SHOW.end - SH.T : SH.T;
        if (tEnd < 4) z = U.lerp(1.2, zs, U.sstep(0, 4, tEnd));
      }
    } else if (GM.phase === 'mini' && KT.mini) {
      var mc = KT.mini.cam(zs);
      z = mc.z; cy = mc.h === null ? L.H / 2 : L.sy(mc.h); r = mc.r || 0.8;
    }
    GM.camZ = U.approach(GM.camZ, z, r, dt);
    GM.camY = U.approach(GM.camY, cy, r, dt);
  }

  /* 確認用：T 秒まで一気に進める */
  GM.skip = function (sec) {
    GM.silent = true;
    var n = Math.round(sec * 30);
    for (var i = 0; i < n; i++) { GM.update(1 / 30); if (KT.birds) KT.birds.update(1 / 30); }
    GM.silent = false;
  };
  /* 確認用：部品をこの順に付けた状態にする */
  GM.setOrder = function (ord, wind) {
    M.reset();
    for (var i = 0; i < ord.length; i++) { var p = M.parts[ord[i]]; p.st = 'in'; M.order.push(ord[i]); }
    M.wind = wind === undefined ? 3 : wind;
  };
})(window);
