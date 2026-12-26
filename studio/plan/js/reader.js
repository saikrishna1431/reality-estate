// Reads the geometry of a floor plan picture: walls, openings, outline. Pure code, runs in a worker or in node.
// Everything here is in pixels of the working image; plan.js turns it into metres.
// Nothing is invented: each item carries `conf` (0..1) and `why`, and anything doubtful is shown to the person.

export function resize(src, w, h, W, H) { // RGBA -> grey Float32, bicubic up, area average down
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { const a = src[i * 4 + 3] / 255, l = .299 * src[i * 4] + .587 * src[i * 4 + 1] + .114 * src[i * 4 + 2]; g[i] = l * a + 255 * (1 - a); }
  const pass = (s, sw, sh, dw) => { // resample rows, output transposed
    const o = new Float32Array(dw * sh), r = sw / dw, sup = Math.max(1, r), K = x => { x = Math.abs(x); return x < 1 ? 1.5 * x ** 3 - 2.5 * x * x + 1 : x < 2 ? -.5 * x ** 3 + 2.5 * x * x - 4 * x + 2 : 0; };
    for (let x = 0; x < dw; x++) {
      const c = (x + .5) * r - .5, a = Math.ceil(c - 2 * sup), b = Math.floor(c + 2 * sup), ws = [], ix = []; let t = 0;
      for (let k = a; k <= b; k++) { const q = K((k - c) / sup); if (q) { ws.push(q); ix.push(Math.min(sw - 1, Math.max(0, k))); t += q; } }
      for (let y = 0; y < sh; y++) { let v = 0; for (let j = 0; j < ws.length; j++) v += s[y * sw + ix[j]] * ws[j]; o[x * sh + y] = v / t; }
    } return o;
  };
  return pass(pass(g, w, h, W), h, W, H);
}

const box = (m, w, h, bw, bh, any) => { // dilate (any=1) or erode (any=0) a 0/1 mask with a bw x bh box
  const run = (s, n, cnt, step, line, r0, r1, o) => { for (let l = 0; l < cnt; l++) { const b = l * line; let sum = 0; for (let i = -r0; i < n; i++) { const e = i + r1, d = i - r0 - 1; if (e < n && e >= 0) sum += s[b + e * step]; if (i < 0) continue; if (d >= 0) sum -= s[b + d * step]; const lo = Math.max(0, i - r0), hi = Math.min(n - 1, i + r1); o[b + i * step] = any ? (sum > 0 ? 1 : 0) : (sum === hi - lo + 1 ? 1 : 0); } } };
  const a = new Uint8Array(w * h), b = new Uint8Array(w * h);
  // symmetric for opening: erosion uses [r0,r1], dilation the mirrored box
  const X0 = any ? (bw >> 1) : (bw - 1 >> 1), X1 = any ? (bw - 1 >> 1) : (bw >> 1), Y0 = any ? (bh >> 1) : (bh - 1 >> 1), Y1 = any ? (bh - 1 >> 1) : (bh >> 1);
  run(m, w, h, 1, w, X0, X1, a); run(a, h, w, w, 1, Y0, Y1, b); return b;
};
export const dilate = (m, w, h, a, b = a) => box(m, w, h, a, b, 1), erode = (m, w, h, a, b = a) => box(m, w, h, a, b, 0);
const open = (m, w, h, a, b) => dilate(erode(m, w, h, a, b), w, h, a, b);

export function runs(m, w, h) { // length of the dark run through each pixel, across and down
  const H = new Uint16Array(w * h), V = new Uint16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w;) { if (!m[y * w + x]) { x++; continue; } let e = x; while (e < w && m[y * w + e]) e++; for (let k = x; k < e; k++) H[y * w + k] = e - x; x = e; }
  for (let x = 0; x < w; x++) for (let y = 0; y < h;) { if (!m[y * w + x]) { y++; continue; } let e = y; while (e < h && m[e * w + x]) e++; for (let k = y; k < e; k++) V[k * w + x] = e - y; y = e; }
  return { H, V };
}
const median = a => { if (!a.length) return 0; const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };

export function threshold(g, turned) { // paper and ink levels; a plan drawn light on dark is turned round
  const h = new Float64Array(256); for (const v of g) h[Math.max(0, Math.min(255, v | 0))]++;
  const sm = i => { let s = 0; for (let k = -4; k <= 4; k++) s += h[Math.max(0, Math.min(255, i + k))]; return s; }; let bg = 0, best = -1; for (let i = 0; i < 256; i++) if (sm(i) > best) { best = sm(i); bg = i; }
  if (bg < 110 && !turned) { for (let i = 0; i < g.length; i++) g[i] = 255 - g[i]; return { ...threshold(g, 1), inverted: true }; }
  let c = 0, ink = 0; for (; ink < 255; ink++) { c += h[ink]; if (c > g.length * .01) break; }
  return { bg, ink, t: Math.min(ink + .5 * (bg - ink), bg - 40) };
}

function wallThickness(R, n, size) { // area by thickness of long strokes
  const a = new Float64Array(200), L = size * .035;
  for (let i = 0; i < n; i++) { const p = R.H[i], q = R.V[i], s = Math.min(p, q), l = Math.max(p, q); if (s && s < 200 && l > L && l > 2.2 * s) a[s]++; }
  let line = 1, m = 0; const total = a.reduce((p, q) => p + q, 0); // thin strokes: most length, not most area
  for (let s = 1; s < 30; s++) if (a[s] / s > m) { m = a[s] / s; line = s; }
  if (line > size * .0045) { let q = 0; for (let s = 1; s <= size * .0045; s++) if (a[s] / s > q && a[s] / s > m * .04) { q = a[s] / s; line = s; } if (!q) line = Math.min(line, Math.round(size * .0045)); } // on a drawing with solid walls and few lines, the inner walls are not the pen
  let t = 0, bs = 0; for (let s = Math.max(4, Math.round(line * 1.6)); s < size * .045; s++) { let v = 0; const r = Math.max(1, Math.round(s * .16)); for (let k = -r; k <= r; k++) v += a[s + k] || 0; if (v > bs) { bs = v; t = s; } }
  return { t, line, share: total ? bs / total : 0, len: t ? bs / t : 0 };
}

function strips(m, w, h, t, horiz, minL, thin = .5) { // solid wall pieces running one way: follow each run across the wall from one step along to the next
  const o = horiz ? open(m, w, h, Math.round(t * 1.5), Math.max(2, Math.round(t * thin))) : open(m, w, h, Math.max(2, Math.round(t * thin)), Math.round(t * 1.5));
  const out = [], N = horiz ? w : h, M = horiz ? h : w, at = (a, b) => horiz ? b * w + a : a * w + b, tol = t * .42; let act = []; // a = along, b = across
  const last = v => median(v.slice(-9)), end = (s, a) => { if (a - s.a0 >= minL) { const p = median(s.lo), q = median(s.hi) + 1; if (q - p <= t * 3.2) out.push({ horiz, a0: s.a0, a1: a, p0: p, p1: q }); } };
  for (let a = 0; a <= N; a++) {
    const R = []; if (a < N) for (let b = 0; b < M;) { if (!o[at(a, b)]) { b++; continue; } let e = b; while (e < M && o[at(a, e)]) e++; R.push([b, e - 1]); b = e; }
    const next = []; for (const s of act) { const p = last(s.lo), q = last(s.hi), k = R.findIndex(r => r && Math.abs(r[0] - p) <= tol && Math.abs(r[1] - q) <= tol); if (k < 0) { // a crossing wall or a shadow in the corner makes the run bulge for a moment
        const j = R.findIndex(r => r && r[0] <= p + tol && r[1] >= q - tol); s.b ??= a; if (j < 0 || a - s.b > t * 1.7) { end(s, j < 0 && a - s.b <= t * 1.7 ? a : s.b); continue; } next.push(s); continue; } s.b = undefined; s.lo.push(R[k][0]); s.hi.push(R[k][1]); R[k] = null; next.push(s); }
    R.forEach(r => { if (r) next.push({ a0: a, lo: [r[0]], hi: [r[1]] }); }); act = next;
  }
  return out;
}
const merge = (S, gap, t) => { // join pieces on one line
  S.sort((a, b) => a.a0 - b.a0); for (let ch = true; ch;) { ch = false; for (let i = 0; i < S.length && !ch; i++) for (let j = i + 1; j < S.length; j++) { const a = S[i], b = S[j]; if (a.horiz !== b.horiz || Math.abs(a.p0 - b.p0) > t * .3 || Math.abs(a.p1 - b.p1) > t * .3) continue; const g = Math.max(a.a0, b.a0) - Math.min(a.a1, b.a1); if (g > gap) continue; const la = a.a1 - a.a0, lb = b.a1 - b.a0; S[i] = { horiz: a.horiz, a0: Math.min(a.a0, b.a0), a1: Math.max(a.a1, b.a1), p0: (a.p0 * la + b.p0 * lb) / (la + lb), p1: (a.p1 * la + b.p1 * lb) / (la + lb) }; S.splice(j, 1); ch = true; break; } } return S;
};

function fillHollow(ink, w, h, size) { // walls drawn as two parallel lines: fill between pairs whose spacing repeats
  const hist = new Float64Array(400), found = [], stack = new Set(), maxT = Math.round(size * .035), minT = 4;
  for (const horiz of [true, false]) {
    const N = horiz ? w : h, M = horiz ? h : w, at = (a, b) => horiz ? b * w + a : a * w + b, L = Math.round(size * .022);
    const lines = horiz ? open(ink, w, h, L, 1) : open(ink, w, h, 1, L), gapAt = new Int32Array(w * h), where = new Map(), first = found.length;
    for (let b = 0; b < M; b++) for (let a = 0; a < N; a++) { // white gap after a line, up to the next line
      if (!lines[at(a, b)] || (b + 1 < M && lines[at(a, b + 1)])) continue; let e = b + 1; while (e < M && e - b <= maxT && !ink[at(a, e)]) e++; if (e >= M || e - b > maxT || e - b < minT || !lines[at(a, e)]) continue; gapAt[at(a, b + 1)] = e; found.push(horiz ? 1 : 0, a, b + 1, e);
    }
    // three or more lines at even steps are glazing, stairs or hatching, not a wall
    for (let i = first; i < found.length; i += 4) { const a = found[i + 1], q = found[i + 3], g = q - found[i + 2]; let j = q; while (j < M && j < q + 8 && ink[at(a, j)]) j++; const e = j < M ? gapAt[at(a, j)] : 0; if (e && Math.abs(e - j - g) < Math.max(2, g * .4)) { stack.add(i); const k = where.get(j * N + a); if (k !== undefined) stack.add(k); } where.set(found[i + 2] * N + a, i); }
    for (let i = found.length - 4; i >= first; i -= 4) if (stack.has(i)) { const a = found[i + 1], q = found[i + 3]; for (let j = q; j < q + 8; j++) { const k = where.get(j * N + a); if (k !== undefined) stack.add(k); } }
    for (let i = first; i < found.length; i += 4) if (!stack.has(i)) hist[found[i + 3] - found[i + 2]]++;
  }
  let t = 0, m = 0; const total = hist.reduce((a, b) => a + b, 0); for (let s = minT; s <= maxT; s++) { const v = hist[s - 1] + hist[s] + hist[s + 1]; if (v > m) m = v, t = s; }
  const o = ink.slice(); if (!t) return null;
  // a pair counts only where it keeps the same spacing for a while, which leaves out hatching and furniture
  const keep = [new Uint8Array(w * h), new Uint8Array(w * h)];
  for (let i = 0; i < found.length; i += 4) { const [hz, a, p, q] = [found[i], found[i + 1], found[i + 2], found[i + 3]], g = q - p; if (stack.has(i) || g < t * .45 || g > t * 2.4) continue; for (let b = p; b < q; b++) keep[hz][hz ? b * w + a : a * w + b] = 1; }
  const A = open(keep[1], w, h, Math.round(t * 1.6), 1), B = open(keep[0], w, h, 1, Math.round(t * 1.6)); // most double-line walls are closed at every door and window, so each is an area of its own: take it whole, corners and short pieces too
  const id = new Int32Array(w * h), st = [], C = [], big = size * size * .03; let all = 0, inC = 0; for (let i = 0; i < w * h; i++) if (!ink[i] && (A[i] || B[i])) all++;
  for (let i = 0; i < w * h; i++) {
    if (id[i] || ink[i] || !(A[i] || B[i])) continue; const n = C.length + 1, px = []; let k = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; id[i] = n; st.push(i);
    while (st.length) { const j = st.pop(), x = j % w, y = j / w | 0; px.push(j); if (A[j] || B[j]) k++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const q of [x && j - 1, x < w - 1 && j + 1, y && j - w, y < h - 1 && j + w]) if (q && !ink[q] && !id[q]) id[q] = n, st.push(q); }
    let ok = px.length < big && k > px.length * .5; // sliding panels leave lines inside the area; a wall is empty
    if (ok) { const m = Math.round(t * .5) + 1, W = x1 - x0 + 1 + 2 * m, H = y1 - y0 + 1 + 2 * m, c = new Uint8Array(W * H); for (const j of px) c[(((j / w | 0) - y0 + m) * W) + j % w - x0 + m] = 1; const r = Math.max(5, Math.round(t * .4)) | 1, d = erode(dilate(c, W, H, r, r), W, H, r, r); let e = 0; for (let j = 0; j < c.length; j++) if (d[j] && !c[j]) e++; ok = e < px.length * .045 + r * r; }
    C.push(ok ? px : null); if (ok) inC += k;
  }
  if (inC > all * .5) {
    for (const px of C) if (px) for (const j of px) o[j] = 1;
    // a short piece left between two openings is too small to show a pair of lines: take it if it is a plain rectangle, as thick as a wall and in line with one
    const th = new Set(); for (const px of C) if (px) { const xs = new Map(), ys = new Map(); for (const j of px) xs.set(j % w, (xs.get(j % w) || 0) + 1), ys.set(j / w | 0, (ys.get(j / w | 0) || 0) + 1); th.add(Math.min(xs.size, ys.size)); }
    const near = v => [...th].some(q => Math.abs(q - v) <= 1.5), wall = o.slice(), reach = Math.round(size * .2), lim = t * 1.8, seen = new Uint8Array(w * h);
    for (let i = w; i < w * h; i++) { if (ink[i] || o[i] || seen[i] || !ink[i - w] || !ink[i - 1]) continue; const X = i % w, Y = i / w | 0; let W = 0, H = 0; while (X + W < w && !ink[i + W] && W <= lim) W++; while (Y + H < h && !ink[i + H * w] && H <= lim) H++; if (W > lim || H > lim || Math.min(W, H) < Math.max(3, t * .25)) continue;
      let ok = true; for (let y = 0; y < H && ok; y++) for (let x = 0; x < W; x++) if (ink[i + y * w + x]) { ok = false; break; } for (let x = 0; x < W && ok; x++) ok = Y + H < h && ink[i - w + x] && ink[i + H * w + x]; for (let y = 0; y < H && ok; y++) ok = X + W < w && ink[i + y * w - 1] && ink[i + y * w + W]; if (!ok) continue;
      const hit = (dx, dy) => { for (let k = 1; k < reach; k++) { const x = X + (W >> 1) + dx * k, y = Y + (H >> 1) + dy * k; if (x < 0 || y < 0 || x >= w || y >= h) return false; if (wall[y * w + x] && !ink[y * w + x]) return true; } return false; };
      if (near(H) && (hit(1, 0) || hit(-1, 0)) || near(W) && (hit(0, 1) || hit(0, -1))) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[i + y * w + x] = 1; }
  } else for (let i = 0; i < w * h; i++) if (A[i] || B[i]) o[i] = 1;
  return { mask: o, t, share: m / (total || 1), len: m };
}

export function read(grey, w, h, opt = {}) {
  const g = Float32Array.from(grey), th = threshold(g), n = w * h, size = Math.max(w, h), ink = new Uint8Array(n); for (let i = 0; i < n; i++) ink[i] = g[i] < th.t ? 1 : 0;
  for (let x = 0; x < w; x++) ink[x] = ink[n - 1 - x] = 0; for (let y = 0; y < h; y++) ink[y * w] = ink[y * w + w - 1] = 0;
  let R = runs(ink, w, h), T = wallThickness(R, n, size), solid = ink, hollow = false;
  // enough solid wall on the sheet?  Otherwise look for walls drawn as double lines.
  const both = (m, t, thin) => [...strips(m, w, h, t, true, t * 1.4, thin), ...strips(m, w, h, t, false, t * 1.4, thin)], sumL = S => S.reduce((a, s) => a + s.a1 - s.a0, 0);
  const collect = (m, t) => { // inner walls can be less than half as thick as outer ones: take thin pieces only when there are long runs of them, so furniture edges stay out
    const S = both(m, t), S2 = both(m, t, .4), long = sumL(S2.filter(s => s.p1 - s.p0 < t * .62 && s.a1 - s.a0 > 9 * (s.p1 - s.p0))); return merge(long > sumL(S) * .3 ? S2 : S, t * .6, t); };
  const total = S => S.filter(s => s.a1 - s.a0 > 3 * (s.p1 - s.p0)).reduce((a, s) => a + s.a1 - s.a0, 0);
  let S = T.t ? collect(ink, T.t) : [], len = total(S);
  if (opt.mode !== "solid" && (len < size * 2.6 || T.t < 3.2 * T.line + 1 || opt.mode === "hollow")) { const F = fillHollow(ink, w, h, size); if (F) {  const t2 = F.t + 2 * T.line, S2 = collect(F.mask, t2), l2 = total(S2); if (l2 > (T.t < 3.2 * T.line + 1 ? Math.max(size * 1.4, len * .15) : len * 1.25) || opt.mode === 'hollow') { S = S2; len = l2; solid = F.mask; hollow = true; T = { ...T, t: t2 }; } } }
  const t = T.t || size * .012;
  // walls share one tone; furniture that is thick enough but paler (or a photo that is darker) is not a wall
  const tone = r => { const [x0, y0, x1, y1] = rect(r), v = []; const sx = Math.max(1, (x1 - x0) / 24), sy = Math.max(1, (y1 - y0) / 24); for (let y = y0 + 1; y < y1 - 1; y += sy) for (let x = x0 + 1; x < x1 - 1; x += sx) v.push(g[(y | 0) * w + (x | 0)]); return median(v); };
  if (!hollow) { const ts = []; for (const s of S) { s.tone = tone(s); for (let k = 0; k < (s.a1 - s.a0) / t; k++) ts.push(s.tone); } const m = median(ts), lim = Math.max(22, (th.bg - m) * .22); S = S.filter(s => Math.abs(s.tone - m) < lim); }
  // keep walls that touch the main group: legends, borders, key plans fall away
  S = S.filter(s => s.a1 - s.a0 > 1.3 * (s.p1 - s.p0) || s.p1 - s.p0 > 1.25 * t); S = group(S, t, size);
  // a sheet border is a very long thin line far outside; strips() already needs wall thickness
  sharpen(S, g, w, h, t); if (S.length) T.t = median(S.map(s => s.p1 - s.p0));
  S.forEach(s => { s.conf = Math.min(1, .55 + .05 * (s.a1 - s.a0) / t); });
  S = tidy(S, t); trimEnds(S, t);
  const fine = faint(g, w, h, Math.max(5, Math.round(t * .45)), Math.max(14, (th.bg - th.ink) * .11));
  const ops = openings(S, ink, fine, w, h, t, T.line, solid), rails = outline(S, ops, ink, w, h, t);
  return { w, h, t, line: T.line, hollow, inverted: !!th.inverted, walls: S, openings: ops, rails, ink };
}

function sharpen(S, g, w, h, t) { // put each face where the tone changes fastest: soft shadows and blur otherwise make walls look thick
  for (const s of S) { const lo = Math.max(1, Math.round(s.p0 - t * .5)), hi = Math.min((s.horiz ? h : w) - 2, Math.round(s.p1 + t * .5)), pr = []; for (let p = lo; p <= hi; p++) { const v = []; for (let k = 1; k < 32; k++) { const a = s.a0 + (s.a1 - s.a0) * k / 32 | 0; v.push(s.horiz ? g[p * w + a] : g[a * w + p]); } pr.push(median(v)); }
    const edge = (c, sg) => { let b = 0, at = c, sum = 0, m = 0; for (let p = Math.round(c - t * .34); p <= c + t * .34; p++) { const i = p - lo; if (i < 1 || i >= pr.length - 1) continue; const d = (pr[i + 1] - pr[i - 1]) * sg; if (d > b) b = d, at = p; } for (let p = at - 3; p <= at + 3; p++) { const i = p - lo; if (i < 1 || i >= pr.length - 1) continue; const d = Math.max(0, (pr[i + 1] - pr[i - 1]) * sg); sum += d; m += d * (p + .5); } return b > 8 ? m / sum : c; };
    const a = edge(s.p0, -1), b = edge(s.p1, 1); if (b - a > t * .3) s.p0 = a, s.p1 = b; }
}
const rect = s => s.horiz ? [s.a0, s.p0, s.a1, s.p1] : [s.p0, s.a0, s.p1, s.a1];
function group(S, t, size) {
  const id = S.map((_, i) => i), f = i => id[i] === i ? i : (id[i] = f(id[i])), reach = Math.max(t * 14, size * .11);
  const near = (a, b) => { const p = rect(a), q = rect(b), dx = Math.max(p[0] - q[2], q[0] - p[2], 0), dy = Math.max(p[1] - q[3], q[1] - p[3], 0); return dx < t * .7 && dy < t * .7 || (a.horiz === b.horiz && Math.abs(a.p0 + a.p1 - b.p0 - b.p1) < t && Math.min(dx, dy) < t && Math.max(dx, dy) < reach) || (Math.min(dx, dy) === 0 && Math.max(dx, dy) < reach * .55); };
  for (let i = 0; i < S.length; i++) for (let j = 0; j < i; j++) if (near(S[i], S[j])) id[f(i)] = f(j);
  const sum = {}; S.forEach((s, i) => sum[f(i)] = (sum[f(i)] || 0) + s.a1 - s.a0); const top = Object.keys(sum).sort((a, b) => sum[b] - sum[a])[0]; return S.filter((s, i) => f(i) == top);
}
function trimEnds(S, t) { // an end that stops inside or just short of a crossing wall is drawn to its middle
  for (const s of S) for (const e of ['a0', 'a1']) { let best = null; for (const o of S) { if (o.horiz === s.horiz) continue; const c = (s.p0 + s.p1) / 2; if (c < o.a0 - t * .6 || c > o.a1 + t * .6) continue; const d = s[e] < o.p0 ? o.p0 - s[e] : s[e] > o.p1 ? s[e] - o.p1 : 0; if (d <= t * .7 && (!best || d < best.d)) best = { d, v: (o.p0 + o.p1) / 2 }; } if (best) { s[e] = best.v; s[e + 'j'] = 1; } }
}

function tidy(S, t) { // furniture edges that look like wall: loose short pieces, and pieces lying along a longer wall
  const len = s => s.a1 - s.a0, th = s => s.p1 - s.p0, touch = (a, b) => { const p = rect(a), q = rect(b), e = t * .5; return p[0] < q[2] + e && q[0] < p[2] + e && p[1] < q[3] + e && q[1] < p[3] + e; };
  for (let ch = true; ch;) { ch = false; S = S.filter((s, i) => { if (ch) return true;
    const along = S.some(o => o !== s && o.horiz === s.horiz && len(o) > len(s) && Math.min(o.a1, s.a1) - Math.max(o.a0, s.a0) > len(s) * .5 && Math.max(o.p0, s.p0) - Math.min(o.p1, s.p1) < t * .7);
    const n = S.filter(o => o !== s && touch(o, s)).length, line = S.some(o => o !== s && o.horiz === s.horiz && Math.min(o.p1, s.p1) - Math.max(o.p0, s.p0) > t * .5 && Math.max(o.a0 - s.a1, s.a0 - o.a1) < t * 7);
    const loose = !n && len(s) < t * (line ? 2.2 : 12) || (n && !line && len(s) < t * 1.9);
    if (along || loose) { ch = true; return false; } return true; }); }
  return S;
}
function faint(g, w, h, r, d) { // fine lines, however pale: darker than the paper beside them
  const mx = (s, n, c, st, ln) => { const o = new Float32Array(s.length); for (let l = 0; l < c; l++) for (let i = 0; i < n; i++) { let v = 0; for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k++) { const q = s[l * ln + k * st]; if (q > v) v = q; } o[l * ln + i * st] = v; } return o; };
  const m = mx(mx(g, w, h, 1, w), h, w, w, 1), o = new Uint8Array(w * h); for (let i = 0; i < o.length; i++) o[i] = g[i] < m[i] - d ? 1 : 0; return o;
}
function openings(S, ink, fine, w, h, t, line, solid) {
  const out = [], dark = (x, y) => x >= 0 && y >= 0 && x < w && y < h && fine[(y | 0) * w + (x | 0)], done = new Set();
  const used = new Set(), cand = [];
  // a short stub of wall beside a door is too small to be a wall of its own: step over it
  const past = (s, u, dir, max) => { const n = Math.max(3, Math.round((s.p1 - s.p0) * .7)), p = (s.p0 + s.p1) / 2 - n / 2; let k = 0, miss = 0; for (let i = 1; i <= max; i++) { let c = 0; for (let j = 0; j < n; j++) { const v = Math.round(p + j), a = Math.round(u + dir * i - (dir < 0 ? 1 : 0)); const x = s.horiz ? a : v, y = s.horiz ? v : a; if (x >= 0 && y >= 0 && x < w && y < h && solid[y * w + x]) c++; } if (c > n * .85) k = i, miss = 0; else if (++miss > 2) break; } return k > Math.max(2, (s.p1 - s.p0) * .2) ? k : 0; };
  // rank 2: two wall ends facing each other; 1: a wall end facing a crossing wall; 0: beside a crossing wall, with no stub, so only a clear symbol counts
  for (const s of S) for (const dir of [-1, 1]) {
    const e = dir > 0 ? 'a1' : 'a0', joined = s[e + 'j'], end = s[e], c = (s.p0 + s.p1) / 2; let hit = null, from = end;
    if (joined) { const x = S.find(o => o.horiz !== s.horiz && Math.abs((o.p0 + o.p1) / 2 - end) < 1 && c > o.a0 - t && c < o.a1 + t); if (x) from = dir > 0 ? x.p1 : x.p0; }
    for (const o of S) { if (o === s) continue; let f; if (o.horiz === s.horiz) { if (Math.min(o.p1, s.p1) - Math.max(o.p0, s.p0) < t * .35) continue; const oe = dir > 0 ? 'a0' : 'a1', oj = o[oe + 'j']; f = dir > 0 ? o.a0 : o.a1; if (oj) { if (!joined) continue; const x = S.find(q => q.horiz !== s.horiz && Math.abs((q.p0 + q.p1) / 2 - f) < 1 && c > q.a0 - t && c < q.a1 + t); if (!x) continue; f = dir > 0 ? x.p0 : x.p1; const lim = Math.min(t * 3, Math.abs(f - from) * .3); if (!past(s, from, dir, lim) || !past(s, f, -dir, lim)) continue; } } else { if (c < o.a0 - t * .5 || c > o.a1 + t * .5) continue; f = dir > 0 ? o.p0 : o.p1; } const d = (f - from) * dir; if (d < -t * .3) continue; if (!hit || d < hit.d) hit = { d, f, o }; }
    if (!hit || hit.d < t * 1.8 || hit.d > t * 34) continue; const same = hit.o.horiz === s.horiz;
    const lim = Math.min(t * 3, hit.d * .3), k0 = past(s, from, dir, lim), k1 = past(s, hit.f, -dir, lim), raw = [Math.min(from, hit.f), Math.max(from, hit.f)]; from += dir * k0; hit.f -= dir * k1;
    cand.push({ s, raw, a: Math.min(from, hit.f), b: Math.max(from, hit.f), rank: (joined ? (same ? 1 : 0) : same ? 2 : 1) + (joined && k0 ? 1 : 0) + (!same && k1 ? 1 : 0), ends: [[s, e], ...(same ? [[hit.o, dir > 0 ? 'a0' : 'a1']] : [])] });
  }
  cand.sort((p, q) => q.rank - p.rank || (p.b - p.a) - (q.b - q.a)); for (const c of cand) if (add(c.s, c.a, c.b, c.rank, 0, c.raw)) for (const [o, e] of c.ends) used.add(o).add(e + S.indexOf(o));
  for (const horiz of [true, false]) { const P = S.filter(s => s.horiz !== horiz); for (const a of P) for (const b of P) { const A = a.p1, B = b.p0, L = B - A; if (L < t * 2 || L > t * 34) continue; for (const ea of ['a0', 'a1']) for (const eb of ['a0', 'a1']) { const pa = a[ea], pb = b[eb]; if (Math.abs(pa - pb) > t * .8 || used.has(ea + S.indexOf(a)) || used.has(eb + S.indexOf(b))) continue; const p0 = ea === 'a0' ? pa : pa - t, v = { horiz, p0, p1: p0 + t }; if (S.some(q => q.horiz === horiz && q.p1 > v.p0 && q.p0 < v.p1 && q.a1 > A + t * .3 && q.a0 < B - t * .3) || P.some(q => q !== a && q !== b && q.p0 > A && q.p1 < B && q.a0 < v.p1 && q.a1 > v.p0)) continue; add(v, A, B, 0); } } }
  function countLines(s, a, b, pale) { // lines that run the length of the gap, with paper between them
    let best = { lines: 0, cover: 0 }; const L = b - a, a2 = a + Math.min(L * .1, t), b2 = b - Math.min(L * .1, t);
    for (const src of pale ? [ink, fine] : [ink]) {
      const at = (u, v) => { const x = (s.horiz ? u : v) | 0, y = (s.horiz ? v : u) | 0; return x >= 0 && y >= 0 && x < w && y < h && src[y * w + x]; }, rows = [];
      for (let v = Math.round(s.p0 - t * .3); v <= s.p1 + t * .3; v++) { let k = 0, m = 0; for (let u = a2; u < b2; u += 2) { m++; if (at(u, v) || at(u, v - 1) || at(u, v + 1)) k++; } rows.push(k / m); }
      let lines = 0, on = false, first = -1, last = -1; rows.forEach((r, i) => { if (r > .72) { if (!on) lines++; on = true; if (first < 0) first = i; last = i; } else if (r < .5) on = false; });
      if (src === fine && lines > 1 && last - first < t * .35) lines = 1; if (lines > best.lines) best = { lines, cover: rows.filter(r => r > .72).length / rows.length };
    } return best;
  }
  function add(s, a, b, rank, sub, raw) {
    if (raw && raw[1] - raw[0] > b - a) { const at = (u, v) => s.horiz ? dark(u, v) : dark(v, u), q = (x, y) => y - x > t * 2.5 && y - x < t * 8 ? doorArc(at, x, y, s.p0, s.p1, t, line).score : 0; const z = q(...raw); if (z > (raw[1] - raw[0] < t * 5 ? .58 : .76) && z > q(a, b) + .02) [a, b] = raw; }
    if (sub) { const L = b - a; a += past(s, a, 1, L * .6); b -= past(s, b, -1, L * .6); }
    if (b - a < t * 1.8) return;
    if (!sub && rank && b - a > t * 5 && countLines(s, a, b).lines < 2) { // a door and a window can share one gap
      const at = (u, v) => s.horiz ? dark(u, v) : dark(v, u); let best = null;
      for (let R = t * 3; R < Math.min(t * 7, (b - a) * .86); R += t * .25) for (const [p, q] of [[a, a + R], [b - R, b]]) { const d = doorArc(at, p, q, s.p0, s.p1, t, line); if (d && d.score > .84 && (!best || d.score > best.score + .01)) best = { ...d, p, q }; }
      if (best) { add(s, best.p, best.q, rank, 1); add(s, a, best.p, 1, 1); add(s, best.q, b, 1, 1); return true; }
    }
    const L = b - a, at = (u, v) => s.horiz ? dark(u, v) : dark(v, u), key = [s.horiz, Math.round((a + b) / 2 / t), Math.round((s.p0 + s.p1) / 2 / t)].join(); 
    for (const o of out) if (o.horiz === s.horiz && Math.min(o.p1, s.p1) - Math.max(o.p0, s.p0) > -t * .3 && Math.min(o.b, b) - Math.max(o.a, a) > .4 * Math.min(L, o.b - o.a)) return; if (done.has(key)) return;
    const { lines, cover } = countLines(s, a, b, rank >= 2);
    const door = doorArc(at, a, b, s.p0, s.p1, t, line);
    let kind, conf, why; const sc = door ? door.score : 0, fits = L > t * 2.5 && L < t * 8;
    if (sc > (rank ? .76 : .86) && fits && lines < 3) { kind = 'door'; conf = Math.min(.97, sc * 1.02); why = 'door swing drawn'; }
    else if (lines >= 2 && (rank || L < t * 34)) { kind = 'window'; conf = rank ? .92 : .75; why = 'lines across the gap'; }
    else if (rank && sc > (rank >= 2 ? .6 : .7) && fits) { kind = 'door'; conf = .55; why = 'part of a door swing'; }
    else if (rank >= 2 && lines === 1 && L > t * 8 && L < t * 20) { kind = 'window'; conf = .5; why = 'one line across the gap'; }
    else if (rank >= 2 && L < t * 9) { kind = 'opening'; conf = sc < .5 && !lines ? .62 : .4; why = 'gap in a wall, no symbol'; }
    else return;
    done.add(key); out.push({ horiz: s.horiz, p0: s.p0, p1: s.p1, a, b, kind, conf, why, lines, ...(kind === 'door' ? { hinge: door?.hinge ?? 'a', side: door?.side ?? 1, sc } : {}) }); return true;
  }
  // keep the surer one where two overlap
  const swing = o => { const L = o.b - o.a, m = o.side > 0 ? o.p1 : o.p0, lo = Math.min(m, m + o.side * L), hi = Math.max(m, m + o.side * L); return o.horiz ? [o.a, lo, o.b, hi] : [lo, o.a, hi, o.b]; }, same = (p, q) => { const a = swing(p), b = swing(q), i = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])); const hp = o => { const u = o[o.hinge], v = o.side > 0 ? o.p1 : o.p0; return o.horiz ? [u, v] : [v, u]; }, m = hp(p), n = hp(q); return i > .5 * Math.min((p.b - p.a) ** 2, (q.b - q.a) ** 2) && Math.hypot(m[0] - n[0], m[1] - n[1]) < t * .85; };
  out.sort((p, q) => q.conf - p.conf || (q.sc || 0) - (p.sc || 0)); const kept = []; for (const o of out) if (!(o.kind === 'door' && kept.some(k => k.kind === 'door' && same(k, o))) && !kept.some(k => k.horiz === o.horiz && Math.min(k.b, o.b) - Math.max(k.a, o.a) > t && Math.abs(k.p0 + k.p1 - o.p0 - o.p1) < 2.4 * t)) kept.push(o); return kept;
}
function doorArc(at, a, b, p0, p1, t, line) { // quarter circle from the hinge, on either side, from either face of the wall
  let best = null; const L = b - a, r = Math.max(2, Math.round(t * .12));
  for (const hinge of ['a', 'b']) for (const side of [-1, 1]) for (const base of [side > 0 ? p1 : p0, (p0 + p1) / 2, side > 0 ? p0 : p1]) for (const k of [.82, .88, .94, 1, 1.06, 1.12]) {
    const R = L * k, hx = hinge === 'a' ? a : b, sx = hinge === 'a' ? 1 : -1; let hit = 0, n = 0;
    for (let i = 2; i <= 22; i++) { const q = i / 24 * Math.PI / 2, x = hx + sx * R * Math.cos(q), y = base + side * R * Math.sin(q); if ((y - p0) * (p1 - y) > 0) continue; n++; let f = 0; for (let d = -r; d <= r && !f; d++) { const e = d / R; if (at(hx + sx * R * (1 + e) * Math.cos(q), base + side * R * (1 + e) * Math.sin(q))) f = 1; } hit += f; }
    let leaf = 0, m = 0; for (let d = -r * 3; d <= r * 3; d++) { let c = 0; m = 0; for (let i = 3; i < 20; i++) { m++; if (at(hx + d, base + side * R * i / 20)) c++; } leaf = Math.max(leaf, c / m); }
    // a filled area would also "hit": ask for paper just inside the arc
    let clear = 0, cn = 0; for (let i = 3; i <= 21; i++) for (const f of [.55, .8, 1.16]) { const q = i / 24 * Math.PI / 2, y = base + side * R * f * Math.sin(q); if (f > 1 && (i < 7 || i > 17)) continue; cn++; if (!at(hx + sx * R * f * Math.cos(q), y)) clear++; }
    const score = (n ? hit / n : 0) * .75 + Math.min(1, leaf) * .25 - Math.max(0, .82 - clear / cn) * 1.5; if (!best || score > best.score) best = { score, hinge, side };
  } return best;
}

function outline(S, ops, ink, w, h, t) { // thin edges of balconies and ducts: where the outside stops at a line that is not a wall
  const solid = new Uint8Array(w * h), fill = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0 | 0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(w, x1); x++) solid[y * w + x] = 1; };
  for (const s of S) fill(...rect(s)); for (const o of ops) fill(...rect({ horiz: o.horiz, a0: o.a, a1: o.b, p0: o.p0, p1: o.p1 }));
  const L = Math.round(t * 3), thin = new Uint8Array(w * h), A = open(ink, w, h, L, 1), B = open(ink, w, h, 1, L); for (let i = 0; i < w * h; i++) thin[i] = solid[i] || A[i] || B[i] ? 1 : 0;
  const k = Math.max(3, Math.round(t * .5)) | 1, block = dilate(thin, w, h, k, k), outF = flood(block, w, h);
  // grow the outside back to the line
  const O = dilate(outF, w, h, k + 2, k + 2), rails = [];
  for (const horiz of [true, false]) {
    const N = horiz ? w : h, M = horiz ? h : w, at = (a, b) => horiz ? b * w + a : a * w + b, src = horiz ? A : B, m = new Uint8Array(w * h);
    const reach = Math.round(t * .9), side = (a, b) => b < 0 || b >= M ? 1 : outF[at(a, b)]; for (let b = 1; b < M - 1; b++) for (let a = 0; a < N; a++) { const i = at(a, b); if (!src[i] || solid[i] || !O[i]) continue; if (side(a, b - reach) !== side(a, b + reach)) m[i] = 1; }
    const c = horiz ? open(dilate(m, w, h, 9, 1), w, h, L, 1) : open(dilate(m, w, h, 1, 9), w, h, 1, L), used = [];
    for (let b = 0; b < M; b++) for (let a = 0; a < N;) { if (!c[at(a, b)]) { a++; continue; } let e = a; while (e < N && c[at(e, b)]) e++; const u = used.find(q => Math.abs(q.b - b) < t * .8 && Math.min(q.a1, e) - Math.max(q.a0, a) > -t); if (u) { u.a0 = Math.min(u.a0, a); u.a1 = Math.max(u.a1, e); u.b = b; u.b0 = Math.min(u.b0, b); } else used.push({ a0: a, a1: e, b, b0: b }); a = e; }
    for (const u of used) if (u.a1 - u.a0 > t * 3) rails.push({ horiz, a0: u.a0, a1: u.a1, c: (u.b + u.b0) / 2 });
  }
  return rails;
}
export function flood(block, w, h) { // everything reachable from the edge of the picture
  const o = new Uint8Array(w * h), st = []; const p = i => { if (!block[i] && !o[i]) { o[i] = 1; st.push(i); } }; for (let x = 0; x < w; x++) p(x), p((h - 1) * w + x); for (let y = 0; y < h; y++) p(y * w), p(y * w + w - 1);
  while (st.length) { const i = st.pop(), x = i % w; if (x) p(i - 1); if (x < w - 1) p(i + 1); if (i >= w) p(i - w); if (i < w * (h - 1)) p(i + w); } return o;
}

export function regions(grey, w, h) { // separate drawings on one sheet, largest first (on a reduced picture)
  const g = Float32Array.from(grey), th = threshold(g), hard = split(g, w, h, th.t); if (hard.length < 2) return hard;
  const hist = new Uint32Array(256); for (const v of g) hist[Math.max(0, Math.min(255, Math.round(v)))]++; let paper = 0; for (let i = 0; i < 256; i++) if (hist[i] >= hist[paper]) paper = i; // thin pale window lines join the walls of one home: look again for fainter ink
  const soft = split(g, w, h, Math.max(th.t, paper - Math.max(10, (paper - th.t) * .3))); return soft.length === 1 && !soft.some(r => r.x1 - r.x0 > w * .985 && r.y1 - r.y0 > h * .985) ? soft : hard;
}
function split(g, w, h, t) {
  const m = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) m[i] = g[i] < t ? 1 : 0;
  const k = Math.max(5, Math.round(Math.max(w, h) * .012)) | 1, d = dilate(m, w, h, k, k), seen = new Uint8Array(w * h), out = [];
  for (let i = 0; i < w * h; i++) { if (!d[i] || seen[i]) continue; const st = [i]; seen[i] = 1; let x0 = w, y0 = h, x1 = 0, y1 = 0, c = 0; while (st.length) { const j = st.pop(), x = j % w, y = j / w | 0; if (m[j]) c++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const q of [x && j - 1, x < w - 1 && j + 1, j >= w && j - w, j < w * (h - 1) && j + w]) if (q && d[q] && !seen[q]) seen[q] = 1, st.push(q); } if (x1 - x0 > w * .08 && y1 - y0 > h * .1) out.push({ x0, y0, x1: x1 + 1, y1: y1 + 1, ink: c }); }
  return out;
}
