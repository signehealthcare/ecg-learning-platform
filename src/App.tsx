import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, HashRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { actions, useStore } from './lib/store';
import { accountsEnabled, useAccount } from './lib/account';
import { CASES, unitVisible } from './content';

const About = lazy(() => import('./pages/About'));
const Beat = lazy(() => import('./pages/Beat'));
const Explorer = lazy(() => import('./pages/Explorer'));
const Challenge = lazy(() => import('./pages/Challenge'));
const Lesson = lazy(() => import('./pages/Lesson'));
const Placement = lazy(() => import('./pages/Placement'));
const Path = lazy(() => import('./pages/Path'));
const RealEcgs = lazy(() => import('./pages/RealEcgs'));
const RhythmBank = lazy(() => import('./pages/RhythmBank'));
const Home = lazy(() => import('./pages/Home'));
const Lab = lazy(() => import('./pages/Lab'));
const Learn = lazy(() => import('./pages/Learn'));
const Playground = lazy(() => import('./pages/Playground'));
const Practice = lazy(() => import('./pages/Practice'));
const Read = lazy(() => import('./pages/Read'));
const TopicPage = lazy(() => import('./pages/TopicPage'));
const Account = lazy(() => import('./pages/Account'));

// The website and the store apps use real addresses (/bank). The single-file preview build sets VITE_HASH_ROUTER=1.
const Router = import.meta.env.VITE_HASH_ROUTER ? HashRouter : BrowserRouter;

function NotFound() {
  return (
    <div className="stack narrow">
      <h1>Page not found</h1>
      <p className="lede">This address doesn't match any page. <Link to="/">Go to the home page</Link> or <Link to="/learn">browse topics</Link>.</p>
    </div>
  );
}

function PageLoading() {
  return <div className="page-loading" role="status" aria-live="polite"><span className="spin" aria-hidden="true" /> Loading…</div>;
}


/** Shown in place of a section whose clinical content has not been signed off yet. */
function InReview({ what }: { what: string }) {
  return (
    <div className="stack narrow">
      <h1>{what}: coming soon</h1>
      <p className="lede">Every clinical section is checked and signed off by our clinical reviewer before it opens. This one is still in review.</p>
    </div>
  );
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function ThemeToggle() {
  const theme = useStore(s => s.theme);
  const next = theme === 'auto' ? 'dark' : theme === 'dark' ? 'light' : 'auto';
  return <button className="btn sm ghost" onClick={() => actions.setTheme(next)} aria-label={`Theme: ${theme}. Switch to ${next}`} title={`Theme: ${theme}`}>{theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'Auto'} theme</button>;
}

function AccountButton() {
  const email = useAccount(a => a.session?.user.email);
  const status = useAccount(a => a.status);
  const ready = useAccount(a => a.ready);
  if (!accountsEnabled) return null;
  if (!ready) return <span className="acct-placeholder" aria-hidden="true" />;
  if (!email) return <NavLink to="/account" className="btn sm primary">Sign in</NavLink>;
  return (
    <NavLink to="/account" className="btn sm ghost acct-btn" aria-label={`Account: ${email}`} title={status === 'saved' ? 'Progress saved' : undefined}>
      <span className="avatar" aria-hidden="true">{email[0].toUpperCase()}</span>
    </NavLink>
  );
}

const GROUPS: { label: string; items: [string, string, string][] }[] = [
  { label: 'Explore', items: [['/beat', 'One heartbeat', 'Slow-motion beat: heart, valves, blood and ECG'], ['/explorer', 'Lead explorer', 'Move an electrode, watch the trace change'], ['/lab', 'Rhythm lab', 'Live rhythms with pointers'], ['/playground', '12-lead playground', 'Build any ECG from its parts']] },
  { label: 'Practice', items: [['/practice', 'Rhythm practice', 'Mixed strips, review queue, learning curve'], ['/challenge', 'Challenges', 'Bedside monitor, triage round, ECG of the week'], ['/read', 'Case reads', 'Read whole ECGs step by step'], ['/real', 'Real ECGs', 'Clinical 12-leads from PTB-XL'], ['/bank', 'Real rhythm bank', 'Hundreds of real rhythm and conduction cases']] },
];

function MainNav() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => setOpen(null), [pathname]);
  return (
    <>
      <nav className="nav nav-desktop" aria-label="Main">
        <NavLink to="/path">My path</NavLink>
        <NavLink to="/learn">Learn</NavLink>
        {GROUPS.map(g => {
          const active = g.items.some(([to]) => pathname.startsWith(to));
          return (
            <div key={g.label} className={`menu ${open === g.label ? 'open' : ''}`} onMouseLeave={() => setOpen(null)}>
              <button className={active ? 'active' : ''} aria-expanded={open === g.label} onClick={() => setOpen(open === g.label ? null : g.label)} onMouseEnter={() => setOpen(g.label)}>{g.label} <span aria-hidden="true">▾</span></button>
              <div className="menu-pop" role="menu">
                {g.items.map(([to, name, blurb]) => <NavLink key={to} to={to} role="menuitem"><b>{name}</b><span>{blurb}</span></NavLink>)}
              </div>
            </div>
          );
        })}
        <NavLink to="/about">About</NavLink>
      </nav>
      <nav className="nav nav-mobile" aria-label="Main">
        <NavLink to="/path">My path</NavLink>
        <NavLink to="/learn">Learn</NavLink>
        {GROUPS.flatMap(g => g.items).map(([to, name]) => <NavLink key={to} to={to}>{name}</NavLink>)}
        <NavLink to="/about">About</NavLink>
      </nav>
    </>
  );
}

export default function App() {
  return (
    <Router>
      <ScrollTop />
      <div className="shell">
        <header className="topbar">
          <div className="topbar-in">
            <NavLink to="/" className="logo" aria-label="WaveMentor home">
              <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><path d="M1 14h6l2-5 3 11 3-15 2.5 9H25" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <span className="txt">Wave<b>Mentor</b></span>
            </NavLink>
            <MainNav />
            <div className="topbar-actions"><ThemeToggle /><AccountButton /></div>
          </div>
        </header>
        <main className="main">
          <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/learn" element={<Learn />} />
            <Route path="/beat" element={<Beat />} />
            <Route path="/explorer" element={<Explorer />} />
            <Route path="/lesson/:id" element={<Lesson />} />
            <Route path="/placement" element={unitVisible('placement') ? <Placement /> : <InReview what="Placement check" />} />
            <Route path="/path" element={<Path />} />
            <Route path="/bank" element={<RhythmBank />} />
            <Route path="/real" element={unitVisible('real') ? <RealEcgs /> : <InReview what="Real ECGs" />} />
            <Route path="/challenge" element={unitVisible('challenge') ? <Challenge /> : <InReview what="Challenges" />} />
            <Route path="/topic/:id" element={<TopicPage />} />
            <Route path="/lab" element={<Lab />} />
            <Route path="/playground" element={<Playground />} />
            <Route path="/practice" element={<Practice />} />
            <Route path="/read" element={CASES.length ? <Read /> : <InReview what="Systematic read cases" />} />
            <Route path="/about" element={<About />} />
            <Route path="/account" element={<Account />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </main>
        <footer className="footer">
          <div className="footer-in">
            <span>For education only, not for clinical decisions.</span>
            <span>Management follows ESC/ERC guidelines, with AHA differences noted. All teaching text is original and referenced to primary sources.</span>
          </div>
        </footer>
      </div>
    </Router>
  );
}
