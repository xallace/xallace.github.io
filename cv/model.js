/* ==========================================================================
   CV Timeline & Career Infographic · Pure Timeline Math & Layout Engine
   Contains NO personal CV data. Decrypted data is injected at runtime via
   setData(cvData) after password unlock (cv/gate.js).
   Verified by: node cv/tests/verify.mjs
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CVTimelineModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MONTHS_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

  function ymToIdx(ym) {
    const parts = ym.split('-').map(Number);
    return parts[0] * 12 + (parts[1] - 1);
  }

  function idxToYm(idx) {
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    return `${y}-${String(m).padStart(2, '0')}`;
  }

  function idxToTimecode(idx) {
    const y = Math.floor(idx / 12);
    const m = ((idx % 12) + 12) % 12;
    return `${y} · ${MONTHS_EN[m]}`;
  }

  function entryDurationMonths(entry) {
    return entry.segments.reduce((acc, s) => acc + (ymToIdx(s.end) - ymToIdx(s.start) + 1), 0);
  }

  function formatDuration(months) {
    if (months <= 1) return '1 mo';
    const yrs = Math.floor(months / 12);
    const rem = months % 12;
    if (yrs === 0) return `${rem} mos`;
    if (rem === 0) return yrs === 1 ? '1 yr' : `${yrs} yrs`;
    return `${yrs}y ${rem}m`;
  }

  function entryContainsIdx(entry, idx) {
    return entry.segments.some(s => idx >= ymToIdx(s.start) && idx <= ymToIdx(s.end));
  }

  function entriesOverlap(a, b) {
    if (a.id === b.id) return false;
    return a.segments.some(sa => {
      const a1 = ymToIdx(sa.start);
      const a2 = ymToIdx(sa.end);
      return b.segments.some(sb => {
        const b1 = ymToIdx(sb.start);
        const b2 = ymToIdx(sb.end);
        return a1 <= b2 && b1 <= a2;
      });
    });
  }

  const api = {
    CV_DATA: null,
    START_IDX: 0,
    END_IDX: 0,
    TOTAL_MONTHS: 1,

    setData(data) {
      api.CV_DATA = data;
      if (data && data.meta) {
        api.START_IDX = ymToIdx(data.meta.timelineStart);
        api.END_IDX = ymToIdx(data.meta.timelineEnd);
        api.TOTAL_MONTHS = api.END_IDX - api.START_IDX + 1;
      } else {
        api.START_IDX = 0;
        api.END_IDX = 0;
        api.TOTAL_MONTHS = 1;
      }
      return api;
    },

    clearData() {
      return api.setData(null);
    },

    ymToIdx,
    idxToYm,
    idxToTimecode,
    entryDurationMonths,
    formatDuration,
    entryContainsIdx,
    entriesOverlap,

    idxToX(idx, width, reverseOrder, padL = 22, padR = 26) {
      const usable = Math.max(1, width - padL - padR);
      const frac = (idx - api.START_IDX) / api.TOTAL_MONTHS;
      return reverseOrder ? padL + (1 - frac) * usable : padL + frac * usable;
    },

    xToIdx(x, width, reverseOrder, padL = 22, padR = 26) {
      const usable = Math.max(1, width - padL - padR);
      let frac = (x - padL) / usable;
      frac = Math.max(0, Math.min(0.9999, frac));
      if (reverseOrder) frac = 1 - frac;
      return Math.round(api.START_IDX + frac * (api.TOTAL_MONTHS - 1));
    },

    spanToRect(startYm, endYm, width, reverseOrder, padL = 22, padR = 26) {
      const sIdx = ymToIdx(startYm);
      const eIdx = ymToIdx(endYm) + 1;
      const x1 = api.idxToX(sIdx, width, reverseOrder, padL, padR);
      const x2 = api.idxToX(eIdx, width, reverseOrder, padL, padR);
      return { left: Math.min(x1, x2), width: Math.abs(x2 - x1) };
    },

    layoutTrackClips(trackId, canvasW, reverseOrder) {
      const items = [];
      api.CV_DATA.entries.filter(e => e.track === trackId).forEach(entry => {
        entry.segments.forEach((seg, segIdx) => {
          const rect = api.spanToRect(seg.start, seg.end, canvasW, reverseOrder);
          const isPoint = (ymToIdx(seg.end) - ymToIdx(seg.start)) === 0;
          const minW = isPoint ? 22 : 20;
          const w = Math.max(rect.width, minW);
          let left = rect.left;
          if (w > rect.width) left = rect.left - (w - rect.width) / 2;
          left = Math.max(4, Math.min(canvasW - w - 4, left));
          items.push({ entry, seg, segIdx, left, width: w, isPoint });
        });
      });

      items.sort((a, b) => a.left - b.left || b.width - a.width);
      const rowEnds = [];
      items.forEach(item => {
        let placed = -1;
        for (let r = 0; r < rowEnds.length; r++) {
          if (item.left >= rowEnds[r] + 3) {
            placed = r;
            rowEnds[r] = item.left + item.width;
            break;
          }
        }
        if (placed === -1) {
          placed = rowEnds.length;
          rowEnds.push(item.left + item.width);
        }
        item.subRow = placed;
      });

      return { items, rowCount: Math.max(1, rowEnds.length) };
    },

    computeTrackStats() {
      return api.CV_DATA.tracks.map(track => {
        const monthsSet = new Set();
        const entries = api.CV_DATA.entries.filter(e => e.track === track.id);
        entries.forEach(e => {
          e.segments.forEach(s => {
            for (let m = ymToIdx(s.start); m <= ymToIdx(s.end); m++) monthsSet.add(m);
          });
        });
        return { track, count: entries.length, months: monthsSet.size };
      });
    },

    computeConcurrencySeries() {
      const series = [];
      let peak = 0;
      for (let i = 0; i < api.TOTAL_MONTHS; i++) {
        const idx = api.START_IDX + i;
        const activeTracks = new Set(
          api.CV_DATA.entries.filter(e => entryContainsIdx(e, idx)).map(e => e.track)
        ).size;
        if (activeTracks > peak) peak = activeTracks;
        series.push({ idx, ym: idxToYm(idx), activeTracks });
      }
      return { series, peak };
    }
  };

  return api;
});
