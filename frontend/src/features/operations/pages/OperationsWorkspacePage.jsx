import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Package, RefreshCw, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState } from '../../../components/AsyncState.jsx'
import { products } from '../../../data/products.js'
import { InventoryService } from '../../inventory/InventoryService.js'
import { mockRepository } from '../../../services/mock/repository.js'
import StaffOrdersPage from './StaffOrdersPage.jsx'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value || 0)

function InventoryWorkspacePage({ resource, role }) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [busyId, setBusyId] = useState('')
  const isInventory = resource === 'inventory'
  const dashboardPath = `/${role}/dashboard`

  const fetchRows = useCallback(async () => {
    if (isInventory) {
      return Promise.all(products.map(async (product) => {
        const stock = await InventoryService.getStock(product.id)
        return { ...product, available: stock.available, reserved: stock.reserved }
      }))
    }
    return mockRepository.getOrders()
  }, [isInventory])

  useEffect(() => {
    let active = true
    fetchRows().then(
      (nextRows) => {
        if (!active) return
        setRows(nextRows)
        setError('')
        setLoading(false)
      },
      (err) => {
        if (!active) return
        setError(err.response?.data?.message || err.message || 'Kh\u00f4ng th\u1ec3 t\u1ea3i d\u1eef li\u1ec7u.')
        setLoading(false)
      },
    )
    return () => { active = false }
  }, [fetchRows, reloadKey])

  const reload = () => {
    setLoading(true)
    setError('')
    setReloadKey((key) => key + 1)
  }

  const updateOrder = async (order, status) => {
    setBusyId(order.id)
    try {
      mockRepository.updateOrderStatus(order.id, status)
      reload()
    } catch (err) {
      setError(err.message || 'Kh\u00f4ng th\u1ec3 c\u1eadp nh\u1eadt \u0111\u01a1n h\u00e0ng.')
    } finally {
      setBusyId('')
    }
  }

  const adjustStock = async (product) => {
    const delta = Number(window.prompt(`S\u1ed1 l\u01b0\u1ee3ng \u0111i\u1ec1u ch\u1ec9nh cho ${product.name}:`, '1'))
    if (!Number.isInteger(delta) || delta === 0) return
    setBusyId(product.id)
    try {
      await InventoryService.adjust(product.id, delta, '\u0110i\u1ec1u ch\u1ec9nh t\u1eeb portal demo')
      reload()
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Kh\u00f4ng th\u1ec3 \u0111i\u1ec1u ch\u1ec9nh t\u1ed3n kho.')
    } finally {
      setBusyId('')
    }
  }

  const visibleRows = rows.filter((row) =>
    JSON.stringify(row).toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <div className="min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b bg-white px-5 py-4 sm:px-8">
        <div>
          <Link to={dashboardPath} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
            <ArrowLeft className="size-4" /> {'V\u1ec1 dashboard'}
          </Link>
          <h1 className="mt-2 text-xl font-semibold">{isInventory ? 'Qu\u1ea3n l\u00fd kho' : 'Qu\u1ea3n l\u00fd \u0111\u01a1n h\u00e0ng'}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{isInventory ? 'T\u1ed3n kho v\u00e0 s\u1ed1 l\u01b0\u1ee3ng \u0111ang \u0111\u01b0\u1ee3c \u0111\u1eb7t gi\u1eef' : 'Theo d\u00f5i v\u00e0 c\u1eadp nh\u1eadt \u0111\u01a1n h\u00e0ng demo'}</p>
        </div>
        <button onClick={reload} className="inline-flex h-10 items-center gap-2 rounded-lg border bg-white px-3 text-sm font-medium">
          <RefreshCw className="size-4" />{'T\u1ea3i l\u1ea1i'}
        </button>
      </header>

      <div className="mx-auto min-w-0 max-w-7xl space-y-5 py-4 sm:py-6">
        <label className="flex items-center gap-2 rounded-xl border bg-white px-3">
          <Search className="size-4 text-muted-foreground" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="T\u00ecm theo m\u00e3, t\u00ean xe ho\u1eb7c tr\u1ea1ng th\u00e1i" className="h-11 w-full text-sm outline-none" />
        </label>
        {loading ? <LoadingState message={isInventory ? '\u0110ang t\u1ea3i t\u1ed3n kho...' : '\u0110ang t\u1ea3i \u0111\u01a1n h\u00e0ng...'} /> : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : visibleRows.length === 0 ? (
          <EmptyState icon={Package} title={isInventory ? 'Kh\u00f4ng c\u00f3 d\u1eef li\u1ec7u kho' : 'Ch\u01b0a c\u00f3 \u0111\u01a1n h\u00e0ng'} description="D\u1eef li\u1ec7u s\u1ebd hi\u1ec3n th\u1ecb t\u1ea1i \u0111\u00e2y khi c\u00f3 b\u1ea3n ghi ph\u00f9 h\u1ee3p." />
        ) : (
          <div className="overflow-hidden rounded-2xl border bg-white">
            <div role="region" aria-label="Bảng dữ liệu" tabIndex={0} className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3">{isInventory ? 'S\u1ea3n ph\u1ea9m' : 'M\u00e3 \u0111\u01a1n'}</th>
                    <th className="px-5 py-3">{isInventory ? 'Th\u01b0\u01a1ng hi\u1ec7u' : 'Kh\u00e1ch h\u00e0ng'}</th>
                    <th className="px-5 py-3">{isInventory ? 'C\u00f3 th\u1ec3 b\u00e1n' : 'T\u1ed5ng ti\u1ec1n'}</th>
                    <th className="px-5 py-3">{isInventory ? '\u0110ang gi\u1eef' : 'Tr\u1ea1ng th\u00e1i'}</th>
                    <th className="px-5 py-3 text-right">{'Thao t\u00e1c'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visibleRows.map((row) => (
                    <tr key={row.id}>
                      <td className="px-5 py-4 font-medium">{isInventory ? row.name : row.id}</td>
                      <td className="px-5 py-4 text-muted-foreground">{isInventory ? row.brand : (row.customer?.full_name || row.customer?.name || 'Kh\u00e1ch l\u1ebb')}</td>
                      <td className="px-5 py-4">{isInventory ? row.available : money(row.total)}</td>
                      <td className="px-5 py-4">{isInventory ? row.reserved : (row.status || 'Ch\u1edd x\u1eed l\u00fd')}</td>
                      <td className="px-5 py-4 text-right">
                        {isInventory ? (
                          <button disabled={busyId === row.id} onClick={() => adjustStock(row)} className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-50">{'\u0110i\u1ec1u ch\u1ec9nh kho'}</button>
                        ) : (
                          <div className="inline-flex gap-2">
                            <button disabled={busyId === row.id} onClick={() => updateOrder(row, 'confirmed')} className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-50">{'\u0058\u00e1c nh\u1eadn'}</button>
                            {role === 'manager' && <button disabled={busyId === row.id} onClick={() => updateOrder(row, 'approved')} className="rounded-lg bg-primary px-3 py-1.5 text-xs text-white disabled:opacity-50">{'Duy\u1ec7t'}</button>}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="border-t px-5 py-3 text-xs text-muted-foreground">{visibleRows.length} {'b\u1ea3n ghi'}</footer>
          </div>
        )}
      </div>
    </div>
  )
}

export default function OperationsWorkspacePage({ resource, role }) {
  if (resource === 'orders') return <StaffOrdersPage role={role} />
  return <InventoryWorkspacePage resource={resource} role={role} />
}
