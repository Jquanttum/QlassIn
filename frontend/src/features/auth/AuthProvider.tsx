import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  getCurrentUser,
  login,
  logout,
  signUpLecturer,
  type SignupPayload,
} from '../../services/auth'
import { ApiError, SESSION_EXPIRED_EVENT } from '../../services/http'
import { AuthContext, type AuthContextValue, type AuthState } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    getCurrentUser()
      .then((current) => {
        if (!cancelled) setState({ status: 'signedIn', current })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        const serverProblem =
          error instanceof ApiError && (error.code === 'network_error' || error.status >= 500)
        setState({ status: serverProblem ? 'unreachable' : 'signedOut' })
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  useEffect(() => {
    const onExpired = () => setState((now) => (now.status === 'signedIn' ? { status: 'signedOut' } : now))
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const current = await login(email, password)
    setState({ status: 'signedIn', current })
  }, [])

  const signUp = useCallback(async (payload: SignupPayload) => {
    const current = await signUpLecturer(payload)
    setState({ status: 'signedIn', current })
  }, [])

  const signOut = useCallback(async () => {
    try {
      await logout()
    } catch (error) {
      // If the session had already ended, that is the outcome we wanted.
      // Any other failure keeps the user signed in so they know it is still open.
      const alreadyEnded = error instanceof ApiError && error.code === 'not_authenticated'
      if (!alreadyEnded) throw error
    }
    setState({ status: 'signedOut' })
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ state, signIn, signUp, signOut, retry }),
    [state, signIn, signUp, signOut, retry],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
