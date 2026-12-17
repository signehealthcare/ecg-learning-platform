// Rhythm generators. Each rhythm is an endless sequence of beat events (so the live monitor can run
// forever), plus optional continuous "baseline" activity (f-waves, flutter waves, VF, torsades),
// plus teaching findings attached to beats.

import type { BeatEvent, Finding, Vec3 } from './types';

export type RhythmId =
  | 'nsr' | 'sinusBrady' | 'sinusTachy' | 'sinusArrhythmia' | 'sinusPause'
  | 'pac' | 'pvc' | 'bigeminy'
  | 'af' | 'flutter' | 'mat' | 'svt' | 'junctional'
  | 'avb1' | 'mobitz1' | 'mobitz2' | 'avb21' | 'chb'
  | 'vt' | 'vf' | 'torsades' | 'asystole' | 'aivr' | 'paced';

export interface RhythmOptions {
  rate?: number;        // ventricular (or sinus) rate
  atrialRate?: number;  // for CHB / VT dissociation
  ratio?: number;       // flutter conduction ratio
  prMs?: number;
  escape?: 'junctional' | 'ventricular';
  seed?: number;
}

export interface BaselineSeg { from: number; to: number; kind: 'af' | 'flutter' | 'vf' | 'torsades' }

export interface RhythmStream {
  id: RhythmId;
  beats: BeatEvent[];
  findings: Finding[];
  segments: BaselineSeg[];
  /** Ensure events exist up to time t (s). */
  extend(t: number): void;
  /** Continuous non-beat electrical activity at time t, as a heart vector (mV). */
  baseline(t: number): Vec3;
}

// ---------- seeded randomness ----------
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ms = (s: number) => Math.round(s * 1000);
const bpm = (rr: number) => Math.round(60 / rr);

type Emit = (b: Omit<BeatEvent, 'id'>, f?: (b: BeatEvent) => Omit<Finding, 'id' | 'beatId'>[]) => BeatEvent;

/** A step function appends one or more beats; it returns the time reached. */
type Step = (emit: Emit, seg: (s: BaselineSeg) => void) => number;

function stream(id: RhythmId, makeStep: (rng: () => number) => Step, baselineFn: (t: number, segs: BaselineSeg[]) => Vec3, seed = 1): RhythmStream {
  const rng = mulberry32(seed);
  const beats: BeatEvent[] = [];
  const findings: Finding[] = [];
  const segments: BaselineSeg[] = [];
  let reached = 0;
  let nextId = 1;
  let fid = 1;
  const emit: Emit = (b, f) => {
    const beat: BeatEvent = { ...b, id: nextId++ };
    beats.push(beat);
    if (f) for (const x of f(beat)) findings.push({ ...x, id: `f${fid++}`, beatId: beat.id });
    return beat;
  };
  const step = makeStep(rng);
  return {
    id, beats, findings, segments,
    extend(t) {
      let guard = 0;
      while (reached < t && guard++ < 10000) reached = step(emit, s => segments.push(s));
    },
    baseline: (t) => baselineFn(t, segments),
  };
}

// ---------- baseline activity ----------
const ZERO: Vec3 = [0, 0, 0];

function activeSeg(segs: BaselineSeg[], t: number) {
  for (let i = segs.length - 1; i >= 0; i--) { const s = segs[i]; if (t >= s.from && t <= s.to) return s; }
  return null;
}

function makeBaseline(seed: number) {
  const r = mulberry32(seed * 7 + 3);
  const afF = [5.1 + r(), 6.3 + r(), 7.4 + r(), 8.2 + r()];
  const afP = afF.map(() => r() * Math.PI * 2);
  const vfF = [3.6 + r() * 0.6, 4.7 + r() * 0.6, 5.9 + r(), 2.8 + r() * 0.4];
  const vfP = vfF.map(() => r() * Math.PI * 2);
  return (t: number, segs: BaselineSeg[]): Vec3 => {
    const s = activeSeg(segs, t);
    if (!s) return ZERO;
    // soft edges so segments fade in/out
    const edge = Math.min(1, (t - s.from) / 0.15, (s.to - t) / 0.15);
    if (s.kind === 'af') {
      let v = 0;
      for (let i = 0; i < 4; i++) v += Math.sin(2 * Math.PI * afF[i] * t + afP[i]) * (0.6 + 0.4 * Math.sin(0.7 * t + i));
      const a = 0.022 * v * edge;
      return [a * 0.3, a * 0.6, a * 1.1];
    }
    if (s.kind === 'flutter') {
      // Typical (counter-clockwise) flutter: sawtooth, negative in II/III/aVF, positive in V1
      const phase = (t * 5) % 1;
      let v = 0;
      for (let n = 1; n <= 6; n++) v += Math.sin(2 * Math.PI * n * phase) / n;
      const a = 0.11 * v * edge;
      return [0, a, -a * 0.5];
    }
    if (s.kind === 'vf') {
      let x = 0, y = 0, z = 0;
      for (let i = 0; i < 4; i++) {
        const m = (0.55 + 0.45 * Math.sin(0.9 * t + i * 1.7)) * Math.sin(2 * Math.PI * vfF[i] * t + vfP[i]);
        x += m * Math.cos(i * 1.3); y += m * Math.sin(i * 1.3 + 0.4); z += m * Math.cos(i * 0.7 + 1);
      }
      const decay = Math.max(0.35, 1 - (t - s.from) / 60);
      const a = 0.22 * edge * decay;
      return [x * a, y * a, z * a];
    }
    // torsades: QRS axis twists around the baseline
    const local = t - s.from;
    const env = Math.cos((2 * Math.PI * local) / 2.6);
    const carrier = Math.sin(2 * Math.PI * 3.6 * local);
    const a = 0.85 * edge;
    return [0.6 * a * env * carrier, 0.8 * a * env * carrier, -0.3 * a * env * carrier];
  };
}

// ---------- finding helpers ----------
type FF = Omit<Finding, 'id' | 'beatId'>;
const pF = (b: BeatEvent, detail: string, callout = false): FF => ({ t: b.p! + 0.04, tag: 'P', title: 'P wave', detail, callout });
const prF = (b: BeatEvent, callout = false, tone?: Finding['tone']): FF => {
  const pr = ms(b.qrs! - b.p!);
  return {
    t: b.p!, t2: b.qrs!, tag: `PR ${pr} ms`, title: 'PR interval', callout, tone,
    detail: pr > 200 ? `PR ${pr} ms is prolonged (normal 120–200 ms): conduction through the AV node is slowed.` :
      pr < 120 ? `PR ${pr} ms is short (normal 120–200 ms). Think pre-excitation or a junctional/low atrial origin.` :
        `PR ${pr} ms is normal (120–200 ms).`,
  };
};
const qrsF = (b: BeatEvent, width: number, callout = false): FF => ({
  t: b.qrs!, t2: b.qrs! + width / 1000, tag: `QRS ${width} ms`, title: 'QRS complex', callout,
  tone: width > 120 ? 'warn' : undefined,
  detail: width > 120 ? `QRS ${width} ms is broad (>120 ms): the ventricles are not being activated through the normal fast His–Purkinje route.` :
    `QRS ${width} ms is narrow (<120 ms): the ventricles are activated through the normal His–Purkinje system, so the rhythm starts above the ventricles.`,
});
const rrF = (b: BeatEvent, prev: BeatEvent | undefined, regular: string): FF | null => {
  if (!prev?.qrs || !b.qrs) return null;
  const rr = b.qrs - prev.qrs;
  return { t: prev.qrs + 0.02, t2: b.qrs + 0.02, tag: `RR ${ms(rr)} ms · ${bpm(rr)}/min`, title: 'RR interval', detail: regular };
};

// ---------- rhythm builders ----------
type Builder = (o: RhythmOptions, rng: () => number) => Step;

const sinusLike = (rateFn: (t: number) => number, opts: { pr?: number; jitter?: number; label: (b: BeatEvent, i: number, prev?: BeatEvent) => FF[] }): Builder =>
  (_o, rng) => {
    let t = 0.25, i = 0; let prev: BeatEvent | undefined;
    return (emit) => {
      const rate = rateFn(t);
      const rr = (60 / rate) * (1 + (opts.jitter ?? 0.02) * (rng() - 0.5));
      const pr = (opts.pr ?? 160) / 1000;
      const idx = i;
      const p = prev;
      prev = emit({ p: t, pKind: 'sinus', qrs: t + pr, qrsKind: 'normal', conducted: true, hr: Math.round(rate) }, b => opts.label(b, idx, p));
      i++; t += rr; return t;
    };
  };

const sinusLabels = (name: string, rateText: string) => (b: BeatEvent, i: number, prev?: BeatEvent): FF[] => {
  const out: FF[] = [];
  const k = i % 6;
  if (k === 1) out.push(pF(b, 'Upright in lead II, same shape every beat, and one P before every QRS: the impulse starts in the sinus node.', true));
  if (k === 2) out.push(prF(b, true));
  if (k === 3) out.push(qrsF(b, 90, true));
  if (k === 4) { const r = rrF(b, prev, `${name}: ${rateText}`); if (r) out.push({ ...r, callout: true }); }
  if (k !== 1 && i > 0) out.push(pF(b, 'Sinus P wave.'));
  return out;
};

const BUILDERS: Record<RhythmId, Builder> = {
  nsr: (o, rng) => sinusLike(() => o.rate ?? 72, { pr: o.prMs, label: sinusLabels('Normal sinus rhythm', 'regular, 60–100/min') })(o, rng),
  sinusBrady: (o, rng) => sinusLike(() => o.rate ?? 46, { label: sinusLabels('Sinus bradycardia', 'regular, below 60/min with normal P waves') })(o, rng),
  sinusTachy: (o, rng) => sinusLike(() => o.rate ?? 122, { pr: 140, label: sinusLabels('Sinus tachycardia', 'regular, above 100/min with a normal P before each QRS. Look for the cause (pain, fever, hypovolaemia, PE…)') })(o, rng),
  sinusArrhythmia: (o, rng) => sinusLike(t => (o.rate ?? 70) * (1 + 0.2 * Math.sin((2 * Math.PI * t) / 5)), {
    jitter: 0.01,
    label: (b, i, prev) => {
      const out: FF[] = [];
      if (i % 3 === 0) out.push(pF(b, 'Normal sinus P wave before every QRS: the rhythm is sinus.', i % 6 === 0));
      if (i % 4 === 2) { const r = rrF(b, prev, 'The RR interval lengthens and shortens gradually, in step with breathing (faster on inspiration). A normal finding, especially in the young.'); if (r) out.push({ ...r, callout: true }); }
      return out;
    },
  })(o, rng),

  sinusPause: (o) => {
    let t = 0.25, i = 0;
    return (emit) => {
      const rr = 60 / (o.rate ?? 70);
      const idx = i++;
      emit({ p: t, pKind: 'sinus', qrs: t + 0.16, qrsKind: 'normal', conducted: true, hr: o.rate ?? 70 }, b => idx % 7 === 4 ? [{
        t: b.qrs! + 0.4, t2: b.qrs! + 0.16 + rr * 2.6, tag: `Pause ${ms(rr * 2.6)} ms`, title: 'Sinus pause', tone: 'warn', callout: true,
        detail: 'No P wave appears when expected. The pause is not an exact multiple of the PP interval, so this is sinus arrest (if exactly 2× PP, think sinoatrial exit block). Recurrent pauses with symptoms suggest sinus node dysfunction.',
      }] : idx % 7 === 1 ? [pF(b, 'Sinus P wave.')] : []);
      t += idx % 7 === 4 ? rr * 2.6 : rr; return t;
    };
  },

  pac: (o) => {
    let t = 0.25, i = 0;
    return (emit) => {
      const rr = 60 / (o.rate ?? 75);
      const idx = i++;
      if (idx % 5 === 3) {
        const early = rr * 0.62;
        emit({ p: t - rr + early, pKind: 'ectopic', pVariant: 0, qrs: t - rr + early + 0.15, qrsKind: 'normal', conducted: true }, b => [
          { t: b.p! + 0.04, tag: 'Early P', title: 'Premature atrial complex', callout: true, tone: 'warn', detail: 'A P wave arrives early and looks different from the sinus P waves: it comes from an ectopic atrial focus. The QRS that follows is narrow because conduction below the AV node is normal.' },
          { t: b.qrs! + 0.3, t2: b.qrs! + rr, tag: 'Reset', title: 'Non-compensatory pause', detail: 'The early beat resets the sinus node, so the pause after it is shorter than a full compensatory pause (the two RR intervals around the PAC add up to less than 2× normal RR).' },
        ]);
        t = t - rr + early + rr; return t;
      }
      emit({ p: t, pKind: 'sinus', qrs: t + 0.16, qrsKind: 'normal', conducted: true, hr: o.rate ?? 75 }, b => idx % 5 === 1 ? [pF(b, 'Normal sinus P wave for comparison.')] : []);
      t += rr; return t;
    };
  },

  pvc: (o) => {
    let t = 0.25, i = 0;
    return (emit) => {
      const rr = 60 / (o.rate ?? 75);
      const idx = i++;
      if (idx % 4 === 3) {
        // PVC early; the sinus P still fires on time (hidden), so the pause is compensatory
        emit({ qrs: t - rr + rr * 0.6, qrsKind: 'pvc', vtVariant: 0 }, b => [
          { t: b.qrs! + 0.05, t2: b.qrs! + 0.16, tag: 'PVC', title: 'Premature ventricular complex', callout: true, tone: 'warn', detail: 'An early, broad (>120 ms), bizarre QRS with no P wave before it, and a T wave pointing the opposite way to the QRS. It starts in the ventricular muscle, so it spreads slowly cell to cell.' },
          { t: b.qrs! + 0.3, t2: t + rr + 0.16, tag: 'Full pause', title: 'Compensatory pause', detail: 'The sinus node is not reset: the next sinus beat arrives on schedule, so the RR before plus after the PVC equals 2× the normal RR.' },
        ]);
        emit({ p: t, pKind: 'sinus', conducted: false });
        t += rr; return t;
      }
      emit({ p: t, pKind: 'sinus', qrs: t + 0.16, qrsKind: 'normal', conducted: true, hr: o.rate ?? 75 });
      t += rr; return t;
    };
  },

  bigeminy: (o) => {
    let t = 0.25, i = 0;
    return (emit) => {
      const rr = 60 / (o.rate ?? 72);
      const idx = i++;
      emit({ p: t, pKind: 'sinus', qrs: t + 0.16, qrsKind: 'normal', conducted: true });
      emit({ qrs: t + rr * 0.6, qrsKind: 'pvc', vtVariant: 0 }, b => idx % 3 === 0 ? [{ t: b.qrs! + 0.05, tag: 'PVC', title: 'Ventricular bigeminy', callout: true, tone: 'warn', detail: 'Every sinus beat is followed by a PVC. Pulse oximeters and monitors may count only half the beats, so the measured rate can look falsely low.' }] : []);
      t += rr * 2; return t;
    };
  },

  af: (o, rng) => {
    let t = 0.3, i = 0;
    return (emit, seg) => {
      if (i === 0) seg({ from: 0, to: 1e9, kind: 'af' });
      const mean = 60 / (o.rate ?? 105);
      const rr = mean * (0.55 + rng() * 0.9);
      const idx = i++;
      emit({ qrs: t, qrsKind: 'normal', hr: bpm(rr) }, b => idx % 5 === 1 ? [{ t: b.qrs! - 0.25, tag: 'No P', title: 'No P waves', callout: true, detail: 'There are no organised P waves. The baseline shows fine, chaotic fibrillatory (f) waves — best seen in V1 and II — as the atria quiver at 350–600/min.' }]
        : idx % 5 === 3 ? [{ t: b.qrs! - rr, t2: b.qrs!, tag: 'Irregular', title: 'Irregularly irregular', callout: true, detail: 'Every RR interval is different with no pattern: the AV node lets random fibrillatory impulses through. Narrow QRS because conduction below the AV node is normal.' }] : []);
      t += rr; return t;
    };
  },

  flutter: (o) => {
    let k = 0, i = 0;
    const pattern = o.ratio ? [o.ratio] : [2];
    return (emit, seg) => {
      if (i === 0) seg({ from: 0, to: 1e9, kind: 'flutter' });
      const ratio = pattern[i % pattern.length];
      const qrs = 0.13 + k * 0.2 + 0.26;
      const idx = i++;
      emit({ qrs, qrsKind: 'normal', hr: Math.round(300 / ratio) }, b => idx % 4 === 1 ? [{ t: b.qrs! - 0.12, tag: 'F waves', title: 'Flutter waves', callout: true, detail: 'A regular sawtooth baseline at about 300/min (one flutter wave per large square), negative in II, III and aVF in typical flutter. A macro re-entry circuit spins around the right atrium.' }]
        : idx % 4 === 3 ? [{ t: b.qrs!, tag: `${ratio}:1`, title: `${ratio}:1 conduction`, callout: true, detail: `Only every ${ratio === 2 ? 'second' : ratio + 'th'} flutter wave passes the AV node, giving a ventricular rate of about ${Math.round(300 / ratio)}/min. A regular narrow-complex tachycardia at ~150/min should always make you look for flutter.` }] : []);
      k += ratio; return qrs + 0.1;
    };
  },

  mat: (o, rng) => {
    let t = 0.3, i = 0;
    return (emit) => {
      const v = Math.floor(rng() * 3);
      const pr = 0.12 + rng() * 0.09;
      const rr = (60 / (o.rate ?? 112)) * (0.75 + rng() * 0.5);
      const idx = i++;
      emit({ p: t, pKind: 'ectopic', pVariant: v, qrs: t + pr, qrsKind: 'normal', conducted: true }, b => idx % 4 === 1 ? [{ t: b.p! + 0.04, tag: `P shape ${v + 1}`, title: 'Multifocal atrial tachycardia', callout: true, detail: 'Rate >100/min, irregular, with at least three different P-wave shapes and varying PR intervals. Each P comes from a different atrial focus. Typically seen in severe lung disease; treat the underlying cause.' }] : []);
      t += rr; return t;
    };
  },

  svt: (o) => {
    let t = 0.3, i = 0;
    return (emit) => {
      const rr = 60 / (o.rate ?? 180);
      const idx = i++;
      emit({ qrs: t, qrsKind: 'normal', hr: o.rate ?? 180 }, b => idx % 5 === 2 ? [{ t: b.qrs! + 0.09, tag: 'No visible P', title: 'Re-entry SVT (AVNRT)', callout: true, detail: 'Regular narrow-complex tachycardia at 150–250/min with no visible P waves: in AVNRT the atria and ventricles are activated almost simultaneously, so the retrograde P is hidden in (or just after) the QRS.' }] : idx % 5 === 4 ? [qrsF(b, 90, true)] : []);
      t += rr; return t;
    };
  },

  junctional: (o) => {
    let t = 0.3, i = 0;
    return (emit) => {
      const rr = 60 / (o.rate ?? 50);
      const idx = i++;
      emit({ qrs: t, qrsKind: 'junctional', p: t + 0.05, pKind: 'retro' }, b => idx % 3 === 1 ? [{ t: b.p! + 0.04, tag: 'Retro P', title: 'Junctional rhythm', callout: true, detail: 'Narrow QRS at 40–60/min. The P waves are inverted in II, III and aVF and sit just after (or hidden in) the QRS, because the atria are activated backwards from the AV junction.' }] : []);
      t += rr; return t;
    };
  },

  avb1: (o, rng) => sinusLike(() => o.rate ?? 70, {
    pr: o.prMs ?? 300, label: (b, i) => i % 3 === 1 ? [{ ...prF(b, true, 'warn'), detail: `PR ${ms(b.qrs! - b.p!)} ms, longer than 200 ms and the same every beat. Every P is followed by a QRS. First-degree AV block: delay, not block, usually in the AV node.` }] : i % 3 === 2 ? [pF(b, 'Every P wave conducts.')] : [],
  })(o, rng),

  mobitz1: (o) => {
    let t = 0.25, n = 0;
    const prs = [0.2, 0.28, 0.33];
    return (emit) => {
      const pp = 60 / (o.atrialRate ?? 80);
      const pos = n % 4; const cycle = Math.floor(n / 4); n++;
      if (pos < 3) {
        const pr = prs[pos];
        emit({ p: t, pKind: 'sinus', qrs: t + pr, qrsKind: 'normal', conducted: true }, b => [{ ...prF(b, cycle % 2 === 0, pos > 0 ? 'warn' : undefined), detail: pos === 0 ? `PR ${ms(pr)} ms: the first beat after the dropped beat has the shortest PR.` : `PR ${ms(pr)} ms — longer than the previous beat. The AV node is tiring progressively.` }]);
      } else {
        emit({ p: t, pKind: 'sinus', conducted: false }, b => [{ t: b.p! + 0.05, tag: 'Dropped', title: 'Dropped beat (Wenckebach)', tone: 'danger', callout: true, detail: 'This P wave is not followed by a QRS. The PR lengthened beat by beat until one impulse failed to conduct: Mobitz type I (Wenckebach). The block is usually in the AV node and is often benign.' }]);
      }
      t += pp; return t;
    };
  },

  mobitz2: (o) => {
    let t = 0.25, n = 0;
    return (emit) => {
      const pp = 60 / (o.atrialRate ?? 80);
      const pos = n % 4; n++;
      if (pos < 3) emit({ p: t, pKind: 'sinus', qrs: t + 0.18, qrsKind: 'normal', conducted: true }, b => pos === 1 ? [{ ...prF(b, true), detail: 'PR 180 ms and constant on every conducted beat — no progressive lengthening.' }] : []);
      else emit({ p: t, pKind: 'sinus', conducted: false }, b => [{ t: b.p! + 0.05, tag: 'Dropped', title: 'Sudden dropped beat (Mobitz II)', tone: 'danger', callout: true, detail: 'A P wave suddenly fails to conduct, without any PR prolongation beforehand. Mobitz II block is usually below the AV node (His–Purkinje), can progress to complete heart block, and needs pacing assessment.' }]);
      t += pp; return t;
    };
  },

  avb21: (o) => {
    let t = 0.25, n = 0;
    return (emit) => {
      const pp = 60 / (o.atrialRate ?? 84);
      const conducted = n % 2 === 0; const k = n++;
      if (conducted) emit({ p: t, pKind: 'sinus', qrs: t + 0.2, qrsKind: 'normal', conducted: true });
      else emit({ p: t, pKind: 'sinus', conducted: false }, b => k % 4 === 1 ? [{ t: b.p! + 0.05, tag: 'Blocked P', title: '2:1 AV block', tone: 'danger', callout: true, detail: 'Every second P wave is blocked. With only one conducted PR to look at you cannot tell Mobitz I from Mobitz II. A narrow QRS favours the AV node, a broad QRS favours infranodal block.' }] : []);
      t += pp; return t;
    };
  },

  chb: (o) => {
    let pT = 0.15, vT = 0.6, pi = 0, vi = 0;
    const ventricular = o.escape !== 'junctional';
    return (emit) => {
      const pp = 60 / (o.atrialRate ?? 82);
      const rr = 60 / (o.rate ?? (ventricular ? 36 : 46));
      if (pT < vT) {
        const k = pi++;
        emit({ p: pT, pKind: 'sinus', conducted: false }, b => k % 7 === 2 ? [{ t: b.p! + 0.04, tag: 'P', title: 'P waves march through', callout: true, detail: `Regular P waves at ${o.atrialRate ?? 82}/min continue at their own rate, landing anywhere — before, inside or after the QRS complexes. None of them conducts.` }] : k % 2 === 0 ? [pF(b, 'Independent P wave.')] : []);
        pT += pp; return Math.min(pT, vT);
      }
      const k = vi++;
      emit({ qrs: vT, qrsKind: ventricular ? 'escapeV' : 'junctional', vtVariant: 1, hr: bpm(rr) }, b => k % 3 === 1 ? [{ t: b.qrs! + 0.05, tag: ventricular ? 'Ventricular escape' : 'Junctional escape', title: 'Complete (third-degree) AV block', tone: 'danger', callout: true, detail: ventricular ? `A slow, broad escape rhythm at ~${bpm(rr)}/min with no relationship to the P waves (AV dissociation). Ventricular escape rhythms are unreliable: this patient needs urgent pacing.` : `A narrow junctional escape at ~${bpm(rr)}/min, independent of the P waves. More stable than a ventricular escape, but still needs pacing assessment.` }] : []);
      vT += rr; return Math.min(pT, vT);
    };
  },

  vt: (o) => {
    let vT = 0.3, pT = 0.5, vi = 0, pi = 0;
    return (emit) => {
      const rr = 60 / (o.rate ?? 170);
      const pp = 60 / (o.atrialRate ?? 75);
      if (pT < vT) {
        const k = pi++;
        emit({ p: pT, pKind: 'sinus', conducted: false }, b => k % 4 === 2 ? [{ t: b.p! + 0.04, tag: 'Dissociated P', title: 'AV dissociation', callout: true, detail: 'Occasional P waves can be seen marching through the tachycardia at a slower, independent rate. AV dissociation proves the rhythm is VT.' }] : []);
        pT += pp; return Math.min(pT, vT);
      }
      const k = vi++;
      emit({ qrs: vT, qrsKind: 'vt', vtVariant: 0, hr: o.rate ?? 170 }, b => k % 7 === 2 ? [{ t: b.qrs! + 0.06, t2: b.qrs! + 0.16, tag: 'Broad QRS', title: 'Monomorphic VT', tone: 'danger', callout: true, detail: 'Regular broad-complex tachycardia (QRS ≥120 ms), every complex the same shape. Treat a regular broad-complex tachycardia as VT until proven otherwise. Pulseless: defibrillate. Unstable with a pulse: synchronised cardioversion.' }] : []);
      vT += rr; return Math.min(pT, vT);
    };
  },

  vf: () => {
    let started = false;
    return (emit, seg) => {
      if (!started) {
        started = true;
        seg({ from: 0, to: 1e9, kind: 'vf' });
        emit({}, () => [{ t: 1.2, tag: 'VF', title: 'Ventricular fibrillation', tone: 'danger', callout: true, detail: 'Chaotic, irregular deflections of varying shape and size with no identifiable QRS complexes. There is no cardiac output: start CPR and defibrillate immediately (shockable rhythm).' }]);
      }
      return 1e9;
    };
  },

  torsades: (o) => {
    let t = 0.3, cycle = 0;
    return (emit, seg) => {
      // 3 sinus beats with a long QT, then a run of torsades
      const rr = 60 / (o.rate ?? 66);
      const c = cycle++;
      for (let i = 0; i < 3; i++) {
        emit({ p: t, pKind: 'sinus', qrs: t + 0.16, qrsKind: 'normal', conducted: true }, b => i === 1 ? [{ t: b.qrs!, t2: b.qrs! + 0.56, tag: 'Long QT', title: 'QT prolongation', tone: 'warn', callout: true, detail: 'Before the run, the QT is markedly prolonged (QTc >500 ms). Long QT is the substrate for torsades. Look for QT-prolonging drugs, low K⁺/Mg²⁺, or congenital long QT.' }] : []);
        t += rr;
      }
      const from = t - rr + 0.5;
      const len = 4.5 + (c % 2);
      seg({ from, to: from + len, kind: 'torsades' });
      emit({}, () => [{ t: from + 1.2, tag: 'Twisting', title: 'Torsades de pointes', tone: 'danger', callout: true, detail: 'Polymorphic VT where the QRS amplitude waxes and wanes so the complexes seem to twist around the baseline. Give IV magnesium, correct K⁺, stop QT-prolonging drugs; defibrillate if pulseless.' }]);
      t = from + len + 0.6;
      return t;
    };
  },

  asystole: () => {
    let started = false;
    return (emit) => {
      if (!started) { started = true; emit({}, () => [{ t: 2, tag: 'Asystole', title: 'Asystole', tone: 'danger', callout: true, detail: 'No electrical activity — check leads, gain and a second lead before calling it. Non-shockable: CPR and adrenaline as soon as possible, look for reversible causes (4 Hs and 4 Ts).' }]); }
      return 1e9;
    };
  },

  aivr: (o) => {
    let t = 0.3, i = 0;
    return (emit) => {
      const rr = 60 / (o.rate ?? 78);
      const k = i++;
      emit({ qrs: t, qrsKind: 'aivr', vtVariant: 1, hr: o.rate ?? 78 }, b => k % 4 === 1 ? [{ t: b.qrs! + 0.05, tag: 'Broad 78/min', title: 'Accelerated idioventricular rhythm', callout: true, detail: 'Regular broad-complex rhythm at 50–110/min, faster than a ventricular escape but slower than VT. Common after reperfusion of an occluded artery. Usually benign and self-limiting: do not suppress it.' }] : []);
      t += rr; return t;
    };
  },

  paced: (o) => {
    let t = 0.3, i = 0;
    return (emit) => {
      const rr = 60 / (o.rate ?? 70);
      const k = i++;
      emit({ qrs: t, qrsKind: 'paced', spikeV: true, hr: o.rate ?? 70 }, b => k % 4 === 1 ? [{ t: b.qrs! - 0.002, tag: 'Spike', title: 'Ventricular pacing spike', callout: true, detail: 'A sharp vertical pacing spike is immediately followed by a broad QRS: the pacemaker has captured the ventricle. Pacing from the right-ventricular apex gives an LBBB-like QRS with a superior axis.' }] : k % 4 === 3 ? [qrsF(b, 160, true)] : []);
      t += rr; return t;
    };
  },
};

export function createRhythm(id: RhythmId, opts: RhythmOptions = {}): RhythmStream {
  const seed = opts.seed ?? 11;
  return stream(id, rng => BUILDERS[id](opts, rng), makeBaseline(seed), seed);
}

export const RHYTHM_LABEL: Record<RhythmId, string> = {
  nsr: 'Normal sinus rhythm', sinusBrady: 'Sinus bradycardia', sinusTachy: 'Sinus tachycardia', sinusArrhythmia: 'Sinus arrhythmia',
  sinusPause: 'Sinus pause / arrest', pac: 'Premature atrial complexes', pvc: 'Premature ventricular complexes', bigeminy: 'Ventricular bigeminy',
  af: 'Atrial fibrillation', flutter: 'Atrial flutter (2:1)', mat: 'Multifocal atrial tachycardia', svt: 'SVT (AVNRT)', junctional: 'Junctional rhythm',
  avb1: 'First-degree AV block', mobitz1: 'Second-degree AV block, Mobitz I', mobitz2: 'Second-degree AV block, Mobitz II', avb21: '2:1 AV block',
  chb: 'Complete heart block', vt: 'Ventricular tachycardia', vf: 'Ventricular fibrillation', torsades: 'Torsades de pointes', asystole: 'Asystole',
  aivr: 'Accelerated idioventricular rhythm', paced: 'Ventricular paced rhythm',
};
