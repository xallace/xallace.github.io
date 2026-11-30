/* Vehicle Dynamics Labs · hub cards with calm, physics-true animated thumbnails. */
(function () {
  'use strict';
  const V = window.VDL;
  const LABS = [
    { id: 'rolling-resistance', no: 1, ready: true, accent: 'emerald', title: 'Rolling Resistance', sec: '§2.1–2.2',
      text: 'Deflect a tyre on the road: contact patch, shifted pressure centre and the rolling-resistance force that follows from it.',
      tries: 'Try: halve the inflation pressure and watch the resistance and the patch length.', draw: drawRolling },
    { id: 'combined-slip', no: 3, ready: true, accent: 'cyan', title: 'Combined Slip', sec: '§2.3',
      text: 'Brake and steer at once: move the operating point on the friction diagram and see how longitudinal and lateral force share the grip.',
      tries: 'Try: hold a slip angle and add brake slip until the side force collapses.', draw: drawSlip },
    { id: 'brake-failure', no: 10, ready: true, accent: 'vermilion', title: 'Brake Failure & Distribution', sec: '§9.4–9.12',
      text: 'Fixed, kinked and load-sensing brake force distribution against the ideal curve. Then one of two brake circuits fails, in five layouts.',
      tries: 'Try: layout 1, front circuit lost. The rear wheels need 0.82 grip for z = 0.29 and lock first.', draw: drawBrake },
    { id: 'speed-bump', no: 12, ready: true, accent: 'ochre', title: 'Speed Bump & Pothole', sec: '§13.4',
      text: 'Drive a three-mass quarter car over one bump or pothole. See wheel lift-off and occupant lift-off as the obstacle length moves the excitation across the natural frequencies.',
      tries: 'Try: the 11 Hz preset. The wheel lifts off, the seat barely moves.', draw: drawBump },
    { id: 'path-following', no: 19, ready: true, accent: 'slate', title: 'Path Following & Crosswind', sec: '§22.4–22.6',
      text: 'An ideal driver holds a preview point on the path through a clothoid and out of a tunnel into side wind. Then the hands let go of the wheel in a bend.',
      tries: 'Try: hands off with zero steering friction, then with 18 N m.', draw: drawPath }
  ];

  const grid = document.getElementById('lab-grid');
  grid.innerHTML = LABS.map((l) => {
    const tag = l.ready ? 'a' : 'div', href = l.ready ? ` href="${l.id}/"` : '';
    return `<${tag} class="lab-card"${href} data-accent="${l.accent}" id="card-${l.id}">
      <canvas aria-hidden="true"></canvas>
      <h2>${l.title}</h2>
      <div class="lab-meta"><span class="chip">LAB ${l.no}</span><span class="chip">${l.sec}</span>${l.ready ? '' : '<span class="chip not-verified">in preparation</span>'}</div>
      <p>${l.text}</p>
      <p class="lab-try">${l.tries}</p>
    </${tag}>`;
  }).join('');

  const phase = Object.fromEntries(LABS.map((l, i) => [l.id, 1.4 + i * 0.9]));
  let hovered = null;
  for (const l of LABS) {
    const card = document.getElementById('card-' + l.id);
    if (!card) continue;
    card.addEventListener('pointerenter', () => { hovered = l.id; });
    card.addEventListener('pointerleave', () => { if (hovered === l.id) hovered = null; });
    card.addEventListener('focusin', () => { hovered = l.id; });
    card.addEventListener('focusout', () => { if (hovered === l.id) hovered = null; });
  }

  const line = (g, pts, col, wd = 2, dash = []) => {
    g.strokeStyle = col; g.lineWidth = wd; g.setLineDash(dash); g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([]);
  };
  const fn = (f, x0, x1, n = 100) => Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n; return [x, f(x)]; });
  const dot = (g, x, y, r, col, ringCol) => {
    if (ringCol) { g.fillStyle = ringCol; g.beginPath(); g.arc(x, y, r * 2.1, 0, 2 * Math.PI); g.fill(); }
    g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill();
  };

  function drawRolling(g, w, h, C, t, hot) {
    const breathe = 0.895 + 0.022 * Math.sin(t * 0.85);
    const cx = w * 0.30, R = h * 0.29, roadY = h * 0.67, cy = roadY - R * breathe;
    const flat = Math.acos(Math.min(0.98, breathe));
    const L = R * Math.sin(flat);

    // Moving road ticks (travel right => road dashes move left)
    line(g, [[10, roadY], [w * 0.61, roadY]], C.dim, 1.4);
    const shift = (t * 24) % 18;
    g.strokeStyle = C.dim; g.lineWidth = 1;
    for (let x = 14 + (18 - shift); x < w * 0.60; x += 18) {
      g.beginPath(); g.moveTo(x, roadY + 1); g.lineTo(x - 5, roadY + 5); g.stroke();
    }

    // Deflected tyre + rotating rim spokes
    g.fillStyle = C.fill; g.strokeStyle = C.ink; g.lineWidth = 1.9;
    g.beginPath(); g.arc(cx, cy, R, Math.PI / 2 + flat, Math.PI / 2 - flat + 2 * Math.PI); g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = C.paper; g.strokeStyle = C.soft; g.lineWidth = 1.2;
    g.beginPath(); g.arc(cx, cy, R * 0.56, 0, 2 * Math.PI); g.fill(); g.stroke();
    const ang = t * 1.1;
    g.strokeStyle = C.dim; g.lineWidth = 1.1;
    for (let k = 0; k < 5; k++) {
      const a = ang + k * (2 * Math.PI / 5);
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * R * 0.14, cy + Math.sin(a) * R * 0.14);
      g.lineTo(cx + Math.cos(a) * R * 0.54, cy + Math.sin(a) * R * 0.54);
      g.stroke();
    }
    dot(g, cx, cy, 3, C.accent);
    line(g, [[cx - L, roadY], [cx + L, roadY]], C.accent, 3);

    // Shifted asymmetric contact-pressure bulb below the road
    const pts = fn((x) => roadY + 3 + 28 * Math.max(0, 1 - Math.pow((x - cx - L * 0.18) / L, 2)) * (1 + 0.28 * (x - cx) / L), cx - L, cx + L, 48);
    g.fillStyle = C.accentSoft; g.beginPath(); g.moveTo(cx - L, roadY);
    pts.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(cx + L, roadY); g.closePath(); g.fill();
    line(g, pts, C.accent, 1.8);
    const xe = cx + L * 0.24;
    V.arrow(g, xe, roadY + 34, xe, roadY + 3, C.accent, 1.5, 6);

    // Right: fR(v) speed curve with cruising operating point
    const gx0 = w * 0.68, gx1 = w - 14, gy0 = h * 0.78, gh = h * 0.54;
    line(g, [[gx0, gy0], [gx1, gy0]], C.dim, 1);
    line(g, [[gx0, gy0], [gx0, gy0 - gh]], C.dim, 1);
    const fCurve = (u) => gy0 - 10 - (0.14 * u + 0.86 * Math.pow(u, 3.2)) * (gh - 14);
    line(g, fn((x) => fCurve((x - gx0) / (gx1 - gx0)), gx0, gx1, 50), C.soft, 1.6);
    const u = 0.15 + 0.72 * (0.5 - 0.5 * Math.cos(t * 0.75));
    const px = gx0 + u * (gx1 - gx0), py = fCurve(u);
    dot(g, px, py, hot ? 4.4 : 3.6, C.accent, C.accentSoft);
  }

  function drawSlip(g, w, h, C, t, hot) {
    const cx = w * 0.5, cy = h * 0.52, rx = Math.min(w * 0.30, 88), ry = h * 0.38;
    line(g, [[cx - rx - 14, cy], [cx + rx + 14, cy]], C.dim, 1);
    line(g, [[cx, cy - ry - 8], [cx, cy + ry + 8]], C.dim, 1);
    // Kamm limit ellipse + soft inner constant-alpha arc
    g.fillStyle = C.fill; g.strokeStyle = C.ink; g.lineWidth = 1.9;
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.strokeStyle = C.soft; g.lineWidth = 1.1; g.setLineDash([4, 3]);
    g.beginPath(); g.ellipse(cx, cy, rx * 0.84, ry * 0.84, 0, -Math.PI / 2, 0.08); g.stroke(); g.setLineDash([]);

    // Operating point gliding smoothly between pure cornering and peak braking
    const s = 0.5 - 0.5 * Math.cos(t * 0.82);
    const a = -Math.PI / 2 + 0.18 + s * 1.18;
    const mag = 0.74 + 0.14 * Math.sin(s * Math.PI);
    const px = cx + rx * mag * Math.cos(a), py = cy + ry * mag * Math.sin(a);
    line(g, [[px, py], [px, cy]], C.soft, 1, [3, 3]);
    line(g, [[px, py], [cx, py]], C.soft, 1, [3, 3]);
    V.arrow(g, cx, cy, px, py, C.accent, 2, 7);
    dot(g, px, py, hot ? 4.8 : 4.0, C.accent, C.accentSoft);
  }

  function drawBrake(g, w, h, C, t, hot) {
    const x0 = 32, y0 = h - 20, sx = w - 54, sy = h - 38;
    line(g, [[x0, y0], [x0 + sx, y0]], C.dim, 1);
    line(g, [[x0, y0], [x0, y0 - sy]], C.dim, 1);
    // Constant deceleration diagonals
    g.strokeStyle = C.grid; g.lineWidth = 1;
    for (const z of [0.35, 0.65, 0.95]) {
      g.beginPath(); g.moveTo(x0 + z * sx * 0.82, y0); g.lineTo(x0, y0 - z * sy * 0.82); g.stroke();
    }
    // Ideal curve, kinked installed curve, failed-circuit curve
    line(g, fn((u) => y0 - sy * (Math.sqrt(0.25 + 2.2 * u) - 0.5) / 1.12, 0, 1, 60).map(([u, v]) => [x0 + u * sx, v]), C.ink, 1.9);
    const knee = 0.52, yKnee = 0.42, yEnd = 0.58;
    const kinkY = (u) => (u <= knee ? (u / knee) * yKnee : yKnee + ((u - knee) / (1 - knee)) * (yEnd - yKnee));
    line(g, [[x0, y0], [x0 + sx * knee, y0 - sy * yKnee], [x0 + sx, y0 - sy * yEnd]], C.accent, 2);
    line(g, [[x0, y0], [x0 + sx * 0.9, y0 - sy * 0.24]], C.soft, 1.3, [5, 3]);

    // Animated pedal operating point along the kinked distribution
    const u = 0.14 + 0.78 * (0.5 - 0.5 * Math.cos(t * 0.78));
    const px = x0 + u * sx, py = y0 - sy * kinkY(u);
    line(g, [[px, py], [px, y0]], C.dim, 1, [3, 3]);
    line(g, [[px, py], [x0, py]], C.dim, 1, [3, 3]);
    dot(g, px, py, hot ? 4.6 : 3.8, C.accent, C.accentSoft);

    // Compact 4-wheel dual-circuit brake indicator top-left
    const bx = x0 + 12, by = 14;
    g.fillStyle = C.paper; g.strokeStyle = C.dim; g.lineWidth = 1;
    g.fillRect(bx, by, 38, 22); g.strokeRect(bx, by, 38, 22);
    const fBar = 4 + 8 * u, rBar = 3 + 5 * kinkY(u);
    g.fillStyle = C.emerald;
    g.fillRect(bx + 24, by + 3, fBar * 0.8, 4); g.fillRect(bx + 24, by + 15, fBar * 0.8, 4);
    g.strokeStyle = C.accent; g.setLineDash([2, 2]);
    g.strokeRect(bx + 5, by + 3, rBar * 1.1, 4); g.strokeRect(bx + 5, by + 15, rBar * 1.1, 4);
    g.setLineDash([]);
  }

  function drawBump(g, w, h, C, t, hot) {
    const y0 = h * 0.79, L = w * 0.24, xs = w * 0.18;
    const roadY = (x) => y0 - (x > xs && x < xs + L ? 20 * (1 - Math.cos(2 * Math.PI * (x - xs) / L)) / 2 : 0);
    const wheelY = (x) => { const s = (x - xs) / L; return s < 0 ? y0 - 44 : y0 - 44 - 24 * Math.exp(-s * 0.62) * Math.sin(2.5 * s); };
    const seatY = (x) => { const s = (x - xs) / L; return s < 0 ? y0 - 66 : y0 - 66 - 18 * Math.exp(-s * 0.55) * Math.sin(2.1 * s - 0.55) * (s > 0.2 ? 1 : s / 0.2); };

    line(g, fn(roadY, 0, w), C.ink, 1.9);
    line(g, fn(wheelY, 0, w), C.accent, 1.9);
    line(g, fn(seatY, 0, w), C.soft, 1.3, [5, 3]);

    // Animated miniature quarter-car traversing across the obstacle
    const u = ((t * 0.14) % 1);
    const x = 14 + u * (w - 28);
    const ry = roadY(x), wy = wheelY(x), sy = seatY(x);
    line(g, [[x, ry], [x, sy]], C.dim, 1, [2, 2]);
    // Wheel on road
    g.fillStyle = C.paper; g.strokeStyle = C.ink; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, ry - 7, 6.5, 0, 2 * Math.PI); g.fill(); g.stroke();
    dot(g, x, ry - 7, 2, C.accent);
    // Synchronized cursor markers on wheel and seat traces
    dot(g, x, wy, hot ? 4.4 : 3.6, C.accent, C.accentSoft);
    dot(g, x, sy, 2.8, C.soft);
  }

  function drawPath(g, w, h, C, t, hot) {
    // Straight -> clothoid -> arc sampled from curvature
    let x = 16, y = h - 26, th = 0;
    const pts = [[x, y, th]], ds = 1.6;
    const Lstr = w * 0.28, Lclo = w * 0.34;
    for (let s = 0; s < w * 1.45; s += ds) {
      const k = s < Lstr ? 0 : s < Lstr + Lclo ? ((s - Lstr) / Lclo) * 0.0085 : 0.0085;
      th += k * ds; x += Math.cos(th) * ds; y -= Math.sin(th) * ds;
      pts.push([x, y, th]);
      if (x > w - 12 || y < 12) break;
    }
    line(g, pts.map((p) => [p[0], p[1]]), C.ink, 1.9);
    const midIdx = Math.floor(pts.length * 0.62);
    const off = pts.map(([a, b], i) => [a, b - 10 * Math.exp(-Math.pow((i - midIdx) / (pts.length * 0.22), 2))]);
    line(g, off, C.accent, 1.5, [5, 3]);

    // Gentle drifting crosswind arrows in upper-left zone
    const windShift = ((t * 16) % 16) - 8;
    for (let k = 0; k < 3; k++) {
      const wx = 26 + k * 24, wy = 22 + windShift * 0.6 + (k % 2) * 5;
      V.arrow(g, wx, wy, wx, wy + 18, C.ochre, 1.2, 5);
    }

    // Miniature top-down car + preview ray to point P gliding along the clothoid
    const maxI = Math.max(2, pts.length - 18);
    const idx = Math.floor(((t * 0.13) % 1) * maxI);
    const pIdx = Math.min(pts.length - 1, idx + 16);
    const car = pts[idx], prev = pts[pIdx];
    line(g, [[car[0], car[1]], [prev[0], prev[1]]], C.accent, 1.2, [3, 2]);
    g.save();
    g.translate(car[0], car[1]); g.rotate(-car[2]);
    g.fillStyle = C.fill; g.strokeStyle = C.ink; g.lineWidth = 1.4;
    g.fillRect(-10, -4.5, 20, 9); g.strokeRect(-10, -4.5, 20, 9);
    g.restore();
    dot(g, prev[0], prev[1], hot ? 4.6 : 3.8, C.accent, C.accentSoft);
  }

  function drawAll() {
    for (const l of LABS) {
      const card = document.getElementById('card-' + l.id);
      if (!card) continue;
      const c = V.setup(card.querySelector('canvas'));
      if (!c) continue;
      const cs = getComputedStyle(card);
      c.C.accent = cs.getPropertyValue('--accent').trim() || V.token('--ac-' + l.accent);
      c.C.accentSoft = cs.getPropertyValue('--accent-soft').trim() || c.C.accentSoft;
      l.draw(c.g, c.w, c.h, c.C, phase[l.id], hovered === l.id);
    }
  }

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  const viewLabs = document.getElementById('view-labs');
  let rafId = 0, lastNow = 0;

  function tick(now) {
    rafId = 0;
    if (document.hidden || (viewLabs && !viewLabs.classList.contains('active')) || (reduced && reduced.matches)) return;
    const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0;
    lastNow = now;
    for (const l of LABS) phase[l.id] += dt * (hovered === l.id ? 1.45 : 1.0);
    drawAll();
    rafId = requestAnimationFrame(tick);
  }

  function syncLoop() {
    const canRun = !document.hidden && (!viewLabs || viewLabs.classList.contains('active')) && !(reduced && reduced.matches);
    if (canRun && !rafId) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(tick);
    } else if (!canRun && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (!canRun) drawAll();
  }

  V.tabs(() => { drawAll(); syncLoop(); });
  V.onResize(drawAll);
  document.addEventListener('visibilitychange', syncLoop);
  if (reduced && reduced.addEventListener) reduced.addEventListener('change', syncLoop);
  drawAll();
  syncLoop();
})();
