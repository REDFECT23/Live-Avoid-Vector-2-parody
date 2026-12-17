(function () {
  'use strict';

  var GY = 566;
  var VH = 720;
  var BASE_SPEED = 370;
  var SPEED_STEP = 16;
  var MAX_SPEED = 680;
  var FLOOR_SECONDS = 150;
  var YMIN = GY - 150;
  var YMAX = GY + 50;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function S(x0, y0, x1, y1) { return { x0: x0, y0: y0, x1: x1, y1: y1 }; }
  function flatSegs(x, y, w) { return [S(x, y, x + w, y)]; }

  /* ---------- hazards (лазеры и мины, привязаны к высоте пола gy) ---------- */

  function hLaser(x, gy) {
    return { type: 'laser', x: x, y: gy - 330, w: 7, h: 270 };
  }
  function hGate(x, gy, period, phase) {
    return { type: 'gate', x: x, y: gy - 332, w: 9, h: 312, period: period || 2.8, duty: 0.42, phase: phase || 0 };
  }
  function hSweep(x, gy, phase) {
    return { type: 'sweep', x: x, w: 210, y: gy - 100, amp: 85, period: 2.6, phase: phase || 0 };
  }
  function hMine(x, gy) {
    return { type: 'mine', x: x, y: gy - 12, r: 15, trigger: 54, fuse: 0.15, blast: 62 };
  }
  function hAir(x, y, phase) {
    return {
      type: 'airmine', x: x, y: y, r: 16, trigger: 54, fuse: 0.15, blast: 58,
      bob: 10, period: 2.2, phase: phase || 0
    };
  }
  function hAirHigh(x, gy, r) { return hAir(x, gy - 124, r() * 6); }
  function hAirLow(x, gy, r) { return hAir(x, gy - 58, r() * 6); }

  /* ---------- chunks: склоны, подъёмы, спуски, ямы, немного блоков и ловушек ---------- */

  var T = {
    flat: function (x, y, r) {
      var w = 260 + r() * 120;
      var bl = [];
      if (r() < 0.5) {
        var cw = 48 + Math.round(r() * 8), ch = 46 + Math.round(r() * 14);
        bl.push({ x: x + w * 0.55, y: y - ch, w: cw, h: ch, kind: 'block' });
      }
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: bl, hz: [] };
    },

    slopeUp: function (x, y, r) {
      var rise = Math.min(40 + r() * 50, y - YMIN);
      if (rise < 18) return T.flat(x, y, r);
      var w = 200 + r() * 80;
      return { w: w, y: y - rise, segs: [S(x, y, x + w, y - rise)], bl: [], hz: [] };
    },

    slopeDown: function (x, y, r) {
      var drop = Math.min(40 + r() * 50, YMAX - y);
      if (drop < 18) return T.flat(x, y, r);
      var w = 200 + r() * 80;
      return { w: w, y: y + drop, segs: [S(x, y, x + w, y + drop)], bl: [], hz: [] };
    },

    longSlope: function (x, y, r) {
      var rise = Math.min(50 + r() * 40, y - YMIN);
      if (rise < 18) return T.flat(x, y, r);
      var w = 340 + r() * 80;
      return { w: w, y: y - rise, segs: [S(x, y, x + w, y - rise)], bl: [], hz: [] };
    },

    longDown: function (x, y, r) {
      var drop = Math.min(50 + r() * 40, YMAX - y);
      if (drop < 18) return T.flat(x, y, r);
      var w = 340 + r() * 80;
      return { w: w, y: y + drop, segs: [S(x, y, x + w, y + drop)], bl: [], hz: [] };
    },

    hill: function (x, y, r) {
      var rise = Math.min(50 + r() * 40, y - YMIN);
      if (rise < 18) return T.flat(x, y, r);
      var w1 = 170 + r() * 40, w2 = 170 + r() * 40;
      return {
        w: w1 + w2, y: y,
        segs: [S(x, y, x + w1, y - rise), S(x + w1, y - rise, x + w1 + w2, y)],
        bl: [], hz: []
      };
    },

    valley: function (x, y, r) {
      var drop = Math.min(50 + r() * 40, YMAX - y);
      if (drop < 18) return T.flat(x, y, r);
      var w1 = 170 + r() * 40, w2 = 170 + r() * 40;
      return {
        w: w1 + w2, y: y,
        segs: [S(x, y, x + w1, y + drop), S(x + w1, y + drop, x + w1 + w2, y)],
        bl: [], hz: []
      };
    },

    plateau: function (x, y, r) {
      var rise = Math.min(55 + r() * 40, y - YMIN);
      if (rise < 18) return T.flat(x, y, r);
      var w1 = 160, mid = 180 + r() * 80, w2 = 160;
      return {
        w: w1 + mid + w2, y: y,
        segs: [
          S(x, y, x + w1, y - rise),
          S(x + w1, y - rise, x + w1 + mid, y - rise),
          S(x + w1 + mid, y - rise, x + w1 + mid + w2, y)
        ],
        bl: [], hz: []
      };
    },

    rampGap: function (x, y, r, d) {
      var rise = Math.min(40 + r() * 30, y - YMIN);
      var w1 = 150, g = 95 + d * 40 + r() * 20, w2 = 220;
      var ny = y - rise;
      return {
        w: w1 + g + w2, y: ny,
        segs: [S(x, y, x + w1, ny), S(x + w1 + g, ny, x + w1 + g + w2, ny)],
        bl: [], hz: []
      };
    },

    gap: function (x, y, r, d) {
      var pre = 160, g = 100 + d * 55 + r() * 25, post = 190;
      return {
        w: pre + g + post, y: y,
        segs: [S(x, y, x + pre, y), S(x + pre + g, y, x + pre + g + post, y)],
        bl: [], hz: []
      };
    },

    gapDown: function (x, y, r) {
      var drop = Math.min(40 + r() * 30, YMAX - y);
      var pre = 150, g = 90 + r() * 30, post = 170;
      var ny = y + drop;
      return {
        w: pre + g + post, y: ny,
        segs: [S(x, y, x + pre, y), S(x + pre + g, ny, x + pre + g + post, ny)],
        bl: [], hz: []
      };
    },

    gapUp: function (x, y, r) {
      var rise = Math.min(40 + r() * 25, y - YMIN);
      var pre = 170, g = 85 + r() * 25, post = 180;
      var ny = y - rise;
      return {
        w: pre + g + post, y: ny,
        segs: [S(x, y, x + pre, y), S(x + pre + g, ny, x + pre + g + post, ny)],
        bl: [], hz: []
      };
    },

    wall: function (x, y, r) {
      var w = 360;
      var h = 82 + Math.round(r() * 24);
      return {
        w: w, y: y, segs: flatSegs(x, y, w),
        bl: [{ x: x + 170, y: y - h, w: 42, h: h, kind: 'block' }], hz: []
      };
    },

    crates: function (x, y, r) {
      var w = 430;
      var h1 = 48 + Math.round(r() * 16), h2 = 52 + Math.round(r() * 18);
      return {
        w: w, y: y, segs: flatSegs(x, y, w),
        bl: [
          { x: x + 130, y: y - h1, w: 48, h: h1, kind: 'block' },
          { x: x + 250, y: y - h2, w: 48, h: h2, kind: 'block' }
        ], hz: []
      };
    },

    laser: function (x, y, r, d) {
      var w = 400;
      var hz = [hLaser(x + 190, y)];
      if (d > 0.5) hz.push(hLaser(x + 320, y));
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: hz };
    },

    laserDouble: function (x, y, r) {
      var w = 620;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hLaser(x + 200, y), hLaser(x + 420, y)] };
    },

    gate: function (x, y, r) {
      var w = 420;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hGate(x + 200, y)] };
    },

    gateDouble: function (x, y, r) {
      var w = 680;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hGate(x + 190, y, 3.0, 0), hGate(x + 470, y, 3.0, 1.5)] };
    },

    sweep: function (x, y, r) {
      var w = 540;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hSweep(x + 180, y, r() * 2)] };
    },

    mine: function (x, y, r) {
      var w = 400;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hMine(x + 200, y)] };
    },

    minePair: function (x, y, r) {
      var w = 720;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hMine(x + 180, y), hMine(x + 540, y)] };
    },

    airHigh: function (x, y, r) {
      var w = 400;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hAirHigh(x + 190, y, r)] };
    },

    airLow: function (x, y, r) {
      var w = 400;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hAirLow(x + 190, y, r)] };
    },

    airPair: function (x, y, r) {
      var w = 600;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hAirHigh(x + 170, y, r), hAirLow(x + 430, y, r)] };
    },

    airRow: function (x, y, r) {
      var w = 740;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hAirHigh(x + 170, y, r), hAirHigh(x + 370, y, r), hAirHigh(x + 570, y, r)] };
    },

    airLineLow: function (x, y, r) {
      var w = 760;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hAirLow(x + 170, y, r), hAirLow(x + 560, y, r)] };
    },

    slopeLaser: function (x, y, r) {
      var rise = Math.min(40 + r() * 30, y - YMIN);
      var w1 = 220, w2 = 300, ny = y - rise;
      return {
        w: w1 + w2, y: ny,
        segs: [S(x, y, x + w1, ny), S(x + w1, ny, x + w1 + w2, ny)],
        bl: [], hz: [hLaser(x + w1 + 130, ny)]
      };
    },

    slopeMine: function (x, y, r) {
      var drop = Math.min(40 + r() * 30, YMAX - y);
      var w1 = 220, w2 = 300, ny = y + drop;
      return {
        w: w1 + w2, y: ny,
        segs: [S(x, y, x + w1, ny), S(x + w1, ny, x + w1 + w2, ny)],
        bl: [], hz: [hMine(x + w1 + 140, ny)]
      };
    },

    hillLaser: function (x, y, r) {
      var rise = Math.min(55 + r() * 25, y - YMIN);
      var w1 = 170, w2 = 140, w3 = 190, ny = y - rise;
      return {
        w: w1 + w2 + w3, y: y,
        segs: [S(x, y, x + w1, ny), S(x + w1, ny, x + w1 + w2, ny), S(x + w1 + w2, ny, x + w1 + w2 + w3, y)],
        bl: [], hz: [hLaser(x + w1 + 70, ny)]
      };
    },

    valleyMine: function (x, y, r) {
      var drop = Math.min(50 + r() * 25, YMAX - y);
      var w1 = 170, w2 = 150, w3 = 170, ny = y + drop;
      return {
        w: w1 + w2 + w3, y: y,
        segs: [S(x, y, x + w1, ny), S(x + w1, ny, x + w1 + w2, ny), S(x + w1 + w2, ny, x + w1 + w2 + w3, y)],
        bl: [], hz: [hMine(x + w1 + 75, ny)]
      };
    },

    slopeGate: function (x, y, r) {
      var rise = Math.min(40 + r() * 25, y - YMIN);
      var w1 = 230, w2 = 320, ny = y - rise;
      return {
        w: w1 + w2, y: ny,
        segs: [S(x, y, x + w1, ny), S(x + w1, ny, x + w1 + w2, ny)],
        bl: [], hz: [hGate(x + w1 + 150, ny)]
      };
    },

    slopeSweep: function (x, y, r) {
      var drop = Math.min(40 + r() * 25, YMAX - y);
      var w1 = 230, w2 = 420, ny = y + drop;
      return {
        w: w1 + w2, y: ny,
        segs: [S(x, y, x + w1, ny), S(x + w1, ny, x + w1 + w2, ny)],
        bl: [], hz: [hSweep(x + w1 + 100, ny, r() * 2)]
      };
    },

    slopeAir: function (x, y, r) {
      var rise = Math.min(40 + r() * 25, y - YMIN);
      var w1 = 220, w2 = 390, ny = y - rise;
      return {
        w: w1 + w2, y: ny,
        segs: [S(x, y, x + w1, ny), S(x + w1, ny, x + w1 + w2, ny)],
        bl: [], hz: [hAirHigh(x + w1 + 110, ny, r), hAirLow(x + w1 + 270, ny, r)]
      };
    },

    plateauMine: function (x, y, r) {
      var rise = Math.min(50 + r() * 30, y - YMIN);
      var w1 = 160, mid = 230, w2 = 160, ny = y - rise;
      return {
        w: w1 + mid + w2, y: y,
        segs: [S(x, y, x + w1, ny), S(x + w1, ny, x + w1 + mid, ny), S(x + w1 + mid, ny, x + w1 + mid + w2, y)],
        bl: [], hz: [hMine(x + w1 + 120, ny)]
      };
    },

    rampLaser: function (x, y, r) {
      var rise = Math.min(40 + r() * 25, y - YMIN);
      var w1 = 160, g = 100, w2 = 340, ny = y - rise;
      return {
        w: w1 + g + w2, y: ny,
        segs: [S(x, y, x + w1, ny), S(x + w1 + g, ny, x + w1 + g + w2, ny)],
        bl: [], hz: [hLaser(x + w1 + g + 170, ny)]
      };
    },

    crateLaser: function (x, y, r) {
      var w = 620;
      var h = 56 + Math.round(r() * 14);
      return {
        w: w, y: y, segs: flatSegs(x, y, w),
        bl: [{ x: x + 130, y: y - h, w: 48, h: h, kind: 'block' }],
        hz: [hLaser(x + 360, y)]
      };
    },

    gapLaser: function (x, y, r) {
      var pre = 150, g = 100 + r() * 30, post = 320;
      return {
        w: pre + g + post, y: y,
        segs: [S(x, y, x + pre, y), S(x + pre + g, y, x + pre + g + post, y)],
        bl: [], hz: [hLaser(x + pre + g + 170, y)]
      };
    },

    sweepMine: function (x, y, r) {
      var w = 720;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hMine(x + 150, y), hSweep(x + 380, y, r() * 2)] };
    },

    gateLaser: function (x, y, r) {
      var w = 660;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hLaser(x + 140, y), hGate(x + 430, y, 3.4)] };
    },

    mineAir: function (x, y, r) {
      var w = 740;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hMine(x + 160, y), hAirLow(x + 520, y, r)] };
    },

    laserMine: function (x, y, r) {
      var w = 760;
      return { w: w, y: y, segs: flatSegs(x, y, w), bl: [], hz: [hLaser(x + 150, y), hMine(x + 480, y)] };
    }
  };

  var POOL = [
    { n: 'flat', min: 0, w: 1 },
    { n: 'slopeUp', min: 0, w: 4 },
    { n: 'slopeDown', min: 0, w: 4 },
    { n: 'longSlope', min: 1, w: 2 },
    { n: 'longDown', min: 1, w: 2 },
    { n: 'hill', min: 0, w: 4 },
    { n: 'valley', min: 0, w: 4 },
    { n: 'plateau', min: 1, w: 3 },
    { n: 'rampGap', min: 2, w: 3 },
    { n: 'gap', min: 0, w: 3 },
    { n: 'gapDown', min: 1, w: 2 },
    { n: 'gapUp', min: 1, w: 2 },
    { n: 'wall', min: 0, w: 2 },
    { n: 'crates', min: 1, w: 2 },
    { n: 'laser', min: 0, w: 3 },
    { n: 'laserDouble', min: 3, w: 2 },
    { n: 'gate', min: 1, w: 3 },
    { n: 'gateDouble', min: 5, w: 2 },
    { n: 'sweep', min: 2, w: 2 },
    { n: 'mine', min: 0, w: 3 },
    { n: 'minePair', min: 3, w: 2 },
    { n: 'airHigh', min: 1, w: 3 },
    { n: 'airLow', min: 1, w: 2 },
    { n: 'airPair', min: 3, w: 2 },
    { n: 'airRow', min: 4, w: 2 },
    { n: 'airLineLow', min: 2, w: 2 },
    { n: 'slopeLaser', min: 1, w: 3 },
    { n: 'slopeMine', min: 1, w: 3 },
    { n: 'hillLaser', min: 2, w: 2 },
    { n: 'valleyMine', min: 2, w: 2 },
    { n: 'slopeGate', min: 2, w: 2 },
    { n: 'slopeSweep', min: 3, w: 2 },
    { n: 'slopeAir', min: 2, w: 2 },
    { n: 'plateauMine', min: 3, w: 2 },
    { n: 'rampLaser', min: 3, w: 2 },
    { n: 'crateLaser', min: 1, w: 2 },
    { n: 'gapLaser', min: 2, w: 2 },
    { n: 'sweepMine', min: 4, w: 2 },
    { n: 'gateLaser', min: 4, w: 2 },
    { n: 'mineAir', min: 3, w: 2 },
    { n: 'laserMine', min: 3, w: 2 }
  ];

  /* ---------- decor ---------- */

  var PALETTES = [
    ['#b46bff', '#6a4cff', '#e6d4ff'],
    ['#5be3ff', '#2a8fff', '#d6f6ff'],
    ['#4fffd0', '#1fa89a', '#d6fff4'],
    ['#ffb347', '#ff7a3a', '#ffe6c2'],
    ['#ff5ec4', '#b43aff', '#ffd6f2']
  ];

  var FAR_T = ['tank', 'reactor', 'window', 'tower', 'arch', 'core', 'antenna', 'crane'];
  var MID_T = ['server', 'holo', 'cryo', 'console', 'sign', 'pipe', 'drone', 'lamp'];
  var NEAR_T = ['pipeLow', 'vent', 'cable', 'railing'];

  function buildDecor(floor, seed, length) {
    var rnd = mulberry32((seed | 0) * 7919 + floor * 104729 + 5);
    var out = [];
    var zoneLen = 2400;
    var zones = Math.max(1, Math.ceil(length / zoneLen));
    var pal = [];
    for (var z = 0; z < zones; z++) pal.push(Math.floor(rnd() * 5));
    var layers = [
      { layer: 0, step: [240, 400], types: FAR_T },
      { layer: 1, step: [300, 480], types: MID_T },
      { layer: 2, step: [420, 620], types: NEAR_T }
    ];
    for (var li = 0; li < layers.length; li++) {
      var L = layers[li];
      var x = rnd() * 200;
      while (x < length) {
        var zz = Math.min(zones - 1, Math.floor(x / zoneLen));
        out.push({
          x: x, layer: L.layer,
          t: L.types[Math.floor(rnd() * L.types.length)],
          p: pal[zz], s: 0.75 + rnd() * 0.6,
          k: rnd(), ph: rnd() * 6.28, y: rnd()
        });
        x += L.step[0] + rnd() * (L.step[1] - L.step[0]);
      }
    }
    out.sort(function (a, b) { return a.x - b.x; });
    return out;
  }

  /* ---------- floor builder ---------- */

  function buildFloor(floor, seed, timeScale, noDecor) {
    var rnd = mulberry32((seed | 0) * 9301 + floor * 49297 + 11);
    var d = Math.min(1, (floor - 1) / 12);
    var speed = Math.min(MAX_SPEED, BASE_SPEED + (floor - 1) * SPEED_STEP);
    var seconds = (FLOOR_SECONDS + rnd() * 30) * (timeScale || 1);
    var count = Math.max(5, Math.round(seconds * speed / 545));

    var x = 0, y = GY;
    var segs = [];
    var blocks = [];
    var hazards = [];

    var runway = 640;
    segs.push(S(0, GY, runway, GY));
    x = runway;

    var last = [];
    for (var i = 0; i < count; i++) {
      var cands = POOL.filter(function (p) {
        return p.min <= floor && last.indexOf(p.n) < 0;
      });
      if (!cands.length) cands = POOL.filter(function (p) { return p.min <= floor; });
      var total = 0, k;
      for (k = 0; k < cands.length; k++) total += cands[k].w;
      var pick = rnd() * total, name = cands[0].n;
      for (k = 0; k < cands.length; k++) {
        pick -= cands[k].w;
        if (pick <= 0) { name = cands[k].n; break; }
      }
      last.push(name);
      if (last.length > 3) last.shift();

      var c = T[name](x, y, rnd, d);
      for (k = 0; k < c.segs.length; k++) segs.push(c.segs[k]);
      for (k = 0; k < c.bl.length; k++) blocks.push(c.bl[k]);
      for (k = 0; k < c.hz.length; k++) hazards.push(c.hz[k]);
      x += c.w;
      y = c.y;

      var pad = 70 + Math.round(rnd() * 100);
      segs.push(S(x, y, x + pad, y));
      x += pad;
    }

    var endPad = 640;
    segs.push(S(x, y, x + endPad, y));

    var decor = [];
    if (!noDecor) {
      try {
        decor = buildDecor(floor, seed, x + endPad);
      } catch (e) { decor = []; }
    }

    return {
      segs: segs,
      blocks: blocks,
      hazards: hazards,
      decor: decor,
      endX: x + endPad - 280,
      startX: 150,
      seconds: seconds,
      count: count,
      chunkNames: last
    };
  }

  window.LevelGen = {
    buildFloor: buildFloor,
    buildDecor: buildDecor,
    PALETTES: PALETTES,
    GY: GY, BASE_SPEED: BASE_SPEED, MAX_SPEED: MAX_SPEED,
    mulberry32: mulberry32
  };
})();
