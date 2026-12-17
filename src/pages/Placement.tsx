import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import EcgPaper from '../components/EcgPaper';
import { Md, useModel } from '../components/ui';
import { PRACTICE, topicById } from '../content';
import type { EcgSpec } from '../ecg/model';
import { actions, LEVELS, type Level } from '../lib/store';

/**
 * Placement check: ten items rising in difficulty. Each item stands for one topic;
 * answering it correctly lets the learner test out of that topic.
 */
interface Item { key: string; topic: string; q: string; options: string[]; answer: number; explain: string; spec?: EcgSpec; leads?: ('II' | 'V1')[] }

function shuffle<T>(a: T[], seed: number): T[] {
  const r = [...a]; let s = seed;
  for (let i = r.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

function fromTopic(id: string, qi: number): Item | null {
  const q = topicById(id)?.quiz[qi];
  if (!q) return null; // topic not yet signed off
  return { key: 'q:' + q.id, topic: id, q: q.q, options: q.options, answer: q.answer, explain: q.explain };
}
function fromStrip(pid: string, seed: number): Item | null {
  const p = PRACTICE.find(x => x.id === pid);
  if (!p) return null; // topic not yet signed off
  const options = shuffle([p.answer, ...p.confusers], seed);
  return { key: p.id, topic: p.topic, q: 'What is the rhythm?', options, answer: options.indexOf(p.answer), explain: p.why, spec: p.spec, leads: p.leads };
}

const ITEMS = (): Item[] => ([
  fromTopic('conduction', 0),
  fromTopic('paper-leads', 0),
  fromTopic('rate', 0),
  fromStrip('rx-af', 3),
  fromTopic('axis', 0),
  fromStrip('rx-mobitz2', 5),
  fromStrip('rx-vt', 7),
  fromTopic('bbb', 0),
  fromTopic('stemi', 1),
  fromTopic('hyperk', 1),
] as (Item | null)[]).filter((x): x is Item => x !== null);

function levelFor(score: number, total: number): Level {
  const f = score / total;
  return f < 0.4 ? 'foundation' : f < 0.7 ? 'clinical' : f < 0.9 ? 'postgrad' : 'expert';
}

function Strip({ spec, leads }: { spec: EcgSpec; leads?: ('II' | 'V1')[] }) {
  const model = useModel(spec);
  return <EcgPaper model={model} leads={leads ?? ['II']} duration={8} calipers />;
}

export default function Placement() {
  const navigate = useNavigate();
  const items = useMemo(ITEMS, []);
  const [i, setI] = useState(-1);
  const [picked, setPicked] = useState<number[]>([]);
  const item = items[i];
  const score = picked.filter((p, k) => p === items[k].answer).length;
  const done = i >= items.length;
  const level = levelFor(score, items.length);
  const testedOut = items.filter((it, k) => picked[k] === it.answer).map(it => it.topic);

  if (i < 0) return (
    <div className="stack narrow">
      <div className="eyebrow">Placement check · about 5 minutes</div>
      <h1>Where should you start?</h1>
      <p className="lede">Ten questions that get harder as you go, from how the ECG is made to occlusion MI and hyperkalaemia. We use your answers to set your level and mark the topics you already know, so you skip what you have mastered.</p>
      <ul className="small muted"><li>There is no time limit and no penalty for guessing.</li><li>Say "not sure" by picking your best guess: the review queue will bring it back.</li><li>You can retake it any time.</li></ul>
      <div className="row"><button className="btn primary" onClick={() => setI(0)}>Start the check</button><Link className="btn ghost" to="/learn">Skip, start at the beginning</Link></div>
    </div>
  );

  if (done) {
    const L = LEVELS.find(l => l.id === level)!;
    return (
      <div className="stack narrow">
        <div className="lesson-result">
          <div className="ring good" style={{ ['--p' as string]: score / items.length }}><span>{score}/{items.length}</span></div>
          <div className="eyebrow">Suggested level</div>
          <h1 style={{ margin: '4px 0' }}>{L.name}</h1>
          <p className="muted">{L.who}. {L.blurb}</p>
        </div>
        <section className="card">
          <h3>Topics you tested out of</h3>
          {testedOut.length ? <div className="row">{[...new Set(testedOut)].map(t => <span key={t} className="pill good">{topicById(t)?.title}</span>)}</div> : <p className="small muted">None yet. Start with Module 1.</p>}
          <h3 style={{ marginTop: 16 }}>Worth revisiting</h3>
          <div className="row">{items.filter((it, k) => picked[k] !== it.answer).map((it, k) => <Link key={k} className="pill" to={`/lesson/${it.topic}`}>{topicById(it.topic)?.title}</Link>)}</div>
        </section>
        <div className="row">
          <button className="btn primary" onClick={() => { actions.setPlacement(level, score, items.length, testedOut); navigate('/learn'); }}>Use this level and open my path</button>
          <button className="btn" onClick={() => { setPicked([]); setI(0); }}>Retake</button>
        </div>
      </div>
    );
  }

  const p = picked[i];
  return (
    <div className="stack narrow">
      <div className="lesson-top">
        <span className="tiny">Placement check</span>
        <div className="lesson-bar">{items.map((_, k) => <i key={k} className={`${k < i ? 'done' : ''} ${k === i ? 'now' : ''}`} />)}</div>
        <span className="tiny">{i + 1}/{items.length}</span>
      </div>
      <section className="card lesson-card" key={i}>
        {item.spec && <div style={{ marginBottom: 12 }}><Strip spec={item.spec} leads={item.leads} /></div>}
        <h2 className="lesson-q"><Md text={item.q} /></h2>
        {item.options.map((o, k) => (
          <button key={k} className={`quiz-opt ${p !== undefined && k === item.answer ? 'correct' : ''} ${p === k && k !== item.answer ? 'wrong' : ''}`} disabled={p !== undefined}
            onClick={() => { const n = [...picked]; n[i] = k; setPicked(n); actions.record(item.key, item.topic, k === item.answer); }}>
            <span className="opt-key">{String.fromCharCode(65 + k)}</span>{o}
          </button>
        ))}
        {p !== undefined && <div className={`callout ${p === item.answer ? 'good' : 'danger'} pop`}><div className="small"><Md text={item.explain} /></div></div>}
        <div className="lesson-nav"><span className="spacer" /><button className="btn primary" disabled={p === undefined} onClick={() => setI(i + 1)}>{i + 1 === items.length ? 'See my result' : 'Next'}</button></div>
      </section>
    </div>
  );
}
