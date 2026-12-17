import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import HeartSection3D from '../components/HeartSection3D';
import LiveMonitor from '../components/LiveMonitor';
import { LevelPicker, useModel } from '../components/ui';
import { MODULES, TOPICS } from '../content';
import { Clock } from '../lib/clock';
import { dueItems, LEVELS, useStore } from '../lib/store';

const I = (d: string) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const FEATURES = [
  { to: '/beat', tone: 'red', icon: I('M12 21s-7-4.4-9.3-9C1 8.6 3 5 6.5 5c2 0 3.5 1.2 5.5 3 2-1.8 3.5-3 5.5-3C21 5 23 8.6 21.3 12 19 16.6 12 21 12 21z'), title: 'One heartbeat, in slow motion', text: 'Electricity, muscle, valves and blood moving together, with every ECG wave explained.' },
  { to: '/explorer', tone: 'blue', icon: I('M12 2v4M12 18v4M2 12h4M18 12h4M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0'), title: 'Lead explorer', text: 'Drag an electrode round the heart and see why each lead looks different.' },
  { to: '/challenge', tone: 'amber', icon: I('M3 12h4l3-8 4 16 3-8h4'), title: 'Bedside challenges', text: 'A live monitor, a deteriorating patient and ERC-based decisions against the clock.' },
  { to: '/bank', tone: 'green', icon: I('M3 12h4l2-6 4 12 2-6h6'), title: 'Real rhythm bank', text: 'Hundreds of clinical 12-lead ECGs from open datasets (Chapman-Shaoxing, PTB-XL): read the rate, name the rhythm.' },
  { to: '/practice', tone: 'violet', icon: I('M4 19V5M4 19h16M8 15l3-4 3 2 5-7'), title: 'Practice that adapts', text: 'Difficulty levels, side-by-side feedback on mistakes and a spaced review queue.' },
  { to: '/path', tone: 'slate', icon: I('M5 19c4 0 4-14 8-14s4 14 8 14M5 19h0M21 19h0'), title: 'Your learning path', text: 'Must-know topics for your level, mastery badges and a daily streak.' },
];

export default function Home() {
  const level = useStore(s => s.level);
  const placement = useStore(s => s.placement);
  const done = useStore(s => s.done);
  const review = useStore(s => s.review);
  const model = useModel({ rhythm: 'nsr', options: { rate: 66 } });
  const [clock] = useState(() => new Clock());
  useEffect(() => { clock.setSpeed(0.6); }, [clock]);
  const nextTopic = TOPICS.find(t => !done[t.id]);
  const due = dueItems().length;
  void review;

  return (
    <div>
      <section className="hero">
        <div>
          <div className="eyebrow">Interactive ECG learning</div>
          <h1>See the heart behind every wave.</h1>
          <p className="muted" style={{ fontSize: '1.1rem', maxWidth: 560 }}>Live rhythms, a 3D heart whose conduction system fires in step with the trace, real-paper ECGs with calipers, and practice that adapts to you. From first-year basics to consultant-level cases.</p>
          <div className="row" style={{ marginTop: 18 }}>
            {placement || Object.keys(done).length
              ? <Link className="btn primary lg" to={nextTopic ? `/lesson/${nextTopic.id}` : '/practice'}>Continue: {nextTopic?.title ?? 'practice'}</Link>
              : <Link className="btn primary lg" to="/placement">Find my starting point</Link>}
            <Link className="btn lg" to="/beat">Watch one heartbeat</Link>
            {due > 0 && <Link className="btn" to="/practice"><span className="pill brand">{due}</span> due for review</Link>}
          </div>
        </div>
        <div className="stack hero-visual">
          <HeartSection3D model={model} clock={clock} />
          <LiveMonitor model={model} clock={clock} height={130} />
        </div>
      </section>

      <h2>Learn by doing</h2>
      <div className="features">
        {FEATURES.map(f => (
          <Link key={f.to} to={f.to} className={`feature f-${f.tone}`}>
            <span className="f-icon" aria-hidden="true">{f.icon}</span>
            <b>{f.title}</b>
            <span className="small muted">{f.text}</span>
          </Link>
        ))}
      </div>

      <section className="card" style={{ marginBottom: 24 }}>
        <div className="row"><h2 style={{ margin: 0 }}>{level ? 'Your level' : 'Choose your level'}</h2><span className="spacer" />{level && <span className="pill accent">{LEVELS.find(l => l.id === level)?.name}</span>}</div>
        <p className="small muted">The content is the same for everyone; your level sets how much detail opens by default and the difficulty of practice. You can change it any time.</p>
        <LevelPicker />
      </section>

      <h2>Modules</h2>
      <div className="grid grid-3" style={{ marginBottom: 24 }}>
        {MODULES.map(m => {
          const n = m.topics.filter(t => done[t]).length;
          const href = m.id === 'cases' ? '/read' : `/learn#${m.id}`;
          return (
            <Link key={m.id} to={href} className="card module-card">
              <div className="eyebrow">Module {m.n}</div>
              <h3>{m.title}</h3>
              <p className="small muted">{m.blurb}</p>
              {m.topics.length > 0 && <><div className="progress"><i style={{ width: `${(n / m.topics.length) * 100}%` }} /></div><div className="tiny" style={{ marginTop: 6 }}>{n}/{m.topics.length} topics done{m.soon.length ? ` · ${m.soon.length} more coming` : ''}</div></>}
              {m.id === 'cases' && <div className="tiny">4 cases with the step-by-step read</div>}
            </Link>
          );
        })}
      </div>

    </div>
  );
}
