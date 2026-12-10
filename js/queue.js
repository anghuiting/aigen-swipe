import { LIKED_NAME } from './config.js';

const byOrder = (a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1];

// Undecided cards in swipe order: the chosen start playlist, then songs that
// are only in Liked Songs, then everything else.
export function nextCards(cards, decisions, startSource) {
  const group = (c) => {
    if (startSource && c.sources.includes(startSource)) return 0;
    if (c.sources.length === 1 && c.sources[0] === LIKED_NAME) return 1;
    return 2;
  };
  return cards
    .filter((c) => !decisions.has(c.key))
    .map((c) => [group(c), c])
    .sort(([ga, a], [gb, b]) => ga - gb || byOrder(a, b))
    .map(([, c]) => c);
}

export function lastDecision(decisions) {
  let best = null;
  for (const [key, d] of decisions) if (!best || d.at > best.at) best = { key, at: d.at };
  return best ? best.key : null;
}
