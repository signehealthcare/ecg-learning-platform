// Real 12-lead practice cases from the Chapman University / Shaoxing People's Hospital
// 12-lead ECG database (Zheng et al., PhysioNet "ecg-arrhythmia" 1.0.0, CC BY 4.0).
// Case selection, quality filtering and signal processing: see scripts/chapman/README.md.
// All teaching text below is original WaveMentor content. Every case is a draft until
// Signe approves it individually (npm run signoff -- cases / import).
import RAW from './chapman.json';
import { reviewOf, SHOW_DRAFTS, type Review } from './review';

export type Dx =
  | 'NSR' | 'SB' | 'STach' | 'SA' | 'AF' | 'AFL' | 'SVT' | 'ATach' | 'JUNC' | 'PACED'
  | 'IAVB' | 'AVB2' | 'CHB' | 'RBBB' | 'LBBB' | 'LAFB' | 'WPW' | 'LVH' | 'PVC' | 'PAC';
export type Group = 'rhythm' | 'av' | 'conduction' | 'ectopy';

export interface ChapmanMeta {
  id: string; dx: Dx; age: number | null; sex: string | null;
  labels: string[];   // dataset labels (PhysioNet Challenge 2021 abbreviations)
  hr: number;         // median ventricular rate, WaveMentor beat detector
  rrCv: number;       // RR-interval coefficient of variation
  qrsEst: number;     // rough QRS width estimate, ms (used only for filtering)
  axisEst: number;    // rough frontal QRS axis, degrees (used only for filtering)
  sig: string;        // first 16 hex of SHA-256 of the signal file
}

export interface Teaching {
  name: string;
  group: Group;
  topic: string | null;     // lesson to link
  confusables: Dx[];        // distractors for the diagnosis question
  look: string[];           // what to look for
  pitfall: string;
  next: string;             // management pointer
  guideline: string;
}

export const GROUP_LABEL: Record<Group, string> = {
  rhythm: 'Rhythms', av: 'AV block', conduction: 'Conduction and voltage', ectopy: 'Ectopic beats',
};

export const TEACH: Record<Dx, Teaching> = {
  NSR: {
    name: 'Normal sinus rhythm', group: 'rhythm', topic: 'sinus', confusables: ['SB', 'STach', 'SA', 'IAVB'],
    look: ['A P wave before every QRS and a QRS after every P wave.', 'P waves upright in I and II (inverted in aVR), so the impulse starts high in the right atrium.', 'Rate 60–100/min with near-constant RR intervals.'],
    pitfall: 'Check the PR interval and QRS width before calling it normal: "sinus rhythm" describes only where the beat starts.',
    next: 'No treatment. Keep this tracing in mind as your personal reference for real-world noise and variation.',
    guideline: 'Reference tracing',
  },
  SB: {
    name: 'Sinus bradycardia', group: 'rhythm', topic: 'sinus', confusables: ['NSR', 'JUNC', 'IAVB', 'CHB'],
    look: ['Normal sinus P waves, each followed by a QRS.', 'Rate below 60/min, with regular or gently varying RR intervals.', 'Constant PR interval: the slowing is at the sinus node, not the AV node.'],
    pitfall: 'Make sure every P wave conducts. Blocked P waves hidden in T waves turn "sinus bradycardia" into second-degree block.',
    next: 'Often normal in fit people and during sleep. Treat only if the patient is symptomatic or compromised: atropine first, then pacing or an infusion (adrenaline or isoprenaline) as a bridge. Look for drugs (beta-blockers, calcium-channel blockers, digoxin), hypothyroidism, hypothermia and ischaemia.',
    guideline: 'ERC bradycardia algorithm; ESC 2021 pacing guidelines',
  },
  STach: {
    name: 'Sinus tachycardia', group: 'rhythm', topic: 'sinus', confusables: ['NSR', 'SVT', 'AFL', 'ATach'],
    look: ['Upright P waves in I and II before every QRS; at fast rates the P wave may sit on the preceding T wave.', 'Rate above 100/min, rarely above (220 − age)/min.', 'In real life the rate drifts gradually; it does not switch on and off abruptly.'],
    pitfall: 'A regular narrow tachycardia at exactly 150/min should make you look hard for flutter waves before calling it sinus.',
    next: 'Find and treat the cause: pain, fever, sepsis, hypovolaemia, anaemia, hypoxia, pulmonary embolism, thyrotoxicosis, drugs or withdrawal. Do not try to slow a compensatory sinus tachycardia with drugs.',
    guideline: 'ESC 2019 SVT guidelines (inappropriate sinus tachycardia is a separate diagnosis)',
  },
  SA: {
    name: 'Sinus arrhythmia', group: 'rhythm', topic: 'sinus', confusables: ['NSR', 'AF', 'PAC', 'AVB2'],
    look: ['Identical sinus P waves before every QRS.', 'RR intervals lengthen and shorten gradually, often with breathing (faster on inspiration).', 'No early beats with a different P wave, and no dropped beats.'],
    pitfall: 'Do not call it atrial fibrillation: the P waves are present and identical, and the irregularity is gradual and cyclical rather than chaotic.',
    next: 'Respiratory sinus arrhythmia is normal, especially in the young. No treatment. Marked non-respiratory sinus arrhythmia in older people may reflect sinus node disease.',
    guideline: 'Normal variant',
  },
  AF: {
    name: 'Atrial fibrillation', group: 'rhythm', topic: 'af', confusables: ['AFL', 'PAC', 'SA', 'ATach'],
    look: ['Irregularly irregular RR intervals: no two in a row are predictably related.', 'No consistent P waves. The baseline is flat or shows fine, chaotic fibrillatory waves, often best seen in V1.', 'The QRS is usually narrow unless there is bundle branch block or aberrant conduction.'],
    pitfall: 'Coarse fibrillatory waves in V1 can look like flutter waves. Flutter waves are identical and regular; fibrillatory waves vary in shape and timing.',
    next: 'Check stability first; cardiovert if unstable. If stable: control the rate (beta-blocker, diltiazem or verapamil, or digoxin), assess stroke risk with CHA₂DS₂-VA and anticoagulate when indicated, and treat triggers. Decide on rhythm control with the patient.',
    guideline: 'ESC 2024 AF guidelines (AF-CARE)',
  },
  AFL: {
    name: 'Atrial flutter', group: 'rhythm', topic: 'flutter', confusables: ['AF', 'ATach', 'SVT', 'STach'],
    look: ['Regular, identical flutter waves at about 250–350/min with no flat baseline between them, often a sawtooth in II, III and aVF.', 'A fixed ratio (2:1 gives a ventricular rate near 150/min, 4:1 near 75/min) or variable conduction, which makes the rhythm irregular.', 'In V1, flutter waves can look like discrete upright P waves.'],
    pitfall: 'With 2:1 conduction every second flutter wave hides in the QRS or T wave. Any regular narrow tachycardia near 150/min is flutter until proven otherwise.',
    next: 'Manage like AF for stroke prevention and rate control; rate control is often harder. Cardioversion restores sinus rhythm reliably. Catheter ablation of the cavotricuspid isthmus is first-line for recurrent typical flutter.',
    guideline: 'ESC 2019 SVT guidelines; ESC 2024 AF guidelines for anticoagulation',
  },
  SVT: {
    name: 'Supraventricular tachycardia', group: 'rhythm', topic: 'svt', confusables: ['STach', 'AFL', 'ATach', 'AF'],
    look: ['Regular narrow-complex tachycardia, usually 150–250/min.', 'P waves absent or retrograde: hidden in the QRS (pseudo-r′ in V1, pseudo-S in II) or just after it in the ST segment.', 'Rate-related ST depression is common and does not by itself mean ischaemia.'],
    pitfall: 'Before calling it re-entrant SVT, look for flutter waves and for upright sinus P waves. The dataset label "SVT" does not say which mechanism; the 10-second tracing often cannot either.',
    next: 'If unstable: synchronised DC cardioversion. If stable: vagal manoeuvres (modified Valsalva), then adenosine, then a calcium-channel blocker or beta-blocker; cardioversion if these fail. Refer for catheter ablation after recurrent episodes.',
    guideline: 'ESC 2019 SVT guidelines; ERC tachycardia algorithm',
  },
  ATach: {
    name: 'Atrial tachycardia', group: 'rhythm', topic: 'svt', confusables: ['STach', 'SVT', 'AFL', 'NSR'],
    look: ['Regular rhythm above 100/min with a P wave before each QRS.', 'P-wave shape or axis differs from sinus (for example, inverted in II, III and aVF), because the focus is outside the sinus node.', 'An isoelectric baseline between P waves, unlike flutter.'],
    pitfall: 'Atrial tachycardia with AV block in someone taking digoxin suggests digoxin toxicity.',
    next: 'Treat the cause (digoxin toxicity, hypokalaemia, lung disease). Adenosine terminates some focal atrial tachycardias; otherwise slow the rate with a beta-blocker or calcium-channel blocker. Ablation for recurrent or incessant cases.',
    guideline: 'ESC 2019 SVT guidelines',
  },
  JUNC: {
    name: 'Junctional rhythm', group: 'rhythm', topic: 'rhythm', confusables: ['SB', 'NSR', 'CHB', 'IAVB'],
    look: ['Regular narrow QRS complexes, usually 40–60/min (accelerated junctional rhythm 60–100/min).', 'No normal P wave before the QRS: P waves are absent, buried in the QRS, or inverted in II, III and aVF just before or after it.', 'The QRS looks the same as the patient\'s normally conducted beats.'],
    pitfall: 'A short PR with an inverted P wave in the inferior leads is still junctional (or low atrial), not sinus.',
    next: 'Look for the reason the sinus node has failed or the junction has sped up: drugs (beta-blockers, calcium-channel blockers, digoxin), sinus node dysfunction, inferior MI, hyperkalaemia, post-cardiac surgery. Treat as bradycardia if the patient is compromised.',
    guideline: 'ERC bradycardia algorithm; ESC 2021 pacing guidelines',
  },
  PACED: {
    name: 'Ventricular paced rhythm', group: 'rhythm', topic: null, confusables: ['LBBB', 'RBBB', 'CHB', 'JUNC'],
    look: ['A narrow pacing spike immediately before each broad QRS (spikes from bipolar leads can be tiny).', 'Right ventricular pacing gives an LBBB-like QRS, usually with left axis deviation.', 'ST segments and T waves point opposite to the QRS (appropriate discordance).'],
    pitfall: 'Pacing spikes can be smaller than the noise or partly filtered on digital recordings: a broad, very regular LBBB-like rhythm at exactly the device rate should make you look for them.',
    next: 'Check capture (a QRS after every spike) and sensing. In suspected acute coronary syndrome, the modified Sgarbossa criteria can be applied to paced rhythm, but with low sensitivity, so be guided by the clinical picture.',
    guideline: 'ESC 2021 pacing guidelines; ESC 2023 ACS guidelines',
  },
  IAVB: {
    name: 'First-degree AV block', group: 'av', topic: 'av-block', confusables: ['NSR', 'SB', 'AVB2', 'WPW'],
    look: ['Every P wave conducts to a QRS.', 'PR interval longer than 200 ms (one large square) and constant from beat to beat.', 'Measure in the lead with the clearest P-wave onset, usually II.'],
    pitfall: 'A long PR can push the P wave into the preceding T wave at faster rates; look for a notch or hump on the T wave.',
    next: 'Isolated first-degree AV block needs no treatment. Review AV-nodal blocking drugs and electrolytes. A very long PR with symptoms, or a new long PR in inferior MI, endocarditis or Lyme disease, needs closer follow-up.',
    guideline: 'ESC 2021 pacing guidelines',
  },
  AVB2: {
    name: 'Second-degree AV block', group: 'av', topic: 'av-block', confusables: ['IAVB', 'CHB', 'PAC', 'SA'],
    look: ['Some P waves are not followed by a QRS.', 'Mobitz I (Wenckebach): PR lengthens until a beat drops; the PR after the pause is the shortest.', 'Mobitz II: constant PR in conducted beats, with sudden dropped beats. In 2:1 block you cannot tell which type from one strip.'],
    pitfall: 'A non-conducted early P wave (blocked atrial ectopic) also causes a pause. Check whether the P–P interval is regular: in AV block it is.',
    next: 'Mobitz I is often benign (athletes, sleep, inferior MI). Mobitz II and 2:1 block with a broad QRS suggest disease below the AV node and a risk of complete block: monitor, and most need a permanent pacemaker. Atropine or pacing if compromised.',
    guideline: 'ESC 2021 pacing guidelines; ERC bradycardia algorithm',
  },
  CHB: {
    name: 'Complete (third-degree) AV block', group: 'av', topic: 'chb', confusables: ['AVB2', 'JUNC', 'SB', 'PACED'],
    look: ['P waves march through at their own regular rate.', 'QRS complexes are regular and slower, with no fixed relationship to the P waves: the PR interval changes on every beat.', 'A narrow escape suggests a junctional pacemaker (40–60/min); a broad one, a ventricular escape (20–40/min) and a more dangerous block.'],
    pitfall: 'AV dissociation is not always complete heart block. If the atrial rate is slower than the ventricular rate, the atria are not blocked, they are simply outpaced.',
    next: 'Assess for compromise. Atropine, then transcutaneous pacing or an adrenaline or isoprenaline infusion as a bridge. Most patients need a permanent pacemaker. Look for reversible causes: drugs, hyperkalaemia, inferior MI, Lyme disease.',
    guideline: 'ERC bradycardia algorithm; ESC 2021 pacing guidelines',
  },
  RBBB: {
    name: 'Right bundle branch block', group: 'conduction', topic: 'bbb', confusables: ['LBBB', 'LAFB', 'WPW', 'NSR'],
    look: ['QRS 120 ms or wider.', 'rsR′ (M shape) in V1–V2, often with T-wave inversion there.', 'Wide, slurred S wave in I, aVL and V5–V6 from late right ventricular activation.'],
    pitfall: 'Look at the axis too. RBBB with left axis deviation is bifascicular block (with left anterior fascicular block); add a long PR and it is sometimes called trifascicular.',
    next: 'Isolated RBBB is common and often benign. A new RBBB with breathlessness or chest pain should make you think of pulmonary embolism or ischaemia. In suspected ACS with RBBB and ongoing symptoms, ESC advises a primary PCI strategy.',
    guideline: 'ESC 2023 ACS guidelines; ESC 2021 pacing guidelines',
  },
  LBBB: {
    name: 'Left bundle branch block', group: 'conduction', topic: 'bbb', confusables: ['RBBB', 'PACED', 'LVH', 'WPW'],
    look: ['QRS 120 ms or wider.', 'Broad, notched or slurred R waves in I, aVL, V5 and V6, without septal q waves.', 'Deep, broad S (QS or rS) in V1; ST segments and T waves opposite to the main QRS deflection.'],
    pitfall: 'Discordant ST changes are expected in LBBB. Concordant ST elevation, concordant ST depression in V1–V3, or excessively discordant ST elevation (modified Sgarbossa) suggest acute occlusion.',
    next: 'LBBB usually means structural heart disease: arrange an echocardiogram. In suspected ACS, LBBB with ongoing symptoms is managed with a primary PCI strategy (ESC 2023). In heart failure with LBBB and low ejection fraction, consider cardiac resynchronisation.',
    guideline: 'ESC 2023 ACS guidelines; ESC 2021 pacing and CRT guidelines',
  },
  LAFB: {
    name: 'Left anterior fascicular block', group: 'conduction', topic: 'axis', confusables: ['NSR', 'RBBB', 'LBBB', 'LVH'],
    look: ['Left axis deviation (−45° or more negative).', 'qR in I and aVL; rS in II, III and aVF.', 'QRS normal or only slightly widened (under 120 ms).'],
    pitfall: 'Other causes of left axis deviation (inferior MI, WPW, paced rhythm, hyperkalaemia) must be excluded before calling it fascicular block.',
    next: 'No treatment by itself. Look for a partner block: LAFB with RBBB is bifascicular block. Consider underlying hypertension, ischaemic heart disease or conduction-system disease.',
    guideline: 'ESC 2021 pacing guidelines',
  },
  WPW: {
    name: 'Ventricular pre-excitation (WPW pattern)', group: 'conduction', topic: null, confusables: ['LBBB', 'IAVB', 'RBBB', 'NSR'],
    look: ['Short PR interval (under 120 ms).', 'Slurred upstroke to the QRS (delta wave), as the ventricle is activated early through an accessory pathway.', 'Broad QRS with secondary ST–T changes; the delta-wave direction can mimic Q waves of infarction.'],
    pitfall: 'Pre-excitation can be subtle or intermittent. Check every lead for a short PR and slurred onset.',
    next: 'Refer for risk stratification (electrophysiology study, ablation). In pre-excited AF, avoid AV-nodal blockers (adenosine, verapamil, diltiazem, digoxin, beta-blockers): cardiovert if unstable; if stable, ibutilide or procainamide, or cardioversion.',
    guideline: 'ESC 2019 SVT guidelines',
  },
  LVH: {
    name: 'Left ventricular hypertrophy (voltage)', group: 'conduction', topic: null, confusables: ['NSR', 'LBBB', 'RBBB', 'LAFB'],
    look: ['Increased QRS voltage, for example Sokolow-Lyon: S in V1 plus R in V5 or V6 of 35 mm or more; or Cornell: R in aVL plus S in V3 over 28 mm (men) or 20 mm (women).', 'Lateral ST depression and asymmetric T-wave inversion (strain pattern) in more advanced cases.', 'Often left atrial enlargement and a slightly wide QRS.'],
    pitfall: 'Voltage criteria are insensitive and less specific in young, thin patients. The ECG suggests LVH; echocardiography confirms it.',
    next: 'Arrange echocardiography. Look for and treat hypertension, aortic stenosis and hypertrophic cardiomyopathy.',
    guideline: 'ESC 2024 hypertension guidelines (ECG for LVH screening)',
  },
  PVC: {
    name: 'Sinus rhythm with ventricular ectopic beats', group: 'ectopy', topic: 'ectopics', confusables: ['PAC', 'AF', 'SA', 'RBBB'],
    look: ['Early, broad (usually 120 ms or more), bizarre QRS complexes without a preceding P wave.', 'ST segment and T wave opposite to the ectopic QRS.', 'Usually a full compensatory pause: the sinus rhythm resets on time after the ectopic.'],
    pitfall: 'Broad early beats can also be atrial ectopics conducted with aberration; look for an early P wave on the preceding T wave.',
    next: 'Usually benign in a normal heart. Check potassium and magnesium, ask about stimulants, and arrange a Holter and echocardiogram if frequent (more than about 10% of beats), symptomatic, or with structural heart disease.',
    guideline: 'ESC 2022 ventricular arrhythmia guidelines',
  },
  PAC: {
    name: 'Sinus rhythm with atrial ectopic beats', group: 'ectopy', topic: 'ectopics', confusables: ['PVC', 'SA', 'AF', 'AVB2'],
    look: ['An early beat with a P wave that looks different from the sinus P wave (sometimes hidden in the preceding T wave).', 'The QRS is usually narrow and identical to the sinus beats.', 'Usually a less than compensatory pause, because the ectopic resets the sinus node.'],
    pitfall: 'A very early atrial ectopic may not conduct (blocked atrial ectopic) and look like a dropped beat or sinus pause. Look for the early P wave deforming the T wave.',
    next: 'Usually benign. Reduce triggers (caffeine, alcohol, sleep deprivation). Frequent atrial ectopics predict later atrial fibrillation, so watch for it in older patients.',
    guideline: 'ESC 2019 SVT guidelines',
  },
};

/** Plain-language names for the dataset's other labels shown with a case. */
export const LABEL_NAME: Record<string, string> = {
  NSR: 'sinus rhythm', SB: 'sinus bradycardia', STach: 'sinus tachycardia', SA: 'sinus arrhythmia', AF: 'atrial fibrillation', AFL: 'atrial flutter',
  SVT: 'supraventricular tachycardia', AVNRT: 'AV nodal re-entrant tachycardia', AVRT: 'AV re-entrant tachycardia', PSVT: 'paroxysmal SVT', ATach: 'atrial tachycardia',
  AVJR: 'junctional rhythm', AJR: 'accelerated junctional rhythm', JE: 'junctional escape', PR: 'pacing rhythm',
  IAVB: 'first-degree AV block', LPR: 'prolonged PR interval', IIAVB: 'second-degree AV block', MoI: 'Mobitz I', IIAVBII: 'Mobitz II', CHB: 'complete heart block', AVB: 'AV block', AVD: 'AV dissociation',
  RBBB: 'right bundle branch block', CRBBB: 'complete right bundle branch block', LBBB: 'left bundle branch block', CLBBB: 'complete left bundle branch block', BBB: 'bundle branch block',
  LAnFB: 'left anterior fascicular block', WPW: 'WPW pattern', VPEx: 'ventricular pre-excitation', SPRI: 'short PR interval', LVH: 'left ventricular hypertrophy',
  PVC: 'ventricular ectopics', VPB: 'ventricular premature beats', VEB: 'ventricular ectopics', PAC: 'atrial ectopics', SVPB: 'supraventricular ectopics',
  TAb: 'T-wave abnormality', TInv: 'T-wave inversion', STC: 'ST change', STD: 'ST depression', STE: 'ST elevation', STIAb: 'ST abnormality', NSSTTA: 'non-specific ST–T change',
  LAD: 'left axis deviation', RAD: 'right axis deviation', LQRSV: 'low QRS voltage', QAb: 'abnormal Q waves', CCR: 'counterclockwise rotation', CR: 'clockwise rotation',
  'CVCL/CCVCL': 'vectorcardiographic loop rotation', ERe: 'early repolarisation', UAb: 'U-wave abnormality', LQT: 'long QT interval', PRWP: 'poor R-wave progression',
  RAb: 'R-wave abnormality', PWC: 'P-wave change', TPW: 'tall P waves', PPW: 'prolonged P wave', RAHV: 'right atrial high voltage', LAE: 'left atrial enlargement',
  LAH: 'left atrial hypertrophy', RAH: 'right atrial hypertrophy', LVHV: 'left ventricular high voltage', ICA: 'indeterminate axis', HTV: 'high T-wave voltage', FQRS: 'fragmented QRS',
};

export const RATE_BANDS = ['Under 60/min', '60–100/min', '101–150/min', 'Over 150/min'];
/** Rate question only when the measured rate is clearly inside one band (5/min margin). */
export function rateBand(hr: number): number | null {
  const edges = [60, 100, 150];
  if (edges.some(e => Math.abs(hr - e) < 5)) return null;
  return hr < 60 ? 0 : hr <= 100 ? 1 : hr <= 150 ? 2 : 3;
}

export interface ChapmanQuestion { id: string; q: string; options: string[]; answer: number }
export interface ChapmanCase extends ChapmanMeta { teach: Teaching; questions: ChapmanQuestion[]; review: Review }

/** Stable per-case option order (seeded by id) so the fingerprint is deterministic. */
function seeded(id: string) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
}

export function questionsFor(m: ChapmanMeta): ChapmanQuestion[] {
  const t = TEACH[m.dx];
  const rnd = seeded(m.id);
  const opts = [m.dx, ...t.confusables.slice(0, 3)];
  for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
  const qs: ChapmanQuestion[] = [];
  const band = rateBand(m.hr);
  if (band !== null) qs.push({ id: `cs:${m.id}:rate`, q: 'Step 1. What is the ventricular rate?', options: RATE_BANDS, answer: band });
  qs.push({ id: `cs:${m.id}:dx`, q: `${band !== null ? 'Step 2. ' : ''}What is the main diagnosis?`, options: opts.map(d => TEACH[d].name), answer: opts.indexOf(m.dx) });
  return qs;
}

/** Everything the clinical reviewer signs off for one case. Any change re-opens review. */
export const casePayload = (m: ChapmanMeta) => ({ case: m, teaching: TEACH[m.dx], questions: questionsFor(m) });
export const caseReviewId = (id: string) => `cs:${id}`;

export const ALL_CHAPMAN: ChapmanCase[] = (RAW as ChapmanMeta[]).map(m => ({
  ...m, teach: TEACH[m.dx], questions: questionsFor(m), review: reviewOf(caseReviewId(m.id), casePayload(m)),
}));

/** Students only ever see cases Signe has approved in their current form. */
export const CHAPMAN: ChapmanCase[] = ALL_CHAPMAN.filter(c => SHOW_DRAFTS || c.review.status === 'approved');

export function describeCase(c: ChapmanMeta): string {
  const reg = c.rrCv < 0.05 ? 'regular' : c.rrCv < 0.1 ? 'slightly irregular' : 'clearly irregular';
  return `WaveMentor's beat detector measured a ventricular rate of about ${c.hr}/min with ${reg} RR intervals (variation ${Math.round(c.rrCv * 100)}%).`;
}
