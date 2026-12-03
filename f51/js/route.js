/* モノレール — 路線の形（くり返す一本の線路）・陸地の形 */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U;

  /* 環状線を一直線にのばした世界。x は LX ごとにくり返す。
     x=0..700 が駅のある街（陸）、700..1700 が海の上。駅は x=300。 */
  var R = MR.route = {
    LX: 1700,
    CITY1: 700,
    ST_X: 300,
    BT: 13.0,     /* 軌道桁の上面の高さ */
    BH: 1.5,      /* 軌道桁の高さ */
    BW: 0.85,     /* 軌道桁の幅 */
    G: 2.0,       /* 複線：まんなかから片側の線路まで */
    WY: -2.0,     /* 海面の高さ */
    A: 95,        /* 海の上で線路が手前へふくらむ大きさ */
    SEA_LEN: 1000
  };

  R.zAt = function (x) {
    var xm = U.mod(x, R.LX);
    if (xm < R.CITY1) return 0;
    var u = (xm - R.CITY1) / R.SEA_LEN, s = Math.sin(Math.PI * u);
    return -R.A * s * s;
  };
  R.dzAt = function (x) {
    var xm = U.mod(x, R.LX);
    if (xm < R.CITY1) return 0;
    var u = (xm - R.CITY1) / R.SEA_LEN;
    return -R.A * Math.PI / R.SEA_LEN * Math.sin(2 * Math.PI * u);
  };

  /* 弧長の表：S[i] = x=i までの線路の長さ */
  var N = R.LX, S = new Float64Array(N + 1), i;
  for (i = 0; i < N; i++) { var d = R.dzAt(i + 0.5); S[i + 1] = S[i] + Math.sqrt(1 + d * d); }
  R.LS = S[N];
  /* 逆の表：s → x（1m ごと） */
  var NS = Math.ceil(R.LS) + 2, XS = new Float64Array(NS), j = 0;
  for (i = 0; i < NS; i++) {
    while (j < N - 1 && S[j + 1] < i) j++;
    var t = (i - S[j]) / (S[j + 1] - S[j]);
    XS[i] = j + U.clamp(t, 0, 1.5);
  }
  /* 弧長 s（何周しても良い）→ x（くり返しをほどいた値） */
  R.xOfS = function (s) {
    var lap = Math.floor(s / R.LS), sm = s - lap * R.LS;
    var k = sm | 0, f = sm - k;
    var x = XS[k] + (XS[k + 1] - XS[k]) * f;
    return x + lap * R.LX;
  };
  R.sOfX = function (x) {
    var lap = Math.floor(x / R.LX), xm = x - lap * R.LX, k = xm | 0, f = xm - k;
    return S[k] + (S[Math.min(N, k + 1)] - S[k]) * f + lap * R.LS;
  };

  /* 線路の上の点：弧長 s、横のずれ n（+ が線路の向こう側）→ out {x, z, c, s(sin), th} */
  R.at = function (s, n, out) {
    var x = R.xOfS(s), z = R.zAt(x), dz = R.dzAt(x);
    var inv = 1 / Math.sqrt(1 + dz * dz), c = inv, sn = dz * inv;
    out = out || {};
    out.x = x - n * sn; out.z = z + n * c; out.c = c; out.sn = sn; out.th = Math.atan(dz);
    return out;
  };

  /* くり返しの中で、cx にいちばん近い x */
  R.near = function (x, cx) { return x + R.LX * Math.round((cx - x) / R.LX); };

  /* 駅の位置（弧長） */
  R.ST_S = R.sOfX(R.ST_X);

  /* 橋脚：一周を同じ間隔で */
  var nP = Math.round(R.LS / 22);
  R.PSTEP = R.LS / nP;
  R.NP = nP;

  /* ---------- 陸地の形（x=0..700 の街。向こう側へは半島のように細くなる） ---------- */
  R.land = [
    [-14, -720], [380, -760], [712, -700], [716, -380], [706, -140], [700, -40], [700, 40],
    [706, 160], [694, 330], [662, 500], [600, 650], [500, 760], [380, 830], [250, 850],
    [130, 800], [50, 690], [6, 520], [-6, 330], [4, 160], [0, 40], [0, -40], [-8, -160], [-20, -420]
  ];
  /* 点が陸の上か（大まかに：多角形の内側判定） */
  R.onLand = function (x, z) {
    x = U.mod(x + 100, R.LX) - 100;
    var L = R.land, inside = false;
    for (var a = 0, b = L.length - 1; a < L.length; b = a++) {
      var xa = L[a][0], za = L[a][1], xb = L[b][0], zb = L[b][1];
      if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) inside = !inside;
    }
    return inside;
  };
})(window);
