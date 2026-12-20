import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const useAuthStore = create(persist((set,get)=>({
  token:null,user:null,role:null,
  setAuth:({token,user,role})=>set({token,user,role}),
  updateUser:(updates)=>set((state)=>({user:{...state.user,...updates}})),
  logout:()=>set({token:null,user:null,role:null}),
  hasRole:(allowed)=>{const current=get().role;return !allowed||(Array.isArray(allowed)?allowed.includes(current):current===allowed)},
}),{name:'mbike-auth',version:1,migrate:(persisted)=>{
  if(typeof persisted?.token==='string'&&persisted.token.startsWith('demo-'))return {...persisted,token:null,user:null,role:null}
  return persisted
}}))
