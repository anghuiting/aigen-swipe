import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEntry, skipReason } from '../js/parse.js';
import { normalizeTitle, cardKey, buildCards } from '../js/cards.js';
import { LIKED_NAME } from '../js/config.js';

const A = { id: 'artA', name: 'Artist A' };

function song(trackId, title, addedAt, source, sourceIndex = 0, position = 0, extra = {}) {
  return {
    trackId, uri: `spotify:track:${trackId}`, title, artists: [A], album: 'Album', year: '2020',
    image: '', addedAt, playable: true, source, sourceIndex, position, ...extra,
  };
}

test('release variants normalize to the same title', () => {
  for (const t of ['Song A - Remastered 2011', 'Song A (Remastered)', 'Song A - 2015 Remaster', 'Song A - Single Version', 'Song A (Album Version)', 'Song A (Deluxe Edition)'])
    assert.equal(normalizeTitle(t), 'song a', t);
});

test('distinct versions keep a different title', () => {
  for (const t of ["Song A (Taylor's Version)", 'Song A - Live', 'Song A (Acoustic)', 'Song A (Remix)', 'Song A (feat. B)', 'Song A (Chinese Version)', 'Song A - slowed', 'Song A (Piano Version)', 'Song A (Demo)', 'Song A (From "Film")', 'Song A - Instrumental', 'Song A (伴奏)'])
    assert.notEqual(normalizeTitle(t), 'song a', t);
});

test('merges release variants, earliest added is primary', () => {
  const cards = buildCards([
    song('t2', 'Song A - Remastered', '2024-01-01T00:00:00Z', 'P1', 1, 0, { album: 'Remastered Album' }),
    song('t1', 'Song A', '2020-01-01T00:00:00Z', LIKED_NAME, 0, 5),
  ]);
  assert.equal(cards.length, 1);
  const c = cards[0];
  assert.equal(c.uri, 'spotify:track:t1');
  assert.equal(c.title, 'Song A');
  assert.equal(c.album, 'Album');
  assert.deepEqual([...c.trackIds].sort(), ['t1', 't2']);
  assert.deepEqual([...c.sources].sort(), ['P1', LIKED_NAME].sort());
  assert.equal(c.firstAddedAt, '2020-01-01T00:00:00Z');
  assert.deepEqual(c.order, [0, 5]);
  assert.equal(c.primaryArtistId, 'artA');
});

test("Taylor's Version stays separate", () => {
  const cards = buildCards([
    song('t1', 'Song B', '2020-01-01T00:00:00Z', 'P1'),
    song('t2', "Song B (Taylor's Version)", '2021-01-01T00:00:00Z', 'P1', 0, 1),
  ]);
  assert.equal(cards.length, 2);
});

test('same track in two playlists is one card with both sources, no duplicate ids', () => {
  const cards = buildCards([
    song('t1', 'Song C', '2020-01-01T00:00:00Z', 'P1', 1, 3),
    song('t1', 'Song C', '2019-01-01T00:00:00Z', 'P2', 2, 0),
  ]);
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0].trackIds, ['t1']);
  assert.deepEqual([...cards[0].sources].sort(), ['P1', 'P2']);
  assert.deepEqual(cards[0].order, [1, 3]);
});

test('ties on addedAt are broken by source order', () => {
  const [c] = buildCards([
    song('t2', 'Song D', '2020-01-01T00:00:00Z', 'P2', 2, 0),
    song('t1', 'Song D (Remastered)', '2020-01-01T00:00:00Z', 'P1', 1, 9),
  ]);
  assert.equal(c.uri, 'spotify:track:t1');
});

test('key stable across track ids', () => {
  assert.equal(cardKey(song('x1', 'Song A', '', 'P1')), cardKey(song('x2', 'Song A - Remastered 2009', '', 'P2')));
  assert.equal(cardKey(song('x1', 'Song A', '', 'P1')), 'artA|song a');
});

const track = (over = {}) => ({
  type: 'track', id: 't1', uri: 'spotify:track:t1', name: 'Song A', is_local: false, is_playable: true,
  artists: [{ id: 'artA', name: 'Artist A' }],
  album: { name: 'Album', release_date: '2019-05-01', images: [{ url: 'big', width: 640 }, { url: 'mid', width: 300 }, { url: 'small', width: 64 }] },
  ...over,
});

test('parseEntry reads item when track is a boolean', () => {
  const s = parseEntry({ added_at: '2020-01-01T00:00:00Z', is_local: false, item: track(), track: true }, 'P1', 3, 7);
  assert.deepEqual(s, {
    trackId: 't1', uri: 'spotify:track:t1', title: 'Song A', artists: [{ id: 'artA', name: 'Artist A' }],
    album: 'Album', year: '2019', image: 'mid', addedAt: '2020-01-01T00:00:00Z', playable: true,
    source: 'P1', sourceIndex: 3, position: 7,
  });
});

test('parseEntry reads liked-songs entries (track object) and unplayable flag', () => {
  const s = parseEntry({ added_at: '2021-01-01T00:00:00Z', track: track({ is_playable: false }) }, LIKED_NAME, 0, 0);
  assert.equal(s.trackId, 't1');
  assert.equal(s.playable, false);
});

test('parseEntry skips local files, episodes and missing items, with a reason', () => {
  const local = { is_local: true, item: track({ id: null, is_local: true }) };
  const episode = { item: track({ type: 'episode' }) };
  const missing = { item: null, track: false };
  assert.equal(parseEntry(local, 'P', 0, 0), null);
  assert.equal(parseEntry(episode, 'P', 0, 0), null);
  assert.equal(parseEntry(missing, 'P', 0, 0), null);
  assert.deepEqual([skipReason(local), skipReason(episode), skipReason(missing), skipReason({ item: track() })], ['local', 'episode', 'missing', null]);
});
