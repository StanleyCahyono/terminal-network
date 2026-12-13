# Facility expansion and 3D scenes

The network covers 41 terminal and refinery site plans and the existing MLB lubricant superhub. Open **Terminal → 3D site**. The selector lists tanks, gantry bays, marine berths, pumps and blending skids, and a **T11 ISO tank** beside road receipt where present. A busy bay opens the live compartment view. A live marine receipt opens the detailed jetty view. Select **Refinery & blending** in Cilacap to inspect the process area.

## WebGL previews

These inspection renders use the scene models, a fixed simulated shift and daylight studio reflections. Lighting and traffic vary in the app.

![Ujung Berung loading bays and PT. Sinarjaya Intimperkasa tanker](docs/terminal-3d/ujung-berung.jpg)

![Tanker alongside at Surabaya](docs/terminal-3d/surabaya.jpg)

## Physical surfaces and Cycles inspection

For the highest quality on desktop, set **User settings → Graphics → Full** before opening a 3D view. On supported WebGL hardware, the site, bay, tank and superhub cameras render in linear HDR, use the depth buffer to shade nearby surfaces and soften bright highlights before tone mapping. Daylight and night views share the same material scale. Light graphics keeps the material shaders and uses cached ground shadows. Small site windows below 650 pixels wide use this lighter path.

Tank seams follow the shell circumference. Paint grain, moisture, plate joints and wear are illustrative. Water uses wind-driven wave bands and approximate reflections of nearby hulls and lights. The viewers omit decorative trees and shrubs. Older inspection stills below predate these updates.

The live viewers use distinct paint, metal, rubber and masonry finishes. Photographic concrete and asphalt normal and roughness maps retain metre-based detail as the camera moves closer. Outdoor HDR reflections and a photographic sky apply in Full graphics. Shared texture ownership keeps cached maps alive across scene rebuilds and closes. The loading view starts with solid truck exteriors. **Solid exterior** switches to the live compartment cutaway.

![Blender Cycles equipment inspection](docs/terminal-3d/sjip-gantry-cycles.png)

This image is an equipment study built from exported application models on a loading canopy inspection stage. The surrounding stage was composed for the render. [Open the packed Blender scene](docs/terminal-3d/sjip-gantry-cycles.blend). The interactive views use WebGL, while this inspection render uses Blender Cycles path tracing. Site-specific background geometry remains based on the existing map and imagery sources. The reconstructed interior dimensions and equipment assignments remain model assumptions.

![Ujung Berung in Full graphics](docs/terminal-3d/ujung-berung-full.jpg)

![Ujung Berung in Light graphics](docs/terminal-3d/ujung-berung-physical.jpg)

The Light graphics preview retains rounded trucks, wheel hubs, windows, mirrors, grilles, ladders and SJIP markings while reducing lighting and small fittings.

To reproduce the equipment study, install the project's development dependencies and run the export script from the repository root. Set `PW_CHROMIUM` if Chromium uses a custom path.

```sh
node tools/render/export-assets.cjs /tmp/terminal-render
blender -b --python tools/render/cycles.py -- /tmp/terminal-render docs/terminal-3d
```

The script starts and closes its local server. It writes static GLBs for the SJIP truck, T11 ISO tank, riser skid, pump fittings and product tanker. Animated WebGL shaders are evaluated in the application. See [surface sources and licenses](assets/pbr/SOURCES.md).

## Pin register

The operator confirmed all 27 added facility matches, including Halim Perdanakusuma (HPK). Two unidentified green pins are omitted. The yellow pin represents headquarters. Airport codes are stored separately to preserve existing terminal IDs in Jakarta and Makassar.

| ID | Facility | Area | Match |
| --- | --- | --- | --- |
| HLP | AFT Halim Perdanakusuma (HLP / WIHH) | Jakarta Timur | Confirmed |
| YIA | AFT Yogyakarta International (YIA / WAHI) | Kulon Progo, DI Yogyakarta | Confirmed |
| UJB | FT Ujung Berung | Bandung, Jawa Barat | Confirmed |
| CLP | RU IV Cilacap | Cilacap, Jawa Tengah | Confirmed |
| BTJ | AFT Sultan Iskandar Muda (BTJ / WITT) | Aceh Besar, Aceh | Confirmed |
| PDG | AFT Minangkabau (PDG / WIPT) | Padang Pariaman, Sumatera Barat | Confirmed |
| SMH | AFT Sultan Mahmud Badaruddin II (PLM / WIPP) | Palembang, Sumatera Selatan | Confirmed |
| PNK | AFT Supadio (PNK / WIOO) | Kubu Raya, Kalimantan Barat | Confirmed |
| TRK | AFT Juwata (TRK / WALR) | Tarakan, Kalimantan Utara | Confirmed |
| BPN | AFT Sultan Aji Muhammad Sulaiman Sepinggan (BPN / WALL) | Balikpapan, Kalimantan Timur | Confirmed |
| MDC | AFT Sam Ratulangi (MDC / WAMM) | Manado, Sulawesi Utara | Confirmed |
| PLW | AFT Mutiara SIS Al-Jufri (PLW / WAFF) | Palu, Sulawesi Tengah | Confirmed |
| HND | AFT Sultan Hasanuddin (UPG / WAAA) | Maros, Sulawesi Selatan | Confirmed |
| LOP | AFT Lombok International (LOP / WADL) | Praya, Nusa Tenggara Barat | Confirmed |
| LBJ | AFT Komodo (LBJ / WATO) | Labuan Bajo, Nusa Tenggara Timur | Confirmed |
| WGP | AFT Umbu Mehang Kunda (WGP / WADW) | Mau Hau, Waingapu, Nusa Tenggara Timur | Confirmed |
| SOQ | AFT Domine Eduard Osok (SOQ / WASS) | Sorong, Papua Barat Daya | Confirmed |
| LHW | IT Lhokseumawe | Lhokseumawe, Aceh | Confirmed |
| MEU | FT Meulaboh | Aceh Barat, Aceh | Confirmed |
| MDN | FT Medan Group | Belawan / Labuhan Deli, Sumatera Utara | Confirmed |
| DUM | IT Dumai | Dumai, Riau | Confirmed |
| TGR | FT Tanjung Gerem | Cilegon, Banten | Confirmed |
| SMG | IT Semarang | Pengapon, Semarang, Jawa Tengah | Confirmed |
| MLG | FT Malang | Malang, Jawa Timur | Confirmed |
| TJW | IT Tanjung Wangi | Banyuwangi, Jawa Timur | Confirmed |
| BJM | IT Banjarmasin | Banjarmasin, Kalimantan Selatan | Confirmed |
| NBX | FT Nabire | Nabire, Papua Tengah | Confirmed |

## Scope of the reconstruction

Confirmation applies to the operating location. The 176 new storage positions, sizes, products, operating volumes, airport service types, stands, internal roads, berths, fleets and refinery equipment are simulation inputs. The four candidate groups in `site-expansion.js` use circular building outlines at HLP, SMG, TJW and BJM. The outlines cannot verify ownership, contents or tank numbers. Other new layouts use capacity-based footprints within a modelled parcel. Existing imagery traces keep their original scale. Equipment is a procedural interpretation of the supplied reference photographs. Site-specific engineering verification would require surveyed plots, georeferenced imagery, operating records and drawings.

The site and inspection views omit generic buildings and side streets. The original neighborhood extracts remain in the repository for reference and are excluded from the app download. Airport reference coordinates can fall on the airfield rather than at the fuel compound. Aprons and marine berths are composed for visibility. Regional delivery routes, stations and sea lanes are simulated. Each site contributes to the network totals, including the newly confirmed sites.

Java truck paint uses an 18% deterministic plate hash. Individual shifts can differ. Other islands retain the contract fleet. Vessel dimensions use simulated cargo mass grouped by voyage. The illuminated product inside a transparent pipe shows transfer direction. The shader does not calculate pressure or turbulence.

## Yard layout and image resolution

The atlas and WebGL viewer share a pavement plan. Each terminal has a single main road with broad approaches to the operating areas. Only the primary corridors continue beyond the yard. Airport aprons retain their taxiways. At every marine terminal, **Whole site** includes the jetties. **Berths** looks back at the yard from the water. Plumpang and Balongan use illustrative shorelines to bring their marine operations into the same view. Lane markings break for intersections. Each loading lane has a dedicated line between the discharge header and its own rack. A loading transfer can share its upstream storage line with other bays. Individual branch flow follows that bay's phase and isolation status. Road crossings use elevated gantry racks or covered sections for low lines. The routes and support dimensions are illustrative.

At the superhub the bulk viewer separates the 12 bulk loading positions from the 12 discharge positions. Each shows its own final approach pipe. The model does not locate buried distribution lines.

The district layer combines [EOxCloudless](https://cloudless.eox.at) by [EOX IT Services GmbH](https://eox.at) (Contains modified Copernicus Sentinel data 2016 & 2017) with soil tones and primary road extensions. See [terrain sources and transforms](assets/terrain/SOURCES.md). Ground detail is projected in world space. The satellite mosaic provides 10 m per pixel context. A generated material atlas supplies about 301 texels per metre of repeating grain at close range. This measures material sampling density. The underlying geographic resolution stays the same. Texture filtering reduces distant detail.

## Map credits

- [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The extracted database in `site-neighborhoods.js` and circular footprint coordinates are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- Vector data served by [OpenFreeMap](https://openfreemap.org/) using the [OpenMapTiles](https://openmaptiles.org/) schema, snapshot `20261122_124456_pt` at zoom 14. The committed data is local, so viewing a terminal makes no tile requests.
- [OurAirports airport and runway datasets](https://ourairports.com/data/) supply identifiers, area references and runway bearings. Bearings orient the scenario apron.

The map stores coordinates in metres east and south of each local origin. Road records start with width (negative for rail), followed by coordinate pairs. Building records contain centre, width, depth, angle and height. Update pin matches and operating assumptions in `sim/facilities.js` and local equipment in `site-expansion.js`. Run `node tools/build-world.cjs` after regional route changes. Check geometry with `node tests/atlas-check.mjs` and run the Playwright suite before release.
