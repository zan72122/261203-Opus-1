/* ジェットコースター — 音（WebAudio で合成。音声ファイルは使わない）
   公園のざわめきと風・小鳥／発車のベル／巻き上げのカタカタ（逆走止めの爪）とチェーンのうなり／
   走る音（速さで高く大きく）／ブレーキの「シュー」／さわったときの「ぽろん」。遠いほど小さく。 */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, cam = JC.cam, TR = JC.track;
  var A = JC.audio = { ctx: null };
  var master, noiseBuf, amb, ambF, crowd, crowdF, paused = false, nextBird = 4;
  var voices = [];

  A.unlock = function () {
    try {
      if (!A.ctx) {
        var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
        A.ctx = new AC(); setup();
      }
      if (A.ctx.state === 'suspended' && !paused) A.ctx.resume();
    } catch (e) { /* 音が出せなくても遊べる */ }
  };
  A.pause = function (p) {
    paused = p; if (!A.ctx) return;
    try { if (p) A.ctx.suspend(); else A.ctx.resume(); } catch (e) { }
  };

  function setup() {
    var c = A.ctx;
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
    master = c.createGain(); master.gain.value = 1.7; master.connect(comp); comp.connect(c.destination);
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    /* 風 */
    var ws = c.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
    ambF = c.createBiquadFilter(); ambF.type = 'lowpass'; ambF.frequency.value = 380; ambF.Q.value = 0.3;
    amb = c.createGain(); amb.gain.value = 0.025;
    ws.connect(ambF); ambF.connect(amb); amb.connect(master); ws.start();
    /* 遠くの人のざわめき */
    var cs = c.createBufferSource(); cs.buffer = noiseBuf; cs.loop = true; cs.playbackRate.value = 0.8;
    crowdF = c.createBiquadFilter(); crowdF.type = 'bandpass'; crowdF.frequency.value = 700; crowdF.Q.value = 1.2;
    crowd = c.createGain(); crowd.gain.value = 0.012;
    cs.connect(crowdF); crowdF.connect(crowd); crowd.connect(master); cs.start(0, 0.7);
    /* 列車ごとの走る音とチェーンのうなり */
    for (var k = 0; k < 2; k++) {
      var src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true; src.playbackRate.value = 0.7 + k * 0.1;
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 0.9;
      var lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 900;
      var gn = c.createGain(); gn.gain.value = 0;
      src.connect(lp); lp.connect(lp2); lp2.connect(gn);
      var out = pan(gn);
      out.connect(master); src.start(0, k * 0.6);
      /* 鉄のうなり（車輪の低い音） */
      var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 40;
      var of = c.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 180;
      var og = c.createGain(); og.gain.value = 0;
      o.connect(of); of.connect(og); og.connect(gn.__pan || master); o.start();
      /* チェーンのうなり */
      var cs2 = c.createBufferSource(); cs2.buffer = noiseBuf; cs2.loop = true; cs2.playbackRate.value = 0.5;
      var cb = c.createBiquadFilter(); cb.type = 'bandpass'; cb.frequency.value = 160; cb.Q.value = 3;
      var cg = c.createGain(); cg.gain.value = 0;
      cs2.connect(cb); cb.connect(cg); cg.connect(gn.__pan || master); cs2.start(0, 0.3 + k);
      voices.push({ lp: lp, lp2: lp2, gn: gn, o: o, og: og, cg: cg, panner: gn.__pan, clickPh: 0, lastState: '' });
    }
  }

  function pan(node) {
    var c = A.ctx;
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = 0; node.connect(s); node.__pan = s; return s; }
    return node;
  }

  /* 列車ごとに、距離と速さで音を変える */
  var F = { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] }, sp = { x: 0, y: 0, d: 0 };
  A.update = function (dt, G) {
    if (!A.ctx || A.ctx.state !== 'running' || !voices.length) return;
    var now = A.ctx.currentTime, t = G.t;
    amb.gain.setTargetAtTime(0.022 + 0.012 * Math.sin(t * 0.31) * Math.sin(t * 0.11 + 1), now, 0.5);
    ambF.frequency.setTargetAtTime(330 + 120 * Math.sin(t * 0.17), now, 0.8);
    crowd.gain.setTargetAtTime(0.01 + 0.004 * Math.sin(t * 0.23 + 2), now, 0.8);
    nextBird -= dt;
    if (nextBird <= 0) { bird(Math.random() * 1.4 - 0.7); nextBird = 5 + Math.random() * 9; }
    for (var k = 0; k < G.trains.length; k++) {
      var tr = G.trains[k], vc = voices[k];
      var o = TR.at(tr.carS(2), F);
      var dx = o.p[0] - cam.x, dy = o.p[1] - cam.y, dz = o.p[2] - cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var vol = 1 / (1 + d / 28);
      cam.proj(o.p[0], o.p[1], o.p[2], sp);
      var pn = sp.d > 0 ? U.clamp((sp.x / cam.W - 0.5) * 1.6, -0.9, 0.9) : 0;
      if (vc.panner) vc.panner.pan.setTargetAtTime(pn, now, 0.1);
      var v = tr.v, sv = Math.pow(U.sat(v / 27), 1.5);
      vc.gn.gain.setTargetAtTime(vol * (0.03 * U.sat(v / 2) + 0.75 * sv), now, 0.08);
      vc.lp.frequency.setTargetAtTime(160 + v * 38, now, 0.1);
      vc.lp2.frequency.setTargetAtTime(500 + v * 60, now, 0.1);
      vc.o.frequency.setTargetAtTime(28 + v * 2.2, now, 0.1);
      vc.og.gain.setTargetAtTime(vol * 0.2 * U.sat(v / 18), now, 0.1);
      /* 巻き上げ：カタカタ */
      var onChain = tr.chainOn && tr.state === 'run' && v < 4;
      vc.cg.gain.setTargetAtTime(onChain ? vol * 0.12 : 0, now, 0.2);
      if (onChain) {
        vc.clickPh += v * dt / 0.5;
        while (vc.clickPh >= 1) { vc.clickPh -= 1; clack(vol, pn); }
      } else vc.clickPh = 0.5;
      if (tr.state !== vc.lastState) {
        if (tr.state === 'brake') hiss(vol, pn, 1.6);
        if (tr.state === 'run' && vc.lastState === 'load') hiss(vol * 0.6, pn, 0.6);
        vc.lastState = tr.state;
      }
    }
  };

  function out(pn) {
    var c = A.ctx;
    if (c.createStereoPanner) { var s = c.createStereoPanner(); s.pan.value = pn || 0; s.connect(master); return s; }
    return master;
  }

  /* カタッ（逆走止めの爪がはねる音） */
  function clack(vol, pn) {
    var c = A.ctx, t = c.currentTime + 0.005, dst = out(pn);
    var s = c.createBufferSource(); s.buffer = noiseBuf;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700 + Math.random() * 500; bp.Q.value = 2.5;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.5 * vol, t + 0.002); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(bp); bp.connect(gn); gn.connect(dst); s.start(t, Math.random() * 1.5); s.stop(t + 0.07);
    var o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.05);
    var og = c.createGain(); og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.3 * vol, t + 0.003); og.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.connect(og); og.connect(dst); o.start(t); o.stop(t + 0.09);
  }

  /* シュー（ブレーキ・空気） */
  function hiss(vol, pn, dur) {
    var c = A.ctx, t = c.currentTime + 0.01, dst = out(pn);
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.16 * vol, t + 0.05); gn.gain.setTargetAtTime(0, t + dur * 0.5, dur * 0.25);
    s.connect(hp); hp.connect(gn); gn.connect(dst); s.start(t, Math.random()); s.stop(t + dur + 0.6);
  }

  /* 発車のベル（ピンポーン、ピンポーン） */
  A.bell = function () {
    if (!A.ctx) return;
    var c = A.ctx, t0 = c.currentTime + 0.05;
    var notes = [[988, 0], [784, 0.38], [988, 0.9], [784, 1.28]];
    notes.forEach(function (n) {
      var t = t0 + n[1];
      [1, 2.01, 3.0].forEach(function (h, i) {
        var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = n[0] * h;
        var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
        gn.gain.linearRampToValueAtTime([0.09, 0.025, 0.012][i], t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0008, t + 1.1);
        o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 1.2);
      });
    });
  };

  /* ぽろん（さわったとき） */
  A.chime = function () {
    if (!A.ctx) return;
    var c = A.ctx, t = c.currentTime + 0.01, base = [523, 659, 784, 1047][Math.floor(Math.random() * 4)];
    [0, 0.07].forEach(function (dt, i) {
      var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = base * (i ? 1.5 : 1);
      var gn = c.createGain(); gn.gain.setValueAtTime(0, t + dt);
      gn.gain.linearRampToValueAtTime(0.06, t + dt + 0.01); gn.gain.exponentialRampToValueAtTime(0.0008, t + dt + 0.6);
      o.connect(gn); gn.connect(master); o.start(t + dt); o.stop(t + dt + 0.7);
    });
  };

  /* 小鳥のさえずり */
  function bird(pn) {
    var c = A.ctx, t = c.currentTime + 0.05, dst = out(pn), n = 3 + Math.floor(Math.random() * 4), f0 = 3200 + Math.random() * 1500;
    var o = c.createOscillator(); o.type = 'sine';
    var gn = c.createGain(); gn.gain.value = 0;
    o.connect(gn); gn.connect(dst);
    for (var i = 0; i < n; i++) {
      var tt = t + i * 0.13;
      o.frequency.setValueAtTime(f0 * 1.15, tt); o.frequency.exponentialRampToValueAtTime(f0 * 0.8, tt + 0.08);
      gn.gain.setValueAtTime(0, tt); gn.gain.linearRampToValueAtTime(0.012, tt + 0.015); gn.gain.linearRampToValueAtTime(0, tt + 0.09);
    }
    o.start(t); o.stop(t + n * 0.13 + 0.1);
  }

  /* ---------- やさしい効果音（どれも短く、小さめ。こわい音は使わない） ---------- */
  var lastT = {};
  function ok(name, gap) {
    if (!A.ctx || A.ctx.state !== 'running') return false;
    var now = A.ctx.currentTime;
    if (lastT[name] !== undefined && now - lastT[name] < (gap || 0.06)) return false;
    lastT[name] = now; return true;
  }
  /* 音をひとつ：f0→f1 へすべる。type はやわらかい sine / triangle だけ */
  function tone(f0, f1, at, dur, vol, type, vib) {
    var c = A.ctx, t = c.currentTime + 0.01 + at;
    var o = c.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.85);
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.2));
    gn.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(gn); gn.connect(master);
    if (vib) {
      var lf = c.createOscillator(); lf.frequency.value = vib[0];
      var lg = c.createGain(); lg.gain.value = vib[1];
      lf.connect(lg); lg.connect(o.frequency); lf.start(t); lf.stop(t + dur + 0.05);
    }
    o.start(t); o.stop(t + dur + 0.05);
  }
  /* やわらかい雑音（ぷしゅー・ぽすっ） */
  function soft(at, dur, vol, type, freq, q) {
    var c = A.ctx, t = c.currentTime + 0.01 + at;
    var s = c.createBufferSource(); s.buffer = noiseBuf;
    var f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
    var gn = c.createGain(); gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(vol, t + Math.min(0.04, dur * 0.3));
    gn.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(gn); gn.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function seq(notes, step, dur, vol, type) {
    for (var i = 0; i < notes.length; i++) if (notes[i]) tone(notes[i], 0, i * step, dur, vol, type);
  }

  /* うしろ向きの発車ベル（ポーン↑ピン） */
  A.backBell = function () {
    if (!ok('bell', 0.5)) return;
    tone(784, 988, 0, 0.9, 0.08); tone(784, 988, 0.4, 0.9, 0.06);
    tone(1568, 1976, 0, 0.6, 0.015);
  };
  /* いまはできないよ（ぽ・ぽ、と低くやさしく） */
  A.nope = function () {
    if (!ok('nope', 0.25)) return;
    tone(392, 370, 0, 0.14, 0.06, 'triangle'); tone(330, 311, 0.13, 0.18, 0.05, 'triangle');
  };
  /* ぐいっと押す（前は上がる、うしろは下がる） */
  A.push = function (a) {
    if (!ok('push', 0.08)) return;
    var back = a < 0, k = Math.min(1, Math.abs(a || 1));
    tone(back ? 520 : 330, back ? 300 : 560, 0, 0.18, 0.05 * k + 0.02, 'triangle');
    soft(0, 0.22, 0.03 * k, 'bandpass', back ? 700 : 1100, 1.2);
  };
  /* チェーンを回す（カチカチカチ） */
  A.crank = function (a) {
    if (!ok('crank', 0.1)) return;
    var rev = a !== undefined && a < 1;
    for (var i = 0; i < 3; i++) tone(rev ? 900 - i * 90 : 700 + i * 110, 0, i * 0.06, 0.05, 0.05, 'triangle');
  };
  /* ぷしゅー（白い湯気） */
  A.puff = function (a) {
    if (!ok('puff', 0.3)) return;
    var k = a === undefined ? 1 : a;
    soft(0, 0.5 + 0.5 * k, 0.06 * k + 0.02, 'lowpass', 1400, 0.5);
    tone(260, 200, 0.05, 0.35, 0.025 * k, 'sine');
  };
  /* ブレーキ（しゅっ） */
  A.brake = function (a) {
    if (!ok('brake', 0.15)) return;
    soft(0, 0.35 + 0.25 * (a || 0.6), 0.05 * (a || 0.6) + 0.02, 'highpass', 2600, 0.6);
  };
  /* なおった（きらきら上がる） */
  A.fixed = function () {
    if (!ok('fixed', 0.4)) return;
    seq([523, 659, 784, 1047, 1319], 0.08, 0.45, 0.06);
    tone(2093, 0, 0.42, 0.6, 0.02);
  };
  /* コン（モーターをたたく） */
  A.knock = function () {
    if (!ok('knock', 0.05)) return;
    tone(620, 420, 0, 0.12, 0.09, 'triangle'); soft(0, 0.06, 0.05, 'bandpass', 1800, 3);
  };
  /* あれれ（ゆれながら下がる） */
  A.oops = function () {
    if (!ok('oops', 0.6)) return;
    tone(660, 520, 0, 0.3, 0.06, 'sine', [9, 12]); tone(560, 420, 0.3, 0.42, 0.055, 'sine', [7, 10]);
  };
  /* やったー（上がる） */
  A.yay = function () {
    if (!ok('yay', 0.4)) return;
    tone(523, 784, 0, 0.25, 0.06); tone(659, 1047, 0.2, 0.4, 0.06);
  };
  /* ぽよん（やわらかくぶつかる） */
  A.boing = function (a) {
    if (!ok('boing', 0.25)) return;
    var k = a || 0.6;
    tone(180, 360, 0, 0.42, 0.09 * k + 0.02, 'sine', [14, 30]);
    tone(360, 270, 0.12, 0.3, 0.04 * k, 'sine');
  };
  /* 景色の小鳥 */
  A.birds = function () {
    if (!ok('birds', 1)) return;
    bird(-0.4); setTimeout(function () { if (A.ctx) bird(0.3); }, 380); setTimeout(function () { if (A.ctx) bird(0); }, 900);
  };
  /* だいせいこう（ファンファーレ） */
  A.fanfare = function () {
    if (!ok('fanfare', 1)) return;
    seq([523, 659, 784, 0, 784, 1047], 0.13, 0.32, 0.07, 'triangle');
    [523, 659, 784, 1047].forEach(function (f) { tone(f, 0, 0.82, 1.3, 0.035, 'triangle'); });
    tone(2093, 0, 0.82, 1.0, 0.015);
  };
  /* ふつう（にこにこの3音） */
  A.happy = function () {
    if (!ok('happy', 1)) return;
    seq([784, 880, 1047], 0.14, 0.36, 0.06);
  };
  /* のんびり（ふわぁ…とゆっくり下がる） */
  A.sleepy = function () {
    if (!ok('sleepy', 1)) return;
    tone(440, 330, 0, 0.9, 0.05, 'sine', [4, 6]); tone(392, 262, 0.75, 1.2, 0.045, 'sine', [3, 5]);
  };
  /* ぽん */
  A.pop = function (a) {
    if (!ok('pop', 0.05)) return;
    var k = a === undefined ? 1 : a;
    tone(520, 880, 0, 0.12, 0.06 * k + 0.01, 'sine');
  };
  /* カチッ（ベルトをしめる） */
  A.click = function (a) {
    if (!ok('click', 0.05)) return;
    var k = a === undefined ? 1 : a;
    tone(1800, 1500, 0, 0.04, 0.05 * k, 'triangle'); tone(2400, 0, 0.05, 0.05, 0.035 * k, 'triangle');
  };
  /* ん？（さがしにいく） */
  A.hmm = function () {
    if (!ok('hmm', 0.4)) return;
    tone(440, 440, 0, 0.16, 0.05, 'triangle'); tone(440, 620, 0.17, 0.28, 0.05, 'triangle');
  };
  /* ひゅ〜（荷物が落ちる。やさしく） */
  A.whee = function () {
    if (!ok('whee', 0.15)) return;
    tone(1100, 520, 0, 0.6, 0.04, 'sine', [6, 18]);
  };
  /* ふわ〜（風船がとんでいく） */
  A.floaty = function () {
    if (!ok('floaty', 0.3)) return;
    tone(520, 880, 0, 1.2, 0.04, 'sine', [5, 14]);
  };
  /* ぽすっ（地面に落ちる） */
  A.thud = function (a) {
    if (!ok('thud', 0.08)) return;
    var k = a === undefined ? 0.6 : a;
    soft(0, 0.12, 0.06 * k + 0.01, 'lowpass', 420, 0.6); tone(170, 110, 0, 0.12, 0.05 * k, 'sine');
  };
  /* ぴょこっ（拾った） */
  A.pickup = function () {
    if (!ok('pickup', 0.08)) return;
    tone(660, 0, 0, 0.12, 0.06); tone(990, 0, 0.08, 0.2, 0.06);
  };
  /* ぜんぶ見つけた */
  A.found = function () {
    if (!ok('found', 1)) return;
    seq([659, 784, 1047, 784, 1319], 0.1, 0.4, 0.06);
  };
  /* 谷のタイヤが送り出す（ひゅいーん、と上がる） */
  A.launch = function (a) {
    if (!ok('launch', 0.8)) return;
    var k = a || 0.5;
    tone(220, 660 + 440 * k, 0, 0.9 + 0.6 * k, 0.05, 'triangle');
    soft(0, 0.8 + 0.6 * k, 0.03 * k + 0.01, 'bandpass', 900, 0.8);
  };
  /* スタンプ（きらりん） */
  A.stamp = function () {
    if (!ok('stamp', 0.2)) return;
    seq([1319, 1568, 2093], 0.07, 0.5, 0.035);
  };
})(window);
