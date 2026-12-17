import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Heart3D from '../components/Heart3D';
import HeartSection from '../components/HeartSection';
import { useModel } from '../components/ui';
import { qtFor } from '../ecg/engine';
import { mechanics } from '../ecg/mechanics';
import type { EcgModel } from '../ecg/model';
import { Clock } from '../lib/clock';

interface Chapter { id: string; title: string; ecg: string; from: number; to: number; text: string }

function useBeatWindow(model: EcgModel) {
  return useMemo(() => {
    model.ensure(8);
    const b = model.stream.beats.find(x => x.p !== undefined && x.qrs !== undefined && x.p > 3)!;
    const prev = [...model.stream.beats].reverse().find(x => x.qrs !== undefined && x.qrs < b.qrs!)!;
    const p = b.p!, q = b.qrs!, rr = q - prev.qrs!;
    const qt = qtFor(model.morph.qtcMs, rr);
    const start = p - 0.14, end = start + rr;
    const chapters: Chapter[] = [
      { id: 'sa', title: 'The SA node fires', ecg: 'Flat baseline', from: start, to: p + 0.005,
        text: 'Pacemaker cells in the SA node leak positive charge until they reach threshold, then fire. The node is too small to show on the ECG: the baseline stays flat.' },
      { id: 'p', title: 'The atria depolarise', ecg: 'P wave', from: p + 0.005, to: p + 0.095,
        text: 'A wave of depolarisation spreads from the SA node across both atria, right atrium first. That spreading wave is the P wave. The atria squeeze a moment later.' },
      { id: 'pr', title: 'The AV node holds the impulse', ecg: 'PR segment', from: p + 0.095, to: q,
        text: 'Conduction slows in the AV node for about a tenth of a second. The ECG is flat, but the atria are contracting and topping up the ventricles: the atrial kick.' },
      { id: 'qrs', title: 'The ventricles depolarise', ecg: 'QRS complex', from: q, to: q + 0.095,
        text: 'His bundle, bundle branches and Purkinje fibres spread the impulse through both ventricles in under 0.1 s. The septum goes first (left to right), then the free walls. Ventricular pressure rises and the mitral and tricuspid valves slam shut: the first heart sound.' },
      { id: 'st', title: 'Plateau and ejection', ecg: 'ST segment', from: q + 0.095, to: q + qt * 0.55,
        text: 'Every ventricular cell is in its plateau, so there is no voltage difference and the ST segment is flat. Pressure now exceeds the aorta: the aortic and pulmonary valves open and blood is ejected.' },
      { id: 't', title: 'The ventricles repolarise', ecg: 'T wave', from: q + qt * 0.55, to: q + qt + 0.02,
        text: 'Cells recover, epicardium before endocardium, so the T wave points the same way as the QRS. As ejection ends the aortic and pulmonary valves close: the second heart sound.' },
      { id: 'dia', title: 'Diastole: the ventricles fill', ecg: 'Baseline (TP segment)', from: q + qt + 0.02, to: end,
        text: 'Pressure falls, the mitral and tricuspid valves open and blood rushes in. Most filling is passive; the atrial kick after the next P wave adds the last fifth.' },
    ];
    return { start, end, p, q, qt, chapters };
  }, [model]);
}

/** Idealised action potentials (mV) for the timeline. */
function ap(kind: 'sa' | 'atrial' | 'av' | 'purkinje' | 'vent', t: number, onset: number, apd: number, cycle: number) {
  let x = t - onset;
  if (x < -cycle / 2) x += cycle;
  if (x > cycle / 2 + apd / 2 && kind !== 'sa') x -= cycle;
  if (kind === 'sa' || kind === 'av') {
    const rest = kind === 'sa' ? -60 : -65, thr = -40;
    if (x < 0) { const d = x + cycle - apd; return d > 0 ? rest + (thr - rest) * Math.min(1, d / (cycle - apd)) ** (kind === 'sa' ? 1 : 3) : rest; }
    if (x < 0.035) return thr + 50 * (x / 0.035);
    if (x < apd) return 10 - (10 - rest) * ((x - 0.035) / (apd - 0.035)) ** 1.6;
    return rest + (kind === 'sa' ? (thr - rest) * Math.min(1, (x - apd) / (cycle - apd)) : 0);
  }
  const rest = -88;
  if (x < 0) return rest;
  if (x < 0.002) return rest + 113 * (x / 0.002);
  const plateau = kind === 'atrial' ? 0.25 : 0.62;
  const p1 = 25 - 20 * Math.min(1, (x - 0.002) / 0.012);
  if (x < apd * plateau) return p1 - 12 * ((x - 0.014) / (apd * plateau));
  if (x < apd) { const f = (x - apd * plateau) / (apd * (1 - plateau)); return p1 - 12 - (p1 - 12 - rest) * (1 - Math.cos(f * Math.PI)) / 2; }
  return rest;
}

const ROWS = [
  { id: 'ecg', label: 'ECG lead II', h: 120 },
  { id: 'sa', label: 'SA node cell', h: 56 },
  { id: 'atrial', label: 'Atrial muscle', h: 56 },
  { id: 'av', label: 'AV node cell', h: 56 },
  { id: 'purkinje', label: 'Purkinje fibre', h: 56 },
  { id: 'vent', label: 'Ventricular muscle', h: 56 },
  { id: 'lv', label: 'LV volume', h: 70 },
  { id: 'valves', label: 'Valves', h: 52 },
] as const;
const LABEL_W = 150, TW = 1000;

function Timeline({ model, clock, win, chapter }: { model: EcgModel; clock: Clock; win: ReturnType<typeof useBeatWindow>; chapter: Chapter | undefined }) {
  const cursor = useRef<SVGLineElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const totalH = ROWS.reduce((s, r) => s + r.h, 0) + 24;
  const { start, end, p, q, qt } = win;
  const X = (t: number) => LABEL_W + ((t - start) / (end - start)) * (TW - LABEL_W - 10);
  const data = useMemo(() => {
    const n = 500, ts = Array.from({ length: n }, (_, i) => start + (i / (n - 1)) * (end - start));
    const cycle = end - start;
    const ecg = ts.map(t => model.lead('II', t));
    const curves: Record<string, number[]> = {
      sa: ts.map(t => ap('sa', t, p - 0.02, 0.17, cycle)),
      atrial: ts.map(t => ap('atrial', t, p + 0.01, 0.16, cycle)),
      av: ts.map(t => ap('av', t, p + 0.07, 0.2, cycle)),
      purkinje: ts.map(t => ap('purkinje', t, q - 0.025, qt + 0.03, cycle)),
      vent: ts.map(t => ap('vent', t, q + 0.015, qt - 0.04, cycle)),
    };
    const mech = ts.map(t => mechanics(model, t));
    return { ts, ecg, curves, mech };
  }, [model, start, end, p, q, qt]);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const t = clock.now();
      const x = X(Math.max(start, Math.min(end, t)));
      cursor.current?.setAttribute('x1', String(x)); cursor.current?.setAttribute('x2', String(x));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  const scrub = (e: React.PointerEvent) => {
    if (e.buttons !== 1 && e.type !== 'pointerdown') return;
    const r = svg.current!.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * TW;
    const t = start + ((vx - LABEL_W) / (TW - LABEL_W - 10)) * (end - start);
    clock.pause(); clock.seek(Math.max(start, Math.min(end, t)));
  };

  let y = 12;
  const rowsOut = ROWS.map(row => {
    const y0 = y; y += row.h;
    const mid = y0 + row.h / 2;
    let path = '';
    if (row.id === 'ecg') path = data.ecg.map((v, i) => `${i ? 'L' : 'M'}${X(data.ts[i]).toFixed(1)} ${(mid + 20 - v * 55).toFixed(1)}`).join('');
    else if (row.id === 'lv') path = data.mech.map((m, i) => `${i ? 'L' : 'M'}${X(data.ts[i]).toFixed(1)} ${(y0 + row.h - 8 - (m.lv - 0.3) / 0.75 * (row.h - 16)).toFixed(1)}`).join('');
    else if (row.id !== 'valves') path = data.curves[row.id].map((v, i) => `${i ? 'L' : 'M'}${X(data.ts[i]).toFixed(1)} ${(y0 + row.h - 6 - (v + 92) / 125 * (row.h - 12)).toFixed(1)}`).join('');
    const colour = row.id === 'ecg' ? 'var(--ink)' : row.id === 'lv' ? '#ff4757' : row.id === 'vent' || row.id === 'purkinje' ? '#3fb7d9' : '#f0b429';
    return (
      <g key={row.id}>
        <line x1={LABEL_W} x2={TW - 10} y1={y0 + row.h} y2={y0 + row.h} stroke="var(--line)" />
        <text x={8} y={mid + 4} className="tl-label">{row.label}</text>
        {row.id === 'valves' ? (() => {
          const bars: { k: 'mitral' | 'aortic'; c: string; label: string }[] = [{ k: 'mitral', c: '#2fbf71', label: 'Mitral open' }, { k: 'aortic', c: '#ff7a59', label: 'Aortic open' }];
          return bars.map((b, bi) => {
            const segs: [number, number][] = []; let s0: number | null = null;
            data.mech.forEach((m, i) => { const open = m[b.k] > 0.5; if (open && s0 === null) s0 = data.ts[i]; if (!open && s0 !== null) { segs.push([s0, data.ts[i]]); s0 = null; } });
            if (s0 !== null) segs.push([s0, end]);
            return <g key={b.k}>{segs.map(([a, c], i) => <rect key={i} x={X(a)} y={y0 + 8 + bi * 20} width={X(c) - X(a)} height={14} rx={7} fill={b.c} opacity={0.85} />)}
              {segs[0] && <text x={X(segs[0][0]) + 6} y={y0 + 19 + bi * 20} className="tl-chip">{b.label}</text>}</g>;
          });
        })() : <path d={path} fill="none" stroke={colour} strokeWidth={row.id === 'ecg' ? 2.2 : 1.8} />}
      </g>
    );
  });
  const ch = chapter;
  return (
    <svg ref={svg} viewBox={`0 0 ${TW} ${totalH}`} className="timeline" onPointerDown={scrub} onPointerMove={scrub} role="img" aria-label="Timeline of one heartbeat: ECG, action potentials, left ventricular volume and valve opening, with a moving cursor.">
      {ch && <rect x={X(ch.from)} y={4} width={Math.max(2, X(ch.to) - X(ch.from))} height={totalH - 8} rx={8} className="tl-band" />}
      {rowsOut}
      {[{ t: q + 0.05, l: 'S1' }, { t: q + qt - 0.02, l: 'S2' }].map(s => <g key={s.l}><line x1={X(s.t)} x2={X(s.t)} y1={12} y2={totalH - 10} stroke="#f0b429" strokeDasharray="3 4" opacity={0.7} /><text x={X(s.t) + 4} y={totalH - 12} className="tl-chip" fill="#f0b429">{s.l}</text></g>)}
      <line ref={cursor} x1={LABEL_W} x2={LABEL_W} y1={4} y2={totalH - 4} className="tl-cursor" />
    </svg>
  );
}

export default function Beat() {
  const model = useModel({ rhythm: 'nsr', options: { rate: 60 }, noise: 0 });
  const win = useBeatWindow(model);
  const [clock] = useState(() => new Clock({ paused: true }));
  const [playing, setPlaying] = useState(false);
  const [touring, setTouring] = useState(false);
  const [speed, setSpeed] = useState(0.15);
  const [voice, setVoice] = useState(false);
  const [sound, setSound] = useState(false);
  const [now, setNow] = useState(win.start);
  const tourRef = useRef(0);

  useEffect(() => { clock.seek(win.start + 0.02); setNow(win.start + 0.02); }, [clock, win]);
  useEffect(() => { clock.setSpeed(speed); }, [clock, speed]);
  // keep the clock inside this one beat, and publish the time a few times a second
  useEffect(() => {
    let raf = 0, lastPub = 0;
    const loop = (ts: number) => {
      const t = clock.now();
      if (t > win.end) clock.seek(win.start);
      if (ts - lastPub > 90) { setNow(clock.now()); lastPub = ts; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [clock, win]);

  const chapter = win.chapters.find(c => now >= c.from && now < c.to) ?? win.chapters[win.chapters.length - 1];

  const speak = (text: string) => new Promise<void>(resolve => {
    if (!voice || !('speechSynthesis' in window)) { setTimeout(resolve, 2600); return; }
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; u.lang = 'en-GB';
      u.onend = () => resolve(); u.onerror = () => resolve();
      window.speechSynthesis.speak(u);
    } catch { setTimeout(resolve, 2600); }
  });

  const runTour = async () => {
    const id = ++tourRef.current;
    setTouring(true);
    for (const c of win.chapters) {
      if (tourRef.current !== id) return;
      clock.pause(); clock.seek(c.from); clock.setSpeed(0.08); clock.play(); setPlaying(true);
      const said = speak(`${c.title}. ${c.text}`);
      const ms = ((c.to - c.from) / 0.08) * 1000;
      await new Promise(r => setTimeout(r, ms));
      if (tourRef.current !== id) return;
      clock.pause(); setPlaying(false);
      await said;
      await new Promise(r => setTimeout(r, 400));
    }
    if (tourRef.current === id) { setTouring(false); clock.setSpeed(speed); clock.play(); setPlaying(true); }
  };
  const stopTour = () => { tourRef.current++; setTouring(false); try { window.speechSynthesis?.cancel(); } catch { /* none */ } clock.setSpeed(speed); };
  useEffect(() => () => { tourRef.current++; try { window.speechSynthesis?.cancel(); } catch { /* none */ } }, []);

  const toggle = () => { if (touring) stopTour(); clock.toggle(); setPlaying(!clock.paused); };
  const goto = (c: Chapter) => { if (touring) stopTour(); clock.pause(); setPlaying(false); clock.seek((c.from + c.to) / 2); };

  return (
    <div className="stack beat-page">
      <header className="page-head">
        <div className="eyebrow">Foundations · interactive explainer</div>
        <h1>One heartbeat, in slow motion</h1>
        <p className="lede">Watch the electricity, the muscle, the valves and the blood move together, and see exactly which part of the ECG each event makes. Press <strong>Play the guided tour</strong>, or drag along the timeline.</p>
      </header>

      <div className="beat-stage">
        <Heart3D model={model} clock={clock} showLabels showVector={false} />
        <HeartSection model={model} clock={clock} sound={sound} />
      </div>

      <section className="card beat-controls">
        <div className="row">
          {touring ? <button className="btn primary" onClick={stopTour}>Stop tour</button> : <button className="btn primary" onClick={runTour}>Play the guided tour</button>}
          <button className="btn" onClick={toggle}>{playing ? 'Pause' : 'Play'}</button>
          <div className="seg" role="group" aria-label="Speed">
            {[0.08, 0.15, 0.3, 1].map(s => <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s === 1 ? 'Real time' : `${s}×`}</button>)}
          </div>
          <span className="spacer" />
          <button className="btn sm" aria-pressed={voice} onClick={() => setVoice(!voice)}>Narration voice</button>
          <button className="btn sm" aria-pressed={sound} onClick={() => setSound(!sound)}>Heart sounds</button>
        </div>
        <ol className="chapters" aria-label="Chapters">
          {win.chapters.map((c, i) => (
            <li key={c.id}><button aria-current={c.id === chapter.id} onClick={() => goto(c)}><span className="n">{i + 1}</span><span>{c.ecg}</span></button></li>
          ))}
        </ol>
        <div className="caption" aria-live="polite">
          <div className="caption-ecg">{chapter.ecg}</div>
          <h2>{chapter.title}</h2>
          <p>{chapter.text}</p>
        </div>
      </section>

      <section className="card">
        <h2>The same beat, cell by cell</h2>
        <p className="small muted">Each row shares one time axis. The ECG is the sum of what all the cells are doing; the valves and LV volume show the mechanical result. Drag across the chart to scrub.</p>
        <div className="timeline-wrap"><Timeline model={model} clock={clock} win={win} chapter={chapter} /></div>
        <p className="tiny">Timeline is stretched for clarity and is not to ECG paper scale. Action potentials are idealised shapes.</p>
      </section>
      <div className="row"><Link className="btn" to="/topic/conduction">Continue to the conduction system topic</Link><Link className="btn ghost" to="/explorer">Try the lead explorer</Link></div>
    </div>
  );
}
