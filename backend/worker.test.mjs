import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

test('health reports the disabled test checkout', async () => {
  const response = await worker.fetch(new Request('https://test.invalid/api/health'), { CHECKOUT_ENABLED: 'false' });
  assert.deepEqual(await response.json(), { ok: true, environment: 'test', checkout_enabled: false });
});

test('checkout remains disabled and unsigned webhooks are rejected', async () => {
  const env = { CHECKOUT_ENABLED: 'false' };
  assert.equal((await worker.fetch(new Request('https://test.invalid/api/checkout', { method: 'POST' }), env)).status, 503);
  assert.equal((await worker.fetch(new Request('https://test.invalid/api/webhook?data.id=ORDTST123', { method: 'POST' }), env)).status, 401);
});

test('shipping with an unknown price cannot reach Mercado Pago', async () => {
  const env = { CHECKOUT_ENABLED: 'true', MP_TEST_ACCESS_TOKEN: 'dummy', STORE_ORIGIN: 'https://test.invalid' };
  const request = new Request('https://test.invalid/api/checkout', { method: 'POST', headers: { Origin: env.STORE_ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ delivery: 'cadeteria', items: [] }) });
  assert.equal((await worker.fetch(request, env)).status, 400);
});

test('status is derived from verified order data, not redirect parameters', async () => {
  const originalFetch = globalThis.fetch;
  const id = '12345678-1234-4123-8123-123456789abc';
  const local = { id, mp_id: 'ORDTST123', amount_cents: 85000, status: 'pending' };
  const env = { MP_TEST_ACCESS_TOKEN: 'dummy', DB: { prepare: () => ({ bind: () => ({ first: async () => local, run: async () => ({}) }) }) } };
  try {
    for (const [mpStatus, detail, paid, expected] of [['processed', 'accredited', '850.00', 'approved'], ['failed', 'failed', '0.00', 'rejected'], ['created', 'created', '0.00', 'pending']]) {
      globalThis.fetch = async () => Response.json({ id: local.mp_id, external_reference: id, currency: 'UYU', total_amount: '850.00', total_paid_amount: paid, status: mpStatus, status_detail: detail });
      const response = await worker.fetch(new Request(`https://test.invalid/api/order-status?id=${id}&status=approved`), env);
      assert.equal((await response.json()).status, expected);
    }
  } finally { globalThis.fetch = originalFetch; }
});
