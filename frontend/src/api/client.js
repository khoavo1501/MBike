import axios from 'axios'
import { useAuthStore } from '../store/authStore.js'

const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  headers: { Accept: 'application/json' },
  timeout: 20000,
})

client.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

client.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const path = window.location.pathname
    const requestUrl = String(error.config?.url || '')

    // Chat khách dùng token phiên riêng, lỗi 401/403/404 ở đây không phải lỗi đăng nhập toàn cục.
    if (requestUrl.startsWith('/chat') || requestUrl.includes('/api/v1/chat')) {
      return Promise.reject(error)
    }

    if (status === 401) {
      useAuthStore.getState().logout()
      if (!['/login', '/internal/login', '/'].includes(path)) {
        const internal = /^\/(admin|manager|staff|pos)/.test(path)
        window.location.assign(internal ? '/internal/login' : '/login')
      }
    } else if (status === 403 && path !== '/403') {
      window.location.assign('/403')
    }

    return Promise.reject(error)
  },
)

export default client
