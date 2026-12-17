import { getSupabase, supabaseConfigured } from '../lib/supabase';
import { useState } from 'react';
import { TOPICS } from '../content';

export default function About() {
  const [sent, setSent] = useState(false);
  return (
    <div className="stack" style={{ maxWidth: 860 }}>
      <h1>About, sources and accuracy</h1>
      <section className="card">
        <h2>Educational use only</h2>
        <p>This platform teaches ECG interpretation. It is not a diagnostic tool and must not be used to make decisions about real patients. Always follow your local protocols and senior advice.</p>
      </section>
      <section className="card">
        <h2>How accuracy is protected</h2>
        <ul>
          <li><strong>Clinical sign-off:</strong> every topic is reviewed and approved by a clinician before release. Topics marked "Awaiting clinical sign-off" are in review.</li>
          <li><strong>Named guidelines:</strong> management follows the European Society of Cardiology (ESC) guidelines and the European Resuscitation Council (ERC), with American (AHA/ACC) differences noted. Each management box states the guideline it follows.</li>
          <li><strong>Sources on every page:</strong> each topic lists its references with links.</li>
          <li><strong>Generated ECGs are tested:</strong> every ECG here is drawn by a waveform model on standard paper (25 mm/s, 10 mm/mV). Automated tests check that intervals, rates and lead polarity match their intended values.</li>
        </ul>
      </section>
      <section className="card">
        <h2>How the ECGs are made</h2>
        <p className="small">Each wave is modelled as electrical activity pointing in a direction in 3D (the heart vector). Every lead records the projection of that vector onto its own axis, which is why changing the axis or an injured territory changes all twelve leads consistently, reciprocal changes included. Generated ECGs are clean and idealised; real ECGs are noisier and more varied, so practice also includes real de-identified clinical recordings from open research datasets.</p>
      </section>
      <section className="card">
        <h2>Acknowledgements and licences</h2>
        <p className="small">All text, questions and ECGs on this platform are original and referenced to guidelines and primary literature. Early topic planning consulted the free <a href="https://litfl.com/ecg-library/" target="_blank" rel="noreferrer">LITFL ECG Library</a>; no LITFL text, images or ECGs are reproduced here, and LITFL pages are linked only as optional further reading.</p>
        <p className="small">The realistic 3D heart in the Anatomy view is based on <a href="https://sketchfab.com/3d-models/realistic-human-heart-3f8072336ce94d18b3d0d055a1ece089" target="_blank" rel="noreferrer">"Realistic Human Heart"</a> by <a href="https://sketchfab.com/neshallads" target="_blank" rel="noreferrer">neshallads</a>, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. We changed it: textures recompressed, the model is reoriented, and it is animated to beat and show the electrical activity in step with the ECG.</p>
        <p className="small">The heart section on the Home page uses anatomy from <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html" target="_blank" rel="noreferrer">BodyParts3D, &copy; The Database Center for Life Science</a>, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC Attribution 4.0 International</a>. Modified (cut, merged, recoloured) by WaveMentor. The conduction system is drawn by WaveMentor.</p>
        <p className="small"><strong>Real ECG recordings.</strong> The Real rhythm bank uses recordings from the Chapman University and Shaoxing People's Hospital 12-lead ECG database: Zheng J, Guo H, Chu H. <em>A large scale 12-lead electrocardiogram database for arrhythmia study</em> (version 1.0.0). PhysioNet, 2022 (<a href="https://doi.org/10.13026/wgex-er52" target="_blank" rel="noreferrer">doi:10.13026/wgex-er52</a>), described in Zheng J, Chu H, Struppa D, et al., Sci Rep 2020;10:2898 (<a href="https://doi.org/10.1038/s41598-020-59821-7" target="_blank" rel="noreferrer">doi</a>). The Real ECGs page uses PTB-XL: Wagner P, Strodthoff N, Bousseljot RD, et al. (version 1.0.3), PhysioNet 2022 (<a href="https://doi.org/10.13026/kfzx-aw45" target="_blank" rel="noreferrer">doi:10.13026/kfzx-aw45</a>); Sci Data 2020;7:154. Both datasets are distributed through PhysioNet (Goldberger AL, et al. Circulation 2000;101:e215–e220) under the <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">Creative Commons Attribution 4.0 licence</a>. We changed the recordings: we selected a subset and excluded noisy tracings, removed baseline wander, resampled them to 250 Hz and compressed them. The diagnosis labels come from the datasets; all questions and explanations are our own and are checked by our clinical reviewer before release. The dataset authors do not endorse WaveMentor.</p>
        <p className="small">Teaching design draws on: Cook DA et al., JAMA Intern Med 2020 (<a href="https://doi.org/10.1001/jamainternmed.2020.3989">doi</a>); Oh SY et al., Acad Med 2022 (<a href="https://doi.org/10.1097/ACM.0000000000004607">doi</a>); Hatala R et al., Adv Health Sci Educ 2003 (<a href="https://doi.org/10.1023/a:1022687404380">doi</a>); Larsen DP et al., Med Educ 2008 (<a href="https://doi.org/10.1111/j.1365-2923.2008.03124.x">doi</a>).</p>
      </section>
      <section className="card" id="report">
        <h2>Report an issue</h2>
        <p className="small">Found an error or something unclear? Tell us which page and what is wrong.</p>
        {sent ? <div className="callout good"><h4>Thank you</h4><div className="small">{supabaseConfigured ? 'Your report has been sent to the WaveMentor team.' : 'Your report has been noted. (In this preview, reports are saved on your device only.)'}</div></div> : (
          <form onSubmit={async e => { e.preventDefault(); const f = new FormData(e.currentTarget); const page = String(f.get('page') ?? ''); const body = String(f.get('text') ?? '').slice(0, 4000); const supabase = await getSupabase(); if (supabase) { const { error } = await supabase.from('feedback').insert({ page, body }); if (!error) { setSent(true); return; } } try { const prev = JSON.parse(localStorage.getItem('ecg-reports') || '[]'); prev.push({ at: Date.now(), page, text: body }); localStorage.setItem('ecg-reports', JSON.stringify(prev)); } catch { /* ignore */ } setSent(true); }} className="stack">
            <label className="field">Page<select name="page" style={{ width: '100%', marginTop: 4 }}>{TOPICS.map(t => <option key={t.id}>{t.title}</option>)}<option>Rhythm lab</option><option>Playground</option><option>Practice</option><option>Other</option></select></label>
            <label className="field">What's wrong?<textarea name="text" required rows={4} style={{ width: '100%', marginTop: 4, font: 'inherit', padding: 10, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)' }} /></label>
            <div><button className="btn primary" type="submit">Send report</button></div>
          </form>
        )}
      </section>
    </div>
  );
}
