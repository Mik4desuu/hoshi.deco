// Build an explicit public projection. Never copy private_costs_json or admin data.
export async function productProjection(db, id) {
  const product = await db.prepare("SELECT id,name,price_cents,discount_cents,category,description,dimensions,materials,care,stock,made_to_order FROM products WHERE id=? AND state IN ('draft','published')").bind(id).first();
  if (!product) return null;
  const photos = (await db.prepare('SELECT id,object_key,content_type,position,is_cover FROM product_photos WHERE product_id=? ORDER BY is_cover DESC,position,id').bind(id).all()).results;
  const variants = (await db.prepare('SELECT id,name,color,photo_id,stock,active FROM product_variants WHERE product_id=? AND active=1 ORDER BY name,id').bind(id).all()).results;
  const photoIds = new Set(photos.map((photo) => photo.id));
  if (!photos.length || !photos.some((photo) => photo.is_cover) || variants.some((variant) => !photoIds.has(variant.photo_id))) throw new Error('El producto necesita portada y fotos válidas para sus variantes.');
  return {
    id: product.id, name: product.name, price_cents: product.price_cents,
    discount_cents: product.discount_cents, category: product.category,
    description: product.description, dimensions: product.dimensions,
    materials: product.materials, care: product.care, stock: product.stock,
    made_to_order: Boolean(product.made_to_order),
    photos: photos.map(({ id: photoId, content_type, position, is_cover }) => ({ id: photoId, content_type, position, is_cover: Boolean(is_cover) })),
    variants: variants.map(({ id: variantId, name, color, photo_id, stock }) => ({ id: variantId, name, color, photo_id, stock })),
    // Object keys remain server-side and are never part of the storefront API.
    photoObjects: photos.map(({ id: photoId, object_key, content_type }) => ({ id: photoId, object_key, content_type })),
  };
}

// Replace one public product and its photo allowlist in a single D1 batch.
export async function writePublicSnapshot(publicDb, projection) {
  const { photoObjects, ...payload } = projection;
  const statements = [
    publicDb.prepare('INSERT INTO public_products (id,payload,updated_at) VALUES (?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=CURRENT_TIMESTAMP').bind(payload.id, JSON.stringify(payload)),
    publicDb.prepare('DELETE FROM public_photos WHERE product_id=?').bind(payload.id),
    ...photoObjects.map((photo) => publicDb.prepare('INSERT INTO public_photos (id,product_id,object_key,content_type) VALUES (?,?,?,?)').bind(photo.id, payload.id, photo.object_key, photo.content_type)),
  ];
  await publicDb.batch(statements);
}
export async function removePublicSnapshot(publicDb, id) {
  await publicDb.batch([
    publicDb.prepare('DELETE FROM public_photos WHERE product_id=?').bind(id),
    publicDb.prepare('DELETE FROM public_products WHERE id=?').bind(id),
  ]);
}
