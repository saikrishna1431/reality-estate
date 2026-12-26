// Connects the floor plan tool to the page around it. mode 'edit': a builder correcting a plan. mode 'view': a customer walking.
const host = parent !== window && parent.planHost;
if (!host) location.replace('../index.html');
else {
  // The page shows before its code has arrived. #opening covers it until the buttons work.
  const cover = document.querySelector('#opening');
  try { await import('./app.js'); } catch (e) { cover.innerHTML = '<span>This could not open. Check your connection.</span><button style="font:inherit;padding:12px 24px;border:0;border-radius:6px;background:#0b57d0;color:#fff">Try again</button>'; cover.querySelector('button').onclick = () => location.reload(); throw e; }
  const app = window.app, $ = s => document.querySelector(s);
  if (host.mode === 'edit') { app.dl = { save({ filename, data }) { if (data.type === 'image/png') return host.picture(data); const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } }; if (host.home) app.openHome(host.home); cover.remove(); }
  else {
    app.dl = null; const close = () => { app.walker?.close(); host.close(); };
    $('#toplan').onclick = $('#mx').onclick = close; $('#toplan').title = 'Close'; $('#toplan').setAttribute('aria-label', 'Close'); $('#toplan span').textContent = 'Close'; $('#mx').textContent = 'Close'; $('#lost')?.remove();
    app.openHome(host.home); const going = app.enter(); cover.remove(); await going; const n = $('#mn'); if (/Go back to the plan/.test(n.textContent)) n.textContent = 'Close this and try again, or open the page on another device.';
  }
}
