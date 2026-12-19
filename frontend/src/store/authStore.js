import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const demoAccounts = {
  ad001:{role:'admin',full_name:'Nguyễn Minh Anh',username:'ad001'},
  mg001:{role:'manager',full_name:'Trần Quốc Huy',username:'mg001'},
  st001:{role:'staff',full_name:'Lê Thu Hà',username:'st001',must_change_password:true},
  'customer@example.com':{role:'customer',full_name:'Khách hàng MBike',email:'customer@example.com'},
}
export const useAuthStore = create(persist((set,get)=>({
  token:null,user:null,role:null,
  setAuth:({token,user,role})=>set({token,user,role}),
  loginDemo:(identity)=>{const user=demoAccounts[identity.toLowerCase()]; if(!user)return false; set({token:`demo-${user.role}-token`,user,role:user.role});return true},
  updateUser:(updates)=>set((state)=>({user:{...state.user,...updates}})),
  logout:()=>set({token:null,user:null,role:null}),
  hasRole:(allowed)=>{const current=get().role;return !allowed||(Array.isArray(allowed)?allowed.includes(current):current===allowed)},
}),{name:'mbike-auth'}))
