// Combines a rhythm stream with a morphology to produce lead voltages, the heart vector,
// and the activation state used by the 3D heart.

import { conductedQrsT, fusionQrsT, leadGain, pWaves, project, qtFor, ventricularQrsT, waveAt, waveSpan, type KWave } from './engine';
import { createRhythm, type RhythmId, type RhythmOptions, type RhythmStream } from './rhythms';
import type { BeatEvent, LeadName, Morph, Vec3 } from './types';
import { NORMAL_MORPH } from './types';

interface BeatWaves { beat: BeatEvent; waves: KWave[]; from: number; to: number }

export interface Activation {
  atria: number | null;      // 0..1 progress of atrial depolarisation
  atrialChaos: number;       // 0..1 intensity of AF/flutter activity
  flutterPhase: number | null;
  av: number | null;         // 0..1 progress through AV node/His
  vent: number | null;       // 0..1 progress of ventricular depolarisation
  ventOrigin: 'normal' | 'lv' | 'rv' | 'paced' | 'junctional';
  repol: number | null;      // 0..1 ventricular repolarisation
  ventChaos: number;         // VF / torsades
  blocked: boolean;          // a P wave just failed to conduct
}

export interface EcgSpec {
  rhythm: RhythmId;
  options?: RhythmOptions;
  morph?: Partial<Morph>;
  noise?: number; // baseline noise mV
}

export class EcgModel {
  readonly stream: RhythmStream;
  readonly morph: Morph;
  readonly noise: number;
  private cache: BeatWaves[] = [];
  private builtUpTo = 0;

  constructor(spec: EcgSpec) {
    this.morph = { ...NORMAL_MORPH, ...(spec.morph ?? {}) };
    if (this.morph.delta) this.morph.prMs = Math.min(this.morph.prMs, 110);
    const opts = { ...spec.options };
    if (opts.prMs === undefined && spec.morph?.prMs !== undefined) opts.prMs = this.morph.prMs;
    if (this.morph.delta && opts.prMs === undefined) opts.prMs = this.morph.prMs;
    this.stream = createRhythm(spec.rhythm, opts);
    this.noise = spec.noise ?? 0.006;
  }

  /** Build wave lists for all beats up to time t. */
  ensure(t: number) {
    if (t <= this.builtUpTo) return;
    this.stream.extend(t + 2);
    const beats = this.stream.beats;
    for (let i = this.cache.length; i < beats.length; i++) {
      const b = beats[i];
      this.cache.push(this.buildBeat(b, i));
    }
    this.builtUpTo = t;
  }

  private prevQrs(i: number): number | undefined {
    const beats = this.stream.beats;
    for (let j = i - 1; j >= 0; j--) if (beats[j].qrs !== undefined) return beats[j].qrs;
    return undefined;
  }

  private buildBeat(b: BeatEvent, i: number): BeatWaves {
    const m = this.morph;
    const waves: KWave[] = [];
    if (b.p !== undefined) {
      if (b.spikeA) waves.push({ k: 'spike', t: b.p - 0.002, w1: 0.0012, w2: 0.0012, amp: 1.5, v: [0.3, 0.8, 0.5], spike: true });
      waves.push(...pWaves(b.p, m, b.pKind, b.pVariant));
      if (m.prDepression > 0 && b.qrs !== undefined) {
        const s = b.p + m.pMs / 1000, e = b.qrs;
        if (e > s) waves.push({ k: 'st', t: (s + e) / 2, w1: 0.012, w2: 0.012, flat: Math.max(0, e - s - 0.03), amp: m.prDepression, v: [-0.45, -0.8, -0.35] });
      }
    }
    if (b.qrs !== undefined) {
      const pq = this.prevQrs(i);
      const rr = pq !== undefined ? Math.max(0.25, b.qrs - pq) : 60 / (b.hr ?? 72);
      const k = b.qrsKind ?? 'normal';
      if (k === 'normal' || k === 'junctional' || k === 'aberrant') waves.push(...conductedQrsT(b.qrs, m, rr, k === 'aberrant'));
      else if (k === 'fusion') waves.push(...fusionQrsT(b.qrs, m, rr));
      else waves.push(...ventricularQrsT(b.qrs, k, rr, b.vtVariant ?? 0, !!b.spikeV));
    }
    let from = Infinity, to = -Infinity;
    for (const w of waves) { const [a, c] = waveSpan(w); if (a < from) from = a; if (c > to) to = c; }
    return { beat: b, waves, from, to };
  }

  private beatsNear(t: number): BeatWaves[] {
    // cache is in emission (time) order; scan a window around t
    const out: BeatWaves[] = [];
    const c = this.cache;
    // binary search on `from`
    let lo = 0, hi = c.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if ((c[mid].from === Infinity ? -1 : c[mid].from) < t - 1.5) lo = mid + 1; else hi = mid; }
    for (let i = Math.max(0, lo - 3); i < c.length; i++) {
      const bw = c[i];
      if (bw.from === Infinity) continue;
      if (bw.from > t) break;
      if (bw.to >= t) out.push(bw);
    }
    return out;
  }

  private noiseAt(t: number, lead: number): number {
    if (this.noise <= 0) return 0;
    const n = Math.sin(t * 2 * Math.PI * 0.27 + lead) * 0.6 + Math.sin(t * 2 * Math.PI * 0.11 + lead * 2) * 0.4;
    const x = Math.sin((t * 1000 + lead * 37) * 12.9898) * 43758.5453;
    const hf = (x - Math.floor(x)) - 0.5;
    return this.noise * (n * 2.5 + hf * 0.8);
  }

  /** Voltage (mV) in one lead at time t. */
  lead(lead: LeadName, t: number, leadIndex = 0): number {
    this.ensure(t);
    let v = 0;
    for (const bw of this.beatsNear(t)) {
      for (const w of bw.waves) {
        const [a, b] = waveSpan(w);
        if (t < a || t > b) continue;
        v += waveAt(w, t) * project(w.v, lead) * leadGain(lead, w.k);
      }
    }
    const base = this.stream.baseline(t);
    v += project(base, lead) * (lead.startsWith('V') ? 1.3 : 1);
    return v + this.noiseAt(t, leadIndex);
  }

  /** Sample a lead from t0 to t1 at `fs` Hz. */
  sample(lead: LeadName, t0: number, t1: number, fs = 500, leadIndex = 0): Float32Array {
    this.ensure(t1);
    const n = Math.max(1, Math.round((t1 - t0) * fs));
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = this.lead(lead, t0 + i / fs, leadIndex);
    return out;
  }

  /** Instantaneous heart vector (mV) — drives the 3D arrow. */
  vector(t: number): Vec3 {
    this.ensure(t);
    const v: Vec3 = [0, 0, 0];
    for (const bw of this.beatsNear(t)) for (const w of bw.waves) {
      if (w.k === 'spike') continue;
      const a = waveAt(w, t);
      v[0] += a * w.v[0]; v[1] += a * w.v[1]; v[2] += a * w.v[2];
    }
    const b = this.stream.baseline(t);
    return [v[0] + b[0], v[1] + b[1], v[2] + b[2]];
  }

  /** Activation state for the 3D conduction animation. */
  activation(t: number): Activation {
    this.ensure(t);
    const m = this.morph;
    const act: Activation = { atria: null, atrialChaos: 0, flutterPhase: null, av: null, vent: null, ventOrigin: 'normal', repol: null, ventChaos: 0, blocked: false };
    const seg = this.stream.segments.find(s => t >= s.from && t <= s.to);
    if (seg?.kind === 'af') act.atrialChaos = 1;
    if (seg?.kind === 'flutter') { act.atrialChaos = 0.5; act.flutterPhase = (t * 5) % 1; }
    if (seg?.kind === 'vf' || seg?.kind === 'torsades') act.ventChaos = 1;
    const beats = this.stream.beats;
    // scan recent beats (emission order is chronological)
    for (let i = beats.length - 1; i >= 0; i--) {
      const b = beats[i];
      const start = b.p ?? b.qrs;
      if (start === undefined) continue;
      if (start > t) continue;
      if (start < t - 2.5) break;
      if (b.p !== undefined && b.pKind !== 'flutter') {
        const pd = m.pMs / 1000;
        if (t >= b.p && t <= b.p + pd) act.atria = (t - b.p) / pd;
        if (b.qrs !== undefined && b.conducted !== false && t > b.p + pd * 0.5 && t < b.qrs) act.av = (t - (b.p + pd * 0.5)) / Math.max(0.02, b.qrs - (b.p + pd * 0.5));
        if (b.conducted === false && t > b.p + pd && t < b.p + pd + 0.25) act.blocked = true;
      }
      if (b.qrs !== undefined) {
        const k = b.qrsKind ?? 'normal';
        const wide = k === 'normal' || k === 'junctional' ? (m.bbb === 'lbbb' ? 0.15 : m.bbb === 'rbbb' ? 0.12 : m.qrsMs / 1000) : 0.16;
        if (t >= b.qrs && t <= b.qrs + wide && act.vent === null) {
          act.vent = (t - b.qrs) / wide;
          act.ventOrigin = k === 'paced' ? 'paced' : k === 'junctional' ? 'junctional' : (k === 'normal' || k === 'aberrant' || k === 'fusion') ? 'normal' : (b.vtVariant ?? 0) % 2 === 0 ? 'lv' : 'rv';
        }
        if (k === 'junctional' && b.qrs - t > -0.02 && b.qrs - t < 0.04 && act.av === null) act.av = 1 - (b.qrs - t) / 0.04;
        const prevQ = this.prevQrs(i);
        const rr = prevQ !== undefined ? b.qrs - prevQ : 0.85;
        const qt = qtFor(m.qtcMs, rr);
        if (t > b.qrs + wide && t < b.qrs + qt && act.repol === null) act.repol = (t - b.qrs - wide) / (qt - wide);
      }
    }
    return act;
  }
}

