# GPS Fundamentals · 3D Drone Inspection Lab

Interactive precision 3D metrology and GD&T inspection lab built around the JM3.5 quadcopter assembly (`60` instances, `32` part definitions, FreeCAD reconstruction in millimetres):

- **14 Geometrical Tolerances (DIN EN ISO 1101):** Calm grouped symbol toolbar (`FORM`, `ORIENTATION`, `LOCATION`, `RUN-OUT`) with smooth camera flights, isolated part opacity, live 3D tolerance zones, and optional persistent labels (`Aa Names`).
- **Live Measurement Instrument:** Direct coupling of deviation sliders, tabular-nums readout, live scale bar, `PASS`/`FAIL` verdict with exact margin, and contextual engineering diagnosis.
- **Live Comparison:** Instant comparison of the exact same deformed geometry under two specifications without moving the camera (e.g. *Position* vs. *Perpendicularity* on the same motor-mount bore; *Circular Run-out* vs. *Total Run-out* on the same motor bell).
- **Progressive Disclosure Tools:** Interactive `A | B | C` 6-DOF datum setup, Feature Control Frame validator, 3-view schematic reference drawings (`42` original SVGs), all `13` principles of `DIN EN ISO 8015:2011`, and the `Ⓔ` Envelope Requirement calculator (`ISO 14405-1`).

## JM3.5 Ecosystem

- **Inspect (GPS & GD&T):** [`/gps-grundlagen/`](https://xallace.github.io/gps-grundlagen/)
- **Manufacture (3D Factory):** [`/drone-works/`](https://xallace.github.io/drone-works/)
- **CAD Build Tour & Making-of:** [`/fpv-jm35/`](https://xallace.github.io/fpv-jm35/)

## Verification

```bash
node gps-grundlagen/tests/verify.mjs
node design/check.mjs gps-grundlagen --browser
```

*Model checks verify the app's own formulas, SVGs, routing, and CAD archive — not conformity with published ISO standards.*
