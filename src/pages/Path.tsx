import { Link } from 'react-router-dom';
import { COMPETENCY, MODULES, NEED_LABEL, topicById } from '../content';
import { LEVELS, streakDays, useStore } from '../lib/store';

/** A visual learning path: every topic as a stop on a winding route, coloured by progress and tagged by need for your level. */
export default function Path() {
  const level = useStore(s => s.level) ?? 'foundation';
  const done = useStore(s => s.done);
  const mastery = useStore(s => s.mastery);
  const attempts = useStore(s => s.attempts);
  const streak = streakDays(attempts);
  const L = LEVELS.find(l => l.id === level)!;

  const all = MODULES.flatMap(m => m.topics.map(t => ({ m, id: t })));
  const must = all.filter(x => COMPETENCY[x.id]?.[level] === 'must');
  const mustDone = must.filter(x => mastery[x.id]).length;
  // next stop: first must-know topic not yet mastered, otherwise first unmastered topic
  const next = (must.find(x => !mastery[x.id]) ?? all.find(x => !mastery[x.id]))?.id;

  let n = 0;
  return (
    <div className="stack">
      <header>
        <div className="eyebrow">Your learning path · {L.name}</div>
        <h1>The route to ECG competence</h1>
        <p className="lede">Each stop is a short lesson. <strong>Must know</strong> topics are the core for your level (based on published expert consensus on ECG competencies); <strong>should know</strong> and <strong>stretch</strong> topics take you further.</p>
      </header>

      <section className="card path-summary">
        <div><div className="tiny">Must-know topics mastered</div><div className="target-n">{mustDone}<span className="tiny"> / {must.length}</span></div><div className="progress" style={{ width: 180 }}><i style={{ width: `${(mustDone / Math.max(1, must.length)) * 100}%` }} /></div></div>
        <div><div className="tiny">Streak</div><div className="target-n">{streak} <span className="tiny">{streak === 1 ? 'day' : 'days'}</span></div></div>
        <div className="row" style={{ marginLeft: 'auto' }}>
          {next && <Link className="btn primary" to={`/lesson/${next}`}>Continue: {topicById(next)?.title}</Link>}
          <Link className="btn" to="/placement">Change level</Link>
        </div>
      </section>

      <div className="path">
        {MODULES.filter(m => m.topics.length).map(m => (
          <section key={m.id} className="path-module">
            <div className="path-head"><span className="path-badge">{m.n}</span><div><h2 style={{ margin: 0 }}>{m.title}</h2><p className="small muted" style={{ margin: 0 }}>{m.blurb}</p></div></div>
            <ol className="path-stops">
              {m.topics.map(id => {
                const t = topicById(id)!; const need = COMPETENCY[id]?.[level] ?? 'should';
                const state = mastery[id] ? 'mastered' : done[id] ? 'done' : id === next ? 'next' : 'todo';
                const side = n++ % 2 ? 'r' : 'l';
                return (
                  <li key={id} className={`stop ${state} ${side} need-${need}`}>
                    <Link to={`/lesson/${id}`} className="stop-node" aria-label={`${t.title}: ${state}`}>
                      {state === 'mastered' ? '★' : state === 'done' ? '✓' : state === 'next' ? '▶' : ''}
                    </Link>
                    <Link to={`/lesson/${id}`} className="stop-card">
                      <span className={`pill need ${need}`}>{NEED_LABEL[need]}</span>
                      <b>{t.title}</b>
                      <span className="tiny">{t.minutes} min{mastery[id] ? ` · mastered ${mastery[id].score}/${mastery[id].total}` : state === 'next' ? ' · up next' : ''}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
      <p className="tiny">Competency tags draw on Viljoen CA et al. 2020 (international Delphi of ECG competencies for medical graduates), Patocka C et al. 2015, and the ACC/AHA ECG competency statement. They are a draft awaiting clinical review.</p>
    </div>
  );
}
