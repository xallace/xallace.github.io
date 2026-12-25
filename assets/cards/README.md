# Portfolio Card Assets (`assets/cards/`)

Alle 27 Projektkarten der Startseite (`index.html`) werden aus `cards-data.js` und den eigenständigen Vorschaudateien in diesem Ordner geladen.
All 27 landing-page project cards in `index.html` are rendered from `cards-data.js` and the standalone artwork files in this folder.

## Grafik schnell tauschen / Swap card artwork

1. **Standard-SVG überschreiben (kein Code-Edit nötig):**
   - Überschreibe `assets/cards/<id>.svg` (z. B. `td-01.svg`, `cad-01.svg`, `sim-03.svg`) direkt mit einer neuen SVG-Datei — die Startseite zeigt die neue Grafik sofort nach Reload.
   - Overwrite `assets/cards/<id>.svg` directly with a new SVG file; reloading `index.html` picks it up immediately.

2. **Auf PNG / WebP / JPG wechseln:**
   - Lege z. B. `assets/cards/td-01.webp` (oder `.png` / `.jpg`) ab und setze in `cards-data.js` bei der Karte `"id": "td-01"`:
     ```json
     "media": {
       "src": "assets/cards/td-01.webp",
       "alt": "GPS Fundamentals · 3D Drone Inspection Lab preview",
       "fit": "contain"
     }
     ```
   - Nutze `"fit": "contain"` für Diagramme/Schemata (vollständig sichtbar, nichts abgeschnitten) oder `"fit": "cover"` für randlose Fotos/Renderings.
   - Use `"fit": "contain"` for schematics/diagrams or `"fit": "cover"` for full-bleed renders/photos.

3. **Komfortabel im Browser bearbeiten:**
   - Starte `G:\My Drive\agy\05_tools\portfolio\studio.cmd` (Drag & Drop für SVG/PNG/WebP/JPG, Text-/Tag-Editor, Live-Vorschau, `check.mjs` und Publish).
   - Oder für reines Live-Preview: `G:\My Drive\agy\05_tools\portfolio\preview.cmd`.

## Karten-IDs / Card IDs (27)

- **Technical Design (8):** `td-01` .. `td-08`
- **Simulations (9):** `cad-01`, `sim-01` .. `sim-07`, `cad-02`
- **More Projects (9):** `app-01`, `app-01b`, `app-02` .. `app-08`
- **Drone & Propulsion (1):** `uav-01`
