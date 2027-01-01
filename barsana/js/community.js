// The building from outside, its plot, Road No. 12 and the neighbourhood (data/community.json, towers.json, facade.bin from pipeline/bsite.py).
// Openings and balconies come from the floor plans; plot outline, planting, cladding and everything beyond the wall are estimates.
import * as THREE from 'three';
import { land, landChunk } from './land.js';
import { loadBin } from './space.js';
import { flowers } from './flowers.js';
import { pack } from './pak.js';
import { elev } from './world.js';
import { Nature } from './nature.js';
import { SiteLight } from './light.js';
import { street } from './street.js';
import { Culler, tiles } from './cull.js';
const LAMP = 'uniform float uN;uniform sampler2D tLm;uniform vec4 uLm;float lampAt(vec2 p){float v=texture2D(tLm,(p+uLm.xy)/uLm.zw).r;return v*v;}\n'; // the same line stands in nature.js, street.js and community.js, so old and new files work together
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
  constructor(tex, q) { this.tex = tex; this.q = q; this.scene = new THREE.Scene(); this.night = { value: 0 }; { const t = new THREE.DataTexture(new Uint8Array(4), 2, 2, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; this.lampU = { uN: this.night, tLm: { value: t }, uLm: { value: new THREE.Vector4(0, 0, 1, 1) } }; } this.uE = { value: new THREE.Vector3(1e5, 0, 0) }; this.time = { value: 0 }; }
  async load(W, onBytes) {
    const D = this.D = await fetch('data/community.json').then(r => r.json()); await this.loadBlocked(); this.skyI = await fetch('data/sky.json').then(r => r.json()); this.skyT = {}; for (const k of ['day', 'sunset']) { const t = this.skyT[k] = this.tex.raw(`tex/sky_${k}${this.q.low ? '_s' : ''}.webp`); t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    this.plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }); this.glassM = new THREE.MeshStandardMaterial({ color: 0x1b2a2e, roughness: .06, metalness: .2, envMapIntensity: 1.6 });
    const br = () => this.calm?.(1500); this.light = new SiteLight(this); this.sky(); await br(); this.ground(); await this.facades(W, onBytes); await br(); this.villas(); await br(); this.clubs(); await br(); this.water(); await br(); this.lamps(W); this.gate(); await br(); this.pots(W); await br(); this.lights(); this.W = W; await Promise.all(this.tex.wait); this.street = await street(this, onBytes); this.nature = new Nature(this); await this.nature.load(onBytes); await br(); this.light.all(); await br(); this.land = land(this); await br(); this.bloom = flowers(this, this.street.flowers); await br(); this.culling(); return this;
  }
  prepare(cam, R) { if (!this.staleSun) return; this.staleSun = false; const p = cam.position; this.refill(p.x, p.y, p.z, true, true); this.street.view(p); this.bloom.view(p); this.light.still(R, cam); }
  // everything repeated that has no list of its own
  culling() {
    const C = this.cu = new Culler(), low = this.q.low, own = new Set([this.bloom.mesh, ...this.street.sets.flatMap(s => [s.n, s.f]), ...Object.values(this.mod).flatMap(m => [m.n, m.f, m.nr, m.fr]), ...Object.values(this.nature.sp).flatMap(s => s.mesh)]), l = []; this.scene.traverse(o => { if (o.isInstancedMesh && !own.has(o)) l.push(o); });
    for (const o of l) { const g = o.geometry; g.computeBoundingSphere(); const r = g.boundingSphere.radius, land = o === this.land.trees || o === this.land.blocks; C.add(o, land || o.material === this.lampH ? 1e9 : (low ? 70 : 160) * Math.max(r, .6)); }
  }
  view(cam, inside) { const p = cam.position; this.cu.view(cam, this.sun.shadow.needsUpdate); this.fr ??= new THREE.Frustum(); this.vp ??= new THREE.Matrix4(); this.fr.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.refill(p.x, p.y, p.z, false, !this.q.low && this.sun.shadow.needsUpdate); if (inside && this.nature.rc && Math.hypot(this.nature.rc[0] - p.x, this.nature.rc[1] - p.y, this.nature.rc[2] - p.z) < 9) { this.street.view(p, this.cu); return this.nature.view(p, true); } this.nature.view(p); this.street.view(p, this.cu); this.bloom.view(p);
  }
  async loadBlocked() { const im = await new THREE.ImageLoader().loadAsync('data/blocked.png'), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; this.bw = c.width; this.bh = c.height; this.bl = new Uint8Array(c.width * c.height); for (let i = 0; i < this.bl.length; i++) this.bl[i] = d[i * 4] > 127 ? 1 : 0; }
  solid(x, z) { const i = Math.floor((x + this.D.origin[0]) * 2), j = Math.floor((z + this.D.origin[1]) * 2); return i < 0 || j < 0 || i >= this.bw || j >= this.bh || this.bl[j * this.bw + i] === 1; }
  clear(x, z) { const i = Math.floor((x + this.D.origin[0]) * 2), j = Math.floor((z + this.D.origin[1]) * 2); if (i >= 0 && j >= 0 && i < this.bw && j < this.bh) this.bl[j * this.bw + i] = 0; }
  // is this spot in the shadow of a tower
  shade(x, z) { const d = this.sunDir, h = Math.hypot(d.x, d.z) || 1, s = d.y / h; return this.W.T.towers.some(({ box: b }) => { let t0 = 0, t1 = this.D.height / s; for (const [p, v, a, c] of [[x, d.x / h, b[0], b[2]], [z, d.z / h, b[1], b[3]]]) { if (Math.abs(v) < 1e-4) { if (p < a || p > c) return false; continue; } const u = (a - p) / v, w = (c - p) / v; t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w)); } return t0 < t1; }); }
  // the eye opens up in the shade: 0 in full sun, 1 when everything just ahead is shaded
  // the porch lights that matter are those of the nearest entrance
  porch(p) { if (!(this.night.value > 0) || !this.W) return; this.doorsAt ??= [...this.W.T.towers.map(t => [t.entry.p[0], t.entry.p[1], 5.2])]; let b = 1e9; for (const e of this.doorsAt) { const d = Math.hypot(p.x - e[0], p.z - e[1]); if (d < b) { b = d; this.uE.value.set(...e); } } }
  adapt(cam, dt) { if (!this.W) return 0; const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; let n = 0; if (this.night.value > .1) { let b = 1e9; for (const p of this.D.lamps) for (const r of [2, 9]) b = Math.min(b, Math.hypot(cam.position.x - e[8] / l * r - p[0], cam.position.z - e[10] / l * r - p[1])); n = .35 * Math.min(1, Math.max(0, (b - 5) / 11)); } else for (const r of [2, 9, 18, 30]) n += this.shade(cam.position.x - e[8] / l * r, cam.position.z - e[10] / l * r) ? .25 : 0; const far = !this.ad || Math.hypot(cam.position.x - this.ad.x, cam.position.z - this.ad.z) > 20; this.ad = { x: cam.position.x, z: cam.position.z, v: far ? n : this.ad.v + (n - this.ad.v) * (1 - Math.exp(-dt * 1.6)) }; return this.ad.v; }
  block(x, z) { const i = Math.floor((x + this.D.origin[0]) * 2), j = Math.floor((z + this.D.origin[1]) * 2); if (i >= 0 && j >= 0 && i < this.bw && j < this.bh) this.bl[j * this.bw + i] = 1; }
  free(x, z, r = .35) { for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (this.solid(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; } return !this.solid(x, z); }

  sky() {
    const U = this.skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sc: { value: new THREE.Color() }, cl: { value: new THREE.Color() }, stars: { value: 0 }, tP: { value: null }, pk: { value: 0 }, pt: { value: new THREE.Color(1, 1, 1) }, pu: { value: 0 }, tN: { value: this.tex.get('noise', false, 1) }, t: this.time };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.9999999;}',
      fragmentShader: `varying vec3 d;uniform vec3 top,hor,sun,sc,cl;uniform float stars,t,pk,pu;uniform vec3 pt;uniform sampler2D tN,tP;
void main(){vec3 v=normalize(d);float h=max(v.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,1.,h),.42));float s=max(dot(v,sun),0.);if(pk>.5){float e=asin(clamp(v.y,-1.,1.))/1.5707963;vec3 q=texture2D(tP,vec2(fract(atan(v.x,-v.z)/6.2831853+pu),clamp(e,.002,.998))).rgb;q=q*q*pt+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)*.006;c=mix(hor,q,smoothstep(-.02,.17,v.y));c+=sc*(pow(s,40.)*.12+smoothstep(.99965,.9999,s)*30.*step(.3,sun.y));gl_FragColor=vec4(max(c,0.),1.);}else{c+=sc*(pow(s,6.)*.10+pow(s,60.)*.35+smoothstep(.99965,.9999,s)*30.);
if(v.y>.015){vec2 p=v.xz/(v.y+.12);float n=texture2D(tN,p*.09+t*.0006).r*.62+texture2D(tN,p*.31-t*.0009).g*.28+texture2D(tN,p*.9).b*.12;float a=smoothstep(.5,.78,n)*smoothstep(.015,.2,v.y);c=mix(c,cl*(.72+.5*n)+sc*pow(s,8.)*.4,a*.75);
c+=stars*(1.-a)*step(.9975,fract(sin(dot(floor(v.xz/(v.y+.4)*260.),vec2(12.9,78.2)))*43758.5))*.8;}
gl_FragColor=vec4(c,1.);}
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    const s = this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m); s.frustumCulled = false; s.renderOrder = 50; /* last of the solid things, so only the visible part of the sky is worked out */ this.scene.add(s);
    this.envScene = new THREE.Scene(); const s2 = new THREE.Mesh(s.geometry, m); s2.frustumCulled = false; this.envScene.add(s2); const g = new THREE.Mesh(new THREE.CircleGeometry(50, 24).rotateX(-Math.PI / 2).translate(0, -2, 0), this.envG = new THREE.MeshBasicMaterial({ color: 0x555544 })); this.envScene.add(g);
  }
  ground() {
    const T = this.tex, D = this.D, L = landChunk(D), sp = T.raw(this.q.low ? 'tex/splat_s.png' : 'tex/splat.png'); sp.wrapS = sp.wrapT = THREE.ClampToEdgeWrapping; sp.colorSpace = THREE.NoColorSpace; sp.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ roughness: .95 }), I = T.info, inv = n => new THREE.Vector3(...I[n]);
    const U = { ...this.lampU, sp: { value: sp }, tG: { value: T.get('grass', true, 1) }, tA: { value: T.get('tarmac', true, 1) }, tP: { value: T.get('pavers', true, 1) }, tE: { value: T.get('earth', true, 1) }, tN: { value: T.get('noise', false, 1) }, o: { value: new THREE.Vector2(...D.origin) }, sz: { value: new THREE.Vector2(...D.size) }, mP: { value: inv('pavers') }, pz: { value: new THREE.Vector4(-6.6, 31, 5.2, 6.4) } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;'+LAMP+'uniform sampler2D sp,tG,tA,tP,tE,tN;uniform vec2 o,sz;uniform vec3 mP;uniform vec4 pz;float gR;' + L.head).replace('#include <map_fragment>', `
vec2 su=(vG+o)/sz;su.y=1.-su.y;vec3 k=smoothstep(.3,.7,texture2D(sp,su).rgb);k.b=texture2D(sp,su).b;float n1=texture2D(tN,vG/170.).r,n2=texture2D(tN,vG/23.).g;
vec3 g=mix(texture2D(tG,vG/2.3).rgb,texture2D(tG,vG.yx/7.1).rgb,.45)*(.62+.8*mix(n1,n2,.4));g=mix(g,g*vec3(1.35,1.12,.7),smoothstep(.5,.8,n1)*.7);
{float n3=texture2D(tN,vG/6.3).b,n4=texture2D(tN,vG.yx/1.7).r;g*=(.75+.52*n3)*(.7+.62*n4);g*=mix(vec3(.88,1.,.86),vec3(1.12,1.02,.94),n3);} /* clumps and thin spots, so lawns do not look painted from further away */
${L.main}
vec3 e=mix(texture2D(tE,vG/3.).rgb*2.2+vec3(.06,.045,.025),vec3(.24,.20,.13),.35)*(.7+.6*n2);
vec3 a=texture2D(tA,vG/3.).rgb*(1.5+.7*n2);vec3 p=texture2D(tP,vG/1.9).rgb/mP*vec3(.40,.34,.27)*(.85+.3*n1);
{vec2 q=vG-pz.xy,h=pz.zw;if(k.g>.4&&all(lessThan(abs(q),h))){vec2 w=fwidth(vG)+.004,d=abs(fract(q/vec2(7.41,7.41)+.5)-.5)*7.41;float bn=max(smoothstep(.24+w.x,.24,d.x),smoothstep(.24+w.y,.24,d.y));p=mix(p,texture2D(tP,vG/.9).rgb/mP*vec3(.115,.105,.098),bn*.9);}}
vec3 c=mix(g,e,k.b);c=mix(c,lc,lw);if(off>0.)k.r=lr;if(k.r>.2){vec2 hm=hwm(vG);a=mix(a,vec3(.62,.60,.54),hm.x*.8);a=mix(a,g*.8,hm.y);}c=mix(c,p,k.g);c=mix(c,a,k.r);float t=1.-min(1.,k.r+k.g);diffuseColor.rgb=c;gR=mix(.8,.97,t);`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=c*uN*(t*vec3(.034,.048,.038)+lampAt(vG)*vec3(1.,.66,.36));' /* low garden lights: lawns stay green at night */).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;');
    };
    const g = new THREE.PlaneGeometry(7000, 7000, 24, 24).rotateX(-Math.PI / 2), me = this.groundMesh = new THREE.Mesh(g, m); me.receiveShadow = true; this.scene.add(me);
  }
  // ---- towers and clubs: storey modules cut from the home plans (data/facade.bin), instanced on every floor, two levels of detail
  // base = [height in metres, 1 large honed slabs | 2 split-face stone] of the cladding around the foot of a building.  kind 40 = timber boards, 55 = split-face stone
  facadeMat(base = [0, 0]) {
    const T = this.tex, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), N = this.night, U = { ...this.lampU, uE: this.uE, tS: { value: T.get('stucco', true, 1) }, tN: { value: T.get('noise', false, 1) }, mS: { value: new THREE.Vector3(...T.info.stucco) }, tW: { value: T.get('walnut', true, 1) }, mW: { value: new THREE.Vector3(...T.info.walnut) }, uB: { value: new THREE.Vector2(...base) } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vI,vP;varying vec2 vQ,vU;varying float vNy,vDown;').replace('#include <begin_vertex>', `#include <begin_vertex>
vQ=uv;vU=vec2(floor(uv.x),fract(uv.x));vNy=abs(normal.y);vDown=-normal.y;
#ifdef USE_INSTANCING
vI=instanceMatrix[3].xyz+.37;vP=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
#else
vI=vec3(7.5);vP=(modelMatrix*vec4(position,1.)).xyz;
#endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vI,vP;varying vec2 vQ,vU;varying float vNy,vDown;uniform vec3 uE;${LAMP}uniform sampler2D tS,tN,tW;uniform vec3 mS,mW;uniform vec2 uB;float gK,gC,gH,gB,gR,gJ;
float h1(vec3 p){return fract(sin(dot(p,vec3(12.71,78.23,37.72)))*43758.5453);}
float rim(vec2 f,vec2 s,float w){vec2 d=min(f,1.-f)*s;return smoothstep(0.,w,min(d.x,d.y));}
// colour factor and relief (metres) of split-face stone, honed slabs, timber boards
vec4 ledge(vec2 p,float fw){float y=p.y/.095,r=floor(y),l=.22+.38*h1(vec3(r,3.,1.)),x=p.x/l+h1(vec3(r,9.,2.))*9.,k=mix(h1(vec3(r,floor(x),5.)),h1(vec3(r,2.,5.)),smoothstep(.12,.4,fwidth(p.x))),e=rim(vec2(fract(x),fract(y)),vec2(l,.095),.012),n=texture2D(tN,p*1.3).r,v=smoothstep(.03,.09,fw);vec3 c=mix(vec3(.72,.66,.58),vec3(1.22,1.13,1.),k)*mix(vec3(1.),vec3(1.12,.94,.78),step(.78,h1(vec3(floor(x),r,8.))));return vec4(mix(c*(.75+.5*n)*(.35+.65*e),vec3(.86),v),(1.-v)*(e*(.010+.022*k)+n*.008));}
vec4 slab(vec2 p,float fw){float y=p.y/.6,r=floor(y),x=p.x/1.2+.5*mod(r,2.),k=h1(vec3(r,floor(x),5.)),v=smoothstep(.01,.05,fw),e=mix(rim(vec2(fract(x),fract(y)),vec2(1.2,.6),.008),.97,v);vec2 q=p*.45+k*7.;float n=texture2D(tN,q).r*.6+texture2D(tN,q*3.1).g*.4;return vec4(vec3((.86+.16*k)*(.72+.56*n)*(.45+.55*e)),(1.-v)*e*.005);}
vec4 board(vec2 p,float fw){float x=p.x/.14,i=floor(x),k=h1(vec3(i,2.,7.)),v=smoothstep(.03,.09,fw),e=mix(smoothstep(0.,.006+fw,min(fract(x),1.-fract(x))*.14),.93,v);vec3 t=texture2D(tW,vec2(p.y*.42+k*5.,p.x*.8+k*3.)).rgb/mW;return vec4(t*(.78+.4*k)*(.3+.7*e),(1.-v)*e*.006);}`).replace('#include <color_fragment>', `float kd=vColor.a;gK=0.;gC=0.;gH=0.;gJ=1.;diffuseColor.rgb=vColor.rgb;
gB=0.;gR=.9;float fw=length(vec2(dFdx(vQ.y),dFdy(vQ.y))),fu=length(vec2(dFdx(vQ.x),dFdy(vQ.x)));vec4 cl=vec4(0.);bool foot=kd<.1&&vP.y<uB.x&&vNy<.5;
if(foot){cl=uB.y>1.5?ledge(vQ,fw):slab(vQ,max(fw,fu));diffuseColor.rgb=(uB.y>1.5?vec3(.40,.35,.29):vec3(.50,.44,.36))*cl.rgb;gB=cl.a;gR=uB.y>1.5?.85:.5;if(vP.y>uB.x-.12)diffuseColor.rgb*=.8;}
else if(kd>.1&&kd<.14){cl=slab(vQ*vec2(.75,.8),max(fw,fu));float n=texture2D(tN,vec2(vP.x+vP.z,vP.y)/9.).r;diffuseColor.rgb*=cl.rgb*(.92+.22*n)*1.12;gB=cl.a;gR=.72;}
else if(kd>.18&&kd<.2){vec2 q=abs(fract(vQ/.30)-.5);float w=.045+max(fw,fu)*1.6,l=min(min(abs(q.x-q.y)*.7071,abs(length(q)-.36)),.5-max(q.x,q.y));gJ=mix(1.-smoothstep(w,w+.03+max(fw,fu)*2.,l),.62,smoothstep(.022,.06,max(fw,fu)));diffuseColor.rgb*=mix(.17,1.,gJ);gB=gJ*.03*(1.-smoothstep(.02,.08,fw));gR=.7;}
else if(kd>.14&&kd<.18){cl=board(vQ,fu);diffuseColor.rgb*=cl.rgb;gB=cl.a;gR=.55;}
else if(kd>.2&&kd<.24){cl=ledge(vQ,fw);diffuseColor.rgb*=cl.rgb;gB=cl.a;gR=.85;}
else if(kd<.1){vec3 t=texture2D(tS,vQ/2.2).rgb/mS;float n=texture2D(tN,vec2(vP.x+vP.z,vP.y)/11.).r;diffuseColor.rgb*=mix(vec3(1.),t,.55)*(.86+.26*n);}
else if(kd>.55&&kd<.75){gK=1.;float id=floor(vU.x+.5),u=vU.y;gH=h1(floor(vI)+id);float w=.10+.34*fract(gH*7.);gC=step(u,w)+step(1.-w*.8,u);gC=min(gC,1.)*(.72+.28*sin(u*150.)*(1.-smoothstep(.006,.02,fwidth(vU.y))));float bl=step(1.-.35*step(.6,fract(gH*13.)),vQ.y);diffuseColor.rgb=mix(vec3(.30,.36,.38),vec3(.62,.57,.49),max(gC*.55,bl*.5));}
else if(kd>.8&&kd<.9){float f=vQ.x/.13,w=fwidth(f);if(vQ.y<.93&&vQ.y>.05){if(w>.45)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.43,.43),.62);else if(fract(f)>.2)discard;}}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gK>.5?.05:kd>.95?.1:(kd>.25&&kd<.95?.42:gR);').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if(gB>0.){vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),a=cross(sy,normal),b=cross(normal,sx);float d=dot(sx,a);vec3 g=sign(d)*(dFdx(gB)*a+dFdy(gB)*b);normal=normalize(abs(d)*normal-g);}`).replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gK>.5?.45:kd>.95?.35:0.;')
        .replace('#include <emissivemap_fragment>', 'if(uN>0.&&vP.y<9.)totalEmissiveRadiance+=diffuseColor.rgb*uN*lampAt(vP.xz)*vec3(.5,.33,.18)*smoothstep(9.,3.,vP.y);if(kd>.14&&kd<.18&&vDown>.5){vec2 q=fract(vQ/1.5)-.5;totalEmissiveRadiance+=uN*(diffuseColor.rgb*vec3(1.,.72,.45)*.3+vec3(4.,2.6,1.4)*smoothstep(.055,.04,length(q)));}if(uN>0.&&vP.y<3.4&&gK<.5&&vDown<.5){float e=distance(vP.xz,uE.xy);if(kd>.95&&e<uE.z)totalEmissiveRadiance+=uN*vec3(.36,.235,.13)*(.35+.65*smoothstep(0.,2.6,vP.y))*(.8+.2*texture2D(tN,vP.xy*.13+vP.z*.13).r);else totalEmissiveRadiance+=uN*diffuseColor.rgb*vec3(1.,.70,.42)*.62*(1.-smoothstep(1.4,uE.z,e))*(vNy>.5?1.:mix(.5,1.,smoothstep(0.,3.2,vP.y)));}totalEmissiveRadiance+=uN*(1.-gJ)*vec3(1.,.55,.24)*.5;totalEmissiveRadiance+=uN*gK*step(fract(gH*31.),vP.y<4.3&&uB.x>.5?.95:.44)*mix(vec3(1.,.52,.20),vec3(.95,.78,.52),fract(gH*37.))*(.10+.30*fract(gH*91.))*(.65+.7*gC);');
    };
    return m;
  }
  async facades(W, onBytes) {
    await pack('facade', onBytes); const T = W.T, buf = await loadBin('data/facade.bin', onBytes), A = { f: Float32Array, H: Uint16Array, I: Uint32Array, b: Int8Array, B: Uint8Array }, g = k => { const [o, n, t] = T.bin[k]; return new A[t](buf, o, n); }, S = this.scene, mat = this.facade = this.facadeMat([0, 0]), matC = this.facadeMat([1.25, 2]); this.facadeV = this.facadeMat();
    const geo = k => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(g(k + 'p'), 3)); G.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(g(k + 'n'), 4), 3, 0, true)); G.setAttribute('color', new THREE.BufferAttribute(g(k + 'c'), 4, true)); G.setAttribute('uv', new THREE.BufferAttribute(g(k + 'u'), 2)); G.setIndex(new THREE.BufferAttribute(g(k + 'i'), 1)); return G; };
    this.mod = {}; this.tw = []; const rail = this.railM = new THREE.MeshStandardMaterial({ color: 0x8fa8a4, roughness: .05, metalness: .25, transparent: true, opacity: .30, envMapIntensity: 1.7, depthWrite: false, side: THREE.DoubleSide });
    for (const t of T.towers) {
      const me = new THREE.Mesh(geo('T' + t.n), mat); me.position.set(t.at[0], 0, t.at[1]); me.castShadow = me.receiveShadow = true; S.add(me); this.tw.push({ n: t.n, x: (t.box[0] + t.box[2]) / 2, z: (t.box[1] + t.box[3]) / 2, entry: t.entry });
      for (let f = 0; f < T.nf; f++) t.units.forEach((u, i) => { const q = i === t.units.length - 1 ? { id: f ? 'C1' : 'C0', x: 0, y: 0 } : W.unit(t, f, i); if (q.kind === 'void') return; const b = T.bbox[q.id] || T.bbox[u[0]]; (this.mod[q.id] ??= { l: [] }).l.push([t.at[0] + q.x, elev(f), t.at[1] + q.y, t.n, f, i, t.at[0] + q.x + (b[0] + b[2]) / 2, t.at[1] + q.y + (b[1] + b[3]) / 2]); });
      (this.mod.TR ??= { l: [] }).l.push([t.at[0], elev(T.nf), t.at[1], t.n, T.nf, t.units.length - 1, (t.box[0] + t.box[2]) / 2, (t.box[1] + t.box[3]) / 2]);
    }
    for (const [id, m] of Object.entries(this.mod)) for (const L of ['n', 'f']) { const im = new THREE.InstancedMesh(geo(`${id}|${L}`), mat, m.l.length); im.frustumCulled = false; im.castShadow = !this.q.low; im.receiveShadow = true; im.count = 0; const a = im.instanceMatrix.array; for (let i = 0; i < a.length; i += 16) a[i] = a[i + 5] = a[i + 10] = a[i + 15] = 1; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m[L] = im; S.add(im);
      if (T.bin[`${id}|${L}~p`]) { const r = new THREE.InstancedMesh(geo(`${id}|${L}~`), rail, m.l.length); r.instanceMatrix = im.instanceMatrix; r.frustumCulled = false; r.count = 0; r.renderOrder = 60; m[L + 'r'] = r; S.add(r); } }
    this.club = {};
    for (const t of this.tw) { const b = T.towers[t.n - 1].box, m = this.mod, B = t.B = new THREE.Box3(); for (const o of Object.values(m)) for (const p of o.l) if (p[3] === t.n) B.expandByPoint(new THREE.Vector3(p[6], p[1], p[7])); B.min.x -= 14; B.max.x += 14; B.min.z -= 14; B.max.z += 14; B.min.y = -1; B.max.y += 8; }
    if (this.q.low) { // phones: plain blocks inside the walls throw the tower shadows, instead of every balcony
      const b = new Boxes(); for (const t of this.D.towers) for (const u of [...t.units, ...t.core]) if (u[2] - u[0] > 2.4 && u[3] - u[1] > 2.4) b.box(u[0] + .7, 0, u[1] + .7, u[2] - .7, this.D.height - 3.2, u[3] - .7); const me = new THREE.Mesh(b.geo(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); me.castShadow = true; me.frustumCulled = false; this.scene.add(me);
    }
    this.own = null; this.refill(0, 0, 0, true);
  }
  // own = { n, f, i } or { club } : the piece the visitor is standing in is drawn by the interior instead
  hide(own) { const k = JSON.stringify(own); if (k === this.ownK) return; this.ownK = k; this.own = own; this.stale = true; if (!this.q.low) this.dirty = true; }
  // only towers in view are drawn.  all = every tower, for the frames in which shadows are redrawn
  refill(x, y, z, force, all) {
    let see = 0; for (const t of this.tw) if (all || !this.fr || this.fr.intersectsBox(t.B)) see |= 1 << t.n;
    const c = this.rc, moved = !c || Math.hypot(c[0] - x, c[1] - y, c[2] - z) >= 5; if (!force && !this.stale && !moved && this.see === see) return; if (moved || force) this.rc = [x, y, z]; else [x, y, z] = c; this.see = see; this.stale = false; const R = this.q.near ** 2, o = this.own;
    for (const m of Object.values(this.mod)) { let a = 0, b = 0; const A = m.n.instanceMatrix, F = m.f.instanceMatrix; for (const p of m.l) { if (!(see >> p[3] & 1) || o && o.n === p[3] && o.f === p[4] && (o.i === p[5] || o.j === p[5])) continue; const n = (p[6] - x) ** 2 + (p[1] - y) ** 2 + (p[7] - z) ** 2 < R, t = n ? A.array : F.array, k = (n ? a++ : b++) * 16 + 12; t[k] = p[0]; t[k + 1] = p[1]; t[k + 2] = p[2]; }
      m.n.count = a; m.f.count = b; m.n.visible = a > 0; m.f.visible = b > 0; for (const [r, c] of [[m.nr, a], [m.fr, b]]) if (r) { r.count = c; r.visible = c > 0; } for (const [v, n] of [[A, a], [F, b]]) if (n) { v.clearUpdateRanges(); v.addUpdateRange(0, n * 16); v.needsUpdate = true; } }
    for (const [id, q] of Object.entries(this.club)) { const n = Math.hypot(q.x - x, q.z - z) < this.q.near + 45, h = o?.club === id; q.n.visible = n && !h; q.f.visible = !n && !h; }
  }
  villas() { // the neighbourhood: plain city buildings on estimated plots, nothing here is surveyed
    const c = new Boxes(true), R = RND(3); let q = 9000; const COLS = [[.78, .74, .66], [.70, .66, .60], [.82, .78, .72], [.62, .50, .42], [.55, .57, .58], [.80, .70, .56], [.72, .62, .55]];
    for (const [x, z, w, d, h] of this.D.ctx) {
      const g = COLS[Math.floor(R() * 7)], k = .85 + .25 * R(), col = g.map(v => v * k * .42), tr = [.38 * k, .355 * k, .32 * k], x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, nf = Math.max(1, Math.round(h / 3.2)), bal = R() < .6, wide = R() < .35;
      c.box(x0, 0, z0, x1, h, z1, col); for (let f = 1; f <= nf; f++) { const y = f * h / nf - .3; c.box(x0 - .14, y, z0 - .14, x1 + .14, y + .28, z1 + .14, tr, { bottom: 1 }); } c.box(x0, h, z0, x1, h + .9, z0 + .18, tr); c.box(x0, h, z1 - .18, x1, h + .9, z1, tr); c.box(x0, h, z0 + .18, x0 + .18, h + .9, z1 - .18, tr); c.box(x1 - .18, h, z0 + .18, x1, h + .9, z1 - .18, tr);
      { const a = x0 + w * (.15 + .4 * R()), b = z0 + d * (.15 + .4 * R()); c.box(a, h, b, a + 3.4, h + 2.7, b + 4.4, col); c.box(a - .2, h + 2.7, b - .2, a + 3.6, h + 2.9, b + 4.6, tr, { bottom: 1 }); for (let i = 0; i < 2; i++) c.box(a + 4.2 + i * 1.7, h + .4, b + .4, a + 5.5 + i * 1.7, h + 1.8, b + 1.7, i ? [.05, .05, .055] : [.12, .13, .14]); }
      const sh = h / nf; for (let f = 0; f < nf; f++) for (const [L, sx] of [[w, 1], [d, 0]]) { const n = Math.max(1, Math.floor(L / (wide ? 5.2 : 3.9))); for (let i = 0; i < n; i++) { const o = -L / 2 + (i + .5) * L / n, y0 = f * sh + (wide ? .5 : .95), y1 = f * sh + sh - .65, a = wide ? 1.9 : 1.0; for (const sd of [-1, 1]) {
        q++; const u = [q, 0, q + .999, 0, q + .999, 1, q, 1], G = (sx ? (sd > 0 ? z1 : z0) : (sd > 0 ? x1 : x0)) + sd * .03; c.k = 170; if (sx) c.quad(...(sd > 0 ? [[x + o - a, y0, G], [x + o + a, y0, G], [x + o + a, y1, G], [x + o - a, y1, G]] : [[x + o + a, y0, G], [x + o - a, y0, G], [x + o - a, y1, G], [x + o + a, y1, G]]), [0, 0, sd], u, [1, 1, 1]); else c.quad(...(sd > 0 ? [[G, y0, z + o + a], [G, y0, z + o - a], [G, y1, z + o - a], [G, y1, z + o + a]] : [[G, y0, z + o - a], [G, y0, z + o + a], [G, y1, z + o + a], [G, y1, z + o - a]]), [sd, 0, 0], u, [1, 1, 1]); c.k = 0;
        if (bal && f && (i + f) % 2 === 0) { const b = [G, G + sd * 1.1].sort((m, n) => m - n), y = f * sh; if (sx) { c.box(x + o - a - .3, y - .1, b[0], x + o + a + .3, y + .06, b[1], tr, { bottom: 1 }); c.box(x + o - a - .3, y + .06, sd > 0 ? b[1] - .08 : b[0], x + o + a + .3, y + .95, sd > 0 ? b[1] : b[0] + .08, tr); } else { c.box(b[0], y - .1, z + o - a - .3, b[1], y + .06, z + o + a + .3, tr, { bottom: 1 }); c.box(sd > 0 ? b[1] - .08 : b[0], y + .06, z + o - a - .3, sd > 0 ? b[1] : b[0] + .08, y + .95, z + o + a + .3, tr); } } } } }
      // low front wall
      c.box(x0 - 1.7, 0, z0 - 1.7, x1 + 1.7, 1.4, z0 - 1.55, tr); c.box(x0 - 1.7, 0, z1 + 1.55, x1 + 1.7, 1.4, z1 + 1.7, tr);
    }
    const cm = new THREE.Mesh(c.geo(), this.facadeV); cm.castShadow = cm.receiveShadow = true; this.scene.add(tiles(cm, 80));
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
    const pm = this.poolM = mk(0x0e86b4, .16, .07, .12); for (const p of D.pools) { const me = new THREE.Mesh(flat(p.p, .09), pm); me.receiveShadow = true; S.add(me); }
  }
  lamps(W) { // slim post with a foot, collar and a flat lantern head
    const L = this.D.lamps.filter(l => !this.D.places.some(p => Math.hypot(l[0] - p.at[0], l[1] - p.at[1]) < 7)), S = this.scene, lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 10), g = lathe([[.13, 0], [.13, .06], [.075, .1], [.07, .75], [.05, .8], [.04, 4.5], [.06, 4.52], [.06, 4.6], [.17, 4.64], [.17, 4.67], [.03, 4.67], [.03, 4.98], [.3, 4.98], [.3, 5.02], [.02, 5.1]]), h = lathe([[.13, 4.67], [.15, 4.98]]);
    this.lampH = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const M = new THREE.Matrix4(), E = [...L, ...W.T.towers.map(t => [t.entry.p[0] + t.entry.d[0] * 1.5, t.entry.p[1] + t.entry.d[1] * 1.5]), ...W.T.clubs.flatMap(c => c.entries.map(e => e.p)), ...this.D.gates.map(g => [this.D.plot[0], (g[0] + g[1]) / 2])]; // light also falls at every entrance and under the gate
    for (const [G, m] of [[g, new THREE.MeshStandardMaterial({ color: 0x2a2c2c, roughness: .5 })], [h, this.lampH]]) { const im = new THREE.InstancedMesh(G, m, L.length); L.forEach((l, i) => im.setMatrixAt(i, M.makeTranslation(l[0], 0, l[1]))); im.computeBoundingSphere(); S.add(im); im.castShadow = G === g; }
    { const [w, h] = this.D.size.map(Math.ceil), [ox, oz] = this.D.origin, f = new Float32Array(w * h), b = this.lampU.tLm.value, R = 13; this.lampU.uLm.value.set(ox, oz, w, h); for (const [x, z] of E) { const X = x + ox, Z = z + oz; for (let j = Math.max(1, Math.ceil(Z - R)); j < Math.min(h - 1, Z + R); j++) for (let i = Math.max(1, Math.ceil(X - R)); i < Math.min(w - 1, X + R); i++) { const d2 = (i + .5 - X) ** 2 + (j + .5 - Z) ** 2, e = 1 - d2 / (R * R); if (e > 0) f[j * w + i] += e * (1 + d2 / 20) ** -1.5; } } b.image = { width: w, height: h, data: Uint8Array.from(f, v => Math.round(255 * Math.sqrt(Math.min(1, v)))) }; b.needsUpdate = true; } // how much lamp light falls on each square metre: read by the ground, grass, leaves and walls
    { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [a, v] of [[0, 175], [.07, 148], [.16, 112], [.3, 78], [.5, 42], [.75, 14], [1, 0]]) gr.addColorStop(a, `rgb(${v},${Math.round(v * .86)},${Math.round(v * .66)})`); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(L.flatMap(l => [l[0], 4.83, l[1]]), 3)); this.halo = new THREE.Points(b, new THREE.PointsMaterial({ map: Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace }), size: 3.4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); this.halo.renderOrder = 3; this.halo.visible = false; S.add(this.halo); } // the air around a lit lamp
  }
  pots(W) { // round planters with flowers beside the club and tower doors (illustrative)
    const l = []; const put = (e, rot, f, w) => { const a = rot * Math.PI / 180, dx = e.d[0] * Math.cos(a) - e.d[1] * Math.sin(a), dz = e.d[0] * Math.sin(a) + e.d[1] * Math.cos(a); for (const s of [-1, 1]) l.push([e.p[0] + dx * f - dz * s * w, e.p[1] + dz * f + dx * s * w]); }; for (const t of W.T.towers) put(t.entry, 0, .4, 2.6); for (const c of W.T.clubs) for (const e of c.entries) put(e, c.rot, 1.6, e.w / 2 + 2.1);
    const im = new THREE.InstancedMesh(new THREE.LatheGeometry([[.34, 0], [.36, .03], [.5, .62], [.54, .64], [.54, .7], [.47, .7], [.46, .6], [0, .6]].map(p => new THREE.Vector2(...p)), this.q.low ? 16 : 28), new THREE.MeshStandardMaterial({ color: new THREE.Color(.20, .17, .145), roughness: .75, side: THREE.DoubleSide }), l.length), M = new THREE.Matrix4(); l.forEach(([x, z], i) => { im.setMatrixAt(i, M.makeTranslation(x, 0, z)); this.planters.push([x, z, 1, .62, .5]); for (let k = 0; k < 7; k++) this.flowers.push([x + Math.cos(k * .9) * .32, z + Math.sin(k * .9) * .32, i % 4 < 2 ? 1 : 0, .58]); for (let a = -.5; a <= .51; a += .25) for (let b = -.5; b <= .51; b += .25) this.block(x + a, z + b); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); this.scene.add(im);
  }
  gate() { // compound wall in stone and lattice, entry and exit gates with boom barriers, a guard cabin; the barriers are in the brochure, the design is an estimate and deliberately unbranded
    const b = new Boxes(true), D = this.D, [X0, Z0, X1, Z1] = D.plot, K = (k, f) => { b.k = k; f(); b.k = 0; }, L = [.52, .44, .35], P = [.83, .77, .68], J = [.50, .385, .27], F = [.06, .05, .045], T = [.40, .23, .12], O = { bottom: 1 }, H = 1.9;
    const run = (ax, p, a, c) => { // a stretch of wall: split-stone foot, lattice bays between piers
      const n = Math.max(1, Math.round((c - a) / 3.4)), bx = (u0, y0, v0, u1, y1, v1, col, o) => ax === 'x' ? b.box(u0, y0, p + v0, u1, y1, p + v1, col, o) : b.box(p + v0, y0, u0, p + v1, y1, u1, col, o);
      K(55, () => bx(a, 0, -.14, c, .75, .14, L)); K(48, () => bx(a, .75, -.05, c, H - .1, .05, J)); bx(a, H - .1, -.12, c, H, .12, P, O); for (let i = 0; i <= n; i++) { const u = a + (c - a) * i / n; K(30, () => bx(u - .2, 0, -.2, u + .2, H + .12, .2, L)); bx(u - .24, H + .12, -.24, u + .24, H + .2, .24, P, O); }
      for (let u = a; u <= c; u += .4) ax === 'x' ? this.block(u, p) : this.block(p, u);
    };
    run('x', Z0, X0, X1); run('x', Z1, X0, X1); run('y', X1, Z0, Z1); const [g1, g2] = D.gates, w = D.wicket; run('y', X0, Z0 + .3, g1[0] - .5); run('y', X0, g1[1] + .5, w[0] - .4); run('y', X0, w[1] + .4, g2[0] - .5);
    for (const g of [g1, g2]) { // portal: two stone piers, a thin timber-lined canopy
      for (const z of [g[0] - .45, g[1] + .45]) { K(30, () => b.box(X0 - .7, 0, z - .45, X0 + .7, 4.5, z + .45, L)); K(48, () => { b.box(X0 - .73, .5, z - .27, X0 - .69, 4.1, z + .27, J); b.box(X0 + .69, .5, z - .27, X0 + .73, 4.1, z + .27, J); }); for (let a = -.6; a <= .61; a += .4) for (let c = -.4; c <= .41; c += .4) this.block(X0 + a, z + c); }
      b.box(X0 - 1.5, 4.5, g[0] - 1.1, X0 + 1.5, 4.78, g[1] + 1.1, P); K(40, () => b.box(X0 - 1.42, 4.44, g[0] - 1.02, X0 + 1.42, 4.5, g[1] + 1.02, T, O));
      const z = g[0] + .55, x = X0 + 1.5; K(85, () => b.box(x - .17, 0, z - .17, x + .17, 1.1, z + .17, [.75, .42, .06])); for (let i = 0; i < 10; i++) b.box(x - .04, 1.0 + i * .55, z - .05, x + .04, 1.55 + i * .55, z + .05, i % 2 ? [.85, .84, .80] : [.55, .05, .04], O); this.block(x, z);
    }
    for (const z of w) { K(30, () => b.box(X0 - .3, 0, z - .3, X0 + .3, 2.9, z + .3, L)); this.block(X0, z); } b.box(X0 - .8, 2.9, w[0] - .7, X0 + .8, 3.08, w[1] + .7, P); K(40, () => b.box(X0 - .74, 2.85, w[0] - .64, X0 + .74, 2.9, w[1] + .64, T, O));
    { const x0 = X0 + .35, x1 = x0 + 1.9, z0 = g1[1] + 1.2, z1 = z0 + 2.3; let id = 77000; K(30, () => b.box(x0, 0, z0, x1, 1.05, z1, L)); b.box(x0 + .1, 1.05, z0 + .1, x1 - .1, 2.6, z1 - .1, [.12, .12, .12]); b.box(x0 - .3, 2.6, z0 - .3, x1 + .3, 2.8, z1 + .3, P, O); K(85, () => { for (const x of [x0, x1 - .1]) for (const z of [z0, z1 - .1]) b.box(x, 1.05, z, x + .1, 2.6, z + .1, F); });
      K(170, () => { const u = () => { id++; return [id + .5, .1, id + .5, .1, id + .5, .3, id + .5, .3]; }, c = [1, 1, 1]; b.quad([x0, 1.08, z1 - .05], [x1, 1.08, z1 - .05], [x1, 2.6, z1 - .05], [x0, 2.6, z1 - .05], [0, 0, 1], u(), c); b.quad([x1, 1.08, z0 + .05], [x0, 1.08, z0 + .05], [x0, 2.6, z0 + .05], [x1, 2.6, z0 + .05], [0, 0, -1], u(), c); b.quad([x1 - .05, 1.08, z1], [x1 - .05, 1.08, z0], [x1 - .05, 2.6, z0], [x1 - .05, 2.6, z1], [1, 0, 0], u(), c); b.quad([x0 + .05, 1.08, z0], [x0 + .05, 1.08, z1], [x0 + .05, 2.6, z1], [x0 + .05, 2.6, z0], [-1, 0, 0], u(), c); }); for (let x = x0; x <= x1; x += .4) for (let z = z0; z <= z1; z += .4) this.block(x, z); }
    this.flowers = []; this.planters = []; const g = new THREE.Mesh(b.geo(), this.facadeV); g.castShadow = g.receiveShadow = true; this.scene.add(g);
  }
  lights() { const s = this.sun = new THREE.DirectionalLight(0xffffff, 3), q = this.q.shadow; s.castShadow = true; s.shadow.mapSize.set(q, q); s.shadow.bias = -.0004; s.shadow.normalBias = .5; s.shadow.autoUpdate = false; this.scene.add(s, s.target); this.hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1); this.scene.add(this.hemi); this.scene.fog = new THREE.FogExp2(0xcfd8dc, .0006); }
  cut(n) { const q = this.q; this.nature.cut(n); if (n > 1) { q.near = Math.min(q.near, 30); q.bill = Math.min(q.bill, 260); q.span = Math.min(q.span, 160); } this.dirty = true; }
  focus(x, z, span) { const s = this.sun, k = span / 8; const X = Math.round(x / k) * k, Z = Math.round(z / k) * k; if (this.fx === X && this.fz === Z && this.fs === span && !this.dirty) return; this.fx = X; this.fz = Z; this.fs = span; this.dirty = false; s.target.position.set(X, 0, Z); s.position.copy(this.sunDir).multiplyScalar(900).add(s.target.position); const c = s.shadow.camera; c.left = c.bottom = -span / 2; c.right = c.top = span / 2; c.near = 50; c.far = 1700; c.updateProjectionMatrix(); s.shadow.normalBias = span / 700; s.shadow.needsUpdate = true; }
  setTime(T, renderer) {
    const U = this.skyU, az = T.az * Math.PI / 180, el = T.el * Math.PI / 180; this.sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); U.sun.value.copy(this.sunDir); this.nature.u.uSun.value.copy(this.sunDir); U.top.value.setRGB(...T.top); U.hor.value.setRGB(...T.hor); U.sc.value.setRGB(...T.sunSky); U.cl.value.setRGB(...T.cloud); U.stars.value = T.stars; const P = T.photo && this.skyI[T.photo[0]]; U.pk.value = P ? 1 : 0; if (P) { U.tP.value = this.skyT[T.photo[0]]; const k = P.M * T.photo[1]; U.pt.value.setRGB(k * T.photo[2][0], k * T.photo[2][1], k * T.photo[2][2]); U.pu.value = P.u - T.az / 360 + 1; }
    this.sun.color.setRGB(...T.sunCol); this.sun.intensity = T.sunI; this.hemi.color.setRGB(...T.hemi); this.hemi.groundColor.setRGB(T.hemi[0] * .35, T.hemi[1] * .33, T.hemi[2] * .25); this.hemi.intensity = T.hemiI; this.scene.fog.color.setRGB(...T.hor).multiplyScalar(.92); this.night.value = T.lit; this.poolM.emissive.setRGB(.02, .30, .38); this.poolM.emissiveIntensity = T.lit * .7; this.lampH.color.setRGB(...(T.lit > .05 ? [4, 2.7, 1.5] : [.8, .8, .75])); if (this.cu) this.cu.was = null; this.halo.visible = T.lit > .05; this.halo.material.color.setScalar(T.lit); this.dirty = this.staleSun = true;
    this.pm ??= new THREE.PMREMGenerator(renderer); this.envG.color.setRGB(T.hor[0] * .25, T.hor[1] * .26, T.hor[2] * .18); const old = this.env; const sc = U.sc.value.clone(); U.sc.value.multiplyScalar(.25); this.env = this.pm.fromScene(this.envScene, 0, .01, 100, { size: 128 }); U.sc.value.copy(sc); this.scene.environment = this.env.texture; this.scene.environmentIntensity = T.envI; old?.dispose();
  }
}
