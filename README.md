# Taiwan Energy Security & Forecast Model — web dashboard

An interactive, browser-based version of a spreadsheet screening model of Taiwan's electricity demand, power supply, fuel imports and supply shocks, 2025–2050.

**Live site:** https://mnbayars.github.io/taiwan-energy-dashboard/

**Phone version:** https://mnbayars.github.io/taiwan-energy-dashboard/mobile.html

## What it does

- 73 controls in seven groups: growth drivers, power supply, custom capacity additions (your own solar, onshore wind, offshore wind, coal and battery plants), fuel imports, geopolitics, 18 demand-side measures, policy.
- Nine preset scenarios plus "Custom"; any target year from 2026 to 2050.
- 18 result tiles, ten charts and a comparison of every preset, all recalculated in the browser.
- Editable unit investment costs for the custom plants (Model Logic, section D); a changed cost flows through to the investment results.
- A phone version (`mobile.html`) with the same model on a simpler screen: scenario and year at the top, and four tabs for results, charts, settings and a comparison of every scenario. Links to a scenario open on either version.

## How it works

The page runs the same formulas as the Excel workbook. A small compiler turned the 71,000 formula cells the dashboard depends on into about 4,200 JavaScript functions (`model.js`), which a spreadsheet runtime (`runtime.js`) evaluates on demand. Nothing is sent to a server.

The compiled model was tested cell by cell against the workbook as calculated by LibreOffice: for the saved settings and for 13 other combinations of settings (including custom capacity additions and changed unit costs), all 71,000 values matched to within rounding error (relative difference below 1e-12).

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The page |
| `mobile.html`, `mobile.css`, `mobile.js` | The phone version (uses the same runtime, model and layout files) |
| `runtime.js` | Spreadsheet runtime (Excel semantics for the functions the model uses) |
| `model.js` | Compiled formulas and constants (generated; do not edit by hand) |
| `spec.js` | Layout of controls, tiles and charts taken from the workbook (generated) |
| `chart.umd.min.js` | Chart.js 4 (MIT licence, see `THIRD-PARTY-NOTICES.md`) |

## Limits

This is an annual screening model, not an hourly dispatch or grid model. Reserve margins assume planned plants arrive on schedule. Blockade and Hormuz results are stress tests built from public stock and storage figures; they are not official contingency plans. Values after 2035 on several paths are the authors' assumptions.

## Sources

E-STAT (Energy Administration, MOEA), DGBAS, NDC, Taipower, U.S. EIA Taiwan Analysis Brief (2026), Ifri (2026), TSMC sustainability report, and the literature listed in the workbook.

Prepared by a student team of the UBC Master of Public Policy and Global Affairs (Global Policy Project, 2026–27). Research prototype; not an official forecast.
