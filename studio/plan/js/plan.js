// The plan as data, in metres: walls, openings, rooms.  Every part keeps where it came from (`src`) and how sure the reader is (`conf`).
// src: 'plan' read off the drawing | 'printed' text on the drawing | 'user' set or confirmed by a person | 'estimate' a stated assumption
import { typeOf, nice, TYPES } from './names.js';
let N = 1; export const uid = p => p + (N++).toString(36) + Math.random().toString(36).slice(2, 5);
export const ASSUME = { ceil: 2.85, doorH: 2.1, sill: .9, winTop: 2.1, slideH: 2.2, rail: 1.1, ventSill: 1.5 };
export const RASTER = .05;
const len = w => Math.hypot(w.bx - w.ax, w.by - w.ay);
export const wallLen = len;

export function maxRect(free, w, h, px, py) { // largest clear rectangle round a point; free(x,y) -> bool
  px = Math.round(px); py = Math.round(py); if (!free(px, py)) { let f = null; for (let r = 1; r < 12 && !f; r++) for (let a = 0; a < 16 && !f; a++) { const x = Math.round(px + r * Math.cos(a * .3927)), y = Math.round(py + r * Math.sin(a * .3927)); if (free(x, y)) f = [x, y]; } if (!f) return null; [px, py] = f; }
  const span = y => { let l = px, r = px; while (l > 0 && free(l - 1, y)) l--; while (r < w - 1 && free(r + 1, y)) r++; return [l, r]; };
  const go = d => { const o = []; let L = 0, R = w; for (let y = py; y >= 0 && y < h && free(px, y); y += d) { const [l, r] = span(y); L = Math.max(L, l); R = Math.min(R, r); o.push([L, R]); } return o; };
  const U = go(-1), D = go(1); let best = null; for (let i = 0; i < U.length; i++) for (let j = 0; j < D.length; j++) { const L = Math.max(U[i][0], D[j][0]), R = Math.min(U[i][1], D[j][1]), A = (R - L + 1) * (i + j + 1); if (!best || A > best.A) best = { A, x0: L, x1: R + 1, y0: py - i, y1: py + j + 1 }; } return best;
}

// reader output + lettering -> plan.  opt.pxPerM when the file states its own scale (CAD)
export function build(r, texts, opt = {}) {
  const q = 3, w = Math.ceil(r.w / q), h = Math.ceil(r.h / q), solid = new Uint8Array(w * h), R = s => s.horiz ? [s.a0 ?? s.a, s.p0, s.a1 ?? s.b, s.p1] : [s.p0, s.a0 ?? s.a, s.p1, s.a1 ?? s.b];
  const fill = ([a, b, c, d]) => { for (let y = Math.max(0, Math.round(b / q)); y < Math.min(h, Math.max(Math.round(d / q), Math.round(b / q) + 1)); y++) for (let x = Math.max(0, Math.round(a / q)); x < Math.min(w, Math.max(Math.round(c / q), Math.round(a / q) + 1)); x++) solid[y * w + x] = 1; };
  r.walls.forEach(s => fill(R(s))); r.openings.forEach(s => fill(R(s))); r.rails.forEach(s => fill(s.horiz ? [s.a0 - r.t * .5, s.c - 2, s.a1 + r.t * .5, s.c + 2] : [s.c - 2, s.a0 - r.t * .5, s.c + 2, s.a1 + r.t * .5]));
  const free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !solid[y * w + x];
  // a size belongs to the nearest name above it
  const names = texts.filter(t => t.kind === 'name'), sizes = texts.filter(t => t.kind === 'size'), rooms = [], cx = t => (t.x0 + t.x1) / 2, cy = t => (t.y0 + t.y1) / 2;
  for (const n of names) rooms.push({ t: n, x: cx(n), y: cy(n), name: n.text, conf: n.conf });
  for (const s of sizes) { const H = s.y1 - s.y0; let b = null; for (const n of rooms) { if (n.size || !n.t) continue; const dx = Math.max(0, Math.max(n.t.x0 - s.x1, s.x0 - n.t.x1)), dy = s.y0 - n.t.y1; if (dy < -H * .8 || dy > H * 2.4 || dx > H * 1.5) continue; const d = Math.abs(dy) + dx + Math.abs(cx(s) - n.x) * .15; if (!b || d < b.d) b = { d, n }; } if (b) { b.n.size = s; b.n.y = (b.n.y + cy(s)) / 2; } else rooms.push({ x: cx(s), y: cy(s), name: '', conf: 0, size: s }); }
  // two readings of one label
  for (let i = 0; i < rooms.length; i++) for (let j = rooms.length - 1; j > i; j--) if (Math.hypot(rooms[i].x - rooms[j].x, rooms[i].y - rooms[j].y) < r.t * 1.2) rooms.splice(j, 1);
  for (const o of rooms) { const m = maxRect(free, w, h, o.x / q, o.y / q); if (m) o.rect = { w: (m.x1 - m.x0) * q, h: (m.y1 - m.y0) * q, x0: m.x0 * q, y0: m.y0 * q, x1: m.x1 * q, y1: m.y1 * q, edge: m.x0 <= 0 || m.y0 <= 0 || m.x1 >= w || m.y1 >= h }; }
  // scale: every printed size votes; both of its sides must agree
  let scale = opt.pxPerM ? { px: opt.pxPerM, src: 'printed', conf: .99, n: 0, why: 'the drawing file states its units' } : null; const votes = [];
  if (!scale) { for (const o of rooms) if (o.size && o.rect && !o.rect.edge) for (const z of [o.size.size, ...(o.size.alts || [])]) for (const [a, b, sw] of [[z.a, z.b, 0], [z.b, z.a, 1]]) { const p = o.rect.w / a, s = o.rect.h / b, k = z.d ? Math.max(.25, Math.exp(z.d) * .8) : 1; if (Math.abs(Math.log(p / s)) < .1) votes.push({ o, l: Math.log(p * s) / 2, w: 2.2 * k * (1 - Math.abs(Math.log(p / s)) * 4) }); else votes.push({ o, l: Math.log(p), w: .4 * k }, { o, l: Math.log(s), w: .4 * k }); }
    let best = null; for (const v of votes) { const by = new Map(); for (const u of votes) if (Math.abs(u.l - v.l) < .045) by.set(u.o, Math.max(by.get(u.o) || 0, u.w)); const s = [...by.values()].reduce((a, b) => a + b, 0); if (!best || s > best.s) best = { s, l: v.l, n: [...by.values()].filter(x => x > .9).length }; }
    if (best && best.s > 1.5) { const near = votes.filter(v => Math.abs(v.l - best.l) < .045), W = near.reduce((a, v) => a + v.w, 0), l = near.reduce((a, v) => a + v.l * v.w, 0) / W, px = Math.exp(l), t = r.t / px; if (t > .05 && t < .6) scale = { px, src: 'printed', n: best.n, conf: Math.min(.98, .45 + .12 * best.n), why: `${best.n} printed room size${best.n === 1 ? '' : 's'} agree${best.n === 1 ? 's' : ''}` }; } }
  if (!scale && opt.hint) scale = { px: opt.hint, src: 'printed', n: 0, conf: .6, why: 'the scale note on the sheet, which is only right if the page was not resized' };
  if (!scale) { const d = r.openings.filter(o => o.kind === 'door' && o.conf > .7).map(o => o.b - o.a).sort((a, b) => a - b), px = d.length ? d[d.length >> 1] / .85 : r.t / .2; scale = { px, src: 'estimate', conf: .2, n: 0, why: d.length ? 'guessed from door widths of about 0.85 m' : 'guessed from a wall thickness of about 0.2 m' }; }
  const px = scale.px, S = r.walls, x0 = Math.min(...S.map(s => R(s)[0]), ...r.rails.map(s => s.horiz ? s.a0 : s.c)), y0 = Math.min(...S.map(s => R(s)[1]), ...r.rails.map(s => s.horiz ? s.c : s.a0)), m = v => v / px, X = v => (v - x0) / px, Y = v => (v - y0) / px;
  const plan = { v: 1, name: opt.name || 'My home', img: { w: r.w, h: r.h, px, ox: x0, oy: y0 }, scale: { src: scale.src, conf: scale.conf, n: scale.n, why: scale.why }, assume: { ...ASSUME }, walls: [], ops: [], rooms: [], notes: [] };
  // walls run on through their openings; a gap with no wall either side gets its own piece
  const segs = S.map(s => ({ horiz: s.horiz, a0: s.a0, a1: s.a1, p0: s.p0, p1: s.p1, conf: s.conf, kind: 'wall' })), t = r.t;
  for (const o of r.openings) { let host = segs.find(s => s.horiz === o.horiz && Math.min(s.p1, o.p1) - Math.max(s.p0, o.p0) > t * .3 && o.a - t * 1.2 < s.a1 && s.a0 < o.b + t * 1.2);
    if (host) { for (let k = segs.length - 1; k >= 0; k--) { const s = segs[k]; if (s === host || s.horiz !== o.horiz || Math.min(s.p1, host.p1) - Math.max(s.p0, host.p0) < t * .3 || s.a0 > o.b + t * 1.2 || s.a1 < o.a - t * 1.2) continue; const l1 = host.a1 - host.a0, l2 = s.a1 - s.a0; if (Math.abs(s.p1 - s.p0 - host.p1 + host.p0) > t * .5) continue; Object.assign(host, { a0: Math.min(host.a0, s.a0), a1: Math.max(host.a1, s.a1), p0: (host.p0 * l1 + s.p0 * l2) / (l1 + l2), p1: (host.p1 * l1 + s.p1 * l2) / (l1 + l2), conf: Math.max(s.conf, host.conf) }); segs.splice(k, 1); for (const e of r.openings) if (e.host === s) e.host = host; } host.a0 = Math.min(host.a0, o.a); host.a1 = Math.max(host.a1, o.b); }
    else segs.push(host = { horiz: o.horiz, a0: o.a - t * .5, a1: o.b + t * .5, p0: o.p0, p1: o.p1, conf: .8, kind: 'wall' }); o.host = host; }
  for (const s of segs) { const c = (s.p0 + s.p1) / 2; s.id = uid('w'); plan.walls.push(s.horiz ? { id: s.id, kind: 'wall', ax: X(s.a0), ay: Y(c), bx: X(s.a1), by: Y(c), t: Math.max(.06, m(s.p1 - s.p0)), conf: s.conf, src: 'plan' } : { id: s.id, kind: 'wall', ax: X(c), ay: Y(s.a0), bx: X(c), by: Y(s.a1), t: Math.max(.06, m(s.p1 - s.p0)), conf: s.conf, src: 'plan' }); }
  for (const s of r.rails) { const c = s.c; plan.walls.push(s.horiz ? { id: uid('w'), kind: 'rail', ax: X(s.a0), ay: Y(c), bx: X(s.a1), by: Y(c), t: .06, conf: .7, src: 'plan' } : { id: uid('w'), kind: 'rail', ax: X(c), ay: Y(s.a0), bx: X(c), by: Y(s.a1), t: .06, conf: .7, src: 'plan' }); }
  for (const o of r.openings) plan.ops.push({ id: uid('o'), wall: o.host.id, at: m((o.a + o.b) / 2 - o.host.a0), w: m(o.b - o.a), kind: o.kind, ...(o.kind === 'door' ? { hinge: o.hinge, side: o.side } : { hinge: 'a', side: 1 }), conf: o.conf, why: o.why, src: 'plan' });
  for (const o of rooms) { const type = o.name ? typeOf(o.name) : 'other', z = o.size?.size; plan.rooms.push({ id: uid('r'), x: X(o.x), y: Y(o.y), name: o.name ? nice(o.name) : '', type, conf: o.conf, src: 'plan', printed: z ? { a: z.a, b: z.b, text: o.size.text, alts: o.size.alts } : null }); }
  joinCorners(plan); settle(plan); return plan;
}
function joinCorners(p) { // wall ends and railings that stop just short of another wall
  p.walls = p.walls.filter(r => r.kind !== 'rail' || !p.walls.some(o => { if (o.kind === 'rail') return false; const h = Math.abs(o.ay - o.by) < 1e-6; if (h !== Math.abs(r.ay - r.by) < 1e-6) return false; const [a, b, c, d] = h ? [r.ax, r.bx, o.ax, o.bx] : [r.ay, r.by, o.ay, o.by]; return Math.abs(h ? r.ay - o.ay : r.ax - o.ax) < o.t / 2 + .06 && Math.min(b, d) - Math.max(a, c) > (b - a) * .8; })); // the outer line of a window is not a railing
  for (const w of p.walls) for (const e of ['a', 'b']) { const x = w[e + 'x'], y = w[e + 'y'], h = Math.abs(w.ay - w.by) < 1e-6; let b = null; for (const o of p.walls) { if (o === w) continue; const oh = Math.abs(o.ay - o.by) < 1e-6; if (oh === h) continue; const c = h ? o.ax : o.ay, d = Math.abs((h ? x : y) - c), v = h ? y : x, lo = Math.min(h ? o.ay : o.ax, h ? o.by : o.bx), hi = Math.max(h ? o.ay : o.ax, h ? o.by : o.bx), lim = w.kind === 'rail' || o.kind === 'rail' ? .35 : o.t * .5 + ((e === 'a') === (c < (h ? x : y)) ? .22 : .08); if (v < lo - lim || v > hi + lim || d > lim || (b && d > b.d)) continue; b = { d, c }; } if (b) { const old = w[(e + (h ? 'x' : 'y'))]; w[e + (h ? 'x' : 'y')] = b.c; if (e === 'a') for (const o of p.ops) if (o.wall === w.id) o.at += old - b.c; } }
}

export const pointOn = (w, d) => { const L = len(w) || 1; return [w.ax + (w.bx - w.ax) * d / L, w.ay + (w.by - w.ay) * d / L]; };
export function bounds(p) { if (!p.walls.length) { const i = p.img; return i ? [-i.ox / i.px, -i.oy / i.px, (i.w - i.ox) / i.px, (i.h - i.oy) / i.px] : [0, 0, 10, 10]; } const b = [1e9, 1e9, -1e9, -1e9]; for (const w of p.walls) for (const e of ['a', 'b']) { b[0] = Math.min(b[0], w[e + 'x'] - w.t / 2); b[1] = Math.min(b[1], w[e + 'y'] - w.t / 2); b[2] = Math.max(b[2], w[e + 'x'] + w.t / 2); b[3] = Math.max(b[3], w[e + 'y'] + w.t / 2); } return p.walls.length ? b : [0, 0, 1, 1]; }

// Which spaces do the walls enclose?  Run after every correction.
export function spaces(p, cell = RASTER) {
  const b = bounds(p), pad = 3, ox = b[0] - pad * cell, oy = b[1] - pad * cell, w = Math.ceil((b[2] - b[0]) / cell) + 2 * pad, h = Math.ceil((b[3] - b[1]) / cell) + 2 * pad, id = new Int16Array(w * h); // 0 = not seen, -1 = wall, 1 = outside, 2.. = spaces
  for (const s of p.walls) { const L = len(s) || 1e-6, ux = (s.bx - s.ax) / L, uy = (s.by - s.ay) / L, hw = Math.max(s.t / 2, cell * .75), x0 = Math.min(s.ax, s.bx) - hw, x1 = Math.max(s.ax, s.bx) + hw, y0 = Math.min(s.ay, s.by) - hw, y1 = Math.max(s.ay, s.by) + hw;
    for (let j = Math.max(0, (y0 - oy) / cell | 0); j < Math.min(h, (y1 - oy) / cell + 1); j++) for (let i = Math.max(0, (x0 - ox) / cell | 0); i < Math.min(w, (x1 - ox) / cell + 1); i++) { const X = ox + (i + .5) * cell - s.ax, Y = oy + (j + .5) * cell - s.ay, d = X * ux + Y * uy, n = Math.abs(X * uy - Y * ux); if (d > -hw && d < L + hw && n < hw) id[j * w + i] = -1; } }
  const st = [], flood = (s, k) => { let n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; st.push(s); id[s] = k; while (st.length) { const i = st.pop(), x = i % w, y = i / w | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x && !id[i - 1]) id[i - 1] = k, st.push(i - 1); if (x < w - 1 && !id[i + 1]) id[i + 1] = k, st.push(i + 1); if (y && !id[i - w]) id[i - w] = k, st.push(i - w); if (y < h - 1 && !id[i + w]) id[i + w] = k, st.push(i + w); } return { k, n, area: n * cell * cell, x0: ox + x0 * cell, x1: ox + (x1 + 1) * cell, y0: oy + y0 * cell, y1: oy + (y1 + 1) * cell }; };
  flood(0, 1); const out = []; let k = 2; for (let i = 0; i < w * h; i++) if (!id[i]) { const s = flood(i, k++); if (s.area > .25) out.push(s); }
  const at = (x, y) => { const i = Math.floor((x - ox) / cell), j = Math.floor((y - oy) / cell); return i < 0 || j < 0 || i >= w || j >= h ? 1 : id[j * w + i]; };
  const near = (x, y) => { let v = at(x, y); for (let r = 1; r < 9 && v < 2; r++) for (let a = 0; a < 12 && v < 2; a++) v = Math.max(v, at(x + r * cell * Math.cos(a * .5236), y + r * cell * Math.sin(a * .5236))); return v; };
  for (const s of out) s.rooms = p.rooms.filter(r => near(r.x, r.y) === s.k);
  const sides = o => { const s = p.walls.find(q => q.id === o.wall); if (!s) return [1, 1]; const L = len(s) || 1, [x, y] = pointOn(s, o.at), nx = -(s.by - s.ay) / L, ny = (s.bx - s.ax) / L, d = s.t / 2 + .12, f = q => { let v = at(x + nx * d * q, y + ny * d * q); if (v < 0) v = at(x + nx * (d + .15) * q, y + ny * (d + .15) * q); return v; }; return [f(1), f(-1)]; }; // [side of +normal, side of -normal]
  return { cell, ox, oy, w, h, id, list: out, at, sides };
}
// left-hand normal of a horizontal wall a->b (along +x) is +y, of a vertical wall (along +y) is -x.  `side` in the reader means +y / +x.

function settle(p) { // what the drawing implies once spaces are known
  for (const o of p.ops) { const w = p.walls.find(w => w.id === o.wall); if (o.kind === 'door' && Math.abs(w.ax - w.bx) < 1e-6) o.side = -o.side; } // reader side (+x) -> normal side
  let S = spaces(p); const by = k => S.list.find(s => s.k === k), kind = k => { if (k === 1) return 'out'; const s = by(k); if (!s) return 'out'; if (!s.rooms.length) return 'none'; return s.rooms.every(r => !TYPES[r.type].indoor) ? 'open' : 'in'; };
  // spaces nobody named: shafts, passages, or parts of the next room
  for (const s of S.list) if (!s.rooms.length) {
    const ops = p.ops.filter(o => S.sides(o).includes(s.k)), doors = ops.filter(o => o.kind === 'door'), gaps = ops.filter(o => o.kind === 'opening'); if (s.area < .5) continue; const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2; let x = cx, y = cy; if (S.at(x, y) !== s.k) { let bd = 1e9; for (let i = 0; i < S.id.length; i++) if (S.id[i] === s.k) { const X = S.ox + (i % S.w + .5) * S.cell, Y = S.oy + ((i / S.w | 0) + .5) * S.cell, d = Math.hypot(X - cx, Y - cy); if (d < bd) bd = d, x = X, y = Y; } }
    if (gaps.length && !doors.length && s.area < 4) { for (const g of gaps) g.kind = 'opening'; }
    const type = doors.length || gaps.length ? 'passage' : 'shaft'; p.rooms.push({ id: uid('r'), x, y, name: type === 'shaft' ? 'Shaft' : 'Passage', type, conf: type === 'shaft' ? .7 : .45, src: 'estimate', printed: null, why: 'no name on the plan' }); }
  // a 'door' standing free inside one room is furniture (an open wardrobe front, a screen)
  for (const o of [...p.ops]) { if (o.kind !== 'door' && o.kind !== 'opening') continue; const w = p.walls.find(w => w.id === o.wall), [a, b] = S.sides(o); if (!w || a !== b || a < 2 || len(w) - o.w > .75 || p.ops.some(q => q !== o && q.wall === w.id)) continue; p.walls.splice(p.walls.indexOf(w), 1); p.ops.splice(p.ops.indexOf(o), 1); }
  for (const o of p.ops) if (o.kind === 'door' && o.w > 1.6) { o.kind = 'opening'; o.conf = .45; o.why = 'too wide for one door'; }
  S = spaces(p);
  for (const o of [...p.ops]) { const [a, b] = S.sides(o).map(kind), w = p.walls.find(w => w.id === o.wall), out = v => v === 'out' || v === 'open' || v === 'none', L = len(w);
    if ((a === 'open' && b === 'out') || (b === 'open' && a === 'out')) { if (o.w > 1.2 || o.w > L * .55) splitRail(p, w, o); continue; } // the open edge of a balcony
    if (o.kind === 'opening' && (out(a) !== out(b))) { o.kind = 'window'; o.why = 'gap in an outside wall'; o.conf = .5; }
    if (o.kind === 'window' && ((a === 'open' && b === 'in') || (b === 'open' && a === 'in')) && o.w > 1.35) { o.kind = 'slider'; o.why = 'wide glazing to a balcony'; o.conf = Math.min(o.conf, .8); }
    if (o.kind === 'window' && a === 'in' && b === 'in') o.conf = Math.min(o.conf, .45); }
  p.ops = p.ops.filter(o => !o.gone);
}
function splitRail(p, w, o) { // part of a wall becomes a railing
  const L = len(w), a = o.at - o.w / 2, b = o.at + o.w / 2, [ax, ay] = pointOn(w, a), [bx, by] = pointOn(w, b), old = { ...w }; o.gone = 1;
  const others = p.ops.filter(q => q.wall === w.id && !q.gone), tail = L - b > .12 ? { ...old, id: uid('w'), ax: bx, ay: by } : null; p.walls.push({ id: uid('w'), kind: 'rail', ax, ay, bx, by, t: .06, conf: .7, src: 'plan' }); if (tail) p.walls.push(tail);
  for (const q of others) if (q.at > b && tail) { q.wall = tail.id; q.at -= b; } if (a > .12) { w.bx = ax; w.by = ay; } else p.walls.splice(p.walls.indexOf(w), 1);
}

export function clear(S, r) { // clear width and depth round a label, in metres
  const k = (() => { let v = S.at(r.x, r.y); return v; })(); const f = (i, j) => i >= 0 && j >= 0 && i < S.w && j < S.h && S.id[j * S.w + i] > 1, m = maxRect(f, S.w, S.h, (r.x - S.ox) / S.cell, (r.y - S.oy) / S.cell); return m && { w: (m.x1 - m.x0) * S.cell, h: (m.y1 - m.y0) * S.cell, x0: S.ox + m.x0 * S.cell, y0: S.oy + m.y0 * S.cell, x1: S.ox + m.x1 * S.cell, y1: S.oy + m.y1 * S.cell };
}
// Open-plan spaces hold several names.  Give each its part, using printed sizes where they fit.
export function zones(p, S) {
  const zone = new Int16Array(S.w * S.h).fill(-1), info = []; // index into p.rooms
  for (const s of S.list) { const rs = s.rooms; if (!rs.length) continue; const cells = []; for (let i = 0; i < S.id.length; i++) if (S.id[i] === s.k) cells.push(i);
    if (rs.length === 1) { const q = p.rooms.indexOf(rs[0]); for (const i of cells) zone[i] = q; continue; }
    const boxes = rs.map(r => { if (!r.printed) return null; let best = null; const c = S.cell, inn = (x, y) => S.at(x, y) === s.k; for (const [a, b] of [[r.printed.a, r.printed.b], [r.printed.b, r.printed.a]]) for (let ix = 0; ix <= 12; ix++) for (let iy = 0; iy <= 12; iy++) { const x0 = r.x - a * (ix / 12), y0 = r.y - b * (iy / 12); let n = 0, k = 0, e = 0; for (let u = .06; u < 1; u += .11) for (let v = .06; v < 1; v += .11) { n++; if (inn(x0 + a * u, y0 + b * v)) k++; } if (k / n < .93) continue; for (let u = .1; u < 1; u += .2) { if (!inn(x0 + a * u, y0 - .12)) e++; if (!inn(x0 + a * u, y0 + b + .12)) e++; if (!inn(x0 - .12, y0 + b * u)) e++; if (!inn(x0 + a + .12, y0 + b * u)) e++; } const sc = e + 6 * k / n - Math.hypot(ix / 12 - .5, iy / 12 - .5) * 3; if (!best || sc > best.sc) best = { sc, x0, y0, x1: x0 + a, y1: y0 + b }; } return best; });
    for (const i of cells) { const x = S.ox + (i % S.w + .5) * S.cell, y = S.oy + ((i / S.w | 0) + .5) * S.cell; let b = null; rs.forEach((r, k) => { const B = boxes[k]; let d; if (r.type === 'pooja' || r.type === 'store') d = Math.hypot(x - r.x, y - r.y) < .9 ? -1 : 99; else if (B) { const ex = Math.max(B.x0 - x, x - B.x1, 0), ey = Math.max(B.y0 - y, y - B.y1, 0); d = ex + ey ? 1 + Math.hypot(ex, ey) : Math.max(Math.abs(x - (B.x0 + B.x1) / 2) / (B.x1 - B.x0), Math.abs(y - (B.y0 + B.y1) / 2) / (B.y1 - B.y0)) * 2 * .99; } else d = Math.hypot(x - r.x, y - r.y) * .5 + .5; if (!b || d < b.d) b = { d, k }; }); zone[i] = p.rooms.indexOf(rs[b.k]); } }
  const n = new Array(p.rooms.length).fill(0); for (const z of zone) if (z >= 0) n[z]++; return { zone, area: n.map(v => v * S.cell * S.cell) };
}

// What a person should look at before the 3D home is made, most important first
export function checks(p, S = spaces(p)) {
  const out = [], Z = zones(p, S); if (p.scale.src === 'estimate') out.push({ id: 'scale', kind: 'scale', level: 3, title: 'The plan gives no size I could read', text: 'Give one measurement you know. Until then every size is a guess.' }); else if (p.scale.conf < .65) out.push({ id: 'scale', kind: 'scale', level: 2, title: 'Check the scale', text: p.scale.n === 1 ? 'It rests on one printed size only.' : `It comes from ${p.scale.why}.` });
  for (const s of S.list) { const named = s.rooms.filter(r => r.name); if (!s.rooms.length && s.area > .8) out.push({ id: 's' + s.k + Math.round(s.area * 10), kind: 'space', space: s, level: 2, title: 'What is this space?', text: `${s.area.toFixed(1)} m², no name found.` }); }
  p.rooms.forEach((r, i) => { const k = S.at(r.x, r.y); if (k === 1 && Z.area[i] === 0) out.push({ id: r.id, kind: 'room', ref: r.id, level: 3, title: `${r.name || 'A room'} is not closed in`, text: 'A wall or railing round it was missed. Draw it with the Wall tool, or remove the name.' }); else if (r.src !== 'user' && (!r.name || r.conf < .55) && r.type !== 'shaft') out.push({ id: r.id, kind: 'room', ref: r.id, level: 2, title: r.name ? `Is this the ${r.name.toLowerCase()}?` : 'Name this room', text: r.why || 'The lettering was hard to read.' });
    if (r.printed && !r.okSize) { const alone = S.list.find(s => s.rooms.includes(r))?.rooms.length === 1, c = clear(S, r); if (c && alone) { const e = Math.min(Math.max(Math.abs(c.w / r.printed.a - 1), Math.abs(c.h / r.printed.b - 1)), Math.max(Math.abs(c.w / r.printed.b - 1), Math.abs(c.h / r.printed.a - 1))); r.off = e; const lack = Math.min(Math.max(Math.abs(c.w - r.printed.a), Math.abs(c.h - r.printed.b)), Math.max(Math.abs(c.w - r.printed.b), Math.abs(c.h - r.printed.a))); if (e > .09 && lack > .3) out.push({ id: r.id + 'z', kind: 'size', ref: r.id, level: 1, title: `${r.name || 'Room'}: size does not match`, text: `Read as ${r.printed.text}. The drawing measures ${c.w.toFixed(2)} × ${c.h.toFixed(2)} m.` }); } } });
  for (const o of p.ops) if (o.src !== 'user' && o.conf < .6) out.push({ id: o.id, kind: 'op', ref: o.id, level: 2, title: { door: 'Is this a door?', window: 'Is this a window?', slider: 'Is this a sliding door?', opening: 'Is this an open gap?' }[o.kind], text: o.why ? o.why[0].toUpperCase() + o.why.slice(1) + '.' : '' });
  // rooms nobody can walk into
  const reach = new Set(), ind = S.list.filter(s => s.rooms.some(r => r.type !== 'shaft')); const links = p.ops.filter(o => o.kind !== 'window').map(o => S.sides(o)); const main = links.find((l, i) => l.includes(1)); let seed = ind.slice().sort((a, b) => b.area - a.area)[0]; if (seed) { reach.add(seed.k); for (let ch = true; ch;) { ch = false; for (const [a, b] of links) if (a > 1 && b > 1 && reach.has(a) !== reach.has(b)) reach.add(a).add(b), ch = true; } for (const s of ind) if (!reach.has(s.k)) out.push({ id: 'n' + s.rooms[0].id, kind: 'reach', space: s, level: 2, title: `No door into ${s.rooms[0].name.toLowerCase() || 'this room'}`, text: 'Add a door or a gap so people can walk in.' }); }
  for (const s of S.list) { const wet = s.rooms.filter(r => /toilet|bath/.test(r.type)); if (wet.length && s.rooms.length > wet.length) for (const r of wet) out.push({ id: 'w' + r.id, kind: 'room', ref: r.id, level: 2, title: `${r.name || 'A bathroom'} has no door`, text: `It is open to ${s.rooms.find(q => !wet.includes(q)).name.toLowerCase() || 'the next room'}. A wall or its door was missed: add it with the Wall or Door tool.` }); }
  if (!main && p.walls.length) out.push({ id: 'main', kind: 'main', level: 1, title: 'No entrance door found', text: 'Add a door on an outside wall, or start inside the largest room.' });
  return out.sort((a, b) => b.level - a.level);
}
export function rescale(p, f) { // the same drawing at another size
  for (const w of p.walls) { for (const k of ['ax', 'ay', 'bx', 'by']) w[k] *= f; if (w.kind !== 'rail') w.t *= f; } for (const o of p.ops) o.at *= f, o.w *= f; for (const r of p.rooms) r.x *= f, r.y *= f; p.img.px /= f;
}
