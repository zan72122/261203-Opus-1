/* 風車 — 進行（無風 → そよ風でゆっくり回りだす → 強い風で全部が一斉に速く → 夕方 → たそがれ → 朝）
   さわらなくても時間で進み、40秒までに強い風（転機）になる。なぞると早く進む。
   日ごとに天気が変わる（はれ → 嵐 → なぎ → …）。雲をトントンして雨雲を2つ作ると、その日の転機が嵐になる。
   回った量だけ電気（電球）がたまり、たそがれの終わり方が分かれる。 */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, W = WF.wind, TB = WF.turbines, CL = WF.clouds;
  var G = WF.game = { fade: 0, fadeDir: 0, cycle: 0, lever: 0.5, energy: 0, trips: 0, storm: 0, calm: 0, frontWarn: 0 };

  G.AUTO_BREEZE = 8;     /* さわらなくても、この秒数でそよ風が吹きはじめる */
  G.TURN_MIN = 22;       /* なぞっても、転機はこの秒数より前には来ない（ゆっくり回るのを見る時間） */
  G.TURN_AUTO = 40;      /* さわらなくても、この秒数で転機 */
  G.STORM_TURN = 36;     /* 嵐の日の前線がくる時間 */
  G.TURN_ENERGY = 3.0;   /* なぞった量（画面の対角線で何本ぶんか）がこれをこえると転機 */
  G.GALE_LEN = 22;       /* 強い風の時間 */
  G.DUSK_HOLD = 34;      /* たそがれのあと、朝にもどるまで */
  G.E_K = 0.0125;        /* 回転 → 電気 */
  G.NB = 14;             /* 電球の数 */

  /* 日の数 → 天気（1日目ははれ） */
  G.weatherFor = function (day) { return day <= 0 ? 'fair' : ['storm', 'calm', 'fair'][(day - 1) % 3]; };

  G.init = function (weather) {
    G.t = 0; G.phase = 'calm'; G.S = 0; G.touched = false; G.hintA = 0;
    G.turnAt = -1; G.duskT = 0; G.breezeAt = -1; G.lastTouch = -99; G.eveAt = 0;
    G.weather = weather || 'fair'; G.base = G.weather; G.called = false;
    G.stormT = G.weather === 'storm' ? 0.4 : 0; G.storm = G.stormT;
    G.calm = G.weather === 'calm' ? 1 : 0;
    G.energy = 0; G.lastBulb = 0; G.trips = 0; G.galeTrips = 0; G.ending = null; G.endT = 0;
    G.rewinding = false; G.revFlipT = -99; G.kiteT = 0; G.slowT = 0; G.frontWarn = 0; G.rumbled = false;
    G.breezeRec = false; G.galeRec = false; G.rainbowA = 0; G.slowRec = false; G.rainbowRec = false; G.stormDay = false; G.eveFrom = 13.5;
    W.reset();
    W.base = G.calm ? 0.15 : G.weather === 'storm' ? 1.5 : 0.6;
    W.boostMax = G.calm ? 0.45 : 1.0; W.gustMax = G.calm ? 0.5 : 1.9; W.gustK = G.calm ? 0.3 : 1;
    if (WF.panel) WF.panel.reset();
    if (WF.fx) WF.fx.reset();
    if (CL.resetPlay) CL.resetPlay();
  };

  G.touch = function () {
    G.touched = true; G.lastTouch = G.t;
    if (G.phase === 'calm') G.breeze();
  };

  G.breeze = function () {
    if (G.phase !== 'calm') return;
    G.phase = 'breeze'; G.breezeAt = G.t;
  };

  /* 雨雲が2つそろうと、その日の転機は嵐になる */
  G.onRaincloud = function () {
    if (G.weather === 'storm' || G.phase === 'gale' || G.phase === 'evening') return;
    if (CL.darkCount() >= 2) {
      G.weather = 'storm'; G.called = true; G.calm = 0; W.gustK = 1; W.boostMax = 1; W.gustMax = 1.9;
      G.stormT = 0.55;
      if (WF.audio) WF.audio.rumble();
    }
  };

  /* 強い風の前線：左（風上）から順に、少しずつおくれて届く */
  G.turn = function () {
    if (G.phase !== 'breeze') return;
    G.phase = 'gale'; G.turnAt = G.t;
    var storm = G.weather === 'storm';
    W.boostMax = storm ? 3 : 2.5; W.gustMax = storm ? 7 : 6;
    if (G.calm) { W.gustK = 0.8; W.boostMax = 1.6; W.gustMax = 4; }
    W.front();
    var h = {};
    for (var i = 0; i < TB.list.length; i++) {
      var t = TB.list[i];
      TB.hubScreen(t, h);
      var u = U.sat(h.x / WF.cam.W);
      t.frontD = 0.15 + (W.dir > 0 ? u : 1 - u) * 2.4 + Math.random() * 0.2;
      TB.addGust(t, G.calm ? 1.5 : storm ? 2.5 : 2, t.frontD);
    }
    if (WF.audio) { WF.audio.front(); if (storm) WF.audio.rumble(); }
    if (storm && WF.rec) WF.rec.hit('storm', WF.cam.W * 0.3, WF.cam.hy * 0.35);
  };
  G.arrive = function (t) {
    if (G.phase !== 'gale' || G.t - G.turnAt > 6) return 1;
    return U.lerp(0.5, 1, U.sat((G.t - G.turnAt - t.frontD) / 1.0));
  };

  /* たそがれの終わり方 */
  var RANK = { lantern: 0, low: 1, ok: 2, great: 3 };
  function stoppedN() { var n = 0; for (var i = 0; i < TB.list.length; i++) if (TB.list[i].mode !== 'ok') n++; return n; }
  function evalEnding() {
    if (stoppedN() >= Math.ceil(TB.list.length * 0.45)) return 'lantern';
    return G.energy >= 11 ? 'great' : G.energy >= 5 ? 'ok' : 'low';
  }
  var END_REC = { great: 'nightgreat', ok: 'nightok', low: 'nightlow', lantern: 'lantern' };
  function setEnding(e) {
    G.ending = e; G.endT = 0;
    if (WF.rec) WF.rec.hit(END_REC[e], WF.cam.W * 0.5, WF.cam.hy * 0.4);
  }

  G.update = function (dt) {
    G.t += dt;
    var t = G.t, storm = G.weather === 'storm';
    G.hintA = U.approach(G.hintA, (!G.touched && t > 2.5 && G.phase !== 'gale' && G.S < 0.2) ? 1 : 0, G.touched ? 4 : 1.2, dt);
    G.frontWarn = 0;
    if (G.phase === 'calm') {
      W.base = G.calm ? 0.15 + 0.08 * Math.sin(t * 0.5) : storm ? 1.6 + 0.5 * Math.sin(t * 0.7) : 0.6 + 0.3 * Math.sin(t * 0.6);
      if (t > G.AUTO_BREEZE) G.breeze();
    }
    if (G.phase === 'breeze') {
      var since = t - G.breezeAt;
      if (G.calm) {
        /* なぎ：風はほとんどない。手で回すしかない */
        W.base = 0.3 + 0.15 * Math.sin(t * 0.4);
      } else if (storm && !G.called) {
        /* 嵐の日：はじめから風が強め。前線が近づくと暗くなり、ゴロゴロ */
        W.base = Math.min(7.5, 4.5 + since * 0.12) + 0.8 * Math.sin(t * 0.6) + 0.4 * Math.sin(t * 1.7);
        G.stormT = 0.4 + 0.45 * U.sstep(G.STORM_TURN - 12, G.STORM_TURN, t);
        G.frontWarn = U.sstep(G.STORM_TURN - 10, G.STORM_TURN - 2, t);
        if (!G.rumbled && t > G.STORM_TURN - 9) { G.rumbled = true; if (WF.audio) WF.audio.rumble(); }
      } else {
        /* そよ風：だんだん強く（さわらなくても回りだす）。なぞると、もっと吹く */
        W.base = Math.min(4.2, 2.4 + since * 0.1) + 0.3 * Math.sin(t * 0.45);
        if (G.called) { G.stormT = Math.max(G.stormT, 0.55); G.frontWarn = 0.6; }
      }
      if (!G.breezeRec && !G.calm) { for (var i = 0; i < TB.list.length; i++) if (TB.list[i].k >= 3 && TB.rpm(TB.list[i]) > 4) { G.breezeRec = true; TB.hitRec('breeze', TB.list[i]); break; } }
      var turnNow = storm && !G.called ? t >= G.STORM_TURN : ((t >= G.TURN_MIN && W.energy >= G.TURN_ENERGY && !G.calm) || t >= G.TURN_AUTO);
      if (turnNow) G.turn();
    }
    if (G.phase === 'gale') {
      var gs = t - G.turnAt, len = storm ? 20 : G.GALE_LEN;
      if (storm) {
        W.base = U.lerp(6, 19.5, U.easeOut(gs / 3)) + 1.2 * Math.sin(t * 0.8) + 0.6 * Math.sin(t * 2.1);
        G.stormT = 1;
        WF.fx.rain = U.sstep(0, 2.5, gs) * (1 - U.sstep(len - 5, len, gs));
      } else if (G.calm) {
        /* なぎの日の転機：午後の海風が、全部を一斉にまわす */
        W.base = U.lerp(1, 8.5, U.easeOut(gs / 4)) + 0.5 * Math.sin(t * 0.7);
      } else {
        W.base = U.lerp(4.6, 13.5, U.easeOut(gs / 3)) + 0.8 * Math.sin(t * 0.8) + 0.4 * Math.sin(t * 2.1);
      }
      /* 転機の結果の質：全開でそろって速く＝凧があがる（大成功）／とじたまま＝ゆっくり（いまいち）／ふつう */
      var nOk = 0, nFast = 0;
      for (var j = 0; j < TB.list.length; j++) { var tb = TB.list[j]; if (tb.mode === 'ok') { nOk++; if (TB.rpm(tb) > 20.5) nFast++; } }
      if (gs > 3 && !G.galeRec) { G.galeRec = true; WF.rec.hit('gale', WF.cam.W * 0.5, WF.cam.hy * 0.3); }
      G.kiteT = G.lever > 0.72 && nFast >= TB.list.length * 0.75 && G.galeTrips === 0 ? G.kiteT + dt : Math.max(0, G.kiteT - dt * 0.5);
      if (G.kiteT > 2.5 && !WF.fx.kiteOn) { WF.fx.kiteOn = true; WF.rec.hit('kite', WF.cam.W * 0.25, WF.cam.H * 0.35); }
      G.slowT = G.lever < 0.3 && gs > 4 ? G.slowT + dt : 0;
      if (G.slowT > 3 && !G.slowRec) { G.slowRec = true; WF.rec.hit('slowgale', WF.cam.W * 0.5, WF.cam.hy * 0.3); }
      if (gs > len) {
        G.phase = 'evening'; G.eveAt = t; W.boostMax = 3; W.gustMax = 5; W.gustK = 1;
        G.eveFrom = W.base; G.stormDay = storm;
        WF.fx.rain = 0;
      }
    }
    G.galeTrips = G.phase === 'gale' ? G.trips : G.galeTrips;
    if (G.phase === 'evening') {
      var es = t - G.eveAt;
      /* 夕方：風はおだやかに。風車はゆっくり回りつづける */
      W.base = U.lerp(G.eveFrom || 13.5, 4.4, U.smooth(es / 12)) + 0.45 * Math.sin(t * 0.37);
      /* 嵐のあとは晴れていく。ひとつも止めずに乗りきったら、虹 */
      if (G.stormDay) {
        G.stormT = 1 - U.sstep(0, 8, es);
        var rb = G.trips === 0 ? U.sstep(3, 7, es) * (1 - U.sstep(0.9, 1.25, G.S)) : 0;
        G.rainbowA = rb;
        if (rb > 0.5 && !G.rainbowRec) { G.rainbowRec = true; WF.rec.hit('rainbow', WF.cam.W * 0.75, WF.cam.hy * 0.45); }
      }
      if (WF.fx.kiteOn && (G.S > 0.75 || W.speed < 5)) WF.fx.kiteOn = false;
      if (G.rewinding) {
        /* 時間がまきもどる：夕焼けが昼の空にもどり、そのまま次の朝へ */
        G.S = Math.max(0, G.S - dt * 0.24);
        if (G.S <= 0.02 && !G.fadeDir) G.fadeDir = 1;
      } else {
        /* 夕焼け（S 0→1）はゆっくり、たそがれ（1→2）へ */
        G.S = Math.min(2, G.S + dt / (G.S < 1 ? 26 : 30));
      }
      if (!G.rewinding && G.S >= 1.22) {
        if (!G.ending) setEnding(evalEnding());
        else {
          G.endT += dt;
          /* 直したり、電気がたまったりしたら、もっとよい夜にかわる */
          if (G.endT > 1) { var e2 = evalEnding(); if (RANK[e2] > RANK[G.ending]) setEnding(e2); }
        }
      }
      if (G.S >= 2) { G.duskT += dt; if (G.duskT > G.DUSK_HOLD && !G.fadeDir) G.fadeDir = 1; }
    }
    /* 3基いっしょに逆回し：風の向きがひっくりかえる。夕方なら、時間がまきもどる */
    if (TB.revN >= 3 && t - G.revFlipT > 8) {
      G.revFlipT = t;
      W.dirT = W.dir > 0 ? -1 : 1;
      WF.rec.hit('allrev', WF.cam.W * 0.5, WF.cam.hy * 0.35);
      if (G.phase === 'evening' && G.S > 0.2 && G.S < 1.9 && !G.rewinding) {
        G.rewinding = true; G.ending = null;
        if (WF.audio) WF.audio.rewind();
        WF.rec.hit('rewind', WF.cam.W * 0.5, WF.cam.hy * 0.5);
      }
    }
    /* 天気の見た目 */
    G.storm = U.approach(G.storm, G.stormT, 0.6, dt);
    CL.stormDark = G.storm;
    G.calm = G.weather === 'calm' ? 1 : 0;
    /* 電気をためる（たそがれの終わり方が決まるまで。そのあとも少しずつ） */
    var rate = G.ending ? 0.5 : 1;
    if (!(G.energy >= 0)) G.energy = 0;
    G.energy = U.clamp(G.energy + TB.gen * dt * G.E_K * rate, 0, G.NB);
    var nb = Math.floor(G.energy);
    if (nb > G.lastBulb) {
      if (WF.audio) WF.audio.ding(nb);
      if (WF.panel) { WF.panel.flash[nb - 1] = 0.6; if (WF.fx) WF.fx.sparkleAt(WF.panel.bulbPos(nb - 1), 4, 0.6); }
    }
    G.lastBulb = nb;
    /* 夜の明かり */
    var LD = WF.land;
    if (LD) {
      var e = G.ending;
      LD.lightK = e === 'great' ? 1.3 : e === 'low' ? 0.42 : e === 'lantern' ? 0.3 : 1;
      LD.lantern = e === 'lantern';
    }
    WF.fx.flowers = G.ending === 'great' && G.S > 1.35 && !G.rewinding;
    WF.fx.rainbow = G.rainbowA;
    if (G.fadeDir) {
      G.fade = U.clamp(G.fade + G.fadeDir * dt / 1.8, 0, 1);
      if (G.fadeDir > 0 && G.fade >= 1) {
        G.cycle++;
        if (WF.rec) { WF.rec.day++; WF.rec.save(); }
        G.init(G.weatherFor(WF.rec ? WF.rec.day : G.cycle)); TB.reset(1000 + G.cycle); W.speed = 0.6;
        G.fadeDir = -1; G.fade = 1;
        if (G.onReset) G.onReset();
      } else if (G.fadeDir < 0 && G.fade <= 0) G.fadeDir = 0;
    }
    W.update(dt, t);
  };
})(window);
