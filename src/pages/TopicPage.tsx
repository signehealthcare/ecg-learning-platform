import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Quiz from '../components/Quiz';
import RevealStrip from '../components/RevealStrip';
import { LinkedView, Md, useModel } from '../components/ui';
import { MODULES, TOPICS, topicById, topicReview } from '../content';
import { STATUS_LABEL } from '../content/review';
import type { EcgView } from '../content/types';
import { actions, defaultOpen, useStore } from '../lib/store';

function EcgTab({ v, first }: { v: EcgView; first: boolean }) {
  const model = useModel(v.spec);
  return (
    <div>
      <RevealStrip model={model} mode={v.mode} leads={v.leads} startHidden={!first} />
      <p className="small muted" style={{ marginTop: 8 }}>{v.caption}</p>
    </div>
  );
}

export default function TopicPage() {
  const { id = '' } = useParams();
  const topic = topicById(id);
  const level = useStore(s => s.level);
  const done = useStore(s => s.done[id]);
  const [tab, setTab] = useState(0);
  if (!topic) return <p>This topic is not available yet. <Link to="/learn">Back to modules</Link></p>;
  const review = topicReview(id);
  const mod = MODULES.find(m => m.id === topic.module)!;
  const idx = TOPICS.findIndex(t => t.id === id);
  const prev = TOPICS[idx - 1], next = TOPICS[idx + 1];
  const v = topic.ecgs[tab] ?? topic.ecgs[0];

  return (
    <article key={id}>
      <div className="small muted" style={{ marginBottom: 8 }}><Link to="/learn">Learn</Link> › Module {mod.n}: {mod.title}</div>
      <h1>{topic.title}</h1>
      <p className="muted" style={{ fontSize: '1.08rem', maxWidth: 760 }}>{topic.summary}</p>
      <div className="row" style={{ marginBottom: 20 }}>
        <span className="pill">{topic.minutes} min</span>
        {review && <span className={`pill ${review.status === 'approved' ? 'good' : 'warn'}`} title={review.record ? `Signed off by ${review.record.by}, ${review.record.date}` : 'Each topic is checked by a clinician before release'}>{STATUS_LABEL[review.status]}{review.status === 'approved' && review.record ? ` · ${review.record.by}, ${review.record.date}` : ''}</span>}
        {done && <span className="pill good">Completed</span>}
        <span className="spacer" />
        <Link className="btn primary" to={`/lesson/${id}`}>Start the {topic.minutes}-minute lesson</Link>
      </div>

      <section className="card" style={{ marginBottom: 16 }}>
        <div className="row" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Look at the ECG</h2>
          <span className="spacer" />
          {topic.ecgs.length > 1 && (
            <div className="seg" role="tablist">
              {topic.ecgs.map((e, k) => <button key={k} role="tab" aria-pressed={tab === k} onClick={() => setTab(k)}>{e.label ?? `ECG ${k + 1}`}</button>)}
            </div>
          )}
        </div>
        <p className="tiny" style={{ marginTop: 0 }}>{tab === 0 ? 'Worked example: reveal the findings one at a time.' : 'Your turn: look first, then reveal the findings to check yourself.'}</p>
        <EcgTab key={id + tab} v={v} first={tab === 0} />
      </section>

      {topic.heart && (
        <section className="card" style={{ marginBottom: 16 }}>
          <h2>See it in the heart</h2>
          <p className="small muted">The 3D heart and the trace run on the same clock. Rotate the heart, slow it down, and scrub along the ECG.</p>
          <LinkedView key={id + tab} spec={v.spec} lead={v.leads?.[0] ?? 'II'} heartLead={topic.heartLead ?? null} />
        </section>
      )}

      <section style={{ marginBottom: 16 }}>
        <details className="layer" open={defaultOpen(level, 'essentials')}>
          <summary><span className="pill brand">Essentials</span> What it looks like and why</summary>
          <div className="layer-body"><ul>{topic.essentials.map((e, k) => <li key={k}><Md text={e} /></li>)}</ul></div>
        </details>
        {(topic.criteria || topic.management || topic.mimics) && (
          <details className="layer" open={defaultOpen(level, 'clinical')}>
            <summary><span className="pill accent">Clinical</span> Criteria, mimics and management</summary>
            <div className="layer-body">
              {topic.criteria && <><h3>Key criteria</h3><ul>{topic.criteria.map((e, k) => <li key={k}><Md text={e} /></li>)}</ul></>}
              {topic.mimics && <><h3>Mimics to exclude</h3><ul>{topic.mimics.map((e, k) => <li key={k}>{e}</li>)}</ul></>}
              {topic.management && (
                <div className="callout" style={{ marginTop: 10 }}>
                  <h4>Management</h4>
                  <ul style={{ margin: '4px 0' }}>{topic.management.points.map((e, k) => <li key={k} className="small"><Md text={e} /></li>)}</ul>
                  <div className="tiny">Follows: {topic.management.source}</div>
                </div>
              )}
            </div>
          </details>
        )}
        <details className="layer" open={defaultOpen(level, 'advanced')}>
          <summary><span className="pill">Advanced</span> Mechanisms, nuance and debates</summary>
          <div className="layer-body">
            <ul>{topic.advanced.map((e, k) => <li key={k}><Md text={e} /></li>)}</ul>
            {topic.pearls?.map((p, k) => <div key={k} className="callout good" style={{ marginTop: 8 }}><h4>Clinical pearl</h4><div className="small"><Md text={p} /></div></div>)}
          </div>
        </details>
      </section>

      <section className="card" style={{ marginBottom: 16 }}>
        <h2>Check yourself</h2>
        <Quiz key={id} questions={topic.quiz} topic={id} onDone={() => actions.markDone(id)} />
      </section>

      <section className="card flat" style={{ marginBottom: 16 }}>
        <h3>Sources</h3>
        <ul className="small">{topic.sources.map((s, k) => <li key={k}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.label}</a> : s.label}</li>)}</ul>
        {topic.litfl && <p className="small">Further reading: <a href={topic.litfl} target="_blank" rel="noreferrer">LITFL ECG Library</a> (CC BY-NC-SA 4.0).</p>}
        <p className="tiny">Spotted an error? <Link to="/about#report">Report an issue</Link>.</p>
      </section>

      <nav className="row">
        {prev && <Link className="btn" to={`/topic/${prev.id}`}>← {prev.title}</Link>}
        <span className="spacer" />
        {next && <Link className="btn primary" to={`/topic/${next.id}`}>{next.title} →</Link>}
      </nav>
    </article>
  );
}
