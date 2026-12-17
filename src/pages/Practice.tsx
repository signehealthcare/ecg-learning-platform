import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import EcgPaper from '../components/EcgPaper';
import Quiz from '../components/Quiz';
import { FindingCard } from '../components/RevealStrip';
import { EcgModel } from '../ecg/model';
import type { Finding } from '../ecg/types';
import { PRACTICE, TOPICS, topicById, type PracticeItem } from '../content';
import type { Question } from '../content/types';
import { actions, dueItems, useStore } from '../lib/store';

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const findQuestion = (id: string): { q: Question; topic: string } | null => {
  for (const t of TOPICS) { const q = t.quiz.find(x => x.id === id); if (q) return { q, topic: t.id }; }
  return null;
};

/** Difficulty 1 (obvious) to 5 (subtle), for filtering. Set by the authors; Signe to review. */
const DIFFICULTY: Record<string, number> = {
  'rx-nsr': 1, 'rx-sinusBrady': 1, 'rx-sinusTachy': 1, 'rx-vf': 1, 'rx-asystole': 1,
  'rx-sinusArrhythmia': 2, 'rx-af': 2, 'rx-flutter': 2, 'rx-svt': 2, 'rx-pvc': 2, 'rx-avb1': 2, 'rx-paced': 2,
  'rx-flutter4': 3, 'rx-pac': 3, 'rx-bigeminy': 3, 'rx-vt': 3, 'rx-torsades': 3, 'rx-chb': 3,
  'rx-aivr': 4, 'rx-mobitz1': 4, 'rx-mobitz2': 4, 'rx-junctional': 4,
  'rx-avb21': 5,
};
const diff = (p: PracticeItem) => DIFFICULTY[p.id] ?? 3;
const TARGET_CASES = 34; // Waechter 2019: about 34 cases to reach 75% accuracy
const TARGET_ACC = 0.75;

interface Filter { level: number; dx: string; deck: boolean }

function poolFor(f: Filter, deck: string[]): PracticeItem[] {
  return PRACTICE.filter(p => (f.level ? diff(p) === f.level : true) && (f.dx ? p.answer === f.dx : true) && (f.deck ? deck.includes(p.id) : true));
}

function pickItem(prefer: string[] = [], pool: PracticeItem[] = PRACTICE, not?: string): PracticeItem {
  const src = pool.length ? pool : PRACTICE;
  const due = src.filter(p => prefer.includes(p.id) && p.id !== not);
  if (due.length) return due[Math.floor(Math.random() * due.length)];
  const rest = src.filter(p => p.id !== not);
  const from = rest.length ? rest : src;
  return from[Math.floor(Math.random() * from.length)];
}

const makeModel = (item: PracticeItem) => {
  const seed = Math.floor(Math.random() * 1e6);
  const rate = item.spec.options?.rate;
  return new EcgModel({ ...item.spec, options: { ...item.spec.options, seed, ...(rate ? { rate: Math.round(rate * (0.9 + Math.random() * 0.2)) } : {}) } });
};

/** Wrong answer: show a typical example of what they picked beside this ECG, so the difference is visible. */
function Compare({ item, model, picked }: { item: PracticeItem; model: EcgModel; picked: string }) {
  const other = PRACTICE.find(p => p.answer === picked);
  const otherModel = useMemo(() => (other ? new EcgModel({ ...other.spec, options: { ...other.spec.options, seed: 7 } }) : null), [other]);
  if (!other || !otherModel) return null;
  return (
    <div className="compare">
      <div className="compare-col">
        <div className="eyebrow" style={{ color: 'var(--good)' }}>This ECG: {item.answer}</div>
        <EcgPaper model={model} leads={['II']} duration={6} rowMm={24} />
        <p className="small">{item.why}</p>
      </div>
      <div className="compare-col">
        <div className="eyebrow" style={{ color: 'var(--danger)' }}>What you chose: {picked} (typical)</div>
        <EcgPaper model={otherModel} leads={['II']} duration={6} rowMm={24} />
        <p className="small">{other.why}</p>
      </div>
    </div>
  );
}

function RhythmQuestion({ item, onNext }: { item: PracticeItem; onNext: () => void }) {
  const model = useMemo(() => makeModel(item), [item]);
  const options = useMemo(() => shuffle([item.answer, ...item.confusers]), [item]);
  const deck = useStore(s => s.deck);
  const [picked, setPicked] = useState<string | null>(null);
  const [sel, setSel] = useState<Finding | null>(null);
  const findings = useMemo(() => { model.ensure(10); return picked ? model.stream.findings.filter(f => f.callout) : []; }, [model, picked]);
  const choose = (o: string) => { if (picked) return; setPicked(o); actions.record(item.id, item.topic, o === item.answer); };
  const inDeck = deck.includes(item.id);
  return (
    <div>
      <div className="row" style={{ marginBottom: 8 }}>
        <p style={{ fontWeight: 600, margin: 0 }}>What is the rhythm?</p>
        <span className="diff" title="Difficulty">{[1, 2, 3, 4, 5].map(k => <i key={k} className={k <= diff(item) ? 'on' : ''} />)}<span className="tiny">Level {diff(item)}</span></span>
        <span className="spacer" />
        <button className={`btn sm ${inDeck ? 'starred' : ''}`} aria-pressed={inDeck} onClick={() => actions.toggleDeck(item.id)}>{inDeck ? '★ In my deck' : '☆ Save to deck'}</button>
      </div>
      <EcgPaper model={model} leads={item.leads} duration={10} findings={findings} selectedId={sel?.id} onSelect={setSel} calipers={!picked} />
      {picked && <FindingCard f={sel} />}
      <div className="grid grid-2" style={{ marginTop: 12, gap: 8 }}>
        {options.map((o, k) => (
          <button key={o} className={`quiz-opt ${picked && o === item.answer ? 'correct' : ''} ${picked === o && o !== item.answer ? 'wrong' : ''}`} disabled={!!picked} onClick={() => choose(o)} style={{ marginBottom: 0 }}><span className="opt-key">{String.fromCharCode(65 + k)}</span>{o}</button>
        ))}
      </div>
      {picked && (
        <div className={`callout ${picked === item.answer ? 'good' : 'danger'} pop`} style={{ marginTop: 12 }} aria-live="polite">
          <h4>{picked === item.answer ? 'Correct' : `It's ${item.answer}`}</h4>
          <div className="small">{item.why} The pointers on the strip show where. {topicById(item.topic) && <Link to={`/lesson/${item.topic}`}>Revise: {topicById(item.topic)!.title}</Link>}</div>
          {picked !== item.answer && <Compare item={item} model={model} picked={picked} />}
          <button className="btn sm primary" style={{ marginTop: 10 }} onClick={onNext}>Next ECG</button>
        </div>
      )}
    </div>
  );
}

function Filters({ f, setF, deckN }: { f: Filter; setF: (f: Filter) => void; deckN: number }) {
  const dxs = [...new Set(PRACTICE.map(p => p.answer))].sort();
  return (
    <div className="filters">
      <label className="small">Difficulty
        <select value={f.level} onChange={e => setF({ ...f, level: +e.target.value })}>
          <option value={0}>Any (random case)</option>
          {[1, 2, 3, 4, 5].map(k => <option key={k} value={k}>Level {k}{k === 1 ? ': obvious' : k === 5 ? ': subtle' : ''} ({PRACTICE.filter(p => diff(p) === k).length})</option>)}
        </select>
      </label>
      <label className="small">Diagnosis
        <select value={f.dx} onChange={e => setF({ ...f, dx: e.target.value })}>
          <option value="">All diagnoses, mixed</option>
          {dxs.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
      </label>
      <button className={`btn sm ${f.deck ? 'starred' : ''}`} aria-pressed={f.deck} disabled={!deckN && !f.deck} onClick={() => setF({ ...f, deck: !f.deck })}>★ My deck ({deckN})</button>
    </div>
  );
}

function TargetBar() {
  const attempts = useStore(s => s.attempts);
  const rx = attempts.filter(a => a.item.startsWith('rx-'));
  const last = rx.slice(-20);
  const acc = last.length ? last.filter(a => a.correct).length / last.length : 0;
  return (
    <div className="target">
      <div>
        <div className="tiny">ECGs read</div>
        <div className="target-n">{rx.length}<span className="tiny"> / {TARGET_CASES}</span></div>
        <div className="progress" style={{ width: 140 }}><i style={{ width: `${Math.min(1, rx.length / TARGET_CASES) * 100}%` }} /></div>
      </div>
      <div>
        <div className="tiny">Recent accuracy</div>
        <div className="target-n" style={{ color: acc >= TARGET_ACC ? 'var(--good)' : undefined }}>{last.length ? Math.round(acc * 100) : '–'}%<span className="tiny"> target {TARGET_ACC * 100}%</span></div>
      </div>
      <p className="tiny" style={{ flex: '1 1 220px', margin: 0 }}>In a large online study, learners reached about 75% accuracy after roughly 34 practice ECGs with feedback (Waechter 2019). Aim for that, then keep going.</p>
    </div>
  );
}

function MeasureIt() {
  const make = () => {
    const kinds = [
      { what: 'PR interval', unit: 'ms', spec: () => { const pr = 120 + Math.round(Math.random() * 22) * 10; return { spec: { rhythm: (pr > 200 ? 'avb1' : 'nsr') as 'avb1' | 'nsr', options: { prMs: pr, rate: 60 + Math.round(Math.random() * 30) } }, value: pr, tol: 25 }; } },
      { what: 'heart rate', unit: '/min', spec: () => { const r = 45 + Math.round(Math.random() * 90); return { spec: { rhythm: 'nsr' as const, options: { rate: r } }, value: r, tol: Math.max(4, r * 0.07) }; } },
      { what: 'QRS duration', unit: 'ms', spec: () => { const pick = Math.random(); const m = pick < 0.33 ? { qrsMs: 90 } : pick < 0.66 ? { bbb: 'rbbb' as const, qrsMs: 130 } : { bbb: 'lbbb' as const, qrsMs: 150 }; return { spec: { rhythm: 'nsr' as const, morph: m }, value: m.qrsMs, tol: 25 }; } },
    ];
    const k = kinds[Math.floor(Math.random() * kinds.length)];
    const s = k.spec();
    return { ...k, ...s, model: new EcgModel({ ...s.spec, noise: 0.003 }) };
  };
  const [q, setQ] = useState(make);
  const [ans, setAns] = useState('');
  const [result, setResult] = useState<null | boolean>(null);
  const check = () => { const v = parseFloat(ans); const ok = Math.abs(v - q.value) <= q.tol; setResult(ok); actions.record('measure:' + q.what, 'intervals', ok); };
  return (
    <div>
      <p style={{ fontWeight: 600 }}>Use the calipers to measure the <u>{q.what}</u>.</p>
      <EcgPaper model={q.model} leads={['II']} duration={10} calipers />
      <div className="row" style={{ marginTop: 12 }}>
        <input type="number" inputMode="decimal" value={ans} onChange={e => setAns(e.target.value)} placeholder={q.unit} aria-label={`Your answer in ${q.unit}`} style={{ width: 140 }} />
        <span className="muted">{q.unit}</span>
        <button className="btn primary" onClick={check} disabled={!ans || result !== null}>Check</button>
        {result !== null && <button className="btn" onClick={() => { setQ(make()); setAns(''); setResult(null); }}>Next</button>}
      </div>
      {result !== null && <div className={`callout ${result ? 'good' : 'danger'}`} style={{ marginTop: 10 }}><h4>{result ? 'Within range' : 'Not quite'}</h4><div className="small">The answer is about {Math.round(q.value)} {q.unit}{q.what === 'heart rate' ? ' (300 ÷ large squares per RR, or 1500 ÷ small squares)' : ''}. Accepted range ±{Math.round(q.tol)} {q.unit}.</div></div>}
    </div>
  );
}

function LearningCurve() {
  const attempts = useStore(s => s.attempts);
  const done = useStore(s => s.done);
  if (attempts.length < 3) return <p className="muted">Answer a few questions and your learning curve will appear here.</p>;
  const W = 600, H = 160, win = 10;
  const pts = attempts.map((_, i) => { const a = attempts.slice(Math.max(0, i - win + 1), i + 1); return a.filter(x => x.correct).length / a.length; });
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${(i / Math.max(1, pts.length - 1)) * W} ${H - p * H}`).join('');
  const byTopic = new Map<string, { n: number; c: number }>();
  attempts.forEach(a => { const t = byTopic.get(a.topic) ?? { n: 0, c: 0 }; t.n++; if (a.correct) t.c++; byTopic.set(a.topic, t); });
  return (
    <div className="stack">
      <div>
        <h3>Accuracy over time (rolling {win})</h3>
        <svg viewBox={`-30 -10 ${W + 40} ${H + 30}`} style={{ width: '100%', maxWidth: 680 }} role="img" aria-label={`Learning curve over ${attempts.length} answers. Latest rolling accuracy ${Math.round(pts[pts.length - 1] * 100)}%.`}>
          {[0, 0.5, 1].map(v => <g key={v}><line x1={0} x2={W} y1={H - v * H} y2={H - v * H} stroke="var(--line)" /><text x={-6} y={H - v * H + 4} fontSize="11" textAnchor="end" fill="var(--ink-3)">{v * 100}%</text></g>)}
          <line x1={0} x2={W} y1={H - TARGET_ACC * H} y2={H - TARGET_ACC * H} stroke="var(--good)" strokeDasharray="5 4" />
          <text x={W} y={H - TARGET_ACC * H - 5} fontSize="11" textAnchor="end" fill="var(--good)">target 75%</text>
          <path d={d} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round" />
          <text x={W} y={H + 18} fontSize="11" textAnchor="end" fill="var(--ink-3)">{attempts.length} answers</text>
        </svg>
      </div>
      <div>
        <h3>By topic</h3>
        <table className="simple"><thead><tr><th>Topic</th><th>Answers</th><th>Accuracy</th></tr></thead><tbody>
          {[...byTopic.entries()].sort((a, b) => a[1].c / a[1].n - b[1].c / b[1].n).map(([t, v]) => (
            <tr key={t}><td>{topicById(t)?.title ?? t}</td><td>{v.n}</td><td><span className={`pill ${v.c / v.n >= 0.8 ? 'good' : v.c / v.n >= 0.5 ? 'warn' : 'danger'}`}>{Math.round((v.c / v.n) * 100)}%</span></td></tr>
          ))}
        </tbody></table>
        <p className="tiny">Weakest topics are listed first. Completed topics: {Object.keys(done).length} of {TOPICS.length}.</p>
      </div>
      <button className="btn sm" onClick={() => { if (confirm('Clear all your progress on this device?')) actions.reset(); }}>Reset my progress</button>
    </div>
  );
}

export default function Practice() {
  const review = useStore(s => s.review);
  const due = useMemo(() => dueItems(), [review]);
  const deck = useStore(s => s.deck);
  const [tab, setTab] = useState<'mixed' | 'review' | 'measure' | 'progress'>('mixed');
  const [f, setFState] = useState<Filter>({ level: 0, dx: '', deck: false });
  const [item, setItem] = useState(() => pickItem());
  const [n, setN] = useState(0);
  const dueQ = due.filter(d => d.startsWith('q:')).map(d => findQuestion(d.slice(2))).filter(Boolean) as { q: Question; topic: string }[];
  const dueRx = due.filter(d => d.startsWith('rx-'));
  const setF = (nf: Filter) => { setFState(nf); setItem(pickItem([], poolFor(nf, deck))); setN(n + 1); };

  return (
    <div className="stack">
      <div>
        <h1>Practice</h1>
        <p className="muted" style={{ maxWidth: 760 }}>Mixed practice works better than practising one diagnosis at a time, and short spaced reviews stop you forgetting. Everything you answer feeds your review queue.</p>
      </div>
      <div className="seg" role="tablist">
        <button aria-pressed={tab === 'mixed'} onClick={() => setTab('mixed')}>Rhythm practice</button>
        <button aria-pressed={tab === 'review'} onClick={() => setTab('review')}>Review due ({due.length})</button>
        <button aria-pressed={tab === 'measure'} onClick={() => setTab('measure')}>Measure it</button>
        <button aria-pressed={tab === 'progress'} onClick={() => setTab('progress')}>My progress</button>
      </div>
      <div className="card">
        {tab === 'mixed' && <>
          <TargetBar />
          <Filters f={f} setF={setF} deckN={deck.length} />
          <RhythmQuestion key={n} item={item} onNext={() => { setItem(pickItem(dueRx, poolFor(f, deck), poolFor(f, deck).length > 1 ? item.id : undefined)); setN(n + 1); }} />
        </>}
        {tab === 'review' && (due.length === 0 ? <p className="muted">Nothing due right now. Come back later, or do some mixed practice.</p> : (
          <div className="stack">
            {dueRx.length > 0 && <div><h3>Rhythms to review ({dueRx.length})</h3><RhythmQuestion key={'r' + n} item={PRACTICE.find(p => p.id === dueRx[0]) ?? pickItem()} onNext={() => setN(n + 1)} /></div>}
            {dueQ.length > 0 && <div><h3>Questions to review ({dueQ.length})</h3><Quiz key={dueQ.map(x => x.q.id).join()} questions={dueQ.slice(0, 5).map(x => x.q)} topic={dueQ[0].topic} /></div>}
          </div>
        ))}
        {tab === 'measure' && <MeasureIt />}
        {tab === 'progress' && <LearningCurve />}
      </div>
    </div>
  );
}
