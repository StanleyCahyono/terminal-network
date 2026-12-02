// Graphics level for light graphics cards: 'full' or 'light'.
// The person chooses Auto (the default), Full or Light. Auto picks light on a software renderer, an older integrated or
// mobile GPU, or a small machine (4 GB memory or 4 cores or fewer), and falls back to light while the page is running if
// frames stay slow. Light mode drops blur and bloom filters, glows, shadows, environment lighting and antialiasing,
// caps the 3D resolution and frame rate, and keeps every piece of information on screen.
let probe = null, slow = false;
export function detect() {
  if (probe) return probe;
  let light = false, gpu = '';
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl', { failIfMajorPerformanceCaveat: true }) || null;
    if (!gl) light = true;
    else {
      const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic|Mali-[GT]?[0-7]\d|Adreno \(TM\) [3-5]\d\d|PowerVR|Intel.*(HD Graphics|UHD Graphics(?! 7))|GMA/i.test(gpu)) light = true;
      const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    }
  } catch (e) { light = true; }
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
  if (mem <= 4 || cores <= 4) light = true;
  probe = { level: light ? 'light' : 'full', gpu, mem, cores };
  return probe;
}
// the level to use for a stored preference ('auto' | 'full' | 'light')
export const resolve = pref => pref === 'full' || pref === 'light' ? pref : (slow ? 'light' : detect().level);
export const autoReason = () => slow ? 'frames were slow' : detect().level === 'light' ? 'this device has a light graphics card' : 'this device can take full graphics';
// watch frame times for a few seconds after load; sustained slow frames switch Auto to light for the session
export function watch(onSlow) {
  if (slow || typeof requestAnimationFrame !== 'function') return;
  const times = []; let last = performance.now(), n = 0;
  const step = now => { times.push(now - last); last = now; if (++n < 150) requestAnimationFrame(step); else { const s = times.slice(20).sort((a, b) => a - b), med = s[s.length >> 1]; if (med > 30 && !slow) { slow = true; onSlow && onSlow(); } } };
  setTimeout(() => requestAnimationFrame(step), 2500);
}
// the level currently applied to the page (the shell and the app set data-gfx on <html>)
export const current = () => (typeof document !== 'undefined' && document.documentElement.dataset.gfx) || 'full';
// CSS shared by every surface: no backdrop blur in light mode (the most expensive effect on small GPUs)
export const GFX_CSS = '[data-gfx="light"] *,[data-gfx="light"] *::before,[data-gfx="light"] *::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}';
