import { useEffect, useState } from 'react'
import { getHealth } from './services/api'

type ConnectionState = 'loading' | 'ok' | 'degraded' | 'unreachable'

const MESSAGES: Record<ConnectionState, string> = {
  loading: 'Checking the connection to the QlassIn server...',
  ok: 'Connected. The QlassIn server and its database are working.',
  degraded: 'The QlassIn server is running, but its database is not available.',
  unreachable: 'Cannot reach the QlassIn server. Check that the backend is running.',
}

function App() {
  const [state, setState] = useState<ConnectionState>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getHealth(controller.signal)
      .then((health) => {
        setState(health.status === 'ok' && health.database === 'ok' ? 'ok' : 'degraded')
      })
      .catch(() => {
        if (!controller.signal.aborted) setState('unreachable')
      })
    return () => controller.abort()
  }, [attempt])

  function retry() {
    setState('loading')
    setAttempt((n) => n + 1)
  }

  return (
    <main className="page">
      <h1>QlassIn</h1>
      <p className="tagline">Attendance without complexity.</p>
      <section className="card" aria-labelledby="status-heading">
        <h2 id="status-heading">Server status</h2>
        <p role="status" className={`status status-${state}`}>
          {MESSAGES[state]}
        </p>
        {state === 'unreachable' || state === 'degraded' ? (
          <button type="button" onClick={retry}>
            Try again
          </button>
        ) : null}
      </section>
    </main>
  )
}

export default App
