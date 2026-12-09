/* Clutch Lab · UI controller & ISO 128 parametric canvas renderer.
   Colours come exclusively from CSS tokens via getComputedStyle (no hex/rgb literals).
   Canvas typography uses "Iosevka Charon Mono" / "Iosevka Charon" (never VT323). */
(function () {
  'use strict';

  const M = window.ClutchModel;
  const $ = id => document.getElementById(id);
  const MONO = '"Iosevka Charon Mono", ui-monospace, monospace';
  const SUB = '"Iosevka Charon", ui-sans-serif, sans-serif';

  const fmt = (v, dp = 1) => {
    if (!Number.isFinite(v)) return '∞';
    const s = (Math.abs(v) < 1e-12 ? 0 : v).toFixed(dp);
    return s.replace('-', '−');
  };

  function token(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function palette() {
    return {
      paper: token('--draw-paper'),
      grid: token('--draw-grid'),
      ink: token('--draw-ink'),
      soft: token('--draw-ink-soft'),
      dim: token('--draw-dim'),
      fill: token('--draw-part-fill'),
      panel: token('--bg-panel'),
      accent: token('--accent'),
      ok: token('--st-ok'),
      fail: token('--st-fail'),
      warn: token('--st-warn'),
      info: token('--st-info')
    };
  }

  /* ---------- Application state ---------- */
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    view: 'types',
    playing: !reducedMotion,
    // Tab 1 · Types
    typeId: 'claw',
    typesMode: '3d',
    cutaway: true,
    exploded: false,
    camYaw: 1.12,
    camPitch: 0.24,
    camZoom: 1.0,
    tEngaged: true,
    tRpm1: 600,
    tLoad: 60,
    tCap: 140,
    tOverrun: false,
    tPinIntact: true,
    // Smooth animation variables
    theta1: 0,
    theta2: 0,
    animEngage: 1,
    animLift: 0,
    animShear: 0,
    animExplode: 0,
    slipPhase: 0,
    // Tab 2 · Friction torque
    friction: {
      type: 'plate', mu: 0.32, F: 4800, ri: 75, ro: 120, z: 2,
      alphaDeg: 12, Tdemand: 180, K: 1.5, pAllow: 0.35
    },
    // Tab 3 · Engagement
    engagement: {
      n1: 1500, n20: 0, J2: 0.80, Tc: 160, TL: 40, tr: 0.00,
      mPlate: 4.5, cPlate: 460, dTLimit: 40
    },
    // Tab 4 · Automatic & overload
    autoMode: 'centrifugal',
    centrifugal: { n: 4, mu: 0.35, rd: 90, m: 0.40, rg: 65, Fspring: 220, nRun: 1750, Tload: 55 },
    shearpin: { tauU: 320, d: 6.0, R: 65, nPlanes: 2, Ttarget: 1100 },
    slip: { mu: 0.28, F: 2400, z: 2, ri: 45, ro: 75, Tnom: 55, TmaxDrive: 110, nSlip: 900 }
  };

  const FRICTION_PRESETS = [
    { type: 'plate', mu: 0.32, F: 4800, ri: 75, ro: 120, z: 2, alphaDeg: 12, Tdemand: 180, K: 1.5, pAllow: 0.35 },
    { type: 'plate', mu: 0.11, F: 6000, ri: 55, ro: 90, z: 6, alphaDeg: 12, Tdemand: 180, K: 1.5, pAllow: 1.20 },
    { type: 'cone', mu: 0.22, F: 2400, ri: 80, ro: 115, z: 1, alphaDeg: 14, Tdemand: 130, K: 1.5, pAllow: 0.40 },
    { type: 'plate', mu: 0.25, F: 7500, ri: 45, ro: 72, z: 1, alphaDeg: 12, Tdemand: 140, K: 1.5, pAllow: 0.45 }
  ];

  const ENGAGEMENT_PRESETS = [
    { n1: 1500, n20: 0, J2: 0.80, Tc: 160, TL: 40, tr: 0.00, mPlate: 4.5, cPlate: 460, dTLimit: 40 },
    { n1: 1500, n20: 0, J2: 0.80, Tc: 160, TL: 40, tr: 0.40, mPlate: 4.5, cPlate: 460, dTLimit: 40 },
    { n1: 1800, n20: 0, J2: 2.60, Tc: 180, TL: 60, tr: 0.20, mPlate: 3.0, cPlate: 460, dTLimit: 35 },
    { n1: 1500, n20: 0, J2: 0.80, Tc: 60, TL: 80, tr: 0.10, mPlate: 4.5, cPlate: 460, dTLimit: 40 }
  ];

  /* ---------- Canvas setup & ISO 128 drawing primitives ---------- */

  function prepCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w <= 0 || h <= 0) return null;
    const rw = Math.round(w * dpr);
    const rh = Math.round(h * dpr);
    if (canvas.width !== rw || canvas.height !== rh) {
      canvas.width = rw;
      canvas.height = rh;
    }
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const C = palette();
    g.fillStyle = C.paper;
    g.fillRect(0, 0, w, h);
    // Blueprint grid
    g.strokeStyle = C.grid;
    g.lineWidth = 1;
    for (let x = 0.5; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0.5; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    return { g, w, h, C };
  }

  function centerLine(g, x1, y1, x2, y2, C) {
    g.save();
    g.strokeStyle = C.dim;
    g.lineWidth = 1;
    g.setLineDash([14, 4, 2, 4]);
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
    g.restore();
  }

  function hatchPoly(g, pts, C, angleDeg = 45, spacing = 7, color = null, alpha = 0.45) {
    if (!pts.length) return;
    g.save();
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
    g.fillStyle = C.fill;
    g.fill();
    g.clip();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of pts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const span = Math.hypot(maxX - minX, maxY - minY) + spacing * 2;
    g.translate(cx, cy);
    g.rotate((angleDeg * Math.PI) / 180);
    g.strokeStyle = color || C.dim;
    g.globalAlpha = alpha;
    g.lineWidth = 0.85;
    g.beginPath();
    for (let x = -span; x <= span; x += spacing) {
      g.moveTo(x, -span);
      g.lineTo(x, span);
    }
    g.stroke();
    g.restore();
  }

  function hatchRect(g, x, y, w, h, C, angleDeg = 45, spacing = 7, strokeColor = null, lineW = 1.6, hatchColor = null) {
    const pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    hatchPoly(g, pts, C, angleDeg, spacing, hatchColor || C.dim, 0.48);
    g.save();
    g.strokeStyle = strokeColor || C.ink;
    g.lineWidth = lineW;
    g.strokeRect(x, y, w, h);
    g.restore();
  }

  function drawFrictionLining(g, x, y, w, h, C, highlight) {
    // Cross-hatched friction lining pad
    const pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    hatchPoly(g, pts, C, 45, 5, highlight ? C.accent : C.soft, highlight ? 0.7 : 0.45);
    hatchPoly(g, pts, C, -45, 5, highlight ? C.accent : C.soft, highlight ? 0.7 : 0.45);
    g.save();
    g.strokeStyle = highlight ? C.accent : C.ink;
    g.lineWidth = highlight ? 1.8 : 1.3;
    g.strokeRect(x, y, w, h);
    g.restore();
  }

  function drawSpring(g, x1, y1, x2, y2, coils, amp, color, lw = 1.4) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 4) return;
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;
    g.save();
    g.strokeStyle = color;
    g.lineWidth = lw;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(x1, y1);
    const lead = Math.min(6, len * 0.12);
    g.lineTo(x1 + ux * lead, y1 + uy * lead);
    const usable = len - 2 * lead;
    const segs = coils * 2;
    for (let i = 0; i < segs; i++) {
      const f = (i + 0.5) / segs;
      const side = i % 2 === 0 ? 1 : -1;
      const px = x1 + ux * (lead + f * usable) + nx * amp * side;
      const py = y1 + uy * (lead + f * usable) + ny * amp * side;
      g.lineTo(px, py);
    }
    g.lineTo(x2 - ux * lead, y2 - uy * lead);
    g.lineTo(x2, y2);
    g.stroke();
    g.restore();
  }

  function drawLabelPatch(g, text, x, y, C, color = null, align = 'center', fontSize = 11) {
    g.save();
    g.font = `600 ${fontSize}px ${MONO}`;
    const tw = g.measureText(text).width;
    const padX = 5, h = fontSize + 6;
    let rx = x - tw / 2 - padX;
    if (align === 'left') rx = x - padX;
    else if (align === 'right') rx = x - tw - padX;
    g.fillStyle = C.paper;
    g.fillRect(rx, y - h / 2, tw + padX * 2, h);
    g.fillStyle = color || C.ink;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillText(text, x, y);
    g.restore();
  }

  function drawArrowHead(g, x, y, angle, size, color) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-size, -size * 0.45);
    g.lineTo(-size, size * 0.45);
    g.closePath();
    g.fill();
    g.restore();
  }

  function drawDimLine(g, x1, y1, x2, y2, label, C, offset = 0, color = null) {
    const col = color || C.accent;
    g.save();
    g.strokeStyle = col;
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
    const ang = Math.atan2(y2 - y1, x2 - x1);
    drawArrowHead(g, x2, y2, ang, 7, col);
    drawArrowHead(g, x1, y1, ang + Math.PI, 7, col);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    drawLabelPatch(g, label, mx + nx * offset, my + ny * offset, C, col, 'center', 10.5);
    g.restore();
  }

  function drawShaft(g, x1, x2, cy, r, theta, C, highlight, labelSide) {
    g.save();
    g.fillStyle = C.fill;
    g.fillRect(x1, cy - r, x2 - x1, 2 * r);
    // Rotating cylindrical surface stripes (true sine projection of shaft spin)
    g.save();
    g.beginPath();
    g.rect(x1, cy - r, x2 - x1, 2 * r);
    g.clip();
    const nStripes = 6;
    for (let i = 0; i < nStripes; i++) {
      const phi = theta + (i * 2 * Math.PI) / nStripes;
      const cosP = Math.cos(phi);
      if (cosP < 0) continue; // back side of cylinder
      const sy = cy + Math.sin(phi) * r * 0.92;
      g.strokeStyle = highlight ? C.accent : C.dim;
      g.globalAlpha = 0.18 + 0.45 * cosP;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(x1 + 2, sy);
      g.lineTo(x2 - 2, sy);
      g.stroke();
    }
    g.restore();

    // Solid ISO outline
    g.strokeStyle = highlight ? C.accent : C.ink;
    g.lineWidth = highlight ? 2.0 : 1.7;
    g.strokeRect(x1, cy - r, x2 - x1, 2 * r);

    // Torque flow chevrons inside shaft if active
    if (highlight && Math.abs(x2 - x1) > 45) {
      g.strokeStyle = C.accent;
      g.globalAlpha = 0.8;
      g.lineWidth = 1.4;
      const step = 28;
      const phase = ((state.slipPhase * 45) % step + step) % step;
      for (let cx = x1 + 14 + phase; cx < x2 - 12; cx += step) {
        g.beginPath();
        g.moveTo(cx - 4, cy - 4);
        g.lineTo(cx + 2, cy);
        g.lineTo(cx - 4, cy + 4);
        g.stroke();
      }
      g.globalAlpha = 1;
    }

    if (labelSide) {
      const lx = labelSide === 'left' ? x1 + 6 : x2 - 6;
      const align = labelSide === 'left' ? 'left' : 'right';
      drawLabelPatch(g, labelSide === 'left' ? 'DRIVING (ω₁)' : 'DRIVEN (ω₂)', lx, cy - r - 14, C, highlight ? C.accent : C.soft, align, 10);
    }
    g.restore();
  }

  function drawRotorDial(g, cx, cy, r, theta, rpm, label, C, color) {
    g.save();
    g.fillStyle = C.paper;
    g.beginPath();
    g.arc(cx, cy, r + 3, 0, 2 * Math.PI);
    g.fill();
    g.strokeStyle = color;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(cx, cy, r, 0, 2 * Math.PI);
    g.stroke();
    // 3 spokes
    for (let i = 0; i < 3; i++) {
      const a = theta + (i * 2 * Math.PI) / 3;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      g.stroke();
    }
    g.fillStyle = color;
    g.beginPath();
    g.arc(cx, cy, 2.5, 0, 2 * Math.PI);
    g.fill();
    // Direction arc arrow if spinning
    if (Math.abs(rpm) > 1) {
      const dir = rpm > 0 ? 1 : -1;
      const a0 = -Math.PI * 0.75;
      const a1 = a0 + dir * Math.PI * 0.55;
      g.strokeStyle = color;
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(cx, cy, r + 6, a0, a1, dir < 0);
      g.stroke();
      const tipX = cx + Math.cos(a1) * (r + 6);
      const tipY = cy + Math.sin(a1) * (r + 6);
      drawArrowHead(g, tipX, tipY, a1 + dir * Math.PI / 2, 5.5, color);
    }
    drawLabelPatch(g, label + ' ' + fmt(rpm, 0), cx, cy + r + 15, C, color, 'center', 9.5);
    g.restore();
  }

  function drawTorquePath(g, pts, C) {
    if (pts.length < 2) return;
    g.save();
    g.strokeStyle = C.accent;
    g.lineWidth = 2.6;
    g.globalAlpha = 0.85;
    g.setLineDash([7, 5]);
    g.lineDashOffset = -state.slipPhase * 42;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.stroke();
    g.restore();
  }

  /* ---------- Tab 1 · 9 Parametric Clutch Schematics ---------- */

  function drawTypesCanvas() {
    const cv = $('fig-types');
    if (!cv || !cv.offsetParent) return;
    const ctx = prepCanvas(cv);
    if (!ctx) return;
    const { g, w, h, C } = ctx;
    const res = M.evaluateType(state.typeId, {
      engaged: state.tEngaged,
      rpm1: state.tRpm1,
      loadTorque: state.tLoad,
      capacity: state.tCap,
      overrun: state.tOverrun,
      pinIntact: state.tPinIntact
    });

    const cy = h * 0.50;
    const isNarrow = w < 520;
    const dialR = isNarrow ? 15 : 20;
    const marginX = isNarrow ? 14 : 24;
    const shaftR = isNarrow ? 11 : 14;
    const active = res.powerPath;
    const slip = res.status === 'SLIPPING';
    const sheared = res.status === 'SHEARED';

    // Centre line
    centerLine(g, marginX, cy, w - marginX, cy, C);

    // Coordinate scaling helper for axial section centered at (cx, cy)
    const cx = w * 0.5;
    const sc = Math.min(w / 640, h / 380);

    if (state.typeId === 'claw') {
      const gap = (1 - state.animEngage) * 28 * sc;
      const hubL = cx - 42 * sc;
      const hubR = cx + 8 * sc + gap;
      const hubH = 56 * sc;
      const jawW = 24 * sc;
      const jawH = 22 * sc;

      drawShaft(g, marginX + dialR * 2 + 12, hubL, cy, shaftR, state.theta1, C, active, 'left');
      drawShaft(g, hubR + 48 * sc, w - marginX - dialR * 2 - 12, cy, shaftR, state.theta2, C, active, 'right');

      // Spline lines on right shaft
      g.strokeStyle = C.soft; g.lineWidth = 1;
      g.beginPath();
      g.moveTo(cx + 4 * sc, cy - shaftR * 0.55); g.lineTo(hubR + 62 * sc, cy - shaftR * 0.55);
      g.moveTo(cx + 4 * sc, cy + shaftR * 0.55); g.lineTo(hubR + 62 * sc, cy + shaftR * 0.55);
      g.stroke();

      // Left fixed claw hub (top & bottom sections)
      hatchRect(g, hubL, cy - hubH, 34 * sc, hubH - shaftR, C, 45, 7, active ? C.accent : C.ink);
      hatchRect(g, hubL, cy + shaftR, 34 * sc, hubH - shaftR, C, 45, 7, active ? C.accent : C.ink);
      // Protruding left jaws
      hatchRect(g, hubL + 34 * sc, cy - hubH + 4 * sc, jawW, jawH, C, 45, 6, active ? C.accent : C.ink);
      hatchRect(g, hubL + 34 * sc, cy + hubH - 4 * sc - jawH, jawW, jawH, C, 45, 6, active ? C.accent : C.ink);

      // Right sliding claw sleeve (interlocking between jaws)
      hatchRect(g, hubR + jawW, cy - hubH, 38 * sc, hubH - shaftR, C, -45, 7, active ? C.accent : C.ink);
      hatchRect(g, hubR + jawW, cy + shaftR, 38 * sc, hubH - shaftR, C, -45, 7, active ? C.accent : C.ink);
      // Right interlocking jaws (staggered vertically inside left jaws)
      hatchRect(g, hubR, cy - shaftR - jawH * 0.95, jawW, jawH * 0.95, C, -45, 6, active ? C.accent : C.ink);
      hatchRect(g, hubR, cy + shaftR, jawW, jawH * 0.95, C, -45, 6, active ? C.accent : C.ink);

      // Shift fork groove & fork
      const gx = hubR + jawW + 14 * sc;
      g.fillStyle = C.paper;
      g.fillRect(gx, cy - hubH - 1, 12 * sc, 13 * sc);
      g.strokeStyle = C.ink; g.lineWidth = 1.5;
      g.strokeRect(gx, cy - hubH, 12 * sc, 12 * sc);
      g.beginPath();
      g.moveTo(gx + 6 * sc, cy - hubH);
      g.lineTo(gx + 6 * sc, cy - hubH - 32 * sc);
      g.stroke();
      drawLabelPatch(g, 'Shift fork', gx + 6 * sc, cy - hubH - 44 * sc, C, C.soft, 'center', 10);

      if (active) {
        drawTorquePath(g, [
          [hubL - 25 * sc, cy], [hubL + 16 * sc, cy - hubH + 14 * sc],
          [hubR + 12 * sc, cy - shaftR - 10 * sc], [hubR + jawW + 20 * sc, cy], [hubR + 80 * sc, cy]
        ], C);
      } else {
        drawDimLine(g, hubL + 34 * sc + jawW, cy + hubH + 16 * sc, hubR, cy + hubH + 16 * sc, 'gap', C, 12, C.dim);
      }
      drawLabelPatch(g, 'Fixed hub', hubL + 22 * sc, cy + hubH + 22 * sc, C, C.soft, 'right', 10);
      drawLabelPatch(g, 'Sliding sleeve', hubR + jawW + 4 * sc, cy + hubH + 22 * sc, C, C.soft, 'left', 10);
    }

    else if (state.typeId === 'single-plate') {
      const gap = (1 - state.animEngage) * 16 * sc;
      const fwX = cx - 44 * sc;
      const plateR = 88 * sc;
      const riPx = 36 * sc;
      const discX = fwX + 24 * sc + gap * 0.5;
      const pressX = discX + 18 * sc + gap * 0.8;
      const coverR = cx + 62 * sc;

      drawShaft(g, marginX + dialR * 2 + 12, fwX, cy, shaftR, state.theta1, C, active, 'left');
      drawShaft(g, discX + 14 * sc, w - marginX - dialR * 2 - 12, cy, shaftR, state.theta2, C, active, 'right');

      // Flywheel (left driving)
      hatchRect(g, fwX, cy - plateR, 22 * sc, plateR - shaftR, C, 45, 7, active ? C.accent : C.ink);
      hatchRect(g, fwX, cy + shaftR, 22 * sc, plateR - shaftR, C, 45, 7, active ? C.accent : C.ink);
      // Outer cover housing bolted to flywheel
      hatchRect(g, fwX + 22 * sc, cy - plateR, coverR - fwX - 22 * sc, 11 * sc, C, 45, 6, active ? C.accent : C.ink);
      hatchRect(g, fwX + 22 * sc, cy + plateR - 11 * sc, coverR - fwX - 22 * sc, 11 * sc, C, 45, 6, active ? C.accent : C.ink);
      hatchRect(g, coverR - 11 * sc, cy - plateR + 11 * sc, 11 * sc, plateR - 38 * sc, C, 45, 6, active ? C.accent : C.ink);
      hatchRect(g, coverR - 11 * sc, cy + 27 * sc, 11 * sc, plateR - 38 * sc, C, 45, 6, active ? C.accent : C.ink);

      // Driven friction disc with linings on both sides (z = 2)
      hatchRect(g, discX + 4 * sc, cy - plateR + 14 * sc, 8 * sc, (plateR - 14 * sc - shaftR) * 2 + 2 * shaftR, C, -45, 6, active ? C.accent : C.ink);
      // Two friction linings (top and bottom, both faces)
      const linH = plateR - riPx - 14 * sc;
      drawFrictionLining(g, discX, cy - plateR + 15 * sc, 4 * sc, linH, C, active);
      drawFrictionLining(g, discX + 12 * sc, cy - plateR + 15 * sc, 4 * sc, linH, C, active);
      drawFrictionLining(g, discX, cy + riPx, 4 * sc, linH, C, active);
      drawFrictionLining(g, discX + 12 * sc, cy + riPx, 4 * sc, linH, C, active);

      // Pressure plate
      hatchRect(g, pressX, cy - plateR + 15 * sc, 16 * sc, linH + 6 * sc, C, 45, 6, active ? C.accent : C.ink);
      hatchRect(g, pressX, cy + riPx - 6 * sc, 16 * sc, linH + 6 * sc, C, 45, 6, active ? C.accent : C.ink);

      // Clamping springs between pressure plate and cover
      const spCol = active ? C.accent : C.soft;
      drawSpring(g, pressX + 16 * sc, cy - plateR + 32 * sc, coverR - 11 * sc, cy - plateR + 32 * sc, 5, 6 * sc, spCol);
      drawSpring(g, pressX + 16 * sc, cy + plateR - 32 * sc, coverR - 11 * sc, cy + plateR - 32 * sc, 5, 6 * sc, spCol);

      // Release bearing collar
      const colX = coverR + 8 * sc - (1 - state.animEngage) * 14 * sc;
      hatchRect(g, colX, cy - shaftR - 14 * sc, 18 * sc, 12 * sc, C, -45, 5, C.soft, 1.3);
      hatchRect(g, colX, cy + shaftR + 2 * sc, 18 * sc, 12 * sc, C, -45, 5, C.soft, 1.3);

      if (active) {
        drawTorquePath(g, [
          [fwX - 24 * sc, cy], [fwX + 11 * sc, cy - plateR + 36 * sc],
          [discX + 8 * sc, cy - plateR + 36 * sc], [discX + 8 * sc, cy], [coverR + 35 * sc, cy]
        ], C);
      }
      drawLabelPatch(g, slip ? 'SLIPPING · HEAT AT FACINGS' : 'Friction disc (z = 2)', discX + 8 * sc, cy - plateR - 16 * sc, C, slip ? C.warn : (active ? C.accent : C.soft), 'center', 10);
      drawLabelPatch(g, 'Flywheel', fwX + 18 * sc, cy + plateR + 18 * sc, C, C.soft, 'right', 10);
      drawLabelPatch(g, 'Clamping springs', pressX + 16 * sc, cy + plateR + 18 * sc, C, C.soft, 'left', 10);
    }

    else if (state.typeId === 'cone') {
      const gap = (1 - state.animEngage) * 26 * sc;
      const cupX = cx - 64 * sc;
      const coneLen = 64 * sc;
      const rOuter = 82 * sc;
      const rInner = 54 * sc;
      const maleX = cupX + 20 * sc + gap;

      drawShaft(g, marginX + dialR * 2 + 12, cupX, cy, shaftR, state.theta1, C, active, 'left');
      drawShaft(g, maleX + coneLen, w - marginX - dialR * 2 - 12, cy, shaftR, state.theta2, C, active, 'right');

      // Left female conical cup (top & bottom polygons)
      const topCup = [
        [cupX, cy - shaftR], [cupX, cy - rOuter - 12 * sc],
        [cupX + 20 * sc + coneLen, cy - rOuter - 12 * sc],
        [cupX + 20 * sc + coneLen, cy - rOuter],
        [cupX + 20 * sc, cy - rInner],
        [cupX + 20 * sc, cy - shaftR]
      ];
      const botCup = topCup.map(([x, y]) => [x, 2 * cy - y]);
      hatchPoly(g, topCup, C, 45, 7, C.dim, 0.45);
      hatchPoly(g, botCup, C, 45, 7, C.dim, 0.45);
      g.strokeStyle = active ? C.accent : C.ink; g.lineWidth = 1.7;
      for (const poly of [topCup, botCup]) {
        g.beginPath(); g.moveTo(poly[0][0], poly[0][1]);
        poly.slice(1).forEach(([x, y]) => g.lineTo(x, y));
        g.closePath(); g.stroke();
      }

      // Right male cone (top & bottom polygons)
      const topMale = [
        [maleX, cy - shaftR], [maleX, cy - rInner + 3 * sc],
        [maleX + coneLen, cy - rOuter + 3 * sc],
        [maleX + coneLen, cy - shaftR]
      ];
      const botMale = topMale.map(([x, y]) => [x, 2 * cy - y]);
      hatchPoly(g, topMale, C, -45, 7, C.dim, 0.45);
      hatchPoly(g, botMale, C, -45, 7, C.dim, 0.45);
      g.strokeStyle = active ? C.accent : C.ink; g.lineWidth = 1.7;
      for (const poly of [topMale, botMale]) {
        g.beginPath(); g.moveTo(poly[0][0], poly[0][1]);
        poly.slice(1).forEach(([x, y]) => g.lineTo(x, y));
        g.closePath(); g.stroke();
      }

      // Cone friction lining strips
      g.strokeStyle = active ? C.accent : C.soft;
      g.lineWidth = 4 * sc;
      g.beginPath();
      g.moveTo(maleX + 2 * sc, cy - rInner + 1.5 * sc);
      g.lineTo(maleX + coneLen - 2 * sc, cy - rOuter + 1.5 * sc);
      g.moveTo(maleX + 2 * sc, cy + rInner - 1.5 * sc);
      g.lineTo(maleX + coneLen - 2 * sc, cy + rOuter - 1.5 * sc);
      g.stroke();

      // Axial spring pushing male cone left
      drawSpring(g, maleX + coneLen + 6 * sc, cy - 30 * sc, maleX + coneLen + 48 * sc, cy - 30 * sc, 5, 6 * sc, active ? C.accent : C.soft);
      drawSpring(g, maleX + coneLen + 6 * sc, cy + 30 * sc, maleX + coneLen + 48 * sc, cy + 30 * sc, 5, 6 * sc, active ? C.accent : C.soft);

      if (active) {
        drawTorquePath(g, [
          [cupX - 24 * sc, cy], [cupX + 10 * sc, cy - rInner - 10 * sc],
          [maleX + coneLen * 0.5, cy - (rInner + rOuter) * 0.5 + 8 * sc],
          [maleX + coneLen + 10 * sc, cy], [maleX + coneLen + 55 * sc, cy]
        ], C);
      }

      drawLabelPatch(g, 'Female cone', cupX + 22 * sc, cy + rOuter + 24 * sc, C, C.soft, 'right', 10);
      drawLabelPatch(g, 'α ≈ 12° (N = F / sin α)', cx + 10 * sc, cy - rOuter - 26 * sc, C, C.accent, 'center', 10.5);
      drawLabelPatch(g, 'Male cone (splined)', maleX + 20 * sc, cy + rOuter + 24 * sc, C, C.soft, 'left', 10);
    }

    else if (state.typeId === 'multi-plate') {
      const gap = (1 - state.animEngage) * 4.5 * sc;
      const drumL = cx - 72 * sc;
      const drumW = 128 * sc;
      const drumR = 82 * sc;
      const hubL = cx - 44 * sc;

      drawShaft(g, marginX + dialR * 2 + 12, drumL, cy, shaftR, state.theta1, C, active, 'left');
      drawShaft(g, hubL + 95 * sc, w - marginX - dialR * 2 - 12, cy, shaftR, state.theta2, C, active, 'right');

      // Left driving outer drum (bell housing)
      hatchRect(g, drumL, cy - drumR, 14 * sc, drumR - shaftR, C, 45, 7, active ? C.accent : C.ink);
      hatchRect(g, drumL, cy + shaftR, 14 * sc, drumR - shaftR, C, 45, 7, active ? C.accent : C.ink);
      hatchRect(g, drumL + 14 * sc, cy - drumR, drumW - 14 * sc, 11 * sc, C, 45, 6, active ? C.accent : C.ink);
      hatchRect(g, drumL + 14 * sc, cy + drumR - 11 * sc, drumW - 14 * sc, 11 * sc, C, 45, 6, active ? C.accent : C.ink);

      // Right driven inner splined hub
      hatchRect(g, hubL, cy - shaftR - 14 * sc, 95 * sc, 14 * sc, C, -45, 6, active ? C.accent : C.ink);
      hatchRect(g, hubL, cy + shaftR, 95 * sc, 14 * sc, C, -45, 6, active ? C.accent : C.ink);

      // Interleaved plates: 3 outer plates (attached to drum), 3 inner lined discs (attached to hub) => z = 6 faces
      const startX = drumL + 24 * sc;
      const pitch = 11 * sc + gap;
      for (let i = 0; i < 6; i++) {
        const px = startX + i * pitch;
        const isOuter = i % 2 === 0;
        if (isOuter) {
          // Outer steel disc anchored in outer drum
          hatchRect(g, px, cy - drumR + 11 * sc, 5 * sc, drumR - shaftR - 29 * sc, C, 45, 4, active ? C.accent : C.ink, 1.3);
          hatchRect(g, px, cy + shaftR + 18 * sc, 5 * sc, drumR - shaftR - 29 * sc, C, 45, 4, active ? C.accent : C.ink, 1.3);
        } else {
          // Inner friction disc anchored on inner hub
          drawFrictionLining(g, px, cy - drumR + 18 * sc, 6 * sc, drumR - shaftR - 32 * sc, C, active);
          drawFrictionLining(g, px, cy + shaftR + 14 * sc, 6 * sc, drumR - shaftR - 32 * sc, C, active);
        }
      }

      // Pressure piston at right end of plate stack
      const pistX = startX + 6 * pitch + 2 * sc;
      hatchRect(g, pistX, cy - drumR + 14 * sc, 14 * sc, drumR - shaftR - 32 * sc, C, -45, 5, active ? C.accent : C.soft, 1.5);
      hatchRect(g, pistX, cy + shaftR + 18 * sc, 14 * sc, drumR - shaftR - 32 * sc, C, -45, 5, active ? C.accent : C.soft, 1.5);

      if (active) {
        drawTorquePath(g, [
          [drumL - 20 * sc, cy], [drumL + 7 * sc, cy - drumR + 5 * sc],
          [startX + 2.5 * pitch, cy - drumR + 5 * sc],
          [startX + 2.5 * pitch, cy - shaftR - 7 * sc],
          [hubL + 95 * sc, cy], [hubL + 125 * sc, cy]
        ], C);
      }

      drawLabelPatch(g, 'Outer drum + 3 outer discs', cx - 18 * sc, cy - drumR - 18 * sc, C, C.soft, 'center', 10);
      drawLabelPatch(g, 'z = 6 active friction faces', cx + 10 * sc, cy + drumR + 18 * sc, C, active ? C.accent : C.soft, 'center', 10.5);
    }

    else if (state.typeId === 'electromagnetic') {
      const gap = (1 - state.animEngage) * 14 * sc;
      const rotX = cx - 58 * sc;
      const rotR = 82 * sc;
      const armX = rotX + 54 * sc + gap;

      drawShaft(g, marginX + dialR * 2 + 12, rotX, cy, shaftR, state.theta1, C, active, 'left');
      drawShaft(g, armX + 36 * sc, w - marginX - dialR * 2 - 12, cy, shaftR, state.theta2, C, active, 'right');

      // Left U-shaped rotor body
      hatchRect(g, rotX, cy - rotR, 14 * sc, rotR - shaftR, C, 45, 7, active ? C.accent : C.ink);
      hatchRect(g, rotX, cy + shaftR, 14 * sc, rotR - shaftR, C, 45, 7, active ? C.accent : C.ink);
      hatchRect(g, rotX + 14 * sc, cy - rotR, 38 * sc, 12 * sc, C, 45, 6, active ? C.accent : C.ink);
      hatchRect(g, rotX + 14 * sc, cy + rotR - 12 * sc, 38 * sc, 12 * sc, C, 45, 6, active ? C.accent : C.ink);
      hatchRect(g, rotX + 14 * sc, cy - shaftR - 16 * sc, 38 * sc, 16 * sc, C, 45, 6, active ? C.accent : C.ink);
      hatchRect(g, rotX + 14 * sc, cy + shaftR, 38 * sc, 16 * sc, C, 45, 6, active ? C.accent : C.ink);

      // Stationary DC coil inside U-cavity (crossed winding box)
      const coilX = rotX + 19 * sc, coilW = 28 * sc, coilH = rotR - shaftR - 36 * sc;
      for (const topY of [cy - rotR + 16 * sc, cy + shaftR + 20 * sc]) {
        g.save();
        g.fillStyle = C.paper;
        g.fillRect(coilX, topY, coilW, coilH);
        g.strokeStyle = state.tEngaged ? C.accent : C.soft;
        g.lineWidth = 1.5;
        g.strokeRect(coilX, topY, coilW, coilH);
        // Crossed wire diagonal
        g.beginPath();
        g.moveTo(coilX, topY); g.lineTo(coilX + coilW, topY + coilH);
        g.moveTo(coilX + coilW, topY); g.lineTo(coilX, topY + coilH);
        g.stroke();
        g.restore();
      }

      // Friction facing ring on rotor face
      drawFrictionLining(g, rotX + 49 * sc, cy - rotR + 18 * sc, 5 * sc, coilH - 4 * sc, C, active);
      drawFrictionLining(g, rotX + 49 * sc, cy + shaftR + 24 * sc, 5 * sc, coilH - 4 * sc, C, active);

      // Armature plate + leaf spring flexure to right hub
      hatchRect(g, armX, cy - rotR + 4 * sc, 12 * sc, rotR - shaftR - 10 * sc, C, -45, 6, active ? C.accent : C.ink);
      hatchRect(g, armX, cy + shaftR + 6 * sc, 12 * sc, rotR - shaftR - 10 * sc, C, -45, 6, active ? C.accent : C.ink);
      // Leaf spring straps connecting armature to right driven hub
      const hubX = armX + 26 * sc;
      hatchRect(g, hubX, cy - shaftR - 22 * sc, 14 * sc, 22 * sc, C, -45, 5, active ? C.accent : C.ink);
      hatchRect(g, hubX, cy + shaftR, 14 * sc, 22 * sc, C, -45, 5, active ? C.accent : C.ink);
      g.strokeStyle = C.soft; g.lineWidth = 2;
      g.beginPath();
      g.moveTo(armX + 12 * sc, cy - shaftR - 18 * sc); g.lineTo(hubX, cy - shaftR - 12 * sc);
      g.moveTo(armX + 12 * sc, cy + shaftR + 18 * sc); g.lineTo(hubX, cy + shaftR + 12 * sc);
      g.stroke();

      // Magnetic flux loop when coil energised
      if (state.tEngaged) {
        g.save();
        g.strokeStyle = C.info;
        g.lineWidth = 1.4;
        g.setLineDash([4, 3]);
        g.strokeRect(rotX + 8 * sc, cy - rotR + 6 * sc, armX - rotX - 2 * sc, rotR - shaftR - 14 * sc);
        g.strokeRect(rotX + 8 * sc, cy + shaftR + 8 * sc, armX - rotX - 2 * sc, rotR - shaftR - 14 * sc);
        g.restore();
        drawLabelPatch(g, 'DC COIL ON · Φ FLUX', rotX + 32 * sc, cy - rotR - 18 * sc, C, C.info, 'center', 10);
      } else {
        drawLabelPatch(g, 'DC COIL OFF · AIR GAP', rotX + 32 * sc, cy - rotR - 18 * sc, C, C.dim, 'center', 10);
      }

      if (active) {
        drawTorquePath(g, [
          [rotX - 22 * sc, cy], [rotX + 7 * sc, cy - rotR + 6 * sc],
          [rotX + 51 * sc, cy - rotR + 30 * sc], [armX + 6 * sc, cy - shaftR - 14 * sc],
          [hubX + 10 * sc, cy], [hubX + 40 * sc, cy]
        ], C);
      }
      drawLabelPatch(g, 'Field coil', rotX + 42 * sc, cy + rotR + 18 * sc, C, C.soft, 'right', 10);
      drawLabelPatch(g, 'Armature + flexures', armX + 4 * sc, cy + rotR + 18 * sc, C, C.soft, 'left', 10);
    }

    else if (state.typeId === 'centrifugal') {
      // Left: compact axial section; Right: end cross-section showing 4 radial shoes + springs
      const secCx = w * 0.31;
      const endCx = w * 0.72;
      const endR = Math.min(w * 0.17, h * 0.34);
      const lift = state.animLift;

      // Left axial schematic
      drawShaft(g, marginX + dialR * 2 + 8, secCx - 10 * sc, cy, shaftR * 0.85, state.theta1, C, active, 'left');
      drawShaft(g, secCx + 42 * sc, w * 0.50, cy, shaftR * 0.85, state.theta2, C, active, null);
      const dR = 54 * sc;
      // Outer driven drum (right shaft)
      hatchRect(g, secCx - 26 * sc, cy - dR, 68 * sc, 9 * sc, C, -45, 5, active ? C.accent : C.ink, 1.5);
      hatchRect(g, secCx - 26 * sc, cy + dR - 9 * sc, 68 * sc, 9 * sc, C, -45, 5, active ? C.accent : C.ink, 1.5);
      hatchRect(g, secCx + 33 * sc, cy - dR + 9 * sc, 9 * sc, dR - shaftR * 0.85 - 9 * sc, C, -45, 5, active ? C.accent : C.ink, 1.5);
      hatchRect(g, secCx + 33 * sc, cy + shaftR * 0.85, 9 * sc, dR - shaftR * 0.85 - 9 * sc, C, -45, 5, active ? C.accent : C.ink, 1.5);
      // Shoes moving radially in section
      const shoeGap = (1 - lift) * 10 * sc;
      hatchRect(g, secCx - 14 * sc, cy - dR + 11 * sc + shoeGap, 32 * sc, 18 * sc, C, 45, 5, active ? C.accent : C.ink, 1.4);
      hatchRect(g, secCx - 14 * sc, cy + dR - 29 * sc - shoeGap, 32 * sc, 18 * sc, C, 45, 5, active ? C.accent : C.ink, 1.4);
      drawLabelPatch(g, 'Section', secCx + 6 * sc, cy + dR + 18 * sc, C, C.soft, 'center', 10);

      // End cross-section on right
      g.save();
      centerLine(g, endCx - endR - 14, cy, endCx + endR + 14, cy, C);
      centerLine(g, endCx, cy - endR - 14, endCx, cy + endR + 14, C);
      // Outer driven drum ring
      g.beginPath();
      g.arc(endCx, cy, endR, 0, 2 * Math.PI);
      g.fillStyle = C.fill; g.fill();
      g.strokeStyle = active ? C.accent : C.ink; g.lineWidth = 2.2; g.stroke();
      g.beginPath();
      g.arc(endCx, cy, endR * 0.87, 0, 2 * Math.PI);
      g.fillStyle = C.paper; g.fill();
      g.strokeStyle = active ? C.accent : C.ink; g.lineWidth = 1.6; g.stroke();
      // Rotation tick on outer drum
      for (let i = 0; i < 4; i++) {
        const a = state.theta2 + i * Math.PI / 2;
        g.strokeStyle = active ? C.accent : C.dim; g.lineWidth = 2;
        g.beginPath();
        g.moveTo(endCx + Math.cos(a) * endR * 0.89, cy + Math.sin(a) * endR * 0.89);
        g.lineTo(endCx + Math.cos(a) * endR * 0.98, cy + Math.sin(a) * endR * 0.98);
        g.stroke();
      }
      // 4 shoes rotating with theta1, moving outward with lift
      const rInBase = endR * 0.34 + lift * endR * 0.14;
      const rOutBase = endR * 0.72 + lift * endR * 0.145;
      for (let i = 0; i < 4; i++) {
        const aMid = state.theta1 + i * Math.PI / 2 + Math.PI / 4;
        const a1 = aMid - 0.48, a2 = aMid + 0.48;
        g.beginPath();
        g.arc(endCx, cy, rOutBase, a1, a2);
        g.arc(endCx, cy, rInBase, a2, a1, true);
        g.closePath();
        g.fillStyle = C.fill; g.fill();
        g.strokeStyle = active ? C.accent : C.ink; g.lineWidth = 1.6; g.stroke();
        // Friction pad arc
        g.beginPath();
        g.arc(endCx, cy, rOutBase - 1.5, a1 + 0.06, a2 - 0.06);
        g.strokeStyle = active ? C.accent : C.soft; g.lineWidth = 3.5; g.stroke();
        // Retaining spring connecting adjacent shoes
        const aNext = aMid + Math.PI / 2;
        const sr = (rInBase + rOutBase) * 0.48;
        drawSpring(g,
          endCx + Math.cos(aMid + 0.34) * sr, cy + Math.sin(aMid + 0.34) * sr,
          endCx + Math.cos(aNext - 0.34) * sr, cy + Math.sin(aNext - 0.34) * sr,
          4, 3.2, C.soft, 1.2);
      }
      // Inner driving hub
      g.beginPath();
      g.arc(endCx, cy, endR * 0.24, 0, 2 * Math.PI);
      g.fillStyle = C.panel; g.fill();
      g.strokeStyle = active ? C.accent : C.ink; g.lineWidth = 1.6; g.stroke();
      g.restore();

      drawLabelPatch(g, 'End view · nₑ = ' + fmt(res.engageRpm, 0) + ' rpm', endCx, cy + endR + 18, C, active ? C.accent : C.soft, 'center', 10);
      drawLabelPatch(g, lift > 0.05 ? 'F_c > F_spring (contact)' : 'F_c ≤ F_spring (clear)', endCx, cy - endR - 18, C, lift > 0.05 ? C.accent : C.dim, 'center', 10);
    }

    else if (state.typeId === 'freewheel') {
      // Left: compact axial section; Right: prominent 6-roller cam freewheel end view
      const secCx = w * 0.28;
      const endCx = w * 0.67;
      const endR = Math.min(w * 0.21, h * 0.36);
      const wedged = Boolean(res.wedged);

      drawShaft(g, marginX + dialR * 2 + 8, secCx + 10 * sc, cy, shaftR * 0.85, state.theta1, C, active, 'left');
      drawShaft(g, secCx + 40 * sc, w * 0.43, cy, shaftR * 0.85, state.theta2, C, active, null);
      const dR = 46 * sc;
      hatchRect(g, secCx - 16 * sc, cy - dR, 56 * sc, 9 * sc, C, -45, 5, active ? C.accent : C.ink, 1.5);
      hatchRect(g, secCx - 16 * sc, cy + dR - 9 * sc, 56 * sc, 9 * sc, C, -45, 5, active ? C.accent : C.ink, 1.5);
      hatchRect(g, secCx + 31 * sc, cy - dR + 9 * sc, 9 * sc, dR - shaftR * 0.85 - 9 * sc, C, -45, 5, active ? C.accent : C.ink, 1.5);
      hatchRect(g, secCx + 31 * sc, cy + shaftR * 0.85, 9 * sc, dR - shaftR * 0.85 - 9 * sc, C, -45, 5, active ? C.accent : C.ink, 1.5);
      // Rollers in section
      hatchRect(g, secCx - 6 * sc, cy - dR + 12 * sc, 24 * sc, 13 * sc, C, 45, 4, wedged ? C.accent : C.soft, 1.3);
      hatchRect(g, secCx - 6 * sc, cy + dR - 25 * sc, 24 * sc, 13 * sc, C, 45, 4, wedged ? C.accent : C.soft, 1.3);
      drawLabelPatch(g, 'Section', secCx + 10 * sc, cy + dR + 18 * sc, C, C.soft, 'center', 10);

      // End view
      centerLine(g, endCx - endR - 14, cy, endCx + endR + 14, cy, C);
      centerLine(g, endCx, cy - endR - 14, endCx, cy + endR + 14, C);
      // Outer race (rotates at theta2)
      g.beginPath(); g.arc(endCx, cy, endR, 0, 2 * Math.PI);
      g.fillStyle = C.fill; g.fill();
      g.strokeStyle = active ? C.accent : C.ink; g.lineWidth = 2.2; g.stroke();
      g.beginPath(); g.arc(endCx, cy, endR * 0.82, 0, 2 * Math.PI);
      g.fillStyle = C.paper; g.fill();
      g.strokeStyle = active ? C.accent : C.ink; g.lineWidth = 1.6; g.stroke();
      // Outer race motion ticks
      for (let i = 0; i < 6; i++) {
        const a = state.theta2 + (i * 2 * Math.PI) / 6;
        g.strokeStyle = active ? C.accent : C.dim; g.lineWidth = 2;
        g.beginPath();
        g.moveTo(endCx + Math.cos(a) * endR * 0.85, cy + Math.sin(a) * endR * 0.85);
        g.lineTo(endCx + Math.cos(a) * endR * 0.97, cy + Math.sin(a) * endR * 0.97);
        g.stroke();
      }

      // Inner cam star (6 ramped pockets, rotates at theta1)
      const nLob = 6;
      const rWide = endR * 0.45;
      const rNarrow = endR * 0.65;
      g.beginPath();
      for (let i = 0; i < nLob; i++) {
        const a0 = state.theta1 + (i * 2 * Math.PI) / nLob;
        const a1 = a0 + (2 * Math.PI) / nLob;
        const aStep = a0 + 0.14;
        const x0 = endCx + Math.cos(a0) * rNarrow, y0 = cy + Math.sin(a0) * rNarrow;
        const xs = endCx + Math.cos(aStep) * rWide, ys = cy + Math.sin(aStep) * rWide;
        const x1 = endCx + Math.cos(a1) * rNarrow, y1 = cy + Math.sin(a1) * rNarrow;
        if (i === 0) g.moveTo(x0, y0);
        g.lineTo(xs, ys);
        g.lineTo(x1, y1);
      }
      g.closePath();
      g.fillStyle = C.fill; g.fill();
      g.strokeStyle = active ? C.accent : C.ink; g.lineWidth = 1.6; g.stroke();

      // Inner shaft bore
      g.beginPath(); g.arc(endCx, cy, endR * 0.22, 0, 2 * Math.PI);
      g.fillStyle = C.panel; g.fill();
      g.strokeStyle = C.ink; g.lineWidth = 1.3; g.stroke();

      // 6 cylindrical rollers + bias springs
      const rollerR = endR * 0.095;
      for (let i = 0; i < nLob; i++) {
        const a0 = state.theta1 + (i * 2 * Math.PI) / nLob;
        // When wedged, roller sits toward narrow end (a0 + 0.72); when overrunning, pushed back into wide end (a0 + 0.36)
        const aRol = a0 + (wedged ? 0.70 : 0.36);
        const rRol = endR * 0.82 - rollerR - (wedged ? 0.5 : 3.0);
        const rx = endCx + Math.cos(aRol) * rRol;
        const ry = cy + Math.sin(aRol) * rRol;
        // Bias spring from step wall toward roller
        const aSp = a0 + 0.18;
        drawSpring(g,
          endCx + Math.cos(aSp) * (endR * 0.62), cy + Math.sin(aSp) * (endR * 0.62),
          rx - Math.sin(aRol) * rollerR * 0.8, ry + Math.cos(aRol) * rollerR * 0.8,
          3, 2.2, C.dim, 1.0);
        g.beginPath();
        g.arc(rx, ry, rollerR, 0, 2 * Math.PI);
        g.fillStyle = wedged ? C.accent : C.panel; g.fill();
        g.strokeStyle = wedged ? C.accent : C.ink; g.lineWidth = 1.5; g.stroke();
      }

      drawLabelPatch(g, wedged ? 'Rollers wedged (locked)' : 'Rollers retracted (freewheel)', endCx, cy - endR - 18, C, wedged ? C.accent : C.info, 'center', 10);
      drawLabelPatch(g, 'Inner cam star (ω₁) · Outer race (ω₂)', endCx, cy + endR + 18, C, C.soft, 'center', 10);
    }

    else if (state.typeId === 'slip') {
      const hubL = cx - 54 * sc;
      const flangeR = 84 * sc;
      const riPx = 34 * sc;

      drawShaft(g, marginX + dialR * 2 + 12, hubL, cy, shaftR, state.theta1, C, active, 'left');
      drawShaft(g, cx + 66 * sc, w - marginX - dialR * 2 - 12, cy, shaftR, state.theta2, C, active, 'right');

      // Left driving hub with threaded sleeve & fixed backing flange
      hatchRect(g, hubL, cy - flangeR + 12 * sc, 16 * sc, flangeR - 12 * sc - shaftR, C, 45, 7, active ? C.accent : C.ink);
      hatchRect(g, hubL, cy + shaftR, 16 * sc, flangeR - 12 * sc - shaftR, C, 45, 7, active ? C.accent : C.ink);
      hatchRect(g, hubL + 16 * sc, cy - shaftR - 11 * sc, 78 * sc, 11 * sc, C, 45, 5, active ? C.accent : C.ink);
      hatchRect(g, hubL + 16 * sc, cy + shaftR, 78 * sc, 11 * sc, C, 45, 5, active ? C.accent : C.ink);

      // Friction linings (2 faces clamping central driven flange)
      const discX = hubL + 22 * sc;
      const linH = flangeR - riPx - 14 * sc;
      drawFrictionLining(g, hubL + 16 * sc, cy - flangeR + 14 * sc, 6 * sc, linH, C, active);
      drawFrictionLining(g, hubL + 16 * sc, cy + riPx, 6 * sc, linH, C, active);
      drawFrictionLining(g, discX + 14 * sc, cy - flangeR + 14 * sc, 6 * sc, linH, C, active);
      drawFrictionLining(g, discX + 14 * sc, cy + riPx, 6 * sc, linH, C, active);

      // Central driven disc + right bell housing connected to output shaft
      const colDriven = slip ? C.warn : (active ? C.accent : C.ink);
      hatchRect(g, discX, cy - flangeR, 14 * sc, flangeR - shaftR - 14 * sc, C, -45, 6, colDriven);
      hatchRect(g, discX, cy + shaftR + 14 * sc, 14 * sc, flangeR - shaftR - 14 * sc, C, -45, 6, colDriven);
      // Outer housing bridge to right shaft
      hatchRect(g, discX + 14 * sc, cy - flangeR, cx + 66 * sc - discX - 14 * sc, 10 * sc, C, -45, 5, colDriven);
      hatchRect(g, discX + 14 * sc, cy + flangeR - 10 * sc, cx + 66 * sc - discX - 14 * sc, 10 * sc, C, -45, 5, colDriven);
      hatchRect(g, cx + 55 * sc, cy - flangeR + 10 * sc, 11 * sc, flangeR - 10 * sc - shaftR, C, -45, 5, colDriven);
      hatchRect(g, cx + 55 * sc, cy + shaftR, 11 * sc, flangeR - 10 * sc - shaftR, C, -45, 5, colDriven);

      // Pressure ring + calibrated coil springs + adjustment nut
      const prX = discX + 20 * sc;
      hatchRect(g, prX, cy - flangeR + 14 * sc, 12 * sc, linH + 2 * sc, C, 45, 5, active ? C.accent : C.ink);
      hatchRect(g, prX, cy + riPx - 2 * sc, 12 * sc, linH + 2 * sc, C, 45, 5, active ? C.accent : C.ink);
      const nutX = hubL + 78 * sc;
      hatchRect(g, nutX, cy - flangeR + 18 * sc, 14 * sc, linH - 4 * sc, C, 45, 4, C.soft, 1.4);
      hatchRect(g, nutX, cy + riPx + 2 * sc, 14 * sc, linH - 4 * sc, C, 45, 4, C.soft, 1.4);
      drawSpring(g, prX + 12 * sc, cy - flangeR + 34 * sc, nutX, cy - flangeR + 34 * sc, 5, 6 * sc, C.accent);
      drawSpring(g, prX + 12 * sc, cy + flangeR - 34 * sc, nutX, cy + flangeR - 34 * sc, 5, 6 * sc, C.accent);

      if (active) {
        drawTorquePath(g, [
          [hubL - 22 * sc, cy], [hubL + 8 * sc, cy - flangeR + 32 * sc],
          [discX + 7 * sc, cy - flangeR + 5 * sc], [cx + 60 * sc, cy - flangeR + 5 * sc],
          [cx + 60 * sc, cy], [cx + 95 * sc, cy]
        ], C);
      }
      if (slip) {
        drawLabelPatch(g, 'SLIPPING · T CAPPED AT ' + fmt(res.torqueCapacity, 0) + ' N·m', cx + 4 * sc, cy - flangeR - 18 * sc, C, C.warn, 'center', 10.5);
      } else {
        drawLabelPatch(g, 'Calibrated springs · T_lim = ' + fmt(res.torqueCapacity, 0) + ' N·m', cx + 4 * sc, cy - flangeR - 18 * sc, C, C.accent, 'center', 10);
      }
      drawLabelPatch(g, 'Friction linings (z = 2)', discX + 14 * sc, cy + flangeR + 18 * sc, C, C.soft, 'right', 10);
      drawLabelPatch(g, 'Adjusting nut', nutX - 4 * sc, cy + flangeR + 18 * sc, C, C.soft, 'left', 10);
    }

    else if (state.typeId === 'shear-pin') {
      const flW = 28 * sc;
      const flR = 86 * sc;
      const pinR = 58 * sc;
      const leftFlX = cx - flW - 2 * sc;
      const rightFlX = cx + 2 * sc;

      drawShaft(g, marginX + dialR * 2 + 12, leftFlX, cy, shaftR, state.theta1, C, active, 'left');
      drawShaft(g, rightFlX + flW, w - marginX - dialR * 2 - 12, cy, shaftR, state.theta2, C, active, 'right');

      // Left flange
      hatchRect(g, leftFlX, cy - flR, flW, flR - shaftR, C, 45, 7, active ? C.accent : C.ink);
      hatchRect(g, leftFlX, cy + shaftR, flW, flR - shaftR, C, 45, 7, active ? C.accent : C.ink);
      // Right flange
      hatchRect(g, rightFlX, cy - flR, flW, flR - shaftR, C, -45, 7, active ? C.accent : C.ink);
      hatchRect(g, rightFlX, cy + shaftR, flW, flR - shaftR, C, -45, 7, active ? C.accent : C.ink);

      // Pilot spigot bushing on shaft centre
      g.strokeStyle = C.soft; g.lineWidth = 1.2;
      g.strokeRect(cx - 10 * sc, cy - shaftR * 0.45, 20 * sc, shaftR * 0.9);

      // Hardened bushings + necked shear pins (top and bottom at pitch radius R)
      const shift = state.animShear * 14 * sc;
      for (const sgn of [-1, 1]) {
        const py = cy + sgn * pinR;
        // Bushings
        g.fillStyle = C.panel;
        g.fillRect(leftFlX + 4 * sc, py - 9 * sc, flW - 4 * sc, 18 * sc);
        g.fillRect(rightFlX, py - 9 * sc, flW - 4 * sc, 18 * sc);
        g.strokeStyle = C.ink; g.lineWidth = 1.4;
        g.strokeRect(leftFlX + 4 * sc, py - 9 * sc, flW - 4 * sc, 18 * sc);
        g.strokeRect(rightFlX, py - 9 * sc, flW - 4 * sc, 18 * sc);

        // Shear pin (intact vs cleanly sheared in two offset halves)
        const pinCol = sheared ? C.fail : C.accent;
        const pH = 5.5 * sc;
        const neckH = 3.6 * sc;
        if (!sheared) {
          g.fillStyle = pinCol;
          g.beginPath();
          g.moveTo(leftFlX - 4 * sc, py - pH);
          g.lineTo(cx - 5 * sc, py - pH);
          g.lineTo(cx - 2 * sc, py - neckH);
          g.lineTo(cx + 2 * sc, py - neckH);
          g.lineTo(cx + 5 * sc, py - pH);
          g.lineTo(rightFlX + flW + 4 * sc, py - pH);
          g.lineTo(rightFlX + flW + 4 * sc, py + pH);
          g.lineTo(cx + 5 * sc, py + pH);
          g.lineTo(cx + 2 * sc, py + neckH);
          g.lineTo(cx - 2 * sc, py + neckH);
          g.lineTo(cx - 5 * sc, py + pH);
          g.lineTo(leftFlX - 4 * sc, py + pH);
          g.closePath();
          g.fill();
        } else {
          // Left half shifted with driving flange, right half stationary
          g.fillStyle = pinCol;
          g.fillRect(leftFlX - 4 * sc, py - pH + sgn * shift * 0.45, flW + 2 * sc, pH * 2);
          g.fillRect(rightFlX + 1 * sc, py - pH - sgn * shift * 0.3, flW + 3 * sc, pH * 2);
        }
      }

      // Shear plane dash line
      g.save();
      g.strokeStyle = sheared ? C.fail : C.dim;
      g.lineWidth = sheared ? 1.8 : 1.0;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.moveTo(cx, cy - flR - 14 * sc);
      g.lineTo(cx, cy + flR + 14 * sc);
      g.stroke();
      g.restore();

      if (active) {
        drawTorquePath(g, [
          [leftFlX - 24 * sc, cy], [leftFlX + flW * 0.5, cy - pinR],
          [rightFlX + flW * 0.5, cy - pinR], [rightFlX + flW * 0.5, cy], [rightFlX + flW + 32 * sc, cy]
        ], C);
      }
      drawLabelPatch(g, sheared ? 'PIN SHEARED · SHAFT DISCONNECTED' : 'Shear plane · T_break = ' + fmt(state.tCap, 0) + ' N·m', cx, cy - flR - 22 * sc, C, sheared ? C.fail : C.accent, 'center', 10.5);
      drawLabelPatch(g, 'Necked shear pin at pitch radius R', cx, cy + flR + 22 * sc, C, C.soft, 'center', 10);
    }

    // End-view rotor dials (left input ω1, right output ω2)
    drawRotorDial(g, marginX + dialR + 2, cy, dialR, state.theta1, res.rpm1, 'ω₁', C, C.accent);
    const outCol = sheared ? C.fail : (slip ? C.warn : (active ? C.accent : C.info));
    drawRotorDial(g, w - marginX - dialR - 2, cy, dialR, state.theta2, res.rpm2, 'ω₂', C, outCol);
  }

  /* ---------- Tab 2 · Friction Torque Drawing (Face/Cone + p(r) plot) ---------- */

  function drawFrictionCanvas() {
    const cv = $('fig-friction');
    if (!cv || !cv.offsetParent) return;
    const ctx = prepCanvas(cv);
    if (!ctx) return;
    const { g, w, h, C } = ctx;
    const r = M.evaluateFriction(state.friction);
    const stacked = w < 640;

    // Region 1: geometry (left on wide, top on phone)
    // Region 2: pressure distribution p(r) (right on wide, bottom on phone)
    const gBox = stacked
      ? { x: 14, y: 12, w: w - 28, h: h * 0.44 }
      : { x: 16, y: 14, w: w * 0.45 - 22, h: h - 28 };
    const pBox = stacked
      ? { x: 54, y: h * 0.54, w: w - 74, h: h * 0.36 }
      : { x: w * 0.49 + 40, y: 42, w: w * 0.49 - 62, h: h - 98 };

    // --- Geometry panel ---
    if (r.type === 'plate') {
      const cx = gBox.x + gBox.w * 0.5;
      const cy = gBox.y + gBox.h * 0.49;
      const maxR = Math.min(gBox.w * 0.40, gBox.h * 0.40);
      const scale = maxR / r.ro;
      const rOp = r.ro * scale;
      const rIp = r.ri * scale;
      const rmUWp = r.rmUW_mm * scale;
      const rmUPp = r.rmUP_mm * scale;

      // Annular friction ring
      g.save();
      g.beginPath();
      g.arc(cx, cy, rOp, 0, 2 * Math.PI);
      g.arc(cx, cy, rIp, 0, 2 * Math.PI, true);
      g.fillStyle = C.fill; g.fill('evenodd');
      // Subtle radial hatch lines in annulus
      g.clip('evenodd');
      g.strokeStyle = C.dim; g.globalAlpha = 0.25; g.lineWidth = 0.9;
      for (let t = -rOp * 2; t <= rOp * 2; t += 8) {
        g.beginPath(); g.moveTo(cx + t, cy - rOp); g.lineTo(cx + t + rOp, cy + rOp); g.stroke();
      }
      g.restore();

      g.strokeStyle = C.ink; g.lineWidth = 1.7;
      g.beginPath(); g.arc(cx, cy, rOp, 0, 2 * Math.PI); g.stroke();
      g.beginPath(); g.arc(cx, cy, rIp, 0, 2 * Math.PI); g.stroke();

      // Centre lines
      centerLine(g, cx - rOp - 14, cy, cx + rOp + 14, cy, C);
      centerLine(g, cx, cy - rOp - 14, cx, cy + rOp + 14, C);

      // Mean radius circles: UW (accent solid), UP (info dashed)
      g.save();
      g.strokeStyle = C.accent; g.lineWidth = 1.6;
      g.beginPath(); g.arc(cx, cy, rmUWp, 0, 2 * Math.PI); g.stroke();
      g.strokeStyle = C.info; g.lineWidth = 1.3; g.setLineDash([5, 4]);
      g.beginPath(); g.arc(cx, cy, rmUPp, 0, 2 * Math.PI); g.stroke();
      g.restore();

      // Radius dimensions
      const aO = -Math.PI * 0.22;
      g.strokeStyle = C.accent; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(aO) * rOp, cy + Math.sin(aO) * rOp); g.stroke();
      drawArrowHead(g, cx + Math.cos(aO) * rOp, cy + Math.sin(aO) * rOp, aO, 6.5, C.accent);
      drawLabelPatch(g, 'rₒ=' + fmt(r.ro, 0), cx + Math.cos(aO) * (rOp + 14), cy + Math.sin(aO) * (rOp + 14), C, C.accent, 'center', 10);

      const aI = Math.PI * 0.72;
      g.strokeStyle = C.soft; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(aI) * rIp, cy + Math.sin(aI) * rIp); g.stroke();
      drawArrowHead(g, cx + Math.cos(aI) * rIp, cy + Math.sin(aI) * rIp, aI, 6, C.soft);
      drawLabelPatch(g, 'rᵢ=' + fmt(r.ri, 0), cx + Math.cos(aI) * (rIp * 0.55) - 24, cy + Math.sin(aI) * (rIp * 0.55) + 12, C, C.soft, 'center', 10);

      drawLabelPatch(g, 'z = ' + r.z + ' face' + (r.z > 1 ? 's' : '') + ' · F = ' + fmt(r.F, 0) + ' N', cx, gBox.y + gBox.h - 10, C, C.soft, 'center', 10);
    } else {
      // Cone clutch axial section showing r_i, r_o, alpha, F, N
      const cx = gBox.x + gBox.w * 0.5;
      const cy = gBox.y + gBox.h * 0.5;
      const aRad = (r.alphaDeg * Math.PI) / 180;
      const maxH = gBox.h * 0.38;
      const scale = maxH / r.ro;
      const rOp = r.ro * scale;
      const rIp = r.ri * scale;
      const slantDx = Math.min(gBox.w * 0.34, Math.max(24, (rOp - rIp) / Math.tan(aRad)));
      const x1 = cx - slantDx * 0.5;
      const x2 = cx + slantDx * 0.5;

      centerLine(g, gBox.x + 12, cy, gBox.x + gBox.w - 12, cy, C);

      // Female cone housing (outer)
      const fTop = [[x1 - 14, cy - rIp], [x1 - 14, cy - rOp - 12], [x2 + 10, cy - rOp - 12], [x2 + 10, cy - rOp], [x1, cy - rIp]];
      const fBot = fTop.map(([x, y]) => [x, 2 * cy - y]);
      for (const poly of [fTop, fBot]) {
        hatchPoly(g, poly, C, 45, 7, C.dim, 0.45);
        g.strokeStyle = C.ink; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(poly[0][0], poly[0][1]); poly.slice(1).forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.stroke();
      }
      // Male cone (inner)
      const mTop = [[x1, cy - 10], [x1, cy - rIp + 2], [x2, cy - rOp + 2], [x2, cy - 10]];
      const mBot = mTop.map(([x, y]) => [x, 2 * cy - y]);
      for (const poly of [mTop, mBot]) {
        hatchPoly(g, poly, C, -45, 7, C.dim, 0.45);
        g.strokeStyle = C.accent; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(poly[0][0], poly[0][1]); poly.slice(1).forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.stroke();
      }

      // Axial force arrow F
      g.strokeStyle = C.accent; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x2 + 46, cy); g.lineTo(x2 + 6, cy); g.stroke();
      drawArrowHead(g, x2 + 6, cy, Math.PI, 8, C.accent);
      drawLabelPatch(g, 'F', x2 + 34, cy - 14, C, C.accent, 'center', 11);

      // Normal force arrow N perpendicular to cone flank
      const mx = (x1 + x2) / 2, my = cy - (rIp + rOp) / 2;
      const nx = Math.sin(aRad), ny = -Math.cos(aRad);
      g.strokeStyle = C.info; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(mx - nx * 24, my - ny * 24); g.lineTo(mx, my); g.stroke();
      drawArrowHead(g, mx, my, Math.atan2(ny, nx), 7, C.info);
      drawLabelPatch(g, 'N = F/sin α', mx - nx * 36, my - ny * 22, C, C.info, 'center', 10);

      drawLabelPatch(g, 'α = ' + fmt(r.alphaDeg, 1) + '° · rᵢ=' + fmt(r.ri, 0) + ' · rₒ=' + fmt(r.ro, 0) + ' mm', cx, gBox.y + gBox.h - 10, C, C.accent, 'center', 10);
    }

    // --- Right panel: Pressure distribution p(r) plot ---
    const px = pBox.x, py = pBox.y, pw = pBox.w, ph = pBox.h;
    const pMaxPlot = Math.max(r.p_max_uw, r.pAllow, r.p_up) * 1.22;
    const xMap = rad => px + ((rad - r.ri) / (r.ro - r.ri)) * pw;
    const yMap = pVal => py + ph - (pVal / pMaxPlot) * ph;

    // Axes
    g.strokeStyle = C.soft; g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(px, py); g.lineTo(px, py + ph); g.lineTo(px + pw, py + ph);
    g.stroke();

    // Horizontal grid ticks (pressure MPa)
    g.font = `500 10px ${MONO}`;
    g.fillStyle = C.dim;
    g.textAlign = 'right'; g.textBaseline = 'middle';
    const nYTicks = 4;
    for (let i = 0; i <= nYTicks; i++) {
      const pv = (pMaxPlot * i) / nYTicks;
      const yy = yMap(pv);
      g.strokeStyle = C.grid; g.lineWidth = 1;
      g.beginPath(); g.moveTo(px, yy); g.lineTo(px + pw, yy); g.stroke();
      g.fillText(fmt(pv, 2), px - 6, yy);
    }

    // X ticks (r_i, r_m UW, r_o)
    g.textAlign = 'center'; g.textBaseline = 'top';
    const xTicks = [
      { v: r.ri, lbl: 'rᵢ ' + fmt(r.ri, 0) },
      { v: r.rmUW_mm, lbl: 'r_m ' + fmt(r.rmUW_mm, 1) },
      { v: r.ro, lbl: 'rₒ ' + fmt(r.ro, 0) }
    ];
    for (const tk of xTicks) {
      const xx = xMap(tk.v);
      g.strokeStyle = C.soft; g.lineWidth = 1;
      g.beginPath(); g.moveTo(xx, py + ph); g.lineTo(xx, py + ph + 4); g.stroke();
      g.fillStyle = C.soft;
      g.fillText(tk.lbl, xx, py + ph + 7);
    }
    drawLabelPatch(g, 'Radius r (mm)', px + pw / 2, py + ph + 28, C, C.dim, 'center', 10);
    drawLabelPatch(g, 'p(r) [MPa]', px + 36, py - 14, C, C.soft, 'center', 10);

    // Allowable pressure dashed line
    const yAllow = yMap(r.pAllow);
    const allowCol = r.pressurePass ? C.ok : C.fail;
    g.save();
    g.strokeStyle = allowCol; g.lineWidth = 1.4; g.setLineDash([6, 4]);
    g.beginPath(); g.moveTo(px, yAllow); g.lineTo(px + pw, yAllow); g.stroke();
    g.restore();
    // Place p_allow label left-aligned when high in plot so it never touches top-right legend
    const allowNearTop = (yAllow - py) < 52;
    drawLabelPatch(g, 'p_allow = ' + fmt(r.pAllow, 2) + ' MPa',
      allowNearTop ? px + 8 : px + pw - 4,
      yAllow - 10, C, allowCol, allowNearTop ? 'left' : 'right', 9.5);

    // Uniform pressure curve (horizontal line in info colour)
    const yUP = yMap(r.p_up);
    g.save();
    g.strokeStyle = C.info; g.lineWidth = 2.0; g.setLineDash([7, 4]);
    g.beginPath(); g.moveTo(px, yUP); g.lineTo(px + pw, yUP); g.stroke();
    g.restore();

    // Uniform wear curve p(r) = p_max * r_i / r (solid ochre with subtle fill)
    g.save();
    g.beginPath();
    const N = 80;
    for (let i = 0; i <= N; i++) {
      const rad = r.ri + (i / N) * (r.ro - r.ri);
      const xx = xMap(rad);
      const yy = yMap(r.pUniformWearAt(rad));
      if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
    }
    g.strokeStyle = C.accent; g.lineWidth = 2.3; g.stroke();
    // Subtle area fill under uniform wear
    g.lineTo(px + pw, py + ph);
    g.lineTo(px, py + ph);
    g.closePath();
    g.fillStyle = C.accent; g.globalAlpha = 0.11; g.fill();
    g.restore();

    // Peak marker at r_i
    const yPeak = yMap(r.p_max_uw);
    g.fillStyle = r.pressurePass ? C.accent : C.fail;
    g.beginPath(); g.arc(px, yPeak, 4, 0, 2 * Math.PI); g.fill();
    drawLabelPatch(g, 'p_max ' + fmt(r.p_max_uw, 2), px + 8, Math.max(py + 12, yPeak - 11), C, r.pressurePass ? C.accent : C.fail, 'left', 9.5);

    // Compact legend top-right of plot
    const legY = py + 10;
    const legX = px + pw - 6;
    g.save();
    g.strokeStyle = C.accent; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(legX - 108, legY); g.lineTo(legX - 90, legY); g.stroke();
    drawLabelPatch(g, 'Uniform wear', legX - 86, legY, C, C.accent, 'left', 9.5);
    g.strokeStyle = C.info; g.lineWidth = 1.8; g.setLineDash([5, 3]);
    g.beginPath(); g.moveTo(legX - 108, legY + 17); g.lineTo(legX - 90, legY + 17); g.stroke();
    drawLabelPatch(g, 'Uniform press.', legX - 86, legY + 17, C, C.info, 'left', 9.5);
    g.restore();
  }

  /* ---------- Tab 3 · Engagement Transient Plot ---------- */

  function drawEngagementCanvas() {
    const cv = $('fig-engagement');
    if (!cv || !cv.offsetParent) return;
    const ctx = prepCanvas(cv);
    if (!ctx) return;
    const { g, w, h, C } = ctx;
    const r = M.evaluateEngagement(state.engagement);

    const padL = 62, padR = 24, padT = 26, padB = 34;
    const gapY = 34;
    const pw = w - padL - padR;
    const hTop = (h - padT - padB - gapY) * 0.50;
    const hBot = (h - padT - padB - gapY) * 0.50;
    const yTop0 = padT;
    const yBot0 = padT + hTop + gapY;

    const tMax = r.series[r.series.length - 1].t || 1;
    const wMax = Math.max(r.omega1 * 1.18, 10);
    const pPeakKW = Math.max(r.peakPower / 1000, 0.5);
    const pMaxKW = pPeakKW * 1.22;

    const tx = t => padL + (t / tMax) * pw;
    const wy = om => yTop0 + hTop - (om / wMax) * hTop;
    const py = pW => yBot0 + hBot - ((pW / 1000) / pMaxKW) * hBot;

    // --- Top panel: Angular speeds ω1(t), ω2(t) ---
    g.strokeStyle = C.soft; g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(padL, yTop0); g.lineTo(padL, yTop0 + hTop); g.lineTo(padL + pw, yTop0 + hTop);
    g.stroke();

    g.font = `500 10px ${MONO}`;
    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let i = 0; i <= 3; i++) {
      const om = (wMax * i) / 3;
      const yy = wy(om);
      g.strokeStyle = C.grid; g.lineWidth = 1;
      g.beginPath(); g.moveTo(padL, yy); g.lineTo(padL + pw, yy); g.stroke();
      g.fillStyle = C.dim;
      g.fillText(fmt(om, 0), padL - 7, yy);
    }
    drawLabelPatch(g, 'Speed ω (rad/s)', padL + 48, yTop0 - 12, C, C.soft, 'center', 10);

    // ω1 constant line (dashed info)
    g.save();
    g.strokeStyle = C.info; g.lineWidth = 1.8; g.setLineDash([7, 4]);
    g.beginPath(); g.moveTo(padL, wy(r.omega1)); g.lineTo(padL + pw, wy(r.omega1)); g.stroke();
    g.restore();
    drawLabelPatch(g, 'ω₁ = ' + fmt(r.omega1, 1) + ' rad/s (const)', padL + pw - 6, wy(r.omega1) - 10, C, C.info, 'right', 9.5);

    // ω2(t) curve
    g.save();
    g.beginPath();
    r.series.forEach((pt, idx) => {
      const xx = tx(pt.t), yy = wy(pt.omega2);
      if (idx === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
    });
    g.strokeStyle = r.lockUp ? C.accent : C.fail;
    g.lineWidth = 2.4;
    g.stroke();
    g.restore();

    // --- Bottom panel: Slip power P_slip(t) ---
    g.strokeStyle = C.soft; g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(padL, yBot0); g.lineTo(padL, yBot0 + hBot); g.lineTo(padL + pw, yBot0 + hBot);
    g.stroke();

    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let i = 0; i <= 3; i++) {
      const pk = (pMaxKW * i) / 3;
      const yy = py(pk * 1000);
      g.strokeStyle = C.grid; g.lineWidth = 1;
      g.beginPath(); g.moveTo(padL, yy); g.lineTo(padL + pw, yy); g.stroke();
      g.fillStyle = C.dim;
      g.fillText(fmt(pk, 1), padL - 7, yy);
    }
    drawLabelPatch(g, 'Slip power P_slip (kW)', padL + 66, yBot0 - 12, C, C.soft, 'center', 10);

    // Shaded slip energy E = integral P dt
    g.save();
    g.beginPath();
    g.moveTo(tx(r.series[0].t), yBot0 + hBot);
    r.series.forEach(pt => g.lineTo(tx(pt.t), py(pt.P)));
    g.lineTo(tx(r.series[r.series.length - 1].t), yBot0 + hBot);
    g.closePath();
    g.fillStyle = r.lockUp ? C.accent : C.fail;
    g.globalAlpha = 0.16;
    g.fill();
    g.restore();

    // Slip power curve
    g.save();
    g.beginPath();
    r.series.forEach((pt, idx) => {
      const xx = tx(pt.t), yy = py(pt.P);
      if (idx === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
    });
    g.strokeStyle = r.lockUp ? C.accent : C.fail;
    g.lineWidth = 2.2;
    g.stroke();
    g.restore();

    // Shared X ticks (time s)
    g.font = `500 10px ${MONO}`;
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (let i = 0; i <= 5; i++) {
      const tv = (tMax * i) / 5;
      const xx = tx(tv);
      g.strokeStyle = C.soft; g.lineWidth = 1;
      g.beginPath(); g.moveTo(xx, yBot0 + hBot); g.lineTo(xx, yBot0 + hBot + 4); g.stroke();
      g.fillStyle = C.soft;
      g.fillText(fmt(tv, 2), xx, yBot0 + hBot + 6);
    }
    drawLabelPatch(g, 'Time t (s)', padL + pw / 2, h - 10, C, C.dim, 'center', 10);

    // Vertical markers for t_r (if > 0) and t_s (if lockUp)
    if (r.tr > 0 && r.tr < tMax) {
      const xr = tx(r.tr);
      g.save();
      g.strokeStyle = C.dim; g.lineWidth = 1.1; g.setLineDash([4, 4]);
      g.beginPath(); g.moveTo(xr, yTop0); g.lineTo(xr, yBot0 + hBot); g.stroke();
      g.restore();
      drawLabelPatch(g, 't_r=' + fmt(r.tr, 2) + 's', xr, yTop0 + 12, C, C.dim, 'center', 9.5);
    }

    if (r.lockUp && Number.isFinite(r.slipTime)) {
      const xs = tx(r.slipTime);
      g.save();
      g.strokeStyle = C.ok; g.lineWidth = 1.4; g.setLineDash([5, 4]);
      g.beginPath(); g.moveTo(xs, yTop0); g.lineTo(xs, yBot0 + hBot); g.stroke();
      g.restore();
      g.fillStyle = C.ok;
      g.beginPath(); g.arc(xs, wy(r.omega1), 4.5, 0, 2 * Math.PI); g.fill();
      drawLabelPatch(g, 'Lock-up t_s = ' + fmt(r.slipTime, 2) + ' s', Math.min(padL + pw - 60, xs), yTop0 + hTop - 14, C, C.ok, 'center', 9.5);

      // Peak power dot
      const xp = tx(r.peakPowerTime), yp = py(r.peakPower);
      g.fillStyle = C.accent;
      g.beginPath(); g.arc(xp, yp, 4, 0, 2 * Math.PI); g.fill();
      drawLabelPatch(g, 'P_peak ' + fmt(r.peakPower / 1000, 1) + ' kW', Math.max(padL + 58, Math.min(padL + pw - 62, xp + 44)), Math.max(yBot0 + 12, yp - 10), C, C.accent, 'center', 9.5);

      // Area label E
      drawLabelPatch(g, 'E = ' + fmt(r.slipHeat / 1000, 2) + ' kJ', tx(r.slipTime * 0.36), yBot0 + hBot - 18, C, C.accent, 'center', 10);
    } else {
      drawLabelPatch(g, 'NO LOCK-UP: T_c ≤ T_L (CONTINUOUS SLIP)', padL + pw * 0.5, yTop0 + hTop * 0.48, C, C.fail, 'center', 11);
    }
  }

  /* ---------- Tab 4 · Automatic & Overload Drawings ---------- */

  function drawAutoCanvas() {
    const cv = $('fig-auto');
    if (!cv || !cv.offsetParent) return;
    const ctx = prepCanvas(cv);
    if (!ctx) return;
    const { g, w, h, C } = ctx;
    const stacked = w < 640;

    if (state.autoMode === 'centrifugal') {
      const r = M.evaluateCentrifugal(state.centrifugal);
      const padL = 62, padR = 26, padT = 36, padB = 46;
      const pw = w - padL - padR, ph = h - padT - padB;
      const nMax = Math.max(3000, r.nRun * 1.15, r.nLock * 1.25, r.nE * 1.8);
      const tMax = Math.max(r.torqueAtRpm(nMax), r.Tload * 1.35, 40) * 1.1;

      const xM = rpm => padL + (rpm / nMax) * pw;
      const yM = trq => padT + ph - (trq / tMax) * ph;

      // Axes & grid
      g.strokeStyle = C.soft; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(padL, padT); g.lineTo(padL, padT + ph); g.lineTo(padL + pw, padT + ph); g.stroke();
      g.font = `500 10px ${MONO}`;
      g.textAlign = 'right'; g.textBaseline = 'middle';
      for (let i = 0; i <= 4; i++) {
        const tv = (tMax * i) / 4, yy = yM(tv);
        g.strokeStyle = C.grid; g.lineWidth = 1;
        g.beginPath(); g.moveTo(padL, yy); g.lineTo(padL + pw, yy); g.stroke();
        g.fillStyle = C.dim; g.fillText(fmt(tv, 0), padL - 7, yy);
      }
      g.textAlign = 'center'; g.textBaseline = 'top';
      for (let i = 0; i <= 5; i++) {
        const nv = (nMax * i) / 5, xx = xM(nv);
        g.strokeStyle = C.soft; g.lineWidth = 1;
        g.beginPath(); g.moveTo(xx, padT + ph); g.lineTo(xx, padT + ph + 4); g.stroke();
        g.fillStyle = C.soft; g.fillText(fmt(nv, 0), xx, padT + ph + 6);
      }
      drawLabelPatch(g, 'Driver speed n (rpm)', padL + pw / 2, h - 12, C, C.dim, 'center', 10);
      drawLabelPatch(g, 'Torque T (N·m)', padL + 44, padT - 14, C, C.soft, 'center', 10);

      // Dead zone [0, n_e] shaded
      if (r.nE > 0 && r.nE < nMax) {
        g.save();
        g.fillStyle = C.dim; g.globalAlpha = 0.08;
        g.fillRect(padL, padT, xM(r.nE) - padL, ph);
        g.restore();
        g.save();
        g.strokeStyle = C.dim; g.lineWidth = 1.2; g.setLineDash([5, 4]);
        g.beginPath(); g.moveTo(xM(r.nE), padT); g.lineTo(xM(r.nE), padT + ph); g.stroke();
        g.restore();
        drawLabelPatch(g, 'nₑ = ' + fmt(r.nE, 0) + ' rpm', Math.max(padL + 48, xM(r.nE)), padT + 14, C, C.soft, 'center', 9.5);
      }

      // Load torque line
      const yLoad = yM(r.Tload);
      g.save();
      g.strokeStyle = C.info; g.lineWidth = 1.6; g.setLineDash([7, 4]);
      g.beginPath(); g.moveTo(padL, yLoad); g.lineTo(padL + pw, yLoad); g.stroke();
      g.restore();
      drawLabelPatch(g, 'T_load = ' + fmt(r.Tload, 0) + ' N·m', padL + pw - 8, yLoad - 11, C, C.info, 'right', 9.5);

      // T(n) parabolic curve
      g.save();
      g.beginPath();
      const N = 140;
      for (let i = 0; i <= N; i++) {
        const nv = (i / N) * nMax;
        const xx = xM(nv), yy = yM(r.torqueAtRpm(nv));
        if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
      }
      g.strokeStyle = C.accent; g.lineWidth = 2.5; g.stroke();
      g.restore();

      // Lock-up intersection (n_lock, T_load)
      if (r.nLock < nMax) {
        g.fillStyle = C.info;
        g.beginPath(); g.arc(xM(r.nLock), yLoad, 4.5, 0, 2 * Math.PI); g.fill();
        drawLabelPatch(g, 'n_lock ' + fmt(r.nLock, 0), Math.min(padL + pw - 50, xM(r.nLock) + 4), yLoad + 14, C, C.info, 'center', 9.5);
      }

      // Operating speed cursor
      const xRun = xM(r.nRun), yRun = yM(r.T_run);
      const opCol = r.holdsLoad ? C.ok : (r.engaged ? C.warn : C.fail);
      g.save();
      g.strokeStyle = opCol; g.lineWidth = 1.4; g.setLineDash([4, 3]);
      g.beginPath(); g.moveTo(xRun, padT); g.lineTo(xRun, padT + ph); g.stroke();
      g.restore();
      g.fillStyle = opCol;
      g.beginPath(); g.arc(xRun, yRun, 5.5, 0, 2 * Math.PI); g.fill();
      drawLabelPatch(g, 'n_run=' + fmt(r.nRun, 0) + ' → ' + fmt(r.T_run, 1) + ' N·m',
        Math.max(padL + 78, Math.min(padL + pw - 78, xRun)), Math.max(padT + 32, yRun - 16), C, opCol, 'center', 10);
    }

    else if (state.autoMode === 'shearpin') {
      const r = M.evaluateShearPin(state.shearpin);
      const gBox = stacked
        ? { x: 14, y: 12, w: w - 28, h: h * 0.42 }
        : { x: 16, y: 14, w: w * 0.42 - 20, h: h - 28 };
      const pBox = stacked
        ? { x: 60, y: h * 0.54, w: w - 82, h: h * 0.35 }
        : { x: w * 0.45 + 48, y: 40, w: w * 0.55 - 72, h: h - 92 };

      // Left: flange + shear-pin pitch circle schematic
      const cx = gBox.x + gBox.w * 0.5, cy = gBox.y + gBox.h * 0.48;
      const radOut = Math.min(gBox.w, gBox.h) * 0.38;
      const radPitch = radOut * 0.68;
      g.beginPath(); g.arc(cx, cy, radOut, 0, 2 * Math.PI);
      g.fillStyle = C.fill; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 1.7; g.stroke();
      g.beginPath(); g.arc(cx, cy, radOut * 0.28, 0, 2 * Math.PI);
      g.fillStyle = C.paper; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 1.4; g.stroke();
      // Pitch circle dash-dot
      g.save();
      g.strokeStyle = C.dim; g.lineWidth = 1; g.setLineDash([12, 3, 2, 3]);
      g.beginPath(); g.arc(cx, cy, radPitch, 0, 2 * Math.PI); g.stroke();
      g.restore();
      centerLine(g, cx - radOut - 10, cy, cx + radOut + 10, cy, C);
      centerLine(g, cx, cy - radOut - 10, cx, cy + radOut + 10, C);

      const nDraw = Math.min(8, r.nPlanes);
      const pinRpx = Math.max(4, Math.min(11, (r.d / 20) * 12));
      for (let i = 0; i < nDraw; i++) {
        const a = (i * 2 * Math.PI) / nDraw;
        const px = cx + Math.cos(a) * radPitch;
        const py = cy + Math.sin(a) * radPitch;
        // Hardened bushing
        g.beginPath(); g.arc(px, py, pinRpx + 3, 0, 2 * Math.PI);
        g.fillStyle = C.panel; g.fill(); g.strokeStyle = C.soft; g.lineWidth = 1.2; g.stroke();
        // Shear pin
        g.beginPath(); g.arc(px, py, pinRpx, 0, 2 * Math.PI);
        g.fillStyle = C.accent; g.fill();
      }
      // Pitch radius callout
      const aR = -Math.PI * 0.32;
      g.strokeStyle = C.accent; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(aR) * radPitch, cy + Math.sin(aR) * radPitch); g.stroke();
      drawArrowHead(g, cx + Math.cos(aR) * radPitch, cy + Math.sin(aR) * radPitch, aR, 6.5, C.accent);
      drawLabelPatch(g, 'R=' + fmt(r.R, 0) + ' mm', cx + Math.cos(aR) * radPitch * 0.65 + 24, cy + Math.sin(aR) * radPitch * 0.65 - 12, C, C.accent, 'center', 9.5);
      drawLabelPatch(g, 'n_planes = ' + r.nPlanes + ' · d = ' + fmt(r.d, 1) + ' mm', cx, gBox.y + gBox.h - 10, C, C.soft, 'center', 10);

      // Right: T_break(d) quadratic curve (auto-scaled around d_req and d)
      const dMax = Math.max(8, r.dReq * 1.65, r.d * 1.45);
      const tMax = Math.max(r.breakTorqueAtD(dMax), r.Ttarget * 1.25);
      const xM = d => pBox.x + (d / dMax) * pBox.w;
      const yM = trq => pBox.y + pBox.h - (trq / tMax) * pBox.h;

      g.strokeStyle = C.soft; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(pBox.x, pBox.y); g.lineTo(pBox.x, pBox.y + pBox.h); g.lineTo(pBox.x + pBox.w, pBox.y + pBox.h); g.stroke();
      g.font = `500 10px ${MONO}`;
      g.textAlign = 'right'; g.textBaseline = 'middle';
      for (let i = 0; i <= 4; i++) {
        const tv = (tMax * i) / 4, yy = yM(tv);
        g.strokeStyle = C.grid; g.lineWidth = 1;
        g.beginPath(); g.moveTo(pBox.x, yy); g.lineTo(pBox.x + pBox.w, yy); g.stroke();
        g.fillStyle = C.dim; g.fillText(fmt(tv, 0), pBox.x - 7, yy);
      }
      g.textAlign = 'center'; g.textBaseline = 'top';
      for (let i = 0; i <= 4; i++) {
        const dv = (dMax * i) / 4, xx = xM(dv);
        g.strokeStyle = C.soft; g.lineWidth = 1;
        g.beginPath(); g.moveTo(xx, pBox.y + pBox.h); g.lineTo(xx, pBox.y + pBox.h + 4); g.stroke();
        g.fillStyle = C.soft; g.fillText(fmt(dv, 1), xx, pBox.y + pBox.h + 6);
      }
      drawLabelPatch(g, 'Pin neck diameter d (mm)', pBox.x + pBox.w / 2, pBox.y + pBox.h + 28, C, C.dim, 'center', 10);
      drawLabelPatch(g, 'T_break (N·m)', pBox.x + 42, pBox.y - 14, C, C.soft, 'center', 10);

      // Target torque dashed line
      const yT = yM(r.Ttarget);
      g.save();
      g.strokeStyle = C.info; g.lineWidth = 1.5; g.setLineDash([6, 4]);
      g.beginPath(); g.moveTo(pBox.x, yT); g.lineTo(pBox.x + pBox.w, yT); g.stroke();
      g.restore();
      drawLabelPatch(g, 'T_target = ' + fmt(r.Ttarget, 0) + ' N·m', pBox.x + pBox.w - 6, yT - 11, C, C.info, 'right', 9.5);

      // Curve
      g.save();
      g.beginPath();
      for (let i = 0; i <= 100; i++) {
        const dv = (i / 100) * dMax;
        const xx = xM(dv), yy = yM(r.breakTorqueAtD(dv));
        if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
      }
      g.strokeStyle = C.accent; g.lineWidth = 2.4; g.stroke();
      g.restore();

      // d_req marker
      if (r.dReq <= dMax) {
        const xReq = xM(r.dReq);
        g.save();
        g.strokeStyle = C.info; g.lineWidth = 1.1; g.setLineDash([3, 3]);
        g.beginPath(); g.moveTo(xReq, yT); g.lineTo(xReq, pBox.y + pBox.h); g.stroke();
        g.restore();
        g.fillStyle = C.info;
        g.beginPath(); g.arc(xReq, yT, 4.5, 0, 2 * Math.PI); g.fill();
        drawLabelPatch(g, 'd_req ' + fmt(r.dReq, 2) + ' mm', Math.max(pBox.x + 54, Math.min(pBox.x + pBox.w - 54, xReq)), yT + 14, C, C.info, 'center', 9.5);
      }

      // Selected pin point
      const xCur = xM(r.d), yCur = yM(r.Tbreak);
      const curCol = r.withinBand ? C.ok : C.warn;
      g.fillStyle = curCol;
      g.beginPath(); g.arc(xCur, yCur, 5.5, 0, 2 * Math.PI); g.fill();
      drawLabelPatch(g, 'd=' + fmt(r.d, 1) + ' → ' + fmt(r.Tbreak, 0) + ' N·m',
        Math.max(pBox.x + 68, Math.min(pBox.x + pBox.w - 68, xCur)), Math.max(pBox.y + 14, yCur - 16), C, curCol, 'center', 9.5);
    }

    else {
      // 4C · Friction slip clutch: torque-limiter transfer characteristic T_out vs T_in
      const r = M.evaluateSlipClutch(state.slip);
      const padL = 62, padR = 26, padT = 36, padB = 46;
      const pw = w - padL - padR, ph = h - padT - padB;
      const tMax = Math.max(r.TmaxDrive * 1.45, r.Tlim * 1.35, r.Tnom * 2.0, 100);

      const xM = t => padL + (t / tMax) * pw;
      const yM = t => padT + ph - (t / tMax) * ph;

      g.strokeStyle = C.soft; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(padL, padT); g.lineTo(padL, padT + ph); g.lineTo(padL + pw, padT + ph); g.stroke();
      g.font = `500 10px ${MONO}`;
      g.textAlign = 'right'; g.textBaseline = 'middle';
      for (let i = 0; i <= 4; i++) {
        const tv = (tMax * i) / 4, yy = yM(tv);
        g.strokeStyle = C.grid; g.lineWidth = 1;
        g.beginPath(); g.moveTo(padL, yy); g.lineTo(padL + pw, yy); g.stroke();
        g.fillStyle = C.dim; g.fillText(fmt(tv, 0), padL - 7, yy);
      }
      g.textAlign = 'center'; g.textBaseline = 'top';
      for (let i = 0; i <= 4; i++) {
        const tv = (tMax * i) / 4, xx = xM(tv);
        g.strokeStyle = C.soft; g.lineWidth = 1;
        g.beginPath(); g.moveTo(xx, padT + ph); g.lineTo(xx, padT + ph + 4); g.stroke();
        g.fillStyle = C.soft; g.fillText(fmt(tv, 0), xx, padT + ph + 6);
      }
      drawLabelPatch(g, 'Applied overload torque T_in (N·m)', padL + pw / 2, h - 12, C, C.dim, 'center', 10);
      drawLabelPatch(g, 'Transmitted T_out (N·m)', padL + 66, padT - 14, C, C.soft, 'center', 10);

      // Safe protection window band [T_nom, T_maxDrive]
      g.save();
      g.fillStyle = C.ok; g.globalAlpha = 0.09;
      g.fillRect(padL, yM(r.TmaxDrive), pw, yM(r.Tnom) - yM(r.TmaxDrive));
      g.restore();

      // T_nom and T_maxDrive reference lines
      g.save();
      g.strokeStyle = C.info; g.lineWidth = 1.3; g.setLineDash([6, 4]);
      g.beginPath(); g.moveTo(padL, yM(r.Tnom)); g.lineTo(padL + pw, yM(r.Tnom)); g.stroke();
      g.strokeStyle = C.fail;
      g.beginPath(); g.moveTo(padL, yM(r.TmaxDrive)); g.lineTo(padL + pw, yM(r.TmaxDrive)); g.stroke();
      g.restore();
      drawLabelPatch(g, 'T_nom = ' + fmt(r.Tnom, 0) + ' N·m', padL + pw - 8, yM(r.Tnom) + 11, C, C.info, 'right', 9.5);
      drawLabelPatch(g, 'Drivetrain limit T_max = ' + fmt(r.TmaxDrive, 0) + ' N·m', padL + pw - 8, yM(r.TmaxDrive) - 11, C, C.fail, 'right', 9.5);

      // Unprotected 1:1 line (dashed dim)
      g.save();
      g.strokeStyle = C.dim; g.lineWidth = 1.1; g.setLineDash([4, 4]);
      g.beginPath(); g.moveTo(xM(0), yM(0)); g.lineTo(xM(tMax), yM(tMax)); g.stroke();
      g.restore();

      // Torque limiter characteristic: 45° ramp to knee at T_lim, then flat plateau
      const kneeT = Math.min(r.Tlim, tMax);
      const colLim = r.windowPass ? C.accent : C.fail;
      g.save();
      g.strokeStyle = colLim; g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(xM(0), yM(0));
      g.lineTo(xM(kneeT), yM(kneeT));
      g.lineTo(xM(tMax), yM(kneeT));
      g.stroke();
      g.restore();

      g.fillStyle = colLim;
      g.beginPath(); g.arc(xM(kneeT), yM(kneeT), 5.5, 0, 2 * Math.PI); g.fill();
      drawLabelPatch(g, 'Slip knee T_lim = ' + fmt(r.Tlim, 1) + ' N·m',
        Math.max(padL + 84, Math.min(padL + pw - 84, xM(kneeT))), Math.max(padT + 14, yM(kneeT) - 16), C, colLim, 'center', 10);
      drawLabelPatch(g, 'SLIP PLATEAU (TORQUE CAPPED)', padL + pw * 0.72, Math.min(padT + ph - 14, yM(kneeT) + 16), C, C.soft, 'center', 9.5);
    }
  }

  /* ---------- UI Helpers & Readout Updates ---------- */

  function setVerdictCell(id, kind, value, sub, kicker) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('pass', 'fail', 'warn', 'info');
    el.classList.add(kind);
    if (kicker !== undefined) el.querySelector('.v-kicker').textContent = kicker;
    el.querySelector('.v-value').textContent = value;
    el.querySelector('.v-sub').textContent = sub;
  }

  function renderIssues(containerId, items) {
    const el = $(containerId);
    if (!el) return;
    el.innerHTML = items.map(it =>
      `<div class="issue-item ${it.kind}"><strong>${it.title}:</strong> ${it.body}</div>`
    ).join('');
  }

  /* ---------- Tab 1 · 3D WebGL Stage & Fallback Controller ---------- */

  let renderer3D = null;
  let webglAvailable = false;

  function initRenderer3D() {
    const cv3d = $('fig-types-3d');
    if (cv3d && window.Clutch3D) {
      renderer3D = window.Clutch3D.createRenderer(cv3d);
    }
    webglAvailable = Boolean(renderer3D);
    if (!webglAvailable) {
      state.typesMode = '2d';
    }
  }

  function resetCamera(redraw = true) {
    if (window.Clutch3D) {
      const p = window.Clutch3D.homePoseFor(state.typeId);
      state.camYaw = p.yaw;
      state.camPitch = p.pitch;
      state.camZoom = p.zoom;
    } else {
      state.camYaw = 1.12;
      state.camPitch = 0.24;
      state.camZoom = 1.0;
    }
    if (redraw) drawTypesStage();
  }

  function syncTypesModeUI() {
    const is3D = state.typesMode === '3d' && webglAvailable;
    const meta = M.CLUTCH_TYPES.find(t => t.id === state.typeId) || M.CLUTCH_TYPES[0];
    const idx = M.CLUTCH_TYPES.findIndex(t => t.id === meta.id) + 1;

    $('fig-types-3d').classList.toggle('hidden', !is3D);
    $('fig-types').classList.toggle('hidden', is3D);
    $('stage-3d-legend').classList.toggle('hidden', !is3D);
    $('orbit-controls').classList.toggle('hidden', !is3D);
    $('btn-cutaway').classList.toggle('hidden', !is3D);
    $('btn-explode').classList.toggle('hidden', !is3D);

    $('btn-mode-3d').disabled = !webglAvailable;
    $('btn-mode-3d').classList.toggle('active', is3D);
    $('btn-mode-3d').setAttribute('aria-pressed', String(is3D));
    $('btn-mode-2d').classList.toggle('active', !is3D);
    $('btn-mode-2d').setAttribute('aria-pressed', String(!is3D));

    $('btn-cutaway').classList.toggle('active', state.cutaway);
    $('btn-cutaway').setAttribute('aria-pressed', String(state.cutaway));
    $('btn-explode').classList.toggle('active', state.exploded);
    $('btn-explode').setAttribute('aria-pressed', String(state.exploded));

    $('t-fig-label').textContent = is3D
      ? `FIG. 1.${idx} · ${meta.name.toUpperCase()} — 3D VIEW`
      : `FIG. 1.${idx} · ${meta.name.toUpperCase()} — 2D SECTION SCHEMATIC`;

    $('t-stage-hint').textContent = is3D
      ? 'Drag to orbit · Scroll to zoom · Double-click to reset · Switch 3D / 2D Section, Cutaway, or Explode above'
      : ('ISO-128 section schematic · driving left · driven right · torque path in ochre' +
         (webglAvailable ? '' : ' · 3D WebGL unavailable'));
  }

  function drawTypesStage() {
    if (state.typesMode === '3d' && renderer3D) {
      const cv3d = $('fig-types-3d');
      if (!cv3d || !cv3d.offsetParent) return;
      const res = M.evaluateType(state.typeId, {
        engaged: state.tEngaged,
        rpm1: state.tRpm1,
        loadTorque: state.tLoad,
        capacity: state.tCap,
        overrun: state.tOverrun,
        pinIntact: state.tPinIntact
      });
      const ok = renderer3D.draw({
        typeId: state.typeId,
        yaw: state.camYaw,
        pitch: state.camPitch,
        zoom: state.camZoom,
        cut: state.cutaway,
        separate: state.animExplode,
        angleA: state.theta1,
        angleB: state.theta2,
        sim: {
          engaged: res.engaged,
          powerPath: res.powerPath,
          status: res.status,
          sheared: Boolean(res.sheared),
          engage: state.animEngage,
          shoeLift: state.animLift,
          preloadFrac: (state.tCap - 20) / 220
        }
      });
      if (ok) return;
    }
    drawTypesCanvas();
  }

  /* ---------- Tab 1 · Types UI ---------- */

  function buildTypeSelector() {
    const box = $('type-selector');
    box.innerHTML = M.CLUTCH_TYPES.map((t, i) =>
      `<button class="type-btn${t.id === state.typeId ? ' active' : ''}" data-type="${t.id}" type="button">` +
      `<span class="type-num">${i + 1}</span><span>${t.name}</span></button>`
    ).join('');
    box.querySelectorAll('.type-btn').forEach(btn => {
      btn.addEventListener('click', () => selectType(btn.dataset.type));
    });
  }

  function selectType(typeId) {
    const meta = M.CLUTCH_TYPES.find(t => t.id === typeId) || M.CLUTCH_TYPES[0];
    state.typeId = meta.id;
    state.tEngaged = meta.defaults.engaged;
    state.tRpm1 = meta.defaults.rpm1;
    state.tLoad = meta.defaults.loadTorque;
    state.tCap = meta.defaults.capacity;
    state.tOverrun = Boolean(meta.defaults.overrun);
    state.tPinIntact = true;
    state.theta1 = 0;
    state.theta2 = 0;
    const initRes = M.evaluateType(meta.id, {
      engaged: state.tEngaged,
      rpm1: state.tRpm1,
      loadTorque: state.tLoad,
      capacity: state.tCap,
      overrun: state.tOverrun,
      pinIntact: state.tPinIntact
    });
    state.animEngage = initRes.engaged ? 1 : 0;
    state.animLift = initRes.shoeLift ?? 0;
    state.animShear = initRes.sheared ? 1 : 0;
    resetCamera(false);

    $('type-selector').querySelectorAll('.type-btn').forEach(b => b.classList.toggle('active', b.dataset.type === meta.id));

    // Configure control visibility per principle
    const hasManualToggle = ['claw', 'single-plate', 'cone', 'multi-plate', 'electromagnetic'].includes(meta.id);
    $('t-actuation-row').classList.toggle('hidden', !hasManualToggle);
    $('t-freewheel-row').classList.toggle('hidden', meta.id !== 'freewheel');
    $('t-shearpin-row').classList.toggle('hidden', meta.id !== 'shear-pin');
    $('row-t-cap').classList.toggle('hidden', meta.id === 'claw' || meta.id === 'centrifugal' || meta.id === 'freewheel');

    // Adjust input speed range (allow negative for freewheel)
    const rpmInput = $('in-t-rpm');
    if (meta.id === 'freewheel') {
      rpmInput.min = '-1200'; rpmInput.max = '1500';
    } else if (meta.id === 'centrifugal') {
      rpmInput.min = '0'; rpmInput.max = '2400';
    } else {
      rpmInput.min = '0'; rpmInput.max = '1800';
    }
    rpmInput.value = state.tRpm1;
    $('in-t-load').value = state.tLoad;
    $('in-t-cap').value = state.tCap;

    if (meta.id === 'electromagnetic') {
      $('btn-engage').textContent = 'Coil ON (Engaged)';
      $('btn-release').textContent = 'Coil OFF (Released)';
    } else {
      $('btn-engage').textContent = 'Engaged';
      $('btn-release').textContent = 'Released';
    }

    if (meta.id === 'slip') $('lbl-t-cap').textContent = 'Limiting torque T_lim';
    else if (meta.id === 'shear-pin') $('lbl-t-cap').textContent = 'Pin breaking torque T_break';
    else $('lbl-t-cap').textContent = 'Friction torque capacity';

    // Update prose & chips
    $('t-name').textContent = meta.name;
    $('t-chips').innerHTML = meta.chips.map(c => `<span class="chip ${c.kind}">${c.text}</span>`).join('');
    $('t-summary').textContent = meta.summary;
    $('t-notes').innerHTML = meta.notes.map(n => `<li>${n}</li>`).join('');
    syncTypesModeUI();

    updateTypes();
  }

  function updateTypes() {
    // Auto-shear shear pin if load exceeds breaking torque
    if (state.typeId === 'shear-pin' && state.tLoad > state.tCap) {
      state.tPinIntact = false;
    }

    const res = M.evaluateType(state.typeId, {
      engaged: state.tEngaged,
      rpm1: state.tRpm1,
      loadTorque: state.tLoad,
      capacity: state.tCap,
      overrun: state.tOverrun,
      pinIntact: state.tPinIntact
    });

    $('btn-engage').classList.toggle('solid', state.tEngaged);
    $('btn-release').classList.toggle('solid', !state.tEngaged);

    if (state.typeId === 'freewheel') {
      $('btn-fw-fwd').classList.toggle('solid', !state.tOverrun && state.tRpm1 > 0);
      $('btn-fw-rev').classList.toggle('solid', !state.tOverrun && state.tRpm1 < 0);
      $('btn-fw-ovr').classList.toggle('solid', state.tOverrun);
    }

    $('o-t-rpm').textContent = fmt(state.tRpm1, 0) + ' rpm';
    $('o-t-load').textContent = fmt(state.tLoad, 0) + ' N·m';
    $('o-t-cap').textContent = fmt(state.tCap, 0) + ' N·m';
    $('t-control-note').textContent = res.note;

    setVerdictCell('t-v-state', res.statusKind, res.status, res.note);
    setVerdictCell('t-v-speed', 'info',
      fmt(res.rpm1, 0) + ' / ' + fmt(res.rpm2, 0) + ' rpm',
      'ω₁ = ' + fmt(res.omega1, 1) + ' · ω₂ = ' + fmt(res.omega2, 1) + ' rad/s');
    setVerdictCell('t-v-torque', res.powerPath ? 'pass' : 'info',
      fmt(res.torqueTransmitted, 1) + ' N·m',
      Number.isFinite(res.torqueCapacity)
        ? 'capacity ' + fmt(res.torqueCapacity, 1) + ' N·m'
        : 'positive jaw lock');

    const slipPower = Math.abs(res.torqueTransmitted * res.slipOmega);
    $('tbl-types').innerHTML =
      `<tr><th>Input speed n₁</th><td>${fmt(res.rpm1, 0)} rpm (${fmt(res.omega1, 1)} rad/s)</td></tr>` +
      `<tr><th>Output speed n₂</th><td>${fmt(res.rpm2, 0)} rpm (${fmt(res.omega2, 1)} rad/s)</td></tr>` +
      `<tr><th>Relative slip Δω = ω₁ − ω₂</th><td>${fmt(res.slipOmega, 1)} rad/s</td></tr>` +
      `<tr><th>Transmitted torque</th><td>${fmt(res.torqueTransmitted, 1)} N·m</td></tr>` +
      `<tr><th>Interface slip power</th><td>${fmt(slipPower / 1000, 2)} kW</td></tr>` +
      (res.engageRpm !== undefined ? `<tr><th>Engagement speed nₑ</th><td>${fmt(res.engageRpm, 0)} rpm</td></tr>` : '');

    if (!state.playing) {
      state.animEngage = res.engaged ? 1 : 0;
      state.animLift = res.shoeLift ?? 0;
      state.animShear = res.sheared ? 1 : 0;
      state.animExplode = state.exploded ? 1 : 0;
    }
    drawTypesStage();
  }

  /* ---------- Tab 2 · Friction Torque UI ---------- */

  function syncFrictionInputs() {
    const f = state.friction;
    $('btn-ftype-plate').classList.toggle('solid', f.type === 'plate');
    $('btn-ftype-cone').classList.toggle('solid', f.type === 'cone');
    $('row-f-alpha').classList.toggle('hidden', f.type !== 'cone');
    $('in-f-mu').value = f.mu;
    $('in-f-F').value = f.F;
    $('in-f-ri').value = f.ri;
    $('in-f-ro').value = f.ro;
    $('in-f-z').value = f.z;
    $('in-f-alpha').value = f.alphaDeg;
    $('in-f-Td').value = f.Tdemand;
    $('in-f-K').value = f.K;
    $('in-f-pallow').value = f.pAllow;
  }

  function updateFriction() {
    const f = state.friction;
    if (f.ro <= f.ri + 5) {
      f.ro = f.ri + 5;
      $('in-f-ro').value = f.ro;
    }
    const r = M.evaluateFriction(f);

    $('o-f-mu').textContent = fmt(f.mu, 2);
    $('o-f-F').textContent = fmt(f.F, 0) + ' N';
    $('o-f-ri').textContent = fmt(f.ri, 0) + ' mm';
    $('o-f-ro').textContent = fmt(f.ro, 0) + ' mm';
    $('o-f-z').textContent = String(f.z);
    $('o-f-alpha').textContent = fmt(f.alphaDeg, 1) + '°';
    $('o-f-Td').textContent = fmt(f.Tdemand, 0) + ' N·m';
    $('o-f-K').textContent = fmt(f.K, 1);
    $('o-f-pallow').textContent = fmt(f.pAllow, 2) + ' MPa';

    $('f-fig-label').textContent = f.type === 'cone'
      ? 'FIG. 2 · CONE CLUTCH SECTION & RADIAL PRESSURE DISTRIBUTION p(r)'
      : 'FIG. 2 · ANNULAR PLATE & RADIAL PRESSURE DISTRIBUTION p(r)';

    setVerdictCell('f-v-cap', r.capacityPass ? 'pass' : 'fail',
      r.capacityPass ? 'PASS' : 'FAIL',
      'T_uw = ' + fmt(r.T_uw, 1) + ' vs. K·T_d = ' + fmt(r.Treq, 1) + ' N·m');
    setVerdictCell('f-v-press', r.pressurePass ? 'pass' : 'fail',
      r.pressurePass ? 'PASS' : 'FAIL',
      'p_max = ' + fmt(r.p_max_uw, 3) + ' vs. ' + fmt(r.pAllow, 2) + ' MPa');
    setVerdictCell('f-v-comp', 'info',
      fmt((r.T_up / r.T_uw - 1) * 100, 1) + '% higher',
      'T_up = ' + fmt(r.T_up, 1) + ' N·m (new-lining bound)');

    $('tbl-friction').innerHTML =
      `<tr><th>Mean radius r_m (uniform wear)</th><td>${fmt(r.rmUW_mm, 2)} mm</td></tr>` +
      `<tr><th>Mean radius r_m (uniform press.)</th><td>${fmt(r.rmUP_mm, 2)} mm</td></tr>` +
      `<tr><th>Torque capacity T_uw (conservative)</th><td class="${r.capacityPass ? 'tag-ok' : 'tag-fail'}">${fmt(r.T_uw, 1)} N·m</td></tr>` +
      `<tr><th>Torque capacity T_up (new facing)</th><td>${fmt(r.T_up, 1)} N·m</td></tr>` +
      `<tr><th>Required torque K · T_demand</th><td>${fmt(r.Treq, 1)} N·m</td></tr>` +
      `<tr><th>Normal force per face N</th><td>${fmt(r.N, 0)} N</td></tr>` +
      (r.type === 'cone' ? `<tr><th>Engaging axial force F_eng</th><td>${fmt(r.F_engage, 0)} N</td></tr>` : '') +
      `<tr><th>Contact area per face A</th><td>${fmt(r.areaFace_mm2, 0)} mm²</td></tr>` +
      `<tr><th>Peak pressure p_max (UW, at rᵢ)</th><td class="${r.pressurePass ? 'tag-ok' : 'tag-fail'}">${fmt(r.p_max_uw, 3)} MPa</td></tr>` +
      `<tr><th>Uniform pressure p_up</th><td>${fmt(r.p_up, 3)} MPa</td></tr>`;

    $('f-formula').textContent = r.type === 'cone'
      ? 'r_m(UW) = (rₒ + rᵢ) / 2\n' +
        'r_m(UP) = (2/3) · (rₒ³ − rᵢ³) / (rₒ² − rᵢ²)\n' +
        'T       = μ · F · z · r_m / sin α'
      : 'r_m(UW) = (rₒ + rᵢ) / 2\n' +
        'r_m(UP) = (2/3) · (rₒ³ − rᵢ³) / (rₒ² − rᵢ²)\n' +
        'T       = μ · F · z · r_m';

    const issues = [];
    if (r.selfLocking) {
      issues.push({
        kind: 'warn',
        title: 'Self-locking cone angle',
        body: `α = ${fmt(r.alphaDeg, 1)}° ≤ arctan(μ) = ${fmt(r.selfLockAngleDeg, 1)}°. The cone may wedge and require an active pull-off force to disengage.`
      });
    }
    if (!r.capacityPass) {
      issues.push({
        kind: 'error',
        title: 'Insufficient torque capacity',
        body: `Uniform-wear capacity ${fmt(r.T_uw, 1)} N·m is below K·T_demand = ${fmt(r.Treq, 1)} N·m. Increase clamping force F, outer radius rₒ, or active faces z.`
      });
    }
    if (!r.pressurePass) {
      issues.push({
        kind: 'error',
        title: 'Allowable lining pressure exceeded',
        body: `Inner-edge uniform-wear peak pressure ${fmt(r.p_max_uw, 3)} MPa exceeds p_allow = ${fmt(r.pAllow, 2)} MPa. Enlarge friction area or reduce F.`
      });
    }
    if (r.capacityPass && r.pressurePass && !r.selfLocking) {
      issues.push({
        kind: 'ok',
        title: 'Both checks satisfied',
        body: `Conservative uniform-wear torque margin is ${fmt(r.torqueMargin, 2)}× required torque and peak contact pressure stays within p_allow.`
      });
    }
    renderIssues('f-issues', issues);
    drawFrictionCanvas();
  }

  /* ---------- Tab 3 · Engagement UI ---------- */

  function syncEngagementInputs() {
    const e = state.engagement;
    $('in-e-n1').value = e.n1;
    $('in-e-J2').value = e.J2;
    $('in-e-Tc').value = e.Tc;
    $('in-e-TL').value = e.TL;
    $('in-e-tr').value = e.tr;
    $('in-e-m').value = e.mPlate;
    $('in-e-c').value = e.cPlate;
    $('in-e-dTlim').value = e.dTLimit;
  }

  function updateEngagement() {
    const e = state.engagement;
    const r = M.evaluateEngagement(e);

    $('o-e-n1').textContent = fmt(e.n1, 0) + ' rpm';
    $('o-e-J2').textContent = fmt(e.J2, 2) + ' kg·m²';
    $('o-e-Tc').textContent = fmt(e.Tc, 0) + ' N·m';
    $('o-e-TL').textContent = fmt(e.TL, 0) + ' N·m';
    $('o-e-tr').textContent = fmt(e.tr, 2) + ' s';
    $('o-e-m').textContent = fmt(e.mPlate, 1) + ' kg';
    $('o-e-c').textContent = fmt(e.cPlate, 0) + ' J/(kg·K)';
    $('o-e-dTlim').textContent = fmt(e.dTLimit, 0) + ' K';

    setVerdictCell('e-v-lock', r.lockUp ? 'pass' : 'fail',
      r.lockUp ? 'PASS' : 'FAIL',
      r.lockUp ? 'slip time t_s = ' + fmt(r.slipTime, 3) + ' s' : 'T_c ≤ T_L: cannot accelerate load');
    setVerdictCell('e-v-temp', r.thermalPass ? 'pass' : 'fail',
      r.thermalPass ? 'PASS' : 'FAIL',
      r.lockUp ? 'ΔT = ' + fmt(r.deltaT, 1) + ' K (limit ' + fmt(e.dTLimit, 0) + ' K)' : 'unbounded heating');
    setVerdictCell('e-v-heat', 'info',
      r.lockUp ? fmt(r.slipHeat / 1000, 2) + ' kJ' : '∞',
      r.lockUp ? 'step check: ' + fmt(r.analyticE / 1000, 2) + ' kJ' : 'continuous slip');
    setVerdictCell('e-v-power', 'info',
      fmt(r.peakPower / 1000, 2) + ' kW',
      'at t = ' + fmt(r.peakPowerTime, 3) + ' s');

    $('tbl-engagement').innerHTML =
      `<tr><th>Driver angular speed ω₁</th><td>${fmt(r.omega1, 2)} rad/s</td></tr>` +
      `<tr><th>Slip time t_s</th><td class="${r.lockUp ? 'tag-ok' : 'tag-fail'}">${r.lockUp ? fmt(r.slipTime, 3) + ' s' : 'no lock-up'}</td></tr>` +
      `<tr><th>Dissipated slip heat E</th><td>${r.lockUp ? fmt(r.slipHeat / 1000, 3) + ' kJ' : '∞'}</td></tr>` +
      `<tr><th>Analytic step heat (t_r = 0)</th><td>${r.lockUp ? fmt(r.analyticE / 1000, 3) + ' kJ' : '∞'}</td></tr>` +
      `<tr><th>Kinetic energy gained ½·J₂·ω₁²</th><td>${r.lockUp ? fmt(r.kineticGain / 1000, 3) + ' kJ' : '0.000 kJ'}</td></tr>` +
      `<tr><th>Load work during slip W_L</th><td>${r.lockUp ? fmt(r.loadWork / 1000, 3) + ' kJ' : '—'}</td></tr>` +
      `<tr><th>Peak slip power P_peak</th><td>${fmt(r.peakPower / 1000, 2)} kW</td></tr>` +
      `<tr><th>Adiabatic temperature rise ΔT</th><td class="${r.thermalPass ? 'tag-ok' : 'tag-fail'}">${r.lockUp ? fmt(r.deltaT, 1) + ' K' : '∞'}</td></tr>`;

    const issues = [];
    if (!r.lockUp) {
      issues.push({
        kind: 'error',
        title: 'Clutch cannot lock up',
        body: `Clutch torque T_c = ${fmt(e.Tc, 0)} N·m does not exceed constant load torque T_L = ${fmt(e.TL, 0)} N·m. Raise T_c above T_L (typically ≥ 2·T_L for prompt acceleration).`
      });
    } else if (!r.thermalPass) {
      issues.push({
        kind: 'error',
        title: 'Single-engagement temperature limit exceeded',
        body: `Adiabatic plate rise ΔT = ${fmt(r.deltaT, 1)} K exceeds ΔT_limit = ${fmt(e.dTLimit, 0)} K. Increase clutch torque T_c (reduces load-drag slip time), increase thermal mass m, or reduce engagement speed.`
      });
    } else {
      const rampNote = e.tr > 0 && e.TL > 0
        ? ` Ramping torque over ${fmt(e.tr, 2)} s lowers peak slip power to ${fmt(r.peakPower / 1000, 1)} kW but raises total heat slightly above the step value (${fmt(r.analyticE / 1000, 2)} kJ) because T_L > 0.`
        : (e.tr > 0 && e.TL === 0
          ? ' With zero load torque (T_L = 0), total slip heat E = ½·J₂·ω₁² is invariant to ramp time while peak slip power drops.'
          : '');
      issues.push({
        kind: 'ok',
        title: 'Lock-up reached within thermal limit',
        body: `Driven inertia reaches ${fmt(e.n1, 0)} rpm in ${fmt(r.slipTime, 3)} s with ΔT = ${fmt(r.deltaT, 1)} K.${rampNote}`
      });
    }
    renderIssues('e-issues', issues);
    drawEngagementCanvas();
  }

  /* ---------- Tab 4 · Automatic & Overload UI ---------- */

  function setAutoMode(mode) {
    state.autoMode = mode;
    document.querySelectorAll('[data-automode]').forEach(btn => {
      const on = btn.dataset.automode === mode;
      btn.classList.toggle('solid', on);
      btn.setAttribute('aria-selected', on);
    });
    $('ctrl-centrifugal').classList.toggle('hidden', mode !== 'centrifugal');
    $('ctrl-shearpin').classList.toggle('hidden', mode !== 'shearpin');
    $('ctrl-slip').classList.toggle('hidden', mode !== 'slip');
    updateAuto();
  }

  function syncAutoInputs() {
    const c = state.centrifugal;
    $('in-ac-n').value = c.n; $('in-ac-mu').value = c.mu; $('in-ac-rd').value = c.rd;
    $('in-ac-m').value = c.m; $('in-ac-rg').value = c.rg; $('in-ac-Fs').value = c.Fspring;
    $('in-ac-nrun').value = c.nRun; $('in-ac-Tload').value = c.Tload;

    const sp = state.shearpin;
    $('in-sp-tau').value = sp.tauU; $('in-sp-d').value = sp.d; $('in-sp-R').value = sp.R;
    $('in-sp-np').value = sp.nPlanes; $('in-sp-Tt').value = sp.Ttarget;

    const sl = state.slip;
    $('in-sl-mu').value = sl.mu; $('in-sl-F').value = sl.F; $('in-sl-z').value = sl.z;
    $('in-sl-ri').value = sl.ri; $('in-sl-ro').value = sl.ro; $('in-sl-Tnom').value = sl.Tnom;
    $('in-sl-Tmax').value = sl.TmaxDrive; $('in-sl-nslip').value = sl.nSlip;
  }

  function updateAuto() {
    if (state.autoMode === 'centrifugal') {
      const c = state.centrifugal;
      if (c.rg >= c.rd - 6) {
        c.rg = c.rd - 6;
        $('in-ac-rg').value = c.rg;
      }
      const r = M.evaluateCentrifugal(c);
      $('o-ac-n').textContent = String(c.n);
      $('o-ac-mu').textContent = fmt(c.mu, 2);
      $('o-ac-rd').textContent = fmt(c.rd, 0) + ' mm';
      $('o-ac-m').textContent = fmt(c.m, 2) + ' kg';
      $('o-ac-rg').textContent = fmt(c.rg, 0) + ' mm';
      $('o-ac-Fs').textContent = fmt(c.Fspring, 0) + ' N';
      $('o-ac-nrun').textContent = fmt(c.nRun, 0) + ' rpm';
      $('o-ac-Tload').textContent = fmt(c.Tload, 0) + ' N·m';

      $('a-fig-label').textContent = 'FIG. 4A · CENTRIFUGAL SHOE CLUTCH — TORQUE T(ω) VS. SPEED';
      $('a-fig-note').textContent = 'quadratic torque rise above engagement speed nₑ';

      setVerdictCell('a-v-1', r.holdsLoad ? 'pass' : (r.engaged ? 'warn' : 'fail'),
        r.holdsLoad ? 'PASS · LOCKED' : (r.engaged ? 'CHECK · SLIP' : 'DISENGAGED'),
        'T(n_run) = ' + fmt(r.T_run, 1) + ' vs. T_load = ' + fmt(c.Tload, 0) + ' N·m',
        'OPERATING STATE');
      setVerdictCell('a-v-2', 'info', fmt(r.nE, 0) + ' rpm', 'ωₑ = ' + fmt(r.omegaE, 1) + ' rad/s', 'ENGAGEMENT SPEED nₑ');
      setVerdictCell('a-v-3', 'info', fmt(r.nLock, 0) + ' rpm', 'minimum speed to hold T_load', 'LOCK-UP SPEED');

      $('tbl-ac').innerHTML =
        `<tr><th>Engagement speed nₑ</th><td>${fmt(r.nE, 0)} rpm (${fmt(r.omegaE, 1)} rad/s)</td></tr>` +
        `<tr><th>Lock-up speed at T_load</th><td>${fmt(r.nLock, 0)} rpm</td></tr>` +
        `<tr><th>Centrifugal force per shoe F_c</th><td>${fmt(r.Fc_run, 0)} N</td></tr>` +
        `<tr><th>Net normal force per shoe F_N</th><td>${fmt(r.Fn_run, 0)} N</td></tr>` +
        `<tr><th>Torque capacity T(n_run)</th><td class="${r.holdsLoad ? 'tag-ok' : 'tag-warn'}">${fmt(r.T_run, 1)} N·m</td></tr>` +
        `<tr><th>Torque margin T / T_load</th><td>${fmt(r.safetyFactor, 2)}×</td></tr>`;

      renderIssues('a-issues', [
        r.holdsLoad
          ? { kind: 'ok', title: 'Locked at operating speed', body: `Above ${fmt(r.nLock, 0)} rpm the ${c.n} centrifugal shoes hold ${fmt(c.Tload, 0)} N·m with ${fmt(r.safetyFactor, 2)}× margin, while the prime mover starts unloaded below ${fmt(r.nE, 0)} rpm.` }
          : (r.engaged
            ? { kind: 'warn', title: 'Clutch slipping at operating speed', body: `Operating speed ${fmt(c.nRun, 0)} rpm is above engagement (${fmt(r.nE, 0)} rpm) but below full lock-up (${fmt(r.nLock, 0)} rpm). Increase speed, shoe mass, or reduce spring preload.` }
            : { kind: 'error', title: 'Below engagement speed', body: `At ${fmt(c.nRun, 0)} rpm centrifugal force (${fmt(r.Fc_run, 0)} N) has not overcome spring preload (${fmt(c.Fspring, 0)} N); no torque is transmitted.` })
      ]);
    }

    else if (state.autoMode === 'shearpin') {
      const sp = state.shearpin;
      const r = M.evaluateShearPin(sp);
      $('o-sp-tau').textContent = fmt(sp.tauU, 0) + ' MPa';
      $('o-sp-d').textContent = fmt(sp.d, 1) + ' mm';
      $('o-sp-R').textContent = fmt(sp.R, 0) + ' mm';
      $('o-sp-np').textContent = String(sp.nPlanes);
      $('o-sp-Tt').textContent = fmt(sp.Ttarget, 0) + ' N·m';

      $('a-fig-label').textContent = 'FIG. 4B · SHEAR-PIN COUPLING — GEOMETRY & BREAKING TORQUE T_break(d)';
      $('a-fig-note').textContent = 'quadratic sensitivity to pin neck diameter d';

      const statusText = r.withinBand ? 'PASS · MATCHED' : (r.ratio < 0.90 ? 'WARN · EARLY SHEAR' : 'FAIL · OVER-STRENGTH');
      const statusKind = r.withinBand ? 'pass' : (r.ratio < 0.90 ? 'warn' : 'fail');
      setVerdictCell('a-v-1', statusKind, statusText, 'T_break / T_target = ' + fmt(r.ratio, 2) + '×', 'OVERLOAD MATCH');
      setVerdictCell('a-v-2', 'info', fmt(r.Tbreak, 0) + ' N·m', 'at d = ' + fmt(sp.d, 1) + ' mm', 'BREAKING TORQUE');
      setVerdictCell('a-v-3', 'info', fmt(r.dReq, 2) + ' mm', 'for T_target = ' + fmt(sp.Ttarget, 0) + ' N·m', 'REQUIRED DIAMETER d_req');

      $('tbl-sp').innerHTML =
        `<tr><th>Single shear area A_s = πd²/4</th><td>${fmt(r.areaSingle_mm2, 2)} mm²</td></tr>` +
        `<tr><th>Shear force per plane F_s</th><td>${fmt(r.shearForcePerPlane / 1000, 2)} kN</td></tr>` +
        `<tr><th>Breaking torque T_break</th><td class="${r.withinBand ? 'tag-ok' : 'tag-warn'}">${fmt(r.Tbreak, 1)} N·m</td></tr>` +
        `<tr><th>Target breaking torque T_target</th><td>${fmt(sp.Ttarget, 0)} N·m</td></tr>` +
        `<tr><th>Required neck diameter d_req</th><td>${fmt(r.dReq, 2)} mm</td></tr>` +
        `<tr><th>Ratio T_break / T_target</th><td>${fmt(r.ratio, 2)}×</td></tr>`;

      renderIssues('a-issues', [
        r.withinBand
          ? { kind: 'ok', title: 'Pin sized to target band', body: `Pin diameter d = ${fmt(sp.d, 1)} mm shears at ${fmt(r.Tbreak, 0)} N·m (within 0.90–1.15× of target ${fmt(sp.Ttarget, 0)} N·m).` }
          : (r.ratio < 0.90
            ? { kind: 'warn', title: 'Undersized pin (nuisance shearing)', body: `Pin breaks at ${fmt(r.Tbreak, 0)} N·m, well below T_target = ${fmt(sp.Ttarget, 0)} N·m. Increase diameter toward d_req = ${fmt(r.dReq, 2)} mm.` }
            : { kind: 'error', title: 'Oversized pin (weak overload protection)', body: `Pin holds up to ${fmt(r.Tbreak, 0)} N·m (${fmt(r.ratio, 2)}× target), risking downstream shaft or gear damage. Reduce neck diameter toward d_req = ${fmt(r.dReq, 2)} mm.` })
      ]);
    }

    else {
      const sl = state.slip;
      if (sl.ro <= sl.ri + 5) { sl.ro = sl.ri + 5; $('in-sl-ro').value = sl.ro; }
      if (sl.TmaxDrive <= sl.Tnom + 5) { sl.TmaxDrive = sl.Tnom + 5; $('in-sl-Tmax').value = sl.TmaxDrive; }
      const r = M.evaluateSlipClutch(sl);

      $('o-sl-mu').textContent = fmt(sl.mu, 2);
      $('o-sl-F').textContent = fmt(sl.F, 0) + ' N';
      $('o-sl-z').textContent = String(sl.z);
      $('o-sl-ri').textContent = fmt(sl.ri, 0) + ' mm';
      $('o-sl-ro').textContent = fmt(sl.ro, 0) + ' mm';
      $('o-sl-Tnom').textContent = fmt(sl.Tnom, 0) + ' N·m';
      $('o-sl-Tmax').textContent = fmt(sl.TmaxDrive, 0) + ' N·m';
      $('o-sl-nslip').textContent = fmt(sl.nSlip, 0) + ' rpm';

      $('a-fig-label').textContent = 'FIG. 4C · FRICTION SLIP CLUTCH — TORQUE-LIMITER CHARACTERISTIC';
      $('a-fig-note').textContent = 'spring clamping force F sets slip plateau T_lim = μ·F·z·r_m';

      setVerdictCell('a-v-1', r.windowPass ? 'pass' : 'fail',
        r.windowPass ? 'PASS · IN WINDOW' : (!r.holdsNom ? 'FAIL · SLIPS EARLY' : 'FAIL · TOO HIGH'),
        'T_nom (' + fmt(sl.Tnom, 0) + ') ≤ T_lim ≤ T_max (' + fmt(sl.TmaxDrive, 0) + ')',
        'PROTECTION WINDOW');
      setVerdictCell('a-v-2', 'info', fmt(r.Tlim, 1) + ' N·m', 'r_m = ' + fmt(r.rm_mm, 1) + ' mm · z = ' + sl.z, 'LIMITING TORQUE T_lim');
      setVerdictCell('a-v-3', 'warn', fmt(r.slipPowerW / 1000, 2) + ' kW', 'continuous heat rate if stalled', 'JAM SLIP POWER');

      $('tbl-sl').innerHTML =
        `<tr><th>Mean radius r_m = (rₒ + rᵢ)/2</th><td>${fmt(r.rm_mm, 1)} mm</td></tr>` +
        `<tr><th>Limiting slip torque T_lim</th><td class="${r.windowPass ? 'tag-ok' : 'tag-fail'}">${fmt(r.Tlim, 1)} N·m</td></tr>` +
        `<tr><th>Spring force window [F_min, F_max]</th><td>${fmt(r.FminForNom, 0)} … ${fmt(r.FmaxForProtect, 0)} N</td></tr>` +
        `<tr><th>Peak lining pressure p_max</th><td>${fmt(r.pMax, 3)} MPa</td></tr>` +
        `<tr><th>Continuous jam heat rate P_slip</th><td>${fmt(r.slipPowerW / 1000, 2)} kW</td></tr>`;

      renderIssues('a-issues', [
        r.windowPass
          ? { kind: 'ok', title: 'Torque limit sits inside protection band', body: `Normal torque (${fmt(sl.Tnom, 0)} N·m) transmits without slip while overload caps at ${fmt(r.Tlim, 1)} N·m below drivetrain limit ${fmt(sl.TmaxDrive, 0)} N·m. A stalled jam dissipates ${fmt(r.slipPowerW / 1000, 2)} kW, so pair with a slip sensor.` }
          : (!r.holdsNom
            ? { kind: 'error', title: 'Slips under normal operating load', body: `T_lim = ${fmt(r.Tlim, 1)} N·m is below T_nom = ${fmt(sl.Tnom, 0)} N·m. Raise spring force F above ${fmt(r.FminForNom, 0)} N.` }
            : { kind: 'error', title: 'Exceeds drivetrain torque limit', body: `T_lim = ${fmt(r.Tlim, 1)} N·m exceeds T_max = ${fmt(sl.TmaxDrive, 0)} N·m. Reduce spring force F below ${fmt(r.FmaxForProtect, 0)} N.` })
      ]);
    }

    drawAutoCanvas();
  }

  /* ---------- Tab Navigation & Redraw ---------- */

  function setView(viewName) {
    const valid = ['types', 'friction', 'engagement', 'auto', 'about'];
    state.view = valid.includes(viewName) ? viewName : 'types';
    document.querySelectorAll('.tab-btn').forEach(b => {
      const on = b.dataset.view === state.view;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
    });
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + state.view));
    redrawCurrent();
  }

  function redrawCurrent() {
    if (state.view === 'types') drawTypesStage();
    else if (state.view === 'friction') drawFrictionCanvas();
    else if (state.view === 'engagement') drawEngagementCanvas();
    else if (state.view === 'auto') drawAutoCanvas();
  }

  /* ---------- Event Wiring ---------- */

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });

  // Tab 1 viewport & 3D controls
  $('btn-mode-3d').addEventListener('click', () => {
    if (!webglAvailable) return;
    state.typesMode = '3d';
    syncTypesModeUI();
    drawTypesStage();
  });
  $('btn-mode-2d').addEventListener('click', () => {
    state.typesMode = '2d';
    syncTypesModeUI();
    drawTypesStage();
  });
  $('btn-cutaway').addEventListener('click', () => {
    state.cutaway = !state.cutaway;
    syncTypesModeUI();
    drawTypesStage();
  });
  $('btn-explode').addEventListener('click', () => {
    state.exploded = !state.exploded;
    if (reducedMotion || !state.playing) state.animExplode = state.exploded ? 1 : 0;
    syncTypesModeUI();
    drawTypesStage();
  });

  $('btn-orbit-left').addEventListener('click', () => { state.camYaw -= 0.28; drawTypesStage(); });
  $('btn-orbit-right').addEventListener('click', () => { state.camYaw += 0.28; drawTypesStage(); });
  $('btn-orbit-reset').addEventListener('click', () => resetCamera(true));

  // Direct drag-to-orbit, wheel-to-zoom, double-click reset & keyboard orbit on 3D canvas
  (function wireCanvas3D() {
    const cv = $('fig-types-3d');
    if (!cv) return;
    let drag = null;
    cv.addEventListener('pointerdown', e => {
      if (drag || e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      cv.setPointerCapture(e.pointerId);
      cv.classList.add('dragging');
    });
    cv.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      state.camYaw += (e.clientX - drag.x) * 0.009;
      state.camPitch = Math.max(-1.42, Math.min(1.42, state.camPitch + (e.clientY - drag.y) * 0.009));
      drag.x = e.clientX;
      drag.y = e.clientY;
      drawTypesStage();
    });
    const endDrag = () => { drag = null; cv.classList.remove('dragging'); };
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('lostpointercapture', endDrag);
    cv.addEventListener('pointercancel', endDrag);

    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0012);
      state.camZoom = Math.max(0.60, Math.min(1.75, state.camZoom * factor));
      drawTypesStage();
    }, { passive: false });

    cv.addEventListener('dblclick', () => resetCamera(true));

    cv.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', '0', '+', '=', '-', '_'].includes(e.key)) return;
      e.preventDefault();
      if (e.key === 'ArrowLeft') state.camYaw -= 0.16;
      else if (e.key === 'ArrowRight') state.camYaw += 0.16;
      else if (e.key === 'ArrowUp') state.camPitch = Math.max(-1.42, state.camPitch - 0.14);
      else if (e.key === 'ArrowDown') state.camPitch = Math.min(1.42, state.camPitch + 0.14);
      else if (e.key === '+' || e.key === '=') state.camZoom = Math.min(1.75, state.camZoom * 1.1);
      else if (e.key === '-' || e.key === '_') state.camZoom = Math.max(0.60, state.camZoom / 1.1);
      else resetCamera(false);
      drawTypesStage();
    });

    cv.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      renderer3D = null;
      webglAvailable = false;
      state.typesMode = '2d';
      syncTypesModeUI();
      drawTypesStage();
    });
    cv.addEventListener('webglcontextrestored', () => {
      initRenderer3D();
      if (webglAvailable) state.typesMode = '3d';
      syncTypesModeUI();
      drawTypesStage();
    });
  })();

  // Tab 1 controls
  $('btn-play').addEventListener('click', () => {
    state.playing = !state.playing;
    $('btn-play').textContent = state.playing ? 'Pause' : 'Play';
    $('btn-play').classList.toggle('active', state.playing);
    $('btn-play').setAttribute('aria-pressed', state.playing);
    if (state.playing) lastTs = performance.now();
  });

  $('btn-engage').addEventListener('click', () => { state.tEngaged = true; updateTypes(); });
  $('btn-release').addEventListener('click', () => { state.tEngaged = false; updateTypes(); });

  $('btn-fw-fwd').addEventListener('click', () => {
    state.tOverrun = false;
    if (state.tRpm1 <= 0) state.tRpm1 = 600;
    $('in-t-rpm').value = state.tRpm1;
    updateTypes();
  });
  $('btn-fw-rev').addEventListener('click', () => {
    state.tOverrun = false;
    state.tRpm1 = -Math.max(400, Math.abs(state.tRpm1));
    $('in-t-rpm').value = state.tRpm1;
    updateTypes();
  });
  $('btn-fw-ovr').addEventListener('click', () => {
    state.tOverrun = true;
    if (state.tRpm1 < 0) state.tRpm1 = 400;
    $('in-t-rpm').value = state.tRpm1;
    updateTypes();
  });

  $('btn-replace-pin').addEventListener('click', () => {
    state.tPinIntact = true;
    if (state.tLoad > state.tCap) {
      state.tLoad = Math.round(state.tCap * 0.6);
      $('in-t-load').value = state.tLoad;
    }
    state.animShear = 0;
    updateTypes();
  });
  $('btn-spike-load').addEventListener('click', () => {
    state.tLoad = Math.min(220, state.tCap + 40);
    $('in-t-load').value = state.tLoad;
    state.tPinIntact = false;
    if (!state.playing) state.theta1 += 0.35;
    updateTypes();
  });

  $('in-t-rpm').addEventListener('input', e => { state.tRpm1 = Number(e.target.value); updateTypes(); });
  $('in-t-load').addEventListener('input', e => { state.tLoad = Number(e.target.value); updateTypes(); });
  $('in-t-cap').addEventListener('input', e => { state.tCap = Number(e.target.value); updateTypes(); });

  // Tab 2 controls
  $('btn-ftype-plate').addEventListener('click', () => {
    state.friction.type = 'plate';
    if (state.friction.z === 1) state.friction.z = 2;
    document.querySelectorAll('[data-fpreset]').forEach(b => b.classList.remove('active'));
    syncFrictionInputs(); updateFriction();
  });
  $('btn-ftype-cone').addEventListener('click', () => {
    state.friction.type = 'cone';
    state.friction.z = 1;
    document.querySelectorAll('[data-fpreset]').forEach(b => b.classList.remove('active'));
    syncFrictionInputs(); updateFriction();
  });
  document.querySelectorAll('[data-fpreset]').forEach(btn => {
    btn.addEventListener('click', () => {
      Object.assign(state.friction, FRICTION_PRESETS[Number(btn.dataset.fpreset)]);
      document.querySelectorAll('[data-fpreset]').forEach(b => b.classList.toggle('active', b === btn));
      syncFrictionInputs(); updateFriction();
    });
  });
  const fMap = {
    'in-f-mu': 'mu', 'in-f-F': 'F', 'in-f-ri': 'ri', 'in-f-ro': 'ro',
    'in-f-z': 'z', 'in-f-alpha': 'alphaDeg', 'in-f-Td': 'Tdemand', 'in-f-K': 'K', 'in-f-pallow': 'pAllow'
  };
  for (const id in fMap) {
    $(id).addEventListener('input', e => {
      state.friction[fMap[id]] = Number(e.target.value);
      document.querySelectorAll('[data-fpreset]').forEach(b => b.classList.remove('active'));
      updateFriction();
    });
  }

  // Tab 3 controls
  document.querySelectorAll('[data-epreset]').forEach(btn => {
    btn.addEventListener('click', () => {
      Object.assign(state.engagement, ENGAGEMENT_PRESETS[Number(btn.dataset.epreset)]);
      document.querySelectorAll('[data-epreset]').forEach(b => b.classList.toggle('active', b === btn));
      syncEngagementInputs(); updateEngagement();
    });
  });
  const eMap = {
    'in-e-n1': 'n1', 'in-e-J2': 'J2', 'in-e-Tc': 'Tc', 'in-e-TL': 'TL',
    'in-e-tr': 'tr', 'in-e-m': 'mPlate', 'in-e-c': 'cPlate', 'in-e-dTlim': 'dTLimit'
  };
  for (const id in eMap) {
    $(id).addEventListener('input', e => {
      state.engagement[eMap[id]] = Number(e.target.value);
      document.querySelectorAll('[data-epreset]').forEach(b => b.classList.remove('active'));
      updateEngagement();
    });
  }

  // Tab 4 controls
  document.querySelectorAll('[data-automode]').forEach(btn => {
    btn.addEventListener('click', () => setAutoMode(btn.dataset.automode));
  });
  const acMap = {
    'in-ac-n': 'n', 'in-ac-mu': 'mu', 'in-ac-rd': 'rd', 'in-ac-m': 'm',
    'in-ac-rg': 'rg', 'in-ac-Fs': 'Fspring', 'in-ac-nrun': 'nRun', 'in-ac-Tload': 'Tload'
  };
  for (const id in acMap) {
    $(id).addEventListener('input', e => { state.centrifugal[acMap[id]] = Number(e.target.value); updateAuto(); });
  }
  const spMap = { 'in-sp-tau': 'tauU', 'in-sp-d': 'd', 'in-sp-R': 'R', 'in-sp-np': 'nPlanes', 'in-sp-Tt': 'Ttarget' };
  for (const id in spMap) {
    $(id).addEventListener('input', e => {
      state.shearpin[spMap[id]] = Number(e.target.value);
      if (id === 'in-sp-tau') document.querySelectorAll('[data-spmat]').forEach(b => b.classList.remove('active'));
      updateAuto();
    });
  }
  document.querySelectorAll('[data-spmat]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.shearpin.tauU = Number(btn.dataset.spmat);
      $('in-sp-tau').value = state.shearpin.tauU;
      document.querySelectorAll('[data-spmat]').forEach(b => b.classList.toggle('active', b === btn));
      updateAuto();
    });
  });
  $('btn-sp-match').addEventListener('click', () => {
    const r = M.evaluateShearPin(state.shearpin);
    state.shearpin.d = Math.max(2, Math.min(22, Math.round(r.dReq * 10) / 10));
    $('in-sp-d').value = state.shearpin.d;
    updateAuto();
  });
  const slMap = {
    'in-sl-mu': 'mu', 'in-sl-F': 'F', 'in-sl-z': 'z', 'in-sl-ri': 'ri',
    'in-sl-ro': 'ro', 'in-sl-Tnom': 'Tnom', 'in-sl-Tmax': 'TmaxDrive', 'in-sl-nslip': 'nSlip'
  };
  for (const id in slMap) {
    $(id).addEventListener('input', e => { state.slip[slMap[id]] = Number(e.target.value); updateAuto(); });
  }

  /* ---------- Animation Loop (pauses on document.hidden & reduced-motion) ---------- */

  let lastTs = performance.now();
  function tick(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    if (!document.hidden && state.view === 'types') {
      const targetExplode = state.exploded ? 1 : 0;
      if (state.playing) {
        const res = M.evaluateType(state.typeId, {
          engaged: state.tEngaged,
          rpm1: state.tRpm1,
          loadTorque: state.tLoad,
          capacity: state.tCap,
          overrun: state.tOverrun,
          pinIntact: state.tPinIntact
        });
        // Visual angular speed proportional to real omega (600 rpm => ~1.0 rev/s visual)
        const visScale = (2 * Math.PI) / M.rpmToRad(600);
        state.theta1 = (state.theta1 + res.omega1 * visScale * dt) % (200 * Math.PI);
        state.theta2 = (state.theta2 + res.omega2 * visScale * dt) % (200 * Math.PI);
        state.slipPhase += dt;

        const targetEng = res.engaged ? 1 : 0;
        state.animEngage += (targetEng - state.animEngage) * Math.min(1, dt * 10);
        const targetLift = res.shoeLift ?? 0;
        state.animLift += (targetLift - state.animLift) * Math.min(1, dt * 8);
        const targetShear = res.sheared ? 1 : 0;
        state.animShear += (targetShear - state.animShear) * Math.min(1, dt * 12);
        state.animExplode += (targetExplode - state.animExplode) * Math.min(1, dt * 9);

        drawTypesStage();
      } else if (!reducedMotion && Math.abs(targetExplode - state.animExplode) > 0.002) {
        state.animExplode += (targetExplode - state.animExplode) * Math.min(1, dt * 10);
        if (Math.abs(targetExplode - state.animExplode) <= 0.002) state.animExplode = targetExplode;
        drawTypesStage();
      }
    }
    requestAnimationFrame(tick);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) lastTs = performance.now();
  });
  window.addEventListener('resize', redrawCurrent);
  if (typeof ResizeObserver !== 'undefined') {
    const stageWrap = document.querySelector('.stage-wrap');
    if (stageWrap) new ResizeObserver(() => { if (state.view === 'types') drawTypesStage(); }).observe(stageWrap);
  }

  /* ---------- Bootstrap ---------- */
  if (reducedMotion) {
    $('btn-play').textContent = 'Play';
    $('btn-play').classList.remove('active');
    $('btn-play').setAttribute('aria-pressed', 'false');
  }

  initRenderer3D();
  buildTypeSelector();
  selectType('claw');
  syncFrictionInputs();
  updateFriction();
  syncEngagementInputs();
  updateEngagement();
  syncAutoInputs();
  updateAuto();

  // Optional URL query deep-links (?tab=friction&type=freewheel&mode=shearpin&view=2d&cut=1&explode=1&play=0)
  const qs = new URLSearchParams(window.location.search);
  if (qs.get('type')) selectType(qs.get('type'));
  if (qs.get('view') === '2d') { state.typesMode = '2d'; syncTypesModeUI(); }
  else if (qs.get('view') === '3d' && webglAvailable) { state.typesMode = '3d'; syncTypesModeUI(); }
  if (qs.get('cut') === '0' || qs.get('cut') === '1') { state.cutaway = qs.get('cut') === '1'; syncTypesModeUI(); }
  if (qs.get('explode') === '0' || qs.get('explode') === '1') {
    state.exploded = qs.get('explode') === '1';
    state.animExplode = state.exploded ? 1 : 0;
    syncTypesModeUI();
  }
  if (qs.get('play') === '0') {
    state.playing = false;
    $('btn-play').textContent = 'Play';
    $('btn-play').classList.remove('active');
    $('btn-play').setAttribute('aria-pressed', 'false');
  }
  if (qs.get('mode') && ['centrifugal', 'shearpin', 'slip'].includes(qs.get('mode'))) {
    setAutoMode(qs.get('mode'));
  }
  if (qs.get('tab')) setView(qs.get('tab'));
  else drawTypesStage();

  requestAnimationFrame(tick);
})();
