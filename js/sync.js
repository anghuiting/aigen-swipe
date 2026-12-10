import { LIKED_NAME, AIGEN_RE } from './config.js';
import { parseEntry, skipReason } from './parse.js';
import { buildCards } from './cards.js';

export const membershipToKv = (m) => Object.fromEntries([...m].map(([name, keys]) => [name, [...keys]]));
export const membershipFromKv = (obj) => new Map(Object.entries(obj ?? {}).map(([name, keys]) => [name, new Set(keys)]));

// Read Liked Songs + the user's own playlists from Spotify into the phone.
// Decisions are never touched, so re-syncing is always safe.
export async function syncLibrary(api, store, onProgress = () => {}) {
  const me = await api.getMe();
  const own = await api.getOwnPlaylists(me.id);
  const aigen = own.filter((p) => AIGEN_RE.test(p.name));
  const sources = [{ id: null, name: LIKED_NAME }, ...own.filter((p) => !AIGEN_RE.test(p.name))];

  const songs = [];
  const skipped = { local: 0, episode: 0, missing: 0 };
  for (const [sourceIndex, src] of sources.entries()) {
    onProgress(sourceIndex, sources.length);
    const entries = src.id ? await api.getPlaylistEntries(src.id) : await api.getLikedEntries();
    entries.forEach((e, position) => {
      const why = skipReason(e);
      if (why) skipped[why]++;
      else songs.push(parseEntry(e, src.name, sourceIndex, position));
    });
  }
  onProgress(sources.length, sources.length);

  const cards = buildCards(songs);
  const keyByTrack = new Map();
  for (const c of cards) for (const id of c.trackIds) keyByTrack.set(id, c.key);

  const membership = new Map();
  for (const p of aigen) {
    const keys = new Set();
    for (const id of await api.getPlaylistTrackIds(p.id)) if (keyByTrack.has(id)) keys.add(keyByTrack.get(id));
    membership.set(p.name, keys);
  }

  await store.replaceCards(cards);
  await store.setKv('sources', sources.map((s) => s.name));
  await store.setKv('membership', membershipToKv(membership));
  await store.setKv('lastSync', new Date().toISOString());
  return { cards: cards.length, skipped, sources: sources.map((s) => s.name), membership };
}
