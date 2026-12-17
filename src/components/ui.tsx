import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { EcgModel, type EcgSpec } from '../ecg/model';
import type { LeadName } from '../ecg/types';
import { Clock } from '../lib/clock';
import { actions, LEVELS, useStore } from '../lib/store';
import Heart3D from './Heart3D';
import HeartSection from './HeartSection';
import EcgPaper from './EcgPaper';

/** Minimal inline formatting: **bold**. */
export function Md({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return <>{parts.map((p, i) => p.startsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>)}</>;
}

export function useModel(spec: EcgSpec) {
  const key = JSON.stringify(spec);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => new EcgModel(spec), [key]);
}

export function useClock(loop: number | null = null, paused = false) {
  const [clock] = useState(() => new Clock({ loop: loop ?? undefined, paused }));
  return clock;
}

export function LevelPicker({ compact = false }: { compact?: boolean }) {
  const level = useStore(s => s.level);
  return (
    <div className="level-grid" role="group" aria-label="Choose your level">
      {LEVELS.map(l => (
        <button key={l.id} className="level-card" aria-pressed={level === l.id} onClick={() => actions.setLevel(l.id)}>
          <div style={{ fontWeight: 700 }}>{l.name}</div>
          <div className="tiny" style={{ marginBottom: compact ? 0 : 6 }}>{l.who}</div>
          {!compact && <div className="small muted">{l.blurb}</div>}
        </button>
      ))}
    </div>
  );
}

/** A looped ECG strip and the 3D heart driven by the same clock. */
export function LinkedView({ spec, lead = 'II', duration = 6, heartLead = null }: { spec: EcgSpec; lead?: LeadName; duration?: number; heartLead?: LeadName | null }) {
  const model = useModel(spec);
  const clock = useClock(duration, true);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.5);
  const [labels, setLabels] = useState(true);
  const [vector, setVector] = useState(true);
  const [axisLead, setAxisLead] = useState<LeadName | null>(heartLead);
  const [pane, setPane] = useState<'3d' | 'cut'>('3d');
  useEffect(() => { clock.setSpeed(speed); }, [clock, speed]);
  useEffect(() => { clock.seek(0.3); }, [clock]);
  const toggle = () => { clock.toggle(); setPlaying(!clock.paused); };
  return (
    <div className="grid grid-2" style={{ alignItems: 'start' }}>
      <div className="stack" style={{ gap: 8 }}>
        <div className="seg" role="group" aria-label="Heart view">
          <button aria-pressed={pane === '3d'} onClick={() => setPane('3d')}>3D heart</button>
          <button aria-pressed={pane === 'cut'} onClick={() => setPane('cut')}>Coronal section</button>
        </div>
        {pane === '3d' ? <Heart3D model={model} clock={clock} showLabels={labels} showVector={vector} lead={axisLead} /> : <HeartSection model={model} clock={clock} labels={labels} />}
      </div>
      <div className="stack">
        <div className="row">
          <button className="btn primary" onClick={toggle}>{playing ? 'Pause' : 'Play'}</button>
          <div className="seg" role="group" aria-label="Speed">
            {[0.1, 0.25, 0.5, 1].map(s => <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}×</button>)}
          </div>
        </div>
        <EcgPaper model={model} leads={[lead]} duration={duration} clock={clock} onScrub={t => { clock.pause(); setPlaying(false); clock.seek(t); }} rowMm={34} />
        <p className="tiny" style={{ margin: 0 }}>Drag along the trace to scrub: the heart shows what is happening at that exact moment. Slow motion (0.1×) makes each phase easy to follow.</p>
        <div className="row">
          <button className="btn sm" aria-pressed={labels} onClick={() => setLabels(!labels)}>Labels</button>
          <button className="btn sm" aria-pressed={vector} onClick={() => setVector(!vector)}>Heart vector</button>
          <label className="small muted">Show lead axis{' '}
            <select value={axisLead ?? ''} onChange={e => setAxisLead((e.target.value || null) as LeadName | null)}>
              <option value="">None</option>
              {['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'].map(l => <option key={l}>{l}</option>)}
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}

export function Section({ title, children, eyebrow }: { title: string; children: ReactNode; eyebrow?: string }) {
  return (
    <section className="card" style={{ marginBottom: 16 }}>
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h2>{title}</h2>
      {children}
    </section>
  );
}
