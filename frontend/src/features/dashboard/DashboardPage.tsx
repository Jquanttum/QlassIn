import { useState } from 'react'
import type { CurrentUser } from '../../services/auth'
import { useAuth } from '../auth/auth-context'
import ServerStatus from '../status/ServerStatus'

const ROLE_LABELS: Record<string, string> = {
  institution_admin: 'Institution administrator',
  department_admin: 'Department administrator',
  lecturer: 'Lecturer',
  student: 'Student',
}

function DashboardPage({ current }: { current: CurrentUser }) {
  const { signOut } = useAuth()
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSignOut() {
    setBusy(true)
    setMessage(null)
    try {
      await signOut()
    } catch {
      setMessage('Could not sign you out. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <main className="page">
      <h1>QlassIn</h1>
      <p className="tagline">Attendance without complexity.</p>
      <section className="card" aria-labelledby="welcome-heading">
        <h2 id="welcome-heading">Welcome, {current.user.full_name}</h2>
        {current.memberships.length > 0 ? (
          <ul className="roles">
            {current.memberships.map((membership) => (
              <li key={membership.id}>
                {ROLE_LABELS[membership.role] ?? membership.role} at {membership.institution.name}
                {membership.department ? ` (${membership.department.name})` : ''}
                {!membership.verified ? (
                  <span className="badge badge-pending">Awaiting confirmation</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p>You are not a member of any institution yet.</p>
        )}
        <p className="muted">Courses and attendance sessions are coming next.</p>
        {message ? (
          <p role="alert" className="form-error">
            {message}
          </p>
        ) : null}
        <button type="button" onClick={handleSignOut} disabled={busy}>
          {busy ? 'Signing out...' : 'Sign out'}
        </button>
      </section>
      <ServerStatus />
    </main>
  )
}

export default DashboardPage
