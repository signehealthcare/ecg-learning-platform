import type { Topic } from './types';
import { BRUGADA_1991, DREW_2010, KUSUMOTO_2018, VERECKEI_2008 } from './refs';

const LITFL = 'https://litfl.com';
const ESC_AF = { label: 'Van Gelder IC et al. 2024 ESC Guidelines for the management of atrial fibrillation. Eur Heart J 2024;45:3314–414', url: 'https://doi.org/10.1093/eurheartj/ehae176' };
const ESC_SVT = { label: 'Brugada J et al. 2019 ESC Guidelines for the management of patients with supraventricular tachycardia. Eur Heart J 2020;41:655–720', url: 'https://doi.org/10.1093/eurheartj/ehz467' };
const ESC_VA = { label: 'Zeppenfeld K et al. 2022 ESC Guidelines for ventricular arrhythmias and the prevention of sudden cardiac death. Eur Heart J 2022;43:3997–4126', url: 'https://doi.org/10.1093/eurheartj/ehac262' };
const ERC_ALS = { label: 'European Resuscitation Council Guidelines: Adult Advanced Life Support (current edition)', url: 'https://www.cprguidelines.eu/' };

export const rhythms: Topic[] = [
  {
    id: 'sinus',
    module: 'rhythms',
    title: 'Sinus rhythms',
    summary: 'Normal sinus rhythm, sinus bradycardia, sinus tachycardia, sinus arrhythmia and sinus pauses.',
    minutes: 7,
    heart: true,
    ecgs: [
      { label: 'Normal', spec: { rhythm: 'nsr' }, mode: 'strip', leads: ['II'], caption: 'Normal sinus rhythm, 72/min.' },
      { label: 'Brady', spec: { rhythm: 'sinusBrady' }, mode: 'strip', leads: ['II'], caption: 'Sinus bradycardia, 46/min.' },
      { label: 'Tachy', spec: { rhythm: 'sinusTachy' }, mode: 'strip', leads: ['II'], caption: 'Sinus tachycardia, 122/min. P waves still precede every QRS.' },
      { label: 'Arrhythmia', spec: { rhythm: 'sinusArrhythmia' }, mode: 'strip', leads: ['II'], caption: 'Sinus arrhythmia: the RR varies gradually with breathing.' },
      { label: 'Pause', spec: { rhythm: 'sinusPause' }, mode: 'strip', leads: ['II'], caption: 'Sinus pause: a P wave fails to appear.' },
    ],
    essentials: [
      'Sinus rhythm = the SA node is in charge: P upright in II, one P before every QRS, constant PR.',
      '**Sinus bradycardia** <60/min is expected in sleep and in trained athletes. Other causes: rate-slowing drugs (beta-blockers, rate-limiting calcium-channel blockers, digoxin), low thyroid function, low body temperature, raised intracranial pressure and inferior infarction.',
      '**Sinus tachycardia** >100/min means the SA node is responding to something: pain, fever, fear, blood or fluid loss, sepsis, anaemia, PE, thyrotoxicosis or stimulant drugs. Treat the trigger, not the rate.',
      '**Sinus arrhythmia**: rate rises on inspiration and falls on expiration. Normal, especially in young people.',
    ],
    criteria: [
      'Sinus tachycardia rarely exceeds **220 − age** per minute. A regular narrow tachycardia at 150/min with no change in rate over time is more likely flutter or SVT.',
      'A **sinus pause** is a gap with no P wave whose length bears no relation to the usual PP interval. In **sinoatrial exit block** the gap is an exact multiple (twice or three times) of the PP, because the node kept firing but the impulse failed to leave it.',
      'Sinus node dysfunction (sick sinus syndrome) includes symptomatic sinus bradycardia, pauses, exit block and the tachy-brady syndrome (AF alternating with bradycardia).',
    ],
    management: {
      points: [
        'Sinus tachycardia: treat the cause. Do not try to slow it with drugs when it is compensating (for example in sepsis or bleeding).',
        'Symptomatic sinus bradycardia with adverse features (shock, syncope, myocardial ischaemia, heart failure): follow the bradycardia algorithm (atropine first, then pacing or chronotropes). See the AV block topic.',
        'Sinus node dysfunction with symptoms that correlate with bradycardia: permanent pacemaker (ESC 2021 pacing guideline). Remove drugs that slow the sinus node first.',
      ],
      source: 'ESC 2021 cardiac pacing guideline; ERC Adult ALS bradycardia algorithm',
    },
    advanced: [
      'Inappropriate sinus tachycardia and postural orthostatic tachycardia syndrome (POTS) are diagnoses of exclusion with a normal P-wave axis and morphology.',
      'Sinus node re-entry tachycardia looks like sinus tachycardia but starts and stops abruptly.',
    ],
    quiz: [
      { id: 'sin-1', q: 'A 22-year-old\'s heart rate rises during inspiration and falls during expiration, P waves are normal. Diagnosis?', options: ['Sinus arrhythmia', 'Atrial fibrillation', 'Sick sinus syndrome', 'Multifocal atrial tachycardia'], answer: 0, explain: 'Respiratory sinus arrhythmia is physiological.' },
      { id: 'sin-2', q: 'First step for a sinus tachycardia of 125/min in a febrile, hypotensive patient?', options: ['IV beta-blocker', 'Adenosine', 'Find and treat the cause (e.g. fluids, antibiotics)', 'Synchronised cardioversion'], answer: 2, explain: 'Sinus tachycardia is compensatory; slowing it can be harmful.' },
    ],
    sources: [{ label: 'Glikson M et al. 2021 ESC pacing guideline. Eur Heart J 2021;42:3427–520', url: 'https://doi.org/10.1093/eurheartj/ehab364' }, KUSUMOTO_2018, ERC_ALS],
    litfl: `${LITFL}/normal-sinus-rhythm-ecg-library/`,
  },
  {
    id: 'af',
    module: 'rhythms',
    title: 'Atrial fibrillation',
    summary: 'The commonest sustained arrhythmia: irregularly irregular, no P waves. Recognise it, protect from stroke, control symptoms.',
    minutes: 9,
    heart: true,
    ecgs: [
      { label: 'Rhythm strip', spec: { rhythm: 'af', options: { rate: 105 } }, mode: 'strip', leads: ['II', 'V1'], caption: 'AF with a ventricular rate of about 105/min. Fibrillatory waves are easiest to see in V1.' },
      { label: '12-lead', spec: { rhythm: 'af', options: { rate: 90 } }, mode: '12lead', caption: 'AF on a 12-lead ECG.' },
    ],
    essentials: [
      'The atria fire chaotically at 350–600/min, so there are **no P waves**, only an irregular, wavy baseline (f waves).',
      'The AV node lets impulses through at random → **irregularly irregular** RR intervals.',
      'QRS is usually **narrow**. If broad, think AF with bundle branch block or with pre-excitation (WPW, a dangerous combination).',
      'Main risks: **stroke** (clot in the left atrial appendage) and **heart failure** from fast rates.',
    ],
    criteria: [
      'Diagnosis requires an ECG documenting AF: a 12-lead, or a single-lead tracing of ≥30 s (ESC 2024).',
      'Ventricular rate: "fast AF" >100/min, "slow AF" <60/min (think AV nodal disease or drugs).',
      'Very fast (>250/min), irregular, broad and changing QRS complexes → pre-excited AF: **avoid AV-node blockers**.',
    ],
    mimics: ['Multifocal atrial tachycardia (≥3 P-wave shapes)', 'Atrial flutter with variable block (look for flutter waves)', 'Frequent atrial ectopics', 'Artefact (tremor) imitating f waves'],
    management: {
      points: [
        '**Unstable** (shock, syncope, ischaemia, acute heart failure): synchronised electrical cardioversion.',
        'The ESC 2024 **AF-CARE** framework: **C**omorbidities and risk factors, **A**void stroke and thromboembolism, **R**educe symptoms by rate and rhythm control, **E**valuation and dynamic reassessment.',
        '**Stroke prevention:** use CHA₂DS₂-VA (ESC 2024; sex removed). Oral anticoagulation recommended at score ≥2 and should be considered at 1. **DOACs are preferred** over warfarin, except with a mechanical valve or moderate–severe mitral stenosis.',
        '**Rate control:** beta-blocker, diltiazem/verapamil (only if LVEF >40%) or digoxin. Aim for a resting rate <110/min initially (lenient control), tighter if symptoms persist.',
        '**Rhythm control** (cardioversion, antiarrhythmic drugs, catheter ablation) to improve symptoms; consider early, especially in recent onset AF. Anticoagulate before and for at least 4 weeks after cardioversion unless AF has lasted <24 h and stroke risk is low.',
      ],
      source: 'ESC 2024 AF guideline. AHA note: the 2023 ACC/AHA/ACCP/HRS guideline still uses CHA₂DS₂-VASc (anticoagulate at ≥2 in men, ≥3 in women).',
    },
    advanced: [
      'AF begets AF: electrical and structural remodelling make it more persistent over time. Early rhythm control (EAST-AFNET 4) reduced cardiovascular outcomes in recently diagnosed AF.',
      'Pre-excited AF: give procainamide or ibutilide, or cardiovert. Adenosine, verapamil, diltiazem, digoxin and beta-blockers may accelerate conduction down the accessory pathway and cause VF.',
      'Bleeding risk is assessed by addressing modifiable factors (blood pressure, alcohol, NSAIDs, labile INR) rather than withholding anticoagulation on a score alone.',
    ],
    pearls: ['If the rhythm is irregular and you cannot find a consistent P wave in II or V1, call it AF until proven otherwise.'],
    quiz: [
      { id: 'af-1', q: 'Which ECG feature defines AF?', options: ['Sawtooth waves at 300/min', 'Irregularly irregular RR with no organised P waves', 'PR progressively lengthens', 'Regular narrow tachycardia at 180/min'], answer: 1, explain: 'No P waves and an irregularly irregular ventricular response.' },
      { id: 'af-2', q: 'Under ESC 2024, which score guides anticoagulation in AF?', options: ['HAS-BLED', 'CHA₂DS₂-VA', 'GRACE', 'Wells'], answer: 1, explain: 'ESC 2024 uses CHA₂DS₂-VA (female sex removed). HAS-BLED is for bleeding risk factors.' },
      { id: 'af-3', q: 'AF at 230/min with broad, varying QRS complexes. Which drug must you avoid?', options: ['Procainamide', 'Synchronised cardioversion', 'Verapamil', 'Ibutilide'], answer: 2, explain: 'This is likely pre-excited AF; AV-node blockers can cause VF.' },
    ],
    sources: [ESC_AF, { label: 'Joglar JA et al. 2023 ACC/AHA/ACCP/HRS Guideline for the diagnosis and management of atrial fibrillation. Circulation 2024;149:e1–e156', url: 'https://doi.org/10.1161/CIR.0000000000001193' }],
    litfl: `${LITFL}/atrial-fibrillation-ecg-library/`,
  },
  {
    id: 'flutter',
    module: 'rhythms',
    title: 'Atrial flutter',
    summary: 'A re-entry circuit in the right atrium: sawtooth waves at 300/min, usually with 2:1 block.',
    minutes: 6,
    heart: true,
    ecgs: [
      { label: '2:1', spec: { rhythm: 'flutter', options: { ratio: 2 } }, mode: 'strip', leads: ['II', 'V1'], caption: '2:1 flutter, ventricular rate 150/min. Every other flutter wave is buried in the QRS or T wave.' },
      { label: '4:1', spec: { rhythm: 'flutter', options: { ratio: 4 } }, mode: 'strip', leads: ['II', 'V1'], caption: '4:1 flutter, rate 75/min: the sawtooth is obvious.' },
      { label: '12-lead', spec: { rhythm: 'flutter', options: { ratio: 2 } }, mode: '12lead', caption: '2:1 flutter on a 12-lead ECG. Look at II, III and aVF.' },
    ],
    essentials: [
      'Typical flutter: an impulse circles the right atrium around the tricuspid valve about **300 times a minute**.',
      'ECG: **sawtooth flutter waves**, negative in II, III and aVF, often positive in V1, with no flat baseline between them.',
      'The AV node usually blocks every other wave → **2:1 flutter at about 150/min**. Higher ratios (3:1, 4:1) make the sawtooth easier to see.',
    ],
    criteria: ['Atrial rate 250–350/min (slower with antiarrhythmic drugs).', 'Regular narrow-complex tachycardia at ~150/min → think flutter first; vagal manoeuvres or adenosine can briefly increase the block and unmask the flutter waves.'],
    mimics: ['Sinus tachycardia (P waves visible with a flat baseline)', 'Atrial tachycardia (discrete P waves with an isoelectric baseline)', 'AVNRT', 'Tremor artefact'],
    management: {
      points: [
        'Unstable: synchronised cardioversion (flutter usually responds to low energies).',
        'Anticoagulate as for AF (same stroke-risk assessment).',
        'Rate control is harder than in AF; rhythm control is often preferred.',
        '**Catheter ablation of the cavotricuspid isthmus** is highly effective for typical flutter and is recommended for recurrent symptomatic episodes.',
      ],
      source: 'ESC 2019 SVT guideline; ESC 2024 AF guideline (anticoagulation)',
    },
    advanced: [
      'Class IC drugs such as flecainide slow the flutter circuit. The AV node may then manage to conduct every wave (1:1), giving a very fast, often broad tachycardia, so these drugs are combined with an AV-node-blocking drug (ESC 2019).',
      'Atypical flutter (after surgery or ablation) may have different wave morphology and needs electrophysiology mapping.',
    ],
    quiz: [
      { id: 'fl-1', q: 'Regular narrow tachycardia at exactly 150/min. What should you look for?', options: ['Delta waves', 'Flutter waves hidden in the QRS/T', 'U waves', 'Q waves'], answer: 1, explain: 'A rate of 150 is the classic 2:1 flutter rate.' },
      { id: 'fl-2', q: 'Definitive treatment for recurrent typical flutter?', options: ['Digoxin', 'Cavotricuspid isthmus ablation', 'Pacemaker', 'Long-term adenosine'], answer: 1, explain: 'Ablation of the isthmus breaks the circuit, with high success rates.' },
    ],
    sources: [ESC_SVT, ESC_AF],
    litfl: `${LITFL}/atrial-flutter-ecg-library/`,
  },
  {
    id: 'svt',
    module: 'rhythms',
    title: 'Supraventricular tachycardia (AVNRT and AVRT)',
    summary: 'Regular narrow-complex tachycardia from a re-entry circuit involving the AV node.',
    minutes: 8,
    heart: true,
    ecgs: [
      { label: 'AVNRT', spec: { rhythm: 'svt', options: { rate: 180 } }, mode: 'strip', leads: ['II', 'V1'], caption: 'AVNRT at 180/min. No P waves visible.' },
      { label: 'WPW in sinus', spec: { rhythm: 'nsr', morph: { delta: true } }, mode: '12lead', caption: 'Wolff–Parkinson–White pattern in sinus rhythm: short PR and delta waves. These patients can develop AVRT.' },
    ],
    essentials: [
      'Regular, narrow, fast (usually **150–250/min**), with sudden onset and offset. Often in young, healthy people.',
      '**AVNRT**: the circuit uses two pathways (slow and fast) in and around the AV node. Atria and ventricles activate almost together, so the retrograde P wave is buried in the QRS or just peeks out at its end, as a small extra r′ in V1.',
      '**AVRT**: re-entry using an accessory pathway (such as in WPW). Retrograde P waves usually sit in the ST segment.',
    ],
    criteria: ['QRS <120 ms (unless pre-existing bundle branch block or aberrancy).', 'RR perfectly regular.', 'No visible sinus P waves.'],
    mimics: ['Sinus tachycardia', '2:1 atrial flutter', 'Atrial tachycardia'],
    management: {
      points: [
        '**Unstable**: synchronised DC cardioversion.',
        '**Stable**: vagal manoeuvres first. The modified Valsalva (strain, then lie flat with legs raised) works best.',
        'Then **adenosine** as a rapid IV bolus with flush into a large vein: 6 mg, then 12 mg, then a further 18 mg if needed (ERC). Warn about transient chest discomfort and a feeling of doom. Record a rhythm strip throughout.',
        'If adenosine fails or is contraindicated: IV verapamil/diltiazem or a beta-blocker (avoid if pre-excited AF is possible or LV function poor).',
        'Long term: **catheter ablation** is first-line for recurrent symptomatic AVNRT and AVRT.',
      ],
      source: 'ESC 2019 SVT guideline; ERC Adult ALS tachycardia algorithm. AHA note: the AHA ACLS algorithm doses adenosine 6 mg then 12 mg.',
    },
    advanced: [
      'Adenosine is diagnostic as well as therapeutic: termination suggests an AV-node-dependent circuit; slowing that reveals flutter waves or atrial tachycardia shows the AV node is a bystander.',
      'Adenosine cautions (ESC 2019): it can provoke bronchospasm in severe asthma; dipyridamole and a transplanted heart greatly increase its effect, so a smaller dose is used; theophylline and caffeine blunt it; carbamazepine can deepen AV block.',
      'Antidromic AVRT (down the accessory pathway) gives a broad-complex tachycardia that is indistinguishable from VT; treat as VT.',
    ],
    quiz: [
      { id: 'svt-1', q: 'Stable regular narrow-complex tachycardia at 190/min. First step?', options: ['IV amiodarone', 'Vagal manoeuvre (modified Valsalva)', 'Synchronised cardioversion', 'IV digoxin'], answer: 1, explain: 'Vagal manoeuvres first in a stable patient, then adenosine.' },
      { id: 'svt-2', q: 'Correct adenosine first dose and technique?', options: ['6 mg slow IV over 2 min', '6 mg rapid IV bolus with flush', '0.5 mg IM', '12 mg oral'], answer: 1, explain: 'Adenosine has a half-life of seconds: give a rapid bolus followed by a saline flush.' },
    ],
    sources: [ESC_SVT, ERC_ALS, { label: 'Appelboam A et al. Postural modification to the standard Valsalva manoeuvre (REVERT). Lancet 2015;386:1747–53', url: 'https://doi.org/10.1016/S0140-6736(15)61485-4' }],
    litfl: `${LITFL}/supraventricular-tachycardia-svt-ecg-library/`,
  },
  {
    id: 'ectopics',
    module: 'rhythms',
    title: 'Ectopic beats (PACs and PVCs)',
    summary: 'Early beats from the atria or ventricles: how to tell them apart and when they matter.',
    minutes: 6,
    heart: true,
    ecgs: [
      { label: 'PAC', spec: { rhythm: 'pac' }, mode: 'strip', leads: ['II'], caption: 'Premature atrial complexes: early, differently shaped P waves.' },
      { label: 'PVC', spec: { rhythm: 'pvc' }, mode: 'strip', leads: ['II'], caption: 'Premature ventricular complexes: early, broad, no preceding P, compensatory pause.' },
      { label: 'Bigeminy', spec: { rhythm: 'bigeminy' }, mode: 'strip', leads: ['II'], caption: 'Ventricular bigeminy: every other beat is a PVC.' },
    ],
    essentials: [
      '**PAC**: early, abnormal P wave followed by a (usually) narrow QRS; the pause after it is less than compensatory.',
      '**PVC**: early, broad (≥120 ms), bizarre QRS with no preceding P and a T wave pointing the opposite way; usually a full compensatory pause.',
      'Both are very common and usually harmless in a normal heart.',
    ],
    criteria: ['Bigeminy = every second beat ectopic; trigeminy = every third.', 'Couplet = two in a row; three or more ventricular beats at >100/min = non-sustained VT.', 'R-on-T: a PVC landing on the preceding T wave can trigger VF, especially during ischaemia or long QT.'],
    management: {
      points: [
        'Reassure if the heart is structurally normal and symptoms are mild; reduce triggers (caffeine, alcohol, sleep deprivation, stimulants).',
        'Check electrolytes (K⁺, Mg²⁺) and look for structural heart disease (echo) if PVCs are frequent, multiform, or symptomatic.',
        'A high PVC burden (often quoted >10–20% of beats on Holter) can cause cardiomyopathy: beta-blockers/calcium-channel blockers or catheter ablation (ESC 2022).',
      ],
      source: 'ESC 2022 ventricular arrhythmias guideline',
    },
    advanced: [
      'The QRS shape of a PVC hints at where it starts. A left-bundle-like shape with an inferior axis usually means the right ventricular outflow tract, the commonest site in normal hearts; a right-bundle-like shape points to the left ventricle (ESC 2022).',
      'An early atrial beat can reach the ventricles while one bundle branch is still refractory, giving a broad, bundle-branch-shaped QRS (aberrant conduction). It is most likely when a long RR is followed by a short one, because a long cycle prolongs refractoriness. Look for the premature P hidden in the preceding T wave.',
    ],
    quiz: [
      { id: 'ect-1', q: 'Which feature favours a PVC over a PAC?', options: ['Early abnormal P wave', 'Broad QRS without a preceding P', 'Narrow QRS', 'Non-compensatory pause'], answer: 1, explain: 'PVCs arise in the ventricle: broad QRS, no P before it.' },
      { id: 'ect-2', q: 'Frequent PVCs (25% of beats) and new LV dysfunction. Consider…', options: ['Ignore', 'PVC-induced cardiomyopathy: suppress PVCs (drugs or ablation)', 'Pacemaker', 'Anticoagulation'], answer: 1, explain: 'A high PVC burden can cause reversible cardiomyopathy.' },
    ],
    sources: [ESC_VA],
    litfl: `${LITFL}/premature-ventricular-complex-pvc-ecg-library/`,
  },
  {
    id: 'vt',
    module: 'rhythms',
    title: 'Ventricular tachycardia',
    summary: 'Regular broad-complex tachycardia: treat as VT until proven otherwise.',
    minutes: 9,
    heart: true,
    ecgs: [
      { label: 'Strip', spec: { rhythm: 'vt' }, mode: 'strip', leads: ['II', 'V1'], caption: 'Monomorphic VT at 170/min. Look for dissociated P waves.' },
      { label: '12-lead', spec: { rhythm: 'vt' }, mode: '12lead', caption: 'VT on a 12-lead ECG: broad, uniform complexes and a superior axis.' },
      { label: 'AIVR', spec: { rhythm: 'aivr' }, mode: 'strip', leads: ['II'], caption: 'Accelerated idioventricular rhythm (rate 50–110): a benign reperfusion rhythm, not VT.' },
    ],
    essentials: [
      'Three or more ventricular beats at >100/min. **Sustained** = lasts >30 s or needs treatment because of haemodynamic compromise.',
      '**Broad QRS (≥120 ms)**, regular, uniform shape (monomorphic).',
      'Most VT occurs in diseased hearts (old infarct scar, cardiomyopathy). It can deteriorate to VF.',
      'Rule of thumb: a regular broad-complex tachycardia in a patient with heart disease is **VT** until proven otherwise.',
    ],
    criteria: [
      'Features that prove or strongly favour VT: **AV dissociation** (P waves at a different rate), **capture beats** (a narrow sinus beat) and **fusion beats** (a hybrid beat).',
      'Other shape clues that favour VT: a QRS wider than 160 ms, a northwest axis, all chest-lead complexes pointing the same way (**concordance**), no RS complex anywhere from V1 to V6 (Brugada 1991) and an initial R wave in aVR (Vereckei 2008).',
      'Stepwise algorithms improve accuracy, but none is perfect. If doubt remains, manage the rhythm as VT.',
    ],
    mimics: ['SVT with bundle branch block (pre-existing or rate-related)', 'Antidromic AVRT/pre-excited tachycardia', 'Hyperkalaemia', 'Sodium-channel blocker toxicity (e.g. tricyclics)', 'Paced rhythm'],
    management: {
      points: [
        '**Pulseless VT**: treat as cardiac arrest: CPR and immediate defibrillation (ALS shockable algorithm).',
        '**With a pulse and adverse features** (shock, syncope, myocardial ischaemia, heart failure): synchronised cardioversion, up to 3 attempts, then amiodarone 300 mg IV over 10–20 min and repeat cardioversion (ERC).',
        '**Stable**: get expert help and record a 12-lead. ESC 2022: electrical cardioversion is first-line when the anaesthetic risk is low; IV procainamide may be considered; amiodarone is an option especially in heart failure. ERC lists amiodarone 300 mg IV over 10–60 min.',
        'Correct K⁺ and Mg²⁺; look for ischaemia. Long term: ICD and/or catheter ablation depending on the cause.',
      ],
      source: 'ERC Adult ALS; ESC 2022 ventricular arrhythmias guideline',
    },
    advanced: [
      'Idiopathic VTs in structurally normal hearts (RVOT VT, fascicular VT) have specific morphologies and good prognosis; fascicular VT responds to verapamil.',
      'Never give verapamil to an undifferentiated broad-complex tachycardia: it can cause haemodynamic collapse if the rhythm is VT.',
    ],
    quiz: [
      { id: 'vt-1', q: 'Which finding proves a broad-complex tachycardia is VT?', options: ['Rate >150', 'AV dissociation', 'Left axis', 'QRS 130 ms'], answer: 1, explain: 'AV dissociation (and capture/fusion beats) proves a ventricular origin.' },
      { id: 'vt-2', q: 'VT at 180/min, BP 70/40 and confused. Next step?', options: ['IV verapamil', 'Synchronised DC cardioversion', 'Adenosine', 'Observe'], answer: 1, explain: 'Adverse features → synchronised cardioversion.' },
      { id: 'vt-3', q: 'Which drug must not be given for an undifferentiated broad-complex tachycardia?', options: ['Amiodarone', 'Procainamide', 'Verapamil', 'Magnesium'], answer: 2, explain: 'Verapamil can cause collapse if the rhythm is VT.' },
    ],
    sources: [ESC_VA, ERC_ALS, BRUGADA_1991, VERECKEI_2008],
    litfl: `${LITFL}/ventricular-tachycardia-monomorphic-ecg-library/`,
  },
  {
    id: 'arrest',
    module: 'rhythms',
    title: 'Cardiac arrest rhythms: VF, pulseless VT, torsades, asystole',
    summary: 'Recognise the rhythms that need CPR and a shock, and those that do not.',
    minutes: 8,
    heart: true,
    ecgs: [
      { label: 'VF', spec: { rhythm: 'vf' }, mode: 'strip', leads: ['II'], caption: 'Ventricular fibrillation: chaotic, no QRS complexes. Shockable.' },
      { label: 'Torsades', spec: { rhythm: 'torsades', morph: { qtcMs: 560 } }, mode: 'strip', leads: ['II'], caption: 'Torsades de pointes after beats with a long QT.' },
      { label: 'Asystole', spec: { rhythm: 'asystole' }, mode: 'strip', leads: ['II'], caption: 'Asystole: check the leads and gain. Non-shockable.' },
    ],
    essentials: [
      '**Shockable**: ventricular fibrillation (VF) and pulseless VT → defibrillate immediately.',
      '**Non-shockable**: asystole and pulseless electrical activity (PEA) → CPR and adrenaline as soon as possible.',
      '**Torsades de pointes**: polymorphic VT with twisting QRS amplitude, triggered by a long QT.',
    ],
    criteria: [
      'VF: a disorganised, irregular trace with no recognisable QRS or T waves. Its amplitude shrinks with time, so coarse VF becomes fine VF the longer the arrest goes on.',
      'Torsades: polymorphic VT in which the QRS peaks seem to rotate around the baseline. It usually follows a long QTc, often triggered after a short–long–short run of RR intervals (Drew 2010).',
      'Asystole: confirm in two leads, at full gain, with leads attached; look for P waves (ventricular standstill may respond to pacing).',
    ],
    management: {
      points: [
        '**VF/pulseless VT (ERC)**: high-quality CPR, shock as soon as possible, resume CPR immediately for 2 min. After the 3rd shock: adrenaline 1 mg IV and amiodarone 300 mg IV. Adrenaline 1 mg every 3–5 min thereafter; amiodarone 150 mg after the 5th shock.',
        '**Asystole/PEA**: CPR, adrenaline 1 mg IV as soon as possible, then every 3–5 min.',
        'Treat reversible causes: **4 Hs** (hypoxia, hypovolaemia, hypo-/hyperkalaemia and metabolic, hypothermia) and **4 Ts** (thrombosis, tension pneumothorax, tamponade, toxins).',
        '**Torsades**: IV magnesium sulphate 2 g; correct K⁺; stop QT-prolonging drugs; overdrive pacing or isoprenaline if bradycardia-dependent; defibrillate if pulseless.',
      ],
      source: 'ERC Adult ALS. AHA note: the AHA algorithm gives adrenaline after the 2nd shock and amiodarone (or lidocaine) after the 3rd.',
    },
    advanced: [
      'Lidocaine is an acceptable alternative to amiodarone in refractory VF (AHA).',
      'Consider double sequential or vector-change defibrillation for refractory VF (DOSE-VF trial), where local protocols allow.',
      'Torsades is often pause-dependent: the long RR after an ectopic lengthens the QT further and triggers the next run.',
    ],
    quiz: [
      { id: 'arr-1', q: 'Which rhythm is shockable?', options: ['Asystole', 'PEA', 'Ventricular fibrillation', 'Sinus bradycardia'], answer: 2, explain: 'VF and pulseless VT are the shockable rhythms.' },
      { id: 'arr-2', q: 'First drug for torsades de pointes with a pulse?', options: ['Amiodarone', 'IV magnesium sulphate', 'Adenosine', 'Sotalol'], answer: 1, explain: 'Magnesium stabilises the membrane; amiodarone and sotalol prolong the QT further.' },
      { id: 'arr-3', q: 'Per ERC, when are adrenaline and amiodarone first given in VF?', options: ['Before the first shock', 'After the 1st shock', 'After the 3rd shock', 'Only after ROSC'], answer: 2, explain: 'ERC: adrenaline 1 mg and amiodarone 300 mg after the 3rd shock.' },
    ],
    sources: [ERC_ALS, ESC_VA, DREW_2010],
    litfl: `${LITFL}/ventricular-fibrillation-vf-ecg-library/`,
  },
];
