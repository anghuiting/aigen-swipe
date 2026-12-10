import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextCards, lastDecision } from '../js/queue.js';
import { LIKED_NAME } from '../js/config.js';

const c = (key, sources, order) => ({ key, sources, order });
const cards = [
  c('rest2', ['P2'], [2, 0]),
  c('start2', ['P3'], [3, 1]),
  c('liked1', [LIKED_NAME], [0, 1]),
  c('rest1', ['P1'], [1, 0]),
  c('start1', ['P3', 'P1'], [1, 5]),
  c('liked0', [LIKED_NAME], [0, 0]),
  c('likedAndP2', [LIKED_NAME, 'P2'], [0, 2]),
];
const keys = (list) => list.map((x) => x.key);

test('orders start source, then liked-only, then rest', () => {
  assert.deepEqual(keys(nextCards(cards, new Map(), 'P3')), ['start1', 'start2', 'liked0', 'liked1', 'likedAndP2', 'rest1', 'rest2']);
});

test('null startSource puts liked-only first', () => {
  assert.deepEqual(keys(nextCards(cards, new Map(), null)), ['liked0', 'liked1', 'likedAndP2', 'rest1', 'start1', 'rest2', 'start2']);
});

test('skips decided cards', () => {
  const decisions = new Map([['liked0', { verdict: 'keep', at: 1 }], ['start1', { verdict: 'reject', at: 2 }]]);
  assert.deepEqual(keys(nextCards(cards, decisions, 'P3')), ['start2', 'liked1', 'likedAndP2', 'rest1', 'rest2']);
});

test('lastDecision returns most recent', () => {
  assert.equal(lastDecision(new Map([['a', { at: 5 }], ['b', { at: 9 }], ['c', { at: 7 }]])), 'b');
  assert.equal(lastDecision(new Map()), null);
});
