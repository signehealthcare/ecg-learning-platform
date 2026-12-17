import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LEAD_AXIS, TERRITORY_VEC } from '../ecg/engine';
import type { EcgModel } from '../ecg/model';
import type { LeadName, ST_Territory, Vec3 } from '../ecg/types';
import type { Clock } from '../lib/clock';
import { ARTERY_DEAD, ARTERY_RED, buildRealistic } from './heart/realistic';
import { loadSculpted, sculptedUniforms } from './heart/sculpted';
import { APEX, BASE, buildHeartGeometry, CENTRE, coronaryPaths, LA, N, onLV, P, RA, RV, U, type ArteryKey } from './heart/anatomy';

const fromPatient = (v: Vec3) => new THREE.Vector3(v[0], -v[1], v[2]);

// ---------------- shaders ----------------
const heartVS = /* glsl */`
attribute float aVent; attribute float aRV; attribute vec3 aContract; attribute float aFat;
uniform float uAtrSys; uniform float uVentSys;
varying vec3 vP; varying vec3 vN; varying float vVent; varying float vRV; varying vec3 vW; varying float vFat;
void main(){
  float k = mix(uAtrSys, uVentSys, aVent);
  vec3 p = position + aContract * k;
  vP = position; vVent = aVent; vRV = aRV; vFat = aFat;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const heartFS = /* glsl */`
uniform float uMode;            // 0 x-ray, 1 muscle
uniform float uAtr; uniform vec3 uSA; uniform float uAtrMax; uniform float uAChaos;
uniform float uVent; uniform vec3 uO[4]; uniform float uD[4]; uniform float uVScale; uniform float uRepol; uniform float uVChaos;
uniform float uTime; uniform vec3 uTerrDir; uniform float uTerr; uniform vec3 uCentre;
uniform vec3 uL1; uniform vec3 uL2; uniform vec3 uL3; uniform vec3 uUp; uniform vec3 uAxis;
varying vec3 vP; varying vec3 vN; varying float vVent; varying float vRV; varying vec3 vW; varying float vFat;
float hash(vec3 p){ p = fract(p*0.3183099 + .1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){
  vec3 Nn = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  float facing = dot(Nn, V);
  if (facing < 0.0) Nn = -Nn;
  vec3 col;
  if (uMode > 0.5) {
    // ---- realistic tissue: wet myocardium, epicardial fat, studio lighting ----
    float fm = smoothstep(0.3, 0.85, vFat) * smoothstep(0.2, 0.75, noise(vP*11.0)*0.7 + noise(vP*4.0)*0.5);
    float n1 = noise(vP*14.0), n2 = noise(vP*40.0), n3 = noise(vP*3.0 + 7.0);
    float h = (sin(dot(vP, uAxis)*45.0 + n1*6.0)*0.5 + 0.5)*0.25*(1.0 - fm) + n2*0.15 + n1*0.45 + fm*(noise(vP*24.0) + noise(vP*9.0))*1.4 + (1.0 - vVent)*(noise(vP*9.0)*1.2 + noise(vP*21.0)*0.5);
    h *= 0.0045;
    vec3 dpx = dFdx(vW), dpy = dFdy(vW); float hx = dFdx(h), hy = dFdy(h);
    vec3 r1 = cross(dpy, Nn), r2 = cross(Nn, dpx); float det = dot(dpx, r1);
    vec3 Nb = normalize(abs(det)*Nn - sign(det)*(hx*r1 + hy*r2));
    vec3 myo = mix(vec3(0.15,0.022,0.04), vec3(0.2,0.02,0.024), vVent);
    myo *= 0.75 + 0.5*noise(vP*5.0);
    myo = mix(myo, myo*vec3(1.2,0.75,0.8), n3*0.6);
    vec3 fatC = vec3(0.3,0.15,0.025)*(0.7 + 0.5*noise(vP*16.0));
    vec3 alb = mix(myo, fatC, fm);
    float w = 0.5;
    float d1 = max((dot(Nb,uL1) + w)/(1.0 + w), 0.0);
    float d3 = max(dot(Nb,uL3), 0.0)*0.3;
    vec3 hemi = mix(vec3(0.05,0.035,0.045), vec3(0.2,0.18,0.2), dot(Nb,uUp)*0.5 + 0.5);
    vec3 dif = alb*(d1*vec3(1.0,0.95,0.9)*1.35 + d3 + hemi);
    float NV = max(dot(Nb,V), 0.0);
    float sss = pow(1.0 - abs(facing), 2.2)*(0.4 + 0.6*max(dot(-V,uL2)*0.5 + 0.5, 0.0));
    dif += alb*vec3(1.0,0.3,0.24)*sss*mix(1.1, 0.35, fm);
    float F = 0.04 + 0.96*pow(1.0 - NV, 5.0);
    float wet = 0.55 + 0.45*noise(vP*28.0 + 3.0);
    vec3 H1 = normalize(uL1 + V), H2 = normalize(uL2 + V);
    float sp = pow(max(dot(Nb,H1),0.0), 150.0)*2.4*wet + pow(max(dot(Nb,H1),0.0), 16.0)*0.1 + pow(max(dot(Nb,H2),0.0), 70.0)*0.9*wet;
    vec3 Rf = reflect(-V, Nb);
    float env = smoothstep(0.0, 0.9, dot(Rf,uUp))*0.45 + pow(max(dot(Rf,uL1),0.0), 20.0)*0.9;
    float rimL = pow(1.0 - NV, 3.0)*max(dot(Nn,uL2)*0.5 + 0.5, 0.0);
    col = dif + vec3(1.0,0.95,0.93)*sp*(1.0 - fm*0.35) + vec3(0.95,0.9,0.9)*env*F + vec3(1.0,0.45,0.42)*rimL*0.22;
    col *= mix(1.0, 0.7, (1.0 - abs(2.0*vVent - 1.0))*(1.0 - fm));
  } else {
    // muscle base with fibre-like mottling
    float fib = noise(vP*vec3(9.0,26.0,9.0)) * 0.6 + noise(vP*4.0) * 0.4;
    vec3 atrCol = vec3(0.62,0.22,0.27), ventCol = vec3(0.55,0.09,0.14);
    vec3 base = mix(atrCol, ventCol, vVent) * (0.82 + 0.3*fib);
    float groove = 1.0 - 0.45*(1.0 - abs(2.0*vVent - 1.0)) - 0.3*vVent*(1.0 - abs(2.0*vRV - 1.0));
    base *= groove;
    vec3 L1 = normalize(vec3(0.5,0.8,0.9)), L2 = normalize(vec3(-0.8,0.2,-0.4));
    float diff = 0.22 + 0.62*max(dot(Nn,L1),0.0) + 0.18*max(dot(Nn,L2),0.0);
    vec3 H = normalize(L1 + V); float spec = pow(max(dot(Nn,H),0.0), 40.0) * 0.5;
    float rim0 = pow(1.0 - abs(facing), 2.5);
    col = base*diff + vec3(1.0,0.8,0.8)*spec + vec3(1.0,0.4,0.42)*rim0*0.35;
  }
  float rim = pow(1.0 - abs(facing), 2.5);
  float glow = 0.0;
  // atrial depolarisation spreading from the SA node
  if (uAtr >= 0.0 && vVent < 0.6) {
    float ta = distance(vP, uSA) / uAtrMax;
    float on = smoothstep(ta + 0.06, ta - 0.04, uAtr);
    float edge = exp(-pow((uAtr - ta)/0.05, 2.0)) * step(uAtr, 0.995);
    col = mix(col, vec3(1.0,0.68,0.25), on*(uMode > 0.5 ? 0.12 : 0.55)*(1.0-vVent)); glow += edge*(1.0-vVent);
  }
  if (uAChaos > 0.0 && vVent < 0.5) {
    float n1 = noise(vP*7.0 + vec3(uTime*6.0, -uTime*5.0, uTime*4.0));
    float w = smoothstep(0.62, 0.85, n1) * uAChaos * (1.0-vVent);
    col = mix(col, vec3(1.0,0.7,0.3), w*0.7); glow += w*0.6;
  }
  // ventricular depolarisation from up to four entry sites
  if (vVent > 0.4) {
    float tv = 99.0;
    for (int i = 0; i < 4; i++) tv = min(tv, uD[i] + distance(vP, uO[i]) * uVScale);
    if (uVent >= 0.0) {
      float on = smoothstep(tv + 0.05, tv - 0.03, uVent);
      float edge = exp(-pow((uVent - tv)/0.045, 2.0)) * step(uVent, 0.995);
      col = mix(col, vec3(1.0,0.62,0.22), on*(uMode > 0.5 ? 0.12 : 0.6)*vVent); glow += edge*vVent*1.2;
    }
    if (uRepol >= 0.0) {
      float order = clamp(1.0 - tv, 0.0, 1.0);          // last to depolarise, first to repolarise
      float rep = smoothstep(order + 0.1, order - 0.1, uRepol);
      col = mix(col, vec3(0.25,0.82,0.95), (1.0 - rep)*(uMode > 0.5 ? 0.06 : 0.45)*vVent*(1.0 - uRepol*0.6));
      col = mix(col, vec3(0.3,0.9,1.0), rep*(1.0-rep)*(uMode > 0.5 ? 0.25 : 1.2)*vVent);
    }
    if (uVChaos > 0.0) {
      float n2 = noise(vP*6.0 + vec3(-uTime*7.0, uTime*8.0, uTime*5.0));
      float w = smoothstep(0.55, 0.8, n2) * uVChaos * vVent;
      col = mix(col, vec3(1.0,0.66,0.26), w*0.8); glow += w*0.9;
    }
    if (uTerr > 0.0) {
      float zone = smoothstep(0.45, 0.8, dot(normalize(vP - uCentre), uTerrDir)) * vVent;
      float pulse = 0.6 + 0.4*sin(uTime*4.0);
      if (uMode > 0.5) {
        // ischaemic muscle looks dusky and mottled; a faint violet pulse keeps the territory readable
        float mott = noise(vP*12.0)*0.6 + noise(vP*4.0)*0.4;
        vec3 dusk = vec3(0.09,0.035,0.07)*(0.7 + 0.6*mott) + vec3(0.25,0.22,0.24)*pow(max(dot(normalize(vN),normalize(cameraPosition - vW)),0.0),40.0)*0.0;
        float z = smoothstep(0.5, 0.85, dot(normalize(vP - uCentre), uTerrDir)) * vVent * uTerr;
        col = mix(col, col*0.35 + dusk, z*0.85) + vec3(0.22,0.05,0.35)*z*pulse*0.22;
      } else
      col = mix(col, vec3(0.42,0.08,0.62), zone*0.7*uTerr) + vec3(0.35,0.05,0.5)*zone*uTerr*pulse*0.35;
    }
  }
  col += vec3(1.0,0.92,0.6) * glow * (uMode > 0.5 ? 0.16 : 1.4);
  float alpha = uMode > 0.5 ? 1.0 : clamp(0.16 + rim*0.75 + glow*0.6, 0.0, 0.92);
  gl_FragColor = vec4(col, alpha);
}`;

function labelSprite(text: string, color = '#e8eefc', size = 0.16) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  ctx.font = '600 44px Inter, system-ui, sans-serif';
  const w = ctx.measureText(text).width + 28;
  c.width = w; c.height = 64;
  ctx.font = '600 44px Inter, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(6,9,16,0.74)';
  ctx.beginPath(); ctx.roundRect(0, 4, w, 56, 28); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(text, 14, 46);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set((w / 64) * size, size, 1);
  s.renderOrder = 20;
  return s;
}

const CULPRIT: Partial<Record<ST_Territory, ArteryKey[]>> = {
  inferior: ['rca'], anterior: ['lad'], anteroseptal: ['lad'], lateral: ['lcx', 'om'], highLateral: ['diag', 'lcx'],
  posterior: ['lcx', 'rca'], avr: ['lm'], diffuse: [],
};

export type HeartView = 'xray' | 'muscle';
export interface Heart3DProps {
  model: EcgModel; clock: Clock;
  showVector?: boolean; showLabels?: boolean; lead?: LeadName | null; showLoop?: boolean;
  /** Arbitrary lead axis in the patient frame (for the lead explorer). Overrides `lead`. */
  axis?: { dir: Vec3; label: string } | null;
  view?: HeartView; autoRotate?: boolean; coronaries?: boolean | 'auto';
  compact?: boolean; caption?: boolean; height?: number | string;
  /** Starting view when the user can switch views. */
  initialView?: HeartView;
}

export default function Heart3D({ model, clock, showVector = true, showLabels = false, lead = null, showLoop = true, axis = null, view: viewProp, autoRotate = false, coronaries = 'auto', compact = false, caption = true, height, initialView = 'xray' }: Heart3DProps) {
  const mount = useRef<HTMLDivElement>(null);
  const phaseRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<HeartView>(viewProp ?? initialView);
  useEffect(() => { if (viewProp) setView(viewProp); }, [viewProp]);
  const opts = useRef({ showVector, showLabels, lead, showLoop, model, axis, view, autoRotate, coronaries });
  opts.current = { showVector, showLabels, lead, showLoop, model, axis, view, autoRotate, coronaries };
  const [failed, setFailed] = useState(false);
  const [modelOn, setModelOn] = useState(false);

  useEffect(() => {
    const el = mount.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch { setFailed(true); return; }
    if (!renderer.getContext()) { setFailed(true); return; }
    const dpr = Math.min(2, window.devicePixelRatio);
    renderer.setPixelRatio(dpr);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    // backdrop: soft radial vignette
    {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
      const gr = g.createRadialGradient(128, 110, 10, 128, 128, 180); gr.addColorStop(0, '#1d2536'); gr.addColorStop(1, '#06080d');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
    }
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
    camera.position.set(0.5, 0.55, 5.9);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(CENTRE.clone().add(new THREE.Vector3(-0.05, 0.25, 0)));
    controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 3; controls.maxDistance = 9;
    controls.autoRotateSpeed = 0.7;
    controls.update();

    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(dpr);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.5, 0.86);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    // ----- heart surface -----
    const geo = buildHeartGeometry();
    const SA = P(-0.66, -0.98, 0.1), AVN = P(-0.16, -0.22, -0.02);
    const heartMat = new THREE.ShaderMaterial({
      vertexShader: heartVS, fragmentShader: heartFS, transparent: true,
      uniforms: {
        uMode: { value: 0 }, uAtr: { value: -1 }, uSA: { value: SA }, uAtrMax: { value: 1.75 }, uAChaos: { value: 0 },
        uVent: { value: -1 }, uO: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, uD: { value: [99, 99, 99, 99] },
        uVScale: { value: 0.6 }, uRepol: { value: -1 }, uVChaos: { value: 0 }, uTime: { value: 0 },
        uTerrDir: { value: new THREE.Vector3(0, -1, 0) }, uTerr: { value: 0 }, uCentre: { value: CENTRE.clone() },
        uAtrSys: { value: 0 }, uVentSys: { value: 0 },
        uL1: { value: new THREE.Vector3() }, uL2: { value: new THREE.Vector3() }, uL3: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uAxis: { value: U.clone() },
      },
    });
    const heart = new THREE.Mesh(geo, heartMat);
    heart.renderOrder = 2;
    scene.add(heart);

    // great vessels
    const vessels = new THREE.Group(); scene.add(vessels);
    const vmat = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.05, transparent: true, opacity: 0.55, depthWrite: false });
    const vesselMats = [vmat('#b3424f'), vmat('#6c70c4'), vmat('#4a5c9a')];
    const tube = (pts: THREE.Vector3[], r: number, mat: THREE.Material) => { const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, r, 20), mat); vessels.add(t); return t; };
    tube([P(0.06, -0.42, 0.08), P(0.02, -1.15, 0.12), P(0.22, -1.55, -0.08), P(0.55, -1.35, -0.45), P(0.62, -0.55, -0.68)], 0.15, vesselMats[0]);
    tube([P(0.28, -0.5, 0.5), P(0.36, -1.05, 0.36), P(0.44, -1.28, -0.06)], 0.14, vesselMats[1]);
    tube([P(-0.66, -1.6, -0.08), P(-0.65, -0.95, -0.04)], 0.13, vesselMats[2]);
    tube([P(-0.6, -0.32, -0.08), P(-0.52, 0.38, -0.14)], 0.13, vesselMats[2]);
    const ambient = new THREE.AmbientLight('#ffffff', 0.55); scene.add(ambient);
    // studio lights ride with the camera so the heart is lit the same from every side
    scene.add(camera);
    const dl = new THREE.DirectionalLight('#fff4ea', 1.6); dl.position.set(2, 3, 4); camera.add(dl);
    const rimLight = new THREE.DirectionalLight('#ffd6d0', 0); rimLight.position.set(-3, 1.5, -4); camera.add(rimLight);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; pmrem.dispose();
    scene.environment = envTex;

    // realistic anatomy (fat, coronary arteries and veins, great vessels) for the anatomy view
    const OCC_R = { lad: 0.28, rca: 0.3, lcx: 0.35, lm: 0.55, diag: 0.3, om: 0.3 } as const;
    const real = buildRealistic({ ...OCC_R });
    scene.add(real.group);
    // artist-made heart model for the anatomy view (falls back to the procedural one if it can't load)
    const ray = new THREE.Raycaster();
    const onModel = (p: THREE.Vector3) => {
      if (!sculpted.mesh) return p;
      const d = p.clone().sub(CENTRE).normalize();
      ray.set(CENTRE.clone().addScaledVector(d, 4), d.clone().negate());
      const hit = ray.intersectObject(sculpted.mesh, false)[0];
      return hit ? hit.point.clone().addScaledVector(d, 0.02) : p;
    };
    const modelLabels = new THREE.Group(); scene.add(modelLabels);
    const sculpted = loadSculpted({ ...heartMat.uniforms, ...sculptedUniforms() }, () => {
      setModelOn(true);
      // anchor labels on the model's own surface, found by casting rays from the heart's centre
      const tags: [string, [number, number, number], string?][] = [
        ['RA', [-1, 0.05, 0.35]], ['RV', [-0.35, -0.35, 1]], ['LV', [1, -0.55, 0.35]],
        ['Aorta', [-0.05, 1, 0.15], '#ff9aa5'], ['Pulm. trunk', [0.5, 0.75, 0.55], '#a9abff'], ['SVC', [-0.8, 0.85, 0.05], '#a9b4ff'], ['LAD', [0.3, -0.15, 1], '#ffb199'],
      ];
      tags.forEach(([t, d, col]) => {
        const dir = new THREE.Vector3(...d).normalize();
        const hit = onModel(CENTRE.clone().addScaledVector(dir, 1));
        const sp = labelSprite(t, col, t.length > 4 ? 0.14 : 0.16); sp.position.copy(hit.addScaledVector(dir, 0.13)); sp.material.depthTest = true; modelLabels.add(sp);
      });
    });
    scene.add(sculpted.group);

    // coronary arteries
    const cor = coronaryPaths();
    const coronaryGroup = new THREE.Group(); scene.add(coronaryGroup);
    // each artery is split at its usual occlusion point so the part beyond a blockage can go dark
    const OCC: Record<ArteryKey, number> = { ...OCC_R };
    const corCurves = {} as Record<ArteryKey, THREE.CatmullRomCurve3>;
    const corParts = {} as Record<ArteryKey, { prox: THREE.MeshBasicMaterial; dist: THREE.MeshBasicMaterial }>;
    const corTubes: THREE.Mesh[] = [];
    const subCurve = (c: THREE.CatmullRomCurve3, a: number, b: number) => new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => c.getPointAt(a + (b - a) * (i / 23))));
    (Object.keys(cor) as ArteryKey[]).forEach(k => {
      const r = k === 'lm' ? 0.032 : k === 'diag' || k === 'om' ? 0.017 : 0.026;
      const curve = new THREE.CatmullRomCurve3(cor[k]); corCurves[k] = curve;
      const prox = new THREE.MeshBasicMaterial({ color: '#ff6a4a' }), dist = new THREE.MeshBasicMaterial({ color: '#ff6a4a' });
      corParts[k] = { prox, dist };
      const m1 = new THREE.Mesh(new THREE.TubeGeometry(subCurve(curve, 0, OCC[k]), 30, r, 10), prox);
      const m2 = new THREE.Mesh(new THREE.TubeGeometry(subCurve(curve, OCC[k], 1), 50, r * 0.92, 10), dist);
      m1.renderOrder = 4; m2.renderOrder = 4; coronaryGroup.add(m1, m2); corTubes.push(m1, m2);
    });
    // thrombus at the occlusion: a dark clot with a pale plaque cap
    const occlusion = new THREE.Group(); coronaryGroup.add(occlusion);
    const clot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), new THREE.MeshBasicMaterial({ color: '#3b0a12' }));
    const plaque = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffe3a1' }));
    plaque.position.set(0.02, 0.025, 0.02); occlusion.add(clot, plaque);
    const occHalo = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#ff4060', transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
    occlusion.add(occHalo);
    const blockLabel = labelSprite('Blocked', '#ffb3c0', 0.15); coronaryGroup.add(blockLabel);
    // blood flow: bright pulses travelling down each artery
    const flowDots: { k: ArteryKey; off: number; s: THREE.Sprite }[] = [];

    // ----- conduction system -----
    const conduction = new THREE.Group(); scene.add(conduction);
    const His = BASE.clone().add(N.clone().multiplyScalar(0.14)).add(U.clone().multiplyScalar(0.12));
    const paths: Record<string, { curve: THREE.CatmullRomCurve3; mat: THREE.MeshBasicMaterial; base: THREE.Color }> = {};
    const addPath = (key: string, pts: THREE.Vector3[], r: number, color: string) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false });
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, r, 8), mat);
      mesh.renderOrder = 6; conduction.add(mesh);
      paths[key] = { curve, mat, base: new THREE.Color(color) };
    };
    addPath('internodal', [SA, P(-0.56, -0.6, 0.22), P(-0.36, -0.36, 0.1), AVN], 0.02, '#c9a227');
    addPath('bachmann', [SA, P(-0.2, -0.98, -0.05), P(0.3, -0.76, -0.38)], 0.018, '#c9a227');
    addPath('his', [AVN, His], 0.03, '#d0a030');
    addPath('lbb', [His, onLV(0.22, 0.25, 0.86), onLV(0.42, 0.1, 0.86)], 0.024, '#3fb7d9');
    addPath('lafb', [onLV(0.42, 0.1, 0.86), onLV(0.6, 1.0, 0.9), onLV(0.8, 1.6, 0.92)], 0.018, '#3fb7d9');
    addPath('lpfb', [onLV(0.42, 0.1, 0.86), onLV(0.6, -0.9, 0.9), onLV(0.8, -1.6, 0.92)], 0.018, '#3fb7d9');
    addPath('rbb', [His, onLV(0.3, 0, 1.06), onLV(0.58, 0, 1.12), RV.c.clone().add(U.clone().multiplyScalar(0.38)).add(N.clone().multiplyScalar(0.2))], 0.022, '#5bd08a');
    const purk: string[] = [];
    [0.6, 1.4, 2.2, 3.0, 3.8, 4.6, 5.4].forEach((th, i) => { const k = 'purk' + i; purk.push(k); addPath(k, [onLV(0.95, th, 0.9), onLV(0.75, th, 0.93), onLV(0.45, th + 0.15, 0.93)], 0.01, '#7fd3ef'); });
    const nodeMat = (c: string) => new THREE.MeshBasicMaterial({ color: c, depthTest: false });
    const avNode = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), nodeMat('#f0b429')); avNode.position.copy(AVN); avNode.renderOrder = 7; conduction.add(avNode);
    const saNode = new THREE.Mesh(new THREE.SphereGeometry(0.065, 20, 14), nodeMat('#ffd166')); saNode.position.copy(SA); saNode.renderOrder = 7; conduction.add(saNode);

    const glowTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,235,1)'); gr.addColorStop(0.3, 'rgba(255,215,120,.85)'); gr.addColorStop(1, 'rgba(255,170,60,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
    })();
    const sparks: THREE.Sprite[] = [];
    for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, depthTest: false, transparent: true, blending: THREE.AdditiveBlending })); s.renderOrder = 9; scene.add(s); sparks.push(s); }

    (Object.keys(cor) as ArteryKey[]).forEach(k => {
      const n = k === 'diag' || k === 'om' || k === 'lm' ? 3 : 7;
      for (let i = 0; i < n; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffb199', transparent: true, depthTest: true, blending: THREE.AdditiveBlending })); sp.scale.set(0.11, 0.11, 1); sp.renderOrder = 5; coronaryGroup.add(sp); flowDots.push({ k, off: i / n, s: sp }); }
    });
    occHalo.material.map = glowTex; occHalo.scale.set(0.34, 0.34, 1);
    const flutterCurve = new THREE.EllipseCurve(0, 0, 0.32, 0.26, 0, Math.PI * 2, false, 0);
    const flutterCentre = P(-0.44, -0.34, 0.16);

    // ----- heart vector + loop -----
    const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(), 1, 0xfff1a8, 0.18, 0.11);
    arrow.position.copy(CENTRE);
    (arrow.line.material as THREE.LineBasicMaterial).depthTest = false; (arrow.cone.material as THREE.MeshBasicMaterial).depthTest = false;
    arrow.renderOrder = 12; arrow.line.renderOrder = 12; arrow.cone.renderOrder = 12;
    scene.add(arrow);
    const LOOP = 90;
    const loopGeo = new THREE.BufferGeometry();
    const loopPos = new Float32Array(LOOP * 3), loopCol = new Float32Array(LOOP * 3);
    loopGeo.setAttribute('position', new THREE.BufferAttribute(loopPos, 3));
    loopGeo.setAttribute('color', new THREE.BufferAttribute(loopCol, 3));
    const loopPtsObj = new THREE.Points(loopGeo, new THREE.PointsMaterial({ vertexColors: true, size: 0.045, transparent: true, depthTest: false }));
    loopPtsObj.renderOrder = 12; scene.add(loopPtsObj);
    const loopPts: THREE.Vector3[] = [];

    const leadGroup = new THREE.Group(); scene.add(leadGroup);
    const labels = new THREE.Group(); scene.add(labels);
    const addLabel = (t: string, at: THREE.Vector3, col?: string) => { const s = labelSprite(t, col); s.position.copy(at); labels.add(s); };
    const cLabels = new THREE.Group(); labels.add(cLabels);
    const addC = (t: string, at: THREE.Vector3, col: string) => { const s = labelSprite(t, col); s.position.copy(at); cLabels.add(s); };
    addC('SA node', SA.clone().add(new THREE.Vector3(-0.42, 0.16, 0.1)), '#ffd166');
    addC('AV node', AVN.clone().add(new THREE.Vector3(-0.5, 0.02, 0.3)), '#f0b429');
    addC('His bundle', His.clone().add(new THREE.Vector3(-0.55, -0.22, 0.4)), '#d0a030');
    addC('Left bundle', onLV(0.55, Math.PI, 1.0).add(new THREE.Vector3(0.55, 0.05, 0.1)), '#3fb7d9');
    addC('Right bundle', RV.c.clone().add(new THREE.Vector3(-0.75, -0.35, 0.3)), '#5bd08a');
    addLabel('RA', RA.c.clone().add(new THREE.Vector3(-0.55, 0.05, 0.2))); addLabel('LA', LA.c.clone().add(new THREE.Vector3(0.6, -0.05, 0)));
    addLabel('RV', RV.c.clone().add(N.clone().multiplyScalar(0.55)).add(new THREE.Vector3(0, -0.1, 0.2))); addLabel('LV', APEX.clone().add(new THREE.Vector3(0.4, 0.3, 0)));
    addLabel('Aorta', P(0.25, -1.8, -0.1), '#ff9aa5'); addLabel('Pulm. trunk', P(0.82, -1.28, 0.38), '#a9abff');
    const realLabels = new THREE.Group(); labels.add(realLabels);
    real.labels.forEach(l => { const sp = labelSprite(l.text, l.text === 'SVC' || l.text === 'IVC' || l.text === 'Pulm. artery' ? '#a9b4ff' : '#ff9aa5', 0.14); sp.position.copy(l.at); realLabels.add(sp); });
    const corLabels = new THREE.Group(); scene.add(corLabels);
    const corLabel = (t: string, at: THREE.Vector3) => { const s = labelSprite(t, '#ffb199', 0.14); s.position.copy(at); corLabels.add(s); };
    corLabel('LAD', cor.lad[8].clone().add(new THREE.Vector3(0.05, 0, 0.25)));
    corLabel('RCA', cor.rca[3].clone().add(new THREE.Vector3(-0.25, -0.05, 0.2)));
    corLabel('LCx', cor.lcx[4].clone().add(new THREE.Vector3(0.3, 0.05, 0.1)));

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    let lastAxisKey = '';
    let lastTerr: ST_Territory = 'none';
    let camGoal: THREE.Vector3 | null = null;
    renderer.domElement.addEventListener('pointerdown', () => { camGoal = null; });
    const buildAxis = (dirP: Vec3 | null, label: string) => {
      leadGroup.clear();
      if (!dirP) return;
      const dir = fromPatient(dirP).normalize();
      const a = CENTRE.clone().add(dir.clone().multiplyScalar(-2.3)), b = CENTRE.clone().add(dir.clone().multiplyScalar(2.3));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineDashedMaterial({ color: '#7cc4ff', dashSize: 0.08, gapSize: 0.05, depthTest: false }));
      line.computeLineDistances(); line.renderOrder = 11; leadGroup.add(line);
      const plus = labelSprite(`+ ${label}`, '#7cc4ff', 0.2); plus.position.copy(b.clone().add(dir.clone().multiplyScalar(0.2))); leadGroup.add(plus);
      const eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#9fd4ff', depthTest: false, blending: THREE.AdditiveBlending, transparent: true }));
      eye.scale.set(0.42, 0.42, 1); eye.position.copy(b); eye.renderOrder = 11; leadGroup.add(eye);
    };

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(es => { visible = es[0]?.isIntersecting ?? true; }, { threshold: 0 });
    io.observe(el);
    const u = heartMat.uniforms;
    const white = new THREE.Color('#fff6c8');

    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!visible) return;
      const o = opts.current;
      const t = clock.now();
      const act = o.model.activation(t);
      const time = performance.now() / 1000;
      const morph = o.model.morph;
      const xray = o.view === 'xray';
      u.uMode.value = xray ? 0 : 1; u.uTime.value = time;
      heartMat.depthWrite = !xray; heartMat.transparent = xray;
      vesselMats.forEach(m => { m.opacity = 0.45; m.depthWrite = false; });
      const useModel = !xray && sculpted.ready;
      vessels.visible = xray; real.group.visible = !xray && !useModel; realLabels.visible = !xray && !useModel; heart.visible = !useModel; sculpted.group.visible = useModel;
      corTubes.forEach(m => (m.visible = xray));
      renderer.toneMapping = xray ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
      bloom.strength = xray ? 0.8 : 0.22;
      ambient.intensity = xray ? 0.55 : 0.12; dl.intensity = xray ? 1.6 : useModel ? 2.0 : 2.6; rimLight.intensity = xray ? 0 : useModel ? 0.9 : 1.6;
      renderer.toneMappingExposure = useModel ? 0.92 : 1.0;
      camera.updateMatrixWorld();
      u.uL1.value.set(0.45, 0.65, 0.62).normalize().applyQuaternion(camera.quaternion);
      u.uL2.value.set(-0.6, 0.3, -0.75).normalize().applyQuaternion(camera.quaternion);
      u.uL3.value.set(-0.7, -0.25, 0.65).normalize().applyQuaternion(camera.quaternion);
      u.uUp.value.set(0, 1, 0).applyQuaternion(camera.quaternion);
      conduction.visible = xray;
      controls.autoRotate = o.autoRotate;

      const axisDir = o.axis ? o.axis.dir : o.lead ? LEAD_AXIS[o.lead] : null;
      const axisKey = axisDir ? axisDir.map(v => v.toFixed(3)).join(',') + (o.axis?.label ?? o.lead) : '';
      if (axisKey !== lastAxisKey) { buildAxis(axisDir, o.axis?.label ?? o.lead ?? ''); lastAxisKey = axisKey; }
      labels.visible = o.showLabels && !(!xray && sculpted.ready); cLabels.visible = xray; modelLabels.visible = o.showLabels && !xray && sculpted.ready;

      // coronaries and injury territory
      const terr = morph.stTerritory;
      const showCor = o.coronaries === true || (o.coronaries === 'auto' && terr !== 'none');
      coronaryGroup.visible = showCor; corLabels.visible = (xray ? showCor : !sculpted.ready) && o.showLabels; cLabels.visible = xray && !showCor;
      const culprits = CULPRIT[terr] ?? [];
      const blocked = new Set<ArteryKey>(culprits);
      if (culprits.includes('lm')) { blocked.add('lad'); blocked.add('lcx'); blocked.add('diag'); blocked.add('om'); }
      (Object.keys(corParts) as ArteryKey[]).forEach(k => {
        const isCulprit = culprits.includes(k), down = blocked.has(k) && !isCulprit;
        corParts[k].prox.color.set(down ? '#4a2a33' : '#ff6a4a');
        corParts[k].dist.color.set(isCulprit || down ? '#4a2a33' : '#ff6a4a');
        real.arteries[k].prox.color.set(down ? ARTERY_DEAD : ARTERY_RED);
        real.arteries[k].dist.color.set(isCulprit || down ? ARTERY_DEAD : ARTERY_RED);
      });
      const beat = 0.75 + 0.25 * Math.max(0, Math.sin(time * 6.5));
      flowDots.forEach(fd => {
        const isCulprit = culprits.includes(fd.k), down = blocked.has(fd.k) && !isCulprit;
        let pos = (fd.off + time * (fd.k === 'lm' ? 0.5 : 0.28)) % 1;
        if (down || useModel) { fd.s.visible = false; return; }
        if (isCulprit && pos > OCC[fd.k]) pos = OCC[fd.k] - 0.015 - fd.off * 0.04; // flow stops at the clot
        fd.s.visible = true; fd.s.position.copy(corCurves[fd.k].getPointAt(Math.max(0, pos)));
        fd.s.scale.setScalar(0.1 * beat);
      });
      occlusion.visible = culprits.length > 0; blockLabel.visible = culprits.length > 0;
      if (culprits.length) {
        const k0 = culprits[0], at = corCurves[k0].getPointAt(OCC[k0]);
        if (useModel) at.copy(onModel(at));
        occlusion.position.copy(at); occHalo.scale.setScalar(0.3 + 0.08 * Math.sin(time * 5));
        blockLabel.position.copy(at.clone().add(at.clone().sub(CENTRE).normalize().multiplyScalar(0.32)));
        const names: Record<ArteryKey, string> = { lad: 'LAD', rca: 'RCA', lcx: 'LCx', lm: 'Left main', diag: 'Diagonal', om: 'Obtuse marginal' };
        if (blockLabel.userData.k !== k0) {
          const fresh = labelSprite(`Blocked ${names[k0]}`, '#ffb3c0', 0.15);
          blockLabel.material.map?.dispose(); blockLabel.material.map = fresh.material.map; blockLabel.scale.copy(fresh.scale); blockLabel.userData.k = k0; fresh.material.dispose();
        }
      }
      // turn to face the injured wall when the territory changes
      if (terr !== lastTerr) {
        lastTerr = terr;
        const view: Partial<Record<ST_Territory, [number, number, number]>> = { inferior: [0.5, -2.3, 5.2], posterior: [1.2, 0.6, -5.8], lateral: [5.0, 0.4, 2.6], highLateral: [4.6, 2.2, 3.0], anterior: [0.6, 0.6, 5.9], anteroseptal: [-0.6, 0.8, 5.9], avr: [0.2, 2.6, 5.4] };
        const v = view[terr]; if (v) camGoal = new THREE.Vector3(...v);
      }
      if (camGoal) {
        const goal = camGoal.clone().normalize().multiplyScalar(camera.position.distanceTo(controls.target)).add(controls.target);
        camera.position.lerp(goal, 0.06);
        if (camera.position.distanceTo(goal) < 0.02) camGoal = null;
      }
      u.uTerr.value = terr !== 'none' && morph.stMv > 0 ? 1 : 0;
      if (terr !== 'none') u.uTerrDir.value.copy(fromPatient(TERRITORY_VEC[terr]).normalize());

      Object.values(paths).forEach(p => p.mat.color.copy(p.base));
      const lit = (k: string, on: number) => { const p = paths[k]; if (p) p.mat.color.copy(p.base).lerp(white, Math.max(0, Math.min(1, on))); };
      sparks.forEach(s => (s.visible = false));
      let si = 0;
      const put = (pos: THREE.Vector3, scale = 0.28) => { const s = sparks[si++]; if (!s || !xray) return; s.visible = true; s.position.copy(pos); s.scale.set(scale, scale, 1); };

      // atria
      u.uAChaos.value = act.atrialChaos > 0 && act.flutterPhase === null ? 1 : 0;
      u.uAtr.value = act.atria ?? -1; u.uSA.value.copy(SA); u.uAtrMax.value = 1.75;
      if (act.atria !== null) {
        lit('internodal', 1 - act.atria); lit('bachmann', 1 - act.atria);
        put(paths.internodal.curve.getPoint(Math.min(1, act.atria * 1.1)));
        put(paths.bachmann.curve.getPoint(Math.min(1, act.atria * 1.2)));
      }
      saNode.scale.setScalar(act.atria !== null && act.atria < 0.25 ? 1.7 : 1 + 0.08 * Math.sin(time * 3));
      if (act.flutterPhase !== null) {
        const p2 = flutterCurve.getPoint(1 - act.flutterPhase);
        const pos = flutterCentre.clone().add(new THREE.Vector3(p2.x, p2.y, 0));
        put(pos, 0.36);
        for (let k = 1; k < 5; k++) { const q = flutterCurve.getPoint((1 - act.flutterPhase + k * 0.04) % 1); put(flutterCentre.clone().add(new THREE.Vector3(q.x, q.y, 0)), 0.3 - k * 0.05); }
        u.uAtr.value = 0.35; u.uSA.value.copy(pos); u.uAtrMax.value = 1.0;
      }

      // AV node
      const avMat = avNode.material as THREE.MeshBasicMaterial;
      avMat.color.set(act.blocked ? '#ff4d5a' : act.av !== null ? '#fff2b0' : '#f0b429');
      avNode.scale.setScalar(act.blocked ? 1.7 + 0.3 * Math.sin(time * 30) : act.av !== null ? 1.4 : 1);
      if (act.av !== null) {
        if (act.av < 0.75) put(AVN, 0.22 + 0.1 * Math.sin(time * 20));
        else { lit('his', 1); put(paths.his.curve.getPoint((act.av - 0.75) / 0.25)); }
      }

      // ventricles: entry sites depend on conduction
      u.uVChaos.value = act.ventChaos;
      const O = u.uO.value as THREE.Vector3[], D = u.uD.value as number[];
      if (act.vent !== null) {
        const v = act.vent;
        for (let i = 0; i < 4; i++) D[i] = 99;
        if (act.ventOrigin === 'normal' || act.ventOrigin === 'junctional') {
          const sites: [THREE.Vector3, number][] = [];
          if (morph.bbb !== 'lbbb') { sites.push([onLV(0.42, 0.1, 0.9), 0.0], [onLV(0.85, 2.6, 0.9), 0.12], [onLV(0.8, -2.2, 0.9), 0.14]); }
          if (morph.bbb !== 'rbbb') sites.push([RV.c.clone().add(U.clone().multiplyScalar(0.3)), 0.08]);
          if (morph.bbb === 'lbbb' && sites.length === 0) sites.push([RV.c, 0]);
          sites.slice(0, 4).forEach(([p, d], i) => { O[i].copy(p); D[i] = d; });
          u.uVScale.value = morph.bbb === 'lbbb' || morph.bbb === 'rbbb' ? 0.45 : 0.42;
          if (morph.bbb !== 'lbbb') { lit('lbb', 1 - v); lit('lafb', 1 - v); lit('lpfb', 1 - v); purk.forEach(k => lit(k, 1 - v)); }
          if (morph.bbb !== 'rbbb') lit('rbb', 1 - v);
          if (v < 0.5 && morph.bbb !== 'lbbb') { put(paths.lbb.curve.getPoint(Math.min(1, v * 3))); put(paths.lafb.curve.getPoint(Math.min(1, Math.max(0, v * 3 - 0.6)))); put(paths.lpfb.curve.getPoint(Math.min(1, Math.max(0, v * 3 - 0.6)))); }
          if (v < 0.5 && morph.bbb !== 'rbbb') put(paths.rbb.curve.getPoint(Math.min(1, v * 2.5)));
        } else {
          const focus = act.ventOrigin === 'lv' ? onLV(0.6, 2.4, 1) : act.ventOrigin === 'paced' ? RV.c.clone().add(U.clone().multiplyScalar(0.6)) : RV.c.clone().add(U.clone().multiplyScalar(-0.5));
          O[0].copy(focus); D[0] = 0; u.uVScale.value = 0.36;
          if (v < 0.3) put(focus, 0.42);
        }
        u.uVent.value = v; u.uRepol.value = -1;
      } else if (act.repol !== null) {
        // keep the last activation map so repolarisation follows the reverse order
        if (D.every(d => d > 50)) { O[0].copy(onLV(0.42, 0.1, 0.9)); D[0] = 0; O[1].copy(RV.c); D[1] = 0.08; }
        u.uVent.value = 1.2; u.uRepol.value = act.repol;
      } else { u.uVent.value = -1; u.uRepol.value = -1; }

      // mechanics: atrial kick, then ventricular systole during ST/T
      const atrSys = act.atria !== null ? Math.sin(Math.min(1, act.atria) * Math.PI) : act.av !== null ? Math.sin((0.5 + act.av * 0.5) * Math.PI) * 0.6 : 0;
      const ventSys = act.ventChaos > 0 ? 0.08 * (0.5 + 0.5 * Math.sin(time * 40)) : act.repol !== null ? Math.sin(Math.min(1, act.repol * 1.05) * Math.PI) : act.vent !== null ? act.vent * 0.15 : 0;
      u.uAtrSys.value = act.atrialChaos > 0 ? 0.02 * Math.sin(time * 50) : atrSys * 0.1;
      u.uVentSys.value = ventSys * 0.13;
      real.uniforms.uAtrSys.value = u.uAtrSys.value; real.uniforms.uVentSys.value = u.uVentSys.value;

      // vector
      const vec = fromPatient(o.model.vector(t));
      const len = vec.length();
      arrow.visible = o.showVector && len > 0.02;
      if (arrow.visible) { arrow.setDirection(vec.clone().normalize()); arrow.setLength(Math.min(2.4, 0.2 + len * 1.5), 0.16, 0.1); }
      if (o.showVector && o.showLoop) {
        if (len > 0.06) { loopPts.push(CENTRE.clone().add(vec.clone().normalize().multiplyScalar(Math.min(2.4, 0.2 + len * 1.5)))); if (loopPts.length > LOOP) loopPts.shift(); }
        for (let i = 0; i < LOOP; i++) {
          const p = loopPts[Math.min(i, loopPts.length - 1)] ?? CENTRE;
          loopPos.set([p.x, p.y, p.z], i * 3);
          const f = i / LOOP; loopCol.set([1 * f, 0.9 * f, 0.5 * f], i * 3);
        }
        loopGeo.attributes.position.needsUpdate = true; loopGeo.attributes.color.needsUpdate = true;
        loopPtsObj.visible = true;
      } else loopPtsObj.visible = false;

      if (phaseRef.current) {
        const txt = act.ventChaos > 0 ? 'Chaotic ventricular activity: no co-ordinated contraction'
          : act.blocked ? 'Impulse blocked at the AV node: no QRS follows'
            : act.vent !== null ? (act.ventOrigin === 'normal' || act.ventOrigin === 'junctional' ? 'Ventricles depolarise → QRS' : 'Ectopic ventricular focus → broad QRS')
              : act.atria !== null ? 'Atria depolarise → P wave'
                : act.av !== null ? 'Delay in the AV node → PR segment'
                  : act.repol !== null ? 'Ventricles contract and repolarise → ST and T'
                    : act.atrialChaos > 0 ? (act.flutterPhase !== null ? 'Flutter circuit spinning in the right atrium' : 'Atria fibrillating: no organised P wave') : 'Diastole: ventricles filling';
        if (phaseRef.current.textContent !== txt) phaseRef.current.textContent = txt;
      }

      controls.update();
      composer.render();
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); controls.dispose();
      scene.traverse(obj => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && mesh.geometry !== geo) mesh.geometry.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach(x => x.dispose()); else mat?.dispose?.();
      });
      composer.dispose(); envTex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [clock]);

  if (failed) return <div className="heart3d" style={{ display: 'grid', placeItems: 'center', color: '#ccd' }}><p className="small">The 3D view needs WebGL, which isn't available in this browser.</p></div>;
  return (
    <div className={`heart3d${compact ? ' compact' : ''}`} ref={mount} style={height ? { height, aspectRatio: 'auto' } : undefined} aria-label="Interactive 3D heart showing the conduction system in time with the ECG. Drag to rotate.">
      {caption && <div className="phase" ref={phaseRef} aria-live="off" />}
      {view === 'muscle' && modelOn && <a className="model-credit" href="https://sketchfab.com/3d-models/realistic-human-heart-3f8072336ce94d18b3d0d055a1ece089" target="_blank" rel="noreferrer">Heart model: neshallads, CC BY 4.0</a>}
      {!viewProp && (
        <div className="view-toggle" role="group" aria-label="3D view">
          <button aria-pressed={view === 'xray'} onClick={() => setView('xray')}>X-ray</button>
          <button aria-pressed={view === 'muscle'} onClick={() => setView('muscle')}>Anatomy</button>
        </div>
      )}
      {!compact && (
        <div className="legend">
          {view === 'xray' && <><span><i style={{ background: '#ffd166' }} />SA/AV node</span>
            <span><i style={{ background: '#3fb7d9' }} />Left bundle</span>
            <span><i style={{ background: '#5bd08a' }} />Right bundle</span></>}
          <span><i style={{ background: '#ffb84d' }} />Depolarising</span>
          <span><i style={{ background: '#40d9f0' }} />Repolarising</span>
          {model.morph.stTerritory !== 'none' && <span><i style={{ background: '#c43cff' }} />Injured territory</span>}
          {showVector && <span><i style={{ background: '#fff1a8' }} />Heart vector</span>}
        </div>
      )}
    </div>
  );
}
