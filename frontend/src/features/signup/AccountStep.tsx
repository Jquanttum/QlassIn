import type { FormEvent } from 'react'
import type { AccountDetails, AccountErrors } from './payload'

interface Props {
  value: AccountDetails
  errors: AccountErrors
  onChange: (next: AccountDetails) => void
  onNext: () => void
  onBackToLogin: () => void
}

function AccountStep({ value, errors, onChange, onNext, onBackToLogin }: Props) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onNext()
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label htmlFor="full-name">Full name</label>
        <input
          id="full-name"
          autoComplete="name"
          value={value.fullName}
          aria-invalid={errors.fullName ? true : undefined}
          aria-describedby={errors.fullName ? 'full-name-error' : undefined}
          onChange={(event) => onChange({ ...value, fullName: event.target.value })}
        />
        {errors.fullName ? (
          <p id="full-name-error" className="field-error">
            {errors.fullName}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="signup-email">Email</label>
        <input
          id="signup-email"
          type="email"
          autoComplete="username"
          value={value.email}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? 'signup-email-error' : undefined}
          onChange={(event) => onChange({ ...value, email: event.target.value })}
        />
        {errors.email ? (
          <p id="signup-email-error" className="field-error">
            {errors.email}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="signup-password">Password</label>
        <input
          id="signup-password"
          type="password"
          autoComplete="new-password"
          value={value.password}
          aria-invalid={errors.password ? true : undefined}
          aria-describedby="signup-password-hint"
          onChange={(event) => onChange({ ...value, password: event.target.value })}
        />
        <p id="signup-password-hint" className={errors.password ? 'field-error' : 'muted'}>
          {errors.password ??
            'Use at least 8 characters. Avoid common passwords and your own email address.'}
        </p>
      </div>
      <div className="actions">
        <button type="button" className="secondary" onClick={onBackToLogin}>
          Back to sign in
        </button>
        <button type="submit">Next</button>
      </div>
    </form>
  )
}

export default AccountStep
