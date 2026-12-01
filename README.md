# Taiwan Energy Security & Forecast Model — web dashboard

An interactive, browser-based version of a spreadsheet screening model of Taiwan's electricity demand, power supply, fuel imports and supply shocks, 2025–2050.

**Live site:** enable GitHub Pages for this repository (Settings → Pages → Deploy from a branch → `main` / root) and open the address shown there.

## What it does

- 61 controls in six groups: growth drivers, power supply, fuel imports, geopolitics, 18 demand-side measures, policy.
- Nine preset scenarios plus "Custom"; any target year from 2026 to 2050.
- 18 result tiles, ten charts and a comparison of every preset, all recalculated in the browser.

## How it works

The page runs the same formulas as the Excel workbook. A small compiler turned the 67,000 formula cells the dashboard depends on into about 4,000 JavaScript functions (`model.js`), which a spreadsheet runtime (`runtime.js`) evaluates on demand. Nothing is sent to a server.

The compiled model was tested cell by cell against the workbook as calculated by LibreOffice: for the saved settings and for eight random combinations of settings, all 67,000 values matched to within rounding error (relative difference below 1e-11).

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The page |
| `runtime.js` | Spreadsheet runtime (Excel semantics for the functions the model uses) |
| `model.js` | Compiled formulas and constants (generated; do not edit by hand) |
| `spec.js` | Layout of controls, tiles and charts taken from the workbook (generated) |
| `chart.umd.min.js` | Chart.js 4 (MIT licence, see `CHARTJS-LICENSE.md`) |

## Limits

This is an annual screening model, not an hourly dispatch or grid model. Reserve margins assume planned plants arrive on schedule. Blockade and Hormuz results are stress tests built from public stock and storage figures; they are not official contingency plans. Values after 2035 on several paths are the authors' assumptions.

## Sources

E-STAT (Energy Administration, MOEA), DGBAS, NDC, Taipower, U.S. EIA Taiwan Analysis Brief (2026), Ifri (2026), TSMC sustainability report, and the literature listed in the workbook.

Prepared by a student team of the UBC Master of Public Policy and Global Affairs (Global Policy Project, 2026–27). Research prototype; not an official forecast.
