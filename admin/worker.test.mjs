import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import { authEnv, tokenFor, jwksFetch } from './test-auth.mjs';

test('private routes reject missing, forged, expired and wrong-audience Access tokens', async () => {
  const originalFetch = globalThis.fetch; globalThis.fetch = jwksFetch;
  try {
    const valid = await tokenFor();
    const invalid = [null, `${valid.slice(0, -8)}aaaaaaaa`, await tokenFor({ exp: 1 }), await tokenFor({ aud: ['other'] }), await tokenFor({ email: 'other@example.com' })];
    for (const token of invalid) {
      const request = new Request('https://admin.example.com/api/products', { headers: token ? { 'Cf-Access-Jwt-Assertion': token } : {} });
      assert.equal((await worker.fetch(request, authEnv)).status, 403);
    }
  } finally { globalThis.fetch = originalFetch; }
});
test('Access identity and request origin are required', async () => {
  const originalFetch = globalThis.fetch; globalThis.fetch = jwksFetch;
  try {
    const forged = new Request('https://admin.example.com/api/products', { method: 'POST', headers: { Origin: 'https://other.example.com', 'Cf-Access-Jwt-Assertion': await tokenFor() } });
    assert.equal((await worker.fetch(forged, authEnv)).status, 403);
  } finally { globalThis.fetch = originalFetch; }
});
test('creating a product always creates a draft and ignores supplied state', async () => {
  const originalFetch = globalThis.fetch; globalThis.fetch = jwksFetch;
  try {
    let statement = '';
    const env = { ...authEnv, DB: { prepare: (sql) => { statement = sql; return { bind: () => ({ run: async () => ({}) }) }; } } };
    const body = { name: 'Pieza', price_cents: 85000, category: 'deco', description: '', stock: null, made_to_order: true, state: 'published' };
    const request = new Request('https://admin.example.com/api/products', { method: 'POST', headers: { Origin: env.ADMIN_ORIGIN, 'Cf-Access-Jwt-Assertion': await tokenFor() }, body: JSON.stringify(body) });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 201); assert.equal((await response.json()).state, 'draft'); assert.ok(!statement.includes('published'));
  } finally { globalThis.fetch = originalFetch; }
});
