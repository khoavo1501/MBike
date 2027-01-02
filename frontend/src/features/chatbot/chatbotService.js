import client from '../../api/client.js'
import { useAuthStore } from '../../store/authStore.js'

const STORAGE_KEY = 'mbike.chat.session'
const HISTORY_KEY = 'mbike.chat.sessions'
const HISTORY_LIMIT = 20
// Lớn hơn AI_TIMEOUT backend (45s) cộng thời gian tạo embedding câu hỏi để FE không cắt ngang khi máy chủ còn đang xử lý.
const MESSAGE_TIMEOUT = 65000
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')

const formatTime = (value) => {
  const date = value ? new Date(value) : new Date()
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(date)
}

const normalizeHistoryEntry = (raw) => {
  if (!raw || typeof raw.id !== 'number') return null
  return {
    id: raw.id,
    token: typeof raw.token === 'string' && raw.token ? raw.token : null,
    preview: typeof raw.preview === 'string' ? raw.preview : '',
    status: typeof raw.status === 'string' ? raw.status : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  }
}

const readStoredSession = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed.id !== 'number') return null
    return { id: parsed.id, token: typeof parsed.token === 'string' && parsed.token ? parsed.token : null }
  } catch {
    return null
  }
}

const readStoredSessions = () => {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalizeHistoryEntry).filter(Boolean)
  } catch {
    return []
  }
}

const writeStoredSessions = (sessions) => {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(sessions.slice(0, HISTORY_LIMIT)))
  } catch {
    // Bỏ qua khi không truy cập được localStorage.
  }
}

const sortSessions = (sessions) =>
  [...sessions].sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime())

const upsertStoredSession = (session, patch = {}) => {
  if (!session || typeof session.id !== 'number') return
  const list = readStoredSessions()
  const index = list.findIndex((item) => item.id === session.id)
  const existing = index >= 0 ? list[index] : null
  const updated = normalizeHistoryEntry({
    id: session.id,
    token: session.token ?? existing?.token ?? null,
    preview: existing?.preview ?? '',
    status: existing?.status ?? '',
    ...patch,
    updatedAt: patch.updatedAt ?? new Date().toISOString(),
  })
  if (!updated) return
  if (index >= 0) list[index] = updated
  else list.unshift(updated)
  writeStoredSessions(sortSessions(list))
}

const writeStoredSession = (session) => {
  const stored = { id: session.id, token: session.token ?? null }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
  } catch {
    // Trình duyệt chặn localStorage: vẫn dùng phiên trong bộ nhớ của trang hiện tại.
  }
  upsertStoredSession(stored)
}

const clearStoredSession = () => {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Bỏ qua khi không truy cập được localStorage.
  }
}

const removeStoredSession = (sessionId) => {
  const current = readStoredSession()
  if (current && current.id === sessionId) clearStoredSession()
  const list = readStoredSessions().filter((item) => item.id !== sessionId)
  writeStoredSessions(list)
}

const mapHistoryEntry = (raw) => {
  const last = raw?.last_message
  return normalizeHistoryEntry({
    id: raw?.id,
    token: null,
    preview: typeof last?.content === 'string' ? last.content : '',
    status: typeof raw?.status === 'string' ? raw.status : '',
    updatedAt: last?.created_at ?? raw?.created_at ?? null,
  })
}

const sessionHeaders = (session) => (session?.token ? { 'X-Chat-Token': session.token } : {})

const mapReply = (reply) => ({
  id: reply?.id,
  serverId: reply?.id,
  senderType: reply?.sender_type ?? 'bot',
  text: reply?.content ?? '',
  sources: Array.isArray(reply?.sources) ? reply.sources : [],
  unanswered: Boolean(reply?.is_unanswered),
  feedback: reply?.feedback ?? null,
  time: formatTime(reply?.created_at),
})

const mapMessage = (message) => ({
  id: `srv-${message.id}`,
  serverId: message.id,
  role: message.sender_type === 'user' ? 'user' : message.sender_type === 'staff' ? 'staff' : 'assistant',
  senderType: message.sender_type,
  text: message.content ?? '',
  sources: Array.isArray(message.sources) ? message.sources : [],
  unanswered: Boolean(message.is_unanswered),
  feedback: message.feedback ?? null,
  time: formatTime(message.created_at),
})

const normalizeRequestError = (error) => {
  const status = error?.response?.status ?? error?.status
  const payload = error?.response?.data ?? error?.payload
  let message = 'Không thể kết nối trợ lý lúc này. Vui lòng thử lại.'

  if (status === 429) message = 'Bạn gửi tin hơi nhanh, vui lòng thử lại sau ít giây.'
  else if (status === 422) {
    const fieldError = payload?.errors?.content?.[0] || payload?.errors?.reason?.[0] || payload?.errors?.session?.[0]
    message = fieldError || payload?.message || 'Nội dung tin nhắn không hợp lệ.'
  } else if (status === 403) message = 'Phiên chat không còn hợp lệ hoặc bạn không có quyền truy cập.'
  else if (status === 404) message = 'Không tìm thấy phiên chat.'
  else if (status === 409) message = payload?.message || 'Phiên chat đã thay đổi trạng thái, vui lòng thử lại.'
  else if (error?.code === 'ECONNABORTED' || error?.name === 'AbortError') message = 'Trợ lý phản hồi hơi lâu. Bạn vui lòng thử lại.'
  else if (!status) message = 'Không thể kết nối trợ lý lúc này. Vui lòng kiểm tra mạng và thử lại.'

  const normalized = new Error(message)
  normalized.status = status
  normalized.code = error?.code
  normalized.streamed = Boolean(error?.streamed)
  return normalized
}

const parseSseBlock = (block) => {
  let event = 'message'
  const dataLines = []

  for (const rawLine of block.split('\n')) {
    const line = rawLine.replace(/\r$/, '')
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
  }

  if (!dataLines.length) return null

  try {
    return { event, payload: JSON.parse(dataLines.join('\n')) }
  } catch {
    return null
  }
}

const readSseStream = async (response, onEvent) => {
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  const flush = (block) => {
    const parsed = parseSseBlock(block)
    if (parsed) onEvent(parsed.event, parsed.payload)
  }

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
    let index
    while ((index = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, index)
      buffer = buffer.slice(index + 2)
      if (block.trim()) flush(block)
    }
  }

  buffer += decoder.decode().replace(/\r\n/g, '\n')
  if (buffer.trim()) flush(buffer)
}

export const chatbotService = {
  getStoredSession() {
    return readStoredSession()
  },

  getStoredSessions() {
    return sortSessions(readStoredSessions())
  },

  saveCurrentSession(session, patch = {}) {
    if (!session || typeof session.id !== 'number') return
    writeStoredSession({ id: session.id, token: session.token ?? null })
    if (Object.keys(patch).length > 0) upsertStoredSession(session, patch)
  },

  touchSession(session, patch = {}) {
    upsertStoredSession(session, patch)
  },

  removeSession(sessionId) {
    removeStoredSession(sessionId)
  },

  mergeSessions(localSessions, remoteSessions) {
    const merged = new Map()
    for (const item of localSessions || []) {
      const normalized = normalizeHistoryEntry(item)
      if (normalized) merged.set(normalized.id, normalized)
    }
    for (const item of remoteSessions || []) {
      const normalized = normalizeHistoryEntry(item)
      if (!normalized) continue
      const existing = merged.get(normalized.id)
      merged.set(normalized.id, {
        ...(existing || {}),
        ...normalized,
        token: existing?.token ?? normalized.token ?? null,
      })
    }
    return sortSessions([...merged.values()])
  },

  resetSession() {
    clearStoredSession()
  },

  async createSession() {
    try {
      const { data } = await client.post('/chat/sessions', {}, { timeout: 15000 })
      const session = {
        id: data?.data?.id,
        token: data?.data?.token ?? null,
      }
      if (typeof session.id !== 'number') {
        throw new Error('Máy chủ không trả về mã phiên chat.')
      }
      writeStoredSession(session)
      return session
    } catch (error) {
      throw normalizeRequestError(error)
    }
  },

  async ensureSession() {
    return readStoredSession() ?? (await this.createSession())
  },

  async postMessage(session, content) {
    try {
      const { data } = await client.post(
        `/chat/sessions/${session.id}/messages`,
        { content },
        { timeout: MESSAGE_TIMEOUT, headers: sessionHeaders(session) },
      )

      return {
        reply: data?.data?.reply ? mapReply(data.data.reply) : null,
        userMessage: data?.data?.user_message ? mapMessage(data.data.user_message) : null,
      }
    } catch (error) {
      throw normalizeRequestError(error)
    }
  },

  /**
   * Gửi tin nhắn và đọc câu trả lời dạng SSE (user_message → delta* → done).
   * Nếu endpoint stream không khả dụng (404/405/501) hoặc lỗi mạng trước khi stream bắt đầu,
   * tự động chuyển về POST /messages thường.
   */
  async postMessageStream(session, content, handlers = {}) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), MESSAGE_TIMEOUT)
    const headers = {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
      ...sessionHeaders(session),
    }
    const token = useAuthStore.getState().token
    if (token) headers.Authorization = `Bearer ${token}`

    try {
      const response = await fetch(`${API_BASE}/chat/sessions/${session.id}/messages/stream`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ content }),
        signal: controller.signal,
      })

      if (!response.ok || !response.body) {
        let payload = null
        try {
          payload = await response.json()
        } catch {
          // Bỏ qua body không phải JSON.
        }
        const error = new Error(payload?.message || 'Yêu cầu thất bại.')
        error.status = response.status
        error.payload = payload
        throw error
      }

      let userMessage = null
      let reply = null
      let streamedText = ''
      let streamError = null

      await readSseStream(response, (event, payload) => {
        if (event === 'user_message') {
          if (payload?.data?.user_message) {
            userMessage = mapMessage(payload.data.user_message)
            handlers.onUserMessage?.(userMessage)
          }
        } else if (event === 'delta') {
          const delta = typeof payload?.delta === 'string' ? payload.delta : ''
          if (delta) {
            streamedText += delta
            handlers.onDelta?.(delta, streamedText)
          }
        } else if (event === 'done') {
          reply = payload?.data?.reply ? mapReply(payload.data.reply) : null
        } else if (event === 'error') {
          streamError = payload?.message || 'Không thể hoàn tất câu trả lời.'
        }
      })

      if (streamError) {
        const error = new Error(streamError)
        error.streamed = true
        throw error
      }

      return { reply, userMessage, text: streamedText }
    } catch (error) {
      if (error?.name === 'AbortError') {
        const abortError = new Error('Trợ lý phản hồi hơi lâu. Bạn vui lòng thử lại.')
        abortError.code = 'ECONNABORTED'
        throw abortError
      }
      throw error
    } finally {
      clearTimeout(timer)
    }
  },

  async sendMessage({ message }) {
    const content = String(message ?? '').trim()
    if (!content) throw new Error('Bạn vui lòng nhập nội dung cần hỏi.')

    let session = await this.ensureSession()

    try {
      const result = await this.postMessage(session, content)
      return { session, ...result }
    } catch (error) {
      const status = error?.response?.status ?? error?.status
      if (status !== 403 && status !== 404) throw error

      // Phiên cũ không còn hợp lệ (hết hạn/đổi tài khoản/DB reset): tạo phiên mới rồi gửi lại một lần.
      removeStoredSession(session.id)
      session = await this.createSession()
      const result = await this.postMessage(session, content)

      return { session, ...result }
    }
  },

  async sendMessageStream({ message, onDelta, onUserMessage }) {
    const content = String(message ?? '').trim()
    if (!content) throw new Error('Bạn vui lòng nhập nội dung cần hỏi.')

    const send = async (session) => {
      try {
        const result = await this.postMessageStream(session, content, { onDelta, onUserMessage })
        return { session, reply: result.reply, userMessage: result.userMessage, streamed: true }
      } catch (error) {
        const status = error?.status

        if (status === 404 || status === 405 || status === 501) {
          // Endpoint stream chưa có hoặc bị chặn: dùng lại API POST thường.
          const fallback = await this.postMessage(session, content)
          return { session, ...fallback, streamed: false }
        }

        if (status || error?.streamed) {
          throw normalizeRequestError(error)
        }

        // Lỗi mạng trước khi nhận dữ liệu stream: thử POST thường một lần.
        const fallback = await this.postMessage(session, content)
        return { session, ...fallback, streamed: false }
      }
    }

    let session = await this.ensureSession()

    try {
      return await send(session)
    } catch (error) {
      const status = error?.status ?? error?.response?.status
      if (status !== 403 && status !== 404) throw error

      removeStoredSession(session.id)
      session = await this.createSession()
      return await send(session)
    }
  },

  async listSessions({ perPage = 20 } = {}) {
    try {
      const { data } = await client.get('/chat/sessions', {
        params: { per_page: perPage },
        timeout: 15000,
      })

      return Array.isArray(data?.data) ? data.data.map(mapHistoryEntry).filter(Boolean) : []
    } catch (error) {
      throw normalizeRequestError(error)
    }
  },

  async getHistory(session = readStoredSession()) {
    if (!session) return { session: null, messages: [], sessionInfo: null }

    try {
      const { data } = await client.get(`/chat/sessions/${session.id}/messages`, {
        timeout: 15000,
        headers: sessionHeaders(session),
      })

      const messages = Array.isArray(data?.data) ? data.data.map(mapMessage) : []
      return { session, messages }
    } catch (error) {
      const status = error?.response?.status ?? error?.status
      if (status === 403 || status === 404) {
        removeStoredSession(session.id)
        return { session: null, messages: [], sessionInfo: null }
      }
      throw error?.status ? error : normalizeRequestError(error)
    }
  },

  /**
   * Lấy trạng thái phiên hiện tại (bot/waiting_staff/with_staff/closed).
   * Trả về null nếu không có phiên hoặc phiên không còn hợp lệ.
   */
  async getSession(session = readStoredSession()) {
    if (!session) return null

    try {
      const { data } = await client.get(`/chat/sessions/${session.id}`, {
        timeout: 15000,
        headers: sessionHeaders(session),
      })

      this.touchSession(session, { status: data?.data?.status })
      return { session, sessionInfo: data?.data ?? null }
    } catch (error) {
      const status = error?.response?.status ?? error?.status
      if (status === 403 || status === 404) {
        removeStoredSession(session.id)
        return null
      }
      throw normalizeRequestError(error)
    }
  },

  async fetchMessages(session = readStoredSession()) {
    if (!session) return []

    try {
      const { data } = await client.get(`/chat/sessions/${session.id}/messages`, {
        timeout: 15000,
        headers: sessionHeaders(session),
      })

      return Array.isArray(data?.data) ? data.data.map(mapMessage) : []
    } catch (error) {
      const status = error?.response?.status ?? error?.status
      if (status === 403 || status === 404) return []
      throw normalizeRequestError(error)
    }
  },

  async handoff(reason) {
    const session = await this.ensureSession()
    const cleanReason = String(reason ?? '').trim()

    try {
      const { data } = await client.post(
        `/chat/sessions/${session.id}/handoff`,
        cleanReason ? { reason: cleanReason } : {},
        { timeout: 15000, headers: sessionHeaders(session) },
      )

      this.touchSession(session, { status: data?.data?.status })
      return { session, sessionInfo: data?.data ?? null }
    } catch (error) {
      throw normalizeRequestError(error)
    }
  },

  async sendFeedback(serverMessageId, feedback) {
    const session = readStoredSession()
    if (!session) throw new Error('Không tìm thấy phiên chat.')

    try {
      const { data } = await client.post(
        `/chat/messages/${serverMessageId}/feedback`,
        { feedback },
        { timeout: 15000, headers: sessionHeaders(session) },
      )

      return data?.data ?? null
    } catch (error) {
      throw normalizeRequestError(error)
    }
  },
}
