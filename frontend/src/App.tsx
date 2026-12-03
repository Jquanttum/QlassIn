import { useState } from 'react'
import { AuthProvider } from './features/auth/AuthProvider'
import { useAuth } from './features/auth/auth-context'
import LoginPage from './features/auth/LoginPage'
import DashboardPage from './features/dashboard/DashboardPage'
import SignupPage from './features/signup/SignupPage'

function SignedOut() {
  const [view, setView] = useState<'login' | 'signup'>('login')
  if (view === 'signup') return <SignupPage onBackToLogin={() => setView('login')} />
  return <LoginPage onCreateAccount={() => setView('signup')} />
}

function Screen() {
  const { state, retry } = useAuth()

  if (state.status === 'loading') {
    return (
      <main className="page">
        <p role="status">Checking your session...</p>
      </main>
    )
  }

  if (state.status === 'unreachable') {
    return (
      <main className="page">
        <h1>QlassIn</h1>
        <p role="alert" className="form-error">
          Cannot reach the QlassIn server. Check that the backend is running.
        </p>
        <button type="button" onClick={retry}>
          Try again
        </button>
      </main>
    )
  }

  if (state.status === 'signedOut') return <SignedOut />
  return <DashboardPage current={state.current} />
}

function App() {
  return (
    <AuthProvider>
      <Screen />
    </AuthProvider>
  )
}

export default App
