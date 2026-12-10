import { CLIENT_ID, SCOPES, redirectUri } from './config.js';
import { createVerifier, challengeFor, authorizeUrl, parseRedirect, exchangeCode, refreshTokens } from './auth.js';
import { openStore } from './store.js';
import { createApi } from './spotify.js';
import { syncLibrary } from './sync.js';
import { createSwipeScreen } from './ui/swipe.js';
import { createListsScreen } from './ui/lists.js';
import { createUnlockScreen } from './ui/unlock.js';
import { createBuildScreen } from './ui/build.js';
import { progressFile, readProgressFile } from './progress.js';
import { h } from './ui/dom.js';

const $ = (sel) => document.querySelector(sel);
let store;
let api;
const screens = {};

export function show(name) {
  for (const s of document.querySelectorAll('[data-screen]')) s.hidden = s.dataset.screen !== name;
  screens[name]?.onShow?.();
  const inApp = ['swipe', 'lists', 'build'].includes(name);
  $('.tabbar').hidden = !inApp;
  $('#menuBtn').hidden = name === 'login';
  for (const b of document.querySelectorAll('.tabbar [data-go]')) b.classList.toggle('active', b.dataset.go === name);
}

const tokens = {
  load: () => store.getKv('tokens'),
  save: (t) => store.setKv('tokens', t),
  clear: () => store.setKv('tokens', null),
};

async function refreshAccess() {
  const t = await refreshTokens({ refreshToken: (await tokens.load()).refresh, clientId: CLIENT_ID });
  await tokens.save(t);
  return t.access;
}

async function getAccess() {
  const t = await tokens.load();
  if (!t) return null;
  return Date.now() > t.expiresAt - 60_000 ? refreshAccess() : t.access;
}

async function startLogin() {
  const verifier = createVerifier();
  const state = crypto.randomUUID();
  localStorage.setItem('pkce', JSON.stringify({ verifier, state }));
  // Full-page navigation (not a popup) so iOS home-screen apps come back to themselves.
  location.assign(authorizeUrl({
    clientId: CLIENT_ID,
    redirectUri: redirectUri(),
    scopes: SCOPES,
    state,
    challenge: await challengeFor(verifier),
  }));
}

// Returns an error message for the login screen, or null.
async function finishLoginIfRedirected() {
  const r = parseRedirect(location.search);
  if (!r) return null;
  history.replaceState(null, '', redirectUri());
  const pkce = JSON.parse(localStorage.getItem('pkce') || 'null');
  localStorage.removeItem('pkce');
  if (r.error) return r.error === 'access_denied' ? '你取消了授权' : `登录失败：${r.error}`;
  if (!pkce || pkce.state !== r.state) return '登录没有完成，请在同一个 App 里重新登录';
  await tokens.save(await exchangeCode({ code: r.code, verifier: pkce.verifier, clientId: CLIENT_ID, redirectUri: redirectUri() }));
  return null;
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
}

const currentScreen = () => document.querySelector('[data-screen]:not([hidden])')?.dataset.screen;

// iPhone: share sheet (save to Files / AirDrop). Elsewhere: plain download.
async function exportProgress() {
  const file = progressFile(await store.exportProgress());
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') throw e; }
    return;
  }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importProgress(file) {
  const n = await store.importProgress(await readProgressFile(file));
  toast(`已还原 ${n} 首`);
  show(currentScreen());
}

async function runSync() {
  show('sync');
  $('#syncDone').hidden = true;
  const msg = $('#syncMsg');
  try {
    const r = await syncLibrary(api, store, (done, total) => { msg.textContent = `正在读取：${done}/${total} 个歌单`; });
    msg.textContent = `读到 ${r.cards} 首，跳过 ${r.skipped.local} 首本地文件`;
    $('#syncDone').hidden = false;
  } catch (e) {
    msg.textContent = `读取失败：${e.message}`;
  }
}

async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
  store = await openStore();
  screens.swipe = createSwipeScreen({ store });
  screens.lists = createListsScreen({ store });
  screens.build = createBuildScreen({ store, getApi: () => api, toast });
  screens.unlock = createUnlockScreen({ store, onDone: (msg) => { if (msg) toast(msg); show('swipe'); } });

  $('#loginBtn').addEventListener('click', () => startLogin().catch((e) => { $('#loginMsg').textContent = e.message; }));
  $('#menuBtn').addEventListener('click', () => { $('#menu').hidden = !$('#menu').hidden; });
  $('#menu').addEventListener('click', async (e) => {
    $('#menu').hidden = true;
    const action = e.target.dataset.action;
    if (action === 'logout') { await tokens.clear(); $('#who').textContent = ''; show('login'); }
    if (action === 'resync') await runSync();
    if (action === 'export') await exportProgress().catch((err) => toast(`导出失败：${err.message}`));
    if (action === 'import') $('#importFile').click();
    if (action === 'unlock') show('unlock');
  });
  $('#importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) await importProgress(file).catch((err) => toast(err.message));
  });
  $('#syncDone').addEventListener('click', async () => show((await store.getKv('tags')) ? 'swipe' : 'unlock'));
  for (const b of document.querySelectorAll('.tabbar [data-go]')) b.addEventListener('click', () => show(b.dataset.go));

  try {
    const msg = await finishLoginIfRedirected();
    if (msg) $('#loginMsg').textContent = msg;
    const access = await getAccess();
    if (!access) return show('login');
    api = createApi({ getAccess, refresh: refreshAccess });
    const me = await api.getMe();
    $('#who').textContent = `已登录：${me.display_name || me.id}`;
    if (await store.getKv('lastSync')) show('swipe');
    else await runSync();
  } catch (e) {
    $('#loginMsg').textContent = `出错了：${e.message}`;
    show('login');
  }
}

boot();
