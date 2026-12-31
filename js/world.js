// Buildings you can walk through: 13 towers (corridor on every floor, one open home at a time, lobby, refuge halls) and two clubs.
// Everything indoors uses the building's own metres; `frame` places it on the site.
import * as THREE from 'three';
import { Space } from './space.js';
const dist2 = (q, x, z) => { const dx = q[2] - q[0], dz = q[3] - q[1], t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / (dx * dx + dz * dz || 1))), px = q[0] + dx * t, pz = q[1] + dz * t; return [Math.hypot(x - px, z - pz), px, pz]; };
export const elev = f => f === 0 ? .15 : 4.5 + (f - 1) * 3, REFUGE = [19, 29, 39];

// rooms from whose windows another room of the same home is in sight (worked out by pipeline/leaks.py)
const LEAKS = { A: ['kitchen'], G: ['t1', 'kitchen'], K: ['master', 'toilet1'], O: ['bed2', 't3'], P: ['bed2', 't3'], Q: ['bed2', 't3'], R: ['kitchen'], T: ['kitchen'], U1: ['kitchen'], U2: ['kitchen'], U3: ['kitchen'], V: ['dining'] };
export class World {
  constructor(lib, q) { this.lib = lib; this.q = q; this.scene = new THREE.Scene(); this.cache = new Map(); this.act = []; this.b = null; this.f = 0; this.home = null; this.frame = new THREE.Matrix4(); this.on = {}; this.col = []; this.gen = 0; }
  async init() { const rd = fetch('data/ready.json').then(r => r.json()); rd.catch(() => { }); this.T = await fetch('data/towers.json').then(r => r.json()); this.nf = this.T.nf; try { this.done = new Set(await rd); } catch { this.done = null; } }
  // spaces whose light has not been computed yet stay closed with a message
  ready(id) { return !this.done || this.done.has(id); }
  towerReady(n) { const t = this.tower(n); return this.ready('C' + n) && this.ready(this.unit(t, 0, t.lobby).id); }
  unitReady(t, f, i) { const u = this.unit(t, f, i); return u.kind === 'void' || this.ready(u.id); }
  // ---- loading
  get(id, onBytes) {
    let e = this.cache.get(id); if (!e) { const sp = new Space(this.lib, id); e = { sp, p: sp.load(onBytes).then(async () => { sp.enableMirrors(this.q.mirror || (this.q.low ? 384 : 512), this.q.mirror ? 1e9 : 16); sp.detail(1e4, 1e4); await this.compile(sp); await sp.warm(); return sp; }).catch(err => { this.cache.delete(id); throw err; }) }; this.cache.set(id, e); } e.used = ++this.gen; return e.p;
  }
  async compile(sp) { try { await Promise.race([(async () => { const R = this.lib.renderer; await R.compileAsync(sp.group, this.cam, this.scene); R.setRenderTarget(this.lib.rf.src); const p = R.compileAsync(sp.group, this.cam, this.scene); R.setRenderTarget(null); await p; /* the second set is for drawing reflections */ })(), new Promise(r => setTimeout(r, 6000))]); } catch { /* compiled on first draw instead */ } }
  trim() { const keep = new Set(this.act.map(a => a.sp.id)), l = [...this.cache].filter(([id, e]) => !keep.has(id) && this.lib.live.has(e.sp)).sort((a, b) => a[1].used - b[1].used); while (l.length > this.q.cache) { const [id, e] = l.shift(); this.cache.delete(id); e.sp.dispose(); } }
  show(sp, x, z, tag) { sp.place(x, z); for (const d of sp.doors) { d.t = d.target = 0; sp.pose(d); } this.scene.add(sp.group); this.act.push({ sp, tag }); this.rebuild(); return sp; }
  hide(tag) { this.act = this.act.filter(a => { if (a.tag !== tag) return true; a.sp.group.removeFromParent(); return false; }); this.rebuild(); this.trim(); }
  rebuild() { this.col = []; for (const { sp } of this.act) for (const c of sp.col) { if (c[2] - c[0] < .12 && c[3] - c[1] < .12 && sp.D.doors.some(d => { const [u, v] = d.ax === 'x' ? [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2] : [(c[1] + c[3]) / 2, (c[0] + c[2]) / 2]; return u > d.a + .1 && u < d.b - .1 && v > d.p[0] - .15 && v < d.p[1] + .15; })) continue; /* corner fillers never close a doorway */ const e = c[6] === 'f' ? .09 : 0, a = Math.min(e, (c[2] - c[0]) * .3), b = Math.min(e, (c[3] - c[1]) * .3); /* a little give at furniture, so gaps beside a bed stay passable */ this.col.push([c[0] + a + sp.ox, c[1] + b + sp.oz, c[2] - a + sp.ox, c[3] - b + sp.oz, c[4], c[5], c[6]]); } this.near = null; this.doors = this.act.flatMap(a => a.sp.doors); this.pick = this.act.flatMap(a => a.sp.pick); this.windows = this.act.flatMap(({ sp }) => sp.windows.map(w => w.clone().translate(new THREE.Vector3(sp.ox, 0, sp.oz)))); this.on.change?.(); }
  // ---- buildings
  setFrame(at, rot, y) { this.frame.makeRotationY(-rot * Math.PI / 180); this.frame.setPosition(at[0], y, at[1]); this.at = at; this.rot = rot; this.y = y; }
  toWorld(x, z) { const v = new THREE.Vector3(x, 0, z).applyMatrix4(this.frame); return [v.x, v.z]; }
  clear() { for (const a of this.act) a.sp.group.removeFromParent(); this.act = []; this.home = null; this.b = null; this.rebuild(); }
  tower(n) { return this.T.towers[n - 1]; } club(id) { return this.T.clubs.find(c => c.id === id); }
  get cor() { return this.act.find(a => a.tag === 'cor')?.sp; }
  get homeSp() { return this.act.find(a => a.tag === 'home')?.sp; }
  // what stands behind door i on floor f
  unit(t, f, i) { const [k, x, y] = t.units[i]; if (i === t.lobby && f === 0) return { kind: 'lobby', id: 'L_' + k, x, y, name: 'Entrance lobby' }; if (i === t.lobby && f < 3) return { kind: 'void', type: k }; if (REFUGE.includes(f) && i === t.refuge[0]) { const r = t.refuge[1]; return r.startsWith('RF_') ? { kind: 'refuge', id: r, x: t.refuge[2], y: t.refuge[3], name: 'Refuge area' } : { kind: 'home', id: r, x: t.refuge[2], y: t.refuge[3], type: r }; } return { kind: 'home', id: k, x, y, type: k }; }
  number(f, i) { return `${f || 'G'}${String(i + 1).padStart(2, '0')}`; }
  floorName(f) { return f === 0 ? 'G' : String(f); }
  async enterTower(n, f, onBytes) {
    const t = this.tower(n), g = ++this.nav || (this.nav = 1), jobs = [this.get('C' + n, onBytes)]; if (f === 0) jobs.push(this.get(this.unit(t, 0, t.lobby).id, onBytes)); await Promise.all(jobs); if (g !== this.nav) return false;
    if (this.b?.kind !== 'tower' || this.b.n !== n) { this.clear(); this.b = { kind: 'tower', n, t }; this.show(await this.get('C' + n), 0, 0, 'cor'); } return this.setFloor(f);
  }
  async setFloor(f) {
    const t = this.b.t; if (this.home) { this.hide('home'); this.home = null; } this.f = f; this.setFrame(t.at, 0, elev(f)); const c = this.cor; for (const d of c.doors) { d.t = d.target = 0; c.pose(d); }
    c.label((k, i) => k === 'floor' ? this.floorName(f) : k === 'stair' ? 'STAIRS ' + this.floorName(f) : this.unit(t, f, i).kind === 'home' ? this.number(f, i) : this.unit(t, f, i).kind === 'refuge' ? 'REFUGE' : 'LOBBY');
    if (f === 0) await this.openHome(t.lobby, true); this.on.change?.(); return true;
  }
  mainDoor(i) { return this.cor.doors.find(d => d.go === i); }
  async openHome(i, instant) { // loads the home, then swings its door
    const t = this.b.t, f = this.f, u = this.unit(t, f, i), d = this.mainDoor(i); if (u.kind === 'void') return 'void'; if (!this.ready(u.id)) return 'soon'; if (this.home?.i === i) { d.target = d.target ? 0 : 1; return 'ok'; }
    const cor = this.cor, k = ++this.want || (this.want = 1), sp = await this.get(u.id); if (this.cor !== cor || this.f !== f || k !== this.want) return 'late';
    if (this.home) { const o = this.mainDoor(this.home.i); o.target = 0; if (instant) { o.t = 0; cor.pose(o); } if (o.t > 0) { await new Promise(r => { const w = () => o.t > 0 && this.cor === cor ? setTimeout(w, 60) : r(); w(); }); } if (this.cor !== cor || this.f !== f) return 'late'; this.hide('home'); }
    this.home = { i, ...u }; this.show(sp, u.x, u.y, 'home'); this.lib.live.has(sp) && sp.label(q => q === 'club' ? '' : ''); if (instant && sp.queue?.length) sp.stepProbe(this.scene, true, { x: sp.first.wpos.x, z: sp.first.wpos.z }); d.target = 1; if (instant) { d.t = 1; cor.pose(d); } return 'ok';
  }
  async enterClub(id, fl, onBytes) {
    const c = this.club(id), g = ++this.nav || (this.nav = 1), F = c.floors[fl], sp = await this.get(F.id, onBytes); if (g !== this.nav) return false; this.clear(); this.b = { kind: 'club', id, c }; this.f = fl; this.setFrame(c.at, c.rot, F.y); this.show(sp, 0, 0, 'club'); sp.label(k => k === 'club' ? c.name : F.label); this.on.change?.(); return true;
  }
  // true where the outside of the visitor's own building can be in view: on a balcony, at its door, and in those rooms
  facing(x, z) { if (this.b?.kind !== 'tower') return null; /* the club terraces are open to the sky and complete in themselves */ for (const { sp } of this.act) { if (!sp.cover) continue; if (sp.onBalcony(x, z)) return sp; const k = LEAKS[sp.id] && sp.roomAt(x, z); if (k && LEAKS[sp.id].includes(k)) return sp; } return null; }
  // ---- queries
  roomAt(x, z) { for (const a of [...this.act].reverse()) { const k = a.sp.roomAt(x, z); if (k) return { sp: a.sp, k, r: a.sp.D.rooms[k], tag: a.tag }; } return null; }
  resolve(p, r) {
    if (!this.near || Math.hypot(p.x - this.near.x, p.z - this.near.z) > 1.2) { const R = 1.8; this.near = { x: p.x, z: p.z, c: this.col.filter(c => c[0] < p.x + R && c[2] > p.x - R && c[1] < p.z + R && c[3] > p.z - R), d: this.doors.filter(d => Math.hypot(d.hinge[0] + d.sp.ox - p.x, d.hinge[1] + d.sp.oz - p.z) < R + 1.4) }; }
    for (let it = 0; it < 4; it++) {
      let hit = false; for (const c of this.near.c) { const qx = Math.max(c[0], Math.min(p.x, c[2])), qz = Math.max(c[1], Math.min(p.z, c[3])), dx = p.x - qx, dz = p.z - qz, d = dx * dx + dz * dz; if (d >= r * r) continue; hit = true;
        if (d > 1e-9) { const l = Math.sqrt(d); p.x = qx + dx / l * r; p.z = qz + dz / l * r; } else { const e = [p.x - c[0], c[2] - p.x, p.z - c[1], c[3] - p.z], m = e.indexOf(Math.min(...e)); if (m === 0) p.x = c[0] - r; else if (m === 1) p.x = c[2] + r; else if (m === 2) p.z = c[1] - r; else p.z = c[3] + r; } }
      for (const d of this.near.d) { if (d.t > .9) continue; /* a door that stands open never blocks the way */ const [l, qx, qz] = dist2(d.sp.seg(d), p.x, p.z), R = r + .02; if (l < R && l > 1e-6) { hit = true; p.x = qx + (p.x - qx) / l * R; p.z = qz + (p.z - qz) / l * R; } }
      if (!hit) break;
    }
  }
  // room to stand while planning a route: closed inner doors count as open because they open as you reach them
  room4(x, z, r) { for (const c of this.col) { const dx = x - Math.max(c[0], Math.min(x, c[2])), dz = z - Math.max(c[1], Math.min(z, c[3])); if (dx * dx + dz * dz < r * r) return false; } for (const d of this.doors) { if (d.t > .9 || d.t < .5 && d.go === undefined && d.lift === undefined) continue; if (dist2(d.sp.seg(d), x, z)[0] < r + .02) return false; } return !!(this.roomAt(x, z) || this.roomAt(x - .25, z) || this.roomAt(x + .25, z) || this.roomAt(x, z - .25) || this.roomAt(x, z + .25)); /* thresholds belong to no room */ }
  blocked(x, z, r) { const p = { x, z }; this.resolve(p, r); return Math.hypot(p.x - x, p.z - z) > .01; }
  update(dt, pl, room) {
    for (const d of this.doors) {
      if (d.t === d.target) continue; if (d.t === 0 && d.go === undefined && d.sp.late) { const k = d.sp.behind(d); if (k) { this.lib.hurry = k; continue; } } /* opens as soon as the room behind it is furnished */ const t0 = d.t, s = dt / .9; d.t = d.target > d.t ? Math.min(d.target, d.t + s) : Math.max(d.target, d.t - s);
      if (pl && !d.slide && dist2(d.sp.seg(d), pl.x, pl.z)[0] < .22) { const p = { x: pl.x, z: pl.z }; this.resolve(p, .2); if (dist2(d.sp.seg(d), p.x, p.z)[0] > .19 && Math.hypot(p.x - pl.x, p.z - pl.z) < .3) { pl.x = p.x; pl.z = p.z; } else d.t = t0; } /* a moving door nudges you aside, or waits if you are pinned */
      d.sp.pose(d);
    }
    for (const { sp } of this.act) sp.showMirrors?.(room);
  }
  // a clear standing point with an open view: walls, wardrobes and door leaves count as blockers, furniture in view counts for it
  spot(sp, k, r = .24) {
    sp.spots ??= {}; const c0 = sp.spots[k]; if (c0) return [c0[0] + sp.ox, c0[1] + sp.oz, c0[2]]; const R = sp.D.rooms[k], [a, b, c, d] = R.bb, st = Math.max(.3, Math.max(c - a, d - b) / 14); let best = null;
    const X0 = a + sp.ox - 1, X1 = c + sp.ox + 1, Z0 = b + sp.oz - 1, Z1 = d + sp.oz + 1, near = this.col.filter(q => q[0] < X1 && q[2] > X0 && q[1] < Z1 && q[3] > Z0), bed = q => q[6] === 'f' && q[5] < 1.8 && (q[2] - q[0]) * (q[3] - q[1]) > 1.2, tall = near.filter(q => q[5] > 1.35 && q[4] < 1.5 && !bed(q)).map(q => q.slice(0, 4)), low = near.filter(q => (q[5] <= 1.35 || bed(q)) && (q[2] - q[0]) * (q[3] - q[1]) > .16).map(q => [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2, Math.min((q[2] - q[0]) * (q[3] - q[1]), 3.5) * .55 + .3]).concat(this.windows.filter(w => w.max.x > X0 && w.min.x < X1 && w.max.z > Z0 && w.min.z < Z1).map(w => [(w.min.x + w.max.x) / 2, (w.min.z + w.max.z) / 2, 1.1, 1]));
    for (const D of this.doors) { const t = D.t; if (D.go !== undefined) D.t = 1; const g = D.sp.seg(D); D.t = t; if (g[0] > X0 - 2 && g[0] < X1 + 2 && g[1] > Z0 - 2 && g[1] < Z1 + 2) for (let i = 0; i < 4; i++) { const u = i / 4, v = (i + 1) / 4, x = [g[0] + (g[2] - g[0]) * u, g[0] + (g[2] - g[0]) * v], z = [g[1] + (g[3] - g[1]) * u, g[1] + (g[3] - g[1]) * v]; tall.push([Math.min(...x) - .02, Math.min(...z) - .02, Math.max(...x) + .02, Math.max(...z) + .02]); } }
    const N = 36, dir = [...Array(N)].map((_, i) => [-Math.sin(i * Math.PI / 18), -Math.cos(i * Math.PI / 18)]), len = new Float32Array(N), hit = (X, Z, dx, dz, q) => { let l = 0, h = 9; for (const [o, e, m, n] of [[X, dx, q[0], q[2]], [Z, dz, q[1], q[3]]]) { if (Math.abs(e) < 1e-6) { if (o < m || o > n) return 9; continue; } let u = (m - o) / e, v = (n - o) / e; if (u > v) [u, v] = [v, u]; l = Math.max(l, u); h = Math.min(h, v); } return l <= h ? l : 9; }, cast = (X, Z, dx, dz) => { let l = 9; for (const q of tall) l = Math.min(l, hit(X, Z, dx, dz, q)); return l; };
    for (let x = a + .35; x < c - .2; x += st) for (let z = b + .35; z < d - .2; z += st) {
      const X = x + sp.ox, Z = z + sp.oz; if ([[0, 0], [.22, 0], [-.22, 0], [0, .22], [0, -.22]].some(([u, v]) => sp.roomAt(X + u, Z + v) !== k) || near.some(q => X > q[0] - .1 && X < q[2] + .1 && Z > q[1] - .1 && Z < q[3] + .1) || this.blocked(X, Z, r)) continue; for (let i = 0; i < N; i++) len[i] = cast(X, Z, ...dir[i]); const inn = R.outdoor && dir.map(v => [.8, 1.6, 2.6, 4].some(l => { const o = sp.roomAt(X + v[0] * l, Z + v[1] * l); return o && o !== k && !sp.D.rooms[o].outdoor; }) ? 1 : 0); /* balconies face the open air */
      const see = low.map(q => { const l = Math.hypot(q[0] - X, q[1] - Z); return l > 1 && l < 6 && cast(X, Z, (q[0] - X) / l, (q[1] - Z) / l) > l - (q[3] ? .5 : .2) ? [Math.atan2(X - q[0], Z - q[1]), q[2]] : null; }).filter(v => v);
      for (let i = 0; i < N; i++) { let s = 0; for (let j = -4; j <= 4; j++) { const l = len[(i + j + N) % N]; s += Math.min(l, 6) / 9 - (l < 1.3 ? .55 : l < 2 ? .15 : 0); } const an = i * Math.PI / 18; let n = 0; for (const q of see) { const e = Math.abs(Math.atan2(Math.sin(q[0] - an), Math.cos(q[0] - an))); if (e < .6) n += (1 - e) * q[1]; } s += Math.min(n, 4) * .55 + (i % 9 ? .2 : 0); if (inn) for (let j = -3; j <= 3; j++) s -= inn[(i + j + N) % N]; const fx = X + dir[i][0] * .7, fz = Z + dir[i][1] * .7; for (const q of near) if (q[5] > .9 && q[4] < 1.5 && q[0] < fx + .3 && q[2] > fx - .3 && q[1] < fz + .3 && q[3] > fz - .3) { s -= .6; break; } if (!best || s > best[3]) best = [x, z, an, s]; }
    }
    best ??= [(a + c) / 2, (b + d) / 2, 0]; sp.spots[k] = best; return [best[0] + sp.ox, best[1] + sp.oz, best[2]];
  }
  // one small piece of a room reflection; true while there is more to do nearby
  stepProbe(at, whole, rest) { for (const { sp } of [...this.act].reverse()) if ((sp.job || sp.queue?.length) && sp.stepProbe(this.scene, whole, at, rest)) return this.more = true; return this.more = false; }
  // does this room already have its own reflection, or none waiting
  reflected(k) { const sp = this.homeSp; return !sp || !sp.probes[k] || !!sp.probes[k].rt || !(sp.job || sp.queue?.length); }
  detail(x, z) { const d = this.dt; if (d && d[2] === this.act.length && d[3] === this.act.at(-1)?.sp && Math.hypot(d[0] - x, d[1] - z) < .35) return; this.dt = [x, z, this.act.length, this.act.at(-1)?.sp]; for (const { sp } of this.act) sp.detail(x, z, this.q.low ? 1 : this.q.mirror ? .55 : .75); }
}
