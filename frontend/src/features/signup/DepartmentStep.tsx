import { useEffect, useState, type FormEvent } from 'react'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { listDepartments, type DepartmentResult } from '../../services/institutions'
import { describeSignupError } from './errors'
import type { DepartmentChoice, InstitutionChoice } from './payload'

interface Props {
  institution: InstitutionChoice
  value: DepartmentChoice | null
  submitting: boolean
  onChange: (choice: DepartmentChoice | null) => void
  onSubmit: () => void
  onBack: () => void
}

interface Found {
  key: string
  items: DepartmentResult[]
  error?: string
}

function DepartmentStep({ institution, value, submitting, onChange, onSubmit, onBack }: Props) {
  const existingInstitutionId = institution.kind === 'existing' ? institution.id : null
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found | null>(null)
  const [addingNew, setAddingNew] = useState(institution.kind === 'new' || value?.kind === 'new')
  const debounced = useDebouncedValue(query.trim(), 300)
  const key = `${existingInstitutionId ?? ''}|${debounced}`

  useEffect(() => {
    if (!existingInstitutionId) return
    let cancelled = false
    listDepartments(existingInstitutionId, debounced)
      .then((items) => {
        if (!cancelled) setFound({ key, items })
      })
      .catch((error: unknown) => {
        if (!cancelled) setFound({ key, items: [], error: describeSignupError(error).message })
      })
    return () => {
      cancelled = true
    }
  }, [existingInstitutionId, debounced, key])

  const current = existingInstitutionId && found?.key === key ? found : null
  const newChoice = value?.kind === 'new' ? value : null
  const canSubmit =
    value?.kind === 'existing' || (newChoice !== null && newChoice.name.trim().length >= 2)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (canSubmit && !submitting) onSubmit()
  }

  let status = 'Loading departments...'
  if (current?.error) status = current.error
  else if (current && current.items.length === 0) status = 'No department found.'
  else if (current) status = `${current.items.length} shown. Pick yours from the list.`

  return (
    <form onSubmit={handleSubmit}>
      <p className="muted">
        Institution: <strong>{institution.name}</strong>
        {institution.kind === 'new' ? ' (new)' : null}
      </p>
      {!addingNew && existingInstitutionId ? (
        <>
          <div className="field">
            <label htmlFor="department-search">Search for your department</label>
            <input
              id="department-search"
              type="search"
              autoComplete="off"
              value={query}
              aria-describedby="department-status"
              onChange={(event) => setQuery(event.target.value)}
            />
            <p id="department-status" className="muted" role="status">
              {status}
            </p>
          </div>
          {current && current.items.length > 0 ? (
            <fieldset className="choice-list">
              <legend className="visually-hidden">Departments</legend>
              {current.items.map((item) => (
                <label className="choice" key={item.id}>
                  <input
                    type="radio"
                    name="department"
                    checked={value?.kind === 'existing' && value.id === item.id}
                    onChange={() => onChange({ kind: 'existing', id: item.id, name: item.name })}
                  />
                  <span>{item.name}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {value?.kind === 'existing' ? (
            <p>
              Selected: <strong>{value.name}</strong>
            </p>
          ) : null}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setAddingNew(true)
              onChange({ kind: 'new', name: query.trim() })
            }}
          >
            My department is not listed
          </button>
        </>
      ) : (
        <>
          <div className="field">
            <label htmlFor="new-department-name">Department name</label>
            <input
              id="new-department-name"
              autoComplete="off"
              value={newChoice?.name ?? ''}
              onChange={(event) => onChange({ kind: 'new', name: event.target.value })}
            />
          </div>
          {existingInstitutionId ? (
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setAddingNew(false)
                onChange(null)
              }}
            >
              Search the list instead
            </button>
          ) : null}
        </>
      )}
      <div className="actions">
        <button type="button" className="secondary" onClick={onBack} disabled={submitting}>
          Back
        </button>
        <button type="submit" disabled={!canSubmit || submitting}>
          {submitting ? 'Creating...' : 'Create my account'}
        </button>
      </div>
    </form>
  )
}

export default DepartmentStep
