// XALLACE PORTFOLIO CARDS DATA — edit directly or via G:\My Drive\agy\05_tools\portfolio\studio.cmd
// Overwrite assets/cards/<id>.svg directly, or point media.src to .png / .webp / .jpg
window.XALLACE_CARDS = /* XALLACE_CARDS_JSON_START */ {
  "version": 1,
  "categories": [
    {
      "id": "technical-design",
      "panelId": "technical-design-panel",
      "title": "Technical Design",
      "subtitle": "ISO GPS · Dimensions, datums & tolerances",
      "gridClass": "tech-folder-grid tab-deck"
    },
    {
      "id": "simulations",
      "panelId": "simulations-panel",
      "title": "Simulations",
      "subtitle": "Interactive models · CAD, statics & kinematics",
      "gridClass": "projects-grid tab-deck"
    },
    {
      "id": "more-projects",
      "panelId": "more-projects-panel",
      "title": "More Projects",
      "subtitle": "Visualisation · Presentations, tools & experiments",
      "gridClass": "projects-grid tab-deck"
    },
    {
      "id": "drone-propulsion",
      "panelId": "drone-propulsion-panel",
      "title": "Drone & Propulsion",
      "subtitle": "UAV rotors · BEMT aerodynamics, acoustics & STL",
      "gridClass": "projects-grid tab-deck"
    }
  ],
  "cards": [
    {
      "id": "td-01",
      "category": "technical-design",
      "featured": false,
      "serial": "TD-01 · ISO 1101 & 8015",
      "badge": "3D Lab · 14 Tolerances",
      "tabTitle": "GPS 3D Drone Lab",
      "title": "GPS Fundamentals · 3D Drone Inspection Lab",
      "description": "Inspect real features on the JM3.5 quadcopter. Compare two tolerances on the same bore or measure run-out on a rotating motor bell.",
      "kicker": "JM3.5 3D Metrology · Live Comparison · 14 Tolerances & ISO 8015",
      "notes": "Precision 3D inspection instrument built on the JM3.5 quadcopter (60 instances, 32 part definitions): explore all 14 DIN EN ISO 1101 geometrical tolerances through a calm grouped symbol rail, manipulate live deviations with coupled 3D tolerance zones and tabular readouts, run Live Comparison (Position vs. Perpendicularity & Circular vs. Total Run-out on the same geometry), establish A|B|C datums, check feature control frames, and inspect all 13 principles of DIN EN ISO 8015.",
      "tags": [
        "3D JM3.5 Lab",
        "DIN EN ISO 1101",
        "Live Comparison",
        "ISO 8015 & Ⓔ"
      ],
      "metrics": [
        "14 SYMBOLS",
        "LIVE COMPARE",
        "178 CHECKS"
      ],
      "links": [
        {
          "label": "Open 3D Lab",
          "href": "gps-grundlagen/",
          "primary": true,
          "external": false,
          "icon": "arrow"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/xallace.github.io/tree/main/gps-grundlagen",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/td-01.svg",
        "alt": "GPS Fundamentals · 3D Drone Inspection Lab preview",
        "fit": "contain"
      }
    },
    {
      "id": "td-02",
      "category": "technical-design",
      "featured": false,
      "serial": "TD-02 · DIN EN ISO 5459",
      "badge": "New · Interactive Lab",
      "tabTitle": "Datum reference frames",
      "title": "3-2-1 Datum Reference Frame Lab · ISO 5459",
      "description": "Build a datum system one contact at a time and see which degrees of freedom each reference constrains.",
      "kicker": "6-DOF Locking · |A|B|C| vs. |A|C|B| · Common Datum |A-B|",
      "notes": "Interactive inspection lab for DIN EN ISO 5459: orbitable 3D 3-2-1 fixture with animated free-DOF motion, exact SE(2) precedence solver proving why <code>|A|B|C|</code> and <code>|A|C|B|</code> flip Pass/Fail verdicts, Common Datum <code>|A-B|</code> vs. short-seat runout, cast Datum Targets, and an ISO 5459 §7.2.2 frame validator.",
      "tags": [
        "ISO 5459",
        "3D 6-DOF",
        "SE(2) Precedence"
      ],
      "metrics": [
        "6-DOF ENGINE",
        "ISO 5459",
        "14 TESTS"
      ],
      "links": [
        {
          "label": "Open Lab",
          "href": "https://xallace.github.io/iso5459-datum-lab/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/iso5459-datum-lab",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/td-02.svg",
        "alt": "3-2-1 Datum Reference Frame Lab · ISO 5459 preview",
        "fit": "contain"
      }
    },
    {
      "id": "td-03",
      "category": "technical-design",
      "featured": false,
      "serial": "TD-03 · ISO 14405-1 & 286",
      "badge": "New · Interactive Lab",
      "tabTitle": "Banana Shaft Lab",
      "title": "Banana Shaft Lab · ISO 14405-1 & ISO 286",
      "description": "Measure a bent shaft with different size operators and see why a passing diameter can still fail the envelope requirement.",
      "kicker": "Size Operators (LP, GG, GX, GN, GC) & Envelope Ⓔ",
      "notes": "Interactive metrology lab demonstrating why a <code>Ø20 H7/f7</code> clearance fit can pass two-point <code>LP</code> checks yet jam in assembly without the Envelope modifier <code>Ⓔ</code> — plus live 3-lobe constant-width orbiform solvers (<code>LP</code>, <code>GG</code>, <code>GN</code>, <code>GX</code>, <code>GC</code>) and official ISO 286-2 fit charts.",
      "tags": [
        "ISO 14405-1",
        "ISO 286-2",
        "3-Lobe Orbiform"
      ],
      "metrics": [
        "ISO 14405-1",
        "ISO 286-2",
        "15 TESTS"
      ],
      "links": [
        {
          "label": "Open Lab",
          "href": "https://xallace.github.io/iso14405-banana-shaft/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/iso14405-banana-shaft",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/td-03.svg",
        "alt": "Banana Shaft Lab · ISO 14405-1 & ISO 286 preview",
        "fit": "contain"
      }
    },
    {
      "id": "td-04",
      "category": "technical-design",
      "featured": false,
      "serial": "TD-04 · DIN EN ISO 22081",
      "badge": "New · Interactive Lab",
      "tabTitle": "General profile",
      "title": "General Profile Lab · ISO 22081 vs. ISO 2768-2",
      "description": "Compare general profile tolerances and legacy drawing notes, then build the corresponding title-block indication.",
      "kicker": "Surface Profile ⌓ · UZ Offset · 2768-2 Audit & Title-Block Builder",
      "notes": "Interactive lab for ISO 22081: 14× exaggerated general surface profile (<code>⌓</code>) zone with unilateral/unequal <code>UZ</code> offset, datum-locked zone vs. rigid best fit, a 5-feature audit of where <code>ISO 2768</code> leaves the free-form shoulder and the step distance without a clear requirement, and an ISO 22081 title-block checklist.",
      "tags": [
        "ISO 22081",
        "Profile ⌓ & UZ",
        "2768-2 Migration"
      ],
      "metrics": [
        "ISO 22081",
        "⌓ & UZ",
        "14 TESTS"
      ],
      "links": [
        {
          "label": "Open Lab",
          "href": "https://xallace.github.io/iso22081-profile-lab/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/iso22081-profile-lab",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/td-04.svg",
        "alt": "General Profile Lab · ISO 22081 vs. ISO 2768-2 preview",
        "fit": "contain"
      }
    },
    {
      "id": "td-05",
      "category": "technical-design",
      "featured": false,
      "serial": "TD-05 · DIN EN ISO 2692",
      "badge": "New · Interactive Lab",
      "tabTitle": "Material requirements",
      "title": "MMR / LMR Bonus Tolerance Lab · ISO 2692",
      "description": "Adjust the actual feature size and see its effect on the virtual boundary, positional allowance and minimum wall.",
      "kicker": "Virtual Condition MMVS · +57% Ø vs. ± · LMR Min Wall",
      "notes": "Interactive lab for DIN EN ISO 2692: draggable clearance-hole & pin <code>MMVS</code> functional gauge proving how <code>Ⓜ</code> rescues valid parts from scrap, Zero-at-MMC (<code>Ø0 Ⓜ</code>) & Reciprocity (<code>Ⓜ Ⓡ</code>), exact <code>+57.08%</code> cylindrical <code>Ø</code> vs. <code>±</code> batch scatter, and Least Material Requirement (<code>Ⓛ</code>) minimum wall protection.",
      "tags": [
        "ISO 2692",
        "MMVS Gauge",
        "+57% Ø Zone"
      ],
      "metrics": [
        "ISO 2692",
        "MMVS / LMVS",
        "14 TESTS"
      ],
      "links": [
        {
          "label": "Open Lab",
          "href": "https://xallace.github.io/iso2692-mmr-lab/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/iso2692-mmr-lab",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/td-05.svg",
        "alt": "MMR / LMR Bonus Tolerance Lab · ISO 2692 preview",
        "fit": "contain"
      }
    },
    {
      "id": "td-06",
      "category": "technical-design",
      "featured": false,
      "serial": "TD-06 · ISO 1101:2017",
      "badge": "New · 3D Inspection Lab",
      "tabTitle": "Straightness Lab",
      "title": "Straightness Lab · ISO 1101 Plane Indicators",
      "description": "Move the intersection and orientation planes to see exactly which line is measured and how its deviation is calculated.",
      "kicker": "Intersection & Orientation Planes · Chebyshev MZS",
      "notes": "3D & 2D inspection lab demonstrating ISO 1101 Intersection Plane Indicators (<code>⟨[ // | A ]</code>, <code>⟨[ ⊥ | A ]</code>) and Orientation Plane Indicators (<code>⟨[ ⊥ | A ]⟩</code>, <code>⟨[ // | B ]⟩</code>) with exact Chebyshev minimum-zone solvers, animated probes, and the Ruled Twist Paradox.",
      "tags": [
        "Three.js 3D",
        "DIN EN ISO 1101",
        "Chebyshev MZS",
        "Plane Indicators"
      ],
      "metrics": [
        "3D ENGINE",
        "CHEBYSHEV MZS",
        "STANDARDS"
      ],
      "links": [
        {
          "label": "Open 3D Lab",
          "href": "https://xallace.github.io/iso1101-straightness/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/iso1101-straightness",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/td-06.svg",
        "alt": "Straightness Lab · ISO 1101 Plane Indicators preview",
        "fit": "contain"
      }
    },
    {
      "id": "td-07",
      "category": "technical-design",
      "featured": false,
      "serial": "TD-07 · ISO 16792 · STEP AP242",
      "badge": "New · 3D MBD Studio",
      "tabTitle": "MBD & semantic PMI",
      "title": "MBD & Semantic 3D PMI Studio · ISO 16792",
      "description": "Select a model face or an annotation to inspect their relationship. Compare semantic product information with a purely graphical callout.",
      "kicker": "3D Annotation Planes · B-Rep Associativity · STEP AP242 & Codes 1–5",
      "notes": "Interactive 3D Model-Based Definition workbench for <code>FLG-42</code> (12 raycastable B-Rep face groups): 5 saved views (<code>§5.6</code>), live GPU <code>Section A–A</code>, 3D annotation planes (<code>§7.3.4</code>), bidirectional face/PMI queries (<code>§7.3.8</code>), <code>ISO 22081</code> vs. <code>ISO 2768-mK</code> orphan-face coverage audit, live <code>Ø42 H7</code> / <code>4× Ø6.6 H13</code> <code>MMVS</code> bonus slider, semantic vs. graphical <code>STEP AP242</code> entity inspector, and <code>Annex A</code> Codes <code>1–5</code>.",
      "tags": [
        "ISO 16792",
        "STEP AP242",
        "Three.js 3D PMI",
        "ISO 22081 Audit"
      ],
      "metrics": [
        "12 B-REP FACES",
        "STEP AP242",
        "20 TESTS"
      ],
      "links": [
        {
          "label": "Open 3D Studio",
          "href": "https://xallace.github.io/iso16792-mbd-lab/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/iso16792-mbd-lab",
          "primary": false,
          "external": true,
          "icon": "none"
        },
        {
          "label": "Applied: PLA-100 assembly",
          "href": "https://xallace.github.io/pla100-mbd-studio/",
          "primary": false,
          "external": true,
          "icon": "none",
          "title": "The same method applied to a real assembly: PLA-100 v3, 174 solids, 1,887 STEP faces"
        }
      ],
      "media": {
        "src": "assets/cards/td-07.svg",
        "alt": "MBD & Semantic 3D PMI Studio · ISO 16792 preview",
        "fit": "contain"
      }
    },
    {
      "id": "td-08",
      "category": "technical-design",
      "featured": false,
      "serial": "TD-08 · ISO 286 · RSS & MONTE CARLO",
      "badge": "New · 10k Monte Carlo",
      "tabTitle": "Tolerance stack-up",
      "title": "Statistical Tolerance Stack-Up & Cpk Lab",
      "description": "Explore how individual dimensions combine. Compare worst-case limits, root sum of squares and a Monte Carlo simulation.",
      "kicker": "Worst-Case vs. RSS & 10,000× Monte Carlo · ISO 286 Fits · Ⓜ Bonus",
      "notes": "Signed 1D vector-loop & cross-section lab comparing Arithmetic Worst-Case, RSS, Bender <code>1.5×</code>, and deterministic 10,000-trial Monte Carlo (<code>Mulberry32</code>) with Pareto <code>% σ²</code> drivers, verified <code>DIN EN ISO 286-2</code> fits (<code>Roloff/Matek</code> Ch. 2 benchmarks: <code>40g8</code>, <code>140H7/k6</code>, Ex. 2.3), <code>ISO 2692 Ⓜ</code> fastener bonus yield rescue, and Lagrange minimum-cost allocation.",
      "tags": [
        "ISO 286-2",
        "10k Monte Carlo",
        "ISO 2692 Ⓜ",
        "Lagrange Cost"
      ],
      "metrics": [
        "10K MONTE CARLO",
        "ISO 286-2",
        "21 TESTS"
      ],
      "links": [
        {
          "label": "Open Lab",
          "href": "https://xallace.github.io/tolerance-stack-lab/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/tolerance-stack-lab",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/td-08.svg",
        "alt": "Statistical Tolerance Stack-Up & Cpk Lab preview",
        "fit": "contain"
      }
    },
    {
      "id": "cad-01",
      "category": "simulations",
      "featured": true,
      "serial": "CAD-01 · 21 BOM · 174 SOLIDS",
      "badge": "v3 · Piloted Sandwich",
      "tabTitle": "PLA-100 linear axis",
      "title": "PLA-100 v3 · Modular Precision Linear Axis",
      "description": "Inspect the modular linear axis, step through assembly, measure its components or download the complete STEP model.",
      "kicker": "Ø52 Piloted Sandwich Carrier · 66 mm MGN12H Track & DIN Sizing",
      "notes": "Revised v3 B-Rep assembly (21 BOM items, 174 solids, 4.61 kg computed mass): widened 66 mm MGN12H guide track (Datum B shoulder at Y=27 mm), redesigned 88 mm Left Sandwich Motor Carrier piloted onto the Left Fixed Bearing Plate via a Ø52 spigot and clamped with 4× M5×80 tie-bolts, 58-turn RH helical SFU1204 ball screw, 7001-B duplex & 6001 bearings, reinforced Y=52 mm M8 limit brackets & extended DC01 flag, coaxial 8-step assembly sequence, sections A-A / B-B / C-C, 3D ruler, synchronized 2D ISO 128 sheet, and live DIN 69051 / ISO 281 sizing.",
      "tags": [
        "0.00 mm³ Sweep",
        "Ø52 Sandwich Carrier",
        "66 mm MGN12H Track",
        "DIN 69051 / ISO 281",
        "STEP AP214"
      ],
      "metrics": [
        "21 BOM · 174",
        "Ø52 SANDWICH",
        "DIN SIZING"
      ],
      "links": [
        {
          "label": "Open 3D Inspector",
          "href": "pla-100.html",
          "primary": true,
          "external": false,
          "icon": "external"
        },
        {
          "label": "STEP (4.0 MB)",
          "href": "models/PLA-100-00-00_Gesamtbaugruppe.step",
          "primary": false,
          "external": false,
          "icon": "download",
          "download": "PLA-100_v3_Modular_Linear_Axis.step"
        },
        {
          "label": "Product Definition (MBD)",
          "href": "https://xallace.github.io/pla100-mbd-studio/",
          "primary": false,
          "external": true,
          "icon": "external",
          "title": "Semantic PMI linked to the STEP faces, coverage audit and review exports"
        }
      ],
      "media": {
        "src": "assets/cards/cad-01.svg",
        "alt": "PLA-100 v3 · Modular Precision Linear Axis preview",
        "fit": "contain"
      }
    },
    {
      "id": "sim-01",
      "category": "simulations",
      "featured": false,
      "serial": "SIM-01 · THREE.JS",
      "badge": "Factory Sim",
      "tabTitle": "JM35 Drone Works",
      "title": "JM35 Drone Works · Interactive Factory",
      "description": "Follow a quadcopter through cutting, soldering, assembly and quality control to the packing station.",
      "kicker": "Cutting, Soldering, Assembly, QC Gate, Packing & Palletizing",
      "notes": "Interactive 3D factory for the JM35 FPV quad: frame cutting (laser or CNC router), PCB soldering, final assembly, a quality gate with rework line, packing, palletizing in four-box pallets, storage and shipping. Follow one unit on the factory tour, override the next test, set the pallet route, or open the JM35 CAD assembly (59 parts) with an exploded view. Layout and cycle times are illustrative.",
      "tags": [
        "Three.js r160",
        "8 Stations",
        "QC Gate & Rework",
        "CAD Part Viewer"
      ],
      "metrics": [
        "8 STATIONS",
        "QC GATE",
        "CAD VIEWER"
      ],
      "links": [
        {
          "label": "Open Factory",
          "href": "drone-works/",
          "primary": true,
          "external": false,
          "icon": "external"
        }
      ],
      "media": {
        "src": "assets/cards/sim-01.svg",
        "alt": "JM35 Drone Works · Interactive Factory preview",
        "fit": "contain"
      }
    },
    {
      "id": "sim-02",
      "category": "simulations",
      "featured": false,
      "serial": "SIM-02 · STATICS",
      "badge": "Beam Lab · StructX 001",
      "tabTitle": "BeamLab",
      "title": "BeamLab · Simply Supported Beam with UDL",
      "description": "Change a distributed load and compare shear force, bending moment and stress along a simply supported beam.",
      "kicker": "Beam Statics · SFD, BMD, Cut-Section & Fiber Stress",
      "notes": "Interactive adaptation of <i>StructX Beam Formulas 001</i>: synchronized FBD, shear <i>V</i>(<i>x</i>), bending moment <i>M</i>(<i>x</i>), and elastic deflection δ(<i>x</i>) plates paired with a live Method-of-Sections free-body cut, cross-section fiber stress profile, 7-stop guided tour, and step-by-step KaTeX math.",
      "tags": [
        "Method-of-Sections Cut",
        "7-Stop Guided Tour",
        "Eurocode & AISC"
      ],
      "metrics": [
        "PROFILES",
        "V(X) / M(X)",
        "EUROCODE"
      ],
      "links": [
        {
          "label": "Open Calculator",
          "href": "beam-calculator/",
          "primary": true,
          "external": false,
          "icon": "external"
        },
        {
          "label": "StructX Reference",
          "href": "https://structx.com/Beam_Formulas_001.html",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/sim-02.svg",
        "alt": "BeamLab · Simply Supported Beam with UDL preview",
        "fit": "contain"
      }
    },
    {
      "id": "sim-03",
      "category": "simulations",
      "featured": false,
      "serial": "SIM-03 · 10 MODULES · 164 CHECKS",
      "badge": "Unified · 3D + 2D · Live",
      "tabTitle": "Vehicle dynamics",
      "title": "Vehicle Dynamics Labs · Unified Suite",
      "description": "Explore the individual vehicle models or combine them in the integrated workbench to study full-system behaviour.",
      "kicker": "5 Focused Chapter Labs + 5-Module Full-System Workbench · Three.js 3D Wheel",
      "notes": "Unified vehicle-dynamics suite built from Mitschke/Wallentowitz, <i>Dynamik der Kraftfahrzeuge</i> (5th ed.), combining five focused chapter labs (rolling resistance, combined slip, circuit-failure braking, quarter-car over bumps, clothoid path following in crosswind — 107 checks) with the five-module full-system workbench (interactive 3D tire & HSRI model, driving performance & gear maps, braking & stopping distance, stochastic road PSD / K-values, single-track handling — 57 checks). All 164 checks run in Node with the 29 textbook deviations documented openly.",
      "tags": [
        "Mitschke/Wallentowitz",
        "10 Modules",
        "164 Book Checks",
        "Three.js & Canvas 2D"
      ],
      "metrics": [
        "10 MODULES",
        "164 CHECKS",
        "3D + 2D"
      ],
      "links": [
        {
          "label": "Open Unified Hub",
          "href": "vehicle-dynamics-labs/",
          "primary": true,
          "external": false,
          "icon": "external"
        },
        {
          "label": "3D Workbench",
          "href": "vehicle-dynamics-labs/workbench/",
          "primary": false,
          "external": false,
          "icon": "none"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/xallace.github.io/tree/main/vehicle-dynamics-labs",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/sim-03.svg",
        "alt": "Vehicle Dynamics Labs · Unified Suite preview",
        "fit": "contain"
      }
    },
    {
      "id": "sim-04",
      "category": "simulations",
      "featured": false,
      "serial": "SIM-04 · SIMP FEA · DFAM & CASTING",
      "badge": "New · Live Q4 Solver",
      "tabTitle": "Topology optimization",
      "title": "Topology Optimization & DfM Lab · SIMP FEA",
      "description": "See how material redistributes under load and how additive manufacturing and casting constraints affect the shape.",
      "kicker": "Bilinear Q4 Plane-Stress · DfAM 45° Overhang & Mold-Pull Constraints",
      "notes": "Live in-browser 2D bilinear Q4 plane-stress SIMP topology optimizer (warm-started Jacobi-PCG) comparing <code>Unconstrained</code>, <code>DfAM 45° Overhang</code>, <code>Single-Pull Cast (+Y)</code>, <code>Split-Mold Cast</code>, and <code>Y-Symmetric Rib</code> constraints with CNC datum keep-out zones, a 2×2 Stiffness-Tax matrix, hybrid buy-to-fly material analysis, and marching-squares <code>ρ = 0.5</code> ISO 128 SVG & AutoCAD R12 <code>.dxf</code> exports.",
      "tags": [
        "SIMP Q4 FEA",
        "DfAM 45° Overhang",
        "Die-Cast Pull",
        "DXF / SVG Export"
      ],
      "metrics": [
        "Q4 SIMP FEA",
        "5 DFM MODES",
        "18 TESTS"
      ],
      "links": [
        {
          "label": "Open Optimizer",
          "href": "https://xallace.github.io/topology-dfm-lab/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/topology-dfm-lab",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/sim-04.svg",
        "alt": "Topology Optimization & DfM Lab · SIMP FEA preview",
        "fit": "contain"
      }
    },
    {
      "id": "sim-05",
      "category": "simulations",
      "featured": false,
      "serial": "SIM-05 · 3D + 2D · 65 CHECKS",
      "badge": "New · WebGL 3D · Live",
      "tabTitle": "Mechanism Labs",
      "title": "Mechanism Labs · Tunnels, Clutches & Bearings",
      "description": "Use interactive cutaways and exploded views to explore wind tunnels, clutches and bearings alongside their technical sections.",
      "kicker": "Interactive 3D Cutaway & Explode · 2D ISO-128 Sections · Tested Models",
      "notes": "Three interactive engineering labs fusing orbitable 3D models (default view with live Cutaway, Explode and seamless 2D Section switching) with tested textbook models: a <b>Wind Tunnel Lab</b> (3D open/closed-return circuits, 3-component balance & trial notebook, Re–Ma similarity, quasi-1D nozzle), a <b>Clutch Lab</b> (9 WebGL 3D couplings, uniform-wear/pressure torque, slip heat, centrifugal & shear-pin limits), and a <b>Bearing Lab</b> (9 WebGL 3D rolling bearings, epicyclic kinematics & defect frequencies, <i>L</i><sub>10</sub> life, point vs. line Hertzian contact).",
      "tags": [
        "Wind Tunnel",
        "Clutches",
        "Rolling Bearings",
        "WebGL 3D & 2D"
      ],
      "metrics": [
        "3D + 2D",
        "65 CHECKS",
        "CUTAWAY / EXPLODE"
      ],
      "links": [
        {
          "label": "Open Labs",
          "href": "mechanism-labs/",
          "primary": true,
          "external": false,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/xallace.github.io/tree/main/mechanism-labs",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/sim-05.svg",
        "alt": "Mechanism Labs · Tunnels, Clutches & Bearings preview",
        "fit": "contain"
      }
    },
    {
      "id": "sim-06",
      "category": "simulations",
      "featured": false,
      "serial": "SIM-06 · ISO 4130 · 13 CHECKS",
      "badge": "New · Desert EV Study · Live",
      "tabTitle": "Suspension kinematics",
      "title": "Suspension Kinematics Lab · Desert Rally EV",
      "description": "Trace how a rally vehicle’s suspension moves. Compare linkage geometries and inspect changes in wheel orientation.",
      "kicker": "Clean-Room SLA, MacPherson & Live Axle / Watts Solver · ISO 4130 Fusion Bridge",
      "notes": "First-principles planar suspension kinematics studio uniting <b>Double Wishbone (SLA)</b>, <b>MacPherson Strut</b>, and <b>Live Axle + Watts Linkage</b> solvers around a purpose-driven <b>100 kWh Desert Rally EV conversion</b> (32 + 48 + 20 kWh three-bay battery layout, single rear motor, 285/70R17 tires, 2,921 mm wheelbase). Includes live RC/IC/camber/KPI/scrub/bump-steer geometry, rear coilover stroke & CV plunge envelopes, Pack-03 relocation CG & roll-moment-arm analysis, and ISO 4130 Autodesk Fusion hardpoint CSV/JSON export.",
      "tags": [
        "Double Wishbone SLA",
        "Watts & Coilovers",
        "100 kWh EV Balance",
        "Fusion CSV / JSON"
      ],
      "metrics": [
        "3 TOPOLOGIES",
        "13 CHECKS",
        "FUSION ISO-4130"
      ],
      "links": [
        {
          "label": "Open Studio",
          "href": "suspension-kinematics-lab/",
          "primary": true,
          "external": false,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/xallace.github.io/tree/main/suspension-kinematics-lab",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/sim-06.svg",
        "alt": "Suspension Kinematics Lab · Desert Rally EV preview",
        "fit": "contain"
      }
    },
    {
      "id": "sim-07",
      "category": "simulations",
      "featured": false,
      "serial": "SIM-07 · RUST · WASM · 11 MODULES",
      "badge": "New · 258 KB WASM · Live",
      "tabTitle": "Strength of materials",
      "title": "Strength of Materials Lab · Rust/WASM",
      "description": "Compute stress states, notch concentration, plasticity and fatigue limits in real time with a zero-import WebAssembly core.",
      "kicker": "11 Solid Mechanics & Fatigue Modules · 13-Op Rust/WASM · ISO 128 SVG",
      "notes": "Clean-room solid mechanics and high-cycle fatigue workbench powered by a 258 KB zero-import Rust/WebAssembly engine (<code>fest_wasm.wasm</code>, 13 operations, 19 Rust tests + 22 JS checks): <b>Strain rosettes</b> (45°/60°), <b>Mohr’s circle</b> with rotated element, <b>Hooke’s law</b>, combined <b>shaft loads</b>, <b>Ramberg–Osgood & Ludwik</b> flow curves, <b>Rankine / Tresca / von Mises</b> yield loci, analytical <b>Neuber</b> hyperbolic <code>K_t(r/t)</code> notch curves, <b>Neuber & Dixon–Strannigan</b> plasticity, configurable <b>static proof</b>, <b>Basquin S–N</b> curves, and <b>Haigh</b> mean-stress envelopes (Piecewise, Goodman, Gerber, Soderberg) with 10 nominal alloys, custom-material mode, and B&W ISO 128 SVG export.",
      "tags": [
        "Rust / WebAssembly",
        "Mohr & Yield Loci",
        "Neuber Kt & Plasticity",
        "S–N & Haigh Fatigue"
      ],
      "metrics": [
        "11 MODULES",
        "258 KB WASM",
        "41 TESTS"
      ],
      "links": [
        {
          "label": "Open Lab",
          "href": "https://xallace.github.io/fest-wasm/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/fest-wasm",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/sim-07.webp",
        "alt": "Strength of Materials Lab · Rust/WASM preview",
        "fit": "contain"
      }
    },
    {
      "id": "cad-02",
      "category": "simulations",
      "featured": false,
      "serial": "CAD-02 · DIN ISO 841 Z-UP",
      "badge": "Updated · Live Demo",
      "tabTitle": "Web-CAD Studio",
      "title": "Web-CAD Studio",
      "description": "Build and section parametric models in the browser. Import or export geometry in STL and OBJ formats.",
      "kicker": "Parametric Z-Up 3D CAD, Sectioning & STL/OBJ I/O",
      "notes": "Parametric 3D CAD studio (DIN ISO 841 Z-Up) for real-time modeling of DIN 867 involute spur gears (with broached DIN 6885 keyways), EN 1092-1 tapered weld-neck flanges, housings, DIN 332 stepped shafts, and DIN 933 bolts—with live mesh & edge section planes, 3D X/Y/Z dimensions, exact signed-volume mass metrics, and Binary/ASCII STL & OBJ import/export.",
      "tags": [
        "Three.js Z-Up",
        "DIN 867 / EN 1092-1",
        "3D Dimensions",
        "STL / OBJ I/O"
      ],
      "metrics": [
        "PARAMETRIC",
        "MASS / DIMS",
        "STL / OBJ I/O"
      ],
      "links": [
        {
          "label": "Open Live CAD",
          "href": "https://xallace.github.io/web-cad-studio/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/web-cad-studio",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/cad-02.svg",
        "alt": "Web-CAD Studio preview",
        "fit": "contain"
      }
    },
    {
      "id": "app-01",
      "category": "more-projects",
      "featured": false,
      "serial": "APP-01 · 3D PRESENTATION DECK",
      "badge": "New · 14 Features · Live",
      "tabTitle": "StageDeck 3D",
      "title": "StageDeck 3D · Interactive 3D Presentation Demonstrator",
      "description": "Explore a presentation in which the 3D scene itself carries the story, with interactive views and section controls.",
      "kicker": "Full-Stage Presentation About Modern Presentations · On-Slide Slicers & 57 GLB Nodes",
      "notes": "Full-stage 16:9 presentation <em>about</em> modern technical presentations beyond static PDFs and pre-rendered video: narrative, Static-vs-Live contrasts, KPIs, interactive on-slide slicers, and the 14-capability blueprint all live directly inside the slide stage across 11 slides and 33 beats (white-label EV-800X concept, 57 Blender-exported <code>.glb</code> sub-assemblies) — from datasheet-to-WebGL reveal, GPU MRI X-cuts & X-Ray, 0–100 % explosions, and 10:1 cell cutaways to coupled EESM + ASM drivetrain/brake physics, live <code>CanvasTexture</code> cockpit displays, part-synced C1 Bézier callouts, 57-part raycast inspection, and runtime <code>.glb</code> hot-swap.",
      "tags": [
        "Three.js WebGL",
        "On-Slide Slicers",
        "57 GLB Nodes",
        ".GLB Hot-Swap"
      ],
      "metrics": [
        "14 FEATURES",
        "57 GLB NODES",
        "19 TESTS"
      ],
      "links": [
        {
          "label": "Open 3D Deck",
          "href": "https://xallace.github.io/interactive-3d-deck/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/interactive-3d-deck",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/app-01.svg",
        "alt": "StageDeck 3D · Interactive 3D Presentation Demonstrator preview",
        "fit": "contain"
      }
    },
    {
      "id": "app-01b",
      "category": "more-projects",
      "featured": false,
      "serial": "APP-01B · CAD PART SLIDE",
      "badge": "New · .IPT → WebGL · Live",
      "tabTitle": "Gehäuse · CAD slide",
      "title": "01 Gehäuse · Interactive 3D CAD Presentation Slide",
      "description": "Inspect an Inventor housing in an interactive presentation and open the information attached to individual features.",
      "kicker": "Direct Autodesk Inventor .IPT → Standalone WebGL Slide · 8 Interactive Info Panels",
      "notes": "Single-file 16:9 interactive engineering presentation slide (228 KB, zero external dependencies) extracted directly from a native Autodesk Inventor part (<code>01 Gehäuse.ipt</code> — pneumatic rotary actuator housing, 113 B-Rep faces, 5,964 triangles, 2,481 CAD feature edges). Features real-time orbit/zoom, CAD-shaded, X-Ray & wireframe modes, live GPU <code>X/Y/Z</code> millimeter section cuts with hatched cutaway walls, Light/Dark Blueprint toggle, and 8 3D-pinned interactive info panels with custom SVG schematics for the <code>Ø68/Ø73×3.4</code> O-ring cylinder seats, <code>Ø55</code> 6006 bearing bore, <code>Ø86</code> gear chamber (<code>a = 50 mm</code>), and <code>6× M5</code> / <code>4× M6</code> bolt patterns.",
      "tags": [
        "Inventor .IPT B-Rep",
        "Zero-Dep WebGL",
        "Live X/Y/Z Section",
        "8 Info Panels"
      ],
      "metrics": [
        "113 FACES",
        "8 INFO PANELS",
        "228 KB OFFLINE"
      ],
      "links": [
        {
          "label": "Open CAD Slide",
          "href": "cad-slide-gehaeuse/",
          "primary": true,
          "external": false,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/xallace.github.io/tree/main/cad-slide-gehaeuse",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/app-01b.svg",
        "alt": "01 Gehäuse · Interactive 3D CAD Presentation Slide preview",
        "fit": "contain"
      }
    },
    {
      "id": "app-02",
      "category": "more-projects",
      "featured": false,
      "serial": "APP-02 · AUTOMOTIVE ATLAS",
      "badge": "New · 6 3D Plates · Live",
      "tabTitle": "Open-source car models",
      "title": "Open-Source Car Models · 3D Plate Atlas",
      "description": "Browse a visual atlas of vehicle models and datasets for CAD, crash simulation, aerodynamics and vehicle networks.",
      "kicker": "Crash FEM, CFD Datasets, Vehicle CAD, CAN/DBC & Open AD AI",
      "notes": "Interactive 3D plate atlas and engineering comparator spanning 6 automotive plates: NHTSA/CCSA crash FEMs (up to 3.24M elements), DrivAerML & DrivAerNet++ CFD datasets (up to 39 TB), Chrono/CARLA/AWSIM vehicle dynamics, Vhélio/Tabby EVO/foxBMS 2 open hardware, openpilot/OVMS production CAN ecosystems, and NVIDIA Alpamayo 2 Super (34B) & Autoware 2.0—with Guided Tour, Scale & License Lab, and ISO 128 print SVG export.",
      "tags": [
        "Three.js 3D",
        "44 Verified Models",
        "FEM / CFD / CAD",
        "SVG Export"
      ],
      "metrics": [
        "6 3D PLATES",
        "44 MODELS",
        "10 TESTS"
      ],
      "links": [
        {
          "label": "Open Live Atlas",
          "href": "https://xallace.github.io/open-source-car-models/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/open-source-car-models",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/app-02.svg",
        "alt": "Open-Source Car Models · 3D Plate Atlas preview",
        "fit": "contain"
      }
    },
    {
      "id": "app-03",
      "category": "more-projects",
      "featured": false,
      "serial": "APP-03 · KINEMATICS",
      "badge": "3D WebGL · 2D Blueprint · Live",
      "tabTitle": "Cycloid & planetary gears",
      "title": "Cycloid & Planetary Kinematics Lab",
      "description": "Follow the geometry of a cycloidal drive, explore its motion and export the resulting geometry for CAD.",
      "kicker": "Epitrochoids, Cycloidal Reducers & CAD Export",
      "notes": "3D & 2D kinematics laboratory covering Wankel rotary epitrochoids, robotics cycloidal reducers (10:1 / 15:1), and roulette curves with guided tour, synchronized Pan/Zoom blueprint plots, and 1-click CAD export (AutoCAD AC1009 DXF & SVG).",
      "tags": [
        "Three.js 3D",
        "Wankel Kinematics",
        "Cycloidal Reducers",
        "CAD DXF / SVG"
      ],
      "metrics": [
        "3D EPITROCHOID",
        "DXF / SVG",
        "GUIDED TOUR"
      ],
      "links": [
        {
          "label": "Open Live Lab",
          "href": "https://xallace.github.io/cycloid-simulation/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/cycloid-simulation",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/app-03.svg",
        "alt": "Cycloid & Planetary Kinematics Lab preview",
        "fit": "contain"
      }
    },
    {
      "id": "app-04",
      "category": "more-projects",
      "featured": false,
      "serial": "APP-04 · EPHEMERIS",
      "badge": "New · Astronomy · Live",
      "tabTitle": "Helios & Chronos",
      "title": "Helios & Chronos · Solar & UTC Percentage Clocks",
      "description": "Compare the remaining local daylight with the elapsed UTC day. Move through the day to see how the two clocks diverge.",
      "kicker": "NOAA Astronomical Daylight & Decimal Time",
      "notes": "Dual percentage clock for the local day: <strong>Helios</strong> shows the daylight left, from 100% at sunrise to 0% at sunset, using the NOAA solar approximation and the equation of time; after sunset the arc tracks the night until the next sunrise. <strong>Chronos</strong> shows how much of the UTC day has elapsed (0–100%, 864 s per percent). Includes a local-day timeline with sunrise, solar noon and sunset, a 30-second day replay, calendar preview, one to four decimals, and city presets or GPS.",
      "tags": [
        "Astronomy",
        "NOAA Ephemeris",
        "UTC Decimal Time",
        "Day Replay"
      ],
      "metrics": [
        "NOAA SOLAR",
        "DAY REPLAY",
        "GPS PRESETS"
      ],
      "links": [
        {
          "label": "Open Clock",
          "href": "https://xallace.github.io/solar-utc-clock/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/solar-utc-clock",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/app-04.svg",
        "alt": "Helios & Chronos · Solar & UTC Percentage Clocks preview",
        "fit": "contain"
      }
    },
    {
      "id": "app-05",
      "category": "more-projects",
      "featured": false,
      "serial": "APP-05 · LEVEL-H QR",
      "badge": "New · 3D QR Morph",
      "tabTitle": "City QR",
      "title": "City QR · Procedural 3D Metropolis & QR Generator",
      "description": "Watch an animated skyline resolve into a QR code, then generate a code of your own.",
      "kicker": "Animated Skyline Morphing to Error-Corrected Code",
      "notes": "Inspired by <i>Bubbbly Bloom</i>: a procedural 3D skyline with glowing windows and moving traffic morphs seamlessly on click into a scannable QR code (Level-H error correction, 5 architectural styles & 6 lighting palettes).",
      "tags": [
        "Three.js WebGL",
        "Procedural 3D City",
        "QR Code (Level H)",
        "Web Audio API"
      ],
      "metrics": [
        "5 STYLES",
        "QR LEVEL-H",
        "WEB AUDIO"
      ],
      "links": [
        {
          "label": "Open City QR",
          "href": "city-qr/",
          "primary": true,
          "external": false,
          "icon": "external"
        },
        {
          "label": "Bubbbly Bloom Inspiration",
          "href": "https://www.bubbbly.com/bloom",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/app-05.svg",
        "alt": "City QR · Procedural 3D Metropolis & QR Generator preview",
        "fit": "contain"
      }
    },
    {
      "id": "app-06",
      "category": "more-projects",
      "featured": false,
      "serial": "APP-06 · WEBGL 2 · 5 ROOMS",
      "badge": "New · Precision Lab · Live",
      "tabTitle": "Fremdkörper",
      "title": "Fremdkörper · Five-Room WebGL Scale & Reverse-Engineering Suite",
      "description": "Measure unidentified hardware with human instruments across five rooms—from a 211 mm hand tool to a computing shell 40.7 light-years away.",
      "kicker": "True-Scale Powers-of-Seven Zoom · 4D Rigid Slicer · TRAPPIST-1 Gear Train · Gyroid Hull · 11M-Bit Stream",
      "notes": "Full-screen WebGL 2 Precision Lab exhibit built around five interactive measuring rooms: <b>Scale</b> (continuous true-scale zoom from a <code>211 mm</code> hydrogen-line tool to a <code>1,217 km</code> spire, real evening sky ephemeris for 15 cities, 32,086 towns, Voyager 1, and TRAPPIST-1), <b>Tool</b> (rigid 4D solid rotated with <code>det = 1</code> across 7 cross-section finds with watertight binary <code>.stl</code> export), <b>Machine</b> (7 non-axle titanium-oxide gears — <code>28, 45, 75, 113, 171, 229, 348</code> teeth — whose ratios match all 7 TRAPPIST-1 orbital periods within <code>0.2%</code>), <b>Craft</b> (15-level nested gyroid hull section down to <code>5 nm</code> with dual-labyrinth flood test and A4 45°-hatched <code>.svg</code> drawing export), and <b>Software</b> (<code>11,084,509 = 233 × 421 × 113</code> prime-factored bit stream folded via live autocorrelation into a <code>1.78 m</code> scan).",
      "tags": [
        "WebGL 2 Shaders",
        "Precision Lab",
        "4D STL & A4 SVG",
        "TRAPPIST-1 & Gyroid"
      ],
      "metrics": [
        "5 ROOMS",
        "TRUE SCALE",
        "STL / SVG EXPORT"
      ],
      "links": [
        {
          "label": "Open Exhibit",
          "href": "fremdkoerper/",
          "primary": true,
          "external": false,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/xallace.github.io/tree/main/fremdkoerper",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/app-06.svg",
        "alt": "Fremdkörper · Five-Room WebGL Scale & Reverse-Engineering Suite preview",
        "fit": "contain"
      }
    },
    {
      "id": "app-07",
      "category": "more-projects",
      "featured": false,
      "serial": "APP-07 · WEBGL 2 · SHA-256",
      "badge": "New · 6 Chapters · Live",
      "tabTitle": "Hash-Gebirge",
      "title": "Hash-Gebirge · Interactive SHA-256 Mountain Explorer",
      "description": "Watch any message turn into a 64-peak WebGL mountain range and explore SHA-256 avalanches, rounds, mining, collisions and integrity (German).",
      "kicker": "64-Peak Procedural WebGL 2 Terrain · 6 Interactive Chapters · Pure JS SHA-256 · Guided Film",
      "notes": "Interactive German explainer (<i>Wie Hashes funktionieren</i>) mapping each of the 64 hexadecimal digits of a live SHA-256 digest onto a 3D WebGL 2 mountain summit with snow/rock shading, raymarched shadows, atmospheric haze, avalanche particles, and procedural wind audio. Includes six hands-on chapters—<b>Fingerabdruck</b> (presets up to 1 million <code>a</code>), <b>Lawine</b> (single-bit flip &amp; 1,000-trial histogram), <b>Mahlwerk</b> (64-byte padding &amp; 64 compression rounds across registers <code>a–h</code>), <b>Einbahnstraße</b> (in-browser leading-zeros proof-of-work miner &amp; log timescale), <b>Kollision</b> (birthday-attack collision finder vs. MD5/SHA-1/SHA-256), and <b>Einsatz</b> (local streaming file verifier, salted passwords &amp; 4-block tamper-evident hash chain)—plus a 16-beat auto-playing cinema mode.",
      "tags": [
        "WebGL 2 Shaders",
        "Pure SHA-256",
        "Avalanche & Mining",
        "German Explainer"
      ],
      "metrics": [
        "6 CHAPTERS",
        "64 ROUNDS",
        "LIVE WEBGL 2"
      ],
      "links": [
        {
          "label": "Open Explorer",
          "href": "hash-gebirge/",
          "primary": true,
          "external": false,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/xallace.github.io/tree/main/hash-gebirge",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/app-07.svg",
        "alt": "Hash-Gebirge · Interactive SHA-256 Mountain Explorer preview",
        "fit": "contain"
      }
    },
    {
      "id": "app-08",
      "category": "more-projects",
      "featured": false,
      "serial": "APP-08 · MULTI-AGENT PROTOCOL",
      "badge": "New · 9 Scenes · Live",
      "tabTitle": "HIVE/1",
      "title": "HIVE/1 · Zero-Server Multi-Agent Nervous System",
      "description": "Nine-scene interactive cinematic explainer and live protocol sandbox for a 250-token, conflict-free pipe architecture uniting five parallel AI agents.",
      "kicker": "9 Cinematic Scenes · Single-Writer Spools · Serverless Cloud Bridge · Live Reducer Sandbox",
      "notes": "Interactive Precision Lab cinematic film and live sandbox explaining how five parallel AI agents (workstation, laptop, solver, CAD, and cloud/mobile web chat) coordinate without a server, database, or copy-paste middleware UI. Features animated optical compression (<code>5,000+</code> prose tokens down to <code>~250</code> pipe tokens), strict 1-writer append-only spools, a 4-opcode wire grammar (<code>L+</code>/<code>L-</code>, <code>P</code>, <code>M</code>, <code>X</code>), serverless Living Doc + strict-filtered Tasks cloud relay, cross-OS lock normalization, secret scrubbing, an overnight 3-lock production timeline, and an interactive Scene 09 sandbox running the exact deterministic SHA-256 reducer live in the browser.",
      "tags": [
        "Multi-Agent Systems",
        "Pipe Protocol",
        "Interactive Film",
        "Live Sandbox"
      ],
      "metrics": [
        "9 SCENES",
        "~250 TOKENS",
        "0 SERVERS"
      ],
      "links": [
        {
          "label": "Open Film & Sandbox",
          "href": "hive1/",
          "primary": true,
          "external": false,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/xallace.github.io/tree/main/hive1",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/app-08.svg",
        "alt": "HIVE/1 · Zero-Server Multi-Agent Nervous System preview",
        "fit": "contain"
      }
    },
    {
      "id": "uav-01",
      "category": "drone-propulsion",
      "featured": false,
      "serial": "UAV-01 · BLOOD · WASM · BEMT",
      "badge": "New · 229 KB WASM · Offline PWA",
      "tabTitle": "Blood Prop Studio",
      "title": "Blood Prop Studio · Quadcopter Propeller Lab",
      "description": "Design and auto-optimize quadcopter propellers for quietness, lift, top speed or endurance, and export watertight 3D STL files—powered by a zero-import Blood WebAssembly core.",
      "kicker": "24-Station BEMT · Aeroacoustic SPL (dBA) · Goal Auto-Optimizer · Watertight Binary .STL · Offline PWA",
      "notes": "Offline-first quadcopter propeller design and multi-objective optimization suite written in <b>Blood (<code>v0.0.23</code>)</b> and compiled directly to freestanding <code>wasm32-unknown-unknown</code> (<code>229 KB</code>, <code>0</code> host imports). Adjust 18 geometric, flight, and material parameters (diameter, <code>2–6</code> blades, pitch, CW/CCW, hub &amp; shaft bore, chord &amp; elliptical-to-bullnose taper, tip washout, scimitar sweep, axial rake, NACA 4-digit camber/thickness, RPM, airspeed, altitude, PC / PA12-CF / Carbon / GF-Nylon) across a 24-station coupled BEMT solver with Prandtl tip/hub loss, IEC 61672 A-weighted Gutin + BPM acoustic SPL (<code>dBA @ 1 m</code>), and principal-axis root stress. Pick a target goal (<b>Whisper Quiet</b>, <b>Max Lift</b>, <b>Top Speed</b>, <b>Max Endurance</b>, or custom weights under Diameter/Blade/RPM locks and thrust/Mach/SF constraints) to run the Hooke-Jeeves + blade-sweep Blood optimizer in ~120 ms with Before/After 3D ghost comparison and 1-click watertight millimeter Binary <code>.stl</code> export.",
      "tags": [
        "Blood / WebAssembly",
        "24-Station BEMT",
        "Goal Auto-Optimizer",
        "3D STL & Offline PWA"
      ],
      "metrics": [
        "229 KB WASM",
        "18 PARAMS",
        "OFFLINE PWA"
      ],
      "links": [
        {
          "label": "Open Prop Studio",
          "href": "https://xallace.github.io/blood-prop-studio/",
          "primary": true,
          "external": true,
          "icon": "external"
        },
        {
          "label": "Source Code",
          "href": "https://github.com/xallace/blood-prop-studio",
          "primary": false,
          "external": true,
          "icon": "none"
        }
      ],
      "media": {
        "src": "assets/cards/uav-01.svg",
        "alt": "Blood Prop Studio · Quadcopter Propeller Lab preview",
        "fit": "contain"
      }
    }
  ]
} /* XALLACE_CARDS_JSON_END */;
