import { useMemo, useState } from 'react';
import EcgPaper from '../components/EcgPaper';
import Heart3D from '../components/Heart3D';
import { useClock, useModel } from '../components/ui';
import type { LeadName, Morph, ST_Territory } from '../ecg/types';

type Preset = { name: string; m: Partial<Morph>; k?: number };
const PRESETS: Preset[] = [
  { name: 'Normal', m: {} },
  { name: 'LAFB (left axis)', m: { fascicular: 'lafb' } },
  { name: 'RBBB', m: { bbb: 'rbbb', qrsMs: 130 } },
  { name: 'LBBB', m: { bbb: 'lbbb', qrsMs: 150 } },
  { name: 'LVH with strain', m: { lvh: true } },
  { name: 'Inferior STEMI', m: { stTerritory: 'inferior', stMv: 0.35 } },
  { name: 'Anterior STEMI', m: { stTerritory: 'anterior', stMv: 0.35 } },
  { name: 'Pericarditis', m: { stTerritory: 'diffuse', stMv: 0.18, prDepression: 0.06 } },
  { name: 'Wellens (deep T inversion)', m: { tInvert: 'anterior', wellens: true } },
  { name: 'de Winter T waves', m: { deWinter: true } },
  { name: 'WPW', m: { delta: true } },
  { name: 'Hypothermia (Osborn)', m: { osborn: 0.25 } },
  { name: 'Long QT', m: { qtcMs: 540 } },
];

/** Map serum potassium to ECG changes (a teaching simplification of the typical sequence). */
function potassiumMorph(k: number): Partial<Morph> {
  if (k <= 3.0) return { tAmp: 0.45, uAmp: 0.18, qtcMs: 470 };
  if (k < 3.5) return { tAmp: 0.75, uAmp: 0.08 };
  if (k <= 5.5) return {};
  if (k <= 6.5) return { tPeaked: true };
  if (k <= 7.5) return { tPeaked: true, pAmp: 0.4, prMs: 230, qrsMs: 125 };
  if (k <= 8.5) return { tPeaked: true, pAmp: 0.1, prMs: 260, qrsMs: 160 };
  return { sineWave: true, pAmp: 0, qrsMs: 200 };
}

const TERR: ST_Territory[] = ['none', 'inferior', 'anterior', 'anteroseptal', 'lateral', 'highLateral', 'posterior', 'diffuse', 'avr'];

export default function Playground() {
  const [base, setBase] = useState<Partial<Morph>>({});
  const [axis, setAxis] = useState(60);
  const [st, setSt] = useState<ST_Territory>('none');
  const [stMv, setStMv] = useState(0.3);
  const [k, setK] = useState(4.5);
  const [rate, setRate] = useState(72);
  const [heartLead, setHeartLead] = useState<LeadName>('II');
  const morph = useMemo<Partial<Morph>>(() => ({
    ...base, axis, ...(st !== 'none' ? { stTerritory: st, stMv } : {}), ...potassiumMorph(k),
  }), [base, axis, st, stMv, k]);
  const model = useModel({ rhythm: 'nsr', options: { rate }, morph, noise: 0.004 });
  const clock = useClock(4, false);

  return (
    <div className="stack">
      <div>
        <h1>12-lead playground</h1>
        <p className="muted" style={{ maxWidth: 780 }}>Change one thing and watch all twelve leads respond. Move the injury to a different wall and see where the ST elevation and the reciprocal depression appear. Raise the potassium and watch the T waves peak and the QRS widen.</p>
      </div>
      <div className="card">
        <div className="row" style={{ marginBottom: 12 }}>
          <span className="small muted">Start from:</span>
          <div className="seg" style={{ flexWrap: 'wrap' }}>
            {PRESETS.map(p => <button key={p.name} aria-pressed={JSON.stringify(base) === JSON.stringify(p.m)} onClick={() => { setBase(p.m); setSt('none'); setAxis(60); setK(4.5); }}>{p.name}</button>)}
          </div>
        </div>
        <div className="grid grid-3" style={{ marginBottom: 14 }}>
          <label className="field">QRS axis <span className="val">{axis}°</span>
            <input type="range" min={-90} max={180} step={5} value={axis} onChange={e => setAxis(+e.target.value)} />
          </label>
          <label className="field">Heart rate <span className="val">{rate}/min</span>
            <input type="range" min={40} max={150} step={1} value={rate} onChange={e => setRate(+e.target.value)} />
          </label>
          <label className="field">Serum potassium <span className="val">{k.toFixed(1)} mmol/L</span>
            <input type="range" min={2.5} max={9.5} step={0.1} value={k} onChange={e => setK(+e.target.value)} />
          </label>
          <label className="field">ST injury territory
            <select style={{ width: '100%', marginTop: 4 }} value={st} onChange={e => setSt(e.target.value as ST_Territory)}>
              {TERR.map(t => <option key={t} value={t}>{t === 'none' ? 'None' : t === 'avr' ? 'aVR pattern (LMCA / 3-vessel)' : t === 'highLateral' ? 'High lateral' : t[0].toUpperCase() + t.slice(1)}</option>)}
            </select>
          </label>
          <label className="field">ST shift size <span className="val">{(stMv * 10).toFixed(1)} mm</span>
            <input type="range" min={0.05} max={0.6} step={0.05} value={stMv} onChange={e => setStMv(+e.target.value)} disabled={st === 'none'} />
          </label>
        </div>
        <EcgPaper model={model} mode="12lead" calipers={false} />
        <p className="tiny" style={{ marginTop: 8 }}>The potassium slider follows the typical textbook sequence. Real patients vary: severe hyperkalaemia can have a near-normal ECG.</p>
      </div>
      <div className="card">
        <h2>Why each lead looks different</h2>
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <Heart3D model={model} clock={clock} lead={heartLead} showLabels={false} />
          <div>
            <p className="small">The yellow arrow is the heart vector at each instant; the trail traces its loop through the beat. Pick a lead: its axis appears as a dashed blue line. When the arrow points toward the <strong>+</strong> end, that lead records an upward deflection.</p>
            <div className="seg" style={{ marginBottom: 10 }}>
              {(['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'] as LeadName[]).map(l => <button key={l} aria-pressed={heartLead === l} onClick={() => setHeartLead(l)}>{l}</button>)}
            </div>
            <EcgPaper model={model} leads={[heartLead]} duration={4} clock={clock} rowMm={34} />
          </div>
        </div>
      </div>
    </div>
  );
}
