import { asset } from '../lib/asset';
import { getSupabase } from '../lib/supabase';
import { useAccount } from '../lib/account';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { topicById } from '../content';
import { ALL_CHAPMAN, CHAPMAN, GROUP_LABEL, LABEL_NAME, TEACH, describeCase, type ChapmanCase, type Dx, type Group } from '../content/chapman';
import { SHOW_DRAFTS, STATUS_LABEL } from '../content/review';
import { actions, useStore } from '../lib/store';
import { decodeWmc, type WmcRecord } from '../lib/wmc';
import { Paper } from './RealEcgs';

/** One lead over the full 10 s, full width: readable on a phone without sideways scrolling. */
function Strip({ rec, lead, from = 0, secs = 10 }: { rec: WmcRecord; lead: string; from?: number; secs?: number }) {
  const fs = rec.fs, mmS = 25, mmMv = 10, H = 30, W = secs * mmS + 4;
  const all = rec.uV[rec.leads.indexOf(lead)];
  const s = all.slice(Math.round(from * fs), Math.round((from + secs) * fs));
  let d = '';
  for (let i = 0; i < s.length; i++) d += `${i ? 'L' : 'M'}${(2 + (i / fs) * mmS).toFixed(2)} ${(H * 0.58 - (s[i] / 1000) * mmMv).toFixed(2)}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="strip-paper" role="img" aria-label={`Lead ${lead}, ${from ? `seconds ${from}–${from + secs}` : `${secs}-second rhythm strip`}`}>
      <defs>
        <pattern id="bsm" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" fill="none" stroke="var(--grid-minor)" strokeWidth=".06" /></pattern>
        <pattern id="blg" width="5" height="5" patternUnits="userSpaceOnUse" x="2"><rect width="5" height="5" fill="url(#bsm)" /><path d="M5 0H0V5" fill="none" stroke="var(--grid-major)" strokeWidth=".14" /></pattern>
      </defs>
      <rect width={W} height={H} fill="var(--paper)" />
      <rect width={W} height={H} fill="url(#blg)" />
      <path d={d} fill="none" stroke="var(--trace)" strokeWidth=".3" strokeLinejoin="round" />
      <text x="3" y="4.5" fontSize="3" fill="var(--ink-2)" fontWeight={600}>{lead}{from ? ` (${from}–${from + secs} s)` : ''}</text>
    </svg>
  );
}

/** Phones show each 10 s strip as two 5 s rows so the waves stay readable. */
function useNarrow() {
  const q = '(max-width: 640px)';
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => { const m = window.matchMedia(q); const f = () => setNarrow(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return narrow;
}

const REVIEW_KEY = 'wavementor:chapman-review';
type Decision = { id: string; hash: string | null; decision: 'approve' | 'flag'; note?: string; at: string };
function loadDecisions(): Record<string, Decision> {
  try { return JSON.parse(localStorage.getItem(REVIEW_KEY) || '{}'); } catch { return {}; }
}

/** Reviewer-only: record approve/flag per case on this device, then export for npm run signoff -- import. */
function ReviewBar({ c, decisions, setDecisions }: { c: ChapmanCase; decisions: Record<string, Decision>; setDecisions: (d: Record<string, Decision>) => void }) {
  const [note, setNote] = useState('');
  const role = useAccount(a => a.role);
  const canSync = role === 'reviewer' || role === 'admin';
  const [saved, setSaved] = useState<'saved' | 'error' | null>(null);
  const cur = decisions[c.id];
  const save = (decision: Decision['decision']) => {
    const next = { ...decisions, [c.id]: { id: c.id, hash: c.review.hash, decision, ...(note ? { note } : {}), at: new Date().toISOString() } };
    setDecisions(next);
    try { localStorage.setItem(REVIEW_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
    // Signed-in reviewers also save the decision to their account, so it is not lost with this browser.
    if (canSync) {
      const d = next[c.id];
      void getSupabase().then(sb => sb?.from('review_decisions').upsert({ unit_id: `cs:${c.id}`, decision: d.decision, note: d.note ?? null, fingerprint: d.hash, decided_at: d.at }).then(({ error }) => setSaved(error ? 'error' : 'saved')));
    }
    setNote('');
  };
  return (
    <div className="callout warn stack" style={{ gap: 8 }}>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className={`pill ${c.review.status === 'approved' ? 'good' : 'warn'}`}>{STATUS_LABEL[c.review.status]}</span>
        {saved === 'saved' && <span className="pill good">Saved to your account</span>}
        {saved === 'error' && <span className="pill warn">Saved on this device only; account save failed</span>}
        {cur && <span className={`pill ${cur.decision === 'approve' ? 'good' : 'danger'}`}>Your decision: {cur.decision === 'approve' ? 'approve' : 'flagged'}{cur.note ? `: ${cur.note}` : ''}</span>}
      </div>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <input value={note} onChange={e => setNote(e.target.value)} placeholder="Note (optional, needed to flag)" aria-label="Reviewer note" style={{ flex: '1 1 220px', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)', font: 'inherit' }} />
        <button className="btn sm primary" onClick={() => save('approve')}>Approve case</button>
        <button className="btn sm" disabled={!note} onClick={() => save('flag')}>Flag</button>
      </div>
    </div>
  );
}

function exportDecisions(decisions: Record<string, Decision>) {
  const blob = new Blob([JSON.stringify(Object.values(decisions), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `chapman-review-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

function CaseView({ c, onNext, reviewer }: { c: ChapmanCase; onNext: () => void; reviewer?: React.ReactNode }) {
  const [rec, setRec] = useState<WmcRecord | null>(null);
  const [err, setErr] = useState(false);
  const [view, setView] = useState<'strip' | '12'>('strip');
  const narrow = useNarrow();
  const [picks, setPicks] = useState<(number | null)[]>(() => c.questions.map(() => null));
  useEffect(() => {
    // CaseView is keyed by case id, so state starts fresh for each case.
    (import.meta.env.VITE_B64_ASSETS
      // Artifact hosting cannot serve .bin, so that build ships each case as base64 text.
      ? fetch(asset(`chapman/${c.id}.b64.txt`)).then(r => { if (!r.ok) throw new Error(); return r.text(); }).then(t => Uint8Array.from(atob(t.trim()), ch => ch.charCodeAt(0)))
      : fetch(asset(`chapman/${c.id}.bin`)).then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); }))
      .then(b => setRec(decodeWmc(b))).catch(() => setErr(true));
  }, [c]);
  const step = picks.findIndex(p => p === null);
  const done = step === -1;
  const topic = c.teach.topic ? topicById(c.teach.topic) : null;
  const extra = c.labels.filter(l => !['NSR'].includes(l)).map(l => LABEL_NAME[l] ?? l);
  const choose = (qi: number, k: number) => {
    const q = c.questions[qi];
    setPicks(p => p.map((v, i) => (i === qi ? k : v)));
    actions.record(q.id, c.teach.topic ?? 'rhythm', k === q.answer);
  };
  const shownQs = c.questions.slice(0, done ? c.questions.length : step + 1);
  return (
    <section className="card stack">
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="tiny">{c.age ? `${c.age}-year-old ${c.sex ?? 'patient'}` : 'Adult'} · Chapman-Shaoxing {c.id}</span>
        <span className="spacer" />
        <div className="seg" role="group" aria-label="View">
          <button aria-pressed={view === 'strip'} onClick={() => setView('strip')}>Rhythm strip</button>
          <button aria-pressed={view === '12'} onClick={() => setView('12')}>12-lead</button>
        </div>
      </div>
      {reviewer}
      {err ? <p className="callout danger">This ECG could not be loaded.</p> : !rec ? <div className="real-wrap skeleton" style={{ minHeight: 140 }} /> : view === 'strip' ? (
        <div className="stack" style={{ gap: 6 }}>
          {['II', 'V1'].flatMap(l => (narrow ? [0, 5] : [0]).map(t => <Strip key={l + t} rec={rec} lead={l} from={t} secs={narrow ? 5 : 10} />))}
        </div>
      ) : <div className="real-wrap"><Paper rec={rec} label={`12-lead ECG, Chapman-Shaoxing record ${c.id}`} /></div>}
      <p className="tiny" style={{ margin: 0 }}>25 mm/s, 10 mm/mV. {view === 'strip' ? `Leads II and V1, 10 seconds each${narrow ? ', in two 5-second rows' : ''}.` : 'Each column shows 2.5 s; the bottom strip is 10 s of lead II.'}</p>
      {shownQs.map((q, qi) => (
        <div key={q.id} className="stack" style={{ gap: 8 }}>
          <h3 style={{ margin: 0 }}>{q.q}</h3>
          <div className="grid grid-2" style={{ gap: 8 }}>
            {q.options.map((o, k) => {
              const p = picks[qi];
              return <button key={o} className={`quiz-opt ${p !== null && k === q.answer ? 'correct' : ''} ${p === k && k !== q.answer ? 'wrong' : ''}`} style={{ marginBottom: 0 }} disabled={p !== null} onClick={() => choose(qi, k)}><span className="opt-key">{String.fromCharCode(65 + k)}</span>{o}</button>;
            })}
          </div>
        </div>
      ))}
      {done && (
        <div className={`callout ${picks[picks.length - 1] === c.questions[c.questions.length - 1].answer ? 'good' : 'danger'} pop stack`} style={{ gap: 8 }}>
          <h4>{c.teach.name}</h4>
          <p className="small" style={{ margin: 0 }}>{describeCase(c)}</p>
          <div className="small"><b>What to look for</b><ul style={{ margin: '4px 0 0' }}>{c.teach.look.map(l => <li key={l}>{l}</li>)}</ul></div>
          <p className="small" style={{ margin: 0 }}><b>Pitfall.</b> {c.teach.pitfall}</p>
          <p className="small" style={{ margin: 0 }}><b>Next steps.</b> {c.teach.next} <span className="muted">({c.teach.guideline})</span></p>
          <p className="tiny" style={{ margin: 0 }}>Dataset labels from the recording hospital: {extra.length ? extra.join(', ') : 'sinus rhythm only'}. Labels are a starting point; read the tracing yourself.</p>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn sm primary" onClick={onNext}>Next case</button>
            {topic && <Link className="btn sm" to={`/lesson/${topic.id}`}>Lesson: {topic.title}</Link>}
          </div>
        </div>
      )}
    </section>
  );
}

export default function RhythmBank() {
  const [group, setGroup] = useState<Group | 'all'>('all');
  const [dx, setDx] = useState<Dx | ''>('');
  const [onlyUnreviewed, setOnlyUnreviewed] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, Decision>>(loadDecisions);
  const role = useAccount(a => a.role);
  // Reviewers: bring in decisions saved to the account from other devices (newest wins).
  useEffect(() => {
    if (!SHOW_DRAFTS || (role !== 'reviewer' && role !== 'admin')) return;
    void getSupabase().then(sb => sb?.from('review_decisions').select('unit_id, decision, note, fingerprint, decided_at').like('unit_id', 'cs:%').then(({ data }) => {
      if (!data?.length) return;
      setDecisions(prev => {
        const next = { ...prev };
        for (const r of data) {
          const id = r.unit_id.slice(3);
          if (!next[id] || next[id].at < r.decided_at) next[id] = { id, hash: r.fingerprint, decision: r.decision, ...(r.note ? { note: r.note } : {}), at: r.decided_at };
        }
        try { localStorage.setItem(REVIEW_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
        return next;
      });
    }));
  }, [role]);
  const attempts = useStore(s => s.attempts);
  const pool = useMemo(() => CHAPMAN.filter(c => (group === 'all' || c.teach.group === group) && (!dx || c.dx === dx) && (!onlyUnreviewed || !decisions[c.id])), [group, dx, onlyUnreviewed, decisions]);
  const order = useMemo(() => shuffle(pool.map(c => c.id)), [pool]);
  const [pos, setPos] = useState<{ order: string[]; idx: number }>({ order, idx: 0 });
  const idx = pos.order === order ? pos.idx : 0;
  const setIdx = (f: (i: number) => number) => setPos({ order, idx: f(idx) });
  const cur = pool.find(c => c.id === order[idx]) ?? null;
  const mine = attempts.filter(a => a.item.startsWith('cs:'));
  const acc = mine.length ? Math.round((100 * mine.filter(a => a.correct).length) / mine.length) : null;
  const nQ = CHAPMAN.reduce((n, c) => n + c.questions.length, 0);
  const dxIn = (Object.keys(TEACH) as Dx[]).filter(d => group === 'all' || TEACH[d].group === group);
  const counts = useMemo(() => { const m: Record<string, number> = {}; CHAPMAN.forEach(c => { m[c.dx] = (m[c.dx] ?? 0) + 1; }); return m; }, []);

  return (
    <div className="stack">
      <header>
        <div className="eyebrow">Real ECGs · Chapman-Shaoxing{SHOW_DRAFTS ? ' · reviewer view' : ''}</div>
        <h1>Real rhythm bank</h1>
        <p className="lede">{CHAPMAN.length ? `${CHAPMAN.length} clinical 12-lead ECG${CHAPMAN.length === 1 ? '' : 's'} and ${nQ} question${nQ === 1 ? '' : 's'} across ${Object.keys(counts).length} diagnos${Object.keys(counts).length === 1 ? 'is' : 'es'}. ` : ''}Read the rate, then name the rhythm or conduction problem. Every case is a real patient tracing, with the noise and variation that come with it.</p>
        {mine.length > 0 && <p className="small muted">You have answered {mine.length} questions here, {acc}% correct.</p>}
      </header>

      {SHOW_DRAFTS && (
        <div className="card stack" style={{ gap: 8 }}>
          <h3 style={{ margin: 0 }}>Clinical review</h3>
          <p className="small" style={{ margin: 0 }}>{ALL_CHAPMAN.filter(c => c.review.status === 'approved').length} of {ALL_CHAPMAN.length} cases approved. Students see approved cases only. Decisions on this device: {Object.values(decisions).filter(d => d.decision === 'approve').length} approved, {Object.values(decisions).filter(d => d.decision === 'flag').length} flagged. Export them and run <code>npm run signoff -- import &lt;file&gt; --by "Your name"</code>.</p>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn sm primary" disabled={!Object.keys(decisions).length} onClick={() => exportDecisions(decisions)}>Export decisions</button>
            <label className="small row" style={{ gap: 6 }}><input type="checkbox" checked={onlyUnreviewed} onChange={e => setOnlyUnreviewed(e.target.checked)} /> Only cases I have not decided</label>
          </div>
        </div>
      )}

      {!CHAPMAN.length ? (
        <div className="callout"><h4>Coming soon</h4><p className="small" style={{ margin: 0 }}>These cases are being checked by our clinical reviewer.</p></div>
      ) : (
        <>
          <div className="stack" style={{ gap: 8 }}>
            <div className="seg" role="group" aria-label="Category">
              {(['all', 'rhythm', 'av', 'conduction', 'ectopy'] as const).map(g => <button key={g} aria-pressed={group === g} onClick={() => { setGroup(g); setDx(''); }}>{g === 'all' ? 'All' : GROUP_LABEL[g]}</button>)}
            </div>
            <label className="small">Diagnosis{' '}
              <select value={dx} onChange={e => setDx(e.target.value as Dx | '')}>
                <option value="">Mixed</option>
                {dxIn.filter(d => counts[d]).map(d => <option key={d} value={d}>{TEACH[d].name} ({counts[d]})</option>)}
              </select>
            </label>
          </div>
          {cur ? (
            <CaseView key={cur.id} c={cur} onNext={() => setIdx(i => (i + 1) % Math.max(1, order.length))}
              reviewer={SHOW_DRAFTS ? <ReviewBar c={cur} decisions={decisions} setDecisions={setDecisions} /> : undefined} />
          ) : <p className="callout">No cases match this filter.</p>}
          {cur && <p className="tiny muted">Case {idx + 1} of {order.length} in this set.</p>}
        </>
      )}

      <p className="tiny">Source: Zheng J, Guo H, Chu H. A large scale 12-lead electrocardiogram database for arrhythmia study (version 1.0.0). PhysioNet 2022, <a href="https://doi.org/10.13026/wgex-er52" target="_blank" rel="noreferrer">doi:10.13026/wgex-er52</a>; Zheng J, Chu H, Struppa D, et al. Optimal multi-stage arrhythmia classification approach. Sci Rep 2020;10:2898; Goldberger AL, et al. PhysioBank, PhysioToolkit, and PhysioNet. Circulation 2000;101:e215–e220. Licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Changes: noisy recordings excluded, baseline wander removed (0.5 Hz high-pass), resampled from 500 to 250 Hz and rounded to 5 µV. Rates are measured by WaveMentor; teaching text is original.</p>
    </div>
  );
}
