/* Bearing Lab · pure mathematical model (no DOM access).
   Formulas verified against:
   - Roloff/Matek Maschinenelemente, 20th ed. (2011), §4.4 pp. 74-76, §14.3.2 pp. 502-504
   - Niemann et al., Maschinenelemente 1, 5th ed., §13.2 pp. 370-373, Tab. 13.1 & 13.3
   - Harris & Kotzalas, Rolling Bearing Analysis, 5th ed. (2006/2007), Ch. 1, 6, 10, 11
   - Mobley, Vibration Fundamentals (1999), Ch. 15 pp. 156-157
*/
(function (root) {
  'use strict';

  const DEG = Math.PI / 180;

  /* ---------- 1. Bearing types catalog (9 rolling-bearing families) ---------- */
  const BEARING_TYPES = [
    {
      id: 'deep-groove',
      no: 1,
      name: 'Deep-groove ball',
      shortName: 'Deep-groove ball',
      contact: 'Point',
      contactAngleLabel: '0° nominal (shifts under axial load)',
      radial: 'High',
      axial: 'Moderate (two-way)',
      misalignment: 'Low',
      speed: 'High',
      axialDir: 'two-way',
      radialScore: 4.2,
      axialScore: 2.8,
      misalignScore: 1.5,
      speedScore: 5.0,
      summary: 'Symmetric deep raceway grooves carry radial load and moderate reversing axial load at high speed with low friction.'
    },
    {
      id: 'angular-contact',
      no: 2,
      name: 'Angular-contact ball',
      shortName: 'Angular-contact',
      contact: 'Point',
      contactAngleLabel: '15°–40°',
      radial: 'High',
      axial: 'High (one-way)',
      misalignment: 'Low',
      speed: 'High',
      axialDir: 'one-way',
      radialScore: 4.0,
      axialScore: 4.4,
      misalignScore: 1.0,
      speedScore: 4.6,
      summary: 'Offset raceway shoulders transmit combined radial and one-way axial loads along an inclined contact line; usually mounted in matched O or X pairs.'
    },
    {
      id: 'self-aligning-ball',
      no: 3,
      name: 'Self-aligning ball',
      shortName: 'Self-aligning ball',
      contact: 'Point',
      contactAngleLabel: 'Double-row, spherical outer race',
      radial: 'Moderate',
      axial: 'Low (two-way)',
      misalignment: 'High',
      speed: 'High',
      axialDir: 'two-way',
      radialScore: 3.2,
      axialScore: 1.6,
      misalignScore: 5.0,
      speedScore: 4.2,
      summary: 'Two ball rows run inside a common spherical outer raceway, tolerating shaft deflection and housing misalignment at low friction.'
    },
    {
      id: 'cylindrical-roller',
      no: 4,
      name: 'Cylindrical roller',
      shortName: 'Cylindrical roller',
      contact: 'Line',
      contactAngleLabel: '0°',
      radial: 'Very high',
      axial: 'None (NU/N)',
      misalignment: 'Low',
      speed: 'High',
      axialDir: 'none',
      radialScore: 5.0,
      axialScore: 0.4,
      misalignScore: 1.0,
      speedScore: 4.2,
      summary: 'Line contact along cylindrical rollers delivers high radial stiffness and capacity; flangeless ring designs (NU/N) permit free axial thermal expansion.'
    },
    {
      id: 'needle-roller',
      no: 5,
      name: 'Needle roller',
      shortName: 'Needle roller',
      contact: 'Line',
      contactAngleLabel: '0° (high L/d rollers)',
      radial: 'Very high',
      axial: 'None',
      misalignment: 'None',
      speed: 'Moderate',
      axialDir: 'none',
      radialScore: 4.7,
      axialScore: 0.0,
      misalignScore: 0.3,
      speedScore: 3.0,
      summary: 'Long slender rollers pack high radial load capacity into minimal radial section height; carries radial load only and needs rigid alignment.'
    },
    {
      id: 'spherical-roller',
      no: 6,
      name: 'Spherical roller',
      shortName: 'Spherical roller',
      contact: 'Line',
      contactAngleLabel: 'Double-row, spherical outer race',
      radial: 'Very high',
      axial: 'Moderate (two-way)',
      misalignment: 'High',
      speed: 'Moderate',
      axialDir: 'two-way',
      radialScore: 5.0,
      axialScore: 3.3,
      misalignScore: 5.0,
      speedScore: 2.8,
      summary: 'Two rows of barrel rollers inside a spherical outer raceway combine very high radial capacity, moderate two-way thrust, and self-alignment.'
    },
    {
      id: 'tapered-roller',
      no: 7,
      name: 'Tapered roller',
      shortName: 'Tapered roller',
      contact: 'Line',
      contactAngleLabel: '10°–30° (conical apex on axis)',
      radial: 'Very high',
      axial: 'High (one-way)',
      misalignment: 'Low',
      speed: 'Moderate',
      axialDir: 'one-way',
      radialScore: 4.8,
      axialScore: 4.5,
      misalignScore: 0.8,
      speedScore: 3.0,
      summary: 'Conical rollers and raceways meeting at a common axis apex carry heavy combined radial and one-way thrust loads; typically paired in O or X layouts.'
    },
    {
      id: 'thrust-ball',
      no: 8,
      name: 'Thrust ball',
      shortName: 'Thrust ball',
      contact: 'Point',
      contactAngleLabel: '90°',
      radial: 'None',
      axial: 'High (one-way)',
      misalignment: 'None',
      speed: 'Moderate',
      axialDir: 'one-way',
      radialScore: 0.0,
      axialScore: 4.5,
      misalignScore: 0.2,
      speedScore: 2.5,
      summary: 'Grooved shaft and housing washers carry pure axial loads in one direction (or two-way in double-direction designs) but no radial load.'
    },
    {
      id: 'spherical-roller-thrust',
      no: 9,
      name: 'Spherical roller thrust',
      shortName: 'Spherical thrust',
      contact: 'Line',
      contactAngleLabel: '~45°–55° (spherical housing race)',
      radial: 'Moderate',
      axial: 'Very high (one-way)',
      misalignment: 'High',
      speed: 'Low',
      axialDir: 'one-way',
      radialScore: 2.2,
      axialScore: 5.0,
      misalignScore: 4.8,
      speedScore: 2.0,
      summary: 'Steeply inclined asymmetric barrel rollers in a spherical housing washer handle extreme one-way thrust, some radial load, and shaft misalignment.'
    }
  ];

  /**
   * Evaluate suitability of all 9 bearing types for a given axial load fraction
   * (0 = pure radial, 0.5 = 50/50 combined, 1 = pure axial) and optional misalignment demand.
   */
  function evaluateTypes(axialFraction, requireMisalignment = false) {
    const wA = Math.max(0, Math.min(1, axialFraction));
    const wR = 1 - wA;

    return BEARING_TYPES.map(b => {
      let disqualified = false;
      let reason = '';

      if (wR >= 0.15 && b.radialScore <= 0.1) {
        disqualified = true;
        reason = 'No radial load capacity';
      } else if (wA >= 0.15 && b.axialScore < 1.0) {
        disqualified = true;
        reason = 'No sustained axial capacity';
      } else if (requireMisalignment && b.misalignScore < 3.0) {
        disqualified = true;
        reason = 'Does not accommodate misalignment';
      }

      const loadNorm = (wR * b.radialScore + wA * b.axialScore) / 5.0;
      const rawScore = requireMisalignment
        ? 0.65 * loadNorm + 0.35 * (b.misalignScore / 5.0)
        : loadNorm;

      let status = 'Unsuitable';
      if (!disqualified) {
        if (rawScore >= 0.72) status = 'Recommended';
        else if (rawScore >= 0.48) status = 'Possible';
        else {
          status = 'Unsuitable';
          reason = wA > 0.5 ? 'Limited axial rating' : 'Limited radial rating';
        }
      }

      return Object.assign({}, b, {
        score: disqualified ? 0 : rawScore,
        status,
        reason
      });
    });
  }

  /* ---------- 2. Kinematics (Harris Ch. 10 Eqs. 10.2-10.17; Mobley pp. 156-157) ---------- */
  /**
   * Compute pure-rolling bearing kinematics and geometric fit.
   * @param {object} p
   * @param {number} p.n       Inner-ring (shaft) speed [rpm]
   * @param {number} [p.no=0]  Outer-ring speed [rpm]
   * @param {number} p.d       Ball diameter [mm]
   * @param {number} p.Dpw     Pitch diameter [mm]
   * @param {number} p.Z       Number of balls
   * @param {number} p.alphaDeg Contact angle [deg]
   */
  function kinematics({ n, no = 0, d, Dpw, Z, alphaDeg = 0 }) {
    const alphaRad = alphaDeg * DEG;
    const cosA = Math.cos(alphaRad);
    const gamma = (d / Dpw) * cosA;

    const fi = n / 60;
    const fo = no / 60;
    const fRel = Math.abs(fi - fo);

    // Harris Eq. 10.9: cage rotational speed in stationary frame
    const nc = 0.5 * (n * (1 - gamma) + no * (1 + gamma));
    const fc = nc / 60;

    // Harris Eq. 10.13: ball spin speed relative to cage (signed: opposite to ni when no = 0)
    const nbRel = (Dpw / (2 * d)) * (1 - gamma * gamma) * (no - n);
    const fbRel = nbRel / 60;

    // Characteristic frequencies [Hz] (Mobley pp. 156-157)
    // Relative to stationary outer race, FTF = |fc - fo| = 0.5 * |fi - fo| * (1 - gamma)
    const ftf = 0.5 * fRel * (1 - gamma);
    const bsf = (Dpw / (2 * d)) * fRel * (1 - gamma * gamma);
    const bsfDefect = 2 * bsf; // Ball defect hits both inner and outer races per spin rev
    const bpfo = 0.5 * Z * fRel * (1 - gamma);
    const bpfi = 0.5 * Z * fRel * (1 + gamma);

    // Angular velocities [rad/s] for animation
    const omegaI = 2 * Math.PI * fi;
    const omegaO = 2 * Math.PI * fo;
    const omegaC = 2 * Math.PI * fc;
    const omegaBRel = 2 * Math.PI * fbRel;
    const omegaBWorld = omegaC + omegaBRel;

    // Pitch-circle geometric fit check
    const pitchCircumference = Math.PI * Dpw;
    const totalBallWidth = Z * d;
    const circMargin = pitchCircumference - totalBallWidth;
    const chord = Z >= 2 ? Dpw * Math.sin(Math.PI / Z) : Infinity;
    const ballClearance = chord - d;
    const fillRatio = totalBallWidth / pitchCircumference;
    const innerRaceRadius = 0.5 * (Dpw - d);
    const outerRaceRadius = 0.5 * (Dpw + d);

    const fitOk = totalBallWidth < pitchCircumference && ballClearance > 0 && d < Dpw && innerRaceRadius > 0;
    const fitTight = fitOk && ballClearance < 0.1 * d;

    return {
      gamma,
      fi,
      fo,
      fRel,
      nc,
      fc,
      nbRel,
      fbRel,
      ftf,
      bsf,
      bsfDefect,
      bpfo,
      bpfi,
      omegaI,
      omegaO,
      omegaC,
      omegaBRel,
      omegaBWorld,
      pitchCircumference,
      totalBallWidth,
      circMargin,
      chord,
      ballClearance,
      fillRatio,
      innerRaceRadius,
      outerRaceRadius,
      fitOk,
      fitTight
    };
  }

  /* ---------- 3. Basic Rating Life (Roloff/Matek Eqs. 14.5a, 14.6; Harris Eq. 11.167) ---------- */
  /**
   * Compute equivalent dynamic load P, basic rating life L10 [10^6 rev] and L10h [h].
   * @param {object} p
   * @param {'ball'|'roller'} p.type  Bearing element family (p=3 ball, p=10/3 roller)
   * @param {number} p.C              Basic dynamic load rating [kN]
   * @param {number} p.Fr             Radial load [kN]
   * @param {number} p.Fa             Axial load [kN]
   * @param {number} p.X              Radial load factor [-]
   * @param {number} p.Y              Axial load factor [-]
   * @param {number} p.n              Shaft speed [rpm]
   * @param {number} p.Lreq           Target life [h]
   */
  function ratingLife({ type = 'ball', C, Fr, Fa, X, Y, n, Lreq }) {
    const p = type === 'roller' ? 10 / 3 : 3;
    const P = X * Fr + Y * Fa;
    const validLoad = P > 0;
    const safetyRatio = validLoad ? C / P : Infinity;
    const L10 = validLoad ? Math.pow(C / P, p) : Infinity;
    const L10h = (validLoad && n > 0) ? (1e6 / (60 * n)) * L10 : Infinity;
    const Creq = (validLoad && n > 0 && Lreq > 0)
      ? P * Math.pow((60 * n * Lreq) / 1e6, 1 / p)
      : 0;
    const pass = validLoad && L10h >= Lreq * (1 - 1e-12);
    const lifeRatio = Lreq > 0 ? L10h / Lreq : Infinity;

    return {
      p,
      P,
      validLoad,
      safetyRatio,
      L10,
      L10h,
      Creq,
      pass,
      lifeRatio
    };
  }

  /* ---------- 4. Hertzian Contact: Point vs Line (Niemann Tab. 13.1 & 13.3; Roloff §4.4; Harris §6.3) ---------- */
  /**
   * Combined (reduced) elastic modulus E* [MPa].
   */
  function reducedModulus(E1, nu1, E2, nu2) {
    return 1 / ((1 - nu1 * nu1) / E1 + (1 - nu2 * nu2) / E2);
  }

  /**
   * Compare circular point contact (sphere of radius R on flat) vs ideal line contact
   * (cylinder of radius R and length L on flat) under the same normal force F [N].
   * @param {object} p
   * @param {number} p.F       Normal contact load [N]
   * @param {number} p.R       Equivalent rolling-element radius [mm]
   * @param {number} p.L       Effective roller contact length [mm]
   * @param {number} p.E1      Young's modulus of body 1 [MPa]
   * @param {number} p.nu1     Poisson's ratio of body 1 [-]
   * @param {number} p.E2      Young's modulus of body 2 [MPa]
   * @param {number} p.nu2     Poisson's ratio of body 2 [-]
   * @param {number} p.pAllow  Allowable Hertz pressure [MPa]
   */
  function hertzContact({ F, R, L, E1 = 210000, nu1 = 0.3, E2 = 210000, nu2 = 0.3, pAllow = 4000 }) {
    const EStar = reducedModulus(E1, nu1, E2, nu2);

    // Point contact: sphere of radius R on flat plane
    const a = Math.cbrt((3 * F * R) / (4 * EStar));
    const p0Point = Math.cbrt((6 * F * EStar * EStar) / (Math.PI * Math.PI * Math.PI * R * R));
    const areaPoint = Math.PI * a * a;
    const pmPoint = F > 0 ? F / areaPoint : 0;
    const tauMaxPoint = 0.310 * p0Point; // Niemann Tab. 13.3
    const zTauPoint = 0.47 * a;

    // Line contact: cylinder of radius R, length L on flat plane
    const b = Math.sqrt((4 * F * R) / (Math.PI * L * EStar));
    const p0Line = Math.sqrt((F * EStar) / (Math.PI * R * L));
    const areaLine = 2 * b * L;
    const pmLine = F > 0 ? F / areaLine : 0;
    const tauMaxLine = 0.304 * p0Line; // Niemann Tab. 13.3
    const zTauLine = 0.78 * b;

    const pressureRatio = p0Line > 0 ? p0Point / p0Line : Infinity;
    const areaRatio = areaPoint > 0 ? areaLine / areaPoint : Infinity;
    const pointPass = p0Point <= pAllow;
    const linePass = p0Line <= pAllow;

    return {
      EStar,
      point: {
        a,
        diameter: 2 * a,
        p0: p0Point,
        pm: pmPoint,
        area: areaPoint,
        tauMax: tauMaxPoint,
        zTau: zTauPoint,
        pass: pointPass
      },
      line: {
        b,
        width: 2 * b,
        length: L,
        p0: p0Line,
        pm: pmLine,
        area: areaLine,
        tauMax: tauMaxLine,
        zTau: zTauLine,
        pass: linePass
      },
      pressureRatio,
      areaRatio
    };
  }

  const api = {
    BEARING_TYPES,
    evaluateTypes,
    kinematics,
    ratingLife,
    reducedModulus,
    hertzContact
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BearingModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
