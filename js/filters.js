// Card filtering shared by the lists and build-playlist screens.

export function matchesQuery(card, query) {
  const q = (query ?? '').trim().toLowerCase();
  if (!q) return true;
  return [card.title, card.album, ...card.artists.map((a) => a.name)].some((s) => (s ?? '').toLowerCase().includes(q));
}
