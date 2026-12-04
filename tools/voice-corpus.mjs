// Voice assistant corpus: about 100,000 distinct questions, generated from templates × synonyms × entities × times ×
// comparisons, with conversational fillers and speech-engine noise (homophones, number words, dropped and merged words,
// misheard Indonesian names). Each line carries the labels the parser must recover: intent, terminals, product, ship,
// tank, time, ranking and modifiers. Some templates are held out entirely, so the test also measures phrasings the model
// never saw.
//   node tools/voice-corpus.mjs            writes tools/voice-corpus/{train,dev,test,heldout}.jsonl (git-ignored)
// The corpus stays out of the page payload: only the trained weights (voice-model.json) ship.
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
export const imp = f => { const [p, q] = f.split('?'); return import(pathToFileURL(path.join(ROOT, p)).href + (q ? '?' + q : '')); };

// a seeded random stream, so the corpus is the same on every machine
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// ── entities as people say them ──
export const TERMS = {
  PLM: ['Jakarta', 'IT Jakarta', 'Plumpang', 'the Jakarta terminal', 'Integrated Terminal Jakarta', 'Jakarta'], SBY: ['Surabaya', 'IT Surabaya', 'Tanjung Perak', 'Surabaya'],
  UPG: ['Makassar', 'IT Makassar', 'Makassar'], BIK: ['Biak', 'FT Biak', 'Biak'], BOY: ['Boyolali', 'FT Boyolali'], SMB: ['Pulau Sambu', 'Sambu', 'FT Pulau Sambu'],
  PLJ: ['Palembang', 'IT Palembang', 'Plaju'], PNJ: ['Panjang', 'IT Panjang', 'Lampung'], JUA: ['Juanda', 'AFT Juanda', 'Surabaya airport'],
  CGK: ['Soekarno-Hatta', 'AFT Soekarno-Hatta', 'Jakarta airport', 'Cengkareng'], DPS: ['Ngurah Rai', 'Bali', 'AFT Ngurah Rai', 'Denpasar'], KNO: ['Kualanamu', 'Medan', 'AFT Kualanamu'],
  BLG: ['Balongan', 'IT Balongan', 'Indramayu'], VPK: ['Vopak', 'Vopak Jakarta', 'Tanjung Priok'], MLB: ['the superhub', 'Maiza', 'Maiza Lubrika', 'the lube plant', 'Kendal'],
};
// how a speech engine mishears them
export const TERM_NOISE = {
  CGK: ['suck arnold hatter', 'sukarno hatter', 'so karno hatta', 'soccer no hatta', 'sue karno hata'], BLG: ['bally ongan', 'ballon gun', 'bal ongan', 'baloongan'], DPS: ['ngura rai', 'nurah rai', 'gurah rai'],
  KNO: ['koala namu', 'quala namu', 'kuala namoo'], UPG: ['mac assar', 'makaser', 'makasar'], BOY: ['boy oh lolly', 'boyo lolly', 'boyolally'], PLJ: ['palem bang', 'palm bang', 'palembank'],
  SMB: ['pulau sambo', 'pulo sambu', 'sambo'], BIK: ['biac', 'bee ak', 'biack'], PNJ: ['pan jang', 'panjan'], MLB: ['maser lubrika', 'meiza', 'my za lubrika'], JUA: ['juan da', 'juwanda'],
  SBY: ['sura baya', 'surabaja', 'soerabaya'], PLM: ['jakarter', 'jacarta', 'plum pang'], VPK: ['vo pack', 'vowpack', 'fopak'],
};
export const PRODS = {
  R92: ['RON 92', 'ron ninety two', 'R92', 'Pertamax', '92'], R90: ['RON 90', 'Pertalite', 'ron ninety'], R95: ['RON 95', 'Pertamax Green', 'ron ninety five'], R98: ['RON 98', 'Pertamax Turbo', 'ron ninety eight'],
  B40: ['B40', 'b forty', 'biosolar', 'solar', 'be forty'], B0: ['B0', 'b zero', 'Dex', 'be zero'], FAME: ['FAME', 'B100'], HEFA: ['HEFA'], J53: ['SAF', 'sustainable aviation fuel'], J2: ['Jet A-1', 'avtur', 'jet a one'],
  'fam:diesel': ['diesel', 'gasoil'], 'fam:jet': ['jet', 'jet fuel', 'aviation fuel'], 'fam:gasoline': ['gasoline', 'petrol'],
};
const FAM = { 'fam:diesel': ['B40', 'B0'], 'fam:jet': ['J2', 'J53', 'JFC'], 'fam:gasoline': ['R90', 'R92', 'R95', 'R98'] };
const TANKS = n => [`T-${String(n).padStart(2, '0')}`, `tank ${n}`, `tank ${['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] || n}`, `T${String(n).padStart(2, '0')}`, `tank number ${n}`];
const TIMES = {
  now: ['right now', 'now', 'at the moment', 'currently'], today: ['today', 'so far today', 'this shift'], tonight: ['tonight', 'this evening', 'overnight'], tomorrow: ['tomorrow'], yesterday: ['yesterday'],
  past7: ['this week', 'over the last 7 days', 'in the past week', 'last 7 days', 'over the last seven days'], past30: ['this month', 'over the last 30 days', 'in the last thirty days', 'last 30 days'],
  next: ['in the next 6 hours', 'in the next 12 hours', 'over the next 24 hours', 'within 18 hours', 'next 6 hours', 'in the next two days', 'in the next six hours'],
};
const TIME_KIND = { now: 'now', today: 'today', tonight: 'tonight', tomorrow: 'tomorrow', yesterday: 'yesterday', past7: 'past', past30: 'past', next: 'next' };
const DURS = ['a day', '24 hours', '18 hours', 'two days', '12 hours', 'six hours', 'half a day', '48 hours', 'a couple of days', '36 hours'];

// ── templates: [intent, pattern, fixed labels]. {T} {T2} terminal, {P} product, {V} ship, {K} tank, {TIME}, {DUR}, {N} a number.
// [a|b|c] picks one; (x) is optional. Labels in the third field are what every example of the template must yield.
export const TEMPLATES = [
  // terminal status
  ['status', "how is {T} doing"], ['status', "how's {T}"], ['status', "[status|state] of {T}"], ['status', "tell me about {T}"], ['status', "what's [happening|going on] at {T}"], ['status', "give me [an update|a rundown|the status] (on|for) {T}"],
  ['status', "how are things [at|in] {T}"], ['status', "{T} status"], ['status', "[update|news] on {T}"], ['status', "how's {T} looking"], ['status', "what's the [situation|picture] at {T}"], ['status', "check on {T}"], ['status', "is {T} ok"], ['status', "anything going on at {T}"],
  // network brief
  ['brief', "brief me"], ['brief', "[morning|shift|daily] briefing"], ['brief', "how's the network"], ['brief', "how is the network doing"], ['brief', "give me [the|a] [briefing|summary|rundown|overview]"], ['brief', "what's the big picture"],
  ['brief', "summarise the network"], ['brief', "network [summary|overview|status]"], ['brief', "how are we doing (overall|across the network)"], ['brief', "catch me up"], ['brief', "what do i need to know"], ['brief', "[start of shift|handover] [summary|brief]"], ['brief', "how are all the terminals"],
  // fill and stock
  ['fill', "how full is {T}"], ['fill', "what's the fill (level|percentage) at {T}"], ['fill', "{T} fill [level|percent]"], ['fill', "how full are the tanks [at|in] {T}"], ['fill', "what percent full is {T}"], ['fill', "how full is {K} [at|in] {T}"], ['fill', "level of {K} at {T}"],
  ['fill', "which terminal is [fullest|the most full]", { rank: 'max' }], ['fill', "which terminal is [emptiest|the least full]", { rank: 'min' }], ['fill', "is {T} fuller than {T2}", { compare: true }], ['fill', "{T} versus {T2} fill", { compare: true }],
  ['fill', "which terminals are above {N} percent full", { thr: true }], ['fill', "how full is the network"], ['fill', "is {T} [above|below|over|under] {N} percent full", { thr: true }],
  ['stock', "how much {P} [is there|do we have] [at|in] {T}"], ['stock', "how much {P} in {T}"], ['stock', "{P} stock [at|in] {T}"], ['stock', "what's the {P} inventory at {T}"], ['stock', "how much stock [does {T} have|at {T}]"], ['stock', "[total|network] stock (of {P})"],
  ['stock', "how many kilolitres of {P} at {T}"], ['stock', "inventory at {T}"], ['stock', "how much {P} [have we got|is in storage] (across the network)"], ['stock', "compare {P} stock at {T} and {T2}", { compare: true }], ['stock', "who has the most {P}", { rank: 'max' }], ['stock', "what's in {K} at {T}"],
  ['ullage', "how much [room|space|ullage] [is there|is left] [at|in] {T}"], ['ullage', "{T} ullage"], ['ullage', "how much (more) {P} can {T} take"], ['ullage', "spare capacity at {T}"], ['ullage', "[ullage|room] in {K} at {T}"], ['ullage', "can {T} take a [cargo|parcel] of {P}"],
  ['capacity', "what's the capacity of {T}"], ['capacity', "how big is {T}"], ['capacity', "storage capacity at {T}"], ['capacity', "how many tanks does {T} have"],
  // cover and run-out
  ['cover', "how many days of {P} [cover|stock] (does {T} have|at {T})"], ['cover', "[lowest|tightest] stock cover", { rank: 'min' }], ['cover', "where is cover [lowest|tightest]", { rank: 'min' }], ['cover', "days of cover at {T}"], ['cover', "{P} cover [at|in] {T}"],
  ['cover', "how long will {P} last at {T}"], ['cover', "which product has the least cover", { rank: 'min' }], ['cover', "stock cover (for {P}) across the network"], ['cover', "is {P} cover at {T} above {N} days", { thr: true }], ['cover', "how many days of stock do we have"], ['cover', "why is {P} cover low at {T}", { why: true }],
  ['runout', "when does {T} run out of {P}"], ['runout', "when will {P} run out at {T}"], ['runout', "is anything going to run out (in the next 3 days)"], ['runout', "any stock outs coming"], ['runout', "will {T} run dry (of {P}) {TIME}"],
  ['runout', "what runs out first"], ['runout', "when do we run out of {P}"], ['runout', "[stockouts|stock outs] in the next 72 hours"], ['runout', "is {T} going to run out of {P}"], ['runout', "why will {T} run out of {P}", { why: true }],
  // flows
  ['inflow', "how much is coming in [at|to] {T}"], ['inflow', "[receipts|receiving rate|inbound flow] at {T}"], ['inflow', "what's flowing into {T}"], ['inflow', "how much product is coming in (across the network)"], ['inflow', "what is {T} receiving {TIME}"],
  ['outflow', "how much is going out [at|from] {T}"], ['outflow', "dispatch rate at {T}"], ['outflow', "outbound flow (at {T})"], ['outflow', "how much are we [sending out|dispatching] {TIME}"], ['outflow', "what's leaving {T}"],
  ['throughput', "busiest terminal", { rank: 'max' }], ['throughput', "which terminal is [busiest|the busiest] (right now)", { rank: 'max' }], ['throughput', "[top|top {N}] busiest terminals", { rank: 'max' }], ['throughput', "throughput at {T} {TIME}"], ['throughput', "how busy is {T}"],
  ['throughput', "quietest terminal", { rank: 'min' }], ['throughput', "how much did {T} move {TIME}"], ['throughput', "compare throughput at {T} and {T2}", { compare: true }], ['throughput', "is {T} busier than {T2}", { compare: true }], ['throughput', "is throughput at {T} going up or down", { trend: true }],
  // trucks
  ['trucks', "how many trucks [loaded|have loaded] (at {T}) {TIME}"], ['trucks', "trucks (at {T}) {TIME}"], ['trucks', "how many [tankers|lorries|trucks] at {T}"], ['trucks', "gantry [status|activity] at {T}"], ['trucks', "how's the gantry at {T}"],
  ['trucks', "how many loads (at {T}) {TIME}"], ['trucks', "which terminal loaded the most trucks", { rank: 'max' }], ['trucks', "truck queue at {T}"], ['trucks', "trucks today across the network"],
  ['turnaround', "truck turnaround at {T}"], ['turnaround', "how long do trucks wait at {T}"], ['turnaround', "[gate to gate|turnaround] time (at {T})"], ['turnaround', "which terminal has the slowest turnaround", { rank: 'max' }],
  // ships
  ['ships', "what's at berth (in|at) {T}"], ['ships', "ships [at|in] {T}"], ['ships', "which ships are alongside (at {T})"], ['ships', "how many ships are at berth (across the network)"], ['ships', "who's alongside at {T}"], ['ships', "ships at anchor (at {T})"],
  ['ships', "any ships waiting (at {T})"], ['ships', "which vessels are discharging"], ['ships', "how many [ships|vessels] [are there|do we have] (at {T})", { count: true }], ['ships', "berth status at {T}"],
  ['arrivals', "ships arriving {TIME}"], ['arrivals', "what's arriving (at {T}) {TIME}"], ['arrivals', "when is the next ship (due) (at {T})"], ['arrivals', "next arrival at {T}"], ['arrivals', "[which|what] ships are due {TIME}"], ['arrivals', "any vessels coming (in) {TIME}"],
  ['arrivals', "who is due at {T} {TIME}"], ['arrivals', "next [cargo|receipt] (of {P}) (at {T})"], ['arrivals', "when does the next {P} [cargo|ship] arrive (at {T})"], ['arrivals', "[upcoming|expected] arrivals (at {T})"],
  ['vessel', "where is {V}"], ['vessel', "where's {V} now"], ['vessel', "[status|position] of {V}"], ['vessel', "when does {V} arrive"], ['vessel', "what's {V} [doing|carrying]"], ['vessel', "tell me about {V}"], ['vessel', "when will {V} finish"], ['vessel', "find {V}"], ['vessel', "how far is {V}"], ['vessel', "eta (for|of) {V}"],
  ['late', "is it late"], ['late', "is {V} late"], ['late', "is {V} [delayed|on time]"], ['late', "is that ship (running) late"], ['late', "is it on time"], ['late', "is the ship delayed"],
  ['occupancy', "berth occupancy (at {T})"], ['occupancy', "how busy are the berths (at {T})"], ['occupancy', "berth utilisation (at {T})"], ['occupancy', "which terminal has the busiest berths", { rank: 'max' }],
  ['demurrage', "demurrage (at {T})"], ['demurrage', "how much demurrage [are we paying|have we got|is accruing]"], ['demurrage', "any ships on demurrage"], ['demurrage', "laytime at {T}"], ['demurrage', "demurrage forecast"], ['demurrage', "which ship has the most demurrage", { rank: 'max' }], ['demurrage', "demurrage {TIME}"],
  // money
  ['fees', "[fees|fee income|revenue] (at {T}) {TIME}"], ['fees', "how much did {T} earn {TIME}"], ['fees', "what [fees|revenue] did we make {TIME}"], ['fees', "which terminal earns the most", { rank: 'max' }], ['fees', "handling fees (at {T})"],
  ['margin', "[margin|profit] (at {T}) {TIME}"], ['margin', "[lowest|worst] margin", { rank: 'min' }], ['margin', "which terminal has the [lowest|worst] margin", { rank: 'min' }], ['margin', "which terminal makes the most money", { rank: 'max' }], ['margin', "is {T} profitable"],
  ['margin', "compare margin at {T} and {T2}", { compare: true }], ['margin', "is margin [going up|going down|improving] (at {T})", { trend: true }], ['margin', "margin per kilolitre at {T}"], ['margin', "top {N} terminals by margin", { rank: 'max' }], ['margin', "why is margin low at {T}", { why: true }],
  ['cost', "[costs|operating costs|opex] (at {T}) {TIME}"], ['cost', "how much does {T} cost to run"], ['cost', "what are we spending (at {T})"], ['cost', "most expensive terminal (to run)", { rank: 'max' }],
  ['value', "stock value (at {T})"], ['value', "how much is the stock worth (at {T})"], ['value', "what's the {P} at {T} worth"], ['value', "value of [our|the] inventory"], ['value', "which terminal holds the most value", { rank: 'max' }],
  ['losses', "losses (and gains) at {T} {TIME}"], ['losses', "which terminal has the worst losses", { rank: 'worst' }], ['losses', "[loss|gain|loss and gain] (percentage) at {T}"], ['losses', "are losses within tolerance (at {T})"], ['losses', "any terminals outside tolerance"], ['losses', "biggest losses {TIME}", { rank: 'max' }],
  ['losses', "how are losses trending (at {T})", { trend: true }], ['losses', "why are losses high at {T}", { why: true }],
  // quality, equipment, alarms, safety
  ['quality', "quality (at {T})"], ['quality', "any quality issues (at {T})"], ['quality', "how's quality (at {T})"], ['quality', "[samples|lab results] (at {T}) {TIME}"], ['quality', "anything off spec"], ['quality', "which series are drifting"], ['quality', "{P} quality at {T}"], ['quality', "[samples|batches] waiting for release"], ['quality', "any quality holds (at {T})"],
  ['equipment', "equipment status (at {T})"], ['equipment', "how are the pumps (at {T})"], ['equipment', "any pumps [on watch|vibrating|in trouble]"], ['equipment', "maintenance (at {T})"], ['equipment', "work orders (at {T})"], ['equipment', "[meter|meters] drifting (at {T})"], ['equipment', "tank inspections due (at {T})"], ['equipment', "what's broken (at {T})"],
  ['alarms', "any alarms (at {T})"], ['alarms', "[alarms|alerts|exceptions] (at {T})"], ['alarms', "is anything alarming"], ['alarms', "what alarms are open"],
  ['safety', "safety (at {T})"], ['safety', "[near misses|incidents] (at {T}) {TIME}"], ['safety', "days without a lost time injury (at {T})"], ['safety', "how many permits are open (at {T})"], ['safety', "[safety record|safety performance] (at {T})"], ['safety', "any incidents {TIME}"],
  // energy
  ['energy', "[energy|power|electricity] (use) (at {T}) {TIME}"], ['energy', "how much power [does|is] {T} [use|using]"], ['energy', "how many megawatts (at the superhub)"], ['energy', "energy consumption (at {T})"], ['energy', "which terminal uses the most energy", { rank: 'max' }], ['energy', "kilowatt hours (at {T}) {TIME}"],
  ['steam', "steam (demand) (at the superhub)"], ['steam', "how much steam [are we using|is the superhub using]"], ['steam', "boiler [load|status]"],
  ['co2', "[emissions|co2|carbon] (at {T}) {TIME}"], ['co2', "co2 per kilolitre (at {T})"], ['co2', "carbon intensity (at {T})"], ['co2', "which terminal has the highest emissions (per kilolitre)", { rank: 'max' }], ['co2', "what's our carbon footprint {TIME}"], ['co2', "are emissions [going down|falling|rising]", { trend: true }],
  // weather
  ['weather', "weather [at|in] {T}"], ['weather', "what's the weather [like] [at|in] {T}"], ['weather', "how windy is it (at {T})"], ['weather', "[sea state|waves|wind] at {T}"], ['weather', "is it raining (at {T})"], ['weather', "weather (forecast) {TIME}"], ['weather', "any storms (coming)"],
  ['closures', "are any berths closed"], ['closures', "[berth closures|closed berths]"], ['closures', "is {T} closed (for weather)"], ['closures', "will the berths close {TIME}"], ['closures', "any weather closures (coming)"], ['closures', "can ships berth at {T} {TIME}"],
  // stations
  ['stations', "which stations are running low"], ['stations', "[fuel|petrol|gas] stations (near {T})"], ['stations', "any [stations|spbu] [running dry|low|empty]"], ['stations', "how are the stations (around {T})"], ['stations', "station stock (near {T})"], ['stations', "deliveries to stations {TIME}"], ['stations', "how many stations are low", { count: true }],
  // market
  ['fx', "exchange rate"], ['fx', "what's the rupiah (at|to the dollar)"], ['fx', "dollar rate"], ['fx', "how many rupiah to the dollar"], ['fx', "usd idr"], ['fx', "fx rate {TIME}"],
  ['price', "price of {P}"], ['price', "what's {P} [trading at|worth|costing]"], ['price', "[brent|crude] price"], ['price', "{P} price {TIME}"], ['price', "how much is a barrel of {P}"], ['price', "[market|product] prices"], ['price', "is the {P} price going up", { trend: true }],
  ['blends', "blending (at {T})"], ['blends', "any blends running (at {T})"], ['blends', "[blend|blends] in progress"], ['blends', "what's being blended at {T}"],
  ['time', "what time is it (in {T})"], ['time', "local time at {T}"], ['time', "what's the time"],
  // open a view
  ['open', "open {T}"], ['open', "show [me] {T}"], ['open', "go to {T}"], ['open', "take me to {T}"], ['open', "open {K} at {T}"], ['open', "show {K} (at {T})"], ['open', "open [the] 3d (view) of {K}"], ['open', "show the 3d of {K} (at {T})"],
  ['open', "open performance"], ['open', "show [me] [the] quality trends"], ['open', "open [the] [fuel stations|stations]"], ['open', "open [insights|reports|the network map|transfers|scheduling|blending|the map]"], ['open', "go to [performance|insights|quality]"], ['open', "show the [berth timeline|ship schedule]"],
  ['open', "put {T} on the big screen"], ['open', "put {T} up"], ['open', "show {T} on the wall"], ['open', "switch to {T}"], ['open', "bring up {T}"], ['open', "display {T}"], ['open', "pull up [the energy page|equipment|the money page]"],
  // what-if
  ['whatif', "what if {V} is {DUR} late"], ['whatif', "what [happens|would happen] if {V} is delayed (by) {DUR}"], ['whatif', "if {V} [arrives|comes in] {DUR} late"], ['whatif', "what if {V} is late"], ['whatif', "simulate {V} {DUR} late"],
  ['whatif', "what if the gantry at {T} [is down|goes down|closes] for {DUR}"], ['whatif', "what if the pipeline to {T} [is out|stops] for {DUR}"], ['whatif', "what if demand goes up {N} percent"], ['whatif', "what if every ship is {DUR} late"], ['whatif', "what if the berths at {T} close for {DUR}"],
  ['whatif', "run a scenario where {V} is {DUR} late"], ['whatif', "what if {V} [slips|is delayed] {DUR}"],
  // report
  ['report', "make the [weekly|monthly] report (for {T})"], ['report', "[weekly|monthly|daily] report (for {T})"], ['report', "[create|generate|build|prepare] a report (for {T})"], ['report', "report for {T} (for the last 7 days)"], ['report', "I need the [weekly|30 day] report (for {T})"], ['report', "print the report (for {T})"],
  // wall control
  ['next', "next"], ['next', "next view"], ['next', "skip [this|ahead]"], ['next', "move on"], ['next', "go to the next one"], ['prev', "previous"], ['prev', "go back"], ['prev', "previous view"], ['prev', "back one"], ['prev', "show the last one again"],
  ['pause', "pause"], ['pause', "hold [this|it] (here)"], ['pause', "stop cycling"], ['pause', "freeze the screen"], ['pause', "stay on this one"], ['pause', "pause the wall"], ['resume', "resume"], ['resume', "carry on (cycling)"], ['resume', "start cycling again"], ['resume', "keep going"], ['resume', "unpause"], ['resume', "play"],
  // small talk and dialogue
  ['help', "what can I say"], ['help', "help"], ['help', "what can you do"], ['help', "what [questions|things] can I ask"], ['help', "how does this work"], ['help', "give me some examples"], ['help', "what do you know"],
  ['greet', "good morning"], ['greet', "hello"], ['greet', "hi there"], ['greet', "good evening"], ['greet', "hey"], ['greet', "good afternoon (terminal)"],
  ['thanks', "thanks"], ['thanks', "thank you"], ['thanks', "cheers"], ['thanks', "great thanks"], ['thanks', "thanks a lot"], ['thanks', "that's great thank you"],
  ['who', "who are you"], ['who', "what are you"], ['who', "what's your name"], ['who', "are you a robot"], ['who', "who made you"], ['who', "are you listening"],
  ['yes', "yes"], ['yes', "yes please"], ['yes', "sure"], ['yes', "go ahead"], ['yes', "do it"], ['yes', "yeah"], ['yes', "please do"],
  ['no', "no"], ['no', "no thanks"], ['no', "not now"], ['no', "nope"], ['no', "never mind"],
  ['more', "tell me more"], ['more', "go on"], ['more', "more"], ['more', "what else"], ['more', "more details"], ['more', "anything else"],
  ['cancel', "stop"], ['cancel', "cancel"], ['cancel', "be quiet"], ['cancel', "stop talking"], ['cancel', "enough"],
  ['about', "what about {T}"], ['about', "and {T}"], ['about', "{T}"], ['about', "how about {T}"], ['about', "and {P}"], ['about', "what about {P}"], ['about', "same for {T}"], ['about', "and at {T}"], ['about', "{T} instead"], ['about', "what about {V}"],
];
const FILL_PRE = ['', '', '', '', 'uh ', 'um ', 'can you tell me ', 'hey terminal ', 'real quick ', 'so ', 'okay ', 'quick question ', 'could you tell me ', 'i want to know ', 'tell me ', 'terminal ', 'hey terminal, ', 'er ', 'do you know '];
const FILL_POST = ['', '', '', '', ' please', ' thanks', ' for me', ' mate', ' then'];
// speech-engine noise: homophones and near misses for the domain's words
const HOMO = { berth: ['birth'], berths: ['births'], ships: ['chips', 'ship'], ship: ['chip'], tank: ['thank'], fuel: ['fool'], weather: ['whether'], waves: ['ways'], wind: ['win'], diesel: ['deasel', 'd sell'], jet: ['get'],
  stock: ['stuck', 'stalk'], cover: ['covered'], full: ['fool'], brief: ['beef'], pause: ['paws'], next: ['text'], losses: ['lost is', 'lossies'], margin: ['margins', 'marjun'], trucks: ['trux', 'truck'], arriving: ['a riving'],
  report: ['rapport'], quality: ['quantity'], status: ['stratus'], terminal: ['terminals'], energy: ['energies'], emissions: ['omissions'], demurrage: ['the marriage', 'demurage'], ullage: ['ulladge', 'village'], throughput: ['through put'],
  four: ['for'], two: ['to', 'too'], eight: ['ate'], how: ['house'], what: ['what', 'wot'], is: ['his'], late: ['lake'], station: ['stations'], stations: ['station'], busiest: ['busy est'], pumps: ['bumps'], steam: ['stream'], price: ['prize'], level: ['label'] };
const NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENSW = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const say = n => n < 20 ? NUMW[n] : n < 100 ? TENSW[Math.floor(n / 10)] + (n % 10 ? ' ' + NUMW[n % 10] : '') : String(n);
function noisy(text, r) { // one to three changes a speech engine might make
  let w = text.split(' '); const k = 1 + Math.floor(r() * 3);
  for (let j = 0; j < k; j++) {
    const x = r();
    if (x < 0.32) { const i = w.findIndex((t, ii) => HOMO[t.toLowerCase()] && r() < 0.6 + ii * 0.02); if (i >= 0) { const o = HOMO[w[i].toLowerCase()]; w[i] = o[Math.floor(r() * o.length)]; } }
    else if (x < 0.5) { w = w.map(t => /^\d+$/.test(t) && +t < 100 && r() < 0.8 ? say(+t) : t); }
    else if (x < 0.66) { const i = w.findIndex(t => /^(the|is|a|of|at|in|are|does|do|to)$/i.test(t) && r() < 0.5); if (i >= 0 && w.length > 3) w.splice(i, 1); }
    else if (x < 0.76) { const i = Math.floor(r() * (w.length - 1)); if (w.length > 3 && /^[a-z]+$/.test(w[i]) && /^[a-z]+$/.test(w[i + 1]) && w[i].length < 6) w.splice(i, 2, w[i] + w[i + 1]); }
    else if (x < 0.86) { const i = Math.floor(r() * w.length); if (/^[a-z]{5,}$/i.test(w[i])) w[i] = w[i].replace(/([aeiou])([a-z])/i, '$1$2$2').replace(/oe/, 'u').replace(/k/, 'c'); }
    else { const i = Math.floor(r() * w.length); if (w.length > 4) w.splice(i, 0, ['uh', 'um', 'the', 'er', 'like'][Math.floor(r() * 5)]); }
  }
  return w.join(' ');
}

// ── expand one template ──
function expand(tpl, r, ent) {
  const [intent, pat, fixed = {}] = tpl;
  const lab = { intent, terms: [], prods: null, vessel: null, tank: null, time: null, ...('rank' in fixed ? { rank: fixed.rank } : {}), ...(fixed.compare ? { compare: true } : {}), ...(fixed.why ? { why: true } : {}), ...(fixed.trend ? { trend: true } : {}), ...(fixed.count ? { count: true } : {}) };
  let s = pat.replace(/\(([^()]*)\)/g, (m, x) => r() < 0.5 ? x : '').replace(/\[([^\[\]]*)\]/g, (m, x) => { const o = x.split('|'); return o[Math.floor(r() * o.length)]; });
  let noiseName = false;
  const pickTerm = (avoid) => { const ids = Object.keys(TERMS).filter(id => id !== avoid); const id = ids[Math.floor(r() * ids.length)]; let name = TERMS[id][Math.floor(r() * TERMS[id].length)];
    if (ent.noise && TERM_NOISE[id] && r() < 0.45) { name = TERM_NOISE[id][Math.floor(r() * TERM_NOISE[id].length)]; noiseName = true; } return [id, name]; };
  if (s.includes('{T}')) { const [id, n] = pickTerm(); lab.terms.push(id); s = s.replace('{T}', n); }
  if (s.includes('{T2}')) { const [id, n] = pickTerm(lab.terms[0]); lab.terms.push(id); s = s.replace('{T2}', n); }
  if (s.includes('{P}')) { const ks = Object.keys(PRODS), k = ks[Math.floor(r() * ks.length)], n = PRODS[k][Math.floor(r() * PRODS[k].length)]; lab.prods = FAM[k] || [k]; s = s.replace('{P}', n); }
  if (s.includes('{V}')) { const v = ent.vessels[Math.floor(r() * ent.vessels.length)], bare = v.replace(/^(MT|SPOB) /, ''), first = bare.split(' ')[0], uniq = ent.firsts[first] === 1;
    const forms = [v, bare, 'the ' + bare, ...(uniq ? [first, 'the ' + first] : [])]; lab.vessel = v; s = s.replace('{V}', forms[Math.floor(r() * forms.length)]); }
  if (s.includes('{K}')) { const n = 1 + Math.floor(r() * 12), f = TANKS(n); lab.tank = `T-${String(n).padStart(2, '0')}`; s = s.replace('{K}', f[Math.floor(r() * f.length)]); }
  if (s.includes('{TIME}')) { const ks = Object.keys(TIMES), k = r() < 0.3 ? null : ks[Math.floor(r() * ks.length)]; if (k) { lab.time = TIME_KIND[k]; s = s.replace('{TIME}', TIMES[k][Math.floor(r() * TIMES[k].length)]); } else s = s.replace('{TIME}', ''); }
  if (s.includes('{DUR}')) s = s.replace('{DUR}', DURS[Math.floor(r() * DURS.length)]);
  if (s.includes('{N}')) s = s.replace('{N}', String([3, 5, 7, 10, 20, 30, 50, 60, 70, 80, 85, 90][Math.floor(r() * 12)]));
  s = s.replace(/\s+/g, ' ').trim();
  if (ent.fill) s = FILL_PRE[Math.floor(r() * FILL_PRE.length)] + s + FILL_POST[Math.floor(r() * FILL_POST.length)];
  if (/^(yes|no|more|cancel|thanks|greet|next|prev|pause|resume)$/.test(intent) && ent.fill) s = s.replace(/^(uh |um |so |okay |er )/, ''); // fillers don't wrap one-word commands much
  if (ent.noise) s = noisy(s, r);
  return { text: s.replace(/\s+/g, ' ').trim(), ...lab, noisy: !!ent.noise || noiseName };
}

export async function build({ total = 100000, seed = 7 } = {}) {
  const D = await imp('data.js'); D.tick();
  const E = await imp('sim/engine.js?v=2'), W = await imp('sim/world.js?v=2');
  const vessels = [...new Set([...E.VESSELS, ...E.FLEET, ...W.voyages().map(v => v.vessel)])].filter(v => /^MT /.test(v));
  const firsts = {}; vessels.forEach(v => { const f = v.replace(/^(MT|SPOB) /, '').split(' ')[0]; firsts[f] = (firsts[f] || 0) + 1; });
  const r = rng(seed), seen = new Set(), rows = [];
  // held out: about one template in eight (never the only template of an intent), chosen by a hash of its pattern
  const byIntent = {}; TEMPLATES.forEach((t, i) => { (byIntent[t[0]] = byIntent[t[0]] || []).push(i); });
  const held = new Set(TEMPLATES.map((t, i) => i).filter(i => byIntent[TEMPLATES[i][0]].length >= 4 && hash(TEMPLATES[i][1]) % 8 === 3));
  const per = Math.ceil(total * 1.6 / TEMPLATES.length);
  TEMPLATES.forEach((tpl, i) => {
    let made = 0;
    for (let a = 0; a < per * 6 && made < per; a++) {
      const noise = r() < 0.35, ex = expand(tpl, r, { vessels, firsts, noise, fill: r() < 0.55 });
      const k = ex.text.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
      rows.push({ ...ex, tpl: i, held: held.has(i) }); made++;
    }
  });
  // shuffle and trim to the target size, then split 80/10/10 (held-out templates form their own set)
  for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }
  const keep = rows.slice(0, total), out = { train: [], dev: [], test: [], heldout: [] };
  keep.forEach((x, i) => { if (x.held) out.heldout.push(x); else { const u = (hash(x.text) % 10); (u === 0 ? out.dev : u === 1 ? out.test : out.train).push(x); } });
  const vocab = new Set(); TEMPLATES.forEach(t => t[1].replace(/\{[A-Z0-9]+\}/g, ' ').replace(/[\[\]()|,'?]/g, ' ').toLowerCase().split(/\s+/).forEach(w => w && vocab.add(w)));
  FILL_PRE.concat(FILL_POST).join(' ').replace(/,/g, ' ').split(/\s+/).forEach(w => w && vocab.add(w));
  return { ...out, vessels, vocab: [...vocab].sort(), held: [...held], templates: TEMPLATES.length };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const C = await build({ total: +(process.argv[2] || 100000) });
  const dir = path.join(ROOT, 'tools', 'voice-corpus'); fs.mkdirSync(dir, { recursive: true });
  for (const k of ['train', 'dev', 'test', 'heldout']) fs.writeFileSync(path.join(dir, k + '.jsonl'), C[k].map(x => JSON.stringify(x)).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ vessels: C.vessels, vocab: C.vocab, held: C.held, templates: C.templates }, null, 1));
  console.log(`corpus: ${C.train.length} train, ${C.dev.length} dev, ${C.test.length} test, ${C.heldout.length} held-out (${C.held.length} of ${C.templates} templates held out)`);
}
