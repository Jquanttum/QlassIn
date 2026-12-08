import { useState } from 'react'
import { links } from '../../app/routes'
import Pager from '../../components/Pager'
import PageHeading from '../../components/PageHeading'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { useLoad } from '../../hooks/useLoad'
import { listCourses, type CourseStatus } from '../../services/courses'
import { describeApiError } from '../../services/problems'
import { describeOffering, studentCount } from './format'

function ClassesPage() {
  const [status, setStatus] = useState<CourseStatus>('active')
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const query = useDebouncedValue(search.trim(), 300)

  const courses = useLoad(`classes|${status}|${query}|${offset}`, () =>
    listCourses({ status, q: query, offset }),
  )

  const filtered = status !== 'active' || query !== ''

  return (
    <>
      <PageHeading title="My classes" />
      <p>
        <a className="button" href={links.newClass}>
          Create a class
        </a>
      </p>

      <div className="filters">
        <div className="field">
          <label htmlFor="class-search">Search classes</label>
          <input
            id="class-search"
            type="search"
            autoComplete="off"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setOffset(0)
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="class-status">Show</label>
          <select
            id="class-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as CourseStatus)
              setOffset(0)
            }}
          >
            <option value="active">Active classes</option>
            <option value="archived">Archived classes</option>
            <option value="all">All classes</option>
          </select>
        </div>
      </div>

      {courses.loading ? <p role="status">Loading your classes...</p> : null}

      {courses.error ? (
        <div role="alert" className="form-error">
          <p>{describeApiError(courses.error)}</p>
          <button type="button" onClick={courses.reload}>
            Try again
          </button>
        </div>
      ) : null}

      {courses.data && courses.data.count === 0 ? (
        <p className="card">
          {filtered
            ? 'No classes match. Try a different search or filter.'
            : 'You have no classes yet. Create your first class to start a class list.'}
        </p>
      ) : null}

      {courses.data && courses.data.count > 0 ? (
        <>
          <ul className="class-list">
            {courses.data.results.map((course) => (
              <li key={course.id} className="card">
                <a href={links.classPage(course.id)}>
                  <strong>{course.code}</strong> {course.title}
                </a>
                {!course.is_active ? <span className="badge badge-pending">Archived</span> : null}
                <p className="muted">{describeOffering(course)}</p>
                <p className="muted">
                  {course.department.name}, {studentCount(course.roster_count)}
                </p>
              </li>
            ))}
          </ul>
          <Pager count={courses.data.count} offset={offset} onChange={setOffset} />
        </>
      ) : null}
    </>
  )
}

export default ClassesPage
