/* Clutch Lab · Pure mathematical model (no DOM access).
   Loaded as a classic script in the browser (window.ClutchModel) and via require() in tests/verify.mjs.
   SI units throughout unless explicitly marked (mm for geometric radii/diameters, MPa = N/mm^2 for stress/pressure, rpm for display speeds). */
(function (root) {
  'use strict';

  const TWO_PI = 2 * Math.PI;
  const DEG = Math.PI / 180;

  const rpmToRad = rpm => (rpm * TWO_PI) / 60;
  const radToRpm = rad => (rad * 60) / TWO_PI;

  /* ---------- 1 · Clutch & Coupling Catalogue ---------- */
  const CLUTCH_TYPES = [
    {
      id: 'claw',
      name: 'Claw (dog) clutch',
      chips: [
        { text: 'Positive', kind: 'info' },
        { text: 'Externally actuated', kind: '' },
        { text: 'Zero slip', kind: 'ok' }
      ],
      summary: 'Interlocking axial jaws couple the driving and driven halves by direct geometric contact.',
      notes: [
        'Transmits torque without slip once engaged (ω₂ = ω₁), so no steady friction heat is generated.',
        'Must be engaged at standstill or near-synchronism; engagement at large speed difference causes impact on the jaw flanks.',
        'Disengagement under heavy torque requires overcoming tangential friction between mating jaw faces.'
      ],
      defaults: { engaged: true, rpm1: 600, loadTorque: 60, capacity: 140 }
    },
    {
      id: 'single-plate',
      name: 'Single-plate friction clutch',
      chips: [
        { text: 'Friction', kind: 'info' },
        { text: 'Externally actuated', kind: '' },
        { text: '2 friction faces', kind: '' }
      ],
      summary: 'A splined driven disc with friction linings on both faces is clamped between a flywheel and a spring-loaded pressure plate.',
      notes: [
        'Permits smooth engagement under load by controlled slip while accelerating the driven inertia.',
        'Two active friction faces (z = 2) double torque capacity for a given axial clamping force.',
        'Open single-plate dry layouts shed heat readily and exhibit very low drag when released.'
      ],
      defaults: { engaged: true, rpm1: 900, loadTorque: 80, capacity: 140 }
    },
    {
      id: 'cone',
      name: 'Cone clutch',
      chips: [
        { text: 'Friction', kind: 'info' },
        { text: 'Externally actuated', kind: '' },
        { text: 'Wedge amplification', kind: 'warn' }
      ],
      summary: 'Conical mating surfaces convert a modest axial force into a large normal force via the wedge factor 1 / sin α.',
      notes: [
        'For a typical cone half-angle α ≈ 12°, normal force is nearly 4.8× the applied axial force.',
        'If tan α ≤ μ the cone becomes self-locking and resists disengagement; practical designs keep α > arctan μ.',
        'Sensitive to coaxial alignment and axial wear, which shifts the axial engagement stop.'
      ],
      defaults: { engaged: true, rpm1: 750, loadTorque: 90, capacity: 160 }
    },
    {
      id: 'multi-plate',
      name: 'Multi-plate friction clutch',
      chips: [
        { text: 'Friction', kind: 'info' },
        { text: 'Externally actuated', kind: '' },
        { text: 'Compact / z faces', kind: '' }
      ],
      summary: 'Alternating inner and outer splined discs multiply the number of active friction interfaces within a small outer diameter.',
      notes: [
        'Torque scales linearly with the number of active friction faces z under the same axial clamping force.',
        'Frequently run wet in oil to dissipate engagement heat and limit wear, accepting a lower friction coefficient.',
        'Close plate clearances produce residual viscous drag torque when disengaged.'
      ],
      defaults: { engaged: true, rpm1: 1000, loadTorque: 120, capacity: 220 }
    },
    {
      id: 'electromagnetic',
      name: 'Electromagnetic friction clutch',
      chips: [
        { text: 'Friction', kind: 'info' },
        { text: 'Electromagnetic', kind: '' },
        { text: 'Remote control', kind: 'ok' }
      ],
      summary: 'Energising a DC field coil draws a spring-suspended armature plate across a small air gap onto the rotor friction face.',
      notes: [
        'Well suited to automated and remote-actuated drives with rapid, repeatable response times.',
        'De-energising releases the armature via leaf flexures, eliminating residual drag in dry single-face designs.',
        'Lining wear gradually closes the working air gap, requiring periodic adjustment or wear-compensating layouts.'
      ],
      defaults: { engaged: true, rpm1: 900, loadTorque: 65, capacity: 110 }
    },
    {
      id: 'centrifugal',
      name: 'Centrifugal shoe clutch',
      chips: [
        { text: 'Friction', kind: 'info' },
        { text: 'Automatic', kind: 'ok' },
        { text: 'Speed-actuated', kind: '' }
      ],
      summary: 'Radial guide masses overcome retaining spring preload above the engagement speed and press friction shoes against a driven drum.',
      notes: [
        'Allows electric motors and engines to accelerate nearly unloaded past low-speed stall regions.',
        'Above ωₑ = √(F_spring / (m · r_g)), transmissible torque rises quadratically with driver speed.',
        'Below ωₑ, retaining springs hold the shoes clear of the drum so the driven shaft remains disconnected.'
      ],
      defaults: { engaged: true, rpm1: 1400, loadTorque: 35, capacity: 100 }
    },
    {
      id: 'freewheel',
      name: 'Roller freewheel (one-way)',
      chips: [
        { text: 'Friction', kind: 'info' },
        { text: 'Automatic', kind: 'ok' },
        { text: 'One-way', kind: 'warn' }
      ],
      summary: 'Spring-biased rollers sit in ramped pockets between inner and outer races, wedging in one relative direction and releasing in the other.',
      notes: [
        'Drives positively via friction wedging when the input turns forward and tries to lead the output (ω₁ ≥ ω₂ > 0).',
        'Overruns freely whenever the input reverses (ω₁ < 0) or the driven side coasts faster than the input (ω₂ > ω₁).',
        'Engages quietly at any angular position with minimal backlash compared with toothed ratchet pawls.'
      ],
      defaults: { engaged: true, rpm1: 600, loadTorque: 50, capacity: 120, overrun: false }
    },
    {
      id: 'slip',
      name: 'Friction slip clutch (torque limiter)',
      chips: [
        { text: 'Friction', kind: 'info' },
        { text: 'Overload', kind: 'warn' },
        { text: 'Torque-actuated', kind: '' }
      ],
      summary: 'Calibrated springs clamp friction linings onto a driven hub so normal loads transmit rigidly while overload peaks slip safely.',
      notes: [
        'Caps transmitted torque at T_lim = μ · F · z · r_m to protect downstream gears and shafts from shock loads.',
        'Resumes normal drive automatically once the overload clears, without replacing sacrificial parts.',
        'Prolonged slipping converts input power into heat rapidly, so industrial units are paired with speed monitors.'
      ],
      defaults: { engaged: true, rpm1: 750, loadTorque: 60, capacity: 80 }
    },
    {
      id: 'shear-pin',
      name: 'Shear-pin coupling',
      chips: [
        { text: 'Positive', kind: 'info' },
        { text: 'Overload', kind: 'warn' },
        { text: 'Sacrificial', kind: 'fail' }
      ],
      summary: 'A calibrated necked pin in hardened flange bushings transmits torque rigidly until overload shears the pin cleanly.',
      notes: [
        'Provides complete, permanent mechanical disconnection once applied torque exceeds T_break.',
        'Hardened bushings keep the fracture plane crisp and prevent damage to the coupling flanges.',
        'The drive must be stopped and a replacement pin installed before operation resumes.'
      ],
      defaults: { engaged: true, rpm1: 600, loadTorque: 60, capacity: 100 }
    }
  ];

  // Reference centrifugal parameters for Tab 1 live demonstration
  const DEMO_CENTRIFUGAL = { n: 4, mu: 0.35, rd: 85, m: 0.35, rg: 60, Fspring: 180 };

  /**
   * Evaluate kinematic state of one of the 9 clutch types for Tab 1.
   * @param {string} typeId
   * @param {object} p - { engaged, rpm1, loadTorque, capacity, overrun, pinIntact }
   */
  function evaluateType(typeId, p) {
    const rpm1 = Number(p.rpm1 ?? 600);
    const omega1 = rpmToRad(rpm1);
    const loadTorque = Math.max(0, Number(p.loadTorque ?? 60));
    const engaged = p.engaged !== false;
    const capacity = Math.max(1, Number(p.capacity ?? 120));
    const overrun = Boolean(p.overrun);
    const pinIntact = p.pinIntact !== false;

    if (typeId === 'claw') {
      if (!engaged) {
        return {
          status: 'DISENGAGED', statusKind: 'info', engaged: false,
          omega1, omega2: 0, rpm1, rpm2: 0, slipOmega: omega1,
          torqueTransmitted: 0, torqueCapacity: Infinity, powerPath: false,
          note: 'Jaws separated axially; no torque path.'
        };
      }
      return {
        status: 'LOCKED', statusKind: 'pass', engaged: true,
        omega1, omega2: omega1, rpm1, rpm2: rpm1, slipOmega: 0,
        torqueTransmitted: loadTorque, torqueCapacity: Infinity, powerPath: true,
        note: 'Positive jaw interlock: ω₂ = ω₁ with zero slip.'
      };
    }

    if (typeId === 'single-plate' || typeId === 'cone' || typeId === 'multi-plate' || typeId === 'electromagnetic') {
      if (!engaged) {
        return {
          status: 'DISENGAGED', statusKind: 'info', engaged: false,
          omega1, omega2: 0, rpm1, rpm2: 0, slipOmega: omega1,
          torqueTransmitted: 0, torqueCapacity: 0, powerPath: false,
          note: 'Friction faces separated; driven shaft isolated.'
        };
      }
      if (loadTorque <= capacity) {
        return {
          status: 'LOCKED', statusKind: 'pass', engaged: true,
          omega1, omega2: omega1, rpm1, rpm2: rpm1, slipOmega: 0,
          torqueTransmitted: loadTorque, torqueCapacity: capacity, powerPath: true,
          note: 'Friction clamping holds load torque without slip.'
        };
      }
      // Overload slipping: transmitted torque capped at capacity, output lags
      const speedRatio = Math.max(0.12, Math.min(0.85, (capacity / loadTorque) * 0.85));
      const omega2 = omega1 * speedRatio;
      return {
        status: 'SLIPPING', statusKind: 'warn', engaged: true,
        omega1, omega2, rpm1, rpm2: radToRpm(omega2), slipOmega: omega1 - omega2,
        torqueTransmitted: capacity, torqueCapacity: capacity, powerPath: true,
        note: 'Load exceeds friction capacity; interface slips and generates heat.'
      };
    }

    if (typeId === 'centrifugal') {
      const c = evaluateCentrifugal({
        n: DEMO_CENTRIFUGAL.n,
        mu: DEMO_CENTRIFUGAL.mu,
        rd: DEMO_CENTRIFUGAL.rd,
        m: DEMO_CENTRIFUGAL.m,
        rg: DEMO_CENTRIFUGAL.rg,
        Fspring: DEMO_CENTRIFUGAL.Fspring,
        nRun: Math.abs(rpm1),
        Tload: loadTorque
      });
      const sign = rpm1 >= 0 ? 1 : -1;
      if (Math.abs(omega1) <= c.omegaE) {
        return {
          status: 'DISENGAGED', statusKind: 'info', engaged: false,
          omega1, omega2: 0, rpm1, rpm2: 0, slipOmega: omega1,
          torqueTransmitted: 0, torqueCapacity: 0, powerPath: false,
          engageRpm: c.nE, shoeLift: 0,
          note: 'Below engagement speed nₑ; retaining springs hold shoes clear.'
        };
      }
      const shoeLift = Math.min(1, (Math.abs(omega1) - c.omegaE) / (0.35 * c.omegaE + 1e-6));
      if (c.T_run >= loadTorque) {
        return {
          status: 'LOCKED', statusKind: 'pass', engaged: true,
          omega1, omega2: omega1, rpm1, rpm2: rpm1, slipOmega: 0,
          torqueTransmitted: loadTorque, torqueCapacity: c.T_run, powerPath: true,
          engageRpm: c.nE, shoeLift: 1,
          note: 'Centrifugal shoe force exceeds load torque; drum locked to hub.'
        };
      }
      const ratio = Math.max(0.1, Math.min(0.88, (c.T_run / Math.max(loadTorque, 1e-6)) * 0.88));
      const omega2 = sign * Math.abs(omega1) * ratio;
      return {
        status: 'SLIPPING', statusKind: 'warn', engaged: true,
        omega1, omega2, rpm1, rpm2: radToRpm(omega2), slipOmega: omega1 - omega2,
        torqueTransmitted: c.T_run, torqueCapacity: c.T_run, powerPath: true,
        engageRpm: c.nE, shoeLift,
        note: 'Shoes contact drum above nₑ, but load exceeds available torque.'
      };
    }

    if (typeId === 'freewheel') {
      if (overrun) {
        const rpm2 = Math.max(Math.abs(rpm1) * 1.45, 400);
        const omega2 = rpmToRad(rpm2);
        return {
          status: 'OVERRUNNING', statusKind: 'info', engaged: false, wedged: false,
          omega1, omega2, rpm1, rpm2, slipOmega: omega1 - omega2,
          torqueTransmitted: 0, torqueCapacity: 0, powerPath: false,
          note: 'Driven outer race outruns input (ω₂ > ω₁); rollers retract.'
        };
      }
      if (rpm1 <= 0) {
        return {
          status: 'OVERRUNNING', statusKind: 'info', engaged: false, wedged: false,
          omega1, omega2: 0, rpm1, rpm2: 0, slipOmega: omega1,
          torqueTransmitted: 0, torqueCapacity: 0, powerPath: false,
          note: rpm1 < 0 ? 'Reversed input pushes rollers into wide pocket end; output freewheels.' : 'Input stopped; no wedging force.'
        };
      }
      return {
        status: 'LOCKED', statusKind: 'pass', engaged: true, wedged: true,
        omega1, omega2: omega1, rpm1, rpm2: rpm1, slipOmega: 0,
        torqueTransmitted: loadTorque, torqueCapacity: capacity, powerPath: true,
        note: 'Forward rotation wedges rollers between cam ramp and outer race.'
      };
    }

    if (typeId === 'slip') {
      if (loadTorque <= capacity) {
        return {
          status: 'LOCKED', statusKind: 'pass', engaged: true,
          omega1, omega2: omega1, rpm1, rpm2: rpm1, slipOmega: 0,
          torqueTransmitted: loadTorque, torqueCapacity: capacity, powerPath: true,
          note: 'Load is below spring-set limiting torque; rigid drive.'
        };
      }
      const ratio = Math.max(0, Math.min(0.85, 1 - (loadTorque - capacity) / capacity));
      const omega2 = omega1 * ratio;
      return {
        status: 'SLIPPING', statusKind: 'warn', engaged: true,
        omega1, omega2, rpm1, rpm2: radToRpm(omega2), slipOmega: omega1 - omega2,
        torqueTransmitted: capacity, torqueCapacity: capacity, powerPath: true,
        note: 'Overload active: clutch slips and caps transmitted torque at T_lim.'
      };
    }

    if (typeId === 'shear-pin') {
      const sheared = !pinIntact || loadTorque > capacity;
      if (!sheared) {
        return {
          status: 'LOCKED', statusKind: 'pass', engaged: true, sheared: false,
          omega1, omega2: omega1, rpm1, rpm2: rpm1, slipOmega: 0,
          torqueTransmitted: loadTorque, torqueCapacity: capacity, powerPath: true,
          note: 'Shear pin intact: rigid positive coupling up to T_break.'
        };
      }
      return {
        status: 'SHEARED', statusKind: 'fail', engaged: false, sheared: true,
        omega1, omega2: 0, rpm1, rpm2: 0, slipOmega: omega1,
        torqueTransmitted: 0, torqueCapacity: 0, powerPath: false,
        note: 'Pin sheared above T_break; shafts permanently decoupled until pin is replaced.'
      };
    }

    throw new Error('Unknown clutch type: ' + typeId);
  }

  /* ---------- 2 · Friction Torque (Plate & Cone) ---------- */

  /** Uniform-wear mean radius: r_m = (r_o + r_i) / 2. */
  function meanRadiusUniformWear(ri, ro) {
    return 0.5 * (ro + ri);
  }

  /** Uniform-pressure mean radius: r_m = (2/3) * (r_o^3 - r_i^3) / (r_o^2 - r_i^2). */
  function meanRadiusUniformPressure(ri, ro) {
    const denom = ro * ro - ri * ri;
    if (denom <= 0) return ri;
    return (2 / 3) * ((ro * ro * ro - ri * ri * ri) / denom);
  }

  /**
   * Evaluate plate or cone friction clutch capacity and contact pressure.
   * Inputs:
   *   type: 'plate' | 'cone'
   *   mu: friction coefficient
   *   F: axial clamping force (N)
   *   ri, ro: inner / outer friction radii (mm)
   *   z: number of active friction faces (integer >= 1)
   *   alphaDeg: cone half-angle in degrees (used when type === 'cone')
   *   Tdemand: nominal demand torque (N·m)
   *   K: service factor (>= 1)
   *   pAllow: allowable contact pressure (MPa = N/mm²)
   */
  function evaluateFriction(p) {
    const type = p.type === 'cone' ? 'cone' : 'plate';
    const mu = Number(p.mu);
    const F = Number(p.F);
    const ri = Number(p.ri);
    const ro = Math.max(ri + 1, Number(p.ro));
    const z = Math.max(1, Math.round(Number(p.z)));
    const alphaDeg = Number(p.alphaDeg ?? 12);
    const alphaRad = alphaDeg * DEG;
    const sinA = type === 'cone' ? Math.sin(alphaRad) : 1;
    const cosA = type === 'cone' ? Math.cos(alphaRad) : 0;
    const Tdemand = Number(p.Tdemand);
    const K = Number(p.K);
    const pAllow = Number(p.pAllow);

    const rmUW_mm = meanRadiusUniformWear(ri, ro);
    const rmUP_mm = meanRadiusUniformPressure(ri, ro);
    const rmUW_m = rmUW_mm / 1000;
    const rmUP_m = rmUP_mm / 1000;

    // Normal force per interface (N): F for plate, F / sin(alpha) for cone
    const N = F / sinA;

    // Torque capacity (N·m):
    // Plate: T = mu * F * z * r_m
    // Cone:  T = mu * F * z * r_m / sin(alpha)
    const T_uw = (mu * F * z * rmUW_m) / sinA;
    const T_up = (mu * F * z * rmUP_m) / sinA;

    // Axial engaging force including axial cone sliding friction (Mott Eq. 22-13 context)
    const F_engage = type === 'cone' ? N * (sinA + mu * cosA) : F;
    const selfLockAngleDeg = Math.atan(mu) / DEG;
    const selfLocking = type === 'cone' && alphaDeg <= selfLockAngleDeg;

    // Projected annular area (mm²) and actual slant/face area per interface (mm²)
    const areaProj_mm2 = Math.PI * (ro * ro - ri * ri);
    const areaFace_mm2 = areaProj_mm2 / sinA;

    // Contact pressure (MPa = N/mm²):
    // Uniform pressure: p_up = N / areaFace = F / (pi * (ro^2 - ri^2))
    const p_up = F / areaProj_mm2;
    // Uniform wear (p * r = const = p_max * r_i):
    // F = integral_{r_i}^{r_o} (p_max * r_i / r) * 2*pi*r dr = 2*pi*p_max*r_i*(r_o - r_i)
    const p_max_uw = F / (2 * Math.PI * ri * (ro - ri));
    const p_min_uw = p_max_uw * (ri / ro);

    const Treq = K * Tdemand;
    const capacityPass = T_uw >= Treq;
    const capacityPassUP = T_up >= Treq;
    const pressurePass = p_max_uw <= pAllow;
    const pressurePassUP = p_up <= pAllow;
    const safetyFactor = Tdemand > 0 ? T_uw / Tdemand : Infinity;
    const torqueMargin = Treq > 0 ? T_uw / Treq : Infinity;

    return {
      type, mu, F, ri, ro, z, alphaDeg, sinA, N, F_engage,
      selfLockAngleDeg, selfLocking,
      rmUW_mm, rmUP_mm, rmUW_m, rmUP_m,
      T_uw, T_up, Tdemand, K, Treq,
      areaProj_mm2, areaFace_mm2,
      p_up, p_max_uw, p_min_uw, pAllow,
      capacityPass, capacityPassUP, pressurePass, pressurePassUP,
      safetyFactor, torqueMargin,
      pUniformWearAt: r => (r >= ri && r <= ro ? p_max_uw * (ri / r) : 0),
      pUniformPressureAt: r => (r >= ri && r <= ro ? p_up : 0)
    };
  }

  /* ---------- 3 · Engagement Dynamics & Slip Heat ---------- */

  /**
   * Two-inertia slip model with constant-speed driver ω₁:
   * Driven inertia J₂ with constant load torque T_L, clutch torque T_c with optional linear ramp time t_r.
   * Inputs:
   *   n1: driver speed (rpm)
   *   n20: initial driven speed (rpm, default 0)
   *   J2: driven moment of inertia (kg·m²)
   *   Tc: steady clutch slip torque (N·m)
   *   TL: constant resisting load torque (N·m)
   *   tr: linear torque ramp time (s, >= 0)
   *   mPlate: heat-absorbing mass (kg)
   *   cPlate: specific heat capacity (J/(kg·K))
   *   dTLimit: allowable temperature rise (K)
   */
  function evaluateEngagement(p) {
    const n1 = Math.max(1, Number(p.n1));
    const n20 = Math.max(0, Math.min(n1, Number(p.n20 ?? 0)));
    const omega1 = rpmToRad(n1);
    const omega20 = rpmToRad(n20);
    const dOmega0 = omega1 - omega20;
    const J2 = Math.max(1e-4, Number(p.J2));
    const Tc = Math.max(0, Number(p.Tc));
    const TL = Math.max(0, Number(p.TL));
    const tr = Math.max(0, Number(p.tr ?? 0));
    const mPlate = Math.max(0.05, Number(p.mPlate));
    const cPlate = Math.max(50, Number(p.cPlate ?? 460));
    const dTLimit = Math.max(1, Number(p.dTLimit ?? 40));

    // Analytic step-torque (t_r = 0) baseline for direct comparison
    const canLock = dOmega0 <= 1e-12 || Tc > TL;
    const analyticTs = canLock ? (dOmega0 <= 1e-12 ? 0 : (J2 * dOmega0) / (Tc - TL)) : Infinity;
    const analyticE = canLock ? (dOmega0 <= 1e-12 ? 0 : 0.5 * J2 * dOmega0 * dOmega0 * (Tc / (Tc - TL))) : Infinity;

    if (dOmega0 <= 1e-12) {
      return {
        canLock: true, lockUp: true,
        omega1, omega20, n1, n20, J2, Tc, TL, tr, mPlate, cPlate, dTLimit,
        slipTime: 0, slipHeat: 0, peakPower: 0, peakPowerTime: 0,
        deltaT: 0, thermalPass: true,
        kineticGain: 0, loadWork: 0, driverWork: 0,
        analyticTs: 0, analyticE: 0,
        series: [
          { t: 0, omega1, omega2: omega1, T: Tc, P: 0 },
          { t: 0.5, omega1, omega2: omega1, T: TL, P: 0 }
        ]
      };
    }

    if (!canLock) {
      // Clutch never reaches lock-up (Tc <= TL); generate a 2.0 s diagnostic preview
      const tEnd = Math.max(1.5, tr * 2 + 1.0);
      const steps = 160;
      const series = [];
      let Epreview = 0;
      let peakP = 0;
      let peakPt = 0;
      let w2 = omega20;
      const dt = tEnd / steps;
      for (let i = 0; i <= steps; i++) {
        const t = i * dt;
        const T = tr > 0 && t < tr ? Tc * (t / tr) : Tc;
        const P = T * Math.max(0, omega1 - w2);
        if (P > peakP) { peakP = P; peakPt = t; }
        series.push({ t, omega1, omega2: w2, T, P });
        if (i < steps) {
          const tMid = t + 0.5 * dt;
          const Tmid = tr > 0 && tMid < tr ? Tc * (tMid / tr) : Tc;
          const dw = ((Tmid - TL) / J2) * dt;
          const wNext = Math.max(0, w2 + dw);
          Epreview += Tmid * Math.max(0, omega1 - 0.5 * (w2 + wNext)) * dt;
          w2 = wNext;
        }
      }
      return {
        canLock: false, lockUp: false,
        omega1, omega20, n1, n20, J2, Tc, TL, tr, mPlate, cPlate, dTLimit,
        slipTime: Infinity, slipHeat: Infinity, previewHeat: Epreview,
        peakPower: peakP, peakPowerTime: peakPt,
        deltaT: Infinity, thermalPass: false,
        kineticGain: 0, loadWork: 0, driverWork: Infinity,
        analyticTs: Infinity, analyticE: Infinity,
        series
      };
    }

    // Lock-up reachable (Tc > TL).
    // Exact piecewise-closed-form solution for tr = 0 OR omega20 = 0; RK4 fallback for general omega20 > 0 & tr > 0.
    let slipTime, slipHeat, peakPower, peakPowerTime, kineticGain, loadWork, driverWork;
    const series = [];

    if (tr === 0) {
      slipTime = analyticTs;
      slipHeat = analyticE;
      peakPower = Tc * dOmega0;
      peakPowerTime = 0;
      kineticGain = 0.5 * J2 * (omega1 * omega1 - omega20 * omega20);
      loadWork = TL * 0.5 * (omega1 + omega20) * slipTime;
      driverWork = Tc * omega1 * slipTime;

      const Npts = 160;
      const tPlotEnd = slipTime * 1.25;
      const a2 = (Tc - TL) / J2;
      for (let i = 0; i <= Npts; i++) {
        const t = (i / Npts) * slipTime;
        const w2 = omega20 + a2 * t;
        series.push({ t, omega1, omega2: w2, T: Tc, P: Tc * (omega1 - w2) });
      }
      // Locked post-engagement plateau
      series.push({ t: slipTime, omega1, omega2: omega1, T: TL, P: 0 });
      series.push({ t: tPlotEnd, omega1, omega2: omega1, T: TL, P: 0 });
    } else if (omega20 === 0) {
      // Exact piecewise analytic integration from rest with linear torque ramp T(t) = Tc * (t / tr)
      const t0 = tr * (TL / Tc); // breakaway time where T(t) = TL
      const w2AtTr = ((Tc - TL) * (Tc - TL) * tr) / (2 * J2 * Tc);

      // Helper: exact integral of P(t) = (Tc/tr)*t * (omega1 - (Tc/(2*J2*tr))*(t - t0)^2) from t0 to tEnd
      // Let u = t - t0, t = u + t0, du = dt, U = tEnd - t0:
      // P = (Tc/tr) * [ omega1*(u + t0) - (Tc/(2*J2*tr))*(u^3 + t0*u^2) ]
      const rampHeatPhase2 = tEnd => {
        const U = Math.max(0, tEnd - t0);
        const term1 = omega1 * (0.5 * U * U + t0 * U);
        const term2 = (Tc / (2 * J2 * tr)) * (0.25 * U * U * U * U + (t0 / 3) * U * U * U);
        return (Tc / tr) * (term1 - term2);
      };

      const E1 = 0.5 * TL * omega1 * t0; // Phase 1: 0 <= t <= t0, w2 = 0
      if (w2AtTr >= omega1) {
        // Lock-up occurs during ramp (t0 < ts <= tr)
        slipTime = t0 + Math.sqrt((2 * J2 * tr * omega1) / Tc);
        slipHeat = E1 + rampHeatPhase2(slipTime);
        const U = slipTime - t0;
        loadWork = TL * (Tc / (6 * J2 * tr)) * U * U * U;
        driverWork = 0.5 * (Tc / tr) * slipTime * slipTime * omega1;
      } else {
        // Lock-up occurs after ramp (ts > tr)
        const dt3 = (J2 * (omega1 - w2AtTr)) / (Tc - TL);
        slipTime = tr + dt3;
        const E2 = rampHeatPhase2(tr);
        const E3 = 0.5 * Tc * (omega1 - w2AtTr) * dt3;
        slipHeat = E1 + E2 + E3;
        const U = tr - t0;
        const theta2 = (Tc / (6 * J2 * tr)) * U * U * U;
        const theta3 = 0.5 * (w2AtTr + omega1) * dt3;
        loadWork = TL * (theta2 + theta3);
        driverWork = (0.5 * Tc * tr + Tc * dt3) * omega1;
      }
      kineticGain = 0.5 * J2 * omega1 * omega1;

      // Peak slip power: check t0, min(tr, slipTime), and critical root in Phase 2
      // P'(u) = (Tc/tr) * [ omega1 - (Tc/(2*J2*tr))*(3*u^2 + 2*t0*u) ] = 0
      // => 3 u^2 + 2 t0 u - (2 J2 tr omega1 / Tc) = 0
      const evalP = t => {
        if (t >= slipTime) return 0;
        if (t <= t0) return (Tc / tr) * t * omega1;
        if (t <= tr) {
          const u = t - t0;
          const w2 = (Tc / (2 * J2 * tr)) * u * u;
          return (Tc / tr) * t * Math.max(0, omega1 - w2);
        }
        const w2 = w2AtTr + ((Tc - TL) / J2) * (t - tr);
        return Tc * Math.max(0, omega1 - w2);
      };
      const evalW2 = t => {
        if (t >= slipTime) return omega1;
        if (t <= t0) return 0;
        if (t <= tr) {
          const u = t - t0;
          return (Tc / (2 * J2 * tr)) * u * u;
        }
        return w2AtTr + ((Tc - TL) / J2) * (t - tr);
      };

      const cands = [0, t0, Math.min(tr, slipTime)];
      const disc = 4 * t0 * t0 + 12 * ((2 * J2 * tr * omega1) / Tc);
      const uCrit = (-2 * t0 + Math.sqrt(disc)) / 6;
      const tCrit = t0 + uCrit;
      if (tCrit > t0 && tCrit < Math.min(tr, slipTime)) cands.push(tCrit);

      peakPower = 0;
      peakPowerTime = 0;
      for (const tc of cands) {
        const Pval = evalP(tc);
        if (Pval > peakPower) { peakPower = Pval; peakPowerTime = tc; }
      }

      // Build clean sample array including exact breakpoints
      const Npts = 180;
      const tsSet = new Set([0, t0, Math.min(tr, slipTime), slipTime]);
      if (tCrit > t0 && tCrit < Math.min(tr, slipTime)) tsSet.add(tCrit);
      for (let i = 1; i < Npts; i++) tsSet.add((i / Npts) * slipTime);
      const tArr = [...tsSet].filter(t => t >= 0 && t <= slipTime).sort((a, b) => a - b);
      for (const t of tArr) {
        const T = t < tr ? Tc * (t / tr) : Tc;
        series.push({ t, omega1, omega2: evalW2(t), T, P: evalP(t) });
      }
      series.push({ t: slipTime, omega1, omega2: omega1, T: TL, P: 0 });
      series.push({ t: slipTime * 1.25, omega1, omega2: omega1, T: TL, P: 0 });
    } else {
      // General case: omega20 > 0 and tr > 0 (high-resolution trapezoidal integration)
      const tUpper = analyticTs + tr * 2 + 1;
      const dt = Math.min(tr / 200, tUpper / 2000, 1e-3);
      let t = 0;
      let w2 = omega20;
      let E = 0;
      let Wload = 0;
      let Wdrv = 0;
      peakPower = 0;
      peakPowerTime = 0;
      const raw = [{ t: 0, omega1, omega2: w2, T: 0, P: 0 }];
      const maxIter = 200000;
      for (let k = 0; k < maxIter; k++) {
        const T0 = t < tr ? Tc * (t / tr) : Tc;
        const tMid = t + 0.5 * dt;
        const Tmid = tMid < tr ? Tc * (tMid / tr) : Tc;
        const aMid = (Tmid - TL) / J2;
        const wNextRaw = w2 + aMid * dt;
        const wNext = Math.max(0, wNextRaw);
        if (wNext >= omega1) {
          const frac = (omega1 - w2) / Math.max(1e-12, wNext - w2);
          const dtf = dt * frac;
          const tEnd = t + dtf;
          const Tavg = 0.5 * (T0 + (tEnd < tr ? Tc * (tEnd / tr) : Tc));
          const wAvg = 0.5 * (w2 + omega1);
          E += Tavg * (omega1 - wAvg) * dtf;
          Wload += TL * wAvg * dtf;
          Wdrv += Tavg * omega1 * dtf;
          slipTime = tEnd;
          raw.push({ t: tEnd, omega1, omega2: omega1, T: tEnd < tr ? Tc * (tEnd / tr) : Tc, P: 0 });
          break;
        }
        const tNext = t + dt;
        const T1 = tNext < tr ? Tc * (tNext / tr) : Tc;
        const P1 = T1 * (omega1 - wNext);
        if (P1 > peakPower) { peakPower = P1; peakPowerTime = tNext; }
        E += Tmid * (omega1 - 0.5 * (w2 + wNext)) * dt;
        Wload += TL * 0.5 * (w2 + wNext) * dt;
        Wdrv += Tmid * omega1 * dt;
        t = tNext;
        w2 = wNext;
        if (k % Math.max(1, Math.floor(2000 / 160)) === 0) {
          raw.push({ t, omega1, omega2: w2, T: T1, P: P1 });
        }
      }
      slipHeat = E;
      loadWork = Wload;
      driverWork = Wdrv;
      kineticGain = 0.5 * J2 * (omega1 * omega1 - omega20 * omega20);
      // Downsample cleanly
      const stride = Math.max(1, Math.floor(raw.length / 180));
      for (let i = 0; i < raw.length; i += stride) series.push(raw[i]);
      if (series[series.length - 1] !== raw[raw.length - 1]) series.push(raw[raw.length - 1]);
      series.push({ t: slipTime, omega1, omega2: omega1, T: TL, P: 0 });
      series.push({ t: slipTime * 1.25, omega1, omega2: omega1, T: TL, P: 0 });
    }

    const deltaT = slipHeat / (mPlate * cPlate);
    const thermalPass = deltaT <= dTLimit;

    return {
      canLock: true, lockUp: true,
      omega1, omega20, n1, n20, J2, Tc, TL, tr, mPlate, cPlate, dTLimit,
      slipTime, slipHeat, peakPower, peakPowerTime,
      deltaT, thermalPass,
      kineticGain, loadWork, driverWork,
      analyticTs, analyticE,
      series
    };
  }

  /* ---------- 4A · Centrifugal Shoe Clutch ---------- */

  /**
   * Centrifugal shoe clutch:
   *   T(ω) = n · μ · r_d · max(0, m · r_g · ω² − F_spring)
   *   ω_e  = √(F_spring / (m · r_g))
   * Inputs:
   *   n: number of shoes
   *   mu: friction coefficient
   *   rd: drum inner radius (mm)
   *   m: mass per shoe (kg)
   *   rg: shoe CG radius (mm)
   *   Fspring: radial spring preload per shoe (N)
   *   nRun: operating speed (rpm)
   *   Tload: resisting load torque (N·m)
   */
  function evaluateCentrifugal(p) {
    const n = Math.max(1, Math.round(Number(p.n)));
    const mu = Number(p.mu);
    const rd = Number(p.rd);
    const rd_m = rd / 1000;
    const m = Math.max(1e-4, Number(p.m));
    const rg = Math.min(rd - 1, Math.max(1, Number(p.rg)));
    const rg_m = rg / 1000;
    const Fspring = Math.max(0, Number(p.Fspring));
    const nRun = Math.max(0, Number(p.nRun));
    const omegaRun = rpmToRad(nRun);
    const Tload = Math.max(0, Number(p.Tload));

    const omegaE = Math.sqrt(Fspring / (m * rg_m));
    const nE = radToRpm(omegaE);

    const torqueAtOmega = w => {
      const Fn = m * rg_m * w * w - Fspring;
      return Fn > 0 ? n * mu * rd_m * Fn : 0;
    };

    const Fc_run = m * rg_m * omegaRun * omegaRun;
    const Fn_run = Math.max(0, Fc_run - Fspring);
    const T_run = n * mu * rd_m * Fn_run;

    const omegaLock = Math.sqrt((Fspring + Tload / (n * mu * rd_m)) / (m * rg_m));
    const nLock = radToRpm(omegaLock);

    const engaged = omegaRun > omegaE;
    const holdsLoad = T_run >= Tload;
    const safetyFactor = Tload > 0 ? T_run / Tload : Infinity;

    return {
      n, mu, rd, rd_m, m, rg, rg_m, Fspring, nRun, omegaRun, Tload,
      omegaE, nE, omegaLock, nLock,
      Fc_run, Fn_run, T_run,
      engaged, holdsLoad, safetyFactor,
      torqueAtOmega,
      torqueAtRpm: rpm => torqueAtOmega(rpmToRad(rpm))
    };
  }

  /* ---------- 4B · Shear-Pin Coupling ---------- */

  /**
   * Shear-pin coupling:
   *   T_break = τ_u · (π d² / 4) · R · n_planes
   * Inputs:
   *   tauU: ultimate shear strength (MPa = N/mm²)
   *   d: pin neck diameter (mm)
   *   R: pitch radius of pins (mm)
   *   nPlanes: total shear planes (pins × planes per pin)
   *   Ttarget: target breaking torque (N·m)
   */
  function evaluateShearPin(p) {
    const tauU = Math.max(1, Number(p.tauU));
    const d = Math.max(0.5, Number(p.d));
    const R = Math.max(5, Number(p.R));
    const R_m = R / 1000;
    const nPlanes = Math.max(1, Math.round(Number(p.nPlanes)));
    const Ttarget = Math.max(1, Number(p.Ttarget));

    const areaSingle_mm2 = (Math.PI * d * d) / 4;
    const shearForcePerPlane = tauU * areaSingle_mm2; // N
    const Tbreak = shearForcePerPlane * R_m * nPlanes; // N·m

    // Inverse: required diameter for target breaking torque
    const dReq = Math.sqrt((4 * Ttarget) / (Math.PI * tauU * R_m * nPlanes));
    const ratio = Tbreak / Ttarget;
    const withinBand = ratio >= 0.90 && ratio <= 1.15;

    return {
      tauU, d, R, R_m, nPlanes, Ttarget,
      areaSingle_mm2, shearForcePerPlane, Tbreak, dReq, ratio, withinBand,
      breakTorqueAtD: diam => tauU * ((Math.PI * diam * diam) / 4) * R_m * nPlanes
    };
  }

  /* ---------- 4C · Friction Slip Clutch (Torque Limiter) ---------- */

  /**
   * Friction slip clutch (torque limiter):
   *   T_lim = μ · F · z · r_m   (uniform wear r_m = (r_o + r_i)/2)
   * Inputs:
   *   mu: friction coefficient
   *   F: spring clamping force (N)
   *   z: number of active friction faces
   *   ri, ro: inner / outer friction radii (mm)
   *   Tnom: normal operating torque (N·m)
   *   TmaxDrive: maximum allowable drivetrain torque (N·m)
   *   nSlip: shaft speed during overload slip (rpm)
   */
  function evaluateSlipClutch(p) {
    const mu = Number(p.mu);
    const F = Math.max(0, Number(p.F));
    const z = Math.max(1, Math.round(Number(p.z)));
    const ri = Number(p.ri);
    const ro = Math.max(ri + 1, Number(p.ro));
    const Tnom = Math.max(0, Number(p.Tnom));
    const TmaxDrive = Math.max(Tnom + 1, Number(p.TmaxDrive));
    const nSlip = Math.max(0, Number(p.nSlip ?? 900));

    const rm_mm = meanRadiusUniformWear(ri, ro);
    const rm_m = rm_mm / 1000;
    const Tlim = mu * F * z * rm_m;

    const pMean = F / (Math.PI * (ro * ro - ri * ri));
    const pMax = F / (2 * Math.PI * ri * (ro - ri));
    const slipPowerW = Tlim * rpmToRad(nSlip);

    const FminForNom = Tnom / (mu * z * rm_m);
    const FmaxForProtect = TmaxDrive / (mu * z * rm_m);

    const holdsNom = Tlim >= Tnom;
    const protectsDrive = Tlim <= TmaxDrive;
    const windowPass = holdsNom && protectsDrive;

    return {
      mu, F, z, ri, ro, rm_mm, rm_m, Tlim,
      pMean, pMax, slipPowerW, nSlip,
      Tnom, TmaxDrive, FminForNom, FmaxForProtect,
      holdsNom, protectsDrive, windowPass
    };
  }

  const api = {
    CLUTCH_TYPES,
    DEMO_CENTRIFUGAL,
    rpmToRad,
    radToRpm,
    evaluateType,
    meanRadiusUniformWear,
    meanRadiusUniformPressure,
    evaluateFriction,
    evaluateEngagement,
    evaluateCentrifugal,
    evaluateShearPin,
    evaluateSlipClutch
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ClutchModel = api;
})(this);
