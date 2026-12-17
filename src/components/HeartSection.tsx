// A frontal (coronal) section of the heart seen from the front, drawn to textbook anatomy:
// thin-walled atria and right ventricle, thick left ventricle, the interventricular septum, the four valves with
// papillary muscles and chordae, epicardial fat, and the conduction system in its true positions.
// Anatomy checked against: Univ. of Minnesota Atlas of Human Cardiac Anatomy (conduction tutorial),
// Medscape "Conduction System of the Heart" (AV node in Koch's triangle, His through the central fibrous body,
// LBB as a sheet under the non-coronary cusp dividing into anterior/posterior fascicles to the papillary muscles,
// RBB down the right septal side into the moderator band to the anterior papillary muscle), and Guyton & Hall
// activation times (AV node 0.03 s, His 0.12 s, bundle branches 0.16 s, last ventricular muscle 0.22 s).
import { useEffect, useRef, useState } from 'react';
import type { EcgModel, Activation } from '../ecg/model';
import { mechanics, PHASE_LABEL, type Mechanics } from '../ecg/mechanics';
import type { Morph } from '../ecg/types';
import type { Clock } from '../lib/clock';

type Pt = [number, number];
type ChamberId = 'ra' | 'la' | 'rv' | 'lv';
interface Chamber { id: ChamberId; poly: Pt[]; fixed: number[]; anchor: Pt; axis: Pt; wall: number; oxy: boolean; cap: number }

const W = 600, H = 580;
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const lerp = (a: Pt, b: Pt, f: number): Pt => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
const norm = (a: Pt): Pt => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- anatomy (rest = end-diastole), world 600×580
const CH: Record<ChamberId, Chamber> = {
  ra: { id: 'ra', wall: 11, oxy: false, cap: 46, anchor: [172, 236], axis: [0, 1], fixed: [8, 9],
    poly: [[118, 170], [150, 150], [190, 150], [222, 166], [238, 200], [242, 248], [238, 288], [224, 310], [200, 318], [166, 320], [128, 302], [108, 262], [104, 214]] },
  la: { id: 'la', wall: 11, oxy: true, cap: 40, anchor: [412, 216], axis: [0, 1], fixed: [7, 8, 9],
    poly: [[356, 186], [384, 166], [428, 160], [464, 172], [482, 200], [478, 236], [458, 258], [440, 266], [396, 264], [352, 266], [344, 230]] },
  rv: { id: 'rv', wall: 12, oxy: false, cap: 62, anchor: [216, 318], axis: norm([0.45, 1]), fixed: [0, 1, 2],
    poly: [[172, 320], [204, 316], [236, 316], [272, 320], [300, 338], [316, 385], [332, 430], [352, 472], [364, 500], [344, 516], [308, 522], [268, 514], [226, 494], [194, 458], [176, 410], [168, 362]] },
  lv: { id: 'lv', wall: 32, oxy: true, cap: 80, anchor: [370, 272], axis: norm([0.3, 1]), fixed: [0, 1, 2, 3, 4, 16],
    poly: [[290, 270], [326, 268], [350, 268], [395, 266], [440, 272], [458, 305], [467, 360], [465, 420], [452, 468], [430, 500], [410, 508], [392, 494], [372, 456], [352, 406], [334, 356], [318, 318], [302, 292]] },
};
// valve annuli (hinge points)
const TRI: [Pt, Pt] = [[176, 320], [236, 316]], MIT: [Pt, Pt] = [[352, 268], [440, 272]], AOV: [Pt, Pt] = [[290, 270], [326, 268]];
const AO_ROOT: Pt[] = [[308, 269], [307, 220], [303, 170], [301, 132]];
const PATH = {
  ao: [[301, 132], [310, 88], [350, 58], [410, 50], [462, 64], [492, 102], [500, 150], [502, 220]] as Pt[],
  svc: [[160, -20], [162, 80], [165, 160]] as Pt[],
  ivc: [[130, 620], [134, 470], [146, 340], [150, 300]] as Pt[],
  pv1: [[620, 178], [540, 182], [470, 192]] as Pt[],
  pv2: [[620, 248], [540, 240], [468, 230]] as Pt[],
  rvot: [[284, 326], [292, 290], [318, 222], [338, 178]] as Pt[],
  pa: [[338, 178], [356, 146], [384, 120], [440, 104], [520, 96], [620, 92]] as Pt[],
  rpa: [[384, 120], [330, 116], [240, 116], [120, 118], [-20, 120]] as Pt[],
};
type VesselKey = 'ao' | 'svc' | 'ivc' | 'pv1' | 'pv2' | 'pa' | 'rpa';
const VESSEL_W: Record<VesselKey, number> = { ao: 44, svc: 40, ivc: 42, pv1: 20, pv2: 20, pa: 34, rpa: 22 };
const VENOUS = new Set<VesselKey>(['svc', 'ivc', 'pa', 'rpa']);
const DEOXY = '#6b80ff', OXY = '#ff4a5d';
// conduction colours (label text uses the same colour, so labels double as the legend)
const COL = { node: '#ffc845', atrial: '#ffb020', his: '#19c3b5', lbb: '#4d95ff', rbb: '#36d07a', purk: '#9be9ff', ap: '#ff4fd8', block: '#5b6270' };

// ---------------------------------------------------------------- geometry helpers
function cr(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const t2 = t * t, t3 = t2 * t;
  return [0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)];
}
function smoothClosed(p: Pt[], n = 6): Pt[] {
  const out: Pt[] = [], N = p.length;
  for (let i = 0; i < N; i++) for (let k = 0; k < n; k++) out.push(cr(p[(i - 1 + N) % N], p[i], p[(i + 1) % N], p[(i + 2) % N], k / n));
  return out;
}
function smooth(p: Pt[], n = 8): Pt[] {
  if (p.length < 3) return p;
  const out: Pt[] = [];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < n; k++) out.push(cr(p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)], k / n));
  out.push(p[p.length - 1]);
  return out;
}
function polyLen(p: Pt[]) { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; }
function polyAt(p: Pt[], d: number): Pt {
  for (let i = 1; i < p.length; i++) {
    const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (d <= l) return lerp(p[i - 1], p[i], l ? d / l : 0);
    d -= l;
  }
  return p[p.length - 1];
}
function inside(p: Pt, poly: Pt[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
/** Offset vertices i0..i1 (wrapping) of a closed polygon outward by d (negative = inward). */
function offsetArc(poly: Pt[], i0: number, i1: number, d: number): Pt[] {
  const N = poly.length, out: Pt[] = [];
  let A = 0; for (let i = 0; i < N; i++) { const a = poly[i], b = poly[(i + 1) % N]; A += a[0] * b[1] - b[0] * a[1]; }
  const sgn = A > 0 ? 1 : -1;
  for (let k = i0; ; k = (k + 1) % N) {
    const tg = norm(sub(poly[(k + 1) % N], poly[(k - 1 + N) % N]));
    out.push(add(poly[k], mul([tg[1] * sgn, -tg[0] * sgn], d)));
    if (k === i1) break;
  }
  return out;
}
const centroid = (p: Pt[]): Pt => { let x = 0, y = 0; for (const q of p) { x += q[0]; y += q[1]; } return [x / p.length, y / p.length]; };
const IDS: ChamberId[] = ['ra', 'la', 'rv', 'lv'];
const REST = Object.fromEntries(IDS.map(id => [id, smoothClosed(CH[id].poly)])) as Record<ChamberId, Pt[]>;
const SAFE = Object.fromEntries(IDS.map(id => { const c = centroid(REST[id]); return [id, REST[id].map(p => lerp(c, p, 0.86))]; })) as Record<ChamberId, Pt[]>;
const BOX = Object.fromEntries(IDS.map(id => { const xs = REST[id].map(p => p[0]), ys = REST[id].map(p => p[1]); return [id, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]]; })) as Record<ChamberId, [number, number, number, number]>;

/** Where a rest point of a chamber sits when the chamber is at relative size s (ventricles shorten less than they narrow). */
function xf(ch: Chamber, p: Pt, s: number): Pt {
  const d = sub(p, ch.anchor), al = d[0] * ch.axis[0] + d[1] * ch.axis[1], perp = sub(d, mul(ch.axis, al));
  const sa = ch.id === 'lv' || ch.id === 'rv' ? 1 - (1 - s) * 0.4 : s;
  return add(ch.anchor, add(mul(ch.axis, al * sa), mul(perp, s)));
}
function unxf(ch: Chamber, p: Pt, s: number): Pt {
  const d = sub(p, ch.anchor), al = d[0] * ch.axis[0] + d[1] * ch.axis[1], perp = sub(d, mul(ch.axis, al));
  const sa = ch.id === 'lv' || ch.id === 'rv' ? 1 - (1 - s) * 0.4 : s;
  return add(ch.anchor, add(mul(ch.axis, al / sa), mul(perp, 1 / s)));
}
const cavPoly = (id: ChamberId, s: number) => { const ch = CH[id]; return smoothClosed(ch.poly.map((p, i) => (ch.fixed.includes(i) ? p : xf(ch, p, s)))); };
const chamberScale = (id: ChamberId, m: Mechanics) => (id === 'lv' || id === 'rv' ? 0.68 + 0.32 * m[id] : 0.86 + 0.15 * m[id]);

// ---------------------------------------------------------------- conduction system (rest positions, inside the muscle)
const SA: Pt = [131, 154], AVN: Pt = [245, 300], HB: Pt = [311, 334];
const C = (() => {
  const lv = CH.lv.poly, rv = CH.rv.poly;
  const lvSep = offsetArc(lv, 13, 15, 5).reverse();           // LV septal surface, top → down: [15,14,13]
  const rvSep = offsetArc(rv, 4, 8, 7);                       // right septal side, within the septum
  const ant = smooth([SA, [170, 140], [214, 148], [246, 178], [252, 236], AVN]);
  const mid = smooth([SA, [150, 206], [196, 254], AVN]);
  const post = smooth([SA, [100, 214], [106, 268], [140, 306], [196, 308], AVN]);
  const bach = smooth([[236, 162], [292, 150], [346, 158], [392, 152], [440, 158], [470, 178]]);
  const bachTw = [smooth([[440, 158], [462, 152], [482, 160]]), smooth([[440, 158], [458, 172], [470, 198]])];
  const his = smooth([AVN, [262, 303], [286, 311], HB]);
  const split = lerp(lvSep[1], lvSep[2], 0.35);
  const lbb = smooth([HB, lerp(HB, lvSep[1], 0.5), lvSep[1], split]);
  const lpf = smooth([split, lvSep[2], ...offsetArc(lv, 11, 12, 5).reverse(), [398, 488]]);   // posterior fascicle → posteromedial PM
  const laf = smooth([split, [372, 396], [408, 414], [446, 438]]);                           // anterior fascicle → anterolateral PM (anterior wall)
  const fan = [smooth([lerp(HB, lvSep[1], 0.6), [336, 378], [348, 428]]), smooth([lvSep[1], [354, 380], [380, 420]])];
  const rbb = smooth([HB, ...rvSep]);
  const purkL = smooth(offsetArc(lv, 6, 11, 5));
  const purkR = smooth(offsetArc(rv, 11, 15, 5).reverse());
  const twigs: [Pt, Pt][] = [];
  const addTwigs = (path: Pt[], into: number, step: number) => { for (let d = 8; d < polyLen(path) - 4; d += step) { const a = polyAt(path, d), b = polyAt(path, d + 4), tg = norm(sub(b, a)); twigs.push([a, add(a, mul([tg[1] * into, -tg[0] * into], 8 + (d % 7)))]); } };
  addTwigs(purkL, 1, 14); addTwigs(purkR, 1, 16);
  return { ant, mid, post, bach, bachTw, his, lbb, lpf, laf, fan, rbb, purkL, purkR, twigs };
})();
// papillary muscles: [rest base, rest tip]
const PM = { lvAL: [[458, 446], [424, 378]] as Pt[], lvPM: [[398, 494], [382, 410]] as Pt[], rvA: [[252, 504], [236, 426]] as Pt[] };

// ---------------------------------------------------------------- static muscle (built once)
function boxBlur(src: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w; let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { tmp[row + x] = acc / n; acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = acc / n; acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}
let rnd = 11;
const rand = () => { rnd = (rnd * 16807) % 2147483647; return (rnd - 1) / 2147483646; };
const BRIDGE: Pt[] = [[226, 150], [300, 140], [352, 160], [352, 268], [326, 270], [290, 272], [272, 300], [250, 314], [236, 292]];
function pathPoly(c: CanvasRenderingContext2D, p: Pt[]) { c.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]); c.closePath(); }

function buildStatic() {
  const S = 2, SW = W * S, SH = H * S;
  const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const sh = mk(SW, SH), sx = sh.getContext('2d')!;
  sx.setTransform(S, 0, 0, S, 0, 0); sx.fillStyle = '#fff'; sx.strokeStyle = '#fff'; sx.lineJoin = 'round';
  IDS.forEach(id => { sx.beginPath(); pathPoly(sx, REST[id]); sx.fill(); sx.lineWidth = CH[id].wall * 2; sx.stroke(); });
  sx.beginPath(); pathPoly(sx, BRIDGE); sx.fill();
  const id0 = sx.getImageData(0, 0, SW, SH).data;
  const A = new Float32Array(SW * SH); for (let i = 0; i < A.length; i++) A[i] = id0[i * 4 + 3] / 255;
  const B = boxBlur(boxBlur(A, SW, SH, 9), SW, SH, 9);
  const M = new Float32Array(SW * SH); for (let i = 0; i < M.length; i++) M[i] = sstep(0.42, 0.58, B[i]);
  const E = boxBlur(boxBlur(M, SW, SH, 11), SW, SH, 11);

  const tex = mk(SW, SH), tx = tex.getContext('2d')!;
  tx.setTransform(S, 0, 0, S, 0, 0);
  const g = tx.createLinearGradient(110, 130, 480, 540);
  g.addColorStop(0, '#d98c7f'); g.addColorStop(0.45, '#c46a64'); g.addColorStop(0.8, '#a44c4f'); g.addColorStop(1, '#84343b');
  tx.fillStyle = g; tx.fillRect(0, 0, W, H);
  tx.lineWidth = 0.7;   // myocardial fibres run parallel to each cavity wall
  IDS.forEach(id => {
    const ch = CH[id], n = Math.round(ch.wall * 1.6);
    for (let i = 0; i < n; i++) {
      tx.strokeStyle = i % 2 ? `rgba(255,220,206,${0.05 + rand() * 0.06})` : `rgba(90,14,24,${0.05 + rand() * 0.07})`;
      tx.beginPath(); pathPoly(tx, smoothClosed(offsetArc(ch.poly, 0, ch.poly.length - 1, 1 + ch.wall * 1.05 * (i / n)))); tx.stroke();
    }
  });
  for (let i = 0; i < 9000; i++) { tx.fillStyle = rand() < 0.5 ? 'rgba(255,228,214,.07)' : 'rgba(70,6,16,.08)'; tx.fillRect(rand() * W, rand() * H, 0.6 + rand() * 1.3, 0.5 + rand() * 0.6); }
  const img = tx.getImageData(0, 0, SW, SH), d = img.data, Lx = -0.55, Ly = -0.83;
  for (let y = 1; y < SH - 1; y++) for (let x = 1; x < SW - 1; x++) {
    const i = y * SW + x, m = M[i];
    if (m < 0.004) { d[i * 4 + 3] = 0; continue; }
    const e = clamp01((E[i] - 0.5) * 2.4);
    const gx = E[i + 1] - E[i - 1], gy = E[i + SW] - E[i - SW], gl = Math.hypot(gx, gy) || 1;
    const lam = Math.max(0, (-gx / gl) * Lx + (-gy / gl) * Ly), edge = (1 - e) ** 2.2, shade = 0.72 + 0.28 * sstep(0, 0.55, e);
    let r = d[i * 4] * shade, gg = d[i * 4 + 1] * shade, b = d[i * 4 + 2] * shade;
    r += (130 - r) * edge * 0.5; gg += (34 - gg) * edge * 0.5; b += (44 - b) * edge * 0.5;
    const hl = lam * edge * 0.6 + edge * 0.05;
    r += (255 - r) * hl * 0.7; gg += (215 - gg) * hl * 0.6; b += (205 - b) * hl * 0.6;
    d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = m * 255;
  }
  tx.putImageData(img, 0, 0);
  // epicardial fat: lumpy yellow along the right AV groove, the inferior (acute) margin and the left AV groove
  const fatAlong = (pts: Pt[], r0: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const p = polyAt(pts, (polyLen(pts) * (i + rand() * 0.6)) / n), r = r0 * (0.6 + rand() * 0.6);
      const fg = tx.createRadialGradient(p[0] - r * 0.3, p[1] - r * 0.35, 0.5, p[0], p[1], r);
      fg.addColorStop(0, '#fbe6a6'); fg.addColorStop(0.55, '#e9c06a'); fg.addColorStop(1, '#b98535');
      tx.fillStyle = fg; tx.beginPath(); tx.arc(p[0], p[1], r, 0, Math.PI * 2); tx.fill();
    }
  };
  fatAlong(smooth(offsetArc(CH.rv.poly, 9, 13, CH.rv.wall - 1)), 10, 34);
  fatAlong([[156, 322], [160, 346], [170, 362]], 9, 5);
  fatAlong([[478, 258], [482, 272], [480, 288]], 7, 6);
  const vesselX = (p: Pt, r: number, col: string) => { tx.fillStyle = col; tx.beginPath(); tx.arc(p[0], p[1], r, 0, Math.PI * 2); tx.fill(); tx.fillStyle = 'rgba(30,6,12,.85)'; tx.beginPath(); tx.arc(p[0], p[1], r * 0.45, 0, Math.PI * 2); tx.fill(); };
  vesselX([160, 338], 4, '#b8323f'); vesselX([166, 354], 3.2, '#4e5aa2');      // RCA + small cardiac vein
  vesselX([480, 266], 3.4, '#b8323f'); vesselX([479, 281], 2.8, '#4e5aa2');      // circumflex + great cardiac vein
  vesselX([300, 532], 3, '#b8323f');                                            // acute marginal branch
  const mask = mk(W, H), mx = mask.getContext('2d')!, mi = mx.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) mi.data[(y * W + x) * 4 + 3] = M[(y * S) * SW + x * S] * 255;
  mx.putImageData(mi, 0, 0);
  return { tex, mask };
}

// ---------------------------------------------------------------- text
export function electricalText(a: Activation, mo: Morph): string {
  if (a.ventChaos > 0) return 'Ventricular fibrillation: chaotic electrical activity, no coordinated contraction';
  if (a.vent !== null) {
    if (a.ventOrigin === 'paced') return 'Paced beat: activation spreads slowly through muscle from the lead tip at the RV apex (wide QRS)';
    if (a.ventOrigin === 'lv' || a.ventOrigin === 'rv') return `Ventricular beat: starts in the ${a.ventOrigin === 'lv' ? 'left' : 'right'} ventricle and spreads slowly through muscle (wide QRS)`;
    if (mo.delta && a.vent < 0.35) return 'Delta wave: the accessory pathway pre-excites the left ventricle before the normal impulse arrives';
    if (mo.bbb === 'rbbb') return 'QRS in RBBB: the right bundle is blocked, so the right ventricle is activated late, muscle to muscle';
    if (mo.bbb === 'lbbb') return 'QRS in LBBB: the left bundle is blocked, so the left ventricle is activated late from the right';
    return 'QRS: the septum first (left to right), then the bundle branches and Purkinje fibres activate both ventricles';
  }
  if (a.repol !== null) return a.repol < 0.42 ? 'ST segment: the ventricles are fully depolarised (plateau)' : 'T wave: the ventricles repolarise';
  if (a.blocked) return 'Blocked P wave: the impulse dies in the AV node and the ventricles are not activated';
  if (a.av !== null) return mo.delta ? 'Short PR: the impulse crosses early through the accessory pathway' : 'PR segment: the AV node delays the impulse while the atria finish emptying';
  if (a.atria !== null) return "P wave: the SA node fires; the wave crosses the right atrium, then reaches the left via Bachmann's bundle";
  if (a.flutterPhase !== null) return 'Atrial flutter: a re-entry circuit spins around the tricuspid ring (~300/min)';
  if (a.atrialChaos > 0) return 'Atrial fibrillation: chaotic atrial wavelets; the AV node lets some through at random';
  return 'Electrical diastole (TP): the SA node cells drift towards their next firing';
}

interface Cell { kind: 'res' | 'move'; ch?: ChamberId; r: Pt; path?: Pt[]; s: number; len: number; to?: ChamberId | 'exit'; oxy: boolean; speed: number; inner?: number }

export interface HeartSectionProps { model: EcgModel; clock: Clock; labels?: boolean; sound?: boolean; height?: number | string }

export default function HeartSection({ model, clock, labels = true, sound = false, height }: HeartSectionProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const capRef = useRef<HTMLDivElement>(null);
  const efRef = useRef<HTMLDivElement>(null);
  const [cond, setCond] = useState(true);
  const [blood, setBlood] = useState(true);
  const [times, setTimes] = useState(false);
  const opts = useRef({ model, labels, sound, cond, blood, times });
  opts.current = { model, labels, sound, cond, blood, times };

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    const st = buildStatic();
    const glow = document.createElement('canvas'); glow.width = W; glow.height = H; const gx = glow.getContext('2d')!;
    const fmask = document.createElement('canvas'); fmask.width = W; fmask.height = H; const fx = fmask.getContext('2d')!;
    let raf = 0, last = performance.now(), lastT = clock.now();
    let audio: AudioContext | null = null;
    let lastS1: number | null = null, lastS2: number | null = null, s1Flash = 0, s2Flash = 0;
    let sc: Record<ChamberId, number> = { ra: 1, la: 1, rv: 1, lv: 1 };
    let lastVent = -10, lastAtria = -10;

    const cells: Cell[] = [];
    const pos = (c: Cell) => xf(CH[c.ch!], c.r, sc[c.ch!]);
    const randIn = (id: ChamberId): Pt => {
      const [x0, y0, x1, y1] = BOX[id];
      for (let k = 0; k < 40; k++) { const p: Pt = [x0 + Math.random() * (x1 - x0), y0 + Math.random() * (y1 - y0)]; if (inside(p, SAFE[id])) return p; }
      return centroid(SAFE[id]);
    };
    const count = (ch: ChamberId) => { let n = 0; for (const c of cells) if ((c.kind === 'res' && c.ch === ch) || (c.kind === 'move' && c.to === ch)) n++; return n; };
    const resCount = (ch: ChamberId) => { let n = 0; for (const c of cells) if (c.kind === 'res' && c.ch === ch) n++; return n; };
    IDS.forEach(id => { for (let i = 0; i < CH[id].cap * 0.75; i++) cells.push({ kind: 'res', ch: id, r: randIn(id), s: 0, len: 0, oxy: CH[id].oxy, speed: 0 }); });
    const send = (c: Cell, path: Pt[], to: ChamberId | 'exit', speed: number, inner: number) => {
      c.kind = 'move'; c.path = path; c.len = polyLen(path); c.s = 0; c.to = to; c.speed = speed * (0.85 + Math.random() * 0.3); c.ch = undefined; c.inner = inner;
    };
    const pickNear = (ch: ChamberId, p: Pt) => {
      let best: Cell | null = null, bd = 1e9;
      for (const c of cells) if (c.kind === 'res' && c.ch === ch) { const w = pos(c); const d = (w[0] - p[0]) ** 2 + (w[1] - p[1]) ** 2; if (d < bd) { bd = d; best = c; } }
      return best;
    };
    const thump = (f: number, dur: number) => {
      if (!opts.current.sound) return;
      try {
        audio ??= new AudioContext();
        const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime;
        o.type = 'sine'; o.frequency.setValueAtTime(f * 1.6, t0); o.frequency.exponentialRampToValueAtTime(f, t0 + dur);
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + dur + 0.02);
      } catch { /* audio unavailable */ }
    };

    const resize = () => { const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio); cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr)); };
    const ro = new ResizeObserver(resize); ro.observe(cv); resize();
    let visible = true;
    const io = new IntersectionObserver(es => { visible = es[0]?.isIntersecting ?? true; }); io.observe(cv);

    const line = (p: Pt[]) => { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); };
    const vessel = (key: VesselKey, pts: Pt[] = PATH[key]) => {
      const w = VESSEL_W[key], venous = VENOUS.has(key), sp = smooth(pts, 10);
      ctx.strokeStyle = venous ? '#252b62' : '#561420'; ctx.lineWidth = w + 10; line(sp); ctx.stroke();
      ctx.strokeStyle = venous ? '#5d69b6' : '#c4565b'; ctx.lineWidth = w + 6; line(sp); ctx.stroke();
      ctx.strokeStyle = venous ? '#1c2150' : '#3e0b15'; ctx.lineWidth = w - 2; line(sp); ctx.stroke();
      ctx.strokeStyle = venous ? 'rgba(160,175,255,.10)' : 'rgba(255,150,150,.10)'; ctx.lineWidth = w * 0.45; line(sp); ctx.stroke();
      ctx.save(); ctx.translate(-w * 0.3, -w * 0.2); ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 2.4; line(sp); ctx.stroke(); ctx.restore();
    };
    const cavity = (id: ChamberId, poly: Pt[]) => {
      const [x0, y0, x1, y1] = BOX[id], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const g = ctx.createRadialGradient(cx, cy - (y1 - y0) * 0.15, 4, cx, cy, Math.max(x1 - x0, y1 - y0) * 0.6);
      if (CH[id].oxy) { g.addColorStop(0, '#5a1720'); g.addColorStop(0.7, '#350a12'); g.addColorStop(1, '#22050a'); }
      else { g.addColorStop(0, '#3a2440'); g.addColorStop(0.7, '#22142c'); g.addColorStop(1, '#140b1c'); }
      ctx.fillStyle = g; ctx.beginPath(); pathPoly(ctx, poly); ctx.fill();
    };
    const endo = (poly: Pt[]) => {
      ctx.save(); ctx.beginPath(); pathPoly(ctx, poly); ctx.clip();
      ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 12; ctx.beginPath(); pathPoly(ctx, poly); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = 'rgba(255,200,190,.55)'; ctx.lineWidth = 1.4; ctx.beginPath(); pathPoly(ctx, poly); ctx.stroke();
    };
    const strand = (pts: Pt[], w: number) => {
      const sp = smooth(pts, 8);
      ctx.strokeStyle = 'rgba(40,6,12,.6)'; ctx.lineWidth = w + 2.5; line(sp); ctx.stroke();
      ctx.strokeStyle = '#a94d4f'; ctx.lineWidth = w; line(sp); ctx.stroke();
      ctx.save(); ctx.translate(-0.8, -1.2); ctx.strokeStyle = 'rgba(255,205,195,.35)'; ctx.lineWidth = Math.max(1, w * 0.25); line(sp); ctx.stroke(); ctx.restore();
    };
    const papillary = (base: Pt, tip: Pt, wid: number, chords: Pt[]) => {
      const dx = tip[0] - base[0], dy = tip[1] - base[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
      ctx.strokeStyle = 'rgba(248,238,228,.6)'; ctx.lineWidth = 0.8;
      for (const c of chords) for (const o of [-0.3, 0, 0.3]) { line([[tip[0] + nx * o * wid, tip[1] + ny * o * wid], [c[0] + o * 4, c[1]]]); ctx.stroke(); }
      const g = ctx.createLinearGradient(base[0] + nx * wid, base[1] + ny * wid, base[0] - nx * wid, base[1] - ny * wid);
      g.addColorStop(0, '#dc8f84'); g.addColorStop(0.5, '#b55c5b'); g.addColorStop(1, '#6e2530');
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(base[0] + nx * wid, base[1] + ny * wid);
      ctx.quadraticCurveTo(base[0] + dx * 0.6 + nx * wid * 0.6, base[1] + dy * 0.6 + ny * wid * 0.6, tip[0] + nx * 3, tip[1] + ny * 3);
      ctx.quadraticCurveTo(tip[0] + (dx / L) * 5, tip[1] + (dy / L) * 5, tip[0] - nx * 3, tip[1] - ny * 3);
      ctx.quadraticCurveTo(base[0] + dx * 0.6 - nx * wid * 0.6, base[1] + dy * 0.6 - ny * wid * 0.6, base[0] - nx * wid, base[1] - ny * wid);
      ctx.closePath(); ctx.fill();
    };
    const dot = (p: Pt, oxy: boolean, rot: number) => { ctx.fillStyle = oxy ? OXY : DEOXY; ctx.beginPath(); ctx.ellipse(p[0], p[1], 3.2, 2.4, rot, 0, Math.PI * 2); ctx.fill(); };
    const drawResidents = (id: ChamberId) => { for (const c of cells) if (c.kind === 'res' && c.ch === id) { const p = pos(c); dot(p, c.oxy, p[0] * 0.05); } };
    const spark = (q: Pt, col: string, a: number, r = 11) => {
      const g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r);
      g.addColorStop(0, `rgba(255,255,240,${a})`); g.addColorStop(0.35, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    };
    const pathway = (pts: Pt[], col: string, p: number, fade: number, width = 2.6, blocked = false) => {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(30,6,10,.5)'; ctx.lineWidth = width + 2; line(pts); ctx.stroke();
      ctx.globalAlpha = blocked ? 0.95 : 0.6; ctx.strokeStyle = blocked ? COL.block : col; ctx.lineWidth = width; line(pts); ctx.stroke(); ctx.globalAlpha = 1;
      if (blocked || p <= 0 || fade <= 0.01) return;
      const L = polyLen(pts), target = L * clamp01(p), lit: Pt[] = [pts[0]]; let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (acc + l >= target) { lit.push(lerp(pts[i - 1], pts[i], l ? (target - acc) / l : 0)); break; }
        acc += l; lit.push(pts[i]);
      }
      ctx.globalAlpha = 0.22 * fade; ctx.strokeStyle = col; ctx.lineWidth = width + 9; line(lit); ctx.stroke();
      ctx.globalAlpha = fade; ctx.lineWidth = width + 0.6; line(lit); ctx.stroke();
      ctx.globalAlpha = 0.85 * fade; ctx.strokeStyle = '#fffbe8'; ctx.lineWidth = Math.max(0.8, width * 0.35); line(lit); ctx.stroke();
      ctx.globalAlpha = 1;
      if (p < 1) spark(lit[lit.length - 1], col, 1);
    };
    const node = (q: Pt, r: number, glowA: number) => {
      if (glowA > 0.02) spark(q, COL.node, Math.min(1, glowA), r * 3.2);
      const g = ctx.createRadialGradient(q[0] - r * 0.3, q[1] - r * 0.3, 0, q[0], q[1], r);
      g.addColorStop(0, '#fff6c8'); g.addColorStop(0.5, COL.node); g.addColorStop(1, '#a86a00');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(q[0], q[1], r * 1.25, r * 0.8, -0.5, 0, Math.PI * 2); ctx.fill();
    };
    const xMark = (q: Pt) => {
      ctx.strokeStyle = '#ff3b4e'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(q[0] - 6, q[1] - 6); ctx.lineTo(q[0] + 6, q[1] + 6); ctx.moveTo(q[0] + 6, q[1] - 6); ctx.lineTo(q[0] - 6, q[1] + 6); ctx.stroke();
    };
    /** AV valve leaflet tips: hinged at the annulus, swinging from meeting (shut) to hanging along the flow (open). */
    const avTips = (ann: [Pt, Pt], open: number, flow: Pt, wa: number): [Pt, Pt] => {
      const [a, b] = ann, meet = add(lerp(a, b, wa), mul(norm(flow), 8));
      const tip = (h: Pt, other: Pt) => {
        const len = Math.hypot(...sub(meet, h)) * 1.04, shutDir = norm(sub(meet, h)), openDir = norm(add(norm(flow), mul(norm(sub(h, other)), 0.22)));
        return add(h, mul(norm(lerp(shutDir, openDir, open)), len));
      };
      return [tip(a, b), tip(b, a)];
    };

    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      const now = performance.now();
      const dtReal = Math.min(0.05, (now - last) / 1000); last = now;
      const o = opts.current, mo = o.model.morph, t = clock.now();
      let dt = t - lastT; lastT = t;
      if (dt < 0 || dt > 0.5) dt = 0;
      const m = mechanics(o.model, t);
      const act = o.model.activation(t);
      if (act.vent !== null) lastVent = t;
      if (act.atria !== null) lastAtria = t;
      if (t < lastVent) lastVent = -10;
      if (t < lastAtria) lastAtria = -10;
      sc = { ra: chamberScale('ra', m), la: chamberScale('la', m), rv: chamberScale('rv', m), lv: chamberScale('lv', m) };
      if (m.s1 !== null && m.s1 !== lastS1 && t - m.s1 < 0.08) { s1Flash = 1; thump(48, 0.14); }
      if (m.s2 !== null && m.s2 !== lastS2 && t - m.s2 < 0.08) { s2Flash = 1; thump(70, 0.09); }
      lastS1 = m.s1; lastS2 = m.s2;
      s1Flash = Math.max(0, s1Flash - dtReal * 2.2); s2Flash = Math.max(0, s2Flash - dtReal * 2.2);
      const cav = Object.fromEntries(IDS.map(id => [id, cavPoly(id, sc[id])])) as Record<ChamberId, Pt[]>;
      const T = (id: ChamberId, pts: Pt[]) => pts.map(p => xf(CH[id], p, sc[id]));

      // ---- blood flow ----
      const triMid = lerp(TRI[0], TRI[1], 0.5), mitMid = lerp(MIT[0], MIT[1], 0.45), aoMid = lerp(AOV[0], AOV[1], 0.5), lvot: Pt = [306, 292];
      if (dt > 0) {
        const quota = (n: number) => { const x = n * dt; return Math.floor(x) + (Math.random() < x - Math.floor(x) ? 1 : 0); };
        for (const [ch, keys, oxy] of [['ra', ['svc', 'ivc'], false], ['la', ['pv1', 'pv2'], true]] as const) {
          const need = Math.round(CH[ch].cap * m[ch]) - count(ch);
          for (let i = 0; i < Math.min(quota(160), need); i++) {
            const r = randIn(ch), c: Cell = { kind: 'res', r, s: 0, len: 0, oxy, speed: 0 };
            cells.push(c); send(c, [...PATH[keys[Math.random() < 0.5 ? 0 : 1]], xf(CH[ch], r, sc[ch])], ch, 1000, 0);
          }
        }
        for (const [a, v, valve, mid] of [['ra', 'rv', 'tricuspid', triMid], ['la', 'lv', 'mitral', mitMid]] as const) {
          if (m[valve] < 0.5) continue;
          const need = Math.round(CH[v].cap * m[v]) - count(v);
          for (let i = 0; i < Math.min(quota(480), need); i++) {
            const c = pickNear(a, mid); if (!c) break;
            const start = pos(c), r = randIn(v);
            send(c, [start, add(mid, [0, -10]), add(mid, [0, 16]), xf(CH[v], r, sc[v])], v, 1100, 1e9);
          }
        }
        if (m.pulmonary >= 0.4) {
          const excess = resCount('rv') - Math.round(CH.rv.cap * m.rv);
          for (let i = 0; i < Math.min(quota(700), excess); i++) {
            const c = pickNear('rv', PATH.rvot[0]); if (!c) break;
            const p0 = pos(c); send(c, [p0, ...PATH.rvot, ...(Math.random() < 0.5 ? PATH.pa.slice(1) : PATH.rpa)], 'exit', 1500, polyLen([p0, ...PATH.rvot, PATH.pa[1]]));
          }
        }
        if (m.aortic >= 0.4) {
          const excess = resCount('lv') - Math.round(CH.lv.cap * m.lv);
          for (let i = 0; i < Math.min(quota(700), excess); i++) {
            const c = pickNear('lv', lvot); if (!c) break;
            const p0 = pos(c); send(c, [p0, lvot, aoMid, ...AO_ROOT.slice(1), ...PATH.ao.slice(1)], 'exit', 1600, polyLen([p0, lvot, aoMid, ...AO_ROOT.slice(1)]));
          }
        }
      }
      const pace = clock.paused ? 0 : Math.max(0.12, Math.min(1, clock.speed * 1.6));
      for (let i = cells.length - 1; i >= 0; i--) {
        const c = cells[i];
        if (c.kind === 'move') {
          c.s += c.speed * dt;
          if (c.s >= c.len) {
            if (c.to === 'exit') { cells.splice(i, 1); continue; }
            const id = c.to as ChamberId; c.kind = 'res'; c.ch = id;
            const r = unxf(CH[id], c.path![c.path!.length - 1], sc[id]); c.r = inside(r, SAFE[id]) ? r : randIn(id);
          }
        } else if (pace > 0) {
          const nr: Pt = [c.r[0] + (Math.random() - 0.5) * 2.4, c.r[1] + (Math.random() - 0.5) * 2.4];
          if (inside(nr, SAFE[c.ch!])) c.r = nr;
        }
      }

      // ---- draw ----
      const cw = cv.width, chh = cv.height, k = Math.min(cw / W, chh / H);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const bg = ctx.createRadialGradient(cw / 2, chh * 0.45, 10, cw / 2, chh / 2, Math.max(cw, chh) * 0.75);
      bg.addColorStop(0, '#1d2333'); bg.addColorStop(1, '#05070b');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, chh);
      ctx.setTransform(k, 0, 0, k, (cw - W * k) / 2, (chh - H * k) / 2);
      ctx.translate(300, 262); ctx.scale(0.93, 0.93); ctx.translate(-300, -270);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const showCells = o.blood, cellA = o.cond ? 0.55 : 1;
      // a moving cell is drawn behind the heart while it is in a great vessel, in front while it crosses a valve
      const behind = (c: Cell) => c.kind === 'move' && (c.to === 'exit' ? c.s >= (c.inner ?? 0) : c.to === 'ra' || c.to === 'la');
      const front = (c: Cell) => c.kind === 'move' && !behind(c);

      // great vessels behind the heart; the arch gives off its three branches
      vessel('rpa');
      for (const [x, y, w] of [[340, 62, 16], [382, 50, 14], [424, 52, 14]] as [number, number, number][]) {
        ctx.strokeStyle = '#561420'; ctx.lineWidth = w + 8; line([[x, y], [x - 8, -10]]); ctx.stroke();
        ctx.strokeStyle = '#c4565b'; ctx.lineWidth = w + 4; line([[x, y], [x - 8, -10]]); ctx.stroke();
      }
      vessel('ao'); vessel('svc'); vessel('ivc'); vessel('pv1'); vessel('pv2');
      if (showCells) { ctx.globalAlpha = cellA; for (const c of cells) if (behind(c)) dot(polyAt(c.path!, c.s), c.oxy, c.s * 0.05); ctx.globalAlpha = 1; }

      // muscle, the openings of the great veins, then the cavities as they are at this moment
      ctx.drawImage(st.tex, 0, 0, W, H);
      ctx.strokeStyle = '#1b1129'; ctx.lineWidth = 30; line([[164, 126], [166, 166]]); ctx.stroke(); line([[146, 294], [150, 332]]); ctx.stroke();
      ctx.strokeStyle = '#2d070e'; ctx.lineWidth = 15; line([[466, 192], [494, 189]]); ctx.stroke(); line([[464, 230], [492, 234]]); ctx.stroke();
      (['rv', 'lv', 'ra', 'la'] as ChamberId[]).forEach(id => cavity(id, cav[id]));
      // RV: coarse trabeculae; LV: fine apical trabeculae; RA: pectinate muscles
      ctx.save(); ctx.beginPath(); pathPoly(ctx, cav.rv); ctx.clip();
      strand(T('rv', [[188, 470], [222, 440], [258, 470], [296, 452]]), 5); strand(T('rv', [[214, 506], [240, 472], [280, 502]]), 4.5);
      strand(T('rv', [[180, 420], [212, 402], [230, 432]]), 4); strand(T('rv', [[300, 508], [322, 474], [340, 500]]), 4); strand(T('rv', [[172, 380], [202, 372]]), 3.5);
      ctx.restore();
      ctx.save(); ctx.beginPath(); pathPoly(ctx, cav.lv); ctx.clip();
      strand(T('lv', [[384, 486], [410, 470], [436, 490]]), 3.5); strand(T('lv', [[448, 458], [430, 432], [460, 410]]), 3); strand(T('lv', [[398, 502], [420, 494], [428, 506]]), 3);
      ctx.restore();
      ctx.save(); ctx.beginPath(); pathPoly(ctx, cav.ra); ctx.clip(); ctx.strokeStyle = 'rgba(160,80,96,.32)'; ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) { const y0 = 176 + i * 22; line(T('ra', smooth([[100, y0], [124, y0 + 6], [150, y0 + 18]]))); ctx.stroke(); }
      ctx.restore();
      // coronary sinus opening, at the base of the triangle of Koch next to the AV node
      ctx.fillStyle = '#0b0610'; ctx.beginPath(); ctx.ellipse(212, 302, 7, 4.5, 0.3, 0, Math.PI * 2); ctx.fill();
      if (showCells) { ctx.globalAlpha = cellA; IDS.forEach(drawResidents); ctx.globalAlpha = 1; }

      // ---- electrical activity glowing in the muscle ----
      const lvSites = { sep: [326, 380] as Pt, apex: [408, 502] as Pt, lat: [470, 420] as Pt, base: [464, 300] as Pt }, rvSites = { sep: [312, 402] as Pt, mb: [256, 500] as Pt, free: [176, 420] as Pt };
      if (o.cond) {
        gx.setTransform(1, 0, 0, 1, 0, 0); gx.globalCompositeOperation = 'source-over'; gx.clearRect(0, 0, W, H);
        gx.globalCompositeOperation = 'lighten';
        const wave = (q: Pt, r: number, a: number, rgb = '255,170,70') => {
          if (r <= 0.5 || a <= 0) return;
          const g = gx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r), fr = rgb === '255,170,70' ? '255,206,110' : rgb;
          g.addColorStop(0, `rgba(${rgb},${0.13 * a})`); g.addColorStop(Math.max(0, 1 - 14 / r), `rgba(${rgb},${0.2 * a})`); g.addColorStop(1, `rgba(${fr},${0.8 * a})`);
          gx.fillStyle = g; gx.beginPath(); gx.arc(q[0], q[1], r, 0, Math.PI * 2); gx.fill();
        };
        const blob = (q: Pt, r: number, a: number) => {
          if (a <= 0) return;
          const g = gx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r);
          g.addColorStop(0, `rgba(255,214,120,${0.75 * a})`); g.addColorStop(0.5, `rgba(255,160,60,${0.35 * a})`); g.addColorStop(1, 'rgba(255,140,40,0)');
          gx.fillStyle = g; gx.beginPath(); gx.arc(q[0], q[1], r, 0, Math.PI * 2); gx.fill();
        };
        const RING: Pt[] = [[0, 332], [172, 326], [236, 322], [292, 282], [352, 274], [440, 278], [W, 286]];
        const clipTo = (above: boolean) => { gx.beginPath(); gx.moveTo(0, above ? 0 : H); for (const p of RING) gx.lineTo(p[0], p[1]); gx.lineTo(W, above ? 0 : H); gx.closePath(); gx.clip(); };
        gx.save(); clipTo(true);
        if (act.atria !== null) wave(SA, act.atria * 400, 1);
        else if (t - lastAtria < 0.25) { gx.fillStyle = `rgba(255,170,70,${0.18 * (1 - (t - lastAtria) / 0.25)})`; gx.fillRect(0, 0, W, H); }
        if (act.atrialChaos > 0 && act.flutterPhase === null) for (let i = 0; i < 8; i++) { const ph = t * (3 + i * 0.7) + i * 2.1; blob(afPoint(i, ph), 26 + 8 * Math.sin(ph * 2), 0.55 + 0.45 * Math.sin(ph * 3)); }
        if (act.flutterPhase !== null) { const a = act.flutterPhase * Math.PI * 2; blob([186 + Math.cos(a) * 66, 262 + Math.sin(a) * 50], 44, 1); }
        gx.restore();
        gx.save(); clipTo(false);
        if (act.ventChaos > 0) {
          for (let i = 0; i < 9; i++) { const ph = t * (4 + i * 0.9) + i * 1.7; blob([220 + (i % 3) * 90 + Math.sin(ph) * 30, 340 + Math.floor(i / 3) * 70 + Math.cos(ph * 1.2) * 30], 36 + 12 * Math.sin(ph * 2.3), 0.5 + 0.5 * Math.sin(ph * 2.7)); }
        } else if (act.vent !== null) {
          const v = act.vent, sites: [Pt, number][] = [];
          if (act.ventOrigin === 'paced') sites.push([[300, 520], 0]);
          else if (act.ventOrigin === 'lv') sites.push([lvSites.lat, 0]);
          else if (act.ventOrigin === 'rv') sites.push([rvSites.free, 0]);
          else {
            const late = mo.delta ? 0.18 : 0;
            if (mo.delta) sites.push([lvSites.base, 0]);
            if (mo.bbb !== 'lbbb') sites.push([lvSites.sep, late], [lvSites.apex, 0.14 + late], [lvSites.lat, 0.22 + late]);
            else sites.push([[340, 400], 0.3]);
            if (mo.bbb !== 'rbbb') sites.push([rvSites.mb, 0.16 + late], [rvSites.sep, 0.12 + late]);
            else sites.push([[300, 420], 0.32]);
          }
          const R = act.ventOrigin === 'normal' || act.ventOrigin === 'junctional' ? 240 : 320;
          for (const [q, d0] of sites) wave(q, Math.max(0, v - d0) * R, 1);
        } else if (act.repol !== null) {
          const r = act.repol;
          gx.fillStyle = `rgba(255,160,70,${0.16 * (1 - sstep(0.4, 1, r))})`; gx.fillRect(0, 0, W, H);
          if (r > 0.4) { const q = clamp01((r - 0.4) / 0.6); wave([420, 560], q * 440, Math.sin(q * Math.PI) * 0.9, '30,190,255'); }
        } else if (t - lastVent < 0.2) { gx.fillStyle = `rgba(255,170,70,${0.16 * (1 - (t - lastVent) / 0.2)})`; gx.fillRect(0, 0, W, H); }
        gx.restore();
        fx.setTransform(1, 0, 0, 1, 0, 0); fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, W, H);
        fx.drawImage(st.mask, 0, 0); fx.globalCompositeOperation = 'destination-out';
        IDS.forEach(id => { fx.beginPath(); pathPoly(fx, cav[id]); fx.fill(); });
        gx.globalCompositeOperation = 'destination-in'; gx.drawImage(fmask, 0, 0);
        ctx.save(); ctx.globalCompositeOperation = act.vent === null && act.repol !== null && act.repol > 0.4 ? 'source-over' : 'screen'; ctx.drawImage(glow, 0, 0); ctx.restore();
      }

      // moderator band, papillary muscles and chordae
      const triT = avTips(TRI, Math.min(1, m.tricuspid), [0.15, 1], 0.5), mitT = avTips(MIT, Math.min(1, m.mitral), [-0.25, 1], 0.58);
      const mbPts = smooth(T('rv', [[354, 470], [318, 480], [284, 492], [254, 502]]));
      strand(mbPts, 6);
      const pmAL = T('lv', PM.lvAL), pmPM = T('lv', PM.lvPM), pmRV = T('rv', PM.rvA);
      papillary(pmAL[0], pmAL[1], 13, mitT); papillary(pmPM[0], pmPM[1], 12, mitT); papillary(pmRV[0], pmRV[1], 10, triT);
      ctx.strokeStyle = 'rgba(248,238,228,.5)'; ctx.lineWidth = 0.8;
      for (const q of T('rv', [[302, 352], [308, 372]])) { line([q, triT[1]]); ctx.stroke(); }   // septal chordae of the tricuspid
      IDS.forEach(id => endo(cav[id]));

      // aortic root, cut open: the LV outflow tract leads up into it
      const root = smooth(AO_ROOT);
      ctx.strokeStyle = '#8a2a33'; ctx.lineWidth = 46; line(root); ctx.stroke();
      ctx.strokeStyle = '#3a0a13'; ctx.lineWidth = 36; line(root); ctx.stroke();
      ctx.fillStyle = '#3a0a13'; ctx.beginPath(); ctx.moveTo(AOV[0][0] + 2, AOV[0][1] - 2); ctx.lineTo(AOV[1][0] - 2, AOV[1][1] - 2); ctx.lineTo(318, 304); ctx.lineTo(300, 298); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,170,170,.12)'; ctx.lineWidth = 12; line(root); ctx.stroke();
      // pulmonary trunk lies in front of this plane: drawn outside, its outflow tract as a dashed ghost
      vessel('pa');
      ctx.save(); ctx.globalAlpha = 0.3; ctx.setLineDash([4, 5]); ctx.strokeStyle = '#aab6ff'; ctx.lineWidth = 1.3;
      const rv0 = smooth(PATH.rvot);
      for (const side of [-1, 1]) { line(rv0.map((p, i, a) => { const tg = norm(sub(a[Math.min(a.length - 1, i + 1)], a[Math.max(0, i - 1)])); return add(p, mul([tg[1], -tg[0]], 17 * side)); })); ctx.stroke(); }
      ctx.restore();
      if (showCells) { ctx.globalAlpha = cellA; for (const c of cells) if (front(c)) dot(polyAt(c.path!, c.s), c.oxy, c.s * 0.05); ctx.globalAlpha = 1; }

      // valves
      const leaflet = (h: Pt, tip: Pt, bow: Pt) => {
        const mid = add(lerp(h, tip, 0.5), bow);
        ctx.strokeStyle = 'rgba(60,10,20,.7)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(h[0], h[1]); ctx.quadraticCurveTo(mid[0], mid[1], tip[0], tip[1]); ctx.stroke();
        ctx.strokeStyle = '#f2e1cd'; ctx.lineWidth = 3.6; ctx.stroke();
      };
      leaflet(TRI[0], triT[0], [-3, 2]); leaflet(TRI[1], triT[1], [3, 2]);
      leaflet(MIT[0], mitT[0], [-3, 2]); leaflet(MIT[1], mitT[1], [3, 2]);
      { const op = Math.min(1, m.aortic), c = lerp(AOV[0], AOV[1], 0.5); // semilunar cusps
        AOV.forEach((h, i) => leaflet(h, lerp(add(c, [0, -3]), add(h, [i ? -3 : 3, -20]), op), [0, 4 * (1 - op)])); }
      ctx.fillStyle = '#f2e1cd'; [...TRI, ...MIT, ...AOV].forEach(h => { ctx.beginPath(); ctx.arc(h[0], h[1], 3, 0, Math.PI * 2); ctx.fill(); });
      if (!o.cond) {
        const flash = (p: Pt, a: number, txt: string) => {
          if (a <= 0) return;
          ctx.strokeStyle = `rgba(255,236,170,${a * 0.7})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p[0], p[1], 14 + 40 * (1 - a), 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = `rgba(255,236,170,${a})`; ctx.font = '700 16px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(txt, p[0], p[1] + 5);
        };
        flash(triMid, s1Flash, 'S1'); flash(lerp(MIT[0], MIT[1], 0.5), s1Flash, 'S1'); flash(aoMid, s2Flash, 'S2');
      }

      // ---- the conduction system ----
      if (o.cond) {
        const a = act.atria, av = act.av, v = act.vent;
        const normalV = act.ventOrigin === 'normal' || act.ventOrigin === 'junctional';
        const sinceA = t - lastAtria, sinceV = t - lastVent;
        const aFade = a !== null ? 1 : av !== null ? 0.75 : Math.max(0, 1 - sinceA / 0.35) * 0.7;
        const vFade = v !== null ? (v < 0.6 ? 1 : 1 - (v - 0.6) * 1.2) : Math.max(0, 0.5 - sinceV * 2);
        const pa = a !== null ? a : av !== null || sinceA < 0.35 ? 1 : 0;
        pathway(C.ant, COL.atrial, clamp01(pa * 1.5), aFade, 2.4);
        pathway(C.mid, COL.atrial, clamp01(pa * 1.6), aFade, 2.2);
        pathway(C.post, COL.atrial, clamp01(pa * 1.25), aFade, 2.2);
        pathway(C.bach, COL.atrial, clamp01((pa - 0.08) * 1.5), aFade, 2.6);
        for (const tw of C.bachTw) pathway(tw, COL.atrial, clamp01((pa - 0.55) * 3), aFade, 1.6);
        const hisP = av !== null ? clamp01((av - 0.7) / 0.3) : v !== null || sinceV < 0.2 ? 1 : 0;
        const vv = v !== null && normalV ? v : v === null && sinceV < 0.25 && normalV ? 1 : 0;
        const late = mo.delta ? 0.12 : 0, lb = mo.bbb === 'lbbb', rb = mo.bbb === 'rbbb';
        pathway(C.his, COL.his, hisP, normalV ? Math.max(av !== null ? 1 : 0, vFade) : 0, 3.4);
        for (const f of C.fan) pathway(f, COL.lbb, clamp01((vv - late) * 5), vFade * 0.7, 1.3, lb);
        pathway(C.lbb, COL.lbb, clamp01((vv - late) * 8), vFade, 3.2, lb);
        pathway(C.lpf, COL.lbb, clamp01((vv - late - 0.1) * 3.4), vFade, 2.4, lb);
        pathway(C.laf, COL.lbb, clamp01((vv - late - 0.1) * 3.6), vFade, 2.4, lb);
        pathway(C.rbb, COL.rbb, clamp01((vv - late) * 4.4), vFade, 2.6, rb);
        pathway(mbPts, COL.rbb, clamp01((vv - late - 0.22) * 6), vFade, 2.2, rb);
        pathway(C.purkL, COL.purk, clamp01((vv - late - 0.16) * 2.2), vFade, 1.5, false);
        pathway(C.purkR, COL.purk, clamp01((vv - late - 0.3) * 3), vFade, 1.4, rb);
        ctx.strokeStyle = COL.purk; ctx.lineWidth = 0.9;
        const twLit = clamp01((vv - late - 0.2) * 2);
        C.twigs.forEach(([p, q], i) => { ctx.globalAlpha = twLit * C.twigs.length > i ? 0.8 * vFade + 0.2 : 0.22; line([p, q]); ctx.stroke(); });
        ctx.globalAlpha = 1;
        if (lb) xMark(polyAt(C.lbb, polyLen(C.lbb) * 0.5));
        if (rb) xMark(polyAt(C.rbb, polyLen(C.rbb) * 0.3));
        if (mo.delta) { // accessory pathway (bundle of Kent) across the left lateral AV ring
          const ap = smooth([[480, 240], [498, 262], [492, 292], [470, 306]]);
          const apP = a !== null ? clamp01((a - 0.35) * 2.5) : av !== null || (v !== null && v < 0.4) ? 1 : 0;
          pathway(ap, COL.ap, apP, a !== null || av !== null || v !== null ? 1 : 0, 3.4);
        }
        if (act.atrialChaos > 0 && act.flutterPhase === null) for (let i = 0; i < 8; i++) { const ph = t * (3 + i * 0.7) + i * 2.1, f = 0.5 + 0.5 * Math.sin(ph * 3); if (f > 0.35) spark(afPoint(i, ph), COL.atrial, f, 10); }
        if (act.flutterPhase !== null) {
          ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(255,176,32,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(186, 262, 66, 50, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
          const ang = act.flutterPhase * Math.PI * 2; spark([186 + Math.cos(ang) * 66, 262 + Math.sin(ang) * 50], COL.atrial, 1, 14);
        }
        node(SA, 6.5, a !== null ? Math.max(0, 1 - a * 3) : act.atrialChaos > 0 ? 0 : 0.18 + 0.12 * Math.sin(now / 300));
        node(AVN, 5.5, av !== null ? 0.55 + 0.35 * Math.sin(now / 90) : act.ventOrigin === 'junctional' && v !== null ? 1 : act.atrialChaos > 0 ? 0.35 + 0.3 * Math.max(0, Math.sin(t * 23)) : 0.12);
        if (act.blocked) { ctx.strokeStyle = `rgba(255,59,78,${0.6 + 0.4 * Math.sin(now / 80)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(AVN[0], AVN[1], 13, 0, Math.PI * 2); ctx.stroke(); xMark([AVN[0] + 18, AVN[1] + 18]); }
        if (act.ventOrigin === 'paced') { const q: Pt = [300, 512]; ctx.strokeStyle = '#cfd6e4'; ctx.lineWidth = 2.5; line(smooth([[164, 60], [176, 240], [210, 330], [270, 440], q])); ctx.stroke(); ctx.fillStyle = '#e8edf7'; ctx.beginPath(); ctx.arc(q[0], q[1], 3.5, 0, Math.PI * 2); ctx.fill(); if (v !== null && v < 0.3) spark(q, '#ffffff', 1, 18); }
        if ((act.ventOrigin === 'lv' || act.ventOrigin === 'rv') && v !== null && v < 0.3) spark(act.ventOrigin === 'lv' ? lvSites.lat : rvSites.free, '#ff6a3d', 1, 18);
      }

      // ---- labels ----
      const small = cv.clientWidth < 480, zs = small ? 1.45 : 1;
      if (o.labels) {
        ctx.textAlign = 'center'; ctx.font = `600 ${12 * zs}px Inter, system-ui, sans-serif`; ctx.fillStyle = 'rgba(255,236,228,.62)';
        ctx.fillText(small ? 'RA' : 'Right atrium', 172, 236); ctx.fillText(small ? 'LA' : 'Left atrium', 414, 222);
        ctx.fillText(small ? 'RV' : 'Right ventricle', 250, 392); ctx.fillText(small ? 'LV' : 'Left ventricle', 412, 336);
        ctx.textAlign = 'left';
        const tag = (txt: string, p: Pt, col: string, to?: Pt, right = false) => {
          ctx.font = `600 ${12 * zs}px Inter, system-ui, sans-serif`;
          const w = ctx.measureText(txt).width + 14, x0 = right ? Math.min(W - 8 - w, p[0]) : p[0];
          if (to) { ctx.strokeStyle = 'rgba(232,237,247,.55)'; ctx.lineWidth = 1.1; line([[right ? x0 : x0 + w, p[1] - 4 * zs], to]); ctx.stroke(); ctx.fillStyle = 'rgba(232,237,247,.9)'; ctx.beginPath(); ctx.arc(to[0], to[1], 2.2, 0, Math.PI * 2); ctx.fill(); }
          ctx.fillStyle = 'rgba(6,9,16,.82)'; ctx.beginPath(); ctx.roundRect(x0, p[1] - 14.5 * zs, w, 20 * zs, 10 * zs); ctx.fill();
          ctx.fillStyle = col; ctx.fillText(txt, x0 + 7, p[1]);
        };
        if (o.cond) {
          tag(small ? 'SA node' : 'Sinoatrial (SA) node', [8, small ? 96 : 104], COL.node, SA);
          if (!small) tag('Internodal tracts', [8, 196], COL.atrial, polyAt(C.post, polyLen(C.post) * 0.22));
          tag(small ? 'AV node' : 'Atrioventricular (AV) node', [8, small ? 296 : 290], COL.node, AVN);
          tag(small ? 'His bundle' : 'Bundle of His', [8, small ? 352 : 340], COL.his, polyAt(C.his, polyLen(C.his) * 0.6));
          tag(small ? 'Right bundle' : 'Right bundle branch', [8, small ? 412 : 404], COL.rbb, polyAt(C.rbb, polyLen(C.rbb) * 0.55));
          if (!small) tag('Moderator band', [8, 452], '#e3b0a8', polyAt(mbPts, polyLen(mbPts) * 0.6));
          tag(small ? 'Purkinje' : 'Purkinje fibres', [8, small ? 476 : 500], COL.purk, polyAt(C.purkR, polyLen(C.purkR) * 0.3));
          tag(small ? "Bachmann's" : "Bachmann's bundle", [W, small ? 140 : 132], COL.atrial, polyAt(C.bach, polyLen(C.bach) * 0.82), true);
          tag(small ? 'Left bundle' : 'Left bundle branch', [W, small ? 372 : 364], COL.lbb, polyAt(C.lbb, polyLen(C.lbb) * 0.75), true);
          if (!small) tag('Anterior fascicle', [W, 404], COL.lbb, polyAt(C.laf, polyLen(C.laf) * 0.75), true);
          if (!small) tag('Posterior fascicle', [W, 520], COL.lbb, polyAt(C.lpf, polyLen(C.lpf) * 0.8), true);
          if (!small) tag('Purkinje fibres', [W, 462], COL.purk, polyAt(C.purkL, polyLen(C.purkL) * 0.3), true);
          if (mo.delta) tag('Accessory pathway', [W, 304], COL.ap, [496, 268], true);
        } else {
          const vc = (op: number) => (op > 0.5 ? '#9ff0c2' : '#f7ead8');
          tag(`Tricuspid ${m.tricuspid > 0.5 ? 'open' : 'shut'}`, [8, 360], vc(m.tricuspid), triMid);
          tag(`Mitral ${m.mitral > 0.5 ? 'open' : 'shut'}`, [W, 320], vc(m.mitral), lerp(MIT[0], MIT[1], 0.5), true);
          tag(`Aortic ${m.aortic > 0.5 ? 'open' : 'shut'}`, [W, 270], vc(m.aortic), aoMid, true);
          tag(`Pulmonary ${m.pulmonary > 0.5 ? 'open' : 'shut'}`, [W, 136], vc(m.pulmonary), PATH.pa[0], true);
          if (!small) { tag('From body (SVC)', [8, 40], '#aab6ff'); tag('From lower body (IVC)', [8, 548], '#aab6ff'); tag('From lungs', [W, 212], '#ff9aa5', undefined, true); tag('Aorta to body', [W, 30], '#ff9aa5', undefined, true); }
        }
      }
      if (o.cond && o.times) { // typical activation times, seconds after the SA node fires (Guyton & Hall)
        ctx.textAlign = 'center'; ctx.font = `700 ${11 * zs}px Inter, system-ui, sans-serif`;
        const TT: [string, Pt, boolean][] = [
          ['0.00', [SA[0] + 16, SA[1] + 20], true], ['0.03', [124, 262], true], ['0.03', [AVN[0] - 16, AVN[1] - 14], true], ['0.04', [212, 192], true],
          ['0.07', [378, 196], true], ['0.09', [452, 238], true], ['0.12', [280, 294], true],
          ['0.16', [346, 380], false], ['0.16', [298, 400], false], ['0.17', [378, 470], false], ['0.18', [420, 526], false], ['0.18', [300, 534], false],
          ['0.19', [186, 470], false], ['0.20', [486, 420], false], ['0.21', [180, 350], false], ['0.22', [482, 318], false],
        ];
        for (const [txt, p, at] of TT) { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,4,8,.8)'; ctx.strokeText(txt, p[0], p[1] + 4); ctx.fillStyle = at ? '#ffe3a3' : '#ffffff'; ctx.fillText(txt, p[0], p[1] + 4); }
      }

      const mech = PHASE_LABEL[m.phase];
      const cap = o.cond ? electricalText(act, mo) : mech;
      if (capRef.current && capRef.current.textContent !== cap) capRef.current.textContent = cap;
      const ef = o.cond ? `Heart: ${mech.split(':')[0].toLowerCase()}${m.ef > 0 ? ` · EF ≈ ${Math.round(m.ef * 100)}%` : ''}`
        : m.ef > 0 ? `LV ${Math.round(Math.min(1, m.lv) * 100)}% full · EF ≈ ${Math.round(m.ef * 100)}%` : 'No effective ejection';
      if (efRef.current && efRef.current.textContent !== ef) efRef.current.textContent = ef;
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); audio?.close().catch(() => undefined); };
  }, [clock]);

  return (
    <div className="heart-section" style={height ? { height, aspectRatio: 'auto' } : undefined}>
      <canvas ref={ref} aria-label="Frontal section of the heart: the conduction system lights up in step with the ECG, and blood flows through the chambers and valves." />
      <div className="phase" ref={capRef} />
      <div className="hs-foot" ref={efRef} />
      <div className="hs-tog" role="group" aria-label="Show in the section">
        <button aria-pressed={cond} onClick={() => setCond(!cond)}>Conduction</button>
        <button aria-pressed={blood} onClick={() => setBlood(!blood)}>Blood flow</button>
        {cond && <button aria-pressed={times} onClick={() => setTimes(!times)} title="Typical activation times in a normal heart, seconds after the SA node fires (Guyton & Hall)">Timings</button>}
      </div>
    </div>
  );
}

// AF wavelets wander over the atrial walls
const AF_RINGS = (['ra', 'la'] as ChamberId[]).map(id => smoothClosed(offsetArc(CH[id].poly, 0, CH[id].poly.length - 1, 6)));
function afPoint(i: number, ph: number): Pt {
  const ring = AF_RINGS[i < 5 ? 0 : 1], L = polyLen(ring);
  return polyAt(ring, (((i * 0.21 + Math.sin(ph * 0.4) * 0.12) % 1 + 1) % 1) * L);
}
