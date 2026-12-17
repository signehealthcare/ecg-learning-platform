/** Sign-in state and progress sync. Without Supabase settings everything stays on this device. */
import { useSyncExternalStore } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSupabase, supabaseConfigured } from './supabase';
import { getState, replaceState, subscribeState } from './store';
import { mergeProgress, pickSynced } from './merge';

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'saved' | 'offline' | 'error';
interface AccountState { session: Session | null; role: 'learner' | 'reviewer' | 'admin' | null; status: SyncStatus; lastSync: number | null; ready: boolean }

let acc: AccountState = { session: null, role: null, status: supabaseConfigured ? 'idle' : 'off', lastSync: null, ready: !supabaseConfigured };
const subs = new Set<() => void>();
const setAcc = (p: Partial<AccountState>) => { acc = { ...acc, ...p }; subs.forEach(f => f()); };
export function useAccount<T>(sel: (a: AccountState) => T): T {
  return useSyncExternalStore(l => { subs.add(l); return () => { subs.delete(l); }; }, () => sel(acc), () => sel(acc));
}
export const accountsEnabled = supabaseConfigured;

let pushTimer: ReturnType<typeof setTimeout> | undefined;
let applyingRemote = false;

async function pull(userId: string) {
  const supabase = await getSupabase(); if (!supabase) return;
  setAcc({ status: 'syncing' });
  const { data, error } = await supabase.from('progress').select('state').eq('user_id', userId).maybeSingle();
  if (error) { setAcc({ status: navigator.onLine ? 'error' : 'offline' }); return; }
  const local = getState();
  const merged = mergeProgress(pickSynced(local), (data?.state ?? {}) as object);
  applyingRemote = true;
  replaceState({ ...local, ...merged });
  applyingRemote = false;
  await push(userId);
}

async function push(userId: string) {
  const supabase = await getSupabase(); if (!supabase) return;
  setAcc({ status: 'syncing' });
  const { error } = await supabase.from('progress').upsert({ user_id: userId, state: pickSynced(getState()), updated_at: new Date().toISOString() });
  setAcc(error ? { status: navigator.onLine ? 'error' : 'offline' } : { status: 'saved', lastSync: Date.now() });
}

async function loadRole(userId: string) {
  const supabase = await getSupabase(); if (!supabase) return;
  const { data } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle();
  setAcc({ role: (data?.role as AccountState['role']) ?? 'learner' });
}

export async function startAccount() {
  if (!supabaseConfigured) return;
  // Load the sign-in library after the first page has painted.
  await new Promise(r => ('requestIdleCallback' in window ? (window as Window).requestIdleCallback(() => r(null), { timeout: 2000 }) : setTimeout(r, 300)));
  const sb = await getSupabase();
  if (!sb) return;
  const onSession = (session: Session | null) => {
    const changedUser = session?.user.id !== acc.session?.user.id;
    setAcc({ session, ready: true, ...(session ? {} : { role: null, status: 'idle' as const }) });
    if (session && changedUser) { void pull(session.user.id); void loadRole(session.user.id); }
  };
  sb.auth.getSession().then(({ data }) => onSession(data.session));
  sb.auth.onAuthStateChange((_e, session) => { setTimeout(() => onSession(session), 0); });
  subscribeState(() => {
    if (applyingRemote || !acc.session) return;
    clearTimeout(pushTimer);
    const id = acc.session.user.id;
    pushTimer = setTimeout(() => { void push(id); }, 1500);
  });
  window.addEventListener('online', () => { if (acc.session) void pull(acc.session.user.id); });
}

export async function sendCode(email: string) {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('Accounts are not set up in this build.');
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + '/account' } });
  if (error) throw error;
}

export async function verifyCode(email: string, token: string) {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('Accounts are not set up in this build.');
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
}

export async function signInWithGoogle() {
  const supabase = await getSupabase(); if (!supabase) return;
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/account' } });
  if (error) throw error;
}

export async function signOut() {
  const supabase = await getSupabase(); if (!supabase) return;
  if (acc.session) await push(acc.session.user.id).catch(() => {});
  await supabase.auth.signOut();
}

/** Deletes the account and everything saved online. Progress on this device stays unless the learner also resets it. */
export async function deleteAccount() {
  const supabase = await getSupabase(); if (!supabase) return;
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut();
}

export const syncNow = () => { if (acc.session) void pull(acc.session.user.id); };
