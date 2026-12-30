import { create } from 'zustand'
import { COMPARE_LIMIT, COMPARE_STORAGE_KEY, compareItem, normalizeCompareItems } from './compareUtils.js'

function readItems() {
  try {
    return normalizeCompareItems(JSON.parse(window.localStorage.getItem(COMPARE_STORAGE_KEY)))
  } catch {
    return []
  }
}

function saveItems(items) {
  try {
    window.localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(items))
  } catch {
    // The in-memory selection still works when browser storage is unavailable.
  }
}

export const useCompareStore = create((set, get) => {
  function update(items) {
    saveItems(items)
    set({ items })
  }
  return {
    items: readItems(),
    addProduct(product) {
      const item = compareItem(product)
      if (!item) return 'invalid'
      const { items } = get()
      if (items.some((entry) => entry.id === item.id || entry.slug === item.slug)) return 'exists'
      if (items.length >= COMPARE_LIMIT) return 'full'
      update([...items, item])
      return 'added'
    },
    removeProduct(id) { update(get().items.filter((item) => item.id !== String(id))) },
    clear() { update([]) },
  }
})

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === COMPARE_STORAGE_KEY || event.key === null) useCompareStore.setState({ items: readItems() })
  })
}
