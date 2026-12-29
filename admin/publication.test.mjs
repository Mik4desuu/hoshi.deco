import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { productProjection } from './publication.mjs';

const binding = (db) => ({ prepare(sql) { const s = db.prepare(sql); return { bind(...args) { return { first: async () => s.get(...args), all: async () => ({ results: s.all(...args) }) }; } }; } });
test('public projection excludes private costs and rejects missing variant photos', async () => {
  const db = new DatabaseSync(':memory:'); db.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  db.prepare('INSERT INTO products (id,name,price_cents,private_costs_json) VALUES (?,?,?,?)').run('p','Producto',85000,'{"secret":123}');
  db.prepare('INSERT INTO product_photos (id,product_id,object_key,content_type,is_cover) VALUES (?,?,?,?,1)').run('f','p','private/key','image/jpeg');
  db.prepare('INSERT INTO product_variants (id,product_id,name,color,photo_id,stock) VALUES (?,?,?,?,?,?)').run('v','p','Rojo','#ff0000','f',2);
  const projection = await productProjection(binding(db),'p');
  assert.equal(projection.price_cents,85000); assert.equal(projection.variants[0].stock,2);
  assert.ok(!JSON.stringify(projection).includes('secret'));
  assert.ok(!JSON.stringify(projection.photos).includes('private/key'));
  db.prepare('UPDATE product_variants SET photo_id=NULL').run();
  await assert.rejects(productProjection(binding(db),'p'), /portada/);
  db.prepare("UPDATE products SET state='archived'").run();
  assert.equal(await productProjection(binding(db),'p'),null);
  db.close();
});

test('public snapshot keeps private photo keys outside the product payload and removes both records', async () => {
  const { writePublicSnapshot, removePublicSnapshot } = await import('./publication.mjs');
  const db = new DatabaseSync(':memory:'); db.exec(await readFile(new URL('../backend/schema.sql', import.meta.url), 'utf8'));
  const publicDb = { prepare(sql) { const stmt = db.prepare(sql); return { bind(...args) { return { run: async () => stmt.run(...args) }; } }; }, async batch(statements) { for (const s of statements) await s.run(); } };
  const product = { id:'p', name:'Prueba', photoObjects:[{id:'f',object_key:'private/key',content_type:'image/jpeg'}], photos:[{id:'f'}] };
  await writePublicSnapshot(publicDb, product);
  const saved = db.prepare('SELECT payload FROM public_products WHERE id=?').get('p');
  assert.ok(!saved.payload.includes('private/key'));
  assert.equal(db.prepare('SELECT object_key FROM public_photos WHERE id=?').get('f').object_key,'private/key');
  await removePublicSnapshot(publicDb,'p');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM public_products').get().n,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM public_photos').get().n,0);
  db.close();
});
