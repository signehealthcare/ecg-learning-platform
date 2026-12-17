import { useEffect, useState } from 'react';
import Heart3D from '../components/Heart3D';
import LiveMonitor from '../components/LiveMonitor';
import { FindingCard } from '../components/RevealStrip';
import { useModel } from '../components/ui';
import { RHYTHM_LABEL, type RhythmId } from '../ecg/rhythms';
import type { Finding, LeadName } from '../ecg/types';
import { Clock } from '../lib/clock';

const GROUPS: { name: string; ids: RhythmId[] }[] = [
  { name: 'Sinus', ids: ['nsr', 'sinusBrady', 'sinusTachy', 'sinusArrhythmia', 'sinusPause'] },
  { name: 'Ectopics', ids: ['pac', 'pvc', 'bigeminy'] },
  { name: 'Atrial and junctional', ids: ['af', 'flutter', 'mat', 'svt', 'junctional'] },
  { name: 'AV block', ids: ['avb1', 'mobitz1', 'mobitz2', 'avb21', 'chb'] },
  { name: 'Ventricular', ids: ['vt', 'aivr', 'torsades', 'vf', 'asystole', 'paced'] },
];

export default function Lab({ initial = 'mobitz1' as RhythmId, compact = false }: { initial?: RhythmId; compact?: boolean }) {
  const [rhythm, setRhythm] = useState<RhythmId>(initial);
  const [lead, setLead] = useState<LeadName>('II');
  const [pointers, setPointers] = useState(true);
  const [sel, setSel] = useState<Finding | null>(null);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const [clock, setClock] = useState(() => new Clock());
  const model = useModel({ rhythm, morph: rhythm === 'torsades' ? { qtcMs: 560 } : undefined });

  useEffect(() => { const c = new Clock(); c.setSpeed(speed); setClock(c); setSel(null); setPaused(false); }, [rhythm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { clock.setSpeed(speed); }, [clock, speed]);
  const toggle = () => { clock.toggle(); setPaused(clock.paused); };
  const onSelect = (f: Finding | null) => { setSel(f); setPaused(clock.paused); };

  return (
    <div className="stack">
      {!compact && (
        <div>
          <h1>Rhythm lab</h1>
          <p className="muted" style={{ maxWidth: 760 }}>Live rhythms on a bedside-style monitor, with the 3D heart beating in step. Pointers travel with the beats: tap one to pause and read what it shows.</p>
        </div>
      )}
      <div className="card">
        <div className="row" style={{ marginBottom: 12 }}>
          <label className="small muted">Rhythm{' '}
            <select value={rhythm} onChange={e => setRhythm(e.target.value as RhythmId)} aria-label="Choose a rhythm">
              {GROUPS.map(g => <optgroup key={g.name} label={g.name}>{g.ids.map(id => <option key={id} value={id}>{RHYTHM_LABEL[id]}</option>)}</optgroup>)}
            </select>
          </label>
          <label className="small muted">Lead{' '}
            <select value={lead} onChange={e => setLead(e.target.value as LeadName)}>
              {['II', 'V1', 'I', 'III', 'aVF', 'aVR', 'V5'].map(l => <option key={l}>{l}</option>)}
            </select>
          </label>
          <span className="spacer" />
          <button className="btn sm" aria-pressed={pointers} onClick={() => setPointers(!pointers)}>Pointers {pointers ? 'on' : 'off'}</button>
          <div className="seg" role="group" aria-label="Speed">
            {[0.25, 0.5, 1].map(s => <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}×</button>)}
          </div>
          <button className="btn sm primary" onClick={toggle}>{paused ? 'Resume' : 'Freeze'}</button>
        </div>
        <div className="grid" style={{ gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fit, minmax(340px, 1fr))', alignItems: 'start' }}>
          <div className="stack">
            <LiveMonitor key={rhythm + lead} model={model} clock={clock} lead={lead} pointers={pointers} onSelect={onSelect} />
            <FindingCard f={sel} />
          </div>
          {!compact && <Heart3D key={rhythm} model={model} clock={clock} showLabels={false} />}
        </div>
      </div>
    </div>
  );
}
