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
  var elProg = document.getElementById('floorProg');
  var elArmor = document.getElementById('armorBar');
  var elMenu = document.getElementById('menu');
  var elPause = document.getElementById('pause');
  var elSettings = document.getElementById('settings');
  var elHud = document.getElementById('hud');
  var elBanner = document.getElementById('banner');
  var elBannerTitle = document.getElementById('bannerTitle');
  var elBannerSub = document.getElementById('bannerSub');
  var elMute = document.getElementById('muteBtn');

  var FLOOR_TAGS = [
    'сектор А-1 · вход в лабораторию', 'биоотсек', 'технический ярус', 'реакторный зал',
    'карантинная зона', 'архив образцов', 'криокамера', 'испытательный контур',
    'узел охлаждения', 'глубина · охрана спит'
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
    armor: 1,
    invuln: 0,
    bestFloor: load('vw.bestFloor'),
    bestDist: load('vw.bestDist'),
    labFar: null,
    labMid: null,
    dust: [],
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

  /* ---------------- laboratory art ---------------- */

  function makeLabFar(seed) {
    var c = document.createElement('canvas');
    c.width = 2000;
    c.height = VH;
    var g = c.getContext('2d');
    var r = LevelGen.mulberry32(seed);

    var wg = g.createLinearGradient(0, 0, 0, VH);
    wg.addColorStop(0, '#0b0819');
    wg.addColorStop(0.5, '#110c24');
    wg.addColorStop(1, '#07050f');
    g.fillStyle = wg;
    g.fillRect(0, 0, 2000, VH);

    /* wall panels */
    for (var x = 0; x < 2000; x += 100) {
      g.fillStyle = (Math.floor(x / 100) % 2) ? 'rgba(255,255,255,0.014)' : 'rgba(0,0,0,0.06)';
      g.fillRect(x, 0, 100, VH);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(x, 0, 2, VH);
      g.fillStyle = 'rgba(160,120,255,0.06)';
      g.fillRect(x + 2, 0, 1, VH);
      for (var y = 40; y < GY; y += 90) {
        g.fillStyle = 'rgba(170,140,255,0.10)';
        g.fillRect(x + 8, y, 3, 3);
        g.fillRect(x + 88, y, 3, 3);
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, 300, 2000, 3);
    g.fillRect(0, 120, 2000, 3);
    g.fillStyle = 'rgba(160,110,255,0.08)';
    g.fillRect(0, 303, 2000, 1);

    /* containment tanks with glowing liquid */
    var tx = 60;
    while (tx < 1880) {
      var tw = 64 + r() * 60;
      var th = 180 + r() * 140;
      var ty = 150 + r() * 30;
      var cyan = r() < 0.5;

      g.fillStyle = '#0c0918';
      g.fillRect(tx - 8, ty - 10, tw + 16, th + 34);
      g.strokeStyle = 'rgba(160,110,255,0.28)';
      g.lineWidth = 1.5;
      g.strokeRect(tx - 8, ty - 10, tw + 16, th + 34);

      var lg = g.createLinearGradient(0, ty, 0, ty + th);
      if (cyan) {
        lg.addColorStop(0, 'rgba(90,220,255,0.30)');
        lg.addColorStop(1, 'rgba(50,120,255,0.07)');
      } else {
        lg.addColorStop(0, 'rgba(190,110,255,0.30)');
        lg.addColorStop(1, 'rgba(110,50,220,0.07)');
      }
      g.fillStyle = lg;
      g.fillRect(tx, ty, tw, th);

      g.fillStyle = 'rgba(255,255,255,0.055)';
      g.fillRect(tx + 5, ty + 4, 5, th - 8);

      for (var b = 0; b < 7; b++) {
        g.fillStyle = cyan ? 'rgba(160,240,255,0.35)' : 'rgba(220,170,255,0.35)';
        g.beginPath();
        g.arc(tx + 10 + r() * (tw - 20), ty + 20 + r() * (th - 40), 1 + r() * 2.4, 0, 6.3);
        g.fill();
      }

      g.fillStyle = '#100b20';
      g.fillRect(tx - 10, ty - 18, tw + 20, 10);
      g.fillRect(tx - 12, ty + th + 6, tw + 24, 16);
      g.strokeStyle = 'rgba(180,130,255,0.32)';
      g.lineWidth = 1.2;
      g.strokeRect(tx - 10, ty - 18, tw + 20, 10);

      tx += tw + 110 + r() * 140;
    }

    /* monitors */
    for (var m = 0; m < 9; m++) {
      var mx = 80 + m * 215 + r() * 30;
      var my = 340 + r() * 18;
      g.fillStyle = '#0a0716';
      g.fillRect(mx, my, 92, 56);
      g.strokeStyle = 'rgba(140,110,255,0.35)';
      g.lineWidth = 1.2;
      g.strokeRect(mx, my, 92, 56);
      for (var bb = 0; bb < 8; bb++) {
        var bh = 6 + r() * 26;
        g.fillStyle = r() < 0.3 ? 'rgba(120,230,255,0.5)' : 'rgba(170,110,255,0.45)';
        g.fillRect(mx + 8 + bb * 10, my + 46 - bh, 6, bh);
      }
    }

    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(0, GY - 26, 2000, 26);
    return c;
  }

  function makeLabMid(seed) {
    var c = document.createElement('canvas');
    c.width = 2000;
    c.height = VH;
    var g = c.getContext('2d');
    var r = LevelGen.mulberry32(seed);

    /* top pipe bundle */
    g.fillStyle = '#0e0a1c';
    g.fillRect(0, 62, 2000, 24);
    g.fillStyle = 'rgba(160,110,255,0.22)';
    g.fillRect(0, 62, 2000, 2);
    g.fillStyle = 'rgba(90,220,255,0.10)';
    g.fillRect(0, 80, 2000, 3);
    for (var fx = 30; fx < 2000; fx += 120) {
      g.fillStyle = '#151029';
      g.fillRect(fx, 58, 10, 32);
      g.strokeStyle = 'rgba(170,120,255,0.3)';
      g.lineWidth = 1;
      g.strokeRect(fx, 58, 10, 32);
    }
    g.fillStyle = '#0c0918';
    g.fillRect(0, 96, 2000, 12);
    g.fillStyle = 'rgba(160,110,255,0.16)';
    g.fillRect(0, 96, 2000, 1.5);

    /* pillars */
    for (var px = 120; px < 2000; px += 430) {
      var shift = r() * 60;
      var x = (px + shift) % 2000;
      g.fillStyle = '#0c0919';
      g.fillRect(x, 0, 34, GY + 10);
      g.fillStyle = 'rgba(160,110,255,0.25)';
      g.fillRect(x, 0, 2, GY + 10);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(x + 30, 0, 4, GY + 10);
      /* hazard stripes */
      g.save();
      g.beginPath();
      g.rect(x + 2, 430, 28, 30);
      g.clip();
      g.fillStyle = 'rgba(255,170,60,0.22)';
      for (var sx = -40; sx < 60; sx += 14) {
        g.beginPath();
        g.moveTo(x + sx, 460);
        g.lineTo(x + sx + 8, 430);
        g.lineTo(x + sx + 15, 430);
        g.lineTo(x + sx + 7, 460);
        g.closePath();
        g.fill();
      }
      g.restore();
      /* small lamp */
      g.fillStyle = 'rgba(120,230,255,0.55)';
      g.fillRect(x + 13, 150, 8, 4);
      g.fillStyle = 'rgba(120,230,255,0.10)';
      g.fillRect(x + 11, 154, 12, 120);
    }

    /* consoles near the floor */
    for (var cx = 200; cx < 2000; cx += 460) {
      var x2 = (cx + r() * 90) % 2000;
      g.fillStyle = '#0b0817';
      g.fillRect(x2, GY - 58, 86, 60);
      g.beginPath();
      g.moveTo(x2, GY - 58);
      g.lineTo(x2 + 12, GY - 76);
      g.lineTo(x2 + 86, GY - 76);
      g.lineTo(x2 + 86, GY - 58);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(160,110,255,0.32)';
      g.lineWidth = 1.3;
      g.stroke();
      g.fillStyle = 'rgba(110,220,255,0.28)';
      g.fillRect(x2 + 14, GY - 72, 58, 4);
      g.fillStyle = 'rgba(170,110,255,0.4)';
      for (var k = 0; k < 4; k++) g.fillRect(x2 + 12 + k * 16, GY - 48, 8, 8);
      g.fillRect(x2 + 12, GY - 34, 60, 4);
    }

    /* hanging cables */
    g.strokeStyle = 'rgba(20,14,36,0.9)';
    g.lineWidth = 2;
    for (var cb = 0; cb < 14; cb++) {
      var sx0 = r() * 2000;
      var w = 60 + r() * 110;
      var d = 30 + r() * 70;
      g.beginPath();
      g.moveTo(sx0, 108);
      g.quadraticCurveTo(sx0 + w * 0.5, 108 + d * 2, sx0 + w, 108);
      g.stroke();
    }

    /* ceiling lamps with light cones */
    for (var lx = 100; lx < 2000; lx += 250) {
      g.fillStyle = '#110c22';
      g.fillRect(lx - 26, 0, 52, 16);
      g.fillStyle = 'rgba(190,150,255,0.75)';
      g.fillRect(lx - 18, 14, 36, 4);
      var cone = g.createLinearGradient(0, 16, 0, 150);
      cone.addColorStop(0, 'rgba(180,130,255,0.13)');
      cone.addColorStop(1, 'rgba(180,130,255,0)');
      g.fillStyle = cone;
      g.beginPath();
      g.moveTo(lx - 18, 18);
      g.lineTo(lx + 18, 18);
      g.lineTo(lx + 70, 150);
      g.lineTo(lx - 70, 150);
      g.closePath();
      g.fill();
    }

    return c;
  }

  function initArt() {
    G.labFar = makeLabFar(4242);
    G.labMid = makeLabMid(991);
    var r = LevelGen.mulberry32(777);
    G.dust = [];
    for (var i = 0; i < 36; i++) {
      G.dust.push({
        x: r() * VW, y: r() * VH, s: 0.8 + r() * 1.8,
        vx: -6 - r() * 14, vy: -4 - r() * 10, p: r() * 6.28
      });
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

  function resetHazards() {
    for (var i = 0; i < G.hazards.length; i++) {
      var h = G.hazards[i];
      h._armed = 0;
      h._spent = false;
      h._blast = 0;
    }
  }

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
    G.invuln = 0;
    resetHazards();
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
    G.armor = 1;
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
    G.armor = 1;
    G.mode = 'playing';
    G.deadT = 0;
    G.stuckT = 0;
    G.flash = 0.25;
    showBanner('ЕЩЁ РАЗ', G.lastCheckpoint > G.level.startX ? 'с контрольной точки' : 'этаж ' + pad2(G.floor));
    updateHud();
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

  function breakArmor() {
    G.armor = 0;
    G.invuln = 1.5;
    G.shake = 16;
    G.flash = 0.55;
    spawnBurst(G.player.x, G.player.y - 40, 26, '#7fe9ff', 320);
    spawnBurst(G.player.x, G.player.y - 40, 12, '#b46bff', 220);
    spawnRing(G.player.x, G.player.y - 36, '#7fe9ff');
    audio.sfx('armor');
    updateHud();
  }

  function clearFloor() {
    G.mode = 'clear';
    G.clearT = 1.3;
    G.bestFloor = Math.max(G.bestFloor, G.floor);
    store('vw.bestFloor', G.bestFloor);
    var d = Math.floor(G.distance);
    if (d > G.bestDist) { G.bestDist = d; store('vw.bestDist', d); }
    showBanner('ЭТАЖ ' + pad2(G.floor) + ' ПРОЙДЕН', 'глубже в лабораторию');
    spawnBurst(G.player.x, G.player.y - 40, 30, '#c9a0ff', 300);
    spawnRing(G.player.x, G.player.y - 30, '#c9a0ff');
    audio.sfx('floor');
    G.shake = 12;
  }

  function updateHud() {
    elFloor.textContent = pad2(G.floor);
    elDist.textContent = Math.floor(G.distance);
    elBest.textContent = G.bestFloor ? pad2(G.bestFloor) : '—';
    if (elArmor) elArmor.classList.toggle('broken', G.armor <= 0);
    if (elProg && G.level) {
      var pct = clamp((G.player.x - G.level.startX) / (G.level.endX - G.level.startX), 0, 1);
      elProg.style.width = (pct * 100).toFixed(1) + '%';
    }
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
        if (G.armor < 1) { G.armor = 1; updateHud(); }
        audio.sfx('checkpoint');
        spawnRing(c.x, GY - 8, '#b46bff');
      }
    }
  }

  /* ---------------- hazards ---------------- */

  function gateOn(h) {
    return (((G.worldT + h.phase) % h.period) / h.period) < h.duty;
  }
  function sweepY(h) {
    return h.y + Math.sin((G.worldT / h.period) * Math.PI * 2 + h.phase) * h.amp;
  }
  function mineY(h) {
    if (h.type === 'mine') return h.y;
    return h.y + Math.sin((G.worldT / h.period) * Math.PI * 2 + h.phase) * h.bob;
  }

  function explodeMine(h) {
    h._armed = 0;
    h._spent = true;
    h._blast = 0.3;
    var cy = mineY(h);
    G.shake = Math.max(G.shake, 13);
    audio.sfx('boom');
    spawnBurst(h.x, cy, 24, '#ffb347', 320);
    spawnBurst(h.x, cy, 12, '#ff5ea8', 210);
  }

  function updateHazards(dt) {
    var p = G.player;
    if (!p) return;
    var pcx = p.x, pcy = p.y - (p.sliding ? 21 : 35);
    for (var i = 0; i < G.hazards.length; i++) {
      var h = G.hazards[i];
      if (h.type !== 'mine' && h.type !== 'airmine') continue;
      if (h._blast > 0) h._blast -= dt;
      if (h._spent) continue;
      if (h._armed > 0) {
        h._armed -= dt;
        if (h._armed <= 0) explodeMine(h);
        continue;
      }
      var cy = mineY(h);
      var dx = pcx - h.x, dy = pcy - cy;
      var rr = h.trigger;
      if (dx * dx + dy * dy < rr * rr) {
        h._armed = h.fuse;
        audio.sfx('mine');
      }
    }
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
    if (h.type === 'gate') {
      if (!gateOn(h)) return false;
      return pr.x < h.x + h.w && pr.x + pr.w > h.x && pr.y < h.y + h.h && pr.y + pr.h > h.y;
    }
    if (h.type === 'sweep') {
      var sy = sweepY(h);
      return pr.x < h.x + h.w && pr.x + pr.w > h.x && pr.y < sy + 5 && pr.y + pr.h > sy - 5;
    }
    if (h.type === 'mine' || h.type === 'airmine') {
      var cy = mineY(h);
      if (h._blast > 0) return circleHit(h.x, cy, h.blast, pr);
      if (!h._spent) return circleHit(h.x, cy, h.r * 0.85, pr);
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
      if (hz.x < p.x - 260 || hz.x > p.x + 320) continue;
      if (hazardHitA(hz, pr)) return true;
    }
    return false;
  }

  function updateNearMiss(dt) {
    if (G.nearT > 0) { G.nearT -= dt; return; }
    var pr = playerRect();
    for (var i = 0; i < G.hazards.length; i++) {
      var h = G.hazards[i];
      if (Math.abs(h.x - G.player.x) > 260) continue;
      var near = false;
      if (h.type === 'mine' || h.type === 'airmine') {
        if (!h._spent && h._blast <= 0) {
          var cy = mineY(h);
          near = circleHit(h.x, cy, h.r + 26, pr) && !circleHit(h.x, cy, h.r * 0.85, pr);
        }
      } else if (h.type === 'gate') {
        near = !gateOn(h) && pr.x < h.x + 60 && pr.x + pr.w > h.x - 60 && pr.y < h.y + h.h && pr.y + pr.h > h.y;
      } else if (h.type === 'sweep') {
        var sy = sweepY(h);
        near = pr.x < h.x + h.w + 20 && pr.x + pr.w > h.x - 20 && Math.abs((pr.y + pr.h) - sy) < 24;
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
      G.trail.push({ x: p.x, y: p.y, phase: p.phase, air: p.air, crouch: p.sliding, mantle: p.state === 'mantle' });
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

    if (G.invuln > 0) G.invuln -= dt;

    updatePlayer(dt);
    updateTrail(dt);
    updateCamera(dt);
    updateCheckpoints();
    updateHazards(dt);
    updateNearMiss(dt);

    if (G.invuln <= 0 && hitHazard()) {
      if (G.armor > 0) breakArmor();
      else { die(); return; }
    }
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

  function drawLab(cam) {
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#070511');
    g.addColorStop(0.5, '#0c0919');
    g.addColorStop(1, '#04030a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);

    var rx = 900 - (cam * 0.02) % 300;
    var rg = ctx.createRadialGradient(rx, 330, 10, rx, 330, 420);
    rg.addColorStop(0, 'rgba(120,80,255,0.16)');
    rg.addColorStop(1, 'rgba(80,30,180,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, VW, VH);

    if (!G.labFar) return;

    var offFar = -(cam * 0.12) % 2000;
    ctx.globalAlpha = 0.95;
    ctx.drawImage(G.labFar, offFar, 0);
    ctx.drawImage(G.labFar, offFar + 2000, 0);

    /* volumetric light shafts */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var s = 0; s < 3; s++) {
      var sx = ((s * 560 + 160) - (cam * 0.22 + G.t * 12)) % 1700;
      if (sx < -340) sx += 1700;
      var sg = ctx.createLinearGradient(sx, 0, sx + 260, 520);
      sg.addColorStop(0, 'rgba(150,110,255,0.11)');
      sg.addColorStop(1, 'rgba(150,110,255,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + 96, 0);
      ctx.lineTo(sx + 340, 520);
      ctx.lineTo(sx + 190, 520);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    var offMid = -(cam * 0.4) % 2000;
    ctx.globalAlpha = 1;
    ctx.drawImage(G.labMid, offMid, 0);
    ctx.drawImage(G.labMid, offMid + 2000, 0);

    /* blinking warning lights on pillars */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var pi = 0; pi < 5; pi++) {
      var pxw = pi * 430 + 150;
      var px = ((pxw - cam * 0.4) % 2000 + 2000) % 2000;
      if (px > VW + 40) continue;
      var bl = 0.35 + 0.65 * Math.abs(Math.sin(G.t * 2.1 + pi * 1.7));
      var lg2 = ctx.createRadialGradient(px, 152, 1, px, 152, 30);
      lg2.addColorStop(0, 'rgba(255,170,70,' + (0.34 * bl) + ')');
      lg2.addColorStop(1, 'rgba(255,170,70,0)');
      ctx.fillStyle = lg2;
      ctx.beginPath();
      ctx.arc(px, 152, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,190,110,' + (0.75 * bl) + ')';
      ctx.beginPath();
      ctx.arc(px, 152, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    /* ceiling light strips (parallax 0.65) */
    var off = -(cam * 0.65) % 420;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var x = off - 420; x < VW + 420; x += 420) {
      var fl = 0.75 + Math.sin(G.t * 5 + x) * 0.08 + (Math.random() < 0.01 ? -0.4 : 0);
      var lgd = ctx.createLinearGradient(0, 0, 0, 120);
      lgd.addColorStop(0, 'rgba(160,110,255,' + (0.20 * fl) + ')');
      lgd.addColorStop(1, 'rgba(160,110,255,0)');
      ctx.fillStyle = lgd;
      ctx.fillRect(x - 60, 0, 120, 120);
      ctx.fillStyle = 'rgba(220,190,255,' + (0.75 * fl) + ')';
      ctx.fillRect(x - 34, 2, 68, 3);
    }
    ctx.restore();

    /* floor / shaft below the ground line */
    var fg = ctx.createLinearGradient(0, GY, 0, VH);
    fg.addColorStop(0, 'rgba(10,7,22,0.92)');
    fg.addColorStop(0.5, 'rgba(5,3,12,0.96)');
    fg.addColorStop(1, '#020106');
    ctx.fillStyle = fg;
    ctx.fillRect(0, GY, VW, VH - GY);

    ctx.strokeStyle = 'rgba(140,90,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    var gx0 = Math.floor((cam - 100) / 90) * 90;
    for (var gx = gx0; gx < cam + VW + 100; gx += 90) {
      ctx.moveTo(gx - cam, GY);
      ctx.lineTo(gx - cam, VH);
    }
    for (var gy = GY + 70; gy < VH; gy += 70) {
      ctx.moveTo(0, gy);
      ctx.lineTo(VW, gy);
    }
    ctx.stroke();

    /* glow along the floor line */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var eg = ctx.createLinearGradient(0, GY - 30, 0, GY + 10);
    eg.addColorStop(0, 'rgba(150,90,255,0)');
    eg.addColorStop(0.72, 'rgba(150,90,255,0.11)');
    eg.addColorStop(1, 'rgba(150,90,255,0)');
    ctx.fillStyle = eg;
    ctx.fillRect(0, GY - 30, VW, 40);
    ctx.restore();

    /* dust motes */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < G.dust.length; i++) {
      var d = G.dust[i];
      var a = 0.16 + Math.abs(Math.sin(G.t * 1.3 + d.p)) * 0.2;
      ctx.fillStyle = 'rgba(170,220,255,' + a + ')';
      ctx.fillRect(d.x, d.y, d.s, d.s);
    }
    ctx.restore();
  }

  function drawBlocks() {
    var l = G.camX - 80, r = G.camX + VW + 80;
    for (var i = 0; i < G.blocks.length; i++) {
      var b = G.blocks[i];
      if (b.x > r || b.x + b.w < l) continue;

      var x = b.x, y = b.y, w = b.w, h = b.h;

      var isPlat = b.kind === 'plat';
      var accent = isPlat ? '120,230,255' : '180,120,255';

      /* body: metal gradient */
      var bg = ctx.createLinearGradient(0, y, 0, y + Math.min(h, 320));
      bg.addColorStop(0, '#1c1334');
      bg.addColorStop(0.1, '#0e0a1c');
      bg.addColorStop(1, '#04030a');
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);

      /* glow under the top edge */
      var tg = ctx.createLinearGradient(0, y, 0, y + 22);
      tg.addColorStop(0, 'rgba(' + accent + ',0.24)');
      tg.addColorStop(1, 'rgba(' + accent + ',0)');
      ctx.fillStyle = tg;
      ctx.fillRect(x, y, w, 22);

      /* panel seams and floor tiles */
      ctx.strokeStyle = 'rgba(150,100,255,0.11)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (b.kind === 'block' && h > 90) {
        for (var sy = y + 36; sy < y + h - 8; sy += 34) {
          ctx.moveTo(x + 4, sy + 0.5);
          ctx.lineTo(x + w - 4, sy + 0.5);
        }
      }
      if (b.kind === 'ground' || h > 60) {
        for (var gx = Math.ceil(x / 64) * 64; gx < x + w; gx += 64) {
          ctx.moveTo(gx + 0.5, y + 6);
          ctx.lineTo(gx + 0.5, Math.min(y + h, VH + 40));
        }
      }
      ctx.stroke();

      /* hazard stripes on tall blocks */
      if (b.kind === 'block' && h > 110) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 1, y + 9, w - 2, 10);
        ctx.clip();
        ctx.fillStyle = 'rgba(255,170,60,0.16)';
        for (var sx = -14; sx < w + 14; sx += 16) {
          ctx.beginPath();
          ctx.moveTo(x + sx, y + 19);
          ctx.lineTo(x + sx + 8, y + 9);
          ctx.lineTo(x + sx + 15, y + 9);
          ctx.lineTo(x + sx + 7, y + 19);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      /* border */
      ctx.strokeStyle = 'rgba(150,90,255,0.26)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      /* glowing top edge with a white-hot core */
      ctx.save();
      ctx.strokeStyle = isPlat ? 'rgba(170,235,255,1)' : 'rgba(208,155,255,0.98)';
      ctx.lineWidth = isPlat ? 2.6 : 2.2;
      ctx.shadowColor = isPlat ? '#5be3ff' : '#b46bff';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 1.2);
      ctx.lineTo(x + w - 2, y + 1.2);
      ctx.stroke();
      if (isPlat) {
        ctx.strokeStyle = 'rgba(170,235,255,0.9)';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#5be3ff';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.lineTo(x + w, y + h);
        ctx.stroke();
      }
      ctx.restore();

      /* corner rivets */
      if (w > 40) {
        ctx.fillStyle = 'rgba(200,160,255,0.35)';
        ctx.fillRect(x + 5, y + 5, 2, 2);
        ctx.fillRect(x + w - 7, y + 5, 2, 2);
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
      if (c.used) {
        var cb = ctx.createLinearGradient(0, GY - 160, 0, GY);
        cb.addColorStop(0, 'rgba(200,150,255,0)');
        cb.addColorStop(1, 'rgba(200,150,255,' + (0.15 * pulse) + ')');
        ctx.fillStyle = cb;
        ctx.fillRect(c.x - 10, GY - 160, 20, 160);
      }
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

  function drawEmitter(x, y, w, col, glow) {
    ctx.fillStyle = '#0d0818';
    ctx.fillRect(x - 9, y, w + 18, 12);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 12;
    ctx.strokeRect(x - 9, y, w + 18, 12);
    ctx.fillStyle = col;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 6, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBeam(x, w, y0, y1, col, glow, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createLinearGradient(x - 18, 0, x + 18, 0);
    g.addColorStop(0, 'rgba(255,62,165,0)');
    g.addColorStop(0.5, 'rgba(255,62,165,' + (0.5 * alpha) + ')');
    g.addColorStop(1, 'rgba(255,62,165,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 18, y0, 36, y1 - y0);
    ctx.fillStyle = 'rgba(255,220,245,' + (0.95 * alpha) + ')';
    ctx.fillRect(x + w / 2 - 2, y0, 4, y1 - y0);
    ctx.restore();
  }

  function drawLaser(h) {
    var fl = 0.8 + Math.sin(G.t * 22 + h.x * 0.1) * 0.12;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var bl = ctx.createLinearGradient(h.x - 36, 0, h.x + 36, 0);
    bl.addColorStop(0, 'rgba(255,62,165,0)');
    bl.addColorStop(0.5, 'rgba(255,62,165,' + (0.2 * fl) + ')');
    bl.addColorStop(1, 'rgba(255,62,165,0)');
    ctx.fillStyle = bl;
    ctx.fillRect(h.x - 36, h.y, 72, h.h);
    ctx.restore();
    drawBeam(h.x, h.w, h.y, h.y + h.h, '#ff3ea5', '#ff3ea5', fl);
    drawEmitter(h.x, h.y - 12, h.w, 'rgba(255,62,165,0.9)', '#ff3ea5');
    drawEmitter(h.x, h.y + h.h - 1, h.w, 'rgba(255,62,165,0.9)', '#ff3ea5');
  }

  function drawGate(h) {
    var on = gateOn(h);
    var t = ((G.worldT + h.phase) % h.period) / h.period;
    var warn = t > h.duty - 0.12 && t < h.duty;
    if (on) {
      drawBeam(h.x, h.w, h.y, h.y + h.h, '#ff3ea5', '#ff3ea5', 0.95);
    } else {
      ctx.save();
      ctx.strokeStyle = warn ? 'rgba(255,120,200,0.8)' : 'rgba(180,90,255,0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 10]);
      ctx.beginPath();
      ctx.moveTo(h.x + h.w / 2, h.y);
      ctx.lineTo(h.x + h.w / 2, h.y + h.h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    drawEmitter(h.x, h.y - 12, h.w, on ? 'rgba(255,62,165,1)' : 'rgba(150,90,220,0.7)', '#ff3ea5');
    drawEmitter(h.x, h.y + h.h - 1, h.w, on ? 'rgba(255,62,165,1)' : 'rgba(150,90,220,0.7)', '#ff3ea5');
  }

  function drawSweep(h) {
    var sy = sweepY(h);
    ctx.strokeStyle = 'rgba(150,90,255,0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(h.x, h.y - h.amp - 14);
    ctx.lineTo(h.x, h.y + h.amp + 14);
    ctx.moveTo(h.x + h.w, h.y - h.amp - 14);
    ctx.lineTo(h.x + h.w, h.y + h.amp + 14);
    ctx.stroke();

    drawBeam(h.x, h.w, sy - 3, sy + 3, '#ff3ea5', '#ff3ea5', 0.95);
    ctx.fillStyle = '#0d0818';
    ctx.strokeStyle = 'rgba(255,62,165,0.9)';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = '#ff3ea5';
    ctx.shadowBlur = 12;
    ctx.fillRect(h.x - 12, sy - 9, 14, 18);
    ctx.strokeRect(h.x - 12, sy - 9, 14, 18);
    ctx.fillRect(h.x + h.w - 2, sy - 9, 14, 18);
    ctx.strokeRect(h.x + h.w - 2, sy - 9, 14, 18);
    ctx.shadowBlur = 0;
  }

  function drawMine(h) {
    var cy = mineY(h);
    if (h._blast > 0) {
      var k = 1 - h._blast / 0.3;
      var rad = h.blast * (0.35 + k * 0.75);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(h.x, cy, 2, h.x, cy, rad);
      g.addColorStop(0, 'rgba(255,240,210,' + (0.85 * (1 - k)) + ')');
      g.addColorStop(0.4, 'rgba(255,170,70,' + (0.55 * (1 - k)) + ')');
      g.addColorStop(1, 'rgba(255,60,120,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(h.x, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (h._spent) {
      ctx.fillStyle = 'rgba(30,20,44,0.9)';
      ctx.beginPath();
      ctx.ellipse(h.x, h.y + 10, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    var armed = h._armed > 0;
    var blink = armed ? (Math.floor(G.t * 30) % 2 === 0) : (Math.floor(G.t * 3 + h.x) % 2 === 0);

    ctx.save();
    ctx.translate(h.x, h.y);

    /* floor glow */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var fgl = ctx.createRadialGradient(0, 14, 2, 0, 14, 48);
    fgl.addColorStop(0, armed ? 'rgba(255,79,125,0.36)' : 'rgba(255,170,70,0.22)');
    fgl.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = fgl;
    ctx.beginPath();
    ctx.ellipse(0, 14, 48, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* base plate */
    ctx.fillStyle = 'rgba(18,12,32,0.95)';
    ctx.beginPath();
    ctx.ellipse(0, 15, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,170,70,0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    /* dome */
    var dg = ctx.createLinearGradient(0, -16, 0, 14);
    dg.addColorStop(0, '#2a1b44');
    dg.addColorStop(1, '#0d0818');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(0, 12, 15, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = armed ? 'rgba(255,90,140,1)' : 'rgba(190,130,255,0.85)';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = armed ? '#ff4f7d' : '#b46bff';
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;

    /* prongs */
    ctx.strokeStyle = 'rgba(180,130,255,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (var i = 0; i < 5; i++) {
      var a = -Math.PI + (i / 4) * Math.PI;
      ctx.moveTo(Math.cos(a) * 11, 12 + Math.sin(a) * 11);
      ctx.lineTo(Math.cos(a) * 18, 12 + Math.sin(a) * 18);
    }
    ctx.stroke();

    /* led */
    ctx.fillStyle = blink ? (armed ? '#ff4f7d' : '#ffb347') : 'rgba(120,70,120,0.6)';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 4, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (armed) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,79,125,' + (0.35 + 0.35 * Math.sin(G.t * 40)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, cy, h.trigger * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawAirMine(h) {
    var cy = mineY(h);
    if (h._blast > 0) {
      var k = 1 - h._blast / 0.3;
      var rad = h.blast * (0.35 + k * 0.75);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(h.x, cy, 2, h.x, cy, rad);
      g.addColorStop(0, 'rgba(255,240,210,' + (0.85 * (1 - k)) + ')');
      g.addColorStop(0.4, 'rgba(255,170,70,' + (0.55 * (1 - k)) + ')');
      g.addColorStop(1, 'rgba(255,60,120,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(h.x, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (h._spent) return;

    var armed = h._armed > 0;
    var blink = armed ? (Math.floor(G.t * 30) % 2 === 0) : (Math.floor(G.t * 2.4 + h.x) % 2 === 0);

    ctx.save();
    ctx.translate(h.x, cy);

    /* thruster glow */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var tg = ctx.createRadialGradient(0, 4, 1, 0, 4, 30);
    tg.addColorStop(0, 'rgba(120,220,255,' + (armed ? 0.35 : 0.22) + ')');
    tg.addColorStop(1, 'rgba(120,220,255,0)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(0, 4, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* halo */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var hg = ctx.createRadialGradient(0, 0, 2, 0, 0, h.r + 24);
    hg.addColorStop(0, armed ? 'rgba(255,79,125,0.32)' : 'rgba(180,110,255,0.24)');
    hg.addColorStop(1, 'rgba(180,110,255,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, 0, h.r + 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* outer casing */
    ctx.fillStyle = '#120c22';
    ctx.strokeStyle = armed ? 'rgba(255,90,140,1)' : 'rgba(190,130,255,0.9)';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = armed ? '#ff4f7d' : '#b46bff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, h.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    /* rotating ring */
    ctx.save();
    ctx.rotate(G.t * 2.2 + h.phase);
    ctx.strokeStyle = 'rgba(140,220,255,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, h.r + 7, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    /* prongs */
    ctx.strokeStyle = 'rgba(170,120,255,0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (var i = 0; i < 4; i++) {
      var a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.moveTo(Math.cos(a) * h.r, Math.sin(a) * h.r);
      ctx.lineTo(Math.cos(a) * (h.r + 6), Math.sin(a) * (h.r + 6));
    }
    ctx.stroke();

    /* eye */
    ctx.fillStyle = blink ? (armed ? '#ff4f7d' : '#ffb347') : 'rgba(120,70,120,0.6)';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (armed) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,79,125,' + (0.35 + 0.35 * Math.sin(G.t * 40)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, cy, h.trigger * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawHazards() {
    var l = G.camX - 140, r = G.camX + VW + 140;
    for (var i = 0; i < G.hazards.length; i++) {
      var h = G.hazards[i];
      if (h.x + 260 < l || h.x > r) continue;
      if (h.type === 'laser') drawLaser(h);
      else if (h.type === 'gate') drawGate(h);
      else if (h.type === 'sweep') drawSweep(h);
      else if (h.type === 'mine') drawMine(h);
      else if (h.type === 'airmine') drawAirMine(h);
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
        phase: t.phase, air: t.air, crouch: t.crouch, mantle: t.mantle,
        ghost: true, alpha: a, scale: 1.08,
        ghostColor: 'rgba(150,70,255,1)'
      });
    }
  }

  function drawPlayer() {
    var p = G.player;
    if (!p) return;
    drawWolfShadow(p);
    if (G.invuln > 0 && Math.floor(G.t * 26) % 2 === 0) return;
    drawWolf(ctx, p.x, p.y, {
      phase: p.phase,
      air: p.air || p.state === 'mantle',
      crouch: p.sliding,
      mantle: p.state === 'mantle',
      armor: G.armor > 0,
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
    var g = ctx.createLinearGradient(0, VH - 120, 0, VH);
    g.addColorStop(0, 'rgba(3,2,8,0)');
    g.addColorStop(1, 'rgba(3,2,8,0.9)');
    ctx.fillStyle = g;
    ctx.fillRect(0, VH - 120, VW, 120);
  }

  function drawMenuScene() {
    var cam = G.camX;
    ctx.fillStyle = '#05040b';
    ctx.fillRect(cam - 40, GY, VW + 80, VH - GY);

    ctx.save();
    ctx.strokeStyle = 'rgba(190,130,255,0.95)';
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
    drawWolf(ctx, p.x, p.y, { phase: G.t * 9.5, air: false, armor: true, scale: 1.08 });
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

    drawLab(cam);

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

    /* speed streaks at high speed */
    if (G.mode === 'playing' && G.speed > 430) {
      var sk = Math.min(1, (G.speed - 430) / 200);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var si = 0; si < 14; si++) {
        var ly = (si * 53 + 17) % VH;
        var lx = VW + 200 - ((G.t * (700 + si * 70) + si * 211) % (VW + 500));
        var ll = 60 + (si % 4) * 40;
        ctx.fillStyle = 'rgba(170,130,255,' + (0.04 + 0.05 * sk) + ')';
        ctx.fillRect(lx, ly, ll, 1.4);
      }
      ctx.restore();
    }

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

      for (var i = 0; i < G.dust.length; i++) {
        var d = G.dust[i];
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.y < -6) { d.y = VH + 6; d.x = Math.random() * VW; }
        if (d.x < -6) { d.x = VW + 6; d.y = Math.random() * VH; }
      }

      render();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  boot();
})();
