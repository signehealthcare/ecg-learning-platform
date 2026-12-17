// Builds the four-chamber section heart used on the Home page (HeartSection3D).
//
//   npx tsx scripts/heart-section/build.ts
//
// Input:  assets-src/bp3d-heart/FJ*.obj  (BodyParts3D, (c) The Database Center for Life Science, CC BY 4.0)
// Output: public/models/bp3d-section/section.json   header (roles, ranges, conduction paths, labels)
//         public/models/bp3d-section/section_buffer.txt  gzip + base64 of the binary payload
//                                                        (artifact previews refuse .bin/.glb, so it ships as text)
//
// Frame: the raw BodyParts3D millimetre frame (x = patient's left, -y = anterior, z = superior).
// The section view is self-contained (own camera), so no app-frame transform is needed here.
//
// What is baked offline so phones do no heavy work:
//  - one merged, welded mesh per role, with everything in front of the cut dropped
//  - per-vertex ambient occlusion (BVH ray casts, front half removed so the opened chambers are not darkened by it)
//  - a signed distance field of the cut face (myocardium / atrial wall / papillary), used to draw the cut surface
//  - the conduction system laid onto the visible surfaces, with per-point activation time
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { MeshoptEncoder } from 'meshoptimizer';

THREE.Mesh.prototype.raycast = acceleratedRaycast;
const ROOT = path.resolve(import.meta.dirname, '../..');
const SRC = path.join(ROOT, 'assets-src/bp3d-heart');
const OUT = path.join(ROOT, 'public/models/bp3d-section');
const CUT = -128;            // frontal cut plane y = CUT (mm). Everything with y < CUT (anterior) is removed.

type Role = 'myo' | 'atrium' | 'valve' | 'pap' | 'art' | 'vein' | 'aorta' | 'venous' | 'pv';
// FJ -> role map from the cut-open prototype (models/bodyparts3d-heart/cut.ts). Cavity parts are not shipped.
const PARTS: Record<string, Role> = {
  FJ2428: 'myo', FJ2438: 'atrium', FJ2439: 'atrium',
  FJ2420: 'valve', FJ2432: 'valve', FJ2421: 'valve', FJ2433: 'valve', FJ2436: 'valve',
  FJ2435: 'valve', FJ2426: 'valve', FJ2431: 'valve', FJ2417: 'valve', FJ2427: 'valve', FJ2434: 'valve',
  FJ2419: 'pap', FJ2418: 'pap', FJ2429: 'pap', FJ2430: 'pap', FJ2437: 'pap',
  FJ3413: 'aorta', FJ3411: 'aorta', FJ2966: 'venous', FJ3645: 'venous', FJ3441: 'venous',
  FJ2925: 'pv', FJ2933: 'pv', FJ3020: 'pv', FJ2944: 'pv', FJ2950: 'pv', FJ2955: 'pv', FJ3040: 'pv',
};
for (const v of ['FJ2655', 'FJ2656', 'FJ2724', 'FJ2731', 'FJ2727', 'FJ2728', 'FJ2729']) PARTS[v] = 'vein';
for (const a of ['FJ2649', 'FJ2650', 'FJ2651', 'FJ2652', 'FJ2653', 'FJ2654', 'FJ2643', 'FJ2644', 'FJ2633', 'FJ2634', 'FJ2635', 'FJ2636', 'FJ2637', 'FJ2638', 'FJ2639', 'FJ2640', 'FJ2642', 'FJ2648',
  'FJ2671', 'FJ2673', 'FJ2677', 'FJ2714', 'FJ2715', 'FJ2716', 'FJ2717', 'FJ2718', 'FJ2719', 'FJ2720', 'FJ2721', 'FJ2722', 'FJ2632', 'FJ2645', 'FJ2667', 'FJ2668', 'FJ2672', 'FJ2674', 'FJ2675',
  'FJ2692', 'FJ2693', 'FJ2694', 'FJ2695', 'FJ2696', 'FJ2697', 'FJ2698', 'FJ2699', 'FJ2700', 'FJ2670', 'FJ2676', 'FJ2646', 'FJ2641', 'FJ2647', 'FJ2631', 'FJ2737', 'FJ2723']) PARTS[a] = 'art';
// Vessel trimming (z = superior, mm): the IVC below the heart (FJ3659) is not shipped and FJ3441 is cut short,
// so the great vessels read as neat stubs instead of a tall column.
const ZMIN: Partial<Record<string, number>> = { FJ3441: 1168 };

function readObj(file: string): THREE.BufferGeometry {
  const txt = fs.readFileSync(file, 'utf8');
  const v: number[] = [], idx: number[] = [];
  for (const line of txt.split('\n')) {
    if (line.startsWith('v ')) { const p = line.split(/\s+/); v.push(+p[1], +p[2], +p[3]); }
    else if (line.startsWith('f ')) {
      const p = line.trim().split(/\s+/).slice(1).map(s => parseInt(s.split('/')[0], 10) - 1);
      for (let i = 1; i + 1 < p.length; i++) idx.push(p[0], p[i], p[i + 1]);
    }
  }
  // un-indexed so mergeVertices can weld across the whole part
  const pos = new Float32Array(idx.length * 3);
  idx.forEach((k, i) => { pos[i * 3] = v[k * 3]; pos[i * 3 + 1] = v[k * 3 + 1]; pos[i * 3 + 2] = v[k * 3 + 2]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return g;
}

// keep a triangle unless all three corners are in front of the cut (or below a vessel trim height)
function dropFront(g: THREE.BufferGeometry, zmin = -Infinity, margin = 1.5): THREE.BufferGeometry {
  const p = g.attributes.position.array as Float32Array, out: number[] = [];
  for (let t = 0; t < p.length; t += 9) {
    const ys = [p[t + 1], p[t + 4], p[t + 7]], zs = [p[t + 2], p[t + 5], p[t + 8]];
    if (Math.max(...ys) < CUT - margin) continue;
    if (Math.max(...zs) < zmin) continue;
    for (let k = 0; k < 9; k++) out.push(p[t + k]);
  }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); return r;
}

function concat(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const n = list.reduce((s, g) => s + g.attributes.position.count, 0), pos = new Float32Array(n * 3);
  let o = 0; for (const g of list) { pos.set(g.attributes.position.array as Float32Array, o); o += g.attributes.position.count * 3; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); return g;
}

// ---------------------------------------------------------------- load + merge by role
const byRole: Partial<Record<Role, THREE.BufferGeometry[]>> = {};
const occluders: THREE.BufferGeometry[] = [];
const solidsFull: Record<string, THREE.BufferGeometry[]> = { myo: [], atrium: [], pap: [] };
for (const [id, role] of Object.entries(PARTS)) {
  const f = path.join(SRC, `${id}.obj`);
  if (!fs.existsSync(f)) { console.warn('missing', id); continue; }
  const raw = readObj(f);
  if (role in solidsFull) solidsFull[role].push(raw);
  const g = dropFront(raw, ZMIN[id] ?? -Infinity);
  (byRole[role] ??= []).push(g);
}
const roles = Object.keys(byRole) as Role[];
const merged: Record<string, THREE.BufferGeometry> = {};
for (const r of roles) {
  let g = mergeVertices(concat(byRole[r]!), 0.01);
  g.computeVertexNormals();
  merged[r] = g;
  // occluder for AO: only what survives the cut (any corner in front -> removed)
  occluders.push(g);
}

// full (uncut) solids for laying the conduction system: rays start on the cut plane
const layGeo = mergeVertices(concat([...solidsFull.myo, ...solidsFull.atrium, ...solidsFull.pap]), 0.01);
layGeo.computeVertexNormals();
const layMesh = new THREE.Mesh(layGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));   // DoubleSide: a ray that starts inside a wall must see the wall's far face (layGeo as unknown as { boundsTree: MeshBVH }).boundsTree = new MeshBVH(layGeo);

// AO occluder: every surviving triangle that lies wholly behind the cut
const occ = (() => {
  const parts: number[] = [];
  for (const g of occluders) {
    const p = g.attributes.position.array as Float32Array, ix = g.index!.array;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      if (Math.min(p[a + 1], p[b + 1], p[c + 1]) < CUT) continue;
      parts.push(p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(parts, 3));
  (g as unknown as { boundsTree: MeshBVH }).boundsTree = new MeshBVH(g);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
})();

// ---------------------------------------------------------------- ambient occlusion per vertex
const AO_RAYS = 40, AO_DIST = 18;
const dirs: THREE.Vector3[] = [];
for (let i = 0; i < AO_RAYS; i++) {   // cosine-weighted hemisphere (Fibonacci), around +z; rotated per vertex
  const u = (i + 0.5) / AO_RAYS, phi = i * 2.399963;
  const r = Math.sqrt(u); dirs.push(new THREE.Vector3(r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(1 - u)));
}
const ray = new THREE.Raycaster(); (ray as unknown as { firstHitOnly: boolean }).firstHitOnly = true;
function bakeAO(g: THREE.BufferGeometry, twoSided: boolean): Float32Array {
  const p = g.attributes.position, n = g.attributes.normal, ao = new Float32Array(p.count);
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1), N = new THREE.Vector3(), O = new THREE.Vector3(), D = new THREE.Vector3();
  ray.far = AO_DIST;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < CUT - 2) { ao[i] = 1; continue; }
    N.set(n.getX(i), n.getY(i), n.getZ(i)).normalize();
    let sum = 0; const sides = twoSided ? [1, -1] : [1];
    for (const sgn of sides) {
      const nn = N.clone().multiplyScalar(sgn);
      q.setFromUnitVectors(up, nn);
      let occl = 0;
      for (const d of dirs) {
        D.copy(d).applyQuaternion(q); O.set(p.getX(i), p.getY(i), p.getZ(i)).addScaledVector(nn, 0.08);
        ray.set(O, D);
        const h = ray.intersectObject(occ, false)[0];
        if (h) occl += 1 - (h.distance / AO_DIST) ** 0.7 * 0.6;
      }
      sum += Math.max(0, 1 - occl / AO_RAYS * 1.35);
    }
    ao[i] = sum / sides.length;   // thin shells show both faces, so they share the average
  }
  return ao;
}

// ---------------------------------------------------------------- signed distance field of the cut face
// grid over the cut plane (x horizontal, z vertical)
const FX0 = -42, FX1 = 86, FZ0 = 1168, FZ1 = 1288, FW = 640;
const FH = Math.round(FW * (FZ1 - FZ0) / (FX1 - FX0));
const PX = (FX1 - FX0) / FW;
function sectionSegments(list: THREE.BufferGeometry[]): number[][] {
  const segs: number[][] = [];
  for (const g of list) {
    const p = g.attributes.position.array as Float32Array;
    for (let t = 0; t < p.length; t += 9) {
      const pts: [number, number][] = [];
      for (let e = 0; e < 3; e++) {
        const a = t + e * 3, b = t + ((e + 1) % 3) * 3;
        const ya = p[a + 1] - CUT, yb = p[b + 1] - CUT;
        if ((ya < 0) !== (yb < 0)) { const s = ya / (ya - yb); pts.push([p[a] + (p[b] - p[a]) * s, p[a + 2] + (p[b + 2] - p[a + 2]) * s]); }
      }
      if (pts.length === 2) segs.push([...pts[0], ...pts[1]]);
    }
  }
  return segs;
}
function insideMask(segs: number[][]): Uint8Array {
  const m = new Uint8Array(FW * FH);
  for (let j = 0; j < FH; j++) {
    const z = FZ1 - (j + 0.5) * PX, xs: number[] = [];
    for (const [x0, z0, x1, z1] of segs) if ((z0 <= z) !== (z1 <= z)) xs.push(x0 + (x1 - x0) * (z - z0) / (z1 - z0));
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - FX0) / PX - 0.5)), i1 = Math.min(FW - 1, Math.floor((xs[k + 1] - FX0) / PX - 0.5));
      for (let i = i0; i <= i1; i++) m[j * FW + i] = 1;
    }
  }
  return m;
}
function chamfer(mask: Uint8Array, val: 0 | 1): Float32Array {   // distance (px) from pixels == val to the nearest pixel != val
  const d = new Float32Array(FW * FH), INF = 1e9, s2 = Math.SQRT2;
  for (let i = 0; i < d.length; i++) d[i] = mask[i] === val ? INF : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= FW || y >= FH) ? (val === 0 ? 0 : INF) : d[y * FW + x];
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const k = y * FW + x; if (!d[k]) continue; d[k] = Math.min(d[k], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + s2, at(x + 1, y - 1) + s2); }
  for (let y = FH - 1; y >= 0; y--) for (let x = FW - 1; x >= 0; x--) { const k = y * FW + x; if (!d[k]) continue; d[k] = Math.min(d[k], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + s2, at(x - 1, y + 1) + s2); }
  return d;
}
const maskRole: Record<string, Uint8Array> = {};
for (const r of ['myo', 'atrium', 'pap']) maskRole[r] = insideMask(sectionSegments(solidsFull[r]));
const union = new Uint8Array(FW * FH);
for (let i = 0; i < union.length; i++) union[i] = maskRole.myo[i] | maskRole.atrium[i] | maskRole.pap[i];
const dIn = chamfer(union, 1), dOut = chamfer(union, 0);
// channel 0: signed distance, 0.1 mm units, 128 = edge, >128 inside. channel 1: wall type (myo 255, atrium 140, pap 60)
const sdf = new Uint8Array(FW * FH * 2);
for (let i = 0; i < FW * FH; i++) {
  const mm = union[i] ? (dIn[i] - 0.5) * PX : -(dOut[i] - 0.5) * PX;
  sdf[i * 2] = Math.max(0, Math.min(255, Math.round(128 + mm * 10)));
  sdf[i * 2 + 1] = maskRole.myo[i] ? 255 : maskRole.atrium[i] ? 140 : maskRole.pap[i] ? 60 : 0;
}

// ---------------------------------------------------------------- conduction system
// Designed on the frontal cut in mm (x = patient's left, z = up), then laid onto the visible surface:
// on the cut face where the point is inside a wall, otherwise on the back wall of the opened chamber.
// Activation is expressed as "tau": 0..1 = atrial depolarisation (P wave), 1..2 = AV conduction (PR segment),
// 2..3 = ventricular depolarisation (QRS). The runtime maps EcgModel.activation(t) onto tau, so the drawing
// can never drift from the trace. Timing follows Guyton & Hall typical values (AVN reached ~0.03 s, His ~0.12 s,
// bundle branches ~0.16 s, last ventricular muscle ~0.22 s). Awaiting Signe's clinical review.
type P2 = [number, number];
const SA: P2 = [-21, 1274], AVN: P2 = [-1, 1240], HISB: P2 = [5, 1237], BIF: P2 = [14, 1229], LBBF: P2 = [25, 1211];
interface PathDef { id: string; pts: P2[]; w: number; t: [number, number]; kind: 'node' | 'atrial' | 'his' | 'bundle' | 'purk'; twigs?: number }
// Septal paths follow the cut interventricular septum (x 6-22 mm at z 1232, 18-31 at z 1208, 21-37 at z 1196):
// His along the crest, left bundle down the LV side, right bundle down the RV side to the moderator band.
const PATHS: PathDef[] = [
  { id: 'ant', pts: [SA, [-14, 1271], [-8, 1262], [-4, 1252], AVN], w: 0.8, t: [0.04, 0.36], kind: 'atrial' },
  { id: 'mid', pts: [SA, [-20, 1258], [-12, 1248], AVN], w: 0.8, t: [0.04, 0.34], kind: 'atrial' },
  { id: 'post', pts: [SA, [-29, 1255], [-27, 1236], [-14, 1233], AVN], w: 0.8, t: [0.04, 0.40], kind: 'atrial' },
  { id: 'bach', pts: [[-17, 1276], [-9, 1275]], w: 0.9, t: [0.06, 0.16], kind: 'atrial' },
  { id: 'bach2', pts: [[34, 1265], [42, 1263], [51, 1258]], w: 0.9, t: [0.30, 0.70], kind: 'atrial' },
  { id: 'avn', pts: [AVN, [2, 1238.6], HISB], w: 1.1, t: [1.0, 1.82], kind: 'his' },       // slow nodal conduction: the PR pause
  { id: 'his', pts: [HISB, [9, 1234], BIF], w: 1.3, t: [1.82, 2.03], kind: 'his' },
  { id: 'lbb', pts: [BIF, [19, 1224], [22, 1218], LBBF], w: 1.15, t: [2.0, 2.12], kind: 'bundle', twigs: 4 },
  { id: 'laf', pts: [LBBF, [30, 1209], [34.5, 1207]], w: 0.85, t: [2.11, 2.2], kind: 'bundle' },
  { id: 'lpf', pts: [LBBF, [28, 1202], [31, 1195], [35, 1189], [40, 1186]], w: 0.9, t: [2.11, 2.24], kind: 'bundle', twigs: 4 },
  { id: 'rbb', pts: [BIF, [14, 1222], [16, 1212], [19, 1203], [22, 1194], [20, 1190], [10, 1191], [0, 1194], [-8, 1197], [-14, 1199]], w: 0.95, t: [2.03, 2.36], kind: 'bundle', twigs: 4 },
  { id: 'purkL', pts: [[40, 1186], [50, 1186], [59, 1189], [64, 1198], [66, 1210], [70.5, 1222], [65, 1235]], w: 0.62, t: [2.22, 2.95], kind: 'purk', twigs: 20 },
  { id: 'purkR', pts: [[22, 1188], [10, 1186.5], [2, 1189], [-6, 1192], [-16, 1197], [-24, 1202], [-25, 1210]], w: 0.62, t: [2.3, 2.9], kind: 'purk', twigs: 16 },
];



function castFrom(p: P2) {
  ray.set(new THREE.Vector3(p[0], CUT, p[1]), new THREE.Vector3(0, 1, 0)); ray.far = 200;
  (ray as unknown as { firstHitOnly: boolean }).firstHitOnly = true;
  return ray.intersectObject(layMesh, false)[0];
}
// Inside a cut wall (from the section mask) -> lie on the cut face. Otherwise -> on the first surface behind the plane
// (the back wall of the opened chamber). The mask is used rather than face normals because the BodyParts3D parts
// overlap (atrial and ventricular shells), which makes normal-based inside tests unreliable.
function inWall(p: P2) {
  const i = Math.floor((p[0] - FX0) / PX), j = Math.floor((FZ1 - p[1]) / PX);
  return i >= 0 && j >= 0 && i < FW && j < FH && union[j * FW + i] === 1;
}
function layOrNull(p: P2): THREE.Vector3 | null {
  if (inWall(p)) return new THREE.Vector3(p[0], CUT - 0.35, p[1]);
  const h = castFrom(p); return h ? h.point.add(new THREE.Vector3(0, -0.55, 0)) : null;
}
function lay(p: P2): THREE.Vector3 { return layOrNull(p) ?? new THREE.Vector3(p[0], CUT - 0.35, p[1]); }
function curve3(pts: P2[]): THREE.Vector3[] {
  const c2 = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal');
  const n = Math.max(8, Math.round(c2.getLength() * 1.5));
  const sm = c2.getSpacedPoints(n).map(v => lay([v.x, v.z]));
  for (let it = 0; it < 2; it++) for (let i = 1; i < sm.length - 1; i++) sm[i] = sm[i].clone().add(sm[i - 1]).add(sm[i + 1]).multiplyScalar(1 / 3);
  return sm;
}
interface OutPath { id: string; kind: string; w: number; pts: number[]; t: number[]; fade: number[] }
const outPaths: OutPath[] = [];
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const flat = (v: THREE.Vector3[]) => v.flatMap(p => [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]);
const anchors: Record<string, number[]> = {};
for (const P of PATHS) {
  const pts = curve3(P.pts);
  const t = pts.map((_, i) => +(P.t[0] + (P.t[1] - P.t[0]) * i / (pts.length - 1)).toFixed(4));
  outPaths.push({ id: P.id, kind: P.kind, w: P.w, pts: flat(pts), t, fade: pts.map(() => 1) });
  const curve = new THREE.CatmullRomCurve3(pts);
  for (const f of [0.3, 0.6, 0.97]) anchors[`${P.id}@${f}`] = curve.getPoint(f).toArray().map(v => +v.toFixed(2));
  if (!P.twigs) continue;
  // Purkinje network: fine branching fibres that leave the path and fade into the endocardium.
  for (let i = 1; i < P.twigs; i++) {
    const f = i / P.twigs, p = curve.getPoint(f), tg = curve.getTangent(f), tAt = P.t[0] + (P.t[1] - P.t[0]) * f;
    const grow = (from: P2, ang: number, len: number, depth: number, t0: number, fade0: number) => {
      const to: P2 = [from[0] + Math.cos(ang) * len, from[1] + Math.sin(ang) * len];
      if (!inWall(to) || !inWall([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2])) return;   // the fine network stays in the cut wall
      const tw = curve3([from, [(from[0] + to[0]) / 2 + (rnd() - 0.5) * len * 0.25, (from[1] + to[1]) / 2 + (rnd() - 0.5) * len * 0.25], to]);
      const dt = len * 0.004, fade1 = fade0 * 0.55;
      outPaths.push({ id: `${P.id}-tw`, kind: 'twig', w: 0.16 + depth * 0.09, pts: flat(tw), t: tw.map((_, k) => +(t0 + dt * k / (tw.length - 1)).toFixed(4)), fade: tw.map((_, k) => +(fade0 + (fade1 - fade0) * k / (tw.length - 1)).toFixed(3)) });
      if (depth > 0) for (const sg of [-1, 1]) if (rnd() < 0.8) grow(to, ang + sg * (0.3 + rnd() * 0.55), len * (0.55 + rnd() * 0.2), depth - 1, t0 + dt, fade1);
    };
    for (const side of [1, -1]) {   // try both sides; only branches that stay inside the cut wall survive
      const base = Math.atan2(tg.z, tg.x) + side * (Math.PI / 2) * (0.5 + rnd() * 0.5);
      grow([p.x, p.z], base, 3 + rnd() * 3.5, P.kind === 'purk' ? 3 : 2, tAt, 0.95);
    }
  }
}
const nodes = { SA: lay(SA).toArray().map(v => +v.toFixed(2)), AVN: lay(AVN).toArray().map(v => +v.toFixed(2)) };

// ---------------------------------------------------------------- encode
await MeshoptEncoder.ready;
const chunks: Buffer[] = []; let offset = 0;
const push = (u8: Uint8Array) => { const o = offset; chunks.push(Buffer.from(u8)); offset += u8.byteLength; const pad = (4 - (offset % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; } return [o, u8.byteLength]; };
const meshes: Record<string, unknown> = {};
let tris = 0;
const t0 = Date.now();
for (const r of roles) {
  const g = merged[r];
  const ao = bakeAO(g, r === 'valve' || r === 'aorta' || r === 'venous' || r === 'pv');
  const idx = new Uint32Array(g.index!.array);
  const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, false);
  const p = g.attributes.position;
  const box = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute);
  const lo = box.min, size = box.getSize(new THREE.Vector3());
  const vb = new Uint16Array(unique * 4);
  for (let i = 0; i < p.count; i++) {
    const k = remap[i]; if (k === 0xffffffff) continue;
    vb[k * 4] = Math.round((p.getX(i) - lo.x) / size.x * 65535);
    vb[k * 4 + 1] = Math.round((p.getY(i) - lo.y) / size.y * 65535);
    vb[k * 4 + 2] = Math.round((p.getZ(i) - lo.z) / size.z * 65535);
    vb[k * 4 + 3] = Math.round(ao[i] * 65535);
  }
  const ev = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(vb.buffer), unique, 8);
  const ei = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), idx.length, 4);
  meshes[r] = { count: unique, indices: idx.length, lo: lo.toArray(), size: size.toArray(), vb: push(ev), ib: push(ei) };
  tris += idx.length / 3;
  console.log(`${r}: ${unique} verts, ${idx.length / 3} tris (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}
const sdfRange = push(sdf);
const bin = Buffer.concat(chunks);
const gz = zlib.gzipSync(bin, { level: 9 });
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'section_buffer.txt'), gz.toString('base64'));
const header = {
  version: 1, cut: CUT, meshes, tris,
  sdf: { range: sdfRange, w: FW, h: FH, x0: FX0, x1: FX1, z0: FZ0, z1: FZ1, unitMm: 0.1 },
  conduction: { paths: outPaths, nodes, anchors },
  credit: 'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International. Modified (cut, merged, recoloured) by WaveMentor. Conduction system drawn by WaveMentor.',
};
fs.writeFileSync(path.join(OUT, 'section.json'), JSON.stringify(header));
fs.writeFileSync(path.join(OUT, 'LICENSE.txt'), `Heart anatomy: ${header.credit}\nSource: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html\nLicence: https://creativecommons.org/licenses/by/4.0/\n`);
const wire = fs.statSync(path.join(OUT, 'section_buffer.txt')).size + fs.statSync(path.join(OUT, 'section.json')).size;
console.log(`triangles ${tris}, binary ${(bin.length / 1e6).toFixed(2)} MB, gzip ${(gz.length / 1e6).toFixed(2)} MB, on the wire (base64 + json) ${(wire / 1e6).toFixed(2)} MB, conduction paths ${outPaths.length}`);
if (tris > 250_000 || wire > 1.5e6) { console.error('over budget (250k triangles / 1.5 MB)'); process.exit(1); }
