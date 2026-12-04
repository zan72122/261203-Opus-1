/* 新幹線 — 音（WebAudio で合成。音声ファイルは使わない）
   まわりの音（風・遠くの町・鳥／夕方は虫）、接近のチャイム、レールの音、通過の轟音（ドップラー）、警笛、風圧。 */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, cam = SK.cam, S = SK.sky;
  var A = SK.audio = { ctx: null };
  var C, master, comp, noiseBuf, paused = false;
  var amb, ambF, city, hiss, hissF, hissP, roar, roarF, roarP, thump, thumpF, whine, whineG, whineF, whineP, bird = 2, bug, bugAM;

  A.unlock = function () {
    try {
      if (!A.ctx) {
        var AC = g.AudioContext || g.webkitAudioContext; if (!AC) return;
        A.ctx = C = new AC(); setup();
      }
      if (A.ctx.state === 'suspended' && !paused) A.ctx.resume();
    } catch (e) { /* 音が出せなくても遊べる */ }
  };
  A.pause = function (p) {
    paused = p; if (!A.ctx) return;
    try { if (p) A.ctx.suspend(); else A.ctx.resume(); } catch (e) { }
  };

  function noiseSrc(rate) {
    var s = C.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate || 1; s.start(); return s;
  }
  function panner(p) {
    if (C.createStereoPanner) { var s = C.createStereoPanner(); s.pan.value = p || 0; return s; }
    var gN = C.createGain(); gN.pan = { setTargetAtTime: function () { }, value: 0 }; return gN;
  }
  function setup() {
    comp = C.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.25;
    master = C.createGain(); master.gain.value = 0.85;
    master.connect(comp); comp.connect(C.destination);
    var n = C.sampleRate * 2, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0);
    /* ピンクっぽいノイズ */
    var b0 = 0, b1 = 0, b2 = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
    noiseBuf = b;
    /* 風（やわらかい低い音） */
    ambF = C.createBiquadFilter(); ambF.type = 'lowpass'; ambF.frequency.value = 500;
    amb = C.createGain(); amb.gain.value = 0;
    noiseSrc(0.6).connect(ambF); ambF.connect(amb); amb.connect(master);
    /* 遠くの町のざわめき */
    var cf = C.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 260; cf.Q.value = 0.6;
    city = C.createGain(); city.gain.value = 0;
    noiseSrc(0.8).connect(cf); cf.connect(city); city.connect(master);
    /* レールの鳴る音（高いシャー） */
    hissF = C.createBiquadFilter(); hissF.type = 'bandpass'; hissF.frequency.value = 3200; hissF.Q.value = 0.9;
    hiss = C.createGain(); hiss.gain.value = 0; hissP = panner(0);
    noiseSrc(1).connect(hissF); hissF.connect(hiss); hiss.connect(hissP); hissP.connect(master);
    /* 通過のごう音 */
    roarF = C.createBiquadFilter(); roarF.type = 'lowpass'; roarF.frequency.value = 900; roarF.Q.value = 0.3;
    roar = C.createGain(); roar.gain.value = 0; roarP = panner(0);
    noiseSrc(0.9).connect(roarF); roarF.connect(roar); roar.connect(roarP); roarP.connect(master);
    /* 台車が通るときのドドン */
    thumpF = C.createBiquadFilter(); thumpF.type = 'lowpass'; thumpF.frequency.value = 180;
    thump = C.createGain(); thump.gain.value = 0;
    noiseSrc(0.7).connect(thumpF); thumpF.connect(thump); thump.connect(roarP);
    /* モーターのうなり（ドップラーで音の高さが下がる） */
    whine = C.createOscillator(); whine.type = 'sawtooth'; whine.frequency.value = 620;
    var w2 = C.createOscillator(); w2.type = 'sawtooth'; w2.frequency.value = 931;
    whineF = C.createBiquadFilter(); whineF.type = 'bandpass'; whineF.frequency.value = 800; whineF.Q.value = 2;
    whineG = C.createGain(); whineG.gain.value = 0; whineP = panner(0);
    var w2g = C.createGain(); w2g.gain.value = 0.5;
    whine.connect(whineF); w2.connect(w2g); w2g.connect(whineF); whineF.connect(whineG); whineG.connect(whineP); whineP.connect(master);
    whine.start(); w2.start();
    A._w2 = w2;
    /* 夕方の虫（リーン…） */
    bug = C.createGain(); bug.gain.value = 0;
    var bo = C.createOscillator(); bo.type = 'sine'; bo.frequency.value = 4100;
    bugAM = C.createGain(); bugAM.gain.value = 0;
    var lfo = C.createOscillator(); lfo.frequency.value = 38; var lg = C.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg); lg.connect(bugAM.gain);
    bo.connect(bugAM); bugAM.connect(bug); bug.connect(master); bo.start(); lfo.start();
  }

  /* ---------- 一回だけの音 ---------- */
  function bell(f, t, a, dur) {
    var o = C.createOscillator(), o2 = C.createOscillator(), gg = C.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.76;
    var g2 = C.createGain(); g2.gain.value = 0.18;
    o.connect(gg); o2.connect(g2); g2.connect(gg); gg.connect(master);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(a, t + 0.012);
    gg.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function chime() {
    /* オリジナルの短いチャイム（ホームの接近の合図） */
    var t = C.currentTime + 0.05, N = [1046.5, 880, 698.5, 880, 1046.5, 1318.5];
    var T = [0, 0.28, 0.56, 0.84, 1.12, 1.4];
    for (var i = 0; i < N.length; i++) bell(N[i], t + T[i], i === N.length - 1 ? 0.11 : 0.09, i === N.length - 1 ? 2.2 : 1.1);
  }
  var hornF = 1;
  function horn(dur) {
    /* 警笛「ファーン」（2つの音の和音） */
    var t = C.currentTime + 0.02;
    var gg = C.createGain(), f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.11 * A.hornLevel, t + 0.06);
    gg.gain.setValueAtTime(0.11 * A.hornLevel, t + dur - 0.15); gg.gain.linearRampToValueAtTime(0, t + dur);
    var fs = [349.2, 440, 523.3];
    for (var i = 0; i < fs.length; i++) {
      var o = C.createOscillator(); o.type = i === 1 ? 'sawtooth' : 'square';
      o.frequency.value = fs[i] * hornF;
      var og = C.createGain(); og.gain.value = i === 1 ? 0.5 : 0.25;
      o.connect(og); og.connect(f); o.start(t); o.stop(t + dur + 0.05);
      A._horn = A._horn || []; A._horn.push(o);
      if (A._horn.length > 9) A._horn.shift();
    }
    f.connect(gg); gg.connect(whineP);
  }
  A.hornLevel = 0.5;
  function boom(a) {
    var t = C.currentTime + 0.01;
    var s = C.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.5;
    var f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(90, t + 0.6);
    var gg = C.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(a, t + 0.03); gg.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    s.connect(f); f.connect(gg); gg.connect(master); s.start(t); s.stop(t + 1.2);
  }
  function gust(a, dur) {
    var t = C.currentTime + 0.01;
    var s = C.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 1;
    var f = C.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(300, t + dur);
    var gg = C.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(a, t + 0.25); gg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(gg); gg.connect(master); s.start(t); s.stop(t + dur + 0.1);
  }
  function chirp(t, f0, pan) {
    var o = C.createOscillator(), gg = C.createGain(), p = panner(pan);
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.45, t + 0.05); o.frequency.exponentialRampToValueAtTime(f0 * 0.9, t + 0.11);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.018, t + 0.01); gg.gain.exponentialRampToValueAtTime(0.0005, t + 0.13);
    o.connect(gg); gg.connect(p); p.connect(master); o.start(t); o.stop(t + 0.15);
  }

  /* ---------- 運転・イタズラの音（どれも小さめ・やわらかく。こわい音は使わない） ---------- */
  function tone(f0, f1, t, a, dur, type, dest) {
    var o = C.createOscillator(), gg = C.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.9);
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(a, t + Math.min(0.02, dur * 0.2));
    gg.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    o.connect(gg); gg.connect(dest || master); o.start(t); o.stop(t + dur + 0.05);
  }
  function nz(t, a, dur, type, f, q, rate, f1) {
    var sN = C.createBufferSource(); sN.buffer = noiseBuf; sN.playbackRate.value = rate || 1;
    var fl = C.createBiquadFilter(); fl.type = type || 'bandpass'; fl.frequency.setValueAtTime(f, t); if (q) fl.Q.value = q;
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var gg = C.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(a, t + Math.min(0.015, dur * 0.3));
    gg.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    sN.connect(fl); fl.connect(gg); gg.connect(master); sN.start(t, Math.random() * 1.5); sN.stop(t + dur + 0.05);
  }
  function notes(list, t, a, step, dur) {
    for (var i = 0; i < list.length; i++) if (list[i]) bell(list[i], t + i * step, a, dur || 0.6);
  }
  function crackle(t, n, a) {
    for (var i = 0; i < n; i++) nz(t + Math.random() * 0.25 * Math.sqrt(n), a * (0.5 + Math.random() * 0.5), 0.025 + Math.random() * 0.03, 'highpass', 2500 + Math.random() * 2500, 0.7, 1.3);
  }
  function blip(t, f, a) { tone(f, f * 2.2, t, a, 0.09, 'sine'); }
  var lastEv = {};
  A.event = function (name, data) {
    if (!C || C.state !== 'running') return;
    var t = C.currentTime + 0.02, i;
    /* 同じ音が続けて鳴りすぎないように */
    if (lastEv[name] && t - lastEv[name] < 0.06) return;
    lastEv[name] = t;
    try {
      switch (name) {
        case 'chime': chime(); break;
        case 'horn': horn(1.1); break;
        case 'nose': boom(0.32); gust(0.16, 1.6); break;
        case 'tail': gust(0.26, 2.6); break;
        /* 自分の列車の警笛・メロディ */
        case 'horn2': { var hf = hornF, hl = A.hornLevel; hornF = 1; A.hornLevel = 0.62; horn(0.8); hornF = hf; A.hornLevel = hl; break; }
        case 'melody': notes([784, 988, 1175, 988, 1319, 0, 1175, 1568], t, 0.075, 0.16, 0.7); break;
        /* うごけない：ブッブー（ひくく、短く） */
        case 'buzz': tone(196, 190, t, 0.05, 0.12, 'triangle'); tone(196, 175, t + 0.17, 0.05, 0.16, 'triangle'); break;
        case 'click': nz(t, 0.08, 0.03, 'highpass', 3000, 0.5, 1); tone(1600, 1200, t, 0.02, 0.04); break;
        case 'pantoUp': tone(330, 660, t, 0.04, 0.35, 'triangle'); crackle(t + 0.3, 3, 0.05); break;
        case 'pantoDown': tone(560, 280, t, 0.04, 0.32, 'triangle'); break;
        /* パンタの火花：パチパチ（小さく） */
        case 'spark': crackle(t, data && data.big ? 12 : 4, data && data.big ? 0.07 : 0.05); if (data && data.big) notes([1568, 2093, 2637], t + 0.1, 0.03, 0.08, 0.4); break;
        /* ブレーカー：ポコン、モーターがしずかになる */
        case 'breaker': tone(520, 300, t, 0.06, 0.18, 'sine'); tone(390, 196, t + 0.12, 0.05, 0.5, 'sine'); crackle(t, 5, 0.05); break;
        /* 洗車機 */
        case 'washOn': notes([880, 1175], t, 0.06, 0.12, 0.35); break;
        case 'washIn': nz(t, 0.09, 0.9, 'bandpass', 1400, 0.8, 1, 500); break;
        case 'washOut': {
          var r = data && data.res;
          if (r === 'shiny' || r === 'double') notes([1319, 1568, 1976, 2637], t, 0.06, 0.09, 0.8);
          else if (r === 'foam' || r === 'bubbles') { for (i = 0; i < 6; i++) blip(t + i * 0.09, 380 + Math.random() * 300, 0.05); }
          else notes([1047, 1319], t, 0.05, 0.12, 0.5);
          break;
        }
        case 'bubbles': for (i = 0; i < 10; i++) blip(t + i * 0.07 + Math.random() * 0.04, 300 + Math.random() * 500, 0.045); break;
        /* 止まるときのガックン・車止めのトン（ひくく、やわらかく） */
        case 'jolt': tone(110, 70, t, 0.12, 0.25, 'sine'); nz(t, 0.06, 0.18, 'lowpass', 400, 0.5, 0.6); break;
        case 'bump': tone(130, 80, t, 0.1, 0.22, 'sine'); notes([659], t + 0.12, 0.04, 0.1, 0.4); break;
        /* ATC：ピンポン → ブレーキ */
        case 'atc': notes([1319, 1047], t, 0.05, 0.22, 0.6); break;
        case 'perfect': notes([1047, 1319, 1568, 2093, 1568, 2093], t, 0.07, 0.11, 0.9); break;
        case 'arrive': notes([1047, 1319], t, 0.05, 0.14, 0.6); break;
        /* 行き過ぎ「あれれ？」・足りない「もうちょっと」 */
        case 'oops': tone(660, 620, t, 0.05, 0.16, 'triangle'); tone(560, 440, t + 0.2, 0.05, 0.32, 'triangle'); break;
        case 'oops2': tone(440, 470, t, 0.05, 0.14, 'triangle'); tone(523, 660, t + 0.18, 0.05, 0.25, 'triangle'); break;
        case 'doorOpen': nz(t, 0.08, 0.7, 'bandpass', 2200, 0.6, 1, 900); notes([1319, 1047], t + 0.5, 0.045, 0.2, 0.6); break;
        case 'wiper': nz(t, 0.04, 0.25, 'bandpass', 1800, 1.2, 1); break;
        case 'wipe': nz(t, 0.06, 0.22, 'bandpass', 1200, 1.4, 1.2, 2400); break;
        case 'clink': bell(2349, t, 0.05, 0.35); bell(3136, t + 0.04, 0.025, 0.25); break;
        case 'splash': nz(t, 0.08, 0.25, 'bandpass', 900, 1.1, 1, 400); blip(t + 0.05, 420, 0.04); blip(t + 0.12, 560, 0.03); break;
        case 'jingle': notes([2093, 2637, 2349], t, 0.03, 0.05, 0.3); break;
        case 'whoosh': nz(t, 0.05, 0.6, 'bandpass', 600, 0.7, 1, 1600); break;
        case 'chime2': notes([784, 1047, 1319], t, 0.06, 0.13, 0.7); break;
        /* 発車の合図（ホーム）：やさしいメロディ */
        case 'bell': notes([1047, 1175, 1319, 1568, 1319, 1568, 2093], t, 0.05, 0.15, 0.6); break;
        case 'depart': gust(0.1, 2.2); break;
        case 'sticker': tone(880, 1760, t, 0.05, 0.14, 'sine'); bell(1760, t + 0.1, 0.035, 0.5); break;
        /* 夜の終わり方 */
        case 'ending': {
          var k = data && data.kind, sc = k === 'end_perfect' ? [523, 659, 784, 1047, 784, 1047, 1319] : k === 'end_bubble' ? [659, 784, 988, 784, 659, 523] : k === 'end_sway' ? [523, 494, 440, 392, 440, 523] : [659, 784, 880, 1047, 880, 784];
          notes(sc, t + 0.2, 0.05, 0.32, 1.4); break;
        }
        case 'firework': tone(300, 900, t, 0.025, 0.35, 'sine'); crackle(t + 0.4, 8, 0.04); notes([1568 + Math.random() * 400], t + 0.38, 0.03, 0.1, 0.6); break;
        case 'twinkle': notes([2093 + Math.random() * 300, 2637 + Math.random() * 300], t, 0.025, 0.09, 0.5); break;
        case 'morning': notes([523, 659, 784, 1047], t + 0.3, 0.05, 0.25, 1.4); for (i = 0; i < 4; i++) chirp(t + 1.4 + i * 0.16, 3000, 0.3); break;
      }
    } catch (e) { if (SK.debugAudio) console.error('audio', e && e.message); }
  };

  /* ---------- 運転台：モーター・走る音・ブレーキ・つなぎ目・洗車機・雨（毎フレーム） ---------- */
  var cb = null, jointS = 0;
  function cabSetup() {
    cb = {};
    cb.mot = C.createOscillator(); cb.mot.type = 'sawtooth';
    cb.mot2 = C.createOscillator(); cb.mot2.type = 'triangle';
    cb.motF = C.createBiquadFilter(); cb.motF.type = 'lowpass'; cb.motF.frequency.value = 900; cb.motF.Q.value = 0.7;
    cb.motG = C.createGain(); cb.motG.gain.value = 0;
    var m2g = C.createGain(); m2g.gain.value = 0.6;
    cb.mot.connect(cb.motF); cb.mot2.connect(m2g); m2g.connect(cb.motF); cb.motF.connect(cb.motG); cb.motG.connect(master);
    cb.mot.start(); cb.mot2.start();
    function nl(type, f, q, rate) {
      var fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      var gg = C.createGain(); gg.gain.value = 0; noiseSrc(rate).connect(fl); fl.connect(gg); gg.connect(master); return [gg, fl];
    }
    var a = nl('lowpass', 300, 0.4, 0.7); cb.roll = a[0]; cb.rollF = a[1];
    a = nl('bandpass', 1200, 0.5, 1); cb.wind = a[0]; cb.windF = a[1];
    a = nl('bandpass', 3800, 1.4, 1.1); cb.brk = a[0];
    a = nl('bandpass', 420, 1.2, 0.8); cb.wash = a[0]; cb.washF = a[1];
    a = nl('highpass', 5000, 0.4, 1.2); cb.rain = a[0];
  }
  A.updateCab = function (dt, st) {
    if (!C || C.state !== 'running') return;
    var now = C.currentTime;
    try {
      if (!st) {
        if (cb) { cb.motG.gain.setTargetAtTime(0, now, 0.2); cb.roll.gain.setTargetAtTime(0, now, 0.3); cb.wind.gain.setTargetAtTime(0, now, 0.3); cb.brk.gain.setTargetAtTime(0, now, 0.1); cb.wash.gain.setTargetAtTime(0, now, 0.3); cb.rain.gain.setTargetAtTime(0, now, 0.4); }
        return;
      }
      if (!cb) cabSetup();
      var v = Math.abs(st.v), vk = U.sat(v / 75), pw = Math.max(0, st.lever), bk = Math.max(0, -st.lever) + (st.atc ? 0.6 : 0);
      var on = st.pantoA > 0.95 && !st.breaker;
      /* モーター：速さで音が上がる（力行中は大きく） */
      var f = 160 + v * 16 + (v > 25 ? -150 : 0) + (v > 50 ? -170 : 0);
      cb.mot.frequency.setTargetAtTime(f, now, 0.08); cb.mot2.frequency.setTargetAtTime(f * 1.5, now, 0.08);
      cb.motG.gain.setTargetAtTime(on ? (0.012 + 0.03 * pw) * U.sat(v / 3 + pw * 0.5) * (1 - 0.4 * vk) : 0, now, 0.1);
      cb.roll.gain.setTargetAtTime(0.11 * Math.sqrt(vk), now, 0.2);
      cb.rollF.frequency.setTargetAtTime(200 + 500 * vk, now, 0.3);
      cb.wind.gain.setTargetAtTime(0.06 * vk * vk, now, 0.3);
      cb.brk.gain.setTargetAtTime(0.025 * U.sat(bk) * U.sat(v / 4), now, 0.08);
      cb.wash.gain.setTargetAtTime(st.wash.inside && SK.route.wash.on ? 0.07 : 0, now, 0.15);
      cb.washF.frequency.setTargetAtTime(380 + 120 * Math.sin(st.t * 9), now, 0.03);
      cb.rain.gain.setTargetAtTime(st.rain ? 0.025 : 0, now, 0.5);
      /* レールのつなぎ目：タタン…タタン（ゆっくりなときだけ。速いと気にならない） */
      jointS += v * dt;
      if (jointS > 25) {
        jointS -= 25;
        if (v > 1.5 && v < 40) {
          var a = 0.05 * U.sat(v / 10) * (1 - v / 40);
          nz(now + 0.01, a, 0.07, 'lowpass', 500, 0.6, 0.8);
          nz(now + 0.01 + 2.5 / v, a, 0.07, 'lowpass', 500, 0.6, 0.8);
        }
      }
    } catch (e) { if (SK.debugAudio) console.error('audio', e && e.message); }
  };

  /* ---------- 毎フレーム：列車との距離で音を変える ---------- */
  var prevD = 0;
  A.update = function (dt, G) {
    if (!C || C.state !== 'running') return;
    var now = C.currentTime, p = S.pal, tr = G.train;
    try {
      amb.gain.setTargetAtTime(0.05 + 0.02 * Math.sin(G.t * 0.3), now, 0.6);
      city.gain.setTargetAtTime(0.03 * (1 - 0.4 * p.night), now, 1);
      /* 鳥（昼）と虫（夕方から） */
      bird -= dt;
      if (bird < 0 && p.tod < 0.8) {
        bird = 2 + Math.random() * 5;
        var f0 = 2600 + Math.random() * 1800, pn = Math.random() * 1.6 - 0.8, n = 2 + (Math.random() * 3 | 0);
        for (var i = 0; i < n; i++) chirp(now + 0.05 + i * 0.16, f0 * (1 + (Math.random() - 0.5) * 0.1), pn);
      }
      var bv = 0.012 * U.sstep(0.9, 1.4, p.tod) * (0.6 + 0.4 * Math.sin(G.t * 0.7));
      bug.gain.setTargetAtTime(bv, now, 0.8);

      if (!tr) {
        hiss.gain.setTargetAtTime(0, now, 0.4); roar.gain.setTargetAtTime(0, now, 0.4); thump.gain.setTargetAtTime(0, now, 0.3); whineG.gain.setTargetAtTime(0, now, 0.4);
        return;
      }
      /* 列車でいちばん近い点 */
      var zN = tr.z, zT = tr.z + (tr.len || SK.train.LEN);
      var zc = U.clamp(cam.z, zN, zT), dx = tr.x - cam.x, dz = zc - cam.z;
      var dn = Math.sqrt(dx * dx + dz * dz + 1.2);
      var vk = U.sat(tr.v / 79);
      /* 向き（左右） */
      var az = Math.atan2(dx, dz) - cam.yaw, pan = U.clamp(Math.sin(az) * 0.8, -0.9, 0.9);
      if (hissP.pan) hissP.pan.setTargetAtTime(pan, now, 0.05);
      if (roarP.pan) roarP.pan.setTargetAtTime(pan, now, 0.05);
      if (whineP.pan) whineP.pan.setTargetAtTime(pan, now, 0.05);
      var near = 1 / (1 + Math.pow(dn / 14, 2)), mf = G.muffle || 1;
      vk *= mf;
      var farv = Math.exp(-dn / 700);
      hiss.gain.setTargetAtTime(vk * (0.05 * farv + 0.12 * near), now, 0.08);
      hissF.frequency.setTargetAtTime(2600 + 1600 * near, now, 0.1);
      roar.gain.setTargetAtTime(vk * (0.02 * farv + 0.55 * near), now, 0.05);
      roarF.frequency.setTargetAtTime(500 + 1600 * near, now, 0.08);
      /* 台車（車両の両端）が前を通るときのドドン */
      var th = 0;
      if (dn < 30 && vk > 0.3) {
        var rel = cam.z - zN;
        for (var k = 0; k < (tr.ncar || SK.train.NCAR); k++) {
          var sp = SK.train.carSpan(k, tr.ncar);
          var b1 = Math.abs(rel - (sp[0] + 3.6)), b2 = Math.abs(rel - (sp[1] - 3.6));
          th += Math.exp(-b1 * b1 / 1.8) + Math.exp(-b2 * b2 / 1.8);
        }
      }
      thump.gain.setTargetAtTime(0.5 * Math.min(1.2, th) * near * vk, now, 0.012);
      /* ドップラー：近づくと高く、離れると低く */
      var dN = Math.sqrt(dx * dx + (zN - cam.z) * (zN - cam.z)), vr = (dN - prevD) / Math.max(1e-3, dt);
      prevD = dN;
      var src = U.clamp(-vr, -90, 90), fac = 343 / (343 - src * 0.95);
      var dW = Math.sqrt(dx * dx + Math.pow(zN + 30 - cam.z, 2));
      whine.frequency.setTargetAtTime(560 * fac, now, 0.05);
      A._w2.frequency.setTargetAtTime(842 * fac, now, 0.05);
      hornF = fac;
      whineG.gain.setTargetAtTime(vk * 0.035 / (1 + Math.pow(dW / 40, 2)) + vk * 0.006 * farv, now, 0.06);
      A.hornLevel = U.clamp(1.4 / (1 + dN / 250), 0.15, 1);
    } catch (e) { if (SK.debugAudio) console.error('audio', e && e.message); }
  };
})(window);
