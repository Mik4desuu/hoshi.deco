const localDate = (date) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Montevideo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const value = (name) => parts.find((part) => part.type === name).value;
  return `${value('year')}-${value('month')}-${value('day')}`;
};
const dateValid = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

export async function dashboard(env, params, now = new Date()) {
  if (!env.ORDERS_DB) return { error: 'La base de pedidos no está vinculada.', status: 503 };
  const today = localDate(now);
  const day = new Date(`${today}T00:00:00Z`);
  const weekday = (day.getUTCDay() + 6) % 7;
  day.setUTCDate(day.getUTCDate() - weekday);
  const weekStart = day.toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;
  const from = params.get('from') || monthStart;
  const to = params.get('to') || today;
  if (!dateValid(from) || !dateValid(to) || from > to) return { error: 'Revisá las fechas del período.', status: 400 };
  const db = env.ORDERS_DB;
  const [totals, period, timeline, top, lowStock] = await Promise.all([
    db.prepare("SELECT COALESCE(SUM(CASE WHEN date(created_at, '-3 hours') = ? AND status='approved' THEN amount_cents ELSE 0 END),0) AS today_cents, COALESCE(SUM(CASE WHEN date(created_at, '-3 hours') BETWEEN ? AND ? AND status='approved' THEN amount_cents ELSE 0 END),0) AS week_cents, COALESCE(SUM(CASE WHEN date(created_at, '-3 hours') BETWEEN ? AND ? AND status='approved' THEN amount_cents ELSE 0 END),0) AS month_cents FROM orders").bind(today, weekStart, today, monthStart, today).first(),
    db.prepare("SELECT COUNT(*) AS orders, COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) AS pending, COALESCE(SUM(CASE WHEN status='approved' THEN amount_cents ELSE 0 END),0) AS approved_cents FROM orders WHERE date(created_at, '-3 hours') BETWEEN ? AND ?").bind(from, to).first(),
    db.prepare("SELECT date(created_at, '-3 hours') AS day, SUM(amount_cents) AS amount_cents, COUNT(*) AS orders FROM orders WHERE status='approved' AND date(created_at, '-3 hours') BETWEEN ? AND ? GROUP BY day ORDER BY day").bind(from, to).all(),
    db.prepare("SELECT json_extract(item.value, '$.title') AS title, SUM(CAST(json_extract(item.value, '$.quantity') AS INTEGER)) AS quantity FROM orders, json_each(CASE WHEN json_valid(orders.items_json) THEN orders.items_json ELSE '[]' END) AS item WHERE status='approved' AND date(created_at, '-3 hours') BETWEEN ? AND ? AND json_type(item.value, '$.title')='text' AND json_type(item.value, '$.quantity')='integer' GROUP BY title ORDER BY quantity DESC, title ASC LIMIT 5").bind(from, to).all(),
    env.DB.prepare("SELECT id,name,stock FROM products WHERE state != 'archived' AND made_to_order=0 AND stock IS NOT NULL AND stock <= 3 ORDER BY stock,name LIMIT 10").all(),
  ]);
  return { from, to, today, ...totals, ...period, timeline: timeline.results, top_products: top.results, low_stock: lowStock.results, estimated_profit_cents: null };
}
