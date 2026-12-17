// Checks the Chapman-Shaoxing real rhythm bank: files, decoder, questions and the per-case sign-off gate.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ALL_CHAPMAN, CHAPMAN, TEACH, casePayload, questionsFor, rateBand, type Dx } from '../src/content/chapman';
import { fingerprint, reviewOf } from '../src/content/review';
import { decodeWmc } from '../src/lib/wmc';

const DIR = fileURLToPath(new URL('../public/chapman/', import.meta.url));
let fail = 0;
const check = (name: string, ok: boolean) => { console.log(`  ${ok ? '✓' : '✗'} ${name}`); if (!ok) fail++; };
console.log('\nReal rhythm bank (Chapman-Shaoxing)');

check(`${ALL_CHAPMAN.length} cases loaded (expect 300+)`, ALL_CHAPMAN.length >= 300);
check('case ids are unique', new Set(ALL_CHAPMAN.map(c => c.id)).size === ALL_CHAPMAN.length);
check('every diagnosis has teaching text with 3 confusables', (Object.keys(TEACH) as Dx[]).every(d => TEACH[d].look.length >= 2 && TEACH[d].confusables.length >= 3 && !TEACH[d].confusables.includes(d)));

let missing = 0, badHash = 0, badDecode = 0, bytes = 0;
for (const c of ALL_CHAPMAN) {
  const f = DIR + c.id + '.bin';
  if (!existsSync(f)) { missing++; continue; }
  const b = readFileSync(f); bytes += statSync(f).size;
  if (createHash('sha256').update(b).digest('hex').slice(0, 16) !== c.sig) badHash++;
  try {
    const r = decodeWmc(new Uint8Array(b));
    if (r.fs !== 250 || r.uV.length !== 12 || r.uV.some(l => l.length !== 2500)) badDecode++;
    const ii = r.uV[1]; const span = Math.max(...ii) - Math.min(...ii);
    if (span < 200 || span > 8000) badDecode++;
  } catch { badDecode++; }
}
check('every case has its signal file', missing === 0);
check('signal files match their recorded checksum', badHash === 0);
check('every signal decodes to 12 leads × 10 s at 250 Hz with plausible amplitude', badDecode === 0);
check(`total signal size ${(bytes / 1e6).toFixed(1)} MB (≤ 15 MB; loaded one case at a time)`, bytes <= 15e6);

const qs = ALL_CHAPMAN.flatMap(c => c.questions);
check(`${qs.length} questions (expect 600+)`, qs.length >= 600);
check('every question has 4 unique options and a valid answer', qs.every(q => q.options.length === 4 && new Set(q.options).size === 4 && q.answer >= 0 && q.answer < 4));
check('the diagnosis answer is the case diagnosis', ALL_CHAPMAN.every(c => { const q = c.questions[c.questions.length - 1]; return q.options[q.answer] === TEACH[c.dx].name; }));
check('rate answers agree with the measured rate', ALL_CHAPMAN.every(c => { const b = rateBand(c.hr); return b === null ? c.questions.length === 1 : c.questions[0].answer === b; }));
check('rate questions skip borderline rates', rateBand(58) === null && rateBand(103) === null && rateBand(72) === 1 && rateBand(180) === 3);
check('questions are deterministic (stable fingerprints)', ALL_CHAPMAN.every(c => JSON.stringify(questionsFor(c)) === JSON.stringify(c.questions)));
check('options are not all in the same position', new Set(ALL_CHAPMAN.map(c => c.questions[c.questions.length - 1].answer)).size === 4);

// Sign-off gate
const c0 = ALL_CHAPMAN[0];
check('all cases start as drafts', ALL_CHAPMAN.every(c => c.review.status === 'draft'));
check('in a test run drafts are shown (dev mode)', CHAPMAN.length === ALL_CHAPMAN.length);
const { teach: _t, questions: _q, review: _r, ...m0 } = c0;
const h = fingerprint(casePayload(m0));
check('editing the explanation changes the case fingerprint', fingerprint({ ...casePayload(m0), teaching: { ...TEACH[c0.dx], pitfall: TEACH[c0.dx].pitfall + ' ' } }) !== h);
check('changing the signal file changes the case fingerprint', fingerprint(casePayload({ ...m0, sig: '0000000000000000' })) !== h);
check('the stored case fingerprint covers exactly the case, its teaching text and questions', c0.review.hash === h && reviewOf('cs:not-approved', casePayload(m0)).status === 'draft');

console.log(fail ? `\n${fail} rhythm-bank check(s) failed` : '\nRhythm bank OK');
process.exit(fail ? 1 : 0);
