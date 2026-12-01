# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Control-room and terminal operators** run the desktop console through the shift: network overview, terminal and tank workspace, transfers, blending, quality, scheduling, inventory and configuration.
- **Supervisors and executives** (the Executive role is view-only) check the installable phone app (`app/`) for the state of the network and the superhub.

## Product Purpose

Live operations for Pertamina Patra Niaga's fuel terminal network (Integrated, Fuel and Aviation Fuel Terminals) and the Lubricant Superhub Maiza Lubrika in Kendal. It shows where product is, what is moving (vessels, pipelines, gantry trucks, blends), and what needs attention (alarms, quality holds, conflicts). Success: an operator sees the state of the network at a glance and acts on exceptions without hunting.

## Operating Context

- Desktop console (`Terminal Network.dc.html` shell and its `*.dc.html` pages) and a phone-first PWA (`app/`) over the same live data (`data.js`, `superhub.js`).
- The scenario is simulated and deterministic: twelve-hour runs from the real clock, refreshed every 3 seconds, so every device shows the same network at the same moment.
- Sign-in (`login.html`, `app/login.js`) with roles; actions are local to each browser.
- Terminal times in WIB, WITA and WIT.

## Capabilities and Constraints

- Static site on GitHub Pages; no build step, no server. React is vendored for the app; the console runs on `support.js`.
- Formal site names (IT, FT, AFT) and internal ids (PLM, CGK, ...) must stay as they are.
- Light and dark themes exist in both apps, with a reduced-motion toggle.

## Brand Commitments

- Keep the red flame logo (`assets/logo.png`, app icons).

## Evidence on Hand

- All figures are simulation output from `data.js` and `superhub.js`; recipes, treat rates and test results are assumptions. Do not present them as plant data or add claims beyond them.

## Product Principles

1. State first: what is happening now, and what needs attention, before anything else.
2. Every figure opens its source (a tile opens its records, a box on a plan opens its details).
3. The same network on every device at the same moment.
4. Desktop for operating, phone for watching; both are complete.
