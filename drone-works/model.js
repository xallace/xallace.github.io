/* JM35 Drone Works · plant rules (no DOM, no three.js).
   The rules come unchanged from the original single-file version; app.js calls them, and
   tests/verify.mjs checks them. Time is counted in plant cycles: one cycle = one unit per
   station, CYCLE seconds of simulated time at 1×. */
(function () {
  'use strict';

  const CYCLE = 9.6;        // seconds of simulated time per plant cycle at 1×
  const INITIAL = 3.22;     // the line starts with work in progress (cycles)
  const QC_TIME = 0.362;    // phase of the cycle at which station 04 grades a unit
  const RELEASE = 0.785;    // phase at which the palletizer releases a carton
  const DROP = 1.31;        // cycles from pallet departure until it is stored or shipped
  const PALLET = 4;         // cartons per pallet (two layers of two)
  const QC_EVERY = 6;       // automatic mode flags one unit in six (demo setting, not a defect rate)

  /** Automatic inspection: every sixth serial goes to rework. */
  function autoReject(serial) {
    return serial % QC_EVERY === 0;
  }

  /** Serial minus the failed serials below it. failedIds must be in ascending order
      (a Set filled in serial order, as the plant does). */
  function passedBefore(failedIds, serial) {
    let count = serial;
    for (const id of failedIds) {
      if (id >= serial) break;
      count--;
    }
    return count;
  }

  /** Destination of pallet `batch`: a fixed route stays fixed; otherwise the chosen mode,
      and in 'auto' even batches go to storage and odd ones to shipping. */
  function routeFor(routes, mode, batch) {
    if (routes[batch]) return routes[batch];
    if (mode !== 'auto') return mode;
    return batch % 2 === 0 ? 'store' : 'ship';
  }

  /** Grade every unit that has reached the quality gate. A manual Pass or Fail applies to
      the next ungraded unit only. Returns true if such an override was used. */
  function judge(state) {
    let overrideUsed = false;
    const lastDue = Math.floor(state.time - QC_TIME) + 2;
    while (state.checked < lastDue) {
      const serial = ++state.checked;
      const reject = state.qcNext === 'auto' ? autoReject(serial) : state.qcNext === 'fail';
      if (reject) state.failed.add(serial);
      if (state.qcNext !== 'auto') {
        state.qcNext = 'auto';
        overrideUsed = true;
      }
    }
    return overrideUsed;
  }

  /** Advance grading, pallet departures and deliveries to state.time.
      Returns true if a manual override was used (the UI then resets its buttons). */
  function updateDispatch(state) {
    const overrideUsed = judge(state);
    while (state.lastRelease < Math.floor(state.time - RELEASE)) {
      const id = ++state.lastRelease;
      if (!state.failed.has(id) && passedBefore(state.failed, id) % PALLET === PALLET - 1) {
        state.routes.push(routeFor(state.routes, state.mode, state.routes.length));
        state.departures.push(id + RELEASE);
      }
    }
    while (state.arrived < state.routes.length && state.time >= state.departures[state.arrived] + DROP) {
      const target = state.routes[state.arrived++];
      if (target === 'store') state.stored++;
      else state.shipped++;
    }
    return overrideUsed;
  }

  /** The plant state at the start, as app.js resets it. */
  function initialState() {
    return {
      time: INITIAL, mode: 'auto', qcNext: 'auto', checked: 4, failed: new Set(),
      lastRelease: 2, routes: [], departures: [], arrived: 0, stored: 0, shipped: 0
    };
  }

  const api = {
    CYCLE, INITIAL, QC_TIME, RELEASE, DROP, PALLET, QC_EVERY,
    autoReject, passedBefore, routeFor, judge, updateDispatch, initialState
  };
  if (typeof module !== 'undefined') module.exports = api; else window.DroneWorksModel = api;
})();
