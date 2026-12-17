// Core types for the ECG synthesis engine.
// Coordinate frame (patient's frame): x = patient's left, y = inferior (feet), z = anterior (chest).

export type Vec3 = [number, number, number];

export type LeadName =
  | 'I' | 'II' | 'III' | 'aVR' | 'aVL' | 'aVF'
  | 'V1' | 'V2' | 'V3' | 'V4' | 'V5' | 'V6';

export const LEADS: LeadName[] = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

/** One Gaussian-shaped component of a waveform, projected onto each lead by its vector. */
export interface Wave {
  t: number;        // centre time (s)
  w1: number;       // sigma of rising half (s)
  w2: number;       // sigma of falling half (s)
  flat?: number;    // plateau length between halves (s)
  amp: number;      // mV
  v: Vec3;          // direction (normalised by engine)
  spike?: boolean;  // pacing spike: drawn with a vertical stroke
}

export type ST_Territory = 'none' | 'anterior' | 'inferior' | 'lateral' | 'highLateral' | 'posterior' | 'diffuse' | 'avr' | 'anteroseptal';

/** Morphology of conducted beats: everything a 12-lead "playground" can change. */
export interface Morph {
  axis: number;        // QRS frontal axis in degrees (normal ~ +60)
  pAmp: number;        // P amplitude scale (1 = normal)
  pMs: number;         // P duration (ms)
  pMorph: 'normal' | 'lae' | 'rae';
  prMs: number;        // PR interval (ms)
  qrsMs: number;       // QRS duration (ms)
  qrsAmp: number;      // QRS voltage scale
  bbb: 'none' | 'rbbb' | 'lbbb';
  fascicular: 'none' | 'lafb' | 'lpfb';
  stMv: number;        // ST shift magnitude (mV) along territory vector
  stTerritory: ST_Territory;
  qWaves: ST_Territory; // pathological Q waves (established infarct)
  tAmp: number;        // T amplitude scale
  tPeaked: boolean;
  tInvert: ST_Territory; // T-wave inversion territory
  qtcMs: number;       // corrected QT (ms)
  uAmp: number;        // U wave mV
  delta: boolean;      // pre-excitation (WPW)
  osborn: number;      // J (Osborn) wave mV
  lvh: boolean;
  rvh: boolean;
  wellens: boolean;
  deWinter: boolean;
  hyperacuteT: ST_Territory; // broad, bulky T waves facing an acute occlusion
  prDepression: number; // mV (pericarditis)
  sineWave: boolean;    // severe hyperkalaemia
}

export const NORMAL_MORPH: Morph = {
  axis: 60, pAmp: 1, pMs: 90, pMorph: 'normal', prMs: 160, qrsMs: 90, qrsAmp: 1,
  bbb: 'none', fascicular: 'none', stMv: 0, stTerritory: 'none', qWaves: 'none',
  tAmp: 1, tPeaked: false, tInvert: 'none', qtcMs: 410, uAmp: 0.03, delta: false, osborn: 0,
  lvh: false, rvh: false, wellens: false, deWinter: false, hyperacuteT: 'none', prDepression: 0, sineWave: false,
};

export type QrsKind = 'normal' | 'pvc' | 'vt' | 'paced' | 'escapeV' | 'junctional' | 'aberrant' | 'fusion' | 'aivr';
export type PKind = 'sinus' | 'ectopic' | 'retro' | 'flutter' | 'paced';

/** A beat event in the rhythm timeline. Times are in seconds. */
export interface BeatEvent {
  id: number;
  p?: number;          // P-wave onset
  pKind?: PKind;
  pVariant?: number;   // for MAT etc.
  qrs?: number;        // QRS onset
  qrsKind?: QrsKind;
  vtVariant?: number;  // focus variant
  spikeV?: boolean;    // ventricular pacing spike before QRS
  spikeA?: boolean;    // atrial pacing spike before P
  conducted?: boolean; // P conducted to the ventricles
  hr?: number;         // instantaneous rate at this beat (bpm)
}

/** An explanatory pointer that can be revealed on a strip or the live monitor. */
export interface Finding {
  id: string;
  t: number;            // time the pointer points at
  t2?: number;          // optional end of a span (e.g. an interval)
  tag: string;          // short marker text e.g. "P", "PR 280 ms", "Dropped"
  title: string;        // heading in the info panel
  detail: string;       // explanation
  tone?: 'info' | 'warn' | 'danger';
  beatId?: number;
  callout?: boolean;    // a main teaching point (vs a minor marker)
}
