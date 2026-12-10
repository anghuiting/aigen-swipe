// Card filtering shared by the lists and build-playlist screens.

export function matchesQuery(card, query) {
  const q = (query ?? '').trim().toLowerCase();
  if (!q) return true;
  return [card.title, card.album, ...card.artists.map((a) => a.name)].some((s) => (s ?? '').toLowerCase().includes(q));
}

// f = {list:'keep'|'reject', lang?, style?, artistId?, source?, query?, notInAigen?}
// lang '未标' = artist missing from tags; lang '不确定' = tagged unsure.
export function filterCards(cards, f, { decisions, tags, membership }) {
  const inAnyAigen = new Set();
  if (f.notInAigen) for (const keys of membership.values()) for (const k of keys) inAnyAigen.add(k);
  const tagOf = (c) => tags?.artists?.[c.primaryArtistId];

  return cards.filter((c) => {
    if (decisions.get(c.key)?.verdict !== f.list) return false;
    const t = tagOf(c);
    if (f.lang === '未标' && t) return false;
    if (f.lang === '不确定' && !t?.unsure) return false;
    if (f.lang && f.lang !== '未标' && f.lang !== '不确定' && t?.lang !== f.lang) return false;
    if (f.style && !t?.styles.includes(f.style)) return false;
    if (f.artistId && c.primaryArtistId !== f.artistId) return false;
    if (f.source && !c.sources.includes(f.source)) return false;
    if (f.notInAigen && inAnyAigen.has(c.key)) return false;
    return matchesQuery(c, f.query);
  });
}
