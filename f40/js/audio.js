/* 観覧車 — 音（WebAudio で合成：夕方の空気・遊園地のざわめき・観覧車のうなり・チャイム・夜のオルゴール） */
(function (g) {
  'use strict';
  const KR = g.KR, U = KR.U;
  const A = KR.audio = { ok: false };
  let ac = null, master = null, rev = null, revIn = null, dry = null;
  let amb = null, crowd = null, hum = null, humG = null, rumble = null, started = false;

  function noiseBuf(sec, pink) {
    const n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const wv = Math.random() * 2 - 1;
      if (pink) { b0 = 0.997 * b0 + wv * 0.029591; b1 = 0.985 * b1 + wv * 0.032534; b2 = 0.95 * b2 + wv * 0.048056; d[i] = (b0 + b1 + b2 + wv * 0.03) * 2.2; }
      else d[i] = wv;
    }
    return b;
  }
  function impulse(sec) {
    const n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(2, n, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) { const t = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6) * (i < 200 ? i / 200 : 1); }
    }
    return b;
  }

  A.unlock = function () {
    try {
      if (!ac) {
        const C = g.AudioContext || g.webkitAudioContext;
        if (!C) return;
        ac = new C();
        master = ac.createGain(); master.gain.value = 0.85;
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
        master.connect(comp); comp.connect(ac.destination);
        /* 確認用：?meter=1 で出力の大きさを測る */
        if (KR.param('meter', '')) { const an = ac.createAnalyser(); an.fftSize = 2048; comp.connect(an); A.meter = { an: an, buf: new Float32Array(2048), peak: 0, rms: [], clip: 0 }; }
        dry = ac.createGain(); dry.gain.value = 1; dry.connect(master);
        rev = ac.createConvolver(); rev.buffer = impulse(2.8);
        revIn = ac.createGain(); revIn.gain.value = 0.5; revIn.connect(rev);
        const rg = ac.createGain(); rg.gain.value = 0.55; rev.connect(rg); rg.connect(master);
        /* 無音を一度鳴らす（iPad の解錠） */
        const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0);
        A.ok = true;
      }
      if (ac.state !== 'running') ac.resume();
      if (!started) startBeds();
    } catch (e) { /* 音が出せなくても遊べる */ }
  };

  function startBeds() {
    started = true;
    const now = ac.currentTime;
    /* 夕方の空気（やわらかい風） */
    const nb = noiseBuf(4, true);
    amb = mkLoop(nb, 'lowpass', 520, 0.6, 0.0);
    amb.g.gain.setTargetAtTime(0.05, now, 1.5);
    /* 遠くのざわめき */
    crowd = mkLoop(noiseBuf(3, true), 'bandpass', 620, 0.9, 0.0);
    crowd.g.gain.setTargetAtTime(0.028, now, 2);
    /* 観覧車のモーターの低いうなり */
    humG = ac.createGain(); humG.gain.value = 0;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
    const o1 = ac.createOscillator(); o1.type = 'triangle'; o1.frequency.value = 47;
    const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = 94.5;
    const g2 = ac.createGain(); g2.gain.value = 0.4;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(humG); humG.connect(dry);
    o1.start(); o2.start();
    hum = { o1: o1, o2: o2 };
    /* ジェットコースターのごーっという音 */
    rumble = mkLoop(noiseBuf(3, true), 'lowpass', 160, 0.7, 0);
  }
  function mkLoop(buf, type, f, q, gain) {
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
    const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const gg = ac.createGain(); gg.gain.value = gain;
    s.connect(fl); fl.connect(gg); gg.connect(dry);
    s.start();
    return { s: s, f: fl, g: gg };
  }

  /* 鉄琴のようなチャイム */
  function bell(freq, vel, when, len, send) {
    if (!ac) return;
    const t = when || ac.currentTime;
    const parts = [[1, 1, len || 1.8], [2.76, 0.32, (len || 1.8) * 0.4], [5.4, 0.12, (len || 1.8) * 0.18]];
    const out = ac.createGain(); out.gain.value = vel;
    out.connect(dry);
    if (send !== 0) { const sg = ac.createGain(); sg.gain.value = send === undefined ? 0.8 : send; out.connect(sg); sg.connect(revIn); }
    for (const p of parts) {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = freq * p[0];
      const gg = ac.createGain();
      gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(p[1], t + 0.004); gg.gain.exponentialRampToValueAtTime(0.0008, t + p[2]);
      o.connect(gg); gg.connect(out); o.start(t); o.stop(t + p[2] + 0.05);
    }
  }
  /* オルゴールの音 */
  function mbox(freq, vel, when) {
    const t = when;
    const out = ac.createGain(); out.gain.value = vel; out.connect(dry);
    const sg = ac.createGain(); sg.gain.value = 0.9; out.connect(sg); sg.connect(revIn);
    const parts = [[1, 1, 1.5], [3.0, 0.14, 0.35], [5.1, 0.05, 0.15]];
    for (const p of parts) {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = freq * p[0];
      const gg = ac.createGain();
      gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(p[1], t + 0.003); gg.gain.exponentialRampToValueAtTime(0.0006, t + p[2]);
      o.connect(gg); gg.connect(out); o.start(t); o.stop(t + p[2] + 0.05);
    }
  }
  const mid = (m) => 440 * Math.pow(2, (m - 69) / 12);
  /* ペンタトニック（ヘ長調：F G A C D） */
  const PENTA = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89];

  A.tap = function (k) {
    if (!ac) return;
    const i = U.clamp(Math.floor(k * PENTA.length), 0, PENTA.length - 1);
    bell(mid(PENTA[i]), 0.16, ac.currentTime, 1.6);
  };
  A.start = function () {
    if (!ac) return;
    const t = ac.currentTime;
    bell(mid(53), 0.22, t, 3.0, 0.9);
    bell(mid(60), 0.12, t + 0.05, 2.6, 0.9);
  };
  /* 明かりがつく：きらきらと上がるアルペジオ＋やわらかい和音 */
  A.lights = function (grade) {
    if (!ac) return;
    const t = ac.currentTime;
    const seq = grade === 'weak' ? [65, 69, 72, 0, 77, 0, 0, 84] : [65, 69, 72, 77, 81, 84, 89, 93, 96];
    const dt = grade === 'big' ? 0.1 : 0.17;
    seq.forEach((m, i) => { if (m) bell(mid(m), 0.1 + i * 0.006, t + 0.08 + i * dt, 2.2); });
    if (grade === 'big') [89, 93, 96, 101].forEach((m, i) => bell(mid(m), 0.05, t + 1.1 + i * 0.06, 2.4));
    /* きらめき */
    const s = ac.createBufferSource(); s.buffer = noiseBuf(3, false);
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6500;
    const gg = ac.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.03, t + 1.2); gg.gain.exponentialRampToValueAtTime(0.0005, t + 3);
    s.connect(hp); hp.connect(gg); gg.connect(revIn); s.start(t); s.stop(t + 3);
    /* 和音（F・A・C・F） */
    for (const m of [53, 57, 60, 65, 72]) {
      for (const dt of [-4, 4]) {
        const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mid(m); o.detune.value = dt;
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
        const g2 = ac.createGain();
        g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(0.012, t + 1.6); g2.gain.setValueAtTime(0.012, t + 3.4); g2.gain.exponentialRampToValueAtTime(0.0003, t + 7.5);
        o.connect(lp); lp.connect(g2); g2.connect(dry); g2.connect(revIn); o.start(t); o.stop(t + 7.6);
      }
    }
    mel.next = t + 6.5;
    mel.on = true;
  };
  A.wave = function () {
    if (!ac) return;
    const t = ac.currentTime;
    const base = [77, 81, 84][Math.floor(Math.random() * 3)];
    bell(mid(base), 0.11, t, 2); bell(mid(base + 7), 0.07, t + 0.09, 2); bell(mid(base + 12), 0.05, t + 0.18, 2);
  };

  /* ---------- さわり方で変わる音（どれも小さく、やわらかく） ---------- */
  let nb1 = null;
  function nbuf() { if (!nb1) nb1 = noiseBuf(2, false); return nb1; }
  /* 単音（サイン・三角）：f0 → f1 へすべる */
  function tone(f0, f1, vel, dur, type, when, send) {
    if (!ac) return;
    const t = when || ac.currentTime;
    const o = ac.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const gg = ac.createGain();
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(vel, t + Math.min(0.02, dur * 0.2)); gg.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    o.connect(gg); gg.connect(dry);
    if (send) { const sg = ac.createGain(); sg.gain.value = send; gg.connect(sg); sg.connect(revIn); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  /* ノイズ（風・湯気・ひゅー）：フィルタの周波数を f0 → f1 */
  function hiss(f0, f1, q, vel, dur, type, when, att) {
    if (!ac) return;
    const t = when || ac.currentTime;
    const s2 = ac.createBufferSource(); s2.buffer = nbuf(); s2.loop = true;
    const fl = ac.createBiquadFilter(); fl.type = type || 'bandpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const gg = ac.createGain();
    gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(vel, t + (att || 0.05)); gg.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    s2.connect(fl); fl.connect(gg); gg.connect(dry);
    s2.start(t, Math.random()); s2.stop(t + dur + 0.05);
  }
  A.warn = function () { /* 速くなってきた：ぽろろん（下がる） */
    if (!ac) return; const t = ac.currentTime;
    [81, 77, 74].forEach((m, i) => bell(mid(m), 0.07, t + i * 0.11, 1.0));
  };
  A.sweet = function () { /* ちょうどいい速さ */
    if (!ac) return; const t = ac.currentTime;
    [72, 76, 79, 84].forEach((m, i) => bell(mid(m), 0.08, t + i * 0.09, 1.4));
  };
  A.hub = function (sp) { /* ハブ：ぐいっと押す */
    if (!ac) return; const t = ac.currentTime;
    tone(180 + sp * 20, 320 + sp * 30, 0.08, 0.3, 'triangle', t);
    bell(mid(67 + Math.min(12, Math.round(sp * 2))), 0.09, t + 0.03, 1.2);
  };
  A.safety = function () { /* ゆれすぎ：ふわっと止まる（こわくない） */
    if (!ac) return; const t = ac.currentTime;
    hiss(1800, 300, 0.8, 0.05, 1.4, 'bandpass', t, 0.1);
    [79, 76, 72, 67].forEach((m, i) => bell(mid(m), 0.08, t + 0.1 + i * 0.16, 1.4));
  };
  A.heat = function () { /* 湯気：しゅー（やわらかく） */
    if (!ac) return; const t = ac.currentTime;
    hiss(5200, 2400, 0.7, 0.045, 2.2, 'bandpass', t, 0.3);
    tone(330, 220, 0.06, 0.6, 'sine', t + 0.1);
  };
  A.fan = function () { /* ふーっ */
    if (!ac) return; const t = ac.currentTime;
    hiss(900, 2400, 0.6, 0.06, 0.45, 'bandpass', t, 0.05);
    bell(mid(84 + Math.floor(Math.random() * 3) * 2), 0.04, t + 0.05, 0.7);
  };
  A.calm = function () { /* ゆれがおさまる：ぽん */
    if (!ac) return; const t = ac.currentTime;
    const m = PENTA[3 + Math.floor(Math.random() * 6)];
    tone(mid(m), mid(m) * 0.995, 0.12, 0.5, 'sine', t, 0.4);
    bell(mid(m + 12), 0.05, t + 0.04, 0.8);
  };
  A.notYet = function () { /* 順番がちがう：まだだよ（低いポンポン） */
    if (!ac) return; const t = ac.currentTime;
    tone(mid(60), mid(59), 0.09, 0.22, 'sine', t);
    tone(mid(57), mid(56), 0.09, 0.3, 'sine', t + 0.2);
  };
  A.restart = function (great) { /* また動き出す */
    if (!ac) return; const t = ac.currentTime;
    const seq = great ? [65, 69, 72, 77, 81, 84] : [65, 69, 72, 77];
    seq.forEach((m, i) => bell(mid(m), 0.1, t + i * 0.1, 1.8));
    if (great) for (const m of [77, 81, 84]) bell(mid(m), 0.06, t + 0.7, 2.4);
  };
  A.brake = function (hard) { /* ブレーキ：きゅっ（強いときは、ガクン） */
    if (!ac) return; const t = ac.currentTime;
    if (hard) { tone(900, 560, 0.05, 0.35, 'triangle', t); tone(110, 70, 0.14, 0.35, 'sine', t + 0.05); hiss(1400, 500, 1.2, 0.04, 0.5, 'bandpass', t); }
    else { tone(520, 420, 0.035, 0.4, 'triangle', t); }
  };
  A.release = function () { if (!ac) return; tone(300, 420, 0.04, 0.3, 'triangle', ac.currentTime); };
  A.balloonUp = function () { /* 風船：ふわー */
    if (!ac) return; const t = ac.currentTime;
    tone(mid(72), mid(84), 0.07, 1.1, 'sine', t, 0.5);
    hiss(600, 1600, 1, 0.03, 0.9, 'bandpass', t);
  };
  A.catchB = function () {
    if (!ac) return; const t = ac.currentTime;
    [84, 88, 91, 96].forEach((m, i) => bell(mid(m), 0.07, t + i * 0.07, 1.2));
  };
  A.reverse = function (rev) { /* まきもどし：ふくらむ音で下がっていく／もとに戻る */
    if (!ac) return; const t = ac.currentTime;
    const seq = rev ? [84, 81, 77, 72] : [72, 77, 81, 84];
    seq.forEach((m, i) => {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = mid(m);
      const gg = ac.createGain(), t0 = t + i * 0.13;
      gg.gain.setValueAtTime(0.0005, t0); gg.gain.exponentialRampToValueAtTime(rev ? 0.08 : 0.06, t0 + 0.28); gg.gain.linearRampToValueAtTime(0, t0 + 0.32);
      o.connect(gg); gg.connect(dry); const sg = ac.createGain(); sg.gain.value = 0.6; gg.connect(sg); sg.connect(revIn);
      o.start(t0); o.stop(t0 + 0.36);
    });
  };
  A.top = function (stage, night) { /* てっぺん：段ごとに一音ずつ上がる */
    if (!ac) return; const t = ac.currentTime;
    const base = night ? [72, 76, 79] : [69, 72, 77];
    bell(mid(base[stage - 1] + 12), 0.1, t, 2.2);
    if (stage === 3) { for (const m of [65, 69, 72, 77]) bell(mid(m + 12), 0.06, t + 0.15, 2.6); }
  };
  A.switchLights = function (on) { /* パチン ＋ 和音 */
    if (!ac) return; const t = ac.currentTime;
    hiss(3000, 2000, 2, 0.06, 0.06, 'bandpass', t, 0.003);
    const seq = on ? [65, 72, 77, 81] : [81, 77, 72, 65];
    seq.forEach((m, i) => bell(mid(m), 0.07, t + 0.06 + i * 0.09, 1.8));
  };
  A.bell = function () { /* 発車のベル：ちりりん */
    if (!ac) return; const t = ac.currentTime;
    for (let i = 0; i < 6; i++) bell(mid(i & 1 ? 88 : 91), 0.05, t + i * 0.07, 0.6, 0.3);
  };
  A.shoot = function (k) { /* 流れ星：きらーん */
    if (!ac) return; const t = ac.currentTime, v = k === undefined ? 1 : k;
    tone(mid(96), mid(84), 0.04 * v, 0.7, 'sine', t, 0.8);
    bell(mid(100), 0.03 * v, t + 0.05, 1.2);
  };
  A.merry = function () { /* メリーゴーランド：オルゴールのアルペジオ */
    if (!ac) return; const t = ac.currentTime;
    [77, 81, 84, 89, 84, 81].forEach((m, i) => mbox(mid(m), 0.06, t + i * 0.12));
  };
  A.whoosh = function () { if (!ac) return; hiss(300, 1400, 0.9, 0.05, 1.2, 'bandpass', ac.currentTime, 0.4); };
  A.drop = function (k) { /* 池：ぽちゃん */
    if (!ac) return; const t = ac.currentTime, f = 500 + 500 * U.clamp(k, 0, 1);
    tone(f, f * 1.9, 0.07, 0.16, 'sine', t, 0.4);
  };
  A.wake = function (i) { /* 寝ぼけた明かりが起きる */
    if (!ac) return; const t = ac.currentTime;
    bell(mid([72, 74, 77, 79, 81, 84, 86, 89][i % 8]), 0.09, t, 1.4);
  };
  A.stamp = function () { /* スタンプ：きらりん */
    if (!ac) return; const t = ac.currentTime + 0.25;
    bell(mid(96), 0.04, t, 1.0, 0.5); bell(mid(100), 0.035, t + 0.08, 1.2, 0.5);
  };
  A.fwLaunch = function () { /* 花火が上がる：ひゅー（小さく） */
    if (!ac) return; const t = ac.currentTime;
    tone(700, 1500, 0.018, 0.9, 'sine', t);
  };
  A.fwBurst = function (size, pan) { /* ひらく：ぽん（低くてやわらかい）＋ ぱちぱち */
    if (!ac) return; const t = ac.currentTime;
    const k = size === 'big' ? 1 : size === 'mid' ? 0.8 : 0.6;
    tone(150 * (1.2 - 0.2 * k), 55, 0.16 * k, 0.5, 'sine', t, 0.6);
    hiss(900, 300, 0.7, 0.05 * k, 0.6, 'lowpass', t, 0.01);
    for (let i = 0; i < 4 + 4 * k; i++) {
      const tt = t + 0.35 + Math.random() * 0.8;
      hiss(6000 + Math.random() * 2000, 5000, 3, 0.018 * k, 0.05, 'bandpass', tt, 0.003);
    }
    bell(mid(PENTA[Math.floor(Math.random() * PENTA.length)] + 12), 0.03 * k, t + 0.05, 1.5, 0.9);
  };

  /* 夜のオルゴール（オリジナルの短いワルツ） */
  const MEL = [
    [69, 72, 77], [76, 0, 74], [72, 69, 72], [74, 0, 0],
    [70, 74, 79], [77, 0, 76], [74, 72, 70], [69, 0, 0],
    [69, 72, 77], [81, 0, 79], [77, 76, 74], [72, 0, 69],
    [70, 69, 67], [72, 0, 64], [67, 65, 64], [65, 0, 0]
  ];
  const BASS = [53, 48, 53, 46, 46, 48, 46, 53, 53, 50, 46, 53, 46, 48, 48, 53];
  const mel = { on: false, next: 0, bar: 0, beat: 0 };
  const BEAT = 0.52;

  let clickT = 0, rattleT = 0;
  A.update = function (dt, st) {
    if (!ac || !started) return;
    if (A.meter) {
      const m = A.meter; m.an.getFloatTimeDomainData(m.buf);
      let pk = 0, sq = 0;
      for (let i = 0; i < m.buf.length; i++) { const v = Math.abs(m.buf[i]); if (v > pk) pk = v; sq += v * v; if (v >= 0.999) m.clip++; }
      m.peak = Math.max(m.peak, pk); m.rms.push(Math.sqrt(sq / m.buf.length));
    }
    const now = ac.currentTime;
    const tu = st.turn, tq = Math.min(1, tu) + 0.12 * Math.max(0, tu - 1);
    humG.gain.setTargetAtTime(Math.min(0.06, 0.03 * tq), now, 0.6);
    hum.o1.frequency.setTargetAtTime(40 + 9 * Math.min(1, tu) + 3.5 * Math.max(0, tu - 1), now, 0.8);
    /* 速いときは、ゴンドラがカタカタ（小さく） */
    if (tu > 4.2) {
      rattleT -= dt;
      if (rattleT <= 0) {
        rattleT = 0.5 / Math.min(3, tu / 3);
        const s3 = ac.createBufferSource(); s3.buffer = clickBuf();
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900 + Math.random() * 300; bp.Q.value = 3;
        const g3 = ac.createGain(); g3.gain.value = 0.012 * Math.min(2, tu / 4.5);
        s3.connect(bp); bp.connect(g3); g3.connect(dry); s3.start();
      }
    }
    amb.g.gain.setTargetAtTime(0.05 * (1 - 0.4 * st.night), now, 1);
    crowd.g.gain.setTargetAtTime(0.028 * (1 - 0.3 * st.night), now, 1);
    rumble.g.gain.setTargetAtTime(0.03 * st.coasterFast, now, 0.3);
    /* 巻き上げのカタカタ */
    if (st.coasterLift) {
      clickT -= dt;
      if (clickT <= 0) {
        clickT = 0.13;
        const s = ac.createBufferSource(); s.buffer = clickBuf();
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 2;
        const gg = ac.createGain(); gg.gain.value = 0.02;
        s.connect(bp); bp.connect(gg); gg.connect(dry); s.start();
      }
    }
    /* オルゴール：少し先まで予約 */
    if (mel.on) {
      while (mel.next < now + 0.3) {
        const bar = MEL[mel.bar], m = bar[mel.beat];
        if (m) mbox(mid(m + 12), 0.05, mel.next);
        if (mel.beat === 0) mbox(mid(BASS[mel.bar] + 12), 0.03, mel.next);
        else mbox(mid(BASS[mel.bar] + 19), 0.014, mel.next);
        mel.beat++;
        if (mel.beat >= 3) { mel.beat = 0; mel.bar = (mel.bar + 1) % MEL.length; if (mel.bar === 0) mel.next += BEAT * 3; }
        mel.next += BEAT;
      }
    }
  };
  let cb = null;
  function clickBuf() {
    if (cb) return cb;
    const n = Math.floor(ac.sampleRate * 0.02); cb = ac.createBuffer(1, n, ac.sampleRate);
    const d = cb.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
    return cb;
  }
  A.pause = function (hidden) {
    if (!ac) return;
    try { if (hidden) ac.suspend(); else ac.resume(); } catch (e) { /* なにもしない */ }
  };
  A.ctx = () => ac;
})(window);
