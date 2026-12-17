import type { Topic } from './types';
import { BATCHVAROV_2007, DREW_2010, DURRER_1970, HANCOCK_2009, POSTEMA_2014 } from './refs';

const LITFL = 'https://litfl.com';

export const foundations: Topic[] = [
  {
    id: 'conduction',
    module: 'foundations',
    title: 'The conduction system and the heart vector',
    summary: 'How one heartbeat travels from the SA node to the ventricles, and why that journey draws the P, QRS and T waves.',
    minutes: 8,
    heart: true,
    heartLead: 'II',
    ecgs: [{ spec: { rhythm: 'nsr', options: { rate: 60 } }, mode: 'strip', leads: ['II'], caption: 'Lead II, normal sinus rhythm. Press play and watch the 3D heart light up in step with the trace.' }],
    essentials: [
      'The **SA node** (top of the right atrium) fires about 60–100 times a minute. That makes it the normal pacemaker.',
      'The impulse spreads across both atria → **P wave**.',
      'The **AV node** deliberately slows the impulse (about 0.1 s) so the atria can finish emptying → the flat **PR segment**.',
      'The impulse races down the **His bundle**, **left and right bundle branches** and **Purkinje fibres** → the ventricles depolarise almost together → a sharp, narrow **QRS**.',
      'The ventricles then recover (repolarise) → **ST segment** and **T wave**. Atrial repolarisation is hidden inside the QRS.',
    ],
    criteria: [
      'Depolarisation travelling **toward** a lead\'s positive electrode gives an upward deflection; travelling **away** gives a downward one; travelling at right angles gives a small biphasic or flat deflection.',
      'At every instant, the millions of cells activating can be summed into one arrow: the **heart vector** (shown in yellow on the 3D heart). Each lead "sees" the projection of that arrow onto its own axis.',
      'The septum is the first part of the ventricles to activate, and it does so from left to right: that makes the small q in I, aVL, V5–V6 and the small r in V1. The bulky left ventricle then dominates (tall R in II and V5–V6), and the posterobasal regions finish last (Durrer 1970).',
    ],
    advanced: [
      'The 3D loop traced by the tip of the heart vector is the **vectorcardiogram**. Every 12-lead ECG is twelve "shadows" of this one loop. Switch the lead axis in the 3D view to see why the same beat looks different in each lead.',
      'Each pacemaker site further down the system has a slower built-in rate: roughly 60–100/min for the SA node, 40–60/min for the AV junction and 20–40/min for ventricular tissue. When a higher site fails, the next one down takes over at its own rate, which is why escape rhythms are slow.',
      'Impulses travel fastest in the Purkinje network (a few metres per second), more slowly through ordinary muscle, and slowest of all in the AV node. Whenever the ventricles must be activated muscle cell to muscle cell instead of through the Purkinje fibres, the QRS widens: bundle branch block, ventricular beats, paced beats and pre-excitation all do this.',
    ],
    pearls: ['If a beat starts in the ventricles, the fast conducting system is bypassed, so the QRS is broad. Narrow QRS = the impulse came through the His bundle.'],
    quiz: [
      { id: 'cond-1', q: 'Which structure normally causes the PR segment to be flat for about 0.1 s?', options: ['SA node', 'AV node', 'Right bundle branch', 'Purkinje fibres'], answer: 1, explain: 'The AV node conducts slowly on purpose, giving the atria time to empty before the ventricles contract.' },
      { id: 'cond-2', q: 'An impulse moves directly toward the positive electrode of a lead. The deflection in that lead is…', options: ['Upward (positive)', 'Downward (negative)', 'Flat', 'Always biphasic'], answer: 0, explain: 'Depolarisation moving toward the positive pole gives a positive deflection.' },
      { id: 'cond-3', q: 'Why is the QRS of a ventricular ectopic beat broad?', options: ['The atria contract at the same time', 'The impulse spreads cell to cell instead of through the Purkinje network', 'The AV node delays it', 'The T wave merges with it'], answer: 1, explain: 'Without the fast His–Purkinje system, activation is slow, so the QRS widens (>120 ms).' },
    ],
    sources: [
      { label: 'Kligfield P et al. AHA/ACCF/HRS recommendations for the standardization and interpretation of the ECG, part I. Circulation 2007;115:1306–24', url: 'https://doi.org/10.1161/CIRCULATIONAHA.106.180200' },
      DURRER_1970,
    ],
    litfl: `${LITFL}/ecg-library/basics/`,
  },
  {
    id: 'paper-leads',
    module: 'foundations',
    title: 'ECG paper, calibration and the 12 leads',
    summary: 'Reading the grid, checking the recording, and knowing which part of the heart each lead looks at.',
    minutes: 7,
    heart: true,
    heartLead: 'aVL',
    ecgs: [{ spec: { rhythm: 'nsr' }, mode: '12lead', caption: 'A normal 12-lead ECG in the standard 3 × 4 layout with a lead II rhythm strip. Turn on the calipers and measure one small square (40 ms) and one large square (200 ms).' }],
    essentials: [
      'Standard speed is **25 mm/s**: one small square (1 mm) = **0.04 s (40 ms)**, one large square (5 mm) = **0.2 s (200 ms)**, five large squares = 1 s.',
      'Standard gain is **10 mm/mV**: two large squares high = 1 mV. Always check the calibration mark before measuring voltages.',
      'The 12 leads look at the heart from different angles. **Limb leads** (I, II, III, aVR, aVL, aVF) look in the frontal plane; **chest leads** (V1–V6) look in the horizontal plane.',
      'Lead groups: **inferior** II, III, aVF · **lateral** I, aVL, V5, V6 · **septal** V1–V2 · **anterior** V3–V4. aVR looks into the cavity from the right shoulder, so it is normally negative.',
    ],
    criteria: [
      'Chest electrode positions: V1 4th intercostal space right sternal edge; V2 4th ICS left sternal edge; V4 5th ICS mid-clavicular line; V3 halfway between V2 and V4; V5 anterior axillary line and V6 mid-axillary line at the level of V4.',
      'Limb lead angles (hexaxial system): I 0°, II +60°, III +120°, aVF +90°, aVL −30°, aVR −150°.',
      'The most frequent recording mistakes are swapped limb cables and chest electrodes placed too high. Swapping the **left- and right-arm cables** turns lead I upside down and makes aVR look upright, while the chest leads stay normal. **V1–V2 one or two spaces too high** can create an rSr′ and negative P waves in those leads. Always check paper speed and gain too (Batchvarov 2007).',
    ],
    advanced: [
      'In the standard format each column is recorded at a different time (0–2.5 s, 2.5–5 s…), so a beat in column 1 is not the same beat as in column 3. The rhythm strip runs the full 10 s.',
      'Extra leads: right-sided V4R (RV infarction) and posterior V7–V9 (posterior infarction) should be recorded when the standard 12 leads do not explain the picture.',
      'A 50 mm/s paper speed doubles all horizontal distances: in some European centres this is standard, so always read the speed before measuring.',
    ],
    pearls: ['When every wave in lead I points down but V6 looks normal, a swapped arm cable is far more likely than dextrocardia. In true dextrocardia the chest leads also lose their R-wave growth.'],
    quiz: [
      { id: 'paper-1', q: 'At 25 mm/s, how long is one large square?', options: ['0.04 s', '0.1 s', '0.2 s', '0.5 s'], answer: 2, explain: '5 small squares × 0.04 s = 0.2 s.' },
      { id: 'paper-2', q: 'Which leads look at the inferior wall?', options: ['I, aVL, V5, V6', 'II, III, aVF', 'V1–V4', 'aVR only'], answer: 1, explain: 'II, III and aVF have positive poles pointing downward (+60°, +120°, +90°).' },
      { id: 'paper-3', q: 'Lead I shows an inverted P, QRS and T, aVR is upright, and V1–V6 look normal. Most likely cause?', options: ['Dextrocardia', 'Left arm/right arm lead reversal', 'Lateral STEMI', 'Hyperkalaemia'], answer: 1, explain: 'Limb lead reversal changes only the limb leads. In dextrocardia the chest leads also show loss of R-wave progression.' },
    ],
    sources: [
      { label: 'Kligfield P et al. Circulation 2007;115:1306–24 (standardisation of the ECG)', url: 'https://doi.org/10.1161/CIRCULATIONAHA.106.180200' },
      BATCHVAROV_2007,
    ],
    litfl: `${LITFL}/ecg-lead-positioning/`,
  },
  {
    id: 'rate',
    module: 'foundations',
    title: 'Calculating the heart rate',
    summary: 'Three quick methods, and which one to use when the rhythm is irregular.',
    minutes: 5,
    ecgs: [
      { label: 'Regular', spec: { rhythm: 'nsr', options: { rate: 75 } }, mode: 'strip', leads: ['II'], caption: 'Regular rhythm: use 300 ÷ large squares between two R waves. Measure an RR with the calipers to check.' },
      { label: 'Irregular', spec: { rhythm: 'af', options: { rate: 95 } }, mode: 'strip', leads: ['II'], caption: 'Irregular rhythm: count the QRS complexes on the 10-second strip and multiply by 6.' },
    ],
    essentials: [
      '**300 rule:** rate = 300 ÷ number of large squares between two R waves (1 → 300, 2 → 150, 3 → 100, 4 → 75, 5 → 60, 6 → 50).',
      '**1500 rule:** rate = 1500 ÷ number of small squares between two R waves. More precise for fast rates.',
      '**10-second rule:** count QRS complexes on the whole 10 s rhythm strip × 6. Use this for **irregular** rhythms.',
      'Normal adult resting rate **60–100/min**. Below 60 = bradycardia, above 100 = tachycardia.',
    ],
    criteria: [
      'Always calculate the **atrial** rate (P waves) and the **ventricular** rate (QRS) separately when they might differ (AV block, flutter, VT).',
      'A regular narrow-complex rate of almost exactly **150/min** should make you hunt for flutter waves (2:1 flutter).',
    ],
    advanced: [
      'Many guidelines now use 50–100/min as the normal resting range in adults (for example, the 2021 ESC pacing guideline treats a resting rate of 50–60 as normal in many people). Interpret in context: athletes and people on beta-blockers often run 45–55/min.',
      'Machine rates can be wrong with large T waves (double counting), artefact or bigeminy. Always check by eye.',
    ],
    quiz: [
      { id: 'rate-1', q: 'There are 4 large squares between consecutive R waves. The rate is about…', options: ['60/min', '75/min', '100/min', '150/min'], answer: 1, explain: '300 ÷ 4 = 75/min.' },
      { id: 'rate-2', q: 'The rhythm is irregularly irregular with 14 QRS complexes on a 10-second strip. Rate?', options: ['70/min', '84/min', '140/min', 'Cannot be calculated'], answer: 1, explain: '14 × 6 = 84/min. The 10-second method is the right one for irregular rhythms.' },
      { id: 'rate-3', q: 'Using the 1500 rule, an RR interval of 10 small squares gives…', options: ['100/min', '150/min', '200/min', '60/min'], answer: 1, explain: '1500 ÷ 10 = 150/min.' },
    ],
    sources: [{ label: 'Glikson M et al. 2021 ESC Guidelines on cardiac pacing and cardiac resynchronization therapy. Eur Heart J 2021;42:3427–520', url: 'https://doi.org/10.1093/eurheartj/ehab364' }],
    litfl: `${LITFL}/ecg-rate-interpretation/`,
  },
  {
    id: 'rhythm',
    module: 'foundations',
    title: 'Analysing the rhythm',
    summary: 'A five-question routine that identifies almost any rhythm.',
    minutes: 8,
    ecgs: [
      { label: 'Sinus', spec: { rhythm: 'nsr' }, mode: 'strip', leads: ['II'], caption: 'Sinus rhythm: regular, a P before every QRS, a QRS after every P.' },
      { label: 'Wenckebach', spec: { rhythm: 'mobitz1' }, mode: 'strip', leads: ['II'], caption: 'Apply the five questions here: are all P waves followed by a QRS? What happens to the PR?' },
      { label: 'AF', spec: { rhythm: 'af' }, mode: 'strip', leads: ['II', 'V1'], caption: 'No P waves and an irregularly irregular RR. The fibrillatory baseline is clearest in V1.' },
    ],
    essentials: [
      '1. **Rate**: slow, normal or fast?',
      '2. **Regularity**: regular, regularly irregular (a pattern), or irregularly irregular (no pattern)? Use the calipers to march out the RR intervals.',
      '3. **P waves**: present? Same shape? Upright in II?',
      '4. **P–QRS relationship**: a P before every QRS and a QRS after every P? Is the PR constant?',
      '5. **QRS width**: narrow (<120 ms, supraventricular) or broad (≥120 ms, ventricular origin or abnormal conduction)?',
    ],
    criteria: [
      '**Sinus rhythm**: P upright in I and II, inverted in aVR, one P per QRS, constant PR 120–200 ms.',
      'Irregularly irregular narrow rhythm without P waves → atrial fibrillation (unless proven otherwise).',
      'P waves at a faster rate than QRS complexes → some form of AV block (or atrial tachycardia/flutter with block).',
      'More QRS complexes than P waves → a junctional or ventricular rhythm is taking over (for example VT with AV dissociation).',
    ],
    advanced: [
      'Look for P waves in more than one lead (II and V1 are best) and hidden inside T waves: a "peaked" or notched T can conceal a P.',
      'Regularly irregular patterns (group beating) suggest Wenckebach block or bigeminy; irregularly irregular suggests AF, MAT or frequent multifocal ectopy.',
    ],
    quiz: [
      { id: 'rhy-1', q: 'Which lead pair is usually best for finding P waves?', options: ['I and aVL', 'II and V1', 'V5 and V6', 'aVR and aVL'], answer: 1, explain: 'The P wave vector points toward II, and V1 sits close to the right atrium.' },
      { id: 'rhy-2', q: 'Narrow QRS, irregularly irregular, no P waves. The most likely rhythm is…', options: ['Sinus arrhythmia', 'Atrial fibrillation', 'Mobitz I block', 'Junctional rhythm'], answer: 1, explain: 'AF is the classic irregularly irregular rhythm without organised atrial activity.' },
    ],
    sources: [{ label: 'Kligfield P et al. Circulation 2007;115:1306–24', url: 'https://doi.org/10.1161/CIRCULATIONAHA.106.180200' }],
    litfl: `${LITFL}/ecg-rhythm-evaluation/`,
  },
  {
    id: 'axis',
    module: 'foundations',
    title: 'The cardiac axis',
    summary: 'Work out the axis in 30 seconds, and see in 3D why it shifts.',
    minutes: 8,
    heart: true,
    heartLead: 'I',
    ecgs: [
      { label: 'Normal', spec: { rhythm: 'nsr', morph: { axis: 60 } }, mode: '12lead', caption: 'Normal axis (+60°): QRS positive in I and aVF.' },
      { label: 'Left axis', spec: { rhythm: 'nsr', morph: { fascicular: 'lafb' } }, mode: '12lead', caption: 'Left axis deviation (about −50°): positive in I, negative in II and aVF. Here caused by left anterior fascicular block.' },
      { label: 'Right axis', spec: { rhythm: 'nsr', morph: { axis: 115 } }, mode: '12lead', caption: 'Right axis deviation (about +115°): negative in I, positive in aVF.' },
    ],
    essentials: [
      'The axis is the average direction of ventricular depolarisation in the frontal plane. Normal is **−30° to +90°**.',
      '**Two-lead check (I and aVF):** if both are mainly positive, the axis is normal. If I is positive but aVF is negative, look at lead II: still positive means the axis lies between 0° and −30° (normal); negative means **left axis deviation**. If I is negative and aVF positive, the axis has swung **right**. If both are negative, the axis sits in the **northwest (extreme) quadrant**, −90° to ±180°.',
      'The 3D heart shows the main arrow (heart vector). Rotate it to see how the arrow\'s shadow on each lead decides whether the QRS points up or down.',
    ],
    criteria: [
      '**Isoelectric lead method:** find the limb lead where the QRS is equiphasic; the axis is at 90° to that lead, toward whichever perpendicular lead is positive.',
      'What pulls the axis **left** (beyond −30°), grouped by mechanism: conduction (left anterior fascicular block, the commonest isolated cause; LBBB; pacing from the RV apex; some accessory pathways), lost inferior muscle (old inferior infarct), extra left-ventricular mass (LVH) and metabolic upset (marked hyperkalaemia).',
      'What pulls the axis **right** (beyond +90°): extra right-ventricular mass or strain (RVH, chronic lung disease, acute PE), lost lateral muscle (lateral infarct), conduction (left posterior fascicular block), position (dextrocardia, swapped arm cables) and normal variation in children and slim young adults.',
    ],
    advanced: [
      'Many references use +90° as the upper limit, others +100° or +105°. A borderline axis on its own rarely matters; a change from a previous ECG often does.',
      'Surawicz 2009 criteria: LAFB needs a frontal axis between −45° and −90°, a qR pattern in aVL, rS complexes in the inferior leads and a QRS under 120 ms. LPFB (axis +90° to +180°, rS in I and aVL, qR inferiorly) is only diagnosed once RVH, lateral infarction and a vertical heart have been excluded.',
    ],
    quiz: [
      { id: 'axis-1', q: 'QRS positive in lead I and negative in aVF and lead II. The axis is…', options: ['Normal', 'Left axis deviation', 'Right axis deviation', 'Extreme axis'], answer: 1, explain: 'Negative in II as well as aVF places the axis beyond −30°.' },
      { id: 'axis-2', q: 'Which is a cause of right axis deviation?', options: ['Left anterior fascicular block', 'Inferior MI', 'Right ventricular hypertrophy', 'Ventricular pacing from the RV apex'], answer: 2, explain: 'A bigger right ventricle pulls the mean vector rightward.' },
      { id: 'axis-3', q: 'The QRS is equiphasic in lead aVL (−30°) and positive in lead II. The axis is about…', options: ['−30°', '+60°', '+150°', '−120°'], answer: 1, explain: 'Perpendicular to −30° is +60° or −120°; lead II (+60°) is positive, so +60°.' },
    ],
    sources: [
      { label: 'Surawicz B et al. AHA/ACCF/HRS recommendations for the standardization and interpretation of the ECG, part III: intraventricular conduction disturbances. Circulation 2009;119:e235–40', url: 'https://doi.org/10.1161/CIRCULATIONAHA.108.191095' },
      HANCOCK_2009,
    ],
    litfl: `${LITFL}/ecg-axis-interpretation/`,
  },
  {
    id: 'intervals',
    module: 'foundations',
    title: 'Waves and intervals: normal values',
    summary: 'P, PR, QRS, ST, T, QT and U: what to measure and what is normal.',
    minutes: 10,
    ecgs: [
      { label: 'Normal', spec: { rhythm: 'nsr' }, mode: 'strip', leads: ['II', 'V2'], caption: 'Reveal the findings, then measure PR, QRS and QT with the calipers.' },
      { label: 'Long QT', spec: { rhythm: 'nsr', morph: { qtcMs: 540 } }, mode: 'strip', leads: ['II', 'V2'], caption: 'Long QT: the T wave ends more than halfway to the next QRS.' },
      { label: 'Short PR + delta', spec: { rhythm: 'nsr', morph: { delta: true } }, mode: 'strip', leads: ['II', 'V2'], caption: 'Short PR with a slurred upstroke to the QRS (delta wave): pre-excitation.' },
    ],
    essentials: [
      '**P wave**: <120 ms wide and <2.5 mm tall in II.',
      '**PR interval** (start of P to start of QRS): **120–200 ms** (3–5 small squares).',
      '**QRS**: normally **<120 ms** (usually 70–110 ms).',
      '**ST segment**: normally level with the baseline (the TP or PR segment).',
      '**T wave**: same direction as the QRS in most leads; normally inverted in aVR and often in V1.',
      '**QTc**: normally **<450 ms in men, <460 ms in women**. Above **500 ms** = high risk of torsades.',
    ],
    criteria: [
      'Measure from QRS onset to the end of the T wave. Mark the end where a line drawn along the steepest part of the T-wave downslope crosses the baseline (the tangent method). Use the lead with the longest QT, often II or V5 (Postema 2014).',
      '**Bazett**: QTc = QT ÷ √RR (in seconds). Over-corrects at fast rates. **Fridericia**: QTc = QT ÷ ∛RR is more accurate at high or low rates.',
      'Quick check: at normal rates, a T wave that ends beyond halfway between two QRS complexes suggests a long QT.',
      'Short PR (<120 ms): pre-excitation (WPW), junctional or low atrial rhythm. Long PR (>200 ms): first-degree AV block.',
    ],
    advanced: [
      'A small U wave after the T wave, clearest in V2–V3, is often normal, particularly at slow rates. When it grows large compared with the T wave, think of low potassium, bradycardia or drug effects.',
      'Long QT has many acquired causes: QT-prolonging drugs (class IA and III antiarrhythmics, some antibiotics, antipsychotics, antiemetics, methadone) and low potassium, magnesium or calcium, as well as inherited channelopathies. Check each drug against a curated risk list such as CredibleMeds before prescribing (Drew 2010).',
    ],
    quiz: [
      { id: 'int-1', q: 'Normal PR interval in adults?', options: ['80–120 ms', '120–200 ms', '200–280 ms', '<350 ms'], answer: 1, explain: '120–200 ms, or 3–5 small squares.' },
      { id: 'int-2', q: 'QT 440 ms with RR 0.64 s (rate 94/min). Bazett QTc ≈', options: ['440 ms', '550 ms', '480 ms', '400 ms'], answer: 1, explain: '√0.64 = 0.8; 440 ÷ 0.8 = 550 ms. Very long. (Fridericia gives ~511 ms.)' },
      { id: 'int-3', q: 'Which QTc is the usual threshold for high risk of torsades?', options: ['>400 ms', '>440 ms', '>500 ms', '>600 ms'], answer: 2, explain: 'QTc >500 ms is associated with a markedly higher risk of torsades de pointes.' },
    ],
    sources: [
      { label: 'Rautaharju PM et al. AHA/ACCF/HRS recommendations, part IV: the ST segment, T and U waves, and the QT interval. Circulation 2009;119:e241–50', url: 'https://doi.org/10.1161/CIRCULATIONAHA.108.191096' },
      POSTEMA_2014,
      DREW_2010,
    ],
    litfl: `${LITFL}/qt-interval-ecg-library/`,
  },
];
