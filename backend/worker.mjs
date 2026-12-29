// Test-only: do not deploy with production credentials or expose until reviewed.
const catalog = {
  'cartucho-game-boy': ['Cartucho Game Boy', 85000],
  'espejo-nube': ['Espejo Nube', 59000],
  'espejo-paint': ['Espejo Paint', 249000],
  'florero-lego': ['Florero Lego', 75000],
  'portarrollos': ['Portarrollos', 45000],
};
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const money = (cents) => (cents / 100).toFixed(2);

async function validSignature(request, secret, id) {
  const parts = Object.fromEntries((request.headers.get('x-signature') || '').split(',').map((x) => x.trim().split('=')));
  const requestId = request.headers.get('x-request-id');
  if (!secret || !id || !requestId || !/^\d+$/.test(parts.ts || '') || !/^[a-f0-9]{64}$/i.test(parts.v1 || '')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const signature = new Uint8Array(parts.v1.match(/../g).map((pair) => parseInt(pair, 16)));
  return crypto.subtle.verify('HMAC', key, signature, new TextEncoder().encode(`id:${id.toLowerCase()};request-id:${requestId};ts:${parts.ts};`));
}

async function mpFetch(env, path, options = {}) {
  return fetch(`https://api.mercadopago.com${path}`, { ...options, headers: { Authorization: `Bearer ${env.MP_TEST_ACCESS_TOKEN}`, 'Content-Type': 'application/json', ...options.headers } });
}

async function refreshOrder(env, local) {
  if (!local.mp_id) return local.status;
  const response = await mpFetch(env, `/v1/orders/${encodeURIComponent(local.mp_id)}`);
  if (!response.ok) throw new Error('order lookup failed');
  const order = await response.json();
  if (order.id !== local.mp_id || order.external_reference !== local.id || order.currency !== 'UYU' || Math.round(Number(order.total_amount) * 100) !== local.amount_cents) throw new Error('order mismatch');
  const approved = order.status === 'processed' && order.status_detail === 'accredited' && Math.round(Number(order.total_paid_amount) * 100) === local.amount_cents;
  const status = approved ? 'approved' : ['failed', 'canceled', 'expired'].includes(order.status) ? 'rejected' : 'pending';
  await env.DB.prepare('UPDATE orders SET status = ?, mp_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').bind(status, order.status, local.id).run();
  return status;
}

// The null origin is needed for the local file preview and is accepted only by
// this isolated test Worker. Never reuse this allowlist for real payments.
function allowedOrigin(origin, env) {
  return [env.STORE_ORIGIN, 'null', 'http://localhost:4173', 'http://127.0.0.1:4173'].includes(origin);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const cors = allowedOrigin(origin, env) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : { Vary: 'Origin' };
    if (request.method === 'OPTIONS') return new Response(null, { status: allowedOrigin(origin, env) ? 204 : 403, headers: cors });
    const response = await handleRequest(request, env);
    const headers = new Headers(response.headers);
    Object.entries(cors).forEach(([key, value]) => headers.set(key, value));
    return new Response(response.body, { status: response.status, headers });
  },
};

async function handleRequest(request, env) {
    const url = new URL(request.url);
    try {
      if (request.method === 'GET' && url.pathname === '/api/health') {
        return json({ ok: true, environment: 'test', checkout_enabled: env.CHECKOUT_ENABLED === 'true' });
      }
      if (request.method === 'GET' && url.pathname === '/api/catalog') {
        if (env.CATALOG_SYNC_ENABLED !== 'true') return json({ error: 'Catálogo en preparación.' }, 503);
        const result = await env.DB.prepare('SELECT payload FROM public_products ORDER BY updated_at DESC,id').all();
        return json({ products: result.results.map((row) => JSON.parse(row.payload)) });
      }
      const publicPhoto = url.pathname.match(/^\/api\/catalog\/photos\/([0-9a-f-]{36})$/i);
      if (request.method === 'GET' && publicPhoto) {
        if (env.CATALOG_SYNC_ENABLED !== 'true') return json({ error: 'Catálogo en preparación.' }, 503);
        const record = await env.DB.prepare('SELECT object_key,content_type FROM public_photos WHERE id=?').bind(publicPhoto[1]).first();
        if (!record || !env.PHOTOS) return json({ error: 'Foto no encontrada.' }, 404);
        const image = await env.PHOTOS.get(record.object_key, 'arrayBuffer');
        if (!image) return json({ error: 'Foto no encontrada.' }, 404);
        return new Response(image, { headers: { 'Content-Type': record.content_type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } });
      }
      if (request.method === 'POST' && url.pathname === '/api/checkout') {
        if (env.CHECKOUT_ENABLED !== 'true' || !env.MP_TEST_ACCESS_TOKEN) return json({ error: 'Checkout de prueba deshabilitado.' }, 503);
        if (!allowedOrigin(request.headers.get('Origin'), env)) return json({ error: 'Origen inválido.' }, 403);
        const body = await request.json();
        if (body.delivery !== 'retiro') return json({ error: 'La cadetería debe cotizarse antes de pagar.' }, 400);
        if (!Array.isArray(body.items) || !body.items.length || body.items.length > 30 || typeof body.email !== 'string' || body.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) return json({ error: 'Datos inválidos.' }, 400);
        const seen = new Set(); let total = 0;
        const items = [];
        for (const item of body.items) {
          const product = catalog[item.id];
          // El precio promocional de portafotos y las variantes aún no están confirmados.
          if (!product || item.variantId || seen.has(item.id) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) return json({ error: 'Producto, variante o cantidad no disponibles para pago automático.' }, 400);
          seen.add(item.id); total += product[1] * item.quantity;
          items.push({ title: product[0], quantity: item.quantity, unit_price: money(product[1]) });
        }
        const id = crypto.randomUUID();
        await env.DB.prepare('INSERT INTO orders (id, amount_cents, items_json, delivery) VALUES (?, ?, ?, ?)').bind(id, total, JSON.stringify(items), body.delivery).run();
        const returnUrl = `${env.STORE_ORIGIN}/?pedido=${id}`;
        const response = await mpFetch(env, '/v1/orders', { method: 'POST', headers: { 'X-Idempotency-Key': id }, body: JSON.stringify({ type: 'online', processing_mode: 'manual', capture_mode: 'automatic_async', total_amount: money(total), external_reference: id, payer: { email: body.email }, items, config: { online: { success_url: returnUrl, failure_url: returnUrl, pending_url: returnUrl, auto_return: 'all' }, payment_method: { max_installments: 12 } } }) });
        if (!response.ok) return json({ error: 'No se pudo crear el checkout de prueba.' }, 502);
        const order = await response.json();
        // Reject any response that is not explicitly a test order for Uruguay.
        if (!String(order.id).startsWith('ORDTST') || order.currency !== 'UYU' || order.country_code !== 'URY' || new URL(order.checkout_url).hostname !== 'www.mercadopago.com.uy') return json({ error: 'La orden no corresponde al entorno de prueba uruguayo.' }, 502);
        await env.DB.prepare('UPDATE orders SET mp_id = ?, mp_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').bind(order.id, order.status, id).run();
        return json({ checkout_url: order.checkout_url, max_installments: order.config?.payment_method?.max_installments ?? null });
      }
      if (request.method === 'GET' && url.pathname === '/api/order-status') {
        const id = url.searchParams.get('id');
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id || '')) return json({ error: 'Pedido inválido.' }, 400);
        const local = await env.DB.prepare('SELECT id, mp_id, amount_cents, status FROM orders WHERE id = ?').bind(id).first();
        if (!local) return json({ error: 'Pedido no encontrado.' }, 404);
        const status = await refreshOrder(env, local);
        return json({ status });
      }
      if (request.method === 'POST' && url.pathname === '/api/webhook') {
        const id = url.searchParams.get('data.id');
        if (!await validSignature(request, env.MP_WEBHOOK_SECRET, id)) return json({ error: 'Firma inválida.' }, 401);
        if (!/^ORDTST[A-Z0-9]+$/i.test(id)) return json({ error: 'Orden fuera de prueba.' }, 400);
        const local = await env.DB.prepare('SELECT id, mp_id, amount_cents, status FROM orders WHERE mp_id = ?').bind(id).first();
        if (!local) return json({ error: 'Orden desconocida.' }, 404);
        await refreshOrder(env, local);
        await env.DB.prepare('INSERT INTO webhook_receipts (order_id) VALUES (?)').bind(local.id).run();
        return json({ ok: true });
      }
      return json({ error: 'No encontrado.' }, 404);
    } catch { return json({ error: 'No se pudo procesar la solicitud.' }, 500); }
}
