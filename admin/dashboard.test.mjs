import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { dashboard } from './dashboard.mjs';

function binding(db) { return { prepare(sql) { const statement = db.prepare(sql); const invoke = (args) => ({ first: async () => statement.get(...args), all: async () => ({ results: statement.all(...args) }) }); return { ...invoke([]), bind: (...args) => invoke(args) }; } }; }
test('dashboard counts verified sales in local periods and honors date filters', async () => {
  const privateDb = new DatabaseSync(':memory:');
  const ordersDb = new DatabaseSync(':memory:');
  privateDb.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  ordersDb.exec(await readFile(new URL('../backend/schema.sql', import.meta.url), 'utf8'));
  privateDb.exec("INSERT INTO products(id,name,stock,made_to_order) VALUES ('a','Bajo',2,0),('b','Por pedido',0,1),('c','Normal',4,0)");
  const insert = ordersDb.prepare('INSERT INTO orders(id,amount_cents,items_json,delivery,status,created_at) VALUES (?,?,?,?,?,?)');
  const items = JSON.stringify([{ title: 'Cartucho', quantity: 2, unit_price: '850.00' }]);
  insert.run('a', 170000, items, 'pickup', 'approved', '2026-05-13 04:00:00');
  insert.run('b', 85000, items, 'pickup', 'approved', '2026-05-13 01:00:00');
  insert.run('c', 50000, items, 'pickup', 'pending', '2026-05-13 04:00:00');
  insert.run('d', 90000, items, 'pickup', 'rejected', '2026-05-13 04:00:00');
  const env = { DB: binding(privateDb), ORDERS_DB: binding(ordersDb) };
  const result = await dashboard(env, new URLSearchParams('from=2026-05-13&to=2026-05-13'), new Date('2026-05-13T12:00:00Z'));
  assert.equal(result.today_cents, 170000); assert.equal(result.week_cents, 255000); assert.equal(result.month_cents, 255000);
  assert.equal(result.orders, 3); assert.equal(result.pending, 1); assert.equal(result.approved_cents, 170000);
  assert.deepEqual(result.top_products.map((item) => [item.title,item.quantity]), [['Cartucho',2]]);
  assert.deepEqual(result.low_stock.map((item) => item.name), ['Bajo']); assert.equal(result.estimated_profit_cents, null);
  assert.equal((await dashboard(env, new URLSearchParams('from=2026-02-30'), new Date('2026-05-13T12:00:00Z'))).status, 400);
  privateDb.close(); ordersDb.close();
});
