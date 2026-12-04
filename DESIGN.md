# Design

<!-- impeccable:design-schema 1 -->

Tesla-app aesthetic for an operations product: one living subject in the
centre, state in large quiet numerals, everything a tap away. Dark by
default; a light theme mirrors it. Applies to the desktop console (shell
+ every page), the phone app (`app/`), and both sign-in pages.

## Themes & tokens

Two themes, dark default. Tokens are CSS custom properties, defined per
`[data-theme]`: in the console shell's `<style>` (`Terminal Network.dc.html`),
in `app/app.css`, and inline in `login.html`. Every page renders inside the
shell, so its theme block reaches all `*.dc.html` pages.

- **Dark** — ground `#0a0b0d` (app `#000`), cards `#141619` / lifted `#1c1f23`,
  hairlines `#2a2e34`, ink `#f4f5f6`, secondary `#c3c7cd` / `#8c929a`.
- **Light** — ground `#f4f4f4`, cards `#ffffff`, hairlines `#e1e1e3`,
  ink `#171a20`.
- **Accent** — one electric blue, `#3e6ae1` (dark `#5f87f2`), for action,
  selection and the inbound flow. No second brand hue.
- **Status** — `--crit` red, `--warn` amber, `--ok` green; used only where
  they carry meaning (alarms, holds, states). Red stays reserved for critical.

## Type

**Hanken Grotesk** (300/400/500/600), self-described everywhere via `--fsans`
`--fnum` `--fid` (one family for text, numbers and ids). Tabular numerals
throughout. Headline figures are large and **light (300)** with tight
tracking (`-0.03em`), the Tesla range-readout voice; labels are 500; body 400.
Headings 500, `letter-spacing: -0.02em`.

## Shape & chrome

- Radius scale: cards `--r-p: 16px`, controls `--r-c: 8px`, flow core 24px,
  pills/inputs 99px. (Was square, `border-radius: 0`.)
- Console rail: solid black, borderless, a 3px blue marker on the active item.
- Top bar: no border, controls are filled pill buttons; menus are rounded
  with soft offset shadows.
- Browser surfaces themed from the palette: selection, caret, scrollbars,
  custom select chevrons.

## Signature: the live flow stage

`data.js` → `networkFlow()` (model) + `flowStage()` (renderer) + `FLOW_CSS`,
shared by the console Network page and the app Overview. The Powerwall
energy-flow move: inbound lanes (sea / pipeline / road) curve into a central
storage readout (big numeral + battery fill bar + blending rate), outbound
lanes (road / aviation / pipeline) curve out. Pipe width follows each lane's
share of the largest flow; travelling pulses run at a speed set by the live
rate (blue inbound, ink outbound). Tapping a lane or the core opens its
records. Horizontal on the console, vertical on the phone. Honours the
reduced-motion toggle.

## Components

- Console KPI tiles and page cards: `--surf` on a hairline, `--r-p`, large
  thin figure, blue hover border, 2px top accent bar when active.
- Phone: `.stat`, `.card`, `.grp` rows, round quick-control row (`.qrow`/`.q`),
  status line (`.statusline`); buttons are pills.
- Sign-in: filled inputs, blue pill submit, split layout with an animated
  flow-line motif on the brand side (no live data before sign-in).

## Live operations band (ops-panels.js)

Below the terminal schematic. Panels on `--surf`, `--r-p`; tiles on `--surf2` with 12px radius, blue inset ring on hover. Gantry tiles draw a side-on tanker (SVG) whose compartments fill bottom-up in the product colour; a status dot per tile (green loading, blue busy, amber stopped, red isolated). Headline figures 22px light. The blend monitor is a horizontal gauge: track, green tolerance band, setpoint tick, needle.

**Truck journey** (below the gantry): six stage tiles in one row (three by two below 640 px of panel), each with a 3px stage tick, a 12.5px label, a 22px light count and the average minutes. A thin chevron joins the stages. Above them a 6px bar splits the turnaround by stage: amber for waiting, blue for loading, grey for gate and weighbridge (the Insights convention). A selected stage gets the blue inset ring and opens a list of its trucks on hairline rows, with a 24-bar hourly sparkline in one accent hue beside it, the current hour solid.

## Ship schedule (Scheduling.dc.html)

A berth Gantt on `--surf` over four days. A fixed label column holds terminal group rows on `--surf2` and berth rows; the time track scrolls sideways inside the card, never the page. The axis has day labels (600) and 6-hourly ticks, with "Now" in accent on its own line above them, and a 2px accent now line with the past faintly shaded. Bars are 30px with 8px radius and a 3px inset stripe in the product colour. A live bar is shaded in the product colour, 40% for the part done and 16% for the part to go. Planned bars are outlined in `--ink4`, delayed and paused ones in `--warn`, completed ones `--surf3`. Ship names stay pinned to the visible edge while the bar scrolls. A dotted `--ink4` lead-in is the wait at anchorage. Under each bar a 2px laytime hairline shows the allowance (ink 16%), the part used (`--ink3`) and demurrage (4px `--warn`, dashed when projected), with a tick at the end of laytime. Overlapping calls stack into lanes; the overlap is a hatched amber box with its duration above, and the warning cards above the chart use `--warnSoft` with an amber edge. Red is not used: a berth conflict needs a decision but is not an alarm.

## 3D bay view (bay3d.js)

Three.js scene in a full-screen overlay, the Tesla configurator idiom: dark studio (`#08090b`, light theme `#e9eaec`), ACES tone mapping, room-environment reflections, one key light with soft shadows and a cool rim light. Trucks: white clear-coated cabs, see-through metallic tanks (opacity ~0.26) with one liquid body per compartment clipped at the live level (volume converted to level for a horizontal cylinder). The canopy roof fades to x-ray when the camera rises above it. Product flow is a moving pulse texture in the product colour. HUD: translucent panels (`rgba(14,15,18,.78)` with blur, for legibility over a live scene), 40px light numerals, a truck card with compartment cells, pill bay selector at the bottom; floating labels track bays and trucks. Camera flies in on open (2.6 s ease) and between bays (1.3 s); reduced motion cuts both.

## 3D tank view (tank3d.js)

The bay3d idiom for one storage tank: full-screen overlay, dark studio (`#07080a`, light theme `#e9eaec`), ACES tone mapping, room-environment light, a key light with soft shadows, a cool rim light and a fill light into the cut. The shell is cut away by a quarter (or shown whole as x-ray at opacity 0.2), its inside a darker grey than the outside so depth reads at once. The product sits at the live level in the product colour; its two cut faces carry the temperature layers as a vertical gradient (warmer is a little lighter, a hairline between bands) with labelled bands. Roofs are the real type: a fixed cone with rafters, an internal floating deck under a cone, or an open top with a pontoon deck, rim seal, legs and rolling ladder that ride on the product. Structure stays steel grey; colour is product (liquid, open valves, flowing lines with moving pulses, the jet on the cut face) and state (amber high-level ring and tick, red once reached; light grey operating limit). A level scale stands at the cut edge with a pointer and a "6.74 m" chip. HUD: 40px light numerals on the left (level, volume, temperature, rate, time to high level or heel), a card on the right, Cutaway / Whole tank pills at the bottom; HTML labels hide behind the HUD. Phone: the figures become a 3-column panel above the pills and long label text drops to the number. Reduced motion: no flight or pulses, the level jumps. Light graphics: no antialiasing or shadows, pixel ratio 1, about 30 fps.

## Wall mode (wall.js)

A control-room screen, not a page to operate: black field, no menus, the red flame and the view's title top left, the clock top right (WIB as a 48px light numeral, WITA and WIT beside the date). Everything is in rem on a root size that follows the screen (16px at 1080p, 32px at 4K, 12px at 1440 × 900), so it reads the same across the room and nothing drops below 11px. Views: the 3D network map in Present style with three large figures, key figures as unboxed numerals over hairlines (stock at 128px), a berth timeline (bars in the product colour, the pumped share darker, scheduled ships outlined, anchorage waits as a dotted line, a blue now line), then every terminal's schematic, busiest first. A terminal view crops the schematic's view box to its drawn content (getBBox, an 8-unit margin) so it fills the screen at about 1:1 beside a 240px column of figures over hairlines (48px light numerals); the four aviation fuel terminals share one view, two by two, each drawing with a 160px column holding its name (breaking at the space, never the hyphen) and four 28px figures; the superhub shows its site plan with the same column. Only the view on screen and the next are mounted. Views crossfade over 0.9 s and a segmented strip at the bottom fills with the dwell; the terminal views form one group labelled "Terminals · 4 of 12" with short unlabelled segments; reduced motion cuts. A mouse move shows a pill of round controls that hides again after 2.6 s.

## Voice panel (voice-ui.js)

One component on three surfaces, on the same theme tokens (the panel sets `data-theme` on itself, so it follows light, dark and high contrast). Console: a 392px popover under the round mic button in the top bar, on `--surf` with a hairline border and the menu shadow; Esc or the close button dismisses it. Phone: the same content embedded in the app's bottom sheet, without its own close button. Wall: no panel, only a pill indicator under the clock ("Mic on · press M to stop") and a caption.
- **Head:** a 48px round mic (filled accent while listening, with a soft pulse ring that holds still under reduced motion), a two-line status (14 / 500 line, 12px quiet hint in `ink3`), then gear and close as quiet icon buttons.
- **Turn:** "You asked: …" in `ink3` (the heard text in `ink`), a 15 / 500 lead sentence, then exact figures as 13px rows in `ink2` with tabular numerals (numbered when ranked). Speech says the same thing rounded; the screen keeps the exact number.
- **Chips:** pill buttons (12.5px, hairline border); the offer chip ("Open IT Juanda", "Print or save PDF") is outlined in the accent and comes first. Three suggestions when it doesn't understand.
- **Typed box:** always present, a 40px pill input on `--surf2` with a round send button in `ink`; Enter sends.
- **States:** listening shows interim words live in the status; no recognition support disables the mic with one plain line; a blocked mic or an error says what to do in one line, never a dialog.
- **Wall caption:** bottom centre above the progress strip, up to 70rem wide, a near-opaque `--surf` card with a 1.2rem radius, the heard words in quotes at 1.15rem `ink3`, the answer at 2rem / 500 with balanced lines. It fades out after a few seconds.
- No kickers or eyebrow labels; nothing below 11px.

## Superhub zone drill-down (superhub-ui.js)

Pressing a zone of the superhub site plan flies the SVG view box into it (600 ms cubic ease, cut with reduced motion) and a detail layer fades in over the drilled view, replacing the zone's overview glyphs; the overview stays underneath, inert. Each detail is drawn in a 1200 × 800 frame scaled into the view box and shown at no less than 1200 px wide (the plan scrolls sideways on narrow screens), so detail units are about screen pixels and no text is below 11. While drilled, the workspace header drops its headline figures; a breadcrumb bar (round back button, "Site plan / zone", the zone's three or four figures as 20px light numerals, Zone details and a filled View in 3D) sits above the plan. Esc closes a drawer first, then leaves the zone.
- Same ISA-101 discipline as the schematic: graphite field with a faint 20-unit dot grid, structure grey, product colour only where product is (liquid at the live level with a 1.6px surface line, flowing pipes with moving pulses, cargo tanks, packs on a conveyor), state colour only for state (amber waiting, red fault; a stopped station gets a state-coloured outline and dot).
- Bow-tie valves filled in the product colour when open, outline when closed; pumps as circles with their discharge arrow; meters as a circle with a slash. Quality not yet released is a dashed shell and hatched liquid, the same convention as the plan's dashed ring.
- Labels: ids 11.5–12.5 / 500, states 11 in the state colour, quiet context 11 in `mute`, headline figures 20–28 light. Sections are 13 / 500 with an 11.5 quiet note, no kickers.
- Stage strips (grease kettles): one 5px segment per step sized by its minutes, done steps grey, the current one filling in the product colour.
- Finished-product tanks show the short grade on two lines, product stem then grade (SAE, ISO VG and NLGI grades stay whole); a name that is a little too long gets -0.5px tracking before it is ever cut.
- Phone (below 760 px): the drilled zone is a single column of the workspace's compact tiles grouped in sections, with a List / Schematic switch in the breadcrumb bar.

## Superhub 3D (hub3d.js)

The bay3d idiom applied to the superhub: full-screen overlay, dark studio (`#060708`, light theme `#e9eaec`), ACES tone mapping, room-environment light, one key light with soft shadows and a cool rim light, HTML labels that hide behind the HUD, 40px light HUD numerals, a pill selector at the bottom. Structure stays calm graphite and stainless; colour is the product (vessel liquid behind a see-through stainless shell, pipe flow, packs, cargo) and state (stack lights, a faulted crane turns red). Machinery yellow is kept to stacker-crane masts and handrails. Roofs and the near columns of the blend hall fade to x-ray when the camera rises above or comes in front of them. Light graphics: no antialiasing or shadows, pixel ratio 1, about 30 fps, no backdrop blur. Reduced motion stills agitators, conveyors, cranes, water and the camera flights.

## 3D network map (netmap3d.js)

The Network page's first panel: the archipelago as low extruded graphite land (light theme: white) on a flat sea that fades into the panel at the edges, a faint 5° graticule, ACES tone mapping and room-environment light. ISA-101 discipline: structure (pads, tank shells, pipelines, lanes, hulls) is grey; colour is only the accent blue of tank fill and selection, the product colour of live flows, and amber for a restricted terminal. Terminal pads shrink as the camera comes in and spread apart where sites crowd, with a fine leader to the true place. Labels are HTML chip buttons (11.5px, 13px in Present; 11px in crowded clusters) placed beside the pad, or out along a hairline leader into free space where pads crowd, never overlapping; the focused chip gets the accent focus ring. A map card (a bottom corner chosen with the camera fit so it covers no land or terminal) repeats the selected terminal's fill as a 30px light numeral with one live sentence. **Present** follows the schematic's: full screen, 40px light figures under theme-aware scrims, a caption sentence, progress dots, a tour that glides terminal to terminal.

**Living map layers (netmap-world.js).** The same discipline holds for everything that moves. Ships under way are grey hulls with a grey trail that fades into the sea; a hull turns amber only when its berths are closed for weather. Fuel stations are grey dots that turn amber when running low and red when dry; road tankers are small grey boxes on the left side of the road. Roads are hairlines that only brighten as the camera comes in, and stations and trucks appear only at terminal zoom, so the network view stays as calm as before. Night is an underlay: a translucent shade (about 30% in dark, 17% in light) with a faint dusk band, and warm point lights at terminals, jetties, ships and stations. Weather is quiet: soft blue-grey rain cells with slanted streaks and thin wind streaks, never saturated and always below the labels. A picked ship or station gets the accent ring, and a ship also gets a dashed accent route ahead. The voyage and station cards reuse the map card (30px light numeral, plain sentences, one link); simulated positions are said to be simulated. Light graphics drops the wind streaks and the turning of the rain cells, and moves ships every 4 s instead of every second; reduced motion also hides the wind streaks and moves ships every 4 s.

## Insights (insights.js)

A management page on the same tokens. The headline strip is unboxed: a 2px top rule in the state colour, a 30px light numeral and one plain sentence. The stock-cover grid uses cells on `--surf2` with 8px radius, and only risk tints them (`--critSoft`, `--warnSoft`). The number and a word carry the meaning, with a legend under the grid. Charts follow the dataviz rules: one series in the product colour, recessive grid, a dashed one-day-of-demand line, a crosshair tooltip, and stock-out hours shaded in `--critSoft`. Laytime bars show used time solid, projected time hatched and the allowance as a tick. Loss and gain sparklines are bars from zero inside a shaded tolerance band, with red only outside it. Truck turnaround uses amber for waiting, blue for loading and grey for the gate. The hourly heatmap runs from `--surf2` to `--acc` in one hue. Layout reflows with container queries at 1180, 980 and 680 px.

## Performance and quality trends (perf-ui.js)

Same page grammar as Insights: an unboxed headline strip (2px top rule in the state colour, 30px light numeral, one plain sentence), section headings with one line of explanation, cards on `--surf` with the `--pBd` border, and tables as rows of buttons that open a sticky detail panel. Charts are plain SVG built by shared functions, so the console and the phone draw the same marks: bars from zero with a 2px gap, a 2px line with a crosshair, a recessive grid, and one series in `--acc` or the product colour. Energy by use is the one categorical palette, validated for colour vision deficiency: pumps `--acc`, lighting teal (`#008f74`, dark `#00a888`), heating violet (`#6a4ce2`, dark `#9887ef`) and other plant `--ink4`. Amber is kept for state only. Status uses a dot and a word, and red only when something is out of specification, overdue or in the act zone. The control chart draws batches as hollow dots, this run's laboratory results in accent, flagged batches in amber, out of specification in red, control limits dashed and specification solid. A specification limit far from the process is pinned to the plot edge with its value, so the process stays readable. The vibration chart shades the ISO watch and act zones in `--warnSoft` and `--critSoft`, and the meter chart shades the tolerance band in `--surf2`. Container queries reflow the layout at 1240, 980 and 720 px.

## Terminal schematic (schematic.js)

An operator overview mimic in the console's world, following the ISA-101 discipline: a graphite field with a faint dot grid, grey for anything normal, and colour only for product identity and state.
- **Layout:** the plant reads left to right as product moves. Jetty, pipeline or road comes first, then metering and the receipt manifold, then two rows of bunds around the double-walled receipt and dispatch headers, then the dispatch manifold, the pump house and the outlets. Utilities run along the bottom.
- **Tanks:** upright cylinders with their real roof (cone, dome, internal or external floating deck riding the level, rolling ladder), a radar gauge, and a high-level mark plus a separate high-high switch mark that turns red when reached. The liquid is shaded across the cylinder.
- **Live state:** a bow-tie valve on every nozzle, filled in the product colour when on a live route. Each movement flows in its product colour with a soft glow and an arrowhead into its destination; the selected one is blue with a halo. Pumps turn while running.
- **Areas:** jetty head with dolphins, mooring lines and a marine loading arm bank; meter skids with a prover; pig traps and an inlet station; a gantry with batch controllers, vapour recovery and additive injection; a blend skid with ratio control. Aviation terminals get filter water separators, a microfilter and the hydrant loop with pit valves.
- **Site plan (default) and Process views.** The site plan is a top-down map:
  - **Tanks** are drawn to their real diameter on one scale per terminal. Each roof is drawn by type (floating deck and pontoon with the rolling ladder, cone-roof spokes and vent, dome highlight). Fill is a ring in the product colour from twelve o'clock, dashed while held for quality, with the high-level and high-high marks on the ring; the live % is a light numeral in the centre.
  - **Bunds** are grid cells sized for fire spacing, with a double wall, low intermediate walls and stair crossings. A perimeter road hugs them, and roads run between bunds.
  - **True layouts** (six terminals with OpenStreetMap data in `sites.js`): tanks at their mapped positions and diameters, no drawn bund groupings (tanks stand as mapped), unmodelled real tanks (where any remain) as faint dashed circles, the real site boundary as a dashed line, and a north arrow rotated to true north. Small tanks have a 13px radius floor.
  - **The central road** carries the pipe rack (the process headers), with sleepers shown on zoom.
  - **Around the farm:** a dashed site fence, the truck queue, weighbridge and gate, and building footprints packed into free land (control room, laboratory, fire station with its water tanks, workshop, substation, admin and car park). A north arrow and a 50 m scale bar complete it.
  - **Shared with the process view:** live flows, selection and every piece of equipment.
- **Cinematic finish:** a soft accent light pools over the tank farm, and tank rims catch a highlight. Tanks moving product glow in their colour. On first load the tanks fade in one by one and the live routes draw themselves. **Present** mode puts the schematic full screen with 38–40px light figures under top and bottom scrims (black in dark, #f4f4f4 in light) and glides between areas.
- **Progressive detail:** the fitted view stays calm. Instruments, closed valves, line sizes, piles and bund internals fade in from 130% zoom.
- **Numerals:** tank fill is a large light numeral, with the rest of each tag quiet.
- **Dense farms (Process):** beyond about nine tanks a row the tag turns compact and centred (id above the tank; %, product, then volume and status only where they fit whole, never an ellipsis). From about thirteen, each bund holds a far and a near rank separated by a dashed step, with 34–64px cylinders on one height scale for the whole farm; the far rank's line runs just outside the near rank's, so pipes never cross.

## Preserved

Red flame logo (`assets/logo.png`, app icons). All layouts, functions,
figures, formal site names (IT/FT/AFT) and internal ids. The live simulation
and its data shapes. Reduced-motion and theme toggles.
