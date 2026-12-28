import client from '../../api/client.js'

const unwrap = (response) => response?.data?.data ?? response?.data ?? {}
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export const authFlowService = {
  async register(payload) {
    const result = unwrap(await client.post('/auth/register', payload))
    const user = result.user
    return { token: result.token || result.access_token, user, role: user?.role || result.role }
  },
  async requestPasswordReset(email) {
    return unwrap(await client.post('/auth/forgot-password', { email }))
  },
  async verifyOtp(email, otp) {
    const result = unwrap(await client.post('/auth/verify-otp', { email, otp }))
    return result.reset_token
  },
  async resetPassword(email, resetToken, password, passwordConfirmation) {
    return unwrap(
      await client.post('/auth/reset-password', {
        email,
        reset_token: resetToken,
        password,
        password_confirmation: passwordConfirmation,
      }),
    )
  },
  async startOAuth(provider) {
    await delay(550)
    return {
      provider,
      configured: false,
      message: `Đăng nhập ${provider} đang chờ cấu hình OAuth từ Backend.`,
    }
  },
}
