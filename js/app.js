import { CLIENT_ID, SCOPES, redirectUri } from './config.js';
import { createVerifier, challengeFor, authorizeUrl, parseRedirect, exchangeCode, refreshTokens } from './auth.js';

const $ = (sel) => document.querySelector(sel);

export function show(name) {
  for (const s of document.querySelectorAll('[data-screen]')) s.hidden = s.dataset.screen !== name;
  const inApp = ['swipe', 'lists', 'build'].includes(name);
  $('.tabbar').hidden = !inApp;
  $('#menuBtn').hidden = name === 'login';
  for (const b of document.querySelectorAll('.tabbar [data-go]')) b.classList.toggle('active', b.dataset.go === name);
}

// Tokens live in localStorage until the IndexedDB store exists.
const tokens = {
  load: () => JSON.parse(localStorage.getItem('tokens') || 'null'),
  save: (t) => localStorage.setItem('tokens', JSON.stringify(t)),
  clear: () => localStorage.removeItem('tokens'),
};

async function getAccess() {
  let t = tokens.load();
  if (!t) return null;
  if (Date.now() > t.expiresAt - 60_000) {
    t = await refreshTokens({ refreshToken: t.refresh, clientId: CLIENT_ID });
    tokens.save(t);
  }
  return t.access;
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
  tokens.save(await exchangeCode({ code: r.code, verifier: pkce.verifier, clientId: CLIENT_ID, redirectUri: redirectUri() }));
  return null;
}

async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  $('#loginBtn').addEventListener('click', () => startLogin().catch((e) => { $('#loginMsg').textContent = e.message; }));
  $('#menuBtn').addEventListener('click', () => { $('#menu').hidden = !$('#menu').hidden; });
  $('#menu').addEventListener('click', (e) => {
    $('#menu').hidden = true;
    if (e.target.dataset.action === 'logout') { tokens.clear(); $('#who').textContent = ''; show('login'); }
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
