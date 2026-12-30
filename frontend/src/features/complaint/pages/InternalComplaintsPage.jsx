import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertTriangle, Check, CheckCircle2, MessageSquareWarning, Send, UserPlus } from 'lucide-react'
import { useAuthStore } from '../../../store/authStore.js'
import PortalShell from '../../promo/components/PortalShell.jsx'
import { complaintService } from '../complaintService.js'

const STATUS_LABELS = {
  new: 'Mới',
  received: 'Đã nhận',
  processing: 'Đang xử lý',
  escalated: 'Đã leo thang',
  resolved: 'Đã giải quyết',
  rejected: 'Từ chối',
}

export default function InternalComplaintsPage() {
  const { id: routeId } = useParams()
  const role = useAuthStore((s) => s.role)
  const isManager = role === 'manager'

  const [complaints, setComplaints] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const [assignUserId, setAssignUserId] = useState('')
  const [replyText, setReplyText] = useState('')
  const [escalateNote, setEscalateNote] = useState('')
  const [resolveStatus, setResolveStatus] = useState('resolved')
  const [resolutionText, setResolutionText] = useState('')

  useEffect(() => {
    let cancelled = false
    complaintService
      .listInternal({ status: statusFilter })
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
  }, [statusFilter, refreshKey])

  useEffect(() => {
    if (!routeId) return
    let cancelled = false
    complaintService
      .showInternal(routeId)
      .then((data) => {
        if (!cancelled) setSelected(data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [routeId])

  const showNotice = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3000)
  }

  const reload = () => setRefreshKey((k) => k + 1)

  const openDetail = async (id) => {
    try {
      const detail = await complaintService.showInternal(id)
      setSelected(detail)
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải chi tiết khiếu nại.')
    }
  }

  const handleAssign = async (event) => {
    event.preventDefault()
    if (!selected || !assignUserId) return
    try {
      const updated = await complaintService.assign(selected.id, assignUserId)
      setSelected(updated)
      setAssignUserId('')
      showNotice('Đã phân công nhân viên xử lý.')
      reload()
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể phân công.')
    }
  }

  const handleStatusChange = async (newStatus) => {
    if (!selected) return
    try {
      const updated = await complaintService.updateStatus(selected.id, newStatus)
      setSelected(updated)
      showNotice(`Đã chuyển trạng thái sang "${STATUS_LABELS[newStatus] || newStatus}".`)
      reload()
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể cập nhật trạng thái.')
    }
  }

  const handleSendMessage = async (event) => {
    event.preventDefault()
    if (!selected || !replyText.trim()) return
    try {
      await complaintService.sendInternalMessage(selected.id, replyText.trim())
      setReplyText('')
      await openDetail(selected.id)
      showNotice('Đã gửi phản hồi cho khách hàng.')
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể gửi phản hồi.')
    }
  }

  const handleEscalate = async () => {
    if (!selected) return
    try {
      const updated = await complaintService.escalate(selected.id, null, escalateNote)
      setSelected(updated)
      setEscalateNote('')
      showNotice('Đã leo thang khiếu nại lên Manager.')
      reload()
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể leo thang khiếu nại.')
    }
  }

  const handleResolve = async (event) => {
    event.preventDefault()
    if (!selected || !resolutionText.trim()) return
    try {
      const updated = await complaintService.resolve(selected.id, resolveStatus, resolutionText.trim())
      setSelected(updated)
      setResolutionText('')
      showNotice('Đã kết thúc xử lý khiếu nại.')
      reload()
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể kết luận khiếu nại.')
    }
  }

  return (
    <PortalShell
      title="Xử lý Khiếu nại khách hàng"
      subtitle="Tiếp nhận, phân công, trao đổi, leo thang và kết luận khiếu nại"
    >
      {notice && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <Check className="size-4" />
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.35fr]">
        <section className="overflow-hidden rounded-2xl border bg-white">
          <div className="flex items-center justify-between border-b p-4">
            <h2 className="font-semibold">Danh sách khiếu nại</h2>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-xl border bg-white px-3 text-xs outline-none"
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <p className="p-6 text-sm text-muted-foreground">Đang tải...</p>
          ) : complaints.length === 0 ? (
            <div className="p-10 text-center">
              <MessageSquareWarning className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-2 text-sm text-muted-foreground">Không có khiếu nại nào.</p>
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
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-primary">{item.code}</span>
                    <span className="rounded-full bg-muted px-2.5 py-0.5 font-medium">
                      {STATUS_LABELS[item.status] || item.status}
                    </span>
                  </div>
                  <p className="mt-1.5 font-medium">{item.subject}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Khách #{item.user_id} {item.assigned_to ? `· NV #${item.assigned_to}` : ''}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border bg-white p-6">
          {!selected ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Chọn một khiếu nại bên trái để xem chi tiết và xử lý.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="border-b pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-primary">
                    {selected.code} · Đơn #{selected.order_id || '—'}
                  </span>
                  <span className="rounded-full bg-secondary px-3 py-0.5 text-xs font-semibold text-primary">
                    {STATUS_LABELS[selected.status] || selected.status}
                  </span>
                </div>
                <h2 className="mt-2 text-lg font-semibold">{selected.subject}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{selected.description}</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border p-3.5">
                  <p className="text-xs font-semibold text-muted-foreground">Chuyển trạng thái</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {['received', 'processing'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void handleStatusChange(st)}
                        className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                      >
                        {STATUS_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>

                {isManager && (
                  <form onSubmit={handleAssign} className="rounded-xl border p-3.5">
                    <p className="text-xs font-semibold text-muted-foreground">Phân công Staff (ID)</p>
                    <div className="mt-2 flex gap-2">
                      <input
                        type="number"
                        min={1}
                        required
                        value={assignUserId}
                        onChange={(e) => setAssignUserId(e.target.value)}
                        placeholder="ID nhân viên"
                        className="h-8 w-full rounded-lg border px-2.5 text-xs outline-none"
                      />
                      <button
                        type="submit"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#102d24] px-3 text-xs font-semibold text-white"
                      >
                        <UserPlus className="size-3.5" />
                        Gán
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="rounded-xl border p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Trao đổi với khách hàng
                </h3>
                <div className="mt-2 max-h-48 space-y-2 overflow-y-auto">
                  {selected.messages?.map((m) => (
                    <div key={m.id} className="rounded-lg bg-muted/40 p-2.5 text-xs">
                      <p className="font-semibold">User #{m.sender_id}</p>
                      <p className="mt-0.5 text-sm">{m.content}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSendMessage} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Phản hồi khách hàng..."
                    className="h-9 flex-1 rounded-lg border px-3 text-sm outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#102d24] px-3.5 text-xs font-semibold text-white"
                  >
                    <Send className="size-3.5" />
                    Gửi
                  </button>
                </form>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border p-4">
                  <p className="text-xs font-semibold text-muted-foreground">Leo thang Manager</p>
                  <input
                    type="text"
                    value={escalateNote}
                    onChange={(e) => setEscalateNote(e.target.value)}
                    placeholder="Ghi chú leo thang..."
                    className="mt-2 h-9 w-full rounded-lg border px-3 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleEscalate()}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700"
                  >
                    <AlertTriangle className="size-3.5" />
                    Leo thang
                  </button>
                </div>

                <form onSubmit={handleResolve} className="rounded-xl border p-4">
                  <p className="text-xs font-semibold text-muted-foreground">Kết luận xử lý</p>
                  <select
                    value={resolveStatus}
                    onChange={(e) => setResolveStatus(e.target.value)}
                    className="mt-2 h-9 w-full rounded-lg border bg-white px-2.5 text-xs outline-none"
                  >
                    <option value="resolved">Đã giải quyết (resolved)</option>
                    <option value="rejected">Từ chối (rejected)</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={resolutionText}
                    onChange={(e) => setResolutionText(e.target.value)}
                    placeholder="Nội dung kết luận..."
                    className="mt-2 h-9 w-full rounded-lg border px-3 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <CheckCircle2 className="size-3.5" />
                    Kết luận
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      </div>
    </PortalShell>
  )
}

