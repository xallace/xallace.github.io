/* Mechanism Labs · overview cards with small animated schematics.
   Colours come from the CSS tokens of each card (data-accent), canvas text never uses VT323. */
(function () {
  'use strict';
  const LABS = [
    { id: 'wind-tunnel', no: 1, accent: 'cyan', title: 'Wind Tunnel Lab', tags: ['CONTINUITY', 'BALANCE', 'Re · Ma', 'A/A*'],
      text: 'Open and closed-return circuits, a three-component balance, the Reynolds–Mach conflict of scale models and a convergent–divergent nozzle.',
      tries: 'Try: a 1:10 model at Reynolds matching in the same air, then pressurise the tunnel.', draw: drawTunnel },
    { id: 'clutches', no: 2, accent: 'ochre', title: 'Clutch Lab', tags: ['9 TYPES', 'TORQUE', 'SLIP HEAT', 'OVERLOAD'],
      text: 'Positive, friction, automatic and overload clutches in section. Torque capacity, the slip phase of an engagement with its heat, centrifugal and shear-pin limits.',
      tries: 'Try: engage a heavy load with a weak clutch and watch the slip energy climb.', draw: drawClutch },
    { id: 'bearings', no: 3, accent: 'emerald', title: 'Bearing Lab', tags: ['9 TYPES', 'KINEMATICS', 'L10', 'HERTZ'],
      text: 'Nine rolling-bearing types in half section, cage and defect frequencies of a running ball bearing, basic rating life and point versus line contact.',
      tries: 'Try: same load on a ball and on a roller and compare the contact pressure.', draw: drawBearing }
  ];

  /* ---------- tabs ---------- */
  document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-selected', b === btn); });
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + btn.dataset.view));
    frame(performance.now());
  }));

  /* ---------- cards ---------- */
  const grid = document.getElementById('lab-grid');
  grid.innerHTML = LABS.map(l => `<a class="lab-card" href="${l.id}/" data-accent="${l.accent}" id="card-${l.id}">
      <canvas aria-hidden="true"></canvas>
      <h2>${l.title}</h2>
      <div class="lab-meta"><span class="chip">LAB ${l.no}</span>${l.tags.map(t => `<span class="chip">${t}</span>`).join('')}</div>
      <p>${l.text}</p>
      <p class="lab-try">${l.tries}</p>
    </a>`).join('');

  const tok = (el, n) => getComputedStyle(el).getPropertyValue(n).trim();
  const line = (g, pts, col, wd, dash) => {
    g.strokeStyle = col; g.lineWidth = wd || 1.5; g.setLineDash(dash || []); g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([]);
  };

  /* Side view of a closed-return tunnel; markers move with the local speed U ~ 1/height (continuity). */
  function drawTunnel(g, w, h, C, t) {
    const y0 = h * 0.5, L = w - 40, x0 = 20;
    // duct half-height along x: settling chamber, contraction, test section, diffuser
    const H = x => {
      const s = (x - x0) / L;
      if (s < 0.22) return h * 0.30;
      if (s < 0.40) { const u = (s - 0.22) / 0.18; return h * (0.30 - 0.19 * (3 * u * u - 2 * u * u * u)); }
      if (s < 0.60) return h * 0.11;
      return h * (0.11 + 0.17 * (s - 0.60) / 0.40);
    };
    const xs = Array.from({ length: 81 }, (_, i) => x0 + L * i / 80);
    line(g, xs.map(x => [x, y0 - H(x)]), C.ink, 1.6);
    line(g, xs.map(x => [x, y0 + H(x)]), C.ink, 1.6);
    line(g, [[x0 - 6, y0], [x0 + L + 6, y0]], C.dim, 1, [12, 3, 2, 3]);
    // screens
    for (let k = 0; k < 3; k++) { const x = x0 + L * (0.06 + k * 0.05); line(g, [[x, y0 - h * 0.29], [x, y0 + h * 0.29]], C.soft, 1, [3, 3]); }
    // model airfoil in the test section
    const mx = x0 + L * 0.5;
    g.fillStyle = C.fill; g.strokeStyle = C.ink; g.lineWidth = 1.2;
    g.beginPath(); g.ellipse(mx, y0, L * 0.045, h * 0.022, -0.12, 0, 2 * Math.PI); g.fill(); g.stroke();
    // flow markers: speed proportional to 1/H
    g.fillStyle = C.accent;
    for (let lane = -2; lane <= 2; lane++) {
      for (let k = 0; k < 7; k++) {
        let s = ((t * 0.05 + k / 7 + lane * 0.031) % 1 + 1) % 1;
        // map uniform "time" to position: dx/dt ~ 1/H  ->  invert numerically via cumulative table
        const x = posFromPhase(s, H, x0, L);
        const y = y0 + lane / 2.6 * H(x) * 0.9;
        g.beginPath(); g.arc(x, y, 1.8, 0, 2 * Math.PI); g.fill();
      }
    }
  }
  const phaseCache = new WeakMap();
  function posFromPhase(s, H, x0, L) {
    let tab = phaseCache.get(H);
    if (!tab || tab.L !== L) {
      const n = 200, cum = [0];
      for (let i = 1; i <= n; i++) { const x = x0 + L * (i - 0.5) / n; cum.push(cum[i - 1] + H(x)); }   // dt ~ H dx
      tab = { L, n, cum: cum.map(c => c / cum[n]) }; phaseCache.set(H, tab);
    }
    let i = 1; while (i < tab.n && tab.cum[i] < s) i++;
    const a = tab.cum[i - 1], b = tab.cum[i], f = b > a ? (s - a) / (b - a) : 0;
    return x0 + L * (i - 1 + f) / tab.n;
  }

  /* Single-plate clutch in section: plates close, driven shaft speeds up during slip, then locks. */
  const W1 = 2.4;                                              // driving shaft, rad/s
  let clutchAngle = 0, clutchLastT = null;
  function drawClutch(g, w, h, C, t) {
    const cyc = 6, u = (t % cyc) / cyc;                       // 0..1 cycle
    const engaged = u > 0.2 && u < 0.85;
    const gap = engaged ? 0 : 10;
    const cx = w * 0.5, cy = h * 0.5;
    const slipT = 0.35;                                        // fraction of cycle until lock-up
    // driven speed ratio: rises linearly while slipping (constant clutch torque), locks at 1, coasts down when open
    const w2 = engaged ? Math.min(1, (u - 0.2) / slipT) : (u >= 0.85 ? Math.max(0, 1 - (u - 0.85) / 0.15) : 0);
    const dt = clutchLastT === null ? 0 : Math.max(0, Math.min(0.1, t - clutchLastT));
    clutchLastT = t; clutchAngle += W1 * w2 * dt;
    // shafts
    g.fillStyle = C.fill; g.strokeStyle = C.ink; g.lineWidth = 1.4;
    g.fillRect(20, cy - 8, cx - 28 - 20, 16); g.strokeRect(20, cy - 8, cx - 28 - 20, 16);
    g.fillRect(cx + 16 + gap, cy - 8, w - 20 - (cx + 16 + gap), 16); g.strokeRect(cx + 16 + gap, cy - 8, w - 20 - (cx + 16 + gap), 16);
    // flywheel (driving) and pressure plate + disc (driven)
    g.fillStyle = C.fill;
    g.fillRect(cx - 28, cy - h * 0.36, 14, h * 0.72); g.strokeRect(cx - 28, cy - h * 0.36, 14, h * 0.72);
    g.fillStyle = C.accent; g.fillRect(cx - 14 + gap * 0.3, cy - h * 0.30, 6, h * 0.60);
    g.fillStyle = C.fill; g.fillRect(cx - 8 + gap, cy - h * 0.30, 24, h * 0.60); g.strokeRect(cx - 8 + gap, cy - h * 0.30, 24, h * 0.60);
    line(g, [[10, cy], [w - 10, cy]], C.dim, 1, [12, 3, 2, 3]);
    // rotation indicators: spoked wheels, driving at W1, driven at W1 * w2
    spokes(g, 46, cy, W1 * t, C.ink);
    spokes(g, w - 46, cy, clutchAngle, C.accent);
    // speed bars
    g.fillStyle = C.soft; g.font = '500 10px "Iosevka Charon Mono", ui-monospace, monospace';
    g.fillText('ω1', 16, h - 12); g.fillText('ω2', w - 92, h - 12);
    g.fillStyle = C.ink; g.fillRect(36, h - 18, 50, 5);
    g.fillStyle = C.accent; g.fillRect(w - 72, h - 18, 50 * w2, 5);
    g.fillStyle = engaged ? (w2 < 1 ? C.warn : C.ok) : C.dim;
    g.fillText(engaged ? (w2 < 1 ? 'SLIP' : 'LOCKED') : 'OPEN', cx - 16, 16);
  }
  function spokes(g, x, y, a, col) {
    g.strokeStyle = col; g.lineWidth = 1.4;
    g.beginPath(); g.arc(x, y, 18, 0, 2 * Math.PI); g.stroke();
    for (let k = 0; k < 3; k++) {
      const b = a + k * 2 * Math.PI / 3;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18 * Math.cos(b), y + 18 * Math.sin(b)); g.stroke();
    }
  }

  /* Ball bearing, front view: inner ring turns, outer ring fixed, cage at f_c = f_i/2 (1 - d/D cos a). */
  function drawBearing(g, w, h, C, t) {
    const cx = w * 0.5, cy = h * 0.5, R = Math.min(w, h) * 0.42;
    const Dpw = R * 1.36, d = R * 0.26, Z = 9;                // pitch diameter and ball size in px
    const wi = 0.9;                                            // inner ring rad/s (slow, readable)
    const wc = wi / 2 * (1 - d / Dpw);
    const wb = -wi / 2 * (Dpw / d) * (1 - (d / Dpw) ** 2);     // ball spin relative to cage (opposite sense)
    g.strokeStyle = C.ink; g.lineWidth = 1.5; g.fillStyle = C.fill;
    // outer ring
    g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.arc(cx, cy, Dpw / 2 + d / 2 + 2, 0, 2 * Math.PI, true); g.fill('evenodd'); g.stroke();
    g.beginPath(); g.arc(cx, cy, Dpw / 2 + d / 2 + 2, 0, 2 * Math.PI); g.stroke();
    // inner ring
    const ri = Dpw / 2 - d / 2 - 2;
    g.beginPath(); g.arc(cx, cy, ri, 0, 2 * Math.PI); g.arc(cx, cy, R * 0.32, 0, 2 * Math.PI, true); g.fill('evenodd'); g.stroke();
    g.beginPath(); g.arc(cx, cy, R * 0.32, 0, 2 * Math.PI); g.stroke();
    // inner-ring mark (shows its rotation)
    const ai = wi * t;
    line(g, [[cx + R * 0.34 * Math.cos(ai), cy + R * 0.34 * Math.sin(ai)], [cx + (ri - 2) * Math.cos(ai), cy + (ri - 2) * Math.sin(ai)]], C.accent, 2);
    // balls with spin marks
    for (let k = 0; k < Z; k++) {
      const a = wc * t + k * 2 * Math.PI / Z, bx = cx + Dpw / 2 * Math.cos(a), by = cy + Dpw / 2 * Math.sin(a);
      g.fillStyle = C.paper; g.strokeStyle = C.ink; g.lineWidth = 1.4;
      g.beginPath(); g.arc(bx, by, d / 2, 0, 2 * Math.PI); g.fill(); g.stroke();
      const s = a + wb * t;
      line(g, [[bx, by], [bx + d / 2 * 0.8 * Math.cos(s), by + d / 2 * 0.8 * Math.sin(s)]], C.soft, 1.2);
    }
    line(g, [[cx - R - 8, cy], [cx + R + 8, cy]], C.dim, 1, [12, 3, 2, 3]);
    line(g, [[cx, cy - R - 8], [cx, cy + R + 8]], C.dim, 1, [12, 3, 2, 3]);
  }

  /* ---------- animation loop ---------- */
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let raf = 0, t0 = performance.now();
  function frame(now) {
    const t = reduce.matches ? 2.2 : (now - t0) / 1000;
    for (const l of LABS) {
      const card = document.getElementById('card-' + l.id), cv = card && card.querySelector('canvas');
      if (!cv || !cv.offsetParent) continue;
      const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const C = {
        paper: tok(card, '--draw-paper'), grid: tok(card, '--draw-grid'), ink: tok(card, '--draw-ink'), soft: tok(card, '--draw-ink-soft'),
        dim: tok(card, '--draw-dim'), fill: tok(card, '--draw-part-fill'), accent: tok(card, '--accent'),
        ok: tok(card, '--st-ok'), warn: tok(card, '--st-warn')
      };
      g.fillStyle = C.paper; g.fillRect(0, 0, w, h);
      g.strokeStyle = C.grid; g.lineWidth = 1;
      for (let x = 0.5; x < w; x += 20) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 0.5; y < h; y += 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      l.draw(g, w, h, C, t);
    }
    if (!reduce.matches && !document.hidden) raf = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(frame); });
  reduce.addEventListener('change', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); });
  window.addEventListener('resize', () => { if (reduce.matches) frame(performance.now()); });
  raf = requestAnimationFrame(frame);
})();
