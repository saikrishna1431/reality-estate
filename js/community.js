// Community built from traced master-plan data (data/community.json).  Footprints and positions are traced; heights and facades are illustrative.
import * as THREE from 'three';
import { loadBin } from './space.js';
import { pack } from './pak.js';
import { elev } from './world.js';
import { Nature } from './nature.js';
const RND = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

class Boxes { // merges axis-aligned boxes; uv in metres (u along the wall, v up), colour per box
  constructor(kinds) { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.w = kinds ? 4 : 3; this.k = 0; } // kinds: colour alpha carries the facade material kind
  quad(a, b, c, d, n, uv, col) { const o = this.p.length / 3; this.p.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { this.n.push(...n); this.c.push(...col); if (this.w === 4) this.c.push(this.k / 255); } this.u.push(...uv); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  box(x0, y0, z0, x1, y1, z1, col = [1, 1, 1], o = {}) {
    const U = o.u0 || 0, V = o.v0 ?? y0, w = x1 - x0, d = z1 - z0, h = y1 - y0, uv = l => [U, y0 - V, U + l, y0 - V, U + l, y1 - V, U, y1 - V];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], uv(w), col); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], uv(w), col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], uv(d), col); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], uv(d), col);
    if (!o.noTop) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [x0, z1, x1, z1, x1, z0, x0, z0], col); if (o.bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [x0, z0, x1, z0, x1, z1, x0, z1], col);
  }
  seg(ax, az, bx, bz, w, y0, y1, col) { // box along any direction
    const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz * w / 2, nz = dx * w / 2, A = [ax + nx, az + nz], B = [bx + nx, bz + nz], C = [bx - nx, bz - nz], D = [ax - nx, az - nz], f = (p, q, n) => this.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], n, [0, y0, L, y0, L, y1, 0, y1], col);
    f(A, B, [-dz, 0, dx]); f(C, D, [dz, 0, -dx]); this.quad([A[0], y1, A[1]], [B[0], y1, B[1]], [C[0], y1, C[1]], [D[0], y1, D[1]], [0, 1, 0], [0, 0, L, 0, L, w, 0, w], col); f(B, C, [dx, 0, dz]); f(D, A, [-dx, 0, -dz]);
  }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, this.w]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(this.i); return g; }
}
function flat(pts, y, uvs = 1) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1]))), g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / uvs, p.getZ(i) / uvs); return g; }

export class Community {
  constructor(tex, q) { this.tex = tex; this.q = q; this.scene = new THREE.Scene(); this.night = { value: 0 }; this.time = { value: 0 }; }
  async load(W, onBytes) {
    const D = this.D = await fetch('data/community.json').then(r => r.json()); await this.loadBlocked(); this.skyI = await fetch('data/sky.json').then(r => r.json()); this.skyT = {}; for (const k of ['day', 'sunset']) { const t = this.skyT[k] = this.tex.raw(`tex/sky_${k}${this.q.low ? '_s' : ''}.webp`); t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    this.plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }); this.glassM = new THREE.MeshStandardMaterial({ color: 0x1b2a2e, roughness: .06, metalness: .2, envMapIntensity: 1.6 });
    this.sky(); this.ground(); await this.facades(W, onBytes); this.villas(); this.clubs(); this.water(); this.lamps(); this.gate(); this.lights(); this.W = W; await Promise.all(this.tex.wait); this.nature = new Nature(this); await this.nature.load(onBytes); return this;
  }
  view(cam, inside) { const p = cam.position; this.refill(p.x, p.y, p.z); this.nature.view(p);
  }
  async loadBlocked() { const im = await new THREE.ImageLoader().loadAsync('data/blocked.png'), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; this.bw = c.width; this.bh = c.height; this.bl = new Uint8Array(c.width * c.height); for (let i = 0; i < this.bl.length; i++) this.bl[i] = d[i * 4] > 127 ? 1 : 0; }
  solid(x, z) { const i = Math.floor((x + this.D.origin[0]) * 2), j = Math.floor((z + this.D.origin[1]) * 2); return i < 0 || j < 0 || i >= this.bw || j >= this.bh || this.bl[j * this.bw + i] === 1; }
  clear(x, z) { const i = Math.floor((x + this.D.origin[0]) * 2), j = Math.floor((z + this.D.origin[1]) * 2); if (i >= 0 && j >= 0 && i < this.bw && j < this.bh) this.bl[j * this.bw + i] = 0; }
  free(x, z, r = .35) { for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (this.solid(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; } return !this.solid(x, z); }

  sky() {
    const U = this.skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sc: { value: new THREE.Color() }, cl: { value: new THREE.Color() }, stars: { value: 0 }, tP: { value: null }, pk: { value: 0 }, pt: { value: new THREE.Color(1, 1, 1) }, pu: { value: 0 }, tN: { value: this.tex.get('noise', false, 1) }, t: this.time };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 top,hor,sun,sc,cl;uniform float stars,t,pk,pu;uniform vec3 pt;uniform sampler2D tN,tP;
void main(){vec3 v=normalize(d);float h=max(v.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,1.,h),.42));float s=max(dot(v,sun),0.);if(pk>.5){float e=asin(clamp(v.y,-1.,1.))/1.5707963;vec3 q=texture2D(tP,vec2(fract(atan(v.x,-v.z)/6.2831853+pu),clamp(e,.002,.998))).rgb;q=q*q*pt+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)*.006;c=mix(hor,q,smoothstep(-.01,.05,v.y));c+=sc*(pow(s,40.)*.12+smoothstep(.99965,.9999,s)*30.*step(.3,sun.y));gl_FragColor=vec4(max(c,0.),1.);}else{c+=sc*(pow(s,6.)*.10+pow(s,60.)*.35+smoothstep(.99965,.9999,s)*30.);
if(v.y>.015){vec2 p=v.xz/(v.y+.12);float n=texture2D(tN,p*.09+t*.0006).r*.62+texture2D(tN,p*.31-t*.0009).g*.28+texture2D(tN,p*.9).b*.12;float a=smoothstep(.5,.78,n)*smoothstep(.015,.2,v.y);c=mix(c,cl*(.72+.5*n)+sc*pow(s,8.)*.4,a*.75);
c+=stars*(1.-a)*step(.9975,fract(sin(dot(floor(v.xz/(v.y+.4)*260.),vec2(12.9,78.2)))*43758.5))*.8;}
gl_FragColor=vec4(c,1.);}
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    const s = this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m); s.frustumCulled = false; s.renderOrder = -10; this.scene.add(s);
    this.envScene = new THREE.Scene(); const s2 = new THREE.Mesh(s.geometry, m); s2.frustumCulled = false; this.envScene.add(s2); const g = new THREE.Mesh(new THREE.CircleGeometry(50, 24).rotateX(-Math.PI / 2).translate(0, -2, 0), this.envG = new THREE.MeshBasicMaterial({ color: 0x555544 })); this.envScene.add(g);
  }
  ground() {
    const T = this.tex, D = this.D, sp = T.raw(this.q.low ? 'tex/splat_s.png' : 'tex/splat.png'); sp.wrapS = sp.wrapT = THREE.ClampToEdgeWrapping; sp.colorSpace = THREE.NoColorSpace; sp.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ roughness: .95 }), I = T.info, inv = n => new THREE.Vector3(...I[n]);
    const U = { sp: { value: sp }, tG: { value: T.get('grass', true, 1) }, tA: { value: T.get('tarmac', true, 1) }, tP: { value: T.get('pavers', true, 1) }, tE: { value: T.get('earth', true, 1) }, tN: { value: T.get('noise', false, 1) }, o: { value: new THREE.Vector2(...D.origin) }, sz: { value: new THREE.Vector2(...D.size) }, mP: { value: inv('pavers') } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;uniform sampler2D sp,tG,tA,tP,tE,tN;uniform vec2 o,sz;uniform vec3 mP;float gR;').replace('#include <map_fragment>', `
vec2 su=(vG+o)/sz;su.y=1.-su.y;vec3 k=smoothstep(.3,.7,texture2D(sp,su).rgb);k.b=texture2D(sp,su).b;float n1=texture2D(tN,vG/170.).r,n2=texture2D(tN,vG/23.).g;
vec3 g=mix(texture2D(tG,vG/2.3).rgb,texture2D(tG,vG.yx/7.1).rgb,.45)*(.62+.8*mix(n1,n2,.4));g=mix(g,g*vec3(1.35,1.12,.7),smoothstep(.5,.8,n1)*.7);
vec3 e=mix(texture2D(tE,vG/3.).rgb*2.2+vec3(.06,.045,.025),vec3(.24,.20,.13),.35)*(.7+.6*n2);
vec3 a=texture2D(tA,vG/3.).rgb*(1.5+.7*n2);vec3 p=texture2D(tP,vG/1.9).rgb/mP*vec3(.40,.34,.27)*(.85+.3*n1);
vec3 c=mix(g,e,k.b);c=mix(c,p,k.g);c=mix(c,a,k.r);float t=1.-min(1.,k.r+k.g);diffuseColor.rgb=c;gR=mix(.8,.97,t);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;');
    };
    const g = new THREE.PlaneGeometry(7000, 7000).rotateX(-Math.PI / 2), me = this.groundMesh = new THREE.Mesh(g, m); me.receiveShadow = true; this.scene.add(me);
  }
  // ---- towers and clubs: storey modules cut from the home plans (data/facade.bin), instanced on every floor, two levels of detail
  facadeMat() {
    const T = this.tex, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), N = this.night, U = { uN: N, tS: { value: T.get('stucco', true, 1) }, tN: { value: T.get('noise', false, 1) }, mS: { value: new THREE.Vector3(...T.info.stucco) } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vI,vP;varying vec2 vQ;').replace('#include <begin_vertex>', `#include <begin_vertex>
vQ=uv;
#ifdef USE_INSTANCING
vI=instanceMatrix[3].xyz;vP=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
#else
vI=vec3(7.);vP=(modelMatrix*vec4(position,1.)).xyz;
#endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vI,vP;varying vec2 vQ;uniform float uN;uniform sampler2D tS,tN;uniform vec3 mS;float gK,gC,gH;
float h1(vec3 p){return fract(sin(dot(p,vec3(12.71,78.23,37.72)))*43758.5453);}`).replace('#include <color_fragment>', `float kd=vColor.a;gK=0.;gC=0.;gH=0.;diffuseColor.rgb=vColor.rgb;
if(kd<.1){vec3 t=texture2D(tS,vQ/2.2).rgb/mS;float n=texture2D(tN,vec2(vP.x+vP.z,vP.y)/11.).r;diffuseColor.rgb*=mix(vec3(1.),t,.55)*(.86+.26*n);}
else if(kd>.55&&kd<.75){gK=1.;float id=floor(vQ.x),u=fract(vQ.x);gH=h1(floor(vI)+id);float w=.10+.34*fract(gH*7.);gC=step(u,w)+step(1.-w*.8,u);gC=min(gC,1.)*(.72+.28*sin(u*150.));float bl=step(1.-.35*step(.6,fract(gH*13.)),vQ.y);diffuseColor.rgb=mix(vec3(.30,.36,.38),vec3(.62,.57,.49),max(gC*.55,bl*.5));}
else if(kd>.8&&kd<.9){float f=vQ.x/.13,w=fwidth(f);if(vQ.y<.93&&vQ.y>.05){if(w>.45)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.43,.43),.62);else if(fract(f)>.2)discard;}}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gK>.5?.05:(kd>.2&&kd<.95?.42:.9);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gK>.5?.45:0.;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=uN*gK*step(fract(gH*31.),.44)*mix(vec3(1.,.52,.20),vec3(.95,.78,.52),fract(gH*37.))*(.10+.30*fract(gH*91.))*(.65+.7*gC);');
    };
    return m;
  }
  async facades(W, onBytes) {
    await pack('facade', onBytes); const T = W.T, buf = await loadBin('data/facade.bin', onBytes), A = { f: Float32Array, H: Uint16Array, I: Uint32Array, b: Int8Array, B: Uint8Array }, g = k => { const [o, n, t] = T.bin[k]; return new A[t](buf, o, n); }, S = this.scene, mat = this.facade = this.facadeMat();
    const geo = k => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(g(k + 'p'), 3)); G.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(g(k + 'n'), 4), 3, 0, true)); G.setAttribute('color', new THREE.BufferAttribute(g(k + 'c'), 4, true)); G.setAttribute('uv', new THREE.BufferAttribute(g(k + 'u'), 2)); G.setIndex(new THREE.BufferAttribute(g(k + 'i'), 1)); return G; };
    this.mod = {}; this.tw = [];
    for (const t of T.towers) {
      const me = new THREE.Mesh(geo('T' + t.n), mat); me.position.set(t.at[0], 0, t.at[1]); me.castShadow = me.receiveShadow = true; S.add(me); this.tw.push({ n: t.n, x: (t.box[0] + t.box[2]) / 2, z: (t.box[1] + t.box[3]) / 2, entry: t.entry });
      for (let f = 0; f < T.nf; f++) t.units.forEach((u, i) => { const q = W.unit(t, f, i), id = q.kind === 'void' ? u[0] : q.id, x = q.kind === 'void' ? u[1] : q.x, z = q.kind === 'void' ? u[2] : q.y, b = T.bbox[id.replace(/^(RF|L)_/, '')]; (this.mod[id] ??= { l: [] }).l.push([t.at[0] + x, elev(f), t.at[1] + z, t.n, f, i, t.at[0] + x + (b[0] + b[2]) / 2, t.at[1] + z + (b[1] + b[3]) / 2]); });
    }
    for (const [id, m] of Object.entries(this.mod)) for (const L of ['n', 'f']) { const im = new THREE.InstancedMesh(geo(`${id}|${L}`), mat, m.l.length); im.frustumCulled = false; im.castShadow = L === 'f' || !this.q.low; im.receiveShadow = true; im.count = 0; m[L] = im; S.add(im); }
    this.club = {}; for (const c of T.clubs) for (const f of c.floors) { const o = this.club[f.id] = { c, x: 0, z: 0 }; for (const L of ['n', 'f']) { const me = new THREE.Mesh(geo(`${f.id}|${L}`), mat); me.position.set(c.at[0], 0, c.at[1]); me.rotation.y = -c.rot * Math.PI / 180; me.castShadow = me.receiveShadow = true; S.add(me); o[L] = me; } const h = c.hull; o.x = h.reduce((a, p) => a + p[0], 0) / h.length; o.z = h.reduce((a, p) => a + p[1], 0) / h.length; }
    this.own = null; this.refill(0, 0, 0, true);
  }
  // own = { n, f, i } or { club } : the piece the visitor is standing in is drawn by the interior instead
  hide(own) { const k = JSON.stringify(own); if (k === this.ownK) return; this.ownK = k; this.own = own; this.stale = true; this.dirty = true; }
  refill(x, y, z, force) {
    const c = this.rc; if (!force && !this.stale && c && Math.hypot(c[0] - x, c[1] - y, c[2] - z) < 5) return; this.rc = [x, y, z]; this.stale = false; const R = this.q.near ** 2, o = this.own, M = new THREE.Matrix4();
    for (const m of Object.values(this.mod)) { let a = 0, b = 0; for (const p of m.l) { if (o && o.n === p[3] && o.f === p[4] && o.i === p[5]) continue; M.makeTranslation(p[0], p[1], p[2]); (p[6] - x) ** 2 + (p[1] - y) ** 2 + (p[7] - z) ** 2 < R ? m.n.setMatrixAt(a++, M) : m.f.setMatrixAt(b++, M); } m.n.count = a; m.f.count = b; m.n.visible = a > 0; m.f.visible = b > 0; m.n.instanceMatrix.needsUpdate = m.f.instanceMatrix.needsUpdate = true; }
    for (const [id, q] of Object.entries(this.club)) { const n = Math.hypot(q.x - x, q.z - z) < this.q.near + 45, h = o?.club === id; q.n.visible = n && !h; q.f.visible = !n && !h; }
  }
  villas() { // illustrative designs on the traced plots: three storeys, recessed windows, balconies, pergola, compound wall and gate
    const b = new Boxes(true), R = RND(11), W = [.86, .84, .78], wood = [.33, .17, .085], stone = [.40, .35, .30], grey = [.27, .26, .25], fr = [.05, .05, .05]; let id = 0; const K = (k, f) => { b.k = k; f(); b.k = 0; };
    for (const [k, x, z, w0, d0] of this.D.villas) {
      const w = w0 * .5, d = d0 * .5, s = R() < .5 ? -1 : 1, t = k === 'y' ? [.88, .81, .68] : k === 'b' ? [.80, .79, .76] : [.85, .74, .63], X = (a, c) => s > 0 ? [x + a, x + c] : [x - c, x - a];
      const bx = (a0, y0, z0, a1, y1, z1, c, o) => { const q = X(a0, a1); b.box(q[0], y0, z + z0, q[1], y1, z + z1, c, o); };
      // window on a z face (sd = side) or on an x face: frame standing 6 cm proud, glass set back, sill, mullions
      const wz = (a0, y0, a1, y1, zz, sd, n = 2, hood) => { const q = X(a0, a1), Z = z + zz, e = (u, v) => [Math.min(u, v), Math.max(u, v)], [f0, f1] = e(Z, Z + sd * .07), g = Z + sd * .03; K(85, () => { b.box(q[0] - .06, y0 - .06, f0, q[1] + .06, y0, f1, fr); b.box(q[0] - .06, y1, f0, q[1] + .06, y1 + .06, f1, fr, { bottom: 1 }); for (let i = 0; i <= n; i++) { const m = q[0] + (q[1] - q[0]) * i / n; b.box(m - .035, y0, f0, m + .035, y1, f1, fr); } }); K(170, () => { id++; const u = [id, 0, id + .999, 0, id + .999, 1, id, 1]; sd > 0 ? b.quad([q[0], y0, g], [q[1], y0, g], [q[1], y1, g], [q[0], y1, g], [0, 0, 1], u, [1, 1, 1]) : b.quad([q[1], y0, g], [q[0], y0, g], [q[0], y1, g], [q[1], y1, g], [0, 0, -1], u, [1, 1, 1]); }); if (hood) { const h = e(Z, Z + sd * .55); b.box(q[0] - .25, y1 + .12, h[0], q[1] + .25, y1 + .24, h[1], W, { bottom: 1 }); } };
      const wx = (a, sd0, y0, z0, z1, y1, n = 2) => { const sd = sd0 * s, G = x + a * s, Z0 = z + z0, Z1 = z + z1, f0 = Math.min(G, G + sd * .07), f1 = Math.max(G, G + sd * .07), g = G + sd * .03; K(85, () => { b.box(f0, y0 - .06, Z0 - .06, f1, y0, Z1 + .06, fr); b.box(f0, y1, Z0 - .06, f1, y1 + .06, Z1 + .06, fr, { bottom: 1 }); for (let i = 0; i <= n; i++) { const m = Z0 + (Z1 - Z0) * i / n; b.box(f0, y0, m - .035, f1, y1, m + .035, fr); } }); K(170, () => { id++; const u = [id, 0, id + .999, 0, id + .999, 1, id, 1]; sd > 0 ? b.quad([g, y0, Z1], [g, y0, Z0], [g, y1, Z0], [g, y1, Z1], [1, 0, 0], u, [1, 1, 1]) : b.quad([g, y0, Z0], [g, y0, Z1], [g, y1, Z1], [g, y1, Z0], [-1, 0, 0], u, [1, 1, 1]); }); };
      const rail = (a0, y, z0, a1, z1) => { const q = X(a0, a1), Z0 = z + z0, Z1 = z + z1; K(170, () => { id++; const u = [id + .5, .1, id + .5, .1, id + .5, .3, id + .5, .3]; for (const [A, B, n] of [[[q[0], Z1], [q[1], Z1], [0, 0, 1]], [[q[1], Z0], [q[0], Z0], [0, 0, -1]]]) if (Math.abs(q[1] - q[0]) > .2) b.quad([A[0], y, A[1]], [B[0], y, B[1]], [B[0], y + .95, B[1]], [A[0], y + .95, A[1]], n, u, [1, 1, 1]); }); K(85, () => { b.box(q[0] - .02, y + .95, Z0 - .02, q[1] + .02, y + 1.0, Z1 + .02, fr, { bottom: 1 }); }); };
      bx(-w - .12, 0, -d - .12, w + .12, .45, d + .12, stone); bx(-w, .45, -d, w, 3.4, d, t); bx(-w - .5, 3.4, -d - .4, w + .3, 3.66, d + .4, W, { bottom: 1 }); bx(-w + .2, 3.66, -d, w - .3, 6.8, d, t); bx(-w - .3, 6.8, -d - .5, w, 7.06, d + .5, W, { bottom: 1 }); bx(-w * .3, 7.06, -d * .8, w - .4, 9.7, d * .8, t); bx(-w * .3 - .5, 9.7, -d * .8 - .5, w, 9.92, d * .8 + .5, grey, { bottom: 1 });
      bx(-w - .07, .45, -d * .24, -w + .1, 9.2, d * .15, stone); K(0, () => { for (let y = 3.72; y < 6.7; y += .16) for (const sd of [-1, 1]) bx(w * .45, y, sd * d - .05, w * .72, y + .11, sd * d + .05, wood); });
      for (const sd of [-1, 1]) { const D = sd * d; wz(-w * .8, .55, -w * .12, 2.85, D, sd, 3, 1); wz(w * .1, 1.2, w * .7, 2.75, D, sd, 2, 1); wz(-w * .75, 3.8, w * .3, 6.25, D, sd, 4); wz(0, 7.2, w * .6, 9.2, D * .8, sd, 2); const e = [D, D + sd * .38].sort((a, c) => a - c); rail(-w * .85, 3.66, e[0], w * .4, e[1]); }
      wx(-w + .2, -1, 4.3, d * .3, d * .85, 6.3); wx(-w, -1, 1.1, -d * .85, -d * .35, 2.7); wx(w, 1, 1.2, d * .1, d * .7, 2.7); wx(w - .3, 1, 4.3, -d * .6, -d * .1, 6.2); bx(-w - .1, .45, d * .35, -w, 2.75, d * .6, wood); for (let i = 0; i < 3; i++) bx(-w - .5 - i * .3, 0, d * .25, -w - .12, .45 - i * .15, d * .7, [.62, .60, .56]);
      bx(-w * .3 - 2.2, 9.3, -d * .7, -w * .3, 9.42, -d * .7 + .12, wood, { bottom: 1 }); bx(-w * .3 - 2.2, 9.3, d * .7 - .12, -w * .3, 9.42, d * .7, wood, { bottom: 1 }); for (let i = 0; i < 8; i++) { const a = -w * .3 - 2.1 + i * .28; bx(a, 9.42, -d * .75, a + .07, 9.56, d * .75, wood, { bottom: 1 }); } for (const zz of [-d * .7, d * .7 - .12]) bx(-w * .3 - 2.15, 7.06, zz, -w * .3 - 2.03, 9.3, zz + .12, wood);
      const c = 1.6; for (const q of [[-w - c, -d - c, w + c, -d - c + .15], [-w - c, d + c - .15, w + c, d + c], [w + c - .15, -d - c, w + c, d + c]]) { bx(q[0], 0, q[1], q[2], 1.15, q[3], [.72, .66, .57]); bx(q[0] - .04, 1.15, q[1] - .04, q[2] + .04, 1.22, q[3] + .04, grey, { bottom: 1 }); }
    }
    const me = new THREE.Mesh(b.geo(), this.facade); me.castShadow = me.receiveShadow = true; this.scene.add(me);
    const c = new Boxes(true), R2 = RND(3); for (const [x, z, w, d, h] of this.D.ctx) { const g0 = .5 + R2() * .3; c.box(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, [g0 * 1.05, g0, g0 * .92]); c.k = 170; let q = 9000 + Math.floor(R2() * 900); for (let f = 0; f * 3.2 + 3 < h; f++) for (const [L, sx] of [[w, 1], [d, 0]]) { const n = Math.floor(L / 4.2); for (let i = 0; i < n; i++) { const o = -L / 2 + (i + .5) * L / n, y0 = f * 3.2 + 1, y1 = y0 + 1.4; for (const sd of [-1, 1]) { q++; const u = [q, 0, q + .999, 0, q + .999, 1, q, 1], a = .9 * sd; if (sx) { const Z = z + sd * (d / 2 + .03); c.quad([x + o - a, y0, Z], [x + o + a, y0, Z], [x + o + a, y1, Z], [x + o - a, y1, Z], [0, 0, sd], u, [1, 1, 1]); } else { const X = x + sd * (w / 2 + .03); c.quad([X, y0, z + o + a], [X, y0, z + o - a], [X, y1, z + o - a], [X, y1, z + o + a], [sd, 0, 0], u, [1, 1, 1]); } } } } c.k = 0; } const cm = new THREE.Mesh(c.geo(), this.facade); cm.castShadow = cm.receiveShadow = true; this.scene.add(cm);
  }
  clubs() {
    const D = this.D, S = this.scene, roof = this.tex.std('roof', 2.4, .85), wall = new THREE.MeshStandardMaterial({ color: 0xd9c7a8, roughness: .9 }), glass = this.glassM; roof.color.setRGB(.72, .62, .56);
    for (const c of D.clubs) {
      const P = c.p, cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length, off = k => P.map(p => { const l = Math.hypot(p[0] - cx, p[1] - cz); return [cx + (p[0] - cx) * (l + k) / l, cz + (p[1] - cz) * (l + k) / l]; });
      const ext = (pts, h, y, m) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1]))), g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; S.add(me); };
      const he = c.h * .62; ext(off(-1.8), he, 0, glass); ext(off(-.2), .5, 0, wall); ext(off(-.4), .45, he * .5 - .2, wall); ext(off(.4), .5, he, wall);
      // columns, then a hipped tile roof
      const col = new Boxes(); for (let i = 0; i < P.length; i++) { const a = off(-.7)[i], b = off(-.7)[(i + 1) % P.length], L = Math.hypot(a[0] - b[0], a[1] - b[1]), n = Math.max(2, Math.round(L / 4.5)); for (let k = 0; k < n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; col.box(x - .3, 0, z - .3, x + .3, he, z + .3, [.80, .72, .58]); } } const cm = new THREE.Mesh(col.geo(), this.plain); cm.castShadow = cm.receiveShadow = true; S.add(cm);
      const o = off(1.6), I = P.map(p => [cx + (p[0] - cx) * .42, cz + (p[1] - cz) * .42]), v = [], uv = [], y0 = he + .5, y1 = c.h + .5; for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length, a = o[i], b = o[j], d = I[j], e = I[i], L = Math.hypot(a[0] - b[0], a[1] - b[1]), Sl = Math.hypot(a[0] - e[0], a[1] - e[1], y1 - y0) * .8; const q = [[a, y0, 0, 0], [b, y0, L, 0], [d, y1, L * .7, Sl], [a, y0, 0, 0], [d, y1, L * .7, Sl], [e, y1, L * .3, Sl]]; for (const [p, y, u, w] of q) { v.push(p[0], y, p[1]); uv.push(u, w); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); const rm = roof.clone(); rm.side = THREE.DoubleSide; const me = new THREE.Mesh(g, rm); me.castShadow = true; S.add(me); ext(I, .3, y1 - .1, wall);
    }
    for (const p of D.play) { const me = new THREE.Mesh(flat(p.p, .06), new THREE.MeshStandardMaterial({ color: p.c, roughness: .85 })); me.receiveShadow = true; S.add(me); }
    const mk = (k) => { const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d'); x.fillStyle = k === 'tennis' ? '#2f6b4c' : '#c98a93'; x.fillRect(0, 0, 256, 512); x.fillStyle = k === 'tennis' ? '#34689a' : '#3f7fb0'; x.fillRect(38, 60, 180, 392); x.strokeStyle = '#f4f2ea'; x.lineWidth = 4; x.strokeRect(38, 60, 180, 392); x.strokeRect(62, 60, 132, 392); x.beginPath(); x.moveTo(38, 256); x.lineTo(218, 256); if (k === 'tennis') { x.moveTo(62, 150); x.lineTo(194, 150); x.moveTo(62, 362); x.lineTo(194, 362); x.moveTo(128, 150); x.lineTo(128, 362); } else { x.moveTo(164, 256); x.arc(128, 256, 36, 0, 7); } x.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: .8 }); }; const cm = { tennis: mk('tennis'), basket: mk('basket') };
    for (const c of D.courts) { const [x0, z0, x1, z1] = c.r, w = x1 - x0, d = z1 - z0, g = new THREE.PlaneGeometry(Math.min(w, d), Math.max(w, d)).rotateX(-Math.PI / 2); if (w > d) g.rotateY(Math.PI / 2); const me = new THREE.Mesh(g, cm[c.k]); me.position.set((x0 + x1) / 2, .06, (z0 + z1) / 2); me.receiveShadow = true; S.add(me); }
  }
  water() {
    const D = this.D, S = this.scene, n = this.waterN = this.tex.get('water_n', false, 1), t = this.time;
    const mk = (col, sc, ns, r) => { const m = new THREE.MeshStandardMaterial({ color: col, roughness: r, normalMap: n, normalScale: new THREE.Vector2(ns, ns), envMapIntensity: 1.1 }); m.onBeforeCompile = s => { s.uniforms.t = t; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float t;').replace('#include <normal_fragment_maps>', `vec2 wu=vNormalMapUv*${sc.toFixed(3)};vec3 mapN=texture2D(normalMap,wu+t*vec2(.013,.009)).xyz+texture2D(normalMap,wu*1.7-t*vec2(.011,.017)).xyz-1.;mapN.xy*=normalScale;normal=normalize(tbn*vec3(mapN.xy,1.));`); }; return m; };
    const lake = new THREE.Mesh(flat(D.lake, .04), this.lakeM = mk(0x23424a, .035, .10, .07)); lake.receiveShadow = true; S.add(lake); const pm = this.poolM = mk(0x0e86b4, .16, .07, .12); for (const p of D.pools) { const me = new THREE.Mesh(flat(p.p, .09), pm); me.receiveShadow = true; S.add(me); }
    const b = new Boxes(); for (const pl of [D.lake.slice(0, 7), D.lake.slice(-4)]) for (let i = 0; i + 1 < pl.length; i++) { const [ax, az] = pl[i], [bx, bz] = pl[i + 1], L = Math.hypot(ax - bx, az - bz), k = Math.ceil(L / 2), rl = [.10, .11, .11]; b.seg(ax, az, bx, bz, 1.1, 0, .42, [.50, .42, .34]); for (const y of [.75, 1.0, 1.3]) b.seg(ax, az, bx, bz, .05, y, y + .045, rl); for (let j = 0; j < k; j++) { const x = ax + (bx - ax) * j / k, z = az + (bz - az) * j / k; b.box(x - .035, .4, z - .035, x + .035, 1.34, z + .035, rl); } }
    const e = new THREE.Mesh(b.geo(), this.plain); e.castShadow = true; S.add(e);
  }
  lamps() {
    const L = this.D.lamps, S = this.scene, g = new THREE.CylinderGeometry(.05, .08, 5, 6).translate(0, 2.5, 0), h = new THREE.SphereGeometry(.2, 10, 8).translate(0, 5.05, 0), p = new THREE.CircleGeometry(13, 24).rotateX(-Math.PI / 2).translate(0, .12, 0), c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(.35, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    this.lampH = new THREE.MeshBasicMaterial({ color: 0xffffff }); this.pool = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xffa050, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .3 });
    const M = new THREE.Matrix4(); this.pools = null; for (const [G, m] of [[g, new THREE.MeshStandardMaterial({ color: 0x2a2c2c, roughness: .5 })], [h, this.lampH], [p, this.pool]]) { const im = new THREE.InstancedMesh(G, m, L.length); L.forEach((l, i) => im.setMatrixAt(i, M.makeTranslation(l[0], 0, l[1]))); im.computeBoundingSphere(); S.add(im); if (G === p) { this.pools = im; im.renderOrder = 2; } else im.castShadow = G === g; }
  }
  gate() { // illustrative entry pylons and canopy; deliberately unbranded
    const b = new Boxes(true), s = 1.889, W = (x, y) => [(x - 1000) / s, (y - 700) / s], st = [.55, .42, .30], cr = [.80, .72, .60], te = [.50, .22, .12]; for (const [x, y] of [[1545, 752], [1545, 787]]) { const [a, c] = W(x, y); b.box(a - 2.2, 0, c - 1.4, a + 2.2, 9, c + 1.4, st); b.box(a - 2.6, 9, c - 1.8, a + 2.6, 9.6, c + 1.8, te, { bottom: 1 }); } const [a, c] = W(1545, 752), [, e] = W(1545, 787); b.box(a - 1.4, 7, c, a + 1.4, 7.7, e, cr, { bottom: 1 }); const mid = (c + e) / 2; b.box(a - 1.2, 0, mid - 1.1, a + 3, 2.9, mid + 1.1, cr); const m = new THREE.Mesh(b.geo(), this.facade); m.castShadow = m.receiveShadow = true; this.scene.add(m);
  }
  lights() { const s = this.sun = new THREE.DirectionalLight(0xffffff, 3), q = this.q.shadow; s.castShadow = true; s.shadow.mapSize.set(q, q); s.shadow.bias = -.0004; s.shadow.normalBias = .5; s.shadow.autoUpdate = false; this.scene.add(s, s.target); this.hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1); this.scene.add(this.hemi); this.scene.fog = new THREE.FogExp2(0xcfd8dc, .0006); }
  cut(n) { const q = this.q; this.nature.cut(n); if (n > 1) { q.near = Math.min(q.near, 30); q.bill = Math.min(q.bill, 260); q.span = Math.min(q.span, 160); } this.dirty = true; }
  focus(x, z, span) { const s = this.sun, k = span / 8; const X = Math.round(x / k) * k, Z = Math.round(z / k) * k; if (this.fx === X && this.fz === Z && this.fs === span && !this.dirty) return; this.fx = X; this.fz = Z; this.fs = span; this.dirty = false; s.target.position.set(X, 0, Z); s.position.copy(this.sunDir).multiplyScalar(900).add(s.target.position); const c = s.shadow.camera; c.left = c.bottom = -span / 2; c.right = c.top = span / 2; c.near = 50; c.far = 1700; c.updateProjectionMatrix(); s.shadow.normalBias = span / 700; s.shadow.needsUpdate = true; }
  setTime(T, renderer) {
    const U = this.skyU, az = T.az * Math.PI / 180, el = T.el * Math.PI / 180; this.sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); U.sun.value.copy(this.sunDir); this.nature.u.uSun.value.copy(this.sunDir); U.top.value.setRGB(...T.top); U.hor.value.setRGB(...T.hor); U.sc.value.setRGB(...T.sunSky); U.cl.value.setRGB(...T.cloud); U.stars.value = T.stars; const P = T.photo && this.skyI[T.photo[0]]; U.pk.value = P ? 1 : 0; if (P) { U.tP.value = this.skyT[T.photo[0]]; const k = P.M * T.photo[1]; U.pt.value.setRGB(k * T.photo[2][0], k * T.photo[2][1], k * T.photo[2][2]); U.pu.value = P.u - T.az / 360 + 1; }
    this.sun.color.setRGB(...T.sunCol); this.sun.intensity = T.sunI; this.hemi.color.setRGB(...T.hemi); this.hemi.groundColor.setRGB(T.hemi[0] * .35, T.hemi[1] * .33, T.hemi[2] * .25); this.hemi.intensity = T.hemiI; this.scene.fog.color.setRGB(...T.hor).multiplyScalar(.92); this.night.value = T.lit; this.poolM.emissive.setRGB(.02, .30, .38); this.poolM.emissiveIntensity = T.lit * .7; this.lampH.color.setRGB(...(T.lit > .05 ? [4, 2.7, 1.5] : [.8, .8, .75])); this.pools.visible = T.lit > .05; this.pool.opacity = .5 * T.lit; this.dirty = true;
    this.pm ??= new THREE.PMREMGenerator(renderer); this.envG.color.setRGB(T.hor[0] * .25, T.hor[1] * .26, T.hor[2] * .18); const old = this.env; const sc = U.sc.value.clone(); U.sc.value.multiplyScalar(.25); this.env = this.pm.fromScene(this.envScene, 0, .01, 100, { size: 128 }); U.sc.value.copy(sc); this.scene.environment = this.env.texture; this.scene.environmentIntensity = T.envI; old?.dispose();
  }
}
