// URIs to add: skip a song when any of its versions is already in the playlist,
// and never add the same song twice from one selection.
export function planAdditions(cards, existingTrackIds) {
  const seen = new Set();
  const uris = [];
  for (const c of cards) {
    if (seen.has(c.key) || c.trackIds.some((id) => existingTrackIds.has(id))) continue;
    seen.add(c.key);
    uris.push(c.uri);
  }
  return uris;
}
