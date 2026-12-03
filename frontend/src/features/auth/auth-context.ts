import { createContext, useContext } from 'react'
import type { CurrentUser, SignupPayload } from '../../services/auth'

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'unreachable' }
  | { status: 'signedIn'; current: CurrentUser }

export interface AuthContextValue {
  state: AuthState
  signIn: (email: string, password: string) => Promise<void>
  signUp: (payload: SignupPayload) => Promise<void>
  signOut: () => Promise<void>
  retry: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
