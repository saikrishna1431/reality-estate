// Connects the floor plan tool to the page around it. mode 'edit': a builder correcting a plan. mode 'view': a customer walking.
const host = parent !== window && parent.planHost;
if (!host) location.replace('../index.html');
else {
  await import('./app.js'); const app = window.app, $ = s => document.querySelector(s);
  if (host.mode === 'edit') { app.dl = { save({ filename, data }) { if (data.type === 'image/png') return host.picture(data); const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } }; if (host.home) app.openHome(host.home); }
  else {
    app.dl = null; const close = () => { app.walker?.close(); host.close(); };
    $('#toplan').onclick = $('#mx').onclick = close; $('#toplan').title = 'Close'; $('#toplan').setAttribute('aria-label', 'Close'); $('#toplan span').textContent = 'Close'; $('#mx').textContent = 'Close'; $('#lost')?.remove();
    app.openHome(host.home); await app.enter(); const n = $('#mn'); if (/Go back to the plan/.test(n.textContent)) n.textContent = 'Close this and try again, or open the page on another device.';
  }
}
