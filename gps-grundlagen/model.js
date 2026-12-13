/* GPS Fundamentals · 3D Drone Inspection Lab — Pure Model (no DOM, no WebGL)
 * 14 tolerance types (DIN EN ISO 1101), 13 principles (DIN EN ISO 8015:2011),
 * feature control frame validator, 42 schematic SVGs, JM3.5 deviation math & routing.
 * Verified by: node tests/verify.mjs
 */
'use strict';

(function () {
// ===== SVG drafting primitives =====
// SVG building blocks as strings: lines, arrows, tolerance frames, datum triangles, and ISO 1101 symbols.
// Everything returns strings so drawings can also be verified in Node (tests/verify.mjs).

const f1 = (v) => (Math.round(v * 10) / 10).toString();

const line = (x1, y1, x2, y2, cls = 'part') =>
  `<line class="${cls}" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`;

const rect = (x, y, w, h, cls = 'part') =>
  `<rect class="${cls}" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}"/>`;

const circle = (cx, cy, r, cls = 'part') =>
  `<circle class="${cls}" cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}"/>`;

const path = (d, cls = 'part') => `<path class="${cls}" d="${d}"/>`;

const poly = (pts, cls = 'part', closed = false) =>
  `<${closed ? 'polygon' : 'polyline'} class="${cls}" points="${pts.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' ')}"/>`;

const text = (x, y, s, cls = 'lbl', anchor = 'middle') =>
  `<text class="${cls}" x="${f1(x)}" y="${f1(y)}" text-anchor="${anchor}">${s}</text>`;

// Filled arrowhead at (x2, y2), line from (x1, y1)
function arrow(x1, y1, x2, y2, cls = 'thin', size = 7) {
  const a = Math.atan2(y2 - y1, x2 - x1), w = size * 0.32;
  const bx = x2 - size * Math.cos(a), by = y2 - size * Math.sin(a);
  const head = [[x2, y2], [bx + w * Math.sin(a), by - w * Math.cos(a)], [bx - w * Math.sin(a), by + w * Math.cos(a)]];
  return line(x1, y1, bx, by, cls) + poly(head, 'head', true);
}

// Dimension between two points with arrows at both ends.
// Label beside dimension line: side = 1 above (horizontal) or right (vertical), side = -1 opposite
function dim(x1, y1, x2, y2, label, side = 1, cls = 'dimtxt') {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const vert = Math.abs(x2 - x1) < Math.abs(y2 - y1);
  const s = side < 0 ? -1 : 1;
  const tx = vert ? mx + s * 5 : mx, ty = vert ? my + 3.5 : my - s * 4 + (s < 0 ? 8 : 0);
  return arrow(mx, my, x1, y1, 'thin', 6) + arrow(mx, my, x2, y2, 'thin', 6) + (label ? text(tx, ty, label, cls, vert ? (s > 0 ? 'start' : 'end') : 'middle') : '');
}

// Theoretically exact dimension (TED): value enclosed in a frame
function ted(x, y, s) {
  const w = s.length * 6.4 + 8;
  return rect(x - w / 2, y - 10, w, 14, 'tedbox') + text(x, y, s, 'dimtxt');
}

// Datum triangle on a surface at (x, y); dir: direction pointing away from workpiece
function datum(x, y, letter, dir = 'down', len = 14) {
  const v = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[dir];
  const n = [-v[1], v[0]], s = 5.5, h = 8;
  const tri = [[x + n[0] * s, y + n[1] * s], [x - n[0] * s, y - n[1] * s], [x + v[0] * h, y + v[1] * h]];
  const ex = x + v[0] * (h + len), ey = y + v[1] * (h + len), b = 15;
  const bx = ex + (v[0] === 0 ? -b / 2 : v[0] > 0 ? 0 : -b), by = ey + (v[1] === 0 ? -b / 2 : v[1] > 0 ? 0 : -b);
  return poly(tri, 'datumtri', true) + line(x + v[0] * h, y + v[1] * h, ex, ey, 'thin') +
    rect(bx, by, b, b, 'framebox') + text(bx + b / 2, by + b / 2 + 4.2, letter, 'frametxt');
}

// Wavy polyline (actual feature), deterministic via phase
function wavePts(x1, y1, x2, y2, amp, n = 48, phase = 0) {
  const pts = [], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const w = amp * (0.55 * Math.sin(2 * Math.PI * (1.3 * t) + phase) + 0.3 * Math.sin(2 * Math.PI * (3.1 * t) + 1.7 * phase) + 0.15 * Math.sin(2 * Math.PI * 6.7 * t));
    pts.push([x1 + dx * t + nx * w, y1 + dy * t + ny * w]);
  }
  return pts;
}

// Signed distance of a point from the line through p0 with direction u
const sdist = (p, p0, u) => ((p[0] - p0[0]) * -u[1] + (p[1] - p0[1]) * u[0]) / Math.hypot(u[0], u[1]);

// Symbols of the 14 tolerance types, drawn in a 16×16 box
const S = {
  gerad: '<path d="M2 8H14"/>',
  eben: '<path d="M2.5 11.5L5.5 4.5H13.5L10.5 11.5Z"/>',
  rund: '<circle cx="8" cy="8" r="5.2"/>',
  zyl: '<circle cx="8" cy="8" r="4"/><path d="M1.8 11.7L6.9 0.9M9.1 15.1L14.2 4.3"/>',
  linie: '<path d="M2 11.5A6 6 0 0 1 14 11.5"/>',
  flaeche: '<path d="M2 11.5A6 6 0 0 1 14 11.5Z"/>',
  para: '<path d="M3 13.5L8 2.5M8 13.5L13 2.5"/>',
  recht: '<path d="M8 2.5V13.5M2 13.5H14"/>',
  neig: '<path d="M2 13.5H14M2 13.5L12.5 3.5"/>',
  pos: '<circle cx="8" cy="8" r="4.3"/><path d="M8 1V15M1 8H15"/>',
  koax: '<circle cx="8" cy="8" r="2.6"/><circle cx="8" cy="8" r="5.8"/>',
  sym: '<path d="M3.5 4.5H12.5M1.5 8H14.5M3.5 11.5H12.5"/>',
  lauf: '<path d="M4 13.5L11 3.5"/><path class="fillsym" d="M12.2 1.8L12 6.2L8.7 3.9Z"/>',
  gesamt: '<path d="M2.5 13.5L8 5.5M7.5 13.5L13 5.5M2.5 13.5H7.5"/><path class="fillsym" d="M9.1 3.9L8.9 7.6L6.2 5.7Z"/><path class="fillsym" d="M14.1 3.9L13.9 7.6L11.2 5.7Z"/>',
};

const symbolIds = Object.keys(S);

function sym(id, x, y, size = 16) {
  if (!S[id]) throw new Error(`Unknown symbol ${id}`);
  return `<g class="sym" transform="translate(${f1(x)} ${f1(y)}) scale(${(size / 16).toFixed(4)})">${S[id]}</g>`;
}

const symbolSvg = (id, px = 40) =>
  `<svg class="symsvg" viewBox="-2 -2 20 20" width="${px}" height="${px}" aria-hidden="true">${sym(id, 0, 0)}</svg>`;

// Tolerance frame: symbol | value | datums. Returns {svg, w, h}
function frame(x, y, { s, value, dia = false, mods = [], datums = [] }, h = 18) {
  const val = (dia ? 'Ø' : '') + value + mods.map((m) => ` ${m}`).join('');
  const vw = Math.max(26, val.length * 6.6 + 10);
  let out = rect(x, y, h, h, 'framebox') + sym(s, x + 2, y + 2, h - 4);
  let cx = x + h;
  out += rect(cx, y, vw, h, 'framebox') + text(cx + vw / 2, y + h / 2 + 4.2, val, 'frametxt');
  cx += vw;
  for (const d of datums) {
    const dw = Math.max(h, d.length * 7 + 8);
    out += rect(cx, y, dw, h, 'framebox') + text(cx + dw / 2, y + h / 2 + 4.2, d, 'frametxt');
    cx += dw;
  }
  return { svg: out, w: cx - x, h };
}

const fig = (body, label) =>
  `<svg class="fig" viewBox="0 0 240 150" role="img" aria-label="${label}">${body}</svg>`;


// ===== Tolerance and principle catalogue =====
// Content: 14 tolerance types per DIN EN ISO 1101, principles per DIN EN ISO 8015:2011, and tolerance frame validation rules.
// Original phrasing. Sources: ISO 8015:2011 Clause 5, ISO 5459:2011 Clause 7.2.2,
// B. Klein, Toleranzdesign (5th ed. 2021) Table 7.1, G. Henzold, GD&T (3rd ed. 2021), ZEISS GPS Poster (VIII/2023).

const GROUPS = [
  { id: 'form', name: 'Form tolerances', rule: 'A form tolerance has no datum. It constrains only the intrinsic shape of an individual feature; the zone may float freely in space.' },
  { id: 'richtung', name: 'Orientation tolerances', rule: 'The zone keeps its specified angle to the datum but may translate. Its distance from the datum is not fixed.' },
  { id: 'ort', name: 'Location tolerances', rule: 'The specification fixes the nominal location using theoretically exact geometry. A datum system ties it to the part; a datum-free pattern can still move as a unit.' },
  { id: 'lauf', name: 'Run-out tolerances', rule: 'Run-out tolerances always apply relative to a datum axis. Measurement is performed while rotating the part about that axis; the result combines form and location deviations.' },
];

// datum: 'nein' | 'ja' | 'optional' (profile, position)
// dia: Ø permitted before tolerance value (cylindrical or circular zone)
// mmr: Maximum Material Requirement Ⓜ per ISO 2692 applicable (derived features of features of size only)
const TYPES = [
  { id: 'gerad', name: 'Straightness', en: 'straightness', group: 'form', datum: 'nein', dia: true, mmr: true,
    element: 'line on a surface, edge, or axis',
    zone: 'two parallel straight lines separated by t; for an axis with Ø, a cylinder of diameter Ø t',
    includes: '—',
    check: 'straightedge or knife-edge ruler with light gap, dial indicator along a guideway, CMM',
    note: 'When the leader arrow terminates directly on the dimension line of a diameter, the axis is toleranced — then Ø appears in the frame.' },
  { id: 'eben', name: 'Flatness', en: 'flatness', group: 'form', datum: 'nein', dia: false, mmr: false,
    element: 'flat surface (or median plane)',
    zone: 'two parallel planes separated by t',
    includes: 'straightness of all lines lying in the surface',
    check: 'surface plate (bluing check), dial indicator over a granite surface plate, CMM',
    note: 'The tolerance zone may tilt freely. Orientation relative to other surfaces requires an orientation tolerance.' },
  { id: 'rund', name: 'Roundness', en: 'roundness', group: 'form', datum: 'nein', dia: false, mmr: false,
    element: 'every cross-section of a cylinder, cone, or sphere',
    zone: 'in each cross-section, two concentric circles with radial separation t',
    includes: '—',
    check: 'roundness measuring instrument (precision spindle), not merely an outside micrometer: odd-lobed shapes go undetected',
    note: 'A two-point diameter measurement cannot detect constant-width lobing (e.g. odd-lobed shapes), which is why roundness requires its own callout.' },
  { id: 'zyl', name: 'Cylindricity', en: 'cylindricity', group: 'form', datum: 'nein', dia: false, mmr: false,
    element: 'entire cylindrical surface',
    zone: 'two coaxial cylinders with radial separation t',
    includes: 'roundness, straightness of surface elements, and parallelism of opposite elements',
    check: 'form measuring machine with linear axis, CMM',
    note: 'More stringent and costly to inspect than roundness. Specify only where full-surface function demands it, e.g. a plain bearing journal.' },
  { id: 'linie', name: 'Line profile', en: 'line profile', group: 'form', groups: ['form', 'richtung', 'ort'], datum: 'optional', dia: false, mmr: false,
    element: 'any arbitrary line (contour in a cross-section)',
    zone: 'two envelopes of circles of diameter Ø t centered on the true profile',
    includes: 'with a datum: also controls orientation or location of the profile',
    check: 'profile template, contour measuring machine, CMM',
    note: 'The true profile must be defined by theoretically exact dimensions (TEDs in boxes). Without a datum it is a form tolerance; with a datum it controls orientation or location.' },
  { id: 'flaeche', name: 'Surface profile', en: 'surface profile', group: 'form', groups: ['form', 'richtung', 'ort'], datum: 'optional', dia: false, mmr: false,
    element: 'any arbitrary surface (freeform)',
    zone: 'two enveloping surfaces formed by spheres of diameter Ø t centered on the true surface',
    includes: 'with a datum: also controls orientation or location of the surface',
    check: 'CMM or optical 3D scanner compared against the CAD model',
    note: 'The most common tolerance for freeform surfaces and castings, typically referenced to a datum system A|B|C.' },
  { id: 'para', name: 'Parallelism', en: 'parallelism', group: 'richtung', datum: 'ja', dia: true, mmr: true,
    element: 'surface, line, or axis',
    zone: 'two planes (or lines) parallel to the datum at distance t; for an axis with Ø, a cylinder Ø t',
    includes: 'flatness or straightness of the toleranced feature',
    check: 'dial indicator over a surface plate with the part resting on datum A, CMM',
    note: 'The zone is oriented to the datum, not to the best-fit associated plane of the actual feature.' },
  { id: 'recht', name: 'Perpendicularity', en: 'perpendicularity', group: 'richtung', datum: 'ja', dia: true, mmr: true,
    element: 'surface, line, or axis',
    zone: 'two planes perpendicular to the datum at distance t; for an axis with Ø, a cylinder Ø t',
    includes: 'flatness or straightness of the toleranced feature',
    check: 'precision square and light gap, dial indicator on a height stand, CMM',
    note: 'For a bore perpendicular to face A, the axis is usually toleranced: ⊥ Ø t | A.' },
  { id: 'neig', name: 'Angularity', en: 'angularity', group: 'richtung', datum: 'ja', dia: true, mmr: true,
    element: 'surface, line, or axis',
    zone: 'two parallel planes separated by t, inclined at the theoretically exact angle to the datum',
    includes: 'flatness or straightness of the toleranced feature',
    check: 'sine bar or angle fixture with dial indicator, CMM',
    note: 'The nominal angle is given as a theoretically exact dimension (TED) in a rectangular box (e.g. 30°) and carries no tolerance of its own.' },
  { id: 'pos', name: 'Position', en: 'position', group: 'ort', datum: 'optional', dia: true, mmr: true,
    element: 'point, axis, median plane, or surface',
    zone: 'usually a cylinder Ø t centered on the true position defined by TEDs from the datum system',
    includes: 'orientation and form of the toleranced feature',
    check: 'CMM; with Ⓜ, also functional attribute gauges',
    note: 'The boxed dimensions define the nominal centre. The frame gives the permitted departure. A circular zone and a pair of ± coordinate limits do not accept the same offsets.' },
  { id: 'koax', name: 'Coaxiality / Concentricity', en: 'coaxiality / concentricity', group: 'ort', datum: 'ja', dia: true, mmr: true,
    element: 'axis (coaxiality) or center point (concentricity, with ACS)',
    zone: 'cylinder Ø t coaxial with the datum axis; for concentricity, a circle Ø t',
    includes: 'orientation and straightness of the axis',
    check: 'CMM or form measuring machine; the axis must first be derived from cross-section centers',
    note: 'Often replaced by circular run-out in the shop because run-out can be checked directly with a dial indicator.' },
  { id: 'sym', name: 'Symmetry', en: 'symmetry', group: 'ort', datum: 'ja', dia: false, mmr: true,
    element: 'median plane (or median line)',
    zone: 'two parallel planes separated by t, symmetrically disposed about the datum median plane',
    includes: 'parallelism of the median plane to the datum',
    check: 'dial indicator using 180° reversal measurement, CMM',
    note: 'Typical for slots and keyways centered on a shaft.' },
  { id: 'lauf', name: 'Circular run-out', en: 'circular run-out', group: 'lauf', datum: 'ja', dia: false, mmr: false,
    element: 'circular line in each cross-section (radial) or on each measuring cylinder (axial)',
    zone: 'radial: two concentric circles about the datum axis separated by t; axial: two circles on a measuring cylinder',
    includes: 'radial: roundness and coaxiality in each individual cross-section',
    check: 'rotate part between centers or on V-blocks while reading a dial indicator',
    note: 'The leader arrow stands normal to the surface: radial on the cylindrical face, axial on the end face.' },
  { id: 'gesamt', name: 'Total run-out', en: 'total run-out', group: 'lauf', datum: 'ja', dia: false, mmr: false,
    element: 'entire cylindrical surface or entire end face',
    zone: 'radial: two coaxial cylinders about the datum axis separated by t; axial: two planes perpendicular to the axis',
    includes: 'radial: circular run-out, cylindricity, and coaxiality; axial: axial circular run-out, flatness, and perpendicularity to the axis',
    check: 'rotate part while traversing the dial indicator axially (or radially); total reading across the entire surface',
    note: 'Total axial run-out produces the exact same tolerance zone as perpendicularity of an end face to a datum axis.' },
];

const typeById = Object.fromEntries(TYPES.map((t) => [t.id, t]));
const inGroup = (g) => TYPES.filter((t) => (t.groups || [t.group]).includes(g));

const DATUM_TEXT = { nein: 'no datum', ja: 'datum required', optional: 'with or without datum' };

// Principles per DIN EN ISO 8015:2011, Clause 5 (original concise summary)
const PRINCIPLES = [
  { n: '5.1', name: 'Invocation principle', text: 'Any single GPS indication on a drawing invokes the entire ISO GPS system, including the 20 °C reference temperature and ISO 14253-1 decision rules. A title-block note such as “Tolerancing ISO 8015” is not required.', exam: 'A drawing with just one geometrical tolerance symbol is already an ISO GPS drawing.' },
  { n: '5.2', name: 'Principle of GPS standard hierarchy', text: 'Fundamental, global, general, and complementary GPS standards build upon one another. Higher-level rules govern unless a lower-level standard explicitly specifies an exception.', exam: 'ISO 8015 is fundamental, ISO 1101 is general, and ISO 2768 is complementary.' },
  { n: '5.3', name: 'Principle of the definitive drawing', text: 'Only what appears on the drawing (broadly: the complete product documentation) applies. Requirements missing from it cannot be demanded.', exam: 'If a tolerance is omitted, the manufacturer cannot be held to unwritten “shop practice”.' },
  { n: '5.4', name: 'Feature principle', text: 'Each specification applies to one complete geometrical feature between its natural boundaries, and only to that feature. Partial features or combined features require explicit modifiers such as ACS or CZ.', exam: 'Two identical holes without CZ have two separate, independent tolerance zones.' },
  { n: '5.5', name: 'Independency principle', text: 'Check each requirement separately unless the specification links them. A local size limit alone does not impose a perfect-form envelope.', exam: 'The key departure from old DIN 7167, which assumed the envelope requirement by default.' },
  { n: '5.6', name: 'Principle of decimal representation', text: 'Non-indicated decimal places are assumed to be zeros: 10 means 10.000…', exam: 'An untoleranced dimension does not mean “approximate”; mathematically it is exact.' },
  { n: '5.7', name: 'Default principle', text: 'Every specification without a modifier uses the default specification operator defined in the relevant standard. For example, 30 H6 means local two-point size per ISO 14405-1.', exam: 'Modifiers such as GG, GX, or ACS override the default and are visibly shown on the drawing.' },
  { n: '5.8', name: 'Reference condition principle', text: 'All specifications apply at 20 °C (ISO 1) on a clean workpiece. Other conditions, such as humidity, must be stated on the drawing.', exam: 'Often critical for polymer parts: specify conditioning temperature and humidity.' },
  { n: '5.9', name: 'Rigid workpiece principle', text: 'The workpiece is treated as infinitely rigid and evaluated in the free state without external forces, including gravity. Restrained states are governed by standards such as ISO 10579 (Ⓕ).', exam: 'Thin-walled parts require an explicit clamping/restraining specification.' },
  { n: '5.10', name: 'Duality principle', text: 'The specification defines the requirement. A verification method approximates it.', exam: 'The drawing does not prescribe a specific measuring instrument.' },
  { n: '5.11', name: 'Functional control principle', text: 'The specification should represent the part’s intended function. The less effectively it captures function, the more ambiguous the functional description becomes.', exam: 'Tolerance according to function, not habit.' },
  { n: '5.12', name: 'General specification principle', text: 'Read the scope of every general specification. An individual specification can override a general requirement of the same kind for the indicated feature.', exam: 'Example: ISO 2768-mK in the title block is overridden by an individual tolerance on a specific feature.' },
  { n: '5.13', name: 'Responsibility principle', text: 'The designer is responsible for any ambiguity in the specification. Measurement uncertainty is borne by the party proving conformance (ISO 14253-1).', exam: 'Whoever checks conformance must know and account for their measurement uncertainty.' },
];

// Datum letters: I, O, Q, and X shall not be used per ISO 5459:2011, 7.2.2
const BAD_LETTERS = ['I', 'O', 'Q', 'X'];

// Checks a tolerance frame. Returns list of {level: 'bad'|'warn'|'ok', text}
function checkFrame({ type, dia = false, mmr = false, datums = [] }) {
  const t = typeById[type];
  if (!t) return [{ level: 'bad', text: 'Unknown tolerance type.' }];
  const out = [];
  const ds = datums.filter(Boolean);
  if (t.datum === 'nein' && ds.length) out.push({ level: 'bad', text: `${t.name} is a form tolerance and cannot reference a datum.` });
  if (t.datum === 'ja' && !ds.length) out.push({ level: 'bad', text: `${t.name} requires a datum; otherwise the zone orientation or location is undefined.` });
  if (t.id === 'pos' && !ds.length) out.push({ level: 'warn', text: 'Position without a datum only defines location within a hole pattern, not relative to the workpiece.' });
  if (dia && !t.dia) out.push({ level: 'bad', text: `Ø is not valid for ${t.name}: the tolerance zone is neither cylindrical nor circular.` });
  if (mmr && !t.mmr) out.push({ level: 'bad', text: `Ⓜ cannot be used with ${t.name}: the maximum material requirement applies only to axes and median planes of features of size (ISO 2692).` });
  if (mmr && t.mmr && ['gerad', 'para', 'recht', 'neig', 'pos', 'koax'].includes(t.id) && !dia) out.push({ level: 'warn', text: 'Ⓜ requires a feature of size; for an axis, Ø normally precedes the tolerance value.' });
  for (const d of ds) {
    for (const ch of d.replace('-', '')) if (BAD_LETTERS.includes(ch)) out.push({ level: 'bad', text: `Datum letter ${ch} should not be used (risk of confusion, ISO 5459).` });
  }
  if (new Set(ds).size !== ds.length) out.push({ level: 'bad', text: 'The same datum appears twice in the frame.' });
  if (ds.length > 3) out.push({ level: 'bad', text: 'A datum system has at most three datums (primary, secondary, tertiary).' });
  if (['lauf', 'gesamt', 'koax'].includes(t.id) && ds.length && ds.length > 1 && !ds.some((d) => d.includes('-'))) out.push({ level: 'warn', text: 'Run-out and coaxiality usually reference a common datum axis such as A-B rather than a datum system A|B.' });
  if (!out.length) out.push({ level: 'ok', text: 'Formally valid tolerance frame.' });
  return out;
}

const frameOk = (spec) => !checkFrame(spec).some((r) => r.level === 'bad');


// ===== Reference illustrations =====
// Original SVG drawings for each tolerance type: drawing callout, tolerance zone, deviation.
// Deviation f is computed directly from the plotted actual profile, not estimated.


const frameAt = (x, y, spec) => frame(x, y, spec).svg;

// Minimum zone of two parallel lines in direction u enclosing a point polyline (fixed direction)
function band(pts, p0, u) {
  const d = pts.map((p) => sdist(p, p0, u));
  return { lo: Math.min(...d), hi: Math.max(...d), f: Math.max(...d) - Math.min(...d) };
}
const offsetLine = (p0, u, off, len = 1) => {
  const L = Math.hypot(u[0], u[1]), n = [-u[1] / L, u[0] / L];
  return [p0[0] + n[0] * off, p0[1] + n[1] * off];
};

function zoneParallel({ p0, u, len, t, pts, dashCls = 'zone' }) {
  const L = Math.hypot(u[0], u[1]), e = [u[0] / L, u[1] / L];
  const a = offsetLine(p0, u, -t / 2), b = offsetLine(p0, u, t / 2);
  const fillPts = [a, [a[0] + e[0] * len, a[1] + e[1] * len], [b[0] + e[0] * len, b[1] + e[1] * len], b];
  return poly(fillPts, 'zonefill', true) +
    line(a[0], a[1], a[0] + e[0] * len, a[1] + e[1] * len, dashCls) +
    line(b[0], b[1], b[0] + e[0] * len, b[1] + e[1] * len, dashCls) +
    (pts ? poly(pts, 'real') : '');
}

// Deviation diagram: actual line with the two parallel enclosing lines in direction u
function devParallel({ pts, p0, u, len, label = 'f', note }) {
  const { lo, hi, f } = band(pts, p0, u);
  const L = Math.hypot(u[0], u[1]), e = [u[0] / L, u[1] / L];
  const a = offsetLine(p0, u, lo), b = offsetLine(p0, u, hi);
  const mid = len * 0.86;
  const ma = [a[0] + e[0] * mid, a[1] + e[1] * mid], mb = [b[0] + e[0] * mid, b[1] + e[1] * mid];
  return line(a[0], a[1], a[0] + e[0] * len, a[1] + e[1] * len, 'devline') +
    line(b[0], b[1], b[0] + e[0] * len, b[1] + e[1] * len, 'devline') + poly(pts, 'real') +
    dim(ma[0], ma[1], mb[0], mb[1], label, 1, 'devtxt') + (note ? text(120, 143, note, 'small') : '');
}

const tLabel = (x, y, s) => text(x, y, s, 'zonetxt', 'start');

// Circular profile with roundness deviation centered at (cx, cy)
function roundPts(cx, cy, r, amp, n = 90, e = [0, 0]) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI;
    const rr = r + amp * (0.6 * Math.sin(3 * a + 0.4) + 0.4 * Math.sin(5 * a + 1.1));
    pts.push([cx + e[0] + rr * Math.cos(a), cy + e[1] + rr * Math.sin(a)]);
  }
  return pts;
}
const radii = (pts, cx, cy) => pts.map(([x, y]) => Math.hypot(x - cx, y - cy));

// Curve (quadratic Bézier) with sampling and normals, for profile tolerances
function bez(p0, p1, p2, n = 60) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
    const dx = 2 * u * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]), dy = 2 * u * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
    const L = Math.hypot(dx, dy);
    pts.push({ x, y, nx: -dy / L, ny: dx / L });
  }
  return pts;
}
const P0 = [40, 100], P1 = [120, 20], P2 = [200, 100];

function profileZone(sphere) {
  const c = bez(P0, P1, P2), r = 10;
  const outer = c.map((p) => [p.x + p.nx * r, p.y + p.ny * r]), inner = c.map((p) => [p.x - p.nx * r, p.y - p.ny * r]);
  const real = c.map((p, i) => { const w = r * 0.75 * Math.sin(i / 6.5) * Math.cos(i / 17); return [p.x + p.nx * w, p.y + p.ny * w]; });
  let circ = '';
  for (let i = 0; i <= 60; i += 10) circ += circle(c[i].x, c[i].y, r, 'zonecirc');
  return poly(outer.concat(inner.slice().reverse()), 'zonefill', true) + poly(outer, 'zone') + poly(inner, 'zone') +
    poly(c.map((p) => [p.x, p.y]), 'center') + circ + poly(real, 'real') +
    text(120, 128, sphere ? 'Spheres Ø t, centers on true surface' : 'Circles Ø t, centers on true profile', 'zonetxt') +
    text(120, 143, 'True profile defined by TEDs', 'small');
}
function profileDev() {
  const c = bez(P0, P1, P2);
  const real = c.map((p, i) => { const w = 7.5 * Math.sin(i / 6.5) * Math.cos(i / 17); return { x: p.x + p.nx * w, y: p.y + p.ny * w, w }; });
  const ws = real.map((p) => p.w), f = 2 * Math.max(...ws.map(Math.abs));
  const k = real.reduce((m, p, i) => (Math.abs(p.w) > Math.abs(real[m].w) ? i : m), 0);
  return poly(c.map((p) => [p.x, p.y]), 'center') + poly(real.map((p) => [p.x, p.y]), 'real') +
    arrow(c[k].x, c[k].y, real[k].x, real[k].y, 'devline', 6) +
    text(real[k].x + 12, real[k].y - 6, 'f/2', 'devtxt', 'start') +
    text(120, 128, 'f = 2 · max. offset from true profile', 'devtxt') +
    text(120, 143, 'conforms when f ≤ t', 'small');
}

// Shaft side view (for roundness, cylindricity)
function shaft(fr) {
  return rect(50, 70, 140, 44) + line(38, 92, 202, 92, 'center') + frameAt(100, 22, fr) + arrow(118, 40, 118, 70, 'thin');
}

// Dial indicator above a shaft
function gauge(x, y) {
  return rect(x - 13, y - 34, 26, 22, 'gauge') + line(x, y - 12, x, y, 'part') + circle(x, y - 23, 6.5, 'thin');
}

// Annular zone (two concentric circles)
const ring = (cx, cy, ro, ri) => circle(cx, cy, ro, 'zone') + circle(cx, cy, ri, 'zone') +
  `<path class="zonefill" fill-rule="evenodd" d="M${cx - ro} ${cy}a${ro} ${ro} 0 1 0 ${2 * ro} 0a${ro} ${ro} 0 1 0 ${-2 * ro} 0M${cx - ri} ${cy}a${ri} ${ri} 0 1 0 ${2 * ri} 0a${ri} ${ri} 0 1 0 ${-2 * ri} 0"/>`;

// Two coaxial cylinders in side view
const cylZone = () => rect(35, 30, 170, 80, 'zonefill') + line(35, 30, 205, 30, 'zone') + line(35, 110, 205, 110, 'zone') + line(35, 44, 205, 44, 'zone') + line(35, 96, 205, 96, 'zone') +
  path('M35 30a8 40 0 0 0 0 80M205 30a8 40 0 0 1 0 80', 'zone') + dim(222, 30, 222, 44, 't', 1, 'zonetxt') + line(207, 30, 226, 30, 'thin') + line(207, 44, 226, 44, 'thin');

const RAD30 = Math.PI / 6, U30 = [Math.cos(RAD30), Math.sin(RAD30)];

const FIG = {
  gerad: {
    draw: () => fig(rect(40, 78, 150, 34) + frameAt(70, 24, { s: 'gerad', value: '0.1' }) + arrow(80, 42, 80, 78) + dim(204, 78, 204, 112, '34') + line(190, 78, 210, 78, 'thin') + line(190, 112, 210, 112, 'thin') +
      text(115, 134, 'tolerated: top edge in viewing plane', 'small'), 'Straightness drawing callout'),
    zone: () => fig(zoneParallel({ p0: [25, 75], u: [1, 0], len: 180, t: 40, pts: wavePts(25, 75, 205, 75, 13) }) +
      dim(218, 55, 218, 95, 't', 1, 'zonetxt') + line(205, 55, 222, 55, 'thin') + line(205, 95, 222, 95, 'thin') +
      text(120, 126, 'two parallel lines at distance t', 'zonetxt') + text(120, 142, 'free orientation (no datum)', 'small'), 'Straightness tolerance zone'),
    dev: () => fig(devParallel({ pts: wavePts(25, 75, 205, 75, 13), p0: [25, 75], u: [1, 0], len: 180, note: 'minimum zone separation (Chebyshev)' }), 'Straightness deviation'),
  },
  eben: {
    draw: () => fig(poly([[55, 78], [165, 78], [200, 52], [90, 52]], 'part', true) + rect(55, 78, 110, 34) + poly([[165, 78], [200, 52], [200, 86], [165, 112]], 'part', true) +
      frameAt(20, 14, { s: 'eben', value: '0.05' }) + poly([[40, 32], [40, 46], [110, 61]], 'thin') + arrow(110, 61, 125, 65, 'thin') + text(120, 134, 'tolerated: entire top surface', 'small'), 'Flatness drawing callout'),
    zone: () => fig(poly([[40, 62], [160, 62], [205, 34], [85, 34]], 'zone', true) + poly([[40, 100], [160, 100], [205, 72], [85, 72]], 'zone', true) +
      poly(wavePts(70, 80, 175, 54, 5), 'real') + dim(218, 34, 218, 72, 't', 1, 'zonetxt') + line(207, 34, 222, 34, 'thin') + line(207, 72, 222, 72, 'thin') +
      text(120, 126, 'two parallel planes at distance t', 'zonetxt') + text(120, 142, 'orientation free, form only', 'small'), 'Flatness tolerance zone'),
    dev: () => fig(devParallel({ pts: wavePts(25, 78, 205, 78, 12, 48, 1.3), p0: [25, 78], u: [1, 0], len: 180, note: 'section: distance of enclosing planes' }), 'Flatness deviation'),
  },
  rund: {
    draw: () => fig(shaft({ s: 'rund', value: '0.02' }) + text(120, 134, 'applies in every cross-section ⊥ to axis', 'small'), 'Roundness drawing callout'),
    zone: () => fig(ring(120, 70, 52, 38) + poly(roundPts(120, 70, 45, 5.5), 'real') + dim(172, 70, 158, 70, 't', -1, 'zonetxt') + text(120, 141, 'two concentric circles, radial diff. t', 'zonetxt'), 'Roundness tolerance zone'),
    dev: () => {
      const pts = roundPts(120, 70, 45, 5.5), r = radii(pts, 120, 70), rmax = Math.max(...r), rmin = Math.min(...r);
      return fig(circle(120, 70, rmax, 'devline') + circle(120, 70, rmin, 'devline') + poly(pts, 'real') + line(115, 70, 125, 70, 'thin') + line(120, 65, 120, 75, 'thin') +
        dim(120 - rmax, 70, 120 - rmin, 70, 'f', 1, 'devtxt') + text(120, 141, 'f = r_max − r_min about min-zone center', 'small'), 'Roundness deviation');
    },
  },
  zyl: {
    draw: () => fig(shaft({ s: 'zyl', value: '0.03' }) + text(120, 134, 'applies to entire cylindrical surface', 'small'), 'Cylindricity drawing callout'),
    zone: () => fig(cylZone() + line(25, 70, 215, 70, 'center') + poly(wavePts(35, 37, 205, 37, 5), 'real') + poly(wavePts(35, 103, 205, 103, 5, 48, 2), 'real') +
      text(120, 134, 'two coaxial cylinders, radial diff. t', 'zonetxt'), 'Cylindricity tolerance zone'),
    dev: () => fig(devParallel({ pts: wavePts(25, 70, 205, 70, 11, 48, 2.2), p0: [25, 70], u: [1, 0], len: 180, note: '3D: coaxial cylinders enclosing all points' }), 'Cylindricity deviation'),
  },
  linie: {
    draw: () => fig(path('M40 120V100Q120 20 200 100V120Z') + frameAt(16, 14, { s: 'linie', value: '0.04' }) + poly([[36, 32], [36, 44], [70, 59]], 'thin') + arrow(70, 59, 80, 64, 'thin') +
      text(120, 140, 'no datum: acts as form tolerance of profile', 'small'), 'Line profile drawing callout'),
    zone: () => fig(profileZone(false), 'Line profile tolerance zone'),
    dev: () => fig(profileDev(), 'Line profile deviation'),
  },
  flaeche: {
    draw: () => fig(path('M40 120V100Q120 20 200 100V120Z') + path('M58 86Q138 6 218 86V106L200 120', 'thin') + line(200, 100, 218, 86, 'thin') + line(40, 100, 58, 86, 'thin') +
      frameAt(16, 14, { s: 'flaeche', value: '0.1' }) + poly([[36, 32], [36, 44], [70, 59]], 'thin') + arrow(70, 59, 80, 64, 'thin') + text(120, 140, 'applies to the entire curved surface', 'small'), 'Surface profile drawing callout'),
    zone: () => fig(profileZone(true), 'Surface profile tolerance zone'),
    dev: () => fig(profileDev(), 'Surface profile deviation'),
  },
  para: {
    draw: () => fig(rect(55, 58, 130, 44) + frameAt(90, 14, { s: 'para', value: '0.05', datums: ['A'] }) + arrow(140, 32, 140, 58) + datum(100, 102, 'A', 'down', 2) +
      text(120, 146, 'top surface parallel to bottom datum A', 'small'), 'Parallelism drawing callout'),
    zone: () => fig(rect(25, 112, 190, 6, 'datumplane') + text(205, 132, 'Datum A', 'zonetxt', 'end') + zoneParallel({ p0: [25, 62], u: [1, 0], len: 180, t: 34, pts: wavePts(25, 60, 205, 66, 10) }) +
      dim(218, 45, 218, 79, 't', 1, 'zonetxt') + line(205, 45, 222, 45, 'thin') + line(205, 79, 222, 79, 'thin') + text(70, 132, 'Zone parallel to A', 'zonetxt'), 'Parallelism tolerance zone'),
    dev: () => fig(rect(25, 112, 190, 6, 'datumplane') + devParallel({ pts: wavePts(25, 56, 205, 70, 9), p0: [25, 63], u: [1, 0], len: 180, note: 'enclosing planes ∥ to A, not actual trend' }), 'Parallelism deviation'),
  },
  recht: {
    draw: () => fig(path('M55 108H195V88H90V32H55Z') + frameAt(124, 20, { s: 'recht', value: '0.05', datums: ['A'] }) + poly([[124, 29], [110, 29], [110, 56]], 'thin') + arrow(110, 56, 90, 56, 'thin') +
      datum(150, 108, 'A', 'down', 2) + text(120, 146, 'vertical web face perpendicular to A', 'small'), 'Perpendicularity drawing callout'),
    zone: () => fig(rect(25, 118, 190, 6, 'datumplane') + text(205, 140, 'Datum A', 'zonetxt', 'end') +
      zoneParallel({ p0: [120, 112], u: [0, -1], len: 90, t: 32, pts: wavePts(118, 112, 122, 22, 9) }) + dim(104, 14, 136, 14, '') + text(142, 17, 't', 'zonetxt', 'start') + text(60, 70, 'Zone ⊥ A', 'zonetxt'), 'Perpendicularity tolerance zone'),
    dev: () => fig(rect(25, 118, 190, 6, 'datumplane') + devParallel({ pts: wavePts(116, 112, 128, 22, 8, 48, 0.7), p0: [120, 112], u: [0, -1], len: 90 }) +
      text(120, 143, 'enclosing planes perpendicular to A', 'small'), 'Perpendicularity deviation'),
  },
  neig: {
    draw: () => fig(path('M45 108H195V62L152 37H45Z') + line(152, 37, 210, 37, 'thin') + path('M184 37A32 32 0 0 1 179.7 53', 'thin') + ted(206, 54, '30°') +
      frameAt(40, 8, { s: 'neig', value: '0.1', datums: ['A'] }) + poly([[104, 17], [189, 17], [189, 23]], 'thin') + arrow(189, 23, 174, 49, 'thin') + datum(100, 108, 'A', 'down', 2) +
      text(120, 146, 'angled face at 30° (theoretically exact) to A', 'small'), 'Angularity drawing callout'),
    zone: () => fig(rect(25, 118, 190, 6, 'datumplane') + text(60, 140, 'Datum A', 'zonetxt', 'start') +
      zoneParallel({ p0: [30, 22], u: U30, len: 175, t: 28, pts: wavePts(30, 22, 30 + U30[0] * 175, 22 + U30[1] * 175, 8) }) +
      line(100, 118, 205, 118, 'thin') + path('M141 118A60 60 0 0 1 149 88', 'thin') + text(136, 110, '30°', 'zonetxt', 'end') + text(160, 30, 'Zone at angle to A', 'zonetxt'), 'Angularity tolerance zone'),
    dev: () => fig(rect(25, 118, 190, 6, 'datumplane') + devParallel({ pts: wavePts(30, 22, 30 + U30[0] * 175, 22 + U30[1] * 175, 9, 48, 1.1), p0: [30, 22], u: U30, len: 175 }) +
      text(120, 143, 'enclosing planes at nominal angle to A', 'small'), 'Angularity deviation'),
  },
  pos: {
    draw: () => fig(rect(40, 40, 150, 80) + circle(120, 80, 13) + line(100, 80, 140, 80, 'center') + line(120, 60, 120, 100, 'center') +
      dim(40, 132, 120, 132, '') + line(120, 100, 120, 136, 'thin') + line(40, 120, 40, 136, 'thin') + ted(80, 145, '80') +
      dim(28, 120, 28, 80, '') + line(40, 120, 24, 120, 'thin') + line(24, 80, 100, 80, 'thin') + ted(16, 104, '40') +
      line(129, 71, 150, 50, 'thin') + line(150, 50, 196, 50, 'thin') + text(173, 47, 'Ø20', 'dimtxt') + line(190, 24, 190, 50, 'thin') +
      frameAt(96, 6, { s: 'pos', value: '0.1', dia: true, datums: ['A', 'B', 'C'] }) +
      datum(40, 60, 'B', 'left', 2) + datum(160, 120, 'C', 'down', 2), 'Position drawing callout'),
    zone: () => fig(line(60, 70, 180, 70, 'center') + line(120, 15, 120, 125, 'center') + circle(120, 70, 36, 'zonefill') + circle(120, 70, 36, 'zone') +
      circle(134, 58, 3.4, 'realpt') + text(140, 53, 'actual axis', 'zonetxt', 'start') + dim(84, 122, 156, 122, 'Ø t', -1, 'zonetxt') + line(84, 70, 84, 126, 'thin') + line(156, 70, 156, 126, 'thin') +
      text(120, 146, 'cylinder Ø t about true position', 'small'), 'Position tolerance zone'),
    dev: () => {
      const dx = 0.03, dy = 0.02, f = 2 * Math.hypot(dx, dy);
      return fig(line(60, 70, 180, 70, 'center') + line(120, 15, 120, 125, 'center') + circle(120, 70, 36, 'zone') + circle(162, 42, 3.4, 'realpt') +
        line(120, 70, 162, 42, 'devline') + text(145, 66, 'Δ', 'devtxt') + text(120, 128, `f = 2·√(${dx}² + ${dy}²) = ${f.toFixed(3)}`, 'devtxt') +
        text(120, 145, `Example: ${f.toFixed(3)} ≤ 0.1 → OK`, 'small'), 'Position deviation');
    },
  },
  koax: {
    draw: () => fig(rect(30, 46, 90, 64) + rect(120, 62, 85, 32) + line(20, 78, 225, 78, 'center') + dim(52, 46, 52, 110, '') + text(57, 64, 'Ø40', 'dimtxt', 'start') + datum(52, 110, 'A', 'down', 4) +
      frameAt(110, 16, { s: 'koax', value: '0.03', dia: true, datums: ['A'] }) + line(214, 34, 214, 44, 'thin') + arrow(214, 34, 214, 62, 'thin') + line(205, 62, 218, 62, 'thin') + line(205, 94, 218, 94, 'thin') +
      dim(214, 62, 214, 94, '') + text(219, 72, 'Ø20', 'dimtxt', 'start') + line(174, 34, 214, 34, 'thin'), 'Coaxiality drawing callout'),
    zone: () => fig(line(15, 78, 225, 78, 'center') + text(24, 72, 'Datum axis A', 'zonetxt', 'start') + rect(110, 64, 100, 28, 'zonefill') + line(110, 64, 210, 64, 'zone') + line(110, 92, 210, 92, 'zone') +
      path('M110 64a6 14 0 0 0 0 28M210 64a6 14 0 0 1 0 28', 'zone') + poly(wavePts(110, 80, 210, 74, 4), 'real') + dim(224, 64, 224, 92, '') + text(214, 112, 'Ø t', 'zonetxt', 'start') +
      text(120, 132, 'cylinder Ø t coaxial to datum axis', 'zonetxt'), 'Coaxiality tolerance zone'),
    dev: () => {
      const pts = wavePts(110, 80, 210, 74, 4), d = pts.map((p) => Math.abs(p[1] - 78)), m = Math.max(...d), k = d.indexOf(m);
      return fig(line(15, 78, 225, 78, 'center') + poly(pts, 'real') + arrow(pts[k][0], 78, pts[k][0], pts[k][1], 'devline', 5) +
        text(pts[k][0] + 8, 96, 'e_max', 'devtxt', 'start') + text(120, 128, 'f = 2 · e_max (max. axis offset)', 'devtxt') +
        text(120, 145, 'actual axis from cross-section centers', 'small'), 'Coaxiality deviation');
    },
  },
  sym: {
    draw: () => fig(path('M45 34H105V74H135V34H195V104H45Z') + line(120, 26, 120, 112, 'center') + dim(105, 26, 135, 26, '12') + line(105, 34, 105, 22, 'thin') + line(135, 34, 135, 22, 'thin') +
      frameAt(140, 4, { s: 'sym', value: '0.08', datums: ['A'] }) + poly([[140, 13], [128, 13], [128, 26]], 'thin') +
      dim(45, 118, 195, 118, '60') + line(45, 104, 45, 122, 'thin') + line(195, 104, 195, 122, 'thin') + datum(165, 118, 'A', 'down', 0), 'Symmetry drawing callout'),
    zone: () => fig(line(120, 10, 120, 135, 'center') + text(126, 130, 'Median plane A', 'zonetxt', 'start') + zoneParallel({ p0: [120, 120], u: [0, -1], len: 100, t: 30, pts: wavePts(124, 120, 116, 20, 6) }) +
      dim(105, 12, 135, 12, '') + text(141, 15, 't', 'zonetxt', 'start') + text(60, 70, 'symmetric to A', 'zonetxt'), 'Symmetry tolerance zone'),
    dev: () => {
      const pts = wavePts(124, 120, 116, 20, 6), d = pts.map((p) => Math.abs(p[0] - 120)), m = Math.max(...d);
      return fig(line(120, 10, 120, 125, 'center') + poly(pts, 'real') + line(120 - m, 20, 120 - m, 120, 'devline') + line(120 + m, 20, 120 + m, 120, 'devline') +
        dim(120 - m, 132, 120 + m, 132, '') + text(120 + m + 6, 135, 'f', 'devtxt', 'start') + text(60, 60, 'actual midplane', 'devtxt') +
        text(180, 60, 'f = 2 · max.', 'small') + text(180, 72, 'offset from A', 'small'), 'Symmetry deviation');
    },
  },
  lauf: {
    draw: () => fig(rect(25, 66, 40, 28) + rect(65, 46, 110, 68) + rect(175, 66, 40, 28) + line(15, 80, 225, 80, 'center') +
      frameAt(96, 8, { s: 'lauf', value: '0.1', datums: ['A-B'] }) + arrow(120, 26, 120, 46) + datum(45, 94, 'A', 'down', 4) + datum(195, 94, 'B', 'down', 4) +
      text(120, 145, 'radial in each cross-section, datum axis A-B', 'small'), 'Circular run-out drawing callout'),
    zone: () => fig(ring(120, 70, 52, 38) + poly(roundPts(120, 70, 45, 3.5, 90, [3, -2]), 'real') + line(114, 70, 126, 70, 'thin') + line(120, 64, 120, 76, 'thin') + text(128, 84, 'A-B', 'zonetxt', 'start') +
      dim(172, 70, 158, 70, 't', -1, 'zonetxt') + text(120, 141, 'concentric circles about datum axis', 'zonetxt'), 'Circular run-out tolerance zone'),
    dev: () => fig(circle(120, 86, 44, 'part') + line(112, 86, 128, 86, 'thin') + line(120, 78, 120, 94, 'thin') + gauge(120, 42) + path('M160 66A44 44 0 0 1 164 96', 'thin') +
      poly([[164, 96], [160, 90], [168, 91]], 'head', true) + text(150, 24, 'Dial gauge', 'devtxt', 'start') +
      text(120, 145, 'f = indicator range in 1 rev. about A-B', 'small'), 'Circular run-out deviation'),
  },
  gesamt: {
    draw: () => fig(rect(25, 66, 40, 28) + rect(65, 46, 110, 68) + rect(175, 66, 40, 28) + line(15, 80, 225, 80, 'center') +
      frameAt(96, 8, { s: 'gesamt', value: '0.1', datums: ['A-B'] }) + arrow(120, 26, 120, 46) + datum(45, 94, 'A', 'down', 4) + datum(195, 94, 'B', 'down', 4) +
      text(120, 145, 'applies to entire cylindrical surface at once', 'small'), 'Total run-out drawing callout'),
    zone: () => fig(cylZone() + line(20, 70, 220, 70, 'center') + text(120, 66, 'Datum axis A-B', 'zonetxt') +
      poly(wavePts(35, 37, 205, 37, 4), 'real') + poly(wavePts(35, 103, 205, 103, 4, 48, 2.4), 'real') + text(120, 134, 'coaxial cylinders about datum axis', 'zonetxt'), 'Total run-out tolerance zone'),
    dev: () => fig(rect(40, 66, 160, 50) + line(25, 91, 215, 91, 'center') + gauge(80, 66) + arrow(98, 30, 170, 30, 'devline', 6) + text(134, 22, 'gauge traverses axially', 'devtxt') +
      text(120, 134, 'f = indicator range over entire surface', 'devtxt') + text(120, 147, 'part rotates about A-B while traversing', 'small'), 'Total run-out deviation'),
  },
};


// ===== Interactive viewer, simulation and navigation =====
// JM3.5 · self-contained inspection lab, edition 02. All model coordinates are millimetres, Z up.




// The two bore inspections use example frames without a material modifier.
// e = in-plane offset at mid-height, delta = end-to-end lateral change, both in the X direction.
function inspectJM35(id, s) {
  const e = s.e, delta = s.delta;
  const radius = Math.max(Math.abs(e - delta / 2), Math.abs(e + delta / 2));
  const position = 2 * radius;
  const square = Math.abs(delta);
  const gap = square < 1e-10 ? (2.20 - 1.80) / 2 - Math.abs(e) : null;
  const circular = 2 * s.ecc;
  const total = circular + 2 * s.slope;
  const f = ({ pos: position, recht: square, lauf: circular, gesamt: total })[id] ?? s.f;
  return { f, position, square, gap, circular, total, passes: f <= s.t + 1e-9 };
}

function jm35Reading(theta, level, s) {
  return s.ecc * Math.cos(theta) + s.slope * (2 * level - 1);
}

// A bookmark identifies one view and, optionally, one inline tool. No page switch.
const envelopeTopics = new Set(['home', 'p5.5', 'p5.7']);
function droneRoute(hash) {
  const parts = String(hash || '').replace(/^#/, '').split('/');
  const [section, id, panel] = parts;
  const homeRoute = { topic: 'home', tool: '' };
  if (parts.length > 3 || (section !== 'drone' && panel)) return homeRoute;
  let topic = 'home';
  let tool = '';
  if (section === 'drone') {
    topic = id || 'home';
    tool = panel || '';
  } else if (section === 'toleranzarten' && Object.hasOwn(typeById, id)) {
    topic = id;
    tool = 'drawings';
  } else if (section === 'grundsaetze') {
    topic = 'p' + (id || '5.1');
  } else if (section === 'rahmen' && !id) {
    tool = 'frame';
  }
  const isInspection = Object.hasOwn(typeById, topic) || PRINCIPLES.some(p => 'p' + p.n === topic);
  if (!isInspection && topic !== 'home' && topic !== 'datum') return homeRoute;
  if (tool && !['frame', 'drawings', 'envelope'].includes(tool)) return homeRoute;
  if (tool === 'drawings' && !isInspection) return homeRoute;
  return { topic, tool };
}

// Inspection presets [limit mm, diameter flag, datums] for the JM3.5 teaching model
const PRESETS = {
  pos: [0.1, true, ['A', 'B', 'C']], recht: [0.02, true, ['A']],
  gerad: [0.04, false, []], eben: [0.08, false, []], rund: [0.04, false, []], zyl: [0.06, false, []],
  linie: [0.1, false, []], flaeche: [0.15, false, []], para: [0.1, false, ['A']],
  neig: [0.05, false, ['A']], koax: [0.06, true, ['A']], sym: [0.1, false, ['A']],
  lauf: [0.05, false, ['A']], gesamt: [0.05, false, ['A']]
};

// Live Comparison pairs evaluated on the exact same geometry without moving the camera
const PAIRED = { pos: 'recht', recht: 'pos', lauf: 'gesamt', gesamt: 'lauf' };
const isPair = (a, b) => PAIRED[a] === b;

function comparisonText(id, result) {
  const inside = (value, key) => value <= PRESETS[key][0] + 1e-9;
  if (id === 'pos' || id === 'recht') {
    const located = inside(result.position, 'pos');
    const square = inside(result.square, 'recht');
    if (!located && square) {
      return result.square < 1e-9
        ? 'The hole is perpendicular but misplaced. Its axis misses the fixed position zone.'
        : 'The lean is within its limit, but the axis leaves the fixed position zone.';
    }
    if (located && !square) return 'The axis fits the position zone, but leans too far from normal to A.';
    if (!located && !square) return 'The axis leaves the position zone and leans too far from normal to A.';
    if (result.position < 1e-9) return 'The axis is centred and normal to A. Both requirements are met.';
    return 'The entire axis fits both zones. The perpendicularity zone can shift sideways.';
  }
  if (id === 'lauf' || id === 'gesamt') {
    if (!inside(result.circular, 'lauf')) return 'Even one ring exceeds its limit. The full land cannot pass with this variation.';
    if (!inside(result.total, 'gesamt')) return 'One ring passes. Taper across the bell takes total run-out beyond its limit.';
    return 'Both the single trace and the spread over the full land stay within their limits.';
  }
  const feature = {
    gerad: 'The sampled line', eben: 'The warped face', rund: 'The lobed section',
    zyl: 'The whole cylindrical land', linie: 'The extracted blade section', flaeche: 'The sampled blade surface',
    para: 'The upper face', neig: 'The inclined face', koax: 'The median line', sym: 'The pocket’s median surface'
  }[id];
  return feature + (result.passes ? ' fits inside the specified zone.' : ' extends beyond the specified zone.');
}

// Separate Ø20 -0.1 shaft example for ISO 8015 5.5 / ISO 14405-1 envelope requirement (E)
function evaluateEnvelope(d, f, applyEnvelope) {
  const okSize = d >= 19.9 - 1e-9 && d <= 20.0 + 1e-9;
  const hull = d + f;
  const okHull = hull <= 20.0 + 1e-9;
  const passes = okSize && (!applyEnvelope || okHull);
  return { d, f, hull, okSize, okHull, applyEnvelope: Boolean(applyEnvelope), passes };
}

const api = {
  f1, line, rect, circle, path, poly, text, arrow, dim, ted, datum, wavePts, sdist,
  S, symbolIds, sym, symbolSvg, frame, fig,
  GROUPS, TYPES, typeById, inGroup, DATUM_TEXT, PRINCIPLES, BAD_LETTERS, checkFrame, frameOk,
  FIG, inspectJM35, jm35Reading, envelopeTopics, droneRoute,
  PRESETS, PAIRED, isPair, comparisonText, evaluateEnvelope
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;
else window.GPSModel = api;

})();
