/* Bearing Lab · Procedural WebGL 3D rolling-bearing renderer (all 9 bearing types).
   All material and clear colours are derived dynamically from frozen CSS tokens
   via getComputedStyle(document.documentElement) — no hardcoded off-palette literals. */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sample = (count, fn) => Array.from({ length: count + 1 }, (_, i) => fn(i / count));

  /* ---------- 1. Dimensionless procedural specs for all 9 Bearing Lab types ---------- */
  const SPECS = {
    'deep-groove': {
      idx: 0, family: 'ball', thrust: false, align: false,
      pitch: 1.0, a: 0.182, h: 0.231, bore: 0.686, ro: 1.326, count: 12, rowz: [0]
    },
    'angular-contact': {
      idx: 1, family: 'ball', thrust: false, align: false,
      pitch: 1.005, a: 0.145, h: 0.348, bore: 0.71, ro: 1.31, count: 14, rowz: [-0.166, 0.166]
    },
    'self-aligning-ball': {
      idx: 2, family: 'ball', thrust: false, align: true,
      pitch: 1.004, a: 0.145, h: 0.345, bore: 0.714, ro: 1.312, count: 14, rowz: [-0.168, 0.168]
    },
    'cylindrical-roller': {
      idx: 3, family: 'roller', thrust: false, align: false,
      pitch: 1.009, a: 0.15, halfLen: 0.217, h: 0.289, bore: 0.703, ro: 1.309, count: 16, rowz: [0]
    },
    'needle-roller': {
      idx: 4, family: 'roller', thrust: false, align: false,
      pitch: 1.132, a: 0.067, halfLen: 0.245, h: 0.293, bore: 0.994, ro: 1.278, count: 36, rowz: [0]
    },
    'spherical-roller': {
      idx: 5, family: 'roller', thrust: false, align: true,
      pitch: 1.006, a: 0.132, halfLen: 0.143, h: 0.347, bore: 0.722, ro: 1.292, count: 16, rowz: [-0.173, 0.173]
    },
    'tapered-roller': {
      idx: 6, family: 'roller', thrust: false, align: false,
      pitch: 1.007, a: 0.142, halfLen: 0.231, h: 0.31, bore: 0.669, ro: 1.328, count: 16, rowz: [0]
    },
    'thrust-ball': {
      idx: 7, family: 'ball', thrust: true, align: false,
      pitch: 1.005, a: 0.159, h: 0.293, bore: 0.733, ro: 1.277, count: 15, rowz: [0]
    },
    'spherical-roller-thrust': {
      idx: 8, family: 'roller', thrust: true, align: true,
      pitch: 1.005, a: 0.127, halfLen: 0.207, h: 0.439, bore: 0.71, ro: 1.306, count: 18, rowz: [0]
    }
  };

  const IDS = Object.keys(SPECS);
  const HOME_POSE = { yaw: -0.68, pitch: 0.28, zoom: 1.0 };

  /* ---------- 2. Profile & revolution geometry builders ---------- */
  function cross2(a, b, c) {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  }

  function tidyProfile(points) {
    const poly = [];
    for (const p of points) {
      if (!poly.length || Math.hypot(p[0] - poly[poly.length - 1][0], p[1] - poly[poly.length - 1][1]) > 1e-8) {
        poly.push(p);
      }
    }
    for (let i = poly.length - 1; i >= 0 && poly.length > 3; i--) {
      const prev = poly[(i + poly.length - 1) % poly.length];
      const next = poly[(i + 1) % poly.length];
      if (Math.abs(cross2(prev, poly[i], next)) < 1e-10) poly.splice(i, 1);
    }
    let area = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      area += p[0] * q[1] - q[0] * p[1];
    }
    return area < 0 ? poly.reverse() : poly;
  }

  function ringProfile(inner, outer, halfWidth, extra = [], bevel = 0.012) {
    const low = -halfWidth;
    const high = halfWidth;
    const zs = [...new Set([...sample(66, t => lerp(low + bevel, high - bevel, t)), ...extra])]
      .filter(z => z >= low + bevel && z <= high - bevel)
      .sort((a, b) => a - b);
    return tidyProfile([
      [inner(low) + bevel, low],
      [outer(low) - bevel, low],
      ...zs.map(z => [outer(z), z]),
      [outer(high) - bevel, high],
      [inner(high) + bevel, high],
      ...zs.slice().reverse().map(z => [inner(z), z])
    ]);
  }

  function washerProfile(spec, bottom, top) {
    const { bore, ro } = spec;
    const bevel = 0.014;
    const rs = sample(70, t => lerp(bore + bevel, ro - bevel, t));
    return tidyProfile([
      [bore, bottom(bore) + bevel],
      ...rs.map(r => [r, bottom(r)]),
      [ro, bottom(ro) + bevel],
      [ro, top(ro) - bevel],
      ...rs.slice().reverse().map(r => [r, top(r)]),
      [bore, top(bore) - bevel]
    ]);
  }

  const geometryCache = {};

  function geometryFor(id) {
    if (geometryCache[id]) return geometryCache[id];
    const spec = SPECS[id] || SPECS['deep-groove'];
    const { idx, pitch, a, h, rowz, halfLen, thrust } = spec;
    const ball = spec.family === 'ball';

    const rows = rowz.map((z, i) => {
      let angle = 0;
      if (idx === 1) angle = -Math.sign(z) * 0.48;
      if (idx === 2 || idx === 5) angle = -Math.atan2(z, pitch);
      if (idx === 6) angle = 0.27;
      if (idx === 7) angle = Math.PI / 2;
      if (idx === 8) angle = -1.0;
      return { z, angle, offset: i * Math.PI / spec.count };
    });

    const radiusAt = s => {
      if (idx === 6) return a * (1 + s * Math.tan(rows[0].angle) / pitch);
      if (idx === 5 || idx === 8) {
        const orbitRadius = idx === 8 ? pitch / Math.cos(rows[0].angle) : Math.hypot(pitch, rowz[0]);
        return Math.sqrt((orbitRadius + a) ** 2 - s * s) - orbitRadius;
      }
      return a;
    };

    let elementProfile;
    if (ball) {
      elementProfile = tidyProfile(sample(30, t => [Math.max(0, Math.sin(Math.PI * t)) * a, -Math.cos(Math.PI * t) * a]));
    } else {
      const chamfer = Math.min(0.008, a * 0.065);
      const side = sample(20, t => lerp(-halfLen + chamfer, halfLen - chamfer, t));
      elementProfile = tidyProfile([
        [0, -halfLen],
        [radiusAt(-halfLen) - chamfer, -halfLen],
        ...side.map(s => [radiusAt(s), s]),
        [radiusAt(halfLen) - chamfer, halfLen],
        [0, halfLen]
      ]);
    }

    let shaft;
    let housing;
    let pivot = 0;

    if (!thrust) {
      const nearest = z => rows.reduce((u, v) => Math.abs(z - u.z) <= Math.abs(z - v.z) ? u : v);
      function track(z, side) {
        const row = nearest(z);
        const u = z - row.z;
        if (ball) {
          if (idx === 2 && side === 1) {
            return Math.sqrt((Math.hypot(pitch, row.z) + a + 0.002) ** 2 - z * z);
          }
          const radius = a * 1.045;
          const clearance = 0.0012;
          const dr = radius - a - clearance;
          const centreR = pitch - side * dr * Math.cos(row.angle);
          const centreZ = row.z + side * dr * Math.sin(row.angle);
          const shoulder = idx === 1 ? ((u * Math.sign(row.z) * side > 0) ? 0.91 : 0.48) : 0.77;
          const offset = Math.min(Math.abs(z - centreZ), shoulder * a);
          return centreR + side * Math.sqrt(radius * radius - offset * offset);
        }
        if (idx === 3 || idx === 4) {
          const lip = side === 1 && Math.abs(z) > halfLen + 0.013 ? a * 0.54 : 0;
          return pitch + side * (a + 0.002) - lip;
        }
        if (idx === 5 && side === 1) {
          return Math.sqrt((Math.hypot(pitch, row.z) + a + 0.002) ** 2 - z * z);
        }
        const c = Math.cos(row.angle);
        const s = Math.sin(row.angle);
        const slope = idx === 6 ? a * Math.tan(row.angle) / pitch : 0;
        const along = (u + side * a * s) / (c - side * slope * s);
        let r = pitch + along * s + side * (radiusAt(clamp(along, -halfLen, halfLen)) * c + 0.002);
        if (idx === 6 && side === -1 && z > halfLen * c + (a + 0.01) * s + 0.012) r += 0.095;
        return r;
      }

      const extras = [];
      if (idx === 3 || idx === 4) {
        for (const sign of [-1, 1]) extras.push(sign * (halfLen + 0.013), sign * (halfLen + 0.014));
      }
      if (idx === 6) {
        const lipZ = halfLen * Math.cos(rows[0].angle) + (a + 0.01) * Math.sin(rows[0].angle) + 0.012;
        extras.push(lipZ, lipZ + 0.001);
      }
      shaft = ringProfile(() => spec.bore, z => track(z, -1), h, extras);
      housing = ringProfile(z => track(z, 1), () => spec.ro, h, extras);
    } else if (ball) {
      const face = r => Math.sqrt((a * 1.045) ** 2 - Math.min(Math.abs(r - pitch), a * 0.75) ** 2) - a * 0.04;
      housing = washerProfile(spec, r => face(r), () => h);
      shaft = washerProfile(spec, () => -h, r => -face(r));
    } else {
      const angle = rows[0].angle;
      const distance = pitch / Math.cos(angle);
      pivot = distance * Math.sin(angle);
      const sphere = r => pivot + Math.sqrt((distance + a + 0.002) ** 2 - r * r);
      const slope = r => ((r - pitch) * Math.cos(angle) + a + 0.002) / Math.sin(angle);
      housing = washerProfile(spec, sphere, () => h);
      shaft = washerProfile(spec, () => -h, slope);
    }

    const geom = { id, spec, idx, thrust, ball, rows, shaft, housing, pivot, elementProfile };
    geometryCache[id] = geom;
    return geom;
  }

  function cageBands(g, row, theta) {
    const { pitch, a, halfLen, count } = g.spec;
    const step = TAU / count;
    const delta = ((theta - row.offset + step * 0.5 + TAU * 2) % step) - step * 0.5;
    if (g.thrust) {
      const transverse = pitch * Math.sin(delta);
      const radius = a * 1.045;
      const radialHalf = g.ball ? a * 1.045 : halfLen * Math.abs(Math.sin(row.angle)) + 0.055;
      const slot = radialHalf * Math.sqrt(Math.max(0, 1 - (transverse / radius) ** 2));
      const mid = pitch * Math.cos(delta);
      const lower = pitch - radialHalf - 0.032;
      const upper = pitch + radialHalf + 0.032;
      const zAt = r => (g.ball ? 0 : (r - pitch) / Math.tan(row.angle));
      return [[lower, mid - slot], [mid + slot, upper]].map(([lo, hi]) => [
        [lo, zAt(lo) - 0.014], [hi, zAt(hi) - 0.014],
        [hi, zAt(hi) + 0.014], [lo, zAt(lo) + 0.014]
      ]);
    }
    const ball = g.ball;
    const half = ball ? a : halfLen;
    const tangent = 2 * pitch * Math.sin(delta / 2);
    const hole = a * 1.06;
    const fraction = clamp(Math.abs(tangent) / hole, 0, 1);
    const opening = ball
      ? hole * Math.sqrt(1 - fraction * fraction)
      : (half * Math.cos(row.angle) + 0.017) * clamp((1 - fraction) / 0.12, 0, 1);
    const outerEnd = half * (ball ? 1.2 : 1.13);
    const innerEnd = half * (ball ? 0.67 : 0.88);
    const back = (row.z > 0 && g.rows.length === 2) ? -innerEnd : -outerEnd;
    const front = (row.z > 0 && g.rows.length === 2) ? outerEnd : innerEnd;
    const rAt = z => pitch + (ball ? 0 : z * Math.tan(row.angle));
    const d = Math.min(0.023, a * 0.15);
    return [[back, Math.max(back, -opening)], [Math.min(front, opening), front]].map(([lo, hi]) => [
      [rAt(lo) - d, row.z + lo], [rAt(lo) + d, row.z + lo],
      [rAt(hi) + d, row.z + hi], [rAt(hi) - d, row.z + hi]
    ]);
  }

  function axialShift(g, part, separation) {
    if (!separation) return 0;
    const dir = g.thrust ? 1 : -1;
    if (part === 'housing') return dir * separation * 0.84;
    if (part === 'element') return dir * separation * 0.16;
    if (part === 'cage') return -dir * separation * 0.18;
    if (part === 'shaft') return -dir * separation * 0.84;
    return 0;
  }

  /* ---------- 3. Matrix & mesh helpers (column-major, Z along shaft axis) ---------- */
  const identity = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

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

  const compose = (...matrices) => matrices.reduce(multiply);

  function translate(x, y, z) {
    const m = identity();
    m[12] = x; m[13] = y; m[14] = z;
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

  function surfacePoint(point, theta) {
    return [point[0] * Math.cos(theta), point[0] * Math.sin(theta), point[1]];
  }

  function unit(v) {
    const len = Math.hypot(v[0], v[1], v[2] || 0) || 1;
    return v.map(x => x / len);
  }

  function emitTri(out, a, b, c, normals = null) {
    if (!normals) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = unit([
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0]
      ]);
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

  function lathe(poly, start = 0, end = TAU, count = 112) {
    const out = [];
    const n = poly.length;
    const edges = poly.map(([r, z], i) => {
      const q = poly[(i + 1) % n];
      return unit([q[1] - z, r - q[0]]);
    });
    function norm(i, j) {
      const k = edges[i];
      const v = edges[j];
      return k[0] * v[0] + k[1] * v[1] > 0.88 ? unit([k[0] + v[0], k[1] + v[1]]) : k;
    }
    const angles = sample(count, t => lerp(start, end, t));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (poly[i][0] < 1e-7 && poly[j][0] < 1e-7) continue;
      const normalA = norm(i, (i + n - 1) % n);
      const normalB = norm(i, j);
      for (let k = 0; k < count; k++) {
        const t = angles[k];
        const u = angles[k + 1];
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
          const [a, b, c] = tri.map(idx => surfacePoint(poly[idx], theta));
          emitTri(out, a, b, c, [normal, normal, normal]);
        }
      }
    }
    return new Float32Array(out);
  }

  function cageMesh(g) {
    const out = [];
    const count = g.spec.count * 24;
    for (const row of g.rows) {
      let previous = cageBands(g, row, 0);
      for (let i = 1; i <= count; i++) {
        const t = TAU * (i - 1) / count;
        const u = TAU * i / count;
        const next = cageBands(g, row, u);
        for (let j = 0; j < 2; j++) {
          for (let k = 0; k < 4; k++) {
            const l = (k + 1) % 4;
            const a = surfacePoint(previous[j][k], t);
            const b = surfacePoint(next[j][k], u);
            const c = surfacePoint(next[j][l], u);
            const d = surfacePoint(previous[j][l], t);
            emitTri(out, a, b, c);
            emitTri(out, a, c, d);
          }
        }
        previous = next;
      }
    }
    return new Float32Array(out);
  }

  /* ---------- 4. CSS-token colour reader (zero hardcoded off-palette literals) ---------- */
  function parseCssRgb(raw, fallback) {
    if (!raw) return fallback;
    const s = raw.trim();
    if (s.charAt(0) === '#') {
      let hex = s.slice(1);
      if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
      if (hex.length >= 6) {
        return [
          parseInt(hex.slice(0, 2), 16) / 255,
          parseInt(hex.slice(2, 4), 16) / 255,
          parseInt(hex.slice(4, 6), 16) / 255
        ];
      }
    }
    const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
    if (m) return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255];
    return fallback;
  }

  function mixRgb(a, b, t) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    ];
  }

  function readTokenPalette() {
    const cs = getComputedStyle(document.documentElement);
    const get = name => cs.getPropertyValue(name);
    const paper = parseCssRgb(get('--draw-paper'), [0.039, 0.063, 0.102]);
    const ink = parseCssRgb(get('--draw-ink'), [0.914, 0.929, 0.961]);
    const soft = parseCssRgb(get('--draw-ink-soft'), [0.659, 0.702, 0.773]);
    const dim = parseCssRgb(get('--draw-dim'), [0.498, 0.545, 0.624]);
    const accent = parseCssRgb(get('--accent'), [0.345, 0.714, 0.569]);
    const warn = parseCssRgb(get('--st-warn'), [0.929, 0.525, 0.294]);
    const info = parseCssRgb(get('--st-info'), [0.337, 0.659, 0.894]);

    return {
      paper,
      spec: mixRgb(ink, info, 0.08),
      rim: mixRgb(soft, info, 0.28),
      swatches: {
        housing: mixRgb(soft, ink, 0.26),   // bright machined cool steel outer race
        shaft: mixRgb(dim, soft, 0.26),     // darker heat-treated steel inner race
        element: mixRgb(accent, ink, 0.10), // emerald accent rolling elements
        cage: mixRgb(warn, soft, 0.24)      // warm machined brass/ochre cage
      }
    };
  }

  /* ---------- 5. WebGL shaders (tuned for dark engineering backdrop) ---------- */
  const VERTEX_SRC = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    uniform mat4 uModel, uView;
    uniform vec2 uScale;
    varying vec3 vNormal, vLocal;
    void main() {
      vec4 eye = uView * uModel * vec4(aPosition, 1.0);
      vNormal = mat3(uView) * mat3(uModel) * aNormal;
      vLocal = aPosition;
      gl_Position = vec4(eye.xy * uScale, -eye.z * 0.16, 1.0);
    }
  `;

  const FRAGMENT_SRC = `
    precision mediump float;
    varying vec3 vNormal, vLocal;
    uniform vec3 uColor, uSpecColor, uRimColor;
    uniform float uMetal, uMark, uRadius;
    void main() {
      vec3 n = normalize(vNormal);
      vec3 reflection = reflect(vec3(0.0, 0.0, -1.0), n);
      float key = max(dot(n, normalize(vec3(-0.46, 0.74, 0.64))), 0.0);
      float fill = max(dot(n, normalize(vec3(0.82, -0.18, 0.56))), 0.0);
      float sky = smoothstep(-0.28, 0.78, reflection.y);
      float softbox = smoothstep(0.70, 0.97, dot(reflection, normalize(vec3(-0.46, 0.72, 0.55))));
      float ribbon = exp(-pow((dot(reflection, normalize(vec3(0.24, 0.85, 0.46))) - 0.20) * 6.8, 2.0));
      float kick = pow(max(dot(reflection, normalize(vec3(0.56, -0.56, 0.56))), 0.0), 16.0);
      float fresnel = pow(1.0 - clamp(abs(n.z), 0.0, 1.0), 2.5);

      vec3 base = uColor;
      if (uMark > 1.5) {
        float tick = smoothstep(0.982, 0.999, normalize(vLocal.xy).x);
        base *= 1.0 - 0.58 * tick;
      } else if (uMark > 0.5) {
        vec3 p = vLocal / max(uRadius, 0.001);
        float stripe = (1.0 - smoothstep(0.05, 0.11, abs(p.y))) * smoothstep(0.32, 0.70, p.x);
        base = mix(base, base * 0.34, stripe * 0.92);
      }

      vec3 shaded = base * (0.34 + 0.48 * key + 0.16 * fill + uMetal * (sky * 0.28 + 0.08));
      shaded += uSpecColor * (softbox * (0.20 + 0.30 * uMetal) + 0.12 * ribbon * uMetal + 0.16 * kick);
      shaded += uRimColor * (fresnel * (0.14 + 0.12 * uMetal));
      gl_FragColor = vec4(clamp(shaded, 0.0, 1.0), 1.0);
    }
  `;

  /* ---------- 6. WebGL renderer class ---------- */
  class BearingRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      const opts = {
        alpha: false,
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'low-power'
      };
      this.gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
      if (!this.gl) throw new Error('WebGL context unavailable');

      const gl = this.gl;
      const compile = (type, src) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          throw new Error(gl.getShaderInfoLog(shader) || 'Shader compile error');
        }
        return shader;
      };

      const vs = compile(gl.VERTEX_SHADER, VERTEX_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SRC);
      this.program = gl.createProgram();
      gl.attachShader(this.program, vs);
      gl.attachShader(this.program, fs);
      gl.linkProgram(this.program);
      if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(this.program) || 'Program link error');
      }
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.useProgram(this.program);

      this.loc = {};
      for (const name of ['uModel', 'uView', 'uScale', 'uColor', 'uSpecColor', 'uRimColor', 'uMetal', 'uMark', 'uRadius']) {
        this.loc[name] = gl.getUniformLocation(this.program, name);
      }
      this.posAttr = gl.getAttribLocation(this.program, 'aPosition');
      this.nrmAttr = gl.getAttribLocation(this.program, 'aNormal');
      gl.enableVertexAttribArray(this.posAttr);
      gl.enableVertexAttribArray(this.nrmAttr);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);

      this.buffers = {};
      this.loadedId = null;
      this.palette = readTokenPalette();
      gl.clearColor(this.palette.paper[0], this.palette.paper[1], this.palette.paper[2], 1.0);
    }

    refreshPalette() {
      this.palette = readTokenPalette();
      if (this.gl && !this.gl.isContextLost()) {
        const p = this.palette.paper;
        this.gl.clearColor(p[0], p[1], p[2], 1.0);
      }
    }

    isLost() {
      return !this.gl || this.gl.isContextLost();
    }

    load(id) {
      if (id === this.loadedId) return;
      const gl = this.gl;
      const g = geometryFor(id);
      for (const rec of Object.values(this.buffers)) gl.deleteBuffer(rec.buffer);
      this.buffers = {};

      const upload = (name, vertices) => {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
        this.buffers[name] = { buffer, count: vertices.length / 6 };
      };

      upload('shaft', lathe(g.shaft));
      upload('housing', lathe(g.housing));
      upload('cut', lathe(g.housing, 1.52, TAU - 0.34, 92));
      upload('element', lathe(g.elementProfile, 0, TAU, g.ball ? 34 : 38));
      upload('cage', cageMesh(g));
      this.loadedId = id;
    }

    render(state) {
      const gl = this.gl;
      if (!gl || gl.isContextLost()) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;

      const id = SPECS[state.id] ? state.id : 'deep-groove';
      this.load(id);
      const g = geometryFor(id);
      const { pitch, a, count } = g.spec;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }

      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const L = this.loc;
      const view = compose(rotateX(state.pitch), rotateY(state.yaw));
      gl.uniformMatrix4fv(L.uView, false, view);

      const sep = clamp(state.separate || 0, 0, 1);
      const zoom = clamp(state.zoom || 1, 0.55, 2.1);
      const radius = g.spec.ro + 0.22 * sep;
      const scale = Math.min(h * 0.455 / radius, w * 0.44 / (radius + 0.48 * sep)) * zoom;
      gl.uniform2f(L.uScale, 2 * scale / w, 2 * scale / h);
      gl.uniform3fv(L.uSpecColor, this.palette.spec);
      gl.uniform3fv(L.uRimColor, this.palette.rim);

      const tiltDeg = g.spec.align ? clamp(state.tiltDeg || 0, -4, 4) : 0;
      const tiltRad = tiltDeg * Math.PI / 180;
      const tilt = tiltRad
        ? compose(translate(0, 0, g.pivot), rotateY(tiltRad), translate(0, 0, -g.pivot))
        : identity();

      const travel = state.travel || 0;
      const first = g.rows[0];
      const gamma = (a / pitch) * (g.thrust ? 0 : Math.cos(first.angle));
      const cageAngle = travel * (1 - gamma) * 0.5;
      const spin = (g.idx === 7 ? 1 : -1) * travel * (pitch / (2 * a)) * (1 - gamma * gamma);

      const swatches = this.palette.swatches;
      const drawPart = (bufName, key, matrix) => {
        const rec = this.buffers[bufName];
        if (!rec) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, rec.buffer);
        gl.vertexAttribPointer(this.posAttr, 3, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(this.nrmAttr, 3, gl.FLOAT, false, 24, 12);
        gl.uniformMatrix4fv(L.uModel, false, matrix);
        gl.uniform3fv(L.uColor, swatches[key]);
        gl.uniform1f(L.uMetal, key === 'element' ? 0.62 : (key === 'cage' ? 0.80 : 0.88));
        gl.uniform1f(L.uMark, key === 'shaft' ? 2.0 : (key === 'element' ? 1.0 : 0.0));
        gl.uniform1f(L.uRadius, a);
        gl.drawArrays(gl.TRIANGLES, 0, rec.count);
      };

      const zHousing = axialShift(g, 'housing', sep);
      const zShaft = axialShift(g, 'shaft', sep);
      const zCage = axialShift(g, 'cage', sep);
      const zElem = axialShift(g, 'element', sep);

      drawPart(state.cut ? 'cut' : 'housing', 'housing', translate(0, 0, zHousing));
      drawPart('shaft', 'shaft', compose(tilt, translate(0, 0, zShaft), rotateZ(travel)));
      drawPart('cage', 'cage', compose(tilt, translate(0, 0, zCage), rotateZ(cageAngle)));

      for (const row of g.rows) {
        for (let n = 0; n < count; n++) {
          const theta = row.offset + TAU * n / count + cageAngle;
          const model = compose(
            tilt,
            translate(0, 0, zElem),
            rotateZ(theta),
            translate(pitch, 0, row.z),
            rotateY(row.angle),
            rotateZ(spin)
          );
          drawPart('element', 'element', model);
        }
      }
    }

    dispose() {
      if (!this.gl) return;
      for (const rec of Object.values(this.buffers)) this.gl.deleteBuffer(rec.buffer);
      this.buffers = {};
      if (this.program) this.gl.deleteProgram(this.program);
      this.loadedId = null;
    }
  }

  const api = {
    IDS,
    HOME_POSE,
    isSelfAligning: id => Boolean(SPECS[id] && SPECS[id].align),
    isThrust: id => Boolean(SPECS[id] && SPECS[id].thrust),
    isBall: id => Boolean(SPECS[id] && SPECS[id].family === 'ball'),
    createRenderer: canvas => new BearingRenderer(canvas)
  };

  root.Bearing3D = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
