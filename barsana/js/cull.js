// Draw only what is in view.  Repeated objects keep a full list and show the part in front of the visitor; big meshes are cut into tiles that three.js can skip.
import * as THREE from 'three';
export class Culler {
  constructor() { this.l = []; this.f = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.c = new THREE.PerspectiveCamera(); this.d = new THREE.Vector3(); this.s = new THREE.Sphere(); this.n = 0; }
  // far = metres after which an object is left out
  add(im, far = 1e9) {
    if (!im.count) return; im.geometry.computeBoundingSphere(); const b = im.geometry.boundingSphere, n = im.count, S = new Float32Array(n * 4), M = new THREE.Matrix4(), v = new THREE.Vector3(); for (let i = 0; i < n; i++) { im.getMatrixAt(i, M); v.copy(b.center).applyMatrix4(M); S.set([v.x, v.y, v.z, b.radius * M.getMaxScaleOnAxis()], i * 4); }
    im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor?.setUsage(THREE.DynamicDrawUsage); this.l.push({ im, far, n, S, M: im.instanceMatrix.array.slice(0, n * 16), C: im.instanceColor?.array.slice(0, n * 3), k: n });
  }
  // the lists are made for a view 14 degrees wider than the camera's and redone after a turn of 10 degrees or 4 metres, so most frames change nothing.  all = everything, for redrawing shadows
  view(cam, all) {
    const p = cam.position, d = cam.getWorldDirection(this.d), o = this.was; if (!all && o && !o.all && o.fov === cam.fov && o.asp === cam.aspect && d.dot(o.d) > .985 && p.distanceTo(o.p) < 4) return; this.was = { all, fov: cam.fov, asp: cam.aspect, d: d.clone(), p: p.clone() }; this.n++;
    const c = this.c, t = Math.tan(Math.min(168, cam.fov + 28) * Math.PI / 360), tx = Math.tan(Math.min(84, Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) * 180 / Math.PI + 14) * Math.PI / 180); c.fov = Math.atan(t) * 360 / Math.PI; c.aspect = tx / t; c.near = .1; c.far = 7000; c.updateProjectionMatrix(); this.f.setFromProjectionMatrix(this.m.multiplyMatrices(c.projectionMatrix, cam.matrixWorldInverse)); this.all = all;
    for (const e of this.l) { const { im, S, M, C, n } = e, A = im.instanceMatrix.array; let k = 0; for (let i = 0; i < n; i++) { if (!all && !this.see(S[i * 4], S[i * 4 + 1], S[i * 4 + 2], S[i * 4 + 3], e.far, p)) continue; for (let j = 0; j < 16; j++) A[k * 16 + j] = M[i * 16 + j]; if (C) for (let j = 0; j < 3; j++) im.instanceColor.array[k * 3 + j] = C[i * 3 + j]; k++; }
      im.count = k; im.visible = k > 0 && !e.off?.(); if (k) for (const [a, w] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, k * w); a.needsUpdate = true; } }
  }
  see(x, y, z, r, far, p) { const s = this.s; s.center.set(x, y, z); s.radius = r + 4; return Math.hypot(x - p.x, y - p.y, z - p.z) < far + r && this.f.intersectsSphere(s); }
}
// one big mesh -> tiles of about `cell` metres that share its vertices
export function tiles(me, cell = 90) {
  const g = me.geometry, P = g.attributes.position, I = g.index.array, by = new Map(); for (let i = 0; i < I.length; i += 3) { const a = I[i], k = Math.floor(P.getX(a) / cell) + '|' + Math.floor(P.getZ(a) / cell); let l = by.get(k); if (!l) by.set(k, l = []); l.push(a, I[i + 1], I[i + 2]); }
  const G = new THREE.Group(), v = new THREE.Vector3(); for (const l of by.values()) { const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(l) : new Uint16Array(l), 1)); const B = new THREE.Box3(); for (const i of l) B.expandByPoint(v.fromBufferAttribute(P, i)); h.boundingBox = B; h.boundingSphere = B.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(h, me.material); m.castShadow = me.castShadow; m.receiveShadow = me.receiveShadow; m.renderOrder = me.renderOrder; G.add(m); }
  return G;
}
