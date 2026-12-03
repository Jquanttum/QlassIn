import { ApiError } from '../../services/http'
import type { SignupStep } from './payload'

export interface SignupProblem {
  message: string
  step?: SignupStep
  field?: 'fullName' | 'email' | 'password'
  duplicate?: { kind: 'institution' | 'department'; existingId: string }
}

// Which screen to return to, for each field the server can complain about.
const FIELD_TO_STEP: Record<string, { step: SignupStep; field?: SignupProblem['field'] }> = {
  full_name: { step: 'account', field: 'fullName' },
  email: { step: 'account', field: 'email' },
  password: { step: 'account', field: 'password' },
  mode: { step: 'workplace' },
  institution_id: { step: 'institution' },
  new_institution: { step: 'institution' },
  department_id: { step: 'department' },
  new_department: { step: 'department' },
}

function collectMessages(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(collectMessages)
  if (value && typeof value === 'object') return Object.values(value).flatMap(collectMessages)
  return []
}

export function describeSignupError(error: unknown): SignupProblem {
  if (error instanceof ApiError) {
    if (error.code === 'duplicate_name') {
      const details = error.details as { kind?: string; existing_id?: string } | undefined
      if (details?.existing_id && (details.kind === 'institution' || details.kind === 'department')) {
        return { message: error.message, duplicate: { kind: details.kind, existingId: details.existing_id } }
      }
    }

    if (error.code === 'validation_error' && error.details && typeof error.details === 'object') {
      for (const [key, value] of Object.entries(error.details)) {
        const target = FIELD_TO_STEP[key]
        const messages = collectMessages(value)
        if (target && messages.length > 0) {
          return { message: messages.join(' '), step: target.step, field: target.field }
        }
      }
      return { message: 'Some of the information you entered is not valid. Please check it and try again.' }
    }

    switch (error.code) {
      case 'rate_limited':
        return {
          message: error.retryAfterSeconds
            ? `Too many sign-up attempts. Please wait ${error.retryAfterSeconds} seconds and try again.`
            : 'Too many sign-up attempts. Please wait a while and try again.',
        }
      case 'network_error':
        return { message: 'Cannot reach the QlassIn server. Check your connection and try again.' }
      case 'csrf_failed':
        return { message: 'Your session could not be verified. Refresh the page and try again.' }
      default:
        break
    }
    if (error.status >= 500) {
      return { message: 'The QlassIn server had a problem. Please try again shortly.' }
    }
  }
  return { message: 'Something went wrong. Please try again.' }
}
