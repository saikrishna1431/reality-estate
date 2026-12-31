// One baked space (a home, corridor, lobby, refuge hall or club floor): light bakes blended in the shader, doors, reflections, colliders.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { pack, take, forget } from './pak.js';
import { unpack } from './unpack.js';
import { Reflections } from './reflections.js';

export async function loadBin(url, onBytes) {
  let blob = take(url); if (!blob) {
    const res = await fetch(url); if (!res.ok) throw new Error(url + ' ' + res.status); const reader = res.body.getReader(), parts = [];
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); onBytes && onBytes(value.length); }
    blob = new Blob(parts);
  }
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  const buf = await (head[0] === 0x1f && head[1] === 0x8b ? new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))) : blob).arrayBuffer();
  return new DataView(buf).getUint32(0) === 0x4d4f5031 ? unpack(buf) : buf; // MOP1
}
const ARR = { f: Float32Array, H: Uint16Array, I: Uint32Array, b: Int8Array, B: Uint8Array };

// surface -> texture, metres per repeat, roughness, metalness.  Base colours come from the light bake (apt.json mats)
const SURF = {
  floorM: { t: 'floor_marble', s: 2.4, r: .1 }, floorB: { t: 'floor_marble', s: 2.4, r: .13 }, lobbyfloor: { t: 'lobby_marble', s: 2.4, r: .12 },
  balctile: { t: 'slate', n: 1, s: 1.8, r: .6 }, tileU: { t: 'slate', n: 1, s: 1.8, r: .5 }, bathfloor: { t: 'slate', n: 1, s: 1.8, r: .38 }, bathwall: { t: 'bath_marble', s: 2.4, r: .14 },
  lobbywall: { t: 'lobby_marble', s: 2.4, r: .28 }, ext: { t: 'stucco', n: 1, s: 2, r: .92 }, paint: { n: 'plaster', ns: .12, s: 2, r: .93 }, accent: { n: 'plaster', ns: .16, s: 2, r: .9 }, ceil: { r: .97 }, skirt: { r: .35 },
  wood: { t: 'walnut', n: 1, s: 1.1, r: .42 }, woodD: { t: 'rosewood', s: 1.1, r: .38 }, accentwood: { t: 'oak', n: 1, s: 1.1, r: .5 }, door: { t: 'walnut', n: 1, s: 1.1, r: .52 }, doormain: { t: 'rosewood', s: 1.1, r: .62 },
  lam: { r: .3 }, lam2: { r: .38 }, quartz: { t: 'quartz', s: 1, r: .16 }, granite: { t: 'granite', s: .8, r: .12 }, dado: { t: 'whitetile', n: 1, s: 1.2, r: .16 },
  steel: { r: .32, m: 1 }, chrome: { r: .08, m: 1 }, brass: { r: .26, m: 1 }, black: { r: .42 }, blackglass: { r: .05 }, hob: { r: .06 }, screen: { r: .1 }, mirror: { r: .0, m: 1 }, frame: { r: .42, m: .4 }, rail: { r: .4, m: .3 },
  ceramic: { r: .08 }, white: { r: .5 }, trim: { r: .4 }, drape: { t: 'linen', n: 1, s: .5, r: .95, ds: 1 }, sheer: { r: .95, ds: 1, o: .62 }, orange: { r: .5 }, book1: { r: .8 }, book2: { r: .8 }, book3: { r: .8 }, book4: { r: .8 },
  liftdoor: { r: .3, m: .85 }, mat: { t: 'linen', n: 1, s: .3, r: 1 }, accentD: { n: 'plaster', ns: .2, s: 1.4, r: .95 }, carpet: { t: 'linen', n: 1, s: .6, r: 1 }, carpetR: { t: 'linen', n: 1, s: .7, r: 1 }, courtgreen: { r: .55 }, courtred: { n: 'plaster', ns: .1, s: 1, r: .8 }, deck: { t: 'deck', n: 1, s: 2, r: .7 }, gymwall: { n: 'plaster', ns: .12, s: 2, r: .92 }, mat2: { n: 'plaster', ns: .3, s: .6, r: .85 }, mint: { r: .7 }, redline: { r: .5 }, slatefloor: { t: 'slate', n: 1, s: 1.8, r: .4 }, sportwood: { t: 'floor_oak', s: 2.4, r: .3 }, water: { n: 'water', ns: .25, s: 3, r: .04 }, screenlit: { e: 1.1 },
  bulb: { e: 5 }, led: { e: 4 }, flame: { e: 4 },
};
// style = overrides on colour (linear albedo) and texture
const NONE = { c: {}, t: {} };
export const STYLES = {
  warm: { name: 'Warm contemporary', c: { woodD: [.17, .105, .066], doormain: [.17, .10, .062] }, t: { woodD: 'walnut', doormain: 'walnut' } },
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

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const v3n = (a, N) => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a, 4), 3, 0, true); // three normalised bytes, padded to four
const pad = (src, n, map) => { const o = new Uint8Array(n * 4); if (map) for (let k = 0; k < n; k++) { const j = map[k] * 3; o[k * 4] = src[j]; o[k * 4 + 1] = src[j + 1]; o[k * 4 + 2] = src[j + 2]; } else for (let k = 0; k < n; k++) { o[k * 4] = src[k * 3]; o[k * 4 + 1] = src[k * 3 + 1]; o[k * 4 + 2] = src[k * 3 + 2]; } return v3n(o); };

// shared between all spaces: model library, style, current light
const LATE = /^(bed|master|helper|theater|toilet|util|store|dress|pooja|pwd|th$|t\d|bal|sit$)/; // rooms not in sight when the first home opens: their furniture, and that of the passage, follows while the visitor looks around
export class Library {
  constructor(renderer, tex, q) { this.renderer = renderer; this.tex = tex; this.q = q; this.geo = {}; this.style = 'warm'; this.floorPick = 'auto'; this.wallPick = null; this.live = new Set(); }
  async init() { this.A = await fetch('data/assets.json').then(r => r.json()); this.rf = new Reflections(this.renderer, this.q.probe); const s = new THREE.Scene(); s.background = new THREE.Color(.35, .33, .3); this.neutral = this.rf.all(s, vec(0, 0, 0)); if (!this.q.low) this.lods(); /* phones ask for the lighter models after the first room */ }
  // lighter triangle lists for furniture further away (pipeline/lod.mjs); only the published copy has them
  async lods() { try { await pack('lod'); const j = take('data/lod.json'); if (!j) return; const J = JSON.parse(await j.text()), buf = await loadBin('data/lod.bin'); this.lod = {}; for (const id in J.g) this.lod[id] = J.g[id].map((g, l) => { const [o, n, t] = J.bin[`${id}|${l + 1}i`]; return { i: new THREE.BufferAttribute(new ARR[t](buf, o, n), 1), g }; }); } catch (e) { console.warn('no lighter furniture', e); } }
  asset(id) {
    return this.geo[id] ??= (async () => { const a = this.A[id]; if (!a) throw new Error('no model ' + id); await pack((this.q.low ? 'b_' : 'a_') + id); const buf = await loadBin(`data/a/${id}.bin`), g = k => { const [o, n, t] = a.bin[k]; return new ARR[t](buf, o, n); }; const P = g('p'), N = g('n'); if (id === 'bench') for (let k = 0; k < P.length; k += 3) if (P[k + 1] < .002 && N[k / 3 * 4 + 1] > 100) P[k + 1] = .009; /* its rubber mat lies exactly at floor height and would flicker through the floor */
      return { a, p: new THREE.BufferAttribute(P, 3), n: v3n(N), u: new THREE.BufferAttribute(g('u'), 2), i: new THREE.BufferAttribute(g('i'), 1), m: g('m') }; })();
  }
  setLight(L) { this.light = L; for (const s of this.live) s.setLight(L); }
  setStyle(s, floor, wall) { if (s) this.style = s; if (floor) this.floorPick = floor; if (wall !== undefined) this.wallPick = wall; for (const sp of this.live) sp.restyle(); }
}

export class Space {
  constructor(lib, id) {
    this.lib = lib; this.tex = lib.tex; this.id = id; this.home = !/^(C\d|L_|RF_|club)/.test(id); this.group = new THREE.Group(); this.group.name = id; this.mats = []; this.doors = []; this.probes = {}; this.pick = []; this.windows = []; this.used = new Set(); this.ox = this.oz = 0;
    this.U = { w0: { value: vec(1, 1, 1) }, w1: { value: vec(0, 0, 0) }, w2: { value: vec(0, 0, 0) }, L0: { value: null }, L1: { value: null }, L2: { value: null }, uM: { value: vec(1, 1, 1) }, uMv: { value: vec(1, 1, 1) }, uLamp: { value: 0 } };
  }
  t(n, srgb, s) { const t = this.tex.get(n, srgb, s); this.used.add(t); return t; }
  raw(u, srgb) { const t = this.tex.raw(u, srgb); this.used.add(t); return t; }
  patch(m, kind, room, glow) {
    const gain = this.bright?.[room] || 1, U = this.U, P = this.probes[room] || this.first, sun = this.sun, relief = !this.lib.q.low; m.userData.room = this.probes[room] ? room : this.first.k; m.envMap = P.rt?.texture || this.lib.neutral.texture; m.envMapIntensity = 1;
    m.defines = { ...(m.defines || {}), ...(kind === 'map' ? { LMAP: 1 } : {}), ...(sun ? { HASUN: 1 } : {}), ...(relief ? { RELIEF: 1 } : {}), ...(glow != null ? { GLOW: glow.toFixed(3) } : {}) };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { pMin: { value: P.wmin }, pMax: { value: P.wmax }, pPos: { value: P.wpos }, rG: { value: gain } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform vec3 w0,w1,w2,uMv; varying vec3 vWP; varying float vLY;
#ifdef LMAP
attribute vec2 aL; varying vec2 vL;
#else
attribute vec3 l0,l2; varying vec3 vB;
#ifdef HASUN
attribute vec3 l1;
#endif
#endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
vWP=(modelMatrix*vec4(position,1.)).xyz; vLY=position.y;
#ifdef LMAP
vL=aL;
#else
vB=w0*uMv.x*l0*l0+w2*uMv.z*l2*l2;
#ifdef HASUN
vB+=w1*uMv.y*l1*l1;
#endif
#endif`);
      const ibl = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/(vec3 getIBLRadiance\([\s\S]*?)vec4 envMapColor = textureLod\( envMap, envMapRotation \* reflectVec/, `$1
 vec3 a_=(pMax-vWP)/reflectVec, b_=(pMin-vWP)/reflectVec, c_=max(a_,b_); reflectVec=vWP+reflectVec*max(min(min(c_.x,c_.y),c_.z),.05)-pPos;
 vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec`).replace(/vec4 envMapColor = textureCubeUV\( envMap, envMapRotation \* reflectVec/, `vec3 a_=(pMax-vWP)/reflectVec, b_=(pMin-vWP)/reflectVec, c_=max(a_,b_); reflectVec=vWP+reflectVec*max(min(min(c_.x,c_.y),c_.z),.05)-pPos;
 vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec`);
      const maps = THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 w0,w1,w2,uM,pMin,pMax,pPos; uniform float uLamp,rG; varying vec3 vWP; varying float vLY;
#ifdef LMAP
uniform sampler2D L0,L2; varying vec2 vL;
#ifdef HASUN
uniform sampler2D L1;
#endif
#else
varying vec3 vB;
#endif`).replace('#include <envmap_physical_pars_fragment>', ibl).replace('#include <lights_fragment_maps>', `
#ifdef LMAP
vec3 q0=texture2D(L0,vL).rgb,q2=texture2D(L2,vL).rgb; vec3 bk=w0*uM.x*q0*q0+w2*uM.z*q2*q2;
#ifdef HASUN
vec3 q1=texture2D(L1,vL).rgb; bk+=w1*uM.y*q1*q1;
#endif
#else
vec3 bk=vB;
#endif
#if defined(RELIEF)&&defined(USE_NORMALMAP_TANGENTSPACE)&&defined(USE_ENVMAP)
{vec3 r0=getIBLIrradiance(nonPerturbedNormal),r1=getIBLIrradiance(geometryNormal);float d0=dot(r0,vec3(1.))+1e-4,d1=dot(r1,vec3(1.));bk*=clamp(d1/d0,.55,1.5)*clamp(.35+.65*pow(max(dot(nonPerturbedNormal,geometryNormal),0.),3.),.4,1.);}
#endif
irradiance+=PI*rG*bk;
` + maps).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifdef GLOW
totalEmissiveRadiance+=uLamp*diffuseColor.rgb*vec3(1.,.66,.36)*(GLOW<0.?1.1:2.4*smoothstep(GLOW-.03,GLOW+.03,vLY));
#endif`);
    };
    m.customProgramCacheKey = () => kind + (sun ? 's' : '') + (relief ? 'r' : '') + (glow != null ? 'g' + glow : ''); this.mats.push(m); return m;
  }
  surf(name, kind, room) {
    const key = name + kind + room; this.sc ??= {}; if (this.sc[key]) return this.sc[key];
    const d = SURF[name] || { r: .6 }; let m;
    if (d.e) { m = new THREE.MeshBasicMaterial({ color: 0xffffff }); m.userData.emis = d.e; m.userData.screen = name === 'screenlit'; this.emis ??= []; this.emis.push(m); return this.sc[key] = m; }
    m = new THREE.MeshStandardMaterial({ roughness: d.r, metalness: d.m || 0, side: d.ds ? THREE.DoubleSide : THREE.FrontSide }); if (d.o) { m.transparent = true; m.opacity = d.o; m.depthWrite = false; }
    if (name === 'mat2') { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -1; } m.userData.surf = name; this.patch(m, kind, room); this.applySurf(m); return this.sc[key] = m;
  }
  applySurf(m) {
    const n = m.userData.surf, d = SURF[n] || { r: .6 }, L = this.lib, st = this.home ? STYLES[L.style] : NONE; let t = n in st.t ? st.t[n] : d.t, c = st.c[n] || this.D.mats[n] || [.6, .6, .6], r = st.r?.[n] ?? d.r;
    const isF = this.home && (n === 'floorM' || n === 'floorB'); if (isF && L.floorPick !== 'auto') { t = L.floorPick; c = FLOORC[t]; r = t === 'floor_oak' ? .36 : .1; }
    if (this.home && n === 'accent' && L.wallPick) c = L.wallPick;
    const mean = t ? this.tex.info[t] : [1, 1, 1]; m.map = t ? this.t(t, true, d.s) : null;
    m.color.setRGB(...c.map((v, i) => Math.min(1.9, v / Math.max(mean[i], .02))));
    const nn = d.n === 1 ? (t && this.tex.hasN.has(t) ? t : null) : d.n; m.normalMap = nn ? this.t(nn + '_n', false, d.s) : null; m.normalScale.setScalar(d.ns ?? .6);
    m.roughness = r; m.needsUpdate = true;
  }
  restyle() { if (!this.home) return; for (const m of this.mats) { if (m.userData.surf) this.applySurf(m); else if (m.userData.asset) { const f = STYLES[this.lib.style].f?.[m.userData.asset] || [1, 1, 1]; m.color.setRGB(...m.userData.base.map((v, i) => v * f[i])); } } }
  async load(onBytes) {
    await pack('s_' + this.id, onBytes); forget('s_' + this.id); const J = take(`data/s/${this.id}.json`), D = this.D = J ? JSON.parse(await J.text()) : await fetch(`data/s/${this.id}.json`).then(r => { if (!r.ok) throw new Error(this.id + ' ' + r.status); return r.json(); }); const kinds = D.kinds; this.sun = kinds.includes('sun');
    const quick = this.lib.quick, later = i => quick && (!this.home || LATE.test(i[7])), [buf, lib] = await Promise.all([loadBin(`data/s/${this.id}.bin`, onBytes), Promise.all([...new Set(D.inst.filter(i => !later(i)).map(i => i[0]))].map(id => this.lib.asset(id).then(a => [id, a]))).then(Object.fromEntries)]);
    const g = k => { const [o, n, t] = D.bin[k]; return new ARR[t](buf, o, n); }, has = k => k in D.bin, S = this.group, one = [1, 1], rg = k => D.range[k] || one;
    this.U.uM.value.set(rg('day')[0], rg('sun')[0], rg('lamp')[0]); this.U.uMv.value.set(rg('day')[1], rg('sun')[1], rg('lamp')[1]); this.lmaps = [];
    const lightMap = (k, i) => { const t = this.tex.own(`tex/s/${this.id}_${k}.webp`); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; this.U['L' + i].value = t; this.lmaps.push(t); return t; };
    ['day', 'sun', 'lamp'].forEach((k, i) => { if (!kinds.includes(k)) return; if (k === 'sun' && quick && this.id === 'K') this.sunset = () => { this.sunset = null; return lightMap(k, i).ready; }; /* not used by day: it follows after the first room */ else lightMap(k, i); });
    let big = 0; for (const [k, r] of Object.entries(D.rooms)) {
      r.R = r.rects || null; const xs = r.rects ? r.rects.flatMap(q => [q[0], q[2]]) : r.poly.map(p => p[0]), ys = r.rects ? r.rects.flatMap(q => [q[1], q[3]]) : r.poly.map(p => p[1]); let a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys); r.bb = [a, c, b, d]; r.area = r.rects ? r.rects.reduce((s, q) => s + (q[2] - q[0]) * (q[3] - q[1]), 0) : (b - a) * (d - c);
      let px = (a + b) / 2, pz = (c + d) / 2; if (r.rects && r.rects.length > 1) { const q = r.rects.reduce((m, q) => (q[2] - q[0]) * (q[3] - q[1]) > (m[2] - m[0]) * (m[3] - m[1]) ? q : m); px = (q[0] + q[2]) / 2; pz = (q[1] + q[3]) / 2; }
      const P = this.probes[k] = { k, min: vec(a, 0, c), max: vec(b, k.startsWith('toilet') ? 2.45 : r.h || D.H, d), pos: vec(px, 1.45, pz), wmin: vec(0, 0, 0), wmax: vec(0, 0, 0), wpos: vec(0, 0, 0), rt: null }; if (r.area > big) { big = r.area; this.first = P; }
    }
    if (this.id === 'K') this.probes.dining.pos.set(5.9, 1.45, 5.0); if (this.probes.living) this.first = this.probes.living; this.place(0, 0);
    this.bright = {}; for (const [, m, r] of D.arch) if (m === 'bathwall' && this.probes[r] && this.probes[r] !== this.first) this.bright[r] = 1.5; /* rooms clad in marble came out of the light bake too dim */ for (const k of ['helper', 'store', 'th']) if (this.probes[k]) this.bright[k] = 1.7;
    for (const [k, m, r] of D.arch) {
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(g(k + 'p'), 3)); G.setAttribute('normal', v3n(g(k + 'n'))); G.setAttribute('uv', new THREE.BufferAttribute(g(k + 'u'), 2)); G.setAttribute('aL', new THREE.BufferAttribute(g(k + 'l'), 2, true)); G.setIndex(new THREE.BufferAttribute(g(k + 'i'), 1));
      const me = new THREE.Mesh(G, this.surf(m, 'map', r)); me.userData.mat = m; S.add(me); this.pick.push(me); if (m === 'mirror') this.mirrorFrom(G, r);
    }
    const piv = {}; for (const d of D.doors) { if (d.go === null) delete d.go; /* an ordinary inner door leads nowhere special: without this, tap to walk stopped at closed doors */ // every leaf hangs on a pivot at its hinge, or slides
      const p = new THREE.Group(); p.position.set(d.hinge[0], 0, d.hinge[1]); S.add(p); piv[d.id] = p; const c = d.ax === 'y' ? [0, d.dir] : [d.dir, 0], o = d.ax === 'y' ? [d.into, 0] : [0, d.into], th = Math.atan2(c[0] * o[1] - c[1] * o[0], c[0] * o[0] + c[1] * o[1]); this.doors.push({ ...d, sp: this, c, th, pivot: p, t: 0, target: 0, room: '' });
    }
    for (const [k, m, r, door] of D.soft) {
      const G = new THREE.BufferGeometry(), n = D.bin[k + 'p'][1] / 3; G.setAttribute('position', new THREE.BufferAttribute(g(k + 'p'), 3)); G.setAttribute('normal', v3n(g(k + 'n'))); G.setAttribute('uv', new THREE.BufferAttribute(g(k + 'u'), 2)); G.setIndex(new THREE.BufferAttribute(g(k + 'i'), 1)); ['d', 's', 'l'].forEach((c, i) => { if (has(k + c)) G.setAttribute('l' + i, pad(g(k + c), n)); });
      const me = new THREE.Mesh(G, this.surf(m, 'vert', this.probes[r] ? r : this.first.k)); if (m === 'sheer') me.renderOrder = 3;
      if (door && piv[door]) { const d = this.doors.find(q => q.id === door); me.position.set(-d.hinge[0], 0, -d.hinge[1]); piv[door].add(me); d.room = r; } else S.add(me); this.pick.push(me);
    }
    const put = ([id, x, y, z, a, tilt, s, room, glow], i) => {
      const b = lib[id], G = new THREE.BufferGeometry(); G.setAttribute('position', b.p); G.setAttribute('normal', b.n); G.setAttribute('uv', b.u); G.setIndex(b.i); ['d', 's', 'l'].forEach((c, j) => { if (has('i' + i + c)) G.setAttribute('l' + j, pad(g('i' + i + c), b.m.length, b.m)); });
      const ms = b.a.groups.map(([mi, st, ct], gi) => { G.addGroup(st, ct, gi); return this.assetMat(id, b.a.mats[mi], mi, room, glow); });
      const me = new THREE.Mesh(G, ms); me.position.set(x, y, z); me.rotation.set(tilt * Math.PI / 180, a * Math.PI / 180, 0, 'YXZ'); me.scale.setScalar(s); me.userData.furn = id; S.add(me); this.pick.push(me); G.computeBoundingSphere(); const c = G.boundingSphere; (this.far ??= []).push({ G, id, L: null, full: b, at: 0, x: x + c.center.x * s, z: z + c.center.z * s, r: c.radius * s }); return me;
    }; D.inst.forEach((o, i) => { if (!later(o)) put(o, i); });
    this.glazing(); this.covers(); this.signs(); this.col = D.col.filter(c => c[5] > .22 && c[4] < 1.7 && !(c[5] - c[4] < .02)); // rugs and lintels do not block
    const layer = o => { if (o.isMesh) { const l = [].concat(o.material); if (l.every(m => m.transparent)) o.layers.set(1); else if (l.some(m => m.transparent)) o.layers.enable(1); } }; S.traverse(layer); /* layer 1 = seen through, drawn after the view outside */ await Promise.all(this.lmaps.map(t => t.ready)); this.lib.live.add(this); if (this.lib.light) this.setLight(this.lib.light);
    const todo = new Map(); D.inst.forEach((o, i) => { if (later(o)) todo.set(o[7], [...todo.get(o[7]) || [], [o, i]]); });
    if (todo.size && this.home) this.late = new Set(todo.keys()); // these rooms still lack furniture: doors and jumps wait for them
    if (todo.size) this.rest = async (cam, scene) => { this.rest = null; const R = this.lib.renderer, tick = () => this.lib.calm(400), l = [...todo.keys()]; // two rooms at a time, each made ready before it is shown, so walking stays smooth; the room somebody wants to enter goes first
      const one = async () => { while (l.length) { const h = l.indexOf(this.lib.hurry), k = l.splice(Math.max(0, h), 1)[0], made = []; await Promise.all(todo.get(k).map(async ([o]) => { lib[o[0]] = await this.lib.asset(o[0]); })); for (const [o, i] of todo.get(k)) { await tick(); if (this.dead) return; const me = put(o, i); S.remove(me); layer(me); made.push(me); } await Promise.all(this.tex.wait); await this.warm(); await Promise.race([Promise.all(made.map(me => R.compileAsync(me, cam, scene).catch(() => { }))), new Promise(r => setTimeout(r, 3000))]); if (this.dead) return; for (const me of made) { S.add(me); me.updateMatrixWorld(true); } this.late?.delete(k); this.lib.fresh?.(); } };
      await Promise.all([one(), one()]); for (const m of this.mirrors || []) m.far = null; this.late = null; };
    return this;
  }
  assetMat(id, q, mi, room, glow) {
    const key = [id, mi, room, glow ?? ''].join('|'); this.am ??= {}; if (this.am[key]) return this.am[key]; const f = n => (this.lib.q.low ? 'abo_s/' : 'abo/') + n.replace(/\.(jpg|png)$/, '.webp');
    const m = new THREE.MeshStandardMaterial({ roughness: q.rough ?? .6, metalness: q.metal ?? 0 }); m.color.setRGB(...(q.color || [1, 1, 1])); if (id === 'B07PC11RDT') { m.color.setRGB(.155, .062, .028); m.roughness = .48; q = {}; } // scan texture breaks up on the back of this chair, so plain leather
    if (q.map) { m.map = this.raw(f(q.map), true); m.map.flipY = true; } if (q.orm) { m.roughnessMap = m.metalnessMap = this.raw(f(q.orm)); m.roughness = 1; m.metalness = 1; } if (q.nrm) m.normalMap = this.raw(f(q.nrm));
    if (q.alpha === 'map') { m.alphaTest = .45; m.side = THREE.DoubleSide; } else if (typeof q.alpha === 'number' || q.trans) { m.transparent = true; m.opacity = typeof q.alpha === 'number' ? q.alpha : .28; m.depthWrite = false; } if (q.ds) m.side = THREE.DoubleSide;
    m.userData.asset = id; m.userData.base = m.color.toArray(); return this.am[key] = this.patch(m, 'vert', room, glow);
  }
  mirrorFrom(G, room) { // panels that share a wall become one reflector
    const p = G.attributes.position, n = G.attributes.normal; this.mirrors ??= []; const by = {};
    for (let i = 0; i < p.count; i += 4) { const B = new THREE.Box3(); for (let k = 0; k < 4; k++) B.expandByPoint(vec(0, 0, 0).fromBufferAttribute(p, i + k)); const N = vec(0, 0, 0).fromBufferAttribute(n, i).normalize(); if (Math.abs(N.y) > .5) continue; const c = B.getCenter(vec(0, 0, 0)), k = [N.x.toFixed(0), N.z.toFixed(0), c.dot(N).toFixed(2)].join(); if (by[k]) by[k].B.union(B); else by[k] = { N, B }; }
    for (const { N, B } of Object.values(by)) { const c = B.getCenter(vec(0, 0, 0)), s = B.getSize(vec(0, 0, 0)), w = Math.max(s.x, s.z), h = s.y; if (w * h > .2) this.mirrors.push({ room, c, N, w, h }); }
  }
  // Real mirrors.  Only the part of the view that the mirror fills is drawn, so a small picture is sharp and cheap; it is redrawn every second frame, and hardly at all while the visitor stands still.
  // most = largest room with real mirrors in square metres (phones: bathrooms only)
  enableMirrors(px, most = 1e9) {
    const v = vec(0, 0, 0), eye = new THREE.PerspectiveCamera(); eye.layers.enable(1);
    for (const m of this.mirrors || []) {
      if (m.obj || this.D.rooms[m.room]?.area > most) continue; const r = new Reflector(new THREE.PlaneGeometry(m.w, m.h), { textureWidth: px, textureHeight: Math.max(64, Math.round(px * m.h / m.w)), clipBias: .001, color: 0xe6ebea, multisample: this.lib.q.low ? 0 : 4 }); r.position.copy(m.c).addScaledVector(m.N, .004); r.lookAt(r.position.clone().add(m.N)); r.visible = false; const f = r.onBeforeRender, last = new THREE.Matrix4(); m.n = 0;
      r.onBeforeRender = (R, s, cam) => {
        const n = m.n++, st = this.doors.reduce((a, d) => a + d.t, this.U.w0.value.x + 7 * this.U.w2.value.x), same = m.st === st && last.equals(cam.matrixWorld); if (n > 2 && (same ? n % 12 : n % 2)) return; last.copy(cam.matrixWorld); m.st = st;
        let x0 = 1, x1 = -1, y0 = 1, y1 = -1; for (const a of [-.5, .5]) for (const b of [-.5, .5]) { v.set(a * m.w, b * m.h, 0).applyMatrix4(r.matrixWorld).applyMatrix4(cam.matrixWorldInverse); if (v.z > -.05) { x0 = y0 = -1; x1 = y1 = 1; break; } v.applyMatrix4(cam.projectionMatrix); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
        x0 = Math.max(-1, x0 - .02); y0 = Math.max(-1, y0 - .02); x1 = Math.min(1, x1 + .02); y1 = Math.min(1, y1 + .02); if (x1 - x0 < .01 || y1 - y0 < .01) return;
        eye.far = cam.far; eye.matrixWorld.copy(cam.matrixWorld); eye.projectionMatrix.copy(cam.projectionMatrix); const e = eye.projectionMatrix.elements, w = (x1 - x0) / 2, h = (y1 - y0) / 2; e[8] = (e[8] + (x0 + x1) / 2) / w; e[9] = (e[9] + (y0 + y1) / 2) / h; e[0] /= w; e[5] /= h;
        const b = s.background; s.background = (this.back ??= new THREE.Color()).setRGB(...(this.sky || [.5, .55, .6])); /* windows in a mirror show sky, not black */ const D = this.doors.filter(d => d.room === m.room), off = []; if (D.length && !D.some(d => d.t > 0)) for (const o of m.far ??= this.away(m.room)) if (o.visible) { o.visible = false; off.push(o); } /* door shut: what lies outside this room cannot be in the picture */ f.call(r, R, s, eye); for (const o of off) o.visible = true; s.background = b;
      };
      m.obj = r; this.group.add(r);
    }
  }
  // everything that does not touch the room
  away(k) { const P = this.probes[k], A = P.min.clone().addScalar(-.3), B = P.max.clone().addScalar(.3), b = new THREE.Box3(), room = new THREE.Box3(A, B); return this.group.children.filter(o => { if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position) return false; o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); o.updateMatrix(); return !b.copy(o.geometry.boundingBox).applyMatrix4(o.matrix).intersectsBox(room); }); }
  // the mirrors of the room the visitor is in; phones give the memory back on leaving
  showMirrors(room) { for (const m of this.mirrors || []) if (m.obj) { const on = m.room === room; if (m.obj.visible && !on && this.lib.q.low) { m.obj.getRenderTarget().dispose(); m.n = 0; } m.obj.visible = on; } }
  // Unseen covers over the outer openings: the open sides of balconies and the windows.  The rooms are built without outside faces, so when the visitor
  // stands on a balcony these covers keep the other rooms out of the picture and the outside of the building shows there instead (see render() in main.js).
  covers() {
    const D = this.D, P = [], I = [], add = (x0, z0, x1, z1, y0, y1) => { const n = P.length / 3; P.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0); I.push(n, n + 1, n + 2, n, n + 2, n + 3); }, at = (x, z) => { const k = this.roomAt(x + this.ox, z + this.oz); return k ? D.rooms[k].outdoor ? 2 : 1 : 0; }, OUT = .16;
    const holes = [...D.open, ...D.doors].filter(o => o.p).map(o => o.ax === 'x' ? [o.a - .08, o.p[0] - .05, o.b + .08, o.p[1] + .05, true] : [o.p[0] - .05, o.a - .08, o.p[1] + .05, o.b + .08, false]); // doors and windows to a balcony stay open
    this.open = Object.values(D.rooms).filter(r => r.outdoor);
    for (const r of this.open) for (const p of r.rects ? r.rects.map(q => [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]]) : [r.poly]) {
      let ar = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; ar += a[0] * b[1] - b[0] * a[1]; }); const sg = Math.sign(ar), runs = p.map((a, i) => {
        const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / .05)), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, nx = dz * sg, nz = -dx * sg, R = []; let s = -1; if (l < .02) return { R, l, a, dx, dz, nx, nz };
        for (let k = 0; k <= n; k++) { const t = (k + .5) / n * l, free = k < n && [.06, .15, .28, .4, .55].every((o, j) => { const x = a[0] + dx * t + nx * o, z = a[1] + dz * t + nz * o; return !(j < 4 && at(x, z)) && !holes.some(h => h[4] === Math.abs(dx) > .7 && x > h[0] && x < h[2] && z > h[1] && z < h[3]); }); if (free && s < 0) s = k; if (!free && s >= 0) { R.push([s / n * l, k / n * l]); s = -1; } } return { R, l, a, dx, dz, nx, nz };
      });
      runs.forEach((e, i) => { const before = runs[(i + runs.length - 1) % runs.length], after = runs[(i + 1) % runs.length]; for (let [u, v] of e.R) { const cu = u < .01 && before.R.some(q => q[1] > before.l - .01), cv = v > e.l - .01 && after.R.some(q => q[0] < .01); u -= cu ? OUT : .03; v += cv ? OUT : .03; const X = t => e.a[0] + e.dx * t + e.nx * OUT, Z = t => e.a[1] + e.dz * t + e.nz * OUT; add(X(u), Z(u), X(v), Z(v), -.5, (r.h || D.H) + .5); for (const [t, c, d] of [[u, cu, -.1], [v, cv, .1]]) if (!c && at(e.a[0] + e.dx * (t + d) + e.nx * .1, e.a[1] + e.dz * (t + d) + e.nz * .1) !== 2 && (t > .05 && t < e.l - .05 || at(e.a[0] + e.dx * (t + d) - e.nx * .1, e.a[1] + e.dz * (t + d) - e.nz * .1) !== 2)) { const w = OUT - .007; add(X(t) - e.nx * w, Z(t) - e.nz * w, X(t), Z(t), -.5, (r.h || D.H) + .5); } /* closes the gap beside the wall, not where the next balcony carries on */ } });
    }
    for (const o of D.open) { if (!['window', 'slider', 'vent', 'glazing'].includes(o.kind)) continue; const x = o.ax === 'x', m = (o.a + o.b) / 2, side = g => { let k = 0; for (const u of [o.a + .1, m, o.b - .1]) for (const d of [.1, .3, .5]) { const c = g < 0 ? o.p[0] - d : o.p[1] + d; k = Math.max(k, x ? at(u, c) : at(c, u)); } return k; }, l = side(-1), h = side(1); if (l && h || !l && !h) continue; const c = l ? o.p[1] + .03 : o.p[0] - .03; x ? add(o.a - .05, c, o.b + .05, c, o.z0 - .05, o.z1 + .05) : add(c, o.a - .05, c, o.b + .05, o.z0 - .05, o.z1 + .05); }
    if (!P.length) return; const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setIndex(I); const m = this.cover = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })); m.renderOrder = -100; m.visible = false; this.group.add(m);
  }
  // the balcony the visitor stands on, or is about to step onto
  onBalcony(x, z, m = .45) { x -= this.ox; z -= this.oz; return this.open.find(r => x > r.bb[0] - m && x < r.bb[2] + m && z > r.bb[1] - m && z < r.bb[3] + m); }
  glazing() {
    const D = this.D, W = {}, add = (room, x0, z0, x1, z1, y0, y1) => (W[room] ??= []).push([x0, z0, x1, z1, y0, y1]); const F = {};
    for (const o of D.open) {
      if (!['window', 'slider', 'vent', 'glazing'].includes(o.kind) && !(o.kind === 'gap' && (o.exit || o.z0 > .5))) continue; const c = (o.p[0] + o.p[1]) / 2, x = o.ax === 'x', m = (o.a + o.b) / 2, sl = o.kind === 'slider', a = sl && o.flip ? m : o.a, b = sl && !o.flip ? m : o.b;
      if (o.kind !== 'gap') add(o.room, x ? a : c, x ? c : a, x ? b : c, x ? c : b, o.z0, o.z1); this.windows.push(new THREE.Box3(vec(x ? o.a : c, o.z0, x ? c : o.a), vec(x ? o.b : c, o.z1, x ? c : o.b)));
    }
    for (const q of D.glass) { const x = q[2] - q[0] > q[3] - q[1], c = x ? (q[1] + q[3]) / 2 : (q[0] + q[2]) / 2; (F[q[6]] ??= []).push(x ? [q[0], c, q[2], c, q[4], q[5]] : [c, q[1], c, q[3], q[4], q[5]]); }
    const make = (list, room, o) => {
      const n = list.length * 4, p = new Float32Array(n * 3), N = new Float32Array(n * 3), u = new Float32Array(n * 2), l = new Float32Array(n * 3).fill(o.l || 0), ix = []; list.forEach(([x0, z0, x1, z1, y0, y1], i) => { const L = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / L, nz = -(x1 - x0) / L; [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]].forEach((v, k) => { p.set(v, (i * 4 + k) * 3); N.set([nx, 0, nz], (i * 4 + k) * 3); }); const b = i * 4; ix.push(b, b + 1, b + 2, b, b + 2, b + 3); });
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.BufferAttribute(u, 2)); for (const k of ['l0', 'l1', 'l2']) G.setAttribute(k, new THREE.BufferAttribute(l, 3)); G.setIndex(ix);
      const m = new THREE.MeshStandardMaterial({ color: o.c, roughness: .03, transparent: true, opacity: o.o, depthWrite: false, side: THREE.DoubleSide }); this.patch(m, 'vert', room); const me = new THREE.Mesh(G, m); me.renderOrder = 5; this.group.add(me);
    };
    for (const [r, l] of Object.entries(W)) make(l, r, { c: 0x0a0d0d, o: .1 }); for (const [r, l] of Object.entries(F)) make(l, r, { c: 0x9fc9bd, o: .13, l: .4 });
  }
  signs() { // floor indicators, home numbers and wayfinding.  [kind, x, y, z, axis, normal sign, home index]
    this.sg = []; for (const [k, x, y, z, ax, n, i] of this.D.signs || []) {
      const [w, h, W, H] = k === 'floor' ? [.36, .16, 128, 56] : k === 'home' ? [.21, .10, 128, 61] : k === 'stair' ? [.34, .12, 170, 60] : k === 'club' ? [2.6, .5, 512, 98] : [.34, .16, 128, 60]; const c = document.createElement('canvas'); c.width = W; c.height = H; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const lit = k === 'floor' || k === 'clublift' || k === 'stair', m = new THREE.MeshBasicMaterial({ map: t, transparent: k === 'club' }); m.userData.k = lit ? 1.1 : .55; const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); me.position.set(ax === 'x' ? x : x + n * .004, z, ax === 'x' ? y + n * .004 : y); me.rotation.y = ax === 'x' ? (n > 0 ? 0 : Math.PI) : n > 0 ? Math.PI / 2 : -Math.PI / 2; this.group.add(me); this.sg.push({ k, i, c, t, m, me });
    }
  }
  label(f) { // f: function(kind, index) -> text
    for (const s of this.sg) { const x = s.c.getContext('2d'), W = s.c.width, H = s.c.height, tx = f(s.k, s.i) ?? ''; if (s.tx === tx) continue; s.tx = tx; x.clearRect(0, 0, W, H); if (s.k !== 'club') { x.fillStyle = s.k === 'home' ? '#7d6336' : s.k === 'stair' ? '#1c6b43' : '#0a0b0c'; x.fillRect(0, 0, W, H); } x.fillStyle = s.k === 'floor' || s.k === 'clublift' ? '#ffb46a' : s.k === 'home' ? '#1d160b' : s.k === 'club' ? '#f0d9a8' : '#fff'; let z = H * .74; const F = n => `600 ${n}px ${s.k === 'club' ? 'Georgia,serif' : 'system-ui,sans-serif'}`; x.font = F(z); while (x.measureText(tx).width > W * .92) x.font = F(z -= 2); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(tx, W / 2, H * .54); s.t.needsUpdate = true; }
  }
  // the room behind this door that still waits for its furniture
  behind(d) { if (!this.late?.size) return; const [a, b, e, f] = [d.hinge[0], d.hinge[1], d.c[0] * d.w / 2, d.c[1] * d.w / 2], x = a + e + this.ox, z = b + f + this.oz; for (const v of [-.6, .6]) { const k = this.roomAt(x + (d.ax === 'x' ? 0 : v), z + (d.ax === 'x' ? v : 0)); if (this.late.has(k)) return k; } }
  place(x, z) { this.ox = x; this.oz = z; this.group.position.set(x, 0, z); this.group.updateMatrixWorld(true); const o = vec(x, 0, z); for (const P of Object.values(this.probes)) { P.wmin.copy(P.min).add(o); P.wmax.copy(P.max).add(o); P.wpos.copy(P.pos).add(o); } }
  roomAt(X, Z) { const x = X - this.ox, z = Z - this.oz; for (const [k, r] of Object.entries(this.D.rooms)) { if (r.rects) { if (r.rects.some(q => x >= q[0] && x <= q[2] && z >= q[1] && z <= q[3])) return k; continue; } let c = false; const p = r.poly; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; if (c) return k; } return null; }
  seg(d) { if (d.slide) { const s = d.slide * d.w * .96 * d.t, a = d.hinge; return d.ax === 'x' ? [a[0] + s + this.ox, a[1] + this.oz, a[0] + s + d.w + this.ox, a[1] + this.oz] : [a[0] + this.ox, a[1] + s + this.oz, a[0] + this.ox, a[1] + s + d.w + this.oz]; } const a = d.th * d.t, c = Math.cos(a), s = Math.sin(a), v = [d.c[0] * c - d.c[1] * s, d.c[0] * s + d.c[1] * c]; return [d.hinge[0] + this.ox, d.hinge[1] + this.oz, d.hinge[0] + v[0] * d.w + this.ox, d.hinge[1] + v[1] * d.w + this.oz]; }
  pose(d) { const e = d.t * d.t * (3 - 2 * d.t); if (d.slide) { const s = d.slide * d.w * .96 * e; d.pivot.position.set(d.hinge[0] + (d.ax === 'x' ? s : 0), 0, d.hinge[1] + (d.ax === 'x' ? 0 : s)); } else d.pivot.rotation.y = -d.th * d.t; }
  setLight(L) {
    if (L.w1[0] > 0) this.sunset?.();
    const U = this.U, w0 = [...L.w0], w1 = L.w1; if (!this.sun) for (let i = 0; i < 3; i++) w0[i] += w1[i] * [.95, .55, .30][i] * 1.5; // spaces without a sunset bake reuse the day bake, tinted
    U.w0.value.set(...w0); U.w1.value.set(...w1); U.w2.value.set(...L.w2); U.uLamp.value = L.lamp; this.job = null; for (const m of this.emis || []) { const e = m.userData.screen ? 1.4 : .25 + L.lamp * m.userData.emis; m.color.setRGB(e, e * (m.userData.screen ? .97 : L.lamp ? .78 : .95), e * (m.userData.screen ? .9 : L.lamp ? .52 : .9)); }
    for (const s of this.sg) s.m.color.setScalar(s.m.userData.k * (s.m.userData.k > 1 ? 1.6 : L.lamp ? 1 : .7) / L.exp); this.sky = L.sky; this.queue = Object.keys(this.probes);
  }
  // level of detail of the furniture around the visitor
  detail(X, Z, k = 1) { const x = X - this.ox, z = Z - this.oz; for (const f of this.far || []) { if (!(f.L ??= this.lib.lod?.[f.id])) continue; const d = (Math.hypot(f.x - x, f.z - z) - f.r) * k, l = d < (f.at > 0 ? 1.9 : 2.3) ? 0 : d < (f.at > 1 ? 6 : 6.8) ? 1 : 2; if (l === f.at) continue; f.at = l; f.G.clearGroups(); if (l) { const q = f.L[l - 1]; f.G.setIndex(q.i); q.g.forEach(([a, n], i) => n && f.G.addGroup(a, n, i)); } else { f.G.setIndex(f.full.i); f.full.a.groups.forEach(([, a, n], i) => f.G.addGroup(a, n, i)); } } }
  // Reflections of the rooms are drawn in small steps, one per frame: six views, then the blurred copies.  The nearest room goes first, rooms far away wait until the visitor stands still.
  // whole = finish one room at once, while a loading message is up anyway
  stepProbe(scene, whole, at, rest = true) {
    if (!this.job) {
      if (!this.queue?.length) return false; let k = this.queue[0]; if (at) { let b = 1e9; const x = at.x - this.ox, z = at.z - this.oz; for (const q of this.queue) { const P = this.probes[q], d = Math.hypot(Math.max(P.min.x - x, 0, x - P.max.x), Math.max(P.min.z - z, 0, z - P.max.z)) + (Math.hypot(P.pos.x - x, P.pos.z - z) * .01); if (d < b) { b = d; k = q; } } if (b > 7 && !rest) return false; }
      this.queue.splice(this.queue.indexOf(k), 1); this.job = { k, s: this.lib.rf.start(this.probes[k].wpos) };
    }
    const J = this.job, P = this.probes[J.k], bg = scene.background, ms = (this.mirrors || []).map(m => m.obj?.visible); for (const m of this.mirrors || []) if (m.obj) m.obj.visible = false;
    scene.background = new THREE.Color(...this.sky); let rt; do rt = this.lib.rf.step(J.s, scene); while (whole && !rt); scene.background = bg; (this.mirrors || []).forEach((m, i) => { if (m.obj) m.obj.visible = ms[i]; });
    if (rt) { const old = P.rt; P.rt = rt; for (const m of this.mats) if (m.userData.room === J.k || !this.probes[m.userData.room]?.rt) m.envMap = rt.texture; /* rooms still waiting borrow it */ old?.dispose(); this.job = null; } return true;
  }
  // sends pictures to the graphics chip one at a time while loading, so the first look at a room does not stall
  async warm() { const R = this.lib.renderer; const sent = this.lib.sent ??= new WeakSet(); const end = performance.now() + 2500; let t0 = performance.now(); for (const t of [...this.lmaps, ...this.used]) { if (this.dead || performance.now() > end) return; if (!t.image || sent.has(t)) continue; try { await t.image.decode?.(); } catch { /* already drawn or not decodable */ } R.initTexture(t); sent.add(t); t.addEventListener('dispose', () => sent.delete(t)); if (performance.now() - t0 > 7) { await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); } } }
  dispose() { this.dead = true; this.lib.live.delete(this); const keep = new Set(); for (const s of this.lib.live) for (const t of s.used) keep.add(t); for (const t of this.used) if (!keep.has(t)) t.dispose(); for (const t of this.lmaps || []) t.dispose(); this.group.traverse(o => { if (!o.isMesh) return; const G = o.geometry; if (o.userData.furn) { for (const k of ['position', 'normal', 'uv']) G.deleteAttribute(k); G.setIndex(null); } G.dispose(); }); /* model buffers are shared with other spaces, so only the light is freed */ for (const m of this.mats) m.dispose(); for (const s of this.sg || []) { s.t.dispose(); s.m.dispose(); } for (const P of Object.values(this.probes)) P.rt?.dispose(); for (const m of this.mirrors || []) m.obj?.dispose(); }
}
