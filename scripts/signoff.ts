// Clinical sign-off tool.
//   npm run signoff                          list every unit and its status
//   npm run signoff -- approve <id> --by "Dr Name" [--note "..."]
//   npm run signoff -- revoke <id>
//   npm run signoff -- cases [dx]                 list Chapman-Shaoxing cases and their status
//   npm run signoff -- approve-case <JSxxxxx> --by "Dr Name" [--note "..."]
//   npm run signoff -- revoke-case <JSxxxxx>
//   npm run signoff -- import <decisions.json> --by "Dr Name"
//        (file exported from the reviewer view of the Real rhythm bank; only approvals whose
//         fingerprint still matches the current case are recorded, flags are listed)
// Units: each topic id, plus "cases", "challenge", "placement" and "real".
// Approval stores a fingerprint of the exact content reviewed; any later edit
// automatically hides the unit from students until it is approved again.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ALL_TOPICS, casesReview, topicReview, unitReview } from '../src/content';
import { ALL_CHAPMAN, caseReviewId } from '../src/content/chapman';
import type { SignoffRecord } from '../src/content/review';

const FILE = fileURLToPath(new URL('../src/content/signoff.json', import.meta.url));
const records = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, SignoffRecord>;
const units = () => [
  ...ALL_TOPICS.map(t => ({ id: t.id, title: t.title, r: topicReview(t.id)! })),
  { id: 'cases', title: 'Systematic read cases', r: casesReview() },
  { id: 'challenge', title: 'Challenges (bedside, triage, ECG of the week)', r: unitReview('challenge') },
  { id: 'placement', title: 'Placement check', r: unitReview('placement') },
  { id: 'real', title: 'Real ECGs (PTB-XL annotations)', r: unitReview('real') },
];
const [cmd, id] = process.argv.slice(2);
const flag = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };

const save = () => writeFileSync(FILE, JSON.stringify(records, null, 2) + '\n');
const findCase = (cid?: string) => ALL_CHAPMAN.find(c => c.id === cid);

if (cmd === 'cases') {
  const list = ALL_CHAPMAN.filter(c => !id || c.dx === id);
  for (const c of list) console.log(`${c.review.status.padEnd(8)}  ${c.id}  ${c.dx.padEnd(6)}  ${c.teach.name}${c.review.record ? `  [${c.review.record.by}, ${c.review.record.date}]` : ''}`);
  const n = (s: string) => list.filter(c => c.review.status === s).length;
  console.log(`\n${list.length} cases: ${n('approved')} approved · ${n('changed')} changed since sign-off · ${n('draft')} draft`);
} else if (cmd === 'approve-case' || cmd === 'revoke-case') {
  const c = findCase(id);
  if (!c) { console.error(`Unknown case "${id}". Run "npm run signoff -- cases" for the list.`); process.exit(1); }
  if (cmd === 'revoke-case') delete records[caseReviewId(c.id)];
  else {
    const by = flag('--by');
    if (!by) { console.error('Give the reviewer: --by "Dr Name"'); process.exit(1); }
    records[caseReviewId(c.id)] = { by, date: new Date().toISOString().slice(0, 10), hash: c.review.hash, ...(flag('--note') ? { note: flag('--note') } : {}) };
  }
  save();
  console.log(`${cmd === 'approve-case' ? 'Approved' : 'Revoked'}: case ${c.id} (${c.teach.name})`);
} else if (cmd === 'import') {
  const by = flag('--by');
  if (!id || !by) { console.error('Usage: npm run signoff -- import <decisions.json> --by "Dr Name"'); process.exit(1); }
  const decisions = JSON.parse(readFileSync(id, 'utf8')) as { id: string; hash: string | null; decision: 'approve' | 'flag'; note?: string; at?: string }[];
  let ok = 0; const stale: string[] = [], flagged: string[] = [], unknown: string[] = [];
  for (const d of decisions) {
    const c = findCase(d.id);
    if (!c) { unknown.push(d.id); continue; }
    if (d.decision === 'flag') { flagged.push(`${d.id} (${c.dx}): ${d.note ?? ''}`); delete records[caseReviewId(c.id)]; continue; }
    if (d.hash !== c.review.hash) { stale.push(d.id); continue; }
    records[caseReviewId(c.id)] = { by, date: (d.at ?? new Date().toISOString()).slice(0, 10), hash: c.review.hash, ...(d.note ? { note: d.note } : {}) };
    ok++;
  }
  save();
  console.log(`Approved ${ok} case(s).`);
  if (stale.length) console.log(`Not approved, content changed after you reviewed it (review again): ${stale.join(', ')}`);
  if (flagged.length) console.log(`Flagged (kept hidden from students):\n  ${flagged.join('\n  ')}`);
  if (unknown.length) console.log(`Unknown case ids ignored: ${unknown.join(', ')}`);
} else if (cmd === 'approve' || cmd === 'revoke') {
  const u = units().find(x => x.id === id);
  if (!u) { console.error(`Unknown unit "${id}". Run "npm run signoff" for the list.`); process.exit(1); }
  if (cmd === 'revoke') delete records[u.id];
  else {
    const by = flag('--by');
    if (!by) { console.error('Give the reviewer: --by "Dr Name"'); process.exit(1); }
    records[u.id] = { by, date: new Date().toISOString().slice(0, 10), hash: u.r.hash, ...(flag('--note') ? { note: flag('--note') } : {}) };
  }
  writeFileSync(FILE, JSON.stringify(records, null, 2) + '\n');
  console.log(`${cmd === 'approve' ? 'Approved' : 'Revoked'}: ${u.id} (${u.title})`);
} else {
  const list = units();
  for (const u of list) console.log(`${u.r.status.padEnd(8)}  ${u.id.padEnd(12)}  ${u.title}${u.r.record ? `  [${u.r.record.by}, ${u.r.record.date}]` : ''}`);
  const n = (s: string) => list.filter(u => u.r.status === s).length;
  console.log(`\n${n('approved')} approved · ${n('changed')} changed since sign-off · ${n('draft')} draft`);
  const cs = (st: string) => ALL_CHAPMAN.filter(c => c.review.status === st).length;
  console.log(`Real rhythm bank (Chapman-Shaoxing): ${ALL_CHAPMAN.length} cases, ${cs('approved')} approved · ${cs('changed')} changed · ${cs('draft')} draft. Details: npm run signoff -- cases`);
}
