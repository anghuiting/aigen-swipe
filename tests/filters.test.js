import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesQuery } from '../js/filters.js';

const card = { title: 'Snow Song', artists: [{ id: 'a', name: 'Artist Ä' }, { id: 'b', name: '歌手乙' }], album: 'Winter LP' };

test('query matches title, any artist, or album, ignoring case', () => {
  assert.ok(matchesQuery(card, 'snow'));
  assert.ok(matchesQuery(card, '歌手乙'));
  assert.ok(matchesQuery(card, 'artist ä'));
  assert.ok(matchesQuery(card, 'WINTER'));
  assert.ok(!matchesQuery(card, 'summer'));
});

test('blank query matches everything', () => {
  assert.ok(matchesQuery(card, ''));
  assert.ok(matchesQuery(card, '   '));
  assert.ok(matchesQuery(card, undefined));
});
