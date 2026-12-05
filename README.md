# Terminal Network Operations

Operations console for the fuel terminal network and the lubricant superhub: network overview, terminal and tank workspace, ship-to-shore transfers, blending, quality, scheduling, inventory and configuration.

## Publish with GitHub Pages

1. Create a new repository on GitHub (for example `terminal-network`).
2. Upload **all files in this folder** to the repository root, keeping `assets/` as a folder.
3. In the repository go to **Settings → Pages**, set **Source** to *Deploy from a branch*, choose `main` and `/ (root)`, then **Save**.
4. After about a minute the console is live at `https://<your-username>.github.io/terminal-network/`.

`index.html` forwards to `Terminal Network.dc.html`, the entry screen.

## Files

| File | Purpose |
| --- | --- |
| `Terminal Network.dc.html` | Shell: navigation, top bar, roles, light/dark and high contrast |
| `Network.dc.html` | Network overview, 3D network map with Present mode, and terminal registry |
| `Reports.dc.html`, `reports.js` | Daily history (7, 30 or 90 days) for a terminal or the network: stock, receipts, dispatch, trucks, ships, losses and gains; Excel export, and **Print or save PDF** (or Ctrl/Cmd+P on the page), which prints an A4 company report in the safety data sheets' style: the red flame, title and scope at the top of every page, and "Page X of N", the generation time in WIB and "Issued for internal reference use only" at the foot (Chrome and Edge; other browsers put the header on the first page and the footer at the end) |
| `sites.js`, `site-fit.js` | Real site geometry from OpenStreetMap (tank positions and diameters, site boundary, filling sheds) and the fit of the modelled tanks onto it, shared by the simulation (tank sizes, bay counts) and the site plan |
| `schematic.js` | The terminal schematic's renderer (site plan and process views); `sch-layout.js` places tanks, bunds, pumps and outlets and routes movements, `sch-tanks.js` draws tanks, `sch-base.js` holds the palette, text fitting and canvas geometry |
| `Insights.dc.html`, `insights.js` | Insights: stock cover and 72-hour stock-out forecast, ships and demurrage, losses and gains, truck turnaround |
| `Performance.dc.html`, `perf-ui.js`, `sim/perf.js` | Performance: money (stock value at market prices, fees, demurrage, losses and gains, margin), equipment and safety, energy and emissions; the model also drives Quality → Trends |
| `Terminal Workspace.dc.html` | Terminal schematic, tank table and inspector |
| `Transfers.dc.html` | Ship-to-shore and other transfers |
| `Blending.dc.html` | Blend planner, monitor and release |
| `Quality.dc.html` | Samples, results and traceability |
| `Inventory.dc.html` | Inventory reconciliation |
| `Scheduling.dc.html` | Ship schedule (berth timeline, laytime, demurrage, berth conflicts), scheduling board with the Maintenance lane, and conflicts |
| `Configuration.dc.html` | Terminal capabilities and tank register |
| `Superhub.dc.html` | Workspace of the lubricant superhub (site plan, plant tabs, detail drawer) |
| `superhub-ui.js` | Views of the superhub workspace, including the zone drill-down schematics |
| `hub3d.js` | 3D views of the superhub (blend hall, filling line, high-bay warehouse, jetty with its ship), loaded on demand |
| `superhub.js` | Lubricant superhub: product catalogue, plant layout and live simulation |
| `app/` | Mobile app (installable): `index.html`, `app.css`, `shell.js` (navigation), `screens.js`, `hub.js`, `kit.js`, `sw.js` (offline cache), `manifest.webmanifest`, icons |
| `data.js`, `sim/` | The simulation, split by concern: `clock` (run clock, formatting, seeded randomness), `catalog` (products, terminals, tanks), `state` (transfers and stock), `records` (equipment, blending, quality, scheduling), `summary`, `engine` (generators and `tick()`), `ui` (icons, charts, live flow), `bays`, `forecast` (insights), `airports` and `history`. `data.js` re-exports the public API, so pages keep importing it. The modules import each other with a `?v=N` query for cache busting: after changing any of them, raise N in every `sim/*.js`, in `data.js` and in `app/sw.js` |
| `bay3d.js` | 3D bay view: the truck gantry, the road-tanker unloading bays and the jetty of a live transfer |
| `tank3d.js` | 3D tank view: one tank cut away, with the live level, roof, alarm marks, nozzles, flows and temperature layers |
| `wall.html`, `wall.js` | Wall mode: a full-screen control-room view that cycles through the map, key figures, ships and every terminal's schematic, busiest first |
| `netmap3d.js` | 3D network map on the Network page: the archipelago, every terminal, ships, pipelines and coastal lanes |
| `netmap-world.js` | The living layers of the network map: ships under way with trails, roads, fuel stations and road tankers, night shading and lights, rain and wind |
| `sim/world.js`, `sim/world-geo.js` | Simulated world around the terminals: voyages on sea lanes, fuel stations (SPBU) and their stock, road tanker trips, sunlight, weather and berth closures. Imported directly (`sim/world.js?v=2`), not through `data.js` |
| `app/stations.js` | Phone screen for fuel stations |
| `tools/build-world.cjs`, `tools/land.cjs` | Rebuild `sim/world-geo.js` (sea lanes kept off land, road networks to the stations) from the coastlines (run by hand). `tools/world-probe*.mjs` print the voyages, station stock and weather of the current run for debugging |
| `geo/indonesia.json` | Simplified coastlines of Indonesia and its neighbours for the network map (see `geo/README.md`) |
| `tools/build-icons.py` | Rebuilds `favicon.ico` and every icon in `app/icons/` (tab, iPhone and iPad home screen, installed app, maskable) from `assets/logo.png`: `python3 tools/build-icons.py` (needs Pillow) |
| `tools/build-geo.cjs` | Rebuilds `geo/indonesia.json` from world-atlas (run by hand; not a dependency) |
| `voice-nlu.js`, `voice.js`, `voice-ui.js`, `voice-model.json` | Voice assistant: the parser (names, products, times, the phonetic correction layer and the intent model), the answers from the live modules, and the panel, caption and speech; `voice-model.json` holds the trained weights (see Voice) |
| `tools/voice-train.mjs`, `tools/voice-eval.mjs` | Build the question corpus and train the voice model; report its accuracy on the test split, the held-out templates and the noisy subset |
| `ops-panels.js` | Live operations band of the terminal workspace: gantry bays, truck journey, road receipts, berths, inline blender |
| `vendor/` | Three.js (MIT, `three.LICENSE`) with OrbitControls, RoomEnvironment and RoundedBoxGeometry, served from the site |
| `login.html`, `auth.js`, `accounts.js` | Sign-in page for the console, sign-in and session logic, and the accounts (salted password hashes) |
| `tools/password.html` | Makes an `accounts.js` line for a new person or a new password |
| `schematic.js` | Terminal schematic renderer |
| `support.js` | Runtime |
| `assets/logo.png` | Logo |

## Live clock

The console runs on the real date and time (WIB, WITA and WIT per terminal). The fictional scenario in `data.js` runs in twelve-hour runs that start at 05:20 and 17:20 WIB. The start depends only on the clock, so every phone and computer shows the same network at the same moment; a page left open reloads by itself when a new run starts. From there `tick()` keeps the network running in real time, refreshing every 3 seconds:

- Transfers pump at their flow rates, tank levels rise and fall, and completion estimates count down.
- New activity is generated continuously in 5-minute steps:
  - vessels (made-up names) are nominated, berth and discharge, with up to two more ships waiting at every berth;
  - every gantry bay loads trucks, round the clock;
  - airport depots run hydrant supply and pipeline receipts, and FAME and HEFA arrive by road;
  - every terminal's blend skid schedules and runs new batches.
- Completed receipts and blends are sampled, lab results arrive a few hours later, and batches are released (or held if a test fails).
- Vessel pump trips occasionally pause a discharge, and loading arm faults take a gantry bay out of service for a while. These show as events and in each movement's state; the product has no alarm screens.
- A ship due alongside waits at anchorage while another ship still occupies its berth, and berths half an hour after that ship is expected to finish.
- **Planned maintenance.** Each run plans its own work orders (seeded, so every device has the same plan). Larger terminals get one or two tank work orders: some tanks are already drained and under internal inspection, others are planned over the next days. Every terminal gets one to three pump work orders, one pump at a time. Plumpang's T-15 inspection and P-03 seal replacement are part of the plan. A tank under a work order is *Out of service* until it returns, and no receipt, dispatch or blend uses it, nor any new one in the six hours before it goes out. A pump under a work order is out of service: new movements run on another pump, and running ones change over to one. A tank's work order starts only once its last movement has finished. The work order number, scope and return time show wherever the tank's or pump's status is shown (tank table, tank and pump inspector, schematic).
- Shifts, "Today", the scheduling horizon and chart time axes follow the real calendar.

What people do (releasing or holding a batch, planning or starting a blend, logging a transfer note, changing configuration) is recorded as an action in a journal (`sim/actions.js`), with who did it and when. `sync.js` shares the journal:
- **In this browser:** with every other tab and window at once.
- **Across reloads:** the journal is kept for the 12-hour run and cleared when a new run starts.
- **Across devices:** only when a hosted table is configured (see "Shared actions" below). Without one, each browser keeps its own journal.

The **Activity log** (console: user menu; app: More → Activity) lists every action of the run and says whether actions are shared.

Every run is its own day:
- **Fresh state:** tank levels, temperatures, water and densities are drawn fresh for each run.
- **Varied story:** the starting movements vary in quantity, progress and rate, and the story's vessels take new names and voyages from a larger fleet.
- **New identifiers:** transfer IDs move on, and batch and sample codes carry the run's real date.

Every device still shows the same run at the same moment.

## Terminal names

Sites carry Pertamina Patra Niaga's formal unit names: Integrated Terminal (IT), Fuel Terminal (FT) and Aviation Fuel Terminal (AFT). Screens with room show the full name and tight spots the short form. Internal ids (PLM, CGK and so on) are unchanged, so saved views and links keep working.

| Id | Name | Short form | Formerly |
|---|---|---|---|
| PLM | Integrated Terminal Jakarta (Plumpang) | IT Jakarta | TBBM Plumpang |
| SBY | Integrated Terminal Surabaya (Tanjung Perak) | IT Surabaya | TBBM Surabaya |
| UPG | Integrated Terminal Makassar | IT Makassar | TBBM Ujung Pandang |
| BIK | Fuel Terminal Biak | FT Biak | TBBM Biak |
| BOY | Fuel Terminal Boyolali | FT Boyolali | TBBM Boyolali |
| SMB | Fuel Terminal Pulau Sambu | FT Pulau Sambu | TBBM Strategis Pulau Sambu |
| PLJ | Integrated Terminal Palembang | IT Palembang | TBBM Plaju |
| PNJ | Integrated Terminal Panjang | IT Panjang | TBBM Lampung - Panjang |
| JUA | Aviation Fuel Terminal Juanda | AFT Juanda | AFT Juanda |
| CGK | Aviation Fuel Terminal Soekarno-Hatta | AFT Soekarno-Hatta | AFT soetta CGK |
| DPS | Aviation Fuel Terminal Ngurah Rai | AFT Ngurah Rai | AFT Ngurah Rai DPS |
| KNO | Aviation Fuel Terminal Kualanamu | AFT Kualanamu | AFT Kualanamu KNO |
| BLG | Integrated Terminal Balongan | IT Balongan | TBBM Strategis (Jet A-1) Avtur Balongan |
| VPK | Vopak Terminal Jakarta (PT Jakarta Tank Terminal) | Vopak Jakarta | unchanged |
| MLB | Lubricant Superhub Maiza Lubrika | Maiza Lubrika | Terminal Lubricant Superhub Maiza Lubrika |

Cross-dock pallets at the superhub come from Pertamina Lubricants' Production Units Jakarta, Cilacap and Gresik.

## Blending at every terminal

Every terminal has a blend skid. Terminals that had no blend components got component tanks, appended so that existing tanks keep their numbers and values:

- **Diesel B40 (B0 + FAME):** a FAME tank at IT Makassar, FT Pulau Sambu, IT Panjang and Vopak Jakarta; B0 and FAME tanks at FT Biak and FT Boyolali.
- **Jet A-1 (5.3% bio):** made at the airport depots from Jet A-1 (2% bio) topped up with HEFA, 96.6% / 3.4%. AFT Juanda, AFT Soekarno-Hatta, AFT Ngurah Rai and AFT Kualanamu got a HEFA tank, and AFT Juanda and AFT Kualanamu also got a Jet A-1 (5.3%) tank.
- **RON 95:** IT Jakarta, IT Surabaya and Vopak Jakarta can also make RON 95 from RON 92 and RON 98, 50 / 50.

## Network map

The Network page opens with a 3D map of the network (Three.js, `netmap3d.js`):
- **Land and sea:** Indonesia as low extruded land on a dark sea, with Malaysia, Singapore, Brunei, Timor-Leste, Papua New Guinea, the southern Philippines and the edge of northern Australia for context. Coastlines are Natural Earth 1:10m data (see `geo/README.md`).
- **Terminals:** each is a cluster of short tanks whose size follows the terminal's storage, with tank fill in the accent blue. Restricted terminals carry an amber ring. Point at or click a terminal (or its label) to show it in the map card and the Terminal preview. Where sites crowd, as in Jakarta, the pads are spread apart and a fine line leads back to the true place.
- **Labels:** every terminal is named at the default view. A label sits beside its pad where there is room; around Jakarta and east Java it moves out along a fine leader line into free space and takes a smaller size, never over another label, a pad or the map card.
- **Keyboard:** each label is a button (Tab reaches every terminal, west to east; a screen reader hears "Integrated Terminal Jakarta, 58% full"). Enter or Space selects it, the same as a click; the arrow keys move between terminals west to east, Home and End jump to the ends. A label focused while off screen brings the camera to it.
- **Ships:** a ship alongside sits at the coast by its terminal. While it discharges, a line in the product colour runs to the terminal and slow rings spread around it. Ships waiting at anchor, or due within 18 hours (fainter), lie offshore.
- **Pipelines and lanes:** pipelines named in the data (Balongan to Soekarno-Hatta, Surabaya to Juanda, Benoa to Ngurah Rai, Pantai Labu to Kualanamu, Semarang to Boyolali) are grey and pulse in the product colour while product flows through them. Faint dashed arcs show indicative coastal tanker lanes.
- **Camera:** fitted to the archipelago, panned (and only if it must, zoomed out a little) so that no terminal and no Indonesian land sits under the map card; the card takes whichever bottom corner needs the smaller change (usually the bottom left, over the Indian Ocean). Drag to orbit, scroll to zoom, within limits. **Reset view** fits it again.
- **Present:** takes the map full screen with large live figures (network stock and fill, kL/h coming in and going out, live movements, ships discharging, terminals operating) and one live sentence. It then tours the terminals west to east, flying to each one with its own figures and a sentence on what it is receiving and dispatching. Space pauses, → goes to the next terminal, Esc leaves.
- **Performance:** light graphics drops shadows, antialiasing and the animated rings, renders at 1× and about 30 frames a second. With reduced motion nothing animates and a frame is drawn only when something changes. The map stops drawing while it is scrolled out of view. Phones do not show the 3D map (see the phone map below).

### The living map

Everything here is simulated by `sim/world.js`. It is deterministic for each twelve-hour run, so every device sees the same ships, trucks and weather. None of it is real telemetry.
- **Ships under way:** marine transfers become voyages along sea lanes that keep off land: inbound ships for transfers due in the next two days, ships leaving after discharge, and coastal tankers to the superhub. Each ship has a heading, a speed of 10 to 14 knots, a three-hour trail and an ETA. Click one for its voyage card (progress, from and to, ETA in the terminal's time, any berth closure) with a link to the transfer. Present mode ends its tour on a ship under way.
- **Fuel stations and road tankers:** each fuel terminal supplies 12 to 40 fictional SPBU stations, scaled to its truck bays, over a road network on land. Trucks leave in step with the gantry loadings and drive out at road speed. Stations deplete with their sales and refill when a truck arrives. Stations and trucks appear once you zoom in on a terminal, so the network view stays clear. The **Fuel stations** panel below the map lists stations, deliveries and road tankers per terminal and the stations lowest on stock; clicking one flies the map to it.
- **Day and night:** the sun is worked out for each place on the map. Night shades the land and sea, terminals, jetties, ships and stations light up, and the sky tint follows the selected terminal's local time. The map card shows the phase ("day", "dusk", "night").
- **Weather and sea state:** wind, rain cells and wind streaks drift over the map (**Hide weather** turns them off). When wind passes 30 knots or waves pass 2 m, a terminal's berths close; the map card and the voyage card say so. Each terminal's current weather shows in the map card. The what-if planner has a **Weather** event and a **Storm front** preset.
- **Phone:** the app's map draws ships under way with their trails, and stations and roads when zoomed to a region. Tap a ship for its voyage, or a station for its stock. **Fuel stations** (from the map, or `#/home/stations`) lists the network and each terminal's stations; tapping a station opens the map on it.

## All ongoing transfers

**Transfers → All terminals** lists every running, paused and scheduled transfer across the network on one live board. It shows progress, quantities, flow, finish or start time and state. You can filter it by state or type and sort it by terminal, finish time, progress or flow. Click a row to open that transfer, or that blend on the Blending screen. A run plays out the same however often the page refreshes, and reopening within 24 hours continues the same run. The header shows **Live** and the time of the last update. Values move in real time but are simulated, not plant telemetry.

## Scheduling

**Ship schedule** (top of Scheduling) is a timeline of every berth over four days, from yesterday to the day after tomorrow. It shows the shell's terminal, or all marine terminals at once from the **Show** menu (an airport depot opens on the network view). One row per berth, grouped by terminal in the network view.
- **Bars:** each bar is a ship's time alongside, from berthing to completion: actual, live estimate or plan. The dotted lead-in is its wait at anchorage. A bar is shaded in the product colour, darker for the part already done. Planned ships are outlined, delayed and paused ones outlined in amber, and completed ones grey.
- **Laytime:** the hairline under each bar is laytime. It shows the allowance the ship will use in grey and the part used so far darker. Past the end of laytime (the tick), demurrage shows in amber, solid up to now and dashed after. The bar's text gives laytime used against allowed, or demurrage accrued and its hourly rate once laytime is over. Totals for ships alongside, at anchor and demurrage accrued sit in the header. Figures are the same as in Insights, from `demurrage()` and `berthOccupancy()`.
- **Berth conflicts:** two calls whose time alongside overlaps at one berth are stacked in the row, with the overlap hatched in amber. An amber warning above the chart says which ships, for how long, and what to do (hold the later ship at anchor until the berth frees, or move it). Select a warning to bring its overlap into view.
- **Navigation:** select a ship to open its transfer. On a phone the chart scrolls sideways inside its card.

The **scheduling board** below it has a **Maintenance** lane for every terminal with that terminal's work orders. Select one to see the work order number, equipment, scope, status, when it goes out and when it returns.

## Insights

**Insights** (second item in the navigation) answers the questions a terminal manager asks every morning, for all fuel terminals at once, from the live simulation:

- **Stock cover.** A terminals × products grid of days of *sellable* stock: stock held for laboratory results, a receipt or a blend is not counted. Pick a cell to see the next 72 hours, drawn hour by hour. Inbound ships, pipeline and road receipts and blends become sellable about 6 hours after they finish. Tanks awaiting results release when the laboratory reports, and demand follows the time of day. The chart marks the first hour stock runs dry and shades the hours when demand cannot be met. **What-if:** delay any inbound ship that is not yet discharging by 12 or 24 hours and see what happens to cover.
- **Ships and demurrage.** Every ship at anchor or alongside, grouped by call, with laytime used against the charter allowance. Laytime runs from six hours after notice of readiness, or from berthing if that is earlier. Each ship shows demurrage accrued so far and the forecast at the finish, with the daily rate, plus berth occupancy over the last 24 hours.
- **Losses and gains.** Book stock against measured stock for each day of the last 30 days, per terminal, against a ±0.15 % tolerance. It also shows completed ship receipts against the bill of lading (±0.30 %).
- **Truck turnaround.** Gate in to gate out, split into waiting, loading and gate time, plus bay use, trucks loaded today, loading orders loaded against issued, and trucks turned away and why. It also shows trucks loaded per hour over the last 24 hours.

Demand rates, charter terms, demurrage rates, loss history and turn-away counts are simulated (seeded, so every device shows the same figures); connect them to the real systems as described below. The phone app shows the same insights on the Overview and under More → Insights.

## Performance and quality trends

**Performance** (after Insights in the navigation; "Metrics" when the rail is collapsed) follows the shell's scope: the whole network, or one terminal. It has three tabs, each with a headline strip, charts and tables that download as CSV (Excel opens them):

- **Money.** Every tank valued at a daily market price in the style of MOPS, in US$ and rupiah at the day's exchange rate. Throughput fees (Rp 16.8 a litre of throughput at every terminal; the superhub charges blending and filling tolls instead), operating and energy cost, demurrage from the laytime model, and losses and gains valued at the day's price give a margin per day and per kL, over 30 or 90 days. Terminals are ranked by margin; select one to see it alone.
- **Equipment and safety.** Pump vibration (mm/s, against the ISO 10816 zones) with running hours and the next service; meter factors at each proving against a ±0.25 % tolerance; API 653 external (5-year) and internal (10-year) tank inspections; open permits to work by type; near misses per month and days without a lost-time injury. Select any pump, meter, tank, permit or report for its history.
- **Energy and emissions.** Power by use (pumps, lighting, buildings) and steam for heating, which matters only at the superhub; CO₂e from grid factors per region and from gas-fired steam; CO₂e per kL handled; petrol vapour recovered at the truck gantries.

**Quality → Trends** shows per-batch results for every product at every terminal over 60 days (density at 15 °C, octane, sulphur, flash point, cetane, freezing point, viscosity), with this run's laboratory results as the latest points. Each property has an individuals chart: the average, control limits at three sigma from the moving range, and the specification limits. A batch beyond the limits, or seven in a row on one side of the average, flags the product as drifting; a recent batch outside specification flags it red. The phone app has the same under More → Performance and Quality → Quality trends.

Prices, exchange rates, commercial terms, equipment condition, permits, incidents, energy use and batch history before this run are simulated, seeded per day so every device shows the same figures. They are not plant data.

## Terminal workspace and the 3D bay view

The schematic has two views, switched above it. **Site plan** (the default) is a top-down map of the terminal: tanks drawn to their real diameter with a fill ring, placed where they really stand (see below), bunds, roads and the pipe rack, buildings, the truck queue and gate, a north arrow and a scale bar. **Process** is the control-room mimic drawn from the side. Its tank farm adapts to the tank count: up to about nine tanks a row, tall cylinders with a four-line tag; at ten to twelve (Surabaya) a compact centred tag that shows volume and status only where they fit whole; and from about thirteen tanks a row (Pulau Sambu, Vopak, Palembang, Makassar, Plumpang) each bund holds two ranks, the near rank beside the pipe rack and the far rank stepped back behind it, with shorter cylinders on one height scale and a three-line tag (id above; %, product and volume below). No tank label is cut short at the fitted zoom, and every tank keeps its own line to the headers. Both show the same live movements, valves, pumps and equipment, and both open the same inspector. Zoom goes from 40% (the whole site with room around it) to about 480%. **Present** takes the schematic full screen with large live figures: tank farm fill, stock, flow coming in and going out, live movements and ships discharging, with one live sentence about the area in view (what is flowing, at what rate, and when it finishes). It then tours every area on its own (Space pauses, → moves to the next area, Esc leaves). **Save image** downloads the current view as a PNG at twice the screen resolution. **Replay 24 h** opens a scrubber under the schematic: drag back through the last day, or press play to watch the whole day in about 16 seconds. Tanks show their level at that moment and the flows show the movements that were running then, over a line of the terminal's total stock. Tables and panels stay live, and **Back to live** returns. Zoom in to reveal instruments, closed valves and line sizes. The area buttons (each berth, each row of bunds, the pump house and blending, the gantry or hydrant, utilities) fly the view to that area. At that zoom a detail layer appears:
- **Jetty:** ESD stages, emergency release, ship and shore pressures, cargo temperature and density, and mooring loads.
- **Gantry bays:** plate, delivered and preset litres, and the earth, overfill, vapour and deadman permissives.
- **Pumps:** motor current and vibration.
- **Tanks:** standard volume, temperature, density and room to the high-high switch.
- **Filters:** pressure drop against the change limit.

**True site layouts.** Every terminal except IT Panjang (not mapped in OpenStreetMap) and the lubricant superhub uses the real site, mapped from OpenStreetMap. That covers Plumpang, Surabaya, Makassar, Biak, Boyolali, Pulau Sambu, Palembang, Balongan, Vopak Jakarta and the four aviation depots at Soekarno-Hatta, Juanda, Ngurah Rai and Kualanamu. Three are less certain, and the note on each plan says so:
- **Palembang:** a best-guess tank yard inside the Plaju refinery.
- **Balongan:** only the west-side terminal tanks of the farm; the rest is refinery storage.
- **Soekarno-Hatta:** the fuel farm placed by where its pipeline ends.

What the plan shows:
- **Tanks:** every tank on the map is modelled, standing where the real tank stands, at its real diameter, with true north on the arrow. The terminal's original tanks (and their story) take a compact group of the larger real tanks. Each remaining real tank joins the nearest bund on its side of the rack and stores what its nearest neighbour stores. That gives Plumpang 25 tanks, Surabaya 24, Makassar 28, Pulau Sambu 36 and Biak 11.
- **Cut and fold:** the farm is cut where its tanks are furthest apart and the pipe rack is drawn in that cut. A long strip such as Pulau Sambu is folded in two.
- **No drawn groupings:** tanks stand as they are on the map, without bund outlines (bunds still exist in the data). The area buttons read Upper and Lower tank farm, and the real site boundary is drawn where the cut allows.
- **Where the map is incomplete** (Plumpang has 11 mapped tanks, Boyolali only its boundary), the remaining tanks are placed on a fire-spaced grid beside the mapped ones.
- **Legibility:** tanks too small to read at the site's scale are drawn larger, and their neighbours eased apart.
- **What the plan states:** a note on the plan says which of these apply.

**Tank sizes.** Each modelled tank that stands on a mapped tank takes its capacity from that tank's real diameter: a shell height that grows with diameter (9 m on a small tank, 15 m on the largest), about 85 % of it usable, and the result scaled so the mapped tanks add up to the published site capacity where one exists. The modelled totals are Plumpang 324,400 kL (published 324,535), Surabaya 144,100 (144,000) and Pulau Sambu 320,200 (320,000). Stock keeps its fill, and a story parcel larger than its resized tank is cut to fit. These are rough figures, not tank tables.

**Gantry bays.** The filling sheds come from the same map: one at Plumpang (177 m, 30 bays), one at Surabaya (59 m, 11 bays) and three at Makassar (14 bays). Bays are estimated at one per ~140 m² of canopy (a 23 m truck in a 6 m lane). The site plan draws each shed in its real shape and arrangement, with every truck in its lane and its compartments filling. Trucks drive across a wide canopy and nose to tail down a narrow one. With many bays, the process view shows a compact grid, and the operations band lists the bays in use, then the idle ones on one line. Trucks load at a rate the storage supports (about ten days of cover), so a long shed is rarely full. Boyolali, Biak and Pulau Sambu have no shed on the map and keep their modelled bays. The 3D gantry view is built from the same sheds: each canopy at its real size, angle and place, one lane per bay, with trucks driving across a wide shed or along a narrow one (two lanes where it is 14 m wide). The overview looks in from a corner so a long shed recedes between the side panels.

Other terminals keep the generated grid layout.

At the aviation fuel terminals, the hydrant panel draws the real airport. Each apron is a row with one mark per stand (fuelling, aircraft on stand, or vacant), and the hydrant main branches only to the aprons it serves; the others are refueller aprons:
- **Soekarno-Hatta:** Terminal 1, 2 and 3 aprons on the hydrant; remote and cargo aprons by refueller.
- **Juanda:** Apron A at Terminal 2 on the hydrant since 2024; Apron B and cargo by refueller.
- **Ngurah Rai:** international and domestic aprons on the hydrant.
- **Kualanamu:** contact stands 12–15 and 26–33 plus the remote stands on the hydrant; cargo by refueller.

Terminals, apron and stand naming, hydrant coverage, dispenser fleets and supply routes follow public sources (Ngurah Rai is fed from Benoa port by pipeline; Kualanamu from the Pantai Labu tanker mooring). Stand counts marked "count est." are estimates; aircraft, uplifts and timing are simulated.

Each terminal page reads like a monitoring screen: the schematic, then a **live operations** band, then the tank table.

- **Truck gantry**: every bay with the truck in it, drawn side-on with its compartments filling in the product colour, the percentage loaded, minutes to departure and the plate. The header counts bays loading, trucks per hour, kL per hour, trucks today and the queue. An isolated bay shows its fault.
- **Truck journey**: the trip through the terminal as six stages: gate, weighbridge in, queue, bay, weighbridge out and exit. Each stage shows the trucks in it now and its average minutes, and the total is the turnaround (the same figure as Insights). One bar splits the turnaround by stage, amber for waiting and blue for loading. Bay and queue are the gantry's own trucks. The other stages hold the trucks that entered them within their average time at the gantry's live rate. Select a stage to list its trucks (plate, product, minutes in the stage, and when a queued truck gets a bay). Beside the list are trucks loaded per hour over the last 24 hours.
- **Road receipts**: the unloading bays (FAME and HEFA by road tanker, and road-fed products at road-fed terminals) with each tanker draining, the queue and the level of the tank being filled.
- **Berths**: the ship at each berth with its discharge rate, quantity and completion time.
- **Inline blender**: while a blend runs, the bio share (for example FAME in B40) against the recipe and its tolerance, with both component flows and the batch progress.

The schematic draws the same trucks in the gantry and in the road unloading bays of marine terminals.

**3D bay view.** Press a movement chip, a gantry bay, an unloading bay, a berth tile, a road or truck row on All ongoing transfers, or *Open 3D view* on a transfer (also in the phone app). The camera flies into a 3D scene of that transfer:

- **Gantry**: the whole canopy with every bay, trucks with see-through tanks so each compartment can be watched filling, top-loading arms swinging over the compartment being filled, trucks driving in and out as loads finish, and the queue lined up with plates and waiting times.
- **Road unloading**: tankers draining through hoses into the manifold, the unloading pump, strainer and meter, and the destination tank with its live level.
- **Jetty**: the tanker alongside with its particulars, the marine loading arm connected to the ship's manifold and product moving along the shore line.

The side panels carry the live figures as text: rate, trucks done and to go, queue and average wait, completion time, and for the selected truck its plate, haulier, loading order or purchase order, destination (an SPBU for dispatches, the tank for receipts), compartments, preset, metered gross volume, volume at 15 °C, temperature, density, VCF, flow, meter and seals, plus supplier, certificate and receipt sample for road receipts. Drag to orbit, scroll to zoom, click a truck or a bay button; Esc closes. Without WebGL the panels still show every figure.

Trucks, plates, hauliers, suppliers, loading orders, seals and SPBU numbers are made up for the simulation. They come from each transfer's id, so every device shows the same truck at the same bay at the same moment.

**3D tank view.** *View in 3D* in the tank inspector (next to Safety data sheet), in a superhub tank drawer, and on the phone's tank screens opens the tank in 3D, with a quarter of the shell cut away. It shows:
- **The product** at its live level in the product colour.
- **The roof** as it really is: a fixed cone, an internal floating deck, or an external floating roof riding on the product, with its rolling ladder.
- **The marks:** the high-level and operating-limit rings, and a level scale with a pointer.
- **The fittings:** the inlet and outlet nozzles with their valves, and the radar gauge on its still well.
- **Movements:** while the tank receives or dispatches, the line flows, a jet shows on the cut face and the level moves.
- **Temperature layers:** top, middle and bottom bands on the cut face for any tank with a temperature. Heated lube tanks also show their heating coils.

The HUD carries the tank id, product, volume against capacity, level, temperature, rate and the time to the high level or to the heel. The whole view updates every second. *Whole tank* swaps the cutaway for an x-ray shell. Drag to orbit, scroll to zoom; Esc closes it, and so does Back on the phone. The temperature layers are simulated around the tank's measured temperature.

## Wall mode

For a control-room TV. Open it from **Wall mode** in the user menu (beside Graphics and Activity log), or point the TV at `wall.html` (or `Terminal Network.dc.html#wall`); it uses the same sign-in as the console. It fills the screen and cycles on its own through these views:
1. **The network:** the 3D network map, which visits the busiest terminal and pulls back.
2. **Key figures:** network stock, flow coming in and going out, ships at berth, trucks loaded today, stock cover risks, and the lowest cover by terminal and product.
3. **Ships:** every berth from 6 hours ago to 30 hours ahead.
4. **The terminals:** every terminal's schematic, one per view and busiest first (ranked by product moving in and out right now). Each is cropped to its drawing so it fills the screen beside a column of figures: tank farm fill, flow in and out, transfers moving and trucks today.
5. **The aviation fuel terminals:** AFT Kualanamu, Soekarno-Hatta, Juanda and Ngurah Rai share one view, two by two, each with its name and four figures. It comes where the busiest of the four ranks.
6. **The lubricant superhub:** its site plan with output, dispatch, blending, filling lines and ships at berth, last in the cycle.

A strip at the bottom shows progress (the terminal views as one numbered group), and the clock gives WIB, WITA and WIT. Only the view on screen and the next one are drawn; the others are let go until their turn.

Keys: Space pauses or resumes, ← and → change view, F toggles full screen, Esc goes back to the console. Moving the mouse shows the same controls for a moment. `wall.html?dwell=30` holds every view for 30 seconds (the default is 15 to 20). Reduced motion swaps the crossfade for a cut, stops the map flying and stills the drawings. Light graphics applies as in the console. The layout scales with the screen, so it reads the same at 1920 × 1080 and at 3840 × 2160.

## Mobile app

`app/` is a phone app for the same live network, designed for one-handed use rather than squeezed from the console. How to open it:

- **On a phone:** open the site address (`https://<your-username>.github.io/terminal-network/`) or the console's own address; phones are sent to the app automatically. Add `?console` to either address to get the full console instead.
- **On a computer:** press **Phone view** in the console's top bar, or open `…/terminal-network/app/`. The app opens in a phone-sized frame, with a link back to the desktop console.
- **Install:** on Android use the install prompt; on iPhone use Share → Add to Home Screen (More → Add to Home Screen shows the steps).

- **Overview**: live transfers, quality holds, ships, truck loading, insights (stock-outs, demurrage, truck turnaround), stock by product, a terminal carousel, the superhub's output against plan, and live activity.
- **Terminals**: every site with its stock, tanks (level, high-level mark, receiving or dispatching), live and next transfers, berths, blends, samples and equipment. Each tank has a 24-hour level chart you can scrub with a finger.
- **Transfers**: live, scheduled and finished transfers by type and terminal, each with progress, flow, finish time and route.
- **More**: performance (money, equipment and safety, energy), quality samples with results and release or hold, quality trends, blending batches with their recipe, the superhub (areas, ships, tanks, blenders, lines, trucks, trains and ISO tanks), settings (light, dark or match the phone; motion; high contrast) and your role. Each terminal also has its site plan, the same top-down map as the console, with zoom and tap-a-tank.

It behaves like a native app: each tab keeps its own history, screens slide in and out, the phone's back button and an edge swipe go back, sheets drag down to close, and lists refresh with a pull. Add it to the home screen (Share → Add to Home Screen on iPhone, Install on Android) and it opens full screen and works offline.

## Safety data sheets

Every product, component, base oil, additive, grease material and finished lubricant has a safety data sheet summary (`sds.js`).
- **What it shows:** GHS pictograms, signal word and hazard statements, first aid, fire, spill response, protection and exposure, handling and storage, properties, transport (UN number, class, packing group) and disposal. At the top it shows where the product is held right now.
- **Where to open it, in the console:** the tank inspector, a transfer's header, a quality sample, the superhub's product and tank panels, or search. Search for "MSDS fame" or "sds diesel"; a query that asks for a safety sheet lists the sheets first.
- **Where to open it, in the app:** the Safety row on tank, transfer, sample and superhub tank screens.
- **PDF:** every sheet has **Download PDF** and **Open full sheet**. The PDF is the full 16-section safety data sheet in the GHS order, in English, on A4, with the red flame logo and "Issued for internal reference use only" in the header of every page (the logo is `assets/logo-sds.png`, a small copy of `assets/logo.png`). Its sections are identification; hazards (classes and categories, signal word, H and P statements, pictograms); composition with CAS numbers; first aid; fire-fighting; spills; handling and storage; exposure limits and PPE; properties; stability; toxicology; ecology; disposal; transport; regulations; and other information. Each page has a header and a "Page X of N" footer. The PDFs are in `sds/<code>.pdf` (222 products), listed in `sds/index.json`.
- **Rebuilding the PDFs:** after changing `sds.js`, `sds-doc.js` or the catalogue, run `npm run sds`. It uses Playwright's Chromium and takes a few seconds. To build only some codes, run `node tools/build-sds.mjs R92 MSX-15W40`. A data test fails if any product is missing its PDF.

The content is a typical GHS classification for each type of product: gasoline, diesel and its biodiesel blend, jet fuel, HEFA, FAME, base oils, zinc and zinc-free additive packages, lithium hydroxide and so on. It is not a supplier's sheet, and every sheet says to use the supplier's SDS for decisions.

## Shared actions

To share actions between every device, use a free Supabase project (or any PostgREST endpoint with the same API):
1. In the project's SQL editor, create the table and let the public key read and add rows, but never change or delete them:

   ```sql
   create table actions (id text primary key, run bigint not null, type text not null, payload jsonb, who text, at double precision, ts bigint not null, term text, label text);
   create index on actions (run, ts);
   alter table actions enable row level security;
   create policy "read actions" on actions for select using (true);
   create policy "add actions" on actions for insert with check (true);
   ```
2. In `sync-config.js`, set `SYNC = { url: 'https://YOUR-PROJECT.supabase.co', key: 'YOUR-ANON-KEY', table: 'actions' }`. The anon key is meant to be public; the policies above limit it to reading and adding actions.
3. Push. Every console and app on any device then sends its actions at once, queuing them while offline, and fetches the others' every 5 seconds. The activity log reads "Shared across devices".

The sign-in still runs in the browser, so this shares work between trusted people; it is not access control.

## Checking every control

- `npm test` runs the Playwright suite. It includes a sweep that taps every control on the app's main screens (`tests/sweep.js`).
- `npm run sweep` (`tools/console-sweep.cjs`) clicks every control on every console screen. It reports page errors, controls that change nothing and blank screens.
  - Options are environment variables: terminals, screens, role, theme and phone width.
  - Its last run covered 5 terminals × 11 screens, in dark, light and phone width, as an operator and a viewer.

## Graphics

The user menu (console) and More → Settings (app) have a **Graphics** setting: Auto, Full or Light.
- **Auto** (the default) picks Light for:
  - a software renderer;
  - an older integrated or mobile graphics chip;
  - a machine with 4 GB of memory or less, or 4 cores or fewer;
  - a page whose frames stay slow in its first seconds.
- **Light** removes the costly effects but keeps every figure on screen:
  - **Panels:** no background blur.
  - **Schematic:** no bloom glow on live flows and tanks, no halo, and flow pulses stand still. The arrowheads still show direction.
  - **3D views:** no shadows or antialiasing, at most 1× resolution and about 30 frames a second. The network map also drops its environment lighting and the rings around discharging ships.
- `gfx.js` holds the detection and the shared CSS.

## Sign-in

Everyone signs in before they see the console or the app. One sign-in covers both on the same browser. Without "Keep me signed in" a session lasts 12 hours (one shift); with it, 30 days. After five wrong passwords in a row, sign-in pauses for 30 seconds. **Sign out** is in the console's user menu (top right) and in the app under More → your name.

Each account has one role, and the role decides what that person can do:

| Role | Can |
|---|---|
| Shift supervisor | operate transfers and sign off the shift |
| Terminal operator | operate transfers |
| Quality officer | release or hold batches |
| Configuration admin | edit terminal configuration in the console |
| Executive management | monitor the whole network and the superhub: stock, transfers, quality and output, view only |
| Viewer | view only |

Starting accounts: `r.hakim` (shift supervisor), `a.nugroho` (operator), `s.wulandari` (quality officer), `t.prasetyo` (configuration admin), `management` (executive management) and `headoffice` (viewer). Their passwords were handed over separately and are not in this repository.

**Add a person or change a password.** Open `tools/password.html` on the site (for example `https://<your-username>.github.io/terminal-network/tools/password.html`), fill in the name, username, role and password, and copy the line it makes into `accounts.js` on GitHub (replace the person's old line to change a password; delete a line to remove someone). Commit, and the change is live in about a minute. `accounts.js` keeps only a random salt and a PBKDF2-SHA-256 hash (600,000 rounds) per person, never the password.

**What this protects, and what it does not.** The site is static files on GitHub Pages with no server, so the password check runs in the browser. It keeps people out of the screens, but anyone technical can still read the files directly, and while the repository is public its code is visible on GitHub. The data here is simulated, so that is fine for a demonstration. Before connecting real operational data, put the site behind real access control, for example:

- **Cloudflare Access** (free for small teams): serve the site on your own domain through Cloudflare and allow only listed email addresses; Cloudflare checks every request before any file is sent.
- **A private host with sign-in**, such as Netlify or Vercel password protection, or an internal web server behind the company's single sign-on.
- Make the repository **private** so the code and the accounts file are not public (GitHub Pages from a private repository needs a paid GitHub plan, and the published site is still public unless you use GitHub Enterprise).

## Lubricant superhub

**Lubricant Superhub Maiza Lubrika** (Kendal, Jawa Tengah) is a simulated lubricant plant. Choose it in the terminal selector, or on the Network map, to open its own workspace instead of the tank schematic. Blending and Quality also open the superhub tabs for this terminal.

**Plant.** 2.0 Mt per year nameplate, planned at full capacity (5,479 t a day). It makes 84 products in 169 grades and 13 families, from engine oils to turbine, hydraulic and gear oils and greases. Everything is blended in house. The site is also a base-oil hub: about 6,000 t a day of base oil is re-exported by tanker, barge, ISO tank and road tanker, and about 3,000 t a day of packed lubricants from other plants passes through its cross-dock.

The site has:

- 9 jetties, for import, coastal and re-export tankers, an additive berth, barges and two container-feeder quays;
- base-oil, additive and finished-product tank farms with 153 tanks;
- 3 in-line blenders, 10 automated and 10 simple batch blenders, and a grease plant with contactors, kettles and hoppers;
- 18 packaging lines, 14 drum-filling lines and 2 IBC lines (34 in all), with blow moulding for bottles and cans;
- a high-bay warehouse and a drum store, 140 truck bays and a gate with a 220-truck park;
- 18 ISO-tank crane positions, 4 wash bays and a 250-slot ISO yard with heating points; every ISO tank is an IMO T11 portable tank coded SJIU with a random serial and its ISO 6346 check digit;
- 4 rail cranes on three tracks and seven trains a day (three Jakarta and three Surabaya liners and a base-oil ISO shuttle), a container yard and a container-stuffing hall;
- a QC laboratory with 24 test streams.

**Simulation.** Input and output run around the clock in 5-minute steps:

- ships, trains, ISO tanks and road tankers bring in base oils and additives (Group I also comes by road tanker from the refinery);
- receipts are sampled and released;
- blends start when stock runs low, pass in-process and release tests, and fill dedicated tanks or swing tanks;
- filling lines run work orders by warehouse cover, with changeovers, breaks, jams and faults;
- product and re-exported base oil leave by road, rail, feeder, coastal tanker and barge, seven days a week.

Weather, grid outages and equipment faults show in the events list. The run is deterministic: the plant is in the same state however often the page refreshes.

**Workspace.** The tabs are Site plan, Marine, Tank farms, Blending, Filling, Warehouse & gate, ISO & rail, Quality lab, Products and Events. Press any box on the site plan to open its details: a tank, blender, kettle, hopper, filling line, stacker crane, truck bay, ISO crane, ISO tank or yard slot, wash bay, rail track or crane, jetty or ship. Press a zone to zoom into it (see below); press any tile, row or equipment chip in the tabs. These include tank level history, batch steps and recipe, line OEE and work orders, lab results, truck and ISO-tank status, and product stock and cover.

**Zone drill-down.** Pressing any zone on the site plan flies the view into it (about 600 ms, instant with reduced motion) and a detailed schematic of that area, drawn from the live simulation, takes the overview's place. A breadcrumb (Site plan / zone) and Back, or Esc, return to the whole plan; Zone details opens the area's summary, and the zone drawer (from the phone's zone cards or a free jetty tile) has Zoom into zone. Every item in a detail opens its drawer.

- **Blend halls**: each blender as a vessel with its agitator, the base-oil and additive feeds with valves, meters and the dosing skid, the batch in progress with each recipe component's share charged, the outlet valve and the product header; the tanks feeding the halls and the tanks receiving blends.
- **Filling halls**: each line as its stations (depalletiser, filler heads, capper, labeller, checkweigher, case packer, palletiser) with packs moving at the live speed, OEE, units against the order, the SKU, and the station where a stop sits.
- **Tank farms** (base oil, additives, finished products): every tank side-on with level, temperature, product and quality, its nozzle and valve into the header of the stream it is on (marine, ISO and road, to or from the blend halls and filling), pumps on the outgoing headers; stock and cover by material.
- **Warehouse and docks**: the ten aisles with their stacker cranes moving, rack fill, the drum and IBC store, the gate and truck park, and every dispatch dock with its truck loading.
- **Marine**: each jetty head with its loading arms or hoses, the ship alongside with its cargo tanks filled with what is aboard, the trestle line and the quay pipe rack, flow when pumping.
- **ISO and rail**: the 18 crane positions with their ISO tanks and hoses, the yard's 250 slots, wash bays, the three tracks with their trains and the rail gantries, and the container yard.
- **Grease plant**: the thickener hoppers (lithium hydroxide, 12-HSA and the rest) with their stock, thermal-oil heaters, contactors and open kettles and the six finishing kettles each with a stage strip (charge, saponify, dehydrate, cut back and cool, additives, mill), homogenisers and deaerators, the four hoppers, and the hall G fill-off lines.
- **Quality lab**: every instrument bench with its units in and out of service, the day's turnaround figures, and the samples queued, in test and reported.
- **Utilities**: steam boilers and consumers, the grid incomer, the 20 kV ring and the gensets, compressors and nitrogen, the fire water jockey and main pumps, tanks and foam, and drainage through the oily water separator to treatment.
- **Gate & truck park**: the queue on the approach road, gate-in and gate-out lanes, the eight weighbridges, the trucks passing through and the 220-stall park with the parked trucks.
- **Bulk & receiving bays**: tanker loading and discharge bays with each tanker's compartments, its valve and the tank it is flowing to or from, and the materials receiving bays.
- **Container stuffing**: the 28 bays with each box's pallets, the forklifts shuttling to them, and the boxes staged by destination.

Plant equipment the simulation does not keep a record of (boilers, gensets, compressors, fire pumps, the separator, gate lanes and weighbridges, forklifts, thickener hoppers) is derived from the live state it depends on and opens a small equipment drawer. On a phone the drilled zone is a list of compact cards with the same live figures, each opening its drawer; a List / Schematic switch shows the full schematic, which scrolls sideways.

**3D.** The blend halls, the filling halls, the warehouse and marine have View in 3D (`hub3d.js`, loaded the first time it is used): a blend hall with its vessels through the operators' platform, agitators turning and levels live; a filling line with packs running at the line's speed and stack lights showing a stop; the high-bay store with every stacker crane running jobs; a jetty with the ship loading or discharging, its draft following what is aboard. A pill bar switches hall, line or jetty; Esc or the close button leaves. Light graphics drop antialiasing and shadows, cap the resolution at 1x and the frame rate near 30; reduced motion stills the animation.

**Safety data sheets.** Tank, product grade, batch, grease hopper and ISO-tank drawers show Safety data sheet when the shell provides `ctx.openSds`; it is called with the product or component code.

Recipes, additive treat rates and test results are assumptions made for the simulation. They are not product disclosures or plant data.

## Voice

Ask the network a question out loud, or type it: the typed box does exactly what speech does. The understanding is our own parser and a small trained model, and the optional accurate speech engine (Whisper) runs in the browser too. Nothing is sent to a language model or a cloud AI service. The only downloads are the speech model's files, once, from huggingface.co and the transformers.js library from jsDelivr; the browser's own recogniser may use its maker's service.

**Where.** Console: the mic beside the user menu, or press **V** (tap to open or close, hold to talk). It doesn't clash with **/**, which still opens search, and keys are ignored while you type. Wall: **M** turns the mic on and off (off by default). An optional "Hey Terminal" wake phrase is in its settings (right-click the mic). Answers appear as a large caption, and voice drives the cycle: "next view", "go back", "pause", "resume", "show the ships", "how's Surabaya" jumps to that terminal. Phone: the mic in the header and **Ask by voice** in More open a bottom sheet. Settings (in the panel's gear, the console's user menu and the phone's Settings) hold **Speak answers** (on by default) and the voice, kept in this browser.

**What it answers.** Every figure comes from the live modules (`data.js`, `sim/world.js`, `sim/perf.js`, `insights.js`), exact on screen and rounded when spoken, with times in the terminal's local time.
- Status of a terminal or the superhub, and the network brief (on the wall it flies through the terminals it mentions).
- Stock, fill, room left, capacity, cover and what runs out first; flows in and out, throughput, trucks and turnaround.
- Ships: alongside, arriving, where a ship is and whether it is late; berth occupancy and demurrage.
- Money, energy and emissions: fees, margin, cost, stock value, losses and gains, energy, CO₂ per kilolitre, steam at the superhub.
- Weather and berth closures, fuel stations running low, quality, equipment, alarms and safety, the dollar rate, running blends and local time.
- What if (a ship late, a gantry or pipeline out, a storm, a berth closed, demand up), using the scenario planner, with an offer to open it.
- Open any page, terminal, tank or 3D view. A report opens but never prints by itself: it offers **Print or save PDF**.
- Questions combine: metric × terminal × product × time window, with compare ("Jakarta versus Surabaya"), rank ("top 3 busiest this week"), count and thresholds ("how many terminals are above 90 % full"), trends ("is margin trending up") and why ("why is cover low at Makassar").
- Follow-ups carry on from the last question: "what about Surabaya", "and diesel?", "is it late", "why", "tell me more", and yes or no to an offer.
- When it doesn't understand, it says so and shows the three closest questions it knows; when two readings are close, it asks which one you mean. Greetings and thanks work in Bahasa Indonesia too; questions in Bahasa are only partly understood.

**Listening.** The assistant decides when a question is over, not the browser: recognition runs continuously and the question ends after 1.5 seconds of quiet following the last word (15 seconds at most, 8 if nothing is said). A pause mid-sentence doesn't cut it off. When the browser's engine stops by itself (Chrome after a pause, Safari at random), it is restarted without a gap and what it heard is kept; Safari's habit of re-sending the whole sentence is merged so nothing is said twice; an engine that fails over and over gives up with a one-line note instead of looping. Holding **V** keeps listening for as long as it is held. A soft tone plays when the mic opens (Start sound, on by default) and the mic button lights at once. A five-bar level meter in the panel and on the wall's mic indicator shows that sound is getting through; it reads the microphone through one `getUserMedia` stream with echo cancellation, noise suppression and automatic gain. On iPhone and iPad no stream may run beside Safari's recogniser, so there the meter follows the recogniser's sound events instead.

**Speech engines.** Settings → Speech engine:
- **Automatic** (default): Accurate once the model is in this browser, Fast until then. The first time the mic is used on Wi-Fi or a wired connection (never on a metered or data-saver connection), the model downloads in the background while Fast answers; a line shows "Downloading the speech model, 42%".
- **Accurate (on this device)**: Whisper base (`onnx-community/whisper-base`, 8-bit) through transformers.js 3.8.1, about 77 MB on first use (about 95 MB where WebGPU runs the encoder in 16-bit floats), then from the browser's cache. It runs in a Web Worker on WebGPU where there is one, else WebAssembly, and your audio never leaves the device. It hears the question as 16 kHz audio, is given the network's names as context ("How much RON 92, Pertamax … is at Plumpang, Surabaya, Makassar …?"), and shows **Transcribing…** for a second or two after you stop. While you speak, the browser's recogniser still shows live words where there is one; at the end, if the browser's reading is sure, every name in it matches exactly and every word is one the assistant knows, it answers at once; otherwise Whisper reads the audio (a few seconds on most devices), its reading goes first among the alternatives and the parser picks the one that fits the network. If the download fails, the browser's recogniser is used and a note says so. **Download now** fetches it ahead of time.
- **Fast (browser)**: the browser's own recogniser only. Names are less reliable.

**Recognition language.** English (US) by default; English (UK, Australia, India, Singapore) and Bahasa Indonesia are offered. For English spoken with an Indonesian accent, English (Singapore) or English (India) often hears the place names better, and the panel suggests Singapore when the browser's languages include Indonesian.

**Recognition.** The speech engines' alternatives (up to six from the browser, plus Whisper's reading) are rescored against the network, so "how is so rabaya doing" loses to "how is Surabaya doing". A phonetic correction layer repairs misheard names and products ("suck arnold hatter" → Soekarno-Hatta, "bally ongan" → Balongan, "be forty" → B40, "heifer" → HEFA, "Bioch" → Biak), with generated variants for the confusions engines make with these names (oe/u, k/c, j/y, au/ow, b/p, split syllables), and leaves ordinary words alone. Speaking: answers are split into sentences, figures are said the way people say them ("about 88 thousand kilolitres", "4:40 this afternoon", "tank seven"), the most natural installed voice is chosen, and anything you say or press stops it.

**Browsers.** Chrome and Edge (desktop and Android): browser recogniser plus Accurate. Safari on Mac: the same. Safari on iPhone and iPad: the browser recogniser for live words; with Accurate the audio is recorded for Whisper instead (iOS lets only one of them have the microphone), so words appear when you stop. Firefox has no speech recognition: the mic uses Accurate only, after its download, and until then the typed box. The wall (a desktop browser on a TV) works like Chrome. Speech out works in every current browser. A blocked microphone or a recognition error is explained in one line.

**Measuring it.** `tools/voice-asr/` measures recognition on spoken audio: `bench.mjs` reads 80 network questions, `synth.py` speaks them with six Piper voices (one of them an Indonesian voice reading English) at three speeds, clean and in a noisy, echoing room, and `bench.mjs run` transcribes them with Whisper base and small (int8 ONNX, Node) with and without the names prompt, then scores word error rate, names heard right, and the parser's intent and slots with and without correction. Setup is in the file's header; the audio and models stay out of the repository (`tools/voice-asr/work/`, git-ignored). On the 160 clips, Whisper base with the prompt and correction gets intent and slots right on 76 % (82 % on the English voices, 46 % on the Indonesian one); without the prompt, 54 %.

**The model.** `node tools/voice-corpus.mjs` writes about 100,000 distinct questions (397 templates × synonyms × terminals, products, ships and time windows, with fillers and speech-engine noise) to `tools/voice-corpus/` (git-ignored), split 80/10/10 into train, dev and test, with 51 templates held out entirely. `node tools/voice-train.mjs` trains a softmax classifier over 54 intents (FTRL-Proximal with L1, so most weights are zero) and writes `voice-model.json` (about 350 KB, 97 KB compressed), the only part that ships; the service worker precaches it. `node tools/voice-eval.mjs` reports intent, slot and exact-match accuracy on the test split, the held-out templates and the noisy subset (`--fails` lists the misses). After changing `voice-nlu.js`, retrain.

## Connecting live data

All readings come from `data.js`. Replace its contents with values from the terminal data service (same shapes: terminals → tanks, transfers, samples, exceptions) when the sensor feed is available. Then drop the simulation in `tick()`.

Open the files through a web server (GitHub Pages, or `npx serve` locally). Opening them directly from disk blocks the module loading some browsers require.
