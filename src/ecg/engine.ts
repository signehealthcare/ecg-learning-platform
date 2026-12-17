// ECG synthesis: turns beat events + morphology into waves, and waves into lead voltages.
// The model is a simplified "moving dipole": every wave has a 3D direction, and each lead
// records the projection of that direction onto its own axis. This is what lets students
// change the axis or an ST territory and see every lead respond correctly, reciprocal changes included.

import type { BeatEvent, LeadName, Morph, ST_Territory, Vec3, Wave } from './types';

export type WaveKind = 'p' | 'qrs' | 'st' | 't' | 'u' | 'spike';
export interface KWave extends Wave { k: WaveKind }

const deg = (d: number) => (d * Math.PI) / 180;
const norm = (v: Vec3): Vec3 => {
  const m = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / m, v[1] / m, v[2] / m];
};
const neg = (v: Vec3): Vec3 => [-v[0], -v[1], -v[2]];

/** Rotate the frontal-plane (x,y) part of a vector by `d` degrees (positive = clockwise toward inferior). */
export function rotFrontal(v: Vec3, d: number): Vec3 {
  const a = deg(d);
  const c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
}

const limb = (angle: number): Vec3 => [Math.cos(deg(angle)), Math.sin(deg(angle)), 0];
const chest = (angle: number, y = 0): Vec3 => norm([Math.cos(deg(angle)), y, Math.sin(deg(angle))]);

/** Lead axes in the patient frame. Limb-lead angles follow the hexaxial reference system. */
export const LEAD_AXIS: Record<LeadName, Vec3> = {
  I: limb(0), II: limb(60), III: limb(120), aVR: limb(-150), aVL: limb(-30), aVF: limb(90),
  V1: chest(115), V2: chest(95), V3: chest(75), V4: chest(55, 0.2), V5: chest(30, 0.2), V6: chest(5, 0.2),
};

/** Precordial leads sit close to the heart, so their signals are larger. Gain depends on wave type. */
const PRECORDIAL_GAIN: Record<string, { qrs: number; other: number }> = {
  V1: { qrs: 1.7, other: 1.0 }, V2: { qrs: 2.3, other: 1.6 }, V3: { qrs: 2.1, other: 1.7 },
  V4: { qrs: 1.9, other: 1.45 }, V5: { qrs: 1.5, other: 1.15 }, V6: { qrs: 1.15, other: 0.95 },
};

export function leadGain(lead: LeadName, k: WaveKind): number {
  const g = PRECORDIAL_GAIN[lead];
  if (!g) return 1;
  if (k === 'spike') return 1;
  return k === 'qrs' ? g.qrs : g.other;
}

/** Direction of injury current for each ST territory. Reciprocal change falls out of the projection. */
export const TERRITORY_VEC: Record<ST_Territory, Vec3> = {
  none: [0, 0, 0],
  anterior: norm([0.15, -0.25, 1]),
  anteroseptal: norm([-0.25, 0, 1]),
  inferior: norm([-0.25, 1, 0]),
  lateral: norm([1, -0.3, -0.1]),
  highLateral: norm([0.7, -0.85, 0.35]),
  posterior: norm([0, 0.1, -1]),
  diffuse: norm([0.45, 0.8, 0.35]),
  avr: norm([-0.55, -0.6, -0.35]),
};

const W = (k: WaveKind, t: number, w1: number, w2: number, amp: number, v: Vec3, flat?: number): KWave =>
  ({ k, t, w1, w2, amp, v: norm(v), flat });

// Base vectors for a normal heart (axis +60°)
const P_RA: Vec3 = [0.2, 0.9, 0.5];
const P_LA: Vec3 = [0.8, 0.5, -0.6];
const SEPTAL: Vec3 = [-0.6, 0.2, 0.7];
const R_EARLY: Vec3 = [0.5, 0.8, 0.25];
const R_LATE: Vec3 = [0.8, 0.4, -0.6];
const S_TERM: Vec3 = [-0.3, -0.5, -0.6];
const T_BASE: Vec3 = [0.55, 0.7, 0.45];

/** P wave(s) for a beat. */
export function pWaves(onset: number, m: Morph, kind: BeatEvent['pKind'] = 'sinus', variant = 0): KWave[] {
  if (kind === 'flutter') return [];
  const dur = m.pMs / 1000;
  let ra = 0.09 * m.pAmp, la = 0.085 * m.pAmp;
  let laOff = 0.65;
  if (m.pMorph === 'lae') { la *= 1.6; laOff = 0.72; }
  if (m.pMorph === 'rae') { ra *= 2.6; }
  if (kind === 'retro') {
    // Retrograde atrial activation runs from the AV node upward: inverted in II, III, aVF.
    return [W('p', onset + dur * 0.45, dur * 0.22, dur * 0.2, 0.1, [-0.2, -0.9, 0.2])];
  }
  if (kind === 'ectopic' || kind === 'paced') {
    const vs: Vec3[] = [[0.3, 0.6, 0.6], [0.6, -0.4, 0.2], [-0.3, 0.7, -0.5]];
    const v = vs[variant % vs.length];
    return [W('p', onset + dur * 0.5, dur * 0.22, dur * 0.22, 0.12 * m.pAmp, v)];
  }
  const out = [
    W('p', onset + dur * 0.3, dur * 0.18, dur * 0.2, ra, P_RA),
    W('p', onset + dur * laOff, dur * 0.2, dur * 0.2, la, P_LA),
  ];
  return out;
}

/** QT for a given RR (Bazett, used to place the T wave). */
export const qtFor = (qtcMs: number, rr: number) => (qtcMs / 1000) * Math.sqrt(Math.max(0.3, Math.min(2.2, rr)));

/** Waves for a normally conducted (supraventricular) QRS-T, honouring the morphology settings. */
export function conductedQrsT(q0: number, m: Morph, rr: number, aberrant = false): KWave[] {
  const out: KWave[] = [];
  const bbb = aberrant ? 'rbbb' : m.bbb;
  let rot = m.axis - 60;
  if (m.fascicular === 'lafb') rot = -110; // axis about -50°
  if (m.fascicular === 'lpfb') rot = 50;   // axis about +110°
  const R = (v: Vec3) => rotFrontal(v, rot);
  const a = m.qrsAmp * (m.sineWave ? 0.7 : 1);
  let off = 0;

  if (m.delta) {
    // Pre-excitation: slow, slurred early activation through the accessory pathway
    out.push(W('qrs', q0 + 0.022, 0.022, 0.014, 0.32 * a, R(R_EARLY)));
    off = 0.03;
  }

  let qrsEnd: number;
  if (m.sineWave) {
    const d = 0.2;
    out.push(W('qrs', q0 + 0.08, 0.045, 0.05, 1.0 * a, R(R_EARLY)));
    out.push(W('qrs', q0 + 0.17, 0.04, 0.06, -0.55 * a, R(R_LATE)));
    qrsEnd = q0 + d;
  } else if (bbb === 'lbbb') {
    const s = Math.max(1, m.qrsMs / 150);
    out.push(W('qrs', q0 + 0.018 * s, 0.01, 0.012, 0.12 * a, R([0.7, 0.1, -0.4])));
    out.push(W('qrs', q0 + 0.055 * s, 0.02 * s, 0.02 * s, 0.95 * a, R([0.75, 0.35, -0.6])));
    out.push(W('qrs', q0 + 0.105 * s, 0.022 * s, 0.018 * s, 0.95 * a, R([0.85, 0.2, -0.5])));
    qrsEnd = q0 + 0.15 * s;
  } else {
    const baseMs = bbb === 'rbbb' ? 90 : m.qrsMs;
    const s = (baseMs / 90) * (m.delta ? 1.05 : 1);
    const lateAmp = (m.lvh ? 2.1 : 1) * (m.rvh ? 0.45 : 1);
    if (!m.lvh || true) out.push(W('qrs', q0 + off + 0.013 * s, 0.006 * s, 0.007 * s, 0.13 * a, R(SEPTAL)));
    out.push(W('qrs', q0 + off + 0.036 * s, 0.011 * s, 0.011 * s, 0.62 * a, R(R_EARLY)));
    out.push(W('qrs', q0 + off + 0.05 * s, 0.011 * s, 0.012 * s, 0.6 * a * lateAmp, R(R_LATE)));
    out.push(W('qrs', q0 + off + 0.07 * s, 0.009 * s, 0.01 * s, 0.28 * a, R(S_TERM)));
    if (m.rvh) out.push(W('qrs', q0 + off + 0.045 * s, 0.012, 0.012, 0.85 * a, [-0.5, 0.3, 0.8]));
    qrsEnd = q0 + off + 0.09 * s;
    if (bbb === 'rbbb') {
      const end = Math.max(0.12, m.qrsMs / 1000);
      out.push(W('qrs', q0 + end - 0.03, 0.016, 0.014, 0.62 * a, [-0.55, 0.05, 0.85]));
      qrsEnd = q0 + end;
    } else if (m.qrsMs > 110 && !m.delta) {
      // Non-specific intraventricular conduction delay: slurred terminal forces
      out.push(W('qrs', q0 + m.qrsMs / 1000 - 0.03, 0.02, 0.016, 0.22 * a, R([-0.2, -0.4, -0.5])));
      qrsEnd = q0 + m.qrsMs / 1000;
    }
  }

  // Pathological Q waves: early forces point away from dead myocardium
  if (m.qWaves !== 'none') {
    out.push(W('qrs', q0 + off + 0.018, 0.01, 0.012, 0.38, neg(TERRITORY_VEC[m.qWaves])));
  }

  // Osborn (J) wave at the J point
  if (m.osborn > 0) out.push(W('qrs', qrsEnd + 0.005, 0.012, 0.022, m.osborn, R(R_LATE)));

  // Repolarisation
  const qt = Math.max(qtFor(m.qtcMs, rr), qrsEnd - q0 + 0.16);
  const tEnd = q0 + qt;
  const tAxisRot = rot * 0.35;
  let tAmp = 0.3 * m.tAmp;
  let tv: Vec3 = rotFrontal(T_BASE, tAxisRot);
  let w1 = 0.052, w2 = 0.034;
  if (m.tPeaked) { tAmp *= 2.4; w1 = 0.028; w2 = 0.024; }
  if (m.sineWave) { tAmp = 0.8; w1 = 0.07; w2 = 0.06; }
  const tCentre = tEnd - (m.tPeaked ? 0.05 : 0.07);

  if (bbb === 'lbbb') {
    // Appropriate discordance: ST/T opposite to the main QRS deflection
    const disc = neg(R([0.8, 0.3, -0.55]));
    out.push(W('st', qrsEnd + 0.05, 0.012, 0.04, 0.12, disc, 0.05));
    tv = disc; tAmp = 0.34 * m.tAmp;
  }
  out.push(W('t', tCentre, w1, w2, tAmp, tv));

  if (bbb === 'rbbb') out.push(W('t', tCentre, w1, w2, 0.22, [0.25, 0, -1]));
  if (m.lvh) {
    // "Strain": downsloping ST depression and asymmetric T inversion in lateral leads
    const strain = neg(R(R_LATE));
    out.push(W('st', qrsEnd + 0.05, 0.015, 0.05, 0.09, strain, 0.03));
    out.push(W('t', tCentre, w1, w2, 0.4, strain));
  }
  if (m.rvh) out.push(W('t', tCentre, w1, w2, 0.3, [0.25, 0.3, -1]));

  // ST deviation along the injury vector
  if (m.stTerritory !== 'none' && m.stMv !== 0) {
    out.push(W('st', qrsEnd + 0.055, 0.008, 0.05, m.stMv, TERRITORY_VEC[m.stTerritory], 0.06));
  }
  // T-wave inversion in a territory (e.g. ischaemia, Wellens)
  if (m.tInvert !== 'none') {
    const depth = m.wellens ? 0.6 : 0.42;
    out.push(W('t', tCentre - 0.01, 0.045, 0.045, depth, neg(TERRITORY_VEC[m.tInvert])));
  }
  if (m.hyperacuteT !== 'none') {
    // broad-based, symmetric and bulky relative to the QRS
    out.push(W('t', tCentre - 0.01, 0.07, 0.05, 0.5, TERRITORY_VEC[m.hyperacuteT]));
  }
  if (m.deWinter) {
    out.push(W('st', qrsEnd + 0.02, 0.006, 0.05, 0.14, [0.1, 0.1, -1], 0.02));
    out.push(W('t', tCentre - 0.01, 0.04, 0.04, 0.55, [0.25, 0, 1]));
    out.push(W('st', qrsEnd + 0.05, 0.01, 0.05, 0.08, TERRITORY_VEC.avr, 0.05));
  }
  if (m.uAmp > 0) out.push(W('u', tEnd + 0.07, 0.035, 0.035, m.uAmp, T_BASE));
  return out;
}

/** Ventricular-origin beats: PVCs, VT, escape and paced complexes. */
export function ventricularQrsT(q0: number, kind: BeatEvent['qrsKind'], rr: number, variant = 0, spike = false): KWave[] {
  const out: KWave[] = [];
  if (spike) out.push({ ...W('spike', q0 - 0.002, 0.0012, 0.0012, 2.2, [0.3, 0.8, 0.5]), spike: true });
  // Focus vectors: 0 = LV (RBBB-like, superior axis), 1 = RVOT (LBBB-like, inferior axis), 2 = paced RV apex
  const foci: Vec3[][] = [
    [[-0.45, -0.75, 0.5], [0.2, -0.4, 0.7]],
    [[0.35, 0.85, -0.6], [0.5, 0.6, -0.4]],
    [[0.25, -0.9, -0.6], [0.45, -0.6, -0.55]],
  ];
  const f = kind === 'paced' ? foci[2] : foci[variant % 2];
  const wide = kind === 'vt' ? 0.15 : 0.16;
  const amp = kind === 'vt' ? 1.25 : 1.35;
  out.push(W('qrs', q0 + wide * 0.36, wide * 0.15, wide * 0.12, amp, f[0]));
  out.push(W('qrs', q0 + wide * 0.72, wide * 0.11, wide * 0.12, amp * 0.5, f[1]));
  const qt = Math.max(0.3, 0.46 * Math.sqrt(Math.min(1.8, Math.max(0.3, rr))));
  // Secondary repolarisation change: T opposite the main QRS vector
  out.push(W('st', q0 + wide + 0.05, 0.015, 0.05, 0.12, neg(f[0]), 0.03));
  out.push(W('t', q0 + qt - 0.08, 0.06, 0.04, 0.45, neg(f[0])));
  return out;
}

/** Fusion beat: half sinus, half ventricular. */
export function fusionQrsT(q0: number, m: Morph, rr: number): KWave[] {
  const a = conductedQrsT(q0, m, rr).map(w => ({ ...w, amp: w.amp * 0.55 }));
  const b = ventricularQrsT(q0, 'vt', rr).map(w => ({ ...w, amp: w.amp * 0.45 }));
  return [...a, ...b];
}

/** Evaluate a single wave at time t (unprojected amplitude in mV). */
export function waveAt(w: KWave, t: number): number {
  const half = (w.flat ?? 0) / 2;
  const d = t - w.t;
  if (d < -half) { const x = (d + half) / w.w1; return w.amp * Math.exp(-0.5 * x * x); }
  if (d > half) { const x = (d - half) / w.w2; return w.amp * Math.exp(-0.5 * x * x); }
  return w.amp;
}

export const waveSpan = (w: KWave): [number, number] => {
  const half = (w.flat ?? 0) / 2;
  return [w.t - half - 4 * w.w1, w.t + half + 4 * w.w2];
};

export function project(v: Vec3, lead: LeadName): number {
  const a = LEAD_AXIS[lead];
  return v[0] * a[0] + v[1] * a[1] + v[2] * a[2];
}
