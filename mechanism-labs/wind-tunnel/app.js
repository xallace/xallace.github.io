/* Wind Tunnel Lab · UI, interactive canvases & trial notebook.
   Pure physics lives in model.js (window.WindTunnelModel).
   All colours are read from /design/xallace-ui.css tokens via getComputedStyle. */
(function () {
  'use strict';

  const M = window.WindTunnelModel;
  const S3D = window.WindTunnel3D;
  const MONO = '"Iosevka Charon Mono", ui-monospace, monospace';
  const SUB = '"Iosevka Charon", ui-sans-serif, sans-serif';
  const STORAGE_KEY = 'wind-tunnel-lab-trials-v1';

  /* ---------- formatting helpers (real minus sign U+2212) ---------- */
  function fmt(v, d = 2) {
    if (!Number.isFinite(v)) return '—';
    const clean = Math.abs(v) < Math.pow(10, -(d + 2)) ? 0 : v;
    return clean.toFixed(d).replace('-', '\u2212');
  }
  function fmtSigned(v, d = 2) {
    if (!Number.isFinite(v)) return '—';
    const clean = Math.abs(v) < Math.pow(10, -(d + 2)) ? 0 : v;
    if (clean > 0) return '+' + clean.toFixed(d);
    return clean.toFixed(d).replace('-', '\u2212');
  }
  function fmtSci(v, d = 2) {
    if (!Number.isFinite(v) || v === 0) return '0';
    const exp = Math.floor(Math.log10(Math.abs(v)));
    const mant = v / Math.pow(10, exp);
    const supMap = { '-': '\u207b', '0': '\u2070', '1': '\u00b9', '2': '\u00b2', '3': '\u00b3', '4': '\u2074', '5': '\u2075', '6': '\u2076', '7': '\u2077', '8': '\u2078', '9': '\u2079' };
    const sup = String(exp).split('').map(c => supMap[c] || c).join('');
    return `${fmt(mant, d)} \u00d7 10${sup}`;
  }
  function fmtPower(W) {
    if (W >= 1e6) return `${fmt(W / 1e6, 2)} MW`;
    if (W >= 1000) return `${fmt(W / 1000, 2)} kW`;
    return `${fmt(W, 0)} W`;
  }
  function fmtPressure(Pa) {
    if (Math.abs(Pa) >= 10000) return `${fmt(Pa / 1000, 2)} kPa`;
    return `${fmt(Pa, 1)} Pa`;
  }

  /* ---------- CSS token palette reader ---------- */
  function readTokens() {
    const cs = getComputedStyle(document.documentElement);
    const g = name => cs.getPropertyValue(name).trim();
    return {
      paper: g('--draw-paper'),
      grid: g('--draw-grid'),
      ink: g('--draw-ink'),
      inkSoft: g('--draw-ink-soft'),
      dim: g('--draw-dim'),
      partFill: g('--draw-part-fill'),
      panel: g('--bg-panel'),
      card: g('--bg-card-solid'),
      border: g('--border'),
      borderSoft: g('--border-soft'),
      accent: g('--accent'),
      accentRgb: g('--accent-rgb'),
      accentSoft: g('--accent-soft'),
      accentLine: g('--accent-line'),
      ok: g('--st-ok'),
      okBg: g('--ok-bg'),
      fail: g('--st-fail'),
      failBg: g('--fail-bg'),
      warn: g('--st-warn'),
      warnBg: g('--warn-bg'),
      info: g('--st-info'),
      infoBg: g('--info-bg')
    };
  }
  let T = readTokens();

  function accentAlpha(a) {
    return `rgba(${T.accentRgb}, ${a})`;
  }

  /* ---------- canvas helpers ---------- */
  function setupCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function drawGrid(ctx, w, h, step = 28) {
    ctx.fillStyle = T.paper;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step; x < w; x += step) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); }
    for (let y = step; y < h; y += step) { ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); }
    ctx.stroke();
  }

  function drawLabelPatch(ctx, text, x, y, opts = {}) {
    const size = opts.size || 11;
    const font = `${opts.weight || 600} ${size}px ${opts.sub ? SUB : MONO}`;
    ctx.save();
    ctx.font = font;
    const padX = opts.padX ?? 4;
    const padY = opts.padY ?? 2;
    const tw = ctx.measureText(text).width;
    const align = opts.align || 'center';
    let rx = x - tw / 2 - padX;
    if (align === 'left') rx = x - padX;
    else if (align === 'right') rx = x - tw - padX;
    const ry = y - size * 0.56 - padY;
    const rw = tw + padX * 2;
    const rh = size * 1.15 + padY * 2;
    ctx.fillStyle = opts.bg || T.paper;
    ctx.fillRect(rx, ry, rw, rh);
    if (opts.border) {
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
    }
    ctx.fillStyle = opts.color || T.ink;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawCenterLine(ctx, x1, y1, x2, y2) {
    ctx.save();
    ctx.strokeStyle = T.dim;
    ctx.lineWidth = 1;
    ctx.setLineDash([12, 4, 2, 4]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  function drawArrow(ctx, x1, y1, x2, y2, color, lw = 2.2, headLen = 9) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ang = Math.atan2(dy, dx);
    const hl = Math.min(headLen, len * 0.45);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2 - Math.cos(ang) * hl * 0.75, y2 - Math.sin(ang) * hl * 0.75);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - hl * Math.cos(ang - 0.36), y2 - hl * Math.sin(ang - 0.36));
    ctx.lineTo(x2 - hl * Math.cos(ang + 0.36), y2 - hl * Math.sin(ang + 0.36));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHatchClip(ctx, drawPathFn, bounds, spacing = 7) {
    ctx.save();
    drawPathFn();
    ctx.clip();
    ctx.fillStyle = T.partFill;
    ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
    ctx.strokeStyle = T.dim;
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const diag = bounds.w + bounds.h;
    for (let d = -bounds.h; d <= diag; d += spacing) {
      ctx.moveTo(bounds.x + d, bounds.y);
      ctx.lineTo(bounds.x + d - bounds.h, bounds.y + bounds.h);
    }
    ctx.stroke();
    ctx.restore();
  }

  function setVerdict(id, cls, val, sub) {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'verdict-cell ' + cls;
    el.querySelector('.v-value').textContent = val;
    el.querySelector('.v-sub').textContent = sub;
  }

  /* ---------- app state ---------- */
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = {
    view: 'circuit',
    playing: !prefersReduced,
    animPhase: 0,
    circuit: {
      type: 'closed',
      mode: '3d',
      cutaway: true,
      camClosed: { yaw: -0.34, pitch: 0.58 },
      camOpen: { yaw: -0.36, pitch: 0.28 },
      U: 40,
      CR: 9,
      ADR: 3,
      Tdeg: 15,
      At: 1.0,
      selectedPart: 'test',
      hoverPart: null
    },
    balance: {
      mode: '3d',
      cam: { yaw: -0.34, pitch: 0.24 },
      U: 30,
      alphaDeg: 5,
      xref: 0.25,
      cMm: 200,
      bMm: 1000,
      CD0: 0.01,
      e: 0.9,
      CLmax: 1.2,
      rho: 1.225,
      trials: [],
      selA: null,
      selB: null
    },
    similarity: {
      n: 10,
      Up: 30,
      Lp: 2.0,
      k: 1,
      Tdeg: 15
    },
    nozzle: {
      mode: '3d',
      cam: { yaw: -0.26, pitch: 0.22 },
      Ae: 1.6875,
      Ain: 2.5,
      branch: 'sup'
    }
  };

  /* ---------- tabs ---------- */
  const tabBtns = [...document.querySelectorAll('.tab-btn[data-view]')];
  const views = [...document.querySelectorAll('.view')];
  function switchView(name) {
    state.view = name;
    tabBtns.forEach(b => {
      const on = b.dataset.view === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    views.forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
    renderActive();
  }
  tabBtns.forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));

  /* ---------- play/pause sync across animated tabs ---------- */
  const playButtons = [
    document.getElementById('btn-cir-play'),
    document.getElementById('btn-bal-play'),
    document.getElementById('btn-noz-play')
  ].filter(Boolean);

  function syncPlayButtons() {
    playButtons.forEach(btn => {
      btn.textContent = state.playing ? 'Pause' : 'Play';
      btn.setAttribute('aria-pressed', state.playing ? 'true' : 'false');
      btn.classList.toggle('active', state.playing);
    });
  }
  playButtons.forEach(btn => btn.addEventListener('click', () => {
    state.playing = !state.playing;
    syncPlayButtons();
    if (state.playing) {
      lastTs = performance.now();
      ensureRaf();
    }
  }));
  syncPlayButtons();

  /* ---------- reusable 3D orbit controls helper ---------- */
  function attachOrbitControls(canvas, cfg) {
    let drag = null;
    const clampVal = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    function applyYaw(delta) {
      const cam = cfg.getCam();
      const lim = cfg.yawLimits ? cfg.yawLimits() : null;
      cam.yaw = lim ? clampVal(cam.yaw + delta, lim[0], lim[1]) : (cam.yaw + delta);
      cfg.redraw();
    }
    function applyPitch(delta) {
      const cam = cfg.getCam();
      const lim = cfg.pitchLimits ? cfg.pitchLimits() : [-0.45, 0.85];
      cam.pitch = clampVal(cam.pitch + delta, lim[0], lim[1]);
      cfg.redraw();
    }
    function resetCamera() {
      const cam = cfg.getCam();
      const def = cfg.getDefault();
      cam.yaw = def.yaw;
      cam.pitch = def.pitch;
      cfg.redraw();
    }

    canvas.addEventListener('pointerdown', ev => {
      if (drag || ev.button !== 0) return;
      const in3d = cfg.is3D();
      if (in3d && cfg.inRegion && !cfg.inRegion(ev)) return;
      drag = {
        id: ev.pointerId,
        x: ev.clientX,
        y: ev.clientY,
        startX: ev.clientX,
        startY: ev.clientY,
        moved: false,
        canOrbit: in3d
      };
      if (in3d) {
        canvas.classList.add('dragging');
        try { canvas.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
      }
    });

    canvas.addEventListener('pointermove', ev => {
      if (drag && drag.id === ev.pointerId) {
        if (Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) > 4) drag.moved = true;
        if (drag.moved && drag.canOrbit) {
          applyYaw((ev.clientX - drag.x) * 0.008);
          applyPitch((ev.clientY - drag.y) * 0.0065);
        }
        drag.x = ev.clientX;
        drag.y = ev.clientY;
        return;
      }
      if (cfg.onHover) cfg.onHover(ev);
    });

    function endDrag(ev, isCancel) {
      if (!drag || (ev && drag.id !== ev.pointerId)) return;
      const wasMoved = drag.moved;
      drag = null;
      canvas.classList.remove('dragging');
      if (!isCancel && !wasMoved && cfg.onClick && ev) {
        cfg.onClick(ev);
      }
    }
    canvas.addEventListener('pointerup', ev => endDrag(ev, false));
    canvas.addEventListener('pointercancel', ev => endDrag(ev, true));
    canvas.addEventListener('lostpointercapture', () => {
      drag = null;
      canvas.classList.remove('dragging');
    });

    canvas.addEventListener('dblclick', ev => {
      if (!cfg.is3D()) return;
      if (cfg.inRegion && !cfg.inRegion(ev)) return;
      resetCamera();
    });

    canvas.addEventListener('wheel', ev => {
      if (!cfg.is3D()) return;
      if (cfg.inRegion && !cfg.inRegion(ev)) return;
      ev.preventDefault();
      const raw = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
      applyYaw(Math.sign(raw) * Math.min(0.14, Math.abs(raw) * 0.0014));
    }, { passive: false });

    canvas.addEventListener('keydown', ev => {
      if (!cfg.is3D()) return;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(ev.key)) return;
      ev.preventDefault();
      if (ev.key === 'Home') resetCamera();
      else if (ev.key === 'ArrowLeft') applyYaw(-0.14);
      else if (ev.key === 'ArrowRight') applyYaw(0.14);
      else if (ev.key === 'ArrowUp') applyPitch(-0.09);
      else if (ev.key === 'ArrowDown') applyPitch(0.09);
    });

    if (cfg.btnLeft) cfg.btnLeft.addEventListener('click', () => applyYaw(-0.18));
    if (cfg.btnRight) cfg.btnRight.addEventListener('click', () => applyYaw(0.18));
    if (cfg.btnReset) cfg.btnReset.addEventListener('click', resetCamera);

    return { resetCamera };
  }

  /* =========================================================================
     TAB 1 · CIRCUIT
     ========================================================================= */
  const CIRCUIT_PRESETS = [
    { type: 'closed', U: 40, CR: 9, ADR: 3, Tdeg: 15, At: 1.0 },
    { type: 'open',   U: 35, CR: 6, ADR: 2.5, Tdeg: 20, At: 0.5 },
    { type: 'closed', U: 115, CR: 9, ADR: 3.5, Tdeg: 15, At: 1.5 }
  ];

  const CIRCUIT_PARTS = [
    { id: 'settling',    num: '01', name: 'Settling chamber', short: 'Honeycomb & screens' },
    { id: 'contraction', num: '02', name: 'Contraction',      short: 'Accelerates flow by CR' },
    { id: 'test',        num: '03', name: 'Test section',     short: 'Model & Pitot taps' },
    { id: 'diffuser',    num: '04', name: 'Diffuser',         short: 'Pressure recovery' },
    { id: 'fan',         num: '05', name: 'Fan & drive',      short: 'Restores total pressure' },
    { id: 'return',      num: '06', name: 'Return & vanes',   short: 'Closed loop / exhaust' }
  ];

  let circuitHitZones = [];
  let circuit3DHits = [];
  const circuitParticles = Array.from({ length: 36 }, (_, i) => ({
    s: (i / 36),
    lane: [-0.52, 0, 0.52][i % 3]
  }));

  function circuitMetrics() {
    const c = state.circuit;
    return M.circuit({
      U: c.U,
      CR: c.CR,
      ADR: c.ADR,
      T: c.Tdeg + 273.15,
      p: M.P_STD,
      At: c.At,
      circuit: c.type
    });
  }

  function partExplanation(id, r) {
    const c = state.circuit;
    const isClosed = c.type === 'closed';
    switch (id) {
      case 'settling':
        return {
          title: '01 · Settling chamber (honeycomb & screens)',
          meta: `U₁ = ${fmt(r.U1, 2)} m/s · A₁/A₂ = ${fmt(c.CR, 1)}`,
          text: `Wide low-speed chamber housing a honeycomb flow straightener and fine mesh screens to remove swirl and damp turbulence. Placing screens at low speed U₁ = U/CR cuts their total-pressure loss by 1/CR² (currently K_scr/CR² = ${fmt(r.K.screens, 4)}).`
        };
      case 'contraction':
        return {
          title: '02 · Contraction nozzle',
          meta: `CR = ${fmt(c.CR, 1)} · ideal Δp₁₂ = ${fmtPressure(r.dp12)}`,
          text: `Smoothly converges area from A₁ to A₂, accelerating air from ${fmt(r.U1, 2)} m/s to ${fmt(c.U, 1)} m/s while flattening the mean velocity profile and stretching axial turbulence. The static-pressure drop p₁ − p₂ is used to infer test-section speed via Bernoulli's equation.`
        };
      case 'test':
        return {
          title: '03 · Test section & model mount',
          meta: `U = ${fmt(c.U, 1)} m/s · Ma = ${fmt(r.Ma, 3)} · q = ${fmtPressure(r.q)}`,
          text: `Constant-area working section (Aₜ = ${fmt(c.At, 1)} m²) where the model sits on a force balance under uniform, low-turbulence airflow. Static wall taps and a Pitot probe monitor dynamic pressure q = ½ρU² and unit Reynolds number ${fmtSci(r.reUnit, 2)} /m.`
        };
      case 'diffuser':
        return {
          title: '04 · Diffuser',
          meta: `ADR = ${fmt(c.ADR, 2)} · U₃ = ${fmt(r.U3, 2)} m/s`,
          text: `Gradually expands cross-sectional area after the test section to decelerate the flow and recover static pressure before the fan or exhaust. A gentle divergence angle avoids boundary-layer separation while cutting downstream duct and exhaust kinetic-energy losses.`
        };
      case 'fan':
        return {
          title: '05 · Drive fan & nacelle',
          meta: `P_air ≈ ${fmtPower(r.fanPower)} · K = ${fmt(r.K.total, 3)}`,
          text: `Supplies the total-pressure rise Δp₀ = K·q needed to overcome circuit friction, screens, corners, and diffuser losses. Because jet kinetic flux scales with U³, required fan power grows roughly with the cube of test-section speed (energy ratio ER = ${fmt(r.energyRatio, 2)}).`
        };
      case 'return':
        return isClosed
          ? {
              title: '06 · Return duct & corner turning vanes',
              meta: `Closed-return · K_exhaust = 0`,
              text: `Four mitered 90° corners fitted with cambered turning-vane cascades guide the air smoothly around the closed loop back to the settling chamber without large separation eddies. Recirculating the stream avoids throwing away the diffuser exit jet's kinetic energy.`
            }
          : {
              title: '06 · Atmospheric exhaust (open-circuit mode)',
              meta: `Open-circuit · K_exhaust = 1/ADR² = ${fmt(r.K.exhaust, 3)}`,
              text: `In an open-circuit tunnel there is no return duct or turning-vane loop: air is drawn from the room and discharged after the diffuser. The kinetic energy of the exhaust jet at U₃ = ${fmt(r.U3, 2)} m/s is lost to the atmosphere, raising total loss K to ${fmt(r.K.total, 3)}.`
            };
      default:
        return { title: '', meta: '', text: '' };
    }
  }

  function buildPartKey() {
    const grid = document.getElementById('part-key-grid');
    grid.innerHTML = '';
    CIRCUIT_PARTS.forEach(p => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'part-key-btn';
      btn.dataset.part = p.id;
      btn.innerHTML = `<span class="pk-num">${p.num}</span><span class="pk-name">${p.name}</span>`;
      btn.addEventListener('click', () => {
        state.circuit.selectedPart = p.id;
        updatePartKeyUI();
        drawCircuit();
      });
      btn.addEventListener('mouseenter', () => {
        state.circuit.hoverPart = p.id;
        updatePartKeyUI();
        drawCircuit();
      });
      btn.addEventListener('mouseleave', () => {
        state.circuit.hoverPart = null;
        updatePartKeyUI();
        drawCircuit();
      });
      grid.appendChild(btn);
    });
  }

  function updatePartKeyUI() {
    const activeId = state.circuit.hoverPart || state.circuit.selectedPart;
    const r = circuitMetrics();
    document.querySelectorAll('.part-key-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.part === activeId);
      if (btn.dataset.part === 'return') {
        btn.querySelector('.pk-name').textContent = state.circuit.type === 'closed' ? 'Return & vanes' : 'Open exhaust';
      }
    });
    const info = partExplanation(activeId, r);
    document.getElementById('part-detail-box').innerHTML =
      `<strong>${info.title}</strong><span class="part-detail-meta">${info.meta}</span><div style="margin-top:4px">${info.text}</div>`;
  }

  function updateCircuitUI() {
    const c = state.circuit;
    const r = circuitMetrics();
    document.getElementById('o-c-U').textContent = `${fmt(c.U, 0)} m/s`;
    document.getElementById('o-c-CR').textContent = `${fmt(c.CR, 1)} : 1`;
    document.getElementById('o-c-ADR').textContent = `${fmt(c.ADR, 2)} : 1`;
    document.getElementById('o-c-T').textContent = `${fmt(c.Tdeg, 0)} °C`;
    document.getElementById('o-c-At').textContent = `${fmt(c.At, 1)} m²`;

    document.getElementById('btn-cir-closed').classList.toggle('active', c.type === 'closed');
    document.getElementById('btn-cir-open').classList.toggle('active', c.type === 'open');
    const is3d = c.mode === '3d';
    const b3d = document.getElementById('btn-cir-3d');
    const b2d = document.getElementById('btn-cir-2d');
    const bCut = document.getElementById('btn-cir-cutaway');
    const orb = document.getElementById('cir-orbit-tools');
    if (b3d) { b3d.classList.toggle('active', is3d); b3d.setAttribute('aria-pressed', String(is3d)); }
    if (b2d) { b2d.classList.toggle('active', !is3d); b2d.setAttribute('aria-pressed', String(!is3d)); }
    if (bCut) {
      bCut.classList.toggle('active', is3d && c.cutaway);
      bCut.setAttribute('aria-pressed', String(c.cutaway));
      bCut.disabled = !is3d;
    }
    if (orb) orb.classList.toggle('hidden-orbit', !is3d);
    const figC = document.getElementById('fig-circuit');
    if (figC) figC.classList.toggle('is-3d', is3d);
    const lblC = document.getElementById('lbl-fig-circuit');
    if (lblC) {
      lblC.textContent = is3d
        ? `FIG. 1 · WIND TUNNEL CIRCUIT (3D ${c.cutaway ? 'CUTAWAY' : 'SHELL'})`
        : 'FIG. 1 · WIND TUNNEL CIRCUIT (2D SECTION)';
    }
    const hintC = document.getElementById('hint-circuit');
    if (hintC) {
      hintC.textContent = is3d
        ? 'Drag to orbit · Scroll or buttons to rotate · Double-click to reset · Marker speed ∝ U(x)'
        : 'Hover or click duct zones or part key below to inspect stations · Marker speed ∝ U(x)';
    }

    setVerdict(
      'v-c-ma',
      r.incompressibleOK ? 'pass' : 'warn',
      r.incompressibleOK ? `PASS · Ma ${fmt(r.Ma, 3)}` : `CHECK · Ma ${fmt(r.Ma, 3)}`,
      r.incompressibleOK ? `Ma < 0.30 (a = ${fmt(r.air.a, 1)} m/s)` : `Ma ≥ 0.30 · compressibility matters`
    );
    setVerdict(
      'v-c-q',
      'info',
      fmtPressure(r.q),
      `Δp₁₂ = ${fmtPressure(r.dp12)} ideal`
    );
    setVerdict(
      'v-c-re',
      'info',
      `${fmtSci(r.reUnit, 2)} /m`,
      `ρ = ${fmt(r.air.rho, 3)} kg/m³ · μ = ${fmtSci(r.air.mu, 2)}`
    );
    setVerdict(
      'v-c-pwr',
      'info',
      fmtPower(r.fanPower),
      `K = ${fmt(r.K.total, 3)} · ER = ${fmt(r.energyRatio, 2)}`
    );

    const rows = [
      ['Settling speed U₁ = U/CR', `${fmt(r.U1, 2)} m/s`],
      ['Test-section speed U₂ = U', `${fmt(c.U, 1)} m/s`],
      ['Diffuser exit speed U₃ = U/ADR', `${fmt(r.U3, 2)} m/s`],
      ['Mass flow ṁ = ρ·Aₜ·U', `${fmt(r.massFlow, 2)} kg/s`],
      ['Ideal Δp₁₂ = q(1 − 1/CR²)', fmtPressure(r.dp12)],
      ['Loss K_base (assumed)', fmt(r.K.base, 3)],
      ['Screen loss K_scr / CR²', fmt(r.K.screens, 4)],
      ['Exhaust loss (open only)', c.type === 'open' ? fmt(r.K.exhaust, 4) : '0 (closed loop)'],
      ['Total loss coeff. K', fmt(r.K.total, 4)],
      ['Test-section jet power ½ρAₜU³', fmtPower(r.jetPower)]
    ];
    document.getElementById('tbl-circuit').innerHTML = rows.map(([k, v]) =>
      `<tr><th>${k}</th><td>${v}</td></tr>`
    ).join('');

    updatePartKeyUI();
    drawCircuit();
  }

  function drawCircuit() {
    const canvas = document.getElementById('fig-circuit');
    if (!canvas || !canvas.offsetParent) return;
    const { ctx, w, h } = setupCanvas(canvas);
    drawGrid(ctx, w, h, 26);

    const c = state.circuit;
    const r = circuitMetrics();
    const activeId = c.hoverPart || c.selectedPart;
    circuitHitZones = [];
    circuit3DHits = [];

    if (c.mode === '3d' && S3D) {
      const cam = c.type === 'closed' ? c.camClosed : c.camOpen;
      const res = S3D.renderCircuit3D(ctx, { x: 0, y: 0, w, h }, c, r, state.animPhase, {
        cutaway: c.cutaway,
        yaw: cam.yaw,
        pitch: cam.pitch
      });
      circuit3DHits = res && res.hitTargets ? res.hitTargets : [];
      return;
    }

    if (c.type === 'closed') {
      drawClosedCircuit(ctx, w, h, c, r, activeId);
    } else {
      drawOpenCircuit(ctx, w, h, c, r, activeId);
    }
  }

  function addHitZone(id, x, y, w, h) {
    circuitHitZones.push({ id, x, y, w, h });
  }

  function drawClosedCircuit(ctx, w, h, c, r, activeId) {
    const padX = Math.max(36, w * 0.065);
    const leftX = padX + 26;
    const rightX = w - padX - 26;
    const spanX = rightX - leftX;

    const ht = Math.max(15, Math.min(25, h * 0.062));
    const h1 = ht * Math.min(2.25, Math.max(1.38, Math.sqrt(c.CR) * 0.72));
    const h3 = ht * Math.min(1.95, Math.max(1.22, Math.sqrt(c.ADR) * 0.92));

    const yTop = Math.max(h1 + 36, h * 0.30);
    const yBot = Math.min(h - h1 - 30, h * 0.75);

    const xSet0 = leftX + h1 * 0.85;
    const xSet1 = leftX + spanX * 0.27;
    const xCon1 = leftX + spanX * 0.41;
    const xTest1 = leftX + spanX * 0.62;
    const xDif1 = rightX - h3 * 0.85;

    const xFan1 = rightX - spanX * 0.14;
    const xFan0 = rightX - spanX * 0.30;

    // Helper for highlighting a part
    const isHi = id => activeId === id;
    const strokeCol = id => isHi(id) ? T.accent : T.ink;
    const strokeW = id => isHi(id) ? 2.4 : 1.7;

    // 1. Return loop background & corner ducting (Corners 1..4 + bottom return leg)
    const drawReturnPath = () => {
      // Corner 1 (top-right), vertical right leg, Corner 2 (bottom-right), bottom return leg, Corner 3 (bottom-left), vertical left leg, Corner 4 (top-left)
      ctx.beginPath();
      // Outer boundary clockwise from top-right of diffuser
      ctx.moveTo(xDif1, yTop - h3);
      ctx.lineTo(rightX + h3, yTop - h3);
      ctx.lineTo(rightX + h3, yBot + h3);
      ctx.lineTo(leftX - h1, yBot + h1);
      ctx.lineTo(leftX - h1, yTop - h1);
      ctx.lineTo(xSet0, yTop - h1);
      // Inner boundary counter-clockwise
      ctx.lineTo(xSet0, yTop + h1);
      ctx.lineTo(leftX + h1, yTop + h1);
      ctx.lineTo(leftX + h1, yBot - h1);
      ctx.lineTo(rightX - h3, yBot - h3);
      ctx.lineTo(rightX - h3, yTop + h3);
      ctx.lineTo(xDif1, yTop + h3);
      ctx.closePath();
    };
    ctx.save();
    drawReturnPath();
    ctx.fillStyle = isHi('return') ? accentAlpha(0.16) : T.partFill;
    ctx.fill();
    ctx.strokeStyle = strokeCol('return');
    ctx.lineWidth = strokeW('return');
    ctx.stroke();
    ctx.restore();

    // Hit zones for return legs & corners
    addHitZone('return', leftX - h1, yTop - h1, h1 * 2, yBot - yTop + h1 * 2);
    addHitZone('return', rightX - h3, yTop - h3, h3 * 2, yBot - yTop + h3 * 2);
    addHitZone('return', leftX + h1, yBot - h1, xFan0 - (leftX + h1), h1 * 2);

    // Mitered 45° corner turning vanes at all 4 corners
    const corners = [
      { cx: rightX, cy: yTop, r: h3, ax: -1, ay: -1, bx: 1, by: 1 }, // top-right (diag TL to BR)
      { cx: rightX, cy: yBot, r: h3, ax: -1, ay: 1,  bx: 1, by: -1 }, // bottom-right (diag BL to TR)
      { cx: leftX,  cy: yBot, r: h1, ax: -1, ay: -1, bx: 1, by: 1 }, // bottom-left
      { cx: leftX,  cy: yTop, r: h1, ax: -1, ay: 1,  bx: 1, by: -1 }  // top-left
    ];
    ctx.save();
    ctx.strokeStyle = isHi('return') ? T.accent : T.inkSoft;
    ctx.lineWidth = 1.25;
    corners.forEach((cn, idx) => {
      // Miter line dashed
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = T.dim;
      ctx.beginPath();
      ctx.moveTo(cn.cx + cn.ax * cn.r, cn.cy + cn.ay * cn.r);
      ctx.lineTo(cn.cx + cn.bx * cn.r, cn.cy + cn.by * cn.r);
      ctx.stroke();
      ctx.restore();
      // 4 turning vanes along miter diagonal
      for (let k = -1.5; k <= 1.5; k += 1) {
        const f = k / 2.2;
        const vx = cn.cx + f * cn.r * (cn.bx);
        const vy = cn.cy + f * cn.r * (cn.by);
        const sz = cn.r * 0.28;
        ctx.beginPath();
        if (idx === 0) { // top-right: flow right -> down
          ctx.moveTo(vx - sz, vy);
          ctx.quadraticCurveTo(vx, vy, vx, vy + sz);
        } else if (idx === 1) { // bottom-right: flow down -> left
          ctx.moveTo(vx, vy - sz);
          ctx.quadraticCurveTo(vx, vy, vx - sz, vy);
        } else if (idx === 2) { // bottom-left: flow left -> up
          ctx.moveTo(vx + sz, vy);
          ctx.quadraticCurveTo(vx, vy, vx, vy - sz);
        } else { // top-left: flow up -> right
          ctx.moveTo(vx, vy + sz);
          ctx.quadraticCurveTo(vx, vy, vx + sz, vy);
        }
        ctx.stroke();
      }
    });
    ctx.restore();

    // 2. Settling chamber (upper left)
    ctx.save();
    ctx.fillStyle = isHi('settling') ? accentAlpha(0.18) : T.partFill;
    ctx.fillRect(xSet0, yTop - h1, xSet1 - xSet0, h1 * 2);
    ctx.strokeStyle = strokeCol('settling');
    ctx.lineWidth = strokeW('settling');
    ctx.beginPath();
    ctx.moveTo(xSet0, yTop - h1); ctx.lineTo(xSet1, yTop - h1);
    ctx.moveTo(xSet0, yTop + h1); ctx.lineTo(xSet1, yTop + h1);
    ctx.stroke();
    // Honeycomb straightener + 2 mesh screens
    const hcX = xSet0 + (xSet1 - xSet0) * 0.24;
    const hcW = Math.max(8, (xSet1 - xSet0) * 0.16);
    ctx.strokeStyle = isHi('settling') ? T.accent : T.inkSoft;
    ctx.lineWidth = 1;
    ctx.strokeRect(hcX, yTop - h1 + 2, hcW, h1 * 2 - 4);
    for (let yy = yTop - h1 + 6; yy < yTop + h1 - 3; yy += 6) {
      ctx.beginPath(); ctx.moveTo(hcX, yy); ctx.lineTo(hcX + hcW, yy); ctx.stroke();
    }
    ctx.setLineDash([3, 3]);
    [0.58, 0.78].forEach(frac => {
      const sx = xSet0 + (xSet1 - xSet0) * frac;
      ctx.beginPath(); ctx.moveTo(sx, yTop - h1 + 2); ctx.lineTo(sx, yTop + h1 - 2); ctx.stroke();
    });
    ctx.restore();
    addHitZone('settling', xSet0, yTop - h1, xSet1 - xSet0, h1 * 2);

    // 3. Contraction (smooth cosine S-curve from h1 to ht)
    const drawConPath = () => {
      const steps = 28;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = xSet1 + u * (xCon1 - xSet1);
        const hh = ht + (h1 - ht) * 0.5 * (1 + Math.cos(Math.PI * u));
        if (i === 0) ctx.moveTo(x, yTop - hh); else ctx.lineTo(x, yTop - hh);
      }
      for (let i = steps; i >= 0; i--) {
        const u = i / steps;
        const x = xSet1 + u * (xCon1 - xSet1);
        const hh = ht + (h1 - ht) * 0.5 * (1 + Math.cos(Math.PI * u));
        ctx.lineTo(x, yTop + hh);
      }
      ctx.closePath();
    };
    ctx.save();
    drawConPath();
    ctx.fillStyle = isHi('contraction') ? accentAlpha(0.18) : T.partFill;
    ctx.fill();
    ctx.strokeStyle = strokeCol('contraction');
    ctx.lineWidth = strokeW('contraction');
    ctx.stroke();
    ctx.restore();
    addHitZone('contraction', xSet1, yTop - h1, xCon1 - xSet1, h1 * 2);

    // 4. Test section + mounted model
    ctx.save();
    ctx.fillStyle = isHi('test') ? accentAlpha(0.18) : T.partFill;
    ctx.fillRect(xCon1, yTop - ht, xTest1 - xCon1, ht * 2);
    ctx.strokeStyle = strokeCol('test');
    ctx.lineWidth = strokeW('test');
    ctx.beginPath();
    ctx.moveTo(xCon1, yTop - ht); ctx.lineTo(xTest1, yTop - ht);
    ctx.moveTo(xCon1, yTop + ht); ctx.lineTo(xTest1, yTop + ht);
    ctx.stroke();
    // Airfoil model & vertical strut inside test section
    const mx = 0.5 * (xCon1 + xTest1);
    const mc = Math.min(44, (xTest1 - xCon1) * 0.36);
    ctx.strokeStyle = isHi('test') ? T.accent : T.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(mx, yTop + 2);
    ctx.lineTo(mx, yTop + ht + 7);
    ctx.stroke();
    drawMiniAirfoil(ctx, mx, yTop, mc, 6, isHi('test') ? T.accent : T.ink);
    ctx.restore();
    addHitZone('test', xCon1, yTop - ht - 6, xTest1 - xCon1, ht * 2 + 12);

    // 5. Diffuser (ht -> h3)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xTest1, yTop - ht);
    ctx.lineTo(xDif1, yTop - h3);
    ctx.lineTo(xDif1, yTop + h3);
    ctx.lineTo(xTest1, yTop + ht);
    ctx.closePath();
    ctx.fillStyle = isHi('diffuser') ? accentAlpha(0.18) : T.partFill;
    ctx.fill();
    ctx.strokeStyle = strokeCol('diffuser');
    ctx.lineWidth = strokeW('diffuser');
    ctx.stroke();
    ctx.restore();
    addHitZone('diffuser', xTest1, yTop - h3, xDif1 - xTest1, h3 * 2);

    // 6. Drive fan on the lower return leg (right -> left flow)
    const fanCx = 0.5 * (xFan0 + xFan1);
    const fanT = (rightX - fanCx) / (rightX - leftX);
    const hFan = h3 + (h1 - h3) * fanT;
    ctx.save();
    ctx.fillStyle = isHi('fan') ? accentAlpha(0.24) : T.card;
    ctx.fillRect(xFan0, yBot - hFan + 2, xFan1 - xFan0, (hFan - 2) * 2);
    ctx.strokeStyle = strokeCol('fan');
    ctx.lineWidth = strokeW('fan');
    ctx.strokeRect(xFan0, yBot - hFan, xFan1 - xFan0, hFan * 2);
    drawFanAssembly(ctx, fanCx, yBot, (xFan1 - xFan0) * 0.42, hFan * 0.86, state.animPhase * (0.6 + c.U / 22), isHi('fan') ? T.accent : T.ink);
    ctx.restore();
    addHitZone('fan', xFan0, yBot - hFan - 4, xFan1 - xFan0, hFan * 2 + 8);

    // Centreline along upper and lower legs
    drawCenterLine(ctx, leftX, yTop, rightX, yTop);
    drawCenterLine(ctx, leftX, yBot, rightX, yBot);
    drawCenterLine(ctx, leftX, yTop, leftX, yBot);
    drawCenterLine(ctx, rightX, yTop, rightX, yBot);

    // Animated flow markers around closed loop
    const loopPts = buildClosedLoopSampler({
      leftX, rightX, yTop, yBot, xSet0, xSet1, xCon1, xTest1, xDif1, h1, ht, h3, CR: c.CR, ADR: c.ADR
    });
    drawLoopParticles(ctx, loopPts);

    // Clean station callouts (outside walls, on --draw-paper patches)
    const compact = w < 520;
    const topLblY = Math.max(15, yTop - h1 - 15);
    const botLblY = Math.min(h - 13, yBot + h1 + 15);
    drawLabelPatch(ctx, compact ? `1·SET ${fmt(r.U1, 1)}` : `1 · SETTLING  U₁=${fmt(r.U1, 1)} m/s`, 0.5 * (xSet0 + xSet1), topLblY, { size: compact ? 9.5 : 10, color: isHi('settling') ? T.accent : T.inkSoft });
    drawLabelPatch(ctx, compact ? `2·TEST ${fmt(c.U, 0)} m/s` : `2 · TEST  U=${fmt(c.U, 0)} m/s`, 0.5 * (xCon1 + xTest1), Math.max(15, yTop - ht - 18), { size: compact ? 9.5 : 10, color: T.accent });
    drawLabelPatch(ctx, compact ? `3·DIF ${fmt(r.U3, 1)}` : `3 · DIFFUSER  U₃=${fmt(r.U3, 1)} m/s`, 0.5 * (xTest1 + xDif1), topLblY, { size: compact ? 9.5 : 10, color: isHi('diffuser') ? T.accent : T.inkSoft });
    drawLabelPatch(ctx, `CR ${fmt(c.CR, 1)}:1`, 0.5 * (xSet1 + xCon1), yTop + h1 + 14, { size: compact ? 9.5 : 10, color: isHi('contraction') ? T.accent : T.dim });
    drawLabelPatch(ctx, `DRIVE FAN`, fanCx, botLblY, { size: compact ? 9.5 : 10, color: isHi('fan') ? T.accent : T.inkSoft });
    drawLabelPatch(ctx, compact ? `RETURN & VANES` : `RETURN DUCT & TURNING VANES`, leftX + spanX * 0.32, botLblY, { size: compact ? 9.5 : 10, color: isHi('return') ? T.accent : T.inkSoft });
  }

  function drawOpenCircuit(ctx, w, h, c, r, activeId) {
    const padX = Math.max(26, w * 0.045);
    const xIn = padX + 22;
    const xEx = w - padX - 48;
    const spanX = xEx - xIn;
    const yMid = h * 0.50;

    const ht = Math.max(22, Math.min(34, h * 0.095));
    const h1 = ht * Math.min(2.65, Math.max(1.45, Math.sqrt(c.CR) * 0.78));
    const h3 = ht * Math.min(2.25, Math.max(1.25, Math.sqrt(c.ADR) * 0.96));

    const xSet1 = xIn + spanX * 0.22;
    const xCon1 = xIn + spanX * 0.40;
    const xTest1 = xIn + spanX * 0.62;
    const xDif1 = xIn + spanX * 0.87;
    const xFan1 = xEx;

    const isHi = id => activeId === id;
    const strokeCol = id => isHi(id) ? T.accent : T.ink;
    const strokeW = id => isHi(id) ? 2.4 : 1.8;

    // 1. Bell-mouth intake + settling chamber
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xIn - 18, yMid - h1 - 16);
    ctx.quadraticCurveTo(xIn - 6, yMid - h1, xIn + 8, yMid - h1);
    ctx.lineTo(xSet1, yMid - h1);
    ctx.lineTo(xSet1, yMid + h1);
    ctx.lineTo(xIn + 8, yMid + h1);
    ctx.quadraticCurveTo(xIn - 6, yMid + h1, xIn - 18, yMid + h1 + 16);
    ctx.closePath();
    ctx.fillStyle = isHi('settling') ? accentAlpha(0.18) : T.partFill;
    ctx.fill();
    ctx.strokeStyle = strokeCol('settling');
    ctx.lineWidth = strokeW('settling');
    ctx.beginPath();
    ctx.moveTo(xIn - 18, yMid - h1 - 16);
    ctx.quadraticCurveTo(xIn - 6, yMid - h1, xIn + 8, yMid - h1);
    ctx.lineTo(xSet1, yMid - h1);
    ctx.moveTo(xIn - 18, yMid + h1 + 16);
    ctx.quadraticCurveTo(xIn - 6, yMid + h1, xIn + 8, yMid + h1);
    ctx.lineTo(xSet1, yMid + h1);
    ctx.stroke();

    // Honeycomb & screens
    const hcX = xIn + (xSet1 - xIn) * 0.26;
    const hcW = Math.max(10, (xSet1 - xIn) * 0.16);
    ctx.strokeStyle = isHi('settling') ? T.accent : T.inkSoft;
    ctx.lineWidth = 1;
    ctx.strokeRect(hcX, yMid - h1 + 3, hcW, h1 * 2 - 6);
    for (let yy = yMid - h1 + 8; yy < yMid + h1 - 4; yy += 7) {
      ctx.beginPath(); ctx.moveTo(hcX, yy); ctx.lineTo(hcX + hcW, yy); ctx.stroke();
    }
    ctx.setLineDash([3, 3]);
    [0.62, 0.80].forEach(frac => {
      const sx = xIn + (xSet1 - xIn) * frac;
      ctx.beginPath(); ctx.moveTo(sx, yMid - h1 + 3); ctx.lineTo(sx, yMid + h1 - 3); ctx.stroke();
    });
    ctx.restore();
    addHitZone('settling', xIn - 16, yMid - h1 - 10, (xSet1 - xIn) + 16, h1 * 2 + 20);

    // 2. Contraction
    ctx.save();
    const steps = 28;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = xSet1 + u * (xCon1 - xSet1);
      const hh = ht + (h1 - ht) * 0.5 * (1 + Math.cos(Math.PI * u));
      if (i === 0) ctx.moveTo(x, yMid - hh); else ctx.lineTo(x, yMid - hh);
    }
    for (let i = steps; i >= 0; i--) {
      const u = i / steps;
      const x = xSet1 + u * (xCon1 - xSet1);
      const hh = ht + (h1 - ht) * 0.5 * (1 + Math.cos(Math.PI * u));
      ctx.lineTo(x, yMid + hh);
    }
    ctx.closePath();
    ctx.fillStyle = isHi('contraction') ? accentAlpha(0.18) : T.partFill;
    ctx.fill();
    ctx.strokeStyle = strokeCol('contraction');
    ctx.lineWidth = strokeW('contraction');
    ctx.stroke();
    ctx.restore();
    addHitZone('contraction', xSet1, yMid - h1, xCon1 - xSet1, h1 * 2);

    // 3. Test section + model
    ctx.save();
    ctx.fillStyle = isHi('test') ? accentAlpha(0.18) : T.partFill;
    ctx.fillRect(xCon1, yMid - ht, xTest1 - xCon1, ht * 2);
    ctx.strokeStyle = strokeCol('test');
    ctx.lineWidth = strokeW('test');
    ctx.beginPath();
    ctx.moveTo(xCon1, yMid - ht); ctx.lineTo(xTest1, yMid - ht);
    ctx.moveTo(xCon1, yMid + ht); ctx.lineTo(xTest1, yMid + ht);
    ctx.stroke();
    const mx = 0.5 * (xCon1 + xTest1);
    const mc = Math.min(54, (xTest1 - xCon1) * 0.40);
    ctx.strokeStyle = isHi('test') ? T.accent : T.ink;
    ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.moveTo(mx, yMid + 2); ctx.lineTo(mx, yMid + ht + 10); ctx.stroke();
    drawMiniAirfoil(ctx, mx, yMid, mc, 6, isHi('test') ? T.accent : T.ink);
    ctx.restore();
    addHitZone('test', xCon1, yMid - ht - 8, xTest1 - xCon1, ht * 2 + 16);

    // 4. Diffuser
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xTest1, yMid - ht);
    ctx.lineTo(xDif1, yMid - h3);
    ctx.lineTo(xDif1, yMid + h3);
    ctx.lineTo(xTest1, yMid + ht);
    ctx.closePath();
    ctx.fillStyle = isHi('diffuser') ? accentAlpha(0.18) : T.partFill;
    ctx.fill();
    ctx.strokeStyle = strokeCol('diffuser');
    ctx.lineWidth = strokeW('diffuser');
    ctx.stroke();
    ctx.restore();
    addHitZone('diffuser', xTest1, yMid - h3, xDif1 - xTest1, h3 * 2);

    // 5. Fan shroud at diffuser exit
    const fanCx = 0.5 * (xDif1 + xFan1);
    ctx.save();
    ctx.fillStyle = isHi('fan') ? accentAlpha(0.22) : T.card;
    ctx.fillRect(xDif1, yMid - h3, xFan1 - xDif1, h3 * 2);
    ctx.strokeStyle = strokeCol('fan');
    ctx.lineWidth = strokeW('fan');
    ctx.strokeRect(xDif1, yMid - h3, xFan1 - xDif1, h3 * 2);
    drawFanAssembly(ctx, fanCx, yMid, (xFan1 - xDif1) * 0.42, h3 * 0.88, state.animPhase * (0.6 + c.U / 22), isHi('fan') ? T.accent : T.ink);
    ctx.restore();
    addHitZone('fan', xDif1, yMid - h3 - 4, xFan1 - xDif1, h3 * 2 + 8);

    // 6. Atmospheric exhaust plume (dashed free jet)
    ctx.save();
    ctx.strokeStyle = isHi('return') ? T.accent : T.warn;
    ctx.lineWidth = isHi('return') ? 2.0 : 1.4;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(xFan1, yMid - h3); ctx.lineTo(w - 14, yMid - h3 * 1.18);
    ctx.moveTo(xFan1, yMid + h3); ctx.lineTo(w - 14, yMid + h3 * 1.18);
    ctx.stroke();
    ctx.restore();
    addHitZone('return', xFan1, yMid - h3 * 1.18, w - 12 - xFan1, h3 * 2.36);

    // Centreline
    drawCenterLine(ctx, padX - 8, yMid, w - 12, yMid);

    // Open-circuit flow markers
    const openSampler = buildOpenSampler({
      x0: padX - 8, xIn, xSet1, xCon1, xTest1, xDif1, xEnd: w - 16, yMid, h1, ht, h3, CR: c.CR, ADR: c.ADR
    });
    drawLoopParticles(ctx, openSampler);

    // Station labels
    const compact = w < 520;
    const topY = Math.max(18, yMid - h1 - 22);
    const botY = Math.min(h - 16, yMid + h1 + 22);
    drawLabelPatch(ctx, compact ? `1·SET ${fmt(r.U1, 1)}` : `1 · INTAKE & SETTLING  U₁=${fmt(r.U1, 1)} m/s`, 0.5 * (xIn + xSet1), topY, { size: compact ? 9.5 : 10, color: isHi('settling') ? T.accent : T.inkSoft });
    drawLabelPatch(ctx, compact ? `2·TEST ${fmt(c.U, 0)} m/s` : `2 · TEST  U=${fmt(c.U, 0)} m/s`, 0.5 * (xCon1 + xTest1), Math.max(18, yMid - ht - 22), { size: compact ? 9.5 : 10, color: T.accent });
    drawLabelPatch(ctx, compact ? `3·DIF ${fmt(r.U3, 1)}` : `3 · DIFFUSER  U₃=${fmt(r.U3, 1)} m/s`, 0.5 * (xTest1 + xDif1), topY, { size: compact ? 9.5 : 10, color: isHi('diffuser') ? T.accent : T.inkSoft });
    drawLabelPatch(ctx, `CR ${fmt(c.CR, 1)}:1`, 0.5 * (xSet1 + xCon1), botY, { size: compact ? 9.5 : 10, color: isHi('contraction') ? T.accent : T.dim });
    drawLabelPatch(ctx, `FAN`, fanCx, botY, { size: compact ? 9.5 : 10, color: isHi('fan') ? T.accent : T.inkSoft });
    drawLabelPatch(ctx, compact ? `EXHAUST` : `EXHAUST LOSS`, Math.min(w - 46, xFan1 + 22), Math.min(h - 16, yMid - h3 - 14), { size: compact ? 9.5 : 10, color: isHi('return') ? T.accent : T.warn });
  }

  function drawMiniAirfoil(ctx, cx, cy, chord, alphaDeg, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(alphaDeg * Math.PI / 180);
    ctx.beginPath();
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const x = i / N;
      const yt = 5 * 0.14 * (0.2969 * Math.sqrt(x) - 0.1260 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1015 * x * x * x * x);
      const px = (x - 0.45) * chord;
      const py = -yt * chord;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    for (let i = N; i >= 0; i--) {
      const x = i / N;
      const yt = 5 * 0.14 * (0.2969 * Math.sqrt(x) - 0.1260 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1015 * x * x * x * x);
      ctx.lineTo((x - 0.45) * chord, yt * chord);
    }
    ctx.closePath();
    ctx.fillStyle = accentAlpha(0.28);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawFanAssembly(ctx, cx, cy, halfW, halfH, phase, color) {
    // Rotating blades (vertical elliptical sweep perspective)
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.8;
    const blades = 6;
    for (let i = 0; i < blades; i++) {
      const a = phase + (i * Math.PI * 2) / blades;
      const tipY = Math.sin(a) * halfH;
      const twist = Math.cos(a) * 4.5;
      ctx.beginPath();
      ctx.moveTo(cx - twist * 0.3, cy);
      ctx.lineTo(cx + twist, cy + tipY);
      ctx.stroke();
    }
    // Spinner nacelle
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(7, halfW * 0.42), Math.max(4, halfH * 0.20), 0, 0, Math.PI * 2);
    ctx.fillStyle = T.paper;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  function buildClosedLoopSampler(g) {
    // Build piecewise polyline around loop with local speed factor v/U (1/CR .. 1 .. 1/ADR)
    const segs = [];
    const push = (x, y, halfH, vRel) => segs.push({ x, y, halfH, vRel });
    // Top leg: left -> right
    const nTop = 44;
    for (let i = 0; i <= nTop; i++) {
      const x = g.leftX + (i / nTop) * (g.rightX - g.leftX);
      let hh, vRel;
      if (x <= g.xSet1) { hh = g.h1; vRel = 1 / g.CR; }
      else if (x <= g.xCon1) {
        const u = (x - g.xSet1) / (g.xCon1 - g.xSet1);
        hh = g.ht + (g.h1 - g.ht) * 0.5 * (1 + Math.cos(Math.PI * u));
        const A = 1 + (g.CR - 1) * 0.5 * (1 + Math.cos(Math.PI * u));
        vRel = 1 / A;
      } else if (x <= g.xTest1) { hh = g.ht; vRel = 1.0; }
      else if (x <= g.xDif1) {
        const u = (x - g.xTest1) / (g.xDif1 - g.xTest1);
        hh = g.ht + (g.h3 - g.ht) * u;
        const A = 1 + (g.ADR - 1) * u;
        vRel = 1 / A;
      } else { hh = g.h3; vRel = 1 / g.ADR; }
      push(x, g.yTop, hh, vRel);
    }
    // Right leg: top -> bottom
    for (let i = 1; i <= 10; i++) {
      const y = g.yTop + (i / 10) * (g.yBot - g.yTop);
      push(g.rightX, y, g.h3, 1 / g.ADR);
    }
    // Bottom leg: right -> left
    for (let i = 1; i <= 26; i++) {
      const u = i / 26;
      const x = g.rightX - u * (g.rightX - g.leftX);
      const hh = g.h3 + (g.h1 - g.h3) * u;
      const A = g.ADR + (g.CR - g.ADR) * u;
      push(x, g.yBot, hh, 1 / A);
    }
    // Left leg: bottom -> top
    for (let i = 1; i <= 10; i++) {
      const y = g.yBot - (i / 10) * (g.yBot - g.yTop);
      push(g.leftX, y, g.h1, 1 / g.CR);
    }
    return makeArcSampler(segs, true);
  }

  function buildOpenSampler(g) {
    const segs = [];
    const N = 60;
    for (let i = 0; i <= N; i++) {
      const x = g.x0 + (i / N) * (g.xEnd - g.x0);
      let hh, vRel;
      if (x <= g.xSet1) { hh = g.h1; vRel = 1 / g.CR; }
      else if (x <= g.xCon1) {
        const u = (x - g.xSet1) / (g.xCon1 - g.xSet1);
        hh = g.ht + (g.h1 - g.ht) * 0.5 * (1 + Math.cos(Math.PI * u));
        const A = 1 + (g.CR - 1) * 0.5 * (1 + Math.cos(Math.PI * u));
        vRel = 1 / A;
      } else if (x <= g.xTest1) { hh = g.ht; vRel = 1.0; }
      else if (x <= g.xDif1) {
        const u = (x - g.xTest1) / (g.xDif1 - g.xTest1);
        hh = g.ht + (g.h3 - g.ht) * u;
        const A = 1 + (g.ADR - 1) * u;
        vRel = 1 / A;
      } else { hh = g.h3; vRel = 1 / g.ADR; }
      segs.push({ x, y: g.yMid, halfH: hh, vRel });
    }
    return makeArcSampler(segs, false);
  }

  function makeArcSampler(pts, closed) {
    // Parameterise by transit time dt = ds / vRel so particles naturally accelerate where vRel is high!
    const cumT = [0];
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x;
      const dy = pts[i].y - pts[i - 1].y;
      const ds = Math.hypot(dx, dy);
      const vm = Math.max(0.05, 0.5 * (pts[i].vRel + pts[i - 1].vRel));
      cumT.push(cumT[i - 1] + ds / vm);
    }
    const totalT = cumT[cumT.length - 1] || 1;
    return function sample(frac, lane) {
      const t = (((frac % 1) + 1) % 1) * totalT;
      let lo = 0, hi = cumT.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cumT[mid] <= t) lo = mid; else hi = mid;
      }
      const span = cumT[hi] - cumT[lo] || 1;
      const a = (t - cumT[lo]) / span;
      const p0 = pts[lo], p1 = pts[hi];
      const x = p0.x + (p1.x - p0.x) * a;
      const y = p0.y + (p1.y - p0.y) * a;
      const hh = p0.halfH + (p1.halfH - p0.halfH) * a;
      const vRel = p0.vRel + (p1.vRel - p0.vRel) * a;
      const dx = p1.x - p0.x, dy = p1.y - p0.y;
      const ang = Math.atan2(dy, dx);
      // Normal perpendicular to direction
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      return {
        x: x + nx * lane * hh * 0.72,
        y: y + ny * lane * hh * 0.72,
        ang,
        vRel,
        closed
      };
    };
  }

  function drawLoopParticles(ctx, sample) {
    const speedScale = 0.045 + (state.circuit.U / 130) * 0.16;
    const shift = state.animPhase * speedScale;
    ctx.save();
    circuitParticles.forEach(p => {
      const q = sample(p.s + shift, p.lane);
      const dartLen = 6 + q.vRel * 11;
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(q.ang);
      ctx.strokeStyle = q.vRel > 0.65 ? T.accent : T.inkSoft;
      ctx.lineWidth = q.vRel > 0.65 ? 1.8 : 1.3;
      ctx.beginPath();
      ctx.moveTo(-dartLen * 0.6, 0);
      ctx.lineTo(dartLen * 0.4, 0);
      ctx.moveTo(dartLen * 0.4 - 3.5, -2.5);
      ctx.lineTo(dartLen * 0.4, 0);
      ctx.lineTo(dartLen * 0.4 - 3.5, 2.5);
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  }

  // Canvas click/hover & 3D orbit controls for Circuit
  const figCircuit = document.getElementById('fig-circuit');
  function findHitPart(ev) {
    const rect = figCircuit.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    if (state.circuit.mode === '3d') {
      for (let i = 0; i < circuit3DHits.length; i++) {
        const h = circuit3DHits[i];
        if ((Math.abs(x - h.x) <= h.r && Math.abs(y - h.y) <= 13) || Math.hypot(x - h.ax, y - h.ay) <= 12) {
          return h.id;
        }
      }
      return null;
    }
    // Search in reverse so foreground parts (fan, test, settling) win over return duct
    for (let i = circuitHitZones.length - 1; i >= 0; i--) {
      const z = circuitHitZones[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z.id;
    }
    return null;
  }
  attachOrbitControls(figCircuit, {
    is3D: () => state.circuit.mode === '3d',
    getCam: () => state.circuit.type === 'closed' ? state.circuit.camClosed : state.circuit.camOpen,
    getDefault: () => state.circuit.type === 'closed' ? { yaw: -0.34, pitch: 0.58 } : { yaw: -0.36, pitch: 0.28 },
    yawLimits: () => state.circuit.type === 'closed' ? null : [-0.98, 0.98],
    pitchLimits: () => state.circuit.type === 'closed' ? [0.16, 1.24] : [-0.36, 0.78],
    redraw: drawCircuit,
    btnLeft: document.getElementById('btn-cir-rot-l'),
    btnRight: document.getElementById('btn-cir-rot-r'),
    btnReset: document.getElementById('btn-cir-rot-reset'),
    onHover: ev => {
      const hit = findHitPart(ev);
      if (hit !== state.circuit.hoverPart) {
        state.circuit.hoverPart = hit;
        updatePartKeyUI();
        drawCircuit();
      }
    },
    onClick: ev => {
      const hit = findHitPart(ev);
      if (hit) {
        state.circuit.selectedPart = hit;
        updatePartKeyUI();
        drawCircuit();
      }
    }
  });
  figCircuit.addEventListener('mouseleave', () => {
    if (state.circuit.hoverPart) {
      state.circuit.hoverPart = null;
      updatePartKeyUI();
      drawCircuit();
    }
  });

  // Circuit controls wiring
  function syncCircuitInputs() {
    document.getElementById('in-c-U').value = state.circuit.U;
    document.getElementById('in-c-CR').value = state.circuit.CR;
    document.getElementById('in-c-ADR').value = state.circuit.ADR;
    document.getElementById('in-c-T').value = state.circuit.Tdeg;
    document.getElementById('in-c-At').value = state.circuit.At;
  }
  function clearPresetActive(containerId) {
    document.querySelectorAll(`#${containerId} .preset-btn`).forEach(b => b.classList.remove('active'));
  }
  document.getElementById('btn-cir-3d').addEventListener('click', () => {
    state.circuit.mode = '3d'; updateCircuitUI();
  });
  document.getElementById('btn-cir-2d').addEventListener('click', () => {
    state.circuit.mode = '2d'; updateCircuitUI();
  });
  document.getElementById('btn-cir-cutaway').addEventListener('click', () => {
    if (state.circuit.mode !== '3d') return;
    state.circuit.cutaway = !state.circuit.cutaway;
    updateCircuitUI();
  });
  document.getElementById('btn-cir-closed').addEventListener('click', () => {
    state.circuit.type = 'closed'; clearPresetActive('circuit-presets'); updateCircuitUI();
  });
  document.getElementById('btn-cir-open').addEventListener('click', () => {
    state.circuit.type = 'open'; clearPresetActive('circuit-presets'); updateCircuitUI();
  });
  [
    ['in-c-U', 'U'],
    ['in-c-CR', 'CR'],
    ['in-c-ADR', 'ADR'],
    ['in-c-T', 'Tdeg'],
    ['in-c-At', 'At']
  ].forEach(([id, key]) => {
    document.getElementById(id).addEventListener('input', ev => {
      state.circuit[key] = Number(ev.target.value);
      clearPresetActive('circuit-presets');
      updateCircuitUI();
    });
  });
  document.querySelectorAll('#circuit-presets .preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = CIRCUIT_PRESETS[Number(btn.dataset.preset)];
      Object.assign(state.circuit, p);
      clearPresetActive('circuit-presets');
      btn.classList.add('active');
      syncCircuitInputs();
      updateCircuitUI();
    });
  });

  /* =========================================================================
     TAB 2 · BALANCE & TRIAL NOTEBOOK
     ========================================================================= */
  const BALANCE_PRESETS = [
    { U: 30, alphaDeg: 5,  xref: 0.25, cMm: 200, bMm: 1000 },
    { U: 30, alphaDeg: 5,  xref: 0.50, cMm: 200, bMm: 1000 },
    { U: 30, alphaDeg: 5,  xref: 0.00, cMm: 200, bMm: 1000 },
    { U: 30, alphaDeg: 18, xref: 0.35, cMm: 200, bMm: 1000 }
  ];

  function balanceMetrics(override) {
    const b = Object.assign({}, state.balance, override || {});
    return M.balance({
      U: b.U,
      alphaDeg: b.alphaDeg,
      xref: b.xref,
      c: b.cMm / 1000,
      b: b.bMm / 1000,
      CD0: b.CD0,
      e: b.e,
      CLmax: b.CLmax,
      rho: b.rho
    });
  }

  function makeTrialRecord(id, params) {
    const r = balanceMetrics(params);
    return {
      id,
      U: params.U,
      alphaDeg: params.alphaDeg,
      xref: params.xref,
      cMm: params.cMm,
      bMm: params.bMm,
      L: r.L,
      D: r.D,
      M: r.M,
      CL: r.CL,
      CD: r.CD,
      Cm: r.Cm,
      stalled: r.stalled
    };
  }

  function loadTrials() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw !== null) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          state.balance.trials = arr;
          if (arr.length >= 2) {
            state.balance.selA = arr[0].id;
            state.balance.selB = arr[1].id;
          } else if (arr.length === 1) {
            state.balance.selA = arr[0].id;
            state.balance.selB = null;
          }
          return;
        }
      }
    } catch { /* ignore storage restrictions */ }
    // Seed 2 starter trials showing L, D invariant while M shifts with x_ref
    const t1 = makeTrialRecord(1, { U: 30, alphaDeg: 5, xref: 0.25, cMm: 200, bMm: 1000 });
    const t2 = makeTrialRecord(2, { U: 30, alphaDeg: 5, xref: 0.50, cMm: 200, bMm: 1000 });
    state.balance.trials = [t1, t2];
    state.balance.selA = 1;
    state.balance.selB = 2;
  }

  function saveTrials() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.balance.trials)); } catch { /* ignore */ }
  }

  function renderNotebook() {
    const tbl = document.getElementById('tbl-notebook');
    const trials = state.balance.trials;
    if (!trials.length) {
      tbl.innerHTML = `<thead><tr><th>#</th><th>No recorded trials yet — click "Record trial" to log the current balance reading.</th></tr></thead>`;
      document.getElementById('bal-compare-box').innerHTML =
        `<span class="slider-note" style="margin:0">Record at least two trials to compare ΔL, ΔD, ΔM and ratios.</span>`;
      return;
    }

    const head = `<thead><tr>
      <th>A</th><th>B</th><th>#</th><th>U (m/s)</th><th>α (°)</th><th>x_ref/c</th><th>c (mm)</th>
      <th>L (N)</th><th>D (N)</th><th>M (N·m)</th><th>C_L</th><th>C_D</th><th>C_m</th><th>State</th>
    </tr></thead>`;
    const body = '<tbody>' + trials.map(tr => {
      const isA = tr.id === state.balance.selA;
      const isB = tr.id === state.balance.selB;
      const rowCls = isA ? 'sel-a' : (isB ? 'sel-b' : '');
      const chip = tr.stalled ? '<span class="chip warn">STALLED</span>' : '<span class="chip ok">ATTACHED</span>';
      return `<tr class="${rowCls}">
        <td><input type="radio" name="cmp-a" value="${tr.id}" ${isA ? 'checked' : ''} aria-label="Select trial ${tr.id} as A"></td>
        <td><input type="radio" name="cmp-b" value="${tr.id}" ${isB ? 'checked' : ''} aria-label="Select trial ${tr.id} as B"></td>
        <td>${tr.id}</td>
        <td>${fmt(tr.U, 0)}</td>
        <td>${fmt(tr.alphaDeg, 1)}</td>
        <td>${fmt(tr.xref, 2)}</td>
        <td>${fmt(tr.cMm, 0)}</td>
        <td>${fmt(tr.L, 2)}</td>
        <td>${fmt(tr.D, 2)}</td>
        <td>${fmt(tr.M, 3)}</td>
        <td>${fmt(tr.CL, 3)}</td>
        <td>${fmt(tr.CD, 4)}</td>
        <td>${fmt(tr.Cm, 4)}</td>
        <td>${chip}</td>
      </tr>`;
    }).join('') + '</tbody>';
    tbl.innerHTML = head + body;

    tbl.querySelectorAll('input[name="cmp-a"]').forEach(inp => inp.addEventListener('change', () => {
      state.balance.selA = Number(inp.value); renderNotebook();
    }));
    tbl.querySelectorAll('input[name="cmp-b"]').forEach(inp => inp.addEventListener('change', () => {
      state.balance.selB = Number(inp.value); renderNotebook();
    }));

    const trA = trials.find(t => t.id === state.balance.selA);
    const trB = trials.find(t => t.id === state.balance.selB);
    const box = document.getElementById('bal-compare-box');
    if (!trA || !trB || trA.id === trB.id) {
      box.innerHTML = `<span class="slider-note" style="margin:0">Pick two different trials (A and B) in the table above to inspect ΔL, ΔD, ΔM and ratios.</span>`;
      return;
    }
    const ratioStr = (bVal, aVal) => Math.abs(aVal) < 1e-6 ? 'ratio: — (A ≈ 0)' : `ratio B/A = ${fmt(bVal / aVal, 3)}×`;
    box.innerHTML = `
      <div class="section-label" style="margin-bottom:4px">Comparison · Trial #${trB.id} (B) minus Trial #${trA.id} (A)</div>
      <div class="compare-grid">
        <div class="compare-cell">
          <span class="cc-k">ΔL (L_B − L_A)</span>
          <span class="cc-v">${fmtSigned(trB.L - trA.L, 2)} N</span>
          <span class="cc-s">${ratioStr(trB.L, trA.L)}</span>
        </div>
        <div class="compare-cell">
          <span class="cc-k">ΔD (D_B − D_A)</span>
          <span class="cc-v">${fmtSigned(trB.D - trA.D, 2)} N</span>
          <span class="cc-s">${ratioStr(trB.D, trA.D)}</span>
        </div>
        <div class="compare-cell">
          <span class="cc-k">ΔM (M_B − M_A)</span>
          <span class="cc-v">${fmtSigned(trB.M - trA.M, 3)} N·m</span>
          <span class="cc-s">${ratioStr(trB.M, trA.M)}</span>
        </div>
      </div>`;
  }

  function updateBalanceUI() {
    const b = state.balance;
    const r = balanceMetrics();

    document.getElementById('o-b-U').textContent = `${fmt(b.U, 0)} m/s`;
    document.getElementById('o-b-alpha').textContent = `${fmt(b.alphaDeg, 1)}°`;
    document.getElementById('o-b-xref').textContent = `${fmt(b.xref, 2)} c (${fmt(b.xref * b.cMm, 0)} mm)`;
    document.getElementById('o-b-c').textContent = `${fmt(b.cMm, 0)} mm`;
    document.getElementById('o-b-b').textContent = `${fmt(b.bMm, 0)} mm`;

    setVerdict('v-b-L', 'info', `${fmt(r.L, 2)} N`, `C_L = ${fmt(r.CL, 3)} · L/D = ${fmt(r.LD, 1)}`);
    setVerdict('v-b-D', 'info', `${fmt(r.D, 2)} N`, `C_D = ${fmt(r.CD, 4)} (C_Di = ${fmt(r.CDi, 4)})`);
    setVerdict(
      'v-b-M',
      'info',
      `${fmtSigned(r.M, 3)} N·m`,
      `C_m = ${fmtSigned(r.Cm, 4)} at x_ref = ${fmt(b.xref, 2)}c`
    );
    setVerdict(
      'v-b-stall',
      r.stalled ? 'warn' : 'pass',
      r.stalled ? 'WARN · STALLED' : 'PASS · ATTACHED',
      r.stalled ? `C_L capped at ±${fmt(b.CLmax, 2)} (α_stall = ${fmt(r.alphaStallDeg, 1)}°)` : `Linear region (α_stall = ${fmt(r.alphaStallDeg, 1)}°)`
    );

    const leverMm = (b.xref - 0.25) * b.cMm;
    const rows = [
      ['Aspect ratio AR = b/c', fmt(r.AR, 2)],
      ['Planform area S = b·c', `${fmt(r.S, 3)} m²`],
      ['Dynamic pressure q (ρ = 1.225)', fmtPressure(r.q)],
      ['Finite-wing slope a', `${fmt(r.a, 3)} /rad`],
      ['Normal-force coeff. C_N', fmt(r.CN, 4)],
      ['Lever arm (x_ref − 0.25)c', `${fmtSigned(leverMm, 1)} mm`],
      ['Assumed C_D0 / e / C_L,max', `${fmt(b.CD0, 3)} / ${fmt(b.e, 2)} / ${fmt(b.CLmax, 2)}`]
    ];
    document.getElementById('tbl-balance').innerHTML = rows.map(([k, v]) =>
      `<tr><th>${k}</th><td>${v}</td></tr>`
    ).join('');

    const is3d = b.mode === '3d';
    const bb3d = document.getElementById('btn-bal-3d');
    const bb2d = document.getElementById('btn-bal-2d');
    const bOrb = document.getElementById('bal-orbit-tools');
    if (bb3d) { bb3d.classList.toggle('active', is3d); bb3d.setAttribute('aria-pressed', String(is3d)); }
    if (bb2d) { bb2d.classList.toggle('active', !is3d); bb2d.setAttribute('aria-pressed', String(!is3d)); }
    if (bOrb) bOrb.classList.toggle('hidden-orbit', !is3d);
    const figB = document.getElementById('fig-balance');
    if (figB) figB.classList.toggle('is-3d', is3d);
    const lblB = document.getElementById('lbl-fig-balance');
    if (lblB) lblB.textContent = is3d ? 'FIG. 2 · THREE-COMPONENT BALANCE (3D RIG)' : 'FIG. 2 · THREE-COMPONENT BALANCE (2D SECTION)';
    const hintB = document.getElementById('hint-balance');
    if (hintB) {
      hintB.textContent = is3d
        ? 'Drag to orbit · Scroll or buttons to rotate · Double-click to reset · L, D invariant; M shifts with x_ref'
        : '2D section view · L and D stay invariant while pitching moment M shifts linearly with x_ref';
    }

    drawBalance();
  }

  function drawBalance() {
    const canvas = document.getElementById('fig-balance');
    if (!canvas || !canvas.offsetParent) return;
    const { ctx, w, h } = setupCanvas(canvas);
    drawGrid(ctx, w, h, 26);

    const b = state.balance;
    const r = balanceMetrics();

    if (b.mode === '3d' && S3D) {
      S3D.renderBalance3D(ctx, { x: 0, y: 0, w, h }, b, r, state.animPhase, b.cam);
      return;
    }

    const wallTop = 26;
    const wallBot = h - 76;
    const midY = 0.5 * (wallTop + wallBot) + 4;
    const cx = w * 0.46;

    // Hatched upper and lower test-section walls
    drawHatchClip(ctx, () => { ctx.beginPath(); ctx.rect(0, 0, w, wallTop); }, { x: 0, y: 0, w, h: wallTop }, 8);
    drawHatchClip(ctx, () => { ctx.beginPath(); ctx.rect(0, wallBot, w, 14); }, { x: 0, y: wallBot, w, h: 14 }, 8);
    ctx.strokeStyle = T.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, wallTop); ctx.lineTo(w, wallTop);
    ctx.moveTo(0, wallBot); ctx.lineTo(w, wallBot);
    ctx.stroke();

    // Animated freestream streamlines
    const flowShift = (state.animPhase * (22 + b.U * 1.4)) % 68;
    const downwash = r.CL * 12;
    ctx.save();
    for (let row = -2; row <= 2; row++) {
      const sy = midY + row * ((wallBot - wallTop) * 0.17);
      ctx.strokeStyle = T.dim;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(14, sy);
      ctx.quadraticCurveTo(cx, sy - downwash * 0.15, w - 16, sy + downwash * (Math.abs(row) < 2 ? 0.55 : 0.2));
      ctx.stroke();
      ctx.globalAlpha = 0.65;
      for (let x = 22 + flowShift; x < w - 24; x += 68) {
        const t = (x - 14) / (w - 30);
        const yOff = t > 0.45 ? downwash * (t - 0.45) * 0.8 : 0;
        drawArrow(ctx, x, sy + yOff, x + 16, sy + yOff + (t > 0.45 ? downwash * 0.06 : 0), T.dim, 1.1, 5);
      }
    }
    ctx.restore();
    drawLabelPatch(ctx, `U = ${fmt(b.U, 0)} m/s →`, 62, wallTop + 18, { size: 10, color: T.inkSoft });

    // Airfoil visual chord scaled with cMm (clamped for clean drafting)
    const chordPx = Math.max(125, Math.min(w * 0.40, 145 + (b.cMm - 50) * 0.22));
    // Positive alpha pitches nose UP (LE is left, TE is right -> clockwise on screen -> +al in canvas!)
    const al = b.alphaDeg * M.DEG;
    const cosA = Math.cos(al), sinA = Math.sin(al);
    // Chord helper: u in [0, 1] from LE (0) to TE (1), centered at u = 0.45
    const chordPt = (u, perp = 0) => {
      const lx = (u - 0.45) * chordPx;
      const ly = perp;
      return {
        x: cx + lx * cosA - ly * sinA,
        y: midY + lx * sinA + ly * cosA
      };
    };

    // Horizontal reference line through aerodynamic centre to show alpha
    const acPt = chordPt(0.25, 0);
    const refPt = chordPt(b.xref, 0);
    const lePt = chordPt(0, 0);
    const tePt = chordPt(1, 0);
    drawCenterLine(ctx, lePt.x - 36, midY, tePt.x + 36, midY);

    // Draw symmetric NACA 0012 airfoil
    ctx.save();
    ctx.beginPath();
    const N = 48;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const yt = 5 * 0.12 * (0.2969 * Math.sqrt(u) - 0.1260 * u - 0.3516 * u * u + 0.2843 * u * u * u - 0.1015 * u * u * u * u);
      const p = chordPt(u, -yt * chordPx);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    for (let i = N; i >= 0; i--) {
      const u = i / N;
      const yt = 5 * 0.12 * (0.2969 * Math.sqrt(u) - 0.1260 * u - 0.3516 * u * u + 0.2843 * u * u * u - 0.1015 * u * u * u * u);
      const p = chordPt(u, yt * chordPx);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fillStyle = T.partFill;
    ctx.fill();
    ctx.strokeStyle = T.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Chord line (dashed)
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = T.dim;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(lePt.x, lePt.y); ctx.lineTo(tePt.x, tePt.y); ctx.stroke();
    ctx.restore();

    // Stall wake visualization if stalled
    if (r.stalled) {
      ctx.save();
      ctx.strokeStyle = T.warn;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      const pMid = chordPt(0.35, -0.07 * chordPx);
      ctx.beginPath();
      ctx.moveTo(pMid.x, pMid.y);
      ctx.quadraticCurveTo(tePt.x + 28, pMid.y - 16, tePt.x + 76, pMid.y - 4);
      ctx.moveTo(tePt.x, tePt.y);
      ctx.quadraticCurveTo(tePt.x + 34, tePt.y + 8, tePt.x + 76, tePt.y + 4);
      ctx.stroke();
      ctx.restore();
      drawLabelPatch(ctx, `STALLED (C_L capped)`, Math.min(w - 84, tePt.x + 56), Math.max(wallTop + 20, pMid.y - 20), { size: 10, color: T.warn, border: T.warn });
    }

    // Three-component mechanical balance below test-section floor aligned to refPt.x
    const balY = wallBot + 14;
    const balH = h - balY - 10;
    const balW = 148;
    const bx0 = Math.max(14, Math.min(w - balW - 14, refPt.x - balW / 2));
    // Strut from balance carriage up to x_ref trunnion
    ctx.save();
    ctx.strokeStyle = T.inkSoft;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(refPt.x, refPt.y);
    ctx.lineTo(refPt.x, balY + 12);
    ctx.stroke();
    // Floor slot clearance
    ctx.fillStyle = T.paper;
    ctx.fillRect(refPt.x - 6, wallBot - 1, 12, 16);
    // Balance housing carriage
    ctx.fillStyle = T.panel;
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 1.3;
    ctx.fillRect(bx0, balY + 10, balW, balH - 12);
    ctx.strokeRect(bx0, balY + 10, balW, balH - 12);
    // 3 component sensor icons inside carriage
    const subY = balY + 10 + (balH - 12) * 0.52;
    drawLabelPatch(ctx, `3-COMP. BALANCE · x_ref`, bx0 + balW / 2, subY, { size: 10, color: T.accent, bg: T.panel });
    ctx.restore();

    // Aerodynamic centre (0.25c) marker + lever arm dimension to x_ref
    ctx.save();
    ctx.fillStyle = T.ink;
    ctx.beginPath();
    ctx.moveTo(acPt.x, acPt.y - 5); ctx.lineTo(acPt.x + 5, acPt.y);
    ctx.lineTo(acPt.x, acPt.y + 5); ctx.lineTo(acPt.x - 5, acPt.y);
    ctx.closePath();
    ctx.fill();
    // Balance reference pivot trunnion at x_ref
    ctx.beginPath();
    ctx.arc(refPt.x, refPt.y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = T.paper;
    ctx.fill();
    ctx.strokeStyle = T.accent;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();

    // Lever arm bracket between ac and x_ref (drawn neatly below chord)
    const leverDist = Math.hypot(refPt.x - acPt.x, refPt.y - acPt.y);
    if (leverDist > 6) {
      const brkY = Math.min(wallBot - 18, Math.max(acPt.y, refPt.y) + 28);
      ctx.save();
      ctx.strokeStyle = T.accent;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(acPt.x, acPt.y + 6); ctx.lineTo(acPt.x, brkY);
      ctx.moveTo(refPt.x, refPt.y + 6); ctx.lineTo(refPt.x, brkY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(acPt.x, brkY); ctx.lineTo(refPt.x, brkY);
      ctx.stroke();
      ctx.restore();
      const leverMm = (b.xref - 0.25) * b.cMm;
      drawLabelPatch(ctx, `Δx = ${fmtSigned(leverMm, 0)} mm`, 0.5 * (acPt.x + refPt.x), brkY + 11, { size: 10, color: T.accent });
    } else {
      drawLabelPatch(ctx, `x_ref = ac (0.25c) · Δx = 0`, refPt.x, Math.min(wallBot - 16, refPt.y + 30), { size: 10, color: T.accent });
    }
    // Leader from ac diamond to clean label left of leading edge (never collides with M badge or airfoil)
    const acLblX = Math.max(54, lePt.x - 16);
    const acLblY = Math.max(wallTop + 34, acPt.y - 26);
    ctx.save();
    ctx.strokeStyle = T.dim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(acPt.x - 3, acPt.y - 4);
    ctx.lineTo(acLblX + 4, acLblY + 6);
    ctx.stroke();
    ctx.restore();
    drawLabelPatch(ctx, `ac (0.25c)`, acLblX, acLblY, { size: 10, align: 'right', color: T.inkSoft });

    // Force & moment vectors at x_ref — lengths depend strictly on L, D, M (NOT on x_ref for L & D!)
    // Fixed monotonic reference scale: 120 N -> ~90 px (soft-clamped above 260 N so it fits nicely)
    const mapForceLen = val => {
      const av = Math.abs(val);
      if (av < 0.05) return 0;
      const maxPx = Math.max(55, midY - wallTop - 26);
      // Pure function of force magnitude only
      return Math.min(maxPx, 18 + (maxPx - 18) * (1 - Math.exp(-av / 95)));
    };
    const lLen = mapForceLen(r.L);
    const dLen = mapForceLen(r.D * 6); // ×6 visual scale so small drag is clearly readable

    // Lift arrow (vertical, --st-ok)
    if (lLen > 2) {
      const dir = r.L >= 0 ? -1 : 1;
      const tipY = Math.max(wallTop + 14, Math.min(wallBot - 14, refPt.y + dir * lLen));
      drawArrow(ctx, refPt.x, refPt.y, refPt.x, tipY, T.ok, 2.8, 10);
      drawLabelPatch(ctx, `L = ${fmt(r.L, 1)} N`, refPt.x + 12, Math.max(wallTop + 18, Math.min(wallBot - 18, tipY + (dir < 0 ? 6 : -6))), { size: 11, align: 'left', color: T.ok });
    } else {
      drawLabelPatch(ctx, `L = 0.0 N`, refPt.x + 12, refPt.y - 18, { size: 10, align: 'left', color: T.ok });
    }

    // Drag arrow (horizontal downstream, --st-warn)
    if (dLen > 2) {
      const tipX = Math.min(w - 18, refPt.x + dLen);
      drawArrow(ctx, refPt.x, refPt.y, tipX, refPt.y, T.warn, 2.5, 9);
      drawLabelPatch(ctx, `D = ${fmt(r.D, 2)} N (×6)`, Math.min(w - 122, tipX + 4), refPt.y + 18, { size: 10, color: T.warn, align: 'left' });
    }

    // Pitching moment curved arc around x_ref (--accent)
    // Positive M = nose-up = CLOCKWISE on screen (LE left goes UP, TE right goes DOWN)
    const mAbs = Math.abs(r.M);
    const mLblY = Math.max(wallTop + 20, refPt.y - 52);
    if (mAbs > 0.002) {
      const rad = 28;
      const sweep = Math.min(1.35 * Math.PI, 0.35 + (1.35 * Math.PI - 0.35) * (1 - Math.exp(-mAbs / 6)));
      const a0 = -Math.PI * 0.72;
      const dir = r.M > 0 ? 1 : -1; // +1 = clockwise (nose-up), -1 = counter-clockwise (nose-down)
      const a1 = a0 + dir * sweep;
      ctx.save();
      ctx.strokeStyle = T.accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(refPt.x, refPt.y, rad, a0, a1, dir < 0);
      ctx.stroke();
      // Arrowhead tangent at a1
      const ax = refPt.x + rad * Math.cos(a1);
      const ay = refPt.y + rad * Math.sin(a1);
      const tang = a1 + dir * (Math.PI / 2);
      drawArrow(ctx, ax - Math.cos(tang) * 8, ay - Math.sin(tang) * 8, ax + Math.cos(tang) * 2, ay + Math.sin(tang) * 2, T.accent, 2.4, 9);
      ctx.restore();
      const sense = r.M > 0 ? 'nose-up' : 'nose-down';
      drawLabelPatch(ctx, `M = ${fmtSigned(r.M, 2)} N·m (${sense})`, Math.max(12, refPt.x - 14), mLblY, { size: 10, align: 'right', color: T.accent });
    } else {
      drawLabelPatch(ctx, `M = 0.00 N·m`, Math.max(12, refPt.x - 14), mLblY, { size: 10, align: 'right', color: T.accent });
    }

    // Top-right concise legend & alpha badge
    drawLabelPatch(ctx, `α = ${fmt(b.alphaDeg, 1)}° · c = ${fmt(b.cMm, 0)} mm`, w - 16, wallTop + 18, { size: 10, align: 'right', color: T.inkSoft });
  }

  function syncBalanceInputs() {
    document.getElementById('in-b-U').value = state.balance.U;
    document.getElementById('in-b-alpha').value = state.balance.alphaDeg;
    document.getElementById('in-b-xref').value = state.balance.xref;
    document.getElementById('in-b-c').value = state.balance.cMm;
    document.getElementById('in-b-b').value = state.balance.bMm;
  }

  const figBalance = document.getElementById('fig-balance');
  attachOrbitControls(figBalance, {
    is3D: () => state.balance.mode === '3d',
    getCam: () => state.balance.cam,
    getDefault: () => ({ yaw: -0.34, pitch: 0.24 }),
    yawLimits: () => [-1.05, 1.05],
    pitchLimits: () => [-0.36, 0.72],
    redraw: drawBalance,
    btnLeft: document.getElementById('btn-bal-rot-l'),
    btnRight: document.getElementById('btn-bal-rot-r'),
    btnReset: document.getElementById('btn-bal-rot-reset')
  });
  document.getElementById('btn-bal-3d').addEventListener('click', () => {
    state.balance.mode = '3d'; updateBalanceUI();
  });
  document.getElementById('btn-bal-2d').addEventListener('click', () => {
    state.balance.mode = '2d'; updateBalanceUI();
  });

  [
    ['in-b-U', 'U'],
    ['in-b-alpha', 'alphaDeg'],
    ['in-b-xref', 'xref'],
    ['in-b-c', 'cMm'],
    ['in-b-b', 'bMm']
  ].forEach(([id, key]) => {
    document.getElementById(id).addEventListener('input', ev => {
      state.balance[key] = Number(ev.target.value);
      clearPresetActive('balance-presets');
      updateBalanceUI();
    });
  });

  document.querySelectorAll('#balance-presets .preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = BALANCE_PRESETS[Number(btn.dataset.preset)];
      Object.assign(state.balance, p);
      clearPresetActive('balance-presets');
      btn.classList.add('active');
      syncBalanceInputs();
      updateBalanceUI();
    });
  });

  document.getElementById('btn-bal-record').addEventListener('click', () => {
    const trials = state.balance.trials;
    const nextId = trials.length ? Math.max(...trials.map(t => t.id)) + 1 : 1;
    const rec = makeTrialRecord(nextId, state.balance);
    trials.push(rec);
    if (trials.length === 1) {
      state.balance.selA = rec.id;
      state.balance.selB = null;
    } else {
      if (state.balance.selB !== null) state.balance.selA = state.balance.selB;
      state.balance.selB = rec.id;
    }
    saveTrials();
    renderNotebook();
  });

  document.getElementById('btn-bal-clear').addEventListener('click', () => {
    state.balance.trials = [];
    state.balance.selA = null;
    state.balance.selB = null;
    saveTrials();
    renderNotebook();
  });

  document.getElementById('btn-bal-csv').addEventListener('click', () => {
    if (!state.balance.trials.length) return;
    const cols = [
      { key: 'id', label: 'Trial' },
      { key: 'U', label: 'U_m_s' },
      { key: 'alphaDeg', label: 'alpha_deg' },
      { key: 'xref', label: 'xref_over_c' },
      { key: 'cMm', label: 'chord_mm' },
      { key: 'bMm', label: 'span_mm' },
      { key: 'L', label: 'L_N' },
      { key: 'D', label: 'D_N' },
      { key: 'M', label: 'M_Nm' },
      { key: 'CL', label: 'CL' },
      { key: 'CD', label: 'CD' },
      { key: 'Cm', label: 'Cm' },
      { key: 'stalled', label: 'Stalled' }
    ];
    const rows = state.balance.trials.map(t => ({
      id: t.id,
      U: t.U,
      alphaDeg: t.alphaDeg,
      xref: t.xref,
      cMm: t.cMm,
      bMm: t.bMm,
      L: t.L.toFixed(4),
      D: t.D.toFixed(4),
      M: t.M.toFixed(5),
      CL: t.CL.toFixed(4),
      CD: t.CD.toFixed(5),
      Cm: t.Cm.toFixed(5),
      stalled: t.stalled ? 'YES' : 'NO'
    }));
    const csv = M.toCSV(rows, cols);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'wind-tunnel-balance-trials.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  /* =========================================================================
     TAB 3 · SIMILARITY
     ========================================================================= */
  const SIM_PRESETS = [
    { n: 10, Up: 30, Lp: 2.0, k: 1,  Tdeg: 15 },
    { n: 10, Up: 30, Lp: 2.0, k: 4,  Tdeg: 15 },
    { n: 10, Up: 30, Lp: 2.0, k: 10, Tdeg: 15 },
    { n: 5,  Up: 36, Lp: 4.5, k: 2,  Tdeg: 15 }
  ];

  function simMetrics(kOverride) {
    const s = state.similarity;
    return M.similarity({
      n: s.n,
      Up: s.Up,
      Lp: s.Lp,
      T: s.Tdeg + 273.15,
      p: M.P_STD,
      k: kOverride ?? s.k,
      maLimit: M.MA_INCOMP
    });
  }

  function updateSimUI() {
    const s = state.similarity;
    const r = simMetrics();

    document.getElementById('o-s-n').textContent = `1 : ${fmt(s.n, 0)}`;
    document.getElementById('o-s-Up').textContent = `${fmt(s.Up, 0)} m/s`;
    document.getElementById('o-s-Lp').textContent = `${fmt(s.Lp, 1)} m`;
    document.getElementById('o-s-k').textContent = `${fmt(s.k, 1)}× (${fmt(s.k * 1.01325, 2)} bar)`;
    document.getElementById('o-s-T').textContent = `${fmt(s.Tdeg, 0)} °C`;

    setVerdict(
      'v-s-re',
      r.reMatched ? 'pass' : 'fail',
      r.reMatched ? `PASS · ${fmt(r.reRatio * 100, 0)}%` : `FAIL · ${fmt(r.reRatio * 100, 1)}%`,
      r.reMatched ? `Re_m = Re_p achieved at Ma ${fmt(r.MaRun, 3)}` : `Capped at Ma 0.30 → Re shortfall`
    );
    setVerdict(
      'v-s-ma',
      r.maOK ? 'pass' : 'fail',
      r.maOK ? `PASS · Ma ${fmt(r.MaReq, 3)}` : `FAIL · Ma ${fmt(r.MaReq, 3)}`,
      `U_req = ${fmt(r.Ureq, 1)} m/s vs ${fmt(r.Ulim, 1)} m/s limit`
    );
    setVerdict(
      'v-s-kmin',
      'info',
      `${fmt(Math.max(1, r.kMin), 2)}×`,
      `Min pressure factor for Re at Ma 0.30`
    );
    setVerdict(
      'v-s-ksame',
      'info',
      `${fmt(r.kSameMach, 1)}×`,
      `Matches Re & Ma_p (${fmt(r.MaPro, 3)}) together`
    );

    const rows = [
      ['Prototype length L_p / model L_m', `${fmt(s.Lp, 2)} m / ${fmt(r.Lm * 1000, 0)} mm`],
      ['Prototype Re_p / Ma_p', `${fmtSci(r.RePro, 2)} / ${fmt(r.MaPro, 3)}`],
      ['Required model speed U_req', `${fmt(r.Ureq, 1)} m/s (Ma ${fmt(r.MaReq, 3)})`],
      ['Incompressible limit (Ma = 0.30)', `${fmt(r.Ulim, 1)} m/s`],
      ['Capped run speed U_run', `${fmt(r.Urun, 1)} m/s (Ma ${fmt(r.MaRun, 3)})`],
      ['Achieved model Re_m', `${fmtSci(r.ReModel, 2)} (${fmt(r.reRatio * 100, 1)}%)`],
      ['Min k for Re at Ma = 0.30', `${fmt(r.kMin, 2)}×`],
      ['Exact Re & Ma factor (k = n)', `${fmt(r.kSameMach, 1)}×`]
    ];
    document.getElementById('tbl-similarity').innerHTML = rows.map(([k, v]) =>
      `<tr><th>${k}</th><td>${v}</td></tr>`
    ).join('');

    drawSimilarity();
  }

  function drawSimilarity() {
    const canvas = document.getElementById('fig-similarity');
    if (!canvas || !canvas.offsetParent) return;
    const { ctx, w, h } = setupCanvas(canvas);
    drawGrid(ctx, w, h, 26);

    const s = state.similarity;
    const r = simMetrics();
    const rAmb = simMetrics(1);

    const padL = 58, padR = 24, padT = 36, padB = 46;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    const xMax = Math.max(1.0, Math.min(1.6, Math.ceil(Math.min(1.5, Math.max(rAmb.MaReq, 0.9)) * 10) / 10 + 0.1));
    const yMax = 1.4;
    const xPx = ma => padL + (ma / xMax) * pw;
    const yPx = ratio => padT + ph - (ratio / yMax) * ph;

    // Shaded zones: Ma < 0.30 (ok) vs Ma > 0.30 (compressible conflict)
    const xLim = xPx(M.MA_INCOMP);
    ctx.fillStyle = T.okBg;
    ctx.fillRect(padL, padT, xLim - padL, ph);
    ctx.fillStyle = T.failBg;
    ctx.fillRect(xLim, padT, padL + pw - xLim, ph);

    // Subtle grid lines inside plot
    ctx.strokeStyle = T.borderSoft;
    ctx.lineWidth = 1;
    const yTicks = [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4];
    yTicks.forEach(yv => {
      const yy = Math.round(yPx(yv)) + 0.5;
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + pw, yy); ctx.stroke();
      ctx.fillStyle = T.dim;
      ctx.font = `600 10px ${MONO}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(fmt(yv, 1), padL - 7, yy);
    });

    const xStep = xMax <= 1.1 ? 0.1 : 0.2;
    for (let xv = 0; xv <= xMax + 1e-6; xv += xStep) {
      const xx = Math.round(xPx(xv)) + 0.5;
      ctx.beginPath(); ctx.moveTo(xx, padT); ctx.lineTo(xx, padT + ph); ctx.stroke();
      ctx.fillStyle = T.dim;
      ctx.font = `600 10px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(fmt(xv, 1), xx, padT + ph + 7);
    }

    // Plot axes frame
    ctx.strokeStyle = T.inkSoft;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(padL, padT, pw, ph);

    // Reference lines: Ma = 0.30 and Re_m / Re_p = 1.0
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = T.warn;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(xLim, padT); ctx.lineTo(xLim, padT + ph); ctx.stroke();
    ctx.strokeStyle = T.ok;
    ctx.beginPath(); ctx.moveTo(padL, yPx(1.0)); ctx.lineTo(padL + pw, yPx(1.0)); ctx.stroke();
    ctx.restore();

    drawLabelPatch(ctx, `Ma = 0.30 limit`, xLim, padT + 12, { size: 10, color: T.warn });
    const tgtX = rAmb.MaReq > 0.68 && rAmb.MaReq <= xMax ? padL + pw * 0.56 : padL + pw - 8;
    const tgtAlign = rAmb.MaReq > 0.68 && rAmb.MaReq <= xMax ? 'center' : 'right';
    drawLabelPatch(ctx, `Re_m = Re_p (target)`, tgtX, yPx(1.0) - 12, { size: 10, align: tgtAlign, color: T.ok });

    // Helper to draw clipped ray from (0, 0) for density factor kVal
    function drawRay(kVal, color, lw, dashed) {
      const slope = kVal * r.air.a / (s.n * s.Up); // (Re_m/Re_p) per unit Ma
      const maEnd = Math.min(xMax, yMax / slope);
      const yEnd = slope * maEnd;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      if (dashed) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(xPx(0), yPx(0));
      ctx.lineTo(xPx(maEnd), yPx(yEnd));
      ctx.stroke();
      ctx.restore();
    }

    // 1. Ambient k = 1 reference ray (always visible for comparison)
    drawRay(1, T.fail, 1.8, s.k > 1);
    // Ambient operating point at Ma_run (capped) & where it hits Re=1
    if (rAmb.MaReq <= xMax) {
      const ax = xPx(rAmb.MaReq), ay = yPx(1.0);
      ctx.save();
      ctx.strokeStyle = T.fail;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax - 5, ay - 5); ctx.lineTo(ax + 5, ay + 5);
      ctx.moveTo(ax + 5, ay - 5); ctx.lineTo(ax - 5, ay + 5);
      ctx.stroke();
      ctx.restore();
      if (s.k > 1 || !rAmb.maOK) {
        drawLabelPatch(ctx, `k=1 Re match: Ma ${fmt(rAmb.MaReq, 2)}`, Math.min(padL + pw - 74, Math.max(padL + 74, ax)), ay + 16, { size: 10, color: T.fail });
      }
    }
    if (!rAmb.reMatched) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(xPx(rAmb.MaRun), yPx(rAmb.reRatio), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = T.paper;
      ctx.fill();
      ctx.strokeStyle = T.fail;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Current tunnel ray (k)
    if (s.k > 1) {
      drawRay(s.k, T.accent, 2.5, false);
    }

    // Current operating point marker
    const opX = xPx(r.MaRun);
    const opY = yPx(r.reRatio);
    const opCol = (r.reMatched && r.maOK) ? T.ok : T.fail;
    ctx.save();
    ctx.beginPath();
    ctx.arc(opX, opY, 6, 0, Math.PI * 2);
    ctx.fillStyle = opCol;
    ctx.fill();
    ctx.strokeStyle = T.paper;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const opText = `k=${fmt(s.k, 1)} · Ma=${fmt(r.MaRun, 2)} · Re=${fmt(r.reRatio * 100, 0)}%`;
    const opLblX = opX < padL + pw * 0.62 ? opX + 12 : opX - 12;
    const opAlign = opX < padL + pw * 0.62 ? 'left' : 'right';
    const opLblY = opY < padT + 38 ? opY + 18 : opY - 16;
    drawLabelPatch(ctx, opText, opLblX, opLblY, { size: 10, align: opAlign, color: opCol, border: opCol });

    // Prototype Mach tick on bottom axis
    if (r.MaPro <= xMax) {
      const px = xPx(r.MaPro);
      ctx.save();
      ctx.strokeStyle = T.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(px, padT + ph); ctx.lineTo(px, padT + ph - 7); ctx.stroke();
      ctx.restore();
    }

    // Top inline legend strip (above plot area -> zero overlap!)
    const compactSim = w < 480;
    drawLabelPatch(ctx, compactSim ? `— k=${fmt(s.k, 1)}` : `— k = ${fmt(s.k, 1)} tunnel`, padL + 2, 16, { size: compactSim ? 9.5 : 10, align: 'left', color: s.k > 1 ? T.accent : T.fail });
    drawLabelPatch(ctx, compactSim ? `--- k=1 amb` : `--- k = 1 ambient`, padL + (compactSim ? 72 : 132), 16, { size: compactSim ? 9.5 : 10, align: 'left', color: T.fail });
    drawLabelPatch(ctx, `Ma_p = ${fmt(r.MaPro, 3)}`, padL + pw, 16, { size: compactSim ? 9.5 : 10, align: 'right', color: T.inkSoft });

    // Axis titles
    ctx.save();
    ctx.fillStyle = T.inkSoft;
    ctx.font = `600 11px ${SUB}`;
    ctx.textAlign = 'center';
    ctx.fillText('Model Mach number  Ma_m', padL + pw / 2, h - 12);
    ctx.translate(16, padT + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('Reynolds ratio  Re_m / Re_p', 0, 0);
    ctx.restore();
  }

  function syncSimInputs() {
    document.getElementById('in-s-n').value = state.similarity.n;
    document.getElementById('in-s-Up').value = state.similarity.Up;
    document.getElementById('in-s-Lp').value = state.similarity.Lp;
    document.getElementById('in-s-k').value = state.similarity.k;
    document.getElementById('in-s-T').value = state.similarity.Tdeg;
  }
  [
    ['in-s-n', 'n'],
    ['in-s-Up', 'Up'],
    ['in-s-Lp', 'Lp'],
    ['in-s-k', 'k'],
    ['in-s-T', 'Tdeg']
  ].forEach(([id, key]) => {
    document.getElementById(id).addEventListener('input', ev => {
      state.similarity[key] = Number(ev.target.value);
      clearPresetActive('sim-presets');
      updateSimUI();
    });
  });
  document.querySelectorAll('#sim-presets .preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      Object.assign(state.similarity, SIM_PRESETS[Number(btn.dataset.preset)]);
      clearPresetActive('sim-presets');
      btn.classList.add('active');
      syncSimInputs();
      updateSimUI();
    });
  });

  /* =========================================================================
     TAB 4 · NOZZLE (QUASI-1D ISENTROPIC, gamma = 1.4)
     ========================================================================= */
  const NOZZLE_PRESETS = [
    { Ae: 1.6875, Ain: 2.50, branch: 'sup' },
    { Ae: 1.1762, Ain: 2.50, branch: 'sup' },
    { Ae: 4.2346, Ain: 3.00, branch: 'sup' },
    { Ae: 1.6875, Ain: 2.50, branch: 'sub' }
  ];

  const nozzleParticles = Array.from({ length: 24 }, (_, i) => ({
    s: i / 24,
    lane: [-0.55, 0, 0.55][i % 3]
  }));

  function updateNozzleUI() {
    const n = state.nozzle;
    const r = M.nozzle({ Ain: n.Ain, Ae: n.Ae, branch: n.branch, N: 121 });
    const inlet = r.pts[0];
    const throat = r.pts.find(q => Math.abs(q.x - r.xt) < 1e-6) || M.isentropic(1);
    const midDiv = r.pts[Math.round(0.7 * (r.pts.length - 1))];
    const exit = r.exit;

    document.getElementById('o-n-Ae').textContent = fmt(n.Ae, 4);
    document.getElementById('o-n-Ain').textContent = fmt(n.Ain, 2);
    document.getElementById('btn-noz-sup').classList.toggle('active', n.branch === 'sup');
    document.getElementById('btn-noz-sub').classList.toggle('active', n.branch === 'sub');
    const is3d = n.mode === '3d';
    const bn3d = document.getElementById('btn-noz-3d');
    const bn2d = document.getElementById('btn-noz-2d');
    const nOrb = document.getElementById('noz-orbit-tools');
    if (bn3d) { bn3d.classList.toggle('active', is3d); bn3d.setAttribute('aria-pressed', String(is3d)); }
    if (bn2d) { bn2d.classList.toggle('active', !is3d); bn2d.setAttribute('aria-pressed', String(!is3d)); }
    if (nOrb) nOrb.classList.toggle('hidden-orbit', !is3d);
    const figN = document.getElementById('fig-nozzle');
    if (figN) figN.classList.toggle('is-3d', is3d);
    const lblN = document.getElementById('lbl-fig-nozzle');
    if (lblN) {
      lblN.textContent = is3d
        ? 'FIG. 4 · CONVERGENT–DIVERGENT NOZZLE (3D + QUASI-1D PLOT, γ = 1.4)'
        : 'FIG. 4 · CONVERGENT–DIVERGENT NOZZLE (2D CONTOUR + PLOT, γ = 1.4)';
    }
    const hintN = document.getElementById('hint-nozzle');
    if (hintN) {
      hintN.textContent = is3d
        ? 'Drag upper 3D nozzle to orbit · Scroll or buttons to rotate · Double-click to reset'
        : '2D contour aligned with M(x) and p(x)/p₀ profiles across sonic throat x/L = 0.40';
    }

    setVerdict('v-n-M', 'info', fmt(exit.M, 3), `Throat M* = 1.000 at x/L = 0.40`);
    setVerdict('v-n-p', 'info', fmt(exit.p, 4), `Throat p*/p₀ = ${fmt(throat.p, 4)}`);
    setVerdict('v-n-T', 'info', fmt(exit.T, 4), `Exit ρ_e/ρ₀ = ${fmt(exit.rho, 4)}`);
    setVerdict(
      'v-n-br',
      n.branch === 'sup' ? 'pass' : 'info',
      n.branch === 'sup' ? 'SUPERSONIC' : 'SUBSONIC',
      n.branch === 'sup' ? `Accelerates past throat (M_e > 1)` : `Decelerates past throat (M_e < 1)`
    );

    const rows = [
      ['Inlet (x = 0)', inlet],
      ['Throat (x = 0.4)', throat],
      ['Diverging (x = 0.7)', midDiv],
      ['Exit (x = 1.0)', exit]
    ];
    document.getElementById('tbl-nozzle').innerHTML =
      `<thead><tr><th>Station</th><th>A/A*</th><th>M</th><th>p/p₀</th><th>T/T₀</th><th>ρ/ρ₀</th></tr></thead><tbody>` +
      rows.map(([label, q]) =>
        `<tr><th>${label}</th><td>${fmt(q.A, 3)}</td><td>${fmt(q.M, 3)}</td><td>${fmt(q.p, 4)}</td><td>${fmt(q.T, 4)}</td><td>${fmt(q.rho, 4)}</td></tr>`
      ).join('') + '</tbody>';

    drawNozzle();
  }

  function drawNozzle() {
    const canvas = document.getElementById('fig-nozzle');
    if (!canvas || !canvas.offsetParent) return;
    const { ctx, w, h } = setupCanvas(canvas);
    drawGrid(ctx, w, h, 26);

    const n = state.nozzle;
    const r = M.nozzle({ Ain: n.Ain, Ae: n.Ae, branch: n.branch, N: 121 });

    const padL = 56, padR = 56;
    const pw = w - padL - padR;
    const xPx = x => padL + x * pw;
    const xtPx = xPx(r.xt);
    const is3d = n.mode === '3d' && !!S3D;

    // Upper panel: either interactive 3D cutaway nozzle or 2D hatched contour
    const topY0 = is3d ? 4 : 26;
    const topH = Math.round(h * (is3d ? 0.43 : 0.36));
    const wallPad = is3d ? 8 : 14;

    if (is3d) {
      S3D.renderNozzle3D(ctx, { x: 6, y: topY0, w: w - 12, h: topH }, n, r, state.animPhase, n.cam);
      // Clean divider hairline between upper 3D nozzle and lower quantitative plot
      ctx.save();
      ctx.strokeStyle = T.borderSoft;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(12, topY0 + topH + 3.5);
      ctx.lineTo(w - 12, topY0 + topH + 3.5);
      ctx.stroke();
      ctx.restore();
    } else {
      const nozMidY = topY0 + topH * 0.52;
      const maxA = Math.max(n.Ain, n.Ae, 2.0);
      const maxR = Math.sqrt(maxA);
      const scaleR = (topH * 0.40) / maxR;
      const halfHAt = A => Math.max(10, Math.sqrt(A) * scaleR);

      // Hatched outer wall blocks above & below nozzle
      drawHatchClip(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(xPx(0), topY0);
        ctx.lineTo(xPx(1), topY0);
        for (let i = r.pts.length - 1; i >= 0; i--) {
          const q = r.pts[i];
          ctx.lineTo(xPx(q.x), nozMidY - halfHAt(q.A));
        }
        ctx.closePath();
      }, { x: padL, y: topY0, w: pw, h: topH * 0.52 }, 7);

      drawHatchClip(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(xPx(0), topY0 + topH);
        ctx.lineTo(xPx(1), topY0 + topH);
        for (let i = r.pts.length - 1; i >= 0; i--) {
          const q = r.pts[i];
          ctx.lineTo(xPx(q.x), nozMidY + halfHAt(q.A));
        }
        ctx.closePath();
      }, { x: padL, y: nozMidY, w: pw, h: topH * 0.52 }, 7);

      // Nozzle interior fill + solid outlines
      ctx.save();
      ctx.beginPath();
      r.pts.forEach((q, i) => {
        const xx = xPx(q.x), yy = nozMidY - halfHAt(q.A);
        if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      });
      for (let i = r.pts.length - 1; i >= 0; i--) {
        const q = r.pts[i];
        ctx.lineTo(xPx(q.x), nozMidY + halfHAt(q.A));
      }
      ctx.closePath();
      ctx.fillStyle = T.paper;
      ctx.fill();

      ctx.strokeStyle = T.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      r.pts.forEach((q, i) => {
        const xx = xPx(q.x), yy = nozMidY - halfHAt(q.A);
        if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      });
      ctx.stroke();
      ctx.beginPath();
      r.pts.forEach((q, i) => {
        const xx = xPx(q.x), yy = nozMidY + halfHAt(q.A);
        if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      });
      ctx.stroke();
      ctx.restore();

      drawCenterLine(ctx, padL - 10, nozMidY, padL + pw + 10, nozMidY);

      // Animated particles inside nozzle (speed proportional to u/a0 = M * sqrt(T/T0))
      const cumT = [0];
      for (let i = 1; i < r.pts.length; i++) {
        const dx = r.pts[i].x - r.pts[i - 1].x;
        const v0 = r.pts[i - 1].M * Math.sqrt(r.pts[i - 1].T);
        const v1 = r.pts[i].M * Math.sqrt(r.pts[i].T);
        cumT.push(cumT[i - 1] + dx / Math.max(0.08, 0.5 * (v0 + v1)));
      }
      const totT = cumT[cumT.length - 1] || 1;
      const shift = state.animPhase * 0.24;
      ctx.save();
      nozzleParticles.forEach(p => {
        const t = (((p.s + shift) % 1) + 1) % 1 * totT;
        let lo = 0, hi = cumT.length - 1;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (cumT[mid] <= t) lo = mid; else hi = mid;
        }
        const a = (t - cumT[lo]) / ((cumT[hi] - cumT[lo]) || 1);
        const q0 = r.pts[lo], q1 = r.pts[hi];
        const x = q0.x + (q1.x - q0.x) * a;
        const A = q0.A + (q1.A - q0.A) * a;
        const Mloc = q0.M + (q1.M - q0.M) * a;
        const px = xPx(x);
        const py = nozMidY + p.lane * halfHAt(A) * 0.72;
        const len = 6 + Math.min(18, Mloc * 6);
        ctx.strokeStyle = Mloc >= 1 ? T.accent : T.inkSoft;
        ctx.lineWidth = Mloc >= 1 ? 1.8 : 1.3;
        ctx.beginPath();
        ctx.moveTo(px - len * 0.5, py);
        ctx.lineTo(px + len * 0.5, py);
        ctx.moveTo(px + len * 0.5 - 3.5, py - 2.4);
        ctx.lineTo(px + len * 0.5, py);
        ctx.lineTo(px + len * 0.5 - 3.5, py + 2.4);
        ctx.stroke();
      });
      ctx.restore();

      // Nozzle station labels
      const compactNoz = w < 500;
      drawLabelPatch(ctx, compactNoz ? `A_in=${fmt(n.Ain, 1)}` : `A_in/A* = ${fmt(n.Ain, 2)}`, padL + 2, topY0 - 10, { size: compactNoz ? 9.5 : 10, align: 'left', color: T.inkSoft });
      drawLabelPatch(ctx, compactNoz ? `A* (M=1)` : `THROAT A* (M = 1)`, xtPx, topY0 - 10, { size: compactNoz ? 9.5 : 10, color: T.accent });
      drawLabelPatch(ctx, compactNoz ? `A_e=${fmt(n.Ae, 2)}` : `A_e/A* = ${fmt(n.Ae, 3)}`, padL + pw - 2, topY0 - 10, { size: compactNoz ? 9.5 : 10, align: 'right', color: T.inkSoft });
    }

    // Lower panel: M(x) (left axis, --accent) & p(x)/p0 (right axis, --st-warn)
    const botY0 = topY0 + topH + wallPad + 22;
    const botH = h - botY0 - 38;
    const Mmax = Math.max(2.5, Math.ceil((Math.max(r.exit.M, 1.5) + 0.35) * 2) / 2);
    const yMach = mVal => botY0 + botH - (mVal / Mmax) * botH;
    const yPres = pVal => botY0 + botH - pVal * botH;

    // Inline legend above lower plot
    drawLabelPatch(ctx, `— M(x) [left axis]`, padL + 4, botY0 - 12, { size: 10, align: 'left', color: T.accent });
    drawLabelPatch(ctx, `— p(x)/p₀ [right axis]`, padL + pw - 4, botY0 - 12, { size: 10, align: 'right', color: T.warn });

    // Grid inside lower plot
    ctx.strokeStyle = T.borderSoft;
    ctx.lineWidth = 1;
    const mStep = Mmax <= 3 ? 0.5 : 1.0;
    for (let mv = 0; mv <= Mmax + 1e-6; mv += mStep) {
      const yy = Math.round(yMach(mv)) + 0.5;
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + pw, yy); ctx.stroke();
      ctx.fillStyle = T.accent;
      ctx.font = `600 10px ${MONO}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(fmt(mv, 1), padL - 7, yy);
    }
    [0, 0.2, 0.4, 0.6, 0.8, 1.0].forEach(pv => {
      const yy = Math.round(yPres(pv)) + 0.5;
      ctx.fillStyle = T.warn;
      ctx.font = `600 10px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(fmt(pv, 1), padL + pw + 7, yy);
    });
    [0, 0.2, 0.4, 0.6, 0.8, 1.0].forEach(xv => {
      const xx = Math.round(xPx(xv)) + 0.5;
      ctx.beginPath(); ctx.moveTo(xx, botY0); ctx.lineTo(xx, botY0 + botH); ctx.stroke();
      ctx.fillStyle = T.dim;
      ctx.font = `600 10px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(fmt(xv, 1), xx, botY0 + botH + 6);
    });

    // Plot border
    ctx.strokeStyle = T.inkSoft;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(padL, botY0, pw, botH);

    // Continuous dashed vertical throat line (spans contour+plot in 2D, plot only in 3D)
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = T.accentLine;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(xtPx, is3d ? botY0 : topY0);
    ctx.lineTo(xtPx, botY0 + botH);
    ctx.stroke();
    // Horizontal M = 1 reference line
    ctx.strokeStyle = T.dim;
    ctx.beginPath();
    ctx.moveTo(padL, yMach(1));
    ctx.lineTo(padL + pw, yMach(1));
    ctx.stroke();
    ctx.restore();

    // Curve 1: p(x)/p0 (--st-warn)
    ctx.save();
    ctx.strokeStyle = T.warn;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    r.pts.forEach((q, i) => {
      const xx = xPx(q.x), yy = yPres(q.p);
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    });
    ctx.stroke();

    // Curve 2: M(x) (--accent)
    ctx.strokeStyle = T.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    r.pts.forEach((q, i) => {
      const xx = xPx(q.x), yy = yMach(q.M);
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    });
    ctx.stroke();
    ctx.restore();

    // Key point dots + non-overlapping callouts
    const thP = M.pRatio(1);
    const dots = [
      { x: xtPx, y: yMach(1), col: T.accent },
      { x: xtPx, y: yPres(thP), col: T.warn },
      { x: xPx(1), y: yMach(r.exit.M), col: T.accent },
      { x: xPx(1), y: yPres(r.exit.p), col: T.warn }
    ];
    dots.forEach(d => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(d.x, d.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = d.col;
      ctx.fill();
      ctx.strokeStyle = T.paper;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    });

    // Throat & exit labels spaced cleanly apart
    const ymTh = yMach(1), ypTh = yPres(thP);
    drawLabelPatch(ctx, `M*=1`, xtPx - 8, ymTh - 11, { size: 10, align: 'right', color: T.accent });
    drawLabelPatch(ctx, `p*/p₀=0.528`, xtPx + 8, Math.abs(ypTh - ymTh) < 18 ? ypTh + 14 : ypTh - 11, { size: 10, align: 'left', color: T.warn });

    let ymEx = yMach(r.exit.M);
    let ypEx = yPres(r.exit.p);
    let lblMY = Math.max(botY0 + 12, Math.min(botY0 + botH - 12, ymEx - 11));
    let lblPY = Math.max(botY0 + 12, Math.min(botY0 + botH - 12, ypEx + 12));
    if (Math.abs(lblMY - lblPY) < 18) {
      if (ymEx <= ypEx) { lblMY = Math.max(botY0 + 11, ymEx - 13); lblPY = Math.min(botY0 + botH - 11, ypEx + 13); }
      else { lblPY = Math.max(botY0 + 11, ypEx - 13); lblMY = Math.min(botY0 + botH - 11, ymEx + 13); }
    }
    drawLabelPatch(ctx, `M_e = ${fmt(r.exit.M, 2)}`, xPx(1) - 8, lblMY, { size: 10, align: 'right', color: T.accent });
    drawLabelPatch(ctx, `p_e/p₀ = ${fmt(r.exit.p, 3)}`, xPx(1) - 8, lblPY, { size: 10, align: 'right', color: T.warn });

    // Axis titles
    ctx.save();
    ctx.fillStyle = T.inkSoft;
    ctx.font = `600 11px ${SUB}`;
    ctx.textAlign = 'center';
    ctx.fillText('Axial position  x / L', padL + pw / 2, h - 10);
    ctx.save();
    ctx.translate(15, botY0 + botH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = T.accent;
    ctx.fillText('Mach  M(x)', 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(w - 14, botY0 + botH / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = T.warn;
    ctx.fillText('Pressure  p / p₀', 0, 0);
    ctx.restore();
    ctx.restore();
  }

  function syncNozzleInputs() {
    document.getElementById('in-n-Ae').value = state.nozzle.Ae;
    document.getElementById('in-n-Ain').value = state.nozzle.Ain;
  }
  const figNozzle = document.getElementById('fig-nozzle');
  attachOrbitControls(figNozzle, {
    is3D: () => state.nozzle.mode === '3d',
    inRegion: ev => {
      const r = figNozzle.getBoundingClientRect();
      return (ev.clientY - r.top) <= r.height * 0.48;
    },
    getCam: () => state.nozzle.cam,
    getDefault: () => ({ yaw: -0.26, pitch: 0.22 }),
    yawLimits: () => [-0.95, 0.95],
    pitchLimits: () => [-0.34, 0.72],
    redraw: drawNozzle,
    btnLeft: document.getElementById('btn-noz-rot-l'),
    btnRight: document.getElementById('btn-noz-rot-r'),
    btnReset: document.getElementById('btn-noz-rot-reset')
  });
  document.getElementById('btn-noz-3d').addEventListener('click', () => {
    state.nozzle.mode = '3d'; updateNozzleUI();
  });
  document.getElementById('btn-noz-2d').addEventListener('click', () => {
    state.nozzle.mode = '2d'; updateNozzleUI();
  });
  document.getElementById('btn-noz-sup').addEventListener('click', () => {
    state.nozzle.branch = 'sup'; clearPresetActive('nozzle-presets'); updateNozzleUI();
  });
  document.getElementById('btn-noz-sub').addEventListener('click', () => {
    state.nozzle.branch = 'sub'; clearPresetActive('nozzle-presets'); updateNozzleUI();
  });
  document.getElementById('in-n-Ae').addEventListener('input', ev => {
    state.nozzle.Ae = Number(ev.target.value); clearPresetActive('nozzle-presets'); updateNozzleUI();
  });
  document.getElementById('in-n-Ain').addEventListener('input', ev => {
    state.nozzle.Ain = Number(ev.target.value); clearPresetActive('nozzle-presets'); updateNozzleUI();
  });
  document.querySelectorAll('#nozzle-presets .preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      Object.assign(state.nozzle, NOZZLE_PRESETS[Number(btn.dataset.preset)]);
      clearPresetActive('nozzle-presets');
      btn.classList.add('active');
      syncNozzleInputs();
      updateNozzleUI();
    });
  });

  /* ---------- render dispatcher, resize & animation loop ---------- */
  function renderActive() {
    T = readTokens();
    if (state.view === 'circuit') drawCircuit();
    else if (state.view === 'balance') drawBalance();
    else if (state.view === 'similarity') drawSimilarity();
    else if (state.view === 'nozzle') drawNozzle();
  }

  window.addEventListener('resize', renderActive);

  let lastTs = performance.now();
  let rafId = 0;
  function tick(ts) {
    rafId = 0;
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    if (state.playing && !document.hidden) {
      state.animPhase += dt;
      if (state.view === 'circuit') drawCircuit();
      else if (state.view === 'balance') drawBalance();
      else if (state.view === 'nozzle') drawNozzle();
      rafId = requestAnimationFrame(tick);
    }
  }
  function ensureRaf() {
    if (!rafId && state.playing && !document.hidden) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    } else {
      ensureRaf();
    }
  });

  /* ---------- init ---------- */
  buildPartKey();
  syncCircuitInputs();
  updateCircuitUI();

  loadTrials();
  syncBalanceInputs();
  updateBalanceUI();
  renderNotebook();

  syncSimInputs();
  updateSimUI();

  syncNozzleInputs();
  updateNozzleUI();

  // Optional URL params (?tab=balance&mode=2d&circuit=open etc.) for direct deep-linking & verification
  const qParams = new URLSearchParams(window.location.search);
  const qMode = qParams.get('mode');
  if (qMode === '2d' || qMode === '3d') {
    state.circuit.mode = qMode;
    state.balance.mode = qMode;
    state.nozzle.mode = qMode;
    updateCircuitUI();
    updateBalanceUI();
    updateNozzleUI();
  }
  const qCir = qParams.get('circuit');
  if (qCir === 'open' || qCir === 'closed') {
    state.circuit.type = qCir;
    updateCircuitUI();
  }
  const qTab = qParams.get('tab');
  if (qTab && ['circuit', 'balance', 'similarity', 'nozzle', 'about'].includes(qTab)) {
    switchView(qTab);
  }

  ensureRaf();
})();
