import { asset } from '../lib/asset';
// Home-page heart: one four-chamber section with the conduction system, driven by the shared ECG clock.
// The 3D work lives in heart/section/scene.ts and is loaded lazily, so pages without it don't pay for three.js.
import { useEffect, useRef, useState } from 'react';
import type { EcgModel } from '../ecg/model';
import type { Clock } from '../lib/clock';
import type { SectionScene, Step } from './heart/section/scene';

const BASE = asset('models/bp3d-section/');
const CREDIT = 'Heart anatomy: BodyParts3D, © The Database Center for Life Science, CC BY 4.0. Modified by WaveMentor. Conduction system drawn by WaveMentor.';

// Step wording follows the approved plan; anatomy, timings and wording await Signe's clinical review.
const STEPS: { n: Exclude<Step, 0 | 5>; title: string; ecg: string; say: string; target: number }[] = [
  { n: 1, title: 'SA node fires', ecg: 'start of P', say: 'The sinoatrial node in the high right atrium fires. This starts the P wave.', target: 0.03 },
  { n: 2, title: 'Atria depolarise', ecg: 'P wave', say: 'The impulse spreads through both atria, along the internodal tracts and Bachmann’s bundle. This is the P wave.', target: 0.6 },
  { n: 3, title: 'AV nodal delay', ecg: 'PR segment', say: 'Conduction slows in the AV node, giving the ventricles time to fill. This is the flat PR segment.', target: 1.55 },
  { n: 4, title: 'His, bundles, Purkinje', ecg: 'QRS', say: 'The impulse runs down the bundle of His, the left and right bundle branches and the Purkinje fibres. The septum activates first, then both ventricles. This is the QRS complex.', target: 2.6 },
];
const CAPTION: Record<Step, string> = {
  0: 'Diastole: the ventricles fill and the next beat waits for the SA node',
  1: 'SA node fires → start of the P wave',
  2: 'Atria depolarise → P wave',
  3: 'AV nodal delay → PR segment',
  4: 'His, bundle branches, Purkinje → QRS',
  5: 'Ventricles recover → ST segment and T wave',
};

interface Label { text: string; short?: string; anchor: string; side: 'l' | 'r'; y: number; key: boolean }
const LABELS: Label[] = [
  { text: 'SA node', anchor: 'SA', side: 'l', y: 0.2, key: true },
  { text: 'Internodal tracts', anchor: 'post@0.3', side: 'l', y: 0.33, key: false },
  { text: 'AV node', anchor: 'AVN', side: 'l', y: 0.46, key: true },
  { text: 'Right bundle', anchor: 'rbb@0.3', side: 'l', y: 0.6, key: true },
  { text: 'Purkinje fibres', anchor: 'purkR@0.6', side: 'l', y: 0.8, key: false },
  { text: 'Bachmann’s bundle', anchor: 'bach2@0.6', side: 'r', y: 0.2, key: false },
  { text: 'Bundle of His', anchor: 'his@0.6', side: 'r', y: 0.36, key: true },
  { text: 'Left bundle', anchor: 'lbb@0.6', side: 'r', y: 0.5, key: true },
  { text: 'Purkinje fibres', anchor: 'purkL@0.6', side: 'r', y: 0.78, key: true },
];
const CHAMBERS = ['RA', 'RV', 'LA', 'LV'];

export interface HeartSection3DProps { model: EcgModel; clock: Clock; labels?: boolean }

export default function HeartSection3D({ model, clock, labels: labelsDefault = true }: HeartSection3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const live = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const modelRef = useRef(model); modelRef.current = model;
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [step, setStep] = useState<Step>(0);
  const [labels, setLabels] = useState(labelsDefault);
  const [paused, setPaused] = useState(clock.paused);
  const [narrow, setNarrow] = useState(false);
  const [beat, setBeat] = useState<ReturnType<typeof miniBeat>>(null);
  const labelsRef = useRef(labels); labelsRef.current = labels;
  const tauOf = useRef<((t: number) => { tau: number; fade: number; step: Step }) | null>(null);

  useEffect(() => {
    const el = host.current!; let disposed = false; let scene: SectionScene | null = null; let raf = 0;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = matchMedia('(pointer: coarse)').matches;
    let visible = true;
    const io = new IntersectionObserver(es => { visible = es[0]?.isIntersecting ?? true; }, { threshold: 0 }); io.observe(el);
    let ro: ResizeObserver | null = null;
    (async () => {
      try {
        const mod = await import('./heart/section/scene');
        const { data, bin } = await mod.loadSectionData(BASE);
        if (disposed) return;
        const probe = document.createElement('canvas');
        if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('no webgl');
        scene = mod.createSectionScene(el, data, bin, { reducedMotion: reduced, coarse });
        tauOf.current = (t: number) => mod.tauFromActivation(modelRef.current.activation(t));
        const canvas = el.querySelector('canvas')!;
        canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); setStatus('failed'); });
        const resize = () => { const r = el.getBoundingClientRect(); scene?.setSize(Math.max(1, r.width), Math.max(1, r.height)); setNarrow(r.width < 520); };
        ro = new ResizeObserver(resize); ro.observe(el); resize();
        if (reduced) { clock.pause(); setPaused(true); }
        setStatus('ready');
        setBeat(miniBeat(modelRef.current, tauOf.current));
        let last: Step = -1 as Step; const t0 = performance.now();
        const loop = () => {
          raf = requestAnimationFrame(loop);
          if (!visible || document.hidden || !scene) return;
          const st = tauOf.current!(clock.now());
          scene.frame(st.tau, st.fade, (performance.now() - t0) / 1000);
          (window as unknown as { heartState: unknown }).heartState = st;
          if (st.step !== last) { last = st.step; setStep(st.step); if (caption.current) caption.current.textContent = CAPTION[st.step]; }
          placeLabels(scene);
        };
        loop();
        (window as unknown as { heartReady: boolean; heartInfo: () => unknown }).heartReady = true;
        (window as unknown as { heartInfo: () => unknown }).heartInfo = () => scene?.info;
      } catch (e) {
        console.warn('Heart section unavailable:', e);
        if (!disposed) setStatus('failed');
      }
    })();
    const placeLabels = (s: SectionScene) => {
      const g = svg.current; if (!g) return;
      g.style.display = labelsRef.current ? '' : 'none';
      if (!labelsRef.current) return;
      const W = el.clientWidth, H = el.clientHeight, small = W < 520;
      for (const node of Array.from(g.querySelectorAll<SVGGElement>('g[data-anchor]'))) {
        const L = LABELS[+node.dataset.i!]; const p = s.project(L.anchor);
        const hide = !p || (small && !L.key);
        node.style.display = hide ? 'none' : '';
        if (hide || !p) continue;
        const tx = node.querySelector('text')!, ln = node.querySelector('path')!, dot = node.querySelector('circle')!;
        const lx = L.side === 'l' ? 10 : W - 10, ly = H * L.y;
        tx.setAttribute('x', String(lx)); tx.setAttribute('y', String(ly));
        const bw = (tx as SVGTextElement).getComputedTextLength();
        const ex = L.side === 'l' ? lx + bw + 5 : lx - bw - 5;
        ln.setAttribute('d', `M${ex},${ly - 4} L${p.x.toFixed(1)},${p.y.toFixed(1)}`);
        dot.setAttribute('cx', p.x.toFixed(1)); dot.setAttribute('cy', p.y.toFixed(1));
      }
      for (const node of Array.from(g.querySelectorAll<SVGTextElement>('text[data-chamber]'))) {
        const p = s.project(node.dataset.chamber!); if (!p) continue;
        node.setAttribute('x', p.x.toFixed(1)); node.setAttribute('y', p.y.toFixed(1));
      }
    };
    return () => { disposed = true; cancelAnimationFrame(raf); io.disconnect(); ro?.disconnect(); scene?.dispose(); };
  }, [clock]);

  // tapping a step pauses the beat at that moment, so the heart and the trace can be compared at leisure
  const goTo = (n: number) => {
    const f = tauOf.current; if (!f) return;
    const want = STEPS.find(s => s.n === n)!.target;
    let best = -1, bestErr = Infinity, inRun = false;
    for (let t = clock.now(); t < clock.now() + 3; t += 0.004) {
      const s = f(t);
      if (s.step === n) { inRun = true; const e = Math.abs(s.tau - want); if (e < bestErr) { bestErr = e; best = t; } }
      else if (inRun) break;
    }
    if (best < 0) return;
    clock.pause(); clock.seek(best); setPaused(true);
    if (live.current) live.current.textContent = `Step ${n}: ${STEPS[n - 1].say}`;
  };
  const togglePlay = () => { if (clock.paused) { clock.play(); setPaused(false); } else { clock.pause(); setPaused(true); } };

  const activeStep = step >= 1 && step <= 4 ? step : null;

  return (
    <div className="hs3d">
      <div className="hs3d-view" ref={host} role="img" aria-label={`Four-chamber section of the heart showing the conduction system in time with the ECG. ${CAPTION[step]}.`}>
        {status !== 'ready' && <img className="hs3d-poster" src={BASE + 'poster.jpg'} alt="" aria-hidden="true" />}
        {status === 'failed' && <p className="hs3d-fallback small">The live 3D view isn&rsquo;t available on this device. The picture shows the same section: the impulse starts at the SA node, crosses the atria, pauses in the AV node, then runs down the His bundle, both bundle branches and the Purkinje fibres.</p>}
        <div className="phase" ref={caption} aria-hidden="true">{CAPTION[step]}</div>
        <svg ref={svg} className="hs3d-labels" aria-hidden="true" style={status === 'ready' ? undefined : { display: 'none' }}>
          {CHAMBERS.map(c => <text key={c} data-chamber={c} className="chamber" textAnchor="middle">{c}</text>)}
          {LABELS.map((L, i) => (
            <g key={i} data-anchor={L.anchor} data-i={i}>
              <path /><circle r="2.4" /><text textAnchor={L.side === 'l' ? 'start' : 'end'}>{narrow && L.short ? L.short : L.text}</text>
            </g>
          ))}
        </svg>
        <div className="hs3d-tools">
          {status === 'ready' && <button type="button" aria-pressed={labels} onClick={() => setLabels(v => !v)}>Labels</button>}
          <button type="button" onClick={togglePlay} aria-label={paused ? 'Play the heartbeat' : 'Pause the heartbeat'}>{paused ? '▶ Play' : '❚❚ Pause'}</button>
        </div>
        <span className="hs3d-credit">{CREDIT}</span>
      </div>
      <div className="hs3d-steps">
        <ol>
          {STEPS.map(s => (
            <li key={s.n}>
              <button type="button" className={activeStep === s.n ? 'on' : ''} aria-current={activeStep === s.n ? 'step' : undefined} onClick={() => goTo(s.n)}>
                <span className="n">{s.n}</span><span><b>{s.title}</b><small>{s.ecg}</small></span>
              </button>
            </li>
          ))}
        </ol>
        {beat && (
          <svg className="hs3d-beat" viewBox={`0 0 ${beat.w} 40`} preserveAspectRatio="none" aria-hidden="true">
            {beat.bands.map(b => <rect key={b.n} x={b.x0} width={Math.max(1, b.x1 - b.x0)} y="0" height="40" className={activeStep === b.n ? 'on' : ''} />)}
            <path d={beat.d} />
          </svg>
        )}
        <div className="sr-only" aria-live="polite" ref={live} />
      </div>
    </div>
  );
}

// one beat of lead II with the time bands of steps 1-4, taken from the live model so it matches the monitor
function miniBeat(model: EcgModel, tauOf: ((t: number) => { step: Step }) | null) {
  if (!tauOf) return null;
  let start = -1;
  for (let t = 0.5; t < 6; t += 0.002) { if (tauOf(t).step === 1 && tauOf(t - 0.002).step !== 1) { start = t; break; } }
  if (start < 0) return null;
  const t0 = start - 0.06, t1 = start + 0.62, w = 300, n = 240;
  const ys: number[] = []; for (let i = 0; i <= n; i++) ys.push(model.lead('II', t0 + (t1 - t0) * i / n));
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const d = ys.map((v, i) => `${i ? 'L' : 'M'}${(i / n * w).toFixed(1)},${(36 - (v - lo) / Math.max(1e-6, hi - lo) * 32).toFixed(1)}`).join('');
  const bands: { n: number; x0: number; x1: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const s = tauOf(t0 + (t1 - t0) * i / n).step, x = i / n * w;
    if (s < 1 || s > 4) continue;
    const b = bands.find(q => q.n === s); if (b) b.x1 = x; else bands.push({ n: s, x0: x, x1: x });
  }
  return { d, bands, w };
}
