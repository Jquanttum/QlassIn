import { useState, type FormEvent } from 'react'
import { ApiError } from '../../services/http'
import ServerStatus from '../status/ServerStatus'
import { useAuth } from './auth-context'

function describeLoginError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'invalid_credentials':
        return 'The email or password is not correct.'
      case 'rate_limited':
        return error.retryAfterSeconds
          ? `Too many attempts. Please wait ${error.retryAfterSeconds} seconds and try again.`
          : 'Too many attempts. Please wait a moment and try again.'
      case 'validation_error':
        return 'Enter a valid email address and your password.'
      case 'network_error':
        return 'Cannot reach the QlassIn server. Check your connection and try again.'
      default:
        break
    }
    if (error.status >= 500) return 'The QlassIn server had a problem. Please try again shortly.'
  }
  return 'Something went wrong. Please try again.'
}

function LoginPage({ onCreateAccount }: { onCreateAccount: () => void }) {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    if (!email.trim() || !password) {
      setMessage('Enter your email and password.')
      return
    }
    setSubmitting(true)
    setMessage(null)
    try {
      await signIn(email.trim(), password)
    } catch (error) {
      setMessage(describeLoginError(error))
      setPassword('')
      setSubmitting(false)
    }
  }

  return (
    <main className="page">
      <h1>QlassIn</h1>
      <p className="tagline">Attendance without complexity.</p>
      <section className="card" aria-labelledby="login-heading">
        <h2 id="login-heading">Lecturer and administrator sign in</h2>
        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          {message ? (
            <p role="alert" className="form-error">
              {message}
            </p>
          ) : null}
          <button type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
        <p className="muted">
          New lecturer?{' '}
          <button type="button" className="link-button" onClick={onCreateAccount}>
            Create an account
          </button>
        </p>
      </section>
      <ServerStatus />
    </main>
  )
}

export default LoginPage
