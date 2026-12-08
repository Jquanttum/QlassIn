import { useState } from 'react'
import { links } from '../../app/routes'
import PageHeading from '../../components/PageHeading'
import { useLoad } from '../../hooks/useLoad'
import { getCourse, updateCourse } from '../../services/courses'
import { ApiError } from '../../services/http'
import { describeApiError } from '../../services/problems'
import RosterPanel from './RosterPanel'
import { describeOffering } from './format'

function ClassPage({ courseId }: { courseId: string }) {
  const course = useLoad(`course|${courseId}`, () => getCourse(courseId))
  const [confirmingArchive, setConfirmingArchive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function setActive(active: boolean) {
    setBusy(true)
    setMessage(null)
    try {
      await updateCourse(courseId, { is_active: active })
      setConfirmingArchive(false)
      course.reload()
    } catch (error) {
      setMessage(describeApiError(error))
    }
    setBusy(false)
  }

  if (course.error) {
    const missing = course.error instanceof ApiError && course.error.status === 404
    return (
      <>
        <PageHeading title="Class not found" />
        <p role="alert" className="card">
          {missing
            ? 'We could not find that class. It may not exist, or it may belong to someone else.'
            : describeApiError(course.error)}
        </p>
        <p>
          <a href={links.classes}>Back to my classes</a>
        </p>
      </>
    )
  }

  if (!course.data) {
    return (
      <>
        <PageHeading title="Class" />
        <p role="status">Loading the class...</p>
      </>
    )
  }

  const data = course.data
  return (
    <>
      <PageHeading title={`${data.code} - ${data.title}`} />
      <p>
        <a href={links.classes}>Back to my classes</a>
      </p>
      <section className="card" aria-labelledby="class-details-heading">
        <h2 id="class-details-heading">
          Details {!data.is_active ? <span className="badge badge-pending">Archived</span> : null}
        </h2>
        <p>{describeOffering(data)}</p>
        <p className="muted">
          {data.department.name}, {data.institution.name}
        </p>

        {message ? (
          <p role="alert" className="form-error">
            {message}
          </p>
        ) : null}

        {data.is_active ? (
          confirmingArchive ? (
            <div className="notice" role="group" aria-label="Confirm archiving">
              <p>Archive this class? It will leave your active list. You can re-open it later.</p>
              <div className="actions">
                <button type="button" className="secondary" onClick={() => setConfirmingArchive(false)}>
                  Cancel
                </button>
                <button type="button" disabled={busy} onClick={() => setActive(false)}>
                  Yes, archive this class
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="secondary" onClick={() => setConfirmingArchive(true)}>
              Archive this class
            </button>
          )
        ) : (
          <button type="button" disabled={busy} onClick={() => setActive(true)}>
            Re-open this class
          </button>
        )}
      </section>

      <RosterPanel courseId={courseId} archived={!data.is_active} />
    </>
  )
}

export default ClassPage
