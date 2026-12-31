// The grounds as seen from above: the same buildings as the walkthrough (js/community.js), plus open land with numbered plots, buildings that rise,
// colours for availability, and a tower that can be cut open at any floor.  Nothing in js/ is changed for this.
import * as THREE from 'three';
import { Community } from '../js/community.js';
import { elev } from '../js/world.js';
const RND = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export const FREE = [.10, .52, .20], SOLD = [.72, .07, .05], WARM = [1, .42, .08];

export class Aerial extends Community {
  constructor(tex, q, cfg) {
    super(tex, q); this.cfg = cfg; this.high = true; this.on = 1; this.open = null; this.status = new Map();
    this.A = { uRise: { value: 1 }, uSpan: { value: new THREE.Vector4(-300, 600, 130, 1) }, uOb: { value: new THREE.Vector4(0, 0, 0, 0) }, uOy: { value: 1e5 }, uStat: { value: 0 } };
  }
  // adds growth, the cut and availability colours to the facade shader
  facadeMat(base) {
    const m = super.facadeMat(base), was = m.onBeforeCompile, role = this.role || 'plain', A = this.A; this.role = null; /* only the first one: clubs, gate and neighbours always stay */ const glow = s => { const a = '(.10+.30*fract(gH*91.))'; if (!s.fragmentShader.includes(a)) console.warn('window light not found'); s.fragmentShader = s.fragmentShader.replace(a, '(.30+.62*fract(gH*91.))').replace('mix(vec3(1.,.52,.20),vec3(.95,.78,.52),fract(gH*37.))', 'mix(vec3(1.,.44,.12),vec3(1.,.62,.28),fract(gH*37.))'); }; /* windows have to read from 300 m away */
    if (role === 'plain') { m.onBeforeCompile = (s, r) => { was.call(m, s, r); glow(s); }; m.customProgramCacheKey = () => 'ab-plain'; return m; }
    const cut = `float tp=(uRise*1.5-.5*clamp((vP.x-uSpan.x)/uSpan.y,0.,1.))*${role === 'villa' ? '11.' : 'uSpan.z'};if(uRise<1.&&vP.y>tp)discard;if(vP.y>uOy&&vP.x>uOb.x&&vP.z>uOb.y&&vP.x<uOb.z&&vP.z<uOb.w)discard;`;
    m.onBeforeCompile = (s, r) => {
      was.call(m, s, r); glow(s); Object.assign(s.uniforms, A);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS;varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=aS;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRise,uOy,uStat;uniform vec4 uSpan,uOb;varying float vS;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + cut)
        .replace('#include <lights_physical_fragment>', `if(uRise<1.)totalEmissiveRadiance+=vec3(1.,.42,.08)*1.6*smoothstep(tp-.9,tp,vP.y);
if(uStat>0.&&vS>.5){float lu=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=mix(diffuseColor.rgb,(vS>1.5?vec3(${SOLD}):vec3(${FREE}))*(.45+1.1*lu),uStat*.86);totalEmissiveRadiance*=1.-.8*uStat;}
#include <lights_physical_fragment>`);
    }; m.customProgramCacheKey = () => 'ab-' + role; return m;
  }
  // from high up the grass picture would show its repeats, so it fades into its own mean colour with distance
  ground() {
    super.ground(); const m = this.groundMesh.material, was = m.onBeforeCompile, G = this.tex.info.grass.map(v => v.toFixed(4)), a = 'vec3 g=mix(texture2D(tG,vG/2.3).rgb,texture2D(tG,vG.yx/7.1).rgb,.45)*';
    m.onBeforeCompile = (s, r) => { was.call(m, s, r); if (s.fragmentShader.includes(a)) s.fragmentShader = s.fragmentShader.replace(a, `float fz=smoothstep(50.,240.,length(vViewPosition));vec3 g=mix(mix(texture2D(tG,vG/2.3).rgb,texture2D(tG,vG.yx/7.1).rgb,.45),mix(vec3(${G}),texture2D(tG,vG.yx/53.).rgb,.35),fz*.9)*`); }; m.customProgramCacheKey = () => 'ab-ground';
  }
  async facades(W, onBytes) {
    this.role = 'tower'; await super.facades(W, onBytes); const x = W.T.towers.flatMap(t => [t.box[0], t.box[2]]); this.top = Math.max(...this.tw.map(t => t.B.max.y));
    this.A.uSpan.value.set(Math.min(...x), Math.max(1, Math.max(...x) - Math.min(...x)), this.top + 6, 1);
    this.towers = this.scene.children.filter(o => o.isMesh && !o.isInstancedMesh && o.material === this.facade); this.solidB = this.scene.children.find(o => o.isMesh && o.material.colorWrite === false);
    for (const m of Object.values(this.mod)) for (const L of ['n', 'f']) { const a = m['s' + L] = new THREE.InstancedBufferAttribute(new Float32Array(m.l.length), 1); a.setUsage(THREE.DynamicDrawUsage); m[L].geometry.setAttribute('aS', a); }
  }
  villas() {
    const n = this.scene.children.length, keep = this.facadeV; this.role = 'villa'; const vm = this.facadeMat(); super.villas(); this.facadeV = keep; const add = this.scene.children.slice(n); this.houses = null;
    if (this.D.villas.length) {
      const g = this.houses = add[0], G = g.children[0].geometry, P = G.attributes.position, V = this.D.villas, S = new Uint8Array(P.count), I = this.vi = new Int16Array(P.count), cell = new Map(), key = (x, z) => Math.floor(x / 6) + '|' + Math.floor(z / 6);
      V.forEach(([, x, z, w, d], i) => { for (let a = x - w / 2 - 6; a < x + w / 2 + 6; a += 3) for (let b = z - d / 2 - 6; b < z + d / 2 + 6; b += 3) { const k = key(a, b), l = cell.get(k) || new Set(); l.add(i); cell.set(k, l); } });
      for (let k = 0; k < P.count; k++) { const x = P.getX(k), z = P.getZ(k); let b = 1e9; for (const i of cell.get(key(x, z)) || []) { const v = V[i], e = Math.max(Math.abs(x - v[1]) / v[3], Math.abs(z - v[2]) / v[4]); if (e < b) { b = e; I[k] = i; } } }
      this.vs = new THREE.BufferAttribute(S, 1); for (const c of g.children) { c.geometry.setAttribute('aS', this.vs); c.material = vm; } this.roofs(vm); this.houses.add(this.roof);
      if (this.cfg.around) this.around(add[1]);
    }
    this.plots();
  }
  // what stands on a villa roof: parapet, stair head, water tank, solar panels, air-conditioning units (illustrative)
  roofs(mat) {
    const R = RND(11), R2 = RND(29), B = [], put = (x, y, z, w, h, d, c, k = 0) => B.push([x, y, z, w, h, d, c, k]), W = [.86, .84, .78], cap = [.62, .60, .56], pv = [.012, .02, .05];
    for (const [, x, z, w0, d0] of this.D.villas) {
      const w = w0 * .5, d = d0 * .5, s = R() < .5 ? -1 : 1, X = a => x + a * s, x0 = -w * .3 - .5, x1 = w, zt = d * .8 + .5, y = 9.92, L = x1 - x0, m = (x0 + x1) / 2;
      put(X(m), y, z, L - .3, .03, zt * 2 - .3, [.50, .44, .37]); for (const q of [-1, 1]) put(X(m), y, z + q * (zt - .09), L, .62, .18, W); for (const a of [x0 + .09, x1 - .09]) put(X(a), y, z, .18, .62, zt * 2, W);
      const q = R2() < .5 ? 1 : -1, sx = x1 - 1.55; put(X(sx), y, z + q * (zt - 1.75), 2.6, 2.3, 3.0, W); put(X(sx), y + 2.3, z + q * (zt - 1.75), 2.9, .14, 3.3, cap); put(X(sx - .1), y + 2.44, z + q * (zt - 1.6), 1.15, 1.1, 1.15, R2() < .5 ? [.05, .05, .055] : [.78, .78, .76]);
      const n = Math.max(1, Math.min(3, Math.floor((L - 1.6) / 1.15))); if (R2() < .8) for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) put(X(x0 + 1 + i * 1.12), y + .34, z - q * (zt - 1.4 - j * 1.75), 1.02, .05, 1.65, pv, 1);
      put(X(x0 + .8), y, z + q * (zt - .7), .85, .7, .34, [.7, .7, .68]); put(X(-w * .72), 7.06, z + R2() * d - d * .5, .85, .7, .34, [.7, .7, .68]); put(X(-w * .55), 7.07, z, w * .72, .025, d * 1.5, [.42, .24, .15]);
    }
    const m = this.roof = new THREE.Mesh(this.boxes(B), mat); m.castShadow = m.receiveShadow = true;
  }
  // many plain boxes as one mesh: x, floor, z, width, height, depth, colour, 1 = solar glass
  boxes(B) {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), n = g.attributes.position.count; const p = [], N = [], u = [], c = [], ix = []; B.forEach(([x, y, z, w, h, d, col, k], b) => { const o = p.length / 3; for (let i = 0; i < n; i++) { const a = g.attributes, X = a.position.getX(i) * w, Y = a.position.getY(i) * h, Z = a.position.getZ(i) * d; p.push(x + X, y + Y, z + Z); const nx = a.normal.getX(i), ny = a.normal.getY(i), nz = a.normal.getZ(i); N.push(nx, ny, nz); if (ny > .5 || ny < -.5) u.push(X, Z); else if (nx) u.push(Z, Y); else u.push(X, Y); c.push(...col, k ? 1 : 0); } for (const i of g.index.array) ix.push(o + i); });
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); G.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); G.setIndex(ix); G.setAttribute('aS', new THREE.BufferAttribute(new Uint8Array(p.length / 3), 1)); return G;
  }
  // the houses outside the boundary get wall colours, concrete roofs, parapets, stair heads and tanks (a backdrop, not a survey)
  around(group) {
    const W = [[.80, .74, .62], [.72, .58, .44], [.62, .64, .62], [.78, .66, .52], [.55, .62, .66], [.84, .80, .72], [.70, .50, .40], [.66, .70, .58]], R = RND(77), X = this.D.ctx, B = [], G = group.children[0].geometry, P = G.attributes.position, N = G.attributes.normal, C = G.attributes.color, col = X.map(() => { const c = W[Math.floor(R() * W.length)], k = .5 + .2 * R(); return c.map(v => v * k); }), cell = new Map();
    X.forEach(([x, z, w, d, h], i) => { for (let a = x - w / 2 - 9; a < x + w / 2 + 9; a += 4) for (let b = z - d / 2 - 9; b < z + d / 2 + 9; b += 4) { const k = Math.floor(a / 8) + '|' + Math.floor(b / 8); (cell.get(k) || cell.set(k, new Set()).get(k)).add(i); } const c = col[i], t = .16, e = [.52, .50, .46]; for (const s of [-1, 1]) { B.push([x, h, z + s * (d / 2 - t / 2), w, .8, t, c], [x + s * (w / 2 - t / 2), h, z, t, .8, d, c]); } const q = R() < .5 ? 1 : -1; B.push([x + q * (w / 2 - 1.7), h, z - q * (d / 2 - 2), 2.6, 2.3, 3.2, c], [x + q * (w / 2 - 1.7), h + 2.3, z - q * (d / 2 - 2), 3, .15, 3.6, e], [x - q * (w / 2 - 1.4), h, z + q * (d / 2 - 1.4), 1.3, 1.5, 1.3, R() < .5 ? [.03, .03, .035] : [.7, .7, .68]]); if (h > 5) B.push([x, h * .5, z, w + .5, .22, d + .5, e]); });
    for (let k = 0; k < P.count; k++) { const x = P.getX(k), z = P.getZ(k); if (C.getW(k) > .3) continue; for (const i of cell.get(Math.floor(x / 8) + '|' + Math.floor(z / 8)) || []) { const c = X[i]; if (Math.abs(x - c[0]) < c[2] / 2 + .05 && Math.abs(z - c[1]) < c[3] / 2 + .05) { C.setXYZ(k, ...(N.getY(k) > .5 ? [.40, .385, .36] : col[i])); break; } } } C.needsUpdate = true;
    const m = new THREE.Mesh(this.boxes(B), this.facadeV); m.castShadow = m.receiveShadow = true; this.scene.add(m);
  }
  // open land: every villa plot with its number on the ground, and the outline of every tower
  plots() {
    const V = this.D.villas, low = this.q.low, n = V.length + this.D.towers.length, cols = Math.ceil(Math.sqrt(n * 2)), rows = Math.ceil(n / cols), cw = low ? 96 : 160, ch = cw / 2, c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * ch; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    const text = (i, a, b) => { const X = (i % cols + .5) * cw, Y = Math.floor(i / cols) * ch; x.font = `800 ${ch * .7}px system-ui,sans-serif`; x.fillText(a, X, Y + ch * (b ? .38 : .52)); if (b) { x.font = `700 ${ch * .25}px system-ui,sans-serif`; x.fillText(b, X, Y + ch * .85); } }, uv = i => { const a = i % cols / cols, b = 1 - Math.floor(i / cols) / rows; return [a, b - 1 / rows, a + 1 / cols, b]; };
    const quad = () => ({ p: [], u: [], n: [], s: [], i: [] }), put = (g, x0, z0, x1, z1, y, q = [0, 0, 1, 1], id = -1) => { const o = g.p.length / 3; g.p.push(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0); g.n.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); g.u.push(q[0], q[1], q[2], q[1], q[2], q[3], q[0], q[3]); g.s.push(id, id, id, id); g.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }, geo = g => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); G.setIndex(g.i); return G; };
    const soil = quad(), edge = quad(), num = quad(), W = .16; V.forEach(([, x, z, w, d], i) => { const a = x - w / 2 + .35, b = x + w / 2 - .35, e = z - d / 2 + .35, f = z + d / 2 - .35; put(soil, a, e, b, f, .1, [a, e, b, f], i); for (const q of [[a, e, b, e + W], [a, f - W, b, f], [a, e, a + W, f], [b - W, e, b, f]]) put(edge, ...q, .13); text(i, String(i + 1), `${w.toFixed(1)} × ${d.toFixed(1)} m`); const nw = Math.min(w * .96, 13); put(num, x - nw / 2, z - nw / 4, x + nw / 2, z + nw / 4, .15, uv(i)); });
    this.D.towers.forEach((t, k) => { const R = [...t.units, ...t.core], e = this.cfg.pad || .15; let B = [1e9, 1e9, -1e9, -1e9]; for (const r of R) { put(soil, r[0] - e, r[1] - e, r[2] + e, r[3] + e, .1, r, -1); B = [Math.min(B[0], r[0]), Math.min(B[1], r[1]), Math.max(B[2], r[2]), Math.max(B[3], r[3])]; } const i = V.length + k, X = (B[0] + B[2]) / 2, Z = (B[1] + B[3]) / 2, w = Math.min(34, Math.max(B[2] - B[0], 16) * .8); if (this.D.towers.length > 1) x.clearRect(i % cols * cw, Math.floor(i / cols) * ch, cw, ch), x.font = `700 ${ch * .4}px system-ui,sans-serif`, x.fillText('Tower ' + (k + 1), (i % cols + .5) * cw, (Math.floor(i / cols) + .5) * ch, cw * .9); else x.clearRect(i % cols * cw, Math.floor(i / cols) * ch, cw, ch), x.font = `700 ${ch * .3}px system-ui,sans-serif`, x.fillText('69 homes here', (i % cols + .5) * cw, (Math.floor(i / cols) + .5) * ch, cw * .9); put(num, X - w / 2, Z - w / 4, X + w / 2, Z + w / 4, .15, uv(i)); });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; const T = this.tex, off = k => ({ polygonOffset: true, polygonOffsetFactor: -k * 2, polygonOffsetUnits: -k * 6 }); const G = this.land0 = new THREE.Group(), sm = this.soilM = new THREE.MeshStandardMaterial({ roughness: .97, ...off(1) }), tE = { value: T.get('earth', true, 1) }, tN = { value: T.get('noise', false, 1) };
    sm.onBeforeCompile = s => { s.uniforms.tE = tE; s.uniforms.tN = tN; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aK;varying vec3 vK;varying vec2 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=aK;vE=position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vK;varying vec2 vE;uniform sampler2D tE,tN;').replace('#include <map_fragment>', 'vec3 er=mix(texture2D(tE,vE/3.).rgb*1.6,vec3(.235,.150,.085),.68)*(.86+.28*texture2D(tN,vE/41.).g)*(.9+.2*texture2D(tN,vE.yx/7.3).b);diffuseColor.rgb=vK.x>=0.?mix(er,vK*(.55+.6*texture2D(tN,vE/7.).r),.8):er;'); }; sm.customProgramCacheKey = () => 'ab-soil';
    const sg = geo(soil), K = this.kc = new THREE.BufferAttribute(new Float32Array(soil.s.length * 3).fill(-1), 3); this.ks = soil.s; sg.setAttribute('aK', K); const a = new THREE.Mesh(sg, sm), b = new THREE.Mesh(geo(edge), new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: .8, ...off(2) })), d = this.numM = new THREE.Mesh(geo(num), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, ...off(3) })); for (const m of [a, b]) m.receiveShadow = true; d.renderOrder = 3; G.add(a, b, d); G.visible = false; this.scene.add(G);
  }
  // colours: 1 available, 2 sold; key 'v12' or 'tower,floor,index'
  setStatus(map) {
    this.status = map; if (this.vs) { for (let k = 0; k < this.vi.length; k++) this.vs.array[k] = map.get('v' + this.vi[k]) || 0; this.vs.needsUpdate = true; }
    this.paint(this.showS); this.stale = true;
  }
  paint(on) { this.showS = on; if (!this.kc) return; this.ks.forEach((i, k) => { const s = on && i >= 0 && this.status.get('v' + i); this.kc.setXYZ(k, ...(s ? s > 1 ? SOLD : FREE : [-1, -1, -1])); }); this.kc.needsUpdate = true; this.land0.visible = this.gone || this.A.uRise.value < 1 || !!this.keepLand; }
  // built: 0 open land … 1 finished
  build(v) {
    const was = this.gone; this.gone = v <= 0; this.A.uRise.value = v; for (const m of this.towers) m.visible = !this.gone; if (this.houses) this.houses.visible = !this.gone; if (this.solidB) this.solidB.visible = v >= 1; for (const o of this.doors || []) o.visible = v >= 1; if (this.pots0) this.pots0.visible = v >= 1; this.land0.visible = v < 1; const sh = v >= 1; for (const m of this.towers) m.castShadow = sh && !this.q.low; if (this.houses) for (const m of this.houses.children) m.castShadow = sh; for (const m of Object.values(this.mod)) m.n.castShadow = m.f.castShadow = sh && !this.q.low; if (was !== this.gone) this.stale = true;
  }
  // cut the tower n open at floor f; null closes it
  cutAt(o, box) { this.open = o; this.stale = true; if (o) { this.A.uOb.value.set(box[0] - 9, box[1] - 9, box[2] + 9, box[3] + 9); this.A.uOy.value = elev(o.f) + (o.h || 2.3); } else this.A.uOy.value = 1e5; this.dirty = true; }
  refill(x, y, z, force, all) {
    let see = 0; for (const t of this.tw) if (all || !this.fr || this.fr.intersectsBox(t.B)) see |= 1 << t.n; if (this.gone) see = 0;
    const c = this.rc, step = this.high ? Math.max(5, y * .06) : 5, moved = !c || Math.hypot(c[0] - x, c[1] - y, c[2] - z) >= step; if (!force && !this.stale && !moved && this.see === see) return; if (moved || force) this.rc = [x, y, z]; else [x, y, z] = c; this.see = see; this.stale = false; const R = this.q.near ** 2, o = this.open, st = this.status, fl = o?.f ?? 1e9;
    for (const m of Object.values(this.mod)) {
      let a = 0, b = 0; const A = m.n.instanceMatrix, F = m.f.instanceMatrix, sn = m.sn?.array, sf = m.sf?.array; for (const p of m.l) { if (!(see >> p[3] & 1) || o && o.n === p[3] && p[4] > fl) continue; const n = (p[6] - x) ** 2 + (p[1] - y) ** 2 + (p[7] - z) ** 2 < R, t = n ? A.array : F.array, i = n ? a++ : b++, k = i * 16 + 12; t[k] = p[0]; t[k + 1] = p[1]; t[k + 2] = p[2]; if (sn) (n ? sn : sf)[i] = (p.k ??= p[3] + ',' + p[4] + ',' + p[5], st.get(p.k)) || 0; }
      m.n.count = a; m.f.count = b; m.n.visible = a > 0; m.f.visible = b > 0; for (const [r, k] of [[m.nr, a], [m.fr, b]]) if (r) { r.count = k; r.visible = k > 0 && this.A.uRise.value >= 1; } for (const [v, n] of [[A, a], [F, b]]) if (n) { v.clearUpdateRanges(); v.addUpdateRange(0, n * 16); v.needsUpdate = true; } if (sn) m.sn.needsUpdate = m.sf.needsUpdate = true;
    }
    for (const q of Object.values(this.club)) { const n = Math.hypot(q.x - x, q.z - z, y) < this.q.near + 45; q.n.visible = n; q.f.visible = !n; }
  }
  // trees: from high up the sorting into near and far ones only needs redoing after a longer move, and low plants stay in the picture
  culling() {
    const T = this.land?.trees, L = this.D.lake; if (T && L.length) { const M = new THREE.Matrix4(), e = M.elements; for (let k = 0; k < T.count; k++) { T.getMatrixAt(k, M); const X = e[12], Z = e[14]; let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) if ((L[i][1] > Z) !== (L[j][1] > Z) && X < (L[j][0] - L[i][0]) * (Z - L[i][1]) / (L[j][1] - L[i][1]) + L[i][0]) c = !c; if (c) T.setMatrixAt(k, M.makeScale(0, 0, 0)); } T.instanceMatrix.needsUpdate = true; } // no trees standing in the water
    const seen = new Set(); this.scene.traverse(o => { const C = o.isMesh && !o.isInstancedMesh && o.geometry.attributes.color, P = C && o.geometry.attributes.position; if (!C || C.itemSize < 4 || seen.has(C)) return; seen.add(C); let ch = 0; for (let k = 0; k < C.count; k++) if (P.getY(k) > 9 && Math.abs(C.getX(k) - .0314) < .003 && Math.abs(C.getY(k) - .0314) < .003) { C.setXYZ(k, .19, .18, .165); ch = 1; } if (ch) C.needsUpdate = true; }); // open refuge floors: a shaded recess instead of a black hole
    super.culling();
  }
  tune() {
    const N = this.nature, r = N.refill.bind(N), s = N.split.bind(N), b = this.q.bill; N.refill = (x, y, z, force) => { const c = N.rc; if (!force && this.high && c && !N.todo?.length && Math.hypot(c[0] - x, c[1] - y, c[2] - z) < Math.max(4, y * .07)) return; r(x, y, z, force); };
    N.split = (sp, x, y, z) => { if (!this.high) return s(sp, x, y, z); const k = sp.kind; this.q.bill = Math.max(this.q.bill, k === 'bush' ? this.cfg.bush[this.q.low ? 0 : 1] : 4000); if (k === 'bush') sp.kind = 'tree'; s(sp, x, y, z); sp.kind = k; this.q.bill = b; };
  }
  // Keeps the camera out of every building while it turns: it glides up over a building that is in the way, and comes down again after it.
  // Returns how high the camera has to stand (el, degrees) and how far away (d).  o.see: the building at the centre must also stay in sight, down to this height.  o.skip: a tower that is cut open.
  avoid(v, o = {}) {
    const B = this.blockers ??= [...this.W.T.towers.map(t => [...t.box, this.top + 3, t.n]), ...this.D.villas.map(([, x, z, w, d]) => [x - w / 2, z - d / 2, x + w / 2, z + d / 2, 10.6, 0]), ...(this.D.ctx || []).map(([x, z, w, d, h]) => [x - w / 2, z - d / 2, x + w / 2, z + d / 2, h + 3, 0]), ...this.W.T.clubs.map(c => { const X = c.hull.map(p => p[0]), Z = c.hull.map(p => p[1]); return [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z), c.floors.length * 4.2 + 3, 0]; })];
    const R = Math.PI / 180, STEP = 4, WIDE = 46, m = 5, e = Math.max(v.el, .01) * R, ce = Math.cos(e), h = v.d * ce, tall = this.top + 3, L = []; let el = v.el, d = v.d;
    for (const b of B) { if (o.skip && b[5] === o.skip) continue; const q = b[5] ? m : 2.5, dx = Math.max(b[0] - v.x, 0, v.x - b[2]), dz = Math.max(b[1] - v.z, 0, v.z - b[3]); if (Math.hypot(dx, dz) > v.d + q || v.y + v.d * Math.sin(e) > b[4] + 40 && v.d * .3 > b[4]) continue; L.push([b[0] - q, b[1] - q, b[2] + q, b[3] + q, b[4] + q * .5]); }
    if (!L.length) return { el, d };
    const hit = (b, a) => { let t0 = 0, t1 = 1e9; for (const [p, u, lo, hi] of [[v.x, Math.sin(a), b[0], b[2]], [v.z, Math.cos(a), b[1], b[3]]]) { if (Math.abs(u) < 1e-6) { if (p < lo || p > hi) return null; continue; } const f = (lo - p) / u, g = (hi - p) / u; t0 = Math.max(t0, Math.min(f, g)); t1 = Math.min(t1, Math.max(f, g)); } return t0 < t1 ? [t0, t1] : null; };
    const need = a => { let up = 0, rf = 0; if (o.see !== undefined) for (const b of L) { const r = hit(b, a); if (r && r[0] <= 0) rf = Math.max(rf, r[1]); } for (const b of L) { const r = hit(b, a); if (!r) continue; let [r0, r1] = r; if (r0 <= 0 && !o.see) { continue; } if (r0 <= 0) continue; // the building at the centre is handled below
      if (h > r0 && b[4] > v.y) { const top = Math.min(1, (b[4] - v.y) / v.d), over = Math.min(Math.acos(Math.min(1, r0 / v.d)), top < 1 ? Math.asin(top) : 1.56), w = h <= r1 ? 1 : Math.max(0, 1 - (h - r1) / (v.d * .3)); up = Math.max(up, (over - e) * w * w * (3 - 2 * w)); }
      if (o.see !== undefined && h > r0) { const y = o.see + (b[4] - o.see) * (h - rf) / Math.max(6, r0 - rf); /* over its roof to the foot of the front we look at */ if (y > 0) { const over = Math.min((o.max || 30) * R, Math.atan2(Math.max(0, y - v.y), h)), w = Math.min(1, (h - r0) / 30); up = Math.max(up, (over - e) * w * w * (3 - 2 * w)); } } } return up; };
    let up = 0; const c0 = Math.round(v.az / STEP); for (let k = -12; k <= 12; k++) { const g = (c0 + k) * STEP, t = Math.abs(v.az - g), f = Math.min(1, Math.max(0, (WIDE - t) / (WIDE - 7))); if (f <= 0) continue; const s = f * f * (3 - 2 * f); if (s) up = Math.max(up, need(g * R) * s); }
    el = Math.min(88, v.el + up / R); const el1 = el * R;
    for (const b of L) { const r = hit(b, v.az * R); if (r && r[0] <= 0 && v.x > b[0] && v.x < b[2] && v.z > b[1] && v.z < b[3] && v.y + d * Math.sin(el1) < b[4]) { const side = r[1] / Math.max(.05, Math.cos(el1)), over = Math.max(0, b[4] - v.y) / Math.max(.05, Math.sin(el1)); d = Math.max(d, Math.min(side, over)); } }
    return { el, d };
  }
  focus(x, z, span) { const q = [90, 150, 260, 460, 800], s = q.find(v => v >= span * .82) || 800; super.focus(x, z, s); }
}
