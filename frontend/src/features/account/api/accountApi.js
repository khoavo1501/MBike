import client from '../../../api/client.js'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')

export function extractApiError(err, fallback = 'Có lỗi xảy ra. Vui lòng thử lại.') {
  const data = err?.response?.data
  if (!data) {
    return fallback
  }

  if (data.errors && typeof data.errors === 'object') {
    const firstField = Object.values(data.errors)[0]
    if (Array.isArray(firstField) && firstField.length > 0) {
      return firstField[0]
    }
  }

  return data.message || fallback
}

export function getSocialRedirectUrl(provider) {
  return `${API_BASE}/auth/social/${provider}/redirect`
}

export const accountApi = {
  register: (payload) => client.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => client.post('/auth/login', payload).then((r) => r.data),
  logout: () => client.post('/auth/logout').then((r) => r.data),
  verifyEmail: (payload) => client.post('/auth/verify-email', payload).then((r) => r.data),
  resendVerification: (payload) => client.post('/auth/resend-verification', payload).then((r) => r.data),

  forgotPassword: (payload) => client.post('/auth/forgot-password', payload).then((r) => r.data),
  verifyOtp: (payload) => client.post('/auth/verify-otp', payload).then((r) => r.data),
  resetPassword: (payload) => client.post('/auth/reset-password', payload).then((r) => r.data),

  getMe: () => client.get('/me').then((r) => r.data),
  updateMe: (payload) => client.put('/me', payload).then((r) => r.data),
  changePassword: (payload) => client.put('/me/password', payload).then((r) => r.data),
  uploadAvatar: (file) => {
    const formData = new FormData()
    formData.append('avatar', file)
    return client
      .post('/me/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data)
  },

  listAddresses: () => client.get('/me/addresses').then((r) => r.data),
  createAddress: (payload) => client.post('/me/addresses', payload).then((r) => r.data),
  updateAddress: (id, payload) => client.put(`/me/addresses/${id}`, payload).then((r) => r.data),
  deleteAddress: (id) => client.delete(`/me/addresses/${id}`).then((r) => r.data),
  setDefaultAddress: (id) => client.patch(`/me/addresses/${id}/default`).then((r) => r.data),

  listSessions: () => client.get('/me/sessions').then((r) => r.data),
  revokeSession: (id) => client.delete(`/me/sessions/${id}`).then((r) => r.data),
  revokeOtherSessions: () => client.post('/me/sessions/revoke-others').then((r) => r.data),

  listInternalSessions: () => client.get('/internal/me/sessions').then((r) => r.data),
  revokeInternalSession: (id) => client.delete(`/internal/me/sessions/${id}`).then((r) => r.data),
  revokeOtherInternalSessions: () =>
    client.post('/internal/me/sessions/revoke-others').then((r) => r.data),

  internalLogin: (payload) => client.post('/internal/auth/login', payload).then((r) => r.data),
  internalLogout: () => client.post('/internal/auth/logout').then((r) => r.data),
  internalChangePassword: (payload) =>
    client.post('/internal/auth/change-password', payload).then((r) => r.data),
  internalMe: () => client.get('/internal/me').then((r) => r.data),
  internalUpdateMe: (payload) => client.put('/internal/me', payload).then((r) => r.data),

  listStaffAccounts: (params) =>
    client.get('/internal/staff-accounts', { params }).then((r) => r.data),
  createStaffAccount: (payload) =>
    client.post('/internal/staff-accounts', payload).then((r) => r.data),
  updateStaffAccount: (id, payload) =>
    client.put(`/internal/staff-accounts/${id}`, payload).then((r) => r.data),
  resetStaffPassword: (id) =>
    client.post(`/internal/staff-accounts/${id}/reset-password`).then((r) => r.data),
  updateStaffStatus: (id, status) =>
    client.patch(`/internal/staff-accounts/${id}/status`, { status }).then((r) => r.data),
  deleteStaffAccount: (id) =>
    client.delete(`/internal/staff-accounts/${id}`).then((r) => r.data),

  listCustomers: (params) => client.get('/internal/customers', { params }).then((r) => r.data),
  getCustomer: (id) => client.get(`/internal/customers/${id}`).then((r) => r.data),
  updateCustomer: (id, payload) =>
    client.put(`/internal/customers/${id}`, payload).then((r) => r.data),
  updateCustomerStatus: (id, status) =>
    client.patch(`/internal/customers/${id}/status`, { status }).then((r) => r.data),
  deleteCustomer: (id) => client.delete(`/internal/customers/${id}`).then((r) => r.data),

  listAuditLogs: (params) => client.get('/internal/audit-logs', { params }).then((r) => r.data),
}
