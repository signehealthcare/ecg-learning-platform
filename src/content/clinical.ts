import type { Topic } from './types';
import { KUSUMOTO_2018, LITTMANN_2016, MATTU_2000, MEYERS_2021, RHINEHARDT_2002, RICCI_2025, SGARBOSSA_1996, STRAUSS_2011, WAGNER_2009, ZIMETBAUM_2003 } from './refs';

const LITFL = 'https://litfl.com';
const ESC_PACE = { label: 'Glikson M et al. 2021 ESC Guidelines on cardiac pacing and cardiac resynchronization therapy. Eur Heart J 2021;42:3427–520', url: 'https://doi.org/10.1093/eurheartj/ehab364' };
const ERC_ALS = { label: 'European Resuscitation Council Guidelines: Adult Advanced Life Support (current edition)', url: 'https://www.cprguidelines.eu/' };
const ESC_ACS = { label: 'Byrne RA et al. 2023 ESC Guidelines for the management of acute coronary syndromes. Eur Heart J 2023;44:3720–826', url: 'https://doi.org/10.1093/eurheartj/ehad191' };
const UDMI = { label: 'Thygesen K et al. Fourth Universal Definition of Myocardial Infarction (2018). Eur Heart J 2019;40:237–69', url: 'https://doi.org/10.1093/eurheartj/ehy462' };

export const blocks: Topic[] = [
  {
    id: 'av-block',
    module: 'blocks',
    title: 'First- and second-degree AV block',
    summary: 'Delay versus intermittent failure of AV conduction, and why Mobitz II is dangerous.',
    minutes: 9,
    heart: true,
    ecgs: [
      { label: '1st degree', spec: { rhythm: 'avb1' }, mode: 'strip', leads: ['II'], caption: 'First-degree AV block: PR 300 ms, every P conducts.' },
      { label: 'Mobitz I', spec: { rhythm: 'mobitz1' }, mode: 'strip', leads: ['II'], caption: 'Mobitz I (Wenckebach): PR lengthens until a beat drops. Watch the AV node on the 3D heart turn red.' },
      { label: 'Mobitz II', spec: { rhythm: 'mobitz2' }, mode: 'strip', leads: ['II'], caption: 'Mobitz II: constant PR, then a sudden dropped beat.' },
      { label: '2:1', spec: { rhythm: 'avb21' }, mode: 'strip', leads: ['II'], caption: '2:1 AV block: every second P is blocked.' },
    ],
    essentials: [
      '**First-degree**: PR >200 ms, constant, every P conducts. A delay, not a true block.',
      '**Mobitz I (Wenckebach)**: PR gets progressively longer until a P wave is not conducted; the cycle then restarts. Usually in the AV node; often benign (athletes, sleep, inferior MI, drugs).',
      '**Mobitz II**: PR constant, then a P suddenly fails to conduct. Usually below the AV node; can progress suddenly to complete heart block.',
      '**2:1 block**: cannot be classified as Mobitz I or II from one strip alone.',
    ],
    criteria: [
      'Wenckebach clues: the first PR after the pause is the shortest, and the PR grows by less on each beat, so the RR intervals usually shorten before the dropped beat. The pause is shorter than two PP intervals.',
      'Clues to infranodal (dangerous) block: broad QRS or bundle branch block, Mobitz II pattern, worsening with exercise or atropine.',
      'High-grade AV block: two or more consecutive P waves blocked (e.g. 3:1) with some conduction preserved.',
    ],
    management: {
      points: [
        'First-degree and asymptomatic Mobitz I: usually no treatment; review AV-nodal drugs (beta-blockers, calcium-channel blockers, digoxin, amiodarone).',
        '**Bradycardia with adverse features** (shock, syncope, myocardial ischaemia, heart failure): atropine 500 micrograms IV, repeated to a maximum of 3 mg (ERC). If no response: isoprenaline or adrenaline infusion, or transcutaneous pacing; arrange transvenous pacing.',
        'High risk of asystole even if stable: Mobitz II, complete heart block with broad QRS, recent asystole, ventricular pauses >3 s → plan pacing.',
        '**Permanent pacing** (ESC 2021) is indicated for Mobitz II, high-grade and third-degree AV block regardless of symptoms, once reversible causes are excluded.',
      ],
      source: 'ERC Adult ALS bradycardia algorithm; ESC 2021 pacing guideline. AHA note: the AHA algorithm uses atropine 1 mg every 3–5 min (max 3 mg).',
    },
    advanced: [
      'Before committing to a pacemaker, look for causes that may reverse: AV-node-slowing drugs, high potassium, hypothyroidism, Lyme carditis, inferior infarction (the block often settles) and high vagal tone (ESC 2021; ACC/AHA/HRS 2018).',
      'Atropine works on the AV node; it may worsen infranodal block by speeding the sinus rate (more P waves bombarding a fixed infranodal block).',
    ],
    quiz: [
      { id: 'avb-1', q: 'PR intervals: 200, 280, 330 ms, then a P with no QRS, then 200 ms. Diagnosis?', options: ['First-degree block', 'Mobitz I (Wenckebach)', 'Mobitz II', 'Complete heart block'], answer: 1, explain: 'Progressive PR lengthening ending in a dropped beat.' },
      { id: 'avb-2', q: 'Which second-degree block usually needs a permanent pacemaker?', options: ['Mobitz I in an athlete', 'Mobitz II', 'Nocturnal Wenckebach', 'First-degree block'], answer: 1, explain: 'Mobitz II is infranodal and unpredictable.' },
      { id: 'avb-3', q: 'ERC first-line drug for symptomatic bradycardia with adverse features?', options: ['Adrenaline 1 mg IV', 'Atropine 500 micrograms IV', 'Amiodarone', 'Adenosine'], answer: 1, explain: 'Atropine 500 micrograms, repeated to a maximum of 3 mg.' },
    ],
    sources: [ESC_PACE, KUSUMOTO_2018, ERC_ALS],
    litfl: `${LITFL}/av-block-2nd-degree-mobitz-i-wenckebach-phenomenon/`,
  },
  {
    id: 'chb',
    module: 'blocks',
    title: 'Complete (third-degree) heart block',
    summary: 'No atrial impulses reach the ventricles; an escape rhythm keeps the patient alive.',
    minutes: 6,
    heart: true,
    ecgs: [
      { label: 'Ventricular escape', spec: { rhythm: 'chb' }, mode: 'strip', leads: ['II'], caption: 'Complete heart block with a broad ventricular escape at 36/min. P waves march through independently.' },
      { label: 'Junctional escape', spec: { rhythm: 'chb', options: { escape: 'junctional' } }, mode: 'strip', leads: ['II'], caption: 'Complete heart block with a narrow junctional escape at about 46/min.' },
    ],
    essentials: [
      'P waves and QRS complexes are completely independent (**AV dissociation**), with the atrial rate faster than the ventricular rate.',
      'PR intervals vary randomly; P waves land anywhere, including inside QRS complexes and T waves.',
      'The escape rhythm decides the danger: **junctional** escape (narrow, 40–60/min) is more stable than **ventricular** escape (broad, 20–40/min).',
    ],
    criteria: ['Regular PP, regular RR, no relationship between them.', 'Use the calipers: march out the P waves, then check that no PR repeats consistently.'],
    management: {
      points: [
        'Follow the bradycardia algorithm: atropine (often ineffective in infranodal block), then transcutaneous pacing or isoprenaline/adrenaline, then transvenous pacing.',
        'Permanent pacemaker for persistent third-degree block not due to a reversible cause (ESC 2021).',
        'Inferior MI can cause transient AV block (usually nodal, narrow escape); anterior MI with complete block implies extensive damage and has a worse prognosis.',
      ],
      source: 'ERC Adult ALS; ESC 2021 pacing guideline',
    },
    advanced: ['Isorhythmic AV dissociation (atrial and ventricular rates almost equal) can mimic conduction; look for PR intervals that drift.', 'Congenital complete heart block (maternal anti-Ro/La antibodies) usually has a narrow junctional escape.'],
    quiz: [
      { id: 'chb-1', q: 'Which finding defines complete heart block?', options: ['Progressive PR prolongation', 'P waves and QRS complexes independent, atrial rate > ventricular rate', 'Constant PR with dropped beats', 'No P waves'], answer: 1, explain: 'Complete AV dissociation with the atria faster than the ventricles.' },
      { id: 'chb-2', q: 'Which escape rhythm is more dangerous?', options: ['Narrow junctional at 50/min', 'Broad ventricular at 30/min'], answer: 1, explain: 'Ventricular escape rhythms are slow and unreliable.' },
    ],
    sources: [ESC_PACE, KUSUMOTO_2018, ERC_ALS],
    litfl: `${LITFL}/av-block-3rd-degree-complete-heart-block/`,
  },
  {
    id: 'bbb',
    module: 'blocks',
    title: 'Bundle branch blocks',
    summary: 'RBBB and LBBB: recognise the shapes, know what they mean, and how LBBB hides infarction.',
    minutes: 9,
    heart: true,
    heartLead: 'V1',
    ecgs: [
      { label: 'RBBB', spec: { rhythm: 'nsr', morph: { bbb: 'rbbb', qrsMs: 130 } }, mode: '12lead', caption: 'RBBB: rSR′ in V1, broad slurred S in I and V6, QRS ≥120 ms.' },
      { label: 'LBBB', spec: { rhythm: 'nsr', morph: { bbb: 'lbbb', qrsMs: 150 } }, mode: '12lead', caption: 'LBBB: broad notched R in I, aVL, V5–V6; deep broad S in V1; ST/T opposite to the QRS.' },
    ],
    essentials: [
      'When one bundle branch fails, the ventricle on that side is activated late, cell to cell → **QRS ≥120 ms**.',
      '**RBBB**: "M" in V1 (rSR′) and a wide slurred S in I and V6. Often benign, but think of PE, RV strain or ischaemia if new.',
      '**LBBB**: broad notched ("M"-shaped) R in V6, deep broad S in V1, no septal q in I/V6. Almost always means underlying heart disease.',
      'A quick check: start with V1. A mainly positive rSR′ complex points to **right** bundle branch block; a deep, broad, mainly negative complex points to **left**. Then confirm in I and V6: a broad slurred S in RBBB, a broad notched R with no septal q in LBBB.',
    ],
    criteria: [
      'In BBB the ST segment and T wave normally point opposite to the main QRS deflection (**appropriate discordance**).',
      '**Sgarbossa (1996)** scoring for acute MI with LBBB or RV pacing: ST elevation ≥1 mm in the same direction as the QRS scores 5; ST depression ≥1 mm in V1, V2 or V3 scores 3; ST elevation ≥5 mm opposite to the QRS scores 2. A total of 3 or more is specific for infarction. **Smith (2012)** replaced the fixed 5 mm rule with a proportional one: discordant ST elevation of at least a quarter of the preceding S-wave depth.',
      'Incomplete BBB: same shape with QRS 110–119 ms.',
    ],
    management: {
      points: [
        'New RBBB or LBBB with ongoing ischaemic symptoms: treat as possible acute coronary occlusion; ESC 2023 recommends a primary PCI strategy in suspected MI with BBB and persistent ischaemic symptoms.',
        'New LBBB without symptoms: echocardiogram (structural heart disease, cardiomyopathy).',
        'LBBB with heart failure and reduced EF: consider cardiac resynchronisation therapy (ESC 2021).',
        'Bifascicular block (RBBB + LAFB/LPFB) with syncope: investigate for intermittent complete heart block.',
      ],
      source: 'ESC 2023 ACS guideline; ESC 2021 pacing guideline',
    },
    advanced: ['Rate-related (aberrant) BBB appears only at faster rates.', 'Strauss (2011) proposed stricter criteria for true complete LBBB: QRS ≥140 ms in men or ≥130 ms in women, QS or rS in V1–V2, and mid-QRS notching or slurring in at least two of I, aVL, V1, V2, V5 and V6. Patients who meet them respond better to resynchronisation.', 'Brugada pattern can mimic RBBB in V1–V2: look for coved ST elevation without a wide S in I and V6.'],
    quiz: [
      { id: 'bbb-1', q: 'rSR′ in V1 and wide slurred S in I and V6, QRS 130 ms. Diagnosis?', options: ['LBBB', 'RBBB', 'LAFB', 'WPW'], answer: 1, explain: 'Classic RBBB morphology.' },
      { id: 'bbb-2', q: 'In LBBB, which finding strongly suggests acute MI?', options: ['ST depression in V6', 'Concordant ST elevation ≥1 mm', 'Broad notched R in V6', 'T inversion in I'], answer: 1, explain: 'Concordant ST elevation is the most specific Sgarbossa criterion.' },
    ],
    sources: [{ label: 'Surawicz B et al. Circulation 2009;119:e235–40 (intraventricular conduction disturbances)', url: 'https://doi.org/10.1161/CIRCULATIONAHA.108.191095' }, SGARBOSSA_1996, { label: 'Smith SW et al. Diagnosis of STEMI in the presence of LBBB with the ST-elevation to S-wave ratio in a modified Sgarbossa rule. Ann Emerg Med 2012;60:766–76', url: 'https://doi.org/10.1016/j.annemergmed.2012.07.119' }, STRAUSS_2011, ESC_ACS, ESC_PACE],
    litfl: `${LITFL}/left-bundle-branch-block-lbbb-ecg-library/`,
  },
];

export const ischaemia: Topic[] = [
  {
    id: 'stemi',
    module: 'ischaemia',
    title: 'STEMI: recognition and localisation',
    summary: 'ST elevation criteria, reciprocal change, and which coronary artery is blocked.',
    minutes: 12,
    heart: true,
    heartLead: 'III',
    ecgs: [
      { label: 'Inferior', spec: { rhythm: 'nsr', morph: { stTerritory: 'inferior', stMv: 0.35 } }, mode: '12lead', caption: 'Inferior STEMI: ST elevation in II, III, aVF (III > II suggests the right coronary artery) with reciprocal depression in aVL and I.' },
      { label: 'Anterior', spec: { rhythm: 'nsr', morph: { stTerritory: 'anterior', stMv: 0.35 } }, mode: '12lead', caption: 'Anterior STEMI: ST elevation V1–V4 (left anterior descending artery).' },
      { label: 'Lateral', spec: { rhythm: 'nsr', morph: { stTerritory: 'lateral', stMv: 0.3 } }, mode: '12lead', caption: 'Lateral STEMI: ST elevation I, aVL, V5–V6 with reciprocal depression inferiorly (circumflex or diagonal).' },
      { label: 'Posterior', spec: { rhythm: 'nsr', morph: { stTerritory: 'posterior', stMv: 0.3 } }, mode: '12lead', caption: 'Posterior MI: ST depression in V1–V3 — the mirror image of posterior ST elevation. Record V7–V9.' },
      { label: 'aVR / LMCA', spec: { rhythm: 'sinusTachy', morph: { stTerritory: 'avr', stMv: 0.25 } }, mode: '12lead', caption: 'Widespread ST depression with ST elevation in aVR: left main or three-vessel disease (or severe demand ischaemia).' },
    ],
    essentials: [
      'Acute occlusion of a coronary artery causes **ST elevation** in the leads facing the injured wall, and **reciprocal ST depression** in the opposite leads.',
      '**Inferior** (II, III, aVF): usually right coronary artery. **Anterior** (V1–V4): left anterior descending. **Lateral** (I, aVL, V5–V6): circumflex or diagonal. **Posterior**: ST depression V1–V3.',
      'Time is muscle: every minute counts. Get a 12-lead within 10 minutes of first medical contact.',
    ],
    criteria: [
      '**STEMI criteria (4th Universal Definition)**: new ST elevation at the J point in ≥2 contiguous leads of ≥1 mm in all leads except V2–V3, where it must be ≥2 mm in men ≥40 years, ≥2.5 mm in men <40 years, ≥1.5 mm in women.',
      '**Posterior MI**: ST depression in V1–V3 (often with tall R and upright T); confirm with ST elevation ≥0.5 mm in V7–V9 (≥1 mm in men <40).',
      '**RV infarction**: with inferior STEMI, ST elevation in V1 and ≥1 mm in V4R. Avoid nitrates (preload dependent).',
      'Reciprocal change makes a true STEMI far more likely than a mimic.',
    ],
    mimics: ['Acute pericarditis: widespread concave ST elevation and PR depression, with reciprocal change confined to aVR and V1', 'Benign early repolarisation', 'LV hypertrophy or LBBB: ST elevation opposite to a large QRS', 'Brugada pattern', 'Takotsubo cardiomyopathy', 'Hyperkalaemia', 'Old infarct with LV aneurysm: ST elevation that persists alongside Q waves'],
    management: {
      points: [
        '**Reperfusion**: primary PCI if it can be performed within **120 min** of STEMI diagnosis (aim ≤60 min when the patient is already at a PCI centre). If not, **fibrinolysis** within 10 min of diagnosis when there are no contraindications, then transfer for angiography.',
        '**Aspirin** loading dose (150–300 mg orally) plus anticoagulation (e.g. unfractionated heparin) and a P2Y₁₂ inhibitor according to the strategy and local protocol.',
        'Oxygen only if SpO₂ <90%. Opioids for severe pain. Nitrates for pain or hypertension, but **not** in RV infarction or hypotension.',
        'Pre-hospital ECG transmission and direct cath-lab activation shorten delays.',
      ],
      source: 'ESC 2023 ACS guideline. AHA note: AHA/ACC use a door-to-balloon target of ≤90 min (≤120 min including transfer).',
    },
    advanced: [
      'Not every coronary occlusion meets STEMI criteria (**occlusion MI, OMI**). Look for de Winter T waves, hyperacute T waves, subtle inferior STE with reciprocal aVL depression, posterior MI and Wellens syndrome. ESC 2023 recommends immediate invasive strategy for very-high-risk NSTE-ACS.',
      'Inferior STEMI, RCA or circumflex? ST elevation greater in III than in II, with ST depression in I and aVL, favours the RCA. Elevation in II equal to or greater than III, with elevation in I, aVL or V5–V6, favours the circumflex (Zimetbaum 2003).',
      'STE in aVR ≥1 mm with diffuse ST depression in ≥6 leads is not a STEMI equivalent on its own, but warrants urgent cardiology review (left main/3-vessel disease or demand ischaemia).',
    ],
    pearls: ['Always look at aVL in suspected inferior MI: ST depression there may be the first sign.'],
    quiz: [
      { id: 'st-1', q: 'ST elevation in II, III, aVF with ST depression in aVL. Culprit artery most likely?', options: ['Left anterior descending', 'Right coronary artery', 'Left main', 'First diagonal'], answer: 1, explain: 'Inferior STEMI is most often RCA, especially with STE III > II.' },
      { id: 'st-2', q: 'Minimum ST elevation in V2–V3 for a 55-year-old man?', options: ['1 mm', '1.5 mm', '2 mm', '2.5 mm'], answer: 2, explain: '≥2 mm for men ≥40 years (≥2.5 mm under 40, ≥1.5 mm for women).' },
      { id: 'st-3', q: 'ST depression V1–V3 with tall R in V2 and chest pain. Next ECG step?', options: ['Right-sided leads only', 'Posterior leads V7–V9', 'Repeat in 24 h', 'Lewis lead'], answer: 1, explain: 'This suggests posterior MI; V7–V9 can show the ST elevation directly.' },
      { id: 'st-4', q: 'Inferior STEMI with ST elevation in V4R. Which drug is hazardous?', options: ['Aspirin', 'Nitrates', 'Heparin', 'Oxygen if hypoxic'], answer: 1, explain: 'RV infarction is preload dependent; nitrates can cause profound hypotension.' },
    ],
    sources: [ESC_ACS, UDMI, WAGNER_2009, ZIMETBAUM_2003],
    litfl: `${LITFL}/inferior-stemi-ecg-library/`,
  },
  {
    id: 'omi',
    module: 'ischaemia',
    title: 'Occlusion MI and STEMI equivalents',
    summary: 'Some blocked arteries never meet STEMI criteria. Learn the patterns that mean "occlusion until proven otherwise".',
    minutes: 14,
    heart: true,
    heartLead: 'V2',
    ecgs: [
      { label: 'de Winter', spec: { rhythm: 'nsr', options: { rate: 78 }, morph: { deWinter: true } }, mode: '12lead', caption: 'de Winter pattern: upsloping ST depression at the J point in V1–V6 running into tall, symmetrical T waves, often with slight ST elevation in aVR. Proximal LAD occlusion.' },
      { label: 'Hyperacute T', spec: { rhythm: 'nsr', options: { rate: 76 }, morph: { hyperacuteT: 'anterior', stTerritory: 'anterior', stMv: 0.06 } }, mode: '12lead', caption: 'Hyperacute T waves in V2–V4: broad-based, bulky and tall relative to the QRS, with only minimal ST elevation. Often the earliest sign of LAD occlusion.' },
      { label: 'Posterior', spec: { rhythm: 'nsr', morph: { stTerritory: 'posterior', stMv: 0.25 } }, mode: '12lead', caption: 'Isolated posterior MI: horizontal ST depression maximal in V2–V3 (not V4–V6). Flip the ECG and it is ST elevation of the posterior wall. Record V7–V9.' },
      { label: 'High lateral', spec: { rhythm: 'nsr', morph: { stTerritory: 'highLateral', stMv: 0.18 } }, mode: '12lead', caption: 'Subtle high lateral occlusion: small ST elevation in I and aVL with reciprocal depression in III. Easy to under-call because the voltage is low.' },
      { label: 'Wellens', spec: { rhythm: 'nsr', options: { rate: 66 }, morph: { wellens: true, tInvert: 'anteroseptal' } }, mode: '12lead', caption: 'Wellens pattern (pain-free): deep symmetrical or biphasic T waves in V2–V3. The artery has reopened, but a critical LAD lesion remains.' },
    ],
    essentials: [
      'The question that matters is **"is a coronary artery occluded right now?"**, not "does this meet STEMI millimetre criteria?". About a quarter of patients labelled NSTEMI have a totally occluded culprit artery at angiography.',
      '**de Winter T waves**: J-point depression across the chest leads that rises into tall, symmetrical T waves. Treat it as a STEMI equivalent: it signals proximal LAD occlusion.',
      '**Hyperacute T waves**: broad, bulky T waves that are large for the size of the QRS. Repeat the ECG every 15–30 minutes while pain continues: they often evolve into obvious ST elevation.',
      '**Posterior MI**: ST depression maximal in V1–V4 is posterior ST elevation until proven otherwise. Posterior leads V7–V9 confirm it.',
      '**Wellens** is the opposite story: the artery has reopened and the patient is pain-free, but it can re-occlude. It needs angiography, not a stress test.',
    ],
    criteria: [
      '**de Winter (2008)**: in the chest leads the ST segment starts 1–3 mm below baseline at the J point and slopes up into tall, symmetrical T waves. Precordial ST elevation is usually absent, and aVR often shows a little ST elevation. In the original series this pattern marked a proximal LAD occlusion.',
      '**Posterior**: ST depression in V1–V3 (often with tall R and upright T in V2); ST elevation ≥0.5 mm in V7–V9 (≥1 mm in men under 40) confirms it.',
      '**LBBB or ventricular pacing (Sgarbossa)**: concordant ST elevation ≥1 mm in any lead; concordant ST depression ≥1 mm in V1–V3; or excessively discordant ST elevation. The Smith-modified rule replaces the fixed 5 mm with ST/S ratio ≤ −0.25, which is more sensitive.',
      '**Wellens (de Zwaan 1982)**: recorded once chest pain has settled, V2–V3 show either a T wave that rises then falls below baseline (type A) or deep, symmetrical inversion (type B). R waves are preserved and there is little or no ST elevation.',
      'ESC 2023 lists **atypical patterns that warrant a primary PCI strategy** when ischaemia is ongoing: bundle branch block, ventricular pacing, isolated posterior MI, and ST depression in multiple leads with ST elevation in aVR.',
    ],
    mimics: ['Hyperkalaemia (peaked, narrow-based T waves)', 'Early repolarisation (large T waves but proportionate to a large QRS)', 'LVH strain (ST depression in lateral leads, not V1–V3)', 'Digoxin effect (scooped ST depression)', 'Persistent juvenile T-wave pattern (Wellens mimic)'],
    management: {
      points: [
        'Treat a STEMI equivalent with **ongoing symptoms** like a STEMI: activate the primary PCI pathway.',
        'ESC 2023: **immediate invasive strategy (<2 h)** for very-high-risk NSTE-ACS: haemodynamic instability, cardiogenic shock, recurrent or refractory pain, life-threatening arrhythmias, mechanical complications, acute heart failure from ACS, or recurrent dynamic ST/T changes.',
        'Record serial ECGs every 15–30 minutes while pain persists, and compare with any old ECG.',
        'Wellens: admit, antiplatelets and anticoagulation, early angiography. **Avoid exercise stress testing.**',
      ],
      source: 'ESC 2023 ACS guideline. AHA note: the ACC/AHA ACS guideline uses the same STEMI / NSTE-ACS framework; check its STEMI-equivalent list against local protocol (flagged for clinical review).',
    },
    advanced: [
      'The **OMI/NOMI** approach asks whether the culprit artery is occluded rather than whether a millimetre threshold is met. In a retrospective comparison (Meyers 2021), OMI findings identified more occlusions than STEMI criteria. Prospective outcome data are still limited, and current ESC and AHA guidelines keep the STEMI/NSTE-ACS classification (Ricci 2025 review).',
      'With hyperacute T waves, **judge the T wave against its own QRS**. A 5 mm T wave after a 30 mm QRS is unremarkable; the same T wave after a 7 mm QRS is disproportionately large and suspicious for early occlusion.',
      'In **inferior** OMI, any ST depression in aVL is a reciprocal clue, even when inferior ST elevation is below 1 mm.',
      'Littmann (2016) described the **"South African flag" sign** for high lateral infarction: ST elevation in I, aVL and V2 with reciprocal depression in III. On a standard 3 × 4 printout the involved leads trace the flag\'s sideways Y, which makes a low-voltage pattern easier to spot. It points to a first diagonal or other high lateral occlusion.',
    ],
    pearls: ['If the pain is ongoing and the ECG is "non-diagnostic", repeat it in 15 minutes. Occlusion is a moving target.'],
    quiz: [
      { id: 'omi-1', q: 'Chest pain, upsloping ST depression in V1–V6 with tall symmetrical T waves, 1 mm STE in aVR. Best action?', options: ['Treat as NSTEMI and wait for troponin', 'Activate the primary PCI pathway', 'Exercise stress test', 'Give potassium-lowering therapy'], answer: 1, explain: 'This is the **de Winter** pattern, a STEMI equivalent for proximal LAD occlusion.' },
      { id: 'omi-2', q: 'ST depression maximal in V2–V3 with tall R in V2 during chest pain. Most likely?', options: ['Subendocardial ischaemia of the anterior wall', 'Posterior wall occlusion MI', 'Digoxin effect', 'Right bundle branch block'], answer: 1, explain: 'Precordial ST depression maximal in V1–V4 is the mirror image of posterior ST elevation. Record V7–V9.' },
      { id: 'omi-3', q: 'Pain-free patient after an episode of chest pain; deep symmetrical T inversion in V2–V3, preserved R waves. Which test should you avoid?', options: ['Coronary angiography', 'Serial troponins', 'Exercise stress testing', 'Echocardiography'], answer: 2, explain: 'Wellens pattern implies a critical proximal LAD stenosis. Stress testing can provoke occlusion.' },
      { id: 'omi-4', q: 'Patient with known LBBB and chest pain: which finding is most specific for acute occlusion?', options: ['Discordant ST elevation of 2 mm in V1 after a 20 mm S wave', 'Concordant ST elevation ≥1 mm in V5', 'Broad QRS 150 ms', 'Left axis deviation'], answer: 1, explain: '**Concordant** ST elevation ≥1 mm is the most specific Sgarbossa criterion. Discordant STE proportionate to the QRS is expected in LBBB.' },
      { id: 'omi-5', q: 'Hyperacute T waves are best judged by…', options: ['Absolute T-wave height over 10 mm', 'T-wave size in proportion to the QRS', 'T-wave height in aVR', 'QT interval'], answer: 1, explain: 'Proportionality: bulky, broad-based T waves that are large for their QRS are the warning sign.' },
    ],
    sources: [
      ESC_ACS,
      { label: 'de Winter RJ et al. A new ECG sign of proximal LAD occlusion. N Engl J Med 2008;359:2071–3', url: 'https://doi.org/10.1056/NEJMc0804737' },
      { label: 'Khan AR et al. Impact of total occlusion of culprit artery in acute non-ST elevation myocardial infarction: a systematic review and meta-analysis. Eur Heart J 2017;38:3082–9', url: 'https://doi.org/10.1093/eurheartj/ehx418' },
      { label: 'Smith SW et al. Diagnosis of STEMI in the presence of LBBB with the ST-elevation to S-wave ratio in a modified Sgarbossa rule. Ann Emerg Med 2012;60:766–76', url: 'https://doi.org/10.1016/j.annemergmed.2012.07.119' },
      { label: 'de Zwaan C, Bär FW, Wellens HJ. Characteristic electrocardiographic pattern indicating a critical stenosis high in left anterior descending coronary artery. Am Heart J 1982;103:730–6' },
      RHINEHARDT_2002,
      LITTMANN_2016,
      MEYERS_2021,
      RICCI_2025,
    ],
    litfl: `${LITFL}/de-winter-t-wave-ecg-library/`,
  },
];

export const electrolytes: Topic[] = [
  {
    id: 'hyperk',
    module: 'systemic',
    title: 'Hyperkalaemia',
    summary: 'From peaked T waves to the sine wave: recognise it early and treat it fast.',
    minutes: 8,
    heart: false,
    ecgs: [
      { label: 'Mild', spec: { rhythm: 'nsr', morph: { tPeaked: true } }, mode: '12lead', caption: 'Early hyperkalaemia: tall, narrow, peaked T waves, best in V2–V4.' },
      { label: 'Moderate', spec: { rhythm: 'nsr', morph: { tPeaked: true, pAmp: 0.35, prMs: 240, qrsMs: 130 } }, mode: '12lead', caption: 'Moderate: flatter P waves, longer PR, QRS widening.' },
      { label: 'Severe', spec: { rhythm: 'nsr', options: { rate: 55 }, morph: { sineWave: true, pAmp: 0, qrsMs: 200 } }, mode: 'strip', leads: ['II', 'V2'], caption: 'Severe: P waves disappear and the very broad QRS merges with the T wave (sine-wave pattern). Peri-arrest.' },
    ],
    essentials: [
      'High potassium makes the myocardium less excitable and slows conduction.',
      'Typical sequence as K⁺ rises: **peaked T waves** → **flattened/absent P waves and long PR** → **broad QRS** → **sine wave** → VF or asystole.',
      'The ECG is not sensitive: severe hyperkalaemia can look near-normal. Never rule it out on the ECG alone.',
    ],
    criteria: ['Peaked T: tall (often taller than the R), narrow-based and symmetrical, especially V2–V4.', 'Bradycardias, AV block, junctional rhythms and bizarre broad-complex rhythms all occur.', 'Common causes: kidney failure; drugs that retain potassium (ACE inhibitors, ARBs, mineralocorticoid antagonists, NSAIDs, trimethoprim); release from damaged cells (rhabdomyolysis); DKA and adrenal insufficiency. A haemolysed blood sample can give a falsely high result.'],
    management: {
      points: [
        '**Protect the heart** if there are ECG changes: IV calcium (e.g. 30 ml 10% calcium gluconate or 10 ml 10% calcium chloride) over 5–10 min; repeat if changes persist. Works in minutes; does not lower K⁺.',
        '**Shift K⁺ into cells**: 10 units soluble insulin with 25 g glucose IV; nebulised salbutamol 10–20 mg as an adjunct. Monitor glucose for hypoglycaemia.',
        '**Remove K⁺**: potassium binders, stop causative drugs, treat the cause; dialysis for severe or refractory cases.',
        'Monitor the ECG continuously and recheck K⁺ frequently.',
      ],
      source: 'ERC Adult ALS (special circumstances: hyperkalaemia); UK Kidney Association hyperkalaemia guideline',
    },
    advanced: ['Calcium chloride gives three times more elemental calcium than gluconate but is more irritant to veins.', 'In cardiac arrest from hyperkalaemia, give calcium and insulin–glucose during CPR and consider dialysis; sodium bicarbonate may be considered in acidosis.', 'Severe hyperkalaemia can imitate a Brugada pattern in V1–V2 and can raise pacing thresholds enough to cause loss of capture (Mattu 2000).'],
    quiz: [
      { id: 'k-1', q: 'Earliest typical ECG change of hyperkalaemia?', options: ['U waves', 'Peaked T waves', 'Prolonged QT', 'Delta waves'], answer: 1, explain: 'Tall, narrow, peaked T waves come first.' },
      { id: 'k-2', q: 'K⁺ 7.4 mmol/L with broad QRS. First drug?', options: ['Insulin–glucose', 'IV calcium', 'Salbutamol', 'Furosemide'], answer: 1, explain: 'Calcium stabilises the myocardium within minutes. Then shift and remove K⁺.' },
      { id: 'k-3', q: 'True or false: a normal ECG excludes significant hyperkalaemia.', options: ['True', 'False'], answer: 1, explain: 'False — the ECG is insensitive; act on the blood result.' },
    ],
    sources: [ERC_ALS, MATTU_2000, { label: 'UK Kidney Association. Clinical Practice Guidelines: Treatment of acute hyperkalaemia in adults (2023)', url: 'https://ukkidney.org/health-professionals/guidelines/treatment-acute-hyperkalaemia-adults' }],
    litfl: `${LITFL}/hyperkalaemia-ecg-library/`,
  },
];
