/* 観覧車 — 演出（花火・湯気・きらきら・飛んでいく風船・流れ星・夕日の光の筋・虹・合図の輪） */
(function (g) {
  'use strict';
  const KR = g.KR, U = KR.U, V = KR.view, cam = KR.cam;
  const FX = KR.fx = {};
  const WH = KR.wheel, A = KR.audio;
  const GM = () => KR.game;
  const now = () => (KR.game ? KR.game.t : 0);

  /* ---------- 花火 ---------- */
  const FWC = [[255, 90, 110], [255, 170, 60], [255, 236, 110], [120, 255, 140], [90, 220, 255], [130, 150, 255], [200, 120, 255], [255, 130, 220], [255, 255, 240]];
  const rockets = [], bursts = [], queue = [];
  let showUntil = -1, showNext = 0, showN = 0;
  const SHAPES_S = ['peony', 'ring'];
  const SHAPES_M = ['peony', 'ring', 'star', 'willow', 'peony2'];
  const SHAPES_L = ['heart', 'smile', 'star', 'peony2', 'willow', 'ring', 'saturn', 'peony'];
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function skyBox() {
    const yTop = V.H * 0.07, yBot = Math.max(yTop + 40, cam.yh * 0.5);
    return { x0: V.W * 0.06, x1: V.W * 0.94, y0: yTop, y1: yBot };
  }
  /* ねらう場所：左の空を多めに（観覧車のうしろにも少し） */
  function randTarget() {
    const b = skyBox(), bb = WH.bbox;
    let x;
    /* 縦の画面：観覧車の上の空に余裕があれば、そこをねらう */
    if (bb.y0 > V.H * 0.1 && Math.random() < 0.6) return { x: U.lerp(V.W * 0.15, V.W * 0.85, Math.random()), y: U.lerp(V.H * 0.05, bb.y0 + V.H * 0.03, Math.random()) };
    if (Math.random() < 0.65 && bb.x0 > V.W * 0.25) x = U.lerp(b.x0, bb.x0 - 30, Math.random());
    else x = U.lerp(b.x0, b.x1, Math.random());
    return { x: x, y: U.lerp(b.y0, b.y1, Math.random()) };
  }
  function launch(tx, ty, size, shape, delay) {
    queue.push({ at: now() + (delay || 0), tx: tx, ty: ty, size: size, shape: shape });
  }
  function fire(q) {
    const x0 = q.tx + (Math.random() - 0.5) * 30, y0 = cam.yh - 4;
    const c1 = pick(FWC); let c2 = pick(FWC); if (c2 === c1) c2 = FWC[(FWC.indexOf(c1) + 3) % FWC.length];
    rockets.push({ x0: x0, y0: y0, x1: q.tx, y1: q.ty, t0: now(), dur: 0.9 + 0.5 * U.clamp((y0 - q.ty) / V.H, 0, 1), size: q.size, shape: q.shape, c1: c1, c2: c2 });
    A.fwLaunch();
  }
  function burst(r) {
    const R0 = { small: 0.065, mid: 0.1, big: 0.135 }[r.size] * Math.min(V.H, V.W * 0.9);
    const dirs = [];
    const sh = r.shape;
    const add = (dx, dy, c, sp) => dirs.push(dx, dy, c, sp || 1);
    if (sh === 'heart') {
      for (let i = 0; i < 46; i++) { const a = i / 46 * U.TAU; add(Math.pow(Math.sin(a), 3), -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16, 0); }
    } else if (sh === 'star') {
      for (let i = 0; i < 50; i++) {
        const u = i / 50 * 5, k = Math.floor(u), f = u - k;
        const a0 = -Math.PI / 2 + k / 5 * U.TAU, a1 = a0 + U.TAU / 10, a2 = a0 + U.TAU / 5;
        let x, y;
        if (f < 0.5) { const q = f * 2; x = U.lerp(Math.cos(a0), 0.42 * Math.cos(a1), q); y = U.lerp(Math.sin(a0), 0.42 * Math.sin(a1), q); }
        else { const q = f * 2 - 1; x = U.lerp(0.42 * Math.cos(a1), Math.cos(a2), q); y = U.lerp(0.42 * Math.sin(a1), Math.sin(a2), q); }
        add(x, y, 0);
      }
      for (let i = 0; i < 10; i++) { const a = i / 10 * U.TAU; add(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 1); }
    } else if (sh === 'smile') {
      for (let i = 0; i < 34; i++) { const a = i / 34 * U.TAU; add(Math.cos(a), Math.sin(a), 0); }
      for (const ex of [-0.36, 0.36]) for (let i = 0; i < 5; i++) { const a = i / 5 * U.TAU; add(ex + Math.cos(a) * 0.08, -0.28 + Math.sin(a) * 0.08, 1); }
      for (let i = 0; i <= 12; i++) { const a = 0.2 * Math.PI + i / 12 * 0.6 * Math.PI; add(Math.cos(a) * 0.55, 0.02 + Math.sin(a) * 0.5, 1); }
    } else if (sh === 'ring' || sh === 'saturn') {
      const rot = Math.random() * Math.PI, fl = 0.35 + Math.random() * 0.3;
      for (let i = 0; i < 40; i++) {
        const a = i / 40 * U.TAU, x = Math.cos(a), y = Math.sin(a) * fl;
        add(x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot), 0);
      }
      if (sh === 'saturn') for (let i = 0; i < 30; i++) { const a = Math.random() * U.TAU, rr = Math.sqrt(Math.random()) * 0.45; add(Math.cos(a) * rr, Math.sin(a) * rr, 1); }
    } else if (sh === 'willow') {
      for (let i = 0; i < 44; i++) { const a = i / 44 * U.TAU + Math.random() * 0.1; add(Math.cos(a), Math.sin(a), 2, 0.8 + Math.random() * 0.3); }
    } else {
      const n = r.size === 'small' ? 30 : 48;
      for (let i = 0; i < n; i++) { const a = i / n * U.TAU + Math.random() * 0.05, z = 0.75 + 0.25 * Math.random(); add(Math.cos(a) * z, Math.sin(a) * z, 0); }
      if (sh === 'peony2') for (let i = 0; i < 20; i++) { const a = i / 20 * U.TAU; add(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 1); }
    }
    bursts.push({ x: r.x1, y: r.y1, R: R0, t0: now(), dirs: dirs, c1: r.c1, c2: sh === 'willow' ? [255, 214, 130] : r.c2, willow: sh === 'willow', life: sh === 'willow' ? 3.0 : r.size === 'small' ? 1.7 : 2.2, crackle: Math.random() < 0.4 });
    if (bursts.length > 12) bursts.shift();
    A.fwBurst(r.size, r.x1 / V.W);
  }
  FX.fireworks = function (n, size) {
    for (let i = 0; i < n; i++) { const p = randTarget(); launch(p.x, p.y, size, pick(size === 'small' ? SHAPES_S : SHAPES_M), i * 0.55); }
  };
  FX.fireworkAt = function (x, y) {
    const b = skyBox();
    launch(U.clamp(x, b.x0, b.x1), U.clamp(y, b.y0, cam.yh - V.H * 0.12), FX.showOn() ? 'big' : 'mid', pick(SHAPES_L), 0);
  };
  FX.show = function (dur) { showUntil = now() + dur; showNext = now() + 0.2; showN = 0; };
  FX.showOn = () => now() < showUntil + 2;
  function updateFireworks() {
    const t = now();
    if (t < showUntil && t >= showNext) {
      showN++;
      const p = randTarget();
      launch(p.x, p.y, Math.random() < 0.6 ? 'big' : 'mid', showN === 2 ? 'heart' : showN === 4 ? 'smile' : pick(SHAPES_L), 0);
      showNext = t + 0.55 + Math.random() * 0.6;
      if (showUntil - t < 1.2 && showN > 3) {
        /* おしまいは、いっぺんに */
        for (let i = 0; i < 4; i++) { const q = randTarget(); launch(q.x, q.y, 'big', pick(SHAPES_L), 0.15 * i); }
        showUntil = t;
      }
    }
    for (let i = queue.length - 1; i >= 0; i--) if (t >= queue[i].at) { fire(queue[i]); queue.splice(i, 1); }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      if (t - r.t0 >= r.dur) { burst(r); rockets.splice(i, 1); }
    }
    for (let i = bursts.length - 1; i >= 0; i--) if (t - bursts[i].t0 > bursts[i].life + 0.2) bursts.splice(i, 1);
  }
  function drawFireworks(ctx) {
    if (!rockets.length && !bursts.length) return;
    const t = now();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    /* 上がっていく玉 */
    for (const r of rockets) {
      const k = U.clamp((t - r.t0) / r.dur, 0, 1), e = U.easeOut(k), e0 = U.easeOut(Math.max(0, k - 0.12));
      const x = U.lerp(r.x0, r.x1, e) + Math.sin(k * 14) * 1.5, y = U.lerp(r.y0, r.y1, e);
      const xb = U.lerp(r.x0, r.x1, e0), yb = U.lerp(r.y0, r.y1, e0);
      ctx.strokeStyle = 'rgba(255,220,170,0.55)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(xb, yb); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = 'rgba(255,240,210,0.95)'; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, U.TAU); ctx.fill();
    }
    /* ひらいた花 */
    for (const b of bursts) {
      const a = t - b.t0, L = b.life;
      if (a < 0) continue;
      /* ひらいた瞬間の光 */
      if (a < 0.5) {
        const fk = 1 - a / 0.5, rr = b.R * (0.6 + a);
        const gr = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, rr);
        gr.addColorStop(0, U.rgb(U.mix(b.c1, [255, 255, 255], 0.5), 0.35 * fk)); gr.addColorStop(1, U.rgb(b.c1, 0));
        ctx.fillStyle = gr; ctx.fillRect(b.x - rr, b.y - rr, rr * 2, rr * 2);
      }
      const E = (q) => 1 - Math.exp(-3.2 * q);
      const sag = b.willow ? 0.11 : 0.05;
      const fade = a < L * 0.45 ? 1 : Math.max(0, 1 - (a - L * 0.45) / (L * 0.55));
      if (fade <= 0) continue;
      const e1 = E(a), e0 = E(Math.max(0, a - (b.willow ? 0.35 : 0.12)));
      const g1 = sag * V.H * a * a, g0 = sag * V.H * Math.pow(Math.max(0, a - (b.willow ? 0.35 : 0.12)), 2);
      for (let pass = 0; pass < 3; pass++) {
        const col = pass === 0 ? b.c1 : pass === 1 ? b.c2 : [255, 214, 130];
        let any = false;
        const fl = b.crackle && a > L * 0.5 ? (Math.sin(a * 40 + pass) > 0 ? 1 : 0.35) : 1;
        ctx.strokeStyle = U.rgb(U.mix(col, [255, 255, 255], 0.25), 0.9 * fade * fl);
        ctx.lineWidth = b.willow ? 1.4 : 2.0;
        ctx.beginPath();
        const d = b.dirs;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 2] !== pass) continue;
          any = true;
          const sp = d[i + 3] * b.R;
          ctx.moveTo(b.x + d[i] * sp * e0, b.y + d[i + 1] * sp * e0 + g0);
          ctx.lineTo(b.x + d[i] * sp * e1, b.y + d[i + 1] * sp * e1 + g1);
        }
        if (any) {
          ctx.stroke();
          /* 粒の先の小さな光 */
          if (a < L * 0.8) {
            ctx.fillStyle = U.rgb(U.mix(col, [255, 255, 255], 0.6), 0.85 * fade * fl);
            ctx.beginPath();
            for (let i = 0; i < d.length; i += 4) {
              if (d[i + 2] !== pass) continue;
              const sp = d[i + 3] * b.R;
              ctx.rect(b.x + d[i] * sp * e1 - 1.2, b.y + d[i + 1] * sp * e1 + g1 - 1.2, 2.4, 2.4);
            }
            ctx.fill();
          }
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- 湯気（白いもくもく） ---------- */
  const puffs = [];
  let puffImg = null;
  function makePuff() {
    puffImg = U.canvas(64, 64);
    const c = puffImg.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(250,250,255,0.5)'); gr.addColorStop(1, 'rgba(240,240,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
  }
  FX.steam = function (k) {
    if (puffs.length > 40) return;
    const hb = WH.hub(), s = hb.s, a = -Math.PI / 2 + (Math.random() - 0.2) * 1.6;
    /* ハブのふちから、上へもくもく */
    puffs.push({ x: hb.x + Math.cos(a) * s * 2.2, y: hb.y + Math.sin(a) * s * 2.2, vx: (6 + Math.random() * 12) * s / 12 + Math.cos(a) * s, vy: -(30 + Math.random() * 22) * s / 12, r: s * (0.6 + Math.random() * 0.5), gr: s * (1.4 + Math.random() * 1.2), t: 0, life: 2.6 + Math.random() * 1.6, a: 0.3 + 0.3 * U.clamp(k, 0.3, 1) });
  };
  FX.blowSteam = function (x, y) {
    for (const p of puffs) {
      const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
      p.vx += dx / d * 160; p.vy += dy / d * 90 - 30; p.life = Math.min(p.life, p.t + 0.9);
    }
    FX.sparkle(x, y, 4, 'wind');
  };
  function updatePuffs(dt) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-dt * 1.2); p.vy *= Math.exp(-dt * 0.6); p.r += p.gr * dt;
      if (p.t > p.life) puffs.splice(i, 1);
    }
  }
  function drawPuffs(ctx) {
    if (!puffs.length) return;
    if (!puffImg) makePuff();
    /* 夜は、まわりの明かりにうっすら照らされるくらい */
    const Gm = GM(), nk = Gm ? 1 - 0.55 * U.sstep(0.6, 1, Gm.S) : 1;
    for (const p of puffs) {
      const a = nk * p.a * Math.min(1, p.t / 0.4) * (1 - p.t / p.life) * Math.min(1, 0.4 + p.t);
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(puffImg, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- きらきら（4つの角の星） ---------- */
  const sparks = [];
  const SPC = { gold: [255, 214, 120], calm: [200, 255, 220], wind: [230, 240, 255], catch: [255, 190, 220], twinkle: [235, 240, 255], burst: null, stamp: [255, 240, 180] };
  FX.sparkle = function (x, y, n, type) {
    for (let i = 0; i < n; i++) {
      if (sparks.length > 220) sparks.shift();
      const a = Math.random() * U.TAU, sp = 20 + Math.random() * 60;
      sparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 10, t: 0, life: 0.7 + Math.random() * 0.6, sz: 4 + Math.random() * 5, c: SPC[type] || SPC.gold, drag: 2.5 });
    }
  };
  FX.twinkle = function (x, y) {
    sparks.push({ x: x, y: y, vx: 0, vy: 0, t: 0, life: 7, sz: 6, c: SPC.twinkle, drag: 0, tw: true });
    FX.sparkle(x, y, 3, 'twinkle');
  };
  FX.burstHub = function (t) {
    const hb = WH.hub();
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * U.TAU, sp = hb.r * (0.9 + Math.random() * 0.4);
      sparks.push({ x: hb.x, y: hb.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 1.1, sz: 5 + Math.random() * 4, c: FWC[i % FWC.length], drag: 1.6 });
    }
  };
  /* 紙ふぶき（なおしてすぐ動いたときのごほうび） */
  const confetti = [];
  FX.confettiHub = function () {
    const hb = WH.hub();
    for (let i = 0; i < 40; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, sp = hb.r * (0.5 + Math.random() * 0.7);
      confetti.push({ x: hb.x, y: hb.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 3 + Math.random(), c: pick(FWC), r: Math.random() * 6, w: 3 + Math.random() * 3 });
    }
  };
  /* てっぺんのゴンドラのまわりに金色のきらきら */
  const emit = [];
  FX.goldTop = function (gi) { emit.push({ gi: gi, until: now() + 2.5, type: 'gold' }); };
  function updateSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const k = Math.exp(-dt * p.drag); p.vx *= k; p.vy *= k;
      if (p.t > p.life) sparks.splice(i, 1);
    }
    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i];
      p.t += dt; p.vy += 120 * dt; p.vx *= Math.exp(-dt * 1.5); p.vy *= Math.exp(-dt * 1.8); p.x += p.vx * dt + Math.sin(p.t * 5 + p.r) * 0.6; p.y += p.vy * dt;
      if (p.t > p.life) confetti.splice(i, 1);
    }
    const t = now();
    for (let i = emit.length - 1; i >= 0; i--) {
      const e = emit[i];
      if (t > e.until) { emit.splice(i, 1); continue; }
      if (Math.random() < dt * 14) {
        const gp = WH.gpos(e.gi), r = gp.s * 3.2, a = Math.random() * U.TAU;
        sparks.push({ x: gp.cx + Math.cos(a) * r, y: gp.cy + Math.sin(a) * r * 0.9, vx: Math.cos(a) * 12, vy: -14 - Math.random() * 10, t: 0, life: 1.1 + Math.random() * 0.5, sz: 4 + Math.random() * 5, c: SPC.gold, drag: 1 });
      }
    }
  }
  function star4(ctx, x, y, sz) {
    ctx.moveTo(x - sz, y); ctx.lineTo(x + sz, y); ctx.moveTo(x, y - sz); ctx.lineTo(x, y + sz);
  }
  function drawSparks(ctx) {
    if (!sparks.length && !confetti.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of sparks) {
      const k = p.t / p.life;
      let a = p.tw ? Math.min(1, p.t / 0.3) * (1 - U.sstep(0.75, 1, k)) * (0.55 + 0.45 * Math.sin(p.t * 7)) : Math.sin(Math.PI * Math.min(1, k * 1.3 + 0.05));
      if (a <= 0.02) continue;
      const sz = p.sz * (p.tw ? 1 : 0.6 + 0.6 * Math.sin(Math.PI * k));
      ctx.strokeStyle = U.rgb(p.c, a); ctx.lineWidth = 1.6;
      ctx.beginPath(); star4(ctx, p.x, p.y, sz); ctx.stroke();
      ctx.fillStyle = U.rgb([255, 255, 255], a * 0.9);
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, sz * 0.22), 0, U.TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const p of confetti) {
      const a = 1 - U.sstep(0.7, 1, p.t / p.life);
      ctx.fillStyle = U.rgb(p.c, a);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.t * 4 + p.r); ctx.scale(1, Math.cos(p.t * 7 + p.r));
      ctx.fillRect(-p.w / 2, -p.w * 0.3, p.w, p.w * 0.6); ctx.restore();
    }
  }

  /* ---------- 飛んでいった風船（急ブレーキ） ---------- */
  const balloons = [];
  const BALC = [[240, 70, 80], [255, 190, 50], [80, 170, 255], [250, 120, 200], [110, 220, 120]];
  FX.lostBalloon = function (gi) {
    const gp = WH.gpos(gi);
    balloons.push({ x: gp.cx, y: gp.cy - gp.s * 1.2, vx: 8 + Math.random() * 8, gi: gi, c: pick(BALC), t: 0, st: 'up', bt: 0, s: Math.max(6, gp.s), ph: Math.random() * 6 });
  };
  FX.catchBalloon = function (x, y) {
    for (const b of balloons) {
      if (b.st !== 'up') continue;
      if (Math.hypot(x - b.x, y - b.y) < Math.max(56, b.s * 4)) {
        b.st = 'back'; b.bt = 0; b.fx = b.x; b.fy = b.y;
        FX.sparkle(b.x, b.y, 6, 'catch');
        return true;
      }
    }
    return false;
  };
  FX.lostOn = () => balloons.some((b) => b.st === 'up');
  /* 確認用：飛んでいる風船の位置 */
  FX._bal = () => { const b = balloons.find((q) => q.st === 'up'); return b ? { x: b.x, y: b.y } : null; };
  function updateBalloons(dt) {
    const Gm = GM();
    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i];
      b.t += dt;
      if (b.st === 'up') {
        b.y -= (12 + 3 * Math.min(b.t, 4)) * dt; b.x += (b.vx + Math.sin(b.t * 1.3 + b.ph) * 10) * dt;
        if (b.y < -40 || b.x > V.W + 40) {
          /* 空の上まで行った風船は、小さな星になって光る */
          FX.twinkle(U.clamp(b.x, 20, V.W - 20), 24 + Math.random() * 40);
          balloons.splice(i, 1);
        }
      } else if (b.st === 'back') {
        b.bt += dt;
        const gp = WH.gpos(b.gi), k = U.easeInOut(Math.min(1, b.bt / 1.3));
        b.x = U.lerp(b.fx, gp.cx + gp.s * 0.4, k); b.y = U.lerp(b.fy, gp.cy - gp.s * 1.3, k);
        if (b.bt > 1.3) { WH.gond[b.gi].flash = 1; FX.sparkle(b.x, b.y, 8, 'catch'); balloons.splice(i, 1); }
      }
    }
  }
  function drawBalloons(ctx) {
    for (const b of balloons) {
      const s = b.s, sw = Math.sin(b.t * 2 + b.ph) * 0.1;
      const rx = s * 0.75, ry = s * 0.92;
      if (b.st === 'up') {
        const gl = 0.25 + 0.15 * Math.sin(b.t * 5);
        ctx.fillStyle = 'rgba(255,255,230,' + gl.toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(b.x, b.y, ry * 1.9, 0, U.TAU); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(240,240,240,0.7)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(b.x, b.y + ry); ctx.quadraticCurveTo(b.x + sw * s * 4, b.y + ry + s * 1.2, b.x - sw * s * 3, b.y + ry + s * 2.4); ctx.stroke();
      ctx.fillStyle = U.rgb(b.c);
      ctx.beginPath(); ctx.ellipse(b.x, b.y, rx, ry, sw, 0, U.TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(b.x - s * 0.15, b.y + ry + s * 0.15); ctx.lineTo(b.x + s * 0.15, b.y + ry + s * 0.15); ctx.lineTo(b.x, b.y + ry - s * 0.05); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.ellipse(b.x - rx * 0.35, b.y - ry * 0.35, rx * 0.22, ry * 0.3, -0.5, 0, U.TAU); ctx.fill();
    }
  }

  /* ---------- 流れ星 ---------- */
  const shooting = [];
  FX.shootingStar = function (x, y) {
    if (shooting.length > 4) return;
    const fromTap = x >= 0;
    if (!fromTap) { x = V.W * (0.1 + Math.random() * 0.8); y = cam.yh * (0.05 + Math.random() * 0.25); }
    const dir = Math.random() < 0.5 ? -1 : 1, sp = 380 + Math.random() * 200;
    shooting.push({ x: x, y: y, vx: dir * sp * 0.85, vy: sp * 0.45, t: 0, life: 0.9 + Math.random() * 0.4 });
    if (!fromTap) A.shoot(0.5);
  };
  function updateShooting(dt) {
    for (let i = shooting.length - 1; i >= 0; i--) {
      const s = shooting[i]; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.t > s.life) { FX.sparkle(s.x, s.y, 2, 'twinkle'); shooting.splice(i, 1); }
    }
  }
  function drawShooting(ctx) {
    if (!shooting.length) return;
    ctx.lineCap = 'round';
    for (const s of shooting) {
      const k = s.t / s.life, a = Math.sin(Math.PI * k);
      const tx = s.x - s.vx * 0.22, ty = s.y - s.vy * 0.22;
      const gr = ctx.createLinearGradient(tx, ty, s.x, s.y);
      gr.addColorStop(0, 'rgba(200,220,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,' + (0.9 * a).toFixed(3) + ')');
      ctx.strokeStyle = gr; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(s.x, s.y); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(s.x, s.y, 1.8, 0, U.TAU); ctx.fill();
    }
  }

  /* ---------- 夕日の光の筋・夕焼けの虹 ---------- */
  let raysT = -99, rainbowT = -99;
  FX.rays = function () { raysT = now(); };
  FX.rainbow = function () { rainbowT = now(); };
  /* やわらかい絵なので 1/4 の細かさで描いて引きのばす（軽くするため） */
  const LS = 0.25;
  let lo = null, lctx = null;
  function drawRaysRainbow(ctx, S) {
    const t = now();
    const ra = t - raysT, rb = t - rainbowT;
    const kr = ra < 12 ? U.sstep(0, 1.5, ra) * (1 - U.sstep(8, 12, ra)) * (1 - U.sstep(0.55, 0.8, S)) : 0;
    const kb = rb < 20 ? U.sstep(0, 2.5, rb) * (1 - U.sstep(15, 20, rb)) : 0;
    if (kr <= 0.01 && kb <= 0.01) return;
    const lw = Math.ceil(V.W * LS) + 1, lh = Math.ceil(cam.yh * LS) + 1;
    if (!lo || lo.width !== lw || lo.height !== lh) { lo = U.canvas(lw, lh); lctx = lo.getContext('2d'); }
    const c = lctx;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, lw, lh);
    c.setTransform(LS, 0, 0, LS, 0, 0); c.globalCompositeOperation = 'lighter';
    if (kr > 0.01) {
      const ox = -V.W * 0.12, oy = cam.yh + V.H * 0.02;
      for (let i = 0; i < 9; i++) {
        const a0 = -0.62 + i * 0.075 + Math.sin(t * 0.25 + i) * 0.012, w = 0.018 + 0.012 * Math.sin(i * 2.3);
        const len = V.W * 1.25;
        const gr = c.createLinearGradient(ox, oy, ox + Math.cos(a0) * len, oy + Math.sin(a0) * len);
        gr.addColorStop(0, 'rgba(255,214,150,' + (0.16 * kr).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,190,140,0)');
        c.fillStyle = gr;
        c.beginPath(); c.moveTo(ox, oy);
        c.lineTo(ox + Math.cos(a0 - w) * len, oy + Math.sin(a0 - w) * len); c.lineTo(ox + Math.cos(a0 + w) * len, oy + Math.sin(a0 + w) * len);
        c.closePath(); c.fill();
      }
    }
    if (kb > 0.01) {
      const cx = V.W * 0.72, cy = cam.yh + V.H * 0.42, R0 = Math.max(V.H * 0.78, V.W * 0.42), bw = Math.max(4, R0 * 0.014);
      const RB = [[255, 80, 80], [255, 160, 60], [255, 230, 80], [100, 220, 100], [80, 160, 255], [110, 100, 230], [170, 90, 220]];
      c.lineWidth = bw * 1.15;
      for (let i = 0; i < RB.length; i++) {
        c.strokeStyle = U.rgb(RB[i], 0.2 * kb);
        c.beginPath(); c.arc(cx, cy, R0 - i * bw, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(lo, 0, 0, lw / LS, lh / LS);
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- 合図の輪（文字のかわり） ---------- */
  let hintT = -9;
  FX.hintFail = function () { hintT = now(); };
  function ring(ctx, x, y, r, a, lw, col) {
    ctx.strokeStyle = 'rgba(' + (col || '255,255,255') + ',' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  function pulse(ctx, x, y, r0, t, col, k) {
    for (let i = 0; i < 2; i++) {
      const u = (t * 0.9 + i * 0.5) % 1;
      ring(ctx, x, y, r0 * (0.8 + u * 0.9), 0.55 * k * Math.sin(u * Math.PI), 3, col);
    }
  }
  function drawHints(ctx) {
    const Gm = GM(); if (!Gm) return;
    const t = now(), F = Gm.fail, boost = t - hintT < 2.5 ? 1.6 : 1;
    if (F && F.type === 'safety') {
      if (!F.ready) {
        for (let i = 0; i < WH.NG; i++) {
          const gd = WH.gond[i];
          if (gd.wob <= 0 && Math.abs(gd.tiltT) < 0.01) continue;
          const gp = WH.gpos(i);
          pulse(ctx, gp.cx, gp.cy, gp.s * 2.6, t + i * 0.13, '255,236,170', Math.min(1, boost * 0.8));
          /* くらくら（小さなうずまき） */
          ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.3;
          ctx.beginPath();
          for (let k = 0; k <= 16; k++) { const a = k / 16 * U.TAU * 1.6 + t * 5, rr = gp.s * (0.15 + 0.5 * k / 16); const x = gp.cx + Math.cos(a) * rr, y = gp.cy - gp.s * 3.4 + Math.sin(a) * rr * 0.6; if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
          ctx.stroke();
        }
      } else {
        const L = WH.lamp;
        pulse(ctx, L.hx, L.hy + L.hr * 1.5, Math.max(28, L.hr * 3), t, '160,255,190', 1);
      }
    } else if (F && F.type === 'heat') {
      const hb = WH.hub();
      pulse(ctx, hb.x, hb.y, hb.r * 0.22, t, '255,230,200', Math.min(1, 0.7 * boost));
    }
    /* 寝ぼけた明かりの区画 */
    const Ls = WH.lights;
    if (Ls.dark && !F) {
      for (let s = 0; s < 8; s++) {
        if (!Ls.dark[s]) continue;
        const p = WH.pt(0.72, WH.angle + (s + 0.5) / 8 * U.TAU);
        pulse(ctx, p.x, p.y, p.s * 3.5, t + s * 0.21, '255,240,200', 0.55);
      }
    }
    /* 長押し中：てっぺんのゴンドラと、たまっていく輪 */
    const H = Gm.hold;
    if (H && H.gi >= 0 && Math.abs(Gm.spd) < 0.05) {
      const gp = WH.gpos(H.gi), r = gp.s * 3.3;
      const gr = ctx.createRadialGradient(gp.cx, gp.cy, r * 0.3, gp.cx, gp.cy, r * 1.4);
      gr.addColorStop(0, 'rgba(255,240,200,0.3)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = gr; ctx.fillRect(gp.cx - r * 1.4, gp.cy - r * 1.4, r * 2.8, r * 2.8);
      const TH = [1.0, 2.8, 5.0];
      const prev = H.stage ? TH[H.stage - 1] : 0, nx = TH[Math.min(2, H.stage)];
      const f = H.stage >= 3 ? 1 : (H.topT - prev) / (nx - prev);
      ring(ctx, gp.cx, gp.cy, r, 0.25, 4, '255,255,255');
      ctx.strokeStyle = 'rgba(255,236,160,0.9)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(gp.cx, gp.cy, r, -Math.PI / 2, -Math.PI / 2 + U.TAU * U.clamp(f, 0, 1)); ctx.stroke();
      /* 段のしるし（小さな点が3つ） */
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i - 1) * 0.42;
        ctx.fillStyle = i < H.stage ? 'rgba(255,236,160,0.95)' : 'rgba(255,255,255,0.3)';
        ctx.beginPath(); ctx.arc(gp.cx + Math.cos(a) * r * 1.32, gp.cy + Math.sin(a) * r * 1.32, 3.5, 0, U.TAU); ctx.fill();
      }
    }
  }

  /* ---------- 進める・描く ---------- */
  FX.update = function (dt) {
    updateFireworks();
    updatePuffs(dt);
    updateSparks(dt);
    updateBalloons(dt);
    updateShooting(dt);
  };
  /* 空の層（遠くの山より奥）：虹・光の筋・流れ星・花火 */
  FX.drawSky = function (ctx, S) {
    drawRaysRainbow(ctx, S);
    drawShooting(ctx);
    drawFireworks(ctx);
  };
  /* 観覧車の前（池にうつる）：湯気 */
  FX.drawMid = function (ctx) { drawPuffs(ctx); };
  /* いちばん前：きらきら・風船・合図 */
  FX.drawTop = function (ctx) {
    drawBalloons(ctx);
    drawSparks(ctx);
    drawHints(ctx);
  };
  FX.counts = () => ({ rockets: rockets.length, bursts: bursts.length, puffs: puffs.length, sparks: sparks.length, balloons: balloons.length, shooting: shooting.length, queue: queue.length });
})(window);
