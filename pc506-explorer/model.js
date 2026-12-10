/* ==========================================================================
   PC-506 Crystal Plasticity Explorer · Pure Survival & Convergence Math
   No DOM access. Verified by: node pc506-explorer/tests/verify.mjs
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PC506Model = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_GRAINS = 64;

  /**
   * Compute exact observed grain-threshold survival statistics up to horizon H.
   * Strict Revision-11/12 rule:
   *  - N10 = rank 7 (index 6) only if >= 7 grains crossed by H
   *  - KM median = rank 32 (index 31) only if >= 32 grains crossed by H
   *  - rank 33 = index 32 only if >= 33 grains crossed by H
   *  - midpoint = 0.5 * (rank32 + rank33) only if BOTH central crossings (<= H) observed
   */
  function computeSurvivalStats(events, horizonH, totalGrains) {
    const G = totalGrains || DEFAULT_GRAINS;
    const obs = [];
    for (let i = 0; i < events.length; i++) {
      const t = events[i];
      if (t !== null && t !== undefined && t <= horizonH) obs.push(t);
    }
    obs.sort((a, b) => a - b);

    const crossed = obs.length;
    const censored = Math.max(0, G - crossed);
    const N10 = crossed >= 7 ? obs[6] : null;
    const rank32 = crossed >= 32 ? obs[31] : null;
    const rank33 = crossed >= 33 ? obs[32] : null;
    const midpoint = rank32 !== null && rank33 !== null ? 0.5 * (rank32 + rank33) : null;

    return {
      H: horizonH,
      totalGrains: G,
      crossed,
      censored,
      N10,
      rank32,
      rank33,
      midpoint,
      midpointStatus: midpoint !== null ? 'Observed' : 'Censored',
      kmMedianStatus: rank32 !== null ? 'Observed' : 'Censored',
      eventsObserved: obs
    };
  }

  /**
   * Build exact right-continuous Kaplan-Meier step curve S(t) on [0, horizonH].
   * Since all censoring occurs strictly at horizonH, S(t) = (G - k(t)) / G.
   */
  function buildKaplanMeierCurve(events, horizonH, totalGrains) {
    const G = totalGrains || DEFAULT_GRAINS;
    const stats = computeSurvivalStats(events, horizonH, G);
    const obs = stats.eventsObserved;
    const pts = [{ x: 0, y: 1.0 }];

    let i = 0;
    let crossedSoFar = 0;
    while (i < obs.length) {
      const t = obs[i];
      let tied = 0;
      while (i < obs.length && obs[i] === t) {
        tied++;
        i++;
      }
      const sBefore = (G - crossedSoFar) / G;
      crossedSoFar += tied;
      const sAfter = (G - crossedSoFar) / G;
      pts.push({ x: t, y: sBefore });
      pts.push({ x: t, y: sAfter });
    }

    const sEnd = (G - crossedSoFar) / G;
    if (pts[pts.length - 1].x < horizonH) {
      pts.push({ x: horizonH, y: sEnd });
    }
    return pts;
  }

  /**
   * Evaluate substep-doubling convergence between coarse and fine stats.
   * Dual Revision-10/12 limits:
   *  - rank32, rank33, midpoint: |delta| <= centralTolPct (default 1.0 %)
   *  - N10 (rank 7): |delta| <= n10TolPct (default 1.5 %)
   */
  function evaluateDoublingPair(coarseStats, fineStats, centralTolPct, n10TolPct) {
    const cTol = centralTolPct === undefined ? 1.0 : centralTolPct;
    const nTol = n10TolPct === undefined ? 1.5 : n10TolPct;

    function relPct(cVal, fVal) {
      if (cVal === null || fVal === null || cVal === 0) return null;
      return ((fVal - cVal) / cVal) * 100.0;
    }

    const changePct = {
      N10: relPct(coarseStats.N10, fineStats.N10),
      rank32: relPct(coarseStats.rank32, fineStats.rank32),
      rank33: relPct(coarseStats.rank33, fineStats.rank33),
      midpoint: relPct(coarseStats.midpoint, fineStats.midpoint)
    };

    const centralComplete =
      changePct.rank32 !== null &&
      changePct.rank33 !== null &&
      changePct.midpoint !== null;
    const n10Complete = changePct.N10 !== null;

    if (!centralComplete || !n10Complete) {
      return {
        changePct,
        meetsCentral: false,
        meetsN10: n10Complete ? Math.abs(changePct.N10) <= nTol : false,
        meetsAll: false,
        verdict: 'censored'
      };
    }

    const meetsCentral =
      Math.abs(changePct.rank32) <= cTol &&
      Math.abs(changePct.rank33) <= cTol &&
      Math.abs(changePct.midpoint) <= cTol;
    const meetsN10 = Math.abs(changePct.N10) <= nTol;
    const meetsAll = meetsCentral && meetsN10;

    return {
      changePct,
      meetsCentral,
      meetsN10,
      meetsAll,
      verdict: meetsAll ? 'meets' : 'exceeds'
    };
  }

  /**
   * Compute spread statistics (min, max, median, mean, sample SD) for non-null values.
   */
  function computeSpread(values) {
    const vals = values.filter(v => v !== null && v !== undefined && Number.isFinite(v));
    const n = vals.length;
    if (n === 0) {
      return { n: 0, min: null, max: null, median: null, mean: null, sampleSd: null };
    }
    const sorted = vals.slice().sort((a, b) => a - b);
    const min = sorted[0];
    const max = sorted[n - 1];
    const median = n % 2 === 1
      ? sorted[(n - 1) / 2]
      : 0.5 * (sorted[n / 2 - 1] + sorted[n / 2]);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += sorted[i];
    const mean = sum / n;
    let sq = 0;
    for (let i = 0; i < n; i++) {
      const d = sorted[i] - mean;
      sq += d * d;
    }
    const sampleSd = n > 1 ? Math.sqrt(sq / (n - 1)) : 0;
    return { n, min, max, median, mean, sampleSd };
  }

  /**
   * Relative shift (%) from baseline value to current value.
   */
  function relativeShiftPct(baseVal, curVal) {
    if (baseVal === null || curVal === null || baseVal === 0) return null;
    return ((curVal - baseVal) / baseVal) * 100.0;
  }

  /**
   * Format numbers with true Unicode minus sign (−) per Design Freeze v1.0 §6.
   */
  function formatNumber(val, decimals) {
    if (val === null || val === undefined || !Number.isFinite(val)) return '—';
    const d = decimals === undefined ? 1 : decimals;
    const neg = val < 0;
    const absStr = Math.abs(val).toLocaleString('en-US', {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
    return (neg ? '\u2212' : '') + absStr;
  }

  function formatSignedPct(val, decimals) {
    if (val === null || val === undefined || !Number.isFinite(val)) return '—';
    const d = decimals === undefined ? 2 : decimals;
    const sign = val < 0 ? '\u2212' : (val > 0 ? '+' : '');
    return sign + Math.abs(val).toFixed(d) + '%';
  }

  return {
    DEFAULT_GRAINS,
    computeSurvivalStats,
    buildKaplanMeierCurve,
    evaluateDoublingPair,
    computeSpread,
    relativeShiftPct,
    formatNumber,
    formatSignedPct
  };
});
