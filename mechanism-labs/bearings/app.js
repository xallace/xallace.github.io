/* Bearing Lab · UI, interactive controls, ISO 128 schematics, animation & plots.
   All canvas colours are read from frozen CSS tokens; canvas fonts use Iosevka Charon Mono. */
(function () {
  'use strict';

  const M = window.BearingModel;
  const B3D = window.Bearing3D || null;
  const $ = id => document.getElementById(id);
  const MONO = '"Iosevka Charon Mono", ui-monospace, monospace';
  const SUB = '"Iosevka Charon", ui-monospace, monospace';
  const REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- formatting helpers (real minus sign) ---------- */
  function fmt(v, dp = 2) {
    if (!Number.isFinite(v)) return '∞';
    const fixed = Math.abs(v) < Math.pow(10, -(dp + 1)) ? (0).toFixed(dp) : v.toFixed(dp);
    return fixed.replace('-', '−');
  }
  function fmtInt(v) {
    if (!Number.isFinite(v)) return '∞';
    return Math.round(v).toLocaleString('en-US').replace('-', '−');
  }
  function fmtLifeHours(h) {
    if (!Number.isFinite(h)) return '∞';
    if (h >= 1e6) return (h / 1e6).toFixed(2) + ' M h';
    if (h >= 1000) return Math.round(h).toLocaleString('en-US') + ' h';
    return h.toFixed(0) + ' h';
  }

  /* ---------- CSS token palette for canvas ---------- */
  function palette() {
    const cs = getComputedStyle(document.documentElement);
    const get = k => cs.getPropertyValue(k).trim();
    return {
      paper: get('--draw-paper'),
      grid: get('--draw-grid'),
      ink: get('--draw-ink'),
      soft: get('--draw-ink-soft'),
      dim: get('--draw-dim'),
      fill: get('--draw-part-fill'),
      accent: get('--accent'),
      accentSoft: get('--accent-soft'),
      accentLine: get('--accent-line'),
      ok: get('--st-ok'),
      fail: get('--st-fail'),
      warn: get('--st-warn'),
      info: get('--st-info'),
      okBg: get('--ok-bg'),
      failBg: get('--fail-bg'),
      warnBg: get('--warn-bg'),
      infoBg: get('--info-bg')
    };
  }

  /* ---------- Canvas setup & common primitives ---------- */
  function prepCanvas(id) {
    const cv = $(id);
    if (!cv || !cv.offsetParent) return null;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (w < 10 || h < 10) return null;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const C = palette();
    g.fillStyle = C.paper;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = C.grid;
    g.lineWidth = 1;
    for (let x = 0.5; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0.5; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    return { g, w, h, C };
  }

  function labelOnPatch(g, text, x, y, color, C, align = 'center', font = `600 11px ${MONO}`, padX = 5, padY = 3) {
    g.save();
    g.font = font;
    g.textAlign = align;
    g.textBaseline = 'middle';
    const tw = g.measureText(text).width;
    const h = 15;
    let rx = x - tw / 2 - padX;
    if (align === 'left') rx = x - padX;
    else if (align === 'right') rx = x - tw - padX;
    g.fillStyle = C.paper;
    g.fillRect(rx, y - h / 2 - padY + 1, tw + padX * 2, h + padY * 2 - 2);
    g.fillStyle = color;
    g.fillText(text, x, y);
    g.restore();
  }

  function drawArrow(g, x1, y1, x2, y2, color, lw = 1.8, head = 8) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return;
    const ux = dx / len, uy = dy / len;
    g.save();
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2 - ux * head * 0.65, y2 - uy * head * 0.65);
    g.stroke();
    g.beginPath();
    g.moveTo(x2, y2);
    g.lineTo(x2 - ux * head - uy * head * 0.42, y2 - uy * head + ux * head * 0.42);
    g.lineTo(x2 - ux * head + uy * head * 0.42, y2 - uy * head - ux * head * 0.42);
    g.closePath();
    g.fill();
    g.restore();
  }

  function drawDoubleArrow(g, x1, y1, x2, y2, color, lw = 1.8, head = 7) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 4) return;
    const ux = dx / len, uy = dy / len;
    g.save();
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(x1 + ux * head * 0.6, y1 + uy * head * 0.6);
    g.lineTo(x2 - ux * head * 0.6, y2 - uy * head * 0.6);
    g.stroke();
    for (const [tx, ty, sx, sy] of [[x2, y2, ux, uy], [x1, y1, -ux, -uy]]) {
      g.beginPath();
      g.moveTo(tx, ty);
      g.lineTo(tx - sx * head - sy * head * 0.42, ty - sy * head + sx * head * 0.42);
      g.lineTo(tx - sx * head + sy * head * 0.42, ty - sy * head - sx * head * 0.42);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  function hatchPath(g, pathFn, angleDeg, spacing, C, outlineWidth = 1.8) {
    g.save();
    g.beginPath();
    pathFn(g);
    g.fillStyle = C.fill;
    g.fill();
    g.clip();
    const rad = angleDeg * Math.PI / 180;
    const cx = 400, cy = 220;
    const span = 1200;
    g.translate(cx, cy);
    g.rotate(rad);
    g.strokeStyle = C.dim;
    g.lineWidth = 0.85;
    g.beginPath();
    for (let x = -span; x <= span; x += spacing) {
      g.moveTo(x, -span);
      g.lineTo(x, span);
    }
    g.stroke();
    g.restore();

    g.save();
    g.beginPath();
    pathFn(g);
    g.strokeStyle = C.ink;
    g.lineWidth = outlineWidth;
    g.lineJoin = 'round';
    g.stroke();
    g.restore();
  }

  function drawCenterline(g, x1, y1, x2, y2, C) {
    g.save();
    g.strokeStyle = C.dim;
    g.lineWidth = 1.1;
    g.setLineDash([14, 4, 2, 4]);
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
    g.setLineDash([]);
    g.restore();
  }

  function setVerdictCell(id, statusClass, value, sub) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('pass', 'fail', 'warn', 'info');
    el.classList.add(statusClass);
    el.querySelector('.v-value').textContent = value;
    el.querySelector('.v-sub').textContent = sub;
  }

  /* ==========================================================================
     STATE & TABS
     ========================================================================== */
  let activeView = 'types';

  const HOME_3D = B3D ? B3D.HOME_POSE : { yaw: -0.68, pitch: 0.28, zoom: 1.0 };

  const typeState = {
    selectedId: 'deep-groove',
    axialPct: 20,
    misalign: false,
    viewMode: '3d',
    cutaway: true,
    explode: false,
    separate: 0,
    playing: !REDUCED_MOTION,
    travel: 0,
    tiltDeg: 0,
    yaw: HOME_3D.yaw,
    pitch: HOME_3D.pitch,
    zoom: HOME_3D.zoom
  };

  let renderer3d = null;

  const KIN_PRESETS = [
    { n: 1200, d: 10, Dpw: 50, Z: 9, alphaDeg: 0, outerTurns: false },
    { n: 1800, d: 10, Dpw: 58, Z: 11, alphaDeg: 30, outerTurns: false },
    { n: 1200, d: 11, Dpw: 42, Z: 14, alphaDeg: 0, outerTurns: false }
  ];
  const kinState = Object.assign({ playing: !REDUCED_MOTION, thetaI: 0, thetaO: 0, thetaC: 0, thetaBWorld: 0 }, KIN_PRESETS[0]);

  const LIFE_PRESETS = [
    { type: 'ball', C: 35, Fr: 3.5, Fa: 1.0, X: 0.56, Y: 1.45, n: 1500, Lreq: 10000 },
    { type: 'ball', C: 35, Fr: 3.5, Fa: 0.0, X: 1.00, Y: 0.00, n: 1500, Lreq: 10000 },
    { type: 'roller', C: 85, Fr: 10.0, Fa: 0.0, X: 1.00, Y: 0.00, n: 1000, Lreq: 20000 },
    { type: 'ball', C: 25, Fr: 5.5, Fa: 2.0, X: 0.56, Y: 1.45, n: 1800, Lreq: 15000 }
  ];
  const lifeState = Object.assign({}, LIFE_PRESETS[0]);

  const CT_PRESETS = [
    { F: 1500, R: 6, L: 12, E1GPa: 210, nu1: 0.30, E2GPa: 210, nu2: 0.30, pAllow: 4000 },
    { F: 1500, R: 6, L: 12, E1GPa: 310, nu1: 0.26, E2GPa: 210, nu2: 0.30, pAllow: 4000 },
    { F: 400, R: 6, L: 12, E1GPa: 210, nu1: 0.30, E2GPa: 210, nu2: 0.30, pAllow: 4000 }
  ];
  const ctState = Object.assign({}, CT_PRESETS[0]);

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeView = btn.dataset.view;
      document.querySelectorAll('.tab-btn').forEach(b => {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
      });
      document.querySelectorAll('.view').forEach(v => {
        v.classList.toggle('active', v.id === 'view-' + activeView);
      });
      redrawActive();
      ensureAnimLoop();
    });
  });

  /* ==========================================================================
     TAB 1 · BEARING TYPES (INTERACTIVE WEBGL 3D + 9 ISO 128 HALF-SECTIONS)
     ========================================================================== */
  function init3DStage() {
    const cv3d = $('fig-types-3d');
    if (!cv3d || !B3D) {
      renderer3d = null;
      typeState.viewMode = '2d';
      typeState.playing = false;
      return;
    }
    try {
      renderer3d = B3D.createRenderer(cv3d);
    } catch (_err) {
      renderer3d = null;
      typeState.viewMode = '2d';
      typeState.playing = false;
    }
  }

  function renderTypes3D() {
    if (!renderer3d || typeState.viewMode !== '3d' || activeView !== 'types') return;
    if (renderer3d.isLost()) return;
    renderer3d.render({
      id: typeState.selectedId,
      cut: typeState.cutaway,
      separate: typeState.separate,
      tiltDeg: typeState.tiltDeg,
      travel: typeState.travel,
      yaw: typeState.yaw,
      pitch: typeState.pitch,
      zoom: typeState.zoom
    });
  }

  function syncTypeStageControls(selected) {
    const in3d = typeState.viewMode === '3d' && !!renderer3d;
    const cv3d = $('fig-types-3d');
    const cv2d = $('fig-types');
    cv3d.classList.toggle('hidden', !in3d);
    cv2d.classList.toggle('hidden', in3d);
    $('type-orbit-bar').classList.toggle('hidden', !in3d);
    $('type-3d-legend').classList.toggle('hidden', !in3d);

    const btn3d = $('btn-type-3d');
    const btn2d = $('btn-type-2d');
    btn3d.disabled = !renderer3d;
    btn3d.classList.toggle('active', in3d);
    btn3d.setAttribute('aria-pressed', String(in3d));
    btn2d.classList.toggle('active', !in3d);
    btn2d.setAttribute('aria-pressed', String(!in3d));

    const btnCut = $('btn-type-cut');
    const btnExp = $('btn-type-explode');
    const btnPlay = $('btn-type-play');
    btnCut.classList.toggle('hidden', !in3d);
    btnExp.classList.toggle('hidden', !in3d);
    btnPlay.classList.toggle('hidden', !in3d);

    btnCut.classList.toggle('active', typeState.cutaway);
    btnCut.setAttribute('aria-pressed', String(typeState.cutaway));
    btnExp.classList.toggle('active', typeState.explode);
    btnExp.setAttribute('aria-pressed', String(typeState.explode));
    btnPlay.textContent = typeState.playing ? 'Pause' : 'Play';
    btnPlay.setAttribute('aria-pressed', String(typeState.playing));

    const modeSuffix = in3d ? '3D VIEW' : 'HALF-SECTION';
    $('fig-type-title').textContent = `FIG. 1 · ${selected.no}. ${selected.name.toUpperCase()} — ${modeSuffix}`;

    if (in3d) {
      $('o-type-stage-hint').textContent = 'Drag to orbit · Scroll to zoom · Double-click to reset · Switch 3D / 2D Section, Cutaway, or Explode above';
      const isThrust = B3D && B3D.isThrust(selected.id);
      const isBall = B3D && B3D.isBall(selected.id);
      $('leg-outer').textContent = isThrust ? 'Housing washer' : 'Outer race';
      $('leg-inner').textContent = isThrust ? 'Shaft washer' : 'Inner race';
      $('leg-elem').textContent = isBall ? 'Balls' : 'Rollers';
      cv3d.setAttribute('aria-label', `Interactive 3D ${selected.name} bearing. Drag to orbit, scroll to zoom, double-click to reset.`);
    } else if (!renderer3d) {
      $('o-type-stage-hint').textContent = 'ISO 128 half-section · hatched rings, unhatched rolling element · WebGL unavailable';
    } else {
      $('o-type-stage-hint').textContent = 'ISO 128 half-section · hatched rings, unhatched rolling element · switch to 3D above';
    }

    // Self-aligning tilt slider (shown only for self-aligning bearings)
    const canTilt = B3D && B3D.isSelfAligning(selected.id);
    const tiltWrap = $('type-tilt-wrap');
    tiltWrap.classList.toggle('hidden', !canTilt);
    if (canTilt) {
      $('in-tilt').value = String(typeState.tiltDeg);
      $('o-tilt').textContent = fmt(typeState.tiltDeg, 2) + '°';
    }
  }

  function selectBearingType(id) {
    if (typeState.selectedId !== id) {
      typeState.selectedId = id;
      const canTilt = B3D && B3D.isSelfAligning(id);
      if (canTilt && typeState.misalign && Math.abs(typeState.tiltDeg) < 0.1) {
        typeState.tiltDeg = 3.0;
      } else if (!canTilt) {
        typeState.tiltDeg = 0;
      }
    }
    updateTypesUI();
    ensureAnimLoop();
  }

  function updateTypesUI() {
    const evals = M.evaluateTypes(typeState.axialPct / 100, typeState.misalign);
    const selected = evals.find(b => b.id === typeState.selectedId) || evals[0];

    const radPct = 100 - typeState.axialPct;
    $('o-mix').textContent = `${radPct}% Fr · ${typeState.axialPct}% Fa`;
    const recCount = evals.filter(e => e.status === 'Recommended').length;
    $('o-mix-note').textContent = `${recCount} type(s) Recommended for ${radPct}% radial / ${typeState.axialPct}% axial` +
      (typeState.misalign ? ' with misalignment.' : '.');

    // Verdict strip
    const fitClass = selected.status === 'Recommended' ? 'pass' : (selected.status === 'Possible' ? 'warn' : 'fail');
    setVerdictCell('v-type-fit', fitClass, selected.status.toUpperCase(),
      selected.reason || `${selected.name} at ${radPct}% Fr / ${typeState.axialPct}% Fa`);
    setVerdictCell('v-type-contact', 'info', selected.contact.toUpperCase(), selected.contactAngleLabel);
    const misClass = selected.misalignment === 'High' ? 'pass' : (selected.misalignment === 'Low' ? 'info' : 'warn');
    setVerdictCell('v-type-misalign', misClass, selected.misalignment.toUpperCase(),
      `Radial: ${selected.radial} · Axial: ${selected.axial}`);

    $('o-type-summary').textContent = selected.summary;

    // Advice stack
    const advice = [];
    if (selected.axialDir === 'one-way') {
      advice.push({ cls: 'note', title: 'Axial arrangement:', text: 'Single bearing carries thrust in one direction only. Mount in matched back-to-back (O) or face-to-face (X) pairs for reversing axial loads.' });
    } else if (selected.axialDir === 'none') {
      advice.push({ cls: 'warn', title: 'Non-locating role:', text: 'Carries radial load only — ideal as the floating end of a shaft that expands thermally.' });
    } else {
      advice.push({ cls: 'ok', title: 'Locating capability:', text: 'Accepts axial loads in both directions, suitable as a locating bearing when thrust is within rating.' });
    }
    if (selected.status === 'Unsuitable') {
      const recNames = evals.filter(e => e.status === 'Recommended').map(e => e.shortName).slice(0, 3).join(', ');
      advice.push({ cls: 'error', title: 'Load-mix mismatch:', text: `${selected.reason}. Consider: ${recNames || 'another family'}.` });
    }
    $('type-advice').innerHTML = advice.map(a =>
      `<div class="issue-item ${a.cls}"><strong>${a.title}</strong> ${a.text}</div>`).join('');

    // Selector grid
    const grid = $('type-grid');
    grid.innerHTML = evals.map(b => {
      const cls = b.status === 'Recommended' ? 'rec' : (b.status === 'Possible' ? 'pos' : 'uns');
      const tagCls = b.status === 'Recommended' ? 'ok' : (b.status === 'Possible' ? 'warn' : 'dim');
      const tagText = b.status === 'Recommended' ? 'Rec.' : (b.status === 'Possible' ? 'Poss.' : 'No');
      return `<button type="button" class="type-btn ${cls}${b.id === selected.id ? ' active' : ''}" data-tid="${b.id}">
        <span class="type-btn-top"><span class="type-btn-num">${b.no}</span><span class="type-btn-tag ${tagCls}">${tagText}</span></span>
        <span>${b.shortName}</span>
      </button>`;
    }).join('');
    grid.querySelectorAll('.type-btn').forEach(btn => {
      btn.addEventListener('click', () => selectBearingType(btn.dataset.tid));
    });

    // Comparison table
    const tbody = $('tbl-types').querySelector('tbody');
    tbody.innerHTML = evals.map(b => {
      const chipCls = b.status === 'Recommended' ? 'ok' : (b.status === 'Possible' ? 'warn' : 'fail');
      return `<tr data-tid="${b.id}" class="${b.id === selected.id ? 'active-row' : ''}">
        <th>${b.no}. ${b.name}</th>
        <td><span class="chip ${chipCls}">${b.status}</span></td>
        <td>${b.contact}</td>
        <td>${b.radial}</td>
        <td>${b.axial}</td>
        <td>${b.misalignment}</td>
        <td>${b.speed}</td>
      </tr>`;
    }).join('');
    tbody.querySelectorAll('tr').forEach(tr => {
      tr.addEventListener('click', () => selectBearingType(tr.dataset.tid));
    });

    syncTypeStageControls(selected);
    if (typeState.viewMode === '3d' && renderer3d) {
      renderTypes3D();
    } else {
      drawBearingSection(selected);
    }
  }

  /* ---------- Parametric ISO 128 half-section renderer (all 9 types) ---------- */
  function drawBearingSection(b) {
    const env = prepCanvas('fig-types');
    if (!env) return;
    const { g, w, h, C } = env;

    const compact = w < 460;
    const cx = w * 0.50;
    const axisY = h * 0.72;
    const S = Math.min(w * 0.34, h * 0.56);
    const yOf = dy => axisY - dy;

    // 1. Shaft centre line (ISO 128 dash-dot)
    const shaftHalfLen = Math.min(w * 0.42, S * 1.45);
    drawCenterline(g, cx - shaftHalfLen - 16, axisY, cx + shaftHalfLen + 16, axisY, C);
    labelOnPatch(g, 'SHAFT AXIS', cx - shaftHalfLen + 36, axisY + 14, C.dim, C, 'left', `500 10px ${MONO}`);

    // 2. Helper to draw shaft below inner ring (upper half only, between bore and axis)
    function drawShaft(rBore) {
      g.save();
      g.fillStyle = C.fill;
      g.strokeStyle = C.soft;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(cx - shaftHalfLen, axisY);
      g.lineTo(cx - shaftHalfLen, yOf(rBore));
      g.lineTo(cx + shaftHalfLen, yOf(rBore));
      g.lineTo(cx + shaftHalfLen, axisY);
      g.stroke();
      // Subtle break ticks on shaft ends
      for (const side of [-1, 1]) {
        const sx = cx + side * shaftHalfLen;
        g.beginPath();
        g.moveTo(sx, axisY);
        g.bezierCurveTo(sx - side * 5, yOf(rBore * 0.35), sx + side * 5, yOf(rBore * 0.65), sx, yOf(rBore));
        g.stroke();
      }
      g.restore();
    }

    // 3. Draw radial / axial / misalignment load arrows cleanly
    function drawLoadIndicators(opts) {
      const topY = yOf(opts.rOuter);
      // Radial load arrow (from top downward onto outer ring)
      if (opts.radial) {
        const ax = cx + (opts.radialDx || 0);
        const yStart = Math.max(18, topY - (compact ? 40 : 52));
        const yEnd = topY - 4;
        drawArrow(g, ax, yStart, ax, yEnd, C.accent, 2.2, 9);
        labelOnPatch(g, opts.radialLabel || 'Fr (radial)', ax + 10, (yStart + yEnd) / 2, C.accent, C, 'left', `600 11px ${MONO}`);
      } else {
        labelOnPatch(g, 'Fr = 0 (no radial load)', cx, Math.max(22, topY - 26), C.warn, C, 'center', `600 10px ${MONO}`);
      }

      // Axial load arrow(s) on shaft side
      const axY = axisY + (compact ? 30 : 34);
      const axHalf = Math.min(w * 0.24, S * 0.65);
      if (opts.axial === 'two-way') {
        drawDoubleArrow(g, cx - axHalf, axY, cx + axHalf, axY, C.info, 2.0, 8);
        labelOnPatch(g, 'Fa (two-way axial)', cx, axY + 16, C.info, C, 'center', `600 11px ${MONO}`);
      } else if (opts.axial === 'one-way-right') {
        drawArrow(g, cx - axHalf * 0.85, axY, cx + axHalf * 0.85, axY, C.info, 2.2, 9);
        labelOnPatch(g, 'Fa (one-way axial →)', cx, axY + 16, C.info, C, 'center', `600 11px ${MONO}`);
      } else {
        g.save();
        g.strokeStyle = C.dim;
        g.setLineDash([5, 4]);
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(cx - axHalf * 0.7, axY);
        g.lineTo(cx + axHalf * 0.7, axY);
        g.stroke();
        g.setLineDash([]);
        g.restore();
        labelOnPatch(g, opts.axialNoneLabel || 'Axial: free / none', cx, axY + 16, C.dim, C, 'center', `600 10px ${MONO}`);
      }

      // Misalignment swivel indicator
      if (opts.misalign) {
        const mx = cx - S * 0.82;
        const my = yOf(opts.rOuter * 0.78);
        const rArc = 26;
        g.save();
        g.strokeStyle = C.ok;
        g.lineWidth = 1.7;
        g.beginPath();
        g.arc(mx, my + rArc, rArc, -Math.PI * 0.72, -Math.PI * 0.28);
        g.stroke();
        // Tiny arrowheads on swivel arc
        drawArrow(g, mx - 13, my + 6, mx - 18, my + 10, C.ok, 1.5, 6);
        drawArrow(g, mx + 13, my + 6, mx + 18, my + 10, C.ok, 1.5, 6);
        g.restore();
        labelOnPatch(g, 'Δφ self-aligning', mx, my - 10, C.ok, C, 'center', `600 10px ${MONO}`);
      }
    }

    // 4. Rolling element stroke helper (unhatched per ISO 128)
    function drawBall(x, y, r) {
      g.save();
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fillStyle = C.paper;
      g.fill();
      g.strokeStyle = C.ink;
      g.lineWidth = 2.0;
      g.stroke();
      // Subtle inner highlight arc
      g.beginPath();
      g.arc(x, y, r * 0.65, -Math.PI * 0.85, -Math.PI * 0.35);
      g.strokeStyle = C.dim;
      g.lineWidth = 1;
      g.stroke();
      g.restore();
    }

    function drawCageRing(x, y, rw, rh) {
      g.save();
      g.strokeStyle = C.soft;
      g.lineWidth = 1.25;
      g.setLineDash([4, 3]);
      g.strokeRect(x - rw / 2, y - rh / 2, rw, rh);
      g.setLineDash([]);
      g.restore();
    }

    // 5. Type-specific half-sections
    if (b.id === 'deep-groove') {
      const rBore = 0.26 * S, rOuter = 0.90 * S, hw = 0.34 * S;
      const rMid = (rBore + rOuter) * 0.5;
      const rb = 0.165 * S;
      const rg = rb * 1.06;
      const shoulderO = rMid + rb * 0.52;
      const shoulderI = rMid - rb * 0.52;
      const gx = Math.sqrt(Math.max(0.01, rg * rg - Math.pow(shoulderO - rMid, 2)));
      drawShaft(rBore);

      // Outer ring (45 deg hatch)
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(shoulderO));
        ctx.lineTo(cx + gx, yOf(shoulderO));
        const a1 = Math.atan2(-(shoulderO - rMid), gx);
        const a2 = Math.atan2(-(shoulderO - rMid), -gx);
        ctx.arc(cx, yOf(rMid), rg, a1, a2, true);
        ctx.lineTo(cx - hw, yOf(shoulderO));
        ctx.closePath();
      }, 45, 7, C);

      // Inner ring (135 deg hatch)
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rBore));
        ctx.lineTo(cx + hw, yOf(rBore));
        ctx.lineTo(cx + hw, yOf(shoulderI));
        ctx.lineTo(cx + gx, yOf(shoulderI));
        const a1 = Math.atan2(-(shoulderI - rMid), gx);
        const a2 = Math.atan2(-(shoulderI - rMid), -gx);
        ctx.arc(cx, yOf(rMid), rg, a1, a2, false);
        ctx.lineTo(cx - hw, yOf(shoulderI));
        ctx.closePath();
      }, 135, 7, C);

      drawCageRing(cx, yOf(rMid), hw * 1.55, rb * 0.52);
      drawBall(cx, yOf(rMid), rb);

      // Contact line (vertical, alpha = 0)
      g.save();
      g.strokeStyle = C.accent;
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(cx, yOf(rMid - rb - 10));
      g.lineTo(cx, yOf(rMid + rb + 10));
      g.stroke();
      g.restore();
      labelOnPatch(g, 'α = 0°', cx + hw + 14, yOf(rMid), C.accent, C, 'left', `600 11px ${MONO}`);

      drawLoadIndicators({ rOuter, radial: true, axial: 'two-way', misalign: false });

    } else if (b.id === 'angular-contact') {
      const rBore = 0.26 * S, rOuter = 0.90 * S, hw = 0.36 * S;
      const rMid = (rBore + rOuter) * 0.5;
      const rb = 0.165 * S;
      const rg = rb * 1.05;
      const alpha = 30 * Math.PI / 180;
      drawShaft(rBore);

      // Outer ring: high shoulder on RIGHT, low counterbore on LEFT
      const oHi = rMid + rb * 0.44;
      const oLo = rMid + rb * 0.88;
      const gxR = Math.sqrt(Math.max(1, rg * rg - Math.pow(oHi - rMid, 2)));
      const gxL = Math.sqrt(Math.max(1, rg * rg - Math.pow(oLo - rMid, 2)));
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(oHi));
        ctx.lineTo(cx + gxR, yOf(oHi));
        const aR = Math.atan2(-(oHi - rMid), gxR);
        const aL = Math.atan2(-(oLo - rMid), -gxL);
        ctx.arc(cx, yOf(rMid), rg, aR, aL, true);
        ctx.lineTo(cx - hw, yOf(oLo));
        ctx.closePath();
      }, 45, 7, C);

      // Inner ring: high shoulder on LEFT, low shoulder on RIGHT
      const iHi = rMid - rb * 0.44;
      const iLo = rMid - rb * 0.88;
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rBore));
        ctx.lineTo(cx + hw, yOf(rBore));
        ctx.lineTo(cx + hw, yOf(iLo));
        ctx.lineTo(cx + gxL, yOf(iLo));
        const aR = Math.atan2(-(iLo - rMid), gxL);
        const aL = Math.atan2(-(iHi - rMid), -gxR);
        ctx.arc(cx, yOf(rMid), rg, aR, aL, false);
        ctx.lineTo(cx - hw, yOf(iHi));
        ctx.closePath();
      }, 135, 7, C);

      drawCageRing(cx, yOf(rMid), hw * 1.5, rb * 0.46);
      drawBall(cx, yOf(rMid), rb);

      // Contact line inclined at alpha = 30 deg from radial (bottom-left to top-right)
      const ext = rb + 18;
      const dxC = ext * Math.sin(alpha);
      const dyC = ext * Math.cos(alpha);
      g.save();
      g.strokeStyle = C.accent;
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(cx - dxC, yOf(rMid - dyC));
      g.lineTo(cx + dxC, yOf(rMid + dyC));
      g.stroke();
      // Dashed radial reference & angle arc
      g.strokeStyle = C.dim;
      g.setLineDash([4, 3]);
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(cx, yOf(rMid));
      g.lineTo(cx, yOf(rMid + ext + 4));
      g.stroke();
      g.setLineDash([]);
      g.strokeStyle = C.accent;
      g.lineWidth = 1.3;
      g.beginPath();
      g.arc(cx, yOf(rMid), rb + 11, -Math.PI / 2, -Math.PI / 2 + alpha);
      g.stroke();
      g.restore();
      labelOnPatch(g, 'α = 30°', cx + hw + 14, yOf(rMid + 12), C.accent, C, 'left', `600 11px ${MONO}`);

      drawLoadIndicators({ rOuter, radial: true, axial: 'one-way-right', misalign: false });

    } else if (b.id === 'self-aligning-ball') {
      const rBore = 0.26 * S, rOuter = 0.90 * S, hw = 0.42 * S;
      const rSph = 0.77 * S; // spherical outer raceway radius centered on shaft axis (cx, axisY)
      const rb = 0.115 * S;
      const rowAngle = 14 * Math.PI / 180;
      const rBallCtr = rSph - rb;
      drawShaft(rBore);

      // Outer ring with continuous spherical inner raceway centered at (cx, axisY)
      const aL = -Math.PI / 2 - Math.asin(Math.min(0.95, hw / rSph));
      const aR = -Math.PI / 2 + Math.asin(Math.min(0.95, hw / rSph));
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(rOuter));
        ctx.lineTo(cx + hw, axisY + rSph * Math.sin(aR));
        ctx.arc(cx, axisY, rSph, aR, aL, true);
        ctx.closePath();
      }, 45, 7, C);

      // Inner ring with two raceway grooves
      const rInnerTop = rBallCtr * Math.cos(rowAngle) - rb * 0.55;
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rBore));
        ctx.lineTo(cx + hw, yOf(rBore));
        ctx.lineTo(cx + hw, yOf(rInnerTop));
        // Right groove
        const bxR = cx + rBallCtr * Math.sin(rowAngle);
        const byR = axisY - rBallCtr * Math.cos(rowAngle);
        const bxL = cx - rBallCtr * Math.sin(rowAngle);
        const byL = byR;
        ctx.lineTo(bxR + rb * 0.82, yOf(rInnerTop));
        ctx.arc(bxR, byR, rb * 1.04, 0.32, Math.PI - 0.32, false);
        ctx.lineTo(bxL + rb * 0.82, yOf(rInnerTop));
        ctx.arc(bxL, byL, rb * 1.04, 0.32, Math.PI - 0.32, false);
        ctx.lineTo(cx - hw, yOf(rInnerTop));
        ctx.closePath();
      }, 135, 7, C);

      // Two rows of balls & converging contact lines to spherical centre on shaft axis
      for (const sgn of [-1, 1]) {
        const bx = cx + sgn * rBallCtr * Math.sin(rowAngle);
        const by = axisY - rBallCtr * Math.cos(rowAngle);
        drawBall(bx, by, rb);
        g.save();
        g.strokeStyle = C.accent;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(cx + sgn * rSph * 1.03 * Math.sin(rowAngle), axisY - rSph * 1.03 * Math.cos(rowAngle));
        g.lineTo(cx + sgn * (rBallCtr - rb * 1.3) * Math.sin(rowAngle), axisY - (rBallCtr - rb * 1.3) * Math.cos(rowAngle));
        g.stroke();
        // Dashed radius back to spherical centre O on shaft axis
        g.strokeStyle = C.dim;
        g.setLineDash([4, 3]);
        g.lineWidth = 1.0;
        g.beginPath();
        g.moveTo(cx, axisY);
        g.lineTo(bx, by);
        g.stroke();
        g.setLineDash([]);
        g.restore();
      }
      labelOnPatch(g, 'Spherical race', cx + hw + 12, yOf(rSph * 0.96), C.accent, C, 'left', `600 10px ${MONO}`);
      labelOnPatch(g, 'O', cx + 10, axisY - 10, C.accent, C, 'left', `600 10px ${MONO}`);

      drawLoadIndicators({ rOuter, radial: true, axial: 'two-way', misalign: true });

    } else if (b.id === 'cylindrical-roller') {
      const rBore = 0.26 * S, rOuter = 0.90 * S, hw = 0.40 * S;
      const rRaceO = 0.74 * S, rRaceI = 0.44 * S;
      const rw = 0.46 * S, rh = rRaceO - rRaceI;
      const ribH = 0.085 * S;
      const gap = 0.015 * S;
      drawShaft(rBore);

      // Outer ring with integral side flanges (NU design)
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(rRaceO - ribH));
        ctx.lineTo(cx + rw / 2 + gap, yOf(rRaceO - ribH));
        ctx.lineTo(cx + rw / 2 + gap, yOf(rRaceO));
        ctx.lineTo(cx - rw / 2 - gap, yOf(rRaceO));
        ctx.lineTo(cx - rw / 2 - gap, yOf(rRaceO - ribH));
        ctx.lineTo(cx - hw, yOf(rRaceO - ribH));
        ctx.closePath();
      }, 45, 7, C);

      // Inner ring: straight cylindrical raceway (flangeless NU → axial float)
      hatchPath(g, ctx => {
        ctx.rect(cx - hw, yOf(rRaceI), hw * 2, rRaceI - rBore);
      }, 135, 7, C);

      // Cylindrical roller (unhatched, chamfered corners)
      const ch = 4;
      const x0 = cx - rw / 2, x1 = cx + rw / 2, yTop = yOf(rRaceO), yBot = yOf(rRaceI);
      g.save();
      g.beginPath();
      g.moveTo(x0 + ch, yTop); g.lineTo(x1 - ch, yTop); g.lineTo(x1, yTop + ch);
      g.lineTo(x1, yBot - ch); g.lineTo(x1 - ch, yBot); g.lineTo(x0 + ch, yBot);
      g.lineTo(x0, yBot - ch); g.lineTo(x0, yTop + ch); g.closePath();
      g.fillStyle = C.paper; g.fill();
      g.strokeStyle = C.ink; g.lineWidth = 2.0; g.stroke();
      g.restore();

      // Line contact indicators (highlighted along full roller length)
      g.save();
      g.strokeStyle = C.accent;
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(x0 + ch, yTop); g.lineTo(x1 - ch, yTop);
      g.moveTo(x0 + ch, yBot); g.lineTo(x1 - ch, yBot);
      g.stroke();
      g.restore();
      labelOnPatch(g, 'Line contact (α = 0°)', cx + hw + 12, yOf((rRaceO + rRaceI) * 0.5), C.accent, C, 'left', `600 10px ${MONO}`);

      drawLoadIndicators({ rOuter, radial: true, axial: 'none', axialNoneLabel: 'Axial: free float (NU)', misalign: false });

    } else if (b.id === 'needle-roller') {
      const rBore = 0.34 * S, rOuter = 0.60 * S, hw = 0.62 * S;
      const rRaceO = 0.50 * S, rRaceI = rBore; // needles run directly on hardened shaft
      const rw = 0.96 * S;
      const ribH = 0.065 * S;
      const gap = 0.015 * S;
      drawShaft(rBore);

      // Drawn-cup outer shell with inward retaining lips
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(rRaceO - ribH));
        ctx.lineTo(cx + rw / 2 + gap, yOf(rRaceO - ribH));
        ctx.lineTo(cx + rw / 2 + gap, yOf(rRaceO));
        ctx.lineTo(cx - rw / 2 - gap, yOf(rRaceO));
        ctx.lineTo(cx - rw / 2 - gap, yOf(rRaceO - ribH));
        ctx.lineTo(cx - hw, yOf(rRaceO - ribH));
        ctx.closePath();
      }, 45, 6, C);

      // Long thin needle roller with rounded ends
      const x0 = cx - rw / 2, x1 = cx + rw / 2, yTop = yOf(rRaceO), yBot = yOf(rRaceI);
      const rEnd = Math.min(6, (yBot - yTop) * 0.35);
      g.save();
      g.beginPath();
      g.moveTo(x0 + rEnd, yTop); g.lineTo(x1 - rEnd, yTop);
      g.quadraticCurveTo(x1, yTop, x1, yTop + rEnd);
      g.lineTo(x1, yBot - rEnd);
      g.quadraticCurveTo(x1, yBot, x1 - rEnd, yBot);
      g.lineTo(x0 + rEnd, yBot);
      g.quadraticCurveTo(x0, yBot, x0, yBot - rEnd);
      g.lineTo(x0, yTop + rEnd);
      g.quadraticCurveTo(x0, yTop, x0 + rEnd, yTop);
      g.closePath();
      g.fillStyle = C.paper; g.fill();
      g.strokeStyle = C.ink; g.lineWidth = 2.0; g.stroke();
      g.restore();

      // Long line contact highlight
      g.save();
      g.strokeStyle = C.accent;
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(x0 + rEnd, yTop); g.lineTo(x1 - rEnd, yTop);
      g.moveTo(x0 + rEnd, yBot); g.lineTo(x1 - rEnd, yBot);
      g.stroke();
      g.restore();
      labelOnPatch(g, 'Low section · L ≫ d', cx + hw + 10, yOf((rRaceO + rRaceI) * 0.5), C.accent, C, 'left', `600 10px ${MONO}`);

      drawLoadIndicators({ rOuter, radial: true, axial: 'none', axialNoneLabel: 'No axial load', misalign: false });

    } else if (b.id === 'spherical-roller') {
      const rBore = 0.25 * S, rOuter = 0.90 * S, hw = 0.46 * S;
      const rSph = 0.77 * S;
      const rRollerH = 0.21 * S;
      const rRollerL = 0.31 * S;
      const tilt = 13 * Math.PI / 180;
      const rMid = rSph - rRollerH * 0.52;
      drawShaft(rBore);

      // Outer ring with spherical concave raceway
      const aL = -Math.PI / 2 - Math.asin(Math.min(0.95, hw / rSph));
      const aR = -Math.PI / 2 + Math.asin(Math.min(0.95, hw / rSph));
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(rOuter));
        ctx.lineTo(cx + hw, axisY + rSph * Math.sin(aR));
        ctx.arc(cx, axisY, rSph, aR, aL, true);
        ctx.closePath();
      }, 45, 7, C);

      // Inner ring with side shoulders & central guide flange
      const rInnerBase = rMid * Math.cos(tilt) - rRollerH * 0.55;
      const ribTop = rInnerBase + 0.09 * S;
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rBore));
        ctx.lineTo(cx + hw, yOf(rBore));
        ctx.lineTo(cx + hw, yOf(ribTop));
        ctx.lineTo(cx + hw - 0.07 * S, yOf(ribTop));
        ctx.lineTo(cx + hw - 0.07 * S, yOf(rInnerBase));
        ctx.lineTo(cx + 0.045 * S, yOf(rInnerBase + 0.03 * S));
        ctx.lineTo(cx + 0.045 * S, yOf(ribTop + 0.02 * S));
        ctx.lineTo(cx - 0.045 * S, yOf(ribTop + 0.02 * S));
        ctx.lineTo(cx - 0.045 * S, yOf(rInnerBase + 0.03 * S));
        ctx.lineTo(cx - hw + 0.07 * S, yOf(rInnerBase));
        ctx.lineTo(cx - hw + 0.07 * S, yOf(ribTop));
        ctx.lineTo(cx - hw, yOf(ribTop));
        ctx.closePath();
      }, 135, 7, C);

      // Two symmetrical barrel rollers
      for (const sgn of [-1, 1]) {
        const ang = sgn * tilt;
        const rcx = cx + Math.sin(ang) * rMid;
        const rcy = axisY - Math.cos(ang) * rMid;
        g.save();
        g.translate(rcx, rcy);
        g.rotate(ang);
        const hl = rRollerL / 2, hh = rRollerH / 2;
        g.beginPath();
        g.moveTo(-hl, -hh * 0.84);
        g.quadraticCurveTo(0, -hh * 1.12, hl, -hh * 0.84);
        g.lineTo(hl, hh * 0.84);
        g.quadraticCurveTo(0, hh * 1.12, -hl, hh * 0.84);
        g.closePath();
        g.fillStyle = C.paper; g.fill();
        g.strokeStyle = C.ink; g.lineWidth = 2.0; g.stroke();
        // Curved line contact accent
        g.strokeStyle = C.accent; g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(-hl * 0.85, -hh * 0.90);
        g.quadraticCurveTo(0, -hh * 1.12, hl * 0.85, -hh * 0.90);
        g.stroke();
        g.restore();

        // Dashed convergence to spherical centre O on axis
        g.save();
        g.strokeStyle = C.dim;
        g.setLineDash([4, 3]);
        g.lineWidth = 1.0;
        g.beginPath();
        g.moveTo(cx, axisY);
        g.lineTo(rcx, rcy);
        g.stroke();
        g.setLineDash([]);
        g.restore();
      }
      labelOnPatch(g, 'Barrel rollers', cx + hw + 12, yOf(rMid), C.accent, C, 'left', `600 10px ${MONO}`);
      drawLoadIndicators({ rOuter, radial: true, axial: 'two-way', misalign: true });

    } else if (b.id === 'tapered-roller') {
      const rBore = 0.26 * S, rOuter = 0.90 * S, hw = 0.40 * S;
      // Common cone apex on shaft axis to the RIGHT
      const apexX = cx + 1.85 * S;
      const apexY = axisY;
      // Cone half-angles measured from shaft axis (x-axis) toward +y
      const cupAng = 22 * Math.PI / 180;
      const coneAng = 12.5 * Math.PI / 180;
      const xL = cx - 0.24 * S;
      const xR = cx + 0.24 * S;
      const yCup = x => (apexX - x) * Math.tan(cupAng);
      const yCone = x => (apexX - x) * Math.tan(coneAng);
      drawShaft(rBore);

      // Outer ring (cup) with conical inner bore
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(rOuter));
        ctx.lineTo(cx + hw, yOf(yCup(cx + hw)));
        ctx.lineTo(cx - hw, yOf(yCup(cx - hw)));
        ctx.closePath();
      }, 45, 7, C);

      // Inner ring (cone) with large-end guide flange on LEFT and small retaining rib on RIGHT
      const ribL = yCone(xL) + 0.11 * S;
      const ribR = yCone(xR) + 0.05 * S;
      hatchPath(g, ctx => {
        ctx.moveTo(cx - hw, yOf(rBore));
        ctx.lineTo(cx + hw, yOf(rBore));
        ctx.lineTo(cx + hw, yOf(ribR));
        ctx.lineTo(xR + 2, yOf(ribR));
        ctx.lineTo(xR + 2, yOf(yCone(xR)));
        ctx.lineTo(xL - 2, yOf(yCone(xL)));
        ctx.lineTo(xL - 2, yOf(ribL));
        ctx.lineTo(cx - hw, yOf(ribL));
        ctx.closePath();
      }, 135, 7, C);

      // Tapered roller (trapezoid whose edges project to apex)
      g.save();
      g.beginPath();
      g.moveTo(xL, yOf(yCup(xL)));
      g.lineTo(xR, yOf(yCup(xR)));
      g.lineTo(xR, yOf(yCone(xR)));
      g.lineTo(xL, yOf(yCone(xL)));
      g.closePath();
      g.fillStyle = C.paper; g.fill();
      g.strokeStyle = C.ink; g.lineWidth = 2.0; g.stroke();
      g.restore();

      // Dashed apex convergence lines (signature geometry of true rolling tapered rollers!)
      const apexDrawX = Math.min(w - 22, apexX);
      const tScale = (apexDrawX - xR) / Math.max(1, apexX - xR);
      g.save();
      g.strokeStyle = C.dim;
      g.setLineDash([5, 4]);
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(xR, yOf(yCup(xR)));
      g.lineTo(xR + (apexX - xR) * tScale, yOf(yCup(xR) * (1 - tScale)));
      g.moveTo(xR, yOf(yCone(xR)));
      g.lineTo(xR + (apexX - xR) * tScale, yOf(yCone(xR) * (1 - tScale)));
      g.stroke();
      g.setLineDash([]);
      if (apexX <= w - 16) {
        g.fillStyle = C.accent;
        g.beginPath(); g.arc(apexX, apexY, 3.5, 0, Math.PI * 2); g.fill();
        labelOnPatch(g, 'Apex', apexX, apexY - 14, C.accent, C, 'center', `600 10px ${MONO}`);
      }
      // Contact normal line in accent
      const mx = (xL + xR) * 0.5;
      const my = (yCup(mx) + yCone(mx)) * 0.5;
      const nAng = (cupAng + coneAng) * 0.5;
      const nl = 0.24 * S;
      g.strokeStyle = C.accent;
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(mx - nl * Math.sin(nAng), yOf(my - nl * Math.cos(nAng)));
      g.lineTo(mx + nl * Math.sin(nAng), yOf(my + nl * Math.cos(nAng)));
      g.stroke();
      g.restore();
      labelOnPatch(g, 'α ≈ 16°', cx - hw - 10, yOf(my), C.accent, C, 'right', `600 10px ${MONO}`);

      drawLoadIndicators({ rOuter, radial: true, axial: 'one-way-right', misalign: false });

    } else if (b.id === 'thrust-ball') {
      const rBore = 0.28 * S, rOuter = 0.88 * S;
      const rMid = (rBore + rOuter) * 0.5;
      const rb = 0.145 * S;
      const rg = rb * 1.05;
      const washT = 0.16 * S;
      const faceGap = rb * 0.55;
      const clearBore = rBore + 0.06 * S;
      drawShaft(rBore);

      const gy = Math.sqrt(Math.max(1, rg * rg - faceGap * faceGap));

      // Left: shaft washer (tight on shaft bore)
      hatchPath(g, ctx => {
        ctx.moveTo(cx - faceGap - washT, yOf(rOuter - 0.03 * S));
        ctx.lineTo(cx - faceGap, yOf(rOuter - 0.03 * S));
        ctx.lineTo(cx - faceGap, yOf(rMid + gy));
        const aTop = Math.atan2(-gy, -faceGap);
        const aBot = Math.atan2(gy, -faceGap);
        ctx.arc(cx, yOf(rMid), rg, aTop, aBot, true);
        ctx.lineTo(cx - faceGap, yOf(rBore));
        ctx.lineTo(cx - faceGap - washT, yOf(rBore));
        ctx.closePath();
      }, 135, 7, C);

      // Right: housing washer (clear of shaft bore)
      hatchPath(g, ctx => {
        ctx.moveTo(cx + faceGap + washT, yOf(rOuter));
        ctx.lineTo(cx + faceGap, yOf(rOuter));
        ctx.lineTo(cx + faceGap, yOf(rMid + gy));
        const aTop = Math.atan2(-gy, faceGap);
        const aBot = Math.atan2(gy, faceGap);
        ctx.arc(cx, yOf(rMid), rg, aTop, aBot, false);
        ctx.lineTo(cx + faceGap, yOf(clearBore));
        ctx.lineTo(cx + faceGap + washT, yOf(clearBore));
        ctx.closePath();
      }, 45, 7, C);

      drawCageRing(cx, yOf(rMid), rb * 0.48, rb * 2.5);
      drawBall(cx, yOf(rMid), rb);

      // Horizontal contact line (alpha = 90 deg)
      g.save();
      g.strokeStyle = C.accent;
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(cx - rb - 16, yOf(rMid));
      g.lineTo(cx + rb + 16, yOf(rMid));
      g.stroke();
      g.restore();
      labelOnPatch(g, 'α = 90°', cx + faceGap + washT + 14, yOf(rMid), C.accent, C, 'left', `600 11px ${MONO}`);
      labelOnPatch(g, 'Shaft washer', cx - faceGap - washT - 8, yOf(rOuter - 0.1 * S), C.soft, C, 'right', `500 10px ${MONO}`);
      labelOnPatch(g, 'Housing washer', cx + faceGap + washT + 8, yOf(rOuter - 0.1 * S), C.soft, C, 'left', `500 10px ${MONO}`);

      drawLoadIndicators({ rOuter, radial: false, axial: 'one-way-right', misalign: false });

    } else if (b.id === 'spherical-roller-thrust') {
      const rBore = 0.25 * S, rOuter = 0.90 * S;
      // Spherical housing raceway centered on shaft axis to the LEFT of the roller
      const sphCx = cx - 0.36 * S;
      const sphCy = axisY;
      const rSph = 0.94 * S;
      const tilt = 48 * Math.PI / 180; // contact angle from radial ≈ 48°
      const rollL = 0.36 * S, rollH = 0.18 * S;
      const rRollCtr = rSph - rollH * 0.56;
      const rcx = sphCx + rRollCtr * Math.sin(tilt);
      const rcy = sphCy - rRollCtr * Math.cos(tilt);
      drawShaft(rBore);

      // Housing washer (right, spherical concave raceway, clear of shaft)
      const hOuterX = cx + 0.56 * S;
      const aTop = Math.asin(Math.min(0.95, rOuter / rSph));
      const aBot = Math.asin(Math.min(0.95, 0.35 * S / rSph));
      hatchPath(g, ctx => {
        ctx.moveTo(sphCx + rSph * Math.cos(aTop), yOf(rOuter));
        ctx.lineTo(hOuterX, yOf(rOuter));
        ctx.lineTo(hOuterX, yOf(0.35 * S));
        ctx.lineTo(sphCx + rSph * Math.cos(aBot), yOf(0.35 * S));
        ctx.arc(sphCx, sphCy, rSph, -aBot, -aTop, true);
        ctx.closePath();
      }, 45, 7, C);

      // Shaft washer (left, tight on bore, inclined raceway FLUSH with roller bottom + inner guide flange)
      // Local roller axes: along-roller unit u = (cos(tilt), sin(tilt)) in screen coords (down-right)
      // outward-normal (toward housing) n = (sin(tilt), -cos(tilt)) (up-right)
      const ux = Math.cos(tilt), uy = Math.sin(tilt);
      const nx = Math.sin(tilt), ny = -Math.cos(tilt);
      const hl = rollL * 0.5, hh = rollH * 0.5;
      // Bottom-left and bottom-right roller seat points on shaft washer
      const seatTopX = rcx - ux * hl - nx * hh;
      const seatTopY = rcy - uy * hl - ny * hh;
      const seatBotX = rcx + ux * hl - nx * hh;
      const seatBotY = rcy + uy * hl - ny * hh;
      const flangeTipX = seatBotX + nx * (hh * 0.85);
      const flangeTipY = seatBotY + ny * (hh * 0.85);
      const sLeftX = cx - 0.36 * S;
      const sRightX = Math.max(flangeTipX + 0.04 * S, cx + 0.22 * S);
      hatchPath(g, ctx => {
        ctx.moveTo(sLeftX, yOf(rBore));
        ctx.lineTo(sRightX, yOf(rBore));
        ctx.lineTo(sRightX, flangeTipY);
        ctx.lineTo(flangeTipX, flangeTipY);
        ctx.lineTo(seatBotX, seatBotY);
        ctx.lineTo(seatTopX, seatTopY);
        ctx.lineTo(sLeftX, seatTopY);
        ctx.closePath();
      }, 135, 7, C);

      // Asymmetric barrel roller inclined at ~48 deg
      g.save();
      g.translate(rcx, rcy);
      g.rotate(tilt);
      g.beginPath();
      g.moveTo(-hl, -hh * 0.82);
      g.quadraticCurveTo(0, -hh * 1.12, hl, -hh * 0.90);
      g.lineTo(hl, hh * 0.92);
      g.quadraticCurveTo(0, hh * 1.06, -hl, hh * 0.86);
      g.closePath();
      g.fillStyle = C.paper; g.fill();
      g.strokeStyle = C.ink; g.lineWidth = 2.0; g.stroke();
      g.restore();

      // Contact line through spherical centre on shaft axis
      g.save();
      g.strokeStyle = C.accent;
      g.lineWidth = 2.0;
      g.beginPath();
      g.moveTo(rcx - nx * 0.22 * S, rcy - ny * 0.22 * S);
      g.lineTo(rcx + nx * 0.22 * S, rcy + ny * 0.22 * S);
      g.stroke();
      g.strokeStyle = C.dim;
      g.setLineDash([4, 3]);
      g.lineWidth = 1.0;
      g.beginPath();
      g.moveTo(sphCx, sphCy);
      g.lineTo(rcx, rcy);
      g.stroke();
      g.setLineDash([]);
      g.restore();
      labelOnPatch(g, 'α ≈ 48°', hOuterX + 10, rcy, C.accent, C, 'left', `600 10px ${MONO}`);

      const housingTopMid = ((sphCx + rSph * Math.cos(aTop)) + hOuterX) * 0.5 - cx;
      drawLoadIndicators({ rOuter, radial: true, radialDx: housingTopMid, radialLabel: 'Fr (moderate)', axial: 'one-way-right', misalign: true });
    }
  }

  $('in-mix').addEventListener('input', e => {
    typeState.axialPct = Number(e.target.value);
    updateTypesUI();
  });
  $('in-misalign').addEventListener('change', e => {
    typeState.misalign = e.target.checked;
    const canTilt = B3D && B3D.isSelfAligning(typeState.selectedId);
    if (canTilt) {
      typeState.tiltDeg = typeState.misalign ? 3.0 : 0;
    }
    updateTypesUI();
  });
  $('in-tilt').addEventListener('input', e => {
    typeState.tiltDeg = Number(e.target.value);
    $('o-tilt').textContent = fmt(typeState.tiltDeg, 2) + '°';
    renderTypes3D();
  });

  // Tab 1 3D / 2D view & stage controls
  $('btn-type-3d').addEventListener('click', () => {
    if (!renderer3d) return;
    typeState.viewMode = '3d';
    updateTypesUI();
    ensureAnimLoop();
  });
  $('btn-type-2d').addEventListener('click', () => {
    typeState.viewMode = '2d';
    updateTypesUI();
    ensureAnimLoop();
  });
  $('btn-type-cut').addEventListener('click', () => {
    typeState.cutaway = !typeState.cutaway;
    const btn = $('btn-type-cut');
    btn.classList.toggle('active', typeState.cutaway);
    btn.setAttribute('aria-pressed', String(typeState.cutaway));
    renderTypes3D();
  });
  $('btn-type-explode').addEventListener('click', () => {
    typeState.explode = !typeState.explode;
    const btn = $('btn-type-explode');
    btn.classList.toggle('active', typeState.explode);
    btn.setAttribute('aria-pressed', String(typeState.explode));
    if (REDUCED_MOTION) {
      typeState.separate = typeState.explode ? 1 : 0;
      renderTypes3D();
    } else {
      ensureAnimLoop();
    }
  });
  $('btn-type-play').addEventListener('click', () => {
    typeState.playing = !typeState.playing;
    const btn = $('btn-type-play');
    btn.textContent = typeState.playing ? 'Pause' : 'Play';
    btn.setAttribute('aria-pressed', String(typeState.playing));
    ensureAnimLoop();
  });
  $('btn-orbit-left').addEventListener('click', () => {
    typeState.yaw -= 0.28;
    renderTypes3D();
  });
  $('btn-orbit-right').addEventListener('click', () => {
    typeState.yaw += 0.28;
    renderTypes3D();
  });
  $('btn-orbit-reset').addEventListener('click', () => {
    typeState.yaw = HOME_3D.yaw;
    typeState.pitch = HOME_3D.pitch;
    typeState.zoom = HOME_3D.zoom;
    renderTypes3D();
  });

  // Direct canvas orbit drag, scroll zoom, double-click reset & keyboard orbit
  (function bind3DInteraction() {
    const cv3d = $('fig-types-3d');
    if (!cv3d) return;
    let drag = null;
    cv3d.addEventListener('pointerdown', e => {
      if (drag || e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      cv3d.setPointerCapture(e.pointerId);
      cv3d.classList.add('dragging');
    });
    cv3d.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      typeState.yaw += (e.clientX - drag.x) * 0.0085;
      typeState.pitch = Math.max(-1.42, Math.min(1.42, typeState.pitch + (e.clientY - drag.y) * 0.0085));
      drag.x = e.clientX;
      drag.y = e.clientY;
      renderTypes3D();
    });
    const endDrag = () => {
      drag = null;
      cv3d.classList.remove('dragging');
    };
    cv3d.addEventListener('pointerup', endDrag);
    cv3d.addEventListener('pointercancel', endDrag);
    cv3d.addEventListener('lostpointercapture', endDrag);

    cv3d.addEventListener('wheel', e => {
      if (typeState.viewMode !== '3d' || !renderer3d) return;
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0011);
      typeState.zoom = Math.max(0.6, Math.min(1.9, typeState.zoom * factor));
      renderTypes3D();
    }, { passive: false });

    cv3d.addEventListener('dblclick', () => {
      typeState.yaw = HOME_3D.yaw;
      typeState.pitch = HOME_3D.pitch;
      typeState.zoom = HOME_3D.zoom;
      renderTypes3D();
    });

    cv3d.addEventListener('keydown', e => {
      if (typeState.viewMode !== '3d' || !renderer3d) return;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', '+', '-', '='].includes(e.key)) return;
      e.preventDefault();
      if (e.key === 'ArrowLeft') typeState.yaw -= 0.14;
      else if (e.key === 'ArrowRight') typeState.yaw += 0.14;
      else if (e.key === 'ArrowUp') typeState.pitch = Math.max(-1.42, typeState.pitch - 0.14);
      else if (e.key === 'ArrowDown') typeState.pitch = Math.min(1.42, typeState.pitch + 0.14);
      else if (e.key === '+' || e.key === '=') typeState.zoom = Math.min(1.9, typeState.zoom * 1.1);
      else if (e.key === '-') typeState.zoom = Math.max(0.6, typeState.zoom / 1.1);
      else if (e.key === 'Home') {
        typeState.yaw = HOME_3D.yaw;
        typeState.pitch = HOME_3D.pitch;
        typeState.zoom = HOME_3D.zoom;
      }
      renderTypes3D();
    });

    cv3d.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      renderer3d = null;
      typeState.viewMode = '2d';
      typeState.playing = false;
      updateTypesUI();
      ensureAnimLoop();
    });
    cv3d.addEventListener('webglcontextrestored', () => {
      init3DStage();
      if (renderer3d) typeState.viewMode = '3d';
      updateTypesUI();
      ensureAnimLoop();
    });
  })();

  /* ==========================================================================
     TAB 2 · KINEMATICS (ANIMATED EPICYCLIC FRONT VIEW + FREQUENCY SPECTRUM)
     ========================================================================== */
  function getKinParams() {
    return {
      n: kinState.outerTurns ? 0 : kinState.n,
      no: kinState.outerTurns ? kinState.n : 0,
      d: kinState.d,
      Dpw: kinState.Dpw,
      Z: kinState.Z,
      alphaDeg: kinState.alphaDeg
    };
  }

  function syncKinControls() {
    $('in-kn').value = kinState.n;
    $('in-kd').value = kinState.d;
    $('in-kDpw').value = kinState.Dpw;
    $('in-kZ').value = kinState.Z;
    $('in-ka').value = kinState.alphaDeg;
    $('btn-ring-inner').classList.toggle('active', !kinState.outerTurns);
    $('btn-ring-outer').classList.toggle('active', kinState.outerTurns);
    $('btn-kin-play').textContent = kinState.playing ? 'Pause' : 'Play';
  }

  function updateKinUI() {
    const p = getKinParams();
    const k = M.kinematics(p);

    $('o-kn').textContent = fmtInt(kinState.n) + ' rpm (' + fmt(kinState.n / 60, 1) + ' Hz)';
    $('o-kd').textContent = fmt(kinState.d, 1) + ' mm';
    $('o-kDpw').textContent = fmt(kinState.Dpw, 0) + ' mm';
    $('o-kZ').textContent = String(kinState.Z);
    $('o-ka').textContent = fmt(kinState.alphaDeg, 0) + '°';

    // Verdict cells
    setVerdictCell('v-kin-ftf', 'info', fmt(Math.abs(k.fc), 2) + ' Hz',
      `Cage ${fmt(k.nc, 0)} rpm · FTF ${fmt(k.ftf, 2)} Hz`);
    setVerdictCell('v-kin-bsf', 'info', fmt(k.bsf, 2) + ' Hz',
      `Spin ${fmt(k.nbRel, 0)} rpm · 2×BSF ${fmt(k.bsfDefect, 1)} Hz`);
    setVerdictCell('v-kin-bp', 'info', `${fmt(k.bpfo, 1)} / ${fmt(k.bpfi, 1)}`,
      `Hz · sum = ${fmt(k.bpfo + k.bpfi, 1)} Hz (= Z·f)`);

    if (!k.fitOk) {
      setVerdictCell('v-kin-fit', 'fail', 'FAIL',
        `Overlap: Z·d = ${fmt(k.totalBallWidth, 1)} vs π·D_pw = ${fmt(k.pitchCircumference, 1)} mm`);
    } else if (k.fitTight) {
      setVerdictCell('v-kin-fit', 'warn', 'TIGHT',
        `Chord gap ${fmt(k.ballClearance, 2)} mm (< 0.1·d cage ligament)`);
    } else {
      setVerdictCell('v-kin-fit', 'pass', 'PASS',
        `Chord gap ${fmt(k.ballClearance, 2)} mm · fill ${fmt(k.fillRatio * 100, 1)}%`);
    }

    $('tbl-kin').innerHTML = [
      ['Ratio γ = (d/D_pw)·cos α', fmt(k.gamma, 4)],
      ['Shaft / ring freq |f_i − f_o|', fmt(k.fRel, 2) + ' Hz'],
      ['Cage speed n_c / f_c', `${fmt(k.nc, 1)} rpm (${fmt(k.fc, 2)} Hz)`],
      ['Ball spin n_b (rel. cage)', `${fmt(k.nbRel, 1)} rpm`],
      ['Outer race pass BPFO', fmt(k.bpfo, 2) + ' Hz'],
      ['Inner race pass BPFI', fmt(k.bpfi, 2) + ' Hz'],
      ['Pitch circ. π·D_pw vs Z·d', `${fmt(k.pitchCircumference, 1)} vs ${fmt(k.totalBallWidth, 1)} mm`],
      ['Ball-to-ball chord gap (s − d)', fmt(k.ballClearance, 2) + ' mm']
    ].map(([l, v]) => `<tr><th>${l}</th><td>${v}</td></tr>`).join('');

    drawKinematicsCanvas(k);
    drawKinSpectrumCanvas(k);
  }

  function drawKinematicsCanvas(k) {
    const env = prepCanvas('fig-kin');
    if (!env) return;
    const { g, w, h, C } = env;

    const cx = w * 0.50;
    const cy = h * 0.50;
    const Rpw = kinState.Dpw / 2;
    const rb = kinState.d / 2;
    const Ri = Math.max(2, Rpw - rb);
    const Ro = Rpw + rb;
    const ROuterRing = Ro + Math.max(rb * 0.85, Rpw * 0.22);
    const RBore = Math.max(2, Ri - Math.max(rb * 0.65, Rpw * 0.18));

    const maxR = Math.min(w, h) * (w < 460 ? 0.35 : 0.41);
    const scale = maxR / ROuterRing;
    const s = v => v * scale;

    // 1. Outer ring annulus
    g.save();
    g.beginPath();
    g.arc(cx, cy, s(ROuterRing), 0, Math.PI * 2);
    g.arc(cx, cy, s(Ro), 0, Math.PI * 2, true);
    g.fillStyle = C.fill;
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 1.8;
    g.beginPath(); g.arc(cx, cy, s(ROuterRing), 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(cx, cy, s(Ro), 0, Math.PI * 2); g.stroke();

    // Outer ring index markers (so outer-ring rotation is unmistakably clear)
    for (let i = 0; i < 4; i++) {
      const a = -kinState.thetaO + i * Math.PI / 2;
      g.strokeStyle = kinState.outerTurns ? C.accent : C.dim;
      g.lineWidth = kinState.outerTurns ? 2.2 : 1.3;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * s(Ro + (ROuterRing - Ro) * 0.2), cy + Math.sin(a) * s(Ro + (ROuterRing - Ro) * 0.2));
      g.lineTo(cx + Math.cos(a) * s(ROuterRing), cy + Math.sin(a) * s(ROuterRing));
      g.stroke();
    }
    g.restore();

    // 2. Inner ring annulus + shaft keyway
    g.save();
    g.beginPath();
    g.arc(cx, cy, s(Ri), 0, Math.PI * 2);
    g.arc(cx, cy, s(RBore), 0, Math.PI * 2, true);
    g.fillStyle = C.fill;
    g.fill();
    g.strokeStyle = C.ink;
    g.lineWidth = 1.8;
    g.beginPath(); g.arc(cx, cy, s(Ri), 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(cx, cy, s(RBore), 0, Math.PI * 2); g.stroke();

    // Shaft rotating spoke + keyway notch on inner ring (turns CCW at thetaI)
    const aI = -kinState.thetaI;
    g.strokeStyle = !kinState.outerTurns ? C.accent : C.dim;
    g.lineWidth = !kinState.outerTurns ? 2.4 : 1.4;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(aI) * s(Ri), cy + Math.sin(aI) * s(Ri));
    g.stroke();
    // Small keyway dot on bore
    g.fillStyle = !kinState.outerTurns ? C.accent : C.soft;
    g.beginPath();
    g.arc(cx + Math.cos(aI) * s(RBore), cy + Math.sin(aI) * s(RBore), 3.5, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // 3. Crosshair centre lines & pitch circle (dash-dot)
    const ext = s(ROuterRing) + 14;
    drawCenterline(g, cx - ext, cy, cx + ext, cy, C);
    drawCenterline(g, cx, cy - ext, cx, cy + ext, C);
    g.save();
    g.strokeStyle = C.dim;
    g.lineWidth = 1.0;
    g.setLineDash([10, 4, 2, 4]);
    g.beginPath();
    g.arc(cx, cy, s(Rpw), 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.restore();

    // 4. Cage ring connecting ball centres
    g.save();
    g.strokeStyle = C.accentLine;
    g.lineWidth = 2.0;
    g.beginPath();
    g.arc(cx, cy, s(Rpw), 0, Math.PI * 2);
    g.stroke();
    g.restore();

    // 5. Rolling balls (orbiting at thetaC, spinning at thetaBWorld — exact zero slip!)
    const ballStroke = k.fitOk ? C.ink : C.fail;
    for (let i = 0; i < kinState.Z; i++) {
      const phi = kinState.thetaC + (i * 2 * Math.PI) / kinState.Z;
      const bx = cx + Math.cos(phi) * s(Rpw);
      const by = cy - Math.sin(phi) * s(Rpw);
      const rPx = Math.max(3, s(rb));

      g.save();
      g.beginPath();
      g.arc(bx, by, rPx, 0, Math.PI * 2);
      g.fillStyle = i === 0 ? C.accentSoft : C.paper;
      g.fill();
      g.strokeStyle = i === 0 && k.fitOk ? C.accent : ballStroke;
      g.lineWidth = i === 0 ? 2.2 : 1.7;
      g.stroke();

      // Painted diameter spoke on each ball showing spin orientation (opposite to shaft when outer is fixed!)
      const sp = kinState.thetaBWorld + i * 0.4;
      const dx = Math.cos(sp) * rPx * 0.85;
      const dy = -Math.sin(sp) * rPx * 0.85;
      g.strokeStyle = i === 0 ? C.accent : C.soft;
      g.lineWidth = i === 0 ? 1.8 : 1.2;
      g.beginPath();
      g.moveTo(bx - dx, by - dy);
      g.lineTo(bx + dx, by + dy);
      g.stroke();
      // Single dot on one end of the spoke so 360 deg spin direction is obvious
      g.fillStyle = i === 0 ? C.accent : C.info;
      g.beginPath();
      g.arc(bx + dx * 0.82, by + dy * 0.82, Math.max(1.8, Math.min(3.0, rPx * 0.16)), 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    // 6. Rotation sense arc arrows (CCW shaft/outer, CCW cage)
    function drawSpinArc(radius, startRad, sweepRad, color, lbl) {
      g.save();
      g.strokeStyle = color;
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(cx, cy, radius, startRad, startRad + sweepRad, sweepRad < 0);
      g.stroke();
      const endA = startRad + sweepRad;
      const dir = sweepRad < 0 ? -1 : 1;
      const tx = cx + Math.cos(endA) * radius;
      const ty = cy + Math.sin(endA) * radius;
      const ux = -Math.sin(endA) * dir;
      const uy = Math.cos(endA) * dir;
      drawArrow(g, tx - ux * 8, ty - uy * 8, tx + ux * 2, ty + uy * 2, color, 1.6, 7);
      g.restore();
      const midA = startRad + sweepRad * 0.5;
      labelOnPatch(g, lbl, cx + Math.cos(midA) * (radius + 14), cy + Math.sin(midA) * (radius + 14), color, C, 'center', `600 10px ${MONO}`);
    }

    if (!kinState.outerTurns) {
      drawSpinArc(Math.max(18, s(RBore) * 0.62), -0.35, -1.1, C.accent, 'ω_i CCW');
    } else {
      drawSpinArc(s(ROuterRing) + 12, -0.45, -0.75, C.accent, 'ω_o CCW');
    }
    drawSpinArc(s(ROuterRing) + 12, -Math.PI + 0.55, -0.75, C.info, 'ω_c CCW');

    // 7. Corner legend (clean, outside bearing circle)
    const lx = 14, ly = 18;
    const senseTxt = !kinState.outerTurns
      ? 'Inner CCW → Cage CCW (< 0.5·n) → Balls spin CW'
      : 'Outer CCW → Cage CCW (> 0.5·n) → Balls spin CCW';
    labelOnPatch(g, senseTxt, lx, ly, C.soft, C, 'left', `500 10.5px ${MONO}`);
    if (!k.fitOk) {
      labelOnPatch(g, 'GEOMETRIC OVERLAP: Z·d ≥ π·D_pw', lx, h - 16, C.fail, C, 'left', `600 11px ${MONO}`);
    } else {
      labelOnPatch(g, `D_pw = ${fmt(kinState.Dpw, 0)} mm · d = ${fmt(kinState.d, 1)} mm · Z = ${kinState.Z} · α = ${kinState.alphaDeg}°`,
        lx, h - 16, C.dim, C, 'left', `500 10px ${MONO}`);
    }
  }

  function drawKinSpectrumCanvas(k) {
    const env = prepCanvas('fig-kin-spec');
    if (!env) return;
    const { g, w, h, C } = env;

    const items = [
      { label: 'FTF (cage)', val: k.ftf, color: C.info },
      { label: 'f_shaft', val: k.fRel, color: C.soft },
      { label: 'BSF (spin)', val: k.bsf, color: C.accent },
      { label: '2×BSF (ball)', val: k.bsfDefect, color: C.warn },
      { label: 'BPFO (outer)', val: k.bpfo, color: C.ok },
      { label: 'BPFI (inner)', val: k.bpfi, color: C.accent }
    ];
    const maxVal = Math.max(1, ...items.map(it => it.val)) * 1.15;
    const padL = w < 460 ? 96 : 112;
    const padR = 72;
    const padT = 18;
    const padB = 22;
    const plotW = Math.max(60, w - padL - padR);
    const plotH = Math.max(60, h - padT - padB);
    const rowH = plotH / items.length;

    // Vertical baseline
    g.strokeStyle = C.dim;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(padL, padT);
    g.lineTo(padL, padT + plotH);
    g.stroke();

    g.font = `500 11px ${MONO}`;
    items.forEach((it, idx) => {
      const y = padT + idx * rowH + rowH * 0.5;
      const bw = Math.max(2, (it.val / maxVal) * plotW);
      const barH = Math.min(18, rowH * 0.56);

      g.fillStyle = C.soft;
      g.textAlign = 'right';
      g.textBaseline = 'middle';
      g.fillText(it.label, padL - 8, y);

      g.fillStyle = it.color;
      g.globalAlpha = 0.28;
      g.fillRect(padL, y - barH / 2, bw, barH);
      g.globalAlpha = 1;
      g.strokeStyle = it.color;
      g.lineWidth = 1.6;
      g.strokeRect(padL, y - barH / 2, bw, barH);

      g.fillStyle = C.ink;
      g.textAlign = 'left';
      g.fillText(fmt(it.val, 1) + ' Hz', padL + bw + 7, y);
    });
  }

  // Unified animation loop (Tab 1 3D epicyclic + explode easing; Tab 2 2D epicyclic)
  let animRaf = 0;
  let lastTs = 0;
  function needs3DLoop() {
    if (activeView !== 'types' || typeState.viewMode !== '3d' || !renderer3d || document.hidden) return false;
    const targetSep = typeState.explode ? 1 : 0;
    return typeState.playing || Math.abs(typeState.separate - targetSep) > 0.002;
  }

  function stepAnim(ts) {
    animRaf = 0;
    if (document.hidden) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (activeView === 'types' && typeState.viewMode === '3d' && renderer3d) {
      if (typeState.playing) {
        typeState.travel = (typeState.travel + dt * 1.35) % (Math.PI * 200);
      }
      const targetSep = typeState.explode ? 1 : 0;
      const diff = targetSep - typeState.separate;
      if (Math.abs(diff) > 0.002) {
        typeState.separate += diff * Math.min(1, dt * 12);
        if (Math.abs(targetSep - typeState.separate) <= 0.002) typeState.separate = targetSep;
      }
      renderTypes3D();
      if (needs3DLoop()) animRaf = requestAnimationFrame(stepAnim);
      return;
    }

    if (activeView === 'kinematics' && kinState.playing) {
      const k = M.kinematics(getKinParams());
      // Visual time scaling: strictly monotonic with speed while avoiding stroboscopic aliasing
      const visualFactor = 0.024 * Math.pow(Math.max(60, kinState.n) / 1200, -0.35);
      const ratioDisp = Math.round(1 / visualFactor);
      $('o-kin-anim-note').textContent = `1:${ratioDisp} slow-motion · exact no-slip ratios`;

      kinState.thetaI = (kinState.thetaI + k.omegaI * dt * visualFactor) % (Math.PI * 200);
      kinState.thetaO = (kinState.thetaO + k.omegaO * dt * visualFactor) % (Math.PI * 200);
      kinState.thetaC = (kinState.thetaC + k.omegaC * dt * visualFactor) % (Math.PI * 200);
      kinState.thetaBWorld = (kinState.thetaBWorld + k.omegaBWorld * dt * visualFactor) % (Math.PI * 200);

      drawKinematicsCanvas(k);
      animRaf = requestAnimationFrame(stepAnim);
    }
  }

  function ensureAnimLoop() {
    lastTs = 0;
    if (animRaf) { cancelAnimationFrame(animRaf); animRaf = 0; }
    if (document.hidden) return;
    if (needs3DLoop() || (kinState.playing && activeView === 'kinematics')) {
      animRaf = requestAnimationFrame(stepAnim);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (animRaf) { cancelAnimationFrame(animRaf); animRaf = 0; }
    } else {
      ensureAnimLoop();
    }
  });

  $('btn-kin-play').addEventListener('click', () => {
    kinState.playing = !kinState.playing;
    $('btn-kin-play').textContent = kinState.playing ? 'Pause' : 'Play';
    ensureAnimLoop();
  });
  $('btn-kin-reset').addEventListener('click', () => {
    kinState.thetaI = kinState.thetaO = kinState.thetaC = kinState.thetaBWorld = 0;
    updateKinUI();
  });
  $('btn-ring-inner').addEventListener('click', () => {
    kinState.outerTurns = false;
    syncKinControls(); updateKinUI();
  });
  $('btn-ring-outer').addEventListener('click', () => {
    kinState.outerTurns = true;
    syncKinControls(); updateKinUI();
  });
  document.querySelectorAll('[data-kpreset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const pr = KIN_PRESETS[Number(btn.dataset.kpreset)];
      Object.assign(kinState, pr);
      document.querySelectorAll('[data-kpreset]').forEach(b => b.classList.toggle('active', b === btn));
      syncKinControls(); updateKinUI();
    });
  });
  [['in-kn', 'n'], ['in-kd', 'd'], ['in-kDpw', 'Dpw'], ['in-kZ', 'Z'], ['in-ka', 'alphaDeg']].forEach(([id, key]) => {
    $(id).addEventListener('input', e => {
      kinState[key] = Number(e.target.value);
      document.querySelectorAll('[data-kpreset]').forEach(b => b.classList.remove('active'));
      updateKinUI();
    });
  });

  /* ==========================================================================
     TAB 3 · RATING LIFE (L10 & L10h LOG–LOG PLOT)
     ========================================================================== */
  function syncLifeControls() {
    $('btn-life-ball').classList.toggle('active', lifeState.type === 'ball');
    $('btn-life-roller').classList.toggle('active', lifeState.type === 'roller');
    $('in-lC').value = lifeState.C;
    $('in-lFr').value = lifeState.Fr;
    $('in-lFa').value = lifeState.Fa;
    $('in-lX').value = lifeState.X;
    $('in-lY').value = lifeState.Y;
    $('in-ln').value = lifeState.n;
    $('in-lreq').value = lifeState.Lreq;
  }

  function updateLifeUI() {
    const r = M.ratingLife(lifeState);
    $('o-lC').textContent = fmt(lifeState.C, 1) + ' kN';
    $('o-lFr').textContent = fmt(lifeState.Fr, 1) + ' kN';
    $('o-lFa').textContent = fmt(lifeState.Fa, 1) + ' kN';
    $('o-ln').textContent = fmtInt(lifeState.n) + ' rpm';
    $('o-lreq').textContent = fmtInt(lifeState.Lreq) + ' h';

    if (!r.validLoad) {
      setVerdictCell('v-life-verdict', 'warn', 'CHECK', 'Set non-zero load (P > 0)');
    } else {
      setVerdictCell('v-life-verdict', r.pass ? 'pass' : 'fail', r.pass ? 'PASS' : 'FAIL',
        `L10h = ${fmtLifeHours(r.L10h)} vs ${fmtInt(lifeState.Lreq)} h`);
    }
    setVerdictCell('v-life-rev', 'info', Number.isFinite(r.L10) ? `${fmt(r.L10, r.L10 >= 100 ? 0 : 1)} × 10⁶` : '∞',
      `p = ${lifeState.type === 'roller' ? '10/3 (roller)' : '3 (ball)'}`);
    setVerdictCell('v-life-p', 'info', fmt(r.P, 2) + ' kN',
      `C / P = ${fmt(r.safetyRatio, 2)} · C_req = ${fmt(r.Creq, 1)} kN`);

    $('tbl-life').innerHTML = [
      ['Life exponent p', lifeState.type === 'roller' ? '10/3 (3.333)' : '3'],
      ['Equivalent load P = X·F_r + Y·F_a', fmt(r.P, 3) + ' kN'],
      ['Load safety ratio C / P', fmt(r.safetyRatio, 2)],
      ['Basic rating life L_10', Number.isFinite(r.L10) ? fmt(r.L10, 2) + ' × 10⁶ rev' : '∞'],
      ['Rating life L_10h', fmtLifeHours(r.L10h)],
      ['Required capacity C_req for L_req', fmt(r.Creq, 2) + ' kN'],
      ['Margin L_10h / L_req', Number.isFinite(r.lifeRatio) ? fmt(r.lifeRatio, 2) + '×' : '∞']
    ].map(([l, v]) => `<tr><th>${l}</th><td>${v}</td></tr>`).join('');

    drawLifeChart(r);
  }

  function drawLifeChart(r) {
    const env = prepCanvas('fig-life');
    if (!env) return;
    const { g, w, h, C } = env;

    const padL = w < 460 ? 58 : 70;
    const padR = 24;
    const padT = 28;
    const padB = 46;
    const plotW = Math.max(80, w - padL - padR);
    const plotH = Math.max(80, h - padT - padB);

    // Log-log domain: P in [Pmin, Pmax] kN, L10h in [10^2, 10^6] (expand if needed)
    const pAnchor = Math.max(0.5, r.validLoad ? r.P : lifeState.C * 0.15);
    const logPMin = Math.floor(Math.log10(Math.min(lifeState.C * 0.04, pAnchor * 0.45)) * 2) / 2;
    const logPMax = Math.ceil(Math.log10(Math.max(lifeState.C * 1.1, pAnchor * 2.2)) * 2) / 2;

    const minL = Math.min(100, lifeState.Lreq * 0.25, r.validLoad ? Math.max(1, r.L10h * 0.25) : 100);
    const maxL = Math.max(1e6, lifeState.Lreq * 5, r.validLoad && Number.isFinite(r.L10h) ? Math.min(1e8, r.L10h * 4) : 1e6);
    const logLMin = Math.floor(Math.log10(Math.max(1, minL)));
    const logLMax = Math.ceil(Math.log10(Math.min(1e8, maxL)));

    const xOf = P => padL + ((Math.log10(P) - logPMin) / (logPMax - logPMin)) * plotW;
    const yOf = L => padT + plotH - ((Math.log10(L) - logLMin) / (logLMax - logLMin)) * plotH;

    // Log grid & decade ticks
    g.font = `500 10.5px ${MONO}`;
    for (let d = Math.floor(logPMin); d <= Math.ceil(logPMax); d++) {
      for (const m of [1, 2, 5]) {
        const val = m * Math.pow(10, d);
        const lg = Math.log10(val);
        if (lg < logPMin - 1e-6 || lg > logPMax + 1e-6) continue;
        const x = xOf(val);
        g.strokeStyle = m === 1 ? C.dim : C.grid;
        g.lineWidth = m === 1 ? 0.9 : 0.7;
        g.globalAlpha = m === 1 ? 0.45 : 0.9;
        g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + plotH); g.stroke();
        g.globalAlpha = 1;
        if (m === 1 || (m === 2 || m === 5) && (logPMax - logPMin) <= 2.2) {
          g.fillStyle = C.soft;
          g.textAlign = 'center';
          g.textBaseline = 'top';
          g.fillText(val >= 1 ? String(Math.round(val)) : val.toFixed(1), x, padT + plotH + 6);
        }
      }
    }
    for (let d = logLMin; d <= logLMax; d++) {
      const val = Math.pow(10, d);
      const y = yOf(val);
      g.strokeStyle = C.dim;
      g.lineWidth = 0.9;
      g.globalAlpha = 0.45;
      g.beginPath(); g.moveTo(padL, y); g.lineTo(padL + plotW, y); g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = C.soft;
      g.textAlign = 'right';
      g.textBaseline = 'middle';
      const lbl = d >= 6 ? `10⁶` : (d === 5 ? '10⁵' : (d === 4 ? '10⁴' : (d === 3 ? '10³' : (d === 2 ? '10²' : (d === 1 ? '10¹' : (d === 7 ? '10⁷' : (d === 8 ? '10⁸' : `10^${d}`)))))));
      g.fillText(lbl, padL - 7, y);
    }

    // Axes frame
    g.strokeStyle = C.soft;
    g.lineWidth = 1.2;
    g.strokeRect(padL, padT, plotW, plotH);

    // Axis titles
    g.fillStyle = C.soft;
    g.font = `600 11px ${MONO}`;
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
    g.fillText('Equivalent dynamic load P [kN] (log)', padL + plotW / 2, h - 6);
    g.save();
    g.translate(15, padT + plotH / 2);
    g.rotate(-Math.PI / 2);
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillText('Rating life L10h [h] (log)', 0, 0);
    g.restore();

    // Clip to plot area for curves
    g.save();
    g.beginPath();
    g.rect(padL, padT, plotW, plotH);
    g.clip();

    function plotCurve(expP, color, lw, dashed) {
      g.save();
      g.strokeStyle = color;
      g.lineWidth = lw;
      if (dashed) g.setLineDash([7, 5]);
      g.beginPath();
      const N = 80;
      for (let i = 0; i <= N; i++) {
        const lgP = logPMin + (i / N) * (logPMax - logPMin);
        const P = Math.pow(10, lgP);
        const Lh = (1e6 / (60 * lifeState.n)) * Math.pow(lifeState.C / P, expP);
        const x = xOf(P), y = yOf(Lh);
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }

    // Comparison curve (other bearing class) & active curve
    const otherExp = lifeState.type === 'roller' ? 3 : 10 / 3;
    plotCurve(otherExp, C.dim, 1.4, true);
    plotCurve(r.p, C.accent, 2.5, false);

    // Target life horizontal line L_req
    const yReq = yOf(lifeState.Lreq);
    g.strokeStyle = C.warn;
    g.lineWidth = 1.5;
    g.setLineDash([6, 4]);
    g.beginPath();
    g.moveTo(padL, yReq);
    g.lineTo(padL + plotW, yReq);
    g.stroke();
    g.setLineDash([]);

    // Operating point
    if (r.validLoad && Number.isFinite(r.L10h) && r.L10h > 0) {
      const px = xOf(r.P);
      const py = yOf(r.L10h);
      const ptColor = r.pass ? C.ok : C.fail;

      g.strokeStyle = ptColor;
      g.lineWidth = 1.1;
      g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(px, padT + plotH); g.lineTo(px, py);
      g.moveTo(padL, py); g.lineTo(px, py);
      g.stroke();
      g.setLineDash([]);

      g.fillStyle = C.paper;
      g.beginPath(); g.arc(px, py, 6.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = ptColor; g.lineWidth = 2.4; g.stroke();
      g.fillStyle = ptColor;
      g.beginPath(); g.arc(px, py, 2.8, 0, Math.PI * 2); g.fill();
    }
    g.restore(); // end clip

    // Labels outside clip (avoid overlap between operating-point callout and L_req label)
    const opAboveReq = r.validLoad && Number.isFinite(r.L10h) && r.L10h >= lifeState.Lreq;
    if (yReq >= padT + 14 && yReq <= padT + plotH - 14) {
      const reqLabelY = opAboveReq ? Math.min(padT + plotH - 12, yReq + 13) : Math.max(padT + 12, yReq - 12);
      labelOnPatch(g, `L_req = ${fmtInt(lifeState.Lreq)} h`, padL + plotW - 6, reqLabelY, C.warn, C, 'right', `600 10.5px ${MONO}`);
    }
    if (r.validLoad && Number.isFinite(r.L10h) && r.L10h > 0) {
      const px = Math.max(padL + 10, Math.min(padL + plotW - 10, xOf(r.P)));
      const py = Math.max(padT + 18, Math.min(padT + plotH - 18, yOf(r.L10h)));
      const align = px > padL + plotW * 0.56 ? 'right' : 'left';
      const dx = align === 'right' ? -12 : 12;
      const dy = opAboveReq ? (py < padT + 42 ? 16 : -15) : (py > padT + plotH - 42 ? -16 : 15);
      labelOnPatch(g, `P=${fmt(r.P, 2)} kN · ${fmtLifeHours(r.L10h)}`, px + dx, py + dy,
        r.pass ? C.ok : C.fail, C, align, `600 10.5px ${MONO}`);
    }

    // Top legend
    const activeLbl = lifeState.type === 'roller' ? 'Solid: Roller (p = 10/3)' : 'Solid: Ball (p = 3)';
    const compLbl = lifeState.type === 'roller' ? 'Dashed: Ball (p = 3)' : 'Dashed: Roller (p = 10/3)';
    labelOnPatch(g, `${activeLbl}  ·  ${compLbl}`, padL + 6, 13, C.soft, C, 'left', `500 10px ${MONO}`);
  }

  $('btn-life-ball').addEventListener('click', () => {
    lifeState.type = 'ball';
    document.querySelectorAll('[data-lpreset]').forEach(b => b.classList.remove('active'));
    syncLifeControls(); updateLifeUI();
  });
  $('btn-life-roller').addEventListener('click', () => {
    lifeState.type = 'roller';
    document.querySelectorAll('[data-lpreset]').forEach(b => b.classList.remove('active'));
    syncLifeControls(); updateLifeUI();
  });
  document.querySelectorAll('[data-lpreset]').forEach(btn => {
    btn.addEventListener('click', () => {
      Object.assign(lifeState, LIFE_PRESETS[Number(btn.dataset.lpreset)]);
      document.querySelectorAll('[data-lpreset]').forEach(b => b.classList.toggle('active', b === btn));
      syncLifeControls(); updateLifeUI();
    });
  });
  [['in-lC', 'C'], ['in-lFr', 'Fr'], ['in-lFa', 'Fa'], ['in-lX', 'X'], ['in-lY', 'Y'], ['in-ln', 'n'], ['in-lreq', 'Lreq']].forEach(([id, key]) => {
    $(id).addEventListener('input', e => {
      const val = Number(e.target.value);
      if (!Number.isFinite(val)) return;
      lifeState[key] = Math.max(0, val);
      document.querySelectorAll('[data-lpreset]').forEach(b => b.classList.remove('active'));
      updateLifeUI();
    });
  });

  /* ==========================================================================
     TAB 4 · HERTZIAN CONTACT (POINT VS LINE PRESSURE & RELATIVE PATCHES)
     ========================================================================== */
  function syncCtControls() {
    $('in-cF').value = ctState.F;
    $('in-cR').value = ctState.R;
    $('in-cL').value = ctState.L;
    $('in-cAllow').value = ctState.pAllow;
    $('in-cE1').value = ctState.E1GPa;
    $('in-cNu1').value = ctState.nu1;
    $('in-cE2').value = ctState.E2GPa;
    $('in-cNu2').value = ctState.nu2;
  }

  function evalContact() {
    return M.hertzContact({
      F: ctState.F,
      R: ctState.R,
      L: ctState.L,
      E1: ctState.E1GPa * 1000,
      nu1: ctState.nu1,
      E2: ctState.E2GPa * 1000,
      nu2: ctState.nu2,
      pAllow: ctState.pAllow
    });
  }

  function updateContactUI() {
    const h = evalContact();
    $('o-cF').textContent = fmtInt(ctState.F) + ' N';
    $('o-cR').textContent = fmt(ctState.R, 1) + ' mm';
    $('o-cL').textContent = fmt(ctState.L, 1) + ' mm';
    $('o-cAllow').textContent = fmtInt(ctState.pAllow) + ' MPa';

    setVerdictCell('v-ct-point', h.point.pass ? 'pass' : 'fail',
      `${h.point.pass ? 'PASS' : 'FAIL'} · ${fmtInt(h.point.p0)} MPa`,
      `Circle 2a = ${fmt(h.point.diameter, 3)} mm · A = ${fmt(h.point.area, 3)} mm²`);
    setVerdictCell('v-ct-line', h.line.pass ? 'pass' : 'fail',
      `${h.line.pass ? 'PASS' : 'FAIL'} · ${fmtInt(h.line.p0)} MPa`,
      `Strip 2b = ${fmt(h.line.width, 3)} × ${fmt(h.line.length, 1)} mm · A = ${fmt(h.line.area, 2)} mm²`);
    setVerdictCell('v-ct-ratio', 'info', `${fmt(h.pressureRatio, 2)}×`,
      `Point p_0 / Line p_0 · Area ratio ${fmt(h.areaRatio, 2)}×`);

    $('tbl-contact').innerHTML = [
      ['Combined modulus E*', `${fmt(h.EStar / 1000, 2)} GPa`],
      ['Point peak stress p_0 (ball)', `${fmtInt(h.point.p0)} MPa`],
      ['Point contact radius a / 2a', `${fmt(h.point.a, 3)} / ${fmt(h.point.diameter, 3)} mm`],
      ['Point max shear τ_max (z=0.47a)', `${fmtInt(h.point.tauMax)} MPa`],
      ['Line peak stress p_0 (roller)', `${fmtInt(h.line.p0)} MPa`],
      ['Line half-width b / 2b', `${fmt(h.line.b, 3)} / ${fmt(h.line.width, 3)} mm`],
      ['Line max shear τ_max (z=0.78b)', `${fmtInt(h.line.tauMax)} MPa`],
      ['Contact area (Point vs Line)', `${fmt(h.point.area, 3)} vs ${fmt(h.line.area, 2)} mm²`]
    ].map(([l, v]) => `<tr><th>${l}</th><td>${v}</td></tr>`).join('');

    drawContactCurves(h);
    drawContactPatches(h);
  }

  function drawContactCurves(hCur) {
    const env = prepCanvas('fig-ct-curve');
    if (!env) return;
    const { g, w, h, C } = env;

    const padL = w < 460 ? 58 : 70;
    const padR = 24;
    const padT = 28;
    const padB = 42;
    const plotW = Math.max(80, w - padL - padR);
    const plotH = Math.max(80, h - padT - padB);

    const Fmax = Math.max(5000, Math.ceil(ctState.F * 1.35 / 1000) * 1000);
    const hMax = M.hertzContact({
      F: Fmax, R: ctState.R, L: ctState.L,
      E1: ctState.E1GPa * 1000, nu1: ctState.nu1,
      E2: ctState.E2GPa * 1000, nu2: ctState.nu2, pAllow: ctState.pAllow
    });
    const pMax = Math.ceil(Math.max(hMax.point.p0, ctState.pAllow * 1.15, 2500) / 1000) * 1000;

    const xOf = F => padL + (F / Fmax) * plotW;
    const yOf = p => padT + plotH - (p / pMax) * plotH;

    // Grid & ticks
    g.font = `500 10.5px ${MONO}`;
    const nX = 5;
    for (let i = 0; i <= nX; i++) {
      const Fv = (i / nX) * Fmax;
      const x = xOf(Fv);
      g.strokeStyle = C.dim; g.globalAlpha = 0.35; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + plotH); g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = C.soft; g.textAlign = 'center'; g.textBaseline = 'top';
      g.fillText(String(Math.round(Fv)), x, padT + plotH + 6);
    }
    const yStep = pMax > 8000 ? 2000 : 1000;
    for (let pv = 0; pv <= pMax; pv += yStep) {
      const y = yOf(pv);
      g.strokeStyle = C.dim; g.globalAlpha = 0.35; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(padL, y); g.lineTo(padL + plotW, y); g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = C.soft; g.textAlign = 'right'; g.textBaseline = 'middle';
      g.fillText(String(pv), padL - 7, y);
    }

    g.strokeStyle = C.soft; g.lineWidth = 1.2;
    g.strokeRect(padL, padT, plotW, plotH);

    // Axis titles
    g.fillStyle = C.soft; g.font = `600 11px ${MONO}`;
    g.textAlign = 'center'; g.textBaseline = 'bottom';
    g.fillText('Normal contact load F [N]', padL + plotW / 2, h - 5);
    g.save();
    g.translate(15, padT + plotH / 2);
    g.rotate(-Math.PI / 2);
    g.textAlign = 'center'; g.textBaseline = 'top';
    g.fillText('Peak Hertz pressure p_0 [MPa]', 0, 0);
    g.restore();

    // Curves (clipped)
    g.save();
    g.beginPath(); g.rect(padL, padT, plotW, plotH); g.clip();

    // Allowable line
    const yAllow = yOf(ctState.pAllow);
    g.strokeStyle = C.fail; g.lineWidth = 1.4; g.setLineDash([6, 4]);
    g.beginPath(); g.moveTo(padL, yAllow); g.lineTo(padL + plotW, yAllow); g.stroke();
    g.setLineDash([]);

    const steps = 90;
    // Point curve (info/warn — let's use info blue for point, accent emerald for line)
    g.strokeStyle = C.info; g.lineWidth = 2.3;
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const Fv = (i / steps) * Fmax;
      const p0 = Fv === 0 ? 0 : Math.cbrt((6 * Fv * hCur.EStar * hCur.EStar) / (Math.PI ** 3 * ctState.R * ctState.R));
      if (i === 0) g.moveTo(xOf(Fv), yOf(p0)); else g.lineTo(xOf(Fv), yOf(p0));
    }
    g.stroke();

    // Line curve (accent emerald)
    g.strokeStyle = C.accent; g.lineWidth = 2.5;
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const Fv = (i / steps) * Fmax;
      const p0 = Fv === 0 ? 0 : Math.sqrt((Fv * hCur.EStar) / (Math.PI * ctState.R * ctState.L));
      if (i === 0) g.moveTo(xOf(Fv), yOf(p0)); else g.lineTo(xOf(Fv), yOf(p0));
    }
    g.stroke();

    // Vertical marker at current F
    const xCur = xOf(ctState.F);
    g.strokeStyle = C.dim; g.lineWidth = 1.0; g.setLineDash([3, 3]);
    g.beginPath(); g.moveTo(xCur, padT); g.lineTo(xCur, padT + plotH); g.stroke();
    g.setLineDash([]);

    // Operating markers
    const yPt = yOf(hCur.point.p0);
    const yLn = yOf(hCur.line.p0);
    for (const [py, col] of [[yPt, hCur.point.pass ? C.info : C.fail], [yLn, hCur.line.pass ? C.accent : C.fail]]) {
      g.fillStyle = C.paper;
      g.beginPath(); g.arc(xCur, py, 5.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = col; g.lineWidth = 2.2; g.stroke();
      g.fillStyle = col;
      g.beginPath(); g.arc(xCur, py, 2.4, 0, Math.PI * 2); g.fill();
    }
    g.restore();

    // Labels
    labelOnPatch(g, `p_allow = ${fmtInt(ctState.pAllow)} MPa`, padL + plotW - 6, yAllow - 10, C.fail, C, 'right', `600 10px ${MONO}`);
    const lblAlign = xCur > padL + plotW * 0.65 ? 'right' : 'left';
    const dx = lblAlign === 'right' ? -10 : 10;
    labelOnPatch(g, `Point ${fmtInt(hCur.point.p0)} MPa`, xCur + dx, Math.max(padT + 14, yPt - 12),
      hCur.point.pass ? C.info : C.fail, C, lblAlign, `600 10.5px ${MONO}`);
    labelOnPatch(g, `Line ${fmtInt(hCur.line.p0)} MPa`, xCur + dx, Math.min(padT + plotH - 14, yLn + 14),
      hCur.line.pass ? C.accent : C.fail, C, lblAlign, `600 10.5px ${MONO}`);

    const ctLeg = w < 460 ? 'Blue: Point  ·  Emerald: Line' : 'Blue: Point (sphere/flat)   ·   Emerald: Line (cylinder/flat)';
    labelOnPatch(g, ctLeg, padL + 6, 13, C.soft, C, 'left', `500 10px ${MONO}`);
  }

  function drawContactPatches(hCur) {
    const env = prepCanvas('fig-ct-patch');
    if (!env) return;
    const { g, w, h, C } = env;

    // Two side-by-side bays sharing the EXACT same mm-to-px scale!
    const midX = w * 0.44;
    const bay1Cx = midX * 0.5;
    const bay2Cx = midX + (w - midX) * 0.5;
    const cy = h * 0.52;

    // Vertical divider
    g.strokeStyle = C.dim;
    g.lineWidth = 1;
    g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(midX, 16); g.lineTo(midX, h - 16); g.stroke();
    g.setLineDash([]);

    // Shared mm scale so the rectangle length L and circle diameter 2a are to relative scale
    const maxLenMm = Math.max(hCur.line.length, hCur.point.diameter * 2.5, 4);
    const maxW2 = (w - midX) * 0.72;
    const maxH = h * 0.50;
    const pxPerMm = Math.min(maxW2 / maxLenMm, maxH / Math.max(hCur.point.diameter, hCur.line.width, 1.5));

    // Left bay: Circular point contact patch (diameter 2a)
    const rPx = Math.max(4, hCur.point.a * pxPerMm);
    g.save();
    drawCenterline(g, bay1Cx - Math.max(rPx + 18, 30), cy, bay1Cx + Math.max(rPx + 18, 30), cy, C);
    drawCenterline(g, bay1Cx, cy - Math.max(rPx + 16, 26), bay1Cx, cy + Math.max(rPx + 16, 26), C);
    g.beginPath();
    g.arc(bay1Cx, cy, rPx, 0, Math.PI * 2);
    g.fillStyle = hCur.point.pass ? C.infoBg : C.failBg;
    g.fill();
    g.strokeStyle = hCur.point.pass ? C.info : C.fail;
    g.lineWidth = 2.0;
    g.stroke();
    g.restore();

    labelOnPatch(g, w < 460 ? 'POINT (CIRCLE)' : 'POINT PATCH (CIRCLE)', bay1Cx, 18, C.soft, C, 'center', `600 10.5px ${MONO}`);
    labelOnPatch(g, `2a = ${fmt(hCur.point.diameter, 3)} mm`, bay1Cx, h - 32,
      hCur.point.pass ? C.info : C.fail, C, 'center', `600 11px ${MONO}`);
    labelOnPatch(g, `A = ${fmt(hCur.point.area, 3)} mm²`, bay1Cx, h - 14, C.dim, C, 'center', `500 10px ${MONO}`);

    // Right bay: Rectangular line contact strip (L wide × 2b tall) at SAME pxPerMm scale
    const stripW = Math.max(12, hCur.line.length * pxPerMm);
    const stripHReal = hCur.line.width * pxPerMm;
    const stripH = Math.max(2.5, stripHReal); // keep visible hairline if very thin
    g.save();
    drawCenterline(g, bay2Cx - stripW / 2 - 14, cy, bay2Cx + stripW / 2 + 14, cy, C);
    drawCenterline(g, bay2Cx, cy - 28, bay2Cx, cy + 28, C);
    g.fillStyle = hCur.line.pass ? C.okBg : C.failBg;
    g.fillRect(bay2Cx - stripW / 2, cy - stripH / 2, stripW, stripH);
    g.strokeStyle = hCur.line.pass ? C.accent : C.fail;
    g.lineWidth = 1.8;
    g.strokeRect(bay2Cx - stripW / 2, cy - stripH / 2, stripW, stripH);

    // Length dimension bracket below strip
    const dimY = cy + Math.max(stripH / 2 + 16, 22);
    drawDoubleArrow(g, bay2Cx - stripW / 2, dimY, bay2Cx + stripW / 2, dimY, C.dim, 1.1, 5);
    g.restore();

    labelOnPatch(g, w < 460 ? 'LINE (SAME SCALE)' : 'LINE PATCH (RECTANGLE · SAME SCALE)', bay2Cx, 18, C.soft, C, 'center', `600 10.5px ${MONO}`);
    labelOnPatch(g, `L = ${fmt(hCur.line.length, 1)} mm × 2b = ${fmt(hCur.line.width, 3)} mm`, bay2Cx, h - 32,
      hCur.line.pass ? C.accent : C.fail, C, 'center', `600 11px ${MONO}`);
    const note2b = stripHReal < 2.5 ? ' · 2b min-line clamped' : '';
    labelOnPatch(g, `A = ${fmt(hCur.line.area, 2)} mm² (${fmt(hCur.areaRatio, 1)}× point)${note2b}`,
      bay2Cx, h - 14, C.dim, C, 'center', `500 10px ${MONO}`);
  }

  document.querySelectorAll('[data-cpreset]').forEach(btn => {
    btn.addEventListener('click', () => {
      Object.assign(ctState, CT_PRESETS[Number(btn.dataset.cpreset)]);
      document.querySelectorAll('[data-cpreset]').forEach(b => b.classList.toggle('active', b === btn));
      syncCtControls(); updateContactUI();
    });
  });
  [['in-cF', 'F'], ['in-cR', 'R'], ['in-cL', 'L'], ['in-cAllow', 'pAllow'],
    ['in-cE1', 'E1GPa'], ['in-cNu1', 'nu1'], ['in-cE2', 'E2GPa'], ['in-cNu2', 'nu2']].forEach(([id, key]) => {
    $(id).addEventListener('input', e => {
      const val = Number(e.target.value);
      if (!Number.isFinite(val) || val <= 0) return;
      if ((key === 'nu1' || key === 'nu2') && val >= 0.49) return;
      ctState[key] = val;
      document.querySelectorAll('[data-cpreset]').forEach(b => b.classList.remove('active'));
      updateContactUI();
    });
  });

  /* ==========================================================================
     GLOBAL REDRAW & INIT
     ========================================================================== */
  function redrawActive() {
    if (activeView === 'types') updateTypesUI();
    else if (activeView === 'kinematics') updateKinUI();
    else if (activeView === 'life') updateLifeUI();
    else if (activeView === 'contact') updateContactUI();
  }

  window.addEventListener('resize', () => {
    if (renderer3d) renderer3d.refreshPalette();
    redrawActive();
  });

  // Initial sync & render
  init3DStage();
  syncKinControls();
  syncLifeControls();
  syncCtControls();
  updateTypesUI();
  updateKinUI();
  updateLifeUI();
  updateContactUI();
  ensureAnimLoop();
})();
