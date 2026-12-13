# How to read the site plans

Choose a terminal and open **Site plan**. Select a tank to inspect its stock and quality status. On a phone, you can also open a tank by ID. The north arrow shows the orientation of the 2D plan. Pulau Sambu and Balongan keep the long axis of their tank groups across the screen. The other fuel sites open with north up. Select **Sources** on the plan to see its evidence and known gaps.

| Plumpang · two jetties | Pulau Sambu · island storage |
| --- | --- |
| ![Plumpang tank farm with two illustrative Tanjung Priok jetties](previews/plan.webp) | ![Pulau Sambu shoreline and tank groups](previews/sambu.webp) |
| **Plaju · two rivers** | **Juanda · airside hydrants** |
| ![Plaju at the river bend](previews/plaju.webp) | ![Juanda depot with the sixth simulated tank in the margin](previews/juanda.webp) |

## Explore the 3D site

Choose **3D site** on the console or **Explore 3D site** on a phone. Each view uses the same tank positions as the plan. The opening angle varies by site and screen size. Select the compass for a north-up view or **Fit site** to reset the camera.

![3D site at Semampir with west and east berths](previews/site.webp)

Use **Tanks** to move closer. Select the shell, roof, label or tank ID in the list. A gold ring marks the selected tank. Check the ID and fill level, then select **Cutaway** to see the contents. Switch **Labels** off for an unobstructed view.

| Surabaya · selected tank | Surabaya · loading bay |
| --- | --- |
| ![Tank T-01 and surrounding storage tanks](previews/tank-farm.webp) | ![Trucks at the loading shed with bay 3 selected](previews/gantry-site.webp) |

At a road terminal, choose **Gantry** and select a bay to see its current truck and loading progress. At a marine terminal, select **Berths** for a view from the water toward the tanks. Select the jetty platform or bridge to inspect a berth, even when vacant. At an airport, choose **Apron**. The lighting toggle changes the scene without advancing the simulation clock.

![Tanker alongside the west berth at night](previews/harbour.webp)

## Inspect movements and history

| Stockout risk by grade | Transfer endpoints |
| --- | --- |
| ![Surabaya grade-level risk](previews/site-risk.webp) | ![Semampir berth and receiving tank highlighted](previews/site-follow.webp) |

**Layers** colours tanks by available share of capacity, quality holds, 24-hour turnover or the 72-hour probability of a shortage at that site for the tank's grade. Grey indicates unavailable data where shown in the legend. Select **Standard view** to restore product colours. See the [demand model and validation](operations.md#demand-history-and-validation).

**Compare** pins up to three tanks for a side-by-side check. **Follow** highlights the selected movement's endpoints. Connecting lines remain approximate. Closing a cutaway, bay or berth restores the camera, selection and layer. A second Back on the phone exits the site.

**Replay** moves through the last 24 hours in five-minute increments. It reconstructs levels and movements from the available history. Historical quality decisions and reservations are unavailable. **Now** returns to the current clock. The views never move the operating clock.

## Evidence and scope

The tank layer uses the existing [imagery traces](../site-photo.js) for PLM, SBY, UPG, BIK, BOY, PNJ and VPK. The remaining seven fuel sites use [OpenStreetMap geometry](../sites.js) © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the Open Database License. The project does not record a survey date for every trace.

A single rotation, translation and scale preserve each tank group's internal distances and diameters. The scale bar refers to that group. An operator's description can establish a separate marine terminal, for example, without giving a surveyed location for every road or pipe. The drawings use those descriptions to place contextual features. Roads, shorelines, buildings, gantry lanes, moorings, connecting lines and the shapes of vehicles are approximate. The 3D scenery beyond each site is illustrative. The simulation supplies tank IDs, inventory, product assignments and movements.

Three tanks lack matching positions. Juanda T-06 and Soekarno-Hatta T-06 and T-07 appear outside the mapped group. Dashed violet rings identify them in 2D. Four other tank centres fall outside the available outline even though they have source coordinates. They are Makassar T-10 and T-11, Boyolali T-11 and Kualanamu T-02. The maps retain those locations and flag each disagreement in **Sources**.

## Site references

The counts below describe source positions in the simulation. Published totals can differ because a map may cover a single part of a larger facility or show a circular structure of uncertain use.

| Site | Tank positions | What the references establish and where the model differs |
| --- | ---: | --- |
| Plumpang (PLM) | 26 | Plumpang is the inland storage site. Integrated Terminal Jakarta also uses a separate marine facility at Tanjung Priok. The model places both Tanjung Priok jetties beside the tanks for a single view. [Pertamina · Jakarta locations](https://onesolution.pertamina.com/Network/Market?office_type=TBBM&type=IFM) · [SUCOFINDO · Integrated Terminal Jakarta](https://www.sucofindo.co.id/wp-content/uploads/2023/08/Fueling-the-Future.pdf#page=16) · [PTK · Tanjung Priok](https://ptkoneport.com/web/detil/46) |
| Semampir (SBY) | 28 | Tanjung Perak is a working harbour in Surabaya. The Semampir fuel terminal has separate east and west berths. The model uses the traced tank cluster and an angled loading shed. [PTK · Semampir berths](https://www.ptkoneport.com/web/detil/71) · [Indonesia Travel · Port of Surabaya](https://www.indonesia.travel/id/id/cruise/ports/port-of-surabaya) |
| Makassar (UPG) | 24 | Makassar’s fuel terminal is part of the Soekarno–Hatta port complex on the Makassar Strait. The operator lists three jetties across its oil and LPG facilities. [PTK · Makassar terminal](https://ptkoneport.com/web/detil/93) · [BNSP · Makassar site](https://bnsp.go.id/lsp/lsp-pt-pertamina) |
| Biak (BIK) | 12 | Biak’s port sits on the island’s south coast. Pertamina has a dedicated wharf with one jetty. The compact tank group follows the existing imagery trace. [PTK · Biak wharf](https://www.ptkoneport.com/web/detil/106) · [JICA · Biak port setting](https://openjicareport.jica.go.jp/pdf/11204591_06.pdf#page=7) |
| Boyolali (BOY) | 13 | The inland depot on the Solo–Semarang road receives fuel by pipeline from Cilacap and dispatches road tankers. The image trace shows three columns of large tanks and smaller outlying tanks. [FT Boyolali · terminal profile](https://www.parikesitftboyolali.com/tentang-kami) |
| Pulau Sambu (SMB) | 36 | Pulau Sambu is an island terminal in the Singapore Strait near Batam. The mapped tank groups extend along the shore. The operator lists six docks across the terminal. [Pertamina Energy Terminal · Pulau Sambu](https://pertamina-pet.com/our-business/tank-terminal/fuel-terminal-pulau-sambu/) · [PTK · Sambu port](https://ptkoneport.com/web/detil/42) |
| Plaju (PLJ) | 25 | The model uses an estimated yard at Plaju, south of the Musi River and west of the Komering. Sungai Gerong lies across the Komering. Kertapati is a separate terminal. [PTK · Plaju and Sei Gerong](https://ptkoneport.com/web/detil/4) · [UPN East Java · refinery map](https://repository.upnjatim.ac.id/10315/2/18031010029_BAB%20I%20.pdf#page=3) · [PTK · Kertapati](https://www.ptkoneport.com/web/detil/127) |
| Panjang (PNJ) | 13 | The terminal is part of Panjang port on Lampung Bay. The traced tank yard tapers toward its northern end, with the road loading area on the eastern side. [ESDM · Panjang port location](https://jdih.esdm.go.id/common/dokumen-external/Kepmen%20ESDM%20No.%20270.K-HK.02-MEM.S-2022.pdf#page=21) · [University of Lampung · Lampung Bay](https://digilib.unila.ac.id/4853/18/BAB%20IV.pdf#page=5) |
| Juanda (JUA) | 5 + 1 model only | Juanda’s Terminal 2 expansion included four storage tanks and an apron hydrant system. The source map shows a group of four and a separate fifth tank. The sixth position is simulated. [JGC Indonesia · Terminal 2 project](https://www.jgc-indonesia.com/en/projects/305/juanda-airport-aviation-fuel-supply-facilities) · [ANTARA · Juanda hydrant system](https://www.antaranews.com/berita/4252155/pertamina-patra-niaga-layani-avtur-juanda-via-pipa-bawah-tanah) |
| Soekarno-Hatta (CGK) | 5 + 2 model only | The airport fuel terminal serves Soekarno-Hatta in Tangerang. The pipeline endpoint gives an approximate location. The source map shows five tank positions and the simulation adds two. [ANTARA · airport fuel terminal](https://www.antaranews.com/berita/4056705/bph-migas-pastikan-stok-avtur-di-bandara-soetta-aman-saat-arus-balik) · [InJourney · airport overview](https://soekarnohatta.injourneyairports.id/information/about) |
| Ngurah Rai (DPS) | 8 | Tankers unload at Benoa, a separate port connected to the airport depot by pipeline. The source map shows eight circular footprints. SUCOFINDO reports seven storage tanks. The eighth footprint needs verification. [SUCOFINDO · Ngurah Rai profile](https://www.sucofindo.co.id/wp-content/uploads/2024/09/Draft_-Fix-Efisiensi-Menuju-Keberlanjutan-.pdf#page=8) |
| Kualanamu (KNO) | 6 | An offshore mooring supplies this airport depot by pipeline. The map shows six positions on an elongated plot. The terminal manager reported eight tanks in September 2026. Two positions remain unverified. [ANTARA · supply by sea](https://sumut.antaranews.com/amp/berita/671221/pertamina-aft-kualanamu-miliki-30000-kl-kebutuhan-penerbangan) · [Jawa Pos · storage and apron service](https://www.jawapos.com/amp/energi/2609250001/pastikan-stok-avtur-aman-di-wilayah-sumbagut-aft-kualanamu-mampu-tampung-30-ribu-kilo-liter) |
| Balongan (BLG) | 12 | This plan covers the west-side tank group. The larger Balongan terminal reports 30 storage tanks and uses the refinery’s coastal receiving facilities. The model places the berth beside the western tank group for a single view. [IT Balongan · terminal profile](https://itbalongan.emansinam.com/about-us) · [Pertamina Port & Logistics · refinery port](https://www.ptkoneport.com/web/detil/43) |
| Vopak Jakarta (VPK) | 39 | This Port of Jakarta terminal handles trucks, pipelines, barges and ships. Vopak lists one vessel berth and one barge berth. The simulation uses three scheduling slots. [Royal Vopak · terminal facts](https://www.vopak.com/terminals/vopak-terminal-jakarta) |
| Kendal (MLB) | Fictional | The lubricant superhub is a fictional plant set in Kendal, Central Java. The regional source describes the industrial area. All plant buildings, docks and stock positions are scenario designs. [Central Java · Kendal industrial area](https://cjip.jatengprov.go.id/detail-kawasan-industri/kek-kendal) |

## Reproducibility

Run `node tests/atlas-check.mjs` to verify the 14 separate outlines, relative tank positions and bearings, modeled exceptions, bay counts, link geometry and process diagram. These checks verify consistency with the project's data. Only current site documentation and an operator review can establish as-built accuracy. Do not use these plans for navigation, field work or equipment operation.
