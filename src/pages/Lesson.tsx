import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import RevealStrip from '../components/RevealStrip';
import { LinkedView, Md, useModel } from '../components/ui';
import { MODULES, TOPICS, topicById, topicReview } from '../content';
import { STATUS_LABEL } from '../content/review';
import type { Question, Topic } from '../content/types';
import { actions, useStore, type Level } from '../lib/store';

/** A lesson is the topic broken into one idea per screen, with questions woven in (retrieval while learning). */
type Step =
  | { kind: 'intro' }
  | { kind: 'idea'; text: string; n: number }
  | { kind: 'list'; title: string; items: string[]; tone?: 'clinical' | 'mgmt'; source?: string }
  | { kind: 'pearl'; text: string }
  | { kind: 'q'; q: Question; n: number }
  | { kind: 'result' };

const MASTERY = 0.8;

function buildSteps(t: Topic, level: Level | null): Step[] {
  const steps: Step[] = [{ kind: 'intro' }];
  const qs = [...t.quiz];
  let qn = 0;
  t.essentials.forEach((text, i) => {
    steps.push({ kind: 'idea', text, n: i + 1 });
    // a question after every second idea, while the idea is fresh
    if (i % 2 === 1 && qs.length > 1) steps.push({ kind: 'q', q: qs.shift()!, n: ++qn });
  });
  const lv = level ?? 'foundation';
  if (t.criteria && lv !== 'foundation') steps.push({ kind: 'list', title: 'Key criteria', items: t.criteria, tone: 'clinical' });
  if (t.mimics && lv !== 'foundation') steps.push({ kind: 'list', title: 'Mimics to exclude', items: t.mimics, tone: 'clinical' });
  if (t.management) steps.push({ kind: 'list', title: 'Management', items: t.management.points, tone: 'mgmt', source: t.management.source });
  if (t.pearls?.[0]) steps.push({ kind: 'pearl', text: t.pearls[0] });
  qs.forEach(q => steps.push({ kind: 'q', q, n: ++qn }));
  steps.push({ kind: 'result' });
  return steps;
}

function Visual({ t }: { t: Topic }) {
  const [tab, setTab] = useState<'ecg' | 'heart'>('ecg');
  const v = t.ecgs[0];
  const model = useModel(v.spec);
  return (
    <div className="lesson-visual card">
      {t.heart && (
        <div className="seg" role="tablist" style={{ marginBottom: 10 }}>
          <button role="tab" aria-pressed={tab === 'ecg'} onClick={() => setTab('ecg')}>ECG</button>
          <button role="tab" aria-pressed={tab === 'heart'} onClick={() => setTab('heart')}>Heart and ECG together</button>
        </div>
      )}
      {tab === 'ecg'
        ? <><RevealStrip model={model} mode={v.mode} leads={v.leads} /><p className="tiny" style={{ marginTop: 8 }}>{v.caption}</p></>
        : <LinkedView spec={v.spec} lead={v.leads?.[0] ?? 'II'} heartLead={t.heartLead ?? null} />}
    </div>
  );
}

function QuestionStep({ q, n, total, topic, onAnswer, picked }: { q: Question; n: number; total: number; topic: string; onAnswer: (k: number) => void; picked: number | undefined }) {
  return (
    <div>
      <div className="eyebrow">Quick check {n} of {total}</div>
      <h2 className="lesson-q"><Md text={q.q} /></h2>
      {q.options.map((o, k) => (
        <button key={k} className={`quiz-opt ${picked !== undefined && k === q.answer ? 'correct' : ''} ${picked === k && k !== q.answer ? 'wrong' : ''}`} disabled={picked !== undefined}
          onClick={() => { onAnswer(k); actions.record('q:' + q.id, topic, k === q.answer); }}>
          <span className="opt-key">{String.fromCharCode(65 + k)}</span>{o}
        </button>
      ))}
      {picked !== undefined && (
        <div className={`callout ${picked === q.answer ? 'good' : 'danger'} pop`} aria-live="polite">
          <h4>{picked === q.answer ? 'Correct' : 'Not quite'}</h4>
          <div className="small"><Md text={q.explain} /></div>
        </div>
      )}
    </div>
  );
}

export default function Lesson() {
  const { id = '' } = useParams();
  const t = topicById(id);
  const level = useStore(s => s.level);
  const mastery = useStore(s => s.mastery[id]);
  const steps = useMemo(() => (t ? buildSteps(t, level) : []), [t, level]);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  useEffect(() => { setI(0); setAnswers({}); window.scrollTo(0, 0); }, [id]);

  const step = steps[i];
  const qSteps = steps.filter((s): s is Extract<Step, { kind: 'q' }> => s.kind === 'q');
  const score = qSteps.filter(s => answers[s.q.id] === s.q.answer).length;
  const canNext = !step || step.kind !== 'q' || answers[step.q.id] !== undefined;
  const go = (d: number) => { setI(k => Math.max(0, Math.min(steps.length - 1, k + d))); };

  useEffect(() => {
    if (step?.kind !== 'result' || !t) return;
    const total = qSteps.length;
    if (total && score / total >= MASTERY) { actions.markDone(t.id); actions.setMastery(t.id, score, total); }
  }, [step?.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'SELECT') return;
      if (e.key === 'ArrowRight' && canNext) go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!t) return <p>This lesson is not available yet. <Link to="/learn">Back to modules</Link></p>;
  const review = topicReview(t.id);
  const mod = MODULES.find(m => m.id === t.module)!;
  const next = TOPICS[TOPICS.findIndex(x => x.id === id) + 1];
  const passed = qSteps.length > 0 && score / qSteps.length >= MASTERY;

  return (
    <div className="lesson">
      <div className="lesson-top">
        <Link to={`/topic/${id}`} className="small muted">✕ Exit lesson</Link>
        <div className="lesson-bar" aria-label={`Step ${i + 1} of ${steps.length}`}>
          {steps.map((s, k) => <i key={k} className={`${k < i ? 'done' : ''} ${k === i ? 'now' : ''} ${s.kind === 'q' ? 'q' : ''}`} />)}
        </div>
        <span className="tiny">{i + 1}/{steps.length}</span>
      </div>
      {review && review.status !== 'approved' && <div className="callout warn" style={{ margin: '8px 0' }}><div className="small"><strong>Reviewer preview.</strong> {STATUS_LABEL[review.status]}. Students cannot see this lesson yet.</div></div>}

      <div className="lesson-grid">
        <Visual t={t} />
        <section className="lesson-card card" key={i}>
          {step.kind === 'intro' && (
            <div>
              <div className="eyebrow">Module {mod.n} · {mod.title} · {t.minutes} min</div>
              <h1 style={{ marginTop: 4 }}>{t.title}</h1>
              <p className="lede" style={{ fontSize: '1.05rem' }}>{t.summary}</p>
              <p className="small muted">One idea per screen, with {qSteps.length} quick checks along the way. Score {Math.round(MASTERY * 100)}% or more to master this topic. Use the arrow keys or the buttons below.</p>
              {mastery && <span className="pill good">Mastered · {mastery.score}/{mastery.total}</span>}
            </div>
          )}
          {step.kind === 'idea' && (
            <div>
              <div className="eyebrow">Key idea {step.n} of {t.essentials.length}</div>
              <p className="lesson-idea"><Md text={step.text} /></p>
            </div>
          )}
          {step.kind === 'list' && (
            <div>
              <div className="eyebrow">{step.tone === 'mgmt' ? 'What to do' : 'Clinical layer'}</div>
              <h2>{step.title}</h2>
              <ul className="lesson-list">{step.items.map((x, k) => <li key={k}><Md text={x} /></li>)}</ul>
              {step.source && <div className="tiny">Follows: {step.source}</div>}
            </div>
          )}
          {step.kind === 'pearl' && (
            <div className="callout good"><h4>Clinical pearl</h4><p className="lesson-idea" style={{ margin: 0 }}><Md text={step.text} /></p></div>
          )}
          {step.kind === 'q' && <QuestionStep q={step.q} n={step.n} total={qSteps.length} topic={id} picked={answers[step.q.id]} onAnswer={k => setAnswers(a => ({ ...a, [step.q.id]: k }))} />}
          {step.kind === 'result' && (
            <div className="lesson-result">
              <div className={`ring ${passed ? 'good' : ''}`} style={{ ['--p' as string]: qSteps.length ? score / qSteps.length : 0 }}>
                <span>{score}/{qSteps.length}</span>
              </div>
              <h2>{passed ? 'Topic mastered' : 'Nearly there'}</h2>
              <p className="small muted">{passed
                ? 'This topic is marked as mastered. The questions return in your review queue at growing intervals so it sticks.'
                : `You need ${Math.ceil(MASTERY * qSteps.length)} of ${qSteps.length} to master this topic. Missed questions come back in your review queue in about 10 minutes.`}</p>
              <div className="row" style={{ justifyContent: 'center' }}>
                {!passed && <button className="btn primary" onClick={() => { setAnswers({}); setI(0); }}>Try the lesson again</button>}
                {passed && next && <Link className="btn primary" to={`/lesson/${next.id}`}>Next lesson: {next.title}</Link>}
                <Link className="btn" to={`/topic/${id}`}>Full topic page</Link>
                <Link className="btn ghost" to="/learn">All modules</Link>
              </div>
            </div>
          )}
          {step.kind !== 'result' && (
            <div className="lesson-nav">
              <button className="btn" onClick={() => go(-1)} disabled={i === 0}>Back</button>
              <span className="spacer" />
              <button className="btn primary" onClick={() => go(1)} disabled={!canNext}>{step.kind === 'intro' ? 'Start' : canNext ? 'Continue' : 'Answer to continue'}</button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
