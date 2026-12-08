import { useState } from 'react'
import ClassPage from '../features/courses/ClassPage'
import ClassesPage from '../features/courses/ClassesPage'
import NewClassPage from '../features/courses/NewClassPage'
import { useAuth } from '../features/auth/auth-context'
import DashboardPage from '../features/dashboard/DashboardPage'
import PageHeading from '../components/PageHeading'
import type { CurrentUser } from '../services/auth'
import { links } from './routes'
import { useRoute } from './useRoute'

function Shell({ current }: { current: CurrentUser }) {
  const route = useRoute()
  const { signOut } = useAuth()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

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

  const inClasses = route.name === 'classes' || route.name === 'class-new' || route.name === 'class'

  return (
    <>
      <header className="topbar">
        <a className="brand" href={links.home}>
          QlassIn
        </a>
        <nav aria-label="Main">
          <a href={links.home} aria-current={route.name === 'home' ? 'page' : undefined}>
            Home
          </a>
          <a href={links.classes} aria-current={inClasses ? 'page' : undefined}>
            My classes
          </a>
        </nav>
        <button type="button" className="secondary" onClick={handleSignOut} disabled={busy}>
          {busy ? 'Signing out...' : 'Sign out'}
        </button>
      </header>
      {message ? (
        <p role="alert" className="form-error shell-alert">
          {message}
        </p>
      ) : null}
      <main className="page">
        {route.name === 'home' ? <DashboardPage current={current} /> : null}
        {route.name === 'classes' ? <ClassesPage /> : null}
        {route.name === 'class-new' ? <NewClassPage current={current} /> : null}
        {route.name === 'class' ? <ClassPage key={route.id} courseId={route.id} /> : null}
        {route.name === 'not-found' ? (
          <>
            <PageHeading title="Page not found" />
            <p>
              <a href={links.home}>Go to the home page</a>
            </p>
          </>
        ) : null}
      </main>
    </>
  )
}

export default Shell
