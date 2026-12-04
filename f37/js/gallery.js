/* 輪転印刷機 — かべのギャラリー：はじめて出た種類の刷り上がりは、パイルから飛んでいって奥のかべに飾られる。
   種類ごとに1まい（大成功・ふつう・うすい・ずれ・色ちがい・まぜ色・さかさま・水玉・線だけ・線なし・まっしろ・こげ色・長い帯・くしゃくしゃ）。
   localStorage に保存して、次に開いたときも飾ってある。 */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, cam = RP.cam, D = RP.draw, A = RP.art, W = RP.web;
  var GL = RP.gal = {};
  var KEY = 'f37.rinten.gallery.v1';
  var WZ = 3.4, PW = 0.6, PHT = 0.86;
  /* 飾る場所：デリバリーの奥に立てた掲示板（2段 × 7） */
  var BX0 = 19.0, BX1 = 27.6, BY0 = 0.42, BY1 = 2.78;
  var XS = [], YS = [2.16, 1.06];
  for (var xi = 0; xi < 7; xi++) XS.push(BX0 + 0.62 + xi * (BX1 - BX0 - 1.24) / 6);
  var SLOT = {};
  A.KINDS.forEach(function (k, i) { SLOT[k] = { x: XS[i % 7], y: YS[Math.floor(i / 7)] }; });
  GL.SLOT = SLOT;

  GL.items = {};          /* kind → { design, rec, img } */
  GL.fly = [];
  GL.newT = {};           /* 飾ったばかりの光 */
  GL.days = 0;

  GL.load = function () {
    try {
      var s = g.localStorage && g.localStorage.getItem(KEY);
      if (!s) return;
      var o = JSON.parse(s);
      GL.days = o.days || 0;
      for (var k in o.items) if (SLOT[k]) GL.items[k] = { design: o.items[k].design, rec: o.items[k].rec, img: null };
    } catch (e) { /* 保存できなくても遊べる */ }
  };
  GL.save = function () {
    try {
      var o = { days: GL.days, items: {} };
      for (var k in GL.items) o.items[k] = { design: GL.items[k].design, rec: GL.items[k].rec };
      g.localStorage && g.localStorage.setItem(KEY, JSON.stringify(o));
    } catch (e) { }
  };
  GL.has = function (k) { return !!GL.items[k] || GL.fly.some(function (f) { return f.kind === k; }); };
  GL.count = function () { return Object.keys(GL.items).length; };

  /* はじめての種類：パイル（または紙づまりの所）から、かべへ飛ぶ */
  GL.discover = function (kind, rec, from) {
    if (!SLOT[kind] || GL.has(kind)) return false;
    var r = A.copyRec(rec);
    var img = A.page(W.set, r, 0);
    GL.fly.push({ kind: kind, rec: r, design: W.set.id, img: img, t: 0, from: from || { x: 23.65, y: 1.05, z: 0 } });
    RP.audio.discover();
    return true;
  };

  GL.update = function (dt) {
    for (var i = GL.fly.length - 1; i >= 0; i--) {
      var f = GL.fly[i];
      f.t += dt / 2.4;
      if (f.t >= 1) {
        GL.items[f.kind] = { design: f.design, rec: f.rec, img: f.img };
        GL.newT[f.kind] = 4;
        GL.fly.splice(i, 1);
        GL.save();
        RP.audio.pin();
      }
    }
    for (var k in GL.newT) { GL.newT[k] -= dt; if (GL.newT[k] <= 0) delete GL.newT[k]; }
    /* 保存されていた絵は、少しずつ作る（1フレームに1まい） */
    for (k in GL.items) if (!GL.items[k].img) { var it = GL.items[k]; it.img = A.thumb(it.design, it.rec); break; }
  };

  /* ---------- 描く ---------- */
  /* 種類ごとの飾り方：帯＝じゃばら、くしゃくしゃ＝折り目、こげ色＝ふちがこげる */
  function poster(ctx, kind, img, x, y, z, sc, wob) {
    var L = RP.light.c, k = cam.k(z), w = PW * sc * k, h = PHT * sc * k, sx = cam.sx(x, z), sy = cam.sy(y, z);
    ctx.save(); ctx.translate(sx, sy); if (wob) ctx.rotate(wob);
    /* 額 */
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(-w / 2 + 3, -h / 2 + 4, w, h);
    ctx.fillStyle = U.lit(kind === 'great' ? [0.95, 0.75, 0.2] : [0.94, 0.93, 0.9], 1, L);
    var fr = Math.max(1.5, w * 0.06);
    ctx.fillRect(-w / 2 - fr, -h / 2 - fr, w + fr * 2, h + fr * 2);
    if (img) {
      if (kind === 'ribbon') {
        /* じゃばら：3つに折った帯 */
        for (var i = 0; i < 3; i++) {
          var x0 = -w / 2 + w * i / 3;
          ctx.drawImage(img, img.width * i / 3, 0, img.width / 3, img.height, x0, -h / 2, w / 3 + 0.5, h);
          ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.12)'; ctx.fillRect(x0, -h / 2, w / 3, h);
        }
      } else if (kind === 'crumple') {
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1;
        ctx.beginPath();
        var pts = [[-0.5, -0.2], [-0.1, -0.35], [0.2, 0.05], [0.5, -0.1], [-0.3, 0.3], [0.1, 0.5], [0.45, 0.3], [-0.5, 0.45]];
        ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
        for (i = 1; i < 4; i++) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
        ctx.moveTo(pts[4][0] * w, pts[4][1] * h); for (i = 5; i < 7; i++) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
        ctx.moveTo(-0.5 * w, 0.1 * h); ctx.lineTo(0.05 * w, 0.2 * h); ctx.lineTo(0.5 * w, -0.45 * h);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(0.2 * w, 0.05 * h); ctx.lineTo(-w / 2, 0.1 * h); ctx.fill();
      } else ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else { ctx.fillStyle = U.css(A.PAPER); ctx.fillRect(-w / 2, -h / 2, w, h); }
    /* 画びょう */
    ctx.fillStyle = ['#e24b3c', '#2f8be0', '#3fb35a', '#f2c230'][(kind.length) % 4];
    ctx.beginPath(); ctx.arc(0, -h / 2 + fr * 0.3, Math.max(1.5, w * 0.07), 0, U.TAU); ctx.fill();
    ctx.restore();
  }
  /* 掲示板（奥の床に立っている） */
  function board(ctx) {
    var L = RP.light.c, col = [0.36, 0.44, 0.5];
    ctx.fillStyle = 'rgba(20,28,24,0.12)'; ctx.beginPath(); D.flat(ctx, BX0 - 0.1, BX1 + 0.1, 0.003, WZ - 0.1, WZ + 0.35); ctx.fill();
    D.box(ctx, BX0 + 0.2, BX0 + 0.3, 0, BY0, WZ + 0.02, WZ + 0.12, col);
    D.box(ctx, BX1 - 0.3, BX1 - 0.2, 0, BY0, WZ + 0.02, WZ + 0.12, col);
    D.box(ctx, (BX0 + BX1) / 2 - 0.05, (BX0 + BX1) / 2 + 0.05, 0, BY0, WZ + 0.02, WZ + 0.12, col);
    D.box(ctx, BX0, BX1, BY0, BY1, WZ, WZ + 0.08, [0.82, 0.68, 0.5], { kf: 1.0, kt: 1.05 });
    ctx.fillStyle = U.lit([0.9, 0.78, 0.6], 1, L); ctx.beginPath(); D.rectZ(ctx, BX0 + 0.08, BY0 + 0.08, BX1 - 0.08, BY1 - 0.08, WZ - 0.001); ctx.fill();
    ctx.fillStyle = U.lit([0.45, 0.52, 0.58], 1, L); ctx.beginPath(); D.rectZ(ctx, BX0 - 0.04, BY1, BX1 + 0.04, BY1 + 0.08, WZ - 0.01); ctx.fill();
  }
  GL.drawWall = function (ctx) {
    var L = RP.light.c;
    var xa = cam.unx(-40, WZ), xb = cam.unx(RP.view.W + 40, WZ);
    if (xb < BX0 - 1 || xa > BX1 + 1) return;
    board(ctx);
    for (var kind in SLOT) {
      var sl = SLOT[kind], it = GL.items[kind];
      if (sl.x < xa - 1 || sl.x > xb + 1) continue;
      if (!it) {
        /* まだの所：小さなくぎと、うすい四角 */
        var k = cam.k(WZ), sx = cam.sx(sl.x, WZ), sy = cam.sy(sl.y, WZ);
        ctx.strokeStyle = U.lit([0.6, 0.48, 0.32], 1, L, 0.6); ctx.lineWidth = 1;
        ctx.strokeRect(sx - PW * 0.5 * k, sy - PHT * 0.5 * k, PW * k, PHT * k);
        ctx.fillStyle = U.lit([0.5, 0.4, 0.3], 1, L);
        ctx.beginPath(); ctx.arc(sx, sy - PHT * 0.5 * k, Math.max(1, 0.025 * k), 0, U.TAU); ctx.fill();
        continue;
      }
      var nt = GL.newT[kind] || 0, wob = nt > 0 ? Math.sin(nt * 9) * 0.05 * U.sat(nt / 2) : 0;
      if (RP.game.ending === 'funny') wob += Math.sin(RP.game.t * 3 + sl.x) * 0.04;
      poster(ctx, kind, it.img, sl.x, sl.y, WZ, 1, wob);
      if (nt > 0) {
        var k2 = cam.k(WZ), cx = cam.sx(sl.x, WZ), cy = cam.sy(sl.y, WZ), q = 1 - nt / 4;
        ctx.strokeStyle = 'rgba(255,240,170,' + (0.8 * (1 - q)).toFixed(3) + ')'; ctx.lineWidth = 2;
        for (var i = 0; i < 6; i++) { var an = i * Math.PI / 3 + q * 2, r0 = PHT * 0.6 * k2, r1 = r0 + 0.25 * k2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0); ctx.lineTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1); ctx.stroke(); }
      }
    }
  };
  /* 飛んでいる絵（いちばん上） */
  GL.drawFly = function (ctx) {
    for (var i = 0; i < GL.fly.length; i++) {
      var f = GL.fly[i], sl = SLOT[f.kind], q = U.easeInOut(f.t);
      var x = U.lerp(f.from.x, sl.x, q), z = U.lerp(f.from.z, WZ, q), y = U.lerp(f.from.y, sl.y, q) + Math.sin(Math.PI * q) * 2.4;
      var sc = 1 + Math.sin(Math.PI * q) * 0.6;
      poster(ctx, f.kind, f.img, x, y, z, sc, Math.sin(q * 12) * 0.15 * (1 - q));
    }
  };
  GL.hits = function (list) {
    for (var kind in GL.items) (function (kk) {
      var sl = SLOT[kk], it = GL.items[kk];
      var b = D.sbox(sl.x - PW / 2, sl.x + PW / 2, sl.y - PHT / 2, sl.y + PHT / 2, WZ, WZ, 6);
      list.push({ pri: 8, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, kind: 'poster', poster: { kind: kk, img: it.img, rec: it.rec, design: it.design } });
    })(kind);
  };
})(window);
