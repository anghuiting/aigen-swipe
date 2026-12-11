import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../js/spotify.js';

const API = 'https://api.spotify.com/v1/';

function res(status, body, headers = {}) {
  return { ok: status >= 200 && status < 300, status, headers: { get: (k) => headers[k] ?? null }, json: async () => body };
}

// Replays queued responses; records each call.
function scripted(responses) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init, body: init.body ? JSON.parse(init.body) : undefined });
    const next = responses.shift();
    return typeof next === 'function' ? next(url, init) : next;
  };
  return { fetchImpl, calls };
}

function api(fetchImpl, extra = {}) {
  return createApi({ getAccess: async () => 'TOKEN', refresh: async () => 'NEW', fetchImpl, sleep: async () => {}, ...extra });
}

test('retries after 429 using Retry-After', async () => {
  const slept = [];
  const { fetchImpl } = scripted([res(429, {}, { 'Retry-After': '2' }), res(200, { id: 'me' })]);
  const body = await api(fetchImpl, { sleep: async (ms) => slept.push(ms) }).get('me');
  assert.deepEqual(slept, [2000]);
  assert.deepEqual(body, { id: 'me' });
});

test('gives up after 5 rate-limit retries', async () => {
  const { fetchImpl, calls } = scripted(Array.from({ length: 6 }, () => res(429, {}, { 'Retry-After': '1' })));
  await assert.rejects(api(fetchImpl).get('me'), /429/);
  assert.equal(calls.length, 6);
});

test('retries once after 401 with refreshed token', async () => {
  let refreshed = 0;
  const { fetchImpl, calls } = scripted([res(401, { error: { message: 'expired' } }), res(200, { id: 'me' })]);
  const body = await api(fetchImpl, { refresh: async () => { refreshed++; return 'NEW'; } }).get('me');
  assert.equal(refreshed, 1);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer TOKEN');
  assert.equal(calls[1].init.headers.Authorization, 'Bearer NEW');
  assert.deepEqual(body, { id: 'me' });
});

test('a second 401 throws', async () => {
  const { fetchImpl } = scripted([res(401, { error: { message: 'expired' } }), res(401, { error: { message: 'still expired' } })]);
  await assert.rejects(api(fetchImpl).get('me'), /401/);
});

test('other errors throw with the Spotify message', async () => {
  const { fetchImpl } = scripted([res(403, { error: { status: 403, message: 'Forbidden' } })]);
  await assert.rejects(api(fetchImpl).get('me'), /403.*Forbidden/);
});

test('get builds the URL from a path and query params', async () => {
  const { fetchImpl, calls } = scripted([res(200, {})]);
  await api(fetchImpl).get('me/tracks', { limit: 50, market: 'from_token' });
  assert.equal(calls[0].url, `${API}me/tracks?limit=50&market=from_token`);
});

test('paginate follows next', async () => {
  const { fetchImpl, calls } = scripted([
    res(200, { items: [1, 2], next: `${API}me/playlists?offset=2` }),
    res(200, { items: [3], next: null }),
  ]);
  const out = [];
  for await (const x of api(fetchImpl).paginate('me/playlists', { limit: 2 })) out.push(x);
  assert.deepEqual(out, [1, 2, 3]);
  assert.equal(calls[1].url, `${API}me/playlists?offset=2`);
});

test('getOwnPlaylists keeps only the user\'s playlists across pages', async () => {
  const { fetchImpl } = scripted([
    res(200, { items: [{ id: 'a', name: 'A', owner: { id: 'me' }, items: { total: 3 } }, null], next: `${API}me/playlists?offset=50` }),
    res(200, { items: [{ id: 'b', name: 'B', owner: { id: 'other' }, items: { total: 9 } }, { id: 'c', name: 'C', owner: { id: 'me' }, tracks: { total: 1 } }], next: null }),
  ]);
  assert.deepEqual(await api(fetchImpl).getOwnPlaylists('me'), [{ id: 'a', name: 'A', total: 3 }, { id: 'c', name: 'C', total: 1 }]);
});

test('getPlaylistEntries reads /items with market=from_token', async () => {
  const { fetchImpl, calls } = scripted([res(200, { items: [{ item: { id: 't1' } }], next: null })]);
  assert.deepEqual(await api(fetchImpl).getPlaylistEntries('p1'), [{ item: { id: 't1' } }]);
  assert.equal(calls[0].url, `${API}playlists/p1/items?limit=100&market=from_token`);
});

test('getLikedEntries reads /me/tracks 50 at a time', async () => {
  const { fetchImpl, calls } = scripted([res(200, { items: [{ track: { id: 't1' } }], next: null })]);
  assert.equal((await api(fetchImpl).getLikedEntries()).length, 1);
  assert.equal(calls[0].url, `${API}me/tracks?limit=50&market=from_token`);
});

test('createPrivatePlaylist posts to me/playlists with public:false', async () => {
  const { fetchImpl, calls } = scripted([res(201, { id: 'p9', name: 'AIGEN[RNB]', public: false })]);
  assert.deepEqual(await api(fetchImpl).createPrivatePlaylist('AIGEN[RNB]'), { id: 'p9', name: 'AIGEN[RNB]' });
  assert.equal(calls[0].url, `${API}me/playlists`);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].body.name, 'AIGEN[RNB]');
  assert.equal(calls[0].body.public, false);
});

test('createPrivatePlaylist uses the given description', async () => {
  const { fetchImpl, calls } = scripted([res(201, { id: 'p9', name: 'AIGEN[RNB]' })]);
  await api(fetchImpl).createPrivatePlaylist('AIGEN[RNB]', 'Created by User A');
  assert.equal(calls[0].body.description, 'Created by User A');
});

test('addItems chunks by 100', async () => {
  const { fetchImpl, calls } = scripted([res(201, {}), res(201, {}), res(201, {})]);
  const uris = Array.from({ length: 250 }, (_, i) => `spotify:track:${i}`);
  await api(fetchImpl).addItems('p1', uris);
  assert.deepEqual(calls.map((c) => c.url), Array(3).fill(`${API}playlists/p1/items`));
  assert.deepEqual(calls.map((c) => c.body.uris.length), [100, 100, 50]);
  assert.equal(calls[2].body.uris[49], 'spotify:track:249');
});

test('getPlaylistTrackIds reads item, falls back to track, skips booleans and nulls', async () => {
  const { fetchImpl } = scripted([res(200, {
    items: [{ item: { id: 't1' }, track: true }, { track: { id: 't2' } }, { item: null, track: false }],
    next: null,
  })]);
  assert.deepEqual([...await api(fetchImpl).getPlaylistTrackIds('p1')].sort(), ['t1', 't2']);
});
