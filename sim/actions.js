// Operator actions as a journal: every change a person makes (releasing or holding a batch, planning a blend, logging a
// transfer note, editing configuration) is a small, serialisable record applied through act(). The journal is what sync.js
// stores, shares between tabs and devices, and replays on load, and what the activity log (audit trail) shows.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { releaseBlockers } from '../blend-science.js?v=2';
import { acceptDelivery } from './world.js?v=42';
import { validateTerms } from './commercial.js?v=47';
import { archive, approveAdjustment } from './books.js?v=42';
import { ANCHOR, NOW } from './clock.js?v=42';
import { prod, tank, term } from './catalog.js?v=42';
import { TRANSFERS } from './state.js?v=42';
import { BLENDS, EXCEPTIONS, SAMPLES } from './records.js?v=42';

export const JOURNAL = [];
const subs = new Set();
export const onAction = f => { subs.add(f); return () => subs.delete(f); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// how each action changes the live records; every applier is idempotent for the same record
const APPLY = {
  'book.adjust': (p,a)=>approveAdjustment(tank(a.term,p.tank),p,a),
  'case.update': ({ id, owner, note, due, status }, a) => {
    const e=EXCEPTIONS.find(x=>x.id===id && x.term===a.term);
    if(e){ e.owner=owner; e.nextCheck=due; e.lastNote=note;
      if(status==='Acknowledged' && e.status==='Open'){e.status=status;e.ack={by:a.who,at:a.at};}
    }
  },
  'short.decide': ({ id, note, outcome }, a) => {
    const tr=TRANSFERS.find(t=>t.id===id&&t.term===a.term);
    if(!tr?.shortQty || tr.shortResolved || !note?.trim() || !['Rebooked','Short close'].includes(outcome)) throw Error('Invalid disposition');
    tr.shortResolved={outcome,note,at:a.at,by:a.who};
    const e=EXCEPTIONS.find(x=>x.id==='BAL-'+id);
    if(e){e.status='Resolved';e.res={by:a.who,at:a.at,note:outcome+' · '+note};}
  },
  'close.sign': () => {},
  'contract.set': p => { if (!validateTerms(p)) throw Error('Invalid tariff'); },
  'order.accept': acceptDelivery,
  'handover.sign': () => {},
  'sample.decide': ({ sample, decision }, a) => { const smp = SAMPLES.find(x => x.id === sample); if (!smp) return;
    smp.decision = decision; smp.by = { who: a.who, at: a.at };
    const t = term(smp.term), k = t && t.tanks.find(x => x.batch === smp.batch); if (k) k.q = decision === 'Released' ? 'Released' : 'On hold';
    const b = BLENDS.find(x => x.id === smp.batch); if (b) b.state = decision === 'Released' ? 'Released' : 'On hold'; },
  'blend.release': ({ id }, a) => { const b = BLENDS.find(x => x.id === id); if (!b) return; b.state = 'Released';
    const k = tank(b.term, b.dst); if (k && k.batch === b.id) k.q = 'Released';
    const smp = SAMPLES.find(x => x.batch === b.id); if (smp) { smp.decision = 'Released'; smp.by = { who: a.who, at: a.at }; } },
  'blend.create': ({ blend }) => { if (!BLENDS.some(x => x.id === blend.id)) BLENDS.push(JSON.parse(JSON.stringify(blend))); },
  'blend.patch': ({ id, patch }) => { const b = BLENDS.find(x => x.id === id); if (b) Object.assign(b, JSON.parse(JSON.stringify(patch))); },
  'transfer.note': ({ id, text }, a) => { const tr = TRANSFERS.find(x => x.id === id); if (!tr) return; tr.notes = tr.notes || []; if (!tr.notes.some(n => n.aid === a.id)) tr.notes.push({ aid: a.id, text, who: a.who, at: a.at }); },
  'term.set': ({ term: id, field, value }) => { const t = term(id); if (t && ['tz'].includes(field)) t[field] = value; },
  'tank.set': ({ term: id, tank: kid, patch }) => { const k = tank(id, kid); if (!k) return; const ok = ['code', 'kind', 'nominal', 'moc', 'hla', 'roof', 'material']; Object.keys(patch).forEach(f => { if (ok.includes(f)) k[f] = patch[f]; }); },
  'ex.ack': ({ id }, a) => { const e = EXCEPTIONS.find(x => x.id === id); if (e && !e.ack) { e.ack = { by: a.who, at: a.at }; if (e.status === 'Open') e.status = 'Acknowledged'; } },
  'ex.resolve': ({ id, note }, a) => { if(id.startsWith('BAL-')) throw Error('A cargo disposition is required'); const e = EXCEPTIONS.find(x => x.id === id); if (e) { e.res = { by: a.who, at: a.at, note: note || 'Resolved by operator.' }; e.status = 'Resolved'; } },
};
export const ACTION_TYPES = Object.keys(APPLY);
function apply(a) {
  const f=Object.hasOwn(APPLY,a.type)&&APPLY[a.type]; if(!f)return false;
  try {
    const p=a.payload||{};
    if(a.type==='blend.release'||(a.type==='sample.decide'&&p.decision==='Released')){
      const x=SAMPLES.find(z=>a.type==='blend.release'?z.batch===p.id:z.id===p.sample);
      if(releaseBlockers(x,BLENDS.find(b=>b.id===x?.batch),TRANSFERS).length)return false;
    }
    f(p,a);
    if(['book.adjust','case.update','close.sign','short.decide','contract.set','order.accept','handover.sign'].includes(a.type)) a.localOnly=!archive(a);
    return true;
  } catch {return false;}
}
// a person does something: apply it, add it to the journal and tell the sync layer and the screens
export function act(type, payload, who, o = {}) {
  if (!APPLY[type]) throw new Error('Unknown action ' + type);
  const a = { id: uid(), run: ANCHOR, type, payload, who: who || 'Unknown', at: NOW, ts: Date.now(), term: o.term || payload.term || null, label: o.label || describeAction({ type, payload }) };
  if(!apply(a)) return null; JOURNAL.push(a); subs.forEach(f => { try { f(a, 'local'); } catch (e) {} }); return a;
}
// an action that arrived from another tab or device (or the stored journal on load); ignored if already applied or from another run
export function receive(a, source = 'remote') {
  if (!a || a.run !== ANCHOR || JOURNAL.some(x => x.id === a.id) || !APPLY[a.type]) return false;
  if(!apply(a)) return false; JOURNAL.push(a); JOURNAL.sort((x, y) => x.ts - y.ts); subs.forEach(f => { try { f(a, source); } catch (e) {} }); return true;
}
export const runId = () => ANCHOR;
// one line for the activity log
export function describeAction(a) {
  const p = a.payload || {};
  switch (a.type) {
    case 'book.adjust': return 'Book correction · '+p.tank+' · '+p.kl+' kL · '+p.reference;
    case 'case.update': return p.status+' · '+p.id+' · '+p.owner;
    case 'short.decide': return p.outcome+' · '+p.id;
    case 'close.sign': return 'Signed '+p.snapshot.period+' · '+p.term;
    case 'contract.set': return 'New handling terms · '+p.term;
    case 'order.accept': return 'Receipt · '+p.id+' · '+p.accepted+' kL';
    case 'handover.sign': return 'Shift handover · '+p.term;
    case 'sample.decide': { const s = SAMPLES.find(x => x.id === p.sample); return `${p.decision === 'Released' ? 'Released' : 'Put on hold'} ${s ? s.batch : p.sample}`; }
    case 'blend.release': return `Released blend ${p.id}`;
    case 'blend.create': return `Planned blend ${p.blend && p.blend.id} · ${p.blend ? prod(p.blend.code).label : ''}`;
    case 'blend.patch': return p.patch && p.patch.state ? `Blend ${p.id} ${String(p.patch.state).toLowerCase()}` : `Updated blend ${p.id}`;
    case 'transfer.note': return `Note on ${p.id}: ${p.text}`;
    case 'term.set': { const t = term(p.term); return `${t ? t.name : p.term} ${p.field === 'tz' ? 'time zone' : p.field} set to ${p.value}`; }
    case 'tank.set': return `${p.term} ${p.tank}: ${Object.entries(p.patch || {}).map(([k, v]) => `${k} ${v}`).join(', ')}`;
    case 'ex.ack': return `Acknowledged ${p.id}`;
    case 'ex.resolve': return `Resolved ${p.id}`;
    default: return a.type;
  }
}
