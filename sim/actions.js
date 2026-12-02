// Operator actions as a journal: every change a person makes (releasing or holding a batch, planning a blend, logging a
// transfer note, editing configuration) is a small, serialisable record applied through act(). The journal is what sync.js
// stores, shares between tabs and devices, and replays on load, and what the activity log (audit trail) shows.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { ANCHOR, NOW } from './clock.js?v=1';
import { prod, tank, term } from './catalog.js?v=1';
import { TRANSFERS } from './state.js?v=1';
import { BLENDS, EXCEPTIONS, SAMPLES } from './records.js?v=1';

export const JOURNAL = [];
const subs = new Set();
export const onAction = f => { subs.add(f); return () => subs.delete(f); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// how each action changes the live records; every applier is idempotent for the same record
const APPLY = {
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
  'ex.resolve': ({ id, note }, a) => { const e = EXCEPTIONS.find(x => x.id === id); if (e) { e.res = { by: a.who, at: a.at, note: note || 'Resolved by operator.' }; e.status = 'Resolved'; } },
};
export const ACTION_TYPES = Object.keys(APPLY);
function apply(a) { const f = APPLY[a.type]; if (!f) return false; try { f(a.payload || {}, a); return true; } catch (e) { return false; } }
// a person does something: apply it, add it to the journal and tell the sync layer and the screens
export function act(type, payload, who, o = {}) {
  if (!APPLY[type]) throw new Error('Unknown action ' + type);
  const a = { id: uid(), run: ANCHOR, type, payload, who: who || 'Unknown', at: NOW, ts: Date.now(), term: o.term || payload.term || null, label: o.label || describeAction({ type, payload }) };
  apply(a); JOURNAL.push(a); subs.forEach(f => { try { f(a, 'local'); } catch (e) {} }); return a;
}
// an action that arrived from another tab or device (or the stored journal on load); ignored if already applied or from another run
export function receive(a, source = 'remote') {
  if (!a || a.run !== ANCHOR || JOURNAL.some(x => x.id === a.id) || !APPLY[a.type]) return false;
  apply(a); JOURNAL.push(a); JOURNAL.sort((x, y) => x.ts - y.ts); subs.forEach(f => { try { f(a, source); } catch (e) {} }); return true;
}
export const runId = () => ANCHOR;
// one line for the activity log
export function describeAction(a) {
  const p = a.payload || {};
  switch (a.type) {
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
