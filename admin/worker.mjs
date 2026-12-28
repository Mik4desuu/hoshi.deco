// This Worker must be protected by a Cloudflare Access application.
// It intentionally fails closed when invoked without authenticated Access context.
const send = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const validProduct = (input) => input && typeof input.name === 'string' && input.name.trim() && input.name.length <= 120 && Number.isSafeInteger(input.price_cents) && input.price_cents >= 0 && input.price_cents <= 100000000 && typeof input.category === 'string' && input.category.length <= 100 && typeof input.description === 'string' && input.description.length <= 5000 && (input.stock === null || (Number.isSafeInteger(input.stock) && input.stock >= 0)) && typeof input.made_to_order === 'boolean';
async function readProduct(request) {
  if (Number(request.headers.get('content-length') || 0) > 32768) return null;
  try { const raw = await request.text(); return raw.length <= 32768 ? JSON.parse(raw) : null; } catch { return null; }
}

export default {
  async fetch(request, env, ctx) {
    if (!ctx?.access || !env.ADMIN_EMAIL || !env.ADMIN_ORIGIN) return send({ error: 'Acceso no configurado.' }, 403);
    let identity;
    try { identity = await ctx.access.getIdentity(); } catch { return send({ error: 'Acceso denegado.' }, 403); }
    if (!identity?.email || identity.email.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) return send({ error: 'Acceso denegado.' }, 403);
    const url = new URL(request.url);
    if (url.origin !== env.ADMIN_ORIGIN) return send({ error: 'Origen no autorizado.' }, 403);
    if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('Origin') !== env.ADMIN_ORIGIN) return send({ error: 'Origen no autorizado.' }, 403);
    if (url.pathname === '/api/products' && request.method === 'GET') {
      const result = await env.DB.prepare('SELECT id,name,price_cents,category,description,state,stock,made_to_order,created_at,updated_at FROM products ORDER BY updated_at DESC').all();
      return send({ products: result.results });
    }
    if (url.pathname === '/api/products' && request.method === 'POST') {
      const input = await readProduct(request);
      if (!validProduct(input)) return send({ error: 'Revisá los datos del producto.' }, 400);
      const { name, price_cents: price, category, description, stock, made_to_order: made } = input;
      const id = crypto.randomUUID();
      await env.DB.prepare('INSERT INTO products (id,name,price_cents,category,description,stock,made_to_order) VALUES (?,?,?,?,?,?,?)').bind(id, name.trim(), price, category, description, stock, made ? 1 : 0).run();
      return send({ id, state: 'draft' }, 201);
    }
    const productRoute = url.pathname.match(/^\/api\/products\/([0-9a-f-]{36})(?:\/(duplicate|archive))?$/i);
    if (productRoute && request.method === 'PUT' && !productRoute[2]) {
      const input = await readProduct(request);
      if (!validProduct(input)) return send({ error: 'Revisá los datos del producto.' }, 400);
      const result = await env.DB.prepare("UPDATE products SET name=?, price_cents=?, category=?, description=?, stock=?, made_to_order=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='draft'").bind(input.name.trim(), input.price_cents, input.category, input.description, input.stock, input.made_to_order ? 1 : 0, productRoute[1]).run();
      return result.meta.changes ? send({ ok: true }) : send({ error: 'No se encontró un borrador editable.' }, 404);
    }
    if (productRoute && request.method === 'POST' && productRoute[2] === 'archive') {
      const result = await env.DB.prepare("UPDATE products SET state='archived', updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='draft'").bind(productRoute[1]).run();
      return result.meta.changes ? send({ ok: true }) : send({ error: 'No se encontró un borrador.' }, 404);
    }
    if (productRoute && request.method === 'POST' && productRoute[2] === 'duplicate') {
      const id = crypto.randomUUID();
      const result = await env.DB.prepare("INSERT INTO products (id,name,price_cents,category,description,stock,made_to_order,private_costs_json) SELECT ?, name || ' (copia)',price_cents,category,description,stock,made_to_order,private_costs_json FROM products WHERE id=?").bind(id, productRoute[1]).run();
      return result.meta.changes ? send({ id, state: 'draft' }, 201) : send({ error: 'Producto no encontrado.' }, 404);
    }
    if (url.pathname.startsWith('/api/')) return send({ error: 'No disponible.' }, 404);
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    return new Response(response.body, { status: response.status, headers });
  },
};
