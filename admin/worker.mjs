// Static Assets do not forward ctx.access; validate Access's signed JWT instead.
import { githubAuth } from './github-auth.mjs';
import { dashboard } from './dashboard.mjs';
import { productProjection, writePublicSnapshot, removePublicSnapshot } from './publication.mjs';
const send = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const decode = (value) => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (character) => character.charCodeAt(0));
async function verifyAccess(request, env) {
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(env.ACCESS_TEAM_URL || '') || !env.ACCESS_AUD || !env.ADMIN_EMAIL) return false;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || token.length > 8192) return false;
  try {
    const parts = token.split('.'); if (parts.length !== 3) return false;
    const header = JSON.parse(new TextDecoder().decode(decode(parts[0])));
    const claims = JSON.parse(new TextDecoder().decode(decode(parts[1])));
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return false;
    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== env.ACCESS_TEAM_URL || !Array.isArray(claims.aud) || !claims.aud.includes(env.ACCESS_AUD) || !Number.isFinite(claims.exp) || claims.exp <= now || (claims.nbf != null && (!Number.isFinite(claims.nbf) || claims.nbf > now)) || typeof claims.email !== 'string' || claims.email.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) return false;
    const response = await fetch(`${env.ACCESS_TEAM_URL}/cdn-cgi/access/certs`);
    if (!response.ok) return false;
    const jwks = await response.json();
    const jwk = jwks.keys?.find((item) => item.kid === header.kid && item.kty === 'RSA' && (!item.alg || item.alg === 'RS256'));
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  } catch { return false; }
}
const validProduct = (input) => input && typeof input.name === 'string' && input.name.trim() && input.name.length <= 120 && Number.isSafeInteger(input.price_cents) && input.price_cents >= 0 && input.price_cents <= 100000000 && Number.isSafeInteger(input.discount_cents ?? 0) && (input.discount_cents ?? 0) >= 0 && (input.discount_cents ?? 0) <= input.price_cents && ['category', 'description', 'dimensions', 'materials', 'care'].every((key) => typeof (input[key] ?? '') === 'string' && (input[key] ?? '').length <= 5000) && (input.stock === null || (Number.isSafeInteger(input.stock) && input.stock >= 0)) && typeof input.made_to_order === 'boolean';
async function readProduct(request) {
  if (Number(request.headers.get('content-length') || 0) > 32768) return null;
  try { const raw = await request.text(); return raw.length <= 32768 ? JSON.parse(raw) : null; } catch { return null; }
}
async function readImage(request) {
  if (Number(request.headers.get('content-length') || 0) > 4000000 || !request.body) return null;
  const reader = request.body.getReader(); const chunks = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 4000000) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  const jpeg = size >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = size >= 8 && [137,80,78,71,13,10,26,10].every((value, index) => bytes[index] === value);
  const webp = size >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  return jpeg ? { bytes, type: 'image/jpeg' } : png ? { bytes, type: 'image/png' } : webp ? { bytes, type: 'image/webp' } : null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== env.ADMIN_ORIGIN) return send({ error: 'Origen no autorizado.' }, 403);
    if (env.AUTH_PROVIDER === 'github') {
      let auth;
      try { auth = await githubAuth(request, env); } catch { return send({ error: 'No se pudo verificar el acceso.' }, 503); }
      if (auth.response) return auth.response;
      if (!auth.authenticated) {
        if (request.method === 'GET' && url.pathname === '/') return new Response('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hoshi · Acceso</title><body><main><h1>Hoshi Deco</h1><p>Administración privada</p><a href="/auth/login">Ingresar con GitHub</a></main></body></html>', { status: 401, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff' } });
        return send({ error: 'Iniciá sesión para continuar.' }, 401);
      }
    } else if (!await verifyAccess(request, env)) return send({ error: 'Acceso denegado.' }, 403);
    if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('Origin') !== env.ADMIN_ORIGIN) return send({ error: 'Origen no autorizado.' }, 403);
    if (url.pathname === '/api/dashboard' && request.method === 'GET') {
      const result = await dashboard(env, url.searchParams);
      return result.error ? send({ error: result.error }, result.status) : send(result);
    }
    if (url.pathname === '/api/export' && request.method === 'GET') {
      if (!env.ORDERS_DB) return send({ error: 'La base de pedidos no está vinculada; no se puede exportar una copia completa.' }, 503);
      const tables = ['products', 'product_photos', 'product_variants', 'order_progress'];
      const rows = await Promise.all(tables.map((table) => env.DB.prepare(`SELECT * FROM ${table}`).all()));
      const orders = await env.ORDERS_DB.prepare('SELECT * FROM orders').all();
      const backup = { format: 'hoshi-admin-export-v1', exported_at: new Date().toISOString(), photos_included: false, ...Object.fromEntries(tables.map((table, index) => [table, rows[index].results])), orders: orders.results };
      return new Response(JSON.stringify(backup), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="hoshi-admin-datos.json"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (url.pathname === '/api/products' && request.method === 'GET') {
      const result = await env.DB.prepare('SELECT id,name,price_cents,discount_cents,category,description,dimensions,materials,care,state,stock,made_to_order,created_at,updated_at FROM products ORDER BY updated_at DESC').all();
      return send({ products: result.results });
    }
    if (url.pathname === '/api/products' && request.method === 'POST') {
      const input = await readProduct(request);
      if (!validProduct(input)) return send({ error: 'Revisá los datos del producto.' }, 400);
      const { name, price_cents: price, category, description, stock, made_to_order: made } = input;
      const id = crypto.randomUUID();
      await env.DB.prepare('INSERT INTO products (id,name,price_cents,discount_cents,category,description,dimensions,materials,care,stock,made_to_order) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(id, name.trim(), price, input.discount_cents ?? 0, category, description, input.dimensions ?? '', input.materials ?? '', input.care ?? '', stock, made ? 1 : 0).run();
      return send({ id, state: 'draft' }, 201);
    }
    if (url.pathname === '/api/import-calculation' && request.method === 'POST') {
      const input = await readProduct(request);
      if (!input || typeof input.name !== 'string' || !input.name.trim() || input.name.length > 120 || !Number.isFinite(input.salePrice) || input.salePrice < 0 || input.salePrice > 1000000 || !input.costs || !['total','profit','margin'].every((key) => Number.isFinite(input.costs[key])) || input.costs.total < 0) return send({ error: 'El cálculo no tiene datos válidos.' }, 400);
      const id = crypto.randomUUID();
      const costs = Object.fromEntries(['total','profit','margin','filament','electricity','wear','components','reserve'].filter((key) => Number.isFinite(input.costs[key])).map((key) => [key, input.costs[key]]));
      await env.DB.prepare('INSERT INTO products (id,name,price_cents,private_costs_json) VALUES (?,?,?,?)').bind(id, input.name.trim(), Math.round(input.salePrice * 100), JSON.stringify(costs)).run();
      return send({ id, state: 'draft' }, 201);
    }
    if (url.pathname === '/api/orders' && request.method === 'GET') {
      if (!env.ORDERS_DB) return send({ error: 'La base de pedidos de prueba no está vinculada.' }, 503);
      const orders = await env.ORDERS_DB.prepare('SELECT id,mp_id,amount_cents,items_json,delivery,status,created_at FROM orders ORDER BY created_at DESC LIMIT 100').all();
      const progress = await env.DB.prepare('SELECT order_id,production_status,delivery_status FROM order_progress').all();
      const byId = new Map(progress.results.map((row) => [row.order_id, row]));
      return send({ orders: orders.results.map((row) => ({ ...row, production_status: byId.get(row.id)?.production_status ?? 'not_started', delivery_status: byId.get(row.id)?.delivery_status ?? 'pending' })) });
    }
    const orderRoute = url.pathname.match(/^\/api\/orders\/([0-9a-f-]{36})\/progress$/i);
    if (orderRoute && request.method === 'PUT') {
      if (!env.ORDERS_DB) return send({ error: 'La base de pedidos no está vinculada.' }, 503);
      const input = await readProduct(request);
      if (!input || !['not_started','in_progress','ready'].includes(input.production_status) || !['pending','ready','delivered'].includes(input.delivery_status)) return send({ error: 'Estados inválidos.' }, 400);
      const order = await env.ORDERS_DB.prepare('SELECT id FROM orders WHERE id=?').bind(orderRoute[1]).first();
      if (!order) return send({ error: 'Pedido no encontrado.' }, 404);
      await env.DB.prepare('INSERT INTO order_progress (order_id,production_status,delivery_status) VALUES (?,?,?) ON CONFLICT(order_id) DO UPDATE SET production_status=excluded.production_status, delivery_status=excluded.delivery_status, updated_at=CURRENT_TIMESTAMP').bind(order.id, input.production_status, input.delivery_status).run();
      return send({ ok: true });
    }
    const productRoute = url.pathname.match(/^\/api\/products\/([0-9a-f-]{36})(?:\/(duplicate|archive|restore|publish|unpublish))?$/i);
    if (productRoute && request.method === 'POST' && productRoute[2] === 'publish') {
      if (env.CATALOG_SYNC_ENABLED !== 'true') return send({ error: 'La publicación todavía no está habilitada.' }, 503);
      if (!env.ORDERS_DB) return send({ error: 'Catálogo de prueba no disponible.' }, 503);
      let projection;
      try { projection = await productProjection(env.DB, productRoute[1]); }
      catch { return send({ error: 'El producto necesita portada y fotos válidas para sus variantes.' }, 400); }
      if (!projection) return send({ error: 'Producto no disponible para publicar.' }, 404);
      await writePublicSnapshot(env.ORDERS_DB, projection);
      await env.DB.prepare("UPDATE products SET state='published', updated_at=CURRENT_TIMESTAMP WHERE id=? AND state IN ('draft','published')").bind(productRoute[1]).run();
      return send({ ok: true });
    }
    if (productRoute && request.method === 'POST' && productRoute[2] === 'unpublish') {
      if (env.CATALOG_SYNC_ENABLED !== 'true') return send({ error: 'La publicación todavía no está habilitada.' }, 503);
      if (!env.ORDERS_DB) return send({ error: 'Catálogo de prueba no disponible.' }, 503);
      await removePublicSnapshot(env.ORDERS_DB, productRoute[1]);
      await env.DB.prepare("UPDATE products SET state='draft', updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='published'").bind(productRoute[1]).run();
      return send({ ok: true });
    }
    if (productRoute && request.method === 'PUT' && !productRoute[2]) {
      const input = await readProduct(request);
      if (!validProduct(input)) return send({ error: 'Revisá los datos del producto.' }, 400);
      const current = await env.DB.prepare("SELECT state FROM products WHERE id=? AND state IN ('draft','published')").bind(productRoute[1]).first();
      if (!current) return send({ error: 'No se encontró un producto editable.' }, 404);
      if (current.state === 'published') {
        if (env.CATALOG_SYNC_ENABLED !== 'true' || !env.ORDERS_DB) return send({ error: 'Catálogo de prueba no disponible.' }, 503);
        // Fail closed: remove the old price before changing the private source.
        await removePublicSnapshot(env.ORDERS_DB, productRoute[1]);
      }
      const result = await env.DB.prepare("UPDATE products SET name=?, price_cents=?, discount_cents=?, category=?, description=?, dimensions=?, materials=?, care=?, stock=?, made_to_order=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND state IN ('draft','published')").bind(input.name.trim(), input.price_cents, input.discount_cents ?? 0, input.category, input.description, input.dimensions ?? '', input.materials ?? '', input.care ?? '', input.stock, input.made_to_order ? 1 : 0, productRoute[1]).run();
      if (!result.meta.changes) return send({ error: 'No se encontró un producto editable.' }, 404);
      if (current.state === 'published') {
        try { await writePublicSnapshot(env.ORDERS_DB, await productProjection(env.DB, productRoute[1])); }
        catch { return send({ error: 'Cambios guardados; el producto quedó oculto hasta volver a publicar.' }, 503); }
      }
      return send({ ok: true });
    }
    if (productRoute && request.method === 'POST' && productRoute[2] === 'archive') {
      const result = await env.DB.prepare("UPDATE products SET state='archived', updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='draft'").bind(productRoute[1]).run();
      return result.meta.changes ? send({ ok: true }) : send({ error: 'No se encontró un borrador.' }, 404);
    }
    if (productRoute && request.method === 'POST' && productRoute[2] === 'restore') {
      const result = await env.DB.prepare("UPDATE products SET state='draft', updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='archived'").bind(productRoute[1]).run();
      return result.meta.changes ? send({ ok: true }) : send({ error: 'No se encontró un producto archivado.' }, 404);
    }
    if (productRoute && request.method === 'POST' && productRoute[2] === 'duplicate') {
      const id = crypto.randomUUID();
      const result = await env.DB.prepare("INSERT INTO products (id,name,price_cents,discount_cents,category,description,dimensions,materials,care,stock,made_to_order,private_costs_json) SELECT ?, name || ' (copia)',price_cents,discount_cents,category,description,dimensions,materials,care,stock,made_to_order,private_costs_json FROM products WHERE id=?").bind(id, productRoute[1]).run();
      return result.meta.changes ? send({ id, state: 'draft' }, 201) : send({ error: 'Producto no encontrado.' }, 404);
    }
    const photosRoute = url.pathname.match(/^\/api\/products\/([0-9a-f-]{36})\/photos$/i);
    if (photosRoute && request.method === 'GET') {
      const result = await env.DB.prepare('SELECT id,position,is_cover FROM product_photos WHERE product_id=? ORDER BY position, id').bind(photosRoute[1]).all();
      return send({ photos: result.results });
    }
    if (photosRoute && request.method === 'POST') {
      if (!env.PHOTOS) return send({ error: 'El almacenamiento de imágenes aún no está configurado.' }, 503);
      const product = await env.DB.prepare("SELECT id FROM products WHERE id=? AND state='draft'").bind(photosRoute[1]).first();
      if (!product) return send({ error: 'Borrador no encontrado.' }, 404);
      const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM product_photos WHERE product_id=?').bind(product.id).first();
      if (count.n >= 12) return send({ error: 'Máximo 12 fotos por producto.' }, 400);
      const image = await readImage(request);
      if (!image) return send({ error: 'Usá una imagen JPG, PNG o WebP de hasta 4 MB.' }, 400);
      const id = crypto.randomUUID(); const key = `drafts/${product.id}/${id}`;
      await env.PHOTOS.put(key, image.bytes.buffer);
      try { await env.DB.prepare('INSERT INTO product_photos (id,product_id,object_key,content_type,position,is_cover) VALUES (?,?,?,?,?,?)').bind(id, product.id, key, image.type, count.n, count.n === 0 ? 1 : 0).run(); }
      catch (error) { await env.PHOTOS.delete(key); throw error; }
      return send({ id }, 201);
    }
    const photoRoute = url.pathname.match(/^\/api\/photos\/([0-9a-f-]{36})(?:\/(cover|up|down))?$/i);
    if (photoRoute) {
      const photo = await env.DB.prepare('SELECT f.id,f.product_id,f.object_key,f.content_type,f.position,p.state FROM product_photos f JOIN products p ON p.id=f.product_id WHERE f.id=?').bind(photoRoute[1]).first();
      if (!photo) return send({ error: 'Foto no encontrada.' }, 404);
      if (request.method === 'GET' && !photoRoute[2]) {
        if (!env.PHOTOS) return send({ error: 'Almacenamiento no configurado.' }, 503);
        const object = await env.PHOTOS.get(photo.object_key, 'arrayBuffer');
        if (!object) return send({ error: 'Foto no encontrada.' }, 404);
        return new Response(object, { headers: { 'Content-Type': photo.content_type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } });
      }
      if (request.method === 'DELETE' && !photoRoute[2]) {
        if (photo.state !== 'draft') return send({ error: 'Solo se pueden modificar fotos de borradores.' }, 409);
        if (!env.PHOTOS) return send({ error: 'Almacenamiento no configurado.' }, 503);
        const used = await env.DB.prepare('SELECT id FROM product_variants WHERE photo_id=? LIMIT 1').bind(photo.id).first();
        if (used) return send({ error: 'Primero cambiá la foto de las variantes que la usan.' }, 409);
        await env.DB.batch([
          env.DB.prepare('DELETE FROM product_photos WHERE id=?').bind(photo.id),
          env.DB.prepare('UPDATE product_photos SET is_cover=1 WHERE id=(SELECT id FROM product_photos WHERE product_id=? ORDER BY position,id LIMIT 1) AND NOT EXISTS (SELECT 1 FROM product_photos WHERE product_id=? AND is_cover=1)').bind(photo.product_id, photo.product_id),
        ]);
        try { await env.PHOTOS.delete(photo.object_key); } catch { return send({ ok: true, cleanup_pending: true }); }
        return send({ ok: true });
      }
      if (request.method === 'POST' && photo.state !== 'draft') return send({ error: 'Solo se pueden modificar fotos de borradores.' }, 409);
      if (request.method === 'POST' && photoRoute[2] === 'cover') {
        await env.DB.batch([env.DB.prepare('UPDATE product_photos SET is_cover=0 WHERE product_id=?').bind(photo.product_id), env.DB.prepare('UPDATE product_photos SET is_cover=1 WHERE id=? AND product_id=?').bind(photo.id, photo.product_id)]);
        return send({ ok: true });
      }
      if (request.method === 'POST' && ['up','down'].includes(photoRoute[2])) {
        const direction = photoRoute[2] === 'up';
        const neighbor = await env.DB.prepare(`SELECT id,position FROM product_photos WHERE product_id=? AND position ${direction ? '<' : '>'} ? ORDER BY position ${direction ? 'DESC' : 'ASC'} LIMIT 1`).bind(photo.product_id, photo.position).first();
        if (neighbor) await env.DB.batch([env.DB.prepare('UPDATE product_photos SET position=? WHERE id=?').bind(neighbor.position, photo.id), env.DB.prepare('UPDATE product_photos SET position=? WHERE id=?').bind(photo.position, neighbor.id)]);
        return send({ ok: true });
      }
    }
    const variantsRoute = url.pathname.match(/^\/api\/products\/([0-9a-f-]{36})\/variants$/i);
    if (variantsRoute && request.method === 'GET') {
      const result = await env.DB.prepare('SELECT id,name,color,photo_id,stock,active FROM product_variants WHERE product_id=? ORDER BY name').bind(variantsRoute[1]).all();
      return send({ variants: result.results });
    }
    if (variantsRoute && request.method === 'POST') {
      const input = await readProduct(request);
      if (!input || typeof input.name !== 'string' || !input.name.trim() || input.name.length > 80 || !/^#[0-9a-f]{6}$/i.test(input.color || '') || typeof input.photo_id !== 'string' || (input.stock != null && (!Number.isSafeInteger(input.stock) || input.stock < 0))) return send({ error: 'Revisá nombre, color, foto y stock.' }, 400);
      const photo = await env.DB.prepare("SELECT f.id FROM product_photos f JOIN products p ON p.id=f.product_id WHERE f.id=? AND p.id=? AND p.state='draft'").bind(input.photo_id, variantsRoute[1]).first();
      if (!photo) return send({ error: 'La foto no pertenece al borrador.' }, 400);
      const id = crypto.randomUUID();
      await env.DB.prepare('INSERT INTO product_variants (id,product_id,name,color,photo_id,stock) VALUES (?,?,?,?,?,?)').bind(id, variantsRoute[1], input.name.trim(), input.color, photo.id, input.stock ?? null).run();
      return send({ id }, 201);
    }
    const variantRoute = url.pathname.match(/^\/api\/variants\/([0-9a-f-]{36})$/i);
    if (variantRoute && request.method === 'PUT') {
      const input = await readProduct(request);
      if (!input || typeof input.name !== 'string' || !input.name.trim() || input.name.length > 80 || !/^#[0-9a-f]{6}$/i.test(input.color || '') || typeof input.photo_id !== 'string' || (input.stock != null && (!Number.isSafeInteger(input.stock) || input.stock < 0))) return send({ error: 'Revisá nombre, color, foto y stock.' }, 400);
      const variant = await env.DB.prepare("SELECT v.product_id FROM product_variants v JOIN products p ON p.id=v.product_id WHERE v.id=? AND p.state='draft'").bind(variantRoute[1]).first();
      if (!variant) return send({ error: 'Variante no encontrada.' }, 404);
      const photo = await env.DB.prepare('SELECT id FROM product_photos WHERE id=? AND product_id=?').bind(input.photo_id, variant.product_id).first();
      if (!photo) return send({ error: 'La foto no pertenece al borrador.' }, 400);
      await env.DB.prepare('UPDATE product_variants SET name=?,color=?,photo_id=?,stock=? WHERE id=?').bind(input.name.trim(), input.color, input.photo_id, input.stock ?? null, variantRoute[1]).run();
      return send({ ok: true });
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
