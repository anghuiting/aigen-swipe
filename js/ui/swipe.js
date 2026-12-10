import { nextCards, lastDecision } from '../queue.js';
import { h, tagLabels } from './dom.js';

const THRESHOLD = 0.3; // share of card width to count as a swipe

export function createSwipeScreen({ store }) {
  const $ = (sel) => document.querySelector(sel);
  const area = $('#cardArea');
  const select = $('#startSource');
  let cards = [];
  let decisions = new Map();
  let tags = null;
  let busy = false;

  async function load() {
    [cards, decisions, tags] = await Promise.all([store.allCards(), store.allDecisions(), store.getKv('tags')]);
    const sources = (await store.getKv('sources')) ?? [];
    const start = (await store.getKv('startSource')) ?? '';
    select.replaceChildren(
      h('option', { value: '' }, '默认顺序'),
      ...sources.map((s) => h('option', { value: s, selected: s === start }, `先滑：${s}`)),
    );
    render();
  }

  function render() {
    const queue = nextCards(cards, decisions, select.value || null);
    $('#swipeCount').textContent = `已滑 ${decisions.size} / ${cards.length}`;
    $('#undoBtn').disabled = decisions.size === 0;
    const card = queue[0];
    if (!card) {
      area.replaceChildren(h('div', { class: 'center' }, h('p', {}, cards.length ? '全部滑完了 🎉' : '还没有歌，先在 ⚙︎ 里重新读取'), h('p', { class: 'muted' }, '去「建歌单」把保留的歌存起来吧')));
      return;
    }
    area.replaceChildren(cardView(card));
  }

  function cardView(card) {
    const trackId = card.uri.split(':').pop();
    const el = h('article', { class: 'card' },
      h('div', { class: 'stamp keep' }, '保留'),
      h('div', { class: 'stamp reject' }, '不要'),
      card.image ? h('img', { class: 'cover', src: card.image, alt: '', draggable: 'false' }) : h('div', { class: 'cover blank' }),
      h('h2', { class: 'title' }, card.title),
      h('p', { class: 'artists' }, card.artists.map((a) => a.name).join(' / ')),
      h('p', { class: 'muted small' }, [card.album, card.year].filter(Boolean).join(' · ')),
      card.playable ? null : h('p', { class: 'badge' }, '当前地区无法播放'),
      h('div', { class: 'chips' },
        tagLabels(card, tags).map((t) => h('span', { class: 'chip tag' }, t)),
        card.sources.map((s) => h('span', { class: 'chip' }, s))),
      h('iframe', {
        class: 'player', src: `https://open.spotify.com/embed/track/${trackId}`, height: '80',
        loading: 'lazy', allow: 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture', title: '试听',
      }),
    );
    attachDrag(el, card);
    return el;
  }

  function attachDrag(el, card) {
    let startX = null;
    let dx = 0;
    el.addEventListener('pointerdown', (e) => {
      if (busy || e.target.tagName === 'IFRAME') return;
      startX = e.clientX;
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (startX === null) return;
      dx = e.clientX - startX;
      el.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`;
      el.style.setProperty('--keep', Math.max(0, dx) / (el.offsetWidth * THRESHOLD));
      el.style.setProperty('--reject', Math.max(0, -dx) / (el.offsetWidth * THRESHOLD));
    });
    const end = () => {
      if (startX === null) return;
      startX = null;
      el.classList.remove('dragging');
      if (Math.abs(dx) > el.offsetWidth * THRESHOLD) decide(card, dx > 0 ? 'keep' : 'reject', el);
      else { el.style.transform = ''; el.style.setProperty('--keep', 0); el.style.setProperty('--reject', 0); }
      dx = 0;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  // Right = keep, left = reject. Saved to the phone before the next card shows.
  async function decide(card, verdict, el = area.querySelector('.card')) {
    if (busy || !card) return;
    busy = true;
    try {
      if (el) {
        el.classList.add('fly');
        el.style.transform = `translateX(${verdict === 'keep' ? 120 : -120}vw) rotate(${verdict === 'keep' ? 25 : -25}deg)`;
      }
      await store.setDecision(card.key, verdict);
      decisions = await store.allDecisions();
      render();
    } finally {
      busy = false;
    }
  }

  async function undo() {
    const key = lastDecision(decisions);
    if (busy || !key) return;
    busy = true;
    try {
      await store.setDecision(key, null);
      decisions = await store.allDecisions();
      render();
    } finally {
      busy = false;
    }
  }

  const current = () => nextCards(cards, decisions, select.value || null)[0];
  $('#keepBtn').addEventListener('click', () => decide(current(), 'keep'));
  $('#rejectBtn').addEventListener('click', () => decide(current(), 'reject'));
  $('#undoBtn').addEventListener('click', undo);
  select.addEventListener('change', async () => { await store.setKv('startSource', select.value || null); render(); });
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('[data-screen="swipe"]').hidden || e.target.matches('input, select, textarea')) return;
    if (e.key === 'ArrowRight') decide(current(), 'keep');
    if (e.key === 'ArrowLeft') decide(current(), 'reject');
    if (e.key === 'Backspace') undo();
  });

  return { onShow: load };
}
