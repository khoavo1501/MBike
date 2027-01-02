import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, MessageSquareWarning, Plus, Send, X } from 'lucide-react'
import { complaintService } from '../complaintService.js'

const STATUS_LABELS = {
  new: 'Mới',
  received: 'Đã nhận',
  processing: 'Đang xử lý',
  escalated: 'Đã leo thang',
  resolved: 'Đã giải quyết',
  rejected: 'Từ chối',
}

const STATUS_COLORS = {
  new: 'bg-sky-50 text-sky-700',
  received: 'bg-indigo-50 text-indigo-700',
  processing: 'bg-amber-50 text-amber-700',
  escalated: 'bg-purple-50 text-purple-700',
  resolved: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-red-50 text-red-700',
}

export default function CustomerComplaintsPage() {
  const { id: routeId } = useParams()
  const [complaints, setComplaints] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({ order_id: '', subject: '', description: '' })
  const [saving, setSaving] = useState(false)

  const [replyText, setReplyText] = useState('')
  const [sendingMsg, setSendingMsg] = useState(false)

  useEffect(() => {
    let cancelled = false
    complaintService
      .listMy()
      .then((res) => {
        if (!cancelled) {
          setComplaints(res.items)
          setError('')
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Không thể tải danh sách khiếu nại.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  useEffect(() => {
    if (!routeId) return
    let cancelled = false
    complaintService
      .showMy(routeId)
      .then((data) => {
        if (!cancelled) setSelected(data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [routeId])

  const openDetail = async (id) => {
    try {
      const detail = await complaintService.showMy(id)
      setSelected(detail)
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải chi tiết khiếu nại.')
    }
  }

  const handleCreate = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const created = await complaintService.create({
        order_id: form.order_id ? Number(form.order_id) : null,
        subject: form.subject.trim(),
        description: form.description.trim(),
      })
      setShowCreate(false)
      setForm({ order_id: '', subject: '', description: '' })
      setRefreshKey((k) => k + 1)
      await openDetail(created.id)
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể gửi khiếu nại.')
    } finally {
      setSaving(false)
    }
  }

  const handleSendMessage = async (event) => {
    event.preventDefault()
    if (!selected || !replyText.trim()) return
    setSendingMsg(true)
    try {
      await complaintService.sendMyMessage(selected.id, replyText.trim())
      setReplyText('')
      await openDetail(selected.id)
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể gửi tin nhắn.')
    } finally {
      setSendingMsg(false)
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/account"
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="size-4" />
            Quay lại tài khoản
          </Link>
          <h1 className="text-2xl font-semibold">Khiếu nại của tôi</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Gửi yêu cầu hỗ trợ đơn hàng và theo dõi tiến trình xử lý từ MBike.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#102d24] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#184436]"
        >
          <Plus className="size-4" />
          Gửi khiếu nại mới
        </button>
      </div>

      {error && (
        <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showCreate && (
        <section className="mt-6 rounded-2xl border bg-white p-6">
          <div className="flex items-center justify-between border-b pb-3">
            <h2 className="font-semibold">Tạo khiếu nại mới</h2>
            <button type="button" onClick={() => setShowCreate(false)} aria-label="Đóng">
              <X className="size-4 text-muted-foreground" />
            </button>
          </div>

          <form onSubmit={handleCreate} className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium">Tiêu đề *</label>
              <input
                type="text"
                required
                value={form.subject}
                onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                placeholder="VD: Thiếu phụ kiện / Xe trầy khi giao"
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Mã đơn hàng (nếu có)</label>
              <input
                type="number"
                value={form.order_id}
                onChange={(e) => setForm((p) => ({ ...p, order_id: e.target.value }))}
                placeholder="VD: 101"
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium">Mô tả chi tiết *</label>
              <textarea
                required
                rows={4}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Mô tả rõ tình trạng gặp phải..."
                className="mt-1.5 w-full rounded-xl border p-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div className="sm:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-xl border px-4 py-2 text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#102d24] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {saving ? 'Đang gửi...' : 'Gửi khiếu nại'}
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <section className="overflow-hidden rounded-2xl border bg-white">
          <div className="border-b px-5 py-4">
            <h2 className="font-semibold">Danh sách khiếu nại</h2>
          </div>

          {loading ? (
            <p className="p-6 text-sm text-muted-foreground">Đang tải...</p>
          ) : complaints.length === 0 ? (
            <div className="p-10 text-center">
              <MessageSquareWarning className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 text-sm font-semibold">Bạn chưa có khiếu nại nào</p>
            </div>
          ) : (
            <div className="divide-y">
              {complaints.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void openDetail(item.id)}
                  className={`block w-full p-4 text-left transition hover:bg-muted/40 ${
                    selected?.id === item.id ? 'bg-secondary/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-primary">{item.code}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        STATUS_COLORS[item.status] || 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {STATUS_LABELS[item.status] || item.status}
                    </span>
                  </div>
                  <p className="mt-1.5 font-medium text-foreground">{item.subject}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {item.description}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border bg-white p-6">
          {!selected ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Chọn một khiếu nại bên trái để xem chi tiết và trao đổi.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="border-b pb-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-primary">{selected.code}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      STATUS_COLORS[selected.status] || 'bg-muted'
                    }`}
                  >
                    {STATUS_LABELS[selected.status] || selected.status}
                  </span>
                </div>
                <h2 className="mt-2 text-lg font-semibold">{selected.subject}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{selected.description}</p>
                {selected.resolution && (
                  <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
                    <span className="font-semibold">Kết luận xử lý: </span>
                    {selected.resolution}
                  </div>
                )}
              </div>

              {selected.actions?.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Tiến trình xử lý
                  </h3>
                  <div className="mt-2 space-y-2">
                    {selected.actions.map((act) => (
                      <div key={act.id} className="rounded-lg bg-muted/40 px-3 py-2 text-xs">
                        <span className="font-semibold">
                          {STATUS_LABELS[act.to_status] || act.to_status}
                        </span>
                        {act.note && <span className="text-muted-foreground"> — {act.note}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Trao đổi
                </h3>
                <div className="mt-2 max-h-60 space-y-2 overflow-y-auto">
                  {selected.messages?.length ? (
                    selected.messages.map((msg) => (
                      <div key={msg.id} className="rounded-xl border bg-muted/20 p-3 text-sm">
                        <p>{msg.content}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {msg.created_at ? new Date(msg.created_at).toLocaleString('vi-VN') : ''}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground">Chưa có tin nhắn trao đổi.</p>
                  )}
                </div>

                <form onSubmit={handleSendMessage} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Nhập tin nhắn bổ sung..."
                    className="h-10 flex-1 rounded-xl border px-3 text-sm outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    disabled={sendingMsg}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#102d24] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    <Send className="size-4" />
                    Gửi
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

