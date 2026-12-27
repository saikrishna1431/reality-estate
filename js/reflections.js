// Room reflections in small steps.  three.js can only make one in a single go, at 256 pixels or more, which holds a phone up for several frames each time.
// This runs the same filters one piece per frame and at the size asked for.  Uses internals of PMREMGenerator in three 0.187.
import * as THREE from 'three';
export class Reflections {
  constructor(R, size) { this.R = R; this.size = Math.max(64, size); this.pm = new THREE.PMREMGenerator(R); this.pm._cubeSize = this.from = Math.min(256, this.size * 2); /* drawn finer than kept, so thin light strips do not break up */ this.src = this.pm._getSourceTarget(true); this.pm._cubeSize = this.size; this.src.texture.mipmapsAutoUpdate = false; this.cam = new THREE.CubeCamera(.05, 60, this.src); this.cam.coordinateSystem = R.coordinateSystem; this.cam.updateCoordinateSystem(); for (const c of this.cam.children) c.layers.enable(1); }
  start(at) { return { at: at.clone(), n: 0, out: null }; }
  // returns the finished reflection after the last step, otherwise nothing
  step(s, scene) {
    const R = this.R, pm = this.pm, old = R.getRenderTarget(), n = s.n++;
    if (n < 6) { this.cam.position.copy(s.at); this.cam.updateMatrixWorld(true); const t = this.src.texture; t.mipmapsAutoUpdate = n === 5; R.setRenderTarget(this.src, n); const a = R.autoClear; R.autoClear = true; R.render(scene, this.cam.children[n]); R.autoClear = a; t.mipmapsAutoUpdate = false; R.setRenderTarget(old); return null; }
    s.out ??= pm._allocateTarget(); const levels = s.out.texture.mipmaps.length, lod = n - 6; this.filter(s.out, lod, levels - 1); R.setRenderTarget(old); return lod === levels - 1 ? s.out : null;
  }
  filter(out, lod, max) {
    const pm = this.pm, size = this.from, r = THREE.PMREMGenerator.lodToRoughness(lod, max); if (!pm._ggxMaterial) { const all = out.texture.mipmaps; out.texture.mipmaps = []; pm._applyPMREM(out); out.texture.mipmaps = all; } // makes the filter materials without filtering anything
    if (lod > max - 3) { const u = pm._integrationMaterial.uniforms; u.envMap.value = this.src.texture; u.sourceLod.value = Math.log2(size / 16); u.roughness.value = r; pm._renderCube(out, lod, pm._integrationMaterial); } else { const u = pm._ggxMaterial.uniforms; u.envMap.value = this.src.texture; u.roughness.value = r; u.lodBias.value = r > 0 ? Math.log2(size) + .5 * Math.log2(6 / (256 * r ** 4)) + .5 : Math.log2(size / this.size); pm._renderCube(out, lod, pm._ggxMaterial); }
  }
  all(scene, at) { const s = this.start(at); let r; do r = this.step(s, scene); while (!r); return r; }
}
