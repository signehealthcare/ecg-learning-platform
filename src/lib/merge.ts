/** Merges two copies of a learner's progress (this device and the account) without losing work from either. */
import type { State } from './store';

export type Synced = Omit<State, 'theme'>;

export function pickSynced(s: State): Synced {
  const { theme: _theme, ...rest } = s;
  return rest;
}

export function mergeProgress(a: Partial<Synced>, b: Partial<Synced>): Synced {
  const done: Synced['done'] = { ...(a.done ?? {}) };
  for (const [k, v] of Object.entries(b.done ?? {})) done[k] = done[k] ? Math.min(done[k], v) : v;

  const seen = new Set<string>();
  const attempts = [...(a.attempts ?? []), ...(b.attempts ?? [])]
    .filter(x => { const k = `${x.at}|${x.item}|${x.correct}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((x, y) => x.at - y.at)
    .slice(-2000);

  // For a card on both devices keep the one due later: it reflects the more recent or more advanced answer.
  const review: Synced['review'] = { ...(a.review ?? {}) };
  for (const [k, card] of Object.entries(b.review ?? {})) {
    const mine = review[k];
    if (!mine || card.due > mine.due) review[k] = card;
  }

  const mastery: Synced['mastery'] = { ...(a.mastery ?? {}) };
  for (const [k, m] of Object.entries(b.mastery ?? {})) {
    const mine = mastery[k];
    if (!mine || m.score / m.total > mine.score / mine.total) mastery[k] = m;
  }

  const pa = a.placement ?? null, pb = b.placement ?? null;
  const placement = pa && pb ? (pa.at >= pb.at ? pa : pb) : (pa ?? pb);
  // The first copy is this device: its chosen level wins; a new device takes the account's.
  const level = a.level ?? b.level ?? placement?.level ?? null;

  const deck = [...new Set([...(a.deck ?? []), ...(b.deck ?? [])])];
  return { level, done, attempts, review, mastery, placement, deck };
}
