import { describe, expect, it } from 'vitest'
import { ApiError } from './http'
import { describeApiError, fieldProblems } from './problems'

describe('describeApiError', () => {
  it('writes plain sentences for the common failures', () => {
    expect(describeApiError(new ApiError(0, 'network_error', 'x'))).toContain('Cannot reach')
    expect(describeApiError(new ApiError(429, 'rate_limited', 'x', 30))).toContain('30 seconds')
    expect(describeApiError(new ApiError(429, 'rate_limited', 'x'))).toContain('wait a moment')
    expect(describeApiError(new ApiError(403, 'not_authenticated', 'x'))).toContain('session has ended')
    expect(describeApiError(new ApiError(403, 'forbidden', 'x'))).toContain('permission')
    expect(describeApiError(new ApiError(404, 'not_found', 'x'))).toContain('could not find')
    expect(describeApiError(new ApiError(503, 'error', 'x'))).toContain('had a problem')
  })

  it('shows the server message for specific conflicts, which is already written for people', () => {
    const error = new ApiError(409, 'already_on_roster', 'That index number is already on this class list.')
    expect(describeApiError(error)).toBe('That index number is already on this class list.')
  })

  it('falls back to a safe sentence for anything unexpected', () => {
    expect(describeApiError(new Error('boom'))).toBe('Something went wrong. Please try again.')
    expect(describeApiError(new ApiError(400, 'error', 'x'))).toBe('Something went wrong. Please try again.')
  })
})

describe('fieldProblems', () => {
  it('maps validation details to one message per field', () => {
    const error = new ApiError(400, 'validation_error', 'x', undefined, {
      code: ['Too short.', 'Bad characters.'],
      title: ['Required.'],
    })
    expect(fieldProblems(error)).toEqual({ code: 'Too short. Bad characters.', title: 'Required.' })
  })

  it('returns nothing for other errors', () => {
    expect(fieldProblems(new ApiError(409, 'duplicate_course', 'x'))).toEqual({})
    expect(fieldProblems(new Error('x'))).toEqual({})
  })
})
