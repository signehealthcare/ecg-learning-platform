// Checks the clinical sign-off gate: fingerprints are stable and any edit invalidates approval.
import { fingerprint, reviewOf } from '../src/content/review';
import { ALL_TOPICS, topicReview } from '../src/content';

let fail = 0;
const check = (name: string, ok: boolean) => { console.log(`  ${ok ? '✓' : '✗'} ${name}`); if (!ok) fail++; };
console.log('\nClinical sign-off gate');
check('fingerprint ignores key order', fingerprint({ a: 1, b: [2, { c: 3, d: 4 }] }) === fingerprint({ b: [2, { d: 4, c: 3 }], a: 1 }));
check('fingerprint changes when one word changes', fingerprint({ t: 'atropine 500 micrograms' }) !== fingerprint({ t: 'atropine 600 micrograms' }));
check('every topic has a review status', ALL_TOPICS.every(t => !!topicReview(t.id)));
check('unknown unit is draft', reviewOf('no-such-unit', { x: 1 }).status === 'draft');
console.log(fail ? `\n${fail} sign-off check(s) failed` : '\nSign-off gate OK');
process.exit(fail ? 1 : 0);
