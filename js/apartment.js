// Type K apartment: baked light (day / sunset / lamps) blended in the shader, doors, probes, colliders.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

export async function loadBin(url, onBytes) {
  const res = await fetch(url); if (!res.ok) throw new Error(url + ' ' + res.status);
  const reader = res.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onBytes && onBytes(value.length); }
  const blob = new Blob(parts), head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return blob.arrayBuffer();
}
const ARR = { f: Float32Array, H: Uint16Array, I: Uint32Array, b: Int8Array, B: Uint8Array };

// surface -> texture, metres per repeat, roughness, metalness.  Base colours come from the light bake (apt.json mats)
const SURF = {
  floorM: { t: 'floor_marble', s: 2.4, r: .1 }, floorB: { t: 'floor_marble', s: 2.4, r: .13 }, lobbyfloor: { t: 'lobby_marble', s: 2.4, r: .12 },
  balctile: { t: 'slate', n: 1, s: 1.8, r: .6 }, tileU: { t: 'slate', n: 1, s: 1.8, r: .5 }, bathfloor: { t: 'slate', n: 1, s: 1.8, r: .38 }, bathwall: { t: 'bath_marble', s: 2.4, r: .14 },
  lobbywall: { t: 'lobby_marble', s: 2.4, r: .28 }, ext: { t: 'stucco', n: 1, s: 2, r: .92 }, paint: { n: 'plaster', ns: .12, s: 2, r: .93 }, accent: { n: 'plaster', ns: .16, s: 2, r: .9 }, ceil: { r: .97 }, skirt: { r: .35 },
  wood: { t: 'walnut', n: 1, s: 1.1, r: .42 }, woodD: { t: 'rosewood', s: 1.1, r: .38 }, accentwood: { t: 'oak', n: 1, s: 1.1, r: .5 }, door: { t: 'walnut', n: 1, s: 1.1, r: .4 }, doormain: { t: 'rosewood', s: 1.1, r: .32 },
  lam: { r: .3 }, lam2: { r: .38 }, quartz: { t: 'quartz', s: 1, r: .16 }, granite: { t: 'granite', s: .8, r: .12 }, dado: { t: 'whitetile', n: 1, s: 1.2, r: .16 },
  steel: { r: .32, m: 1 }, chrome: { r: .08, m: 1 }, brass: { r: .26, m: 1 }, black: { r: .42 }, blackglass: { r: .05 }, hob: { r: .06 }, screen: { r: .1 }, mirror: { r: .0, m: 1 }, frame: { r: .42, m: .4 }, rail: { r: .4, m: .3 },
  ceramic: { r: .08 }, white: { r: .5 }, trim: { r: .4 }, drape: { t: 'linen', n: 1, s: .5, r: .95, ds: 1 }, sheer: { r: .95, ds: 1, o: .62 }, orange: { r: .5 }, book1: { r: .8 }, book2: { r: .8 }, book3: { r: .8 }, book4: { r: .8 },
  bulb: { e: 5 }, led: { e: 4 }, flame: { e: 4 },
};
// style = overrides on colour (linear albedo) and texture
export const STYLES = {
  warm: { name: 'Warm contemporary', c: {}, t: {} },
  indian: {
    name: 'Modern Indian', c: { accent: [.42, .15, .07], accentwood: [.24, .1, .045], wood: [.21, .09, .045], woodD: [.12, .045, .025], door: [.24, .1, .05], doormain: [.17, .06, .03], drape: [.52, .3, .08], lam: [.74, .66, .52], lam2: [.09, .17, .14], floorM: [.74, .66, .54], floorB: [.70, .62, .50], paint: [.82, .77, .67] },
    t: { accentwood: 'rosewood', wood: 'rosewood', door: 'rosewood' }, f: { B07B4MF6P2: [1.0, .82, .62], B07DBFQV23: [1, .8, .62] },
  },
  scandi: {
    name: 'Scandinavian', c: { accent: [.42, .48, .45], accentwood: [.52, .40, .27], wood: [.47, .36, .24], woodD: [.36, .27, .18], door: [.70, .67, .61], doormain: [.42, .31, .2], drape: [.62, .62, .58], lam: [.8, .79, .76], lam2: [.42, .47, .45], floorM: [.40, .30, .19], floorB: [.40, .30, .19], paint: [.84, .83, .8] },
    t: { accentwood: 'whiteoak', wood: 'whiteoak', woodD: 'whiteoak', door: null, floorM: 'floor_oak', floorB: 'floor_oak' }, r: { floorM: .36, floorB: .36 }, f: {},
  },
};
export const FLOORS = { auto: 'Style default', floor_marble: 'Cream vitrified', floor_grey: 'Grey vitrified', floor_oak: 'Wood-look plank' };
const FLOORC = { floor_marble: [.72, .68, .61], floor_grey: [.58, .57, .55], floor_oak: [.40, .30, .19] };

export class Apartment {
  constructor(renderer, tex) {
    this.renderer = renderer; this.tex = tex; this.scene = new THREE.Scene(); this.mats = []; this.doors = []; this.probes = {}; this.style = 'warm'; this.floorPick = 'auto'; this.wallPick = null;
    this.U = { w0: { value: new THREE.Vector3(1, 1, 1) }, w1: { value: new THREE.Vector3() }, w2: { value: new THREE.Vector3() }, L0: { value: null }, L1: { value: null }, L2: { value: null }, uM: { value: new THREE.Vector3(1, 1, 1) }, uMv: { value: new THREE.Vector3(1, 1, 1) }, uLamp: { value: 0 } };
  }
  patch(m, kind, room, glow) {
    const U = this.U, P = this.probes[room] || this.probes.living; m.userData.room = room; m.envMapIntensity = 1;
    m.defines = { ...(m.defines || {}), ...(kind === 'map' ? { LMAP: 1 } : {}), ...(glow != null ? { GLOW: glow.toFixed(3) } : {}) };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { pMin: { value: P.min }, pMax: { value: P.max }, pPos: { value: P.pos } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform vec3 w0,w1,w2,uMv; varying vec3 vWP; varying float vLY;
#ifdef LMAP
attribute vec2 aL; varying vec2 vL;
#else
attribute vec3 l0,l1,l2; varying vec3 vB;
#endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
vWP=(modelMatrix*vec4(position,1.)).xyz; vLY=position.y;
#ifdef LMAP
vL=aL;
#else
vB=w0*uMv.x*l0*l0+w1*uMv.y*l1*l1+w2*uMv.z*l2*l2;
#endif`);
      const ibl = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/(vec3 getIBLRadiance\([\s\S]*?)vec4 envMapColor = textureLod\( envMap, envMapRotation \* reflectVec/, `$1
 vec3 a_=(pMax-vWP)/reflectVec, b_=(pMin-vWP)/reflectVec, c_=max(a_,b_); reflectVec=vWP+reflectVec*max(min(min(c_.x,c_.y),c_.z),.05)-pPos;
 vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec`);
      const maps = THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 w0,w1,w2,uM,pMin,pMax,pPos; uniform float uLamp; varying vec3 vWP; varying float vLY;
#ifdef LMAP
uniform sampler2D L0,L1,L2; varying vec2 vL;
#else
varying vec3 vB;
#endif`).replace('#include <envmap_physical_pars_fragment>', ibl).replace('#include <lights_fragment_maps>', `
#ifdef LMAP
vec3 q0=texture2D(L0,vL).rgb,q1=texture2D(L1,vL).rgb,q2=texture2D(L2,vL).rgb; vec3 bk=w0*uM.x*q0*q0+w1*uM.y*q1*q1+w2*uM.z*q2*q2;
#else
vec3 bk=vB;
#endif
irradiance+=PI*bk;
` + maps).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifdef GLOW
totalEmissiveRadiance+=uLamp*diffuseColor.rgb*vec3(1.,.66,.36)*(GLOW<0.?1.1:2.4*smoothstep(GLOW-.03,GLOW+.03,vLY));
#endif`);
    };
    m.customProgramCacheKey = () => kind + (glow != null ? 'g' + glow : ''); this.mats.push(m); return m;
  }
  surf(name, kind, room) {
    const key = name + kind + room; this.sc ??= {}; if (this.sc[key]) return this.sc[key];
    const d = SURF[name] || { r: .6 }; let m;
    if (d.e) { m = new THREE.MeshBasicMaterial({ color: 0xffffff }); m.userData.emis = d.e; this.emis ??= []; this.emis.push(m); return this.sc[key] = m; }
    m = new THREE.MeshStandardMaterial({ roughness: d.r, metalness: d.m || 0, side: d.ds ? THREE.DoubleSide : THREE.FrontSide }); if (d.o) { m.transparent = true; m.opacity = d.o; m.depthWrite = false; }
    m.userData.surf = name; this.patch(m, kind, room); this.applySurf(m); return this.sc[key] = m;
  }
  applySurf(m) {
    const n = m.userData.surf, d = SURF[n], st = STYLES[this.style]; let t = n in st.t ? st.t[n] : d.t, c = st.c[n] || this.D.mats[n] || [.6, .6, .6], r = st.r?.[n] ?? d.r;
    const isF = n === 'floorM' || n === 'floorB'; if (isF && this.floorPick !== 'auto') { t = this.floorPick; c = FLOORC[t]; r = t === 'floor_oak' ? .36 : .1; }
    if (n === 'accent' && this.wallPick) c = this.wallPick;
    const mean = t ? this.tex.info[t] : [1, 1, 1], had = !!m.map; m.map = t ? this.tex.get(t, true, d.s) : null;
    m.color.setRGB(...c.map((v, i) => Math.min(1.9, v / Math.max(mean[i], .02))));
    const nn = d.n === 1 ? (t && this.tex.hasN.has(t) ? t : null) : d.n; m.normalMap = nn ? this.tex.get(nn + '_n', false, d.s) : null; m.normalScale.setScalar(d.ns ?? .6);
    m.roughness = r; m.needsUpdate = true;
  }
  setStyle(s, floor, wall) { if (s) this.style = s; if (floor) this.floorPick = floor; if (wall !== undefined) this.wallPick = wall; for (const m of this.mats) { if (m.userData.surf) this.applySurf(m); else if (m.userData.asset) { const f = STYLES[this.style].f?.[m.userData.asset] || [1, 1, 1]; m.color.setRGB(...m.userData.base.map((v, i) => v * f[i])); } } }
  async load(onBytes, half) {
    const [D, L] = await Promise.all(['data/apt.json', 'data/light.json'].map(u => fetch(u).then(r => r.json()))); this.D = D;
    const [gb, lb] = await Promise.all([loadBin('data/apt.bin', onBytes), loadBin('data/light.bin', onBytes)]);
    const A = (map, buf) => k => { const [o, n, t] = map[k]; return new ARR[t](buf, o, n); }, g = A(D.bin, gb), l = A(L.bin, lb);
    this.U.uM.value.set(L.range.day[0], L.range.sun[0], L.range.lamp[0]); this.U.uMv.value.set(L.range.day[1], L.range.sun[1], L.range.lamp[1]);
    ['day', 'sun', 'lamp'].forEach((k, i) => { const t = this.tex.raw(`tex/lm_${k}${half ? '_s' : ''}.webp`); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; this.U['L' + i].value = t; });
    for (const [k, r] of Object.entries(D.rooms)) { const x = r.poly.map(p => p[0]), y = r.poly.map(p => p[1]), a = Math.min(...x), b = Math.max(...x), c = Math.min(...y), d = Math.max(...y); this.probes[k] = { min: new THREE.Vector3(a, 0, c), max: new THREE.Vector3(b, k.startsWith('toilet') ? 2.45 : D.H, d), pos: new THREE.Vector3((a + b) / 2, 1.45, (c + d) / 2), tex: null }; }
    this.probes.dining.pos.set(5.9, 1.45, 5.0);
    const vec4b = (a, T) => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a, 4), 3, 0, true);
    const S = this.scene; this.pick = [];
    for (const [k, m, r] of D.arch) {
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(g(k + 'p'), 3)); G.setAttribute('normal', vec4b(g(k + 'n'))); G.setAttribute('uv', new THREE.BufferAttribute(g(k + 'u'), 2)); G.setAttribute('aL', new THREE.BufferAttribute(g(k + 'l'), 2, true)); G.setIndex(new THREE.BufferAttribute(g(k + 'i'), 1));
      const me = new THREE.Mesh(G, this.surf(m, 'map', r || 'living')); me.userData.mat = m; S.add(me); this.pick.push(me); if (m === 'mirror') this.mirrorFrom(G, r);
    }
    // doors: every part is parented to a pivot at the hinge
    const piv = {}; for (const d of D.doors) {
      const p = new THREE.Group(); p.position.set(d.hinge[0], 0, d.hinge[1]); S.add(p); piv[d.id] = p; const c = d.ax === 'y' ? [0, d.dir] : [d.dir, 0], o = d.ax === 'y' ? [d.into, 0] : [0, d.into];
      const th = Math.atan2(c[0] * o[1] - c[1] * o[0], c[0] * o[0] + c[1] * o[1]); this.doors.push({ ...d, c, th, pivot: p, t: 0, target: 0, room: '' });
    }
    const softG = {};
    D.soft.forEach(([k, m, r, door, n], i) => { (softG[[m, r, door].join('|')] ??= []).push([k, i, n]); });
    for (const [key, list] of Object.entries(softG)) {
      const [m, r, door] = key.split('|'), nv = list.reduce((a, q) => a + q[2], 0), lit = !SURF[m]?.e; let ni = 0; for (const q of list) ni += D.bin[q[0] + 'i'][1];
      const p = new Float32Array(nv * 3), n = new Int8Array(nv * 4), u = new Float32Array(nv * 2), ix = new Uint32Array(ni), l0 = new Uint8Array(nv * 4), l1 = new Uint8Array(nv * 4), l2 = new Uint8Array(nv * 4); let o = 0, io = 0;
      for (const [k, i, c] of list) { p.set(g(k + 'p'), o * 3); n.set(g(k + 'n'), o * 4); u.set(g(k + 'u'), o * 2); const a = g(k + 'i'); for (let j = 0; j < a.length; j++) ix[io + j] = a[j] + o; if (L.bin['soft' + i + 'd']) { l0.set(l('soft' + i + 'd'), o * 4); l1.set(l('soft' + i + 's'), o * 4); l2.set(l('soft' + i + 'l'), o * 4); } o += c; io += a.length; }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(p, 3)); G.setAttribute('normal', vec4b(n)); G.setAttribute('uv', new THREE.BufferAttribute(u, 2)); if (lit) { G.setAttribute('l0', vec4b(l0)); G.setAttribute('l1', vec4b(l1)); G.setAttribute('l2', vec4b(l2)); } G.setIndex(new THREE.BufferAttribute(ix, 1));
      const room = r || 'living', me = new THREE.Mesh(G, this.surf(m, 'vert', this.probes[room] ? room : 'living')); if (m === 'sheer') me.renderOrder = 3;
      if (door) { const d = this.doors.find(q => q.id === door); me.position.set(-d.hinge[0], 0, -d.hinge[1]); piv[door].add(me); d.room = room; } else S.add(me); this.pick.push(me);
    }
    // furniture
    const geo = {}; D.inst.forEach(([id, x, y, z, a, tilt, s, room, glow], i) => {
      const q = D.assets[id], b = geo[id] ??= { p: new THREE.BufferAttribute(g(id + 'p'), 3), n: vec4b(g(id + 'n')), u: new THREE.BufferAttribute(g(id + 'u'), 2), i: new THREE.BufferAttribute(g(id + 'i'), 1), m: g(id + 'm') };
      const ex = s => { const src = l('inst' + i + s), o = new Uint8Array(b.m.length * 4), S32 = new Uint32Array(src.buffer.slice(src.byteOffset, src.byteOffset + src.byteLength)), D32 = new Uint32Array(o.buffer); for (let k = 0; k < b.m.length; k++) D32[k] = S32[b.m[k]]; return vec4b(o); };
      const G = new THREE.BufferGeometry(); G.setAttribute('position', b.p); G.setAttribute('normal', b.n); G.setAttribute('uv', b.u); G.setIndex(b.i); G.setAttribute('l0', ex('d')); G.setAttribute('l1', ex('s')); G.setAttribute('l2', ex('l'));
      const ms = q.groups.map(([mi, st, ct], gi) => { G.addGroup(st, ct, gi); return this.assetMat(id, q.mats[mi], mi, room, glow); });
      const me = new THREE.Mesh(G, ms); me.position.set(x, y, z); me.rotation.set(tilt * Math.PI / 180, a * Math.PI / 180, 0, 'YXZ'); me.scale.setScalar(s); me.userData.furn = id; S.add(me); this.pick.push(me);
    });
    this.glazing(); this.colliders();
  }
  assetMat(id, q, mi, room, glow) {
    const key = [id, mi, room, glow ?? ''].join('|'); this.am ??= {}; if (this.am[key]) return this.am[key]; const T = this.tex, f = n => 'abo/' + n.replace('.jpg', '.webp');
    const m = new THREE.MeshStandardMaterial({ roughness: q.rough ?? .6, metalness: q.metal ?? 0 }); m.color.setRGB(...(q.color || [1, 1, 1])); if (id === 'B07PC11RDT') { m.color.setRGB(.155, .062, .028); m.roughness = .48; q = {}; } // scan texture breaks up on the back of this chair, so plain leather
    if (q.map) { m.map = T.raw(f(q.map), true); m.map.flipY = true; } if (q.orm) { m.roughnessMap = m.metalnessMap = T.raw(f(q.orm)); m.roughness = 1; m.metalness = 1; } if (q.nrm) m.normalMap = T.raw(f(q.nrm));
    if (q.alpha === 'map') { m.alphaTest = .45; m.side = THREE.DoubleSide; } else if (typeof q.alpha === 'number' || q.trans) { m.transparent = true; m.opacity = typeof q.alpha === 'number' ? q.alpha : .28; m.depthWrite = false; }
    m.userData.asset = id; m.userData.base = m.color.toArray(); return this.am[key] = this.patch(m, 'vert', room, glow);
  }
  mirrorFrom(G, room) {
    const p = G.attributes.position, n = G.attributes.normal; this.mirrors ??= [];
    for (let i = 0; i < p.count; i += 4) {
      const v = [0, 1, 2, 3].map(k => new THREE.Vector3().fromBufferAttribute(p, i + k)), N = new THREE.Vector3().fromBufferAttribute(n, i).normalize(), c = v[0].clone().add(v[2]).multiplyScalar(.5), h = Math.max(...v.map(a => a.y)) - Math.min(...v.map(a => a.y)), w = Math.hypot(v[0].x - v[2].x, v[0].z - v[2].z); if (w * h < .2 || Math.abs(N.y) > .5) continue;
      this.mirrors.push({ room, c, N, w, h });
    }
  }
  enableMirrors(on, px = 768) {
    for (const m of this.mirrors || []) {
      if (on && !m.obj) { const r = new Reflector(new THREE.PlaneGeometry(m.w, m.h), { textureWidth: px, textureHeight: Math.round(px * m.h / m.w), clipBias: .001, color: 0xe6ebea }); r.position.copy(m.c).addScaledVector(m.N, .004); r.lookAt(r.position.clone().add(m.N)); m.obj = r; this.scene.add(r); }
      m.on = on; if (m.obj && !on) m.obj.visible = false;
    }
  }
  glazing() {
    const D = this.D, S = this.scene; this.windows = [];
    const gm = this.glassMat = new THREE.MeshStandardMaterial({ color: 0x0a0d0d, roughness: .02, metalness: 0, transparent: true, opacity: .1, depthWrite: false, side: THREE.DoubleSide });
    this.patch(gm, 'vert', 'living'); gm.userData.room = 'living';
    const pane = (x0, z0, x1, z1, y0, y1, m) => { const w = Math.hypot(x1 - x0, z1 - z0), G = new THREE.PlaneGeometry(w, y1 - y0), n = 4, z = () => new THREE.BufferAttribute(new Float32Array(n * 3), 3); G.setAttribute('l0', z()); G.setAttribute('l1', z()); G.setAttribute('l2', z()); const me = new THREE.Mesh(G, m); me.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); me.rotation.y = -Math.atan2(z1 - z0, x1 - x0); me.renderOrder = 5; S.add(me); return me; };
    for (const o of D.open) {
      if (!['window', 'slider', 'vent'].includes(o.kind)) continue; const c = (o.p[0] + o.p[1]) / 2, x = o.ax === 'x', b = o.kind === 'slider' ? 9.946 : o.b;
      pane(x ? o.a : c, x ? c : o.a, x ? b : c, x ? c : b, o.z0, o.z1, gm); const B = new THREE.Box3(new THREE.Vector3(x ? o.a : c, o.z0, x ? c : o.a), new THREE.Vector3(x ? o.b : c, o.z1, x ? c : o.b)); this.windows.push(B);
    }
    const sg = this.shower = new THREE.MeshStandardMaterial({ color: 0x9fc9bd, roughness: .03, transparent: true, opacity: .13, depthWrite: false, side: THREE.DoubleSide }); this.patch(sg, 'vert', 'toilet3');
    for (const q of D.glass) { const x = q[2] - q[0] > q[3] - q[1], c = x ? (q[1] + q[3]) / 2 : (q[0] + q[2]) / 2; const me = pane(x ? q[0] : c, x ? c : q[1], x ? q[2] : c, x ? c : q[3], q[4], q[5], sg); for (const k of ['l0', 'l1', 'l2']) me.geometry.attributes[k].array.fill(.4); }
    // steel lift doors (illustrative)
    const lf = this.surf('steel', 'vert', 'lobby').clone(); this.patch(lf, 'vert', 'lobby'); lf.color.setRGB(.55, .52, .48); this.lift = [];
    for (const s of [0, 1]) { const G = new THREE.BoxGeometry(.03, 2.1, .445); const n = G.attributes.position.count; for (const [k, v] of [['l0', .35], ['l1', .3], ['l2', .55]]) G.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3).fill(v), 3)); const me = new THREE.Mesh(G, lf); me.position.set(14.17, 1.05, 4.327 + s * .45); S.add(me); this.lift.push(me); }
  }
  colliders() {
    this.col = this.D.col.filter(c => c[5] > .22 && c[4] < 1.7 && !(c[5] - c[4] < .02)); // rugs and lintels do not block
    this.col.push([14.1, 4.1, 14.3, 5.0, 0, 2.1]);
  }
  roomAt(x, z) { for (const [k, r] of Object.entries(this.D.rooms)) { let c = false; const p = r.poly; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; if (c) return k; } return null; }
  seg(d) { const a = d.th * d.t, c = Math.cos(a), s = Math.sin(a), v = [d.c[0] * c - d.c[1] * s, d.c[0] * s + d.c[1] * c]; return [d.hinge[0], d.hinge[1], d.hinge[0] + v[0] * d.w, d.hinge[1] + v[1] * d.w]; }
  static segDist(q, x, z) { const dx = q[2] - q[0], dz = q[3] - q[1], t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / (dx * dx + dz * dz))), px = q[0] + dx * t, pz = q[1] + dz * t; return [Math.hypot(x - px, z - pz), px, pz]; }
  resolve(p, r) { // circle against boxes and door leaves
    for (let it = 0; it < 4; it++) {
      let hit = false; for (const c of this.col) { const qx = Math.max(c[0], Math.min(p.x, c[2])), qz = Math.max(c[1], Math.min(p.z, c[3])), dx = p.x - qx, dz = p.z - qz, d = dx * dx + dz * dz; if (d >= r * r) continue; hit = true;
        if (d > 1e-9) { const l = Math.sqrt(d); p.x = qx + dx / l * r; p.z = qz + dz / l * r; } else { const e = [p.x - c[0], c[2] - p.x, p.z - c[1], c[3] - p.z], m = e.indexOf(Math.min(...e)); if (m === 0) p.x = c[0] - r; else if (m === 1) p.x = c[2] + r; else if (m === 2) p.z = c[1] - r; else p.z = c[3] + r; } }
      for (const d of this.doors) { const [l, qx, qz] = Apartment.segDist(this.seg(d), p.x, p.z), R = r + .02; if (l < R && l > 1e-6) { hit = true; p.x = qx + (p.x - qx) / l * R; p.z = qz + (p.z - qz) / l * R; } }
      if (!hit) break;
    }
  }
  blocked(x, z, r) { const p = { x, z }; this.resolve(p, r); return Math.hypot(p.x - x, p.z - z) > .01; }
  update(dt, pl, room) {
    for (const d of this.doors) {
      if (d.t === d.target) continue; const t0 = d.t, s = dt / .9; d.t = d.target > d.t ? Math.min(d.target, d.t + s) : Math.max(d.target, d.t - s);
      if (pl && Apartment.segDist(this.seg(d), pl.x, pl.z)[0] < .22) { const p = { x: pl.x, z: pl.z }; this.resolve(p, .2); if (Apartment.segDist(this.seg(d), p.x, p.z)[0] > .19 && Math.hypot(p.x - pl.x, p.z - pl.z) < .3) { pl.x = p.x; pl.z = p.z; } else d.t = t0; } // a moving door nudges you aside, or waits if you are pinned const e = d.t * d.t * (3 - 2 * d.t); d.pivot.rotation.y = -d.th * d.t;
    }
    for (const m of this.mirrors || []) if (m.obj) m.obj.visible = m.on && m.room === room;
  }
  setLight(w0, w1, w2, lamp, sky) {
    this.U.w0.value.set(...w0); this.U.w1.value.set(...w1); this.U.w2.value.set(...w2); this.U.uLamp.value = lamp; for (const m of this.emis || []) { const e = .25 + lamp * m.userData.emis; m.color.setRGB(e, e * (lamp ? .78 : .95), e * (lamp ? .52 : .9)); }
    this.skyCol = new THREE.Color(...sky); this.queue = Object.keys(this.probes);
  }
  // one room reflection probe per call, so a change of light never stalls a frame for long
  stepProbe(size, all) {
    if (!this.queue?.length) return false; this.pm ??= new THREE.PMREMGenerator(this.renderer);
    do {
      const k = this.queue.shift(), P = this.probes[k], old = P.rt, bg = this.scene.background, ms = (this.mirrors || []).map(m => m.obj?.visible); for (const m of this.mirrors || []) if (m.obj) m.obj.visible = false;
      this.scene.background = this.skyCol; const e = this.renderer.toneMappingExposure; P.rt = this.pm.fromScene(this.scene, 0, .05, 60, { size, position: P.pos }); this.scene.background = bg; (this.mirrors || []).forEach((m, i) => { if (m.obj) m.obj.visible = ms[i]; });
      for (const m of this.mats) if (m.userData.room === k) { if (!m.envMap) m.needsUpdate = true; m.envMap = P.rt.texture; } old?.dispose();
    } while (all && this.queue.length); return true;
  }
}
