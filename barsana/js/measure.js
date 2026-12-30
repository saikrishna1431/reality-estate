// Measurements, an option that is off until you ask for it.
// Room sizes and heights are drawn on the floor and in a corner, doors and windows get their own label, and a second pair of lines shows how far
// you stand from the walls, live as you walk.  Also draws the blueprint of the home with every printed size.
import * as THREE from 'three';
export const ftin = m => { const i = Math.round(m / .0254), f = Math.floor(i / 12); return `${f}'-${i - f * 12}"`; };
const both = m => `${ftin(m)} · ${m.toFixed(2)} m`;
const main = r => r.rects ? r.rects.reduce((m, q) => (q[2] - q[0]) * (q[3] - q[1]) > (m[2] - m[0]) * (m[3] - m[1]) ? q : m) : r.bb;

// full width and depth through the middle of the room: rooms with a recess or a duct are stored as several rectangles
const ext = r => { const q = main(r); if (!r.rects || r.rects.length < 2) return q; const run = (c, i) => { let a = q[i], b = q[i + 2]; for (let n = 0; n < 4; n++) for (const s of r.rects) if (c > s[1 - i] && c < s[3 - i] && s[i] < b + .25 && s[i + 2] > a - .25) { a = Math.min(a, s[i]); b = Math.max(b, s[i + 2]); } return [a, b]; }; const x = run((q[1] + q[3]) / 2, 0), z = run((q[0] + q[2]) / 2, 1); return [x[0], z[0], x[1], z[1]]; };

export class Measure {
  constructor(W, box) {
    this.W = W; this.box = box; this.on = false; this.live = true; this.g = new THREE.Group(); this.pool = []; this.v = new THREE.Vector3(); this.key = '';
    const mat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .95, depthTest: false, depthWrite: false, toneMapped: false });
    this.mRoom = mat(0xff6a2a); this.mLive = mat(0x2f9bff); this.unit = new THREE.BoxGeometry(1, 1, 1);
  }
  bar(m, x0, y0, z0, x1, y1, z1, w) { // a thin bar along one axis
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.scale.set(Math.max(w, Math.abs(x1 - x0)), Math.max(w, Math.abs(y1 - y0)), Math.max(w, Math.abs(z1 - z0))); return m;
  }
  mesh(mat) { const m = new THREE.Mesh(this.unit, mat); m.renderOrder = 30; m.layers.set(1); m.frustumCulled = false; this.g.add(m); return m; }
  set(on) { this.on = on; this.key = ''; this.g.clear(); this.g.removeFromParent(); this.lines = null; this.labels = []; this.liveL = null; this.box.hidden = !on; if (!on) this.box.replaceChildren(), this.pool = []; else this.W.scene.add(this.g); }
  // everything that stays the same while you are in one room
  room(sp, k) {
    const r = sp.D.rooms[k], q = ext(r), m0 = main(r), ox = sp.ox, oz = sp.oz, x0 = q[0] + ox, z0 = q[1] + oz, x1 = q[2] + ox, z1 = q[3] + oz, h = r.h || sp.D.H, y = .03, e = Math.min(.35, (x1 - x0) * .15, (z1 - z0) * .15), w = .022; this.g.clear(); this.labels = []; this.r = { r, x0, z0, x1, z1, h };
    const line = (...a) => this.bar(this.mesh(this.mRoom), ...a, w);
    line(x0, y, z1 - e, x1, y, z1 - e); for (const x of [x0, x1]) line(x, y, z1 - e - .12, x, y, z1 - e + .12); this.labels.push({ p: [(x0 + x1) / 2, y, z1 - e], t: both(x1 - x0), alt: [(x0 + x1) / 2, y, z0 + e] });
    line(x0 + e, y, z0, x0 + e, y, z1); for (const z of [z0, z1]) line(x0 + e - .12, y, z, x0 + e + .12, y, z); this.labels.push({ p: [x0 + e, y, (z0 + z1) / 2], t: both(z1 - z0) });
    line(x0, y, z0 + e, x1, y, z0 + e); line(x1 - e, y, z0, x1 - e, y, z1); this.labels[0].two = [(x0 + x1) / 2, y, z0 + e]; this.labels[1].two = [x1 - e, y, (z0 + z1) / 2];
    if (!r.outdoor || h < 4) { const c = .05; this.corners = [[m0[0] + ox + c, m0[1] + oz + c], [m0[2] + ox - c, m0[1] + oz + c], [m0[2] + ox - c, m0[3] + oz - c], [m0[0] + ox + c, m0[3] + oz - c]]; this.posts = this.corners.map(([x, z]) => { const m = line(x, 0, z, x, h, z); m.visible = false; return m; }); this.labels.push({ corner: 1, p: [0, 1.75, 0], t: `Height ${ftin(h)} · ${h.toFixed(2)} m (estimate)` }); }
    this.opens = []; for (const o of sp.D.open || []) { // doors and windows of this room
      if (!['door', 'window', 'slider', 'vent', 'gap'].includes(o.kind) || o.exit) continue; const x = o.ax === 'x', c = (o.p[0] + o.p[1]) / 2, m = (o.a + o.b) / 2, X = (x ? m : c) + ox, Z = (x ? c : m) + oz; if (X < x0 - .4 || X > x1 + .4 || Z < z0 - .4 || Z > z1 + .4) continue;
      const n = { door: 'Door', window: 'Window', slider: 'Sliding door', vent: 'Vent', gap: 'Opening' }[o.kind], top = Math.min(o.z1, h); this.opens.push([n, o.b - o.a, top - o.z0]); this.labels.push({ small: 1, near: 6, p: [X, Math.min(top - .12, 2.2), Z], t: `${n} ${ftin(o.b - o.a)} × ${ftin(top - o.z0)}` });
      const s = x ? [o.a + ox, 0, c + oz, o.b + ox, 0, c + oz] : [c + ox, 0, o.a + oz, c + ox, 0, o.b + oz]; s[1] = s[4] = o.z0 + .02; line(...s);
    }
    this.liveL = [0, 1].map(() => this.mesh(this.mLive)); this.liveT = [0, 1, 2, 3].map(() => ({ live: 1, p: [0, 0, 0], t: '' })); this.labels.push(...this.liveT); for (const l of this.liveL) l.visible = this.live;
    this.panel(sp, r, x1 - x0, z1 - z0, h);
  }
  panel(sp, r, w, d, h) {
    const P = this.info; if (!P) return; const area = r.rects ? r.rects.reduce((s, q) => s + (q[2] - q[0]) * (q[3] - q[1]), 0) : w * d, row = (a, b) => { const e = document.createElement('div'), i = document.createElement('span'), j = document.createElement('b'); i.textContent = a; j.textContent = b; e.append(i, j); return e; };
    const t = document.createElement('strong'); t.textContent = r.name; P.replaceChildren(t, row('Blueprint', r.printed || 'not printed'), row('In 3D', `${ftin(w)} × ${ftin(d)}`), row('Floor area', `${Math.round(area * 10.7639)} sq ft · ${area.toFixed(1)} m²`), row('Wall height', `${ftin(h)} (estimate)`));
  }
  // distance from a point to the nearest wall along one direction
  cast(x, z, dx, dz) { let l = 40; for (const c of this.W.col) { if (c[6] === 'f' || c[5] < 1.2 || c[4] > 1.2) continue; if (dx ? z > c[1] && z < c[3] : x > c[0] && x < c[2]) { const t = dx > 0 ? c[0] - x : dx < 0 ? x - c[2] : dz > 0 ? c[1] - z : z - c[3]; if (t > -.02 && t < l) l = t; } } return l; }
  tick(pos) {
    if (!this.on) return; const a = this.W.roomAt(pos.x, pos.z); if (a) { const k = a.sp.id + a.k + this.W.f; if (k !== this.key) { this.key = k; this.room(a.sp, a.k); } } if (!this.liveL || !this.live) return; const { x, z } = pos, y = .035, R = this.cast(x, z, 1, 0), L = this.cast(x, z, -1, 0), D = this.cast(x, z, 0, 1), U = this.cast(x, z, 0, -1);
    this.bar(this.liveL[0], x - L, y, z, x + R, y, z, .018); this.bar(this.liveL[1], x, y, z - U, x, y, z + D, .018);
    [[x + Math.min(R * .6, 2.4), z, R], [x - Math.min(L * .6, 2.4), z, L], [x, z + Math.min(D * .6, 2.4), D], [x, z - Math.min(U * .6, 2.4), U]].forEach(([X, Z, d], i) => { const l = this.liveT[i]; l.p = [X, y, Z]; l.t = ftin(d) + ' to wall'; l.off = d < .5 || d >= 40; });
  }
  setLive(v) { this.live = v; for (const l of this.liveL || []) l.visible = v; }
  // labels are page text, placed over the picture; ones that would cover each other are left out
  place(cam, w, h) {
    if (!this.on) return; const used = [], c = cam.position, f = this.v, out = []; const fx = -Math.sin(cam.rotation.y), fz = -Math.cos(cam.rotation.y);
    for (const l of this.labels || []) {
      let p = l.p; if (l.live && (!this.live || l.off)) continue; if (l.two) { const s = q => (q[0] - c.x) * fx + (q[2] - c.z) * fz, u = s(l.p), v = s(l.two); p = v > u ? l.two : l.p; }
      if (l.corner) { let b = -2, n = 0; this.corners.forEach(([x, z], i) => { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1, s = (dx * fx + dz * fz) / d; if (d > .9 && s > b) { b = s; n = i; p = [x, l.p[1], z]; } }); this.posts.forEach((m, i) => { m.visible = i === n; }); }
      if (l.near && Math.hypot(p[0] - c.x, p[2] - c.z) > l.near) continue; f.set(...p).applyMatrix4(cam.matrixWorldInverse); if (f.z > -.3) continue; f.applyMatrix4(cam.projectionMatrix); if (Math.abs(f.x) > .97 || Math.abs(f.y) > .95) continue;
      const x = (f.x + 1) / 2 * w, y = (1 - f.y) / 2 * h, W = l.t.length * 3.7 + 9, H = 13; if (used.some(u => Math.abs(u[0] - x) < u[2] + W && Math.abs(u[1] - y) < 2 * H)) continue; used.push([x, y, W]); out.push([l, x, y]);
    }
    while (this.pool.length < out.length) { const e = document.createElement('span'); this.box.append(e); this.pool.push(e); }
    this.pool.forEach((e, i) => { const o = out[i]; if (!o) { if (!e.hidden) e.hidden = true; return; } e.hidden = false; if (e.textContent !== o[0].t) e.textContent = o[0].t; const k = o[0].live ? 'live' : o[0].small ? 'small' : ''; if (e.className !== k) e.className = k; e.style.transform = `translate(${o[1].toFixed(1)}px,${o[2].toFixed(1)}px) translate(-50%,-50%)`; });
  }
}

// the blueprint of a home or shared room, drawn from the same data the 3D model uses
export function blueprint(sp, here, go) {
  const N = 'http://www.w3.org/2000/svg', D = sp.D, E = (t, o, x) => { const e = document.createElementNS(N, t); for (const k in o) e.setAttribute(k, o[k]); if (x) e.textContent = x; return e; }, R = Object.entries(D.rooms).filter(([k]) => !k.startsWith('lift'));
  const x0 = Math.min(...R.map(r => r[1].bb[0])), y0 = Math.min(...R.map(r => r[1].bb[1])), x1 = Math.max(...R.map(r => r[1].bb[2])), y1 = Math.max(...R.map(r => r[1].bb[3])), big = Math.max(x1 - x0, y1 - y0), u = big / 20, s = E('svg', { viewBox: `${x0 - 1.5 * u} ${y0 - 1.5 * u} ${x1 - x0 + 2 * u} ${y1 - y0 + 2 * u}`, class: 'bp', role: 'img', 'aria-label': 'Blueprint with room sizes, north is up' });
  for (const [k, r] of R) { const g = E('g', { class: k === here ? 'rm on' : r.outdoor ? 'rm out' : 'rm' }); for (const q of r.rects || [r.bb]) g.append(E('rect', { x: q[0], y: q[1], width: q[2] - q[0], height: q[3] - q[1] })); g.onclick = () => go(k); s.append(g); }
  for (const c of D.col) if (c[6] !== 'f' && c[5] > 2 && c[4] < 1 && Math.min(c[2] - c[0], c[3] - c[1]) > .04) s.append(E('rect', { class: 'wl', x: c[0], y: c[1], width: c[2] - c[0], height: c[3] - c[1] }));
  for (const o of D.open || []) if (['window', 'slider', 'vent'].includes(o.kind)) { const x = o.ax === 'x'; s.append(E('rect', { class: 'wn', x: x ? o.a : o.p[0], y: x ? o.p[0] : o.a, width: x ? o.b - o.a : o.p[1] - o.p[0], height: x ? o.p[1] - o.p[0] : o.b - o.a })); }
  for (const d of D.doors || []) if (!d.slide) { const w = d.w, [hx, hy] = d.hinge, a = d.ax === 'x' ? [hx, hy + d.into * w] : [hx + d.into * w, hy], b = d.ax === 'x' ? [hx + d.dir * w, hy] : [hx, hy + d.dir * w], sw = d.ax === 'x' ? (d.dir * d.into > 0 ? 0 : 1) : (d.dir * d.into > 0 ? 1 : 0); s.append(E('path', { class: 'dr', d: `M${hx} ${hy}L${a}A${w} ${w} 0 0 ${sw} ${b}` })); }
  for (const [, r] of R) { // name and size, turned in narrow rooms
    const q = main(r), w = q[2] - q[0], h = q[3] - q[1], cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2, turn = h > w * 1.6 && w < 2.6 * u, W = turn ? h : w, size = r.printed ? r.printed.split(' and ')[0] : `${ftin(w)} × ${ftin(h)}`, f = Math.min(.52 * u, W / (Math.max(r.name.length, size.length) * .56), (turn ? w : h) / 2.7), g = E('g', { class: 'tx', transform: turn ? `rotate(-90 ${cx} ${cy})` : '' });
    if (f < .12 * u) continue; g.append(E('text', { x: cx, y: cy - f * .12, 'font-size': f }, r.name), E('text', { x: cx, y: cy + f * 1.02, 'font-size': f * .9, class: 'sz' }, size)); s.append(g);
  }
  const dim = (a, b, c, d, t, v) => s.append(E('path', { class: 'dm', d: `M${a} ${b}L${c} ${d}M${v ? `${a - .2 * u} ${b}h${.4 * u}M${c - .2 * u} ${d}h${.4 * u}` : `${a} ${b - .2 * u}v${.4 * u}M${c} ${d - .2 * u}v${.4 * u}`}` }), E('text', { class: 'dt', x: (a + c) / 2, y: (b + d) / 2 - .18 * u, 'font-size': .5 * u, transform: v ? `rotate(-90 ${(a + c) / 2} ${(b + d) / 2})` : '' }, t));
  dim(x0, y0 - .5 * u, x1, y0 - .5 * u, both(x1 - x0)); dim(x0 - .5 * u, y0, x0 - .5 * u, y1, both(y1 - y0), 1); return s;
}
