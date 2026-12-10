/* ==========================================================================
   PC-506 Crystal Plasticity Explorer · UI & Chart Controller
   Strictly Design Freeze v1.0: reads all chart colours from CSS tokens,
   uses "Iosevka Charon Mono" (never VT323) on canvas, redraws on resize.
   ========================================================================== */
(function () {
  'use strict';

  const M = window.PC506Model;
  let DATA = null;

  const state = {
    activeTab: 'conv',
    convSeriesId: 'va_cal_comp',
    convNsubIdx: 6,
    showGhost16: true,
    cohortCaseId: 'v3_rev8_ca_trans_tension',
    cohortHcut: 4443
  };

  const charts = {
    kmConv: null,
    convCurve: null,
    cohortKm: null,
    cohortBars: null
  };

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function palette() {
    return {
      accent: cssVar('--accent'),
      ok: cssVar('--st-ok'),
      warn: cssVar('--st-warn'),
      fail: cssVar('--st-fail'),
      info: cssVar('--st-info'),
      ink: cssVar('--draw-ink') || cssVar('--text-main'),
      muted: cssVar('--text-muted'),
      dim: cssVar('--text-dim'),
      grid: cssVar('--draw-grid') || cssVar('--border-soft'),
      paper: cssVar('--draw-paper') || cssVar('--bg-app'),
      panel: cssVar('--bg-card-solid')
    };
  }

  function hexToRgba(colorStr, alpha) {
    const c = colorStr.trim();
    if (c.startsWith('#') && (c.length === 7 || c.length === 4)) {
      let r, g, b;
      if (c.length === 7) {
        r = parseInt(c.slice(1, 3), 16);
        g = parseInt(c.slice(3, 5), 16);
        b = parseInt(c.slice(5, 7), 16);
      } else {
        r = parseInt(c[1] + c[1], 16);
        g = parseInt(c[2] + c[2], 16);
        b = parseInt(c[3] + c[3], 16);
      }
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return c;
  }

  function chartFont(size) {
    return { family: '"Iosevka Charon Mono", monospace', size: size || 11 };
  }

  function setActiveTab(tabId) {
    state.activeTab = tabId;
    document.querySelectorAll('.tab-btn').forEach(btn => {
      const active = btn.dataset.tab === tabId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.exp-tab-panel').forEach(panel => {
      panel.hidden = panel.id !== `panel-${tabId}`;
    });
    if (DATA) {
      if (tabId === 'conv') renderConvTab();
      if (tabId === 'cohort') renderCohortTab();
    }
  }

  function getSeries() {
    return DATA.refinement_series.find(s => s.id === state.convSeriesId) || DATA.refinement_series[0];
  }

  function getCohortCase() {
    return DATA.cohorts_rev12.find(c => c.id === state.cohortCaseId) || DATA.cohorts_rev12[0];
  }

  /* ========================= TAB 1: CONVERGENCE ========================= */
  function buildConvControls() {
    const bar = document.getElementById('conv-series-bar');
    bar.innerHTML = '';
    for (const s of DATA.refinement_series) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'exp-seg-btn' + (s.id === state.convSeriesId ? ' is-active' : '');
      btn.textContent = s.label;
      btn.addEventListener('click', () => {
        state.convSeriesId = s.id;
        state.convNsubIdx = s.runs.length - 1;
        buildConvControls();
        renderConvTab();
      });
      bar.appendChild(btn);
    }

    const s = getSeries();
    const slider = document.getElementById('ctrl-nsub');
    slider.min = 0;
    slider.max = String(s.runs.length - 1);
    if (state.convNsubIdx >= s.runs.length) state.convNsubIdx = s.runs.length - 1;
    slider.value = String(state.convNsubIdx);

    const ticks = document.getElementById('nsub-ticks');
    ticks.innerHTML = '';
    for (const r of s.runs) {
      const sp = document.createElement('span');
      sp.textContent = String(r.n_sub);
      ticks.appendChild(sp);
    }
  }

  function renderConvTab() {
    const s = getSeries();
    const r = s.runs[state.convNsubIdx];
    const r16 = s.runs[0];
    const stats = M.computeSurvivalStats(r.events, s.H, DATA.meta.n_grains);
    const shiftVs16 = M.relativeShiftPct(r16.midpoint, stats.midpoint);

    document.getElementById('val-nsub').textContent = `${r.n_sub.toLocaleString('en-US')} substeps`;
    const clsChip = document.getElementById('conv-class-chip');
    if (s.converged_all) {
      clsChip.className = 'chip ok';
      clsChip.textContent = `CONVERGED @ n_sub = ${s.finest_n_sub}`;
    } else {
      clsChip.className = 'chip warn';
      clsChip.textContent = `NUMERICAL SENSITIVITY (finest n_sub = ${s.finest_n_sub})`;
    }

    // KPI 1: Midpoint
    document.getElementById('kpi-conv-mid').textContent =
      stats.midpoint !== null ? `${M.formatNumber(stats.midpoint, 1)} cyc` : 'Censored';
    const ratioCutoff = stats.midpoint && s.opara_cutoff ? (stats.midpoint / s.opara_cutoff) : null;
    const ratioPaper = stats.midpoint && s.paper_nf ? (stats.midpoint / s.paper_nf) : null;
    let sub1 = `${stats.crossed}/64 grains crossed by H = ${s.H.toLocaleString('en-US')}`;
    if (ratioCutoff !== null) sub1 += ` · ${ratioCutoff.toFixed(3)}× cutoff`;
    if (ratioPaper !== null) sub1 += ` · ${ratioPaper.toFixed(3)}× N_f`;
    document.getElementById('kpi-conv-mid-sub').textContent = sub1;

    // KPI 2: Shift vs n_sub = 16
    const shiftCard = document.getElementById('kpi-conv-shift-card');
    document.getElementById('kpi-conv-shift').textContent =
      state.convNsubIdx === 0 ? '0.00% (Baseline)' : M.formatSignedPct(shiftVs16, 2);
    shiftCard.className = 'exp-kpi' + (Math.abs(shiftVs16 || 0) > 10 ? ' is-warn' : '');
    document.getElementById('kpi-conv-shift-sub').textContent =
      `n_sub = 16 baseline: ${M.formatNumber(r16.midpoint, 1)} cyc`;

    // KPI 3: Exact quantiles
    document.getElementById('kpi-conv-q').textContent =
      `${M.formatNumber(stats.rank32, 0)} / ${M.formatNumber(stats.N10, 0)} cyc`;
    document.getElementById('kpi-conv-q-sub').textContent =
      `KM median (r32) · N10 (r7) · r33 = ${M.formatNumber(stats.rank33, 0)}`;

    // KPI 4: Doubling step
    const dblCard = document.getElementById('kpi-conv-dbl-card');
    if (state.convNsubIdx === 0) {
      dblCard.className = 'exp-kpi';
      document.getElementById('kpi-conv-dbl').textContent = 'Coarse Baseline';
      document.getElementById('kpi-conv-dbl-sub').textContent = 'Advance slider to compare against n_sub / 2';
    } else {
      const prev = s.runs[state.convNsubIdx - 1];
      const prevStats = M.computeSurvivalStats(prev.events, s.H, DATA.meta.n_grains);
      const dbl = M.evaluateDoublingPair(prevStats, stats, DATA.meta.central_tol_pct, DATA.meta.n10_tol_pct);
      dblCard.className = 'exp-kpi ' + (dbl.meetsAll ? 'is-ok' : 'is-warn');
      document.getElementById('kpi-conv-dbl').textContent = dbl.meetsAll ? 'PASS (Meets Limits)' : 'EXCEEDS TOL';
      document.getElementById('kpi-conv-dbl-sub').textContent =
        `${prev.n_sub}→${r.n_sub}: Δmid ${M.formatSignedPct(dbl.changePct.midpoint, 2)} · ΔN10 ${M.formatSignedPct(dbl.changePct.N10, 2)}`;
    }

    document.getElementById('km-horizon-chip').textContent = `H = ${s.H.toLocaleString('en-US')} cyc`;
    renderKmConvChart(s, r, r16);
    renderConvCurveChart(s, r);
  }

  function renderKmConvChart(series, run, run16) {
    const P = palette();
    const kmActive = M.buildKaplanMeierCurve(run.events, series.H, DATA.meta.n_grains);
    const datasets = [
      {
        label: `n_sub = ${run.n_sub} (${run.crossed}/64 crossed)`,
        data: kmActive,
        borderColor: P.accent,
        backgroundColor: hexToRgba(P.accent, 0.12),
        borderWidth: 2.4,
        stepped: false,
        pointRadius: 0,
        fill: true
      }
    ];

    if (state.showGhost16 && run.n_sub !== 16) {
      datasets.push({
        label: `n_sub = 16 baseline (${run16.crossed}/64 crossed)`,
        data: M.buildKaplanMeierCurve(run16.events, series.H, DATA.meta.n_grains),
        borderColor: P.warn,
        borderWidth: 1.8,
        borderDash: [6, 4],
        pointRadius: 0,
        fill: false
      });
    }

    // Horizontal S = 0.50 line
    datasets.push({
      label: 'S = 0.50 (Rank 32 KM median)',
      data: [{ x: 0, y: 0.5 }, { x: series.H, y: 0.5 }],
      borderColor: P.dim,
      borderWidth: 1.2,
      borderDash: [3, 3],
      pointRadius: 0,
      fill: false
    });

    // Vertical OPARA record cutoff if inside horizon
    if (series.opara_cutoff && series.opara_cutoff <= series.H) {
      datasets.push({
        label: `OPARA-830 cutoff (${series.opara_cutoff.toLocaleString('en-US')})`,
        data: [{ x: series.opara_cutoff, y: 0 }, { x: series.opara_cutoff, y: 1 }],
        borderColor: P.ok,
        borderWidth: 1.5,
        borderDash: [4, 4],
        pointRadius: 0,
        fill: false
      });
    }

    const ctx = document.getElementById('chart-km-conv').getContext('2d');
    if (charts.kmConv) charts.kmConv.destroy();
    charts.kmConv = new Chart(ctx, {
      type: 'scatter',
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        showLine: true,
        plugins: {
          legend: {
            labels: { color: P.muted, font: chartFont(10.5), boxWidth: 14 }
          },
          tooltip: {
            backgroundColor: P.panel,
            titleColor: P.ink,
            bodyColor: P.muted,
            borderColor: P.grid,
            borderWidth: 1,
            titleFont: chartFont(11),
            bodyFont: chartFont(10.5),
            callbacks: {
              label: (item) => `${item.dataset.label}: N = ${Math.round(item.parsed.x).toLocaleString('en-US')}, Ŝ = ${(item.parsed.y * 100).toFixed(1)}%`
            }
          }
        },
        scales: {
          x: {
            type: 'linear',
            min: 0,
            max: series.H,
            title: { display: true, text: 'Cycles N', color: P.muted, font: chartFont(11) },
            ticks: { color: P.dim, font: chartFont(10.5) },
            grid: { color: P.grid }
          },
          y: {
            min: 0,
            max: 1.0,
            title: { display: true, text: 'Survival Fraction Ŝ(N)', color: P.muted, font: chartFont(11) },
            ticks: {
              stepSize: 0.2,
              color: P.dim,
              font: chartFont(10.5),
              callback: (v) => `${Math.round(v * 100)}%`
            },
            grid: { color: P.grid }
          }
        }
      }
    });

    const note = document.getElementById('km-conv-note');
    const paperTxt = series.paper_nf ? ` · Szlosarek Table 3 / p.624 N_f = ${series.paper_nf.toLocaleString('en-US')} cyc` : ' · Paper N_f unreported for tension transition';
    note.textContent = `${series.label} · OPARA-830 record cutoff = ${series.opara_cutoff.toLocaleString('en-US')} cyc${paperTxt}.`;
  }

  function renderConvCurveChart(series, activeRun) {
    const P = palette();
    const labels = series.runs.map(r => String(r.n_sub));
    const mids = series.runs.map(r => r.midpoint);
    const n10s = series.runs.map(r => r.N10);
    const activeRadii = series.runs.map(r => (r.n_sub === activeRun.n_sub ? 6.5 : 3.5));

    const ctx = document.getElementById('chart-conv-curve').getContext('2d');
    if (charts.convCurve) charts.convCurve.destroy();
    charts.convCurve = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Central-Pair Midpoint ½(r32+r33)',
            data: mids,
            borderColor: P.accent,
            backgroundColor: P.accent,
            borderWidth: 2.3,
            pointRadius: activeRadii,
            tension: 0.15
          },
          {
            label: 'Early Tail N10 (Rank 7)',
            data: n10s,
            borderColor: P.ok,
            backgroundColor: P.ok,
            borderWidth: 1.8,
            borderDash: [5, 3],
            pointRadius: activeRadii,
            tension: 0.15
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { labels: { color: P.muted, font: chartFont(10.5), boxWidth: 14 } },
          tooltip: {
            backgroundColor: P.panel,
            titleColor: P.ink,
            bodyColor: P.muted,
            borderColor: P.grid,
            borderWidth: 1,
            titleFont: chartFont(11),
            bodyFont: chartFont(10.5)
          }
        },
        scales: {
          x: {
            title: { display: true, text: 'Substeps per cycle (n_sub)', color: P.muted, font: chartFont(11) },
            ticks: { color: P.dim, font: chartFont(10.5) },
            grid: { color: P.grid }
          },
          y: {
            title: { display: true, text: 'Simulated Grain-Threshold Cycles', color: P.muted, font: chartFont(11) },
            ticks: { color: P.dim, font: chartFont(10.5) },
            grid: { color: P.grid }
          }
        }
      }
    });

    const first = series.runs[0];
    const last = series.runs[series.runs.length - 1];
    const totalShift = M.relativeShiftPct(first.midpoint, last.midpoint);
    document.getElementById('conv-curve-note').textContent =
      `n_sub ${first.n_sub} → ${last.n_sub}: midpoint ${M.formatNumber(first.midpoint, 1)} → ${M.formatNumber(last.midpoint, 1)} cyc (${M.formatSignedPct(totalShift, 2)}) with frozen parameters.`;
  }

  function renderCaResidualsTable() {
    const tbody = document.getElementById('tbody-ca-residuals');
    const agg = DATA.ca_residuals.aggregate;
    document.getElementById('ca-rmse-chip').textContent =
      `5-Amp log10 RMSE: ${agg.explicit_nsub16_log10_rmse.toFixed(4)} → ${agg.finest_log10_rmse.toFixed(4)}`;

    tbody.innerHTML = '';
    for (const r of DATA.ca_residuals.rows) {
      const tr = document.createElement('tr');
      const isConv = r.classification === 'converged';
      tr.innerHTML = `
        <td><strong>${r.eps_a_pct.toFixed(1)}%</strong></td>
        <td>${r.table3_nf.toLocaleString('en-US')}</td>
        <td>${r.opara_cutoff.toLocaleString('en-US')}</td>
        <td>${M.formatNumber(r.proj_nsub16_mid, 1)}</td>
        <td>${M.formatNumber(r.exp_nsub16_mid, 1)} (${M.formatSignedPct(r.exp_nsub16_err_pct, 2)})</td>
        <td>${M.formatNumber(r.exp_nsub32_mid, 1)} (${M.formatSignedPct(r.exp_nsub32_shift_pct, 1)})</td>
        <td>n=${r.finest_n_sub}: <strong>${M.formatNumber(r.finest_mid, 1)}</strong> (${M.formatSignedPct(r.finest_shift_pct, 1)})</td>
        <td><span class="chip ${isConv ? 'ok' : 'warn'}">${isConv ? 'CONVERGED' : 'SENSITIVITY'}</span></td>
      `;
      tbody.appendChild(tr);
    }
  }

  /* ========================= TAB 2: 5-SEED COHORT ======================= */
  function buildCohortControls() {
    const bar = document.getElementById('cohort-case-bar');
    bar.innerHTML = '';
    for (const c of DATA.cohorts_rev12) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'exp-seg-btn' + (c.id === state.cohortCaseId ? ' is-active' : '');
      btn.textContent = c.label;
      btn.addEventListener('click', () => {
        state.cohortCaseId = c.id;
        state.cohortHcut = Math.min(c.opara_cutoff || c.H, c.H);
        buildCohortControls();
        renderCohortTab();
      });
      bar.appendChild(btn);
    }

    const c = getCohortCase();
    const slider = document.getElementById('ctrl-hcut');
    const minCut = Math.max(500, Math.round(c.H * 0.25));
    slider.min = String(minCut);
    slider.max = String(c.H);
    if (state.cohortHcut < minCut || state.cohortHcut > c.H) {
      state.cohortHcut = Math.min(c.opara_cutoff || c.H, c.H);
    }
    slider.value = String(state.cohortHcut);

    const ticks = document.getElementById('hcut-ticks');
    ticks.innerHTML = `<span>${minCut.toLocaleString('en-US')}</span><span>OPARA cutoff: ${(c.opara_cutoff || c.H).toLocaleString('en-US')}</span><span>Full H: ${c.H.toLocaleString('en-US')}</span>`;

    const snapCutBtn = document.getElementById('btn-snap-cutoff');
    snapCutBtn.textContent = `OPARA Record Cutoff (${Math.min(c.opara_cutoff || c.H, c.H).toLocaleString('en-US')})`;
    document.getElementById('btn-snap-horizon').textContent = `Full Horizon H (${c.H.toLocaleString('en-US')})`;
  }

  function renderCohortTab() {
    const c = getCohortCase();
    const hCut = state.cohortHcut;
    document.getElementById('val-hcut').textContent = `${hCut.toLocaleString('en-US')} cycles`;
    document.getElementById('coh-nsub-chip').textContent = `n_sub = ${c.n_sub_pair[0]} → ${c.n_sub_pair[1]}`;

    const passChip = document.getElementById('cohort-pass-chip');
    const allPass = c.doubling_counts.meets === 5;
    passChip.className = 'chip ' + (allPass ? 'ok' : 'warn');
    passChip.textContent = `${c.doubling_counts.meets}/5 COHORTS MEET LIMITS`;

    // Compute live stats at H_cut across all 5 seeds
    const live = c.seeds.map(s => {
      const stCut = M.computeSurvivalStats(s.fine_events, hCut, DATA.meta.n_grains);
      const stFull = M.computeSurvivalStats(s.fine_events, c.H, DATA.meta.n_grains);
      const stCoarse = M.computeSurvivalStats(s.coarse_events, c.H, DATA.meta.n_grains);
      const dbl = M.evaluateDoublingPair(stCoarse, stFull, DATA.meta.central_tol_pct, DATA.meta.n10_tol_pct);
      return { seedObj: s, stCut, stFull, stCoarse, dbl };
    });

    const obsMids = live.map(x => x.stCut.midpoint).filter(v => v !== null);
    const censCount = 5 - obsMids.length;
    const spreadCut = M.computeSpread(obsMids);

    // KPI 1: Doubling limits
    const passCard = document.getElementById('kpi-coh-pass-card');
    passCard.className = 'exp-kpi ' + (allPass ? 'is-ok' : 'is-warn');
    document.getElementById('kpi-coh-pass').textContent = `${c.doubling_counts.meets} / 5 Seeds`;
    document.getElementById('kpi-coh-pass-sub').textContent =
      `${c.n_sub_pair[0]}→${c.n_sub_pair[1]} substeps · H = ${c.H.toLocaleString('en-US')} cyc`;

    // KPI 2: Range at H_cut
    if (spreadCut.n > 0) {
      document.getElementById('kpi-coh-range').textContent =
        `${M.formatNumber(spreadCut.min, 1)}–${M.formatNumber(spreadCut.max, 1)}`;
      document.getElementById('kpi-coh-range-sub').textContent =
        `${spreadCut.n}/5 observed · SD = ${M.formatNumber(spreadCut.sampleSd, 1)} cyc (Full H SD: ${M.formatNumber(c.fine_midpoint_sd, 1)})`;
    } else {
      document.getElementById('kpi-coh-range').textContent = 'All Censored';
      document.getElementById('kpi-coh-range-sub').textContent = 'No seed reaches rank 33 by H_cut';
    }

    // KPI 3: Censored count
    const censCard = document.getElementById('kpi-coh-cens-card');
    censCard.className = 'exp-kpi ' + (censCount > 0 ? 'is-warn' : 'is-ok');
    document.getElementById('kpi-coh-cens').textContent = `${censCount} / 5 Censored`;
    const censSeeds = live.filter(x => x.stCut.midpoint === null).map(x => x.seedObj.seed);
    document.getElementById('kpi-coh-cens-sub').textContent =
      censCount > 0 ? `Censored seeds: ${censSeeds.join(', ')} (rank 33 > H_cut)` : 'All 5 seeds observe both central crossings';

    // KPI 4: Stress metric across 5 seeds
    const stressVals = c.seeds
      .map(s => s.fine_stress.VA_sigma_m_1001_1400_RMSE_MPa ?? s.fine_stress.CA_sigma_a_241_250_MPa)
      .filter(v => v !== undefined && v !== null);
    const spStress = M.computeSpread(stressVals);
    const isVa = c.history.startsWith('trans_');
    document.getElementById('kpi-coh-stress').textContent =
      spStress.n > 0 ? `${M.formatNumber(spStress.min, 1)}–${M.formatNumber(spStress.max, 1)} MPa` : '—';
    document.getElementById('kpi-coh-stress-sub').textContent =
      isVa ? 'Post-drop mean-stress RMSE (cyc 1,001–1,400)' : 'Stabilized CA stress amplitude (cyc 241–250)';

    renderCohortKmChart(c, live, hCut);
    renderCohortBarChart(c, live);
    renderCohortTable(c, live, hCut);
  }

  function renderCohortKmChart(caseObj, live, hCut) {
    const P = palette();
    const seedColors = [P.accent, P.ok, P.warn, P.info, P.fail];
    const datasets = live.map((item, idx) => ({
      label: `Seed ${item.seedObj.seed} (${item.stCut.crossed}/64 @ H_cut)`,
      data: M.buildKaplanMeierCurve(item.seedObj.fine_events, caseObj.H, DATA.meta.n_grains),
      borderColor: seedColors[idx % seedColors.length],
      borderWidth: 2.0,
      pointRadius: 0,
      fill: false
    }));

    datasets.push({
      label: `H_cut = ${hCut.toLocaleString('en-US')} cyc`,
      data: [{ x: hCut, y: 0 }, { x: hCut, y: 1 }],
      borderColor: P.ink,
      borderWidth: 1.8,
      borderDash: [5, 4],
      pointRadius: 0,
      fill: false
    });

    datasets.push({
      label: 'S = 0.50 (Rank 32)',
      data: [{ x: 0, y: 0.5 }, { x: caseObj.H, y: 0.5 }],
      borderColor: P.dim,
      borderWidth: 1.1,
      borderDash: [3, 3],
      pointRadius: 0,
      fill: false
    });

    const ctx = document.getElementById('chart-cohort-km').getContext('2d');
    if (charts.cohortKm) charts.cohortKm.destroy();
    charts.cohortKm = new Chart(ctx, {
      type: 'scatter',
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        showLine: true,
        plugins: {
          legend: { labels: { color: P.muted, font: chartFont(10), boxWidth: 12 } },
          tooltip: {
            backgroundColor: P.panel,
            titleColor: P.ink,
            bodyColor: P.muted,
            borderColor: P.grid,
            borderWidth: 1,
            titleFont: chartFont(11),
            bodyFont: chartFont(10.5)
          }
        },
        scales: {
          x: {
            type: 'linear',
            min: 0,
            max: caseObj.H,
            title: { display: true, text: 'Cycles N', color: P.muted, font: chartFont(11) },
            ticks: { color: P.dim, font: chartFont(10.5) },
            grid: { color: P.grid }
          },
          y: {
            min: 0,
            max: 1.0,
            title: { display: true, text: 'Survival Fraction Ŝ(N)', color: P.muted, font: chartFont(11) },
            ticks: { stepSize: 0.2, color: P.dim, font: chartFont(10.5), callback: v => `${Math.round(v * 100)}%` },
            grid: { color: P.grid }
          }
        }
      }
    });

    document.getElementById('coh-km-note').textContent =
      `Drag H_cut to inspect censoring: in Calibrated VA Tension at the 4,443-cycle OPARA cutoff, Seed 2027 (32/64 crossed; rank 33 = 4,483) and Seed 2030 (28/64) censor cleanly.`;
  }

  function renderCohortBarChart(caseObj, live) {
    const P = palette();
    const labels = live.map(x => `Seed ${x.seedObj.seed}`);
    const coarseVals = live.map(x => x.stCoarse.midpoint);
    const fineVals = live.map(x => x.stFull.midpoint);

    const ctx = document.getElementById('chart-cohort-bars').getContext('2d');
    if (charts.cohortBars) charts.cohortBars.destroy();
    charts.cohortBars = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: `Coarse (n_sub = ${caseObj.n_sub_pair[0]})`,
            data: coarseVals,
            backgroundColor: hexToRgba(P.dim, 0.55),
            borderColor: P.muted,
            borderWidth: 1
          },
          {
            label: `Fine (n_sub = ${caseObj.n_sub_pair[1]})`,
            data: fineVals,
            backgroundColor: live.map(x => hexToRgba(x.dbl.meetsAll ? P.accent : P.warn, 0.78)),
            borderColor: live.map(x => (x.dbl.meetsAll ? P.accent : P.warn)),
            borderWidth: 1.2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { labels: { color: P.muted, font: chartFont(10.5), boxWidth: 12 } },
          tooltip: {
            backgroundColor: P.panel,
            titleColor: P.ink,
            bodyColor: P.muted,
            borderColor: P.grid,
            borderWidth: 1,
            titleFont: chartFont(11),
            bodyFont: chartFont(10.5)
          }
        },
        scales: {
          x: { ticks: { color: P.dim, font: chartFont(10.5) }, grid: { color: P.grid } },
          y: {
            title: { display: true, text: 'Midpoint Cycles at Full H', color: P.muted, font: chartFont(11) },
            ticks: { color: P.dim, font: chartFont(10.5) },
            grid: { color: P.grid }
          }
        }
      }
    });

    const exceeders = live.filter(x => !x.dbl.meetsAll).map(x => `Seed ${x.seedObj.seed}`);
    document.getElementById('coh-bar-note').textContent = exceeders.length
      ? `Seeds exceeding doubling tolerance (highlighted amber): ${exceeders.join(', ')}.`
      : `All 5 seeds meet ≤1.0% central (rank 32, 33, midpoint) and ≤1.5% N10 doubling limits.`;
  }

  function renderCohortTable(caseObj, live, hCut) {
    const tbody = document.getElementById('tbody-cohort-seeds');
    tbody.innerHTML = '';
    for (const item of live) {
      const s = item.seedObj;
      const stC = item.stCut;
      const stF = item.stFull;
      const dbl = item.dbl;
      const rPair = `${stC.rank32 !== null ? stC.rank32.toLocaleString('en-US') : '—'} / ${stC.rank33 !== null ? stC.rank33.toLocaleString('en-US') : '—'}`;
      const midCutHtml = stC.midpoint !== null
        ? `<strong>${M.formatNumber(stC.midpoint, 1)}</strong>`
        : `<span class="chip warn">CENSORED</span>`;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${s.seed}</strong></td>
        <td>${stC.crossed}/64</td>
        <td>${rPair}</td>
        <td>${midCutHtml}</td>
        <td>${stF.crossed}/64</td>
        <td>${M.formatNumber(stF.midpoint, 1)}</td>
        <td>${M.formatSignedPct(dbl.changePct.midpoint, 3)}</td>
        <td><span class="chip ${dbl.meetsAll ? 'ok' : 'warn'}">${dbl.meetsAll ? 'MEETS' : 'EXCEEDS'}</span></td>
      `;
      tbody.appendChild(tr);
    }
  }

  /* ========================= TAB 3: REPRO & TRAIL ======================= */
  function renderReproTab() {
    document.getElementById('repro-sha-chip').textContent = `LF SHA-256: ${DATA.meta.kernel.sha256_lf}…`;
    const tbody = document.getElementById('tbody-repro');
    tbody.innerHTML = '';
    for (const r of DATA.reproduction_audit.rows) {
      const isPass = r.status === 'PASS';
      const exactStr = r.max_exact_diff_cyc !== null
        ? `${r.max_exact_diff_cyc} cyc (${r.max_exact_diff_pct.toFixed(3)}%)`
        : '—';
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${r.scope}</td>
        <td><code>${r.run_id}</code></td>
        <td>${r.flag_mismatches}</td>
        <td>${exactStr}</td>
        <td>${r.med_proj_diff_pct !== null ? r.med_proj_diff_pct.toFixed(4) + '%' : '—'}</td>
        <td>${r.max_proj_diff_pct !== null ? r.max_proj_diff_pct.toFixed(2) + '%' : '—'}</td>
        <td>${r.max_q_diff_pct !== null ? r.max_q_diff_pct.toFixed(4) + '%' : '—'}</td>
        <td><span class="chip ${isPass ? 'ok' : 'warn'}">${r.status}</span></td>
      `;
      tbody.appendChild(tr);
    }

    const trail = document.getElementById('trail-grid');
    trail.innerHTML = '';
    for (const item of DATA.revision_trail) {
      const card = document.createElement('div');
      card.className = 'exp-trail-card' + (item.stage === 'Accepted' ? ' is-accepted' : '');
      card.innerHTML = `
        <span class="exp-trail-stage">${item.stage}</span>
        <strong class="exp-trail-focus">${item.focus}</strong>
        <p class="exp-trail-outcome">${item.outcome}</p>
      `;
      trail.appendChild(card);
    }
  }

  /* ========================= WIRE EVENTS & INIT ========================= */
  function wireControls() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
    });

    document.getElementById('ctrl-nsub').addEventListener('input', (e) => {
      state.convNsubIdx = parseInt(e.target.value, 10) || 0;
      renderConvTab();
    });

    document.getElementById('ctrl-ghost-16').addEventListener('change', (e) => {
      state.showGhost16 = Boolean(e.target.checked);
      renderConvTab();
    });

    document.getElementById('btn-jump-coarse').addEventListener('click', () => {
      state.convNsubIdx = 0;
      document.getElementById('ctrl-nsub').value = '0';
      renderConvTab();
    });

    document.getElementById('btn-jump-fine').addEventListener('click', () => {
      const s = getSeries();
      state.convNsubIdx = s.runs.length - 1;
      document.getElementById('ctrl-nsub').value = String(state.convNsubIdx);
      renderConvTab();
    });

    document.getElementById('ctrl-hcut').addEventListener('input', (e) => {
      state.cohortHcut = parseInt(e.target.value, 10);
      renderCohortTab();
    });

    document.getElementById('btn-snap-cutoff').addEventListener('click', () => {
      const c = getCohortCase();
      state.cohortHcut = Math.min(c.opara_cutoff || c.H, c.H);
      document.getElementById('ctrl-hcut').value = String(state.cohortHcut);
      renderCohortTab();
    });

    document.getElementById('btn-snap-horizon').addEventListener('click', () => {
      const c = getCohortCase();
      state.cohortHcut = c.H;
      document.getElementById('ctrl-hcut').value = String(state.cohortHcut);
      renderCohortTab();
    });

    window.addEventListener('resize', () => {
      if (!DATA) return;
      if (state.activeTab === 'conv') renderConvTab();
      if (state.activeTab === 'cohort') renderCohortTab();
    });
  }

  async function init() {
    wireControls();
    const statusEl = document.getElementById('load-status');
    try {
      const res = await fetch('./data/pc506_explorer_data.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      DATA = await res.json();
      statusEl.hidden = true;
      buildConvControls();
      renderCaResidualsTable();
      buildCohortControls();
      renderReproTab();
      setActiveTab('conv');
    } catch (err) {
      statusEl.textContent = `Could not load PC-506 dataset (${err.message}). Serve via HTTP (e.g. xallace.github.io or local dev server).`;
    }
  }

  init();
})();
