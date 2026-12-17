import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// Vai trò theo docs/design: admin, manager, staff, customer
export const useAuthStore = create(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      role: null,
      setAuth: ({ token, user, role }) => set({ token, user, role }),
      logout: () => set({ token: null, user: null, role: null }),
      hasRole: (allowed) => {
        const current = get().role
        if (!allowed) return true
        return Array.isArray(allowed) ? allowed.includes(current) : current === allowed
      },
    }),
    { name: 'mbike-auth' },
  ),
)
