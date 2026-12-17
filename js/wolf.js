(function () {
  'use strict';

  var GLOW = '#b46bff';
  var PLATE = '#170e2d';
  var SEAM = 'rgba(205,160,255,0.9)';
  var CYAN = '#7fe9ff';
  var BODY = 0.82;

  var TAIL_N = 10, TAIL_SEG = 7.4;
  var SCARF_N = 6, SCARF_SEG = 6.6;
  var P = { tail: null, scarf: null, lx: 0, ly: 0, init: false };

  function frac(v) { return v - Math.floor(v); }

  /* two-bone IK: root -> joint -> end */
  function ik(x0, y0, tx, ty, l1, l2, bend) {
    var dx = tx - x0, dy = ty - y0;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.0001) { dx = 0; dy = 0.0001; d = 0.0001; }
    var dmax = l1 + l2 - 0.05;
    if (d > dmax) { dx *= dmax / d; dy *= dmax / d; d = dmax; }
    var a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    var h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    var mx = x0 + dx * a / d, my = y0 + dy * a / d;
    var nx = -dy / d, ny = dx / d;
    return { kx: mx + nx * h * bend, ky: my + ny * h * bend, fx: x0 + dx, fy: y0 + dy };
  }

  function footAt(phase, off, reach, lift) {
    var u = frac(phase / (Math.PI * 2) + off);
    var tx, ty;
    if (u < 0.4) {
      var k = u / 0.4;
      tx = reach * (1 - 2 * k);
      ty = 0;
    } else {
      var k2 = (u - 0.4) / 0.6;
      var e = k2 * k2 * (3 - 2 * k2);
      tx = -reach + 2 * reach * e;
      ty = -lift * Math.sin(Math.PI * k2);
    }
    return [tx, ty];
  }

  /* ---------- physics chains (tail, scarf) ---------- */

  function makeChain(n, seg, rx, ry, dx, dy) {
    var pts = [];
    for (var i = 0; i < n; i++) {
      pts.push({ x: rx + dx * seg * i, y: ry + dy * seg * i, px: rx + dx * seg * i, py: ry + dy * seg * i });
    }
    return pts;
  }

  function stepChain(pts, seg, rx, ry, dt, o) {
    var g = o.grav, damp = o.damp, wind = o.wind, wave = o.wave, ph = o.phase;
    var i, p;
    for (i = 1; i < pts.length; i++) {
      p = pts[i];
      var vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp;
      p.px = p.x; p.py = p.y;
      p.x += vx + wind * dt * dt * (0.6 + i * 0.08);
      p.y += vy + g * dt * dt + Math.sin(ph * 2 - i * 0.55) * wave * dt * dt;
    }
    pts[0].x = rx; pts[0].y = ry; pts[0].px = rx; pts[0].py = ry;
    for (var it = 0; it < 4; it++) {
      for (var j = 1; j < pts.length; j++) {
        var a = pts[j - 1], b = pts[j];
        var dx = b.x - a.x, dy = b.y - a.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 0.0001;
        var diff = (d - seg) / d;
        if (j === 1) {
          b.x -= dx * diff; b.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.5; a.y += dy * diff * 0.5;
          b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5;
        }
      }
      pts[0].x = rx; pts[0].y = ry;
    }
  }

  /* ---------- wolf ---------- */

  window.drawWolf = function (ctx, x, y, o) {
    o = o || {};
    var phase = o.phase || 0;
    var state = o.state || 'run';
    var armor = o.armor !== false;
    var scale = o.scale || 1;
    var ghost = !!o.ghost;
    var glowCol = ghost ? (o.ghostColor || GLOW) : GLOW;
    var alpha = o.alpha == null ? 1 : o.alpha;
    var S = scale * BODY;
    var dt = o.dt || 1 / 120;
    var tilt = o.slope ? Math.atan(o.slope) : 0;
    if (tilt > 0.45) tilt = 0.45;
    if (tilt < -0.45) tilt = -0.45;

    /* ---- pose ---- */
    var hipY = -58, bob = 0, pitch = 0.2;
    var legs, arms;

    if (state === 'slide') {
      hipY = -32; pitch = -0.45;
      legs = [
        { hx: 2, hy: -32, fx: 36, fy: -2 },
        { hx: -2, hy: -32, fx: -8, fy: -2 }
      ];
      arms = [
        { sx: 6, sy: -48, hx: -20, hy: -6 },
        { sx: 2, sy: -48, hx: 26, hy: -40 }
      ];
    } else if (state === 'air') {
      pitch = 0.32;
      legs = [
        { hx: 2, hy: hipY, fx: 20, fy: -28 },
        { hx: -2, hy: hipY, fx: -24, fy: -14 }
      ];
      arms = [
        { sx: 12, sy: -98, hx: 32, hy: -110 },
        { sx: 8, sy: -98, hx: -12, hy: -80 }
      ];
    } else if (state === 'vault') {
      pitch = 0.6;
      legs = [
        { hx: 2, hy: hipY, fx: 16, fy: -38 },
        { hx: -2, hy: hipY, fx: -16, fy: -26 }
      ];
      arms = [
        { sx: 12, sy: -98, hx: 22, hy: -38 },
        { sx: 8, sy: -98, hx: -12, hy: -80 }
      ];
    } else {
      bob = -Math.abs(Math.cos(phase)) * 3.5;
      pitch = 0.2 + Math.sin(phase * 2) * 0.035;
      var reach = 22, lift = 26;
      var f0 = footAt(phase, 0, reach, lift), f1 = footAt(phase, 0.5, reach, lift);
      legs = [
        { hx: 2, hy: hipY, fx: f0[0], fy: f0[1] },
        { hx: -2, hy: hipY, fx: f1[0], fy: f1[1] }
      ];
      var a1 = -0.85 * Math.cos(phase), a2 = 0.85 * Math.cos(phase);
      arms = [
        { sx: 12, sy: -98, hx: 12 + Math.sin(a1) * 33, hy: -98 + Math.cos(a1) * 33 },
        { sx: 8, sy: -98, hx: 8 + Math.sin(a2) * 33, hy: -98 + Math.cos(a2) * 33 }
      ];
    }

    /* local (body) point -> world point */
    function toWorld(lx, ly) {
      var dx = lx, dy = ly - hipY;
      var c = Math.cos(pitch), s = Math.sin(pitch);
      var rx = dx * c - dy * s, ry = hipY + dx * s + dy * c + bob;
      var ct = Math.cos(tilt), st = Math.sin(tilt);
      return [x + (rx * ct - ry * st) * S, y + (rx * st + ry * ct) * S];
    }

    var tr = toWorld(-8, -62), sr = toWorld(12, -102);

    if (!ghost) {
      if (!P.init || o.reset || Math.abs(x - P.lx) > 500 || Math.abs(y - P.ly) > 500) {
        P.tail = makeChain(TAIL_N, TAIL_SEG * S, tr[0], tr[1], -1, 0.4);
        P.scarf = makeChain(SCARF_N, SCARF_SEG * S, sr[0], sr[1], -1, 0.05);
        P.init = true;
      }
      P.lx = x; P.ly = y;
      var spd = o.speed || 0;
      stepChain(P.tail, TAIL_SEG * S, tr[0], tr[1], dt, { grav: 950, damp: 0.985, wind: -spd * 1.05, wave: 5200, phase: phase });
      stepChain(P.scarf, SCARF_SEG * S, sr[0], sr[1], dt, { grav: 520, damp: 0.98, wind: -spd * 2.1, wave: 6800, phase: phase * 1.3 });
    }

    var TAIL_W = [12, 12, 11, 9.5, 8, 6.5, 5, 3.5, 2.2, 1.2];
    var SCARF_W = [10, 10, 9, 8, 6.5, 4.5];

    function drawChains(mode) {
      var pts, widths, i;
      if (P.tail) {
        pts = P.tail; widths = TAIL_W;
        if (mode === 'glow') { ctx.strokeStyle = glowCol; ctx.shadowColor = glowCol; ctx.shadowBlur = ghost ? 9 : 16; }
        else if (mode === 'dark') { ctx.strokeStyle = '#0c0818'; ctx.shadowBlur = 0; }
        else { ctx.strokeStyle = 'rgba(190,150,255,0.26)'; ctx.shadowBlur = 0; }
        ctx.lineCap = 'round';
        for (i = 1; i < pts.length; i++) {
          ctx.lineWidth = widths[i - 1] * S;
          ctx.beginPath();
          ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
          ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        }
      }
      if (P.scarf) {
        pts = P.scarf; widths = SCARF_W;
        if (mode === 'glow') { ctx.strokeStyle = '#ff5ec4'; ctx.shadowColor = '#ff3ea5'; ctx.shadowBlur = ghost ? 8 : 14; }
        else if (mode === 'dark') { ctx.strokeStyle = '#2e1348'; ctx.shadowBlur = 0; }
        else { ctx.strokeStyle = 'rgba(255,150,220,0.4)'; ctx.shadowBlur = 0; }
        ctx.lineCap = 'round';
        for (i = 1; i < pts.length; i++) {
          ctx.lineWidth = widths[i - 1] * S;
          ctx.beginPath();
          ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
          ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        }
      }
    }

    function seg(x1, y1, x2, y2, w) {
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    function tuft(ax, ay, bx, by, cx2, cy2) {
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.lineTo(cx2, cy2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    var nearArm = null, nearLeg = null;

    function drawLeg(l, w) {
      var r = ik(l.hx, l.hy, l.fx, l.fy, 30, 30, -1);
      seg(l.hx, l.hy, r.kx, r.ky, w);
      seg(r.kx, r.ky, r.fx, r.fy, w * 0.78);
      ctx.beginPath();
      ctx.ellipse(r.fx + 3.5, r.fy - 2, 8, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return r;
    }

    function drawArm(a, w) {
      var r = ik(a.sx, a.sy, a.hx, a.hy, 18, 17, 1);
      seg(a.sx, a.sy, r.kx, r.ky, w);
      seg(r.kx, r.ky, r.fx, r.fy, w * 0.8);
      ctx.beginPath();
      ctx.arc(r.fx, r.fy, w * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return r;
    }

    function silhouette() {
      drawArm(arms[1], 7.5);
      drawLeg(legs[1], 8.5);

      /* torso: slim waist, deep chest */
      ctx.beginPath();
      ctx.moveTo(-8, -55);
      ctx.bezierCurveTo(-11, -70, -7, -88, 0, -98);
      ctx.bezierCurveTo(5, -104, 15, -105, 21, -100);
      ctx.bezierCurveTo(26, -93, 24, -80, 18, -70);
      ctx.bezierCurveTo(14, -63, 10, -56, 6, -52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      /* chest fur */
      tuft(22, -86, 28, -75, 19, -79);

      /* neck */
      seg(13, -98, 20, -110, 10);

      /* ears: narrow, swept back */
      tuft(10, -116, 4, -132, 17, -121);
      tuft(17, -119, 21, -135, 27, -116);

      /* head + long snout */
      ctx.beginPath();
      ctx.moveTo(11, -113);
      ctx.bezierCurveTo(10, -123, 20, -127, 29, -121);
      ctx.lineTo(44, -112);
      ctx.quadraticCurveTo(48, -109, 43, -107);
      ctx.lineTo(31, -106);
      ctx.quadraticCurveTo(19, -104, 13, -106);
      ctx.quadraticCurveTo(9, -108, 11, -113);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      nearLeg = drawLeg(legs[0], 10);
      nearArm = drawArm(arms[0], 9);
    }

    function bodyTransform() {
      ctx.translate(x, y);
      ctx.rotate(tilt);
      ctx.scale(S, S);
      ctx.translate(0, hipY + bob);
      ctx.rotate(pitch);
      ctx.translate(0, -hipY);
    }

    ctx.save();
    ctx.globalAlpha = alpha;

    /* pass 1: glow (chains + body) */
    drawChains('glow');
    ctx.save();
    bodyTransform();
    ctx.fillStyle = glowCol;
    ctx.strokeStyle = glowCol;
    ctx.shadowColor = glowCol;
    ctx.shadowBlur = ghost ? 9 : 16;
    ctx.lineJoin = 'round';
    silhouette();
    ctx.restore();

    if (ghost) { ctx.restore(); return; }

    /* pass 2: dark silhouette with a violet gradient */
    drawChains('dark');
    ctx.save();
    bodyTransform();
    var bodyGrad = ctx.createLinearGradient(0, -140, 0, 0);
    bodyGrad.addColorStop(0, '#241744');
    bodyGrad.addColorStop(0.45, '#100a1e');
    bodyGrad.addColorStop(1, '#05030a');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = bodyGrad;
    ctx.shadowBlur = 0;
    ctx.lineJoin = 'round';
    silhouette();

    /* rim light: back, head top, ear */
    ctx.strokeStyle = 'rgba(200,165,255,0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-7, -90);
    ctx.bezierCurveTo(-5, -97, -1, -101, 5, -103);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(11, -120);
    ctx.quadraticCurveTo(19, -127, 29, -121);
    ctx.stroke();

    /* pass 3: armor + details */
    if (armor) {
      ctx.strokeStyle = SEAM;
      ctx.fillStyle = PLATE;
      ctx.lineWidth = 1.5;
      ctx.shadowColor = 'rgba(120,225,255,0.85)';
      ctx.shadowBlur = 6;

      /* helmet cap: thin band along the skull */
      ctx.beginPath();
      ctx.moveTo(12, -117);
      ctx.quadraticCurveTo(17, -127, 30, -122);
      ctx.lineTo(28, -119);
      ctx.quadraticCurveTo(19, -121, 15, -112);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      /* visor line on the snout */
      ctx.beginPath();
      ctx.moveTo(32, -119);
      ctx.lineTo(42, -111);
      ctx.stroke();

      /* chest seam */
      ctx.beginPath();
      ctx.moveTo(20, -100);
      ctx.quadraticCurveTo(24, -84, 17, -66);
      ctx.stroke();

      /* shoulder pauldron */
      ctx.beginPath();
      ctx.moveTo(3, -102);
      ctx.quadraticCurveTo(12, -112, 22, -102);
      ctx.quadraticCurveTo(20, -92, 11, -90);
      ctx.quadraticCurveTo(4, -93, 3, -102);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      /* spine plates */
      ctx.beginPath();
      ctx.moveTo(-3, -95); ctx.lineTo(-9, -102); ctx.lineTo(0, -99);
      ctx.moveTo(1, -85); ctx.lineTo(-5, -92); ctx.lineTo(4, -89);
      ctx.moveTo(5, -75); ctx.lineTo(-1, -82); ctx.lineTo(8, -79);
      ctx.stroke();

      /* forearm guard */
      if (nearArm) {
        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = 'rgba(190,140,255,0.55)';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(nearArm.kx + (nearArm.fx - nearArm.kx) * 0.2, nearArm.ky + (nearArm.fy - nearArm.ky) * 0.2);
        ctx.lineTo(nearArm.kx + (nearArm.fx - nearArm.kx) * 0.82, nearArm.ky + (nearArm.fy - nearArm.ky) * 0.82);
        ctx.stroke();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = SEAM;
      }

      /* shin guard */
      if (nearLeg) {
        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = 'rgba(190,140,255,0.5)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(nearLeg.kx + (nearLeg.fx - nearLeg.kx) * 0.15, nearLeg.ky + (nearLeg.fy - nearLeg.ky) * 0.15);
        ctx.lineTo(nearLeg.kx + (nearLeg.fx - nearLeg.kx) * 0.8, nearLeg.ky + (nearLeg.fy - nearLeg.ky) * 0.8);
        ctx.stroke();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = SEAM;
      }
    }

    /* eye */
    ctx.shadowBlur = 0;
    ctx.fillStyle = armor ? 'rgba(120,225,255,0.2)' : 'rgba(255,140,215,0.2)';
    ctx.beginPath();
    ctx.arc(27, -113, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = armor ? CYAN : '#ff8fd6';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(27, -113, 2.3, 1.2, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* chain details: tail ring + tip glow */
    drawChains('detail');
    if (P.tail && P.tail.length > 2) {
      var a = P.tail[1], b = P.tail[2];
      var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / d, ny = dx / d, rr = 7.5 * S;
      ctx.save();
      ctx.strokeStyle = SEAM;
      ctx.lineWidth = 2.2 * S;
      ctx.shadowColor = 'rgba(120,225,255,0.85)';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(a.x - nx * rr, a.y - ny * rr);
      ctx.lineTo(a.x + nx * rr, a.y + ny * rr);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  };
})();
