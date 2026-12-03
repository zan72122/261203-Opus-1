/* 製氷 — 白い冷気（ゆっくり流れて床にたまる霧、ファンからの吹き出し、型のふちからあふれる冷気、湯気） */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U, V = SEI.view, cam = SEI.cam, Wd = SEI.world, S = SEI.scene;
  var F = SEI.fog = { parts: [], max: 115 };
  var SH = Wd.shell, B = Wd.block;
  var sprites = [], warm = [];
  var rnd = U.rng(2024);

  /* 霧のかたまりの絵（ふちがやわらかく、中に筋がある） */
  function makeSprites() {
    var nz = U.makeNoise(55);
    for (var k = 0; k < 4; k++) {
      var w = 192, h = 128;
      var cv = U.canvas(w, h), c = cv.getContext('2d'), id = c.createImageData(w, h), d = id.data;
      var wv = U.canvas(w, h), wc = wv.getContext('2d'), wid = wc.createImageData(w, h), wd = wid.data;
      for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) {
        var x = (i + 0.5) / w * 2 - 1, y = (j + 0.5) / h * 2 - 1;
        var r2 = x * x + y * y;
        if (r2 >= 1) continue;
        var fall = (1 - r2); fall *= fall;
        var n = nz.fbm(x * 2.2 + k * 7.3, y * 1.4 - k * 3.1, 4);
        var a = fall * U.sat(0.55 + n * 1.25);
        a = Math.pow(a, 1.15);
        var o = (j * w + i) * 4;
        d[o] = 230; d[o + 1] = 238; d[o + 2] = 244; d[o + 3] = a * 255;
        wd[o] = 255; wd[o + 1] = 244; wd[o + 2] = 222; wd[o + 3] = a * 255;
      }
      c.putImageData(id, 0, 0); wc.putImageData(wid, 0, 0);
      sprites.push(cv); warm.push(wv);
    }
  }

  F.init = function () { makeSprites(); };

  function spawn(o) {
    if (F.parts.length >= F.max) {
      /* いちばん古い床の霧をゆずる */
      for (var i = 0; i < F.parts.length; i++) if (F.parts[i].kind === 0) { F.parts.splice(i, 1); break; }
      if (F.parts.length >= F.max) return null;
    }
    var p = {
      x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0,
      age: 0, life: o.life || 4, s0: o.s0 || 0.2, s1: o.s1 || 0.6, a: o.a || 0.2, flat: o.flat || 0.6,
      spr: (rnd() * 4) | 0, kind: o.kind || 0, sink: o.sink === undefined ? 0.2 : o.sink, drag: o.drag || 0.4, flip: rnd() < 0.5
    };
    F.parts.push(p);
    return p;
  }

  /* 型（わく／氷）にぶつかったら外へ押し出す */
  function boxPush(p, top) {
    var x0 = SH.x0 - 0.02, x1 = SH.x1 + 0.02, z0 = SH.z0 - 0.02, z1 = SH.z1 + 0.02;
    if (p.y > top || p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) return;
    var dl = p.x - x0, dr = x1 - p.x, df = p.z - z0, db = z1 - p.z, m = Math.min(dl, dr, df, db);
    if (m === dl) { p.x = x0; p.vx = Math.min(p.vx, -0.03); }
    else if (m === dr) { p.x = x1; p.vx = Math.max(p.vx, 0.03); }
    else if (m === df) { p.z = z0; p.vz = Math.min(p.vz, -0.03); }
    else { p.z = z1; p.vz = Math.max(p.vz, 0.03); }
  }

  var acc = { floor: 0, fan: 0, spill: 0, vapor: 0, steam: 0, block: 0 };
  function rimPoint(o, top) {
    /* ふちの上の点と外向きの向き */
    var per = 2 * ((SH.x1 - SH.x0) + (SH.z1 - SH.z0)), s = rnd() * per, w = SH.x1 - SH.x0, dd = SH.z1 - SH.z0;
    if (s < w) { o.x = SH.x0 + s; o.z = SH.z0; o.nx = 0; o.nz = -1; }
    else if (s < w + dd) { o.x = SH.x1; o.z = SH.z0 + (s - w); o.nx = 1; o.nz = 0; }
    else if (s < 2 * w + dd) { o.x = SH.x1 - (s - w - dd); o.z = SH.z1; o.nx = 0; o.nz = 1; }
    else { o.x = SH.x0; o.z = SH.z1 - (s - 2 * w - dd); o.nx = -1; o.nz = 0; }
    o.y = top;
    return o;
  }
  var ro = {};

  F.update = function (dt, G) {
    var i, p, ps = F.parts;
    var cold = G.cold, lifted = G.liftY > 0.02;
    var shellTop = SH.y1 + G.liftY;
    var dens = U.sat(0.25 + cold * 0.75);
    /* 床にたまる霧 */
    var nFloor = 0;
    for (i = 0; i < ps.length; i++) if (ps[i].kind === 0) nFloor++;
    var want = Math.round(8 + 16 * dens);
    acc.floor += dt * 3;
    while (acc.floor > 1) {
      acc.floor -= 1;
      if (nFloor >= want) break;
      nFloor++;
      var fx = -3.2 + rnd() * 6.6, fz = -1.6 + rnd() * 4.3;
      if (Math.abs(fx) < 1.0 && Math.abs(fz) < 0.7) fx += fx < 0 ? -1.0 : 1.0;
      spawn({ kind: 0, x: fx, y: 0.04 + rnd() * 0.1, z: fz, vx: -0.04 - rnd() * 0.05, vz: -0.02 + rnd() * 0.03, life: 11 + rnd() * 8, s0: 0.55, s1: 1.05 + rnd() * 0.4, a: 0.18 + rnd() * 0.1, flat: 0.32, sink: 0, drag: 0.05 });
    }
    /* ファンからの吹き出し */
    var fans = S.cooler.fans, fanK = U.sat((G.fan - 1) / 10);
    acc.fan += dt * (1.2 + 9 * fanK);
    while (acc.fan > 1 && fans.length) {
      acc.fan -= 1;
      var fn = fans[(rnd() * fans.length) | 0], an = rnd() * U.TAU, rr = rnd() * 0.18;
      spawn({ kind: 1, x: fn.x + Math.cos(an) * rr, y: fn.y + Math.sin(an) * rr, z: fn.z - 0.03, vx: (rnd() - 0.5) * 0.15, vy: -0.05, vz: -(0.35 + 0.9 * fanK) * (0.7 + rnd() * 0.5), life: 3.5 + rnd() * 2, s0: 0.1, s1: 0.55 + rnd() * 0.3, a: 0.12 + 0.22 * fanK, flat: 0.55, sink: 0.22, drag: 0.35 });
    }
    /* 型のふちからあふれて落ちる冷気（凍っている間） */
    if (!lifted || G.phase === 'lift') {
      var spillRate = G.phase === 'idle' ? 1.2 : (2 + 9 * U.sat(cold));
      acc.spill += dt * spillRate;
      while (acc.spill > 1) {
        acc.spill -= 1;
        rimPoint(ro, shellTop + 0.015);
        var sp = 0.05 + rnd() * 0.08;
        spawn({ kind: 2, x: ro.x, y: ro.y, z: ro.z, vx: ro.nx * sp, vy: -0.02, vz: ro.nz * sp, life: 3 + rnd() * 2.5, s0: 0.06, s1: 0.4 + rnd() * 0.25, a: 0.2 + 0.16 * U.sat(cold), flat: 0.55, sink: 0.3, drag: 0.5 });
      }
      /* 開いた水面から立ちのぼる湯気のような霧（寒い空気と水のさかい） */
      if (G.phase === 'idle' || G.phase === 'freeze') {
        var sh = SEI.mold.openShape(G.P, G.t);
        var open = sh.hx * sh.hz;
        acc.vapor += dt * (2 + 10 * U.sat(cold)) * U.sat(open / 0.1);
        while (acc.vapor > 1) {
          acc.vapor -= 1;
          var ux = (rnd() * 2 - 1) * sh.hx * 0.85, uz = (rnd() * 2 - 1) * sh.hz * 0.85;
          spawn({ kind: 3, x: ux, y: B.y1 + 0.01, z: uz, vx: 0.01, vy: 0.05 + rnd() * 0.04, vz: 0, life: 1.6 + rnd() * 1.2, s0: 0.04, s1: 0.2 + rnd() * 0.12, a: 0.22, flat: 0.75, sink: -0.02, drag: 0.6 });
        }
      }
    }
    /* はがすときの湯気（すき間から、上へ） */
    if (G.steam > 0.01) {
      acc.steam += dt * 40 * G.steam;
      while (acc.steam > 1) {
        acc.steam -= 1;
        rimPoint(ro, SH.y0 + G.liftY + 0.02);
        var up = 0.25 + rnd() * 0.35;
        spawn({ kind: 4, x: ro.x, y: ro.y, z: ro.z, vx: ro.nx * (0.25 + rnd() * 0.3), vy: up, vz: ro.nz * (0.25 + rnd() * 0.3), life: 1.6 + rnd() * 1.2, s0: 0.08, s1: 0.5 + rnd() * 0.3, a: 0.42, flat: 0.8, sink: -0.08, drag: 1.1 });
      }
    }
    /* 氷のブロックから流れ落ちる冷気（余韻） */
    if (lifted && G.liftY > 0.5 && G.blockShown() && G.phase !== 'away') {
      acc.block += dt * (6 + 3 * U.sat(cold));
      while (acc.block > 1) {
        acc.block -= 1;
        var e = rnd() < 0.75;
        rimPoint(ro, e ? B.y1 + 0.005 : B.y0 + 0.2 + rnd() * 0.3);
        var bx = U.clamp(ro.x, B.x0, B.x1), bz = U.clamp(ro.z, B.z0, B.z1);
        spawn({ kind: 5, x: bx + ro.nx * 0.01, y: ro.y, z: bz + ro.nz * 0.01, vx: ro.nx * 0.035, vy: -0.02, vz: ro.nz * 0.035, life: 5.5 + rnd() * 3.5, s0: 0.05, s1: 0.45 + rnd() * 0.35, a: 0.27, flat: 0.45, sink: 0.12, drag: 0.35 });
      }
    }
    /* できごと */
    for (i = 0; i < G.ev.length; i++) {
      var ev = G.ev[i];
      if (ev.type === 'surge' || ev.type === 'start') burstCold(G, ev.type === 'start' ? 22 : 14);
      if (ev.type === 'surge' || ev.type === 'puff') puffAt(ev.x, ev.y, ev.type === 'puff' ? 7 : 5);
      if (ev.type === 'stall' || ev.type === 'restart') {
        /* 冷凍機が止まる・動きだす：ふわっと白い息 */
        var fns = S.cooler.fans;
        for (var fk = 0; fk < fns.length; fk++) for (var fj = 0; fj < 4; fj++) {
          spawn({ kind: 1, x: fns[fk].x + (rnd() - 0.5) * 0.3, y: fns[fk].y + (rnd() - 0.5) * 0.3, z: fns[fk].z - 0.05, vx: (rnd() - 0.5) * 0.2, vy: 0.05, vz: -0.25 - rnd() * 0.3, life: 2.5 + rnd(), s0: 0.15, s1: 0.6, a: 0.28, flat: 0.7, sink: 0.05, drag: 0.8 });
        }
      }
      if (ev.type === 'gush') burstCold(G, 10);
    }
    /* 動かす */
    var top = lifted ? B.y1 : shellTop;
    for (i = ps.length - 1; i >= 0; i--) {
      p = ps[i];
      p.age += dt;
      if (p.age >= p.life) { ps.splice(i, 1); continue; }
      p.vy -= p.sink * dt;
      var dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vz *= dr; p.vy *= Math.exp(-p.drag * 0.6 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      /* 床にとどいたら横へ広がる */
      var fl = 0.03 + p.s1 * 0.12 * (p.age / p.life);
      if (p.y < fl) {
        p.y = fl;
        if (p.vy < 0) {
          var hs = -p.vy * 0.6, hl = Math.sqrt(p.vx * p.vx + p.vz * p.vz) || 1;
          var ox = p.x, oz = p.z, ol = Math.sqrt(ox * ox + oz * oz) || 1;
          p.vx += (p.vx / hl * 0.5 + ox / ol * 0.5) * hs; p.vz += (p.vz / hl * 0.5 + oz / ol * 0.5) * hs;
          p.vy = 0;
        }
        if (p.kind !== 0 && p.kind !== 4) { p.sink = 0; p.drag = Math.min(p.drag, 0.25); }
      }
      if (p.kind !== 3) boxPush(p, top);
      /* 壁 */
      if (p.z > Wd.ZW - 0.1) { p.z = Wd.ZW - 0.1; p.vz = -Math.abs(p.vz) * 0.3; }
      if (p.x > Wd.XR - 0.1) { p.x = Wd.XR - 0.1; p.vx = -Math.abs(p.vx) * 0.3; }
    }
  };

  /* さわったとき：上から冷気がどっと降りてきて型をつつむ */
  function burstCold(G, n) {
    for (var k = 0; k < n; k++) {
      var x = SH.x0 + rnd() * (SH.x1 - SH.x0), z = SH.z0 + rnd() * (SH.z1 - SH.z0);
      spawn({ kind: 2, x: x * 1.1, y: 1.0 + rnd() * 0.5, z: z * 1.1, vx: (rnd() - 0.5) * 0.2, vy: -0.35 - rnd() * 0.3, vz: (rnd() - 0.5) * 0.2, life: 3 + rnd() * 2, s0: 0.25, s1: 0.75 + rnd() * 0.4, a: 0.16, flat: 0.6, sink: 0.25, drag: 0.7 });
    }
  }
  function puffAt(sx, sy, n) {
    if (sx === undefined) return;
    var w = cam.onPlaneY(sx, sy, 0.6) || cam.onPlaneZ(sx, sy, 0);
    if (!w) return;
    w[0] = U.clamp(w[0], -2.5, 3.0); w[2] = U.clamp(w[2], -1.2, 2.5); w[1] = U.clamp(w[1], 0.1, 1.6);
    for (var k = 0; k < n; k++) {
      var a = rnd() * U.TAU, sp = 0.2 + rnd() * 0.35;
      spawn({ kind: 6, x: w[0], y: w[1], z: w[2], vx: Math.cos(a) * sp, vy: (rnd() - 0.6) * 0.3, vz: Math.sin(a) * sp, life: 2 + rnd() * 1.2, s0: 0.08, s1: 0.45 + rnd() * 0.25, a: 0.3, flat: 0.75, sink: 0.25, drag: 1.4 });
    }
  }

  /* 霧は低い解像度の別のキャンバスに描いて、1回で重ねる（ふちがやわらかく、軽い） */
  var FS = 3, cvs = [null, null], vig = null;
  F.resize = function () {
    var w = Math.ceil(V.W / FS), h = Math.ceil(V.H / FS);
    for (var i = 0; i < 2; i++) { if (!cvs[i] || cvs[i].width !== w || cvs[i].height !== h) cvs[i] = U.canvas(w, h); }
    var c = cvs[1].getContext('2d'), W = V.W, H = V.H;
    vig = c.createRadialGradient(W * 0.5, H * 0.55, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.62);
    vig.addColorStop(0, 'rgba(8,14,22,0)'); vig.addColorStop(0.6, 'rgba(8,14,22,0.16)'); vig.addColorStop(1, 'rgba(8,14,22,0.55)');
  };
  F.area = 0;
  var q = [0, 0, 0];
  F.draw = function (main, G, layer) {
    var ps = F.parts, back = layer === 'back', sun = G.sun;
    var cv = cvs[back ? 0 : 1], c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(1 / FS, 0, 0, 1 / FS, 0, 0);
    var zb = SH.z1 + 0.03, xb = SH.x1 + 0.03;
    /* 部屋に満ちる薄いもや */
    if (back) {
      var hy = cam.p(0, 0, Wd.ZW, q)[1];
      var hz = 0.06 + 0.2 * U.sat(G.cold);
      var gr = c.createLinearGradient(0, hy - V.H * 0.35, 0, V.H);
      gr.addColorStop(0, 'rgba(215,228,238,0)'); gr.addColorStop(0.35, 'rgba(215,228,238,' + (hz * 0.9).toFixed(3) + ')');
      gr.addColorStop(0.6, 'rgba(215,228,238,' + (hz * 0.55).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(215,228,238,' + (hz * 0.3).toFixed(3) + ')');
      c.fillStyle = gr; c.fillRect(0, hy - V.H * 0.35, V.W, V.H);
    }
    if (back) F.area = 0;
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      var isBack = (p.z > zb || p.x > xb) && p.kind !== 3;
      if (isBack !== back) continue;
      var u = p.age / p.life;
      var env = U.sstep(0, 0.18, u) * (1 - U.sstep(0.55, 1, u));
      var a = p.a * env;
      if (a < 0.004) continue;
      cam.p(p.x, p.y, p.z, q);
      var s = (p.s0 + (p.s1 - p.s0) * U.easeOut(u)) * cam.f / q[2];
      if (s < 1) continue;
      var w = s * 2, h = s * 2 * p.flat;
      if (q[0] + w < 0 || q[0] - w > V.W || q[1] + h < 0 || q[1] - h > V.H) continue;
      F.area += w * h;
      c.globalAlpha = Math.min(1, a);
      var img = sprites[p.spr], x0 = q[0] - w * 0.5, y0 = q[1] - h * 0.5;
      if (p.flip) { c.setTransform(-1 / FS, 0, 0, 1 / FS, (q[0] * 2) / FS, 0); }
      c.drawImage(img, x0, y0, w, h);
      /* 日の光の中では明るく光る */
      var lit = Wd.sunAt(p.x, p.y, p.z) * sun * (p.kind === 4 ? 0.3 : 0.55);
      if (lit > 0.03) {
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = Math.min(0.6, a * lit);
        c.drawImage(warm[p.spr], x0, y0, w, h);
        c.globalCompositeOperation = 'source-over';
      }
      if (p.flip) c.setTransform(1 / FS, 0, 0, 1 / FS, 0, 0);
    }
    c.globalAlpha = 1;
    if (!back && vig) { c.fillStyle = vig; c.fillRect(0, 0, V.W, V.H); }
    main.save();
    main.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    main.globalAlpha = 1; main.globalCompositeOperation = 'source-over';
    main.drawImage(cv, 0, 0, cv.width * FS, cv.height * FS);
    main.restore();
  };
})(window);
