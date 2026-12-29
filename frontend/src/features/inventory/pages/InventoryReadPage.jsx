import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowDownUp, Package, RefreshCw, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState } from '../../../components/AsyncState.jsx'
import { Button } from '../../../components/ui/button.jsx'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog.jsx'
import { WarehouseService } from '../WarehouseService.js'
import WarehouseDocumentsPanel from './WarehouseDocumentsPanel.jsx'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value || 0)

const movementLabels = {
  receipt: 'Nhập kho',
  issue: 'Xuất kho',
  adjustment: 'Điều chỉnh',
  reserve: 'Giữ hàng cho đơn',
  release: 'Hoàn giữ hàng',
  deduct: 'Trừ kho theo đơn',
  restore: 'Hoàn kho theo đơn',
}

const movementQuantity = (item) => {
  if (item.type === 'issue' || item.type === 'deduct') return -Math.abs(item.quantity)
  if (item.type === 'adjustment') {
    const matchingItem = item.document?.items?.find((documentItem) => documentItem.variant_id === item.variant_id)
    if (matchingItem?.delta !== undefined) return matchingItem.delta
  }
  return Math.abs(item.quantity)
}

const formatDate = (value) =>
  value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—'

export default function InventoryReadPage({ role }) {
  const [activeView, setActiveView] = useState('stock')
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [query, setQuery] = useState('')
  const [lowStock, setLowStock] = useState(false)
  const [threshold, setThreshold] = useState(5)
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedRow, setSelectedRow] = useState(null)
  const [movements, setMovements] = useState([])
  const [movementMeta, setMovementMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [movementLoading, setMovementLoading] = useState(false)
  const [movementError, setMovementError] = useState('')
  const [movementPage, setMovementPage] = useState(1)

  useEffect(() => {
    let active = true
    WarehouseService.listStock({ query, lowStock, threshold, page, perPage: 20 }).then(
      (result) => {
        if (!active) return
        setRows(result.items)
        setMeta(result.meta)
        setError('')
      },
      (requestError) => {
        if (!active) return
        setError(requestError.response?.data?.message || requestError.message || 'Không thể tải dữ liệu kho.')
      },
    ).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [query, lowStock, threshold, page, reloadKey])

  useEffect(() => {
    if (!selectedRow) return
    let active = true
    WarehouseService.listMovements(selectedRow.variant_id, { page: movementPage, perPage: 20 }).then(
      (result) => {
        if (!active) return
        setMovements(result.items)
        setMovementMeta(result.meta)
        setMovementError('')
      },
      (requestError) => {
        if (!active) return
        setMovementError(requestError.response?.data?.message || requestError.message || 'Không thể tải lịch sử biến động.')
      },
    ).finally(() => {
      if (active) setMovementLoading(false)
    })
    return () => { active = false }
  }, [selectedRow, movementPage])

  const refresh = () => {
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const changeFilters = (callback) => {
    setLoading(true)
    setPage(1)
    callback()
  }

  const openMovements = (row) => {
    setSelectedRow(row)
    setMovements([])
    setMovementPage(1)
    setMovementLoading(true)
    setMovementError('')
  }

  const movePage = (nextPage) => {
    setMovementLoading(true)
    setMovementPage(nextPage)
  }

  return (
    <main className="min-h-screen bg-muted/40">
      <header className="border-b bg-background px-5 py-4 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <Link to={`/${role}/dashboard`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" /> Về dashboard
            </Link>
            <h1 className="mt-2 text-2xl font-semibold">Quản lý kho</h1>
            <p className="mt-1 text-sm text-muted-foreground">Theo dõi tồn kho, hàng sắp hết và lịch sử biến động.</p>
          </div>
          <Button variant="outline" onClick={refresh} disabled={loading}>
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Tải lại
          </Button>
        </div>
      </header>

      <section className="mx-auto max-w-7xl space-y-5 p-5 sm:p-8">
        <div className="flex gap-2 border-b pb-3">
          <Button variant={activeView === 'stock' ? 'default' : 'outline'} onClick={() => setActiveView('stock')}>Tồn kho</Button>
          <Button variant={activeView === 'documents' ? 'default' : 'outline'} onClick={() => setActiveView('documents')}>Phiếu kho & duyệt</Button>
        </div>
        {activeView === 'documents' ? (
          <WarehouseDocumentsPanel role={role} rows={rows} onStockChanged={refresh} />
        ) : <>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-background p-4">
          <div className="flex min-w-56 flex-1 items-center gap-2 rounded-lg border px-3">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => changeFilters(() => setQuery(event.target.value))}
              placeholder="Tìm tên xe hoặc SKU"
              className="h-10 w-full bg-transparent text-sm outline-none"
            />
          </div>
          <Button
            variant={lowStock ? 'default' : 'outline'}
            onClick={() => changeFilters(() => setLowStock((value) => !value))}
          >
            <Package className="size-4" /> {lowStock ? 'Đang xem hàng sắp hết' : 'Hàng sắp hết'}
          </Button>
          {lowStock && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Ngưỡng còn
              <input
                type="number"
                min="0"
                value={threshold}
                onChange={(event) => changeFilters(() => setThreshold(Math.max(0, Number(event.target.value))))}
                className="h-10 w-20 rounded-lg border bg-background px-3 text-foreground"
              />
            </label>
          )}
        </div>

        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{loading ? 'Đang tải…' : `${meta.total ?? rows.length} biến thể trong kho`}</span>
          {lowStock && <span className="inline-flex items-center gap-1"><ArrowDownUp className="size-4" /> Sắp xếp theo số lượng khả dụng</span>}
        </div>

        {loading ? <LoadingState message="Đang tải tồn kho…" /> : error ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Package}
            title={lowStock ? 'Không có mặt hàng sắp hết' : 'Chưa có dữ liệu tồn kho'}
            description={lowStock ? 'Các mặt hàng hiện đều cao hơn ngưỡng cảnh báo.' : 'Tồn kho sẽ hiển thị ở đây khi có biến thể sản phẩm.'}
          />
        ) : (
          <div className="overflow-hidden rounded-xl border bg-background">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Sản phẩm / SKU</th>
                    <th className="px-4 py-3">Biến thể</th>
                    <th className="px-4 py-3">Tồn thực</th>
                    <th className="px-4 py-3">Đang giữ</th>
                    <th className="px-4 py-3">Khả dụng</th>
                    <th className="px-4 py-3">Giá bán</th>
                    <th className="px-4 py-3 text-right">Lịch sử</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/30">
                      <td className="px-4 py-4">
                        <div className="font-medium">{row.product?.name || 'Sản phẩm'}</div>
                        <div className="mt-1 text-xs text-muted-foreground">{row.sku || `VAR-${row.variant_id}`}</div>
                      </td>
                      <td className="px-4 py-4 text-muted-foreground">
                        {[row.variant?.frame_size, row.variant?.color].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-4 py-4">{row.on_hand ?? 0}</td>
                      <td className="px-4 py-4">{row.reserved ?? 0}</td>
                      <td className="px-4 py-4">
                        <span className={(row.available ?? 0) <= threshold ? 'font-semibold text-destructive' : 'font-semibold text-emerald-700'}>
                          {row.available ?? 0}
                        </span>
                      </td>
                      <td className="px-4 py-4">{money(row.variant?.sale_price ?? row.variant?.price)}</td>
                      <td className="px-4 py-4 text-right">
                        <Button variant="outline" size="sm" onClick={() => openMovements(row)}>Xem biến động</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="flex items-center justify-between border-t px-4 py-3 text-sm">
              <span className="text-muted-foreground">Trang {meta.current_page ?? page} / {meta.last_page ?? 1}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1) }}>Trước</Button>
                <Button variant="outline" size="sm" disabled={page >= (meta.last_page ?? 1)} onClick={() => { setLoading(true); setPage((value) => value + 1) }}>Tiếp</Button>
              </div>
            </footer>
          </div>
        )}
        </>}
      </section>

      <Dialog open={Boolean(selectedRow)} onOpenChange={(open) => { if (!open) setSelectedRow(null) }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Lịch sử biến động kho</DialogTitle>
            <DialogDescription>
              {selectedRow?.product?.name} · {selectedRow?.sku || `VAR-${selectedRow?.variant_id}`}
            </DialogDescription>
          </DialogHeader>
          {movementLoading ? <LoadingState message="Đang tải lịch sử…" /> : movementError ? (
            <ErrorState message={movementError} onRetry={() => movePage(movementPage)} />
          ) : movements.length === 0 ? (
            <EmptyState title="Chưa có biến động" description="Các lần nhập, xuất, điều chỉnh và xử lý đơn sẽ được ghi nhận tại đây." />
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead className="bg-muted/60 text-xs text-muted-foreground">
                    <tr><th className="px-3 py-2">Thời gian</th><th className="px-3 py-2">Loại</th><th className="px-3 py-2">Thay đổi</th><th className="px-3 py-2">Tồn trước → sau</th><th className="px-3 py-2">Ghi chú</th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {movements.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-3">{formatDate(item.created_at)}</td>
                        <td className="px-3 py-3">{movementLabels[item.type] || item.type}</td>
                        <td className="px-3 py-3 font-medium">{movementQuantity(item) > 0 ? '+' : ''}{movementQuantity(item)}</td>
                        <td className="px-3 py-3">{item.on_hand_before} → {item.on_hand_after}</td>
                        <td className="px-3 py-3 text-muted-foreground">{item.reason || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{movementMeta.total ?? movements.length} biến động</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={movementPage <= 1} onClick={() => movePage(movementPage - 1)}>Trước</Button>
                  <Button variant="outline" size="sm" disabled={movementPage >= (movementMeta.last_page ?? 1)} onClick={() => movePage(movementPage + 1)}>Tiếp</Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </main>
  )
}
