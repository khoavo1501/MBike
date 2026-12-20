import client from '../../api/client.js'

const unwrap=(response)=>response?.data?.data??response?.data??{}
const delay=(ms)=>new Promise((resolve)=>setTimeout(resolve,ms))

export const authFlowService={
  async register(payload){const result=unwrap(await client.post('/auth/register',payload));return result},
  async requestPasswordReset(email){return unwrap(await client.post('/auth/password/forgot',{email}))},
  async resendCode(email,flow){return unwrap(await client.post('/auth/otp/resend',{email,flow}))},
  async verifyEmail(email,code){return unwrap(await client.post('/auth/otp/verify',{email,code,flow:'register'}))},
  async verifyResetCode(email,code){return unwrap(await client.post('/auth/otp/verify',{email,code,flow:'reset'}))},
  async resetPassword(email,code,password){return unwrap(await client.post('/auth/password/reset',{email,code,password}))},
  async startOAuth(provider){await delay(550);return {provider,configured:false,message:`Đăng nhập ${provider} đang chờ cấu hình OAuth từ Backend.`}},
}
