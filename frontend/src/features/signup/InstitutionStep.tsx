import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { searchInstitutions, type InstitutionResult } from '../../services/institutions'
import { describeSignupError } from './errors'
import type { InstitutionChoice } from './payload'

const MIN_LETTERS = 3

interface Props {
  value: InstitutionChoice | null
  onChange: (choice: InstitutionChoice | null) => void
  onNext: () => void
  onBack: () => void
}

interface Found {
  query: string
  items: InstitutionResult[]
  error?: string
}

function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

function InstitutionStep({ value, onChange, onNext, onBack }: Props) {
  const [query, setQuery] = useState(value?.kind === 'existing' ? value.name : '')
  const [found, setFound] = useState<Found | null>(null)
  const [addingNew, setAddingNew] = useState(value?.kind === 'new')
  const debounced = useDebouncedValue(query.trim(), 300)
  const enoughLetters = debounced.length >= MIN_LETTERS

  const zones = useMemo(() => {
    const local = browserTimeZone()
    const all = Intl.supportedValuesOf('timeZone')
    return all.includes(local) ? all : [local, ...all]
  }, [])

  useEffect(() => {
    if (debounced.length < MIN_LETTERS) return
    let cancelled = false
    searchInstitutions(debounced)
      .then((items) => {
        if (!cancelled) setFound({ query: debounced, items })
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setFound({ query: debounced, items: [], error: describeSignupError(error).message })
        }
      })
    return () => {
      cancelled = true
    }
  }, [debounced])

  const current = enoughLetters && found?.query === debounced ? found : null
  const searching = enoughLetters && current === null

  let status = `Type at least ${MIN_LETTERS} letters to search.`
  if (enoughLetters) {
    if (searching) status = 'Searching...'
    else if (current?.error) status = current.error
    else if (current && current.items.length === 0) status = 'No institution found with that name.'
    else if (current) status = `${current.items.length} found. Pick yours from the list.`
  }

  const newChoice = value?.kind === 'new' ? value : null
  const canContinue =
    value?.kind === 'existing' || (newChoice !== null && newChoice.name.trim().length >= 3)

  function startNew() {
    setAddingNew(true)
    onChange({ kind: 'new', name: query.trim(), timezone: browserTimeZone() })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (canContinue) onNext()
  }

  return (
    <form onSubmit={handleSubmit}>
      {!addingNew ? (
        <>
          <div className="field">
            <label htmlFor="institution-search">Search for your institution</label>
            <input
              id="institution-search"
              type="search"
              autoComplete="off"
              value={query}
              aria-describedby="institution-status"
              onChange={(event) => setQuery(event.target.value)}
            />
            <p id="institution-status" className="muted" role="status">
              {status}
            </p>
          </div>
          {current && current.items.length > 0 ? (
            <fieldset className="choice-list">
              <legend className="visually-hidden">Matching institutions</legend>
              {current.items.map((item) => (
                <label className="choice" key={item.id}>
                  <input
                    type="radio"
                    name="institution"
                    checked={value?.kind === 'existing' && value.id === item.id}
                    onChange={() => onChange({ kind: 'existing', id: item.id, name: item.name })}
                  />
                  <span>
                    {item.name}
                    {item.verified ? <span className="badge badge-ok">Verified</span> : null}
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {value?.kind === 'existing' ? (
            <p>
              Selected: <strong>{value.name}</strong>
            </p>
          ) : null}
          <p className="muted">
            Please search first, so we do not create the same institution twice.
          </p>
          <button type="button" className="link-button" onClick={startNew}>
            My institution is not listed
          </button>
        </>
      ) : (
        <>
          <div className="field">
            <label htmlFor="new-institution-name">Institution name</label>
            <input
              id="new-institution-name"
              autoComplete="off"
              value={newChoice?.name ?? ''}
              onChange={(event) =>
                onChange({
                  kind: 'new',
                  name: event.target.value,
                  timezone: newChoice?.timezone ?? browserTimeZone(),
                })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="new-institution-zone">Time zone</label>
            <select
              id="new-institution-zone"
              value={newChoice?.timezone ?? browserTimeZone()}
              onChange={(event) =>
                onChange({ kind: 'new', name: newChoice?.name ?? '', timezone: event.target.value })
              }
            >
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
            <p className="muted">Class times will use this time zone.</p>
          </div>
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setAddingNew(false)
              onChange(null)
            }}
          >
            Search again instead
          </button>
        </>
      )}
      <div className="actions">
        <button type="button" className="secondary" onClick={onBack}>
          Back
        </button>
        <button type="submit" disabled={!canContinue}>
          Next
        </button>
      </div>
    </form>
  )
}

export default InstitutionStep
