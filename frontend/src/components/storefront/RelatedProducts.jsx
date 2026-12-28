import { useEffect, useState } from 'react'
import ProductCard from './ProductCard.jsx'
import { catalogService } from '../../services/repositories.js'

export default function RelatedProducts({ productId }) {
  return <Related key={productId} productId={productId} />
}

function Related({ productId }) {
  const [items, setItems] = useState([])
  useEffect(() => {
    let active = true
    catalogService.getRelatedProducts(productId).then(
      (products) => { if (active) setItems(products) },
      () => {},
    )
    return () => { active = false }
  }, [productId])
  if (!items.length) return null
  return <section className="mt-16">
    <h2 className="mb-6 text-2xl font-semibold">Sản phẩm liên quan</h2>
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((product) => <ProductCard key={product.id} product={product} />)}
    </div>
  </section>
}
