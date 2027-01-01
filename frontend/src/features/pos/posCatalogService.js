import { catalogRepository } from '../../services/api/catalogRepository.js'
import { WarehouseService } from '../inventory/WarehouseService.js'

export const posCatalogService = {
  async search(query) {
    const term = String(query || '').trim()
    if (term.length < 2) return []

    const [catalog, inventory] = await Promise.all([
      catalogRepository.getProductPage({ q: term, sort: 'name_asc', per_page: 100 }),
      WarehouseService.listStock({ query: term, perPage: 100 }),
    ])
    const productsById = new Map(catalog.items.map((product) => [Number(product.id), product]))
    const skuMatches = inventory.items.filter((row) => String(row.sku || '').toLowerCase().includes(term.toLowerCase()))
    const missingProducts = [...new Map(skuMatches
      .filter((row) => !productsById.has(Number(row.product?.id)) && row.product?.slug)
      .map((row) => [Number(row.product.id), row.product.slug])).entries()]
    const skuProducts = await Promise.all(missingProducts.map(async ([id, slug]) => {
      try {
        return [id, await catalogRepository.getProduct(slug)]
      } catch {
        return null
      }
    }))
    for (const entry of skuProducts) {
      if (entry) productsById.set(entry[0], entry[1])
    }

    const stockByVariant = new Map(inventory.items.map((row) => [Number(row.variant_id), row]))

    return [...productsById.values()].map((product) => {
      const variants = product.variants
        .filter((variant) => variant.is_active !== false)
        .map((variant) => {
          const stock = stockByVariant.get(Number(variant.id))
          return {
            ...variant,
            available: Number(stock?.available ?? 0),
          }
        })

      return {
        ...product,
        variants,
        available: variants.reduce((total, variant) => total + variant.available, 0),
      }
    })
  },
}
