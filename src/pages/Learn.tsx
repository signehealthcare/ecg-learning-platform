import { Link } from 'react-router-dom';
import { COMPETENCY, MODULES, NEED_LABEL, topicById } from '../content';
import { LEVELS, streakDays, useStore } from '../lib/store';

function Badges() {
  const done = useStore(s => s.done);
  const mastery = useStore(s => s.mastery);
  const placement = useStore(s => s.placement);
  const attempts = useStore(s => s.attempts);
  const level = useStore(s => s.level);
  const streak = streakDays(attempts);
  const right = attempts.filter(a => a.correct).length;
  const modBadges = MODULES.filter(m => m.topics.length).map(m => ({
    id: m.id, icon: String(m.n), name: `${m.title}`, how: `Master every topic in Module ${m.n}`,
    got: m.topics.every(t => mastery[t]), part: m.topics.filter(t => done[t]).length / m.topics.length,
  }));
  const general = [
    { id: 'place', icon: '◎', name: 'Placed', how: 'Take the placement check', got: !!placement, part: placement ? 1 : 0 },
    { id: 'first', icon: '★', name: 'First mastery', how: 'Master any topic in a lesson', got: Object.keys(mastery).length > 0, part: Math.min(1, Object.keys(mastery).length) },
    { id: 's3', icon: '3', name: '3-day streak', how: 'Answer a question on 3 days in a row', got: streak >= 3, part: Math.min(1, streak / 3) },
    { id: 's7', icon: '7', name: '7-day streak', how: 'Answer a question on 7 days in a row', got: streak >= 7, part: Math.min(1, streak / 7) },
    { id: 'c100', icon: '100', name: '100 correct', how: 'Get 100 answers right', got: right >= 100, part: Math.min(1, right / 100) },
  ];
  const L = LEVELS.find(l => l.id === level);
  return (
    <section className="card badges-card">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 260px' }}>
          <div className="eyebrow">Your progress</div>
          <h2 style={{ margin: '4px 0' }}>{L ? `${L.name} level` : 'No level set yet'}</h2>
          <p className="small muted" style={{ margin: 0 }}>{placement ? `Placement ${placement.score}/${placement.total}. ` : ''}{Object.keys(mastery).length} topics mastered · {streak ? `${streak}-day streak` : 'no streak yet'} · {right} correct {right === 1 ? 'answer' : 'answers'}</p>
        </div>
        <div className="row">
          <Link className="btn" to="/path">Open my path</Link>
          <Link className="btn primary" to="/placement">{placement ? 'Retake placement check' : 'Take the placement check'}</Link>
        </div>
      </div>
      <div className="badges">
        {[...general, ...modBadges].map(b => (
          <div key={b.id} className={`badge ${b.got ? 'got' : ''}`} title={b.how}>
            <div className="medal" style={{ ['--p' as string]: b.part }}><span>{b.icon}</span></div>
            <div className="tiny" style={{ fontWeight: 600, color: 'var(--ink)' }}>{b.name}</div>
            <div className="tiny">{b.got ? 'Earned' : b.how}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Learn() {
  const done = useStore(s => s.done);
  const mastery = useStore(s => s.mastery);
  const lv = useStore(s => s.level) ?? 'foundation';
  return (
    <div className="stack">
      <div>
        <h1>Learn</h1>
        <p className="muted" style={{ maxWidth: 760 }}>Six modules from foundations to clinical cases. Each topic is a short lesson, one idea per screen with quick checks woven in, plus a full reference page with three depth layers and sources.</p>
      </div>
      <Badges />
      {MODULES.map(m => (
        <section key={m.id} id={m.id} className="card">
          <div className="eyebrow">Module {m.n}</div>
          <h2>{m.title}</h2>
          <p className="small muted">{m.blurb}</p>
          <details style={{ marginBottom: 10 }}>
            <summary className="small" style={{ cursor: 'pointer', fontWeight: 600 }}>Learning objectives</summary>
            <ul className="small">{m.objectives.map(o => <li key={o}>{o}</li>)}</ul>
          </details>
          <div className="grid grid-2" style={{ gap: 4 }}>
            {m.topics.map(id => {
              const t = topicById(id)!;
              return (
                <div key={id} className="topic-link">
                  <span className={`dot ${mastery[id] ? 'mastered' : done[id] ? 'done' : ''}`} title={mastery[id] ? 'Mastered' : done[id] ? 'Completed' : 'Not started'} />
                  <Link to={`/lesson/${id}`} style={{ flex: 1 }}>{t.title}</Link>
                  {COMPETENCY[id] && <span className={`pill need ${COMPETENCY[id][lv]}`}>{NEED_LABEL[COMPETENCY[id][lv]]}</span>}
                  <Link to={`/topic/${id}`} className="tiny" title="Full reference page">Reference</Link>
                  <span className="tiny">{t.minutes} min</span>
                </div>
              );
            })}
            {m.id === 'cases' && <Link to="/read" className="topic-link"><span className="dot" /><span style={{ flex: 1 }}>Step-by-step read: 4 clinical cases</span></Link>}
            {m.id === 'cases' && <Link to="/practice" className="topic-link"><span className="dot" /><span style={{ flex: 1 }}>Mixed rhythm practice and spaced review</span></Link>}
            {m.soon.map(s => <div key={s} className="topic-link soon"><span className="dot" /><span style={{ flex: 1 }}>{s}</span><span className="pill">Coming</span></div>)}
          </div>
        </section>
      ))}
    </div>
  );
}
