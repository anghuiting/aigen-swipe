// Spotify Authorization Code + PKCE, entirely in the browser (no client secret).

const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const UNRESERVED = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';

export function createVerifier() {
  const bytes = crypto.getRandomValues(new Uint8Array(64));
  return Array.from(bytes, (b) => UNRESERVED[b % UNRESERVED.length]).join('');
}

export async function challengeFor(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function authorizeUrl({ clientId, redirectUri, scopes, state, challenge }) {
  const u = new URL('https://accounts.spotify.com/authorize');
  u.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: scopes,
    redirect_uri: redirectUri,
    state,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });
  return u.toString();
}

export function parseRedirect(search) {
  const p = new URLSearchParams(search);
  if (p.get('error')) return { error: p.get('error') };
  if (p.get('code')) return { code: p.get('code'), state: p.get('state') };
  return null;
}

async function postToken(form, fetchImpl) {
  const res = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString(),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Spotify login failed (${res.status}): ${body.error_description || body.error}`);
  return body;
}

function toTokens(body, previousRefresh) {
  return {
    access: body.access_token,
    refresh: body.refresh_token || previousRefresh,
    expiresAt: Date.now() + body.expires_in * 1000,
  };
}

export async function exchangeCode({ code, verifier, clientId, redirectUri, fetchImpl = fetch }) {
  const body = await postToken({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: verifier,
  }, fetchImpl);
  return toTokens(body);
}

export async function refreshTokens({ refreshToken, clientId, fetchImpl = fetch }) {
  const body = await postToken({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
  }, fetchImpl);
  return toTokens(body, refreshToken);
}
