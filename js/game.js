(function () {
  'use strict';

  var VW = 1280, VH = 720, GY = 566;
  var GRAV = 2500, JUMP = 830;
  var HW = 15, STAND_H = 70, SLIDE_H = 42;
  var BASE_SPEED = 370, MAX_SPEED = 680;
  var BRAKE_MUL = 0.18;
  var VAULT_REACH = 150;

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
    segs: [],
    decor: [],
    slowT: 0,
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
    nearT: 0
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

  function terrainY(x) {
    var segs = G.segs;
    var lo = 0, hi = segs.length - 1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var s = segs[mid];
      if (x < s.x0) hi = mid - 1;
      else if (x > s.x1) lo = mid + 1;
      else {
        var t = (x - s.x0) / (s.x1 - s.x0 || 1);
        return s.y0 + (s.y1 - s.y0) * t;
      }
    }
    return null;
  }

  function terrainSlope(x) {
    var segs = G.segs;
    var lo = 0, hi = segs.length - 1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var s = segs[mid];
      if (x < s.x0) hi = mid - 1;
      else if (x > s.x1) lo = mid + 1;
      else return (s.y1 - s.y0) / (s.x1 - s.x0 || 1);
    }
    return 0;
  }

  function resetPlayer(sx) {
    var gy = terrainY(sx);
    if (gy == null) gy = GY;
    G.player = {
      x: sx, y: gy, vy: 0, onGround: true, sliding: false, phase: 0,
      state: 'run', vault: null, vaultCd: 0, coyote: 0.1,
      jumpBuf: 0, air: false, stepT: 0, slope: terrainSlope(sx), resetPhys: true
    };
    G.camX = sx - VW * 0.33;
    G.stuckT = 0;
    G.lastX = sx;
    G.trail.length = 0;
    G.trailTimer = 0;
    G.worldT = 0;
    G.invuln = 0;
    G.slowT = 0;
    resetHazards();
  }

  function startFloor(n, silent) {
    G.floor = n;
    G.speed = Math.min(MAX_SPEED, BASE_SPEED + (n - 1) * 16);
    G.level = LevelGen.buildFloor(n, G.seed);
    G.blocks = G.level.blocks;
    G.hazards = G.level.hazards;
    G.segs = G.level.segs;
    G.decor = G.level.decor || [];
    G.hints = [];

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
    resetPlayer(G.level.startX);
    G.armor = 1;
    G.mode = 'playing';
    G.deadT = 0;
    G.stuckT = 0;
    G.flash = 0.25;
    showBanner('ЕЩЁ РАЗ', 'этаж ' + pad2(G.floor) + ' · с начала');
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

  /* ---------------- player update ---------------- */

  function lowCeiling(p) {
    for (var i = 0; i < G.blocks.length; i++) {
      var b = G.blocks[i];
      if (b.kind !== 'block') continue;
      if (p.x + HW <= b.x || p.x - HW >= b.x + b.w) continue;
      if (p.y - STAND_H < b.y + b.h && p.y > b.y) return true;
    }
    return false;
  }

  function tryVault(p) {
    for (var i = 0; i < G.blocks.length; i++) {
      var b = G.blocks[i];
      if (b.kind !== 'block') continue;
      if (p.x + HW < b.x - 2 || p.x > b.x + b.w + 2) continue;
      var dy = p.y - b.y;
      if (dy < -6 || dy > VAULT_REACH) continue;
      var ex = b.x + b.w + HW + 10;
      var ey = terrainY(ex);
      if (ey == null) ey = b.y;
      var dur = Math.max(0.2, Math.min(0.42, (ex - p.x) / Math.max(320, G.speed) * 0.5));
      p.state = 'vault';
      p.sliding = false;
      p.air = true;
      p.vault = { t: 0, dur: dur, sx: p.x, sy: p.y, tx: ex, ty: ey, topY: b.y - 24 };
      p.vy = 0;
      p.onGround = false;
      spawnBurst(b.x + b.w * 0.5, b.y, 10, '#c9a0ff', 130);
      audio.sfx('mantle');
      return true;
    }
    return false;
  }

  function updatePlayer(dt) {
    var p = G.player;
    if (!p) return;

    if (p.state === 'vault') {
      var v = p.vault;
      v.t += dt;
      var e = clamp(v.t / v.dur, 0, 1);
      var ee = e * e * (3 - 2 * e);
      p.x = lerp(v.sx, v.tx, ee);
      var inv = 1 - ee;
      p.y = inv * inv * v.sy + 2 * inv * ee * v.topY + ee * ee * v.ty;
      var gv = terrainY(p.x);
      if (gv != null && p.y > gv) p.y = gv;
      if (e >= 1) {
        p.x = v.tx;
        p.y = v.ty;
        p.state = 'run';
        p.onGround = true;
        p.vy = 0;
        p.vault = null;
        p.vaultCd = 0.05;
        p.air = false;
        p.slope = terrainSlope(p.x);
      }
      G.distance += G.speed * dt / 10;
      return;
    }

    if (p.vaultCd > 0) p.vaultCd -= dt;

    var gy = terrainY(p.x);
    var slope = terrainSlope(p.x);
    p.slope = slope;

    var mul = keys.brake ? BRAKE_MUL : 1;
    if (p.sliding) mul *= 1.16;
    mul *= clamp(1 + slope * 0.22, 0.86, 1.16);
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
    } else if (!keys.down && p.sliding && !lowCeiling(p)) {
      p.sliding = false;
    }

    var wasGround = p.onGround;
    var prevY = p.y;

    p.x += spd * dt;
    gy = terrainY(p.x);
    p.slope = terrainSlope(p.x);

    /* obstacles: climb over them, never stop */
    if (p.vaultCd <= 0 && tryVault(p)) return;
    for (var i = 0; i < G.blocks.length; i++) {
      var b = G.blocks[i];
      if (b.kind !== 'block') continue;
      if (p.x + HW > b.x && p.x - HW < b.x + b.w) {
        if (p.y - (p.sliding ? SLIDE_H : STAND_H) < b.y + b.h - 2 && p.y > b.y + 2) {
          p.x = b.x - HW - 0.01;
        }
      }
    }

    /* vertical: follow the slope, gravity, landing */
    if (p.onGround && gy != null && p.y <= gy + 14) {
      p.y = gy;
      p.vy = 0;
      p.onGround = true;
    } else {
      p.onGround = false;
      p.vy += GRAV * dt;
      if (p.vy > 2600) p.vy = 2600;
      p.y += p.vy * dt;
      if (gy != null && p.vy >= 0 && p.y >= gy) {
        var landVy = p.vy;
        p.y = gy;
        p.vy = 0;
        p.onGround = true;
        if (!wasGround && landVy > 380) {
          spawnBurst(p.x, p.y, 12, '#b46bff', 130);
          audio.sfx('land');
          G.shake = Math.min(9, landVy / 110);
        }
      }
    }

    if (p.onGround) {
      p.coyote = 0.12;
      p.stepT += dt;
      if (p.stepT > 0.11) {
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
    p.phase += dt * (p.onGround ? spd / 17 : 5.8);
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
        G.slowT = 0.3;
        G.flash = Math.max(G.flash, 0.14);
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
      G.trail.push({ x: p.x, y: p.y, phase: p.phase, state: p.state, sliding: p.sliding, slope: p.slope });
      if (G.trail.length > 5) G.trail.shift();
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

  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  var DECOR_F = [0.22, 0.45, 0.8];

  function drawDecor(cam, layer) {
    var arr = G.decor;
    if (!arr || !arr.length) return;
    var f = DECOR_F[layer];
    for (var i = 0; i < arr.length; i++) {
      var p = arr[i];
      if (p.layer !== layer) continue;
      var sx = p.x - cam * f;
      if (sx < -260 || sx > VW + 260) continue;
      var pal = LevelGen.PALETTES[p.p] || LevelGen.PALETTES[0];
      drawProp(p, sx, pal);
    }
  }

  function drawProp(p, x, pal) {
    var c0 = pal[0], c1 = pal[1], c2 = pal[2];
    var s = p.s;
    var t = p.t;
    var pulse = 0.6 + 0.4 * Math.sin(G.t * 1.6 + p.ph);
    var i;
    ctx.save();
    ctx.translate(x, 0);

    if (p.layer === 0) {
      ctx.globalAlpha *= 0.52;
      if (t === 'tank') {
        var w = 96 * s, h = 240 * s, y0 = 110 + p.y * 30;
        ctx.fillStyle = '#0a0716';
        ctx.fillRect(-w / 2 - 8, y0 - 12, w + 16, h + 30);
        ctx.strokeStyle = rgba(c0, 0.28);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-w / 2 - 8, y0 - 12, w + 16, h + 30);
        var lg = ctx.createLinearGradient(0, y0, 0, y0 + h);
        lg.addColorStop(0, rgba(c0, 0.34));
        lg.addColorStop(1, rgba(c1, 0.05));
        ctx.fillStyle = lg;
        ctx.fillRect(-w / 2, y0, w, h);
        ctx.fillStyle = rgba(c2, 0.09);
        ctx.fillRect(-w / 2 + 6, y0 + 4, 6, h - 8);
        ctx.fillStyle = rgba(c2, 0.35);
        for (i = 0; i < 6; i++) {
          var bx = -w / 2 + 12 + ((i * 37 + p.k * 70) % (w - 24));
          var by = y0 + h - ((G.t * (14 + i * 5) + i * 50) % h);
          ctx.beginPath(); ctx.arc(bx, by, 1.5 + (i % 3), 0, 6.3); ctx.fill();
        }
        ctx.fillStyle = '#100b20';
        ctx.fillRect(-w / 2 - 12, y0 - 20, w + 24, 10);
        ctx.fillRect(-w / 2 - 14, y0 + h + 4, w + 28, 16);
        ctx.strokeStyle = rgba(c0, 0.3);
        ctx.strokeRect(-w / 2 - 12, y0 - 20, w + 24, 10);

      } else if (t === 'reactor') {
        var rr = 70 * s, cy = 250 + p.y * 20;
        ctx.strokeStyle = 'rgba(18,12,36,0.92)';
        ctx.lineWidth = 22 * s;
        ctx.beginPath(); ctx.arc(0, cy, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.save();
        ctx.shadowColor = c0; ctx.shadowBlur = 26;
        ctx.strokeStyle = rgba(c0, 0.5 + 0.25 * pulse);
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, cy, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = rgba(c2, 0.5);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, cy, rr * 0.62, 0, Math.PI * 2); ctx.stroke();
        var cg = ctx.createRadialGradient(0, cy, 2, 0, cy, rr * 0.6);
        cg.addColorStop(0, rgba(c2, 0.45 * pulse));
        cg.addColorStop(1, rgba(c0, 0));
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(0, cy, rr * 0.6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(20,14,40,0.95)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (i = 0; i < 4; i++) {
          var ang = i * Math.PI / 2 + Math.PI / 4;
          ctx.moveTo(Math.cos(ang) * rr * 0.6, cy + Math.sin(ang) * rr * 0.6);
          ctx.lineTo(Math.cos(ang) * rr, cy + Math.sin(ang) * rr);
        }
        ctx.stroke();

      } else if (t === 'window') {
        var ww = 230 * s, wh = 250 * s, wx = -ww / 2, wy = 120 + p.y * 30;
        ctx.fillStyle = '#050412';
        ctx.fillRect(wx, wy, ww, wh);
        var wg = ctx.createLinearGradient(0, wy, 0, wy + wh);
        wg.addColorStop(0, rgba(c1, 0.18));
        wg.addColorStop(1, 'rgba(4,3,12,0)');
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = rgba(c2, 0.7);
        for (i = 0; i < 16; i++) {
          ctx.fillRect(wx + ((i * 73 + p.k * 200) % ww), wy + ((i * 41 + p.y * 180) % wh), 1.6, 1.6);
        }
        ctx.save();
        ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
        var px2 = wx + ww * 0.72, py2 = wy + wh * 0.9, pr = 90 * s;
        var pg = ctx.createRadialGradient(px2 - pr * 0.4, py2 - pr * 0.4, 4, px2, py2, pr);
        pg.addColorStop(0, rgba(c0, 0.55));
        pg.addColorStop(0.6, rgba(c1, 0.25));
        pg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(px2, py2, pr, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(20,14,40,1)';
        ctx.lineWidth = 12;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.strokeStyle = rgba(c0, 0.35);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(wx - 6, wy - 6, ww + 12, wh + 12);
        ctx.beginPath(); ctx.moveTo(0, wy); ctx.lineTo(0, wy + wh); ctx.stroke();

      } else if (t === 'tower') {
        var tw = 74 * s, th = 300 * s, tx = -tw / 2, ty = GY - th;
        ctx.fillStyle = '#0a0716';
        ctx.fillRect(tx, ty, tw, th);
        ctx.strokeStyle = rgba(c0, 0.25);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tx, ty, tw, th);
        for (i = 0; i < 10; i++) {
          var ly = ty + 16 + i * (th - 26) / 10;
          ctx.fillStyle = rgba(c0, 0.35);
          ctx.fillRect(tx + 8, ly, tw - 16, 2);
          var on = ((i + Math.floor(G.t * 2 + p.k * 10)) % 3) === 0;
          ctx.fillStyle = on ? rgba(c2, 0.9) : rgba(c1, 0.3);
          ctx.fillRect(tx + 10, ly + 5, 4, 4);
          ctx.fillRect(tx + 18, ly + 5, 4, 4);
        }

      } else if (t === 'arch') {
        var aw = 150 * s, ah = 330 * s;
        ctx.strokeStyle = '#0d0a1c';
        ctx.lineWidth = 16;
        ctx.beginPath();
        ctx.moveTo(-aw, GY + 20);
        ctx.quadraticCurveTo(-aw * 0.9, GY - ah, 0, GY - ah);
        ctx.quadraticCurveTo(aw * 0.9, GY - ah, aw, GY + 20);
        ctx.stroke();
        ctx.strokeStyle = rgba(c0, 0.28);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-aw, GY + 20);
        ctx.quadraticCurveTo(-aw * 0.9, GY - ah, 0, GY - ah);
        ctx.quadraticCurveTo(aw * 0.9, GY - ah, aw, GY + 20);
        ctx.stroke();
        ctx.fillStyle = rgba(c0, 0.5 * pulse);
        ctx.fillRect(-6, GY - ah + 10, 12, 4);
        ctx.fillRect(-aw * 0.6, GY - ah * 0.64, 8, 4);
        ctx.fillRect(aw * 0.6 - 8, GY - ah * 0.64, 8, 4);

      } else if (t === 'core') {
        var ch = 340;
        ctx.fillStyle = '#0b0818';
        ctx.fillRect(-30, GY - ch, 60, ch);
        ctx.strokeStyle = rgba(c0, 0.25);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-30, GY - ch, 60, ch);
        ctx.save();
        ctx.shadowColor = c0; ctx.shadowBlur = 20;
        var cg2 = ctx.createLinearGradient(0, GY - ch, 0, GY);
        cg2.addColorStop(0, rgba(c0, 0));
        cg2.addColorStop(0.5, rgba(c0, 0.5 * pulse));
        cg2.addColorStop(1, rgba(c2, 0.7 * pulse));
        ctx.fillStyle = cg2;
        ctx.fillRect(-12, GY - ch, 24, ch);
        ctx.restore();
        for (i = 0; i < 6; i++) {
          var by2 = GY - ((G.t * 90 + i * 60) % ch);
          ctx.fillStyle = rgba(c2, 0.55);
          ctx.fillRect(-16, by2, 32, 2.5);
        }

      } else if (t === 'antenna') {
        var ah2 = 380 * s;
        ctx.strokeStyle = '#0e0a1c';
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(0, GY + 10); ctx.lineTo(0, GY - ah2); ctx.stroke();
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (i = 0; i < 4; i++) {
          var cy2 = GY - ah2 * (0.55 + i * 0.12);
          var cw2 = 30 - i * 6;
          ctx.moveTo(-cw2, cy2); ctx.lineTo(cw2, cy2);
        }
        ctx.stroke();
        ctx.save();
        ctx.fillStyle = rgba(c0, 0.9);
        ctx.shadowColor = c0; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(0, GY - ah2, 4, 0, 6.3); ctx.fill();
        ctx.restore();

      } else {
        /* crane */
        var cw3 = 220 * s, cy3 = 110 + p.y * 20;
        ctx.fillStyle = '#0c0918';
        ctx.fillRect(-cw3, cy3, cw3 * 2, 16);
        ctx.strokeStyle = rgba(c0, 0.28);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-cw3, cy3, cw3 * 2, 16);
        var tx2 = Math.sin(G.t * 0.6 + p.ph) * cw3 * 0.5;
        ctx.fillStyle = '#151029';
        ctx.fillRect(tx2 - 18, cy3 + 16, 36, 12);
        ctx.strokeStyle = 'rgba(160,140,220,0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(tx2, cy3 + 28); ctx.lineTo(tx2, cy3 + 150); ctx.stroke();
        ctx.fillStyle = rgba(c0, 0.7);
        ctx.fillRect(tx2 - 9, cy3 + 150, 18, 10);
      }

    } else if (p.layer === 1) {
      ctx.globalAlpha *= 0.92;
      if (t === 'server') {
        var sw = 100 * s, sh = 180 * s, sx3 = -sw / 2, sy3 = GY - sh;
        ctx.fillStyle = '#0b0817';
        ctx.fillRect(sx3, sy3, sw, sh + 20);
        ctx.strokeStyle = rgba(c0, 0.3);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx3, sy3, sw, sh + 20);
        for (i = 0; i < 7; i++) {
          var ry = sy3 + 12 + i * (sh - 16) / 7;
          ctx.fillStyle = 'rgba(20,14,40,0.9)';
          ctx.fillRect(sx3 + 8, ry, sw - 16, 14);
          var lit = Math.floor(G.t * 4 + i * 1.7 + p.k * 5) % 4;
          for (var led = 0; led < 5; led++) {
            ctx.fillStyle = led === lit ? rgba(c2, 0.95) : rgba(c0, 0.35);
            ctx.fillRect(sx3 + 12 + led * 8, ry + 5, 4, 4);
          }
        }

      } else if (t === 'holo') {
        var hy = GY - 40;
        var hb = ctx.createLinearGradient(0, hy, 0, hy - 130);
        hb.addColorStop(0, rgba(c0, 0.22));
        hb.addColorStop(1, rgba(c0, 0));
        ctx.fillStyle = hb;
        ctx.beginPath(); ctx.moveTo(-22, hy); ctx.lineTo(22, hy); ctx.lineTo(50, hy - 130); ctx.lineTo(-50, hy - 130); ctx.closePath(); ctx.fill();
        ctx.save();
        ctx.translate(0, hy - 74);
        ctx.rotate(Math.sin(G.t * 0.8 + p.ph) * 0.25);
        ctx.shadowColor = c0; ctx.shadowBlur = 18;
        ctx.strokeStyle = rgba(c0, 0.75);
        ctx.lineWidth = 2;
        ctx.fillStyle = rgba(c0, 0.13);
        ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(34, 0); ctx.lineTo(0, 46); ctx.lineTo(-34, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = rgba(c2, 0.6);
        ctx.beginPath(); ctx.moveTo(-18, 14); ctx.lineTo(0, -8); ctx.lineTo(18, 14); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#0d0a1c';
        ctx.beginPath();
        ctx.moveTo(-34, GY + 10); ctx.lineTo(-24, hy); ctx.lineTo(24, hy); ctx.lineTo(34, GY + 10);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba(c0, 0.35);
        ctx.lineWidth = 1.5; ctx.stroke();

      } else if (t === 'cryo') {
        var cwid = 58 * s, chei = 170 * s, cyy = GY - chei - 10;
        ctx.fillStyle = '#0c0919';
        ctx.beginPath();
        ctx.ellipse(0, cyy + chei, cwid / 2 + 8, 14, 0, 0, 6.3); ctx.fill();
        ctx.fillRect(-cwid / 2 - 6, cyy + 16, cwid + 12, chei - 16);
        ctx.beginPath(); ctx.arc(0, cyy + 16, cwid / 2 + 6, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = rgba(c0, 0.35);
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, cyy + 16, cwid / 2 + 6, Math.PI, 0); ctx.stroke();
        ctx.strokeRect(-cwid / 2 - 6, cyy + 16, cwid + 12, chei - 16);
        var gl = ctx.createLinearGradient(0, cyy, 0, cyy + chei);
        gl.addColorStop(0, rgba(c0, 0.4));
        gl.addColorStop(1, rgba(c1, 0.08));
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.arc(0, cyy + 16, cwid / 2 - 2, Math.PI, 0); ctx.fill();
        ctx.fillRect(-cwid / 2 + 2, cyy + 16, cwid - 4, chei - 24);
        ctx.fillStyle = rgba(c2, 0.5 * pulse);
        ctx.beginPath(); ctx.ellipse(0, cyy + 60, 6, 22, 0, 0, 6.3); ctx.fill();

      } else if (t === 'console') {
        ctx.fillStyle = '#0b0817';
        ctx.fillRect(-48, GY - 44, 96, 56);
        ctx.beginPath(); ctx.moveTo(-48, GY - 44); ctx.lineTo(-34, GY - 66); ctx.lineTo(48, GY - 66); ctx.lineTo(48, GY - 44); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba(c0, 0.35);
        ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = rgba(c0, 0.22);
        ctx.fillRect(-24, GY - 120, 60, 40);
        ctx.strokeStyle = rgba(c0, 0.6);
        ctx.strokeRect(-24, GY - 120, 60, 40);
        for (i = 0; i < 5; i++) {
          var bh2 = 6 + ((i * 13 + Math.floor(G.t * 2 + p.k * 9)) % 20);
          ctx.fillStyle = rgba(c2, 0.55);
          ctx.fillRect(-18 + i * 10, GY - 84 - bh2, 6, bh2);
        }
        ctx.shadowColor = c0; ctx.shadowBlur = 8;
        ctx.fillStyle = rgba(c2, 0.8);
        ctx.beginPath(); ctx.arc(0, GY - 128, 2.5, 0, 6.3); ctx.fill();
        ctx.shadowBlur = 0;

      } else if (t === 'sign') {
        var sy4 = 150 + p.y * 40, sw2 = 130 * s;
        ctx.strokeStyle = '#151029'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-sw2 * 0.6, 0); ctx.lineTo(-sw2 * 0.6, sy4); ctx.moveTo(sw2 * 0.6, 0); ctx.lineTo(sw2 * 0.6, sy4); ctx.stroke();
        ctx.fillStyle = 'rgba(10,7,22,0.92)';
        ctx.fillRect(-sw2, sy4, sw2 * 2, 46);
        ctx.strokeStyle = rgba(c0, 0.55); ctx.lineWidth = 1.5; ctx.strokeRect(-sw2, sy4, sw2 * 2, 46);
        ctx.fillStyle = rgba(c0, 0.7);
        ctx.fillRect(-sw2 + 12, sy4 + 12, sw2 * 1.1, 4);
        ctx.fillStyle = rgba(c2, 0.45);
        ctx.fillRect(-sw2 + 12, sy4 + 24, sw2 * 1.5, 3);
        ctx.fillRect(-sw2 + 12, sy4 + 32, sw2 * 0.7, 3);

      } else if (t === 'pipe') {
        ctx.fillStyle = '#0c0918';
        ctx.fillRect(-18, 0, 14, GY + 10);
        ctx.fillRect(6, 0, 10, GY + 10);
        ctx.strokeStyle = rgba(c0, 0.25); ctx.lineWidth = 1.2;
        ctx.strokeRect(-18, 0, 14, GY + 10);
        ctx.strokeRect(6, 0, 10, GY + 10);
        ctx.fillStyle = '#151029';
        ctx.fillRect(-22, 220 + p.y * 60, 22, 14);
        ctx.fillRect(2, 380 + p.y * 60, 18, 12);
        ctx.fillStyle = rgba(c2, 0.6);
        ctx.fillRect(-6, 260 + p.y * 60, 4, 12);

      } else if (t === 'drone') {
        var dx3 = Math.sin(G.t * 0.9 + p.ph) * 30;
        var dy3 = 200 + p.y * 120 + Math.sin(G.t * 2.1 + p.ph) * 10;
        ctx.save();
        ctx.translate(dx3, dy3);
        var dg2 = ctx.createLinearGradient(0, 8, 0, 60);
        dg2.addColorStop(0, rgba(c0, 0.18)); dg2.addColorStop(1, rgba(c0, 0));
        ctx.fillStyle = dg2;
        ctx.beginPath(); ctx.moveTo(-8, 8); ctx.lineTo(8, 8); ctx.lineTo(26, 60); ctx.lineTo(-26, 60); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#120c22';
        ctx.beginPath(); ctx.ellipse(0, 0, 22, 9, 0, 0, 6.3); ctx.fill();
        ctx.strokeStyle = rgba(c0, 0.55); ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = rgba(c2, 0.8 * pulse); ctx.shadowColor = c0; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(0, 6, 3, 0, 6.3); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = rgba(c2, 0.45); ctx.lineWidth = 2;
        var rw = 14 + Math.sin(G.t * 30 + p.ph) * 6;
        ctx.beginPath(); ctx.moveTo(-32 - rw, -8); ctx.lineTo(-32 + rw, -8); ctx.moveTo(32 - rw, -8); ctx.lineTo(32 + rw, -8); ctx.stroke();
        ctx.restore();

      } else {
        /* lamp */
        ctx.fillStyle = '#0c0918';
        ctx.fillRect(-3, GY - 230, 6, 250);
        ctx.fillRect(-16, GY + 6, 32, 8);
        ctx.fillStyle = '#151029';
        ctx.fillRect(-18, GY - 244, 36, 12);
        var lcg = ctx.createLinearGradient(0, GY - 230, 0, GY);
        lcg.addColorStop(0, rgba(c0, 0.22)); lcg.addColorStop(1, rgba(c0, 0));
        ctx.fillStyle = lcg;
        ctx.beginPath(); ctx.moveTo(-12, GY - 230); ctx.lineTo(12, GY - 230); ctx.lineTo(70, GY); ctx.lineTo(-70, GY); ctx.closePath(); ctx.fill();
        ctx.save();
        ctx.fillStyle = rgba(c2, 0.9 * pulse); ctx.shadowColor = c0; ctx.shadowBlur = 18;
        ctx.fillRect(-12, GY - 234, 24, 4);
        ctx.restore();
      }

    } else {
      /* near foreground silhouettes */
      if (t === 'pipeLow') {
        ctx.fillStyle = '#05040c';
        ctx.fillRect(-70, VH - 44, 140, 22);
        ctx.fillRect(-70, VH - 14, 140, 16);
        ctx.strokeStyle = 'rgba(150,90,255,0.18)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-70, VH - 44); ctx.lineTo(70, VH - 44); ctx.stroke();
        ctx.fillStyle = '#0d0a1c';
        ctx.fillRect(-8, VH - 64, 16, 24);

      } else if (t === 'vent') {
        ctx.fillStyle = '#06040e';
        ctx.beginPath();
        ctx.moveTo(-46, VH); ctx.lineTo(-34, VH - 26); ctx.lineTo(34, VH - 26); ctx.lineTo(46, VH); ctx.closePath(); ctx.fill();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (i = 0; i < 5; i++) {
          var ph2 = ((G.t * 0.5 + i * 0.2 + p.k) % 1);
          var sa = (1 - ph2) * 0.16;
          var sy5 = VH - 26 - ph2 * 110;
          var sxx = Math.sin(G.t * 1.3 + i * 2 + p.ph) * 14 * ph2;
          var sg2 = ctx.createRadialGradient(sxx, sy5, 2, sxx, sy5, 26 + ph2 * 30);
          sg2.addColorStop(0, 'rgba(170,140,255,' + sa + ')');
          sg2.addColorStop(1, 'rgba(170,140,255,0)');
          ctx.fillStyle = sg2;
          ctx.beginPath(); ctx.arc(sxx, sy5, 26 + ph2 * 30, 0, 6.3); ctx.fill();
        }
        ctx.restore();

      } else if (t === 'cable') {
        ctx.strokeStyle = '#06040e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-90, 0); ctx.quadraticCurveTo(0, 60 + p.y * 50, 90, 0); ctx.stroke();
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-60, 0); ctx.quadraticCurveTo(10, 90 + p.y * 40, 80, 0); ctx.stroke();
        ctx.fillStyle = rgba(c0, 0.5);
        ctx.fillRect(-30, 30 + p.y * 20, 3, 3);

      } else {
        /* railing */
        ctx.fillStyle = '#05040c';
        ctx.fillRect(-80, VH - 40, 160, 5);
        ctx.fillRect(-80, VH - 22, 160, 4);
        for (i = -80; i <= 80; i += 40) ctx.fillRect(i - 2, VH - 44, 4, 44);
        ctx.fillStyle = 'rgba(160,90,255,0.16)';
        ctx.fillRect(-80, VH - 40, 160, 1.5);
      }
    }
    ctx.restore();
  }

  function drawTerrain() {
    var l = G.camX - 40, r = G.camX + VW + 40;
    var segs = G.segs;
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (s.x1 < l || s.x0 > r) continue;
      var x0 = s.x0, y0 = s.y0, x1 = s.x1, y1 = s.y1;

      var bg = ctx.createLinearGradient(0, Math.min(y0, y1), 0, VH + 60);
      bg.addColorStop(0, '#1b1334');
      bg.addColorStop(0.14, '#0d0a1b');
      bg.addColorStop(1, '#04030a');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, VH + 80);
      ctx.lineTo(x0, VH + 80);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, VH + 80);
      ctx.lineTo(x0, VH + 80);
      ctx.closePath();
      ctx.clip();
      ctx.strokeStyle = 'rgba(150,100,255,0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      var gx0 = Math.ceil(x0 / 72) * 72;
      for (var gx = gx0; gx < x1; gx += 72) {
        var gy = y0 + (y1 - y0) * ((gx - x0) / (x1 - x0 || 1));
        ctx.moveTo(gx + 0.5, gy + 4);
        ctx.lineTo(gx + 0.5, VH + 80);
      }
      for (var row = 1; row < 9; row++) {
        var ry = Math.min(y0, y1) + 40 * row;
        ctx.moveTo(x0, ry);
        ctx.lineTo(x1, ry);
      }
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(208,155,255,0.98)';
      ctx.lineWidth = 2.4;
      ctx.shadowColor = '#b46bff';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + 1.2);
      ctx.lineTo(x1, y1 + 1.2);
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      var eg = ctx.createLinearGradient(0, Math.min(y0, y1), 0, Math.min(y0, y1) + 26);
      eg.addColorStop(0, 'rgba(160,100,255,0.22)');
      eg.addColorStop(1, 'rgba(160,100,255,0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, y1 + 26);
      ctx.lineTo(x0, y0 + 26);
      ctx.closePath();
      ctx.fill();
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
      var a = (i / G.trail.length) * 0.085;
      drawWolf(ctx, t.x, t.y, {
        phase: t.phase, state: t.state, slope: t.slope,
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
    var st = p.state === 'vault' ? 'vault' : p.sliding ? 'slide' : p.air ? 'air' : 'run';
    if (p.resetPhys) {
      drawWolf(ctx, p.x, p.y, { phase: p.phase, state: st, slope: p.slope, armor: G.armor > 0, scale: 1.08, speed: G.speed, dt: 1 / 120, reset: true });
      p.resetPhys = false;
      return;
    }
    drawWolf(ctx, p.x, p.y, {
      phase: p.phase,
      state: st,
      slope: p.slope,
      armor: G.armor > 0,
      scale: 1.08,
      speed: G.speed,
      dt: 1 / 120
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
    if (G.mode !== 'menu') drawDecor(G.camX, 2);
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
    drawWolf(ctx, p.x, p.y, { phase: G.t * 13, state: 'run', armor: true, scale: 1.08, speed: 320, dt: 1 / 60 });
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
      drawDecor(cam, 0);
      drawDecor(cam, 1);
      drawTerrain();
      drawBlocks();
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

      if (G.slowT > 0) G.slowT -= dt;
      acc += dt * (G.slowT > 0 ? 0.42 : 1);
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
