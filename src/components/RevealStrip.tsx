import { useMemo, useState } from 'react';
import type { EcgModel } from '../ecg/model';
import type { Finding, LeadName } from '../ecg/types';
import type { Clock } from '../lib/clock';
import EcgPaper from './EcgPaper';

export function FindingCard({ f }: { f: Finding | null }) {
  if (!f) return <p className="tiny" style={{ margin: '8px 2px' }}>Tap a pointer on the trace to read what it shows.</p>;
  return (
    <div className={`callout ${f.tone === 'danger' ? 'danger' : f.tone === 'warn' ? 'warn' : ''} finding-panel`} aria-live="polite">
      <h4>{f.title}</h4>
      <div className="small">{f.detail}</div>
    </div>
  );
}

/**
 * An ECG with teaching pointers. "Try it first" hides the pointers; the learner then reveals them
 * one at a time (worked example with fading), or all at once.
 */
export default function RevealStrip(p: {
  model: EcgModel; mode?: '12lead' | 'strip'; leads?: LeadName[]; duration?: number;
  startHidden?: boolean; calipers?: boolean; clock?: Clock | null; onScrub?: (t: number) => void; extra?: Finding[];
}) {
  const dur = p.mode === '12lead' ? 10 : (p.duration ?? 10);
  const all = useMemo(() => {
    p.model.ensure(dur + 1);
    const fs = [...p.model.stream.findings.filter(f => f.t <= dur + 0.2 && f.callout), ...(p.extra ?? [])];
    // keep one of each title so the strip isn't cluttered, ordered by time
    const seen = new Set<string>();
    return fs.sort((a, b) => a.t - b.t).filter(f => { const k = f.title; if (seen.has(k)) return false; seen.add(k); return true; });
  }, [p.model, dur, p.extra]);
  const minor = useMemo(() => p.model.stream.findings.filter(f => !f.callout && f.t <= dur), [p.model, dur]);
  const [shown, setShown] = useState(p.startHidden ? 0 : all.length);
  const [showMinor, setShowMinor] = useState(false);
  const [sel, setSel] = useState<Finding | null>(null);
  const [cal, setCal] = useState(!!p.calipers);

  const visible = [...all.slice(0, shown), ...(showMinor ? minor : [])];
  const next = () => { const n = Math.min(all.length, shown + 1); setShown(n); setSel(all[n - 1] ?? null); };

  return (
    <div>
      <div className="ecg-toolbar">
        {shown < all.length ? (
          <button className="btn sm primary" onClick={next}>{shown === 0 ? 'Reveal first finding' : `Next finding (${shown}/${all.length})`}</button>
        ) : (
          <button className="btn sm" onClick={() => { setShown(0); setSel(null); }}>Hide findings (try it yourself)</button>
        )}
        {shown < all.length && <button className="btn sm" onClick={() => setShown(all.length)}>Show all</button>}
        <button className="btn sm" aria-pressed={showMinor} onClick={() => setShowMinor(!showMinor)}>Label every wave</button>
        <button className="btn sm" aria-pressed={cal} onClick={() => setCal(!cal)}>Calipers</button>
      </div>
      <EcgPaper model={p.model} mode={p.mode} leads={p.leads} duration={dur} findings={visible} selectedId={sel?.id}
        onSelect={setSel} calipers={cal} clock={p.clock} onScrub={p.onScrub} />
      <FindingCard f={sel} />
    </div>
  );
}
