import type { CurrentUser } from '../../services/auth'
import PageHeading from '../../components/PageHeading'
import { links } from '../../app/routes'
import ServerStatus from '../status/ServerStatus'

const ROLE_LABELS: Record<string, string> = {
  institution_admin: 'Institution administrator',
  department_admin: 'Department administrator',
  lecturer: 'Lecturer',
  student: 'Student',
}

function DashboardPage({ current }: { current: CurrentUser }) {
  return (
    <>
      <PageHeading title={`Welcome, ${current.user.full_name}`} />
      <section className="card" aria-labelledby="memberships-heading">
        <h2 id="memberships-heading">Where you work</h2>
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
        <p>
          <a className="button" href={links.classes}>
            Go to my classes
          </a>
        </p>
      </section>
      <ServerStatus />
    </>
  )
}

export default DashboardPage
