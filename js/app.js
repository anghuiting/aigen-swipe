import { CLIENT_ID, SCOPES, redirectUri } from './config.js';
import { createVerifier, challengeFor, authorizeUrl, parseRedirect, exchangeCode, refreshTokens } from './auth.js';
import { openStore } from './store.js';

const $ = (sel) => document.querySelector(sel);
let store;

export function show(name) {
  for (const s of document.querySelectorAll('[data-screen]')) s.hidden = s.dataset.screen !== name;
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

async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
  store = await openStore();

  $('#loginBtn').addEventListener('click', () => startLogin().catch((e) => { $('#loginMsg').textContent = e.message; }));
  $('#menuBtn').addEventListener('click', () => { $('#menu').hidden = !$('#menu').hidden; });
  $('#menu').addEventListener('click', async (e) => {
    $('#menu').hidden = true;
    if (e.target.dataset.action === 'logout') { await tokens.clear(); $('#who').textContent = ''; show('login'); }
  });
  for (const b of document.querySelectorAll('.tabbar [data-go]')) b.addEventListener('click', () => show(b.dataset.go));

  try {
    const msg = await finishLoginIfRedirected();
    if (msg) $('#loginMsg').textContent = msg;
    const access = await getAccess();
    if (!access) return show('login');
    const res = await fetch('https://api.spotify.com/v1/me', { headers: { Authorization: `Bearer ${access}` } });
    if (!res.ok) throw new Error(`Spotify ${res.status}`);
    const me = await res.json();
    $('#who').textContent = `已登录：${me.display_name || me.id}`;
    show('swipe');
  } catch (e) {
    $('#loginMsg').textContent = `出错了：${e.message}`;
    show('login');
  }
}

boot();
