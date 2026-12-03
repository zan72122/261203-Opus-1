/* 風車 — 音（WebAudio で合成。外部の音声ファイルは使わない）
   風のざわめき・羽根が塔の前を通るときの「ゴォー、ゴォー」という周期的な音・なぞった音・夕方の虫の声。音量はひかえめ。 */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U;
  var A = WF.audio = { ctx: null };
  var master, noiseBuf, wind, windF, swish, swishF, cric, cricAM, paused = false;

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
    master = c.createGain(); master.gain.value = 0.9; master.connect(c.destination);
    var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    /* やわらかいノイズ（少しだけ低めに） */
    var last = 0;
    for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last * 1.6; }
    noiseBuf = b;
    /* 風 */
    var ws = c.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
    windF = c.createBiquadFilter(); windF.type = 'lowpass'; windF.frequency.value = 300; windF.Q.value = 0.7;
    wind = c.createGain(); wind.gain.value = 0;
    ws.connect(windF); windF.connect(wind); wind.connect(master); ws.start();
    /* 羽根の音（帯域をしぼったノイズの音量を、羽根の位置に合わせて上げ下げ） */
    var ss = c.createBufferSource(); ss.buffer = noiseBuf; ss.loop = true; ss.playbackRate.value = 0.9;
    swishF = c.createBiquadFilter(); swishF.type = 'bandpass'; swishF.frequency.value = 420; swishF.Q.value = 0.9;
    swish = c.createGain(); swish.gain.value = 0;
    ss.connect(swishF); swishF.connect(swish); swish.connect(master); ss.start();
    /* 夕方の虫（コオロギ）：高い音を細かく区切る */
    var co = c.createOscillator(); co.type = 'sine'; co.frequency.value = 4400;
    cricAM = c.createGain(); cricAM.gain.value = 0;
    var lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 28;
    var lg = c.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg); lg.connect(cricAM.gain); lfo.start();
    cric = c.createGain(); cric.gain.value = 0;
    co.connect(cricAM); cricAM.connect(cric); cric.connect(master); co.start();
  }

  /* なぞったときの「ひゅう」 */
  var lastWhoosh = 0;
  A.whoosh = function (strength, pan) {
    if (!A.ctx || A.ctx.state !== 'running') return;
    var c = A.ctx, now = c.currentTime;
    if (now - lastWhoosh < 0.12) return;
    lastWhoosh = now;
    var s = c.createBufferSource(); s.buffer = noiseBuf;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(500, now); f.frequency.exponentialRampToValueAtTime(1300 + 900 * strength, now + 0.25); f.frequency.exponentialRampToValueAtTime(400, now + 0.9);
    var gg = c.createGain(); gg.gain.setValueAtTime(0.0001, now);
    gg.gain.exponentialRampToValueAtTime(0.06 + 0.1 * strength, now + 0.12); gg.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
    s.connect(f); f.connect(gg);
    var out = gg;
    if (c.createStereoPanner) { var sp = c.createStereoPanner(); sp.pan.value = U.clamp(pan, -0.8, 0.8); gg.connect(sp); out = sp; }
    out.connect(master);
    s.start(now, Math.random() * 1.5); s.stop(now + 1.1);
  };

  /* 強い風が来る音（低いところから、ごおーっと） */
  A.front = function () {
    if (!A.ctx || A.ctx.state !== 'running') return;
    var c = A.ctx, now = c.currentTime;
    var s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.0;
    f.frequency.setValueAtTime(200, now); f.frequency.exponentialRampToValueAtTime(1400, now + 1.6); f.frequency.exponentialRampToValueAtTime(500, now + 4.5);
    var gg = c.createGain(); gg.gain.setValueAtTime(0.0001, now);
    gg.gain.exponentialRampToValueAtTime(0.22, now + 1.4); gg.gain.exponentialRampToValueAtTime(0.0001, now + 5);
    s.connect(f); f.connect(gg); gg.connect(master);
    s.start(now); s.stop(now + 5.1);
  };

  /* ---------- 操作の音（どれもやさしく、小さめ） ---------- */
  function ok() { return A.ctx && A.ctx.state === 'running'; }
  function tone(type, f0, f1, dur, vol, when, pan) {
    var c = A.ctx, now = c.currentTime + (when || 0);
    var o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, now);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, now + dur * 0.8);
    var gg = c.createGain(); gg.gain.setValueAtTime(0.0001, now);
    gg.gain.exponentialRampToValueAtTime(vol, now + Math.min(0.02, dur * 0.2)); gg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(gg);
    var out = gg;
    if (pan && c.createStereoPanner) { var sp = c.createStereoPanner(); sp.pan.value = U.clamp(pan, -0.8, 0.8); gg.connect(sp); out = sp; }
    out.connect(master); o.start(now); o.stop(now + dur + 0.05);
  }
  function noise(f0, f1, q, dur, vol, type, when, pan) {
    var c = A.ctx, now = c.currentTime + (when || 0);
    var s = c.createBufferSource(); s.buffer = noiseBuf;
    var f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, now); f.frequency.exponentialRampToValueAtTime(f1, now + dur);
    var gg = c.createGain(); gg.gain.setValueAtTime(0.0001, now);
    gg.gain.exponentialRampToValueAtTime(vol, now + Math.min(0.06, dur * 0.25)); gg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    s.connect(f); f.connect(gg);
    var out = gg;
    if (pan && c.createStereoPanner) { var sp = c.createStereoPanner(); sp.pan.value = U.clamp(pan, -0.8, 0.8); gg.connect(sp); out = sp; }
    out.connect(master); s.start(now, Math.random() * 1.2); s.stop(now + dur + 0.05);
  }
  /* 足もとをトントン（n 回目ほど高く：ド・ミ・ソ） */
  A.tonk = function (n, pan) { if (!ok()) return; var f = [523, 659, 784, 1047][U.clamp(n | 0, 0, 3)]; tone('triangle', f, f, 0.22, 0.12, 0, pan); tone('sine', f * 2, f * 2, 0.12, 0.03, 0, pan); };
  /* 手でおす「ごとん」 */
  A.thud = function (pan) { if (!ok()) return; tone('triangle', 150, 90, 0.2, 0.09, 0, pan); };
  /* 安全ブレーキ：カチッ＋ぷしゅー */
  A.trip = function (pan) { if (!ok()) return; tone('square', 1800, 1700, 0.04, 0.025, 0, pan); noise(1800, 500, 0.8, 1.1, 0.07, 'bandpass', 0.05, pan); tone('sine', 520, 260, 0.5, 0.05, 0.02, pan); };
  /* 熱いうちにさわった「ぷすっ」 */
  A.pss = function (pan) { if (!ok()) return; noise(900, 400, 1.2, 0.35, 0.05, 'bandpass', 0, pan); };
  /* ふたが外れる「ぽーん」→ ころころ */
  A.pop = function (pan) { if (!ok()) return; tone('sine', 380, 900, 0.18, 0.09, 0, pan); tone('triangle', 700, 500, 0.08, 0.04, 0.6, pan); tone('triangle', 650, 480, 0.07, 0.03, 0.85, pan); };
  /* 直った「ピロリン」 */
  A.fixed = function (pan) { if (!ok()) return; [784, 988, 1319].forEach(function (f, i) { tone('sine', f, f, 0.3, 0.07, i * 0.09, pan); }); };
  /* 非常停止ボタン「ピッ」 */
  A.beep = function (pan) { if (!ok()) return; tone('square', 1320, 1320, 0.09, 0.03, 0, pan); tone('sine', 400, 200, 0.7, 0.04, 0.08, pan); };
  /* ぶるん（止めて放す） */
  A.boing = function (pan) { if (!ok()) return; tone('sine', 160, 520, 0.35, 0.1, 0, pan); tone('triangle', 520, 300, 0.25, 0.04, 0.2, pan); };
  /* 電球が灯る「ちりん」 */
  A.ding = function (n) { if (!ok()) return; var f = 1200 + (n % 7) * 110; tone('sine', f, f, 0.5, 0.035); tone('sine', f * 2.01, f * 2.01, 0.25, 0.012); };
  /* 新しい結果を見つけた */
  A.chime = function () { if (!ok()) return; [1047, 1319, 1568, 2093].forEach(function (f, i) { tone('sine', f, f, 0.45, 0.05, i * 0.07); }); };
  /* レバー「がちゃ」 */
  A.click = function (pan) { if (!ok()) return; tone('square', 300, 200, 0.05, 0.03, 0, pan); noise(2500, 1500, 2, 0.06, 0.04, 'bandpass', 0, pan); };
  /* 雲の「ふわっ」 */
  A.fluff = function (pan) { if (!ok()) return; noise(600, 2400, 0.9, 0.7, 0.05, 'bandpass', 0, pan); tone('sine', 1568, 2093, 0.4, 0.025, 0.1, pan); };
  /* 雲をトントン「ぽふ」 */
  A.puffTap = function (pan) { if (!ok()) return; noise(500, 300, 1.5, 0.25, 0.06, 'lowpass', 0, pan); };
  /* 嵐が近づく、遠いゴロゴロ（ひくく、やさしく） */
  A.rumble = function () { if (!ok()) return; noise(90, 160, 0.7, 3.2, 0.12, 'lowpass'); };
  /* 夜の光の花「ぽん」 */
  A.bloom = function (pan) { if (!ok()) return; tone('sine', 300, 600, 0.3, 0.035, 0, pan); noise(3000, 6000, 1, 0.6, 0.012, 'bandpass', 0.15, pan); };
  /* 時間がまきもどる */
  A.rewind = function () { if (!ok()) return; [2093, 1568, 1319, 1047, 784, 659].forEach(function (f, i) { tone('sine', f, f, 0.3, 0.04, i * 0.12); }); };

  /* 続く音：雨・逆回転のモーター・回りすぎの羽根の音 */
  var rainG, humG, humO, whG, whO;
  function setupLoops() {
    var c = A.ctx;
    var rs = c.createBufferSource(); rs.buffer = noiseBuf; rs.loop = true; rs.playbackRate.value = 1.3;
    var rf = c.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2200;
    rainG = c.createGain(); rainG.gain.value = 0; rs.connect(rf); rf.connect(rainG); rainG.connect(master); rs.start();
    humO = c.createOscillator(); humO.type = 'sawtooth'; humO.frequency.value = 95;
    var hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 380;
    humG = c.createGain(); humG.gain.value = 0; humO.connect(hf); hf.connect(humG); humG.connect(master); humO.start();
    whO = c.createOscillator(); whO.type = 'sine'; whO.frequency.value = 700;
    whG = c.createGain(); whG.gain.value = 0; whO.connect(whG); whG.connect(master); whO.start();
  }
  A.loops = function (rain, hum, whistle) {
    if (!ok()) return;
    if (!rainG) setupLoops();
    var now = A.ctx.currentTime;
    rainG.gain.setTargetAtTime(Math.min(0.05, rain * 0.05), now, 0.4);
    humG.gain.setTargetAtTime(Math.min(0.035, hum * 0.02), now, 0.2);
    humO.frequency.setTargetAtTime(85 + hum * 12, now, 0.3);
    whG.gain.setTargetAtTime(Math.min(0.022, whistle * 0.022), now, 0.15);
    whO.frequency.setTargetAtTime(620 + whistle * 420, now, 0.2);
  };

  /* 毎フレーム：風の強さ・近い風車の羽根の位置・時間帯 */
  A.update = function (dt, speed, S, swishAmt, t) {
    if (!A.ctx || A.ctx.state !== 'running') return;
    var now = A.ctx.currentTime;
    var wv = 0.012 + 0.0075 * speed + 0.004 * Math.sin(t * 0.7) * Math.sin(t * 0.23);
    wind.gain.setTargetAtTime(Math.min(0.13, wv), now, 0.35);
    windF.frequency.setTargetAtTime(240 + speed * 55 + 60 * Math.sin(t * 0.31), now, 0.5);
    swish.gain.setTargetAtTime(swishAmt * 0.11, now, 0.06);
    var cv = 0.006 * U.sstep(1.0, 1.5, S) * (0.6 + 0.4 * Math.sin(t * 0.9)) * (Math.sin(t * 5.3) > -0.2 ? 1 : 0.15);
    cric.gain.setTargetAtTime(cv, now, 0.08);
    cricAM.gain.setTargetAtTime(0.5, now, 0.1);
  };
})(window);
