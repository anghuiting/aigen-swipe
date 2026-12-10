import { h } from './dom.js';
import { matchesQuery } from '../filters.js';

const LIMIT = 200; // rows rendered at once; search narrows the rest

export function createListsScreen({ store }) {
  const $ = (sel) => document.querySelector(sel);
  const search = $('#listSearch');
  const rowsEl = $('#listRows');
  const segButtons = [...document.querySelectorAll('[data-verdict]')];
  let verdict = 'keep';
  let cards = [];
  let decisions = new Map();

  async function load() {
    [cards, decisions] = await Promise.all([store.allCards(), store.allDecisions()]);
    render();
  }

  async function flip(card) {
    await store.setDecision(card.key, verdict === 'keep' ? 'reject' : 'keep');
    decisions = await store.allDecisions();
    render();
  }

  function row(card) {
    return h('div', { class: 'row' },
      card.image ? h('img', { class: 'thumb', src: card.image, alt: '', loading: 'lazy' }) : h('div', { class: 'thumb' }),
      h('div', { class: 'row-text' },
        h('div', { class: 'row-title' }, card.title),
        h('div', { class: 'muted small' }, card.artists.map((a) => a.name).join(' / '))),
      h('button', { class: 'flip', onclick: () => flip(card) }, verdict === 'keep' ? '改成不要' : '改成保留'));
  }

  function render() {
    const counts = { keep: 0, reject: 0 };
    for (const d of decisions.values()) counts[d.verdict]++;
    for (const b of segButtons) {
      b.classList.toggle('active', b.dataset.verdict === verdict);
      b.textContent = `${b.dataset.verdict === 'keep' ? '保留' : '不要'} ${counts[b.dataset.verdict]}`;
    }
    const rows = cards
      .filter((c) => decisions.get(c.key)?.verdict === verdict && matchesQuery(c, search.value))
      .sort((a, b) => decisions.get(b.key).at - decisions.get(a.key).at);
    rowsEl.replaceChildren(
      ...rows.slice(0, LIMIT).map(row),
      rows.length === 0 ? h('p', { class: 'muted center-text' }, search.value ? '没有符合的歌' : '这里还没有歌') : null,
      rows.length > LIMIT ? h('p', { class: 'muted small center-text' }, `还有 ${rows.length - LIMIT} 首，用搜索缩小范围`) : null,
    );
  }

  for (const b of segButtons) b.addEventListener('click', () => { verdict = b.dataset.verdict; render(); });
  search.addEventListener('input', render);

  return { onShow: load };
}
