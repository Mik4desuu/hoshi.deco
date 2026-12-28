import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

test('private routes fail closed without Access', async () => {
  const env = { ADMIN_EMAIL: 'owner@example.com', ADMIN_ORIGIN: 'https://admin.example.com' };
  for (const path of ['/', '/api/products']) {
    const response = await worker.fetch(new Request(`https://admin.example.com${path}`), env, {});
    assert.equal(response.status, 403);
  }
});
test('Access identity and request origin are required', async () => {
  const env = { ADMIN_EMAIL: 'owner@example.com', ADMIN_ORIGIN: 'https://admin.example.com' };
  const unknown = { access: { getIdentity: async () => ({ email: 'other@example.com' }) } };
  assert.equal((await worker.fetch(new Request('https://admin.example.com/api/products'), env, unknown)).status, 403);
  const owner = { access: { getIdentity: async () => ({ email: 'owner@example.com' }) } };
  const forged = new Request('https://admin.example.com/api/products', { method: 'POST', headers: { Origin: 'https://other.example.com' } });
  assert.equal((await worker.fetch(forged, env, owner)).status, 403);
});
test('creating a product always creates a draft and ignores supplied state', async () => {
  let statement = '';
  const env = { ADMIN_EMAIL: 'owner@example.com', ADMIN_ORIGIN: 'https://admin.example.com', DB: { prepare: (sql) => { statement = sql; return { bind: () => ({ run: async () => ({}) }) }; } } };
  const ctx = { access: { getIdentity: async () => ({ email: 'owner@example.com' }) } };
  const body = { name: 'Pieza', price_cents: 85000, category: 'deco', description: '', stock: null, made_to_order: true, state: 'published' };
  const request = new Request('https://admin.example.com/api/products', { method: 'POST', headers: { Origin: env.ADMIN_ORIGIN }, body: JSON.stringify(body) });
  const response = await worker.fetch(request, env, ctx);
  assert.equal(response.status, 201);
  assert.equal((await response.json()).state, 'draft');
  assert.ok(!statement.includes('published'));
});
