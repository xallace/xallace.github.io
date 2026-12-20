# Precision Lab · second design language · v1.1

**Status:** adopted 13.12.2026 as the alternative to the design freeze ([`DESIGN.md`](DESIGN.md) v2.0) · **Owner:** Walter Lehn
**Source:** the German guide „Precision Lab – Designsprache für interaktive HTML-Anwendungen“ 1.1 (13.12.2026, six pages).
This file is the English working version. For the portfolio, readouts use the self-hosted Iosevka Charon Mono (§4).

Precision Lab styles an app as a calm precision instrument. The main content is in the centre, readouts react directly to
input, and details open at the object itself. Choose the **Lab** layout for continuous readouts and side-by-side work.
Choose **Werkraum** (§2.1) for a 3D exhibit. The exhibit uses the same controls and colours without permanent page chrome.

![3D Drone Lab and Helios & Chronos](precision-lab/overview.webp)

## 0 · When to use it

- The design freeze v2.0 stays the **default**. An app uses Precision Lab only when Walter chooses it for that app.
- An app opts in on every page with `<html lang="en" data-design="precision-lab">`. `check.mjs` then checks it against this file
  instead of the v2.0 palette and type (§6). Do not mix the two languages in one app.
- Apps on Precision Lab:

| App | Since | Notes |
|---|---|---|
| [`gps-grundlagen/`](https://xallace.github.io/gps-grundlagen/) (GPS Fundamentals · 3D Drone Lab) | 13.12.2026 | Reference app; 0 errors, 0 warnings (notes: shades and 3D scene colours, see [`DEVIATIONS.md`](DEVIATIONS.md)). |
| [`solar-utc-clock`](https://xallace.github.io/solar-utc-clock/) (Helios & Chronos) | 13.12.2026 | Reference app; 0 errors, 0 warnings, 0 notes. |
| [`city-qr/`](https://xallace.github.io/city-qr/) (City QR · 3D Metropolis) | 15.12.2026 | 0 errors, 0 warnings, 1 note (3D scene & lighting palettes, see [`DEVIATIONS.md`](DEVIATIONS.md)). |

- **Still binding from `DESIGN.md`:**
  - dark only, UI in English;
  - viewport meta;
  - a link back to the portfolio;
  - `/fonts/xallace-type.css` and `/fonts/xallace-type.js`; no Google Fonts and no banned fonts;
  - no light mode;
  - tests (`node tests/verify.mjs`);
  - drawing, export and 3D rules (§7);
  - code rules (§8);
  - the hub card (§9);
  - the checks before every push (§10).
- **Replaced by this file:**
  - colour (§3: no `xallace-ui.css`, no `data-accent`);
  - type (§4);
  - layout and components (§5).

## 1 · Brief

**With this guide attached:** Redesign the attached HTML following the guide “Precision Lab”. Keep every function, calculation,
unit and the UI language.

**Short brief for a 3D exhibit:** Use Precision Lab / Werkraum. Start with the object alone, the movable tablet lowered,
and no coordinate triad. Preserve the original materials, lighting, reflections, controls and calculations.

**Copy-paste brief without the guide:**

> Analyse the existing HTML and carry out the redesign directly. Style it as a calm, precise measuring instrument. Keep the
> product name, the language, every function, all data and all calculations unchanged unless I ask otherwise.
>
> Show the most important content at once. For a lab, use a slim top bar with one clear main action, one large shared workspace and a
> compact bar for tools or key figures. Open details only on demand: on the right on desktop, below the content on small
> screens. Keep the selection, view and inputs when switching.
>
> For a 3D exhibit, replace the bars and side panel with a movable tablet that starts lowered. Leave only its recall edge
> visible. Never add an XYZ triad. Keep the original scene lighting, materials and reflections. Selecting a part updates
> the tablet; tablet inputs update the object directly. Retain view, settings and selection when lowering the tablet.
>
> Use graphite #090D16, dark-blue surfaces #101927, light text #E7EEF9, ice blue #61C5FF for selection and coral #FF846A for
> the main action. Use Segoe UI, tabular figures, fine SVG icons, a subtle grid where useful for measurement, and short transitions. Show feedback at
> the object itself. Avoid walls of cards, explanations given twice and decorative effects.
>
> Test the finished HTML on desktop and smartphone. Test the main workflows, limit values, keyboard operation and reduced
> motion.

For a new app, the topic and the main task are enough. “Precision Lab” names the style, not the visible product name.

## 2 · Composition

The first view answers the app's main question. The drone shows the part; the clock compares two time scales. Neither has a
start page in front of it.

The following layout describes the Lab. For a 3D exhibit, use §2.1 instead.

![3D Drone Lab: the comparison keeps the same bore in view; the requirement changes, not the model](precision-lab/inspector.webp)

| Area | Rule | Reference value |
|---|---|---|
| Top bar | Product on the left, navigation on the right. Only the most important action is a filled coral button. | 74 px high; compact 62 px |
| Workspace | The model, the diagram or the related readouts share one surface. | 1 px outline, 19 px radius |
| Detail panel | Opens only on selection. The main view stays visible and usable. Below the content on narrow devices. | Clock 340–412 px, lab 374–456 px |
| Control bar | Sliders and switches at the lower edge of the content. Values and units sit next to the slider. | Grouped by task |
| Lower band | Options or key figures separated by fine lines, without a card per entry. | 116 px; compact 96–99 px |
| Footer | Origin, model limits and sources, kept short. Longer explanations collapsible. | Secondary text colour |

**Priority:** show the content first, then offer the controls, then explain the context. A second page makes sense only when
the task really changes.

## 2.1 · Werkraum — full-screen 3D exhibit

**Opening state.** The exhibit occupies the viewport. There is no landing screen, permanent header, toolbar, footer,
coordinate cross, axis widget or view cube. Only the small edge of the lowered tablet remains visible. No switch or
keyboard shortcut brings back an XYZ triad. Construction lines, section markings and other subject-specific guides are
separate: show them only when the visitor requests them or when a tour step needs them.

| Interaction | Expected behaviour |
|---|---|
| Raise / lower | Tap the exposed edge or press `T`. Lowering the tablet never resets the object, camera or settings. |
| Move / resize | Drag the top bezel. Allow changing sides and enlarging the device. Keep the recall edge reachable by touch. |
| Inspect | Selecting a part opens its record on the tablet. Selecting a part there identifies it in the 3D view. |
| Operate | Put controls, readouts, navigation, tour, limits, credits and the portfolio link inside the tablet. Keep one primary action per task. |
| Change view | Reframe the object smoothly without covering the item of interest. In portrait, place the raised tablet below the object. |
| Limit motion | Respect reduced motion and allow pausing. Do not add room drift, visitors or scenery solely for effect. |

**The interface and the render are different layers.** The tablet stays dark in every environment. Preserve the source
exhibit's material colours, light rig, contact shadows and reflections. Use graphite `#090D16` as the fallback for an
object without its own environment. A light rendering is not a light UI theme. Do not add a decorative room or pedestal.
A functional base plate belonging to the mechanism is part of the exhibit, not decoration.

**Reference: The Gear Room · Werkraum 02 (local exhibit, not a deployment change).** Start assembled in Atelier with
the base plate on, the tablet lowered and the gear train running unless reduced motion is requested. Keep Daylight
and X-ray selectable. Reset restores the plate. The exploded view pauses the mechanism. Pitch circles and the line of
action remain available for teaching. The X-ray work-plane grid is specific to that environment, not an axis widget.

## 3 · Colour

Sixteen base colours, taken from both reference apps. Brightness orders the information. Colour separates functions, data
series and states. Define all sixteen as custom properties with exactly these values. Other values in an app should be
shades of them.

| Hex | Variable | Role |
|---|---|---|
| `#090D16` | `--bg-app` | Page background · graphite |
| `#101927` | `--bg-panel` | Base surface of the detail panel |
| `#111D2B` | `--bg-card` | Single highlighted surfaces |
| `#0E1722` | `--bg-alt` | Recessed areas and input fields |
| `#2B394A` | `--border` | Outlines, separating controls |
| `#223043` | `--border-subtle` | Quiet dividers between groups of information |
| `#EDF4FF` | `--ink` | Brightest value, for the central readouts |
| `#E7EEF9` | `--text` | Regular text on the dark ground |
| `#A4B5CC` | `--muted` | Explanations and secondary values |
| `#8DA2BC` | `--dim` | Labels, units and metadata |
| `#8496B1` | `--light` | Restrained guide lines and marks |
| `#61C5FF` | `--primary` | Ice blue · selection, reference, tolerance zone or UTC |
| `#FF846A` | `--accent` | Coral · main action, actual geometry or the sun's path |
| `#F4AC63` | `--accent-2` | Amber · intermediate step or hint |
| `#7FE7B6` | `--ok` | Mint · met, valid or live |
| `#FF7B82` | `--bad` | Warm red · limit exceeded or input error |

**Colour is never the only signal.** Coral is an accent, not an error signal. A failed check also shows “FAIL” and the distance
to the limit. In the clock, the label “Live” separates real time from the preview.

**Main action:** “Start tour” and “Play day” use coral with dark text. The second action stays calmer: text and a line icon,
with a subtle blue surface when selected.

## 4 · Type and building blocks

A value must stay readable while it updates. Tabular figures keep the readout from jumping on every update.

![Helios & Chronos: integer, decimals, unit and time stamp have different weights](precision-lab/readout.webp)

| Use | Font / size | How |
|---|---|---|
| Text | `'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif` | Base 14 px, line height 1.5. Short sentences, active verbs. |
| Headings | `'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif` | Compact, semibold. The data itself may be larger. |
| Readouts | `var(--xt-mono, 'Iosevka Charon Mono', 'Cascadia Mono', Consolas, monospace)` | Tabular figures. Set the unit smaller and align the decimals. |
| Group labels | 0.675 rem, 0.112 em letter spacing | Capitals only for short group names, never for paragraphs. |

- **Readout font (Walter, 13.12.2026):** the source names Cascadia Mono. Cascadia is a Windows system font, so the figures would
  look different on Mac, iPhone and Android. The self-hosted Iosevka Charon Mono from `/fonts/` looks the same on every device.
  Cascadia Mono stays as the fallback.
- `xallace-type.css` sets `h1`–`h6` to GFS Didot through `:where()`. Give every heading `font-family: var(--font)` or
  `var(--display)`, or it renders in Didot.

**Grid and icons:**

- In the Lab, the outer frame is at most 1,880 px wide. Its background runs from steel blue to dark blue.
- In the Lab, two fine line gradients 34 px apart form the grid. The grid fades out towards the edge.
- SVG icons: 24 px artboard, stroke 1.7, round caps. Add a name to an icon when in doubt.
- Radii: standard buttons 7 px, the main action 9 px, drop-down menus 14 px.

**CSS starting values:**

```css
:root {
  --bg-app: #090D16;  --bg-panel: #101927;  --text: #E7EEF9;
  --primary: #61C5FF; --accent: #FF846A;    --border: #2B394A;
  --font: 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif;
  --display: 'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif;
  --mono: var(--xt-mono, 'Iosevka Charon Mono', 'Cascadia Mono', Consolas, monospace);
  --gutter: clamp(16px, 2.65vw, 52px);
  --ease: cubic-bezier(.22, .72, .26, 1);
}
.value { font-family: var(--mono); font-variant-numeric: tabular-nums; }
.stage { border: 1px solid var(--border); border-radius: 19px; }
```

(Add the other ten tokens from §3. `--font`, `--display` and `--mono` are additions to the source's starting values.)

## 5 · Interaction and acceptance

The next app takes over the familiar moves. Use a 3D model, a dial or a tour only when the task needs one.

| Principle | 3D Drone Lab | Helios & Chronos |
|---|---|---|
| Main content | 3D assembly with parts you can select directly | Two synchronised readouts for daylight and UTC |
| Main action | “Start tour” walks through the checks. | “Play day” replays a local day. |
| Direct input | The offset slider moves the simulated axis and updates the verdict. | The timeline moves both readouts to the same moment. |
| Keep the context | Compare position and perpendicularity without moving the camera. | Change the location in the preview without changing the UTC moment. |
| Going deeper | Open the drawing and frame check at the selected part. | Look up solar or UTC values under “Readings”. |

**Motion with a purpose:**

- Buttons respond in 160–180 ms. A detail panel opens in 480–500 ms. A camera move in the 3D lab takes about 980 ms.
- The slider itself responds without delay.
- With `prefers-reduced-motion`, drop transitions and automatic movement that are not needed.

**Small screens:**

- The detail panel moves below the content at 900 px in the lab and at 970 px in the clock. The clock stacks its readouts at
  650 px.
- For a new app, the content's space needs set the breakpoints.
- Test from 320 px up to a large desktop. Essential functions must never be reachable by hover only.

**Checklist before hand-over:**

- [ ] The main content is visible at once. One action clearly comes first.
- [ ] No redundant info cards. Every original function is still reachable.
- [ ] Values, units and edge cases are right. Simulation and live data can be told apart.
- [ ] Switching the detail view resets neither inputs nor camera nor time.
- [ ] Mouse, touch and keyboard work. Focus is visible. Escape goes back.
- [ ] On small screens, sliders and texts stay fully visible.
- [ ] Animations respect reduced motion. No flicker, no text trails.
- [ ] Werkraum: reload with the tablet lowered. Check recall, state retention, part selection, lighting and the absence of XYZ axes.
- [ ] Gear Room: the plate is visible at first load and after reset. Atelier, Daylight and X-ray remain distinct.

**Technical rule:** prefer own SVGs and local resources. Keep existing offline use working. Do not add unnecessary external
libraries.

## 6 · Check

```
node design/check.mjs <app folder> --browser      # detects data-design="precision-lab" on every page
node tests/verify.mjs                              # inside the app
```

In Precision Lab mode `check.mjs` (from v1.1):

- **Warns:**
  - if one of the sixteen tokens of §3 is missing or has another value;
  - if no readout uses Iosevka Charon Mono (`--xt-mono`);
  - if only some pages of an app carry the attribute. The app is then checked against v2.0.
- **Notes:**
  - other colour values, as shades;
  - body text not in Segoe UI or system-ui.
- **Skips:** the `xallace-ui.css`, Libre Caslon and GFS Didot notes.
- **Unchanged:** all other v2.0 checks.

A new Precision Lab app must pass with **0 errors and 0 warnings**, like any new app.

## 7 · Changelog

| Version | Date | Change |
|---|---|---|
| 1.1 | 13.12.2026 | Added the Werkraum exhibit layout, tablet behaviour and rendering rules. Finalised the Gear Room opening state without an XYZ widget. |
| 1.0 | 13.12.2026 | Adopted from the German guide 1.0 as the second design language (`DESIGN.md` v1.1). Readouts in Iosevka Charon Mono instead of Cascadia Mono. Opt-in marker and `check.mjs` mode. |
