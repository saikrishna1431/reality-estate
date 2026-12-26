// Finds and reads the lettering on a picture of a plan, on the device.  The small network was trained for this project (train/) on generated plan lettering.
import { LEXICON, parseSize } from './names.js';
import { runs, dilate } from './reader.js';
let NET = null, WA = null; // WA: the inner loops in WebAssembly (tools/axpy.wat) where the browser has it; plain script otherwise, same result
const WASM = 'AGFzbQEAAAABEgFgDn9/f39/f39/f39/f39/AAMCAQAFAwEAAQcMAgFtAgAEY29udgAACpEDAY4DAwx/AX0BewJAA0AgDiAGTg0BQQAhDwJAA0AgDyADTg0BQQAhEAJAA0AgECAHTg0BQQAhEQJAA0AgESAITg0BIAEqAgAhGiABQQRqIQEgGkMAAAAAXARAIBr9EyEbIBEgC2wgCmshFEEAIBRrQQAgFEEASBshFSAFIBRrIRYgFiANSgRAIA0hFgtBACESAkADQCASIAxODQEgEiAQaiAJayETIBMgBEkEQCAAIA8gBGwgE2ogBWwgFGogFWpBAnRqIRcgAiAOIAxsIBJqIA1sIBVqQQJ0aiEYIBYgFWshGQJAA0AgGUEESA0BIBggGP0ABAAgGyAX/QAEAP3mAf3kAf0LBAAgF0EQaiEXIBhBEGohGCAZQQRrIRkMAAsLAkADQCAZQQBMDQEgGCAYKgIAIBogFyoCAJSSOAIAIBdBBGohFyAYQQRqIRggGUEBayEZDAALCwsgEkEBaiESDAALCwsgEUEBaiERDAALCyAQQQFqIRAMAAsLIA9BAWohDwwACwsgDkEBaiEODAALCws=';
try { WA = new WebAssembly.Instance(new WebAssembly.Module(typeof atob === 'function' ? Uint8Array.from(atob(WASM), c => c.charCodeAt(0)) : Buffer.from(WASM, 'base64'))).exports; } catch { WA = null; }
export function loadNet(j) { // weights: one signed byte each with a scale per output channel
  const bin = typeof atob === 'function' ? Uint8Array.from(atob(j.data), c => c.charCodeAt(0)) : new Uint8Array(Buffer.from(j.data, 'base64')), f = new Float32Array(bin.buffer.slice(j.w8), 0), i8 = new Int8Array(bin.buffer, 0, j.w8);
  NET = { ch: j.ch, layers: j.layers.map(l => { if (!l.n) return l; const w = new Float32Array(l.n), per = l.n / l.o; for (let o = 0; o < l.o; o++) for (let k = 0; k < per; k++) w[o * per + k] = i8[l.at + o * per + k] * f[l.sc + o]; return { ...l, w, b: f.subarray(l.sc + l.o, l.sc + 2 * l.o) }; }) }; if (WA) { let at = 16; for (const l of NET.layers) if (l.n) { l.p = at; at += l.w.length * 4; } NET.end = at; WA.m.grow(Math.ceil(at / 65536) + 40); const F = new Float32Array(WA.m.buffer); for (const l of NET.layers) if (l.n) F.set(l.w, l.p >> 2); } return NET;
}
function conv(x, C, H, W, l) { // plain convolution, unrolled over the kernel; l.kh x l.kw, padding ph, pw, dilation d (across)
  const oh = H + 2 * l.ph - l.kh + 1, ow = W + 2 * l.pw - (l.kw - 1) * l.d, y = new Float32Array(l.o * oh * ow); let q = 0;
  if (WA) { const nx = x.length * 4, ny = y.length * 4, need = NET.end + nx + ny; if (WA.m.buffer.byteLength < need) { WA.m.grow(Math.ceil((need - WA.m.buffer.byteLength) / 65536) + 8); } if (!l.p) throw new Error('weights'); const F = new Float32Array(WA.m.buffer), a = NET.end >> 2, b = a + x.length; F.set(x, a); for (let o = 0; o < l.o; o++) F.fill(l.b[o], b + o * oh * ow, b + (o + 1) * oh * ow); WA.conv(NET.end, l.p, NET.end + nx, C, H, W, l.o, l.kh, l.kw, l.ph, l.pw, l.d, oh, ow); y.set(F.subarray(b, b + y.length)); return [y, l.o, oh, ow]; }
  for (let o = 0; o < l.o; o++) { const base = o * oh * ow; y.fill(l.b[o], base, base + oh * ow);
    for (let c = 0; c < C; c++) for (let a = 0; a < l.kh; a++) for (let b = 0; b < l.kw; b++) { const w = l.w[q++]; if (w === 0) continue; const sx = b * l.d - l.pw, x0 = Math.max(0, -sx), x1 = Math.min(ow, W - sx);
      for (let r = 0; r < oh; r++) { const sr = r + a - l.ph; if (sr < 0 || sr >= H) continue; let i = (c * H + sr) * W + sx + x0, j = base + r * ow + x0; for (let e = base + r * ow + x1; j < e;) y[j++] += w * x[i++]; } } }
  return [y, l.o, oh, ow];
}
export function recognise(img, W) { // img: 32 rows of ink 0..1 -> log probabilities [T][classes]
  let x = img, C = 1, H = 32;
  for (const l of NET.layers) {
    if (l.k === 'conv') { [x, C, H, W] = conv(x, C, H, W, l); if (l.relu) for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0; }
    else if (l.k === 'pool') { const h = H / l.h | 0, w = W / l.w | 0, y = new Float32Array(C * h * w); for (let c = 0; c < C; c++) for (let r = 0; r < h; r++) for (let q = 0; q < w; q++) { let m = -1e9; for (let a = 0; a < l.h; a++) for (let b = 0; b < l.w; b++) { const v = x[(c * H + r * l.h + a) * W + q * l.w + b]; if (v > m) m = v; } y[(c * h + r) * w + q] = m; } x = y; H = h; W = w; }
    else if (l.k === 'res') { const [y] = conv(x, C, 1, W, l); for (let i = 0; i < x.length; i++) x[i] += y[i] > 0 ? y[i] : 0; }
  }
  const out = []; for (let t = 0; t < W; t++) { const r = new Float32Array(C); let m = -1e9, s = 0; for (let c = 0; c < C; c++) { r[c] = x[c * W + t]; if (r[c] > m) m = r[c]; } for (let c = 0; c < C; c++) s += Math.exp(r[c] - m); const z = m + Math.log(s); for (let c = 0; c < C; c++) r[c] -= z; out.push(r); } return out;
}
export function greedy(lp) { let s = '', l = 0, c = 0, n = 0; for (const r of lp) { let k = 0; for (let i = 1; i < r.length; i++) if (r[i] > r[k]) k = i; if (k && k !== l) s += NET.ch[k - 1]; c += r[k]; n++; l = k; } return { text: s.trim(), score: c / Math.max(1, s.length), raw: c }; }
const LSE = (a, b) => a === -Infinity ? b : b === -Infinity ? a : a > b ? a + Math.log1p(Math.exp(b - a)) : b + Math.log1p(Math.exp(a - b));
export function wordScore(lp, word) { // probability of exactly this word on this strip
  const ix = [...word].map(c => NET.ch.indexOf(c) + 1), S = ix.length * 2 + 1; let p = new Float64Array(S).fill(-Infinity); p[0] = lp[0][0]; p[1] = lp[0][ix[0]];
  for (let t = 1; t < lp.length; t++) { const q = new Float64Array(S).fill(-Infinity), r = lp[t]; for (let s = Math.max(0, S - 2 * (lp.length - t) - 1); s < Math.min(S, 2 * t + 2); s++) { let v = p[s]; if (s) v = LSE(v, p[s - 1]); const k = s & 1 ? ix[s >> 1] : 0; if (s > 1 && k && k !== ix[(s >> 1) - 1]) v = LSE(v, p[s - 2]); q[s] = v + r[k]; } p = q; } return LSE(p[S - 1], p[S - 2]);
}
export function beam(lp, width = 14) { // likely readings, best first
  let B = new Map([['', [0, -Infinity]]]);
  for (const r of lp) { const N = new Map(), put = (s, i, v) => { let e = N.get(s); if (!e) N.set(s, e = [-Infinity, -Infinity]); e[i] = LSE(e[i], v); }, ks = []; for (let k = 1; k < r.length; k++) if (r[k] > -6) ks.push(k);
    for (const [s, [pb, pn]] of B) { const p = LSE(pb, pn); put(s, 0, p + r[0]); const last = s ? NET.ch.indexOf(s[s.length - 1]) + 1 : 0; if (last) put(s, 1, pn + r[last]); for (const k of ks) put(s + NET.ch[k - 1], 1, (k === last ? pb : p) + r[k]); }
    B = new Map([...N].sort((a, b) => LSE(...b[1]) - LSE(...a[1])).slice(0, width)); }
  return [...B].map(([s, p]) => ({ text: s.trim(), lp: LSE(...p) }));
}

export function findLines(g, ink, w, h, t, wallRects) { // boxes that may hold a line of lettering
  const size = Math.max(w, h), m = Uint8Array.from(ink); for (const [x0, y0, x1, y1] of wallRects) for (let y = Math.max(0, y0 - 2 | 0); y < Math.min(h, y1 + 2); y++) m.fill(0, y * w + Math.max(0, x0 - 2 | 0), y * w + Math.min(w, x1 + 2 | 0));
  const R = runs(m, w, h), L = size * .03; for (let i = 0; i < w * h; i++) if (R.H[i] > L * 1.4 || R.V[i] > L) m[i] = 0; // rules, furniture outlines
  const seen = new Uint8Array(w * h), C = [], lo = Math.max(6, size * .0055), hi = size * .034;
  for (let i = 0; i < w * h; i++) { if (!m[i] || seen[i]) continue; const st = [i]; seen[i] = 1; let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0; while (st.length) { const j = st.pop(), x = j % w, y = j / w | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = j + a * w + b; if (q >= 0 && q < w * h && m[q] && !seen[q]) seen[q] = 1, st.push(q); } } C.push({ x0, y0, x1: x1 + 1, y1: y1 + 1, n }); }
  const big = C.filter(c => c.y1 - c.y0 >= lo && c.y1 - c.y0 <= hi && c.x1 - c.x0 < (c.y1 - c.y0) * 13 && c.n > 8), lines = [];
  // chain letters of like height standing on one line
  big.sort((a, b) => a.x0 - b.x0); const used = new Set();
  for (const s of big) { if (used.has(s)) continue; const ln = [s]; let e = s; for (const c of big) { if (used.has(c) || c === s || c.x0 < e.x0) continue; const H = Math.max(e.y1 - e.y0, s.y1 - s.y0), gap = c.x0 - Math.max(...ln.map(q => q.x1)); if (gap > H * 1.7) break; const ch = c.y1 - c.y0; if (gap > -H * .6 && Math.abs(c.y1 - e.y1) < H * .45 && Math.abs(c.y0 - e.y0) < H * .6 && ch > H * .55 && ch < H * 1.7) { ln.push(c); e = c; } }
    const x0 = Math.min(...ln.map(q => q.x0)), x1 = Math.max(...ln.map(q => q.x1)), hs = ln.map(q => q.y1 - q.y0).sort((a, b) => a - b), H = hs[hs.length >> 1]; if (x1 - x0 < H * 1.2) continue; for (const q of ln) used.add(q);
    const mid = ln.map(q => (q.y0 + q.y1) / 2).sort((a, b) => a - b)[ln.length >> 1]; lines.push({ x0, x1, y0: mid - H / 2, y1: mid + H / 2, H, n: ln.length }); }
  return lines;
}
const sampleStrip = (g, w, h, x0, x1, cy, H, k = 17.5) => { const s = H / k, W = Math.min(420, Math.max(16, Math.ceil((x1 - x0) / s / 8) * 8)), o = new Float32Array(32 * W), v = [], n = Math.max(1, Math.round(s)); for (let r = 0; r < 32; r++) for (let c = 0; c < W; c++) { let a = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = Math.min(w - 1.01, Math.max(0, x0 + (c + (i + .5) / n) * s - .5)), y = Math.min(h - 1.01, Math.max(0, cy + (r - 16 + (j + .5) / n) * s - .5)), X = x | 0, Y = y | 0, p = x - X, q = y - Y, I = Y * w + X; a += (g[I] * (1 - p) + g[I + 1] * p) * (1 - q) + (g[I + w] * (1 - p) + g[I + w + 1] * p) * q; } o[r * W + c] = a / n / n; }
  const S = Float32Array.from(o).sort(), lo = S[S.length * .02 | 0], hi = S[S.length * .85 | 0], d = Math.max(hi - lo, 24); for (let i = 0; i < o.length; i++) o[i] = Math.max(-.3, Math.min(1.2, (hi - o[i]) / d)); return [o, W]; };

export function readText(g, ink, w, h, t, wallRects, tick) { // -> [{kind:'name'|'size', ...box, conf}]
  const lines = findLines(g, ink, w, h, t, wallRects), out = []; let k = 0;
  for (const l of lines) { tick && tick(k++ / lines.length); let best = null;
    for (const [dy, f] of [[0, 1], [0, 1.12], [-.1, 1.05], [.1, 1.05], [0, .88]]) { const [img, W] = sampleStrip(g, w, h, l.x0 - l.H * 1.1, l.x1 + l.H * 1.1, (l.y0 + l.y1) / 2 + dy * l.H, l.H * f), lp = recognise(img, W), G = greedy(lp); const an = G.text.replace(/[^A-Z0-9]/g, '').length; if (dy === 0 && f === 1 && (an < 2 || G.score < -.9 - an * .08 && an < 6)) break; if (an < 2) continue; const r = classify(lp, G); if (r && (!best || r.conf > best.conf)) best = { ...r, raw: G.text }; if (best?.conf > .93) break; }
    if (best) out.push({ ...best, x0: l.x0, y0: l.y0, x1: l.x1, y1: l.y1 }); }
  return out;
}
function classify(lp, G) {
  const digits = (G.text.match(/\d/g) || []).length, letters = (G.text.match(/[A-WYZ]/g) || []).length; let r = null;
  if (digits >= 2) { const c = beam(lp).map(b => ({ ...b, size: parseSize(b.text) })), ok = c.filter(b => b.size); if (ok.length) { const z = ok[0].lp - c[0].lp, uniq = []; for (const o of ok) if (!uniq.some(u => Math.abs(u.size.a - o.size.a) < .01 && Math.abs(u.size.b - o.size.b) < .01)) uniq.push(o); const p = Math.exp(uniq[0].lp); r = { kind: 'size', text: ok[0].size.text, size: ok[0].size, alts: uniq.slice(1, 6).map(o => ({ ...o.size, d: o.lp - uniq[0].lp })), conf: Math.max(.3, Math.min(.98, p * 1.1 + .25)) * (z < -3 ? .7 : 1) }; } }
  if (letters >= 2 && (!r || letters > digits)) { const per = G.raw, best = []; for (const n of LEXICON) { if (n.length > lp.length || Math.abs(n.length - G.text.length) > 5) continue; best.push([wordScore(lp, n), n]); } best.sort((a, b) => b[0] - a[0]); if (best.length) { const d = (best[0][0] - per) / best[0][1].length, conf = Math.min(.98, Math.exp(d * .55)) * (far(G.text, best[0][1]) > (best[0][1].length < 8 ? .3 : .45) ? .5 : 1); if (conf > .42) return { kind: 'name', text: best[0][1], conf }; } }
  return r;
}
const far = (a, b) => { a = a.replace(/[^A-Z0-9]/g, ''); b = b.replace(/[^A-Z0-9]/g, ''); let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length] / Math.max(1, b.length); }; // share of letters that differ
