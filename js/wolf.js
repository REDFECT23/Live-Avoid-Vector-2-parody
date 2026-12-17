(function () {
  'use strict';

  var GLOW = '#b46bff';
  var DARK = '#07040d';

  function vec(a, r) { return [Math.sin(a) * r, Math.cos(a) * r]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1]]; }

  function trace(ctx, p) {
    var pts = p.pts;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (p.k === 'poly') ctx.closePath();
  }

  function limb(root, a1, l1, a2, l2, foot) {
    var knee = add(root, vec(a1, l1));
    var ankle = add(knee, vec(a2, l2));
    var toe = add(ankle, foot);
    return [root, knee, ankle, toe];
  }

  function build(o) {
    var ph = o.phase || 0;
    var air = !!o.air;
    var crouch = !!o.crouch;
    var parts = [];

    var bob = (air || crouch) ? 0 : Math.abs(Math.sin(ph)) * 1.6;
    var hipX = -2, hipY = -32 - bob;
    var shX = 2, shY = -52 - bob;

    if (crouch) {
      hipX = -8; hipY = -16;
      shX = 4; shY = -31;
    }

    var hx = shX + 6, hy = shY - 8;
    var headScale = 0.64;

    /* ---- tail ---- */
    var sway = Math.sin(ph * 0.85 + 0.4) * 0.5;
    var lift = crouch ? 0 : (air ? 1.5 : 1);
    var t0 = [hipX - 5, hipY + 2];
    var t1 = [hipX - 13, hipY + 7];
    var t2 = [hipX - 20, hipY + 3 - lift * 2 + sway * 3];
    var t3 = [hipX - 26, hipY - 7 - lift * 3 + sway * 5];
    var t4 = [hipX - 27, hipY - 15 - lift * 3 + sway * 7];
    parts.push({ k: 'seg', pts: [t0, t1], w: 7.5 });
    parts.push({ k: 'seg', pts: [t1, t2], w: 6 });
    parts.push({ k: 'seg', pts: [t2, t3, t4], w: 4 });

    /* ---- back leg ---- */
    var backRoot = [hipX - 3, hipY + 1];
    var bTh, bKb;
    if (crouch) { bTh = -1.05; bKb = 0.35; }
    else if (air) { bTh = -1.0; bKb = 0.4; }
    else {
      var sb = Math.sin(ph + Math.PI);
      var cb = Math.cos(ph + Math.PI);
      bTh = sb * 0.82 + 0.12;
      bKb = 0.28 + Math.max(0, cb) * 1.75;
    }
    parts.push({ k: 'seg', pts: limb(backRoot, bTh, 17, bTh - bKb, 16, [6, 1]), w: 6.4 });

    /* ---- back arm ---- */
    var bSho = [shX - 4, shY + 2];
    var bArm, bBend;
    if (crouch) { bArm = -1.95; bBend = 0.5; }
    else if (air) { bArm = -1.35; bBend = 0.7; }
    else { bArm = -Math.sin(ph + Math.PI) * 0.7; bBend = 1.45; }
    parts.push({ k: 'seg', pts: limb(bSho, bArm, 13, bArm + bBend, 12, [4, 0]), w: 4.4 });

    /* ---- haunch ---- */
    parts.push({ k: 'seg', pts: [[hipX - 2, hipY + 1], [hipX + 3, hipY + 1]], w: 12 });

    /* ---- torso ---- */
    parts.push({
      k: 'poly',
      pts: [
        [hipX - 6, hipY + 6],
        [hipX + 6, hipY + 2],
        [shX + 5, shY + 3],
        [shX + 3, shY - 2],
        [shX - 5, shY + 1],
        [hipX - 7, hipY - 1]
      ]
    });

    /* ---- front leg ---- */
    var frontRoot = [hipX + 4, hipY + 1];
    var fTh, fKb;
    if (crouch) { fTh = 1.55; fKb = 2.0; }
    else if (air) { fTh = 1.25; fKb = 1.65; }
    else {
      var sf = Math.sin(ph);
      var cf = Math.cos(ph);
      fTh = sf * 0.82 + 0.12;
      fKb = 0.28 + Math.max(0, cf) * 1.75;
    }
    parts.push({ k: 'seg', pts: limb(frontRoot, fTh, 17, fTh - fKb, 16, [7, 1]), w: 6.8 });

    /* ---- front arm ---- */
    var fSho = [shX + 4, shY + 2];
    var fArm, fBend;
    if (crouch) { fArm = 1.75; fBend = 0.4; }
    else if (air) { fArm = 1.6; fBend = 0.5; }
    else { fArm = -Math.sin(ph) * 0.7; fBend = 1.5; }
    parts.push({ k: 'seg', pts: limb(fSho, fArm, 13, fArm + fBend, 12, [4, 0]), w: 4.6 });

    /* ---- shoulder tuft ---- */
    parts.push({ k: 'poly', pts: [[shX - 3, shY - 2], [shX - 11, shY + 6], [shX - 2, shY + 5]] });

    /* ---- neck ---- */
    parts.push({ k: 'seg', pts: [[shX + 1, shY - 4], [hx - 5, hy + 6]], w: 7.5 });

    /* ---- head ---- */
    var HEAD = [
      [-8, 5], [-11, -3], [-10, -12], [-16, -22], [-5, -14],
      [-1, -22], [5, -13], [12, -8], [22, -3], [22, 2],
      [12, 4], [6, 7], [-3, 9], [-8, 7]
    ];
    var headPts = HEAD.map(function (p) {
      return [hx + p[0] * headScale, hy + p[1] * headScale];
    });
    parts.push({ k: 'poly', pts: headPts });

    return {
      parts: parts,
      eye: [hx + 8 * headScale, hy - 3 * headScale],
      core: [shX + 1, shY + 10]
    };
  }

  function draw(ctx, x, y, o) {
    o = o || {};
    var built = build(o);
    var parts = built.parts;
    var i, p;

    ctx.save();
    ctx.translate(x, y);
    if (o.scale) ctx.scale(o.scale, o.scale);
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (o.ghost) {
      var g = o.ghostColor || 'rgba(160,90,255,0.55)';
      ctx.fillStyle = g;
      ctx.strokeStyle = g;
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        ctx.beginPath();
        trace(ctx, p);
        if (p.k === 'poly') ctx.fill();
        else { ctx.lineWidth = p.w; ctx.stroke(); }
      }
      ctx.restore();
      return;
    }

    /* glow rim */
    ctx.shadowColor = 'rgba(165,85,255,0.85)';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = GLOW;
    ctx.fillStyle = GLOW;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      ctx.beginPath();
      trace(ctx, p);
      if (p.k === 'poly') {
        ctx.lineWidth = 3.4;
        ctx.stroke();
        ctx.fill();
      } else {
        ctx.lineWidth = p.w + 3.4;
        ctx.stroke();
      }
    }

    /* dark body */
    ctx.shadowBlur = 0;
    ctx.strokeStyle = DARK;
    ctx.fillStyle = DARK;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      ctx.beginPath();
      trace(ctx, p);
      if (p.k === 'poly') ctx.fill();
      else { ctx.lineWidth = p.w; ctx.stroke(); }
    }

    /* chest core */
    var cg = ctx.createRadialGradient(built.core[0], built.core[1], 0, built.core[0], built.core[1], 9);
    cg.addColorStop(0, 'rgba(236,214,255,0.75)');
    cg.addColorStop(0.35, 'rgba(185,115,255,0.35)');
    cg.addColorStop(1, 'rgba(150,70,255,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(built.core[0], built.core[1], 9, 0, Math.PI * 2);
    ctx.fill();

    /* eye */
    ctx.shadowColor = '#d9b3ff';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#f2e6ff';
    ctx.beginPath();
    ctx.ellipse(built.eye[0], built.eye[1], 1.8, 1.15, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.restore();
  }

  window.drawWolf = draw;
})();
