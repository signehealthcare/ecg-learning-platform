import { useState } from 'react';
import type { Question } from '../content/types';
import { actions } from '../lib/store';
import { Md } from './ui';

/** Multiple-choice questions with immediate, specific feedback. Answers feed the spaced-review queue. */
export default function Quiz({ questions, topic, onDone }: { questions: Question[]; topic: string; onDone?: (score: number) => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const q = questions[i];
  if (!q) return null;
  if (finished) return (
    <div className="callout good">
      <h4>Score {score} / {questions.length}</h4>
      <p className="small" style={{ margin: 0 }}>Questions you missed will come back in your review queue (Practice page) in a few minutes; ones you got right return after 1, 3, 7 and 21 days.</p>
      <button className="btn sm" style={{ marginTop: 10 }} onClick={() => { setI(0); setPicked(null); setScore(0); setFinished(false); }}>Try again</button>
    </div>
  );
  const choose = (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    const ok = k === q.answer;
    if (ok) setScore(score + 1);
    actions.record('q:' + q.id, topic, ok);
  };
  const next = () => {
    if (i + 1 >= questions.length) { setFinished(true); onDone?.(score); return; }
    setI(i + 1); setPicked(null);
  };
  return (
    <div>
      <div className="row small muted" style={{ marginBottom: 8 }}>Question {i + 1} of {questions.length}<span className="spacer" /><div className="progress" style={{ width: 120 }}><i style={{ width: `${(i / questions.length) * 100}%` }} /></div></div>
      <p style={{ fontWeight: 600 }}><Md text={q.q} /></p>
      {q.options.map((o, k) => (
        <button key={k} className={`quiz-opt ${picked !== null && k === q.answer ? 'correct' : ''} ${picked === k && k !== q.answer ? 'wrong' : ''}`} disabled={picked !== null} onClick={() => choose(k)}>
          {o}
        </button>
      ))}
      {picked !== null && (
        <div className={`callout ${picked === q.answer ? 'good' : 'danger'}`} aria-live="polite">
          <h4>{picked === q.answer ? 'Correct' : 'Not quite'}</h4>
          <div className="small"><Md text={q.explain} /></div>
          <button className="btn sm primary" style={{ marginTop: 10 }} onClick={next}>{i + 1 >= questions.length ? 'Finish' : 'Next question'}</button>
        </div>
      )}
    </div>
  );
}
