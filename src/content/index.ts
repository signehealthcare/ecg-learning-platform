import type { EcgSpec } from '../ecg/model';
import type { RhythmId } from '../ecg/rhythms';
import { blocks, electrolytes, ischaemia } from './clinical';
import { foundations } from './foundations';
import { rhythms } from './rhythms';
import { reviewOf, SHOW_DRAFTS, unitPayload } from './review';
import type { Module, Topic } from './types';

/** Every topic written so far, including drafts. Students only ever see `TOPICS` (below), which is filtered by clinical sign-off. */
export const ALL_TOPICS: Topic[] = [...foundations, ...rhythms, ...blocks, ...ischaemia, ...electrolytes];

const ALL_MODULES: Module[] = [
  {
    id: 'foundations', n: 1, title: 'Foundations', blurb: 'How the ECG is made and the step-by-step read.',
    objectives: ['Explain how the conduction system produces each wave', 'Record and check a 12-lead correctly', 'Read any ECG with one repeatable system'],
    topics: ['conduction', 'paper-leads', 'rate', 'rhythm', 'axis', 'intervals'], soon: ['Artefacts and lead misplacement'],
  },
  {
    id: 'rhythms', n: 2, title: 'Rhythms', blurb: 'Identify each rhythm, judge stability, start treatment.',
    objectives: ['Identify sinus, atrial, junctional and ventricular rhythms', 'Tell VT from SVT with aberrancy', 'Apply the tachycardia and arrest algorithms'],
    topics: ['sinus', 'af', 'flutter', 'svt', 'ectopics', 'vt', 'arrest'], soon: ['Multifocal atrial tachycardia', 'Junctional rhythms', 'WPW and pre-excitation in depth', 'VT vs SVT with aberrancy: algorithms'],
  },
  {
    id: 'blocks', n: 3, title: 'Blocks and pacing', blurb: 'AV and bundle branch blocks; pacemakers.',
    objectives: ['Classify AV blocks and predict progression', 'Recognise bundle branch and fascicular blocks', 'Recognise normal and failing pacemakers'],
    topics: ['av-block', 'chb', 'bbb'], soon: ['Fascicular and bifascicular blocks', 'Pacemaker rhythms and malfunction'],
  },
  {
    id: 'ischaemia', n: 4, title: 'Ischaemia and infarction', blurb: 'Find the occlusion, localise it, avoid the mimics.',
    objectives: ['Apply STEMI criteria and spot reciprocal change', 'Localise the culprit artery', 'Recognise OMI patterns and STE mimics'],
    topics: ['stemi', 'omi'], soon: ['Pericarditis vs STEMI vs early repolarisation', 'Old MI and LV aneurysm'],
  },
  {
    id: 'systemic', n: 5, title: 'Electrolytes, drugs and systemic disease', blurb: 'Non-coronary ECG emergencies.',
    objectives: ['Recognise electrolyte and drug effects', 'Recognise the lethal causes of syncope', 'Start treatment from the ECG'],
    topics: ['hyperk'], soon: ['Hypokalaemia, calcium and magnesium', 'Digoxin, tricyclics and QT drugs', 'Hypothermia', 'Pulmonary embolism', 'Brugada, long QT, HCM, ARVC', 'Pericardial effusion and tamponade', 'Paediatric ECG'],
  },
  {
    id: 'cases', n: 6, title: 'Cases and exam practice', blurb: 'Read whole ECGs step by step, then mixed practice.',
    objectives: ['Use the systematic read under time pressure', 'Combine ECG findings with the clinical picture', 'Make the next management decision'],
    topics: [], soon: [],
  },
];

/** Pool of rhythm-recognition items for mixed practice and spaced review. */
export interface PracticeItem { id: string; topic: string; answer: string; spec: EcgSpec; mode: 'strip' | '12lead'; leads?: ('II' | 'V1')[]; confusers: string[]; why: string }

const R = (id: RhythmId, topic: string, answer: string, confusers: string[], why: string, extra: Partial<PracticeItem> = {}): PracticeItem =>
  ({ id: 'rx-' + id + (extra.id ?? ''), topic, answer, spec: { rhythm: id, ...(extra.spec ?? {}) }, mode: extra.mode ?? 'strip', leads: extra.leads ?? ['II'], confusers, why });

export const ALL_PRACTICE: PracticeItem[] = [
  R('nsr', 'sinus', 'Normal sinus rhythm', ['Sinus arrhythmia', 'First-degree AV block', 'Junctional rhythm'], 'Regular, 60–100/min, a normal P before every QRS with PR 120–200 ms.'),
  R('sinusBrady', 'sinus', 'Sinus bradycardia', ['Complete heart block', 'Junctional rhythm', 'Mobitz II'], 'Normal P before every QRS at a rate below 60/min.'),
  R('sinusTachy', 'sinus', 'Sinus tachycardia', ['SVT (AVNRT)', 'Atrial flutter', 'Atrial fibrillation'], 'Normal P waves before each QRS, rate >100/min.'),
  R('sinusArrhythmia', 'sinus', 'Sinus arrhythmia', ['Atrial fibrillation', 'Premature atrial complexes', 'Mobitz I'], 'Normal P waves; RR varies gradually and cyclically.'),
  R('af', 'af', 'Atrial fibrillation', ['Multifocal atrial tachycardia', 'Atrial flutter', 'Sinus arrhythmia'], 'Irregularly irregular with no organised P waves.', { leads: ['II', 'V1'] }),
  R('flutter', 'flutter', 'Atrial flutter', ['Sinus tachycardia', 'SVT (AVNRT)', 'Atrial fibrillation'], 'Sawtooth flutter waves at ~300/min with 2:1 conduction (rate 150).', { leads: ['II', 'V1'] }),
  R('flutter', 'flutter', 'Atrial flutter', ['Atrial fibrillation', 'Sinus rhythm with PACs', 'Complete heart block'], 'Sawtooth flutter waves with 4:1 conduction.', { id: '4', spec: { rhythm: 'flutter', options: { ratio: 4 } } }),
  R('svt', 'svt', 'SVT (AVNRT)', ['Sinus tachycardia', 'Atrial flutter', 'Ventricular tachycardia'], 'Regular narrow-complex tachycardia ~180/min with no visible P waves.'),
  R('pac', 'ectopics', 'Premature atrial complexes', ['Premature ventricular complexes', 'Sinus arrhythmia', 'Mobitz II'], 'Early, differently shaped P waves with narrow QRS.'),
  R('pvc', 'ectopics', 'Premature ventricular complexes', ['Premature atrial complexes', 'Ventricular tachycardia', 'Intermittent LBBB'], 'Early broad QRS without a P wave, followed by a compensatory pause.'),
  R('bigeminy', 'ectopics', 'Ventricular bigeminy', ['Mobitz I', 'Premature atrial complexes', 'Atrial fibrillation'], 'Every other beat is a PVC.'),
  R('vt', 'vt', 'Ventricular tachycardia', ['SVT (AVNRT)', 'Atrial flutter', 'Torsades de pointes'], 'Regular broad-complex tachycardia with AV dissociation.', { leads: ['II', 'V1'] }),
  R('vf', 'arrest', 'Ventricular fibrillation', ['Torsades de pointes', 'Asystole', 'Ventricular tachycardia'], 'Chaotic waveform with no QRS complexes.'),
  R('torsades', 'arrest', 'Torsades de pointes', ['Ventricular fibrillation', 'Monomorphic VT', 'Atrial flutter'], 'Polymorphic VT with twisting amplitude after long-QT beats.', { spec: { rhythm: 'torsades', morph: { qtcMs: 560 } } }),
  R('asystole', 'arrest', 'Asystole', ['Ventricular fibrillation', 'Complete heart block', 'Sinus arrest'], 'No electrical activity.'),
  R('aivr', 'vt', 'Accelerated idioventricular rhythm', ['Ventricular tachycardia', 'Complete heart block', 'Junctional rhythm'], 'Regular broad rhythm at 50–110/min (here ~78).'),
  R('avb1', 'av-block', 'First-degree AV block', ['Normal sinus rhythm', 'Mobitz I', 'Complete heart block'], 'Every P conducts with a constant PR >200 ms.'),
  R('mobitz1', 'av-block', 'Second-degree AV block, Mobitz I', ['Mobitz II', 'Complete heart block', 'Sinus arrhythmia'], 'PR lengthens progressively until a P wave is blocked.'),
  R('mobitz2', 'av-block', 'Second-degree AV block, Mobitz II', ['Mobitz I', 'First-degree AV block', 'Premature atrial complexes'], 'Constant PR with sudden non-conducted P waves.'),
  R('avb21', 'av-block', '2:1 AV block', ['Sinus bradycardia', 'Complete heart block', 'Atrial bigeminy'], 'Every second P wave is not conducted.'),
  R('chb', 'chb', 'Complete heart block', ['Mobitz II', '2:1 AV block', 'Sinus bradycardia'], 'P waves and QRS complexes are independent; atrial rate > ventricular rate.'),
  R('paced', 'bbb', 'Ventricular paced rhythm', ['Ventricular tachycardia', 'LBBB', 'Accelerated idioventricular rhythm'], 'Pacing spikes followed by broad QRS complexes.'),
  R('junctional', 'sinus', 'Junctional rhythm', ['Sinus bradycardia', 'Complete heart block', 'Atrial fibrillation'], 'Narrow QRS at 40–60/min with retrograde P waves just after the QRS.'),
];

/** Cases for the step-by-step systematic read. */
export interface ReadStep { key: string; label: string; question: string; options: string[]; answer: number; explain: string }
export interface ReadCase { id: string; title: string; stem: string; spec: EcgSpec; steps: ReadStep[]; synthesis: string; next: string }

const rateStep = (_rate: string, opts: string[], ans: number, ex: string): ReadStep => ({ key: 'rate', label: 'Rate', question: 'What is the ventricular rate?', options: opts, answer: ans, explain: ex });

export const ALL_CASES: ReadCase[] = [
  {
    id: 'case-inferior', title: 'Chest pain at 3 a.m.',
    stem: 'A 58-year-old man has had 40 minutes of crushing central chest pain with sweating. BP 104/70.',
    spec: { rhythm: 'nsr', options: { rate: 78 }, morph: { stTerritory: 'inferior', stMv: 0.38 } },
    steps: [
      rateStep('78', ['About 50/min', 'About 78/min', 'About 120/min', 'About 150/min'], 1, 'RR ≈ 3.8 large squares → 300 ÷ 3.8 ≈ 78/min.'),
      { key: 'rhythm', label: 'Rhythm', question: 'What is the rhythm?', options: ['Sinus rhythm', 'Atrial fibrillation', 'Junctional rhythm', 'Complete heart block'], answer: 0, explain: 'Regular with an upright P wave before every QRS in II.' },
      { key: 'axis', label: 'Axis', question: 'Axis?', options: ['Normal', 'Left axis deviation', 'Right axis deviation', 'Extreme'], answer: 0, explain: 'QRS positive in I and aVF.' },
      { key: 'pr', label: 'PR / QRS', question: 'PR and QRS?', options: ['Both normal', 'Long PR', 'Broad QRS', 'Short PR with delta wave'], answer: 0, explain: 'PR 160 ms, QRS 90 ms.' },
      { key: 'st', label: 'ST segment', question: 'Where is the ST elevation?', options: ['None', 'II, III, aVF with depression in aVL and I', 'V1–V4', 'Diffuse, all leads'], answer: 1, explain: 'Inferior ST elevation, more in III than II, with reciprocal ST depression in aVL and I.' },
      { key: 'culprit', label: 'Localise', question: 'Most likely culprit artery?', options: ['Left anterior descending', 'Right coronary artery', 'Left main', 'Circumflex (high lateral)'], answer: 1, explain: 'STE III > II and ST depression in I favour the RCA.' },
    ],
    synthesis: 'Inferior STEMI, likely right coronary artery occlusion, sinus rhythm.',
    next: 'Activate the cath lab for primary PCI (within 120 min of diagnosis). Aspirin and anticoagulation per protocol. Record V4R: if RV infarction, avoid nitrates and give fluids for hypotension. Watch for AV block and bradycardia.',
  },
  {
    id: 'case-k', title: 'Weak and dizzy on dialysis day',
    stem: 'A 67-year-old woman with end-stage kidney disease missed dialysis and feels weak. HR 58.',
    spec: { rhythm: 'nsr', options: { rate: 58 }, morph: { tPeaked: true, pAmp: 0.35, prMs: 240, qrsMs: 130 } },
    steps: [
      rateStep('58', ['About 58/min', 'About 78/min', 'About 100/min', 'About 40/min'], 0, 'RR ≈ 5.2 large squares → about 58/min.'),
      { key: 'rhythm', label: 'Rhythm', question: 'Rhythm?', options: ['Sinus rhythm with small P waves', 'Atrial fibrillation', 'Complete heart block', 'Atrial flutter'], answer: 0, explain: 'Small but present P waves before each QRS.' },
      { key: 'pr', label: 'PR / QRS', question: 'PR and QRS?', options: ['Normal', 'PR long (~240 ms) and QRS broad (~130 ms)', 'Short PR', 'PR normal, QRS narrow'], answer: 1, explain: 'Prolonged PR and broadened QRS: conduction is slowing.' },
      { key: 't', label: 'T waves', question: 'T waves?', options: ['Normal', 'Tall, narrow, peaked', 'Inverted laterally', 'Biphasic in V2–V3'], answer: 1, explain: 'Tall, narrow, symmetrical peaked T waves.' },
    ],
    synthesis: 'Sinus rhythm with features of significant hyperkalaemia: peaked T waves, flattened P waves, long PR and broad QRS.',
    next: 'IV calcium now to stabilise the myocardium, then insulin–glucose (± salbutamol), continuous monitoring, urgent potassium level and dialysis.',
  },
  {
    id: 'case-palp', title: 'Palpitations for two days',
    stem: 'A 72-year-old man with hypertension has had palpitations and breathlessness for two days. BP 132/80.',
    spec: { rhythm: 'af', options: { rate: 118 } },
    steps: [
      rateStep('118', ['About 60/min', 'About 118/min (count × 6)', 'About 180/min', 'Cannot be calculated'], 1, 'Irregular: count the QRS complexes in 10 s and multiply by 6.'),
      { key: 'rhythm', label: 'Rhythm', question: 'Rhythm?', options: ['Sinus tachycardia', 'Atrial fibrillation', 'Atrial flutter 2:1', 'Multifocal atrial tachycardia'], answer: 1, explain: 'Irregularly irregular with no P waves; f waves in V1.' },
      { key: 'qrs', label: 'QRS', question: 'QRS width?', options: ['Narrow', 'Broad'], answer: 0, explain: 'QRS <120 ms.' },
      { key: 'st', label: 'ST / T', question: 'ST segments?', options: ['Normal', 'Inferior STE', 'Diffuse depression'], answer: 0, explain: 'No acute ST changes.' },
    ],
    synthesis: 'Atrial fibrillation with a fast ventricular response (~118/min), narrow QRS, no acute ischaemia.',
    next: 'Stable: rate control (e.g. beta-blocker), assess stroke risk with CHA₂DS₂-VA (age ≥65 + hypertension = 2 or more → anticoagulate with a DOAC unless contraindicated). AF >24 h: no early cardioversion without 3 weeks of anticoagulation or a TOE (ESC 2024; AHA uses 48 h). Look for triggers (thyroid, infection, alcohol).',
  },
  {
    id: 'case-syncope', title: 'Collapse in the supermarket',
    stem: 'An 80-year-old woman collapsed without warning. Now drowsy, HR 36, BP 82/50.',
    spec: { rhythm: 'chb' },
    steps: [
      rateStep('36', ['About 36/min', 'About 72/min', 'About 82/min (P waves)', 'About 50/min'], 0, 'Ventricular rate ~36/min; the atrial rate (~82) is different.'),
      { key: 'rhythm', label: 'Rhythm', question: 'Relationship of P waves to QRS?', options: ['A P before every QRS', 'P waves independent of QRS, atrial rate faster', 'No P waves', 'PR lengthens then drops'], answer: 1, explain: 'AV dissociation with a faster atrial rate.' },
      { key: 'qrs', label: 'QRS', question: 'QRS width?', options: ['Narrow (junctional escape)', 'Broad (ventricular escape)'], answer: 1, explain: 'Broad escape rhythm: ventricular origin, unreliable.' },
    ],
    synthesis: 'Complete heart block with a broad ventricular escape rhythm at ~36/min and adverse features (syncope, shock).',
    next: 'Bradycardia algorithm: atropine 500 micrograms IV (may not work), then transcutaneous pacing or isoprenaline/adrenaline infusion; urgent transvenous then permanent pacing. Check K⁺ and drugs.',
  },
];

/**
 * Competency tags: what each level must know (core), should know, or may explore.
 * Informed by Viljoen 2020 (Delphi, 23 must-know items for graduates), Patocka 2015 (Canadian
 * emergency medicine) and the ACC/AHA competency list. Draft for clinical review.
 */
export type Need = 'must' | 'should' | 'extra';
export const COMPETENCY: Record<string, Record<'foundation' | 'clinical' | 'postgrad' | 'expert', Need>> = {
  conduction:   { foundation: 'must', clinical: 'must', postgrad: 'must', expert: 'must' },
  'paper-leads':{ foundation: 'must', clinical: 'must', postgrad: 'must', expert: 'must' },
  rate:         { foundation: 'must', clinical: 'must', postgrad: 'must', expert: 'must' },
  rhythm:       { foundation: 'must', clinical: 'must', postgrad: 'must', expert: 'must' },
  axis:         { foundation: 'should', clinical: 'must', postgrad: 'must', expert: 'must' },
  intervals:    { foundation: 'must', clinical: 'must', postgrad: 'must', expert: 'must' },
  sinus:        { foundation: 'must', clinical: 'must', postgrad: 'must', expert: 'must' },
  af:           { foundation: 'must', clinical: 'must', postgrad: 'must', expert: 'must' },
  flutter:      { foundation: 'should', clinical: 'must', postgrad: 'must', expert: 'must' },
  svt:          { foundation: 'should', clinical: 'must', postgrad: 'must', expert: 'must' },
  ectopics:     { foundation: 'should', clinical: 'must', postgrad: 'must', expert: 'must' },
  vt:           { foundation: 'must', clinical: 'must', postgrad: 'must', expert: 'must' },
  arrest:       { foundation: 'must', clinical: 'must', postgrad: 'must', expert: 'must' },
  'av-block':   { foundation: 'should', clinical: 'must', postgrad: 'must', expert: 'must' },
  chb:          { foundation: 'must', clinical: 'must', postgrad: 'must', expert: 'must' },
  bbb:          { foundation: 'should', clinical: 'must', postgrad: 'must', expert: 'must' },
  stemi:        { foundation: 'must', clinical: 'must', postgrad: 'must', expert: 'must' },
  omi:          { foundation: 'extra', clinical: 'should', postgrad: 'must', expert: 'must' },
  hyperk:       { foundation: 'should', clinical: 'must', postgrad: 'must', expert: 'must' },
};
export const NEED_LABEL: Record<Need, string> = { must: 'Must know', should: 'Should know', extra: 'Stretch' };

// ---------------------------------------------------------------------------
// Clinical sign-off gate. Only content whose current text matches what the
// clinical reviewer approved reaches students. Drafts are visible in dev builds
// and in reviewer builds (VITE_REVIEWER_MODE=1), never in a normal production build.
// ---------------------------------------------------------------------------
const practiceFor = (id: string) => ALL_PRACTICE.filter(p => p.topic === id);
export const topicReview = (id: string) => {
  const t = ALL_TOPICS.find(x => x.id === id);
  return t ? reviewOf(id, unitPayload(t, practiceFor(id))) : undefined;
};
export const casesReview = () => reviewOf('cases', ALL_CASES);
export type Unit = 'challenge' | 'placement' | 'real';
export const unitReview = (id: Unit) => reviewOf(id, null);

const visible = (id: string) => SHOW_DRAFTS || topicReview(id)?.status === 'approved';

export const TOPICS: Topic[] = ALL_TOPICS.filter(t => visible(t.id));
export const topicById = (id: string) => TOPICS.find(t => t.id === id);
export const MODULES: Module[] = ALL_MODULES.map(m => ({
  ...m,
  topics: m.topics.filter(visible),
  soon: [...m.topics.filter(id => !visible(id)).map(id => ALL_TOPICS.find(t => t.id === id)!.title), ...m.soon],
}));
export const PRACTICE: PracticeItem[] = ALL_PRACTICE.filter(p => visible(p.topic));
export const CASES: ReadCase[] = SHOW_DRAFTS || casesReview().status === 'approved' ? ALL_CASES : [];
export const unitVisible = (id: Unit) => SHOW_DRAFTS || unitReview(id).status === 'approved';
