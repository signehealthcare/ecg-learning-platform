import { useState } from 'react';
import { Link } from 'react-router-dom';
import { accountsEnabled, deleteAccount, sendCode, signInWithGoogle, signOut, syncNow, useAccount, verifyCode } from '../lib/account';
import { useStore } from '../lib/store';

const GOOGLE = !!import.meta.env.VITE_GOOGLE_SIGNIN;

function when(ts: number | null) {
  if (!ts) return '';
  const s = Math.round((Date.now() - ts) / 1000);
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(ts).toLocaleString();
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await sendCode(email.trim()); setStep('code'); } catch (x) { setErr((x as Error).message || 'Could not send the code. Try again in a minute.'); }
    setBusy(false);
  };
  const verify = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await verifyCode(email.trim(), code.replace(/\s/g, '')); } catch { setErr('That code did not work. Check the latest email, or send a new code.'); }
    setBusy(false);
  };

  return (
    <section className="card stack account-card">
      <h2>Sign in or create an account</h2>
      <p className="small">Your progress, review queue and streak follow you to every phone and computer. No password: we email you a one-time code.</p>
      {GOOGLE && <><button className="btn" onClick={() => signInWithGoogle()} type="button">Continue with Google</button><div className="or"><span>or</span></div></>}
      {step === 'email' ? (
        <form className="stack" onSubmit={send}>
          <label className="field">Email
            <input className="input" type="email" required autoComplete="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@college.edu" />
          </label>
          <div><button className="btn primary" disabled={busy || !email}>{busy ? 'Sending…' : 'Email me a code'}</button></div>
        </form>
      ) : (
        <form className="stack" onSubmit={verify}>
          <p className="small">We sent a code to <b>{email}</b>. It can take a minute to arrive; check spam too. If the email has a sign-in link instead, tapping it works as well.</p>
          <label className="field">Code from the email
            <input className="input code" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9 ]{6,10}" maxLength={10} value={code} onChange={e => setCode(e.target.value)} placeholder="123456" autoFocus />
          </label>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn primary" disabled={busy || code.replace(/\s/g, '').length < 6}>{busy ? 'Checking…' : 'Sign in'}</button>
            <button className="btn ghost" type="button" onClick={() => { setStep('email'); setCode(''); setErr(''); }}>Use a different email</button>
          </div>
        </form>
      )}
      {err && <div className="callout danger small" role="alert">{err}</div>}
      <p className="tiny muted">By signing in you agree that we store your email and learning progress to run your account. You can delete your account at any time from this page.</p>
    </section>
  );
}

const STATUS: Record<string, string> = { idle: 'Not synced yet', syncing: 'Syncing…', saved: 'All progress saved', offline: 'Offline: changes will sync when you reconnect', error: 'Sync problem: we will retry', off: '' };

function SignedIn() {
  const session = useAccount(a => a.session)!;
  const role = useAccount(a => a.role);
  const status = useAccount(a => a.status);
  const last = useAccount(a => a.lastSync);
  const done = useStore(s => Object.keys(s.done).length);
  const answered = useStore(s => s.attempts.length);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [err, setErr] = useState('');

  return (
    <>
      <section className="card stack account-card">
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0 }}>Your account</h2>
          {role && role !== 'learner' && <span className="pill good">{role === 'admin' ? 'Admin' : 'Clinical reviewer'}</span>}
        </div>
        <div className="small">Signed in as <b>{session.user.email}</b></div>
        <div className={`sync-line ${status}`} role="status" aria-live="polite"><span className="dot" aria-hidden="true" />{STATUS[status]}{status === 'saved' && last ? ` · ${when(last)}` : ''}</div>
        <div className="small muted">{done} topics completed · {answered} questions answered</div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Link className="btn primary" to="/path">Go to my path</Link>
          <button className="btn" onClick={syncNow}>Sync now</button>
          <button className="btn ghost" onClick={() => signOut()}>Sign out</button>
        </div>
      </section>
      <section className="card stack account-card">
        <h3 style={{ margin: 0 }}>Delete account</h3>
        <p className="small">Removes your account and all progress saved online. Progress on this device stays until you reset it.</p>
        {!confirmDelete ? <div><button className="btn sm" onClick={() => setConfirmDelete(true)}>Delete my account…</button></div> : (
          <div className="callout danger stack" style={{ gap: 8 }}>
            <div className="small"><b>This cannot be undone.</b> Delete the account for {session.user.email}?</div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn sm danger" onClick={async () => { setErr(''); try { await deleteAccount(); } catch { setErr('Could not delete the account right now. Please try again, or write to us from the About page.'); } }}>Yes, delete it</button>
              <button className="btn sm ghost" onClick={() => setConfirmDelete(false)}>Keep my account</button>
            </div>
          </div>
        )}
        {err && <div className="callout danger small" role="alert">{err}</div>}
      </section>
    </>
  );
}

export default function Account() {
  const session = useAccount(a => a.session);
  const ready = useAccount(a => a.ready);
  return (
    <div className="stack narrow account-page">
      <div>
        <div className="eyebrow">Account</div>
        <h1>{session ? 'Welcome back' : 'Save your progress'}</h1>
      </div>
      {!accountsEnabled ? <div className="callout">Accounts are not switched on in this build. Your progress is saved on this device.</div>
        : !ready ? <div className="page-loading"><span className="spin" aria-hidden="true" /> Checking sign-in…</div>
        : session ? <SignedIn /> : <SignIn />}
    </div>
  );
}
