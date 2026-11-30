/* Lab 12 · Speed bump & pothole · UI and drawing. Colours from CSS tokens via VDL.colors(). */
(function () {
  'use strict';
  const M = window.SpeedBump, V = window.VDL, $ = V.$, fmt = V.fmt;

  const ROADS = [
    { name: 'A · very good (1 cm³)', Phi: 1e-6 },
    { name: 'B · good (4 cm³)', Phi: 4e-6 },
    { name: 'C · average (16 cm³)', Phi: 16e-6 },
    { name: 'D · poor (64 cm³)', Phi: 64e-6 },
    { name: 'E · very poor (256 cm³)', Phi: 256e-6 },
    { name: 'Tab. 13.2 basis (512 cm³)', Phi: 512e-6 }
  ];
  const state = { H: 0.124, L: 20, v: 30, sign: 1, veh: 0, road: 5, t: 0,
    swRule: 'road', swH: 0.04, swRoad: 5, swV: 30, swVeh: 0 };
  let sim = null, sweepRes = null, playing = false, lastFrame = 0;

  /* ---------- selects ---------- */
  const fill = (id, list, sel) => { $(id).innerHTML = list.map((x, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${x}</option>`).join(''); };
  fill('sel-veh', M.VEHICLES.map((v) => `${v.name} · ${v.title}`), state.veh);
  fill('sel-swveh', M.VEHICLES.map((v) => `${v.name} · ${v.title}`), state.swVeh);
  fill('sel-road', ROADS.map((r) => r.name), state.road);
  fill('sel-swroad', ROADS.map((r) => r.name), state.swRoad);

  /* ---------- presets (Tab. 13.2) ---------- */
  $('presets').innerHTML = M.TAB_13_2.map((r, i) =>
    `<button class="preset-btn${i === 0 ? ' active' : ''}" data-i="${i}">${r.f} Hz · 2ĥ ${fmt(2 * r.hh * 1000, 0)} mm</button>`).join('');
  const clearPresets = () => document.querySelectorAll('#presets .preset-btn').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll('#presets .preset-btn').forEach((b) => b.addEventListener('click', () => {
    const r = M.TAB_13_2[Number(b.dataset.i)];
    Object.assign(state, { H: 2 * r.hh, L: r.L, v: 30, veh: 0, t: 0 });
    $('sel-veh').value = 0;
    clearPresets(); b.classList.add('active');
    syncAll(); update();
  }));

  /* ---------- sliders ---------- */
  const syncs = [
    V.slider('in-hh', state, 'H', (x) => fmt(x * 1000, 0) + ' mm', () => { clearPresets(); update(); }),
    V.slider('in-L', state, 'L', (x) => fmt(x, 2) + ' m', () => { clearPresets(); update(); }),
    V.slider('in-v', state, 'v', (x) => fmt(x, 1) + ' m/s · ' + fmt(x * 3.6, 0) + ' km/h', () => { clearPresets(); update(); }),
    V.slider('in-swhh', state, 'swH', (x) => fmt(x * 1000, 0) + ' mm', () => updateSweep()),
    V.slider('in-swv', state, 'swV', (x) => fmt(x, 1) + ' m/s · ' + fmt(x * 3.6, 0) + ' km/h', () => updateSweep())
  ];
  const syncAll = () => syncs.forEach((f) => f());
  $('in-time').addEventListener('input', () => { state.t = Number($('in-time').value) / 1000 * simEnd(); playing = false; setPlay(); drawSide(); drawTime(); showTime(); });
  $('sel-veh').addEventListener('change', (e) => { state.veh = Number(e.target.value); clearPresets(); update(); });
  $('sel-road').addEventListener('change', (e) => { state.road = Number(e.target.value); show1324(); });
  $('btn-1324').addEventListener('click', () => { state.H = 2 * M.heightFromRoad(ROADS[state.road].Phi, state.L); clearPresets(); syncAll(); update(); });
  const shape = (s) => { state.sign = s; $('btn-bump').classList.toggle('active', s > 0); $('btn-hole').classList.toggle('active', s < 0); update(); };
  $('btn-bump').addEventListener('click', () => shape(1));
  $('btn-hole').addEventListener('click', () => shape(-1));
  $('sel-swveh').addEventListener('change', (e) => { state.swVeh = Number(e.target.value); updateSweep(); });
  $('sel-swroad').addEventListener('change', (e) => { state.swRoad = Number(e.target.value); updateSweep(); });
  const rule = (r) => { state.swRule = r; $('rule-const').classList.toggle('active', r === 'const'); $('rule-road').classList.toggle('active', r === 'road'); updateSweep(); };
  $('rule-const').addEventListener('click', () => rule('const'));
  $('rule-road').addEventListener('click', () => rule('road'));

  /* ---------- play ---------- */
  const simEnd = () => (sim ? sim.t[sim.t.length - 1] : 1);
  const setPlay = () => { $('btn-play').textContent = playing ? '❚❚ Pause' : '▶ Play'; };
  $('btn-play').addEventListener('click', () => {
    if (!playing && state.t >= simEnd() - 1e-6) state.t = 0;
    playing = !playing; setPlay(); lastFrame = performance.now(); if (playing) requestAnimationFrame(tick);
  });
  function tick(now) {
    if (!playing) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000); lastFrame = now;
    state.t += dt * 0.4;                                   // 0.4 × real time
    if (state.t >= simEnd()) { state.t = simEnd(); playing = false; setPlay(); }
    $('in-time').value = Math.round(state.t / simEnd() * 1000);
    showTime(); drawSide(); drawTime();
    if (playing) requestAnimationFrame(tick);
  }
  const showTime = () => { $('o-time').textContent = fmt(state.t, 2) + ' s (0.4 × slow motion)'; };

  /* ---------- update ---------- */
  const veh = () => M.VEHICLES[state.veh].p;
  const obst = () => ({ hh: state.H / 2, L: state.L, v: state.v, sign: state.sign });
  function show1324() {
    $('o-h1324').value = fmt(M.heightFromRoad(ROADS[state.road].Phi, state.L) * 1000, 1) + ' mm  (2ĥ = ' + fmt(2 * M.heightFromRoad(ROADS[state.road].Phi, state.L) * 1000, 1) + ' mm)';
  }
  function update() {
    const p = veh(), o = obst();
    sim = M.simulate(p, o, { sample: 0.002 });
    state.t = Math.min(state.t, simEnd());
    $('in-time').value = Math.round(state.t / simEnd() * 1000);
    const pk = sim.peaks, ch = sim.ch, f = M.exciteHz(o);
    const Fmin = p.Fzstat + pk.Fmin;
    V.verdict('v-wheel', pk.wheelContact ? 'pass' : 'fail', pk.wheelContact ? 'ON ROAD' : 'LIFTS OFF',
      'lowest wheel load ' + fmt(Fmin, 0) + ' N of ' + fmt(p.Fzstat, 0));
    const a3min = p.m3 > 0 ? pk.a3min : pk.a2min;
    V.verdict('v-seat', pk.seated ? 'pass' : 'fail', pk.seated ? 'SEATED' : 'LIFTS OFF',
      'lowest z̈' + (p.m3 > 0 ? '3' : '2') + ' = ' + fmt(a3min, 1) + ' m/s² (limit −g)');
    const nat = [['ν1 wheel', ch.f1], ['ν2 body', ch.f2], ['ν3 seat', ch.f3]].filter((x) => isFinite(x[1]));
    const near = nat.reduce((a, b) => (Math.abs(Math.log(b[1] / f)) < Math.abs(Math.log(a[1] / f)) ? b : a));
    V.verdict('v-freq', 'info', fmt(f, 2) + ' Hz', 'nearest ' + near[0] + ' ' + fmt(near[1], 2) + ' Hz · pass ' + fmt(o.L / o.v * 1000, 0) + ' ms');
    V.verdict('v-peak', 'info', fmt((p.m3 > 0 ? pk.a3abs : pk.a2abs) / M.G, 2) + ' g',
      'body |z̈2| ' + fmt(pk.a2abs, 1) + ' m/s² · |Fdyn| ' + fmt(pk.Fabs, 0) + ' N');
    $('tbl-veh').innerHTML = [
      ['Masses m1 · m2 · m3', `${p.m1} · ${p.m2} · ${p.m3} kg`],
      ['Springs c1 · c2 · c3', `${fmt(p.c1 / 1000, 1)} · ${fmt(p.c2 / 1000, 1)} · ${fmt(p.c3 / 1000, 1)} kN/m`],
      ['Dampers k2 · k3', `${p.k2} · ${p.k3} Ns/m`],
      ['Static wheel load Fzstat', `${p.Fzstat} N`],
      ['ν1/2π · ν2/2π · ν3/2π', `${fmt(ch.f1, 2)} · ${fmt(ch.f2, 2)} · ${isFinite(ch.f3) ? fmt(ch.f3, 2) : '—'} Hz`],
      ['Body damping ratio D2', fmt(ch.D2, 3)]
    ].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('');
    show1324(); showTime();
    drawSide(); drawTime();
  }

  /* ---------- FIG. 1 · side view ---------- */
  function spring(g, x, y1, y2, n, wd) {
    const seg = (y2 - y1) / (n * 2 + 2);
    g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y1 + seg);
    for (let i = 0; i < n * 2; i++) g.lineTo(x + (i % 2 ? -wd : wd), y1 + seg * (i + 1.5));
    g.lineTo(x, y2 - seg); g.lineTo(x, y2); g.stroke();
  }
  function damper(g, x, y1, y2) {
    const m = (y1 + y2) / 2;
    g.beginPath(); g.moveTo(x, y1); g.lineTo(x, m + 4); g.moveTo(x - 6, m - 8); g.lineTo(x - 6, m + 8); g.lineTo(x + 6, m + 8); g.lineTo(x + 6, m - 8);
    g.moveTo(x - 4, m + 4); g.lineTo(x + 4, m + 4); g.moveTo(x, m + 8); g.lineTo(x, y2); g.stroke();
  }
  function sampleAt(arr, t) {
    if (!sim) return 0;
    const i = Math.min(sim.t.length - 1, Math.max(0, Math.round(t / (sim.t[1] - sim.t[0]))));
    return arr[i];
  }
  function drawSide() {
    const c = V.setup($('fig-side')); if (!c || !sim) return;
    const { g, w, h, C } = c, p = veh(), o = obst();
    const t = state.t, s = o.v * (t - sim.tPre);                 // contact point along the obstacle
    const win = Math.max(2.6 * o.L, 6), kx = w / win;
    const amp = Math.max(o.hh * 2, 0.01), ky = Math.min(900, 46 / amp);
    $('o-scale').textContent = 'vertical ×' + fmt(ky / kx, 0) + ' against horizontal';
    const cx = w * 0.42, ground = h - 54;
    const road = (x) => M.obstacle(x / o.v, o);                    // profile over distance
    // road
    g.fillStyle = C.fill; g.strokeStyle = C.ink; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(0, h);
    for (let X = 0; X <= w; X += 2) { const d = s + (X - cx) / kx; g.lineTo(X, ground - road(d) * ky); }
    g.lineTo(w, h); g.closePath(); g.fill();
    g.beginPath();
    for (let X = 0; X <= w; X += 2) { const d = s + (X - cx) / kx; const y = ground - road(d) * ky; X ? g.lineTo(X, y) : g.moveTo(X, y); }
    g.stroke();
    // displacements (exaggerated by the same vertical factor as the road)
    const z1 = sampleAt(sim.z1, t), z2 = sampleAt(sim.z2, t), z3 = sampleAt(sim.z3, t), F = sampleAt(sim.F, t);
    const lift = p.Fzstat + F < 0;
    const sc = Math.min(1, (ground - 24) / 250);              // stack fits short canvases
    const R = 26 * sc, yW = ground - R - z1 * ky, yBody = ground - R - 92 * sc - z2 * ky;
    // wheel
    g.strokeStyle = lift ? C.fail : C.ink; g.lineWidth = 2;
    g.beginPath(); g.arc(cx, yW, R, 0, 2 * Math.PI); g.stroke();
    g.beginPath(); g.arc(cx, yW, R * 0.45, 0, 2 * Math.PI); g.stroke();
    // suspension: spring + damper wheel → body
    g.strokeStyle = C.soft; g.lineWidth = 1.4;
    spring(g, cx - 14, yW - R * 0.45, yBody + 16, 5, 8);
    damper(g, cx + 16, yW - R * 0.45, yBody + 16);
    // body block
    const bw = Math.min(260, w * 0.5);
    g.fillStyle = C.fill; g.strokeStyle = C.ink; g.lineWidth = 1.6;
    g.fillRect(cx - bw / 2, yBody - 10, bw, 26); g.strokeRect(cx - bw / 2, yBody - 10, bw, 26);
    // seat spring + damper body → seat
    const yS = yBody - 66 - (z3 - z2) * ky;
    if (p.m3 > 0) {
      g.strokeStyle = C.soft; g.lineWidth = 1.4;
      spring(g, cx - 10, yBody - 10, yS + 10, 4, 6);
      damper(g, cx + 14, yBody - 10, yS + 10);
      g.fillStyle = C.accentSoft; g.strokeStyle = C.accent; g.lineWidth = 1.6;
      g.fillRect(cx - 34, yS - 6, 68, 16); g.strokeRect(cx - 34, yS - 6, 68, 16);
      g.beginPath(); g.arc(cx, yS - 26, 10, 0, 2 * Math.PI); g.stroke();
      g.beginPath(); g.moveTo(cx, yS - 16); g.lineTo(cx, yS - 6); g.stroke();
    }
    // labels
    g.font = V.font(11); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = C.soft;
    const lx = cx + bw / 2 + 12;
    g.fillText('body z2 ' + fmt(z2 * 1000, 1) + ' mm', lx, yBody + 3);
    if (p.m3 > 0) g.fillText('seat z3 ' + fmt(z3 * 1000, 1) + ' mm', cx + 44, yS + 2);
    g.fillText('wheel z1 ' + fmt(z1 * 1000, 1) + ' mm', cx + R + 24, yW);
    V.tag(g, C, 'F = ' + fmt(p.Fzstat + F, 0) + ' N', cx, ground + 22, lift ? C.fail : C.accent, 'center');
    g.fillStyle = C.dim; g.textAlign = 'right'; g.font = V.font(10);
    g.fillText('travel →  v = ' + fmt(o.v * 3.6, 0) + ' km/h', w - 10, h - 12);
  }

  /* ---------- FIG. 2 · time histories ---------- */
  function drawTime() {
    const c = V.setup($('fig-time'), false); if (!c || !sim) return;
    const { w, h, C } = c, p = veh();
    const ser = (arr, k = 1) => sim.t.map((t, i) => [t, arr[i] * k]);
    const x = [0, simEnd()], gap = 6, hh = (h - 2 * gap) / 3;
    const vl = [{ x: state.t, color: C.accent, dash: [2, 3] }];
    const s1 = [{ pts: ser(sim.h, 1000), color: C.ink, width: 1.6, label: 'road h' }, { pts: ser(sim.z1, 1000), color: C.slate, label: 'wheel z1' },
      { pts: ser(sim.z2, 1000), color: C.ochre, label: 'body z2' }];
    if (p.m3 > 0) s1.push({ pts: ser(sim.z3, 1000), color: C.emerald, dash: [6, 3], label: 'seat z3' });
    V.chart(c, { x: 0, y: 0, w, h: hh }, { x, y: V.range(s1.map((s) => s.pts), { zero: true }), title: 'a · travel', ylabel: 'mm', series: s1, vlines: vl });
    const sF = [{ pts: ser(sim.F), color: C.ochre, label: 'Fdyn' }];
    const yF = V.range([sF[0].pts, [[0, -p.Fzstat * 1.05]]], { zero: true });
    V.chart(c, { x: 0, y: hh + gap, w, h: hh }, { x, y: yF, title: 'b · dynamic wheel load', ylabel: 'N', series: sF, vlines: vl,
      hlines: [{ y: -p.Fzstat, color: C.fail, label: '−Fzstat = −' + p.Fzstat + ' N · wheel lifts off' }] });
    const sA = [{ pts: ser(sim.a2), color: C.ochre, label: 'body z̈2' }];
    if (p.m3 > 0) sA.push({ pts: ser(sim.a3), color: C.emerald, dash: [6, 3], label: 'seat z̈3' });
    const yA = V.range([...sA.map((s) => s.pts), [[0, -M.G * 1.05]]], { zero: true });
    V.chart(c, { x: 0, y: 2 * (hh + gap), w, h: hh }, { x, y: yA, title: 'c · acceleration', ylabel: 'm/s²', xlabel: 't [s]', series: sA, vlines: vl,
      hlines: [{ y: -M.G, color: C.fail, label: '−g · occupant lifts off' }, { y: M.G, color: C.dim }] });
  }

  /* ---------- FIG. 3 · sweep ---------- */
  let sweepTimer = 0;
  function updateSweep() {
    clearTimeout(sweepTimer);
    sweepTimer = setTimeout(() => {
      const p = M.VEHICLES[state.swVeh].p, freqs = [];
      for (let i = 0; i <= 44; i++) freqs.push(0.5 * Math.pow(60, i / 44));
      const rule = state.swRule === 'road' ? { kind: 'road', Phi: ROADS[state.swRoad].Phi } : { kind: 'const', hh: state.swH / 2 };
      sweepRes = { p, rows: M.sweep(p, state.swV, rule, freqs), ch: M.characteristics(p) };
      const best = (k) => sweepRes.rows.reduce((a, b) => (b[k] > a[k] ? b : a));
      const bF = best('F'), b3 = best(p.m3 > 0 ? 'a3' : 'a2');
      V.verdict('v-swF', 'info', fmt(bF.f, 1) + ' Hz', fmt(bF.F / p.Fzstat * 100, 0) + ' % of Fzstat · L = ' + fmt(bF.L, 2) + ' m');
      V.verdict('v-sw3', 'info', fmt(b3.f, 1) + ' Hz', fmt(p.m3 > 0 ? b3.a3 : b3.a2, 1) + ' m/s² · L = ' + fmt(b3.L, 2) + ' m');
      const bad = sweepRes.rows.filter((r) => !r.wheelContact || !r.seated);
      V.verdict('v-swOK', bad.length ? 'warn' : 'pass', bad.length ? bad.length + ' of ' + freqs.length : 'ALL',
        bad.length ? 'points outside the linear model (red)' : 'wheel on road and occupant seated everywhere');
      drawSweep();
    }, 60);
  }
  function drawSweep() {
    const c = V.setup($('fig-sweep'), false); if (!c || !sweepRes) return;
    const { w, h, C } = c, { rows, ch, p } = sweepRes;
    const x = [0.5, 30], hh = (h - 6) / 2;
    const vl = [{ x: ch.f1, color: C.slate, label: 'ν1' }, { x: ch.f2, color: C.ochre, label: 'ν2' }];
    if (isFinite(ch.f3)) vl.push({ x: ch.f3, color: C.emerald, label: 'ν3' });
    const bad = rows.filter((r) => !r.wheelContact || !r.seated);
    const sF = [{ pts: rows.map((r) => [r.f, r.F / p.Fzstat * 100]), color: C.accent, label: 'max |Fdyn| / Fzstat' },
      { pts: [], marks: bad.map((r) => [r.f, r.F / p.Fzstat * 100]), markColor: C.fail }];
    V.chart(c, { x: 0, y: 0, w, h: hh }, { logx: true, x, y: V.range([sF[0].pts, [[1, 0]]], { zero: true }), title: 'a · wheel load swing', ylabel: '% of Fzstat',
      series: sF, vlines: vl, hlines: [{ y: 100, color: C.fail, label: '100 % · lift-off possible' }] });
    const sA = [{ pts: rows.map((r) => [r.f, r.a2]), color: C.ochre, label: 'max |z̈2| body' }];
    if (p.m3 > 0) sA.push({ pts: rows.map((r) => [r.f, r.a3]), color: C.emerald, dash: [6, 3], label: 'max |z̈3| seat' });
    sA.push({ pts: [], marks: bad.map((r) => [r.f, p.m3 > 0 ? r.a3 : r.a2]), markColor: C.fail });
    V.chart(c, { x: 0, y: hh + 6, w, h: hh }, { logx: true, x, y: V.range(sA.filter((s) => s.pts.length).map((s) => s.pts), { zero: true }), title: 'b · acceleration peaks',
      ylabel: 'm/s²', xlabel: 'excitation ω/2π = v/L [Hz]', series: sA, vlines: vl, hlines: [{ y: M.G, color: C.fail, label: 'g' }] });
  }

  /* ---------- checks table ---------- */
  function renderChecks() {
    const rows = window.SpeedBumpChecks.run(M);
    const minus = (s) => String(s).replace(/-(?=\d)/g, '−');
    $('tbl-checks').innerHTML = '<tr><th>Check</th><td>Book</td><td>Model</td><td>Result</td></tr>' + rows.map((r) =>
      `<tr><th>${r.name}</th><td>${minus(r.book)}</td><td>${minus(r.model)}</td><td>${r.kind === 'deviation'
        ? '<span class="chip warn">deviation</span>' : r.ok ? '<span class="chip ok">pass</span>' : '<span class="chip fail">fail</span>'}</td></tr>`).join('');
  }

  V.tabs((name) => { if (name === 'drive') { drawSide(); drawTime(); } if (name === 'sweep') { if (!sweepRes) updateSweep(); else drawSweep(); } if (name === 'model' && !$('tbl-checks').innerHTML) renderChecks(); });
  V.onResize(() => { drawSide(); drawTime(); drawSweep(); });
  syncAll();
  update();
  if (document.getElementById('view-sweep').classList.contains('active')) updateSweep();
  if (document.getElementById('view-model').classList.contains('active')) renderChecks();
})();
