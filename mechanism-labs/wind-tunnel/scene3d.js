/* Wind Tunnel Lab · 3D procedural oblique/orbit renderer.
   Classic script exporting window.WindTunnel3D (loaded before app.js).
   All colours are derived at runtime from /design/xallace-ui.css tokens via getComputedStyle;
   no hardcoded hex or rgb literals appear in this file. */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const MONO = '"Iosevka Charon Mono", ui-monospace, monospace';

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => {
    const u = clamp(t, 0, 1);
    return u * u * (3 - 2 * u);
  };
  const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

  /* ---------- runtime CSS token colour mixer (zero hardcoded palette values) ---------- */
  function parseColorToRgb(str) {
    if (!str) return [128, 128, 128];
    const s = str.trim();
    if (s.startsWith('#')) {
      let h = s.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return [
        parseInt(h.slice(0, 2), 16) || 0,
        parseInt(h.slice(2, 4), 16) || 0,
        parseInt(h.slice(4, 6), 16) || 0
      ];
    }
    const nums = s.match(/[\d.]+/g);
    if (nums && nums.length >= 3) {
      return [Number(nums[0]), Number(nums[1]), Number(nums[2])];
    }
    return [128, 128, 128];
  }

  function rgba(rgb, a) {
    return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${a})`;
  }

  function mixRgb(a, b, t) {
    return [
      mix(a[0], b[0], t),
      mix(a[1], b[1], t),
      mix(a[2], b[2], t)
    ];
  }

  function mixRgba(a, b, t, alpha) {
    return rgba(mixRgb(a, b, t), alpha);
  }

  function buildPalette() {
    const cs = getComputedStyle(document.documentElement);
    const get = name => cs.getPropertyValue(name).trim();
    const paper = parseColorToRgb(get('--draw-paper'));
    const panel = parseColorToRgb(get('--bg-panel'));
    const card = parseColorToRgb(get('--bg-card-solid'));
    const ink = parseColorToRgb(get('--draw-ink'));
    const inkSoft = parseColorToRgb(get('--draw-ink-soft'));
    const dim = parseColorToRgb(get('--draw-dim'));
    const accent = parseColorToRgb(get('--accent'));
    const ok = parseColorToRgb(get('--st-ok'));
    const warn = parseColorToRgb(get('--st-warn'));
    const fail = parseColorToRgb(get('--st-fail'));
    const info = parseColorToRgb(get('--st-info'));
    return {
      raw: {
        paper: get('--draw-paper'),
        grid: get('--draw-grid'),
        ink: get('--draw-ink'),
        inkSoft: get('--draw-ink-soft'),
        dim: get('--draw-dim'),
        accent: get('--accent'),
        ok: get('--st-ok'),
        warn: get('--st-warn'),
        fail: get('--st-fail'),
        info: get('--st-info')
      },
      paper, panel, card, ink, inkSoft, dim, accent, ok, warn, fail, info,
      // Derived architectural tones for dark-theme 3D drafting
      shellBack: mixRgba(card, dim, 0.16, 0.94),
      shellFloor: mixRgba(card, dim, 0.28, 0.94),
      shellSideFar: mixRgba(card, dim, 0.22, 0.92),
      shellSideNear: mixRgba(card, inkSoft, 0.26, 0.88),
      shellLid: mixRgba(card, inkSoft, 0.24, 0.62),
      shellFront: mixRgba(card, dim, 0.30, 0.54),
      shellGlass: mixRgba(accent, ink, 0.20, 0.10),
      shellHiBack: mixRgba(card, accent, 0.26, 0.94),
      shellHiFloor: mixRgba(card, accent, 0.34, 0.94),
      shellHiSide: mixRgba(card, accent, 0.30, 0.92),
      shellHiLid: mixRgba(card, accent, 0.30, 0.56),
      rim: mixRgba(inkSoft, ink, 0.35, 0.88),
      rimSoft: rgba(dim, 0.62),
      rimHi: rgba(accent, 0.96),
      meshLine: rgba(inkSoft, 0.62),
      meshHi: rgba(accent, 0.88),
      vane: mixRgba(warn, ink, 0.32, 0.88),
      vaneHi: rgba(accent, 0.95),
      modelTop: mixRgba(warn, ink, 0.38, 0.96),
      modelMid: mixRgba(warn, ink, 0.16, 0.96),
      modelBot: mixRgba(warn, card, 0.36, 0.96),
      modelEdge: mixRgba(warn, card, 0.62, 0.95),
      modelFusLight: mixRgba(warn, ink, 0.44, 0.96),
      modelFusDark: mixRgba(warn, card, 0.32, 0.96),
      fanBlade: mixRgba(warn, inkSoft, 0.30, 0.94),
      fanBladeHi: mixRgba(accent, ink, 0.25, 0.95),
      fanEdge: mixRgba(card, warn, 0.38, 0.92),
      fanHub: mixRgba(warn, ink, 0.48, 0.96),
      hardware: mixRgba(inkSoft, dim, 0.35, 0.92),
      hardwareDark: mixRgba(card, dim, 0.35, 0.95),
      wire: rgba(ink, 0.84),
      flowSlow: rgba(inkSoft, 0.72),
      flowMid: mixRgba(inkSoft, accent, 0.52, 0.86),
      flowFast: rgba(accent, 0.96),
      flowTrack: rgba(accent, 0.22),
      flowTrackSlow: rgba(inkSoft, 0.16),
      lift: rgba(ok, 0.98),
      drag: rgba(warn, 0.98),
      moment: rgba(accent, 0.98),
      stall: rgba(warn, 0.86)
    };
  }

  /* ---------- unified 3D orbit camera & painter scene builder ---------- */
  // World coordinates: X = horizontal (flow left -> right), Y = vertical UP, Z = transverse (+Z toward viewer).
  function createCamera(rect, bounds, yaw, pitch, zoom) {
    const zMul = zoom || 1;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);

    function raw(p) {
      const x = p[0], y = p[1], z = p[2];
      const rx = x * cy + z * sy;
      const rz = -x * sy + z * cy;
      return [
        rx,
        -y * cp + rz * sp,
        y * sp + rz * cp
      ];
    }

    const xs = [bounds[0], bounds[1]];
    const ys = [bounds[2], bounds[3]];
    const zs = [bounds[4], bounds[5]];
    let loX = Infinity, hiX = -Infinity, loY = Infinity, hiY = -Infinity;
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        for (let k = 0; k < 2; k++) {
          const v = raw([xs[i], ys[j], zs[k]]);
          if (v[0] < loX) loX = v[0];
          if (v[0] > hiX) hiX = v[0];
          if (v[1] < loY) loY = v[1];
          if (v[1] > hiY) hiY = v[1];
        }
      }
    }
    const padX = rect.w < 430 ? 22 : 38;
    const padY = rect.h < 230 ? 18 : 30;
    const scale = zMul * Math.min(
      (rect.w - padX) / Math.max(1e-3, hiX - loX),
      (rect.h - padY) / Math.max(1e-3, hiY - loY)
    );
    const midX = 0.5 * (loX + hiX);
    const midY = 0.5 * (loY + hiY);
    const ox = rect.x + rect.w * 0.5 - scale * midX;
    const oy = rect.y + rect.h * 0.5 - scale * midY;

    function project(p) {
      const v = raw(p);
      return [ox + scale * v[0], oy + scale * v[1], v[2]];
    }

    return { project, raw, scale, rect, yaw, pitch };
  }

  function drawPoly2(ctx, pts, fill, stroke, lw, dash) {
    if (!pts.length) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.setLineDash(dash || []);
      ctx.lineWidth = lw || 1;
      ctx.strokeStyle = stroke;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawCircle2(ctx, x, y, r, fill, stroke, lw) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }

  function drawLabelBadge(ctx, text, x, y, pal, opts) {
    const o = opts || {};
    const size = o.size || 10;
    const align = o.align || 'center';
    const padX = o.padX != null ? o.padX : 4.5;
    const padY = o.padY != null ? o.padY : 2;
    ctx.save();
    ctx.font = `600 ${size}px ${MONO}`;
    const tw = ctx.measureText(text).width;
    let rx = x - tw * 0.5 - padX;
    if (align === 'left') rx = x - padX;
    else if (align === 'right') rx = x - tw - padX;
    const ry = y - size * 0.56 - padY;
    const rw = tw + padX * 2;
    const rh = size * 1.18 + padY * 2;
    ctx.fillStyle = o.bg || rgba(pal.paper, 0.90);
    ctx.fillRect(rx, ry, rw, rh);
    if (o.border) {
      ctx.strokeStyle = o.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
    }
    ctx.fillStyle = o.color || pal.raw.ink;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function createScene(cam) {
    const items = [];
    const anchors = {};

    function addItem(points, style, bias) {
      const screen = points.map(cam.project);
      let dSum = 0;
      for (let i = 0; i < screen.length; i++) dSum += screen[i][2];
      items.push(Object.assign({ screen, depth: dSum / screen.length + (bias || 0) }, style));
    }

    function poly(points, fill, stroke, width, bias) {
      addItem(points, { kind: 'poly', fill, stroke: stroke || null, width: width || 1 }, bias);
    }
    function line(points, color, width, bias, dash) {
      addItem(points, { kind: 'line', fill: null, stroke: color, width: width || 1, dash: dash || [] }, bias);
    }
    function dot(p, r, fill, stroke, bias) {
      addItem([p], { kind: 'dot', r, fill, stroke: stroke || null }, bias);
    }
    function arrow(a, b, color, width, bias) {
      addItem([a, b], { kind: 'arrow', color, width: width || 2.1 }, bias != null ? bias : 40);
    }
    function anchor(key, p, offset) {
      anchors[key] = { p, offset: offset || [0, -18] };
    }

    function draw(ctx) {
      items.sort((a, b) => a.depth - b.depth);
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (let i = 0; i < items.length; i++) {
        const m = items[i];
        if (m.kind === 'dot') {
          const p = m.screen[0];
          drawCircle2(ctx, p[0], p[1], m.r, m.fill, m.stroke, 1.1);
        } else if (m.kind === 'arrow') {
          const p = m.screen[0], q = m.screen[1];
          const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (len < 1.5) continue;
          const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const hl = Math.min(9.5, Math.max(4, len * 0.34));
          drawPoly2(ctx, [p, [q[0] - ca * hl * 0.65, q[1] - sa * hl * 0.65]], null, m.color, m.width);
          drawPoly2(ctx, [
            q,
            [q[0] - hl * ca - hl * 0.46 * sa, q[1] - hl * sa + hl * 0.46 * ca],
            [q[0] - hl * ca + hl * 0.46 * sa, q[1] - hl * sa - hl * 0.46 * ca]
          ], m.color, null, 1);
        } else {
          drawPoly2(ctx, m.screen, m.fill, m.stroke, m.width, m.dash);
        }
      }
      ctx.restore();
    }

    return { poly, line, dot, arrow, anchor, draw, anchors, cam };
  }

  /* ---------- reusable 3D mechanical primitives ---------- */
  function drawBox3(sc, cx, cy, cz, dx, dy, dz, fill, edge, bias) {
    const c = [];
    for (let i = 0; i < 8; i++) {
      c.push([
        cx + (i & 1 ? 0.5 : -0.5) * dx,
        cy + (i & 2 ? 0.5 : -0.5) * dy,
        cz + (i & 4 ? 0.5 : -0.5) * dz
      ]);
    }
    const faces = [
      [0, 1, 3, 2], [4, 5, 7, 6],
      [0, 1, 5, 4], [2, 3, 7, 6],
      [0, 2, 6, 4], [1, 3, 7, 5]
    ];
    for (let i = 0; i < faces.length; i++) {
      sc.poly(faces[i].map(idx => c[idx]), fill, edge, 0.85, bias || 0);
    }
  }

  function drawRevolvedBody(sc, center, rings, colors, theta0, segs, bias) {
    const n = segs || 16;
    const t0 = theta0 || 0;
    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < n; i++) {
        const pts = [[j, i], [j + 1, i], [j + 1, i + 1], [j, i + 1]].map(([rIdx, aIdx]) => {
          const ring = rings[rIdx];
          const t = t0 + (aIdx * TAU) / n;
          return [
            center[0] + ring[0],
            center[1] + ring[1] * Math.cos(t),
            center[2] + ring[2] * Math.sin(t)
          ];
        });
        const shade = Math.cos(t0 + ((i + 0.5) * TAU) / n) * 0.5 + 0.5;
        const ci = Math.min(colors.length - 1, Math.floor(shade * colors.length));
        sc.poly(pts, colors[ci], null, 0.5, bias || 0);
      }
    }
  }

  /** Procedural 3D swept wing (and optional fuselage/empennage) model.
   *  Positive alphaDeg pitches nose UP (LE at -X moves +Y, TE at +X moves -Y). */
  function drawWingModel3D(sc, center, size, alphaDeg, pal, opts) {
    const o = opts || {};
    const full = o.full !== false;
    const spanScale = o.spanScale || 1.0;
    const chordScale = o.chordScale || 1.0;
    const a = alphaDeg * DEG;
    const ca = Math.cos(a), sa = Math.sin(a);
    const xf = (x, y, z) => {
      const sx = x * chordScale;
      return [
        center[0] + size * (sx * ca + y * sa),
        center[1] + size * (-sx * sa + y * ca),
        center[2] + size * z * spanScale
      ];
    };
    const edgeCol = o.highlight ? pal.rimHi : pal.modelEdge;
    const surf = (pts, paint) => sc.poly(pts.map(p => xf(p[0], p[1], p[2])), paint, edgeCol, 0.65, o.bias || 0);

    // NACA-like symmetric/cambered 4-panel lofted wings (left & right)
    const wingShades = [pal.modelTop, pal.modelMid, pal.modelBot, pal.modelMid];
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const sign = sIdx === 0 ? -1 : 1;
      const root = [[-12, 0.1, sign * 1.4], [-5, 2.0, sign * 1.3], [11, 0.0, sign * 1.5], [-5, -1.35, sign * 1.4]];
      const tip = [[-6, 0.1, sign * 22], [-2, 1.15, sign * 22], [7, 0.0, sign * 21.2], [-2, -0.85, sign * 22]];
      for (let j = 0; j < 4; j++) {
        surf([root[j], tip[j], tip[(j + 1) % 4], root[(j + 1) % 4]], wingShades[j]);
      }
      surf(tip, pal.modelMid);
      if (full) {
        surf([[14, 0.8, sign * 1.0], [21.5, 0.8, sign * 7.8], [24.5, 0.8, sign * 5.8], [23.5, 0.8, sign * 1.0]], pal.modelMid);
      }
    }

    if (full) {
      const knots = [[-22, 0.15], [-19, 1.85], [-12, 2.2], [2, 1.95], [14, 1.0], [22.5, 0.45], [24.5, 0.02]];
      const n = 14;
      for (let j = 0; j < knots.length - 1; j++) {
        for (let i = 0; i < n; i++) {
          const body = [[j, i], [j + 1, i], [j + 1, i + 1], [j, i + 1]].map(([k, v]) =>
            xf(knots[k][0], knots[k][1] * Math.cos((v * TAU) / n), knots[k][1] * Math.sin((v * TAU) / n))
          );
          const lit = Math.cos(((i + 0.5) * TAU) / n) > 0.15;
          sc.poly(body, lit ? pal.modelFusLight : pal.modelFusDark, null, 0.5, o.bias || 0);
        }
      }
      // Vertical tail fin
      surf([[14, 0.8, 0], [19.8, 6.8, 0], [23, 6.8, 0], [23, 0.8, 0]], pal.modelMid);
    }
    return xf;
  }

  /** 3D spinning 5-blade drive fan centred at frame local axle (0, 0, 0). */
  function drawFan3D(sc, frame, spinRad, pal, highlight) {
    const r = Math.min(frame.h, frame.d) * 0.86;
    const at = (along, yOff, zOff) => [
      frame.c[0] + frame.t[0] * along + frame.up[0] * yOff + frame.lat[0] * zOff,
      frame.c[1] + frame.t[1] * along + frame.up[1] * yOff + frame.lat[1] * zOff,
      frame.c[2] + frame.t[2] * along + frame.up[2] * yOff + frame.lat[2] * zOff
    ];
    const bladeFill = highlight ? pal.fanBladeHi : pal.fanBlade;
    const bladeEdge = highlight ? pal.rimHi : pal.fanEdge;

    // 4 stator support struts to duct wall
    for (let k = 0; k < 4; k++) {
      const a = (k + 0.5) * (TAU / 4);
      sc.line([at(4.5, 0, 0), at(4.5, frame.h * 0.96 * Math.cos(a), frame.d * 0.96 * Math.sin(a))], pal.rimSoft, 1.1, 0);
    }

    // 5 twisted rotor blades rotating smoothly around exact local hub (0, 0, 0)
    for (let i = 0; i < 5; i++) {
      const t = spinRad + (TAU * i) / 5;
      const loc = (along, rad, twist) => at(along, rad * Math.cos(t + twist), rad * Math.sin(t + twist));
      sc.poly([
        loc(-1.6, r * 0.18, -0.36),
        loc(-1.8, r * 0.92, -0.14),
        loc(1.2, r * 0.98, 0.12),
        loc(2.0, r * 0.86, 0.34),
        loc(1.2, r * 0.18, 0.46)
      ], bladeFill, bladeEdge, 0.8, 1.5);
    }

    // Spinner shaft & nose cone
    sc.line([at(-5.2, 0, 0), at(8.5, 0, 0)], highlight ? pal.rimHi : pal.fanHub, 4.2, 2);
    sc.dot(at(-3.2, 0, 0), 3.4, highlight ? pal.raw.accent : pal.fanHub, pal.fanEdge, 2.5);
  }

  function drawFrameHoop(sc, f, color, width, bias, dash) {
    const corner = (u, v) => [
      f.c[0] + f.up[0] * u * f.h + f.lat[0] * v * f.d,
      f.c[1] + f.up[1] * u * f.h + f.lat[1] * v * f.d,
      f.c[2] + f.up[2] * u * f.h + f.lat[2] * v * f.d
    ];
    sc.line([
      corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), corner(-1, -1)
    ], color, width || 1.15, bias || 0.4, dash || []);
  }

  function drawFrameMesh(sc, f, divs, pal, highlight) {
    const col = highlight ? pal.meshHi : pal.meshLine;
    const corner = (u, v) => [
      f.c[0] + f.up[0] * u * f.h + f.lat[0] * v * f.d,
      f.c[1] + f.up[1] * u * f.h + f.lat[1] * v * f.d,
      f.c[2] + f.up[2] * u * f.h + f.lat[2] * v * f.d
    ];
    for (let i = 1; i < divs; i++) {
      const k = -1 + (2 * i) / divs;
      sc.line([corner(k, -1), corner(k, 1)], col, 0.85, 0.2);
      sc.line([corner(-1, k), corner(1, k)], col, 0.85, 0.2);
    }
    drawFrameHoop(sc, f, highlight ? pal.rimHi : pal.rim, 1.45, 0.5);
  }

  function framePoint(f, uNorm, vLat, along) {
    const al = along || 0;
    return [
      f.c[0] + f.t[0] * al + f.up[0] * uNorm * f.h + f.lat[0] * vLat * f.d,
      f.c[1] + f.t[1] * al + f.up[1] * uNorm * f.h + f.lat[1] * vLat * f.d,
      f.c[2] + f.t[2] * al + f.up[2] * uNorm * f.h + f.lat[2] * vLat * f.d
    ];
  }

  /* ---------- continuity time-integrated particle sampler ---------- */
  function buildTravelLookup(nSamples, weightFn) {
    const cum = [0];
    let prevW = weightFn(0);
    for (let i = 1; i <= nSamples; i++) {
      const w = weightFn(i / nSamples);
      cum.push(cum[i - 1] + 0.5 * (prevW + w) / nSamples);
      prevW = w;
    }
    const tot = cum[nSamples] || 1;
    return function atPhase(phase) {
      const goal = (((phase % 1) + 1) % 1) * tot;
      let lo = 0, hi = nSamples;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] <= goal) lo = mid; else hi = mid;
      }
      const span = cum[hi] - cum[lo] || 1;
      return (lo + (goal - cum[lo]) / span) / nSamples;
    };
  }

  /* =========================================================================
     1 · CIRCUIT 3D (Closed-return loop & Open-circuit Eiffel duct)
     ========================================================================= */
  function renderCircuit3D(ctx, rect, circuitState, metrics, animPhase, opts) {
    const pal = buildPalette();
    const o = opts || {};
    const cutaway = o.cutaway !== false;
    const activeId = circuitState.hoverPart || circuitState.selectedPart;
    const isClosed = circuitState.type === 'closed';

    // Proportions driven dynamically by CR and ADR sliders
    const ht = 11.5;
    const hSet = ht * clamp(Math.sqrt(circuitState.CR) * 0.68, 1.30, 2.35);
    const hDif = ht * clamp(Math.sqrt(circuitState.ADR) * 0.88, 1.18, 2.05);

    const yaw = o.yaw != null ? o.yaw : (isClosed ? -0.34 : -0.36);
    const pitch = o.pitch != null ? o.pitch : (isClosed ? 0.58 : 0.28);

    const bounds = isClosed
      ? [-132, 132, -26, 28, -80, 82]
      : [-158, 168, -36, 36, -34, 34];
    const cam = createCamera(rect, bounds, yaw, pitch, 1.0);
    const sc = createScene(cam);

    const hitTargets = [];

    if (isClosed) {
      buildClosedCircuitScene(sc, pal, circuitState, metrics, animPhase, cutaway, activeId, ht, hSet, hDif);
    } else {
      buildOpenCircuitScene(sc, pal, circuitState, metrics, animPhase, cutaway, activeId, ht, hSet, hDif);
    }

    sc.draw(ctx);

    // Draw clean non-overlapping station callout badges & build click/hover targets
    const compact = rect.w < 500;
    const labels = isClosed
      ? [
          { id: 'settling', text: compact ? `01 SET ${metrics.U1.toFixed(1)}` : `01 SETTLING · ${metrics.U1.toFixed(1)} m/s` },
          { id: 'contraction', text: compact ? `02 CR ${circuitState.CR.toFixed(1)}:1` : `02 CONTRACTION · ${circuitState.CR.toFixed(1)}:1` },
          { id: 'test', text: compact ? `03 TEST ${circuitState.U.toFixed(0)} m/s` : `03 TEST · ${circuitState.U.toFixed(0)} m/s` },
          { id: 'diffuser', text: compact ? `04 DIF ${metrics.U3.toFixed(1)}` : `04 DIFFUSER · ${metrics.U3.toFixed(1)} m/s` },
          { id: 'fan', text: compact ? '05 FAN' : '05 DRIVE FAN' },
          { id: 'return', text: compact ? '06 VANES' : '06 RETURN & VANES' }
        ]
      : [
          { id: 'settling', text: compact ? `01 SET ${metrics.U1.toFixed(1)}` : `01 SETTLING · ${metrics.U1.toFixed(1)} m/s` },
          { id: 'contraction', text: compact ? `02 CR ${circuitState.CR.toFixed(1)}:1` : `02 CONTRACTION · ${circuitState.CR.toFixed(1)}:1` },
          { id: 'test', text: compact ? `03 TEST ${circuitState.U.toFixed(0)} m/s` : `03 TEST · ${circuitState.U.toFixed(0)} m/s` },
          { id: 'diffuser', text: compact ? `04 DIF ${metrics.U3.toFixed(1)}` : `04 DIFFUSER · ${metrics.U3.toFixed(1)} m/s` },
          { id: 'fan', text: compact ? '05 FAN' : '05 DRIVE FAN' },
          { id: 'return', text: compact ? '06 EXHAUST' : '06 OPEN EXHAUST' }
        ];

    const placed = [];
    for (let i = 0; i < labels.length; i++) {
      const item = labels[i];
      const anc = sc.anchors[item.id];
      if (!anc) continue;
      const proj = cam.project(anc.p);
      let lx = clamp(proj[0] + anc.offset[0] * (compact ? 0.65 : 1), rect.x + 54, rect.x + rect.w - 54);
      let ly = clamp(proj[1] + anc.offset[1] * (compact ? 0.72 : 1), rect.y + 15, rect.y + rect.h - 15);
      // Simple de-collision against previously placed badges
      for (let tries = 0; tries < 4; tries++) {
        const hit = placed.find(b => Math.abs(b.x - lx) < (compact ? 74 : 112) && Math.abs(b.y - ly) < 19);
        if (!hit) break;
        ly = clamp(ly + (ly >= hit.y ? 20 : -20), rect.y + 15, rect.y + rect.h - 15);
      }
      placed.push({ x: lx, y: ly });
      const isHi = activeId === item.id;
      // Leader line
      ctx.save();
      ctx.strokeStyle = isHi ? pal.raw.accent : pal.rimSoft;
      ctx.lineWidth = isHi ? 1.4 : 1.0;
      ctx.beginPath();
      ctx.moveTo(proj[0], proj[1]);
      ctx.lineTo(lx, ly);
      ctx.stroke();
      drawCircle2(ctx, proj[0], proj[1], isHi ? 3.2 : 2.3, isHi ? pal.raw.accent : pal.raw.inkSoft, pal.raw.paper, 1);
      ctx.restore();

      drawLabelBadge(ctx, item.text, lx, ly, pal, {
        size: compact ? 9 : 9.8,
        color: isHi ? pal.raw.accent : (item.id === 'test' ? pal.raw.ink : pal.raw.inkSoft),
        border: isHi ? pal.raw.accent : rgba(pal.dim, 0.42)
      });

      hitTargets.push({ id: item.id, x: lx, y: ly, r: compact ? 38 : 54, ax: proj[0], ay: proj[1] });
    }

    return { hitTargets };
  }

  function buildClosedCircuitScene(sc, pal, cState, metrics, animPhase, cutaway, activeId, ht, hSet, hDif) {
    // Horizontal X-Z closed rectangular racetrack with rounded corners.
    // Front leg (z = +loopZ): left -> right (settling, contraction, test, diffuser).
    // Back leg (z = -loopZ): right -> left (return duct & spinning drive fan).
    const loopX = 86;
    const loopZ = 44;
    const loopR = 20;
    const straightX = 2 * loopX;
    const straightZ = 2 * (loopZ - loopR);
    const arcLen = (Math.PI * 0.5) * loopR;
    const segLens = [straightX, arcLen, straightZ, arcLen, straightX, arcLen, straightZ, arcLen];
    const segCum = [0];
    for (let i = 0; i < segLens.length; i++) segCum.push(segCum[i] + segLens[i]);
    const totalLen = segCum[segCum.length - 1];

    function loopFrame(s) {
      const dAll = (((s % 1) + 1) % 1) * totalLen;
      let seg = 0;
      while (seg < segLens.length - 1 && dAll > segCum[seg + 1]) seg++;
      const d = dAll - segCum[seg];
      let x = 0, z = 0, tx = 1, tz = 0;
      if (seg === 0) { x = -loopX + d; z = loopZ; tx = 1; tz = 0; }
      else if (seg === 2) { x = loopX + loopR; z = loopZ - loopR - d; tx = 0; tz = -1; }
      else if (seg === 4) { x = loopX - d; z = -loopZ; tx = -1; tz = 0; }
      else if (seg === 6) { x = -loopX - loopR; z = -loopZ + loopR + d; tx = 0; tz = 1; }
      else {
        const corner = (seg - 1) / 2;
        const th = (Math.PI * 0.5) - corner * (Math.PI * 0.5) - d / loopR;
        const cx = [loopX, loopX, -loopX, -loopX][corner];
        const cz = [loopZ - loopR, -loopZ + loopR, -loopZ + loopR, loopZ - loopR][corner];
        x = cx + loopR * Math.cos(th);
        z = cz + loopR * Math.sin(th);
        tx = Math.sin(th);
        tz = -Math.cos(th);
      }

      // Cross-section half-height h and half-width d along the circuit
      let h = hSet;
      let part = 'return';
      let aRel = cState.CR;
      if (seg === 0) {
        if (x < -46) {
          h = hSet; aRel = cState.CR; part = 'settling';
        } else if (x < -18) {
          const u = (x - (-46)) / 28;
          const blend = 0.5 * (1 + Math.cos(Math.PI * u));
          h = ht + (hSet - ht) * blend;
          aRel = 1 + (cState.CR - 1) * blend;
          part = 'contraction';
        } else if (x <= 18) {
          h = ht; aRel = 1.0; part = 'test';
        } else if (x <= 78) {
          const u = (x - 18) / 60;
          h = mix(ht, hDif, ease(u));
          aRel = mix(1.0, cState.ADR, ease(u));
          part = 'diffuser';
        } else {
          h = hDif; aRel = cState.ADR; part = 'return';
        }
      } else if (seg === 1 || seg === 2 || seg === 3) {
        h = hDif; aRel = cState.ADR; part = 'return';
      } else if (seg === 4) {
        const u = d / straightX;
        h = mix(hDif, hSet, u);
        aRel = mix(cState.ADR, cState.CR, u);
        part = (x > 20 && x < 62) ? 'fan' : 'return';
      } else {
        h = hSet; aRel = cState.CR; part = 'return';
      }

      // Orthonormal frame: t = flow tangent, up = [0,1,0], lat = horizontal outward normal
      const latX = -tz, latZ = tx;
      return {
        c: [x, 0, z],
        t: [tx, 0, tz],
        up: [0, 1, 0],
        lat: [latX, 0, latZ],
        h: h * 0.72,
        d: h * 0.82,
        aRel,
        part,
        seg
      };
    }

    const frontS = x => (x + loopX) / totalLen;
    const backS = x => (segCum[4] + (loopX - x)) / totalLen;

    // 1. Duct shell segments
    const N = 112;
    for (let i = 0; i < N; i++) {
      const s0 = i / N, s1 = (i + 1) / N;
      const a = loopFrame(s0), b = loopFrame(s1);
      const mid = loopFrame((s0 + s1) * 0.5);
      const isHi = activeId === mid.part;

      const pA = (u, v) => framePoint(a, u, v, 0);
      const pB = (u, v) => framePoint(b, u, v, 0);

      // Floor panel (u = -1)
      sc.poly([pA(-1, -1), pB(-1, -1), pB(-1, 1), pA(-1, 1)], isHi ? pal.shellHiFloor : pal.shellFloor, null, 0.5, -4);

      // Left & right vertical duct walls (v = -1 and v = +1)
      const wallTop = cutaway ? 0.55 : 1.0;
      sc.poly([pA(-1, -1), pB(-1, -1), pB(wallTop, -1), pA(wallTop, -1)], isHi ? pal.shellHiSide : pal.shellSideFar, null, 0.5, -1);
      sc.poly([pA(-1, 1), pB(-1, 1), pB(wallTop, 1), pA(wallTop, 1)], isHi ? pal.shellHiBack : pal.shellSideNear, null, 0.5, -1);

      // Crisp upper cutaway rim lines
      const rimCol = isHi ? pal.rimHi : pal.rim;
      sc.line([pA(wallTop, -1), pB(wallTop, -1)], rimCol, isHi ? 1.8 : 1.25, 0.6);
      sc.line([pA(wallTop, 1), pB(wallTop, 1)], rimCol, isHi ? 1.8 : 1.25, 0.6);

      // If cutaway OFF, add translucent closed roof (clearer window over test section)
      if (!cutaway) {
        const lidFill = mid.part === 'test'
          ? pal.shellGlass
          : (isHi ? pal.shellHiLid : pal.shellLid);
        sc.poly([pA(1, -1), pB(1, -1), pB(1, 1), pA(1, 1)], lidFill, null, 0.5, 2.5);
      }
    }

    // 2. Structural hoops at key transitions
    [frontS(-78), frontS(-46), frontS(-18), frontS(18), frontS(76), backS(62), backS(20)].forEach(s => {
      const f = loopFrame(s);
      drawFrameHoop(sc, f, activeId === f.part ? pal.rimHi : pal.rimSoft, 1.15, 0.8);
    });

    // 3. Settling screens & honeycomb on front-left leg
    const setHi = activeId === 'settling';
    drawFrameMesh(sc, loopFrame(frontS(-68)), 5, pal, setHi);
    drawFrameMesh(sc, loopFrame(frontS(-56)), 6, pal, setHi);

    // 4. Corner turning vanes in all 4 bends (segs 1, 3, 5, 7)
    const vaneHi = activeId === 'return';
    const vaneCol = vaneHi ? pal.vaneHi : pal.vane;
    for (let legIdx = 0; legIdx < 4; legIdx++) {
      const seg = 1 + legIdx * 2;
      for (let vIdx = 0; vIdx < 4; vIdx++) {
        const frac = -0.62 + (vIdx * 1.24) / 3;
        const ptsTop = [];
        const ptsBot = [];
        for (let j = 0; j <= 8; j++) {
          const st = (segCum[seg] + (0.08 + 0.84 * (j / 8)) * segLens[seg]) / totalLen;
          const f = loopFrame(st);
          ptsTop.push(framePoint(f, 0.42, frac, 0));
          ptsBot.push(framePoint(f, -0.78, frac, 0));
        }
        sc.line(ptsTop, vaneCol, vaneHi ? 1.85 : 1.35, 1.2);
        // Subtle vane blade verticals
        sc.line([ptsBot[4], ptsTop[4]], rgba(pal.dim, 0.55), 0.9, 0.9);
      }
    }

    // 5. 3D wing model & strut inside test section
    const testFrame = loopFrame(frontS(0));
    sc.line([[0, -testFrame.h, loopZ], [0, 0, loopZ]], activeId === 'test' ? pal.rimHi : pal.hardware, 1.8, 0.8);
    drawWingModel3D(sc, [0, 0.5, loopZ], 0.34, 5, pal, { full: true, highlight: activeId === 'test', bias: 1.5 });

    // 6. Spinning 3D drive fan & motor housing on back return leg
    const fanFrame = loopFrame(backS(40));
    const fanHi = activeId === 'fan';
    const spinRate = 1.6 + (cState.U / 22) * 2.2;
    drawFan3D(sc, fanFrame, animPhase * spinRate, pal, fanHi);
    // External motor nacelle shaft protruding through corner
    sc.line([[40, 0, -loopZ], [118, 0, -loopZ]], fanHi ? pal.rimHi : pal.hardware, 2.0, 1.0);
    drawBox3(sc, 123, 0, -loopZ, 11, 9, 10, fanHi ? pal.shellHiSide : pal.hardwareDark, fanHi ? pal.rimHi : pal.rim, 1.2);

    // 7. Highlight probe ring for active station
    const probeMap = {
      settling: frontS(-62),
      contraction: frontS(-32),
      test: frontS(0),
      diffuser: frontS(48),
      fan: backS(40),
      return: (segCum[3] + 0.5 * segLens[3]) / totalLen
    };
    if (activeId && probeMap[activeId] != null) {
      drawFrameHoop(sc, loopFrame(probeMap[activeId]), pal.raw.accent, 2.0, 2.4, [4, 3]);
    }

    // 8. Animated 3D flow streamlines around closed loop (speed ∝ 1 / A(s))
    const speedLookup = buildTravelLookup(220, s => loopFrame(s).aRel);
    const speedRate = 0.045 + (cState.U / 130) * 0.14;
    const phaseBase = animPhase * speedRate;
    const lanes = [-0.48, 0, 0.48];
    for (let li = 0; li < lanes.length; li++) {
      const lane = lanes[li];
      const yLev = li === 1 ? 0.12 : -0.18;
      // Faint streamline guide
      const trackPts = [];
      for (let k = 0; k <= 76; k++) {
        trackPts.push(framePoint(loopFrame(k / 76), yLev, lane, 0));
      }
      sc.line(trackPts, pal.flowTrackSlow, 0.85, 0.4);

      const nDots = 12;
      for (let d = 0; d < nDots; d++) {
        const pNow = phaseBase + d / nDots + li * 0.041;
        const sHead = speedLookup(pNow);
        const sTail = speedLookup(pNow - 0.014);
        const fHead = loopFrame(sHead);
        const fTail = loopFrame(sTail);
        const headPt = framePoint(fHead, yLev, lane, 0);
        const tailPt = framePoint(fTail, yLev, lane, 0);
        const vRel = 1 / Math.max(0.5, fHead.aRel);
        const col = vRel > 0.65 ? pal.flowFast : (vRel > 0.30 ? pal.flowMid : pal.flowSlow);
        const dsWrap = sHead - sTail;
        if (dsWrap > 0 && dsWrap < 0.12) {
          sc.line([tailPt, headPt], col, vRel > 0.65 ? 2.1 : 1.5, 1.8);
        }
        sc.dot(headPt, vRel > 0.65 ? 2.2 : 1.7, col, null, 2.0);
      }
    }

    // Direction arrows on front & back legs
    const af1 = loopFrame(frontS(-32));
    sc.arrow(framePoint(af1, 0.18, 0, -6), framePoint(af1, 0.18, 0, 6), pal.raw.accent, 1.9, 6);
    const af2 = loopFrame(backS(-24));
    sc.arrow(framePoint(af2, 0.18, 0, -6), framePoint(af2, 0.18, 0, 6), pal.raw.inkSoft, 1.7, 6);

    // Callout anchors (routed cleanly outside duct walls with zero occlusion)
    sc.anchor('settling', [-64, -hSet * 0.65, loopZ + hSet * 0.72], [-44, 34]);
    sc.anchor('contraction', [-32, -ht * 0.7, loopZ + ht * 0.8], [-12, 42]);
    sc.anchor('test', [0, ht * 0.72, loopZ], [4, -40]);
    sc.anchor('diffuser', [48, -hDif * 0.65, loopZ + hDif * 0.72], [28, 36]);
    sc.anchor('fan', [40, hDif * 0.72, -loopZ], [8, -32]);
    sc.anchor('return', [-40, hSet * 0.72, -loopZ], [-18, -30]);
  }

  function buildOpenCircuitScene(sc, pal, cState, metrics, animPhase, cutaway, activeId, ht, hSet, hDif) {
    // Straight Eiffel open-circuit duct along X in [-146, +146]
    const x0 = -146, x1 = 146;
    function openFrame(s) {
      const x = mix(x0, x1, clamp(s, 0, 1));
      let h = hSet;
      let aRel = cState.CR;
      let part = 'settling';
      if (x < -126) {
        // Flared bell-mouth intake
        const u = (x - x0) / 20;
        h = mix(hSet * 1.18, hSet, ease(u));
        aRel = cState.CR * 1.15;
        part = 'settling';
      } else if (x < -82) {
        h = hSet; aRel = cState.CR; part = 'settling';
      } else if (x < -38) {
        const u = (x - (-82)) / 44;
        const blend = 0.5 * (1 + Math.cos(Math.PI * u));
        h = ht + (hSet - ht) * blend;
        aRel = 1 + (cState.CR - 1) * blend;
        part = 'contraction';
      } else if (x <= 12) {
        h = ht; aRel = 1.0; part = 'test';
      } else if (x <= 104) {
        const u = (x - 12) / 92;
        h = mix(ht, hDif, ease(u));
        aRel = mix(1.0, cState.ADR, ease(u));
        part = 'diffuser';
      } else if (x <= 130) {
        h = hDif; aRel = cState.ADR; part = 'fan';
      } else {
        h = hDif * 1.04; aRel = cState.ADR; part = 'return';
      }
      return {
        c: [x, 0, 0],
        t: [1, 0, 0],
        up: [0, 1, 0],
        lat: [0, 0, 1],
        h,
        d: h * 0.84,
        aRel,
        part
      };
    }
    const sAtX = x => (x - x0) / (x1 - x0);

    // 1. Cutaway duct shell (back wall z=-d, floor y=-h, optional front & roof when !cutaway)
    const N = 64;
    for (let i = 0; i < N; i++) {
      const s0 = i / N, s1 = (i + 1) / N;
      const a = openFrame(s0), b = openFrame(s1);
      const mid = openFrame((s0 + s1) * 0.5);
      if (mid.part === 'return') continue; // exhaust is open atmosphere
      const isHi = activeId === mid.part;

      const pA = (u, v) => framePoint(a, u, v, 0);
      const pB = (u, v) => framePoint(b, u, v, 0);

      // Far back wall (v = -1) & floor (u = -1)
      sc.poly([pA(-1, -1), pB(-1, -1), pB(1, -1), pA(1, -1)], isHi ? pal.shellHiBack : pal.shellBack, null, 0.5, -4);
      sc.poly([pA(-1, -1), pB(-1, -1), pB(-1, 1), pA(-1, 1)], isHi ? pal.shellHiFloor : pal.shellFloor, null, 0.5, -2);

      // Crisp upper back rim & lower near rim
      const rimCol = isHi ? pal.rimHi : pal.rim;
      sc.line([pA(1, -1), pB(1, -1)], rimCol, isHi ? 1.9 : 1.4, 0.5);
      sc.line([pA(-1, 1), pB(-1, 1)], rimCol, isHi ? 1.9 : 1.4, 0.5);

      if (!cutaway) {
        const roofCol = isHi ? pal.shellHiLid : pal.shellLid;
        const frontCol = mid.part === 'test' ? pal.shellGlass : (isHi ? pal.shellHiSide : pal.shellFront);
        sc.poly([pA(1, -1), pB(1, -1), pB(1, 1), pA(1, 1)], roofCol, null, 0.5, 2.5);
        sc.poly([pA(-1, 1), pB(-1, 1), pB(1, 1), pA(1, 1)], frontCol, null, 0.5, 3.0);
        sc.line([pA(1, 1), pB(1, 1)], rimCol, 1.3, 3.2);
      }
    }

    // 2. Support legs under duct
    [-112, -38, 60, 122].forEach(x => {
      const f = openFrame(sAtX(x));
      const yFoot = -Math.max(hSet, hDif) - 7;
      for (const sgn of [-0.72, 0.72]) {
        sc.line([[x, -f.h, sgn * f.d], [x - 4, yFoot, sgn * f.d], [x + 4, yFoot, sgn * f.d], [x, -f.h, sgn * f.d]], pal.rimSoft, 1.15, -1);
      }
    });

    // 3. Structural hoops
    [-144, -82, -38, 12, 104, 130].forEach(x => {
      const f = openFrame(sAtX(x));
      drawFrameHoop(sc, f, activeId === f.part ? pal.rimHi : pal.rimSoft, 1.2, 0.8);
    });

    // 4. Intake guard + settling screens
    const setHi = activeId === 'settling';
    drawFrameMesh(sc, openFrame(sAtX(-138)), 7, pal, setHi);
    drawFrameMesh(sc, openFrame(sAtX(-106)), 5, pal, setHi);
    drawFrameMesh(sc, openFrame(sAtX(-94)), 5, pal, setHi);

    // 5. 3D wing model inside test section
    const tF = openFrame(sAtX(-13));
    sc.line([[-13, -tF.h, 0], [-13, 0, 0]], activeId === 'test' ? pal.rimHi : pal.hardware, 1.8, 0.8);
    drawWingModel3D(sc, [-13, 0, 0], 0.42, 5, pal, { full: false, highlight: activeId === 'test', bias: 1.5 });

    // 6. Spinning 3D drive fan + spinner nacelle at diffuser exit
    const fanFrame = openFrame(sAtX(116));
    const fanHi = activeId === 'fan';
    const spinRate = 1.6 + (cState.U / 22) * 2.2;
    drawFan3D(sc, fanFrame, animPhase * spinRate, pal, fanHi);
    drawRevolvedBody(
      sc,
      [123, 0, 0],
      [[-3, 3.0, 3.0], [5, 2.8, 2.8], [12, 0.25, 0.25]],
      [pal.hardwareDark, pal.hardware, fanHi ? pal.raw.accent : pal.fanHub],
      0,
      14,
      1.6
    );

    // 7. Dashed atmospheric exhaust plume (part 'return')
    const exHi = activeId === 'return';
    const exCol = exHi ? pal.raw.accent : pal.raw.warn;
    const fEx = openFrame(sAtX(130));
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      sc.line([
        framePoint(fEx, u, v, 0),
        [156, u * fEx.h * 1.18, v * fEx.d * 1.18]
      ], exCol, exHi ? 1.8 : 1.25, 1.0, [5, 4]);
    }
    const fPlume = { c: [154, 0, 0], t: [1, 0, 0], up: [0, 1, 0], lat: [0, 0, 1], h: fEx.h * 1.16, d: fEx.d * 1.16 };
    drawFrameHoop(sc, fPlume, exCol, exHi ? 1.6 : 1.1, 1.0, [5, 4]);

    // 8. Highlight probe ring for active station
    const probeMap = {
      settling: -102,
      contraction: -60,
      test: -13,
      diffuser: 58,
      fan: 116,
      return: 142
    };
    if (activeId && probeMap[activeId] != null) {
      drawFrameHoop(sc, openFrame(sAtX(probeMap[activeId])), pal.raw.accent, 2.0, 2.4, [4, 3]);
    }

    // 9. Animated 3D flow streamlines
    const speedLookup = buildTravelLookup(200, s => openFrame(s).aRel);
    const speedRate = 0.06 + (cState.U / 130) * 0.16;
    const phaseBase = animPhase * speedRate;
    const tracks = [
      { u: -0.52, v: -0.35 },
      { u: -0.14, v: 0.25 },
      { u: 0.22, v: -0.25 },
      { u: 0.56, v: 0.22 }
    ];
    for (let ti = 0; ti < tracks.length; ti++) {
      const tr = tracks[ti];
      const guide = [];
      for (let k = 0; k <= 48; k++) {
        guide.push(framePoint(openFrame(k / 48), tr.u, tr.v, 0));
      }
      sc.line(guide, pal.flowTrackSlow, 0.8, 0.3);

      const nDots = 7;
      for (let d = 0; d < nDots; d++) {
        const pNow = phaseBase + d / nDots + ti * 0.07;
        const sHead = speedLookup(pNow);
        const sTail = speedLookup(pNow - 0.018);
        const fHead = openFrame(sHead);
        const fTail = openFrame(sTail);
        const headPt = framePoint(fHead, tr.u, tr.v, 0);
        const tailPt = framePoint(fTail, tr.u, tr.v, 0);
        const vRel = 1 / Math.max(0.5, fHead.aRel);
        const col = vRel > 0.65 ? pal.flowFast : (vRel > 0.30 ? pal.flowMid : pal.flowSlow);
        if (sHead > sTail && sHead - sTail < 0.16) {
          sc.line([tailPt, headPt], col, vRel > 0.65 ? 2.1 : 1.5, 1.8);
        }
        sc.dot(headPt, vRel > 0.65 ? 2.2 : 1.7, col, null, 2.0);
      }
    }

    // Flow arrow cue
    sc.arrow([-122, 0, 0], [-108, 0, 0], pal.raw.accent, 1.8, 6);

    // Callout anchors (top-wall labels go up, bottom-wall labels go down -> zero duct overlap)
    sc.anchor('settling', [-106, hSet, 0], [-6, -26]);
    sc.anchor('contraction', [-60, -(hSet + ht) * 0.5, 0], [-8, 30]);
    sc.anchor('test', [-13, ht, 0], [0, -32]);
    sc.anchor('diffuser', [58, -(ht + hDif) * 0.5, 0], [6, 30]);
    sc.anchor('fan', [116, hDif, 0], [-6, -26]);
    sc.anchor('return', [148, -hDif * 0.9, 0], [4, 26]);
  }

  /* =========================================================================
     2 · BALANCE 3D (Suspended 3D wing, overhead balance frame, live L/D/M)
     ========================================================================= */
  function renderBalance3D(ctx, rect, balState, metrics, animPhase, opts) {
    const pal = buildPalette();
    const o = opts || {};
    const yaw = o.yaw != null ? o.yaw : -0.34;
    const pitch = o.pitch != null ? o.pitch : 0.24;

    const bounds = [-114, 118, -38, 60, -44, 44];
    const cam = createCamera(rect, bounds, yaw, pitch, 1.0);
    const sc = createScene(cam);

    // 1. Cutaway test-section shell (contraction lip -> working section -> diffuser lip)
    const x0 = -105, x1 = 105;
    function balSection(s) {
      const x = mix(x0, x1, clamp(s, 0, 1));
      let h = 25;
      if (x < -64) h = mix(36, 25, ease((x - x0) / 41));
      else if (x > 64) h = mix(25, 34, ease((x - 64) / 41));
      return {
        c: [x, 0, 0],
        t: [1, 0, 0],
        up: [0, 1, 0],
        lat: [0, 0, 1],
        h,
        d: h * 1.28
      };
    }
    const sAt = x => (x - x0) / (x1 - x0);

    const N = 42;
    for (let i = 0; i < N; i++) {
      const a = balSection(i / N), b = balSection((i + 1) / N);
      const pA = (u, v) => framePoint(a, u, v, 0);
      const pB = (u, v) => framePoint(b, u, v, 0);
      sc.poly([pA(-1, -1), pB(-1, -1), pB(1, -1), pA(1, -1)], pal.shellBack, null, 0.5, -6);
      sc.poly([pA(-1, -1), pB(-1, -1), pB(-1, 1), pA(-1, 1)], pal.shellFloor, null, 0.5, -4);
      sc.line([pA(1, -1), pB(1, -1)], pal.rim, 1.45, 0.3);
      sc.line([pA(-1, 1), pB(-1, 1)], pal.rim, 1.55, 0.3);
    }
    [-103, -64, 64, 103].forEach(x => drawFrameHoop(sc, balSection(sAt(x)), pal.rimSoft, 1.15, 0.4));

    // 2. Animated 3D freestream lines with subtle lift-induced downwash
    const flowPhase = (animPhase * (0.20 + balState.U / 95)) % 1;
    const downwash = clamp(metrics.CL * 4.2, -5, 5);
    const streamRows = [
      { y: -15, z: -18 },
      { y: -4, z: 16 },
      { y: 7, z: -16 },
      { y: 16, z: 14 }
    ];
    for (let ri = 0; ri < streamRows.length; ri++) {
      const sr = streamRows[ri];
      const pts = [];
      for (let k = 0; k <= 28; k++) {
        const u = k / 28;
        const x = mix(-98, 98, u);
        const dw = u > 0.45 ? -downwash * (u - 0.45) * 1.4 : 0;
        pts.push([x, sr.y + dw, sr.z]);
      }
      sc.line(pts, pal.flowTrackSlow, 0.9, -1);

      for (let d = 0; d < 4; d++) {
        const uHead = (flowPhase + d / 4 + ri * 0.13) % 1;
        const uTail = Math.max(0, uHead - 0.085);
        const ptAt = u => {
          const x = mix(-98, 98, u);
          const dw = u > 0.45 ? -downwash * (u - 0.45) * 1.4 : 0;
          return [x, sr.y + dw, sr.z];
        };
        if (uHead > uTail) {
          sc.line([ptAt(uTail), ptAt(uHead)], pal.flowSlow, 1.5, 0.5);
          sc.dot(ptAt(uHead), 1.8, pal.flowMid, null, 0.8);
        }
      }
    }
    sc.arrow([-92, 17, -6], [-72, 17, -6], pal.raw.accent, 1.8, 10);

    // 3. Suspended 3D aircraft/wing model pitching live with alphaDeg
    const chordScale = clamp(0.85 + ((balState.cMm - 50) / 450) * 0.45, 0.82, 1.28);
    const spanScale = clamp(0.76 + ((balState.bMm - 200) / 1800) * 0.48, 0.74, 1.22);
    const xf = drawWingModel3D(sc, [0, 0, 0], 1.24, balState.alphaDeg, pal, {
      full: true,
      chordScale,
      spanScale,
      bias: 4
    });

    // Stall wake ribbons downstream if stalled
    if (metrics.stalled) {
      const wakeOrig = xf(-2, 2.2, 0);
      const wakePtsA = [];
      const wakePtsB = [];
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const wx = wakeOrig[0] + u * 64;
        const wobble = Math.sin(u * 10 - animPhase * 6) * (2.2 * u);
        wakePtsA.push([wx, wakeOrig[1] + 5 * u + wobble, -7]);
        wakePtsB.push([wx, wakeOrig[1] - 4 * u - wobble, 7]);
      }
      sc.line(wakePtsA, pal.stall, 1.6, 8, [4, 3]);
      sc.line(wakePtsB, pal.stall, 1.6, 8, [4, 3]);
    }

    // 4. Overhead 3-component balance gantry, beams, fulcrums & suspension wires
    const wireMounts = [
      [-9, -15],
      [-9, 15],
      [10, -5],
      [10, 5]
    ];
    for (let i = 0; i < wireMounts.length; i++) {
      const wx = wireMounts[i][0];
      const wz = wireMounts[i][1];
      const attach = xf(wx, 0.5, wz);
      const top = [wx * 1.24 * chordScale, 42 + (wz < 0 ? 5 : 0), wz * 1.24 * spanScale];
      sc.line([attach, top], pal.wire, 1.15, 2);
      sc.dot(top, 2.3, pal.fanHub, pal.hardwareDark, 5);
      // Fulcrum prism + balance lever beam + sensor block
      const piv = add3(top, [6, -1.6, 0]);
      sc.poly([add3(piv, [-2.2, -3.2, 0]), add3(piv, [2.2, -3.2, 0]), piv], pal.hardware, pal.rimSoft, 0.8, 3);
      sc.line([add3(top, [-3, 0, 0]), add3(top, [12, 0, 0])], pal.fanHub, 1.85, 4);
      drawBox3(sc, top[0] + 10.5, top[1] - 1.4, top[2], 2.4, 3.2, 2.4, pal.modelMid, pal.modelEdge, 4);
    }
    // Overhead balance rails
    sc.line([[-28, 48, -22], [32, 48, -22]], pal.rim, 2.1, 3);
    sc.line([[-28, 42, 22], [32, 42, 22]], pal.rimSoft, 1.7, 3);
    sc.line([[-24, 48, -22], [-24, 42, 22]], pal.rimSoft, 1.2, 3);
    sc.line([[26, 48, -22], [26, 42, 22]], pal.rimSoft, 1.2, 3);

    // 5. Aerodynamic centre ac (0.25c) & sliding reference datum x_ref / c
    // Wing chord runs from x = -12 (LE) to x = +11 (TE) in local model units
    const chordLocal = u => -12 + 23 * u;
    const zPlane = 11.5;
    const acPt = xf(chordLocal(0.25), 2.1, zPlane);
    const refPt = xf(chordLocal(balState.xref), 2.1, zPlane);

    sc.dot(acPt, 3.2, pal.raw.ink, pal.raw.paper, 38);
    sc.dot(refPt, 4.0, pal.raw.accent, pal.raw.paper, 44);
    if (Math.abs(balState.xref - 0.25) > 0.008) {
      sc.line([acPt, refPt], pal.raw.accent, 1.8, 42, [3, 2]);
    }

    // 6. Live scaled 3D Lift (L), Drag (D), and Pitching Moment (M) vectors at x_ref
    // Note: L and D vector lengths depend ONLY on L and D magnitudes (invariant as x_ref moves!)
    const mapForce = val => {
      const av = Math.abs(val);
      if (av < 0.05) return 0;
      return 12 + 30 * (1 - Math.exp(-av / 85));
    };
    const lLen = mapForce(metrics.L);
    const dLen = mapForce(metrics.D * 6);

    let lTip = add3(refPt, [0, 14, 0]);
    if (lLen > 1) {
      lTip = add3(refPt, [0, Math.sign(metrics.L) * lLen, 0]);
      sc.arrow(refPt, lTip, pal.lift, 2.8, 50);
    }

    let dTip = add3(refPt, [16, 0, 0]);
    if (dLen > 1) {
      dTip = add3(refPt, [dLen, 0, 0]);
      sc.arrow(refPt, dTip, pal.drag, 2.6, 49);
    }

    // 3D pitching moment curved arc around Z pitch axis through refPt
    // Positive M = nose-up = clockwise viewed from +Z => decreasing theta in (X, Y) plane!
    const mAbs = Math.abs(metrics.M);
    let mBadgePt = add3(refPt, [-17, 16, 2]);
    if (mAbs > 0.002) {
      const rad = 16;
      const sweep = 0.60 + 2.30 * (1 - Math.exp(-mAbs / 6));
      const a0 = Math.PI * 0.78;
      const dir = metrics.M > 0 ? -1 : 1; // -1 = clockwise (nose-up), +1 = CCW (nose-down)
      const a1 = a0 + dir * sweep;
      const arcPts = [];
      const steps = 20;
      for (let i = 0; i <= steps; i++) {
        const th = mix(a0, a1, i / steps);
        arcPts.push([refPt[0] + rad * Math.cos(th), refPt[1] + rad * Math.sin(th), refPt[2] + 1.5]);
      }
      sc.line(arcPts, pal.moment, 2.4, 52);
      const pPrev = arcPts[steps - 1];
      const pEnd = arcPts[steps];
      sc.arrow(pPrev, pEnd, pal.moment, 2.4, 53);
      mBadgePt = arcPts[Math.floor(steps * 0.5)];
    }

    sc.draw(ctx);

    // 7. Crisp non-overlapping 2D projected HUD labels
    const compact = rect.w < 480;
    const pRef = cam.project(refPt);
    const pAc = cam.project(acPt);
    const pL = cam.project(lTip);
    const pD = cam.project(dTip);
    const pM = cam.project(mBadgePt);

    // Top HUD strip
    drawLabelBadge(ctx, `U = ${balState.U.toFixed(0)} m/s →`, rect.x + 12, rect.y + 16, pal, {
      align: 'left', size: compact ? 9.5 : 10, color: pal.raw.inkSoft
    });
    drawLabelBadge(ctx, `α = ${balState.alphaDeg.toFixed(1).replace('-', '\u2212')}° · x_ref = ${balState.xref.toFixed(2)}c`, rect.x + rect.w - 12, rect.y + 16, pal, {
      align: 'right', size: compact ? 9.5 : 10, color: pal.raw.inkSoft
    });

    // Lift label
    const lY = clamp(pL[1] + (metrics.L >= 0 ? -12 : 12), rect.y + 34, rect.y + rect.h - 16);
    const lX = clamp(pL[0] + 10, rect.x + 10, rect.x + rect.w - 92);
    drawLabelBadge(ctx, `L = ${metrics.L.toFixed(1).replace('-', '\u2212')} N`, lX, lY, pal, {
      align: 'left', size: compact ? 9.5 : 10.5, color: pal.raw.ok, border: rgba(pal.ok, 0.5)
    });

    // Drag label
    const dX = clamp(pD[0] + 10, rect.x + 10, rect.x + rect.w - 114);
    const dY = clamp(pD[1] + 4, rect.y + 34, rect.y + rect.h - 28);
    drawLabelBadge(ctx, `D = ${metrics.D.toFixed(2)} N (×6)`, dX, dY, pal, {
      align: 'left', size: compact ? 9.5 : 10, color: pal.raw.warn, border: rgba(pal.warn, 0.48)
    });

    // Moment label
    const mStr = mAbs > 0.002
      ? `M = ${(metrics.M > 0 ? '+' : '') + metrics.M.toFixed(2).replace('-', '\u2212')} N·m`
      : 'M = 0.00 N·m';
    const mX = clamp(pM[0] - 10, rect.x + 98, rect.x + rect.w - 12);
    const mY = clamp(pM[1] - 10, rect.y + 34, rect.y + rect.h - 32);
    drawLabelBadge(ctx, mStr, mX, mY, pal, {
      align: 'right', size: compact ? 9.5 : 10, color: pal.raw.accent, border: rgba(pal.accent, 0.55)
    });

    // Balance frame & ac datum callouts
    const pBal = cam.project([0, 48, -18]);
    drawLabelBadge(ctx, 'OVERHEAD 3-COMP. BALANCE', clamp(pBal[0], rect.x + 88, rect.x + rect.w - 88), clamp(pBal[1] - 12, rect.y + 34, rect.y + rect.h - 16), pal, {
      size: compact ? 8.8 : 9.5, color: pal.raw.inkSoft
    });

    const leverMm = (balState.xref - 0.25) * balState.cMm;
    const datumTxt = Math.abs(leverMm) < 0.5
      ? 'x_ref = ac (0.25c)'
      : `ac (0.25c) · Δx = ${(leverMm > 0 ? '+' : '') + leverMm.toFixed(0).replace('-', '\u2212')} mm`;
    drawLabelBadge(ctx, datumTxt, clamp(0.5 * (pAc[0] + pRef[0]), rect.x + 94, rect.x + rect.w - 94), rect.y + rect.h - 15, pal, {
      size: compact ? 9 : 9.8, color: pal.raw.accent
    });

    if (metrics.stalled) {
      drawLabelBadge(ctx, 'STALLED · C_L CAPPED', rect.x + rect.w - 12, rect.y + 38, pal, {
        align: 'right', size: compact ? 9 : 10, color: pal.raw.warn, border: pal.raw.warn
      });
    }
  }

  /* =========================================================================
     4 · NOZZLE 3D (Cutaway convergent–divergent nozzle above M(x)/p(x) plot)
     ========================================================================= */
  function renderNozzle3D(ctx, rect, nozState, nozData, animPhase, opts) {
    const pal = buildPalette();
    const o = opts || {};
    const yaw = o.yaw != null ? o.yaw : -0.26;
    const pitch = o.pitch != null ? o.pitch : 0.22;
    const isSup = nozState.branch === 'sup';

    // Map x in [0, 1] -> world X in [-136, +136]
    const x0 = -136, x1 = 136;
    const maxR = Math.sqrt(Math.max(nozState.Ain, nozState.Ae, 1.8));
    const rScale = 27 / maxR;
    const throatR = Math.max(7.5, rScale);

    function nozFrame(s) {
      const u = clamp(s, 0, 1);
      const idxF = u * (nozData.pts.length - 1);
      const i0 = Math.floor(idxF);
      const i1 = Math.min(nozData.pts.length - 1, i0 + 1);
      const frac = idxF - i0;
      const p0 = nozData.pts[i0], p1 = nozData.pts[i1];
      const A = mix(p0.A, p1.A, frac);
      const Mloc = mix(p0.M, p1.M, frac);
      const Tloc = mix(p0.T, p1.T, frac);
      const r = Math.max(7.5, Math.sqrt(A) * rScale);
      return {
        c: [mix(x0, x1, u), 0, 0],
        t: [1, 0, 0],
        up: [0, 1, 0],
        lat: [0, 0, 1],
        h: r,
        d: r * 0.80,
        A,
        M: Mloc,
        vRel: Mloc * Math.sqrt(Math.max(0.05, Tloc)),
        u
      };
    }

    const bounds = [-142, 144, -34, 42, -28, 28];
    const cam = createCamera(rect, bounds, yaw, pitch, 1.0);
    const sc = createScene(cam);

    // 1. Cutaway convergent-divergent duct shell
    const N = 56;
    for (let i = 0; i < N; i++) {
      const s0 = i / N, s1 = (i + 1) / N;
      const a = nozFrame(s0), b = nozFrame(s1);
      const mid = nozFrame((s0 + s1) * 0.5);
      const pastThroat = mid.u >= nozData.xt;
      const supZone = pastThroat && isSup;

      const pA = (u, v) => framePoint(a, u, v, 0);
      const pB = (u, v) => framePoint(b, u, v, 0);

      sc.poly([pA(-1, -1), pB(-1, -1), pB(1, -1), pA(1, -1)], supZone ? pal.shellHiBack : pal.shellBack, null, 0.5, -5);
      sc.poly([pA(-1, -1), pB(-1, -1), pB(-1, 1), pA(-1, 1)], supZone ? pal.shellHiFloor : pal.shellFloor, null, 0.5, -3);

      // Subtle contoured upper flexible wall plate (cutaway rear strip)
      sc.poly([pA(1, -1), pB(1, -1), pB(1, -0.18), pA(1, -0.18)], pal.shellLid, null, 0.5, -1);

      const rimCol = supZone ? pal.rimHi : pal.rim;
      sc.line([pA(1, -1), pB(1, -1)], rimCol, 1.6, 0.5);
      sc.line([pA(-1, 1), pB(-1, 1)], rimCol, 1.6, 0.5);
      sc.line([pA(1, -0.18), pB(1, -0.18)], pal.rimSoft, 1.05, 0.4);
    }

    // 2. Upper contour adjustment jacks & overhead reaction beam
    const beamY = 35;
    sc.line([[x0 + 18, beamY, -10], [x1 - 16, beamY, -10]], pal.rimSoft, 2.0, 0.2);
    for (let k = 0; k < 7; k++) {
      const s = 0.08 + (k / 6) * 0.84;
      const f = nozFrame(s);
      const x = f.c[0];
      const z = -0.52 * f.d;
      const yWall = f.h;
      sc.line([[x, beamY, z], [x, yWall, z]], pal.hardware, 1.4, 0.3);
      sc.line([[x, beamY - 1, z], [x, mix(beamY, yWall, 0.45), z]], pal.fanHub, 3.0, 0.4);
      sc.dot([x, beamY, z], 2.0, pal.fanHub, pal.hardwareDark, 0.6);
    }

    // 3. Structural flanges: inlet, sonic throat A* (accent!), and exit
    drawFrameHoop(sc, nozFrame(0), pal.rim, 1.35, 0.8);
    drawFrameHoop(sc, nozFrame(0.20), pal.rimSoft, 0.95, 0.5);
    drawFrameHoop(sc, nozFrame(nozData.xt), pal.raw.accent, 2.3, 2.2);
    drawFrameHoop(sc, nozFrame(0.70), pal.rimSoft, 0.95, 0.5);
    drawFrameHoop(sc, nozFrame(1), isSup ? pal.rimHi : pal.rim, 1.45, 0.9);

    // 4. Centreline dashed axis
    sc.line([[x0 - 8, 0, 0], [x1 + 8, 0, 0]], pal.rimSoft, 1.0, 0.2, [8, 4, 2, 4]);

    // 5. Animated 3D compressible flow streaks (transit time dt = ds / (M * sqrt(T/T0)))
    const speedLookup = buildTravelLookup(200, s => 1 / Math.max(0.08, nozFrame(s).vRel));
    const phaseBase = animPhase * 0.24;
    const tracks = [
      { u: -0.52, v: -0.28 },
      { u: -0.14, v: 0.28 },
      { u: 0.22, v: -0.22 },
      { u: 0.54, v: 0.22 }
    ];
    for (let ti = 0; ti < tracks.length; ti++) {
      const tr = tracks[ti];
      const guide = [];
      for (let k = 0; k <= 44; k++) guide.push(framePoint(nozFrame(k / 44), tr.u, tr.v, 0));
      sc.line(guide, pal.flowTrackSlow, 0.8, 0.2);

      const nDots = 7;
      for (let d = 0; d < nDots; d++) {
        const pNow = phaseBase + d / nDots + ti * 0.068;
        const sHead = speedLookup(pNow);
        const sTail = speedLookup(pNow - 0.022);
        const fHead = nozFrame(sHead);
        const fTail = nozFrame(sTail);
        const headPt = framePoint(fHead, tr.u, tr.v, 0);
        const tailPt = framePoint(fTail, tr.u, tr.v, 0);
        const sup = fHead.M >= 0.995;
        const col = sup ? pal.flowFast : (fHead.M > 0.65 ? pal.flowMid : pal.flowSlow);
        if (sHead > sTail && sHead - sTail < 0.22) {
          sc.line([tailPt, headPt], col, sup ? 2.2 : 1.5, 1.8);
        }
        sc.dot(headPt, sup ? 2.2 : 1.7, col, null, 2.0);
      }
    }

    // Inlet & exit velocity direction arrows
    sc.arrow([x0 + 10, 0, 4], [x0 + 28, 0, 4], pal.raw.inkSoft, 1.7, 6);
    sc.arrow([x1 - 36, 0, 4], [x1 - 12, 0, 4], isSup ? pal.raw.accent : pal.raw.inkSoft, 2.0, 6);

    sc.draw(ctx);

    // 6. Clean station labels inside upper 3D panel
    const compact = rect.w < 500;
    const pIn = cam.project([x0, -nozFrame(0).h, 0]);
    const pTh = cam.project([mix(x0, x1, nozData.xt), throatR, 0]);
    const pEx = cam.project([x1, -nozFrame(1).h, 0]);

    drawLabelBadge(ctx, compact ? `A_in=${nozState.Ain.toFixed(1)}` : `INLET A_in/A* = ${nozState.Ain.toFixed(2)}`, rect.x + 12, rect.y + 15, pal, {
      align: 'left', size: compact ? 9.2 : 9.8, color: pal.raw.inkSoft
    });
    drawLabelBadge(ctx, compact ? 'A* (M=1)' : 'SONIC THROAT A* (M = 1)', clamp(pTh[0], rect.x + 90, rect.x + rect.w - 90), rect.y + 15, pal, {
      size: compact ? 9.2 : 9.8, color: pal.raw.accent, border: rgba(pal.accent, 0.55)
    });
    drawLabelBadge(ctx, compact ? `A_e=${nozState.Ae.toFixed(2)}` : `EXIT A_e/A* = ${nozState.Ae.toFixed(3)}`, rect.x + rect.w - 12, rect.y + 15, pal, {
      align: 'right', size: compact ? 9.2 : 9.8, color: isSup ? pal.raw.accent : pal.raw.inkSoft
    });

    // Subtle bottom-corner regime tag so it never touches the lower plot legend
    drawLabelBadge(ctx, isSup ? `3D CUTAWAY · M_e = ${nozData.exit.M.toFixed(2)}` : `3D CUTAWAY · SUBSONIC M_e = ${nozData.exit.M.toFixed(2)}`, rect.x + rect.w - 12, rect.y + rect.h - 12, pal, {
      align: 'right', size: compact ? 8.8 : 9.4, color: isSup ? pal.raw.ok : pal.raw.inkSoft
    });
    void pIn;
    void pEx;
  }

  root.WindTunnel3D = {
    renderCircuit3D,
    renderBalance3D,
    renderNozzle3D
  };
})(this);
