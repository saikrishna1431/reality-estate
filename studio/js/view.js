import { URL_, KEY } from './config.js'; import { $, el, esc } from './ui.js'; import { drawPage, openWalk } from './page.js';
const main = $('main'), slug = new URLSearchParams(location.search).get('h') || '';
const word = (h, t, again) => { const e = el(`<section class="empty"><h1>${esc(h)}</h1><p>${esc(t)}</p></section>`); if (again) e.append(el('<button class="pri">Try again</button>', () => location.reload())); main.replaceChildren(e); };
const photo = async n => { const r = await fetch(`${URL_}/storage/v1/object/photos/${n.split('/').map(encodeURIComponent).join('/')}`, { headers: { apikey: KEY } }); if (!r.ok) throw r.status; return URL.createObjectURL(await r.blob()); };
try {
  const r = await fetch(`${URL_}/rest/v1/rpc/public_home`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify({ s: slug }) }); if (!r.ok) throw r.status; const c = await r.json();
  if (!c) word('This home is not open to view', 'The link may be old, or the builder may have closed this page. Ask them for a new link.'); else { document.title = c.name; drawPage(main, c, { photo, walk: () => openWalk(c) }); }
} catch (e) { console.error(e); word('This page could not load', 'Check your internet connection and try again.', true); }
