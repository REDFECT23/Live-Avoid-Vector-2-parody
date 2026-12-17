(function () {
  'use strict';

  var DARK = '#07040d';
  var GLOW = '#b46bff';
  var PLATE = '#170e2d';
  var SEAM = 'rgba(205,160,255,0.9)';
  var CYAN = '#7fe9ff';
  var BODY = 0.8;

  function frac(v) { return v - Math.floor(v); }

  /* two-bone IK: root -> knee -> foot */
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

  window.drawWolf = function (ctx, x, y, o) {
    o = o || {};
    var phase = o.phase || 0;
    var air = !!o.air;
    var crouch = !!o.crouch;
    var mantle = !!o.mantle;
    var armor = o.armor !== false;
    var scale = o.scale || 1;
    var ghost = !!o.ghost;
    var glowCol = ghost ? (o.ghostColor || GLOW) : GLOW;
    var alpha = o.alpha == null ? 1 : o.alpha;

    var bob = 0, leanY = 0, pitch = 0;
    if (crouch) { leanY = 30; pitch = -0.03; }
    else if (air) { leanY = 2; pitch = -0.1; }
    else if (mantle) { leanY = 0; pitch = -0.2; }
    else {
      bob = -Math.abs(Math.sin(phase)) * 3.4;
      pitch = Math.sin(phase * 2) * 0.045;
    }

    var frontNear = null;

    function seg(x1, y1, x2, y2, w) {
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    function footTarget(off, reach, lift, neutralX, rootX, kind) {
      if (crouch) return [neutralX - 6, -1];
      if (air) return kind === 'front' ? [rootX + 26, -16] : [rootX - 30, -8];
      if (mantle) return kind === 'front' ? [rootX + 4, -52] : [rootX - 22, -4];
      var u = frac(phase / (Math.PI * 2) + off);
      var tx, ty;
      if (u < 0.55) {
        var k = u / 0.55;
        tx = reach * (1 - 2 * k);
        ty = 0;
      } else {
        var k2 = (u - 0.55) / 0.45;
        var e = k2 * k2 * (3 - 2 * k2);
        tx = -reach + 2 * reach * e;
        ty = -Math.sin(Math.PI * k2) * lift;
      }
      return [rootX + tx, ty];
    }

    function drawLeg(rootX, rootY, off, reach, lift, neutralX, l1, l2, bend, w, kind) {
      var t = footTarget(off, reach, lift, neutralX, rootX, kind);
      var r = ik(rootX, rootY, t[0], t[1], l1, l2, bend);
      seg(rootX, rootY, r.kx, r.ky, w);
      seg(r.kx, r.ky, r.fx, r.fy, w * 0.78);
      ctx.beginPath();
      ctx.ellipse(r.fx + 2, r.fy - 1.5, 5.4, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return r;
    }

    function tailPoints() {
      var pts = [];
      var px = -32, py = -56;
      var wave = crouch ? 0.035 : (air ? 0.05 : 0.13);
      var ang = crouch ? Math.PI + 0.05 : (air ? Math.PI + 0.15 : Math.PI + 0.3);
      for (var i = 0; i < 9; i++) {
        ang += (crouch ? 0.0 : (air ? 0.04 : (i < 5 ? 0.16 : 0.22))) +
          Math.sin(phase * 0.85 - i * 0.6) * wave;
        px += Math.cos(ang) * 7.6;
        py += Math.sin(ang) * 7.6;
        pts.push([px, py, ang]);
      }
      return pts;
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

    function silhouette() {
      /* far legs */
      drawLeg(-25, -46, 0.5, 26, 16, -27, 26, 27, -1, 7.5, 'back');
      drawLeg(17, -45, 0.0, 24, 15, 18, 23, 25, 1, 7.5, 'front');

      /* tail */
      var tp = tailPoints();
      var widths = [12, 12.5, 11.5, 10, 8.5, 7, 5.5, 4, 2.5];
      var lx = -32, ly = -56;
      for (var i = 0; i < tp.length; i++) {
        seg(lx, ly, tp[i][0], tp[i][1], widths[i]);
        lx = tp[i][0]; ly = tp[i][1];
      }

      /* torso: deep chest, tucked waist */
      ctx.beginPath();
      ctx.moveTo(28, -54);
      ctx.bezierCurveTo(22, -65, 4, -65, -8, -61);
      ctx.bezierCurveTo(-20, -59, -30, -57, -34, -50);
      ctx.bezierCurveTo(-36, -44, -31, -40, -23, -40);
      ctx.bezierCurveTo(-15, -40, -8, -47, 0, -47);
      ctx.bezierCurveTo(10, -47, 16, -38, 24, -38);
      ctx.bezierCurveTo(29, -40, 30, -48, 28, -54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      /* chest fur */
      tuft(25, -47, 29, -34, 19, -40);

      /* neck */
      ctx.beginPath();
      ctx.moveTo(14, -61);
      ctx.bezierCurveTo(22, -74, 31, -82, 40, -88);
      ctx.lineTo(47, -77);
      ctx.bezierCurveTo(38, -72, 32, -62, 28, -50);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      /* ears (behind head top) */
      tuft(36, -90, 37, -112, 45, -95);
      tuft(45, -96, 50, -113, 56, -92);

      /* head + snout */
      ctx.beginPath();
      ctx.moveTo(35, -88);
      ctx.quadraticCurveTo(43, -97, 53, -92);
      ctx.lineTo(73, -82);
      ctx.quadraticCurveTo(77, -79, 72, -77);
      ctx.lineTo(61, -77);
      ctx.lineTo(57, -72);
      ctx.quadraticCurveTo(46, -69, 39, -76);
      ctx.quadraticCurveTo(33, -81, 35, -88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      /* near legs */
      drawLeg(-20, -45, 0.0, 27, 17, -23, 26, 27, -1, 8.5, 'back');
      frontNear = drawLeg(18, -45, 0.5, 25, 16, 20, 23, 25, 1, 8.5, 'front');
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * BODY, scale * BODY);
    ctx.globalAlpha = alpha;

    /* pass 1: glow */
    ctx.save();
    ctx.translate(0, (leanY + bob) / BODY);
    ctx.rotate(pitch);
    ctx.fillStyle = glowCol;
    ctx.strokeStyle = glowCol;
    ctx.shadowColor = glowCol;
    ctx.shadowBlur = ghost ? 9 : 16;
    ctx.lineJoin = 'round';
    silhouette();
    ctx.restore();

    if (ghost) { ctx.restore(); return; }

    /* pass 2: dark silhouette with a soft violet gradient */
    ctx.save();
    ctx.translate(0, (leanY + bob) / BODY);
    ctx.rotate(pitch);
    var bodyGrad = ctx.createLinearGradient(0, -112, 0, 0);
    bodyGrad.addColorStop(0, '#221540');
    bodyGrad.addColorStop(0.4, '#100a1e');
    bodyGrad.addColorStop(1, '#05030a');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = bodyGrad;
    ctx.shadowBlur = 0;
    ctx.lineJoin = 'round';
    silhouette();

    /* rim light along the back and head */
    ctx.strokeStyle = 'rgba(200,165,255,0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-31, -56);
    ctx.bezierCurveTo(-20, -60, -8, -62, 4, -64);
    ctx.bezierCurveTo(14, -66, 22, -63, 27, -55);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(36, -88);
    ctx.quadraticCurveTo(43, -96, 52, -92);
    ctx.stroke();
    ctx.restore();

    /* pass 3: armor + details */
    ctx.save();
    ctx.translate(0, (leanY + bob) / BODY);
    ctx.rotate(pitch);

    if (armor) {
      ctx.strokeStyle = SEAM;
      ctx.fillStyle = PLATE;
      ctx.lineWidth = 1.5;
      ctx.shadowColor = 'rgba(120,225,255,0.85)';
      ctx.shadowBlur = 6;

      /* shoulder pauldron: a curved plate on the shoulder */
      ctx.beginPath();
      ctx.moveTo(8, -54);
      ctx.quadraticCurveTo(18, -65, 29, -54);
      ctx.quadraticCurveTo(27, -45, 18, -43);
      ctx.quadraticCurveTo(10, -46, 8, -54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      /* helmet cap */
      ctx.beginPath();
      ctx.moveTo(35, -90);
      ctx.quadraticCurveTo(45, -101, 57, -92);
      ctx.lineTo(54, -87);
      ctx.quadraticCurveTo(45, -94, 38, -86);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(57, -91);
      ctx.lineTo(63, -84);
      ctx.stroke();

      /* chest plate seam */
      ctx.beginPath();
      ctx.moveTo(27, -60);
      ctx.quadraticCurveTo(31, -46, 26, -36);
      ctx.stroke();

      /* spine plates */
      ctx.beginPath();
      ctx.moveTo(-22, -61);
      ctx.lineTo(-17, -69);
      ctx.lineTo(-12, -62);
      ctx.moveTo(-8, -63);
      ctx.lineTo(-3, -70);
      ctx.lineTo(2, -62);
      ctx.moveTo(7, -62);
      ctx.lineTo(11, -68);
      ctx.lineTo(15, -61);
      ctx.stroke();

      /* tail ring */
      var tp2 = tailPoints();
      if (tp2.length > 2) {
        var p2 = tp2[1];
        var rx = Math.cos(p2[2] + Math.PI / 2) * 7, ry = Math.sin(p2[2] + Math.PI / 2) * 7;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p2[0] - rx, p2[1] - ry);
        ctx.lineTo(p2[0] + rx, p2[1] + ry);
        ctx.stroke();
      }

      /* forearm guard */
      if (frontNear) {
        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = 'rgba(190,140,255,0.55)';
        ctx.lineWidth = 9;
        ctx.beginPath();
        var mx = frontNear.kx + (frontNear.fx - frontNear.kx) * 0.25;
        var my = frontNear.ky + (frontNear.fy - frontNear.ky) * 0.25;
        ctx.moveTo(mx, my);
        ctx.lineTo(frontNear.kx + (frontNear.fx - frontNear.kx) * 0.8, frontNear.ky + (frontNear.fy - frontNear.ky) * 0.8);
        ctx.stroke();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = SEAM;
      }
    }

    /* eye */
    ctx.shadowBlur = 0;
    ctx.fillStyle = armor ? 'rgba(120,225,255,0.22)' : 'rgba(255,140,215,0.22)';
    ctx.beginPath();
    ctx.arc(52, -86, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = armor ? CYAN : '#ff8fd6';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(52, -86, 2.4, 1.3, -0.35, 0, Math.PI * 2);
    ctx.fill();

    /* chest core */
    ctx.fillStyle = 'rgba(180,107,255,0.95)';
    ctx.shadowColor = '#b46bff';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(20, -47, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  };
})();
