import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/auth-context'
import AccountStep from './AccountStep'
import DepartmentStep from './DepartmentStep'
import { describeSignupError, type SignupProblem } from './errors'
import InstitutionStep from './InstitutionStep'
import {
  buildSignupPayload,
  type AccountDetails,
  type AccountErrors,
  type DepartmentChoice,
  type InstitutionChoice,
  type Mode,
  type SignupStep,
} from './payload'
import WorkplaceStep from './WorkplaceStep'

const TITLES: Record<SignupStep, string> = {
  account: 'Create your account',
  workplace: 'Where do you teach?',
  institution: 'Find your institution',
  department: 'Choose your department',
}

function SignupPage({ onBackToLogin }: { onBackToLogin: () => void }) {
  const { signUp } = useAuth()
  const [step, setStep] = useState<SignupStep>('account')
  const [account, setAccount] = useState<AccountDetails>({ fullName: '', email: '', password: '' })
  const [accountErrors, setAccountErrors] = useState<AccountErrors>({})
  const [mode, setMode] = useState<Mode | null>(null)
  const [institution, setInstitution] = useState<InstitutionChoice | null>(null)
  const [department, setDepartment] = useState<DepartmentChoice | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Move keyboard and screen-reader focus to the new step's heading.
  const headingRef = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    headingRef.current?.focus()
  }, [step])

  function goTo(next: SignupStep) {
    setError(null)
    setNotice(null)
    setStep(next)
  }

  function submitAccount() {
    const problems: AccountErrors = {}
    if (account.fullName.trim().length < 2) problems.fullName = 'Enter your full name.'
    if (!account.email.includes('@')) problems.email = 'Enter a valid email address.'
    if (!account.password) problems.password = 'Choose a password.'
    setAccountErrors(problems)
    if (Object.keys(problems).length === 0) goTo('workplace')
  }

  function applyProblem(problem: SignupProblem) {
    const { duplicate } = problem
    if (duplicate?.kind === 'institution' && institution) {
      setInstitution({ kind: 'existing', id: duplicate.existingId, name: institution.name.trim() })
      setStep('department')
      setError(null)
      setNotice(
        'That institution is already registered, so we selected it for you. Choose your department below.',
      )
      return
    }
    if (duplicate?.kind === 'department' && department) {
      setDepartment({ kind: 'existing', id: duplicate.existingId, name: department.name.trim() })
      setError(null)
      setNotice('That department already exists, so we selected it. Press "Create my account" again.')
      return
    }
    if (problem.step) {
      if (problem.field) setAccountErrors({ [problem.field]: problem.message })
      setNotice(null)
      setStep(problem.step)
    }
    setError(problem.message)
  }

  async function submit(chosenMode: Mode) {
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      await signUp(buildSignupPayload(account, chosenMode, institution, department))
      // Success replaces this screen with the signed-in page, so there is nothing to reset.
    } catch (caught) {
      applyProblem(describeSignupError(caught))
      setSubmitting(false)
    }
  }

  const stepNumber = { account: 1, workplace: 2, institution: 3, department: 4 }[step]
  const totalSteps = mode === 'personal' ? 2 : 4

  return (
    <main className="page">
      <h1>QlassIn</h1>
      <p className="tagline">Attendance without complexity.</p>
      <section className="card" aria-labelledby="signup-heading">
        <p className="muted stepper">
          Step {stepNumber} of {totalSteps}
        </p>
        <h2 id="signup-heading" ref={headingRef} tabIndex={-1}>
          {TITLES[step]}
        </h2>
        {notice ? (
          <p role="status" className="notice">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="form-error">
            {error}
          </p>
        ) : null}

        {step === 'account' ? (
          <AccountStep
            value={account}
            errors={accountErrors}
            onChange={setAccount}
            onNext={submitAccount}
            onBackToLogin={onBackToLogin}
          />
        ) : null}

        {step === 'workplace' ? (
          <WorkplaceStep
            value={mode}
            submitting={submitting}
            onChange={setMode}
            onBack={() => goTo('account')}
            onNext={() => (mode === 'personal' ? submit('personal') : goTo('institution'))}
          />
        ) : null}

        {step === 'institution' ? (
          <InstitutionStep
            value={institution}
            onChange={(choice) => {
              setInstitution(choice)
              setDepartment(null)
            }}
            onBack={() => goTo('workplace')}
            onNext={() => goTo('department')}
          />
        ) : null}

        {step === 'department' && institution ? (
          <DepartmentStep
            institution={institution}
            value={department}
            submitting={submitting}
            onChange={setDepartment}
            onBack={() => goTo('institution')}
            onSubmit={() => submit('institution')}
          />
        ) : null}
      </section>
    </main>
  )
}

export default SignupPage
