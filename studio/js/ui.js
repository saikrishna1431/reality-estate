// Small helpers shared by the studio and the customer page.
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const el = (h, on) => { const t = document.createElement('template'); t.innerHTML = h.trim(); const e = t.content.firstElementChild; if (on) e.addEventListener('click', on); return e; };
const P = { back: 'm14 5-7 7 7 7', plus: 'M12 5v14M5 12h14', x: 'm6 6 12 12M18 6 6 18', check: 'm5 12.5 4.5 4.5L19 7.5', link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1', walk: 'M13 4.5a1.5 1.5 0 1 0 0-.01M9 21l2.5-6L9 12.5l1-5 3 .5 2 3 3 1M13.5 15l2 6M10 7.5 7 9.5 6.5 13', cam: 'M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.5 3.5 0 1 0 .01 0', plan: 'M4 4h16v16H4zM4 12h7m2 0h7M12 4v5m0 6v5', people: 'M9 11a3.5 3.5 0 1 0-.01 0M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5m2 3.5a6.5 6.5 0 0 1 3.5 5.5', home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', phone: 'M5 4h4l1.5 5-2.5 1.5a12 12 0 0 0 5.5 5.5L15 13.5l5 1.5v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z', share: 'M12 15V4m-4 4 4-4 4 4M5 12v8h14v-8', out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', clock: 'M12 3a9 9 0 1 0 .01 0M12 7v5l3.5 2' };
export const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
let T; export const toast = (t, ms = 4500) => { let e = $('#toast'); if (!e) document.body.append(e = el('<div id="toast" role="status"></div>')); e.textContent = t; e.hidden = false; clearTimeout(T); T = setTimeout(() => e.hidden = true, ms); };
export const KINDS = ['Apartment', 'Villa', 'Independent house', 'Tower', 'Gated community', 'Commercial'];
export const when = t => { const d = new Date(t), s = (Date.now() - d) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${s / 60 | 0} min ago` : s < 86400 && d.getDate() === new Date().getDate() ? 'today, ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
export async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Copied. Paste it anywhere to share it.'); } catch { prompt2(t); } }
const prompt2 = t => ask({ title: 'Copy this link', body: `<input class="copybox" readonly value="${esc(t)}" onfocus="this.select()">`, yes: 'Done' });
// A question with buttons. Resolves to the value of the pressed one, or null.
export function ask({ title, body = '', yes = 'OK', no, red, form }) {
  return new Promise(done => {
    const d = el(`<dialog><form method="dialog"><h2>${esc(title)}</h2><div class="dbody">${body}</div><div class="row end">${no ? `<button class="sec" value="no" formnovalidate>${esc(no)}</button>` : ''}<button class="pri${red ? ' red' : ''}" value="yes">${esc(yes)}</button></div></form></dialog>`);
    d.addEventListener('close', () => { const v = d.returnValue === 'yes' ? (form ? Object.fromEntries(new FormData($('form', d))) : true) : d.returnValue === 'no' ? false : null; d.remove(); done(v); });
    d.addEventListener('click', e => { if (e.target === d) d.close(''); }); document.body.append(d); d.showModal();
  });
}
