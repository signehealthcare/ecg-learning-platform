// Per-learner state kept in the browser: level, completed topics, attempts and the spaced-review queue.
import { useSyncExternalStore } from 'react';

export type Level = 'foundation' | 'clinical' | 'postgrad' | 'expert';
export const LEVELS: { id: Level; name: string; who: string; blurb: string }[] = [
  { id: 'foundation', name: 'Foundation', who: 'Years 1–2', blurb: 'How the ECG is made, normal values, the step-by-step read.' },
  { id: 'clinical', name: 'Clinical', who: 'Clinical years and finals', blurb: 'Recognise common and dangerous patterns and start management.' },
  { id: 'postgrad', name: 'Postgraduate', who: 'Residents and registrars', blurb: 'Criteria, mimics, subtle ischaemia and decision-making.' },
  { id: 'expert', name: 'Expert', who: 'Consultants', blurb: 'Nuance, current debates and hard cases. All layers open.' },
];

export interface Attempt { at: number; item: string; topic: string; correct: boolean }
export interface ReviewCard { item: string; box: number; due: number }

export interface State {
  level: Level | null;
  done: Record<string, number>;
  attempts: Attempt[];
  review: Record<string, ReviewCard>;
  theme: 'auto' | 'light' | 'dark';
  mastery: Record<string, { score: number; total: number; at: number }>;
  placement: { at: number; level: Level; score: number; total: number } | null;
  deck: string[];
}

const KEY = 'ecg-platform:v1';
const DAY = 86400000;
export const INTERVALS = [0, 1, 3, 7, 21, 60]; // days, Leitner boxes

function load(): State {
  const blank: State = { level: null, done: {}, attempts: [], review: {}, theme: 'auto', mastery: {}, placement: null, deck: [] };
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...blank, ...JSON.parse(raw) } : blank;
  } catch { return blank; }
}

let state: State = load();
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
  listeners.forEach(l => l());
}

/** For account sync: read the whole learner state, and replace it after merging with the copy online. */
export const getState = () => state;
export function replaceState(next: State) { set(next); }
export const subscribeState = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => sel(state), () => sel(state));
}

export const actions = {
  setLevel(level: Level) { set({ level }); },
  setTheme(theme: State['theme']) { set({ theme }); applyTheme(theme); },
  markDone(topic: string) { set({ done: { ...state.done, [topic]: Date.now() } }); },
  record(item: string, topic: string, correct: boolean) {
    const attempts = [...state.attempts, { at: Date.now(), item, topic, correct }].slice(-2000);
    const prev = state.review[item];
    let box = prev ? prev.box : 0;
    box = correct ? Math.min(box + 1, INTERVALS.length - 1) : 0;
    // Wrong answers come back soon (10 min); right answers at growing intervals.
    const due = Date.now() + (correct ? INTERVALS[box] * DAY : 10 * 60000);
    set({ attempts, review: { ...state.review, [item]: { item, box, due } } });
  },
  setMastery(topic: string, score: number, total: number) {
    const prev = state.mastery[topic];
    if (prev && prev.score / prev.total >= score / total) return;
    set({ mastery: { ...state.mastery, [topic]: { score, total, at: Date.now() } } });
  },
  setPlacement(level: Level, score: number, total: number, testedOut: string[]) {
    const done = { ...state.done };
    testedOut.forEach(t => { if (!done[t]) done[t] = Date.now(); });
    set({ placement: { at: Date.now(), level, score, total }, level, done });
  },
  toggleDeck(item: string) { set({ deck: state.deck.includes(item) ? state.deck.filter(x => x !== item) : [...state.deck, item] }); },
  reset() { set({ done: {}, attempts: [], review: {}, mastery: {}, placement: null }); },
};

export function dueItems(now = Date.now()) {
  return Object.values(state.review).filter(c => c.due <= now).map(c => c.item);
}

export function applyTheme(theme: State['theme']) {
  const r = document.documentElement;
  if (theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', theme);
}
applyTheme(state.theme);

/** Which depth layers open by default for each level. */
export function defaultOpen(level: Level | null, layer: 'essentials' | 'clinical' | 'advanced') {
  const l = level ?? 'foundation';
  if (layer === 'essentials') return true;
  if (layer === 'clinical') return l !== 'foundation';
  return l === 'postgrad' || l === 'expert';
}

/** Consecutive days (ending today or yesterday) with at least one answered question. */
export function streakDays(attempts: Attempt[], now = Date.now()): number {
  const days = new Set(attempts.map(a => Math.floor((a.at - new Date(a.at).getTimezoneOffset() * 60000) / DAY)));
  let d = Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / DAY);
  if (!days.has(d)) d -= 1;
  let n = 0;
  while (days.has(d)) { n++; d--; }
  return n;
}
