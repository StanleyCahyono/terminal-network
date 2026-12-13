# Operating the terminal model

[Return to the project](../README.md) · [Private pilot](../pilot/README.md)

The console runs a fictional scenario on a shared clock. Use these screens to rehearse decisions and compare alternatives. No view is a control interface, surveyed plant plan, operating procedure, product certificate or binding tariff.

## Command centre

Open **Command centre** from the console rail or **More → Command centre** on the phone. The network inventory card includes all custody shares and the lubricant hub's bulk stock. The other metrics cover the fuel sites. Select a fuel site to narrow the scope. The operating estimate deducts a full day's fixed costs, so an early reading can be negative.

![Command centre showing a 72-hour outlook and five decisions](previews/command.webp)

1. Pick a site and grade in **Stock outlook**, or click a cell in **Network risk**. Move the chart cursor to compare the median, the middle 80% of paths and the probability of a stockout by each hour shown. A negative balance means unmet demand. A later arrival can restore the balance after a temporary shortfall.
2. Change **Demand** or **Inbound delay** to test the forecast. **Stock cover** changes the target used to calculate excess working capital. **Vessel disruption** controls the delay range for demurrage, independently of the inbound stock scenario. **Reset** restores the assumptions.
3. Select **3D risk map** to carry the demand and inbound delay into the site. All tanks holding a given grade share the site's risk for that grade. **Compare** pins up to three tanks. **Follow** identifies the endpoints and shows transfer progress. An ETA based on the current rate appears only when product is flowing.
4. Use **Exposure** for grade values, stations with a threatened delivery, tank discrepancies and contributions. A variance review retains its original deadline across refreshes and handovers. The first observation in Shift desk starts the local 30-minute clock. An explicit reassignment sets the next review. If a discrepancy clears and then reappears, a new clock starts. An unassigned timer stays on the current device and requires browser storage to survive reload.
5. Open **Logistics** to compare confirmed loading appointments over the next four hours. Compare cost and on-time starts before choosing a plan. Each option keeps the booked source, bay, product and quantity. The schedule uses median gate preparation time. Estimates use 32 paired trials. The comparison does not reschedule an order or approve a load.

## Demand history and validation

Under **Methods**, download the CSV template and fill in one daily total per site and grade. Keep the columns `date,terminal,grade,kl` in order. Use YYYY-MM-DD in the terminal's time zone. Delete unused rows. Supply at least 28 distinct completed dates within the last 84 for each included series. Zero is a recorded day with no demand. A missing day has no observation. Each accepted file replaces the previous import. The 5 MiB maximum applies before parsing. Clear the import or reload the page to remove it.

Imported totals remain in page memory. They inform the command forecast and 3D risk layer. They do not change tickets, inventory, transfer instructions or the signed ledger. Without an import the model uses dated grade history when available, then complete signed draws or a share of the generated terminal profile. Grades allocated from one profile share its underlying variation.

- **Demand model.** With 84 observations, train a weekday ridge model and a trailing 28-observation mean on the first 56. Use the next 14 to select ridge only when it reduces mean absolute error by more than 1%. Refit before the last 14 observations, score on those untouched dates, then refit the selected model for the outlook. The validation and test blocks shrink to seven observations each for shorter series of 28–55 days. Errors are in kL per day.
- **Stockout model.** Each site and grade uses 512 repeatable paths over 72 hours. Each path resamples consecutive demand errors and varies release times. Releases have a 70% on-time, 25% moderate-delay and 5% long-delay assumption. The corresponding delays depend on receipt type. The model counts the share of paths with any hourly deficit, including those recovered later. Booked demand displaces overlapping forecast demand. The calculation deducts only unreserved commitments from free stock.
- **Model limits.** Validation measures demand error. It cannot establish field stockout frequency or actual savings. The value of each mean peak gap uses a model price. Demurrage uses future charges only. Ranked decision amounts can overlap. Do not add them together.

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

Equipment details, pipe runs, access roads and vessel shapes are illustrative. Positions use the existing site records where available. For detailed lighting on desktop, choose **User settings → Graphics → Full** before opening the 3D view. Light graphics reduces reflection and shadow costs. The schematic remains available if 3D cannot run.

Open **Sources** under each map or above it on your phone for the [site evidence and limitations](site-atlas.md). The dashed violet rings in 2D identify tanks with no mapped position. Switch to **Process** for the standard flow diagram.

## Work a shift

| Screen | What to check |
| --- | --- |
| **Shift desk → Decisions** | Filter by asset or owner. Assign a named person, note and next check. A short transfer keeps its nomination. A supervisor records a documented short close or a rebooking reference. Rebooking needs an external confirmation. |
| **Dispatch** | Check the most urgent grade at each station, then stress a delay. A proposal confers no stock. Review capacity, credit and competing appointments before saving a local decision. Inspect the trip, seals, ticket and quantity. A simulated receipt following unloading is provisional until signed. A short delivery stays on the trip. |
| **Stock & close** | Inspect expected and measured kL separately. Verify a gap before recording a signed book correction. A reference can be used only once per tank and run. To reverse, enter an offset and cite the earlier record. Download the evidence and sign the local shift or day cutoff. A later revision keeps the original. |
| **Contracts** | Check the owner share and billable direction for each movement. Model minimum charges, storage and handling separately. Compare freight contribution by destination, truck, carrier and product. Review the agreed USD/kL or Rp/L price, effective date and movement breakdown before revising a rate. |
| **Outlook** | Compare average demand and a repeated 90th percentile demand day over 72 hours. Reservations reduce free stock. Firm orders displace overlapping forecast demand. Estimated releases can move or fail. A stress path is a what-if assumption. |
| **Scheduling and Insights** | Check overlapping calls, closures, maintenance and berth clearance. Compare cargo documents with shore movements. The voyage register preserves demurrage estimates, disputes and settlements. No payment is initiated. |

The balance is opening + receipts − dispatches + approved corrections. The gap is gauge − expected. Consolidated totals use finished products. The absolute exception measure sums the magnitudes across all tanks. A signed day freezes a report at the signing time, including a partial day. The simulated scenario restarts twice daily. Pre-run tickets and prior-day quantities are fixtures. Unsigned historical days are generated from dates and site profiles. Cross-run continuity requires genuine readings.

## Throughput fees

In **Command centre**, gross throughput is the sum of each agreement’s billable kL multiplied by its USD/kL rate. The displayed rate divides those fees by total billable kL. A dash means there was no billable volume. The range shows what the same volume would earn at US$1.50 and US$2.00 per kL.

An example with 600 kL at US$1.60 and 400 kL at US$1.90 earns US$960 + US$760 = **US$1,720**. The weighted rate is **US$1.72/kL**. Calculations use the full volumes before display rounding.

- Each terminal and custody agreement gets a stable random price in whole cents between US$1.50 and US$2.00 per kL. The price stays fixed across dates and reloads. The weighted rate changes with the mix of volumes.
- The default counts fuel once as it leaves the terminal by truck, pipeline, hydrant or vessel. Tank transfers and blending remain handling activity. The default excludes incoming parcels to avoid counting the same product twice. Custody shares allocate each movement to the relevant agreements.
- **Shift desk → Contracts** lets an administrator specify receipt, dispatch or both and save a dated price. For Rp/L agreements, multiply by 1,000 and divide by that day’s IDR per USD rate to get USD/kL. Signed cutoffs retain their booked amounts and use their saved exchange rate when available.
- **Exposure → Fuel revenue** separates volume fees, minimum shortfalls, storage and freight. **Performance → Money** keeps lubricant hub tolls separate and excludes freight. Its margin per handled kL includes physical handling on both sides. Use the gross fuel rate to compare throughput tariffs.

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
