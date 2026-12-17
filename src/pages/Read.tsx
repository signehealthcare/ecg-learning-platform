import { useState } from 'react';
import EcgPaper from '../components/EcgPaper';
import { useModel } from '../components/ui';
import { CASES, type ReadCase } from '../content';
import { actions } from '../lib/store';

function CaseRunner({ c }: { c: ReadCase }) {
  const model = useModel(c.spec);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [cal, setCal] = useState(false);
  const s = c.steps[step];
  const finished = step >= c.steps.length;
  const pick = (k: number) => {
    if (answers[s.key] !== undefined) return;
    setAnswers({ ...answers, [s.key]: k });
    actions.record(`read:${c.id}:${s.key}`, 'cases', k === s.answer);
  };
  const score = c.steps.filter(x => answers[x.key] === x.answer).length;
  return (
    <div className="stack">
      <div className="callout"><h4>{c.title}</h4><div className="small">{c.stem}</div></div>
      <div className="row"><button className="btn sm" aria-pressed={cal} onClick={() => setCal(!cal)}>Calipers</button><span className="tiny">Work through each step before looking at the answer.</span></div>
      <EcgPaper model={model} mode="12lead" calipers={cal} />
      <div className="steps" aria-label="Steps">
        {c.steps.map((x, k) => <button key={x.key} className={k === step ? 'on' : answers[x.key] !== undefined ? 'done' : ''} onClick={() => setStep(k)}>{k + 1}. {x.label}</button>)}
        <button className={finished ? 'on' : ''} onClick={() => setStep(c.steps.length)} disabled={Object.keys(answers).length < c.steps.length}>Synthesis</button>
      </div>
      {!finished ? (
        <div>
          <p style={{ fontWeight: 600 }}>Step {step + 1}: {s.question}</p>
          {s.options.map((o, k) => {
            const a = answers[s.key];
            return <button key={k} className={`quiz-opt ${a !== undefined && k === s.answer ? 'correct' : ''} ${a === k && k !== s.answer ? 'wrong' : ''}`} disabled={a !== undefined} onClick={() => pick(k)}>{o}</button>;
          })}
          {answers[s.key] !== undefined && (
            <div className={`callout ${answers[s.key] === s.answer ? 'good' : 'danger'}`}>
              <div className="small">{s.explain}</div>
              <button className="btn sm primary" style={{ marginTop: 8 }} onClick={() => setStep(step + 1)}>{step + 1 < c.steps.length ? 'Next step' : 'Put it together'}</button>
            </div>
          )}
        </div>
      ) : (
        <div className="stack">
          <div className="callout good"><h4>Interpretation ({score}/{c.steps.length} steps right)</h4><div className="small">{c.synthesis}</div></div>
          <div className="callout warn"><h4>What next</h4><div className="small">{c.next}</div></div>
        </div>
      )}
    </div>
  );
}

export default function Read() {
  const [id, setId] = useState(CASES[0].id);
  const c = CASES.find(x => x.id === id)!;
  return (
    <div className="stack">
      <div>
        <h1>Step-by-step ECG read</h1>
        <p className="muted" style={{ maxWidth: 780 }}>The same systematic read every time: rate, rhythm, axis, intervals, QRS, ST, T, then a one-line interpretation and the next action. A structured approach is the single strongest predictor of accurate interpretation.</p>
      </div>
      <div className="seg" role="tablist">{CASES.map(x => <button key={x.id} aria-pressed={x.id === id} onClick={() => setId(x.id)}>{x.title}</button>)}</div>
      <div className="card"><CaseRunner key={id} c={c} /></div>
    </div>
  );
}
