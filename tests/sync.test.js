import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../js/spotify.js';
import { openStore } from '../js/store.js';
import { syncLibrary, membershipToKv, membershipFromKv } from '../js/sync.js';
import { LIKED_NAME } from '../js/config.js';

let n = 0;
const API = 'https://api.spotify.com/v1/';
const artist = { id: 'artA', name: 'Artist A' };
const tr = (id, name = `Song ${id}`) => ({ type: 'track', id, uri: `spotify:track:${id}`, name, artists: [artist], album: { name: 'Al', release_date: '2020', images: [] } });
const entry = (id, name) => ({ added_at: '2020-01-01T00:00:00Z', item: tr(id, name), track: true });
const playlist = (id, name, owner = 'me') => ({ id, name, owner: { id: owner }, items: { total: 1 } });

// A tiny fake Spotify server keyed by path.
function fakeSpotify({ playlists, entries, liked = [] }) {
  const ok = (body) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => body });
  return async (url) => {
    const u = new URL(url);
    const path = u.pathname.replace('/v1/', '');
    if (path === 'me') return ok({ id: 'me' });
    if (path === 'me/tracks') return ok({ items: liked, next: null });
    if (path === 'me/playlists') {
      const offset = Number(u.searchParams.get('offset') || 0);
      const page = playlists.slice(offset, offset + 50);
      return ok({ items: page, next: offset + 50 < playlists.length ? `${API}me/playlists?offset=${offset + 50}&limit=50` : null });
    }
    const m = path.match(/^playlists\/(.+)\/items$/);
    if (m) return ok({ items: entries[m[1]] ?? [], next: null });
    throw new Error(`unexpected ${url}`);
  };
}

async function run(fixture) {
  const api = createApi({ getAccess: async () => 'T', refresh: async () => 'T', fetchImpl: fakeSpotify(fixture), sleep: async () => {} });
  const store = await openStore(indexedDB, `sync-${n++}`);
  const progress = [];
  const result = await syncLibrary(api, store, (done, total) => progress.push([done, total]));
  return { result, store, progress };
}

test('excludes AIGEN and others\' playlists from sources', async () => {
  const { result, store } = await run({
    playlists: [playlist('p1', 'Mine'), playlist('px', 'Theirs', 'someone'), playlist('a1', 'AIGEN[RNB]')],
    entries: { p1: [entry('t1')], a1: [] },
    liked: [entry('t2')],
  });
  assert.deepEqual(result.sources, [LIKED_NAME, 'Mine']);
  assert.deepEqual(await store.getKv('sources'), [LIKED_NAME, 'Mine']);
  assert.equal(result.cards, 2);
  assert.equal((await store.allCards()).length, 2);
  assert.ok(!Number.isNaN(Date.parse(await store.getKv('lastSync'))));
});

test('liked songs come first as source 0', async () => {
  const { store } = await run({ playlists: [playlist('p1', 'Mine')], entries: { p1: [entry('t1')] }, liked: [entry('t2')] });
  const cards = await store.allCards();
  assert.deepEqual(cards.find((c) => c.uri.endsWith('t2')).order, [0, 0]);
  assert.deepEqual(cards.find((c) => c.uri.endsWith('t1')).order, [1, 0]);
});

test('builds membership from AIGEN playlists', async () => {
  const { result, store } = await run({
    playlists: [playlist('p1', 'Mine'), playlist('a1', 'AIGEN[RNB]')],
    entries: { p1: [entry('t1'), entry('t3')], a1: [entry('t1'), entry('zz')] },
  });
  const key = (await store.allCards()).find((c) => c.uri.endsWith('t1')).key;
  assert.deepEqual([...result.membership.get('AIGEN[RNB]')], [key]);
  assert.deepEqual(await store.getKv('membership'), { 'AIGEN[RNB]': [key] });
});

test('reads playlists across pages', async () => {
  const playlists = Array.from({ length: 60 }, (_, i) => playlist(`p${i}`, `List ${i}`));
  const entries = Object.fromEntries(playlists.map((p, i) => [p.id, [entry(`t${i}`)]]));
  const { result, progress } = await run({ playlists, entries });
  assert.equal(result.sources.length, 61);
  assert.equal(result.cards, 60);
  assert.deepEqual(progress.at(-1), [61, 61]);
});

test('counts skipped local files', async () => {
  const local = { is_local: true, item: { ...tr(null, 'Local'), is_local: true } };
  const { result } = await run({ playlists: [playlist('p1', 'Mine')], entries: { p1: [entry('t1'), local] } });
  assert.deepEqual(result.skipped, { local: 1, episode: 0, missing: 0 });
  assert.equal(result.cards, 1);
});

test('re-sync keeps decisions', async () => {
  const fixture = { playlists: [playlist('p1', 'Mine')], entries: { p1: [entry('t1')] } };
  const { store } = await run(fixture);
  const [c] = await store.allCards();
  await store.setDecision(c.key, 'keep');
  const api = createApi({ getAccess: async () => 'T', refresh: async () => 'T', fetchImpl: fakeSpotify(fixture), sleep: async () => {} });
  await syncLibrary(api, store);
  assert.equal((await store.allDecisions()).get(c.key).verdict, 'keep');
});

test('membership converts to and from its stored form', () => {
  const m = new Map([['AIGEN[A]', new Set(['k1', 'k2'])]]);
  assert.deepEqual(membershipToKv(m), { 'AIGEN[A]': ['k1', 'k2'] });
  assert.deepEqual(membershipFromKv({ 'AIGEN[A]': ['k1', 'k2'] }), m);
  assert.deepEqual(membershipFromKv(undefined), new Map());
});
