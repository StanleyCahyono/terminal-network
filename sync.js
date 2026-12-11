// Sharing operator actions. Every action (sim/actions.js) is kept for the current 12-hour run and shared:
// - between tabs and windows of this browser at once (BroadcastChannel, with storage events as a fallback);
// - across reloads (localStorage, one journal per run; signed records and pending deliveries are retained);
// - between devices when a hosted table is configured in sync-config.js (Supabase REST, see README "Shared actions").
//   Local actions are sent at once (queued while offline) and other devices' actions are fetched every few seconds.
// The status (mode, connected, pending) is shown in the console's user menu and the app's settings.
const CHAN = 'tnops-actions', POLL = 5000;
let D = null, run = null, chan = null, cfg = null, timer = null, last = 0, started = false;
const st = { mode: 'device', connected: false, pending: [], error: null, lastSync: null, count: 0 };
const subs = new Set();
const key = r => 'tnops:journal:' + r;
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const notify = () => { st.count = D ? D.JOURNAL.length : 0; subs.forEach(f => { try { f(status()); } catch (e) {} }); };
export const onSync = f => { subs.add(f); return () => subs.delete(f); };
export const status = () => ({ mode: st.mode, connected: st.connected, pending: st.pending.length, error: st.error, lastSync: st.lastSync, count: st.count });
export function describeStatus() {
  const s = status();
  if (s.mode === 'shared') return s.connected ? `Shared across devices · ${s.count} action${s.count === 1 ? '' : 's'} this run` : `Shared across devices · offline${s.pending ? `, ${s.pending} waiting to send` : ''}`;
  return `This browser only · ${s.count} action${s.count === 1 ? '' : 's'} this run`;
}

async function loadConfig() {
  try { const m = await import(new URL('./sync-config.js', import.meta.url).href + '?t=' + Math.floor(Date.now() / 60000)); return m.SYNC && m.SYNC.url && m.SYNC.key ? m.SYNC : null; } catch (e) { return null; }
}
const headers = () => ({ apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json' });
const table = () => `${cfg.url.replace(/\/$/, '')}/rest/v1/${cfg.table || 'actions'}`;
const row = a => ({ id: a.id, run: a.run, type: a.type, payload: a.payload, who: a.who, at: a.at, ts: a.ts, term: a.term, label: a.label });
async function push() {
  if (!cfg || !st.pending.length) return;
  const batch = st.pending.slice(0, 50);
  try {
    const r = await fetch(table(), { method: 'POST', headers: { ...headers(), Prefer: 'return=minimal,resolution=ignore-duplicates' }, body: JSON.stringify(batch.map(row)) });
    if (!r.ok && r.status !== 409) throw new Error('HTTP ' + r.status);
    st.pending.splice(0, batch.length); st.connected = true; st.error = null; st.lastSync = Date.now();
  } catch (e) { st.connected = false; st.error = String(e.message || e); }
  write(key(run) + ':pending', st.pending); notify();
}
async function pull() {
  if (!cfg) return;
  try {
    const r = await fetch(`${table()}?run=eq.${encodeURIComponent(run)}&ts=gt.${last}&order=ts.asc&limit=500`, { headers: headers() });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const rows = await r.json();
    rows.forEach(a => { last = Math.max(last, a.ts || 0); D.receiveAction(a, 'remote'); });
    st.connected = true; st.error = null; st.lastSync = Date.now();
  } catch (e) { st.connected = false; st.error = String(e.message || e); }
  notify();
}
// start once per page, after the data module has loaded
export async function startSync(Dm) {
  if (started) return status(); started = true; D = Dm; run = D.runId();
  // Keep a bounded replay cache. Signed, versioned records have their own archive.
  try { Object.keys(localStorage).filter(k=>/^tnops:journal:\d+$/.test(k) && Number(k.split(':')[2])<run-14*86400000 && !read(k+':pending')?.length).forEach(k=>localStorage.removeItem(k)); } catch {}
  (read(key(run)) || []).forEach(a => D.receiveAction(a, 'store'));
  st.pending = read(key(run) + ':pending') || [];
  D.onAction((a, src) => {
    write(key(run), D.JOURNAL);
    if (src === 'local') { if (chan) try { chan.postMessage(a); } catch (e) {} if (cfg) { st.pending.push(a); push(); } }
    notify();
  });
  if (typeof BroadcastChannel !== 'undefined') { chan = new BroadcastChannel(CHAN); chan.onmessage = e => D.receiveAction(e.data, 'tab'); }
  window.addEventListener('storage', e => { if (e.key === key(run) && e.newValue) try { JSON.parse(e.newValue).forEach(a => D.receiveAction(a, 'tab')); } catch (err) {} });
  cfg = await loadConfig();
  if (cfg) { st.mode = 'shared'; last = 0; await pull(); await push(); timer = setInterval(() => { pull(); push(); }, cfg.poll || POLL); window.addEventListener('online', () => { pull(); push(); }); }
  notify();
  return status();
}
