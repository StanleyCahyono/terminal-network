# Facility expansion and 3D scenes

The network covers 41 terminal and refinery site plans and the existing MLB lubricant superhub. Open **Terminal → 3D site**. The selector lists tanks, gantry bays, marine berths, pumps and blending skids, and a **T11 ISO tank** beside road receipt where present. A busy bay opens the live compartment view. A live marine receipt opens the detailed jetty view. Select **Refinery & blending** in Cilacap to inspect the process area.

## WebGL previews

These inspection renders use the scene models, a fixed simulated shift and daylight studio reflections. Lighting and traffic vary in the app.

![Ujung Berung loading bays and PT. Sinarjaya Intimperkasa tanker](docs/terminal-3d/ujung-berung.jpg)

![Tanker alongside at Surabaya](docs/terminal-3d/surabaya.jpg)

## Pin register

The operator confirmed four site matches, including Halim Perdanakusuma (HPK). The remaining matches are inferred from the wall map. Two unidentified green pins are omitted. The yellow pin represents headquarters. Airport codes are stored separately to preserve existing terminal IDs in Jakarta and Makassar.

| ID | Facility | Area | Match |
| --- | --- | --- | --- |
| HLP | AFT Halim Perdanakusuma (HLP / WIHH) | Jakarta Timur | Confirmed |
| YIA | AFT Yogyakarta International (YIA / WAHI) | Kulon Progo, DI Yogyakarta | Confirmed |
| UJB | FT Ujung Berung | Bandung, Jawa Barat | Confirmed |
| CLP | RU IV Cilacap | Cilacap, Jawa Tengah | Confirmed |
| BTJ | AFT Sultan Iskandar Muda (BTJ / WITT) | Aceh Besar, Aceh | Pin estimate |
| PDG | AFT Minangkabau (PDG / WIPT) | Padang Pariaman, Sumatera Barat | Pin estimate |
| SMH | AFT Sultan Mahmud Badaruddin II (PLM / WIPP) | Palembang, Sumatera Selatan | Pin estimate |
| PNK | AFT Supadio (PNK / WIOO) | Kubu Raya, Kalimantan Barat | Pin estimate |
| TRK | AFT Juwata (TRK / WALR) | Tarakan, Kalimantan Utara | Pin estimate |
| BPN | AFT Sultan Aji Muhammad Sulaiman Sepinggan (BPN / WALL) | Balikpapan, Kalimantan Timur | Pin estimate |
| MDC | AFT Sam Ratulangi (MDC / WAMM) | Manado, Sulawesi Utara | Pin estimate |
| PLW | AFT Mutiara SIS Al-Jufri (PLW / WAFF) | Palu, Sulawesi Tengah | Pin estimate |
| HND | AFT Sultan Hasanuddin (UPG / WAAA) | Maros, Sulawesi Selatan | Pin estimate |
| LOP | AFT Lombok International (LOP / WADL) | Praya, Nusa Tenggara Barat | Pin estimate |
| LBJ | AFT Komodo (LBJ / WATO) | Labuan Bajo, Nusa Tenggara Timur | Pin estimate |
| WGP | AFT Umbu Mehang Kunda (WGP / WADW) | Mau Hau, Waingapu, Nusa Tenggara Timur | Pin estimate |
| SOQ | AFT Domine Eduard Osok (SOQ / WASS) | Sorong, Papua Barat Daya | Pin estimate |
| LHW | IT Lhokseumawe | Lhokseumawe, Aceh | Pin estimate |
| MEU | FT Meulaboh | Aceh Barat, Aceh | Pin estimate |
| MDN | FT Medan Group | Belawan / Labuhan Deli, Sumatera Utara | Pin estimate |
| DUM | IT Dumai | Dumai, Riau | Pin estimate |
| TGR | FT Tanjung Gerem | Cilegon, Banten | Pin estimate |
| SMG | IT Semarang | Pengapon, Semarang, Jawa Tengah | Pin estimate |
| MLG | FT Malang | Malang, Jawa Timur | Pin estimate |
| TJW | IT Tanjung Wangi | Banyuwangi, Jawa Timur | Pin estimate |
| BJM | IT Banjarmasin | Banjarmasin, Kalimantan Selatan | Pin estimate |
| NBX | FT Nabire | Nabire, Papua Tengah | Pin estimate |

## Scope of the reconstruction

Confirmation applies to the operating location. The 176 new storage positions, sizes, products, operating volumes, airport service types, stands, internal roads, berths, fleets and refinery equipment are simulation inputs. The four candidate groups in `site-expansion.js` use circular building outlines at HLP, SMG, TJW and BJM. The outlines cannot verify ownership, contents or tank numbers. Other new layouts use capacity-based footprints within a modelled parcel. Existing imagery traces keep their original scale. Equipment is a procedural interpretation of the supplied reference photographs. Site-specific engineering verification would require surveyed plots, georeferenced imagery, operating records and drawings.

Local roads use map excerpts alongside illustrative yard connectors. Buildings use oriented bounding boxes with estimated heights where needed. Distant scenery is procedural. Airport reference coordinates can fall on the airfield rather than at the fuel compound. Aprons and marine berths are composed for visibility. Regional delivery routes, stations and sea lanes are simulated. Each site contributes to the network totals, including estimates for inferred sites.

Java truck paint uses an 18% deterministic plate hash. Individual shifts can differ. Other islands retain the contract fleet. Vessel dimensions use simulated cargo mass grouped by voyage. The illuminated product inside a transparent pipe shows transfer direction. The shader does not calculate pressure or turbulence.

## Map credits

- [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The extracted database in `site-neighborhoods.js` and circular footprint coordinates are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- Vector data served by [OpenFreeMap](https://openfreemap.org/) using the [OpenMapTiles](https://openmaptiles.org/) schema, snapshot `20261122_124456_pt` at zoom 14. The committed data is local, so viewing a terminal makes no tile requests.
- [OurAirports airport and runway datasets](https://ourairports.com/data/) supply identifiers, area references and runway bearings. Bearings orient the scenario apron.

The map stores coordinates in metres east and south of each local origin. Road records start with width (negative for rail), followed by coordinate pairs. Building records contain centre, width, depth, angle and height. Update pin matches and operating assumptions in `sim/facilities.js` and local equipment in `site-expansion.js`. Run `node tools/build-world.cjs` after regional route changes. Check geometry with `node tests/atlas-check.mjs` and run the Playwright suite before release.
