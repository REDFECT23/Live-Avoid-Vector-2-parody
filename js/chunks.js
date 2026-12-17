(function () {
  'use strict';

  var GY = 566;
  var VH = 720;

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

  /* ---------- premade chunks (заготовки) ---------- */

  var T = {
    flat: function (x, r, d) {
      var w = 300 + r() * 150;
      var b = [ground(x, w)], hz = [];
      if (r() < 0.4) {
        var cw = 52 + Math.round(r() * 18);
        b.push({ x: x + w * 0.55, y: GY - cw, w: cw, h: cw, kind: 'block' });
      }
      return { w: w, b: b, hz: hz };
    },

    gap: function (x, r, d) {
      var g = 110 + d * 68 + r() * 22;
      var pre = 170, post = 150;
      return {
        w: pre + g + post,
        b: [ground(x, pre), ground(x + pre + g, post)],
        hz: []
      };
    },

    crate: function (x, r, d) {
      var w = 340 + r() * 80;
      var b = [ground(x, w)];
      var ch = 56 + Math.round(d * 20);
      b.push({ x: x + w * 0.5, y: GY - ch, w: 56, h: ch, kind: 'block' });
      return { w: w, b: b, hz: [] };
    },

    duck: function (x, r, d) {
      var w = 400;
      var b = [ground(x, w)];
      b.push({ x: x + 150, y: GY - 52 - 220, w: 132, h: 220, kind: 'block' });
      return { w: w, b: b, hz: [] };
    },

    step: function (x, r, d) {
      var w = 470;
      var b = [ground(x, w)];
      b.push({ x: x + 150, y: GY - 88, w: 190, h: 88 + 40, kind: 'block' });
      return { w: w, b: b, hz: [] };
    },

    laser: function (x, r, d) {
      var w = 420;
      var b = [ground(x, w)], hz = [];
      hz.push({ type: 'laser', x: x + 175, y: GY - 330, w: 7, h: 270 });
      if (d > 0.45) hz.push({ type: 'laser', x: x + 300, y: GY - 330, w: 7, h: 270 });
      return { w: w, b: b, hz: hz };
    },

    saw: function (x, r, d) {
      var w = 370;
      return {
        w: w,
        b: [ground(x, w)],
        hz: [{ type: 'saw', x: x + 205, y: GY - 30, r: 32, phase: r() * 6 }]
      };
    },

    rail: function (x, r, d) {
      var w = 430;
      return {
        w: w,
        b: [ground(x, w)],
        hz: [{
          type: 'saw', x: x + 240, y: GY - 46, r: 26, phase: r() * 6,
          rail: { x0: x + 150, x1: x + 330, period: 2.2 }
        }]
      };
    },

    wall: function (x, r, d) {
      var h = 148 + Math.round(d * 78);
      var w = 430;
      var b = [ground(x, w)];
      b.push({ x: x + 195, y: GY - h, w: 54, h: h, kind: 'block' });
      return { w: w, b: b, hz: [] };
    },

    drone: function (x, r, d) {
      var w = 400;
      return {
        w: w,
        b: [ground(x, w)],
        hz: [{ type: 'drone', x: x + 210, y: GY - 96, r: 20, phase: r() * 6 }]
      };
    },

    plat: function (x, r, d) {
      var pre = 140, g1 = 92, pw = 130, g2 = 92, post = 150;
      var w = pre + g1 + pw + g2 + post;
      var b = [
        ground(x, pre),
        { x: x + pre + g1, y: GY - 66, w: pw, h: 20, kind: 'plat' },
        ground(x + pre + g1 + pw + g2, post)
      ];
      return { w: w, b: b, hz: [] };
    },

    stairs: function (x, r, d) {
      var w = 540;
      var b = [ground(x, w)];
      b.push({ x: x + 150, y: GY - 72, w: 84, h: 72 + 40, kind: 'block' });
      b.push({ x: x + 234, y: GY - 144, w: 84, h: 144 + 40, kind: 'block' });
      b.push({ x: x + 318, y: GY - 216, w: 84, h: 216 + 40, kind: 'block' });
      return { w: w, b: b, hz: [] };
    },

    tunnel: function (x, r, d) {
      var w = 560;
      var b = [ground(x, w)];
      b.push({ x: x + 110, y: GY - 54 - 230, w: 236, h: 230, kind: 'block' });
      var hz = [{ type: 'laser', x: x + 450, y: GY - 330, w: 7, h: 270 }];
      return { w: w, b: b, hz: hz };
    },

    spikes: function (x, r, d) {
      var w = 380;
      return {
        w: w,
        b: [ground(x, w)],
        hz: [{
          type: 'spikes', x: x + 150, y: GY, w: 96, h: 46,
          period: 2.0, duty: 0.5, phase: r() * 2.0
        }]
      };
    },

    pulse: function (x, r, d) {
      var w = 420;
      return {
        w: w,
        b: [ground(x, w)],
        hz: [{
          type: 'pulse', x: x + 180, y: GY - 330, w: 10, h: 310,
          period: 2.6, duty: 0.42, phase: r() * 2.6
        }]
      };
    },

    piston: function (x, r, d) {
      var w = 400;
      return {
        w: w,
        b: [ground(x, w)],
        hz: [{
          type: 'piston', x: x + 190, y: GY - 300, w: 78, h: 44,
          travel: 252, period: 2.8, phase: r() * 0.8
        }]
      };
    },

    doubleGap: function (x, r, d) {
      var g1 = 70 + r() * 12, island = 250, g2 = 84 + r() * 14;
      var pre = 150, post = 190;
      var b = [
        ground(x, pre),
        ground(x + pre + g1, island),
        ground(x + pre + g1 + island + g2, post)
      ];
      return { w: pre + g1 + island + g2 + post, b: b, hz: [] };
    },

    sawSteps: function (x, r, d) {
      var w = 700;
      var b = [ground(x, w)];
      b.push({ x: x + 110, y: GY - 70, w: 150, h: 110, kind: 'block' });
      return {
        w: w, b: b,
        hz: [{ type: 'saw', x: x + 520, y: GY - 30, r: 30, phase: r() * 6 }]
      };
    },

    ceilingLaser: function (x, r, d) {
      var w = 600;
      var b = [ground(x, w)];
      b.push({ x: x + 100, y: GY - 58 - 220, w: 250, h: 220, kind: 'block' });
      return {
        w: w, b: b,
        hz: [{ type: 'laser', x: x + 450, y: GY - 330, w: 7, h: 270 }]
      };
    },

    ceilingDrone: function (x, r, d) {
      var w = 620;
      var b = [ground(x, w)];
      b.push({ x: x + 90, y: GY - 58 - 220, w: 240, h: 220, kind: 'block' });
      return {
        w: w, b: b,
        hz: [{ type: 'drone', x: x + 460, y: GY - 96, r: 20, phase: r() * 6 }]
      };
    },

    tower: function (x, r, d) {
      var h = 160 + Math.round(r() * 20);
      var w = 470;
      var b = [ground(x, w)];
      b.push({ x: x + 190, y: GY - h, w: 80, h: h + 40, kind: 'block' });
      return { w: w, b: b, hz: [] };
    },

    highStep: function (x, r, d) {
      var w = 560;
      var b = [ground(x, w)];
      b.push({ x: x + 160, y: GY - 130, w: 140, h: 170, kind: 'block' });
      return { w: w, b: b, hz: [] };
    },

    zigzag: function (x, r, d) {
      var w = 620;
      var b = [ground(x, w)];
      b.push({ x: x + 120, y: GY - 64, w: 110, h: 104, kind: 'block' });
      b.push({ x: x + 230, y: GY - 128, w: 110, h: 168, kind: 'block' });
      b.push({ x: x + 340, y: GY - 64, w: 110, h: 104, kind: 'block' });
      return { w: w, b: b, hz: [] };
    },

    laserWall: function (x, r, d) {
      var h = 150 + Math.round(r() * 20);
      var w = 560;
      var b = [ground(x, w)];
      b.push({ x: x + 350, y: GY - h, w: 80, h: h + 40, kind: 'block' });
      return {
        w: w, b: b,
        hz: [{ type: 'laser', x: x + 150, y: GY - 330, w: 7, h: 270 }]
      };
    },

    spikeSaw: function (x, r, d) {
      var w = 720;
      var b = [ground(x, w)];
      var hz = [
        { type: 'spikes', x: x + 130, y: GY, w: 96, h: 46, period: 2.0, duty: 0.5, phase: r() * 2.0 },
        { type: 'saw', x: x + 530, y: GY - 30, r: 30, phase: r() * 6 }
      ];
      return { w: w, b: b, hz: hz };
    },

    sawRow: function (x, r, d) {
      var w = 760;
      var b = [ground(x, w)];
      var hz = [
        { type: 'saw', x: x + 150, y: GY - 30, r: 30, phase: r() * 6 },
        { type: 'saw', x: x + 480, y: GY - 30, r: 30, phase: r() * 6 }
      ];
      return { w: w, b: b, hz: hz };
    },

    pistonLaser: function (x, r, d) {
      var w = 560;
      var b = [ground(x, w)];
      var hz = [
        { type: 'laser', x: x + 120, y: GY - 330, w: 7, h: 270 },
        { type: 'piston', x: x + 360, y: GY - 300, w: 74, h: 44, travel: 252, period: 2.8, phase: r() * 0.8 }
      ];
      return { w: w, b: b, hz: hz };
    },

    pendulum: function (x, r, d) {
      var w = 540;
      return {
        w: w,
        b: [ground(x, w)],
        hz: [{
          type: 'pend', x: x + 270, y: GY - 340, len: 250, amp: 0.8,
          period: 2.8, phase: r() * 1.2, r: 24
        }]
      };
    },

    press: function (x, r, d) {
      var w = 500;
      var ph = r() * 0.5;
      var hz = [
        {
          type: 'piston', x: x + 130, y: GY - 300, w: 66, h: 44,
          travel: 252, period: 2.8, phase: ph
        },
        {
          type: 'piston', x: x + 330, y: GY - 300, w: 66, h: 44,
          travel: 252, period: 2.8, phase: ph + 1.4
        }
      ];
      return { w: w, b: [ground(x, w)], hz: hz };
    }
  };

  var POOL = [
    { n: 'flat', min: 0, w: 3 },
    { n: 'gap', min: 0, w: 3 },
    { n: 'crate', min: 1, w: 2 },
    { n: 'duck', min: 1, w: 3 },
    { n: 'saw', min: 2, w: 2 },
    { n: 'laser', min: 2, w: 3 },
    { n: 'step', min: 2, w: 2 },
    { n: 'spikes', min: 2, w: 2 },
    { n: 'wall', min: 3, w: 2 },
    { n: 'plat', min: 3, w: 2 },
    { n: 'drone', min: 3, w: 2 },
    { n: 'pulse', min: 3, w: 2 },
    { n: 'rail', min: 4, w: 2 },
    { n: 'piston', min: 4, w: 2 },
    { n: 'stairs', min: 5, w: 2 },
    { n: 'tunnel', min: 5, w: 2 },
    { n: 'pendulum', min: 5, w: 2 },
    { n: 'press', min: 6, w: 2 },
    { n: 'doubleGap', min: 0, max: 4, w: 2 },
    { n: 'tower', min: 3, w: 2 },
    { n: 'highStep', min: 3, w: 2 },
    { n: 'zigzag', min: 3, w: 2 },
    { n: 'ceilingLaser', min: 3, w: 2 },
    { n: 'laserWall', min: 4, w: 2 },
    { n: 'sawSteps', min: 4, w: 2 },
    { n: 'sawRow', min: 5, w: 2 },
    { n: 'spikeSaw', min: 5, w: 2 },
    { n: 'ceilingDrone', min: 5, w: 2 },
    { n: 'pistonLaser', min: 6, w: 2 }
  ];

  function buildFloor(floor, seed) {
    var rnd = mulberry32((seed | 0) * 9301 + floor * 49297 + 11);
    var d = Math.min(1, (floor - 1) / 12);
    var x = 0;
    var blocks = [];
    var hazards = [];
    var checkpoints = [];

    var runway = 600;
    blocks.push(ground(0, runway));
    x = runway;

    var count = 8 + Math.min(9, Math.floor(d * 11));
    var last = [];

    for (var i = 0; i < count; i++) {
      var cands = POOL.filter(function (p) {
        return p.min <= floor && (p.max == null || p.max >= floor) && last.indexOf(p.n) < 0;
      });
      if (!cands.length) {
        cands = POOL.filter(function (p) { return p.min <= floor; });
      }
      var total = 0, k;
      for (k = 0; k < cands.length; k++) total += cands[k].w;
      var pick = rnd() * total, name = cands[0].n;
      for (k = 0; k < cands.length; k++) {
        pick -= cands[k].w;
        if (pick <= 0) { name = cands[k].n; break; }
      }
      last.push(name);
      if (last.length > 2) last.shift();

      var c = T[name](x, rnd, d);
      x += c.w;
      for (k = 0; k < c.b.length; k++) blocks.push(c.b[k]);
      for (k = 0; k < c.hz.length; k++) hazards.push(c.hz[k]);

      var pad = 0;
      if (rnd() < 0.62) pad = 110 + Math.round(rnd() * 90);
      else pad = 70;
      blocks.push(ground(x, pad));
      x += pad;
      checkpoints.push({ x: x - pad * 0.45, used: false });
    }

    var endPad = 560;
    blocks.push(ground(x, endPad));

    return {
      blocks: blocks,
      hazards: hazards,
      checkpoints: checkpoints,
      endX: x + endPad - 300,
      startX: 150,
      chunkNames: last
    };
  }

  window.LevelGen = { buildFloor: buildFloor, GY: GY, mulberry32: mulberry32 };
})();
