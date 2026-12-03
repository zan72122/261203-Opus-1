/* ジェットコースター — 列車（5両、各2列×2人）と動き
   駅：タイヤで送る → 巻き上げ：チェーンで一定の速さ → あとは重力（と少しの抵抗）→ ブレーキ → 駅。
   列車ぜんたいの坂の平均で加速する（長い列車が頂上をこえるときの「ため」が出る）。 */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, TR = JC.track;
  var GRAV = 9.81;
  var TN = JC.trainCfg = { cars: 5, pitch: 2.45, chain: 3.6, tire: 1.8, boost: 7, mu: 0.16, drag: 0.0009 };

  var PALETTES = [
    { body: '#1f5fbf', stripe: '#ffd23c', seat: '#3a4152' },   /* 青に黄色の線 */
    { body: '#e0662a', stripe: '#ffffff', seat: '#42393c' }    /* だいだいに白い線 */
  ];
  var SHIRTS = ['#e8423c', '#2f8fd8', '#45b86a', '#f2c230', '#f08fb8', '#8a5ad8', '#ffffff', '#2fbfb8', '#ff8a3c', '#3c4a8a'];
  var HAIR = ['#2a1d16', '#3b2a1e', '#1a1a1e', '#6b4626', '#b07a3a', '#2a1d16', '#4a3020'];
  var SKIN = ['#f2cfb0', '#e8b894', '#d9a47c', '#f5d8c0', '#c98e64'];

  function Train(id, s, state) {
    this.id = id; this.s = s; this.v = 0; this.state = state; this.wait = 0;
    this.pal = PALETTES[id % PALETTES.length];
    this.q = 0;             /* 駅を出てから進んだ距離 */
    this.cheer = 0;         /* さわって手をあげる */
    this.excite = 0;
    this.rideT = 0;
    this.chainOn = false;
    this.acc = 0;
    var r = U.rng(101 + id * 977);
    this.riders = [];
    for (var c = 0; c < TN.cars; c++) {
      var row = [];
      for (var k = 0; k < 4; k++) {
        var kid = r() < 0.45;
        row.push({
          on: !(c === TN.cars - 1 && k >= 2 && r() < 0.5),
          kid: kid, shirt: r.pick(SHIRTS), hair: r.pick(HAIR), skin: r.pick(SKIN),
          longHair: r() < 0.35, cap: r() < 0.12 ? r.pick(['#e8423c', '#2f6fd8', '#ffffff']) : null,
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

  /* other：もう片方の列車。stationFree()：駅があいているか */
  Train.prototype.update = function (dt, other) {
    var M = TR.mark, L = TR.L, i, ty = 0;
    for (i = 0; i < TN.cars; i++) ty += TR.slope(this.carS(i));
    ty /= TN.cars;
    var aG = -GRAV * ty, v0 = this.v;
    var st = this.state;
    if (st === 'load') { this.v = 0; this.s = M.stationStop; }
    else if (st === 'go') {
      /* 駅のタイヤで送り出す */
      this.v = toward(this.v, TN.tire, 0.9, 2, dt);
      if (TR.ahead(M.stationStop, this.s) > TR.ahead(M.stationStop, M.stationEnd) + 6) this.state = 'run';
    } else if (st === 'run') {
      var onChain = false;
      for (i = 0; i < TN.cars; i++) { var cs = this.carS(i); if (cs >= M.liftStart - 0.5 && cs <= M.liftEnd) onChain = true; }
      this.chainOn = onChain;
      /* 駅から巻き上げまでは、タイヤで押して運ぶ */
      var boost = TR.ahead(M.stationEnd, this.s) < TR.ahead(M.stationEnd, M.liftStart) - 2;
      if (boost && this.v < TN.boost) this.v = Math.min(TN.boost, this.v + 1.4 * dt) - (aG - TN.mu) * 0 ;
      var vf = this.v + (aG - TN.mu * Math.sign(this.v) - TN.drag * this.v * this.v) * dt;
      /* チェーンにかかっている間は、チェーンの速さより遅くならない（かかった瞬間は少しずつ） */
      if (boost) vf = Math.max(vf, Math.min(TN.boost, this.v));
      this.v = (onChain && vf < TN.chain) ? toward(this.v, TN.chain, 2.5, 2.5, dt) : vf;
      if (this.v < 0.3 && !onChain) this.v = 0.3;
      /* ブレーキの区間に入った */
      if (this.q > TR.ahead(M.stationStop, M.brakeIn)) this.state = 'brake';
    } else if (st === 'brake') {
      var free = !other || other.leftStation();
      var tgt = free ? M.stationStop : M.brakeStop;
      var dist = TR.ahead(this.s, tgt); if (dist > L * 0.5) dist = 0;
      var vt = stopSpeed(dist, free ? 2.2 : 4.5, 1.1);
      this.v = toward(this.v, vt, 1.0, 6.5, dt);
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
    if (st === 'go' || st === 'run' || st === 'brake') this.q += this.v * dt;
    if (this.state === 'load' || this.state === 'hold') this.wait += dt;
    if (st === 'run') this.rideT += dt;

    /* 乗っている人：速いときや落ちるときに手をあげる */
    var fast = U.sstep(9, 20, this.v), fall = U.sat(-ty * 1.4) * U.sstep(4, 10, this.v);
    this.excite = U.approach(this.excite, Math.max(fast, fall), 3, dt);
    this.cheer = Math.max(0, this.cheer - dt);
    for (var c = 0; c < this.riders.length; c++) for (var k = 0; k < 4; k++) {
      var rd = this.riders[c][k];
      var want = (this.excite > 0.25 + 0.6 * rd.brave ? 1 : 0);
      if (this.cheer > 0) want = 1;
      if (this.state === 'load' && this.wait > 1.5 && Math.sin(this.wait * 0.7 + rd.ph * 3) > 0.93) want = 0.6; /* 駅でときどき手をふる */
      rd.arm = U.approach(rd.arm, want, want > rd.arm ? 6 : 2.5, dt);
    }
  };

  /* 駅を出て、最後の車両が駅をはなれたか */
  Train.prototype.leftStation = function () {
    return (this.state === 'run' && this.q > 28) || this.state === 'brake' && false;
  };
  Train.prototype.dispatch = function () {
    if (this.state !== 'load') return false;
    this.state = 'go'; this.q = 0; this.rideT = 0; this.wait = 0;
    return true;
  };
})(window);
