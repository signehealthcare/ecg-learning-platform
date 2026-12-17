import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import EcgPaper from '../components/EcgPaper';
import LiveMonitor from '../components/LiveMonitor';
import { Md, useModel } from '../components/ui';
import { PRACTICE, topicById, type PracticeItem } from '../content';
import type { EcgSpec } from '../ecg/model';
import { EcgModel } from '../ecg/model';
import { actions } from '../lib/store';
import { Clock } from '../lib/clock';

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/* ------------------------------------------------------------------ */
/* Triage round: is this rhythm an emergency? Speed and accuracy.      */
/* ------------------------------------------------------------------ */
type Tri = 'now' | 'soon' | 'routine';
const TRI_LABEL: Record<Tri, string> = { now: 'Act now', soon: 'Urgent review', routine: 'Routine' };
// The rhythm alone, in an adult who looks well at first glance. Clinical review pending (Signe).
const TRIAGE: Record<string, { c: Tri; why: string }> = {
  'rx-vf': { c: 'now', why: 'Cardiac arrest rhythm: start CPR and defibrillate.' },
  'rx-vt': { c: 'now', why: 'Broad-complex tachycardia: treat as VT, check for a pulse and adverse features now.' },
  'rx-torsades': { c: 'now', why: 'Polymorphic VT with long QT: can degenerate to VF. Magnesium, correct the cause, defibrillate if pulseless.' },
  'rx-asystole': { c: 'now', why: 'Check leads and gain, then treat as cardiac arrest (non-shockable).' },
  'rx-chb': { c: 'now', why: 'Complete heart block risks asystole. Assess adverse features; prepare atropine and pacing.' },
  'rx-mobitz2': { c: 'soon', why: 'High risk of progressing to complete heart block. Monitor and arrange pacing assessment.' },
  'rx-avb21': { c: 'soon', why: 'Cannot tell Mobitz I from II, so treat as high risk until proven otherwise.' },
  'rx-svt': { c: 'soon', why: 'Usually stable: vagal manoeuvres then adenosine. Becomes "act now" if there are adverse features.' },
  'rx-af': { c: 'soon', why: 'Needs rate or rhythm control and a stroke-risk decision. Urgent if fast, new, or with adverse features.' },
  'rx-flutter': { c: 'soon', why: 'A regular rate of 150 should make you look for flutter. Rate control and anticoagulation decision.' },
  'rx-flutter4': { c: 'soon', why: 'Flutter with controlled rate, but it still needs an anticoagulation decision.' },
  'rx-sinusTachy': { c: 'soon', why: 'The rhythm is fine; the cause (sepsis, bleeding, PE, pain) may not be.' },
  'rx-junctional': { c: 'soon', why: 'Look for a cause: drugs (digoxin, beta-blockers), ischaemia, sinus node disease.' },
  'rx-nsr': { c: 'routine', why: 'Normal rhythm.' },
  'rx-sinusBrady': { c: 'routine', why: 'Common and benign in fit people and during sleep. Act only if symptomatic.' },
  'rx-sinusArrhythmia': { c: 'routine', why: 'Normal variation with breathing.' },
  'rx-pac': { c: 'routine', why: 'Usually benign.' },
  'rx-pvc': { c: 'routine', why: 'Usually benign in a normal heart. Frequent or complex ectopy needs outpatient work-up.' },
  'rx-bigeminy': { c: 'routine', why: 'Usually benign; check electrolytes and drugs if new.' },
  'rx-avb1': { c: 'routine', why: 'Benign on its own. Note it and check drugs.' },
  'rx-mobitz1': { c: 'routine', why: 'Usually AV-nodal and benign, especially in sleep or athletes. Urgent only with symptoms or acute MI.' },
  'rx-paced': { c: 'routine', why: 'Normal paced rhythm with capture after every spike.' },
  'rx-aivr': { c: 'routine', why: 'Typical after reperfusion and usually self-limiting. Do not suppress it.' },
};
const SECONDS = 12;

function TriageRound() {
  const [round, setRound] = useState<PracticeItem[] | null>(null);
  const [i, setI] = useState(0);
  const [res, setRes] = useState<{ id: string; pick: Tri | null; ms: number }[]>([]);
  const [left, setLeft] = useState(SECONDS);
  const started = useRef(0);
  const item = round?.[i];
  const model = useMemo(() => (item ? new EcgModel({ ...item.spec, options: { ...item.spec.options, seed: Math.floor(Math.random() * 1e6) } }) : null), [item]);

  useEffect(() => {
    if (!item) return;
    started.current = performance.now(); setLeft(SECONDS);
    const id = setInterval(() => {
      const l = SECONDS - (performance.now() - started.current) / 1000;
      setLeft(Math.max(0, l));
      if (l <= 0) { clearInterval(id); answer(null); }
    }, 100);
    return () => clearInterval(id);
  }, [item]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (pick: Tri | null) => {
    if (!round) return;
    setRes(r => (r.length > i ? r : [...r, { id: round[i].id, pick, ms: performance.now() - started.current }]));
    setI(k => k + 1);
  };
  const start = () => {
    const pool = PRACTICE.filter(p => TRIAGE[p.id]);
    const now = shuffle(pool.filter(p => TRIAGE[p.id].c === 'now')).slice(0, 3);
    setRound(shuffle([...now, ...shuffle(pool.filter(p => !now.includes(p))).slice(0, 5)]));
    setI(0); setRes([]);
  };

  if (!round) return (
    <div className="stack">
      <p className="lede" style={{ margin: 0 }}>Eight strips, {SECONDS} seconds each. Decide how fast this patient needs you: <strong>act now</strong>, <strong>urgent review</strong> or <strong>routine</strong>. This is the first call you make when a nurse hands you an ECG.</p>
      <div><button className="btn primary" onClick={start}>Start the round</button></div>
    </div>
  );

  if (!item) {
    const ok = res.filter(r => r.pick === TRIAGE[r.id].c).length;
    const missedNow = res.filter(r => TRIAGE[r.id].c === 'now' && r.pick !== 'now').length;
    const avg = res.reduce((a, r) => a + r.ms, 0) / res.length / 1000;
    return (
      <div className="stack">
        <div className="row">
          <div className="ring good" style={{ ['--p' as string]: ok / res.length, width: 110, height: 110, margin: 0 }}><span style={{ fontSize: '1.4rem' }}>{ok}/{res.length}</span></div>
          <div>
            <h2 style={{ margin: 0 }}>{missedNow ? `You under-called ${missedNow} emergenc${missedNow > 1 ? 'ies' : 'y'}` : ok === res.length ? 'Perfect triage' : 'No emergencies missed'}</h2>
            <p className="small muted" style={{ margin: '4px 0 0' }}>Average decision time {avg.toFixed(1)} s. Missing an "act now" rhythm matters far more than over-calling a routine one.</p>
          </div>
        </div>
        <table className="simple">
          <thead><tr><th>Rhythm</th><th>You said</th><th>Answer</th><th>Why</th></tr></thead>
          <tbody>{res.map((r, k) => { const p = PRACTICE.find(x => x.id === r.id)!; const t = TRIAGE[r.id]; const good = r.pick === t.c; return (
            <tr key={k}><td>{p.answer}</td><td><span className={`pill ${good ? 'good' : t.c === 'now' ? 'danger' : 'warn'}`}>{r.pick ? TRI_LABEL[r.pick] : 'Timed out'}</span></td><td>{TRI_LABEL[t.c]}</td><td className="small">{t.why}</td></tr>); })}</tbody>
        </table>
        <div className="row"><button className="btn primary" onClick={start}>Another round</button></div>
      </div>
    );
  }

  return (
    <div>
      <div className="row" style={{ marginBottom: 10 }}>
        <span className="small muted">Strip {i + 1} of {round.length}</span>
        <span className="spacer" />
        <div className={`timer ${left < 4 ? 'low' : ''}`} style={{ ['--p' as string]: left / SECONDS }}><span>{Math.ceil(left)}</span></div>
      </div>
      {model && <EcgPaper key={i} model={model} leads={['II']} duration={8} />}
      <div className="tri-buttons">
        {(['now', 'soon', 'routine'] as Tri[]).map(t => <button key={t} className={`tri tri-${t}`} onClick={() => answer(t)}>{TRI_LABEL[t]}</button>)}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ECG of the week                                                      */
/* ------------------------------------------------------------------ */
function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { year: t.getUTCFullYear(), week: Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7) };
}

function EcgOfTheWeek() {
  const { year, week } = isoWeek();
  const pool = PRACTICE.filter(p => !['rx-nsr', 'rx-asystole'].includes(p.id));
  const item = pool[(year * 53 + week) % pool.length];
  const spec: EcgSpec = { ...item.spec, options: { ...item.spec.options, seed: year * 100 + week } };
  const model = useModel(spec);
  const options = useMemo(() => shuffle([item.answer, ...item.confusers]), [item]);
  const [pick, setPick] = useState<string | null>(null);
  const topic = topicById(item.topic);
  return (
    <div className="stack">
      <div className="row"><span className="pill accent">Week {week}, {year}</span><span className="small muted">A new ECG every Monday. Same one for everyone, so you can discuss it with your team.</span></div>
      <EcgPaper model={model} leads={item.leads} duration={10} calipers={!pick} />
      <div className="grid grid-2" style={{ gap: 8 }}>
        {options.map((o, k) => <button key={o} className={`quiz-opt ${pick && o === item.answer ? 'correct' : ''} ${pick === o && o !== item.answer ? 'wrong' : ''}`} disabled={!!pick} style={{ marginBottom: 0 }} onClick={() => { setPick(o); actions.record(item.id, item.topic, o === item.answer); }}><span className="opt-key">{String.fromCharCode(65 + k)}</span>{o}</button>)}
      </div>
      {pick && (
        <div className="callout pop">
          <h4>Discussion: {item.answer}</h4>
          <p className="small" style={{ margin: '0 0 6px' }}>{item.why}</p>
          {topic && <p className="small" style={{ margin: 0 }}>Talking points for your team: {topic.essentials.slice(0, 2).map((e, k) => <span key={k}><Md text={e} /> </span>)}</p>}
          {topic && <Link className="btn sm" style={{ marginTop: 10 }} to={`/lesson/${topic.id}`}>Lesson: {topic.title}</Link>}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bedside monitor challenge                                            */
/* ------------------------------------------------------------------ */
interface Stage { spec: EcgSpec; hr?: string; bp: string; spo2: string; rr: string; story: string; q: string; options: string[]; answer: number; explain: string; alarm?: boolean }
interface Scenario { id: string; title: string; patient: string; stages: Stage[]; source: string }

const SCENARIOS: Scenario[] = [
  {
    id: 'svt', title: 'Palpitations in the emergency department', patient: '28-year-old, sudden pounding palpitations for 40 minutes.',
    source: 'ERC 2021 Adult ALS (tachycardia algorithm); ESC 2019 SVT guidelines. AHA uses adenosine 6 mg then 12 mg.',
    stages: [
      { spec: { rhythm: 'svt' }, bp: '118/76', spo2: '98', rr: '18', story: 'She is alert, talking in full sentences, no chest pain, warm peripheries.', q: 'What do you do first?', options: ['Modified Valsalva manoeuvre', 'Synchronised cardioversion', 'Amiodarone 300 mg IV', 'Oral verapamil and discharge'], answer: 0, explain: 'Regular narrow-complex tachycardia with **no adverse features** (no shock, syncope, ischaemia or heart failure). Start with a vagal manoeuvre: the modified Valsalva (strain, then lie flat with legs raised) works far more often than the standard one.' },
      { spec: { rhythm: 'svt' }, bp: '116/74', spo2: '98', rr: '18', story: 'No change after two good attempts at the modified Valsalva.', q: 'Next step?', options: ['Adenosine 6 mg rapid IV bolus with a flush, then 12 mg, then 18 mg if needed', 'Metoprolol IV before trying adenosine', 'Defibrillate at 150 J', 'Wait and repeat the ECG in an hour'], answer: 0, explain: 'Give **adenosine** into a large proximal vein as a rapid bolus followed by a saline flush, with the ECG recording. Warn the patient about the brief, unpleasant sensation. ERC: 6, then 12, then 18 mg. Record the strip: the termination, or unmasked flutter waves, is diagnostic.' },
      { spec: { rhythm: 'svt' }, bp: '78/42', spo2: '95', rr: '24', alarm: true, story: 'Adenosine has not worked. She is now grey, sweaty and confused.', q: 'What now?', options: ['Synchronised DC cardioversion under sedation, up to 3 attempts', 'Adenosine 24 mg', 'Unsynchronised shock 360 J', 'IV fluids and reassess in 30 minutes'], answer: 0, explain: 'Shock and reduced consciousness are **adverse features**. The patient is unstable, so give a **synchronised** shock under sedation or anaesthesia, up to three attempts. Unsynchronised shocks are for VF and pulseless VT.' },
    ],
  },
  {
    id: 'arrest', title: 'Chest pain on the ward', patient: '64-year-old man with central chest pain for 30 minutes, sweating.',
    source: 'ESC 2023 ACS guidelines; ERC 2021 Adult ALS. Clinical review pending.',
    stages: [
      { spec: { rhythm: 'nsr', options: { rate: 92 }, morph: { stTerritory: 'inferior', stMv: 0.25 } }, bp: '128/80', spo2: '96', rr: '20', story: 'The monitor (lead II) shows ST elevation. A 12-lead confirms ST elevation in II, III and aVF with reciprocal depression in aVL.', q: 'What do you do?', options: ['Activate the primary PCI pathway now', 'Send a troponin and repeat the ECG in an hour', 'Give GTN and reassess before deciding', 'Arrange a CT aortogram first'], answer: 0, explain: 'This is an **inferior STEMI**. Activate primary PCI: the ESC target is wire crossing within 120 minutes of diagnosis (fibrinolysis if that is not possible). Do not wait for troponin. Give aspirin, and check right-sided leads (V4R) for RV involvement before giving nitrates.' },
      { spec: { rhythm: 'vf' }, hr: '---', bp: '—', spo2: '—', rr: '—', alarm: true, story: 'He suddenly becomes unresponsive. No breathing, no pulse. The defibrillator pads are on.', q: 'First action?', options: ['Shock as soon as possible, then 2 minutes of CPR without a rhythm check', 'Check for a carotid pulse for 30 seconds', 'Give adrenaline 1 mg IV first', 'Synchronised shock at 100 J'], answer: 0, explain: '**VF arrest**: shockable. Deliver one shock as soon as possible, then resume CPR immediately for 2 minutes before the next rhythm check. Minimise pauses in compressions.' },
      { spec: { rhythm: 'vf' }, hr: '---', bp: '—', spo2: '—', rr: '—', alarm: true, story: 'Still VF after the third shock. High-quality CPR continues and IV access is in.', q: 'Which drugs now?', options: ['Adrenaline 1 mg and amiodarone 300 mg IV', 'Amiodarone only, adrenaline is not used in VF', 'Lidocaine 100 mg before any further shocks', 'Atropine 3 mg'], answer: 0, explain: 'ERC: after the **third shock**, give **adrenaline 1 mg** (then every 3–5 minutes) and **amiodarone 300 mg** (a further 150 mg after the fifth shock). Keep looking for reversible causes (4 Hs and 4 Ts); here the cause is the coronary occlusion.' },
      { spec: { rhythm: 'nsr', options: { rate: 104 }, morph: { stTerritory: 'inferior', stMv: 0.3 } }, bp: '96/60', spo2: '94', rr: '16', story: 'Return of spontaneous circulation after the fourth shock. The ST elevation persists.', q: 'What next?', options: ['Immediate coronary angiography', 'CT head first', 'Wait 24 hours for neurological prognosis', 'Fibrinolysis is now contraindicated, so medical management only'], answer: 0, explain: 'After resuscitation with **ST elevation**, go for **immediate coronary angiography**. Meanwhile: target SpO₂ 94–98%, avoid hypotension, and plan temperature control.' },
    ],
  },
  {
    id: 'brady', title: 'Dizzy on the medical ward', patient: '79-year-old woman, light-headed when standing, one near-faint today.',
    source: 'ERC 2021 Adult ALS (bradycardia algorithm). AHA uses atropine 1 mg.',
    stages: [
      { spec: { rhythm: 'chb' }, bp: '82/50', spo2: '96', rr: '18', alarm: true, story: 'She is pale and drowsy. The atrial rate is about 80/min and the ventricular rate about 38/min, with no relationship between them.', q: 'What is your first treatment?', options: ['Atropine 500 micrograms IV, repeat up to 3 mg', 'Adenosine 6 mg IV', 'Amiodarone 300 mg IV', 'Observe: complete heart block is usually benign'], answer: 0, explain: '**Complete heart block** with **adverse features** (shock, reduced consciousness). ERC: atropine 500 micrograms IV, repeated to a maximum of 3 mg. It often fails in infranodal block, so get pacing ready at the same time.' },
      { spec: { rhythm: 'chb' }, bp: '78/46', spo2: '95', rr: '20', alarm: true, story: 'No response to 3 mg of atropine.', q: 'Next?', options: ['Transcutaneous pacing (or an adrenaline infusion) and call for transvenous pacing', 'More atropine, up to 6 mg', 'Synchronised cardioversion', 'Give a beta-blocker'], answer: 0, explain: 'Start **transcutaneous pacing** with analgesia and sedation, check for mechanical capture (a pulse at the paced rate), or bridge with an **adrenaline infusion** 2–10 micrograms/min. Arrange **transvenous pacing** and look for reversible causes: drugs, hyperkalaemia, inferior MI.' },
    ],
  },
];

function Vitals({ s }: { s: Stage }) {
  return (
    <div className="vitals">
      <div className="v-bp"><span className="lbl">NIBP</span><b>{s.bp}</b><span className="lbl">mmHg</span></div>
      <div className="v-spo2"><span className="lbl">SpO₂</span><b>{s.spo2}</b><span className="lbl">%</span></div>
      <div className="v-rr"><span className="lbl">RESP</span><b>{s.rr}</b><span className="lbl">/min</span></div>
    </div>
  );
}

function BedsideChallenge() {
  const [sc, setSc] = useState<Scenario | null>(null);
  const [k, setK] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const stage = sc?.stages[k];
  const model = useMemo(() => (stage ? new EcgModel({ ...stage.spec, noise: 0.01 }) : null), [stage]);
  const clock = useMemo(() => new Clock(), [stage]); // eslint-disable-line react-hooks/exhaustive-deps
  const opts = useMemo(() => (stage ? shuffle(stage.options.map((o, i) => ({ o, i }))) : []), [stage]);

  if (!sc) return (
    <div className="stack">
      <p className="lede" style={{ margin: 0 }}>A live monitor, a patient, and decisions as the rhythm changes. Management follows the ERC algorithms, with AHA differences noted.</p>
      <div className="grid grid-3">
        {SCENARIOS.map(s => (
          <button key={s.id} className="scenario" onClick={() => { setSc(s); setK(0); setPick(null); setScore(0); }}>
            <b>{s.title}</b><span className="small muted">{s.patient}</span><span className="tiny">{s.stages.length} decisions</span>
          </button>
        ))}
      </div>
    </div>
  );

  if (!stage) return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>{sc.title}: {score} of {sc.stages.length} decisions right</h2>
      <p className="small muted">Follows: {sc.source}</p>
      <div className="row"><button className="btn primary" onClick={() => setSc(null)}>Choose another patient</button><button className="btn" onClick={() => { setK(0); setPick(null); setScore(0); }}>Replay</button></div>
    </div>
  );

  return (
    <div className="stack">
      <div className="row"><b>{sc.title}</b><span className="small muted">{sc.patient}</span><span className="spacer" /><span className="tiny">Decision {k + 1} of {sc.stages.length}</span></div>
      <div className={`bedside ${stage.alarm ? 'alarm' : ''}`}>
        {model && <LiveMonitor key={k} model={model} clock={clock} pointers={false} height={180} />}
        <Vitals s={stage} />
      </div>
      <p style={{ margin: 0 }}>{stage.story}</p>
      <h3 style={{ margin: 0 }}>{stage.q}</h3>
      <div>
        {opts.map(({ o, i }, n) => <button key={i} className={`quiz-opt ${pick !== null && i === stage.answer ? 'correct' : ''} ${pick === i && i !== stage.answer ? 'wrong' : ''}`} disabled={pick !== null} onClick={() => { setPick(i); if (i === stage.answer) setScore(score + 1); }}><span className="opt-key">{String.fromCharCode(65 + n)}</span>{o}</button>)}
      </div>
      {pick !== null && (
        <div className={`callout ${pick === stage.answer ? 'good' : 'danger'} pop`}>
          <h4>{pick === stage.answer ? 'Right call' : 'Not this time'}</h4>
          <div className="small"><Md text={stage.explain} /></div>
          <button className="btn sm primary" style={{ marginTop: 10 }} onClick={() => { setK(k + 1); setPick(null); }}>{k + 1 < sc.stages.length ? 'Continue' : 'Finish'}</button>
        </div>
      )}
    </div>
  );
}

export default function Challenge() {
  const [tab, setTab] = useState<'bedside' | 'triage' | 'week'>('bedside');
  return (
    <div className="stack">
      <header>
        <div className="eyebrow">Challenges</div>
        <h1>Make the call</h1>
        <p className="lede">Reading an ECG is only half the job. These put you at the bedside: decide what it means and what to do, against the clock.</p>
      </header>
      <div className="seg" role="tablist">
        <button aria-pressed={tab === 'bedside'} onClick={() => setTab('bedside')}>Bedside monitor</button>
        <button aria-pressed={tab === 'triage'} onClick={() => setTab('triage')}>Triage round</button>
        <button aria-pressed={tab === 'week'} onClick={() => setTab('week')}>ECG of the week</button>
      </div>
      <section className="card">
        {tab === 'bedside' && <BedsideChallenge />}
        {tab === 'triage' && <TriageRound />}
        {tab === 'week' && <EcgOfTheWeek />}
      </section>
      <p className="tiny">Scenarios are for education only and are awaiting clinical sign-off.</p>
    </div>
  );
}
