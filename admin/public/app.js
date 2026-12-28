const form = document.querySelector('#product-form');
const message = document.querySelector('#message');
const products = document.querySelector('#products');
let editingId = null;
let productList = [];

function resetForm() {
  editingId = null;
  form.reset();
  document.querySelector('#form-title').textContent = 'Nuevo borrador';
  document.querySelector('#cancel-edit').hidden = true;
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
    [['edit', 'Editar'], ['duplicate', 'Duplicar'], ['archive', 'Archivar']].forEach(([action, label]) => {
      if (product.state !== 'draft' && action !== 'duplicate') return;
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
  const response = await fetch(editingId ? `/api/products/${editingId}` : '/api/products', { method: editingId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: data.get('name'), price_cents: Math.round(Number(data.get('price')) * 100), category: data.get('category'), description: data.get('description'), stock: stock === '' ? null : Number(stock), made_to_order: data.has('made') }) });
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
    form.elements.category.value = product.category;
    form.elements.description.value = product.description;
    form.elements.stock.value = product.stock ?? '';
    form.elements.made.checked = Boolean(product.made_to_order);
    document.querySelector('#form-title').textContent = 'Editar borrador';
    document.querySelector('#cancel-edit').hidden = false;
    form.elements.name.focus();
    return;
  }
  const response = await fetch(`/api/products/${product.id}/${button.dataset.action}`, { method: 'POST' });
  if (!response.ok) { message.textContent = 'No se pudo completar la acción.'; return; }
  if (editingId === product.id && button.dataset.action === 'archive') resetForm();
  message.textContent = button.dataset.action === 'duplicate' ? 'Borrador duplicado.' : 'Producto archivado.';
  await loadProducts();
});
loadProducts().catch(() => { products.textContent = 'No se pudieron cargar los productos.'; });
