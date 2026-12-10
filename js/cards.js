// Merge parsed songs into swipeable cards. Only pure re-releases merge
// (Remaster / Single / Album / Deluxe); every other variant — Taylor's Version,
// live, acoustic, remix, feat., slowed, demo… — stays its own card.

const VARIANT_SUFFIXES = [
  / - (\d{4} )?remaster(ed)?( \d{4})?( version)?$/,
  / - (single|album) version$/,
  / - deluxe( edition| version)?$/,
  / [([](\d{4} )?remaster(ed)?( \d{4})?( version)?[)\]]$/,
  / [([](single|album) version[)\]]$/,
  / [([]deluxe( edition| version)?[)\]]$/,
];

export function normalizeTitle(title) {
  let t = title.toLowerCase().replace(/\s+/g, ' ').trim();
  for (let changed = true; changed; ) {
    changed = false;
    for (const re of VARIANT_SUFFIXES) {
      const next = t.replace(re, '');
      if (next !== t) { t = next.trim(); changed = true; }
    }
  }
  return t;
}

export function cardKey(song) {
  return `${song.artists[0]?.id ?? ''}|${normalizeTitle(song.title)}`;
}

const byOrder = (a, b) => a[0] - b[0] || a[1] - b[1];

export function buildCards(songs) {
  const groups = new Map();
  for (const s of songs) {
    const key = cardKey(s);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }

  const cards = [];
  for (const [key, group] of groups) {
    group.sort((a, b) => a.addedAt.localeCompare(b.addedAt) || byOrder([a.sourceIndex, a.position], [b.sourceIndex, b.position]));
    const p = group[0];
    cards.push({
      key,
      title: p.title,
      artists: p.artists,
      primaryArtistId: p.artists[0]?.id ?? '',
      album: p.album,
      year: p.year,
      image: p.image,
      uri: p.uri,
      trackIds: [...new Set(group.map((s) => s.trackId))],
      sources: [...new Set(group.map((s) => s.source))],
      firstAddedAt: p.addedAt,
      playable: p.playable,
      order: group.map((s) => [s.sourceIndex, s.position]).sort(byOrder)[0],
    });
  }
  return cards.sort((a, b) => byOrder(a.order, b.order));
}
