import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVerifier, challengeFor, authorizeUrl, parseRedirect, exchangeCode, refreshTokens } from '../js/auth.js';

function fakeFetch(responseBody, calls) {
  return async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, json: async () => responseBody };
  };
}

test('challengeFor matches the RFC 7636 test vector', async () => {
  assert.equal(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('createVerifier returns 64 unreserved characters', () => {
  const v = createVerifier();
  assert.match(v, /^[A-Za-z0-9\-._~]{64}$/);
  assert.notEqual(v, createVerifier());
});

test('authorizeUrl builds the Spotify PKCE authorize request', () => {
  const u = new URL(authorizeUrl({ clientId: 'cid', redirectUri: 'http://127.0.0.1:8000/', scopes: 'a b', state: 'st', challenge: 'ch' }));
  assert.equal(u.host, 'accounts.spotify.com');
  assert.equal(u.pathname, '/authorize');
  const p = u.searchParams;
  assert.equal(p.get('response_type'), 'code');
  assert.equal(p.get('code_challenge_method'), 'S256');
  assert.equal(p.get('code_challenge'), 'ch');
  assert.equal(p.get('client_id'), 'cid');
  assert.equal(p.get('scope'), 'a b');
  assert.equal(p.get('state'), 'st');
  assert.equal(p.get('redirect_uri'), 'http://127.0.0.1:8000/');
});

test('parseRedirect reads code/state, error, or nothing', () => {
  assert.deepEqual(parseRedirect('?code=abc&state=s'), { code: 'abc', state: 's' });
  assert.deepEqual(parseRedirect('?error=access_denied'), { error: 'access_denied' });
  assert.equal(parseRedirect(''), null);
});

test('exchangeCode posts the PKCE form and returns tokens', async () => {
  const calls = [];
  const before = Date.now();
  const t = await exchangeCode({
    code: 'c1', verifier: 'v1', clientId: 'cid', redirectUri: 'http://127.0.0.1:8000/',
    fetchImpl: fakeFetch({ access_token: 'A', refresh_token: 'R', expires_in: 3600 }, calls),
  });
  assert.equal(calls[0].url, 'https://accounts.spotify.com/api/token');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/x-www-form-urlencoded');
  const form = new URLSearchParams(calls[0].init.body);
  assert.equal(form.get('grant_type'), 'authorization_code');
  assert.equal(form.get('code'), 'c1');
  assert.equal(form.get('redirect_uri'), 'http://127.0.0.1:8000/');
  assert.equal(form.get('client_id'), 'cid');
  assert.equal(form.get('code_verifier'), 'v1');
  assert.equal(t.access, 'A');
  assert.equal(t.refresh, 'R');
  assert.ok(t.expiresAt >= before + 3600_000 && t.expiresAt <= Date.now() + 3600_000);
});

test('refreshTokens keeps the old refresh token when none is returned', async () => {
  const calls = [];
  const t = await refreshTokens({ refreshToken: 'OLD', clientId: 'cid', fetchImpl: fakeFetch({ access_token: 'A2', expires_in: 3600 }, calls) });
  const form = new URLSearchParams(calls[0].init.body);
  assert.equal(form.get('grant_type'), 'refresh_token');
  assert.equal(form.get('refresh_token'), 'OLD');
  assert.equal(form.get('client_id'), 'cid');
  assert.equal(t.access, 'A2');
  assert.equal(t.refresh, 'OLD');
});

test('token endpoint errors are thrown', async () => {
  const fetchImpl = async () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) });
  await assert.rejects(refreshTokens({ refreshToken: 'X', clientId: 'cid', fetchImpl }), /invalid_grant/);
});
