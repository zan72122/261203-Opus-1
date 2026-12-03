/* 天文台の望遠鏡 — 接眼レンズの視界
   どこへ向けたか・いつ（夕方/夜）・どんな状態（ピント・筒のゆれ・シャッター）でのぞいたかで、見えるものが変わる。
   シーン：土星／月（うさぎ）／太陽（まぶしい → フィルターで黒点）／蟻の行列／コオロギ／花畑とチョウ／夜の花と露／
          小鳥／フクロウ／星（流れ星）／昼の空／町とねこ／くるくる（星のうずまき）／閉じたまま（シャッターの内がわ）。
   シャッターが半分しか開いていないと、視界の半分がシャッターでかくれる。
   上下にこするとピント。さわらなければ、ひとりでに「ふつう」まで合う。自分で合わせると大成功、合わせすぎるとまたぼける。
   座標：シーンは単位円（-1..1、y は下向き）で描き、小さな絵に縮めて重ねることでぼかす。 */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view, SAT = OB.saturn, SKY = OB.sky;
  var EY = OB.eye = {};
  var TAU = U.TAU, PI = Math.PI;
  function AU() { return OB.audio; }
  function G0() { return OB.game; }

  /* ---------- 小道具 ---------- */
  function ell(c, x, y, rx, ry, rot, col) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot || 0, 0, TAU); c.fill(); }
  function dot(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, Math.abs(r), 0, TAU); c.fill(); }
  function glow(c, x, y, r, rgb, a) {
    var gr = c.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(' + rgb + ',' + a.toFixed(3) + ')');
    gr.addColorStop(0.5, 'rgba(' + rgb + ',' + (a * 0.35).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function line(c, pts, col, w) {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath();
    for (var i = 0; i < pts.length; i += 2) c[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]);
    c.stroke();
  }
  function vgrad(c, top, bot, y0, y1) { var gr = c.createLinearGradient(0, y0 === undefined ? -1 : y0, 0, y1 === undefined ? 1 : y1); gr.addColorStop(0, top); gr.addColorStop(1, bot); return gr; }
  function fill(c, style) { c.fillStyle = style; c.fillRect(-1.05, -1.05, 2.1, 2.1); }
  function bokeh(c, r, n, cols, rmin, rmax, amin, amax) {
    for (var i = 0; i < n; i++) {
      var x = r() * 2.2 - 1.1, y = r() * 2.2 - 1.1, rr = rmin + r() * (rmax - rmin);
      glow(c, x, y, rr, cols[Math.floor(r() * cols.length)], amin + r() * (amax - amin));
    }
  }

  /* ---------- 絵を描く場所（くっきり・ぼけ2段） ---------- */
  var N = 0, off, ox, b1, b2;
  function ensure(n) {
    if (n === N) return;
    N = n; off = U.canvas(n, n); ox = off.getContext('2d');
    b1 = U.canvas(Math.max(8, Math.round(n / 6)), Math.max(8, Math.round(n / 6)));
    b2 = U.canvas(Math.max(4, Math.round(n / 18)), Math.max(4, Math.round(n / 18)));
  }
  function unit(c, n) { c.setTransform(n / 2, 0, 0, n / 2, n / 2, n / 2); }
  function shrinkTo(dst, src) {
    var x = dst.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in x) x.imageSmoothingQuality = 'medium';
    x.drawImage(src, 0, 0, dst.width, dst.height);
  }

  /* ---------- シーン ---------- */
  var SC = {};

  /* 昼の空：雲と、ときどき鳥 */
  SC.sky = {
    init: function (v, r) {
      v.clouds = []; for (var i = 0; i < 3; i++) v.clouds.push({ x: r() * 2 - 1, y: r() * 1.2 - 0.6, s: 0.25 + r() * 0.3, n: 5 + Math.floor(r() * 4), sd: r() * 100 });
      v.birds = []; v.nextBird = 1.5 + r() * 2;
    },
    update: function (v, dt) {
      v.nextBird -= dt;
      if (v.nextBird <= 0) { addBird(v, Math.random() * 1.2 - 0.6, 1); v.nextBird = 4 + Math.random() * 5; }
      for (var i = v.birds.length - 1; i >= 0; i--) { var b = v.birds[i]; b.t += dt; b.x += b.vx * dt; if (b.x > 1.4 || b.x < -1.4) v.birds.splice(i, 1); }
    },
    draw: function (c, v, t, G) {
      var p = SKY.pal(G.S);
      fill(c, vgrad(c, U.css(U.mix3(p.up, p.zen, 0.3)), U.css(U.mix3(p.mid, p.low, v.tg.low ? 0.8 : 0.3))));
      var glowc = U.mix3([1, 1, 1], p.glow, 0.35 * (1 - G.S));
      for (var i = 0; i < v.clouds.length; i++) {
        var cl = v.clouds[i], cx = ((cl.x + t * 0.025 + 1.6) % 3.2) - 1.6, rr = U.rng(cl.sd | 0);
        for (var k = 0; k < cl.n; k++) glow(c, cx + (rr() - 0.5) * cl.s * 2.2, cl.y + (rr() - 0.5) * cl.s * 0.6, cl.s * (0.5 + rr() * 0.5), Math.round(glowc[0] * 255) + ',' + Math.round(glowc[1] * 255) + ',' + Math.round(glowc[2] * 255), 0.55);
      }
      drawBirds(c, v, t, 'rgba(40,40,55,0.85)');
    },
    tap: function (v, x, y) { addBird(v, y, v.taps >= 3 ? 3 : 1); if (AU()) AU().chirp(); }
  };
  function addBird(v, y, n) { for (var i = 0; i < n; i++) v.birds.push({ x: -1.3 - i * 0.18, y: y + (i % 2) * 0.08, vx: 0.45 + Math.random() * 0.1, t: Math.random() * 3, s: 0.05 + Math.random() * 0.02 }); }
  function drawBirds(c, v, t, col) {
    if (!v.birds || !v.birds.length) return;
    c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = 0.012; c.beginPath();
    for (var i = 0; i < v.birds.length; i++) {
      var b = v.birds[i], f = Math.sin(b.t * 10) * b.s * 0.7, w = b.s, y = b.y + Math.sin(b.t * 2) * 0.03;
      c.moveTo(b.x - w, y - f); c.quadraticCurveTo(b.x - w * 0.4, y - f * 0.3 - w * 0.25, b.x, y);
      c.quadraticCurveTo(b.x + w * 0.4, y - f * 0.3 - w * 0.25, b.x + w, y - f);
    }
    c.stroke();
  }

  /* 星：いろいろな色の星。明るい星は十字の光すじ（筒の中の支え）で、低いと色がちらちら。ときどき流れ星 */
  var SCOL = ['200,215,255', '255,255,255', '255,240,210', '255,205,160'];
  SC.stars = {
    init: function (v, r) {
      v.st = [];
      var n = 150 + Math.floor(r() * 80);
      for (var i = 0; i < n; i++) v.st.push({ x: r() * 2.2 - 1.1, y: r() * 2.2 - 1.1, m: Math.pow(r(), 2.4), col: Math.floor(r() * 4), ph: r() * 50 });
      v.metAt = r() < 0.3 ? 2.5 + r() * 4 : -1; v.met = null;
      v.center = v.tg.id === 'star';
    },
    update: function (v, dt, G) {
      if (v.metAt > 0 && v.t > v.metAt && !v.met) startMeteor(v);
      if (v.met) { v.met.t += dt; if (v.met.t > 1.1) v.met = null; }
    },
    draw: function (c, v, t, G) {
      var gr = c.createRadialGradient(0, 0, 0, 0, 0, 1.2);
      gr.addColorStop(0, '#0b0f1c'); gr.addColorStop(1, '#05070e');
      fill(c, gr);
      var wash = 1 - U.sstep(0.35, 0.8, G.S);
      if (wash > 0.01) { c.globalAlpha = wash * 0.8; fill(c, '#2a3c6c'); c.globalAlpha = 1; }
      var vis = 1 - wash * 0.85, boost = 1 + 0.4 * SKY.boost;
      for (var i = 0; i < v.st.length; i++) {
        var s = v.st[i], a = (0.25 + 0.75 * s.m) * vis * boost * (0.8 + 0.2 * Math.sin(t * 3 + s.ph));
        if (s.m > 0.75) glow(c, s.x, s.y, 0.012 + 0.03 * s.m, SCOL[s.col], Math.min(1, a));
        else { c.fillStyle = 'rgba(' + SCOL[s.col] + ',' + Math.min(1, a).toFixed(3) + ')'; c.fillRect(s.x - 0.004, s.y - 0.004, 0.008, 0.008); }
      }
      if (v.center) {
        var col = v.tg.low ? SCOL[Math.floor((t * 7) % 4)] : SCOL[v.tg.col || 1];
        if (v.tg.low && Math.sin(t * 23) > 0.5) col = '170,255,210';
        var tw = v.tg.low ? 0.7 + 0.3 * Math.sin(t * 17) * Math.sin(t * 7.3) : 1;
        glow(c, 0, 0, 0.16, col, 0.5 * tw * vis);
        glow(c, 0, 0, 0.05, '255,255,255', 0.95 * vis);
        c.globalCompositeOperation = 'lighter';
        for (var k = 0; k < 4; k++) {
          var a2 = k * PI / 2 + 0.3, L2 = 0.42 * tw;
          var lg = c.createLinearGradient(0, 0, Math.cos(a2) * L2, Math.sin(a2) * L2);
          lg.addColorStop(0, 'rgba(' + col + ',' + (0.7 * vis).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(' + col + ',0)');
          c.strokeStyle = lg; c.lineWidth = 0.008; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a2) * L2, Math.sin(a2) * L2); c.stroke();
        }
        c.globalCompositeOperation = 'source-over';
      }
      if (v.met) {
        var m = v.met, k2 = m.t / 1.1, hx = m.x + m.vx * m.t, hy = m.y + m.vy * m.t, tl = Math.min(m.t, 0.35);
        var a3 = Math.sin(PI * Math.min(1, k2 * 1.1));
        var lg2 = c.createLinearGradient(hx - m.vx * tl, hy - m.vy * tl, hx, hy);
        lg2.addColorStop(0, 'rgba(200,225,255,0)'); lg2.addColorStop(1, 'rgba(255,255,255,' + a3.toFixed(3) + ')');
        c.strokeStyle = lg2; c.lineWidth = 0.018; c.lineCap = 'round';
        c.beginPath(); c.moveTo(hx - m.vx * tl, hy - m.vy * tl); c.lineTo(hx, hy); c.stroke();
        glow(c, hx, hy, 0.06, '255,250,230', a3);
      }
    },
    tap: function (v) {
      if (AU()) AU().twinkle();
      if (v.taps >= 3 && !v.metDone) startMeteor(v);
    }
  };
  function startMeteor(v) {
    v.metAt = -1; v.metDone = true;
    var a = 0.5 + Math.random() * 0.5;
    v.met = { x: -0.9 + Math.random() * 0.6, y: -0.8 + Math.random() * 0.4, vx: Math.cos(a) * 1.7, vy: Math.sin(a) * 1.7, t: 0 };
    if (AU()) AU().meteor();
    G0().found('meteor', 1);
  }

  /* 月：形は夜ごとにかわる。3回さわると、うさぎがぴょんぴょん */
  var moonCache = {};
  function moonTex(ph) {
    var key = Math.round(ph * 20);
    if (moonCache[key]) return moonCache[key];
    var S = 400, r = 190, c0 = U.canvas(S, S), x = c0.getContext('2d'), rr = U.rng(77);
    x.translate(S / 2, S / 2);
    var gr = x.createRadialGradient(-r * 0.2, -r * 0.2, 0, 0, 0, r);
    gr.addColorStop(0, '#f1ecdf'); gr.addColorStop(0.8, '#ddd6c6'); gr.addColorStop(1, '#bdb6a6');
    x.fillStyle = gr; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill();
    x.save(); x.beginPath(); x.arc(0, 0, r, 0, TAU); x.clip();
    var M = SKY.MARIA, i;
    for (i = 0; i < M.length; i++) { var m = M[i]; ell(x, m[0] * r, m[1] * r, m[2] * r * 1.15, m[3] * r * 1.15, m[4], 'rgba(130,122,108,0.28)'); ell(x, m[0] * r, m[1] * r, m[2] * r, m[3] * r, m[4], 'rgba(120,112,98,0.42)'); }
    for (i = 0; i < 70; i++) {
      var a = rr() * TAU, d = Math.sqrt(rr()) * r * 0.95, cr = r * (0.012 + Math.pow(rr(), 3) * 0.08);
      var cx = Math.cos(a) * d, cy = Math.sin(a) * d;
      dot(x, cx, cy, cr, 'rgba(110,104,94,0.32)');
      x.strokeStyle = 'rgba(255,255,245,0.45)'; x.lineWidth = Math.max(1, cr * 0.25);
      x.beginPath(); x.arc(cx, cy, cr, -PI * 0.35, PI * 0.45); x.stroke();
      x.strokeStyle = 'rgba(70,64,58,0.35)'; x.beginPath(); x.arc(cx, cy, cr * 0.9, PI * 0.65, PI * 1.45); x.stroke();
    }
    x.restore();
    var out = U.canvas(S, S), o = out.getContext('2d');
    o.save(); o.translate(S / 2, S / 2); SKY.litPath(o, r, ph); o.clip(); o.translate(-S / 2, -S / 2); o.drawImage(c0, 0, 0); o.restore();
    /* 地球照（かげの側のうすい明かり）は、空が暗いときだけ見える */
    moonCache[key] = { lit: out, full: c0 };
    return moonCache[key];
  }
  SC.moon = {
    init: function (v) { v.cv = moonTex(SKY.phase); v.rab = null; },
    update: function (v, dt) {
      if (v.rab) { v.rab.t += dt; var hop = Math.floor(v.rab.t / 0.55); if (hop !== v.rab.h) { v.rab.h = hop; if (AU()) AU().boing(); } if (v.rab.t > 5) v.rab = null; }
    },
    draw: function (c, v, t, G) {
      var p = SKY.pal(G.S), dark = U.sstep(0.3, 0.8, G.S);
      fill(c, U.css(U.mix3(U.mix3(p.up, p.zen, 0.5), [0.02, 0.025, 0.05], dark)));
      var ph = SKY.phase, mx = ph < 0.5 ? -0.2 : 0, R = 0.66;
      glow(c, mx, 0.04, R * 1.6, '255,245,220', 0.1 + 0.14 * ph * dark);
      c.globalAlpha = (ph < 0.45 ? 0.13 : 0.04) * dark;
      if (c.globalAlpha > 0.005) c.drawImage(v.cv.full, mx - R, 0.04 - R, R * 2, R * 2);
      c.globalAlpha = 1;
      c.drawImage(v.cv.lit, mx - R, 0.04 - R, R * 2, R * 2);
      if (v.rab) drawRabbit(c, v, mx, 0.04, R, ph);
    },
    tap: function (v, x, y) {
      if (v.taps >= 3 && !v.rab) { v.rab = { t: 0, h: -1 }; G0().found('rabbit', 1); }
      else if (AU()) AU().twinkle();
    }
  };
  function drawRabbit(c, v, mx, my, R, ph) {
    var u = v.rab.t / 5, hop = (v.rab.t % 0.55) / 0.55;
    var x0 = ph < 0.5 ? mx + R * 0.25 : mx - R * 0.55, x1 = ph < 0.5 ? mx + R * 0.85 : mx + R * 0.55;
    var x = U.lerp(x0, x1, u), y = my + R * 0.35 - Math.sin(PI * hop) * R * 0.16;
    var a = Math.sin(PI * Math.min(1, u * 1.2)) * 0.9;
    c.save(); c.translate(x, y); c.scale(R * 0.11, R * 0.11); c.rotate(-0.25 + hop * 0.5);
    c.globalAlpha = a;
    var col = 'rgba(255,255,250,0.95)';
    ell(c, 0, 0, 1.1, 0.75, 0, col);           /* からだ */
    ell(c, 0.95, -0.55, 0.55, 0.48, 0, col);   /* あたま */
    ell(c, 0.85, -1.35, 0.17, 0.62, -0.25, col); ell(c, 1.15, -1.3, 0.17, 0.6, 0.15, col);   /* 耳 */
    dot(c, -1.05, -0.15, 0.3, col);            /* しっぽ */
    ell(c, 0.4, 0.62, 0.35, 0.16, 0, col);
    dot(c, 1.15, -0.62, 0.08, 'rgba(120,90,90,0.9)');
    c.restore(); c.globalAlpha = 1;
  }

  /* 太陽：まぶしくて白くなる（やさしく）。フィルターをタップすると、黒点が見える */
  var sunCv = null;
  function sunTex() {
    if (sunCv) return sunCv;
    var S = 400, r = 190, c0 = U.canvas(S, S), x = c0.getContext('2d'), rr = U.rng(13);
    x.translate(S / 2, S / 2);
    var gr = x.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, '#fff2c2'); gr.addColorStop(0.55, '#ffd27a'); gr.addColorStop(0.85, '#f9a548'); gr.addColorStop(1, '#e0702a');
    x.fillStyle = gr; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill();
    x.save(); x.beginPath(); x.arc(0, 0, r, 0, TAU); x.clip();
    for (var i = 0; i < 900; i++) {
      var a = rr() * TAU, d = Math.sqrt(rr()) * r, s = 1.5 + rr() * 2.5;
      x.fillStyle = rr() < 0.5 ? 'rgba(255,250,220,0.18)' : 'rgba(170,80,20,0.12)';
      x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, s, 0, TAU); x.fill();
    }
    [[-60, -30, 16], [-30, -20, 9], [-80, -45, 6], [70, 40, 12], [88, 50, 6], [10, 95, 7]].forEach(function (s) {
      ell(x, s[0], s[1], s[2] * 1.9, s[2] * 1.5, 0.3, 'rgba(150,70,25,0.75)');
      ell(x, s[0], s[1], s[2], s[2] * 0.8, 0.3, 'rgba(45,20,8,0.95)');
    });
    x.restore();
    sunCv = c0; return c0;
  }
  SC.sun = {
    init: function (v) { v.glare = 0; v.filter = false; v.filterT = 0; v.birds = []; v.noGrade = true; },
    enter: function (v) { if (AU()) AU().glare(); },
    update: function (v, dt) {
      if (!v.filter) { v.glare = Math.min(1, v.glare + dt / 0.9); if (v.glare > 0.8 && !v.glared) { v.glared = true; G0().found('glare', 1); } }
      else { v.filterT = Math.min(1, v.filterT + dt / 0.9); v.glare = Math.max(0, v.glare - dt / 0.9); if (v.filterT >= 1) v.noGrade = false; }
      for (var i = v.birds.length - 1; i >= 0; i--) { var b = v.birds[i]; b.t += dt; b.x += b.vx * dt; if (b.x > 1.4) v.birds.splice(i, 1); }
    },
    draw: function (c, v, t) {
      /* まぶしい空 */
      if (v.filterT < 1) {
        var gr = c.createRadialGradient(0.1, 0.1, 0, 0, 0, 1.3);
        gr.addColorStop(0, '#fffdf3'); gr.addColorStop(0.5, '#fff1cc'); gr.addColorStop(1, '#ffdca0');
        fill(c, gr);
      }
      if (v.filter) {
        /* 黒いフィルターが広がって、その中に太陽 */
        var fe = U.easeOut(v.filterT), fr = U.lerp(0.22, 1.5, fe);
        c.save(); c.beginPath(); c.arc(U.lerp(0.5, 0, fe), U.lerp(0.55, 0, fe), fr, 0, TAU); c.clip();
        fill(c, '#070503');
        var cv = sunTex(), R = 0.74, strips = 14, sh = cv.height / strips;
        c.save(); c.translate(0, 0.04); c.scale(1, 0.95);
        for (var i = 0; i < strips; i++) {
          var wob = Math.sin(t * 3.1 + i * 0.9) * 0.008;
          c.drawImage(cv, 0, i * sh, cv.width, sh + 1, -R + wob, -R + i * sh / cv.height * 2 * R, 2 * R, 2 * R / strips + 0.004);
        }
        c.restore();
        drawBirds(c, v, t, 'rgba(10,6,4,0.95)');
        c.restore();
      }
      if (!v.filter && v.t > 0.7) {
        /* フィルター（黒いガラス）：ぷかぷか。さわってね */
        var bob = Math.sin(t * 2.4) * 0.025, a = U.sstep(0.7, 1.2, v.t);
        c.globalAlpha = a;
        ell(c, 0.58, 0.62 + bob, 0.05, 0.06, 0.6, '#5a5048');
        dot(c, 0.5, 0.55 + bob, 0.2, '#1d1712');
        dot(c, 0.5, 0.55 + bob, 0.17, '#2b221b');
        ell(c, 0.44, 0.49 + bob, 0.06, 0.03, -0.7, 'rgba(255,255,255,0.35)');
        c.strokeStyle = 'rgba(255,200,120,' + (0.5 + 0.4 * Math.sin(t * 4)).toFixed(3) + ')'; c.lineWidth = 0.012;
        c.beginPath(); c.arc(0.5, 0.55 + bob, 0.23 + 0.02 * Math.sin(t * 4), 0, TAU); c.stroke();
        c.globalAlpha = 1;
      }
      /* まぶしさ：白い光がふわっと（こわくない、あたたかい白） */
      var gl = v.glare * (1 - v.filterT);
      if (gl > 0.01) {
        var wg = c.createRadialGradient(0, 0, 0, 0, 0, 1.3);
        wg.addColorStop(0, 'rgba(255,255,252,' + (0.95 * gl).toFixed(3) + ')'); wg.addColorStop(1, 'rgba(255,248,225,' + (0.75 * gl).toFixed(3) + ')');
        c.fillStyle = wg; c.fillRect(-1.05, -1.05, 2.1, 2.1);
        if (!v.filter && v.t > 0.7) {
          c.globalAlpha = U.sstep(0.7, 1.2, v.t) * 0.9;
          dot(c, 0.5, 0.55 + Math.sin(t * 2.4) * 0.025, 0.17, '#2b221b');
          c.globalAlpha = 1;
        }
      }
    },
    tap: function (v) {
      if (!v.filter) { v.filter = true; if (AU()) AU().filter(); G0().logEv('filter'); }
      else { v.birds.push({ x: -1.3, y: -0.1 + Math.random() * 0.3, vx: 0.6, t: 0, s: 0.07 }); if (AU()) AU().chirp(); }
    }
  };

  /* 蟻の行列：えさを運んでいく。さわると、ちらばってまた並ぶ。3回で角砂糖を落とす */
  function antPathY(x) { return 0.12 * Math.sin(x * 2.2 + 0.6) + 0.05 * Math.sin(x * 5.1) + 0.1; }
  function drawAnt(c, x, y, ang, s, ph, carry, night) {
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(s, s);
    var body = night ? '#1a120e' : '#2a1a12';
    c.strokeStyle = body; c.lineWidth = 0.07; c.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      var bx = 0.12 * (i - 1);
      for (var sd = -1; sd <= 1; sd += 2) {
        var sw = Math.sin(ph + i * 2.1 + (sd > 0 ? PI : 0)) * 0.35;
        c.beginPath(); c.moveTo(bx, 0); c.lineTo(bx + 0.15 * (i - 1) + sw * 0.4, sd * 0.38); c.lineTo(bx + 0.28 * (i - 1) + sw * 0.7, sd * 0.62); c.stroke();
      }
    }
    ell(c, -0.6, 0, 0.42, 0.3, 0, body);
    ell(c, -0.05, 0, 0.27, 0.15, 0, body);
    dot(c, 0.4, 0, 0.21, body);
    ell(c, -0.68, -0.12, 0.14, 0.06, -0.2, 'rgba(255,230,200,0.35)');
    c.lineWidth = 0.05; c.beginPath();
    c.moveTo(0.52, -0.08); c.quadraticCurveTo(0.7, -0.35, 0.9, -0.3);
    c.moveTo(0.52, 0.08); c.quadraticCurveTo(0.7, 0.35, 0.9, 0.3); c.stroke();
    if (carry === 'crumb') ell(c, 0.82, 0, 0.2, 0.15, 0.4, '#d9b77e');
    else if (carry === 'petal') ell(c, 0.85, 0, 0.32, 0.16, 0.3, '#f4a9c4');
    else if (carry === 'seed') ell(c, 0.8, 0, 0.18, 0.1, 0, '#6b4a2a');
    c.restore();
  }
  SC.ants = {
    init: function (v, r) {
      v.ants = [];
      var carries = ['seed', 'none', 'petal', 'none', 'sugar', 'sugar', 'none', 'crumb', 'none', 'crumb', 'none'];
      for (var i = 0; i < 11; i++) v.ants.push({ u0: i * 0.105 + r() * 0.02, c: carries[i], ph: r() * 9 });
      v.scat = null; v.drop = null;
    },
    bg: function (c, v, r) {
      var gr = c.createRadialGradient(0.2, -0.3, 0.1, 0, 0, 1.4);
      gr.addColorStop(0, '#8a6c48'); gr.addColorStop(1, '#4f3c28');
      fill(c, gr);
      for (var i = 0; i < 26; i++) {
        var x = r() * 2.2 - 1.1, y = r() * 2.2 - 1.1, s = 0.02 + r() * 0.06;
        if (Math.abs(y - antPathY(x)) < 0.1) continue;
        ell(c, x, y, s, s * 0.7, r() * 3, 'rgba(' + (120 + r() * 40 | 0) + ',' + (110 + r() * 30 | 0) + ',' + (95 + r() * 25 | 0) + ',0.9)');
        ell(c, x - s * 0.3, y - s * 0.3, s * 0.35, s * 0.2, 0, 'rgba(255,245,220,0.25)');
      }
      /* 落ち葉 */
      c.save(); c.translate(0.55, -0.5); c.rotate(0.6);
      ell(c, 0, 0, 0.2, 0.09, 0, '#c8642a'); c.strokeStyle = '#8a3a14'; c.lineWidth = 0.01; c.beginPath(); c.moveTo(-0.2, 0); c.lineTo(0.22, 0); c.stroke();
      c.restore();
      c.lineCap = 'round';
      for (i = 0; i < 70; i++) {
        var gx = r() * 2.2 - 1.1, gy = r() < 0.5 ? -0.75 - r() * 0.4 : 0.7 + r() * 0.4, h = 0.1 + r() * 0.2;
        c.strokeStyle = 'rgba(' + (60 + r() * 50 | 0) + ',' + (100 + r() * 50 | 0) + ',' + (40 + r() * 20 | 0) + ',0.9)'; c.lineWidth = 0.008 + r() * 0.01;
        c.beginPath(); c.moveTo(gx, gy + h * 0.5); c.quadraticCurveTo(gx + (r() - 0.5) * 0.1, gy, gx + (r() - 0.5) * 0.15, gy - h * 0.5); c.stroke();
      }
      /* 夕日のあたたかい光 */
      var lg = c.createLinearGradient(1, -1, -1, 1);
      lg.addColorStop(0, 'rgba(255,190,110,0.28)'); lg.addColorStop(1, 'rgba(255,190,110,0)');
      fill(c, lg);
    },
    update: function (v, dt) {
      if (v.scat) { v.scat.t += dt; if (v.scat.t > 2.4) v.scat = null; }
      if (v.drop) { v.drop.t += dt; if (v.drop.t > 7) v.drop = null; }
    },
    draw: function (c, v, t) {
      var sugarPos = null;
      for (var i = 0; i < v.ants.length; i++) {
        var a = v.ants[i], u = (t * 0.05 + a.u0) % 1.3, x = -1.15 + u * 2.3, y = antPathY(x);
        var ang = Math.atan((antPathY(x + 0.01) - y) / 0.01);
        if (v.scat) {
          var dx = x - v.scat.x, dy = y - v.scat.y, d = Math.sqrt(dx * dx + dy * dy) || 1, env = Math.sin(PI * Math.min(1, v.scat.t / 2.4));
          var amt = v.scat.k * 0.3 * env * (v.scat.k > 1.5 ? 1 : Math.exp(-d * 2.2));
          x += dx / d * amt + Math.sin(i * 3.1) * amt * 0.4; y += dy / d * amt + Math.cos(i * 2.3) * amt * 0.4;
          ang += Math.sin(t * 9 + i) * env * 0.8;
        }
        var carry = a.c;
        if (carry === 'sugar') { if (v.drop) carry = 'none'; else if (!sugarPos) sugarPos = { x: x, y: y, ang: ang }; carry = 'none'; }
        drawAnt(c, x, y, ang, 0.1, t * 15 + a.ph, carry);
      }
      var sp = v.drop ? v.drop : sugarPos;
      if (sp) {
        c.save(); c.translate(sp.x + (v.drop ? 0 : 0.085), sp.y + (v.drop ? 0 : Math.sin(sp.ang || 0) * 0.085)); c.rotate(sp.ang || 0.2);
        c.fillStyle = '#fbfaf5'; c.fillRect(-0.05, -0.05, 0.1, 0.1);
        c.fillStyle = 'rgba(210,205,195,0.9)'; c.fillRect(-0.05, 0.02, 0.1, 0.03);
        c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(-0.04, -0.045, 0.03, 0.02);
        c.restore();
      }
    },
    tap: function (v, x, y) {
      var big = v.taps >= 3;
      v.scat = { x: x, y: y, t: 0, k: big ? 2.2 : 1 };
      if (big && !v.drop) {
        var u = (v.t * 0.05 + v.ants[4].u0) % 1.3, sx = -1.15 + u * 2.3;
        v.drop = { x: sx + 0.05, y: antPathY(sx) + 0.03, t: 0, ang: 0.3 };
      }
      if (AU()) AU().patter();
    }
  };

  /* コオロギ（夜の地面）：羽をふるわせて歌う。さわると、ぴょん。3回で、とびのいて友だちが歌う */
  function drawCricket(c, x, y, s, flip, t, sing, jump) {
    c.save(); c.translate(x, y); c.scale(s * flip, s);
    var body = '#2d2014', dark = '#1a120a';
    c.strokeStyle = dark; c.lineCap = 'round';
    c.lineWidth = 0.05; c.beginPath(); c.moveTo(-0.25, 0.1); c.lineTo(-0.4, 0.35); c.moveTo(-0.05, 0.12); c.lineTo(-0.08, 0.38); c.stroke();
    /* うしろ足（大きなもも） */
    c.save(); c.translate(0.3, 0.05); c.rotate(-0.5 - jump * 0.6);
    ell(c, 0.22, 0, 0.3, 0.1, 0, body);
    c.lineWidth = 0.045; c.beginPath(); c.moveTo(0.5, 0); c.lineTo(0.1 + jump * 0.4, 0.45); c.stroke();
    c.restore();
    ell(c, 0.15, 0, 0.45, 0.17, 0, body);
    c.save(); c.translate(-0.15, -0.05); c.rotate(sing ? -0.12 - Math.abs(Math.sin(t * 38)) * 0.12 : -0.04);
    ell(c, 0.32, 0, 0.42, 0.13, 0, '#4a3420');
    c.strokeStyle = 'rgba(160,120,70,0.6)'; c.lineWidth = 0.012;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0.7, -0.02); c.moveTo(0.1, -0.05); c.lineTo(0.6, 0.05); c.stroke();
    c.restore();
    dot(c, -0.38, -0.02, 0.15, dark);
    dot(c, -0.44, -0.06, 0.03, 'rgba(255,220,200,0.7)');
    c.strokeStyle = 'rgba(70,50,30,0.95)'; c.lineWidth = 0.014;
    c.beginPath(); c.moveTo(-0.48, -0.1); c.quadraticCurveTo(-0.6, -0.6, 0.4, -0.75 + Math.sin(t * 2) * 0.05);
    c.moveTo(-0.46, -0.12); c.quadraticCurveTo(-0.3, -0.7, 0.7, -0.55 + Math.sin(t * 2.3) * 0.05); c.stroke();
    c.restore();
  }
  SC.cricket = {
    init: function (v) { v.cx = -0.05; v.cy = 0.28; v.hop = null; v.sing = 1; v.notes = []; v.nextNote = 0; v.chirpT = 0.3; v.friend = 0; v.away = false; },
    bg: function (c, v, r) {
      fill(c, vgrad(c, '#14201e', '#0a1110'));
      glow(c, -0.9, 0.9, 1.1, '255,60,40', 0.2);
      glow(c, 0.6, -0.8, 0.9, '120,140,200', 0.12);
      ell(c, -0.02, 0.42, 0.42, 0.12, 0, '#2b302e'); ell(c, -0.1, 0.36, 0.2, 0.04, 0, 'rgba(255,120,100,0.12)');
      c.lineCap = 'round';
      for (var i = 0; i < 90; i++) {
        var gx = r() * 2.2 - 1.1, gy = 0.4 + r() * 0.8, h = 0.25 + r() * 0.5, lean = (r() - 0.5) * 0.3;
        c.strokeStyle = 'rgba(' + (20 + r() * 25 | 0) + ',' + (45 + r() * 35 | 0) + ',' + (35 + r() * 20 | 0) + ',0.95)'; c.lineWidth = 0.01 + r() * 0.012;
        c.beginPath(); c.moveTo(gx, gy + 0.3); c.quadraticCurveTo(gx + lean * 0.4, gy - h * 0.5, gx + lean, gy - h); c.stroke();
      }
      for (i = 0; i < 14; i++) glow(c, r() * 2 - 1, r() * 1.4 - 0.2, 0.012, '220,230,255', 0.6);
    },
    update: function (v, dt) {
      if (v.hop) { v.hop.t += dt; if (v.hop.t > 0.5) { v.cx = v.hop.tx; v.cy = v.hop.ty; v.hop = null; } }
      v.sing = Math.min(1, v.sing + dt / 1.5);
      var singing = v.sing >= 1 && !v.hop;
      if (singing || v.friend > 0.5) {
        v.chirpT -= dt;
        if (v.chirpT <= 0) { if (AU()) AU().cricket(singing ? 3 : 2); v.chirpT = 1.1 + Math.random() * 0.5; }
        v.nextNote -= dt;
        if (v.nextNote <= 0) { v.notes.push({ x: singing ? v.cx - 0.1 : 0.75, y: singing ? v.cy - 0.15 : 0.1, t: 0, s: 0.6 + Math.random() * 0.4 }); v.nextNote = 0.55; }
      }
      if (v.away) v.friend = Math.min(1, v.friend + dt / 1.5);
      for (var i = v.notes.length - 1; i >= 0; i--) { v.notes[i].t += dt; if (v.notes[i].t > 2) v.notes.splice(i, 1); }
    },
    draw: function (c, v, t) {
      var x = v.cx, y = v.cy, jump = 0;
      if (v.hop) { var u = v.hop.t / 0.5; x = U.lerp(v.hop.fx, v.hop.tx, u); y = U.lerp(v.hop.fy, v.hop.ty, u) - Math.sin(PI * u) * 0.35; jump = Math.sin(PI * u); }
      if (x > -1.4 && x < 1.4) drawCricket(c, x, y, 0.3, 1, t, v.sing >= 1 && !v.hop, jump);
      if (v.friend > 0.01) { c.globalAlpha = v.friend; drawCricket(c, 0.62, 0.3, 0.26, -1, t + 1, true, 0); c.globalAlpha = 1; }
      /* 歌（音のしるし） */
      for (var i = 0; i < v.notes.length; i++) {
        var n = v.notes[i], a = Math.sin(PI * Math.min(1, n.t / 2)) * 0.8, nx = n.x + Math.sin(n.t * 3) * 0.05, ny = n.y - n.t * 0.25;
        c.globalAlpha = a; c.save(); c.translate(nx, ny); c.scale(n.s, n.s);
        ell(c, 0, 0, 0.045, 0.035, -0.4, '#ffe9b0');
        c.strokeStyle = '#ffe9b0'; c.lineWidth = 0.012; c.beginPath(); c.moveTo(0.04, 0); c.lineTo(0.04, -0.16); c.quadraticCurveTo(0.1, -0.12, 0.1, -0.06); c.stroke();
        c.restore(); c.globalAlpha = 1;
      }
    },
    tap: function (v, x, y) {
      if (v.hop) return;
      var away = v.taps >= 3 && !v.away;
      var tx = away ? -1.6 : U.clamp(v.cx + (x < v.cx ? 0.25 : -0.25), -0.6, 0.4);
      v.hop = { t: 0, fx: v.cx, fy: v.cy, tx: tx, ty: away ? 0.2 : v.cy };
      v.sing = 0;
      if (away) v.away = true;
      if (AU()) AU().boing();
    }
  };

  /* 花畑（コスモス）とチョウ */
  var FCOL = [['#f6a6c8', '#e2779f'], ['#fbf3f6', '#e9c9d6'], ['#d9427a', '#b02a5e'], ['#f7c1d8', '#e48fb2'], ['#ffffff', '#f0d8e4']];
  function initFlowers(v, r) {
    v.fl = [];
    for (var i = 0; i < 9; i++) {
      var s = 0.1 + r() * 0.14;
      v.fl.push({ x: r() * 1.9 - 0.95, y: r() * 1.3 - 0.55, r: s, col: FCOL[Math.floor(r() * FCOL.length)], ph: r() * 9, rot: r() * 3, sx: 0 });
    }
    v.fl.sort(function (a, b) { return a.r - b.r; });
    for (i = 0; i < v.fl.length; i++) v.fl[i].sx = v.fl[i].x + (r() - 0.5) * 0.3;
  }
  function flowerHead(f, t) { return { x: f.x + Math.sin(t * 1.1 + f.ph) * 0.025, y: f.y + Math.sin(t * 0.9 + f.ph) * 0.01 }; }
  function drawFlower(c, f, t, night, close) {
    var h = flowerHead(f, t);
    c.strokeStyle = night ? '#1f3a2e' : '#4d7a2e'; c.lineWidth = 0.012 + f.r * 0.04;
    c.beginPath(); c.moveTo(f.sx, 1.1); c.quadraticCurveTo(f.sx, h.y + 0.4, h.x, h.y); c.stroke();
    var c1 = f.col[0], c2 = f.col[1];
    if (night) { c1 = U.css(U.mix3(U.hex(c1), [0.35, 0.42, 0.62], 0.55)); c2 = U.css(U.mix3(U.hex(c2), [0.25, 0.3, 0.5], 0.6)); }
    var L2 = f.r * (close ? 0.75 : 1);
    c.save(); c.translate(h.x, h.y); c.rotate(f.rot + Math.sin(t * 0.7 + f.ph) * 0.05);
    if (close) c.scale(1, 0.75);
    for (var k = 0; k < 8; k++) {
      c.save(); c.rotate(k * PI / 4);
      ell(c, L2 * 0.55, 0, L2 * 0.5, L2 * 0.2, 0, c1);
      ell(c, L2 * 0.3, 0, L2 * 0.22, L2 * 0.12, 0, c2);
      c.restore();
    }
    dot(c, 0, 0, f.r * 0.24, night ? '#8a7a3a' : '#f3c623');
    dot(c, -f.r * 0.05, -f.r * 0.05, f.r * 0.1, night ? '#a89a5a' : '#ffe680');
    c.restore();
  }
  function drawButterfly(c, x, y, s, flap, ang, night) {
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(s, s);
    var w1 = night ? '#8a7a6a' : '#f29a2e', w2 = night ? '#6a5a4a' : '#e57a1e', edge = '#2a1a10';
    for (var sd = -1; sd <= 1; sd += 2) {
      c.save(); c.scale(sd * Math.max(0.08, flap), 1);
      ell(c, 0.55, -0.35, 0.6, 0.45, -0.5, edge); ell(c, 0.52, -0.33, 0.5, 0.36, -0.5, w1);
      ell(c, 0.42, 0.35, 0.42, 0.32, 0.5, edge); ell(c, 0.4, 0.33, 0.34, 0.25, 0.5, w2);
      dot(c, 0.8, -0.55, 0.06, '#fff8e8'); dot(c, 0.65, -0.7, 0.05, '#fff8e8');
      c.restore();
    }
    ell(c, 0, 0, 0.08, 0.5, 0, edge);
    c.strokeStyle = edge; c.lineWidth = 0.04; c.beginPath(); c.moveTo(0, -0.45); c.quadraticCurveTo(-0.15, -0.8, -0.25, -0.85); c.moveTo(0, -0.45); c.quadraticCurveTo(0.15, -0.8, 0.25, -0.85); c.stroke();
    c.restore();
  }
  function newBf(v, x, y) { return { x: x, y: y, tx: x, ty: y, rest: 0, ph: Math.random() * 9, next: 0 }; }
  function bfUpdate(v, b, dt, t) {
    b.next -= dt;
    if (b.next <= 0) {
      var f = v.fl[Math.floor(Math.random() * v.fl.length)], h = flowerHead(f, t);
      b.tx = h.x; b.ty = h.y - 0.02; b.next = 2.5 + Math.random() * 2;
    }
    var dx = b.tx - b.x, dy = b.ty - b.y, d = Math.sqrt(dx * dx + dy * dy);
    var sp = Math.min(d, dt * 0.55);
    if (d > 0.001) { b.x += dx / d * sp + Math.sin(t * 5 + b.ph) * 0.004; b.y += dy / d * sp + Math.cos(t * 6.3 + b.ph) * 0.006; }
    b.rest = d < 0.03 ? Math.min(1, b.rest + dt * 2) : Math.max(0, b.rest - dt * 4);
  }
  SC.flowers = {
    init: function (v, r) { initFlowers(v, r); v.bf = newBf(v, 0.6, -0.6); v.bf2 = null; },
    bg: function (c, v, r) {
      fill(c, vgrad(c, '#7f9a52', '#2c4520'));
      bokeh(c, r, 26, ['255,190,215', '255,255,255', '255,150,190', '255,230,150', '160,200,110'], 0.05, 0.16, 0.2, 0.45);
      c.lineCap = 'round';
      for (var i = 0; i < 60; i++) {
        var gx = r() * 2.2 - 1.1, gy = 0.3 + r() * 0.9, h = 0.2 + r() * 0.4;
        c.strokeStyle = 'rgba(' + (50 + r() * 40 | 0) + ',' + (100 + r() * 50 | 0) + ',' + (35 + r() * 20 | 0) + ',0.8)'; c.lineWidth = 0.01;
        c.beginPath(); c.moveTo(gx, gy + 0.3); c.quadraticCurveTo(gx, gy - h * 0.4, gx + (r() - 0.5) * 0.2, gy - h); c.stroke();
      }
      var lg = c.createLinearGradient(1, -1, -1, 1);
      lg.addColorStop(0, 'rgba(255,200,120,0.3)'); lg.addColorStop(1, 'rgba(255,200,120,0)');
      fill(c, lg);
    },
    update: function (v, dt) { bfUpdate(v, v.bf, dt, v.t); if (v.bf2) bfUpdate(v, v.bf2, dt, v.t); },
    draw: function (c, v, t) {
      for (var i = 0; i < v.fl.length; i++) drawFlower(c, v.fl[i], t, false, false);
      [v.bf, v.bf2].forEach(function (b, j) {
        if (!b) return;
        var flap = b.rest > 0.5 ? 0.6 + 0.4 * Math.sin(t * 2 + j) : Math.abs(Math.cos(t * 13 + b.ph));
        drawButterfly(c, b.x, b.y, 0.11, flap, Math.sin(t * 2 + b.ph) * 0.2, false);
      });
    },
    tap: function (v, x, y) {
      v.bf.tx = x; v.bf.ty = y; v.bf.next = 3;
      if (v.taps >= 3 && !v.bf2) { v.bf2 = newBf(v, -1.2, -0.3); v.bf2.tx = x - 0.15; v.bf2.ty = y; v.bf2.next = 3; G0().logEv('bf2'); }
      if (AU()) AU().flutter();
    }
  };

  /* 夜の花：月の光で青白く、つぼみかけ。露がきらきら、ホタルがふわふわ、チョウはねむっている */
  SC.nflowers = {
    init: function (v, r) {
      initFlowers(v, r);
      v.dew = []; for (var i = 0; i < 12; i++) { var f = v.fl[Math.floor(r() * v.fl.length)]; v.dew.push({ f: f, dx: (r() - 0.5) * f.r * 1.2, dy: (r() - 0.5) * f.r * 0.8, ph: r() * 9 }); }
      v.ff = []; for (i = 0; i < 5; i++) v.ff.push({ x: r() * 1.6 - 0.8, y: r() * 1.2 - 0.7, ph: r() * 9 });
      v.drops = []; v.wake = 0;
      var top = v.fl[v.fl.length - 1]; v.sleepF = top;
    },
    bg: function (c, v, r) {
      fill(c, vgrad(c, '#1c2a40', '#0b1418'));
      glow(c, -0.8, -0.9, 1.2, '190,205,255', 0.22);
      bokeh(c, r, 20, ['170,190,240', '200,210,255', '120,150,200'], 0.04, 0.12, 0.1, 0.25);
      c.lineCap = 'round';
      for (var i = 0; i < 60; i++) {
        var gx = r() * 2.2 - 1.1, gy = 0.3 + r() * 0.9, h = 0.2 + r() * 0.4;
        c.strokeStyle = 'rgba(' + (25 + r() * 20 | 0) + ',' + (50 + r() * 30 | 0) + ',' + (50 + r() * 25 | 0) + ',0.85)'; c.lineWidth = 0.01;
        c.beginPath(); c.moveTo(gx, gy + 0.3); c.quadraticCurveTo(gx, gy - h * 0.4, gx + (r() - 0.5) * 0.2, gy - h); c.stroke();
      }
    },
    update: function (v, dt) {
      for (var i = v.drops.length - 1; i >= 0; i--) { var d = v.drops[i]; d.t += dt; if (d.t > 1.6) v.drops.splice(i, 1); }
      v.wake = Math.max(0, v.wake - dt);
    },
    draw: function (c, v, t) {
      var i;
      for (i = 0; i < v.fl.length; i++) drawFlower(c, v.fl[i], t, true, true);
      for (i = 0; i < v.dew.length; i++) {
        var d = v.dew[i], h = flowerHead(d.f, t), tw = Math.pow(Math.max(0, Math.sin(t * 1.7 + d.ph)), 8);
        dot(c, h.x + d.dx, h.y + d.dy, 0.012, 'rgba(220,235,255,0.8)');
        if (tw > 0.05) glow(c, h.x + d.dx, h.y + d.dy, 0.05, '235,245,255', 0.8 * tw);
      }
      for (i = 0; i < v.drops.length; i++) {
        var dr = v.drops[i], u = Math.min(1, dr.t / 0.6);
        if (dr.t < 0.6) dot(c, dr.x, dr.y + u * u * (dr.gy - dr.y), 0.016, 'rgba(220,235,255,0.9)');
        else { var k = (dr.t - 0.6) / 1; c.strokeStyle = 'rgba(220,235,255,' + (0.7 * (1 - k)).toFixed(3) + ')'; c.lineWidth = 0.008; c.beginPath(); c.ellipse(dr.x, dr.gy, 0.03 + k * 0.12, (0.03 + k * 0.12) * 0.3, 0, 0, TAU); c.stroke(); }
      }
      /* ホタル */
      for (i = 0; i < v.ff.length; i++) {
        var f = v.ff[i], fx = f.x + Math.sin(t * 0.5 + f.ph) * 0.15, fy = f.y + Math.sin(t * 0.7 + f.ph * 2) * 0.1;
        var bl = 0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(t * 1.3 + f.ph)), 3);
        glow(c, fx, fy, 0.07, '200,255,120', 0.7 * bl); dot(c, fx, fy, 0.008, 'rgba(240,255,200,' + bl.toFixed(3) + ')');
      }
      /* ねむっているチョウ（羽をとじて）。起こすと少しひらひら */
      var sf = flowerHead(v.sleepF, t), wk = Math.min(1, v.wake);
      if (wk > 0) drawButterfly(c, sf.x + Math.sin(t * 3) * 0.2 * wk, sf.y - 0.12 - wk * 0.25 + Math.sin(t * 4) * 0.05 * wk, 0.1, Math.abs(Math.cos(t * 12)), 0, true);
      else drawButterfly(c, sf.x, sf.y - 0.1, 0.1, 0.1 + 0.04 * Math.sin(t * 0.8), 0.1, true);
    },
    tap: function (v, x, y) {
      if (v.taps >= 3 && v.wake <= 0) { v.wake = 3.5; if (AU()) AU().flutter(); G0().logEv('wake'); return; }
      v.drops.push({ x: x, y: y, gy: Math.min(0.95, y + 0.35), t: 0 });
      if (AU()) AU().drop();
    }
  };

  /* 小鳥（夕方の木）：首をかしげて、ぴょんぴょん。3回さわると飛んでいって、羽根がひらり。しばらくするともどる */
  function drawSparrow(c, x, y, s, dir, t, v) {
    c.save(); c.translate(x, y); c.scale(s * dir, s);
    var fly = v.fly ? Math.min(1, v.fly.t * 3) : 0;
    c.strokeStyle = '#a07858'; c.lineWidth = 0.04;
    if (!fly) { c.beginPath(); c.moveTo(-0.05, 0.12); c.lineTo(-0.08, 0.28); c.moveTo(0.06, 0.12); c.lineTo(0.06, 0.28); c.stroke(); }
    c.fillStyle = '#4e3220'; c.beginPath(); c.moveTo(-0.15, 0.02); c.lineTo(-0.42, 0.18); c.lineTo(-0.38, 0.24); c.lineTo(-0.12, 0.1); c.fill();
    ell(c, 0, 0, 0.22, 0.16, -0.15, '#8a5a34');
    ell(c, 0.03, 0.06, 0.16, 0.1, -0.1, '#e8dcc4');
    if (fly) {
      var f = Math.sin(t * 22);
      c.save(); c.translate(-0.02, -0.05); c.rotate(-0.5 - f * 0.8); ell(c, -0.15, -0.12, 0.24, 0.1, 0.3, '#6b4426'); c.restore();
    } else {
      ell(c, -0.06, -0.02, 0.17, 0.1, -0.2, '#6b4426');
      c.strokeStyle = 'rgba(40,24,12,0.6)'; c.lineWidth = 0.012;
      c.beginPath(); c.moveTo(-0.18, -0.02); c.lineTo(0.05, -0.06); c.moveTo(-0.16, 0.03); c.lineTo(0.04, -0.01); c.stroke();
    }
    c.save(); c.translate(0.16, -0.13); c.rotate(v.tilt || 0);
    dot(c, 0, 0, 0.11, '#f2ebe0');
    c.fillStyle = '#7a4a2a'; c.beginPath(); c.arc(0, 0, 0.11, PI * 1.05, PI * 1.95); c.closePath(); c.fill();
    c.beginPath(); c.arc(0, -0.01, 0.11, PI, PI * 2); c.fill();
    dot(c, -0.02, 0.04, 0.03, '#2a2420');
    ell(c, 0.07, 0.09, 0.05, 0.035, 0, '#2a2420');
    var blink = Math.sin(t * 1.3 + 1) > 0.985;
    if (blink) { c.strokeStyle = '#2a1a10'; c.lineWidth = 0.012; c.beginPath(); c.moveTo(0.02, -0.01); c.lineTo(0.08, -0.01); c.stroke(); }
    else { dot(c, 0.05, -0.01, 0.025, '#111'); dot(c, 0.058, -0.02, 0.008, '#fff'); }
    c.fillStyle = '#3d3a38'; c.beginPath(); c.moveTo(0.1, 0.0); c.lineTo(0.17, 0.02); c.lineTo(0.1, 0.04); c.fill();
    c.restore();
    c.restore();
  }
  SC.bird = {
    init: function (v) { v.bx = -0.1; v.hopT = -1; v.dir = 1; v.tilt = 0; v.tiltT = 0; v.tiltNext = 1; v.fly = null; v.feather = null; v.chirpT = 2; },
    bg: function (c, v, r) {
      fill(c, vgrad(c, '#4c6634', '#25361c'));
      bokeh(c, r, 22, ['255,215,150', '255,190,120', '200,230,140'], 0.06, 0.18, 0.15, 0.4);
      bokeh(c, r, 30, ['40,70,30', '60,95,40', '30,55,25'], 0.08, 0.2, 0.5, 0.8);
      c.strokeStyle = '#4a3020'; c.lineWidth = 0.08; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-1.2, 0.42); c.quadraticCurveTo(0, 0.25, 1.2, 0.38); c.stroke();
      c.strokeStyle = 'rgba(150,110,70,0.5)'; c.lineWidth = 0.015; c.beginPath(); c.moveTo(-1.2, 0.395); c.quadraticCurveTo(0, 0.225, 1.2, 0.355); c.stroke();
      c.strokeStyle = '#4a3020'; c.lineWidth = 0.035; c.beginPath(); c.moveTo(0.55, 0.32); c.quadraticCurveTo(0.75, 0.15, 0.95, 0.05); c.stroke();
      for (var i = 0; i < 9; i++) { var lx = r() * 2 - 1, ly = 0.3 + (r() - 0.5) * 0.15; ell(c, lx, ly - 0.08, 0.09, 0.04, r() * 3, r() < 0.5 ? '#3f6a2a' : '#557f34'); }
    },
    update: function (v, dt) {
      if (v.fly) {
        v.fly.t += dt;
        if (v.fly.t > 7) { v.fly = null; v.bx = -0.1; v.taps = 0; if (AU()) AU().chirp(); }
      } else {
        v.tiltNext -= dt;
        if (v.tiltNext <= 0) { v.tiltT = (Math.random() - 0.5) * 0.9; v.tiltNext = 1.2 + Math.random() * 2; }
        v.tilt = U.approach(v.tilt, v.tiltT, 8, dt);
        v.chirpT -= dt;
        if (v.chirpT <= 0) { if (AU()) AU().chirp(); v.chirpT = 3 + Math.random() * 4; }
      }
      if (v.hopT >= 0) { v.hopT += dt; if (v.hopT > 0.35) v.hopT = -1; }
      if (v.feather) { v.feather.t += dt; if (v.feather.t > 4) v.feather = null; }
    },
    draw: function (c, v, t) {
      var x = v.bx, y = 0.22 - 0.02;
      if (v.hopT >= 0) { var u = v.hopT / 0.35; x = U.lerp(v.hopFrom, v.hopTo, u); y -= Math.sin(PI * u) * 0.1; }
      if (v.fly) {
        var ft = v.fly.t;
        if (ft < 2.5) { x = v.bx + ft * 0.9; y = 0.2 - ft * 0.6 + Math.sin(ft * 9) * 0.02; }
        else if (ft > 5) { var k = (ft - 5) / 2; x = U.lerp(1.4, -0.1, U.easeOut(k)); y = U.lerp(-0.7, 0.2, U.easeOut(k)); if (k >= 1) { v.fly.t = 7; } }
        else x = 2;
      }
      if (x < 1.5) drawSparrow(c, x, y, 0.95, v.fly && v.fly.t > 5 ? -1 : v.dir, t, v);
      if (v.feather) {
        var f = v.feather, fx = f.x + Math.sin(f.t * 2.5) * 0.12, fy = f.y + f.t * 0.2;
        c.save(); c.translate(fx, fy); c.rotate(Math.sin(f.t * 2.5) * 0.6);
        ell(c, 0, 0, 0.022, 0.07, 0, 'rgba(150,110,80,0.95)');
        c.strokeStyle = 'rgba(80,55,35,0.9)'; c.lineWidth = 0.006; c.beginPath(); c.moveTo(0, -0.07); c.lineTo(0, 0.09); c.stroke();
        c.restore();
      }
    },
    tap: function (v, x) {
      if (v.fly) return;
      if (v.taps >= 3) { v.fly = { t: 0 }; v.feather = { x: v.bx, y: 0.05, t: 0 }; if (AU()) AU().flutter(); G0().logEv('birdAway'); return; }
      v.hopFrom = v.bx; v.hopTo = U.clamp(v.bx + (x > v.bx ? 0.18 : -0.18), -0.6, 0.6); v.dir = x > v.bx ? 1 : -1; v.hopT = 0; v.bx = v.hopTo;
      if (AU()) AU().chirp();
    }
  };

  /* フクロウ（夜の木）：ゆっくりまばたき。さわると「ホー」。3回で首をくいっとかしげる */
  SC.owl = {
    init: function (v) { v.blink = 0; v.blinkNext = 2; v.head = 0; v.headT = 0; v.headHold = 0; v.hootT = 4; },
    bg: function (c, v, r) {
      fill(c, vgrad(c, '#0e1a33', '#070c18'));
      glow(c, 0.8, -0.8, 0.9, '200,210,255', 0.18);
      for (var i = 0; i < 20; i++) glow(c, r() * 2 - 1, r() * 1.2 - 1, 0.01, '230,235,255', 0.7);
      bokeh(c, r, 26, ['10,20,30', '15,28,35', '8,16,25'], 0.1, 0.24, 0.8, 0.95);
      c.strokeStyle = '#1e1610'; c.lineWidth = 0.09; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-1.2, 0.58); c.quadraticCurveTo(0, 0.5, 1.2, 0.6); c.stroke();
      c.strokeStyle = 'rgba(150,160,200,0.25)'; c.lineWidth = 0.012; c.beginPath(); c.moveTo(-1.2, 0.54); c.quadraticCurveTo(0, 0.46, 1.2, 0.56); c.stroke();
    },
    update: function (v, dt) {
      v.blinkNext -= dt;
      if (v.blinkNext <= 0) { v.blink = 0.001; v.blinkNext = 2.5 + Math.random() * 3; }
      if (v.blink > 0) { v.blink += dt / 0.45; if (v.blink >= 1) v.blink = 0; }
      if (v.headHold > 0) { v.headHold -= dt; if (v.headHold <= 0) v.headT = 0; }
      v.head = U.approach(v.head, v.headT, 5, dt);
      v.hootT -= dt;
      if (v.hootT <= 0) { if (AU()) AU().hoot(0.2); v.hootT = 8 + Math.random() * 6; }
    },
    draw: function (c, v, t) {
      var by = 0.12 + Math.sin(t * 1.2) * 0.008;
      c.save(); c.translate(0, by);
      ell(c, 0, 0.05, 0.33, 0.43, 0, '#6a553f');
      ell(c, 0, 0.12, 0.22, 0.32, 0, '#b49c7c');
      c.strokeStyle = 'rgba(90,70,50,0.7)'; c.lineWidth = 0.012;
      for (var i = 0; i < 9; i++) { var mx = ((i % 3) - 1) * 0.1, my = 0.0 + Math.floor(i / 3) * 0.1; c.beginPath(); c.moveTo(mx - 0.03, my); c.lineTo(mx, my + 0.025); c.lineTo(mx + 0.03, my); c.stroke(); }
      ell(c, -0.27, 0.08, 0.1, 0.3, 0.15, '#57452f'); ell(c, 0.27, 0.08, 0.1, 0.3, -0.15, '#57452f');
      c.fillStyle = '#c9a24a'; for (i = -1; i <= 1; i += 2) { ell(c, i * 0.1, 0.46, 0.06, 0.03, 0, '#c9a24a'); }
      c.save(); c.translate(0, -0.3); c.rotate(v.head);
      c.fillStyle = '#6e5842';
      c.beginPath(); c.moveTo(-0.22, -0.12); c.lineTo(-0.2, -0.32); c.lineTo(-0.1, -0.2); c.fill();
      c.beginPath(); c.moveTo(0.22, -0.12); c.lineTo(0.2, -0.32); c.lineTo(0.1, -0.2); c.fill();
      ell(c, 0, 0, 0.27, 0.24, 0, '#7d6750');
      dot(c, -0.1, -0.01, 0.12, '#cdb796'); dot(c, 0.1, -0.01, 0.12, '#cdb796');
      var bl = v.blink > 0 ? Math.sin(PI * v.blink) : 0;
      for (var s = -1; s <= 1; s += 2) {
        dot(c, s * 0.1, -0.02, 0.08, '#f2b134');
        dot(c, s * 0.1, -0.02, 0.045, '#140c06');
        dot(c, s * 0.1 - 0.02, -0.045, 0.015, 'rgba(255,255,255,0.9)');
        if (bl > 0.01) { c.save(); c.beginPath(); c.arc(s * 0.1, -0.02, 0.085, 0, TAU); c.clip(); c.fillStyle = '#8a7258'; c.fillRect(s * 0.1 - 0.1, -0.11, 0.2, 0.18 * bl); c.restore(); }
      }
      c.fillStyle = '#4a3b2c'; c.beginPath(); c.moveTo(-0.025, 0.06); c.lineTo(0.025, 0.06); c.lineTo(0, 0.12); c.fill();
      c.restore();
      c.restore();
    },
    tap: function (v) {
      v.blink = 0.001;
      if (v.taps >= 3 && v.headHold <= 0) { v.headT = 1.2 * (Math.random() < 0.5 ? -1 : 1); v.headHold = 1.8; if (AU()) AU().boing(); G0().logEv('owlTilt'); }
      else if (AU()) AU().hoot(0);
    }
  };

  /* 町：夕方は屋根、夜は窓の明かり。屋根の上にねこ。3回さわると、のびをして「にゃ」 */
  SC.town = {
    init: function (v, r) {
      v.night = G0().S > 0.4;
      v.houses = [];
      var x = -1.15;
      while (x < 1.15) {
        var w = 0.24 + r() * 0.2, h = 0.2 + r() * 0.2, base = 0.35 + r() * 0.1;
        var hs = { x: x, w: w, h: h, base: base, roof: ['#8a3b2e', '#3b5a7a', '#6a6a72', '#7a4a2a', '#2f5a4a'][Math.floor(r() * 5)], wall: ['#e9dcc4', '#d8cfc0', '#efe4d0', '#cbbfa8'][Math.floor(r() * 4)], win: [] };
        var nw = 1 + Math.floor(r() * 3);
        for (var k = 0; k < nw; k++) hs.win.push({ x: x + w * (k + 0.5) / nw - 0.035, y: base - h * 0.65, on: v.night ? (r() < 0.75 ? 1 : 0) : (r() < 0.2 ? 1 : 0) });
        v.houses.push(hs);
        x += w + 0.02 + r() * 0.05;
      }
      v.catH = v.houses[Math.min(2, v.houses.length - 1)]; v.stretch = 0; v.smoke = [];
    },
    bg: function (c, v, r) {
      var p = SKY.pal(G0().S);
      fill(c, vgrad(c, U.css(U.mix3(p.up, p.mid, 0.5)), U.css(p.low), -1, 0.4));
      if (v.night) for (var i = 0; i < 25; i++) glow(c, r() * 2 - 1, r() - 1, 0.012, '230,235,255', 0.6);
      c.fillStyle = U.css(U.mix3(p.low, [0.1, 0.1, 0.15], 0.6));
      c.beginPath(); c.moveTo(-1.1, 0.25); c.quadraticCurveTo(-0.4, 0.05, 0.2, 0.2); c.quadraticCurveTo(0.7, 0.3, 1.1, 0.15); c.lineTo(1.1, 1.1); c.lineTo(-1.1, 1.1); c.fill();
      c.fillStyle = v.night ? '#141a20' : '#3c4a30'; c.fillRect(-1.1, 0.42, 2.2, 0.7);
    },
    update: function (v, dt) {
      v.stretch = Math.max(0, v.stretch - dt / 2.2);
      if (!v.night && Math.random() < dt * 2) v.smoke.push({ t: 0, x0: Math.random() });
      for (var i = v.smoke.length - 1; i >= 0; i--) { v.smoke[i].t += dt; if (v.smoke[i].t > 3) v.smoke.splice(i, 1); }
    },
    draw: function (c, v, t) {
      var night = v.night, i, k;
      for (i = 0; i < v.houses.length; i++) {
        var h = v.houses[i], wall = night ? U.css(U.mul3(U.hex(h.wall), 0.22)) : h.wall, roof = night ? U.css(U.mul3(U.hex(h.roof), 0.3)) : h.roof;
        c.fillStyle = wall; c.fillRect(h.x, h.base - h.h, h.w, h.h);
        c.fillStyle = roof; c.beginPath(); c.moveTo(h.x - 0.03, h.base - h.h); c.lineTo(h.x + h.w / 2, h.base - h.h - h.w * 0.38); c.lineTo(h.x + h.w + 0.03, h.base - h.h); c.fill();
        if (i === 1) { c.fillRect(h.x + h.w * 0.7, h.base - h.h - h.w * 0.3, 0.04, 0.1); }
        for (k = 0; k < h.win.length; k++) {
          var w = h.win[k];
          if (w.on) { glow(c, w.x + 0.035, w.y + 0.04, 0.12, '255,200,120', night ? 0.35 : 0.15); c.fillStyle = '#ffd58a'; }
          else c.fillStyle = night ? '#1a1e26' : '#7d8ea0';
          c.fillRect(w.x, w.y, 0.07, 0.08);
          c.fillStyle = night ? 'rgba(40,30,20,0.8)' : 'rgba(255,255,255,0.7)'; c.fillRect(w.x + 0.032, w.y, 0.006, 0.08);
        }
      }
      if (!night && v.houses[1]) {
        var hh = v.houses[1];
        for (i = 0; i < v.smoke.length; i++) { var s = v.smoke[i]; glow(c, hh.x + hh.w * 0.72 + s.t * 0.08 + Math.sin(s.t * 2 + s.x0 * 6) * 0.03, hh.base - hh.h - hh.w * 0.3 - s.t * 0.15, 0.04 + s.t * 0.03, '230,230,235', 0.35 * (1 - s.t / 3)); }
      }
      if (night) for (i = 0; i < 3; i++) { var lx = -0.7 + i * 0.7; c.fillStyle = '#20242a'; c.fillRect(lx, 0.2, 0.012, 0.25); glow(c, lx + 0.006, 0.2, 0.15, '255,220,150', 0.4); }
      /* ねこ */
      var ch = v.catH, cx = ch.x + ch.w * 0.3, cy = ch.base - ch.h - ch.w * 0.12, st = Math.sin(PI * v.stretch);
      var col = night ? '#14121a' : '#3a2f36';
      c.save(); c.translate(cx, cy);
      ell(c, 0, 0, 0.07 + st * 0.03, 0.05 - st * 0.015, 0, col);
      var hx = 0.06 + st * 0.05, hy = -0.05 + st * 0.04;
      dot(c, hx, hy, 0.035, col);
      c.fillStyle = col; c.beginPath(); c.moveTo(hx - 0.03, hy - 0.02); c.lineTo(hx - 0.025, hy - 0.065); c.lineTo(hx - 0.005, hy - 0.03); c.fill();
      c.beginPath(); c.moveTo(hx + 0.03, hy - 0.02); c.lineTo(hx + 0.025, hy - 0.065); c.lineTo(hx + 0.005, hy - 0.03); c.fill();
      c.strokeStyle = col; c.lineWidth = 0.014; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-0.06, 0); c.quadraticCurveTo(-0.13, -0.02 + Math.sin(t * 2.5) * 0.04, -0.12, -0.1 + Math.sin(t * 2.5 + 1) * 0.03); c.stroke();
      if (night) { dot(c, hx - 0.012, hy - 0.004, 0.006, 'rgba(255,230,120,0.95)'); dot(c, hx + 0.012, hy - 0.004, 0.006, 'rgba(255,230,120,0.95)'); }
      c.restore();
    },
    tap: function (v, x, y) {
      if (v.taps >= 3 && v.stretch <= 0) { v.stretch = 1; if (AU()) AU().meow(); G0().logEv('cat'); return; }
      var best = null, bd = 9;
      v.houses.forEach(function (h) { h.win.forEach(function (w) { var d = Math.abs(w.x - x) + Math.abs(w.y - y); if (d < bd) { bd = d; best = w; } }); });
      if (best) best.on = 1 - best.on;
      if (AU()) AU().click();
    }
  };

  /* くるくる：ドームを回しすぎたあと。星がうずまきの線になって、だんだんおさまる */
  SC.swirl = {
    init: function (v, r) {
      v.tr = []; for (var i = 0; i < 110; i++) v.tr.push({ r: 0.05 + Math.sqrt(r()) * 1.4, a: r() * TAU, col: SCOL[Math.floor(r() * 4)], w: 0.004 + r() * 0.008 });
      var Gm = G0(); v.sp0 = Math.max(2.5, Math.abs(Gm.spin) * 0.5 + Gm.dizzy * 3); v.rot = 0; v.noGrade = true;
    },
    enter: function (v) { if (AU()) AU().swirl(); G0().found('swirl', 1); },
    update: function (v, dt) { v.spNow = v.sp0 * Math.exp(-v.t * 0.32); v.rot += v.spNow * dt; },
    draw: function (c, v, t) {
      fill(c, '#070a14');
      var len = Math.min(2.6, (v.spNow || v.sp0) * 0.45 + 0.03), cx = 0.15, cy = -0.2;
      c.lineCap = 'round';
      for (var i = 0; i < v.tr.length; i++) {
        var q = v.tr[i], a0 = q.a + v.rot * (0.6 + 0.4 / (q.r + 0.3));
        c.strokeStyle = 'rgba(' + q.col + ',0.75)'; c.lineWidth = q.w;
        c.beginPath(); c.arc(cx, cy, q.r, a0, a0 + len * (0.5 + 0.5 / (q.r + 0.4))); c.stroke();
      }
    },
    tap: function (v) { v.sp0 += 1.2; if (AU()) AU().swirl(); }
  };

  /* 閉じたまま：シャッターの内がわ（びょうの並んだ板）。テントウムシがのんびり歩いている */
  SC.closed = {
    init: function (v) { v.knock = 0; v.noGrade = true; v.night = G0().S > 0.45; },
    enter: function (v) { G0().found('closed', 1); if (AU()) AU().knock(0.7); },
    bg: function (c, v, r) {
      var n = v.night;
      fill(c, vgrad(c, n ? '#3a1f1d' : '#9a958c', n ? '#1e1010' : '#6e6a62'));
      c.strokeStyle = n ? 'rgba(10,4,4,0.6)' : 'rgba(40,38,34,0.45)'; c.lineWidth = 0.012;
      for (var y = -0.9; y < 1; y += 0.45) { c.beginPath(); c.moveTo(-1.1, y); c.lineTo(1.1, y + 0.02); c.stroke(); }
      c.beginPath(); c.moveTo(0.02, -1.1); c.lineTo(-0.02, 1.1); c.stroke();
      for (y = -0.9; y < 1; y += 0.45) for (var x = -1; x <= 1; x += 0.2) {
        dot(c, x, y + 0.04 + x * 0.01, 0.018, n ? '#4a2a26' : '#8c877e');
        dot(c, x - 0.005, y + 0.035 + x * 0.01, 0.008, n ? 'rgba(255,140,120,0.3)' : 'rgba(255,255,250,0.6)');
      }
      glow(c, 0, 1.1, 1.2, n ? '255,70,50' : '255,240,210', 0.18);
    },
    update: function (v, dt) { v.knock = Math.max(0, v.knock - dt * 3); },
    draw: function (c, v, t) {
      /* のぞいたら、まん中あたりをテントウムシが歩いている。トントンすると、はねをひらいてぴょん */
      var u = ((v.t * 0.06 + 0.75) % 2.6) - 1.3, x = u, y = 0.2 + Math.sin(u * 3) * 0.08 - v.knock * 0.06, ang = Math.atan2(Math.cos(u * 3) * 0.24, 1);
      c.save(); c.translate(x, y); c.rotate(ang); c.scale(0.1, 0.1);
      if (v.knock > 0.05) {
        var wo = v.knock * 0.7;
        c.fillStyle = 'rgba(230,240,255,0.45)';
        c.save(); c.rotate(-0.4 - wo * 0.5); ell(c, -0.5, -0.6, 0.9, 0.35, 0.3, 'rgba(230,240,255,0.45)'); c.restore();
        c.save(); c.rotate(0.4 + wo * 0.5); ell(c, -0.5, 0.6, 0.9, 0.35, -0.3, 'rgba(230,240,255,0.45)'); c.restore();
      }
      c.strokeStyle = '#111'; c.lineWidth = 0.12;
      for (var k = -1; k <= 1; k++) { var sw = Math.sin(t * 10 + k * 2) * 0.2; c.beginPath(); c.moveTo(k * 0.4, -0.5); c.lineTo(k * 0.5 + sw, -1.0); c.moveTo(k * 0.4, 0.5); c.lineTo(k * 0.5 - sw, 1.0); c.stroke(); }
      dot(c, 1.0, 0, 0.45, '#111');
      ell(c, 0, 0, 1.0, 0.9, 0, '#d8322a');
      c.strokeStyle = '#111'; c.lineWidth = 0.08; c.beginPath(); c.moveTo(-1, 0); c.lineTo(0.9, 0); c.stroke();
      [[0.3, -0.4], [-0.3, -0.45], [0.3, 0.4], [-0.3, 0.45], [-0.7, 0]].forEach(function (p) { dot(c, p[0], p[1], 0.18, '#111'); });
      ell(c, 0.3, -0.35, 0.25, 0.12, 0.3, 'rgba(255,255,255,0.35)');
      c.restore();
    },
    tap: function (v) { v.knock = 1; if (AU()) { AU().knock(1); g.setTimeout(function () { AU().knock(0.8); }, 180); } }
  };

  /* 土星（光線追跡の絵は saturn.js）：さわると衛星がきらり、3回で輪にそって光がひとまわり */
  SC.saturn = {
    init: function (v) { v.glint = 0; v.sweep = -1; },
    enter: function (v) { if (AU()) AU().reveal(); },
    update: function (v, dt) { v.glint = Math.max(0, v.glint - dt); if (v.sweep >= 0) { v.sweep += dt / 2; if (v.sweep > 1) v.sweep = -1; } },
    tap: function (v) { v.glint = 1; if (AU()) AU().twinkle(); if (v.taps >= 3 && v.sweep < 0) { v.sweep = 0; G0().logEv('ringSweep'); } }
  };

  /* ---------- 視界をつくる ---------- */
  EY.create = function (key, tg, o) {
    var seed = (Math.random() * 1e9) | 0;
    var v = { key: key, tg: tg, half: o.half || 0, halfSide: (o.G && o.G.aim && D0().solveAim(tg.pos().x, tg.pos().y).alt < 0) ? -1 : 1,
      t: 0, idleIn: 0, f: (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 0.25), touchedFocus: false, knob: 0, taps: 0,
      tier: 0, wantBack: false, seed: seed, sparkT: -1, q: 0, shake: 0, snapped: false };
    if (SC[key].init) SC[key].init(v, U.rng(seed));
    return v;
  };
  function D0() { return OB.dome; }
  EY.enter = function (v) {
    if (SC[v.key].enter) SC[v.key].enter(v);
    if (v.half > 0) G0().found('half', 1);
  };

  /* 質：ピント・ゆれ・空の暗さ → 0..1 */
  var SKYK = { saturn: 1, stars: 1, moon: 1 };
  function quality(v, Gm) {
    var sharp = 1 - Math.min(1, Math.abs(v.f) / 0.4);
    var steady = 1 - Math.min(1, v.shake);
    var extra = 1;
    if (SKYK[v.key]) {
      steady *= 0.8 + 0.2 * U.sstep(0, 20, Gm.openT);
      if (v.tg.low) steady *= 0.85;
      extra = v.key === 'moon' ? 0.6 + 0.4 * U.sstep(0.2, 0.8, Gm.S) : Math.min(1, U.sstep(0.35, 0.95, Gm.S) + (Gm.lampOff ? 0.15 : 0));
    }
    if (v.half) { extra *= 0.3; steady *= 0.8; }
    return 0.5 * sharp + 0.35 * steady + 0.15 * extra;
  }
  EY.update = function (v, dt, Gm) {
    v.t += dt; v.idleIn += dt;
    /* ピント：さわらなければ、ひとりでに「ふつう」まで。自分で合わせて手をはなすと、ぴたっと合う */
    if (!v.touchedFocus) v.f = U.approach(v.f, (v.f < 0 ? -1 : 1) * 0.16, 1.1, dt);
    else if (v.idleIn > 0.5 && Math.abs(v.f) < 0.075) {
      v.f = U.approach(v.f, 0, 7, dt);
      if (!v.snapped) { v.snapped = true; if (AU()) AU().snap(); }
    }
    if (Math.abs(v.f) > 0.09) v.snapped = false;
    v.shake = Gm.wob * 0.8 + (Gm.bolts > 0 ? 0.5 : 0) + Gm.dizzy * 0.5;
    v.q = quality(v, Gm);
    if (SC[v.key].update) SC[v.key].update(v, dt, Gm);
    /* 結果の質を決める（手をはなして少ししたら。あとでよくなれば、もう一度） */
    if (!v.noGrade && v.t > 2.2 && v.idleIn > 1.1 && (v.touchedFocus || Math.abs(v.f) < 0.18 || v.t > 6)) {
      var tier = v.q >= 0.88 ? 3 : v.q >= 0.6 ? 2 : 1;
      if (tier > v.tier) {
        var first = v.tier === 0;
        v.tier = tier;
        var key = v.key === 'stars' && v.tg.id === 'star' ? 'stars' : v.key;
        if (tier === 3) { v.sparkT = 0; if (AU()) AU().great(); G0().found(key, 2); G0().logEv('great:' + v.key); }
        else if (tier === 2) { if (AU()) AU().good(); G0().found(key, 1); G0().logEv('good:' + v.key); }
        else { if (first && AU()) AU().meh(); G0().found(key, 1); G0().logEv('meh:' + v.key); }
      }
    }
    if (v.sparkT >= 0) { v.sparkT += dt; if (v.sparkT > 2.4) v.sparkT = -1; }
    /* しばらくさわらないと、外へもどる */
    var lim = (v.key === 'closed' || v.half) ? 5 : 11;
    if (v.idleIn > lim && v.t > lim - 2) v.wantBack = true;
  };

  /* ---------- さわる（視界の中） ---------- */
  function fieldC() { return { x: V.W / 2, y: V.H / 2, R: SAT.fieldR() }; }
  function knobPos() { var f = fieldC(), a = 35 * U.D2R; return { x: f.x + Math.cos(a) * f.R * 1.14, y: f.y + Math.sin(a) * f.R * 1.14, r: f.R * 0.12 }; }
  EY.press = function (v, x, y) {
    var f = fieldC(), k = knobPos();
    v.idleIn = 0;
    if (Math.sqrt((x - k.x) * (x - k.x) + (y - k.y) * (y - k.y)) < k.r * 1.6) return 'knob';
    return Math.sqrt((x - f.x) * (x - f.x) + (y - f.y) * (y - f.y)) < f.R * 1.02 ? 'in' : 'out';
  };
  EY.drag = function (v, dx, dy, d) {
    var f = fieldC();
    v.idleIn = 0; v.touchedFocus = true;
    var df = dy / f.R * 1.2;
    v.f = U.clamp(v.f + df, -1, 1);
    v.knob += dy * 0.03;
    if (AU()) AU().focus(Math.abs(dy) / 6);
  };
  EY.release = function (v, d0, dur) {
    v.idleIn = 0;
    if (d0.moved > 14) return;
    if (d0.what === 'out') { if (v.t > 0.6) v.wantBack = true; return; }
    if (d0.what === 'in') {
      var f = fieldC();
      v.taps++;
      if (SC[v.key].tap) SC[v.key].tap(v, (d0.x0 - f.x) / f.R, (d0.y0 - f.y) / f.R);
    }
  };

  /* ---------- 描く ---------- */
  EY.draw = function (ctx, v, eyeK, cx, cy, t, Gm) {
    var Rf = SAT.fieldR(), dpr = V.dpr, e2 = U.sstep(0.35, 1, eyeK);
    var blur = U.clamp(Math.abs(v.f) / 0.45, 0, 1);
    if (Gm.mode === 'zoom' || Gm.mode === 'back') blur = Math.max(blur, 1 - e2 * 0.8);
    var sh = Math.min(1.2, v.shake);
    var jx = sh * Rf * 0.03 * Math.sin(t * 19.7) + sh * Rf * 0.012 * Math.sin(t * 7.1), jy = sh * Rf * 0.025 * Math.sin(t * 23.3 + 2);
    if (v.key === 'saturn') {
      var grow = 0.04 + 0.96 * U.easeOut(e2);
      SAT.draw(ctx, e2, grow, blur * 0.3, t, cx, cy, { shake: sh, wash: 1 - U.sstep(0.2, 0.6, Gm.S) });
      satOverlay(ctx, v, cx, cy, Rf, grow, t);
    } else {
      var n = Math.round(U.clamp(Rf * 2 * dpr * 0.7, 240, 620));
      ensure(n);
      var sc = SC[v.key];
      if (sc.bg && (!v.bg || v.bg.width !== n)) {
        v.bg = U.canvas(n, n); var bx = v.bg.getContext('2d'); unit(bx, n); sc.bg(bx, v, U.rng(v.seed + 7));
      }
      unit(ox, n);
      ox.globalAlpha = 1; ox.globalCompositeOperation = 'source-over';
      if (v.bg) { ox.setTransform(1, 0, 0, 1, 0, 0); ox.drawImage(v.bg, 0, 0); unit(ox, n); }
      sc.draw(ox, v, t, Gm);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, Rf, 0, TAU); ctx.clip();
      ctx.fillStyle = '#000'; ctx.fillRect(cx - Rf, cy - Rf, Rf * 2, Rf * 2);
      var m = Rf * (1 + sh * 0.05), x0 = cx - m + jx, y0 = cy - m + jy;
      ctx.globalAlpha = e2;
      if (blur < 0.5) ctx.drawImage(off, x0, y0, m * 2, m * 2);
      if (blur > 0.02) {
        shrinkTo(b1, off);
        if (blur < 0.5) { ctx.globalAlpha = e2 * blur * 2; ctx.drawImage(b1, x0, y0, m * 2, m * 2); }
        else {
          ctx.drawImage(b1, x0, y0, m * 2, m * 2);
          shrinkTo(b2, b1);
          ctx.globalAlpha = e2 * (blur - 0.5) * 2; ctx.drawImage(b2, x0, y0, m * 2, m * 2);
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    /* シャッターが半分かぶっている（近すぎてぼけた板） */
    if (v.half > 0) halfPanel(ctx, v, cx, cy, Rf, e2, Gm, t);
    /* 視界のふちは少し暗く */
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (v.key !== 'saturn') {
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, Rf, 0, TAU); ctx.clip();
      var vg = ctx.createRadialGradient(cx, cy, Rf * 0.7, cx, cy, Rf);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,' + (0.55 * e2).toFixed(3) + ')');
      ctx.fillStyle = vg; ctx.fillRect(cx - Rf, cy - Rf, Rf * 2, Rf * 2);
      ctx.restore();
      ctx.strokeStyle = 'rgba(120,130,160,' + (0.08 * e2).toFixed(3) + ')'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, Rf + 0.5, 0, TAU); ctx.stroke();
    }
    /* まぶしいときは、視界の外まで白い光が少しあふれる */
    if (v.key === 'sun' && v.glare > 0.01) {
      var gl = v.glare * (1 - v.filterT) * e2, R2 = Rf * 1.6;
      var og = ctx.createRadialGradient(cx, cy, Rf * 0.9, cx, cy, R2);
      og.addColorStop(0, 'rgba(255,250,232,' + (0.55 * gl).toFixed(3) + ')'); og.addColorStop(1, 'rgba(255,250,232,0)');
      ctx.fillStyle = og; ctx.fillRect(cx - R2, cy - R2, R2 * 2, R2 * 2);
    }
    /* 大成功：金色の輪と、きらきら */
    if (v.sparkT >= 0) {
      var u = v.sparkT / 2.4, a = Math.sin(PI * Math.min(1, u * 1.5)) * (1 - u);
      ctx.strokeStyle = 'rgba(255,220,130,' + (0.7 * a).toFixed(3) + ')'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, Rf + 4 + u * 20, 0, TAU); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 18; i++) {
        var an = i / 18 * TAU + t * 0.6, rr = Rf + 10 + u * 70 + (i % 3) * 10, sx = cx + Math.cos(an) * rr, sy = cy + Math.sin(an) * rr;
        var gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, 9);
        gr.addColorStop(0, 'rgba(255,240,190,' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.fillStyle = gr; ctx.fillRect(sx - 9, sy - 9, 18, 18);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    drawKnob(ctx, v, e2, t);
  };
  function satOverlay(ctx, v, cx, cy, Rf, grow, t) {
    var Rs = Rf * 0.345 * grow;
    if (v.glint > 0.01) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      [[1.6, -1.29], [-2.2, 1.56], [-2.5, 0.64]].forEach(function (m) {
        var c2 = Math.cos(-11 * U.D2R), s2 = Math.sin(-11 * U.D2R), mx = m[0] * Rs, my = -m[1] * Rs * 0.92;
        var x = cx + mx * c2 - my * s2, y = cy + mx * s2 + my * c2, r = 10 * v.glint;
        var gr = ctx.createRadialGradient(x, y, 0, x, y, r + 1);
        gr.addColorStop(0, 'rgba(255,250,230,' + (0.8 * v.glint).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,250,230,0)');
        ctx.fillStyle = gr; ctx.fillRect(x - r - 1, y - r - 1, r * 2 + 2, r * 2 + 2);
      });
      ctx.restore();
    }
    if (v.sweep >= 0) {
      var an = v.sweep * TAU - PI / 2, ax = Math.cos(an) * Rs * 2.05, ay = Math.sin(an) * Rs * 2.05 * Math.sin(21 * U.D2R);
      var c3 = Math.cos(-11 * U.D2R), s3 = Math.sin(-11 * U.D2R), x2 = cx + ax * c3 - ay * s3, y2 = cy + ax * s3 + ay * c3;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var g2 = ctx.createRadialGradient(x2, y2, 0, x2, y2, Rs * 0.35);
      g2.addColorStop(0, 'rgba(255,245,215,0.7)'); g2.addColorStop(1, 'rgba(255,245,215,0)');
      ctx.fillStyle = g2; ctx.fillRect(x2 - Rs * 0.35, y2 - Rs * 0.35, Rs * 0.7, Rs * 0.7);
      ctx.restore();
    }
  }
  function halfPanel(ctx, v, cx, cy, Rf, e2, Gm, t) {
    var night = Gm.S > 0.45, side = v.halfSide;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, Rf, 0, TAU); ctx.clip();
    var edge = side > 0 ? cy - Rf + 2 * Rf * v.half : cy + Rf - 2 * Rf * v.half;
    var soft = Rf * 0.22, y0 = side > 0 ? cy - Rf : edge - soft, y1 = side > 0 ? edge + soft : cy + Rf;
    var gr = ctx.createLinearGradient(0, side > 0 ? edge - soft : edge + soft, 0, side > 0 ? edge + soft : edge - soft);
    var col = night ? '58,30,28' : '128,124,116';
    gr.addColorStop(0, 'rgba(' + col + ',' + (0.97 * e2).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = gr; ctx.fillRect(cx - Rf, Math.min(y0, y1), Rf * 2, Math.abs(y1 - y0));
    ctx.restore();
  }
  /* ピントのつまみ（視界の右下）：ぎざぎざの輪がまわる。はじめはそっと光る */
  function drawKnob(ctx, v, e2, t) {
    var k = knobPos(), r = k.r;
    ctx.save(); ctx.globalAlpha = e2 * 0.9;
    ctx.translate(k.x, k.y);
    if (!v.touchedFocus && v.t > 1.5 && v.key !== 'closed' && v.key !== 'swirl') {
      var pa = 0.25 + 0.25 * Math.sin(t * 3);
      var gr = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 1.9);
      gr.addColorStop(0, 'rgba(255,240,200,' + pa.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = gr; ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
    }
    ctx.fillStyle = '#2c2f36'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#555a64'; ctx.lineWidth = Math.max(1.5, r * 0.09);
    ctx.beginPath();
    for (var i = 0; i < 16; i++) { var a = i / 16 * TAU + v.knob; ctx.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72); ctx.lineTo(Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97); }
    ctx.stroke();
    ctx.fillStyle = '#3d414a'; ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c9ccd4'; ctx.beginPath(); ctx.arc(Math.cos(v.knob) * r * 0.36, Math.sin(v.knob) * r * 0.36, r * 0.09, 0, TAU); ctx.fill();
    ctx.restore();
  }
})(window);
