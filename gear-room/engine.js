/* ==========================================================================
   The Gear Room · Procedural 3D geometry, WebGL 2 PBR renderer & 2D fallback
   Preserves the exact studio lighting, materials, reflections, shadows, and
   filmic bloom look of the original Fieldbench Gear Room 3D exhibit.
   ========================================================================== */
(function (root) {
  'use strict';

  const M = root.GearRoomModel;
  const { TAU, MODULE, DEDENDUM, radians, lerp, gearPair, shaftAngle, toothContour } = M;

  // ───────────────────────────── vectors and matrices ─────────────────────────────
  const unit = p => {
    const d = Math.hypot(p[0], p[1], p[2]) || 1;
    return [p[0] / d, p[1] / d, p[2] / d];
  };
  const cross = (u, v) => [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
  const sub = (u, v) => [u[0]-v[0], u[1]-v[1], u[2]-v[2]];
  const dot = (u, v) => u[0]*v[0] + u[1]*v[1] + u[2]*v[2];
  const polar = (r, angle, z) => [r*Math.cos(angle), r*Math.sin(angle), z];

  function multiply(a, b) {
    const result = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        let value = 0;
        for (let j = 0; j < 4; j++) value += a[j*4+row] * b[col*4+j];
        result[col*4+row] = value;
      }
    }
    return result;
  }
  function viewMatrix(eye, target) {
    const back = unit(sub(eye, target));
    const right = unit(cross([0, 0, 1], back));
    const up = cross(back, right);
    return new Float32Array([
      right[0], up[0], back[0], 0,
      right[1], up[1], back[1], 0,
      right[2], up[2], back[2], 0,
      -dot(right, eye), -dot(up, eye), -dot(back, eye), 1
    ]);
  }
  function ortho(left, right, bottom, top, near, far) {
    return new Float32Array([
      2/(right-left), 0, 0, 0,
      0, 2/(top-bottom), 0, 0,
      0, 0, -2/(far-near), 0,
      -(right+left)/(right-left), -(top+bottom)/(top-bottom), -(far+near)/(far-near), 1
    ]);
  }
  function perspective(tanHalf, aspect, near, far) {
    const f = 1 / tanHalf;
    return new Float32Array([
      f/aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far+near)/(near-far), -1,
      0, 0, 2*far*near/(near-far), 0
    ]);
  }
  function transform(x, y, z, theta = 0) {
    const c = Math.cos(theta), s = Math.sin(theta);
    return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  }
  const mirrorPlane = height => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 2*height, 1]);
  function project(p, m) {
    const w = m[3]*p[0] + m[7]*p[1] + m[11]*p[2] + m[15];
    return [
      (m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/w,
      (m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/w,
      (m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14])/w,
      w
    ];
  }

  // ───────────────────────────── triangle surfaces ─────────────────────────────
  const UP = [0, 0, 1], DOWN = [0, 0, -1];
  class Surface {
    constructor(capacity = 8192) {
      this.data = new Float32Array(capacity);
      this.length = 0;
    }
    vertex(p, n) {
      if (this.length + 6 > this.data.length) {
        const grown = new Float32Array(this.data.length * 2);
        grown.set(this.data);
        this.data = grown;
      }
      const d = this.data, i = this.length;
      d[i] = p[0]; d[i+1] = p[1]; d[i+2] = p[2];
      d[i+3] = n[0]; d[i+4] = n[1]; d[i+5] = n[2];
      this.length = i + 6;
    }
    triangle(a, b, c, na = null, nb = null, nc = null) {
      const cr = cross(sub(b, a), sub(c, a));
      if (dot(cr, cr) < 1e-15) return;
      const normal = na || unit(cr);
      this.vertex(a, normal);
      this.vertex(b, nb || normal);
      this.vertex(c, nc || normal);
    }
    quad(a, b, c, d, normal = null) {
      this.triangle(a, b, c, normal);
      this.triangle(a, c, d, normal);
    }
    smoothQuad(a, b, c, d, na, nb, nc, nd) {
      this.triangle(a, b, c, na, nb, nc);
      this.triangle(a, c, d, na, nc, nd);
    }
    finish() { return this.data.slice(0, this.length); }
  }
  function ringFace(s, inside, outside, z, count, top = true) {
    if (outside <= inside) return;
    for (let i = 0; i < count; i++) {
      const u = TAU*i/count, v = TAU*(i+1)/count;
      const a = polar(inside, u, z), b = polar(outside, u, z), c = polar(outside, v, z), d = polar(inside, v, z);
      if (top) s.quad(a, b, c, d, UP);
      else s.quad(d, c, b, a, DOWN);
    }
  }
  function revolved(profile, count = 72) {
    const s = new Surface();
    for (let j = 0; j < profile.length - 1; j++) {
      const [r0, z0] = profile[j], [r1, z1] = profile[j+1];
      const nr = z1 - z0, nz = r0 - r1;
      for (let i = 0; i < count; i++) {
        const u = TAU*i/count, v = TAU*(i+1)/count;
        const a = polar(r0, u, z0), b = polar(r0, v, z0), c = polar(r1, v, z1), d = polar(r1, u, z1);
        const n0 = unit([nr*Math.cos(u), nr*Math.sin(u), nz]);
        const n1 = unit([nr*Math.cos(v), nr*Math.sin(v), nz]);
        s.triangle(a, b, c, n0, n1, n1);
        s.triangle(a, c, d, n0, n1, n0);
      }
    }
    return s.finish();
  }
  function ringMesh(outer, inner, height, edge, segments = 72) {
    const e = Math.min(edge, height*.34, (outer-inner)*.3);
    return revolved([
      [inner, 0], [outer-e, 0], [outer, e], [outer, height-e], [outer-e, height],
      [inner+e, height], [inner, height-e], [inner, e], [inner+e, 0]
    ], segments);
  }
  function roundRectContour(w, h, r, segments = 12) {
    const result = [];
    const corners = [
      [w/2-r, h/2-r, 0],
      [-w/2+r, h/2-r, Math.PI/2],
      [-w/2+r, -h/2+r, Math.PI],
      [w/2-r, -h/2+r, 3*Math.PI/2]
    ];
    for (const [x, y, t] of corners) {
      for (let i = 0; i <= segments; i++) {
        const a = t + i*Math.PI/(2*segments);
        result.push([x + r*Math.cos(a), y + r*Math.sin(a)]);
      }
    }
    return result;
  }
  function loopNormals(points, creaseCos = .84) {
    const count = points.length, flat = [];
    for (let i = 0; i < count; i++) {
      const a = points[i], b = points[(i+1) % count];
      const dx = b[0]-a[0], dy = b[1]-a[1], length = Math.hypot(dx, dy) || 1;
      flat.push([dy/length, -dx/length]);
    }
    const shared = (u, v) => {
      if (u[0]*v[0] + u[1]*v[1] < creaseCos) return u;
      const x = u[0]+v[0], y = u[1]+v[1], length = Math.hypot(x, y) || 1;
      return [x/length, y/length];
    };
    return flat.map((here, i) => [shared(here, flat[(i+count-1) % count]), shared(here, flat[(i+1) % count])]);
  }
  function offsetLoop(points, distance) {
    const count = points.length, flat = [];
    for (let i = 0; i < count; i++) {
      const a = points[i], b = points[(i+1) % count];
      const dx = b[0]-a[0], dy = b[1]-a[1], length = Math.hypot(dx, dy) || 1;
      flat.push([dy/length, -dx/length]);
    }
    return points.map((p, i) => {
      const u = flat[(i+count-1) % count], v = flat[i];
      const scale = distance / Math.max(.4, 1 + u[0]*v[0] + u[1]*v[1]);
      return [p[0] + (u[0]+v[0])*scale, p[1] + (u[1]+v[1])*scale];
    });
  }
  const liftLoop = (loop, z) => loop.map(([x, y]) => [x, y, z]);
  function loft(s, rings, tilts, normals, inward = false) {
    const count = rings[0].length, sign = inward ? -1 : 1;
    for (let i = 0; i < count; i++) {
      const j = (i+1) % count, [n0, n1] = normals[i];
      for (let b = 0; b < rings.length - 1; b++) {
        const na = unit([sign*n0[0], sign*n0[1], tilts[b]]);
        const nb = unit([sign*n1[0], sign*n1[1], tilts[b]]);
        s.smoothQuad(rings[b][i], rings[b][j], rings[b+1][j], rings[b+1][i], na, nb, nb, na);
      }
    }
  }
  function roundedPlate(width, depth, height, radius, bevel, segments = 12) {
    const s = new Surface();
    const outer = roundRectContour(width, depth, radius, segments);
    const inner = roundRectContour(width-2*bevel, depth-2*bevel, Math.max(.01, radius-bevel), segments);
    loft(s, [liftLoop(inner, 0), liftLoop(outer, bevel), liftLoop(outer, height-bevel), liftLoop(inner, height)],
      [-1, 0, 1], loopNormals(outer));
    for (let i = 0; i < inner.length; i++) {
      const u = inner[i], v = inner[(i+1) % inner.length];
      s.triangle([0, 0, height], [...u, height], [...v, height], UP);
      s.triangle([0, 0, 0], [...v, 0], [...u, 0], DOWN);
    }
    return s.finish();
  }

  function gearMesh(count, module, thickness, bore, tipRadius, lite = false) {
    const s = new Surface(1 << 17);
    const pitch = module*count/2, root = pitch - DEDENDUM*module, edge = module*.11;
    const windows = count < 21 ? 4 : count < 36 ? 5 : count < 54 ? 6 : 7;
    const outerWeb = root*.87;
    const lo = Math.max(root*.38, bore*1.51), hi = root*.77;
    const cutBevel = Math.min(module*.17, (hi-lo)*.07);

    const outline = lite ? toothContour(count, module, tipRadius, 4, 3) : toothContour(count, module, tipRadius);
    const land = offsetLoop(outline, -edge);
    loft(s, [liftLoop(land, 0), liftLoop(outline, edge), liftLoop(outline, thickness-edge), liftLoop(land, thickness)],
      [-1, 0, 1], loopNormals(outline));
    const webEdge = outerWeb*.995;
    for (let i = 0; i < land.length; i++) {
      const a = land[i], b = land[(i+1) % land.length];
      const ta = Math.atan2(a[1], a[0]), tb = Math.atan2(b[1], b[0]);
      s.quad(polar(webEdge, ta, thickness), [a[0], a[1], thickness], [b[0], b[1], thickness], polar(webEdge, tb, thickness), UP);
      s.quad(polar(webEdge, tb, 0), [b[0], b[1], 0], [a[0], a[1], 0], polar(webEdge, ta, 0), DOWN);
    }

    const half = Math.PI/windows, STATIONS = lite ? 10 : 20, LANES = lite ? 3 : 6, ARC = lite ? 16 : 44, BORE = lite ? 32 : 96;
    const station = i => (1 - Math.cos(Math.PI*i/STATIONS)) / 2;
    const boundary = (t, wide) => {
      const d = wide ? cutBevel : 0;
      const rr = (lo-d) + (hi-lo+2*d)*t;
      const ww = (half*.68 + d/Math.max(rr, .05)) * Math.pow(Math.max(0, Math.sin(t*Math.PI)), .53) * (.86+.14*t);
      return [rr, ww];
    };
    for (const top of [false, true]) {
      const z = top ? thickness : 0;
      ringFace(s, bore, (lo-cutBevel)*1.003, z, windows*ARC, top);
      ringFace(s, (hi+cutBevel)*.997, outerWeb, z, windows*ARC, top);
      for (let j = 0; j < windows; j++) {
        const mid = (j+.5)*TAU/windows;
        for (let i = 0; i < STATIONS; i++) {
          const [r0, w0] = boundary(station(i), true), [r1, w1] = boundary(station(i+1), true);
          for (const side of [-1, 1]) {
            for (let k = 0; k < LANES; k++) {
              const at = (r, w, l) => polar(r, mid + side*(w + (half-w)*l/LANES), z);
              const a = at(r0, w0, k), b = at(r1, w1, k), c = at(r1, w1, k+1), d = at(r0, w0, k+1);
              if ((side === 1) === top) s.quad(a, b, c, d, top ? UP : DOWN);
              else s.quad(d, c, b, a, top ? UP : DOWN);
            }
          }
        }
      }
    }
    for (let j = 0; j < windows; j++) {
      const mid = (j+.5)*TAU/windows, stations = [];
      for (let i = 0; i <= STATIONS; i++) stations.push([station(i), -1]);
      for (let i = STATIONS-1; i > 0; i--) stations.push([station(i), 1]);
      const loop = wide => stations.map(([t, side]) => {
        const [r, w] = boundary(t, wide);
        return [r*Math.cos(mid + side*w), r*Math.sin(mid + side*w)];
      });
      const wall = loop(false), flare = loop(true);
      loft(s, [liftLoop(flare, 0), liftLoop(wall, cutBevel), liftLoop(wall, thickness-cutBevel), liftLoop(flare, thickness)],
        [-1, 0, 1], loopNormals(wall, .5), true);
    }
    for (let i = 0; i < BORE; i++) {
      const a = TAU*i/BORE, b = TAU*(i+1)/BORE;
      const na = [-Math.cos(a), -Math.sin(a), 0], nb = [-Math.cos(b), -Math.sin(b), 0];
      s.smoothQuad(polar(bore, b, 0), polar(bore, a, 0), polar(bore, a, thickness), polar(bore, b, thickness), nb, na, na, nb);
    }
    return s.finish();
  }

  function socketHead(radius, height, tess = 48) {
    const s = new Surface(), bore = .46*radius, depth = -Math.min(height*.65, radius*.22);
    const hx = a => bore*Math.cos(Math.PI/6) / Math.cos((((a+Math.PI/6) % (Math.PI/3)) + Math.PI/3) % (Math.PI/3) - Math.PI/6);
    for (let i = 0; i < tess; i++) {
      const a = TAU*i/tess, b = TAU*(i+1)/tess, ri = hx(a), rj = hx(b);
      const ua = [Math.cos(a), Math.sin(a), 0], ub = [Math.cos(b), Math.sin(b), 0];
      const ca = unit([Math.cos(a), Math.sin(a), .38]), cb = unit([Math.cos(b), Math.sin(b), .38]);
      s.quad(polar(ri, a, height), polar(radius*.88, a, height), polar(radius*.88, b, height), polar(rj, b, height), UP);
      s.smoothQuad(polar(radius, a, height*.68), polar(radius, b, height*.68), polar(radius*.88, b, height), polar(radius*.88, a, height), ca, cb, cb, ca);
      s.smoothQuad(polar(radius, a, 0), polar(radius, b, 0), polar(radius, b, height*.68), polar(radius, a, height*.68), ua, ub, ub, ua);
      s.quad(polar(rj, b, height+depth), polar(ri, a, height+depth), polar(ri, a, height), polar(rj, b, height));
      s.triangle([0, 0, height+depth], polar(ri, a, height+depth), polar(rj, b, height+depth), UP);
    }
    return s.finish();
  }

  // ───────────────────────────── engraved lettering ─────────────────────────────
  const GLYPHS = {
    F: [[0,0, 0,6, 4,6], [0,3, 3,3]],
    B: [[0,0, 0,6, 3,6, 4,5, 4,4, 3,3, 0,3], [3,3, 4,2, 4,1, 3,0, 0,0]],
    T: [[0,6, 4,6], [2,6, 2,0]],
    '/': [[0,0, 3,6]],
    0: [[0,1, 0,5, 1,6, 3,6, 4,5, 4,1, 3,0, 1,0, 0,1]],
    1: [[1,5, 3,6, 3,0], [1,0, 4,0]],
    2: [[0,5, 1,6, 3,6, 4,5, 4,4, 0,0, 4,0]],
    3: [[0,5, 1,6, 3,6, 4,5, 4,4, 3,3, 1.5,3], [3,3, 4,2, 4,1, 3,0, 1,0, 0,1]],
    4: [[3,0, 3,6, 0,2, 4,2]],
    5: [[4,6, 0,6, 0,3.5, 3,3.5, 4,2.5, 4,1, 3,0, 1,0, 0,1]],
    6: [[4,5, 3,6, 1,6, 0,5, 0,1, 1,0, 3,0, 4,1, 4,2.5, 3,3.5, 1,3.5, 0,2.5]],
    7: [[0,6, 4,6, 1.5,0]],
    8: [[1,3, 0,4, 0,5, 1,6, 3,6, 4,5, 4,4, 3,3, 1,3, 0,2, 0,1, 1,0, 3,0, 4,1, 4,2, 3,3]],
    9: [[0,1, 1,0, 3,0, 4,1, 4,5, 3,6, 1,6, 0,5, 0,3.5, 1,2.5, 3,2.5, 4,3.5]]
  };
  function engrave(s, text, cell, width, place) {
    const advance = 6*cell, total = text.length*advance - 2*cell;
    [...text].forEach((ch, index) => {
      const ox = -total/2 + index*advance, oy = -3*cell;
      for (const line of GLYPHS[ch] || []) {
        for (let k = 0; k + 3 < line.length; k += 2) {
          const x0 = ox + line[k]*cell, y0 = oy + line[k+1]*cell, x1 = ox + line[k+2]*cell, y1 = oy + line[k+3]*cell;
          const length = Math.hypot(x1-x0, y1-y0) || 1;
          const ux = (x1-x0)/length*width/2, uy = (y1-y0)/length*width/2;
          s.quad(place(x0-ux+uy, y0-uy-ux), place(x1+ux+uy, y1+uy-ux), place(x1+ux-uy, y1+uy+ux), place(x0-ux-uy, y0-uy+ux), UP);
        }
      }
    });
  }

  // ───────────────────────────── finishes and scene ─────────────────────────────
  const finish = {
    brass:  {rgb: [.95, .70, .33], metal: 1, rough: .25, lathe: 1, f0: .04},
    nickel: {rgb: [.75, .785, .80], metal: 1, rough: .22, lathe: 1, f0: .04},
    dark:   {rgb: [.075, .10, .105], metal: 0, rough: .26, lathe: 0, f0: .05},
    edge:   {rgb: [.46, .56, .56], metal: 1, rough: .27, lathe: 0, f0: .04},
    steel:  {rgb: [.76, .79, .80], metal: 1, rough: .17, lathe: 1, f0: .04},
    black:  {rgb: [.055, .07, .075], metal: 0, rough: .40, lathe: 0, f0: .05},
    satin:  {rgb: [.52, .58, .58], metal: 1, rough: .31, lathe: 1, f0: .04},
    bronzeGroove: {rgb: [.56, .37, .17], metal: 1, rough: .33, lathe: 1, f0: .04},
    inlay:  {rgb: [.88, .72, .42], metal: 1, rough: .33, lathe: 0, f0: .04},
    enamel: {rgb: [.07, .44, .38], metal: 0, rough: .20, lathe: 0, f0: .06},
    ink:    {rgb: [.035, .04, .045], metal: 0, rough: .5, lathe: 0, f0: .04},
    foot:   {rgb: [.035, .04, .045], metal: 0, rough: .7, lathe: 0, f0: .04},
    floor:  {rgb: [.5, .5, .5], metal: 0, rough: .8, lathe: 0, f0: .04}
  };
  const PLATE_TOP = .125;
  const WHEEL_BASE = .382;
  const WHEEL_TOP = .722;
  const LIFT = {a: 1.06, b: 1.30};

  function makeScene(na, nb, lite = false) {
    const module = MODULE, pair = gearPair(na, nb, module), {ra, rb} = pair;
    const turn = lite ? 26 : 72, corner = lite ? 5 : 12, hex = lite ? 24 : 48;
    const thick = WHEEL_TOP - WHEEL_BASE, baseW = 2*(ra+rb+module)+.72, baseD = 2*(Math.max(ra, rb)+module)+.72;
    const nodes = [], meshes = [];
    const mesh = data => { meshes.push(data); return data; };
    const add = (name, geometry, mat, x, y, z, shaft = 'fixed', heightShift = 0, offset = 0, extra = null) => {
      const node = {name, geometry, mat: finish[mat], x, y, z, shaft, heightShift, offset, kind: 'part', mirrored: true};
      nodes.push(extra ? Object.assign(node, extra) : node);
      return node;
    };
    const grounded = {mirrored: false};
    add('Anodized instrument bed', mesh(roundedPlate(baseW, baseD, .22, .27, .045, corner)), 'dark', 0, 0, -.095, 'fixed', 0, 0, {kind: 'bed', mirrored: false});
    add('Machined bevel strip', mesh(roundedPlate(baseW-.027, baseD-.027, .044, .25, .011, corner)), 'edge', 0, 0, -.134, 'fixed', 0, 0, grounded);
    add('Lower casting', mesh(roundedPlate(baseW-.07, baseD-.07, .10, .24, .024, corner)), 'black', 0, 0, -.23, 'fixed', 0, 0, grounded);
    const screw = mesh(socketHead(.058, .027, hex));
    const foot = mesh(ringMesh(.125, .015, .049, .009, lite ? 16 : 36));
    for (const x of [-baseW/2+.24, baseW/2-.24]) {
      for (const y of [-baseD/2+.24, baseD/2-.24]) {
        add('Recessed mounting fastener', screw, 'steel', x, y, .126, 'fixed', 0, .35, grounded);
        add('Isolation foot', foot, 'foot', x, y, -.276, 'fixed', 0, 0, grounded);
      }
    }

    const bedIndex = new Surface();
    const stripStart = -baseW/2+.38, stripEnd = baseW/2-.38;
    const ixCount = Math.ceil((stripEnd-stripStart)/.13);
    const sy = -baseD/2+.105;
    for (let i = 0; i <= ixCount; i++) {
      const x = stripStart + i*(stripEnd-stripStart)/ixCount;
      const tall = i % 5 === 0 ? .084 : .042;
      bedIndex.quad([x-.004, sy, .001], [x+.004, sy, .001], [x+.004, sy+tall, .001], [x-.004, sy+tall, .001], UP);
    }
    add('Front-edge reference indices', mesh(bedIndex.finish()), 'satin', 0, 0, .127, 'fixed', 0, 0, grounded);
    const tagW = .89, tagD = .206, tagX = -baseW/2+.86, tagY = -baseD/2+.335;
    add('Instrument identification plate', mesh(roundedPlate(tagW, tagD, .014, .032, .004)), 'inlay', tagX, tagY, .127, 'fixed', 0, 0, grounded);
    const maker = new Surface();
    engrave(maker, 'FB/01', .0165, .011, (x, y) => [x, y, 0]);
    add('Maker index FB / 01', mesh(maker.finish()), 'ink', tagX, tagY, .142, 'fixed', 0, 0, grounded);

    const dim = {w: baseW, d: baseD, plateTop: PLATE_TOP, ra, rb, ca: -rb, cb: ra, module, thick, pair, hub: {}};
    for (const [side, n, r, x, mat, tip] of [['a', na, ra, -rb, 'brass', pair.tipA], ['b', nb, rb, ra, 'nickel', pair.tipB]]) {
      const root = r - module*DEDENDUM;
      const shaftRadius = Math.min(.17, root*.20);
      const bore = shaftRadius*1.045;
      const hubRadius = Math.min(root*.35, .38);
      const lift = LIFT[side];
      dim.hub[side] = {hubRadius, shaftRadius, root, tip};
      add(side+' toothed wheel', mesh(gearMesh(n, module, thick, bore, tip, lite)), mat, x, 0, WHEEL_BASE, side, lift, 0, {teeth: [root, tip]});
      add(side+' bearing housing', mesh(ringMesh(hubRadius*1.24, bore*1.01, .13, .026, turn)), 'black', x, 0, .13, 'fixed', .10);
      add(side+' bearing race', mesh(ringMesh(hubRadius*.99, bore*1.09, .074, .014, turn)), 'steel', x, 0, .26, 'fixed', .34);
      add(side+' bearing seal', mesh(ringMesh(hubRadius*.90, bore*1.13, .013, .003, turn)), 'enamel', x, 0, .331, 'fixed', .34);
      add(side+' spacer', mesh(ringMesh(hubRadius*.78, bore, .037, .007, turn)), 'edge', x, 0, .344, side, .66);
      add(side+' wheel boss', mesh(ringMesh(hubRadius, bore, .082, .018, turn)), mat, x, 0, .721, side, lift);
      add(side+' retaining washer', mesh(ringMesh(hubRadius*.79, shaftRadius*.64, .029, .007, turn)), 'black', x, 0, .81, side, 1.72);
      add(side+' shaft', mesh(revolved([[0, 0], [shaftRadius*.84, 0], [shaftRadius, .025], [shaftRadius, .635], [shaftRadius*.93, .656], [0, .656]], lite ? 24 : 64)), 'steel', x, 0, .147, side, 0);
      add(side+' socket cap', mesh(socketHead(hubRadius*.52, .063, hex)), 'steel', x, 0, .837, side, 2.02);

      const etch = new Surface();
      for (const rho of [.818, .850]) ringFace(etch, root*rho-.0037, root*rho+.0037, .001, lite ? 48 : 144, true);
      add(side+' paired lathe lines', mesh(etch.finish()), side === 'a' ? 'bronzeGroove' : 'satin', x, 0, .723, side, lift);
      const hubLine = new Surface();
      ringFace(hubLine, hubRadius*.842, hubRadius*.867, 0, lite ? 32 : 80, true);
      add(side+' boss index ring', mesh(hubLine.finish()), side === 'a' ? 'bronzeGroove' : 'satin', x, 0, .804, side, lift);
      const witness = mesh(ringMesh(Math.max(.028, module*.43), 0, .012, .003, lite ? 14 : 26));
      add(side+' timing witness', witness, side === 'a' ? 'enamel' : 'inlay', x, 0, .722, side, lift, 0, {localX: root*.88, localY: 0});
      const scaleR = root*.91;
      const ticks = new Surface();
      for (let j = 0; j < 12; j++) {
        const t = TAU*j/12, dt = .004, rin = scaleR - (j % 3 === 0 ? .059 : .032);
        ticks.quad(polar(rin, t-dt, .002), polar(scaleR, t-dt, .002), polar(scaleR, t+dt, .002), polar(rin, t+dt, .002), UP);
      }
      add(side+' peripheral index', mesh(ticks.finish()), 'edge', x, 0, .724, side, lift);

      const windows = n < 21 ? 4 : n < 36 ? 5 : n < 54 ? 6 : 7;
      const lo = Math.max(root*.38, bore*1.51), hi = root*.77;
      const spoke = Math.floor(windows/2)*TAU/windows, middle = (lo+hi)/2;
      const spokeWidth = .736*(Math.PI/windows)*middle;
      const label = n + 'T';
      const cell = Math.min(.0165, spokeWidth*.78/(label.length*6-2), (hi-lo)*.5/6);
      const count = new Surface();
      const cs = Math.cos(spoke), sn = Math.sin(spoke);
      engrave(count, label, cell, cell*.95, (tx, ty) => {
        const radial = middle + ty;
        return [radial*cs + tx*sn, radial*sn - tx*cs, .0015];
      });
      add(side+' engraved tooth count', mesh(count.finish()), 'ink', x, 0, WHEEL_TOP, side, lift);
    }
    const floor = new Surface(), extent = 60;
    floor.quad([-extent, -extent, 0], [extent, -extent, 0], [extent, extent, 0], [-extent, extent, 0], UP);
    add('Studio floor', mesh(floor.finish()), 'floor', 0, 0, -.278, 'fixed', 0, 0, {kind: 'floor', mirrored: false});
    return {nodes, meshes, dim, na, nb};
  }

  function modelFor(node, angle, pair, explosion, lean) {
    const theta = shaftAngle(node.shaft, angle, pair, lean);
    const x = node.localX || 0, y = node.localY || 0;
    return transform(
      node.x + x*Math.cos(theta) - y*Math.sin(theta),
      node.y + x*Math.sin(theta) + y*Math.cos(theta),
      node.z + node.heightShift*explosion,
      theta + (node.offset || 0)
    );
  }

  // ───────────────────────────── camera and lighting rig ─────────────────────────────
  const LENS = Math.tan(radians(25) / 2);
  const KEY_DIR = unit([-.16, .76, .64]);
  function cameras(scene, view, width, height) {
    const d = scene.dim, aspect = width / Math.max(1, height), ex = view.explosion;
    const centre = [0, 0, .21 + ex*.62];
    const sy = Math.sin(view.yaw), cy = Math.cos(view.yaw), se = Math.sin(view.elev), ce = Math.cos(view.elev);
    const backwards = [ce*sy, -ce*cy, se], right = [cy, sy, 0], up = cross(backwards, right);
    const tanY = LENS, tanX = LENS*aspect;
    const solids = [];
    for (const x of [-d.w/2, d.w/2]) for (const y of [-d.d/2, d.d/2]) for (const z of [-.278, .142]) solids.push([[x, y, z], 0]);
    for (const [cx, r, lift] of [[d.ca, d.ra, LIFT.a], [d.cb, d.rb, LIFT.b]]) {
      solids.push([[cx, 0, WHEEL_TOP + lift*ex], r + d.module], [[cx, 0, .90 + 2.02*ex], Math.min(r*.27, .30)]);
    }
    const tilt = Math.hypot(up[0], up[1]), lean = Math.hypot(backwards[0], backwards[1]);
    let fit = 12, panX = 0, panY = 0;
    for (let pass = 0; pass < 6; pass++) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [p, r] of solids) {
        const offset = sub(p, centre);
        const depth = Math.max(.2, fit - dot(offset, backwards) - r*lean);
        const x = dot(offset, right) - panX, y = dot(offset, up) - panY;
        x0 = Math.min(x0, (x - r)/depth);
        x1 = Math.max(x1, (x + r)/depth);
        y0 = Math.min(y0, (y - r*tilt)/depth);
        y1 = Math.max(y1, (y + r*tilt)/depth);
      }
      panX += (x0 + x1)/2*fit;
      panY += (y0 + y1)/2*fit;
      fit *= Math.max((x1 - x0)/(2*tanX*.90), (y1 - y0)/(2*tanY*.79));
    }
    const pitchPoint = [d.ra - d.rb, 0, WHEEL_TOP];
    // User pan: a world-space shift of the look-at point, kept while orbiting and zooming.
    const shift = [view.offX || 0, view.offY || 0, view.offZ || 0];
    const target = centre.map((c, i) => lerp(c + right[i]*panX + up[i]*panY, pitchPoint[i], view.focus) + shift[i]);
    const fitMesh = 5.6*d.module/Math.min(tanY, tanX);
    const distance = Math.exp(lerp(Math.log(fit), Math.log(fitMesh), view.focus)) / view.zoom;
    const eye = target.map((n, i) => n + distance*backwards[i]);
    const vp = multiply(perspective(tanY, aspect, Math.max(.04, distance*.05), distance + 110), viewMatrix(eye, target));
    const span = Math.max(d.w, d.d, 2.5), reach = span*3.5 + 5, bound = span*.76 + 1.05;
    const lightEye = centre.map((n, i) => n + reach*KEY_DIR[i]);
    const light = multiply(ortho(-bound, bound, -bound, bound, reach - bound*1.8, reach + bound*1.8), viewMatrix(lightEye, centre));
    return {vp, light, lightDir: KEY_DIR, eye, target, backwards, right, up, tanX, tanY, aspect, width, height, distance, span};
  }

  const LOOKS = {
    atelier: {
      bgCore: [.040, .060, .064], bgEdge: [.0045, .0080, .0095],
      ambTop: [.060, .076, .086], ambHorizon: [.040, .048, .052], ambGround: [.190, .190, .176],
      boxKey: [6.2, 5.4, 4.3], boxTop: [1.7, 1.86, 2.02], boxRim: [2.3, 3.0, 3.7], boxFill: [.56, .50, .42],
      floorPool: [.115, .118, .112], floorShadow: .6, grid: [0, 0, 0],
      exposure: 1.18, bloom: .11, threshold: 1.15, vignette: .44, grain: .014
    },
    daylight: {
      bgCore: [2.05, 2.25, 1.92], bgEdge: [.62, .78, .74],
      ambTop: [.47, .51, .55], ambHorizon: [.37, .41, .41], ambGround: [.34, .34, .32],
      boxKey: [3.6, 3.5, 3.2], boxTop: [1.65, 1.7, 1.75], boxRim: [1.3, 1.5, 1.7], boxFill: [1.0, 1.0, .95],
      floorPool: [0, 0, 0], floorShadow: .46, grid: [0, 0, 0],
      exposure: 1.0, bloom: .03, threshold: 3.2, vignette: .12, grain: .007
    },
    xray: {
      bgCore: [.011, .032, .058], bgEdge: [.0018, .0055, .012],
      ambTop: [0, 0, 0], ambHorizon: [0, 0, 0], ambGround: [0, 0, 0],
      boxKey: [0, 0, 0], boxTop: [0, 0, 0], boxRim: [0, 0, 0], boxFill: [0, 0, 0],
      floorPool: [0, 0, 0], floorShadow: 0, grid: [.085, .36, .62],
      exposure: 1.05, bloom: .2, threshold: .32, vignette: .36, grain: .012
    }
  };
  function blendLook(a, b, t) {
    const out = {};
    for (const key of Object.keys(a)) {
      out[key] = Array.isArray(a[key]) ? a[key].map((x, i) => lerp(x, b[key][i], t)) : lerp(a[key], b[key], t);
    }
    return out;
  }
  const lookFor = state => state.look === 'xray' ? LOOKS.xray : blendLook(LOOKS.atelier, LOOKS.daylight, state.light);
  const XRAY_TINT = {a: [1.0, .60, .20], b: [.34, .78, 1.0], fixed: [.20, .40, .62]};

  // ───────────────────────────── shaders (WebGL 2) ─────────────────────────────
  const FINISH = `
uniform float uExposure;
uniform float uVignette;
uniform float uGrain;
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*0.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec3 filmic(vec3 x){
  const mat3 toAces=mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
  const mat3 fromAces=mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
  x=toAces*x;
  vec3 a=x*(x+0.0245786)-0.000090537;
  vec3 b=x*(0.983729*x+0.4329510)+0.238081;
  return clamp(fromAces*(a/b),0.0,1.0);
}
vec3 encode(vec3 c){
  return mix(c*12.92,1.055*pow(max(c,vec3(0.0)),vec3(1.0/2.4))-0.055,step(vec3(0.0031308),c));
}
vec3 finish(vec3 c,vec2 uv){
  vec2 q=(uv-0.5)*vec2(1.0,0.92);
  c*=uExposure*(1.0-uVignette*smoothstep(0.28,1.0,length(q)*1.45));
  c=encode(filmic(c));
  return c+(hash(gl_FragCoord.xy)-0.5)*uGrain;
}`;
  const BACKDROP = `
uniform vec3 uBgCore;
uniform vec3 uBgEdge;
vec3 backdrop(vec2 st){
  vec2 q=(st-vec2(0.47,0.55))*vec2(1.0,1.2);
  return mix(uBgCore,uBgEdge,smoothstep(0.0,0.84,length(q)));
}`;
  const LIT_VS = `#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
uniform mat4 uModel;
uniform mat4 uVP;
uniform mat4 uLight;
out vec3 vLocal;
out vec3 vWorld;
out vec3 vNormal;
out vec4 vShadow;
void main(){
  vec4 world=uModel*vec4(aPosition,1.0);
  vLocal=aPosition;
  vWorld=world.xyz;
  vNormal=mat3(uModel)*aNormal;
  vShadow=uLight*world;
  gl_Position=uVP*world;
}`;
  const LIT_FS = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
in vec3 vLocal;
in vec3 vWorld;
in vec3 vNormal;
in vec4 vShadow;
out vec4 outColor;
uniform mat4 uModel;
uniform vec3 uColor;
uniform vec4 uMaterial;
uniform int uKind;
uniform int uPass;
uniform float uXray;
uniform vec3 uTint;
uniform vec3 uGlow;
uniform vec3 uEye;
uniform vec3 uKey;
uniform vec2 uViewport;
uniform vec2 uBase;
uniform vec4 uGearA;
uniform vec4 uGearB;
uniform vec3 uTeeth;
uniform float uMirrorZ;
uniform float uHdr;
uniform float uSqueeze;
uniform float uShadowTexel;
uniform float uPool;
uniform sampler2DShadow uShadow;
uniform sampler2D uMirror;
uniform vec3 uAmbTop;
uniform vec3 uAmbHorizon;
uniform vec3 uAmbGround;
uniform vec3 uBoxKey;
uniform vec3 uBoxTop;
uniform vec3 uBoxRim;
uniform vec3 uBoxFill;
uniform vec3 uFloorPool;
uniform float uFloorShadow;
uniform vec3 uGrid;
${FINISH}
${BACKDROP}
const vec3 TOP_DIR=normalize(vec3(0.171,0.470,0.866));
const vec3 CEILING_DIR=normalize(vec3(0.03,0.12,1.0));
const vec3 FRONT_DIR=normalize(vec3(-0.171,-0.470,0.866));
const vec3 RIM_DIR=normalize(vec3(0.86,0.42,0.36));
const vec3 FILL_DIR=normalize(vec3(0.30,-0.88,0.42));
const vec3 STRIP_DIR=normalize(vec3(-0.80,-0.42,0.46));

float softbox(vec3 d,vec3 c,vec2 size,float blur){
  float facing=dot(d,c);
  vec3 ux=normalize(cross(vec3(0.0,0.0,1.0),c));
  vec3 uy=cross(c,ux);
  vec3 p=d/max(facing,0.02);
  vec2 q=abs(vec2(dot(p,ux),dot(p,uy)));
  vec2 e=1.0-smoothstep(size-blur,size+blur,q);
  return e.x*e.y*smoothstep(0.0,0.10,facing);
}
vec3 skylight(vec3 d){
  vec3 above=mix(uAmbHorizon,uAmbTop,pow(clamp(d.z,0.0,1.0),0.6));
  vec3 below=mix(uAmbHorizon,uAmbGround,pow(clamp(-d.z,0.0,1.0),0.45));
  return d.z>=0.0?above:below;
}
void studio(vec3 d,float blur,out vec3 base,out vec3 key){
  base=skylight(d);
  base+=uBoxTop*1.6*softbox(d,TOP_DIR,vec2(0.20,0.30),blur);
  base+=uBoxTop*0.28*softbox(d,CEILING_DIR,vec2(1.05,0.80),blur+0.06);
  base+=uBoxTop*1.1*softbox(d,FRONT_DIR,vec2(0.20,0.30),blur);
  base+=uBoxRim*softbox(d,RIM_DIR,vec2(0.13,0.60),blur);
  base+=uBoxFill*softbox(d,FILL_DIR,vec2(0.55,0.36),blur);
  base+=uBoxTop*1.5*softbox(d,STRIP_DIR,vec2(0.035,0.75),blur);
  key=uBoxKey*softbox(d,uKey,vec2(0.34,0.26),blur);
}
vec3 irradiance(vec3 n){
  vec3 sky=mix(uAmbGround,uAmbTop,n.z*0.5+0.5)*0.9+uAmbHorizon*0.3;
  sky+=uBoxTop*0.36*max(dot(n,CEILING_DIR),0.0);
  sky+=uBoxFill*0.25*max(dot(n,FILL_DIR),0.0);
  sky+=uBoxRim*0.10*max(dot(n,RIM_DIR),0.0);
  return sky;
}
float visibility(vec3 n){
  vec3 uv=vShadow.xyz/vShadow.w*0.5+0.5;
  if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0||uv.z>1.0) return 1.0;
  float bias=0.00035+0.0011*(1.0-max(dot(n,uKey),0.0));
  float turn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))*6.2831853;
  float lit=0.0;
  for(int i=0;i<16;i++){
    float reach=sqrt((float(i)+0.5)/16.0)*uShadowTexel*3.4;
    float angle=float(i)*2.39996323+turn;
    lit+=texture(uShadow,vec3(uv.xy+reach*vec2(cos(angle),sin(angle)),uv.z-bias));
  }
  return lit/16.0;
}
float discShade(vec3 p,vec4 g){
  float h=g.w-p.z;
  vec2 o=p.xy-g.xy;
  float a2=dot(o,o),r2=g.z*g.z,h2=h*h;
  float z=a2+h2+r2;
  float f=0.5*(1.0-(a2+h2-r2)/sqrt(max(z*z-4.0*r2*a2,1e-8)));
  return f*step(0.004,h);
}
void emit(vec3 rgb,vec2 st){
  rgb=clamp(rgb,vec3(0.0),vec3(32.0));
  if(uHdr<0.5) rgb=finish(rgb,st);
  else if(uSqueeze>0.5) rgb/=1.0+max(rgb.r,max(rgb.g,rgb.b));
  outColor=vec4(rgb,1.0);
}
void main(){
  if(uPass==1&&vWorld.z<uMirrorZ) discard;
  vec2 st=gl_FragCoord.xy/uViewport;
  vec3 n=normalize(vNormal);
  vec3 v=normalize(uEye-vWorld);

  if(uXray>0.5){
    if(uKind==1){
      vec2 g=vWorld.xy/0.475;
      vec2 w=max(fwidth(g),vec2(1e-4));
      vec2 fine=abs(fract(g-0.5)-0.5)/w;
      vec2 bold=abs(fract(g/5.0-0.5)-0.5)/(w/5.0);
      float line=(1.0-min(min(fine.x,fine.y),1.0))*0.24*(1.0-smoothstep(0.12,0.45,max(w.x,w.y)));
      line+=(1.0-min(min(bold.x,bold.y),1.0))*0.5*(1.0-smoothstep(0.6,2.2,max(w.x,w.y)));
      float fade=exp(-dot(vWorld.xy,vWorld.xy)/(uPool*uPool*2.4));
      emit(backdrop(st)+uGrid*line*fade,st);
      return;
    }
    float facing=1.0-abs(dot(n,v));
    emit(uTint*(0.026+0.60*pow(facing,2.2)+0.55*pow(facing,10.0)),st);
    return;
  }

  float vis=visibility(n);
  if(uKind==1){
    vec2 delta=abs(vWorld.xy)-uBase;
    float edge=length(max(delta,vec2(0.0)));
    float contact=0.5*exp(-edge*edge/0.05);
    float pool=exp(-dot(vWorld.xy,vWorld.xy)/(uPool*uPool));
    vec3 col=backdrop(st)*(1.0-uFloorShadow*(1.0-vis))*(1.0-contact);
    col+=uFloorPool*pool*(0.18+0.82*vis)*(1.0-contact);
    emit(col,st);
    return;
  }

  float metal=uMaterial.x,rough=uMaterial.y,lathe=uMaterial.z;
  vec3 base=pow(uColor,vec3(2.2));
  vec3 f0=mix(vec3(uMaterial.w),base,metal);
  float ndv=clamp(dot(n,v),0.0,1.0);
  float ndl=max(dot(n,uKey),0.0);
  float radius=length(vLocal.xy);
  float blur=0.014+0.85*rough*rough;

  float shade=clamp(discShade(vWorld,uGearA)+discShade(vWorld,uGearB),0.0,1.0);
  float ao=1.0-0.84*shade*max(n.z,0.3);
  if(uTeeth.z>0.5){
    float band=smoothstep(uTeeth.x*0.93,uTeeth.x,radius);
    float open=smoothstep(uTeeth.x,uTeeth.y,radius);
    ao*=mix(1.0,mix(0.42,1.0,open),(1.0-abs(n.z))*band);
  }

  vec3 specBase,specKey;
  if(lathe>0.5&&abs(n.z)>0.94){
    vec3 radial=normalize(mat3(uModel)*vec3(vLocal.xy,0.0)+vec3(1e-6,0.0,0.0));
    float marks=(sin(radius*290.0)+0.45*sin(radius*533.0+1.3))*(1.0-smoothstep(0.004,0.012,fwidth(radius)));
    specBase=vec3(0.0);
    specKey=vec3(0.0);
    float total=0.0;
    for(int i=-4;i<=4;i++){
      float t=float(i)/4.0;
      vec3 bent=normalize(n+radial*(t*0.33+marks*0.012));
      vec3 b,k;
      studio(reflect(-v,bent),blur*0.55,b,k);
      float w=exp(-2.4*t*t);
      specBase+=b*w;
      specKey+=k*w;
      total+=w;
    }
    specBase*=(1.0+marks*0.05)/total;
    specKey*=(1.0+marks*0.05)/total;
  }else{
    studio(reflect(-v,n),blur,specBase,specKey);
  }
  specBase*=mix(0.25,1.0,ao);
  specKey*=mix(0.12,1.0,vis)*mix(0.4,1.0,ao);

  if(uKind==2&&uPass==0&&uHdr>0.5&&n.z>0.99){
    vec4 m=texture(uMirror,st);
    specBase=m.rgb+(1.0-m.a)*specBase;
    specKey*=1.0-m.a;
  }

  vec3 fres=f0+(max(vec3(1.0-rough),f0)-f0)*pow(1.0-ndv,5.0);
  vec3 rgb=base*(1.0-metal)*(irradiance(n)*ao+uBoxKey*0.124*ndl*vis);
  rgb+=fres*(specBase+specKey);
  rgb+=uGlow*pow(1.0-ndv,2.0);
  emit(rgb,st);
}`;
  const DEPTH_VS = `#version 300 es
layout(location=0) in vec3 aPosition;
uniform mat4 uModel;
uniform mat4 uLight;
void main(){gl_Position=uLight*uModel*vec4(aPosition,1.0);}`;
  const DEPTH_FS = `#version 300 es
precision mediump float;
void main(){}`;
  const QUAD_VS = `#version 300 es
out vec2 vUv;
void main(){
  vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  vUv=p;
  gl_Position=vec4(p*2.0-1.0,0.0,1.0);
}`;
  const BACKDROP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform float uHdr;
uniform float uSqueeze;
${FINISH}
${BACKDROP}
void main(){
  vec3 c=backdrop(vUv);
  if(uHdr<0.5) c=finish(c,vUv);
  else if(uSqueeze>0.5) c/=1.0+max(c.r,max(c.g,c.b));
  outColor=vec4(c,1.0);
}`;
  const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uSqueeze;
void main(){
  vec3 sum=vec3(0.0);
  float total=0.0;
  for(int i=0;i<4;i++){
    vec2 o=vec2(float(i&1)*2.0-1.0,float(i>>1)*2.0-1.0);
    vec3 c=texture(uSource,vUv+o*uTexel).rgb;
    if(uSqueeze>0.5) c/=max(1.0-max(c.r,max(c.g,c.b)),0.02);
    float w=1.0/(1.0+max(c.r,max(c.g,c.b)));
    sum+=c*w;
    total+=w;
  }
  vec3 c=sum/total;
  float peak=max(c.r,max(c.g,c.b));
  float knee=uThreshold*0.6;
  float soft=clamp(peak-uThreshold+knee,0.0,2.0*knee);
  soft=soft*soft/(4.0*knee+1e-4);
  outColor=vec4(c*max(soft,peak-uThreshold)/max(peak,1e-4),1.0);
}`;
  const DOWN_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSource;
uniform vec2 uTexel;
void main(){
  vec4 sum=texture(uSource,vUv)*4.0;
  sum+=texture(uSource,vUv+uTexel*vec2(-1.0,-1.0));
  sum+=texture(uSource,vUv+uTexel*vec2(1.0,-1.0));
  sum+=texture(uSource,vUv+uTexel*vec2(-1.0,1.0));
  sum+=texture(uSource,vUv+uTexel*vec2(1.0,1.0));
  outColor=sum/8.0;
}`;
  const UP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSource;
uniform vec2 uTexel;
void main(){
  vec2 h=uTexel*0.5;
  vec4 sum=texture(uSource,vUv+vec2(-2.0*h.x,0.0))+texture(uSource,vUv+vec2(2.0*h.x,0.0));
  sum+=texture(uSource,vUv+vec2(0.0,-2.0*h.y))+texture(uSource,vUv+vec2(0.0,2.0*h.y));
  sum+=(texture(uSource,vUv+vec2(-h.x,h.y))+texture(uSource,vUv+vec2(h.x,h.y)))*2.0;
  sum+=(texture(uSource,vUv+vec2(-h.x,-h.y))+texture(uSource,vUv+vec2(h.x,-h.y)))*2.0;
  outColor=sum/12.0;
}`;
  const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uBloomGain;
uniform float uHdr;
uniform float uSqueeze;
${FINISH}
void main(){
  vec3 c=texture(uScene,vUv).rgb;
  if(uHdr>0.5){
    if(uSqueeze>0.5) c/=max(1.0-max(c.r,max(c.g,c.b)),0.02);
    c+=texture(uBloom,vUv).rgb*uBloomGain;
    c=finish(c,vUv);
  }
  outColor=vec4(c,1.0);
}`;

  function compileProgram(gl, vertex, fragment) {
    const shaders = [];
    const program = gl.createProgram();
    try {
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        shaders.push(shader);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    } catch (err) {
      gl.deleteProgram(program);
      throw err;
    } finally {
      for (const shader of shaders) gl.deleteShader(shader);
    }
    return program;
  }

  // ───────────────────────────── WebGL 2 renderer ─────────────────────────────
  function webRenderer(canvas, gl) {
    const hdrCapable = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const shader = (vertex, fragment) => {
      const handle = compileProgram(gl, vertex, fragment), cache = new Map();
      const at = name => {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(handle, name));
        return cache.get(name);
      };
      const api = {
        handle,
        use() { gl.useProgram(handle); return api; },
        f(name, x) { gl.uniform1f(at(name), x); return api; },
        i(name, x) { gl.uniform1i(at(name), x); return api; },
        v2(name, x, y) { gl.uniform2f(at(name), x, y); return api; },
        v3(name, v) { gl.uniform3fv(at(name), v); return api; },
        v4(name, v) { gl.uniform4fv(at(name), v); return api; },
        m4(name, m) { gl.uniformMatrix4fv(at(name), false, m); return api; }
      };
      return api;
    };
    const lit = shader(LIT_VS, LIT_FS), depth = shader(DEPTH_VS, DEPTH_FS), sweep = shader(QUAD_VS, BACKDROP_FS);
    const bright = shader(QUAD_VS, BRIGHT_FS), down = shader(QUAD_VS, DOWN_FS), up = shader(QUAD_VS, UP_FS);
    const composite = shader(QUAD_VS, COMPOSITE_FS);
    const programs = [lit, depth, sweep, bright, down, up, composite];
    const screen = gl.createVertexArray();

    const texture = (width, height, format, levels = 1, filter = gl.LINEAR) => {
      const handle = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, handle);
      gl.texStorage2D(gl.TEXTURE_2D, levels, format, width, height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return handle;
    };
    const complete = () => gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

    const SHADOW = 2048;
    const shadowMap = texture(SHADOW, SHADOW, gl.DEPTH_COMPONENT24);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const shadowTarget = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (!complete()) throw Error('Shadow target unavailable.');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const blank = texture(1, 1, gl.RGBA8);

    let targets = null, hdr = false;
    function releaseTargets() {
      if (!targets) return;
      for (const item of targets.textures) gl.deleteTexture(item);
      for (const item of targets.buffers) gl.deleteRenderbuffer(item);
      for (const item of targets.frames) gl.deleteFramebuffer(item);
      targets = null;
    }
    function buildTargets(width, height, format, samples, withHdr) {
      const t = {width, height, samples, textures: [], buffers: [], frames: [], bloom: [], mirror: null};
      const frame = () => {
        const handle = gl.createFramebuffer();
        t.frames.push(handle);
        gl.bindFramebuffer(gl.FRAMEBUFFER, handle);
        return handle;
      };
      const storage = (kind, w, h, count) => {
        const handle = gl.createRenderbuffer();
        t.buffers.push(handle);
        gl.bindRenderbuffer(gl.RENDERBUFFER, handle);
        if (count) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, count, kind, w, h);
        else gl.renderbufferStorage(gl.RENDERBUFFER, kind, w, h);
        return handle;
      };
      const colour = (w, h, levels = 1) => {
        const handle = texture(w, h, format, levels);
        t.textures.push(handle);
        return handle;
      };
      let ok = true;
      t.sceneTexture = colour(width, height);
      t.sceneFrame = frame();
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.sceneTexture, 0);
      if (samples) {
        ok = ok && complete();
        t.beautyFrame = frame();
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, storage(format, width, height, samples));
      } else {
        t.beautyFrame = t.sceneFrame;
      }
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, storage(gl.DEPTH_COMPONENT24, width, height, samples));
      ok = ok && complete();
      if (ok && withHdr) {
        let mw = Math.max(2, width >> 1), mh = Math.max(2, height >> 1);
        t.mirror = [];
        for (let level = 0, count = width > 1500 ? 4 : 3; level < count && ok; level++) {
          const mirrorTexture = colour(mw, mh), mirrorFrame = frame();
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mirrorTexture, 0);
          if (level === 0) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, storage(gl.DEPTH_COMPONENT24, mw, mh, 0));
          ok = ok && complete();
          t.mirror.push({texture: mirrorTexture, frame: mirrorFrame, width: mw, height: mh});
          mw = Math.max(2, mw >> 1);
          mh = Math.max(2, mh >> 1);
        }
        let bw = width, bh = height;
        for (let level = 0; level < 6 && ok; level++) {
          bw = Math.max(2, bw >> 1);
          bh = Math.max(2, bh >> 1);
          const bloomTexture = colour(bw, bh), bloomFrame = frame();
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, bloomTexture, 0);
          ok = ok && complete();
          t.bloom.push({texture: bloomTexture, frame: bloomFrame, width: bw, height: bh});
          if (Math.min(bw, bh) <= 8) break;
        }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);
      if (ok) return t;
      targets = t;
      releaseTargets();
      return null;
    }
    function ensureTargets(width, height) {
      if (targets && targets.width === width && targets.height === height) return;
      releaseTargets();
      const formats = hdrCapable ? [[gl.RGBA16F, true], [gl.RGBA8, false]] : [[gl.RGBA8, false]];
      for (const [format, withHdr] of formats) {
        const supported = Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) || []);
        const best = Math.max(0, ...supported.filter(count => count <= 4));
        for (const samples of best ? [best, 0] : [0]) {
          targets = buildTargets(width, height, format, samples, withHdr);
          if (targets) {
            hdr = withHdr;
            return;
          }
        }
      }
      throw Error('No usable render target.');
    }

    const geometry = new Map();
    let shadowKey = '';
    function clearMeshes() {
      for (const asset of geometry.values()) {
        gl.deleteBuffer(asset.buffer);
        gl.deleteVertexArray(asset.array);
      }
      geometry.clear();
    }
    function load(scene) {
      clearMeshes();
      shadowKey = '';
      for (const mesh of scene.meshes) {
        const array = gl.createVertexArray(), buffer = gl.createBuffer();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
        geometry.set(mesh, {array, buffer, vertices: mesh.length / 6});
      }
      gl.bindVertexArray(null);
    }
    function drawNodes(program, scene, models, wanted, each = null) {
      for (let i = 0; i < scene.nodes.length; i++) {
        const node = scene.nodes[i];
        if (!wanted(node)) continue;
        const asset = geometry.get(node.geometry);
        gl.bindVertexArray(asset.array);
        program.m4('uModel', models[i]);
        if (each) each(node);
        gl.drawArrays(gl.TRIANGLES, 0, asset.vertices);
      }
    }
    function fullScreen() {
      gl.bindVertexArray(screen);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    const finishUniforms = (program, look) => program.f('uExposure', look.exposure).f('uVignette', look.vignette).f('uGrain', look.grain);

    function draw(scene, state, cam, models) {
      if (gl.isContextLost()) return;
      ensureTargets(canvas.width, canvas.height);
      const t = targets, d = scene.dim, look = lookFor(state), xray = state.look === 'xray', ex = state.explosion;
      const squeeze = hdr && !xray;
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, blank);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, shadowMap);

      const key = [scene.na, scene.nb, state.angle.toFixed(5), ex.toFixed(4), state.lash.toFixed(3)].join('|');
      if (!xray && key !== shadowKey) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
        gl.viewport(0, 0, SHADOW, SHADOW);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(2.2, 5);
        depth.use().m4('uLight', cam.light);
        drawNodes(depth, scene, models, node => node.kind !== 'floor');
        gl.disable(gl.POLYGON_OFFSET_FILL);
        shadowKey = key;
      }

      const frameUniforms = (pass, vp, eye, width, height) => {
        lit.use().m4('uVP', vp).m4('uLight', cam.light).v3('uEye', eye).v3('uKey', cam.lightDir)
          .v2('uViewport', width, height).v2('uBase', d.w/2 - .055, d.d/2 - .055)
          .i('uPass', pass).f('uXray', xray ? 1 : 0).f('uHdr', hdr ? 1 : 0).f('uSqueeze', pass === 0 && squeeze ? 1 : 0)
          .f('uMirrorZ', PLATE_TOP).f('uShadowTexel', 1 / SHADOW).f('uPool', cam.span*.62)
          .v4('uGearA', [d.ca, 0, d.ra, WHEEL_BASE + LIFT.a*ex]).v4('uGearB', [d.cb, 0, d.rb, WHEEL_BASE + LIFT.b*ex])
          .i('uShadow', 0).i('uMirror', 1)
          .v3('uBgCore', look.bgCore).v3('uBgEdge', look.bgEdge)
          .v3('uAmbTop', look.ambTop).v3('uAmbHorizon', look.ambHorizon).v3('uAmbGround', look.ambGround)
          .v3('uBoxKey', look.boxKey).v3('uBoxTop', look.boxTop).v3('uBoxRim', look.boxRim).v3('uBoxFill', look.boxFill)
          .v3('uFloorPool', look.floorPool).f('uFloorShadow', look.floorShadow).v3('uGrid', look.grid);
        finishUniforms(lit, look);
      };
      const nodeUniforms = node => {
        const m = node.mat;
        const lifted = node.shaft !== 'fixed' && node.shaft === state.hover;
        lit.v3('uColor', m.rgb).v4('uMaterial', [m.metal, m.rough, m.lathe, m.f0])
          .i('uKind', node.kind === 'floor' ? 1 : node.kind === 'bed' ? 2 : 0)
          .v3('uTeeth', node.teeth ? [node.teeth[0], node.teeth[1], 1] : [0, 0, 0])
          .v3('uTint', XRAY_TINT[node.shaft] || XRAY_TINT.fixed)
          .v3('uGlow', lifted ? [.16, .30, .26] : [0, 0, 0]);
      };

      const chain = t.mirror, reflect = hdr && !xray && chain;
      if (reflect) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, chain[0].frame);
        gl.viewport(0, 0, chain[0].width, chain[0].height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        frameUniforms(1, multiply(cam.vp, mirrorPlane(PLATE_TOP)), [cam.eye[0], cam.eye[1], 2*PLATE_TOP - cam.eye[2]], chain[0].width, chain[0].height);
        drawNodes(lit, scene, models, node => node.mirrored, nodeUniforms);
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        const blurPass = (program, from, to) => {
          gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
          gl.viewport(0, 0, to.width, to.height);
          gl.bindTexture(gl.TEXTURE_2D, from.texture);
          program.v2('uTexel', 1 / from.width, 1 / from.height);
          fullScreen();
        };
        down.use().i('uSource', 0);
        for (let i = 1; i < chain.length; i++) blurPass(down, chain[i-1], chain[i]);
        up.use().i('uSource', 0);
        for (let i = chain.length - 1; i > 1; i--) blurPass(up, chain[i], chain[i-1]);
        gl.bindTexture(gl.TEXTURE_2D, shadowMap);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, t.beautyFrame);
      gl.viewport(0, 0, t.width, t.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      sweep.use().v3('uBgCore', look.bgCore).v3('uBgEdge', look.bgEdge).f('uHdr', hdr ? 1 : 0).f('uSqueeze', squeeze ? 1 : 0);
      finishUniforms(sweep, look);
      fullScreen();
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      frameUniforms(0, cam.vp, cam.eye, t.width, t.height);
      if (reflect) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, chain[1].texture);
        gl.activeTexture(gl.TEXTURE0);
      }
      if (xray) {
        drawNodes(lit, scene, models, node => node.kind === 'floor', nodeUniforms);
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        drawNodes(lit, scene, models, node => node.kind !== 'floor', nodeUniforms);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
      } else {
        drawNodes(lit, scene, models, () => true, nodeUniforms);
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, blank);
      gl.activeTexture(gl.TEXTURE0);

      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      if (t.samples) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.beautyFrame);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.sceneFrame);
        gl.blitFramebuffer(0, 0, t.width, t.height, 0, 0, t.width, t.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      }
      const levels = t.bloom;
      if (hdr && levels.length) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, levels[0].frame);
        gl.viewport(0, 0, levels[0].width, levels[0].height);
        gl.bindTexture(gl.TEXTURE_2D, t.sceneTexture);
        bright.use().i('uSource', 0).v2('uTexel', 1 / t.width, 1 / t.height).f('uThreshold', look.threshold).f('uSqueeze', squeeze ? 1 : 0);
        fullScreen();
        down.use().i('uSource', 0);
        for (let i = 1; i < levels.length; i++) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, levels[i].frame);
          gl.viewport(0, 0, levels[i].width, levels[i].height);
          gl.bindTexture(gl.TEXTURE_2D, levels[i-1].texture);
          down.v2('uTexel', 1 / levels[i-1].width, 1 / levels[i-1].height);
          fullScreen();
        }
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        up.use().i('uSource', 0);
        for (let i = levels.length - 2; i >= 0; i--) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, levels[i].frame);
          gl.viewport(0, 0, levels[i].width, levels[i].height);
          gl.bindTexture(gl.TEXTURE_2D, levels[i+1].texture);
          up.v2('uTexel', 1 / levels[i+1].width, 1 / levels[i+1].height);
          fullScreen();
        }
        gl.disable(gl.BLEND);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, hdr && levels.length ? levels[0].texture : blank);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t.sceneTexture);
      composite.use().i('uScene', 0).i('uBloom', 1).f('uHdr', hdr ? 1 : 0).f('uSqueeze', squeeze ? 1 : 0)
        .f('uBloomGain', look.bloom / Math.max(1, levels.length));
      finishUniforms(composite, look);
      fullScreen();
      gl.bindVertexArray(null);
      gl.depthMask(true);
    }
    function dispose() {
      clearMeshes();
      releaseTargets();
      gl.deleteTexture(shadowMap);
      gl.deleteTexture(blank);
      gl.deleteFramebuffer(shadowTarget);
      gl.deleteVertexArray(screen);
      for (const item of programs) gl.deleteProgram(item.handle);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    return {load, draw, dispose, mode: 'webgl', info: () => ({hdr, samples: targets ? targets.samples : 0})};
  }

  // ───────────────────────────── software fallback (2-D canvas) ─────────────────────────────
  function softwareRenderer(canvas) {
    const ctx = canvas.getContext('2d', {alpha: false});
    if (!ctx) throw Error('A 2D canvas context is required for the software 3D view.');
    const assetCache = new Map();
    function load(scene) {
      assetCache.clear();
      for (const data of scene.meshes) {
        const faces = [];
        for (let i = 0; i < data.length; i += 18) {
          const norm = unit([data[i+3]+data[i+9]+data[i+15], data[i+4]+data[i+10]+data[i+16], data[i+5]+data[i+11]+data[i+17]]);
          faces.push({p: [[data[i], data[i+1], data[i+2]], [data[i+6], data[i+7], data[i+8]], [data[i+12], data[i+13], data[i+14]]], n: norm});
        }
        assetCache.set(data, faces);
      }
    }
    function draw(scene, state, cam, models) {
      const w = canvas.width, h = canvas.height, bright = state.look === 'daylight';
      const bg = ctx.createRadialGradient(w*.47, h*.45, 5, w*.47, h*.45, w*.8);
      bg.addColorStop(0, bright ? '#e8eee5' : '#2a4044');
      bg.addColorStop(1, bright ? '#b2c3c1' : '#0a1517');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const halfway = unit(cam.lightDir.map((value, i) => value + cam.backwards[i]));
      const sx = v => (v[0]+1)*w/2, sy = v => (1-v[1])*h/2;
      const shadow = roundRectContour(scene.dim.w, scene.dim.d, .27, 4).map(([x, y]) => project([x+.09, y-.07, -.278], cam.vp));
      ctx.save();
      ctx.beginPath();
      shadow.forEach((v, i) => { if (i === 0) ctx.moveTo(sx(v), sy(v)); else ctx.lineTo(sx(v), sy(v)); });
      ctx.closePath();
      ctx.shadowColor = bright ? 'rgba(29,50,45,.46)' : 'rgba(0,0,0,.7)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = bright ? '#9eaba3' : '#060d0f';
      ctx.fill();
      ctx.restore();
      const ambient = bright ? .42 : .30;
      ctx.lineWidth = Math.max(.35, w/2600);
      const order = scene.nodes.map((node, i) => ({i, height: models[i][14], depth: project([models[i][12], models[i][13], models[i][14]], cam.vp)[2]}))
        .filter(item => scene.nodes[item.i].kind !== 'floor')
        .sort((a, b) => Math.abs(a.height - b.height) > 1e-4 ? a.height - b.height : b.depth - a.depth);
      for (const {i} of order) {
        const node = scene.nodes[i], m = node.mat, model = models[i];
        const combined = multiply(cam.vp, model);
        const drawn = [];
        for (const face of assetCache.get(node.geometry)) {
          const n = [model[0]*face.n[0] + model[4]*face.n[1], model[1]*face.n[0] + model[5]*face.n[1], face.n[2]];
          const p0 = face.p[0];
          const world = [model[0]*p0[0] + model[4]*p0[1] + model[12], model[1]*p0[0] + model[5]*p0[1] + model[13], p0[2] + model[14]];
          if (dot(n, sub(cam.eye, world)) < 0) continue;
          const coords = face.p.map(p => project(p, combined));
          if (coords.some(c => c[3] <= 0)) continue;
          const lambert = Math.max(0, dot(n, cam.lightDir));
          const spec = Math.pow(Math.max(0, dot(n, halfway)), 22) * (m.metal*.5 + .05);
          const level = ambient + .56*lambert + .16*Math.max(0, n[2]);
          const color = m.rgb.map(value => Math.round(255*Math.min(.99, value*level + spec*(.4 + .6*value))));
          drawn.push({p: coords, z: coords[0][2] + coords[1][2] + coords[2][2], color: `rgb(${color})`});
        }
        drawn.sort((a, b) => b.z - a.z);
        for (const face of drawn) {
          ctx.fillStyle = face.color;
          ctx.strokeStyle = face.color;
          ctx.beginPath();
          ctx.moveTo(sx(face.p[0]), sy(face.p[0]));
          ctx.lineTo(sx(face.p[1]), sy(face.p[1]));
          ctx.lineTo(sx(face.p[2]), sy(face.p[2]));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    return {load, draw, dispose: () => assetCache.clear(), mode: 'software', info: () => ({hdr: false, samples: 0})};
  }

  root.GearRoomEngine = {
    WHEEL_TOP,
    LIFT,
    LOOKS,
    unit,
    project,
    makeScene,
    modelFor,
    cameras,
    webRenderer,
    softwareRenderer
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
