/* Vehicle Dynamics Labs · hub cards with small drawn thumbnails. */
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

  function drawAll() {
    for (const l of LABS) {
      const card = document.getElementById('card-' + l.id);
      const c = V.setup(card.querySelector('canvas'));
      if (!c) continue;
      c.C.accent = V.token('--ac-' + l.accent);
      l.draw(c.g, c.w, c.h, c.C);
    }
  }
  const line = (g, pts, col, wd = 2, dash = []) => {
    g.strokeStyle = col; g.lineWidth = wd; g.setLineDash(dash); g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([]);
  };
  const fn = (f, x0, x1, n = 120) => Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n; return [x, f(x)]; });

  function drawBump(g, w, h, C) {
    const y0 = h * 0.72, L = w * 0.22, xs = w * 0.18;
    line(g, fn((x) => y0 - (x > xs && x < xs + L ? 22 * (1 - Math.cos(2 * Math.PI * (x - xs) / L)) / 2 : 0), 0, w), C.ink, 2);
    line(g, fn((x) => { const t = (x - xs) / L; return t < 0 ? y0 - 50 : y0 - 50 - 30 * Math.exp(-t * 0.55) * Math.sin(2.4 * t); }, 0, w), C.accent, 2);
    line(g, fn((x) => { const t = (x - xs) / L; return t < 0 ? y0 - 50 : y0 - 50 - 34 * Math.exp(-t * 0.5) * Math.sin(2.4 * t - 0.5) * (t > 0.2 ? 1 : t / 0.2); }, 0, w), C.soft, 1.4, [5, 3]);
  }
  function drawPath(g, w, h, C) {
    // straight → clothoid → arc, drawn from its curvature
    let x = 16, y = h - 30, th = 0; const pts = [[x, y]], ds = 1.5;
    for (let s = 0; s < 420; s += ds) {
      const k = s < 120 ? 0 : s < 240 ? (s - 120) / 120 * 0.009 : 0.009;
      th += k * ds; x += Math.cos(th) * ds; y -= Math.sin(th) * ds; pts.push([x, y]);
      if (x > w - 10 || y < 10) break;
    }
    line(g, pts, C.ink, 2);
    const off = pts.map(([a, b], i) => [a, b - 9 * Math.exp(-Math.pow((i - 150) / 40, 2))]);
    line(g, off, C.accent, 1.8, [5, 3]);
    g.fillStyle = C.accent; const p = pts[Math.min(150, pts.length - 1)];
    g.beginPath(); g.arc(p[0], p[1], 4, 0, 2 * Math.PI); g.fill();
  }
  function drawBrake(g, w, h, C) {
    const x0 = 34, y0 = h - 22, sx = w - 60, sy = h - 40;
    line(g, [[x0, y0], [x0 + sx, y0]], C.dim, 1); line(g, [[x0, y0], [x0, y0 - sy]], C.dim, 1);
    // ideal distribution: rear vs front braking force (parabola)
    line(g, fn((u) => y0 - sy * (Math.sqrt(0.25 + 2.2 * u) - 0.5) / 1.12, 0, 1).map(([u, v]) => [x0 + u * sx, v]), C.ink, 2);
    line(g, [[x0, y0], [x0 + sx * 0.55, y0 - sy * 0.42], [x0 + sx, y0 - sy * 0.56]], C.accent, 2);
    line(g, [[x0, y0], [x0 + sx * 0.9, y0 - sy * 0.25]], C.soft, 1.4, [5, 3]);
  }
  function drawSlip(g, w, h, C) {
    const cx = w / 2, cy = h / 2, rx = Math.min(w * 0.3, 90), ry = h * 0.38;
    g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI); g.stroke();
    line(g, [[cx - rx - 14, cy], [cx + rx + 14, cy]], C.dim, 1); line(g, [[cx, cy - ry - 8], [cx, cy + ry + 8]], C.dim, 1);
    const a = -0.75, px = cx + rx * 0.82 * Math.cos(a), py = cy + ry * 0.82 * Math.sin(a);
    line(g, [[cx, cy], [px, py]], C.accent, 2);
    g.fillStyle = C.accent; g.beginPath(); g.arc(px, py, 5, 0, 2 * Math.PI); g.fill();
    line(g, [[px, py], [px, cy]], C.soft, 1, [3, 3]); line(g, [[px, py], [cx, py]], C.soft, 1, [3, 3]);
  }
  function drawRolling(g, w, h, C) {
    const cx = w * 0.32, R = h * 0.3, cy = h - 52 - R * 0.9;
    g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath();
    const flat = Math.acos(0.9);
    g.arc(cx, cy, R, Math.PI / 2 + flat, Math.PI / 2 - flat + 2 * Math.PI); g.closePath(); g.stroke();
    line(g, [[10, cy + R * 0.9], [w * 0.62, cy + R * 0.9]], C.dim, 1.4);
    // pressure distribution, shifted forward
    const L = R * Math.sin(flat);
    line(g, fn((x) => cy + R * 0.9 + 4 + 26 * Math.max(0, 1 - Math.pow((x - cx - L * 0.2) / L, 2)) * (1 + 0.25 * (x - cx) / L), cx - L, cx + L, 60), C.accent, 2);
    line(g, [[cx + L * 0.25, cy + R * 0.9 + 40], [cx + L * 0.25, cy + R * 0.9 + 2]], C.accent, 1.6);
    // FR vs v
    line(g, fn((x) => h * 0.7 - 18 - 0.9 * Math.pow((x - w * 0.7) / (w * 0.27), 3) * 60, w * 0.7, w - 12), C.soft, 1.8);
    line(g, [[w * 0.7, h * 0.7 - 10], [w - 12, h * 0.7 - 10]], C.dim, 1);
  }

  V.tabs(() => drawAll());
  V.onResize(drawAll);
  drawAll();
})();
