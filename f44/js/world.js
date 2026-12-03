/* 飛行機の離陸 — 空港（滑走路・誘導路・エプロン・灯火・建物・遠くの山と町・デッキの手すり） */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, V = AP.view, cam = AP.cam, SK = AP.sky;
  var D = U.DEG;
  var W = AP.world = {};

  /* 配置（m）：見る人は原点、高さ16mの展望デッキ。北が奥 */
  W.RZ = 205;          /* 滑走路の中心線（東西） */
  W.RW = 45;           /* 滑走路の幅 */
  W.RX0 = -1500;       /* 西の端（荷物が重すぎると、ここの手前で止まる） */
  W.RX1 = 330;         /* 東の端（ここから西へ離陸） */
  W.TZ = 92;           /* 平行誘導路 */
  W.TW = 23;
  W.CX = 262;          /* 滑走路へ入る連絡誘導路 */
  W.HZ = 150;          /* 停止線（ここで待つ） */
  W.CONN = [-480, -1000];  /* 滑走路と平行誘導路をつなぐ道 */
  W.windV = 5;         /* 風（西から東へ吹く向きが＋、m/s）：進行が毎フレーム入れる */
  W.gust = 0;          /* 風のいきおい（ひゅーっと吹いたとき） */

  var rnd = U.rng(77);
  var pp = [], pt = {}, pts = [];
  function quad(x0, z0, x1, z1, y) { y = y || 0; return [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]; }

  /* ---------- 灯火 ---------- */
  /* 種類ごとの色。dir：決まった向きにだけ明るい灯（なければ全方向） */
  var LC = {
    edge: [1, 0.93, 0.78], cl: [1, 0.96, 0.88], thr: [0.35, 1, 0.5], end: [1, 0.18, 0.12], txe: [0.25, 0.45, 1],
    txc: [0.3, 1, 0.45], stop: [1, 0.15, 0.1], apron: [1, 0.78, 0.45], red: [1, 0.12, 0.08], white: [1, 1, 1], amber: [1, 0.7, 0.25],
    win: [1, 0.82, 0.55], city: [1, 0.8, 0.55], papi: [1, 0.2, 0.15]
  };
  W.lights = [];
  function L(x, y, z, kind, size, extra) {
    var o = { x: x, y: y, z: z, c: LC[kind], k: kind, s: size || 1, on: 1, ph: rnd() * 10 };
    if (extra) for (var k in extra) o[k] = extra[k];
    W.lights.push(o); return o;
  }

  /* ---------- 地面の形 ---------- */
  W.polys = [];      /* {pts, col, kind} を奥から順に */
  function P(ptsArr, col, kind) { W.polys.push({ p: ptsArr, col: col, kind: kind || 'pave' }); }

  W.init = function () {
    var x, i, z;
    W.lights.length = 0; W.polys.length = 0;
    W.blds = [];
    function B(x, z, w, d, h, col, win, roof) { W.blds.push({ x: x, z: z, w: w, d: d, h: h, col: col, win: win, roof: roof || 0 }); }
    var RZ = W.RZ, hw = W.RW / 2, TZ = W.TZ, tw = W.TW / 2;
    /* 向こう側の誘導路 */
    P(quad(W.RX0 + 100, RZ + 150 - tw, W.RX1 - 150, RZ + 150 + tw), [0.30, 0.30, 0.31], 'pave');
    /* 滑走路（両端の過走帯も） */
    P(quad(W.RX0 - 60, RZ - hw - 7, W.RX1 + 60, RZ + hw + 7), [0.33, 0.33, 0.32], 'shoulder');
    P(quad(W.RX0, RZ - hw, W.RX1, RZ + hw), [0.27, 0.27, 0.28], 'runway');
    /* タイヤのあと（着地するところが黒っぽい） */
    P(quad(W.RX1 - 900, RZ - 9, W.RX1 - 300, RZ + 9), [0.17, 0.17, 0.18], 'mark');
    P(quad(W.RX0 + 300, RZ - 9, W.RX0 + 900, RZ + 9), [0.17, 0.17, 0.18], 'mark');
    /* 平行誘導路・連絡誘導路 */
    P(quad(W.RX0 + 100, TZ - tw, W.RX1 + 30, TZ + tw), [0.31, 0.31, 0.32], 'pave');
    P(quad(W.CX - tw - 4, TZ, W.CX + tw + 4, RZ - hw), [0.31, 0.31, 0.32], 'pave');
    /* 曲がり角のふくらみ（すみ切り） */
    P([[W.CX - tw - 36, 0, TZ + tw], [W.CX + tw + 36, 0, TZ + tw], [W.CX + tw + 4, 0, TZ + tw + 34], [W.CX - tw - 4, 0, TZ + tw + 34]], [0.31, 0.31, 0.32], 'pave');
    P([[W.CX - tw - 4, 0, RZ - hw - 36], [W.CX + tw + 4, 0, RZ - hw - 36], [W.CX + tw + 40, 0, RZ - hw], [W.CX - tw - 40, 0, RZ - hw]], [0.31, 0.31, 0.32], 'pave');
    for (i = 0; i < W.CONN.length; i++) {
      x = W.CONN[i];
      P(quad(x - tw - 3, TZ, x + tw + 3, RZ - hw), [0.31, 0.31, 0.32], 'pave');
    }
    /* 西の端：ぐるっと向きを変えられる広いところ（ターンパッド）と、平行誘導路へもどる道 */
    P([[W.RX0 + 4, 0, RZ - hw - 34], [W.RX0 + 120, 0, RZ - hw - 34], [W.RX0 + 170, 0, RZ - hw], [W.RX0 + 4, 0, RZ - hw]], [0.31, 0.31, 0.32], 'pave');
    P(quad(W.RX0 + 100, TZ, W.RX0 + 100 + 2 * tw + 6, RZ - hw - 30), [0.31, 0.31, 0.32], 'pave');
    /* 陸側の道路と駐車場 */
    P(quad(-2700, -95, -380, -66), [0.24, 0.24, 0.25], 'pave');
    P(quad(-1520, -430, -680, -140), [0.26, 0.26, 0.27], 'pave');
    /* 手前のエプロン（明るいコンクリート） */
    P(quad(-1750, 8, 900, TZ - tw - 6), [0.47, 0.47, 0.46], 'apron');

    /* 芝生の刈りあと（しま）と、色むら。下の色にうすく重ねる */
    W.tex = [];
    function T(pts, a, dark) { W.tex.push({ p: pts, a: a, dark: dark }); }
    var bands = [[TZ + tw + 2, RZ - hw - 8], [RZ + hw + 8, RZ + 150 - tw - 2], [RZ + 150 + tw + 2, 760]];
    for (i = 0; i < bands.length; i++) {
      var k = 0;
      for (z = bands[i][0]; z < bands[i][1] - 3; z += 13, k++) {
        if (k % 2) T(quad(-2900, z, 1300, Math.min(z + 13, bands[i][1])), 0.075, 1);
      }
    }
    /* 草の濃いところ・うすいところ（大きなまだら） */
    for (i = 0; i < 26; i++) {
      var bi = bands[i % 3], cx2 = -2400 + rnd() * 3500, cz2 = bi[0] + rnd() * (bi[1] - bi[0]);
      var rx = 60 + rnd() * 220, rz = Math.min(18 + rnd() * 30, (bi[1] - bi[0]) * 0.4), rrs = [];
      cz2 = U.clamp(cz2, bi[0] + rz, bi[1] - rz);
      for (var a = 0; a < 10; a++) rrs.push(0.75 + rnd() * 0.4);
      var pa = 0.05 + rnd() * 0.05, dk = rnd() < 0.6 ? 1 : 0;
      /* 3まい重ねて、ふちをぼかす */
      for (var ly = 0; ly < 3; ly++) {
        var sc = 1 - ly * 0.28, pts = [];
        for (a = 0; a < 10; a++) {
          var an = a / 10 * U.TAU;
          pts.push([cx2 + Math.cos(an) * rx * rrs[a] * sc, 0, cz2 + Math.sin(an) * rz * rrs[a] * sc]);
        }
        T(pts, pa / 3, dk);
      }
    }
    /* エプロンのコンクリート板の色むら（近くだけ） */
    W.slabs = [];
    for (i = 0; i < 70; i++) {
      var sx2 = Math.floor((-420 + rnd() * 1250) / 12) * 12, sz2 = 8 + Math.floor(rnd() * 5.5) * 12;
      var sw2 = 12 * (1 + Math.floor(rnd() * 3));
      W.slabs.push({ p: quad(sx2, sz2, sx2 + sw2, Math.min(sz2 + 12, TZ - tw - 6), 0.01), a: 0.02 + rnd() * 0.035, dark: rnd() < 0.7 ? 1 : 0 });
    }

    /* 白いしるし：滑走路の端のしま（ピアノの鍵盤のような） */
    var mk = [0.86, 0.86, 0.84];
    for (var e = 0; e < 2; e++) {
      var xe = e === 0 ? W.RX1 - 8 : W.RX0 + 8, sg = e === 0 ? -1 : 1;
      for (i = 0; i < 8; i++) {
        var zz = RZ - hw + 3 + i * 2.6 + (i >= 4 ? 8.6 : 0);
        P(quad(xe, zz, xe + sg * 45, zz + 1.8), mk, 'mark');
      }
      /* 接地点のしるし（大きな長方形） */
      var xa = e === 0 ? W.RX1 - 400 : W.RX0 + 400;
      P(quad(xa, RZ - 11, xa + sg * 60, RZ - 4), mk, 'mark');
      P(quad(xa, RZ + 4, xa + sg * 60, RZ + 11), mk, 'mark');
      for (i = 1; i < 4; i++) {
        var xt = xe + sg * (150 * i + 60);
        P(quad(xt, RZ - 12, xt + sg * 22, RZ - 9), mk, 'mark');
        P(quad(xt, RZ + 9, xt + sg * 22, RZ + 12), mk, 'mark');
      }
    }
    /* 中心線（破線）と端の線 */
    for (x = W.RX0 + 90; x < W.RX1 - 90; x += 50) P(quad(x, RZ - 0.45, x + 30, RZ + 0.45), mk, 'mark');
    P(quad(W.RX0, RZ - hw + 0.4, W.RX1, RZ - hw + 1.3), mk, 'mark');
    P(quad(W.RX0, RZ + hw - 1.3, W.RX1, RZ + hw - 0.4), mk, 'mark');
    /* 誘導路の黄色い中心線と停止線 */
    var yl = [0.85, 0.66, 0.18];
    P(quad(W.RX0 + 100, TZ - 0.15, W.RX1, TZ + 0.15), yl, 'mark');
    P(quad(W.CX - 0.15, TZ, W.CX + 0.15, RZ - hw), yl, 'mark');
    for (i = 0; i < 2; i++) P(quad(W.CX - tw, W.HZ + i * 0.9, W.CX + tw, W.HZ + i * 0.9 + 0.3), yl, 'mark');

    /* ---------- 灯火の配置 ---------- */
    /* 滑走路灯（両側、60mごと） */
    for (x = W.RX0; x <= W.RX1; x += 60) {
      L(x, 0.4, RZ - hw - 1.5, 'edge', 1); L(x, 0.4, RZ + hw + 1.5, 'edge', 1);
    }
    /* 中心線灯（うめこみ、15mごと。横からは弱く見える） */
    for (x = W.RX0 + 15; x < W.RX1; x += 15) L(x, 0.05, RZ, 'cl', 0.55, { dim: 0.45 });
    /* 両端：東は緑（進入側）、西は赤（終わり） */
    for (z = RZ - hw; z <= RZ + hw; z += 3.2) { L(W.RX1 + 1, 0.3, z, 'thr', 0.9); L(W.RX0 - 1, 0.3, z, 'end', 0.9); }
    /* 進入灯：東の先に白い光のならび */
    for (x = W.RX1 + 60; x <= W.RX1 + 900; x += 60) {
      for (i = -2; i <= 2; i++) L(x, 1.5 + (x - W.RX1) * 0.004, RZ + i * 1.1, 'white', 0.75, { app: x });
    }
    /* PAPI（着陸の角度を知らせる赤と白の灯） */
    for (i = 0; i < 4; i++) L(W.RX1 - 330 - i * 9, 0.8, RZ - hw - 15, i < 2 ? 'papi' : 'white', 0.9, { dim: 0.6 });
    /* 誘導路灯（青、両側）と中心線灯（緑） */
    for (x = W.RX0 + 100; x <= W.RX1 + 30; x += 32) {
      L(x, 0.35, TZ - tw - 1.5, 'txe', 0.85); L(x, 0.35, TZ + tw + 1.5, 'txe', 0.85);
    }
    for (z = TZ + tw + 6; z < RZ - hw - 6; z += 18) { L(W.CX - tw - 2, 0.35, z, 'txe', 0.85); L(W.CX + tw + 2, 0.35, z, 'txe', 0.85); }
    for (z = TZ + 8; z < RZ - 3; z += 7.5) L(W.CX, 0.05, z, 'txc', 0.7, { lead: 1 });
    /* 滑走路へ導く緑の灯（入ると滑走路の中心線へ曲がる） */
    for (i = 1; i <= 6; i++) { var a = i / 6 * Math.PI / 2; L(W.CX - 30 + Math.cos(a) * 30, 0.05, RZ - 30 + Math.sin(a) * 30, 'txc', 0.7, { lead: 1 }); }
    for (i = 0; i < W.CONN.length; i++) {
      x = W.CONN[i];
      for (z = TZ + tw + 8; z < RZ - hw - 6; z += 18) { L(x - tw - 2, 0.35, z, 'txe', 0.85); L(x + tw + 2, 0.35, z, 'txe', 0.85); }
    }
    for (x = W.RX0 + 8; x < W.RX0 + 170; x += 26) L(x, 0.35, RZ - hw - 36, 'txe', 0.85);
    /* 停止線の赤い灯（飛行機が入るときに消える） */
    W.stopBar = [];
    for (x = W.CX - tw; x <= W.CX + tw + 0.1; x += 3.3) W.stopBar.push(L(x, 0.3, W.HZ - 2, 'stop', 0.85));
    /* エプロンの照明塔（あたたかい色の大きな明かり） */
    W.masts = [];
    var MP = [[-640, 30], [-940, 30], [-1240, 30], [-1540, 30], [560, 30], [820, 30], [-1000, 650], [-700, 640], [-300, 620], [120, 640]];
    for (i = 0; i < MP.length; i++) {
      W.masts.push({ x: MP[i][0], z: MP[i][1] });
      L(MP[i][0], 28, MP[i][1], 'apron', 4.2, { mast: 1 });
    }
    /* ゲートの前にとまっている飛行機と、搭乗橋 */
    W.parked = [
      { x: -820, z: 66, hdg: Math.PI, livery: 1, ph: 0.3, lights: { beacon: 0, nav: 1, strobe: 0, land: 0, taxi: 0, logo: 1, cabin: 0.7 } },
      { x: -1090, z: 66, hdg: Math.PI, livery: 2, ph: 1.1, lights: { beacon: 0, nav: 1, strobe: 0, land: 0, taxi: 0, logo: 1, cabin: 0.5 } },
      { x: -1360, z: 66, hdg: Math.PI, livery: 0, ph: 2.2, lights: { beacon: 0, nav: 1, strobe: 0, land: 0, taxi: 0, logo: 1, cabin: 0.6 } }
    ];
    W.bridges = [];
    for (i = 0; i < W.parked.length; i++) { W.parked[i].bridge = { x: W.parked[i].x + 4.6, z0: 8, z1: 66 - 25.3 }; W.bridges.push(W.parked[i].bridge); }
    /* 風見（吹き流し） */
    W.sock = { x: -60, z: RZ + hw + 45 };
    L(W.sock.x, 5.2, W.sock.z, 'white', 0.6, { dim: 0.6 });

    /* ---------- 建物 ---------- */
    /* 向こう側の格納庫と建物 */
    B(-430, 590, 120, 70, 25, [0.31, 0.33, 0.36], 0.25, 1);
    B(-570, 590, 120, 70, 25, [0.33, 0.34, 0.37], 0.25, 1);
    B(-160, 540, 80, 36, 14, [0.36, 0.34, 0.31], 0.8);
    B(90, 560, 120, 44, 17, [0.34, 0.34, 0.36], 0.7);
    B(-1150, 620, 180, 80, 24, [0.31, 0.33, 0.36], 0.3, 1);
    B(-1600, 600, 110, 50, 15, [0.34, 0.33, 0.33], 0.7);
    B(440, 620, 170, 50, 12, [0.34, 0.34, 0.36], 0.7);
    B(-2300, 640, 150, 60, 22, [0.31, 0.33, 0.36], 0.4, 1);
    /* 屋根の角の赤い灯（高い建物のしるし） */
    for (i = 0; i < W.blds.length; i++) {
      var bb = W.blds[i];
      if (bb.h < 16) continue;
      L(bb.x - bb.w / 2 + 1, bb.h + (bb.roof ? bb.h * 0.22 : 0) + 0.5, bb.z - bb.d / 2 + 1, 'red', 0.7);
      L(bb.x + bb.w / 2 - 1, bb.h + (bb.roof ? bb.h * 0.22 : 0) + 0.5, bb.z - bb.d / 2 + 1, 'red', 0.7);
    }
    /* 管制塔 */
    W.tower = { x: -260, z: 470, h: 62 };
    L(-260, W.tower.h + 13, 470, 'red', 1.3, { blink: 1 });
    /* 遠くの町の明かり（北と東の地平線） */
    W.city = [];
    for (i = 0; i < 260; i++) {
      var az = (-60 + rnd() * 190) * D, dist = 3500 + Math.pow(rnd(), 0.7) * 14000;
      W.city.push({ x: Math.sin(az) * dist, z: Math.cos(az) * dist, y: rnd() * 30, c: rnd() < 0.7 ? 0 : 1, ph: rnd() * 10, s: 0.5 + rnd() * 0.8 });
    }
    /* 南西の町（夕日の左下）：たくさんの明かり */
    for (i = 0; i < 420; i++) {
      var az2 = (-150 + rnd() * 52) * D, dist2 = 1800 + Math.pow(rnd(), 0.8) * 9000;
      W.city.push({ x: Math.sin(az2) * dist2, z: Math.cos(az2) * dist2, y: rnd() < 0.15 ? rnd() * 60 : rnd() * 15, c: rnd() < 0.65 ? 0 : 1, ph: rnd() * 10, s: 0.5 + rnd() * 0.8 });
    }
    /* 空港の陸側（南西）：道路と駐車場の街灯、ホテル */
    for (x = -420; x > -2600; x -= 45) { L(x, 9, -70, 'apron', 1.1, { street: 1 }); L(x, 9, -96, 'apron', 1.1, { street: 1 }); }
    for (x = -700; x > -1500; x -= 55) for (z = -150; z > -420; z -= 60) L(x, 8, z, x % 110 === 0 ? 'white' : 'apron', 0.95, { street: 1 });
    for (i = 0; i < 40; i++) { var t2 = i / 40; L(-500 - t2 * 2600, 9, -110 - t2 * 900, 'apron', 1.0, { street: 1 }); }
    B(-1700, -260, 70, 30, 42, [0.55, 0.52, 0.48], 0.9);
    B(-2050, -420, 90, 30, 30, [0.5, 0.5, 0.52], 0.9);
    B(-1250, -560, 60, 30, 55, [0.52, 0.5, 0.5], 0.9);
    /* 町を通る道（車のライトが動く） */
    W.road = { x0: -420, z0: -83, x1: -2600, z1: -83 };
    W.cars = [];
    for (i = 0; i < 26; i++) W.cars.push({ u: rnd(), sp: (0.010 + rnd() * 0.006) * (i % 2 ? 1 : -1), lane: i % 2 });
    /* 地平線：遠くの低い山（なめらか）と、手前の木や建物のでこぼこ */
    W.sky = []; W.sky2 = [];
    var hn = U.makeNoise(91);
    for (az = -180; az < 180; az += 0.5) {
      var a2 = az * D;
      W.sky.push([a2, (0.18 + 0.55 * Math.max(0, hn.fbm(az * 0.02, 3.3, 4) + 0.15)) * D]);
    }
    for (az = -180; az < 180; az += 0.22) {
      var a3 = az * D, bump = hn(az * 0.9, 7.7), blk = Math.floor(az / 1.3);
      var hh = 0.06 + 0.07 * (0.5 + 0.5 * hn(az * 0.15, 1.1)) + (Math.abs(Math.sin(blk * 12.9898) * 43758.5453 % 1) < 0.25 ? 0.12 * (0.5 + 0.5 * bump) : 0.03 * bump);
      W.sky2.push([a3, hh * D]);
    }
    makeGlow();
  };

  /* ---------- 光の点（にじみ）の絵 ---------- */
  var glow = null;
  function makeGlow() {
    var c = document.createElement('canvas'), n = 64; c.width = c.height = n;
    var x = c.getContext('2d'), gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.08, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.22, 'rgba(255,255,255,0.28)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.07)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, n, n);
    glow = c;
    W.glow = c;
    /* 色つきのにじみ（よく使う色だけ用意） */
    W.tint = {};
    for (var k in LC) W.tint[k] = tinted(LC[k]);
  }
  function tinted(col) {
    var c = document.createElement('canvas'), n = 64; c.width = c.height = n;
    var x = c.getContext('2d');
    x.drawImage(glow, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    var gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgb(255,255,255)');
    gr.addColorStop(0.12, U.css(U.mix3(col, [1, 1, 1], 0.35)));
    gr.addColorStop(0.3, U.css(col));
    gr.addColorStop(1, U.css(col));
    x.fillStyle = gr; x.fillRect(0, 0, n, n);
    return c;
  }
  W.tinted = tinted;

  /* ---------- 描く ---------- */
  var poly = [];
  /* 地平線のでこぼこ（遠くの建物・木）。太陽はこのうしろに沈む */
  W.drawSkyline = function (ctx) {
    var P2 = SK.pal;
    /* 遠くの山：空にとけるかすみの色 */
    var far = U.mix3(U.mix3(P2.hAnti, P2.hSun, 0.35), P2.zen, 0.25);
    ridge(ctx, W.sky, U.css(U.tone(U.scale3(far, 0.78))));
    /* 手前の木や建物：もっと暗い */
    var near = U.mix3(U.scale3(P2.hAnti, 0.42), P2.grass, 0.5);
    ridge(ctx, W.sky2, U.css(U.tone(near)));
  };
  function ridge(ctx, arr, col) {
    var hz = cam.horizonY();
    ctx.fillStyle = col;
    ctx.beginPath();
    var started = false, half = Math.atan(cam.W * 0.5 / cam.f) + 0.03, lx = 0;
    for (var i = 0; i < arr.length; i++) {
      var s = arr[i], da = U.adiff(s[0], cam.yaw);
      if (Math.abs(da) > half) continue;
      cam.dirToScreen(s[0], s[1], pt);
      if (pt.s <= 0) continue;
      if (!started) { ctx.moveTo(pt.x, hz + 6); started = true; }
      ctx.lineTo(pt.x, pt.y); lx = pt.x;
    }
    if (started) { ctx.lineTo(lx, hz + 6); ctx.closePath(); ctx.fill(); }
  }

  /* 芝生のしま・色むら、コンクリートの色むら（うすい白か黒を重ねる） */
  function drawTex(ctx, list, night, fade) {
    for (var i = 0; i < list.length; i++) {
      var q = list[i];
      if (V.projPoly(q.p, poly) < 3) continue;
      var mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
      for (var j = 0; j < poly.length; j += 2) {
        if (poly[j] < mnx) mnx = poly[j]; if (poly[j] > mxx) mxx = poly[j];
        if (poly[j + 1] < mny) mny = poly[j + 1]; if (poly[j + 1] > mxy) mxy = poly[j + 1];
      }
      if (mxx < 0 || mnx > cam.W || mxy < 0 || mny > cam.H || mxy - mny < 0.6) continue;
      var a = q.a * (q.dark ? 1 - night * 0.5 : 1 - night * 0.85);
      if (fade) { var cz = q.p[0][2] - cam.z; a *= U.clamp(1.3 - cz / fade, 0, 1); }
      if (a < 0.004) continue;
      ctx.fillStyle = q.dark ? 'rgba(10,16,8,' + a.toFixed(3) + ')' : 'rgba(255,250,215,' + a.toFixed(3) + ')';
      V.path(ctx, poly);
      ctx.fill();
    }
  }
  W.drawGrass = function (ctx, night) { drawTex(ctx, W.tex, night, 900); };
  W.drawSlabs = function (ctx, night) { drawTex(ctx, W.slabs, night, 0); };

  /* 地面の形：舗装・しるし */
  W.drawGround = function (ctx, night) {
    var P2 = SK.pal;
    /* 舗装の明るさ：空の明かり ＋ 日ざし */
    var amb = U.add3(U.scale3(P2.ambTop, 0.75), U.scale3(P2.sun, Math.max(0, SK.dir[1]) * 2 + 0.12));
    for (var i = 0; i < W.polys.length; i++) {
      var q = W.polys[i];
      if (q.kind === 'mark' && cam.zoom < 1.05 && q.p[0][2] > 300) continue;
      if (V.projPoly(q.p, poly) < 3) continue;
      /* 画面の外なら描かない */
      var mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
      for (var j = 0; j < poly.length; j += 2) {
        if (poly[j] < mnx) mnx = poly[j]; if (poly[j] > mxx) mxx = poly[j];
        if (poly[j + 1] < mny) mny = poly[j + 1]; if (poly[j + 1] > mxy) mxy = poly[j + 1];
      }
      if (mxx < 0 || mnx > cam.W || mxy < 0 || mny > cam.H) continue;
      var c = U.mul3(q.col, amb);
      /* 遠いほど、かすむ */
      var cz = q.p[0][2] - cam.z, cx = q.p[0][0] - cam.x;
      var dist = Math.sqrt(cz * cz + cx * cx * 0.15);
      ctx.fillStyle = U.css(U.tone(c), q.kind === 'mark' ? 0.85 : 1);
      ctx.globalAlpha = q.kind === 'mark' ? U.clamp(1.2 - dist / 2500, 0.2, 1) : 1;
      V.path(ctx, poly);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  /* エプロンのコンクリートの継ぎ目と、黄色い線（近くだけ） */
  var la = [0, 0, 0], lb = [0, 0, 0];
  function seg(ctx, x0, z0, x1, z1) {
    cam.toCam(x0, 0.03, z0, la); cam.toCam(x1, 0.03, z1, lb);
    var n = cam.near;
    if (la[2] < n && lb[2] < n) return;
    if (la[2] < n) { var t = (n - la[2]) / (lb[2] - la[2]); la[0] += (lb[0] - la[0]) * t; la[1] += (lb[1] - la[1]) * t; la[2] = n; }
    if (lb[2] < n) { var t2 = (n - lb[2]) / (la[2] - lb[2]); lb[0] += (la[0] - lb[0]) * t2; lb[1] += (la[1] - lb[1]) * t2; lb[2] = n; }
    ctx.moveTo(cam.W * 0.5 + la[0] * cam.f / la[2], cam.H * 0.5 - la[1] * cam.f / la[2]);
    ctx.lineTo(cam.W * 0.5 + lb[0] * cam.f / lb[2], cam.H * 0.5 - lb[1] * cam.f / lb[2]);
  }
  W.drawApronLines = function (ctx) {
    var P2 = SK.pal, x, z;
    var amb = U.add3(U.scale3(P2.ambTop, 0.75), U.scale3(P2.sun, Math.max(0, SK.dir[1]) * 2 + 0.12));
    ctx.lineWidth = 1;
    ctx.strokeStyle = U.css(U.tone(U.mul3([0.30, 0.30, 0.30], amb)), 0.6);
    ctx.beginPath();
    var xc = Math.round(cam.x / 12) * 12;
    for (x = -1740; x <= 890; x += 12) if (Math.abs(x - xc) < 700) seg(ctx, x, 8, x, W.TZ - W.TW / 2 - 6);
    for (z = 20; z < W.TZ - W.TW / 2 - 6; z += 12) seg(ctx, Math.max(-1740, xc - 700), z, Math.min(890, xc + 700), z);
    ctx.stroke();
    /* 黄色い線：駐機場への導入線とエプロンの通り道 */
    ctx.strokeStyle = U.css(U.tone(U.mul3([0.85, 0.66, 0.18], amb)), 0.8);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    seg(ctx, -1740, 72, 890, 72);
    for (var i = 0; i < W.parked.length; i++) seg(ctx, W.parked[i].x, 30, W.parked[i].x, 72);
    ctx.stroke();
  };

  /* 建物（箱）：見える面だけ。窓の明かり */
  var bp = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  function face(ctx, pts4, col) {
    if (V.projPoly(pts4, poly) < 3) return false;
    ctx.fillStyle = col; V.path(ctx, poly); ctx.fill(); return true;
  }
  function setq(a, b, c, d) { bp[0] = a; bp[1] = b; bp[2] = c; bp[3] = d; return bp; }
  var hzC = [0, 0, 0];
  W.drawBuildings = function (ctx, night, t) {
    var P2 = SK.pal, list = W.blds.slice();
    list.sort(function (a, b) { return (b.z - cam.z) * (b.z - cam.z) + (b.x - cam.x) * (b.x - cam.x) - ((a.z - cam.z) * (a.z - cam.z) + (a.x - cam.x) * (a.x - cam.x)); });
    for (var i = 0; i < list.length; i++) {
      var b = list[i], x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, h = b.h;
      /* 正面（南向き）・横（東か西）・屋根。遠いほど地平線のかすみの色にとける */
      var lit = Math.max(0, -SK.dir[2]) * 0.6 + 0.08;
      var dd = Math.sqrt((b.x - cam.x) * (b.x - cam.x) + (b.z - cam.z) * (b.z - cam.z));
      var baz = Math.atan2(b.x - cam.x, b.z - cam.z);
      SK.color(Math.sin(baz) * 0.9999, 0.012, Math.cos(baz) * 0.9999, hzC);
      hzC[0] *= 0.72; hzC[1] *= 0.72; hzC[2] *= 0.76;
      var hk = (1 - Math.exp(-dd / 3800)) * 0.85;
      var front = U.mix3(U.mul3(b.col, U.add3(U.scale3(P2.ambTop, 0.9), U.scale3(P2.sun, lit))), hzC, hk);
      var side = U.mix3(U.mul3(b.col, U.add3(U.scale3(P2.ambTop, 0.75), U.scale3(P2.sun, Math.max(0, -SK.dir[0]) * 0.8))), hzC, hk);
      var roof = U.mix3(U.mul3(b.col, U.add3(U.scale3(P2.ambTop, 1.05), U.scale3(P2.sun, Math.max(0, SK.dir[1]) + 0.05))), hzC, hk);
      if (cam.x < x0) face(ctx, setq([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]), U.css(U.tone(side)));
      if (cam.x > x1) face(ctx, setq([x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0]), U.css(U.tone(U.mix3(U.scale3(side, 0.7), hzC, hk * 0.5))));
      var zf = cam.z < z0 ? z0 : z1, zo = zf + (zf === z0 ? -0.3 : 0.3);
      face(ctx, setq([x0, 0, zf], [x1, 0, zf], [x1, h, zf], [x0, h, zf]), U.css(U.tone(front)));
      if (b.roof) {
        /* ゆるい屋根と、大きな扉（縦のすじ） */
        var rh = h * 0.22;
        face(ctx, setq([x0, h, z0], [x1, h, z0], [x1, h + rh, b.z], [x0, h + rh, b.z]), U.css(U.tone(roof)));
        var door = U.mix3(U.scale3(front, 0.78), [1.0, 0.84, 0.62], 0.12 + 0.55 * U.sstep(0.1, 0.6, night));
        face(ctx, setq([x0 + b.w * 0.06, 0, zo], [x1 - b.w * 0.06, 0, zo], [x1 - b.w * 0.06, h * 0.78, zo], [x0 + b.w * 0.06, h * 0.78, zo]), U.css(U.tone(door)));
        ctx.strokeStyle = U.css(U.tone(U.scale3(front, 0.6)), 0.6); ctx.lineWidth = 1;
        ctx.beginPath();
        for (var k2 = 1; k2 < 8; k2++) {
          var xd = x0 + b.w * 0.06 + (b.w * 0.88) * k2 / 8;
          cam.proj(xd, 0, zo, pt); var ax = pt.x, ay = pt.y;
          cam.proj(xd, h * 0.78, zo, pt);
          if (pt.s > 0) { ctx.moveTo(ax, ay); ctx.lineTo(pt.x, pt.y); }
        }
        ctx.stroke();
      } else {
        /* 窓の帯（夕方から明かりがつく） */
        ctx.globalAlpha = (0.25 + 0.75 * U.sstep(0.0, 0.5, night)) * b.win;
        for (var fl = 0; fl < Math.floor(h / 4.2); fl++) {
          var y0 = 1.8 + fl * 4.2;
          face(ctx, setq([x0 + 3, y0, zo], [x1 - 3, y0, zo], [x1 - 3, y0 + 1.5, zo], [x0 + 3, y0 + 1.5, zo]), fl % 2 ? 'rgb(255,226,180)' : 'rgb(232,240,255)');
        }
        ctx.globalAlpha = 1;
        /* 屋上のふち */
        face(ctx, setq([x0, h, zo], [x1, h, zo], [x1, h + 0.8, zo], [x0, h + 0.8, zo]), U.css(U.tone(U.scale3(front, 0.7))));
      }
    }
    drawTower(ctx, night);
  };
  function drawTower(ctx, night) {
    var T = W.tower, P2 = SK.pal, r = 4.2;
    var col = U.mul3([0.62, 0.62, 0.6], U.add3(U.scale3(P2.ambTop, 0.7), U.scale3(P2.sun, 0.35)));
    var cs = U.css(U.tone(col));
    /* 柱 */
    face(ctx, setq([T.x - r, 0, T.z], [T.x + r, 0, T.z], [T.x + r * 0.8, T.h, T.z], [T.x - r * 0.8, T.h, T.z]), cs);
    /* 管制室（ガラス、あたたかい明かり） */
    var cr = 9;
    face(ctx, setq([T.x - cr, T.h, T.z - 2], [T.x + cr, T.h, T.z - 2], [T.x + cr * 1.15, T.h + 7, T.z - 2], [T.x - cr * 1.15, T.h + 7, T.z - 2]),
      U.css(U.tone(U.mix3([0.25, 0.35, 0.42], [1.0, 0.85, 0.6], 0.25 + 0.6 * night))));
    face(ctx, setq([T.x - cr * 1.25, T.h + 7, T.z - 2], [T.x + cr * 1.25, T.h + 7, T.z - 2], [T.x + cr * 0.9, T.h + 10, T.z - 2], [T.x - cr * 0.9, T.h + 10, T.z - 2]), cs);
    face(ctx, setq([T.x - 0.5, T.h + 10, T.z - 2], [T.x + 0.5, T.h + 10, T.z - 2], [T.x + 0.3, T.h + 13, T.z - 2], [T.x - 0.3, T.h + 13, T.z - 2]), cs);
    /* 照明塔の柱 */
    ctx.strokeStyle = U.css(U.tone(U.scale3(col, 0.55)));
    for (var i = 0; i < W.masts.length; i++) {
      var m = W.masts[i];
      var a = cam.proj(m.x, 0, m.z, {}), b = cam.proj(m.x, 28, m.z, pt);
      if (a.s <= 0 || b.s <= 0) continue;
      ctx.lineWidth = Math.max(1, 0.8 * a.s);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillRect(b.x - 2.2 * b.s, b.y - 0.8 * b.s, 4.4 * b.s, 1.6 * b.s);
    }
  }

  /* 吹き流し：赤白のしま。風でゆれる */
  W.drawSock = function (ctx, t) {
    var s = W.sock, P2 = SK.pal;
    var a = cam.proj(s.x, 0, s.z, {}), b = cam.proj(s.x, 5.2, s.z, pt);
    if (a.s <= 0) return;
    ctx.strokeStyle = U.css(U.tone(U.mul3([0.7, 0.7, 0.7], P2.ambTop)));
    ctx.lineWidth = Math.max(0.8, 0.15 * a.s);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    /* 風が強いほど ぴんと横になり、弱いと たれさがる。向きは風の向き */
    var wv = W.windV, k = U.sat(Math.abs(wv) / 12), sx = wv < -0.5 ? -1 : 1;
    var wob = (Math.sin(t * 2.3) * 0.25 + Math.sin(t * 5.1) * 0.1) * (0.6 + 1.4 * W.gust + 0.6 * k);
    var base = U.add3(U.scale3(P2.ambTop, 0.9), U.scale3(P2.sun, 0.7));
    function sp(u, out) {
      return cam.proj(s.x + sx * u * 3.6 * (0.3 + 0.7 * k), 5.1 - u * (0.4 + 2.6 * (1 - k)) + wob * u * 0.5, s.z - u * 1.2 * k + wob * u * 0.3, out);
    }
    for (var i = 0; i < 5; i++) {
      var u0 = i / 5, u1 = (i + 1) / 5;
      var p0 = sp(u0, {}), p1 = sp(u1, {});
      var r0 = (0.45 - u0 * 0.2) * p0.s, r1 = (0.45 - u1 * 0.2) * p1.s;
      ctx.fillStyle = U.css(U.tone(U.mul3(i % 2 ? [0.95, 0.95, 0.95] : [1, 0.35, 0.1], base)));
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y - r0); ctx.lineTo(p1.x, p1.y - r1); ctx.lineTo(p1.x, p1.y + r1); ctx.lineTo(p0.x, p0.y + r0); ctx.closePath(); ctx.fill();
    }
  };

  /* 灯火：にじみを重ねて描く（lighter）。maxD：この奥行きより手前だけ（飛行機の前後を分ける） */
  var lp = {};
  W.drawLights = function (ctx, t, night, minD, maxD, G) {
    var vis = 0.35 + 0.65 * night;
    ctx.globalCompositeOperation = 'lighter';
    var Ls = W.lights, sz0 = U.clamp(cam.f / 900 * 2.2, 1.6, 7);
    for (var i = 0; i < Ls.length; i++) {
      var l = Ls[i];
      if (!l.on) continue;
      cam.proj(l.x, l.y, l.z, lp);
      if (lp.s <= 0 || lp.d < minD || lp.d >= maxD) continue;
      if (lp.x < -40 || lp.x > cam.W + 40 || lp.y < -40 || lp.y > cam.H + 40) continue;
      var a = vis * l.on * (l.dim || 1);
      if (l.blink) a *= (Math.sin(t * 3.2 + l.ph) > 0.2 ? 1 : 0.15);
      /* 進入灯の流れる光（タップや夜に） */
      if (l.app !== undefined && G) {
        var ph = ((G.rabbit || 0) - (W.RX1 + 900 - l.app) / 900 * 0.5);
        if (ph > 0 && ph < 0.06) a += 2.5;
      }
      if (l.mast) a *= 0.55 + 0.45 * night;
      if (l.street) a *= U.sstep(0.02, 0.5, night);
      /* 遠い灯は小さく、でも消えない */
      var sz = sz0 * l.s * (0.6 + Math.min(1.6, 250 / Math.max(60, lp.d)));
      if (l.mast) sz = Math.max(sz, 8 * l.s * lp.s * 0.6);
      var spr = W.tint[l.k] || glow;
      ctx.globalAlpha = U.clamp(a, 0, 1);
      ctx.drawImage(spr, lp.x - sz, lp.y - sz, sz * 2, sz * 2);
      if (a > 1) { ctx.globalAlpha = U.clamp(a - 1, 0, 1); ctx.drawImage(spr, lp.x - sz * 2, lp.y - sz * 2, sz * 4, sz * 4); }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  /* 照明塔の光がエプロンを照らす（暗くなるほど目立つ） */
  W.drawPools = function (ctx, night) {
    if (night < 0.05) return;
    var a0 = U.sstep(0.05, 0.7, night) * 0.5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < W.masts.length; i++) {
      var m = W.masts[i];
      var o = cam.proj(m.x, 0.1, m.z + 18, {});
      if (o.s <= 0 || o.x < -600 || o.x > cam.W + 600) continue;
      var pu = cam.proj(m.x + 55, 0.1, m.z + 18, {}), pw = cam.proj(m.x, 0.1, m.z + 18 + 40, {});
      ctx.globalAlpha = a0;
      ctx.setTransform(V.dpr * (pu.x - o.x) / 32, V.dpr * (pu.y - o.y) / 32, V.dpr * (pw.x - o.x) / 32, V.dpr * (pw.y - o.y) / 32, V.dpr * o.x, V.dpr * o.y);
      ctx.drawImage(W.tint.apron, -32, -32, 64, 64);
    }
    ctx.restore();
  };

  /* 遠くの町の明かり */
  W.drawCity = function (ctx, t, night) {
    if (night < 0.05) return;
    var a0 = U.sstep(0.05, 0.6, night);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < W.city.length; i++) {
      var c = W.city[i];
      cam.proj(c.x, c.y, c.z, lp);
      if (lp.s <= 0 || lp.x < 0 || lp.x > cam.W || lp.y < 0 || lp.y > cam.H) continue;
      var tw = 0.75 + 0.25 * Math.sin(t * (1.3 + c.ph * 0.2) + c.ph);
      ctx.globalAlpha = a0 * tw * 0.7;
      var sz = 2.2 * c.s * Math.max(1, cam.zoom * 0.7);
      ctx.drawImage(c.c ? W.tint.white : W.tint.city, lp.x - sz, lp.y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  /* 道を走る車のライト（白い前の灯・赤い後ろの灯） */
  W.drawCars = function (ctx, dt, night) {
    if (night < 0.1) return;
    var r = W.road, a0 = U.sstep(0.1, 0.6, night);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < W.cars.length; i++) {
      var c = W.cars[i];
      c.u = (c.u + c.sp * dt + 1) % 1;
      var x = r.x0 + (r.x1 - r.x0) * c.u + c.lane * 8, z = r.z0 + (r.z1 - r.z0) * c.u;
      cam.proj(x, 2, z, lp);
      if (lp.s <= 0 || lp.x < 0 || lp.x > cam.W || lp.y < 0 || lp.y > cam.H) continue;
      ctx.globalAlpha = a0 * 0.8;
      var sz = 2.4 * Math.max(1, cam.zoom * 0.6);
      ctx.drawImage(c.sp > 0 ? W.tint.white : W.tint.red, lp.x - sz, lp.y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  /* 西のターミナルの屋根と東の端（ガラスに明かり） */
  W.drawTerminal = function (ctx, night) {
    var P2 = SK.pal;
    var tc = U.mul3([0.5, 0.5, 0.52], U.add3(U.scale3(P2.ambTop, 1.0), U.scale3(P2.sun, 0.1)));
    face(ctx, setq([-1560, 12.5, -40], [-380, 12.5, -40], [-380, 12.5, 8], [-1560, 12.5, 8]), U.css(U.tone(tc)));
    face(ctx, setq([-380, 0, -40], [-380, 0, 8], [-380, 12.5, 8], [-380, 12.5, -40]), U.css(U.tone(U.scale3(tc, 0.8))));
    if (night > 0.02) {
      ctx.globalAlpha = U.sstep(0.02, 0.4, night) * 0.85;
      face(ctx, setq([-379.8, 3, -36], [-379.8, 3, 5], [-379.8, 10, 5], [-379.8, 10, -36]), 'rgb(255,220,165)');
      ctx.globalAlpha = 1;
    }
  };
  /* 搭乗橋（とまっている飛行機へのびる通路）。窓に明かり */
  W.drawBridge = function (ctx, night, b) {
    if (!b) return;
    var P2 = SK.pal;
    var col = U.mul3([0.55, 0.56, 0.58], U.add3(U.scale3(P2.ambTop, 0.9), U.scale3(P2.sun, 0.25)));
    var x0 = b.x - 1.6, x1 = b.x + 1.6, y0 = 4.2, y1 = 7.2;
    /* 東の面（こちらから見える） */
    face(ctx, setq([x1, y0, b.z0], [x1, y0, b.z1], [x1, y1, b.z1], [x1, y1, b.z0]), U.css(U.tone(col)));
    face(ctx, setq([x0, y1, b.z0], [x1, y1, b.z0], [x1, y1, b.z1], [x0, y1, b.z1]), U.css(U.tone(U.scale3(col, 1.1))));
    if (night > 0.05) {
      ctx.globalAlpha = U.sstep(0.05, 0.5, night) * 0.9;
      face(ctx, setq([x1 + 0.05, 5.3, b.z0 + 2], [x1 + 0.05, 5.3, b.z1 - 1], [x1 + 0.05, 6.4, b.z1 - 1], [x1 + 0.05, 6.4, b.z0 + 2]), 'rgb(255,222,170)');
      ctx.globalAlpha = 1;
    }
    /* 支える脚 */
    face(ctx, setq([x1 - 0.3, 0, b.z1 - 3], [x1, 0, b.z1 - 3], [x1, y0, b.z1 - 3], [x1 - 0.3, y0, b.z1 - 3]), U.css(U.tone(U.scale3(col, 0.6))));
  };
})(window);
