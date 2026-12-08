import { useState, type FormEvent } from 'react'
import { goTo, links } from '../../app/routes'
import PageHeading from '../../components/PageHeading'
import { useLoad } from '../../hooks/useLoad'
import { createCourse } from '../../services/courses'
import { ApiError } from '../../services/http'
import { listDepartments } from '../../services/institutions'
import { describeApiError, fieldProblems } from '../../services/problems'
import type { CurrentUser, MembershipSummary } from '../../services/auth'
import { SEMESTER_OPTIONS, defaultAcademicYear } from './format'

const STAFF_ROLES = ['lecturer', 'institution_admin', 'department_admin']

function staffInstitutions(current: CurrentUser) {
  const seen = new Map<string, MembershipSummary>()
  for (const membership of current.memberships) {
    if (STAFF_ROLES.includes(membership.role) && !seen.has(membership.institution.id)) {
      seen.set(membership.institution.id, membership)
    }
  }
  return [...seen.values()]
}

function NewClassPage({ current }: { current: CurrentUser }) {
  const choices = staffInstitutions(current)
  const [institutionId, setInstitutionId] = useState(choices[0]?.institution.id ?? '')
  const chosen = choices.find((m) => m.institution.id === institutionId)
  const isPersonal = chosen?.institution.kind === 'personal'

  const ownDepartment = current.memberships.find(
    (m) => m.institution.id === institutionId && m.department,
  )?.department
  const [departmentId, setDepartmentId] = useState<string | null>(null)
  const effectiveDepartment = departmentId ?? ownDepartment?.id ?? ''

  const [code, setCode] = useState('')
  const [title, setTitle] = useState('')
  const [academicYear, setAcademicYear] = useState(defaultAcademicYear())
  const [semester, setSemester] = useState('first')
  const [section, setSection] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [existingId, setExistingId] = useState<string | null>(null)
  const [problems, setProblems] = useState<Record<string, string>>({})

  const departments = useLoad(`departments|${institutionId}|${isPersonal}`, () =>
    isPersonal || !institutionId ? Promise.resolve([]) : listDepartments(institutionId),
  )
  const options = [...(departments.data ?? [])]
  if (ownDepartment && !options.some((d) => d.id === ownDepartment.id)) options.unshift(ownDepartment)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setMessage(null)
    setExistingId(null)

    const local: Record<string, string> = {}
    if (!code.trim()) local.code = 'Enter the course code, for example PHY 101.'
    if (title.trim().length < 3) local.title = 'Enter the class title.'
    if (!academicYear.trim()) local.academic_year = 'Enter the academic year, for example 2026/2027.'
    if (!isPersonal && !effectiveDepartment) local.department_id = 'Choose a department.'
    setProblems(local)
    if (Object.keys(local).length > 0) return

    setSubmitting(true)
    try {
      const created = await createCourse({
        institution_id: institutionId,
        ...(isPersonal ? {} : { department_id: effectiveDepartment }),
        code: code.trim(),
        title: title.trim(),
        academic_year: academicYear.trim(),
        semester,
        section: section.trim(),
      })
      goTo(links.classPage(created.id))
    } catch (error) {
      const fields = fieldProblems(error)
      setProblems(fields)
      setMessage(Object.keys(fields).length > 0 ? 'Please check the highlighted details.' : describeApiError(error))
      if (error instanceof ApiError && error.code === 'duplicate_course') {
        const details = error.details as { existing_id?: string } | undefined
        setExistingId(details?.existing_id ?? null)
      }
      setSubmitting(false)
    }
  }

  if (choices.length === 0) {
    return (
      <>
        <PageHeading title="Create a class" />
        <p className="card">Only lecturers and administrators can create classes.</p>
      </>
    )
  }

  return (
    <>
      <PageHeading title="Create a class" />
      <form className="card" onSubmit={handleSubmit} noValidate>
        {message ? (
          <div role="alert" className="form-error">
            <p>{message}</p>
            {existingId ? (
              <p>
                <a href={links.classPage(existingId)}>Open the existing class</a>
              </p>
            ) : null}
          </div>
        ) : null}

        {choices.length > 1 ? (
          <div className="field">
            <label htmlFor="class-institution">Institution</label>
            <select
              id="class-institution"
              value={institutionId}
              onChange={(event) => {
                setInstitutionId(event.target.value)
                setDepartmentId(null)
              }}
            >
              {choices.map((m) => (
                <option key={m.institution.id} value={m.institution.id}>
                  {m.institution.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="muted">
            Institution: <strong>{chosen?.institution.name}</strong>
          </p>
        )}

        {!isPersonal ? (
          <div className="field">
            <label htmlFor="class-department">Department</label>
            <select
              id="class-department"
              value={effectiveDepartment}
              aria-invalid={problems.department_id ? true : undefined}
              onChange={(event) => setDepartmentId(event.target.value)}
            >
              <option value="">Choose a department</option>
              {options.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            {problems.department_id ? <p className="field-error">{problems.department_id}</p> : null}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="class-code">Course code</label>
          <input
            id="class-code"
            autoComplete="off"
            value={code}
            aria-invalid={problems.code ? true : undefined}
            onChange={(event) => setCode(event.target.value)}
          />
          {problems.code ? <p className="field-error">{problems.code}</p> : null}
        </div>
        <div className="field">
          <label htmlFor="class-title">Class title</label>
          <input
            id="class-title"
            autoComplete="off"
            value={title}
            aria-invalid={problems.title ? true : undefined}
            onChange={(event) => setTitle(event.target.value)}
          />
          {problems.title ? <p className="field-error">{problems.title}</p> : null}
        </div>
        <div className="field">
          <label htmlFor="class-year">Academic year</label>
          <input
            id="class-year"
            autoComplete="off"
            value={academicYear}
            aria-invalid={problems.academic_year ? true : undefined}
            onChange={(event) => setAcademicYear(event.target.value)}
          />
          {problems.academic_year ? <p className="field-error">{problems.academic_year}</p> : null}
        </div>
        <div className="field">
          <label htmlFor="class-semester">Semester</label>
          <select id="class-semester" value={semester} onChange={(event) => setSemester(event.target.value)}>
            {SEMESTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="class-section">Section (optional)</label>
          <input
            id="class-section"
            autoComplete="off"
            value={section}
            onChange={(event) => setSection(event.target.value)}
          />
          <p className="muted">Use this if you teach a different group of the same course, for example A or B.</p>
        </div>

        <div className="actions">
          <a className="button secondary" href={links.classes}>
            Cancel
          </a>
          <button type="submit" disabled={submitting}>
            {submitting ? 'Creating...' : 'Create class'}
          </button>
        </div>
      </form>
    </>
  )
}

export default NewClassPage
