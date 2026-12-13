// These references establish the setting. Positions within each yard come from
// the project’s existing traces and model. Port-wide counts include facilities
// outside the simulated berth list and must not change dispatch assignments.
export const coastSources = {
  PLM: {
    summary: 'Plumpang is the inland storage site. Integrated Terminal Jakarta also uses a separate marine facility at Tanjung Priok. The model places both Tanjung Priok jetties beside the tanks for a single view.',
    links: [
      ['Pertamina · Jakarta locations', 'https://onesolution.pertamina.com/Network/Market?office_type=TBBM&type=IFM'],
      ['SUCOFINDO · Integrated Terminal Jakarta', 'https://www.sucofindo.co.id/wp-content/uploads/2023/08/Fueling-the-Future.pdf#page=16'],
      ['PTK · Tanjung Priok', 'https://ptkoneport.com/web/detil/46'],
    ],
  },
  SBY: {
    summary: 'Tanjung Perak is a working harbour in Surabaya. The Semampir fuel terminal has separate east and west berths. The model uses the traced tank cluster and an angled loading shed.',
    links: [
      ['PTK · Semampir berths', 'https://www.ptkoneport.com/web/detil/71'],
      ['Indonesia Travel · Port of Surabaya', 'https://www.indonesia.travel/id/id/cruise/ports/port-of-surabaya'],
    ],
  },
  UPG: {
    summary: 'Makassar’s fuel terminal is part of the Soekarno–Hatta port complex on the Makassar Strait. The operator lists three jetties across its oil and LPG facilities.',
    links: [
      ['PTK · Makassar terminal', 'https://ptkoneport.com/web/detil/93'],
      ['BNSP · Makassar site', 'https://bnsp.go.id/lsp/lsp-pt-pertamina'],
    ],
  },
  BIK: {
    summary: 'Biak’s port sits on the island’s south coast. Pertamina has a dedicated wharf with one jetty. The compact tank group follows the existing imagery trace.',
    links: [
      ['PTK · Biak wharf', 'https://www.ptkoneport.com/web/detil/106'],
      ['JICA · Biak port setting', 'https://openjicareport.jica.go.jp/pdf/11204591_06.pdf#page=7'],
    ],
  },
  SMB: {
    summary: 'Pulau Sambu is an island terminal in the Singapore Strait near Batam. The mapped tank groups extend along the shore. The operator lists six docks across the terminal.',
    links: [
      ['Pertamina Energy Terminal · Pulau Sambu', 'https://pertamina-pet.com/our-business/tank-terminal/fuel-terminal-pulau-sambu/'],
      ['PTK · Sambu port', 'https://ptkoneport.com/web/detil/42'],
    ],
  },
  PLJ: {
    summary: 'The model uses an estimated yard at Plaju, south of the Musi River and west of the Komering. Sungai Gerong lies across the Komering. Kertapati is a separate terminal.',
    links: [
      ['PTK · Plaju and Sei Gerong', 'https://ptkoneport.com/web/detil/4'],
      ['UPN East Java · refinery map', 'https://repository.upnjatim.ac.id/10315/2/18031010029_BAB%20I%20.pdf#page=3'],
      ['PTK · Kertapati', 'https://www.ptkoneport.com/web/detil/127'],
    ],
  },
  PNJ: {
    summary: 'The terminal is part of Panjang port on Lampung Bay. The traced tank yard tapers toward its northern end, with the road loading area on the eastern side.',
    links: [
      ['ESDM · Panjang port location', 'https://jdih.esdm.go.id/common/dokumen-external/Kepmen%20ESDM%20No.%20270.K-HK.02-MEM.S-2022.pdf#page=21'],
      ['University of Lampung · Lampung Bay', 'https://digilib.unila.ac.id/4853/18/BAB%20IV.pdf#page=5'],
    ],
  },
};
