/* Clutch Lab · Procedural WebGL 3D Engine & Assemblies.
   Loaded as a classic script exporting window.Clutch3D.
   All material and background colours are resolved dynamically from CSS design tokens
   (no hardcoded palette overrides) and driven directly by ClutchModel.evaluateType(). */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const sample = (count, fn) => Array.from({ length: count + 1 }, (_, i) => fn(i / count));

  /* ---------- CSS Token -> Linear/Normalized RGB Resolver ---------- */
  function parseCssColor(raw, fallback) {
    if (!raw) return fallback;
    const s = raw.trim();
    if (s.charAt(0) === '#') {
      let h = s.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      if (h.length >= 6) {
        return [
          parseInt(h.slice(0, 2), 16) / 255,
          parseInt(h.slice(2, 4), 16) / 255,
          parseInt(h.slice(4, 6), 16) / 255
        ];
      }
    }
    const m = s.match(/[\d.]+/g);
    if (m && m.length >= 3) {
      return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255];
    }
    return fallback;
  }

  function readTokenPalette() {
    const cs = getComputedStyle(document.documentElement);
    const get = (name, fb) => parseCssColor(cs.getPropertyValue(name), fb);

    const paper = get('--draw-paper', [0.04, 0.06, 0.10]);
    const ink = get('--draw-ink', [0.91, 0.93, 0.96]);
    const inkSoft = get('--draw-ink-soft', [0.66, 0.70, 0.77]);
    const dim = get('--draw-dim', [0.50, 0.55, 0.62]);
    const accent = get('--accent', [0.93, 0.53, 0.29]);
    const ok = get('--st-ok', [0.35, 0.71, 0.57]);
    const warn = get('--st-warn', [0.93, 0.53, 0.29]);
    const fail = get('--st-fail', [1.0, 0.41, 0.36]);
    const info = get('--st-info', [0.34, 0.66, 0.89]);
    const panel = get('--bg-panel', [0.06, 0.08, 0.12]);

    // Derive cohesive dark-theme engineering materials strictly from frozen tokens:
    // Driving side: cool machined steel (inkSoft tinted toward info)
    // Driven side: brighter brushed steel (inkSoft lifted toward ink)
    // Contact / linings / jaws / rollers: warm ochre accent
    // Control / collars / springs: warm alloy (inkSoft tinted gently toward accent)
    return {
      paper,
      ink,
      inkSoft,
      dim,
      accent,
      ok,
      warn,
      fail,
      info,
      panel,
      roles: {
        drive: mix3(inkSoft, info, 0.30),
        driven: mix3(inkSoft, ink, 0.56),
        contact: accent,
        control: mix3(inkSoft, accent, 0.36)
      },
      contactAlt: mix3(accent, dim, 0.28),
      contactIdle: mix3(accent, dim, 0.42),
      contactSlip: mix3(accent, fail, 0.36),
      coilOff: mix3(dim, accent, 0.24),
      coilOn: mix3(accent, ink, 0.18),
      rim: mix3(inkSoft, info, 0.45)
    };
  }

  /* ---------- Minimal 4x4 Matrix & Vector Math ---------- */
  const identity = () => new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1
  ]);

  function multiply(a, b) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        out[col * 4 + row] =
          a[row] * b[col * 4] +
          a[4 + row] * b[col * 4 + 1] +
          a[8 + row] * b[col * 4 + 2] +
          a[12 + row] * b[col * 4 + 3];
      }
    }
    return out;
  }

  const compose = (...mats) => mats.reduce(multiply);

  function translate(x, y, z) {
    const m = identity();
    m[12] = x; m[13] = y; m[14] = z;
    return m;
  }

  function scale3(x, y, z) {
    const m = identity();
    m[0] = x; m[5] = y; m[10] = z;
    return m;
  }

  function rotateX(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  }

  function rotateY(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  }

  function rotateZ(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }

  function unit(v) {
    const len = Math.hypot(...v) || 1;
    return v.map(x => x / len);
  }

  function vectorCross(u, v) {
    return [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0]
    ];
  }

  /* ---------- Procedural Lathe, Spline & Spring Solid Primitives ---------- */
  function cross2(a, b, c) {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  }

  function tidyProfile(points) {
    const poly = [];
    for (const p of points) {
      const last = poly[poly.length - 1];
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-8) poly.push(p);
    }
    for (let i = poly.length - 1; i >= 0 && poly.length > 3; i--) {
      const prev = poly[(i + poly.length - 1) % poly.length];
      const next = poly[(i + 1) % poly.length];
      if (Math.abs(cross2(prev, poly[i], next)) < 1e-10) poly.splice(i, 1);
    }
    let area = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      area += p[0] * q[1] - q[0] * p[1];
    }
    return area < 0 ? poly.reverse() : poly;
  }

  function surfacePoint(point, theta) {
    return [point[0] * Math.cos(theta), point[0] * Math.sin(theta), point[1]];
  }

  function emitTri(out, a, b, c, normals = null) {
    if (!normals) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = unit(vectorCross(u, v));
      normals = [n, n, n];
    }
    out.push(
      a[0], a[1], a[2], normals[0][0], normals[0][1], normals[0][2],
      b[0], b[1], b[2], normals[1][0], normals[1][1], normals[1][2],
      c[0], c[1], c[2], normals[2][0], normals[2][1], normals[2][2]
    );
  }

  function triangulate(poly) {
    const rem = poly.map((_, i) => i);
    const faces = [];
    while (rem.length > 2) {
      let clipped = false;
      for (let i = 0; i < rem.length; i++) {
        const a = rem[(i + rem.length - 1) % rem.length];
        const b = rem[i];
        const c = rem[(i + 1) % rem.length];
        if (cross2(poly[a], poly[b], poly[c]) <= 1e-11) continue;
        const blocked = rem.some(j =>
          j !== a && j !== b && j !== c &&
          cross2(poly[a], poly[b], poly[j]) >= -1e-11 &&
          cross2(poly[b], poly[c], poly[j]) >= -1e-11 &&
          cross2(poly[c], poly[a], poly[j]) >= -1e-11
        );
        if (!blocked) {
          faces.push([a, b, c]);
          rem.splice(i, 1);
          clipped = true;
          break;
        }
      }
      if (!clipped) break;
    }
    return faces;
  }

  function lathe(poly, start = 0, end = TAU, count = 96) {
    const out = [];
    const n = poly.length;
    const edges = poly.map(([r, z], i) => {
      const q = poly[(i + 1) % n];
      return unit([q[1] - z, r - q[0]]);
    });
    function norm(i, j) {
      const k = edges[i], v = edges[j];
      return k[0] * v[0] + k[1] * v[1] > 0.88 ? unit([k[0] + v[0], k[1] + v[1]]) : k;
    }
    const angles = sample(count, t => lerp(start, end, t));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (poly[i][0] < 1e-7 && poly[j][0] < 1e-7) continue;
      const normalA = norm(i, (i + n - 1) % n);
      const normalB = norm(i, j);
      for (let k = 0; k < count; k++) {
        const t = angles[k], u = angles[k + 1];
        const a = surfacePoint(poly[i], t);
        const b = surfacePoint(poly[i], u);
        const c = surfacePoint(poly[j], u);
        const d = surfacePoint(poly[j], t);
        const na = surfacePoint(normalA, t);
        const nb = surfacePoint(normalA, u);
        const nc = surfacePoint(normalB, u);
        const nd = surfacePoint(normalB, t);
        emitTri(out, a, b, c, [na, nb, nc]);
        emitTri(out, a, c, d, [na, nc, nd]);
      }
    }
    if (end - start < TAU - 0.001) {
      const tris = triangulate(poly);
      for (const [theta, sign] of [[start, 1], [end, -1]]) {
        const normal = [sign * Math.sin(theta), -sign * Math.cos(theta), 0];
        for (const tri of tris) {
          const pts = tri.map(idx => surfacePoint(poly[idx], theta));
          emitTri(out, pts[0], pts[1], pts[2], [normal, normal, normal]);
        }
      }
    }
    return new Float32Array(out);
  }

  const solids = new Map();
  function cached(key, create) {
    if (!solids.has(key)) solids.set(key, create());
    return solids.get(key);
  }

  function annulusSection(ri, ro, length, edge = 0.013) {
    const b = Math.min(edge, length * 0.17, (ro - ri) * 0.17);
    const h = length / 2;
    return tidyProfile([
      [ri + b, -h], [ro - b, -h], [ro, -h + b], [ro, h - b],
      [ro - b, h], [ri + b, h], [ri, h - b], [ri, -h + b]
    ]);
  }

  function revolved(profile, lo = 0, hi = TAU, res = 84) {
    const key = `rev:${JSON.stringify(profile)}:${lo}:${hi}:${res}`;
    return cached(key, () => {
      const p = tidyProfile(profile);
      return {
        key, lo, hi,
        mesh: cut => {
          const windowed = cut && hi - lo > TAU - 0.0001;
          return lathe(p, windowed ? 3.96 : lo, windowed ? TAU + 1.12 : hi, res);
        }
      };
    });
  }

  function ring(ri, ro, length, lo = 0, hi = TAU, res = 72) {
    const key = `ring:${ri}:${ro}:${length}:${lo}:${hi}:${res}`;
    return cached(key, () => revolved(annulusSection(ri, ro, length), lo, hi, res));
  }

  function teeth(angle, n) {
    const f = ((angle / TAU * n + 0.5) % 1 + 1) % 1;
    return clamp((0.36 - Math.abs(f - 0.5)) / 0.16, 0, 1);
  }

  function varied(key, inner, outer, length, divisions) {
    return cached(key, () => {
      const section = t => annulusSection(inner(t), outer(t), length, 0.009);
      const mesh = cut => {
        const result = [];
        const start = cut ? 3.96 : 0;
        const end = cut ? TAU + 1.12 : TAU;
        const regular = sample(divisions * 2, t => t * TAU * 2).filter(t => t > start && t < end);
        const angles = [start, ...regular, end];
        let a = section(start);
        for (let i = 1; i < angles.length; i++) {
          const phi = angles[i - 1], next = angles[i], b = section(next);
          for (let j = 0; j < a.length; j++) {
            const k = (j + 1) % a.length;
            const p = surfacePoint(a[j], phi);
            const q = surfacePoint(b[j], next);
            const r = surfacePoint(b[k], next);
            const s = surfacePoint(a[k], phi);
            emitTri(result, p, q, r);
            emitTri(result, p, r, s);
          }
          a = b;
        }
        if (cut) {
          for (const [angle, side] of [[start, 1], [end, -1]]) {
            const profile = section(angle);
            const normal = [Math.sin(angle) * side, -Math.cos(angle) * side, 0];
            for (const face of triangulate(profile)) {
              const pts = face.map(idx => surfacePoint(profile[idx], angle));
              emitTri(result, pts[0], pts[1], pts[2], [normal, normal, normal]);
            }
          }
        }
        return new Float32Array(result);
      };
      return { key, lo: 0, hi: TAU, mesh };
    });
  }

  function splined(ri, ro, length, n, internal = false, depth = 0.07) {
    return varied(
      `spline:${ri}:${ro}:${length}:${n}:${internal}:${depth}`,
      t => (internal ? ri + depth * teeth(t, n) : ri),
      t => (internal ? ro : ro + depth * teeth(t, n)),
      length,
      n * 16
    );
  }

  function camRadius(angle) {
    const f = ((angle / TAU * 6) % 1 + 1) % 1;
    return f < 0.84 ? lerp(0.847, 0.655, f / 0.84) : lerp(0.655, 0.847, (f - 0.84) / 0.16);
  }

  function springShape(name, curve, steps, wire) {
    return cached(name, () => ({
      key: name, lo: 0, hi: TAU, spring: true,
      mesh: () => {
        const result = [];
        const rings = [];
        for (let j = 0; j <= steps; j++) {
          const t = j / steps;
          const centre = curve(t);
          const ahead = curve(t + 0.0001);
          const behind = curve(t - 0.0001);
          const tangent = unit([ahead[0] - behind[0], ahead[1] - behind[1], ahead[2] - behind[2]]);
          const helper = Math.abs(tangent[2]) < 0.85 ? [0, 0, 1] : [1, 0, 0];
          const u = unit(vectorCross(tangent, helper));
          const v = vectorCross(tangent, u);
          rings.push(sample(8, a => {
            const ca = Math.cos(a * TAU), sa = Math.sin(a * TAU);
            const n = [
              u[0] * ca + v[0] * sa,
              u[1] * ca + v[1] * sa,
              u[2] * ca + v[2] * sa
            ];
            return {
              p: [centre[0] + n[0] * wire, centre[1] + n[1] * wire, centre[2] + n[2] * wire],
              n
            };
          }));
        }
        for (let j = 0; j < steps; j++) {
          for (let i = 0; i < 8; i++) {
            const a = rings[j][i], b = rings[j + 1][i], c = rings[j + 1][i + 1], d = rings[j][i + 1];
            emitTri(result, a.p, b.p, c.p, [a.n, b.n, c.n]);
            emitTri(result, a.p, c.p, d.p, [a.n, c.n, d.n]);
          }
        }
        return new Float32Array(result);
      }
    }));
  }

  /* ---------- Mechanism ID Mapping & Default Camera Poses ---------- */
  const ASSEMBLY_MAP = {
    'claw': 'claw',
    'single-plate': 'disc',
    'cone': 'cone',
    'multi-plate': 'multidisc',
    'electromagnetic': 'magnetic',
    'centrifugal': 'centrifugal',
    'freewheel': 'freewheel',
    'slip': 'slip',
    'shear-pin': 'shear'
  };

  function homePoseFor(typeId) {
    const id = ASSEMBLY_MAP[typeId] || 'claw';
    if (id === 'freewheel') return { yaw: 0.42, pitch: 0.16, zoom: 1.0 };
    if (id === 'centrifugal') return { yaw: 0.72, pitch: 0.24, zoom: 1.0 };
    return { yaw: 1.12, pitch: 0.24, zoom: 1.0 };
  }

  /* ---------- Assembly Builder (Driven by ClutchModel.evaluateType) ---------- */
  function buildAssembly(typeId, sim, pal) {
    const id = ASSEMBLY_MAP[typeId] || 'claw';
    const parts = [];

    const add = (shape, role, z, options = {}) => {
      const part = {
        shape, role, z,
        theta: 0, rad: 0, axis: 0,
        scale: [1, 1, 1],
        spin: role === 'driven' ? 'b' : 'a',
        ex: role === 'driven' ? 0.45 : role === 'drive' ? -0.45 : 0,
        cut: false,
        fixedCut: false,
        layer: 0,
        mark: false,
        ...options
      };
      parts.push(part);
      return part;
    };

    function shaft(role, z0, z1, spin, rad = 0.225) {
      add(ring(0, rad, z1 - z0), role, (z1 + z0) / 2, { spin, mark: true, layer: -1 });
    }

    function collar(z, travelSpin = 'a') {
      add(ring(0.224, 0.395, 0.205), 'control', z, { spin: travelSpin, ex: -0.47 });
      for (const off of [-0.09, 0.09]) {
        add(ring(0.31, 0.455, 0.045), 'control', z + off, { spin: travelSpin, ex: -0.47 });
      }
    }

    function drum(z = 0.01, inner = 0.97, outer = 1.065, length = 0.64) {
      add(ring(inner, outer, length), 'driven', z, { cut: true, fixedCut: true, mark: true, ex: 0.57, layer: 5 });
      add(ring(0.222, outer, 0.105), 'driven', z + length / 2 + 0.0525, { cut: true, fixedCut: true, ex: 0.57, layer: -2 });
      add(ring(0.217, 0.39, 0.29), 'driven', z + length / 2 + 0.22, { ex: 0.57, layer: -2 });
    }

    const active = Boolean(sim.powerPath);
    const slipping = sim.status === 'SLIPPING';
    const sheared = Boolean(sim.sheared);
    const x = clamp(Number(sim.engage ?? 1), 0, 1);
    const lift = clamp(Number(sim.shoeLift ?? 0), 0, 1);
    const contactTone = slipping ? pal.contactSlip : (active ? pal.roles.contact : pal.contactIdle);
    const contactSecondary = slipping ? pal.roles.contact : (active ? pal.contactAlt : pal.contactIdle);

    if (id === 'claw') {
      shaft('drive', -1.68, -0.06, 'a');
      shaft('driven', 0.29, 1.66, 'b');
      const move = -0.67 + 0.49 * x;
      const fixed = 0.39;
      add(ring(0.224, 0.945, 0.20), 'drive', move, { cut: true, ex: -0.48 });
      add(ring(0.224, 0.945, 0.18), 'driven', fixed, { cut: true, ex: 0.48 });
      add(ring(0.224, 0.39, 0.35), 'drive', move - 0.256, { ex: -0.48 });
      add(ring(0.224, 0.40, 0.36), 'driven', fixed + 0.25, { ex: 0.48 });
      collar(move - 0.29);
      const jaw = ring(0.47, 0.915, 0.32, -0.39, 0.39, 24);
      for (let i = 0; i < 3; i++) {
        add(jaw, 'contact', move + 0.26, { theta: (i * TAU) / 3, tint: contactTone, ex: -0.48 });
        add(jaw, 'contact', fixed - 0.25, { theta: (i * TAU) / 3 + Math.PI / 3, spin: 'b', tint: contactSecondary, ex: 0.48 });
      }
    } else if (id === 'disc') {
      shaft('drive', -1.65, -0.03, 'a');
      shaft('driven', 0.24, 1.67, 'b');
      const move = -0.30 + 0.39 * x;
      add(ring(0.224, 0.94, 0.12), 'drive', move, { ex: -0.49 });
      add(ring(0.48, 0.898, 0.042), 'contact', move + 0.081, { tint: contactTone, ex: -0.49 });
      add(ring(0.224, 0.945, 0.15), 'driven', 0.26, { cut: true, fixedCut: true, mark: true, ex: 0.49 });
      add(ring(0.224, 0.378, 0.29), 'driven', 0.47, { ex: 0.49 });
      add(ring(0.224, 0.365, 0.42), 'drive', move - 0.23, { ex: -0.49 });
      collar(move - 0.35);
    } else if (id === 'cone') {
      shaft('drive', -1.65, -0.03, 'a');
      shaft('driven', 0.24, 1.67, 'b');
      const move = -0.49 + 0.49 * x;
      add(revolved([[0.224, -0.22], [0.838, -0.22], [0.539, 0.20], [0.224, 0.20]]), 'drive', move, { ex: -0.50 });
      add(revolved([[0.824, -0.20], [0.858, -0.20], [0.572, 0.20], [0.538, 0.20]]), 'contact', move, { tint: contactTone, ex: -0.50 });
      add(revolved([[0.859, -0.20], [0.963, -0.20], [0.963, 0.22], [0.557, 0.22]]), 'driven', 0, { cut: true, fixedCut: true, mark: true, ex: 0.50 });
      add(ring(0.224, 0.963, 0.115), 'driven', 0.278, { cut: true, fixedCut: true, ex: 0.50 });
      add(ring(0.224, 0.39, 0.36), 'driven', 0.482, { ex: 0.50 });
      collar(move - 0.34);
    } else if (id === 'multidisc') {
      const faces = 6;
      shaft('drive', -1.69, 0.36, 'a');
      shaft('driven', 0.54, 1.66, 'b');
      add(splined(0.224, 0.40, 1.08, 12, false, 0.051), 'drive', -0.09, { ex: -0.62 });
      add(splined(0.901, 1.02, 0.97, 12, true, 0.052), 'driven', -0.018, { cut: true, ex: 0.68 });
      add(ring(0.224, 1.02, 0.106), 'driven', 0.521, { cut: true, ex: 0.68 });
      const thick = 0.056;
      const space = thick + 0.048 * (1 - x);
      const last = 0.468 - thick / 2;
      for (let j = 0; j <= faces; j++) {
        const inner = (faces - j) % 2 === 1;
        const geom = inner
          ? splined(0.404, 0.841, thick, 12, true, 0.051)
          : splined(0.48, 0.898, thick, 12, false, 0.05);
        add(geom, 'contact', last - (faces - j) * space, {
          spin: inner ? 'a' : 'b',
          ex: (j - faces / 2) * 0.145,
          tint: inner ? contactTone : contactSecondary
        });
      }
      const first = last - faces * space;
      add(ring(0.45, 0.848, 0.095), 'control', first - 0.076, { ex: -0.56 });
      add(ring(0.225, 0.52, 0.205), 'control', first - 0.22, { ex: -0.56 });
      collar(first - 0.35);
    } else if (id === 'magnetic') {
      const coilOn = Boolean(sim.engaged);
      const gap = (1 - x) * 0.16;
      shaft('drive', -1.65, -0.10, 'a');
      shaft('driven', 0.44, 1.65, 'b');
      // Left U-section rotor body (cutaway fixed toward camera)
      add(ring(0.224, 0.96, 0.14), 'drive', -0.58, { cut: true, fixedCut: true, ex: -0.52 });
      add(ring(0.84, 0.96, 0.56), 'drive', -0.23, { cut: true, fixedCut: true, mark: true, ex: -0.52 });
      add(ring(0.224, 0.44, 0.56), 'drive', -0.23, { ex: -0.52 });
      // Multi-turn DC field coil inside U-cavity
      const coilTint = coilOn ? pal.coilOn : pal.coilOff;
      for (let j = 0; j < 6; j++) {
        add(ring(0.47, 0.80, 0.044), 'control', -0.42 + j * 0.062, {
          cut: true, fixedCut: true, tint: coilTint, ex: -0.26
        });
      }
      // Annular friction facing on rotor face
      add(ring(0.48, 0.83, 0.042), 'contact', 0.065, { tint: contactTone, ex: -0.16 });
      // Armature plate attracted across air gap
      const armZ = 0.145 + gap;
      add(ring(0.40, 0.94, 0.11), 'driven', armZ, { cut: true, fixedCut: true, mark: true, ex: 0.24 });
      // Three leaf-spring flexure straps linking armature to output flange
      const strapStart = armZ + 0.055;
      const strapEnd = 0.415;
      const strapLen = Math.max(0.05, strapEnd - strapStart);
      for (let j = 0; j < 3; j++) {
        add(ring(0, 0.042, strapLen), 'control', (strapStart + strapEnd) / 2, {
          spin: 'b', theta: (j * TAU) / 3, rad: 0.48, ex: 0.38
        });
      }
      // Driven output flange & hub
      add(ring(0.224, 0.62, 0.09), 'driven', 0.46, { cut: true, fixedCut: true, ex: 0.48 });
      add(ring(0.224, 0.42, 0.30), 'driven', 0.64, { ex: 0.50 });
    } else if (id === 'centrifugal') {
      shaft('drive', -1.61, 0.24, 'a');
      shaft('driven', 0.38, 1.61, 'b');
      drum();
      add(ring(0.224, 0.45, 0.48), 'drive', -0.01, { layer: 1 });
      add(ring(0.22, 0.74, 0.068), 'drive', -0.247, { layer: -2 });
      const count = 4;
      const span = (Math.PI / count) * 0.74;
      const radShift = -0.16 * (1 - lift);
      for (let j = 0; j < count; j++) {
        const theta = (TAU * j) / count;
        add(ring(0.62, 0.892, 0.425, -span, span, 32), 'drive', 0.001, {
          rad: radShift, theta, ex: -0.12, layer: 3
        });
        add(ring(0.888, 0.968, 0.34, -span, span, 32), 'contact', 0.001, {
          rad: radShift, theta, tint: contactTone, ex: -0.12, layer: 4
        });
      }
      const garter = springShape('garter', t => {
        const a = t * TAU, h = t * TAU * 52;
        return [
          (0.916 + 0.024 * Math.cos(h)) * Math.cos(a),
          (0.916 + 0.024 * Math.cos(h)) * Math.sin(a),
          0.024 * Math.sin(h)
        ];
      }, 360, 0.012);
      const k = (0.916 - 0.16 * (1 - lift)) / 0.916;
      for (const d of [-0.195, 0.195]) {
        add(garter, 'control', d, { scale: [k, k, 1], ex: -0.10, layer: 2 });
      }
    } else if (id === 'freewheel') {
      shaft('drive', -1.52, 0.24, 'a');
      shaft('driven', 0.30, 1.53, 'b');
      add(varied('six-ramp-cam', () => 0.224, camRadius, 0.41, 210), 'drive', 0, { layer: 1, ex: -0.49 });
      add(ring(1.02, 1.132, 0.45), 'driven', 0, { layer: 4, cut: true, fixedCut: true, mark: true, ex: 0.53 });
      add(ring(0.224, 1.132, 0.09), 'driven', 0.27, { cut: true, fixedCut: true, ex: 0.53, layer: -2 });
      add(ring(0.224, 0.37, 0.28), 'driven', 0.46, { ex: 0.53, layer: -2 });
      const wedgedFrac = lerp(0.72, 0.181, x);
      const rollerRad = lerp(0.865, 0.912, x);
      for (let j = 0; j < 6; j++) {
        add(ring(0, 0.107, 0.382), 'contact', 0, {
          theta: (TAU * (j + wedgedFrac)) / 6,
          rad: rollerRad,
          spin: 'a',
          tint: contactTone,
          ex: 0,
          layer: 2,
          mark: true
        });
      }
    } else if (id === 'slip') {
      shaft('drive', -1.68, 0.12, 'a');
      shaft('driven', 0.64, 1.64, 'b');
      add(ring(0.224, 0.37, 0.54), 'drive', -0.085, { ex: -0.43 });
      add(ring(0.32, 0.83, 0.074), 'drive', 0, { ex: 0 });
      for (const side of [-1, 1]) {
        add(ring(0.45, 0.835, 0.037), 'contact', side * 0.0555, { tint: contactTone, ex: side * 0.095 });
        add(ring(0.398, 0.902, 0.115), 'driven', side * 0.1315, { spin: 'b', ex: side * 0.34 });
      }
      add(ring(0.906, 0.995, 0.84), 'driven', 0.233, { cut: true, fixedCut: true, mark: true, ex: 0.55 });
      add(ring(0.224, 0.995, 0.089), 'driven', 0.668, { cut: true, fixedCut: true, ex: 0.55 });
      const preloadFrac = clamp(Number(sim.preloadFrac ?? 0.5), 0.1, 1.0);
      const len = 0.394 - 0.165 * preloadFrac;
      const start = 0.19;
      const springCentre = start + len / 2;
      const compSpring = springShape('compression', t => [
        0.088 * Math.cos(t * TAU * 5.6),
        0.088 * Math.sin(t * TAU * 5.6),
        t - 0.5
      ], 72, 0.021);
      for (let j = 0; j < 4; j++) {
        add(compSpring, 'control', springCentre, { spin: 'b', theta: (TAU * j) / 4, rad: 0.64, scale: [1, 1, len], ex: 0.36 });
        add(ring(0, 0.064, 0.225), 'control', start + len + 0.105, { spin: 'b', theta: (TAU * j) / 4, rad: 0.64, ex: 0.40 });
        add(ring(0, 0.105, 0.060, 0, TAU, 6), 'control', start + len + 0.245, { spin: 'b', theta: (TAU * j) / 4, rad: 0.64, ex: 0.42 });
      }
      add(ring(0.41, 0.874, 0.072), 'control', start + len + 0.036, { spin: 'b', ex: 0.39 });
    } else if (id === 'shear') {
      shaft('drive', -1.64, -0.025, 'a');
      shaft('driven', 0.025, 1.64, 'b');
      const pinColor = sheared ? pal.fail : contactTone;
      const recoil = sheared ? 0.022 : 0;
      for (const [side, role, spin] of [[-1, 'drive', 'a'], [1, 'driven', 'b']]) {
        add(ring(0.224, 0.943, 0.247), role, side * (0.125 + recoil * 0.35), { ex: side * 0.48, cut: true });
        add(ring(0.224, 0.403, 0.33), role, side * (0.402 + recoil * 0.35), { ex: side * 0.48 });
        for (let j = 0; j < 4; j++) {
          const theta = (TAU * j) / 4;
          add(ring(0, 0.071, 0.25), 'contact', side * (0.125 + recoil), {
            theta, rad: 0.697, spin, ex: side * 0.48, tint: pinColor
          });
          add(ring(0, 0.124, 0.073, 0, TAU, 6), 'contact', side * (0.286 + recoil), {
            theta, rad: 0.697, spin, ex: side * 0.48, tint: pinColor
          });
        }
      }
    }

    return parts;
  }

  /* ---------- WebGL Shaders (Dark Engineering Studio Lighting) ---------- */
  const vertexSource = `
attribute vec3 aPosition;
attribute vec3 aNormal;
uniform mat4 uModel, uView;
uniform vec2 uScale;
varying vec3 vNormal, vLocal;
void main() {
  vec4 eye = uView * uModel * vec4(aPosition, 1.0);
  vNormal = mat3(uView) * mat3(uModel) * aNormal;
  vLocal = aPosition;
  gl_Position = vec4(eye.xy * uScale, -eye.z * 0.18, 1.0);
}`;

  const fragmentSource = `
precision mediump float;
varying vec3 vNormal, vLocal;
uniform vec3 uColor, uSpecColor, uRimColor;
uniform float uMetal, uMark, uSpinAngle;
void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 reflection = reflect(-viewDir, n);

  float key = max(dot(n, normalize(vec3(-0.46, 0.72, 0.66))), 0.0);
  float fill = max(dot(n, normalize(vec3(0.78, -0.22, 0.56))), 0.0);
  float sky = smoothstep(-0.32, 0.80, reflection.y);
  float softbox = smoothstep(0.74, 0.97, dot(reflection, normalize(vec3(-0.46, 0.72, 0.55))));
  float ribbon = exp(-pow((dot(reflection, normalize(vec3(0.22, 0.86, 0.46))) - 0.22) * 7.0, 2.0));
  float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.5);

  vec3 color = uColor;
  if (uMark > 1.5) {
    float cs = cos(uSpinAngle);
    float sn = sin(uSpinAngle);
    vec2 p = normalize(vLocal.xy + vec2(1e-6, 0.0));
    vec2 pr = vec2(p.x * cs + p.y * sn, -p.x * sn + p.y * cs);
    float tick = smoothstep(0.980, 0.998, pr.x);
    color *= 1.0 - 0.58 * tick;
  }

  vec3 shaded = color * (0.28 + 0.52 * key + 0.16 * fill + uMetal * (sky * 0.26 + 0.06));
  shaded += uSpecColor * (softbox * (0.16 + 0.24 * uMetal) + 0.09 * ribbon * uMetal);
  shaded += uRimColor * (rim * (0.18 + 0.16 * uMetal));
  gl_FragColor = vec4(clamp(shaded, 0.0, 1.0), 1.0);
}`;

  /* ---------- WebGL Renderer ---------- */
  class ClutchRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      const opts = {
        alpha: false,
        antialias: true,
        depth: true,
        preserveDrawingBuffer: true,
        powerPreference: 'low-power'
      };
      this.gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
      if (!this.gl) throw new Error('WebGL unavailable');

      const gl = this.gl;
      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          const log = gl.getShaderInfoLog(sh) || 'Shader compile error';
          gl.deleteShader(sh);
          throw new Error(log);
        }
        return sh;
      };

      const vs = compile(gl.VERTEX_SHADER, vertexSource);
      const fs = compile(gl.FRAGMENT_SHADER, fragmentSource);
      this.program = gl.createProgram();
      gl.attachShader(this.program, vs);
      gl.attachShader(this.program, fs);
      gl.linkProgram(this.program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(this.program) || 'Program link error');
      }
      gl.useProgram(this.program);

      this.loc = {};
      for (const name of ['uModel', 'uView', 'uScale', 'uColor', 'uSpecColor', 'uRimColor', 'uMetal', 'uMark', 'uSpinAngle']) {
        this.loc[name] = gl.getUniformLocation(this.program, name);
      }
      this.pos = gl.getAttribLocation(this.program, 'aPosition');
      this.nrm = gl.getAttribLocation(this.program, 'aNormal');
      gl.enableVertexAttribArray(this.pos);
      gl.enableVertexAttribArray(this.nrm);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);

      this.buffers = {};
      this.currentType = null;
      this.palette = readTokenPalette();
    }

    refreshPalette() {
      this.palette = readTokenPalette();
    }

    getBuffer(shape, cut) {
      const gl = this.gl;
      const key = shape.key + ':' + Number(cut);
      if (!this.buffers[key]) {
        const vertices = shape.mesh(cut);
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
        this.buffers[key] = { buffer, count: vertices.length / 6 };
      }
      return this.buffers[key];
    }

    draw(opts) {
      const gl = this.gl;
      if (!gl || gl.isContextLost()) return false;

      const {
        typeId,
        yaw = 1.12,
        pitch = 0.24,
        zoom = 1.0,
        cut = true,
        separate = 0,
        angleA = 0,
        angleB = 0,
        sim = {}
      } = opts;

      const assemblyId = ASSEMBLY_MAP[typeId] || 'claw';
      if (this.currentType !== assemblyId) {
        for (const entry of Object.values(this.buffers)) gl.deleteBuffer(entry.buffer);
        this.buffers = {};
        this.currentType = assemblyId;
      }

      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      if (!w || !h) return false;
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }

      const pal = this.palette;
      gl.viewport(0, 0, w, h);
      gl.clearColor(pal.paper[0], pal.paper[1], pal.paper[2], 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const L = this.loc;
      const view = compose(rotateZ(0.055), rotateX(pitch), rotateY(yaw));
      gl.uniformMatrix4fv(L.uView, false, view);

      const zMax = 1.73 + separate * 0.72;
      const rMax = assemblyId === 'freewheel' ? 1.14 : 1.06;
      const extent = (radialFactor, axialFactor) => Math.max(
        radialFactor * rMax + axialFactor * (0.93 + separate * 0.70),
        radialFactor * 0.30 + axialFactor * zMax
      );
      const extentX = extent(Math.hypot(view[0], view[4]), Math.abs(view[8]));
      const extentY = extent(Math.hypot(view[1], view[5]), Math.abs(view[9]));
      const size = Math.min((w * 0.455) / extentX, (h * 0.435) / extentY) * clamp(zoom, 0.55, 1.9);
      gl.uniform2f(L.uScale, (2 * size) / w, (2 * size) / h);

      gl.uniform3fv(L.uSpecColor, pal.ink);
      gl.uniform3fv(L.uRimColor, pal.rim);

      const parts = buildAssembly(typeId, sim, pal);
      const angles = { a: angleA, b: angleB };

      for (const p of parts) {
        const useCut = cut && p.cut;
        if (useCut && p.layer === -2) continue;

        const buf = this.getBuffer(p.shape, useCut);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf.buffer);
        gl.vertexAttribPointer(this.pos, 3, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(this.nrm, 3, gl.FLOAT, false, 24, 12);

        const spinAngle = angles[p.spin] || 0;
        const modelRot = (useCut && p.fixedCut) ? p.theta : (spinAngle + p.theta);
        const shaderSpin = (useCut && p.fixedCut) ? spinAngle : 0;
        const rollerSpin = (assemblyId === 'freewheel' && p.role === 'contact')
          ? ((angleB - angleA) * 1.02) / 0.107
          : 0;

        const matrix = compose(
          rotateZ(modelRot),
          translate(p.rad, 0, p.z + p.ex * separate),
          rotateY(p.axis),
          rotateZ(rollerSpin),
          scale3(p.scale[0], p.scale[1], p.scale[2])
        );

        gl.uniformMatrix4fv(L.uModel, false, matrix);
        gl.uniform3fv(L.uColor, p.tint || pal.roles[p.role]);
        gl.uniform1f(L.uMetal, p.role === 'contact' ? 0.46 : 0.82);
        gl.uniform1f(L.uMark, p.mark ? 2.0 : 0.0);
        gl.uniform1f(L.uSpinAngle, shaderSpin);
        gl.drawArrays(gl.TRIANGLES, 0, buf.count);
      }

      return true;
    }
  }

  function createRenderer(canvas) {
    if (!canvas) return null;
    try {
      return new ClutchRenderer(canvas);
    } catch (_) {
      return null;
    }
  }

  root.Clutch3D = {
    ASSEMBLY_MAP,
    homePoseFor,
    createRenderer
  };
})(window);
