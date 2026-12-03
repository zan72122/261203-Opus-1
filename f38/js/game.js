/* 風車 — 進行（無風 → そよ風でゆっくり回りだす → 強い風で全部が一斉に速く → 夕方 → たそがれ → 朝）
   さわらなくても時間で進み、40秒で強い風（転機）になる。なぞると早く進む。 */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, W = WF.wind, TB = WF.turbines, CL = WF.clouds;
  var G = WF.game = { fade: 0, fadeDir: 0, cycle: 0 };

  G.AUTO_BREEZE = 8;     /* さわらなくても、この秒数でそよ風が吹きはじめる */
  G.TURN_MIN = 22;       /* なぞっても、転機はこの秒数より前には来ない（ゆっくり回るのを見る時間） */
  G.TURN_AUTO = 40;      /* さわらなくても、この秒数で転機 */
  G.TURN_ENERGY = 3.0;   /* なぞった量（画面の対角線で何本ぶんか）がこれをこえると転機 */
  G.GALE_LEN = 22;       /* 強い風の時間 */
  G.DUSK_HOLD = 45;      /* たそがれのあと、朝にもどるまで */

  G.init = function () {
    G.t = 0; G.phase = 'calm'; G.S = 0; G.touched = false; G.hintA = 0;
    G.turnAt = -1; G.duskT = 0; G.breezeAt = -1; G.lastTouch = -99;
    W.reset();
    W.base = 0.6; W.boostMax = 1.0; W.gustMax = 1.9;
  };

  G.touch = function () {
    G.touched = true; G.lastTouch = G.t;
    if (G.phase === 'calm') G.breeze();
  };

  G.breeze = function () {
    if (G.phase !== 'calm') return;
    G.phase = 'breeze'; G.breezeAt = G.t;
  };

  G.turn = function () {
    if (G.phase !== 'breeze') return;
    G.phase = 'gale'; G.turnAt = G.t;
    W.boostMax = 2.5; W.gustMax = 6;
    W.front();
    /* 全部の風車に、同じときに強い風 */
    for (var i = 0; i < TB.list.length; i++) TB.addGust(TB.list[i], 5, 0.15 + Math.random() * 0.25);
    if (WF.audio) WF.audio.front();
  };

  G.update = function (dt) {
    G.t += dt;
    var t = G.t;
    G.hintA = U.approach(G.hintA, (!G.touched && t > 2.5 && G.phase !== 'gale' && G.S < 0.2) ? 1 : 0, G.touched ? 4 : 1.2, dt);
    if (G.phase === 'calm') {
      W.base = 0.6 + 0.3 * Math.sin(t * 0.6);
      if (t > G.AUTO_BREEZE) G.breeze();
    }
    if (G.phase === 'breeze') {
      var since = t - G.breezeAt;
      /* そよ風：だんだん強く（さわらなくても回りだす）。なぞると、もっと吹く */
      W.base = Math.min(4.2, 2.4 + since * 0.1) + 0.3 * Math.sin(t * 0.45);
      if ((t >= G.TURN_MIN && W.energy >= G.TURN_ENERGY) || t >= G.TURN_AUTO) G.turn();
    }
    if (G.phase === 'gale') {
      var gs = t - G.turnAt;
      W.base = U.lerp(4.6, 13.5, U.easeOut(gs / 3)) + 0.8 * Math.sin(t * 0.8) + 0.4 * Math.sin(t * 2.1);
      if (gs > G.GALE_LEN) { G.phase = 'evening'; G.eveAt = t; W.boostMax = 3; W.gustMax = 5; }
    }
    if (G.phase === 'evening') {
      var es = t - G.eveAt;
      /* 夕方：風はおだやかに。風車はゆっくり回りつづける */
      W.base = U.lerp(13.5, 4.4, U.smooth(es / 12)) + 0.45 * Math.sin(t * 0.37);
      /* 夕焼け（S 0→1）はゆっくり、たそがれ（1→2）へ */
      G.S = Math.min(2, G.S + dt / (G.S < 1 ? 26 : 30));
      if (G.S >= 2) { G.duskT += dt; if (G.duskT > G.DUSK_HOLD && !G.fadeDir) G.fadeDir = 1; }
    }
    if (G.fadeDir) {
      G.fade = U.clamp(G.fade + G.fadeDir * dt / 1.8, 0, 1);
      if (G.fadeDir > 0 && G.fade >= 1) {
        G.cycle++;
        G.init(); TB.reset(1000 + G.cycle); W.speed = 0.6;
        G.fadeDir = -1; G.fade = 1;
        if (G.onReset) G.onReset();
      } else if (G.fadeDir < 0 && G.fade <= 0) G.fadeDir = 0;
    }
    W.update(dt, t);
  };
})(window);
