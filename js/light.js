// Light for the grounds: a sharp shadow map near the visitor, one still shadow map for the whole site, and baked sky visibility (tex/site_ao, pipeline/site_ao.py).
import * as THREE from 'three';
export class SiteLight {
  constructor(site) {
    const D = site.D, t = site.tex.raw('tex/site_ao.webp'); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 2; this.site = site; this.done = new WeakSet();
    this.U = { aoT: { value: t }, aoO: { value: new THREE.Vector2(...D.origin) }, aoS: { value: new THREE.Vector2(...D.size) }, faM: { value: null }, faX: { value: new THREE.Matrix4() }, faP: { value: new THREE.Vector4(1, 1, 0, 0) } }; // faP: map size, normal offset in metres, 1 = ready
  }
  // adds both to a standard material; leaf > 0 lets sunlight glow through
  fit(m, leaf = 0) {
    if (this.done.has(m) || !m.isMeshStandardMaterial) return; this.done.add(m); const U = this.U, jit = m.userData.jitter, was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m) + '|site' + leaf + (jit ? 'j' : '');
    m.onBeforeCompile = (s, r) => {
      was.call(m, s, r); Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSW,vSN;').replace('#include <fog_vertex>', `#include <fog_vertex>
{vec4 q=vec4(transformed,1.);vec3 n=normal;
#ifdef USE_INSTANCING
q=instanceMatrix*q;n=mat3(instanceMatrix)*n;
#endif
vSW=(modelMatrix*q).xyz;vSN=normalize(mat3(modelMatrix)*n);}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSW,vSN;uniform sampler2D aoT;uniform vec2 aoO,aoS;uniform mat4 faX;uniform vec4 faP;')
        .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>
#if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
uniform highp sampler2DShadow faM;
float siteShadow(sampler2DShadow m,vec2 z,float i,float b,float r,vec4 c){${jit ? 'c.xyz+=impJ*vec3(.022,.022,0.)*c.w;' : ''}vec3 q=abs(c.xyz/c.w-.5);float e=smoothstep(.42,.49,max(q.x,q.y)),n=e<1.?getShadow(m,z,i,b,r,c):1.;if(e>0.&&faP.w>.5)n=mix(n,getShadow(faM,faP.xy,1.,-.0004,1.1,faX*vec4(vSW+vSN*faP.z${jit ? '+impJ*1.8' : ''},1.)),e);return n;}
#endif`)
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getShadow( directionalShadowMap[ i ]', 'siteShadow( directionalShadowMap[ i ]'))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{bool wall=abs(vSN.y)<.5;vec2 au=(vSW.xz+(wall?normalize(vSN.xz)*1.2:vec2(0.))+aoO)/aoS;vec3 a=texture2D(aoT,vec2(au.x,1.-au.y)).rgb;float y=max(vSW.y,0.),v=mix(mix(mix(a.r,a.g,smoothstep(0.,15.,y)),a.b,smoothstep(15.,50.,y)),1.,smoothstep(50.,125.,y));if(wall)v=min(1.,v*1.75);if(!wall&&y>2.5&&vSN.y>.5)v=mix(v,1.,.7);v=mix(.38,1.,v);reflectedLight.indirectDiffuse*=v;reflectedLight.indirectSpecular*=v;
${leaf ? `#if NUM_DIR_LIGHTS>0
reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(1.05,1.25,.45)*(max(0.,dot(-geometryNormal,directLight.direction))+.25)*${(leaf * .318).toFixed(3)};
#endif
` : ''}}`);
    };
    m.customProgramCacheKey = () => key;
  }
  // every lit material on the grounds
  all() { const leaf = this.site.nature.leafs; this.site.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) this.fit(m, leaf.get(m) || 0); }); }
  // draws the still map once per time of day
  still(R, cam) {
    const s = this.site, n = s.q.far, L = s.sun, h = L.shadow, B = s.D.size, c = h.camera, half = 560, cx = B[0] / 2 - s.D.origin[0], cz = B[1] / 2 - s.D.origin[1], p = cam.position, map = h.map, size = h.mapSize.x, nb = h.normalBias, b = s.q.bill;
    this.U.faP.value.w = 0; this.U.faM.value = null; this.old?.dispose(); h.map = null; h.mapSize.set(n, n); L.target.position.set(cx, 0, cz); L.position.copy(s.sunDir).multiplyScalar(1200).add(L.target.position); c.left = c.bottom = -half; c.right = c.top = half; c.near = 100; c.far = 2500; c.updateProjectionMatrix();
    s.q.bill = 1e5; s.nature.refill(p.x, p.y, p.z, true); h.needsUpdate = true; const t = this.dot ??= new THREE.WebGLRenderTarget(2, 2); R.setRenderTarget(t); s.scene.overrideMaterial = this.flat ??= new THREE.MeshBasicMaterial(); /* only the shadows matter here: without this every shader outside was built a second time */ R.render(s.scene, cam); s.scene.overrideMaterial = null; R.setRenderTarget(null); s.q.bill = b; s.nature.refill(p.x, p.y, p.z, true);
    this.old = h.map; this.U.faM.value = h.map.depthTexture; this.U.faX.value.copy(h.matrix); this.U.faP.value.set(n, n, 2 * half / n * 1.4, 1); h.map = map; h.mapSize.set(size, size); h.normalBias = nb; s.fx = null; s.dirty = true;
  }
}
