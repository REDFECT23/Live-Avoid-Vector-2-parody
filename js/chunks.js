(function () {
  'use strict';

  var GY = 566;
  var VH = 720;
  var BASE_SPEED = 370;
  var SPEED_STEP = 16;
  var MAX_SPEED = 680;
  var FLOOR_SECONDS = 150;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function ground(x, w) {
    return { x: x, y: GY, w: w, h: VH - GY + 200, kind: 'ground' };
  }

  /* ---------- hazard builders (лаборатория: лазеры и мины) ---------- */

  function hLaser(x, h, y) {
    return { type: 'laser', x: x, y: (y == null ? GY - 330 : y), w: 7, h: (h == null ? 270 : h) };
  }
  function hGate(x, period, phase) {
    return { type: 'gate', x: x, y: GY - 332, w: 9, h: 312, period: period || 2.8, duty: 0.42, phase: phase || 0 };
  }
  function hGateSlow(x, phase) {
    return { type: 'gate', x: x, y: GY - 332, w: 9, h: 312, period: 3.4, duty: 0.46, phase: phase || 0 };
  }
  function hSweep(x, phase) {
    return { type: 'sweep', x: x, w: 210, y: GY - 100, amp: 85, period: 2.6, phase: phase || 0 };
  }
  function hMine(x) {
    return { type: 'mine', x: x, y: GY - 12, r: 15, trigger: 54, fuse: 0.15, blast: 62 };
  }
  function hAir(x, y, phase) {
    return {
      type: 'airmine', x: x, y: y, r: 16, trigger: 54, fuse: 0.15, blast: 58,
      bob: 10, period: 2.2, phase: phase || 0
    };
  }
  function hAirHigh(x, r) { return hAir(x, GY - 124, r() * 6); }
  function hAirLow(x, r) { return hAir(x, GY - 58, r() * 6); }

  /* ---------- premade chunks (заготовки) ---------- */

  var T = {
    flat: function (x, r) {
      var w = 300 + r() * 150;
      var b = [ground(x, w)];
      if (r() < 0.4) {
        var cw = 52 + Math.round(r() * 18);
        b.push({ x: x + w * 0.55, y: GY - cw, w: cw, h: cw, kind: 'block' });
      }
      return { w: w, b: b, hz: [] };
    },

    gap: function (x, r, d) {
      var g = 110 + d * 68 + r() * 22;
      var pre = 170, post = 150;
      return { w: pre + g + post, b: [ground(x, pre), ground(x + pre + g, post)], hz: [] };
    },

    doubleGap: function (x, r) {
      var g1 = 70 + r() * 12, island = 250, g2 = 84 + r() * 14;
      var pre = 150, post = 190;
      return {
        w: pre + g1 + island + g2 + post,
        b: [ground(x, pre), ground(x + pre + g1, island), ground(x + pre + g1 + island + g2, post)],
        hz: []
      };
    },

    crate: function (x, r, d) {
      var w = 340 + r() * 80;
      var ch = 56 + Math.round(d * 20);
      return { w: w, b: [ground(x, w), { x: x + w * 0.5, y: GY - ch, w: 56, h: ch, kind: 'block' }], hz: [] };
    },

    duck: function (x, r) {
      var w = 400;
      return { w: w, b: [ground(x, w), { x: x + 150, y: GY - 52 - 220, w: 132, h: 220, kind: 'block' }], hz: [] };
    },

    step: function (x, r) {
      var w = 470;
      return { w: w, b: [ground(x, w), { x: x + 150, y: GY - 88, w: 190, h: 128, kind: 'block' }], hz: [] };
    },

    highStep: function (x, r) {
      var w = 560;
      return { w: w, b: [ground(x, w), { x: x + 160, y: GY - 130, w: 140, h: 170, kind: 'block' }], hz: [] };
    },

    tower: function (x, r) {
      var h = 160 + Math.round(r() * 20);
      var w = 470;
      return { w: w, b: [ground(x, w), { x: x + 190, y: GY - h, w: 80, h: h + 40, kind: 'block' }], hz: [] };
    },

    zigzag: function (x, r) {
      var w = 620;
      var b = [ground(x, w)];
      b.push({ x: x + 120, y: GY - 64, w: 110, h: 104, kind: 'block' });
      b.push({ x: x + 230, y: GY - 128, w: 110, h: 168, kind: 'block' });
      b.push({ x: x + 340, y: GY - 64, w: 110, h: 104, kind: 'block' });
      return { w: w, b: b, hz: [] };
    },

    stairs: function (x, r) {
      var w = 540;
      var b = [ground(x, w)];
      b.push({ x: x + 150, y: GY - 72, w: 84, h: 112, kind: 'block' });
      b.push({ x: x + 234, y: GY - 144, w: 84, h: 184, kind: 'block' });
      b.push({ x: x + 318, y: GY - 216, w: 84, h: 256, kind: 'block' });
      return { w: w, b: b, hz: [] };
    },

    wall: function (x, r, d) {
      var h = 148 + Math.round(d * 78);
      var w = 430;
      return { w: w, b: [ground(x, w), { x: x + 195, y: GY - h, w: 54, h: h, kind: 'block' }], hz: [] };
    },

    plat: function (x, r) {
      var pre = 140, g1 = 92, pw = 130, g2 = 92, post = 150;
      return {
        w: pre + g1 + pw + g2 + post,
        b: [ground(x, pre), { x: x + pre + g1, y: GY - 66, w: pw, h: 20, kind: 'plat' }, ground(x + pre + g1 + pw + g2, post)],
        hz: []
      };
    },

    laserLow: function (x, r, d) {
      var w = 420;
      var hz = [hLaser(x + 175)];
      if (d > 0.45) hz.push(hLaser(x + 300));
      return { w: w, b: [ground(x, w)], hz: hz };
    },

    laserDouble: function (x, r) {
      var w = 620;
      return { w: w, b: [ground(x, w)], hz: [hLaser(x + 200), hLaser(x + 420)] };
    },

    stepLaser: function (x, r) {
      var w = 600;
      var b = [ground(x, w), { x: x + 110, y: GY - 88, w: 150, h: 128, kind: 'block' }];
      return { w: w, b: b, hz: [hLaser(x + 215, 182)] };
    },

    tunnel: function (x, r) {
      var w = 560;
      var b = [ground(x, w), { x: x + 110, y: GY - 54 - 230, w: 236, h: 230, kind: 'block' }];
      return { w: w, b: b, hz: [hLaser(x + 450)] };
    },

    ceilingLaser: function (x, r) {
      var w = 600;
      var b = [ground(x, w), { x: x + 100, y: GY - 58 - 220, w: 250, h: 220, kind: 'block' }];
      return { w: w, b: b, hz: [hLaser(x + 450)] };
    },

    ceilingMine: function (x, r) {
      var w = 620;
      var b = [ground(x, w), { x: x + 90, y: GY - 58 - 220, w: 240, h: 220, kind: 'block' }];
      return { w: w, b: b, hz: [hAirHigh(x + 460, r)] };
    },

    gate: function (x, r) {
      var w = 440;
      return { w: w, b: [ground(x, w)], hz: [hGate(x + 210)] };
    },

    gateDouble: function (x, r) {
      var w = 700;
      return { w: w, b: [ground(x, w)], hz: [hGate(x + 200, 3.0, 0), hGate(x + 480, 3.0, 1.5)] };
    },

    gateLaser: function (x, r) {
      var w = 680;
      return { w: w, b: [ground(x, w)], hz: [hLaser(x + 150), hGateSlow(x + 440)] };
    },

    mine: function (x, r) {
      var w = 420;
      return { w: w, b: [ground(x, w)], hz: [hMine(x + 210)] };
    },

    minePair: function (x, r) {
      var w = 760;
      return { w: w, b: [ground(x, w)], hz: [hMine(x + 180), hMine(x + 560)] };
    },

    gapMine: function (x, r, d) {
      var pre = 170, g = 100 + d * 50, post = 440;
      return {
        w: pre + g + post,
        b: [ground(x, pre), ground(x + pre + g, post)],
        hz: [hMine(x + pre + g + 250)]
      };
    },

    airHigh: function (x, r) {
      var w = 420;
      return { w: w, b: [ground(x, w)], hz: [hAirHigh(x + 200, r)] };
    },

    airLow: function (x, r) {
      var w = 420;
      return { w: w, b: [ground(x, w)], hz: [hAirLow(x + 200, r)] };
    },

    airPair: function (x, r) {
      var w = 620;
      return { w: w, b: [ground(x, w)], hz: [hAirHigh(x + 180, r), hAirLow(x + 440, r)] };
    },

    airRow: function (x, r) {
      var w = 760;
      return { w: w, b: [ground(x, w)], hz: [hAirHigh(x + 170, r), hAirHigh(x + 380, r), hAirHigh(x + 590, r)] };
    },

    airLineLow: function (x, r) {
      var w = 780;
      return { w: w, b: [ground(x, w)], hz: [hAirLow(x + 180, r), hAirLow(x + 560, r)] };
    },

    sweep: function (x, r) {
      var w = 560;
      return { w: w, b: [ground(x, w)], hz: [hSweep(x + 200, r() * 2)] };
    },

    sweepLaser: function (x, r) {
      var w = 780;
      return { w: w, b: [ground(x, w)], hz: [hLaser(x + 150), hSweep(x + 430, r() * 2)] };
    },

    sweepMine: function (x, r) {
      var w = 720;
      return { w: w, b: [ground(x, w)], hz: [hMine(x + 170), hSweep(x + 400, r() * 2)] };
    },

    mineAir: function (x, r) {
      var w = 750;
      return { w: w, b: [ground(x, w)], hz: [hMine(x + 170), hAirLow(x + 530, r)] };
    },

    laserMine: function (x, r) {
      var w = 770;
      return { w: w, b: [ground(x, w)], hz: [hLaser(x + 150), hMine(x + 480)] };
    }
  };

  var POOL = [
    { n: 'flat', min: 0, w: 2 },
    { n: 'gap', min: 0, w: 3 },
    { n: 'doubleGap', min: 0, max: 5, w: 2 },
    { n: 'crate', min: 0, w: 2 },
    { n: 'duck', min: 0, w: 2 },
    { n: 'step', min: 1, w: 2 },
    { n: 'highStep', min: 3, w: 2 },
    { n: 'tower', min: 2, w: 2 },
    { n: 'zigzag', min: 3, w: 2 },
    { n: 'stairs', min: 4, w: 2 },
    { n: 'wall', min: 2, w: 2 },
    { n: 'plat', min: 2, w: 2 },
    { n: 'laserLow', min: 1, w: 3 },
    { n: 'laserDouble', min: 4, w: 2 },
    { n: 'stepLaser', min: 4, w: 2 },
    { n: 'tunnel', min: 5, w: 2 },
    { n: 'ceilingLaser', min: 3, w: 2 },
    { n: 'ceilingMine', min: 4, w: 2 },
    { n: 'gate', min: 2, w: 3 },
    { n: 'gateDouble', min: 6, w: 2 },
    { n: 'gateLaser', min: 5, w: 2 },
    { n: 'mine', min: 1, w: 3 },
    { n: 'minePair', min: 3, max: 12, w: 2 },
    { n: 'gapMine', min: 2, w: 2 },
    { n: 'airHigh', min: 2, w: 3 },
    { n: 'airLow', min: 2, w: 2 },
    { n: 'airPair', min: 4, w: 2 },
    { n: 'airRow', min: 5, w: 2 },
    { n: 'airLineLow', min: 3, w: 2 },
    { n: 'sweep', min: 3, w: 2 },
    { n: 'sweepLaser', min: 5, w: 2 },
    { n: 'sweepMine', min: 5, w: 2 },
    { n: 'mineAir', min: 4, w: 2 },
    { n: 'laserMine', min: 4, w: 2 }
  ];

  function buildFloor(floor, seed, timeScale) {
    var rnd = mulberry32((seed | 0) * 9301 + floor * 49297 + 11);
    var d = Math.min(1, (floor - 1) / 12);
    var speed = Math.min(MAX_SPEED, BASE_SPEED + (floor - 1) * SPEED_STEP);
    var seconds = (FLOOR_SECONDS + rnd() * 30) * (timeScale || 1);
    var count = Math.max(5, Math.round(seconds * speed / 545));

    var x = 0;
    var blocks = [];
    var hazards = [];
    var checkpoints = [];

    var runway = 600;
    blocks.push(ground(0, runway));
    x = runway;

    var last = [];
    for (var i = 0; i < count; i++) {
      var cands = POOL.filter(function (p) {
        return p.min <= floor && (p.max == null || p.max >= floor) && last.indexOf(p.n) < 0;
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
      if (last.length > 4) last.shift();

      var c = T[name](x, rnd, d);
      x += c.w;
      for (k = 0; k < c.b.length; k++) blocks.push(c.b[k]);
      for (k = 0; k < c.hz.length; k++) hazards.push(c.hz[k]);

      var pad = 70 + Math.round(rnd() * 110);
      blocks.push(ground(x, pad));
      x += pad;
      checkpoints.push({ x: x - pad * 0.45, used: false });
    }

    var endPad = 620;
    blocks.push(ground(x, endPad));

    return {
      blocks: blocks,
      hazards: hazards,
      checkpoints: checkpoints,
      endX: x + endPad - 320,
      startX: 150,
      seconds: seconds,
      count: count,
      chunkNames: last
    };
  }

  window.LevelGen = { buildFloor: buildFloor, GY: GY, BASE_SPEED: BASE_SPEED, MAX_SPEED: MAX_SPEED, mulberry32: mulberry32 };
})();
