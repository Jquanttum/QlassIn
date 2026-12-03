import { describe, expect, it } from 'vitest'
import { buildSignupPayload } from './payload'

const ACCOUNT = { fullName: '  Ama Mensah ', email: ' ama@example.com ', password: 'Correct-horse-battery-9' }

describe('buildSignupPayload', () => {
  it('builds a personal workspace request with no institution fields', () => {
    expect(buildSignupPayload(ACCOUNT, 'personal', null, null)).toEqual({
      full_name: 'Ama Mensah',
      email: 'ama@example.com',
      password: 'Correct-horse-battery-9',
      mode: 'personal',
    })
  })

  it('uses ids when an existing institution and department are selected', () => {
    const payload = buildSignupPayload(
      ACCOUNT,
      'institution',
      { kind: 'existing', id: 'i1', name: 'University of Ghana' },
      { kind: 'existing', id: 'd1', name: 'Physics' },
    )
    expect(payload).toMatchObject({ mode: 'institution', institution_id: 'i1', department_id: 'd1' })
    expect(payload).not.toHaveProperty('new_institution')
    expect(payload).not.toHaveProperty('new_department')
  })

  it('sends new names, trimmed, when nothing existing was chosen', () => {
    const payload = buildSignupPayload(
      ACCOUNT,
      'institution',
      { kind: 'new', name: ' Ashesi University ', timezone: 'Africa/Accra' },
      { kind: 'new', name: ' Computer Science ' },
    )
    expect(payload.new_institution).toEqual({ name: 'Ashesi University', timezone: 'Africa/Accra' })
    expect(payload.new_department).toEqual({ name: 'Computer Science' })
    expect(payload).not.toHaveProperty('institution_id')
    expect(payload).not.toHaveProperty('department_id')
  })

  it('refuses to build an institution request that is incomplete', () => {
    expect(() => buildSignupPayload(ACCOUNT, 'institution', null, null)).toThrow()
  })
})
