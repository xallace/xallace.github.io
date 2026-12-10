/**
 * Suspension Kinematics Lab — Clean-Room First-Principles Kinematic Solver
 *
 * Coordinate convention (ISO 4130, millimeters & degrees):
 *   +X : rearward from front axle centerline
 *   +Y : vehicle right (rear-looking-forward front-view horizontal axis)
 *   +Z : vertical upward from ground plane (Z = 0)
 *
 * Topologies supported:
 *   - 'sla'        : Double Wishbone (Short-Long Arm) front-view 4-bar linkage
 *   - 'macpherson' : MacPherson Strut front-view cosine-law telescopic linkage
 *   - 'live_watts' : Rigid Live Axle with Watts Linkage, Dual Coilovers & CV Plunge
 *
 * Pure mathematics module (zero DOM access). Exported for Node tests (tests/verify.mjs)
 * and browser classic <script> inclusion via window.SuspensionLabModel.
 */
(function (root) {
  'use strict';

  const DEG = Math.PI / 180;
  const RAD = 180 / Math.PI;
  const G_ACCEL = 9.80665;

  const TOPOLOGIES = {
    SLA: 'sla',
    MACPHERSON: 'macpherson',
    LIVE_WATTS: 'live_watts'
  };

  /* ── 2D Euclidean Primitives (Front-View Y-Z Plane) ──────────────────────── */

  function dist2D(a, b) {
    return Math.hypot(b.y - a.y, b.z - a.z);
  }

  function rotatePoint2D(pt, deg, cy, cz) {
    const r = deg * DEG;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const dy = pt.y - cy;
    const dz = pt.z - cz;
    return {
      y: dy * c - dz * s + cy,
      z: dy * s + dz * c + cz
    };
  }

  /**
   * Intersect circle(A, rA) and circle(B, rB) in the (y, z) plane.
   * pickUpper = true returns the intersection with larger z (or +perp when horizontal).
   */
  function intersectCircles2D(A, rA, B, rB, pickPositivePerp) {
    const dy = B.y - A.y;
    const dz = B.z - A.z;
    const d = Math.hypot(dy, dz);
    if (d < 1e-9 || d > rA + rB + 1e-6 || d < Math.abs(rA - rB) - 1e-6) {
      return null;
    }
    const a = (rA * rA - rB * rB + d * d) / (2 * d);
    const h2 = rA * rA - a * a;
    const h = Math.sqrt(Math.max(0, h2));
    const my = A.y + (a * dy) / d;
    const mz = A.z + (a * dz) / d;
    const py = (-dz / d) * h;
    const pz = (dy / d) * h;
    const p1 = { y: my + py, z: mz + pz };
    const p2 = { y: my - py, z: mz - pz };
    if (pickPositivePerp) {
      return p1.z >= p2.z ? p1 : p2;
    }
    return p1.z <= p2.z ? p1 : p2;
  }

  /**
   * Intersect two infinite lines given by point pairs (p1-p2) and (p3-p4).
   */
  function intersectLines2D(p1, p2, p3, p4) {
    const a1 = p2.y - p1.y;
    const b1 = p2.z - p1.z;
    const a2 = p4.y - p3.y;
    const b2 = p4.z - p3.z;
    const det = a1 * b2 - b1 * a2;
    if (Math.abs(det) < 1e-9) {
      return { y: NaN, z: NaN, parallel: true };
    }
    const cy = p3.y - p1.y;
    const cz = p3.z - p1.z;
    const t = (cy * b2 - cz * a2) / det;
    return {
      y: p1.y + t * a1,
      z: p1.z + t * b1,
      parallel: false
    };
  }

  /**
   * Tire geometry from ISO metric sizing (width mm / aspect % / rim in).
   */
  function computeTireMetrics(tire) {
    const rimDia = tire.rimIn * 25.4;
    const sidewall = tire.sectionWidth * (tire.aspectRatio / 100);
    const outerDia = rimDia + 2 * sidewall;
    const unloadedRadius = outerDia / 2;
    const loadedRadius = Math.max(rimDia / 2 + 10, unloadedRadius - tire.staticDeflection);
    const circumference = Math.PI * 2 * loadedRadius;
    return {
      rimDia,
      sidewall,
      outerDia,
      unloadedRadius,
      loadedRadius,
      treadWidth: tire.sectionWidth,
      circumference,
      revsPerKm: 1e6 / circumference
    };
  }

  /* ── Double Wishbone (SLA) Front-View Kinematics Solver ──────────────────── */

  /**
   * Solve one side (+1 = right, -1 = left) of an SLA double wishbone at a given
   * lower-control-arm angle thetaLca (rad, measured from horizontal outward).
   */
  function evalSLASide(side, thetaLca, frameU, frameL, axle, tireM) {
    const ucaLen = axle.ucaLength;
    const lcaLen = axle.lcaLength;

    // Lower ball joint position in global (y, z)
    const lbj = {
      y: frameL.y + side * lcaLen * Math.cos(thetaLca),
      z: frameL.z + lcaLen * Math.sin(thetaLca)
    };

    // Upright local coordinates relative to LBJ at 0° knuckle tilt:
    // Hub is outboard of LBJ by hubToLbjY, above LBJ by hubToLbjZ.
    // UBJ is inboard of Hub by hubToUbjY, above Hub by hubToUbjZ.
    const refHub = { y: side * axle.hubToLbjY, z: axle.hubToLbjZ };
    const refUbj = {
      y: side * (axle.hubToLbjY - axle.hubToUbjY),
      z: axle.hubToLbjZ + axle.hubToUbjZ
    };
    const bjDist = Math.hypot(refUbj.y, refUbj.z);
    const refBjAngle = Math.atan2(refUbj.z, refUbj.y);

    // UBJ lies at intersection of circle(frameU, ucaLen) and circle(lbj, bjDist)
    const ubj = intersectCircles2D(frameU, ucaLen, lbj, bjDist, true);
    if (!ubj) return null;

    // Rigid upright rotation delta from reference orientation
    const curBjAngle = Math.atan2(ubj.z - lbj.z, ubj.y - lbj.y);
    const dAlpha = curBjAngle - refBjAngle; // CCW in (y, z)

    const cosA = Math.cos(dAlpha);
    const sinA = Math.sin(dAlpha);
    function toWorld(localPt) {
      return {
        y: lbj.y + localPt.y * cosA - localPt.z * sinA,
        z: lbj.z + localPt.y * sinA + localPt.z * cosA
      };
    }

    const hub = toWorld(refHub);
    // Wheel center offset from hub mounting face: positive ET shifts wheel center inboard
    const wheelCenterLocal = {
      y: refHub.y - side * axle.wheelOffset,
      z: refHub.z
    };
    const wheelCenter = toWorld(wheelCenterLocal);

    // Contact patch center at bottom of loaded tire along upright vertical axis
    const contactLocal = {
      y: wheelCenterLocal.y,
      z: wheelCenterLocal.z - tireM.loadedRadius
    };
    const tireTopLocal = {
      y: wheelCenterLocal.y,
      z: wheelCenterLocal.z + tireM.unloadedRadius
    };
    const contact = toWorld(contactLocal);
    const tireTop = toWorld(tireTopLocal);

    // Outer tie-rod end on upright (relative to hub)
    const tieEndLocal = {
      y: refHub.y - side * axle.hubToTieRodY,
      z: refHub.z + axle.hubToTieRodZ
    };
    const tieEnd = toWorld(tieEndLocal);

    // Tire camber: negative = top of tire leans inboard toward centerline
    // Upright top vector is (-sinA, cosA). Inboard lean means side * (-sinA) < 0 => camber = -side * dAlpha
    const camberDeg = -side * dAlpha * RAD;

    // Steering axis (LBJ -> UBJ) inclination from vertical (KPI / SAI, positive = top leans inboard)
    const kpiDeg = Math.atan2(side * (lbj.y - ubj.y), ubj.z - lbj.z) * RAD;

    // Steering axis intersection with ground plane z = contact.z
    const saiGround = intersectLines2D(lbj, ubj, { y: 0, z: contact.z }, { y: 1000, z: contact.z });
    // Scrub radius: positive when steering axis hits ground INBOARD of contact patch center
    const scrubRadius = side * (contact.y - saiGround.y);

    // Instant Center = intersection of UCA line and LCA line
    const ic = intersectLines2D(frameU, ubj, frameL, lbj);

    // Arm inclinations relative to horizontal (positive = outer end higher than inner pivot)
    const lcaAngleDeg = Math.atan2(lbj.z - frameL.z, side * (lbj.y - frameL.y)) * RAD;
    const ucaAngleDeg = Math.atan2(ubj.z - frameU.z, side * (ubj.y - frameU.y)) * RAD;

    // Front-View Swing Arm (FVSA) horizontal distance from contact patch to IC
    const fvsa = ic.parallel ? Infinity : Math.abs(contact.y - ic.y);

    return {
      side,
      frameU,
      frameL,
      lbj,
      ubj,
      hub,
      wheelCenter,
      contact,
      tireTop,
      tieEnd,
      saiGround,
      ic,
      bjDist,
      camberDeg,
      knuckleRotDeg: dAlpha * RAD,
      kpiDeg,
      scrubRadius,
      lcaAngleDeg,
      ucaAngleDeg,
      fvsa,
      thetaLca
    };
  }

  /**
   * Solve lower-arm angle so contact.z matches targetGroundZ via continuous bisection.
   */
  function solveSideToGround(evalFn, targetGroundZ) {
    // Bracket sweep from -65° to +65° in 1° increments
    const loDeg = -65;
    const hiDeg = 65;
    let bestBracket = null;
    let prev = null;
    let closestValid = null;
    let closestErr = Infinity;

    for (let deg = loDeg; deg <= hiDeg; deg += 1) {
      const res = evalFn(deg * DEG);
      if (!res) {
        prev = null;
        continue;
      }
      const err = res.contact.z - targetGroundZ;
      if (Math.abs(err) < closestErr) {
        closestErr = Math.abs(err);
        closestValid = res;
      }
      if (prev !== null) {
        const prevErr = prev.contact.z - targetGroundZ;
        if ((prevErr <= 0 && err >= 0) || (prevErr >= 0 && err <= 0)) {
          bestBracket = [prev.thetaLca, res.thetaLca, prevErr, err];
          break;
        }
      }
      prev = res;
    }

    if (!bestBracket) {
      return closestValid;
    }

    let [a, b, fa] = bestBracket;
    let midRes = closestValid;
    for (let i = 0; i < 60; i++) {
      const m = 0.5 * (a + b);
      const res = evalFn(m);
      if (!res) break;
      midRes = res;
      const fm = res.contact.z - targetGroundZ;
      if (Math.abs(fm) < 1e-6) break;
      if ((fa <= 0 && fm <= 0) || (fa >= 0 && fm >= 0)) {
        a = m;
        fa = fm;
      } else {
        b = m;
      }
    }
    return midRes;
  }

  /* ── MacPherson Strut Front-View Kinematics Solver ───────────────────────── */

  function evalMacPhersonSide(side, thetaLca, frameU, frameL, axle, tireM) {
    const lcaLen = axle.lcaLength;
    const lbj = {
      y: frameL.y + side * lcaLen * Math.cos(thetaLca),
      z: frameL.z + lcaLen * Math.sin(thetaLca)
    };

    // Strut axis passes through frameU (strut top mount).
    // On the upright, the strut axis is offset laterally from LBJ by strutAxisOffset
    // (perpendicular distance from LBJ to strut axis, typically positive = strut axis inboard of LBJ).
    // For standard MacPherson geometry, LBJ -> frameU distance L_seg and offset d_off define
    // the exact strut axis direction via right-triangle trigonometry.
    const dy = frameU.y - lbj.y;
    const dz = frameU.z - lbj.z;
    const distTopToLbj = Math.hypot(dy, dz);
    const dOff = axle.strutLbjOffset || 0;
    if (distTopToLbj <= Math.abs(dOff) + 20) return null;

    // Angle from LBJ -> frameU
    const phi = Math.atan2(dz, dy);
    // Offset perpendicular shifts the strut axis angle slightly relative to LBJ->frameU
    const delta = Math.asin(Math.max(-0.95, Math.min(0.95, (side * dOff) / distTopToLbj)));
    const strutAxisAngle = phi + delta; // direction from lower strut foot toward strut top mount

    const strutLen = Math.sqrt(Math.max(1, distTopToLbj * distTopToLbj - dOff * dOff));
    // Strut lower foot (projection of LBJ onto strut axis)
    const strutFoot = {
      y: frameU.y - strutLen * Math.cos(strutAxisAngle),
      z: frameU.z - strutLen * Math.sin(strutAxisAngle)
    };

    // Upright orientation: strut axis makes fixed angle strutInclDeg with wheel vertical
    // Nominal upright vertical at 0° camber is +Z (pi/2).
    // At 0° camber, strut leans inboard by (90 - strutInclDeg) deg:
    // Right side (+1): strut angle from +Y is (90 + (90 - strutInclDeg)) = 180 - strutInclDeg
    // Left side (-1): strut angle from +Y is strutInclDeg
    const refStrutAngle = side === 1
      ? (180 - axle.strutInclDeg) * DEG
      : axle.strutInclDeg * DEG;
    const dAlpha = strutAxisAngle - refStrutAngle;

    const refHub = { y: side * axle.hubToLbjY, z: axle.hubToLbjZ };
    const cosA = Math.cos(dAlpha);
    const sinA = Math.sin(dAlpha);
    function toWorld(localPt) {
      return {
        y: lbj.y + localPt.y * cosA - localPt.z * sinA,
        z: lbj.z + localPt.y * sinA + localPt.z * cosA
      };
    }

    const hub = toWorld(refHub);
    const wheelCenterLocal = {
      y: refHub.y - side * axle.wheelOffset,
      z: refHub.z
    };
    const wheelCenter = toWorld(wheelCenterLocal);
    const contact = toWorld({ y: wheelCenterLocal.y, z: wheelCenterLocal.z - tireM.loadedRadius });
    const tireTop = toWorld({ y: wheelCenterLocal.y, z: wheelCenterLocal.z + tireM.unloadedRadius });
    const tieEnd = toWorld({
      y: refHub.y - side * axle.hubToTieRodY,
      z: refHub.z + axle.hubToTieRodZ
    });

    const camberDeg = -side * dAlpha * RAD;
    // Steering axis passes through LBJ and upper strut top mount frameU
    const kpiDeg = Math.atan2(side * (lbj.y - frameU.y), frameU.z - lbj.z) * RAD;
    const saiGround = intersectLines2D(lbj, frameU, { y: 0, z: contact.z }, { y: 1000, z: contact.z });
    const scrubRadius = side * (contact.y - saiGround.y);

    // Textbook MacPherson Instant Center:
    // Intersection of LCA line (frameL -> lbj) with line through frameU PERPENDICULAR to strut axis
    const perpPt = {
      y: frameU.y - Math.sin(strutAxisAngle) * 500,
      z: frameU.z + Math.cos(strutAxisAngle) * 500
    };
    const ic = intersectLines2D(frameL, lbj, frameU, perpPt);
    const lcaAngleDeg = Math.atan2(lbj.z - frameL.z, side * (lbj.y - frameL.y)) * RAD;
    const fvsa = ic.parallel ? Infinity : Math.abs(contact.y - ic.y);

    return {
      side,
      frameU,
      frameL,
      lbj,
      ubj: frameU,
      strutFoot,
      strutLen,
      hub,
      wheelCenter,
      contact,
      tireTop,
      tieEnd,
      saiGround,
      ic,
      bjDist: distTopToLbj,
      camberDeg,
      knuckleRotDeg: dAlpha * RAD,
      kpiDeg,
      scrubRadius,
      lcaAngleDeg,
      ucaAngleDeg: (strutAxisAngle * RAD),
      fvsa,
      thetaLca
    };
  }

  /* ── Independent Axle (SLA or MacPherson) Combined Solver ────────────────── */

  function solveIndependentAxle(axle, trim) {
    const tireM = computeTireMetrics(axle.tire);
    const isMac = axle.topology === TOPOLOGIES.MACPHERSON;

    // Nominal static frame pickups in (y, z)
    const baseBottomZ = axle.frameBottomZ;
    const baseUL = { y: -axle.upperMountY, z: baseBottomZ + axle.upperMountZ };
    const baseUR = { y: axle.upperMountY, z: baseBottomZ + axle.upperMountZ };
    const baseLL = { y: -axle.lowerMountY, z: baseBottomZ + axle.lowerMountZ };
    const baseLR = { y: axle.lowerMountY, z: baseBottomZ + axle.lowerMountZ };

    // First solve static (roll = 0, bump = 0) to establish static RC, static IC, and ideal zero-bump-steer rack
    const evalStatic = (side, fU, fL) => (th) =>
      isMac ? evalMacPhersonSide(side, th, fU, fL, axle, tireM) : evalSLASide(side, th, fU, fL, axle, tireM);

    const staticR = solveSideToGround(evalStatic(1, baseUR, baseLR), 0);
    const staticL = solveSideToGround(evalStatic(-1, baseUL, baseLL), 0);
    if (!staticR || !staticL) {
      return { valid: false, error: 'Geometry does not assemble at static ride height.' };
    }

    const staticRc = intersectLines2D(staticL.contact, staticL.ic, staticR.contact, staticR.ic);
    const rcPivotY = Number.isFinite(staticRc.y) ? staticRc.y : 0;
    const rcPivotZ = Number.isFinite(staticRc.z) ? staticRc.z : baseBottomZ;

    // Zero-bump-steer inner tie-rod rack pivot (Milliken / Staniforth construction):
    // Line from outer tie-rod end to static IC intersected with inner pickup line (baseUR -> baseLR)
    const rackPivotR = intersectLines2D(staticR.tieEnd, staticR.ic, baseUR, baseLR);
    const rackY = Number.isFinite(rackPivotR.y) ? Math.abs(rackPivotR.y) : axle.lowerMountY;
    const rackZ = Number.isFinite(rackPivotR.z) ? rackPivotR.z : (baseBottomZ + axle.lowerMountZ + 40);
    const staticRackR = { y: rackY, z: rackZ };
    const staticRackL = { y: -rackY, z: rackZ };
    const staticTieLen = dist2D(staticRackR, staticR.tieEnd);

    // Apply chassis body roll around static RC (positive roll = chassis rolls right / CW in rear view -> right side compresses)
    // In our rear-looking-forward frame (+Y right, +Z up), CW rotation is -rollDeg.
    const rollRadDeg = -trim.bodyRollDeg;
    const frameUL = rotatePoint2D(baseUL, rollRadDeg, rcPivotY, rcPivotZ);
    const frameUR = rotatePoint2D(baseUR, rollRadDeg, rcPivotY, rcPivotZ);
    const frameLL = rotatePoint2D(baseLL, rollRadDeg, rcPivotY, rcPivotZ);
    const frameLR = rotatePoint2D(baseLR, rollRadDeg, rcPivotY, rcPivotZ);
    const rackL = rotatePoint2D(staticRackL, rollRadDeg, rcPivotY, rcPivotZ);
    const rackR = rotatePoint2D(staticRackR, rollRadDeg, rcPivotY, rcPivotZ);

    // Frame outline corners for drawing
    const halfFrameW = Math.max(axle.upperMountY, axle.lowerMountY);
    const frameTopZ = baseBottomZ + Math.max(axle.upperMountZ, axle.lowerMountZ) + 35;
    const frameOutline = [
      { y: -halfFrameW, z: baseBottomZ },
      { y: halfFrameW, z: baseBottomZ },
      { y: halfFrameW, z: frameTopZ },
      { y: -halfFrameW, z: frameTopZ }
    ].map(p => rotatePoint2D(p, rollRadDeg, rcPivotY, rcPivotZ));

    const left = solveSideToGround(evalStatic(-1, frameUL, frameLL), trim.leftBump);
    const right = solveSideToGround(evalStatic(1, frameUR, frameLR), trim.rightBump);
    if (!left || !right) {
      return { valid: false, error: 'Suspension reached kinematic bind at this trim.' };
    }

    const rc = intersectLines2D(left.contact, left.ic, right.contact, right.ic);
    const trackWidth = right.contact.y - left.contact.y;
    const staticTrackWidth = staticR.contact.y - staticL.contact.y;
    const halfTrackChange = (trackWidth - staticTrackWidth) / 2;

    // Tie-rod length mismatch -> bump steer estimate
    const tieLenL = dist2D(rackL, left.tieEnd);
    const tieLenR = dist2D(rackR, right.tieEnd);
    const tieDeltaL = tieLenL - staticTieLen;
    const tieDeltaR = tieLenR - staticTieLen;
    const steerArm = axle.steerArmLength || 135;
    const bumpSteerDegL = Math.atan2(tieDeltaL, steerArm) * RAD;
    const bumpSteerDegR = Math.atan2(tieDeltaR, steerArm) * RAD;

    const minFrameClearance = Math.min(frameOutline[0].z, frameOutline[1].z);

    // Compute local camber gain rate around static ride height (deg per 100 mm jounce)
    const jounceProbe = solveSideToGround(evalStatic(1, baseUR, baseLR), 50);
    const camberGainPer100mm = jounceProbe
      ? (jounceProbe.camberDeg - staticR.camberDeg) * 2
      : 0;

    return {
      valid: true,
      topology: axle.topology,
      tireM,
      frameOutline,
      left,
      right,
      staticRC: { y: rcPivotY, z: rcPivotZ },
      rc: {
        y: Number.isFinite(rc.y) ? rc.y : 0,
        z: Number.isFinite(rc.z) ? rc.z : NaN
      },
      rcMigrationY: (Number.isFinite(rc.y) ? rc.y : 0) - rcPivotY,
      rcMigrationZ: (Number.isFinite(rc.z) ? rc.z : rcPivotZ) - rcPivotZ,
      trackWidth,
      staticTrackWidth,
      halfTrackChange,
      minFrameClearance,
      camberGainPer100mm,
      steering: {
        active: !!axle.steeringActive,
        rackWidth: 2 * rackY,
        rackHeight: rackZ,
        rackL,
        rackR,
        staticTieLen,
        tieLenL,
        tieLenR,
        tieDeltaL,
        tieDeltaR,
        bumpSteerDegL,
        bumpSteerDegR
      }
    };
  }

  /* ── Live Axle + Watts Linkage + Coilovers + CV Plunge Solver ────────────── */

  function solveLiveAxleWatts(axle, trim) {
    const tireM = computeTireMetrics(axle.tire);
    const track = axle.trackWidth;
    const halfTrack = track / 2;

    // Ground contact patches move vertically with leftBump & rightBump
    const contactL = { y: -halfTrack, z: trim.leftBump };
    const contactR = { y: halfTrack, z: trim.rightBump };
    const axleRollRad = Math.atan2(contactR.z - contactL.z, contactR.y - contactL.y);
    const axleRollDeg = axleRollRad * RAD;

    // Axle centerline sits at loaded tire radius perpendicular to the axle line
    const nx = -Math.sin(axleRollRad);
    const nz = Math.cos(axleRollRad);
    const wheelCenterL = {
      y: contactL.y + nx * tireM.loadedRadius,
      z: contactL.z + nz * tireM.loadedRadius
    };
    const wheelCenterR = {
      y: contactR.y + nx * tireM.loadedRadius,
      z: contactR.z + nz * tireM.loadedRadius
    };
    const tireTopL = {
      y: wheelCenterL.y + nx * tireM.unloadedRadius,
      z: wheelCenterL.z + nz * tireM.unloadedRadius
    };
    const tireTopR = {
      y: wheelCenterR.y + nx * tireM.unloadedRadius,
      z: wheelCenterR.z + nz * tireM.unloadedRadius
    };

    const axleCenter = {
      y: 0.5 * (wheelCenterL.y + wheelCenterR.y),
      z: 0.5 * (wheelCenterL.z + wheelCenterR.z)
    };

    // Chassis rolls around the static Watts pivot height (roll center)
    const rcStaticZ = axle.wattsPivotZ;
    const rollRadDeg = -trim.bodyRollDeg;

    // Chassis shock towers & Watts frame brackets
    const halfFrameW = axle.frameHalfWidth || 610;
    const frameBottomZ = axle.frameBottomZ;
    const frameTopZ = axle.shockTopZ;
    const frameOutline = [
      { y: -halfFrameW, z: frameBottomZ },
      { y: halfFrameW, z: frameBottomZ },
      { y: halfFrameW, z: frameTopZ },
      { y: -halfFrameW, z: frameTopZ }
    ].map(p => rotatePoint2D(p, rollRadDeg, 0, rcStaticZ));

    const shockTopL = rotatePoint2D({ y: -axle.shockTopY, z: axle.shockTopZ }, rollRadDeg, 0, rcStaticZ);
    const shockTopR = rotatePoint2D({ y: axle.shockTopY, z: axle.shockTopZ }, rollRadDeg, 0, rcStaticZ);

    // Lower shock mounts on axle/trailing arm (rotate with live axle)
    const relShockBotZ = axle.shockBotZ - tireM.loadedRadius;
    function axleToWorld(localY, localZ) {
      const c = Math.cos(axleRollRad);
      const s = Math.sin(axleRollRad);
      return {
        y: axleCenter.y + localY * c - localZ * s,
        z: axleCenter.z + localY * s + localZ * c
      };
    }

    const shockBotL = axleToWorld(-axle.shockBotY, relShockBotZ);
    const shockBotR = axleToWorld(axle.shockBotY, relShockBotZ);

    // Static shock eye-to-eye at ride height
    const staticShockLen = Math.hypot(
      axle.shockTopY - axle.shockBotY,
      axle.shockTopZ - axle.shockBotZ
    );
    const shockLenL = dist2D(shockTopL, shockBotL);
    const shockLenR = dist2D(shockTopR, shockBotR);
    const shockCompL = staticShockLen - shockLenL; // positive = compression
    const shockCompR = staticShockLen - shockLenR;
    const maxShockComp = Math.max(shockCompL, shockCompR);
    const maxShockExt = Math.max(-shockCompL, -shockCompR);

    // Watts linkage geometry (bellcrank mounted on axle center, lateral links to chassis brackets)
    const wattsPivotRelZ = axle.wattsPivotZ - tireM.loadedRadius;
    const wattsPivotRaw = axleToWorld(0, wattsPivotRelZ);
    const hBell = axle.wattsBellHalfHeight;
    const linkLen = axle.wattsLinkLength;

    // Frame brackets for left (upper) and right (lower) Watts links
    const wattsFrameL = rotatePoint2D({ y: -linkLen, z: axle.wattsPivotZ + hBell }, rollRadDeg, 0, rcStaticZ);
    const wattsFrameR = rotatePoint2D({ y: linkLen, z: axle.wattsPivotZ - hBell }, rollRadDeg, 0, rcStaticZ);

    // Solve Watts bellcrank tilt beta & small lateral centering correction deltaY
    // Vertical heave relative to chassis at Watts pivot
    const heaveZ = wattsPivotRaw.z - rcStaticZ;
    // Exact bellcrank angle beta so upper and lower links remain near-equal horizontal span:
    // Upper tip: (dy - hBell*sin(beta), zP + hBell*cos(beta))
    // Lower tip: (dy + hBell*sin(beta), zP - hBell*cos(beta))
    // For symmetric small-to-large travel, sin(beta) ≈ (linkLen - sqrt(linkLen^2 - heaveZ^2)) / hBell ...
    // Actually exact vertical displacement of tips equals heaveZ, so horizontal shortening of each link is:
    // dx_short = linkLen - sqrt(max(1, linkLen^2 - heaveZ^2))
    // Bellcrank rotation makes upper tip move inward (+y) by hBell*sin(beta) and lower tip move (-y) by hBell*sin(beta)
    // Wait: both upper and lower links shorten toward their frame brackets (L toward -Y, R toward +Y),
    // which PULLS upper tip toward -Y and lower tip toward +Y -> bellcrank rotates CCW by beta!
    const clampedHeave = Math.max(-linkLen * 0.85, Math.min(linkLen * 0.85, heaveZ));
    const linkShort = linkLen - Math.sqrt(Math.max(1, linkLen * linkLen - clampedHeave * clampedHeave));
    const sinBeta = Math.max(-0.85, Math.min(0.85, linkShort / Math.max(20, hBell)));
    const betaRad = Math.asin(sinBeta);

    // Residual lateral excursion of Watts pivot (virtually zero for pure heave; tiny under combined roll+heave)
    const wattsTipTop = {
      y: wattsPivotRaw.y - hBell * Math.sin(betaRad),
      z: wattsPivotRaw.z + hBell * Math.cos(betaRad)
    };
    const wattsTipBot = {
      y: wattsPivotRaw.y + hBell * Math.sin(betaRad),
      z: wattsPivotRaw.z - hBell * Math.cos(betaRad)
    };
    const errL = dist2D(wattsFrameL, wattsTipTop) - linkLen;
    const errR = dist2D(wattsFrameR, wattsTipBot) - linkLen;
    const wattsLateralShift = 0.5 * (errR - errL);

    // Milestone 16 Diagnostic: Rigid upper locating link vs. Watts linkage lateral conflict
    // When chassis and axle experience relative roll (dRoll = axleRoll - (-bodyRoll)),
    // the upper locating link pivot (above axle center by upperLinkOffsetZ) tries to swing on an arc
    // of radius R_upper = upperLinkOffsetZ about axle center, demanding lateral displacement:
    // y_demand = upperLinkOffsetZ * sin(relRoll) while an offset/triangulated upper link resists it.
    const relRollRad = axleRollRad - (-trim.bodyRollDeg * DEG);
    const upperOffsetZ = axle.upperLinkAxleZ - axle.wattsPivotZ;
    // Competing lateral path between Watts constraint and rigid upper locating link
    const rigidUpperLinkConflictMm = Math.abs(upperOffsetZ * Math.sin(relRollRad))
      + Math.abs(wattsLateralShift) * 0.5;

    // Trailing arm longitudinal arc -> CV driveshaft plunge & working angle (axial-flux rear drive)
    const trailingLen = axle.trailingArmLength;
    const meanBump = 0.5 * (trim.leftBump + trim.rightBump);
    // Longitudinal pull-forward as trailing arm swings through heave
    const staticTrailDrop = axle.trailingFrameZ - tireM.loadedRadius;
    const curTrailDrop = staticTrailDrop - meanBump;
    const horizStatic = Math.sqrt(Math.max(100, trailingLen * trailingLen - staticTrailDrop * staticTrailDrop));
    const horizCur = Math.sqrt(Math.max(100, trailingLen * trailingLen - curTrailDrop * curTrailDrop));
    const axleDeltaX = horizCur - horizStatic; // positive = axle moves aft, negative = moves forward

    // 3D CV shaft between chassis-mounted reducer output and moving axle pinion CV
    const staticShaftX = axle.cvShaftLengthX;
    const staticShaftZ = axle.reducerOutZ - axle.pinionZ;
    const staticShaftLen = Math.hypot(staticShaftX, staticShaftZ);

    const curShaftX = staticShaftX + axleDeltaX;
    const curShaftY = wattsLateralShift;
    const curShaftZ = (axle.reducerOutZ - (axle.pinionZ + meanBump));
    const curShaftLen = Math.hypot(curShaftX, curShaftY, curShaftZ);
    const cvPlungeMm = curShaftLen - staticShaftLen; // positive = extension, negative = compression
    const cvAngleDeg = Math.atan2(Math.hypot(curShaftY, curShaftZ), curShaftX) * RAD;
    const cvRemainingEngageMm = axle.cvStaticEngageMm - Math.max(0, cvPlungeMm);

    // Clearances & Milestone 16 travel flags
    const bumpStopContact = maxShockComp >= axle.bumpStopStrokeMm;
    const tireLinerContact = maxShockComp >= axle.tireLinerStrokeMm;
    const shockBottomOut = Math.min(shockLenL, shockLenR) <= axle.shockMinLenMm;
    const shockTopOut = Math.max(shockLenL, shockLenR) >= axle.shockMaxLenMm;

    return {
      valid: true,
      topology: TOPOLOGIES.LIVE_WATTS,
      tireM,
      frameOutline,
      axleRollDeg,
      relRollDeg: relRollRad * RAD,
      contactL,
      contactR,
      wheelCenterL,
      wheelCenterR,
      tireTopL,
      tireTopR,
      axleCenter,
      rc: { y: wattsPivotRaw.y, z: wattsPivotRaw.z },
      staticRC: { y: 0, z: rcStaticZ },
      rcMigrationY: wattsPivotRaw.y,
      rcMigrationZ: wattsPivotRaw.z - rcStaticZ,
      trackWidth: dist2D(contactL, contactR),
      staticTrackWidth: track,
      halfTrackChange: 0,
      minFrameClearance: Math.min(frameOutline[0].z, frameOutline[1].z),
      camberL: axleRollDeg,
      camberR: -axleRollDeg,
      watts: {
        pivot: wattsPivotRaw,
        tipTop: wattsTipTop,
        tipBot: wattsTipBot,
        frameL: wattsFrameL,
        frameR: wattsFrameR,
        bellAngleDeg: betaRad * RAD,
        lateralShiftMm: wattsLateralShift,
        rigidUpperLinkConflictMm
      },
      shocks: {
        topL: shockTopL,
        topR: shockTopR,
        botL: shockBotL,
        botR: shockBotR,
        staticLen: staticShockLen,
        lenL: shockLenL,
        lenR: shockLenR,
        compL: shockCompL,
        compR: shockCompR,
        maxComp: maxShockComp,
        maxExt: maxShockExt,
        bumpStopContact,
        tireLinerContact,
        shockBottomOut,
        shockTopOut
      },
      cvDrive: {
        staticLen: staticShaftLen,
        curLen: curShaftLen,
        plungeMm: cvPlungeMm,
        angleDeg: cvAngleDeg,
        remainingEngageMm: cvRemainingEngageMm,
        axleDeltaX
      }
    };
  }

  function solveAxle(axle, trim) {
    if (axle.topology === TOPOLOGIES.LIVE_WATTS) {
      return solveLiveAxleWatts(axle, trim);
    }
    return solveIndependentAxle(axle, trim);
  }

  /* ── Full-Vehicle EV Packaging, CG & Roll-Couple Balance ─────────────────── */

  function solveVehicleBalance(vehicle, frontStatic, rearStatic) {
    const wb = vehicle.wheelbaseMm;
    const masses = vehicle.massItems.map(m => {
      // Allow live Pack 03 longitudinal relocation override
      if (m.id === 'pack03' && typeof vehicle.pack03ShiftFwdMm === 'number') {
        return Object.assign({}, m, { x: m.baseX - vehicle.pack03ShiftFwdMm });
      }
      return m;
    });

    let totalMass = 0;
    let sumMX = 0;
    let sumMY = 0;
    let sumMZ = 0;
    for (const item of masses) {
      totalMass += item.massKg;
      sumMX += item.massKg * item.x;
      sumMY += item.massKg * item.y;
      sumMZ += item.massKg * item.z;
    }

    const cgX = sumMX / totalMass;
    const cgY = sumMY / totalMass;
    const cgZ = sumMZ / totalMass;

    const rearWeightFrac = cgX / wb;
    const frontWeightFrac = 1 - rearWeightFrac;
    const frontAxleKg = totalMass * frontWeightFrac;
    const rearAxleKg = totalMass * rearWeightFrac;

    // Baseline comparison (before Pack 03 shift)
    let baseMX = 0;
    for (const m of vehicle.massItems) {
      baseMX += m.massKg * (m.baseX !== undefined ? m.baseX : m.x);
    }
    const baseFrontKg = totalMass * (1 - (baseMX / totalMass) / wb);
    const packShiftTransferKg = frontAxleKg - baseFrontKg;

    // Lateral weight balance across nominal track
    const meanTrack = 0.5 * (
      (frontStatic && frontStatic.valid ? frontStatic.staticTrackWidth : 1765) +
      (rearStatic && rearStatic.valid ? rearStatic.staticTrackWidth : 1765)
    );
    const rightWeightFrac = 0.5 + cgY / meanTrack;
    const leftWeightFrac = 1 - rightWeightFrac;

    // Roll axis connecting front static RC (X=0) to rear static RC (X=wb)
    const zRcFront = frontStatic && frontStatic.valid && Number.isFinite(frontStatic.staticRC.z)
      ? frontStatic.staticRC.z : 120;
    const zRcRear = rearStatic && rearStatic.valid && Number.isFinite(rearStatic.staticRC.z)
      ? rearStatic.staticRC.z : 380;
    const rollAxisSlopeDeg = Math.atan2(zRcRear - zRcFront, wb) * RAD;
    const zRcAtCg = zRcFront + (zRcRear - zRcFront) * (cgX / wb);
    const rollMomentArmMm = cgZ - zRcAtCg;

    // Steady-state lateral load transfer at reference lateral acceleration (default 0.80 g)
    const ayG = vehicle.refLatAccelG || 0.8;
    const latForceN = totalMass * ayG * G_ACCEL;
    const totalLoadTransferN = latForceN * (cgZ / meanTrack);
    const rollMomentNm = latForceN * (rollMomentArmMm / 1000);
    const geometricTransferN = latForceN * (zRcAtCg / meanTrack);
    const elasticTransferN = totalLoadTransferN - geometricTransferN;

    return {
      totalMassKg: totalMass,
      masses,
      cgX,
      cgY,
      cgZ,
      frontWeightPct: frontWeightFrac * 100,
      rearWeightPct: rearWeightFrac * 100,
      frontAxleKg,
      rearAxleKg,
      leftWeightPct: leftWeightFrac * 100,
      rightWeightPct: rightWeightFrac * 100,
      packShiftTransferKg,
      zRcFront,
      zRcRear,
      zRcAtCg,
      rollAxisSlopeDeg,
      rollMomentArmMm,
      meanTrack,
      ayG,
      totalLoadTransferN,
      geometricTransferN,
      elasticTransferN,
      rollMomentNm
    };
  }

  /* ── Purpose-Driven Engineering Target Evaluation ────────────────────────── */

  function evaluateTargets(preset, activeAxleKey, axleRes, balance) {
    const t = preset.targets[activeAxleKey] || preset.targets.front;
    const items = [];

    if (!axleRes || !axleRes.valid) {
      return {
        overall: 'fail',
        verdicts: [
          { id: 'rc', kicker: 'ROLL CENTER', value: 'BIND', sub: 'Kinematic assembly failed', status: 'fail' },
          { id: 'camber', kicker: 'CAMBER / ROLL', value: '—', sub: 'Check link lengths', status: 'fail' },
          { id: 'steer', kicker: 'STEERING / LINK', value: '—', sub: 'Invalid geometry', status: 'fail' },
          { id: 'travel', kicker: 'CLEARANCE', value: '—', sub: 'Out of reach', status: 'fail' }
        ],
        checks: []
      };
    }

    if (axleRes.topology !== TOPOLOGIES.LIVE_WATTS) {
      // 1. Roll Center height & lateral migration
      const rcZ = axleRes.rc.z;
      const rcLat = Math.abs(axleRes.rcMigrationY);
      let rcSt = 'pass';
      if (!Number.isFinite(rcZ) || rcZ < t.rcMinMm || rcZ > t.rcMaxMm || rcLat > t.rcLatMaxMm * 1.35) {
        rcSt = 'fail';
      } else if (rcLat > t.rcLatMaxMm) {
        rcSt = 'warn';
      }
      items.push({
        id: 'rc',
        kicker: 'ROLL CENTER',
        metric: 'RC Height & Migration',
        actual: Number.isFinite(rcZ) ? `${fmtSigned(rcZ, 1)} mm` : '∞',
        target: `${t.rcMinMm}..${t.rcMaxMm} mm · |ΔY| ≤ ${t.rcLatMaxMm} mm`,
        sub: `ΔY ${fmtSigned(axleRes.rcMigrationY, 1)} mm · FVSA ${Math.round(axleRes.right.fvsa)} mm`,
        status: rcSt
      });

      // 2. Camber gain in jounce
      const cg = axleRes.camberGainPer100mm;
      let camSt = 'pass';
      if (cg > t.camberGainMaxDeg || cg < t.camberGainMinDeg) {
        camSt = cg > 0.2 ? 'fail' : 'warn';
      }
      items.push({
        id: 'camber',
        kicker: 'CAMBER GAIN',
        metric: 'Jounce Camber Rate',
        actual: `${fmtSigned(cg, 2)}°/100 mm`,
        target: `${fmtSigned(t.camberGainMinDeg, 1)}..${fmtSigned(t.camberGainMaxDeg, 1)}°/100 mm`,
        sub: `L ${fmtSigned(axleRes.left.camberDeg, 2)}° / R ${fmtSigned(axleRes.right.camberDeg, 2)}°`,
        status: camSt
      });

      // 3. Scrub radius & bump steer
      const scrub = Math.abs(axleRes.right.scrubRadius);
      const maxBumpSteer = Math.max(Math.abs(axleRes.steering.bumpSteerDegL), Math.abs(axleRes.steering.bumpSteerDegR));
      let steerSt = 'pass';
      if (scrub > t.scrubMaxMm * 1.4 || (axleRes.steering.active && maxBumpSteer > t.bumpSteerMaxDeg * 1.5)) {
        steerSt = 'fail';
      } else if (scrub > t.scrubMaxMm || (axleRes.steering.active && maxBumpSteer > t.bumpSteerMaxDeg)) {
        steerSt = 'warn';
      }
      items.push({
        id: 'steer',
        kicker: axleRes.steering.active ? 'SCRUB & BUMP STEER' : 'KPI & SCRUB',
        metric: 'Scrub Radius / Bump Steer',
        actual: `${fmtSigned(axleRes.right.scrubRadius, 1)} mm`,
        target: `|Scrub| ≤ ${t.scrubMaxMm} mm · |BS| ≤ ${t.bumpSteerMaxDeg}°`,
        sub: axleRes.steering.active
          ? `KPI ${axleRes.right.kpiDeg.toFixed(1)}° · BS ${maxBumpSteer.toFixed(2)}°`
          : `KPI ${axleRes.right.kpiDeg.toFixed(1)}° · Rear fixed`,
        status: steerSt
      });

      // 4. Clearance & half-track scrub
      const clr = axleRes.minFrameClearance;
      const trackDelta = Math.abs(axleRes.halfTrackChange);
      let clrSt = 'pass';
      if (clr < t.minClearanceMm * 0.65) clrSt = 'fail';
      else if (clr < t.minClearanceMm || trackDelta > t.maxHalfTrackDeltaMm) clrSt = 'warn';
      items.push({
        id: 'travel',
        kicker: 'CLEARANCE & SCRUB',
        metric: 'Frame Ground Clearance',
        actual: `${clr.toFixed(0)} mm`,
        target: `≥ ${t.minClearanceMm} mm · |Δt/2| ≤ ${t.maxHalfTrackDeltaMm} mm`,
        sub: `Track ${axleRes.trackWidth.toFixed(0)} mm (Δ ${fmtSigned(axleRes.halfTrackChange, 1)} mm)`,
        status: clrSt
      });
    } else {
      // Live Axle + Watts Linkage verdicts (Milestone 16 engineering gates)
      const rcZ = axleRes.rc.z;
      const latShift = Math.abs(axleRes.watts.lateralShiftMm);
      const rcSt = (rcZ >= t.rcMinMm && rcZ <= t.rcMaxMm && latShift <= t.wattsLatMaxMm)
        ? 'pass' : (latShift > t.wattsLatMaxMm * 2 ? 'fail' : 'warn');
      items.push({
        id: 'rc',
        kicker: 'WATTS ROLL CENTER',
        metric: 'Watts Pivot Height & Drift',
        actual: `${rcZ.toFixed(0)} mm`,
        target: `${t.rcMinMm}..${t.rcMaxMm} mm · |ΔY| ≤ ${t.wattsLatMaxMm} mm`,
        sub: `Lat drift ${fmtSigned(axleRes.watts.lateralShiftMm, 2)} mm · Bell ${fmtSigned(axleRes.watts.bellAngleDeg, 1)}°`,
        status: rcSt
      });

      // 2. Milestone 16 Lateral Binding check
      const bindMm = axleRes.watts.rigidUpperLinkConflictMm;
      const bindSt = bindMm <= t.maxLinkBindMm ? 'pass' : (bindMm <= t.maxLinkBindMm * 2.5 ? 'warn' : 'fail');
      items.push({
        id: 'camber',
        kicker: 'WATTS / LINK BIND',
        metric: 'Upper-Link vs Watts Conflict',
        actual: `${bindMm.toFixed(1)} mm`,
        target: `≤ ${t.maxLinkBindMm} mm (compliance budget)`,
        sub: bindSt === 'pass' ? 'Within elastomer bushing flex' : 'Milestone 16 binding zone — use compliant joint',
        status: bindSt
      });

      // 3. Rear Axial-Flux Drive CV Plunge & Working Angle
      const cvAng = axleRes.cvDrive.angleDeg;
      const cvEng = axleRes.cvDrive.remainingEngageMm;
      let cvSt = 'pass';
      if (cvEng < t.minCvEngageMm || cvAng > t.maxCvAngleDeg) cvSt = 'fail';
      else if (cvEng < t.minCvEngageMm + 4 || cvAng > t.maxCvAngleDeg - 3) cvSt = 'warn';
      items.push({
        id: 'steer',
        kicker: 'REAR CV DRIVELINE',
        metric: 'CV Angle & Spline Reserve',
        actual: `${cvAng.toFixed(1)}° / ${cvEng.toFixed(1)} mm`,
        target: `Angle ≤ ${t.maxCvAngleDeg}° · Engage ≥ ${t.minCvEngageMm} mm`,
        sub: `Plunge ${fmtSigned(axleRes.cvDrive.plungeMm, 1)} mm · ΔX ${fmtSigned(axleRes.cvDrive.axleDeltaX, 1)} mm`,
        status: cvSt
      });

      // 4. Coilover Stroke, Bump-Stop & Tire-Liner Gate
      const sh = axleRes.shocks;
      let shSt = 'pass';
      let shNote = `L ${sh.lenL.toFixed(0)} / R ${sh.lenR.toFixed(0)} mm`;
      if (sh.shockBottomOut || sh.shockTopOut || sh.tireLinerContact) {
        shSt = 'fail';
        shNote = sh.tireLinerContact ? 'Tire-to-liner contact (≥140 mm stroke)' : 'Shock mechanical stop reached';
      } else if (sh.bumpStopContact) {
        shSt = 'warn';
        shNote = 'Hydraulic bump-stop engaged (110–115 mm)';
      }
      items.push({
        id: 'travel',
        kicker: 'COILOVER & LINER',
        metric: 'Max Shock Compression',
        actual: `${fmtSigned(sh.maxComp, 1)} mm`,
        target: `Bump-stop @ ${t.bumpStopMm} mm · Liner @ ${t.linerMm} mm`,
        sub: shNote,
        status: shSt
      });
    }

    const overall = items.some(i => i.status === 'fail')
      ? 'fail'
      : (items.some(i => i.status === 'warn') ? 'warn' : 'pass');

    return {
      overall,
      verdicts: items.map(i => ({
        id: i.id,
        kicker: i.kicker,
        value: i.actual,
        sub: i.sub,
        status: i.status
      })),
      checks: items,
      balanceSummary: balance
    };
  }

  function fmtSigned(val, dec) {
    if (!Number.isFinite(val)) return '—';
    const fixed = Math.abs(val).toFixed(dec);
    if (Math.abs(val) < Math.pow(10, -dec - 1)) return fixed;
    return val < 0 ? `\u2212${fixed}` : `+${fixed}`;
  }

  /* ── Parametric Sweep Engine ─────────────────────────────────────────────── */

  function runSweep(axle, baseTrim, xKey, yKey, xMin, xMax, steps) {
    const n = Math.max(5, Math.min(121, steps || 41));
    const points = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const xVal = xMin + u * (xMax - xMin);
      const aClone = cloneDeep(axle);
      const tClone = Object.assign({}, baseTrim);

      if (xKey === 'bodyRollDeg') tClone.bodyRollDeg = xVal;
      else if (xKey === 'bothBump') { tClone.leftBump = xVal; tClone.rightBump = xVal; }
      else if (xKey === 'rightBump') tClone.rightBump = xVal;
      else if (xKey === 'leftBump') tClone.leftBump = xVal;
      else if (xKey === 'upperMountZ' && aClone.upperMountZ !== undefined) aClone.upperMountZ = xVal;
      else if (xKey === 'frameBottomZ') aClone.frameBottomZ = xVal;
      else if (xKey === 'wattsPivotZ' && aClone.wattsPivotZ !== undefined) aClone.wattsPivotZ = xVal;

      const res = solveAxle(aClone, tClone);
      const yVal = extractMetric(res, yKey);
      points.push({ x: xVal, y: Number.isFinite(yVal) ? yVal : null });
    }
    return points;
  }

  function extractMetric(res, yKey) {
    if (!res || !res.valid) return NaN;
    if (yKey === 'rcZ') return res.rc.z;
    if (yKey === 'rcY') return res.rc.y;
    if (yKey === 'trackWidth') return res.trackWidth;
    if (yKey === 'halfTrackChange') return res.halfTrackChange;
    if (yKey === 'minFrameClearance') return res.minFrameClearance;

    if (res.topology !== TOPOLOGIES.LIVE_WATTS) {
      if (yKey === 'camberR') return res.right.camberDeg;
      if (yKey === 'camberL') return res.left.camberDeg;
      if (yKey === 'scrubR') return res.right.scrubRadius;
      if (yKey === 'kpiR') return res.right.kpiDeg;
      if (yKey === 'fvsaR') return res.right.fvsa;
      if (yKey === 'bumpSteerR') return res.steering.bumpSteerDegR;
      if (yKey === 'tieDeltaR') return res.steering.tieDeltaR;
    } else {
      if (yKey === 'camberR') return res.camberR;
      if (yKey === 'camberL') return res.camberL;
      if (yKey === 'shockCompR') return res.shocks.compR;
      if (yKey === 'wattsLat') return res.watts.lateralShiftMm;
      if (yKey === 'linkBind') return res.watts.rigidUpperLinkConflictMm;
      if (yKey === 'cvAngle') return res.cvDrive.angleDeg;
      if (yKey === 'cvEngage') return res.cvDrive.remainingEngageMm;
    }
    return NaN;
  }

  /* ── Autodesk Fusion ISO-4130 Hardpoint Export / Import ──────────────────── */

  function buildFusionHardpointRows(preset, frontRes, rearRes) {
    const rows = [];
    const wb = preset.vehicle.wheelbaseMm;

    if (frontRes && frontRes.valid && frontRes.topology !== TOPOLOGIES.LIVE_WATTS) {
      const f = frontRes;
      rows.push({ group: 'Front Frame', name: 'UCA_Inner_Pivot_R', x: 0, y: f.right.frameU.y, z: f.right.frameU.z });
      rows.push({ group: 'Front Frame', name: 'LCA_Inner_Pivot_R', x: 0, y: f.right.frameL.y, z: f.right.frameL.z });
      rows.push({ group: 'Front Upright', name: 'UBJ_Center_R', x: 0, y: f.right.ubj.y, z: f.right.ubj.z });
      rows.push({ group: 'Front Upright', name: 'LBJ_Center_R', x: 0, y: f.right.lbj.y, z: f.right.lbj.z });
      rows.push({ group: 'Front Upright', name: 'Wheel_Hub_Center_R', x: 0, y: f.right.wheelCenter.y, z: f.right.wheelCenter.z });
      rows.push({ group: 'Front Tire', name: 'Contact_Patch_R', x: 0, y: f.right.contact.y, z: f.right.contact.z });
      if (f.steering.active) {
        rows.push({ group: 'Front Steering', name: 'Rack_Inner_Pivot_R', x: -120, y: f.steering.rackR.y, z: f.steering.rackR.z });
        rows.push({ group: 'Front Steering', name: 'Tie_Rod_Outer_R', x: -120, y: f.right.tieEnd.y, z: f.right.tieEnd.z });
      }
      rows.push({ group: 'Front Kinematic', name: 'Roll_Center_Front', x: 0, y: f.rc.y, z: f.rc.z });
    }

    if (rearRes && rearRes.valid) {
      if (rearRes.topology === TOPOLOGIES.LIVE_WATTS) {
        const r = rearRes;
        rows.push({ group: 'Rear Axle', name: 'Axle_Center', x: wb, y: r.axleCenter.y, z: r.axleCenter.z });
        rows.push({ group: 'Rear Watts', name: 'Watts_Bellcrank_Pivot', x: wb + 90, y: r.watts.pivot.y, z: r.watts.pivot.z });
        rows.push({ group: 'Rear Watts', name: 'Watts_Frame_Mount_L', x: wb + 90, y: r.watts.frameL.y, z: r.watts.frameL.z });
        rows.push({ group: 'Rear Watts', name: 'Watts_Frame_Mount_R', x: wb + 90, y: r.watts.frameR.y, z: r.watts.frameR.z });
        rows.push({ group: 'Rear Coilover', name: 'Shock_Upper_Eye_R', x: wb + 120, y: r.shocks.topR.y, z: r.shocks.topR.z });
        rows.push({ group: 'Rear Coilover', name: 'Shock_Lower_Eye_R', x: wb, y: r.shocks.botR.y, z: r.shocks.botR.z });
        rows.push({ group: 'Rear Tire', name: 'Contact_Patch_R', x: wb, y: r.contactR.y, z: r.contactR.z });
      } else {
        const r = rearRes;
        rows.push({ group: 'Rear Frame', name: 'UCA_Inner_Pivot_R', x: wb, y: r.right.frameU.y, z: r.right.frameU.z });
        rows.push({ group: 'Rear Frame', name: 'LCA_Inner_Pivot_R', x: wb, y: r.right.frameL.y, z: r.right.frameL.z });
        rows.push({ group: 'Rear Upright', name: 'UBJ_Center_R', x: wb, y: r.right.ubj.y, z: r.right.ubj.z });
        rows.push({ group: 'Rear Upright', name: 'LBJ_Center_R', x: wb, y: r.right.lbj.y, z: r.right.lbj.z });
        rows.push({ group: 'Rear Kinematic', name: 'Roll_Center_Rear', x: wb, y: r.rc.y, z: r.rc.z });
      }
    }

    return rows;
  }

  function computeJackingLoad(balance, wheelbaseMm, jackStationXMm) {
    const L = Math.max(500, wheelbaseMm);
    const xJack = Math.max(0, Math.min(L - 100, Number.isFinite(jackStationXMm) ? jackStationXMm : 0));
    const totalWeightKN = (balance.totalMassKg * G_ACCEL) / 1000;
    const frontStaticKN = (balance.frontAxleKg * G_ACCEL) / 1000;
    const amplification = L / (L - xJack);
    const frontLiftForceKN = frontStaticKN * amplification;
    const rearReactionKN = totalWeightKN - frontLiftForceKN;
    const tipRisk = xJack >= balance.cgX - 50;
    return {
      stationXMm: xJack,
      frontStaticKN,
      amplification,
      frontLiftForceKN,
      rearReactionKN,
      tipRisk
    };
  }

  function buildSetupExportPayload(config, frontStatic, rearStatic, balance) {
    const jackStationXMm = Number.isFinite(config.vehicle.jackStationXMm) ? config.vehicle.jackStationXMm : 0;
    const jacking = computeJackingLoad(balance, config.vehicle.wheelbaseMm, jackStationXMm);
    const round = (v, d) => (Number.isFinite(v) ? +v.toFixed(d) : null);

    return {
      schema: 'xallace-suspension-kinematics-v2',
      massSource: 'parametric_estimate_not_weighed',
      presetId: config.id,
      preset: config.name,
      units: { length: 'mm', angle: 'deg', mass: 'kg', force: 'kN', coordinateFrame: 'ISO_4130_X_rear_Y_right_Z_up' },
      front: config.front,
      rear: config.rear,
      vehicle: {
        wheelbaseMm: config.vehicle.wheelbaseMm,
        refLatAccelG: config.vehicle.refLatAccelG,
        pack03ShiftFwdMm: config.vehicle.pack03ShiftFwdMm || 0,
        jackStationXMm,
        massItems: balance.masses.map(m => ({
          id: m.id,
          label: m.label,
          massKg: m.massKg,
          x: round(m.x, 1),
          y: round(m.y, 1),
          z: round(m.z, 1),
          ...(m.baseX !== undefined ? { baseX: m.baseX } : {})
        }))
      },
      computedSummary: {
        totalMassKg: round(balance.totalMassKg, 1),
        frontAxleKg: round(balance.frontAxleKg, 1),
        rearAxleKg: round(balance.rearAxleKg, 1),
        frontWeightPct: round(balance.frontWeightPct, 2),
        rearWeightPct: round(balance.rearWeightPct, 2),
        leftWeightPct: round(balance.leftWeightPct, 2),
        rightWeightPct: round(balance.rightWeightPct, 2),
        cgMm: { x: round(balance.cgX, 1), y: round(balance.cgY, 1), z: round(balance.cgZ, 1) },
        frontRC_z_mm: round(balance.zRcFront, 1),
        rearRC_z_mm: round(balance.zRcRear, 1),
        rollAxisSlopeDeg: round(balance.rollAxisSlopeDeg, 2),
        rollMomentArmMm: round(balance.rollMomentArmMm, 1),
        frontTrackMm: frontStatic && frontStatic.valid ? round(frontStatic.staticTrackWidth, 1) : null,
        frontCamberDeg: frontStatic && frontStatic.valid && frontStatic.right ? round(frontStatic.right.camberDeg, 2) : null,
        frontCamberGainDegPer100mm: frontStatic && frontStatic.valid && frontStatic.camberGainPer100mm !== undefined ? round(frontStatic.camberGainPer100mm, 2) : null,
        frontKpiDeg: frontStatic && frontStatic.valid && frontStatic.right ? round(frontStatic.right.kpiDeg, 2) : null,
        frontScrubMm: frontStatic && frontStatic.valid && frontStatic.right ? round(frontStatic.right.scrubRadius, 1) : null,
        rearTrackMm: rearStatic && rearStatic.valid ? round(rearStatic.staticTrackWidth, 1) : null,
        rearCoiloverStaticMm: rearStatic && rearStatic.valid && rearStatic.shocks ? round(rearStatic.shocks.staticLen, 1) : null,
        jackingLoad: {
          stationXMm: round(jacking.stationXMm, 1),
          frontStaticAxleKN: round(jacking.frontStaticKN, 2),
          leverAmplification: round(jacking.amplification, 3),
          frontLiftForceKN: round(jacking.frontLiftForceKN, 2),
          rearAxleReactionKN: round(jacking.rearReactionKN, 2),
          tipRisk: jacking.tipRisk
        }
      }
    };
  }

  function exportFusionCSV(rows) {
    const header = 'Group,Hardpoint,X_mm_ISO4130_Rear,Y_mm_ISO4130_Right,Z_mm_ISO4130_Up';
    const body = rows.map(r =>
      `${r.group},${r.name},${r.x.toFixed(2)},${r.y.toFixed(2)},${r.z.toFixed(2)}`
    );
    return [header, ...body].join('\n');
  }

  function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /**
   * Convert an axle configuration cleanly to another suspension topology while preserving
   * tire sizing, ride height, and approximate track width, and recalibrating upper hardpoints
   * so static camber (~ -0.8 deg), KPI (~ 10-13 deg), and roll center remain physically valid.
   */
  function convertAxleTopology(axle, targetTopology) {
    const next = cloneDeep(axle);
    if (next.topology === targetTopology) return next;

    const zeroTrim = { bodyRollDeg: 0, leftBump: 0, rightBump: 0 };
    const prevRes = solveAxle(axle, zeroTrim);
    const tireM = computeTireMetrics(next.tire);
    const prevTrack = (prevRes && prevRes.valid && Number.isFinite(prevRes.staticTrackWidth))
      ? prevRes.staticTrackWidth
      : (next.trackWidth || 1550);
    const halfTrack = prevTrack * 0.5;
    const frameBottomZ = Number.isFinite(next.frameBottomZ) ? next.frameBottomZ : 140;

    if (targetTopology === TOPOLOGIES.LIVE_WATTS) {
      const base = cloneDeep(PRESETS.desert_ev_baseline.rear);
      base.tire = cloneDeep(next.tire);
      base.frameBottomZ = frameBottomZ;
      base.trackWidth = Math.round(prevTrack);
      base.frameHalfWidth = Math.round(Math.min(640, halfTrack * 0.68));
      base.wattsPivotZ = Math.round(Math.max(180, tireM.loadedRadius));
      base.wattsBellHalfHeight = Math.round(Math.min(130, Math.max(80, tireM.loadedRadius * 0.30)));
      base.wattsLinkLength = Math.round(Math.max(400, base.frameHalfWidth));
      base.upperLinkAxleZ = Math.round(base.wattsPivotZ + 145);
      base.shockTopY = base.frameHalfWidth;
      base.shockBotY = Math.round(base.frameHalfWidth + 10);
      base.shockBotZ = Math.round(Math.max(160, tireM.loadedRadius - 120));
      base.shockTopZ = Math.round(base.shockBotZ + Math.max(540, Math.min(913, tireM.loadedRadius * 2.1)));
      base.pinionZ = Math.round(tireM.loadedRadius - 8);
      base.reducerOutZ = Math.round(base.pinionZ + 45);
      base.topology = TOPOLOGIES.LIVE_WATTS;
      return base;
    }

    // Ensure independent-suspension base fields exist if converting from LIVE_WATTS
    if (axle.topology === TOPOLOGIES.LIVE_WATTS || next.lcaLength === undefined) {
      const wheelOffset = Number.isFinite(next.wheelOffset) ? next.wheelOffset : 25;
      const hubToLbjY = Math.round(Math.max(95, Math.min(135, tireM.rimDia * 0.28)));
      const hubToLbjZ = Math.round(Math.max(85, Math.min(125, tireM.rimDia * 0.25)));
      const hubToUbjY = Math.round(hubToLbjY + 32);
      const hubToUbjZ = Math.round(Math.max(115, Math.min(340, tireM.loadedRadius * 0.55)));
      const lowerMountY = Math.round(Math.max(64, halfTrack * 0.26));
      const targetLbjY = halfTrack + wheelOffset - hubToLbjY;
      const targetLbjZ = tireM.loadedRadius - hubToLbjZ;
      const lowerMountZ = Math.round(Math.max(20, Math.min(160, (targetLbjZ + 20) - frameBottomZ)));
      const lcaLength = Math.round(Math.hypot(targetLbjY - lowerMountY, targetLbjZ - (frameBottomZ + lowerMountZ)));

      next.wheelOffset = wheelOffset;
      next.hubToLbjY = hubToLbjY;
      next.hubToLbjZ = hubToLbjZ;
      next.hubToUbjY = hubToUbjY;
      next.hubToUbjZ = hubToUbjZ;
      next.lowerMountY = lowerMountY;
      next.lowerMountZ = lowerMountZ;
      next.lcaLength = Math.max(240, Math.min(760, lcaLength));
      next.steeringActive = false;
      next.hubToTieRodY = Math.round(hubToLbjY - 10);
      next.hubToTieRodZ = 55;
      next.steerArmLength = 135;
    }

    // Determine current static LBJ & Hub for seamless upper-hardpoint conversion
    const refLbj = (prevRes && prevRes.valid && prevRes.right && prevRes.right.lbj)
      ? prevRes.right.lbj
      : {
          y: next.lowerMountY + next.lcaLength * 0.995,
          z: tireM.loadedRadius - next.hubToLbjZ
        };
    const refHub = (prevRes && prevRes.valid && prevRes.right && prevRes.right.hub)
      ? prevRes.right.hub
      : { y: refLbj.y + next.hubToLbjY, z: tireM.loadedRadius };

    if (targetTopology === TOPOLOGIES.MACPHERSON) {
      const strutOff = 38;
      // Place strut top tower ~390 mm above wheel center with ~12 deg inward KPI
      const desiredTowerZ = Math.max(frameBottomZ + 280, Math.round(refHub.z + Math.max(360, tireM.unloadedRadius * 1.15)));
      const upperMountZ = Math.max(220, Math.min(680, desiredTowerZ - frameBottomZ));
      const actualTowerZ = frameBottomZ + upperMountZ;
      const dz = actualTowerZ - refLbj.z;
      const targetKpiDeg = 12.0;
      const upperMountY = Math.max(140, Math.min(720, Math.round(refLbj.y - dz * Math.tan(targetKpiDeg * DEG))));

      // Solve exact strut axis angle at static LBJ and calibrate strutInclDeg for -0.8 deg static camber
      const dy = upperMountY - refLbj.y;
      const distTopToLbj = Math.hypot(dy, dz);
      const phi = Math.atan2(dz, dy);
      const delta = Math.asin(Math.max(-0.8, Math.min(0.8, strutOff / Math.max(strutOff + 30, distTopToLbj))));
      const strutAxisDeg = (phi + delta) * RAD; // ~105 deg on right side
      const targetCamberDeg = -0.8; // dAlpha = +0.8 deg on right side -> refStrutAngle = strutAxisDeg - 0.8
      const strutInclDeg = +(180 - (strutAxisDeg + targetCamberDeg)).toFixed(1);

      next.topology = TOPOLOGIES.MACPHERSON;
      next.upperMountY = upperMountY;
      next.upperMountZ = upperMountZ;
      next.strutLbjOffset = strutOff;
      next.strutInclDeg = Math.max(65, Math.min(86, strutInclDeg));
      return next;
    }

    // Target: TOPOLOGIES.SLA (converting from MacPherson or Live Axle)
    const hubToUbjY = next.hubToUbjY || Math.round(next.hubToLbjY + 26);
    const hubToUbjZ = next.hubToUbjZ || Math.round(Math.max(115, tireM.loadedRadius * 0.44));
    const targetCamberRad = -1.0 * DEG; // slight negative static camber
    // Right side: dAlpha = -camber = +1 deg CCW
    const dA = -targetCamberRad;
    const relUbjY = next.hubToLbjY - hubToUbjY;
    const relUbjZ = next.hubToLbjZ + hubToUbjZ;
    const ubjY = refLbj.y + relUbjY * Math.cos(dA) - relUbjZ * Math.sin(dA);
    const ubjZ = refLbj.z + relUbjY * Math.sin(dA) + relUbjZ * Math.cos(dA);

    const upperMountY = Math.max(80, Math.min(Math.round(ubjY - 190), Math.round(next.lowerMountY + 60)));
    const ucaSpanY = Math.max(190, ubjY - upperMountY);
    // Give UCA a gentle ~5 deg upward-outward slope so UCA & LCA converge inboard (negative camber gain + positive RC)
    const ucaInnerZ = ubjZ - ucaSpanY * Math.tan(5 * DEG);
    const upperMountZ = Math.max(120, Math.min(620, Math.round(ucaInnerZ - frameBottomZ)));
    const ucaLength = Math.round(Math.hypot(ubjY - upperMountY, ubjZ - (frameBottomZ + upperMountZ)));

    next.topology = TOPOLOGIES.SLA;
    next.hubToUbjY = hubToUbjY;
    next.hubToUbjZ = hubToUbjZ;
    next.upperMountY = upperMountY;
    next.upperMountZ = upperMountZ;
    next.ucaLength = Math.max(180, Math.min(620, ucaLength));
    return next;
  }

  /* ── Purpose-Driven Vehicle Presets (100% Original Engineering Studies) ─── */

  const PRESETS = {
    desert_ev_baseline: {
      id: 'desert_ev_baseline',
      name: 'Desert Rally EV · 100 kWh',
      shortName: 'Desert EV (CAD)',
      purpose: 'Long-travel desert off-road coupe converted to a 100 kWh single-rear-motor EV (32 + 48 + 20 kWh LFP across three bays, 285/70R17 tires, 2,921 mm wheelbase). Front SLA hardpoints measured from the tubular chassis CAD; rear live axle models the Watts linkage, 2.5×16 in coilovers, and plunging rear CV driveline.',
      front: {
        topology: TOPOLOGIES.SLA,
        frameBottomZ: 354,
        upperMountY: 216,
        upperMountZ: 407, // Z = 761 mm above ground (CAD bracket)
        lowerMountY: 64,
        lowerMountZ: 40,  // Z = 394 mm above ground (CAD clevis)
        ucaLength: 442,   // CAD front upper arm length
        lcaLength: 684,   // CAD front lower arm length
        hubToUbjY: 205,
        hubToUbjZ: 344,   // Tall off-road fabricated spindle
        hubToLbjY: 122,
        hubToLbjZ: 90,
        strutLbjOffset: 45,
        strutInclDeg: 75,
        steeringActive: true,
        hubToTieRodY: 105,
        hubToTieRodZ: 55,
        steerArmLength: 145,
        wheelOffset: 10,
        tire: { sectionWidth: 285, aspectRatio: 70, rimIn: 17, staticDeflection: 15 }
      },
      rear: {
        topology: TOPOLOGIES.LIVE_WATTS,
        frameBottomZ: 354,
        frameHalfWidth: 610,
        trackWidth: 1765,
        wattsPivotZ: 410,
        wattsBellHalfHeight: 125,
        wattsLinkLength: 620,
        upperLinkAxleZ: 565,
        trailingArmLength: 1210,
        trailingFrameZ: 511,
        shockTopY: 610,
        shockTopZ: 1167,
        shockBotY: 620,
        shockBotZ: 254, // Static eye-to-eye ≈ 913.1 mm (matches 913.5 mm baseline)
        shockMinLenMm: 647.7,
        shockMaxLenMm: 1052.8,
        bumpStopStrokeMm: 112,
        tireLinerStrokeMm: 140,
        cvShaftLengthX: 473,
        reducerOutZ: 445,
        pinionZ: 392,
        cvStaticEngageMm: 36,
        tire: { sectionWidth: 285, aspectRatio: 70, rimIn: 17, staticDeflection: 15 }
      },
      vehicle: {
        wheelbaseMm: 2921,
        refLatAccelG: 0.75,
        pack03ShiftFwdMm: 809, // Build Log 08 relocation (+809 mm forward)
        jackStationXMm: 975,   // Front underframe crossmember screening station
        massItems: [
          { id: 'chassis', label: 'Tubular Chassis, Body & Cage', massKg: 610, x: 1460, y: 0, z: 760 },
          { id: 'front_susp', label: 'Front SLA, Uprights & 285/70R17', massKg: 145, x: 0, y: 0, z: 430 },
          { id: 'rear_axle', label: 'Live Rear Axle, Watts & Wheels', massKg: 195, x: 2921, y: 0, z: 425 },
          { id: 'driver', label: 'Driver + Bucket Seat (LH −429 mm)', massKg: 95, x: 1620, y: -429, z: 760 },
          { id: 'pack01', label: 'Pack 01 · Front Bay (32 kWh, 8 cass.)', massKg: 230, x: 480, y: 0, z: 620 },
          { id: 'pack02', label: 'Pack 02 · RH Co-Pilot (48 kWh, 12 cass.)', massKg: 345, x: 1569, y: 430, z: 640 },
          { id: 'pack03', label: 'Pack 03 · Bulkhead Bay (20 kWh, 5 cass.)', massKg: 144, baseX: 3190, x: 2381, y: 0, z: 740 },
          { id: 'motor', label: '268 mm Axial-Flux Motor + Reducer + Cooling', massKg: 82, x: 2740, y: 20, z: 540 }
        ]
      },
      targets: {
        front: {
          rcMinMm: 100, rcMaxMm: 210, rcLatMaxMm: 95,
          camberGainMinDeg: -3.2, camberGainMaxDeg: -0.4,
          scrubMaxMm: 65, bumpSteerMaxDeg: 0.35,
          minClearanceMm: 260, maxHalfTrackDeltaMm: 22
        },
        rear: {
          rcMinMm: 340, rcMaxMm: 470, wattsLatMaxMm: 6,
          maxLinkBindMm: 8, maxCvAngleDeg: 18, minCvEngageMm: 25,
          bumpStopMm: 112, linerMm: 140
        }
      }
    },

    desert_ev_tuned: {
      id: 'desert_ev_tuned',
      name: 'Desert Rally EV · High-Speed Tuned',
      shortName: 'Desert EV (Tuned)',
      purpose: 'Purpose-tuned desert stage setup: drops front UCA inner pivot by 28 mm & lowers LCA inner pivot by 18 mm to hold RC near 142 mm with stronger jounce camber gain (−2.0°/100 mm), trims scrub radius via +26 mm wheel offset, and drops the rear Watts pivot to 365 mm.',
      front: {
        topology: TOPOLOGIES.SLA,
        frameBottomZ: 354,
        upperMountY: 228,
        upperMountZ: 379, // Lowered 28 mm for stronger camber gain
        lowerMountY: 64,
        lowerMountZ: 22,  // Lowered 18 mm to keep RC calm (~142 mm)
        ucaLength: 428,
        lcaLength: 684,
        hubToUbjY: 205,
        hubToUbjZ: 344,
        hubToLbjY: 122,
        hubToLbjZ: 90,
        strutLbjOffset: 45,
        strutInclDeg: 75,
        steeringActive: true,
        hubToTieRodY: 105,
        hubToTieRodZ: 55,
        steerArmLength: 145,
        wheelOffset: 24, // Tighter scrub radius (~38 mm)
        tire: { sectionWidth: 285, aspectRatio: 70, rimIn: 17, staticDeflection: 15 }
      },
      rear: {
        topology: TOPOLOGIES.LIVE_WATTS,
        frameBottomZ: 354,
        frameHalfWidth: 610,
        trackWidth: 1765,
        wattsPivotZ: 365, // Lowered 45 mm to calm rear roll stiffness & pitch
        wattsBellHalfHeight: 130,
        wattsLinkLength: 620,
        upperLinkAxleZ: 540,
        trailingArmLength: 1210,
        trailingFrameZ: 511,
        shockTopY: 610,
        shockTopZ: 1167,
        shockBotY: 620,
        shockBotZ: 254,
        shockMinLenMm: 647.7,
        shockMaxLenMm: 1052.8,
        bumpStopStrokeMm: 112,
        tireLinerStrokeMm: 140,
        cvShaftLengthX: 473,
        reducerOutZ: 430,
        pinionZ: 392,
        cvStaticEngageMm: 38,
        tire: { sectionWidth: 285, aspectRatio: 70, rimIn: 17, staticDeflection: 15 }
      },
      vehicle: {
        wheelbaseMm: 2921,
        refLatAccelG: 0.85,
        pack03ShiftFwdMm: 809,
        jackStationXMm: 975,
        massItems: [
          { id: 'chassis', label: 'Tubular Chassis, Body & Cage', massKg: 610, x: 1460, y: 0, z: 760 },
          { id: 'front_susp', label: 'Front SLA, Uprights & 285/70R17', massKg: 145, x: 0, y: 0, z: 430 },
          { id: 'rear_axle', label: 'Live Rear Axle, Watts & Wheels', massKg: 195, x: 2921, y: 0, z: 425 },
          { id: 'driver', label: 'Driver + Bucket Seat (LH −429 mm)', massKg: 95, x: 1620, y: -429, z: 760 },
          { id: 'pack01', label: 'Pack 01 · Front Bay (32 kWh, 8 cass.)', massKg: 230, x: 480, y: 0, z: 620 },
          { id: 'pack02', label: 'Pack 02 · RH Co-Pilot (48 kWh, 12 cass.)', massKg: 345, x: 1569, y: 430, z: 640 },
          { id: 'pack03', label: 'Pack 03 · Bulkhead Bay (20 kWh, 5 cass.)', massKg: 144, baseX: 3190, x: 2381, y: 0, z: 740 },
          { id: 'motor', label: '268 mm Axial-Flux Motor + Reducer + Cooling', massKg: 82, x: 2740, y: 20, z: 540 }
        ]
      },
      targets: {
        front: {
          rcMinMm: 95, rcMaxMm: 185, rcLatMaxMm: 75,
          camberGainMinDeg: -3.2, camberGainMaxDeg: -1.4,
          scrubMaxMm: 50, bumpSteerMaxDeg: 0.25,
          minClearanceMm: 260, maxHalfTrackDeltaMm: 20
        },
        rear: {
          rcMinMm: 320, rcMaxMm: 430, wattsLatMaxMm: 6,
          maxLinkBindMm: 8, maxCvAngleDeg: 18, minCvEngageMm: 25,
          bumpStopMm: 112, linerMm: 140
        }
      }
    },

    track_sla: {
      id: 'track_sla',
      name: 'Track Formula · Low-CG SLA',
      shortName: 'Track SLA',
      purpose: 'High-downforce open-wheel / lightweight track chassis (205/50R13 front, 225/45R13 rear, 65 mm ride height). Designed for minimal RC lateral migration (< 35 mm at 2° roll), strong negative camber gain in roll, and tight scrub radius.',
      front: {
        topology: TOPOLOGIES.SLA,
        frameBottomZ: 65,
        upperMountY: 235,
        upperMountZ: 245,
        lowerMountY: 185,
        lowerMountZ: 68,
        ucaLength: 344,
        lcaLength: 425,
        hubToUbjY: 120,
        hubToUbjZ: 115,
        hubToLbjY: 92,
        hubToLbjZ: 108,
        strutLbjOffset: 45,
        strutInclDeg: 75,
        steeringActive: true,
        hubToTieRodY: 92,
        hubToTieRodZ: 58,
        steerArmLength: 115,
        wheelOffset: 48,
        tire: { sectionWidth: 205, aspectRatio: 50, rimIn: 13, staticDeflection: 6 }
      },
      rear: {
        topology: TOPOLOGIES.SLA,
        frameBottomZ: 70,
        upperMountY: 245,
        upperMountZ: 250,
        lowerMountY: 195,
        lowerMountZ: 72,
        ucaLength: 338,
        lcaLength: 420,
        hubToUbjY: 120,
        hubToUbjZ: 115,
        hubToLbjY: 92,
        hubToLbjZ: 108,
        strutLbjOffset: 45,
        strutInclDeg: 75,
        steeringActive: false,
        hubToTieRodY: 92,
        hubToTieRodZ: 58,
        steerArmLength: 115,
        wheelOffset: 44,
        tire: { sectionWidth: 225, aspectRatio: 45, rimIn: 13, staticDeflection: 6 }
      },
      vehicle: {
        wheelbaseMm: 2550,
        refLatAccelG: 1.5,
        pack03ShiftFwdMm: 0,
        massItems: [
          { id: 'chassis', label: 'Carbon Tub & Aero Package', massKg: 240, x: 1320, y: 0, z: 310 },
          { id: 'driver', label: 'Driver (Center Seated)', massKg: 80, x: 1200, y: 0, z: 330 },
          { id: 'powertrain', label: 'Rear Powertrain & Battery', massKg: 210, x: 2020, y: 0, z: 290 },
          { id: 'unsprung', label: 'Corners, Brakes & 13" Slicks', massKg: 90, x: 1340, y: 0, z: 265 }
        ]
      },
      targets: {
        front: {
          rcMinMm: 15, rcMaxMm: 75, rcLatMaxMm: 40,
          camberGainMinDeg: -4.0, camberGainMaxDeg: -1.0,
          scrubMaxMm: 30, bumpSteerMaxDeg: 0.15,
          minClearanceMm: 45, maxHalfTrackDeltaMm: 8
        },
        rear: {
          rcMinMm: 30, rcMaxMm: 95, rcLatMaxMm: 45,
          camberGainMinDeg: -4.0, camberGainMaxDeg: -1.0,
          scrubMaxMm: 35, bumpSteerMaxDeg: 0.15,
          minClearanceMm: 50, maxHalfTrackDeltaMm: 8
        }
      }
    },

    street_macpherson: {
      id: 'street_macpherson',
      name: 'Sport Coupe · MacPherson F / SLA R',
      shortName: 'MacPherson Sport',
      purpose: 'Compact street-track sports coupe illustrating classic front MacPherson Strut trade-offs (packaging efficiency and low scrub radius vs. weaker roll-camber recovery) paired with an independent double-wishbone rear axle.',
      front: {
        topology: TOPOLOGIES.MACPHERSON,
        frameBottomZ: 135,
        upperMountY: 570,
        upperMountZ: 585, // Strut top tower Z = 720 mm
        lowerMountY: 320,
        lowerMountZ: 68,  // LCA inner Z = 203 mm
        ucaLength: 260,
        lcaLength: 365,
        hubToUbjY: 145,
        hubToUbjZ: 130,
        hubToLbjY: 105,
        hubToLbjZ: 112,
        strutLbjOffset: 38,
        strutInclDeg: 74.2,
        steeringActive: true,
        hubToTieRodY: 100,
        hubToTieRodZ: 54,
        steerArmLength: 132,
        wheelOffset: 52,
        tire: { sectionWidth: 225, aspectRatio: 45, rimIn: 17, staticDeflection: 10 }
      },
      rear: {
        topology: TOPOLOGIES.SLA,
        frameBottomZ: 138,
        upperMountY: 380,
        upperMountZ: 274,
        lowerMountY: 310,
        lowerMountZ: 56,
        ucaLength: 274,
        lcaLength: 375,
        hubToUbjY: 122,
        hubToUbjZ: 126,
        hubToLbjY: 98,
        hubToLbjZ: 115,
        strutLbjOffset: 38,
        strutInclDeg: 75,
        steeringActive: false,
        hubToTieRodY: 95,
        hubToTieRodZ: 55,
        steerArmLength: 130,
        wheelOffset: 50,
        tire: { sectionWidth: 245, aspectRatio: 40, rimIn: 17, staticDeflection: 10 }
      },
      vehicle: {
        wheelbaseMm: 2650,
        refLatAccelG: 1.0,
        pack03ShiftFwdMm: 0,
        massItems: [
          { id: 'chassis', label: 'Unibody Shell & Interior', massKg: 760, x: 1360, y: 0, z: 510 },
          { id: 'engine', label: 'Front Powertrain & Gearbox', massKg: 265, x: 310, y: 0, z: 460 },
          { id: 'driver', label: 'Driver (LH −360 mm)', massKg: 82, x: 1490, y: -360, z: 540 },
          { id: 'rear_drive', label: 'Rear Diff, Fuel & Subframe', massKg: 175, x: 2480, y: 0, z: 420 }
        ]
      },
      targets: {
        front: {
          rcMinMm: 30, rcMaxMm: 145, rcLatMaxMm: 85,
          camberGainMinDeg: -3.0, camberGainMaxDeg: 0.4,
          scrubMaxMm: 30, bumpSteerMaxDeg: 0.30,
          minClearanceMm: 105, maxHalfTrackDeltaMm: 14
        },
        rear: {
          rcMinMm: 45, rcMaxMm: 155, rcLatMaxMm: 70,
          camberGainMinDeg: -3.4, camberGainMaxDeg: -0.5,
          scrubMaxMm: 35, bumpSteerMaxDeg: 0.25,
          minClearanceMm: 110, maxHalfTrackDeltaMm: 14
        }
      }
    }
  };

  const api = {
    TOPOLOGIES,
    PRESETS,
    cloneDeep,
    convertAxleTopology,
    fmtSigned,
    dist2D,
    rotatePoint2D,
    intersectCircles2D,
    intersectLines2D,
    computeTireMetrics,
    solveDoubleWishbone: solveIndependentAxle,
    solveMacPherson: solveIndependentAxle,
    solveLiveAxleWatts,
    solveAxle,
    solveVehicleBalance,
    computeJackingLoad,
    buildSetupExportPayload,
    evaluateTargets,
    runSweep,
    extractMetric,
    buildFusionHardpointRows,
    exportFusionCSV
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.SuspensionLabModel = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
