import { useEffect, useRef, useState } from 'react';
import type { EcgModel } from '../ecg/model';
import type { Finding, LeadName } from '../ecg/types';
import { LEADS } from '../ecg/types';
import type { Clock } from '../lib/clock';

const FS = 250;
const WINDOW = 6; // seconds on screen (25 mm/s style sweep)
const GAP = 0.22;

/** A bedside-monitor style sweeping trace, with teaching pointers that travel with the beats. */
export default function LiveMonitor({ model, clock, lead = 'II', pointers = true, onSelect, height = 220 }: {
  model: EcgModel; clock: Clock; lead?: LeadName; pointers?: boolean; onSelect?: (f: Finding | null) => void; height?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const hrRef = useRef<HTMLSpanElement>(null);
  const hit = useRef<{ x: number; y: number; f: Finding }[]>([]);
  const [w, setW] = useState(800);

  useEffect(() => {
    const el = ref.current!.parentElement!;
    const ro = new ResizeObserver(() => setW(el.clientWidth - 20));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const cv = ref.current!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = w * dpr; cv.height = height * dpr;
    cv.style.height = height + 'px';
    const ctx = cv.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const N = WINDOW * FS;
    const buf = new Float32Array(N);
    let filled = -1; // last absolute sample index computed
    const li = LEADS.indexOf(lead);
    const css = getComputedStyle(document.documentElement);
    const traceCol = css.getPropertyValue('--monitor-trace').trim() || '#39ff7a';
    const gridCol = css.getPropertyValue('--monitor-grid').trim() || '#0f2a1a';
    const pxPerMv = height / 3.6;
    const base = height * 0.62;
    let raf = 0;

    const draw = () => {
      const t = clock.raw();
      const nowIdx = Math.floor(t * FS);
      if (nowIdx - filled > N) filled = nowIdx - N;
      for (let i = filled + 1; i <= nowIdx; i++) buf[((i % N) + N) % N] = model.lead(lead, i / FS, li);
      filled = Math.max(filled, nowIdx);

      ctx.fillStyle = '#05090d';
      ctx.fillRect(0, 0, w, height);
      ctx.strokeStyle = gridCol; ctx.lineWidth = 1;
      const pxS = w / WINDOW;
      for (let s = 0; s <= WINDOW * 5; s++) { const x = (s * pxS) / 5; ctx.globalAlpha = s % 5 === 0 ? 0.9 : 0.35; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
      for (let y = base % (pxPerMv / 2); y < height; y += pxPerMv / 2) { ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.globalAlpha = 1;

      const cursorX = ((t % WINDOW) / WINDOW) * w;
      ctx.strokeStyle = traceCol; ctx.lineWidth = 2; ctx.lineJoin = 'round';
      ctx.shadowColor = traceCol; ctx.shadowBlur = 6;
      ctx.beginPath();
      let pen = false;
      for (let px = 0; px < w; px++) {
        // the latest time drawn at this pixel
        const back = ((cursorX - px) / w) * WINDOW;
        const age = back >= 0 ? back : back + WINDOW;
        if (age < 0 || age > WINDOW - GAP || t - age < 0) { pen = false; continue; }
        const idx = Math.floor((t - age) * FS);
        const v = buf[((idx % N) + N) % N];
        const y = base - v * pxPerMv;
        if (!pen || Math.abs(px - cursorX) < 1) { ctx.moveTo(px, y); pen = true; } else ctx.lineTo(px, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      // leading dot
      const vNow = buf[((nowIdx % N) + N) % N];
      ctx.fillStyle = '#d8ffe5'; ctx.beginPath(); ctx.arc(cursorX, base - vNow * pxPerMv, 3, 0, Math.PI * 2); ctx.fill();

      // pointers
      hit.current = [];
      if (pointers) {
        const fs = model.stream.findings;
        let row = 0; let lastX = -999;
        for (const f of fs) {
          if (f.t > t || f.t < t - WINDOW + GAP + 0.1) continue;
          const age = t - f.t;
          let x = cursorX - (age / WINDOW) * w; if (x < 0) x += w;
          if (Math.abs(x - lastX) < 70) row = (row + 1) % 3; else row = 0;
          lastX = x;
          const col = f.tone === 'danger' ? '#ff6b73' : f.tone === 'warn' ? '#ffb547' : '#7cc4ff';
          const y = 16 + row * 20;
          const fade = Math.min(1, (WINDOW - GAP - age) / 0.8);
          ctx.globalAlpha = Math.max(0, fade) * (f.callout ? 1 : 0.75);
          ctx.strokeStyle = col; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x, base - 0.6 * pxPerMv); ctx.stroke(); ctx.setLineDash([]);
          ctx.font = `${f.callout ? 600 : 500} 12px Inter, system-ui, sans-serif`;
          const tw = ctx.measureText(f.tag).width + 12;
          ctx.fillStyle = f.callout ? col : 'rgba(0,0,0,.6)';
          ctx.beginPath(); ctx.roundRect(x - 4, y - 6, tw, 18, 9); ctx.fill();
          if (!f.callout) { ctx.strokeStyle = col; ctx.stroke(); }
          ctx.fillStyle = f.callout ? '#05090d' : col;
          ctx.fillText(f.tag, x + 2, y + 7);
          if (f.t2 && f.t2 <= t) {
            const x2 = x + ((f.t2 - f.t) / WINDOW) * w;
            ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, base + 0.55 * pxPerMv); ctx.lineTo(x2, base + 0.55 * pxPerMv); ctx.stroke();
          }
          ctx.globalAlpha = 1;
          hit.current.push({ x: x + tw / 2 - 4, y, f });
        }
      }

      // heart rate from the last two QRS complexes
      if (hrRef.current) {
        const bs = model.stream.beats;
        let q1: number | undefined, q2: number | undefined;
        for (let i = bs.length - 1; i >= 0; i--) { const q = bs[i].qrs; if (q !== undefined && q <= t) { if (q1 === undefined) q1 = q; else { q2 = q; break; } } }
        const seg = model.stream.segments.find(s => t >= s.from && t <= s.to && (s.kind === 'vf' || s.kind === 'torsades'));
        const hr = seg ? '---' : q1 !== undefined && q2 !== undefined && t - q1 < 4 ? String(Math.round(60 / (q1 - q2))) : '0';
        if (hrRef.current.textContent !== hr) hrRef.current.textContent = hr;
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [model, clock, lead, pointers, w, height]);

  const onClick = (e: React.MouseEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    let best: Finding | null = null, bd = 40;
    for (const h of hit.current) { const d = Math.hypot(h.x - x, (h.y - y) * 1.5); if (d < bd) { bd = d; best = h.f; } }
    if (best) { clock.pause(); onSelect?.(best); }
  };

  return (
    <div className="monitor">
      <div className="monitor-head">
        <span className="lbl">HR</span><span className="hr" ref={hrRef} aria-live="off">--</span><span className="lbl">/min</span>
        <span className="spacer" />
        <span className="lbl">LEAD {lead} · 25 mm/s</span>
      </div>
      <canvas ref={ref} onClick={onClick} aria-label={`Live monitor, lead ${lead}. Tap a pointer to pause and read it.`} />
    </div>
  );
}
