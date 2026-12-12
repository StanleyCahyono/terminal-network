# Operating the terminal model

[Return to the project](../README.md) · [Private pilot](../pilot/README.md)

The console runs a fictional scenario on a shared clock. Use these screens to rehearse decisions and compare alternatives. No view is a control interface, surveyed plant plan, operating procedure, product certificate or binding tariff.

## Start at the water

![Vessel alongside the berth and connected loading arms](previews/berth.webp)

1. In **Terminals & Tanks**, select Jakarta or Surabaya. Use **3D site** on the site plan and select a berth, tank or bay. Fit the entire site, orbit, pan, zoom or change the lighting. Occupancy varies as the scenario runs.
2. In the 2D plan, inspect available volume, temperature or quality. Follow the vessel to its destination tank. In the phone app, choose a plan layer and tap **Explore 3D site**. Back dismisses the current view. The site and process views show the same assets. The process view prioritizes flow connections.
3. In the 3D site, select the tank shell or its label and choose **Cutaway**. Compare the current surface, usable and reserved quantities, quality holds and the projection after active movements. Switch between Cutaway, X-ray and Exterior. The forecast stops at the modelled transfer quantity.
4. Open a gantry bay and follow the load through to the dispatch desk. For the lubricant superhub, select a production zone and inspect work orders, packaging and lot allocations.

| Site overview | 2D plan |
| --- | --- |
| ![Surabaya tank farm and berths](previews/site.webp) | ![Jakarta 2D site plan](previews/plan.webp) |
| **Tank cutaway** | **Loading bays** |
| ![Tank level and projection](previews/tank.webp) | ![Loading gantry with bay selector](previews/gantry.webp) |

Equipment details, surrounding buildings, pipe runs, access roads, vessel shapes and trees are illustrative. Positions use the existing site records where available. A site with no marine berth retains its actual modelled facilities. WebGL availability depends on the device. The schematic remains available if 3D cannot run.

Open **Sources** under each map or above it on your phone for the [site evidence and limitations](site-atlas.md). The dashed violet rings in 2D identify tanks with no mapped position. Switch to **Process** for the standard flow diagram.

## Work a shift

| Screen | What to check |
| --- | --- |
| **Shift desk → Decisions** | Filter by asset or owner. Assign a named person, note and next check. A short transfer keeps its nomination. A supervisor records a documented short close or a rebooking reference. Rebooking needs an external confirmation. |
| **Dispatch** | Check the most urgent grade at each station, then stress a delay. A proposal confers no stock. Review capacity, credit and competing appointments before saving a local decision. Inspect the trip, seals, ticket and quantity. A simulated receipt following unloading is provisional until signed. A short delivery stays on the trip. |
| **Stock & close** | Inspect expected and measured kL separately. Verify a gap before recording a signed book correction. A reference can be used only once per tank and run. To reverse, enter an offset and cite the earlier record. Download the evidence and sign the local shift or day cutoff. A later revision keeps the original. |
| **Contracts** | Check the owner share and billable direction for each movement. Model minimum charges, storage and handling separately. Compare freight contribution by destination, truck, carrier and product. Rates and shares are examples. |
| **Outlook** | Compare average demand and a repeated 90th percentile demand day over 72 hours. Reservations reduce free stock. Firm orders displace overlapping forecast demand. Estimated releases can move or fail. A stress path is a what-if assumption. |
| **Scheduling and Insights** | Check overlapping calls, closures, maintenance and berth clearance. Compare cargo documents with shore movements. The voyage register preserves demurrage estimates, disputes and settlements. No payment is initiated. |

The balance is opening + receipts − dispatches + approved corrections. The gap is gauge − expected. Consolidated totals use finished products. The absolute exception measure sums the magnitudes across all tanks. A signed day freezes a report at the signing time, including a partial day. The simulated scenario restarts twice daily. Pre-run tickets and prior-day quantities are fixtures. Unsigned historical days are generated from dates and site profiles. Cross-run continuity requires genuine readings.

## Blend evidence

![Blend research with component volumes, process trend and external references](previews/science.webp)

Open **Quality → Blend science**, or follow a batch from Blending. Search the catalog of 13 fuel grades and blend components, 169 lubricant formulations and 37 lubricant materials. Compare a simulated fraction against the reference, explore relative meter uncertainty, adjust the weight given to the latest observation and inspect the forecast error and sample count. Manufacturer examples illustrate a family. Actual recipes and lab certificates must come from the responsible supplier.

The research view links the underlying references, including Indonesian energy ministry publications, ASTM, ICAO, API and Pertamina Lubricants. Public metadata lookup is optional. It uses a generic query to Crossref. The source cards remain available without a network. No retrieved publication changes a blend, acceptance threshold or release decision. Regulatory scenarios and component fractions are dated examples.

![Lubricant packaging line](previews/production.webp)

For the superhub, review missing packaging, quality holds, retests, lot balances, dock bookings and overdue hand-offs together. The distributor agreements and loading windows are examples.

## Verify and pilot

Run the checks from the repository root with a current Node 22 release and the existing Playwright setup.

```sh
npm ci
npx playwright install chromium
node tests/control-check.mjs
node tests/dispatch-check.mjs
node tests/marine-check.mjs
node tests/lube-check.mjs
node tests/science-check.mjs
node pilot/test.mjs
npx playwright test
```

The public app uses demo accounts and browser storage. Shared actions follow the configured sync path. Local proposals, claims and archived cutoffs can be lost if browser data is cleared. Export records before removing local storage. Keep business data out of this repository and the static app.

Use the [separate pilot service](../pilot/README.md) for a synthetic exercise in role checks, deduplication and paired-route comparisons. For a field trial, start with one loading area, one grade and five stations. Capture baseline readings and tickets in week one, trace orders to receipts in week two, shadow dispatch decisions in week three and compare matched shifts in week four. Review on-time in-full deliveries, actual stockout minutes, 90th percentile gate time, absolute variance and cost per accepted kL. Verify source coverage, credit rules, contracts, identities and clock alignment before connecting any private data. No field results have been measured.
