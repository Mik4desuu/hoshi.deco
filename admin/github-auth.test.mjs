import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { githubAuth } from './github-auth.mjs';

test('GitHub login requires a one-use state, PKCE, authorized ID and verified email', async () => {
  const db = new DatabaseSync(':memory:'); db.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  const binding = { prepare(sql) { const statement = db.prepare(sql); return { bind(...args) { return { run: async () => statement.run(...args), first: async () => statement.get(...args) }; } }; } };
  const env = { DB: binding, ADMIN_ORIGIN: 'https://admin.example.com', ADMIN_EMAIL: 'owner@example.com', GITHUB_USER_ID: '123', GITHUB_CLIENT_ID: 'client', GITHUB_CLIENT_SECRET: 'secret' };
  const originalFetch = globalThis.fetch;
  let githubId = 123;
  let emailVerified = true;
  const call = (path, options = {}) => githubAuth(new Request(`https://admin.example.com${path}`, options), env);
  try {
    globalThis.fetch = async (url, options) => {
      if (url.includes('/login/oauth/access_token')) { assert.ok(JSON.parse(options.body).code_verifier); return Response.json({ access_token: 'test-token' }); }
      if (url.endsWith('/user')) return Response.json({ id: githubId });
      if (url.includes('/user/emails')) return Response.json([{ email: 'owner@example.com', verified: emailVerified }]);
      throw new Error('Unexpected request');
    };
    const login = (await call('/auth/login')).response;
    assert.equal(login.status, 303);
    const url = new URL(login.headers.get('Location')); const state = url.searchParams.get('state');
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    const stateCookie = login.headers.get('Set-Cookie').split(';')[0];
    assert.equal((await call(`/auth/callback?state=${state}&code=one`)).response.status, 403);
    const callback = (await call(`/auth/callback?state=${state}&code=one`, { headers: { Cookie: stateCookie } })).response;
    assert.equal(callback.status, 303);
    const sessionCookie = callback.headers.getSetCookie().find((value) => value.startsWith('__Host-hoshi_session=')).split(';')[0];
    assert.equal((await call('/api/products', { headers: { Cookie: sessionCookie } })).authenticated, true);
    assert.equal((await call(`/auth/callback?state=${state}&code=one`, { headers: { Cookie: stateCookie } })).response.status, 403);
    assert.equal((await call('/auth/logout', { method: 'POST', headers: { Cookie: sessionCookie, Origin: 'https://other.example.com' } })).response.status, 403);
    assert.equal((await call('/auth/logout', { method: 'POST', headers: { Cookie: sessionCookie, Origin: env.ADMIN_ORIGIN } })).response.status, 303);
    assert.equal((await call('/api/products', { headers: { Cookie: sessionCookie } })).authenticated, false);
    for (const scenario of ['wrong-id', 'unverified-email']) {
      githubId = scenario === 'wrong-id' ? 456 : 123;
      emailVerified = scenario !== 'unverified-email';
      const attempt = (await call('/auth/login')).response;
      const attemptState = new URL(attempt.headers.get('Location')).searchParams.get('state');
      const attemptCookie = attempt.headers.get('Set-Cookie').split(';')[0];
      assert.equal((await call(`/auth/callback?state=${attemptState}&code=one`, { headers: { Cookie: attemptCookie } })).response.status, 403, scenario);
    }
  } finally { globalThis.fetch = originalFetch; db.close(); }
});

test('GitHub login fails closed without configuration', async () => {
  const result = await githubAuth(new Request('https://admin.example.com/auth/login'), { ADMIN_ORIGIN: 'https://admin.example.com' });
  assert.equal(result.response.status, 503);
});
