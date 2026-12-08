import { useState, type FormEvent } from 'react'
import Pager from '../../components/Pager'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { useLoad } from '../../hooks/useLoad'
import {
  PAGE_SIZE,
  addRosterEntry,
  listRoster,
  removeRosterEntry,
  type RosterEntry,
} from '../../services/courses'
import { describeApiError, fieldProblems } from '../../services/problems'
import ImportPanel from './ImportPanel'
import { studentCount } from './format'

interface Props {
  courseId: string
  archived: boolean
}

function RosterPanel({ courseId, archived }: Props) {
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const query = useDebouncedValue(search.trim(), 300)
  const roster = useLoad(`roster|${courseId}|${query}|${offset}`, () =>
    listRoster(courseId, { q: query, offset }),
  )

  const [index, setIndex] = useState('')
  const [name, setName] = useState('')
  const [adding, setAdding] = useState(false)
  const [problems, setProblems] = useState<Record<string, string>>({})
  const [formMessage, setFormMessage] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [rowMessage, setRowMessage] = useState<string | null>(null)

  function refreshFromStart() {
    if (offset === 0) roster.reload()
    else setOffset(0)
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (adding) return
    setDone(null)
    setFormMessage(null)
    const local: Record<string, string> = {}
    if (!index.trim()) local.index_number = 'Enter the index number.'
    if (name.trim().length < 2) local.full_name = 'Enter the full name.'
    setProblems(local)
    if (Object.keys(local).length > 0) return

    setAdding(true)
    try {
      const entry = await addRosterEntry(courseId, { index_number: index.trim(), full_name: name.trim() })
      setIndex('')
      setName('')
      setDone(`Added ${entry.full_name} (${entry.index_number}).`)
      refreshFromStart()
    } catch (error) {
      const fields = fieldProblems(error)
      setProblems(fields)
      setFormMessage(Object.keys(fields).length > 0 ? 'Please check the highlighted details.' : describeApiError(error))
    }
    setAdding(false)
  }

  async function handleRemove(entry: RosterEntry) {
    setRowMessage(null)
    setDone(null)
    try {
      await removeRosterEntry(courseId, entry.id)
      setConfirming(null)
      setDone(`Removed ${entry.full_name} (${entry.index_number}).`)
      if (roster.data && roster.data.results.length === 1 && offset > 0) setOffset(offset - PAGE_SIZE)
      else roster.reload()
    } catch (error) {
      setRowMessage(describeApiError(error))
    }
  }

  return (
    <>
      <section className="card" aria-labelledby="roster-heading">
        <h2 id="roster-heading">
          Class list{roster.data ? ` (${studentCount(roster.data.count)})` : ''}
        </h2>

        {archived ? (
          <p className="notice">This class is archived. Re-open it to change the class list.</p>
        ) : (
          <form onSubmit={handleAdd} noValidate>
            <h3>Add a student</h3>
            <div className="field">
              <label htmlFor="roster-index">Index number</label>
              <input
                id="roster-index"
                autoComplete="off"
                value={index}
                aria-invalid={problems.index_number ? true : undefined}
                onChange={(event) => setIndex(event.target.value)}
              />
              {problems.index_number ? <p className="field-error">{problems.index_number}</p> : null}
            </div>
            <div className="field">
              <label htmlFor="roster-name">Full name</label>
              <input
                id="roster-name"
                autoComplete="off"
                value={name}
                aria-invalid={problems.full_name ? true : undefined}
                onChange={(event) => setName(event.target.value)}
              />
              {problems.full_name ? <p className="field-error">{problems.full_name}</p> : null}
            </div>
            {formMessage ? (
              <p role="alert" className="form-error">
                {formMessage}
              </p>
            ) : null}
            <button type="submit" disabled={adding}>
              {adding ? 'Adding...' : 'Add student'}
            </button>
          </form>
        )}

        {done ? (
          <p role="status" className="notice">
            {done}
          </p>
        ) : null}

        <div className="field">
          <label htmlFor="roster-search">Search the class list</label>
          <input
            id="roster-search"
            type="search"
            autoComplete="off"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setOffset(0)
            }}
          />
        </div>

        {roster.loading ? <p role="status">Loading the class list...</p> : null}
        {roster.error ? (
          <div role="alert" className="form-error">
            <p>{describeApiError(roster.error)}</p>
            <button type="button" onClick={roster.reload}>
              Try again
            </button>
          </div>
        ) : null}
        {rowMessage ? (
          <p role="alert" className="form-error">
            {rowMessage}
          </p>
        ) : null}

        {roster.data && roster.data.count === 0 ? (
          <p>
            {query
              ? 'No students match that search.'
              : 'No students yet. Add one above, or upload a CSV file below.'}
          </p>
        ) : null}

        {roster.data && roster.data.count > 0 ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Index number</th>
                    <th scope="col">Name</th>
                    <th scope="col">
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {roster.data.results.map((entry) => (
                    <tr key={entry.id}>
                      <td>{entry.index_number}</td>
                      <td>{entry.full_name}</td>
                      <td>
                        {archived ? null : confirming === entry.id ? (
                          <span className="inline-confirm">
                            <button type="button" onClick={() => handleRemove(entry)}>
                              Yes, remove {entry.full_name}
                            </button>
                            <button type="button" className="secondary" onClick={() => setConfirming(null)}>
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="secondary"
                            aria-label={`Remove ${entry.full_name}`}
                            onClick={() => setConfirming(entry.id)}
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager count={roster.data.count} offset={offset} onChange={setOffset} />
          </>
        ) : null}
      </section>

      <ImportPanel courseId={courseId} disabled={archived} onImported={refreshFromStart} />
    </>
  )
}

export default RosterPanel
