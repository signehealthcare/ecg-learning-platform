import assert from 'node:assert/strict';
import { mergeProgress } from '../src/lib/merge';

const a = { level: 'clinical' as const, done: { af: 5, sinus: 10 }, attempts: [{ at: 1, item: 'q1', topic: 'af', correct: true }], review: { q1: { item: 'q1', box: 1, due: 100 } }, mastery: { af: { score: 3, total: 5, at: 1 } }, placement: null, deck: ['x'] };
const b = { level: null, done: { sinus: 7, blocks: 9 }, attempts: [{ at: 1, item: 'q1', topic: 'af', correct: true }, { at: 2, item: 'q2', topic: 'af', correct: false }], review: { q1: { item: 'q1', box: 2, due: 500 }, q2: { item: 'q2', box: 0, due: 50 } }, mastery: { af: { score: 5, total: 5, at: 2 } }, placement: { at: 3, level: 'postgrad' as const, score: 8, total: 10 }, deck: ['y', 'x'] };
const m = mergeProgress(a, b);
assert.deepEqual(m.done, { af: 5, sinus: 7, blocks: 9 }, 'done keeps the earliest completion of each topic');
assert.equal(m.attempts.length, 2, 'duplicate attempts are counted once');
assert.equal(m.review.q1.box, 2, 'the more advanced review card wins');
assert.ok(m.review.q2, 'cards from either device are kept');
assert.equal(m.mastery.af.score, 5, 'best mastery wins');
assert.equal(m.placement?.level, 'postgrad', 'latest placement wins');
assert.equal(m.level, 'clinical', 'this device keeps its chosen level');
assert.equal(mergeProgress({ ...b }, a).level, 'clinical', 'a new device takes the account level');
assert.deepEqual(m.deck.sort(), ['x', 'y']);
assert.deepEqual(mergeProgress(m, m), m, 'merging is idempotent');
console.log('Progress merge OK');
