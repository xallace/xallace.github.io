/* Vehicle Dynamics Labs · unified 10-module hub cards with calm, physics-true animated thumbnails. */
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

  const WORKBENCH = [
    { id: 'wb-reifen', href: 'workbench/#reifen', badge: 'PART I', accent: 'cyan', title: 'Tires & 3D Wheel', sec: 'Ch. 2 · HSRI',
      text: 'Interactive 3D wheel-road frame with camber, slip angle and contact patch alongside HSRI force maps, Kamm circle and aligning torque.',
      tries: 'Try: toggle forces on wheel vs. road while sweeping slip angle and camber.', draw: drawWbTires },
    { id: 'wb-fahrleistung', href: 'workbench/#fahrleistung', badge: 'PART II', accent: 'emerald', title: 'Driving Performance', sec: 'Ch. 5 & 7',
      text: 'Full-load engine map, 4-gear tractive force and power supply against rolling, grade and drag demand, plus standing-start acceleration run.',
      tries: 'Try: raise road grade to 20 % and inspect top speed and 1st-gear gradeability.', draw: drawWbPerf },
    { id: 'wb-bremsung', href: 'workbench/#bremsung', badge: 'PART II', accent: 'vermilion', title: 'Braking & Stopping', sec: 'Ch. 9',
      text: 'Brake force distribution, axle friction utilization, lock boundaries and complete stopping event across reaction, response and buildup phases.',
      tries: 'Try: switch Table 9.1 driver reaction presets and compare stopping distance vs. speed.', draw: drawWbBrake },
    { id: 'wb-schwingung', href: 'workbench/#schwingung', badge: 'PART III', accent: 'ochre', title: 'Stochastic Ride & K-Values', sec: 'Ch. 11–13',
      text: 'Quarter-car with seat-occupant on an ISO 8608 uneven road: magnification curves, weighted K-values and safety-vs-comfort conflict diagram.',
      tries: 'Try: move from road class A to D and watch dynamic wheel load and K-total climb.', draw: drawWbRide },
    { id: 'wb-fahrverhalten', href: 'workbench/#fahrverhalten', badge: 'PART IV', accent: 'slate', title: 'Single-Track Handling', sec: 'Ch. 20–22',
      text: 'Linear bicycle model with steering compliance: steady-state gains, characteristic/critical speed, yaw eigenvalues, frequency response and maneuver view.',
      tries: 'Try: select Vehicle 8 (oversteering) and sweep speed toward vcrit.', draw: drawWbHandling }
  ];

  const ALL = [...LABS, ...WORKBENCH];

  const labGrid = document.getElementById('lab-grid');
  labGrid.innerHTML = LABS.map((l) => {
    const tag = l.ready ? 'a' : 'div', href = l.ready ? ` href="${l.id}/"` : '';
    return `<${tag} class="lab-card"${href} data-accent="${l.accent}" id="card-${l.id}">
      <canvas aria-hidden="true"></canvas>
      <h2>${l.title}</h2>
      <div class="lab-meta"><span class="chip">LAB ${l.no}</span><span class="chip">${l.sec}</span>${l.ready ? '' : '<span class="chip not-verified">in preparation</span>'}</div>
      <p>${l.text}</p>
      <p class="lab-try">${l.tries}</p>
    </${tag}>`;
  }).join('');

  const wbGrid = document.getElementById('workbench-grid');
  wbGrid.innerHTML = WORKBENCH.map((m) => `<a class="lab-card" href="${m.href}" data-accent="${m.accent}" id="card-${m.id}">
      <canvas aria-hidden="true"></canvas>
      <h2>${m.title}</h2>
      <div class="lab-meta"><span class="chip">${m.badge}</span><span class="chip">${m.sec}</span></div>
      <p>${m.text}</p>
      <p class="lab-try">${m.tries}</p>
    </a>`).join('');

  const phase = Object.fromEntries(ALL.map((l, i) => [l.id, 1.4 + i * 0.9]));
  let hovered = null;
  for (const l of ALL) {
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

  /* ---------- 5 Focused Chapter Labs thumbnails ---------- */

  function drawRolling(g, w, h, C, t, hot) {
    const breathe = 0.895 + 0.022 * Math.sin(t * 0.85);
    const cx = w * 0.30, R = h * 0.29, roadY = h * 0.67, cy = roadY - R * breathe;
    const flat = Math.acos(Math.min(0.98, breathe));
    const L = R * Math.sin(flat);

    line(g, [[10, roadY], [w * 0.61, roadY]], C.dim, 1.4);
    const shift = (t * 24) % 18;
    g.strokeStyle = C.dim; g.lineWidth = 1;
    for (let x = 14 + (18 - shift); x < w * 0.60; x += 18) {
      g.beginPath(); g.moveTo(x, roadY + 1); g.lineTo(x - 5, roadY + 5); g.stroke();
    }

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

    const pts = fn((x) => roadY + 3 + 28 * Math.max(0, 1 - Math.pow((x - cx - L * 0.18) / L, 2)) * (1 + 0.28 * (x - cx) / L), cx - L, cx + L, 48);
    g.fillStyle = C.accentSoft; g.beginPath(); g.moveTo(cx - L, roadY);
    pts.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(cx + L, roadY); g.closePath(); g.fill();
    line(g, pts, C.accent, 1.8);
    const xe = cx + L * 0.24;
    V.arrow(g, xe, roadY + 34, xe, roadY + 3, C.accent, 1.5, 6);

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
    g.fillStyle = C.fill; g.strokeStyle = C.ink; g.lineWidth = 1.9;
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.strokeStyle = C.soft; g.lineWidth = 1.1; g.setLineDash([4, 3]);
    g.beginPath(); g.ellipse(cx, cy, rx * 0.84, ry * 0.84, 0, -Math.PI / 2, 0.08); g.stroke(); g.setLineDash([]);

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
    g.strokeStyle = C.grid; g.lineWidth = 1;
    for (const z of [0.35, 0.65, 0.95]) {
      g.beginPath(); g.moveTo(x0 + z * sx * 0.82, y0); g.lineTo(x0, y0 - z * sy * 0.82); g.stroke();
    }
    line(g, fn((u) => y0 - sy * (Math.sqrt(0.25 + 2.2 * u) - 0.5) / 1.12, 0, 1, 60).map(([u, v]) => [x0 + u * sx, v]), C.ink, 1.9);
    const knee = 0.52, yKnee = 0.42, yEnd = 0.58;
    const kinkY = (u) => (u <= knee ? (u / knee) * yKnee : yKnee + ((u - knee) / (1 - knee)) * (yEnd - yKnee));
    line(g, [[x0, y0], [x0 + sx * knee, y0 - sy * yKnee], [x0 + sx, y0 - sy * yEnd]], C.accent, 2);
    line(g, [[x0, y0], [x0 + sx * 0.9, y0 - sy * 0.24]], C.soft, 1.3, [5, 3]);

    const u = 0.14 + 0.78 * (0.5 - 0.5 * Math.cos(t * 0.78));
    const px = x0 + u * sx, py = y0 - sy * kinkY(u);
    line(g, [[px, py], [px, y0]], C.dim, 1, [3, 3]);
    line(g, [[px, py], [x0, py]], C.dim, 1, [3, 3]);
    dot(g, px, py, hot ? 4.6 : 3.8, C.accent, C.accentSoft);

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

    const u = ((t * 0.14) % 1);
    const x = 14 + u * (w - 28);
    const ry = roadY(x), wy = wheelY(x), sy = seatY(x);
    line(g, [[x, ry], [x, sy]], C.dim, 1, [2, 2]);
    g.fillStyle = C.paper; g.strokeStyle = C.ink; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, ry - 7, 6.5, 0, 2 * Math.PI); g.fill(); g.stroke();
    dot(g, x, ry - 7, 2, C.accent);
    dot(g, x, wy, hot ? 4.4 : 3.6, C.accent, C.accentSoft);
    dot(g, x, sy, 2.8, C.soft);
  }

  function drawPath(g, w, h, C, t, hot) {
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

    const windShift = ((t * 16) % 16) - 8;
    for (let k = 0; k < 3; k++) {
      const wx = 26 + k * 24, wy = 22 + windShift * 0.6 + (k % 2) * 5;
      V.arrow(g, wx, wy, wx, wy + 18, C.ochre, 1.2, 5);
    }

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

  /* ---------- 5 Full-System Workbench thumbnails ---------- */

  function drawWbTires(g, w, h, C, t, hot) {
    // Left: isometric 3D wheel & road frame (i*, j*, k*, v, α)
    const cx = w * 0.31, cy = h * 0.56;
    const tilt = 0.08 * Math.sin(t * 0.9);
    // Perspective ground grid
    g.strokeStyle = C.grid; g.lineWidth = 1;
    const shift = (t * 14) % 14;
    for (let k = -2; k <= 2; k++) {
      const x1 = cx + k * 18 - 18, x2 = cx + k * 18 + 26;
      line(g, [[x1, cy + 36], [x2, cy + 8]], C.grid, 1);
    }
    for (let r = 0; r < 3; r++) {
      const yy = cy + 12 + ((r * 11 + shift) % 30);
      line(g, [[cx - 56, yy], [cx + 56, yy]], C.grid, 1);
    }
    // Contact patch diamond
    g.fillStyle = C.warnBg; g.strokeStyle = C.ochre; g.lineWidth = 1.1;
    g.beginPath(); g.ellipse(cx, cy + 25, 22, 6, 0, 0, 2 * Math.PI); g.fill(); g.stroke();
    // 3D-foreshortened wheel body
    g.save();
    g.translate(cx, cy - 6);
    g.rotate(tilt);
    g.fillStyle = C.fill; g.strokeStyle = C.ink; g.lineWidth = 1.8;
    g.beginPath(); g.ellipse(0, 0, 20, 32, 0, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.strokeStyle = C.soft; g.lineWidth = 1.2;
    g.beginPath(); g.ellipse(4, 0, 12, 20, 0, 0, 2 * Math.PI); g.stroke();
    const spinA = t * 1.4;
    for (let k = 0; k < 5; k++) {
      const a = spinA + k * (2 * Math.PI / 5);
      line(g, [[4, 0], [4 + Math.cos(a) * 11, Math.sin(a) * 19]], k === 0 ? C.ochre : C.dim, k === 0 ? 1.8 : 1);
    }
    g.restore();
    // Road-fixed axes & velocity vector
    V.arrow(g, cx, cy + 25, cx + 46, cy + 25, C.fail, 1.4, 5);
    V.arrow(g, cx, cy + 25, cx - 26, cy + 37, C.emerald, 1.4, 5);
    V.arrow(g, cx, cy + 25, cx, cy - 42, C.accent, 1.5, 5);
    const alpha = 0.24 + 0.14 * Math.sin(t * 0.8);
    V.arrow(g, cx, cy + 25, cx + 44 * Math.cos(alpha), cy + 25 + 24 * Math.sin(alpha), C.ochre, 1.7, 6);

    // Right: HSRI Fx(Sx) curve with moving operating point
    const gx0 = w * 0.62, gx1 = w - 14, gy0 = h * 0.80, gh = h * 0.62;
    line(g, [[gx0, gy0], [gx1, gy0]], C.dim, 1);
    line(g, [[gx0, gy0], [gx0, gy0 - gh]], C.dim, 1);
    const fxC = (u) => gy0 - gh * (1.15 * (1 - Math.exp(-u * 6.5)) * (0.76 + 0.24 * Math.exp(-u * 2.2)));
    line(g, fn((x) => fxC((x - gx0) / (gx1 - gx0)), gx0, gx1, 56), C.accent, 1.9);
    line(g, fn((x) => gy0 - gh * 0.72 * (1 - Math.exp(-((x - gx0) / (gx1 - gx0)) * 5.2)), gx0, gx1, 56), C.soft, 1.2, [4, 3]);
    const u = 0.08 + 0.78 * (0.5 - 0.5 * Math.cos(t * 0.8));
    dot(g, gx0 + u * (gx1 - gx0), fxC(u), hot ? 4.6 : 3.8, C.ochre, C.warnBg);
  }

  function drawWbPerf(g, w, h, C, t, hot) {
    const x0 = 26, y0 = h - 22, sx = w - 42, sy = h - 38;
    line(g, [[x0, y0], [x0 + sx, y0]], C.dim, 1);
    line(g, [[x0, y0], [x0, y0 - sy]], C.dim, 1);

    // 4-gear tractive force hyperbolas
    const gears = [
      { u0: 0.04, u1: 0.30, amp: 0.90, col: C.cyan },
      { u0: 0.14, u1: 0.52, amp: 0.56, col: C.ochre },
      { u0: 0.26, u1: 0.76, amp: 0.37, col: C.emerald },
      { u0: 0.40, u1: 0.98, amp: 0.25, col: C.vermilion },
    ];
    for (const gr of gears) {
      const pts = fn((u) => {
        const z = (u - gr.u0) / (gr.u1 - gr.u0);
        const env = Math.sin(Math.min(1, Math.max(0, z)) * Math.PI * 0.88 + 0.12);
        return y0 - sy * (gr.amp * (0.72 + 0.28 * env));
      }, gr.u0, gr.u1, 32).map(([u, y]) => [x0 + u * sx, y]);
      line(g, pts, gr.col, 1.8);
    }
    // Driving demand parabola (rolling + aero)
    const dem = (u) => y0 - sy * (0.07 + 0.21 * u * u);
    line(g, fn((u) => dem(u), 0, 1, 60).map(([u, y]) => [x0 + u * sx, y]), C.ink, 1.9);
    line(g, fn((u) => y0 - sy * (0.28 + 0.21 * u * u), 0, 1, 50).map(([u, y]) => [x0 + u * sx, y]), C.dim, 1.1, [4, 3]);

    // Animated vmax intersection & sweeping speed cursor
    const u = 0.08 + 0.84 * (0.5 - 0.5 * Math.cos(t * 0.72));
    const px = x0 + u * sx, py = dem(u);
    line(g, [[px, y0], [px, y0 - sy]], C.accentSoft, 1.2);
    dot(g, px, py, hot ? 4.6 : 3.8, C.accent, C.accentSoft);
  }

  function drawWbBrake(g, w, h, C, t, hot) {
    const x0 = 26, y0 = h - 22, sx = w - 42, sy = h - 38;
    const t1 = 0.18, t2 = 0.25, t3 = 0.34;
    // Shaded reaction / response / buildup bands (Fig. 9.4)
    g.fillStyle = C.infoBg; g.fillRect(x0, y0 - sy, sx * t1, sy);
    g.fillStyle = C.warnBg; g.fillRect(x0 + sx * t1, y0 - sy, sx * (t2 - t1), sy);
    g.fillStyle = C.failBg; g.fillRect(x0 + sx * t2, y0 - sy, sx * (t3 - t2), sy);
    line(g, [[x0, y0], [x0 + sx, y0]], C.dim, 1);
    line(g, [[x0, y0], [x0, y0 - sy]], C.dim, 1);

    // Speed v(t) and deceleration a(t)
    const vOf = (u) => {
      if (u <= t2) return 0.88;
      if (u <= t3) { const z = (u - t2) / (t3 - t2); return 0.88 - 0.08 * z * z; }
      const z = Math.min(1, (u - t3) / (0.94 - t3));
      return Math.max(0, 0.80 * (1 - z));
    };
    const aOf = (u) => {
      if (u <= t2) return 0;
      if (u <= t3) return 0.58 * (u - t2) / (t3 - t2);
      return u <= 0.94 ? 0.58 : 0;
    };
    line(g, fn((u) => y0 - sy * vOf(u), 0, 1, 90).map(([u, y]) => [x0 + u * sx, y]), C.cyan, 2);
    line(g, fn((u) => y0 - sy * aOf(u), 0, 1, 90).map(([u, y]) => [x0 + u * sx, y]), C.accent, 1.6, [4, 3]);
    line(g, fn((u) => y0 - sy * (0.82 * (1 - Math.pow(1 - Math.min(1, u / 0.94), 1.65))), 0, 0.94, 60).map(([u, y]) => [x0 + u * sx, y]), C.emerald, 1.5);

    const u = ((t * 0.16) % 1) * 0.94;
    const px = x0 + u * sx;
    line(g, [[px, y0], [px, y0 - sy]], C.ochre, 1.2);
    dot(g, px, y0 - sy * vOf(u), hot ? 4.6 : 3.8, C.accent, C.accentSoft);
  }

  function drawWbRide(g, w, h, C, t, hot) {
    // Left: quarter-car over stochastic wave
    const roadY = h * 0.78, xc = w * 0.28;
    const hRoad = (x) => 5 * Math.sin(x * 0.08 + t * 2.1) + 3.2 * Math.sin(x * 0.19 + t * 3.4);
    line(g, fn((x) => roadY - hRoad(x), 8, w * 0.52, 64), C.ink, 1.6);
    const hr = hRoad(xc), z1 = hr * 0.72, z2 = 5.5 * Math.sin(t * 1.4 - 0.6);
    const yW = roadY - 22 - z1, yB = roadY - 68 - z2;
    line(g, [[xc, roadY - hr], [xc, yW + 10]], C.dim, 1.2);
    g.fillStyle = C.paper; g.strokeStyle = C.ochre; g.lineWidth = 1.8;
    g.beginPath(); g.arc(xc, yW, 10, 0, 2 * Math.PI); g.fill(); g.stroke();
    line(g, [[xc - 9, yW - 10], [xc - 9, yB + 11]], C.soft, 1.3, [3, 2]);
    line(g, [[xc + 9, yW - 10], [xc + 9, yB + 11]], C.dim, 1.3);
    g.fillStyle = C.infoBg; g.strokeStyle = C.cyan; g.lineWidth = 1.8;
    g.fillRect(xc - 28, yB - 11, 56, 22); g.strokeRect(xc - 28, yB - 11, 56, 22);
    g.fillStyle = C.warnBg; g.strokeStyle = C.accent; g.lineWidth = 1.4;
    g.fillRect(xc - 13, yB - 31, 26, 12); g.strokeRect(xc - 13, yB - 31, 26, 12);

    // Right: safety-vs-comfort conflict diagram (J-curves)
    const gx0 = w * 0.58, gx1 = w - 14, gy0 = h * 0.82, gh = h * 0.66, gw = gx1 - gx0;
    line(g, [[gx0, gy0], [gx1, gy0]], C.dim, 1);
    line(g, [[gx0, gy0], [gx0, gy0 - gh]], C.dim, 1);
    const jCurve = (u, shift) => [gx0 + gw * (0.14 + shift + 0.65 * Math.pow(u - 0.42, 2) + 0.25 * u), gy0 - gh * (0.15 + 0.72 * Math.pow(1 - u, 1.8) + 0.18 * shift)];
    line(g, Array.from({ length: 40 }, (_, i) => jCurve(i / 39, 0)), C.accent, 1.9);
    line(g, Array.from({ length: 40 }, (_, i) => jCurve(i / 39, 0.16)), C.soft, 1.3, [4, 3]);
    const u = 0.15 + 0.70 * (0.5 - 0.5 * Math.cos(t * 0.85));
    const [px, py] = jCurve(u, 0);
    dot(g, px, py, hot ? 4.6 : 3.8, C.accent, C.accentSoft);
  }

  function drawWbHandling(g, w, h, C, t, hot) {
    // Top: single-track lane-change trajectory
    const yMid = h * 0.34;
    const lane = (u) => yMid + 18 * Math.tanh((u - 0.5) * 5.2) * -1;
    line(g, fn((x) => lane((x - 16) / (w - 32)), 16, w - 16, 70), C.cyan, 1.8);
    const u = ((t * 0.16) % 1);
    const cx = 16 + u * (w - 32), cy = lane(u);
    const dy = lane(Math.min(1, u + 0.02)) - lane(Math.max(0, u - 0.02));
    const dx = 0.04 * (w - 32);
    const ang = Math.atan2(dy, dx);
    g.save();
    g.translate(cx, cy); g.rotate(ang);
    g.fillStyle = C.infoBg; g.strokeStyle = C.ink; g.lineWidth = 1.5;
    g.fillRect(-13, -5.5, 26, 11); g.strokeRect(-13, -5.5, 26, 11);
    g.restore();
    V.arrow(g, cx, cy, cx + 22 * Math.cos(ang + 0.18), cy + 22 * Math.sin(ang + 0.18), C.ochre, 1.6, 5);

    // Bottom: steady-state yaw rate gain vs speed peaking at vch
    const gx0 = 24, gx1 = w - 20, gy0 = h - 16, gh = h * 0.34;
    line(g, [[gx0, gy0], [gx1, gy0]], C.dim, 1);
    line(g, [[gx0, gy0], [gx0, gy0 - gh]], C.dim, 1);
    const gain = (z) => gy0 - gh * (2 * z / (1 + z * z)) * 0.88;
    line(g, fn((x) => gain(((x - gx0) / (gx1 - gx0)) * 2.2), gx0, gx1, 60), C.accent, 1.9);
    line(g, [[gx0, gy0], [gx0 + (gx1 - gx0) * 0.52, gy0 - gh]], C.dim, 1.1, [4, 3]);
    const vx = gx0 + (1 / 2.2) * (gx1 - gx0);
    line(g, [[vx, gy0], [vx, gy0 - gh]], C.dim, 1, [2, 3]);
    const z = 0.25 + 1.65 * (0.5 - 0.5 * Math.cos(t * 0.78));
    dot(g, gx0 + (z / 2.2) * (gx1 - gx0), gain(z), hot ? 4.6 : 3.8, C.accent, C.accentSoft);
  }

  function drawAll() {
    for (const l of ALL) {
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
    for (const l of ALL) phase[l.id] += dt * (hovered === l.id ? 1.45 : 1.0);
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
