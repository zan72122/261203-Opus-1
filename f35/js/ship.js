/* ガントリークレーン — コンテナ船（船体・船橋・煙突・ハッチ・コンテナの積み付け・沈み込み・出港・タグボート） */
(function (g) {
  'use strict';
  const GC = g.GC, U = GC.U, cam = GC.cam, L = GC.light;
  const H = U.hex;

  /* ---------- 寸法（メートル） ---------- */
  const XB = -150, XS = 68, Z1 = 3.5, Z2 = 35.5, ZC = 19.5, HB = 16;
  const DECK = 10.2, HATCH = 11.6, TIER = 2.59, RW = 2.5, CL = 12.19, CW = 2.44;
  const BAYS = [36, 22, 8, -6, -20, -34, -48, -62, -76, -90, -122, -136];
  const NR = 12;
  const rowZ = (r) => Z1 + 2.25 + RW * r;
  /* コンテナの色（会社のマークはなし） */
  const CCOL = ['#a8342c', '#2f5f9e', '#3d7f4a', '#d9822b', '#8a8f96', '#e4e1d6', '#2d8a8c', '#7a3f2f', '#c9a227', '#5a4a8a', '#b8503a', '#3a6a8a', '#9a2a2a', '#6f8f3a']
    .map(H);

  const ship = GC.ship = {
    XB, XS, Z1, Z2, ZC, DECK, HATCH, TIER, BAYS, NR, rowZ, CL, CW, CCOL,
    ox: 0, oz: 0, sink: 0, bob: 0, bobT: 9, bobA: 0.13, y: 0, T: 0,
    bays: [], loaded: 0, lights: 0, smoke: 0, horn: 0, PER: 0.12
  };

  /* 船体の半分のはば（甲板の高さ） */
  function halfB(x) {
    if (x < -105) { const u = (x + 105) / (XB + 105); return HB * Math.sqrt(Math.max(0, 1 - u * u)); }
    if (x > 30) { const u = (x - 30) / (XS - 30); return HB - 4.2 * u * u; }
    return HB;
  }
  /* 水線でのはば（船尾は細くなる） */
  function halfW(x) {
    if (x < -105) { const u = (x + 105) / (XB - 6 + 105); return HB * Math.sqrt(Math.max(0, 1 - u * u)) * 0.97; }
    if (x > 22) { const u = (x - 22) / (XS - 22); return HB - 7.5 * Math.pow(u, 1.6); }
    return HB;
  }
  ship.halfB = halfB; ship.halfW = halfW;

  /* ---------- 積み付け ---------- */
  ship.init = function (seed) {
    const r = U.rng(seed || 1);
    ship.bays = [];
    ship.sink = 0; ship.bob = 0; ship.bobT = 9; ship.bobA = 0.13; ship.ox = 0; ship.oz = 0; ship.loaded = 0; ship.smoke = 0;
    for (let b = 0; b < BAYS.length; b++) {
      const x = BAYS[b], hb = Math.min(halfB(x - 6), halfB(x + 6));
      const rows = [];
      for (let i = 0; i < NR; i++) {
        const z = rowZ(i);
        const ok = Math.abs(z - ZC) + CW * 0.5 < hb - 0.6;
        let h = ok ? 5 : 0;
        if (ok && (i === 0 || i === NR - 1 || !(Math.abs(rowZ(i - 1) - ZC) + CW * 0.5 < hb - 0.6) || !(Math.abs(rowZ(i + 1) - ZC) + CW * 0.5 < hb - 0.6))) h = 4;
        if (ok && r() < 0.12) h += (r() < 0.5 ? -1 : 1);
        if (x < -110 && ok) h = Math.min(h, 4);
        const cols = [];
        for (let t = 0; t < 8; t++) cols.push(r.int(0, CCOL.length - 1));
        /* meta[段]：自分で積んだコンテナ（空・傾き・扉のひらき）。wob/wb/sw：ふらつき（大きさ・どの段から・いまのずれ） */
        rows.push({ h, cols, ok, meta: [], wob: 0, wb: 0, sw: 0 });
      }
      ship.bays.push({ x, rows });
    }
  };
  /* クレーンの受け持ち：段のくぼみを作り、積む順番を返す */
  ship.makeHole = function (bayIdx, slots, base) {
    const bay = ship.bays[bayIdx];
    const low = {};
    for (const s of slots) low[s[0]] = Math.min(low[s[0]] === undefined ? 99 : low[s[0]], s[1]);
    for (const k in low) bay.rows[k].h = low[k];
    /* くぼみ以外の列はそろえる */
    for (let i = 0; i < NR; i++) if (bay.rows[i].ok && low[i] === undefined) bay.rows[i].h = base || 5;
    return slots.map((s) => ({ bay: bayIdx, row: s[0], tier: s[1] }));
  };
  ship.bayIndex = function (x) { let bi = 0, bd = 1e9; for (let i = 0; i < BAYS.length; i++) { const d = Math.abs(BAYS[i] - x); if (d < bd) { bd = d; bi = i; } } return bi; };
  /* スロットの世界座標（コンテナの中心） */
  ship.slotPos = function (s, out) {
    out = out || {};
    out.x = BAYS[s.bay] + ship.ox; out.z = rowZ(s.row) + ship.oz;
    out.y = ship.y + HATCH + TIER * (s.tier + 0.5);
    return out;
  };
  /* 置く（積み終わり） */
  ship.place = function (s, colIdx) {
    const row = ship.bays[s.bay].rows[s.row];
    row.cols[s.tier] = colIdx;
    row.h = Math.max(row.h, s.tier + 1);
    ship.loaded++;
    ship.sink += ship.PER;
    ship.bobT = 0;
  };

  /* ---------- 主役のベイ（いちばん船尾がわ）に、自分でコンテナを置く・取る ---------- */
  ship.rowTop = function (r) { return ship.y + HATCH + TIER * ship.bays[0].rows[r].h; };
  ship.topBox = function (r) { const row = ship.bays[0].rows[r]; return row.h > 0 ? row.meta[row.h - 1] || null : null; };
  ship.putBox = function (r, box) {
    const row = ship.bays[0].rows[r], t = row.h;
    row.cols[t] = box.col; row.meta[t] = box; row.h = t + 1;
    /* 空のコンテナは軽いので、船はあまり沈まない */
    box.w = box.empty ? 0.35 : 1;
    ship.loaded++; ship.sink += ship.PER * box.w;
    return t;
  };
  ship.takeBox = function (r) {
    const row = ship.bays[0].rows[r];
    if (row.h <= 0) return null;
    const t = row.h - 1, box = row.meta[t];
    if (!box) return null;
    row.meta[t] = null; row.h = t;
    ship.loaded--; ship.sink -= ship.PER * (box.w || 1);
    return box;
  };
  /* 船をゆらす（a：ゆれの大きさ m） */
  ship.kick = function (a) { ship.bobT = 0; ship.bobA = a; };

  ship.update = function (dt) {
    ship.T += dt;
    ship.bobT += dt;
    const t = ship.bobT;
    ship.bob = t < 7 ? -ship.bobA * Math.exp(-t / 0.9) * Math.cos(t * 3.6) : 0;
    ship.y = -ship.sink + ship.bob;
    ship.horn = Math.max(0, ship.horn - dt);
    /* ふらつく列はゆらゆら、傾くコンテナはゆっくり傾く */
    if (ship.bays.length) {
      const rows = ship.bays[0].rows;
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        row.sw = row.wob > 0 ? Math.sin(ship.T * 2.3 + r * 1.7) * row.wob * (0.8 + 0.2 * Math.sin(ship.T * 0.7 + r)) : 0;
        for (let k = 0; k < row.h; k++) {
          const m = row.meta[k];
          if (!m) continue;
          if (m.tilt) m.ta = Math.min(1, (m.ta || 0) + dt * 2.2);
          const want = (m.empty || m.open) ? 1 : 0;
          m.door = U.approach(m.door === undefined ? want : m.door, want, 7, dt);
        }
      }
    }
  };

  /* ---------- 描く ---------- */
  const tmpC = [0, 0, 0];
  function face(ctx, base, nx, ny, nz, dist) { ctx.fillStyle = L.col(base, nx, ny, nz, dist); }
  const HULL = H('#22314f'), RED = H('#8e2b24'), WHITE = H('#e9e6df'), DECKC = H('#59605a'), HATCHC = H('#5f6b62'), LASH = H('#b9a548');
  const FUN = H('#22314f'), FUNB = H('#d8d4c8');

  /* 船体の陸側の面（甲板から水線まで）を x にそって帯で描く。zSide=-1 で陸側 */
  function hullSide(ctx, x0, x1, step) {
    const oy = ship.y, ox = ship.ox, oz = ship.oz;
    const redTop = 2.5 + oy;  /* 塗り分けの線（船が沈むと水に隠れる） */
    for (let x = x0; x < x1 - 0.01; x += step) {
      const xa = x, xb = Math.min(x1, x + step);
      const ba = halfB(xa), bb = halfB(xb), wa = halfW(xa), wb = halfW(xb);
      const za = ZC - ba + oz, zb = ZC - bb + oz, wza = ZC - wa + oz, wzb = ZC - wb + oz;
      /* 面の向き（おおよそ） */
      let nx = (zb - za), nz = -(xb - xa);
      const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      const ny = -0.15 * (ba - wa) / 8;
      const dist = cam.dist(xa + ox, 5, za);
      const yt = DECK + oy;
      /* 上の紺 */
      const ylow = Math.max(0, redTop);
      ctx.beginPath();
      if (!polyQ(ctx, xa + ox, yt, za, xb + ox, yt, zb, xb + ox, ylow, lerpZ(zb, wzb, yt, ylow), xa + ox, ylow, lerpZ(za, wza, yt, ylow))) continue;
      face(ctx, HULL, nx, ny, nz, dist); ctx.fill();
      if (redTop > 0) {
        ctx.beginPath();
        polyQ(ctx, xa + ox, redTop, lerpZ(za, wza, yt, redTop), xb + ox, redTop, lerpZ(zb, wzb, yt, redTop), xb + ox, 0, wzb, xa + ox, 0, wza);
        face(ctx, RED, nx, ny, nz, dist); ctx.fill();
      }
    }
  }
  function lerpZ(zTop, zW, yt, y) { const u = U.sat((yt - y) / (yt + 0.0001)); return zTop + (zW - zTop) * u; }
  function polyQ(ctx, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
    if (!cam.p(ax, ay, az)) return false; ctx.moveTo(cam.sx, cam.sy);
    if (!cam.p(bx, by, bz)) return false; ctx.lineTo(cam.sx, cam.sy);
    if (!cam.p(cx, cy, cz)) return false; ctx.lineTo(cam.sx, cam.sy);
    if (!cam.p(dx, dy, dz)) return false; ctx.lineTo(cam.sx, cam.sy);
    ctx.closePath();
    return true;
  }
  ship.polyQ = polyQ;

  /* 船尾の面（+x を向く平らな面） */
  function transom(ctx) {
    const oy = ship.y, ox = ship.ox, oz = ship.oz;
    const x = XS + ox, bt = halfB(XS), bw = halfW(XS) * 0.75;
    const yt = DECK + oy + 1.2, redTop = 2.5 + oy;
    const dist = cam.dist(x, 5, ZC + oz);
    /* 船尾の角（岸壁がわの船側と、すぼまった船尾板のすきまをうめる） */
    {
      const ws = halfW(XS), yd = DECK + oy, yl = Math.max(0, redTop);
      const zs = (y) => lerpZ(ZC - bt, ZC - ws, yd, y) + oz;
      const pts = [x, yt, ZC - bt + oz, x, yd, ZC - bt + oz, x, yl, zs(yl), x - 1.5, yl, ZC - bw + oz];
      ctx.beginPath(); GC.polyClip(ctx, pts, 4);
      face(ctx, HULL, 0.75, -0.05, -0.66, dist); ctx.fill();
      if (redTop > 0) {
        const pr = [x, redTop, zs(redTop), x, 0, ZC - ws + oz, x - 2.2, 0, ZC - bw * 0.9 + oz, x - 1.5, redTop, ZC - bw + oz];
        ctx.beginPath(); GC.polyClip(ctx, pr, 4);
        face(ctx, RED, 0.75, -0.05, -0.66, dist); ctx.fill();
      }
    }
    ctx.beginPath();
    cam.p(x, yt, ZC - bt + oz); ctx.moveTo(cam.sx, cam.sy);
    cam.p(x, yt, ZC + bt + oz); ctx.lineTo(cam.sx, cam.sy);
    cam.p(x - 1.5, Math.max(0, redTop), ZC + bw + oz); ctx.lineTo(cam.sx, cam.sy);
    cam.p(x - 1.5, Math.max(0, redTop), ZC - bw + oz); ctx.lineTo(cam.sx, cam.sy);
    ctx.closePath();
    face(ctx, HULL, 1, -0.05, 0, dist); ctx.fill();
    if (redTop > 0) {
      ctx.beginPath();
      cam.p(x - 1.5, redTop, ZC - bw + oz); ctx.moveTo(cam.sx, cam.sy);
      cam.p(x - 1.5, redTop, ZC + bw + oz); ctx.lineTo(cam.sx, cam.sy);
      cam.p(x - 2.2, 0, ZC + bw * 0.9 + oz); ctx.lineTo(cam.sx, cam.sy);
      cam.p(x - 2.2, 0, ZC - bw * 0.9 + oz); ctx.lineTo(cam.sx, cam.sy);
      ctx.closePath(); face(ctx, RED, 1, -0.05, 0, dist); ctx.fill();
    }
    /* 喫水の目もり（白い短い線） */
    ctx.fillStyle = L.col(WHITE, 1, 0, 0, dist);
    for (let k = 0; k < 9; k++) {
      const yy = oy + 0.6 + k * 1.0;
      if (yy < 0.05) continue;
      if (!cam.p(x - 1.0, yy, ZC - bw * 0.82 + oz)) continue;
      const kk = cam.k(cam.sz);
      ctx.fillRect(cam.sx, cam.sy - kk * 0.1, kk * (k % 2 ? 0.6 : 1.2), Math.max(1, kk * 0.2));
    }
    /* 船尾のふち（白い線） */
    ctx.strokeStyle = L.col(WHITE, 0, 1, 0, dist); ctx.lineWidth = Math.max(1, cam.k(cam.depth(x, yt, ZC)) * 0.25);
    ctx.beginPath(); GC.line(ctx, x, yt, ZC - bt + oz, x, yt, ZC + bt + oz); ctx.stroke();
  }

  /* コンテナ1個の見える面（+x の扉側・-z の横）を描く */
  const CTMP = [0, 0, 0];
  function cont(ctx, x, y, z, ci, faces, dist, len) {
    const col = CCOL[ci];
    const hx = (len || CL) * 0.5, hz = CW * 0.5, h = TIER - 0.03;
    /* -z の面（長い横） */
    if (faces & 1) {
      ctx.beginPath();
      if (polyQ(ctx, x - hx, y, z - hz, x + hx, y, z - hz, x + hx, y + h, z - hz, x - hx, y + h, z - hz)) {
        L.col(col, 0, 0, -1, dist, CTMP);
        ctx.fillStyle = U.css(CTMP); ctx.fill();
      }
    }
    /* +x の面（扉） */
    if (faces & 2) {
      ctx.beginPath();
      if (polyQ(ctx, x + hx, y, z - hz, x + hx, y, z + hz, x + hx, y + h, z + hz, x + hx, y + h, z - hz)) {
        L.col(col, 1, 0, 0, dist, CTMP);
        ctx.fillStyle = U.css(U.mul(CTMP, 0.92)); ctx.fill();
      }
    }
    /* 上の面（上から見えるとき） */
    if (faces & 8) {
      ctx.beginPath();
      if (polyQ(ctx, x - hx, y + h, z - hz, x + hx, y + h, z - hz, x + hx, y + h, z + hz, x - hx, y + h, z + hz)) {
        L.col(col, 0, 1, 0, dist, CTMP);
        ctx.fillStyle = U.css(CTMP); ctx.fill();
      }
    }
    /* 下の面（下から見上げたとき） */
    if (faces & 4) {
      ctx.beginPath();
      if (polyQ(ctx, x - hx, y, z - hz, x + hx, y, z - hz, x + hx, y, z + hz, x - hx, y, z + hz)) {
        L.col(col, 0, -1, 0, dist, CTMP);
        ctx.fillStyle = U.css(U.mul(CTMP, 0.8)); ctx.fill();
      }
    }
  }
  ship.cont = cont;
  /* 近いコンテナの細かいところ（波板・扉の線） */
  function contDetail(ctx, x, y, z, faces, dist, len) {
    const hx = (len || CL) * 0.5, hz = CW * 0.5, h = TIER - 0.03;
    const k = cam.k(cam.depth(x, y, z));
    if (k < 3.2) return;
    ctx.beginPath();
    if (faces & 1) {
      const n = Math.min(40, Math.round(len ? len / 0.6 : 20));
      for (let i = 1; i < n; i++) {
        const xx = x - hx + (2 * hx) * i / n;
        GC.line(ctx, xx, y + 0.12, z - hz - 0.01, xx, y + h - 0.12, z - hz - 0.01);
      }
    }
    if (faces & 2) {
      GC.line(ctx, x + hx + 0.01, y + 0.1, z, x + hx + 0.01, y + h - 0.1, z);
      GC.line(ctx, x + hx + 0.01, y + 0.4, z - hz * 0.5, x + hx + 0.01, y + h - 0.4, z - hz * 0.5);
      GC.line(ctx, x + hx + 0.01, y + 0.4, z + hz * 0.5, x + hx + 0.01, y + h - 0.4, z + hz * 0.5);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = Math.max(0.6, k * 0.06); ctx.stroke();
    /* 上下のふち（角金具の線） */
    ctx.beginPath();
    if (faces & 1) { GC.line(ctx, x - hx, y + h - 0.08, z - hz - 0.01, x + hx, y + h - 0.08, z - hz - 0.01); GC.line(ctx, x - hx, y + 0.08, z - hz - 0.01, x + hx, y + 0.08, z - hz - 0.01); }
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = Math.max(0.6, k * 0.12); ctx.stroke();
  }
  ship.contDetail = contDetail;

  /* 扉（+x の面）がひらいたコンテナ：中の暗いところと、外にひらいた2枚の扉。open 0..1 */
  const DOOR = [0, 0, 0];
  function contDoors(ctx, x, y, z, ci, open, dist) {
    if (open < 0.02 || cam.x < x + CL * 0.5) return;
    const hx = CL * 0.5, hz = CW * 0.5, h = TIER - 0.03, xf = x + hx + 0.02;
    ctx.beginPath();
    if (polyQ(ctx, xf, y + 0.12, z - hz + 0.12, xf, y + 0.12, z + hz - 0.12, xf, y + h - 0.1, z + hz - 0.12, xf, y + h - 0.1, z - hz + 0.12)) {
      ctx.fillStyle = 'rgba(26,22,30,' + (0.92 * U.sat(open * 1.6)).toFixed(3) + ')'; ctx.fill();
    }
    const th = open * 1.85, sn = Math.sin(th), cs = Math.cos(th), w = hz - 0.02;
    L.col(CCOL[ci], 0.6, 0, -0.8, dist, DOOR);
    ctx.fillStyle = U.css(U.mul(DOOR, 0.85));
    for (const sg of [-1, 1]) {
      const zh = z + sg * hz, tx = xf + sn * w, tz = zh - sg * cs * w;
      ctx.beginPath();
      if (polyQ(ctx, xf, y + 0.05, zh, tx, y + 0.05, tz, tx, y + h - 0.05, tz, xf, y + h - 0.05, zh)) ctx.fill();
    }
  }
  ship.contDoors = contDoors;
  /* 傾いたコンテナ（tilt：ラジアン、+ で海がわへ傾く。ta：傾きのとちゅう 0..1） */
  function contTilted(ctx, x, y, z, m, dist) {
    const sg = m.tilt > 0 ? 1 : -1, a = -m.tilt * (m.ta === undefined ? 1 : m.ta);
    const pz = z + (m.dz || 0) * (m.ta === undefined ? 1 : m.ta) + sg * CW * 0.5;
    const vz = -sg * CW * 0.5, vy = TIER * 0.5, ca = Math.cos(a), sa = Math.sin(a);
    const cz = pz + vz * ca - vy * sa, cy = y + vz * sa + vy * ca;
    GC.beam(ctx, x - CL * 0.5, cy, cz, x + CL * 0.5, cy, cz, CW, TIER - 0.03, CCOL[m.col], { side: [0, sa, ca] });
    if (m.door > 0.02 && Math.abs(a) < 0.4) contDoors(ctx, x, cy - vy, cz, m.col, m.door, dist);
    void dist;
  }
  ship.contTilted = contTilted;

  /* 1つのベイ（ハッチカバー・ラッシングブリッジ・コンテナ）。insert: このベイの中に入る吊り荷 */
  function drawBay(ctx, bi, inserts) {
    const bay = ship.bays[bi];
    const x = bay.x + ship.ox, oy = ship.y, oz = ship.oz;
    const dist = cam.dist(x, 15, ZC + oz);
    const hb = Math.min(halfB(bay.x - 6), halfB(bay.x + 6));
    /* ハッチカバー */
    GC.box(ctx, x, oy + (DECK + HATCH) * 0.5, ZC + oz, CL * 0.5 + 0.3, (HATCH - DECK) * 0.5, hb - 1.2, HATCHC);
    /* となりのベイ（+x 側）の高さ */
    const nxt = bi > 0 ? ship.bays[bi - 1] : null;
    const nearX = nxt && (nxt.x - bay.x) < 16;
    let ins = 0;
    /* 海側の列から陸側へ */
    for (let r = NR - 1; r >= 0; r--) {
      const row = bay.rows[r];
      const z = rowZ(r) + oz;
      /* この列より手前（陸側）に入る吊り荷は、ここより前に描く */
      while (inserts && ins < inserts.length && inserts[ins].z > z) { inserts[ins].draw(ctx); ins++; }
      if (!row.ok || row.h <= 0) continue;
      const lowerLand = r === 0 ? 0 : bay.rows[r - 1].h;
      const nh = nearX && nxt.rows[r] ? nxt.rows[r].h : 0;
      const nh2 = nearX && r > 0 && nxt.rows[r - 1] ? nxt.rows[r - 1].h : 0;
      for (let t = 0; t < row.h; t++) {
        let faces = 0;
        const y = oy + HATCH + TIER * t;
        const m = row.meta[t];
        if (t >= lowerLand || r === 0 || m || row.wob > 0) faces |= 1;
        if (t >= Math.min(nh, nh2 + 1) || !nearX || r <= 1) faces |= 2;
        if (t === row.h - 1 && cam.y > y + TIER) faces |= 8;
        if (!faces) continue;
        const zz = (row.wob > 0 && t >= row.wb) ? z + row.sw * (t - row.wb + 1) : z;
        if (m && m.tilt) { contTilted(ctx, x, y, zz, m, dist); continue; }
        cont(ctx, x, y, zz, row.cols[t], faces, dist);
        if (bi === 0) contDetail(ctx, x, y, zz, faces, dist);
        if (m && m.door > 0.02) contDoors(ctx, x, y, zz, m.col, m.door, dist);
      }
    }
    while (inserts && ins < inserts.length) { inserts[ins].draw(ctx); ins++; }
    /* ラッシングブリッジ（ベイの間の足場、黄色っぽい） */
    if (nearX || bi === 0) {
      const lx = x + CL * 0.5 + 0.8;
      ctx.strokeStyle = L.col(LASH, 1, 0, 0, dist); ctx.lineWidth = Math.max(0.7, cam.k(cam.depth(lx, 14, ZC)) * 0.18);
      ctx.beginPath();
      const zA = ZC - hb + 1.6 + oz, zB = ZC + hb - 1.6 + oz;
      for (let lv = 1; lv <= 2; lv++) GC.line(ctx, lx, oy + HATCH + lv * TIER, zA, lx, oy + HATCH + lv * TIER, zB);
      for (let zz = zA; zz <= zB; zz += 5) GC.line(ctx, lx, oy + HATCH, zz, lx, oy + HATCH + 2 * TIER, zz);
      ctx.stroke();
    }
  }

  /* 船橋（白い居住区）・マスト */
  function deckhouse(ctx) {
    const ox = ship.ox, oy = ship.y, oz = ship.oz;
    const x0 = -112 + ox, x1 = -100 + ox;
    const winOn = ship.lights;
    const deco = (c, f, SX, SY, q, nx, ny, nz, dist) => {
      if (!(nx > 0.5 || nz < -0.5)) return;
      /* 窓の列 */
      const k = cam.k(dist);
      if (k < 0.6) return;
      c.fillStyle = winOn > 0.05 ? 'rgba(255,214,150,' + (0.35 + 0.6 * winOn).toFixed(3) + ')' : 'rgba(40,50,70,0.55)';
      for (let lv = 0; lv < 6; lv++) {
        const u = (lv + 0.55) / 6.6;
        const ax = SX[q[0]] + (SX[q[3]] - SX[q[0]]) * u, ay = SY[q[0]] + (SY[q[3]] - SY[q[0]]) * u;
        const bx = SX[q[1]] + (SX[q[2]] - SX[q[1]]) * u, by = SY[q[1]] + (SY[q[2]] - SY[q[1]]) * u;
        void ax; void bx;
        const n = 8;
        for (let i = 0; i < n; i++) {
          const v = (i + 0.3) / n;
          const px = ax + (bx - ax) * v, py = ay + (by - ay) * v;
          c.fillRect(px, py, Math.max(1, (bx - ax) / n * 0.5), Math.max(1, k * 0.9));
        }
      }
    };
    void deco;
    GC.box(ctx, (x0 + x1) / 2, oy + DECK + 15, ZC + oz, 6, 15, 11, WHITE, { deco: winDeco });
    /* 船橋の甲板（はば一杯のウイング） */
    GC.box(ctx, (x0 + x1) / 2 + 0.5, oy + DECK + 31, ZC + oz, 5.5, 1.2, 16.2, WHITE);
    /* マスト */
    GC.beam(ctx, x0 + 6, oy + DECK + 32, ZC + oz, x0 + 6, oy + DECK + 40, ZC + oz, 0.6, 0.6, WHITE);
    ship.mastTop = [x0 + 6, oy + DECK + 40.3, ZC + oz];
  }
  let winLevels = 6;
  function winDeco(c, f, SX, SY, q, nx, ny, nz, dist) {
    if (!(nx > 0.5 || nz < -0.5)) return;
    const k = cam.k(dist);
    if (k < 0.5) return;
    const on = ship.lights;
    c.fillStyle = on > 0.05 ? 'rgba(255,212,150,' + (0.3 + 0.65 * on).toFixed(3) + ')' : 'rgba(40,48,66,0.6)';
    /* q: 面の4点。0→1 が横、0→3(または 0→2) が縦の場合がある：どちらにも対応する */
    const p0x = SX[q[0]], p0y = SY[q[0]];
    /* 縦の辺 = y の差が大きいほう */
    const e1x = SX[q[1]] - p0x, e1y = SY[q[1]] - p0y, e3x = SX[q[3]] - p0x, e3y = SY[q[3]] - p0y;
    let hx, hy, vx, vy;
    if (Math.abs(e1y) > Math.abs(e3y)) { vx = e1x; vy = e1y; hx = e3x; hy = e3y; } else { vx = e3x; vy = e3y; hx = e1x; hy = e1y; }
    const n = Math.max(3, Math.min(10, Math.round(Math.hypot(hx, hy) / 6)));
    for (let lv = 0; lv < winLevels; lv++) {
      const u = (lv + 0.45) / (winLevels + 0.2);
      for (let i = 0; i < n; i++) {
        const v = (i + 0.25) / n;
        const px = p0x + vx * u + hx * v, py = p0y + vy * u + hy * v;
        c.fillRect(px, py, Math.max(0.8, Math.abs(hx) / n * 0.45), Math.max(0.8, Math.abs(vy) / winLevels * 0.32));
      }
    }
  }

  /* 煙突 */
  function funnel(ctx) {
    const ox = ship.ox, oy = ship.y, oz = ship.oz;
    const x = -103.5 + ox, z = ZC + 1 + oz;
    GC.box(ctx, x, oy + DECK + 36, z, 2.6, 4.5, 3.6, FUN);
    GC.box(ctx, x, oy + DECK + 37.6, z, 2.65, 0.8, 3.65, FUNB);
    ship.funnelTop = [x, oy + DECK + 40.5, z];
  }

  /* 船首の盛り上がり（ブルワーク） */
  function bow(ctx) {
    const ox = ship.ox, oy = ship.y, oz = ship.oz;
    const dist = cam.dist(XB + ox, 10, ZC);
    ctx.beginPath();
    let first = true;
    for (let x = XB; x <= -128; x += 3) {
      const b = halfB(x);
      if (!cam.p(x + ox, oy + DECK + 2.8, ZC - b + oz)) continue;
      if (first) { ctx.moveTo(cam.sx, cam.sy); first = false; } else ctx.lineTo(cam.sx, cam.sy);
    }
    for (let x = -128; x >= XB; x -= 3) {
      const b = halfB(x);
      if (!cam.p(x + ox, oy + DECK, ZC - b + oz)) continue;
      ctx.lineTo(cam.sx, cam.sy);
    }
    ctx.closePath();
    ctx.fillStyle = L.col(HULL, 0.3, 0, -1, dist); ctx.fill();
  }

  /* 船全体。inserts: [{bay, z, draw}]（クレーンの吊り荷をベイの中に差しこむ） */
  ship.draw = function (ctx, inserts) {
    const oy = ship.y, ox = ship.ox, oz = ship.oz;
    /* 甲板（見えるところだけ：船尾の低いところ） */
    const dd = cam.dist(50 + ox, 10, ZC + oz);
    ctx.beginPath();
    let first = true;
    /* （作業中の寄りの画角は少し高いので、甲板を船首から船尾まで描く） */
    const dx0 = cam.y > DECK + oy + 1 ? XB : 40;
    for (let x = dx0; x <= XS; x += 4) {
      const b = halfB(x);
      if (!cam.p(x + ox, oy + DECK, ZC - b + oz)) continue;
      if (first) { ctx.moveTo(cam.sx, cam.sy); first = false; } else ctx.lineTo(cam.sx, cam.sy);
    }
    for (let x = XS; x >= dx0; x -= 4) {
      const b = halfB(x);
      if (cam.p(x + ox, oy + DECK, ZC + b + oz)) ctx.lineTo(cam.sx, cam.sy);
    }
    ctx.closePath(); ctx.fillStyle = L.col(DECKC, 0, 1, 0, dd); ctx.fill();
    /* 奥から：船首のベイ → 船橋 → ベイ → 煙突 */
    const order = [];
    for (let i = BAYS.length - 1; i >= 0; i--) order.push(i);
    bow(ctx);
    let houseDone = false, funnelDone = false;
    for (const bi of order) {
      const bx = BAYS[bi];
      if (!houseDone && bx > -106) { deckhouse(ctx); funnel(ctx); houseDone = true; funnelDone = true; }
      const ins = inserts ? inserts.filter((q) => q.bay === bi).sort((a, b) => b.z - a.z) : null;
      drawBay(ctx, bi, ins);
    }
    if (!houseDone) deckhouse(ctx);
    if (!funnelDone) funnel(ctx);
    /* 船体の陸側の面と船尾（いちばん手前） */
    hullSide(ctx, XB, XS, 6);
    transom(ctx);
    /* 甲板のふちの白い線 */
    ctx.strokeStyle = L.col(WHITE, 0, 0.5, -1, cam.dist(0, 10, Z1)); ctx.lineWidth = 1;
    ctx.beginPath();
    first = true;
    for (let x = XB; x <= XS; x += 6) {
      const b = halfB(x);
      if (!cam.p(x + ox, oy + DECK - 0.4, ZC - b + oz)) continue;
      if (first) { ctx.moveTo(cam.sx, cam.sy); first = false; } else ctx.lineTo(cam.sx, cam.sy);
    }
    ctx.stroke();
  };

  /* ---------- タグボート ---------- */
  /* 上から見た船体の形（前 f, 横 s）：とがった船首・丸い船尾 */
  const TUG = [[14, 0], [11, 3.6], [6, 5.2], [-8, 5.2], [-12.5, 4.2], [-14, 2], [-14, -2], [-12.5, -4.2], [-8, -5.2], [6, -5.2], [11, -3.6]];
  const TUGR = H('#a8322a'), TUGK = H('#1f2024'), TUGW = H('#ecebe4');
  /* 縦にのばした多角形（側面と上面）。凸形なので、見える面どうしは重ならない */
  function prism(ctx, pts, y0, y1, col, topCol, P) {
    const n = pts.length;
    const W = pts.map((p) => P(p[0], p[1]));
    let cx = 0, cz = 0;
    for (const w of W) { cx += w[0]; cz += w[2]; }
    cx /= n; cz /= n;
    const dist = cam.dist(cx, (y0 + y1) / 2, cz);
    for (let i = 0; i < n; i++) {
      const a = W[i], b = W[(i + 1) % n];
      let nx = b[2] - a[2], nz = -(b[0] - a[0]);
      /* 外向きにする */
      const mx = (a[0] + b[0]) / 2 - cx, mz = (a[2] + b[2]) / 2 - cz;
      if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
      const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      if ((cam.x - (a[0] + b[0]) / 2) * nx + (cam.z - (a[2] + b[2]) / 2) * nz <= 0) continue;
      ctx.beginPath();
      if (!polyQ(ctx, a[0], y1, a[2], b[0], y1, b[2], b[0], y0, b[2], a[0], y0, a[2])) continue;
      ctx.fillStyle = L.col(col, nx, 0, nz, dist); ctx.fill();
    }
    if (topCol && cam.y > y1) {
      ctx.beginPath();
      let first = true;
      for (const w of W) { if (!cam.p(w[0], y1, w[2])) return; if (first) { ctx.moveTo(cam.sx, cam.sy); first = false; } else ctx.lineTo(cam.sx, cam.sy); }
      ctx.closePath(); ctx.fillStyle = L.col(topCol, 0, 1, 0, dist); ctx.fill();
    }
  }
  ship.drawTug = function (ctx, tg) {
    if (tg.a < 0.02) return;
    ctx.globalAlpha = tg.a;
    const ca = Math.cos(tg.ang), sa = Math.sin(tg.ang);
    const P = (f, sd) => [tg.x + ca * f - sa * sd, 0, tg.z + sa * f + ca * sd];
    const bob = Math.sin(GC.game.t * 1.3 + tg.x) * 0.12;
    /* 船体（赤）・黒いゴムの防舷材・甲板 */
    prism(ctx, TUG, 0, 2.6 + bob, TUGR, null, P);
    const TF = TUG.map((p) => [p[0] * 1.03, p[1] * 1.06]);
    prism(ctx, TF, 2.2 + bob, 3.1 + bob, TUGK, H('#6a6560'), P);
    /* 船室・操舵室（窓）・マスト */
    const HSE = [[4, 3.2], [-6, 3.2], [-6, -3.2], [4, -3.2]];
    prism(ctx, HSE, 3.1 + bob, 5.6 + bob, TUGW, TUGW, P);
    const WH = [[3.2, 2.6], [-1.6, 2.6], [-1.6, -2.6], [3.2, -2.6]];
    prism(ctx, WH, 5.6 + bob, 8.0 + bob, TUGW, H('#d8d6ce'), P);
    /* 操舵室の窓（ぐるりと） */
    const wy = 7.0 + bob;
    ctx.strokeStyle = ship.lights > 0.1 ? 'rgba(255,214,150,' + (0.5 + 0.5 * ship.lights).toFixed(3) + ')' : 'rgba(40,52,74,0.9)';
    ctx.lineWidth = Math.max(1, cam.k(cam.depth(tg.x, wy, tg.z)) * 0.8);
    ctx.beginPath();
    let first = true;
    for (const w of [[3.25, 2.65], [3.25, -2.65], [-1.65, -2.65], [-1.65, 2.65], [3.25, 2.65]]) {
      const p = P(w[0], w[1]);
      if (!cam.p(p[0], wy, p[2])) continue;
      if (first) { ctx.moveTo(cam.sx, cam.sy); first = false; } else ctx.lineTo(cam.sx, cam.sy);
    }
    ctx.stroke();
    const m0 = P(0.5, 0);
    GC.beam(ctx, m0[0], 8 + bob, m0[2], m0[0], 11.5 + bob, m0[2], 0.35, 0.35, TUGK);
    /* 煙突（2本） */
    for (const sd of [-1.6, 1.6]) { const q = P(-4.5, sd); GC.beam(ctx, q[0], 5.6 + bob, q[2], q[0], 8.4 + bob, q[2], 1.0, 1.0, TUGK); }
    ctx.globalAlpha = 1;
    tg.mast = [m0[0], 11.7 + bob, m0[2]];
  };

  /* 船の明かり（たそがれ）：[x,y,z,色,大きさ] */
  ship.lamps = function (out) {
    const ox = ship.ox, oy = ship.y, oz = ship.oz;
    if (ship.mastTop) out.push([ship.mastTop[0], ship.mastTop[1], ship.mastTop[2], 0, 1.0]);
    out.push([XS + ox, oy + DECK + 1.5, ZC + oz, 0, 0.8]);
    out.push([-106 + ox, oy + DECK + 31, Z1 + oz - 0.2, 2, 0.9]);
    /* 甲板の照明 */
    for (let i = 0; i < 6; i++) out.push([BAYS[i * 2] + ox + 7, oy + HATCH + 2 * TIER + 0.5, Z1 + 2 + oz, 3, 0.6]);
    return out;
  };
})(window);
