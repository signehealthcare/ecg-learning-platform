import SIGNOFF from './signoff.json';

/**
 * Clinical sign-off records. Each approved unit stores a fingerprint of the exact
 * content the reviewer read. If the content changes afterwards, the fingerprint no
 * longer matches and the unit drops back to "changed since sign-off" until re-approved.
 * Record approvals with: npm run signoff -- approve <id> --by "Name"
 */
export type ReviewStatus = 'approved' | 'changed' | 'draft';
export interface SignoffRecord { by: string; date: string; hash: string | null; note?: string }
export interface Review { status: ReviewStatus; record?: SignoffRecord; hash: string | null }

const env = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env;
/** Drafts are shown in development and in reviewer builds only. */
export const SHOW_DRAFTS: boolean = !env || !env.PROD || env.VITE_REVIEWER_MODE === '1';

/** Stable JSON: object keys sorted so the fingerprint does not depend on key order. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable((v as Record<string, unknown>)[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
}

/** cyrb53: small, fast, non-cryptographic 53-bit hash (enough to detect edits). */
export function fingerprint(v: unknown): string {
  const s = stable(v);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** What a topic's sign-off covers: the topic itself plus its practice strips. */
export const unitPayload = (topic: unknown, practice: unknown) => ({ topic, practice });

const RECORDS = SIGNOFF as Record<string, SignoffRecord>;

/** payload null = unit whose content lives in page code (approval not fingerprinted). */
export function reviewOf(id: string, payload: unknown): Review {
  const hash = payload === null ? null : fingerprint(payload);
  const record = RECORDS[id];
  if (!record) return { status: 'draft', hash };
  if (record.hash !== hash) return { status: 'changed', record, hash };
  return { status: 'approved', record, hash };
}

export const STATUS_LABEL: Record<ReviewStatus, string> = {
  approved: 'Clinically reviewed',
  changed: 'Edited since sign-off: awaiting re-review',
  draft: "Draft: awaiting Signe's clinical review",
};
