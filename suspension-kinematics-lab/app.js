/**
 * Suspension Kinematics Lab — Interactive UI, HiDPI Technical Plates & CAD Bridge
 * Uses exclusively /design/xallace-ui.css tokens (zero hardcoded off-palette colors).
 */
(function () {
  'use strict';

  const M = window.SuspensionLabModel;
  const MINUS = '\u2212';

  const state = {
    presetId: 'desert_ev_baseline',
    config: M.cloneDeep(M.PRESETS.desert_ev_baseline),
    activeAxle: 'front', // 'front' | 'rear'
    activeView: 'studio', // 'studio' | 'sweep' | 'ev' | 'about'
    trim: { bodyRollDeg: 0, leftBump: 0, rightBump: 0 },
    overlays: { rc: true, ic: true, fvsa: true, steer: true, grid: true },
    hoverParam: null,
    view: { scale: 0.28, offsetY: 0, offsetZ: 340, autoFit: true },
    drag: { mode: null, startX: 0, startY: 0, initVal: 0, initY: 0, initZ: 0 },
    anim: { running: false, raf: 0, t: 0, lastTs: 0 },
    sweep: { xKey: 'bodyRollDeg', yKey: 'rcZ', min: -6, max: 6, steps: 49 }
  };

  /* ── Token Reader (Design Freeze v1.0) ───────────────────────────────────── */

  function tokens() {
    const cs = getComputedStyle(document.documentElement);
    const get = (v) => cs.getPropertyValue(v).trim();
    return {
      paper: get('--draw-paper'),
      grid: get('--draw-grid'),
      ink: get('--draw-ink'),
      inkSoft: get('--draw-ink-soft'),
      dim: get('--draw-dim'),
      partFill: get('--draw-part-fill'),
      accent: get('--accent'),
      accentSoft: get('--accent-soft'),
      ok: get('--st-ok'),
      okBg: get('--ok-bg'),
      warn: get('--st-warn'),
      warnBg: get('--warn-bg'),
      fail: get('--st-fail'),
      failBg: get('--fail-bg'),
      info: get('--st-info'),
      infoBg: get('--info-bg'),
      border: get('--border'),
      panel: get('--bg-panel')
    };
  }

  function fmtNum(v, dec) {
    if (!Number.isFinite(v)) return '—';
    const abs = Math.abs(v).toFixed(dec);
    if (Math.abs(v) < Math.pow(10, -dec - 1)) return abs;
    return v < 0 ? `${MINUS}${abs}` : abs;
  }

  function fmtSigned(v, dec) {
    return M.fmtSigned(v, dec);
  }

  /* ── Slider Definitions per Topology ─────────────────────────────────────── */

  function sliderGroupsForAxle(axle) {
    if (axle.topology === M.TOPOLOGIES.LIVE_WATTS) {
      return [
        {
          title: 'Axle & Watts Linkage (mm)',
          items: [
            { key: 'frameBottomZ', label: 'Frame Datum Bottom Z', min: 150, max: 520, step: 1, unit: 'mm' },
            { key: 'trackWidth', label: 'Axle Track Width', min: 1250, max: 2100, step: 5, unit: 'mm' },
            { key: 'wattsPivotZ', label: 'Watts Bellcrank Pivot Z (RC)', min: 220, max: 560, step: 1, unit: 'mm' },
            { key: 'wattsBellHalfHeight', label: 'Bellcrank Arm Half-Height', min: 70, max: 200, step: 1, unit: 'mm' },
            { key: 'wattsLinkLength', label: 'Watts Lateral Link Length', min: 380, max: 820, step: 5, unit: 'mm' },
            { key: 'upperLinkAxleZ', label: 'Upper Locating Link Axle Z', min: 380, max: 680, step: 1, unit: 'mm' }
          ]
        },
        {
          title: 'Coilovers & Travel Stops (mm)',
          items: [
            { key: 'shockTopY', label: 'Upper Shock Eye Y', min: 420, max: 760, step: 2, unit: 'mm' },
            { key: 'shockTopZ', label: 'Upper Shock Eye Z', min: 780, max: 1320, step: 2, unit: 'mm' },
            { key: 'shockBotY', label: 'Lower Shock Eye Y', min: 420, max: 760, step: 2, unit: 'mm' },
            { key: 'shockBotZ', label: 'Lower Shock Eye Z', min: 160, max: 460, step: 2, unit: 'mm' },
            { key: 'bumpStopStrokeMm', label: 'Bump-Stop Engage Stroke', min: 60, max: 180, step: 1, unit: 'mm' },
            { key: 'tireLinerStrokeMm', label: 'Tire-to-Liner Contact Stroke', min: 90, max: 240, step: 1, unit: 'mm' }
          ]
        },
        {
          title: 'Rear CV Driveline (Axial-Flux Drive)',
          items: [
            { key: 'trailingArmLength', label: 'Lower Trailing Arm Length', min: 700, max: 1500, step: 5, unit: 'mm' },
            { key: 'cvShaftLengthX', label: 'Plunging CV Shaft Span X', min: 320, max: 700, step: 2, unit: 'mm' },
            { key: 'reducerOutZ', label: 'Reducer Output Height Z', min: 320, max: 620, step: 2, unit: 'mm' },
            { key: 'cvStaticEngageMm', label: 'Static Spline Engagement', min: 22, max: 60, step: 1, unit: 'mm' }
          ]
        },
        {
          title: 'Wheels & Tires',
          items: [
            { key: 'tire.sectionWidth', label: 'Tire Section Width', min: 175, max: 355, step: 5, unit: 'mm' },
            { key: 'tire.aspectRatio', label: 'Aspect Ratio', min: 30, max: 85, step: 5, unit: '%' },
            { key: 'tire.rimIn', label: 'Rim Diameter', min: 13, max: 22, step: 1, unit: 'in' },
            { key: 'tire.staticDeflection', label: 'Static Tire Deflection', min: 0, max: 30, step: 1, unit: 'mm' }
          ]
        }
      ];
    }

    const isMac = axle.topology === M.TOPOLOGIES.MACPHERSON;
    return [
      {
        title: 'Frame Hardpoints (ISO 4130 mm)',
        items: [
          { key: 'frameBottomZ', label: 'Frame Bottom Ride Height Z', min: 40, max: 460, step: 1, unit: 'mm' },
          { key: 'upperMountY', label: isMac ? 'Strut Tower Mount Y' : 'UCA Inner Pivot Y', min: 80, max: 720, step: 1, unit: 'mm' },
          { key: 'upperMountZ', label: isMac ? 'Strut Tower Above Frame Z' : 'UCA Pivot Above Frame Z', min: 120, max: 680, step: 1, unit: 'mm' },
          { key: 'lowerMountY', label: 'LCA Inner Pivot Y', min: 40, max: 520, step: 1, unit: 'mm' },
          { key: 'lowerMountZ', label: 'LCA Pivot Above Frame Z', min: 0, max: 220, step: 1, unit: 'mm' }
        ]
      },
      {
        title: isMac ? 'Lower Arm & Strut Geometry' : 'Control Arm Lengths',
        items: isMac
          ? [
              { key: 'lcaLength', label: 'Lower Control Arm Length', min: 220, max: 760, step: 1, unit: 'mm' },
              { key: 'strutLbjOffset', label: 'LBJ to Strut Axis Offset', min: 0, max: 140, step: 1, unit: 'mm' },
              { key: 'strutInclDeg', label: 'Strut Inclination Angle', min: 65, max: 86, step: 0.1, unit: '°' }
            ]
          : [
              { key: 'ucaLength', label: 'Upper Control Arm Length', min: 180, max: 620, step: 1, unit: 'mm' },
              { key: 'lcaLength', label: 'Lower Control Arm Length', min: 240, max: 780, step: 1, unit: 'mm' }
            ]
      },
      {
        title: 'Upright / Knuckle & Steering',
        items: [
          ...(!isMac ? [
            { key: 'hubToUbjY', label: 'Hub to UBJ Inboard Y', min: 60, max: 280, step: 1, unit: 'mm' },
            { key: 'hubToUbjZ', label: 'Hub to UBJ Height Z', min: 70, max: 390, step: 1, unit: 'mm' }
          ] : []),
          { key: 'hubToLbjY', label: 'Hub to LBJ Inboard Y', min: 55, max: 220, step: 1, unit: 'mm' },
          { key: 'hubToLbjZ', label: 'Hub to LBJ Drop Z', min: 45, max: 190, step: 1, unit: 'mm' },
          { key: 'hubToTieRodY', label: 'Hub to Tie-Rod End Y', min: 50, max: 200, step: 1, unit: 'mm' },
          { key: 'hubToTieRodZ', label: 'Hub to Tie-Rod End Z', min: -120, max: 140, step: 1, unit: 'mm' }
        ]
      },
      {
        title: 'Wheels & Tires',
        items: [
          { key: 'wheelOffset', label: 'Wheel Offset (ET)', min: -40, max: 75, step: 1, unit: 'mm' },
          { key: 'tire.sectionWidth', label: 'Tire Section Width', min: 165, max: 355, step: 5, unit: 'mm' },
          { key: 'tire.aspectRatio', label: 'Aspect Ratio', min: 25, max: 85, step: 5, unit: '%' },
          { key: 'tire.rimIn', label: 'Rim Diameter', min: 13, max: 22, step: 1, unit: 'in' },
          { key: 'tire.staticDeflection', label: 'Static Tire Deflection', min: 0, max: 30, step: 1, unit: 'mm' }
        ]
      }
    ];
  }

  function getNested(obj, path) {
    return path.split('.').reduce((acc, k) => (acc ? acc[k] : undefined), obj);
  }

  function setNested(obj, path, val) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]];
    cur[parts[parts.length - 1]] = val;
  }

  /* ── Sweep Options & Quick Studies ───────────────────────────────────────── */

  function sweepOptionsForTopology(topology) {
    const xOpts = [
      { key: 'bodyRollDeg', label: 'Body Roll Angle (°)', unit: '°', defMin: -6, defMax: 6 },
      { key: 'bothBump', label: 'Symmetric Bump / Droop (mm)', unit: 'mm', defMin: -120, defMax: 140 },
      { key: 'rightBump', label: 'Right Wheel Articulation (mm)', unit: 'mm', defMin: -120, defMax: 140 },
      { key: 'frameBottomZ', label: 'Ride Height · Frame Bottom Z (mm)', unit: 'mm', defMin: 100, defMax: 420 }
    ];
    if (topology === M.TOPOLOGIES.LIVE_WATTS) {
      xOpts.push({ key: 'wattsPivotZ', label: 'Watts Pivot Height Z (mm)', unit: 'mm', defMin: 260, defMax: 500 });
      const yOpts = [
        { key: 'shockCompR', label: 'Right Coilover Compression (mm)', unit: 'mm' },
        { key: 'linkBind', label: 'Milestone-16 Upper-Link vs. Watts Conflict (mm)', unit: 'mm' },
        { key: 'cvAngle', label: 'Rear CV Working Angle (°)', unit: '°' },
        { key: 'cvEngage', label: 'CV Remaining Spline Engagement (mm)', unit: 'mm' },
        { key: 'wattsLat', label: 'Watts Lateral Centering Drift (mm)', unit: 'mm' },
        { key: 'rcZ', label: 'Watts Roll Center Height Z (mm)', unit: 'mm' }
      ];
      return { xOpts, yOpts };
    }
    xOpts.push({ key: 'upperMountZ', label: 'Upper Pickup Height Above Frame (mm)', unit: 'mm', defMin: 180, defMax: 460 });
    const yOpts = [
      { key: 'rcZ', label: 'Roll Center Height Z (mm)', unit: 'mm' },
      { key: 'rcY', label: 'Roll Center Lateral Migration Y (mm)', unit: 'mm' },
      { key: 'camberR', label: 'Right Wheel Camber (°)', unit: '°' },
      { key: 'camberL', label: 'Left Wheel Camber (°)', unit: '°' },
      { key: 'halfTrackChange', label: 'Half-Track Scrub Change (mm)', unit: 'mm' },
      { key: 'bumpSteerR', label: 'Right Bump-Steer Angle (°)', unit: '°' },
      { key: 'scrubR', label: 'Scrub Radius (mm)', unit: 'mm' },
      { key: 'fvsaR', label: 'Front-View Swing Arm Length (mm)', unit: 'mm' }
    ];
    return { xOpts, yOpts };
  }

  const QUICK_STUDIES = [
    { label: 'Roll → RC Height', axle: 'front', xKey: 'bodyRollDeg', yKey: 'rcZ', min: -6, max: 6 },
    { label: 'Heave → Camber', axle: 'front', xKey: 'bothBump', yKey: 'camberR', min: -120, max: 140 },
    { label: 'Heave → Bump Steer', axle: 'front', xKey: 'bothBump', yKey: 'bumpSteerR', min: -120, max: 140 },
    { label: 'Rear M16 Binding', axle: 'rear', xKey: 'rightBump', yKey: 'linkBind', min: -120, max: 120 },
    { label: 'Rear Coilover Stroke', axle: 'rear', xKey: 'bothBump', yKey: 'shockCompR', min: -120, max: 160 },
    { label: 'Rear CV Spline', axle: 'rear', xKey: 'bothBump', yKey: 'cvEngage', min: -140, max: 140 }
  ];

  /* ── Active Solve Snapshot ───────────────────────────────────────────────── */

  function solveAll() {
    const frontStatic = M.solveAxle(state.config.front, { bodyRollDeg: 0, leftBump: 0, rightBump: 0 });
    const rearStatic = M.solveAxle(state.config.rear, { bodyRollDeg: 0, leftBump: 0, rightBump: 0 });
    const activeAxleObj = state.config[state.activeAxle];
    const activeRes = M.solveAxle(activeAxleObj, state.trim);
    const balance = M.solveVehicleBalance(state.config.vehicle, frontStatic, rearStatic);
    const evalRes = M.evaluateTargets(state.config, state.activeAxle, activeRes, balance);
    return { frontStatic, rearStatic, activeRes, balance, evalRes };
  }

  /* ── Coordinate Transforms for FIG. 1 Canvas ─────────────────────────────── */

  function fitViewport(res, canvasW, canvasH) {
    const padX = 110;
    const padY = 85;
    const track = res && res.valid ? Math.max(res.staticTrackWidth, 1250) : 1765;
    const topZ = res && res.valid
      ? Math.max(
          ...res.frameOutline.map(p => p.z),
          res.topology === M.TOPOLOGIES.LIVE_WATTS ? res.shocks.topR.z : (res.right ? res.right.tireTop.z : 850)
        ) + 120
      : 1050;
    const spanY = track + 620;
    const spanZ = topZ + 220;
    const scaleX = (canvasW - padX) / spanY;
    const scaleZ = (canvasH - padY) / spanZ;
    state.view.scale = Math.max(0.12, Math.min(0.65, Math.min(scaleX, scaleZ)));
    state.view.offsetY = 0;
    state.view.offsetZ = (topZ - 120) * 0.48;
  }

  function worldToScreen(y, z, w, h) {
    return {
      x: w * 0.5 + (y - state.view.offsetY) * state.view.scale,
      y: h * 0.54 - (z - state.view.offsetZ) * state.view.scale
    };
  }

  function screenToWorld(sx, sy, w, h) {
    return {
      y: (sx - w * 0.5) / state.view.scale + state.view.offsetY,
      z: -(sy - h * 0.54) / state.view.scale + state.view.offsetZ
    };
  }

  /* ── Draw FIG. 1: Front-View Kinematic Technical Plate ─────────────────────── */

  function drawKinematicsPlate(res) {
    const canvas = document.getElementById('kin-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    const C = tokens();

    if (state.view.autoFit) {
      fitViewport(res, w, h);
      state.view.autoFit = false;
    }

    const toS = (y, z) => worldToScreen(y, z, w, h);

    // Background
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, w, h);

    // Metric grid
    if (state.overlays.grid) {
      const stepMm = state.view.scale > 0.34 ? 100 : 200;
      const wMin = screenToWorld(0, h, w, h);
      const wMax = screenToWorld(w, 0, w, h);
      const y0 = Math.floor(wMin.y / stepMm) * stepMm;
      const z0 = Math.floor(wMin.z / stepMm) * stepMm;

      ctx.strokeStyle = C.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let y = y0; y <= wMax.y; y += stepMm) {
        const p = toS(y, 0);
        ctx.moveTo(p.x, 0);
        ctx.lineTo(p.x, h);
      }
      for (let z = z0; z <= wMax.z; z += stepMm) {
        const p = toS(0, z);
        ctx.moveTo(0, p.y);
        ctx.lineTo(w, p.y);
      }
      ctx.stroke();
    }

    // Centerline (Y = 0) dash-dot datum
    const clTop = toS(0, 2200);
    const clBot = toS(0, -600);
    ctx.save();
    ctx.strokeStyle = C.dim;
    ctx.lineWidth = 1;
    ctx.setLineDash([10, 4, 2, 4]);
    ctx.beginPath();
    ctx.moveTo(clTop.x, 0);
    ctx.lineTo(clBot.x, h);
    ctx.stroke();
    ctx.restore();

    // Ground datum line (Z = 0)
    const gL = toS(-3000, 0);
    const gR = toS(3000, 0);
    ctx.strokeStyle = C.inkSoft;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, gL.y);
    ctx.lineTo(w, gR.y);
    ctx.stroke();

    // Hatch below ground
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < w; x += 18) {
      ctx.moveTo(x, gL.y);
      ctx.lineTo(x - 10, gL.y + 10);
    }
    ctx.stroke();

    // Orientation labels
    drawLabelPatch(ctx, 'LEFT (−Y)', 46, 20, C.dim, C.paper);
    drawLabelPatch(ctx, 'RIGHT (+Y)', w - 50, 20, C.dim, C.paper);
    drawLabelPatch(ctx, 'GROUND Z = 0', w - 62, Math.min(h - 14, gL.y + 16), C.dim, C.paper);

    if (!res || !res.valid) {
      drawLabelPatch(ctx, res ? res.error : 'Invalid geometry', w * 0.5, h * 0.5, C.fail, C.paper);
      return;
    }

    // Individual left/right bump datum pads when non-zero
    if (Math.abs(state.trim.leftBump) > 0.5) {
      const pL = toS(res.topology === M.TOPOLOGIES.LIVE_WATTS ? res.contactL.y : res.left.contact.y, state.trim.leftBump);
      drawBumpPad(ctx, pL.x, pL.y, C.accent);
    }
    if (Math.abs(state.trim.rightBump) > 0.5) {
      const pR = toS(res.topology === M.TOPOLOGIES.LIVE_WATTS ? res.contactR.y : res.right.contact.y, state.trim.rightBump);
      drawBumpPad(ctx, pR.x, pR.y, C.accent);
    }

    // Chassis frame polygon
    ctx.save();
    ctx.fillStyle = C.partFill;
    ctx.strokeStyle = C.inkSoft;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    res.frameOutline.forEach((pt, idx) => {
      const s = toS(pt.y, pt.z);
      if (idx === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (res.topology === M.TOPOLOGIES.LIVE_WATTS) {
      drawLiveAxleOverlay(ctx, res, toS, C);
    } else {
      drawIndependentOverlay(ctx, res, toS, C);
    }

    // Highlight hovered parameter dimension
    if (state.hoverParam) {
      drawParamHighlight(ctx, res, state.hoverParam, toS, C);
    }
  }

  function drawBumpPad(ctx, x, y, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 42, y);
    ctx.lineTo(x + 42, y);
    ctx.stroke();
    ctx.restore();
  }

  function drawTireAndRim(ctx, contact, tireTop, wheelCenter, tireM, toS, C) {
    const sBot = toS(contact.y, contact.z);
    const sTop = toS(tireTop.y, tireTop.z);
    const sCen = toS(wheelCenter.y, wheelCenter.z);
    const ang = Math.atan2(sTop.y - sBot.y, sTop.x - sBot.x) + Math.PI / 2;
    const tireH = Math.hypot(sTop.x - sBot.x, sTop.y - sBot.y);
    const tireW = tireM.treadWidth * state.view.scale;
    const rimH = tireM.rimDia * state.view.scale;
    const rimW = tireW * 0.72;

    ctx.save();
    ctx.translate(sCen.x, sCen.y);
    ctx.rotate(ang);

    // Outer tire rectangle with rounded tread shoulders
    ctx.fillStyle = C.panel;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2;
    roundRect(ctx, -tireW / 2, -tireH / 2, tireW, tireH, Math.min(8, tireW * 0.14));
    ctx.fill();
    ctx.stroke();

    // Inner rim profile
    ctx.strokeStyle = C.dim;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-rimW / 2, -rimH / 2, rimW, rimH);

    // Tire centerline
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, -tireH / 2);
    ctx.lineTo(0, tireH / 2);
    ctx.stroke();
    ctx.restore();

    // Contact patch dot
    drawDot(ctx, sBot.x, sBot.y, 3.5, C.ink);
  }

  function drawIndependentOverlay(ctx, res, toS, C) {
    const isMac = res.topology === M.TOPOLOGIES.MACPHERSON;

    // Tires first (behind linkage vectors)
    drawTireAndRim(ctx, res.left.contact, res.left.tireTop, res.left.wheelCenter, res.tireM, toS, C);
    drawTireAndRim(ctx, res.right.contact, res.right.tireTop, res.right.wheelCenter, res.tireM, toS, C);

    // Instant Center construction lines & FVSA rays
    [res.left, res.right].forEach((sideRes) => {
      if (state.overlays.ic && !sideRes.ic.parallel && Math.abs(sideRes.ic.y) < 18000) {
        ctx.save();
        ctx.strokeStyle = C.dim;
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 4]);
        drawSeg(ctx, toS(sideRes.frameL.y, sideRes.frameL.z), toS(sideRes.ic.y, sideRes.ic.z));
        if (!isMac) {
          drawSeg(ctx, toS(sideRes.frameU.y, sideRes.frameU.z), toS(sideRes.ic.y, sideRes.ic.z));
        } else {
          drawSeg(ctx, toS(sideRes.frameU.y, sideRes.frameU.z), toS(sideRes.ic.y, sideRes.ic.z));
        }
        ctx.restore();
      }
      if (state.overlays.fvsa && !sideRes.ic.parallel && Math.abs(sideRes.ic.y) < 18000) {
        ctx.save();
        ctx.strokeStyle = C.info;
        ctx.lineWidth = 1.1;
        ctx.setLineDash([6, 4]);
        drawSeg(ctx, toS(sideRes.contact.y, sideRes.contact.z), toS(sideRes.ic.y, sideRes.ic.z));
        ctx.restore();
      }
      if (state.overlays.ic && !sideRes.ic.parallel && Math.abs(sideRes.ic.y) < 12000) {
        const sIC = toS(sideRes.ic.y, sideRes.ic.z);
        drawCross(ctx, sIC.x, sIC.y, 5, C.info);
        drawLabelPatch(ctx, sideRes.side < 0 ? 'IC L' : 'IC R', sIC.x, sIC.y - 12, C.info, C.paper);
      }
    });

    // Steering axis (KPI / SAI) & Tie-rods
    if (state.overlays.steer) {
      [res.left, res.right].forEach((sideRes) => {
        ctx.save();
        ctx.strokeStyle = C.warn;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        drawSeg(ctx, toS(sideRes.ubj.y, sideRes.ubj.z), toS(sideRes.saiGround.y, sideRes.saiGround.z));
        ctx.restore();
      });

      if (res.steering.active) {
        const sRL = toS(res.steering.rackL.y, res.steering.rackL.z);
        const sRR = toS(res.steering.rackR.y, res.steering.rackR.z);
        const sTL = toS(res.left.tieEnd.y, res.left.tieEnd.z);
        const sTR = toS(res.right.tieEnd.y, res.right.tieEnd.z);
        ctx.save();
        ctx.strokeStyle = C.ok;
        ctx.lineWidth = 2.4;
        drawSeg(ctx, sRL, sRR);
        ctx.lineWidth = 1.8;
        drawSeg(ctx, sRL, sTL);
        drawSeg(ctx, sRR, sTR);
        ctx.restore();
        drawDot(ctx, sRL.x, sRL.y, 3.5, C.ok);
        drawDot(ctx, sRR.x, sRR.y, 3.5, C.ok);
        drawDot(ctx, sTL.x, sTL.y, 3.5, C.ok);
        drawDot(ctx, sTR.x, sTR.y, 3.5, C.ok);
      }
    }

    // Control arms, struts & uprights
    [res.left, res.right].forEach((sideRes) => {
      const sFU = toS(sideRes.frameU.y, sideRes.frameU.z);
      const sFL = toS(sideRes.frameL.y, sideRes.frameL.z);
      const sLBJ = toS(sideRes.lbj.y, sideRes.lbj.z);
      const sUBJ = toS(sideRes.ubj.y, sideRes.ubj.z);
      const sHub = toS(sideRes.hub.y, sideRes.hub.z);

      // Lower control arm
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 3.2;
      drawSeg(ctx, sFL, sLBJ);

      if (!isMac) {
        // Upper control arm
        ctx.strokeStyle = C.accent;
        ctx.lineWidth = 2.8;
        drawSeg(ctx, sFU, sUBJ);

        // Upright triangle (LBJ - UBJ - Hub)
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(sLBJ.x, sLBJ.y);
        ctx.lineTo(sUBJ.x, sUBJ.y);
        ctx.lineTo(sHub.x, sHub.y);
        ctx.closePath();
        ctx.stroke();
      } else {
        // MacPherson Strut tube + spring coils from strutFoot to frameU
        const sFoot = toS(sideRes.strutFoot.y, sideRes.strutFoot.z);
        drawCoilover(ctx, sFU, sFoot, C.accent, C.inkSoft);
        // Upright bracket from LBJ -> strutFoot -> Hub
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(sLBJ.x, sLBJ.y);
        ctx.lineTo(sFoot.x, sFoot.y);
        ctx.lineTo(sHub.x, sHub.y);
        ctx.closePath();
        ctx.stroke();
      }

      // Pivots
      drawDot(ctx, sFU.x, sFU.y, 4.2, C.ink);
      drawDot(ctx, sFL.x, sFL.y, 4.2, C.ink);
      drawDot(ctx, sLBJ.x, sLBJ.y, 4.2, C.accent);
      if (!isMac) drawDot(ctx, sUBJ.x, sUBJ.y, 4.2, C.accent);
      drawDot(ctx, sHub.x, sHub.y, 3.6, C.inkSoft);
    });

    // Roll Center marker
    if (state.overlays.rc && Number.isFinite(res.rc.z)) {
      const sRC = toS(res.rc.y, res.rc.z);
      drawCross(ctx, sRC.x, sRC.y, 7, C.ok);
      ctx.strokeStyle = C.ok;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sRC.x, sRC.y, 6, 0, Math.PI * 2);
      ctx.stroke();
      drawLabelPatch(
        ctx,
        `RC (${fmtNum(res.rc.y, 0)}, ${fmtNum(res.rc.z, 0)})`,
        sRC.x + 64,
        sRC.y - 12,
        C.ok,
        C.paper
      );
    }
  }

  function drawLiveAxleOverlay(ctx, res, toS, C) {
    // Tires
    drawTireAndRim(ctx, res.contactL, res.tireTopL, res.wheelCenterL, res.tireM, toS, C);
    drawTireAndRim(ctx, res.contactR, res.tireTopR, res.wheelCenterR, res.tireM, toS, C);

    // Rigid live axle housing tube + central differential pumpkin
    const sWL = toS(res.wheelCenterL.y, res.wheelCenterL.z);
    const sWR = toS(res.wheelCenterR.y, res.wheelCenterR.z);
    const sAC = toS(res.axleCenter.y, res.axleCenter.z);

    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 6;
    drawSeg(ctx, sWL, sWR);

    ctx.fillStyle = C.panel;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sAC.x, sAC.y, Math.max(12, 95 * state.view.scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dual 2.5x16 in Long-Travel Coilovers
    const sh = res.shocks;
    const shockCol = sh.tireLinerContact || sh.shockBottomOut
      ? C.fail
      : (sh.bumpStopContact ? C.warn : C.accent);
    drawCoilover(ctx, toS(sh.topL.y, sh.topL.z), toS(sh.botL.y, sh.botL.z), shockCol, C.inkSoft);
    drawCoilover(ctx, toS(sh.topR.y, sh.topR.z), toS(sh.botR.y, sh.botR.z), shockCol, C.inkSoft);

    // Watts Linkage (bellcrank + two lateral links)
    const w = res.watts;
    const sP = toS(w.pivot.y, w.pivot.z);
    const sTT = toS(w.tipTop.y, w.tipTop.z);
    const sTB = toS(w.tipBot.y, w.tipBot.z);
    const sFL = toS(w.frameL.y, w.frameL.z);
    const sFR = toS(w.frameR.y, w.frameR.z);

    ctx.strokeStyle = C.info;
    ctx.lineWidth = 2.6;
    drawSeg(ctx, sFL, sTT);
    drawSeg(ctx, sFR, sTB);
    ctx.strokeStyle = C.ok;
    ctx.lineWidth = 3.6;
    drawSeg(ctx, sTT, sTB);

    drawDot(ctx, sFL.x, sFL.y, 4, C.ink);
    drawDot(ctx, sFR.x, sFR.y, 4, C.ink);
    drawDot(ctx, sTT.x, sTT.y, 4, C.info);
    drawDot(ctx, sTB.x, sTB.y, 4, C.info);

    // Watts Roll Center marker
    if (state.overlays.rc) {
      drawCross(ctx, sP.x, sP.y, 7, C.ok);
      drawLabelPatch(
        ctx,
        `WATTS RC (${fmtNum(w.pivot.y, 1)}, ${fmtNum(w.pivot.z, 0)})`,
        sP.x,
        sP.y - 18,
        C.ok,
        C.paper
      );
    }

    // Milestone 16 Binding badge if active
    if (w.rigidUpperLinkConflictMm > 4) {
      const bindColor = w.rigidUpperLinkConflictMm > 8 ? C.fail : C.warn;
      drawLabelPatch(
        ctx,
        `M16 LINK CONFLICT: ${w.rigidUpperLinkConflictMm.toFixed(1)} mm`,
        sAC.x,
        sAC.y + 34,
        bindColor,
        C.paper
      );
    }
  }

  function drawCoilover(ctx, pTop, pBot, springColor, bodyColor) {
    const dx = pBot.x - pTop.x;
    const dy = pBot.y - pTop.y;
    const L = Math.hypot(dx, dy);
    if (L < 4) return;
    const ux = dx / L;
    const uy = dy / L;
    const px = -uy;
    const py = ux;

    // Damper shaft & body
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = 3;
    drawSeg(ctx, pTop, pBot);

    // Helical coil zig-zag over middle 62% of length
    const coils = 8;
    const coilHalfW = 7;
    ctx.strokeStyle = springColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    const startT = 0.16;
    const endT = 0.80;
    for (let i = 0; i <= coils * 2; i++) {
      const f = startT + (endT - startT) * (i / (coils * 2));
      const side = i === 0 || i === coils * 2 ? 0 : (i % 2 === 1 ? 1 : -1);
      const x = pTop.x + ux * L * f + px * coilHalfW * side;
      const y = pTop.y + uy * L * f + py * coilHalfW * side;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    drawDot(ctx, pTop.x, pTop.y, 4, bodyColor);
    drawDot(ctx, pBot.x, pBot.y, 4, bodyColor);
  }

  function drawParamHighlight(ctx, res, paramKey, toS, C) {
    ctx.save();
    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    if (res.topology !== M.TOPOLOGIES.LIVE_WATTS) {
      const r = res.right;
      if (paramKey === 'ucaLength') drawSeg(ctx, toS(r.frameU.y, r.frameU.z), toS(r.ubj.y, r.ubj.z));
      else if (paramKey === 'lcaLength') drawSeg(ctx, toS(r.frameL.y, r.frameL.z), toS(r.lbj.y, r.lbj.z));
      else if (paramKey === 'upperMountY' || paramKey === 'upperMountZ') {
        const s = toS(r.frameU.y, r.frameU.z);
        ctx.beginPath(); ctx.arc(s.x, s.y, 11, 0, Math.PI * 2); ctx.stroke();
      } else if (paramKey === 'lowerMountY' || paramKey === 'lowerMountZ') {
        const s = toS(r.frameL.y, r.frameL.z);
        ctx.beginPath(); ctx.arc(s.x, s.y, 11, 0, Math.PI * 2); ctx.stroke();
      } else if (paramKey === 'frameBottomZ') {
        drawSeg(ctx, toS(0, 0), toS(0, state.config[state.activeAxle].frameBottomZ));
      }
    } else {
      if (paramKey === 'wattsPivotZ') {
        const s = toS(res.watts.pivot.y, res.watts.pivot.z);
        ctx.beginPath(); ctx.arc(s.x, s.y, 12, 0, Math.PI * 2); ctx.stroke();
      } else if (paramKey.startsWith('shock')) {
        drawSeg(ctx, toS(res.shocks.topR.y, res.shocks.topR.z), toS(res.shocks.botR.y, res.shocks.botR.z));
      }
    }
    ctx.restore();
  }

  /* ── Draw FIG. 2: Kinematic Sensitivity Sweep Canvas ─────────────────────── */

  function drawSweepPlot() {
    const canvas = document.getElementById('sweep-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    const C = tokens();
    const axle = state.config[state.activeAxle];
    const opts = sweepOptionsForTopology(axle.topology);
    const xMeta = opts.xOpts.find(o => o.key === state.sweep.xKey) || opts.xOpts[0];
    const yMeta = opts.yOpts.find(o => o.key === state.sweep.yKey) || opts.yOpts[0];

    const pts = M.runSweep(axle, state.trim, xMeta.key, yMeta.key, state.sweep.min, state.sweep.max, state.sweep.steps);
    const valid = pts.filter(p => p.y !== null && Number.isFinite(p.y));

    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, w, h);

    const pad = { l: 64, r: 24, t: 28, b: 44 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    if (!valid.length) {
      drawLabelPatch(ctx, 'No valid kinematic solutions in sweep range.', w / 2, h / 2, C.fail, C.paper);
      return;
    }

    let yMin = Math.min(...valid.map(p => p.y));
    let yMax = Math.max(...valid.map(p => p.y));
    const rawSpan = yMax - yMin;
    if (rawSpan < 1e-3) {
      const padFlat = Math.max(5, Math.abs(yMin) * 0.05);
      yMin -= padFlat;
      yMax += padFlat;
    } else {
      yMin -= rawSpan * 0.14;
      yMax += rawSpan * 0.14;
    }

    const xMin = state.sweep.min;
    const xMax = state.sweep.max;
    const sx = (x) => pad.l + ((x - xMin) / Math.max(1e-6, xMax - xMin)) * pw;
    const sy = (y) => pad.t + ph - ((y - yMin) / (yMax - yMin)) * ph;

    // Target envelope shading (when applicable)
    const t = state.config.targets[state.activeAxle];
    if (t) {
      let bandLo = null, bandHi = null;
      if (yMeta.key === 'rcZ') { bandLo = t.rcMinMm; bandHi = t.rcMaxMm; }
      else if (yMeta.key === 'rcY' && t.rcLatMaxMm) { bandLo = -t.rcLatMaxMm; bandHi = t.rcLatMaxMm; }
      else if (yMeta.key === 'bumpSteerR' && t.bumpSteerMaxDeg) { bandLo = -t.bumpSteerMaxDeg; bandHi = t.bumpSteerMaxDeg; }
      else if (yMeta.key === 'linkBind' && t.maxLinkBindMm) { bandLo = 0; bandHi = t.maxLinkBindMm; }
      else if (yMeta.key === 'cvEngage' && t.minCvEngageMm) { bandLo = t.minCvEngageMm; bandHi = yMax; }
      else if (yMeta.key === 'shockCompR' && t.bumpStopMm) { bandLo = -140; bandHi = t.bumpStopMm; }

      if (bandLo !== null && bandHi !== null) {
        const topY = Math.max(pad.t, sy(bandHi));
        const botY = Math.min(pad.t + ph, sy(bandLo));
        if (botY > topY) {
          ctx.fillStyle = C.okBg;
          ctx.fillRect(pad.l, topY, pw, botY - topY);
        }
      }
      // Milestone 16 liner contact limit line
      if (yMeta.key === 'shockCompR' && t.linerMm && t.linerMm >= yMin && t.linerMm <= yMax) {
        ctx.save();
        ctx.strokeStyle = C.fail;
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.4;
        const ly = sy(t.linerMm);
        drawSeg(ctx, { x: pad.l, y: ly }, { x: pad.l + pw, y: ly });
        drawLabelPatch(ctx, `Liner contact (${t.linerMm} mm)`, pad.l + pw - 90, ly - 10, C.fail, C.paper);
        ctx.restore();
      }
    }

    // Grid & ticks
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    ctx.font = '11px "Iosevka Charon Mono", monospace';
    ctx.fillStyle = C.dim;
    for (let i = 0; i <= 5; i++) {
      const f = i / 5;
      const gx = pad.l + f * pw;
      const gy = pad.t + f * ph;
      drawSeg(ctx, { x: gx, y: pad.t }, { x: gx, y: pad.t + ph });
      drawSeg(ctx, { x: pad.l, y: gy }, { x: pad.l + pw, y: gy });

      const xv = xMin + f * (xMax - xMin);
      ctx.textAlign = 'center';
      ctx.fillText(fmtNum(xv, Math.abs(xMax - xMin) < 20 ? 1 : 0), gx, pad.t + ph + 16);

      const yv = yMax - f * (yMax - yMin);
      ctx.textAlign = 'right';
      ctx.fillText(fmtNum(yv, Math.abs(yMax - yMin) < 10 ? 2 : 1), pad.l - 8, gy + 4);
    }

    // Axes frame
    ctx.strokeStyle = C.inkSoft;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(pad.l, pad.t, pw, ph);

    // Axis titles
    ctx.fillStyle = C.inkSoft;
    ctx.font = '12px "Iosevka Charon", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(xMeta.label, pad.l + pw / 2, h - 10);
    ctx.textAlign = 'left';
    ctx.fillText(yMeta.label, pad.l, 17);

    // Curve
    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    let started = false;
    for (const p of pts) {
      if (p.y === null || !Number.isFinite(p.y)) { started = false; continue; }
      const px = sx(p.x);
      const py = sy(p.y);
      if (!started) { ctx.moveTo(px, py); started = true; }
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Current operating point
    const curX = currentSweepXValue(xMeta.key);
    const curRes = M.solveAxle(axle, state.trim);
    const curY = M.extractMetric(curRes, yMeta.key);
    if (Number.isFinite(curX) && Number.isFinite(curY) && curX >= xMin && curX <= xMax) {
      const cx = sx(curX);
      const cy = sy(curY);
      ctx.save();
      ctx.strokeStyle = C.ok;
      ctx.setLineDash([3, 3]);
      drawSeg(ctx, { x: cx, y: pad.t }, { x: cx, y: pad.t + ph });
      ctx.restore();
      drawDot(ctx, cx, cy, 5, C.ok);
      drawLabelPatch(ctx, `${fmtSigned(curY, 2)} ${yMeta.unit}`, Math.min(w - 60, Math.max(pad.l + 50, cx)), Math.max(pad.t + 16, cy - 14), C.ok, C.paper);
    }

    // Update summary table
    const minVal = Math.min(...valid.map(p => p.y));
    const maxVal = Math.max(...valid.map(p => p.y));
    const sumTbl = document.getElementById('sweep-summary-table');
    if (sumTbl) {
      sumTbl.innerHTML = `
        <thead><tr><th>Metric</th><th>Value</th></tr></thead>
        <tbody>
          <tr><td>Active Axle</td><td>${state.activeAxle.toUpperCase()} (${axle.topology.toUpperCase()})</td></tr>
          <tr><td>Sweep Min</td><td>${fmtSigned(minVal, 2)} ${yMeta.unit}</td></tr>
          <tr><td>Sweep Max</td><td>${fmtSigned(maxVal, 2)} ${yMeta.unit}</td></tr>
          <tr><td>Total Excursion</td><td>${fmtNum(maxVal - minVal, 2)} ${yMeta.unit}</td></tr>
          <tr><td>Operating Point</td><td>${fmtSigned(curY, 2)} ${yMeta.unit}</td></tr>
        </tbody>
      `;
    }
  }

  function currentSweepXValue(xKey) {
    const axle = state.config[state.activeAxle];
    if (xKey === 'bodyRollDeg') return state.trim.bodyRollDeg;
    if (xKey === 'bothBump') return 0.5 * (state.trim.leftBump + state.trim.rightBump);
    if (xKey === 'rightBump') return state.trim.rightBump;
    if (xKey === 'frameBottomZ') return axle.frameBottomZ;
    if (xKey === 'upperMountZ') return axle.upperMountZ;
    if (xKey === 'wattsPivotZ') return axle.wattsPivotZ;
    return 0;
  }

  /* ── Draw FIG. 3: Side-View EV Packaging, CG & Roll Axis ─────────────────── */

  function drawEVSidePlate(balance) {
    const canvas = document.getElementById('ev-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = rect.width;
    const h = rect.height;
    const C = tokens();
    const wb = state.config.vehicle.wheelbaseMm;

    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, w, h);

    const xMin = -650;
    const xMax = wb + 780;
    const zMin = -120;
    const zMax = 1580;
    const pad = { l: 42, r: 30, t: 28, b: 38 };
    const scale = Math.min((w - pad.l - pad.r) / (xMax - xMin), (h - pad.t - pad.b) / (zMax - zMin));
    const ox = pad.l + ((w - pad.l - pad.r) - (xMax - xMin) * scale) * 0.5 - xMin * scale;
    const oz = h - pad.b + zMin * scale;
    const toS = (x, z) => ({ x: ox + x * scale, y: oz - z * scale });

    // Ground plane
    const g0 = toS(xMin, 0);
    const g1 = toS(xMax, 0);
    ctx.strokeStyle = C.inkSoft;
    ctx.lineWidth = 1.6;
    drawSeg(ctx, g0, g1);

    // Front & rear tires
    const fTire = M.computeTireMetrics(state.config.front.tire);
    const rTire = M.computeTireMetrics(state.config.rear.tire);
    [
      { x: 0, r: fTire.loadedRadius, rim: fTire.rimDia / 2, label: 'FRONT X = 0' },
      { x: wb, r: rTire.loadedRadius, rim: rTire.rimDia / 2, label: `REAR X = ${wb}` }
    ].forEach((wh) => {
      const c = toS(wh.x, wh.r);
      ctx.fillStyle = C.panel;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, wh.r * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = C.dim;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, wh.rim * scale, 0, Math.PI * 2);
      ctx.stroke();

      drawLabelPatch(ctx, wh.label, c.x, g0.y + 16, C.dim, C.paper);
    });

    // Stylized tubular off-road / vehicle silhouette outline
    const floorZ = state.config.front.frameBottomZ;
    const outline = [
      toS(-320, floorZ + 40),
      toS(100, floorZ),
      toS(wb - 120, floorZ),
      toS(wb + 340, floorZ + 120),
      toS(wb + 260, floorZ + 620),
      toS(wb * 0.62, floorZ + 980),
      toS(wb * 0.36, floorZ + 960),
      toS(180, floorZ + 520),
      toS(-320, floorZ + 380)
    ];
    ctx.fillStyle = C.partFill;
    ctx.strokeStyle = C.dim;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    outline.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Battery packs & powertrain blocks
    for (const item of balance.masses) {
      if (item.id.startsWith('pack') || item.id === 'motor' || item.id === 'driver') {
        const drawZ = item.id === 'driver' ? item.z + 150 : item.z;
        const s = toS(item.x, drawZ);
        const bw = item.id === 'pack02' ? 68 : (item.id === 'pack01' ? 56 : (item.id === 'pack03' ? 48 : 46));
        const bh = item.id === 'driver' ? 40 : 30;
        ctx.fillStyle = item.id.startsWith('pack') ? C.accentSoft : (item.id === 'motor' ? C.infoBg : C.okBg);
        ctx.strokeStyle = item.id.startsWith('pack') ? C.accent : (item.id === 'motor' ? C.info : C.ok);
        ctx.lineWidth = 1.6;
        roundRect(ctx, s.x - bw / 2, s.y - bh / 2, bw, bh, 4);
        ctx.fill();
        ctx.stroke();

        const tag = item.id === 'pack01' ? 'P1 32kWh'
          : (item.id === 'pack02' ? 'P2 48kWh'
            : (item.id === 'pack03' ? 'P3 20kWh'
              : (item.id === 'motor' ? 'MOTOR' : 'DRIVER')));
        ctx.fillStyle = C.ink;
        ctx.font = '10px "Iosevka Charon Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(tag, s.x, s.y + 3);

        // Show Pack 03 original aft position ghost & forward shift arrow
        if (item.id === 'pack03' && item.baseX && state.config.vehicle.pack03ShiftFwdMm > 5) {
          const sBase = toS(item.baseX, item.z);
          ctx.save();
          ctx.strokeStyle = C.dim;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(sBase.x - bw / 2, s.y - bh / 2, bw, bh);
          ctx.strokeStyle = C.accent;
          ctx.setLineDash([]);
          ctx.lineWidth = 1.6;
          drawSeg(ctx, { x: sBase.x - bw / 2, y: s.y - bh / 2 - 12 }, { x: s.x + bw / 2, y: s.y - bh / 2 - 12 });
          drawLabelPatch(
            ctx,
            `← ${state.config.vehicle.pack03ShiftFwdMm} mm`,
            0.5 * (sBase.x + s.x),
            s.y - bh / 2 - 24,
            C.accent,
            C.paper
          );
          ctx.restore();
        }
      }
    }

    // Roll Axis (Front RC -> Rear RC)
    const pRcF = toS(0, balance.zRcFront);
    const pRcR = toS(wb, balance.zRcRear);
    ctx.save();
    ctx.strokeStyle = C.ok;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 4]);
    drawSeg(ctx, pRcF, pRcR);
    ctx.restore();
    drawDot(ctx, pRcF.x, pRcF.y, 4.5, C.ok);
    drawDot(ctx, pRcR.x, pRcR.y, 4.5, C.ok);
    drawLabelPatch(ctx, `RC F ${balance.zRcFront.toFixed(0)} mm`, pRcF.x + 52, pRcF.y + 18, C.ok, C.paper);
    drawLabelPatch(ctx, `RC R ${balance.zRcRear.toFixed(0)} mm`, pRcR.x - 16, pRcR.y + 22, C.ok, C.paper);

    // Vehicle CG & Roll-Moment Arm vertical line with clean non-overlapping leader callout
    const pCG = toS(balance.cgX, balance.cgZ);
    const pRcCg = toS(balance.cgX, balance.zRcAtCg);
    ctx.strokeStyle = C.warn;
    ctx.lineWidth = 2;
    drawSeg(ctx, pCG, pRcCg);
    drawCross(ctx, pCG.x, pCG.y, 7, C.warn);
    ctx.strokeStyle = C.warn;
    ctx.beginPath();
    ctx.arc(pCG.x, pCG.y, 6, 0, Math.PI * 2);
    ctx.stroke();

    // Leader line from CG up-left into clear sky space
    const cgLbl = { x: pCG.x - 95, y: Math.max(24, pCG.y - 96) };
    ctx.save();
    ctx.strokeStyle = C.warn;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    drawSeg(ctx, pCG, { x: cgLbl.x + 42, y: cgLbl.y + 8 });
    ctx.restore();
    drawLabelPatch(ctx, `CG (${balance.cgX.toFixed(0)}, ${balance.cgZ.toFixed(0)}) mm`, cgLbl.x, cgLbl.y, C.warn, C.paper);
    drawLabelPatch(
      ctx,
      `Roll Arm ${balance.rollMomentArmMm.toFixed(0)} mm`,
      pCG.x + 76,
      0.5 * (pCG.y + pRcCg.y) + 6,
      C.warn,
      C.paper
    );
  }

  /* ── Drawing Helpers ─────────────────────────────────────────────────────── */

  function drawSeg(ctx, a, b) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function drawDot(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCross(ctx, x, y, r, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
    ctx.stroke();
  }

  function drawLabelPatch(ctx, text, x, y, color, bg) {
    ctx.save();
    ctx.font = '11px "Iosevka Charon Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const m = ctx.measureText(text);
    const padX = 5;
    const h = 15;
    ctx.fillStyle = bg;
    ctx.fillRect(x - m.width / 2 - padX, y - h / 2, m.width + padX * 2, h);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* ── Print-Ready ISO-128 Light-Background SVG Export ─────────────────────── */

  function exportISO128SVG(res) {
    if (!res || !res.valid) return;
    const W = 900, H = 560;
    const track = Math.max(res.staticTrackWidth, 1300);
    const scale = 680 / (track + 480);
    const toS = (y, z) => ({ x: W / 2 + y * scale, y: H - 90 - z * scale });
    const line = (a, b, sw, dash) =>
      `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#000000" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''} />`;

    const parts = [];
    parts.push(`<rect width="${W}" height="${H}" fill="#ffffff" />`);
    parts.push(`<rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="none" stroke="#000000" stroke-width="1.2" />`);
    // Ground & Centerline
    parts.push(line({ x: 30, y: toS(0, 0).y }, { x: W - 30, y: toS(0, 0).y }, 1.4));
    parts.push(line({ x: W / 2, y: 34 }, { x: W / 2, y: H - 50 }, 0.7, '12,4,2,4'));

    // Frame
    const fPts = res.frameOutline.map(p => { const s = toS(p.y, p.z); return `${s.x.toFixed(1)},${s.y.toFixed(1)}`; }).join(' ');
    parts.push(`<polygon points="${fPts}" fill="none" stroke="#000000" stroke-width="1.4" />`);

    if (res.topology !== M.TOPOLOGIES.LIVE_WATTS) {
      [res.left, res.right].forEach(s => {
        parts.push(line(toS(s.frameL.y, s.frameL.z), toS(s.lbj.y, s.lbj.z), 2.2));
        parts.push(line(toS(s.frameU.y, s.frameU.z), toS(s.ubj.y, s.ubj.z), 2.0));
        parts.push(line(toS(s.lbj.y, s.lbj.z), toS(s.ubj.y, s.ubj.z), 1.8));
        parts.push(line(toS(s.contact.y, s.contact.z), toS(s.tireTop.y, s.tireTop.z), 1.0, '4,3'));
      });
    } else {
      parts.push(line(toS(res.wheelCenterL.y, res.wheelCenterL.z), toS(res.wheelCenterR.y, res.wheelCenterR.z), 3.0));
      parts.push(line(toS(res.watts.frameL.y, res.watts.frameL.z), toS(res.watts.tipTop.y, res.watts.tipTop.z), 1.8));
      parts.push(line(toS(res.watts.frameR.y, res.watts.frameR.z), toS(res.watts.tipBot.y, res.watts.tipBot.z), 1.8));
      parts.push(line(toS(res.watts.tipTop.y, res.watts.tipTop.z), toS(res.watts.tipBot.y, res.watts.tipBot.z), 2.4));
      parts.push(line(toS(res.shocks.topL.y, res.shocks.topL.z), toS(res.shocks.botL.y, res.shocks.botL.z), 1.4));
      parts.push(line(toS(res.shocks.topR.y, res.shocks.topR.z), toS(res.shocks.botR.y, res.shocks.botR.z), 1.4));
    }

    if (Number.isFinite(res.rc.z)) {
      const sRC = toS(res.rc.y, res.rc.z);
      parts.push(`<circle cx="${sRC.x.toFixed(1)}" cy="${sRC.y.toFixed(1)}" r="5" fill="none" stroke="#000000" stroke-width="1.4" />`);
      parts.push(`<text x="${(sRC.x + 10).toFixed(1)}" y="${(sRC.y - 6).toFixed(1)}" font-family="monospace" font-size="11" fill="#000000">RC (${fmtNum(res.rc.y, 1)}, ${fmtNum(res.rc.z, 1)} mm)</text>`);
    }

    parts.push(`<text x="28" y="38" font-family="monospace" font-size="13" fill="#000000">SUSPENSION KINEMATICS LAB · ${state.config.name.toUpperCase()} · ${state.activeAxle.toUpperCase()} (${res.topology.toUpperCase()})</text>`);
    parts.push(`<text x="28" y="${H - 24}" font-family="monospace" font-size="11" fill="#000000">ISO 4130 (+Y right, +Z up) · Roll ${fmtSigned(state.trim.bodyRollDeg, 1)} deg · Track ${res.trackWidth.toFixed(1)} mm · RC.z ${fmtNum(res.rc.z, 1)} mm</text>`);

    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">\n${parts.join('\n')}\n</svg>`;
    downloadText(`suspension-${state.config.id}-${state.activeAxle}.svg`, svg, 'image/svg+xml');
  }

  function downloadText(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ── DOM Builders & Updates ──────────────────────────────────────────────── */

  function buildPresetButtons() {
    const wrap = document.getElementById('preset-buttons');
    wrap.innerHTML = '';
    Object.values(M.PRESETS).forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn' + (p.id === state.presetId ? ' active' : '');
      btn.textContent = p.shortName;
      btn.dataset.preset = p.id;
      btn.addEventListener('click', () => loadPreset(p.id));
      wrap.appendChild(btn);
    });
  }

  function buildStudyButtons() {
    const wrap = document.getElementById('study-buttons');
    wrap.innerHTML = '';
    QUICK_STUDIES.forEach((st) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.textContent = st.label;
      btn.addEventListener('click', () => {
        setActiveAxle(st.axle);
        const axle = state.config[state.activeAxle];
        const opts = sweepOptionsForTopology(axle.topology);
        if (opts.xOpts.some(o => o.key === st.xKey) && opts.yOpts.some(o => o.key === st.yKey)) {
          state.sweep.xKey = st.xKey;
          state.sweep.yKey = st.yKey;
          state.sweep.min = st.min;
          state.sweep.max = st.max;
          syncSweepControls();
          renderAll();
        }
      });
      wrap.appendChild(btn);
    });
  }

  function buildDynamicSliders() {
    const container = document.getElementById('dynamic-sliders');
    const axle = state.config[state.activeAxle];
    const groups = sliderGroupsForAxle(axle);
    container.innerHTML = '';

    groups.forEach((grp) => {
      const sec = document.createElement('div');
      sec.className = 'control-section';
      const head = document.createElement('div');
      head.className = 'section-label';
      head.textContent = grp.title;
      sec.appendChild(head);

      grp.items.forEach((item) => {
        const val = getNested(axle, item.key);
        const row = document.createElement('div');
        row.className = 'slider-item';
        const sHead = document.createElement('div');
        sHead.className = 'slider-head';
        const lbl = document.createElement('span');
        lbl.textContent = item.label;
        const out = document.createElement('strong');
        out.textContent = `${fmtNum(val, item.step < 1 ? 1 : 0)} ${item.unit}`;
        sHead.appendChild(lbl);
        sHead.appendChild(out);

        const inp = document.createElement('input');
        inp.type = 'range';
        inp.min = item.min;
        inp.max = item.max;
        inp.step = item.step;
        inp.value = val;

        inp.addEventListener('input', () => {
          const num = parseFloat(inp.value);
          setNested(state.config[state.activeAxle], item.key, num);
          out.textContent = `${fmtNum(num, item.step < 1 ? 1 : 0)} ${item.unit}`;
          renderAll();
        });

        row.addEventListener('mouseenter', () => {
          state.hoverParam = item.key;
          row.classList.add('is-hovered');
          const el = document.getElementById('hud-highlight');
          if (el) el.textContent = `Highlight: ${item.label}`;
          renderStudioOnly();
        });
        row.addEventListener('mouseleave', () => {
          state.hoverParam = null;
          row.classList.remove('is-hovered');
          const el = document.getElementById('hud-highlight');
          if (el) el.textContent = '';
          renderStudioOnly();
        });

        row.appendChild(sHead);
        row.appendChild(inp);
        sec.appendChild(row);
      });
      container.appendChild(sec);
    });
  }

  function syncSweepControls() {
    const axle = state.config[state.activeAxle];
    const { xOpts, yOpts } = sweepOptionsForTopology(axle.topology);
    const selX = document.getElementById('sweep-x');
    const selY = document.getElementById('sweep-y');

    if (!xOpts.some(o => o.key === state.sweep.xKey)) {
      state.sweep.xKey = xOpts[0].key;
      state.sweep.min = xOpts[0].defMin;
      state.sweep.max = xOpts[0].defMax;
    }
    if (!yOpts.some(o => o.key === state.sweep.yKey) || (axle.topology === M.TOPOLOGIES.LIVE_WATTS && state.sweep.yKey === 'rcZ')) {
      state.sweep.yKey = axle.topology === M.TOPOLOGIES.LIVE_WATTS ? 'linkBind' : yOpts[0].key;
    }

    selX.innerHTML = xOpts.map(o => `<option value="${o.key}">${o.label}</option>`).join('');
    selY.innerHTML = yOpts.map(o => `<option value="${o.key}">${o.label}</option>`).join('');
    selX.value = state.sweep.xKey;
    selY.value = state.sweep.yKey;
    document.getElementById('sweep-min').value = state.sweep.min;
    document.getElementById('sweep-max').value = state.sweep.max;
  }

  function updateStudioDOM(snap) {
    const { activeRes: res, evalRes } = snap;
    const ids = ['v-rc', 'v-camber', 'v-steer', 'v-travel'];
    const wordMap = { pass: 'PASS', warn: 'WARN', fail: 'FAIL', info: 'INFO' };

    evalRes.verdicts.forEach((v, idx) => {
      const cell = document.getElementById(ids[idx]);
      if (!cell) return;
      cell.className = `verdict-cell ${v.status}`;
      cell.querySelector('.v-kicker').innerHTML = `${v.kicker}<span class="status-word">${wordMap[v.status] || 'INFO'}</span>`;
      cell.querySelector('.v-value').textContent = v.value;
      cell.querySelector('.v-sub').textContent = v.sub;
    });

    const topoLabel = res.topology === M.TOPOLOGIES.SLA
      ? 'DOUBLE WISHBONE (SLA)'
      : (res.topology === M.TOPOLOGIES.MACPHERSON ? 'MACPHERSON STRUT' : 'LIVE AXLE + WATTS LINKAGE');
    document.getElementById('fig1-label').textContent =
      `FIG. 1 · ${state.activeAxle.toUpperCase()} AXLE · ${topoLabel}`;
    document.getElementById('mission-brief').textContent = state.config.purpose;
    document.getElementById('sel-topology').value = state.config[state.activeAxle].topology;

    // Trim labels
    document.getElementById('o-left-bump').textContent = `${fmtSigned(state.trim.leftBump, 0)} mm`;
    document.getElementById('o-body-roll').textContent = `${fmtSigned(state.trim.bodyRollDeg, 1)}°`;
    document.getElementById('o-right-bump').textContent = `${fmtSigned(state.trim.rightBump, 0)} mm`;

    // Telemetry table
    const tbl = document.getElementById('telemetry-table');
    if (!res.valid) {
      tbl.innerHTML = `<tbody><tr><td colspan="3">${res.error}</td></tr></tbody>`;
      return;
    }

    if (res.topology !== M.TOPOLOGIES.LIVE_WATTS) {
      tbl.innerHTML = `
        <thead><tr><th>Kinematic Parameter</th><th>Left (−Y)</th><th>Right (+Y)</th></tr></thead>
        <tbody>
          <tr><td>Wheel Camber</td><td>${fmtSigned(res.left.camberDeg, 2)}°</td><td>${fmtSigned(res.right.camberDeg, 2)}°</td></tr>
          <tr><td>Jounce Camber Gain Rate</td><td colspan="2">${fmtSigned(res.camberGainPer100mm, 2)}° / 100 mm</td></tr>
          <tr><td>Roll Center (Y, Z)</td><td colspan="2">Y ${fmtSigned(res.rc.y, 1)} mm · Z ${fmtSigned(res.rc.z, 1)} mm (ΔY ${fmtSigned(res.rcMigrationY, 1)} mm)</td></tr>
          <tr><td>Instant Center (Y, Z)</td><td>(${fmtNum(res.left.ic.y, 0)}, ${fmtNum(res.left.ic.z, 0)}) mm</td><td>(${fmtNum(res.right.ic.y, 0)}, ${fmtNum(res.right.ic.z, 0)}) mm</td></tr>
          <tr><td>Front-View Swing Arm (FVSA)</td><td>${fmtNum(res.left.fvsa, 0)} mm</td><td>${fmtNum(res.right.fvsa, 0)} mm</td></tr>
          <tr><td>Kingpin Inclination (KPI / SAI)</td><td>${fmtNum(res.left.kpiDeg, 2)}°</td><td>${fmtNum(res.right.kpiDeg, 2)}°</td></tr>
          <tr><td>Scrub Radius</td><td>${fmtSigned(res.left.scrubRadius, 1)} mm</td><td>${fmtSigned(res.right.scrubRadius, 1)} mm</td></tr>
          <tr><td>LCA / UCA Inclination</td><td>${fmtSigned(res.left.lcaAngleDeg, 1)}° / ${fmtSigned(res.left.ucaAngleDeg, 1)}°</td><td>${fmtSigned(res.right.lcaAngleDeg, 1)}° / ${fmtSigned(res.right.ucaAngleDeg, 1)}°</td></tr>
          <tr><td>Track Width / Half-Track Δ</td><td colspan="2">${fmtNum(res.trackWidth, 1)} mm (Δ ${fmtSigned(res.halfTrackChange, 2)} mm)</td></tr>
          <tr><td>Zero-Bump-Steer Rack (W × Z)</td><td colspan="2">${fmtNum(res.steering.rackWidth, 1)} mm × Z ${fmtNum(res.steering.rackHeight, 1)} mm</td></tr>
          <tr><td>Tie-Rod Δ / Bump Steer</td><td>${fmtSigned(res.steering.tieDeltaL, 2)} mm (${fmtSigned(res.steering.bumpSteerDegL, 2)}°)</td><td>${fmtSigned(res.steering.tieDeltaR, 2)} mm (${fmtSigned(res.steering.bumpSteerDegR, 2)}°)</td></tr>
          <tr><td>Tire OD / Loaded Radius</td><td colspan="2">${fmtNum(res.tireM.outerDia, 1)} mm / ${fmtNum(res.tireM.loadedRadius, 1)} mm</td></tr>
        </tbody>
      `;
    } else {
      const sh = res.shocks;
      const w = res.watts;
      const cv = res.cvDrive;
      tbl.innerHTML = `
        <thead><tr><th>Live-Axle &amp; Watts Telemetry</th><th>Left (−Y)</th><th>Right (+Y)</th></tr></thead>
        <tbody>
          <tr><td>Coilover Eye-to-Eye Length</td><td>${fmtNum(sh.lenL, 1)} mm</td><td>${fmtNum(sh.lenR, 1)} mm</td></tr>
          <tr><td>Coilover Compression (+Up)</td><td>${fmtSigned(sh.compL, 1)} mm</td><td>${fmtSigned(sh.compR, 1)} mm</td></tr>
          <tr><td>Static Eye-to-Eye / Envelope</td><td colspan="2">${fmtNum(sh.staticLen, 1)} mm (2.5×16 in band: 647.7..1,052.8 mm)</td></tr>
          <tr><td>Watts Roll Center (Y, Z)</td><td colspan="2">Y ${fmtSigned(w.pivot.y, 2)} mm · Z ${fmtNum(w.pivot.z, 1)} mm (Bellcrank ${fmtSigned(w.bellAngleDeg, 1)}°)</td></tr>
          <tr><td>Watts Lateral Drift</td><td colspan="2">${fmtSigned(w.lateralShiftMm, 2)} mm</td></tr>
          <tr><td>Milestone-16 Upper-Link Conflict</td><td colspan="2">${fmtNum(w.rigidUpperLinkConflictMm, 1)} mm (Axle vs. Frame Roll ${fmtSigned(res.relRollDeg, 1)}°)</td></tr>
          <tr><td>Rear CV Working Angle</td><td colspan="2">${fmtNum(cv.angleDeg, 2)}° (Trailing-arm ΔX ${fmtSigned(cv.axleDeltaX, 1)} mm)</td></tr>
          <tr><td>CV Plunge / Remaining Spline</td><td colspan="2">${fmtSigned(cv.plungeMm, 1)} mm / ${fmtNum(cv.remainingEngageMm, 1)} mm reserve</td></tr>
          <tr><td>Clearance Flags</td><td colspan="2">Bump-stop: ${sh.bumpStopContact ? 'ENGAGED' : 'CLEAR'} · Tire/Liner: ${sh.tireLinerContact ? 'CONTACT' : 'CLEAR'}</td></tr>
        </tbody>
      `;
    }
  }

  function updateScorecardDOM(snap) {
    const tbl = document.getElementById('scorecard-table');
    if (!tbl) return;
    const chipMap = { pass: 'ok', warn: 'warn', fail: 'fail' };
    const wordMap = { pass: 'PASS', warn: 'WARN', fail: 'FAIL' };
    tbl.innerHTML = `
      <thead><tr><th>Engineering Target</th><th>Current Value</th><th>Mission Band</th><th>Status</th></tr></thead>
      <tbody>
        ${snap.evalRes.checks.map(c => `
          <tr>
            <td><strong>${c.metric}</strong><div class="slider-note">${c.sub}</div></td>
            <td>${c.actual}</td>
            <td>${c.target}</td>
            <td><span class="chip ${chipMap[c.status] || 'info'}">${wordMap[c.status] || 'INFO'}</span></td>
          </tr>
        `).join('')}
      </tbody>
    `;
  }

  function updateEVPackagingDOM(snap) {
    const { balance, frontStatic, rearStatic } = snap;
    const setCell = (id, val, sub) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.querySelector('.v-value').textContent = val;
      el.querySelector('.v-sub').textContent = sub;
    };

    setCell('ev-v-mass', `${balance.totalMassKg.toFixed(0)} kg`, `CG X ${balance.cgX.toFixed(0)} · Z ${balance.cgZ.toFixed(0)} mm`);
    setCell('ev-v-fr', `${balance.frontWeightPct.toFixed(1)} / ${balance.rearWeightPct.toFixed(1)}%`, `${balance.frontAxleKg.toFixed(0)} kg F · ${balance.rearAxleKg.toFixed(0)} kg R`);
    setCell('ev-v-lr', `${balance.leftWeightPct.toFixed(1)} / ${balance.rightWeightPct.toFixed(1)}%`, `CG Y ${fmtSigned(balance.cgY, 1)} mm`);
    setCell('ev-v-arm', `${balance.rollMomentArmMm.toFixed(0)} mm`, `Roll axis slope ${fmtSigned(balance.rollAxisSlopeDeg, 2)}°`);

    document.getElementById('ev-wb-note').textContent = `Wheelbase ${state.config.vehicle.wheelbaseMm} mm`;

    // Show Pack 03 slider only for presets with pack03
    const hasPack03 = state.config.vehicle.massItems.some(m => m.id === 'pack03');
    document.getElementById('pack03-slider-wrap').style.display = hasPack03 ? '' : 'none';
    document.getElementById('o-pack03-shift').textContent = `${state.config.vehicle.pack03ShiftFwdMm || 0} mm`;
    document.getElementById('in-pack03-shift').value = state.config.vehicle.pack03ShiftFwdMm || 0;
    document.getElementById('o-lat-g').textContent = `${balance.ayG.toFixed(2)} g`;
    document.getElementById('in-lat-g').value = balance.ayG;

    document.getElementById('balance-table').innerHTML = `
      <thead><tr><th>Roll-Couple Metric</th><th>Value</th></tr></thead>
      <tbody>
        <tr><td>Front / Rear Static RC</td><td>${balance.zRcFront.toFixed(1)} / ${balance.zRcRear.toFixed(1)} mm</td></tr>
        <tr><td>RC Height at CG Station</td><td>${balance.zRcAtCg.toFixed(1)} mm</td></tr>
        <tr><td>Roll Moment at ${balance.ayG.toFixed(2)} g</td><td>${balance.rollMomentNm.toFixed(0)} N·m</td></tr>
        <tr><td>Geometric Load Transfer</td><td>${balance.geometricTransferN.toFixed(0)} N</td></tr>
        <tr><td>Elastic Roll Load Transfer</td><td>${balance.elasticTransferN.toFixed(0)} N</td></tr>
        <tr><td>Total Lateral Transfer</td><td>${balance.totalLoadTransferN.toFixed(0)} N</td></tr>
        ${hasPack03 ? `<tr><td>Pack 03 Shift Front Transfer</td><td>+${balance.packShiftTransferKg.toFixed(1)} kg (rear → front)</td></tr>` : ''}
      </tbody>
    `;

    document.getElementById('mass-table').innerHTML = `
      <thead><tr><th>Subsystem</th><th>Mass</th><th>X / Y / Z (mm)</th></tr></thead>
      <tbody>
        ${balance.masses.map(m => `
          <tr>
            <td>${m.label}</td>
            <td>${m.massKg} kg</td>
            <td>${m.x.toFixed(0)} / ${fmtSigned(m.y, 0)} / ${m.z.toFixed(0)}</td>
          </tr>
        `).join('')}
      </tbody>
    `;

    const rows = M.buildFusionHardpointRows(state.config, frontStatic, rearStatic);
    document.getElementById('hardpoint-table').innerHTML = `
      <thead><tr><th>Group</th><th>Hardpoint</th><th>X (Rear)</th><th>Y (Right)</th><th>Z (Up)</th></tr></thead>
      <tbody>
        ${rows.map(r => `
          <tr>
            <td>${r.group}</td>
            <td><code>${r.name}</code></td>
            <td>${fmtNum(r.x, 1)}</td>
            <td>${fmtSigned(r.y, 1)}</td>
            <td>${fmtNum(r.z, 1)}</td>
          </tr>
        `).join('')}
      </tbody>
    `;

    const jsonBox = document.getElementById('json-textarea');
    if (jsonBox && document.activeElement !== jsonBox) {
      jsonBox.value = JSON.stringify({
        schema: 'xallace-suspension-kinematics-v1',
        preset: state.config.name,
        front: state.config.front,
        rear: state.config.rear,
        vehicle: {
          wheelbaseMm: state.config.vehicle.wheelbaseMm,
          pack03ShiftFwdMm: state.config.vehicle.pack03ShiftFwdMm
        }
      }, null, 2);
    }
  }

  /* ── Render Pipelines ────────────────────────────────────────────────────── */

  function renderStudioOnly() {
    const snap = solveAll();
    updateStudioDOM(snap);
    drawKinematicsPlate(snap.activeRes);
  }

  function renderAll() {
    const snap = solveAll();
    updateStudioDOM(snap);
    updateScorecardDOM(snap);
    updateEVPackagingDOM(snap);
    if (state.activeView === 'studio') drawKinematicsPlate(snap.activeRes);
    else if (state.activeView === 'sweep') drawSweepPlot();
    else if (state.activeView === 'ev') drawEVSidePlate(snap.balance);
  }

  /* ── State Transitions ───────────────────────────────────────────────────── */

  function loadPreset(presetId) {
    if (!M.PRESETS[presetId]) return;
    state.presetId = presetId;
    state.config = M.cloneDeep(M.PRESETS[presetId]);
    state.trim = { bodyRollDeg: 0, leftBump: 0, rightBump: 0 };
    syncTrimInputs();
    state.view.autoFit = true;
    buildPresetButtons();
    buildDynamicSliders();
    syncSweepControls();
    renderAll();
  }

  function setActiveAxle(axleKey) {
    state.activeAxle = axleKey;
    document.getElementById('btn-axle-front').classList.toggle('active', axleKey === 'front');
    document.getElementById('btn-axle-rear').classList.toggle('active', axleKey === 'rear');
    state.view.autoFit = true;
    buildDynamicSliders();
    syncSweepControls();
    renderAll();
  }

  function syncTrimInputs() {
    document.getElementById('in-left-bump').value = state.trim.leftBump;
    document.getElementById('in-body-roll').value = state.trim.bodyRollDeg;
    document.getElementById('in-right-bump').value = state.trim.rightBump;
  }

  function resetTrim() {
    stopAnimation();
    state.trim = { bodyRollDeg: 0, leftBump: 0, rightBump: 0 };
    syncTrimInputs();
    renderAll();
  }

  /* ── Animation Loop (Honours prefers-reduced-motion & visibilitychange) ─── */

  function toggleAnimation() {
    if (state.anim.running) stopAnimation();
    else startAnimation();
  }

  function startAnimation() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Single deterministic step rather than continuous motion
      state.trim.bodyRollDeg = state.trim.bodyRollDeg === 0 ? 3.5 : 0;
      syncTrimInputs();
      renderAll();
      return;
    }
    state.anim.running = true;
    state.anim.lastTs = performance.now();
    document.getElementById('btn-animate').textContent = '⏸ Pause';
    state.anim.raf = requestAnimationFrame(stepAnim);
  }

  function stopAnimation() {
    state.anim.running = false;
    if (state.anim.raf) cancelAnimationFrame(state.anim.raf);
    state.anim.raf = 0;
    const btn = document.getElementById('btn-animate');
    if (btn) btn.textContent = '▶ Animate';
  }

  function stepAnim(ts) {
    if (!state.anim.running) return;
    const dt = Math.min(0.05, (ts - state.anim.lastTs) / 1000);
    state.anim.lastTs = ts;
    state.anim.t += dt;

    const isDesert = state.config.id.startsWith('desert_ev');
    const rollAmp = isDesert ? 4.5 : 3.2;
    const bumpAmp = isDesert ? 65 : 28;
    state.trim.bodyRollDeg = Math.sin(state.anim.t * 1.15) * rollAmp;
    state.trim.leftBump = Math.sin(state.anim.t * 0.72) * bumpAmp;
    state.trim.rightBump = Math.sin(state.anim.t * 0.72 + 1.4) * bumpAmp;
    syncTrimInputs();
    renderStudioOnly();
    state.anim.raf = requestAnimationFrame(stepAnim);
  }

  /* ── Canvas Pointer & Keyboard Interaction ───────────────────────────────── */

  function initCanvasInteraction() {
    const canvas = document.getElementById('kin-canvas');

    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wPt = screenToWorld(sx, sy, rect.width, rect.height);
      const res = M.solveAxle(state.config[state.activeAxle], state.trim);

      stopAnimation();
      let mode = 'pan';
      let initVal = 0;

      if (res && res.valid) {
        const wL = res.topology === M.TOPOLOGIES.LIVE_WATTS ? res.wheelCenterL : res.left.wheelCenter;
        const wR = res.topology === M.TOPOLOGIES.LIVE_WATTS ? res.wheelCenterR : res.right.wheelCenter;
        const rad = res.tireM.unloadedRadius * 1.05;
        if (Math.hypot(wPt.y - wL.y, wPt.z - wL.z) < rad) {
          mode = 'leftBump';
          initVal = state.trim.leftBump;
        } else if (Math.hypot(wPt.y - wR.y, wPt.z - wR.z) < rad) {
          mode = 'rightBump';
          initVal = state.trim.rightBump;
        } else if (Math.abs(wPt.y) < 380 && wPt.z > res.minFrameClearance - 40) {
          mode = 'roll';
          initVal = state.trim.bodyRollDeg;
        }
      }

      state.drag = {
        mode,
        startX: sx,
        startY: sy,
        initVal,
        initY: state.view.offsetY,
        initZ: state.view.offsetZ
      };
      canvas.classList.add('is-dragging');
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wPt = screenToWorld(sx, sy, rect.width, rect.height);
      document.getElementById('hud-cursor').textContent =
        `Cursor: Y ${fmtSigned(wPt.y, 0)} · Z ${fmtNum(wPt.z, 0)} mm`;

      if (!state.drag.mode) return;
      const dx = sx - state.drag.startX;
      const dy = sy - state.drag.startY;

      if (state.drag.mode === 'pan') {
        state.view.offsetY = state.drag.initY - dx / state.view.scale;
        state.view.offsetZ = state.drag.initZ + dy / state.view.scale;
        renderStudioOnly();
      } else if (state.drag.mode === 'leftBump') {
        state.trim.leftBump = Math.max(-160, Math.min(160, Math.round(state.drag.initVal - dy / state.view.scale)));
        syncTrimInputs();
        renderStudioOnly();
      } else if (state.drag.mode === 'rightBump') {
        state.trim.rightBump = Math.max(-160, Math.min(160, Math.round(state.drag.initVal - dy / state.view.scale)));
        syncTrimInputs();
        renderStudioOnly();
      } else if (state.drag.mode === 'roll') {
        state.trim.bodyRollDeg = Math.max(-10, Math.min(10, +(state.drag.initVal + dx * 0.04).toFixed(1)));
        syncTrimInputs();
        renderStudioOnly();
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      if (state.drag.mode) {
        state.drag.mode = null;
        canvas.classList.remove('is-dragging');
        if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        renderAll();
      }
    });

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      state.view.scale = Math.max(0.10, Math.min(1.2, state.view.scale * factor));
      renderStudioOnly();
    }, { passive: false });
  }

  /* ── Wire Event Listeners & Init ─────────────────────────────────────────── */

  function init() {
    // Main tabs
    document.querySelectorAll('.main-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        state.activeView = view;
        document.querySelectorAll('.main-tabs .tab-btn').forEach((b) => {
          const on = b.dataset.view === view;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        document.querySelectorAll('main .view').forEach((v) => {
          v.classList.toggle('active', v.id === `view-${view}`);
        });
        if (view !== 'studio') stopAnimation();
        requestAnimationFrame(() => renderAll());
      });
    });

    document.getElementById('btn-axle-front').addEventListener('click', () => setActiveAxle('front'));
    document.getElementById('btn-axle-rear').addEventListener('click', () => setActiveAxle('rear'));
    document.getElementById('btn-animate').addEventListener('click', toggleAnimation);
    document.getElementById('btn-reset-trim').addEventListener('click', resetTrim);
    document.getElementById('btn-export-svg').addEventListener('click', () => {
      const res = M.solveAxle(state.config[state.activeAxle], state.trim);
      exportISO128SVG(res);
    });

    // Topology switch
    document.getElementById('sel-topology').addEventListener('change', (e) => {
      const nextTopo = e.target.value;
      const curAxle = state.config[state.activeAxle];
      if (nextTopo === M.TOPOLOGIES.LIVE_WATTS && curAxle.wattsPivotZ === undefined) {
        Object.assign(curAxle, M.cloneDeep(M.PRESETS.desert_ev_baseline.rear));
      } else if (nextTopo !== M.TOPOLOGIES.LIVE_WATTS && curAxle.ucaLength === undefined) {
        Object.assign(curAxle, M.cloneDeep(M.PRESETS.desert_ev_baseline.front));
      }
      curAxle.topology = nextTopo;
      state.view.autoFit = true;
      buildDynamicSliders();
      syncSweepControls();
      renderAll();
    });

    // Trim sliders
    document.getElementById('in-left-bump').addEventListener('input', (e) => {
      stopAnimation();
      state.trim.leftBump = parseFloat(e.target.value);
      renderStudioOnly();
    });
    document.getElementById('in-body-roll').addEventListener('input', (e) => {
      stopAnimation();
      state.trim.bodyRollDeg = parseFloat(e.target.value);
      renderStudioOnly();
    });
    document.getElementById('in-right-bump').addEventListener('input', (e) => {
      stopAnimation();
      state.trim.rightBump = parseFloat(e.target.value);
      renderStudioOnly();
    });

    // Overlays
    [
      ['ov-rc', 'rc'],
      ['ov-ic', 'ic'],
      ['ov-fvsa', 'fvsa'],
      ['ov-steer', 'steer'],
      ['ov-grid', 'grid']
    ].forEach(([id, key]) => {
      document.getElementById(id).addEventListener('change', (e) => {
        state.overlays[key] = e.target.checked;
        renderStudioOnly();
      });
    });

    // Sweep controls
    document.getElementById('sweep-x').addEventListener('change', (e) => {
      state.sweep.xKey = e.target.value;
      const opts = sweepOptionsForTopology(state.config[state.activeAxle].topology);
      const found = opts.xOpts.find(o => o.key === state.sweep.xKey);
      if (found) {
        state.sweep.min = found.defMin;
        state.sweep.max = found.defMax;
        document.getElementById('sweep-min').value = found.defMin;
        document.getElementById('sweep-max').value = found.defMax;
      }
      drawSweepPlot();
    });
    document.getElementById('sweep-y').addEventListener('change', (e) => {
      state.sweep.yKey = e.target.value;
      drawSweepPlot();
    });
    document.getElementById('sweep-min').addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v)) { state.sweep.min = v; drawSweepPlot(); }
    });
    document.getElementById('sweep-max').addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v)) { state.sweep.max = v; drawSweepPlot(); }
    });
    document.getElementById('btn-export-sweep-csv').addEventListener('click', () => {
      const axle = state.config[state.activeAxle];
      const pts = M.runSweep(axle, state.trim, state.sweep.xKey, state.sweep.yKey, state.sweep.min, state.sweep.max, state.sweep.steps);
      const csv = [`${state.sweep.xKey},${state.sweep.yKey}`, ...pts.map(p => `${p.x.toFixed(3)},${p.y === null ? '' : p.y.toFixed(4)}`)].join('\n');
      downloadText(`sweep-${state.config.id}-${state.activeAxle}.csv`, csv, 'text/csv');
    });

    // EV Packaging controls
    document.getElementById('in-pack03-shift').addEventListener('input', (e) => {
      state.config.vehicle.pack03ShiftFwdMm = parseFloat(e.target.value);
      renderAll();
    });
    document.getElementById('in-lat-g').addEventListener('input', (e) => {
      state.config.vehicle.refLatAccelG = parseFloat(e.target.value);
      renderAll();
    });

    // Fusion CAD Bridge I/O
    document.getElementById('btn-export-fusion-csv').addEventListener('click', () => {
      const snap = solveAll();
      const rows = M.buildFusionHardpointRows(state.config, snap.frontStatic, snap.rearStatic);
      downloadText(`fusion-hardpoints-${state.config.id}.csv`, M.exportFusionCSV(rows), 'text/csv');
    });
    document.getElementById('btn-export-json').addEventListener('click', () => {
      const txt = document.getElementById('json-textarea').value;
      downloadText(`suspension-setup-${state.config.id}.json`, txt, 'application/json');
    });
    document.getElementById('btn-import-json').addEventListener('click', () => {
      const status = document.getElementById('json-status');
      try {
        const parsed = JSON.parse(document.getElementById('json-textarea').value);
        if (!parsed.front || !parsed.rear) throw new Error('JSON must contain front and rear axle objects.');
        state.config.front = Object.assign(state.config.front, parsed.front);
        state.config.rear = Object.assign(state.config.rear, parsed.rear);
        if (parsed.vehicle && typeof parsed.vehicle.pack03ShiftFwdMm === 'number') {
          state.config.vehicle.pack03ShiftFwdMm = parsed.vehicle.pack03ShiftFwdMm;
        }
        status.textContent = 'Loaded custom setup JSON successfully.';
        state.view.autoFit = true;
        buildDynamicSliders();
        syncSweepControls();
        renderAll();
      } catch (err) {
        status.textContent = `Import failed: ${err.message}`;
      }
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      if (e.code === 'Space' && state.activeView === 'studio') {
        e.preventDefault();
        toggleAnimation();
      } else if (e.key === 'r' || e.key === 'R') {
        resetTrim();
      } else if (e.key === '0') {
        state.view.autoFit = true;
        renderStudioOnly();
      }
    });

    // Pause animation when tab hidden (engineering-viz §4)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.anim.running) stopAnimation();
    });

    window.addEventListener('resize', () => {
      state.view.autoFit = true;
      renderAll();
    });

    initCanvasInteraction();
    buildPresetButtons();
    buildStudyButtons();
    buildDynamicSliders();
    syncSweepControls();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
