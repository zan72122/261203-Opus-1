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
