import { describe, expect, it } from 'vitest'
import { ApiError } from '../../services/http'
import { describeSignupError } from './errors'

describe('describeSignupError', () => {
  it('recognises a duplicate institution and carries the existing id', () => {
    const error = new ApiError(409, 'duplicate_name', 'exists', undefined, {
      kind: 'institution',
      existing_id: 'abc',
    })
    expect(describeSignupError(error).duplicate).toEqual({ kind: 'institution', existingId: 'abc' })
  })

  it('sends email problems back to the account step with the server message', () => {
    const error = new ApiError(400, 'validation_error', 'x', undefined, {
      email: ['An account with this email already exists. Try signing in instead.'],
    })
    expect(describeSignupError(error)).toEqual({
      message: 'An account with this email already exists. Try signing in instead.',
      step: 'account',
      field: 'email',
    })
  })

  it('joins several password messages', () => {
    const error = new ApiError(400, 'validation_error', 'x', undefined, {
      password: ['Too short.', 'Too common.'],
    })
    expect(describeSignupError(error)).toMatchObject({ message: 'Too short. Too common.', field: 'password' })
  })

  it('finds messages inside nested objects', () => {
    const error = new ApiError(400, 'validation_error', 'x', undefined, {
      new_institution: { name: ['Ensure this field has at least 3 characters.'] },
    })
    expect(describeSignupError(error)).toMatchObject({ step: 'institution' })
  })

  it('explains rate limits with the wait time', () => {
    expect(describeSignupError(new ApiError(429, 'rate_limited', 'x', 40)).message).toContain('40 seconds')
  })

  it('explains an unreachable server, a server fault and anything unexpected', () => {
    expect(describeSignupError(new ApiError(0, 'network_error', 'x')).message).toContain('Cannot reach')
    expect(describeSignupError(new ApiError(502, 'error', 'x')).message).toContain('had a problem')
    expect(describeSignupError(new Error('boom')).message).toBe('Something went wrong. Please try again.')
  })
})
