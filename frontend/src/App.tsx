import { AuthProvider } from './features/auth/AuthProvider'
import { useAuth } from './features/auth/auth-context'
import LoginPage from './features/auth/LoginPage'
import DashboardPage from './features/dashboard/DashboardPage'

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

  if (state.status === 'signedOut') return <LoginPage />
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
