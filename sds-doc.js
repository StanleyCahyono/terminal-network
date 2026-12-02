// The full safety data sheet for one product: 16 sections in the GHS order, in English, as a printable HTML
// document, issued for internal reference use only, with the site's red flame logo in the page header. tools/build-sds.mjs renders it to sds/<code>.pdf for every product (Chromium, A4, header and page numbers).
// The content is the typical classification for the product type, filled in per product (grade, viscosity, density,
// family, composition). It is a reference compiled for this demonstration, not the manufacturer's sheet, and says so.
import { sdsFor, H, PIC_NAME, SYM } from './sds.js';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ── GHS: classification, precautionary statements ─────────────────────
const CLASS = {
  H224: ['Flammable liquids', 'Category 1'], H225: ['Flammable liquids', 'Category 2'], H226: ['Flammable liquids', 'Category 3'],
  H302: ['Acute toxicity (oral)', 'Category 4'], H304: ['Aspiration hazard', 'Category 1'], H314: ['Skin corrosion', 'Category 1B'],
  H315: ['Skin irritation', 'Category 2'], H317: ['Skin sensitisation', 'Category 1'], H318: ['Serious eye damage', 'Category 1'],
  H319: ['Eye irritation', 'Category 2A'], H332: ['Acute toxicity (inhalation)', 'Category 4'], H336: ['Specific target organ toxicity, single exposure (narcotic effects)', 'Category 3'],
  H340: ['Germ cell mutagenicity', 'Category 1B'], H350: ['Carcinogenicity', 'Category 1B'], H351: ['Carcinogenicity', 'Category 2'],
  H361: ['Reproductive toxicity', 'Category 2'], H373: ['Specific target organ toxicity, repeated exposure', 'Category 2'],
  H411: ['Hazardous to the aquatic environment, long-term (chronic)', 'Category 2'], H412: ['Hazardous to the aquatic environment, long-term (chronic)', 'Category 3'],
  H413: ['Hazardous to the aquatic environment, long-term (chronic)', 'Category 4'],
};
const P = {
  P201: 'Obtain special instructions before use.', P202: 'Do not handle until all safety precautions have been read and understood.',
  P210: 'Keep away from heat, hot surfaces, sparks, open flames and other ignition sources. No smoking.', P233: 'Keep container tightly closed.',
  P240: 'Ground and bond container and receiving equipment.', P241: 'Use explosion-proof electrical, ventilating and lighting equipment.',
  P242: 'Use non-sparking tools.', P243: 'Take action to prevent static discharges.', P260: 'Do not breathe mist, vapours or spray.',
  P261: 'Avoid breathing dust, mist, vapours or spray.', P264: 'Wash hands and exposed skin thoroughly after handling.', P270: 'Do not eat, drink or smoke when using this product.',
  P271: 'Use only outdoors or in a well-ventilated area.', P273: 'Avoid release to the environment.', P280: 'Wear protective gloves, protective clothing and eye or face protection.',
  'P301+P310': 'IF SWALLOWED: Immediately call a poison centre or doctor.', 'P301+P312': 'IF SWALLOWED: Call a poison centre or doctor if you feel unwell.',
  'P301+P330+P331': 'IF SWALLOWED: Rinse mouth. Do NOT induce vomiting.', P331: 'Do NOT induce vomiting.',
  'P302+P352': 'IF ON SKIN: Wash with plenty of water and soap.', 'P303+P361+P353': 'IF ON SKIN (or hair): Take off immediately all contaminated clothing. Rinse skin with water or shower.',
  'P304+P340': 'IF INHALED: Remove person to fresh air and keep comfortable for breathing.', 'P305+P351+P338': 'IF IN EYES: Rinse cautiously with water for several minutes. Remove contact lenses, if present and easy to do. Continue rinsing.',
  'P308+P313': 'IF exposed or concerned: Get medical advice or attention.', P310: 'Immediately call a poison centre or doctor.', P312: 'Call a poison centre or doctor if you feel unwell.',
  'P332+P313': 'If skin irritation occurs: Get medical advice or attention.', 'P337+P313': 'If eye irritation persists: Get medical advice or attention.',
  'P362+P364': 'Take off contaminated clothing and wash it before reuse.', P314: 'Get medical advice or attention if you feel unwell.',
  'P370+P378': 'In case of fire: Use foam, dry chemical powder or carbon dioxide to extinguish.', P391: 'Collect spillage.',
  'P403+P233': 'Store in a well-ventilated place. Keep container tightly closed.', 'P403+P235': 'Store in a well-ventilated place. Keep cool.', P405: 'Store locked up.',
  P501: 'Dispose of contents and container through a licensed hazardous waste contractor, in line with local regulations.',
};
function pStatements(h) {
  const has = c => h.includes(c), any = (...c) => c.some(has), out = { Prevention: [], Response: [], Storage: [], Disposal: [] };
  const add = (g, ...c) => c.forEach(x => { if (!out[g].includes(x)) out[g].push(x); });
  const flam = any('H224', 'H225', 'H226'), cmr = any('H340', 'H350', 'H351', 'H361');
  if (cmr) add('Prevention', 'P201', 'P202');
  if (flam) add('Prevention', 'P210', 'P233', 'P240', 'P241', 'P242', 'P243');
  if (has('H373')) add('Prevention', 'P260');
  if (any('H336', 'H332')) add('Prevention', 'P261', 'P271');
  if (any('H315', 'H319', 'H318', 'H314')) add('Prevention', 'P264');
  if (has('H302')) add('Prevention', 'P270');
  if (any('H411', 'H412', 'H413')) add('Prevention', 'P273');
  if (flam || cmr || any('H315', 'H319', 'H318', 'H314')) add('Prevention', 'P280');
  if (has('H304')) add('Response', 'P301+P310', 'P331');
  if (has('H314')) add('Response', 'P301+P330+P331', 'P303+P361+P353', 'P305+P351+P338', 'P310');
  if (has('H302') && !has('H304')) add('Response', 'P301+P312');
  if (flam) add('Response', 'P303+P361+P353');
  if (has('H315')) add('Response', 'P302+P352', 'P332+P313', 'P362+P364');
  if (any('H336', 'H332')) add('Response', 'P304+P340', 'P312');
  if (has('H318')) add('Response', 'P305+P351+P338', 'P310');
  if (has('H319')) add('Response', 'P305+P351+P338', 'P337+P313');
  if (cmr) add('Response', 'P308+P313');
  if (has('H373')) add('Response', 'P314');
  if (flam) add('Response', 'P370+P378');
  if (has('H411')) add('Response', 'P391');
  if (flam) add('Storage', 'P403+P235');
  if (any('H336', 'H332')) add('Storage', 'P403+P233');
  if (any('H304', 'H340', 'H350', 'H314', 'H336')) add('Storage', 'P405');
  if (h.length) add('Disposal', 'P501');
  return out;
}

// ── Per-type detail beyond the shift summary (sds.js) ──────────────────
const BENZENE_BEI = 'Benzene: S-phenylmercapturic acid in urine 25 µg/g creatinine, end of shift (ACGIH BEI).';
const OIL_MIST = ['Oil mist, mineral (highly refined)', '5 mg/m³ TWA, inhalable fraction', 'ACGIH TLV; Permenaker No. 5 of 2018'];
const FUEL_IGN = 'The product can ignite from heat, sparks, open flames or other ignition sources (static electricity, mechanical or electrical equipment, electronic devices). Vapour can explode indoors, in confined spaces, outdoors and in drains. The product floats on water. The vapour is heavier than air and collects in low areas. Containers not kept cool can be damaged by heat or fire.';
const FIGHT_FUEL = [['Carbon dioxide', 'Direct at the base of the flame, with the wind behind you.'], ['Dry chemical powder', 'Direct at the base of the flame, with the wind behind you.'], ['Foam', 'For a pool fire in a container, apply foam to the inner wall so it flows gently over the burning liquid; for a spill, apply at the base of the fire until it is fully blanketed, with the wind behind you. Cool exposed tanks with water spray.']];
const FIGHT_OIL = [['Foam or dry chemical powder', 'Apply to the base of the fire with the wind behind you.'], ['Water spray or fog', 'Use to cool containers and exposed surfaces; do not direct a jet onto hot oil, which can froth and spread.']];
const FF_PPE = 'In a fire in an enclosed or partly enclosed area, firefighters must wear self-contained breathing apparatus (SCBA) and full protective clothing.';
const DECOMP_OIL = 'Carbon monoxide, carbon dioxide, smoke and products of incomplete combustion; oxides of sulphur, phosphorus, zinc or calcium may form depending on the additives.';
const DECOMP_FUEL = 'Carbon monoxide, smoke and other products of incomplete combustion. Oxides of nitrogen and sulphur can also form.';

const FUEL_TOX = (oral, dermal, inh) => ({ oral, dermal, inh });
// sections 3, 8, 9, 10, 11, 12 per type; the rest is shared or derived
const TYPE = {
  gasoline: {
    use: 'Fuel for spark-ignition engines. Bulk storage, blending and distribution at terminals.', restrict: 'Do not use as a solvent or cleaning agent, or for any purpose other than fuel.',
    synonyms: 'Motor spirit, petrol, gasoline',
    comp: [['Gasoline (complex hydrocarbon mixture)', 'Motor spirit', '86290-81-5', '> 95 %'], ['Toluene', 'Methylbenzene', '108-88-3', '1 – 25 %'], ['Xylenes', 'Dimethylbenzene', '1330-20-7', '1 – 15 %'], ['Ethylbenzene', '—', '100-41-4', '< 5 %'], ['n-Hexane', '—', '110-54-3', '< 5 %'], ['Benzene', '—', '71-43-2', '< 5 %'], ['Fuel additives (detergent, antioxidant)', '—', 'Proprietary', '< 0.1 %']],
    oel: [['Gasoline', '300 ppm TWA; 500 ppm STEL', 'ACGIH TLV'], ['Benzene', '0.5 ppm TWA; 2.5 ppm STEL (skin)', 'Permenaker No. 5 of 2018 / ACGIH'], ['Toluene', '20 ppm TWA', 'Permenaker No. 5 of 2018 / ACGIH'], ['Xylenes', '100 ppm TWA; 150 ppm STEL', 'Permenaker No. 5 of 2018 / ACGIH'], ['n-Hexane', '50 ppm TWA (skin)', 'Permenaker No. 5 of 2018 / ACGIH']],
    bei: BENZENE_BEI + ' Toluene: toluene in urine 0.03 mg/L, end of shift.',
    phys: { appearance: 'Clear, bright liquid', colour: 'Colourless to yellow (may be dyed)', odour: 'Characteristic gasoline (aromatic hydrocarbon)', odourT: '0.5 – 1 ppm', melt: 'Not applicable', evap: 'Fast (n-butyl acetate = 1: > 10)', flam: 'Extremely flammable liquid', vd: '3 – 4 (air = 1)', water: 'Insoluble (< 0.1 g/L)', solv: 'Soluble in most hydrocarbon solvents', logk: '2.1 – 6 (components)', decomp: 'Not determined', visc: '< 1 mm²/s at 40 °C' },
    tox: FUEL_TOX('> 5,000 mg/kg (rat)', '> 2,000 mg/kg (rabbit)', '> 5.2 mg/L, 4 h, vapour (rat)'),
    carc: 'May cause cancer. Gasoline is classified by IARC in Group 2B (possibly carcinogenic to humans); it contains benzene, IARC Group 1, which can cause leukaemia after prolonged exposure.',
    muta: 'May cause genetic defects (benzene content).', repro: 'Suspected of damaging fertility or the unborn child (toluene and other components).',
    acuteFx: 'Vapour at high concentration irritates the eyes and airways and causes headache, dizziness, drowsiness, loss of coordination and, at very high levels, unconsciousness. Swallowing can cause irritation of the gut, nausea and vomiting; liquid drawn into the lungs causes chemical pneumonitis, which can be fatal.',
    eco: { fish: 'LL50 (fish, 96 h): 8.2 mg/L', daph: 'EL50 (Daphnia magna, 48 h): 4.5 mg/L', alg: 'EL50 (algae, 72 h): 3.1 mg/L' },
    persist: 'Most components are inherently biodegradable. Light components evaporate quickly; in air, they react with hydroxyl radicals with a half-life of hours to a few days.',
    bio: 'Components have log Kow 2.1 – 6, indicating potential to bioaccumulate; most are metabolised and do not build up in practice.',
    mobility: 'Floats and spreads on water; the lighter fractions evaporate. Can move through soil to groundwater, where the aromatic components dissolve.',
    other: 'Volatile organic compounds contribute to ground-level ozone formation.',
    incompat: 'Strong oxidising agents (peroxides, nitrates, chlorates, chlorine), strong acids.',
    avoid: 'Heat, sparks, open flames, static discharge and conditions that let vapour accumulate.',
    otherHaz: 'Static charge builds up during pumping and filling. Vapour can form explosive mixtures with air. Tanks may contain hydrogen sulphide in the headspace.',
  },
  diesel: {
    use: 'Fuel for compression-ignition (diesel) engines, boilers and furnaces.', restrict: 'Do not use as a solvent, cleaning agent or for any purpose other than fuel.',
    synonyms: 'Gas oil, automotive diesel fuel, solar',
    comp: [['Fuels, diesel', 'Gas oil', '68334-30-5', '> 95 %'], ['Polycyclic aromatic hydrocarbons', '—', '—', '< 11 %'], ['Additives (cetane improver, lubricity, antistatic)', '—', 'Proprietary', '< 0.1 %']],
    oel: [['Diesel fuel, as total hydrocarbons', '100 mg/m³ TWA, inhalable fraction and vapour (skin)', 'ACGIH TLV'], ['Oil mist, mineral', '5 mg/m³ TWA', 'Permenaker No. 5 of 2018']],
    bei: 'None established.',
    phys: { appearance: 'Clear, bright liquid', colour: 'Pale yellow to amber', odour: 'Diesel (hydrocarbon)', odourT: 'Not available', melt: 'Pour point about −6 to +12 °C', evap: 'Slow (n-butyl acetate = 1: < 0.1)', flam: 'Flammable liquid', vd: '> 5 (air = 1)', water: 'Insoluble', solv: 'Soluble in hydrocarbon solvents', logk: '3.9 – 6', decomp: 'Not determined', visc: '2.0 – 5.0 mm²/s at 40 °C' },
    tox: FUEL_TOX('> 5,000 mg/kg (rat)', '> 4,100 mg/kg (rabbit)', '4.65 mg/L, 4 h, mist (rat)'),
    carc: 'Suspected of causing cancer. Petroleum distillates of this kind caused skin tumours in mice after prolonged, repeated skin contact; later studies indicate a non-genotoxic mechanism linked to chronic skin irritation. Diesel engine exhaust is classified by IARC in Group 1 (carcinogenic to humans) and by the US NTP as a known carcinogen.',
    muta: 'Not expected to cause heritable genetic effects.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Dry skin and possible irritation from repeated or prolonged contact. High vapour or mist concentrations can irritate the airways and cause headache, drowsiness, dizziness, loss of coordination, disorientation and fatigue. Swallowing can irritate the gut and cause nausea, diarrhoea and vomiting.',
    eco: { fish: 'LL50 (fish, 96 h): 21 mg/L', daph: 'EL50 (Daphnia magna, 48 h): 68 mg/L', alg: 'EL50 (algae, 72 h): 22 mg/L' },
    persist: 'A complex mixture of hydrocarbons. Based on known properties, it is not readily biodegradable. Some components meet persistence criteria; others are degraded by micro-organisms, including under anaerobic conditions.',
    bio: 'Components have log Kow 3.9 – 6, indicating high potential to bioaccumulate. Low-molecular-weight components are readily metabolised; the actual bioaccumulation of heavier components is limited by low water solubility and large molecular size.',
    mobility: 'Released to water, it forms a floating hydrocarbon film that spreads on the surface. Lighter components evaporate; in air, hydrocarbons react with hydroxyl radicals with a half-life under one day. In water, most components adsorb to sediment; adsorbed hydrocarbons degrade slowly in water and soil.',
    other: 'Seepage into soil pollutes groundwater and aquifers.',
    incompat: 'Halogens, strong acids, alkalis and strong oxidising agents.',
    avoid: 'Heat, sparks, open flames and conditions where static electricity can form. Prevent vapour accumulation.',
    otherHaz: 'Static charge builds up during pumping. Heated product or mist can form flammable mixtures above the flash point. Tank headspace may contain hydrogen sulphide.',
  },
  jet: {
    use: 'Fuel for aviation turbine engines. Storage, hydrant and into-plane fuelling.', restrict: 'Aviation use only; do not use as a solvent, lamp oil or cleaning agent.',
    synonyms: 'Jet A-1, aviation turbine kerosene, Avtur',
    comp: [['Kerosine (petroleum), hydrodesulphurised', 'Jet fuel, kerosene', '64742-81-0', '> 94 %'], ['Naphthalene', '—', '91-20-3', '< 3 %'], ['Additives (antioxidant, static dissipator, fuel system icing inhibitor where specified)', '—', 'Proprietary', '< 0.1 %']],
    oel: [['Kerosene / jet fuel, as total hydrocarbon vapour', '200 mg/m³ TWA (skin)', 'ACGIH TLV'], ['Naphthalene', '10 ppm TWA (skin)', 'ACGIH TLV']],
    bei: 'None established.',
    phys: { appearance: 'Clear, bright liquid, free from water and sediment', colour: 'Colourless to straw', odour: 'Kerosene', odourT: '0.1 – 1 ppm', melt: 'Freezing point ≤ −47 °C', evap: 'Slow (n-butyl acetate = 1: 0.1 – 0.2)', flam: 'Flammable liquid', vd: '4.5 (air = 1)', water: 'Insoluble', solv: 'Soluble in hydrocarbon solvents', logk: '3.3 – 6', decomp: 'Not determined', visc: '≤ 8.0 mm²/s at −20 °C' },
    tox: FUEL_TOX('> 5,000 mg/kg (rat)', '> 2,000 mg/kg (rabbit)', '> 5.28 mg/L, 4 h, vapour (rat)'),
    carc: 'Not classified. Jet fuel is classified by IARC in Group 3 (not classifiable as to its carcinogenicity to humans). Prolonged skin contact caused skin tumours in mice only with persistent irritation.',
    muta: 'Based on available data, the classification criteria are not met.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Vapour at high concentration causes headache, dizziness, drowsiness and nausea. Repeated skin contact causes dryness, cracking and dermatitis. Liquid drawn into the lungs when swallowed or vomited causes chemical pneumonitis.',
    eco: { fish: 'LL50 (fish, 96 h): 18 – 25 mg/L', daph: 'EL50 (Daphnia magna, 48 h): 1.4 – 21 mg/L', alg: 'EL50 (algae, 72 h): 1 – 10 mg/L' },
    persist: 'Inherently biodegradable. Volatile components evaporate and degrade in air within days.',
    bio: 'Components have log Kow 3.3 – 6 and may bioaccumulate; most are metabolised.', mobility: 'Floats and spreads on water; adsorbs to soil and sediment. Some aromatic components dissolve in groundwater.',
    other: 'Forms a film on water that limits oxygen transfer.',
    incompat: 'Strong oxidising agents.', avoid: 'Heat, sparks, open flames, static discharge. Contamination with water, dirt or other fuels.',
    otherHaz: 'Aviation fuel builds static charge readily, especially through filters: keep flow velocities within limits and use static dissipator additive. Fuel must remain clean and dry; contamination can cause engine failure.',
  },
  hefa: {
    use: 'Synthetic blending component for aviation turbine fuel (ASTM D7566 Annex A2).', restrict: 'For blending into jet fuel only; not for use as a fuel on its own.',
    synonyms: 'HEFA-SPK, hydroprocessed esters and fatty acids, renewable kerosene',
    comp: [['Hydrocarbons, C9–C16, iso- and n-alkanes (from hydroprocessed esters and fatty acids)', 'Synthetic paraffinic kerosene', 'Not assigned', '> 99 %'], ['Antioxidant', '—', 'Proprietary', '< 25 mg/L']],
    oel: [['Kerosene / jet fuel, as total hydrocarbon vapour', '200 mg/m³ TWA (skin)', 'ACGIH TLV (applied by analogy)']], bei: 'None established.',
    phys: { appearance: 'Clear, bright liquid', colour: 'Colourless', odour: 'Faint hydrocarbon', odourT: 'Not available', melt: 'Freezing point ≤ −40 °C', evap: 'Slow', flam: 'Flammable liquid', vd: '> 4 (air = 1)', water: 'Insoluble', solv: 'Soluble in hydrocarbon solvents', logk: '> 5', decomp: 'Not determined', visc: '≤ 8.0 mm²/s at −20 °C' },
    tox: FUEL_TOX('> 5,000 mg/kg (rat)', '> 2,000 mg/kg (rat)', '> 5 mg/L, 4 h (rat)'),
    carc: 'Not classified. Contains essentially no aromatics, sulphur or polycyclic aromatic hydrocarbons.', muta: 'Based on available data, the classification criteria are not met.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Low acute toxicity. Defats the skin on repeated contact. Aspiration into the lungs can be fatal.',
    eco: { fish: 'LL50 (fish, 96 h): > 100 mg/L (water-accommodated fraction)', daph: 'EL50 (Daphnia magna, 48 h): > 100 mg/L', alg: 'EL50 (algae, 72 h): > 100 mg/L' },
    persist: 'Readily to inherently biodegradable (n- and iso-alkanes).', bio: 'High log Kow, but rapid metabolism limits bioaccumulation.', mobility: 'Floats on water and evaporates; low mobility in soil.',
    other: 'None known.', incompat: 'Strong oxidising agents.', avoid: 'Heat, sparks, open flames, static discharge, water contamination.',
    otherHaz: 'Very low conductivity: builds static charge readily.',
  },
  fame: {
    use: 'Biodiesel blending component (B100) for diesel fuel blends.', restrict: 'Blending component; observe storage-time and water limits.',
    synonyms: 'Biodiesel, B100, palm methyl ester',
    comp: [['Fatty acids, C16–18 and C18-unsaturated, methyl esters', 'FAME, biodiesel', '67762-38-3', '> 96.5 %'], ['Methanol', '—', '67-56-1', '< 0.2 %'], ['Monoglycerides, free glycerol', '—', '—', '< 0.8 %']],
    oel: [['Methanol (residual)', '200 ppm TWA; 250 ppm STEL (skin)', 'Permenaker No. 5 of 2018 / ACGIH']], bei: 'None established.',
    phys: { appearance: 'Clear liquid (may cloud below the cloud point)', colour: 'Yellow to amber', odour: 'Mild, vegetable-oil', odourT: 'Not available', melt: 'Cloud point 10 – 16 °C (palm-based)', evap: 'Negligible', flam: 'Combustible liquid (not classified as flammable)', vd: '> 1 (air = 1)', water: 'Insoluble', solv: 'Soluble in alcohols and hydrocarbons', logk: '> 6', decomp: '> 300 °C', visc: '3.5 – 5.0 mm²/s at 40 °C' },
    tox: FUEL_TOX('> 2,000 mg/kg (rat)', '> 2,000 mg/kg (rabbit)', 'Not determined'),
    carc: 'Not classified.', muta: 'Based on available data, the classification criteria are not met.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Low toxicity. Mild, temporary eye irritation. Prolonged contact may dry the skin.',
    eco: { fish: 'LL50 (fish, 96 h): > 100 mg/L', daph: 'EL50 (Daphnia magna, 48 h): > 100 mg/L', alg: 'EL50 (algae, 72 h): > 100 mg/L' },
    persist: 'Readily biodegradable (OECD 301).', bio: 'Rapidly metabolised; not expected to bioaccumulate.', mobility: 'Floats on water; low mobility in soil.',
    other: 'Spills still form films on water that limit oxygen transfer and coat wildlife.', incompat: 'Strong oxidising agents, strong acids and bases.', avoid: 'Water ingress, prolonged storage, high temperature, air (oxidation).',
    otherHaz: 'Rags and absorbents soaked with FAME can self-heat and ignite.',
  },
  baseoil: {
    use: 'Base stock for blending lubricants, greases and process oils.', restrict: 'Industrial use only. Not for food use unless certified (white oil H1).',
    synonyms: 'Lubricating base oil, base stock',
    comp: null, // per code below
    oel: [OIL_MIST], bei: 'None established.',
    phys: { appearance: 'Clear liquid', colour: 'Colourless to light amber', odour: 'Slight hydrocarbon', odourT: 'Not available', melt: 'Pour point −40 to −9 °C', evap: 'Negligible', flam: 'Combustible; not classified as flammable', vd: '> 10 (air = 1)', water: 'Insoluble', solv: 'Soluble in hydrocarbon solvents', logk: '> 6', decomp: 'Not determined', visc: null },
    tox: FUEL_TOX('> 5,000 mg/kg (rat)', '> 2,000 mg/kg (rabbit)', '> 5 mg/L, 4 h, mist (rat)'),
    carc: 'Not classified. Highly refined mineral oil with less than 3 % DMSO extract (IP 346). The IARC Group 1 classification applies only to untreated or mildly treated mineral oils.',
    muta: 'Based on available data, the classification criteria are not met.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Low acute toxicity. Prolonged or repeated skin contact can cause dryness, irritation or oil acne. Oil mist can irritate the airways.',
    eco: { fish: 'LL50 (fish, 96 h): > 100 mg/L', daph: 'EL50 (Daphnia magna, 48 h): > 10,000 mg/L', alg: 'NOELR (algae, 72 h): ≥ 100 mg/L' },
    persist: 'Inherently biodegradable; not readily biodegradable.', bio: 'High log Kow, but low water solubility and large molecular size limit bioavailability.', mobility: 'Floats on water and adsorbs strongly to soil; low mobility.',
    other: 'Oil films harm aquatic organisms and birds.', incompat: 'Strong oxidising agents.', avoid: 'Extreme heat, sources of ignition, contamination with water.',
    otherHaz: 'High-pressure injection through the skin is a surgical emergency. Spilt oil makes floors very slippery.',
  },
  lube: {
    use: null, restrict: 'Use only for the application described; not for food contact unless certified.',
    synonyms: null, comp: null, oel: [OIL_MIST], bei: 'None established.',
    phys: { appearance: 'Liquid', colour: null, odour: 'Characteristic mineral oil', odourT: 'Not available', melt: null, evap: 'Negligible', flam: 'Combustible; not classified as flammable', vd: '> 10 (air = 1)', water: 'Insoluble', solv: 'Soluble in hydrocarbon solvents', logk: '> 6 (base oil)', decomp: 'Not determined', visc: null },
    tox: FUEL_TOX('> 5,000 mg/kg (rat, estimated from components)', '> 2,000 mg/kg (rabbit, estimated)', 'Not determined; mist only at elevated temperature'),
    carc: 'Not classified. The base oils are highly refined, with less than 3 % DMSO extract (IP 346).',
    muta: 'Based on available data, the classification criteria are not met.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Low acute toxicity. Prolonged or repeated skin contact may cause dryness, irritation or oil acne. Mist from hot oil can irritate the airways.',
    eco: { fish: 'LL50 (fish, 96 h): > 100 mg/L (estimated)', daph: 'EL50 (Daphnia magna, 48 h): > 100 mg/L (estimated)', alg: 'EL50 (algae, 72 h): > 100 mg/L (estimated)' },
    persist: 'Base oil: inherently biodegradable. Additives: not all readily biodegradable.', bio: 'Contains components with potential to bioaccumulate.', mobility: 'Floats on water; adsorbs to soil with low mobility.',
    other: 'Oil films harm aquatic organisms and birds.', incompat: 'Strong oxidising agents.', avoid: 'Extreme heat and sources of ignition; contamination with water.',
    otherHaz: 'High-pressure injection through the skin is a surgical emergency. Spilt oil makes floors very slippery.',
  },
  grease: {
    use: null, restrict: 'Use only for the application described.', synonyms: 'Lubricating grease', comp: null,
    oel: [['Oil mist, mineral (if heated)', '5 mg/m³ TWA, inhalable fraction', 'ACGIH TLV']], bei: 'None established.',
    phys: { appearance: 'Semi-solid paste', colour: null, odour: 'Mild', odourT: 'Not available', melt: null, evap: 'Negligible', flam: 'Combustible; not classified as flammable', vd: 'Not applicable', water: 'Insoluble', solv: 'Partly soluble in hydrocarbon solvents', logk: '> 6 (base oil)', decomp: 'Not determined', visc: null },
    tox: FUEL_TOX('> 5,000 mg/kg (rat, estimated)', '> 2,000 mg/kg (rabbit, estimated)', 'Not applicable (no vapour or mist in normal use)'),
    carc: 'Not classified. The base oil is highly refined (IP 346 < 3 %).', muta: 'Based on available data, the classification criteria are not met.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Low acute toxicity. Prolonged skin contact may cause irritation or oil acne.',
    eco: { fish: 'Not determined; low water solubility', daph: 'Not determined', alg: 'Not determined' },
    persist: 'Base oil inherently biodegradable; thickener not readily biodegradable.', bio: 'Not expected to bioaccumulate significantly.', mobility: 'Immobile in soil; does not spread on water.',
    other: 'None known.', incompat: 'Strong oxidising agents.', avoid: 'Extreme heat; contamination with dirt or water.',
    otherHaz: 'Grease guns and high-pressure lines can inject grease through the skin: a surgical emergency.',
  },
  addZn: {
    use: 'Additive package for blending lubricants. Industrial use only.', restrict: 'Not for consumer use. Use only as a blending component at the treat rate specified.',
    synonyms: 'Additive concentrate', comp: null,
    oel: [OIL_MIST, ['Zinc (as zinc oxide fume, if heated)', '2 mg/m³ TWA (respirable)', 'ACGIH TLV']], bei: 'None established.',
    phys: { appearance: 'Viscous liquid', colour: 'Amber to dark brown', odour: 'Sulphurous', odourT: 'Not available', melt: 'Pour point about −10 °C', evap: 'Negligible', flam: 'Combustible', vd: 'Not determined', water: 'Insoluble; may hydrolyse slowly', solv: 'Soluble in mineral oil', logk: '> 3', decomp: '> 150 °C (releases hydrogen sulphide)', visc: '100 – 1,000 mm²/s at 100 °C' },
    tox: FUEL_TOX('> 2,000 mg/kg (rat, estimated)', '> 2,000 mg/kg (rabbit)', 'Not determined'),
    carc: 'Not classified.', muta: 'Based on available data, the classification criteria are not met.', repro: 'Some zinc dialkyldithiophosphates are suspected of reproductive effects at high doses; the classification criteria are not met at this concentration.',
    acuteFx: 'Causes serious eye damage. May irritate the skin on prolonged contact. Heated product releases irritant vapour.',
    eco: { fish: 'LC50 (fish, 96 h): 1 – 10 mg/L', daph: 'EC50 (Daphnia magna, 48 h): 1 – 10 mg/L', alg: 'EC50 (algae, 72 h): 1 – 10 mg/L' },
    persist: 'Not readily biodegradable.', bio: 'Some components may bioaccumulate.', mobility: 'Low water solubility; adsorbs to soil and sediment.',
    other: 'Toxic to aquatic life with long lasting effects.', incompat: 'Strong acids, strong bases, strong oxidising agents.', avoid: 'Heating above 130 °C or above the supplier’s maximum; prolonged storage at high temperature.',
    otherHaz: 'Thermal decomposition releases hydrogen sulphide, mercaptans and oxides of sulphur and phosphorus.',
  },
  addIrr: {
    use: 'Additive package for blending lubricants. Industrial use only.', restrict: 'Not for consumer use.', synonyms: 'Additive concentrate', comp: null,
    oel: [OIL_MIST], bei: 'None established.',
    phys: { appearance: 'Liquid', colour: 'Light to dark amber', odour: 'Mild', odourT: 'Not available', melt: 'Pour point about −15 °C', evap: 'Negligible', flam: 'Combustible', vd: 'Not determined', water: 'Insoluble', solv: 'Soluble in mineral oil', logk: '> 3', decomp: 'Not determined', visc: '20 – 300 mm²/s at 100 °C' },
    tox: FUEL_TOX('> 2,000 mg/kg (rat, estimated)', '> 2,000 mg/kg (rabbit, estimated)', 'Not determined'),
    carc: 'Not classified.', muta: 'Based on available data, the classification criteria are not met.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Causes skin and serious eye irritation.',
    eco: { fish: 'LL50 (fish, 96 h): 10 – 100 mg/L', daph: 'EL50 (Daphnia magna, 48 h): 10 – 100 mg/L', alg: 'EL50 (algae, 72 h): 10 – 100 mg/L' },
    persist: 'Not readily biodegradable.', bio: 'Some components may bioaccumulate.', mobility: 'Low water solubility; adsorbs to soil.', other: 'Harmful to aquatic life with long lasting effects.',
    incompat: 'Strong oxidising agents, strong acids.', avoid: 'Heating above the supplier’s maximum.', otherHaz: 'None known beyond the classified hazards.',
  },
  addNC: {
    use: 'Lubricant additive for blending. Industrial use only.', restrict: 'Not for consumer use.', synonyms: 'Additive concentrate', comp: null,
    oel: [OIL_MIST], bei: 'None established.',
    phys: { appearance: 'Viscous liquid', colour: 'Colourless to amber', odour: 'Mild', odourT: 'Not available', melt: 'Not determined', evap: 'Negligible', flam: 'Combustible', vd: 'Not determined', water: 'Insoluble', solv: 'Soluble or dispersible in mineral oil', logk: 'Not determined', decomp: 'Not determined', visc: 'High; heat to handle' },
    tox: FUEL_TOX('> 5,000 mg/kg (rat, estimated)', '> 2,000 mg/kg (rabbit, estimated)', 'Not determined'),
    carc: 'Not classified.', muta: 'Based on available data, the classification criteria are not met.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Low toxicity. Prolonged skin contact may cause mild irritation.',
    eco: { fish: 'LL50 (fish, 96 h): > 100 mg/L (estimated)', daph: 'EL50 (Daphnia magna, 48 h): > 100 mg/L (estimated)', alg: 'Not determined' },
    persist: 'Polymers: not readily biodegradable.', bio: 'Not expected to bioaccumulate (high molecular weight).', mobility: 'Low mobility in soil.', other: 'None known.',
    incompat: 'Strong oxidising agents.', avoid: 'Extreme heat.', otherHaz: 'None known.',
  },
  lioh: {
    use: 'Raw material for lithium and lithium-complex grease manufacture.', restrict: 'Industrial use only.', synonyms: 'Lithium hydroxide hydrate',
    comp: [['Lithium hydroxide monohydrate', 'LiOH·H₂O', '1310-66-3', '> 99 %']],
    oel: [['Lithium hydroxide', 'No limit established; keep dust below 1 mg/m³ (good practice)', '—'], ['Particles, not otherwise specified', '10 mg/m³ inhalable; 3 mg/m³ respirable', 'ACGIH guidance']], bei: 'None established.',
    phys: { appearance: 'White crystalline powder', colour: 'White', odour: 'Odourless', odourT: 'Not applicable', melt: 'Loses water from about 100 °C; anhydrous melts at 462 °C', evap: 'Not applicable', flam: 'Not flammable', vd: 'Not applicable', water: 'Soluble (about 220 g/L at 20 °C)', solv: 'Slightly soluble in alcohol', logk: 'Not applicable', decomp: '> 924 °C', visc: 'Not applicable', ph: 'About 12 – 13 (1 % solution)' },
    tox: FUEL_TOX('ATE 500 mg/kg (Category 4)', 'Not determined', 'Not determined'),
    carc: 'Not classified.', muta: 'Based on available data, the classification criteria are not met.', repro: 'Lithium compounds at therapeutic doses affect the unborn child; not classified for occupational exposure.',
    acuteFx: 'Corrosive: causes severe burns to skin and eyes and to the mouth, throat and stomach if swallowed. Dust irritates the airways.',
    eco: { fish: 'LC50 (fish, 96 h): about 100 mg/L (pH effect)', daph: 'EC50 (Daphnia magna, 48 h): 19 – 33 mg/L', alg: 'Not determined' },
    persist: 'Inorganic; not applicable.', bio: 'Not expected to bioaccumulate.', mobility: 'Soluble in water; mobile in soil.', other: 'Raises the pH of water.',
    incompat: 'Acids, carbon dioxide (forms carbonate), aluminium and zinc (releases hydrogen in solution).', avoid: 'Moisture and air during storage.', otherHaz: 'Reacts exothermically with acids.',
  },
  eyeirr: {
    use: 'Raw material for lithium-complex grease manufacture.', restrict: 'Industrial use only.', synonyms: 'Nonanedioic acid',
    comp: [['Azelaic acid', 'Nonanedioic acid', '123-99-9', '> 98 %']],
    oel: [['Particles, not otherwise specified', '10 mg/m³ inhalable; 3 mg/m³ respirable', 'ACGIH guidance']], bei: 'None established.',
    phys: { appearance: 'White flakes or powder', colour: 'White', odour: 'Odourless', odourT: 'Not applicable', melt: '106 °C', evap: 'Not applicable', flam: 'Combustible solid', vd: 'Not applicable', water: 'Slightly soluble (2.4 g/L at 20 °C)', solv: 'Soluble in alcohol', logk: '1.6', decomp: '> 360 °C', visc: 'Not applicable', ph: 'About 3.5 (saturated solution)' },
    tox: FUEL_TOX('> 5,000 mg/kg (rat)', '> 2,000 mg/kg (rat)', 'Not determined'),
    carc: 'Not classified.', muta: 'Based on available data, the classification criteria are not met.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Causes serious eye irritation. Dust may irritate the airways.',
    eco: { fish: 'LC50 (fish, 96 h): > 100 mg/L', daph: 'EC50 (Daphnia magna, 48 h): > 100 mg/L', alg: 'Not determined' },
    persist: 'Readily biodegradable.', bio: 'Not expected to bioaccumulate.', mobility: 'Moderately mobile in soil.', other: 'None known.',
    incompat: 'Strong oxidising agents, strong bases.', avoid: 'Dust formation; ignition sources near dust clouds.', otherHaz: 'Fine dust can form an explosive mixture in air.',
  },
  solid: {
    use: 'Raw material for grease manufacture.', restrict: 'Industrial use only.', synonyms: null, comp: null,
    oel: [['Particles, not otherwise specified', '10 mg/m³ inhalable; 3 mg/m³ respirable', 'ACGIH guidance']], bei: 'None established.',
    phys: { appearance: 'Solid', colour: null, odour: 'Faint', odourT: 'Not applicable', melt: null, evap: 'Not applicable', flam: 'Not classified as flammable', vd: 'Not applicable', water: 'Insoluble', solv: 'Not determined', logk: 'Not determined', decomp: 'Not determined', visc: 'Not applicable' },
    tox: FUEL_TOX('> 5,000 mg/kg (rat)', '> 2,000 mg/kg (estimated)', 'Not determined'),
    carc: 'Not classified.', muta: 'Based on available data, the classification criteria are not met.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Low toxicity. Dust may cause mechanical irritation of the eyes and airways.',
    eco: { fish: 'Not determined; low water solubility', daph: 'Not determined', alg: 'Not determined' },
    persist: 'Not determined.', bio: 'Not expected to bioaccumulate.', mobility: 'Low mobility in soil.', other: 'None known.',
    incompat: 'Strong oxidising agents.', avoid: 'Dust formation.', otherHaz: 'Fine dust can form an explosive mixture in air.',
  },
  slop: {
    use: 'Recovered mixed petroleum for re-refining or reprocessing.', restrict: 'Not for use as a fuel or lubricant without reprocessing.', synonyms: 'Recovered oil, slop',
    comp: [['Fuels, diesel', 'Gas oil', '68334-30-5', '0 – 80 %'], ['Gasoline', 'Motor spirit', '86290-81-5', '0 – 50 %'], ['Lubricating oils (petroleum), hydrotreated', 'Base oil', '64742-54-7', '0 – 50 %'], ['Water and sediment', '—', '7732-18-5', '0 – 30 %'], ['Benzene', '—', '71-43-2', '< 1 %']],
    oel: [['Benzene', '0.5 ppm TWA; 2.5 ppm STEL (skin)', 'Permenaker No. 5 of 2018 / ACGIH'], ['Diesel fuel, as total hydrocarbons', '100 mg/m³ TWA (skin)', 'ACGIH TLV'], OIL_MIST], bei: BENZENE_BEI,
    phys: { appearance: 'Liquid, may separate into layers', colour: 'Brown to black', odour: 'Hydrocarbon', odourT: 'Not available', melt: 'Varies', evap: 'Varies', flam: 'Flammable liquid (assume flash point below 60 °C)', vd: '> 3 (air = 1)', water: 'Insoluble; free water may be present', solv: 'Soluble in hydrocarbon solvents', logk: '2 – 6', decomp: 'Not determined', visc: 'Varies' },
    tox: FUEL_TOX('> 2,000 mg/kg (estimated)', '> 2,000 mg/kg (estimated)', 'Not determined'),
    carc: 'Suspected of causing cancer (diesel fraction; may contain benzene).', muta: 'May contain benzene; handle as a potential mutagen.', repro: 'Based on available data, the classification criteria are not met.',
    acuteFx: 'Vapour can cause headache, dizziness and drowsiness. Repeated skin contact defats the skin. Aspiration into the lungs can be fatal.',
    eco: { fish: 'LL50 (fish, 96 h): 10 – 100 mg/L (estimated)', daph: 'EL50 (Daphnia magna, 48 h): 1 – 10 mg/L (estimated)', alg: 'EL50 (algae, 72 h): 1 – 10 mg/L (estimated)' },
    persist: 'Inherently biodegradable in part.', bio: 'Contains components that may bioaccumulate.', mobility: 'Floats on water; lighter fractions evaporate; can reach groundwater.',
    other: 'Toxic to aquatic life with long lasting effects.', incompat: 'Strong oxidising agents, strong acids.', avoid: 'Heat, sparks, open flames, static discharge.',
    otherHaz: 'Composition varies: treat as its most hazardous constituent. Hydrogen sulphide may collect in the headspace.',
  },
};
TYPE.naphtha = { ...TYPE.gasoline, use: 'Gasoline blending component.', restrict: 'For blending into gasoline only.', synonyms: 'Light straight-run naphtha, LSRN',
  comp: [['Naphtha (petroleum), light straight-run', 'Light naphtha', '64741-46-4', '> 95 %'], ['n-Hexane', '—', '110-54-3', '5 – 20 %'], ['Cyclohexane', '—', '110-82-7', '1 – 5 %'], ['Benzene', '—', '71-43-2', '< 3 %']],
  oel: [['Benzene', '0.5 ppm TWA; 2.5 ppm STEL (skin)', 'Permenaker No. 5 of 2018 / ACGIH'], ['n-Hexane', '50 ppm TWA (skin)', 'Permenaker No. 5 of 2018 / ACGIH'], ['Cyclohexane', '100 ppm TWA', 'ACGIH TLV']],
  bei: BENZENE_BEI + ' n-Hexane: 2,5-hexanedione in urine 0.4 mg/L, end of shift.',
  carc: 'May cause cancer (benzene content, IARC Group 1).', repro: 'n-Hexane damages the peripheral nerves after prolonged exposure; other components are suspected reproductive toxicants.' };
TYPE.homc = { ...TYPE.gasoline, use: 'High-octane gasoline blending component.', restrict: 'For blending into gasoline only.', synonyms: 'Reformate, high-octane mogas component',
  comp: [['Naphtha (petroleum), heavy catalytic reformed', 'Reformate', '64741-68-0', '> 90 %'], ['Toluene', '—', '108-88-3', '10 – 30 %'], ['Xylenes', '—', '1330-20-7', '10 – 30 %'], ['Ethylbenzene', '—', '100-41-4', '1 – 5 %'], ['Benzene', '—', '71-43-2', '< 1 %']] };

// base oils, lubricants, greases, additives and solids: composition and use per code
const BASE_COMP = {
  'G1-SN150': [['Distillates (petroleum), solvent-dewaxed light paraffinic', '64742-56-9']], 'G1-SN500': [['Distillates (petroleum), solvent-dewaxed heavy paraffinic', '64742-65-0']],
  'G1-BS150': [['Residual oils (petroleum), solvent deasphalted', '64741-95-3']], 'G2-150N': [['Distillates (petroleum), hydrotreated light paraffinic', '64742-55-8']],
  'G2-600N': [['Distillates (petroleum), hydrotreated heavy paraffinic', '64742-54-7']], 'G3-4': [['Lubricating oils (petroleum), C15–30, hydrotreated neutral oil-based', '72623-86-0']],
  'G3-6': [['Lubricating oils (petroleum), C20–50, hydrotreated neutral oil-based', '72623-87-1']], 'PAO-6': [['1-Decene, homopolymer, hydrogenated', '68037-01-4']],
  'PAO-40': [['1-Decene, homopolymer, hydrogenated', '68037-01-4']], 'EST-DE': [['Bis(2-ethylhexyl) sebacate', '122-62-3']],
  PAG: [['Oxirane, methyl-, polymer with oxirane, monobutyl ether', '9038-95-3']], 'WO-H1': [['White mineral oil (petroleum)', '8042-47-5']],
};
const BASE_PHYS = { 'G1-SN150': ['Light amber', '−9 °C'], 'G1-SN500': ['Amber', '−9 °C'], 'G1-BS150': ['Dark amber', '−6 °C'], 'G2-150N': ['Water-white', '−15 °C'], 'G2-600N': ['Water-white to pale yellow', '−12 °C'],
  'G3-4': ['Water-white', '−18 °C'], 'G3-6': ['Water-white', '−15 °C'], 'PAO-6': ['Colourless', '−57 °C'], 'PAO-40': ['Colourless', '−36 °C'], 'EST-DE': ['Colourless to pale yellow', '−55 °C'], PAG: ['Colourless to pale yellow', '−40 °C'], 'WO-H1': ['Colourless, odourless', '−9 °C'] };
const BASE_USE = { 'EST-DE': 'Synthetic base stock for compressor, aviation and low-temperature lubricants.', PAG: 'Synthetic base stock for compressor and gear lubricants (water-soluble type).', 'WO-H1': 'Base stock for food-grade (NSF H1) lubricants, incidental food contact.' };

const MIN_BASE = ['Distillates (petroleum), hydrotreated heavy paraffinic', 'Base oil', '64742-54-7'];
const MIN_BASE2 = ['Distillates (petroleum), solvent-dewaxed heavy paraffinic', 'Base oil', '64742-65-0'];
const ZDDP = ['Phosphorodithioic acid, O,O-di-C1–14-alkyl esters, zinc salts', 'ZDDP', '68649-42-3'];
const CASULF = ['Sulfonic acids, petroleum, calcium salts, overbased', 'Calcium sulfonate detergent', '68783-96-0'];
const SUCC = ['Polyisobutenyl succinimide', 'Dispersant', 'Proprietary'];
const ADPA = ['Benzenamine, N-phenyl-, reaction products with 2,4,4-trimethylpentene', 'Aminic antioxidant', '68411-46-1'];
const PHEN = ['2,6-Di-tert-butylphenol', 'Phenolic antioxidant', '128-39-2'];
const TTZ = ['Tolyltriazole', 'Metal deactivator', '29385-43-1'];
const OCP = ['Ethene, polymer with propene', 'Viscosity modifier', '9010-79-1'];
const SOLEF = ['Isobutylene, sulfurized', 'Extreme-pressure additive', '68511-50-2'];
const TPPT = ['Triphenyl phosphorothionate', 'Ashless anti-wear additive', '597-82-0'];
const PDMS = ['Dimethyl siloxane (polydimethylsiloxane)', 'Antifoam', '63148-62-9'];
// [use, colour, composition rows (name, synonym, CAS, %), extra note]
function lubeFamily(p) {
  const f = p.fam || '', L = p.label || '', multi = /\d+W-\d+/.test(p.grade || '');
  if (/diesel engine|Gas engine/i.test(f)) {
    const marine = /Marine/.test(f), gas = /Gas engine/.test(f) || /Geo/.test(L), bn = (L.match(/(?:Medripal|Salyx)\s+(\d+)/) || [])[1];
    const highBN = bn && +bn >= 40;
    return {
      use: gas ? 'Engine oil for stationary and mobile gas engines (natural gas, biogas, landfill gas).' : marine ? `Crankcase or cylinder lubricant for ${/railroad/i.test(f) ? 'railroad locomotive and ' : ''}marine and industrial diesel engines${bn ? ` (base number about ${bn} mg KOH/g)` : ''}.` : 'Engine oil for heavy-duty diesel engines in trucks, buses, construction and mining equipment.',
      colour: marine ? 'Brown to dark brown' : 'Amber to brown',
      comp: [[...(highBN ? MIN_BASE2 : MIN_BASE), highBN ? '60 – 80 %' : '70 – 90 %'], [...CASULF, highBN ? '10 – 30 %' : '1 – 10 %'], [...SUCC, '1 – 8 %'], ...(gas && /Ashless/.test(L) ? [[...ADPA, '< 2 %']] : [[...ZDDP, '0.5 – 2 %']]), ...(multi ? [[...OCP, '1 – 10 %']] : []), [...ADPA, '< 1.5 %']],
      notes: [highBN ? 'High-base-number oil: overbased calcium sulfonate neutralises sulphuric acid from high-sulphur residual fuel.' : null, 'Used engine oil is classified separately: it can contain polycyclic aromatic hydrocarbons, metals and fuel from combustion. Used engine oil caused skin cancer in animal studies after prolonged contact.'].filter(Boolean),
    };
  }
  if (/drivetrain/i.test(f)) return { use: 'Transmission, final-drive, hydraulic and wet-brake fluid for heavy equipment and tractors.', colour: 'Amber', comp: [[...MIN_BASE, '80 – 95 %'], [...CASULF, '1 – 5 %'], [...ZDDP, '0.5 – 2 %'], [...SUCC, '< 3 %'], ['Friction modifier', '—', 'Proprietary', '< 1 %']], notes: [] };
  if (/Hydraulic/i.test(f)) {
    const fg = /FG/.test(L), he = /HE/.test(L);
    return { use: fg ? 'Hydraulic oil for food and beverage plants (NSF H1, incidental food contact).' : he ? 'Readily biodegradable hydraulic oil for environmentally sensitive areas.' : 'Anti-wear hydraulic oil for industrial and mobile hydraulic systems.',
      colour: fg ? 'Colourless' : 'Clear, light amber',
      comp: fg ? [['White mineral oil (petroleum)', 'Food-grade base', '8042-47-5', '> 95 %'], ['Food-grade additives (NSF H1 listed)', '—', 'Proprietary', '< 3 %']]
        : he ? [['Fatty acids, esters (synthetic ester base)', 'Ester base oil', 'Proprietary', '> 90 %'], [...TPPT, '< 1 %'], [...PHEN, '< 1 %']]
        : [[...MIN_BASE, '> 95 %'], [...ZDDP, '0.3 – 1 %'], [...PHEN, '< 1 %'], ['Polyalkyl methacrylate', 'Pour-point depressant', 'Proprietary', '< 1 %']],
      notes: fg ? ['Registered type NSF H1: acceptable for incidental food contact.'] : he ? ['Readily biodegradable (OECD 301B).'] : [] };
  }
  if (/gear/i.test(f)) {
    const syn = /Syn/.test(L), fg = /FG/.test(L), open = /SMG|TXG/.test(L);
    return { use: open ? 'Lubricant for open gears, girth gears and wire ropes in mining and cement plants.' : fg ? 'Gear oil for food and beverage plants (NSF H1).' : 'Extreme-pressure oil for enclosed industrial gearboxes.',
      colour: open ? 'Black' : fg ? 'Colourless' : 'Amber to dark brown',
      comp: fg ? [['White mineral oil (petroleum)', 'Food-grade base', '8042-47-5', '> 95 %'], ['Food-grade additives (NSF H1 listed)', '—', 'Proprietary', '< 3 %']]
        : [[...(syn ? ['1-Decene, homopolymer, hydrogenated', 'PAO', '68037-01-4'] : MIN_BASE2), '> 85 %'], [...SOLEF, '1 – 3 %'], ['Amine phosphate', 'Anti-wear additive', 'Proprietary', '< 1 %'], ...(open ? [['Graphite', '—', '7782-42-5', '1 – 5 %'], [...OCP, '1 – 5 %']] : [])],
      notes: open ? ['Semi-fluid compound: applied by spray or brush.'] : [] };
  }
  if (/Compressor/i.test(f)) {
    const pag = /PGL/.test(L), pao = /PO/.test(L), syn = /Syn/.test(L) && !pao;
    return { use: 'Lubricant for rotary screw, reciprocating and centrifugal air and gas compressors.', colour: pag ? 'Colourless to pale yellow' : 'Clear, pale yellow',
      comp: pag ? [['Oxirane, methyl-, polymer with oxirane, monobutyl ether', 'Polyalkylene glycol', '9038-95-3', '> 95 %'], [...ADPA, '< 2 %']]
        : pao ? [['1-Decene, homopolymer, hydrogenated', 'PAO', '68037-01-4', '> 90 %'], [...ADPA, '< 2 %'], [...TTZ, '< 0.1 %']]
        : syn ? [['Bis(2-ethylhexyl) sebacate', 'Diester', '122-62-3', '50 – 90 %'], [...MIN_BASE, '10 – 40 %'], [...ADPA, '< 2 %']]
        : [[...MIN_BASE, '> 97 %'], [...PHEN, '< 1 %'], [...TTZ, '< 0.1 %']],
      notes: pag ? ['Polyalkylene glycol: not miscible with mineral oils; partly water-soluble. Flush thoroughly when changing oil type.'] : [] };
  }
  if (/Turbine/i.test(f)) return { use: 'Rust- and oxidation-inhibited oil for steam, gas and hydro turbines and their bearings.', colour: 'Clear, pale yellow', comp: [[...(/XT/.test(L) ? ['Lubricating oils (petroleum), C20–50, hydrotreated neutral oil-based', 'Group III base oil', '72623-87-1'] : MIN_BASE), '> 98 %'], [...PHEN, '< 1 %'], [...ADPA, '< 0.5 %'], [...TTZ, '< 0.1 %']], notes: [] };
  if (/Heat transfer/i.test(f)) return { use: 'Heat transfer fluid for closed, indirectly heated systems up to the supplier’s maximum bulk temperature.', colour: 'Clear, pale yellow', comp: [[...(/XT/.test(L) ? ['Lubricating oils (petroleum), C20–50, hydrotreated neutral oil-based', 'Base oil', '72623-87-1'] : MIN_BASE), '> 98 %'], ['Antioxidant', '—', 'Proprietary', '< 1 %']], notes: ['Hot oil in an open or leaking system can ignite above its flash point and auto-ignition temperature; inspect insulation for oil soak.'] };
  if (/Circulating/i.test(f)) return { use: /Steelo/.test(L) ? 'Circulating oil for steel-mill bearings (Morgoil type) and paper-machine systems.' : 'Circulating and bearing oil for industrial machinery.', colour: 'Amber', comp: [[...MIN_BASE2, '> 95 %'], [...PHEN, '< 1 %'], ['Rust inhibitor', '—', 'Proprietary', '< 1 %'], ['Demulsifier', '—', 'Proprietary', '< 0.1 %']], notes: [] };
  if (/Railway|steam/i.test(f)) {
    const cyl = /Silinap/.test(L);
    return { use: cyl ? 'Steam-cylinder oil for steam engines and valves.' : /Gandar/.test(L) ? 'Axle and journal-bearing oil for railway rolling stock.' : 'Engine and speciality oil for railway applications.', colour: 'Dark amber to brown',
      comp: [[...(cyl ? ['Residual oils (petroleum), solvent deasphalted', 'Bright stock', '64741-95-3'] : MIN_BASE2), '> 90 %'], ...(cyl ? [['Fatty oil (compounding)', 'Tallow derivative', 'Proprietary', '3 – 8 %']] : [[...CASULF, '1 – 5 %'], [...ZDDP, '< 1.5 %']])], notes: [] };
  }
  if (/Plant service/i.test(f)) return { use: p.code === 'FLUSH' ? 'Flushing oil to clean lines and tanks between product changes.' : 'Off-specification product held for reblending.', colour: 'Amber to brown', comp: [[...MIN_BASE, '> 90 %'], ['Lubricant additives (mixed)', '—', 'Proprietary', '< 10 %']], notes: p.code === 'REWORK' ? ['Composition depends on the batches combined; the most hazardous constituent determines handling.'] : [] };
  return { use: 'Lubricant.', colour: 'Amber', comp: [[...MIN_BASE, '> 90 %'], ['Additives', '—', 'Proprietary', '< 10 %']], notes: [] };
}
// grade → viscosity, flash point and pour point
function gradeData(p, fam) {
  const g = p.grade || '', iso = g.match(/ISO VG (\d+)/), sae = g.match(/SAE (\d+)W?(?:-(\d+))?/), w = /SAE \d+W/.test(g);
  let v40 = null, v100 = null;
  if (iso) v40 = +iso[1];
  else if (sae) { const hi = +(sae[2] || sae[1]); const t = { 10: [40, 6.5], 20: [60, 8], 30: [100, 11.5], 40: [140, 14.5], 50: [210, 18.5], 60: [300, 23] }[hi] || [100, 11];
    v40 = sae[2] ? Math.round(t[0] * (+sae[1] <= 10 ? .7 : .78)) : t[0]; v100 = t[1]; if (w && !sae[2]) { v40 = 40; v100 = 6.5; } }
  else if (/Grade (\d+)/.test(g)) { const n = +g.match(/Grade (\d+)/)[1]; if (n >= 90) v40 = n; }
  const visc = v40 ? `about ${v40} mm²/s at 40 °C${v100 ? `; ${v100} mm²/s at 100 °C` : ''}` : /Grade \d$/.test(g) ? 'Semi-fluid compound (see the product data sheet)' : 'See the product data sheet';
  const syn = /Syn|PO |PAO/.test(p.label || '');
  const flash = !v40 ? '> 200 °C (COC)' : v40 <= 32 ? `≥ ${syn ? 220 : 200} °C (COC)` : v40 <= 68 ? `≥ ${syn ? 230 : 210} °C (COC)` : v40 <= 220 ? '≥ 230 °C (COC)' : '≥ 250 °C (COC)';
  const pour = syn ? '−39 °C or lower' : sae && sae[2] ? (+sae[1] <= 10 ? '−33 °C' : +sae[1] <= 15 ? '−27 °C' : '−21 °C') : v40 && v40 >= 300 ? '−6 °C' : '−12 °C';
  return { visc, flash, pour };
}
function greaseData(p) {
  const L = p.label || '', n = +((p.grade || '').match(/NLGI (\d)/) || [0, 2])[1];
  const thick = /LI-CX/.test(L) ? ['Lithium complex soap', 'Lithium 12-hydroxystearate / azelate complex', '7620-77-1', '≥ 260 °C']
    : /WR/.test(L) ? ['Calcium sulfonate complex', 'Calcium sulfonate thickener', '68783-96-0', '≥ 300 °C']
    : /OGHD/.test(L) ? ['Aluminium complex soap', 'Aluminium complex thickener', 'Proprietary', '≥ 230 °C']
    : ['Lithium soap', 'Lithium 12-hydroxystearate', '7620-77-1', '≥ 180 °C'];
  const ep = /EP|HDX|SGX|OGHD|EM/.test(L), moly = /OGHD/.test(L), tmg = /TMG/.test(L);
  const pen = { 0: '355 – 385', 1: '310 – 340', 2: '265 – 295', 3: '220 – 250' }[n] || '265 – 295';
  return {
    use: tmg ? 'Semi-fluid grease for centralised lubrication systems and enclosed gear housings.' : moly ? 'Heavy-duty grease for open gears and heavily loaded slow bearings in mining and construction.' : /WR/.test(L) ? 'Water-resistant grease for wet and marine applications.' : `${ep ? 'Extreme-pressure multipurpose' : 'Multipurpose'} grease for rolling and plain bearings, chassis and industrial equipment.`,
    colour: moly ? 'Black' : /WR/.test(L) ? 'Tan' : ep ? 'Brown to amber' : 'Amber',
    comp: [[...MIN_BASE2, '70 – 90 %'], [thick[1], 'Thickener', thick[2], '5 – 20 %'], ...(ep ? [[...SOLEF, '1 – 5 %'], [...ZDDP, '< 2 %']] : []), ...(moly ? [['Molybdenum disulphide', 'Solid lubricant', '1317-33-5', '1 – 5 %'], ['Graphite', 'Solid lubricant', '7782-42-5', '1 – 5 %']] : []), [...ADPA, '< 1 %']],
    thick: thick[0], drop: thick[3], pen, n,
  };
}
const ADD = {
  'DI-HDD': { use: 'Detergent-inhibitor package for heavy-duty diesel engine oils.', comp: [[...ZDDP, '7 – 13 %'], [...CASULF, '15 – 30 %'], [...SUCC, '25 – 45 %'], [...ADPA, '3 – 7 %'], [...MIN_BASE, '15 – 30 %']] },
  'DI-MAR': { use: 'Overbased detergent package for marine trunk-piston and cylinder oils.', comp: [[...CASULF, '40 – 60 %'], ['Calcium phenate, sulfurised, overbased', 'Detergent', 'Proprietary', '10 – 25 %'], [...ZDDP, '3 – 7 %'], [...MIN_BASE, '15 – 30 %']] },
  'DI-HAW': { use: 'Anti-wear package for zinc-type hydraulic oils.', comp: [[...ZDDP, '30 – 50 %'], [...PHEN, '10 – 20 %'], ['Rust inhibitor (alkenyl succinic acid)', '—', 'Proprietary', '5 – 10 %'], [...MIN_BASE, '30 – 50 %']] },
  'DI-IGO': { use: 'Sulphur-phosphorus extreme-pressure package for industrial gear oils.', comp: [[...SOLEF, '40 – 60 %'], ['Amine phosphate', 'Anti-wear additive', 'Proprietary', '5 – 15 %'], [...ZDDP, '3 – 7 %'], [...MIN_BASE, '20 – 40 %']] },
  'DI-DTF': { use: 'Additive package for transmission, drive-train and wet-brake fluids.', comp: [[...ZDDP, '10 – 20 %'], [...CASULF, '15 – 25 %'], ['Friction modifier', '—', 'Proprietary', '5 – 10 %'], [...SUCC, '10 – 20 %'], [...MIN_BASE, '25 – 45 %']] },
  'DI-GRS': { use: 'Extreme-pressure and anti-wear package for greases.', comp: [[...ZDDP, '15 – 30 %'], [...SOLEF, '20 – 40 %'], [...ADPA, '5 – 10 %'], [...MIN_BASE, '20 – 40 %']] },
  'DI-RR': { use: 'Zinc-free detergent-inhibitor package for railroad (locomotive) engine oils.', comp: [[...CASULF, '30 – 50 %'], [...SUCC, '20 – 40 %'], [...ADPA, '5 – 10 %'], [...MIN_BASE, '20 – 40 %']] },
  'DI-GEO': { use: 'Low-ash detergent-inhibitor package for gas engine oils.', comp: [[...SUCC, '30 – 50 %'], [...CASULF, '10 – 20 %'], [...ADPA, '10 – 20 %'], [...MIN_BASE, '20 – 40 %']] },
  'DI-HZF': { use: 'Zinc-free (ashless) anti-wear package for hydraulic oils.', comp: [[...TPPT, '20 – 40 %'], [...PHEN, '15 – 30 %'], [...TTZ, '1 – 5 %'], [...MIN_BASE, '30 – 50 %']] },
  'DI-CMP': { use: 'Antioxidant and anti-wear package for compressor oils.', comp: [[...ADPA, '25 – 45 %'], [...PHEN, '20 – 35 %'], [...TTZ, '1 – 5 %'], [...MIN_BASE, '20 – 40 %']] },
  'DI-TUR': { use: 'Rust- and oxidation-inhibitor package for turbine oils.', comp: [[...PHEN, '30 – 50 %'], [...ADPA, '15 – 25 %'], ['Rust inhibitor', '—', 'Proprietary', '5 – 15 %'], [...TTZ, '1 – 5 %'], [...MIN_BASE, '20 – 40 %']] },
  'DI-CIR': { use: 'Additive package for circulating and bearing oils.', comp: [[...PHEN, '20 – 40 %'], ['Rust inhibitor', '—', 'Proprietary', '10 – 20 %'], ['Demulsifier', '—', 'Proprietary', '1 – 5 %'], [...MIN_BASE, '40 – 60 %']] },
  'AO-HTO': { use: 'Antioxidant for heat-transfer oils.', comp: [[...ADPA, '50 – 80 %'], [...MIN_BASE, '20 – 50 %']] },
  'DI-FG': { use: 'Additive package for food-grade (NSF H1) lubricants.', comp: [['Food-grade additives (listed for incidental food contact)', '—', 'Proprietary', '40 – 70 %'], ['White mineral oil (petroleum)', 'Carrier', '8042-47-5', '30 – 60 %']] },
  'VII-OCP': { use: 'Viscosity modifier for multigrade engine oils.', comp: [[...OCP, '8 – 15 %'], [...MIN_BASE, '85 – 92 %']] },
  'VII-PMA': { use: 'Viscosity modifier for hydraulic and gear oils.', comp: [['Polyalkyl methacrylate', 'Viscosity modifier', 'Proprietary', '40 – 70 %'], [...MIN_BASE, '30 – 60 %']] },
  'PPD-PMA': { use: 'Pour-point depressant for lubricants.', comp: [['Polyalkyl methacrylate', 'Pour-point depressant', 'Proprietary', '40 – 70 %'], [...MIN_BASE, '30 – 60 %']] },
  'AF-SIL': { use: 'Silicone antifoam for lubricants (used diluted).', comp: [[...PDMS, '1 – 10 %'], ['Kerosine (petroleum), hydrodesulphurised', 'Diluent', '64742-81-0', '< 10 %'], [...MIN_BASE, '80 – 95 %']] },
  'AF-ACR': { use: 'Acrylate (non-silicone) antifoam for lubricants.', comp: [['Polyalkyl acrylate', 'Antifoam', 'Proprietary', '30 – 60 %'], [...MIN_BASE, '40 – 70 %']] },
  'TCK-PIB': { use: 'Tackifier for greases, chain and slideway oils.', comp: [['Polyisobutylene', 'Tackifier', '9003-27-4', '5 – 20 %'], [...MIN_BASE, '80 – 95 %']] },
};
const SOLID = {
  '12HSA': { use: 'Fatty acid for lithium and lithium-complex soap thickeners.', synonyms: '12-HSA, 12-hydroxyoctadecanoic acid', comp: [['12-Hydroxystearic acid', '12-HSA', '106-14-9', '> 85 %'], ['Stearic acid', '—', '57-11-4', '< 15 %']], colour: 'White to off-white flakes', melt: '75 – 80 °C' },
  CASUL: { use: 'Overbased calcium sulfonate for calcium sulfonate complex greases.', synonyms: 'Overbased calcium sulfonate', comp: [[...CASULF, '50 – 70 %'], ['Calcium carbonate', '—', '471-34-1', '10 – 25 %'], [...MIN_BASE, '20 – 40 %']], colour: 'Brown viscous liquid to paste', melt: 'Not applicable' },
  MOS2: { use: 'Solid lubricant for extreme-pressure and open-gear greases.', synonyms: 'Molybdenite, moly', comp: [['Molybdenum disulphide', 'MoS₂', '1317-33-5', '> 98 %']], colour: 'Dark grey to black powder', melt: '> 1,100 °C (oxidises in air above about 350 °C)', oel: [['Molybdenum, insoluble compounds (as Mo)', '10 mg/m³ inhalable; 3 mg/m³ respirable', 'ACGIH TLV']] },
};

// ── Assemble one product's sheet ───────────────────────────────────────
function sheet(code, D) {
  const S = sdsFor(code, D); if (!S) return null;
  const p = D.prod(code), T = { ...TYPE[S.key] }, notes = S.notes.slice();
  let comp = T.comp, use = T.use, synonyms = T.synonyms, colour = T.phys.colour, melt = T.phys.melt, visc = T.phys.visc, oel = T.oel;
  const phys = { ...T.phys }, props = { ...S.props };
  if (S.key === 'baseoil') {
    const b = BASE_COMP[code] || [MIN_BASE]; comp = b.map(([n, cas]) => [n, 'Base oil', cas, '> 99 %']);
    use = BASE_USE[code] || T.use; [colour, melt] = BASE_PHYS[code] || ['Colourless to light amber', '−12 °C']; melt = `Pour point ${melt}`; visc = props.visc;
    if (code === 'PAG') { phys.water = 'Partly soluble'; notes.push('Polyalkylene glycol: not miscible with mineral oils.'); }
    if (code === 'WO-H1') notes.push('Meets the purity requirements for white mineral oil used in food-grade (NSF H1) lubricants.');
  }
  if (S.key === 'lube') { const L = lubeFamily(p), g = gradeData(p); use = L.use; colour = L.colour; comp = L.comp; synonyms = `${p.grade || ''} ${p.fam || 'lubricant'}`.trim(); visc = g.visc; melt = `Pour point ${g.pour}`; props.flash = g.flash; notes.push(...L.notes); }
  if (S.key === 'grease') { const G = greaseData(p); use = G.use; colour = G.colour; comp = G.comp; synonyms = `NLGI ${G.n} grease, ${G.thick.toLowerCase()} thickener`; melt = `Dropping point ${G.drop}`; visc = `Worked penetration (60 strokes): ${G.pen} × 0.1 mm (NLGI ${G.n})`; props.drop = G.drop; }
  if (S.key.startsWith('add')) { const A = ADD[code] || { use: T.use, comp: [[...MIN_BASE, '30 – 60 %'], ['Additive components', '—', 'Proprietary', '40 – 70 %']] }; use = A.use; comp = A.comp; synonyms = `${p.label} (additive concentrate)`; }
  if (S.key === 'solid') { const X = SOLID[code] || {}; use = X.use || T.use; comp = X.comp || [[p.label, '—', 'Proprietary', '> 95 %']]; synonyms = X.synonyms || p.label; colour = X.colour || 'Off-white'; melt = X.melt || 'Not determined'; if (X.oel) oel = X.oel; phys.appearance = /liquid|paste/.test(colour) ? 'Viscous liquid to paste' : 'Solid'; }
  if (code === 'B40') comp = [['Fuels, diesel', 'Gas oil', '68334-30-5', '55 – 65 %'], ['Fatty acids, C16–18 and C18-unsaturated, methyl esters', 'FAME, biodiesel', '67762-38-3', '35 – 40 %'], ['Additives', '—', 'Proprietary', '< 0.1 %']];
  if (S.key === 'jet' && /J2|J53/.test(code)) comp = [['Kerosine (petroleum), hydrodesulphurised', 'Jet fuel, kerosene', '64742-81-0', code === 'J2' ? '> 96 %' : '> 93 %'], ['Hydrocarbons, C9–C16, iso- and n-alkanes (HEFA-SPK)', 'Synthetic paraffinic kerosene', 'Not assigned', code === 'J2' ? '2 %' : '5.3 %'], ['Naphthalene', '—', '91-20-3', '< 3 %'], ['Additives (antioxidant, static dissipator)', '—', 'Proprietary', '< 0.1 %']];
  if (S.key === 'gasoline') synonyms = `${T.synonyms}; ${p.label} (research octane number ${code.slice(1)})`;
  if (S.key === 'diesel') synonyms = code === 'B40' ? 'Biodiesel blend B40 (60 % diesel, 40 % FAME), solar' : T.synonyms + '; B0 (no biodiesel)';
  if (p.dens && !/kg\/m³ at 15/.test(props.dens || '')) props.dens = `${p.dens} kg/m³ at 15 °C (typical)`;
  return { S, p, T, comp, use, synonyms, colour, melt, visc, oel, phys, props, notes };
}

// ── HTML ───────────────────────────────────────────────────────────────
const SECTIONS = ['Identification', 'Hazard identification', 'Composition / information on ingredients', 'First-aid measures', 'Fire-fighting measures', 'Accidental release measures', 'Handling and storage', 'Exposure controls / personal protection', 'Physical and chemical properties', 'Stability and reactivity', 'Toxicological information', 'Ecological information', 'Disposal considerations', 'Transport information', 'Regulatory information', 'Other information'];
function pictoSvg(id, size = 64) {
  const kebab = k => k.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
  const els = SYM[id].map(([tag, at]) => `<${tag} ${Object.entries({ fill: '#111', ...at }).map(([k, v]) => `${kebab(k)}="${v}"`).join(' ')}/>`).join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" role="img" aria-label="${esc(PIC_NAME[id])}"><path d="M24 2.5L45.5 24 24 45.5 2.5 24z" fill="#fff" stroke="#d6001c" stroke-width="3.2" stroke-linejoin="round"/>${els}</svg>`;
}
// a value: string, list of strings (one line each), or {u: underlined sub-heading, t: text} items
function val(v) {
  if (v == null || v === '') return '—';
  if (Array.isArray(v)) return v.map(x => typeof x === 'object' && x ? `<div class="sub"><u>${esc(x.u)}</u>${x.t ? `<div>${Array.isArray(x.t) ? x.t.map(esc).join('<br>') : esc(x.t)}</div>` : ''}</div>` : `<div>${esc(x)}</div>`).join('');
  if (typeof v === 'object' && v.html) return v.html;
  return esc(v);
}
const row = (k, v, cls = '') => `<tr class="${cls}"><th>${esc(k)}</th><td class="c">:</td><td>${val(v)}</td></tr>`;
const head = k => `<tr class="grp"><th colspan="3">${esc(k)}</th></tr>`;
const ind = (k, v) => row(k, v, 'ind');
const section = (n, rows) => `<section class="sec"><h2 class="bar">Section ${n}: ${esc(SECTIONS[n - 1])}</h2><table><tbody>${rows.join('')}</tbody></table></section>`;
const tbl = (cols, rows) => ({ html: `<table class="inner"><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` });

export const SDS_DOC_CSS = `
@page{size:A4;margin:30mm 16mm 20mm}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:9.6pt/1.42 Carlito,Calibri,'DejaVu Sans',Arial,sans-serif;color:#111;background:#fff}
.notice{border:1px solid #9aa4b2;background:#f3f5f8;padding:7px 10px;margin:0 0 10px;font-size:8.8pt;color:#333}
.title{margin:0 0 10px}
.title h1{margin:0;font-size:17pt;line-height:1.2;font-weight:700}
.title .meta{color:#444;font-size:9pt;margin-top:2px}
.sec{margin:0 0 12px}
.sec>table{width:100%;border-collapse:collapse;border:1px solid #222;border-top:0}
.bar{margin:0;background:#1f4e86;color:#fff;font-weight:700;font-size:10.5pt;line-height:1.4;padding:3px 8px;text-align:center;border:1px solid #222;break-after:avoid;page-break-after:avoid}
.sec>table>tbody>tr>th{width:44%;text-align:left;font-weight:700;vertical-align:top;padding:2px 4px 2px 8px}
.sec>table>tbody>tr>td{vertical-align:top;padding:2px 8px 2px 0}
.sec>table>tbody>tr>td.c{width:10px;padding:2px 4px 2px 0;font-weight:700}
.sec>table>tbody>tr.ind>th{padding-left:22px;font-weight:600}
.sec>table>tbody>tr.grp>th{padding-top:6px;text-decoration:underline}
.sec>table>tbody>tr:first-child>*{padding-top:6px}.sec>table>tbody>tr:last-child>*{padding-bottom:6px}
tr.keep,.inner tr{break-inside:avoid;page-break-inside:avoid}
.sec>table>tbody>tr:first-child{break-before:avoid}
.sub{margin:0 0 3px}.sub u{font-weight:700}
.pics{display:flex;gap:6px;flex-wrap:wrap}.pic{display:flex;flex-direction:column;align-items:center;width:84px;text-align:center;font-size:7.6pt;line-height:1.25;color:#333}
.inner{width:100%;border-collapse:collapse;margin:2px 0 4px;font-size:9pt}
.inner th,.inner td{border:1px solid #888;padding:2px 5px;text-align:left;vertical-align:top}
.inner th{background:#e8edf4;font-weight:700}
.sig-Danger{color:#b00012;font-weight:700}.sig-Warning{color:#9a5a00;font-weight:700}
.disc{break-inside:avoid}.disc h2{font-size:10.5pt;margin:14px 0 4px}.disc p{margin:0 0 6px;text-align:justify}
`;

export function sdsDocHtml(code, D, o = {}) {
  const X = sheet(code, D); if (!X) return null;
  const { S, p, T } = X, date = o.date || new Date().toISOString().slice(0, 10), hz = S.h;
  const phys = X.phys, pr = X.props, has = c => hz.includes(c), nc = 'Based on available data, the classification criteria are not met.';
  const physH = hz.filter(c => c[1] === '2'), healthH = hz.filter(c => c[1] === '3'), envH = hz.filter(c => c[1] === '4'), Ps = pStatements(hz);
  const hl = list => list.length ? list.map(c => `${c}: ${H[c]}`) : ['Not classified'];
  const fuel = ['gasoline', 'naphtha', 'homc', 'diesel', 'jet', 'hefa', 'slop'].includes(S.key), dust = ['lioh', 'eyeirr', 'solid'].includes(S.key) && code !== 'CASUL';

  const s1 = section(1, [
    row('Product identifier', p.label || code), row('Product code', code),
    row('Other means of identification', X.synonyms || p.fam || '—'), row('Product type', S.type + (p.fam && S.key === 'lube' ? ` (${p.fam})` : '')),
    row('Recommended use', X.use), row('Restrictions on use', T.restrict),
    row('Details of the supplier', [SDS_ISSUE + '. Reference sheet compiled for the Terminal Network operations demonstration.', 'Not issued by the manufacturer or supplier: obtain the supplier’s safety data sheet before use.']),
    row('Emergency telephone number', ['Site emergency control room (terminal internal line)', 'Indonesia: emergency 112 · fire 113 · ambulance 118 / 119']),
  ]);

  const s2 = section(2, [
    row('Classification of the substance or mixture', hz.length ? hz.map(c => `${CLASS[c][0]}, ${CLASS[c][1]}`) : ['Not classified as hazardous under the GHS (UN GHS, as adopted in Indonesia).']),
    row('Signal word', { html: S.signal ? `<span class="sig-${S.signal}">${S.signal}</span>` : 'None required' }),
    head('Hazard statements'), ind('Physical hazards', hl(physH)), ind('Health hazards', hl(healthH)), ind('Environmental hazards', hl(envH)),
    head('Precautionary statements'),
    ...['Prevention', 'Response', 'Storage', 'Disposal'].map(g => ind(g, Ps[g].length ? Ps[g].map(c => `${c}: ${P[c]}`) : [hz.length ? 'None required' : 'Not required. Good industrial hygiene and safe handling practice apply.'])),
    row('Hazard pictograms', S.pics.length ? { html: `<div class="pics">${S.pics.map(id => `<div class="pic">${pictoSvg(id, 56)}<span>${esc(PIC_NAME[id])}</span></div>`).join('')}</div>` } : 'None required', 'keep'),
    row('Other hazards which do not result in classification', T.otherHaz),
  ]);

  const s3 = section(3, [
    row('Substance or mixture', X.comp.length > 1 ? 'Mixture' : 'Substance'),
    row('Chemical name', p.label || code), row('Common name and synonyms', X.synonyms || '—'),
    { toString: () => `<tr><td colspan="3" style="padding:4px 8px 6px">${tbl(['Chemical name', 'Synonym', 'CAS number', 'Concentration'], X.comp.map(r => [r[0], r[1], r[2], r[3]])).html}</td></tr>` },
    row('Impurities and stabilising additives', fuel ? 'Sulphur compounds within the fuel specification. Additives as listed.' : 'None that contribute to the classification.'),
    ...(X.notes.length ? [row('Notes', X.notes)] : []),
  ].map(String));

  const sym = fuel ? (S.key === 'gasoline' || S.key === 'naphtha' || S.key === 'homc' ? 'Headache, dizziness, drowsiness, nausea, irritation of the eyes, nose and throat. Coughing, choking or shortness of breath after swallowing may indicate aspiration.' : 'Skin dryness or irritation; headache, dizziness and nausea from vapour or mist. Coughing or breathing difficulty after swallowing may indicate aspiration.')
    : S.key === 'lioh' ? 'Burning pain, redness and blistering of skin; severe eye damage; burns of the mouth and throat.'
    : S.key === 'addZn' ? 'Eye pain, redness and blurred vision; skin redness on prolonged contact.' : 'Few or none expected. Prolonged skin contact may cause redness or oil acne.';
  const note = fuel ? 'Treat symptomatically. If swallowed, do not empty the stomach because of the aspiration risk; observe for chemical pneumonitis for at least 24 hours.'
    : S.key === 'lioh' ? 'Strongly alkaline: treat as an alkali burn. Do not neutralise in the eye.'
    : 'Treat symptomatically. High-pressure injection injuries need prompt surgical assessment, even if the wound looks small.';
  const s4 = section(4, [
    head('Description of first-aid measures'),
    ind('Inhalation', S.aid.inhaled), ind('Skin contact', S.aid.skin), ind('Eye contact', S.aid.eyes), ind('Ingestion', S.aid.swallowed),
    row('Most important symptoms and effects, acute and delayed', sym),
    row('Indication of immediate medical attention and special treatment', note),
  ]);

  const fightList = (fuel ? FIGHT_FUEL : dust ? [['Surrounding fire', 'Use the extinguishing media suitable for the surrounding fire; avoid raising dust.']] : FIGHT_OIL).map(([u, t]) => ({ u, t }));
  const s5 = section(5, [
    row('Suitable extinguishing media', S.fire.media), row('Unsuitable extinguishing media', S.fire.avoid),
    row('Specific hazards arising from the chemical', [
      { u: 'Fire and explosion hazards', t: fuel ? FUEL_IGN : S.fire.special },
      { u: 'Flash point', t: pr.flash || 'Not applicable' },
      ...(pr.lfl ? [{ u: 'Flammable limits', t: pr.lfl }] : []),
      { u: 'Hazardous combustion products', t: fuel ? DECOMP_FUEL : S.key === 'lioh' ? 'Not combustible; lithium oxide fume at very high temperature.' : DECOMP_OIL },
    ]),
    row('Special fire-fighting procedures', fightList),
    row('Special protective equipment and precautions for firefighters', FF_PPE + (fuel ? ' Keep upwind; evacuate the area if a tank is engulfed in fire (risk of boil-over in heavy fuel or of tank rupture).' : '')),
  ]);

  const s6 = section(6, [
    row('Personal precautions, protective equipment and emergency procedures', fuel ? ['A spill of the product creates a flammable and explosive atmosphere.', 'Remove all ignition sources and hot metal surfaces from the spill if it is safe to do so; use explosion-proof electrical equipment.', 'Avoid contact with the spilt product.', 'For a large spill, isolate the area at once and keep unauthorised people away. Wear suitable personal protective equipment, including respiratory protection.']
      : ['Avoid contact with skin and eyes. Wear the protective equipment in section 8.', dust ? 'Avoid raising dust.' : 'Spilt product makes surfaces extremely slippery.', 'Keep unauthorised people away.']),
    row('Environmental precautions', ['Stop the spill or leak if it is safe to do so.', 'Prevent the product entering sewers, drains or watercourses, or seeping into soil.', ...(fuel ? ['Cover the spill with foam to reduce vapour formation.', 'Use water spray to reduce vapour and to protect people, not to wash product away.'] : []), 'Inform the authorities if the product reaches water or soil.']),
    row('Methods and materials for containment and cleaning up', [...S.spill.map(x => x + '.'), 'Collect and dispose of at a place approved under local regulations.', 'If soil is contaminated, remove it for remediation or disposal in line with the applicable regulations.']),
  ]);

  const s7 = section(7, [
    row('Precautions for safe handling', [S.handling, ...(fuel ? ['Avoid breathing vapour or mist. Portable containers must be placed on the ground and the nozzle kept in contact with the container while filling, to prevent static discharge.'] : ['Avoid breathing mist or vapour from hot product.']), 'Do not eat, drink or smoke in work areas. Wash hands after handling.']),
    row('Conditions for safe storage, including any incompatibilities', [
      fuel ? 'Store in tanks designed for the classification of the product, in well-ventilated areas. Flammable vapour can form even when stored below the flash point.' : 'Store in closed containers in a cool, dry, well-ventilated place, protected from direct sunlight and water ingress.',
      ...(fuel ? ['Tanks must be earthed and bonded and fitted with pressure-vacuum valves and flame arresters where required.', 'Display “No smoking” and “No open flames” signs.'] : []),
      `Keep away from: ${T.incompat}`,
    ]),
  ]);

  const ppe = S.ppe;
  const s8 = section(8, [
    row('Control parameters', [{ u: 'Occupational exposure limits', t: '' }]),
    { toString: () => `<tr><td colspan="3" style="padding:0 8px 4px">${tbl(['Component', 'Limit', 'Source'], X.oel).html}</td></tr>` },
    row('Biological exposure indices', T.bei),
    row('Appropriate engineering controls', fuel ? [{ u: 'Ventilation', t: 'In enclosed or poorly ventilated spaces, provide local exhaust ventilation. Ventilation and equipment must be explosion-proof.' }] : [{ u: 'Ventilation', t: dust ? 'Use local exhaust ventilation at charging points to keep dust below the limits.' : 'General ventilation is normally adequate; use local exhaust where mist or hot vapour forms.' }]),
    head('Individual protection measures'),
    ind('Respiratory protection', ppe.breathing + (fuel ? '. Use a respirator when airborne concentrations exceed the exposure limit.' : '.')),
    ind('Eye protection', ppe.eyes + '.'), ind('Skin and body protection', `${ppe.hands}; ${ppe.body.toLowerCase()}.`),
    ind('Hygiene measures', 'Practise good personal hygiene. Remove contaminated clothing and wash it before reuse. Do not put oily rags in pockets.'),
  ].map(String));

  const s9 = section(9, [
    row('Appearance (physical state, colour)', `${phys.appearance}${X.colour ? '; ' + X.colour.toLowerCase() : ''}`),
    row('Odour', phys.odour), row('Odour threshold', phys.odourT), row('pH', phys.ph || 'Not applicable'),
    row('Melting point / freezing point / pour point', X.melt || 'Not available'),
    row('Initial boiling point and boiling range', pr.boil || 'Not available'), row('Flash point', pr.flash || 'Not applicable'),
    row('Evaporation rate', phys.evap), row('Flammability (solid, gas)', phys.flam),
    row('Upper / lower flammability or explosive limits', pr.lfl || 'Not available'), row('Vapour pressure', pr.vp || 'Not available'),
    row('Vapour density', phys.vd), row('Relative density / density', pr.dens || 'Not available'),
    head('Solubility'), ind('Solubility in water', phys.water), ind('Solubility in other solvents', phys.solv),
    row('Partition coefficient (n-octanol/water)', phys.logk), row('Auto-ignition temperature', pr.auto || 'Not determined'),
    row('Decomposition temperature', phys.decomp), row('Viscosity', X.visc || pr.visc || 'Not available'),
    ...(pr.freeze ? [row('Freezing point', pr.freeze)] : []), ...(pr.cloud ? [row('Cloud point', pr.cloud)] : []), ...(pr.drop ? [row('Dropping point', pr.drop)] : []),
  ]);

  const s10 = section(10, [
    row('Reactivity', S.key === 'lioh' ? 'Reacts with acids and absorbs carbon dioxide from air.' : 'Not chemically reactive under normal conditions.'),
    row('Chemical stability', 'Stable under normal conditions of storage and handling.'),
    row('Possibility of hazardous reactions', 'No hazardous reactions when handled and stored according to the provisions in section 7.'),
    row('Conditions to avoid', T.avoid), row('Incompatible materials', T.incompat),
    row('Hazardous decomposition products', fuel ? 'Carbon monoxide.' : S.key === 'addZn' ? 'Hydrogen sulphide, mercaptans, oxides of sulphur, phosphorus and zinc.' : S.key === 'lioh' ? 'None under normal conditions.' : 'Carbon monoxide and carbon dioxide on combustion; none under normal storage.'),
  ]);

  const ifc = (c, yes) => has(c) ? yes : nc;
  const s11 = section(11, [
    head('Information on toxicological effects'),
    ind('Acute toxicity', [`Oral LD50: ${T.tox.oral}`, `Dermal LD50: ${T.tox.dermal}`, `Inhalation LC50: ${T.tox.inh}`, has('H302') ? 'Harmful if swallowed.' : has('H332') ? 'Harmful if inhaled.' : 'Not classified for acute toxicity.']),
    ind('Skin corrosion / irritation', has('H314') ? 'Causes severe skin burns.' : has('H315') ? 'Causes skin irritation. Repeated exposure may cause skin dryness or cracking.' : 'Not classified. Prolonged or repeated contact may defat the skin.'),
    ind('Serious eye damage / irritation', has('H314') || has('H318') ? 'Causes serious eye damage.' : has('H319') ? 'Causes serious eye irritation.' : 'Not classified; may cause slight, temporary irritation.'),
    ind('Respiratory or skin sensitisation', ifc('H317', 'May cause an allergic skin reaction.') === nc ? 'Not a respiratory or skin sensitiser.' : 'May cause an allergic skin reaction.'),
    ind('Germ cell mutagenicity', has('H340') ? T.muta : T.muta || nc), ind('Carcinogenicity', T.carc),
    ind('Reproductive toxicity', has('H361') ? 'Suspected of damaging fertility or the unborn child.' : T.repro || nc),
    ind('Specific target organ toxicity, single exposure', has('H336') ? 'May cause drowsiness or dizziness.' : 'Not classified.'),
    ind('Specific target organ toxicity, repeated exposure', has('H373') ? 'May cause damage to organs (liver, thymus, blood-forming system) through prolonged or repeated exposure.' : 'Not classified.'),
    ind('Aspiration hazard', has('H304') ? 'May be fatal if swallowed and enters the airways.' : 'Not classified.'),
    row('Information on the likely routes of exposure', dust ? 'Inhalation of dust, skin and eye contact, ingestion.' : 'Inhalation, ingestion, skin and eye contact.'),
    row('Symptoms related to the physical, chemical and toxicological characteristics', sym),
    row('Delayed, immediate and chronic effects from short- and long-term exposure', T.acuteFx),
    row('Numerical measures of toxicity', [`${T.tox.inh} (LC50, inhalation)`, `${T.tox.oral} (LD50, oral)`, `${T.tox.dermal} (LD50, dermal)`]),
    row('Interactive effects', 'No data. Not investigated further.'),
  ]);

  const s12 = section(12, [
    row('Ecotoxicity', [T.eco.fish, T.eco.daph, T.eco.alg, S.eco]),
    row('Persistence and degradability', T.persist), row('Bioaccumulative potential', T.bio),
    row('Mobility in soil', T.mobility), row('Other adverse effects', T.other),
  ]);

  const s13 = section(13, [
    row('Disposal methods', [fuel || S.key === 'slop' ? 'Recover for reprocessing where possible; otherwise burn in a closed system for energy recovery or in an approved incinerator.' : S.key === 'lube' || S.key === 'baseoil' || S.key === 'grease' ? 'Send used and surplus oil to a licensed collector for re-refining or energy recovery.' : 'Dispose of through a licensed hazardous waste contractor.', 'Do not discharge to drains, soil or water.', { u: 'Regulatory note', t: 'Sludge, used oil and contaminated material from this product are hazardous and toxic (B3) waste under Government Regulation No. 22 of 2021 unless testing (for example TCLP) shows otherwise; storage, transport and disposal must follow the applicable regulations.' }]),
    row('Contaminated packaging', 'Drain empty containers completely. Empty containers retain residue and vapour; do not cut, weld or reuse them for other products. Return to the supplier or send to a licensed drum reconditioner.'),
  ]);

  const s14 = section(14, [
    row('UN number', S.un || 'Not regulated'), row('UN proper shipping name', S.un ? S.ship : 'Not regulated for transport (ADR, IMDG, IATA)'),
    row('Transport hazard class', S.cls || 'Not applicable'), row('Packing group, if applicable', S.pg ? `PG ${S.pg}` : 'Not applicable'),
    row('Environmental hazards', S.mp ? 'Marine pollutant: yes' : 'Not a marine pollutant'),
    row('Special precautions for the user', S.un ? 'Carry only in vehicles and vessels approved for the class. Earth vehicles and hoses before loading or unloading.' : 'None in addition to safe handling in section 7.'),
    row('Transport in bulk (MARPOL)', fuel || S.key === 'lube' || S.key === 'baseoil' || S.key === 'slop' ? 'MARPOL Annex I (oil) applies to carriage in bulk by sea.' : S.key === 'fame' ? 'MARPOL Annex II, ship type 2, pollution category Y.' : 'Not applicable for packaged carriage.'),
  ]);

  const s15 = section(15, [
    row('Safety, health and environmental regulations specific to the product', [
      'Minister of Industry Regulation No. 23/M-IND/PER/4/2013 amending Regulation No. 87/M-IND/PER/9/2009 on the Globally Harmonized System of Classification and Labelling of Chemicals',
      'Director General of Manufacturing Industry Base Regulation No. 04/BIM/PER/1/2014 on technical guidance and supervision of the GHS',
      'Government Regulation No. 74 of 2001 on the Management of Hazardous and Toxic Substances',
      'Government Regulation No. 22 of 2021 on Environmental Protection and Management (hazardous waste)',
      'Minister of Manpower Decree No. Kep-187/Men/1999 on the Control of Hazardous Chemicals in the Workplace',
      'Minister of Manpower Regulation No. 5 of 2018 on Occupational Safety and Health in the Work Environment',
      'Minister of Health Regulation No. 70 of 2016 on Standards and Requirements for Industrial Occupational Health',
      'ACGIH: Threshold Limit Values (TLVs) and Biological Exposure Indices (BEIs)',
    ]),
  ]);

  const s16 = section(16, [
    row('Date of preparation', date), row('Revision', '1 (first issue of this reference sheet)'),
    row('Key to abbreviations and acronyms', ['ACGIH: American Conference of Governmental Industrial Hygienists', 'ASTM: American Society for Testing and Materials', 'ATE: Acute toxicity estimate', 'B3: Bahan Berbahaya dan Beracun (hazardous and toxic substances)', 'BEI: Biological Exposure Index', 'CAS: Chemical Abstracts Service', 'COC: Cleveland open cup', 'GHS: Globally Harmonized System', 'IARC: International Agency for Research on Cancer', 'IMDG: International Maritime Dangerous Goods Code', 'LC50 / LD50: Lethal concentration / dose for 50 % of test animals', 'LEL / UEL: Lower / upper explosive limit', 'MARPOL: International Convention for the Prevention of Pollution from Ships', 'PG: Packing group', 'SCBA: Self-contained breathing apparatus', 'STEL: Short-term exposure limit', 'TCLP: Toxicity Characteristic Leaching Procedure', 'TLV: Threshold Limit Value', 'TWA: Time-weighted average', 'UN: United Nations']),
    row('References', 'UN GHS (Rev. 10); typical classifications published for this product type; ACGIH TLVs and BEIs; Indonesian regulations listed in section 15.'),
  ]);

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Safety data sheet · ${esc(p.label || code)}</title><style>${SDS_DOC_CSS}</style></head><body>
<div class="title"><h1>${esc(p.label || code)}</h1><div class="meta">${esc(S.type)} · Product code ${esc(code)} · Prepared ${esc(date)}</div></div>
<div class="notice"><b>${SDS_ISSUE}.</b> Reference safety data sheet showing the typical GHS classification for this type of product, compiled for the Terminal Network demonstration. It is not the manufacturer’s or supplier’s safety data sheet: use theirs for decisions, training and emergencies.</div>
${[s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, s13, s14, s15, s16].join('\n')}
<div class="disc"><h2>Disclaimer</h2><p>This information is based on present knowledge and typical data for this type of product and is intended to describe its safety, health and environmental hazards. It is not a guarantee of any specific property of the product. The user is responsible for all risks of use. This document must not be altered except with formal approval.</p></div>
</body></html>`;
}
// header and footer for each printed page (Chromium page templates: own inline styles; pageNumber and totalPages filled in)
// o.logo: the site's red flame logo as a data URL (tools/build-sds.mjs reads assets/logo-sds.png), shown on every page
export const SDS_ISSUE = 'Issued for internal reference use only';
export function sdsDocChrome(code, D, o = {}) {
  const p = D.prod(code), name = esc(p.label || code);
  const logo = o.logo ? `<img src="${o.logo}" alt="" style="height:30px;width:auto;display:block;margin-right:9px">` : '';
  return {
    header: `<div style="width:100%;margin:0 16mm;padding:0 0 4px;border-bottom:1.2px solid #222;font:8pt Carlito,Arial,sans-serif;color:#111;display:flex;justify-content:space-between;align-items:flex-end"><div style="display:flex;align-items:flex-end">${logo}<div><div style="font-size:11.5pt;font-weight:700;letter-spacing:.02em">SAFETY DATA SHEET</div><div style="font-size:8.5pt;font-weight:700">${name}</div></div></div><div style="text-align:right;color:#333">Product code ${esc(code)}<br><b style="color:#b00012">${SDS_ISSUE}</b></div></div>`,
    footer: `<div style="width:100%;margin:0 16mm;padding-top:4px;border-top:1px solid #222;font:8pt Carlito,Arial,sans-serif;color:#222;display:flex;justify-content:space-between"><span><b>Page <span class="pageNumber"></span> of <span class="totalPages"></span></b> &nbsp;|&nbsp; ${name}</span><span>${SDS_ISSUE}</span></div>`,
  };
}
// every product, component, base oil, additive and raw material with a sheet (ALL is the catalogue from sim/catalog.js)
export const sdsDocCodes = (D, ALL) => Object.keys(ALL).filter(c => sdsFor(c, D));
