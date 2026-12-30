import client from '../../api/client.js'

const dataOf = (response) => response.data?.data ?? response.data
const path = (resource, id) => '/internal/' + resource + (id == null ? '' : '/' + encodeURIComponent(id))

export const catalogAdminRepository = {
  async products(params = {}) {
    const { data } = await client.get(path('products'), { params })
    return { items: data.data || [], meta: data.meta || { current_page: 1, last_page: 1, total: 0 } }
  },
  async product(id) { return dataOf(await client.get(path('products', id))) },
  async createProduct(payload) { return dataOf(await client.post(path('products'), payload)) },
  async updateProduct(id, payload) { return dataOf(await client.put(path('products', id), payload)) },
  async productStatus(id, payload) { return dataOf(await client.patch(path('products', id) + '/status', payload)) },
  async deleteProduct(id) { return dataOf(await client.delete(path('products', id))) },
  async saveVariant(id, variantId, payload) {
    const url = path('products', id) + '/variants'
    return dataOf(variantId == null ? await client.post(url, payload) : await client.put(url + '/' + variantId, payload))
  },
  async deleteVariant(id, variantId) { return dataOf(await client.delete(path('products', id) + '/variants/' + variantId)) },
  async saveImage(id, imageId, payload) {
    const url = path('products', id) + '/images'
    return dataOf(imageId == null ? await client.post(url, payload) : await client.put(url + '/' + imageId, payload))
  },
  async uploadImage(id, file, metadata, imageId = null) {
    const form = new FormData()
    form.append('image', file)
    if ('variant_id' in metadata) form.append('variant_id', metadata.variant_id ? String(metadata.variant_id) : '')
    form.append('is_primary', metadata.is_primary ? '1' : '0')
    form.append('sort_order', String(metadata.sort_order ?? 0))
    if (imageId != null) form.append('_method', 'PUT')
    const url = path('products', id) + '/images' + (imageId == null ? '' : '/' + imageId)
    return dataOf(await client.post(url, form, { timeout: 60000 }))
  },
  async deleteImage(id, imageId) { return dataOf(await client.delete(path('products', id) + '/images/' + imageId)) },
  async list(resource) { return dataOf(await client.get(path(resource))) },
  async save(resource, id, payload) {
    return dataOf(id == null ? await client.post(path(resource), payload) : await client.put(path(resource, id), payload))
  },
  async remove(resource, id) { return dataOf(await client.delete(path(resource, id))) },
}
