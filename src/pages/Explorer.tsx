import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Heart3D from '../components/Heart3D';
import { useModel } from '../components/ui';
import type { EcgSpec } from '../ecg/model';
import type { LeadName, Vec3 } from '../ecg/types';
import { Clock } from '../lib/clock';

type Plane = 'frontal' | 'horizontal';
const LIMB: [string, number][] = [['I', 0], ['II', 60], ['III', 120], ['aVF', 90], ['aVL', -30], ['aVR', -150]];
const CHEST: [string, number][] = [['V1', 115], ['V2', 95], ['V3', 75], ['V4', 55], ['V5', 30], ['V6', 5]];
const PRESETS: { id: string; label: string; spec: EcgSpec; note: string; chestNote: string }[] = [
  { id: 'normal', label: 'Normal heart', spec: { rhythm: 'nsr', options: { rate: 72 }, noise: 0 }, note: 'The main QRS vector points down and to the left (about +60°), so leads near +60° see a tall R wave and aVR, on the opposite side, sees it all negative.', chestNote: 'Septal activation goes left to right, then the big left-ventricular wave goes left and back. So V1 shows a small r and deep S, the R wave grows across the chest, and the transition (R equals S) sits around V3 to V4.' },
  { id: 'lafb', label: 'Left anterior fascicular block', spec: { rhythm: 'nsr', options: { rate: 72 }, morph: { fascicular: 'lafb' }, noise: 0 }, note: 'Activation now travels up and to the left, so the axis swings to about −60°: positive in I and aVL, negative in II, III and aVF.', chestNote: 'The chest leads change little in LAFB. Its signature is in the limb leads, so switch back to the front view.' },
  { id: 'rbbb', label: 'Right bundle branch block', spec: { rhythm: 'nsr', options: { rate: 72 }, morph: { bbb: 'rbbb', qrsMs: 130 }, noise: 0 }, note: 'The right ventricle activates late, so a final vector points right and forward. Put the electrode at V1 to see the late R′.', chestNote: 'The late right-ventricular vector points right and forward, toward V1. That is why V1 shows rSR′ and V6 shows a broad, slurred S wave.' },
  { id: 'inferior', label: 'Inferior STEMI', spec: { rhythm: 'nsr', options: { rate: 72 }, morph: { stTerritory: 'inferior', stMv: 0.3 }, noise: 0 }, note: 'The injury current points down toward the inferior wall. Electrodes below the heart (II, III, aVF) show ST elevation; electrodes above (aVL) see the same current going away, as ST depression.', chestNote: 'An inferior injury current points down, nearly at right angles to the chest plane, so the chest leads change little. Look for reciprocal ST depression in aVL instead.' },
  { id: 'anterior', label: 'Anterior STEMI', spec: { rhythm: 'nsr', options: { rate: 72 }, morph: { stTerritory: 'anterior', stMv: 0.3 }, noise: 0 }, note: 'The injury current points forward. Switch to the chest leads: V2 to V4 face it head on.', chestNote: 'Move the electrode between V1 and V4: the injury current points toward them, so the ST segment lifts. Swing round to the back and the same current shows as ST depression.' },
];

const dirFor = (plane: Plane, deg: number): Vec3 => {
  const a = (deg * Math.PI) / 180;
  return plane === 'frontal' ? [Math.cos(a), Math.sin(a), 0] : [Math.cos(a), 0, Math.sin(a)];
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const angDiff = (a: number, b: number) => { let d = ((a - b) % 360 + 540) % 360 - 180; return Math.abs(d); };

export default function Explorer() {
  const [plane, setPlane] = useState<Plane>('frontal');
  const [angle, setAngle] = useState(60);
  const [preset, setPreset] = useState(PRESETS[0]);
  const model = useModel(preset.spec);
  const [clock] = useState(() => new Clock({ loop: 2.5 }));
  const [slow, setSlow] = useState(false);
  useEffect(() => { clock.setSpeed(slow ? 0.3 : 1); }, [clock, slow]);
  const dir = dirFor(plane, angle);
  const refs = plane === 'frontal' ? LIMB : CHEST;
  const nearest = refs.reduce((b, r) => (angDiff(r[1], angle) < angDiff(b[1], angle) ? r : b), refs[0]);
  const exact = angDiff(nearest[1], angle) < 4;
  const gain = plane === 'horizontal' ? 1.8 : 1;

  const trace = useMemo(() => {
    const fs = 250, n = 2.5 * fs, ys: number[] = [];
    // On a standard lead, show exactly what the 12-lead shows; between leads, project the heart vector.
    if (exact) for (let i = 0; i < n; i++) ys.push(model.lead(nearest[0] as LeadName, i / fs));
    else for (let i = 0; i < n; i++) ys.push(dot(model.vector(i / fs), dir) * gain);
    return ys;
  }, [model, dir[0], dir[1], dir[2], gain, exact, nearest[0]]); // eslint-disable-line react-hooks/exhaustive-deps

  // dial interaction
  const svg = useRef<SVGSVGElement>(null);
  const arrow = useRef<SVGLineElement>(null);
  const cursor = useRef<SVGCircleElement>(null);
  const drag = (e: React.PointerEvent) => {
    if (e.type === 'pointermove' && e.buttons !== 1) return;
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 400 - 200, y = ((e.clientY - r.top) / r.height) * 400 - 200;
    // frontal: screen right = patient left = 0°, down = +90°. horizontal (viewed from below): right = patient left, up = anterior.
    let a = plane === 'frontal' ? (Math.atan2(y, x) * 180) / Math.PI : (Math.atan2(-y, x) * 180) / Math.PI;
    for (const r2 of refs) if (angDiff(r2[1], a) < 6) a = r2[1];
    setAngle(Math.round(a));
  };
  const toXY = (deg: number, r: number): [number, number] => { const a = (deg * Math.PI) / 180; return plane === 'frontal' ? [Math.cos(a) * r, Math.sin(a) * r] : [Math.cos(a) * r, -Math.sin(a) * r]; };
  const [ex, ey] = toXY(angle, 150);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const t = clock.now();
      const v = model.vector(t);
      const vx = v[0], vy = plane === 'frontal' ? v[1] : -v[2];
      const L = 70;
      arrow.current?.setAttribute('x2', String(vx * L)); arrow.current?.setAttribute('y2', String(vy * L));
      const i = Math.floor((t / 2.5) * trace.length);
      const yv = trace[Math.min(trace.length - 1, i)] ?? 0;
      cursor.current?.setAttribute('cx', String((t / 2.5) * 600)); cursor.current?.setAttribute('cy', String(100 - yv * 60));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [clock, model, plane, trace]);

  const path = trace.map((v, i) => `${i ? 'L' : 'M'}${((i / trace.length) * 600).toFixed(1)} ${(100 - v * 60).toFixed(1)}`).join('');
  const qrsSign = (() => { let mx = 0, mn = 0; trace.slice(0, 250).forEach(v => { mx = Math.max(mx, v); mn = Math.min(mn, v); }); return (mx + mn) / Math.max(1e-6, mx - mn); })();

  return (
    <div className="stack">
      <header className="page-head">
        <div className="eyebrow">Foundations · interactive</div>
        <h1>Lead explorer</h1>
        <p className="lede">A lead is a viewpoint. Drag the electrode around the heart and watch the waveform change: electricity flowing <strong>toward</strong> the positive electrode draws an upward wave, flowing <strong>away</strong> draws a downward one.</p>
      </header>

      <section className="card">
        <div className="row">
          <div className="seg" role="group" aria-label="Plane">
            <button aria-pressed={plane === 'frontal'} onClick={() => { setPlane('frontal'); setAngle(60); }}>Limb leads (front view)</button>
            <button aria-pressed={plane === 'horizontal'} onClick={() => { setPlane('horizontal'); setAngle(75); }}>Chest leads (cross-section)</button>
          </div>
          <label className="small muted">Heart <select value={preset.id} onChange={e => setPreset(PRESETS.find(p => p.id === e.target.value)!)}>{PRESETS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          <button className="btn sm" aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow motion</button>
        </div>
        <div className="explorer-grid">
          <svg ref={svg} viewBox="-200 -200 400 400" className="dial" onPointerDown={drag} onPointerMove={drag} role="slider" aria-label="Electrode position" aria-valuenow={angle} aria-valuemin={-180} aria-valuemax={180} tabIndex={0}
            onKeyDown={e => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setAngle(a => a + 5); if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setAngle(a => a - 5); }}>
            <defs>
              <radialGradient id="dialbg"><stop offset="0" stopColor="#1d2638" /><stop offset="1" stopColor="#0a0d14" /></radialGradient>
              <linearGradient id="posHalf" x1="0" x2="1"><stop offset="0" stopColor="#3fb7d9" stopOpacity="0" /><stop offset="1" stopColor="#3fb7d9" stopOpacity=".22" /></linearGradient>
            </defs>
            <rect x={-200} y={-200} width={400} height={400} rx={18} fill="url(#dialbg)" />
            {plane === 'frontal'
              ? <path d="M-70 -185 C -110 -150 -150 -120 -150 -60 L -150 190 L 150 190 L 150 -60 C 150 -120 110 -150 70 -185" fill="none" stroke="#33405a" strokeWidth={3} />
              : <ellipse cx={0} cy={0} rx={188} ry={162} fill="none" stroke="#33405a" strokeWidth={3} />}
            {plane === 'horizontal' && <><text x={0} y={-172} className="dial-note" textAnchor="middle">Front (sternum)</text><text x={0} y={182} className="dial-note" textAnchor="middle">Back (spine)</text></>}
            {plane === 'frontal' && <><text x={-188} y={-170} className="dial-note">Patient's right</text><text x={188} y={-170} className="dial-note" textAnchor="end">Patient's left</text></>}
            <circle r={150} fill="none" stroke="#2a3550" strokeDasharray="4 6" />
            {/* heart */}
            <g transform={plane === 'frontal' ? 'rotate(-35) scale(1.1)' : 'translate(10 -10) rotate(-30)'}>
              <path d="M0 -48 C 34 -66 64 -36 52 4 C 44 34 18 52 6 70 C -8 52 -40 30 -50 2 C -62 -36 -30 -64 0 -48 Z" fill="#8e2333" stroke="#c45563" strokeWidth={2} opacity={0.9} />
            </g>
            {/* lead axis and positive half */}
            <g transform={`rotate(${plane === 'frontal' ? angle : -angle})`}>
              <rect x={0} y={-60} width={170} height={120} fill="url(#posHalf)" />
              <line x1={-165} x2={165} y1={0} y2={0} stroke="#7cc4ff" strokeDasharray="6 5" strokeWidth={2} />
            </g>
            {refs.map(([name, a]) => { const [x, y] = toXY(a, plane === 'frontal' ? 178 : 124); return <g key={name}><circle cx={toXY(a, 150)[0]} cy={toXY(a, 150)[1]} r={4} fill="#5b6b8c" /><text x={x} y={y + 4} textAnchor="middle" className="dial-lead" opacity={name === nearest[0] ? 1 : 0.6}>{name}</text></g>; })}
            <line ref={arrow} x1={0} y1={0} x2={0} y2={0} stroke="#ffe8a3" strokeWidth={4} strokeLinecap="round" markerEnd="" />
            <circle r={5} fill="#ffe8a3" />
            <g transform={`translate(${ex} ${ey})`} style={{ cursor: 'grab' }}>
              <circle r={20} fill="#7cc4ff" opacity={0.25} />
              <circle r={12} fill="#7cc4ff" stroke="#fff" strokeWidth={2} />
              <text y={5} textAnchor="middle" className="dial-plus">+</text>
            </g>
          </svg>
          <div className="stack" style={{ minWidth: 0 }}>
            <div className="lead-readout">
              <div className="eyebrow">{plane === 'frontal' ? `Electrode at ${angle > 0 ? '+' : ''}${angle}°` : `Electrode at ${angle}° round the chest`}</div>
              <h2>{exact ? `You are recording lead ${nearest[0]}` : `Between leads (closest: ${nearest[0]})`}</h2>
              <p className="small" style={{ margin: 0 }}>{qrsSign > 0.35 ? 'The QRS is mostly positive: the main wave of depolarisation travels toward this electrode.' : qrsSign < -0.35 ? 'The QRS is mostly negative: the main wave travels away from this electrode.' : 'The QRS is equiphasic: the main wave travels at right angles to this lead. That is how you find the axis quickly.'}</p>
            </div>
            <svg viewBox="0 -10 600 220" className="lead-trace" role="img" aria-label="Live waveform seen from the electrode">
              <defs><pattern id="g5" width="15" height="15" patternUnits="userSpaceOnUse"><path d="M15 0H0V15" fill="none" stroke="var(--grid-minor)" strokeWidth="0.6" /></pattern></defs>
              <rect x={0} y={-10} width={600} height={220} fill="var(--paper)" />
              <rect x={0} y={-10} width={600} height={220} fill="url(#g5)" />
              <line x1={0} x2={600} y1={100} y2={100} stroke="var(--grid-major)" strokeWidth={0.8} />
              <path d={path} fill="none" stroke="var(--trace)" strokeWidth={2} />
              <circle ref={cursor} r={5} fill="var(--brand)" />
            </svg>
            <div className="callout"><div className="small">{plane === 'frontal' ? preset.note : preset.chestNote}</div></div>
          </div>
        </div>
      </section>

      <section className="card">
        <h2>The same lead in 3D</h2>
        <p className="small muted">The blue dashed line is your lead's axis through the heart; the yellow arrow is the heart vector. The trace is the shadow of the arrow on that line.</p>
        <Heart3D model={model} clock={clock} axis={{ dir, label: exact ? nearest[0] : 'your lead' }} showLabels={false} />
      </section>
      <div className="row"><Link className="btn" to="/topic/axis">Continue to cardiac axis</Link><Link className="btn ghost" to="/beat">One heartbeat, in slow motion</Link></div>
    </div>
  );
}
