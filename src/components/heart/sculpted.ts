import { asset } from '../../lib/asset';
// Loads the artist-made heart model ("Realistic Human Heart" by neshallads, CC BY 4.0, via Sketchfab),
// fits it to the app's heart frame, and teaches its material to beat and to show the electrical wavefront.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BASE, CENTRE, U } from './anatomy';

export const MODEL_CREDIT = {
  title: 'Realistic Human Heart', author: 'neshallads', licence: 'CC BY 4.0',
  url: 'https://sketchfab.com/3d-models/realistic-human-heart-3f8072336ce94d18b3d0d055a1ece089',
};

/** Orientation that turns the model into the app frame (x = patient's left, y = superior, z = anterior). Tuned by eye. */
export const MODEL_FIT = { rx: -0.15, ry: 0, rz: 0.5, height: 2.75, offset: new THREE.Vector3(0.05, 0.2, 0) };

type Uniforms = Record<string, THREE.IUniform>;

export interface Sculpted { group: THREE.Group; mesh: THREE.Mesh | null; ready: boolean }

export function loadSculpted(shared: Uniforms, onReady: (s: Sculpted) => void): Sculpted {
  const s: Sculpted = { group: new THREE.Group(), mesh: null, ready: false };
  // The page host only serves plain file types (and may block data: URLs), so the model ships as a glTF JSON
  // plus its binary buffer in base64 text; we stitch them into a GLB in memory and parse that.
  const base = asset('models/heart/');
  Promise.all([fetch(base + 'heart.json').then(r => { if (!r.ok) throw new Error('model'); return r.text(); }),
    fetch(base + 'heart_buffer.txt').then(r => { if (!r.ok) throw new Error('buffer'); return r.text(); })])
    .then(([json, b64]) => new Promise<void>((resolve, reject) => {
      const bin = Uint8Array.from(atob(b64.trim()), c => c.charCodeAt(0));
      new GLTFLoader().parse(toGlb(json, bin), base, gltf => { onModel(gltf); resolve(); }, reject);
    }))
    .catch(() => { /* model missing: the procedural heart stays */ });
  const onModel = (gltf: { scene: THREE.Group }) => {
    let src: THREE.Mesh | null = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => { if ((o as THREE.Mesh).isMesh && !src) src = o as THREE.Mesh; });
    if (!src) return;
    const m = src as THREE.Mesh;
    // bake every transform into the geometry, then orient, scale and centre it in the app's frame
    const geo = (m.geometry as THREE.BufferGeometry).clone();
    geo.applyMatrix4(m.matrixWorld);
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(MODEL_FIT.rx, MODEL_FIT.ry, MODEL_FIT.rz, 'ZYX')));
    geo.computeBoundingBox();
    const bb = geo.boundingBox!, size = bb.getSize(new THREE.Vector3()), mid = bb.getCenter(new THREE.Vector3());
    const k = MODEL_FIT.height / size.y;
    geo.translate(-mid.x, -mid.y, -mid.z); geo.scale(k, k, k);
    geo.translate(CENTRE.x + MODEL_FIT.offset.x, CENTRE.y + MODEL_FIT.offset.y, CENTRE.z + MODEL_FIT.offset.z);
    geo.computeBoundingSphere();

    const old = m.material as THREE.MeshStandardMaterial;
    const mat = new THREE.MeshPhysicalMaterial({
      map: old.map, normalMap: old.normalMap, roughnessMap: old.roughnessMap, metalnessMap: old.metalnessMap,
      roughness: 0.9, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.28, envMapIntensity: 0.3, side: THREE.FrontSide,
    });
    if (old.normalMap) mat.normalScale = old.normalScale.clone().multiplyScalar(1.0);
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, shared);
      sh.vertexShader = `uniform float uAtrSys; uniform float uVentSys; uniform vec3 uBase; uniform vec3 uAxis;
varying vec3 vWp; varying float vVentW;
` + sh.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  float along = dot(transformed - uBase, uAxis);
  vVentW = smoothstep(-0.12, 0.22, along);
  vec3 onAxis = uBase + uAxis * clamp(along * 0.92 + 0.08, -0.6, 1.7);
  transformed += (onAxis - transformed) * mix(uAtrSys, uVentSys, vVentW);`)
        .replace('#include <project_vertex>', `#include <project_vertex>
  vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = `uniform float uAtr; uniform vec3 uSA; uniform float uAtrMax; uniform float uAChaos;
uniform float uVent; uniform vec3 uO[4]; uniform float uD[4]; uniform float uVScale; uniform float uRepol; uniform float uVChaos;
uniform float uTime; uniform vec3 uTerrDir; uniform float uTerr; uniform vec3 uCentre;
varying vec3 vWp; varying float vVentW;
float h3(vec3 p){ p = fract(p*0.3183099 + .1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
` + sh.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
  // ischaemic territory turns dusky and mottled
  float zone = smoothstep(0.45, 0.8, dot(normalize(vWp - uCentre), uTerrDir)) * vVentW * uTerr;
  float mott = n3(vWp*12.0)*0.6 + n3(vWp*4.0)*0.4;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.42,0.3,0.45)*(0.75 + 0.5*mott), zone*0.85);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  // the electrical wavefront glows faintly as it crosses the muscle
  vec3 glowC = vec3(1.0,0.62,0.25); float g = 0.0;
  if (uAtr >= 0.0) { float ta = distance(vWp, uSA) / uAtrMax; g += exp(-pow((uAtr - ta)/0.06, 2.0)) * step(uAtr, 0.995) * (1.0 - vVentW); }
  if (uAChaos > 0.0) g += smoothstep(0.62, 0.85, n3(vWp*7.0 + vec3(uTime*6.0, -uTime*5.0, uTime*4.0))) * uAChaos * (1.0 - vVentW) * 0.7;
  float tv = 99.0;
  for (int i = 0; i < 4; i++) tv = min(tv, uD[i] + distance(vWp, uO[i]) * uVScale);
  if (uVent >= 0.0) g += exp(-pow((uVent - tv)/0.055, 2.0)) * step(uVent, 0.995) * vVentW * 1.1;
  if (uVChaos > 0.0) g += smoothstep(0.55, 0.8, n3(vWp*6.0 + vec3(-uTime*7.0, uTime*8.0, uTime*5.0))) * uVChaos * vVentW * 0.8;
  totalEmissiveRadiance += glowC * g * 0.22;
  if (uRepol >= 0.0) { float order = clamp(1.0 - tv, 0.0, 1.0); float rep = smoothstep(order + 0.1, order - 0.1, uRepol);
    totalEmissiveRadiance += vec3(0.2,0.75,0.95) * rep*(1.0-rep) * vVentW * 0.35; }
  totalEmissiveRadiance += vec3(0.35,0.05,0.5) * zone * (0.6 + 0.4*sin(uTime*4.0)) * 0.12;`);
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    s.group.add(mesh); s.mesh = mesh; s.ready = true;
    onReady(s);
  };
  return s;
}

/** Pack a glTF JSON string and its binary buffer into a single GLB container. */
function toGlb(json: string, bin: Uint8Array) {
  const enc = new TextEncoder().encode(json);
  const jsonLen = Math.ceil(enc.length / 4) * 4, binLen = Math.ceil(bin.length / 4) * 4;
  const total = 12 + 8 + jsonLen + 8 + binLen;
  const out = new ArrayBuffer(total), dv = new DataView(out), u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jsonLen, true); dv.setUint32(16, 0x4e4f534a, true);
  u8.set(enc, 20); for (let i = 20 + enc.length; i < 20 + jsonLen; i++) u8[i] = 0x20;
  const b0 = 20 + jsonLen;
  dv.setUint32(b0, binLen, true); dv.setUint32(b0 + 4, 0x004e4942, true);
  u8.set(bin, b0 + 8);
  return out;
}

/** Extra uniforms the sculpted material needs beyond the heart shader's. */
export const sculptedUniforms = () => ({ uBase: { value: BASE.clone() }, uAxis: { value: U.clone() } });
