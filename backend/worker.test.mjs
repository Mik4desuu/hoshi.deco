import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

test('health reports the disabled test checkout', async () => {
  const response = await worker.fetch(new Request('https://test.invalid/api/health'), { CHECKOUT_ENABLED: 'false' });
  assert.deepEqual(await response.json(), { ok: true, environment: 'test', checkout_enabled: false });
});

test('local previews can preflight the test API, unknown origins cannot', async () => {
  const env = { STORE_ORIGIN: 'https://test.invalid' };
  for (const origin of ['null', 'http://localhost:4173', 'https://test.invalid']) {
    const response = await worker.fetch(new Request('https://test.invalid/api/checkout', { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } }), env);
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
  }
  const denied = await worker.fetch(new Request('https://test.invalid/api/checkout', { method: 'OPTIONS', headers: { Origin: 'https://example.org' } }), env);
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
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

test('test order requests up to 12 installments without seller financing', async () => {
  const originalFetch = globalThis.fetch;
  const env = { CHECKOUT_ENABLED: 'true', MP_TEST_ACCESS_TOKEN: 'dummy', STORE_ORIGIN: 'https://test.invalid', DB: { prepare: () => ({ bind: () => ({ run: async () => ({}) }) }) } };
  let payload;
  try {
    globalThis.fetch = async (_url, options) => {
      payload = JSON.parse(options.body);
      return Response.json({ id: 'ORDTST123', currency: 'UYU', country_code: 'URY', status: 'created', checkout_url: 'https://www.mercadopago.com.uy/checkout/test', config: { payment_method: { max_installments: 12 } } });
    };
    const request = new Request('https://test.invalid/api/checkout', { method: 'POST', headers: { Origin: env.STORE_ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'test@example.com', delivery: 'retiro', items: [{ id: 'espejo-nube', quantity: 1 }] }) });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 200);
    assert.deepEqual(payload.config.payment_method, { max_installments: 12 });
    assert.equal((await response.json()).max_installments, 12);
  } finally { globalThis.fetch = originalFetch; }
});

test('signed webhook verifies the remote order before recording receipt', async () => {
  const originalFetch = globalThis.fetch;
  const id = '12345678-1234-4123-8123-123456789abc';
  const mpId = 'ORDTST123';
  const local = { id, mp_id: mpId, amount_cents: 85000, status: 'pending' };
  const statements = [];
  const env = { MP_TEST_ACCESS_TOKEN: 'dummy', MP_WEBHOOK_SECRET: 'test-secret', DB: { prepare: (sql) => ({ bind: () => ({ first: async () => local, run: async () => { statements.push(sql); } }) }) } };
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.MP_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('id:ordtst123;request-id:request-1;ts:12345;'));
  const signature = [...new Uint8Array(mac)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  try {
    globalThis.fetch = async () => Response.json({ id: mpId, external_reference: id, currency: 'UYU', total_amount: '850.00', total_paid_amount: '0.00', status: 'created' });
    const response = await worker.fetch(new Request(`https://test.invalid/api/webhook?data.id=${mpId}`, { method: 'POST', headers: { 'x-request-id': 'request-1', 'x-signature': `ts=12345,v1=${signature}` } }), env);
    assert.equal(response.status, 200);
    assert.ok(statements.some((sql) => sql.startsWith('INSERT INTO webhook_receipts')));
  } finally { globalThis.fetch = originalFetch; }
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

test('public photos are served only when listed in the public photo projection', async () => {
  const id = '12345678-1234-4123-8123-123456789abc';
  let allowed = false; let reads = 0;
  const env = { CATALOG_SYNC_ENABLED: 'true', DB: { prepare: () => ({ bind: () => ({ first: async () => allowed ? { object_key:'hidden/key', content_type:'image/jpeg' } : null }) }) }, PHOTOS: { get: async () => { reads++; return new Uint8Array([1,2,3]).buffer; } } };
  const request = () => new Request(`https://test.invalid/api/catalog/photos/${id}`);
  assert.equal((await worker.fetch(request(), env)).status, 404); assert.equal(reads,0);
  allowed = true;
  const response = await worker.fetch(request(), env);
  assert.equal(response.status,200); assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),new Uint8Array([1,2,3]));
});

test('catalog returns only public projections and never returns photo storage keys', async () => {
  const payload = { id:'p', name:'Pieza', photos:[{id:'f'}], variants:[] };
  const env = { CATALOG_SYNC_ENABLED: 'true', DB: { prepare: () => ({ all: async () => ({ results: [{ payload: JSON.stringify(payload) }] }) }) } };
  const response = await worker.fetch(new Request('https://test.invalid/api/catalog'), env);
  assert.deepEqual(await response.json(), { products: [payload] });
});
