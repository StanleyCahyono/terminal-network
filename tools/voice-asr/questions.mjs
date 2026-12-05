// Spoken questions for the speech benchmark (tools/voice-asr/bench.mjs): each one uses at least one hard name, product
// or ship, with the labels the parser must recover. `say` is what the voice reads, `ref` the exact words for word error
// rate. Labels follow tools/voice-eval.mjs: intent, terminal ids, product codes and the ship.
const Q = [
  ['How is Surabaya doing?', 'status', ['SBY']], ['How full is Makassar?', 'fill', ['UPG']], ['How much RON 92 is in Surabaya?', 'stock', ['SBY'], ['R92']],
  ["What's the weather at Balongan?", 'weather', ['BLG']], ['How much avtur is at Soekarno-Hatta?', 'stock', ['CGK'], ['J2']], ['When does avtur run out at Kualanamu?', 'runout', ['KNO'], ['J2']],
  ['How much room is left at Pulau Sambu?', 'ullage', ['SMB']], ['How many trucks has Boyolali loaded today?', 'trucks', ['BOY']], ["What's the capacity of Panjang?", 'capacity', ['PNJ']],
  ["What's the weather at Biak?", 'weather', ['BIK']], ['How is Plumpang doing?', 'status', ['PLM']], ['How much B40 is at Makassar?', 'stock', ['UPG'], ['B40']],
  ['How much FAME is in Boyolali?', 'stock', ['BOY'], ['FAME']], ['How much HEFA do we have at Balongan?', 'stock', ['BLG'], ['HEFA']], ['How much Pertamax is at Plumpang?', 'stock', ['PLM'], ['R92']],
  ['Where is the Kencana Samudra?', 'vessel', [], null, 'MT Kencana Samudra'], ['Is the Kencana Samudra late?', 'late', [], null, 'MT Kencana Samudra'], ['What if the Kencana Samudra is a day late?', 'whatif', [], null, 'MT Kencana Samudra'],
  ['How many days of B40 cover at Biak?', 'cover', ['BIK'], ['B40']], ['Berth occupancy at Surabaya.', 'occupancy', ['SBY']], ['Demurrage at Plumpang.', 'demurrage', ['PLM']],
  ['Fees at Pulau Sambu this month.', 'fees', ['SMB']], ['Operating cost at Balongan.', 'cost', ['BLG']], ['Losses and gains at Kualanamu.', 'losses', ['KNO']],
  ['Energy use at Balongan this week.', 'energy', ['BLG']], ['CO2 per kilolitre at Soekarno-Hatta.', 'co2', ['CGK']], ['Open tank 7 at Plumpang.', 'open', ['PLM']],
  ["What's coming into Surabaya?", 'inflow', ['SBY']], ['What is going out of Makassar?', 'outflow', ['UPG']], ['What time is it in Biak?', 'time', ['BIK']],
  ['Truck turnaround at Boyolali.', 'turnaround', ['BOY']], ['Surabaya versus Makassar fill.', 'fill', ['SBY', 'UPG']], ['Price of Pertamax.', 'price', [], ['R92']],
  ['How much FAME at Panjang?', 'stock', ['PNJ'], ['FAME']], ['How much HEFA at Kualanamu?', 'stock', ['KNO'], ['HEFA']], ['Weather at Kualanamu.', 'weather', ['KNO']],
  ['Is Soekarno-Hatta closed for weather?', 'closures', ['CGK']], ['Open Pulau Sambu.', 'open', ['SMB']], ['Show Boyolali on the wall.', 'open', ['BOY']],
  ['How much RON 92 is at Panjang?', 'stock', ['PNJ'], ['R92']], ['How much avtur at Ngurah Rai?', 'stock', ['DPS'], ['J2']], ['Status of Juanda.', 'status', ['JUA']],
  ['How full is Palembang?', 'fill', ['PLJ']], ['Room left at Vopak.', 'ullage', ['VPK']], ['How much steam is Maiza Lubrika using?', 'steam', ['MLB']],
  ['Where is the Arunika Bahari?', 'vessel', [], null, 'MT Arunika Bahari'], ['When does the Surya Kencana arrive?', 'vessel', [], null, 'MT Surya Kencana'], ['Is the Mutiara Selatan late?', 'late', [], null, 'MT Mutiara Selatan'],
  ['Where is the Dewi Samudra?', 'vessel', [], null, 'MT Dewi Samudra'], ['What ships arrive at Balongan tonight?', 'arrivals', ['BLG']], ['Which ships are alongside at Makassar?', 'ships', ['UPG']],
  ['Next arrival at Pulau Sambu.', 'arrivals', ['SMB']], ['How many days of B40 cover at Plumpang?', 'cover', ['PLM'], ['B40']], ['When does B40 run out at Biak?', 'runout', ['BIK'], ['B40']],
  ['How much Pertamax Turbo at Surabaya?', 'stock', ['SBY'], ['R98']], ['How much Pertalite at Boyolali?', 'stock', ['BOY'], ['R90']], ['What if the gantry at Boyolali is down for a day?', 'whatif', ['BOY']],
  ['Margin at Surabaya last month.', 'margin', ['SBY']], ['Quality at Balongan.', 'quality', ['BLG']], ['Any alarms at Kualanamu?', 'alarms', ['KNO']],
  ['Safety at Panjang.', 'safety', ['PNJ']], ['Fuel stations near Makassar.', 'stations', ['UPG']], ['Blending at Plumpang.', 'blends', ['PLM']],
  ['What about Biak?', 'about', ['BIK']], ['And Soekarno-Hatta?', 'about', ['CGK']], ['Weekly report for Panjang.', 'report', ['PNJ']],
  ['How much RON 95 at Makassar?', 'stock', ['UPG'], ['R95']], ['Stock value at Pulau Sambu.', 'value', ['SMB']], ['Is Balongan profitable?', 'margin', ['BLG']],
  ['How busy is Surabaya this week?', 'throughput', ['SBY']], ['How much jet fuel at Kualanamu?', 'stock', ['KNO'], ['J2', 'J53', 'JFC']], ['What is coming into Kualanamu?', 'inflow', ['KNO']],
  ['Open tank 3 at Makassar.', 'open', ['UPG']], ['How much HEFA is in Plumpang?', 'stock', ['PLM'], ['HEFA']], ['Where is the Kencana?', 'vessel', [], null, 'MT Kencana Samudra'],
  ['How much avtur at Juanda?', 'stock', ['JUA'], ['J2']], ['Weather at Pulau Sambu.', 'weather', ['SMB']], ['Are any berths closed at Biak?', 'closures', ['BIK']],
  ['B40 stock at Balongan.', 'stock', ['BLG'], ['B40']], ['How is the Maiza Lubrika superhub doing?', 'status', ['MLB']],
];
// how the voice should read a code ("B40" is said "B forty", "HEFA" as one word)
const SAY = [[/\bB40\b/g, 'B forty'], [/\bHEFA\b/g, 'Hefa'], [/\bFAME\b/g, 'fame'], [/\bCO2\b/g, 'C O two'], [/\bRON (\d\d)\b/g, 'RON $1']];
// the names whose recovery is scored on its own (name accuracy), as they are written
export const NAMES = ['Surabaya', 'Balongan', 'Makassar', 'Soekarno-Hatta', 'Kualanamu', 'Pulau Sambu', 'Plumpang', 'Boyolali', 'Panjang', 'Biak', 'Ngurah Rai', 'Juanda', 'Palembang', 'Vopak', 'Maiza Lubrika',
  'RON 92', 'RON 95', 'B40', 'FAME', 'HEFA', 'avtur', 'Pertamax', 'Pertalite', 'Kencana Samudra', 'Kencana', 'Arunika Bahari', 'Surya Kencana', 'Mutiara Selatan', 'Dewi Samudra'];
export const QUESTIONS = Q.map(([ref, intent, terms, prods, vessel], i) => ({ id: i, ref, say: SAY.reduce((s, [re, r]) => s.replace(re, r), ref), intent, terms, prods: prods || null, vessel: vessel || null }));
