// Mechanical events of the cardiac cycle, timed from the electrical events of the model.
// Volumes are normalised: 1 = end-diastolic volume, (1 - EF) = end-systolic volume.
import { qtFor } from './engine';
import type { EcgModel } from './model';

export type MechPhase = 'iso-contraction' | 'ejection' | 'iso-relaxation' | 'rapid-filling' | 'diastasis' | 'atrial-kick' | 'fibrillating' | 'standstill';

export interface Mechanics {
  lv: number; rv: number; la: number; ra: number;   // chamber volumes 0..1
  mitral: number; tricuspid: number; aortic: number; pulmonary: number; // valve opening 0..1
  ventSqueeze: number;  // 0..1 wall thickening
  atrialSqueeze: number;
  phase: MechPhase;
  s1: number | null;    // time of the most recent first heart sound
  s2: number | null;
  ef: number;
}

export const PHASE_LABEL: Record<MechPhase, string> = {
  'iso-contraction': 'Isovolumetric contraction: all four valves shut, pressure rising',
  ejection: 'Ejection: aortic and pulmonary valves open, blood leaves the ventricles',
  'iso-relaxation': 'Isovolumetric relaxation: all valves shut, pressure falling',
  'rapid-filling': 'Rapid filling: mitral and tricuspid valves open, ventricles fill',
  diastasis: 'Diastasis: slow filling',
  'atrial-kick': 'Atrial kick: the atria squeeze the last 20% in',
  fibrillating: 'Ventricles quivering: no blood is pumped',
  standstill: 'No ventricular contraction: no blood is pumped',
};

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 2.2));
const ramp = (x: number, a: number, b: number) => Math.max(0, Math.min(1, (x - a) / (b - a)));

interface Cycle { q: number; c0: number; a0: number; a1: number; m0: number; ef: number }

function cycleFor(model: EcgModel, idx: number, prevQ: number | undefined): Cycle {
  const b = model.stream.beats[idx];
  const q = b.qrs!;
  const rr = prevQ !== undefined ? q - prevQ : 0.85;
  const qt = qtFor(model.morph.qtcMs, rr);
  const k = b.qrsKind ?? 'normal';
  const wide = k !== 'normal' && k !== 'junctional';
  // Short preceding filling time lowers stroke volume (Frank–Starling, e.g. ectopics, fast AF).
  const fillTime = Math.max(0, rr - qt - 0.08);
  let ef = 0.6 * Math.min(1, 0.45 + fillTime / 0.5);
  if (wide) ef *= 0.7;
  if (model.morph.stTerritory !== 'none' && model.morph.stMv > 0) ef *= 0.8;
  return { q, c0: q + 0.05, a0: q + 0.1, a1: q + qt - 0.02, m0: q + qt + 0.06, ef };
}

export function mechanics(model: EcgModel, t: number): Mechanics {
  model.ensure(t + 1);
  const beats = model.stream.beats;
  const seg = model.stream.segments.find(s => t >= s.from && t <= s.to);
  const vf = seg?.kind === 'vf' || seg?.kind === 'torsades';
  const af = seg?.kind === 'af' || seg?.kind === 'flutter';

  // locate the last ventricular beat and the one before it
  let li = -1, pi = -1;
  for (let i = beats.length - 1; i >= 0; i--) {
    const q = beats[i].qrs;
    if (q === undefined || q > t) continue;
    if (li < 0) li = i; else { pi = i; break; }
  }
  let pi2 = -1;
  if (pi >= 0) for (let i = pi - 1; i >= 0; i--) if (beats[i].qrs !== undefined) { pi2 = i; break; }

  // atrial contractions: P waves that are not flutter/fibrillation
  const kickAt = (from: number, to: number) => {
    for (let i = beats.length - 1; i >= 0; i--) {
      const p = beats[i].p;
      if (p === undefined || beats[i].pKind === 'flutter') continue;
      const k0 = p + 0.07;
      if (k0 > to) continue;
      if (k0 + 0.14 < from) break;
      return k0;
    }
    return null;
  };

  const base: Mechanics = { lv: 1, rv: 1, la: 0.5, ra: 0.5, mitral: 1, tricuspid: 1, aortic: 0, pulmonary: 0, ventSqueeze: 0, atrialSqueeze: 0, phase: 'diastasis', s1: null, s2: null, ef: 0.6 };
  if (vf) {
    const w = 0.5 + 0.5 * Math.sin(t * 38) * Math.sin(t * 23);
    return { ...base, lv: 0.97 - 0.03 * w, rv: 0.97 - 0.03 * w, la: 0.9, ra: 0.9, mitral: 0.3, tricuspid: 0.3, ventSqueeze: 0.15 * w, phase: 'fibrillating', ef: 0 };
  }
  if (li < 0 || t - (beats[li].qrs ?? 0) > 3) {
    return { ...base, la: 0.85, ra: 0.85, phase: 'standstill', ef: 0 };
  }

  const cur = cycleFor(model, li, pi >= 0 ? beats[pi].qrs : undefined);
  const prev = pi >= 0 ? cycleFor(model, pi, pi2 >= 0 ? beats[pi2].qrs : undefined) : null;

  // diastolic volume reached at time x, having started filling from esv at m0
  const fill = (x: number, m0: number, esv: number) => {
    if (x <= m0) return esv;
    const passive = 0.8 * (1 - Math.exp(-(x - m0) / 0.09));
    let v = esv + (1 - esv) * passive;
    const k = af ? null : kickAt(m0, x);
    if (k !== null && x > k) v += (1 - esv) * 0.2 * ease((x - k) / 0.12);
    else if (af) v += (1 - esv) * 0.1 * ease((x - m0) / 0.4);
    return Math.min(1.05, v);
  };
  const esvPrev = prev ? 1 - prev.ef : 0.4;
  const edv = prev ? fill(cur.q, prev.m0, esvPrev) : 1;
  const esv = Math.max(0.25, edv * (1 - cur.ef));

  let lv: number, phase: MechPhase, mitral = 0, aortic = 0, ventSqueeze = 0;
  if (t < cur.c0) {
    lv = prev ? fill(t, prev.m0, esvPrev) : 1; mitral = 1; phase = 'diastasis';
  } else if (t < cur.a0) {
    lv = edv; phase = 'iso-contraction'; ventSqueeze = ramp(t, cur.c0, cur.a0) * 0.5;
  } else if (t < cur.a1) {
    const x = (t - cur.a0) / (cur.a1 - cur.a0);
    lv = edv - (edv - esv) * ease(x * 1.3); aortic = Math.min(1, ramp(t, cur.a0, cur.a0 + 0.03)) * (1 - ramp(t, cur.a1 - 0.03, cur.a1));
    phase = 'ejection'; ventSqueeze = 0.5 + 0.5 * Math.sin(Math.min(1, x * 1.2) * Math.PI * 0.5);
  } else if (t < cur.m0) {
    lv = esv; phase = 'iso-relaxation'; ventSqueeze = 1 - ramp(t, cur.a1, cur.m0);
  } else {
    lv = fill(t, cur.m0, esv); mitral = Math.min(1, ramp(t, cur.m0, cur.m0 + 0.03));
    const k = af ? null : kickAt(cur.m0, t);
    phase = t - cur.m0 < 0.16 ? 'rapid-filling' : (k !== null && t > k && t < k + 0.14) ? 'atrial-kick' : 'diastasis';
  }
  if (phase === 'diastasis' && t < cur.c0 && prev) {
    const k = af ? null : kickAt(prev.m0, t);
    if (k !== null && t > k && t < k + 0.14) phase = 'atrial-kick';
  }

  // atria fill while the AV valves are shut, empty when they open, squeeze after each P wave
  const kNow = af ? null : kickAt(t - 0.14, t);
  const atrialSqueeze = kNow !== null && t > kNow ? Math.sin(ramp(t, kNow, kNow + 0.14) * Math.PI) : af ? 0.08 * (0.5 + 0.5 * Math.sin(t * 40)) : 0;
  const venousIn = mitral > 0.5 ? 0.35 : 0.35 + 0.6 * ramp(t, cur.c0, cur.m0);
  const la = Math.max(0.25, Math.min(1, venousIn - (mitral > 0.5 ? 0.15 * (lv - esv) : 0) - 0.25 * atrialSqueeze));

  return {
    lv, rv: lv, la, ra: la, mitral, tricuspid: mitral, aortic, pulmonary: aortic,
    ventSqueeze, atrialSqueeze, phase, s1: cur.c0 <= t ? cur.c0 : prev?.c0 ?? null, s2: cur.a1 <= t ? cur.a1 : prev?.a1 ?? null, ef: cur.ef,
  };
}
