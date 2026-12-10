import { trackOf } from './spotify.js';

// Why an entry can't become a card, or null if it can.
export function skipReason(entry) {
  const t = trackOf(entry);
  if (entry?.is_local || t?.is_local) return 'local';
  if (!t || !t.id) return 'missing';
  if (t.type && t.type !== 'track') return 'episode';
  return null;
}

function pickImage(images = []) {
  const big = images.filter((i) => (i.width ?? 0) >= 300).sort((a, b) => a.width - b.width);
  return (big[0] ?? images[0])?.url ?? '';
}

export function parseEntry(entry, source, sourceIndex, position) {
  if (skipReason(entry)) return null;
  const t = trackOf(entry);
  return {
    trackId: t.id,
    uri: t.uri,
    title: t.name,
    artists: (t.artists ?? []).map((a) => ({ id: a.id, name: a.name })),
    album: t.album?.name ?? '',
    year: (t.album?.release_date ?? '').slice(0, 4),
    image: pickImage(t.album?.images),
    addedAt: entry.added_at ?? '',
    playable: t.is_playable !== false,
    source,
    sourceIndex,
    position,
  };
}
