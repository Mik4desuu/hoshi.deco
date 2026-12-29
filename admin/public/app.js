const form = document.querySelector('#product-form');
const message = document.querySelector('#message');
const products = document.querySelector('#products');
let editingId = null;
let productList = [];
const media = document.querySelector('#media-manager');
const mediaMessage = document.querySelector('#media-message');
let photoList = [];
let variantList = [];
let editingVariantId = null;
document.querySelector('#cancel-variant').addEventListener('click', () => { editingVariantId = null; document.querySelector('#variant-form').reset(); document.querySelector('#cancel-variant').hidden = true; });

function updatePreview() {
  const preview = document.querySelector('#preview');
  preview.replaceChildren();
  const cover = photoList.find((photo) => photo.is_cover);
  if (editingId && cover) { const image = document.createElement('img'); image.src = `/api/photos/${cover.id}`; image.alt = ''; preview.append(image); }
  const title = document.createElement('h3'); title.textContent = form.elements.name.value || 'Nombre del producto';
  const price = document.createElement('p');
  const amount = Math.max(0, Number(form.elements.price.value || 0) - Number(form.elements.discount.value || 0));
  price.textContent = new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU' }).format(amount);
  const text = document.createElement('p'); text.textContent = form.elements.description.value;
  preview.append(title, price, text);
}
form.addEventListener('input', updatePreview);
updatePreview();

async function loadMedia() {
  if (!editingId) return;
  const [photosResponse, variantsResponse] = await Promise.all([fetch(`/api/products/${editingId}/photos`), fetch(`/api/products/${editingId}/variants`)]);
  if (!photosResponse.ok || !variantsResponse.ok) throw new Error('No se pudieron cargar fotos y variantes.');
  photoList = (await photosResponse.json()).photos;
  variantList = (await variantsResponse.json()).variants;
  const container = document.querySelector('#photo-list'); container.replaceChildren();
  const selector = document.querySelector('#variant-form').elements['photo-id']; selector.replaceChildren();
  photoList.forEach((photo, index) => {
    const card = document.createElement('div');
    const img = document.createElement('img'); img.src = `/api/photos/${photo.id}`; img.alt = `Foto ${index + 1}`;
    const label = document.createElement('p'); label.textContent = photo.is_cover ? 'Portada' : `Foto ${index + 1}`;
    card.append(img, label);
    [['cover','Portada'],['up','↑'],['down','↓'],['delete','Eliminar']].forEach(([action, labelText]) => { const button = document.createElement('button'); button.type='button'; button.textContent=labelText; button.dataset.photo=photo.id; button.dataset.action=action; card.append(button); });
    container.append(card);
    const option = document.createElement('option'); option.value = photo.id; option.textContent = photo.is_cover ? `Foto ${index + 1} · portada` : `Foto ${index + 1}`; selector.append(option);
  });
  const variantsList = document.querySelector('#variant-list'); variantsList.replaceChildren();
  variantList.forEach((variant) => { const row = document.createElement('p'); row.textContent = `${variant.name} · ${variant.color} · foto ${photoList.findIndex((photo) => photo.id === variant.photo_id) + 1} · ${variant.stock === null ? 'stock sin especificar' : `${variant.stock} disponibles`} `; const button = document.createElement('button'); button.type = 'button'; button.textContent = 'Editar'; button.dataset.variant = variant.id; row.append(button); variantsList.append(row); });
  updatePreview();
}

function resetForm() {
  editingId = null;
  form.reset();
  document.querySelector('#form-title').textContent = 'Nuevo borrador';
  document.querySelector('#cancel-edit').hidden = true;
  media.hidden = true; photoList = []; variantList = []; editingVariantId = null; updatePreview();
}
document.querySelector('#cancel-edit').addEventListener('click', resetForm);

async function loadProducts() {
  const response = await fetch('/api/products', { cache: 'no-store' });
  if (!response.ok) throw new Error('No se pudieron cargar los productos.');
  const data = await response.json();
  productList = data.products;
  products.replaceChildren();
  if (!data.products.length) products.textContent = 'Todavía no hay borradores.';
  data.products.forEach((product) => {
    const article = document.createElement('article');
    article.className = 'product';
    const title = document.createElement('strong');
    title.textContent = product.name;
    const details = document.createElement('span');
    details.textContent = `${new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU' }).format(product.price_cents / 100)} · ${product.state}`;
    article.append(title, details);
    const actions = document.createElement('div');
    actions.className = 'product-actions';
    [['edit', 'Editar'], ['duplicate', 'Duplicar'], ['archive', 'Archivar'], ['restore', 'Restaurar']].forEach(([action, label]) => {
      if ((action === 'edit' || action === 'archive') && product.state !== 'draft') return;
      if (action === 'restore' && product.state !== 'archived') return;
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = label; button.dataset.action = action; button.dataset.id = product.id;
      actions.append(button);
    });
    article.append(actions);
    products.append(article);
  });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const stock = data.get('stock');
  const response = await fetch(editingId ? `/api/products/${editingId}` : '/api/products', { method: editingId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: data.get('name'), price_cents: Math.round(Number(data.get('price')) * 100), discount_cents: Math.round(Number(data.get('discount') || 0) * 100), category: data.get('category'), description: data.get('description'), dimensions: data.get('dimensions'), materials: data.get('materials'), care: data.get('care'), stock: stock === '' ? null : Number(stock), made_to_order: data.has('made') }) });
  if (!response.ok) { message.textContent = 'No se pudo guardar el producto.'; return; }
  resetForm(); message.textContent = 'Borrador guardado.';
  await loadProducts();
});
products.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const product = productList.find((item) => item.id === button.dataset.id);
  if (!product) return;
  if (button.dataset.action === 'edit') {
    editingId = product.id;
    form.elements.name.value = product.name;
    form.elements.price.value = (product.price_cents / 100).toFixed(2);
    form.elements.discount.value = (product.discount_cents / 100).toFixed(2);
    form.elements.category.value = product.category;
    form.elements.description.value = product.description;
    form.elements.dimensions.value = product.dimensions;
    form.elements.materials.value = product.materials;
    form.elements.care.value = product.care;
    form.elements.stock.value = product.stock ?? '';
    form.elements.made.checked = Boolean(product.made_to_order);
    document.querySelector('#form-title').textContent = 'Editar borrador';
    document.querySelector('#cancel-edit').hidden = false;
    media.hidden = false;
    loadMedia().catch(() => { mediaMessage.textContent = 'No se pudieron cargar fotos y variantes.'; });
    form.elements.name.focus();
    return;
  }
  const response = await fetch(`/api/products/${product.id}/${button.dataset.action}`, { method: 'POST' });
  if (!response.ok) { message.textContent = 'No se pudo completar la acción.'; return; }
  if (editingId === product.id && button.dataset.action === 'archive') resetForm();
  message.textContent = button.dataset.action === 'duplicate' ? 'Borrador duplicado.' : button.dataset.action === 'restore' ? 'Producto restaurado como borrador.' : 'Producto archivado.';
  await loadProducts();
});
async function optimizePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Usá imágenes JPG, PNG o WebP.');
  const bitmap = await createImageBitmap(file);
  try {
    let scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 5; attempt++) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No se pudo preparar la fotografía.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      let blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
      if (blob?.type !== 'image/webp' && file.type === 'image/jpeg') blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (blob && blob.size <= 4000000) return blob;
      scale *= 0.75;
    }
    throw new Error('No se pudo reducir la foto a menos de 4 MB.');
  } finally { bitmap.close(); }
}
document.querySelector('#photo-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!editingId) return;
  const productId = editingId;
  const uploadForm = event.currentTarget;
  const button = uploadForm.querySelector('button[type="submit"]'); button.disabled = true;
  try {
    for (const file of document.querySelector('#photo-files').files) {
      mediaMessage.textContent = `Optimizando y subiendo ${file.name}…`;
      const image = await optimizePhoto(file);
      const response = await fetch(`/api/products/${productId}/photos`, { method: 'POST', headers: { 'Content-Type': image.type }, body: image });
      if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'No se pudo subir la foto.'); }
    }
    uploadForm.reset(); mediaMessage.textContent = 'Fotos guardadas.';
  } catch (error) { mediaMessage.textContent = error.message || 'No se pudo procesar la fotografía.'; }
  finally { button.disabled = false; if (editingId === productId) await loadMedia(); }
});
document.querySelector('#photo-list').addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-photo]'); if (!button) return;
  const deleting = button.dataset.action === 'delete';
  if (deleting && !confirm('¿Eliminar esta fotografía?')) return;
  const response = await fetch(`/api/photos/${button.dataset.photo}${deleting ? '' : `/${button.dataset.action}`}`, { method: deleting ? 'DELETE' : 'POST' });
  const result = await response.json();
  mediaMessage.textContent = response.ok ? (result.cleanup_pending ? 'Foto quitada; limpieza del archivo pendiente.' : 'Fotos actualizadas.') : result.error || 'No se pudo actualizar la foto.';
  if (response.ok) await loadMedia();
});
document.querySelector('#variant-form').addEventListener('submit', async (event) => {
  event.preventDefault(); if (!editingId) return;
  const variantForm = event.currentTarget;
  const data = new FormData(variantForm);
  const response = await fetch(editingVariantId ? `/api/variants/${editingVariantId}` : `/api/products/${editingId}/variants`, { method: editingVariantId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: data.get('variant-name'), color: data.get('variant-color'), photo_id: data.get('photo-id'), stock: data.get('variant-stock') === '' ? null : Number(data.get('variant-stock')) }) });
  if (!response.ok) { const error = await response.json(); mediaMessage.textContent = error.error || 'No se pudo guardar la variante.'; return; }
  variantForm.reset(); editingVariantId = null; document.querySelector('#cancel-variant').hidden = true; mediaMessage.textContent = 'Variante guardada.'; await loadMedia();
});
document.querySelector('#variant-list').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-variant]'); if (!button) return;
  const variant = variantList.find((item) => item.id === button.dataset.variant); if (!variant) return;
  editingVariantId = variant.id;
  const variantForm = document.querySelector('#variant-form');
  variantForm.elements['variant-name'].value = variant.name;
  variantForm.elements['variant-color'].value = variant.color;
  variantForm.elements['photo-id'].value = variant.photo_id;
  variantForm.elements['variant-stock'].value = variant.stock ?? '';
  document.querySelector('#cancel-variant').hidden = false;
  variantForm.elements['variant-name'].focus();
});

let importedProducts = [];
document.querySelector('#gestion-file').addEventListener('change', async (event) => {
  const file = event.target.files[0]; const selector = document.querySelector('#gestion-product');
  const status = document.querySelector('#import-message'); selector.replaceChildren(); importedProducts = [];
  if (!file) return;
  try {
    if (file.size > 10000000) throw new Error('El archivo supera 10 MB.');
    const backup = JSON.parse(await file.text());
    if (!Array.isArray(backup.products)) throw new Error('No es una copia válida de Hoshi Gestión.');
    importedProducts = backup.products.filter((item) => item && typeof item.name === 'string' && Number.isFinite(item.salePrice) && item.costs && Number.isFinite(item.costs.total));
    importedProducts.forEach((item, index) => { const option = document.createElement('option'); option.value = String(index); option.textContent = item.name; selector.append(option); });
    status.textContent = importedProducts.length ? `${importedProducts.length} productos disponibles para importar.` : 'No hay productos con cálculos válidos.';
  } catch (error) { status.textContent = error.message || 'No se pudo leer el archivo.'; }
});
document.querySelector('#import-form').addEventListener('submit', async (event) => {
  event.preventDefault(); const item = importedProducts[Number(document.querySelector('#gestion-product').value)]; if (!item) return;
  const response = await fetch('/api/import-calculation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: item.name, salePrice: item.salePrice, costs: item.costs }) });
  document.querySelector('#import-message').textContent = response.ok ? 'Cálculo importado como borrador privado.' : 'No se pudo importar el cálculo.';
  if (response.ok) await loadProducts();
});

const paymentLabels = { pending: 'Pendiente', approved: 'Aprobado', rejected: 'Rechazado' };
let orderCache = [];
async function loadOrders() {
  const container = document.querySelector('#orders'); const response = await fetch('/api/orders', { cache: 'no-store' });
  if (!response.ok) { container.textContent = 'La base de pedidos de prueba aún no está conectada.'; return; }
  orderCache = (await response.json()).orders;
  const sales = orderCache.filter((order) => order.status === 'approved').reduce((sum, order) => sum + order.amount_cents, 0);
  document.querySelector('#sales-summary').textContent = `Ventas aprobadas en los últimos ${orderCache.length} pedidos: ${new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU' }).format(sales / 100)}. Ganancias: aún no disponibles.`;
  renderOrders();
}
function renderOrders() {
  const container = document.querySelector('#orders'); container.replaceChildren();
  const query = document.querySelector('#order-search').value.trim().toLocaleLowerCase('es-UY');
  const payment = document.querySelector('#order-payment').value;
  const orders = orderCache.filter((order) => (!payment || order.status === payment) && `${order.id} ${order.items_json}`.toLocaleLowerCase('es-UY').includes(query));
  if (!orders.length) container.textContent = orderCache.length ? 'No hay pedidos que coincidan con los filtros.' : 'No hay pedidos para mostrar.';
  orders.forEach((order) => {
    const article = document.createElement('article'); article.className = 'product';
    const title = document.createElement('strong'); title.textContent = `${order.created_at} · ${new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU' }).format(order.amount_cents / 100)}`;
    const payment = document.createElement('p'); payment.textContent = `Pago: ${paymentLabels[order.status] || 'Sin confirmar'} · ${order.delivery}`;
    const items = document.createElement('p');
    try { items.textContent = JSON.parse(order.items_json).map((item) => `${item.quantity} × ${item.title}`).join(', '); } catch { items.textContent = 'Detalle no disponible.'; }
    const form = document.createElement('form'); form.className = 'order-progress';
    const addSelect = (labelText, name, value, options) => { const label = document.createElement('label'); label.textContent = labelText; const select = document.createElement('select'); select.name = name; options.forEach(([key, text]) => { const option = document.createElement('option'); option.value = key; option.textContent = text; option.selected = key === value; select.append(option); }); label.append(select); form.append(label); };
    addSelect('Producción', 'production', order.production_status, [['not_started','Sin iniciar'],['in_progress','En producción'],['ready','Listo']]);
    addSelect('Entrega', 'delivery', order.delivery_status, [['pending','Pendiente'],['ready','Listo para entrega'],['delivered','Entregado']]);
    const button = document.createElement('button'); button.type = 'submit'; button.textContent = 'Guardar estados'; form.append(button);
    form.addEventListener('submit', async (event) => { event.preventDefault(); const result = await fetch(`/api/orders/${order.id}/progress`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ production_status: form.elements.production.value, delivery_status: form.elements.delivery.value }) }); if (result.ok) { order.production_status = form.elements.production.value; order.delivery_status = form.elements.delivery.value; } document.querySelector('#orders-message').textContent = result.ok ? 'Estados guardados.' : 'No se pudieron guardar los estados.'; });
    article.append(title, payment, items, form); container.append(article);
  });
}
document.querySelector('#order-search').addEventListener('input', renderOrders);
document.querySelector('#order-payment').addEventListener('change', renderOrders);
loadOrders().catch(() => { document.querySelector('#orders').textContent = 'No se pudieron cargar los pedidos.'; });
loadProducts().catch(() => { products.textContent = 'No se pudieron cargar los productos.'; });

const currency = (cents) => new Intl.NumberFormat('es-UY', { style: 'currency', currency: 'UYU' }).format(cents / 100);
async function loadDashboard() {
  const form = document.querySelector('#dashboard-filter');
  const params = new URLSearchParams();
  if (form.elements.from.value) params.set('from', form.elements.from.value);
  if (form.elements.to.value) params.set('to', form.elements.to.value);
  const response = await fetch(`/api/dashboard?${params}`, { cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo cargar el resumen.');
  form.elements.from.value = data.from; form.elements.to.value = data.to;
  document.querySelector('#dashboard-message').textContent = '';
  const metrics = document.querySelector('#dashboard-metrics'); metrics.replaceChildren();
  [['Hoy', currency(data.today_cents)], ['Esta semana', currency(data.week_cents)], ['Este mes', currency(data.month_cents)], ['Ventas del período', currency(data.approved_cents)], ['Pedidos del período', data.orders], ['Pagos pendientes', data.pending]].forEach(([label, value]) => {
    const card = document.createElement('article'); card.className = 'metric';
    const caption = document.createElement('span'); caption.textContent = label;
    const number = document.createElement('strong'); number.textContent = value;
    card.append(caption, number); metrics.append(card);
  });
  const chart = document.querySelector('#dashboard-chart'); chart.replaceChildren();
  if (!data.timeline.length) chart.textContent = 'Todavía no hay ventas aprobadas en este período.';
  const max = Math.max(1, ...data.timeline.map((item) => item.amount_cents));
  data.timeline.forEach((item) => {
    const row = document.createElement('div'); row.className = 'chart-row';
    const label = document.createElement('span'); label.textContent = item.day;
    const bar = document.createElement('span'); bar.className = 'chart-bar'; bar.style.width = `${Math.max(1, Math.round(item.amount_cents / max * 100))}%`;
    const amount = document.createElement('strong'); amount.textContent = currency(item.amount_cents);
    row.append(label, bar, amount); chart.append(row);
  });
  const list = (target, rows, empty, format) => { const container = document.querySelector(target); container.replaceChildren(); if (!rows.length) container.textContent = empty; rows.forEach((row) => { const line = document.createElement('p'); line.textContent = format(row); container.append(line); }); };
  list('#dashboard-top', data.top_products, 'Todavía no hay productos vendidos.', (item) => `${item.title} · ${item.quantity} unidades`);
  list('#dashboard-stock', data.low_stock, 'No hay productos con stock bajo.', (item) => `${item.name} · ${item.stock} unidades`);
}
document.querySelector('#dashboard-filter').addEventListener('submit', (event) => { event.preventDefault(); loadDashboard().catch((error) => { document.querySelector('#dashboard-message').textContent = error.message; }); });
loadDashboard().catch((error) => { document.querySelector('#dashboard-message').textContent = error.message; });
