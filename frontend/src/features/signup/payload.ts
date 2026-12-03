import type { SignupPayload } from '../../services/auth'

export type Mode = 'institution' | 'personal'
export type SignupStep = 'account' | 'workplace' | 'institution' | 'department'

export interface AccountDetails {
  fullName: string
  email: string
  password: string
}

export interface AccountErrors {
  fullName?: string
  email?: string
  password?: string
}

export type InstitutionChoice =
  | { kind: 'existing'; id: string; name: string }
  | { kind: 'new'; name: string; timezone: string }

export type DepartmentChoice =
  | { kind: 'existing'; id: string; name: string }
  | { kind: 'new'; name: string }

export function buildSignupPayload(
  account: AccountDetails,
  mode: Mode,
  institution: InstitutionChoice | null,
  department: DepartmentChoice | null,
): SignupPayload {
  const base = {
    full_name: account.fullName.trim(),
    email: account.email.trim(),
    password: account.password,
    mode,
  }
  if (mode === 'personal') return base

  if (!institution || !department) {
    throw new Error('Choose an institution and a department first.')
  }

  const payload: SignupPayload = { ...base }
  if (institution.kind === 'existing') {
    payload.institution_id = institution.id
  } else {
    payload.new_institution = { name: institution.name.trim(), timezone: institution.timezone }
  }
  if (department.kind === 'existing') {
    payload.department_id = department.id
  } else {
    payload.new_department = { name: department.name.trim() }
  }
  return payload
}
