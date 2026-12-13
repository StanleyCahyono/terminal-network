// Operator map additions. Coordinates are local reference points, not surveyed fence lines.
// Airport identities and runway bearings from OurAirports. Capacities, apron layouts,
// service modes, berth counts and product assignments are scenario parameters.
const anchors = {
  BTJ: [95.41997,5.525087],
  PDG: [100.280384,-0.785964],
  SMH: [104.698147,-2.897653],
  HLP: [106.890318,-6.266989],
  YIA: [110.057264,-7.905338],
  PNK: [109.404493,-0.152258],
  TRK: [117.564169,3.325145],
  BPN: [116.89452,-1.268342],
  MDC: [124.92625,1.548591],
  PLW: [119.908647,-0.916462],
  HND: [119.553702,-5.075539],
  LOP: [116.278169,-8.759962],
  LBJ: [119.888306,-8.480694],
  WGP: [120.302002,-9.66922],
  SOQ: [131.287,-0.894],
  LHW: [97.15,5.186],
  MEU: [96.135,4.142],
  MDN: [98.675,3.775],
  DUM: [101.43,1.684],
  TGR: [106.002,-5.962],
  UJB: [107.69,-6.94],
  CLP: [109.004,-7.704],
  SMG: [110.433,-6.959],
  MLG: [112.639,-7.987],
  TJW: [114.391,-8.135],
  BJM: [114.568,-3.292],
  NBX: [135.49,-3.36],
};
const confirmed = new Set(['HLP', 'YIA', 'UJB', 'CLP']);
function site(id, area, tz) {
  const [lon, lat] = anchors[id];
  return { id, area, tz, lon, lat, match: confirmed.has(id) ? 'Confirmed' : 'Pin estimate' };
}

// ID, name, area, local time, ICAO, primary runway bearing, storage unit (ML), contact & remote stands.
const airfields = [
  ['BTJ','Sultan Iskandar Muda','Aceh Besar, Aceh','WIB','WITT',168.3,1.5,3,5],
  ['PDG','Minangkabau','Padang Pariaman, Sumatera Barat','WIB','WIPT',155,2,4,5],
  ['SMH','Sultan Mahmud Badaruddin II','Palembang, Sumatera Selatan','WIB','WIPP',113,2,5,6,'PLM'],
  ['HLP','Halim Perdanakusuma','Jakarta Timur','WIB','WIHH',65.5,2.5,4,9],
  ['YIA','Yogyakarta International','Kulon Progo, DI Yogyakarta','WIB','WAHI',110,4,10,8],
  ['PNK','Supadio','Kubu Raya, Kalimantan Barat','WIB','WIOO',157,1.5,4,6],
  ['TRK','Juwata','Tarakan, Kalimantan Utara','WITA','WALR',56,1,2,5],
  ['BPN','Sultan Aji Muhammad Sulaiman Sepinggan','Balikpapan, Kalimantan Timur','WITA','WALL',67,3,9,10],
  ['MDC','Sam Ratulangi','Manado, Sulawesi Utara','WITA','WAMM',181.9,2.5,5,7],
  ['PLW','Mutiara SIS Al-Jufri','Palu, Sulawesi Tengah','WITA','WAFF',155.6,1,2,4],
  ['HND','Sultan Hasanuddin','Maros, Sulawesi Selatan','WITA','WAAA',29,4,12,12,'UPG'],
  ['LOP','Lombok International','Praya, Nusa Tenggara Barat','WITA','WADL',127,2,5,6],
  ['LBJ','Komodo','Labuan Bajo, Nusa Tenggara Timur','WITA','WATO',172,1,2,5],
  ['WGP','Umbu Mehang Kunda','Mau Hau, Waingapu, Nusa Tenggara Timur','WITA','WADW',151.4,0.5,1,3],
  ['SOQ','Domine Eduard Osok','Sorong, Papua Barat Daya','WIT','WASS',94,1.5,3,5],
];
export const airportProfiles = {};
const aviation = airfields.map(([id, name, area, tz, icao, heading, size, gates, remote, iata = id]) => {
  const large = size >= 3;
  airportProfiles[id] = {
    name, icao, iata, heading, hydrant: 'Apron supply · model', wide: large ? .09 : .02,
    dispensers: Math.ceil(gates / 2), refuellers: Math.ceil(remote * .7),
    note: 'Estimated stand groups and equipment. Service assignments are simulated.',
    aprons: [{ name: 'Passenger apron', hyd: true, stands: [['A', 1, gates]], est: true },
      { name: 'Remote apron', hyd: false, stands: [['R', 1, remote]], est: true }],
  };
  const jet = 'J2:' + size;
  return { ...site(id, area, tz), name: 'Aviation Fuel Terminal ' + name, short: 'AFT ' + name,
    kind: 'Aviation fuel terminal', icao, iata, heading, hydrant: true, marine: null, truck: 0,
    pipeIn: 'External receipt · model', upd: .6, spec: [jet, jet].join(',') + '|' + jet + (size >= 1.5 ? ',' + jet : '') +
      (large ? '|J53:' + size + ',HEFA:1' : ''),
    ...(large && { blend: { mode: 'Batch', products: ['J53'] }, alt: ['J53'] }) };
});

// Storage by bund in thousands of kL. Shore is the water-facing side of the scene.
const depots = [
  ['LHW','IT','Lhokseumawe','Lhokseumawe, Aceh','WIB','N',4,1,'R90:5,R90:5,R92:5|B40:8,B40:8,B0:5|FAME:3,J2:2'],
  ['MEU','FT','Meulaboh','Aceh Barat, Aceh','WIB','W',3,1,'R90:3,R92:3|B40:4,B40:4|B0:3,FAME:2'],
  ['MDN','FT','Medan Group','Belawan / Labuhan Deli, Sumatera Utara','WIB','E',8,2,'R90:12,R90:12,R92:10|B40:15,B40:15,B0:15|FAME:8,J2:5,R92:10'],
  ['DUM','IT','Dumai','Dumai, Riau','WIB','N',6,2,'R90:10,R90:10,R92:10|B40:15,B40:15,B40:15|B0:15,B0:15,FAME:10|J2:5,J2:5'],
  ['TGR','FT','Tanjung Gerem','Cilegon, Banten','WIB','W',8,2,'R90:15,R90:15,R90:15,R92:10|R92:10,R92:10,B0:20|B40:20,B40:20,B40:20|FAME:10,FAME:10,J2:5'],
  ['UJB','FT','Ujung Berung','Bandung, Jawa Barat','WIB',null,8,0,'R90:10,R90:10,R92:8|R92:8,B0:10,B0:10|B40:12,B40:12,FAME:6'],
  ['CLP','RU','IV Cilacap','Cilacap, Jawa Tengah','WIB','S',0,2,'R90:25,R90:25,R92:20,R92:20|B0:30,B0:30,B0:30|J2:20,J2:20,J2:20|B40:25,B40:25,FAME:10'],
  ['SMG','IT','Semarang','Pengapon, Semarang, Jawa Tengah','WIB','N',10,2,'R90:10,R90:10,R92:10|R92:10,R92:10,J2:5|B0:15,B0:15,FAME:8|B40:15,B40:15,B40:15'],
  ['MLG','FT','Malang','Malang, Jawa Timur','WIB',null,5,0,'R90:6,R90:6,R92:5|B40:8,B40:8|B0:6,FAME:4'],
  ['TJW','IT','Tanjung Wangi','Banyuwangi, Jawa Timur','WIB','E',6,1,'R90:8,R90:8,R92:8|B40:10,B40:10,B40:10|B0:10,FAME:5,J2:4'],
  ['BJM','IT','Banjarmasin','Banjarmasin, Kalimantan Selatan','WITA','W',7,2,'R90:10,R90:10,R92:8|B0:10,B0:10,FAME:5|B40:12,B40:12,B40:12,J2:5'],
  ['NBX','FT','Nabire','Nabire, Papua Tengah','WIT','N',2,1,'R90:2,R92:2|B40:3,B40:3|B0:2,FAME:1,J2:1'],
];
const fuel = depots.map(([id, type, label, area, tz, shore, truck, berths, spec]) => {
  const refinery = type === 'RU';
  return { ...site(id, area, tz), short: type + ' ' + label, name: ({ FT:'Fuel Terminal', IT:'Integrated Terminal', RU:'Refinery Unit' })[type] + ' ' + label,
    kind: refinery ? 'Refinery' : 'Fuel terminal', truck, spec, shore, upd: .6,
    marine: berths ? Array.from({ length: berths }, (_, i) => (id === 'BJM' ? 'River berth ' : 'Berth ') + (i + 1)) : null,
    ...(!berths && { pipeIn: id === 'MLG' ? 'Rail receipt · model' : 'Pipeline receipt' }),
    ...(refinery && { shipOut: true, pipeOut: 'Product pipeline', refinery: true }),
    blend: { mode: 'Inline', products: ['B40'] } };
});
export const facilities = [...aviation, ...fuel];
