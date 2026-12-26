// The page a customer sees. The studio shows the same one before anything is approved.
import { el, esc, icon } from './ui.js';
export function drawPage(root, c, { photo, walk }) {
  const facts = [c.kind, c.beds, c.area, c.place].filter(Boolean), tel = String(c.phone || '').replace(/[^\d+]/g, ''), pics = c.photos || [], E = c.estimates || [];
  const p = el(`<article class="page"><div class="cover${pics.length ? '' : ' none'}"></div><div class="pbody">
    <div class="phead"><div><h1>${esc(c.name)}</h1><p class="facts">${facts.map(f => `<span>${esc(f)}</span>`).join('')}</p></div>${c.price ? `<p class="price">${esc(c.price)}</p>` : ''}</div>
    <div class="acts"></div>${c.about ? `<p class="about">${esc(c.about)}</p>` : ''}<div class="strip"></div>
    ${c.plan ? `<section class="honest"><h2>About the 3D home</h2><ul>${E.map(e => `<li>${esc(e)}</li>`).join('')}<li>Furniture, finishes, lighting and the view outside are illustrative.</li></ul></section>` : ''}
    ${c.company ? `<p class="by">${esc(c.company)}</p>` : ''}</div></article>`);
  const A = p.querySelector('.acts'); if (c.plan) A.append(el(`<button class="pri big">${icon('walk')}Walk inside in 3D</button>`, walk));
  if (c.link) A.append(el(`<a class="${c.plan ? 'sec' : 'pri'} big" href="${esc(/^https:\/\//.test(c.link) ? c.link : '#')}" target="_blank" rel="noopener noreferrer">${icon(c.plan ? 'out' : 'walk')}${c.plan ? 'See the full project' : 'Walk around in 3D'}</a>`));
  if (tel.length > 6) A.append(el(`<a class="sec big" href="tel:${esc(tel)}">${icon('phone')}Call about this home</a>`));
  const cov = p.querySelector('.cover'), st = p.querySelector('.strip'); let cur = 0; const urls = [];
  const show = i => { cur = i; cov.replaceChildren(el(`<img alt="${esc(c.name)}, picture ${i + 1} of ${pics.length}" src="${esc(urls[i])}">`)); st.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-current', k === i)); };
  pics.forEach((n, i) => { const b = pics.length > 1 ? st.appendChild(el(`<button aria-label="Picture ${i + 1}"></button>`, () => urls[i] && show(i))) : null; Promise.resolve(photo(n)).then(u => { if (!u) throw 0; urls[i] = u; b?.append(el(`<img alt="" src="${esc(u)}">`)); if (i === 0) show(0); }).catch(() => b?.remove()); });
  root.replaceChildren(p);
}
// Opens the 3D home over the page.
export function openWalk(c) {
  const f = el('<iframe class="over" title="3D home" allow="fullscreen; clipboard-write" src="plan/index.html"></iframe>'), close = () => { f.remove(); delete window.planHost; document.body.classList.remove('locked'); removeEventListener('popstate', close); };
  window.planHost = { mode: 'view', home: { id: 'v', name: c.name, plan: c.plan, ok: [], pic: null }, close() { history.back(); } };
  history.pushState({ walk: 1 }, ''); addEventListener('popstate', close); document.body.classList.add('locked'); document.body.append(f);
}
