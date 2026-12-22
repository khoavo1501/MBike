import client from '../../api/client.js'
import { useAuthStore } from '../../store/authStore.js'

const unwrap=(response)=>response?.data?.data??response?.data??{}
const resolveSession=(payload,me)=>{
  const data=me||payload
  const user=data.user||payload.user||data
  const role=String(data.role||user.role||payload.role||payload.user?.role||'').toLowerCase()
  if(!user||!role)throw new Error('Máy chủ không trả về thông tin người dùng và vai trò.')
  return {token:payload.token||payload.access_token||payload.accessToken,user,role}
}

async function loginInternal(username,password){
  const payload=unwrap(await client.post('/internal/auth/login',{username,password}))
  const token=payload.token||payload.access_token||payload.accessToken
  if(!token)throw new Error('Đăng nhập nội bộ không nhận được token.')
  const me=unwrap(await client.get('/internal/me',{headers:{Authorization:`Bearer ${token}`}}))
  return resolveSession(payload,me)
}

async function loginCustomer(email,password){
  const payload=unwrap(await client.post('/auth/login',{email,password}))
  const session=resolveSession(payload,payload)
  if(!session.token)throw new Error('Đăng nhập không nhận được token.')
  return session
}

async function logoutAndClear(){
  const {token,role,logout}=useAuthStore.getState()
  if(token){
    const endpoint=role==='customer'?'/auth/logout':'/internal/auth/logout'
    try{await client.post(endpoint)}catch(error){console.warn('Logout API failed; clearing local session.',error)}
  }
  logout()
}

export const authService={loginInternal,loginCustomer,logoutAndClear}
