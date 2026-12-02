// Safety data sheets: a GHS summary for every product, component, base oil, additive and grease material in the network,
// opened from any product (tank, transfer, sample, superhub drawer, search). Typical classification for the product type,
// organised like the 16-section SDS; it is not a supplier's sheet, and the view says so. Shared by the console and the app.
// sdsFor(code, D) → data; sdsView(h, D, code, o) → React element; SDS_CSS → styles (light, dark, print).

export const H = {
  H224: 'Extremely flammable liquid and vapour', H225: 'Highly flammable liquid and vapour', H226: 'Flammable liquid and vapour',
  H302: 'Harmful if swallowed', H304: 'May be fatal if swallowed and enters airways', H314: 'Causes severe skin burns and eye damage',
  H315: 'Causes skin irritation', H317: 'May cause an allergic skin reaction', H318: 'Causes serious eye damage', H319: 'Causes serious eye irritation',
  H332: 'Harmful if inhaled', H336: 'May cause drowsiness or dizziness', H340: 'May cause genetic defects', H350: 'May cause cancer',
  H351: 'Suspected of causing cancer', H361: 'Suspected of damaging fertility or the unborn child', H373: 'May cause damage to organs through prolonged or repeated exposure',
  H411: 'Toxic to aquatic life with long lasting effects', H412: 'Harmful to aquatic life with long lasting effects', H413: 'May cause long lasting harmful effects to aquatic life',
};
// pictogram ids: flame (GHS02), corrosion (GHS05), exclamation (GHS07), health (GHS08), environment (GHS09)
export const PIC_NAME = { flame: 'Flammable (GHS02)', corrosion: 'Corrosive (GHS05)', exclamation: 'Harmful or irritant (GHS07)', health: 'Serious health hazard (GHS08)', environment: 'Hazardous to the aquatic environment (GHS09)' };

const FIRE_FUEL = { media: 'Foam (AFFF or alcohol-resistant), dry chemical powder, CO₂. Water spray only to cool tanks and exposed equipment.', avoid: 'A direct water jet: it spreads burning product.', special: 'Vapour is heavier than air, travels along the ground and can flash back from a distant ignition source. Containers exposed to fire can rupture.' };
const FIRE_OIL = { media: 'Foam, dry chemical powder, CO₂, water spray or fog.', avoid: 'A direct water jet onto hot or burning oil.', special: 'Burns with thick smoke containing carbon monoxide and oxides of sulphur and phosphorus. Hot oil and mist are combustible.' };
const AID_FUEL = { inhaled: 'Move to fresh air and keep at rest. Give oxygen if breathing is difficult; get medical help if symptoms persist.', skin: 'Remove contaminated clothing. Wash skin with soap and water.', eyes: 'Rinse with plenty of water for at least 15 minutes, holding the eyelids open.', swallowed: 'Do not induce vomiting: aspiration into the lungs can be fatal. Get medical help at once.' };
const AID_OIL = { inhaled: 'Move to fresh air if mist or vapour from hot oil causes discomfort.', skin: 'Wash with soap and water. A high-pressure injection injury needs a surgeon at once, even if the wound looks small.', eyes: 'Rinse with water for several minutes.', swallowed: 'Rinse the mouth. Do not induce vomiting. Get medical advice if unwell.' };
const SPILL_FUEL = ['Remove every ignition source; stop hot work and vehicles nearby', 'Stop the leak if it is safe; isolate and earth equipment', 'Contain with sand, earth or booms; keep out of drains and water', 'Blanket a large pool with foam to suppress vapour', 'Recover into earthed, closed containers'];
const SPILL_OIL = ['Stop the leak if it is safe', 'Contain with absorbent, sand or booms; keep out of drains and water', 'Floors become very slippery: clean up promptly', 'Recover into closed containers for re-refining or disposal'];
const OEL = 'Follow the occupational exposure limits in force (in Indonesia, Permenaker No. 5 of 2018).';
const DISP = 'Dispose of as hazardous waste through a licensed contractor; do not discharge to drains, soil or water.';

// one profile per product type; per-code values (properties, name) are filled in below
const PROFILES = {
  gasoline: {
    type: 'Motor gasoline', signal: 'Danger', pics: ['flame', 'health', 'exclamation', 'environment'],
    h: ['H224', 'H304', 'H315', 'H336', 'H340', 'H350', 'H361', 'H411'],
    aid: AID_FUEL, fire: FIRE_FUEL, spill: SPILL_FUEL,
    handling: 'Earth and bond tanks, trucks and hoses; load at limited speed until the fill pipe is covered. Store in floating-roof tanks or with vapour recovery, away from oxidisers. No smoking, no open flames.',
    ppe: { eyes: 'Chemical goggles', hands: 'Nitrile gloves', body: 'Antistatic, flame-resistant workwear', breathing: 'Organic-vapour (type A) respirator in confined spaces or high vapour' },
    oel: 'Contains benzene, a known human carcinogen: keep exposure as low as reasonably practicable. ' + OEL,
    props: { flash: '< −40 °C', boil: '25 – 215 °C', dens: '720 – 775 kg/m³', vp: '45 – 90 kPa (RVP)', auto: 'about 280 °C', lfl: '1.4 – 7.6 % v/v' },
    un: 'UN 1203', ship: 'GASOLINE (motor spirit)', cls: '3', pg: 'II', mp: true,
    eco: 'Toxic to aquatic life with long lasting effects. Floats and evaporates; the vapour forms ozone in sunlight.',
  },
  naphtha: null, // filled from gasoline below
  diesel: {
    type: 'Diesel fuel', signal: 'Danger', pics: ['flame', 'health', 'exclamation', 'environment'],
    h: ['H226', 'H304', 'H315', 'H332', 'H351', 'H373', 'H411'],
    aid: AID_FUEL, fire: FIRE_FUEL, spill: SPILL_FUEL,
    handling: 'Earth and bond during transfer; the fuel can build static charge. Keep away from heat and open flames. Biodiesel blends: keep tanks dry and limit storage time to avoid oxidation and microbial growth.',
    ppe: { eyes: 'Safety glasses with side shields', hands: 'Nitrile gloves', body: 'Long-sleeved workwear', breathing: 'Organic-vapour respirator where mist or vapour is generated' },
    oel: OEL, props: { flash: '≥ 52 °C', boil: '150 – 380 °C', dens: '815 – 860 kg/m³', vp: '< 1 kPa at 40 °C', auto: 'about 230 °C', lfl: '0.6 – 6.5 % v/v' },
    un: 'UN 1202', ship: 'DIESEL FUEL', cls: '3', pg: 'III', mp: true,
    eco: 'Toxic to aquatic life with long lasting effects. Forms a film on water that limits oxygen transfer.',
  },
  jet: {
    type: 'Aviation turbine fuel', signal: 'Danger', pics: ['flame', 'health', 'exclamation', 'environment'],
    h: ['H226', 'H304', 'H315', 'H336', 'H411'],
    aid: AID_FUEL, fire: FIRE_FUEL, spill: SPILL_FUEL,
    handling: 'Earth and bond; aviation fuel builds static charge readily, so keep filter and hose velocities within limits. Drain water from sumps daily. Keep the product clean and dry; every receipt is tested before release.',
    ppe: { eyes: 'Chemical goggles', hands: 'Nitrile gloves', body: 'Antistatic, flame-resistant workwear', breathing: 'Organic-vapour respirator in tanks and confined spaces' },
    oel: OEL, props: { flash: '≥ 38 °C', boil: '150 – 300 °C', dens: '775 – 840 kg/m³', vp: '< 1 kPa at 20 °C', auto: 'about 220 °C', lfl: '0.7 – 5 % v/v', freeze: '≤ −47 °C' },
    un: 'UN 1863', ship: 'FUEL, AVIATION, TURBINE ENGINE', cls: '3', pg: 'III', mp: true,
    eco: 'Toxic to aquatic life with long lasting effects.',
  },
  hefa: {
    type: 'Synthetic paraffinic kerosene (HEFA-SPK)', signal: 'Danger', pics: ['flame', 'health'],
    h: ['H226', 'H304'], aid: AID_FUEL, fire: FIRE_FUEL, spill: SPILL_FUEL,
    handling: 'Handle as jet fuel: earth and bond, keep clean and dry, test before blending.',
    ppe: { eyes: 'Chemical goggles', hands: 'Nitrile gloves', body: 'Antistatic workwear', breathing: 'Organic-vapour respirator in confined spaces' },
    oel: OEL, props: { flash: '≥ 38 °C', boil: '150 – 300 °C', dens: '730 – 770 kg/m³', vp: '< 1 kPa at 20 °C', auto: 'about 230 °C', lfl: '0.7 – 5 % v/v' },
    un: 'UN 1863', ship: 'Transported as jet fuel blending component while its flash point is below 60 °C', cls: '3', pg: 'III', mp: false,
    eco: 'Low aromatic content; spills still harm aquatic life and must be contained.',
  },
  fame: {
    type: 'Fatty acid methyl ester (biodiesel, B100)', signal: null, pics: [], h: [],
    aid: { ...AID_OIL, swallowed: 'Rinse the mouth; get medical advice if unwell.' }, fire: { ...FIRE_OIL, special: 'Rags and absorbents soaked with FAME can heat up on their own and ignite: keep them wet in closed metal bins.' }, spill: SPILL_OIL,
    handling: 'Keep tanks dry and nitrogen-blanketed where possible; FAME absorbs water and oxidises. Heat tracing may be needed below its cloud point.',
    ppe: { eyes: 'Safety glasses', hands: 'Nitrile gloves', body: 'Workwear', breathing: 'Not normally needed' },
    oel: OEL, props: { flash: '≥ 100 °C', boil: '> 300 °C', dens: '860 – 900 kg/m³', vp: 'negligible', auto: 'about 260 °C', cloud: '10 – 16 °C (palm-based)' },
    un: null, ship: 'Not regulated for transport', cls: null, pg: null, mp: false,
    eco: 'Readily biodegradable. Spills still form films on water and must be contained.',
  },
  baseoil: {
    type: 'Base oil (highly refined)', signal: null, pics: [], h: [],
    aid: AID_OIL, fire: FIRE_OIL, spill: SPILL_OIL,
    handling: 'Avoid generating mist. Keep away from strong oxidisers. Heated storage: keep below the flash point and vent safely.',
    ppe: { eyes: 'Safety glasses', hands: 'Nitrile gloves for prolonged contact', body: 'Workwear', breathing: 'Not normally needed; mist filter where oil mist forms' },
    oel: 'Oil mist (highly refined mineral oil): ACGIH TLV 5 mg/m³, inhalable fraction. ' + OEL,
    props: { flash: '> 200 °C', boil: '> 300 °C', dens: '850 – 890 kg/m³', vp: 'negligible', auto: '> 300 °C', visc: 'see product' },
    un: null, ship: 'Not regulated for transport', cls: null, pg: null, mp: false,
    eco: 'Not classified. Persistent in water and soil; prevent spills reaching drains.',
  },
  lube: {
    type: 'Finished lubricant', signal: null, pics: [], h: [],
    aid: AID_OIL, fire: FIRE_OIL, spill: SPILL_OIL,
    handling: 'Avoid prolonged skin contact and oil mist. Keep containers closed and dry. Used engine oil contains combustion products: handle it as hazardous waste.',
    ppe: { eyes: 'Safety glasses', hands: 'Nitrile gloves for prolonged contact', body: 'Workwear', breathing: 'Not normally needed' },
    oel: 'Oil mist: ACGIH TLV 5 mg/m³, inhalable fraction. ' + OEL,
    props: { flash: '200 – 240 °C (COC)', boil: '> 300 °C', dens: 'see product', vp: 'negligible', auto: '> 300 °C' },
    un: null, ship: 'Not regulated for transport', cls: null, pg: null, mp: false,
    eco: 'Not classified for the environment, but oil must not reach drains, soil or water.',
  },
  grease: {
    type: 'Lubricating grease', signal: null, pics: [], h: [],
    aid: AID_OIL, fire: FIRE_OIL, spill: ['Scrape up into closed containers', 'Clean residues with absorbent', 'Keep out of drains'],
    handling: 'Keep containers closed to avoid contamination. Grease guns and high-pressure lines can inject grease through the skin.',
    ppe: { eyes: 'Safety glasses', hands: 'Nitrile gloves', body: 'Workwear', breathing: 'Not needed' },
    oel: OEL, props: { flash: '> 200 °C (base oil)', boil: '> 300 °C', dens: '900 – 950 kg/m³', vp: 'negligible', drop: '≥ 180 °C' },
    un: null, ship: 'Not regulated for transport', cls: null, pg: null, mp: false,
    eco: 'Not classified. Collect and dispose of used grease as oily waste.',
  },
  addZn: {
    type: 'Lubricant additive package (contains zinc dialkyldithiophosphate)', signal: 'Danger', pics: ['corrosion', 'environment'],
    h: ['H318', 'H411'], aid: { ...AID_OIL, eyes: 'Rinse at once with water for at least 15 minutes, holding the eyelids open, and get medical help.' }, fire: FIRE_OIL, spill: SPILL_OIL,
    handling: 'Handle in closed systems; heat gently and never above the supplier’s maximum (decomposition releases hydrogen sulphide and sulphur oxides). Keep away from strong acids and oxidisers.',
    ppe: { eyes: 'Chemical goggles or face shield', hands: 'Nitrile gloves', body: 'Chemical-resistant apron', breathing: 'Respirator if heated vapour is released' },
    oel: OEL, props: { flash: '> 100 °C', boil: 'decomposes', dens: '1,000 – 1,150 kg/m³', vp: 'negligible', auto: 'not determined' },
    un: 'UN 3082', ship: 'ENVIRONMENTALLY HAZARDOUS SUBSTANCE, LIQUID, N.O.S. (zinc dialkyldithiophosphate)', cls: '9', pg: 'III', mp: true,
    eco: 'Toxic to aquatic life with long lasting effects.',
  },
  addIrr: {
    type: 'Lubricant additive package (zinc-free)', signal: 'Warning', pics: ['exclamation'],
    h: ['H315', 'H319', 'H412'], aid: AID_OIL, fire: FIRE_OIL, spill: SPILL_OIL,
    handling: 'Handle in closed systems; heat gently within the supplier’s limits. Keep away from strong oxidisers.',
    ppe: { eyes: 'Chemical goggles', hands: 'Nitrile gloves', body: 'Workwear', breathing: 'Not normally needed' },
    oel: OEL, props: { flash: '> 150 °C', boil: 'decomposes', dens: '900 – 1,050 kg/m³', vp: 'negligible', auto: 'not determined' },
    un: null, ship: 'Not regulated for transport', cls: null, pg: null, mp: false, eco: 'Harmful to aquatic life with long lasting effects.',
  },
  addNC: {
    type: 'Lubricant additive (in mineral oil carrier)', signal: null, pics: [], h: [],
    aid: AID_OIL, fire: FIRE_OIL, spill: SPILL_OIL,
    handling: 'Viscous: heat gently to handle. Keep containers closed.',
    ppe: { eyes: 'Safety glasses', hands: 'Nitrile gloves', body: 'Workwear', breathing: 'Not needed' },
    oel: OEL, props: { flash: '> 150 °C', boil: '> 300 °C', dens: '850 – 950 kg/m³', vp: 'negligible', auto: '> 300 °C' },
    un: null, ship: 'Not regulated for transport', cls: null, pg: null, mp: false, eco: 'Not classified.',
  },
  lioh: {
    type: 'Lithium hydroxide monohydrate (grease raw material)', signal: 'Danger', pics: ['corrosion', 'exclamation'],
    h: ['H302', 'H314'], aid: { inhaled: 'Move to fresh air; get medical help if dust was inhaled.', skin: 'Remove clothing; rinse skin with water for at least 15 minutes. Get medical help.', eyes: 'Rinse at once with water for at least 15 minutes and get medical help without delay.', swallowed: 'Rinse the mouth; do not induce vomiting. Get medical help at once.' },
    fire: { media: 'Use media suitable for the surrounding fire.', avoid: '—', special: 'Not combustible. Reacts with acids, releasing heat.' },
    spill: ['Avoid raising dust', 'Sweep or vacuum into closed, labelled containers', 'Keep out of drains'],
    handling: 'Strongly alkaline dust: charge into the kettle through closed systems with dust extraction. Keep dry and away from acids.',
    ppe: { eyes: 'Goggles and face shield', hands: 'Alkali-resistant gloves', body: 'Chemical suit for charging', breathing: 'P3 particulate respirator' },
    oel: OEL, props: { flash: 'not applicable', boil: 'decomposes', dens: '1,510 kg/m³ (solid)', vp: 'negligible', auto: 'not applicable' },
    un: 'UN 2680', ship: 'LITHIUM HYDROXIDE', cls: '8', pg: 'II', mp: false, eco: 'Raises the pH of water; prevent release.',
  },
  eyeirr: {
    type: 'Grease raw material', signal: 'Warning', pics: ['exclamation'], h: ['H319'],
    aid: AID_OIL, fire: { ...FIRE_OIL, special: 'Fine dust can form an explosive mixture in air.' }, spill: ['Avoid raising dust', 'Sweep into closed containers'],
    handling: 'Avoid dust; use extraction when charging. Keep dry.', ppe: { eyes: 'Goggles', hands: 'Gloves', body: 'Workwear', breathing: 'Dust mask where dust forms' },
    oel: OEL, props: { flash: '> 200 °C', boil: 'decomposes', dens: 'about 1,000 kg/m³', vp: 'negligible', auto: 'not determined' },
    un: null, ship: 'Not regulated for transport', cls: null, pg: null, mp: false, eco: 'Not classified.',
  },
  solid: {
    type: 'Grease raw material', signal: null, pics: [], h: [],
    aid: AID_OIL, fire: { ...FIRE_OIL, special: 'Fine dust can form an explosive mixture in air.' }, spill: ['Avoid raising dust', 'Sweep into closed containers'],
    handling: 'Avoid dust; use extraction when charging. Keep dry.', ppe: { eyes: 'Safety glasses', hands: 'Gloves', body: 'Workwear', breathing: 'Dust mask where dust forms' },
    oel: OEL, props: { flash: 'not applicable', boil: 'not applicable', dens: 'see product', vp: 'negligible', auto: 'not determined' },
    un: null, ship: 'Not regulated for transport', cls: null, pg: null, mp: false, eco: 'Not classified.',
  },
  slop: {
    type: 'Slop oil (mixed petroleum)', signal: 'Danger', pics: ['flame', 'health', 'environment'], h: ['H226', 'H304', 'H351', 'H411'],
    aid: AID_FUEL, fire: FIRE_FUEL, spill: SPILL_FUEL,
    handling: 'Composition varies: handle as its most hazardous constituent (it may contain gasoline). Earth and bond; keep closed.',
    ppe: { eyes: 'Chemical goggles', hands: 'Nitrile gloves', body: 'Antistatic workwear', breathing: 'Organic-vapour respirator' },
    oel: OEL, props: { flash: 'varies; assume < 60 °C', boil: 'varies', dens: '800 – 900 kg/m³', vp: 'varies', auto: 'varies' },
    un: 'UN 1993', ship: 'FLAMMABLE LIQUID, N.O.S. (petroleum mixture)', cls: '3', pg: 'III', mp: true, eco: 'Toxic to aquatic life with long lasting effects.',
  },
};
PROFILES.naphtha = { ...PROFILES.gasoline, type: 'Light naphtha (gasoline component)', h: ['H224', 'H304', 'H315', 'H336', 'H340', 'H350', 'H411'], props: { ...PROFILES.gasoline.props, dens: '650 – 720 kg/m³', boil: '25 – 130 °C' }, un: 'UN 1268', ship: 'PETROLEUM DISTILLATES, N.O.S. (light naphtha)' };
PROFILES.homc = { ...PROFILES.gasoline, type: 'High-octane gasoline component', props: { ...PROFILES.gasoline.props, dens: '740 – 800 kg/m³' } };

// base oils: viscosity, flash point and the aspiration hazard of the thinnest ones
const BASE = { 'G1-SN150': ['30 mm²/s at 40 °C', '≥ 210 °C'], 'G1-SN500': ['95 mm²/s at 40 °C', '≥ 240 °C'], 'G1-BS150': ['480 mm²/s at 40 °C', '≥ 290 °C'], 'G2-150N': ['30 mm²/s at 40 °C', '≥ 210 °C'], 'G2-600N': ['110 mm²/s at 40 °C', '≥ 250 °C'],
  'G3-4': ['19 mm²/s at 40 °C', '≥ 215 °C', true], 'G3-6': ['33 mm²/s at 40 °C', '≥ 230 °C'], 'PAO-6': ['31 mm²/s at 40 °C', '≥ 240 °C'], 'PAO-40': ['400 mm²/s at 40 °C', '≥ 280 °C'], 'EST-DE': ['27 mm²/s at 40 °C', '≥ 230 °C'], PAG: ['46 mm²/s at 40 °C', '≥ 240 °C'], 'WO-H1': ['68 mm²/s at 40 °C', '≥ 220 °C'] };
const ADD_ZN = new Set(['DI-HDD', 'DI-HAW', 'DI-MAR', 'DI-IGO', 'DI-GRS', 'DI-DTF']), ADD_IRR = new Set(['DI-RR', 'DI-GEO', 'DI-HZF', 'DI-CMP', 'DI-TUR', 'DI-CIR', 'AO-HTO']);

function profileFor(code, p) {
  if (/^R(90|92|95|98)$/.test(code)) return 'gasoline';
  if (code === 'NAP') return 'naphtha'; if (code === 'HOMC') return 'homc';
  if (/^B(0|40)$/.test(code) || (p && p.fam === 'Diesel')) return 'diesel';
  if (/^J/.test(code) || code === 'JFC') return 'jet';
  if (code === 'HEFA') return 'hefa'; if (code === 'FAME') return 'fame';
  if (BASE[code] || (p && p.fam === 'Base oil')) return 'baseoil';
  if (ADD_ZN.has(code)) return 'addZn'; if (ADD_IRR.has(code)) return 'addIrr'; if (p && p.fam === 'Lubricant additive') return 'addNC';
  if (code === 'LIOH') return 'lioh'; if (code === 'AZA') return 'eyeirr'; if (p && p.fam === 'Grease raw material') return 'solid';
  if (code === 'SLOP') return 'slop'; if (code === 'FLUSH' || code === 'REWORK') return 'lube';
  if (p && /grease/i.test(p.fam || '')) return 'grease';
  if (p && p.lube) return 'lube';
  return null;
}
export function sdsFor(code, D) {
  const p = D.prod(code), key = profileFor(code, p); if (!key) return null;
  const P = PROFILES[key], out = { ...P, code, name: p.label || code, key, props: { ...P.props }, h: P.h.slice(), pics: P.pics.slice(), signal: P.signal, notes: [] };
  if (key === 'diesel' && code === 'B40') { out.props.dens = '830 – 880 kg/m³'; out.props.flash = '≥ 55 °C'; out.notes.push('Blend of 60 % diesel and 40 % FAME: classified as diesel. FAME raises the cloud point and absorbs water; keep tanks dry.'); }
  if (key === 'jet' && /J2|J53/.test(code)) out.notes.push(`Contains ${code === 'J2' ? '2' : '5.3'} % synthetic paraffinic kerosene (HEFA-SPK), blended and certified to the jet fuel specification.`);
  if (key === 'baseoil' && BASE[code]) { const [v, f, asp] = BASE[code]; out.props.visc = v; out.props.flash = f; if (asp) { out.signal = 'Danger'; out.pics = ['health']; out.h = ['H304']; out.notes.push('Viscosity at or below 20.5 mm²/s at 40 °C: classified as an aspiration hazard.'); } if (p.dens) out.props.dens = `${p.dens} kg/m³ at 15 °C`; }
  if ((key === 'lube' || key === 'grease') && p.dens) out.props.dens = `${p.dens} kg/m³ at 15 °C`;
  if (key === 'lube' && /engine/i.test(p.fam || '')) out.notes.push('Used engine oil is classified separately: it can contain polycyclic aromatics and metals from combustion.');
  if (key === 'lube' && /Hydraulic/i.test(p.fam || '') && /AW|ZDDP|HM/i.test(p.label || '')) { out.h = ['H412']; out.eco = 'Harmful to aquatic life with long lasting effects (anti-wear additive).'; }
  if (key === 'grease' && /LI|Li|lithium/i.test(p.label || '')) out.notes.push('Lithium or lithium-complex soap thickener.');
  return out;
}

// GHS pictograms: a red diamond with a black symbol (drawn, not glyphs)
// each symbol is a list of [element, attributes] drawn in black (and white for cut-outs) inside the red-bordered diamond
const K = '#111', W = '#fff';
export const SYM = {
  flame: [['path', { d: 'M24 33.5c-5 0-8.2-3.1-8.2-7.3 0-3.7 2.6-5.7 3.9-9.4 1.8 2.6 1.9 4.6 1.1 6.6 2.2-1.3 3.7-4.4 3-9.4 4.4 3.1 8.4 7.4 8.4 12.2 0 4.2-3.2 7.3-8.2 7.3z', fill: K }], ['rect', { x: 14, y: 35.5, width: 20, height: 2.2, rx: .4, fill: K }]],
  exclamation: [['path', { d: 'M21.8 11.5h4.4l-.7 15.5h-3z', fill: K }], ['circle', { cx: 24, cy: 31.6, r: 2.3, fill: K }]],
  health: [['circle', { cx: 24, cy: 13.6, r: 3.3, fill: K }], ['path', { d: 'M15 35.5c0-9 3.6-15.3 9-15.3s9 6.3 9 15.3z', fill: K }],
    ['path', { d: 'M24 22.6l1.3 3 3.3.1-2.6 2 .9 3.2-2.9-1.9-2.9 1.9.9-3.2-2.6-2 3.3-.1z', fill: W }]],
  environment: [['path', { d: 'M12.5 34.5h23', stroke: K, strokeWidth: 1.8, strokeLinecap: 'round' }], ['path', { d: 'M18.5 34.5V20M18.5 25.5l-3.4-3.3M18.5 23.2l3-3.4M18.5 28.2l3.2-2.4', stroke: K, strokeWidth: 1.7, strokeLinecap: 'round' }],
    ['ellipse', { cx: 28.4, cy: 30.6, rx: 4.6, ry: 2.3, fill: K }], ['path', { d: 'M32.6 30.6l3.2-2.3v4.6z', fill: K }], ['circle', { cx: 26.2, cy: 30.1, r: .7, fill: W }]],
  corrosion: [['path', { d: 'M13.4 13.8l6.2 3.6-2.4 4.1-6.2-3.6z', fill: K }], ['path', { d: 'M27.2 13.8l6.2 3.6-2.4 4.1-6.2-3.6z', fill: K }],
    ['circle', { cx: 18.6, cy: 24, r: 1 }], ['circle', { cx: 18.6, cy: 27.3, r: 1 }], ['circle', { cx: 32.4, cy: 24, r: 1 }], ['circle', { cx: 32.4, cy: 27.3, r: 1 }],
    ['path', { d: 'M12 31h11.5v3.6H12z', fill: K }], ['path', { d: 'M16.6 31c.4 1.6 1.4 2.2 2.6 2.2s2.2-.6 2.6-2.2z', fill: W }],
    ['path', { d: 'M25.5 31H37v3.6H25.5z', fill: K }], ['path', { d: 'M30.1 31c.4 1.6 1.4 2.2 2.6 2.2s2.2-.6 2.6-2.2z', fill: W }]],
};
function pictogram(h, id, size = 44) {
  return h('svg', { key: id, width: size, height: size, viewBox: '0 0 48 48', role: 'img', 'aria-label': PIC_NAME[id], className: 'sds-pic' },
    h('title', null, PIC_NAME[id]),
    h('path', { d: 'M24 2.5L45.5 24 24 45.5 2.5 24z', fill: '#fff', stroke: '#d6001c', strokeWidth: 3.2, strokeLinejoin: 'round' }),
    ...SYM[id].map(([tag, at], i) => h(tag, { key: i, fill: K, ...at })));
}

export const SDS_CSS = `
.sds{display:flex;flex-direction:column;gap:22px;font-size:13px;line-height:1.5;color:var(--ink)}
.sds h2{margin:0;font-size:20px;font-weight:500;letter-spacing:-.01em;line-height:1.25}
.sds h3{margin:0 0 8px;font-size:13.5px;font-weight:600}
.sds-sub{color:var(--ink3);font-size:12px;margin-top:4px}
.sds-head{display:flex;flex-direction:column;gap:12px}
.sds-sig{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.sds-word{font-size:15px;font-weight:600;letter-spacing:.01em}
.sds-word[data-s="Danger"]{color:var(--critInk,#f0473d)}.sds-word[data-s="Warning"]{color:var(--warnInk,#f2a43a)}.sds-word[data-s="none"]{color:var(--ink2);font-weight:500}
.sds-pics{display:flex;gap:6px;flex-wrap:wrap}
.sds-un{font-variant-numeric:tabular-nums;color:var(--ink2)}
.sds-held{padding:10px 12px;border-radius:12px;background:var(--surf2);font-size:12.5px;color:var(--ink2)}
.sds-h{display:grid;grid-template-columns:48px minmax(0,1fr);gap:4px 10px;margin:0}
.sds-h dt{font-variant-numeric:tabular-nums;color:var(--ink3);font-size:12px;padding-top:1px}
.sds-h dd{margin:0}
.sds-rows{display:grid;grid-template-columns:96px minmax(0,1fr);gap:8px 12px;margin:0}
.sds-rows dt{color:var(--ink3);font-size:12px;padding-top:1px}
.sds-rows dd{margin:0}
.sds ol{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:3px}
.sds-props{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.sds-props td{padding:6px 0;border-top:1px solid var(--line2,var(--line));vertical-align:top}
.sds-props td:first-child{color:var(--ink3);font-size:12px;width:44%;padding-right:10px}
.sds-sec{padding-top:18px;border-top:1px solid var(--line)}
.sds-note{font-size:12px;color:var(--ink3);line-height:1.5}
.sds-acts{display:flex;gap:8px;flex-wrap:wrap}
.sds-btn{all:unset;cursor:pointer;text-decoration:none!important;height:34px;padding:0 14px;border-radius:99px;border:1px solid var(--line);display:inline-flex;align-items:center;font-size:12.5px;color:var(--ink)}
.sds-btn:hover{background:var(--surf2)}.sds-btn-p{background:var(--ink);color:var(--surf);border-color:var(--ink)}.sds-btn-p:hover{background:var(--ink);opacity:.88}.sds-btn:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
@media print{html,body{background:#fff!important}body *{visibility:hidden!important}.sds-print,.sds-print *{visibility:visible!important}.sds-print{position:absolute!important;inset:0 auto auto 0!important;width:100%!important;padding:24px!important;background:#fff!important;color:#000!important;overflow:visible!important}.sds-print .sds-acts{display:none!important}.sds-print .sds-sub,.sds-print .sds-note,.sds-print dt,.sds-print .sds-props td:first-child{color:#444!important}}
`;

const PROP_ROWS = [['flash', 'Flash point'], ['boil', 'Boiling range'], ['dens', 'Density'], ['visc', 'Viscosity'], ['vp', 'Vapour pressure'], ['auto', 'Auto-ignition'], ['lfl', 'Flammable limits'], ['freeze', 'Freezing point'], ['cloud', 'Cloud point'], ['drop', 'Dropping point']];

// held: where this product is now (tanks and volume), shown at the top for the person on shift
export function sdsView(h, D, code, o = {}) {
  const S = sdsFor(code, D);
  if (!S) return h('div', { className: 'sds' }, h('h2', null, D.prod(code).label || code), h('p', { className: 'sds-note' }, 'No safety summary is held for this item.'));
  const tanks = D.TERMINALS.flatMap(t => t.tanks.filter(k => k.code === code).map(k => ({ t, k }))), here = o.term ? tanks.filter(x => x.t.id === o.term) : [];
  const where = here.length ? `${here.length} tank${here.length > 1 ? 's' : ''} at ${here[0].t.short || here[0].t.name} (${here.slice(0, 6).map(x => x.k.id).join(', ')}${here.length > 6 ? '…' : ''}) · ${D.fmt(here.reduce((a, x) => a + x.k.vol, 0))} kL`
    : tanks.length ? `${tanks.length} tank${tanks.length > 1 ? 's' : ''} across ${new Set(tanks.map(x => x.t.id)).size} terminal${new Set(tanks.map(x => x.t.id)).size > 1 ? 's' : ''} · ${D.fmt(tanks.reduce((a, x) => a + x.k.vol, 0))} kL` : null;
  const sec = (title, ...kids) => h('section', { className: 'sds-sec', 'aria-label': title }, h('h3', null, title), ...kids);
  const rows = obj => h('dl', { className: 'sds-rows' }, ...obj.flatMap(([k, v]) => v ? [h('dt', { key: k + 't' }, k), h('dd', { key: k + 'd' }, v)] : []));
  return h('div', { className: 'sds' + (o.printable ? ' sds-print' : '') },
    h('div', { className: 'sds-head' },
      h('div', null, h('h2', null, S.name), h('div', { className: 'sds-sub' }, `${S.type} · safety data sheet summary`)),
      h('div', { className: 'sds-sig' },
        S.pics.length ? h('div', { className: 'sds-pics' }, ...S.pics.map(id => pictogram(h, id))) : null,
        h('div', null, h('div', { className: 'sds-word', 'data-s': S.signal || 'none' }, S.signal || 'Not classified as hazardous'),
          h('div', { className: 'sds-un' }, S.un ? `${S.un} · Class ${S.cls} · PG ${S.pg}` : 'Not dangerous goods for transport'))),
      where ? h('div', { className: 'sds-held' }, 'Held now: ', where) : null,
      o.pdf != null || o.actions ? h('div', { className: 'sds-acts' },
        ...(o.pdf != null ? [h('a', { key: 'dl', className: 'sds-btn sds-btn-p', href: sdsPdf(code, o.pdf), download: `SDS ${code}.pdf` }, 'Download PDF'),
          h('a', { key: 'op', className: 'sds-btn', href: sdsPdf(code, o.pdf), target: '_blank', rel: 'noopener' }, 'Open full sheet (16 sections)')] : []),
        ...(o.actions || [])) : null),
    S.h.length ? sec('Hazards', h('dl', { className: 'sds-h' }, ...S.h.flatMap(c => [h('dt', { key: c + 't' }, c), h('dd', { key: c + 'd' }, H[c])]))) : sec('Hazards', h('p', { className: 'sds-note', style: { margin: 0 } }, 'Not classified as hazardous under GHS. Good industrial hygiene still applies.')),
    ...(S.notes.length ? [h('div', { className: 'sds-note', key: 'notes' }, ...S.notes.map((n, i) => h('p', { key: i, style: { margin: '0 0 4px' } }, n)))] : []),
    sec('First aid', rows([['Inhaled', S.aid.inhaled], ['Skin', S.aid.skin], ['Eyes', S.aid.eyes], ['Swallowed', S.aid.swallowed]])),
    sec('Fire', rows([['Extinguish with', S.fire.media], ['Do not use', S.fire.avoid], ['Hazards', S.fire.special]])),
    sec('Spill or leak', h('ol', null, ...S.spill.map((x, i) => h('li', { key: i }, x)))),
    sec('Protection', rows([['Eyes', S.ppe.eyes], ['Hands', S.ppe.hands], ['Body', S.ppe.body], ['Breathing', S.ppe.breathing], ['Exposure', S.oel]])),
    sec('Handling and storage', h('p', { style: { margin: 0 } }, S.handling)),
    sec('Properties', h('table', { className: 'sds-props' }, h('tbody', null, ...PROP_ROWS.filter(([k]) => S.props[k]).map(([k, l]) => h('tr', { key: k }, h('td', null, l), h('td', null, S.props[k])))))),
    sec('Transport', rows([['UN number', S.un || '—'], ['Shipping name', S.ship], ['Class', S.cls || '—'], ['Packing group', S.pg || '—'], ['Marine pollutant', S.mp ? 'Yes' : 'No']])),
    sec('Environment and disposal', h('p', { style: { margin: '0 0 6px' } }, S.eco), h('p', { className: 'sds-note', style: { margin: 0 } }, DISP)),
    h('p', { className: 'sds-note', style: { margin: 0 } }, 'Typical GHS classification for this type of product, for quick reference on shift. The full 16-section sheet is in the PDF. Neither is the supplier’s safety data sheet: use that sheet for decisions, training and emergencies.'));
}
// the full 16-section sheet for a product, as a PDF next to the site (built by tools/build-sds.mjs from sds-doc.js)
// base: the path from the page to the site root ('' for the console, '../' for the app)
export const sdsPdf = (code, base = '') => `${base}sds/${encodeURIComponent(code)}.pdf`;
// products in the network, for search: one entry per code that has a summary
export function sdsCodes(D) { const s = new Set(); D.TERMINALS.forEach(t => t.tanks.forEach(k => s.add(k.code))); return [...s].filter(c => sdsFor(c, D)); }
