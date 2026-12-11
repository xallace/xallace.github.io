/* ==========================================================================
   The Gear Room · Pure involute spur-gear geometry & kinematics model
   No DOM access. Loaded in browser (window.GearRoomModel) and Node tests.
   ========================================================================== */
(function (root) {
  'use strict';

  const TAU = 2 * Math.PI;
  const radians = degrees => degrees * Math.PI / 180;
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  const MODULE = 0.095;            // scene units per module
  const NOMINAL_MODULE_MM = 2;     // nominal metric module shown in data panel
  const PRESSURE = radians(20);    // standard 20° pressure angle
  const ADDENDUM = 1;
  const DEDENDUM = 1.25;
  const THIN = 0.97;               // 3% tooth-thickness thinning for backlash

  const involute = angle => Math.tan(angle) - angle;

  // Kinematics and proportions of a meshing external spur gear pair.
  // Driver (a) sits on the left (-rb), follower (b) on the right (+ra).
  function gearPair(na, nb, module = MODULE) {
    const ra = module * na / 2;
    const rb = module * nb / 2;
    const centre = ra + rb;
    const cosA = Math.cos(PRESSURE);
    const sinA = Math.sin(PRESSURE);
    const baseA = ra * cosA;
    const baseB = rb * cosA;
    const span = centre * sinA;
    const limit = base => Math.hypot(base, span) - 0.012 * module;
    const tipA = Math.min(ra + ADDENDUM * module, limit(baseA));
    const tipB = Math.min(rb + ADDENDUM * module, limit(baseB));
    const approach = Math.sqrt(tipB * tipB - baseB * baseB) - rb * sinA;
    const recess = Math.sqrt(tipA * tipA - baseA * baseA) - ra * sinA;
    const basePitch = Math.PI * module * cosA;
    return {
      na,
      nb,
      module,
      ra,
      rb,
      centre,
      baseA,
      baseB,
      tipA,
      tipB,
      rootA: ra - DEDENDUM * module,
      rootB: rb - DEDENDUM * module,
      approach,
      recess,
      basePitch,
      contactRatio: (approach + recess) / basePitch,
      halfThickA: THIN * Math.PI / (2 * na),
      lag: (1 - THIN) * Math.PI / nb,
      stubA: tipA < ra + ADDENDUM * module - 1e-9,
      stubB: tipB < rb + ADDENDUM * module - 1e-9
    };
  }

  // Rotation of a shaft for a given driver angle.
  // lean = +1 forward drive, -1 reversed drive (takes up backlash across the tooth space).
  function shaftAngle(shaft, angle, pair, lean) {
    if (shaft === 'a') return angle;
    if (shaft === 'b') {
      return Math.PI - Math.PI / pair.nb - angle * pair.na / pair.nb + lean * pair.lag;
    }
    return 0;
  }

  // Theoretical contact points along the line of action (distance from pitch point).
  function contactPoints(pair, angle, direction) {
    const first = pair.baseA * (direction * angle + pair.halfThickA);
    const points = [];
    const low = Math.ceil((-pair.approach - first) / pair.basePitch);
    for (let k = low; first + k * pair.basePitch <= pair.recess; k++) {
      points.push(first + k * pair.basePitch);
    }
    return points;
  }

  // Closed counter-clockwise outline of a spur gear: involute flanks, flat tip lands, root fillets.
  function toothContour(count, module, tipRadius, FLANK = 8, FILLET = 6) {
    const pitch = module * count / 2;
    const base = pitch * Math.cos(PRESSURE);
    const root = pitch - DEDENDUM * module;
    const tooth = TAU / count;
    const reference = involute(PRESSURE);
    const halfWidth = r => Math.PI / (2 * count) * THIN + reference - involute(Math.acos(Math.min(1, base / r)));
    const start = Math.max(base * 1.0005, root + 0.42 * module);
    const rollTip = Math.sqrt((tipRadius / base) ** 2 - 1);
    const rollStart = Math.sqrt((start / base) ** 2 - 1);
    const half = [];
    for (let i = 0; i < FLANK; i++) {
      const roll = lerp(rollTip, rollStart, i / (FLANK - 1));
      const r = base * Math.sqrt(1 + roll * roll);
      const a = halfWidth(r);
      half.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    const [fx, fy] = half[half.length - 1];
    const aStart = Math.atan2(fy, fx);
    const lean = Math.acos(Math.min(1, base / start));
    const tx = -Math.cos(lean) * Math.cos(aStart) - Math.sin(lean) * Math.sin(aStart);
    const ty = -Math.cos(lean) * Math.sin(aStart) + Math.sin(lean) * Math.cos(aStart);
    const reach = start * Math.cos(lean) - Math.sqrt(root * root - (start * Math.sin(lean)) ** 2);
    const cx = fx + reach * tx;
    const cy = fy + reach * ty;
    const aLand = Math.min(Math.atan2(cy, cx) + reach / root, tooth / 2);
    const gx = root * Math.cos(aLand);
    const gy = root * Math.sin(aLand);
    for (let i = 1; i <= FILLET; i++) {
      const u = i / FILLET;
      const v = 1 - u;
      half.push([v * v * fx + 2 * u * v * cx + u * u * gx, v * v * fy + 2 * u * v * cy + u * u * gy]);
    }
    const points = [];
    const push = p => {
      const last = points[points.length - 1];
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-7) points.push(p);
    };
    for (let j = 0; j < count; j++) {
      const c = Math.cos(tooth * j);
      const s = Math.sin(tooth * j);
      for (let i = half.length - 1; i >= 0; i--) {
        push([half[i][0] * c + half[i][1] * s, half[i][0] * s - half[i][1] * c]);
      }
      for (let i = 0; i < half.length; i++) {
        push([half[i][0] * c - half[i][1] * s, half[i][0] * s + half[i][1] * c]);
      }
    }
    const first = points[0];
    const last = points[points.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-7) points.pop();
    return points;
  }

  function computeMetrics(na, nb, rpm, reverse = false) {
    const pair = gearPair(na, nb);
    const div = gcd(na, nb);
    const direction = reverse ? -1 : 1;
    return {
      pair,
      ratioIn: nb / div,
      ratioOut: na / div,
      category: nb > na ? 'Reduction' : nb < na ? 'Overdrive' : 'Direct ratio',
      outputTurnsPerInput: na / nb,
      outputRpm: -direction * rpm * na / nb,
      torqueMultiple: nb / na,
      contactRatio: pair.contactRatio,
      toothPassHz: rpm * na / 60,
      centreDistanceMm: (na + nb) / 2 * NOMINAL_MODULE_MM,
      huntingTurns: nb / div
    };
  }

  const api = {
    TAU,
    MODULE,
    NOMINAL_MODULE_MM,
    PRESSURE,
    ADDENDUM,
    DEDENDUM,
    THIN,
    radians,
    clamp,
    lerp,
    gcd,
    involute,
    gearPair,
    shaftAngle,
    contactPoints,
    toothContour,
    computeMetrics
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GearRoomModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
