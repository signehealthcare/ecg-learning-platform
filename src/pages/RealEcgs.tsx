import { asset } from '../lib/asset';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { topicById } from '../content';

/**
 * Real 12-lead ECGs from PTB-XL (Wagner et al., PhysioNet, CC BY 4.0).
 * Signals are the 500 Hz recordings averaged to 250 Hz, baseline-centred, in microvolts.
 */
interface Meta { id: number; code: string; label: string; age: number | null; sex: string; topic: string | null; scp: Record<string, number>; stadium: string }
interface Rec extends Meta { fs: number; leads: string[]; uV: number[][] }

const NOTES: Record<string, string> = {
  NORM: 'Sinus rhythm, normal axis, normal intervals, R-wave progression through the chest leads with the transition around V3–V4. Use it as your reference.',
  AFIB: 'Irregularly irregular QRS complexes with no consistent P waves. Look at V1 for the fibrillatory baseline.',
  AFLT: 'Look for regular flutter waves, best in II, III, aVF and V1. Count the ratio of flutter waves to QRS complexes.',
  CLBBB: 'Broad QRS with a broad, notched R in I, aVL, V5–V6 and a deep, wide S in V1. The ST segments and T waves point the opposite way to the QRS: that discordance is expected.',
  CRBBB: 'Broad QRS with rSR′ in V1 and a wide, slurred S wave in I and V6. The T waves in V1–V3 are often inverted.',
  LAFB: 'Left axis deviation with qR in I and aVL and rS in II, III and aVF; QRS only slightly prolonged.',
  '1AVB': 'Every P wave conducts, but the PR interval is longer than 200 ms. Measure it in II.',
  IMI: 'Inferior leads II, III and aVF carry the changes of an inferior infarct. Compare with aVL for reciprocal change, and check the Q waves.',
  ASMI: 'Changes in V1–V3 (and often V4) point to the anteroseptal wall, the territory of the LAD.',
  LVH: 'Tall voltages in the chest leads (deep S in V1–V2, tall R in V5–V6), often with lateral ST depression and T-wave inversion ("strain").',
  WPW: 'Short PR interval with a slurred upstroke to the QRS (delta wave) and a broadened QRS. Check every lead: the delta wave can be subtle in some.',
  PACE: 'Look for the small pacing spikes before each complex and the broad QRS that follows a ventricular spike.',
  '3AVB': 'P waves march through at their own rate, unrelated to the slower QRS complexes. This patient also has an inferior infarct: inferior MI is a classic cause of AV block.',
  LNGQT: 'Measure QT in II or V5 from the start of the QRS to the end of the T wave, then correct for rate. Look for broad or notched T waves.',
};

const COL: string[][] = [['I', 'II', 'III'], ['aVR', 'aVL', 'aVF'], ['V1', 'V2', 'V3'], ['V4', 'V5', 'V6']];

export function Paper({ rec, label }: { rec: Pick<Rec, 'fs' | 'leads' | 'uV'>; label?: string }) {
  // 25 mm/s, 10 mm/mV, drawn in mm units
  const fs = rec.fs, seg = 2.5, mmS = 25, mmMv = 10, rowH = 28, M = 6;
  const W = 10 * mmS + M * 2, H = rowH * 4 + 8;
  const path = (lead: string, t0: number, dur: number, x0: number, y0: number) => {
    const s = rec.uV[rec.leads.indexOf(lead)];
    const a = Math.round(t0 * fs), b = Math.min(s.length, Math.round((t0 + dur) * fs));
    let d = '';
    for (let i = a; i < b; i++) d += `${i === a ? 'M' : 'L'}${(x0 + ((i - a) / fs) * mmS).toFixed(2)} ${(y0 - (s[i] / 1000) * mmMv).toFixed(2)}`;
    return d;
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="real-paper" role="img" aria-label={label ?? '12-lead ECG'}>
      <defs>
        <pattern id="sm" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" fill="none" stroke="var(--grid-minor)" strokeWidth=".06" /></pattern>
        <pattern id="lg" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="url(#sm)" /><path d="M5 0H0V5" fill="none" stroke="var(--grid-major)" strokeWidth=".14" /></pattern>
      </defs>
      <rect width={W} height={H} fill="var(--paper)" />
      <rect width={W} height={H} fill="url(#lg)" />
      <g fill="none" stroke="var(--trace)" strokeWidth=".32" strokeLinejoin="round">
        {COL.map((col, c) => col.map((lead, r) => {
          const x0 = M + c * seg * mmS, y0 = 4 + r * rowH + rowH * 0.6;
          return <g key={lead}><path d={path(lead, c * seg, seg, x0, y0)} />{c > 0 && <line x1={x0} x2={x0} y1={y0 - 4} y2={y0 + 4} strokeWidth=".2" />}</g>;
        }))}
        <path d={path('II', 0, 10, M, 4 + 3 * rowH + rowH * 0.6)} />
      </g>
      <g fontSize="3" fill="var(--ink-2)" fontWeight={600}>
        {COL.map((col, c) => col.map((lead, r) => <text key={lead} x={M + c * seg * mmS + 1} y={4 + r * rowH + 6}>{lead}</text>))}
        <text x={M + 1} y={4 + 3 * rowH + 6}>II</text>
      </g>
    </svg>
  );
}

function Viewer({ meta, all, onClose }: { meta: Meta; all: Meta[]; onClose: () => void }) {
  const [rec, setRec] = useState<Rec | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => { setRec(null); setPick(null); fetch(asset(`ptbxl/${meta.id}.json`)).then(r => r.json()).then(setRec).catch(() => setRec(null)); }, [meta.id]);
  const options = useMemo(() => {
    const others = all.filter(m => m.code !== meta.code).sort(() => Math.random() - 0.5).slice(0, 3).map(m => m.label);
    return [...others, meta.label].sort(() => Math.random() - 0.5);
  }, [meta, all]);
  const topic = meta.topic ? topicById(meta.topic) : null;
  return (
    <section className="card stack">
      <div className="row"><button className="btn sm ghost" onClick={onClose}>← All ECGs</button><span className="spacer" /><span className="tiny">PTB-XL record {meta.id} · {meta.age ? `${meta.age}-year-old ${meta.sex}` : meta.sex}</span></div>
      {rec ? <div className="real-wrap"><Paper rec={rec} label={`12-lead ECG, PTB-XL record ${rec.id}`} /></div> : <div className="real-wrap skeleton" />}
      <p className="tiny" style={{ margin: 0 }}>25 mm/s, 10 mm/mV. Each column shows 2.5 s; the bottom strip is 10 s of lead II.</p>
      <h3 style={{ margin: 0 }}>What is the main finding?</h3>
      <div className="grid grid-2" style={{ gap: 8 }}>
        {options.map((o, k) => <button key={o} className={`quiz-opt ${pick && o === meta.label ? 'correct' : ''} ${pick === o && o !== meta.label ? 'wrong' : ''}`} style={{ marginBottom: 0 }} disabled={!!pick} onClick={() => setPick(o)}><span className="opt-key">{String.fromCharCode(65 + k)}</span>{o}</button>)}
      </div>
      {pick && (
        <div className={`callout ${pick === meta.label ? 'good' : 'danger'} pop`}>
          <h4>{meta.label}</h4>
          <p className="small" style={{ margin: 0 }}>{NOTES[meta.code]}</p>
          <p className="tiny" style={{ margin: '6px 0 0' }}>Dataset labels (SCP-ECG): {Object.entries(meta.scp).map(([k, v]) => `${k}${v ? ` ${v}%` : ''}`).join(', ')}{meta.stadium ? ` · infarct stage: ${meta.stadium}` : ''}</p>
          {topic && <Link className="btn sm" style={{ marginTop: 10 }} to={`/lesson/${topic.id}`}>Lesson: {topic.title}</Link>}
        </div>
      )}
    </section>
  );
}

export default function RealEcgs() {
  const [list, setList] = useState<Meta[]>([]);
  const [open, setOpen] = useState<Meta | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { fetch(asset('ptbxl/index.json')).then(r => r.json()).then(setList).catch(() => setErr(true)); }, []);
  return (
    <div className="stack">
      <header>
        <div className="eyebrow">Real ECGs · draft set for clinical review</div>
        <h1>Real patients, real ECGs</h1>
        <p className="lede">Simulated tracings teach the pattern; real ones teach you to find it through noise, variation and overlapping findings. These come from PTB-XL, a large open dataset of clinical 12-lead ECGs. Try to name the main finding before you reveal it.</p>
      </header>
      {err && <p className="callout danger">The ECG files could not be loaded.</p>}
      {open ? <Viewer meta={open} all={list} onClose={() => setOpen(null)} /> : (
        <div className="grid grid-3">
          {list.map((m, k) => (
            <button key={m.id} className="scenario" onClick={() => setOpen(m)}>
              <span className="tiny">Case {k + 1}</span>
              <b>{m.age ? `${m.age}-year-old ${m.sex}` : 'Adult'}</b>
              <span className="small muted">12-lead ECG, 10 s · PTB-XL #{m.id}</span>
            </button>
          ))}
        </div>
      )}
      <p className="tiny">Source: Wagner P, Strodthoff N, Bousseljot RD, et al. PTB-XL, a large publicly available electrocardiography dataset (version 1.0.3). PhysioNet 2022, <a href="https://doi.org/10.13026/kfzx-aw45" target="_blank" rel="noreferrer">doi:10.13026/kfzx-aw45</a>; Sci Data 2020;7:154. Licensed under CC BY 4.0. Signals resampled from 500 to 250 Hz and baseline-centred; no other changes.</p>
    </div>
  );
}
