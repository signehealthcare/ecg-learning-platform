// Procedural heart anatomy. The heart is described as a smooth union of chamber ellipsoids
// (a signed distance field), meshed once with marching cubes, then snapped to the exact surface.
// Everything is in three.js space: x = patient's left (viewer's right), y = superior, z = anterior.
import * as THREE from 'three';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const P = (x: number, y: number, z: number) => new THREE.Vector3(x, -y, z);

// ----- frame of the ventricles -----
export const BASE = P(0.05, -0.15, 0.0);
export const U = P(0.5, 0.72, 0.45).normalize();            // base → apex
const toRV = P(-1, 0, 0.7);
export const N = toRV.clone().sub(U.clone().multiplyScalar(toRV.dot(U))).normalize(); // LV → RV
const m0 = new THREE.Vector3().crossVectors(U, N).normalize();
export const MANT = m0.z > 0 ? m0 : m0.negate();             // anterior, perpendicular to the septum
export const APEX = BASE.clone().add(U.clone().multiplyScalar(1.62));
export const CENTRE = BASE.clone().add(U.clone().multiplyScalar(0.45));

interface Ellipsoid { c: THREE.Vector3; e: [THREE.Vector3, THREE.Vector3, THREE.Vector3]; r: [number, number, number] }
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const ell = (c: THREE.Vector3, r: [number, number, number], e: [THREE.Vector3, THREE.Vector3, THREE.Vector3] = [X, Y, Z]): Ellipsoid => ({ c, r, e });

export const LV = ell(BASE.clone().add(U.clone().multiplyScalar(0.68)), [0.6, 0.95, 0.6], [N, U, MANT]);
export const RV = ell(BASE.clone().add(U.clone().multiplyScalar(0.5)).add(N.clone().multiplyScalar(0.44)).add(MANT.clone().multiplyScalar(0.1)), [0.42, 0.8, 0.6], [N, U, MANT]);
/** Orthonormal frame from a primary axis a and a rough secondary axis b. */
const fr = (a: THREE.Vector3, b: THREE.Vector3): [THREE.Vector3, THREE.Vector3, THREE.Vector3] => {
  const e1 = a.clone().normalize(), e2 = b.clone().sub(e1.clone().multiplyScalar(b.dot(e1))).normalize();
  return [e1, e2, new THREE.Vector3().crossVectors(e1, e2)];
};
export const RA = ell(P(-0.63, -0.64, -0.02), [0.37, 0.5, 0.36]);
export const LA = ell(P(0.2, -0.72, -0.48), [0.52, 0.32, 0.36]);
// right auricle: a flattened ear lapping forward over the root of the aorta
const RAA = ell(P(-0.38, -0.94, 0.28), [0.27, 0.13, 0.17], fr(P(0.85, -0.3, 0.42), P(0.3, -0.95, 0)));
// left auricle: a tongue curling round the left side of the pulmonary trunk
const LAA = ell(P(0.7, -0.78, 0.08), [0.22, 0.1, 0.15], fr(P(0.55, 0.2, 0.8), P(0, -1, 0.25)));
// right ventricular outflow tract (conus) rising to the pulmonary valve
const CONUS = ell(P(0.16, -0.32, 0.4), [0.26, 0.36, 0.24], fr(P(0.9, 0.25, -0.3), P(0.25, -0.95, -0.2)));

// smooth 3D value noise (deterministic), used for the organic surface and fat lumps
const hash3 = (x: number, y: number, z: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
export function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
    l(l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v), w);
}

function sdEll(p: THREE.Vector3, E: Ellipsoid) {
  const dx = p.x - E.c.x, dy = p.y - E.c.y, dz = p.z - E.c.z;
  const [a, b, c] = E.e, [ra, rb, rc] = E.r;
  const lx = dx * a.x + dy * a.y + dz * a.z, ly = dx * b.x + dy * b.y + dz * b.z, lz = dx * c.x + dy * c.y + dz * c.z;
  const k0 = Math.sqrt((lx / ra) ** 2 + (ly / rb) ** 2 + (lz / rc) ** 2);
  const k1 = Math.sqrt((lx / (ra * ra)) ** 2 + (ly / (rb * rb)) ** 2 + (lz / (rc * rc)) ** 2);
  return k1 === 0 ? -Math.min(ra, rb, rc) : (k0 * (k0 - 1)) / k1;
}
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

export function parts(p: THREE.Vector3) {
  const lv = sdEll(p, LV), rv = smin(sdEll(p, RV), sdEll(p, CONUS), 0.22);
  const vent = smin(lv, rv, 0.16);
  const atria = smin(smin(smin(sdEll(p, RA), sdEll(p, RAA), 0.16), smin(sdEll(p, LA), sdEll(p, LAA), 0.1), 0.24), 1e9, 0.1);
  // gentle organic irregularity so the surface is not a perfect solid of revolution
  const n = (noise3(p.x * 3.1, p.y * 3.1, p.z * 3.1) - 0.5) * 0.028 + (noise3(p.x * 7.3 + 5, p.y * 7.3, p.z * 7.3) - 0.5) * 0.01;
  return { lv, rv, vent, atria, all: smin(vent, atria, 0.2) + n };
}
export const sdf = (p: THREE.Vector3) => parts(p).all;

const q = new THREE.Vector3();
const grad = (p: THREE.Vector3, out = new THREE.Vector3()) => {
  const e = 0.004;
  const fx = sdf(q.set(p.x + e, p.y, p.z)) - sdf(q.set(p.x - e, p.y, p.z));
  const fy = sdf(q.set(p.x, p.y + e, p.z)) - sdf(q.set(p.x, p.y - e, p.z));
  const fz = sdf(q.set(p.x, p.y, p.z + e)) - sdf(q.set(p.x, p.y, p.z - e));
  return out.set(fx, fy, fz).normalize();
};

/** Outermost surface point along a ray from CENTRE in direction d. */
export function surfaceAlong(d: THREE.Vector3, lift = 0) {
  const dir = d.clone().normalize();
  const at = (t: number) => CENTRE.clone().add(dir.clone().multiplyScalar(t));
  let t = 3.4;
  while (t > 0 && sdf(at(t)) > 0) t -= 0.02;
  let lo = t, hi = t + 0.02;
  for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (sdf(at(mid)) > 0) hi = mid; else lo = mid; }
  const p = at((lo + hi) / 2);
  return lift ? p.add(grad(p).multiplyScalar(lift)) : p;
}

/** Point on/inside the LV at fraction h (0 base … 1 apex), angle th around the long axis (0 = toward RV), radial fraction k. */
export function onLV(h: number, th: number, k = 1) {
  const along = -0.68 + h * 1.6; // relative to LV centre
  const s = Math.max(0, 1 - (along / 0.95) ** 2);
  const rr = Math.sqrt(s) * 0.6 * k;
  return LV.c.clone().add(U.clone().multiplyScalar(along)).add(N.clone().multiplyScalar(Math.cos(th) * rr)).add(MANT.clone().multiplyScalar(Math.sin(th) * rr));
}

let cached: THREE.BufferGeometry | null = null;
/** Build the heart surface with per-vertex attributes used by the shader (built once, then cached). */
/** Pull a point onto the heart surface (then lift it along the normal). */
export function snap(p: THREE.Vector3, lift = 0) {
  const g = new THREE.Vector3(), r = p.clone();
  for (let k = 0; k < 4; k++) { const d = sdf(r); grad(r, g); r.addScaledVector(g, -d); }
  grad(r, g);
  return r.addScaledVector(g, lift);
}
/** How a surface point moves when its chamber contracts: ventricular weight and the full-contraction offset. */
export function contractOf(p: THREE.Vector3) {
  const pr = parts(p);
  const vent = THREE.MathUtils.smoothstep(pr.atria - pr.vent, -0.04, 0.04);
  const rv = THREE.MathUtils.smoothstep(pr.lv - pr.rv, -0.05, 0.05);
  const c = new THREE.Vector3();
  if (vent > 0.5) {
    const along = THREE.MathUtils.clamp(p.clone().sub(BASE).dot(U), 0, 1.7);
    c.copy(BASE).addScaledVector(U, along * 0.92 + 0.08);
    if (rv > 0.5) c.lerp(RV.c, 0.35);
  } else c.copy(sdEll(p, RA) < sdEll(p, LA) ? RA.c : LA.c);
  return { vent, rv, off: c.sub(p), pr };
}

export function buildHeartGeometry(resolution = 92) {
  if (cached) return cached;
  const span = 3.3, half = span / 2;
  const centre = new THREE.Vector3(0.05, -0.12, 0.0);
  const mc = new MarchingCubes(resolution, new THREE.MeshBasicMaterial(), false, false, 260000);
  mc.isolation = 0;
  const S = resolution, hs = S / 2, p = new THREE.Vector3();
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    p.set(((x - hs) / hs) * half + centre.x, ((y - hs) / hs) * half + centre.y, ((z - hs) / hs) * half + centre.z);
    mc.field[S * S * z + S * y + x] = -sdf(p);
  }
  mc.update();
  const raw = new THREE.BufferGeometry();
  const rp = new Float32Array(mc.count * 3);
  for (let i = 0; i < mc.count * 3; i += 3) {
    rp[i] = mc.positionArray[i] * half + centre.x; rp[i + 1] = mc.positionArray[i + 1] * half + centre.y; rp[i + 2] = mc.positionArray[i + 2] * half + centre.z;
  }
  raw.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  mc.geometry.dispose();
  const geo = mergeVertices(raw, 1e-4);
  raw.dispose();
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const count = posAttr.count;
  const nor = new Float32Array(count * 3);
  const aVent = new Float32Array(count), aRV = new Float32Array(count), aContract = new Float32Array(count * 3), aFat = new Float32Array(count);
  const g = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(posAttr, i);
    for (let k = 0; k < 2; k++) { const d = sdf(p); grad(p, g); p.addScaledVector(g, -d); }
    grad(p, g);
    posAttr.setXYZ(i, p.x, p.y, p.z); nor.set([g.x, g.y, g.z], i * 3);
    const c = contractOf(p);
    aVent[i] = c.vent; aRV[i] = c.rv;
    aContract.set([c.off.x, c.off.y, c.off.z], i * 3);
    // epicardial fat sits in the atrioventricular and interventricular grooves
    const av = 1 - THREE.MathUtils.smoothstep(Math.abs(c.pr.atria - c.pr.vent), 0.0, 0.12);
    const along = p.clone().sub(BASE).dot(U);
    const iv = (1 - THREE.MathUtils.smoothstep(Math.abs(c.pr.lv - c.pr.rv), 0.0, 0.1)) * c.vent * (1 - THREE.MathUtils.smoothstep(along, 0.9, 1.45));
    const lump = noise3(p.x * 9, p.y * 9, p.z * 9) * 0.7 + noise3(p.x * 3, p.y * 3, p.z * 3) * 0.6;
    aFat[i] = THREE.MathUtils.clamp(Math.max(av, iv * 0.9) * lump * 1.25, 0, 1);
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('aVent', new THREE.BufferAttribute(aVent, 1));
  geo.setAttribute('aRV', new THREE.BufferAttribute(aRV, 1));
  geo.setAttribute('aContract', new THREE.BufferAttribute(aContract, 3));
  geo.setAttribute('aFat', new THREE.BufferAttribute(aFat, 1));
  geo.computeBoundingSphere();
  cached = geo;
  return geo;
}

// ----- coronary arteries (paths over the epicardial surface) -----
const Zt = new THREE.Vector3(0, 0, 1);
/** Anterior direction perpendicular to the long axis. */
export const ANT = Zt.clone().sub(U.clone().multiplyScalar(Zt.dot(U))).normalize();
const LEFT = new THREE.Vector3().crossVectors(U, ANT).normalize().multiplyScalar(-1); // toward the patient's left
/** a = 0 anterior, positive toward the patient's left, negative toward the right. */
export const ringDir = (a: number) => ANT.clone().multiplyScalar(Math.cos(a)).add(LEFT.clone().multiplyScalar(Math.sin(a)));

/** Outermost surface point on the ray from `origin` along `dir` (searching inward from outside). */
export function surfaceFrom(origin: THREE.Vector3, dir: THREE.Vector3, lift = 0) {
  const d = dir.clone().normalize();
  const at = (t: number) => origin.clone().add(d.clone().multiplyScalar(t));
  let t = 2.5;
  while (t > 0 && sdf(at(t)) > 0) t -= 0.015;
  let lo = t, hi = t + 0.015;
  for (let i = 0; i < 10; i++) { const mid = (lo + hi) / 2; if (sdf(at(mid)) > 0) hi = mid; else lo = mid; }
  const p = at((lo + hi) / 2);
  return lift ? p.add(grad(p).multiplyScalar(lift)) : p;
}
export const axisAt = (h: number) => BASE.clone().add(U.clone().multiplyScalar(h));

export function coronaryPaths() {
  const lift = 0.03;
  const seq = (n: number, f: (s: number) => THREE.Vector3) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
  // LAD: anterior interventricular groove, base to apex and slightly round it
  const lad = seq(14, s => surfaceFrom(axisAt(0.12 + s * 1.38), ringDir(0.42 - 0.25 * s), lift));
  // RCA: right AV groove from the front, round the right border to the back, then down the posterior groove
  const rcaRing = seq(12, s => surfaceFrom(axisAt(0.06), ringDir(-0.3 - s * 2.6), lift));
  const pda = seq(6, s => surfaceFrom(axisAt(0.15 + s * 0.9), ringDir(-(Math.PI - 0.3 - 0.1 * s)), lift));
  const rca = [...rcaRing, ...pda];
  // LCx: left AV groove from the left main, round the left border
  const lcx = seq(10, s => surfaceFrom(axisAt(0.06), ringDir(0.2 + s * 2.3), lift));
  const lm = [surfaceFrom(axisAt(-0.02), ringDir(0.05), lift), lad[0]];
  const diag = seq(7, s => surfaceFrom(axisAt(0.35 + s * 0.75), ringDir(0.55 + 0.55 * s), lift));
  const om = seq(7, s => surfaceFrom(axisAt(0.15 + s * 0.85), ringDir(1.35 + 0.35 * s), lift));
  return { lad, rca, lcx, lm, diag, om };
}
export type ArteryKey = keyof ReturnType<typeof coronaryPaths>;
