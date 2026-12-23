import { useState } from 'react'
import { Bike } from 'lucide-react'
import { productGallery } from '../../services/api/catalogFilters.js'

export default function ProductGallery({ product, variant }) {
  const images = productGallery(product, variant)
  return <GalleryView key={images.map((image) => image.url).join('|')} images={images} name={product.name} />
}

function GalleryView({ images, name }) {
  const [index, setIndex] = useState(0)
  const [failed, setFailed] = useState(false)
  return <div className="overflow-hidden rounded-3xl bg-white">
    {images[index] && !failed
      ? <img src={images[index].url} alt={name} onError={() => setFailed(true)} className="aspect-[4/3] w-full object-cover" />
      : <div className="grid aspect-[4/3] place-items-center bg-muted text-muted-foreground"><Bike className="size-12" aria-label="Chưa có ảnh" /></div>}
    {images.length > 1 && <div className="grid grid-cols-4 gap-3 p-3">
      {images.map((image, i) => <button key={image.url} onClick={() => { setIndex(i); setFailed(false) }}
        aria-label={'Xem ảnh ' + (i + 1)} aria-pressed={i === index}
        className={'overflow-hidden rounded-xl border-2 ' + (i === index ? 'border-primary' : 'border-transparent')}>
        <img src={image.url} alt="" className="aspect-[4/3] w-full object-cover" />
      </button>)}
    </div>}
  </div>
}
