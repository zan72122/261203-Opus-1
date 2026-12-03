/* ジェットコースター — 列車（5両、各2列×2人）と動き
   駅：タイヤで送る → 巻き上げ：チェーンで一定の速さ → あとは重力（と少しの抵抗）→ ブレーキ → 駅。
   列車ぜんたいの坂の平均で加速する（長い列車が頂上をこえるときの「ため」が出る）。 */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, TR = JC.track;
  var GRAV = 9.81;
  var TN = JC.trainCfg = { cars: 5, pitch: 2.45, chain: 3.6, tire: 1.8, boost: 7, mu: 0.16, drag: 0.0009, roll: 2.2, vmax: 33 };

  var PALETTES = [
    { body: '#1f5fbf', stripe: '#ffd23c', seat: '#3a4152' },   /* 青に黄色の線 */
    { body: '#e0662a', stripe: '#ffffff', seat: '#42393c' }    /* だいだいに白い線 */
  ];
  var SHIRTS = ['#e8423c', '#2f8fd8', '#45b86a', '#f2c230', '#f08fb8', '#8a5ad8', '#ffffff', '#2fbfb8', '#ff8a3c', '#3c4a8a'];
  var HAIR = ['#2a1d16', '#3b2a1e', '#1a1a1e', '#6b4626', '#b07a3a', '#2a1d16', '#4a3020'];
  var SKIN = ['#f2cfb0', '#e8b894', '#d9a47c', '#f5d8c0', '#c98e64'];

  function newRide() {
    return { t: 0, stops: 0, rollbacks: 0, maxV: 0, loopTopV: null, crestT: -1, cheerDrop: false, pushes: 0, goodPush: false,
      lost: 0, rev: false, revLoop: false, revHill: false, revDrop: false, super: false, airtime: false, viewed: false, upside: false,
      lurch: false, slip: false, recovered: false, bump: false };
  }
  JC.newRide = newRide;

  function Train(id, s, state) {
    this.id = id; this.s = s; this.v = 0; this.state = state; this.wait = 0;
    this.pal = PALETTES[id % PALETTES.length];
    this.q = 0;             /* 駅を出てから進んだ距離（うしろへ進むと減る） */
    this.cheer = 0;         /* さわって手をあげる */
    this.excite = 0;
    this.rideT = 0;
    this.chainOn = false;
    this.acc = 0;
    /* 操作 */
    this.imp = 0;           /* これから加える速さ（押す・うしろへ押す） */
    this.goHold = false; this.revHold = false;
    this.brake = 0;         /* 0 なし / 1 ふつう / 2 つよく */
    this.held = false;      /* 止まって、そのまま */
    this.brakeT = 0;
    this.revMode = false;   /* うしろ向きに走らせている */
    this.revT = 0;
    this.rolling = false;   /* 坂で止まって、うしろへ戻っている */
    this.stallS = 0; this.stallT = 0; this.launch = 0; this.launchA = 0;
    /* 見た目の状態 */
    this.hair = 0; this.dizzy = 0; this.float = 0; this.lean = 0; this.look = 0; this.bounce = 0; this.sleepy = 0;
    this.risk = 0; this.riskKind = '';
    this.cargo = [];
    this.ride = newRide();
    var r = U.rng(101 + id * 977);
    this.riders = [];
    for (var c = 0; c < TN.cars; c++) {
      var row = [];
      for (var k = 0; k < 4; k++) {
        var kid = r() < 0.45;
        var cap = r() < 0.22 ? r.pick(['#e8423c', '#2f6fd8', '#ffffff', '#f2c230']) : null;
        row.push({
          on: !(c === TN.cars - 1 && k >= 2 && r() < 0.5),
          kid: kid, shirt: r.pick(SHIRTS), hair: r.pick(HAIR), skin: r.pick(SKIN),
          longHair: r() < 0.35, cap: cap, capCol: cap,
          brave: r(), arm: 0, ph: r() * 6.28
        });
      }
      this.riders.push(row);
    }
  }
  JC.Train = Train;

  /* 車両 i の中心の s */
  Train.prototype.carS = function (i) { return TR.wrap(this.s - i * TN.pitch); };
  Train.prototype.tailS = function () { return this.carS(TN.cars - 1) - 1.2; };

  /* 点 target で止まる速さの目安 */
  function stopSpeed(dist, cruise, a) { return Math.min(cruise, Math.sqrt(2 * a * Math.max(0, dist))); }
  function toward(v, vt, up, down, dt) { return v < vt ? Math.min(vt, v + up * dt) : Math.max(vt, v - down * dt); }

  /* 谷のタイヤ：低いところで止まってしまっても、しばらくすると前へ送り出す
     [ここで止まったら, ここまで, 押しつづける所まで, 谷底での速さに直した勢い, 加速]
     勢い（速さと高さ）がふつうに走ったときと同じくらいになったら押すのをやめる */
  var VALLEYS = [];
  function valleys() {
    if (VALLEYS.length) return VALLEYS;
    var M = TR.mark;
    VALLEYS = [
      [M.dropBottom - 15, M.loop + 15, M.loop + 32, 27, 14],     /* ループの前：びゅーんと発射 */
      [M.loopEnd - 26, M.turnL + 8, M.turnL + 18, 15, 5],         /* ループのあと */
      [M.valley1 - 8, M.valley1 + 9, M.valley1 + 19, 13.5, 5],    /* こぶの前 */
      [M.hopEnd - 6, M.brakeIn + 1, M.brakeIn + 1, 5, 3]          /* ブレーキの手前 */
    ];
    return VALLEYS;
  }
  function valleyAt(s, push) {
    var V = valleys();
    for (var i = 0; i < V.length; i++) if (TR.inRange(s, V[i][0], push ? V[i][2] : V[i][1])) return V[i];
    return null;
  }
  JC.valleyAt = valleyAt;

  /* 走る（線路の上の力：重力・抵抗・タイヤ・チェーン・ブレーキ・さわって押す力） */
  Train.prototype.runPhys = function (dt, aG) {
    var G = JC.game, M = TR.mark, v = this.v, s = this.s, i;
    var onChain = false;
    for (i = 0; i < TN.cars; i++) if (TR.inRange(this.carS(i), M.liftStart - 0.5, M.liftEnd)) onChain = true;
    this.chainOn = onChain;
    var stZone = TR.inRange(s, M.stationStart - 1, M.stationEnd + 6);
    var bZone = !stZone && TR.inRange(s, M.stationEnd + 6, M.liftStart - 2);
    var mu = TN.mu + (this.loadMu || 0), vIn = v, drive = false;
    if (Math.abs(v) > 0.05) v += (aG - mu * Math.sign(v) - TN.drag * v * Math.abs(v)) * dt;
    else if (Math.abs(aG) > mu * 1.3) v += (aG - mu * Math.sign(aG)) * dt;
    /* さわって押す力 */
    if (this.imp) {
      var take = Math.sign(this.imp) * Math.min(Math.abs(this.imp), 14 * dt);
      v += take; this.imp -= take; if (Math.abs(this.imp) < 1e-3) this.imp = 0;
    }
    if (this.goHold && !onChain) v += 4.5 * dt;
    if (this.revHold && !onChain) v -= 4.5 * dt;
    /* 駅のタイヤ・送りのタイヤ（うしろ向きのときは空回り） */
    var motorOK = !(G && G.motor && G.motor.broken);
    if (this.imp || this.goHold || this.revHold) drive = true;
    if (stZone && !this.revMode && v < TN.tire) { v = toward(Math.max(v, Math.min(vIn, TN.tire)), TN.tire, 0.9, 3, dt); drive = true; }
    if (bZone && !this.revMode) {
      if (motorOK) { if (v < TN.boost) { v = toward(Math.max(v, Math.min(vIn, TN.boost)), TN.boost, 1.4, 3, dt); drive = true; } }
      else v = toward(v, 0, 1.2, 1.2, dt);
    }
    /* 谷で止まってしまった → 谷のタイヤが送り出す（止めている間は待つ） */
    var vz = valleyAt(this.carS(2), false);
    if (vz && !this.held && !this.brake) {
      /* ほとんど止まっている時だけ数える（うしろへ押して逆走している時は、じゃましない） */
      if (Math.abs(v) < 1.5) this.stallT += dt * (G && G.idleT < 1 ? 0.4 : 1); else this.stallT = Math.max(0, this.stallT - dt * 0.5);
      if (this.stallT > 2.2 && !this.launch) {
        this.launch = 0.5 * vz[3] * vz[3] + GRAV * 1.2; this.launchA = vz[4]; this.revMode = false; this.imp = 0; this.goHold = this.revHold = false;
        if (G && !G.sim) G.trainEvent(this, 'launch', { big: vz[3] > 20 });
      }
    } else if (!vz) this.stallT = 0;
    if (this.launch) {
      var hNow = TR.at(this.carS(2), FR).p[1], e = 0.5 * v * v + GRAV * hNow;
      if (this.brake || this.held || !valleyAt(this.carS(2), true) || (v > 0 && e >= this.launch)) { this.launch = 0; this.stallT = 0; }
      else { v = Math.max(v, Math.min(vIn, 40)) + this.launchA * dt; drive = true; this.imp = 0; }
    }
    /* チェーン（重力より強い） */
    if (onChain) {
      var cs = G ? G.chainSpeed() : TN.chain;
      drive = true;
      if (cs > 0) { if (v < cs) v = toward(Math.max(v, Math.min(vIn, cs)), cs, 2.5, 2.5, dt); }
      else if (cs < 0) v = toward(vIn, cs, 2, 2, dt);
      else if (G && G.motor.broken && G.motor.slipT > 1.4) v = toward(vIn, -1.1, 0.5, 1.5, dt);  /* 爪がすべって、ゆっくり下がる */
      else if (v < 0) v = 0;  /* 逆走止めの爪 */
    }
    /* 止まっていて、押す力もなく、坂もゆるい：そのまま */
    if (!drive && Math.abs(v) < 0.04 && Math.abs(aG) <= mu * 1.3) v = 0;
    /* ブレーキ（どこでも止められる） */
    if (this.brake) {
      var dec = (this.brake === 2 ? 9 : 4.2) + Math.abs(aG);
      v = toward(v, 0, dec, dec, dt);
      if (Math.abs(v) < 0.06) { v = 0; this.held = true; }
    }
    if (this.held) v = 0;
    /* 坂で止まると、うしろへ「ゆっくり」戻る */
    if (v < 0 && !this.revMode) v = Math.max(v, -TN.roll);
    return U.clamp(v, -TN.vmax, TN.vmax);
  };

  var FR = { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] };
  function crossed(a, b, m, v) { return v > 0 ? TR.inRange(m, a, b) && TR.ahead(a, b) < 20 : TR.inRange(m, b, a) && TR.ahead(b, a) < 20; }

  /* other：もう片方の列車 */
  Train.prototype.update = function (dt, other) {
    var M = TR.mark, L = TR.L, i, ty = 0, G = JC.game;
    for (i = 0; i < TN.cars; i++) ty += TR.slope(this.carS(i));
    ty /= TN.cars;
    var aG = -GRAV * ty, v0 = this.v;
    var st = this.state, cPrev = this.carS(2);
    if (st === 'load') { this.v = 0; this.s = M.stationStop; }
    else if (st === 'run') {
      this.v = this.runPhys(dt, aG);
      /* ブレーキの区間に入った（前向き） */
      if (this.q > TR.ahead(M.stationStop, M.brakeIn) && this.v > 0) { this.state = 'brake'; this.brake = 0; this.held = false; this.revMode = false; }
    } else if (st === 'brake') {
      var free = !other || other.leftStation();
      var tgt = free ? M.stationStop : M.brakeStop;
      var dist = TR.ahead(this.s, tgt); if (dist > L * 0.5) dist = 0;
      var vt = stopSpeed(dist, free ? 2.2 : 4.5, 1.1);
      var need = this.v * this.v / (2 * Math.max(0.8, dist - 0.6));
      this.v = toward(this.v, vt, 1.0, U.clamp(need * 1.15, 6.5, 18), dt);
      if (dist < 0.02 && this.v < 0.05) { this.v = 0; this.s = tgt; this.state = free ? 'load' : 'hold'; this.wait = 0; }
    } else if (st === 'hold') {
      this.v = 0;
      if (!other || other.leftStation()) this.state = 'enter';
    } else if (st === 'enter') {
      var d2 = TR.ahead(this.s, M.stationStop); if (d2 > L * 0.5) d2 = 0;
      this.v = toward(this.v, stopSpeed(d2, TN.tire, 0.7), 0.8, 3, dt);
      if (d2 < 0.02 && this.v < 0.05) { this.v = 0; this.s = M.stationStop; this.state = 'load'; this.wait = 0; }
    }
    this.acc = (this.v - v0) / Math.max(1e-4, dt);
    this.s = TR.wrap(this.s + this.v * dt);
    if (st === 'run' || st === 'brake') this.q += this.v * dt;
    if (this.state === 'load' || this.state === 'hold') this.wait += dt;
    if (st === 'run') { this.rideT += dt; this.ride.t += dt; }
    if (this.held) this.brakeT += dt; else this.brakeT = 0;

    if (st === 'run') this.watch(dt, v0, cPrev, aG);
    else { this.risk = 0; this.riskKind = ''; this.rolling = false; }

    /* うしろ向きのしるしは、前へ走りだすか、止まって少したつと消える */
    if (this.revMode) {
      if (this.revHold || this.imp < 0) this.revT = 0; else this.revT += dt;
      if ((this.v > 1 && this.revT > 1.5) || (Math.abs(this.v) < 0.1 && !this.held && this.revT > 2.5)) this.revMode = false;
    }

    /* 乗っている人：速いときや落ちるときに手をあげる */
    var fast = U.sstep(9, 20, Math.abs(this.v)), fall = U.sat(-ty * 1.4) * U.sstep(4, 10, this.v);
    this.excite = U.approach(this.excite, Math.max(fast, fall), 3, dt);
    this.cheer = Math.max(0, this.cheer - dt);
    this.look = U.approach(this.look, (this.revMode || this.v < -0.4) ? 1 : 0, 3, dt);
    this.lean = Math.max(0, this.lean - dt * 1.5);
    this.bounce = Math.max(0, this.bounce - dt * 1.2);
    this.float = U.approach(this.float, this.riskKind === 'air' ? 1 : 0, 6, dt);
    for (var c = 0; c < this.riders.length; c++) for (var k = 0; k < 4; k++) {
      var rd = this.riders[c][k];
      var want = (this.excite > 0.25 + 0.6 * rd.brave ? 1 : 0);
      if (this.cheer > 0 || this.float > 0.3) want = 1;
      if (this.sleepy > 0.5) want = 0;
      if (this.state === 'load' && this.wait > 1.5 && Math.sin(this.wait * 0.7 + rd.ph * 3) > 0.93) want = 0.6; /* 駅でときどき手をふる */
      if (this.held && this.state === 'run' && Math.sin(this.brakeT * 1.3 + rd.ph * 2) > 0.6) want = 0.7;  /* 止まって景色を指さす */
      rd.arm = U.approach(rd.arm, want, want > rd.arm ? 6 : 2.5, dt);
    }
  };

  /* 走っている間のできごと（見どころの通過・止まって戻る・荷物があぶない） */
  Train.prototype.watch = function (dt, v0, cPrev, aG) {
    var M = TR.mark, G = JC.game, r = this.ride, v = this.v, c = this.carS(2), sim = !G || G.sim;
    r.maxV = Math.max(r.maxV, Math.abs(v));
    var self = this;
    var emit = function (n, d) { if (!sim) G.trainEvent(self, n, d); };
    if (Math.abs(v) > 0.01) {
      if (v > 0 && crossed(cPrev, c, M.crest, v)) { r.crestT = r.t; emit('crest'); }
      if (crossed(cPrev, c, M.loopTop, v)) {
        r.loopTopV = Math.abs(v);
        if (v < 0) { r.revLoop = true; emit('revLoop'); } else emit('loopTop');
      }
      if (v < 0 && this.revMode && (crossed(cPrev, c, M.hop, v) || crossed(cPrev, c, M.turnTop, v))) { r.revHill = true; emit('revHill'); }
    }
    if (v < 0 && this.revMode && !r.revDrop && TR.inRange(c, M.liftEnd + 4, M.dropBottom0 - 6)) { r.revDrop = true; emit('revDrop'); }
    if (v < -0.2 && this.revMode) r.rev = true;
    /* 坂で止まって、うしろへ戻りはじめた */
    if (v > 0.3) this.wasFwd = true;
    if (this.revMode) this.wasFwd = false;
    if (this.wasFwd && v < -0.08 && !this.revMode && !this.rolling) {
      this.wasFwd = false;
      this.rolling = true; this.stallS = this.s; r.rollbacks++;
      emit(this.chainOn ? 'slip' : 'rollback', { s: c });
    }
    if (this.rolling && v > 2.5 && TR.ahead(this.stallS, this.s) > 3 && TR.ahead(this.stallS, this.s) < 60) {
      this.rolling = false; r.recovered = true; emit('recover');
    }
    if (this.rolling && this.chainOn && v > 0) this.rolling = false;
    /* 荷物があぶない：急カーブを速く・こぶを速く・さかさまで遅い・急ブレーキ・ものすごく速い */
    var vn = G && G.vNormAt ? G.vNormAt(c) : 8, risk = 0, kind = '';
    var inCurveR = TR.inRange(c, M.turnR + 2, M.liftStart - 4), inCurveL = TR.inRange(c, M.turnL + 4, M.valley1 - 4);
    if ((inCurveR || inCurveL) && v > 0) {
      var x = v / Math.max(6.8, vn);
      if (x > 1.12) { risk = U.sat((x - 1.12) / 0.33); kind = 'curve'; }
    }
    if (TR.inRange(c, M.hop - 9, M.hop + 7) && v > vn * 1.1 && v > 6) { var ra = U.sat((v / vn - 1.1) / 0.3); if (ra > risk) { risk = ra; kind = 'air'; } }
    var o = TR.at(c, FR);
    if (o.u[1] < -0.55 && Math.abs(v) < 6) { var ru = U.sat(1 - Math.abs(v) / 6); if (ru > risk) { risk = ru; kind = 'upside'; } }
    if (this.brake === 2 && Math.abs(this.acc) > 6 && Math.abs(v) > 2) { risk = 1; kind = 'lurch'; this.lean = 1; }
    var over = Math.abs(v) - Math.max(22, vn * 1.15);
    if (over > 0) { var rw = U.sat(over / 4); if (rw > risk) { risk = rw; kind = 'wind'; } }
    this.risk = risk; this.riskKind = kind;
    if (kind === 'air' && risk > 0.4) r.airtime = true;
    if (over > 1.5) { r.super = true; this.hair = Math.max(this.hair, U.sat(over / 4)); }
  };

  /* 駅を出て、最後の車両が駅をはなれたか */
  Train.prototype.leftStation = function () {
    return this.state === 'run' && this.q > 28;
  };
  Train.prototype.dispatch = function () {
    if (this.state !== 'load') return false;
    this.state = 'run'; this.q = 0; this.rideT = 0; this.wait = 0; this.v = 0.01;
    this.brake = 0; this.held = false; this.revMode = false; this.imp = 0; this.rolling = false; this.launch = 0; this.stallT = 0;
    this.ride = newRide(); this.hair = 0; this.dizzy = 0; this.sleepy = 0;
    return true;
  };
})(window);
