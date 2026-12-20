import { http, HttpResponse } from 'msw'
import { mockInventoryStore } from '../features/inventory/mock/inventoryStore.js'
import { categories, products } from '../data/products.js'

const staffAccounts={
  ad001:{role:'admin',full_name:'Nguyễn Minh Anh'},
  mg001:{role:'manager',full_name:'Trần Quốc Huy'},
  st001:{role:'staff',full_name:'Lê Thu Hà',must_change_password:true},
}
const customer={role:'customer',full_name:'Khách hàng MBike',email:'customer@example.com'}
const sessions=new Map()
const users=new Map([[customer.email,{...customer,password:'Demo@123',verified:true}]])
const emailCodes=new Map()
const resetCodes=new Map()
let userSequence=0
const tokenFrom=(request)=>request.headers.get('authorization')?.replace(/^Bearer\s+/i,'')
const fail=(message,status=400)=>HttpResponse.json({message},{status})

export const handlers=[
  http.post(/\/internal\/auth\/login$/,async({request})=>{const {username,password}=await request.json();const user=staffAccounts[String(username||'').toLowerCase()];if(!user||password!=='Demo@123')return fail('Tên đăng nhập hoặc mật khẩu không đúng.',401);const token=`mock-internal-${username}-${Date.now()}`;sessions.set(token,{...user,username});return HttpResponse.json({data:{token,role:user.role}})}),
  http.get(/\/internal\/me$/,({request})=>{const user=sessions.get(tokenFrom(request));return user?HttpResponse.json({data:{user,role:user.role}}):fail('Phiên đăng nhập nội bộ không hợp lệ.',401)}),
  http.post(/\/internal\/auth\/logout$/,({request})=>{sessions.delete(tokenFrom(request));return HttpResponse.json({message:'Đã đăng xuất.'})}),
  http.post(/\/auth\/login$/,async({request})=>{const {email,password}=await request.json();const user=users.get(String(email||'').toLowerCase());if(!user||user.password!==password)return fail('Email hoặc mật khẩu không đúng.',401);if(!user.verified)return fail('Email chưa được xác minh.',403);const token=`mock-customer-${Date.now()}`;sessions.set(token,user);return HttpResponse.json({data:{token,user,role:user.role}})}),
  http.post(/\/auth\/logout$/,({request})=>{sessions.delete(tokenFrom(request));return HttpResponse.json({message:'Đã đăng xuất.'})}),
  http.post(/\/auth\/register$/,async({request})=>{const {name,email,password}=await request.json();const address=String(email||'').toLowerCase();if(users.has(address))return fail('Email này đã được đăng ký.',409);if(!name||!password||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))return fail('Thông tin đăng ký chưa hợp lệ.',422);const user={id:`customer-${++userSequence}`,role:'customer',full_name:name,email:address,password,verified:false};users.set(address,user);emailCodes.set(address,{code:'123456',expiresAt:Date.now()+600000});return HttpResponse.json({data:{email:address,code:'123456'}},{status:201})}),
  http.post(/\/auth\/password\/forgot$/,async({request})=>{const {email}=await request.json();const address=String(email||'').toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))return fail('Vui lòng nhập email hợp lệ.',422);resetCodes.set(address,{code:'123456',expiresAt:Date.now()+600000});return HttpResponse.json({data:{email:address,code:'123456'}})}),
  http.post(/\/auth\/otp\/resend$/,async({request})=>{const {email,flow}=await request.json();const address=String(email||'').toLowerCase(),codes=flow==='reset'?resetCodes:emailCodes;if(!codes.has(address))return fail('Không tìm thấy yêu cầu xác minh.',404);codes.set(address,{code:'123456',expiresAt:Date.now()+600000});return HttpResponse.json({data:{code:'123456'}})}),
  http.post(/\/auth\/otp\/verify$/,async({request})=>{const {email,code,flow}=await request.json();const address=String(email||'').toLowerCase(),codes=flow==='reset'?resetCodes:emailCodes,pending=codes.get(address);if(!pending)return fail('Yêu cầu xác minh không tồn tại.',404);if(Date.now()>pending.expiresAt)return fail('Mã OTP đã hết hạn. Hãy gửi lại mã mới.',410);if(code!==pending.code)return fail('Mã OTP không chính xác.',422);if(flow!=='reset'){const user=users.get(address);if(!user)return fail('Không tìm thấy tài khoản.',404);users.set(address,{...user,verified:true});emailCodes.delete(address)}return HttpResponse.json({data:{verified:true}})}),
  http.post(/\/auth\/password\/reset$/,async({request})=>{const {email,code,password}=await request.json();const address=String(email||'').toLowerCase(),pending=resetCodes.get(address);if(!pending)return fail('Yêu cầu đặt lại mật khẩu không tồn tại.',404);if(Date.now()>pending.expiresAt)return fail('Mã OTP đã hết hạn.',410);if(code!==pending.code)return fail('Mã OTP không chính xác.',422);const user=users.get(address);if(!user)return fail('Tài khoản không tồn tại trong dữ liệu demo.',404);users.set(address,{...user,password});resetCodes.delete(address);return HttpResponse.json({data:{updated:true}})}),
  http.get(/\/products$/,({request})=>{const params=new URL(request.url).searchParams,q=(params.get('q')||'').toLowerCase(),type=params.get('type'),brand=params.get('brand');let result=products.filter((product)=>(!q||`${product.name} ${product.brand}`.toLowerCase().includes(q))&&(!type||product.type===type)&&(!brand||product.brand===brand));if(params.get('sort')==='price-asc')result=[...result].sort((a,b)=>a.price-b.price);if(params.get('sort')==='price-desc')result=[...result].sort((a,b)=>b.price-a.price);return HttpResponse.json({data:result})}),
  http.get(/\/products\/([^/]+)$/,({request})=>{const slug=decodeURIComponent(new URL(request.url).pathname.split('/').at(-1));const product=products.find((item)=>item.slug===slug);return product?HttpResponse.json({data:product}):fail('Không tìm thấy sản phẩm.',404)}),
  http.get(/\/categories$/,()=>HttpResponse.json({data:categories})),
  http.get(/\/brands$/,()=>HttpResponse.json({data:[...new Set(products.map((product)=>product.brand))]})),
  http.get(/\/inventory\/([^/]+)$/,({request})=>{const productId=decodeURIComponent(new URL(request.url).pathname.split('/').at(-1));const stock=mockInventoryStore.getStock(productId);return stock?HttpResponse.json({data:stock}):fail('Không tìm thấy sản phẩm.',404)}),
  http.post(/\/inventory\/reservations$/,async({request})=>{try{const body=await request.json();return HttpResponse.json({data:mockInventoryStore.reserve(body.product_id,body.quantity,body.reference)}, {status:201})}catch(error){return fail(error.message,409)}}),
  http.post(/\/inventory\/reservations\/([^/]+)\/release$/,({request})=>{const id=decodeURIComponent(new URL(request.url).pathname.split('/').at(-2));try{return HttpResponse.json({data:mockInventoryStore.release(id)})}catch(error){return fail(error.message,404)}}),
  http.post(/\/inventory\/adjustments$/,async({request})=>{try{const body=await request.json();return HttpResponse.json({data:mockInventoryStore.adjust(body.product_id,body.delta,body.reason)})}catch(error){return fail(error.message,400)}}),
]
