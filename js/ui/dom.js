// Build DOM without innerHTML so song titles are always plain text.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c);
  return el;
}

// Tag chips for one card: language, styles, 不确定 — or 未标 when tags are loaded but miss this artist.
export function tagLabels(card, tags) {
  if (!tags) return [];
  const t = tags.artists?.[card.primaryArtistId];
  if (!t) return ['未标'];
  return [t.lang, ...t.styles, ...(t.unsure ? ['不确定'] : [])];
}
