import { createContext, useContext } from 'react'
import { User } from '../types'

export interface AuthContextValue {
  user: User | null
  setUser: (u: User | null) => void
  logout: () => void
  updatePoints: (pts: number) => void
}

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  setUser: () => {},
  logout: () => {},
  updatePoints: () => {},
})

export function useAuth() {
  return useContext(AuthContext)
}
