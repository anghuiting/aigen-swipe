import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesQuery, filterCards } from '../js/filters.js';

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

const mk = (key, artistId, extra = {}) => ({ key, title: key, album: '', artists: [{ id: artistId, name: artistId }], primaryArtistId: artistId, sources: ['P1'], ...extra });
const pool = [mk('k1', 'rnbA'), mk('k2', 'popB', { sources: ['P2'] }), mk('k3', 'unknown'), mk('k4', 'unsureC'), mk('k5', 'rnbA')];
const ctx = {
  decisions: new Map([
    ['k1', { verdict: 'keep' }], ['k2', { verdict: 'keep' }], ['k3', { verdict: 'keep' }],
    ['k4', { verdict: 'keep' }], ['k5', { verdict: 'reject' }],
  ]),
  tags: { artists: {
    rnbA: { lang: '英文', styles: ['R&B'], unsure: false },
    popB: { lang: '华语', styles: ['流行'], unsure: false },
    unsureC: { lang: '其他', styles: [], unsure: true },
  } },
  membership: new Map([['AIGEN[RNB]', new Set(['k1'])]]),
};
const run = (f) => filterCards(pool, f, ctx).map((c) => c.key);

test('keep list only', () => {
  assert.deepEqual(run({ list: 'keep' }), ['k1', 'k2', 'k3', 'k4']);
  assert.deepEqual(run({ list: 'reject' }), ['k5']);
});

test('style R&B', () => {
  assert.deepEqual(run({ list: 'keep', style: 'R&B' }), ['k1']);
});

test('lang filter', () => {
  assert.deepEqual(run({ list: 'keep', lang: '华语' }), ['k2']);
});

test('未标 and 不确定', () => {
  assert.deepEqual(run({ list: 'keep', lang: '未标' }), ['k3']);
  assert.deepEqual(run({ list: 'keep', lang: '不确定' }), ['k4']);
});

test('notInAigen', () => {
  assert.deepEqual(run({ list: 'keep', notInAigen: true }), ['k2', 'k3', 'k4']);
});

test('artist and source filters', () => {
  assert.deepEqual(run({ list: 'keep', artistId: 'popB' }), ['k2']);
  assert.deepEqual(run({ list: 'keep', source: 'P2' }), ['k2']);
});

test('query matches artist name', () => {
  assert.deepEqual(run({ list: 'keep', query: 'UNSUREc' }), ['k4']);
});
