import { useEffect, useMemo, useRef, useState } from 'react';
import type { EcgModel } from '../ecg/model';
import type { Finding, LeadName } from '../ecg/types';
import { LEADS } from '../ecg/types';
import type { Clock } from '../lib/clock';

// Real ECG paper: 1 unit = 1 mm. 25 mm/s, 10 mm/mV.
const MM_S = 25;
const MM_MV = 10;
const FS = 500;

export interface EcgPaperProps {
  model: EcgModel;
  mode?: '12lead' | 'strip';
  leads?: LeadName[];       // strip mode: stacked strips
  duration?: number;        // strip mode seconds
  t0?: number;
  findings?: Finding[];
  selectedId?: string | null;
  onSelect?: (f: Finding | null) => void;
  calipers?: boolean;
  clock?: Clock | null;     // draws a moving cursor
  onScrub?: (t: number) => void;
  rowMm?: number;
  label?: string;
}

const LAYOUT: LeadName[][] = [['I', 'aVR', 'V1', 'V4'], ['II', 'aVL', 'V2', 'V5'], ['III', 'aVF', 'V3', 'V6']];

function pathFor(data: Float32Array, x0: number, y0: number) {
  let d = '';
  const step = 1 / FS * MM_S;
  for (let i = 0; i < data.length; i++) {
    const x = x0 + i * step, y = y0 - data[i] * MM_MV;
    d += (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2);
  }
  return d;
}

/** Stagger overlapping finding labels into rows. */
function layoutFindings(fs: Finding[], t0: number) {
  const rows: number[] = [];
  return fs.map(f => {
    const x = (f.t - t0) * MM_S;
    const w = Math.max(f.tag.length * 1.75 + 3, f.t2 ? (f.t2 - f.t) * MM_S : 0);
    let r = 0;
    while (rows[r] !== undefined && rows[r] > x - 1) r++;
    rows[r] = x + w;
    return { f, x, r };
  });
}

export default function EcgPaper(p: EcgPaperProps) {
  const mode = p.mode ?? 'strip';
  const t0 = p.t0 ?? 0;
  const dur = mode === '12lead' ? 10 : (p.duration ?? 10);
  const leads = p.leads ?? ['II'];
  const rowMm = p.rowMm ?? (mode === '12lead' ? 30 : 32);
  const margin = 6;
  const width = dur * MM_S + margin * 2;
  const rows = mode === '12lead' ? 4 : leads.length;
  const findingTop = 12; // space for labels above the first/rhythm row
  const height = rows * rowMm + findingTop + 6;
  const svgRef = useRef<SVGSVGElement>(null);
  const cursorRef = useRef<SVGLineElement>(null);
  const [cal, setCal] = useState<[number, number]>([t0 + 1, t0 + 1.84]);
  const [march, setMarch] = useState(false);
  const drag = useRef<0 | 1 | null>(null);

  const traces = useMemo(() => {
    const out: { d: string; lead: LeadName; x: number; y: number }[] = [];
    if (mode === '12lead') {
      LAYOUT.forEach((row, r) => row.forEach((lead, c) => {
        const a = t0 + c * 2.5;
        const data = p.model.sample(lead, a, a + 2.5, FS, LEADS.indexOf(lead));
        const y = findingTop + r * rowMm + rowMm * 0.6;
        out.push({ d: pathFor(data, margin + c * 2.5 * MM_S, y), lead, x: margin + c * 2.5 * MM_S, y });
      }));
      const data = p.model.sample('II', t0, t0 + 10, FS, 1);
      const y = findingTop + 3 * rowMm + rowMm * 0.6;
      out.push({ d: pathFor(data, margin, y), lead: 'II', x: margin, y });
    } else {
      leads.forEach((lead, r) => {
        const data = p.model.sample(lead, t0, t0 + dur, FS, LEADS.indexOf(lead));
        const y = findingTop + r * rowMm + rowMm * 0.62;
        out.push({ d: pathFor(data, margin, y), lead, x: margin, y });
      });
    }
    return out;
  }, [p.model, mode, t0, dur, leads.join(','), rowMm]);

  const findingRowY = mode === '12lead' ? findingTop + 3 * rowMm : findingTop;
  const placed = useMemo(() => layoutFindings([...(p.findings ?? [])].filter(f => f.t >= t0 && f.t <= t0 + dur).sort((a, b) => a.t - b.t), t0), [p.findings, t0, dur]);

  // moving cursor synced to the clock
  useEffect(() => {
    if (!p.clock) return;
    let raf = 0;
    const tick = () => {
      const t = p.clock!.now();
      const x = margin + (t - t0) * MM_S;
      if (cursorRef.current) {
        cursorRef.current.setAttribute('x1', String(x));
        cursorRef.current.setAttribute('x2', String(x));
        cursorRef.current.style.display = t >= t0 && t <= t0 + dur ? '' : 'none';
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [p.clock, t0, dur]);

  const toTime = (clientX: number) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint(); pt.x = clientX; pt.y = 0;
    const m = svg.getScreenCTM(); if (!m) return t0;
    const x = pt.matrixTransform(m.inverse()).x;
    return t0 + (x - margin) / MM_S;
  };

  const onDown = (e: React.PointerEvent) => {
    if (p.calipers) {
      const t = toTime(e.clientX);
      const which = Math.abs(t - cal[0]) < Math.abs(t - cal[1]) ? 0 : 1;
      drag.current = which;
      (e.target as Element).setPointerCapture?.(e.pointerId);
      const c: [number, number] = [...cal] as [number, number]; c[which] = t; setCal(c);
    } else if (p.onScrub) {
      p.onScrub(toTime(e.clientX));
      drag.current = 0;
      (e.target as Element).setPointerCapture?.(e.pointerId);
    }
  };
  const onMove = (e: React.PointerEvent) => {
    if (drag.current === null) return;
    const t = Math.max(t0, Math.min(t0 + dur, toTime(e.clientX)));
    if (p.calipers) { const c: [number, number] = [...cal] as [number, number]; c[drag.current] = t; setCal(c); }
    else p.onScrub?.(t);
  };
  const onUp = () => { drag.current = null; };

  const calKey = (e: React.KeyboardEvent, which: 0 | 1) => {
    const d = e.shiftKey ? 0.04 : 0.008;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const c: [number, number] = [...cal] as [number, number];
      c[which] = Math.max(t0, Math.min(t0 + dur, c[which] + (e.key === 'ArrowLeft' ? -d : d)));
      setCal(c);
    }
  };

  const dt = Math.abs(cal[1] - cal[0]);
  const xa = margin + (cal[0] - t0) * MM_S, xb = margin + (cal[1] - t0) * MM_S;
  const gridId = useMemo(() => 'g' + Math.random().toString(36).slice(2, 8), []);

  return (
    <div>
      {p.calipers && (
        <div className="ecg-toolbar small">
          <span className="pill accent mono">Δ {Math.round(dt * 1000)} ms</span>
          <span className="pill mono">{dt > 0.2 ? Math.round(60 / dt) : '—'} /min if this is one RR</span>
          <span className="pill mono">{(dt * 25).toFixed(1)} small squares</span>
          <button className="btn sm" aria-pressed={march} onClick={() => setMarch(!march)}>March out</button>
          <span className="tiny">Drag either caliper, or focus one and use ← →</span>
        </div>
      )}
      <div className="paper-wrap">
        <svg ref={svgRef} viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', minWidth: mode === '12lead' ? 720 : Math.min(720, dur * 80) }}
          role="img" aria-label={p.label ?? (mode === '12lead' ? '12-lead ECG' : `Rhythm strip, lead ${leads.join(', ')}`)}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <defs>
            <pattern id={`${gridId}s`} width="1" height="1" patternUnits="userSpaceOnUse" x={margin} y={0}>
              <path d="M1 0V1H0" fill="none" stroke="var(--grid-minor)" strokeWidth=".08" />
            </pattern>
            <pattern id={`${gridId}b`} width="5" height="5" patternUnits="userSpaceOnUse" x={margin} y={0}>
              <rect width="5" height="5" fill={`url(#${gridId}s)`} />
              <path d="M5 0V5H0" fill="none" stroke="var(--grid-major)" strokeWidth=".16" />
            </pattern>
          </defs>
          <rect width={width} height={height} fill="var(--paper)" />
          <rect x={margin} y={0} width={dur * MM_S} height={height} fill={`url(#${gridId}b)`} />

          {traces.map((tr, i) => (
            <g key={i}>
              <path d={tr.d} fill="none" stroke="var(--trace)" strokeWidth=".32" strokeLinejoin="round" strokeLinecap="round" />
              <text x={tr.x + 1.2} y={tr.y - (mode === '12lead' ? 9 : 10)} fontSize="3.2" fontWeight="600" fill="#333">{tr.lead}</text>
            </g>
          ))}
          {mode === '12lead' && [1, 2, 3].map(c => (
            <g key={c}>{[0, 1, 2].map(r => (
              <line key={r} x1={margin + c * 62.5} x2={margin + c * 62.5} y1={findingTop + r * rowMm + rowMm * 0.6 - 4} y2={findingTop + r * rowMm + rowMm * 0.6 + 4} stroke="#333" strokeWidth=".3" />
            ))}</g>
          ))}

          {/* findings */}
          {placed.map(({ f, x, r }) => {
            const sel = p.selectedId === f.id;
            const tone = f.tone === 'danger' ? 'var(--danger)' : f.tone === 'warn' ? 'var(--warn)' : 'var(--accent)';
            const y = findingRowY + 1 + r * 4.6;
            const xs = margin + x;
            const bx = f.t2 ? margin + (f.t2 - t0) * MM_S : xs;
            const traceY = mode === '12lead' ? traces[12].y : traces[0].y;
            return (
              <g key={f.id} style={{ cursor: 'pointer' }} onPointerDown={e => { e.stopPropagation(); p.onSelect?.(sel ? null : f); }}
                tabIndex={0} role="button" aria-label={`${f.title}: ${f.tag}`} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.onSelect?.(sel ? null : f); } }}>
                {f.t2 ? (
                  <>
                    <rect x={xs} y={y + 3.6} width={Math.max(0.5, bx - xs)} height={traceY - y - 2} fill={tone} opacity={sel ? 0.16 : 0.08} />
                    <path d={`M${xs} ${y + 4.4}v-1.2h${bx - xs}v1.2`} fill="none" stroke={tone} strokeWidth=".3" />
                  </>
                ) : (
                  <path d={`M${xs} ${y + 3.6}L${xs} ${traceY - 9}`} stroke={tone} strokeWidth=".22" strokeDasharray=".8 .6" opacity=".8" />
                )}
                <rect x={xs - 0.4} y={y - 0.6} rx="1.2" width={f.tag.length * 1.62 + 2.4} height="3.9" fill={sel ? tone : 'var(--surface)'} stroke={tone} strokeWidth=".25" />
                <text x={xs + 0.8} y={y + 2.3} fontSize="2.55" fontWeight="600" fill={sel ? '#fff' : tone}>{f.tag}</text>
                {!f.t2 && <path d={`M${xs - 1} ${traceY - 10}l1 1.6l1 -1.6z`} fill={tone} />}
              </g>
            );
          })}

          {/* calipers */}
          {p.calipers && (
            <g>
              {march && dt > 0.15 && Array.from({ length: 30 }, (_, k) => {
                const x = xa + (k + 1) * (xb - xa) * Math.sign(1);
                return x > margin && x < width - margin ? <line key={k} x1={x} x2={x} y1={0} y2={height} stroke="var(--accent)" strokeWidth=".18" strokeDasharray="1 1" /> : null;
              })}
              {[xa, xb].map((x, i) => (
                <g key={i} tabIndex={0} role="slider" aria-label={`Caliper ${i + 1}`} aria-valuenow={Math.round(cal[i] * 1000)} onKeyDown={e => calKey(e, i as 0 | 1)} style={{ cursor: 'ew-resize' }}>
                  <line x1={x} x2={x} y1={0} y2={height} stroke="var(--accent)" strokeWidth=".35" />
                  <rect x={x - 2} y={0} width="4" height={height} fill="transparent" />
                  <circle cx={x} cy={3} r="1.6" fill="var(--accent)" />
                </g>
              ))}
              <path d={`M${xa} 3H${xb}`} stroke="var(--accent)" strokeWidth=".3" />
            </g>
          )}

          {p.clock && <line ref={cursorRef} x1={0} x2={0} y1={0} y2={height} stroke="var(--brand)" strokeWidth=".45" opacity=".85" />}
        </svg>
      </div>
    </div>
  );
}
