// Reads a plan off the main thread, so the page stays smooth.  In: grey-ready RGBA pixels, any text the file itself carries, the file's own scale.
import { resize, read, regions } from './reader.js';
import { loadNet, readText } from './text.js';
import { build } from './plan.js';
let net = null;
export async function work(m, say) {
  if (m.do === 'regions') { const g = resize(m.px, m.w, m.h, m.W, m.H); return { regions: regions(g, m.W, m.H) }; }
  const k = 1600 / Math.max(m.w, m.h), W = Math.round(m.w * k), H = Math.round(m.h * k); say({ f: .05, t: 'Finding walls' }); const g = resize(m.px, m.w, m.h, W, H), r = read(g, W, H, m.opt || {}); say({ f: .45, t: 'Reading room names', walls: r.walls, openings: r.openings, rails: r.rails, w: W, h: H });
  let T = (m.texts || []).map(t => ({ ...t, x0: t.x0 * k, x1: t.x1 * k, y0: t.y0 * k, y1: t.y1 * k })); if (T.filter(t => t.kind === 'name').length < 2) { net ??= fetch(m.net).then(r => { if (!r.ok) throw new Error('letters ' + r.status); return r.json(); }).then(loadNet); await net; const O = readText(g, r.ink, W, H, r.t, r.walls.map(s => s.horiz ? [s.a0, s.p0, s.a1, s.p1] : [s.p0, s.a0, s.p1, s.a1]), f => say({ f: .45 + .5 * f, t: 'Reading room names' })); T = T.concat(O.filter(o => !T.some(t => Math.abs(t.x0 + t.x1 - o.x0 - o.x1) < (o.x1 - o.x0) && Math.abs(t.y0 + t.y1 - o.y0 - o.y1) < (o.y1 - o.y0)))); }
  if (!r.walls.length) return { plan: null, k }; const plan = build(r, T, { name: m.name, pxPerM: m.pxPerM ? m.pxPerM / m.w * W : 0, hint: m.hint ? m.hint / m.w * W : 0 }); say({ f: 1, t: 'Done' }); return { plan, k, inverted: r.inverted, texts: T.length };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = async e => { const id = e.data.id; try { self.postMessage({ id, done: await work(e.data, p => self.postMessage({ id, p })) }); } catch (x) { self.postMessage({ id, error: String(x && x.stack || x) }); } };
