export function flattenCategories(items, depth = 0) {
  return items.flatMap((item) => [{ ...item, depth }, ...flattenCategories(item.children || [], depth + 1)])
}

export function variantPayload(form) {
  const price = Number(form.price)
  const sale = form.sale_price === '' || form.sale_price == null ? null : Number(form.sale_price)
  if (!form.sku?.trim() || form.price == null || String(form.price).trim() === '' || !Number.isSafeInteger(price) || price < 0) {
    throw new Error('Nhập SKU và giá hợp lệ.')
  }
  if (sale != null && (!Number.isSafeInteger(sale) || sale < 0 || sale > price)) {
    throw new Error('Giá khuyến mãi phải từ 0 đến giá bán.')
  }
  return { sku: form.sku.trim(), frame_size: form.frame_size?.trim() || null, color: form.color?.trim() || null,
    price, sale_price: sale, is_active: Boolean(form.is_active) }
}

export function productPayload(form) {
  let specs
  try { specs = JSON.parse(form.specs || '{}') } catch { throw new Error('Thông số kỹ thuật phải là JSON hợp lệ.') }
  if (!specs || typeof specs !== 'object' || Array.isArray(specs)) throw new Error('Thông số kỹ thuật phải là một đối tượng JSON.')
  const price = Number(form.base_price)
  if (!form.name.trim() || !form.category_id || !form.brand_id || form.base_price == null || String(form.base_price).trim() === '' || !Number.isSafeInteger(price) || price < 0) {
    throw new Error('Nhập tên, danh mục, thương hiệu và giá hợp lệ.')
  }
  return { name: form.name.trim(), ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
    category_id: Number(form.category_id), brand_id: Number(form.brand_id), base_price: price,
    bike_type: form.bike_type.trim() || null, description: form.description.trim() || null,
    source_url: form.source_url.trim() || null, specs, is_featured: Boolean(form.is_featured) }
}

export function errorMessage(error, fallback = 'Không thể thực hiện thao tác.') {
  const data = error?.response?.data
  const details = data?.errors && Object.values(data.errors).flat().join(' ')
  return details || data?.message || error?.message || fallback
}
