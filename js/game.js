(function () {
  'use strict';

  var VW = 1280, VH = 720, GY = 566;
  var GRAV = 2500, JUMP = 830;
  var HW = 15, STAND_H = 70, SLIDE_H = 42;
  var BASE_SPEED = 370, MAX_SPEED = 680;
  var BRAKE_MUL = 0.18;
  var MANTLE_REACH = 132;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function store(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
  function load(k) { try { var v = localStorage.getItem(k); return v ? Number(v) : 0; } catch (e) { return 0; } }

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var dpr = 1, scale = 1, ox = 0, oy = 0;

  var elFloor = document.getElementById('floorNum');
  var elDist = document.getElementById('distNum');
  var elBest = document.getElementById('bestNum');
  var elMenu = document.getElementById('menu');
  var elPause = document.getElementById('pause');
  var elSettings = document.getElementById('settings');
  var elHud = document.getElementById('hud');
  var elBanner = document.getElementById('banner');
  var elBannerTitle = document.getElementById('bannerTitle');
  var elBannerSub = document.getElementById('bannerSub');
  var elMute = document.getElementById('muteBtn');

  var FLOOR_TAGS = [
    'система впускает', 'глубже в город', 'сигнал слабеет', 'охрана не спит',
    'вентиляция гудит', 'свет выключен', 'след ещё тёплый', 'никто не видел',
    'периметр открыт', 'только вперёд'
  ];

  var G = {
    mode: 'menu',
    floor: 1,
    seed: 1337,
    speed: BASE_SPEED,
    level: null,
    blocks: [],
    hazards: [],
    checkpoints: [],
    lastCheckpoint: 0,
    camX: 0,
    t: 0,
    worldT: 0,
    shake: 0,
    flash: 0,
    player: null,
    particles: [],
    trail: [],
    trailTimer: 0,
    distance: 0,
    deadT: 0,
    clearT: 0,
    stuckT: 0,
    lastX: 0,
    bestFloor: load('vw.bestFloor'),
    bestDist: load('vw.bestDist'),
    skyFar: null,
    skyMid: null,
    stars: [],
    rain: [],
    hints: [],
    settingsFrom: 'menu',
    nearT: 0,
    checkpointFlash: 0
  };

  var raw = { kUp: false, kDown: false, kBrake: false, padUp: false, padDown: false, padBrake: false };
  var keys = { up: false, down: false, brake: false };

  /* ---------------- canvas ---------------- */

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = window.innerWidth;
    var h = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    scale = Math.min(w / VW, h / VH);
    ox = (w - VW * scale) / 2;
    oy = (h - VH * scale) / 2;
  }

  /* ---------------- sky art ---------------- */

  function makeSkyline(seed, opts) {
    var c = document.createElement('canvas');
    c.width = 2000;
    c.height = VH;
    var g = c.getContext('2d');
    var r = LevelGen.mulberry32(seed);
    var x = -120;

    while (x < 1940) {
      var w = 40 + r() * 130;
      var h = opts.minH + r() * (opts.maxH - opts.minH);
      var top = opts.baseY - h;

      g.fillStyle = opts.fill;
      g.fillRect(x, top, w, h);

      if (opts.rim) {
        g.strokeStyle = opts.rim;
        g.lineWidth = 1.4;
        g.shadowColor = opts.rim;
        g.shadowBlur = opts.rimBlur || 10;
        g.beginPath();
        g.moveTo(x, top);
        g.lineTo(x + w, top);
        g.stroke();
        if (r() < 0.75) {
          g.beginPath();
          g.moveTo(x, top + 2);
          g.lineTo(x, top + Math.min(30, h * 0.5));
          g.stroke();
        }
        if (r() < 0.3) {
          g.beginPath();
          g.moveTo(x + w * 0.5, top);
          g.lineTo(x + w * 0.5, top - 16 - r() * 34);
          g.stroke();
        }
        g.shadowBlur = 0;
      }

      if (opts.windows) {
        g.fillStyle = opts.windows;
        var cols = Math.max(1, Math.floor(w / 20));
        var rows = Math.max(1, Math.floor(h / 28));
        for (var ci = 0; ci < cols; ci++) {
          for (var ri = 0; ri < rows; ri++) {
            if (r() < 0.2) {
              var wx = x + 10 + ci * 20;
              var wy = top + 16 + ri * 28;
              if (wx < x + w - 8 && wy < top + h - 12) g.fillRect(wx, wy, 4, 6);
            }
          }
        }
      }
      x += w + 14 + r() * 54;
    }
    return c;
  }

  function initArt() {
    G.skyFar = makeSkyline(4242, {
      fill: '#191128',
      rim: 'rgba(150,100,255,0.26)',
      rimBlur: 9,
      baseY: GY + 30,
      minH: 120,
      maxH: 400
    });
    G.skyMid = makeSkyline(991, {
      fill: '#110b21',
      rim: 'rgba(180,120,255,0.38)',
      rimBlur: 12,
      windows: 'rgba(190,130,255,0.38)',
      baseY: GY + 12,
      minH: 80,
      maxH: 300
    });

    var r = LevelGen.mulberry32(777);
    G.stars = [];
    for (var i = 0; i < 70; i++) {
      G.stars.push({ x: r() * VW, y: r() * 380, s: 0.4 + r() * 1.4, p: r() * 6.28 });
    }
    G.rain = [];
    for (var j = 0; j < 70; j++) {
      G.rain.push({ x: r() * VW, y: r() * VH, v: 380 + r() * 520, l: 8 + r() * 18 });
    }
  }

  /* ---------------- particles ---------------- */

  function spawnBurst(x, y, n, color, spd) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = (0.25 + Math.random()) * spd;
      G.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - spd * 0.25,
        life: 0.35 + Math.random() * 0.5,
        max: 0.85,
        size: 1.2 + Math.random() * 2.6,
        color: color,
        grav: 620
      });
    }
    if (G.particles.length > 320) G.particles.splice(0, G.particles.length - 320);
  }

  function spawnRing(x, y, color) {
    for (var i = 0; i < 16; i++) {
      var a = (i / 16) * Math.PI * 2;
      G.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * 210,
        vy: Math.sin(a) * 90 - 30,
        life: 0.55, max: 0.55, size: 2.4, color: color, grav: 0
      });
    }
  }

  function updateParticles(dt) {
    for (var i = G.particles.length - 1; i >= 0; i--) {
      var p = G.particles[i];
      p.life -= dt;
      if (p.life <= 0) { G.particles.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  /* ---------------- level / player ---------------- */

  function resetPlayer(sx) {
    G.player = {
      x: sx, y: GY, vy: 0, onGround: true, sliding: false, phase: 0,
      state: 'run', mantle: null, mantleCd: 0, coyote: 0.1,
      jumpBuf: 0, air: false, stepT: 0
    };
    G.camX = sx - VW * 0.33;
    G.stuckT = 0;
    G.lastX = sx;
    G.trail.length = 0;
    G.trailTimer = 0;
    G.worldT = 0;
  }

  function startFloor(n, silent) {
    G.floor = n;
    G.speed = Math.min(MAX_SPEED, BASE_SPEED + (n - 1) * 16);
    G.level = LevelGen.buildFloor(n, G.seed);
    G.blocks = G.level.blocks;
    G.hazards = G.level.hazards;
    G.checkpoints = G.level.checkpoints || [];
    for (var i = 0; i < G.checkpoints.length; i++) G.checkpoints[i].used = false;
    G.lastCheckpoint = G.level.startX;

    G.hints = [];
    for (var hi = 0; hi < G.blocks.length; hi++) {
      var hb = G.blocks[hi];
      if (hb.kind !== 'block') continue;
      if (hb.w < 70 && hb.h > 120) G.hints.push({ x: hb.x - 90, y: GY - 92, t: 'up' });
      else if (hb.y < GY - 120 && hb.h > 150 && hb.w > 120) G.hints.push({ x: hb.x - 86, y: GY - 92, t: 'down' });
    }

    resetPlayer(G.level.startX);
    G.mode = 'playing';
    audio.setIntensity(Math.min(3, n - 1));
    audio.floorStart();
    G.shake = 9;
    G.flash = 0.55;
    if (!silent) {
      showBanner('ЭТАЖ ' + pad2(n), FLOOR_TAGS[(n - 1) % FLOOR_TAGS.length]);
    }
    updateHud();
  }

  function respawn() {
    resetPlayer(G.lastCheckpoint);
    G.mode = 'playing';
    G.deadT = 0;
    G.stuckT = 0;
    G.flash = 0.25;
    showBanner('ЕЩЁ РАЗ', G.lastCheckpoint > G.level.startX ? 'с контрольной точки' : 'этаж ' + pad2(G.floor));
  }

  function die() {
    if (G.mode !== 'playing') return;
    G.mode = 'dead';
    G.deadT = 0.95;
    G.shake = 20;
    G.flash = 1;
    spawnBurst(G.player.x, G.player.y - 32, 36, '#ff3ea5', 340);
    spawnBurst(G.player.x, G.player.y - 32, 22, '#b46bff', 260);
    audio.sfx('death');
  }

  function clearFloor() {
    G.mode = 'clear';
    G.clearT = 1.3;
    G.bestFloor = Math.max(G.bestFloor, G.floor);
    store('vw.bestFloor', G.bestFloor);
    var d = Math.floor(G.distance);
    if (d > G.bestDist) { G.bestDist = d; store('vw.bestDist', d); }
    showBanner('ЭТАЖ ' + pad2(G.floor) + ' ПРОЙДЕН', 'глубже');
    spawnBurst(G.player.x, G.player.y - 40, 30, '#c9a0ff', 300);
    spawnRing(G.player.x, G.player.y - 30, '#c9a0ff');
    audio.sfx('floor');
    G.shake = 12;
  }

  function updateHud() {
    elFloor.textContent = pad2(G.floor);
    elDist.textContent = Math.floor(G.distance);
    elBest.textContent = G.bestFloor ? pad2(G.bestFloor) : '—';
  }

  /* ---------------- collision ---------------- */

  function collideX(p) {
    var h = p.sliding ? SLIDE_H : STAND_H;
    var top = p.y - h;
    for (var i = 0; i < G.blocks.length; i++) {
      var b = G.blocks[i];
      if (b.x > p.x + HW + 120) continue;
      if (b.x + b.w < p.x - HW - 120) continue;
      if (top < b.y + b.h - 0.5 && p.y > b.y + 0.5) {
        if (p.x + HW > b.x && p.x - HW < b.x + b.w) {
          if (p.x < b.x + b.w * 0.5) p.x = b.x - HW - 0.01;
          else p.x = b.x + b.w + HW + 0.01;
        }
      }
    }
  }

  function collideY(p) {
    var h = p.sliding ? SLIDE_H : STAND_H;
    var top = p.y - h;
    for (var i = 0; i < G.blocks.length; i++) {
      var b = G.blocks[i];
      if (b.x > p.x + HW + 120) continue;
      if (b.x + b.w < p.x - HW - 120) continue;
      if (p.x + HW <= b.x + 0.2 || p.x - HW >= b.x + b.w - 0.2) continue;
      if (top < b.y + b.h && p.y > b.y) {
        if (p.vy >= 0 && top < b.y && p.y >= b.y) {
          p.y = b.y;
          p.vy = 0;
          p.onGround = true;
        } else if (p.vy < 0 && top < b.y + b.h && top > b.y) {
          p.y = b.y + b.h + h;
          p.vy = 0;
        }
      }
    }
  }

  function canStand(p) {
    var top = p.y - STAND_H;
    for (var i = 0; i < G.blocks.length; i++) {
      var b = G.blocks[i];
      if (p.x + HW <= b.x + 0.5 || p.x - HW >= b.x + b.w - 0.5) continue;
      if (top < b.y + b.h - 0.5 && p.y > b.y + 0.5) return false;
    }
    return true;
  }

  function tryMantle(p) {
    var best = null, bestDx = 1e9;
    for (var i = 0; i < G.blocks.length; i++) {
      var b = G.blocks[i];
      if (b.h < 20) continue;
      var dx = b.x - (p.x + HW);
      if (dx < -12 || dx > 32) continue;
      var dy = p.y - b.y;
      if (dy < -8 || dy > MANTLE_REACH) continue;
      if (p.y - STAND_H > b.y - 4) continue;
      if (dx < bestDx) { bestDx = dx; best = b; }
    }
    if (!best) return;
    p.state = 'mantle';
    p.sliding = false;
    p.air = true;
    p.mantle = {
      t: 0, dur: 0.17,
      sx: p.x, sy: p.y,
      tx: best.x + HW + 10, ty: best.y
    };
    p.vy = 0;
    p.onGround = false;
    spawnBurst(best.x, best.y, 10, '#c9a0ff', 130);
    audio.sfx('mantle');
  }

  /* ---------------- player update ---------------- */

  function updatePlayer(dt) {
    var p = G.player;
    if (!p) return;

    if (p.state === 'mantle') {
      var m = p.mantle;
      m.t += dt;
      var e = clamp(m.t / m.dur, 0, 1);
      var ee = easeOut(e);
      p.x = lerp(m.sx, m.tx, ee);
      p.y = lerp(m.sy, m.ty, ee) - Math.sin(Math.PI * ee) * 16;
      if (e >= 1) {
        p.x = m.tx;
        p.y = m.ty;
        p.state = 'run';
        p.onGround = true;
        p.vy = 0;
        p.mantleCd = 0.16;
        p.air = false;
      }
      G.distance += G.speed * dt / 10;
      return;
    }

    if (p.mantleCd > 0) p.mantleCd -= dt;

    var mul = keys.brake ? BRAKE_MUL : 1;
    if (p.sliding) mul *= 1.16;
    var spd = G.speed * mul;
    G.distance += spd * dt / 10;

    if (p.jumpBuf > 0) p.jumpBuf -= dt;

    if (p.jumpBuf > 0 && (p.onGround || p.coyote > 0)) {
      p.vy = -JUMP;
      p.onGround = false;
      p.coyote = 0;
      p.jumpBuf = 0;
      p.sliding = false;
      spawnBurst(p.x, p.y - 4, 9, '#a765ff', 120);
      audio.sfx('jump');
    }

    if (keys.down && p.onGround && !p.sliding) {
      p.sliding = true;
      audio.sfx('slide');
      spawnBurst(p.x - 12, p.y - 2, 7, '#8a4fff', 80);
    } else if (!keys.down && p.sliding && canStand(p)) {
      p.sliding = false;
    }

    var wasGround = p.onGround;
    p.vy += GRAV * dt;
    if (p.vy > 2600) p.vy = 2600;
    p.onGround = false;

    p.x += spd * dt;
    collideX(p);

    p.y += p.vy * dt;
    var landVy = p.vy;
    collideY(p);

    if (p.onGround) {
      p.coyote = 0.12;
      if (!wasGround && landVy > 380) {
        spawnBurst(p.x, p.y, 12, '#b46bff', 130);
        audio.sfx('land');
        G.shake = Math.min(9, landVy / 110);
      }
      p.stepT += dt;
      if (p.stepT > 0.13) {
        p.stepT = 0;
        spawnBurst(p.x - 10, p.y - 1, 2, '#7a4fd0', 34);
      }
      if (keys.brake && Math.random() < 0.5) {
        spawnBurst(p.x - 14, p.y - 2, 1, '#c9a0ff', 60);
      }
    } else if (p.coyote > 0) {
      p.coyote -= dt;
    }

    p.air = !p.onGround;
    p.phase += dt * (p.onGround ? spd / 26 : 5.6);

    if (keys.up && !p.onGround && p.vy > -280 && p.mantleCd <= 0) {
      tryMantle(p);
    }
  }

  function updateCheckpoints() {
    var p = G.player;
    for (var i = 0; i < G.checkpoints.length; i++) {
      var c = G.checkpoints[i];
      if (!c.used && p.x > c.x) {
        c.used = true;
        G.lastCheckpoint = c.x;
        G.checkpointFlash = 0.5;
        audio.sfx('checkpoint');
        spawnRing(c.x, GY - 8, '#b46bff');
      }
    }
  }

  /* ---------------- hazards ---------------- */

  function pulsePhase(h) {
    return ((G.worldT + h.phase) % h.period) / h.period;
  }
  function pulseOn(h) {
    return pulsePhase(h) < h.duty;
  }
  function pistonExt(h) {
    var p = pulsePhase(h);
    if (p < 0.30) return 0;
    if (p < 0.36) return (p - 0.30) / 0.06;
    if (p < 0.52) return 1;
    if (p < 0.66) return 1 - (p - 0.52) / 0.14;
    return 0;
  }
  function spikesExt(h) {
    var p = pulsePhase(h);
    if (p < h.duty * 0.55) return 1;
    if (p < h.duty * 0.7) return 1 - (p - h.duty * 0.55) / (h.duty * 0.15);
    if (p < 0.88) return 0;
    return (p - 0.88) / 0.12;
  }
  function sawPos(h) {
    if (!h.rail) return { x: h.x, y: h.y };
    var mid = (h.rail.x0 + h.rail.x1) / 2;
    var half = (h.rail.x1 - h.rail.x0) / 2;
    var t = Math.sin((G.worldT / h.rail.period) * Math.PI * 2 + h.phase);
    return { x: mid + t * half, y: h.y };
  }
  function pendPos(h) {
    var a = h.amp * Math.sin((G.worldT / h.period) * Math.PI * 2 + h.phase);
    return { x: h.x + Math.sin(a) * h.len, y: h.y + Math.cos(a) * h.len, a: a };
  }

  function playerRect() {
    var p = G.player;
    var h = p.sliding ? SLIDE_H : STAND_H;
    return { x: p.x - HW, y: p.y - h, w: HW * 2, h: h };
  }

  function circleHit(cx, cy, r, pr) {
    var nx = clamp(cx, pr.x, pr.x + pr.w);
    var ny = clamp(cy, pr.y, pr.y + pr.h);
    var dx = cx - nx, dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  function hazardHitA(h, pr) {
    if (h.type === 'laser') {
      return pr.x < h.x + h.w && pr.x + pr.w > h.x && pr.y < h.y + h.h && pr.y + pr.h > h.y;
    }
    if (h.type === 'pulse') {
      if (!pulseOn(h)) return false;
      return pr.x < h.x + h.w && pr.x + pr.w > h.x && pr.y < h.y + h.h && pr.y + pr.h > h.y;
    }
    if (h.type === 'piston') {
      var ext = pistonExt(h);
      if (ext <= 0.02) return false;
      var top = h.y + h.travel * ext;
      return pr.x < h.x + h.w && pr.x + pr.w > h.x && pr.y < top + h.h && pr.y + pr.h > top;
    }
    if (h.type === 'spikes') {
      var se = spikesExt(h);
      if (se <= 0.15) return false;
      var sh = h.h * se;
      return pr.x < h.x + h.w && pr.x + pr.w > h.x && pr.y + pr.h > GY - sh && pr.y < GY;
    }
    if (h.type === 'saw') {
      var sp = sawPos(h);
      return circleHit(sp.x, sp.y, h.r * 0.85, pr);
    }
    if (h.type === 'drone') {
      var yy = h.y + Math.sin(G.worldT * 2.2 + h.phase) * 12;
      return circleHit(h.x, yy, h.r, pr);
    }
    if (h.type === 'pend') {
      var pp = pendPos(h);
      return circleHit(pp.x, pp.y, h.r, pr);
    }
    return false;
  }

  function hitHazard() {
    var p = G.player;
    var h = p.sliding ? SLIDE_H : STAND_H;
    var pr = {
      x: p.x - HW + 6, y: p.y - h + 6,
      w: HW * 2 - 12, h: h - 8
    };
    for (var i = 0; i < G.hazards.length; i++) {
      var hz = G.hazards[i];
      if (hz.x < p.x - 300 || hz.x > p.x + 300) {
        if (hz.type !== 'pend') continue;
      }
      if (hazardHitA(hz, pr)) return true;
    }
    return false;
  }

  function updateNearMiss(dt) {
    if (G.nearT > 0) { G.nearT -= dt; return; }
    var pr = playerRect();
    for (var i = 0; i < G.hazards.length; i++) {
      var h = G.hazards[i];
      if (Math.abs(h.x - G.player.x) > 220) continue;
      var near = false;
      if (h.type === 'saw') {
        var sp = sawPos(h);
        near = circleHit(sp.x, sp.y, h.r + 20, pr) && !circleHit(sp.x, sp.y, h.r * 0.85, pr);
      } else if (h.type === 'drone') {
        var yy = h.y + Math.sin(G.worldT * 2.2 + h.phase) * 12;
        near = circleHit(h.x, yy, h.r + 20, pr) && !circleHit(h.x, yy, h.r, pr);
      } else if (h.type === 'pend') {
        var pp = pendPos(h);
        near = circleHit(pp.x, pp.y, h.r + 22, pr) && !circleHit(pp.x, pp.y, h.r, pr);
      } else if (h.type === 'piston') {
        var ext = pistonExt(h);
        var top = h.y + h.travel * ext;
        near = ext > 0.7 && pr.x < h.x + h.w + 26 && pr.x + pr.w > h.x - 26 &&
          Math.abs((pr.y + pr.h) - (top + h.h)) < 34;
      } else if (h.type === 'spikes') {
        near = spikesExt(h) > 0.5 && Math.abs(h.x + h.w / 2 - G.player.x) < 120;
      }
      if (near) {
        G.nearT = 0.5;
        audio.sfx('nearmiss');
        spawnBurst(G.player.x + 10, G.player.y - 40, 5, '#e0b3ff', 120);
        break;
      }
    }
  }

  /* ---------------- trail / camera ---------------- */

  function updateTrail(dt) {
    var p = G.player;
    if (!p) return;
    G.trailTimer += dt;
    if (G.trailTimer > 0.05) {
      G.trailTimer = 0;
      G.trail.push({ x: p.x, y: p.y, phase: p.phase, air: p.air, crouch: p.sliding });
      if (G.trail.length > 7) G.trail.shift();
    }
  }

  function updateCamera(dt) {
    var p = G.player;
    var target = p.x - VW * 0.33 + (G.speed - BASE_SPEED) * 0.06;
    G.camX += (target - G.camX) * Math.min(1, dt * 9);
  }

  /* ---------------- game update ---------------- */

  function update(dt) {
    G.t += dt;
    G.shake *= Math.pow(0.02, dt);
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.6);
    if (G.checkpointFlash > 0) G.checkpointFlash = Math.max(0, G.checkpointFlash - dt * 2);
    updateParticles(dt);

    if (G.mode === 'menu') {
      G.camX += dt * 170;
      return;
    }
    if (G.mode === 'paused') return;

    if (G.mode === 'dead') {
      G.deadT -= dt;
      if (G.deadT <= 0) respawn();
      return;
    }

    G.worldT += dt;

    if (G.mode === 'clear') {
      G.clearT -= dt;
      updatePlayer(dt);
      updateTrail(dt);
      updateCamera(dt);
      if (G.clearT <= 0) startFloor(G.floor + 1);
      return;
    }

    if (G.mode !== 'playing') return;

    updatePlayer(dt);
    updateTrail(dt);
    updateCamera(dt);
    updateCheckpoints();
    updateNearMiss(dt);

    for (var i = 0; i < G.hazards.length; i++) {
      var h = G.hazards[i];
      if (h.type === 'piston') {
        if (Math.abs(h.x - G.player.x) < 600) {
          var ext = pistonExt(h);
          if (ext > 0.95 && !h._wasDown) {
            G.shake = Math.max(G.shake, 10);
            audio.sfx('slam');
            spawnBurst(h.x + h.w / 2, GY - 10, 12, '#b46bff', 150);
          }
          h._wasDown = ext > 0.95;
        }
      }
    }

    if (hitHazard()) { die(); return; }
    if (G.player.y > VH + 180) { die(); return; }

    if (G.player.x > G.level.endX) {
      clearFloor();
      return;
    }

    if (G.player.x <= G.lastX + 0.5) {
      G.stuckT += dt;
      if (G.stuckT > 3.4) die();
    } else {
      G.stuckT = 0;
      G.lastX = G.player.x;
    }

    updateHud();
  }

  /* ---------------- drawing ---------------- */

  function drawSky(cam) {
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#0a0616');
    g.addColorStop(0.45, '#0d081c');
    g.addColorStop(0.78, '#1a0f2f');
    g.addColorStop(1, '#0c0718');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);

    var rx = 940 - (cam * 0.02) % 260;
    var rg = ctx.createRadialGradient(rx, 190, 10, rx, 190, 330);
    rg.addColorStop(0, 'rgba(170,80,255,0.22)');
    rg.addColorStop(0.45, 'rgba(120,50,220,0.09)');
    rg.addColorStop(1, 'rgba(80,20,160,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(rx - 340, -30, 680, 620);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < G.stars.length; i++) {
      var s = G.stars[i];
      var tw = 0.35 + Math.abs(Math.sin(G.t * 1.4 + s.p)) * 0.65;
      ctx.fillStyle = 'rgba(200,160,255,' + (0.34 * tw) + ')';
      ctx.fillRect(s.x - cam * 0.01, s.y, s.s, s.s);
    }
    ctx.restore();

    var fg = ctx.createLinearGradient(0, GY - 220, 0, GY + 40);
    fg.addColorStop(0, 'rgba(120,60,220,0)');
    fg.addColorStop(1, 'rgba(120,60,220,0.13)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, GY - 220, VW, 260);
  }

  function drawSkyline(cam) {
    if (!G.skyFar) return;

    var offFar = -(cam * 0.1) % 2000;
    ctx.globalAlpha = 0.7;
    ctx.drawImage(G.skyFar, offFar, 0);
    ctx.drawImage(G.skyFar, offFar + 2000, 0);

    var offMid = -(cam * 0.32) % 2000;
    ctx.globalAlpha = 1;
    ctx.drawImage(G.skyMid, offMid, 0);
    ctx.drawImage(G.skyMid, offMid + 2000, 0);

    ctx.strokeStyle = 'rgba(140,90,220,0.18)';
    ctx.lineWidth = 1.4;
    for (var i = 0; i < 3; i++) {
      var y = 210 + i * 74;
      var o = -(cam * 0.45) % 2000;
      for (var k = 0; k < 2; k++) {
        ctx.beginPath();
        ctx.moveTo(o + k * 2000, y);
        ctx.bezierCurveTo(o + k * 2000 + 500, y + 46, o + k * 2000 + 1100, y - 34, o + k * 2000 + 2000, y + 6);
        ctx.stroke();
      }
    }
  }

  function drawBlocks() {
    var l = G.camX - 80, r = G.camX + VW + 80;
    for (var i = 0; i < G.blocks.length; i++) {
      var b = G.blocks[i];
      if (b.x > r || b.x + b.w < l) continue;

      var x = b.x, y = b.y, w = b.w, h = b.h;

      var fg = ctx.createLinearGradient(0, y, 0, y + Math.min(h, 260));
      fg.addColorStop(0, 'rgba(120,60,210,0.18)');
      fg.addColorStop(0.25, 'rgba(30,14,52,0.06)');
      fg.addColorStop(1, 'rgba(6,4,12,0)');
      ctx.fillStyle = '#05030a';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = fg;
      ctx.fillRect(x, y, w, Math.min(h, 260));

      ctx.strokeStyle = 'rgba(150,90,255,0.34)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      ctx.save();
      ctx.strokeStyle = b.kind === 'plat' ? 'rgba(205,150,255,1)' : 'rgba(178,110,255,0.95)';
      ctx.lineWidth = b.kind === 'plat' ? 2.4 : 2;
      ctx.shadowColor = '#b46bff';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.stroke();
      if (b.kind === 'plat') {
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.lineTo(x + w, y + h);
        ctx.stroke();
      }
      ctx.restore();

      if (b.kind === 'ground' || b.h > 60) {
        ctx.strokeStyle = 'rgba(150,90,255,0.07)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var gx = Math.ceil(x / 64) * 64; gx < x + w; gx += 64) {
          ctx.moveTo(gx + 0.5, y + 6);
          ctx.lineTo(gx + 0.5, Math.min(y + h, VH + 40));
        }
        ctx.stroke();
      }
    }
  }

  function drawHints() {
    if (G.floor > 6) return;
    for (var i = 0; i < G.hints.length; i++) {
      var h = G.hints[i];
      if (h.x < G.camX - 100 || h.x > G.camX + VW + 100) continue;
      var a = 0.3 + Math.abs(Math.sin(G.t * 2.2 + h.x * 0.01)) * 0.35;
      var up = h.t === 'up';
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.strokeStyle = 'rgba(215,175,255,' + a + ')';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#b46bff';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      if (up) {
        ctx.moveTo(-9, 5);
        ctx.lineTo(0, -5);
        ctx.lineTo(9, 5);
      } else {
        ctx.moveTo(-9, -5);
        ctx.lineTo(0, 5);
        ctx.lineTo(9, -5);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawCheckpoints() {
    for (var i = 0; i < G.checkpoints.length; i++) {
      var c = G.checkpoints[i];
      if (c.x < G.camX - 60 || c.x > G.camX + VW + 60) continue;
      var a = c.used ? 0.85 : 0.28;
      var pulse = 0.6 + Math.abs(Math.sin(G.t * 2 + i)) * 0.4;
      ctx.save();
      ctx.translate(c.x, GY - 26);
      ctx.strokeStyle = c.used ? 'rgba(210,170,255,' + a + ')' : 'rgba(150,100,255,' + a + ')';
      ctx.fillStyle = c.used ? 'rgba(210,170,255,' + (a * 0.25) + ')' : 'rgba(150,100,255,0.06)';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#b46bff';
      ctx.shadowBlur = c.used ? 16 * pulse : 6;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 16);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawLaser(h) {
    var x = h.x;
    var fl = 0.78 + Math.sin(G.t * 22 + h.x * 0.1) * 0.14;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
    g.addColorStop(0, 'rgba(255,62,165,0)');
    g.addColorStop(0.5, 'rgba(255,62,165,' + (0.42 * fl) + ')');
    g.addColorStop(1, 'rgba(255,62,165,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 16, h.y, 32, h.h);

    ctx.fillStyle = 'rgba(255,205,240,' + (0.92 * fl) + ')';
    ctx.fillRect(x + h.w / 2 - 1.5, h.y, 3, h.h);
    ctx.restore();

    ctx.fillStyle = '#0d0718';
    ctx.fillRect(x - 9, h.y - 12, h.w + 18, 13);
    ctx.fillRect(x - 9, h.y + h.h - 1, h.w + 18, 13);

    ctx.save();
    ctx.strokeStyle = 'rgba(255,62,165,0.9)';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = '#ff3ea5';
    ctx.shadowBlur = 12;
    ctx.strokeRect(x - 9, h.y - 12, h.w + 18, 13);
    ctx.strokeRect(x - 9, h.y + h.h - 1, h.w + 18, 13);
    ctx.restore();
  }

  function drawPulse(h) {
    var on = pulseOn(h);
    var t = pulsePhase(h);
    var warn = t > h.duty - 0.12 && t < h.duty;

    ctx.fillStyle = '#0d0718';
    ctx.fillRect(h.x - 10, h.y - 12, h.w + 20, 13);
    ctx.fillRect(h.x - 10, h.y + h.h - 1, h.w + 20, 13);

    ctx.save();
    if (on) {
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createLinearGradient(h.x - 20, 0, h.x + 20, 0);
      g.addColorStop(0, 'rgba(255,62,165,0)');
      g.addColorStop(0.5, 'rgba(255,62,165,0.55)');
      g.addColorStop(1, 'rgba(255,62,165,0)');
      ctx.fillStyle = g;
      ctx.fillRect(h.x - 20, h.y, 40, h.h);
      ctx.fillStyle = 'rgba(255,225,245,0.95)';
      ctx.fillRect(h.x + h.w / 2 - 2, h.y, 4, h.h);
    } else {
      ctx.strokeStyle = warn ? 'rgba(255,120,200,0.75)' : 'rgba(180,90,255,0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 10]);
      ctx.beginPath();
      ctx.moveTo(h.x + h.w / 2, h.y);
      ctx.lineTo(h.x + h.w / 2, h.y + h.h);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = on ? 'rgba(255,62,165,1)' : 'rgba(150,90,220,0.7)';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = '#ff3ea5';
    ctx.shadowBlur = on ? 16 : 4;
    ctx.strokeRect(h.x - 10, h.y - 12, h.w + 20, 13);
    ctx.strokeRect(h.x - 10, h.y + h.h - 1, h.w + 20, 13);
    ctx.restore();
  }

  function drawPiston(h) {
    var ext = pistonExt(h);
    var top = h.y + h.travel * ext;
    var cx = h.x + h.w / 2;
    var warn = pulsePhase(h) > 0.24 && pulsePhase(h) < 0.30;

    ctx.strokeStyle = 'rgba(140,90,220,0.35)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, top);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(190,130,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 5, 0);
    ctx.lineTo(cx - 5, top);
    ctx.moveTo(cx + 5, 0);
    ctx.lineTo(cx + 5, top);
    ctx.stroke();

    ctx.fillStyle = '#0a0612';
    ctx.fillRect(h.x, top, h.w, h.h);
    ctx.save();
    ctx.strokeStyle = warn ? 'rgba(255,120,200,1)' : 'rgba(190,130,255,0.85)';
    ctx.lineWidth = 2;
    ctx.shadowColor = warn ? '#ff3ea5' : '#b46bff';
    ctx.shadowBlur = warn ? 22 : 12;
    ctx.strokeRect(h.x + 1, top + 1, h.w - 2, h.h - 2);
    ctx.beginPath();
    ctx.moveTo(h.x + 4, top + h.h);
    ctx.lineTo(h.x + h.w - 4, top + h.h);
    ctx.stroke();
    ctx.restore();

    if (warn) {
      ctx.save();
      ctx.globalAlpha = 0.5 + Math.sin(G.t * 40) * 0.3;
      ctx.fillStyle = 'rgba(255,62,165,0.25)';
      ctx.fillRect(h.x - 6, top + h.h, h.w + 12, 6);
      ctx.restore();
    }
  }

  function drawSpikes(h) {
    var ext = spikesExt(h);
    var hh = h.h * Math.max(0.1, ext);
    var n = 6;
    var step = h.w / n;

    ctx.fillStyle = 'rgba(20,10,34,0.95)';
    ctx.fillRect(h.x - 4, GY - 8, h.w + 8, 10);
    ctx.strokeStyle = 'rgba(170,110,255,0.6)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(h.x - 4, GY - 8, h.w + 8, 10);

    ctx.save();
    ctx.fillStyle = '#0b0616';
    ctx.strokeStyle = ext > 0.5 ? 'rgba(255,90,190,0.95)' : 'rgba(180,120,255,0.6)';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = ext > 0.5 ? '#ff3ea5' : '#b46bff';
    ctx.shadowBlur = ext > 0.5 ? 18 : 8;
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var x0 = h.x + i * step;
      ctx.moveTo(x0, GY);
      ctx.lineTo(x0 + step * 0.5, GY - hh);
      ctx.lineTo(x0 + step, GY);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawSaw(h) {
    var sp = sawPos(h);
    var rot = G.t * 7 + h.phase;
    if (h.rail) {
      ctx.strokeStyle = 'rgba(150,90,255,0.3)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(h.rail.x0, h.y - h.r - 16);
      ctx.lineTo(h.rail.x1, h.y - h.r - 16);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(170,110,255,0.6)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(h.rail.x0, h.y - h.r - 12);
      ctx.lineTo(h.rail.x0, h.y - h.r - 20);
      ctx.moveTo(h.rail.x1, h.y - h.r - 12);
      ctx.lineTo(h.rail.x1, h.y - h.r - 20);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(150,90,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sp.x, h.y - h.r - 14);
      ctx.lineTo(sp.x, sp.y - h.r);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(rot);
    ctx.beginPath();
    var n = 12;
    for (var i = 0; i < n; i++) {
      var a0 = (i / n) * Math.PI * 2;
      var a1 = ((i + 0.5) / n) * Math.PI * 2;
      ctx.lineTo(Math.cos(a0) * h.r, Math.sin(a0) * h.r);
      ctx.lineTo(Math.cos(a1) * h.r * 0.72, Math.sin(a1) * h.r * 0.72);
    }
    ctx.closePath();
    ctx.fillStyle = '#0a0612';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,62,165,0.85)';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = '#ff3ea5';
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, h.r * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(180,90,255,0.9)';
    ctx.fill();
    ctx.restore();
  }

  function drawDrone(h) {
    var yy = h.y + Math.sin(G.worldT * 2.2 + h.phase) * 12;
    var xx = h.x + Math.sin(G.worldT * 1.3 + h.phase) * 8;
    ctx.save();
    ctx.translate(xx, yy);

    ctx.beginPath();
    ctx.arc(0, 0, h.r + 12, 0, Math.PI * 2);
    var g = ctx.createRadialGradient(0, 0, 2, 0, 0, h.r + 12);
    g.addColorStop(0, 'rgba(180,90,255,0.28)');
    g.addColorStop(1, 'rgba(180,90,255,0)');
    ctx.fillStyle = g;
    ctx.fill();

    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      var px = Math.cos(a) * h.r, py = Math.sin(a) * h.r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#0a0612';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,62,165,0.9)';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = '#ff3ea5';
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 3, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe0f2';
    ctx.shadowColor = '#ff3ea5';
    ctx.shadowBlur = 12;
    ctx.fill();

    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = 'rgba(200,150,255,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-h.r - 6, -h.r * 0.7);
    ctx.lineTo(h.r + 6, -h.r * 0.7);
    ctx.stroke();
    ctx.restore();
  }

  function drawPend(h) {
    var pp = pendPos(h);

    ctx.strokeStyle = 'rgba(160,100,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(h.x, h.y);
    ctx.lineTo(pp.x, pp.y);
    ctx.stroke();

    ctx.fillStyle = '#0a0612';
    ctx.strokeStyle = 'rgba(190,130,255,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(G.t * 6 + h.phase);
    ctx.beginPath();
    var n = 12;
    for (var i = 0; i < n; i++) {
      var a0 = (i / n) * Math.PI * 2;
      var a1 = ((i + 0.5) / n) * Math.PI * 2;
      ctx.lineTo(Math.cos(a0) * h.r, Math.sin(a0) * h.r);
      ctx.lineTo(Math.cos(a1) * h.r * 0.7, Math.sin(a1) * h.r * 0.7);
    }
    ctx.closePath();
    ctx.fillStyle = '#0a0612';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,62,165,0.9)';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = '#ff3ea5';
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, h.r * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(190,100,255,0.9)';
    ctx.fill();
    ctx.restore();
  }

  function drawHazards() {
    var l = G.camX - 140, r = G.camX + VW + 140;
    for (var i = 0; i < G.hazards.length; i++) {
      var h = G.hazards[i];
      if (h.x < l || h.x > r) continue;
      if (h.type === 'laser') drawLaser(h);
      else if (h.type === 'pulse') drawPulse(h);
      else if (h.type === 'piston') drawPiston(h);
      else if (h.type === 'spikes') drawSpikes(h);
      else if (h.type === 'saw') drawSaw(h);
      else if (h.type === 'drone') drawDrone(h);
      else if (h.type === 'pend') drawPend(h);
    }
  }

  function drawWolfShadow(p) {
    ctx.save();
    var g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 46);
    g.addColorStop(0, 'rgba(150,70,255,0.32)');
    g.addColorStop(1, 'rgba(150,70,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 2, 46, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTrail() {
    for (var i = 0; i < G.trail.length; i++) {
      var t = G.trail[i];
      var a = (i / G.trail.length) * 0.11;
      drawWolf(ctx, t.x, t.y, {
        phase: t.phase, air: t.air, crouch: t.crouch,
        ghost: true, alpha: a, scale: 1.08,
        ghostColor: 'rgba(150,70,255,1)'
      });
    }
  }

  function drawPlayer() {
    var p = G.player;
    if (!p) return;
    drawWolfShadow(p);
    drawWolf(ctx, p.x, p.y, {
      phase: p.phase,
      air: p.air || p.state === 'mantle',
      crouch: p.sliding,
      scale: 1.08
    });
  }

  function drawParticles() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < G.particles.length; i++) {
      var p = G.particles[i];
      var a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawForeground() {
    var g = ctx.createLinearGradient(0, VH - 150, 0, VH);
    g.addColorStop(0, 'rgba(3,2,8,0)');
    g.addColorStop(1, 'rgba(3,2,8,0.95)');
    ctx.fillStyle = g;
    ctx.fillRect(0, VH - 150, VW, 150);
  }

  function drawRain() {
    ctx.save();
    ctx.strokeStyle = 'rgba(180,140,255,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var i = 0; i < G.rain.length; i++) {
      var d = G.rain[i];
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 3, d.y + d.l);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawMenuScene() {
    var cam = G.camX;
    ctx.fillStyle = '#05030a';
    ctx.fillRect(cam - 40, GY, VW + 80, VH - GY);

    ctx.save();
    ctx.strokeStyle = 'rgba(178,110,255,0.95)';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#b46bff';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(cam - 40, GY);
    ctx.lineTo(cam + VW + 40, GY);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(150,90,255,0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var i = 0; i < 24; i++) {
      var gx = Math.floor(cam / 80) * 80 - i * 80;
      ctx.moveTo(gx, GY);
      ctx.lineTo(gx, VH);
    }
    ctx.stroke();

    var p = { x: cam + VW * 0.36, y: GY };
    drawWolfShadow(p);
    drawWolf(ctx, p.x, p.y, { phase: G.t * 9.5, air: false, scale: 1.08 });
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#04030a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    var s = scale * dpr;
    ctx.setTransform(s, 0, 0, s, ox * dpr, oy * dpr);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VW, VH);
    ctx.clip();

    var cam = G.camX;
    var shx = (Math.random() - 0.5) * G.shake;
    var shy = (Math.random() - 0.5) * G.shake;

    drawSky(cam);
    drawSkyline(cam);

    ctx.save();
    ctx.translate(-cam + shx, shy);

    if (G.mode === 'menu') {
      drawMenuScene();
    } else {
      drawBlocks();
      drawCheckpoints();
      drawHints();
      drawHazards();
      drawTrail();
      drawPlayer();
      drawParticles();
    }

    ctx.restore();

    drawRain();
    drawForeground();

    if (G.flash > 0) {
      ctx.fillStyle = 'rgba(255,62,165,' + (G.flash * 0.22) + ')';
      ctx.fillRect(0, 0, VW, VH);
    }

    ctx.restore();
  }

  /* ---------------- banner / screens ---------------- */

  function showBanner(title, sub) {
    elBannerTitle.textContent = title;
    elBannerSub.textContent = sub || '';
    elBanner.classList.remove('show');
    void elBanner.offsetWidth;
    elBanner.classList.add('show');
  }

  function startGame() {
    if (window.Pad) { Pad.cancelListen(); Pad.listening = null; Pad.renderUI(); }
    audio.init();
    audio.start();
    audio.setIntensity(0);
    audio.sfx('click');

    G.seed = (Math.random() * 99999) | 0;
    G.distance = 0;
    G.floor = 1;
    G.speed = BASE_SPEED;
    G.particles.length = 0;
    G.bestFloor = load('vw.bestFloor');
    G.bestDist = load('vw.bestDist');

    elMenu.classList.add('hidden');
    elPause.classList.add('hidden');
    elSettings.classList.add('hidden');
    elHud.classList.remove('hidden');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    elBanner.classList.remove('show');

    startFloor(1, false);
  }

  function togglePause(force) {
    if (G.mode === 'playing' || G.mode === 'clear') {
      if (force === false) return;
      G.mode = 'paused';
      elPause.classList.remove('hidden');
      if (audio.ctx) audio.musicGain.gain.setTargetAtTime(0.12, audio.ctx.currentTime, 0.1);
    } else if (G.mode === 'paused') {
      G.mode = 'playing';
      elPause.classList.add('hidden');
      elSettings.classList.add('hidden');
      if (audio.ctx) audio.musicGain.gain.setTargetAtTime(audio.muted ? 0 : 0.5, audio.ctx.currentTime, 0.2);
    }
  }

  function openSettings(from) {
    G.settingsFrom = from;
    if (G.mode === 'playing' || G.mode === 'clear') {
      G.mode = 'paused';
      if (audio.ctx) audio.musicGain.gain.setTargetAtTime(0.12, audio.ctx.currentTime, 0.1);
    }
    elPause.classList.add('hidden');
    elMenu.classList.add('hidden');
    elSettings.classList.remove('hidden');
    Pad.renderUI();
    updateFsBtn();
  }

  function closeSettings() {
    Pad.cancelListen();
    elSettings.classList.add('hidden');
    if (G.settingsFrom === 'pause') {
      elPause.classList.remove('hidden');
    } else {
      elMenu.classList.remove('hidden');
    }
  }

  /* ---------------- input ---------------- */

  function queueJump() {
    if (G.mode === 'playing' || G.mode === 'clear') {
      if (G.player) G.player.jumpBuf = 0.14;
    }
  }

  window.addEventListener('keydown', function (e) {
    var c = e.code;
    if (Pad.listening) {
      if (c === 'Escape') { Pad.cancelListen(); e.preventDefault(); }
      return;
    }
    if (c === 'ArrowUp' || c === 'KeyW' || c === 'Space') {
      e.preventDefault();
      if (G.mode === 'menu') { startGame(); return; }
      if (G.mode === 'paused') { togglePause(); return; }
      if (!raw.kUp) { raw.kUp = true; queueJump(); }
    } else if (c === 'ArrowDown' || c === 'KeyS') {
      e.preventDefault();
      raw.kDown = true;
    } else if (c === 'ArrowLeft' || c === 'KeyA') {
      e.preventDefault();
      raw.kBrake = true;
    } else if (c === 'ArrowRight' || c === 'KeyD') {
      e.preventDefault();
    } else if (c === 'Escape' || c === 'KeyP') {
      e.preventDefault();
      if (!elSettings.classList.contains('hidden')) { closeSettings(); return; }
      togglePause();
    } else if (c === 'KeyM') {
      toggleMute();
    } else if (c === 'KeyF') {
      e.preventDefault();
      toggleFullscreen();
    } else if (c === 'Enter' && G.mode === 'menu') {
      startGame();
    }
  });

  window.addEventListener('keyup', function (e) {
    var c = e.code;
    if (c === 'ArrowUp' || c === 'KeyW' || c === 'Space') raw.kUp = false;
    if (c === 'ArrowDown' || c === 'KeyS') raw.kDown = false;
    if (c === 'ArrowLeft' || c === 'KeyA') raw.kBrake = false;
  });

  function bindTouch() {
    var active = {};
    function refresh() {
      var up = false, down = false;
      for (var k in active) {
        if (active[k] === 'up') up = true;
        if (active[k] === 'down') down = true;
      }
      raw.padUp = up;
      raw.padDown = down;
      if (up) queueJump();
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (G.mode === 'menu' || e.pointerType === 'mouse') return;
      var side = e.clientX > window.innerWidth * 0.5 ? 'up' : 'down';
      active[e.pointerId] = side;
      refresh();
      e.preventDefault();
    }, { passive: false });

    canvas.addEventListener('pointerup', function (e) {
      delete active[e.pointerId];
      refresh();
    });
    canvas.addEventListener('pointercancel', function (e) {
      delete active[e.pointerId];
      refresh();
    });
  }

  function toggleMute() {
    var m = audio.toggleMute();
    elMute.classList.toggle('off', m);
  }

  function fsElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function updateFsBtn() {
    var b = document.getElementById('fsBtn');
    if (b) b.textContent = fsElement() ? 'ВЫЙТИ ИЗ ПОЛНОГО ЭКРАНА' : 'ПОЛНЫЙ ЭКРАН';
  }

  function toggleFullscreen() {
    var d = document;
    var el = d.documentElement;
    if (!fsElement()) {
      var req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
      if (req) {
        try {
          var p = req.call(el);
          if (p && p.catch) p.catch(function () {});
        } catch (e) {}
      }
    } else {
      var ex = d.exitFullscreen || d.webkitExitFullscreen || d.msExitFullscreen;
      if (ex) {
        try {
          var q = ex.call(d);
          if (q && q.catch) q.catch(function () {});
        } catch (e) {}
      }
    }
    setTimeout(updateFsBtn, 60);
  }

  /* ---------------- boot ---------------- */

  function boot() {
    resize();
    initArt();
    bindTouch();
    Pad.init();

    document.getElementById('startBtn').addEventListener('click', startGame);
    document.getElementById('resumeBtn').addEventListener('click', function () { togglePause(); });
    document.getElementById('restartBtn').addEventListener('click', function () {
      elPause.classList.add('hidden');
      startGame();
    });
    document.getElementById('controlsBtn').addEventListener('click', function () { openSettings('menu'); });
    document.getElementById('pauseControlsBtn').addEventListener('click', function () { openSettings('pause'); });
    document.getElementById('settingsBack').addEventListener('click', closeSettings);
    var fsb = document.getElementById('fsBtn');
    if (fsb) fsb.addEventListener('click', function (e) {
      e.preventDefault();
      toggleFullscreen();
    });
    document.addEventListener('fullscreenchange', updateFsBtn);
    document.addEventListener('webkitfullscreenchange', updateFsBtn);
    elMute.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleMute();
    });

    window.addEventListener('resize', resize);
    window.addEventListener('blur', function () { togglePause(false); });

    updateHud();

    var last = performance.now();
    var acc = 0;
    var STEP = 1 / 120;

    function frame(now) {
      var dt = (now - last) / 1000;
      last = now;
      if (dt > 0.1) dt = 0.1;

      var pin = Pad.poll();
      raw.padUp = pin.jumpHeld;
      raw.padDown = pin.slideHeld;
      raw.padBrake = pin.brakeHeld;
      if (pin.jumpPressed) queueJump();
      if (pin.pausePressed) {
        if (!elSettings.classList.contains('hidden')) closeSettings();
        else if (G.mode !== 'menu') togglePause();
      }

      keys.up = raw.kUp || raw.padUp;
      keys.down = raw.kDown || raw.padDown;
      keys.brake = raw.kBrake || raw.padBrake;

      acc += dt;
      var guard = 0;
      while (acc >= STEP && guard < 12) {
        update(STEP);
        acc -= STEP;
        guard++;
      }
      if (guard >= 12) acc = 0;

      for (var i = 0; i < G.rain.length; i++) {
        var d = G.rain[i];
        d.y += d.v * dt;
        d.x -= d.v * 0.12 * dt;
        if (d.y > VH + 30) { d.y = -30; d.x = Math.random() * VW + 100; }
      }

      render();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  boot();
})();
