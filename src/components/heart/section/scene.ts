// Four-chamber section of the heart with the conduction system, rendered with plain three.js.
// Geometry, ambient occlusion, the cut-face distance field and the laid conduction paths are all baked by
// scripts/heart-section/build.ts. This module only decodes them and draws; it owns no timer. The caller passes
// `tau` every frame (see tauFromActivation), which comes from EcgModel.activation(clock.now()).
//
// Frame: BodyParts3D millimetres (x = patient's left, -y = anterior, z = superior). The front half (y < CUT) is
// clipped away and the cut face is drawn as a textured cap from the baked signed distance field.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Activation } from '../../../ecg/model';

type Role = 'myo' | 'atrium' | 'valve' | 'pap' | 'art' | 'vein' | 'aorta' | 'venous' | 'pv';
interface MeshRec { count: number; indices: number; lo: number[]; size: number[]; vb: [number, number]; ib: [number, number] }
interface PathRec { id: string; kind: string; w: number; pts: number[]; t: number[]; fade: number[] }
export interface SectionData {
  cut: number; tris: number;
  meshes: Record<Role, MeshRec>;
  sdf: { range: [number, number]; w: number; h: number; x0: number; x1: number; z0: number; z1: number; unitMm: number };
  conduction: { paths: PathRec[]; nodes: { SA: number[]; AVN: number[] }; anchors: Record<string, number[]> };
  credit: string;
}

// ------------------------------------------------------------------ ECG phase -> conduction time
// tau: 0..1 atrial depolarisation (P), 1..2 AV conduction (PR), 2..3 ventricular depolarisation (QRS),
// 3..4 repolarisation (ST-T, the paths fade), -1 diastole (nothing conducting).
export function tauFromActivation(a: Activation): { tau: number; fade: number; step: Step } {
  if (a.vent !== null) return { tau: 2 + a.vent * 0.95, fade: 1, step: 4 };
  if (a.atria !== null) return { tau: Math.min(0.999, a.atria), fade: 1, step: a.atria < 0.1 ? 1 : 2 };
  if (a.av !== null) return { tau: 1 + a.av, fade: 1, step: 3 };
  if (a.repol !== null) return { tau: 3 + a.repol, fade: 1 - 0.9 * Math.min(1, a.repol * 1.2), step: 5 };
  return { tau: -1, fade: 0, step: 0 };
}
export type Step = 0 | 1 | 2 | 3 | 4 | 5;

// ------------------------------------------------------------------ loading
export async function loadSectionData(base: string): Promise<{ data: SectionData; bin: ArrayBuffer }> {
  const [json, b64] = await Promise.all([
    fetch(base + 'section.json').then(r => { if (!r.ok) throw new Error('section.json'); return r.json() as Promise<SectionData>; }),
    fetch(base + 'section_buffer.txt').then(r => { if (!r.ok) throw new Error('section_buffer'); return r.text(); }),
  ]);
  const gz = Uint8Array.from(atob(b64.trim()), c => c.charCodeAt(0));
  const bin = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return { data: json, bin };
}

function decodeMesh(rec: MeshRec, bin: ArrayBuffer): THREE.BufferGeometry {
  const vb = new Uint8Array(rec.count * 8), ib = new Uint8Array(rec.indices * 4);
  MeshoptDecoder.decodeVertexBuffer(vb, rec.count, 8, new Uint8Array(bin, rec.vb[0], rec.vb[1]));
  MeshoptDecoder.decodeIndexBuffer(ib, rec.indices, 4, new Uint8Array(bin, rec.ib[0], rec.ib[1]));
  const q = new Uint16Array(vb.buffer), pos = new Float32Array(rec.count * 3), col = new Float32Array(rec.count * 3);
  for (let i = 0; i < rec.count; i++) {
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = rec.lo[k] + (q[i * 4 + k] / 65535) * rec.size[k];
    const ao = q[i * 4 + 3] / 65535, c = 0.3 + 0.7 * Math.pow(ao, 1.2);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(ib.buffer), 1));
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ procedural textures
function rng(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
function fibreTex(base: string, light: string, dark: string, seed: number, size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d')!;
  const r = rng(seed); x.fillStyle = base; x.fillRect(0, 0, size, size);
  for (let i = 0; i < 2400; i++) {
    const y = r() * size, x0 = r() * size, len = 60 + r() * 240, a = (r() - 0.5) * 0.35;
    x.strokeStyle = r() < 0.5 ? light : dark; x.globalAlpha = 0.04 + r() * 0.1; x.lineWidth = 1 + r() * 3;
    x.beginPath(); x.moveTo(x0, y); x.bezierCurveTo(x0 + len * 0.3, y + a * 40, x0 + len * 0.7, y - a * 40, x0 + len, y + a * 60); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function bumpTex(seed: number, size = 512) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d')!;
  const r = rng(seed); x.fillStyle = '#202020'; x.fillRect(0, 0, size, size); x.lineCap = 'round';
  const P = Array.from({ length: 160 }, () => [r() * size, r() * size]);
  for (const a of P) {
    const near = P.filter(b => b !== a).sort((u, v) => Math.hypot(u[0] - a[0], u[1] - a[1]) - Math.hypot(v[0] - a[0], v[1] - a[1])).slice(0, 3);
    for (const b of near) { const g = 150 + Math.round(r() * 100); x.strokeStyle = `rgb(${g},${g},${g})`; x.lineWidth = 3 + r() * 8; x.beginPath(); x.moveTo(a[0], a[1]); x.quadraticCurveTo((a[0] + b[0]) / 2 + (r() - .5) * 20, (a[1] + b[1]) / 2 + (r() - .5) * 20, b[0], b[1]); x.stroke(); }
  }
  x.filter = 'blur(3px)'; x.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function boxUV(g: THREE.BufferGeometry, scale = 0.02) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v; if (ax >= ay && ax >= az) { u = p.getY(i); v = p.getZ(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale * 3;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// value noise for the cut-face texture
function makeNoise(seed: number) {
  const r = rng(seed), N = 256, perm = new Uint8Array(N * 2), val = new Float32Array(N);
  for (let i = 0; i < N; i++) { perm[i] = i; val[i] = r(); }
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < N; i++) perm[N + i] = perm[i];
  const sm = (t: number) => t * t * (3 - 2 * t);
  const n2 = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const a = val[perm[X + perm[Y]]], b = val[perm[X + 1 + perm[Y]]], c = val[perm[X + perm[Y + 1]]], d = val[perm[X + 1 + perm[Y + 1]]];
    const u = sm(xf), v = sm(yf); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x: number, y: number, oct = 3) => { let s = 0, amp = 0.5, f = 1, norm = 0; for (let o = 0; o < oct; o++) { s += n2(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; } return s / norm; };
}

// The cut face: wet myocardium. Fibres run parallel to the wall (isolines of the distance to the wall
// surface), the endocardial/epicardial rim is darker with a thin glossy lining, and the atrial wall is paler.
function capTextures(data: SectionData, bin: ArrayBuffer) {
  const S = data.sdf, src = new Uint8Array(bin, S.range[0], S.range[1]);
  const W = 1024, H = Math.round(W * S.h / S.w), mmPerPx = (S.x1 - S.x0) / W;
  const sample = (fx: number, fy: number, ch: number) => {     // bilinear in SDF texels
    const x = Math.min(S.w - 1.001, Math.max(0, fx)), y = Math.min(S.h - 1.001, Math.max(0, fy));
    const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0;
    const at = (i: number, j: number) => src[(j * S.w + i) * 2 + ch];
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  };
  const noise = makeNoise(7), noise2 = makeNoise(19);
  const cc = document.createElement('canvas'); cc.width = W; cc.height = H;
  const bc = document.createElement('canvas'); bc.width = W; bc.height = H;
  const ci = cc.getContext('2d')!.createImageData(W, H), bi = bc.getContext('2d')!.createImageData(W, H);
  const myoA = [150, 34, 30], myoB = [196, 70, 56], atrA = [170, 58, 50], atrB = [214, 104, 88];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const fx = (i + 0.5) / W * S.w - 0.5, fy = (j + 0.5) / H * S.h - 0.5;
    const d = (sample(fx, fy, 0) - 128) * S.unitMm;                    // mm, + inside the wall
    const k = (j * W + i) * 4;
    const alpha = Math.max(0, Math.min(1, 0.5 + d / (mmPerPx * 1.2)));
    if (alpha <= 0) { ci.data[k + 3] = 0; continue; }
    const role = sample(fx, fy, 1), atr = role > 90 && role < 200 ? 1 : 0;
    const xm = S.x0 + i * mmPerPx, zm = S.z1 - j * mmPerPx;
    const dd = Math.max(0, d);
    // fibre stripes follow the wall: phase from the wall distance, warped by low-frequency noise
    const warp = noise(xm * 0.06, zm * 0.06, 2) * 3.2;
    const stripe = noise2(dd * 1.5 + warp, (xm + zm) * 0.16, 3);
    const fine = noise2(dd * 7.5 + warp * 2, (xm - zm) * 0.25, 2);
    const mott = noise(xm * 0.18 + 40, zm * 0.18, 3);
    let t = 0.48 + (stripe - 0.5) * 0.55 + (fine - 0.5) * 0.3 + (mott - 0.5) * 0.55 + (noise2(xm * 1.7, zm * 1.7, 1) - 0.5) * 0.18;
    t = Math.max(0, Math.min(1, t));
    const A = atr ? atrA : myoA, B = atr ? atrB : myoB;
    let r = A[0] + (B[0] - A[0]) * t, g = A[1] + (B[1] - A[1]) * t, b = A[2] + (B[2] - A[2]) * t;
    const rim = Math.exp(-dd / 0.9), lining = Math.exp(-dd / 0.22);
    const dark = 1 - 0.38 * rim;
    r = r * dark + 70 * lining; g = g * dark + 40 * lining; b = b * dark + 38 * lining;
    ci.data[k] = Math.min(255, r); ci.data[k + 1] = Math.min(255, g); ci.data[k + 2] = Math.min(255, b);
    ci.data[k + 3] = Math.round(alpha * 255);
    const h = 110 + (stripe - 0.5) * 120 + (fine - 0.5) * 60 - rim * 40;
    bi.data[k] = bi.data[k + 1] = bi.data[k + 2] = Math.max(0, Math.min(255, h)); bi.data[k + 3] = 255;
  }
  cc.getContext('2d')!.putImageData(ci, 0, 0); bc.getContext('2d')!.putImageData(bi, 0, 0);
  const map = new THREE.CanvasTexture(cc); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const bump = new THREE.CanvasTexture(bc);
  return { map, bump };
}

// ------------------------------------------------------------------ conduction geometry + shader
const CONDUCTION_VERT = /* glsl */`
  attribute float aT; attribute float aFade; attribute float aMain;
  varying float vT; varying float vFade; varying float vMain; varying vec3 vN; varying vec3 vV;
  void main() {
    vT = aT; vFade = aFade; vMain = aMain;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const CONDUCTION_FRAG = /* glsl */`
  uniform float uTau; uniform float uFade; uniform float uHalo; uniform float uIdle;
  varying float vT; varying float vFade; varying float vMain; varying vec3 vN; varying vec3 vV;
  void main() {
    float dt = uTau - vT;
    float lit = step(0.0, dt) * step(-0.5, uTau);
    float head = lit * exp(-dt * 26.0);
    float after = lit * mix(1.0, 0.5, smoothstep(0.0, 0.7, dt)) * uFade;
    vec3 dim = vec3(0.62, 0.36, 0.08) * uIdle;
    vec3 gold = vec3(1.0, 0.70, 0.22);
    vec3 hot = vec3(1.0, 0.97, 0.85);
    float rim = pow(abs(dot(vN, vV)), 1.2);
    if (uHalo > 0.5) {
      float a = (head * 1.1 + after * 0.42 * vMain + 0.06 * uIdle * vMain) * vFade * rim;
      gl_FragColor = vec4(mix(gold, hot, head) * a, a);
    } else {
      vec3 c = mix(dim, gold * 1.25, clamp(after, 0.0, 1.0));
      c = mix(c, hot, clamp(head * 1.2, 0.0, 1.0));
      c *= 0.65 + 0.35 * rim;
      gl_FragColor = vec4(c, mix(0.35, 1.0, max(after, head)) * vFade);
    }
  }`;

function buildConduction(paths: PathRec[], halo: boolean): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], aT: number[] = [], aFade: number[] = [], aMain: number[] = [], idx: number[] = [];
  for (const p of paths) {
    const pts: THREE.Vector3[] = []; for (let i = 0; i < p.pts.length; i += 3) pts.push(new THREE.Vector3(p.pts[i], p.pts[i + 1], p.pts[i + 2]));
    if (pts.length < 2) continue;
    const twig = p.kind === 'twig';
    if (halo && twig && p.w < 0.25) continue;   // finest fibres get no halo (draw cost on phones)
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const seg = Math.max(4, Math.min(140, Math.round(curve.getLength() * 1.4))), rad = twig ? 4 : 8;
    const r0 = twig ? (halo ? 0.9 : 0.26 + p.w * 1.1) : p.w * (halo ? 2.6 : 0.72);
    const tube = new THREE.TubeGeometry(curve, seg, r0, rad, false);
    const P = tube.attributes.position, N = tube.attributes.normal, base = pos.length / 3;
    const lerpArr = (arr: number[], u: number) => { const f = u * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(f)); return arr[i] + (arr[i + 1] - arr[i]) * (f - i); };
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, c = curve.getPointAt(u), taper = twig ? 1 - 0.65 * u : 1;
      const tt = lerpArr(p.t, u), ff = lerpArr(p.fade, u);
      for (let j = 0; j <= rad; j++) {
        const k = i * (rad + 1) + j;
        const x = P.getX(k), y = P.getY(k), z = P.getZ(k);
        pos.push(c.x + (x - c.x) * taper, c.y + (y - c.y) * taper, c.z + (z - c.z) * taper);
        nor.push(N.getX(k), N.getY(k), N.getZ(k)); aT.push(tt); aFade.push(ff); aMain.push(twig ? 0.35 : 1);
      }
    }
    const ix = tube.index!.array; for (let i = 0; i < ix.length; i++) idx.push(base + ix[i]);
    tube.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1)); g.setAttribute('aFade', new THREE.Float32BufferAttribute(aFade, 1)); g.setAttribute('aMain', new THREE.Float32BufferAttribute(aMain, 1));
  g.setIndex(idx);
  return g;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.18, 'rgba(255,220,120,.85)'); g.addColorStop(0.5, 'rgba(255,150,40,.22)'); g.addColorStop(1, 'rgba(255,120,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}

// ------------------------------------------------------------------ the scene
export interface SectionScene {
  setSize(w: number, h: number): void;
  frame(tau: number, fade: number, timeS: number): void;
  project(anchor: string): { x: number; y: number } | null;
  readonly info: { calls: number; triangles: number };
  dispose(): void;
}
export interface SectionOptions { reducedMotion: boolean; coarse: boolean }

export function createSectionScene(canvasHost: HTMLElement, data: SectionData, bin: ArrayBuffer, opts: SectionOptions): SectionScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(opts.coarse ? Math.min(1.5, devicePixelRatio) : Math.min(2, devicePixelRatio));
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvasHost.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  const envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  scene.environment = envTex; scene.environmentIntensity = 0.5;
  const bg = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!; const g = x.createRadialGradient(240, 220, 20, 256, 256, 380); g.addColorStop(0, '#2b3546'); g.addColorStop(0.55, '#121823'); g.addColorStop(1, '#05070b'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  scene.background = bg;

  const CUT = data.cut;
  const target = new THREE.Vector3(22, CUT, 1238);
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 3000);
  camera.up.set(0, 0, 1);
  const DIST = 300;
  camera.position.set(target.x, target.y - DIST, target.z + DIST * 0.12);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target); controls.enablePan = false; controls.enableZoom = false; controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minAzimuthAngle = -0.45; controls.maxAzimuthAngle = 0.45;
  controls.minPolarAngle = Math.PI / 2 - 0.4; controls.maxPolarAngle = Math.PI / 2 + 0.2;
  controls.update();
  // OrbitControls measures azimuth around camera.up (z); rest pose = straight at the cut face
  let userTouched = false; controls.addEventListener('start', () => { userTouched = true; });

  const key = new THREE.DirectionalLight('#fff1e6', 2.5); key.position.set(-150, -400, 1500); scene.add(key);
  const rim = new THREE.DirectionalLight('#9fb8ff', 1.0); rim.position.set(300, 200, 1400); scene.add(rim);
  const fill = new THREE.DirectionalLight('#ffd2c0', 0.75); fill.position.set(200, -300, 1100); scene.add(fill);
  const inner = new THREE.DirectionalLight('#ffe6da', 0.9); inner.position.set(20, -500, 1240); scene.add(inner);  // light into the opened chambers
  scene.add(new THREE.HemisphereLight('#ffe9e0', '#2a1418', 0.45));

  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CUT); const clip = [plane];
  const muscleMap = fibreTex('#b3372c', '#e86f55', '#6e1418', 3);
  const bump = bumpTex(5);
  const mk = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ vertexColors: true, clippingPlanes: clip, ...p });
  const vesselClip = [plane, new THREE.Plane(new THREE.Vector3(0, 0, 1), -1171)];   // clean cut end of the IVC stub
  const mats: Record<Role, THREE.Material> = {
    myo: mk({ map: muscleMap, bumpMap: bump, bumpScale: 2.0, roughness: 0.42, clearcoat: 0.75, clearcoatRoughness: 0.26, sheen: 0.35, sheenColor: new THREE.Color('#ff7a60'), side: THREE.DoubleSide }),
    atrium: mk({ map: muscleMap, bumpMap: bump, bumpScale: 1.2, color: '#ffd8cf', roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.4, sheenColor: new THREE.Color('#ff8a70'), side: THREE.DoubleSide }),
    pap: mk({ map: muscleMap, color: '#ffd0c4', roughness: 0.4, clearcoat: 0.7, side: THREE.DoubleSide }),
    valve: mk({ color: '#f3e6da', roughness: 0.36, clearcoat: 0.85, clearcoatRoughness: 0.2, sheen: 0.3, sheenColor: new THREE.Color('#fff4ea'), side: THREE.DoubleSide }),
    art: mk({ color: '#c8262b', roughness: 0.3, clearcoat: 0.8 }),
    vein: mk({ color: '#3d4ea8', roughness: 0.3, clearcoat: 0.8 }),
    aorta: mk({ color: '#d0484c', roughness: 0.32, clearcoat: 0.8 }),
    venous: mk({ color: '#4a5cc0', roughness: 0.3, clearcoat: 0.85, clippingPlanes: vesselClip }),
    pv: mk({ color: '#d0484c', roughness: 0.32, clearcoat: 0.8 }),
  };
  let tris = 0;
  for (const role of Object.keys(data.meshes) as Role[]) {
    const geo = decodeMesh(data.meshes[role], bin);
    if (role === 'myo' || role === 'atrium' || role === 'pap') boxUV(geo);
    tris += data.meshes[role].indices / 3;
    const m = new THREE.Mesh(geo, mats[role]); scene.add(m);
    if (role === 'aorta' || role === 'venous' || role === 'pv') {   // a cut vessel shows its dark lumen
      (mats[role] as THREE.MeshPhysicalMaterial).side = THREE.FrontSide;
      const lumen = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: role === 'venous' ? '#161c3c' : '#3a0b12', roughness: 0.55, side: THREE.BackSide, clippingPlanes: role === 'venous' ? vesselClip : clip, vertexColors: true }));
      scene.add(lumen);
    }
  }

  // cut face
  const S = data.sdf, cap = capTextures(data, bin);
  const capGeo = new THREE.PlaneGeometry(S.x1 - S.x0, S.z1 - S.z0); capGeo.rotateX(Math.PI / 2);  // in the x-z plane, normal -y
  const capMat = new THREE.MeshPhysicalMaterial({ map: cap.map, bumpMap: cap.bump, bumpScale: 1.4, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.32, sheen: 0.25, sheenColor: new THREE.Color('#ff8f78'), alphaTest: 0.5, alphaToCoverage: true });
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.set((S.x0 + S.x1) / 2, CUT - 0.03, (S.z0 + S.z1) / 2);
  scene.add(capMesh);

  // conduction: one merged core + one merged halo, driven by a single uniform
  const uniforms = { uTau: { value: -1 }, uFade: { value: 0 }, uHalo: { value: 0 }, uIdle: { value: 1 } };
  const coreMat = new THREE.ShaderMaterial({ uniforms, vertexShader: CONDUCTION_VERT, fragmentShader: CONDUCTION_FRAG, transparent: true, depthWrite: true });
  const haloU = { ...uniforms, uHalo: { value: 1 } };
  const haloMat = new THREE.ShaderMaterial({ uniforms: haloU, vertexShader: CONDUCTION_VERT, fragmentShader: CONDUCTION_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const core = new THREE.Mesh(buildConduction(data.conduction.paths, false), coreMat); core.renderOrder = 10; scene.add(core);
  const halo = new THREE.Mesh(buildConduction(data.conduction.paths, true), haloMat); halo.renderOrder = 11; scene.add(halo);
  tris += (core.geometry.index!.count + halo.geometry.index!.count) / 3;

  // glowing nodes and the moving head of each main path
  const glowTex = glowTexture();
  const sprite = (s: number) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); sp.scale.setScalar(s); sp.renderOrder = 20; scene.add(sp); return sp; };
  const v3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
  const nodeMat = new THREE.MeshPhysicalMaterial({ color: '#ffcf6b', emissive: '#ffb02e', emissiveIntensity: 0.6, roughness: 0.3, clearcoat: 1 });
  const nodes = { SA: v3(data.conduction.nodes.SA), AVN: v3(data.conduction.nodes.AVN) };
  for (const [k, p] of Object.entries(nodes)) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), nodeMat); m.scale.set(k === 'SA' ? 2.4 : 2.0, 1.0, k === 'SA' ? 1.5 : 1.3); m.position.copy(p).add(new THREE.Vector3(0, -0.6, 0)); m.renderOrder = 12; scene.add(m);
  }
  const saGlow = sprite(14), avGlow = sprite(12);
  saGlow.position.copy(nodes.SA).add(new THREE.Vector3(0, -2, 0)); avGlow.position.copy(nodes.AVN).add(new THREE.Vector3(0, -2, 0));
  const mains = data.conduction.paths.filter(p => p.kind !== 'twig').map(p => {
    const pts: THREE.Vector3[] = []; for (let i = 0; i < p.pts.length; i += 3) pts.push(new THREE.Vector3(p.pts[i], p.pts[i + 1], p.pts[i + 2]));
    return { curve: new THREE.CatmullRomCurve3(pts, false, 'centripetal'), t0: p.t[0], t1: p.t[p.t.length - 1], spr: sprite(p.kind === 'purk' ? 10 : 12) };
  });

  const anchors: Record<string, THREE.Vector3> = {};
  for (const [k, a] of Object.entries(data.conduction.anchors)) anchors[k] = v3(a);
  anchors.SA = nodes.SA; anchors.AVN = nodes.AVN;
  Object.assign(anchors, {
    tricuspid: new THREE.Vector3(6, -118, 1222), mitral: new THREE.Vector3(36, -115, 1232), papillary: new THREE.Vector3(66, -122, 1203),
    RA: new THREE.Vector3(-22, CUT, 1246), RV: new THREE.Vector3(2, CUT, 1205), LA: new THREE.Vector3(44, CUT, 1252), LV: new THREE.Vector3(48, CUT, 1205),
  });

  let w = 1, h = 1;
  const tmp = new THREE.Vector3();
  return {
    setSize(W, H) { w = W; h = H; renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = W / H < 0.85 ? 36 : 30; camera.updateProjectionMatrix(); },
    frame(tau, fade, time) {
      if (!opts.reducedMotion && !userTouched) {   // gentle sway until the user takes over
        const az = Math.sin(time * 0.22) * 0.16, el = 0.1 + Math.sin(time * 0.17) * 0.04;
        camera.position.set(target.x + Math.sin(az) * DIST * Math.cos(el), target.y - Math.cos(az) * DIST * Math.cos(el), target.z + Math.sin(el) * DIST);
        camera.lookAt(target);
      } else controls.update();
      uniforms.uTau.value = tau; uniforms.uFade.value = fade;
      const pulse = opts.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 9);
      // SA node flares at the start of the P wave; the AV node glows through the PR pause
      const sa = tau >= 0 && tau < 1 ? Math.max(0.25, 1 - tau * 2.2) : 0.12;
      const av = tau >= 0.3 && tau < 2.05 ? (tau < 1 ? 0.35 + (tau - 0.3) * 0.7 : 0.75 * pulse + 0.25) : 0.12;
      (saGlow.material as THREE.SpriteMaterial).opacity = sa; saGlow.scale.setScalar(10 + sa * 12);
      (avGlow.material as THREE.SpriteMaterial).opacity = av; avGlow.scale.setScalar(9 + av * 9);
      nodeMat.emissiveIntensity = 0.5 + Math.max(sa, av) * 1.4;
      for (const m of mains) {
        const f = (tau - m.t0) / (m.t1 - m.t0), on = f > 0 && f < 1;
        const mat = m.spr.material as THREE.SpriteMaterial;
        mat.opacity = on ? 0.95 : 0;
        if (on) m.spr.position.copy(m.curve.getPointAt(Math.min(1, f))).add(tmp.set(0, -1.2, 0));
      }
      renderer.render(scene, camera);
    },
    project(name) {
      const a = anchors[name]; if (!a) return null;
      tmp.copy(a).project(camera);
      return { x: (tmp.x + 1) / 2 * w, y: (1 - tmp.y) / 2 * h };
    },
    get info() { return { calls: renderer.info.render.calls, triangles: tris }; },
    dispose() {
      controls.dispose();
      scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mt = m.material as THREE.Material | undefined; mt?.dispose?.(); });
      for (const t of [muscleMap, bump, cap.map, cap.bump, glowTex, bg, envTex]) t.dispose();
      renderer.dispose(); renderer.domElement.remove();
    },
  };
}
