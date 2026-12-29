import { useCallback, useEffect, useState } from 'react'
import { accountApi, extractApiError } from '../api/accountApi.js'

function formatTime(isoString) {
  if (!isoString) return 'Chưa có'
  try {
    return new Date(isoString).toLocaleString('vi-VN')
  } catch {
    return isoString
  }
}

export default function ActiveSessionsPanel() {
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const refreshSessions = useCallback(async () => {
    try {
      const res = await accountApi.listSessions()
      setSessions(res?.data ?? [])
    } catch (err) {
      setError(extractApiError(err, 'Không thể tải danh sách phiên đăng nhập.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const res = await accountApi.listSessions()
        if (!cancelled) {
          setSessions(res?.data ?? [])
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, 'Không thể tải danh sách phiên đăng nhập.'))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [])

  const handleRevoke = async (sessionId) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await accountApi.revokeSession(sessionId)
      setNotice('Đã thu hồi phiên đăng nhập.')
      await refreshSessions()
    } catch (err) {
      setError(extractApiError(err, 'Không thể thu hồi phiên đăng nhập.'))
    } finally {
      setBusy(false)
    }
  }

  const handleRevokeOthers = async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await accountApi.revokeOtherSessions()
      const count = res?.data?.revoked_count ?? 0
      setNotice(`Đã đăng xuất ${count} thiết bị khác.`)
      await refreshSessions()
    } catch (err) {
      setError(extractApiError(err, 'Không thể đăng xuất các thiết bị khác.'))
    } finally {
      setBusy(false)
    }
  }

  const hasOtherSessions = sessions.some((s) => !s.is_current)

  return (
    <div className="stack">
      <div className="account-links">
        <div>
          <h3>Phiên đăng nhập đang hoạt động</h3>
          <p className="muted">Quản lý các thiết bị đang giữ token truy cập tài khoản của bạn.</p>
        </div>
        {hasOtherSessions && (
          <button
            type="button"
            className="btn btn--danger"
            disabled={busy}
            onClick={() => void handleRevokeOthers()}
          >
            Đăng xuất tất cả thiết bị khác
          </button>
        )}
      </div>

      {notice && <div className="account-alert account-alert--success">{notice}</div>}
      {error && <div className="account-alert account-alert--error">{error}</div>}

      {loading ? (
        <p className="muted">Đang tải danh sách phiên...</p>
      ) : sessions.length === 0 ? (
        <p className="muted">Không có phiên đăng nhập nào.</p>
      ) : (
        <div className="address-grid">
          {sessions.map((session) => (
            <article
              key={session.id}
              className={`address-card ${session.is_current ? 'address-card--default' : ''}`}
            >
              <div className="account-links">
                <strong>{session.name}</strong>
                {session.is_current && <span className="badge">Thiết bị hiện tại</span>}
              </div>
              <p className="muted">Đăng nhập lúc: {formatTime(session.created_at)}</p>
              <p className="muted">Dùng gần nhất: {formatTime(session.last_used_at)}</p>
              {!session.is_current && (
                <div className="address-actions">
                  <button
                    type="button"
                    className="btn btn--danger"
                    disabled={busy}
                    onClick={() => void handleRevoke(session.id)}
                  >
                    Thu hồi phiên
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
