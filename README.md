# 🌐 Walter (@xallace) — Engineering & Portfolio Hub

> Official GitHub Pages Portfolio: `xallace.github.io`  
> Live URL: [https://xallace.github.io](https://xallace.github.io)

Portfolio of Walter Lehn, Technical Product Designer (IHK): interactive physics and kinematics simulations, GD&T & CAD drafting plates, and Python tools. The web apps are built with AI coding agents and verified against engineering standards and analytical test suites.

---

## 🚀 Showcased Projects & Modules

### 📁 Technical Design & Standards (`#technical-design`)

* **[iso2692-mmr-lab](https://xallace.github.io/iso2692-mmr-lab/)** — *MMR / LMR Bonus Tolerance Lab*: Interactive 1967 book-plate lab for DIN EN ISO 2692 covering `Ⓜ` bonus tolerance & `MMVS` functional gauges, Zero-at-MMC (`Ø0 Ⓜ`), Reciprocity (`Ⓜ Ⓡ`), exact `+57.08%` cylindrical `Ø` vs. `±` area comparison, and `Ⓛ` minimum wall protection.
* **[iso5459-datum-lab](https://xallace.github.io/iso5459-datum-lab/)** — *3-2-1 Datum Reference Frame Lab*: Interactive 1967 book-plate inspection lab for DIN EN ISO 5459 covering 3D 6-DOF rigid locking, exact SE(2) `|A|B|C|` vs. `|A|C|B|` precedence flips, Common Datum `|A-B|`, cast Datum Targets (`A1`–`A3`), and ISO 5459 §7.2.2 frame validation.
* **[iso14405-banana-shaft](https://xallace.github.io/iso14405-banana-shaft/)** — *Banana Shaft Lab*: Interactive 1967 book-plate metrology lab for DIN EN ISO 14405-1 size operators (`LP`, `GG`, `GX`, `GN`, `GC`, `Ⓔ`), the `Ø20 H7/f7` bent-shaft assembly paradox, 3-lobe constant-width orbiform cross-sections, and official DIN EN ISO 286-2 fits.
* **[iso1101-straightness](https://xallace.github.io/iso1101-straightness/)** — *Straightness Lab*: Interactive 1967 book-plate 3D & 2D inspection lab for DIN EN ISO 1101:2017 intersection (`⟨[ // | A ]`, `⟨[ ⊥ | A ]`) and orientation (`⟨[ ⊥ | A ]⟩`, `⟨[ // | B ]⟩`) plane indicators with exact Chebyshev MZS solvers.
* **[iso16792-mbd-lab](https://xallace.github.io/iso16792-mbd-lab/)** — *MBD & Semantic 3D PMI Studio*: Interactive Three.js Model-Based Definition workbench (`FLG-42`, 12 raycastable B-Rep face groups, 20 checks) with 5 saved views (`ISO 16792 §5.6`), GPU `Section A–A`, 3D annotation planes (`§7.3.4`), bidirectional face/PMI queries (`§7.3.8`), `ISO 22081` vs. `ISO 2768-mK` orphan-face audit, live `MMVS` bonus slider, semantic vs. graphical `STEP AP242` inspector, `Annex A` Codes `1–5`, and ISO 128 print SVG export.
* **[tolerance-stack-lab](https://xallace.github.io/tolerance-stack-lab/)** — *Statistical Tolerance Stack-Up & Cpk Lab*: Signed 1D vector-loop & cross-section lab (21 checks) comparing Worst-Case, RSS, Bender `1.5×`, and deterministic 10,000-trial Monte Carlo with Pareto `% σ²` drivers, verified `DIN EN ISO 286-2` fits (`Roloff/Matek` Ch. 2 benchmarks), `ISO 2692 Ⓜ` fastener bonus rescue, Lagrange minimum-cost allocation, and ISO 128 print SVG export.
* **[gps-grundlagen](https://xallace.github.io/gps-grundlagen/)** — *GPS Fundamentals · 3D Drone Inspection Lab*: interactive 3D precision metrology lab on the JM3.5 quadcopter (`60` instances, `32` part definitions) covering all 14 geometric tolerance types of DIN EN ISO 1101 via a grouped symbol rail, live deviation simulation with tabular readouts, Live Comparison (*Position* vs. *Perpendicularity*, *Circular* vs. *Total Run-out*), interactive `A|B|C` datum setup, feature-control-frame validator, all 13 principles of DIN EN ISO 8015, and an envelope-requirement (`Ⓔ`) calculator (`178` model checks via `node gps-grundlagen/tests/verify.mjs`). Linked with [drone-works](https://xallace.github.io/drone-works/) and [fpv-jm35](https://xallace.github.io/fpv-jm35/).
* **[engineering-graphics](https://xallace.github.io/engineering-graphics/)** — *Engineering Graphics & Math Studio*: 1967 Drafting Plate interactive suite uniting six plates:
  * **[Plate I · Engineering Formulas & Break-Even Analysis](https://xallace.github.io/engineering-graphics/formulas-equations/)** (ISO 80000-2 quantity equation $v_c = \pi \cdot d \cdot n$ with unit tracking, torque equation $M = 9550 \cdot P / n$, linear functions & break-even $K_G = E$).
  * **[Plate II · Cartesian Diagrams & DIN 461 Scaling](https://xallace.github.io/engineering-graphics/cartesian-diagrams/)** (DIN 461 four-quadrant coordinate anatomy, fault-finding exercises, 1-2-5 scaling & log grids, progressive spring characteristic curves).
  * **[Plate III · Polar Coordinates, Roundness & Area Charts](https://xallace.github.io/engineering-graphics/polar-area-charts/)** (multi-curve steel strength scatter bands $R_m/R_e$, 360° polar coordinate grid, $2000:1$ roundness deviation check & central-angle alloy/production charts).
  * **[Plate IV · Basic Geometric Constructions: Segments, Perpendiculars & Angles](https://xallace.github.io/engineering-graphics/basic-constructions/)** (6 compass-and-straightedge constructions with step animation per DIN ISO 128: parallel line via rhombus, perpendicular bisector, dropping a perpendicular, erecting a perpendicular at $P$ via Thales circle, angle bisector & dividing a segment via intercept theorem).
  * **[Plate V · Tangents, Circular Arcs & Regular Polygons](https://xallace.github.io/engineering-graphics/tangents-polygons/)** (6 compass-and-straightedge constructions: tangent at circle point $P$, tangent from external $P$ via Thales, corner fillet $t = r/\tan(\alpha/2)$, two-circle blend $R_i, R_a$, Bion regular polygon approximation & circumscribed hexagon/dodecagon with DIN EN ISO 4014 hex head geometry).
  * **[Plate VI · Incircle, Circumcircle, Ellipses & Spirals](https://xallace.github.io/engineering-graphics/conics-spirals/)** (6 compass-and-straightedge constructions: incenter & incircle $r = A/s$, circumcircle $R = abc/4A$, circle center via chords, concentric-circle ellipse, parallelogram affine ellipse per DIN ISO 5456-3 & 4-center smooth $C^1$ spiral).

### ⚙️ Interactive Simulations & Software

* **[pla-100](https://xallace.github.io/pla-100.html)** — *PLA-100 v3*: Revised B-Rep modular precision linear axis (`21` BOM items / `174` solids, `4.61 kg`, `0.00 mm³` structural stroke-sweep clashes, piloted `Ø52` Left Fixed Bearing Plate + `88 mm` Left Sandwich Motor Carrier with `4× M5×80` tie-bolts, widened `66 mm` MGN12H rail track & `Y=27 mm` Datum B shoulder, 58-turn RH helical `SFU1204` ball screw, `7001-B`/`6001` bearings, live DIN 69051 / ISO 281 sizing & 2D ISO 128 drawing).
* **[drone-works](https://xallace.github.io/drone-works/)** — *JM35 Drone Works · Interactive Factory*: Three.js r160 factory for the JM35 FPV quad with 8 stations (frame cutting by laser or CNC router, PCB soldering, final assembly, quality gate with rework line, packing, palletizing, storage, shipping), factory tour, Pass/Fail override, pallet routing, and a part viewer for the JM35 CAD assembly (59 parts, 31 modules) with exploded view; illustrative cycle times; 13 model checks (`node drone-works/tests/verify.mjs`). Replaces the former Packstation digital twin (`packstation.html` now redirects here).
* **[kfz-dynamik](https://xallace.github.io/kfz-dynamik/)** — *KfzDyn*: Interactive vehicle dynamics models from Mitschke/Wallentowitz (*Dynamik der Kraftfahrzeuge*, 5th ed.) with 3D wheel forces, longitudinal performance, braking, quarter-car vibrations & single-track handling.
* **[solar-utc-clock](https://xallace.github.io/solar-utc-clock/)** — *Helios & Chronos*: Daylight left (100% at sunrise to 0% at sunset) and UTC day elapsed as percentage clocks, with NOAA solar calculations, a local-day timeline and a 30-second day replay.
* **[beam-calculator](https://xallace.github.io/beam-calculator/)** — *BeamLab*: Euler-Bernoulli simply supported beam calculator (`StructX 001`) with real-time SFD/BMD/deflection curves, Eurocode profiles & KaTeX step-by-step math.
* **[topology-dfm-lab](https://xallace.github.io/topology-dfm-lab/)** — *Topology Optimization & DfM Lab*: Live in-browser bilinear Q4 plane-stress SIMP optimizer (18 checks) comparing `Unconstrained`, `DfAM 45° Overhang`, `Single-Pull Cast`, `Split-Mold Cast`, and `Y-Symmetric Rib` constraints with CNC keep-out datum pads, a 2×2 Stiffness-Tax matrix, hybrid buy-to-fly material analysis, and ISO 128 SVG / AutoCAD R12 `.dxf` contour exports.
* **[web-cad-studio](https://xallace.github.io/web-cad-studio/)** — Parametric 3D CAD modeling studio (DIN ISO 841 Z-Up) for DIN 867 involute gears, EN 1092-1 weld-neck flanges, housings, DIN 332 shafts & DIN 933 bolts with section planes, 3D dimensions, exact signed-volume mass calculation & Binary/ASCII STL/OBJ import/export.
* **[cycloid-simulation](https://xallace.github.io/cycloid-simulation/)** — 1967 Book Plate 3D & 2D kinematics studio covering the Wankel 1:3 rotary engine, robotics cycloidal reducers (10:1 / 15:1) & roulette curves with 1-click AutoCAD DXF/SVG export.
* **[open-source-car-models](https://xallace.github.io/open-source-car-models/)** — *Open-Source Car Models · 3D Plate Atlas*: Interactive 3D plate atlas and scale/license comparator for 44 verified open-source automotive models across crash FEM (up to 3.24M elements), CFD datasets (up to 39 TB), vehicle dynamics, physical CAD/electronics, CAN/DBC ecosystems, and 34B open-weight driving AI with Guided Tour and ISO 128 print SVG export.
* **[interactive-3d-deck](https://xallace.github.io/interactive-3d-deck/)** — *StageDeck 3D · Interactive 3D Presentation Demonstrator*: Full-stage 16:9 presentation about modern technical presentations (white-label EV-800X concept, 57 Blender-exported GLB nodes, 11 slides / 33 beats, 19 automated checks) with narrative, Static-vs-Live contrasts, interactive on-slide slicers (MRI X-cut, X-Ray, 0–100 % explosion, 10:1 cell cutaway, drivetrain/steer/brake/airflow), live CanvasTexture displays, part-synced C1 Bézier callouts, 57-part raycast inspection, and runtime `.glb` hot-swap.
* **[cad-slide-gehaeuse](https://xallace.github.io/cad-slide-gehaeuse/)** — *01 Gehäuse · Interactive 3D CAD Presentation Slide*: Standalone zero-dependency 16:9 WebGL slide (`228 KB`) extracted directly from an Autodesk Inventor `.ipt` part (pneumatic rotary actuator housing, 113 B-Rep faces, 5,964 triangles, 2,481 CAD edges) with CAD-shaded/X-Ray/wireframe modes, live GPU `X/Y/Z` millimeter section cuts, Light/Dark Blueprint theme, and 8 3D-pinned interactive info panels with technical SVG schematics.
* **[city-qr](https://xallace.github.io/city-qr/)** — Procedural 3D metropolis that morphs seamlessly into a scannable Level-H QR code.
* **[pdf-toc-injector](https://github.com/xallace/pdf-toc-injector)** — Heuristic outline extraction & sub-second PDF bookmark injection engine (PyMuPDF).

---

## 🛠️ How to Deploy to GitHub Pages

1. **Create Repository:**
   * Go to GitHub $\rightarrow$ New Repository.
   * Repository name: **`xallace.github.io`** *(must match your username exactly)*.
   * Visibility: **Public**.

2. **Push Local Files:**
   ```bash
   cd xallace.github.io
   git init
   git remote add origin https://github.com/xallace/xallace.github.io.git
   git add .
   git commit -m "feat: initial launch of central engineering portfolio"
   git branch -M main
   git push -u origin main
   ```

3. **Automatic Deployment:**
   * GitHub Pages is automatically provisioned for repositories named `<username>.github.io` from the `main` branch.
   * Your site will be live at `https://xallace.github.io` within 1-2 minutes.
