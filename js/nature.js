// Grass, trees, shrubs and the photographic sky.
// Trees: real meshes close to the visitor, impostors further out (24 rendered views per species with colour and normals, lit in real time).
import * as THREE from 'three';
import { loadBin } from './space.js';
import { pack } from './pak.js';
const RND = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const WIND = 'uniform float uT;vec3 sway(vec3 p,vec3 o,float k){float g=sin(uT*.9+o.x*.09+o.z*.07)*.6+sin(uT*2.1+o.x*.31)*.25;p.x+=k*g;p.z+=k*.6*sin(uT*1.3+o.z*.21);return p;}\n';

export class Nature {
  constructor(site) { this.site = site; this.tex = site.tex; this.q = site.q; this.scene = site.scene; this.u = { uT: site.time, uSun: { value: new THREE.Vector3(0, 1, 0) } }; }
  async load(onBytes) {
    await pack(this.q.low ? 'n_low' : 'n_high', onBytes); this.F = await fetch('data/flora.json').then(r => r.json()); const S = { 0: ['oak', 'mango', 'ash', 'oak', 'mango'], 1: ['palmA', 'palmB'], 2: ['ash', 'mango', 'oak'] }, R = RND(17), D = this.site.D; this.mask();
    this.sp = {}; const add = (k, x, z, s) => (this.sp[k] ??= { l: [] }).l.push([x, z, s, R() * 6.283, R()]);
    const want = { 0: 7.6, 1: 9, 2: 5.2 }; D.trees.forEach(t => { for (const p of D.places) { const dx = t[0] - p.at[0], dz = t[1] - p.at[1], L = Math.hypot(p.look[0] - p.at[0], p.look[1] - p.at[1]) || 1, a = (dx * (p.look[0] - p.at[0]) + dz * (p.look[1] - p.at[1])) / L, b = Math.abs(dx * (p.look[1] - p.at[1]) - dz * (p.look[0] - p.at[0])) / L; if (Math.hypot(dx, dz) < 5 || a > 0 && a < 16 && b < 3.5) return; } /* keeps the view clear at named places */ const l = S[t[3]], k = l[Math.floor(R() * l.length)]; add(k, t[0], t[1], want[t[3]] / this.F[k].H * (.8 + .45 * R()) * Math.max(.75, Math.min(1.25, t[2]))); });
    const B = ['laurel', 'violet', 'shrub', 'laurel', 'bamboo']; for (const t of D.trees) if (R() < (this.q.low ? .45 : .8)) for (let j = 0, n = 1 + Math.floor(R() * 3); j < n; j++) { const a = R() * 6.283, r = 1.1 + 2.2 * R(), x = t[0] + Math.cos(a) * r, z = t[1] + Math.sin(a) * r; if (this.at(x, z) > .8 && this.at(x + .6, z) > .8 && this.at(x - .6, z) > .8 && this.at(x, z + .6) > .8 && this.at(x, z - .6) > .8) add(B[Math.floor(R() * (R() < .3 ? 5 : 4))], x, z, .75 + .7 * R()); }
    await Promise.all(Object.entries(this.sp).map(([k, s]) => this.species(k, s, onBytes))); this.grass(); this.refill(0, 0, 0, true);
  }
  // where grass may grow: the ground map minus everything built, 1 px = .5 m
  mask() {
    const D = this.site.D, W = this.site.W, im = this.tex.raw(this.q.low ? 'tex/splat_s.png' : 'tex/splat.png').image, w = Math.round(D.size[0] * 2), h = Math.round(D.size[1] * 2), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); const d = x.getImageData(0, 0, w, h), p = d.data; for (let i = 0; i < p.length; i += 4) { const v = Math.max(0, 255 - (p[i] + p[i + 1]) * 1.6 - Math.max(0, p[i + 2] - 60) * 1.1); p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255; } x.putImageData(d, 0, 0);
    x.setTransform(2, 0, 0, 2, D.origin[0] * 2, D.origin[1] * 2); x.fillStyle = x.strokeStyle = '#000'; x.lineWidth = .8; x.lineJoin = 'round'; const P = l => { x.beginPath(); l.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.closePath(); x.fill(); x.stroke(); }; P(D.lake); for (const l of [D.pools, D.play, D.clubs]) for (const q of l) P(q.p); for (const q of D.courts) x.fillRect(q.r[0] - .4, q.r[1] - .4, q.r[2] - q.r[0] + .8, q.r[3] - q.r[1] + .8); for (const t of D.towers) for (const u of [...t.units, ...t.core]) x.fillRect(u[0] - .3, u[1] - .3, u[2] - u[0] + .6, u[3] - u[1] + .6);
    for (const v of D.villas) x.fillRect(v[1] - v[3] * .27, v[2] - v[4] * .27, v[3] * .54, v[4] * .54); for (const v of D.ctx) x.fillRect(v[0] - v[2] / 2, v[1] - v[3] / 2, v[2], v[3]); for (const c of W.T.clubs) P(c.hull); this.mw = w; this.mh = h; const e = x.getImageData(0, 0, w, h).data; this.md = new Uint8Array(w * h); for (let i = 0; i < this.md.length; i++) this.md[i] = e[i * 4];
    const f = new Uint8Array(w * h); for (let j = 0; j < h; j++) f.set(this.md.subarray((h - 1 - j) * w, (h - j) * w), j * w); const t = this.mt = new THREE.DataTexture(f, w, h, THREE.RedFormat); t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  }
  at(x, z) { const D = this.site.D, i = Math.floor((x + D.origin[0]) * 2), j = Math.floor((z + D.origin[1]) * 2); return i < 0 || j < 0 || i >= this.mw || j >= this.mh ? 0 : this.md[j * this.mw + i] / 255; }

  async species(k, s, onBytes) {
    const F = this.F[k], T = this.tex, U = this.u, suf = this.q.low ? '_s' : '', n = s.l.length, near = Math.min(n, F.kind === 'bush' ? this.q.treeN * 2 : this.q.treeN), im = T.raw(`tex/fl_${k}_i${suf}.webp`, true), nm = T.raw(`tex/fl_${k}_n${suf}.webp`); for (const t of [im, nm]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 1; } s.H = F.H; s.near = []; s.kind = F.kind;
    const LV = new THREE.Vector3(...({ bamboo: [.42, .42, .5], violet: [.55, .75, .5], laurel: [.6, .62, .55], palmB: [.6, .62, .5] }[k] || [.62, .66, .52])); // leaf albedo
    // impostor
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); s.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); s.b = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('iA', s.a); g.setAttribute('iB', s.b); g.instanceCount = 0;
    const V = `attribute vec4 iA;attribute float iB;uniform vec3 uSun;uniform float uD;varying vec2 vF;varying vec3 vR,vU,vV;varying vec3 vC;
vec3 board(){float s=iA.z;vec3 c=vec3(iA.x,${(F.H / 2).toFixed(3)}*s,iA.y);vec3 v=uD>.5?uSun:normalize(cameraPosition-c);if(uD<.5&&v.y<.02){v.y=.02;v=normalize(v);}vV=v;vR=normalize(cross(vec3(0.,1.,0.),v));vU=cross(v,vR);float az=atan(v.x,v.z)-iA.w,el=degrees(asin(clamp(v.y,-1.,1.)));vC=vec3(mod(az/6.2831853*8.+8.,8.),el<32.?clamp((el-4.)/28.,0.,1.):1.+clamp((el-32.)/30.,0.,1.),iB);vF=position.xy*.5+.5;return c+(vR*position.x+vU*position.y)*${F.rad.toFixed(3)}*s;}\n`;
    const P = `varying vec2 vF;varying vec3 vR,vU,vV;varying vec3 vC;uniform sampler2D tI,tN;uniform vec3 uL;
vec2 cl(float a,float e){return (vec2(mod(a,8.),2.-min(e,2.))+clamp(vF,.004,.996))/vec2(8.,3.);}
vec4 look(sampler2D t){float a=floor(vC.x+.0001),e=floor(vC.y+.0001),fa=smoothstep(.2,.8,vC.x-a),fe=smoothstep(.25,.75,vC.y-e);${this.q.low ? 'a+=step(.5,fa);e+=step(.5,fe);return texture2D(t,cl(a,e));' : 'return mix(mix(texture2D(t,cl(a,e)),texture2D(t,cl(a+1.,e)),fa),mix(texture2D(t,cl(a,e+1.)),texture2D(t,cl(a+1.,e+1.)),fa),fe);'}}\n`, ck = 'imp' + k;
    const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .5 }); m.onBeforeCompile = o => { Object.assign(o.uniforms, U, { uD: { value: 0 }, uL: { value: LV }, tI: { value: im }, tN: { value: nm } });
      o.vertexShader = o.vertexShader.replace('#include <common>', '#include <common>\n' + V).replace('#include <begin_vertex>', 'vec3 transformed=board();');
      o.fragmentShader = o.fragmentShader.replace('#include <common>', '#include <common>\n' + P).replace('#include <map_fragment>', `vec4 ic=look(tI);vec2 ts=fwidth(vF)*${suf ? 128 : 256}.;if(ic.a*(1.+.35*max(0.,log2(max(ts.x,ts.y))))<.42)discard;diffuseColor.rgb=ic.rgb*uL*mix(vec3(.82,.9,.7),vec3(1.12,1.04,.95),fract(vC.z*7.))*(.75+.5*vC.z)*mix(.62,1.12,smoothstep(.1,.8,vF.y));`)
        .replace('#include <normal_fragment_maps>', 'vec3 nq=look(tN).xyz*2.-1.;vec3 nw=normalize(vR*nq.x+vU*nq.y+vV*max(nq.z,-.2)+vec3(0.,.25,0.));normal=normalize((viewMatrix*vec4(nw,0.)).xyz);'); };
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = o => { Object.assign(o.uniforms, U, { uD: { value: 1 }, tI: { value: im } }); o.vertexShader = o.vertexShader.replace('#include <common>', '#include <common>\n' + V).replace('#include <begin_vertex>', 'vec3 transformed=board();'); o.fragmentShader = o.fragmentShader.replace('#include <common>', '#include <common>\n' + P).replace('#include <map_fragment>', 'if(look(tI).a<.4)discard;'); };
    m.customProgramCacheKey = () => ck; dm.customProgramCacheKey = () => ck + 'd'; s.far = new THREE.Mesh(g, m); s.far.customDepthMaterial = dm; s.far.frustumCulled = false; s.far.castShadow = s.far.receiveShadow = true; this.scene.add(s.far);
    // near mesh
    const buf = await loadBin(`data/f/${k}.bin`, onBytes); s.mesh = F.p.map(p => {
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, ...p.p), 3)); const N = new THREE.InterleavedBuffer(new Int8Array(buf, ...p.n), 4); G.setAttribute('normal', new THREE.InterleavedBufferAttribute(N, 3, 0, true)); G.setAttribute('aO', new THREE.InterleavedBufferAttribute(N, 1, 3, true)); G.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, ...p.u), 2)); G.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, ...p.i), 1));
      const t = p.t && T.raw(`tex/${p.t}.webp`, true); if (t) t.flipY = false; const w = F.kind === 'bush' ? .02 : .012, me = new THREE.MeshStandardMaterial({ map: t || null, color: t ? 0xffffff : new THREE.Color(...p.c), roughness: 1, side: p.a ? THREE.DoubleSide : THREE.FrontSide, alphaTest: p.a ? .4 : 0, envMapIntensity: .5 });
      const vs = o => { Object.assign(o.uniforms, U); o.vertexShader = o.vertexShader.replace('#include <common>', '#include <common>\nattribute float aO;varying float vO;varying float vI;' + WIND).replace('#include <begin_vertex>', `#include <begin_vertex>\nvO=aO;vI=fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.71);transformed=sway(transformed,instanceMatrix[3].xyz,${w}*max(0.,transformed.y-.3)*${p.a ? '(1.+.5*sin(uT*3.7+position.x*2.+position.z*3.))' : '1.'});`); };
      me.onBeforeCompile = o => { vs(o); o.fragmentShader = o.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vO,vI;').replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.rgb*=${p.a ? `vec3(${LV.toArray().map(v => v.toFixed(3))})*` : ''}vO*mix(vec3(.82,.9,.7),vec3(1.12,1.04,.95),fract(vI*7.))*(.85+.35*vI);`).replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; me.customProgramCacheKey = () => 'fl' + k + p.a;
      const d2 = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: p.a ? t : null, alphaTest: p.a ? .4 : 0, side: THREE.DoubleSide }); d2.onBeforeCompile = vs; d2.customProgramCacheKey = () => 'fld' + w + p.a;
      const i = new THREE.InstancedMesh(G, me, near); i.customDepthMaterial = d2; i.count = 0; i.frustumCulled = false; i.castShadow = i.receiveShadow = true; this.scene.add(i); return i; });
    s.cap = near;
  }
  // splits every species into near meshes and impostors around the viewer
  refill(x, y, z, force) {
    const c = this.rc; if (!force && c && Math.hypot(c[0] - x, c[1] - y, c[2] - z) < 2.5) return; this.rc = [x, y, z]; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const s of Object.values(this.sp)) {
      const bush = s.kind === 'bush', R = bush ? this.q.tree * .55 : this.q.tree, B = bush ? 110 : this.q.bill, h = s.H / 2; const l = s.l.map((t, i) => [Math.hypot(t[0] - x, y - h, t[1] - z), i]), nr = l.filter(a => a[0] < R).sort((a, b) => a[0] - b[0]).slice(0, s.cap), set = new Set(nr.map(a => a[1])); let k = 0; for (const [d, i] of l) { if (set.has(i) || d > B) continue; const t = s.l[i]; s.a.setXYZW(k, t[0], t[1], t[2], t[3]); s.b.setX(k++, t[4]); } s.far.geometry.instanceCount = k; s.far.visible = k > 0; s.a.needsUpdate = s.b.needsUpdate = true;
      nr.forEach(([, i], j) => { const t = s.l[i]; M.compose(v.set(t[0], 0, t[1]), Q.setFromAxisAngle(Y, t[3]), sc.setScalar(t[2])); for (const m of s.mesh) m.setMatrixAt(j, M); }); for (const m of s.mesh) { m.count = nr.length; m.visible = nr.length > 0; m.instanceMatrix.needsUpdate = true; }
    }
    this.site.dirty = true;
  }

  grass() {
    const q = this.q, T = this.tex, D = this.site.D, R = RND(5), mean = T.info.grass; this.gl = [];
    const tuft = (n, seg) => { const p = [], b = [], ix = []; for (let i = 0; i < n; i++) { const a = R() * 6.283, r = .11 * Math.sqrt(R()), cx = Math.cos(a) * r, cz = Math.sin(a) * r, f = R() * 6.283, w = .0035 + .003 * R(), h = .6 + .6 * R(), lean = .15 + .55 * R(), dx = Math.cos(f), dz = Math.sin(f), o = p.length / 3; for (let k = 0; k <= seg; k++) { const t = k / seg, W = k === seg ? 0 : w * (1 - t * .45), y = h * t * (1 - .18 * lean * t), l = h * lean * t * t * .8; for (const s of k === seg ? [0] : [-1, 1]) { p.push(cx - dz * W * s, y, cz + dx * W * s); b.push(dx * l, dz * l, t, R()); } } for (let k = 0; k < seg - 1; k++) { const a = o + k * 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); } const e = o + (seg - 1) * 2; ix.push(e, e + 1, e + 2); } return { p, b, ix }; };
    for (const [N, r, n, seg, r0] of [[q.grass * .55, q.gr * .36, 6, q.low ? 2 : 3, 0], [q.grass * .45, q.gr, 6, 1, q.gr * .33]]) {
      const t = tuft(n, seg), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(t.b, 4)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(t.p.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(t.ix); const o = new Float32Array(Math.floor(N) * 4); for (let i = 0; i < o.length; i++) o[i] = R(); g.setAttribute('iO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = o.length / 4;
      const m = new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide, envMapIntensity: .35 }); m.onBeforeCompile = s => {
        Object.assign(s.uniforms, this.u, { tM: { value: this.mt }, tN: { value: T.get('noise', false, 1) }, uO: { value: new THREE.Vector2(...D.origin) }, uS: { value: new THREE.Vector2(...D.size) } });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aB,iO;uniform sampler2D tM,tN;uniform vec2 uO,uS;varying vec3 vG;varying float vT;\n' + WIND).replace('#include <begin_vertex>', `
float S=${(2 * r).toFixed(2)};vec2 c=cameraPosition.xz,w=mod(iO.xy*S-c+S*.5,S)-S*.5+c;float d=distance(w,c);vec2 su=(w+uO)/uS;su.y=1.-su.y;float n1=texture2D(tN,w/170.).r,n2=texture2D(tN,w/23.).g,n3=texture2D(tN,w/3.1).b;
float k=smoothstep(.55,.95,texture2D(tM,su).r)*smoothstep(${r.toFixed(2)},${(r * .72).toFixed(2)},d)*${r0 ? `smoothstep(${(r0 * .8).toFixed(2)},${r0.toFixed(2)},d)` : '1.'};
float a=iO.z*6.283,cs=cos(a),sn=sin(a),h=(.06+.07*n3+.05*iO.w)*${seg === 1 ? '1.15' : '1.0'}*k;vec2 q=mat2(cs,sn,-sn,cs)*position.xz*${seg === 1 ? '(1.5+d*.05)' : '1.'},l=mat2(cs,sn,-sn,cs)*aB.xy;
float g=sin(uT*1.6+w.x*.45+w.y*.3)+.5*sin(uT*3.1+w.x*1.7);vec3 transformed=vec3(w.x+q.x+(l.x+.10*g*aB.z*aB.z)*h,position.y*h+.004,w.y+q.y+(l.y+.05*g*aB.z*aB.z)*h);if(k<.03)transformed=vec3(0.,-50.,0.);
vec3 G=vec3(${mean.map(v => v.toFixed(4))})*(.62+.8*mix(n1,n2,.4));G=mix(G,G*vec3(1.35,1.12,.7),smoothstep(.5,.8,n1)*.7);vT=aB.z;vG=G*mix(vec3(.85,1.,.8),vec3(1.35,1.18,.95),aB.w)*(.8+.4*iO.w);`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;varying float vT;').replace('#include <map_fragment>', 'diffuseColor.rgb=vG*mix(.5,1.55,vT);').replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; m.customProgramCacheKey = () => 'gr' + r + seg;
      const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; this.scene.add(me); this.gl.push(me);
    }
  }
  // lighter planting for slow devices: fewer blades, trees switch to pictures sooner
  cut(n) { const k = [1, .55, .3, .12][n]; for (const m of this.gl) { m.userData.n ??= m.geometry.instanceCount; m.geometry.instanceCount = Math.floor(m.userData.n * k); } this.q.tree = Math.min(this.q.tree, [99, 26, 16, 9][n]); this.rc = null; }
  view(p) { this.refill(p.x, p.y, p.z); const v = p.y < 14 && p.x > -560 && p.x < 480; for (const m of this.gl) m.visible = v; }
}
