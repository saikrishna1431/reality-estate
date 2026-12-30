// The city around the site, as seen from balconies and the terrace: ground pattern, tree crowns, buildings and low rocky hills.  All of it is illustrative; the brochure shows nothing outside the boundary.
import * as THREE from 'three';
const RND = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// ground shader: fields start where the painted site map ends; the highway runs on along its last direction
export function landChunk(D) {
  const h = D.hwy, seg = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a, [(b[0] - a[0]) / l, (b[1] - a[1]) / l]]; }, [p0, d0] = seg(h[1], h[0]), [p1, d1] = seg(h.at(-2), h.at(-1)), v = a => `vec2(${a.map(n => n.toFixed(4))})`;
  return { head: `
vec2 lh(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
vec4 land(vec2 w,vec3 g,float n1,float n2,out float road){vec2 q=w/vec2(64.,48.)+vec2(n1,n2)*.18,i=floor(q),f=q-i;float a=9.,b=9.;vec2 id=i;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=vec2(float(x),float(y)),r=c+.2+.6*lh(i+c)-f;float d=max(abs(r.x),abs(r.y))*.7+length(r)*.3;if(d<a){b=a;a=d;id=i+c;}else if(d<b)b=d;}
vec2 h=lh(id+7.3);float r=h.y*6.28,s=sin(dot(w,vec2(cos(r),sin(r)))*1.3),k=smoothstep(330.,60.,distance(w,cameraPosition.xz));vec3 c=h.x<.26?g*vec3(.80,.95,.62):h.x<.56?vec3(.27,.245,.205):h.x<.78?vec3(.22,.19,.15):vec3(.18,.175,.165);
c*=(.78+.5*n1)*(1.+.12*s*k);float e=smoothstep(.085,.03,b-a);c=mix(c,vec3(.085,.085,.088)*(.8+.5*n2),e);
vec2 u=w-(w.y<0.?${v(p0)}:${v(p1)}),t=w.y<0.?${v(d0)}:${v(d1)};road=1.-smoothstep(8.9,9.4,abs(u.x*t.y-u.y*t.x));return vec4(c,1.);}
// highway markings: x = white paint, y = planted middle strip
vec2 hwm(vec2 w){float d=1e5,l=0.;${h.slice(1).map((b, i) => { const a = h[i], [, t] = seg(a, b), L = Math.hypot(b[0] - a[0], b[1] - a[1]); return `{vec2 r=w-${v(a)};float s=dot(r,${v(t)});if(s>${i ? '-6.' : '-1e5'}&&s<${i === h.length - 2 ? '1e5' : (L + 6).toFixed(1)}){float e=abs(r.x*${t[1].toFixed(4)}-r.y*${t[0].toFixed(4)});if(e<d){d=e;l=s;}}}`; }).join('')}
float f=fwidth(d),b=clamp(.15/max(f,.001),0.,1.);float m=step(abs(d-8.45),.07+f*.5)+step(abs(d-1.0),.07+f*.5)+step(abs(d-4.75),.07+f*.5)*step(fract(l/6.),.4);return vec2(min(m,1.)*min(1.,b+.25)*step(d,9.),1.-smoothstep(.5,.62,d));}`,
    main: `float off=max(max(-su.x,su.x-1.)*sz.x,max(-su.y,su.y-1.)*sz.y),lw=smoothstep(-34.,-2.,off),lr=0.;vec3 lc=vec3(0.);if(lw>0.){lc=land(vG,g,n1,n2,lr).rgb;if(off>0.)k=vec3(0.);}` };
}
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
export function land(site) {
  const D = site.D, q = site.q, R = RND(41), [ox, oz] = D.origin, [W, H] = D.size, cx = W / 2 - ox, cz = H / 2 - oz, out = (x, z) => Math.max(Math.abs(x - cx) - W / 2, Math.abs(z - cz) - H / 2);
  const h = D.hwy, hw = (x, z) => { const [a, b] = z < 0 ? [h[1], h[0]] : [h.at(-2), h.at(-1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return Math.abs((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / l; };
  // rounded tree crowns in groups and lines
  const g = new THREE.IcosahedronGeometry(1, q.low ? 1 : 2), p = g.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .66 + .42 * noise(x * 2.1 + 9, z * 2.1 + y * 2.7) + .2 * noise(x * 5.3, z * 5.3 + y * 6.1); p.setXYZ(i, x * k, Math.max(-.62, y * k), z * k); const l = .5 + .5 * Math.max(0, y + .35); col.set([l, l, l], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const N = q.low ? 1300 : q.grass > 1e5 ? 5200 : 3200, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const m = new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true, envMapIntensity: .5 }), t = new THREE.InstancedMesh(g, m, N); let n = 0;
  for (let k = 0; k < 90000 && n < N; k++) { const r = 8 + 2300 * R() ** 1.7, a = R() * 6.283, x = cx + Math.cos(a) * (W / 2 + r), z = cz + Math.sin(a) * (H / 2 + r), o = out(x, z); if (o < 6 || hw(x, z) < 11 || noise(x / 95, z / 95) * .6 + noise(x / 31 + 5, z / 31) * .4 < .5) continue; const S = 3 + 3.6 * R() + o * .0012; M.compose(v.set(x, S * .72, z), Q.setFromAxisAngle(Y, R() * 6.28), s.set(S * (1 + .5 * R()), S * (.85 + .4 * R()), S * (1 + .4 * R()))); t.setMatrixAt(n, M); t.setColorAt(n++, c.setRGB(.05 + .06 * R(), .095 + .06 * R(), .022 + .016 * R())); }
  t.count = n; t.frustumCulled = false; t.matrixAutoUpdate = false; site.scene.add(t);
  // far buildings: small towns with a few taller blocks, windows drawn in the shader, some lit at night
  const bg = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), bm = new THREE.MeshStandardMaterial({ roughness: .9, envMapIntensity: .6 }); bm.onBeforeCompile = o => {
    o.uniforms.uN = site.night; o.vertexShader = o.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 lP,lN;varying float lI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));lP=position*sc;lN=normal;lI=fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.73);');
    o.fragmentShader = o.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 lP,lN;varying float lI;uniform float uN;float lw,ll;').replace('#include <map_fragment>', `vec2 u=vec2(abs(lN.x)>.5?lP.z:lP.x,lP.y)/vec2(3.4,3.1),i=floor(u),f=u-i;float aa=clamp(1.6-fwidth(u.y)*1.6,0.,1.);lw=abs(lN.y)>.5?0.:step(.28,f.x)*step(f.x,.74)*step(.3,f.y)*step(f.y,.78);ll=step(.72,fract(sin(dot(i+lI*91.,vec2(12.9,78.2)))*43758.5));diffuseColor.rgb*=mix(.86,mix(1.,.28,lw),aa);`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.68,.36)*uN*mix(.42*step(abs(lN.y),.5)*step(.3,lI),lw*ll*2.6,aa);'); };
  const B = q.low ? 900 : 2200, b = new THREE.InstancedMesh(bg, bm, B), used = new Set(); n = 0;
  for (let k = 0; k < 30000 && n < B; k++) { // a dense low city, a few taller blocks in the distance
    const r = 14 + 1900 * R() ** 1.9, a = R() * 6.283, X = cx + Math.cos(a) * (W / 2 + r) * 1.05, Z = cz + Math.sin(a) * (H / 2 + r) * 1.05, x = Math.round(X / 27) * 27 + 6 * (R() - .5), z = Math.round(Z / 24) * 24 + 5 * (R() - .5), o = out(x, z), key = Math.round(X / 27) * 4096 + Math.round(Z / 24); if (o < 16 || hw(x, z) < 24 || used.has(key)) continue; used.add(key);
    const tall = o > 500 && R() < .07, H_ = tall ? 30 + 45 * R() : 6.2 + 3.1 * Math.floor(R() * 5), w = tall ? 17 + 8 * R() : 11 + 9 * R(); M.compose(v.set(x, 0, z), Q.setFromAxisAngle(Y, (R() - .5) * .12), s.set(w, H_, w * (.7 + .5 * R()))); b.setMatrixAt(n, M); const l = .25 + .25 * R(), u = R(); b.setColorAt(n++, c.setRGB(l, l * (.94 - .12 * u), l * (.84 - .28 * u))); }
  b.count = n; b.frustumCulled = false; b.matrixAutoUpdate = false; site.scene.add(b);
  // low rocky hills on the horizon
  const hp = [], hi = [], hn = 240; for (let i = 0; i <= hn; i++) { const a = i / hn * 6.28318, k = i % hn, e = Math.max(0, noise(k / hn * 26, 3) - .38) * 190 + noise(k / hn * 90, 8) * 16 * (noise(k / hn * 26, 3) > .35 ? 1 : 0); for (const [r, y] of [[2750, -2], [3020, e * .62], [3300, e]]) hp.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); if (i < hn) for (let j = 0; j < 2; j++) { const o = i * 3 + j; hi.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); } }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setIndex(hi); hg.computeVertexNormals(); const hm = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: 0x4a4a30, roughness: 1, side: THREE.DoubleSide, envMapIntensity: .4 })); hm.frustumCulled = false; site.scene.add(hm);
  return { trees: t, blocks: b, hills: hm };
}
