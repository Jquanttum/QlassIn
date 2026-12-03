import type { FormEvent } from 'react'
import type { Mode } from './payload'

interface Props {
  value: Mode | null
  submitting: boolean
  onChange: (mode: Mode) => void
  onNext: () => void
  onBack: () => void
}

function WorkplaceStep({ value, submitting, onChange, onNext, onBack }: Props) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (value) onNext()
  }

  return (
    <form onSubmit={handleSubmit}>
      <fieldset className="choice-list">
        <legend className="visually-hidden">Where do you teach?</legend>
        <label className="choice">
          <input
            type="radio"
            name="workplace"
            checked={value === 'institution'}
            onChange={() => onChange('institution')}
          />
          <span>
            <strong>At a university or college</strong>
            <span className="muted"> You will pick your institution and department next.</span>
          </span>
        </label>
        <label className="choice">
          <input
            type="radio"
            name="workplace"
            checked={value === 'personal'}
            onChange={() => onChange('personal')}
          />
          <span>
            <strong>I teach on my own</strong>
            <span className="muted"> You get a private workspace just for your classes.</span>
          </span>
        </label>
      </fieldset>
      <div className="actions">
        <button type="button" className="secondary" onClick={onBack} disabled={submitting}>
          Back
        </button>
        <button type="submit" disabled={!value || submitting}>
          {value === 'personal' ? (submitting ? 'Creating...' : 'Create my account') : 'Next'}
        </button>
      </div>
    </form>
  )
}

export default WorkplaceStep
