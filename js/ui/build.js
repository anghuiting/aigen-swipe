import { fill, h } from './dom.js';
import { LANGS, STYLES } from '../config.js';
import { filterCards } from '../filters.js';
import { aigenName } from '../naming.js';
import { planAdditions } from '../save.js';
import { membershipFromKv, membershipToKv } from '../sync.js';

const LIMIT = 300; // rows rendered at once; 全选 still covers every match

export function createBuildScreen({ store, getApi, toast }) {
  const $ = (sel) => document.querySelector(sel);
  const nameInput = $('#plName');
  const saveBtn = $('#saveBtn');
  const listButtons = [...document.querySelectorAll('[data-blist]')];
  let cards = [];
  let decisions = new Map();
  let tags = null;
  let membership = new Map();
  let list = 'keep';
  let selected = new Set();
  let saving = false;

  const fillSelect = (sel, label, options) => {
    const current = sel.value;
    sel.replaceChildren(h('option', { value: '' }, label), ...options.map(([v, text]) => h('option', { value: v, selected: v === current }, text)));
  };

  async function load() {
    [cards, decisions, tags] = await Promise.all([store.allCards(), store.allDecisions(), store.getKv('tags')]);
    membership = membershipFromKv(await store.getKv('membership'));
    fillSelect($('#fLang'), '全部语言', [...LANGS, '不确定', '未标'].map((l) => [l, l]));
    fillSelect($('#fStyle'), '全部风格', STYLES.map((s) => [s, s]));
    fillSelect($('#fSource'), '全部原歌单', ((await store.getKv('sources')) ?? []).map((s) => [s, s]));
    const artistCount = new Map();
    for (const c of cards) {
      if (decisions.get(c.key)?.verdict !== list) continue;
      const a = c.artists[0];
      if (a) artistCount.set(a.id, { name: a.name, n: (artistCount.get(a.id)?.n ?? 0) + 1 });
    }
    fillSelect($('#fArtist'), '全部歌手', [...artistCount].sort((a, b) => b[1].n - a[1].n).map(([id, { name, n }]) => [id, `${name}（${n}）`]));
    render();
  }

  const currentFilter = () => ({
    list,
    lang: $('#fLang').value || undefined,
    style: $('#fStyle').value || undefined,
    source: $('#fSource').value || undefined,
    artistId: $('#fArtist').value || undefined,
    notInAigen: $('#fNotIn').checked,
    query: $('#fQuery').value,
  });

  const results = () => filterCards(cards, currentFilter(), { decisions, tags, membership });

  function targetName() {
    try { return aigenName(nameInput.value); } catch { return null; }
  }

  function renderFooter() {
    const name = targetName();
    $('#plPreview').textContent = name ? `将存进 ${name}（${membership.has(name) ? '已有歌单，会往里追加' : '新歌单'}）` : '先输入歌单名，例如 rnb';
    $('#selCount').textContent = `已选 ${selected.size} 首`;
    saveBtn.textContent = name ? `存进 ${name}` : '存进…';
    saveBtn.disabled = saving || !name || selected.size === 0;
  }

  function row(card) {
    const badges = [...membership].filter(([, keys]) => keys.has(card.key)).map(([n]) => h('span', { class: 'chip tag' }, n));
    const box = h('input', { type: 'checkbox', checked: selected.has(card.key) });
    box.addEventListener('change', () => { box.checked ? selected.add(card.key) : selected.delete(card.key); renderFooter(); });
    return h('label', { class: 'row' },
      box,
      h('div', { class: 'row-text' },
        h('div', { class: 'row-title' }, card.title),
        h('div', { class: 'muted small' }, card.artists.map((a) => a.name).join(' / ')),
        badges.length ? h('div', { class: 'chips tight' }, badges) : null));
  }

  function render() {
    for (const b of listButtons) b.classList.toggle('active', b.dataset.blist === list);
    const rows = results();
    $('#resultCount').textContent = `${rows.length} 首符合`;
    fill($('#buildRows'),
      ...rows.slice(0, LIMIT).map(row),
      rows.length === 0 ? h('p', { class: 'muted center-text' }, '没有符合的歌') : null,
      rows.length > LIMIT ? h('p', { class: 'muted small center-text' }, `只列出前 ${LIMIT} 首；「全选当前结果」会选中全部 ${rows.length} 首`) : null,
    );
    renderFooter();
  }

  async function save() {
    const name = targetName();
    if (saving || !name || selected.size === 0) return;
    saving = true;
    renderFooter();
    try {
      const api = getApi();
      const chosen = cards.filter((c) => selected.has(c.key));
      const me = await api.getMe();
      const existing = (await api.getOwnPlaylists(me.id)).find((p) => p.name === name);
      const playlist = existing ?? await api.createPrivatePlaylist(name, `Created by ${me.display_name || me.id}`);
      const already = existing ? await api.getPlaylistTrackIds(playlist.id) : new Set();
      const uris = planAdditions(chosen, already);
      await api.addItems(playlist.id, uris);
      membership.set(name, new Set([...(membership.get(name) ?? []), ...chosen.map((c) => c.key)]));
      await store.setKv('membership', membershipToKv(membership));
      selected = new Set();
      toast(`已加入 ${uris.length} 首，跳过 ${chosen.length - uris.length} 首（已经在歌单里）`);
      render();
    } catch (e) {
      toast(`存失败：${e.message}`);
    } finally {
      saving = false;
      renderFooter();
    }
  }

  for (const b of listButtons) b.addEventListener('click', () => { list = b.dataset.blist; selected = new Set(); load(); });
  for (const id of ['#fLang', '#fStyle', '#fSource', '#fArtist', '#fNotIn']) $(id).addEventListener('change', render);
  $('#fQuery').addEventListener('input', render);
  nameInput.addEventListener('input', renderFooter);
  $('#selAll').addEventListener('click', () => { for (const c of results()) selected.add(c.key); render(); });
  $('#selNone').addEventListener('click', () => { selected = new Set(); render(); });
  saveBtn.addEventListener('click', save);

  return { onShow: load };
}
