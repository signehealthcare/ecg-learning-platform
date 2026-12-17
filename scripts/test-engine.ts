// Automated checks that the generated ECGs measure what they claim to show.
// Run: npm test
import { EcgModel, type EcgSpec } from '../src/ecg/model';
import { createRhythm } from '../src/ecg/rhythms';
import type { LeadName } from '../src/ecg/types';
import { LEADS } from '../src/ecg/types';

let pass = 0, fail = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (ok) { pass++; console.log(`  ✓ ${name}${detail ? ' — ' + detail : ''}`); }
  else { fail++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
};
const FS = 1000;
const model = (s: EcgSpec) => new EcgModel({ ...s, noise: 0 });

/** Detect QRS peaks in lead II by slope energy. Returns times (s). */
function qrsTimes(m: EcgModel, lead: LeadName = 'II', dur = 10) {
  const x = m.sample(lead, 0, dur, FS);
  const d = new Float32Array(x.length);
  for (let i = 1; i < x.length; i++) d[i] = Math.abs(x[i] - x[i - 1]) * FS; // mV/s
  const thr = Math.max(...d) * 0.35;
  const out: number[] = [];
  let last = -1;
  for (let i = 1; i < d.length - 1; i++) if (d[i] > thr && i - last > 0.2 * FS) { out.push(i / FS); last = i; }
  return out;
}
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const rrs = (t: number[]) => t.slice(1).map((v, i) => v - t[i]);

/** Net QRS area in a lead for the first conducted beat (mV·ms). */
function qrsArea(m: EcgModel, lead: LeadName) {
  m.ensure(3);
  const b = m.stream.beats.find(x => x.qrs !== undefined && x.qrs > 0.5)!;
  let a = 0;
  for (let t = b.qrs!; t < b.qrs! + (m.morph.qrsMs + 30) / 1000; t += 0.001) a += m.lead(lead, t);
  return a;
}
/** ST level at J+60 ms relative to the PR segment baseline, in mm (10 mm/mV). */
function stLevel(m: EcgModel, lead: LeadName) {
  m.ensure(3);
  const b = m.stream.beats.find(x => x.qrs !== undefined && x.p !== undefined && x.qrs > 0.5)!;
  const base = m.lead(lead, b.qrs! - 0.015);
  const j = b.qrs! + m.morph.qrsMs / 1000;
  return (m.lead(lead, j + 0.06) - base) * 10;
}
/** QRS duration from the combined absolute signal of all 12 leads. */
function qrsDuration(m: EcgModel) {
  m.ensure(3);
  const b = m.stream.beats.find(x => x.qrs !== undefined && x.qrs > 0.5)!;
  const env = (t: number) => Math.max(...LEADS.map(l => Math.abs(m.lead(l, t) - m.lead(l, b.qrs! - 0.01))));
  let start = b.qrs! - 0.03, end = b.qrs! + 0.25;
  for (let t = b.qrs! - 0.03; t < b.qrs! + 0.05; t += 0.001) if (env(t) > 0.05) { start = t; break; }
  // end: last time within window where the slope of the envelope is steep (QRS), before ST
  let lastSteep = start;
  for (let t = start; t < b.qrs! + 0.22; t += 0.001) {
    const s = Math.max(...LEADS.map(l => Math.abs(m.lead(l, t + 0.001) - m.lead(l, t)) * 1000));
    if (s > 3.5) lastSteep = t;
  }
  end = lastSteep;
  return Math.round((end - start) * 1000);
}

console.log('\nRate and rhythm');
for (const rate of [45, 72, 120]) {
  const m = model({ rhythm: 'nsr', options: { rate } });
  const r = 60 / mean(rrs(qrsTimes(m)));
  check(`Sinus at ${rate}/min measures ${rate}`, Math.abs(r - rate) / rate < 0.04, `${r.toFixed(1)}/min`);
}
{
  const m = model({ rhythm: 'af', options: { rate: 100 } });
  const r = rrs(qrsTimes(m, 'II', 20));
  const cv = Math.sqrt(mean(r.map(v => (v - mean(r)) ** 2))) / mean(r);
  check('AF is irregularly irregular (RR coefficient of variation > 0.15)', cv > 0.15, `CV ${cv.toFixed(2)}`);
  const s = createRhythm('af'); s.extend(10);
  check('AF has no P waves', s.beats.every(b => b.p === undefined));
}
{
  const m = model({ rhythm: 'flutter', options: { ratio: 2 } });
  const r = 60 / mean(rrs(qrsTimes(m, 'V6')));
  check('2:1 flutter ventricular rate ≈ 150', Math.abs(r - 150) < 6, `${r.toFixed(0)}/min`);
}
{
  const s = createRhythm('chb'); s.extend(20);
  const ps = s.beats.filter(b => b.p !== undefined).map(b => b.p!);
  const qs = s.beats.filter(b => b.qrs !== undefined).map(b => b.qrs!);
  const ar = 60 / mean(rrs(ps)), vr = 60 / mean(rrs(qs));
  check('Complete heart block: atrial rate > ventricular rate', ar > vr + 20, `atrial ${ar.toFixed(0)}, ventricular ${vr.toFixed(0)}`);
  check('Complete heart block: no P conducts', s.beats.every(b => b.p === undefined || b.qrs === undefined));
}
{
  const s = createRhythm('mobitz1'); s.extend(12);
  const prs = s.beats.slice(0, 4).map(b => b.qrs !== undefined ? Math.round((b.qrs - b.p!) * 1000) : null);
  check('Mobitz I: PR lengthens then a beat drops', prs[0]! < prs[1]! && prs[1]! < prs[2]! && prs[3] === null, prs.join(', '));
  const s2 = createRhythm('mobitz2'); s2.extend(12);
  const prs2 = s2.beats.filter(b => b.qrs !== undefined).map(b => Math.round((b.qrs! - b.p!) * 1000));
  check('Mobitz II: PR constant in conducted beats', new Set(prs2).size === 1, `${prs2[0]} ms`);
  check('Mobitz II: some P waves blocked', s2.beats.some(b => b.qrs === undefined));
}
{
  const s = createRhythm('avb1'); s.extend(5);
  const pr = Math.round((s.beats[1].qrs! - s.beats[1].p!) * 1000);
  check('First-degree block PR > 200 ms', pr > 200, `${pr} ms`);
}

console.log('\nLead polarity (normal axis +60°)');
{
  const m = model({ rhythm: 'nsr' });
  for (const l of ['I', 'II', 'aVF', 'V5', 'V6'] as LeadName[]) check(`QRS positive in ${l}`, qrsArea(m, l) > 0);
  for (const l of ['aVR', 'V1'] as LeadName[]) check(`QRS negative in ${l}`, qrsArea(m, l) < 0);
}
{
  const m = model({ rhythm: 'nsr', morph: { fascicular: 'lafb' } });
  check('LAFB: positive in I, negative in II and aVF (left axis)', qrsArea(m, 'I') > 0 && qrsArea(m, 'II') < 0 && qrsArea(m, 'aVF') < 0);
  const r = model({ rhythm: 'nsr', morph: { axis: 120 } });
  check('Axis +120°: negative in I, positive in aVF (right axis)', qrsArea(r, 'I') < 0 && qrsArea(r, 'aVF') > 0);
}

console.log('\nST territories (ST at J+60 ms)');
{
  const m = model({ rhythm: 'nsr', morph: { stTerritory: 'inferior', stMv: 0.35 } });
  const [ii, iii, avf, avl] = (['II', 'III', 'aVF', 'aVL'] as LeadName[]).map(l => stLevel(m, l));
  check('Inferior STEMI: ≥1 mm elevation in II, III, aVF', ii >= 1 && iii >= 1 && avf >= 1, `II ${ii.toFixed(1)}, III ${iii.toFixed(1)}, aVF ${avf.toFixed(1)} mm`);
  check('Inferior STEMI: III > II (RCA pattern)', iii > ii);
  check('Inferior STEMI: reciprocal depression in aVL', avl < -0.5, `${avl.toFixed(1)} mm`);
}
{
  const m = model({ rhythm: 'nsr', morph: { stTerritory: 'anterior', stMv: 0.35 } });
  const v = (['V2', 'V3', 'V4'] as LeadName[]).map(l => stLevel(m, l));
  check('Anterior STEMI: ≥2 mm elevation in V2–V4', v.every(x => x >= 2), v.map(x => x.toFixed(1)).join(', ') + ' mm');
}
{
  const m = model({ rhythm: 'nsr', morph: { stTerritory: 'posterior', stMv: 0.3 } });
  const v = (['V1', 'V2', 'V3'] as LeadName[]).map(l => stLevel(m, l));
  check('Posterior MI: ST depression in V1–V3', v.every(x => x < -0.5), v.map(x => x.toFixed(1)).join(', ') + ' mm');
}
{
  const m = model({ rhythm: 'nsr', morph: { stTerritory: 'avr', stMv: 0.25 } });
  check('aVR pattern: elevation in aVR, depression in V5', stLevel(m, 'aVR') > 0.5 && stLevel(m, 'V5') < -0.5);
}
{
  const m = model({ rhythm: 'nsr' });
  const worst = Math.max(...LEADS.map(l => Math.abs(stLevel(m, l))));
  check('Normal ECG: no ST deviation ≥0.5 mm in any lead', worst < 0.5, `max ${worst.toFixed(2)} mm`);
}

console.log('\nQRS duration');
for (const [name, morph, lo, hi] of [
  ['Normal', {}, 70, 115], ['RBBB', { bbb: 'rbbb', qrsMs: 130 }, 115, 150], ['LBBB', { bbb: 'lbbb', qrsMs: 150 }, 125, 175],
] as const) {
  const d = qrsDuration(model({ rhythm: 'nsr', morph: morph as never }));
  check(`${name} QRS ${lo}–${hi} ms`, d >= lo && d <= hi, `${d} ms`);
}
{
  const m = model({ rhythm: 'nsr', morph: { bbb: 'rbbb', qrsMs: 130 } });
  m.ensure(3);
  check('RBBB: terminal positive deflection in V1 (R′)', (() => { const b = m.stream.beats.find(x => x.qrs! > 0.5)!; return m.lead('V1', b.qrs! + 0.1) > 0.2; })());
  const l = model({ rhythm: 'nsr', morph: { bbb: 'lbbb', qrsMs: 150 } });
  check('LBBB: QRS negative in V1, positive in V6', qrsArea(l, 'V1') < 0 && qrsArea(l, 'V6') > 0);
}

console.log('\nHyperkalaemia');
{
  const n = model({ rhythm: 'nsr' }), k = model({ rhythm: 'nsr', morph: { tPeaked: true } });
  const peak = (m: EcgModel) => { const b = m.stream.beats.find(x => x.qrs! > 0.5)!; let mx = 0; for (let t = b.qrs! + 0.15; t < b.qrs! + 0.45; t += 0.002) mx = Math.max(mx, m.lead('V3', t)); return mx; };
  n.ensure(3); k.ensure(3);
  check('Peaked T: T amplitude in V3 at least 2× normal', peak(k) > 2 * peak(n), `${peak(n).toFixed(2)} → ${peak(k).toFixed(2)} mV`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
