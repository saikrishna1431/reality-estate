// The published copy bundles small files into packs, so a phone makes far fewer requests. In web/ the files load one by one and this does nothing.
// A pack is JSON: {path: data URI}, because visitors on a public link are served json and pictures but no binary files.  pipeline/pack.py writes them.
const packed = document.documentElement.dataset.packed === '1', files = new Map(), open = new Map(), urls = new Map();
const bytes = Uint8Array.fromBase64 ? b => Uint8Array.fromBase64(b) : b => { const t = atob(b), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; };
export function pack(id, onBytes) {
  if (!packed) return Promise.resolve(); if (open.has(id)) return open.get(id);
  const p = (async () => {
    const res = await fetch(`pak/${id}.json`); if (!res.ok) throw new Error(`pak/${id} ${res.status}`); const reader = res.body.getReader(), parts = []; for (; ;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); onBytes?.(value.length); }
    const D = JSON.parse(await new Blob(parts).text()); parts.length = 0;
    for (const k in D) { const v = D[k], c = v.indexOf(','); if (!files.has(k)) files.set(k, new Blob([bytes(v.slice(c + 1))], { type: v.slice(5, c - 7) })); D[k] = null; }
  })(); open.set(id, p); p.catch(() => open.delete(id)); return p;
}
export const take = path => { const b = files.get(path); files.delete(path); return b; }; // hands a file over once, so its memory can go
export const forget = id => open.delete(id);
export function url(path) { if (urls.has(path)) return urls.get(path); const b = files.get(path); if (!b) return path; const u = URL.createObjectURL(b); urls.set(path, u); return u; }
export function loaded(path) { const u = urls.get(path); if (u) { URL.revokeObjectURL(u); urls.delete(path); files.delete(path); } }
