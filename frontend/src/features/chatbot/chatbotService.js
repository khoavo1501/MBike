import client from '../../api/client.js'

const STORAGE_KEY = 'mbike.chat.session'
// Lớn hơn AI_TIMEOUT backend (45s) cộng thời gian tạo embedding câu hỏi để FE không cắt ngang khi máy chủ còn đang xử lý.
const MESSAGE_TIMEOUT = 65000

const formatTime = (value) => {
  const date = value ? new Date(value) : new Date()
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(date)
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

const writeStoredSession = (session) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Trình duyệt chặn localStorage: vẫn dùng phiên trong bộ nhớ của trang hiện tại.
  }
}

const clearStoredSession = () => {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Bỏ qua khi không truy cập được localStorage.
  }
}

const sessionHeaders = (session) => (session?.token ? { 'X-Chat-Token': session.token } : {})

const mapReply = (reply) => ({
  id: reply?.id,
  text: reply?.content ?? '',
  sources: Array.isArray(reply?.sources) ? reply.sources : [],
  unanswered: Boolean(reply?.is_unanswered),
  time: formatTime(reply?.created_at),
})

const mapMessage = (message) => ({
  id: `srv-${message.id}`,
  role: message.sender_type === 'user' ? 'user' : 'assistant',
  text: message.content ?? '',
  sources: Array.isArray(message.sources) ? message.sources : [],
  unanswered: Boolean(message.is_unanswered),
  time: formatTime(message.created_at),
})

const normalizeRequestError = (error) => {
  const status = error?.response?.status
  let message = 'Không thể kết nối trợ lý lúc này. Vui lòng thử lại.'

  if (status === 429) message = 'Bạn gửi tin hơi nhanh, vui lòng thử lại sau ít giây.'
  else if (status === 422) message = error.response?.data?.message || 'Nội dung tin nhắn không hợp lệ.'
  else if (error?.code === 'ECONNABORTED') message = 'Trợ lý phản hồi hơi lâu. Bạn vui lòng thử lại.'
  else if (!error?.response) message = 'Không thể kết nối trợ lý lúc này. Vui lòng kiểm tra mạng và thử lại.'

  const normalized = new Error(message)
  normalized.status = status
  normalized.code = error?.code
  return normalized
}

export const chatbotService = {
  getStoredSession() {
    return readStoredSession()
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
      clearStoredSession()
      session = await this.createSession()
      const result = await this.postMessage(session, content)

      return { session, ...result }
    }
  },

  async getHistory() {
    const session = readStoredSession()
    if (!session) return { session: null, messages: [] }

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
        clearStoredSession()
        return { session: null, messages: [] }
      }
      throw error?.status ? error : normalizeRequestError(error)
    }
  },
}
