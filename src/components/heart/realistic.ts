// Realistic anatomy layered over the heart surface: epicardial fat, coronary arteries and veins with
// their side branches, and the great vessels. Original procedural geometry; nothing is copied from any model.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { axisAt, contractOf, coronaryPaths, noise3, P, ringDir, snap, surfaceFrom, type ArteryKey } from './anatomy';

export const ARTERY_RED = '#86101a';
export const ARTERY_DEAD = '#3a1219';
const VEIN_BLUE = '#1b2462';
const FAT = '#8a5a14';

interface Tube { geo: THREE.BufferGeometry; curve: THREE.CatmullRomCurve3 }

/** A tube whose radius tapers from r0 to r1, optionally lumpy (for fat). Seam-free normals. */
function tube(pts: THREE.Vector3[], r0: number, r1: number, opts: { seg?: number; radial?: number; lump?: number; freq?: number; beat?: boolean } = {}): Tube {
  const { seg = 64, radial = 16, lump = 0, freq = 9, beat = true } = opts;
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg; curve.getPointAt(t, c);
    const r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(c); // unit normal of the ring
      let k = 1;
      if (lump) { const w = c.clone().addScaledVector(v, r); k = 1 + lump * ((noise3(w.x * freq, w.y * freq, w.z * freq) - 0.5) * 2 + (noise3(w.x * freq * 2.3, w.y * freq * 2.3, w.z * freq * 2.3) - 0.5) * 0.6); }
      v.multiplyScalar(r * k).add(c);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const geo = mergeVertices(g, 1e-5); g.dispose();
  geo.computeVertexNormals();
  addBeat(geo, beat);
  return { geo, curve };
}

/** Per-vertex contraction so vessels lying on the heart move with the muscle. */
function addBeat(geo: THREE.BufferGeometry, on: boolean) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const n = pos.count, aVent = new Float32Array(n), aContract = new Float32Array(n * 3), p = new THREE.Vector3();
  if (on) for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i);
    const c = contractOf(p);
    aVent[i] = c.vent; aContract.set([c.off.x, c.off.y, c.off.z], i * 3);
  }
  geo.setAttribute('aVent', new THREE.BufferAttribute(aVent, 1));
  geo.setAttribute('aContract', new THREE.BufferAttribute(aContract, 3));
}

/** A cut vessel end: pale wall ring with a dark lumen, facing along the vessel. */
function capAt(curve: THREE.CatmullRomCurve3, end: 0 | 1, r: number, wall: THREE.Material, lumen: THREE.Material) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.74, r * 1.01, 32), wall);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(r * 0.75, 32), lumen);
  hole.position.z = -0.002;
  g.add(ring, hole);
  const t = curve.getTangentAt(end).clone(); if (end === 0) t.negate();
  g.position.copy(curve.getPointAt(end));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t);
  return g;
}

export interface RealHeart {
  group: THREE.Group;
  uniforms: { uAtrSys: { value: number }; uVentSys: { value: number } };
  arteries: Record<ArteryKey, { prox: THREE.MeshPhysicalMaterial; dist: THREE.MeshPhysicalMaterial }>;
  labels: { at: THREE.Vector3; text: string }[];
}

export function buildRealistic(OCC: Record<ArteryKey, number>): RealHeart {
  const group = new THREE.Group();
  const uniforms = { uAtrSys: { value: 0 }, uVentSys: { value: 0 } };
  const beating = <M extends THREE.Material>(m: M) => {
    m.onBeforeCompile = sh => {
      sh.uniforms.uAtrSys = uniforms.uAtrSys; sh.uniforms.uVentSys = uniforms.uVentSys;
      sh.vertexShader = 'attribute float aVent;\nattribute vec3 aContract;\nuniform float uAtrSys;\nuniform float uVentSys;\n'
        + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += aContract * mix(uAtrSys, uVentSys, aVent);');
    };
    return m;
  };
  const vesselMat = (color: string, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) => beating(new THREE.MeshPhysicalMaterial({
    color, roughness: 0.3, metalness: 0, specularIntensity: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.07, sheen: 0, envMapIntensity: 0.08, ...extra,
  }));
  const add = (t: Tube, m: THREE.Material) => { const mesh = new THREE.Mesh(t.geo, m); mesh.renderOrder = 3; group.add(mesh); return mesh; };

  const veinMat = vesselMat(VEIN_BLUE, { sheenColor: new THREE.Color('#141c50') });
  const fatMat = vesselMat(FAT, { roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const wallMat = new THREE.MeshPhysicalMaterial({ color: '#d98a8a', roughness: 0.6, side: THREE.DoubleSide });
  const lumenMat = new THREE.MeshBasicMaterial({ color: '#2a0508', side: THREE.DoubleSide });

  // ----- coronary arteries (same paths as the teaching view, so occlusions line up) -----
  const cor = coronaryPaths();
  const R: Record<ArteryKey, [number, number]> = { lm: [0.036, 0.032], lad: [0.03, 0.011], rca: [0.032, 0.013], lcx: [0.028, 0.014], diag: [0.018, 0.008], om: [0.019, 0.008] };
  const arteries = {} as RealHeart['arteries'];
  (Object.keys(cor) as ArteryKey[]).forEach(k => {
    const full = new THREE.CatmullRomCurve3(cor[k], false, 'centripetal');
    const cut = OCC[k], [r0, r1] = R[k], rc = r0 + (r1 - r0) * cut;
    const sub = (a: number, b: number) => Array.from({ length: 20 }, (_, i) => full.getPointAt(a + (b - a) * (i / 19)));
    const prox = vesselMat(ARTERY_RED), dist = vesselMat(ARTERY_RED);
    add(tube(sub(0, cut + 0.01), r0, rc, { seg: 40, lump: 0.08, freq: 14 }), prox);
    add(tube(sub(cut, 1), rc, r1, { seg: 70, lump: 0.08, freq: 14 }), dist);
    arteries[k] = { prox, dist };
  });

  // side branches: short twigs that leave each artery and follow the surface
  const twigs = (key: ArteryKey, ts: number[], len: number, mat: THREE.Material) => {
    const c = new THREE.CatmullRomCurve3(cor[key], false, 'centripetal');
    ts.forEach((t, i) => {
      const a = c.getPointAt(t), T = c.getTangentAt(t);
      const n = a.clone().sub(axisAt(0.7)).normalize();
      const side = new THREE.Vector3().crossVectors(T, n).normalize().multiplyScalar(i % 2 ? 1 : -1);
      const pts = Array.from({ length: 6 }, (_, s) => snap(a.clone().addScaledVector(side, (s / 5) * len).addScaledVector(T, (s / 5) * len * 0.6), 0.012 + 0.012 * (1 - s / 5)));
      add(tube(pts, 0.009, 0.003, { seg: 18, radial: 8 }), mat);
    });
  };
  twigs('lad', [0.36, 0.6, 0.8], 0.22, arteries.lad.dist);
  twigs('rca', [0.3, 0.5], 0.26, arteries.rca.dist);
  twigs('lcx', [0.45, 0.65, 0.85], 0.24, arteries.lcx.dist);
  twigs('diag', [0.5, 0.75], 0.18, arteries.diag.dist);
  twigs('om', [0.5, 0.78], 0.18, arteries.om.dist);

  // ----- cardiac veins, running beside the arteries -----
  const beside = (pts: THREE.Vector3[], off: (p: THREE.Vector3, T: THREE.Vector3) => THREE.Vector3, lift = 0.028) => {
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    return Array.from({ length: pts.length }, (_, i) => { const t = i / (pts.length - 1); const p = c.getPointAt(t); return snap(p.clone().add(off(p, c.getTangentAt(t))), lift); });
  };
  const toLeft = (d: number) => (p: THREE.Vector3, T: THREE.Vector3) => new THREE.Vector3().crossVectors(T, p.clone().sub(axisAt(0.7)).normalize()).normalize().multiplyScalar(d);
  const gcv = beside(cor.lad.slice(1), toLeft(-0.07)).reverse();
  const along = beside(cor.lcx, () => axisAt(0).sub(axisAt(0.12)), 0.03);
  const seq = (n: number, f: (s: number) => THREE.Vector3) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
  const sinus = seq(7, s => surfaceFrom(axisAt(-0.04), ringDir(2.55 + s * 1.15), 0.04));
  add(tube([...gcv, ...along.slice(1), ...sinus.slice(1)], 0.011, 0.04, { seg: 160 }), veinMat);
  const pdaPts = cor.rca.slice(-6);
  add(tube(beside(pdaPts, toLeft(0.07)).reverse(), 0.012, 0.022, { seg: 40 }), veinMat);
  add(tube(beside(cor.rca.slice(1, 10), () => axisAt(0.12).sub(axisAt(0)), 0.03), 0.01, 0.016, { seg: 50 }), veinMat);
  // two anterior cardiac veins crossing the right ventricle up to the AV groove

  // ----- epicardial fat cushioning the grooves and the proximal arteries -----
  const fatAlong = (pts: THREE.Vector3[], r0: number, r1: number) => add(tube(pts.map(p => snap(p, -0.012)), r0, r1, { lump: 0.42, freq: 12, seg: 110, radial: 20 }), fatMat);
  fatAlong(cor.rca, 0.09, 0.05);
  fatAlong(cor.lcx, 0.085, 0.045);
  fatAlong([cor.lm[0], ...cor.lad.slice(0, 11)], 0.095, 0.03);
  fatAlong(seq(7, s => surfaceFrom(axisAt(-0.03), ringDir(2.5 + s * 1.2), 0)), 0.085, 0.08);

  // ----- great vessels -----
  const big = (pts: THREE.Vector3[], r0: number, r1: number, mat: THREE.Material, caps: (0 | 1)[] = []) => {
    const t = tube(pts, r0, r1, { seg: 90, radial: 28, beat: false, lump: 0.025, freq: 6 });
    add(t, mat);
    caps.forEach(e => group.add(capAt(t.curve, e, e ? r1 : r0, wallMat, lumenMat)));
    return t.curve;
  };
  const greatArt = vesselMat('#6a0b12', { roughness: 0.34 });
  const greatVein = vesselMat('#18205a', { roughness: 0.34 });
  const aorta = big([P(0.02, -0.45, 0.05), P(-0.1, -1.0, 0.2), P(-0.06, -1.38, 0.1), P(0.16, -1.56, -0.18), P(0.42, -1.5, -0.48), P(0.58, -1.15, -0.7), P(0.6, -0.45, -0.8), P(0.58, 0.35, -0.78)], 0.17, 0.13, greatArt, [1]);
  const onAorta = (t: number) => aorta.getPointAt(t);
  big([onAorta(0.34), P(-0.06, -1.7, 0.06), P(-0.14, -1.92, 0.08)], 0.08, 0.07, greatArt, [1]);   // brachiocephalic trunk
  big([onAorta(0.41), P(0.2, -1.8, -0.17), P(0.22, -1.98, -0.17)], 0.055, 0.05, greatArt, [1]);  // left common carotid
  big([onAorta(0.47), P(0.44, -1.76, -0.42), P(0.54, -1.95, -0.46)], 0.06, 0.055, greatArt, [1]); // left subclavian
  // pulmonary trunk from the conus, dividing under the arch
  const bif = P(0.4, -1.3, 0.02);
  big([P(0.2, -0.5, 0.42), P(0.3, -0.95, 0.42), bif], 0.16, 0.14, greatVein);
  big([bif, P(0.7, -1.32, -0.14), P(0.98, -1.24, -0.3)], 0.11, 0.095, greatVein, [1]);
  big([bif, P(0.1, -1.36, -0.26), P(-0.4, -1.3, -0.36), P(-0.82, -1.22, -0.36)], 0.11, 0.09, greatVein, [1]);
  // venae cavae into the right atrium
  big([P(-0.64, -0.95, -0.04), P(-0.63, -1.4, -0.06), P(-0.6, -1.95, -0.08)], 0.13, 0.125, greatVein, [1]);
  big([P(-0.6, -0.35, -0.12), P(-0.57, 0.05, -0.16), P(-0.55, 0.42, -0.18)], 0.135, 0.13, greatVein, [1]);
  // four pulmonary veins into the left atrium
  [[-0.12, -0.86, -0.62, -0.58, -0.98, -0.74], [-0.12, -0.6, -0.64, -0.58, -0.52, -0.8], [0.52, -0.86, -0.64, 0.92, -0.98, -0.78], [0.52, -0.6, -0.66, 0.94, -0.52, -0.82]]
    .forEach(([a, b, c, d, e, f]) => big([P(a, b, c), P((a + d) / 2, (b + e) / 2, (c + f) / 2), P(d, e, f)], 0.075, 0.07, greatArt, [1]));

  const labels = [
    { at: P(-0.95, -2.0, -0.08), text: 'SVC' }, { at: P(-0.95, 0.45, -0.18), text: 'IVC' },
    { at: P(1.25, -1.2, -0.3), text: 'Pulm. artery' }, { at: P(-0.5, -2.0, 0.1), text: 'Brachiocephalic' },
  ];
  return { group, uniforms, arteries, labels };
}
